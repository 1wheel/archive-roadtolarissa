// The panel beside the chart (under it on phones): a fixed-height readout for whatever is pointed at or picked,
// the companies on the chart as removable chips with a search box, and the per-employee leaders as a list that
// doubles as the key to the grey names on the chart.
window.S = window.S || {}
S.ui = {}
;(function(){
  var st, M
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  // $1.2B, $340k: rounded to `sig` significant digits first, then given a unit, so $999.6k prints as $1M
  S.usd = function(v, sig){
    if (v == null || !isFinite(v)) return '–'
    var a = +Math.abs(v).toPrecision(sig || 3)
    var U = a >= 1e12 ? [1e12, 'T'] : a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : a >= 1e3 ? [1e3, 'k'] : [1, '']
    return (v < 0 ? '−' : '') + '$' + +(a/U[0]).toPrecision(sig || 3) + U[1]
  }
  var comma = d3.format(',')
  S.MEASURE = {rev: 'revenue', prof: 'profit', value: 'market value'}

  // the figure a row shows for a measure, per employee, two digits ('~' marks estimates, '≤' a headcount that is
  // a floor, so the figure is at most this)
  S.perText = function(r, m){
    var v = M.realV[m][r._i]
    if (v !== v || !(r.emp > 0)) return ''
    return (r.empFloor ? '≤' : S.isEst(r, m) ? '~' : '') + S.usd(v/r.emp, 2)
  }
  // what a label prints: per employee, or the total when the chart's vertical axis is the total
  S.valText = function(r, m, f){
    if (f != 'tot') return S.perText(r, m)
    var v = M.realV[m][r._i]
    if (v !== v) return ''
    return (S.isEst(r, m) ? '~' : '') + S.usd(v, 2)
  }
  var mark = (s, m) => m == 'rev' && s.gross ? '*' : s.dagger ? '†' : ''
  S.mark = mark

  // '2025', 'Year to Jan 2026', '12 months to Sep 2026', 'Mar 3, 2025'
  S.period = function(r, m){
    if (m == 'value'){
      var d = r.valueDate ? r.valueDate.split('-') : null
      if (r.scope == 'bulk' && !d) return 'End of ' + r.year
      if (d) return MONTHS[+d[1] - 1] + ' ' + (+d[2] || 1) + ', ' + d[0]
    }
    if (r.scope == 'bulk') return String(r.year)
    var d = r.date ? r.date.split('-') : null, mon = d ? MONTHS[+d[1] - 1] : ''
    if (r.kind == 'ttm') return '12 months to ' + mon + ' ' + d[0]
    if (r.kind == 'event') return mon + ' ' + (+d[2]) + ', ' + d[0]
    if (!d || +d[1] == 12) return String(r.year)
    // a fiscal year that ends early in the next calendar year counts to the year it mostly covers
    return (+d[0] != r.year ? r.year + ', year to ' : 'Year to ') + mon + ' ' + d[0]
  }

  var HOSTS = {
    'sec.gov': 'SEC filing', 'money.cnn.com': 'Fortune 500', 'fortune.com': 'Fortune', 'companiesmarketcap.com': 'companiesmarketcap.com',
    'finance.yahoo.com': 'Yahoo Finance', 'techcrunch.com': 'TechCrunch', 'cnbc.com': 'CNBC', 'reuters.com': 'Reuters',
    'bloomberg.com': 'Bloomberg', 'ft.com': 'Financial Times', 'wsj.com': 'Wall Street Journal', 'forbes.com': 'Forbes',
    'stockanalysis.com': 'stockanalysis.com', 'find-and-update.company-information.service.gov.uk': 'Companies House',
    'businessinsider.com': 'Business Insider', 'theinformation.com': 'The Information', 'en.wikipedia.org': 'Wikipedia',
    'nytimes.com': 'New York Times', 'theverge.com': 'The Verge', 'wired.com': 'Wired', 'cnn.com': 'CNN',
  }
  function publisher(u){
    if (!/^https?:/.test(u)) return u
    var archived = false, host
    try {
      var url = new URL(u)
      host = url.hostname.replace(/^www\./, '')
      if (host == 'web.archive.org'){
        var m = u.match(/\/web\/[^/]+\/(?:https?:\/\/)?([^/:]+)/)
        if (m){ host = m[1].replace(/^www\./, ''); archived = true }
      }
    } catch (e){ return u }
    var name = HOSTS[host] || (/cloudfront\.net$|amazonaws\.com$/.test(host) ? 'company report' : host)
    return name + (archived ? ' (archived)' : '')
  }

  // on a phone the chart is above the panel: bring it back into view after a pick from the panel
  function showChart(){
    if (window.innerWidth >= 900) return
    var el = document.querySelector('.hv .chart-col'), b = el.getBoundingClientRect()
    if (b.top < 0 || b.top > window.innerHeight*.5) window.scrollTo({top: window.scrollY + b.top - 8, behavior: 'smooth'})
  }
  S.ui.showChart = showChart

  function initSearch(){
    var input = d3.select('.hv .search'), sug = d3.select('.hv .suggest'), active = -1, hits = []
    function show(){
      var q = S.fold(input.property('value').trim())
      if (!q){ sug.classed('open', false).html(''); hits = []; S.chart && S.chart.preview(null); return }
      var re = new RegExp('(^|[^a-z0-9])' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      hits = M.series.map(s => {
        var rank = s.tickers.indexOf(q) > -1 ? 0 : S.fold(s.short).indexOf(q) == 0 ? 1 : re.test(s.search) ? 2 : s.search.indexOf(q) > -1 ? 3 : 9
        return {s, rank}
      }).filter(d => d.rank < 9)
        .sort((a, b) => a.rank - b.rank || b.s.curated - a.s.curated || b.s.rows.length - a.s.rows.length)
        .slice(0, 12)
      active = hits.length ? 0 : -1
      render()
    }
    function render(){
      sug.html('').classed('open', true)
      if (!hits.length){ sug.append('div.none').text('No company matches “' + input.property('value').trim() + '”'); S.chart && S.chart.preview(null); return }
      sug.appendMany('button', hits).attr('type', 'button')
        .classed('active', (d, i) => i == active)
        .classed('on', d => st.highlights.indexOf(d.s.id) > -1)
        .on('mousedown', d => { d3.event.preventDefault(); pick(d.s) })
        .on('mouseenter', (d, i) => { active = i; sug.selectAll('button').classed('active', (e, j) => j == active); preview() })
        .each(function(d){
          var b = d3.select(this)
          b.append('span').text(d.s.short)
          b.append('span.n').text(d.s.years ? d.s.years[0] + (d.s.years[1] > d.s.years[0] ? '–' + d.s.years[1] : '') : '')
        })
      preview()
    }
    // the highlighted suggestion lights its line on the chart
    function preview(){ if (S.chart && hits[active] && st.view == 'one') S.chart.preview(hits[active].s) }
    function pick(s){
      input.property('value', '')
      sug.classed('open', false).html(''); hits = []
      S.chart && S.chart.preview(null)
      if (st.view == 'grid') S.setView('one')
      // picking a company that is already on the chart takes it off
      if (st.highlights.indexOf(s.id) > -1) S.chart && S.chart.removeHighlight(s.id)
      else { S.chart && S.chart.addHighlight(s.id, true); showChart() }
    }
    input
      .on('input', show)
      .on('focus', show)
      .on('blur', () => setTimeout(() => { sug.classed('open', false); S.chart && S.chart.preview(null) }, 150))
      .on('keydown', function(){
        var k = d3.event.key
        if (k == 'ArrowDown' || k == 'ArrowUp'){
          if (!hits.length) return
          active = (active + (k == 'ArrowDown' ? 1 : -1) + hits.length) % hits.length
          render(); d3.event.preventDefault()
        } else if (k == 'Enter' && hits[active]){
          pick(hits[active].s)
        } else if (k == 'Escape'){
          input.property('value', ''); sug.classed('open', false); S.chart && S.chart.preview(null)
        }
      })
  }

  S.ui.init = function(){
    st = S.state; M = S.model
    initSearch()
    d3.select('.hv .year-ctl .play').on('click', () => S.chart && S.chart.togglePlay())
    // all years is a state, not a toggle: pressing it while it is on does nothing
    d3.select('.hv .year-ctl .all').on('click', () => { if (st.year != null) S.chart && S.chart.setYear(null) })
  }

  S.ui.update = function(){ S.ui.readout(); chips(); S.ui.ranks() }

  // ---------- readout ----------
  S.ui.readout = function(){
    var el = d3.select('.hv .readout').html('')
    var m = st.measure, h = st.hover || st.sel
    if (h && !h.r) h = null
    // the list of leaders marks the company being pointed at
    d3.selectAll('.hv .rk-row').classed('hover', d => !!(h && d && d.s == h.s))
    var Y = st.year == null ? S.Y1 : Math.floor(st.year + 1e-6)
    if (!h){
      var med = M.median[m][Y]
      el.classed('bench', true)
      el.append('div.ro-k').text(S.MEASURE[m] + ' per employee')
      el.append('div.ro-big').text(med ? S.usd(med.v, 3) : '–')
      el.append('div.ro-name').text(med && med.year < 1995 ? 'Median S&P 500 industrial' : 'Median S&P 500 company')
      el.append('div.ro-line').text(med ? (med.year < Y - 1 ? med.year + ' list, held through ' + Y : String(med.year)) + ' · ' + comma(med.n) + ' companies' : '')
      if (med && med.year < 1995) el.append('div.ro-line.ro-dim').text('Fortune’s list covered industrial companies only')
      // and the #1: what it earns, over how many staff, against the median
      var top = M.ranking(m, st.year == null ? null : Y)[0]
      if (top){
        var tv = M.realV[m][top.r._i], tr = M.rankYear(top.r, m)
        var one = el.append('div.ro-top')
        one.append('div.ro-k').text('#1, ' + (st.year == null ? 'any year' : Y))
        one.append('div.ro-line.ro-strong').text(S.shortAt(top.s, tr) + ' ’' + String(tr).slice(2) + ' ' + S.perText(top.r, m))
        var mm = M.median[m][Math.min(S.Y1, tr)]
        one.append('div.ro-line').text((S.isEst(top.r, m) ? '~' : '') + S.usd(tv, 2) + ' ÷ ' + comma(top.r.emp) + (top.r.empFloor ? '+' : '') + ' staff'
          + (mm ? ' · ×' + comma(Math.round(top.p/mm.v)) + ' the median' : ''))
      }
      return
    }
    el.classed('bench', false)
    var s = h.s, r = h.r, v = M.realV[m][r._i], est = S.isEst(r, m)
    var kind = m == 'rev' ? (r.revType == 'run_rate' ? 'run-rate revenue' : r.kind == 'event' ? 'revenue estimate' : 'revenue')
      : m == 'prof' ? (v < 0 ? 'loss' : 'profit') : (r.valueType == 'valuation' ? 'private valuation' : 'market value')
    el.append('div.ro-k').text(kind + ' per employee')
    el.append('div.ro-big').text(S.perText(r, m))
    var yr = M.rankYear(r, m)
    el.append('div.ro-name').text(S.nameAt(s, yr) + mark(s, m))
    el.append('div.ro-line').text(S.period(r, m))
    var noun = m == 'value' ? (r.valueType == 'valuation' ? 'valuation' : 'market value') : m == 'rev' && r.revType == 'run_rate' ? 'run-rate revenue' : S.MEASURE[m]
    var tot = v == v ? (m == 'prof' && v < 0 ? S.usd(-v, est ? 2 : 3) + ' loss' : (est ? '~' : '') + S.usd(v, est ? 2 : 3) + ' ' + noun) : ''
    var nominal = m == 'rev' ? r.rev : m == 'prof' ? r.prof : r.value
    var then = nominal != null && Math.abs(v - nominal) > 0.03*Math.abs(nominal) ? S.usd(m == 'prof' && nominal < 0 ? -nominal : nominal, est ? 2 : 3) + ' at the time' : ''
    el.append('div.ro-line').text(comma(r.emp) + ' staff · ' + tot)
    if (then) el.append('div.ro-line.ro-dim').text('In 2025 dollars; ' + then)
    // rank among the companies that qualify that year, and how far from the median
    var code = S.db.why(r, m)
    var why = M.eligible(r, m) ? null : m == 'rev' && s.gross ? '* ' + s.gross + ', not ranked'
      : code == 'managed' ? '† ' + S.db.whyText(code, r, m) + ', not ranked'
      : code ? S.db.whyText(code, r, m).replace(/^./, c => c.toUpperCase()) + ', not ranked'
      : r.revType == 'run_rate' && m == 'rev' ? 'Run-rate, not ranked'
      : !r.member ? 'Not in the S&P 500 that year' : r.emp < 100 ? 'Under 100 staff, not ranked' : m == 'prof' && v <= 0 ? '' : 'Not ranked'
    var ry = M.rankYear(r, m), med = M.median[m][Math.min(S.Y1, Math.max(S.Y0, ry))], pe = v/r.emp
    var times = med && pe > 0 && med.v > 0 ? ' · ×' + (pe/med.v >= 10 ? comma(Math.round(pe/med.v)) : +(pe/med.v).toPrecision(2)) + ' the S&P 500 median' : ''
    if (why == null){
      var rk = ''
      if (ry <= S.Y1){
        var me = M.rankOf(s, m, ry), n = M.ranking(m, ry).length
        if (me && me.r == r && n >= 50) rk = '#' + me.rank + ' of ' + comma(n) + ' in ' + ry
      }
      if (rk || times) el.append('div.ro-line.ro-dim').text(rk ? rk + times : times.slice(3).replace(/^./, c => c.toUpperCase()))
    } else if (why) el.append('div.ro-line.ro-dim').text(why)
    if (r.empFloor) el.append('div.ro-line.ro-dim').text('≤: the headcount on file is a floor')

    if (st.sel && st.sel.s == s){
      var on = st.highlights.indexOf(s.id) > -1
      el.append('button.ro-keep').attr('type', 'button').text(on ? 'Remove from chart' : 'Keep on chart')
        .on('click', () => on ? S.chart.removeHighlight(s.id) : S.chart.addHighlight(s.id))
      var srcs = []
      ;[['emp', 'staff'], [m, S.MEASURE[m]]].forEach(k => {
        var u = r.src && r.src[k[0]]
        if (!u) return
        var p = publisher(u), o = srcs.filter(d => d.p == p)[0]
        if (o) o.what += ', ' + k[1]
        else srcs.push({p, u, what: k[1]})
      })
      if (srcs.length){
        var sp = el.append('div.ro-src').text('Source: ')
        srcs.forEach((d, i) => {
          if (i) sp.append('span').text('; ')
          if (/^https?:/.test(d.u)) sp.append('a').at({href: d.u, target: '_blank', rel: 'noopener'}).text(d.p)
          else sp.append('span').text(d.p)
          sp.append('span').text(' (' + d.what + ')')
        })
      }
    }
  }

  // ---------- the companies on the chart, each with its number now ----------
  function chips(){
    var el = d3.select('.hv .chips').html('')
    var m = st.measure
    st.highlights.forEach(id => {
      var s = M.byId[id]
      var r = S.chart && S.chart.rowNow ? S.chart.rowNow(s) : null
      var c = el.append('span.chip').classed('nodata', !r)
      var nm = c.append('button.chip-name').attr('type', 'button')
        .on('mouseenter', () => S.chart && st.view == 'one' && S.chart.preview(s))
        .on('mouseleave', () => S.chart && S.chart.preview(null))
        .on('click', () => { if (st.view == 'grid') S.setView('one'); S.chart && S.chart.pick(s); showChart() })
      nm.append('span').text(s.short + mark(s, m))
      nm.append('span.chip-v').text(r ? ' ' + S.perText(r, m) : st.year != null ? ' none in ' + Math.floor(st.year + 1e-6) : ' no ' + S.MEASURE[m])
      c.append('button.chip-x').attr('type', 'button').attr('aria-label', 'remove ' + s.short).html('&times;')
        .on('click', () => S.chart && S.chart.removeHighlight(id))
    })
    if (!S.sameSet(st.highlights, S.START)) el.append('button.reset').attr('type', 'button').text('Reset')
      .on('click', () => { st.highlights = S.START.slice(); st.sel = null; S.chart && S.chart.setHighlights() })
  }
  S.ui.chips = chips

  // ---------- leaders, with the picked companies added at their own rank ----------
  var lastRanks = ''
  S.ui.ranks = function(force){
    var m = st.measure, year = st.year == null ? null : Math.floor(st.year + 1e-6)
    var key = m + year + st.highlights.join() + (st.sel ? st.sel.s.id : '') + st.view
    if (key == lastRanks && !force) return
    lastRanks = key
    var list = M.ranking(m, year).slice(0, 10)
    var extra = st.highlights.map(id => M.rankOf(M.byId[id], m, year)).filter(d => d && d.rank > 10).sort((a, b) => a.rank - b.rank)
    var el = d3.select('.hv .ranks').html('')
    el.append('div.rk-k').text('Most ' + S.MEASURE[m] + ' per employee, ' + (year == null ? 'any year' : year))
    var tb = el.append('div.rk-list')
    list.concat(extra).forEach((d, i) => {
      var on = st.highlights.indexOf(d.s.id) > -1
      if (i == list.length) tb.append('div.rk-gap')
      var row = tb.append('button.rk-row').datum(d).attr('type', 'button').classed('on', on).classed('pick', i >= list.length)
        .attr('aria-pressed', on)
        .on('mouseenter', () => S.chart && st.view == 'one' && S.chart.preview(d.s, d.r))
        .on('mouseleave', () => S.chart && S.chart.preview(null))
        .on('click', () => {
          if (st.view == 'grid') S.setView('one')
          if (S.chart){ if (on) S.chart.removeHighlight(d.s.id); else S.chart.addHighlight(d.s.id, true, d.r) }
          if (!on) showChart()
        })
      row.append('span.rk-n').text(d.rank)
      var nm = row.append('span.rk-name')
      var ry = M.rankYear(d.r, m)
      nm.append('span').text((year == null ? d.s.short : S.shortAt(d.s, ry)) + mark(d.s, m))
      if (year == null) nm.append('span.rk-y').text(' ’' + String(ry).slice(2))
      row.append('span.rk-v').text(S.perText(d.r, m))
    })
    var h = st.hover || st.sel
    tb.selectAll('.rk-row').classed('hover', d => !!(h && d.s == h.s))
    el.append('div.rk-note').text('100+ staff; ' + (year == null ? 'each company’s best year' : 'companies on that year’s list')
      + (m == 'rev' ? '; gross sales (*)' : '') + '; REITs whose operators employ the staff (†), hedge funds’ fund gains and one-off years left out.')
  }
})()
