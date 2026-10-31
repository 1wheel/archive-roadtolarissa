// More charts: tile grid of the 32 community school districts, fill = avg district-school 5->6 change (pct)
// Hand-placed [col, row] per district, roughly by geography (Bronx top, Manhattan left, Queens right, Brooklyn bottom)
window.drawDistrictMap = function(data){
  if (!data.a1 || !data.a1.districts) return
  var mob = util.isMobile()
  var rows = data.a1.districts

  var POS = {
    10: [3, 0], 11: [4, 0],
    6: [2, 1], 9: [3, 1], 12: [4, 1], 8: [5, 1],
    5: [2, 2], 7: [3, 2],
    3: [1, 3], 4: [2, 3], 30: [4, 3], 24: [5, 3], 25: [6, 3], 26: [7, 3],
    2: [2, 4], 14: [3, 4], 32: [4, 4], 28: [5, 4], 29: [6, 4],
    1: [2, 5], 13: [3, 5], 16: [4, 5], 23: [5, 5], 19: [6, 5], 27: [7, 5],
    15: [3, 6], 17: [4, 6], 18: [5, 6],
    20: [3, 7], 22: [4, 7],
    31: [1, 8], 21: [3, 8],
  }

  var w = d3.select('.c-district-map .chart').node().getBoundingClientRect().width
  var step = Math.min(mob ? 42 : 50, Math.floor((w - 8) / 7)), gap = mob ? 2 : 3, s = step - gap
  var gridW = 7 * step
  var left = Math.max(4, Math.floor((w - gridW) / 2))
  var c = util.chart('.c-district-map .chart', 9 * step, {left, right: Math.max(4, w - left - gridW), top: 18, bottom: 16})
  var X = gd => (POS[gd][0] - 1) * step, Y = gd => POS[gd][1] * step

  // diverging fill centered at 0: grey-blue loss, warm gain; saturates at +/-30%
  var color = d3.scaleLinear().domain([-30, 0, 30]).range(['#47607f', '#f1efec', '#c8622b']).interpolate(d3.interpolateLab).clamp(true)
  var ink = v => Math.abs(v) > 17 ? '#fff' : '#333'

  var tile = c.svg.appendMany('g.tile', rows).translate(d => [X(d.gd), Y(d.gd)])
  tile.append('rect').at({width: s, height: s, fill: d => color(d.doe56pct), shapeRendering: 'crispEdges'})
  tile.append('text').at({x: 3, y: mob ? 10 : 11})
    .st({fill: d => ink(d.doe56pct), fontSize: 10, opacity: .85}).text(d => d.gd)
  tile.append('text').at({x: s/2, y: s * .64, textAnchor: 'middle'})
    .st({fill: d => ink(d.doe56pct), fontSize: mob ? 10.5 : 12, fontWeight: 600}).text(d => util.pct(d.doe56pct, 0) || '0%')

  tile.append('rect').at({width: s, height: s, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => {
      tile.select('rect').at({stroke: e => e == d ? '#000' : 'none', strokeWidth: 1.5})
      util.tt(`<div class='tt-h'>District ${d.gd}, ${d.boro}</div>` +
        util.ttRow('District 5th graders', util.f(d.doe5)) +
        util.ttRow('District schools, 5th to 6th', util.fs(d.doe56) + ' (' + util.pct(d.doe56pct) + ')', color(d.doe56pct)) +
        util.ttRow('Charter schools', util.fs(d.charter56)) +
        util.ttRow('Private schools', util.fs(d.private56)) +
        util.ttRow('<b>Net, all schools</b>', '<b>' + util.fs(d.net56) + ' (' + util.pct(d.net56pct) + ')</b>') +
        util.ttRow('Charter share of K-8, 2024', d.charter_share_k8_2024.toFixed(0) + '%') +
        `<div class='tt-note'>Average yearly change, counted by school location</div>`)
    })
    .on('mouseout', () => { tile.select('rect').at({stroke: 'none'}); util.ttHide() })

  // borough labels in empty cells
  var lab = (t, x, y, anchor) => c.svg.append('text').at({x, y, textAnchor: anchor || 'start'}).st({fill: '#999', fontSize: 11}).text(t)
  lab('Bronx', 3 * step - gap/2, -6, 'middle')
  lab('Manhattan', 1 * step - 5, step + s/2 + 4, 'end')
  lab('Queens', 6 * step - gap/2, 2 * step + s - 4, 'middle')
  lab('Brooklyn', 2 * step - 6, 7 * step + s/2 + 4, 'end')
  lab('Staten Island', s/2, 9 * step + 6, 'start').at({textAnchor: 'start', x: 0})

  // callouts on the claim's districts (values read from the data)
  var by = {}; rows.forEach(d => by[d.gd] = d)
  var callout = (gd, side, lines) => {
    var d = by[gd]; if (!d) return
    var y = Y(gd) + s/2
    if (side == 'right'){
      var x0 = X(gd) + s, x1 = x0 + 10
      util.leader(c.svg, x0 + 1, y, x1, y)
      util.note(c.svg, x1 + 3, y - 6, lines)
    } else {
      var x0 = X(gd), x1 = x0 - 10
      util.leader(c.svg, x0 - 1, y, x1, y)
      util.note(c.svg, x1 - 3, y - 6, lines, {anchor: 'end'})
    }
  }
  var cnt = d => (d.doe56 > 0 ? '+' : '−') + util.f(Math.abs(d.doe56)) + ' a year'
  if (by[21]) callout(21, 'right', ['District 21 ' + util.pct(by[21].doe56pct, 0), cnt(by[21])])
  if (by[22]) callout(22, 'right', ['District 22 ' + util.pct(by[22].doe56pct, 0), cnt(by[22])])
  if (by[15]) callout(15, 'left', [(mob ? 'D15 ' : 'District 15 ') + util.pct(by[15].doe56pct, 0), cnt(by[15])])
}
