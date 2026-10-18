window.drawIndex = function(data){
  var h1 = data.years.map(d => ({year: d.year, total: d.total[0], assault: d.assault[0], robbery: d.robbery[0], larceny: d.larceny[0], rides: d.ridesA}))
  var base = h1.find(d => d.year == 2019)
  var series = [
    {key: 'assault', label: 'felony assault', color: '#1d3557', w: 2.5},
    {key: 'robbery', label: 'robbery',        color: '#5577a3', w: 2},
    {key: 'total',   label: 'all major felonies', color: '#333', w: 1.5, dash: '4 3'},
    {key: 'larceny', label: 'grand larceny',  color: '#999', w: 2},
    {key: 'rides',   label: 'subway rides',   color: '#bbb', w: 1.5, dash: '2 2'},
  ]
  series.forEach(s => s.pts = h1.filter(d => d.year >= 2011).map(d => ({year: d.year, v: d[s.key]/base[s.key]*100, raw: d[s.key]})))

  var c = util.chart('.c-index .chart', 260)
  c.x = d3.scaleLinear().domain([2011, 2026]).range([0, c.width])
  c.y = d3.scaleLinear().domain([0, 200]).range([c.height, 0])
  c.xAxis = d3.axisBottom(c.x).tickFormat(d3.format('d')).ticks(util.isMobile() ? 5 : 15)
  c.yAxis = d3.axisLeft(c.y).ticks(5)
  d3.drawAxis(c)
  util.chrome(c, {x: true})
  util.pandemicBand(c)
  // band above the vertical grid lines so they don't split it into slabs; y grid lines still cross it
  c.svg.select('.x').lower(); c.svg.select('.bg-rect').lower()
  c.svg.append('path').at({d: 'M 0 ' + c.y(100) + ' H ' + c.width, stroke: '#aaa', strokeWidth: 1})

  var line = d3.line().x(d => c.x(d.year)).y(d => c.y(d.v))
  c.svg.appendMany('path', series)
    .at({d: s => line(s.pts), fill: 'none', stroke: s => s.color, strokeWidth: s => s.w, strokeDasharray: s => s.dash || ''})

  // right-edge labels, nudged apart
  var labs = series.map(s => ({s, y: c.y(s.pts[s.pts.length - 1].v), v: s.pts[s.pts.length - 1].v}))
  labs.sort((a, b) => a.y - b.y)
  labs.forEach((d, i) => { if (i && d.y - labs[i-1].y < 13) d.y = labs[i-1].y + 13 })
  c.svg.appendMany('text.label', labs)
    .text(d => d.s.label + ' ' + d3.format('+.0%')(d.v/100 - 1))
    .at({x: c.width + 6, y: d => d.y + 4, fill: d => d.s.color})

  c.svg.appendMany('circle', series.reduce((a, s) => a.concat(s.pts.map(p => Object.assign({s}, p))), []))
    .at({cx: d => c.x(d.year), cy: d => c.y(d.v), r: 6, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => util.tt('<b>' + d.year + '</b> ' + d.s.label + '<br>' +
      (d.s.key == 'rides' ? Math.round(d.raw/1e6) + 'M' : d.raw) + ', ' + Math.round(d.v) + '% of 2019'))
    .on('mouseout', util.ttHide)
}
