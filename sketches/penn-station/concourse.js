// Flat plans of Penn Station's concourses, drawn from data/concourse.json.
//  - #walk: the 1/2/3 to NJ Transit transfer, a plan of the 7th Ave end plus a
//    side profile of the levels you cross.
//  - #plans: "On the concourse", top-down plans of the upper and lower levels.
// Frame: x m east of the 8th Ave centerline, y m north of the 31st St
// centerline (prep/frame.md), street frame (see prep/concourse_build.py).
// West/8th Ave is left, north/34th St is up.
// Positions follow research/ultra/*.truth.md. Needs the d3 v4 + jetpack bundle
// and palette.js.
(function(){
  var base = (document.currentScript && document.currentScript.src || '').replace(/concourse\.js.*$/, '')
  var D, lastW
  var PAL = window.PENN_PALETTE || {}
  var C = {
    ink: '#222', street: '#f2f0ea', streetName: '#9a9488', plat: '#ebe8e0',
    shared: '#ddd4c1', sharedEdge: '#8f8470',
    njt: PAL.njt || '#d8651f', njtTint: PAL.njtTint || '#f7e0cd', njtMid: PAL.njtLight || '#f2c4a3',
    lirr: PAL.lirr || '#5d7f3e', lirrTint: PAL.lirrTint || '#e0e8d5',
    west: PAL.west || '#8a6d3b', westTint: PAL.westTint || '#ede3cd',
    r123: PAL.r123 || '#ee352e', ace: PAL.ace || '#0039a6',
    shop: '#c9dbe8', shopEdge: '#5f7f99', shopInk: '#1d3557',
    subBox: '#cfc9bd', subPaid: '#9d968a', subFree: '#e6e2d8', subEdge: '#6f6758', train: '#3a3a3a'
  }
  var FILL = { shared: C.shared, njt: C.njtTint, lirr: C.lirrTint, west: C.westTint }
  // redrawn track-sign styles (bg, fg). NJT/Amtrak navy panels are from an
  // older photo (unverified); LIRR yellow and WEC blue are from SOM and SEGD.
  var SIGN = { nav: ['#1d3a6e', '#fff'], lirr: ['#ffcc00', '#111'], wec: ['#0a4ea2', '#fff'], moy: ['#1c2a44', '#d9a14a'] }
  var DAG = '†'
  // true while drawing a phone-width figure; there every label is >= 11 px
  var NZ = false

  function init(){
    if (!document.getElementById('plans') && !document.getElementById('walk')) return
    fetch(base + 'data/concourse.json').then(function(r){ return r.json() }).then(function(d){
      D = d; render()
      var tm
      window.addEventListener('resize', function(){ clearTimeout(tm); tm = setTimeout(function(){ if (mode() !== lastW) render() }, 150) })
    }).catch(function(e){ console.error('concourse', e && e.stack || e) })
  }
  function mode(){ var n = document.querySelector('.penn'); return (n ? n.clientWidth : window.innerWidth) < 700 ? 'narrow' : 'wide' }
  function rootW(root){ return Math.max(300, Math.floor(root.node().clientWidth || 366)) }
  function render(){
    lastW = mode()
    drawWalk(d3.select('#walk'), lastW)
    drawPlans(d3.select('#plans'))
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()

  // ---- helpers --------------------------------------------------------------
  function r1(v){ return Math.round(v * 10) / 10 }
  function pathD(pts, close){ return 'M' + pts.map(function(p){ return p.map(r1).join(',') }).join('L') + (close ? 'Z' : '') }
  function text(g, x, y, lines, cls, anchor, lh){
    var t = g.append('text').at({ x: r1(x), y: r1(y), class: (cls || 'cl') + ' halo' })
    if (anchor) t.at({ textAnchor: anchor })
    ;[].concat(lines).forEach(function(ln, i){
      var ts = t.append('tspan').at({ x: r1(x), dy: i ? (lh || 13) : 0 })
      String(ln).split(/(\*\*[^*]+\*\*)/).forEach(function(part){
        if (!part) return
        if (/^\*\*/.test(part)) ts.append('tspan').at({ class: 'b' }).text(part.slice(2, -2))
        else ts.append('tspan').text(part)
      })
    })
    return t
  }
  function line(g, pts, st){ return g.append('path').at({ d: pathD(pts), fill: 'none' }).st(Object.assign({ stroke: '#444', strokeWidth: .8 }, st || {})) }
  function byId(id){ return D.spaces.filter(function(s){ return s.id === id })[0] }

  // ---- glyphs: stair, escalator, elevator, closed stair (s px square) ------
  function glyph(g, type, x, y, s, opts){
    opts = opts || {}
    var k = g.append('g').at({ class: 'vg', transform: 'translate(' + r1(x - s / 2) + ',' + r1(y - s / 2) + ')' })
    k.append('rect').at({ width: s, height: s, fill: '#fff', stroke: '#222', strokeWidth: 1 })
    var u = s / 12
    if (type === 'stair' || type === 'closed') {
      k.append('path').at({ d: 'M' + [1.8 * u, 10 * u] + 'H' + 4 * u + 'V' + 7.8 * u + 'H' + 6.2 * u + 'V' + 5.6 * u + 'H' + 8.4 * u + 'V' + 3.4 * u + 'H' + 10.4 * u, fill: 'none', stroke: type === 'closed' ? '#999' : '#222', strokeWidth: 1.15 })
      if (type === 'closed') {
        k.select('rect').at({ stroke: '#999', strokeDasharray: '2 1.5' })
        k.append('path').at({ d: 'M' + [-1, -1] + 'L' + [s + 1, s + 1] + 'M' + [s + 1, -1] + 'L' + [-1, s + 1], stroke: '#c62a1e', strokeWidth: 1.6 })
      }
    } else if (type === 'escalator') {
      k.select('rect').at({ fill: '#222' })
      k.append('path').at({ d: 'M' + [1.4 * u, 10.4 * u] + 'H' + 3.8 * u + 'L' + [8.2 * u, 3 * u] + 'H' + 10.6 * u, fill: 'none', stroke: '#fff', strokeWidth: 1.6 })
      k.append('path').at({ d: 'M' + [2.2 * u, 7.4 * u] + 'L' + [6.2 * u, 1.6 * u], fill: 'none', stroke: '#fff', strokeWidth: .8 })
    } else if (type === 'elevator') {
      k.append('path').at({ d: 'M' + [3.2 * u, 5.2 * u] + 'L' + [6 * u, 2.2 * u] + 'L' + [8.8 * u, 5.2 * u] + 'Z M' + [3.2 * u, 6.8 * u] + 'L' + [6 * u, 9.8 * u] + 'L' + [8.8 * u, 6.8 * u] + 'Z', fill: '#222' })
    }
    if (opts.dag) k.append('text').at({ x: s + 1, y: NZ ? 1 : 4, class: 'dag halo' }).text(DAG)
    return k
  }
  function trackChip(g, x, y, label, fam, anchor, small){
    var sg = SIGN[fam] || SIGN.nav
    var fs = 11, w = label.replace(DAG, '').length * fs * .6 + 6 + (label.indexOf(DAG) >= 0 ? fs * .45 : 0), h = fs + 4
    var x0 = anchor === 'end' ? x - w : x
    var k = g.append('g').at({ class: 'chip' })
    k.append('rect').at({ x: r1(x0), y: r1(y - h / 2), width: r1(w), height: h, fill: sg[0] })
    k.append('text').at({ x: r1(x0 + w / 2), y: r1(y + fs * .36), textAnchor: 'middle' }).st({ fontSize: fs, fontWeight: 700, fill: sg[1], fontFamily: "'DIN Alternate','DIN Condensed','Helvetica Neue',Helvetica,Arial,sans-serif" }).text(label)
    return k
  }
  function connMarker(g, x, y, n, r, dag){
    r = r || 8
    r = Math.max(r, 9)
    var k = g.append('g').at({ class: 'conn', transform: 'translate(' + r1(x) + ',' + r1(y) + ')' })
    k.append('circle').at({ r: r, fill: '#fff', stroke: '#111', strokeWidth: 1.6 })
    k.append('text').at({ y: r * .42, textAnchor: 'middle' }).st({ fontSize: r * 1.25, fontWeight: 700, fill: '#111' }).text(n)
    if (dag) k.append('text').at({ x: r * .7 + 1, y: -r * .45, class: 'dag halo' }).text(DAG)
    return k
  }
  function bullet(g, x, y, ch, color, r){
    r = Math.max(r, 8.2)
    var b = g.append('g').at({ transform: 'translate(' + r1(x) + ',' + r1(y) + ')' })
    b.append('circle').at({ r: r, fill: color })
    b.append('text').at({ y: r * .43, textAnchor: 'middle' }).st({ fontSize: r * 1.35, fontWeight: 700, fill: '#fff' }).text(ch)
    return b
  }
  // "you arrive here": red square with an arrow for the way you face
  function arrival(g, x, y, ang, lines, anchor, dx, dy){
    var k = g.append('g').at({ class: 'arrive' })
    var a = ang * Math.PI / 180, L = 22
    var x1 = x + Math.cos(a) * L, y1 = y - Math.sin(a) * L
    line(k, [[x, y], [x1, y1]], { stroke: C.r123, strokeWidth: 3.2 })
    var h = 6, bx = Math.cos(a), by = -Math.sin(a)
    k.append('path').at({ d: pathD([[x1 + bx * 6, y1 + by * 6], [x1 - by * h, y1 + bx * h], [x1 + by * h, y1 - bx * h]], true), fill: C.r123 })
    k.append('rect').at({ x: x - 7, y: y - 7, width: 14, height: 14, fill: C.r123, stroke: '#fff', strokeWidth: 1.6 })
    k.append('path').at({ d: 'M' + (x - 3.5) + ',' + (y - 3) + 'l3.5,3l-3.5,3M' + (x + .5) + ',' + (y - 3) + 'l3.5,3l-3.5,3', stroke: '#fff', strokeWidth: 1.5, fill: 'none', transform: 'rotate(' + (-ang) + ',' + x + ',' + y + ')' })
    if (lines) text(k, x + (dx || 0), y + (dy || 0), lines, 'cl-arr', anchor || 'start', 13)
    return k
  }
  function boardGlyph(g, x, y, w, rows, dag){
    rows = rows || [['Trenton', '#f54f5e'], ['Dover', '#28943b'], ['Raritan', '#ff9315']]
    var k = g.append('g').at({ class: 'board', transform: 'translate(' + r1(x) + ',' + r1(y) + ')' })
    if (true) { // a plain tag: the redrawn rows were too small to read
      var fs = 11, bw = Math.max(w, 38)
      k.append('rect').at({ width: bw, height: fs + 5, fill: '#111' })
      k.append('text').at({ x: bw / 2, y: fs + 0.5, textAnchor: 'middle' }).st({ fontSize: fs, fill: '#f2b233', fontWeight: 700 }).text('Board')
      if (dag) k.append('text').at({ x: bw + 1.5, y: 6, class: 'dag' }).text(DAG)
      return k
    }
    var h = 4 + rows.length * 8
    k.append('rect').at({ width: w, height: h, fill: '#111' })
    rows.forEach(function(r, i){
      var yy = 7.5 + i * 8
      k.append('rect').at({ x: 3, y: yy - 5.5, width: 2.4, height: 6, fill: r[1] })
      if (NZ) { k.append('rect').at({ x: 7.5, y: yy - 4, width: w - 11, height: 3, fill: '#f2b233', opacity: .8 }); return }
      k.append('text').at({ x: 7.5, y: yy }).st({ fontSize: 6.5, fill: '#f2b233', fontWeight: 700 }).text(r[0])
      k.append('text').at({ x: w - 3, y: yy, textAnchor: 'end' }).st({ fontSize: 6.5, fill: r[2] ? '#fff' : '#666', fontWeight: 700 }).text(r[2] || '–')
    })
    if (dag) k.append('text').at({ x: w + 1.5, y: 6, class: 'dag' }).text(DAG)
    return k
  }
  function exitTag(g, x, y, fam, anchor){
    var bg = fam === 'lirr' ? '#00843d' : '#d52b1e'
    var fs = 11, w = 30, h = fs + 3, x0 = anchor === 'end' ? x - w : anchor === 'middle' ? x - w / 2 : x
    g.append('rect').at({ x: r1(x0), y: r1(y - h / 2), width: w, height: h, fill: bg })
    g.append('text').at({ x: r1(x0 + w / 2), y: r1(y + fs * .4), textAnchor: 'middle' }).st({ fontSize: fs, fontWeight: 700, fill: '#fff', letterSpacing: '.03em' }).text('EXIT')
  }
  function famAt(level, x, y){
    if (level === 'upper') return x < -36 ? 'moy' : 'nav'
    if (x < -26) return 'wec'
    if ((x >= 118 && y >= 90) || y >= 150) return 'lirr'
    return 'nav'
  }
  function rampGlyph(g, pts, w){
    // a strip along the path, with chevrons pointing uphill (toward the end)
    g.append('path').at({ d: pathD(pts), fill: 'none', stroke: '#222', strokeWidth: w + 2, strokeLinejoin: 'round' })
    g.append('path').at({ d: pathD(pts), fill: 'none', stroke: '#fff', strokeWidth: w, strokeLinejoin: 'round' })
    var segs = [], tot = 0
    for (var i = 0; i < pts.length - 1; i++) { var L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); segs.push(L); tot += L }
    var n = Math.max(1, Math.floor(tot / 9))
    for (var j = 0; j < n; j++) {
      var d = tot * (j + .5) / n, k = 0
      while (k < segs.length - 1 && d > segs[k]) { d -= segs[k]; k++ }
      var p = pts[k], q = pts[k + 1], t = d / segs[k]
      var ux = (q[0] - p[0]) / segs[k], uy = (q[1] - p[1]) / segs[k]
      var cx = p[0] + (q[0] - p[0]) * t, cy = p[1] + (q[1] - p[1]) * t, s = w * .38
      g.append('path').at({ d: 'M' + r1(cx - ux * s - uy * s) + ',' + r1(cy - uy * s + ux * s) + 'L' + r1(cx + ux * s * .6) + ',' + r1(cy + uy * s * .6) + 'L' + r1(cx - ux * s + uy * s) + ',' + r1(cy - uy * s - ux * s), fill: 'none', stroke: '#222', strokeWidth: .9 })
    }
  }
  function turnstiles(g, P, y, xs, n){
    for (var i = 0; i < n; i++) {
      var x = xs[0] + (xs[1] - xs[0]) * (n === 1 ? .5 : i / (n - 1)), p = P([x, y])
      g.append('line').at({ x1: r1(p[0]), x2: r1(p[0]), y1: r1(p[1] - 4), y2: r1(p[1] + 4), stroke: '#222', strokeWidth: 1.4 })
    }
  }

  // shared pieces of both figures --------------------------------------------
  function platformBands(g, P, xMax){
    D.platform_bands.forEach(function(b){
      var poly = b.poly.map(function(p){ return [Math.min(p[0], xMax), p[1]] })
      g.append('path').at({ d: pathD(poly.map(P), true), fill: C.plat })
    })
  }
  // the 1/2/3 station under 7th Ave (track area, platforms, tracks)
  function station123(g, P, S, yTop){
    var sub = D.subway123, bx = sub.box
    var a = P([bx[0], yTop]), c = P([bx[1], 60])
    g.append('rect').at({ x: a[0], y: a[1], width: c[0] - a[0], height: c[1] - a[1], fill: C.subBox })
    sub.tracks.forEach(function(tx){ line(g, [P([tx, 60]), P([tx, yTop])], { stroke: '#b3ac9f', strokeWidth: 1.2 }) })
    sub.platforms.forEach(function(p){
      var y1 = Math.min(yTop, p.y[1]), q0 = P([p.x[0], y1]), q1 = P([p.x[1], p.y[0]])
      g.append('rect').at({ x: q0[0], y: q0[1], width: q1[0] - q0[0], height: q1[1] - q0[1], fill: C.subPaid })
      ;(p.rooms || []).forEach(function(r){
        var u0 = P([r[0], r[3]]), u1 = P([r[2], r[1]])
        g.append('rect').at({ x: u0[0], y: u0[1], width: u1[0] - u0[0], height: u1[1] - u0[1], fill: '#857e72' })
      })
    })
  }
  function subwaySpaces(g, P){
    D.spaces.filter(function(s){ return s.kind === 'subway' || s.kind === 'subway_free' }).forEach(function(s){
      g.append('path').at({ d: pathD(s.poly.map(P), true), fill: s.kind === 'subway' ? C.subPaid : C.subFree, stroke: C.subEdge, strokeWidth: 1, strokeDasharray: s.kind === 'subway_free' ? '3 2' : null })
    })
  }
  function station123Glyphs(g, P, s, only){
    var sub = D.subway123
    sub.stairs.forEach(function(st){
      if (only && only.indexOf(st.id) < 0) return
      var p = P([st.x, st.y])
      glyph(g, st.type, p[0], p[1], st.small ? s * .75 : st.type === 'closed' ? s * .8 : s)
    })
    var r = sub.r135
    turnstiles(g, P, r.turnstiles.y, r.turnstiles.x, r.turnstiles.n)
    sub.r138.turnstiles.forEach(function(t){ turnstiles(g, P, t.y, t.x, 4) })
    rampGlyph(g, r.ramp_s.map(P), Math.max(4, s * .45))
    rampGlyph(g, r.ramp_w.map(P), Math.max(4, s * .45))
  }

  // ==========================================================================
  // PLANS: "On the concourse"
  // ==========================================================================
  var PX0 = -158, PX1 = 312
  var PLAN_NOTE = 'Shop positions come from NJ Transit&rsquo;s September 2022 station map, checked against later surveys. Numbered circles mark the same stair, escalator or ramp on both plans. Ramp arrows point uphill.'
  var SUB_UP = 'One floor below the street. Moynihan Train Hall, at the west end, is at street level.'
  var SUB_LO = 'Two floors below the street. NJ Transit’s mezzanine, at the east end, is a few steps up from it.'
  function drawPlans(root){
    if (!root.node()) return
    root.selectAll('*').remove()
    if (mode() === 'narrow') return drawPlansNarrow(root)
    NZ = false
    var W = 1340, S = (W - 24) / (PX1 - PX0)
    var wrap = root.append('div').at({ class: 'plan-scroll' })
    var svg = wrap.append('svg').at({ class: 'plan' })
    defs(svg)
    var y = 8
    y = keyRow(svg, 20, y + 4, W - 8)
    var up = { level: 'upper', x0: PX0, x1: PX1, y0: -8, y1: 143, S: S, ox: 12, oy: y + 30 }
    planLevel(svg, up, 'UPPER LEVEL', SUB_UP)
    y = up.oy + (up.y1 - up.y0) * S + 26
    var lo = { level: 'lower', x0: PX0, x1: PX1, y0: -8, y1: 198, S: S, ox: 12, oy: y + 30 }
    planLevel(svg, lo, 'LOWER LEVEL', SUB_LO)
    y = lo.oy + (lo.y1 - lo.y0) * S + 10
    svg.attr('viewBox', [0, 0, W, Math.ceil(y)].join(' ')).st({ minWidth: W + 'px' })
    deoverlap(svg, W, false)
    root.append('p').at({ class: 'plan-note' }).html(PLAN_NOTE)
  }
  // phones: no sideways scroll. Each level is cut into 150 m crops drawn at the
  // screen width, the 7th Ave end first.
  var CROPS = [
    { level: 'upper', x0: 146.2, x1: 290, y1: 138, end: '7th Ave end', name: '7th', sub: 'One floor below the street. NJ Transit’s ticket hall, with the opening over its mezzanine.' },
    { level: 'lower', x0: 138, x1: 290, end: '7th Ave end', name: '7th', sub: 'Two floors below the street. The 1 2 3 opens onto the Hilton Passageway. NJ Transit’s mezzanine is a few steps up from it.' },
    { level: 'upper', x0: -4, x1: 150, end: '8th Ave Concourse', name: '8th', sub: 'One floor below the street, under Madison Square Garden.' },
    { level: 'lower', x0: -8, x1: 148, end: 'Exit Concourse', name: '8th', sub: 'Two floors below the street. The Exit Concourse reaches every platform.' },
    { level: 'upper', x0: -160, x1: -10, end: 'Moynihan', name: 'moy', sub: 'Moynihan Train Hall is at street level, across 8th Ave from the Garden.' },
    { level: 'lower', x0: -110, x1: 40, end: 'West End Concourse', name: 'moy', sub: 'Two floors below the street, under 8th Ave.' }
  ]
  // labels that run off a phone crop: shift them in if their anchor is inside
  // the crop, drop them if it is not
  function fitNarrow(svg, W){
    var box = svg.node().getBoundingClientRect(), k = W / box.width
    svg.selectAll('text.halo').each(function(){
      var t = this
      for (var a = t.parentNode; a && a !== svg.node(); a = a.parentNode) if (a.getAttribute && a.getAttribute('transform')) return
      if (t.getAttribute('transform')) return
      var r = t.getBoundingClientRect(), l = (r.left - box.left) * k, rt = (r.right - box.left) * k
      if (l >= 0 && rt <= W) return
      var ax = +t.getAttribute('x')
      if (ax < 0 || ax > W) { t.remove(); return }
      var dx = l < 0 ? -l + 2 : W - rt - 2
      t.setAttribute('transform', 'translate(' + r1(dx) + ',0)')
    })
  }
  // collision pass: stair, escalator and elevator glyphs and the circled link numbers step aside from track chips,
  // track numbers and rotated hall names; then plain labels step aside from everything placed before them.
  // Chips cut by a phone crop's edge are dropped (each shows whole in the neighbouring crop).
  function deoverlap(svg, W, narrow){
    var node = svg.node(), box = node.getBoundingClientRect(), k = W / box.width
    function bb(el, sh){ var r = el.getBoundingClientRect(); sh = sh || 0; return { x0: (r.left - box.left) * k + sh, y0: (r.top - box.top) * k + sh, x1: (r.right - box.left) * k - sh, y1: (r.bottom - box.top) * k - sh } }
    function sh(b, d){ return { x0: b.x0 + d[0], y0: b.y0 + d[1], x1: b.x1 + d[0], y1: b.y1 + d[1] } }
    var placed = []
    function hit(b){ for (var i = 0; i < placed.length; i++) { var q = placed[i]; if (b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0) return true } return b.x0 < 0 || b.x1 > W }
    function rotated(t){ return /rotate/.test(t.getAttribute('transform') || '') }
    svg.selectAll('g.chip').each(function(){
      var b = bb(this, 0.5)
      if (narrow && (b.x0 < -0.5 || b.x1 > W + 0.5)) { this.remove(); return }
      placed.push(bb(this, -1.5))
    })
    svg.selectAll('text.cl-trk').each(function(){ placed.push(bb(this, 1)) })
    svg.selectAll('text.halo').each(function(){ if (rotated(this) && !this.closest('.vg,.conn')) placed.push(bb(this, 1.5)) })
    function cands(steps){ var o = [[0, 0]]; steps.forEach(function(r){ [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function(d){ o.push([d[0] * r, d[1] * r]) }) }); return o }
    var C1 = cands([3, 5, 7, 9, 11, 13, 15]), C2 = cands([3, 5, 7, 9, 11, 13, 15]), C3 = cands([18, 22, 26])
    function moveT(el, d){
      var tr = el.getAttribute('transform') || '', m = tr.match(/^translate\(([-\d.]+),\s*([-\d.]+)\)(.*)$/)
      if (m) el.setAttribute('transform', 'translate(' + r1(+m[1] + d[0]) + ',' + r1(+m[2] + d[1]) + ')' + m[3])
      else el.setAttribute('transform', 'translate(' + r1(d[0]) + ',' + r1(d[1]) + ')' + (tr ? ' ' + tr : ''))
    }
    function settle(el, b, C){
      // labels sit in stacks with tight line spacing, so a placed label keeps 2 px of slack top and bottom
      // glyphs are tested 1 px small (pairs may touch) but kept full size, so labels clear them
      var soft = el.tagName === 'text', keep = function(c){ return soft ? { x0: c.x0, x1: c.x1, y0: c.y0 + 2, y1: c.y1 - 2 } : { x0: c.x0 - 1, x1: c.x1 + 1, y0: c.y0 - 1, y1: c.y1 + 1 } }
      for (var i = 0; i < C.length; i++) { var c = sh(b, C[i]); if (!hit(c)) { if (C[i][0] || C[i][1]) moveT(el, C[i]); placed.push(keep(c)); return } }
      if (soft) for (var j = 0; j < C3.length; j++) { var c3 = sh(b, C3[j]); if (!hit(c3)) { moveT(el, C3[j]); placed.push(keep(c3)); return } }
      // a phone crop drops a shop name that was pulled in from the crop's edge and still collides; the next crop shows it
      if (narrow && soft && /cl-shop/.test(el.getAttribute('class')) && el.getAttribute('transform')) { el.remove(); return }
      placed.push(keep(b))
    }
    svg.selectAll('g.conn').each(function(){ settle(this, bb(this, 1), C1) })
    svg.selectAll('g.vg').each(function(){ settle(this, bb(this, 1), C1) })
    svg.selectAll('text.halo').each(function(){
      var c = this.getAttribute('class') || ''
      if (rotated(this) || this.closest('.vg,.conn,.chip,.arrive') || /cl-lvl|cl-trk|dag/.test(c)) return
      if (this.getAttribute('transform') && !narrow) return
      settle(this, bb(this, 0), C2)
    })
  }
  function drawPlansNarrow(root){
    NZ = true; LETTER_N = 0
    var W = rootW(root)
    var ks = root.append('svg').at({ class: 'plan narrow' })
    var ky = keyRow(ks, 6, 12, W - 6)
    ks.attr('viewBox', [0, 0, W, Math.ceil(ky + 6)].join(' '))
    CROPS.forEach(function(c){
      var svg = root.append('svg').at({ class: 'plan narrow' })
      defs(svg)
      var S = (W - 8) / (c.x1 - c.x0)
      var L = { level: c.level, x0: c.x0, x1: c.x1, y0: -8, y1: c.y1 || (c.level === 'upper' ? 140 : 198), S: S, ox: 4, oy: 52, narrow: true, crop: c.name }
      var sub = c.sub
      planLevel(svg, L, (c.level === 'upper' ? 'UPPER LEVEL, ' : 'LOWER LEVEL, ') + c.end.toUpperCase(), wrapWords(sub, Math.floor(W / 6.2)))
      svg.attr('viewBox', [0, 0, W, Math.ceil(L.oy + (L.y1 - L.y0) * S + 6)].join(' '))
      fitNarrow(svg, W)
      deoverlap(svg, W, true)
      var lets = (LETTERS[c.level] || [])
      if (lets.length) {
        var seen = {}
        root.append('p').at({ class: 'plan-key' }).html(lets.filter(function(l){ if (seen[l[0]]) return false; return seen[l[0]] = true })
          .sort(function(a, b){ return a[0] < b[0] ? -1 : 1 }).map(function(l){ return '<b>' + l[0] + '</b> ' + l[1] }).join(' &nbsp; '))
      }
    })
    root.append('p').at({ class: 'plan-note' }).html(PLAN_NOTE)
    NZ = false
  }
  function defs(svg){
    var d = svg.append('defs')
    var h = d.append('pattern').attr('id', 'pc-void').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
    h.append('rect').at({ width: 6, height: 6, fill: '#fbeee3' })
    h.append('line').at({ x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#e3a77e', strokeWidth: 1.4 })
    var sk = d.append('pattern').attr('id', 'pc-sky').attr('width', 8).attr('height', 8).attr('patternUnits', 'userSpaceOnUse')
    sk.append('rect').at({ width: 8, height: 8, fill: 'none' })
    sk.append('path').at({ d: 'M0,0H8M0,0V8', stroke: '#c9b48a', strokeWidth: .6 })
    d.append('marker').attr('id', 'pc-arr').attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5).attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto')
      .append('path').at({ d: 'M0,0L10,5L0,10Z', fill: '#222' })
    d.append('marker').attr('id', 'pc-arr-r').attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5).attr('markerWidth', 5).attr('markerHeight', 5).attr('orient', 'auto')
      .append('path').at({ d: 'M0,0L10,5L0,10Z', fill: C.r123 })
  }
  function keyRow(svg, x, y, maxX){
    var g = svg.append('g').at({ class: 'key' })
    var cx = x, k = NZ ? 1.12 : 1
    function room(w){ if (maxX && cx + w > maxX) { cx = x; y += 22 } }
    function item(draw, label, w){ w *= k; room(w - 8); draw(cx, y); text(g, cx + 10, y + 4, label, 'cl-key'); cx += w }
    item(function(a, b){ glyph(g, 'stair', a, b, 12) }, 'Stair', 52)
    item(function(a, b){ glyph(g, 'escalator', a, b, 12) }, 'Escalator', 76)
    item(function(a, b){ glyph(g, 'elevator', a, b, 12) }, 'Elevator', 70)
    item(function(a, b){ rampGlyph(g, [[a - 7, b], [a + 5, b]], 7) }, 'Ramp', 50)
    item(function(a, b){ glyph(g, 'closed', a, b, 11) }, 'Closed', 64)
    cx += 6
    room(118 * k); text(g, cx, y + 4, 'Track signs, redrawn:', 'cl-key'); cx += 118 * k
    ;[['nav', 'NJ Transit and Amtrak' + DAG, 150], ['lirr', 'LIRR', 52], ['wec', 'West End Concourse', 130], ['moy', 'Moynihan', 70]].forEach(function(s){
      var cw = NZ ? 40 : 35
      room(cw + s[2] * k); trackChip(g, cx, y, '9/10', s[0], 'start'); text(g, cx + cw, y + 4, s[1], 'cl-key'); cx += s[2] * k + 26
    })
    room(126 * k)
    g.append('rect').at({ x: cx, y: y - 6, width: 22, height: 12, fill: C.shop, stroke: C.shopEdge, strokeWidth: .8 })
    text(g, cx + 27, y + 4, 'Shops and food', 'cl-key'); cx += 126 * k
    room(150 * k)
    connMarker(g, cx + 6, y, 1, 7); text(g, cx + 19, y + 4, 'Same link on both plans', 'cl-key')
    return y + 8
  }

  function planLevel(svg, L, title, sub){
    var S = L.S, PX0 = L.x0, PX1 = L.x1
    function X(x){ return L.ox + (x - PX0) * S }
    function Y(y){ return L.oy + (L.y1 - y) * S }
    function P(p){ return [X(p[0]), Y(p[1])] }
    L.X = X; L.Y = Y; L.P = P
    var g = svg.append('g').at({ class: 'lvl lvl-' + L.level })
    if (L.narrow) {
      text(g, L.ox, 14, title, 'cl-lvl')
      text(g, L.ox, 30, sub, 'cl-lvlsub', 'start', 14)
      L.oy = 30 + [].concat(sub).length * 14 + 6
    } else {
      text(g, L.ox, L.oy - 14, title, 'cl-lvl')
      text(g, L.ox + (L.level === 'upper' ? 108 : 104), L.oy - 14, sub, 'cl-lvlsub')
    }
    g.append('rect').at({ x: X(PX0), y: Y(L.y1), width: (PX1 - PX0) * S, height: (L.y1 - L.y0) * S, fill: '#fff' })
    var clipId = 'pc-clip-' + L.level + (L.crop ? '-' + L.crop : '')
    svg.select('defs').append('clipPath').attr('id', clipId).append('rect').at({ x: X(PX0), y: Y(L.y1), width: (PX1 - PX0) * S, height: (L.y1 - L.y0) * S })
    var gc = g.append('g').attr('clip-path', 'url(#' + clipId + ')')

    // faint street grid: avenue and street bands
    ;[[0, 15], [274.2, 15.2]].forEach(function(a){
      gc.append('rect').at({ x: X(a[0] - a[1]), y: Y(L.y1), width: 2 * a[1] * S, height: (L.y1 - L.y0) * S, fill: C.street })
    })
    ;[[0, 9], [77.2, 9], [156, 9]].forEach(function(s){
      if (s[0] - s[1] > L.y1) return
      gc.append('rect').at({ x: X(PX0), y: Y(s[0] + s[1]), width: (PX1 - PX0) * S, height: 2 * s[1] * S, fill: C.street })
    })
    platformBands(gc, P, 258)
    if (L.level === 'lower') station123(gc, P, S, L.y1)

    // spaces: dark outlines first, then fills, so touching spaces merge
    var sp = D.spaces.filter(function(s){ return s.level === L.level && s.kind !== 'subway' && s.kind !== 'subway_free' })
    var gO = gc.append('g'), gF = gc.append('g')
    sp.forEach(function(s){
      if (s.kind === 'void') return
      gO.append('path').at({ d: pathD(s.poly.map(P), true), fill: 'none', stroke: '#6f6758', strokeWidth: 2.6, strokeLinejoin: 'round' })
    })
    sp.forEach(function(s){
      var fill = s.kind === 'void' ? 'url(#pc-void)' : s.kind === 'mezz' ? C.njtMid : FILL[s.rr] || C.shared
      gF.append('path').at({ d: pathD(s.poly.map(P), true), fill: fill, stroke: s.kind === 'void' ? '#d8651f' : 'none', strokeWidth: s.kind === 'void' ? 1 : 0, strokeDasharray: s.kind === 'void' ? '3 2' : null })
    })
    if (L.level === 'lower') {
      gF.append('path').at({ d: pathD(byId('mezz').poly.map(P), true), fill: 'none', stroke: C.njt, strokeWidth: 1.4 })
      subwaySpaces(gF, P)
    }
    if (L.level === 'upper') moynihanDetail(gc, L)

    // margins: street and avenue names
    var gm = g.append('g')
    ;[[0, '8th Ave', L.level === 'upper' ? (L.narrow ? 40 : 70) : 100], [274.2, '7th Ave', L.level === 'upper' ? 112 : 132]].forEach(function(a){
      if (a[0] < PX0 || a[0] > PX1) return
      var t = text(gm, 0, 0, a[1], 'cl-street', 'middle'); t.at({ transform: 'translate(' + r1(X(a[0]) + 3.5) + ',' + r1(Y(a[2])) + ') rotate(-90)' })
    })
    ;[[0, 'W 31st St'], [77.2, 'W 32nd St'], [156, 'W 33rd St']].forEach(function(s){
      // phone crops of the 7th Ave end: the exits name the streets, and the
      // corridors fill the 32nd St line
      if (L.crop === '7th' && (s[0] > 0 || L.level === 'upper')) return
      if (s[0] < L.y1) text(gm, X(L.narrow ? PX0 + 1.5 : 17), Y(s[0]) + 3.5, s[1], 'cl-street', 'start')
    })
    // track numbers at the east edge of the platforms, rising toward 33rd St
    if (PX1 >= 290) D.platform_bands.forEach(function(b){
      if (b.y_east > L.y1 - 1.5) return
      text(gm, X(L.narrow ? PX1 + .5 : 299), Y(b.y_east) + 3.5, b.tracks.replace('/', ' '), 'cl-trk', L.narrow ? 'end' : 'start')
    })

    var gV = g.append('g'), gS = g.append('g'), gL = g.append('g')
    shops(gS, L)
    services(gS, L)
    verticals(gV, L)
    labels(gL, L)
  }

  function moynihanDetail(g, L){
    var P = L.P
    // four skylight vaults over the concourse: not in the verified research, so
    // the caption carries a dagger
    ;[0, 1, 2, 3].forEach(function(i){
      var x0 = -150 + i * 28
      g.append('path').at({ d: pathD([[x0 + 2, 132], [x0 + 26, 132], [x0 + 26, 21], [x0 + 2, 21]].map(P), true), fill: 'url(#pc-sky)', stroke: '#c9b48a', strokeWidth: .7, opacity: .9 })
    })
    var blocks = [
      { r: [-152, 88, -118, 116], kind: 'food' },      // shops.truth y_food, x -161 to -116
      { r: [-136, 38, -112, 56], kind: 'svc' },
      { r: [-112, 85, -98, 95], kind: 'svc' },         // LIRR ticketing, shops.truth y_lirrtix
      { r: [-52, 36, -40, 112], kind: 'svc' }
    ]
    blocks.forEach(function(b){
      var a = P([b.r[0], b.r[3]]), c = P([b.r[2], b.r[1]])
      g.append('rect').at({ x: a[0], y: a[1], width: c[0] - a[0], height: c[1] - a[1], fill: b.kind === 'food' ? C.shop : '#d9a14a', stroke: b.kind === 'food' ? C.shopEdge : '#a77a2e', strokeWidth: .8, opacity: b.kind === 'food' ? 1 : .55 })
    })
  }

  // ---- shops --------------------------------------------------------------
  // Every shop is named on the plan. Label placement per shop index in data/concourse.json:
  //  inside: the name sits in the box (cx: its centre x, if not the box centre)
  //  at: outside, at [x, y] frame metres, with a leader unless nolead
  //  flag: [x, row] a leader straight up from the shop's north wall to its name. The shops on the north side of the
  //        corridor to NJ Transit stack this way; the further west, the higher the row, so no leader crosses a name.
  //  corr: [x, row, anchor] the name in the corridor itself, right over a shop on the NJ Transit hall's north wall
  var SHOP_LAB = {
    0: { at: [61, 129], a: 'start' },
    1: { inside: true, lines: ['Häagen', 'Dazs'], small: true },
    2: { at: [107.5, 135.5], a: 'middle', lines: ['Hudson', 'Booksellers'] },
    3: { inside: true, lines: ["Zaro's", 'Bakery'] },
    4: { flag: [128, 7], lines: ['Jamba'] },
    5: { flag: [141, 6], lines: ["Hudson News, Dunkin'"] },
    6: { flag: [149.5, 5], lines: ["Kabooz's bar"] },
    7: { flag: [153, 4] },
    8: { at: [66, 30.5], a: 'end', lines: ['Hudson News', "Dunkin'"] },
    9: { at: [89.5, 29], a: 'middle' },
    10: { at: [97.5, 23], a: 'middle' },
    11: { at: [106.5, 17], a: 'middle' },
    12: { at: [137, 33.5], a: 'start' },
    13: { at: [106, 106], a: 'middle' },
    14: { at: [141, 72.4], a: 'start', lines: ['Häagen-', 'Dazs'], nolead: true },
    15: { inside: true, lines: ['NY NY'], small: true },
    16: { at: [143, 50], a: 'start' },
    17: { inside: true, lines: ['Elegance'], cx: 164.8 },
    18: { flag: [155.5, 3] },
    19: { flag: [158.3, 2], lines: ['PNC ATM'] },
    20: { flag: [162.7, 1] },
    21: { flag: [174, 0], lines: ['Shoe repair'] },
    22: { inside: true, lines: ['Primo!'] },
    23: { at: [212.2, 108.6], a: 'start', lines: ['Hudson News,', "Dunkin'"], tick: 214.5 },
    24: { inside: true, lines: ['Duane', 'Reade'] },
    25: { corr: [187, 0, 'middle'], lines: ['Wine & Spirits'] },
    26: { corr: [187, 1, 'middle'] },
    27: { corr: [203, 1, 'start'] },
    28: { corr: [208, 0, 'start'] },
    29: { at: [52, 71.5], a: 'end', lines: ['Primo!'] },
    30: { at: [81, 74], a: 'start' },
    31: { at: [81, 33], a: 'start', lines: ['Don Pepi Express'] },
    32: { at: [172, 96], a: 'end' },
    33: { inside: true, lines: ['Tracks Raw Bar'] },
    34: { at: [229, 72], a: 'end' }
  }
  // phones: the 7th Ave crops name every shop in place. In the 8th Ave crops these few do not fit at 11 px and get a
  // letter, keyed right under that crop.
  var NARROW_LETTER = { 1: 1, 3: 1, 5: 1, 8: 1, 14: 1, 15: 1, 16: 1 }
  // phones: other placements
  var NARROW_LAB = {
    4: { flag: [128, 0], fy: 128, lines: ['Jamba'] },
    23: { at: [212.2, 112.4] },
    // Exit Concourse: in the gaps between the track chips
    29: { at: [52, 71.6], a: 'end' },
    30: { at: [80.5, 71.6], a: 'start' },
    31: { at: [80.5, 29.4], a: 'start' },
    32: { at: [178.5, 101.5], a: 'middle', nolead: true },
    34: { inside: true, lines: ['Pret'] }
  }
  // desktop: the stacked names on the corridor's north side (Jamba to Shoe repair) and the two by the board are
  // dropped; the shops are not on the route, and their leaders tangled
  var WIDE_DROP = { 4: 1, 5: 1, 6: 1, 7: 1, 14: 1, 15: 1, 18: 1, 19: 1, 20: 1, 21: 1 }
  var LETTERS = {}, LETTER_N = 0
  function shops(g, L){
    var P = L.P
    LETTERS[L.level] = []
    // flag rows: 4 m apart on the desktop plan, a 12.5 px line on phones
    var fsp = L.narrow ? 12.5 / L.S : 4.3, cRow = L.narrow ? 12 : 11.3
    // boxes first, then every name above every box
    var gb = g.append('g'), gl = g.append('g')
    D.shops.forEach(function(s, i){
      var g = gl
      if (s.level !== L.level) return
      var mx = (s.rect[0] + s.rect[2]) / 2
      if (L.x0 != null && (mx < L.x0 || mx > L.x1)) return
      var dag = s.status === 'U' ? DAG : ''
      var r = s.rect, a = P([r[0], r[3]]), c = P([r[2], r[1]])
      gb.append('rect').at({ x: r1(a[0]), y: r1(a[1]), width: r1(c[0] - a[0]), height: r1(c[1] - a[1]), fill: C.shop, stroke: C.shopEdge, strokeWidth: .9, strokeDasharray: dag ? '2.5 1.5' : null })
      var lab = SHOP_LAB[i] || { at: [(r[0] + r[2]) / 2, r[3] + 4], a: 'middle' }
      if (L.narrow && NARROW_LAB[i]) lab = Object.assign({}, lab, NARROW_LAB[i])
      var cx = lab.cx != null ? L.X(lab.cx) : (a[0] + c[0]) / 2, cy = (a[1] + c[1]) / 2
      var lines = (lab.lines || [s.name]).slice()
      lines[lines.length - 1] += dag
      if ((!L.narrow && WIDE_DROP[i]) || (L.narrow && NARROW_LETTER[i])) return
      if (L.narrow && NARROW_LETTER[i]) {
        var ch = String.fromCharCode(97 + LETTER_N++)
        g.append('text').at({ x: r1(cx), y: r1(cy + 4), textAnchor: 'middle', class: 'cl-shop-s halo' }).text(ch)
        LETTERS[L.level].push([ch, s.name.replace(' · ', ', ') + dag])
      } else if (lab.flag) {
        var lx = L.X(lab.flag[0]), ly = L.Y(lab.fy != null ? lab.fy : 108 + lab.flag[1] * fsp)
        line(g, [[lx, a[1]], [lx, ly - (L.narrow ? 8 : 7.5)]], { stroke: C.shopEdge, strokeWidth: .8 })
        text(g, lx + 2, ly, lines, 'cl-shop', 'start')
      } else if (lab.corr) {
        var top = L.Y(85)
        text(g, L.X(lab.corr[0]), top + (L.narrow ? 10.2 : 10) + lab.corr[1] * cRow, lines, 'cl-shop', lab.corr[2])
      } else if (lab.inside) {
        var lh = L.narrow ? 12 : 11
        text(g, cx, cy + 3.5 - (lines.length - 1) * lh / 2, lines, lab.small ? 'cl-shop-s' : 'cl-shop', 'middle', lh)
      } else {
        var tx = L.X(lab.at[0]), ty = L.Y(lab.at[1])
        var t = text(g, tx, ty, lines, 'cl-shop', lab.a, L.narrow ? 12 : 11)
        if (lab.tick) line(g, [[L.X(lab.tick), a[1]], [L.X(lab.tick), ty + (lines.length - 1) * (L.narrow ? 12 : 11) + 3]], { stroke: C.shopEdge, strokeWidth: .8 })
        if (lab.nolead || lab.tick) return
        var bb = t.node().getBBox()
        var ex = lab.a === 'end' ? bb.x + bb.width + 2 : lab.a === 'start' ? bb.x - 2 : bb.x + bb.width / 2
        var ey = lab.a === 'middle' ? (bb.y + bb.height / 2 < cy ? bb.y + bb.height : bb.y) : Math.max(bb.y + 4, Math.min(bb.y + bb.height - 4, cy))
        var px = Math.max(a[0], Math.min(c[0], ex)), py = Math.max(a[1], Math.min(c[1], ey))
        if (Math.hypot(px - ex, py - ey) > 3) line(g, [[px, py], [ex, ey]], { stroke: C.shopEdge, strokeWidth: .8 })
      }
    })
  }

  // ---- services: restrooms, tickets, info, police, seating, TVMs -----------
  function services(g, L){
    var P = L.P
    D.services.forEach(function(s){
      if (s.level !== L.level) return
      var p = P([s.x, s.y])
      var k = g.append('g').at({ transform: 'translate(' + r1(p[0]) + ',' + r1(p[1]) + ')' })
      var map = { wc: 'WC', police: 'P', info: '?', cs: 'i' }
      if (s.type === 'seating') {
        ;[-4, 0, 4].forEach(function(dx){ k.append('rect').at({ x: dx - 1.5, y: -3, width: 3, height: 6, fill: '#8f8470' }) })
      } else if (s.type === 'tvm') {
        k.append('rect').at({ x: -3, y: -4.5, width: 6, height: 9, fill: s.label === 'LIRR' ? C.lirr : '#1d3557' })
      } else {
        var fs = 11, w = (s.type === 'wc' ? 18 : 11) * fs / 8.5, h = fs + 2.5
        k.append('rect').at({ x: -w / 2, y: -h / 2, width: w, height: h, fill: '#fff', stroke: '#1d3557', strokeWidth: 1 })
        k.append('text').at({ y: fs * .4, textAnchor: 'middle' }).st({ fontSize: fs, fontWeight: 700, fill: '#1d3557' }).text(map[s.type])
        if (s.dag) k.append('text').at({ x: w / 2 + 1, y: -2, class: 'dag halo' }).text(DAG)
      }
    })
    if (L.level === 'upper') {
      // NJT ticket windows: the counter along the S-curve, facing west
      g.append('path').at({ d: pathD(D.njt_tickets.path.map(P)), fill: 'none', stroke: '#1d3557', strokeWidth: 4.5, strokeLinecap: 'square', strokeLinejoin: 'round' })
    }
  }

  // ---- stairs, escalators, elevators, ramp ---------------------------------
  function verticals(g, L){
    var P = L.P, s = 11
    var gt = g.append('g'), gg = g.append('g')
    rampGlyph(gg, D.ramp.path.map(P), 6)
    D.vertical.forEach(function(v){
      if (v.level !== L.level) return
      if (L.x0 != null && (v.x < L.x0 - 6 || v.x > L.x1 + 6)) return
      var p = P([v.x, v.y]), dag = v.conf === 'L' || v.conf === 'U', chip = v.to === 'trk' && v.tracks && v.chip
      glyph(gg, v.type, p[0], p[1], s, { dag: dag && !chip })
      if (chip) {
        var lab = v.tracks === '1-4' ? '1–4' : v.x < -36 && v.level === 'upper' ? v.tracks.replace('/', ' | ') : v.tracks
        // phones: P6A's chip drops under its glyph, clear of the 6B chip and the crop edge; the east 9/10 chip goes
        // right of its stair, out of the mezzanine and its label
        var side = L.narrow && v.tracks === '9/10' && v.side === 'E' ? 'start' : v.chip
        var cdy = v.unit === 'P6A' ? 14 : side === 'start' && v.tracks === '9/10' && v.side === 'E' ? -13 : 0 // P6A under its glyph, clear of the 6B chip; the east 9/10 chip above the ramp's arrowhead
        trackChip(gt, side === 'end' ? p[0] - s / 2 - 1 : p[0] + s / 2 + 1 - (cdy ? s : 0), p[1] + cdy, lab + (dag ? DAG : ''), famAt(v.level, v.x, v.y), side, true)
      }
    })
    if (L.level === 'lower') station123Glyphs(gg, P, 10, ['O5/O6', 'closed32', 'U3', 'U10/U14', 'EL216', 'EL215', 'ML4'])
    D.connectors.forEach(function(c){
      var p = P(c[L.level])
      connMarker(gg, p[0], p[1], c.n, 7.5, c.conf === 'L' || c.conf === 'U')
    })
  }

  // ---- hand-placed labels and rules for each plan -------------------------
  function labels(g, L){
    var P = L.P, X = L.X, Y = L.Y
    function T(x, y, lines, cls, anchor, lh){ var p = P([x, y]); return text(g, p[0], p[1], lines, cls, anchor, lh) }
    function TR(x, y, lines, cls, ang){ var p = P([x, y]); var t = text(g, 0, 0, lines, cls, 'middle'); t.at({ transform: 'translate(' + r1(p[0]) + ',' + r1(p[1]) + ') rotate(' + ang + ')' }); return t }
    if (L.level === 'upper') {
      // phones: the title and its note sit along the hall's north wall, clear of the escalator column
      if (L.narrow) { T(-151, 125, 'Moynihan Train Hall', 'cl-hall', 'start'); T(-151, 119.5, ['Amtrak and LIRR, at street level,', 'open 5 a.m. to 1 a.m.'], 'cl-sub', 'start', 12) }
      else { T(-124, 76, 'Moynihan Train Hall', 'cl-hall', 'middle'); T(-124, 70, ['Amtrak and LIRR, at street level,', 'open 5 a.m. to 1 a.m.'], 'cl-sub', 'middle', 12) }
      T(-135, 101, ['Food hall'], 'cl-shop', 'middle')
      T(-124, 49, ['Amtrak', 'tickets'], 'cl-sub', 'middle', 11)
      T(-105, 91.6, ['LIRR', 'tickets'], 'cl-sub', 'middle', 11)
      TR(-46, 74, 'Ticketed waiting room', 'cl-sub', -90)
      if (L.narrow) {
        T(-150, 30, ['Four glass vaults overhead' + DAG + '.', 'Escalators reach tracks 5 to 16 only.'], 'cl-sub', 'start', 14)
        T(-150, 10, ['**8th Ave is the Moynihan end.**'], 'cl-rule', 'start', 14)
      } else {
        T(-96, 13, ['Four glass vaults overhead' + DAG + '. Escalators reach tracks 5 to 16 only.'], 'cl-sub', 'middle')
        T(-150, 3, ['**8th Ave is the Moynihan end.**'], 'cl-rule', 'start')
      }

      // phones: the crop's title names the hall
      if (!L.narrow) { T(89, 58, '8th Ave Concourse', 'cl-hall', 'middle'); T(89, 53.6, 'under Madison Square Garden', 'cl-sub', 'middle') }
      T(50, 99, 'West', 'cl-we', 'middle'); T(86, 99, 'East', 'cl-we', 'middle')
      // boards and the NJT counter stand inside the hall's west wall (x 42)
      boardGlyph(g, X(42.4), Y(89.6), 28, [['Trenton', '#f54f5e'], ['Dover', '#28943b']], true)
      boardGlyph(g, X(121.3), Y(70), 34, null, true)
      var tb = P([42.4, 72]), tc = P([47.2, 52])
      g.append('rect').at({ x: tb[0], y: tb[1], width: tc[0] - tb[0], height: tc[1] - tb[1], fill: '#1d3557' })
      TR(44.8, 62, 'NJT tickets', 'cl-tix', -90)

      // the corridor's own name sits at its west end; the shop names over the hall's north wall fill the rest
      if (!L.narrow) T(150.5, 81.4, ['corridor to', 'NJ Transit'], 'cl-sub', 'start', 11)
      T(201, -4, 'NJ Transit 7th Ave Concourse', 'cl-hall', 'middle')
      TR(199.5, 42.5, 'open to the mezzanine' + DAG, 'cl-void', -90)
      T(221, 34, ['ticket', 'windows'], 'cl-sub', 'start', 11)
      boardGlyph(g, X(205.6), Y(45.5), 28, [['Trenton', '#f54f5e'], ['Dover', '#28943b']], true)
      // the ramp is marked by its chevrons, its (5) marker and the legend; no word label, which read as the ticket counter

      exitTag(g, X(24), Y(133), 'nav', 'end'); T(20, 136.5, '8th Ave & 33rd St', 'cl-sub', 'end')
      exitTag(g, X(24), Y(15), 'nav', 'end'); T(20, 8, '8th Ave & 31st St', 'cl-sub', 'end')
      // phones: the 32nd St label drops under the 11 12 track number
      exitTag(g, X(262), Y(88), 'nav', 'start'); if (L.narrow) T(262, 75, ['7th Ave &', '32nd St'], 'cl-sub', 'start', 12); else T(262, 81, ['7th Ave', '& 32nd St'], 'cl-sub', 'start', 11)
      exitTag(g, X(262), Y(26), 'nav', 'start'); T(262, 19, ['7th Ave', '& 31st St'], 'cl-sub', 'start', 11)
      exitTag(g, X(185.5), Y(L.narrow ? 100.5 : 98), 'nav', 'end')
      rulesTrack(g, L)
    } else {
      TR(-39, 92, 'West End Concourse', 'cl-hall', -90)
      T(-79, 131, ['up to', 'Moynihan'], 'cl-sub', 'end', 11)
      if (L.narrow) T(-109, 22, ['**Moynihan and the**', '**West End Concourse**', '**never reach**', '**tracks 1–4.**'], 'cl-rule', 'start', 14)
      else T(-90, 10, ['**Moynihan and the West End Concourse**', '**never reach tracks 1–4.**'], 'cl-rule', 'middle', 14)
      // phones: the name runs up the west side of the concourse, clear of the stair and escalator column
      TR(L.narrow ? 57.6 : 66, 120, 'Exit Concourse', 'cl-hall', -90)
      if (!L.narrow) T(66, 97, ['every', 'platform'], 'cl-sub', 'middle', 11)
      T(100, 161, 'LIRR Concourse', 'cl-hall', 'middle')
      if (L.crop === '7th') { T(170, 157, 'LIRR Concourse', 'cl-hall', 'middle'); T(203, 83.4, 'Hilton Passageway', 'cl-hall-s', 'middle') }
      if (L.narrow) T(100, 184.5, ['**LIRR track**', '**signs are**', '**yellow' + DAG + '**'], 'cl-rule', 'start', 14)
      else T(104, 183, ['**LIRR track signs are yellow' + DAG + '**'], 'cl-rule', 'start', 14)
      T(118, 84.6, 'Hilton Passageway', 'cl-hall-s', 'middle')
      TR(129.5, 121, 'Central Corridor', 'cl-hall-s', -90)
      TR(202.4, 38, 'NJ Transit mezzanine', 'cl-hall-s', -90)
      T(222, 47, ['ramp up to the', '7th Ave Concourse'], 'cl-ramp', 'start', 11)
      if (L.narrow) T(111, 54, ['**Doors to 1/2**', '**through 9/10.**', 'Each serves both', 'tracks of one platform.'], 'cl-rule', 'middle', 14)
      else T(150, 52, ['**Doors to 1/2 through 9/10.**', 'Each serves both tracks', 'of one platform.'], 'cl-rule', 'middle', 14)
      var lb = P([143, 148]), lc = P([169, 141])
      g.append('rect').at({ x: lb[0], y: lb[1], width: lc[0] - lb[0], height: lc[1] - lb[1], fill: '#1d3557' })
      T(156, 143.1, L.narrow ? 'Tickets' : 'LIRR tickets', 'cl-tix', 'middle')
      T(216, 120, 'Restrooms' + DAG, 'cl-sub', 'middle')
      T(70, 186, ['One Penn Plaza', '& W 33rd St'], 'cl-sub', 'end', 11)
      // the 34th St entrance is north of the plan edge
      line(g, [P([233, 180]), P([233, 197])], { stroke: '#222', strokeWidth: 1.6, markerEnd: 'url(#pc-arr)' })
      T(230.5, L.narrow ? 186 : 190, L.narrow ? ['to W 34th St', '3 escalators,', 'elevator'] : ['to W 34th St', '(3 escalators, elevator)'], 'cl-sub', 'end', 11)
      T(219, 150.5, ['East End', 'Gateway'], 'cl-sub', 'end', 11)
      exitTag(g, X(100), Y(193), 'lirr', 'start')
      exitTag(g, X(244), Y(195), 'lirr', 'start')
      exitTag(g, X(236.5), Y(156.5), 'lirr', 'end')
      exitTag(g, X(-38), Y(175), 'nav', 'start'); T(-38 + 34 / (X(1) - X(0)), 172.5, '8th Ave & 33rd St', 'cl-sub', 'start') // starts past the EXIT tag
      // the 1/2/3
      var b3 = P([274.2, 194])
      ;['1', '2', '3'].forEach(function(ch, i){ bullet(g, b3[0] - 15 + i * 15, b3[1], ch, C.r123, 6.5) })
      T(267.5, 179, ['1 2 3 mezzanine'], 'cl-sub', 'middle')
      T(292, 159.5, ['free underpass'], 'cl-sub', 'end')
      T(250, 106.3, ['closed'], 'cl-void', 'end')
      var c = P([0, 186])
      ;['A', 'C', 'E'].forEach(function(ch, i){ bullet(g, c[0] - 13 + i * 13, c[1], ch, C.ace, 5.5) })
      D.arrivals.forEach(function(a){
        var p = P(a.at)
        if (a.id === 'a_s') arrival(g, p[0], p[1], a.facing, ['**From the 1 2 3**', 'through R135'], 'start', -18, L.narrow ? 38 : 25)
        else arrival(g, p[0], p[1], a.facing, ['**From the 1 2 3**', 'through R138'], 'end', -26, -14)
      })
      rulesTrack(g, L)
    }
  }
  function rulesTrack(g, L){
    var P = L.P
    var a = P([310.5, 12]), b = P([310.5, 154])
    line(g, [a, b], { stroke: '#222', strokeWidth: 1.4, markerEnd: 'url(#pc-arr)' })
    if (L.level === 'upper') {
      if (L.narrow && L.crop === '7th') text(g, L.X(L.crop === '7th' ? 257 : 150), L.Y(L.crop === '7th' ? 131 : 135), ['**Track numbers rise**', '**toward 33rd St**'], 'cl-rule', L.crop === '7th' ? 'end' : 'start', 14)
      else text(g, L.X(293.5), L.Y(140), ['**Track numbers**', '**rise toward**', '**33rd St**'], 'cl-rule', 'end', 14)
    }
  }

  // ==========================================================================
  // WALK: the 1/2/3 to NJ Transit, plan of the 7th Ave end plus a profile
  // ==========================================================================
  var STEPS = [
    { n: 1, at: [264.1, 109.5], t: ['Ride the **front car** of a downtown 1 and leave by its rear doors. On a 2 or 3, ride **car 4**. The 1 stops on the west platform, the Penn side.'] },
    { n: 2, at: [260.2, 102.6], lead: [256.5, 105.6], t: ['Go through the door under the painted IRT SUBWAY arch and **down** the narrow stair. From the 2 or 3, take the stair down, walk west under the tracks and go up three steps.'] },
    { n: 3, at: [244, 97], t: ['Pass the turnstiles' + DAG + ' and turn right. A short ramp leads gently **down** into Penn.'] },
    { n: 4, at: [226, 79], t: ['You are in the **Hilton Passageway**, facing west. Walk straight about 45 m (150 ft). Near the end, a short passage on your right leads north to the LIRR concourse.'] },
    { n: 5, at: [191, 86.2], t: ['Turn **left** into the NJ Transit link. Tracks 11 and 12 leave from here. Go **up a few steps** into the NJ Transit mezzanine, the pit.'] },
    { n: 6, at: [211, 41], t: ['Doors to the platforms line both walls. Numbers **fall** as you walk south. **9/10 is first**, on your right, then 7/8, 5/6, 3/4 and 1/2. Until your track is posted, wait here or take the ramp **up** to the 7th Ave Concourse, with more boards and the ticket windows.'] },
    { n: 7, at: [187.5, 31], atN: [195, 49], t: ['Take your track’s door **down** to the platform. You come out near the back of the train. The front is at the 8th Ave end.'] }
  ]
  function drawWalk(root, m){
    if (!root.node()) return
    root.selectAll('*').remove()
    var narrow = m === 'narrow'
    NZ = narrow
    // phones: the viewBox is the real width, so the font sizes are real px
    var W = narrow ? rootW(root) : 1340
    var x0 = narrow ? 181 : 158, x1 = narrow ? 280 : 296, y0 = -6, y1 = narrow ? 166 : 172
    var S = narrow ? (W - 16) / (x1 - x0) : 4.3
    var ox = narrow ? 8 : 20, oy = narrow ? 44 : 26 // phones: room above the plan for the glyphs at its top edge
    function X(x){ return ox + (x - x0) * S }
    function Y(y){ return oy + (y1 - y) * S }
    function P(p){ return [X(p[0]), Y(p[1])] }
    var svg = root.append('svg').at({ class: 'walk' + (narrow ? ' narrow' : '') })
    defs(svg)
    var g = svg.append('g')
    text(g, ox, 14, 'LOWER LEVEL, 7TH AVE END', 'cl-lvl')
    svg.select('defs').append('clipPath').attr('id', 'pc-wclip').append('rect').at({ x: X(x0), y: Y(y1), width: (x1 - x0) * S, height: (y1 - y0) * S })
    var gc = g.append('g').attr('clip-path', 'url(#pc-wclip)')
    gc.append('rect').at({ x: X(x0), y: Y(y1), width: (x1 - x0) * S, height: (y1 - y0) * S, fill: '#fff' })
    gc.append('rect').at({ x: X(259), y: Y(y1), width: 30.4 * S, height: (y1 - y0) * S, fill: C.street })
    ;[[0, 9], [77.2, 9], [156, 9]].forEach(function(s){ gc.append('rect').at({ x: X(x0), y: Y(s[0] + s[1]), width: (x1 - x0) * S, height: 18 * S, fill: C.street }) })
    platformBands(gc, P, 258)
    station123(gc, P, S, y1)
    var sp = D.spaces.filter(function(s){ return s.level === 'lower' && s.kind !== 'subway' && s.kind !== 'subway_free' })
    sp.forEach(function(s){ gc.append('path').at({ d: pathD(s.poly.map(P), true), fill: 'none', stroke: '#6f6758', strokeWidth: 2.6, strokeLinejoin: 'round' }) })
    sp.forEach(function(s){ gc.append('path').at({ d: pathD(s.poly.map(P), true), fill: s.kind === 'mezz' ? C.njtMid : FILL[s.rr] || C.shared }) })
    gc.append('path').at({ d: pathD(byId('mezz').poly.map(P), true), fill: 'none', stroke: C.njt, strokeWidth: 1.4 })
    subwaySpaces(gc, P)
    // the 7th Ave Concourse above, dashed, for orientation
    gc.append('path').at({ d: pathD(byId('njt7').poly.map(P), true), fill: 'none', stroke: C.njt, strokeWidth: 1.2, strokeDasharray: '5 3' })

    // trains: downtown 1 (front car red) and downtown 2/3 (car 4 red)
    D.subway123.trains.forEach(function(t){
      var w = 2.6
      for (var k = 0; k < t.cars; k++) {
        var ya = t.front + k * t.car_m + .4, yb = ya + t.car_m - .8
        if (ya > y1) break
        var a = P([t.track - w / 2, Math.min(yb, y1 + 2)]), c = P([t.track + w / 2, ya])
        gc.append('rect').at({ x: a[0], y: a[1], width: c[0] - a[0], height: c[1] - a[1], fill: k + 1 === t.ride ? C.r123 : C.train, opacity: t.line === '1' || k + 1 === t.ride ? 1 : .5 })
      }
      var tip = P([t.track, t.front - 1.6])
      gc.append('path').at({ d: 'M' + [tip[0] - 3.5, tip[1] - 3] + 'L' + [tip[0], tip[1] + 2] + 'L' + [tip[0] + 3.5, tip[1] - 3], fill: 'none', stroke: '#333', strokeWidth: 1.4 })
    })

    // route from the downtown 1, and the 2/3 variant (dashed)
    var route = D.subway123.route_1.concat([[240, 86.5], [200, 86.5], [200, 71], [200, 40]])
    gc.append('path').at({ d: pathD(route.map(P)), fill: 'none', stroke: '#fff', strokeWidth: 9, strokeLinejoin: 'round' })
    gc.append('path').at({ d: pathD(route.map(P)), fill: 'none', stroke: C.r123, strokeWidth: 4.5, strokeLinejoin: 'round', markerEnd: 'url(#pc-arr-r)' })
    gc.append('path').at({ d: pathD(D.subway123.route_23.map(P)), fill: 'none', stroke: C.r123, strokeWidth: 2.4, strokeDasharray: '4 3', strokeLinejoin: 'round' })
    var up = [[205.5, 52], [212.5, 52.6], [218, 57], [218.4, 64]]
    gc.append('path').at({ d: pathD(up.map(P)), fill: 'none', stroke: C.r123, strokeWidth: 2, strokeDasharray: '4 3' })

    // glyphs
    var gs = g.append('g'), gt = g.append('g')
    var s = narrow ? 10 : 13
    rampGlyph(gs, D.ramp.path.map(P), narrow ? 6 : 9)
    D.vertical.forEach(function(v){
      if (v.level !== 'lower' || v.x < x0 || v.x > x1 || v.y > y1) return
      var p = P([v.x, v.y]), dag = v.conf === 'L' || v.conf === 'U', chip = v.to === 'trk' && v.tracks && v.chip
      glyph(gs, v.type, p[0], p[1], s, { dag: dag && !chip })
      if (chip) {
        trackChip(gt, v.chip === 'end' ? p[0] - s / 2 - 1 : p[0] + s / 2 + 1, p[1], v.tracks + (dag ? DAG : ''), famAt('lower', v.x, v.y), v.chip, narrow)
      }
    })
    station123Glyphs(gs, P, s)
    D.shops.forEach(function(sh){
      if (sh.level !== 'lower' || sh.rect[0] < x0) return
      var a = P([sh.rect[0], sh.rect[3]]), c = P([sh.rect[2], sh.rect[1]])
      gs.append('rect').at({ x: a[0], y: a[1], width: c[0] - a[0], height: c[1] - a[1], fill: C.shop, stroke: C.shopEdge, strokeDasharray: sh.status === 'U' ? '2.5 1.5' : null })
    })
    // labels
    function T(x, y, lines, cls, anchor, lh){ var p = P([x, y]); return text(g, p[0], p[1], lines, cls, anchor, lh) }
    function TR(x, y, lines, cls, ang){ var p = P([x, y]); var t = text(g, 0, 0, lines, cls, 'middle'); t.at({ transform: 'translate(' + r1(p[0]) + ',' + r1(p[1]) + ') rotate(' + ang + ')' }); return t }
    var big = narrow ? 'cl-hall-n' : 'cl-hall', sub = narrow ? 'cl-sub-n' : 'cl-sub'
    // inside the passageway, between the route (y 86.5) and the south wall (y 82)
    if (narrow) T(220, 82.6, 'Hilton Passageway', 'cl-sub-n', 'middle')
    else T(222, 82.9, 'Hilton Passageway', 'cl-hall-s', 'middle')
    TR(200, 23.5, narrow ? 'NJT mezzanine' : 'NJ Transit mezzanine', narrow ? big : 'cl-hall-s', -90)
    T(205, 162, 'LIRR Concourse', big, 'middle')
    T(222, narrow ? 112.6 : 125.5, ['yellow track signs' + DAG], sub, 'middle')
    T(222, 8, ['7th Ave Concourse', 'one floor up'], sub, 'start', narrow ? 12 : 13)
    T(222, narrow ? 47 : 49, ['ramp up'], narrow ? 'cl-sub-n' : 'cl-ramp', 'start')
    T(208, 70, ['steps up'], narrow ? 'cl-sub-n' : 'cl-ramp', 'start')
    if (!narrow) {
      T(246.5, 145.5, ['Tracks Raw Bar'], 'cl-shop', 'middle')
      T(235.5, 74.5, ['Pret' + DAG], 'cl-shop', 'middle')
      T(250.5, 106.3, ['closed'], 'cl-void', 'end')
      T(252, 80, ['turnstiles' + DAG], 'cl-sub', 'middle')
      T(291, 93, ['paid underpass'], 'cl-sub', 'end')
      T(291, 163, ['free underpass'], 'cl-sub', 'end')
    } else {
      // phones: the same names, moved clear of each other
      T(246.5, 146.6, ['Tracks', 'Raw Bar'], 'cl-shop', 'middle', 12)
      T(235.5, 72.4, ['Pret' + DAG], 'cl-shop', 'middle')
      T(250.5, 106.3, ['closed'], 'cl-void', 'end')
      T(252, 79.6, ['turnstiles' + DAG], 'cl-sub-n', 'middle')
    }
    T(274.2, 30, ['7th Ave'], narrow ? 'cl-sub-n' : 'cl-street', 'middle')
    var b = P([narrow ? 272 : 281.5, 140]), bs = narrow ? 18 : 13
    ;['1', '2', '3'].forEach(function(ch, i){ bullet(g, b[0] - bs + i * bs, b[1], ch, C.r123, 6.5) })
    if (!narrow) D.subway123.trains.forEach(function(t){
      var p = P([t.track, t.line === '1' ? 140 : 152])
      g.append('text').at({ class: 'cl-tix', textAnchor: 'middle', transform: 'translate(' + r1(p[0] + 3.2) + ',' + r1(p[1]) + ') rotate(-90)' }).text(t.line === '1' ? 'downtown 1' : 'downtown 2 3')
    })
    T(x0 + 2, 158.5, 'W 33rd St', 'cl-street', 'start'); if (!narrow) T(x0 + 2, 71, 'W 32nd St', 'cl-street', 'start'); T(x0 + 2, -2, 'W 31st St', 'cl-street', 'start')
    // step markers
    STEPS.forEach(function(st){
      var p = P(narrow && st.atN ? st.atN : st.at)
      if (st.lead) { var q = P(st.lead); line(g, [p, q], { stroke: C.r123, strokeWidth: 1.6 }) }
      var k = g.append('g').at({ transform: 'translate(' + r1(p[0]) + ',' + r1(p[1]) + ')' })
      k.append('rect').at({ x: -9, y: -9, width: 18, height: 18, fill: C.r123, stroke: '#fff', strokeWidth: 2 })
      k.append('text').at({ y: 4.5, textAnchor: 'middle' }).st({ fontSize: 13, fontWeight: 700, fill: '#fff' }).text(st.n)
    })
    var yPlanEnd = Y(y0) + 6
    var H
    if (!narrow) {
      var tx = X(x1) + 34, ty = oy + 6
      text(g, tx, ty, 'STEP BY STEP', 'cl-lvl')
      ty += 26
      STEPS.forEach(function(st){
        var k = g.append('g').at({ transform: 'translate(' + r1(tx + 9) + ',' + r1(ty - 4) + ')' })
        k.append('rect').at({ x: -9, y: -9, width: 18, height: 18, fill: C.r123 })
        k.append('text').at({ y: 4.5, textAnchor: 'middle' }).st({ fontSize: 13, fontWeight: 700, fill: '#fff' }).text(st.n)
        var lines = wrapWords(st.t[0], 62)
        text(g, tx + 28, ty, lines, 'cl-step', 'start', 18)
        ty += lines.length * 18 + 12
      })
      var pr = profile(g, tx, ty + 14, W - tx - 20, false)
      H = Math.max(yPlanEnd, pr + 10)
    } else {
      H = yPlanEnd
    }
    svg.attr('viewBox', [0, 0, W, Math.ceil(H)].join(' '))
    if (narrow) {
      var ol = root.append('ol').at({ class: 'walk-steps' })
      STEPS.forEach(function(st){ ol.append('li').html(st.t[0].replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')) })
      var sv2 = root.append('svg').at({ class: 'walk narrow' })
      var g2 = sv2.append('g')
      var h2 = profile(g2, 8, 22, W - 16, true)
      sv2.attr('viewBox', [0, 0, W, Math.ceil(h2 + 8)].join(' '))
    }
    NZ = false
  }
  function wrapWords(s, n){
    var words = s.split(' '), out = [], cur = ''
    words.forEach(function(w){
      var plain = (cur + ' ' + w).replace(/\*\*/g, '')
      if (cur && plain.length > n) { out.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w
    })
    if (cur) out.push(cur)
    var open = false
    return out.map(function(l){
      if (open) l = '**' + l
      var c = (l.match(/\*\*/g) || []).length
      open = c % 2 === 1
      return open ? l + '**' : l
    })
  }
  // side profile of the walk from a downtown 1: depth below the street at 7th
  // Ave & 32nd St (11.7 m) against metres walked. Heights are stretched 4x at both widths.
  // z (m NAVD88, research/ultra/INDEX.md N2): 1/2/3 platform 7.0, R135 and the
  // Hilton Passageway about 3.0, mezzanine 5.0 (+-0.7, estimate), 7th Ave
  // Concourse 6.5 (+-1, estimate), Penn platforms -1.1.
  function profile(g, x, y, w, narrow){
    var cls = narrow ? 'cl-sub-n' : 'cl-sub'
    var STREET = 11.7
    function dep(z){ return STREET - z }
    text(g, x, y, 'THE SAME WALK FROM THE SIDE', 'cl-lvl')
    text(g, x, y + 17, narrow ? ['Down, gently down, a few steps up,', 'then down to the train.'] : ['Down a stair, gently down a ramp into Penn, up a few steps, then down to the train.'], cls, 'start', 14)
    y += narrow ? 34 : 20
    // west is to the left, as on the plan beside it: the walk starts at the right, at the 1 2 3
    var rm = narrow ? 34 : 40
    var dmax = 15, dist = 112
    var sx = (w - rm - 8) / dist, sy = sx * 4
    var top = y + 22
    var x0 = x + 4
    function Xd(v){ return x0 + (dist - v) * sx }
    function Yd(d){ return top + d * sy }
    var flipA = function(a){ return a === 'start' ? 'end' : a === 'end' ? 'start' : a }
    // depth axis in feet, on the right
    ;[0, 15, 30, 45].forEach(function(ft){
      var d = ft * .3048, yy = Yd(d)
      g.append('line').at({ x1: x0, x2: x0 + dist * sx + 4, y1: yy, y2: yy, stroke: ft ? '#eee' : '#999', strokeWidth: 1 })
      text(g, x0 + dist * sx + 7, yy + 3.5, ft ? ft + ' ft' : 'street', cls, 'start')
    })
    text(g, x0, Yd(0) - 5, '← West', cls, 'start')
    function slab(a, b, z, fill, label, dag, below, anchor){
      var yy = Yd(dep(z))
      g.append('rect').at({ x: Xd(b), y: yy, width: (b - a) * sx, height: 5, fill: fill, stroke: '#6f6758', strokeWidth: .8 })
      var lx = anchor === 'end' ? Xd(b) : anchor === 'start' ? Xd(a) : Xd((a + b) / 2)
      if (label) text(g, lx, below === 'lift' ? yy - 13 : below ? yy + 17 : yy - 5, label + (dag ? DAG : ''), cls, flipA(anchor) || 'middle')
    }
    // walked distances (m, approximate): car door 0, stair 3-10, ramp to the
    // turnstiles 10-22, door 30, Hilton to the NJT passage 76, steps 90-93,
    // 9/10 doors 95, escalator down to 106
    slab(0, 12, 7.0, C.subPaid, '1 2 3 platform', false, 'lift', 'start')
    slab(9, 31, 3.15, C.subPaid, narrow ? 'R135' : 'R135 turnstiles', false, true, narrow ? 'end' : undefined)
    slab(31, 90, 3.0, C.shared, 'Hilton Passageway', false, true)
    slab(92, 112, 5.0, C.njtMid, narrow ? 'pit' : 'NJT mezzanine', true, narrow, 'end') // phones: under its bar, clear of the concourse bar just above
    slab(84, 112, 6.5, C.njtTint, narrow ? '7th Ave Concourse' : '7th Ave Concourse', true, false, 'end')
    slab(96, 112, -1.1, '#d6d1c5', narrow ? 'NJT platform' : 'NJ Transit platform, tracks 1–12', false, true, 'end')
    // the route rides on the floors (its stroke sits on each slab's top)
    var R = [[0, 7.0], [3, 7.0], [10, 3.3], [22, 3.25], [30, 3.0], [90, 3.0], [92.5, 5.0], [95, 5.0], [106, -1.1], [111, -1.1]]
    g.append('path').at({ d: 'M' + R.map(function(p){ return [r1(Xd(p[0])), r1(Yd(dep(p[1])) - 1.6)] }).join('L'), fill: 'none', stroke: C.r123, strokeWidth: 3, strokeLinejoin: 'round', markerEnd: 'url(#pc-arr-r)' })
    // each verb beside its own segment
    var notes = narrow
      ? [[7, 5.6, 'stair', 'end'], [17, 4.4, 'ramp', 'middle'], [88, 4.3, 'up', 'start'], [98, 0.6, 'down', 'start']]
      : [[9, 5.4, 'down a stair', 'end'], [21, 4.0, 'gently down', 'middle'], [90, 4.1, 'up a few steps', 'start'], [102.5, 1.8, 'down to the train', 'start']]
    notes.forEach(function(n){ text(g, Xd(n[0]) + (n[3] === 'start' ? 6 : n[3] === 'end' ? -6 : 0), Yd(dep(n[1])), n[2], narrow ? 'cl-step-n' : 'cl-step-b', n[3]) })
    var foot = Yd(dmax) + 18
    text(g, x, foot, narrow ? ['Heights are stretched four times. The', 'pit (mezzanine) and concourse heights' + DAG + ' are', 'estimates.'] : ['Heights are stretched four times. The heights of the mezzanine and the 7th Ave Concourse' + DAG + ' are estimates.'], cls, 'start', 14)
    return foot + (narrow ? 32 : 6)
  }
})()
