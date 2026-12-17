// the top half: one stacked bar per year, drawn at the same width per calendar year and in the same age colours in every chart
var state = {age: 10, shift: false, locked: false}
var pct = d => d3.format('.1%')(d), charts = [], stacks = []
var Y0 = 1992, NY = 35, H = 120, mar = {l: 32, r: 16, t: 14, b: 20}
var STEP = [0, 1, 2, 5, 10, 20, 40, 60], NAME = ['0', '1', '2–4', '5–9', '10–19', '20–39', '40–59', '60+']
var COL = ['#fdeaa8', '#fbcb6b', '#f5a04a', '#e2703f', '#bd4353', '#86306f', '#4c2a72', '#17123a']   // each step darker than the last
var WIDE = [1, 2, 3, 4, 5, 6], WNAME = ['0–1', '2–4', '5–9', '10–19', '20–39', '40+']   // sources with only six age groups
var TWO = ['#a9d5cc', '#2c7a70'], ONE = '#8b959c'
var dpr = Math.max(1, Math.round(window.devicePixelRatio || 1)), TOUCH = matchMedia('(pointer: coarse)').matches
var step = a => { var i = 7; while (STEP[i] > a) i--; return i }

Promise.all(['data.json?v=19', 'dist.json?v=19'].map(u => fetch(u).then(r => r.json()))).then(([d, dist]) => {
  var gr = dist.some(g => /goodreads/.test(g.id))
  d3.select('.status').text(`Everything here has been independently rechecked except the IMDb votes, Amazon reviews, Nielsen TV ratings, ${gr ? 'Goodreads and ' : ''}LibraryThing logs, Steam reviews, Wikipedia page views and figures for all of Spotify, which are provisional.`)
  var lines = () => { charts = []; d3.selectAll('.media, .libs, .hits, .longer').html(''); panels('.media', d.media, [1999, 2026]); panels('.libs', d.libs, [2005, 2026]); panels('.hits', d.hits, [1992, 2026]); panels('.longer', d.longer) }
  cards(dist); stacks.forEach(stack); lines(); credit(gr); rest()
  d3.selectAll('.age button').on('click', function(){
    state.age = +this.dataset.a; state.locked = false
    d3.selectAll('.age button').classed('on', function(){ return +this.dataset.a == state.age })
    d3.selectAll('.cut').text(state.age + '+'); charts.forEach(c => c.draw()); rest()
  })
  var w = innerWidth
  addEventListener('resize', () => { if (innerWidth == w) return; w = innerWidth; state.locked = false; stacks.forEach(stack); lines(); rest() })
})
addEventListener('keydown', e => { if (e.key == 'Shift') state.shift = true })
addEventListener('keyup', e => { if (e.key == 'Shift') state.shift = false })
addEventListener('blur', () => state.shift = false)
var frozen = () => state.shift || state.locked

function say(a, b){ d3.select('.which').text(a); d3.select('.note').text(b); cells() }
function rest(){ charts.forEach(c => c.mark(null)); stacks.forEach(g => g.mark(null)); say('Share by age in years', TOUCH ? 'tap a bar to lock, tap again to release' : 'hold shift to freeze') }

// the key, with the shares of the bar under the pointer below it; six-group sources fill the first and last pair of slots as one
var slots = d3.select('.key').appendMany('div', NAME).html((d, i) => `<b style='background:${COL[i]}'></b><i>${d}</i><span></span>`)
function cells(v, on){
  slots.select('span').text((d, i) => !v ? '' : v[i] == null ? '' : pct(v[i]))
  slots.select('i').text((d, i) => v && v.length == 8 && v.six ? (i == 0 ? '0–1' : i == 6 ? '40+' : i == 1 || i == 7 ? '' : d) : d)
  slots.classed('on', (d, i) => i === on)
}

function cards(dist){
  var grid
  dist.forEach(g => {
    if (g.sec != null){
      if (g.sec) d3.select('.stacks').append('h2').text(g.sec)
      if (g.head) d3.select('.stacks').append('h4').text(g.head)
      if (g.lede) d3.select('.stacks').append('p').attr('class', 'lede').text(g.lede)
      grid = d3.select('.stacks').append('div').attr('class', 'grid')
    }
    var el = grid.append('div').attr('class', 'panel' + (g.id == 'eighteenth' || g.long ? ' wide' : '') + (g.t.length > 55 ? ' two' : ''))
    el.append('h3').text(g.t); el.append('div').attr('class', 'sub').text(g.sub)
    if (g.kind == 'two') el.select('.sub').html(`<b style='background:${TWO[0]}'></b>edition out for under about 12 months <b style='background:${TWO[1]}'></b>older edition. Counts editions, not original years`)
    g.el = el.append('div').attr('class', 'bars').node()
    g.ys.forEach(q => {
      if (g.kind == 'two') q.s = [[1 - q.old, TWO[0]], [q.old, TWO[1]]]
      else if (g.kind == 'count') q.s = [[q.v/80, ONE]]
      else if (g.kind == 'line') q.s = []
      else if (g.bands) q.s = q.b.map((v, i) => [v/1e5, COL[WIDE[i]], WIDE[i]])
      else q.s = q.a.concat(q.t).map((v, a) => [v/1e5, COL[step(a)], step(a), a])   // one slice per single year of age; the last is everything older
      var c = 0; q.s = q.s.map(d => ({v: d[0], c0: c, c1: c += d[0], color: d[1], k: d[2], a: d[3]})).filter(d => d.v)
      if (!g.kind){ q.v8 = d3.range(8).map(i => g.bands && (i == 1 || i == 7) ? null : d3.sum(q.s, d => d.k == i || g.bands && i == 0 && d.k == 1 ? d.v : 0)); q.v8.six = g.bands }
    })
    stacks.push(g); touchable(g)
  })
}

// one chart: g.ys get their place, x and w across, or y and h for the sideways bars of the old libraries
function stack(g){
  var side = g.id == 'eighteenth', apart = g.id == 'shakespeare-co', node = g.el, W = node.clientWidth, m = side ? {l: Math.min(230, W*.42), r: 8, t: 14, b: 4} : mar
  var px = Math.floor((d3.min(stacks, s => s.el.clientWidth) - mar.l - mar.r)*dpr/NY)/dpr, y0 = g.id == 'muncie' ? 1891 : g.id == 'dutch-cinemas' ? 1913 : Y0
  if (g.long) y0 = g.ys[0].y
  // a series from before 1992 has as many years as it needs, on more than one row where the screen is too narrow
  var span = g.long ? g.ys[g.ys.length - 1].y1 - y0 + 1 : NY, per = g.long ? Math.min(span, Math.floor((W - m.l - m.r)/px)) : NY, RH = H + m.t + m.b, rows = side || apart ? 1 : Math.ceil(span/per)
  var w = side ? W - m.l - m.r : px*per, h = side ? g.ys.length*16 : H, T = (h + m.t + m.b)*rows
  g.ys.forEach((q, i) => { if (side) q.r = [0, i*16, w, 13]; else if (apart) q.r = [i*Math.floor(w/6), 0, Math.floor(w/6) - 6, h]; else q.r = [(q.y - y0) % per*px, Math.floor((q.y - y0)/per)*RH, (q.y1 - q.y + 1)*px, h] })
  node.innerHTML = ''; node.style.height = T + 'px'
  var cv = d3.select(node).append('canvas').attr('width', W*dpr).attr('height', T*dpr).style('width', W + 'px').style('height', T + 'px').node(), ctx = cv.getContext('2d'), R = v => Math.round(v*dpr)
  var svg = d3.select(node).append('svg').attr('width', W).attr('height', T).append('g').attr('transform', `translate(${m.l},${m.t})`)
  var fill = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(R(m.l + x), R(m.t + y), R(m.l + x + w) - R(m.l + x), R(m.t + y + h) - R(m.t + y)) }
  var text = (x, y, t, at) => svg.append('text').attr('x', x).attr('y', y).attr('text-anchor', at || 'middle').text(t)
  var first = g.ys[0], last = g.ys[g.ys.length - 1]
  if (!side) d3.range(rows).forEach(r => {
    var x0 = r ? 0 : first.r[0], x1 = r == rows - 1 ? last.r[0] + last.r[2] : w
    if (!apart && g.kind != 'count' && g.kind != 'line') fill(x0, r*RH, x1 - x0, h, '#EAECED')
    d3.range(1, 5).forEach(i => fill(x0, r*RH + h - i/4*h, x1 - x0, 1, g.kind == 'count' || g.kind == 'line' ? '#e2e4e5' : '#fff'))
  })
  g.ys.forEach(q => q.s.forEach(d => side ? fill(d.c0*w, q.r[1], d.c1*w - d.c0*w, 13, d.color) : fill(q.r[0], q.r[1] + h - d.c1*h, q.r[2], d.c1*h - d.c0*h, d.color)))
  if (side){
    ;[0, .25, .5, .75, 1].forEach(t => text(t*w, -4, t*100 + '%', t == 1 ? 'end' : t ? 'middle' : 'start'))
    g.ys.forEach(q => text(-6, q.r[1] + 10, q.l, 'end'))
  } else {
    (g.kind == 'count' ? [0, 20, 40, 60, 80] : g.kind == 'line' ? [0, 10, 20, 30, 40] : [0, 25, 50, 75, 100]).forEach((t, i) => d3.range(rows).forEach(r => text(-5, r*RH + h - i/4*h + 3.5, g.kind == 'count' ? t : t + '%', 'end')))
    if (apart) g.ys.forEach(q => text(q.r[0] + q.r[2]/2, h + 13, q.l))
    else d3.range(Math.ceil(y0/10)*10, y0 == 1891 ? 1903 : y0 + span, 10).forEach(y => text(((y - y0) % per + .5)*px, Math.floor((y - y0)/per)*RH + h + 16, y))
    g.ys.filter(q => q.p).forEach(q => svg.append('circle').attr('cx', q.r[0] + q.r[2]/2).attr('cy', q.r[1] + h + 4).attr('r', 1.9).attr('fill', '#fff').attr('stroke', '#555'))
    if (/^seattle/.test(g.id)){
      var old = g.ys.filter(q => q.y < 2012)
      if (old.length){ var x0 = old[0].r[0], x1 = old[old.length - 1].r[0] + px; svg.append('path').attr('d', `M${x0} -2.5H${x1}`).attr('stroke', '#999'); text(x0, -5, 'approx.', 'start') }
      if (/ebook|audio/.test(g.id)){ var x = (2024 - y0 + .2)*px; svg.append('path').attr('d', `M${x - 3},-7h6l-3,5z`).attr('fill', '#777'); text(x - 5, -3, 'holds limit cut', 'end') }
    }
    if (g.split){ var sx = (g.split[0] - y0)*px; svg.append('path').attr('d', `M${sx} 0V${h}`).attr('stroke', '#fff').attr('stroke-width', 3); svg.append('path').attr('d', `M${sx} -3V0M${sx} ${h}V${h + 4}`).attr('stroke', '#777'); text(sx, -5, g.split[1]) }
    if (g.est){
      var e0 = g.ys.filter(q => q.y >= g.est[0])[0].r, e1 = last.r[0] + px, fits = e1 > 170   // the text runs back from the last bar, or on from the first where there is no room
      svg.append('path').attr('d', `M${last.r[1] == e0[1] ? e0[0] : 0} ${last.r[1] - 2.5}H${e1}`).attr('stroke', '#999'); text(fits ? e1 : e0[0], last.r[1] - 5, g.est[1], fits ? 'end' : 'start')
    }
    g.ys.filter(q => g.id == 'imdb' && q.y1 > q.y).forEach(q => text(q.r[0] + q.r[2]/2, -4, 'two-year window'))
    if (g.kind == 'line'){   // a line through the years and single dots that are not joined to anything
      var at = (x, v) => [(x - y0)*px, h - v/.4*h]
      g.pts = g.ys.map(q => ({q, p: at(q.y + .5, q.v)})).concat(g.dots.map(o => ({o, p: at(o.x, o.v)})))
      svg.append('path').attr('d', 'M' + g.pts.filter(d => d.q).map(d => d.p).join('L')).attr('fill', 'none').attr('stroke', '#aab0b4').attr('stroke-width', 1.3)
      text(g.pts[0].p[0] - 6, g.pts[0].p[1] - 1, 'US Top 200', 'end')
      g.pts.filter(d => d.o).forEach(d => { svg.append('circle').attr('cx', d.p[0]).attr('cy', d.p[1]).attr('r', 6).attr('fill', TWO[1]).attr('stroke', '#fff'); d.o.l.forEach((t, i) => text(d.p[0] - 10, d.p[1] + (d.o.v > .3 ? -13 : 3) + i*12, t, 'end').style('fill', TWO[1]).style('font-weight', 600)) })
    }
    // where 10, 20 and so on begin, beside the last bar, dropped where they would collide
    var used = []
    if (!g.kind) [10, 20, 40, 5, 2].forEach(a => { var c = d3.sum(last.s, d => STEP[d.k] < a ? d.v : 0), y = h - c*h; if (c > .999 || used.some(u => Math.abs(u - y) < 10)) return; used.push(y); text(last.r[0] + last.r[2] + 3, last.r[1] + y + 3.5, a, 'start') })
  }
  var hl = svg.append('rect').attr('class', 'hl').style('display', 'none'), hs = svg.append('rect').attr('class', 'hl').style('display', 'none')
  var put = (el, b) => el.style('display', null).attr('x', b[0]).attr('y', b[1]).attr('width', b[2]).attr('height', b[3])
  var ring = svg.append('circle').attr('r', 5.5).attr('fill', 'none').attr('stroke', '#000').style('display', 'none')
  g.mark = h => {   // the hovered bar, and the same year in every other chart
    hl.style('display', 'none'); hs.style('display', 'none'); ring.style('display', 'none')
    if (!h) return
    if (g.kind == 'line'){ var d = h.g == g ? h.d : g.pts.filter(d => d.q && d.q.y == h.y)[0]; if (d) ring.style('display', null).attr('r', d.o ? 8 : 5.5).attr('cx', d.p[0]).attr('cy', d.p[1]); return }
    var q = h.g == g ? h.q : !side && !apart && h.y && g.ys.filter(q => q.y <= h.y && q.y1 >= h.y)[0]; if (!q) return
    var top = g.kind == 'count' ? H - q.s[0].c1*H : 0, r = q.r
    put(hl, [r[0] - .5, r[1] + top - .5, r[2] + 1, r[3] - top + 1])
    if (h.g != g || !h.s || g.kind) return
    var same = q.s.filter(d => d.k == h.s.k), c0 = same[0].c0, c1 = same[same.length - 1].c1   // the age group under the pointer
    put(hs, side ? [c0*w - .5, r[1] - 2.5, (c1 - c0)*w + 1, 18] : [r[0] - 3.5, r[1] + H - c1*H - .5, r[2] + 7, (c1 - c0)*H + 1])
  }
  g.at = (X, Y) => {
    X -= m.l; Y -= m.t
    var row = side ? 0 : Math.max(0, Math.min(rows - 1, Math.floor((Y + m.t)/RH)))
    if (g.kind == 'line'){ var d = g.pts.slice().sort((a, b) => Math.hypot(a.p[0] - X, (a.p[1] - Y)*.6) - Math.hypot(b.p[0] - X, (b.p[1] - Y)*.6))[0]; return {g, d, q: d.q, y: d.q && d.q.y} }
    var q = g.ys.filter(q => side ? Y >= q.r[1] - 1.5 && Y < q.r[1] + 14.5 : q.r[1] == row*RH && X >= q.r[0] && X < q.r[0] + q.r[2])[0], c = side ? X/w : 1 - (Y - row*RH)/H
    return {g, q, y: side || apart ? null : q ? q.y : X >= 0 && X < w ? y0 + row*per + Math.floor(X/px) : null, s: q && (q.s.filter(d => Math.max(0, c) < d.c1)[0] || q.s[q.s.length - 1])}
  }
}

function touchable(g){
  var at = ev => { var r = g.el.getBoundingClientRect(); show(g.at(ev.clientX - r.left, ev.clientY - r.top)) }, still = ev => ev.pointerType == 'touch' || ev.shiftKey || frozen()
  g.el.addEventListener('pointermove', ev => { if (!still(ev)) at(ev) })
  g.el.addEventListener('pointerleave', ev => { if (!still(ev)) rest() })
  g.el.addEventListener('click', ev => { if (state.shift) return; state.locked = !state.locked; state.locked ? at(ev) : rest() })
}

function show(h){
  var g = h.g, q = h.q, n = v => pct(v)
  charts.forEach(c => c.mark(null)); stacks.forEach(s => s.mark(h))
  if (h.d) return h.d.o ? say(h.d.o.t, h.d.o.n) : say(`US Top 200, ${q.l}: ${n(q.v)} of plays 10+ years old`, q.n)
  if (!q) return say(g.t + (h.y ? ', ' + h.y + (g.season ? '–' + String(h.y + 1).slice(2) : '') + ': no data' : ''), '')
  var name = `${g.t}, ${q.l}`
  if (g.kind == 'two') return say(`${name}: ${d3.format('.0%')(q.old)} older editions`, `${d3.format('.0%')(1 - q.old)} had been out for under about 12 months`)
  if (g.kind == 'count') return say(`${name}: ${q.v} of 200 songs`, q.n)
  var a = h.s.a, age = a == null ? '' : a == q.a.length ? `${a} or more years old: ${n(h.s.v)} of ${g.what}` : `${a} ${a == 1 ? 'year' : 'years'} ${g.season ? 'since premiere' : 'old'}: ${n(h.s.v)} of ${g.what}`
  say(name, [age, q.n].filter(t => t).join(' · ')); cells(q.v8, g.bands && h.s.k == 1 ? 0 : h.s.k)
}

var share = (p, age) => p.b ? d3.sum(p.b.slice(age == 10 ? 3 : 4)) : age == 10 ? p.s10 : p.s20

function panels(sel, list, range){
  list.forEach(p => {
    var years = p.years || range, age = () => p.only || state.age
    var el = d3.select(sel).append('div').attr('class', 'panel')
    var ok = p.s.filter(s => s.ok).length
    el.append('h3').text(p.t).append('span').text(ok == p.s.length ? 'rechecked' : 'provisional')
    var sub = el.append('div').attr('class', 'sub').text(p.sub); if (p.cut) sub.append('span').html(`, <span class='cut'>${state.age}+</span> years old`)
    var node = el.append('div').attr('class', 'chart').node()
    var m = {l: 30, r: 84, t: 10, b: 20}, w = Math.max(1, node.clientWidth - m.l - m.r), h = 210 - m.t - m.b
    var svg = d3.select(node).append('svg').attr('width', node.clientWidth).attr('height', 210).append('g').attr('transform', `translate(${m.l},${m.t})`)
    var x = d3.scaleLinear().domain([years[0] - .6, years[1] + .6]).range([0, w]), y = d3.scaleLinear().domain([0, p.max || .7]).range([h, 0])
    svg.append('rect').attr('width', w).attr('height', h).attr('fill', '#EAECED')
    svg.append('g').attr('class', 'axis').attr('transform', `translate(0,${h})`).call(d3.axisBottom(x).tickValues(d3.range(Math.ceil(years[0]/10)*10, years[1] + 1, 10).concat(years[0] == 2005 ? [2005, 2015, 2025] : []).sort()).tickFormat(d => d).tickSize(-h).tickPadding(6))
    svg.append('g').attr('class', 'axis').call(d3.axisLeft(y).tickValues(p.max ? y.ticks(5) : [0, .2, .4, .6]).tickFormat(d3.format('.0%')).tickSize(-w).tickPadding(5))
    if (p.rough){ svg.append('rect').attr('width', x(p.rough - .5)).attr('height', h).attr('fill', '#fff').attr('opacity', .5); svg.append('text').attr('x', x(p.rough - .5) - 3).attr('y', 11).attr('text-anchor', 'end').text('approximate') }
    if (p.mark){ svg.append('path').attr('d', `M${x(p.mark[0])} 0V${h}`).attr('stroke', '#777').attr('stroke-dasharray', '2 2'); svg.append('text').attr('x', x(p.mark[0]) - 3).attr('y', 11).attr('text-anchor', 'end').text(p.mark[1]) }
    var body = svg.append('g'), hot = svg.append('circle').attr('r', 5).attr('fill', 'none').attr('stroke', '#000').attr('stroke-width', 1.5).style('display', 'none')
    var none = svg.append('text').attr('x', w/2).attr('y', h/2).attr('text-anchor', 'middle').text('no 20+ figure').style('display', 'none'), pts = []
    var c = {
      draw(){
        body.html(''); pts = []
        var ends = []
        p.s.forEach(s => {
          var v = s.pts.filter(q => share(q, age()) != null && q.y >= years[0]).map(q => ({q, s, x: x(q.y), y: y(share(q, age())), v: share(q, age())}))
          if (!v.length) return
          pts = pts.concat(v)
          var runs = []; v.forEach((d, i) => { if (!i || d.q.y - v[i - 1].q.y > (s.join || 4) || d.q.t || d.q.cut || v[i - 1].q.t || p.brk && p.brk.indexOf(d.q.y) > -1) runs.push([]); runs[runs.length - 1].push(d); d.run = runs[runs.length - 1] })   // no line across a gap of over four years (IMDb: any missing year)
          if (!s.dots) body.append('path').attr('d', runs.map(r => d3.line().x(d => d.x).y(d => d.y)(r)).join('')).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', 1.8).attr('stroke-dasharray', s.edition ? '4 3' : null)
          if (state.age == 10) v.filter(d => d.q.lo).forEach(d => body.append('path').attr('d', `M${d.x} ${y(d.q.lo)}V${y(d.q.hi)}`).attr('stroke', s.color))
          v.filter(d => d.q.p || s.dots || d.run.length < 5).forEach(d => body.append('circle').attr('cx', d.x).attr('cy', d.y).attr('r', 2.8).attr('fill', d.q.p ? '#fff' : s.color).attr('stroke', s.color).attr('stroke-width', 1.5))
          v.filter(d => d.q.t).forEach(d => body.append('text').attr('class', 'halo').attr('x', d.x).attr('y', d.y + 17).attr('text-anchor', 'middle').text(d.q.t))
          var e = v[v.length - 1]; ends.push({s, x: e.x, y: e.y, ly: e.y})
        })
        ends.sort((a, b) => a.y - b.y)
        for (var k = 0; k < 60; k++) ends.slice(1).forEach((e, i) => { var o = 12 - (e.ly - ends[i].ly); if (o > 0){ ends[i].ly -= o/2; e.ly += o/2 } })
        var over = ends.length ? ends[ends.length - 1].ly - h : 0
        if (over > 0) for (var i = ends.length - 1, lim = h; i >= 0; i--, lim -= 12) ends[i].ly = Math.min(ends[i].ly, lim)
        ends.forEach(e => body.append('text').attr('class', 'end halo').attr('x', w + 5 < e.x + 8 ? e.x + 8 : w + 5).attr('y', e.ly).attr('dy', '.33em').style('fill', e.s.color).text(e.s.label))
        none.style('display', pts.length ? 'none' : null)
      },
      mark(d){ d ? hot.style('display', null).attr('cx', d.x).attr('cy', d.y) : hot.style('display', 'none') }
    }
    c.draw(); charts.push(c)
    var look = m2 => {
      var b = null, best = Infinity
      pts.forEach(d => { var e = Math.pow((d.x - m2[0])*1.6, 2) + Math.pow(d.y - m2[1], 2); if (e < best){ best = e; b = d } })
      charts.forEach(o => o.mark(o == c ? b : null))
      if (b) say(`${p.t}, ${b.s.label}, ${b.q.l || b.q.y}: ${pct(b.v)} of ${b.s.what} ${age()}+ years old`, [b.q.n, b.s.edition ? 'dated by edition' : '', b.q.u ? pct(b.q.u) + ' undated' : '', b.q.lo && state.age == 10 ? `95% interval ${pct(b.q.lo)} to ${pct(b.q.hi)}` : ''].filter(t => t).join(' · '))
    }
    listen(svg.append('rect').attr('width', w + m.r - 6).attr('height', h).attr('fill', 'none').attr('pointer-events', 'all'), look, rest)
  })
}

// hover with a mouse; on a touch screen a tap locks and the next tap releases
function listen(rect, look, out){
  var touch = false
  rect.node().addEventListener('pointerdown', e => touch = e.pointerType != 'mouse')
  rect.on('mousemove', function(){ if (!touch && !frozen()) look(d3.mouse(this)) })
    .on('mouseleave', () => { if (!touch && !frozen()) out() })
    .on('click', function(){ if (!touch) return; state.locked ? (state.locked = false, out()) : (look(d3.mouse(this)), state.locked = true) })
}

function credit(gr){
  var a = (t, u) => `<a href='${u}'>${t}</a>`
  d3.select('.credit').html('Sources: ' + [
    'Information courtesy of IMDb (' + a('https://www.imdb.com', 'https://www.imdb.com') + '). Used with permission', a('ListenBrainz', 'https://listenbrainz.org/data/') + ' and ' + a('MusicBrainz', 'https://musicbrainz.org/'), 'Hou, Li, He, Yan, Chen and McAuley, 2024, ' + a('Bridging Language and Items for Retrieval and Recommendation', 'https://arxiv.org/abs/2403.03952') + ' (Amazon reviews), with original years from Goodreads data in the ' + a('UCSD Book Graph', 'https://cseweb.ucsd.edu/~jmcauley/datasets/goodreads.html'), 'US TV ratings from Nielsen, via ' + a('Wikipedia season lists', 'https://en.wikipedia.org/wiki/Top-rated_United_States_television_programs_by_season') + ' (CC BY-SA 4.0), after Brooks and Marsh, The Complete Directory to Prime Time Network and Cable TV Shows, and from ' + a('TV Series Finale', 'https://tvseriesfinale.com') + ', ' + a('The Futon Critic', 'http://www.thefutoncritic.com') + ', ' + a('TVB', 'https://www.tvb.org') + ' and ' + a('Programming Insider', 'https://programminginsider.com') + ', with premiere years from IMDb', 'LibraryThing reviews from ' + a('UCSD', 'https://cseweb.ucsd.edu/~jmcauley/datasets.html') + ', Cai, He and McAuley, IJCAI 2017', a('Wikimedia page view files', 'https://dumps.wikimedia.org/other/pageview_complete/') + ' (CC0), with years from article categories by Wikipedia contributors (CC BY-SA 4.0)', 'Steam reviews by ' + a('kieranpoc on Kaggle', 'https://www.kaggle.com/datasets/kieranpoc/steam-reviews') + ' (CC BY-NC 4.0), read from ' + a('adde023/steam-reviews', 'https://huggingface.co/datasets/adde023/steam-reviews') + ', with release dates by ' + a('FronkonGames', 'https://huggingface.co/datasets/FronkonGames/steam-games-dataset') + ' (MIT)', 'Last.fm histories from ' + a('MLHD+', 'https://musicbrainz.org/doc/MLHD+') + ', the Music Listening Histories Dataset', a('Spotify Charts', 'https://charts.spotify.com/'), 'totals for all of Spotify: the Mechanical Licensing Collective’s ' + a('June 2026 rate sheets', 'https://app.crb.gov/document/download/79515') + ' and Spotify’s ' + a('2025 annual report', 'https://www.sec.gov/Archives/edgar/data/1639920/000162828026006874/ck0001639920-20251231.htm'), 'Way, Gil, Anderson and Clauset, 2019, ' + a('Environmental Changes and the Dynamics of Musical Identity', 'https://arxiv.org/abs/1904.04948'), 'the Wall Street Journal ' + a('on old hits', 'https://www.tovima.com/wsj/the-biggest-hits-on-spotify-right-now-are-a-blast-from-the-past/') + ', republished by To Vima', a('Netflix engagement reports', 'https://about.netflix.com/en/news/what-we-watched-the-second-half-of-2025') + ' and the Netflix Prize data',
    'F. Maxwell Harper and Joseph A. Konstan, 2015, ' + a('The MovieLens Datasets: History and Context', 'https://doi.org/10.1145/2827872'), 'MovieTweetings', a('The Seattle Public Library', 'https://data.seattle.gov/resource/tmmm-ytt6'), a('Brisbane City Council', 'https://data.brisbane.qld.gov.au') + ' (CC BY 4.0)', a('Comune di Milano', 'https://dati.comune.milano.it') + ' (CC BY)', 'Ministère de la Culture, ' + a('Baromètre des prêts et des acquisitions', 'https://www.culture.gouv.fr') + ' (Licence Ouverte)',
    'Origen de los datos: Comunidad de Madrid y Ayuntamiento de Madrid (files dated to October 2025), dates from CSUC and Open Library', a('COBISS / IZUM', 'https://reading.cobiss.net'), 'University of British Columbia Library, Borealis, ' + a('doi:10.5683/SP2/DLKGZV', 'https://doi.org/10.5683/SP2/DLKGZV') + ' (CC BY 4.0)', a('Ville de Montréal', 'https://donnees.montreal.ca') + ' (CC BY 4.0)', 'National Library of Korea, ' + a('data4library.kr', 'https://www.data4library.kr') + ' (CC BY)', a('Bibliothèque de Toulouse', 'https://data.toulouse-metropole.fr') + ' (Licence Ouverte 2.0)',
    'UK lists compiled by ' + a('Public Lending Right', 'https://www.bl.uk/plr'), a('Stichting CPNB', 'https://www.cpnb.nl'), 'What Middletown Read project team, ' + a('What Middletown Read', 'https://lib.bsu.edu/wmr') + ', Center for Middletown Studies & Ball State University Libraries, 2015 (ODC-BY)', a('Shakespeare and Company Project', 'https://doi.org/10.34770/pe9w-x904') + ', Center for Digital Humanities, Princeton University (CC BY 4.0)', a('Books and Borrowing: An Analysis of Scottish Borrowers’ Registers, 1750–1830', 'https://borrowing.stir.ac.uk') + ', 2026, University of Stirling (CC BY-NC-SA 4.0)', 'Towsey, Jones and Skjonsberg, 2025, ' + a('Eighteenth-Century Libraries Online', 'https://doi.org/10.17638/datacat.liverpool.ac.uk/3058') + ', accessed December 2026 (CC BY-NC-SA 4.0)',
    a('Cinema Context', 'https://www.cinemacontext.nl') + ' (CC0)', 'CNC, Les films de patrimoine', 'Amazon yearly best sellers', 'NPD and Circana BookScan as reported by ' + a('Publishers Weekly', 'https://www.publishersweekly.com/pw/print/20220419/89040-book-sales-in-the-u-s-are-stronger-than-ever.html')].concat(gr ? 'Goodreads logs from the ' + a('UCSD Book Graph', 'https://cseweb.ucsd.edu/~jmcauley/datasets/goodreads.html') + ', Wan and McAuley, RecSys 2018, and Wan, Misra, Nakashole and McAuley, ACL 2019' : []).join('; ') + '. Age is the year of use minus the year of release.')
}
