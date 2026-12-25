// Zip: hang strings of lights between real points on the block and send a loaded wagon down them.
import * as THREE from './three.module.min.js'
import {loadStreet, loadHouse, runs, houses, landY, Geo} from './street.js?5'
import {openLook} from './street-look.js'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const canvas = document.getElementById('c'), over = document.getElementById('over'), $ = s => document.querySelector(s)
const view = {x: 263, w: 78}, cam = new THREE.PerspectiveCamera(44, 1, 1, 900)

// ======== the street. look draws it; street.js gives the hooks and the house shapes the wagon rolls on
await loadStreet('e')
const geos = [], waiting = [19, 20, 21, 22, 23]
async function fetchHouses(){ while (waiting.length){ let i = waiting.shift(); geos[i] = await loadHouse(i) } }
let look = null, dirty = true
openLook(canvas, {side: 'e', mood: 'eve', at: [263, 14, 60]}).then(l => { look = l; for (let m of things) l.scene.add(m)
  // one parkway tree is left out: it stands right in front of the first chimney
  l.V.plantsOff = {skip: t => { if (t.tile) return false; let q = l.toGame([(t.lo[0] + t.hi[0])/2, (t.lo[1] + t.hi[1])/2, 0]); return t.hi[2] - t.lo[2] > 14 && q[2] > 18 && Math.abs(q[0] - 269) < 9 }}; dirty = true }).catch(e => { console.warn(e); say('The street did not load. Reload to try again.') })
const G = 32.2, HANG = 2.7, MAX = 50, DT = 1/240, tmp = V(0, 0, 0)
for (let i = 0; i < 4; i++) fetchHouses()

// ---- where a string can be tied: chimneys read off the house meshes, the rest from the street's own hooks
const run = (h, name, f = () => true) => runs.filter(r => r.h == h && r.name == name && f(r))
function chimney(h){
  let p = geos[h].attributes.position.array, K = geos[h].attributes.aK.array, s = [0, 0, 0], n = 0, top = -9
  for (let v = 0; v < p.length; v += 3) if (K[v] != 4) top = Math.max(top, p[v + 1])
  for (let v = 0; v < p.length; v += 3) if (K[v] != 4 && p[v + 1] > top - .7) s[0] += p[v], s[1] += p[v + 1], s[2] += p[v + 2], n++
  return V(s[0]/n, top + .1, s[2]/n)
}
function pegsOf(h){
  let out = {c: chimney(h)}, g = run(h, 'gable').filter(r => r.hooks.some(q => q.p.y > 25)), all = g.flatMap(r => r.hooks).map(q => q.p)
  if (all.length){ out.p = all.reduce((a, b) => a.y > b.y ? a : b); out.gl = all.reduce((a, b) => a.x < b.x ? a : b); out.gr = all.reduce((a, b) => a.x > b.x ? a : b); if (Math.abs(out.gl.x - out.p.x) < 4) delete out.gl; if (Math.abs(out.gr.x - out.p.x) < 4) delete out.gr }
  let u = run(h, 'gutter', r => r.hooks[0].p.y > 20).flatMap(r => r.hooks).map(q => q.p)
  if (u.length){ out.ul = u.reduce((a, b) => a.x < b.x ? a : b); out.ur = u.reduce((a, b) => a.x > b.x ? a : b) }
  let q = run(h, 'gutter', r => r.hooks[0].p.y < 16).flatMap(r => r.hooks).map(q => q.p)
  if (q.length){ out.l = q.reduce((a, b) => a.x < b.x ? a : b); out.r = q.reduce((a, b) => a.x > b.x ? a : b) }
  return out
}

// ---- what is under the wagon: for each x, the top of the house and the top of its porch, chimneys left out
const surf = new Map
function surface(h){
  if (surf.has(h)) return surf.get(h)
  let g = geos[h], p = g.attributes.position.array, K = g.attributes.aK.array, ix = g.index.array, d = houses[h], x0 = Math.floor(d.x0*2) - 4, nx = Math.ceil(d.x1*2) + 4 - x0, nz = 120, H = new Float32Array(nx*nz).fill(-9)
  for (let t = 0; t < ix.length; t += 3){
    let [a, b, c] = [ix[t]*3, ix[t + 1]*3, ix[t + 2]*3], ax = p[a]*2 - x0, az = p[a + 2]*2 + 90, bx = p[b]*2 - x0, bz = p[b + 2]*2 + 90, cx = p[c]*2 - x0, cz = p[c + 2]*2 + 90
    if (K[a] == 4) continue      // snow
    let D = (bz - cz)*(ax - cx) + (cx - bx)*(az - cz); if (Math.abs(D) < 1e-6) continue
    for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(nx - 1, Math.max(ax, bx, cx)); i++) for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= Math.min(nz - 1, Math.max(az, bz, cz)); j++){
      let u = ((bz - cz)*(i - cx) + (cx - bx)*(j - cz))/D, v = ((cz - az)*(i - cx) + (ax - cx)*(j - cz))/D; if (u < 0 || v < 0 || u + v > 1) continue
      let y = u*p[a + 1] + v*p[b + 1] + (1 - u - v)*p[c + 1]; if (y > H[j*nx + i]) H[j*nx + i] = y
    }
  }
  let make = porch => {
    let y = new Float32Array(nx).fill(-9), z = new Float32Array(nx)
    for (let i = 0; i < nx; i++) for (let j = nz - 1; j >= 0; j--){ let q = H[j*nx + i]; if (porch && q > 17) break; if (q > y[i] + .02) y[i] = q, z[i] = (j - 90)/2 }
    let f = (a, m) => a.map((_, i) => { let v = a[i]; for (let k = -5; k <= 5; k++) v = m(v, a[clamp(i + k, 0, nx - 1)]); return v })
    y = f(f(y, Math.min), Math.max); return {y, z}
  }
  let o = {x0, nx, all: make(false), porch: make(true)}; surf.set(h, o); return o
}
function under(x, y){ // highest surface at or below y
  let best = {y: landY(x, 12) , z: 12, k: 0}
  for (let h of L.houses){
    let s = surface(h), u = x*2 - s.x0, i = Math.floor(u); if (i < 0 || i >= s.nx - 1) continue
    for (let t of [s.all, s.porch]){
      let a = t.y[i], b = t.y[i + 1]; if (a < 5 || b < 5) continue
      let q = a + (b - a)*(u - i); if (q <= y && q > best.y) best = {y: q, z: t.z[i], k: 1, m: clamp((b - a)*2, -3, 3)}
    }
  }
  return best
}

// ---- strings
const restSag = (d, l) => Math.sqrt(Math.max(0, .375*d*(l - d)))
function hang(a, b, l){ let A = pegs[a].p, B = pegs[b].p, d = A.distanceTo(B); return {a, b, A, B, d, l: Math.max(l, d*1.004), sag: 0, sv: 0, lit: new Map} }
const curveY = (s, x) => { let u = (x - s.A.x)/(s.B.x - s.A.x); return s.A.y + (s.B.y - s.A.y)*u - 4*u*(1 - u)*restSag(s.d, s.l) }
const spanZ = (s, x) => s.A.z + (s.B.z - s.A.z)*(x - s.A.x)/(s.B.x - s.A.x)
const between = (s, x, pad = 0) => (x - s.A.x)*(x - s.B.x) < 0 && Math.min(Math.abs(x - s.A.x), Math.abs(x - s.B.x)) > pad

// ---- the wagon. On a string its pulley keeps |PA| + |PB| to the string's length, so a tight one is a fast straight
// line and a loose one a deep scoop. Off the end it falls under real gravity until its hook drops over another string.
const wagon = () => { let p = pegs[L.from].p.clone(); p.x += L.dir*.6; return {p, v: V(L.dir*6, 0, 0), on: null, free: 9, last: null, path: [], n: 0, th: 0, w: 0, t: 0, idle: 0, got: new Set, top: 0, off: V(0, 0, 0), ground: false, end: null, ev: []} }
function board(R, s, o){
  let dir = s.B.clone().sub(s.A).normalize(), z0 = R.p.z; R.on = s; R.ground = false
  if (o){ let n = o.clone().addScaledVector(dir, (o == s.A ? 1 : -1)*1.25); R.off.add(R.p).sub(n); R.p.copy(n) }
  else { R.p.z = spanZ(s, R.p.x); R.off.z += z0 - R.p.z }
  R.v.z = R.v.x*(s.B.z - s.A.z)/(s.B.x - s.A.x)
  if (o){ let k = o == s.A ? 1 : -1; R.v.copy(dir).multiplyScalar(k*Math.max(2, Math.abs(R.v.dot(dir)))) }
}
const g1 = V(0, 0, 0), g2 = V(0, 0, 0)
function step(R, strings){
  let vx0 = R.v.x, vy0 = R.v.y, y0 = R.p.y, x0 = R.p.x, s = R.on
  R.t += DT; R.free += DT; R.v.y -= G*DT
  if (s){
    g1.copy(R.p).sub(s.A); g2.copy(R.p).sub(s.B); let a = g1.length(), b = g2.length(), st = a + b - s.l
    g1.divideScalar(a).add(g2.divideScalar(b)); let gl = Math.max(.05, g1.length()); g1.divideScalar(gl)
    if (st > 0){ let vn = R.v.dot(g1), f = Math.min(2600, 420*st/gl) + (vn > 0 ? 14 : 5)*vn; if (f > 0) R.v.addScaledVector(g1, -f*DT) }
    let sp = R.v.length(); if (sp > 0) R.v.multiplyScalar(Math.max(0, 1 - DT*(.45/Math.max(sp, .5) + .0022*sp)))
    // stay in the string's own upright plane
    let zz = spanZ(s, R.p.x); R.p.z += (zz - R.p.z)*.2; R.v.z = R.v.x*(s.B.z - s.A.z)/(s.B.x - s.A.x)
  } else { R.v.z *= 1 - 1.5*DT; let sp = R.v.length(); R.v.multiplyScalar(1 - DT*.002*sp) }
  R.p.addScaledVector(R.v, DT); R.off.multiplyScalar(1 - 7*DT)
  if (s){
    let e = R.p.distanceTo(s.A) < 1.1 || (R.p.x - s.A.x)*(s.B.x - s.A.x) < 0 ? s.A : R.p.distanceTo(s.B) < 1.1 || (R.p.x - s.B.x)*(s.A.x - s.B.x) < 0 ? s.B : null
    if (e){
      // over the hook onto the next string if there is one going its way, else into the air
      let far = q => q.A == e ? q.B : q.A, next = strings.filter(q => q != s && (q.A == e || q.B == e) && (far(q).x - e.x)*R.v.x > 0)
      R.last = s; R.free = 0; R.on = null
      if (next.length && R.p.distanceTo(e) < 3){ let q = next.reduce((a, b) => far(a).y > far(b).y ? a : b); board(R, q, e); R.ev.push('over') } else R.ev.push('off')
    }
  } else {
    for (let q of strings) if (between(q, R.p.x, .8) && (q != R.last || R.free > .35)){ if (between(q, x0) && y0 >= curveY(q, x0) && R.p.y < curveY(q, R.p.x)){ board(R, q); R.ground = false; R.ev.push('catch'); break } }
  }
  if (!R.on){
    let b = under(R.p.x, Math.max(y0, R.p.y) - HANG + .5 + Math.abs(R.v.x)*DT*3)
    if (R.p.y - HANG <= b.y){
      let m = b.k ? b.m : 0, n = Math.hypot(1, m), tv = (R.v.x + R.v.y*m)/n, hit = Math.abs(R.v.y - R.v.x*m)/n
      if (!R.ground) R.ev.push(b.k ? 'roof' : 'yard'), tv *= Math.max(.5, 1 - hit*.008); R.ground = true; R.roof = b.k; R.m = m
      let f = (b.k ? .035 : .2)*G/n*DT; tv = Math.sign(tv)*Math.max(0, Math.abs(tv) - f); R.v.x = tv/n; R.v.y = tv*m/n; R.p.y = b.y + HANG; R.off.z += (R.p.z - b.z)*.05; R.p.z += (b.z - R.p.z)*.05
    } else if (R.ground && R.p.y - HANG > b.y + .25) R.ground = false
  } else if (R.p.y - HANG < landY(R.p.x, 12)){ R.end = 'It dragged on the ground. Tighten that string.'; return }
  // the wagon swings under the pulley
  let ax = (R.v.x - vx0)/DT, ay = (R.v.y - vy0)/DT + G; ax = clamp(ax, -300, 300); ay = clamp(ay, -100, 300)
  if (R.ground) R.th += (Math.atan(R.m) - R.th)*.08, R.w = 0; else { R.w += (-(ay*Math.sin(R.th) + ax*Math.cos(R.th))/2 - R.w*1.6)*DT; R.w = clamp(R.w, -7, 7); R.th += R.w*DT }
  let sp = R.v.length(); R.top = Math.max(R.top, sp)
  let bx = R.p.x + Math.sin(R.th)*1.8, by = R.p.y - Math.cos(R.th)*1.8
  L.gifts.forEach((q, i) => { if (!R.got.has(i) && Math.hypot(q[0] - bx, q[1] - by) < 2.4) R.got.add(i), R.ev.push('gift') })
  if (Math.hypot(L.goal.x - bx, L.goal.y - by) < 2.3) R.won = 1; if (R.won){ R.end = 'win'; return }
  R.idle = sp < 1.6 ? R.idle + DT : 0
  if (R.idle > .7) R.end = R.on ? 'It ran out of speed. Tighten a string, or give it more drop.' : R.roof ? 'It stopped on the roof.' : 'Down in the yard.'
  if (R.t > 25 || Math.abs(R.p.x - L.mid) > L.w*.5 + 25) R.end = 'It got away.'
}
function sim(spec){ let ss = spec.map(d => hang(...d)), R = wagon(), path = []; first(R, ss); while (!R.end){ step(R, ss); if (!(path.n = (path.n || 0) + 1, path.n % 12)) path.push([+R.p.x.toFixed(2), +R.p.y.toFixed(2), R.on ? 1 : 0, +(R.p.z + R.off.z).toFixed(1)]) } return {end: R.end, got: R.got.size, t: R.t, top: R.top, ev: R.ev, path, used: ss.reduce((a, s) => a + s.l, 0)} }
// a string tied where the wagon starts carries it from the first moment
function first(R, ss){ let e = pegs[L.from].p, far = q => q.A == e ? q.B : q.A, q = ss.filter(q => (q.A == e || q.B == e) && (far(q).x - e.x)*L.dir > 0).sort((a, b) => far(b).y - far(a).y)[0]; if (q) R.v.x = L.dir*6, board(R, q, e), R.off.set(0, 0, 0) }

// ---- levels. Pegs are house number in the row + which part of the house
const LEVELS = [
  {houses: [19, 20], from: '19c', dir: 1, len: 45, pegs: '19c 19p 19gr 19r 20c 20p 20gl 20l 20r', to: '20r', say: 'Send the wagon from the chimney to the ring. Drag from hook to hook to hang a string.', hung: [[253, 23, '19p', '20p'], [264, 16.5, '19p', '20p'], [276, 17, '19p', '20p']]},
  {houses: [19, 20, 21], from: '19c', dir: 1, len: 85, pegs: '19c 19p 19gr 19r 20c 20p 20gl 20l 20r 21c 21ul 21ur 21l 21r', to: '21r', say: 'Pull a string down to loosen it. A loose one throws the wagon upward off its end.', hung: [[259, 25, '19p', '20p'], [288.5, 19.5, '20p', '21ur'], [301.5, 11.4, '20r', '21l']]},
  {houses: [21, 22, 23], from: '21c', dir: 1, len: 80, pegs: '21c 21ur 21r 22c 22ul 22ur 22p 23c 23p 23gr 23l 23r', to: '23p', say: 'Two houses over, and nearly as high as you started.', hung: [[336, 31, '21c', '22c'], [359, 31, '22c', '23c'], [376, 24, '22ur', '23p']]},
  {houses: [20, 21, 22, 23], from: '23c', dir: -1, len: 112, pegs: '20c 20p 20r 21c 21ul 21ur 21l 21r 22c 22ul 22ur 23c 23p 23l', to: '20r', say: 'Not enough string to reach. Let it fly.', hung: [[376, 23.5, '22ur', '23p'], [334, 14.8, '21r', '22ul'], [299.5, 12, '20r', '21l']]}
]
const KEY = 'christmas-lights-zip'
LEVELS.forEach(l => l.gifts = [])
let best = {}; try { best = JSON.parse(localStorage[KEY] || '{}') } catch (e){}
let dpr = 1, T = 0, trace = [], L, lv = 0, pegs = {}, strings = [], R = null, draft = null, W = 1, H = 1, won = 0, goalAt = 0
const used = () => strings.reduce((a, s) => a + s.l, 0)
async function open(i){
  lv = i; L = LEVELS[i]; R = null; draft = null; strings = []; L.ready = false; won = 0; trace = L.last || []
  let xs = L.houses.map(h => houses[h]); L.x0 = Math.min(...xs.map(d => d.x0)); L.x1 = Math.max(...xs.map(d => d.x1)); L.mid = (L.x0 + L.x1)/2; L.w = L.x1 - L.x0 + 12
  view.x = L.mid; say('Loading the block')
  while (!look?.ready || L.houses.some(h => !geos[h])) await new Promise(f => setTimeout(f, 60))
  if (L != LEVELS[lv]) return
  pegs = {}; let c = {}; L.pegs.split(' ').forEach(k => { let h = parseInt(k), p = (c[h] ||= pegsOf(h))[k.replace(/\d+/, '')]; if (p) pegs[k] = {k, p} })
  let g = pegs[L.to].p; L.goal = V(g.x, g.y - .4, g.z); L.gifts = L.hung.map(d => [d[0], d[1], cable(d[2], d[3], d[0])[2]])
  if (!L.portraitX) L.start = pegs[L.from].p
  L.houses.forEach(surface); L.ready = true
  try { let s = JSON.parse(localStorage[KEY + '-' + lv] || '[]'); strings = s.filter(d => pegs[d[0]] && pegs[d[1]]).map(d => hang(...d)) } catch (e){}
  if (used() > L.len + .01) strings = []
  resize(); say(L.say); sync()
}
const keep = () => { try { localStorage[KEY + '-' + lv] = JSON.stringify(strings.map(s => [s.a, s.b, +s.l.toFixed(2)])) } catch (e){} }

function go(){
  if (R && !R.end){ L.last = trace = R.path; R = null; say(L.say); sync(); return }
  if (!L.ready) return
  strings.forEach(s => s.lit.clear()); R = wagon(); trace = L.last || []; first(R, strings); won = 0; say(''); R.off.z = 1.6; snd.clack(.5); sync()
}
function finish(){
  L.last = trace = R.path; dirty = true
  if (R.end == 'win'){
    won = T; let left = Math.floor(L.len - used()), b = best[lv]; snd.on()
    if (!b || R.got.size > b[0] || R.got.size == b[0] && left > b[1]) best[lv] = [R.got.size, left]
    try { localStorage[KEY] = JSON.stringify(best) } catch (e){}
    say(`Made it: ${R.got.size} of ${L.gifts.length} parcels, ${left} ft of string to spare. Best: ${best[lv][0]} parcels, ${best[lv][1]} ft.`)
  } else say(R.end)
  sync()
}

// ---- sounds: short knocks and clicks only
const snd = {
  ctx: null, muted: false,
  wake(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx ||= new A(); if (this.ctx.state != 'running') this.ctx.resume() },
  tone(f, v, d, type = 'triangle', f2 = f){ let c = this.ctx; if (!c || this.muted) return; let o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d) },
  clack(v = 1){ this.tone(1500, .1*v, .035, 'square', 700); this.tone(310, .22*v, .07, 'triangle', 170) },
  thud(){ this.tone(120, .5, .16, 'sine', 45) }, rattle(v){ this.tone(95 + Math.random()*50, Math.min(.12, .02 + v*.005), .03, 'triangle', 60) }, tick(v){ this.tone(900 + v*22, .035, .018, 'square') }, tie(){ this.tone(420, .14, .05, 'triangle', 300) },
  gift(){ this.tone(980, .14, .07); this.tone(1470, .1, .12) }, on(){ this.tone(70, .4, .22, 'sine', 55); this.tone(1200, .12, .03, 'square', 300) }
}

// ---- view
// the eye stands in the road, 60 ft out and 14 up, and tips so the yards sit just above the buttons
const EYE = {y: 14, z: 60}, WALL = 65
const resize = () => { W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); over.width = W*dpr; over.height = H*dpr; dirty = true; let a = W/H, v = clamp(2*Math.atan(L.w/2/WALL/a), .74, a < 1 ? 1.25 : 1.1); cam.fov = v*180/Math.PI; cam.aspect = a; view.w = 2*WALL*Math.tan(v/2)*a; if (!R && view.w < L.w && L.ready) view.x = pegs[L.from].p.x + L.dir*view.w*.3; keepIn() }
const keepIn = () => { let h = Math.max(0, (L.w - view.w)/2); view.x = clamp(view.x, L.mid - h, L.mid + h) }
function place(){
  let v = cam.fov*Math.PI/180, tip = Math.atan(Math.tan(v/2)*(1 - 172/H)) - Math.atan((EYE.y - 1)/(EYE.z - 8))
  cam.position.set(view.x, EYE.y, EYE.z); cam.lookAt(view.x, EYE.y + Math.tan(tip)*10, EYE.z - 10); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
const toScreen = p => { let q = tmp.copy(p).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*H/2] }
const atZ = (x, y, z) => { let q = V(x/W*2 - 1, 1 - y/H*2, .5).unproject(cam).sub(cam.position); return cam.position.clone().addScaledVector(q, (z - cam.position.z)/q.z) }

// ---- hands: hook to hook ties a string, pulling one sets its slack, a tap takes it down, anything else pans
const nearPeg = (x, y, r, not) => { let b, d = r; for (let k in pegs){ if (k == not) continue; let q = toScreen(pegs[k].p), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) d = e, b = k } return b }
function nearString(x, y, r){
  let b, d = r; for (let s of strings) for (let i = 1; i < 24; i++){ let u = i/24, q = toScreen(tmp2.lerpVectors(s.A, s.B, u).setY(tmp2.y - 4*u*(1 - u)*restSag(s.d, s.l))), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) d = e, b = {s, u} } return b
}
const tmp2 = V(0, 0, 0); let grab = null, mouse = [-1, -1], hover = null
canvas.addEventListener('pointerdown', e => {
  if (grab || !L.ready) return; snd.wake(); canvas.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; mouse = [x, y]
  let run = R && !R.end, R0 = e.pointerType == 'mouse' ? 20 : 30, k = !run && nearPeg(x, y, R0), s = !run && !k && nearString(x, y, R0)
  if (R?.end) R = null, won = 0, dirty = true, say(L.say), sync()
  grab = {id: e.pointerId, x, y, k, s, moved: 0, vx: view.x, l0: s && s.s.l}
  if (k) draft = {a: k, to: null}
})
canvas.addEventListener('pointermove', e => {
  mouse = [e.clientX, e.clientY]; if (!grab){ hover = !R && L.ready ? nearPeg(...mouse, 20) : null; return } if (grab.id != e.pointerId) return
  grab.moved = Math.max(grab.moved, Math.hypot(e.clientX - grab.x, e.clientY - grab.y))
  if (draft) draft.to = nearPeg(...mouse, e.pointerType == 'mouse' ? 24 : 34, draft.a), sync()
  else if (grab.s && grab.moved > 5){
    let {s, u} = grab.s, p = atZ(...mouse, s.A.z + (s.B.z - s.A.z)*u), y = s.A.y + (s.B.y - s.A.y)*u - p.y, sag = Math.max(0, y)/(4*u*(1 - u))
    s.l = clamp(s.d + 8/3*sag*sag/s.d, s.d*1.004, Math.min(s.d*1.3, MAX, L.len - used() + s.l)); sync()
  } else if (!grab.s && !(R && !R.end)) view.x = grab.vx - (e.clientX - grab.x)*view.w/W, keepIn()
})
const drop = e => {
  if (!grab || grab.id != e.pointerId) return; let g = grab, d = draft; grab = draft = null
  if (e.type == 'pointercancel'){ sync(); return }
  if (d?.to) tie(d.a, d.to)
  else if (g.s && g.moved <= 5) strings.splice(strings.indexOf(g.s.s), 1), snd.tie()
  keep(); sync()
}
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop)
function tie(a, b, l){
  if (strings.some(s => s.a == a && s.b == b || s.a == b && s.b == a)) return
  if (Math.abs(pegs[a].p.x - pegs[b].p.x) < 3) return say('Too steep for the pulley.')
  let d = pegs[a].p.distanceTo(pegs[b].p)*1.004, left = L.len - used(); if (d > MAX) return say(`Too far: one string reaches ${MAX} ft and that is ${Math.ceil(d)}.`)
  if (d > left) return say(`That needs ${Math.ceil(d)} ft and you have ${Math.floor(left)}.`)
  strings.push(hang(a, b, l || Math.min(left, MAX, d*1.004))); snd.tie()
}

// ---- controls
const btn = (label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = inner; b.onclick = () => { snd.wake(); f(b); b.blur() }; return b }
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'>${d}</svg>`
const goB = btn('send the wagon', 'Send', go); goB.id = 'go'
const clearB = btn('take every string down', svg('<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>'), () => { R = null; won = 0; strings = []; say(L.say); keep(); sync() })
const SPK = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>', sndB = btn('sound', svg(SPK + '<path d="M16 9q2 3 0 6"/>'), () => { snd.muted = !snd.muted; sndB.innerHTML = svg(SPK + (snd.muted ? '<path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6"/>')) })
const lvB = LEVELS.map((_, i) => btn('street ' + (i + 1), i + 1, () => open(i)))
const nextB = btn('next level', 'Next level', () => open(lv + 1)); nextB.id = 'next'; document.body.append(nextB)
$('#bar').append(...lvB, goB, clearB, sndB)
addEventListener('keydown', e => { if (e.code == 'Space'){ e.preventDefault(); snd.wake(); go() } })
function say(t){ if ($('#say').textContent != t) $('#say').textContent = t }
function sync(){
  let left = L.len - used(), over = draft?.to && pegs[draft.a].p.distanceTo(pegs[draft.to].p)*1.004; if (over) left -= over
  $('#left').textContent = Math.floor(left) + ' ft left'; $('#left').className = left < 0 ? 'short' : ''; $('#got').textContent = `${R ? R.got.size : 0}/${L.gifts.length} parcels`
  goB.textContent = R && !R.end ? 'Stop' : R ? 'Again' : 'Send'; lvB.forEach((b, i) => b.setAttribute('aria-pressed', i == lv)); clearB.disabled = !strings.length; nextB.style.visibility = R?.end == 'win' && lv < LEVELS.length - 1 ? 'visible' : 'hidden'; dirty = true
}

// ---- the wagon: 3 ft, pressed steel, rubber tyres, parcels roped in, in a rigid steel frame under a pulley
const RED = new THREE.Color('#b3261e'), rim = new THREE.Color('#d8d4c8'), tyre = new THREE.Color('#2b2b2d'), iron = new THREE.Color('#8b9199'), paper = new THREE.Color('#b98d4b'), red = new THREE.Color('#a3201c')
function parcel(g, x, y, z, s, c = paper){ g.box(x - .5*s, y, z - .38*s, x + .5*s, y + .6*s, z + .38*s, c); g.box(x - .06*s, y - .01, z - .39*s, x + .06*s, y + .61*s, z + .39*s, red); g.box(x - .51*s, y - .01, z - .05*s, x + .51*s, y + .61*s, z + .05*s, red) }
const plain = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide}), things = [], put = g => { let m = new THREE.Mesh(g, plain); m.frustumCulled = false; things.push(m); return m }
const wagonG = (() => {
  let g = new Geo(0), y = -HANG, b = y + .52
  g.box(-1.5, b, -.66, 1.5, b + .06, .66, RED); for (let z of [-.66, .62]) g.box(-1.5, b, z, 1.5, b + .36, z + .04, RED); for (let x of [-1.5, 1.46]) g.box(x, b, -.66, x + .04, b + .36, .66, RED)
  for (let x of [-1, 1]){ g.tube(V(x, y + .36, -.72), V(x, y + .36, .72), .04, .04, iron, 0, 6); for (let z of [-.72, .58]){ let c = V(x, y + .36, z), d = V(x, y + .36, z + .14); g.tube(c, d, .36, .36, tyre, 0, 18); for (let [e, k] of [[c, -1], [d, 1]]) for (let i = 0; i < 18; i++){ let q = a => V(e.x + Math.cos(a*Math.PI/9)*.36, e.y + Math.sin(a*Math.PI/9)*.36, e.z), h = a => V(e.x + Math.cos(a*Math.PI/9)*.22, e.y + Math.sin(a*Math.PI/9)*.22, e.z + k*.01); g.tri(e, q(i), q(i + 1), tyre, 0); g.tri(V(e.x, e.y, e.z + k*.01), h(i), h(i + 1), rim, 0) } } }
  g.tube(V(1.5, b + .05, 0), V(2.0, b + .5, 0), .035, .035, iron, 0, 5); g.tube(V(2.0, b + .5, -.22), V(2.0, b + .5, .22), .035, .035, iron, 0, 5)
  parcel(g, -.55, b + .06, 0, 1.15); parcel(g, .65, b + .06, .1, .85, new THREE.Color('#3b6b52')); parcel(g, -.4, b + .75, -.05, .7, new THREE.Color('#c9c2ae'))
  for (let x of [-1.4, 1.4]) for (let z of [-.64, .64]) g.tube(V(x, b + .3, z), V(0, -.35, 0), .03, .03, iron, 0, 5)
  g.tube(V(0, -.4, 0), V(0, .1, .09), .045, .045, iron, 0, 5); g.tube(V(0, .13, -.06), V(0, .13, .06), .2, .2, iron, 0, 12)
  return g.done()
})()
const wagonM = put(wagonG), giftG = (() => { let g = new Geo(0); parcel(g, 0, -.45, 0, 1.25); return g.done() })(), giftM = [0, 1, 2].map(() => put(giftG))
const MAXW = 3000, wP = new THREE.BufferAttribute(new Float32Array(MAXW*6), 3), wireG = new THREE.BufferGeometry(); wireG.setAttribute('position', wP)
const wire = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({color: '#4d5a48'})); wire.frustumCulled = false; things.push(wire)
const cable = (a, b, x) => { let A = pegs[a].p, B = pegs[b].p, u = (x - A.x)/(B.x - A.x); return [x, A.y + (B.y - A.y)*u + 1.2 - 4*u*(1 - u)*1.2, A.z + (B.z - A.z)*u] }

// ---- drawing. The street, wire, wagon and lit bulbs go through look; hooks, ring, slack strings and the last run's trace are
// marks on a flat canvas on top, so they read in the dark. Bulbs are a foot apart and come on as the pulley goes over them.
const COL = ['#ff3528', '#25d455', '#3474ff', '#ffac22', '#ff4fa8'], ctx = over.getContext('2d')
let drawn = ''
function layout(t){
  let nw = 0, glow = [], Wr = wP.array, q = V(0, 0, 0), line = (a, b, c, d, e, f) => { if (nw < MAXW) Wr.set([a, b, c, d, e, f], nw++*6) }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineCap = 'round'
  let running = R && !R.end
  if (trace.length && !won){ ctx.fillStyle = `rgba(255,225,170,${running ? .28 : .5})`; for (let p of trace){ let [x, y] = toScreen(p); ctx.beginPath(); ctx.arc(x, y, 1.3, 0, 7); ctx.fill() } }
  let span = (A, B, sag, n0, s) => {
    let len = A.distanceTo(B) + 8/3*sag*sag/Math.max(1, A.distanceTo(B)), m = Math.max(2, Math.ceil(len/1.5)), px = A.x, py = A.y, pz = A.z
    ctx.strokeStyle = s && !s.ghost ? 'rgba(190,205,190,.34)' : 'rgba(255,240,200,.8)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(...toScreen(A))
    for (let i = 1; i <= m; i++){ let u = i/m; q.lerpVectors(A, B, u); q.y -= 4*u*(1 - u)*sag; if (!s.ghost) line(px, py, pz, q.x, q.y, q.z); px = q.x; py = q.y; pz = q.z; ctx.lineTo(...toScreen(q)) }
    ctx.stroke()
    if (!s.ghost) for (let j = Math.ceil(n0); j < n0 + len; j++){
      let u = (j - n0)/len, c = COL[((j % 5) + 5) % 5]; q.lerpVectors(A, B, u); q.y -= 4*u*(1 - u)*sag
      if (s.lit.has(j)) glow.push([q.x, q.y - .13, q.z, c, .075]); else { let [x, y] = toScreen(q); ctx.globalAlpha = .42; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y + 1.5, 1.4, 0, 7); ctx.fill(); ctx.globalAlpha = 1 }
    }
    return len
  }
  for (let s of strings){
    if (R && R.on == s){ let a = R.p.distanceTo(s.A), b = R.p.distanceTo(s.B), ex = Math.max(0, s.l - a - b), P2 = R.p.clone().add(R.off), n = span(s.A, P2, restSag(a, a + ex*a/(a + b)) + .012*a, .5, s); span(P2, s.B, restSag(b, b + ex*b/(a + b)) + .012*b, .5 + n, s) }
    else span(s.A, s.B, Math.max(0, restSag(s.d, s.l) + s.sag), .5, s)
  }
  if (draft){ let A = pegs[draft.a].p, B = draft.to ? pegs[draft.to].p : atZ(...mouse, A.z); span(A, B, .02*A.distanceTo(B), .5, {ghost: 1}) }
  new Set(L.hung.map(d => d[2] + ' ' + d[3])).forEach(k => { let [a, b] = k.split(' '), n = 30, last; for (let i = 0; i <= n; i++){ let q = cable(a, b, pegs[a].p.x + (pegs[b].p.x - pegs[a].p.x)*i/n); if (last) line(...last, ...q); last = q } })
  L.hung.forEach((d, i) => { if (R?.got.has(i)) return; let g = L.gifts[i]; line(...cable(d[2], d[3], d[0]), d[0], d[1] + .3, g[2]); glow.push([d[0], d[1] + .55, g[2] + .3, '#ffc070', .06]) })
  q.set(1.4, -HANG + 1.0, .7).applyMatrix4(wagonM.matrix); glow.push([q.x, q.y, q.z, '#ffd8a0', .17]); q.set(-1.4, -HANG + 1.0, .7).applyMatrix4(wagonM.matrix); glow.push([q.x, q.y, q.z, '#ffd8a0', .14])
  // marks
  let ring = (p, r, w, a) => { let [x, y] = toScreen(p); ctx.strokeStyle = `rgba(255,242,210,${a})`; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke() }
  let g0 = toScreen(L.goal), g1 = toScreen(q.copy(L.goal).setX(L.goal.x + 2.6)); ring(L.goal, Math.abs(g1[0] - g0[0]), 2, .9)
  // the wagon, also when a gable hides it
  if (!R || running){ q.set(0, -1.8, 0).applyMatrix4(wagonM.matrix); ring(q, 2.4*W/view.w, 1.2, .5) }
  if (!running) for (let k in pegs){ let hot = k == hover || k == draft?.a || k == draft?.to; if (hot) ring(pegs[k].p, 11, 2, 1); else ring(pegs[k].p, 4, 1.8, .85) }
  wireG.setDrawRange(0, nw*2); wP.needsUpdate = true
  // look only hears about bulbs that changed or moved
  let key = glow.map(d => d[0].toFixed(2) + d[1].toFixed(2)).join() + nw; if (key != drawn){ drawn = key; look.bulbs(glow); dirty = true }
}

let last = performance.now(), acc = 0, phys = 0, physN = 0
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last)/1000); last = now; T += dt; let t = T
  if (!look || !L.ready){ if (look){ place(); look.frame(cam) } return }
  if (R && !R.end){
    acc += dt; let t0 = performance.now()
    while (acc > DT && !R.end){
      acc -= DT; let s = R.on; step(R, strings); if (++R.n % 14 == 0) R.path.push(R.p.clone().add(R.off).setY(R.p.y + R.off.y - 1.6))
      if (s && R.on != s) s.sag = 0, s.sv = -14
      if (R.on){ let q = R.on, j = Math.round(R.p.distanceTo(q.A)); if (q.j != j){ let a = q.j ?? j, d = Math.sign(j - a) || 1; for (let k = a; k != j + d; k += d) q.lit.set(k, t); if (j % 2 == 0) snd.tick(R.v.length()); q.j = j } }
      else if (R.ground){ let j = Math.floor(R.p.x/1.1); if (j != R.j && R.j != null) snd.rattle(R.v.length()); R.j = j }
    }
    phys += performance.now() - t0; physN++
    for (let e of R.ev.splice(0)) e == 'gift' ? (snd.gift(), sync()) : e == 'roof' || e == 'yard' ? snd.thud() : snd.clack(e == 'catch' ? 1 : .6)
    $('#fast').textContent = Math.round(R.v.length()*.6818) + ' mph'
    if (view.w < L.w) view.x += (R.p.x + clamp(R.v.x*.35, -12, 12) - view.x)*Math.min(1, dt*5), keepIn()
    if (R.end) finish()
    dirty = true
  } else if (R && won && t - won < 3.5){ for (acc += dt; acc > DT; acc -= DT){ step(R, strings); R.end = 'win' } for (let e of R.ev.splice(0)) if (e == 'roof' || e == 'yard') snd.thud(); dirty = true }
  else if (!R) $('#fast').textContent = best[lv] ? `best ${best[lv][0]}/${L.gifts.length} ${best[lv][1]}ft` : '0 mph'
  if (!R) strings.forEach(s => s.j = null)
  // once it is home every bulb comes on, outward from where the pulley left
  if (won) for (let s of strings) if (s.lit.size && s.lit.size < s.l){ let k = [...s.lit.keys()], a = Math.min(...k), b = Math.max(...k); s.lit.set(Math.max(0, a - 1), t); s.lit.set(b + 1, t) } else if (!s.lit.size) s.lit.set(Math.round(s.l/2), t)
  for (let s of strings){ s.sv += (-s.sag*190 - s.sv*2.2)*dt; s.sag += s.sv*dt; s.sag = clamp(s.sag, -2, 2); if (Math.abs(s.sag) + Math.abs(s.sv) < .02) s.sag = s.sv = 0 }
  place()
  let r = R || {p: pegs[L.from].p, off: V(0, 0, 0), th: 0}
  wagonM.matrixAutoUpdate = false; wagonM.position.copy(r.p).add(r.off); if (!R) wagonM.position.x += L.dir*.6, wagonM.position.z += 1.6
  wagonM.rotation.set(0, L.dir < 0 ? Math.PI : 0, L.dir < 0 ? -r.th : r.th); wagonM.updateMatrix()
  giftM.forEach((m, i) => { let g = L.gifts[i]; m.visible = !!g && !R?.got.has(i); if (g) m.position.set(...g), m.rotation.y = .3 + i })
  layout(t); look.frame(cam, dirty); dirty = false
}
addEventListener('resize', () => resize())
window.__zip = {get look(){ return look }, get trace(){ return trace }, curveY, LEVELS, open, sim, tie, go, hang, toScreen, view, get L(){ return L }, get pegs(){ return pegs }, get strings(){ return strings }, get R(){ return R }, get ms(){ return phys/physN }, under}
open(0); requestAnimationFrame(frame)
