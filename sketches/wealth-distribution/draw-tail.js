// Top-of-the-tail cutoffs: SCF top 1% / 0.1% (measured), Forbes 400 cutoff (measured), and estimated
// top 0.01% / 0.001% / 0.0001% as bands spanning the methods in tail.json.
// drawTail(sel, data, {real}) renders into `sel` only; classes are prefixed tail-, styles injected once.
window.drawTail = (function(){
  var SERIES = [
    {k: 'top1', label: 'Top 1%', color: '#eb6834', kind: 'scf'},
    {k: 'top01', label: 'Top 0.1%', color: '#2a78d6', kind: 'scf'},
    {k: 'top001', label: 'Top 0.01%', color: '#e87ba4', kind: 'est'},
    {k: 'top0001', label: 'Top 0.001%', color: '#6250d6', kind: 'est'},
    {k: 'forbes', label: 'Forbes 400 cutoff', short: 'Forbes #400', color: '#444', kind: 'forbes'},
    {k: 'top00001', label: 'Top 0.0001%', color: '#e34948', kind: 'est'},
  ]
  var CSS = `
    .tail-root .tail-key{ display: flex; gap: 4px 16px; flex-wrap: wrap; font-size: 11px; color: #777; margin: 2px 0 8px; }
    .tail-root .tail-key svg{ display: inline-block; vertical-align: middle; margin-right: 5px; overflow: visible; }
    .tail-root .tail-band{ opacity: .22; pointer-events: none; }
    .tail-root .tail-line{ fill: none; stroke-width: 2px; stroke-linejoin: round; stroke-linecap: round; pointer-events: none; }
    .tail-root .tail-line.est{ stroke-dasharray: 5 3; }
    .tail-root .tail-line.forbes{ stroke-width: 1.5px; }
    .tail-root .tail-dot{ stroke: #fff; stroke-width: 1.5px; pointer-events: none; }
    .tail-root .tail-end{ font-size: 12px; fill: #333; paint-order: stroke; stroke: #fff; stroke-width: 3.5px; stroke-linejoin: round; }
    .tail-root .tail-end .val{ fill: #777; }
    .tail-root .tail-hline{ stroke: #555; stroke-width: 1px; pointer-events: none; }
    .tail-root table.tail-table{ border-collapse: collapse; font-size: 11px; font-variant-numeric: tabular-nums; margin-top: 10px; width: 100%; }
    .tail-root .tail-table th, .tail-root .tail-table td{ padding: 3px 6px; text-align: right; border-bottom: 1px solid #eee; white-space: nowrap; }
    .tail-root .tail-table th{ color: #666; font-weight: 600; }
    .tail-root .tail-table td:first-child, .tail-root .tail-table th:first-child{ text-align: left; }
    .tail-root .tail-table .sub{ color: #999; }
    .tail-tt .tt-row .k.est{ height: 7px; opacity: .45; }
    .tail-tt .tt-row .k.dash{ background: none !important; border-top: 2px dashed; height: 0; }
  `
  function injectCss(){
    if (document.getElementById('tail-style')) return
    d3.select('head').append('style').attr('id', 'tail-style').text(CSS)
  }
  var fmt = v => v == null ? '–' : v >= 1e9 ? '$' + d3.format(v >= 1e10 ? '.0f' : '.1f')(v/1e9) + 'B'
    : v >= 1e7 ? '$' + d3.format('.0f')(v/1e6) + 'M' : '$' + d3.format('.1f')(v/1e6) + 'M'

  function ggPlot(c){
    c.svg.append('rect.tail-bg').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
    c.svg.selectAll('.domain').remove()
    c.svg.selectAll('.tick').selectAll('line').remove()
    c.svg.selectAll('.x text').at({y: 6})
    c.svg.selectAll('.y text').at({x: -6})
    c.svg.selectAll('.x .tick').append('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
    c.svg.selectAll('.y .tick').append('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
  }

  // series in display dollars: [{...SERIES[i], pts: [{y, v, lo, hi}]}]
  function prep(data, real){
    var yi = {}; data.years.forEach((y, i) => yi[y] = i)
    var k = y => real ? 1/data.toNominal[yi[y]] : 1
    return SERIES.map(s => {
      var pts
      if (s.kind == 'scf') pts = data.scfYears.map((y, i) => ({y, v: data.scf[s.k][i]*k(y)}))
      else if (s.kind == 'forbes') pts = data.years.map((y, i) => ({y, v: data.forbes.r400[i] && data.forbes.r400[i]*k(y)})).filter(d => d.v)
      else {
        var b = data.band[s.k]
        pts = b.years.map((y, i) => ({y, v: b.mid[i]*k(y), lo: b.lo[i]*k(y), hi: b.hi[i]*k(y), n: b.n[i]}))
      }
      return Object.assign({}, s, {pts, byYear: d3.map(pts, d => d.y)})
    })
  }

  function spread(items, gap, h){
    items.sort((a, b) => a.y0 - b.y0)
    items.forEach(d => d.y = d.y0)
    for (var iter = 0; iter < 60; iter++){
      for (var i = 1; i < items.length; i++){
        var over = items[i - 1].y + gap - items[i].y
        if (over > 0){ items[i - 1].y -= over/2; items[i].y += over/2 }
      }
      items.forEach(d => d.y = Math.max(0, Math.min(h, d.y)))
    }
  }

  function chart(sel, data, opts){
    var series = prep(data, opts.real)
    var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
    var isMobile = w < 560
    var c = d3.conventions({sel: sel.append('div.tail-chart'), totalWidth: w, height: isMobile ? 320 : 420,
      margin: {top: 10, right: isMobile ? 132 : 150, bottom: 26, left: 50}})
    c.x = d3.scaleLinear().domain([1981.5, 2026.5]).range([0, c.width])
    c.y = d3.scaleLog().domain(opts.real ? [3e6, 3e10] : [1e6, 2e10]).range([c.height, 0]).clamp(true)
    var xt = d3.range(1985, 2026, isMobile ? 10 : 5)
    var yt = [1e6, 3e6, 1e7, 3e7, 1e8, 3e8, 1e9, 3e9, 1e10, 3e10].filter(t => t >= c.y.domain()[0] && t <= c.y.domain()[1])
    c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).tickValues(xt).tickFormat(d3.format('d')))
    c.svg.append('g.y.axis').call(d3.axisLeft(c.y).tickValues(yt).tickFormat(d => d >= 1e9 ? '$' + d/1e9 + 'B' : '$' + d/1e6 + 'M'))
    ggPlot(c)

    var area = d3.area().x(d => c.x(d.y)).y0(d => c.y(d.lo)).y1(d => c.y(d.hi))
    var line = d3.line().x(d => c.x(d.y)).y(d => c.y(d.v))
    var est = series.filter(d => d.kind == 'est')
    c.svg.appendMany('path.tail-band', est).at({d: d => area(d.pts), fill: d => d.color})
    c.svg.appendMany('path.tail-line', series).at({d: d => line(d.pts), stroke: d => d.color})
      .attr('class', d => 'tail-line ' + d.kind)
    series.filter(d => d.kind == 'scf').forEach(s => {
      c.svg.appendMany('circle.tail-dot', s.pts).at({cx: d => c.x(d.y), cy: d => c.y(d.v), r: 3.5, fill: s.color})
    })

    // direct labels at each line's last point
    var ends = series.map(s => {
      var d = s.pts[s.pts.length - 1]
      return {s, d, x0: c.x(d.y), y0: c.y(d.v)}
    })
    spread(ends, 15, c.height)
    var lx = c.x(2026.5) + 6
    c.svg.appendMany('path', ends).at({d: d => ['M', d.x0 + 4, d.y0, 'L', lx - 2, d.y].join(' '), stroke: '#bbb', fill: 'none'})
    var lab = c.svg.appendMany('text.tail-end', ends).at({x: lx, y: d => d.y, dy: '.33em'})
    lab.append('tspan').text(d => (isMobile && d.s.short || d.s.label) + (d.s.kind == 'est' ? '*' : '') + ' ')
    lab.append('tspan.val').text(d => fmt(d.d.v))

    // crosshair + tooltip, snapping to the nearest year
    var tt = d3.select('div.tail-tt')
    if (tt.empty()) tt = d3.select('body').append('div').attr('class', 'tooltip tail-tt tooltip-hidden')
    var hover = c.svg.append('g').st({display: 'none'})
    var hLine = hover.append('line.tail-hline').at({y1: 0, y2: c.height})
    var hDots = hover.appendMany('circle.tail-dot', series).at({r: 4.5, fill: d => d.color})
    var years = data.years
    c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(){
        var px = d3.mouse(this)[0]
        var yr = years[d3.scan(years, (a, b) => Math.abs(c.x(a) - px) - Math.abs(c.x(b) - px))]
        hover.st({display: ''})
        hLine.at({x1: c.x(yr), x2: c.x(yr)})
        hDots.st({display: d => d.byYear.has(yr) ? '' : 'none'})
          .at({cx: c.x(yr), cy: d => d.byYear.has(yr) ? c.y(d.byYear.get(yr).v) : 0})
        var rows = series.filter(d => d.byYear.has(yr)).sort((a, b) => b.byYear.get(yr).v - a.byYear.get(yr).v)
        tt.html('<div class="tt-q">' + yr + '</div>' + rows.map(s => {
          var p = s.byYear.get(yr)
          var key = s.kind == 'est' ? '<span class="k est" style="background:' + s.color + '"></span>'
            : '<span class="k" style="background:' + s.color + '"></span>'
          var v = s.kind == 'est' ? fmt(p.v) + '<span class="sub">' + fmt(p.lo) + '–' + fmt(p.hi) + '</span>' : fmt(p.v)
          return '<div class="tt-row"><span>' + key + s.label + (s.kind == 'est' ? '*' : '') + '</span><span class="v">' + v + '</span></div>'
        }).join(''))
          .classed('tooltip-hidden', false)
        var ttW = tt.node().offsetWidth, ex = d3.event.pageX, ey = d3.event.pageY
        var left = ex + 16 + ttW > window.scrollX + document.documentElement.clientWidth ? ex - 16 - ttW : ex + 16
        tt.st({left: left, top: ey - 20})
      })
      .on('mouseleave', () => { hover.st({display: 'none'}); tt.classed('tooltip-hidden', true) })
  }

  function key(sel){
    var k = sel.append('div.tail-key')
    var item = (draw, text) => {
      var s = k.append('span'), svg = s.append('svg').at({width: 22, height: 10})
      draw(svg); s.append('span').text(text)
    }
    item(svg => { svg.append('path').at({d: 'M0 5 H22', stroke: '#555', strokeWidth: 2}); svg.append('circle').at({cx: 11, cy: 5, r: 3, fill: '#555'}) }, 'measured: SCF survey years')
    item(svg => svg.append('path').at({d: 'M0 5 H22', stroke: '#444', strokeWidth: 1.5}), 'measured: Forbes 400, 400th fortune')
    item(svg => { svg.append('rect').at({width: 22, height: 10, fill: '#888', opacity: .3}); svg.append('path').at({d: 'M0 5 H22', stroke: '#555', strokeWidth: 2, strokeDasharray: '5 3'}) }, '*estimate: range across methods, dashed = median')
  }

  function table(sel, data, opts){
    var yi = {}; data.years.forEach((y, i) => yi[y] = i)
    var k = y => opts.real ? 1/data.toNominal[yi[y]] : 1
    var cell = (g, y) => {
      var b = data.band[g], i = b.years.indexOf(y)
      return i < 0 ? '–' : fmt(b.mid[i]*k(y)) + ' <span class="sub">' + fmt(b.lo[i]*k(y)) + '–' + fmt(b.hi[i]*k(y)) + '</span>'
    }
    var t = sel.append('div').st({overflowX: 'auto'}).append('table.tail-table')
    t.append('tr').html('<th>Year</th><th>Top 1%</th><th>Top 0.1%</th><th>Top 0.01%*</th><th>Top 0.001%*</th><th>Forbes 400 cutoff</th><th>Top 0.0001%*</th>')
    data.scfYears.forEach((y, i) => {
      t.append('tr').html('<td>' + y + '</td><td>' + fmt(data.scf.top1[i]*k(y)) + '</td><td>' + fmt(data.scf.top01[i]*k(y)) + '</td><td>' +
        cell('top001', y) + '</td><td>' + cell('top0001', y) + '</td><td>' + fmt(data.forbes.r400[yi[y]]*k(y)) + '</td><td>' + cell('top00001', y) + '</td>')
    })
  }

  return function drawTail(sel, data, opts){
    injectCss()
    sel = d3.select(sel).html('').classed('tail-root', true)
    key(sel)
    if (opts.view == 'table') table(sel, data, opts)
    else chart(sel, data, opts)
  }
})()
