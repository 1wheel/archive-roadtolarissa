window.util = (function(){
  var LABELS = {top001: 'Top 0.01%', top01: 'Top 0.1%', top1: 'Top 1%', top10: 'Top 10%', top50: 'Top 50%'}
  // categorical slots 1-4 of the dataviz reference palette, same entity colors as v1 (validated, light)
  var COLORS = {top001: '#6a4ce2', top01: '#2a78d6', top1: '#eb6834', top10: '#1baf7a', top50: '#eda100'}

  var fmtUsd = v => v >= 1e9 ? '$' + d3.format('.1f')(v/1e9) + 'B'
    : v >= 1e7 ? '$' + d3.format('.0f')(v/1e6) + 'M'
    : v >= 1e6 ? '$' + d3.format('.1f')(v/1e6) + 'M'
    : v >= 1e3 ? '$' + d3.format('.0f')(v/1e3) + 'K' : '$' + d3.format('.0f')(v)

  var tt = d3.select('.tooltip')

  // ggplot-style chrome, as in sketches/podcast: gray panel, no domain, white grid at ticks, no tick marks
  function ggPlot(c){
    c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
    c.svg.selectAll('.domain').remove()
    c.svg.selectAll('.tick').selectAll('line').remove()
    c.svg.selectAll('.x text').at({y: 6})
    c.svg.selectAll('.y text').at({x: -6})
    c.svg.selectAll('.x .tick').selectAppend('path.grid').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
    c.svg.selectAll('.y .tick').selectAppend('path.grid').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
  }

  // nudge sorted end labels apart so they're at least `gap` px apart, staying inside [0, h]
  function spread(items, gap, h){
    items.sort((a, b) => a.y0 - b.y0)
    items.forEach(d => d.y = d.y0)
    for (var iter = 0; iter < 50; iter++){
      for (var i = 1; i < items.length; i++){
        var over = items[i - 1].y + gap - items[i].y
        if (over > 0){ items[i - 1].y -= over/2; items[i].y += over/2 }
      }
      items.forEach(d => d.y = Math.max(0, Math.min(h, d.y)))
    }
  }

  // opts: sel, years, series [{g, values, lo?, hi?}], yDomain, yTicks, yTickFormat,
  //       endFormat(v), ttRow(d, i) -> html for the value cell, xTicks(isMobile)?
  function lineChart(opts){
    var sel = d3.select(opts.sel).html('')
    var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
    var isMobile = w < 560
    var c = d3.conventions({sel: sel, totalWidth: w, height: isMobile ? 260 : 340,
      margin: {top: 10, right: isMobile ? 112 : 132, bottom: 26, left: 50}})

    var xs = opts.years
    c.x = d3.scaleLinear().domain([xs[0] - .8, xs[xs.length - 1] + .8]).range([0, c.width])
    c.y = d3.scaleLog().domain(opts.yDomain).range([c.height, 0])

    c.svg.append('g.x.axis').translate(c.height, 1)
      .call(d3.axisBottom(c.x).tickValues(opts.xTicks ? opts.xTicks(isMobile) : isMobile ? xs.filter((d, i) => i % 2 == 0) : xs).tickFormat(d3.format('d')))
    c.svg.append('g.y.axis').call(d3.axisLeft(c.y).tickValues(opts.yTicks).tickFormat(opts.yTickFormat))
    ggPlot(c)

    var series = opts.series
    var area = d3.area().x((d, i) => c.x(xs[i])).y0(d => c.y(d[0])).y1(d => c.y(d[1]))
    c.svg.appendMany('path.band', series.filter(d => d.lo))
      .at({d: d => area(d.lo.map((v, i) => [v, d.hi[i]])), fill: d => COLORS[d.g]})
    var line = d3.line().x((d, i) => c.x(xs[i])).y(d => c.y(d))
    c.svg.appendMany('path.series-line', series).at({d: d => line(d.values), stroke: d => COLORS[d.g]})
    series.forEach(s => {
      c.svg.appendMany('circle.year-dot', s.values).at({cx: (d, i) => c.x(xs[i]), cy: c.y, r: 3.5, fill: COLORS[s.g]})
    })

    // direct labels at the line end (ink text, colored mark carries identity)
    var n = xs.length - 1
    var ends = series.map(d => ({g: d.g, v: d.values[n], y0: c.y(d.values[n])}))
    spread(ends, 15, c.height)
    c.svg.appendMany('path.leader', ends.filter(d => Math.abs(d.y - d.y0) > 2))
      .at({d: d => ['M', c.x(xs[n]) + 5, d.y0, 'L', c.x(xs[n]) + 10, d.y].join(' '), stroke: '#bbb', fill: 'none'})
    var lab = c.svg.appendMany('text.end-label', ends).at({x: c.x(xs[n]) + 12, y: d => d.y, dy: '.33em'})
    lab.append('tspan').text(d => LABELS[d.g] + ' ')
    lab.append('tspan.val').text(d => opts.endFormat(d.v))

    // crosshair + tooltip, snapping to the nearest survey year
    var hover = c.svg.append('g').st({display: 'none'})
    var hLine = hover.append('line.hover-line').at({y1: 0, y2: c.height})
    var hDots = hover.appendMany('circle.hover-dot', series).at({r: 5, fill: d => COLORS[d.g]})
    var nearest = px => d3.scan(xs, (a, b) => Math.abs(c.x(a) - px) - Math.abs(c.x(b) - px))

    c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(){
        var i = nearest(d3.mouse(this)[0]), px = c.x(xs[i])
        hover.st({display: ''})
        hLine.at({x1: px, x2: px})
        hDots.at({cx: px, cy: d => c.y(d.values[i])})
        var rows = series.slice().sort((a, b) => b.values[i] - a.values[i])
        tt.html('<div class="tt-q">' + xs[i] + '</div>' + rows.map(d =>
          '<div class="tt-row"><span><span class="k" style="background:' + COLORS[d.g] + '"></span>' + LABELS[d.g] +
          '</span><span class="v">' + opts.ttRow(d, i) + '</span></div>').join(''))
          .classed('tooltip-hidden', false)
        var ttW = tt.node().offsetWidth, ex = d3.event.pageX, ey = d3.event.pageY
        var left = ex + 16 + ttW > window.scrollX + document.documentElement.clientWidth ? ex - 16 - ttW : ex + 16
        tt.st({left: left, top: ey - 20})
      })
      .on('mouseleave', () => {
        hover.st({display: 'none'})
        tt.classed('tooltip-hidden', true)
      })

    return c
  }

  function toggle(sel, cb){
    var btns = d3.select(sel).selectAll('button')
    btns.on('click', function(){
      btns.classed('on', false)
      d3.select(this).classed('on', true)
      cb(this.dataset.v)
    })
  }

  return {LABELS, COLORS, fmtUsd, lineChart, toggle, ggPlot, tt}
})()
