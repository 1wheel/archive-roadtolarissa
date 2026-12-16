var state = {age: 10, src: 'listenbrainz', mode: 'share', x: 'age', shift: false, locked: false}
var pct = d => d3.format('.1%')(d), charts = [], data, dist
var PH = matchMedia('(max-width: 619px)')

Promise.all(['data.json?v=10', 'dist.json?v=10'].map(u => fetch(u).then(r => r.json()))).then(([d, h]) => {
  data = d; dist = h.src
  d3.select('.status').text('Everything here has been independently rechecked except the IMDb votes, which are provisional.')
  var lines = () => { charts = []; d3.selectAll('.media, .libs, .hits, .longer').html(''); panels('.media', d.media, [1999, 2026]); panels('.libs', d.libs, [2005, 2026]); panels('.hits', d.hits, [1992, 2026]); panels('.longer', d.longer) }
  controls(); years(); pairs(); lines(); credit()
  d3.selectAll('.age button').on('click', function(){
    state.age = +this.dataset.a; state.locked = false
    d3.selectAll('.age button').classed('on', function(){ return +this.dataset.a == state.age })
    d3.selectAll('.cut').text(state.age + '+'); charts.forEach(c => c.draw()); rest()
  })
  var w = innerWidth
  addEventListener('resize', () => { if (innerWidth == w) return; w = innerWidth; pairMarks = []; years(); pairs(); lines(); rest() })
})
addEventListener('keydown', e => { if (e.key == 'Shift') state.shift = true })
addEventListener('keyup', e => { if (e.key == 'Shift') state.shift = false })
addEventListener('blur', () => state.shift = false)
var frozen = () => state.shift || state.locked

function say(a, b){ d3.select('.which').text(a); d3.select('.read').text(b) }
function rest(){ charts.forEach(c => c.mark(null)); say('', '') }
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
          var runs = []; v.forEach((d, i) => { if (!i || d.q.y - v[i - 1].q.y > (s.join || 4) || d.q.t || v[i - 1].q.t || p.brk && p.brk.indexOf(d.q.y) > -1) runs.push([]); runs[runs.length - 1].push(d); d.run = runs[runs.length - 1] })   // no line across a gap of over four years (IMDb: any missing year)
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
      if (b) say(`${p.t}, ${b.s.label}, ${b.q.y}: ${pct(b.v)} of ${b.s.what} ${age()}+ years old`, [b.q.n, b.s.edition ? 'dated by edition' : '', b.q.u ? pct(b.q.u) + ' undated' : '', b.q.lo && state.age == 10 ? `95% interval ${pct(b.q.lo)} to ${pct(b.q.hi)}` : ''].filter(t => t).join(' · '))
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

// ---- histograms
var full = s => ({'Seattle library': 'Seattle '}[s.group] || '') + s.label
var OPEN = {'spotify-us': 70, 'spotify-global': 70, muncie: 90, eighteenth: 120}   // the last, open-ended bin starts here; 60 for the rest
var fmt = v => v >= .0995 ? d3.format('.0%')(v) : v >= .001 ? d3.format('.1%')(v) : v ? '<0.1%' : '0%'

// share in each bin: ages 0 to top-1 and then top+, or release years from r0 and one bin for everything older
function bins(q, s, r0, r1){
  var top = s.bands ? 40 : OPEN[s.id] || 60, a = q.a.map(v => v/1e5), all = d3.sum(a) + q.t/1e5, v
  if (byAge(s)){ v = d3.range(top).map(k => a[k] || 0); v.push(Math.max(0, all - d3.sum(v))) }
  else { v = d3.range(r0, r1 + 1).map(r => a[q.y - r] || 0); v.unshift(Math.max(0, all - d3.sum(v))) }
  return v
}
var byAge = s => state.x == 'age' || s.id == 'eighteenth' || s.bands   // neither has a single year of use and of release to subtract
var EDGE = [0, 2, 5, 10, 20, 40, 41], group = k => { var i = 0; while (EDGE[i + 1] <= k) i++; return [EDGE[i], EDGE[i + 1] - 1] }
function cum(v, s){ var t = 0; return v.map(d => t += d) }

// one histogram in a box; sets of bins drawn as bars or as a line
function box(sel, W, H, s, sets, o){
  var m = {l: o.left ? 34 : 6, r: 4, t: 15, b: o.foot ? 18 : 4}, w = Math.max(10, W - m.l - m.r), h = H - m.t - m.b, n = sets[0].v.length, gap = 4, bw = (w - gap)/n
  var old = byAge(s) ? n - 1 : 0, x = k => k*bw + (byAge(s) ? (k == old ? gap : 0) : (k ? gap : 0)), y = d3.scaleLinear().domain([0, o.max]).range([h, 0])
  var g = sel.append('g').attr('transform', `translate(${o.x + m.l},${o.y + m.t})`)
  g.append('rect').attr('width', w).attr('height', h).attr('fill', '#EAECED')
  var ticks = state.mode == 'cum' ? [0, .5, 1] : y.ticks(h > 90 ? 4 : 2)
  ticks.forEach(t => { g.append('path').attr('d', `M0 ${y(t)}H${w}`).attr('stroke', '#fff'); if (o.left) g.append('text').attr('x', -5).attr('y', y(t)).attr('dy', '.33em').attr('text-anchor', 'end').text(Math.round(t*1e4)/100 + '%') })
  var lab = byAge(s) ? d3.range(0, n - 1, n > 100 ? 20 : 10).filter(k => k < n - 4).map(k => [k, k]).concat([[n - 1, n - 1 + '+']]) : d3.range(Math.ceil(o.r0/10)*10, o.r1 + 1, o.r1 - o.r0 > 70 || w < 220 ? 20 : 10).filter(r => r - o.r0 > (o.r1 - o.r0)*.14).map(r => [r - o.r0 + 1, r]).concat([[0, '<' + o.r0]])
  lab.forEach(d => { var X = x(d[0]) + bw/2; g.append('path').attr('d', `M${X} 0V${h}`).attr('stroke', '#fff').attr('opacity', .7); if (o.foot) g.append('text').attr('x', d[0] == old ? (byAge(s) ? w : 0) : X).attr('y', h + 12).attr('text-anchor', d[0] == old ? (byAge(s) ? 'end' : 'start') : 'middle').text(d[1]) })
  sets.forEach(q => {
    if (q.line){
      var p = ''; q.v.forEach((v, k) => p += (k ? 'L' : 'M') + x(k) + ' ' + y(Math.min(v, o.max)) + 'H' + (x(k) + bw)); g.append('path').attr('d', p).attr('fill', 'none').attr('stroke', q.color).attr('stroke-width', 1.5)
    } else g.append('path').attr('d', q.v.map((v, k) => v ? `M${x(k)} ${h}V${y(Math.min(v, o.max))}h${bw - (s.bands ? EDGE.indexOf(k + 1) > 0 ? .7 : -.2 : bw > 3 ? .7 : .15)}V${h}z` : '').join('')).attr('fill', q.color)
  })
  // bars cut off by the zoom are named, never just clipped
  var cut = []; if (state.mode == 'tail') sets[sets.length - 1].v.forEach((v, k) => { if (v > o.max*1.0001) cut.push([k, v]) })
  if (cut.length){
    var name = k => byAge(s) ? (k == n - 1 ? k + '+' : k) : k ? o.r0 + k - 1 : '<' + o.r0, top = d3.max(cut, d => d[1])
    g.append('path').attr('d', cut.map(d => `M${x(d[0]) - 1} 5l${bw + 2} -3`).join('')).attr('stroke', '#fff').attr('stroke-width', 2)
    g.append('text').attr('class', 'halo cutoff').attr('x', byAge(s) ? w - 3 : bw + 8).attr('y', 11).attr('text-anchor', byAge(s) ? 'end' : 'start').text(`cut: ${cut.length > 2 ? name(cut[0][0]) + ' to ' + name(cut[cut.length - 1][0]) : cut.map(d => name(d[0])).join(', ')}, up to ${fmt(top)}`)
  }
  var hl = g.append('rect').attr('width', Math.max(bw, 1.5)).attr('height', h).attr('fill', '#e8702a').attr('opacity', .45).style('display', 'none')
  return {g, w, h, n, x, bw, mark: k => k == null ? hl.style('display', 'none') : hl.style('display', null).attr('x', x(s.bands ? group(k)[0] : k)).attr('width', s.bands ? (group(k)[1] - group(k)[0] + 1)*bw : Math.max(bw, 1.5)), at: X => { var b = 0, best = 1e9; for (var k = 0; k < n; k++){ var e = Math.abs(x(k) + bw/2 - X); if (e < best){ best = e; b = k } } return b }}
}
function binName(s, k, n, q, r0){
  if (s.bands && k < n - 1) return (state.mode == 'cum' ? group(k)[1] : group(k).join(' to ')) + ' years old'
  if (byAge(s)) return k == n - 1 ? k + ' or more years old' : (k == 1 ? '1 year old' : k + ' years old') + (q && s.id != 'eighteenth' && q.l == q.y ? ', released ' + (q.y - k) : '')
  return k ? 'released in ' + (r0 + k - 1) : 'released before ' + r0
}
// the share to read out: one bin, or the whole age group where only groups are known
function val(s, raw, V, k){ var g = group(k); return !s.bands ? V[k] : state.mode == 'cum' ? V[g[1]] : d3.sum(raw.slice(g[0], g[1] + 1)) }
function rows(){ return PH.matches ? 2 : innerWidth < 960 ? 2 : 3 }
function years(){
  var s = dist.find(d => d.id == state.src), el = d3.select('.years').html(''), W = el.node().clientWidth, C = rows(), RH = Math.ceil(22/C), T = RH*(PH.matches ? 74 : 88) + 20
  el.style('height', T + 'px')
  d3.select('.name').text(`${full(s)}: share of ${s.what} by ${byAge(s) ? 'age' : 'release year'}`)
  d3.select('.info').text([s.ok ? 'rechecked' : 'provisional', s.note, s.edition ? 'dated by edition, which makes old works look newer' : 'dated by first release'].filter(t => t).join(' · '))
  if (!W) return
  var n = s.ys.length, cols = Math.min(C, Math.ceil((n + (s.gap ? 1 : 0))/4) || 1), N = n + (s.gap ? 1 : 0), R = Math.ceil(N/cols), h = Math.min(150, (T - 20)/R), w = W/C*(cols == 1 ? Math.min(C, 2) : 1)
  var r1 = d3.max(s.ys, q => q.y), r0 = d3.min(s.ys, q => q.y) - 50; r0 = Math.floor(r0/10)*10
  var raw = s.ys.map(q => bins(q, s, r0, r1)), V = raw.map(v => state.mode == 'cum' ? (byAge(s) ? cum(v) : cum(v.slice().reverse()).reverse()) : v)
  var max = state.mode == 'cum' ? 1 : scale(raw, s, s.ys, r0)
  var svg = el.append('svg').attr('width', W).attr('height', T), B = s.ys.map((q, i) => {
    var j = i + (s.gap && i >= s.gap[0] ? 1 : 0), c = Math.floor(j/R), r = j % R, foot = r == R - 1 || i == n - 1 || s.gap && i == s.gap[0] - 1
    var b = box(svg, w - (PH.matches ? 4 : 14), h + (foot ? 14 : 0), s, [{v: V[i], color: '#1d3557'}], {x: c*w, y: r*h, left: c == 0 || !PH.matches, foot, max, r0, r1})
    b.g.append('text').attr('class', 'yl').attr('x', 0).attr('y', -4).text(q.l + (q.p ? ' ' + (q.n.length < 17 ? q.n : 'part') : /^approx/.test(q.n) ? ' approx.' : ''))
    return b
  })
  if (s.gap) s.gap.slice(1).forEach((t, i) => svg.append('text').attr('class', i ? '' : 'yl').attr('x', Math.floor(s.gap[0]/R)*w + (PH.matches && s.gap[0] >= R ? 6 : 34)).attr('y', s.gap[0] % R*h + 28 + i*15).text(t))
  var tip = (i, k) => { B.forEach(b => b.mark(k)); var q = s.ys[i], o = i && i == n - 1 ? 0 : n - 1
    say(`${full(s)}, ${q.l}: ${fmt(val(s, raw[i], V[i], k))} of ${s.what} ${binName(s, k, B[i].n, q, r0)}${state.mode == 'cum' ? (byAge(s) ? ' or newer' : ' or later') : ''}`, `${[q.n, s.id == 'eighteenth' ? '' : `same bin in ${s.ys[o].l}: ${fmt(val(s, raw[o], V[o], k))}`].filter(t => t).join(' · ')}`) }
  B.forEach((b, i) => listen(b.g.append('rect').attr('y', -14).attr('width', b.w).attr('height', b.h + 14).attr('fill', 'none').attr('pointer-events', 'all'), p => tip(i, b.at(p[0])), () => { B.forEach(b => b.mark(null)); say('', '') }))
}
// full height, or for the tail the tallest bin from age 5 on (by release year, the same ages are skipped)
function scale(vs, s, ys, r0){
  if (state.mode == 'share') return d3.max(vs, v => d3.max(v))*1.04
  return d3.max(vs, (v, i) => d3.max(byAge(s) ? v.slice(5, -1) : v.slice(1, Math.max(2, ys[i].y - 5 - r0 + 2))))*1.12
}

function pairs(){
  var el = d3.select('.pairs').html('')
  dist.filter(s => s.cmp).forEach(s => {
    var p = s.cmp.map(c => c < 100 ? s.ys[c] : s.ys.find(q => q.y == c)), d = el.append('div').attr('class', 'panel')
    d.append('h3').text(full(s)).append('span').text(s.ok ? 'rechecked' : 'provisional')
    var sub = d.append('div').attr('class', 'sub'); sub.append('b').style('color', '#8b959c').text(p[0].l); sub.append('span').text(' and '); sub.append('b').style('color', '#c8324a').text(p[1].l); sub.append('span').text(', ' + s.what + (s.edition ? ', by edition' : '') + (s.hits ? ', hits only' : '') + (p[0].p ? `, ${p[0].l} is ${p[0].n}` : '') + (s.id.slice(0, 3) == 'spo' ? ', to Dec 14' : '') + (/^approx/.test(p[0].n) ? ', ' + p[0].l + ' approximate' : ''))
    var node = d.append('div').attr('class', 'pair').node(), W = node.clientWidth, r1 = p[1].y, r0 = Math.floor((p[0].y - 50)/10)*10, raw = p.map(q => bins(q, s, r0, r1))
    if (!W) return
    var V = raw.map(v => state.mode == 'cum' ? (byAge(s) ? cum(v) : cum(v.slice().reverse()).reverse()) : v)
    var b = box(d3.select(node).append('svg').attr('width', W).attr('height', 170), W, 170, s, [{v: V[0], color: '#b9c1c6'}, {v: V[1], color: '#c8324a', line: true}], {x: 0, y: -8, left: true, foot: true, max: state.mode == 'cum' ? 1 : scale(raw, s, p, r0), r0, r1})
    listen(b.g.append('rect').attr('width', b.w).attr('height', b.h).attr('fill', 'none').attr('pointer-events', 'all'), q => { var k = b.at(q[0]); pairMarks.forEach(f => f()); b.mark(k)
      say(`${full(s)}, ${binName(s, k, b.n, null, r0)}${state.mode == 'cum' ? (byAge(s) ? ' or newer' : ' or later') : ''}`, `${p[0].l}: ${fmt(val(s, raw[0], V[0], k))} · ${p[1].l}: ${fmt(val(s, raw[1], V[1], k))} of ${s.what}`) }, () => { b.mark(null); say('', '') })
    pairMarks.push(() => b.mark(null))
  })
}
var pairMarks = []

function controls(){
  d3.nest().key(d => d.group).entries(dist).forEach(g => {
    var el = d3.select('.srcs').append('div'); el.append('i').text(g.key)
    g.values.forEach(s => el.append('button').text(s.label).classed('on', s.id == state.src).on('click', function(){ state.src = s.id; d3.selectAll('.srcs button').classed('on', false); d3.select(this).classed('on', true); reset(); years() }))
  })
  var set = (cls, key, at) => d3.selectAll(cls + ' button').on('click', function(){ state[key] = this.dataset[at]; d3.selectAll(cls + ' button').classed('on', false); d3.select(this).classed('on', true); reset(); pairMarks = []; years(); pairs() })
  set('.mode', 'mode', 'm'); set('.axis', 'x', 'x')
}
function reset(){ state.locked = false; say('', '') }

function credit(){
  var a = (t, u) => `<a href='${u}'>${t}</a>`
  d3.select('.credit').html('Sources: ' + [
    'Information courtesy of IMDb (' + a('https://www.imdb.com', 'https://www.imdb.com') + '). Used with permission', a('ListenBrainz', 'https://listenbrainz.org/data/') + ' and ' + a('MusicBrainz', 'https://musicbrainz.org/'), 'Last.fm histories from ' + a('MLHD+', 'https://musicbrainz.org/doc/MLHD+') + ', the Music Listening Histories Dataset', a('Spotify Charts', 'https://charts.spotify.com/'), a('Netflix engagement reports', 'https://about.netflix.com/en/news/what-we-watched-the-second-half-of-2025') + ' and the Netflix Prize data',
    'F. Maxwell Harper and Joseph A. Konstan, 2015, ' + a('The MovieLens Datasets: History and Context', 'https://doi.org/10.1145/2827872'), 'MovieTweetings', a('The Seattle Public Library', 'https://data.seattle.gov/resource/tmmm-ytt6'), a('Brisbane City Council', 'https://data.brisbane.qld.gov.au') + ' (CC BY 4.0)', a('Comune di Milano', 'https://dati.comune.milano.it') + ' (CC BY)', 'Ministère de la Culture, ' + a('Baromètre des prêts et des acquisitions', 'https://www.culture.gouv.fr') + ' (Licence Ouverte)',
    'Origen de los datos: Comunidad de Madrid y Ayuntamiento de Madrid (files dated to October 2025), dates from CSUC and Open Library', a('COBISS / IZUM', 'https://reading.cobiss.net'), 'University of British Columbia Library, Borealis, ' + a('doi:10.5683/SP2/DLKGZV', 'https://doi.org/10.5683/SP2/DLKGZV') + ' (CC BY 4.0)', a('Ville de Montréal', 'https://donnees.montreal.ca') + ' (CC BY 4.0)', 'National Library of Korea, ' + a('data4library.kr', 'https://www.data4library.kr') + ' (CC BY)', a('Bibliothèque de Toulouse', 'https://data.toulouse-metropole.fr') + ' (Licence Ouverte 2.0)',
    'UK lists compiled by ' + a('Public Lending Right', 'https://www.bl.uk/plr'), a('Stichting CPNB', 'https://www.cpnb.nl'), 'What Middletown Read project team, ' + a('What Middletown Read', 'https://lib.bsu.edu/wmr') + ', Center for Middletown Studies & Ball State University Libraries, 2015 (ODC-BY)', a('Shakespeare and Company Project', 'https://doi.org/10.34770/pe9w-x904') + ', Center for Digital Humanities, Princeton University (CC BY 4.0)', a('Books and Borrowing: An Analysis of Scottish Borrowers’ Registers, 1750–1830', 'https://borrowing.stir.ac.uk') + ', 2026, University of Stirling (CC BY-NC-SA 4.0)', 'Towsey, Jones and Skjonsberg, 2025, ' + a('Eighteenth-Century Libraries Online', 'https://doi.org/10.17638/datacat.liverpool.ac.uk/3058') + ', accessed December 2026 (CC BY-NC-SA 4.0)',
    a('Cinema Context', 'https://www.cinemacontext.nl') + ' (CC0)', 'CNC, Les films de patrimoine', 'Amazon yearly best sellers'].join('; ') + '. Age is the year of use minus the year of release.')
}
