// style-dear-data: after Giorgia Lupi & Stefanie Posavec, Dear Data (2014–15). A hand-drawn postcard of
// Full Disclosure's works: each work is a flower (shape = medium, color = maker, petals = checklist rows,
// filled = MoMA's own, hollow = borrowed) on an arc from the year it was made to the day MoMA acquired it.
// Beads below the line are the work's earlier MoMA shows. The back of the card is the legend.
window.views = window.views || {}
window.views['style-dear-data'] = function(sel, data){
  var FD = '5926', works = data.works || {}, artists = data.artists || {}
  var showById = {}
  ;(data.shows || []).forEach(s => showById[s.id] = s)
  var fd = showById[FD] || {start: '2026-09-27', curators: []}
  var checklist = data.full_disclosure_checklist || []
  if (!checklist.length) return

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
    {key: 'designer', label: 'designer', color: '#2a5db0'},
    {key: 'artist', label: 'artist', color: '#e0457b'},
    {key: 'studio', label: 'studio', color: '#f0901a'},
    {key: 'academic', label: 'lab / academic', color: '#2e9c5a'},
    {key: 'journalist', label: 'newsroom', color: '#7b4fc4'},
    {key: 'scientist', label: 'scientist', color: '#10a2b6'}
  ]
  var roleColor = {}
  ROLES.forEach(d => roleColor[d.key] = d.color)
  var INK = '#2b2a33', PAPER = '#fdfbf5', RED = '#e0457b'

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
  var ROLEKEY = {'journalist-newsroom': 'journalist', 'academic-lab': 'academic', company: 'studio'}
  function roleOf(w){
    var rs = (w.artists || []).map(k => artists[k] && artists[k].role_guess).filter(Boolean)
    var r = rs.indexOf('journalist-newsroom') > -1 ? 'journalist-newsroom' : rs[0] || 'designer'
    r = ROLEKEY[r] || r
    return roleColor[r] ? r : 'designer'
  }
  function yearFrac(s){
    // "2008-05-22" → 2008.39; "2008 (…)" → 2008.5
    s = String(s || '')
    var m = s.match(/^(\d{4})-(\d\d)-(\d\d)/)
    if (m) return +m[1] + ((+m[2] - 1) * 30.4 + +m[3]) / 366
    m = s.match(/\d{4}/)
    return m ? +m[0] + .5 : null
  }
  function isDay(s){ return /^\d{4}-\d\d-\d\d/.test(s || '') }
  var fmtDay = d3.timeFormat('%b %-d, %Y')
  function day(s){ return fmtDay(new Date(s.slice(0, 10) + 'T12:00')) }
  function isLent(c){ return c.lender && !/Museum of Modern Art/i.test(c.lender) }
  var fdT = yearFrac(fd.start) || 2026.74

  // ---------- one record per work: series rows lent by Domestic Data Streamers join Synthetic Memories ----------
  var synth = checklist.find(c => (works[c.object_id] || {}).title == 'Synthetic Memories' || /^synthetic memories/i.test(c.title || ''))
  var groups = {}, order = []
  checklist.forEach((c, i) => {
    var key = c.object_id || 'row' + i
    if (synth && /^x-i-remember/.test(key)) key = synth.object_id
    if (!groups[key]) groups[key] = {rows: [], first: i}, order.push(key)
    groups[key].rows.push(c)
  })
  var G = order.map(k => {
    var g = groups[k], w = works[k] || works[g.rows[0].object_id] || {}
    var c0 = g.rows.find(c => !isLent(c)) || g.rows[0]
    var made = +((c0.date || '').match(/\d{4}/) || [])[0] || w.year_made || null
    var owned = g.rows.some(c => !isLent(c)) && (w.date_acquired || w.year_acquired)
    var acq = owned ? (yearFrac(w.date_acquired) || (w.year_acquired ? w.year_acquired + .5 : null)) : null
    var prior = (w.shows || []).filter(id => id != FD && showById[id] && (!showById[id].start || showById[id].start < (fd.start || '2026-09')))
    prior = prior.filter((id, i) => prior.indexOf(id) == i)
    return {id: k, w, rows: g.rows, first: g.first, title: w.title || c0.title, made, acq,
      lent: !acq, nLent: g.rows.filter(isLent).length, nOwn: g.rows.filter(c => !isLent(c)).length,
      acqYear: acq ? Math.floor(acq) : null, acqDate: w.date_acquired,
      medium: mediumOf(c0.medium || w.medium), role: roleOf(w), prior}
  }).filter(g => g.made)
  G.sort((a, b) => a.made - b.made || a.first - b.first)

  // acquisition hauls: years when MoMA took in 3+ of these works at once
  var hauls = d3.nest().key(g => g.acqYear).entries(G.filter(g => g.acqYear))
    .filter(e => e.values.length >= 3).sort((a, b) => b.values.length - a.values.length).slice(0, 2)
    .sort((a, b) => a.key - b.key)

  // ---------- hand-drawn line helpers ----------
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
    else out.push([out[0][0] + (r() - .2) * amp * 1.5, out[0][1] + (r() - .2) * amp * 1.5])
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
    if (m == 'drawing') return circlePts(r, 16)
    if (m == 'print'){ var s = r * .86; return [[-s, -s], [s, -s], [s, s], [-s, s]] }
    if (m == 'image') return [[0, -r * 1.1], [r * 1.05, r * .8], [-r * 1.05, r * .8]]
    if (m == 'video') return [[0, -r * 1.15], [r * 1.05, 0], [0, r * 1.15], [-r * 1.05, 0]]
    if (m == 'software') return d3.range(10).map(i => {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .5 : r * 1.15
      return [Math.cos(a) * rr, Math.sin(a) * rr]
    })
    return circlePts(r, 12, Math.PI, Math.PI * 2).concat([[r, r * .4], [-r, r * .4]]).map(p => [p[0], p[1] + r * .3])
  }

  // ---------- page ----------
  var uid = 'dd' + Math.floor(Math.random() * 1e6)
  sel.html('')
  var root = sel.append('div.dear-data')
  root.append('h3').text(hauls.length == 2
    ? 'Full Disclosure arrived in two hauls: ' + hauls[0].key + ' and ' + hauls[1].key
    : 'Dear Data: Full Disclosure')
  root.append('div.dd-credit').text('after Giorgia Lupi & Stefanie Posavec, Dear Data, 2014–15')

  var W = Math.min(1000, root.node().getBoundingClientRect().width || 1000)
  var narrow = W < 640
  var pad = narrow ? 14 : 30
  var R = narrow ? 4.2 : 7.2, PET = narrow ? 3.6 : 6, BEAD = narrow ? 2.4 : 3.8
  var Y0 = 1992, Y1 = 2027.2
  var x = d3.scaleLinear().domain([Y0, Y1]).range([pad + 6, W - pad - 6])
  var upH = narrow ? 230 : 330
  var axisY = pad + 26 + upH

  // ---------- front ----------
  var front = root.append('div.dd-card')
  var fsvg = front.append('svg').at({width: W})
  var defs = fsvg.append('defs')
  ROLES.forEach(ro => {
    var p = defs.append('pattern').at({id: uid + '-hatch-' + ro.key, width: 3, height: 3})
      .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(38)')
    p.append('line').at({x1: 1, y1: 0, x2: 1, y2: 3, stroke: ro.color, strokeWidth: 1.4, strokeOpacity: .8})
  })
  defs.append('filter').at({id: uid + '-wob', x: '-5%', y: '-5%', width: '110%', height: '110%'}).html(
    '<feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves="2" seed="3" result="n"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="n" scale="1.4" xChannelSelector="R" yChannelSelector="G"/>')
  var cardRect = fsvg.append('rect.dd-paper').at({x: 1, y: 1, width: W - 2})
  var art = fsvg.append('g').at({filter: 'url(#' + uid + '-wob)'})
  var gAxis = art.append('g'), gArcs = art.append('g'), gThreads = art.append('g'), gBeads = art.append('g'),
    gGlyph = art.append('g'), gLab = art.append('g')

  // arc endpoints: made at mid-year, nudged apart within a year; landing on the acquisition date
  var madeCount = {}
  G.forEach(g => {
    var k = g.made, n = madeCount[k] = (madeCount[k] || 0) + 1
    var same = G.filter(h => h.made == k).length
    g.t0 = k + .5 + (same > 1 ? ((n - 1) / (same - 1) - .5) * .8 : 0)
    var s0 = g.prior.length && showById[g.prior[0]]
    g.t1 = g.acq || (s0 ? (s0.year || +String(s0.start).slice(0, 4)) + .5 : fdT)
    g.x0 = x(g.t0); g.x1 = x(g.t1)
    if (g.x1 - g.x0 < 9) g.x0 = g.x1 - 9
    g.h = Math.min(upH - 20, Math.max(narrow ? 16 : 22, (g.x1 - g.x0) * (narrow ? 1.05 : .62)))
    g.ax = (g.x0 + g.x1) / 2; g.ay = axisY - g.h
    g.x = g.ax; g.y = g.ay
  })
  // freeze flower positions: pull each toward its arc's top, keep flowers apart
  var sim = d3.forceSimulation(G)
    .force('x', d3.forceX(g => g.ax).strength(.6))
    .force('y', d3.forceY(g => g.ay).strength(.6))
    .force('c', d3.forceCollide(g => R + PET + 2.5).strength(1))
    .stop()
  for (var i = 0; i < 260; i++) sim.tick()
  G.forEach(g => { g.y = Math.min(g.y, axisY - R - PET - 4); g.x = Math.max(pad + 10, Math.min(W - pad - 10, g.x)) })

  function arcPts(g){
    return d3.range(17).map(i => {
      var t = i / 16
      return [g.x0 + (g.x1 - g.x0) * t, axisY - g.h * Math.sin(Math.PI * t)]
    })
  }
  var arcs = gArcs.appendMany('path.dd-arc', G).at({
    d: g => rough(arcPts(g), false, g.id + 'a', .9, 6), fill: 'none',
    stroke: g => roleColor[g.role], strokeWidth: 1.5, strokeLinecap: 'round',
    strokeDasharray: g => g.lent ? '3 4' : null
  })
  var threads = gArcs.appendMany('path', G.filter(g => Math.hypot(g.x - g.ax, g.y - g.ay) > 4)).at({
    d: g => rough([[g.ax, g.ay], [g.x, g.y]], false, g.id + 'th', .5, 4), fill: 'none',
    stroke: g => roleColor[g.role], strokeWidth: .8, strokeOpacity: .7
  })
  gArcs.appendMany('path', G.filter(g => !g.lent)).at({
    d: g => rough(circlePts(narrow ? 2 : 2.8, 8).map(p => [p[0] + g.x1, p[1] + axisY]), true, g.id + 'l', .5, 2),
    fill: g => roleColor[g.role], stroke: 'none'
  })

  // axis
  gAxis.append('path').at({d: rough([[x(Y0), axisY], [x(Y1), axisY]], false, 'axis', 1.1, 14),
    stroke: INK, strokeWidth: 1.3, fill: 'none'})
  var decades = narrow ? [1995, 2005, 2015, 2025] : d3.range(1995, 2027, 5)
  d3.range(1993, 2027).forEach(y => gAxis.append('path').at({
    d: rough([[x(y), axisY - (y % 5 ? 2 : 4)], [x(y), axisY + (y % 5 ? 2 : 4)]], false, 'tk' + y, .4, 2),
    stroke: INK, strokeWidth: y % 5 ? .6 : 1.1, fill: 'none', strokeOpacity: y % 5 ? .5 : 1}))
  decades.forEach(y => gAxis.append('text.dd-hand.dd-small')
    .at({x: x(y), y: axisY + 18, textAnchor: 'middle'}).text(y))
  var fdx = x(fdT)
  gAxis.append('path').at({d: rough([[fdx, pad + 14], [fdx, axisY + 4]], false, 'fd', .8, 10),
    stroke: RED, strokeWidth: 1, fill: 'none', strokeDasharray: '2 4'})

  // beads: one per earlier MoMA show, stacked below the axis, a column per show
  var shCols = {}
  G.forEach(g => g.prior.forEach(id => {
    if (!shCols[id]) shCols[id] = {id, s: showById[id], gs: []}
    shCols[id].gs.push(g)
  }))
  var cols = Object.keys(shCols).map(k => shCols[k]).sort((a, b) => (a.s.start || '') < (b.s.start || '') ? -1 : 1)
  var beadTop = axisY + 32, step = BEAD * 2 + (narrow ? 1.2 : 2)
  d3.nest().key(c => c.s.year).entries(cols).forEach(e => e.values.forEach((c, j) => {
    var n = e.values.length
    c.x = x(+e.key + .5) + (j - (n - 1) / 2) * (BEAD * 2 + (narrow ? 1.5 : 3))
  }))
  var beads = []
  cols.forEach(c => {
    c.gs.sort((a, b) => a.made - b.made)
    c.gs.forEach((g, j) => beads.push({g, c, x: c.x, y: beadTop + j * step}))
    c.bottom = beadTop + (c.gs.length - 1) * step + BEAD
  })
  G.forEach(g => g.beads = beads.filter(b => b.g == g).sort((a, b) => a.x - b.x))
  var beadSel = gBeads.appendMany('g.dd-bead', beads).translate(b => [b.x, b.y])
  beadSel.append('path').at({
    d: b => rough(circlePts(BEAD, 9), true, b.g.id + b.c.id, .6, 2),
    fill: b => roleColor[b.g.role], stroke: INK, strokeWidth: .5, strokeOpacity: .6
  })
  beadSel.append('circle').at({r: BEAD + 2, fill: 'transparent'})
  // a work's beads joined by a thread from its landing to Full Disclosure, shown on hover
  var beadThreads = gThreads.appendMany('path.dd-thread', G.filter(g => g.beads.length)).at({
    d: g => rough([[g.x1, axisY]].concat(g.beads.map(b => [b.x, b.y])).concat([[fdx, axisY]]), false, g.id + 'bt', .6, 6),
    fill: 'none', stroke: g => roleColor[g.role], strokeWidth: 1.4, strokeLinecap: 'round'
  })

  // flowers
  function flower(g, d, r, pet){
    var col = roleColor[d.role], seed = String(d.id), pts = shapePts(d.medium, r)
    var own = d.rowsOwn != null ? d.rowsOwn : d.nOwn, lent = d.rowsLent != null ? d.rowsLent : d.nLent
    var n = own + lent, rOut = r * 1.18 + 1.5
    d3.range(n).forEach(i => {
      var a = -Math.PI / 2 + i * 2 * Math.PI / n, ux = Math.cos(a), uy = Math.sin(a)
      var p0 = [ux * rOut, uy * rOut], p1 = [ux * (rOut + pet), uy * (rOut + pet)]
      g.append('path').at({d: rough([p0, p1], false, seed + 'p' + i, .5, 3), stroke: col, strokeWidth: 1.1, fill: 'none', strokeLinecap: 'round'})
      g.append('circle').at({cx: p1[0] + ux * 1.2, cy: p1[1] + uy * 1.2, r: narrow ? 1.1 : 1.5,
        fill: i < own ? col : PAPER, stroke: col, strokeWidth: .9})
    })
    g.append('path').at({d: lineClosed(pts), fill: 'url(#' + uid + '-hatch-' + d.role + ')', stroke: 'none'})
    g.append('path').at({d: rough(pts, true, seed, Math.max(.8, r * .1), 3), fill: 'none', stroke: col,
      strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round'})
  }
  var gl = gGlyph.appendMany('g.dd-glyph', G).translate(g => [g.x, g.y])
  gl.each(function(g){ flower(d3.select(this), g, R, PET) })
  gl.append('circle').at({r: R + PET + 4, fill: 'transparent'})

  // ---------- labels, placed after positions are frozen ----------
  var M = R * 1.18 + PET + 6
  var baseBoxes = G.map(g => ({x0: g.x - M, x1: g.x + M, y0: g.y - M, y1: g.y + M}))
  baseBoxes.push({x0: 0, x1: W, y0: axisY - 4, y1: axisY + 24})
  baseBoxes.push({x0: x(fdT) - 3, x1: x(fdT) + 3, y0: pad + 12, y1: axisY})
  function textW(t, cls){
    var n = gLab.append('text').attr('class', 'dd-hand ' + (cls || '')).text(t), w = n.node().getComputedTextLength()
    n.remove(); return w || t.length * 7
  }
  function short(t, n){
    var parts = String(t || '').split(/\s\(/)[0].split(': ')
    t = parts.length > 1 && (parts[0].length < 8 || /^(gallery|inbox|projects)\b/i.test(parts[0])) ? parts[1] : parts[0]
    return t.length > n ? t.slice(0, n - 1).trim() + '…' : t
  }

  function drawLabels(){
    gLab.selectAll('*').remove()
    var boxes = baseBoxes.slice()
    function hits(b){ return boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) }
    // Full Disclosure marker at the top of its dashed line
    var ft = 'Full Disclosure', fw = textW(ft, 'dd-small')
    gLab.append('text.dd-hand.dd-small.dd-halo').at({x: fdx + 3, y: pad + 8, textAnchor: 'end', fill: RED}).text(ft)
    boxes.push({x0: fdx + 3 - fw, x1: fdx + 3, y0: pad - 6, y1: pad + 12})
    // hauls: written above the bundle of arcs that land together, with a leader to the landing
    hauls.forEach(e => {
      var gs = e.values, lx = d3.mean(gs, g => g.x1)
      var days = d3.nest().key(g => isDay(g.acqDate) ? g.acqDate.slice(0, 10) : '').entries(gs)
      var t1 = gs.length + ' works acquired', t2 = days.length == 1 && days[0].key ? day(days[0].key) : 'in ' + e.key
      var cnt = {}, nPrior = gs.filter(g => g.prior.length).length
      gs.forEach(g => g.prior.forEach(id => cnt[id] = (cnt[id] || 0) + 1))
      var topId = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0]
      var t3 = !nPrior ? ['none in a MoMA show before']
        : cnt[topId] == gs.length ? ['all ' + gs.length + ' were in', short(showById[topId].title, 30)]
        : [nPrior + ' of ' + gs.length + ' shown before']
      var w = d3.max([textW(t1), textW(t2, 'dd-bold')].concat(t3.map(t => textW(t, 'dd-small'))))
      var bh = 44 + t3.length * 16, top = d3.min(gs, g => g.y) - R - PET - 8
      var cx = Math.max(pad + w / 2 + 4, Math.min(W - pad - w / 2 - 4, lx))
      var b = {x0: cx - w / 2 - 3, x1: cx + w / 2 + 3, y0: top - bh, y1: top}
      for (var k = 0; k < 60 && hits(b); k++){
        // try sideways first, then up
        var dx = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 10, b2 = {x0: b.x0 + dx, x1: b.x1 + dx, y0: b.y0, y1: b.y1}
        if (k < 12 && b2.x0 > pad && b2.x1 < W - pad && !hits(b2)){ b = b2; break }
        if (k >= 12) b.y0 -= 5, b.y1 -= 5
      }
      boxes.push(b)
      var mx = (b.x0 + b.x1) / 2
      var lg = gLab.append('g.dd-haul').datum(e)
      lg.append('path').at({d: rough([[mx, b.y1 + 1], [lx, axisY - 8]], false, 'hl' + e.key, .6, 8),
        stroke: INK, strokeWidth: .8, fill: 'none', strokeOpacity: .55, strokeDasharray: '1 3'})
      var ty = b.y0 + 15
      lg.append('text.dd-hand.dd-halo').at({x: mx, y: ty, textAnchor: 'middle'}).text(t1)
      lg.append('text.dd-hand.dd-halo.dd-bold').at({x: mx, y: ty += 20, textAnchor: 'middle'}).text(t2)
      t3.forEach(t => lg.append('text.dd-hand.dd-halo.dd-small').at({x: mx, y: ty += 16, textAnchor: 'middle', fill: '#6b6875'}).text(t))
    })
    // the Dear Data postcards themselves are one of the flowers
    G.filter(g => /^dear data$/i.test(g.title || '')).forEach(g => {
      var t = g.title, w = textW(t, 'dd-small'), o = M + 3
      var spots = [[g.x + o, g.y + 5, 'start'], [g.x - o, g.y + 5, 'end'], [g.x, g.y - o - 2, 'middle'], [g.x, g.y + o + 12, 'middle']]
      spots.some(p => {
        var x0 = p[2] == 'start' ? p[0] : p[2] == 'end' ? p[0] - w : p[0] - w / 2
        var bb = {x0: x0 - 2, x1: x0 + w + 2, y0: p[1] - 13, y1: p[1] + 3}
        if (hits(bb) || bb.x0 < pad || bb.x1 > W - pad) return false
        boxes.push(bb)
        gLab.append('text.dd-hand.dd-small.dd-halo.dd-bold').at({x: p[0], y: p[1], textAnchor: p[2], fill: roleColor[g.role]}).text(t)
        return true
      })
    })
    // show columns: short names in rows below the beads, leader from each column
    var labRowY = d3.max(cols, c => c.bottom) || beadTop
    var rows = [], LH = narrow ? 18 : 19, maxRows = narrow ? 6 : 6
    var cand = cols.slice().sort((a, b) => b.gs.length - a.gs.length || (a.s.start < b.s.start ? -1 : 1))
    cols.forEach(c => c.lab = null)
    cand.forEach(c => {
      var n = narrow ? 17 : 28, t = short(c.s.title, n * 2), ts = [t]
      if (t.length > n){
        var sp = t.split(' '), best = null
        for (var q = 1; q < sp.length; q++){
          var a = sp.slice(0, q).join(' '), z = sp.slice(q).join(' '), m = Math.max(a.length, z.length)
          if (!best || m < best[0]) best = [m, a, z]
        }
        if (best) ts = [best[1], best[2]]
      }
      var w = d3.max(ts, s => textW(s, 'dd-small')), nl = ts.length
      var lx0 = Math.max(pad + 4, Math.min(W - pad - 4 - w, c.x - w / 2))
      for (var r = 0; r + nl <= maxRows; r++){
        var free = d3.range(r, r + nl).every(q => (rows[q] || []).every(o => lx0 > o[1] + 8 || lx0 + w < o[0] - 8))
        var clear = d3.range(r).every(q => (rows[q] || []).every(o => c.x < o[0] - 3 || c.x > o[1] + 3))
        if (free && clear){
          d3.range(r, r + nl).forEach(q => (rows[q] = rows[q] || []).push([lx0, lx0 + w]))
          c.lab = {ts, w, x: lx0, r}; break
        }
      }
    })
    cols.filter(c => c.lab).forEach(c => {
      var ly = labRowY + 20 + c.lab.r * LH
      var lg = gLab.append('g.dd-show').datum(c)
      lg.append('path').at({d: rough([[c.x, c.bottom + 3], [c.x, ly - 12]], false, 'sl' + c.id, .4, 5),
        stroke: INK, strokeWidth: .7, strokeOpacity: .45, fill: 'none'})
      c.lab.ts.forEach((t, q) => lg.append('text.dd-hand.dd-small').at({x: c.lab.x, y: ly + q * LH}).text(t))
      lg.append('rect').at({x: c.lab.x - 2, y: ly - 13, width: c.lab.w + 4, height: 17 + (c.lab.ts.length - 1) * LH, fill: 'transparent'})
    })
    var nRows = d3.max(cols.filter(c => c.lab), c => c.lab.r + c.lab.ts.length) || 0
    var H = labRowY + 20 + Math.max(0, nRows - 1) * LH + pad
    fsvg.at({height: H}); cardRect.at({height: H - 2})
    hookHover()
  }

  // ---------- hover ----------
  var tt = d3.select('body').selectAll('.dd-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip dd-tt tooltip-hidden').merge(tt)
  function nameOf(k){ return artists[k] ? artists[k].name : '' }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function focus(set){
    var on = g => !set || set.indexOf(g) > -1
    gl.classed('dd-dim', g => !on(g))
    arcs.classed('dd-dim', g => !on(g))
    threads.classed('dd-dim', g => !on(g))
    beadSel.classed('dd-dim', b => !on(b.g))
    beadThreads.classed('dd-on', g => !!set && set.length == 1 && on(g))
  }
  function moveTT(){
    var e = d3.event, n = tt.node(), tw = n.offsetWidth
    var xx = e.pageX + 14
    if (xx + tw > window.pageXOffset + document.documentElement.clientWidth - 8) xx = e.pageX - tw - 14
    tt.st({left: Math.max(8, xx) + 'px', top: (e.pageY + 14) + 'px'})
  }
  function showWork(g){
    focus([g])
    var makers = (g.w.artists || []).map(nameOf).filter(Boolean)
    var shown = g.prior.map(id => showById[id]).map(s => '<div class="dd-s">' + (s.year || '') + ' · ' + esc(s.title) + '</div>').join('')
    var acq = g.lent ? 'lent to Full Disclosure' : 'acquired ' + (isDay(g.acqDate) ? day(g.acqDate) : g.acqYear)
    tt.html('<b>' + esc(g.title) + '</b>' +
      '<div>' + esc(makers.slice(0, 4).join(', ')) + (makers.length > 4 ? ' +' + (makers.length - 4) : '') + '</div>' +
      '<div class="dd-m">made ' + g.made + ' · ' + acq + '</div>' +
      '<div class="dd-m">' + g.rows.length + ' checklist row' + (g.rows.length > 1 ? 's' : '') + (g.nLent && g.nOwn ? ', ' + g.nLent + ' lent' : '') + '</div>' +
      (shown ? '<div class="dd-h">earlier MoMA shows</div>' + shown : '<div class="dd-h">no earlier MoMA show</div>'))
      .classed('tooltip-hidden', false)
    moveTT()
  }
  function off(){ focus(null); tt.classed('tooltip-hidden', true) }
  function hookHover(){
    gl.on('mouseover', showWork).on('mousemove', moveTT).on('mouseout', off)
      .on('click', g => { if (g.w.url) window.open(g.w.url, '_blank', 'noopener') })
      .style('cursor', g => g.w.url ? 'pointer' : 'default')
    beadSel.on('mouseover', b => showWork(b.g)).on('mousemove', moveTT).on('mouseout', off)
    gLab.selectAll('.dd-show').on('mouseover', c => {
      focus(c.gs)
      tt.html('<b>' + esc(c.s.title) + '</b><div class="dd-m">' + (c.s.year || '') + '</div><div class="dd-h">' + c.gs.length + ' of these works</div>' +
        c.gs.map(g => '<div class="dd-s">' + esc(g.title) + '</div>').join('')).classed('tooltip-hidden', false)
      moveTT()
    }).on('mousemove', moveTT).on('mouseout', off)
    gLab.selectAll('.dd-haul').on('mouseover', e => focus(e.values)).on('mouseout', off)
  }

  // ---------- back: the key and the address ----------
  var back = root.append('div.dd-card.dd-back')
  var keyW = narrow ? W : Math.round(W * .6)
  var bsvg = back.append('svg').at({width: W})
  var bRect = bsvg.append('rect.dd-paper').at({x: 1, y: 1, width: W - 2})
  var kg = bsvg.append('g').at({filter: 'url(#' + uid + '-wob)'})

  function drawBack(){
    kg.selectAll('*').remove()
    var cy = pad + 10, nc = narrow ? 2 : 3, colW = (keyW - pad * 2) / nc
    function head(t){
      kg.append('text.dd-hand.dd-head').at({x: pad, y: cy}).text(t)
      kg.append('path').at({d: rough([[pad, cy + 5], [pad + textW(t, 'dd-head'), cy + 6]], false, t, 1.1, 8),
        stroke: INK, strokeWidth: 1, fill: 'none', strokeOpacity: .6})
      cy += 30
    }
    function count(f){ return G.filter(f).length }

    head('shape = medium')
    MEDIA.forEach((m, i) => {
      var g = kg.append('g').translate([pad + 12 + (i % nc) * colW, cy + Math.floor(i / nc) * 30])
      g.append('path').at({d: rough(shapePts(m.key, 8), true, m.key, 1, 3), fill: 'none', stroke: INK, strokeWidth: 1.4, strokeLinecap: 'round'})
      g.append('text.dd-hand').at({x: 16, y: 6}).text(m.label + ' ' + count(d => d.medium == m.key))
    })
    cy += Math.ceil(MEDIA.length / nc) * 30 + 12

    head('color = who made it')
    ROLES.forEach((ro, i) => {
      var n = count(d => d.role == ro.key)
      var g = kg.append('g').translate([pad + 12 + (i % nc) * colW, cy + Math.floor(i / nc) * 30])
      g.append('path').at({d: lineClosed(circlePts(7, 14)), fill: 'url(#' + uid + '-hatch-' + ro.key + ')'})
      g.append('path').at({d: rough(circlePts(7, 14), true, ro.key + 'c', .8, 3), fill: 'none', stroke: ro.color, strokeWidth: 1.8})
      g.append('text.dd-hand').at({x: 16, y: 6, fill: n ? INK : '#9a97a0'}).text(ro.label + ' ' + n)
    })
    cy += Math.ceil(ROLES.length / nc) * 30 + 12

    head('petals = rows on the checklist')
    var ex = [{id: 'e1', role: 'designer', medium: 'print', rowsOwn: 1, rowsLent: 0, t: 'one'},
      {id: 'e2', role: 'designer', medium: 'print', rowsOwn: 9, rowsLent: 0, t: 'nine'},
      {id: 'e3', role: 'designer', medium: 'print', rowsOwn: 6, rowsLent: 8, t: '● MoMA’s   ○ lent'}]
    var exX = pad + 22
    ex.forEach(d => {
      var g = kg.append('g').translate([exX, cy + 12]); flower(g, d, 6.5, 5.5)
      g.append('text.dd-hand').at({x: 22, y: 6}).text(d.t)
      exX += 22 + textW(d.t) + (narrow ? 24 : 40)
    })
    cy += 56

    head('lines')
    var ly = cy + 34, lx0 = pad + 14, lx1 = pad + (narrow ? 110 : 150)
    kg.append('path').at({d: rough([[lx0 - 12, ly], [lx1 + 12, ly]], false, 'demoAx', .8, 10), stroke: INK, strokeWidth: 1, fill: 'none'})
    kg.append('path').at({d: rough(d3.range(13).map(i => [lx0 + (lx1 - lx0) * i / 12, ly - 30 * Math.sin(Math.PI * i / 12)]), false, 'demoA', .8, 6),
      fill: 'none', stroke: INK, strokeWidth: 1.4})
    kg.append('circle').at({cx: lx1, cy: ly, r: 2.6, fill: INK})
    kg.append('text.dd-hand.dd-small').at({x: lx0, y: ly + 18, textAnchor: 'middle'}).text('made')
    kg.append('text.dd-hand.dd-small').at({x: lx1, y: ly + 18, textAnchor: 'middle'}).text('acquired')
    var rx = lx1 + (narrow ? 44 : 56), rw = narrow ? 80 : 100
    kg.append('path').at({d: rough([[rx - 8, ly], [rx + rw + 8, ly]], false, 'demoBx', .8, 10), stroke: INK, strokeWidth: 1, fill: 'none'})
    kg.append('path').at({d: rough(d3.range(13).map(i => [rx + rw * i / 12, ly - 22 * Math.sin(Math.PI * i / 12)]), false, 'demoB', .8, 6),
      fill: 'none', stroke: INK, strokeWidth: 1.4, strokeDasharray: '3 4'})
    kg.append('text.dd-hand.dd-small').at({x: rx + rw / 2, y: ly + 18, textAnchor: 'middle'}).text('made → lent')
    var bx = narrow ? pad + 14 : rx + rw + 46, by = narrow ? ly + 44 : ly - 22
    ;[0, 1, 2].forEach(j => kg.append('path').at({d: rough(circlePts(3.8, 9).map(p => [p[0] + bx, p[1] + by + j * 10]), true, 'db' + j, .6, 2), fill: '#2a5db0'}))
    kg.append('text.dd-hand.dd-small').at({x: bx + 12, y: by + 15}).text('bead = an earlier MoMA show')
    cy = narrow ? by + 40 : ly + 34

    // address side
    var ax0, ay0
    if (narrow){
      kg.append('path').at({d: rough([[pad, cy], [W - pad, cy + 1]], false, 'div', 1.4, 10), stroke: INK, strokeWidth: 1.1, fill: 'none'})
      ax0 = pad; ay0 = cy + 20
    } else {
      kg.append('path').at({d: rough([[keyW, pad], [keyW + 1, cy]], false, 'div', 1.4, 10), stroke: INK, strokeWidth: 1.1, fill: 'none'})
      ax0 = keyW + 26; ay0 = pad
    }
    var stW = 74, stH = 88, stX = W - pad - stW
    var st = kg.append('g').translate([stX, ay0])
    st.append('path').at({d: rough([[0, 0], [stW, 0], [stW, stH], [0, stH]], true, 'stamp', 1.3, 6), fill: 'none', stroke: RED, strokeWidth: 1.4})
    st.append('text.dd-hand.dd-big').at({x: stW / 2, y: 46, textAnchor: 'middle', fill: RED}).text(checklist.length)
    st.append('text.dd-hand.dd-small').at({x: stW / 2, y: 66, textAnchor: 'middle', fill: RED}).text('rows')
    st.append('text.dd-hand.dd-small').at({x: stW / 2, y: 82, textAnchor: 'middle', fill: RED}).text(G.length + ' works')
    var lines = ['Full Disclosure', 'MoMA, New York', fd.start ? 'opened ' + day(fd.start) : '2026']
    var cur = (fd.curators || []).join(', ')
    if (cur) lines.push(cur)
    var lw = W - pad - ax0
    lines.forEach((t, i) => {
      var yy = ay0 + stH + 34 + i * 32
      kg.append('text').attr('class', 'dd-hand' + (textW(t) > lw - 10 ? ' dd-small' : '')).at({x: ax0 + 6, y: yy - 6}).text(t)
      kg.append('path').at({d: rough([[ax0, yy], [ax0 + lw, yy + .5]], false, 'ad' + i, .9, 10), stroke: INK, strokeWidth: .9, strokeOpacity: .5, fill: 'none'})
    })
    var BH = Math.max(cy + 10, ay0 + stH + 34 + (lines.length - 1) * 32) + pad
    bsvg.at({height: BH}); bRect.at({height: BH - 2})
  }

  function render(){ drawLabels(); drawBack() }
  render()
  // re-measure labels once the handwriting font arrives
  if (document.fonts && document.fonts.load){
    document.fonts.load('19px Caveat').then(f => { if (f && f.length) render() }).catch(() => {})
  }
}
