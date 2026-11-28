// Returns against the S&P 500 (sp500-stints.json; each stock's total return over the
// same days as the S&P 500 total-return index):
//   1. pre12: the 12 months before a company joined, by join date
//   2. post12: the 12 months after it left, by exit date (only firms that kept trading)
// Both on a log scale of 1 + excess return, (1 + stock) / (1 + index), with a
// running median. Returns are CRSP's monthly file (monthly panel); years before 1990
// are veiled ("survivors only") only if most early leavers lack a series.
//   3. tr.excess_ann: the annualised excess return over the whole stint, one dot per
// stint, in rows by how it ended. Sample: series covering >= 3 years and >= 80% of
// the tenure (findings.py's tenure sample). Hollow: price only (no dividends), if any.
window.drawReturns = function(data){
  var sel = util.resetChart('.c-returns .chart')
  if (!sel.node()) return
  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Returns against the S&P 500: before joining, after leaving, and while in')
  if (data.pending){ sel.append('div.sp-note').text('Loading…'); return }
  if (!data.hasFacts){ sel.append('div.sp-note').text('Return data did not load.'); return }

  var isMobile = util.isMobile(sel), totalWidth = util.chartWidth(sel)
  var NAVY = '#1d3557', SURV = 1990
  // the share of the companies that left before 1990 with a return series: veil those years only when it is thin
  var early = data.spans.filter(function(s){ return !s.stillIn && s.exit < SURV })
  var earlyTr = early.filter(function(s){ return s.facts && s.facts.tr }).length
  var survOnly = early.length && earlyTr / early.length < 0.5
  function pct(v){ var r = Math.round(100 * v); return (r > 0 ? '+' : r < 0 ? '−' : '') + Math.abs(r) + '%' }
  function vsLine(label, o){
    return '<div class="tt-row">' + label + ' <b>' + pct(o.excess) + '</b> vs the S&amp;P 500</div>'
      + '<div class="tt-row tt-by">stock ' + pct(o.ret) + ', index ' + pct(o.bench) + (o.basis === 'price' ? ', price only' : '') + '</div>'
  }

  // ---------------- panels 1 and 2: scatter by date ----------------
  function scatter(opts){
    var pts = data.spans.filter(opts.has).map(function(s){
      var o = opts.get(s)
      return {s: s, t: opts.date(s), v: 1 + o.excess, o: o}
    }).filter(function(d){ return d.t != null && d.v > 0 })
    if (!pts.length) return
    pts.sort(function(a, b){ return a.t - b.t })

    var panel = sel.append('div.rt-panel')
    panel.append('div.sp-label').text(opts.label + ' (' + pts.length + ' companies)')
    if (opts.legend) opts.legend(panel)
    // phones: 10px wider than the other time axes, for the '+300%' labels
    var margin = {top: 6, right: isMobile ? 14 : 24, bottom: 28, left: isMobile ? 46 : 50}
    var c = d3.conventions({sel: panel.append('div'), totalWidth: totalWidth, height: isMobile ? 190 : 230, margin: margin})
    c.x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, c.width])
    // the 1st-99th percentile, out to powers of 2; the rest sit on the edge
    var q = pts.map(function(d){ return d.v }).sort(d3.ascending)
    var lo = Math.pow(2, Math.floor(Math.log2(Math.min(1, d3.quantile(q, 0.01)))))
    var hi = Math.pow(2, Math.ceil(Math.log2(Math.max(1, d3.quantile(q, 0.99)))))
    c.y = d3.scaleLog().base(2).domain([lo, hi]).range([c.height, 0]).clamp(true)
    var yTicks = d3.range(Math.log2(lo), Math.log2(hi) + 1e-9).map(function(e){ return Math.pow(2, e) })
    if (yTicks.length > 6) yTicks = yTicks.filter(function(v, i){ return (Math.log2(v) - Math.log2(lo)) % 2 === 0 || v === 1 })
    var xTicks = c.x.ticks(isMobile ? 5 : 8)
    c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8).tickFormat(d3.format('d'))
    c.yAxis = d3.axisLeft(c.y).tickValues(yTicks).tickFormat(function(v){ return pct(v - 1) })
    util.ggAxes(c, {yTicks: yTicks, xTicks: xTicks})
    c.svg.append('line').at({x1: 0, x2: c.width, y1: c.y(1), y2: c.y(1), stroke: '#a7adb3', strokeWidth: 1})

    var r = isMobile ? 1.8 : 2.2
    c.svg.append('g').appendMany('circle', pts).at({cx: function(d){ return c.x(d.t) }, cy: function(d){ return c.y(d.v) }, r: r,
      fill: function(d){ return opts.color(d.s) }, opacity: 0.6})

    // running median of log(1 + excess) over +-2.5 years, where >= 10 companies are in the window
    var med = [], t0 = Math.ceil(pts[0].t * 4) / 4, t1 = pts[pts.length - 1].t
    for (var t = t0; t <= t1; t += 0.25){
      var w = pts.filter(function(d){ return Math.abs(d.t - t) <= 2.5 })
      med.push({t: t, v: w.length >= 10 ? Math.exp(d3.median(w, function(d){ return Math.log(d.v) })) : null})
    }
    var ml = d3.line().defined(function(d){ return d.v != null }).x(function(d){ return c.x(d.t) }).y(function(d){ return c.y(d.v) })
    c.svg.append('path').at({d: ml(med), fill: 'none', stroke: '#fff', strokeWidth: 4.5, strokeLinejoin: 'round'})
    c.svg.append('path').at({d: ml(med), fill: 'none', stroke: NAVY, strokeWidth: 2.2, strokeLinejoin: 'round'})
    var lastM = med.filter(function(d){ return d.v != null }).pop()
    if (lastM) c.svg.append('text').text('median').at({x: c.x(lastM.t) - 4, y: c.y(lastM.v) - 7, textAnchor: 'end', fontSize: 10.5,
      fontWeight: 600, fill: NAVY, stroke: '#EAECED', strokeWidth: 2.6}).st({paintOrder: 'stroke'})

    // where the only prices before 1990 are for firms still listed today
    if (survOnly){
      var vx = c.x(SURV)
      c.svg.append('rect').at({width: vx, height: c.height, fill: '#fff', opacity: 0.55}).st({pointerEvents: 'none'})
      c.svg.append('text').text('survivors only').at({x: 6, y: 13, fontSize: 10, fill: '#777'})
    }

    var hiDot = c.svg.append('circle').at({r: r + 2, fill: 'none', stroke: '#111', strokeWidth: 1.5}).st({display: 'none', pointerEvents: 'none'})
    util.hover(c.svg.append('rect').at({width: c.width, height: c.height, fill: 'transparent'}), function(){
      var p = util.pointer(this), best = null, bd = 100
      pts.forEach(function(d){ var dx = c.x(d.t) - p[0], dy = c.y(d.v) - p[1], dd = dx * dx + dy * dy; if (dd < bd){ bd = dd; best = d } })
      if (!best){ hiDot.st({display: 'none'}); return util.hideTip() }
      hiDot.at({cx: c.x(best.t), cy: c.y(best.v)}).st({display: null})
      util.showTip(util.tipHtml(best.s, {extra: vsLine(opts.tipLabel, best.o)}))
    }, function(){ hiDot.st({display: 'none'}); util.hideTip() })
  }

  scatter({label: 'The 12 months before joining, by join date', tipLabel: '12 months before joining:',
    has: function(s){ return s.facts && s.facts.pre12 && s.facts.joined && s.facts.joined.date },
    get: function(s){ return s.facts.pre12 }, date: function(s){ return util.decDate(s.facts.joined.date) },
    color: function(){ return NAVY }})
  scatter({label: 'The 12 months after leaving, by exit date, for companies that kept trading', tipLabel: '12 months after leaving:',
    has: function(s){ return s.facts && s.facts.post12 && s.facts.left && s.facts.left.date },
    get: function(s){ return s.facts.post12 }, date: function(s){ return util.decDate(s.facts.left.date) },
    color: function(s){ return util.REASON_COLOR[s.reason] || util.REASON_COLOR.unknown },
    legend: function(panel){
      var has = {}
      data.spans.forEach(function(s){ if (s.facts && s.facts.post12) has[s.reason] = 1 })
      util.reasonLegendHtml(panel.append('div'), util.REASONS.concat(['not_a_real_exit']).filter(function(k){ return has[k] }))
    }})

  // ---------------- panel 3: whole-stint excess return, by how the stint ended ----------------
  var items = data.spans.filter(function(s){ var t = s.facts && s.facts.tr; return t && t.years >= 3 && t.cover >= 0.8 && t.excess_ann != null })
    .map(function(s){ return {s: s, v: s.facts.tr.excess_ann, tr: s.facts.tr} })
  if (!items.length) return
  var ORDER = ['still_in', 'demoted_size', 'acquired', 'bankruptcy_or_distress', 'spun_off_or_split_up', 'went_private_lbo', 'merger_of_equals']
  var LBL = isMobile ? util.REASON_SHORT : util.REASON_LABEL
  var rows = ORDER.map(function(k){ return {key: k, label: LBL[k], items: items.filter(function(d){ return d.s.reason === k })} })
  var rest = items.filter(function(d){ return ORDER.indexOf(d.s.reason) < 0 })
  if (rest.length) rows.push({key: 'other', label: 'other', items: rest})
  rows = rows.filter(function(r){ return r.items.length })

  var panel = sel.append('div.rt-panel')
  panel.append('div.sp-label').text('The whole stint: yearly return minus the S&P 500’s, by how it ended (' + items.length
    + ' companies with a return series over at least 3 years and 80% of their stint)')
  var X0 = -0.4, X1 = 0.3
  var margin = {top: 4, right: isMobile ? 20 : 22, bottom: 38, left: isMobile ? 70 : 134}
  var W = totalWidth - margin.left - margin.right
  var dotR = isMobile ? 1.6 : 2.1, gap = 2 * dotR + (isMobile ? 0.4 : 0.6), maxStack = isMobile ? 70 : 60
  // the widest bin, of 0.5, 1 or 2 points a year, whose busiest stack fits in maxStack px
  var lay
  ;[0.005, 0.01, 0.02].some(function(bw){
    var binPx = W * bw / (X1 - X0), cols = Math.max(1, Math.floor(binPx / gap)), lev = 0
    rows.forEach(function(row){
      var n = {}
      row.items.forEach(function(d){ var b = Math.floor((Math.max(X0, Math.min(X1 - 1e-9, d.v)) - X0) / bw); n[b] = (n[b] || 0) + 1 })
      d3.values(n).forEach(function(v){ lev = Math.max(lev, Math.ceil(v / cols)) })
    })
    lay = {bw: bw, binPx: binPx, cols: cols, lev: lev}
    return lev * gap <= maxStack
  })
  var colW = lay.binPx / lay.cols, y0 = 0
  rows.forEach(function(row){
    row.items.sort(function(a, b){ return a.v - b.v })
    row.bins = d3.nestBy(row.items, function(d){ return Math.floor((Math.max(X0, Math.min(X1 - 1e-9, d.v)) - X0) / lay.bw) })
    var lev = d3.max(row.bins, function(b){ return Math.ceil(b.length / lay.cols) })
    row.top = y0
    row.h = Math.max(30, lev * gap + 22)
    row.base = y0 + row.h - 10
    y0 += row.h
  })
  var c = d3.conventions({sel: panel.append('div'), totalWidth: totalWidth, height: y0, margin: margin})
  c.x = d3.scaleLinear().domain([X0, X1]).range([0, c.width])
  var xTicks = d3.range(X0, X1 + 1e-9, 0.1)
  c.xAxis = d3.axisBottom(c.x).tickValues(xTicks).tickFormat(function(v){ return pct(v) })
  util.ggAxes(c, {xTicks: xTicks, noY: true})
  c.svg.append('line').at({x1: c.x(0), x2: c.x(0), y1: 0, y2: c.height, stroke: '#a7adb3', strokeWidth: 1})

  rows.forEach(function(row){
    row.bins.forEach(function(bin){
      var bx = c.x(X0 + +bin.key * lay.bw)
      bin.forEach(function(d, i){ d._x = bx + (i % lay.cols + 0.5) * colW; d._y = row.base - Math.floor(i / lay.cols) * gap })
    })
    c.svg.append('text').text(row.label).at({x: -10, y: row.base - 1, textAnchor: 'end', fontSize: 12, fontWeight: 600, fill: '#444'})
    c.svg.append('text').text(row.items.length).at({x: -10, y: row.base + 11, textAnchor: 'end', fontSize: 9.5, fill: '#aaa'})
    var med = d3.median(row.items, function(d){ return d.v })
    c.svg.append('line').at({x1: c.x(med), x2: c.x(med), y1: row.base + 4, y2: row.top + 12, stroke: NAVY, strokeWidth: 1, opacity: 0.5})
    c.svg.append('text').text('med ' + pct(med) + (isMobile ? '' : ' a year')).at({x: c.x(med) + 3, y: row.top + 10, fontSize: 9, fill: NAVY, opacity: 0.75})
    var key = row.key
    util.hover(c.svg.appendMany('circle', row.items).at({cx: function(d){ return d._x }, cy: function(d){ return d._y }, r: dotR,
      fill: function(d){ return d.tr.basis === 'price' ? '#fff' : key === 'still_in' ? '#9aa6b8' : util.REASON_COLOR[d.s.reason] || util.REASON_COLOR.other },
      stroke: function(d){ return d.tr.basis === 'price' ? util.REASON_COLOR[d.s.reason] || '#888' : 'none' }, strokeWidth: 1}),
    function(d){
      util.showTip(util.tipHtml(d.s, {extra: '<div class="tt-row">while in <b>' + pct(d.v) + ' a year</b> vs the S&amp;P 500</div>'
        + '<div class="tt-row tt-by">' + d.tr.from.slice(0, 4) + '–' + d.tr.to.slice(0, 4) + ', ' + Math.round(100 * d.tr.cover) + '% of the stint'
        + (d.tr.basis === 'price' ? ', price only (no dividends)' : '') + '</div>'}))
    }, util.hideTip)
  })
  c.svg.append('text').text('yearly return minus the S&P 500’s, while in the index →').at({x: 0, y: c.height + 30, fontSize: 10.5, fill: '#999'})

  var nPrice = items.filter(function(d){ return d.tr.basis === 'price' }).length
  sel.append('div.sp-credit').text((survOnly ? 'Of the ' + early.length + ' companies that left before ' + SURV + ', ' + earlyTr
    + ' have a return series, so these returns lean on survivors. ' : '')
    + (nPrice ? 'Hollow dots (' + nPrice + ') are price only, without dividends. ' : '') + 'Values past the axis sit on its edge.')
}
