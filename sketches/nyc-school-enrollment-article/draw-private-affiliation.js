// More charts: private school K-12 enrollment by affiliation, stacked area 2000-2025.
// Jewish sits on the baseline so its growth reads directly; bands labeled at both ends, no legend.
window.drawPrivateAffiliation = function(data){
  if (!data.a7) return
  var mob = util.isMobile()
  var AFFS = ['Jewish', 'Catholic', 'Independent', 'Other religious']   // bottom to top
  var COL = {Jewish: util.NAVY, Catholic: '#b5b5b5', Independent: util.LIGHT, 'Other religious': util.GREY}
  var TXT = {Jewish: '#fff', Catholic: '#333', Independent: '#333', 'Other religious': '#333'}
  var LBL = {Jewish: util.NAVY, Catholic: '#666', Independent: '#6d7f99', 'Other religious': '#888'}

  var years = d3.range(2000, 2026)
  var byYear = years.map(year => {
    var o = {year}
    data.a7.filter(d => d.year == year).forEach(d => o[d.aff] = d)
    o.total = d3.sum(AFFS, a => o[a] ? o[a].k12 : 0)
    return o
  }).filter(d => AFFS.every(a => d[a]))

  var stack = d3.stack().keys(AFFS).value((d, k) => d[k].k12)(byYear)

  var c = util.chart('.c-private-affiliation .chart', mob ? 250 : 270, {left: 44, right: mob ? 84 : 96, top: 10, bottom: 26})
  c.x.domain([2000, 2025])
  c.y.domain([0, 280000])
  c.xAxis.tickValues(mob ? [2000, 2010, 2020, 2025] : [2000, 2005, 2010, 2015, 2020, 2025]).tickFormat(d => d)
  c.yAxis.tickValues([0, 100000, 200000]).tickFormat(d => d ? d/1000 + 'k' : 0)
  d3.drawAxis(c)
  util.ggPlot(c)

  var X = d => c.x(d.data.year)
  var area = d3.area().x(X).y0(d => c.y(d[0])).y1(d => c.y(d[1]))
  c.svg.appendMany('path.band', stack).at({d: area, fill: s => COL[s.key], stroke: '#fff', strokeWidth: .75})

  var mid = (s, i) => c.y((s[i][0] + s[i][1])/2)
  var first = byYear[0], last = byYear[byYear.length - 1]

  // start labels inside the bands: 2000 school counts
  stack.forEach(s => {
    var t = c.svg.append('text').at({x: 5, y: mid(s, 0), dy: '.33em'}).st({fontSize: 11, fill: TXT[s.key]})
      .text(util.f(first[s.key].schools) + ' schools in 2000')
    if (s.key == 'Jewish') t.st({fontWeight: 600})
  })

  // end labels outside the right edge: name + 2025 school count; nudge apart so thin bands don't collide
  var lineH = 13, nLines = 2
  var labels = stack.map(s => ({key: s.key, y: mid(s, s.length - 1), h: nLines*lineH + 3}))
  labels.sort((a, b) => b.y - a.y)                     // bottom first
  for (var iter = 0; iter < 20; iter++){
    for (var i = 1; i < labels.length; i++){
      var lo = labels[i - 1], hi = labels[i]
      var gap = (lo.y - lo.h/2) - (hi.y + hi.h/2)
      if (gap < 0){ lo.y -= gap/2; hi.y += gap/2 }
    }
  }
  var xe = c.width + 6
  labels.forEach(l => {
    var s = stack.find(d => d.key == l.key), yb = mid(s, s.length - 1)
    if (Math.abs(l.y - yb) > 3) util.leader(c.svg, c.width + 1, yb, xe - 2, l.y).st({stroke: '#aaa'})
    var n = last[l.key].schools + ' schools'
    var t = c.svg.append('text.end-label').at({x: xe, y: l.y - (nLines - 1)*lineH/2, dy: '.33em'}).st({fill: LBL[l.key]})
    if (l.key == 'Jewish') t.st({fontWeight: 600})
    t.append('tspan').text((mob && l.key == 'Other religious' ? 'Other relig.' : l.key) + ',')
    t.append('tspan').at({x: xe, dy: lineH}).text(n)
  })

  // callout: Jewish share crosses half
  var jy = c.y(last.Jewish.k12)
  util.note(c.svg, c.width - 6, jy + 30, (last.Jewish.k12/last.total*100).toFixed(1) + '% of private students in 2025',
    {anchor: 'end'}).st({fill: '#fff', stroke: util.NAVY, strokeWidth: 3})

  // hover: nearest year
  var hl = c.svg.append('path').at({stroke: '#222', strokeWidth: 1, pointerEvents: 'none', opacity: 0})
  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var yr = Math.round(c.x.invert(d3.mouse(this)[0])), d = byYear.find(r => r.year == yr)
      if (!d) return
      hl.at({d: `M${c.x(d.year)},0V${c.height}`, opacity: 1})
      util.tt(`<div class='tt-h'>Fall ${d.year} (${util.sy(d.year)})</div>` +
        AFFS.slice().reverse().map(a => util.ttRow(a, util.f(d[a].k12) + ' · ' + (d[a].k12/d.total*100).toFixed(0) + '% · ' + d[a].schools + ' sch.', COL[a])).join('') +
        util.ttRow('All private K-12', util.f(d.total)))
    })
    .on('mouseout', () => { hl.at({opacity: 0}); util.ttHide() })
}
