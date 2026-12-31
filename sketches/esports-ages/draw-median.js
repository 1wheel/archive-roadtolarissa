// the same medians twice: by calendar year, and by the age of each scene
window.drawMedian = function(D){
  var el = d3.select('.c-median').html(''), all = g => D.median[g].map(m => ({g: g, y: m[0], n: m[0] - D.median[g][0][0] + 1, m: m[1], known: m[2], of: m[3]}))
  ;[
    {t: 'by year', k: 'y', x: [2000.4, 2026.6], ticks: [2001, 2006, 2011, 2016, 2021, 2026], f: d => d},
    {t: 'by year since the game’s first world championship', k: 'n', x: [.4, 26.6], ticks: [1, 5, 10, 15, 20, 25], f: d => d},
  ].forEach(o => {
    var sel = el.append('div'), W = sel.node().clientWidth, m = {l: 22, r: 62, t: 4, b: 20}, w = W - m.l - m.r, h = W < 420 ? 210 : 250
    sel.append('div.t').text(o.t)
    var c = sel.append('div.chart'), x = d3.scaleLinear().domain(o.x).range([0, w]), y = d3.scaleLinear().domain([17.5, 27]).range([h, 0])
    var svg = frame(c, w, h, m, x, o.ticks, o.f, y, [18, 20, 22, 24, 26], d => d)
    var rule = svg.append('path.rule').st({display: 'none'}), marks = []
    GAMES.forEach(g => {
      var v = all(g), e = v[v.length - 1]
      svg.append('path').at({d: 'M' + v.map(d => x(d[o.k]) + ',' + y(d.m)).join('L'), fill: 'none', stroke: COLOR[g], strokeWidth: 2, strokeLinejoin: 'round'})
      svg.appendMany('circle', v).at({cx: d => x(d[o.k]), cy: d => y(d.m), r: 3, fill: d => d.known/d.of < .75 ? '#EAECED' : COLOR[g], stroke: COLOR[g], strokeWidth: 1.5})
      // Valorant's name goes over its first year where its last one is in the middle of the chart, clear of the points it reaches
      if (o.k == 'n' && g == 'val'){
        var ty = d3.min(marks.concat(v), d => x(d.n) < x(1) + 50 ? y(d.m) : h) - 14
        svg.append('path').at({d: `M${x(1)},${ty + 3}V${y(v[0].m) - 5}`, stroke: COLOR[g]})
        svg.append('text.ink').at({x: x(1) - 3, y: ty}).text(SHORT[g])
      }
      else svg.append('text.ink').at({x: x(e[o.k]) + 8, y: y(e.m) + 4}).text(SHORT[g])
      marks = marks.concat(v)
    })
    var by = d3.nest().key(d => d[o.k]).map(marks)
    hover(c.node(), px => { px = Math.round(x.invert(px - m.l)); return by.get(px) }, v => {
      var k = v[0][o.k]
      rule.st({display: null}).at({d: `M${Math.round(x(k))},0V${h}`})
      tip(c.node(), m.l + x(k), m.t + h/2, `<b>${o.k == 'y' ? k : 'year ' + k}</b><table>` + v.slice().sort((a, b) => b.m - a.m).map(d => `<tr><td>${chip(d.g)}${o.k == 'n' ? ' ' + d.y : ''}</td><td>${d.m.toFixed(1)}</td><td><em>${d.known == d.of ? '' : d.known + ' of ' + d.of + ' ages known'}</em></td></tr>`).join('') + '</table>')
    }, () => rule.st({display: 'none'}))
  })
}
