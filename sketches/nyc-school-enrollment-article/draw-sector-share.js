// More charts: 100% stacked bar per grade, fall 2025. Charter at the bottom so the 2011 charter
// share (dashed ghost) shares a baseline with the 2025 wedge. District grey, private light on top.
window.drawSectorShare = function(data){
  if (!data.a12) return
  var mob = util.isMobile()
  var byYear = y => data.a12.filter(d => d.year == y)
  var rows = byYear(2025), old = {}
  byYear(2011).forEach(d => old[d.grade] = d)

  var c = util.chart('.c-sector-share .chart', mob ? 250 : 270, {left: 36, right: mob ? 50 : 58, top: 8, bottom: 24})
  var x = d3.scaleBand().domain(util.GR).range([0, c.width]).paddingInner(.18).paddingOuter(.05)
  c.x = x
  c.y.domain([0, 100])
  c.xAxis = d3.axisBottom(x).tickFormat(d => d)
  c.yAxis.tickValues([0, 25, 50, 75, 100]).tickFormat(d => d + (d == 100 ? '%' : ''))
  d3.drawAxis(c)
  util.ggPlot(c, {noX: true})
  c.svg.selectAll('.x text').at({y: 6})

  var SEC = [
    {key: 'charter', label: 'Charter', color: util.NAVY},
    {key: 'doe', label: 'District', color: util.GREY},
    {key: 'private', label: 'Private', color: util.LIGHT},
  ]
  var segs = []
  rows.forEach(d => {
    var y0 = 0
    SEC.forEach(s => { segs.push({row: d, s, y0, y1: y0 + d[s.key]}); y0 += d[s.key] })
  })

  var bw = x.bandwidth()
  var rects = c.svg.appendMany('rect.seg', segs).at({
    x: d => x(d.row.grade), width: bw,
    y: d => c.y(d.y1), height: d => Math.max(0, c.y(d.y0) - c.y(d.y1)),
    fill: d => d.s.color, stroke: '#fff', strokeWidth: .5,
  })

  // 2011 charter share: dashed outline, no fill, from the same baseline
  c.svg.appendMany('rect.ghost', rows).at({
    x: d => x(d.grade) + 1, width: bw - 2,
    y: d => c.y(old[d.grade].charter), height: d => c.height - c.y(old[d.grade].charter),
    fill: 'none', stroke: '#fff', strokeWidth: 1.2, strokeDasharray: '3 2', pointerEvents: 'none',
  })

  // direct series labels to the right of the 12th-grade bar
  var last = rows[rows.length - 1], lx = x('12') + bw + 5
  var mid = k => { var s = segs.find(e => e.row == last && e.s.key == k); return c.y((s.y0 + s.y1)/2) }
  c.svg.append('text.end-label').at({x: lx, y: mid('private'), dy: '.33em', fill: '#6d7f99'}).text('Private')
  c.svg.append('text.end-label').at({x: lx, y: mid('doe'), dy: '.33em', fill: '#777'}).text('District')
  c.svg.append('text.end-label').at({x: lx, y: Math.min(mid('charter'), c.height - 8), dy: '.33em', fill: util.NAVY})
    .st({fontWeight: 600}).text('Charter')

  // callouts on the charter wedge at 6th and 9th grade, staggered so they clear each other on phones
  var cx = g => x(g) + bw/2
  var callout = (g, yText, lines) => {
    var top = c.y(rows.find(d => d.grade == g).charter)
    util.leader(c.svg, cx(g), top - 2, cx(g), c.y(yText) + 4)
    util.note(c.svg, cx(g), c.y(yText) - 6 - (lines.length - 1)*13, lines, {anchor: 'middle'})
  }
  callout('6', 44, ['16.0% of all', '6th graders'])
  callout('9', 24, ['9.5% of', '9th graders'])

  // ghost label at kindergarten
  var k11 = c.y(old.K.charter)
  util.leader(c.svg, cx('K') + bw/2 - 2, k11 - 1, cx('K') + bw/2 + 8, c.y(22))
  util.note(c.svg, cx('K') + bw/2 + 2, c.y(22) - 8, 'Outline: 2011', {cls: 'muted'})

  // labels and leaders never block hover on the bars
  c.svg.selectAll('.annotation, .end-label, .leader').st({pointerEvents: 'none'})

  // tooltips per segment
  rects
    .on('mouseover', function(d){
      rects.at({opacity: e => e.row == d.row ? 1 : .55})
      var r = d.row, o = old[r.grade]
      util.tt(`<div class='tt-h'>${r.grade == 'K' ? 'Kindergarten' : util.gradeName(r.grade) + ' grade'}, fall 2025</div>` +
        SEC.slice().reverse().map(s => util.ttRow(s.label, r[s.key].toFixed(1) + '%', s.color).replace("class='tt-row'", s == d.s ? "class='tt-row' style='font-weight:600'" : "class='tt-row'")).join('') +
        `<div class='tt-note'>Charter share in fall 2011: ${o.charter.toFixed(1)}%</div>`)
    })
    .on('mousemove', () => util.tt(ttSel.html()))
    .on('mouseout', () => { rects.at({opacity: 1}); util.ttHide() })
}
