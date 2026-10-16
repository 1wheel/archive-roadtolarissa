// Cutoffs within each group of households for one survey year: one dot plot panel per dimension,
// dots = top 50/10/1/0.1% cutoff within the group, whiskers = 95% interval, hollow = interval wider than ±25%.
window.drawGroups = function(ct, cut, state){
  var sel = d3.select('.c-groups .chart').html('')
  var yi = ct.years.indexOf(state.year)
  var k = state.real ? 1 : cut.toNominal[cut.years.indexOf(state.year)]
  var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
  var isMobile = w < 560
  var rowH = isMobile ? 24 : 22
  var x = d3.scaleLog().domain([3e3, 1e9]).clamp(true)
  var ticks = [1e4, 1e5, 1e6, 1e7, 1e8, 1e9]
  var tickFmt = d => d >= 1e9 ? '$' + d/1e9 + 'B' : d >= 1e6 ? '$' + d/1e6 + 'M' : '$' + d/1e3 + 'K'
  var dims = Object.keys(ct.dims)

  dims.forEach((dim, di) => {
    var last = di == dims.length - 1
    var rows = ct.cells[dim].filter(e => e.q.top50.v[yi] != null)
    var c = d3.conventions({sel: sel.append('div.panel'), totalWidth: w, height: rows.length*rowH,
      margin: {top: 24, right: 14, bottom: last ? 26 : 8, left: isMobile ? 96 : 150}})
    x.range([0, c.width])
    c.x = x
    var ax = c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(x).tickValues(ticks).tickFormat(tickFmt))
    if (!last) ax.selectAll('text').remove()
    c.svg.append('g.y.axis')
    util.ggPlot(c)
    c.svg.selectAll('.y .tick').remove()

    c.svg.append('text.panel-title').at({x: -c.margin.left, y: -8}).text(ctUtil.DIM_LABELS[dim])

    // national cutoffs for reference
    var ci = cut.years.indexOf(state.year)
    c.svg.appendMany('path.nat-line', ct.groups)
      .at({d: g => 'M' + x(cut.real[g][ci]*k) + ',0 V' + c.height, stroke: g => util.COLORS[g]})

    var row = c.svg.appendMany('g.grow', rows).translate((d, i) => [0, i*rowH + rowH/2])
    row.append('text.row-label').at({x: -8, dy: '.33em', textAnchor: 'end'})
      .text(d => isMobile ? (ctUtil.SHORT[d.label] || d.label) : d.label)

    var pts = row.appendMany('g.gpt', e => ct.groups.map(g => {
      var q = e.q[g]
      return {e, g, v: q.v[yi]*k, se: q.se[yi]*k, s: q.s[yi], nAbove: q.nAbove[yi], n: e.n[yi], share: e.share[yi]}
    }).filter(d => d.s != 'drop'))
    // whiskers only where the interval is within ±25%; wider ones would swamp the log scale (tooltip has them)
    pts.filter(d => d.s == 'ok').append('path.whisker').at({
      d: d => 'M' + x(Math.max(1, d.v - 1.96*d.se)) + ',0 H' + x(d.v + 1.96*d.se),
      stroke: d => util.COLORS[d.g]})
    pts.append('circle.gdot').at({cx: d => x(Math.max(1, d.v)), r: 5, fill: d => d.s == 'weak' ? '#fff' : util.COLORS[d.g], stroke: d => d.s == 'weak' ? util.COLORS[d.g] : '#fff'})
      .classed('weak', d => d.s == 'weak')
    pts.append('circle').at({cx: d => x(Math.max(1, d.v)), r: 10, fill: 'rgba(0,0,0,0)'})
      .on('mouseover', d => ctUtil.showTT(
        '<div class="tt-q">' + d.e.label + ' · ' + state.year + '</div>' +
        '<div class="tt-row"><span><span class="k" style="background:' + util.COLORS[d.g] + '"></span>' + util.LABELS[d.g] + ' within group</span>' +
        '<span class="v">' + util.fmtUsd(d.v) + '<span class="sub">±' + util.fmtUsd(1.96*d.se) + '</span></span></div>' +
        '<div class="tt-row"><span>Respondents at or above</span><span class="v">' + d.nAbove + ' of ' + d.n + '</span></div>' +
        '<div class="tt-row"><span>Share of all households</span><span class="v">' + d3.format('.1%')(d.share) + '</span></div>' +
        (d.s == 'weak' ? '<div class="tt-warn">95% interval wider than ±25%</div>' : '')))
      .on('mouseout', ctUtil.hideTT)
  })
}
