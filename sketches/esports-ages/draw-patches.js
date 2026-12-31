// how often each game was rebalanced against how soon its careers ended
window.drawPatches = function(D){
  var el = d3.select('.c-patches').html(''), mode = +d3.select('.toggle .on').node().dataset.m
  var one = el.append('div.wide'), many = GAMES.map(g => ({g: g, sel: el.append('div')}))

  // one point per game and period
  one.append('div.t').text('Career endings at the same age, CS 2013–18 = 1')
  var c = one.append('div.chart'), M = {l: 30, r: 8, t: 18, b: 34}, H = 326, w = c.node().clientWidth - M.l - M.r
  var X = [d3.scaleLinear().domain([0, 27]).range([0, w]), d3.scaleLinear().domain([-.35, 6.5]).range([0, w])], y = d3.scaleLog().domain([.65, 5.4]).range([H, 0]), yt = [1, 2, 3, 4, 5]
  var svg = c.append('svg').at({width: w + M.l + M.r, height: H + M.t + M.b}).append('g').translate([M.l, M.t])
  svg.append('rect').at({width: w, height: H, fill: '#EAECED'})
  svg.appendMany('path.grid', yt).at({d: d => `M0,${y(d)}H${w}`})
  svg.append('g').appendMany('text', yt).at({x: -5, y: d => y(d) + 4, textAnchor: 'end'}).text(d => d + '×')
  var ax = svg.append('g'), xl = svg.append('text').at({x: w, y: H + 29, textAnchor: 'end'})
  ;['2013–18', '2019–25'].forEach((t, i) => {
    svg.append('circle').at({cx: 14, cy: 16 + i*17, r: 4, fill: i ? '#222' : '#EAECED', stroke: '#222', strokeWidth: 1.5})
    svg.append('text.ink').at({x: 24, y: 20 + i*17}).text(t)
  })
  var P = D.cells.map(d => ({g: d[0], a: d[1], b: d[2], d: [d[3], d[4]], h: d.slice(5)})), first = GAMES.map(g => P.find(d => d.g == g))
  var pairs = GAMES.map(g => P.filter(d => d.g == g)).filter(v => v.length > 1), px = d => X[mode](d.d[mode])
  // where each game's name sits beside its first point, for either measure
  var AT = {lol: [[-10, 4], [-10, 4]], cs: [[10, 4], [10, 4]], dota: [[-10, 4], [10, -5]], val: [[10, 4], [-10, 4]]}
  var link = svg.appendMany('path', pairs).at({fill: 'none', stroke: v => COLOR[v[0].g], strokeWidth: 1.2, strokeDasharray: '3 3'})
  var bar = svg.appendMany('path', P).at({stroke: d => COLOR[d.g], strokeWidth: 1.5})
  var dot = svg.appendMany('circle', P).at({r: 5, stroke: d => COLOR[d.g], strokeWidth: 1.5, fill: d => d.a > 2013 ? COLOR[d.g] : '#EAECED'})
  var lab = svg.appendMany('text.ink', first).text(d => SHORT[d.g]).st({fontWeight: 600})
  var ring = svg.append('circle').at({r: 9, fill: 'none', stroke: '#000', strokeWidth: 1.5}).st({display: 'none'})
  hover(c.node(), (a, b, reach) => {
    var z = d => Math.hypot(px(d) + M.l - a, y(d.h[0]) + M.t - b), d = P.slice().sort((a, b) => z(a) - z(b))[0]
    return z(d) < reach + 10 ? d : null
  }, d => {
    ring.st({display: null}).at({cx: px(d), cy: y(d.h[0])})
    tip(c.node(), M.l + px(d), M.t + y(d.h[0]), `<b>${NAME[d.g]}, ${d.a}–${d.b%100}</b><br>${d.d[0].toFixed(1)} ${d.g == 'cs' ? 'updates a year to guns or maps' : 'balance patches a year<br>' + d.d[1].toFixed(1) + ' touching the average character'}<br>` +
      (d.h[1] < d.h[2] ? `careers ended ${d.h[0].toFixed(2)} times as often <em>${d.h[1].toFixed(2)}–${d.h[2].toFixed(2)}</em>` : '<em>the others are measured against this one</em>'))
  }, () => ring.st({display: 'none'}))

  // year by year: patches above, endings below
  var m = {l: 30, r: 4, t: 18, b: 34}, HT = 100, GAP = 36, HB = H - HT - GAP
  many.forEach(o => {
    o.sel.append('div.t').text(NAME[o.g])
    var c = o.sel.append('div.chart'), w = c.node().clientWidth - m.l - m.r, dose = D.dose[o.g], end = D.at23[o.g]
    var x = d3.scaleLinear().domain([2012.4, 2026.6]).range([0, w]), bw = Math.max(2, x(1) - x(0) - 2), xt = [2013, 2018, 2023]
    var svg = c.append('svg').at({width: w + m.l + m.r, height: H + m.t + m.b}).append('g').translate([m.l, m.t])
    var top = svg.append('g'), low = svg.append('g').translate([0, HT + GAP]), y = d3.scaleLinear().domain([0, .4]).range([HB, 0]), yt = d3.range(0, .41, .1)
    top.append('rect').at({width: w, height: HT, fill: '#EAECED'})
    o.w = w; o.y = [d3.scaleLinear().domain([0, 30]).range([HT, 0]), d3.scaleLinear().domain([0, 7.5]).range([HT, 0])]
    o.grid = top.append('g')
    o.bars = top.appendMany('rect', dose).at({x: d => x(d[0]) - bw/2, width: bw, fill: COLOR[o.g]})
    o.none = top.append('text').at({x: w/2, y: HT/2 + 4, textAnchor: 'middle'}).text('no characters')
    o.what = top.append('text').at({y: -6})
    low.append('rect').at({width: w, height: HB, fill: '#EAECED'})
    low.append('g').appendMany('path.grid', yt).at({d: d => `M0,${y(d)}H${w}`})
    low.append('g').appendMany('text', yt).at({x: -5, y: d => y(d) + 4, textAnchor: 'end'}).text(pct)
    low.append('g').appendMany('text', xt).at({x: x, y: HB + 14, textAnchor: 'middle'}).text(d => d)
    low.append('text').at({y: -6}).text('careers ending at 23')
    low.appendMany('path', end).at({d: d => `M${x(d[0])},${y(d[2])}V${y(Math.min(d[3], .4))}`, stroke: COLOR[o.g], strokeWidth: 1.5, strokeOpacity: .55})
    low.append('path').at({d: 'M' + end.map(d => x(d[0]) + ',' + y(d[1])).join('L'), fill: 'none', stroke: COLOR[o.g], strokeWidth: 2})
    low.appendMany('circle', end).at({cx: d => x(d[0]), cy: d => y(d[1]), r: 3, fill: COLOR[o.g]})
    var rule = svg.append('path.rule').st({display: 'none'}), Y = dose.map(p => ({t: p[0], p: p, e: end.find(e => e[0] == p[0])}))
    hover(c.node(), a => { var t = Math.round(x.invert(a - m.l)); return Y.find(d => d.t == t) }, d => {
      rule.st({display: null}).at({d: `M${Math.round(x(d.t))},0V${HT}m0,${GAP}V${H}`})
      tip(c.node(), m.l + x(d.t), m.t + HT + GAP/2, `<b>${NAME[o.g]}, ${d.t}</b><br>${d.p[1]} ${o.g == 'cs' ? 'updates to guns or maps' : `balance patches<br>${d.p[2].toFixed(1)} touching the average character`}<br>` + (d.e ? `careers ending at 23: ${pct(d.e[1])} <em>${range(d.e[2], d.e[3])}</em>` : '<em>too soon to say who has stopped</em>'))
    }, () => rule.st({display: 'none'}))
  })

  function set(T){
    var xt = mode ? d3.range(0, 7) : d3.range(0, 30, 5), yt = mode ? [0, 2, 4, 6] : [0, 10, 20, 30]
    ax.html('')
    ax.appendMany('path.grid', xt).at({d: d => `M${X[mode](d)},0V${H}`})
    ax.append('g').appendMany('text', xt).at({x: X[mode], y: H + 14, textAnchor: 'middle'}).text(d => d)
    xl.text(mode ? 'patches a year touching the average character' : 'balance patches a year')
    T(link).attr('d', v => 'M' + v.map(d => px(d) + ',' + y(d.h[0])).join('L'))
    T(bar).attr('d', d => `M${px(d)},${y(d.h[1] || 1)}V${y(d.h[2] || 1)}`)
    T(dot).attr('cx', px).attr('cy', d => y(d.h[0]))
    lab.at({textAnchor: d => AT[d.g][mode][0] < 0 ? 'end' : 'start'})
    T(lab).attr('x', d => px(d) + AT[d.g][mode][0]).attr('y', d => y(d.h[0]) + AT[d.g][mode][1])
    many.forEach(o => {
      o.grid.html('')
      o.grid.appendMany('path.grid', yt).at({d: d => `M0,${o.y[mode](d)}H${o.w}`})
      o.grid.append('g').appendMany('text', yt).at({x: -5, y: d => o.y[mode](d) + 4, textAnchor: 'end'}).text(d => d)
      o.what.text(mode ? 'patches per character' : 'balance patches')
      T(o.bars).attr('y', d => o.y[mode](d[1 + mode] || 0)).attr('height', d => HT - o.y[mode](d[1 + mode] || 0))
      o.none.st({display: mode && o.g == 'cs' ? null : 'none'})
    })
  }
  set(s => s)
  d3.selectAll('.toggle button').on('click', function(){
    mode = +this.dataset.m
    if (state.clear) state.clear()
    d3.selectAll('.toggle button').classed('on', (d, i) => i == mode)
    set(s => s.transition().duration(500))
  })
}
