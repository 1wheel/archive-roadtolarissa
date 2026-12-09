// Who moved up: each group's mean earnings percentile 2000 -> 2025 (arrows on 0-100) beside its share of
// full-time workers 2000 -> 2025, for the selected cut, plus a table of the same numbers. Rows and the table
// are sized for the cut with the most rows, so toggling never moves anything.
var movedState = {cut: 'edu'}

window.drawMoved = function(data){
  var M = data.moved, sectionSel = d3.select('.c-moved'), chartSel = sectionSel.select('.chart')
  var i0 = M.years.indexOf(2000), i1 = M.years.indexOf(2025)
  var maxRows = d3.max(M.cuts, d => d.groups.length)
  var FELL = util.navy, ROSE = '#d1603d', SHARE = '#7d8ea6'
  var nice = g => g.replace('Other', 'Asian/other')
  var pt1 = d => (d*100).toFixed(1), pc1 = d => (d*100).toFixed(1) + '%'

  var w = util.width(chartSel, 760), mobile = w < 600
  var labelW = mobile ? 108 : 124, rowH = mobile ? 26 : 30, plotH = maxRows*rowH
  var top = 22, axisH = 34
  // desktop: label | percentile panel | share panel side by side. phone: two stacked blocks
  var shareLabW = 96
  var pctW = mobile ? w - labelW - 10 : Math.round((w - labelW - 28)*.64)
  var shareW = mobile ? w - labelW - shareLabW : w - labelW - 28 - pctW - shareLabW
  var blockH = top + plotH + axisH
  var totalH = mobile ? blockH*2 + 10 : blockH

  chartSel.selectAll('svg').remove()
  var svg = chartSel.append('svg').at({width: w, height: totalH})
  var tt = chartSel.node().__tt || (chartSel.node().__tt = util.tooltip(chartSel))

  var pg = svg.append('g').translate([labelW, top])
  var sg = svg.append('g').translate(mobile ? [labelW, blockH + 10 + top] : [labelW + pctW + 28, top])
  var x = d3.scaleLinear().domain([0, 1]).range([0, pctW])
  var xs = d3.scaleLinear().range([0, shareW])

  function panel(g, scale, ticks, fmt, title, pw){
    g.append('rect.bg-rect').at({width: pw, height: plotH, fill: '#EAECED'})
    g.appendMany('path', ticks).at({d: t => 'M' + scale(t) + ',0V' + plotH, stroke: '#fff', strokeWidth: 1})
    g.appendMany('text.axis-tick', ticks).at({x: scale, y: plotH + 14, textAnchor: 'middle', fill: '#8a8a8a'}).text(fmt)
    g.append('text.axis-title').at({x: pw/2, y: plotH + 29, textAnchor: 'middle'}).text(title)
  }
  panel(pg, x, [0, .25, .5, .75, 1], d => d*100, mobile ? 'average earnings percentile' : 'average earnings percentile, full-time wage earners', pctW)
  var shareAxisG = sg.append('g')

  // 50 line: the average worker sits there every year
  pg.append('path').at({d: 'M' + x(.5) + ',-4V' + plotH, stroke: '#555', strokeWidth: 1, strokeDasharray: '3 3'})
  pg.append('text.annotation.ref-label').at({x: x(.5), y: -8, textAnchor: 'middle'}).text('average worker, every year')

  var rowsG = svg.append('g')
  var hoverG = svg.append('g.row-hover')

  function arrow(g, xa, xb, y, color){
    var dir = xb < xa ? -1 : 1, len = Math.abs(xb - xa), head = Math.min(7, len)
    g.append('circle').at({cx: xa, cy: y, r: 3.2, fill: '#fff', stroke: color, strokeWidth: 1.5})
    if (len > 3.5) g.append('path').at({d: 'M' + (xa + dir*3.2) + ',' + y + 'H' + (xb - dir*head), stroke: color, strokeWidth: 2})
    g.append('path').at({d: 'M' + xb + ',' + y + 'L' + (xb - dir*7) + ',' + (y - 4.5) + 'L' + (xb - dir*7) + ',' + (y + 4.5) + 'Z', fill: color})
  }

  function render(){
    var cut = M.cuts.find(d => d.key == movedState.cut), groups = cut.groups
    var y = d3.scaleBand().domain(d3.range(groups.length)).range([0, plotH]).paddingInner(0)
    var cy = i => y(i) + y.bandwidth()/2
    var smax = d3.max(groups, g => Math.max(g.share[i0], g.share[i1]))
    var sTop = Math.ceil(smax*10 + .01)/10
    xs.domain([0, sTop])
    var sTicks = d3.range(0, sTop + .001, sTop > .4 ? .2 : .1)

    shareAxisG.html('')
    panel(shareAxisG, xs, sTicks, d => Math.round(d*100) + '%', 'share of full-time workers', shareW)

    rowsG.html('')
    groups.forEach((g, i) => {
      var p0 = g.pct[i0], p1 = g.pct[i1], s0 = g.share[i0], s1 = g.share[i1], color = p1 < p0 ? FELL : ROSE
      var yy = top + cy(i), syy = (mobile ? blockH + 10 : 0) + top + cy(i)
      rowsG.append('text.row-label').at({x: labelW - 8, y: yy + 4, textAnchor: 'end'}).text(nice(g.name))
      if (mobile) rowsG.append('text.row-label').at({x: labelW - 8, y: syy + 4, textAnchor: 'end'}).text(nice(g.name))
      var a = rowsG.append('g').translate([labelW, 0])
      arrow(a, x(p0), x(p1), yy, color)
      var left = p1 < p0
      a.append('text.annotation.end-label').at({x: x(p1) + (left ? -10 : 10), y: yy + 4, textAnchor: left ? 'end' : 'start', fill: color}).text(pt1(p1))
      a.append('text.annotation').at({x: x(p0) + (left ? 7 : -7), y: yy + 4, textAnchor: left ? 'start' : 'end'}).st({fill: '#777'}).text(pt1(p0))
      var b = rowsG.append('g').translate(mobile ? [labelW, 0] : [labelW + pctW + 28, 0])
      arrow(b, xs(s0), xs(s1), syy, SHARE)
      b.append('text.annotation').at({x: xs(Math.max(s0, s1)) + 8, y: syy + 4}).text(pc1(s0) + ' → ' + pc1(s1))
    })

    // row hover: a sparkline of the group's percentile, every year
    hoverG.html('')
    var offs = mobile ? [0, blockH + 10] : [0]
    hoverG.appendMany('rect', d3.merge(offs.map(o => groups.map((g, i) => ({g, i, o})))))
      .at({x: 0, y: d => d.o + top + y(d.i), width: w, height: y.bandwidth(), fill: 'rgba(0,0,0,0)'})
      .st({cursor: 'crosshair'})
      .on('mouseover', function(d){ spark(d.g, this) })
      .on('touchstart', function(d){ spark(d.g, this) })
      .on('mousemove', function(d){ spark(d.g, this) })
    hoverG.on('mouseleave', () => tt.hide())

    table(cut)
  }

  function spark(g, el){
    var sw = 220, sh = 64, m = {l: 4, r: 30, t: 10, b: 14}
    var pts = M.years.map((yr, i) => [yr, g.pct[i]]).filter(d => d[1] != null)
    var sx = d3.scaleLinear().domain(d3.extent(M.years)).range([m.l, sw - m.r])
    var ext = d3.extent(pts, d => d[1]), pad = Math.max(.02, (ext[1] - ext[0])*.1)
    var sy = d3.scaleLinear().domain([ext[0] - pad, ext[1] + pad]).range([sh - m.b, m.t])
    var line = d3.line().x(d => sx(d[0])).y(d => sy(d[1]))
    var dot = yr => { var v = g.pct[M.years.indexOf(yr)]; return '<circle cx="' + sx(yr) + '" cy="' + sy(v) + '" r="2.8" fill="' + util.navy + '"/>' }
    var last = pts[pts.length - 1]
    var html = '<div class="tt-title">' + nice(g.name) + '</div>' +
      '<svg width="' + sw + '" height="' + sh + '" style="display:block">' +
      '<path d="' + line(pts) + '" fill="none" stroke="' + util.navy + '" stroke-width="1.5"/>' + dot(2000) + dot(2025) +
      '<text x="' + (sw - m.r + 4) + '" y="' + (sy(last[1]) + 4) + '" style="font-size:10px;fill:#333">' + pt1(last[1]) + '</text>' +
      '<text x="' + m.l + '" y="' + (sh - 2) + '" style="font-size:10px;fill:#999">' + M.years[0] + '</text>' +
      '<text x="' + (sw - m.r) + '" y="' + (sh - 2) + '" text-anchor="end" style="font-size:10px;fill:#999">' + last[0] + '</text></svg>' +
      '<div class="tt-note">Average percentile each year. Dots: 2000, 2025. 2026 is Jan&ndash;Oct.</div>'
    var r = el.getBoundingClientRect(), cr = chartSel.node().getBoundingClientRect()
    var mx = d3.event && d3.event.clientX != null ? d3.event.clientX - cr.left : w/2
    tt.show(html, mx, r.top - cr.top + r.height/2)
  }

  function table(cut){
    var tb = sectionSel.select('table.moved-tbl tbody')
    var rows = cut.groups.map(g => [nice(g.name), pc1(g.share[i0]), pc1(g.share[i1]), pt1(g.pct[i0]), pt1(g.pct[i1]), util.signed(g.pct[i1] - g.pct[i0])])
    rows.push(['All workers', '100%', '100%', pt1(M.overall[i0]), pt1(M.overall[i1]), util.signed(M.overall[i1] - M.overall[i0])])
    while (rows.length < maxRows + 1) rows.push(['', '', '', '', '', ''])
    var trs = tb.selectAll('tr').data(rows)
    trs.enter().append('tr').appendMany('td', d => d)
    // state goes in data attributes, not classes, so element identity (and the layout check's keys) stays fixed
    tb.selectAll('tr').data(rows).attr('data-k', d => d[0] == 'All workers' ? 'tot' : !d[0] ? 'empty' : null)
      .selectAll('td').data(d => d).text(d => d)
      .attr('data-s', (d, i) => i == 5 && d[0] == '−' ? 'neg' : i == 5 && d[0] == '+' ? 'pos' : null)
  }

  render()
  util.seg(sectionSel, movedState, render)
}
