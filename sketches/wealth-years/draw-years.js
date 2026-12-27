function drawYears(sel, groups){
  var narrow = sel.node().offsetWidth < 520
  var margin = {top: 18, right: narrow ? 26 : 34, bottom: 42, left: 44}
  var width = sel.node().offsetWidth - margin.left - margin.right
  var height = narrow ? 430 : 540

  var svg = sel.append('svg').at({width: width + margin.left + margin.right, height: height + margin.top + margin.bottom})
    .append('g').translate([margin.left, margin.top])
  var x = d3.scaleLog().domain([11e3, 1.6e6]).range([0, width])
  var y = d3.scaleLog().domain([4e3, 2e7]).range([height, 0])
  var fmt = d => d >= 1e6 ? '$' + +(d/1e6).toFixed(1) + 'M' : '$' + Math.round(d/1e3) + 'K'

  svg.append('rect').at({width, height, fill: '#EAECED'})
  var xTicks = [2e4, 5e4, 1e5, 2e5, 5e5, 1e6], yTicks = [1e4, 1e5, 1e6, 1e7]
  svg.append('g').at({stroke: '#fff'}).selectAll('path')
    .data(xTicks.map(d => `M${x(d)},0V${height}`).concat(yTicks.map(d => `M0,${y(d)}H${width}`)))
    .enter().append('path').at({d: d => d})
  var axis = svg.append('g.axis')
  axis.appendMany('text', xTicks).text(fmt).at({x: d => x(d), y: height + 16, textAnchor: 'middle'})
  axis.appendMany('text', yTicks).text(fmt).at({x: -6, y: d => y(d), dy: '.33em', textAnchor: 'end'})
  svg.append('text.axis-title').text('Household income').at({x: width/2, y: height + 35, textAnchor: 'middle'})
  svg.append('text.axis-title').text('Median net worth').at({x: -margin.left, y: -7})

  // y = k*x
  var rays = [.5, 1, 2, 4, 8, 16].map(k => {
    var x0 = Math.max(x.domain()[0], y.domain()[0]/k), x1 = Math.min(x.domain()[1], y.domain()[1]/k)
    return {k, a: [x(x0), y(k*x0)], b: [x(x1), y(k*x1)], top: x1 < x.domain()[1]}
  })
  svg.appendMany('path', rays).at({d: d => 'M' + d.a + 'L' + d.b, stroke: '#aaa', strokeDasharray: '3 3', fill: 'none'})
  svg.appendMany('text.ray', rays).text(d => (d.k == .5 ? '½' : d.k) + '×')
    .at({x: d => d.b[0] + (d.top ? 0 : 5), y: d => d.b[1] + (d.top ? -5 : 0), dy: d => d.top ? 0 : '.33em', textAnchor: d => d.top ? 'middle' : 'start'})

  var series = [
    {key: 'over65', name: '65 and older', color: '#c8553d', r: 2.5},
    {key: 'under65', name: 'Under 65', color: '#5b8e9b', r: 2.5},
    {key: 'all', name: 'All households', color: '#1d3557', r: 4},
  ]
  var line = d3.line().x(d => x(d.inc)).y(d => y(d.nw))
  var pts = []
  series.forEach(s => {
    var g = svg.append('g')
    g.append('path').at({d: line(groups[s.key]), stroke: s.color, strokeWidth: s.key == 'all' ? 2 : 1.25, fill: 'none'})
    g.appendMany('circle', groups[s.key]).at({cx: d => x(d.inc), cy: d => y(d.nw), r: s.r, fill: s.color})
    groups[s.key].forEach(d => pts.push({d, s, px: x(d.inc), py: y(d.nw)}))
  })

  var ord = p => p + 'th'
  var up = d => [50, 75, 99].includes(d.p) // label above-left, clear of the next dots
  svg.appendMany('text.halo', groups.all.filter(d => [10, 25, 50, 75, 90, 95, 99].includes(d.p))).text(d => ord(d.p) + (d.p == 99 && !narrow ? ' percentile' : ''))
    .at({x: d => x(d.inc) + (up(d) ? (d.p == 99 && !narrow ? 20 : 4) : 7), y: d => y(d.nw) + (up(d) ? -9 : 13), textAnchor: d => up(d) ? 'end' : 'start'})
    .st({fill: '#1d3557', fontWeight: 600})
  var at = (key, p) => groups[key].find(d => d.p == p)
  svg.append('text.halo').text('65 and older').at({x: x(at('over65', 30).inc) - 4, y: y(at('over65', 30).nw) - 14, textAnchor: 'end'}).st({fill: series[0].color})
  svg.append('text.halo').text('Under 65').at({x: x(at('under65', 30).inc) + 10, y: y(at('under65', 30).nw) + 14}).st({fill: series[1].color})

  // hover: nearest dot, hold Shift to freeze, tap to lock on touch
  var ring = svg.append('circle').at({r: 7, fill: 'none', stroke: '#000', strokeWidth: 1.5}).st({opacity: 0})
  var tt = sel.append('div.tooltip.tooltip-hidden')
  function show(m){
    var q = pts.reduce((a, b) => Math.hypot(a.px - m[0], a.py - m[1]) <= Math.hypot(b.px - m[0], b.py - m[1]) ? a : b)
    ring.at({cx: q.px, cy: q.py}).st({opacity: 1})
    tt.html(`<b>${ord(q.d.p)} percentile of income</b><div><span>${q.s.name}</span></div>
      <div><span>Income</span><span>${fmt(q.d.inc)}</span></div><div><span>Median net worth</span><span>${fmt(q.d.nw)}</span></div>
      <div><span>Years of income</span><span>${(q.d.nw/q.d.inc).toFixed(1)}</span></div>`)
      .classed('tooltip-hidden', false)
    var n = tt.node(), left = q.px + margin.left + (q.px > width/2 ? -n.offsetWidth - 14 : 14)
    left = Math.max(0, Math.min(left, width + margin.left + margin.right - n.offsetWidth))
    var top = Math.max(0, Math.min(q.py + margin.top - n.offsetHeight - 12, height - n.offsetHeight))
    if (narrow) top = q.py > height/2 ? q.py + margin.top - n.offsetHeight - 14 : q.py + margin.top + 14
    tt.st({left: left + 'px', top: top + 'px'})
  }
  function hide(){ ring.st({opacity: 0}); tt.classed('tooltip-hidden', true) }
  svg.append('rect').at({width, height, fill: 'transparent'})
    .on('mousemove', function(){ if (!d3.event.shiftKey) show(d3.mouse(this)) })
    .on('click', function(){ show(d3.mouse(this)) })
    .on('mouseleave', () => { if (!d3.event.shiftKey) hide() })
}
