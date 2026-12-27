function drawDensity(sel, rows, onHover, {keys, domain, ticks, tickFormat}){
  sel.html('')
  var {svg, width, height} = d3.conventions({
    sel: sel.append('div'),
    totalWidth: sel.node().clientWidth,
    totalHeight: window.innerWidth <= 1000 ? 230 : 290,
    margin: {left: 44, right: 12, top: 6, bottom: 42},
  })
  var shown = rows.filter(d => d.then > 0)

  // each row is 1% of adults, spread as a normal curve on log income
  var sd = Math.log2(1.2)
  var density = (key, v) => d3.sum(shown, d => Math.exp(-.5*(Math.log2(v/d[key])/sd)**2))/(sd*Math.sqrt(2*Math.PI))

  var x = d3.scaleLog().domain(domain).range([0, width])
  var y = d3.scaleLinear().domain([0, 40]).range([height, 0])

  svg.append('rect.bg').at({width, height})
  svg.append('g.axis').translate(height, 1).call(d3.axisBottom(x).tickValues(ticks).tickSize(-height).tickPadding(20).tickFormat(tickFormat))
  svg.append('g.axis').call(d3.axisLeft(y).tickValues([0, 10, 20, 30, 40]).tickSize(-width).tickPadding(6).tickFormat(d => d + '%'))
  svg.selectAll('.domain').remove()
  svg.append('text.scale').at({x: 8, y: 17}).text('Adults per doubling of income')

  var grid = d3.range(0, width + 1, 2).map(px => x.invert(px))
  var cls = ['then', 'later']
  keys.forEach((key, i) => {
    var pts = grid.map(v => [x(v), y(density(key, v))])
    svg.append('path.area').at({d: d3.area().y0(height)(pts)}).classed(cls[i], 1)
    svg.append('path.line').at({d: d3.line()(pts)}).classed(cls[i], 1)
    // the 97 rows themselves
    svg.appendMany('path.rug', shown).classed(cls[i], 1).at({d: d => `M${x(d[key])},${height + 3 + i*7}v6`})
  })

  // year on the outer flank of each curve, top 1% joined between years
  var [a, b] = keys.map(key => rows[key == keys[0] ? 19 : 84][key])
  svg.append('text.label.halo.then').at({x: x(a) - 8, y: y(density(keys[0], a)), textAnchor: 'end'}).text('1965')
  svg.append('text.label.halo.later').at({x: x(b) + 8, y: y(density(keys[1], b))}).text('2025')
  var [x0, x1] = keys.map(key => x(rows[99][key]))
  keys.forEach((key, i) => svg.append('path.stem').classed(cls[i], 1)
    .at({d: `M${[x0, x1][i]},${y(density(key, rows[99][key]))}V${y(14)}`}))
  svg.append('path.stem.later').at({d: `M${x0},${y(14)}H${x1}m-4,-3l4,3l-4,3`})
  svg.append('text.label.halo.later').at({x: x1 + 4, y: y(14) - 7, textAnchor: 'end'}).text('Top 1%')

  var hover = svg.append('g.hover').st({pointerEvents: 'none'})
  var marks = hover.appendMany('g', keys)
  marks.append('line').at({y2: height + 16})
  marks.append('circle').at({r: 4}).attr('class', (d, i) => cls[i])
  sel.node().setRow = row => {
    var d = rows[row - 1]
    hover.st({display: d.then ? '' : 'none'})
    if (!d.then) return
    marks.at({transform: key => `translate(${x(d[key])},0)`})
    marks.select('circle').at({cy: key => y(density(key, d[key]))})
  }
  // nearest 2025 row
  hoverX(sel, svg, px => onHover(shown[d3.scan(shown, (a, b) => Math.abs(x(a[keys[1]]) - px) - Math.abs(x(b[keys[1]]) - px))].row))
}
