// Census SIPP state tables (a different survey from the SCF): median household net worth and
// share of households worth $500K+, end of 2024. Sorted dot plot; whiskers = 95% interval from Census SEs.
window.drawStates = function(sd){
  var sel = d3.select('.c-states .chart').html('')
  var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
  var isMobile = w < 560
  var rows = sd.states.filter(d => d.median != null).sort((a, b) => b.median - a.median)
  var rowH = 14
  var left = isMobile ? 34 : 130, gapW = 24
  var pw = (w - left - 14 - gapW)/2
  var c = d3.conventions({sel, totalWidth: w, height: rows.length*rowH, margin: {top: 22, right: 14, bottom: 24, left}})
  var y = (d, i) => i*rowH + rowH/2
  var weak = (v, se) => 1.96*se/v > .25

  var cols = [
    {key: 'median', se: 'medianSe', title: 'Median net worth', x: d3.scaleLinear().domain([0, 1e6]).range([0, pw]).clamp(true),
     ticks: isMobile ? [0, 5e5, 1e6] : [0, 2.5e5, 5e5, 7.5e5, 1e6], fmt: d => d ? (d >= 1e6 ? '$1M' : '$' + d/1e3 + 'K') : '$0', vfmt: util.fmtUsd},
    {key: 'pct500k', se: 'pct500kSe', title: 'Households worth $500K+', x: d3.scaleLinear().domain([0, 60]).range([0, pw]).clamp(true),
     ticks: isMobile ? [0, 30, 60] : [0, 15, 30, 45, 60], fmt: d => d + '%', vfmt: d => d3.format('.1f')(d) + '%'},
  ]
  cols.forEach((col, ci) => {
    var g = c.svg.append('g').translate([ci*(pw + gapW), 0])
    var cc = {svg: g, width: pw, height: c.height}
    g.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(col.x).tickValues(col.ticks).tickFormat(col.fmt))
    g.append('g.y.axis')
    util.ggPlot(cc)
    g.append('text.panel-title').at({x: ci ? 0 : -left, y: -8}).text(col.title)
    var us = sd.states.filter(d => d.abbr == 'US')[0]
    g.append('path.us-line').at({d: 'M' + col.x(us[col.key]) + ',0 V' + c.height})
    var pts = g.appendMany('g.spt', rows.filter(d => d[col.key] != null)).translate(d => [0, y(d, rows.indexOf(d))])
    pts.append('path.whisker').at({d: d => 'M' + col.x(Math.max(0, d[col.key] - 1.96*d[col.se])) + ',0 H' + col.x(d[col.key] + 1.96*d[col.se])})
      .classed('weak', d => weak(d[col.key], d[col.se]))
    pts.append('circle.sdot').at({cx: d => col.x(d[col.key]), r: d => d.abbr == 'US' ? 4.5 : 3.6})
      .classed('weak', d => weak(d[col.key], d[col.se])).classed('us', d => d.abbr == 'US')
    pts.append('rect').at({x: -(ci ? gapW : left), width: pw + (ci ? gapW : left), y: -rowH/2, height: rowH, fill: 'rgba(0,0,0,0)'})
      .on('mouseover', d => ctUtil.showTT('<div class="tt-q">' + d.state + ', end of 2024</div>' + cols.map(cl =>
        '<div class="tt-row"><span>' + cl.title + '</span><span class="v">' + (d[cl.key] == null ? 'suppressed' :
          cl.vfmt(d[cl.key]) + '<span class="sub">±' + cl.vfmt(1.96*d[cl.se]) + '</span>') + '</span></div>').join('') +
        '<div class="tt-row"><span>Households</span><span class="v">' + d3.format(',')(d.households*1e3) + '</span></div>'))
      .on('mouseout', ctUtil.hideTT)
  })
  c.svg.appendMany('text.row-label', rows).at({x: -6, y, dy: '.33em', textAnchor: 'end'})
    .text(d => isMobile ? d.abbr : d.state).classed('bold', d => d.abbr == 'US')
}
