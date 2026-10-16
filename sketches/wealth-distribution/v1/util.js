window.util = (function(){
  var LABELS = {TopPt1: 'Top 0.1%', RemainingTop1: 'Next 0.9%', Next9: 'Next 9%', Next40: 'Next 40%', Bottom50: 'Bottom 50%'}
  // categorical slots 1-5 of the dataviz reference palette, fixed order (validated adjacent-pair, light)
  var COLORS = {TopPt1: '#2a78d6', RemainingTop1: '#eb6834', Next9: '#1baf7a', Next40: '#eda100', Bottom50: '#e87ba4'}

  // "1989:Q3" -> 1989.625 (mid-quarter, decimal years)
  var qToYear = q => +q.slice(0, 4) + (+q.slice(-1) - 1)/4 + .125
  var qLabel = q => q.replace(':', ' ')

  var fmtT = v => v >= 10 ? '$' + d3.format('.0f')(v) + 'T' : v >= 1 ? '$' + d3.format('.1f')(v) + 'T' : '$' + d3.format('.0f')(v*1000) + 'B'
  var fmtUsd = v => v >= 1e9 ? '$' + d3.format('.1f')(v/1e9) + 'B'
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

  // opts: sel, quarters, series [{g, values}], yType 'log'|'linear', yDomain, yTicks, yTickFormat,
  //       endFormat(v), ttRow(g, i) -> html string for the value cell
  function lineChart(opts){
    var sel = d3.select(opts.sel).html('')
    var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
    var isMobile = w < 560
    var c = d3.conventions({sel: sel, totalWidth: w, height: isMobile ? 240 : 300,
      margin: {top: 10, right: isMobile ? 104 : 124, bottom: 26, left: 46}})

    var xs = opts.quarters.map(qToYear)
    c.x = d3.scaleLinear().domain([1989.5, xs[xs.length - 1] + .125]).range([0, c.width])
    c.y = (opts.yType == 'log' ? d3.scaleLog() : d3.scaleLinear()).domain(opts.yDomain).range([c.height, 0])

    var xTicks = d3.range(1990, 2030, isMobile ? 10 : 5)
    c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).tickValues(xTicks).tickFormat(d3.format('d')))
    var yAxis = d3.axisLeft(c.y).tickFormat(opts.yTickFormat)
    if (opts.yTicks) yAxis.tickValues(opts.yTicks); else yAxis.ticks(6)
    c.svg.append('g.y.axis').call(yAxis)
    ggPlot(c)

    var line = d3.line().x((d, i) => c.x(xs[i])).y(d => c.y(d))
    var series = opts.series
    c.svg.appendMany('path.series-line', series).at({d: d => line(d.values), stroke: d => COLORS[d.g]})

    // end dots + direct labels (ink text, colored mark carries identity)
    var n = xs.length - 1
    var ends = series.map(d => ({g: d.g, v: d.values[n], y0: c.y(d.values[n])}))
    spread(ends, 15, c.height)
    c.svg.appendMany('circle.end-dot', ends).at({cx: c.x(xs[n]), cy: d => d.y0, r: 4, fill: d => COLORS[d.g]})
    c.svg.appendMany('path.leader', ends.filter(d => Math.abs(d.y - d.y0) > 2))
      .at({d: d => ['M', c.x(xs[n]) + 5, d.y0, 'L', c.x(xs[n]) + 10, d.y].join(' '), stroke: '#bbb', fill: 'none'})
    var lab = c.svg.appendMany('text.end-label', ends).at({x: c.x(xs[n]) + 12, y: d => d.y, dy: '.33em'})
    lab.append('tspan').text(d => LABELS[d.g] + ' ')
    lab.append('tspan.val').text(d => opts.endFormat(d.v))

    // crosshair + tooltip
    var hover = c.svg.append('g').st({display: 'none'})
    var hLine = hover.append('line.hover-line').at({y1: 0, y2: c.height})
    var hDots = hover.appendMany('circle.hover-dot', series).at({r: 4, fill: d => COLORS[d.g]})
    var bisect = i => Math.max(0, Math.min(n, Math.round((c.x.invert(i) - xs[0])*4)))

    c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(){
        var m = d3.mouse(this), i = bisect(m[0]), px = c.x(xs[i])
        hover.st({display: ''})
        hLine.at({x1: px, x2: px})
        hDots.at({cx: px, cy: d => c.y(d.values[i])})
        var rows = series.slice().sort((a, b) => b.values[i] - a.values[i])
        tt.html('<div class="tt-q">' + qLabel(opts.quarters[i]) + '</div>' + rows.map(d =>
          '<div class="tt-row"><span><span class="k" style="background:' + COLORS[d.g] + '"></span>' + LABELS[d.g] +
          '</span><span class="v">' + opts.ttRow(d.g, i) + '</span></div>').join(''))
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
    return () => d3.select(sel).select('button.on').node().dataset.v
  }

  return {LABELS, COLORS, qLabel, fmtT, fmtUsd, lineChart, toggle}
})()
