// Within-group cutoffs over time: small multiples, one panel per group of the chosen dimension.
// Solid line/dot = 95% interval within ±25%; faint line + hollow dot = wider; gaps = too few respondents.
window.drawTrends = function(ct, cut, state){
  var sel = d3.select('.c-trends .chart').html('')
  var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
  var isMobile = w < 560
  var cols = isMobile ? 2 : 3
  var years = ct.years
  var k = i => state.real ? 1 : cut.toNominal[cut.years.indexOf(years[i])]
  var rows = ct.cells[state.trendDim]
  var grid = sel.append('div.grid').st({gridTemplateColumns: 'repeat(' + cols + ', 1fr)'})
  var pw = Math.floor((w - (cols - 1)*10)/cols)
  var tickFmt = d => d >= 1e9 ? '$' + d/1e9 + 'B' : d >= 1e6 ? '$' + d/1e6 + 'M' : '$' + d/1e3 + 'K'

  rows.forEach(e => {
    var c = d3.conventions({sel: grid.append('div.panel'), totalWidth: pw, height: isMobile ? 130 : 150,
      margin: {top: 22, right: 8, bottom: 22, left: 40}})
    c.x = d3.scaleLinear().domain([years[0] - 1, years[years.length - 1] + 1]).range([0, c.width])
    c.y = d3.scaleLog().domain([3e3, 1e9]).range([c.height, 0]).clamp(true)
    c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).tickValues([1989, 2007, 2025]).tickFormat(d3.format('d')))
    c.svg.append('g.y.axis').call(d3.axisLeft(c.y).tickValues([1e4, 1e5, 1e6, 1e7, 1e8, 1e9]).tickFormat(tickFmt))
    util.ggPlot(c)
    c.svg.append('text.panel-title').at({x: -c.margin.left, y: -8}).text(e.label)

    var series = ct.groups.map(g => ({g, pts: years.map((y, i) => ({i, y, v: e.q[g].v[i] == null ? null : e.q[g].v[i]*k(i),
      se: e.q[g].se[i]*k(i), s: e.q[g].s[i], nAbove: e.q[g].nAbove[i], n: e.n[i]}))}))
    var line = d3.line().x(d => c.x(d.y)).y(d => c.y(Math.max(1, d.v)))
    c.svg.appendMany('path.trend-faint', series)
      .at({d: d => line.defined(p => p.s != 'drop')(d.pts), stroke: d => util.COLORS[d.g]})
    c.svg.appendMany('path.trend-line', series)
      .at({d: d => line.defined(p => p.s == 'ok')(d.pts), stroke: d => util.COLORS[d.g]})
    series.forEach(s => {
      c.svg.appendMany('circle.tdot', s.pts.filter(p => p.s != 'drop'))
        .at({cx: d => c.x(d.y), cy: d => c.y(Math.max(1, d.v)), r: 2.6,
          fill: d => d.s == 'ok' ? util.COLORS[s.g] : '#fff', stroke: util.COLORS[s.g]})
    })

    var hover = c.svg.append('g').st({display: 'none'})
    var hLine = hover.append('line.hover-line').at({y1: 0, y2: c.height})
    var nearest = px => d3.scan(years, (a, b) => Math.abs(c.x(a) - px) - Math.abs(c.x(b) - px))
    c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(){
        var i = nearest(d3.mouse(this)[0])
        hover.st({display: ''}); hLine.at({x1: c.x(years[i]), x2: c.x(years[i])})
        var rs = series.slice().reverse().map(s => s.pts[i])
        ctUtil.showTT('<div class="tt-q">' + e.label + ' · ' + years[i] + '</div>' + rs.map((p, j) => {
          var g = ct.groups[ct.groups.length - 1 - j]
          var val = p.s == 'drop' ? '<span class="sub">too few respondents</span>'
            : util.fmtUsd(p.v) + '<span class="sub">±' + util.fmtUsd(1.96*p.se) + (p.s == 'weak' ? ' (wide)' : '') + '</span>'
          return '<div class="tt-row"><span><span class="k" style="background:' + util.COLORS[g] + '"></span>' + util.LABELS[g] +
            '</span><span class="v">' + val + '</span></div>'
        }).join('') + '<div class="tt-row"><span>Respondents</span><span class="v">' + rs[0].n + '</span></div>')
      })
      .on('mouseleave', () => { hover.st({display: 'none'}); ctUtil.hideTT() })
  })
}
