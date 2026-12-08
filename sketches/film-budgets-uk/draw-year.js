// Release year vs inflation-adjusted cost, every film on the list.
window.drawYear = function(films){
  var sel = d3.select('.c-year .chart').html('')
  var W = Math.min(sel.node().getBoundingClientRect().width, 900)
  var c = d3.conventions({sel, totalWidth: W, height: 300, margin: {top: 10, right: 14, bottom: 26, left: 52}})
  c.x = d3.scaleLinear().domain([1958, 2027]).range([0, c.width])
  c.y = d3.scaleLinear().domain([0, 780]).range([c.height, 0])
  c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).ticks(W < 600 ? 5 : 10).tickFormat(d3.format('d')))
  c.svg.append('g.y.axis').call(d3.axisLeft(c.y).ticks(6).tickFormat(d => '$' + d + 'M'))
  ggPlot(c)
  c.svg.selectAll('.x text').at({y: 6})
  c.svg.append('path').at({d: `M${c.x(2007)} 0 V ${c.height}`, stroke: '#1d3557', strokeDasharray: '3 3', strokeOpacity: .5})
  c.svg.append('text.annotation').at({x: c.x(2007) - 5, y: 12, textAnchor: 'end'}).text('UK Film Tax Relief, 2007')
  var pts = films.slice().sort((a, b) => a.filing - b.filing)
  c.svg.appendMany('circle', pts).at({cx: d => c.x(d.y), cy: d => c.y(d.adj), r: 4.5,
    fill: d => d.filing ? '#1d3557' : '#b3b9c0', stroke: '#fff', strokeWidth: 1})
    .on('mouseover', d => tt.show(`<b>${esc(d.t)}</b> (${d.y})<br>${fmt(d.adj)} adjusted · ${d.filing ? 'UK company accounts' : 'press estimate'}`))
    .on('mousemove', tt.move).on('mouseout', tt.hide)
}
