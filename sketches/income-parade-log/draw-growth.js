function drawGrowth(sel, rows, onHover){
  sel.html('')
  var {svg, width, height} = d3.conventions({
    sel: sel.append('div'),
    totalWidth: sel.node().clientWidth,
    totalHeight: window.innerWidth <= 1000 ? 230 : 290,
    margin: {left: 44, right: 66, top: 6, bottom: 20},
  })
  var shown = rows.filter(d => d.growth)

  var x = d3.scaleLinear().domain([1, 100]).range([0, width])
  var y = d3.scaleLinear().domain([1, 3]).range([height, 0])

  svg.append('rect.bg').at({width, height})
  svg.append('g.axis').translate(height, 1).call(d3.axisBottom(x)
    .tickValues([1, 25, 50, 75, 100]).tickSize(-height).tickPadding(6).tickFormat(d => d == 1 ? 'Row 1' : d))
  svg.append('g.axis').call(d3.axisLeft(y).tickValues([1, 1.5, 2, 2.5, 3]).tickSize(-width).tickPadding(6).tickFormat(d => d + '×'))
  svg.selectAll('.domain').remove()

  var fmt = d => d3.format('.2f')(d.growth) + '×'
  var median = rows[49], top = rows[99], low = rows[9]
  svg.append('path.ref').at({d: `M0,${y(median.growth)}H${width}`})
  svg.append('path.line.later').at({d: d3.line().x(d => x(d.row)).y(d => y(d.growth))(shown)})
  svg.append('text.scale.halo').at({x: x(4), y: height - 7}).text('Rows 1–3 are $0')

  svg.append('text.label.halo.later').at({x: x(50), y: y(median.growth) + 19, textAnchor: 'middle'}).text('Median ' + fmt(median))
  svg.append('text.label.halo.later').at({x: x(4), y: y(low.growth) - 14}).text('Row 10 ' + fmt(low))
  svg.append('text.label.later').at({x: width + 7, y: y(top.growth), dy: '-.9em'}).text('Top 1%')
  svg.append('text.label.later').at({x: width + 7, y: y(top.growth), dy: '.3em'}).text(fmt(top))
  svg.appendMany('circle.later', [low, median, top]).at({cx: d => x(d.row), cy: d => y(d.growth), r: 2.5})

  var hover = svg.append('g.hover').st({pointerEvents: 'none'})
  var rule = hover.append('line').at({y2: height})
  var dot = hover.append('circle.later').at({r: 4})
  sel.node().setRow = row => {
    var d = rows[row - 1]
    rule.at({x1: x(row), x2: x(row)})
    dot.at({cx: x(row), cy: y(d.growth || 1)}).st({display: d.growth ? '' : 'none'})
  }
  hoverX(sel, svg, px => onHover(Math.max(1, Math.min(100, Math.round(x.invert(px))))))
}
