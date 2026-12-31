// one dot per player per championship, at his exact age; the columns of every game are equally wide where they share a row
var WHERE = {lol: 'World Championship', cs: 'CPL, ESWC, WCG, IEM to 2012, then the last Major', dota: 'The International', val: 'Champions'}
var KNOWN = {lol: ['Faker'], cs: ['karrigan', 'f0rest'], dota: ['Puppey'], val: ['Boaster']}   // careers drawn when nothing is picked

window.drawAges = function(D){
  var el = d3.select('.c-ages').html(''), node = el.node(), W = node.clientWidth, dpr = window.devicePixelRatio || 1
  var wide = W >= 900, mid = W >= 560
  var rows = wide ? [['lol', 'cs', 'dota', 'val']] : mid ? [['cs', 'val'], ['lol', 'dota']] : [['lol'], ['cs'], ['dota'], ['val']]
  var A0 = 13.6, A1 = 37.6, H = wide ? 540 : mid ? 430 : 360, L = 22, GAP = 16, TOP = 38, LOW = 48, h = TOP + H + LOW
  var y = a => TOP + H - (a - A0)/(A1 - A0)*H, panels = [], dots = []

  rows.forEach((gs, i) => {
    var n = d3.sum(gs, g => span(g)), phone = !mid && gs[0] != 'cs'
    var col = (W - L - GAP*(gs.length - 1))/(phone ? 16 : n), x0 = L
    gs.forEach(g => { var y0 = D.events[g][0][0]; panels.push({g: g, first: g == gs[0], col: col, x0: snap(x0), w: snap(x0 + col*span(g)) - snap(x0), top: i*h, x: t => panels.find(p => p.g == g).x0 + (t - y0 + .5)*col, y0: y0}); x0 += col*span(g) + GAP })
  })
  function span(g){ var e = D.events[g]; return e[e.length - 1][0] - e[0][0] + 1 }
  function snap(v){ return Math.round(v*dpr)/dpr }

  var T = rows.length*h
  el.st({height: T})
  var cv = el.append('canvas').at({width: W*dpr, height: T*dpr}).st({width: W, height: T}).node(), ctx = cv.getContext('2d')
  ctx.scale(dpr, dpr)
  var svg = el.append('svg').at({width: W, height: T})

  panels.forEach(p => {
    var s = svg.append('g').translate([0, p.top]), ev = D.events[p.g]
    ctx.fillStyle = '#EAECED'; ctx.fillRect(p.x0, p.top + TOP, p.w, H)
    ctx.fillStyle = '#fff'
    d3.range(15, 40, 5).forEach(a => ctx.fillRect(p.x0, p.top + Math.round(y(a)), p.w, 1))
    s.append('text.name').at({x: p.x0, y: 13}).text(NAME[p.g])
    s.append('text').at({x: p.x0, y: 29}).text(WHERE[p.g])
    if (p.first) s.append('g').appendMany('text', d3.range(15, 40, 5)).at({x: L - 5, y: a => y(a) + 4, textAnchor: 'end'}).text(a => a)
    // the first and last years stay inside their panel, clear of the next one's
    var edge = t => p.x(t) - 13 < p.x0 ? 'start' : p.x(t) + 13 > p.x0 + p.w ? 'end' : 'middle'
    s.append('g').appendMany('text', d3.range(2001, 2027, 5).filter(t => t >= p.y0)).at({x: t => ({start: p.x0, middle: p.x(t), end: p.x0 + p.w})[edge(t)], y: TOP + H + 14, textAnchor: edge}).text(t => t)

    // people whose age is not known, as grey bars hanging under the years
    var unk = ev.filter(e => e[3] > 2)
    ctx.fillStyle = '#b4babf'
    ev.forEach(e => { var a = snap(p.x(e[0]) - p.col/2 + .5); ctx.fillRect(a, p.top + TOP + H + 21, snap(p.x(e[0]) + p.col/2 - .5) - a, e[3]/80*26) })
    if (unk.length) s.append('text').at({x: p.x(unk[unk.length - 1][0]) + p.col/2 + 5, y: TOP + H + 33}).text('age unknown')

    // the dots of a year spread sideways to keep clear of each other
    p.dots = []
    D.players[p.g].forEach(v => { for (var i = 1; i < v.length; i += 3) p.dots.push({g: p.g, v: v, i: i, t: v[i], a: v[i + 1], y: p.top + y(v[i + 1])}) })
    p.dots.sort((a, b) => a.a - b.a)
    p.years = d3.nest().key(d => d.t).entries(p.dots).map(d => d.values)
  })
  // as large as they can be with few of them overlapping by much
  var r = panels.reduce((r, p) => Math.min(r, p.r = size(p)), 9)
  panels.forEach(p => { if (mid) p.r = r; p.years.forEach(v => swarm(p, v, p.r)); dots = dots.concat(p.dots) })
  function size(p){ for (var r = p.col/5; r > 1; r -= .1) if (d3.sum(p.years, v => swarm(p, v, r)) <= p.dots.length*.03) break; return r }
  function swarm(p, v, r){
    var d = 2*r + .2, room = (p.col - 1)/2 - r, hit = 0
    v.forEach((a, i) => {
      var near = [], best, far = -1
      for (var j = i - 1; j >= 0 && a.y > v[j].y - d && Math.abs(a.y - v[j].y) < d; j--) near.push(v[j])
      for (var k = 0; k*r/4 <= room; k++) for (var sg = k ? -1 : 1; sg < 2; sg += 2){
        var o = sg*k*r/4*(i % 2 ? -1 : 1), gap = d3.min(near, b => Math.hypot(b.o - o, b.y - a.y)/d) || 9
        if (gap > far) far = gap, best = o
        if (gap >= 1) k = 1e9, sg = 9
      }
      a.o = best || 0; a.x = p.x(a.t) + a.o; hit += far < .6
    })
    return hit
  }

  panels.forEach(p => {
    ctx.fillStyle = COLOR[p.g]; ctx.globalAlpha = .62
    p.dots.forEach(d => { ctx.beginPath(); ctx.arc(d.x, d.y, p.r, 0, 7); ctx.fill() })
    ctx.globalAlpha = 1
    D.median[p.g].forEach(m => {
      var a = snap(p.x(m[0]) - p.col/2 + 1), w = snap(p.x(m[0]) + p.col/2 - 1) - a, yy = Math.round(p.top + y(m[1])) - 1
      ctx.fillStyle = '#fff'; ctx.fillRect(a, yy - 1, w, 4)
      ctx.fillStyle = '#000'; ctx.fillRect(a, yy, w, 2)
    })
  })

  // a career: his dots joined up, his name at the last one
  var over = svg.append('g')
  function career(v, g, named){
    var p = panels.find(p => p.g == g), q = p.dots.filter(d => d.v == v), e = q[q.length - 1], s = over.append('g')
    var line = 'M' + q.map(d => d.x + ',' + d.y).join('L')
    s.append('path').at({d: line, fill: 'none', stroke: '#fff', strokeWidth: 3, strokeLinejoin: 'round'})
    s.append('path').at({d: line, fill: 'none', stroke: '#000', strokeWidth: 1.1, strokeLinejoin: 'round'})
    s.appendMany('circle', q).at({cx: d => d.x, cy: d => d.y, r: p.r + .6, fill: COLOR[g], stroke: '#000', strokeWidth: 1.2})
    if (named) s.append('text.halo').at({x: Math.min(e.x + 6, p.x0 + p.w), y: e.y - 8, textAnchor: 'end'}).text(v[0])
    return q
  }
  function rest(){ over.html(''); GAMES.forEach(g => KNOWN[g].forEach(n => career(D.players[g].find(v => v[0] == n), g, true))) }
  rest()

  function show(d){
    over.html('')
    var q = career(d.v, d.g), n = q.length, p = panels.find(p => p.g == d.g), at = D.events[d.g].find(e => e[0] == d.t)
    over.append('circle').at({cx: d.x, cy: d.y, r: p.r + 3, fill: COLOR[d.g], stroke: '#000', strokeWidth: 2})
    tip(node, d.x, d.y, `<b>${esc(d.v[0])}</b><br>${d.a.toFixed(1)} at ${at[1]}<br>${esc(D.teams[d.v[d.i + 2]])}<br><em>${n == 1 ? 'at one championship' : 'at ' + n + ' championships, ' + q[0].t + '–' + q[n - 1].t}</em>`)
  }
  var look = hover(node, (x, y, reach) => {
    var best, bd = reach
    dots.forEach(d => { var z = Math.hypot(d.x - x, d.y - y); if (z < bd) bd = z, best = d })
    return best
  }, show, rest)

  // search, by any name he played under; digits read as the letters they stand for, so device finds dev1ce
  var key = s => s.toLowerCase().replace(/[013457]/g, c => ({0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't'})[c]).replace(/[^\p{L}\p{N}]/gu, '')
  var all = d3.merge(GAMES.map(g => D.players[g].map((v, i) => { var n = [v[0]].concat(D.also[g][i] || []); return {g: g, v: v, n: n, k: n.map(key)} }))), box = d3.select('.find input'), found = d3.select('.found').html(''), hits = [], on = 0
  found.st({left: Math.min(0, document.documentElement.clientWidth - 276 - box.node().getBoundingClientRect().left)})   // the list is wider than the box: keep it inside the page
  function list(){
    var q = key(box.node().value)
    hits = q ? all.filter(d => d.k.some(k => k.includes(q))).sort((a, b) => b.k.includes(q) - a.k.includes(q) || b.k.some(k => k.startsWith(q)) - a.k.some(k => k.startsWith(q)) || b.v.length - a.v.length).slice(0, 8) : []
    on = 0
    found.html('').appendMany('div', hits).html(d => `<span>${esc(d.v[0] + (d.k[0].includes(q) ? '' : ' (' + d.n[d.k.findIndex(k => k.includes(q))] + ')'))}</span><span>${SHORT[d.g]} ${years(d.v)}</span>`).classed('on', (d, i) => i == on)
      .on('mousedown', () => d3.event.preventDefault()).on('click', pick)
  }
  function pick(d){
    var p = panels.find(p => p.g == d.g), t = d.v[d.v.length - 3]
    box.node().value = d.v[0]; found.html(''); hits = []; box.node().blur()
    look(p.dots.find(e => e.v == d.v && e.t == t))
    var top = node.getBoundingClientRect().top + p.top
    if (top < 0 || top + h > innerHeight) window.scrollBy({top: top - Math.max(8, (innerHeight - h)/2), behavior: 'smooth'})
  }
  box.on('input', list).on('focus', () => box.node().select()).on('blur', () => { found.html('') })
    .on('keydown', () => {
      var k = d3.event.key
      if (k == 'ArrowDown' || k == 'ArrowUp'){ d3.event.preventDefault(); on = (on + (k == 'ArrowDown' ? 1 : -1) + hits.length)%(hits.length || 1); found.selectAll('div').classed('on', (d, i) => i == on) }
      if (k == 'Enter' && hits[on]) pick(hits[on])
      if (k == 'Escape') box.node().blur()
    })
  function years(v){ var a = v[1], b = v[v.length - 3]; return a == b ? a : a + '–' + b }
}
