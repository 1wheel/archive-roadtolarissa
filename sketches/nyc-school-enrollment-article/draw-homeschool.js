// More charts: NYSED home instruction in NYC, K-6 vs 7-12, fall 2014 to 2025, with a faint total line
window.drawHomeschool = function(data){
  var rows = (data.a8 || []).map(d => Object.assign({total: d.k6 + d.g712}, d))
  if (!rows.length) return
  var mob = util.isMobile()
  var c = util.chart('.c-homeschool .chart', mob ? 230 : 260, {left: 46, right: 84, top: 22, bottom: 26})
  c.x.domain([2014, 2025])
  c.y.domain([0, 16000])
  c.xAxis.tickValues(d3.range(2014, 2026, mob ? 3 : 2)).tickFormat(d => d)
  c.yAxis.tickValues([0, 4000, 8000, 12000, 16000]).tickFormat(d => util.f(d))
  d3.drawAxis(c)
  util.ggPlot(c)
  util.pandemicBand(c, [2020, 2022])

  var X = d => c.x(d.year)
  var line = k => d3.line().x(X).y(d => c.y(d[k]))(rows)
  var SERIES = [
    {k: 'total', label: 'Total', col: '#8f8f8f', w: 1.25, dash: '3 3'},
    {k: 'k6', label: 'Grades K-6', col: '#b5b5b5', w: 2.5},
    {k: 'g712', label: 'Grades 7-12', col: util.NAVY, w: 2.5},
  ]
  SERIES.forEach(s => c.svg.append('path').at({d: line(s.k), fill: 'none', stroke: s.col, strokeWidth: s.w, strokeDasharray: s.dash || null}))

  // end labels at the line ends
  var last = rows[rows.length - 1]
  SERIES.forEach(s => {
    c.svg.append('circle').at({cx: X(last), cy: c.y(last[s.k]), r: s.k == 'total' ? 2.5 : 3.5, fill: s.col, stroke: '#fff', strokeWidth: 1.5})
    c.svg.append('text.end-label')
      .at({x: X(last) + 7, y: c.y(last[s.k]), dy: '.33em', fill: s.k == 'k6' ? '#888' : s.col})
      .st({fontWeight: s.k == 'g712' ? 600 : 400})
      .text(s.label)
  })

  // crossover: first year 7-12 exceeds K-6 (2022 in the NYSED data); leader points at the interpolated crossing
  var iX = rows.findIndex((d, i) => i > 0 && d.g712 > d.k6 && rows[i - 1].g712 <= rows[i - 1].k6)
  if (iX > 0){
    var a = rows[iX - 1], b = rows[iX]
    var t = (a.k6 - a.g712)/((a.k6 - a.g712) - (b.k6 - b.g712))
    var cxY = a.year + t, cxV = a.k6 + t*(b.k6 - a.k6)
    var px = c.x(cxY), py = c.y(cxV)
    c.svg.append('circle').at({cx: px, cy: py, r: 3, fill: 'none', stroke: util.NAVY, strokeWidth: 1.5})
    var ly = c.y(3400)
    util.leader(c.svg, px, py + 5, px + 6, ly - 10)
    util.note(c.svg, px + 2, ly, ['Secondary passes', 'elementary, ' + b.year], {})
  }

  // peak callout on the total line
  var pk = rows.reduce((m, d) => d.total > m.total ? d : m, rows[0])
  c.svg.append('circle').at({cx: X(pk), cy: c.y(pk.total), r: 3.5, fill: '#8f8f8f', stroke: '#fff', strokeWidth: 1.5})
  util.note(c.svg, X(pk), c.y(pk.total) - 11, 'Peak ' + util.f(pk.total), {anchor: 'middle'})

  // start note
  var first = rows[0]
  util.note(c.svg, X(first) + 2, c.y(first.total) - 11, util.f(first.total), {cls: 'muted'})

  // hover: nearest year
  var hl = c.svg.append('path').at({stroke: '#555', strokeWidth: 1, pointerEvents: 'none', opacity: 0})
  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var yr = Math.round(c.x.invert(d3.mouse(this)[0])), d = rows.find(r => r.year == yr)
      if (!d) return
      hl.at({d: `M${X(d)},0V${c.height}`, opacity: 1})
      util.tt(`<div class='tt-h'>${util.sy(d.year)} school year</div>` +
        util.ttRow('Grades 7-12', util.f(d.g712), util.NAVY) +
        util.ttRow('Grades K-6', util.f(d.k6), '#b5b5b5') +
        util.ttRow('Total', util.f(d.total)) +
        util.ttRow('Share in 7-12', Math.round(100*d.g712/d.total) + '%'))
    })
    .on('mouseout', () => { hl.at({opacity: 0}); util.ttHide() })
}
