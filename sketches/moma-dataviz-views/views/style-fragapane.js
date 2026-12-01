// style-fragapane: after Federica Fragapane, Shapes of Inequalities (2025) / Space Junk.
// One flower per data-vis show from MoMA's design department (plus every core show), ordered by year.
// Petal = work; colour = maker type; length = the work's age when shown; solid = already shown in an earlier
// flower, outline = first showing; dot at the tip = a label text survives for it in this show. The Full Disclosure
// flower holds its 22 data-vis pieces from data/fd-units.json (story/F_thennow.py: loans included, split catalog pairs
// folded, Wind Map out); solid there = any earlier MoMA showing, collection galleries and loans included.
window.views = window.views || {}
window.views['style-fragapane'] = function(sel, data, fdu){
  if (!fdu) return fetch('data/fd-units.json').then(r => r.json()).then(fdu => window.views['style-fragapane'](sel, data, fdu))
  var works = data.works || {}, artists = data.artists || {}, FD = '5926'
  var showById = {}
  ;(data.shows || []).forEach(s => showById[s.id] = s)

  var ROLES = [
    {key: 'designer', label: 'designer', color: '#ff8b8b', test: r => r == 'designer'},
    {key: 'studio', label: 'studio, company', color: '#ffc46b', test: r => r == 'studio' || r == 'company'},
    {key: 'lab', label: 'lab, scientist', color: '#5ed3c4', test: r => r == 'academic-lab' || r == 'scientist'},
    {key: 'news', label: 'newsroom', color: '#f2ee7a', test: r => r == 'journalist-newsroom'},
    {key: 'artist', label: 'artist', color: '#b59cff', test: r => r == 'artist'},
    {key: 'other', label: 'unknown', color: '#8d90ad', test: r => true}
  ]
  var roleIdx = {}
  ROLES.forEach((r, i) => roleIdx[r.key] = i)
  function roleOf(w){
    var rs = (w.artists || []).map(a => (artists[a] || {}).role_guess).filter(r => r)
    // a newsroom anywhere in the credit wins: that's the rare, telling case
    var r = rs.indexOf('journalist-newsroom') > -1 ? 'journalist-newsroom' : rs[0]
    return ROLES.find(d => d.test(r)).key
  }
  function nm(c){ return typeof c == 'string' ? c : (c && c.name) || '' }

  var shows = (data.shows || []).filter(s => {
    var n = (s.work_ids || []).filter(id => works[id]).length
    if (!n) return false
    return s.fit == 'core' || (s.fit == 'borderline' && s.department == 'Architecture & Design' && n >= 5)
  }).sort((a, b) => d3.ascending(a.start || String(a.year), b.start || String(b.year)))

  var labelKey = {}
  ;(data.labels || []).forEach(l => { if (l && l.n_words) labelKey[l.object_id + '|' + l.show_id] = 1 })

  var seenAt = {}   // work id -> titles of flowers it already appeared in
  var flowers = shows.map((s, si) => {
    var petals = s.id == FD ? fdu.units.map(u => {
      var w = works[u.wid] || {title: u.title, year_made: u.made, artists: []}
      var age = w.year_made != null && s.year != null ? Math.max(0, s.year - w.year_made) : null
      return {id: String(u.wid || u.unit), w, s, role: roleOf(w), age, label: !!labelKey[u.wid + '|' + s.id],
        before: u.prior.map(x => showById[x] ? shortTitle(showById[x]) + ' ' + showById[x].year : x)}
    }) : (s.work_ids || []).filter(id => works[id]).map(id => {
      var w = works[id]
      var age = w.year_made != null && s.year != null ? Math.max(0, s.year - w.year_made) : null
      return {id: String(id), w, s, role: roleOf(w), age, before: (seenAt[id] || []).slice(),
        label: !!labelKey[id + '|' + s.id]}
    })
    petals.forEach(p => (seenAt[p.id] = seenAt[p.id] || []).push(shortTitle(s) + ' ' + s.year))
    // reruns first, so the solid fan clockwise from 12 o'clock is the share already shown
    petals.sort((a, b) => (b.before.length > 0) - (a.before.length > 0) || roleIdx[a.role] - roleIdx[b.role] ||
      d3.ascending(a.age == null ? -1 : a.age, b.age == null ? -1 : b.age) || d3.ascending(a.id, b.id))
    var n = petals.length
    petals.forEach((p, i) => { p.i = i; p.n = n; p.a = (i + .5) / n * 2 * Math.PI - Math.PI / 2 })
    return {s, petals, n, nBefore: petals.filter(p => p.before.length).length,
      antonelli: (s.curators || []).some(c => /Antonelli/.test(nm(c)))}
  })

  function shortTitle(s){
    return String(s.title || s.id).split(/:\s/)[0].replace(/\s*\((collection gallery|MoMA PS1)\)/i, '').replace(/^\d{3}:\s*/, '')
  }

  sel.html('')
  var root = sel.append('div.v-fragapane')
  root.append('h3').text('A garden of reruns')
  root.append('div.fg-credit').text('after Federica Fragapane, Shapes of Inequalities, 2025')
  if (!flowers.length) return
  var panel = root.append('div.fg-panel')

  var W = panel.node().getBoundingClientRect().width || 1000
  var narrow = W < 640
  var inner = W - (narrow ? 16 : 36)
  var cols = narrow ? 2 : inner > 880 ? 6 : 4
  var cell = Math.floor(inner / cols)
  var R = cell / 2 - 6, r0 = narrow ? 5 : 7
  var maxAge = d3.max(flowers, f => d3.max(f.petals, p => p.age)) || 100
  var len = d3.scaleSqrt().domain([0, maxAge]).range([R * .16, R - r0 - 4]).clamp(true)

  function petalPath(p){
    var L = p.age == null ? R * .1 : len(p.age)
    var slot = 2 * Math.PI / p.n
    var mid = r0 + L * .45
    var hw = Math.max(.35, Math.min(mid * Math.sin(slot / 2) * .95, L * .2, 9))
    var tip = r0 + L
    return 'M' + r0 + ',0 C' + (r0 + L * .2) + ',' + hw + ' ' + (r0 + L * .7) + ',' + hw + ' ' + tip + ',0' +
      ' C' + (r0 + L * .7) + ',' + (-hw) + ' ' + (r0 + L * .2) + ',' + (-hw) + ' ' + r0 + ',0Z'
  }
  var colorOf = {}
  ROLES.forEach(r => colorOf[r.key] = r.color)

  function drawFlower(g, f){
    g.append('circle.fg-halo').classed('fg-anto', !!f.antonelli).at({r: R - 2})
    var pg = g.appendMany('g.fg-pw', f.petals).at({transform: p => 'rotate(' + (p.a * 180 / Math.PI) + ')'})
    // crowded flowers: first showings shrink to hairlines so the solid (re-shown) petals read
    var hair = p => p.n > 60 && !p.before.length
    pg.append('path.fg-petal')
      .at({d: p => hair(p) ? 'M' + r0 + ',0L' + (r0 + tipLen(p)) + ',0' : petalPath(p), stroke: p => colorOf[p.role],
        fill: p => hair(p) ? 'none' : colorOf[p.role], fillOpacity: p => p.before.length ? .9 : .08,
        strokeWidth: p => hair(p) ? (p.n > 150 ? .45 : .6) : p.before.length ? .6 : 1,
        strokeOpacity: p => (p.age == null ? .45 : 1) * (hair(p) ? .7 : 1)})
    pg.filter(p => p.label).append('circle.fg-dot')
      .at({cx: p => r0 + tipLen(p) + 3.2, r: 1.6})
    g.append('circle.fg-core').at({r: r0 - 1.5})
  }
  function tipLen(p){ return p.age == null ? R * .1 : len(p.age) }

  // how-to-read key, drawn as one more flower
  var key = panel.append('div.fg-key')
  var kW = narrow ? Math.min(inner, 340) : 400, kH = 170
  var ks = key.append('svg').at({width: kW, height: kH})
  var kR = 64, kcx = kR + 6, kcy = kH / 2 - 8
  var demo = [
    {role: 'artist', age: 100, before: ['x'], label: false},
    {role: 'designer', age: 14, before: ['x'], label: false},
    {role: 'designer', age: 14, before: [], label: false},
    {role: 'studio', age: 6, before: [], label: true},
    {role: 'news', age: 3, before: [], label: false},
    {role: 'lab', age: 30, before: ['x'], label: false},
    {role: 'designer', age: 50, before: [], label: false},
    {role: 'other', age: 10, before: [], label: false}
  ]
  demo.forEach((p, i) => { p.i = i; p.n = demo.length; p.a = (i + .5) / demo.length * 2 * Math.PI - Math.PI / 2 })
  var saveLen = len, saveR = R, saveR0 = r0
  R = kR; r0 = 7
  len = d3.scaleSqrt().domain([0, maxAge]).range([R * .16, R - r0 - 4]).clamp(true)
  drawFlower(ks.append('g').translate([kcx, kcy]), {petals: demo, antonelli: true})
  var notes = [
    {p: demo[0], text: 'older when shown', y: -54},
    {p: demo[1], text: 'shown in an earlier flower', y: -18},
    {p: demo[2], text: 'first time shown', y: 18},
    {p: demo[3], text: 'label text known', y: 54, dot: true}
  ]
  var xe = kcx + kR + 4, lx = xe + 14
  notes.forEach(n => {
    var L = r0 + len(n.p.age) + (n.dot ? 3.2 : 0)
    var ax = kcx + Math.cos(n.p.a) * L, ay = kcy + Math.sin(n.p.a) * L, ty = kcy + n.y
    ks.append('path.fg-lead').at({d: 'M' + (ax + 2) + ',' + ay + 'H' + xe + 'V' + ty + 'H' + (lx - 4)})
    ks.append('text.fg-ktext').at({x: lx, y: ty, dy: '.33em'}).text(n.text)
  })
  ks.append('text.fg-ktext.fg-kmuted').at({x: kcx, y: kcy + kR + 16, textAnchor: 'middle'}).text('dashed: Antonelli show')
  R = saveR; r0 = saveR0; len = saveLen

  var sw = key.append('div.fg-swatches')
  ROLES.forEach(r => {
    var it = sw.append('div.fg-sw')
    it.append('svg').at({width: 22, height: 8}).append('path')
      .at({d: 'M1,4 C5,0.5 15,0.5 21,4 C15,7.5 5,7.5 1,4Z', fill: r.color, stroke: r.color})
    it.append('span').text(r.label)
  })
  var aS = sw.append('div.fg-ages').append('svg').at({width: 150, height: 44})
  ;[0, 25, 100].forEach((a, i) => {
    var L = len(a), y = 7 + i * 14
    aS.append('path').at({d: 'M2,' + y + 'C' + (2 + L * .2) + ',' + (y + 3) + ' ' + (2 + L * .7) + ',' + (y + 3) + ' ' + (2 + L) + ',' + y +
      'C' + (2 + L * .7) + ',' + (y - 3) + ' ' + (2 + L * .2) + ',' + (y - 3) + ' 2,' + y, fill: 'none', stroke: '#c9c9de', strokeWidth: .8})
    aS.append('text.fg-ktext.fg-kmuted').at({x: 8 + L, y, dy: '.33em'}).text(a + ' years old')
  })

  var grid = panel.append('div.fg-grid').st({gridTemplateColumns: 'repeat(' + cols + ', ' + cell + 'px)'})
  var tt = d3.select('body').selectAppend('div.tooltip.fg-tt.tooltip-hidden')
  var cells = grid.appendMany('div.fg-cell', flowers)
  cells.each(function(f){
    var svg = d3.select(this).append('svg').at({width: cell, height: cell})
    var g = svg.append('g').translate([cell / 2, cell / 2])
    drawFlower(g, f)
    svg.on('mousemove', function(){
      var m = d3.mouse(this), dx = m[0] - cell / 2, dy = m[1] - cell / 2
      var dist = Math.sqrt(dx * dx + dy * dy)
      if (dist > R + 4) return out()
      var a = Math.atan2(dy, dx) + Math.PI / 2
      if (a < 0) a += 2 * Math.PI
      over(f.petals[Math.min(f.n - 1, Math.floor(a / (2 * Math.PI) * f.n))])
    }).on('mouseleave', out)
  })
  var cap = cells.append('div.fg-cap')
  cap.append('a.fg-title').at({href: f => f.s.url || null, target: '_blank'}).text(f => shortTitle(f.s))
  cap.append('div.fg-year').text(f => f.s.year)
  cap.append('div.fg-stat').html(f => f.n + ' works' + (f.nBefore ? ' · <b>' + f.nBefore + '</b> shown before' : ''))

  var cur = null
  function over(p){
    if (cur == p) return
    cur = p
    root.classed('fg-hovering', true)
    root.selectAll('.fg-grid .fg-pw').classed('fg-on', d => d.id == p.id)
    var e = d3.event
    var t = [p.w.title || p.id]
    var html = '<div class="tt-h">' + esc(t[0]) + ' <span>' + (p.w.year_made || '') + '</span></div>' +
      '<div class="tt-a">' + esc(String(p.w.artist_display || '').split(/\s*\(/)[0]) + '</div>' +
      '<div class="tt-s"><span style="color:' + d3.color(colorOf[p.role]).darker(1) + '">' + ROLES[roleIdx[p.role]].label + '</span>' +
      (p.age != null ? ' · ' + p.age + ' yrs old in ' + esc(shortTitle(p.s)) : '') + '</div>' +
      (p.before.length ? '<div class="tt-b">shown before: ' + p.before.map(esc).join(', ') + '</div>' : '<div class="tt-b">first showing in these flowers</div>')
    var later = (seenAt[p.id] || []).slice(p.before.length + 1)
    if (later.length) html += '<div class="tt-b">again: ' + later.map(esc).join(', ') + '</div>'
    tt.classed('tooltip-hidden', false).html(html)
    var tw = tt.node().offsetWidth, x = e.pageX + 14
    if (x + tw > window.innerWidth - 8) x = e.pageX - tw - 14
    tt.st({left: Math.max(4, x) + 'px', top: e.pageY + 14 + 'px'})
  }
  function out(){
    if (!cur) return
    cur = null
    root.classed('fg-hovering', false)
    root.selectAll('.fg-grid .fg-pw.fg-on').classed('fg-on', false)
    tt.classed('tooltip-hidden', true)
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
}
