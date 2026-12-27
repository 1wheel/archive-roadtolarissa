function drawPanel(sel, version, isLog, onHover){
  sel.html('')
  var {svg, width, height} = d3.conventions({
    sel: sel.append('div'),
    totalWidth: sel.node().clientWidth,
    totalHeight: window.innerWidth <= 1000 ? 230 : 290,
    margin: {left: 44, right: 66, top: 6, bottom: 20},
  })
  var rows = version.rows

  var x = d3.scaleLinear().domain([1, 100]).range([0, width])
  var y = isLog ?
    d3.scaleLog().domain([200, 1e6]).range([height, 0]) :
    d3.scaleLinear().domain([0, 8e5]).range([height, 0])

  svg.append('rect.bg').at({width, height})
  svg.append('g.axis').translate(height, 1).call(d3.axisBottom(x)
    .tickValues([1, 25, 50, 75, 100]).tickSize(-height).tickPadding(6).tickFormat(d => d == 1 ? 'Row 1' : d))
  svg.append('g.axis').call(d3.axisLeft(y)
    .tickValues(isLog ? [1e3, 1e4, 1e5, 1e6] : d3.range(0, 8e5 + 1, 2e5)).tickSize(-width).tickPadding(6)
    .tickFormat(v => v == 1e6 ? '$1M' : v ? '$' + v/1000 + 'k' : '$0'))
  svg.selectAll('.domain').remove()

  svg.append('text.scale').at({x: 8, y: 17}).text(isLog ? 'Log scale' : 'Linear scale')

  // $0 has no place on a log axis
  var shown = isLog ? rows.filter(d => d.then > 0) : rows
  if (isLog) svg.append('text.scale.halo').at({x: x(4) + 14, y: height - 7}).text('Rows 1–3 are $0')

  var line = key => d3.line().x(d => x(d.row)).y(d => y(d[key]))(shown)
  svg.append('path.line.then').at({d: line('then')})
  svg.append('path.line.later').at({d: line('now')})

  // median and top row, labeled directly
  var round = v => '$' + d3.format(',')(Math.round(v/1000)*1000)
  var median = rows[49], top = rows[99]
  if (isLog){
    svg.append('text.label.halo.later').at({x: x(50), y: y(median.now) - 9, textAnchor: 'middle'}).text('Median ' + round(median.now))
    svg.append('text.label.halo.then').at({x: x(50), y: y(median.then) + 19, textAnchor: 'middle'}).text(round(median.then))
  } else {
    var text = svg.append('text.label.halo').at({x: x(50), y: y(median.now) - 9, textAnchor: 'middle'})
    text.append('tspan.later').text('Median ')
    text.append('tspan.then').text(round(median.then))
    text.append('tspan.later').text(' → ' + round(median.now))
  }
  svg.append('text.label.later').at({x: width + 7, y: y(top.now), dy: '-.9em'}).text('Top 1%')
  svg.append('text.label.later').at({x: width + 7, y: y(top.now), dy: '.3em'}).text(round(top.now))
  svg.append('text.label.then').at({x: width + 7, y: y(top.then), dy: '.3em'}).text(round(top.then))
  svg.appendMany('circle', [[50, median.then, 'then'], [50, median.now, 'later'], [100, top.then, 'then'], [100, top.now, 'later']])
    .at({cx: d => x(d[0]), cy: d => y(d[1]), r: 2.5}).attr('class', d => d[2])

  var hover = svg.append('g.hover').st({pointerEvents: 'none'})
  var rule = hover.append('line').at({y2: height})
  var dots = hover.appendMany('circle', ['then', 'now']).at({r: 4}).attr('class', d => d == 'now' ? 'later' : d)
  sel.node().setRow = row => {
    var d = rows[row - 1]
    rule.at({x1: x(row), x2: x(row)})
    dots.at({cx: x(row), cy: k => isLog && !d[k] ? 0 : y(d[k])})
      .st({display: k => isLog && !d[k] ? 'none' : ''})
  }
  hoverX(sel, svg, px => onHover(Math.max(1, Math.min(100, Math.round(x.invert(px))))))
}

function hoverX(sel, svg, fn){
  sel.on('mousemove touchstart touchmove', () => {
    var e = d3.event.touches ? d3.event.touches[0] : d3.event
    fn(e.clientX - svg.node().getScreenCTM().e)
  })
}
