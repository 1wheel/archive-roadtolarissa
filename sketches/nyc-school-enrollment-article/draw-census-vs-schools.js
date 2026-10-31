// Section 5: per transition, average % change in all schools vs Census estimate for the matching ages
window.drawCensusVsSchools = function(data){
  var mob = util.isMobile(), period = (window.state || {}).censusPeriod || '2011'
  var rows = period == 'report' ? data.main.transitionsReport : data.main.transitions2011
  var series = [
    {key: 'combined', label: 'all schools', color: util.NAVY},
    {key: 'census', label: 'Census estimate', color: '#b5b5b5'},
  ]
  var ages = {'K->1': '5-6', '1->2': '6-7', '2->3': '7-8', '3->4': '8-9', '4->5': '9-10', '5->6': '10-11', '6->7': '11-12', '7->8': '12-13'}
  var rowH = mob ? 38 : 36
  var c = util.chart('.c-census-vs-schools .chart', rowH * rows.length, {left: mob ? 40 : 70, right: mob ? 14 : 30, top: 4, bottom: 26})
  c.x.domain([-4, 1.5])
  c.y = d3.scaleBand().domain(rows.map(d => d.transition)).range([0, c.height])
  var bh = Math.min(11, (c.y.bandwidth() - 10) / 2)

  c.xAxis.tickValues(d3.range(-4, 2, 1)).tickFormat(d => d ? util.pct(d, 0) : '0')
  d3.drawAxis(c)
  c.svg.select('.y').remove()
  util.ggPlot(c, {noY: true})
  c.svg.append('rect').at({x: 0, width: c.width, y: c.y('5->6'), height: c.y.bandwidth(), fill: '#d9e0ea'})

  c.svg.appendMany('text', rows)
    .at({x: -8, y: d => c.y(d.transition) + c.y.bandwidth()/2, dy: '.33em', textAnchor: 'end', fill: d => d.transition == '5->6' ? '#222' : '#666'})
    .st({fontWeight: d => d.transition == '5->6' ? 600 : 400})
    .text(d => mob ? util.trShort(d.transition) : util.trName(d.transition))

  var g = c.svg.appendMany('g', rows).translate(d => [0, c.y(d.transition) + c.y.bandwidth()/2 - bh - 1])
  series.forEach((s, i) => {
    var y = i * (bh + 2)
    g.append('rect').at({
      x: d => c.x(Math.min(0, d[s.key])), width: d => Math.abs(c.x(d[s.key]) - c.x(0)),
      y, height: bh, fill: s.color})
    g.append('text').at({
      x: d => d[s.key] < 0 ? c.x(d[s.key]) - 4 : c.x(d[s.key]) + 4, y: y + bh/2, dy: '.33em',
      textAnchor: d => d[s.key] < 0 ? 'end' : 'start', fill: i ? '#777' : util.NAVY})
      .st({fontSize: 10.5, fontWeight: i ? 400 : 600})
      .text((d, j) => util.pct(d[s.key]) + (j == 0 && !mob ? ' ' + s.label : ''))
  })
  c.svg.append('path.zero').at({d: `M${c.x(0)},0V${c.height}`})

  g.append('rect').at({x: -c.margin.left, width: c.width + c.margin.left, y: -4, height: c.y.bandwidth(), fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => util.tt(`<div class='tt-h'>${util.trName(d.transition)} grade · ages ${ages[d.transition]}</div>` +
      util.ttRow('All schools', util.pct(d.combined), util.NAVY) + util.ttRow('Census estimate', util.pct(d.census), '#b5b5b5') +
      util.ttRow('District only', util.pct(d.district))))
    .on('mouseout', util.ttHide)

  // mobile: series names on the top row, right of zero
  if (mob){
    var t0 = rows[0], y0 = c.y(t0.transition) + c.y.bandwidth()/2 - bh - 1
    util.note(c.svg, c.x(0) + 5, y0 + bh/2, 'all schools', {})
    util.note(c.svg, c.x(0) + 5, y0 + bh * 1.5 + 2, 'Census', {cls: 'muted'})
  }
  // ages label on the 5->6 row
  // fixed spot in both modes: left edge on phones, right edge on desktop
  var ly = c.y('5->6') + c.y.bandwidth()/2
  if (mob) util.note(c.svg, 4, ly, 'Ages 10-11', {cls: 'dark'})
  else util.note(c.svg, c.width - 6, ly, 'Census ages 10-11', {anchor: 'end', cls: 'dark'})
}
