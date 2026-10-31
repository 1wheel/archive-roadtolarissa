// Main story: share of district and charter 5th graders whose school had no 6th grade the next fall (a9).
// Averages over the school-level years in a1.transition_falls. Two 100% bars.
window.drawSchoolEnds = function(data){
  if (!data.a9) return
  var mob = util.isMobile(), A = data.a9
  var rows = [
    {label: 'District', ends: A['DOE, ends at 5 g5'], cont: A['DOE, continues g5']},
    {label: 'Charter', ends: A['charter, ends at 5 g5'], cont: A['charter, continues g5']},
  ]
  rows.forEach(d => { d.tot = d.ends + d.cont; d.pEnds = 100 * d.ends / d.tot })
  var C = {ends: util.NAVY, cont: util.LIGHT}

  var c = util.chart('.c-school-ends .chart', 2 * (mob ? 40 : 44), {left: mob ? 60 : 70, right: 10, top: 22, bottom: 6})
  c.x.domain([0, 100])
  c.y = d3.scaleBand().domain(rows.map(d => d.label)).range([0, c.height]).paddingInner(.28)
  var bh = c.y.bandwidth()

  // segment names above the top bar
  util.note(c.svg, 0, -10, mob ? 'School ends at 5th' : 'School ends at 5th grade', {cls: 'dark'})
  util.note(c.svg, c.width, -10, mob ? 'School continues' : 'School continues to 6th grade', {anchor: 'end', cls: 'muted'})

  var g = c.svg.appendMany('g', rows).translate(d => [0, c.y(d.label)])
  g.append('text').at({x: -8, y: bh/2, dy: '.33em', textAnchor: 'end'}).st({fontSize: 12, fill: '#333', fontWeight: 600}).text(d => d.label)
  g.append('rect').at({width: d => c.x(d.pEnds), height: bh, fill: C.ends})
  g.append('rect').at({x: d => c.x(d.pEnds), width: d => c.width - c.x(d.pEnds), height: bh, fill: C.cont, stroke: '#fff', strokeWidth: 1})

  var pctText = v => Math.round(v) + '%'
  g.append('text').at({x: d => d.pEnds > 20 ? 8 : c.x(d.pEnds) - 4, y: bh/2, dy: '.33em', textAnchor: d => d.pEnds > 20 ? 'start' : 'end'})
    .st({fill: '#fff', fontWeight: 600, fontSize: 12}).text(d => pctText(d.pEnds))
  g.append('text').at({x: c.width - 8, y: bh/2, dy: '.33em', textAnchor: 'end'})
    .st({fill: util.NAVY, fontWeight: 600, fontSize: 12}).text(d => pctText(100 - d.pEnds))

  g.append('rect').at({x: -c.margin.left, width: c.width + c.margin.left, height: bh, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => util.tt(`<div class='tt-h'>${d.label} fifth graders, average year</div>` +
      util.ttRow('School ends at 5th grade', util.f(d.ends) + ' (' + d.pEnds.toFixed(1) + '%)', C.ends) +
      util.ttRow('School continues to 6th', util.f(d.cont) + ' (' + (100 - d.pEnds).toFixed(1) + '%)', C.cont) +
      `<div class='tt-note'>A school continues if it enrolled sixth graders the following fall.</div>`))
    .on('mouseout', util.ttHide)
}
