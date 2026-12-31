// how long careers last once a player has reached the championship, and how the chance of an ending rises with age
window.drawCareers = function(D){
  var el = d3.select('.c-careers').html('')
  function cell(t){ var s = el.append('div'); s.append('div.t').text(t); return s.append('div.chart') }
  var M = {l: 30, r: 6, t: 4, b: 34}, H = 230

  // share still on a team, with its 95% interval
  ;(() => {
    var c = cell('Still on a team, first championship 2013–16'), w = c.node().clientWidth - M.l - M.r, G = ['cs', 'dota', 'lol']
    var x = d3.scaleLinear().domain([0, 10]).range([0, w]), y = d3.scaleLinear().domain([0, 1]).range([H, 0])
    var svg = frame(c, w, H, M, x, [0, 2, 4, 6, 8, 10], d => d, y, [0, .25, .5, .75, 1], pct)
    svg.append('text').at({x: w, y: H + 29, textAnchor: 'end'}).text('years since the first championship')
    G.forEach(g => svg.append('path').at({d: d3.area().x(d => x(d[0])).y0(d => y(d[2])).y1(d => y(d[3]))(D.last[g].curve), fill: COLOR[g], fillOpacity: .13}))
    G.forEach(g => svg.append('path').at({d: d3.line().x(d => x(d[0])).y(d => y(d[1]))(D.last[g].curve), fill: 'none', stroke: COLOR[g], strokeWidth: 2}))
    svg.append('text.ink').at({x: 8, y: H - 58}).text('half gone after')
    G.slice().sort((a, b) => D.last[a].median[0] - D.last[b].median[0]).forEach((g, i) => {
      var t = D.last[g].median[0]
      svg.append('circle').at({cx: x(t), cy: y(.5), r: 4, fill: COLOR[g], stroke: '#fff', strokeWidth: 1.5})
      svg.append('circle').at({cx: 12, cy: H - 46 + i*16, r: 4, fill: COLOR[g]})
      svg.append('text.ink').at({x: 21, y: H - 42 + i*16}).text(t.toFixed(1) + (i ? '' : ' years'))
    })
    var rule = svg.append('path.rule').st({display: 'none'}), quarters = d3.range(0, 10.01, .25).map(t => ({t: t}))
    hover(c.node(), px => quarters[Math.round(x.invert(px - M.l)*4)], k => {
      rule.st({display: null}).at({d: `M${Math.round(x(k.t))},0V${H}`})
      tip(c.node(), M.l + x(k.t), M.t + H/2, `<b>after ${k.t} year${k.t == 1 ? '' : 's'}</b><table>` + G.map(g => { var d = D.last[g].curve.find(d => d[0] == k.t); return d ? `<tr><td>${chip(g)}</td><td>${pct(d[1])}</td><td><em>${range(d[2], d[3])}</em></td><td><em>${D.last[g].n} players</em></td></tr>` : '' }).join('') + '</table>')
    }, () => rule.st({display: 'none'}))
  })()

  ages('Career over within a year, 2013–18', D.ends['2013-2018'], .6, d => `<td><em>${d[4]} ended in ${d[3]} player-years</em></td>`)
  ages('Career over within a year, 2019–25', D.ends['2019-2025'], .6, d => `<td><em>${d[4]} ended in ${d[3]} player-years</em></td>`)
  ages('At the next year’s championship, 2019–25', D.back, .8, d => `<td><em>${d[3]} players</em></td>`)

  // share by age, one point a game with its 95% interval
  function ages(t, V, top, n){
    var c = cell(t), w = c.node().clientWidth - M.l - M.r, G = GAMES.filter(g => V[g]), B = d3.set(d3.merge(G.map(g => Object.keys(V[g])))).values().sort()
    var x = d3.scaleBand().domain(B).range([0, w]), y = d3.scaleLinear().domain([0, top]).range([H, 0]), mid = b => x(b) + x.bandwidth()/2
    var name = b => { b = b.split('-').map(Number); return b[0] == 15 ? '<20' : b[1] == 45 ? b[0] + '+' : b[0] + '–' + (b[1] - 1)%100 }
    var svg = frame(c, w, H, M, mid, B, name, y, d3.range(0, top + .01, .2), pct), at = (g, b) => mid(b) + (G.indexOf(g) - (G.length - 1)/2)*Math.min(8, w/B.length/5)
    svg.append('text').at({x: w, y: H + 29, textAnchor: 'end'}).text('age')
    var band = svg.append('rect').at({y: 0, width: x.bandwidth(), height: H, fill: 'none', stroke: '#222'}).st({display: 'none'})
    G.forEach(g => {
      var v = B.filter(b => V[g][b]).map(b => ({x: at(g, b), v: V[g][b]})), s = svg.append('g')
      s.append('path').at({d: 'M' + v.map(d => d.x + ',' + y(d.v[0])).join('L'), fill: 'none', stroke: COLOR[g], strokeWidth: 1.2, strokeOpacity: .5})
      s.appendMany('path', v).at({d: d => `M${d.x},${y(d.v[1])}V${y(Math.min(d.v[2], top))}`, stroke: COLOR[g], strokeWidth: 1.5})
      s.appendMany('circle', v).at({cx: d => d.x, cy: d => y(d.v[0]), r: 3.5, fill: COLOR[g], stroke: '#fff', strokeWidth: 1})
    })
    var O = B.map(b => ({b: b}))
    hover(c.node(), px => O[Math.floor((px - M.l)/x.bandwidth())], o => {
      band.st({display: null}).at({x: x(o.b)})
      tip(c.node(), M.l + x(o.b) + x.bandwidth()/2, M.t + H/2, `<b>${name(o.b) == '<20' ? 'under 20' : 'aged ' + name(o.b)}</b><table>` + G.map(g => { var d = V[g][o.b]; return `<tr><td>${chip(g)}</td>` + (d ? `<td>${pct(d[0])}</td><td><em>${range(d[1], d[2])}</em></td>${n(d)}` : `<td colspan=3><em>too few</em></td>`) + '</tr>' }).join('') + '</table>')
    }, () => band.st({display: 'none'}))
  }
}
