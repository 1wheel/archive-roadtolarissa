// Swing down the real block on strings of lights. Feet, and the same coordinates as street.js.
import * as THREE from './three.module.min.js'
import {loadStreet, runs, houses, landY, Geo} from './street.js?5'
import {openLook} from './street-look.js?6'
import './tries.js'

const canvas = document.getElementById('c'), $ = s => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), START = 19
const cam = new THREE.PerspectiveCamera(46, 1, .5, 6000), view = {x: 0, y: 17, w: 60}
const pl = {x: 0, y: 0, z: 15, vx: 0, vy: 0, dir: 1, state: 'wait'} // wait, fly, swing, dead
let now_ = 0

// ---- the street
const [, look, grid, street] = await Promise.all([loadStreet('e'), openLook(canvas, {side: 'e', at: [250, 9, 60]}),
  fetch('swing-grid.bin.gz?1').then(async r => { let b = new Uint8Array(await r.arrayBuffer()); return b[0] == 31 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer }), fetch('street/e.json?5').then(r => r.json())])
  .catch(e => { $('#say').textContent = e.message; throw e })

// ---- what a string can catch on. The grid says how far forward the houses reach at each foot: strings lie on it, chimneys and peaks come from it
const GX = 1280, GY = 56, depth = new Int8Array(grid), spots = []
const addSpot = (p, h, kind) => spots.push({x: p.x, y: p.y, z: p.z, h, kind})
houses.forEach((d, h) => {
  let top = [], near = -9
  for (let x = Math.floor(d.x0 + 640); x <= d.x1 + 640; x++){ let y = GY - 1; while (y > 0 && depth[y*GX + x] < -45) y--; top.push([x, y]) }
  let peak = top.reduce((a, b) => b[1] > a[1] ? b : a)
  top.forEach(([x, y], i) => {
    let chimney = y > 14 && [-4, 4].every(k => !top[i + k] || top[i + k][1] < y - 2)
    if ((chimney || x == peak[0]) && x - near > 3) near = x, addSpot({x: x - 639.5, y: y + .8, z: depth[y*GX + x] + .2}, h, 'chimney')
  })
})
for (let r of runs){
  let hs = r.hooks.filter(d => d.front)
  if (r.name == 'gutter' || r.name == 'gable') hs.forEach((d, i) => { if (d.p.y > 9 && i % 2 == 0) addSpot(d.p, r.h, r.name) })
}
// lamp posts, the street light on its arm over the corner, and the limbs of the trees that stand near enough
for (let [x, z] of street.lamps) addSpot({x, y: landY(x, z) + 14.8, z}, -1, 'lamp')
addSpot({x: 29, y: landY(23, 27) + 26, z: 26.5}, -1, 'lamp')
for (let t of look.V.trees) if (t.p.d > .7) for (let [bear, up, len, from] of t.p.limbs || []) for (let f of [.25, .5, .75]){
  let b = bear*Math.PI/180, e = up*Math.PI/180, l = len*f, k = from/t.p.h, [lx, ly] = t.p.lean || [0, 0]
  let [x, y, z] = look.toGame([t.o[0] + lx*k + Math.sin(b)*Math.cos(e)*l, t.o[1] + ly*k + Math.cos(b)*Math.cos(e)*l, t.o[2] + from + Math.sin(e)*l]); if (y > 13 && y < 50 && z > -14 && z < 36) addSpot({x, y, z}, -1, 'tree')
}

// ---- short sounds
let ac, out, muted = false
try { muted = !!localStorage['christmas-swing-mute'] } catch (e){}
function wakeSound(){ if (!ac){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A; out = ac.createGain(); out.gain.value = .35; out.connect(ac.destination) } if (ac.state != 'running') ac.resume() }
function beep(f0, f1, dur, vol = .5, type = 'triangle', at = 0){
  if (!ac || muted) return
  let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + dur)
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02)
}

// ---- strings: chains of points pulled down by gravity, pinned at one end or both
const GRAV = 32.2, STEP = 1/180, SEG = 22
let ropes = [], cur = null, runNo = 0
function makeRope(a, x, y){
  let r = {a, b: null, n: SEG, L: 0, p: new Float32Array(SEG*3), q: new Float32Array(SEG*3), born: now_, run: runNo, pal: (runNo + 4) % 5, age: 0, awake: true}
  let dx = x - a.x, dy = y - a.y, L = Math.hypot(dx, dy)
  for (let i = 0; i < SEG; i++){ let u = i/(SEG - 1), w = Math.sin(u*Math.PI*3)*1.3*(1 - u); r.p.set([a.x + dx*u - dy/L*w, a.y + dy*u + dx/L*w, a.z + (pl.z - a.z)*u], i*3) }
  r.q.set(r.p); return r
}
function stepRope(r, dt){
  let {p, q, n} = r, seg = r.L/(n - 1), g = GRAV*dt*dt, keep = r.b ? .982 : .995
  r.age += dt
  for (let i = 3; i < n*3; i += 3) for (let k = 0; k < 3; k++){ let v = (p[i + k] - q[i + k])*keep; q[i + k] = p[i + k]; p[i + k] += v - (k == 1 ? g : 0) }
  let pin = (i, x, y, z) => { p[i*3] = x; p[i*3 + 1] = y; p[i*3 + 2] = z }, end = r == cur ? 1 : r.b ? 2 : 0, ex, ey, ez
  if (end == 1) ex = hand.x, ey = hand.y, ez = hand.z
  if (end == 2){ let u = Math.min(1, r.fly += dt*9); ex = r.from[0] + (r.b.x - r.from[0])*u; ey = r.from[1] + (r.b.y - r.from[1])*u; ez = r.from[2] + (r.b.z - r.from[2])*u }
  // the held end takes up slack as it shortens
if (r == cur && end) for (let i = 1, f = line ? .5 : Math.min(1, dt*6); i < n - 1; i++){ let u = i/(n - 1), k = i*3; for (let [m, a, e] of [[0, r.a.x, ex], [1, r.a.y, ey], [2, r.a.z, ez]]){ let d = (a + (e - a)*u - p[k + m])*f; p[k + m] += d; q[k + m] += line ? d*.9 : d } }
  for (let it = 0; it < 14; it++){
    pin(0, r.a.x, r.a.y, r.a.z); if (end) pin(n - 1, ex, ey, ez)
    for (let i = 0; i < n - 1; i++){
      let a = i*3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x*x + y*y + z*z) || 1e-6; if (d < seg) continue
      let wa = i == 0 ? 0 : 1, wb = end && i == n - 2 ? 0 : 1; if (!(wa + wb)) continue
      let f = (d - seg)/d/(wa + wb); x *= f; y *= f; z *= f
      p[a] += x*wa; p[a + 1] += y*wa; p[a + 2] += z*wa; p[b] -= x*wb; p[b + 1] -= y*wb; p[b + 2] -= z*wb
    }
  }
  pin(0, r.a.x, r.a.y, r.a.z); if (end) pin(n - 1, ex, ey, ez)
  if (r != cur || pl.state == 'dead') for (let i = 1; i < n - (end ? 1 : 0); i++){
    let k = i*3, gx = Math.floor(p[k] + 640), gy = Math.floor(p[k + 1]), d = gy >= 0 && gy < GY && gx >= 0 && gx < GX ? depth[gy*GX + gx] + .3 : -99
    if (p[k + 2] < d){ p[k + 2] = q[k + 2] = Math.min(d, p[k + 2] + 30*dt); q[k] += (p[k] - q[k])*.3 }
    let gr = groundAt(p[k]) + .2; if (p[k + 1] < gr) p[k + 1] = q[k + 1] = gr, q[k] = p[k]
  }
  if (r != cur && r.age > 7) r.awake = false
}
const PZ = 15, GRIP = 2.9, hand = {x: 0, y: 0, z: PZ}, groundLine = Float32Array.from({length: 1281}, (_, i) => landY(i - 640, PZ)), groundAt = x => groundLine[clamp(Math.round(x + 640), 0, 1280)]

// ---- the swinger
const X0 = -520, X1 = 548, REACH = 33, HOLD = 4.2 // X1: where the detailed houses end
let holding = false, line = null, cool = 0, feet = 0, strung = 0, far = 0, best = 0, deadAt = 0, simT = 0, lost = 0
try { best = +localStorage['christmas-swing-best'] || 0 } catch (e){}
function reset(){
  // on the porch roof, by its left corner
  let e = runs.filter(d => d.h == START && d.name == 'gutter').flatMap(d => d.hooks).filter(d => d.p.y > 8 && d.p.y < 15).reduce((a, b) => b.p.x < a.p.x ? b : a).p
  Object.assign(pl, {x: e.x + 2.6, y: e.y + 3.3, z: e.z - .6, vx: 0, vy: 0, dir: 1, a: 0, state: 'wait'}); far = pl.x; setHand()
  line = null; cur = null; feet = strung = 0; cool = 0; if (ropes.length > 70) ropes.splice(0, ropes.length - 70)
}
// the catch: ahead and above, near forty five degrees, high enough to swing under. Pointing near one picks that one
const pt = {x: 0, y: 0, t: -9}
function aim(){
  let hit = null, low = 1e9, point = now_ - pt.t < 1.2, q = point && toScreen(pl.x, pl.y, pl.z); if (point && pt.y > q[1] - 30) point = false
  for (let s of spots){
    if (line && s == line.s || s == pl.last) continue
    let dx = (s.x - pl.x)*pl.dir, dy = s.y - pl.y, d = Math.hypot(dx, dy); if (d > REACH || d < 6 || dy < 3 || dx < 1) continue
    let room = s.y - groundAt(s.x), c = Math.abs(Math.atan2(dy, dx) - .85)*14 + Math.abs(d - 19)*.5 + Math.max(0, 19 - room)*1.3 + (s.kind == 'chimney' ? -3 : s.kind == 'tree' ? 3 : 0)
    if (point){ let a = toScreen(s.x, s.y, s.z), m = Math.hypot(a[0] - pt.x, a[1] - pt.y); if (m < 140) c = c*.25 - 20 + m*.14 }
    if (s == target) c -= 2.5
    if (c < low) low = c, hit = s
  }
  return hit
}
const tmp = V(0, 0, 0), toScreen = (x, y, z) => { tmp.set(x, y, z).project(cam); return [(tmp.x + 1)*W/2, (1 - tmp.y)*H/2] }
let target = null
function grab(s){
  let dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy), sp = Math.hypot(pl.vx, pl.vy)
  // the swing keeps most of the speed you arrive with
  let tx = -dy/d, ty = dx/d, vt = pl.vx*tx + pl.vy*ty; if (tx*pl.dir < 0) tx = -tx, ty = -ty, vt = -vt
  vt = Math.max(vt, sp*.86); pl.vx = tx*vt; pl.vy = ty*vt
  let room = s.y - groundAt(s.x) - 4.2
  line = {s, L: d, want: Math.max(5, Math.min(d*.86, room)), t: 0}; pl.state = 'swing'; pl.last = s
  if (cur){
    let r = cur; r.b = s; r.fly = 0; r.from = [hand.x, hand.y, hand.z]; r.age = 0
    let D = Math.hypot(s.x - r.a.x, s.y - r.a.y, s.z - r.a.z); r.L = D*1.06 + .4; strung += r.L; r.done = true
  }
  cur = makeRope(s, hand.x, hand.y); cur.L = d; ropes.push(cur)
  let f = 190*Math.pow(2, Math.round(clamp(s.y, 8, 44)/3)/12*1.5); beep(f, f*1.02, .16, .55); beep(f*3, f*2, .05, .2, 'square')
}
function letGo(snap){
  line = null; pl.state = 'fly'; cool = .09
  if (snap){ beep(500, 90, .2, .5, 'sawtooth'); return }
  let sp = Math.hypot(pl.vx, pl.vy); if (pl.vx*pl.dir > 0 && sp < 45) pl.vy += 2.5 // a pull on the way out
  beep(300 + sp*5, 480 + sp*9, .09, .28)
}
function down(){
  if (holding || !look.ready) return; holding = true; wakeSound()
  if (pl.state == 'dead'){ if (simT - deadAt < .35) return; reset() }
  if (pl.state == 'wait'){ runNo++; pl.last = null; pl.state = 'fly'; pl.vx = 15; pl.vy = 10; cool = .12; beep(110, 70, .08, .5) }
}
function up(){ if (!holding) return; holding = false; if (line) letGo() }
function die(){
  pl.state = 'dead'; deadAt = simT; line = null; beep(110, 34, .22, .9)
  if (cur){ cur.age = 0; cur.L = Math.min(cur.L, 24); cur = null }
  let s = Math.round(feet + strung); lost = s - best; if (s > best){ best = s; try { localStorage['christmas-swing-best'] = s } catch (e){} }
}
function step(dt){
  simT += dt; cool -= dt
  if (pl.state == 'fly' || pl.state == 'swing'){
    target = aim()
    if (holding && !line && cool < 0 && target) grab(target)
    pl.vy -= GRAV*dt
    if (line){
      line.t += dt; if (line.t > HOLD) letGo(true)
    }
    if (line){
      let {s} = line, dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy), tx = -dy/d, ty = dx/d, vt = pl.vx*tx + pl.vy*ty
      // legs pumping, the way you do on a swing
      if (vt*pl.dir > 0 && dy < 0 && Math.abs(vt) < 38) pl.vx += tx*pl.dir*8*dt, pl.vy += ty*pl.dir*8*dt
      if (line.L > line.want) line.L = Math.max(line.want, line.L - 11*dt)
    }
    pl.x += pl.vx*dt; pl.y += pl.vy*dt; pl.z += (PZ - pl.z)*Math.min(1, dt*3)
    if (line){
      let {s, L} = line, dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy)
      if (d > L){ dx /= d; dy /= d; pl.x = s.x + dx*L; pl.y = s.y + dy*L; let vr = pl.vx*dx + pl.vy*dy; if (vr > 0) pl.vx -= dx*vr, pl.vy -= dy*vr }
      cur.L = Math.max(L, d) - GRIP + .1
    } else {
      pl.vx *= 1 - .05*dt
      if (cur) cur.L = Math.hypot(hand.x - cur.a.x, hand.y - cur.a.y, hand.z - cur.a.z)*1.05 + .3
    }
    // the ends of the block turn you round
    if (pl.x > X1 && pl.dir > 0 || pl.x < X0 && pl.dir < 0){ if (line) letGo(); pl.dir *= -1; pl.vx = pl.dir*Math.max(30, Math.abs(pl.vx)); pl.vy = Math.max(pl.vy, 24); far = pl.x; pl.last = null; beep(200, 600, .2, .5) }
    let go = (pl.x - far)*pl.dir; if (go > 0) feet += go, far = pl.x
    if (pl.y < groundAt(pl.x) + 2.7) die()
  } else if (pl.state == 'dead'){
    // tumbles to a stop in the snow
    let low = groundAt(pl.x) + .75; pl.vy -= GRAV*dt; pl.y += pl.vy*dt; pl.x += pl.vx*dt; if (pl.y < low) pl.y = low, pl.vy = 0, pl.vx *= Math.exp(-dt*5)
  }
  pose(dt)
  for (let r of ropes) if (r.awake) stepRope(r, dt)
}

// ---- drawing: wire and sockets are ours, the bulbs glow in the street's own light
const MAXW = 6000, wireG = new THREE.BufferGeometry, wP = new THREE.BufferAttribute(new Float32Array(MAXW*6), 3); wP.setUsage(THREE.DynamicDrawUsage); wireG.setAttribute('position', wP)
const wire = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({color: '#2c4a36'})); wire.frustumCulled = false; look.scene.add(wire)
const PALS = [['#ffd08a'], ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c'], ['#ffb45a'], ['#ff3426', '#ffe2b8'], ['#3b6cff', '#7ab8ff']]
function layout(){
  let L = [], n = 0, W3 = wP.array, half = view.w*.5 + 25
  for (let k = ropes.length; k--;){
    let r = ropes[k], end = r.b ? r.b.x : r == cur ? hand.x : r.p[SEG*3 - 3]; if (Math.max(r.a.x, end) < view.x - half || Math.min(r.a.x, end) > view.x + half || L.length > 1100) continue
    let {p} = r, cols = PALS[r.pal], need = .5, i2 = 0, off = r == cur && line && line.t > HOLD - 1.2 && Math.sin(simT*45) > 0
    // a bulb a foot, counted as seen from the road: a string going back to a chimney would otherwise be one bright bar
    let path = 0, flat = 0; for (let i = 3; i < SEG*3; i += 3){ let x = p[i] - p[i - 3], y = p[i + 1] - p[i - 2]; path += Math.hypot(x, y, p[i + 2] - p[i - 1]); flat += Math.hypot(x, y) }
    let gap = path/Math.max(1, Math.min(flat, r.L))
    for (let i = 0; i < SEG - 1; i++){
      let a = i*3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], l = Math.hypot(x, y, z)
      if (n < MAXW) W3.set([p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2]], n++*6)
      while (need < l){ let u = need/l; need += gap; if (!off) L.push([p[a] + x*u, p[a + 1] + y*u - .12, p[a + 2] + z*u, cols[i2 % cols.length], .085]); i2++ }
      need -= l
    }
  }
  // the rest of the string, coiled over the shoulder: it lights whoever carries it
  let c = J.a, cols = PALS[(runNo + (pl.state == 'wait' ? 0 : 4)) % 5]; for (let i = 0; i < 6; i++){ let q = i*1.05, u = Math.cos(q)*.55 - .1, v = Math.sin(q)*.95 + .35; L.push([pl.x + u*Math.cos(c) - v*Math.sin(c), pl.y + u*Math.sin(c) + v*Math.cos(c), pl.z + .85, cols[i % cols.length], .06]) }
  wireG.setDrawRange(0, n*2); wP.needsUpdate = true; look.bulbs(L)
}

// ---- the person: true size, joints worked out from how the body is moving, limbs drawn between them
const J = {a: 0, va: 0, leg: 0, vl: 0, kn: .3}
function setHand(){
  if (line){ let dx = line.s.x - pl.x, dy = line.s.y - pl.y, d = Math.hypot(dx, dy) || 1; hand.x = pl.x + dx/d*GRIP; hand.y = pl.y + dy/d*GRIP }
  else if (pl.state == 'fly') hand.x = pl.x - pl.dir*Math.cos(J.a)*.9 - Math.sin(J.a)*1.7, hand.y = pl.y + 1.5
  else hand.x = pl.x + pl.dir*.5, hand.y = pl.y + .1
  hand.z = pl.z + .4
}
function pose(dt){
  // lean and legs are on springs, so they trail the swing and overshoot a little
  let want = line ? Math.atan2(pl.x - line.s.x, line.s.y - pl.y) : pl.state == 'fly' ? clamp(-pl.vx*.012, -.5, .5) : pl.state == 'dead' ? -pl.dir*1.5 : 0, k = pl.state == 'dead' ? 60 : 110
  J.va += ((want - J.a)*k - J.va*15)*dt; J.a += J.va*dt
  let w = pl.state == 'wait' ? 0 : pl.state == 'dead' ? .25 : line ? pl.dir*(pl.vx*pl.dir > 0 && pl.vy < 0 ? -.35 : .75) : pl.dir*.45
  J.vl += ((w - J.leg)*45 - J.vl*9)*dt; J.leg += J.vl*dt
  let kn = pl.state == 'wait' ? .06 : pl.state == 'dead' ? .5 : line ? (pl.vy < 0 ? .9 : .25) : .8; J.kn += (kn - J.kn)*Math.min(1, dt*7); setHand()
}
const guy = new THREE.Group, limbs = {}, mat = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
{
  let coat = new THREE.Color('#c9a877'), jean = new THREE.Color('#5f6f8c'), boot = new THREE.Color('#3a2a1e'), skin = new THREE.Color('#b98266'), hat = new THREE.Color('#a0382e'), glove = new THREE.Color('#1b1b1e')
  let add = (name, f) => { let g = new Geo(0); f(g); let m = limbs[name] = new THREE.Mesh(g.done(), mat); guy.add(m) }
  // each limb runs from 0 up to its length
  add('torso', g => { g.ball(V(0, 1, 0), V(.42, 1.2, .62), coat, 0, 16, d => d.y < 0 ? 1 + .1*d.y : 1); g.ball(V(0, .12, 0), V(.4, .42, .52), jean, 0, 14); g.ball(V(-.02, 2.02, 0), V(.27, .2, .3), coat, 0, 10) })
  add('head', g => { g.ball(V(.03, .33, 0), V(.32, .41, .27), skin, 0, 14); g.ball(V(-.02, .5, 0), V(.36, .33, .31), hat, 0, 14); g.ball(V(.35, .28, 0), V(.07, .09, .06), skin, 0, 6) })
  for (let s of 'LR'){
    add('thigh' + s, g => g.tube(V(0, 0, 0), V(0, 1.45, 0), .31, .23, jean, 0, 10)); add('shin' + s, g => { g.ball(V(0, 0, 0), V(.23, .23, .23), jean, 0, 8); g.tube(V(0, 0, 0), V(0, 1.35, 0), .23, .17, jean, 0, 10) })
    add('foot' + s, g => { g.ball(V(.2, .1, 0), V(.45, .17, .18), boot, 0, 10); g.tube(V(0, -.35, 0), V(0, .1, 0), .2, .2, boot, 0, 8) })
    add('upper' + s, g => { g.ball(V(0, 0, 0), V(.25, .25, .25), coat, 0, 8); g.tube(V(0, 0, 0), V(0, 1.05, 0), .23, .18, coat, 0, 9) }); add('fore' + s, g => { g.ball(V(0, 0, 0), V(.18, .18, .18), coat, 0, 8); g.tube(V(0, 0, 0), V(0, .9, 0), .18, .13, coat, 0, 9); g.ball(V(0, 1, 0), V(.13, .18, .15), glove, 0, 8) })
  }
  look.scene.add(guy)
}
function drawGuy(){
  let {a, leg, kn} = J, d = pl.dir, ux = -Math.sin(a), uy = Math.cos(a), hx = pl.x - ux*.55, hy = pl.y - uy*.55, sx = hx + ux*1.75, sy = hy + uy*1.75
  let lay = (n, x, y, z, ang) => { let m = limbs[n]; m.position.set(x, y, z); m.rotation.z = ang*d; m.scale.x = 1 }
  // the whole figure is built facing right and mirrored
  let X = x => (x - pl.x)*d; guy.position.set(pl.x, 0, 0); guy.scale.set(d, 1, 1); guy.updateMatrix()
  lay('torso', X(hx), hy, pl.z, a); lay('head', X(sx + ux*.42), sy + uy*.42, pl.z, a*.6)
  for (let [s, o] of [['L', -1], ['R', 1]]){
    let th = a + leg*(o < 0 ? 1 : .72) + (pl.state == 'fly' ? o*.3 : pl.state == 'wait' ? o*.12 : 0), z = pl.z + o*.24, kx = hx + Math.sin(th)*1.45, ky = hy - Math.cos(th)*1.45, sh = th - d*kn*(o < 0 ? 1 : 1.2), fx = kx + Math.sin(sh)*1.35, fy = ky - Math.cos(sh)*1.35
    lay('thigh' + s, X(hx), hy, z, th + Math.PI); lay('shin' + s, X(kx), ky, z, sh + Math.PI); lay('foot' + s, X(fx), fy, z, sh*.8)
    // arms: two bone reach for the wire, or out for balance
    let tx = hand.x, ty = hand.y - (o < 0 && line ? .3 : 0)
    if (o < 0 && !line) pl.state == 'fly' ? (tx = sx + d*1.7, ty = sy + .7) : pl.state == 'dead' ? (tx = sx + d*1.5, ty = sy - .1) : (tx = sx - d*.2, ty = sy - 1.8)
    let D = clamp(Math.hypot(tx - sx, ty - sy), .3, 1.98), q = Math.atan2(ty - sy, tx - sx), b = Math.acos(clamp((1.05*1.05 + D*D - 1)/(2*1.05*D), -1, 1))*-d, e = q + b, ex = sx + Math.cos(e)*1.05, ey = sy + Math.sin(e)*1.05, f = Math.atan2(ty - ey, tx - ex), az = pl.z + o*.5
    lay('upper' + s, X(sx), sy - .1, az, e - Math.PI/2); lay('fore' + s, X(ex), ey - .1, az, f - Math.PI/2)
  }
}
let W = 1, H = 1, spin = 0
function resize(){ W = innerWidth; H = innerHeight; view.w = Math.max(34, 38*W/H) }
// filmed from the road
function place(dt){
  let vh = view.w*H/W, lead = view.w*.2*pl.dir, back = W < H ? 66 : 60
  let wx = pl.x + (pl.state == 'dead' ? 0 : lead + clamp(pl.vx*.1, -5, 5)), wy = Math.max(vh/2 - 3 - vh*(H > W ? .14 : 0), pl.y - vh*.2)
  let k = 1 - Math.exp(-dt*5); if (Math.abs(wx - view.x) > 150) view.x = wx; view.x += (wx - view.x)*k; view.y += (wy - view.y)*k
  cam.aspect = W/H; cam.fov = 2*Math.atan(vh/2/(back - PZ))*180/Math.PI; cam.position.set(view.x, 9 + (view.y - 9)*.5, back); cam.lookAt(view.x, view.y, PZ); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
const icon = v => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>${v ? '<path d="M16.5 9.5l5 5M21.5 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'}</svg>`
$('#snd').innerHTML = icon(muted); $('#snd').onclick = e => { muted = !muted; try { localStorage['christmas-swing-mute'] = muted ? 1 : '' } catch (e){} $('#snd').innerHTML = icon(muted); e.currentTarget.blur() }
const point = e => { pt.x = e.clientX; pt.y = e.clientY; pt.t = now_ }
canvas.addEventListener('pointermove', point); canvas.addEventListener('pointerdown', e => { e.preventDefault(); point(e); down() }); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up)
addEventListener('keydown', e => { if (e.code != 'Space' && e.code != 'ArrowUp') return; e.preventDefault(); if (!e.repeat) down() }); addEventListener('keyup', e => { if (e.code == 'Space' || e.code == 'ArrowUp') up() })
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('resize', resize)
const text = {}, set = (id, v) => { if (text[id] !== v) $('#' + id).textContent = text[id] = v }

let last = performance.now(), acc = 0, ms = 0, msN = 0, drawMs = 0, layMs = 0; const gaps = []
function frame(now){
  requestAnimationFrame(frame)
  let raw = (now - last)/1000, dt = Math.min(.05, raw); last = now; now_ += dt; gaps.push(raw*1000); if (gaps.length > 600) gaps.shift()
  let t0 = performance.now(); acc += dt; while (acc > STEP) step(STEP), acc -= STEP; ms += performance.now() - t0; msN++
  drawGuy()
  place(dt); let t1 = performance.now(); layout(); layMs += performance.now() - t1; look.frame(cam, true); drawMs += performance.now() - t1
  { let q = toScreen(pl.x, pl.y + .3, pl.z); $('#me').style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)` }
  let ring = target && !line && pl.state == 'fly'; $('#ring').style.opacity = ring ? .85 : 0; if (ring){ let q = toScreen(target.x, target.y, target.z); $('#ring').style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)` }
  let sc = Math.round(feet + strung); set('ft', Math.round(feet)); set('lt', Math.round(strung)); set('sc', sc); set('bs', Math.max(best, sc))
  set('say', !look.ready ? 'Loading' : pl.state == 'wait' ? 'Hold to throw a string and swing\nLet go to jump' : pl.state == 'dead' ? (lost > 0 ? 'New best' : 'Down') + '\nPress to go again' : '')
}
resize(); reset(); view.x = pl.x + view.w*.2; requestAnimationFrame(frame)
window.__swing = {pl, spots, step, STEP, down, up, reset, view, get target(){ return target }, get line(){ return line }, look, cam, pt, get ready(){ return look.ready }, get score(){ return [Math.round(feet), Math.round(strung)] }, get ropes(){ return ropes }, get ms(){ let v = ms/msN; v = {phys: v, draw: drawMs/msN, layout: layMs/msN, gpu: look.V.cost, quality: look.quality, frame: gaps.slice().sort((a, b) => a - b)[gaps.length >> 1], worst: Math.max(...gaps), left: look.left()}; ms = msN = drawMs = layMs = 0; gaps.length = 0; return v }}
