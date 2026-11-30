// style-dear-data: Lupi/Posavec Dear Data homage. One hand-drawn glyph per Full Disclosure checklist row
// (shape = medium, color = maker type, size = earlier MoMA shows, tick angle = year made), plus a postcard back key.
window.views = window.views || {}
window.views['style-dear-data'] = function(sel, data){
  var FD = '5926', works = data.works, artists = data.artists
  var showById = {}
  data.shows.forEach(s => showById[s.id] = s)
  var fdStart = showById[FD].start

  if (!document.querySelector('link[data-dd-font]')){
    var lk = document.createElement('link')
    lk.rel = 'stylesheet'; lk.setAttribute('data-dd-font', 1)
    lk.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@400;600&display=swap'
    document.head.appendChild(lk)
  }

  var MEDIA = [
    {key: 'drawing', label: 'ink on paper'},
    {key: 'print', label: 'print'},
    {key: 'image', label: 'digital image'},
    {key: 'video', label: 'video'},
    {key: 'software', label: 'software'},
    {key: 'object', label: 'object'}
  ]
  var ROLES = [
    {key: 'designer', label: 'designer', color: '#2563c9'},
    {key: 'artist', label: 'artist', color: '#e03e63'},
    {key: 'studio', label: 'studio', color: '#f08a1c'},
    {key: 'academic', label: 'lab / academic', color: '#259457'},
    {key: 'journalist', label: 'newsroom', color: '#7a45c0'},
    {key: 'scientist', label: 'scientist', color: '#0aa3b5'}
  ]
  var roleColor = {}
  ROLES.forEach(d => roleColor[d.key] = d.color)
  var INK = '#2b2a33', Y0 = 1990, Y1 = 2026

  function mediumOf(m){
    m = (m || '').toLowerCase()
    if (/on paper/.test(m)) return 'drawing'
    if (/steel|cabinet|folders/.test(m)) return 'object'
    if (/print|letterpress|lithograph|aquatint|gravure|etching/.test(m)) return 'print'
    if (/video/.test(m)) return 'video'
    if (/^digital (image|graphic|file)/.test(m) && !/interactive/.test(m)) return 'image'
    if (/software|interactive|flash|eclipse|photoshop|powerpoint/.test(m)) return 'software'
    return 'object'
  }
  var PRI = ['journalist-newsroom', 'scientist', 'academic-lab', 'studio', 'company', 'artist', 'designer']
  var ROLEKEY = {'journalist-newsroom': 'journalist', 'academic-lab': 'academic', company: 'studio'}
  function roleOf(w){
    var rs = (w.artists || []).map(k => artists[k] && artists[k].role_guess)
    var r = PRI.find(p => rs.indexOf(p) > -1) || 'designer'
    return ROLEKEY[r] || r
  }

  var rows = data.full_disclosure_checklist.map((c, i) => {
    var w = works[c.object_id] || {}
    var prior = (w.shows || []).filter(id => id != FD && (!showById[id] || !showById[id].start || showById[id].start < fdStart))
    var ym = +((c.date || '').match(/\d{4}/) || [])[0] || w.year_made
    return {i, c, w, id: c.object_id, medium: mediumOf(c.medium || w.medium), role: roleOf(w),
      prior, nPrior: prior.length, year: ym, title: w.title || c.title}
  })

  // seeded jitter so the drawing is stable across redraws
  function rng(str){
    var h = 1779033703
    for (var i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 3432918353), h = h << 13 | h >>> 19
    return function(){
      h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909)
      return ((h ^= h >>> 16) >>> 0) / 4294967296
    }
  }
  var lineOpen = d3.line().curve(d3.curveCatmullRom.alpha(.5))
  var lineClosed = d3.line().curve(d3.curveCatmullRomClosed.alpha(.5))
  // densify a polyline, wobble each point; open strokes overshoot their start like a marker
  function rough(pts, closed, seed, amp, step){
    var r = rng(seed), out = [], n = closed ? pts.length : pts.length - 1
    step = step || 5
    for (var i = 0; i < n; i++){
      var a = pts[i], b = pts[(i + 1) % pts.length]
      var len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / step))
      for (var j = 0; j < k; j++){
        var t = j / k
        out.push([a[0] + (b[0] - a[0]) * t + (r() - .5) * amp, a[1] + (b[1] - a[1]) * t + (r() - .5) * amp])
      }
    }
    if (!closed){ var e = pts[pts.length - 1]; out.push([e[0] + (r() - .5) * amp, e[1] + (r() - .5) * amp]) }
    else { out.push([out[0][0] + (r() - .2) * amp * 1.5, out[0][1] + (r() - .2) * amp * 1.5]) }
    return lineOpen(out)
  }
  function circlePts(r, n, a0, a1){
    n = n || 18; a0 = a0 || 0; a1 = a1 == null ? Math.PI * 2 : a1
    return d3.range(n).map(i => {
      var a = a0 + (a1 - a0) * i / n
      return [Math.cos(a) * r, Math.sin(a) * r]
    })
  }
  function shapePts(m, r){
    if (m == 'drawing') return circlePts(r, 18)
    if (m == 'print'){ var s = r * .86; return [[-s, -s], [s, -s], [s, s], [-s, s]] }
    if (m == 'image') return [[0, -r * 1.05], [r * 1.02, r * .78], [-r * 1.02, r * .78]]
    if (m == 'video') return [[0, -r * 1.08], [r * 1.0, 0], [0, r * 1.08], [-r * 1.0, 0]]
    if (m == 'software') return d3.range(10).map(i => {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .48 : r * 1.08
      return [Math.cos(a) * rr, Math.sin(a) * rr]
    })
    // object: a dome on a base line
    return circlePts(r, 12, Math.PI, Math.PI * 2).concat([[r, r * .35], [-r, r * .35]]).map(p => [p[0], p[1] + r * .3])
  }
  var rScale = n => (narrow ? 7 : 9) + (narrow ? 2.6 : 3.4) * n
  function yearAngle(y){ return (-75 + 150 * (Math.max(Y0, Math.min(Y1, y)) - Y0) / (Y1 - Y0)) * Math.PI / 180 }

  // draw one glyph into a <g>
  function glyph(g, d, opts){
    var r = opts.r, col = roleColor[d.role], seed = opts.seed || String(d.id)
    var pts = shapePts(d.medium, r)
    var fillPath = lineClosed(pts)
    g.append('path').at({d: fillPath, fill: 'url(#' + uid + '-hatch-' + d.role + ')', stroke: 'none'})
    g.append('path').at({d: rough(pts, true, seed, Math.max(1, r * .1), 4), fill: 'none', stroke: col,
      strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round'})
    g.append('path').at({d: rough(pts, true, seed + 'b', Math.max(1.2, r * .14), 6), fill: 'none', stroke: col,
      strokeWidth: .8, strokeOpacity: .55, strokeLinecap: 'round'})
    if (opts.year !== false && d.year){
      var a = yearAngle(d.year), ux = Math.sin(a), uy = -Math.cos(a)
      var r0 = r * (d.medium == 'software' ? 1.1 : d.medium == 'image' || d.medium == 'video' ? 1.1 : 1) + 2, r1 = r0 + 8
      g.append('path').at({d: rough([[ux * r0, uy * r0], [ux * r1, uy * r1]], false, seed + 't', .8, 3),
        fill: 'none', stroke: INK, strokeWidth: 1.6, strokeLinecap: 'round'})
    }
  }

  var uid = 'dd' + Math.floor(Math.random() * 1e6)
  sel.html('')
  var root = sel.append('div.dear-data')
  root.append('h3').text('Dear Data: Full Disclosure')

  var state = {order: 'checklist'}
  var ORDERS = [['checklist', 'checklist order'], ['year', 'year made'], ['role', 'maker'], ['prior', 'earlier shows']]
  var ctl = root.append('div.dd-controls')
  ctl.append('span').text('Order ')
  var tg = ctl.append('div.dd-toggle')
  tg.appendMany('button', ORDERS).text(d => d[1]).classed('on', d => d[0] == state.order)
    .on('click', d => {
      state.order = d[0]
      tg.selectAll('button').classed('on', e => e[0] == state.order)
      layout(true)
    })

  var W = Math.min(1000, root.node().getBoundingClientRect().width || 1000)
  var narrow = W < 640
  var pad = narrow ? 16 : 30

  // ---------- front ----------
  var front = root.append('div.dd-card')
  var fsvg = front.append('svg').at({width: W})
  var defs = fsvg.append('defs')
  ROLES.forEach(ro => {
    var p = defs.append('pattern').at({id: uid + '-hatch-' + ro.key, width: 3.2, height: 3.2})
      .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(38)')
    p.append('line').at({x1: 1, y1: 0, x2: 1, y2: 3.2, stroke: ro.color, strokeWidth: 1.5, strokeOpacity: .85})
  })
  defs.append('filter').at({id: uid + '-wob', x: '-10%', y: '-10%', width: '120%', height: '120%'}).html(
    '<feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3" result="n"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G"/>')
  var cardRect = fsvg.append('rect.dd-paper').at({x: 1, y: 1, width: W - 2})
  var gG = fsvg.append('g').at({filter: 'url(#' + uid + '-wob)'})

  var gl = gG.appendMany('g.dd-glyph', rows)
  gl.each(function(d){ glyph(d3.select(this), d, {r: rScale(d.nPrior)}) })
  gl.append('circle').at({r: d => rScale(d.nPrior) + 8, fill: 'transparent'})

  var tt = d3.select('body').selectAll('.dd-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip dd-tt tooltip-hidden').merge(tt)
  function nameOf(k){ return artists[k] ? artists[k].name : k }
  gl.on('mouseover', function(d){
    gl.classed('dd-dim', e => e != d)
    var makers = (d.w.artists || []).map(nameOf).filter(Boolean)
    var shown = d.prior.map(id => showById[id]).filter(Boolean)
      .map(s => '<div class="dd-s">' + (s.year || '') + ' ' + s.title + '</div>').join('')
    tt.html('<b>' + d.title + '</b>' +
      '<div>' + makers.slice(0, 4).join(', ') + (makers.length > 4 ? ' +' + (makers.length - 4) : '') + '</div>' +
      '<div class="dd-m">' + (d.c.date || '') + ' · ' + (d.c.medium || '').slice(0, 90) + '</div>' +
      '<div class="dd-m">' + ROLES.find(r => r.key == d.role).label + (d.c.lender && !/Museum of Modern Art/.test(d.c.lender) ? ' · lent by ' + d.c.lender : '') + '</div>' +
      (shown ? '<div class="dd-h">earlier MoMA shows</div>' + shown : '<div class="dd-h">no earlier MoMA shows</div>'))
      .classed('tooltip-hidden', false)
    moveTT()
  })
  .on('mousemove', moveTT)
  .on('mouseout', () => { gl.classed('dd-dim', false); tt.classed('tooltip-hidden', true) })
  .on('click', d => { if (d.w.url) window.open(d.w.url, '_blank', 'noopener') })
  gl.style('cursor', d => d.w.url ? 'pointer' : 'default')
  function moveTT(){
    var e = d3.event, n = tt.node(), tw = n.offsetWidth
    var x = e.pageX + 14
    if (x + tw > window.pageXOffset + document.documentElement.clientWidth - 8) x = e.pageX - tw - 14
    tt.st({left: Math.max(8, x) + 'px', top: (e.pageY + 14) + 'px'})
  }

  var roleIdx = {}
  ROLES.forEach((r, i) => roleIdx[r.key] = i)
  var sorters = {
    checklist: (a, b) => a.i - b.i,
    year: (a, b) => (a.year || 9999) - (b.year || 9999) || a.i - b.i,
    role: (a, b) => roleIdx[a.role] - roleIdx[b.role] || a.i - b.i,
    prior: (a, b) => b.nPrior - a.nPrior || a.i - b.i
  }
  var gap = narrow ? 12 : 20
  function layout(animate){
    var sorted = rows.slice().sort(sorters[state.order])
    var x = pad, y = pad, rowMax = 0, line = []
    function flush(){
      line.forEach(d => d.py = y + rowMax + 10)
      y += rowMax * 2 + 26; x = pad; line = []; rowMax = 0
    }
    sorted.forEach(d => {
      var r = rScale(d.nPrior), w = r * 2 + gap
      if (x + w > W - pad && line.length) flush()
      d.px = x + r + gap / 2; x += w
      rowMax = Math.max(rowMax, r); line.push(d)
    })
    flush()
    var H = y + pad - 12
    fsvg.at({height: H}); cardRect.at({height: H - 2})
    ;(animate ? gl.transition().duration(700).delay((d, i) => d.i * 4) : gl).translate(d => [d.px, d.py])
  }
  layout(false)

  // ---------- back ----------
  var back = root.append('div.dd-card.dd-back')
  var keyW = narrow ? W : Math.round(W * .62)
  var bsvg = back.append('svg').at({width: W})
  var bRect = bsvg.append('rect.dd-paper').at({x: 1, y: 1, width: W - 2})
  var kg = bsvg.append('g').at({filter: 'url(#' + uid + '-wob)'})
  var cy = pad + 4
  function head(t){
    kg.append('text.dd-hand.dd-head').at({x: pad, y: cy}).text(t)
    kg.append('path').at({d: rough([[pad, cy + 5], [pad + t.length * 7.4, cy + 6]], false, t, 1.2, 8),
      stroke: INK, strokeWidth: 1, fill: 'none', strokeOpacity: .6})
    cy += 30
  }
  function count(f){ return rows.filter(f).length }

  // shape
  head('shape = medium')
  var colW = (keyW - pad * 2) / (narrow ? 2 : 3)
  MEDIA.forEach((m, i) => {
    var cx = pad + 14 + (i % (narrow ? 2 : 3)) * colW, yy = cy + Math.floor(i / (narrow ? 2 : 3)) * 34
    var g = kg.append('g').translate([cx, yy])
    var pts = shapePts(m.key, 10)
    g.append('path').at({d: rough(pts, true, m.key, 1.2, 4), fill: 'none', stroke: INK, strokeWidth: 1.5, strokeLinecap: 'round'})
    g.append('text.dd-hand').at({x: 18, y: 5}).text(m.label + ' ' + count(d => d.medium == m.key))
  })
  cy += Math.ceil(MEDIA.length / (narrow ? 2 : 3)) * 34 + 14

  // color
  head('color = who made it')
  ROLES.forEach((ro, i) => {
    var n = count(d => d.role == ro.key)
    var cx = pad + 14 + (i % (narrow ? 2 : 3)) * colW, yy = cy + Math.floor(i / (narrow ? 2 : 3)) * 30
    var g = kg.append('g').translate([cx, yy])
    glyph(g, {id: ro.key, role: ro.key, medium: 'drawing'}, {r: 8, year: false})
    g.append('text.dd-hand').at({x: 18, y: 5, fill: n ? INK : '#9a97a0'}).text(ro.label + ' ' + n)
  })
  cy += Math.ceil(ROLES.length / (narrow ? 2 : 3)) * 30 + 14

  // size
  head('size = earlier MoMA shows')
  var sx = pad + 8
  ;[0, 1, 2, 3, 4, 6].forEach(n => {
    var r = rScale(n), g = kg.append('g').translate([sx + r, cy + 14])
    g.append('path').at({d: rough(circlePts(r, 18), true, 's' + n, 1.2, 4), fill: 'none', stroke: INK, strokeWidth: 1.4})
    g.append('text.dd-hand').at({y: r + 18, textAnchor: 'middle'}).text(n)
    g.append('text.dd-hand.dd-small').at({y: r + 32, textAnchor: 'middle', fill: '#6c6975'}).text(count(d => d.nPrior == n))
    sx += r * 2 + (narrow ? 14 : 24)
  })
  kg.append('text.dd-hand.dd-small').at({x: sx, y: cy + 50, fill: '#6c6975'}).text('works')
  cy += 14 + rScale(6) + 46

  // tick
  head('tick = year made')
  var ar = 30, acx = pad + 50, acy = cy + 38
  var tg2 = kg.append('g').translate([acx, acy])
  tg2.append('path').at({d: rough(circlePts(ar * .45, 18), true, 'tk', 1, 4), fill: 'none', stroke: INK, strokeWidth: 1.3})
  tg2.append('path').at({d: rough(circlePts(ar, 16, Math.PI * 1.083, Math.PI * 1.917).concat([[Math.cos(Math.PI * 1.917) * ar, Math.sin(Math.PI * 1.917) * ar]]), false, 'arc', .8, 5),
    fill: 'none', stroke: INK, strokeWidth: .8, strokeDasharray: '2 3', strokeOpacity: .7})
  ;[1990, 2000, 2010, 2020, 2026].forEach(y => {
    var a = yearAngle(y), ux = Math.sin(a), uy = -Math.cos(a)
    tg2.append('path').at({d: rough([[ux * ar * .55, uy * ar * .55], [ux * (ar * .55 + 8), uy * (ar * .55 + 8)]], false, 'y' + y, .6, 3),
      stroke: INK, strokeWidth: 1.5, strokeLinecap: 'round', fill: 'none'})
    tg2.append('text.dd-hand.dd-small').at({x: ux * (ar + 10), y: uy * (ar + 10) + 4,
      textAnchor: ux < -.3 ? 'end' : ux > .3 ? 'start' : 'middle'}).text(y == 2026 ? '2026' : y + 's')
  })
  // year histogram along a baseline
  var hx = d3.scaleLinear().domain([Y0, Y1 + 1]).range([acx + ar + 80, keyW - pad - 10])
  if (hx.range()[1] - hx.range()[0] > 120){
    var byYear = d3.nest().key(d => d.year).entries(rows)
    byYear.forEach(e => {
      e.values.forEach((d, j) => {
        kg.append('path').at({d: rough([[hx(+e.key) + 1, acy + 8 - j * 3.2], [hx(+e.key) + hx(Y0 + 1) - hx(Y0) - 1, acy + 8 - j * 3.2]], false, d.id + 'h', .6, 3),
          stroke: roleColor[d.role], strokeWidth: 1.8, strokeLinecap: 'round', fill: 'none'})
      })
    })
    kg.append('path').at({d: rough([[hx(Y0), acy + 12], [hx(Y1 + 1), acy + 12]], false, 'base', .8, 8), stroke: INK, strokeWidth: 1, fill: 'none'})
    ;(narrow ? [1990, 2000, 2010, 2020] : [1990, 2000, 2010, 2020, 2026]).forEach(y => kg.append('text.dd-hand.dd-small')
      .at({x: hx(y + .5), y: acy + 28, textAnchor: 'middle'}).text(y))
  }
  cy = acy + 44

  // address side: divider, stamp, address lines
  var ax0, ay0
  if (narrow){
    kg.append('path').at({d: rough([[pad, cy], [W - pad, cy + 1]], false, 'div', 1.5, 10), stroke: INK, strokeWidth: 1.2, fill: 'none'})
    ax0 = pad; ay0 = cy + 24
  } else {
    kg.append('path').at({d: rough([[keyW, pad], [keyW + 1, cy - 10]], false, 'div', 1.5, 10), stroke: INK, strokeWidth: 1.2, fill: 'none'})
    ax0 = keyW + 28; ay0 = pad
  }
  var stW = 74, stH = 88, stX = W - pad - stW
  var st = kg.append('g').translate([stX, ay0])
  st.append('path').at({d: rough([[0, 0], [stW, 0], [stW, stH], [0, stH]], true, 'stamp', 1.4, 6), fill: 'none', stroke: '#e03e63', strokeWidth: 1.4})
  st.append('text.dd-hand.dd-big').at({x: stW / 2, y: 50, textAnchor: 'middle', fill: '#e03e63'}).text(rows.length)
  st.append('text.dd-hand.dd-small').at({x: stW / 2, y: 70, textAnchor: 'middle', fill: '#e03e63'}).text('works')
  var fd = showById[FD]
  var lines = ['Full Disclosure', 'MoMA', 'Sept 27, 2026 – June 13, 2027', (fd.curators || []).join(', ')]
  var lw = W - pad - ax0
  lines.forEach((t, i) => {
    var ly = ay0 + stH + 38 + i * 34
    kg.append('text.dd-hand').at({x: ax0 + 6, y: ly - 6}).text(t)
    kg.append('path').at({d: rough([[ax0, ly], [ax0 + lw, ly + .5]], false, 'ad' + i, 1, 10), stroke: INK, strokeWidth: .9, strokeOpacity: .55, fill: 'none'})
  })
  var BH = Math.max(cy, ay0 + stH + 38 + (lines.length - 1) * 34) + pad
  bsvg.at({height: BH}); bRect.at({height: BH - 2})
}
