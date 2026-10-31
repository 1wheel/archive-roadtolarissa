// Section 3: by the fall a class reached 6th grade, net 5->6 change: district (below 0), charter + private (above 0), net line
window.drawFlowBars = function(data){
  var mob = util.isMobile(), mode = (window.state || {}).flowMode || 'count'
  var rows = data.main.flow.filter(d => d.charter != null)          // sixth-grade falls 2012-2025
  var conv = mode == 'pct' ? (d, v) => 100 * v / d.districtFrom : (d, v) => v
  var fmt = mode == 'pct' ? v => util.pct(v) : v => util.fs(v)
  var fmtAxis = mode == 'pct' ? v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + '%' : v => (v > 0 ? '+' : v < 0 ? '−' : '') + util.f(Math.abs(v))

  var C = {district: '#b5b5b5', charter: util.NAVY, private: util.LIGHT}
  rows = rows.map(d => {
    var o = {d, year: d.fall6, district: conv(d, d.district), charter: conv(d, d.charter), private: conv(d, d.private), net: conv(d, d.combined)}
    // stacks: charter from 0 up; private on top of charter if positive, below district if negative
    o.segs = [
      {k: 'district', y0: 0, y1: o.district},
      {k: 'charter', y0: 0, y1: o.charter},
      o.private >= 0 ? {k: 'private', y0: o.charter, y1: o.charter + o.private} : {k: 'private', y0: o.district, y1: o.district + o.private},
    ]
    return o
  })

  var c = util.chart('.c-flow-bars .chart', mob ? 300 : 340, {left: mob ? 50 : 56, right: mob ? 58 : 108, top: 16, bottom: 26})
  c.x = d3.scaleBand().domain(rows.map(d => d.year)).range([0, c.width]).paddingInner(mob ? .2 : .28).paddingOuter(.15)
  if (mode == 'pct') c.y.domain([-9.6, 5]); else c.y.domain([-6500, 3200]).nice()
  c.xAxis = d3.axisBottom(c.x).tickValues(rows.map(d => d.year).filter(y => !mob || (2025 - y) % 2 == 0))
    .tickFormat(y => mob ? "'" + String(y).slice(2) : y)
  c.yAxis.ticks(mob ? 5 : 7).tickFormat(fmtAxis)
  d3.drawAxis(c)
  util.ggPlot(c, {noX: true})
  util.pandemicBand(c, [2020, 2022])
  c.svg.append('path.zero').at({d: `M0,${c.y(0)}H${c.width}`})

  var bw = c.x.bandwidth()
  var col = c.svg.appendMany('g', rows).translate(d => [c.x(d.year), 0])
  col.appendMany('rect', d => d.segs)
    .at({x: 0, width: bw, y: s => c.y(Math.max(s.y0, s.y1)), height: s => Math.abs(c.y(s.y0) - c.y(s.y1)), fill: s => C[s.k]})

  // net line
  var line = d3.line().x(d => c.x(d.year) + bw/2).y(d => c.y(d.net))
  c.svg.append('path').at({d: line(rows), fill: 'none', stroke: '#111', strokeWidth: 1.5})
  c.svg.appendMany('circle', rows).at({cx: d => c.x(d.year) + bw/2, cy: d => c.y(d.net), r: mob ? 2.8 : 3.5, fill: '#111', stroke: '#fff', strokeWidth: 1})

  // hover columns
  col.append('rect').at({x: -c.x.step() * c.x.paddingInner()/2, width: c.x.step(), y: 0, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', o => util.tt(
      `<div class='tt-h'>5th grade fall ${o.year - 1} → 6th grade fall ${o.year}</div>` +
      util.ttRow('District', fmt(o.district), C.district) + util.ttRow('Charter', fmt(o.charter), C.charter) +
      util.ttRow('Private', fmt(o.private), C.private) + util.ttRow('<b>Net, all schools</b>', '<b>' + fmt(o.net) + '</b>') +
      (mode == 'pct' ? `<div class='tt-note'>Percent of ${util.f(o.d.districtFrom)} district 5th graders</div>` : '') +
      (o.year == 2017 ? `<div class='tt-note'>Private counts for 2016-17 differ by 5 to 31 students per grade between two NYSED files.</div>` : '')))
    .on('mouseout', util.ttHide)

  // end labels at the 2025 column
  var last = rows[rows.length - 1], lx = c.x(last.year) + bw + 6
  var labs = [
    {t: 'Charter', y: c.y(last.charter/2), color: util.NAVY},
    {t: 'Private', y: c.y(last.charter + last.private/2), color: '#6d7f99'},
    {t: mob ? 'Net, all' : 'Net, all schools', y: c.y(last.net), color: '#111', bold: 1},
    {t: 'District', y: c.y(last.district * .75), color: '#888'},
  ]
  // keep labels at least 13px apart, top to bottom
  labs.sort((a, b) => a.y - b.y).forEach((l, i, arr) => { if (i && l.y - arr[i-1].y < 13) l.y = arr[i-1].y + 13 })
  labs.forEach(l => c.svg.append('text.end-label').at({x: lx, y: l.y, dy: '.33em', fill: l.color}).st({fontWeight: l.bold ? 600 : 400, fontSize: mob ? 11 : 12}).text(l.t))

  // callouts
  var p21 = rows.find(d => d.year == 2021)
  util.note(c.svg, c.x(2021) + bw/2, c.y(p21.district) + 11, 'District ' + fmt(p21.district), {anchor: mob ? 'end' : 'middle'})
  var r3 = rows.filter(d => d.year >= 2023)
  var topY = c.y(d3.max(r3, d => d.charter + Math.max(0, d.private))) - 10
  var x0 = c.x(2023), x1 = c.x(2025) + bw
  c.svg.append('path.leader').at({d: `M${x0},${topY + 4}V${topY}H${x1}V${topY + 4}`})
  util.note(c.svg, (x0 + x1)/2, topY - 9, mob ? 'Net about 0' : 'Net about zero, 2023-25', {anchor: 'middle'})

  c.svg.append('text.annotation.muted').at({x: (c.x(2020) + c.x(2022) + bw)/2, y: 10, textAnchor: 'middle'}).text(mob ? 'Pandemic' : 'Pandemic years').st({fontWeight: 400, fontSize: 10.5})
}
