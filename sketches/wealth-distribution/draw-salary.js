// Wages over time: SSA wage cutoffs for top groups, latest pay / income / net worth table, percentiles (CPS hourly via EPI, CPS full-time weekly via BLS) and top wage shares by source.
// Data: salary.json (build-salary.py). drawSalary(data, {real, view, from}). Line charts via drawCompare.chart.
window.drawSalary = (function(){
  var chart = drawCompare.chart
  var COL = {p10: '#ec4647', p25: '#f2a600', p50: '#00b894', p75: '#257de0', p90: '#6a4ce2'}
  var SRC = {
    ssa: {short: 'SSA', name: 'SSA W-2 (Kopczuk-Saez-Song, EPI)', color: '#257de0'},
    ps:  {short: 'P-S', name: 'Piketty-Saez (WID)', color: '#00b894'},
  }
  var GROUPS = [
    {g: 'top10', label: 'Top 10%'}, {g: 'top1', label: 'Top 1%'},
    {g: 'top01', label: 'Top 0.1%'}, {g: 'bottom90', label: 'Bottom 90%'},
  ]
  var ord = p => p.slice(1) + 'th'
  var pct = v => d3.format('.1f')(v) + '%'
  var fmtK = v => v >= 1e5 ? '$' + d3.format('.0f')(v/1e3) + 'K' : '$' + d3.format('.1f')(v/1e3) + 'K'
  var fmtH = v => '$' + d3.format('.2f')(v)
  var fmtX = v => d3.format('.2f')(v) + '×'
  var width = sel => Math.min(d3.select(sel).node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 28)

  // ---------- 0. wage needed to be in each top group (SSA), log y ----------
  var CUTG = ['top001', 'top01', 'top1', 'top10', 'top50']
  function drawCut(D, st){
    var C = D.ssaCutoffs, k = D.toNominal
    var series = CUTG.map(g => ({g, values: C.nominal[g].map((v, i) => st.real ? v / k[C.years[i]] : v)}))
    var lo = st.real ? 3e4 : 1e4, ticks = [1e4, 3e4, 1e5, 3e5, 1e6, 3e6, 1e7]
    util.lineChart({
      sel: '.c-sal-cut .chart', years: C.years, series,
      yDomain: [lo, 1e7], yTicks: ticks.filter(t => t >= lo),
      yTickFormat: d => d >= 1e6 ? '$' + d/1e6 + 'M' : '$' + d/1e3 + 'K',
      xTicks: m => C.years.filter(y => y % (m ? 10 : 5) == 0),
      endFormat: util.fmtUsd, ttRow: (d, i) => util.fmtUsd(d.values[i]),
    })
  }

  // ---------- 0b. latest: pay vs household income vs household net worth, 2025 dollars ----------
  function drawLatest(D){
    var L = D.latest
    var t = d3.select('.c-sal-table .sal-table-wrap').html('').append('table.sal-table')
    t.append('tr').html('<th></th><th>Annual pay<span class="sub">wage earners, ' + L.payYear + '</span></th>' +
      '<th>Income<span class="sub">households, 2024</span></th><th>Net worth<span class="sub">households, 2025</span></th>')
    L.rows.forEach(r => {
      t.append('tr').html('<td><span class="k" style="background:' + util.COLORS[r.g] + '"></span>' + util.LABELS[r.g] + '</td>' +
        '<td>' + util.fmtUsd(r.pay) + '</td>' +
        '<td>' + util.fmtUsd(r.income) + (r.incomeN < 100 ? '<span class="sub">' + r.incomeN + ' respondents</span>' : '') + '</td>' +
        '<td>' + util.fmtUsd(r.networth) + (r.networthSrc == 'tail' ? '<span class="sub">estimate, middle of range</span>' : '') + '</td>')
    })
  }

  // ---------- 1. percentiles ----------
  function drawPctiles(D, st){
    var root = d3.select('.c-sal-pct .multiples').html('')
    var W = width('.c-sal-pct .multiples'), two = W >= 640, pw = two ? (W - 24)/2 : W
    var k = D.toNominal, idx = st.view == 'index'
    var conv = (y, v) => v == null ? null : st.real ? v / k[y] : v

    // series: [{key, ys, vals, base}] -> chart series, indexed or levels
    function build(ys, pct, keys, base, mult, labeled){
      return keys.map(key => {
        var pts = ys.map((y, i) => ({y, v: conv(y, pct[key][i])})).filter(p => p.v != null)
        var b = pts.find(p => p.y == base)
        if (idx) pts = pts.map(p => ({y: p.y, v: p.v / b.v, note: p.note}))
        else pts = pts.map(p => ({y: p.y, v: p.v * mult, note: p.note}))
        var lab = labeled(key)
        return {pts, color: lab ? COL[key] : '#b8bcc0', width: lab ? 2 : 1, label: lab ? ord(key) : null,
          ttName: ord(key) + ' percentile'}
      })
    }
    var H = D.hourly, Wk = D.weekly
    var notes = {}
    d3.keys(Wk.quarters).forEach(y => notes[y] = Wk.quarters[y] + ' avg')
    var wk = build(Wk.years, Wk.pct, ['p90', 'p75', 'p50', 'p25', 'p10'], 2000, 52, () => true)
    wk.forEach(s => s.pts.forEach(p => p.note = notes[p.y] || ''))
    var panels = [
      {title: idx ? 'Hourly wage, all wage earners, 1979 = 1' : 'Hourly wage, all wage earners',
        series: build(H.years, H.pct, ['p90', 'p80', 'p70', 'p60', 'p50', 'p40', 'p30', 'p20', 'p10'], 1979, 1,
          key => key == 'p10' || key == 'p50' || key == 'p90'),
        fmt: idx ? fmtX : fmtH, yFmt: idx ? d => d + '×' : d => '$' + d},
      {title: idx ? 'Annual pay, full-time workers, 2000 = 1' : 'Annual pay, full-time workers (weekly × 52)',
        series: wk, fmt: idx ? fmtX : fmtK, yFmt: idx ? d => d + '×' : d => '$' + d/1e3 + 'K'},
    ]
    panels.forEach(P => {
      var panel = root.append('div.panel')
      panel.append('div.panel-title').text(P.title)
      var vis = [].concat.apply([], P.series.map(s => s.pts))
      var y = d3.scaleLinear().domain(idx ? d3.extent(vis, p => p.v) : [0, d3.max(vis, p => p.v)]).nice(5)
      chart({
        sel: panel.append('div.chart').node(), width: pw, height: two ? 240 : 210,
        margin: {top: 8, right: 86, bottom: 24, left: idx ? 38 : 44},
        xDomain: [1979, 2026], yDomain: y.domain(), yTicks: y.ticks(5), yFmt: P.yFmt,
        series: P.series, endFmt: P.fmt, ttFmt: P.fmt, labelGap: 14,
      })
    })
  }

  // ---------- 2. top wage shares by source ----------
  function drawShares(D, st){
    var root = d3.select('.c-sal-shares .multiples').html('')
    var W = width('.c-sal-shares .multiples'), two = W >= 640, pw = two ? (W - 24)/2 : W
    var x0 = +st.from
    GROUPS.forEach(G => {
      var panel = root.append('div.panel')
      panel.append('div.panel-title').text(G.label)
      var ser = D.shares.filter(s => s.groups[G.g])
      var vis = [].concat.apply([], ser.map(s => s.groups[G.g].filter(p => p.y >= x0)))
      var ext = d3.extent(vis, p => p.v)
      var y = d3.scaleLinear().domain([G.g == 'bottom90' ? ext[0] : 0, ext[1]]).nice(5)
      chart({
        sel: panel.append('div.chart').node(), width: pw, height: two ? 210 : 190,
        margin: {top: 8, right: 86, bottom: 24, left: 34},
        xDomain: [x0, 2026], yDomain: y.domain(), yTicks: y.ticks(5), yFmt: d => d + '%',
        series: ser.map(s => ({color: SRC[s.key].color, pts: s.groups[G.g], label: SRC[s.key].short,
          ttName: SRC[s.key].name, ttSub: s.unit})),
        endFmt: v => d3.format('.1f')(v), ttFmt: pct, labelGap: 14,
      })
    })
  }

  return function(data, st){
    drawCut(data, st)
    drawLatest(data)
    drawPctiles(data, st)
    drawShares(data, st)
  }
})()
