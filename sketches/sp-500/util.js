// Shared helpers + ONE parse of the flat parquet rows into the structures each
// chart needs. rows: {q, t, id, ticker, name, entry_year, exit_year, tenure} per
// (quarter, member). id is the UNIQUE company key (tickers are reused over time,
// so never group/trace by ticker; a reused ticker gets an id like 'CCI@1975').
//
// Tenure is defined HERE, once, and every chart reads it:
//   row.og    entry on/before the 1962.5 data floor -> true entry date unknown
//   row.ten   years in the index at that quarter (OG: counted from the floor, a lower bound)
//   asOf      the data's as-of date. The parquet writes it as the exit_year of every
//             current member (2026.89 = 2026-11-21), so stillIn = exit_year >= asOf.
//             (Comparing with the last quarterly sample instead would call anyone who
//             left between the last sample and the as-of date "still in".)
//   span.tenure  total years in the index = end - start (end = exit, or asOf if still in)
//
// Companion files (optional; every tenure chart works without them):
//   stints  sp500-stints.json      -> span.facts (joined / left / tr / pre12 / post12 / mcap / rank), span.reason
//   mrows   sp500-market.parquet   -> row.m (same row order as the tenure parquet)
//   agg     sp500-aggregates.json  -> data.agg (exit reasons by year, top-10 share)
window.util = {
  floor: 1962.5,
  LAUNCH: 1957.17,                 // the S&P 500's first day, 1957-03-04: no tenure can start earlier
  X_DOMAIN: [1962, 2027],          // shared by every time-axis chart so years line up
  GREY_OG: '#d4d4d4',              // "in the index before 1962" in every chart
  MAX_WIDTH: 960,

  // why a company left (sp500-stints.json left.reason), in stack order. The seven hues
  // pass the dataviz palette validator's adjacent-pair CVD + normal-vision checks in this
  // order; 'other' is a neutral fold on top.
  REASONS: ['acquired', 'merger_of_equals', 'went_private_lbo', 'bankruptcy_or_distress',
            'demoted_size', 'spun_off_or_split_up', 'reincorporated_foreign', 'other'],
  REASON_COLOR: {acquired: '#2a78d6', merger_of_equals: '#1baf7a', went_private_lbo: '#6250d6',
    bankruptcy_or_distress: '#e34948', demoted_size: '#eda100', spun_off_or_split_up: '#008300',
    reincorporated_foreign: '#e87ba4', other: '#a9a9a9', not_a_real_exit: '#cdcdcd', unknown: '#efe6d2',
    still_in: '#d3dbe5'},     // still in: a pale fill in the area charts; the dot charts draw it hollow
  REASON_LABEL: {acquired: 'acquired', merger_of_equals: 'merged', went_private_lbo: 'taken private',
    bankruptcy_or_distress: 'bankrupt', demoted_size: 'dropped: too small', spun_off_or_split_up: 'broken up',
    reincorporated_foreign: 'moved abroad', other: 'other', not_a_real_exit: 'not a real exit', unknown: 'reason unknown',
    still_in: 'still in'},
  REASON_SHORT: {acquired: 'acquired', merger_of_equals: 'merged', went_private_lbo: 'LBO',
    bankruptcy_or_distress: 'bankrupt', demoted_size: 'too small', spun_off_or_split_up: 'broken up',
    reincorporated_foreign: 'abroad', other: 'other', not_a_real_exit: 'not an exit', unknown: '?', still_in: 'still in'},

  // ---- display fixes for build-time artifacts the parquet still carries (round3/README.md
  // "Names"): title-cased acronyms, one typo, two names from the wrong era. Keyed by the raw name.
  NAME_FIX: {'Ibm': 'IBM', '3m': '3M', 'Itt': 'ITT', 'Pvh': 'PVH', 'Adt': 'ADT', 'Ncr Corp.': 'NCR',
    'Nl Industries': 'NL Industries', 'Spx Corp.': 'SPX', 'Usg Corp.': 'USG', 'Jwp Inc.': 'JWP',
    'C&s/sovran': 'C&S/Sovran', 'U.s. Home': 'U.S. Home', 'Pirme Motor Inns': 'Prime Motor Inns',
    'At&t': 'Southwestern Bell / SBC (now AT&T)', 'GE Aerospace': 'General Electric (now GE Aerospace)',
    'Motors Liquidation Company (old General Motors)': 'General Motors (the pre-2009 company)'},
  // tickers: CRSP's last ticker is a bankruptcy "Q" ticker the company never had while it was in
  // the index; show the one it traded under then
  TICKER_FIX: {AAMRQ: 'AMR', ABKFQ: 'ABK', ANRZQ: 'ANR', BHMSQ: 'BS', BTUUQ: 'BTU', CCTYQ: 'CC', CITGQ: 'CIT',
    CPNLQ: 'CPN', DCNAQ: 'DCN', DPHIQ: 'DPH', EKDKQ: 'EK', ENRNQ: 'ENE', FLMIQ: 'FLM', FLTWQ: 'FLE', GAPTQ: 'GAP',
    LEHMQ: 'LEH', MTLQQ: 'GM', MZIAQ: 'MZ', NRTLQ: 'NT', OWENQ: 'OCF', RSHCQ: 'RSH', SUNEQ: 'WFR', UAWGQ: 'U',
    VSTNQ: 'VC', WAMUQ: 'WM', WCOEQ: 'WCOM', WNDXQ: 'WIN'},
  // 2026 ticker changes of current members (round3/r3_build/r1/suggested_relabels.json), by span key
  RELABEL: {'SATS|2026.222': {ticker: 'ECHO'},
    'EQR|2001.92': {ticker: 'VMRK', name: 'Equity Residential (now Vivmark Residential)'},
    'PSKY|1994.745': {ticker: 'SKYD', name: 'Viacom (later CBS, now Skydance)'}},
  // members that joined after the last quarterly sample (2026-09-28), so the parquet has no row for
  // them yet (round3/constituents_2026-11-21.csv). parse() adds them as still-in stints without
  // quarters, and skips any the data already holds.
  AFTER_GRID: [['VYLR', 'Vylor', '2026-10-01'], ['TWLO', 'Twilio', '2026-10-06'], ['OKTA', 'Okta', '2026-11-04']],
  fixName(n){ return util.NAME_FIX[n] || n },
  fixTicker(t){ return util.TICKER_FIX[t] || t },

  // inline turbo colormap (not in the d3 v4 bundle) -> [r,g,b] in 0..1
  turbo(t){
    t = t < 0 ? 0 : t > 1 ? 1 : t
    var r = 0.13572138 + t*(4.61539260 + t*(-42.66032258 + t*(132.13108234 + t*(-152.94239396 + t*59.28637943))))
    var g = 0.09140261 + t*(2.19418839 + t*(4.84296658 + t*(-14.18503333 + t*(4.27729857 + t*2.82956604))))
    var b = 0.10667330 + t*(12.64194608 + t*(-60.58204836 + t*(110.36276771 + t*(-89.90310912 + t*27.34824973))))
    var cc = function(x){ return x < 0 ? 0 : x > 1 ? 1 : x }
    return [cc(r), cc(g), cc(b)]
  },
  turboCss(t){ var c = util.turbo(t); return 'rgb(' + Math.round(255*c[0]) + ',' + Math.round(255*c[1]) + ',' + Math.round(255*c[2]) + ')' },
  hexRgb(h){ return [1, 3, 5].map(function(i){ return parseInt(h.substr(i, 2), 16) / 255 }) },

  esc(s){ return String(s == null ? '' : s).replace(/[&<>]/g, function(c){ return c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;' }) },

  // clear a chart div for a redraw. d3.conventions writes an inline width/height onto
  // the div it is given; drop that too, or chartWidth() reads back the old width and
  // the chart never follows a resize.
  resetChart(selector){ return d3.select(selector).html('').attr('style', null) },

  // container-measured width, capped; every chart uses this so edges align
  chartWidth(sel){
    var w = sel.node() && sel.node().getBoundingClientRect().width
    return Math.min(w || (window.innerWidth - 28), util.MAX_WIDTH)
  },
  isMobile(sel){ return util.chartWidth(sel) < 620 },

  // the current d3 event's pointer: the mouse event itself, or its first touch
  evt(){
    var e = d3.event
    var t = e && ((e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]))
    return t || e
  },
  // pointer position in `node`'s coordinates, for mouse and touch events alike
  pointer(node){
    var e = d3.event
    var t = e && e.changedTouches && e.changedTouches[0]
    return t ? d3.touch(node, t.identifier) : d3.mouse(node)
  },
  // hover handlers also run on touch: a tap or a drag shows the card, and it stays up
  // until the next touch outside a chart
  hover(sel, onMove, onOut){
    sel.on('mousemove', onMove).on('mouseout', onOut).on('touchstart.tip touchmove.tip', onMove)
    return sel
  },

  // pointer position relative to `node` (a canvas), at the centre of the CSS pixel under
  // the cursor, measured from where the browser paints the canvas: its top-left corner
  // snapped to a device pixel. Mouse events report whole CSS pixels, so d3.mouse's
  // unsnapped corner coordinate names the row above the painted 1px rows about half
  // the time.
  pixelPoint(node){
    var e = util.evt(), r = node.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
    var cx = e.clientX, cy = e.clientY
    if (cx === Math.round(cx)) cx += 0.5
    if (cy === Math.round(cy)) cy += 0.5
    return [cx - Math.round(r.left * dpr) / dpr, cy - Math.round(r.top * dpr) / dpr]
  },

  // tooltip: .sp500-tt is position:fixed, so anchor to the viewport (clientX/Y). Flips
  // left / up near the right / bottom edge and stays 8px inside the viewport.
  placeTip(){
    var tt = window.ttSel, node = tt.node(), off = 14, pad = 8
    var tw = (node && node.offsetWidth) || 200, th = (node && node.offsetHeight) || 150
    var e = util.evt(), x = e.clientX, y = e.clientY, vw = window.innerWidth, vh = window.innerHeight
    var lft = x + off
    if (lft + tw > vw - pad) lft = x - off - tw
    lft = Math.max(pad, Math.min(vw - pad - tw, lft))
    var top = y + off
    if (top + th > vh - pad) top = y - off - th
    top = Math.max(pad, Math.min(vh - pad - th, top))
    tt.st({left: lft + 'px', top: top + 'px'})
  },
  showTip(html){ window.ttSel.classed('tooltip-hidden', false).html(html); util.placeTip() },
  hideTip(){ window.ttSel.classed('tooltip-hidden', true) },

  fmtUsd(v){
    if (v == null || isNaN(v)) return '—'
    if (v >= 1e12) return '$' + (v / 1e12).toFixed(1) + 'T'
    if (v >= 1e10) return '$' + Math.round(v / 1e9) + 'B'
    if (v >= 1e9) return '$' + (v / 1e9).toFixed(1) + 'B'
    return '$' + Math.round(v / 1e6) + 'M'
  },
  fmtPct(v, signed){ var r = Math.round(v * 100); return (signed && r > 0 ? '+' : '') + (r < 0 ? '−' + -r : r) + '%' },
  decLabel(d){ return String(d).slice(2) + 's' },     // 1960 -> '60s', 2000 -> '00s'
  // 'YYYY-MM-DD' -> decimal year, the parquet's convention: y + (day of year - 1) / 365.25
  decDate(s){ var y = +s.slice(0, 4); return y + (Date.UTC(y, +s.slice(5, 7) - 1, +s.slice(8, 10)) - Date.UTC(y, 0, 1)) / 864e5 / 365.25 },
  // the as-of date as 'Nov 21' (short) or 'Nov 21, 2026'
  asOfLabel(data, short){
    var s = data.asOfDate
    if (!s) return String(Math.floor(data.asOf))
    var M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'June', 'July', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec']
    return M[+s.slice(5, 7) - 1] + ' ' + (+s.slice(8, 10)) + (short ? '' : ', ' + s.slice(0, 4))
  },

  // one wording for every chart's hover card. opts: {atYear, atQ} adds a "tenure at this quarter" row
  tipHtml(s, opts){
    opts = opts || {}
    var name = s.name || s.ticker || s.id
    var joined = s.og ? 'by mid-1962' : Math.floor(s.start)
    var total = (s.og ? '&ge; ' : '') + s.tenure.toFixed(1) + ' yrs'
    var html = '<div class="tt-tick">' + util.esc(name) + '</div>'
    if (s.ticker && s.ticker !== '?' && s.ticker !== name) html += '<div class="tt-row">' + util.esc(s.ticker) + '</div>'
    html += '<div class="tt-row">joined <b>' + joined + '</b></div>'
    if (s.stillIn) html += '<div class="tt-row"><b>still in</b></div>'
    else {
      var why = s.reason && s.reason !== 'unknown' ? ' &middot; ' + util.REASON_LABEL[s.reason] : ''
      html += '<div class="tt-row">left <b>' + Math.floor(s.exit) + '</b>' + why + '</div>'
      var left = s.facts && s.facts.left
      if (left && left.acquirer && /acquired|merger|lbo/.test(s.reason)) html += '<div class="tt-row tt-by">by ' + util.esc(left.acquirer) + '</div>'
    }
    if (opts.atYear != null){
      var at = Math.max(0, opts.atYear - s.start)
      html += '<div class="tt-row">tenure then <b>' + (s.og ? '&ge; ' : '') + at.toFixed(1) + ' yrs</b></div>'
    }
    html += '<div class="tt-row">total <b>' + total + '</b></div>'
    // one span across a merger or relisting that CRSP counts as a new line (16 stints)
    var tr = s.facts && s.facts.transitions
    if (tr) tr.forEach(function(d){
      var what = /acquired|merger/.test(d.out) ? 'merger' : d.in === 'spinoff' ? 'spin-off' : 'relisting'
      html += '<div class="tt-row tt-by">one span across its ' + d.date.slice(0, 4) + ' ' + what + ', where CRSP starts a new line</div>'
    })
    if (s.afterGrid) html += '<div class="tt-row tt-by">joined after the last quarterly sample</div>'
    if (opts.extra) html += opts.extra
    if (opts.atQ) html += '<div class="tt-q">' + util.esc(opts.atQ) + '</div>'
    return html
  },

  // ggplot panel chrome (house style) for a d3.conventions chart: #EAECED panel,
  // white grid lines at the ticks, no domain line, no tick marks
  ggAxes(c, opts){
    opts = opts || {}
    var gg = c.svg.append('g.gg').lower()
    gg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    if (opts.yTicks) gg.appendMany('line', opts.yTicks).at({x1: 0, x2: c.width, y1: c.y, y2: c.y, stroke: '#fff', strokeWidth: 1})
    if (opts.xTicks) gg.appendMany('line', opts.xTicks).at({y1: 0, y2: c.height, x1: c.x, x2: c.x, stroke: '#fff', strokeWidth: 1})
    d3.drawAxis(c)
    if (opts.noY) c.svg.select('.y').remove()
    c.svg.selectAll('.x, .y').classed('axis', 1)
    c.svg.selectAll('.domain').remove()
    c.svg.selectAll('.tick line').st({display: 'none'})
    c.svg.selectAll('.x text').at({y: 9, fontSize: 11, fill: '#8a8a8a'})
    c.svg.selectAll('.y text').at({x: -6, fontSize: 11, fill: '#8a8a8a'})
    return gg
  },

  // a row of square toggle buttons; `get`/`set` read and write the persisted choice.
  // Built once per draw; the click handler only restyles them.
  buttons(parent, items, get, set){
    var row = parent.append('span.sp-toggle')
    var btns = row.appendMany('button', items)
      .classed('on', function(d){ return d[0] === get() })
      .text(function(d){ return d[1] })
      .on('click', function(d){ set(d[0]); btns.classed('on', function(e){ return e[0] === get() }) })
    return btns
  },

  // html swatch legend for the exit reasons (wraps on phones). opts.hollowStillIn draws
  // 'still in' as the hollow dot of the dot charts instead of the pale area fill.
  reasonLegendHtml(parent, keys, opts){
    opts = opts || {}
    parent.classed('sp-legend', true)
    var it = parent.appendMany('span.sp-key', keys)
    // plain d3 .style: jetpack's .st chokes on a null from a style function
    it.append('i')
      .style('background', function(k){ return k === 'still_in' && opts.hollowStillIn ? '#fff' : util.REASON_COLOR[k] })
      .style('border', function(k){ return k === 'still_in' ? '1px solid #9aa6b8' : null })
      .style('border-radius', function(k){ return k === 'still_in' && opts.hollowStillIn ? '50%' : null })
    it.append('span').text(function(k){ return util.REASON_LABEL[k] })
    return it
  },
  // the legend keys a chart needs: the exit reasons, plus 'not a real exit' / 'reason unknown'
  // only when some span has them, plus 'still in'
  legendKeys(data){
    var has = {}
    data.spans.forEach(function(s){ has[s.reason] = 1 })
    return util.REASONS.concat(['not_a_real_exit', 'unknown'].filter(function(k){ return has[k] }), ['still_in'])
  },

  parse(rows, extra){
    extra = extra || {}
    var floor = util.floor
    var byQ = d3.nestBy(rows, d => d.q)
    byQ.forEach(c => { c.q = c.key; c.t = c[0].t })
    byQ.sort((a,b) => a.t - b.t)
    var firstT = byQ[0].t, lastT = byQ[byQ.length - 1].t
    var asOf = d3.max(rows, d => d.exit_year)

    // market rows are aligned with the tenure rows (same order); refuse them if not
    var mrows = extra.mrows || null
    if (mrows && (mrows.length !== rows.length || rows.some((d, i) => mrows[i].id !== d.id || mrows[i].q !== d.q))){
      console.warn('sp500-market.parquet is not row-aligned with sp500-tenure.parquet; market charts disabled')
      mrows = null
    }
    rows.forEach((d, i) => {
      d.og = d.entry_year == null || d.entry_year <= floor
      d.ten = Math.max(0, d.t - (d.og ? floor : d.entry_year))
      d.m = mrows ? mrows[i] : null
    })

    // per-company stints: group by UNIQUE id + entry (separate re-entry stints)
    var facts = (extra.stints && extra.stints.stints) || null
    var spanByKey = {}
    var spans = d3.nestBy(rows.filter(d => d.id), d => d.id + '|' + d.entry_year)
      .map(g => {
        var ts = g.map(d => d.t), og = g[0].og, exit = g[0].exit_year, stillIn = exit >= asOf
        var enter_t = d3.min(ts), f = facts ? facts[g.key] || null : null
        var start = og ? floor : g[0].entry_year, end = stillIn ? asOf : exit
        // a stint whose rows begin years after its entry date (TMC.A: CRSP line from 1975, rows
        // from 1995, when it took the old Times Mirror's seat) starts at its add event, or else
        // its first row, so the company isn't drawn twice for the years between
        if (!og && enter_t - start > 1){
          var j = f && f.joined && f.joined.date
          start = j ? util.decDate(j) : enter_t - 0.25
          g.forEach(d => { d.ten = Math.max(0, d.t - start) })
        }
        var reason = stillIn ? 'still_in' : (f && f.left && f.left.reason) || 'unknown'
        var fix = util.RELABEL[g.key] || {}
        var s = {key: g.key, id: g[0].id, ticker: fix.ticker || util.fixTicker(g[0].ticker),
                 name: fix.name || util.fixName(g[0].name), entry: g[0].entry_year,
                 enter_t: enter_t, exit_t: d3.max(ts) + 0.25, exit: exit, stillIn: stillIn, og: og,
                 start: start, end: end, tenure: Math.max(0, end - start),
                 facts: f, reason: reason, rows: g}
        spanByKey[s.key] = s
        return s
      })
    var ids = {}
    spans.forEach(s => { ids[s.id] = 1 })
    util.AFTER_GRID.forEach(a => {
      var entry = util.decDate(a[2])
      if (ids[a[0]] || entry <= lastT || entry > asOf) return
      var s = {key: a[0] + '|' + entry, id: a[0], ticker: a[0], name: a[1], entry: entry, enter_t: null, exit_t: null,
               exit: asOf, stillIn: true, og: false, start: entry, end: asOf, tenure: asOf - entry,
               facts: null, reason: 'still_in', rows: [], afterGrid: true}
      spans.push(s)
      spanByKey[s.key] = s
    })

    // per-quarter deciles of `ten` + censored (OG) share. OG members carry a lower
    // bound (t - floor) that is larger than any datable tenure, so they fill the top
    // ranks n0..n-1. A decile is measured only where its interpolation uses no OG value.
    var P = [10,20,30,40,50,60,70,80,90]
    var pctSeries = byQ.map(c => {
      var ten = c.map(d => d.ten).sort((a,b)=>a-b), n = ten.length
      var nOg = 0; c.forEach(d => { if (d.og) nOg++ })
      var n0 = n - nOg
      var o = {t: c.t, q: c.q, n: n, cens: nOg / n, meas: {}}
      P.forEach(p => {
        var i = (n-1)*p/100, lo = Math.floor(i), hi = Math.min(i > lo ? lo + 1 : lo, n - 1)
        o['p'+p] = ten[lo] + (ten[Math.min(lo+1, n-1)] - ten[lo])*(i - lo)
        o.meas['p'+p] = hi < n0
      })
      return o
    })

    var asOfDate = (extra.stints && extra.stints.meta && extra.stints.meta.built) || (extra.agg && extra.agg.built) || null
    return {rows, columns: byQ, pctSeries, spans, spanByKey, pcts: P, floor, firstT, lastT, asOf, asOfDate,
            hasFacts: !!facts, hasMarket: !!mrows, agg: extra.agg || null}
  }
}

// a touch outside the charts puts the hover card away (touch has no mouseout)
document.addEventListener('touchstart', function(e){
  var t = e.target
  if (!(t.closest && t.closest('.sp500 .chart canvas, .sp500 .chart svg'))) util.hideTip()
}, {passive: true})
