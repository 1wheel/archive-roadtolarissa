// style-cooper: homage to Muriel Cooper, David Small & Suguru Ishizaki's Information Landscapes
// (MIT Visible Language Workshop, 1994). Shows stand as translucent type planes in depth by year,
// each with a tower of its works; a work that reappears in a later show draws a thread to it.
// Far away it is lines, up close it is type (level of detail by distance, as in the VLW demos).
window.views = window.views || {}
window.views['style-cooper'] = function(sel, data){
  var Y0 = 1929, Y1 = 2026, YS = 12, LANE = 72, SLOT = 0.8, TW = 18, NEAR = 4
  var C = {bg: '#06080c', show: '#f3efe6', red: '#ff5a3c', blue: '#6c9cff', yellow: '#ffd23a', dim: '#7f8899', grid: '#1c2433'}
  var FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches

  var works = data.works || {}
  var shows = (data.shows || []).filter(s => (s.fit == 'core' || s.fit == 'borderline') && +s.year >= Y0 && +s.year <= Y1)
  if (!shows.length) return
  var byId = {}
  shows.forEach(s => byId[s.id] = s)

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function curs(s){ return (s.curators || []).map(c => typeof c == 'string' ? c : (c && c.name) || '').filter(c => c && !/^Research Assistant$/i.test(c)) }
  // first clause of a title; gallery numbers ("513: Design for Modern Life") and series heads ("Inbox: …") keep the next clause
  function short(t){
    var p = String(t || '').split(/: | — | \(/).map(x => x.trim())
    if (/^\d+$/.test(p[0]) && p[1]) return p[1]
    if (/^(Inbox|Items|Projects)$/.test(p[0]) && p[1]) return p[0] + ': ' + p[1]
    return p[0]
  }
  var LANES = ['Painting & Sculpture', 'Drawings & Prints', 'Paola Antonelli', 'Architecture & Design', 'Photo, film, media', 'Other']
  var LANES_SHORT = ['Painting', 'Prints', 'Antonelli', 'Design', 'Media', 'Other']
  function laneOf(s){
    if (curs(s).some(c => /Antonelli/.test(c))) return 2
    var d = s.department || ''
    if (/Architecture/.test(d)) return 3
    if (/Drawing|Print/.test(d)) return 1
    if (/Painting|Sculpture/.test(d)) return 0
    if (/Photo|Film|Media/.test(d)) return 4
    return 5
  }
  function zOfYear(t){ return (t - Y0) * YS }

  shows.forEach(s => {
    var m = +String(s.start || '').slice(5, 7) || 6
    s._z = zOfYear(+s.year + (m - .5) / 12)
    s._lane = laneOf(s)
    s._name = short(s.title) || s.id
    s._pa = s._lane == 2
  })
  // within a lane, shows a year or so apart step sideways so their towers don't stack
  d3.range(LANES.length).forEach(li => {
    var placed = []
    shows.filter(s => s._lane == li).sort((a, b) => a._z - b._z).forEach((s, i) => {
      var o = [0, -24, 24].find(o => !placed.some(p => p.o == o && s._z - p.z < YS * 1.6))
      if (o == null) o = [0, -24, 24][i % 3]
      placed.push({o: o, z: s._z})
      s._x = (li - 2.5) * LANE + o - TW / 2
    })
  })

  // threads: each work, consecutive pairs of the shows it was in
  var links = [], reused = {}
  d3.entries(works).forEach(e => {
    var ss = (e.value && e.value.shows || []).filter(id => byId[id]).sort((a, b) => byId[a]._z - byId[b]._z)
    for (var i = 1; i < ss.length; i++){
      links.push({w: e.key, a: byId[ss[i - 1]], b: byId[ss[i]]})
      reused[e.key] = 1
    }
  })
  shows.forEach(s => {
    var ids = (s.work_ids || []).filter(id => works[id])
    links.forEach(l => { if ((l.a == s || l.b == s) && ids.indexOf(l.w) < 0) ids.push(l.w) })
    var firstZ = id => d3.min((works[id].shows || []).filter(x => byId[x]).map(x => byId[x]._z)) || 0
    ids.sort((a, b) => (reused[b] ? 1 : 0) - (reused[a] ? 1 : 0) || firstZ(a) - firstZ(b) || (works[a].year_made || 3000) - (works[b].year_made || 3000))
    s._rows = ids
    s._slot = {}
    ids.forEach((id, i) => s._slot[id] = i)
    s._give = links.filter(l => l.a == s).length
    s._recv = links.filter(l => l.b == s).length
    s._nReused = ids.filter(id => reused[id]).length
    s._cooper = /Muriel Cooper/.test(s.title || '')
    s._sign = s.fit == 'core' || ids.length >= 60 || s._give + s._recv >= 10 || s._cooper
  })
  function rowY(i){ return 4 + i * SLOT }
  var before = links.filter(l => +l.a.year < 2005).length, after = links.length - before

  // ---- DOM
  sel.html('').classed('v-cooper', true)
  sel.append('h3').text('Ninety-seven years of shows in depth, and the works they hand on')
  sel.append('div.sc-credit').text('after Muriel Cooper, David Small & Suguru Ishizaki (MIT Visible Language Workshop), Information Landscapes, 1994')
  var controls = sel.append('div.sc-controls')
  var tg = controls.append('div.sc-toggle')
  var flyBtn = tg.append('button').text('Fly through').on('click', () => startFly())
  var overBtn = tg.append('button').text('Overview').on('click', () => toOverview())
  var slider = controls.append('input').attr('type', 'range').attr('min', Y0).attr('max', Y1).attr('step', .1).attr('aria-label', 'Year')
  var readout = controls.append('span.sc-year')
  var stat = controls.append('span.sc-stat')
  stat.append('span').text('works handed to a later show  ')
  stat.append('b').text('1929–2004 ' + before)
  stat.append('span').text('  ·  ')
  stat.append('b').text('2005–2026 ' + after)
  stat.selectAll('b').st({whiteSpace: 'nowrap'})

  var wrap = sel.append('div.sc-wrap')
  var canvas = wrap.append('canvas').node()
  var ctx = canvas.getContext('2d')
  var tt = d3.select('body').selectAll('.sc-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip sc-tt tooltip-hidden').merge(tt)

  var W, H, dpr, focal
  function size(){
    W = Math.max(300, Math.min(1000, wrap.node().clientWidth || 1000))
    H = W < 600 ? 470 : 580
    dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    focal = Math.min(W, H) * 1.2
    canvas.width = W * dpr; canvas.height = H * dpr
    canvas.style.width = W + 'px'; canvas.style.height = H + 'px'
    wrap.st({height: H})
  }
  size()

  // ---- cameras
  var mode = 'over', t = Y0 + 2, flying = false, yawOff = 0, focusShow = null
  var maxZ = zOfYear(Y1 + 1)
  function camFly(t){ return {x: 0, y: 20, z: zOfYear(t), yaw: .3, pitch: .2, dist: W < 600 ? 165 : 240, zoom: 1, fogA: 390, fogS: 420, nf: 0, ox: 0, oy: 0} }
  // scale and shift the overview so the towers, ground and year rules fill the canvas
  function fit(c){
    var keep = cam, ky = yawOff
    cam = Object.assign({}, c, {ox: 0, oy: 0}); yawOff = 0; setupCam()
    var pts = [], Lx = -3 * LANE, Rx = 3 * LANE
    ;[Lx - 40, Rx].forEach(x => [-26, maxZ].forEach(z => pts.push(proj(x, 0, z))))
    shows.forEach(s => { pts.push(proj(s._x, rowY(Math.max(1, s._rows.length)), s._z)); pts.push(proj(s._x + TW, 0, s._z)) })
    var x0 = d3.min(pts, p => p[0]), x1 = d3.max(pts, p => p[0]), y0 = d3.min(pts, p => p[1]), y1 = d3.max(pts, p => p[1])
    var m = W < 600 ? [34, 12, 14, 12] : [34, 120, 18, 30] // top right bottom left, room for the signs
    var k = Math.min((W - m[1] - m[3]) / (x1 - x0), (H - m[0] - m[2]) / (y1 - y0))
    cam = keep; yawOff = ky
    return Object.assign(c, {zoom: c.zoom * k, ox: m[3] + (W - m[1] - m[3]) / 2 - W / 2 - k * ((x0 + x1) / 2 - W / 2), oy: m[0] + (H - m[0] - m[2]) / 2 - H / 2 - k * ((y0 + y1) / 2 - H / 2)})
  }
  function camOver(){
    var zoom = 2.6
    if (W < 600){
      // phone: look down the time axis so 1929 sits at the bottom and 2026 at the top
      var dist = 1.0 * (maxZ * Math.sin(.75) + 200) * focal * zoom / H
      return fit({x: 0, y: 40, z: maxZ * .5, yaw: .22, pitch: .75, dist: dist, zoom: zoom, fogA: dist + 900, fogS: 1000, nf: 0})
    }
    var span = maxZ * Math.sin(.8) + LANE * 6 * Math.cos(.8)
    var dist = 1.12 * span * focal * zoom / W
    return fit({x: 0, y: 70, z: maxZ * .5, yaw: .8, pitch: .36, dist: dist, zoom: zoom, fogA: dist + 900, fogS: 1000, nf: 0})
  }
  function camFocus(s){
    var r = Math.max(6, Math.min(s._nReused || s._rows.length, 22))
    return {x: s._x + TW + (W < 600 ? 8 : 12), y: rowY(r / 2), z: s._z, yaw: .38, pitch: .05, dist: W < 600 ? 28 : 48, zoom: 1, fogA: 300, fogS: 500, nf: W < 600 ? 23 : 41, ox: 0, oy: 0}
  }
  var cam, anim = null
  cam = camOver()
  function lerp(a, b, k){ var o = {}; for (var key in b) o[key] = a[key] + (b[key] - a[key]) * k; return o }
  function go(to, dur, cb){ anim = {from: Object.assign({}, cam), to: to, t0: performance.now(), dur: dur, cb: cb}; kick() }

  function startFly(){
    focusShow = null
    if (t >= Y1 - .5) t = Y0 + 2
    mode = 'fly'; flying = false
    go(camFly(t), 1400, () => { flying = true; last = null })
    syncUI()
  }
  function toOverview(){
    mode = 'over'; flying = false; focusShow = null
    go(camOver(), 1600)
    syncUI()
  }
  function toFocus(s){
    mode = 'focus'; flying = false; focusShow = s
    go(camFocus(s), 1200)
    syncUI()
  }
  function syncUI(){
    flyBtn.classed('on', mode == 'fly').text(mode == 'fly' && flying ? 'Pause' : 'Fly through')
    overBtn.classed('on', mode == 'over')
    slider.property('value', mode == 'focus' ? focusShow.year : t)
    readout.text(mode == 'over' ? '1929–2026' : mode == 'focus' ? focusShow.year : Math.floor(t))
  }
  flyBtn.on('click', () => {
    if (mode == 'fly' && flying){ flying = false; syncUI(); return }
    if (mode == 'fly' && !anim){ if (t >= Y1 - .5) t = Y0 + 2; flying = true; last = null; kick(); syncUI(); return }
    startFly()
  })
  slider.on('input', function(){
    t = +this.value; mode = 'fly'; flying = false; anim = null; focusShow = null
    cam = camFly(t); syncUI(); kick()
  })

  // ---- projection
  var E, F, R, U, f
  function setupCam(){
    var cp = Math.cos(cam.pitch), yaw = Math.max(-1.35, Math.min(1.35, cam.yaw + yawOff))
    E = [cam.x + cam.dist * Math.sin(yaw) * cp, cam.y + cam.dist * Math.sin(cam.pitch), cam.z - cam.dist * Math.cos(yaw) * cp]
    F = norm([cam.x - E[0], cam.y - E[1], cam.z - E[2]])
    R = norm([F[2], 0, -F[0]])
    U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]]
    f = focal * cam.zoom
  }
  function norm(v){ var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
  function proj(x, y, z){
    var px = x - E[0], py = y - E[1], pz = z - E[2]
    var d = px * F[0] + py * F[1] + pz * F[2]
    return [W / 2 + cam.ox + f * (px * R[0] + py * R[1] + pz * R[2]) / d, H * .5 + cam.oy - f * (px * U[0] + py * U[1] + pz * U[2]) / d, d]
  }
  function depth(x, y, z){ return (x - E[0]) * F[0] + (y - E[1]) * F[1] + (z - E[2]) * F[2] }
  // far fog, plus (in close-up) a near fade so towers between the eye and the focused show step aside
  function fog(d){ return Math.max(0, Math.min(1, 1 - (d - cam.fogA) / cam.fogS)) * (cam.nf > 1 ? Math.max(0, Math.min(1, (d - cam.nf * .6) / (cam.nf * .3))) : 1) }
  // 3D segment clipped at the near plane, in screen coords
  function seg(a, b){
    var da = depth(a[0], a[1], a[2]), db = depth(b[0], b[1], b[2])
    if (da < NEAR && db < NEAR) return null
    if (da < NEAR || db < NEAR){
      var k = (NEAR - da) / (db - da), p = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
      if (da < NEAR) a = p; else b = p
    }
    var pa = proj(a[0], a[1], a[2]), pb = proj(b[0], b[1], b[2])
    return [pa, pb]
  }

  var widthCache = {}
  function tw(txt){
    if (widthCache[txt] == null){ ctx.font = '10px ' + FONT; widthCache[txt] = ctx.measureText(txt).width }
    return widthCache[txt]
  }
  var VX = [1, 0, 0], VY = [0, 1, 0], VZ = [0, 0, 1]
  // a type plane: baseline-left at P, running along ex, glyphs rising along ey, h world units tall (10px local font)
  function plane(o){
    var w = tw(o.txt), u = o.h / 10, ex = o.ex, ey = o.ey
    var x = o.x, y = o.y, z = o.z
    if (o.align == 'end'){ x -= ex[0] * w * u; y -= ex[1] * w * u; z -= ex[2] * w * u }
    if (o.align == 'middle'){ x -= ex[0] * w * u / 2; y -= ex[1] * w * u / 2; z -= ex[2] * w * u / 2 }
    var p0 = proj(x, y, z)
    if (p0[2] < NEAR) return null
    var p1 = proj(x + ex[0] * w * u, y + ex[1] * w * u, z + ex[2] * w * u)
    var p2 = proj(x + ey[0] * o.h, y + ey[1] * o.h, z + ey[2] * o.h)
    if (p1[2] < NEAR || p2[2] < NEAR) return null
    var a = (p1[0] - p0[0]) / w, b = (p1[1] - p0[1]) / w, c = -(p2[0] - p0[0]) / 10, d = -(p2[1] - p0[1]) / 10
    var px = Math.hypot(c, d) * 7.2
    if (!(px > 0) || px > 400) return null
    var xs = [], ys = []
    ;[[0, -7.6], [w, -7.6], [0, 2.2], [w, 2.2]].forEach(q => { xs.push(a * q[0] + c * q[1] + p0[0]); ys.push(b * q[0] + d * q[1] + p0[1]) })
    o.m = [a, b, c, d, p0[0], p0[1]]
    o.px = px
    o.depth = p0[2]
    o.box = [d3.min(xs), d3.min(ys), d3.max(xs), d3.max(ys)]
    return o
  }
  function onScreen(b){ return b[0] >= 2 && b[2] <= W - 2 && b[1] >= 2 && b[3] <= H - 2 }

  var hover = null, hits = []
  function render(){
    setupCam()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = C.bg
    ctx.fillRect(0, 0, W, H)
    var hs = hover && hover.show, hw = hover && hover.work
    var fs = mode == 'focus' && focusShow, kin = {}
    if (fs) links.forEach(l => { if (l.a == fs) kin[l.b.id] = 1; if (l.b == fs) kin[l.a.id] = 1 })
    function lit(s){ return !fs || s == fs ? 1 : kin[s.id] ? .45 : .12 }
    var Lx = -3 * LANE, Rx = 3 * LANE

    // ground grid: decade rules across the lanes, lane rules along time
    ctx.lineWidth = 1
    function line3(a, b, color, alpha){
      var s = seg(a, b)
      if (!s || alpha <= .01) return
      ctx.globalAlpha = alpha
      ctx.strokeStyle = color
      ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]); ctx.lineTo(s[1][0], s[1][1]); ctx.stroke()
    }
    for (var yr = 1930; yr <= 2020; yr += 10){
      var z = zOfYear(yr)
      line3([Lx, 0, z], [Rx, 0, z], C.grid, fog(depth(0, 0, z)))
    }
    for (var li = 0; li <= LANES.length; li++){
      for (var yr = Y0; yr < Y1 + 1; yr += 4){
        var z0 = zOfYear(yr), z1 = zOfYear(Math.min(Y1 + 1, yr + 4))
        line3([Lx + li * LANE, 0, z0], [Lx + li * LANE, 0, z1], C.grid, .8 * fog(depth(Lx + li * LANE, 0, (z0 + z1) / 2)))
      }
    }

    // type candidates
    var items = []
    for (var yr = 1930; yr <= 2020; yr += 10){
      items.push({txt: String(yr), x: Lx - 6, y: 0, z: zOfYear(yr) + 3.5, ex: VX, ey: VZ, h: mode == 'over' ? 26 : 16, align: 'end', color: C.dim, pri: 0, min: 5})
    }
    var laneZ = Math.max(-26, Math.min(maxZ, E[2] + 105))
    var laneH = Math.max(W < 600 ? 7 : 5.5, Math.min(W < 600 ? 26 : 34, 40 * depth(0, 0, laneZ) / f))
    // each lane name fits its lane: full name if it can, else the short one, never wider than the lane
    LANES.forEach((name, i) => {
      var fitH = n => LANE * 1.85 * 10 / tw(n) // neighbours sit on staggered rows, so a name may span two lanes
      if (fitH(name) < laneH) name = LANES_SHORT[i]
      items.push({txt: name, x: Lx + (i + .5) * LANE, y: 0, z: laneZ - (i % 2) * Math.min(laneH, 20) * 1.2, ex: VX, ey: VZ, h: Math.min(laneH, fitH(name)), align: 'middle', color: i == 2 ? C.red : C.dim, pri: i == 2 ? .2 : 1, min: 3})
    })
    var signH = W < 600 ? 26 : 14
    shows.forEach(s => {
      var col = s._pa ? C.red : C.show, other = fs && s != fs
      // the focused show's name moves under its own column of work titles, where the close camera can see it
      items.push({txt: s._name, x: s == fs ? s._x + TW + 1.2 : s._x, y: s == fs ? 1.2 : .5, z: s._z, ex: VX, ey: VY, h: s == fs ? (W < 600 ? 1.1 : 1.7) : 3.4, color: col, pri: s == fs ? .5 : s.id == '5926' || s._cooper ? 1.8 : s.fit == 'core' ? 1.9 : 2, min: 4.4, show: s, kind: 'title', a: .92 * lit(s)})
      // far away the name rises to the top of the tower at sign size (level of detail swap with the base title)
      // signs right of centre hang leftward from the tower so they stay on the canvas
      var signEnd = s._sign && mode != 'focus' && proj(s._x, 0, s._z)[0] > W * .55
      if (s._sign && mode != 'focus') items.push({txt: s._name, x: signEnd ? s._x + TW : s._x, align: signEnd ? 'end' : null, y: rowY(s._rows.length) + 2.5, z: s._z, ex: VX, ey: VY, h: signH, color: col, pri: 1.5, min: 5.5, max: 4.4 * signH / 3.4, show: s, kind: 'sign'})
      var cu = curs(s).slice(0, 3).join(', ')
      if (cu && !other) items.push({txt: cu, x: s._x, y: 0, z: s._z - 1.2, ex: VX, ey: VZ, h: 1.6, color: s._pa ? C.red : C.dim, pri: 3, min: 5.5, show: s, kind: 'cur', a: .75})
      var nShow = other ? 0 : s._rows.length
      for (var i = 0; i < nShow; i++){
        var w = works[s._rows[i]]
        var lab = short(w.title) || ''
        if (!lab) continue
        var maxL = W < 600 ? 30 : 46
        if (lab.length > maxL) lab = lab.slice(0, maxL - 2) + '…'
        var yy = w.year_made ? '  ' + w.year_made : ''
        items.push({txt: lab + yy, x: s._x + TW + 1.2, y: rowY(i) - SLOT * .3, z: s._z, ex: VX, ey: VY, h: .72, color: reused[s._rows[i]] ? C.yellow : C.blue, pri: 4, min: 6, show: s, work: s._rows[i], kind: 'work'})
      }
    })
    var vis = []
    items.forEach(o => {
      var d0 = depth(o.x, o.y, o.z)
      if (d0 < NEAR || fog(d0) <= .15) return
      if (o.kind == 'work' && f * o.h / d0 < o.min * .8) return
      if (!plane(o) || o.px < o.min || (o.max && o.px > o.max) || !onScreen(o.box)) return
      vis.push(o)
    })
    vis.sort((a, b) => a.pri - b.pri || a.depth - b.depth)
    var placed = [], cell = 40, grid = {}
    function free(b){
      var pad = 1.5
      for (var gx = Math.floor(b[0] / cell); gx <= Math.floor(b[2] / cell); gx++) for (var gy = Math.floor(b[1] / cell); gy <= Math.floor(b[3] / cell); gy++){
        var l = grid[gx + ',' + gy]
        if (l) for (var j = 0; j < l.length; j++){ var q = l[j]; if (b[0] < q[2] + pad && b[2] > q[0] - pad && b[1] < q[3] + pad && b[3] > q[1] - pad) return false }
      }
      return true
    }
    function take(b){
      for (var gx = Math.floor(b[0] / cell); gx <= Math.floor(b[2] / cell); gx++) for (var gy = Math.floor(b[1] / cell); gy <= Math.floor(b[3] / cell); gy++){
        var k = gx + ',' + gy; (grid[k] = grid[k] || []).push(b)
      }
    }
    var shown = []
    vis.forEach(o => {
      if (o.box[2] - o.box[0] > W * 3) return
      if (!free(o.box)) return
      take(o.box); shown.push(o)
    })

    // threads
    var focusDim = hs || hw
    links.forEach(l => {
      var on = hw ? l.w == hw : hs ? (l.a == hs || l.b == hs) : fs ? (l.a == fs || l.b == fs) : false
      var ia = l.a._slot[l.w], ib = l.b._slot[l.w]
      var a = [l.a._x + TW / 2, rowY(ia), l.a._z], b = [l.b._x + TW / 2, rowY(ib), l.b._z]
      var s = seg(a, b)
      if (!s) return
      var fa = Math.max(fog(s[0][2]), fog(s[1][2]))
      ctx.globalAlpha = fa * (on ? .95 : focusDim || fs ? .05 : .3)
      ctx.strokeStyle = C.yellow
      ctx.lineWidth = on ? 1.4 : .8
      ctx.beginPath(); ctx.moveTo(s[0][0], s[0][1]); ctx.lineTo(s[1][0], s[1][1]); ctx.stroke()
    })

    // towers, far to near; each work a rule
    hits = []
    var order = shows.map(s => ({s: s, d: depth(s._x + TW / 2, 0, s._z)})).filter(o => o.d > NEAR && fog(o.d) > .02).sort((a, b) => b.d - a.d)
    order.forEach(o => {
      var s = o.s, fa = fog(o.d), n = s._rows.length
      var dimS = focusDim && !(hs == s) && !(hw && s._slot[hw] != null)
      fa *= dimS ? 1 : lit(s)
      var base = proj(s._x, 0, s._z), top = proj(s._x + TW, rowY(Math.max(n, 1)), s._z)
      var slotPx = f * SLOT / o.d
      ctx.lineWidth = Math.max(.6, Math.min(2.4, slotPx * .32))
      for (var i = 0; i < n; i++){
        var id = s._rows[i], y = rowY(i)
        var p = proj(s._x, y, s._z), q = proj(s._x + TW, y, s._z)
        ctx.globalAlpha = fa * (hw == id ? 1 : dimS ? .12 : reused[id] ? .85 : .42)
        ctx.strokeStyle = reused[id] ? C.yellow : C.blue
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke()
      }
      // a faint vertical spine so empty shows still read as a place
      ctx.globalAlpha = fa * (dimS ? .1 : .35)
      ctx.strokeStyle = s._pa ? C.red : C.show
      ctx.lineWidth = 1
      var sp = proj(s._x, 3.2, s._z)
      ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.lineTo(proj(s._x + TW, 0, s._z)[0], proj(s._x + TW, 0, s._z)[1]); ctx.stroke()
      hits.push({show: s, d: o.d, box: [Math.min(base[0], top[0]) - 3, Math.min(base[1], top[1]) - 3, Math.max(base[0], top[0]) + 3, Math.max(base[1], sp[1], top[1]) + 6]})
    })

    // type, far to near
    shown.sort((a, b) => b.depth - a.depth)
    shown.forEach(o => {
      var dim = focusDim && o.show && !(hs == o.show) && !(hw && (o.work == hw || o.show._slot[hw] != null))
      var hi = (hs && o.show == hs && o.kind == 'title') || (hw && o.work == hw)
      ctx.setTransform(dpr * o.m[0], dpr * o.m[1], dpr * o.m[2], dpr * o.m[3], dpr * o.m[4], dpr * o.m[5])
      ctx.globalAlpha = fog(o.depth) * (o.a || .92) * (dim ? .18 : 1)
      ctx.fillStyle = o.color
      ctx.font = ((o.kind == 'title' || o.kind == 'sign') && (hi || o.show.id == '5926' || o.show.id == '58' || o.show._cooper || o.show == fs) ? 'bold ' : '') + '10px ' + FONT
      if (o.kind){ ctx.strokeStyle = C.bg; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeText(o.txt, 0, 0) }
      ctx.fillText(o.txt, 0, 0)
      if (o.kind == 'title') o.show._tbox = o.box
      if (o.work) hits.push({show: o.show, work: o.work, d: o.depth - 1, box: o.box, small: 1})
      else if (o.kind == 'title' || o.kind == 'sign') hits.push({show: o.show, d: o.depth, box: o.box})
    })
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalAlpha = 1
  }

  // ---- loop
  var raf = null, last = null, visible = true
  function frame(now){
    raf = null
    var more = false
    if (anim){
      var k = Math.min(1, (now - anim.t0) / anim.dur)
      cam = lerp(anim.from, anim.to, d3.easeCubicInOut(k))
      if (k >= 1){ var cb = anim.cb; anim = null; if (cb) cb(); syncUI() }
      more = true
    } else if (mode == 'fly' && flying){
      var dt = last == null ? 16 : Math.min(60, now - last)
      t = Math.min(Y1, t + dt / 1000 * 1.6)
      cam = camFly(t)
      syncUI()
      if (t >= Y1){ flying = false; setTimeout(() => { if (mode == 'fly' && !flying && t >= Y1) toOverview() }, 1800) }
      more = true
    }
    last = now
    render()
    if (more && visible) raf = requestAnimationFrame(frame)
    else last = null
  }
  function kick(){ if (!raf) raf = requestAnimationFrame(frame) }

  // ---- interaction
  function hitAt(mx, my){
    var best = null
    hits.forEach(h => {
      var b = h.box
      if (mx < b[0] || mx > b[2] || my < b[1] || my > b[3]) return
      if (!best || (h.small && !best.small) || (!!h.small == !!best.small && h.d < best.d)) best = h
    })
    return best
  }
  function showTT(h, ev){
    var html
    if (h.work){
      var w = works[h.work]
      var ss = (w.shows || []).filter(id => byId[id]).sort((a, b) => byId[a]._z - byId[b]._z)
      html = '<div class="sc-h">' + esc(w.title) + '</div><div class="sc-sub">' + esc([w.artist_display, w.date].filter(Boolean).join(', ')) + '</div>' +
        '<div class="sc-list">' + ss.map(id => '<div><b>' + esc(byId[id].year) + '</b> ' + esc(byId[id]._name) + '</div>').join('') + '</div>'
    } else {
      var s = h.show, cu = curs(s)
      html = '<div class="sc-h">' + esc(s.title) + '</div><div class="sc-sub">' + esc(s.year) + (cu.length ? ' · ' + esc(cu.slice(0, 4).join(', ')) : '') + '</div>' +
        '<div class="sc-list"><div><b>' + s._rows.length + '</b> works known</div>' +
        (s._recv ? '<div><b class="y">' + s._recv + '</b> from earlier shows</div>' : '') +
        (s._give ? '<div><b class="y">' + s._give + '</b> handed to later shows</div>' : '') + '</div>'
    }
    tt.html(html).classed('tooltip-hidden', false)
    var ttw = tt.node().offsetWidth, x = ev.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = ev.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: ev.pageY + 14})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  var down = null
  canvas.addEventListener('pointerdown', ev => { down = {x: ev.clientX, y: ev.clientY, yaw: yawOff, moved: false} })
  canvas.addEventListener('pointermove', ev => {
    var r = canvas.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top
    if (down && ev.buttons){
      var dx = ev.clientX - down.x
      if (Math.abs(dx) > 4) down.moved = true
      if (down.moved){ yawOff = Math.max(-1.1, Math.min(1.1, down.yaw - dx * .004)); hideTT(); kick() }
      return
    }
    var h = hitAt(mx, my)
    var nh = h ? {show: h.show, work: h.work} : null
    var changed = (nh && nh.show) != (hover && hover.show) || (nh && nh.work) != (hover && hover.work)
    hover = nh
    if (h) showTT(h, ev); else hideTT()
    canvas.style.cursor = h ? 'pointer' : 'grab'
    if (changed) kick()
  })
  canvas.addEventListener('pointerleave', () => { if (hover){ hover = null; kick() } hideTT() })
  canvas.addEventListener('pointercancel', () => { down = null })
  canvas.addEventListener('pointerup', ev => {
    var wasDrag = down && down.moved
    down = null
    if (wasDrag) return
    var r = canvas.getBoundingClientRect(), h = hitAt(ev.clientX - r.left, ev.clientY - r.top)
    if (h && h.show && !(mode == 'focus' && focusShow == h.show && !h.work)){
      if (ev.pointerType != 'mouse'){ hover = {show: h.show, work: h.work}; showTT(h, ev) }
      if (!(mode == 'focus' && focusShow == h.show)) toFocus(h.show)
      else kick()
    } else if (mode == 'focus'){ hover = null; hideTT(); toOverview() }
    else if (hover){ hover = null; hideTT(); kick() }
  })

  var started = false
  if ('IntersectionObserver' in window){
    new IntersectionObserver(es => {
      visible = es[0].isIntersecting
      if (visible){
        if (!started && !reduce){ started = true; setTimeout(() => { if (mode == 'over' && !anim) startFly() }, 900) }
        kick()
      }
    }, {threshold: .35}).observe(canvas)
  }
  var rt
  window.addEventListener('resize', () => {
    clearTimeout(rt)
    rt = setTimeout(() => {
      var w0 = W; size(); if (W == w0) return render()
      if (!anim){ cam = mode == 'over' ? camOver() : mode == 'focus' ? camFocus(focusShow) : camFly(t) }
      kick()
    }, 150)
  })
  syncUI()
  render()
}
