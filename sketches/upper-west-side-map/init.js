(async function(){
  var v = document.currentScript.src.split('?')[1] || ''
  var gz = async u => { var r = await fetch(u); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() }
  var [hdr, index, buf, places] = await Promise.all([fetch('scene.json?' + v).then(r => r.json()), fetch('tiles/index.json', {cache: 'no-cache'}).then(r => r.json()), gz('scene.bin.gz?' + v), fetch('labels.json?' + v).then(r => r.json()), document.fonts.load('700 14px Franklin'), document.fonts.load('14px Caslon'), document.fonts.load('italic 14px Caslon')])
  var glc = document.getElementById('gl'), lab = document.getElementById('labels'), R = makeGL(glc, hdr, buf)
  document.getElementById('loading').remove()
  R.addSites(index); var L = makeLabels(lab, places, R.height)

  // view: x, y = ground point at the centre (ft), px = ft per css pixel, a = compass bearing at the top, p = tilt
  var HOME = {a: 73.9, p: 50}, st = {x: 0, y: 0, px: 4, a: HOME.a, p: HOME.p}, W, H, dpr
  var fit = () => 1.05*Math.max((2*hdr.R + Math.hypot(...hdr.S))/innerWidth, 2*hdr.R/1.15/innerHeight)
  var home = () => Math.min(fit()*.76, 2*hdr.R*.8/innerHeight)
  st.px = home()
  var h = location.hash.slice(1).split(',').map(Number)
  if (h.length == 5 && h.every(isFinite)) st = {x: h[0], y: h[1], px: h[2], a: h[3], p: h[4]}

  function camera(){
    var a = st.a*Math.PI/180, p = st.p*Math.PI/180, f = [Math.sin(a), Math.cos(a)], r = [f[1], -f[0]]
    return {r, f, sp: Math.sin(p), cp: Math.cos(p), ze: .933, only: window.only, px: st.px, w: W, h: H, cx: st.x*r[0] + st.y*r[1], cy: (st.x*f[0] + st.y*f[1])*Math.sin(p) + (28 + R.height(st.x, st.y))*.933*Math.cos(p)}
  }
  var lw = () => st.px > 3 ? .8 : st.px > 1.6 ? .95 : 1.15
  var need = false, idle, stamp = 0, left = 0; R.onTile = () => draw()
  function clamp(){
    var [sx, sy] = hdr.S, t = Math.max(0, Math.min(1, (st.x*sx + st.y*sy)/(sx*sx + sy*sy))), dx = st.x - t*sx, dy = st.y - t*sy, d = Math.hypot(dx, dy)
    if (d > hdr.R){ st.x = t*sx + dx*hdr.R/d; st.y = t*sy + dy*hdr.R/d }
    st.px = Math.max(.07, Math.min(fit()*1.3, st.px)); st.p = Math.max(window.lowest || 28, Math.min(85, st.p)); st.a = ((st.a%360) + 360)%360
  }
  function draw(){
    if (need) return; need = true
    requestAnimationFrame(() => {
      need = false; clamp(); var c = camera(); left = R.stream(c, index); R.render(c, dpr, 1, lw()); L.draw(c, dpr)
      document.querySelector('#north svg').style.transform = `rotate(${-st.a}deg)`
      clearTimeout(idle); idle = setTimeout(settle, window.lowest && !left ? 0 : 140)
    })
  }
  function settle(){
    var c = camera(), big = W*H*dpr*dpr
    R.render(c, dpr, big*4 < 3.4e7 ? 2 : big*2.25 < 3.4e7 ? 1.5 : 1, lw())
    var s = Math.min(1, 700/Math.max(W, H)); L.place(c, R.ids(c, Math.round(W*s), Math.round(H*s))); L.draw(c, dpr)
    history.replaceState(null, '', '#' + [st.x.toFixed(0), st.y.toFixed(0), st.px.toFixed(3), st.a.toFixed(1), st.p.toFixed(0)]); if (!left) window.settled = ++stamp
  }
  function size(){
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2.5)
    ;[glc, lab].forEach(c => { c.width = Math.round(W*dpr); c.height = Math.round(H*dpr) }); draw()
  }
  addEventListener('resize', size)

  // --- moving about. Everything works on the ground point under the pointer
  function ground(sx, sy){
    var c = camera(), x = c.cx + (sx - W/2)*st.px, y = c.cy - (sy - H/2)*st.px, g, z = R.height(st.x, st.y)
    for (var i = 0; i < 6; i++){ var f = (y - z*c.ze*c.cp)/c.sp; g = [c.r[0]*x + c.f[0]*f, c.r[1]*x + c.f[1]*f]; z = R.height(...g) }
    return g
  }
  function keep(g, sx, sy){ for (var i = 0; i < 3; i++){ var q = ground(sx, sy); st.x += g[0] - q[0]; st.y += g[1] - q[1] } }
  var pts = new Map(), last, moved
  var info = () => { var v = [...pts.values()], a = v[0], b = v[1] || v[0]; return {x: (a.x + b.x)/2, y: (a.y + b.y)/2, d: Math.hypot(a.x - b.x, a.y - b.y), t: Math.atan2(b.y - a.y, b.x - a.x), n: v.length} }
  glc.addEventListener('pointerdown', e => { if (!panel.hidden && innerWidth < 700) show(false); glc.setPointerCapture(e.pointerId); pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); last = info(); tween = null; glc.classList.add('drag') })
  glc.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return
    pts.set(e.pointerId, {x: e.clientX, y: e.clientY}); var n = info()
    if (n.n == 1 && (e.shiftKey || e.buttons & 2 || e.ctrlKey)){
      var g0 = ground(W/2, H/2); st.a -= (n.x - last.x)*.35; st.p += (n.y - last.y)*.2; st.p = Math.max(28, Math.min(85, st.p)); keep(g0, W/2, H/2)
    } else {
      var g = ground(last.x, last.y)
      if (n.n > 1 && last.n > 1){ st.px *= last.d/Math.max(1, n.d); var dt = n.t - last.t; if (dt > Math.PI) dt -= 2*Math.PI; if (dt < -Math.PI) dt += 2*Math.PI; st.a -= dt*180/Math.PI; clamp() }
      keep(g, n.x, n.y)
    }
    last = n; draw()
  })
  var up = e => { pts.delete(e.pointerId); if (pts.size) last = info(); else glc.classList.remove('drag') }
  glc.addEventListener('pointerup', up); glc.addEventListener('pointercancel', up); glc.addEventListener('contextmenu', e => e.preventDefault())
  function zoom(k, x, y){ var g = ground(x, y); st.px *= k; clamp(); keep(g, x, y); draw() }
  glc.addEventListener('wheel', e => { e.preventDefault(); tween = null; zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY*(e.deltaMode ? 20 : 1)))*(e.ctrlKey ? .012 : .0032)), e.clientX, e.clientY) }, {passive: false})

  var tween
  function go(to, ms){
    var from = Object.assign({}, st), t0 = performance.now(), me = tween = {}
    ;(function step(){
      if (tween != me) return; var t = Math.min(1, (performance.now() - t0)/ms), e = t < .5 ? 2*t*t : 1 - 2*(1 - t)*(1 - t)
      for (var k in to) st[k] = k == 'px' ? from.px*Math.pow(to.px/from.px, e) : from[k] + (to[k] - from[k])*e
      draw(); if (t < 1) requestAnimationFrame(step); else tween = null
    })()
  }
  var goal = null, turn = d => { if (!tween) goal = st.a; goal += d; var a = goal; st.a += 360*Math.round((a - st.a)/360); go({a}, 700) }
  var on = (id, f) => document.getElementById(id).addEventListener('click', f)
  on('ccw', () => turn(-90)); on('cw', () => turn(90))
  on('in', () => go({px: Math.max(.07, st.px/1.8)}, 250)); on('out', () => go({px: Math.min(fit()*1.3, st.px*1.8)}, 250))
  on('north', () => { st.a += 360*Math.round((HOME.a - st.a)/360); go({x: 0, y: 0, px: home(), a: HOME.a, p: HOME.p}, 800) })
  var panel = document.getElementById('panel'), info_ = document.getElementById('info'), show = v => { panel.hidden = !v; info_.setAttribute('aria-expanded', v); info_.textContent = v ? '×' : 'i'; draw() }
  var full = () => document.fullscreenElement ? document.exitFullscreen() : (document.documentElement.requestFullscreen || (() => 0)).call(document.documentElement)
  on('info', () => show(panel.hidden)); on('full', full); if (!document.fullscreenEnabled) document.getElementById('full').disabled = true
  // the map takes over pull-to-refresh, so there's a button, and coming back to the page picks up a newer version (the view is in the url)
  on('reload', () => location.reload())
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden) return; var t = await fetch(location.pathname, {cache: 'no-cache'}).then(r => r.text()).catch(() => ''), m = t.match(/init\.js\?(v=\w+)/)
    if (m && m[1] != v && !pts.size) location.reload()
  })
  addEventListener('keydown', e => {
    if (e.key == 'i') show(panel.hidden); if (e.key == 'Escape') show(false); if (e.key == 'f' && !e.metaKey && !e.ctrlKey) full(); if (e.key == '0') document.getElementById('north').click()
    var s = 90*st.px, c = camera(), mv = (x, y) => { st.x += c.r[0]*x + c.f[0]*y; st.y += c.r[1]*x + c.f[1]*y; draw() }
    ;({q: () => turn(-90), e: () => turn(90), '+': () => zoom(1/1.3, W/2, H/2), '=': () => zoom(1/1.3, W/2, H/2), '-': () => zoom(1.3, W/2, H/2), ArrowLeft: () => mv(-s, 0), ArrowRight: () => mv(s, 0), ArrowUp: () => mv(0, s), ArrowDown: () => mv(0, -s)}[e.key] || (() => 0))()
  })
  window.map = {index, cam: camera, L, st, draw, go, R, set: v => { Object.assign(st, v); draw() }}
  size()
})().catch(e => { console.error(e); var l = document.getElementById('loading'); if (l) l.textContent = 'This browser can’t draw the map (it needs WebGL 2).' })
