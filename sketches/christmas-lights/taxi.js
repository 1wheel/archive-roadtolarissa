// Taxi: hang lights from a moving pickup on the real block, against the clock.
import * as THREE from './three.module.min.js'
import * as east from './street.js?5'
import * as west from './street.js?5w' // a second copy, so both sides' hooks can be up at once
import {openLook} from './street-look.js?6'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), $ = s => document.querySelector(s)
const canvas = $('#c'), cam = new THREE.PerspectiveCamera(62, 1, .3, 6000), START = 19

// ---- the street: everything that loads it is in this block.
// World feet are the east side's (x south, y up, z west, road from 35 to 64); the west side is the same thing turned half way round.
const truck = {m: 'silverado', c: '#8c1c16', r: '#b9bcbf', x: 0, y: 0, z: 0, h: 0}
const plain = window.fetch // the look draws the cars in cars.json; ours joins the list, and is moved every frame
window.fetch = async (u, o) => { let r = await plain(u, o); if (!String(u).endsWith('cars.json')) return r; let j = await r.json(); j.cars.push(truck); cars = j; window.fetch = plain; return {json: () => j} }
let cars = null
// the look's car shader, taught to lean the body, steer the front wheels and spin all four; only ours is marked to move
const moving = [], LEAN = `uniform vec4 uMove; const float AX = 6.433, WB = 11.958, R = 1.32;
void move(inout vec3 q, inout vec3 n, uint m){
  float a = abs(q.x - AX) < 1.5 ? AX : AX - WB; bool wheel = abs(q.y) > 2.5 && length(vec2(q.x - a, q.z - R)) < 1.42 && (m == 4u || m == 5u || m == 16u || m == 10u || m == 1u); vec2 k;
  if (!wheel){ k = vec2(cos(uMove.x), sin(uMove.x)); q.z -= R; q.yz = vec2(q.y*k.x - q.z*k.y, q.y*k.y + q.z*k.x); n.yz = vec2(n.y*k.x - n.z*k.y, n.y*k.y + n.z*k.x); q.z += R; return; }
  k = vec2(cos(uMove.z), sin(uMove.z)); vec3 d = q - vec3(a, sign(q.y)*2.9, R); d.xz = vec2(d.x*k.x + d.z*k.y, d.z*k.x - d.x*k.y); n.xz = vec2(n.x*k.x + n.z*k.y, n.z*k.x - n.x*k.y);
  if (a == AX){ k = vec2(cos(uMove.y), sin(uMove.y)); d.xy = vec2(d.x*k.x - d.y*k.y, d.x*k.y + d.y*k.x); n.xy = vec2(n.x*k.x - n.y*k.y, n.x*k.y + n.y*k.x); } q = d + vec3(a, sign(q.y)*2.9, R); }
void main(){`, WAS = 'vP = put(vL) + uAt.xyz; vN = put(aN);'
let makeCars = null
Object.defineProperty(window, 'makeCars', {configurable: true, get: () => makeCars, set(f){ makeCars = V => { let prog = V.prog; V.prog = (vs, fs, n) => { if (!vs.includes(WAS)) return prog(vs, fs, n); let p = prog(vs.replace('void main(){', LEAN).replace(WAS, 'vec3 q = vL, n = aN; if (uAt.w > 900.) move(q, n, aM); vP = put(q) + uAt.xyz; vN = put(n);'), fs, n); moving.push(p); return p }; f(V); V.prog = prog } }})
const [, , look, plan, plants] = await Promise.all([east.loadStreet('e'), west.loadStreet('w'), openLook(canvas, {side: 'e', at: [330, 8, 45], sharp: 1.25}), ...['plan', 'plants'].map(f => fetch(`street-look/scene/${f}.json`).then(r => r.json()))])
const turn = (s, x, z) => s ? [-.93 - x, 99.1 - z] : [x, z], MID = 49.55
const GH = Float32Array.from({length: 660*140}, (_, i) => look.height(i % 660*2 - 660, Math.floor(i/660)*2 - 90) ?? 0) // every two feet
const ground = (x, z) => { let u = clamp((x + 660)/2, 0, 658.9), v = clamp((z + 90)/2, 0, 138.9), i = Math.floor(u), j = Math.floor(v), k = j*660 + i; u -= i; v -= j; return (GH[k]*(1 - u) + GH[k + 1]*u)*(1 - v) + (GH[k + 660]*(1 - u) + GH[k + 661]*u)*v }
const HOUSES = [east, west].flatMap((st, s) => st.houses.map((h, i) => {
  let runs = st.runs.filter(r => r.h == i && ['gutter', 'gable', 'rail'].includes(r.name) && r.hooks[0].p.z > -9 && r.hooks[0].p.y < 26).slice(0, 5).map(r => r.hooks.map(k => { let [x, z] = turn(s, k.p.x, k.p.z); return {x, y: k.p.y, z, on: 0} }))
  let [x, z] = turn(s, h.x, h.f), xs = runs.flat().map(k => k.x); return {s, i, x, z, runs, hooks: runs.flat(), lit: 0, x0: Math.min(...xs), x1: Math.max(...xs), top: Math.max(...runs.flat().map(k => k.y)), n: 0, done: 0, bulbs: []}
})).filter(h => h.hooks.length > 7)
const solid = [], parked = [], HX = 1300, HZ = 260, HX0 = -650, HZ0 = -80
for (let q of plants.plants){ let [x, , z] = look.toGame([q.x, q.y, 0]); if (Math.abs(x) < 660 && z > -60 && z < 160 && (q.d || q.h > 9)) solid.push({x, z, r: clamp((q.d || .6)/2, .3, 2), kind: 'tree'}) }
for (let [st, s] of [[east, 0], [west, 1]]) for (let l of st.lights) if (l.h < 0 && l.p.y > 8){ let [x, z] = turn(s, l.p.x, l.p.z - .5); solid.push({x, z, r: .4, kind: 'lamp'}) }
for (let c of cars.cars) if (c != truck){ let [x, , z] = look.toGame([c.x, c.y, 0]), a = (90 - c.h)*Math.PI/180, [x1, , z1] = look.toGame([c.x + Math.cos(a), c.y + Math.sin(a), 0]); if (Math.abs(x) < 660 && z > -60 && z < 160){ let h = Math.atan2(z1 - z, x1 - x), b = {c, x, z, h, home: [x, z, h], vx: 0, vz: 0, w: 0, alarm: -9, parts: [-4.7, 0, 4.7].map(k => ({k, x: x + Math.cos(h)*k, z: z + Math.sin(h)*k, r: 3, kind: 'car', of: c}))}; for (let p of b.parts) p.body = b, solid.push(p); parked.push(b) } }
const block = (() => { // where buildings stand, a foot to the pixel
  let c = document.createElement('canvas'), q = c.getContext('2d'); c.width = HX; c.height = HZ; q.beginPath()
  for (let [, ring] of plan.b) ring.forEach((p, i) => { let [x, , z] = look.toGame([...p, 0]); q[i ? 'lineTo' : 'moveTo'](x - HX0, z - HZ0) })
  q.fill('nonzero'); let d = q.getImageData(0, 0, HX, HZ).data; return Uint8Array.from({length: HX*HZ}, (_, i) => d[i*4 + 3] > 100)
})()
// the truck's walls: the buildings, and the narrow gaps between them closed a little behind the fronts, so there is no back yard to get lost in
const wall = block.slice()
for (let i = 0; i < HX; i++) for (let [lo, hi] of [[-60, -3], [102, 160]]){ let X = i + HX0, near = [X < -500 ? 1 : 0, X > 560 ? 1 : 0]; for (let d = 0; d < 20; d++) for (let q of [0, 1]) for (let z = lo; z < hi && !near[q]; z += 3) if (block[(z - HZ0)*HX + clamp(i + (q ? d : -d), 0, HX - 1)]) near[q] = 1; if (near[0] && near[1]) for (let z = lo - 20; z < hi + 18; z++) if (z - HZ0 >= 0 && z - HZ0 < HZ) wall[(z - HZ0)*HX + i] = 1 }
const road = (() => { // and where the asphalt is
  let g = []; return Promise.all(['e', 'w'].map(async s => { let i = new Image; i.src = `street/${s}-ground.png?5`; await i.decode(); let c = document.createElement('canvas'); c.width = 1280; c.height = 160; let q = c.getContext('2d'); q.drawImage(i, 0, 0); return q.getImageData(0, 0, 1280, 160).data }))
})()
const MASK = await road
const paved = (x, z) => { let s = z > MID ? 1 : 0, [a, b] = turn(s, x, z), i = Math.floor(a + 640), j = Math.floor(b + 60); if (i < 0 || i > 1279 || j < 0 || j > 159) return 1; let k = (j*1280 + i)*4; return MASK[s][k] > 128 ? 1 : MASK[s][k + 1] > 128 ? .5 : 0 }

// The look is made for walking. At driving speed it would start its sky light over three times a second and rebuild every tuft of grass on the way, which drops frames:
// so light is worked out for longer stretches and every other frame, the whole block's trees are grown at the start, loose grass and leaves come only between games, and trees lost in the dark aren't drawn
{ let V = look.V, [near, far] = V.vol.G, bake = V.bake, grow = V.growTrees, n = 0; near.move = 70; near.ahead = 46; far.move = 170; far.ahead = 60
  V.bake = all => all || n++ % 2 ? bake(all) : 0
  V.growTrees = () => { if (state != 'go' || n % 8 == 0 && V.trees.some(t => !t.built && !t.bad)) grow(1300) }
  V.plantsOff = {skip: t => !t.tile && Math.hypot(t.o[0] - V.eye[0], t.o[1] - V.eye[1]) > 600} }

// ---- short sounds
let ac, out, muted = false
try { muted = !!localStorage['christmas-taxi-mute'] } catch (e){}
function wakeSound(){ if (!ac){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A; out = ac.createGain(); out.gain.value = .35; out.connect(ac.destination) } if (ac.state != 'running') ac.resume() }
function beep(f0, f1, dur, vol = .5, type = 'triangle', at = 0){
  if (!ac || muted) return
  let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + dur)
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02)
}


let motor = null
function hiss(dur, f, vol){ if (!ac || muted) return; let n = Math.floor(ac.sampleRate*dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), s = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(); for (let i = 0; i < n; i++) d[i] = (Math.random()*2 - 1)*(1 - i/n)**2; s.buffer = b; l.type = 'bandpass'; l.frequency.value = f; g.gain.value = vol; s.connect(l); l.connect(g); g.connect(out); s.start() }
function engine(){
  if (!ac) return
  if (!motor){ let o = ac.createOscillator(), l = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; l.type = 'lowpass'; g.gain.value = 0; o.connect(l); l.connect(g); g.connect(out); o.start(); motor = {o, l, g} }
  let v = Math.hypot(car.vx, car.vz), gear = v % 34/34, t = ac.currentTime
  motor.o.frequency.setTargetAtTime(38 + gear*46 + v*.25, t, .04); motor.l.frequency.setTargetAtTime(160 + v*4, t, .05); motor.g.gain.setTargetAtTime(muted || state != 'go' ? 0 : .11, t, .08)
}

// ---- the truck: feet and seconds, 120 steps a second
const STEP = 1/120, GRAV = 32, TOP = 100, car = {}, keys = {}, touch = {steer: 0, drift: 0, back: 0, on: 0}
let state = 'wait', clock = 45, score = 0, combo = 0, comboT = 0, count = 0, target = null, best = 0, driftT = 0, driftPts = 0, air = 0, hitT = 9, t = 0, shake = 0, passV = 0, passN = 0, tide = 0, slidT = 0, stuck = 0, freed = 0, last = null
try { best = +localStorage['christmas-taxi-best'] || 0 } catch (e){}
const mult = () => Math.min(9, 1 + combo)
function trick(name, pts, up = 1){ combo += up; comboT = 5; let p = Math.round(pts*mult()); score += p; pop(name, p) }
function reset(){
  Object.assign(car, {x: 372, z: MID, h: Math.PI, vx: 0, vz: 0, glance: 0, spotX: 372, spotZ: MID, spotT: 0, y: ground(372, MID), vy: 0, w: 0, pitch: 0, up: 0, steer: 0, boost: 0, roll: 0, spin: 0, road: 1})
  clock = 45; score = combo = comboT = count = driftPts = driftT = air = slidT = 0; hitT = 9; last = null
  for (let h of HOUSES){ h.done = h.n = h.lit = 0; h.bulbs = []; h.hooks.forEach(k => k.on = 0) } nWire = 0; look.house('all', {lights: false, windows: false})
  for (let b of parked) [b.x, b.z, b.h] = b.home, b.vx = b.vz = b.w = 0, b.alarm = -9, b.moved = b.gone = 0, settle(b); stuck = freed = 0
  target = HOUSES.find(h => !h.s && h.i == START); layRope()
}
function next(){
  let L = HOUSES.filter(h => !h.done && h != target).map(h => { let dx = h.x - car.x, dz = h.z - car.z, d = Math.hypot(dx, dz), a = (dx*Math.cos(car.h) + dz*Math.sin(car.h))/d; return [Math.abs(d - (110 + count*9)) - a*110 + Math.random()*70 + (h.s == target.s ? 25 : 0), h, d] }).sort((a, b) => a[0] - b[0])
  if (!L.length) return finish('Whole block lit'); target = L[0][1]; last = null; passN = 0
  return L[0][2]
}
function finish(why){ state = 'over'; over = performance.now(); let b = score > best; best = Math.max(best, score); try { localStorage['christmas-taxi-best'] = best } catch (e){} say(`<b>${why}</b>${count} house${count == 1 ? '' : 's'}, ${score.toLocaleString()} points${b ? '\nNew best' : ''}\n\n${coarse ? 'Tap' : 'Press space'} to go again`); beep(300, 80, .6, .5, 'sawtooth') }

// where to drive for the string to reach: along the road past the house. Off the road, the way back to it that no building blocks
const open_ = (x, z, X, Z) => { let n = Math.ceil(Math.hypot(X - x, Z - z)/3); for (let i = 1; i <= n; i++) if (wall[Math.floor(z + (Z - z)*i/n - HZ0)*HX + Math.floor(x + (X - x)*i/n - HX0)]) return false; return true }
function aim(){
  let g = target, dir = car.x < g.x0 - 8 ? 1 : car.x > g.x1 + 8 ? -1 : Math.cos(car.h) < 0 ? -1 : 1, x = car.x + dir*Math.max(45, car.v*.8)
  if (Math.abs(car.z - MID) > 18) for (let o = 0; o < 130; o += 10) for (let q of [x + dir*o, x - dir*o]) if (open_(car.x, car.z, q, MID)) return [q, MID]
  return [x, MID]
}
// walls, trunks and posts turn the truck along them and let it run on
function bump(nx, nz, deep, kind){
  car.x += nx*deep; car.z += nz*deep; let vn = car.vx*nx + car.vz*nz; if (vn >= 0) return
  let hard = -vn, v = Math.hypot(car.vx, car.vz), k = -car.vx*nz + car.vz*nx, rev = car.vx*Math.cos(car.h) + car.vz*Math.sin(car.h) < 0
  if (Math.abs(k) < v*.35){ let [x, z] = aim(); k = -(x - car.x)*nz + (z - car.z)*nx } // head on: whichever way leads on
  let q = Math.sign(k) || 1, keep = v*(1 - .45*(hard/v)**2), a
  car.vx = -nz*q*keep + nx*5; car.vz = nx*q*keep + nz*5
  a = Math.atan2(car.vz, car.vx) + (rev ? Math.PI : 0) - car.h; car.glance = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -1.7, 1.7)
  if (hard > 9 && hitT > .25){ hitT = 0; shake = Math.min(1, hard/45); hiss(.22, 380, Math.min(1.4, hard/28)); beep(120, 45, .16, .6, 'square') }
  if (hard > 45){ if (combo > 1) pop('COMBO LOST', 0); combo = comboT = driftPts = 0 }
}
// parked cars give way
function settle(b){ for (let p of b.parts) p.x = b.x + Math.cos(b.h)*p.k, p.z = b.z + Math.sin(b.h)*p.k; b.fresh = 1 }
function shove(p, nx, nz, deep){ // n points from the car to the truck
  let b = p.body, vn = car.vx*nx + car.vz*nz, hard = Math.max(0, -vn), rx = p.x - b.x, rz = p.z - b.z
  b.x -= nx*deep; b.z -= nz*deep; b.moved = 1; settle(b)
  let bn = b.vx*nx + b.vz*nz, J = bn - vn; if (J <= 0) return
  b.vx -= nx*(J*1.1 + 5); b.vz -= nz*(J*1.1 + 5); b.w += clamp((rx*-nz + rz*nx)*J*.018, -2.5, 2.5); car.vx += nx*J*.07; car.vz += nz*J*.07
  if (hard > 5 && hitT > .2){ hitT = 0; shake = Math.min(.7, hard/60); hiss(.25, 900, Math.min(1.5, .4 + hard/35)); beep(150, 50, .12, .6, 'square'); if (t - b.alarm > 3){ b.alarm = t; for (let i = 0; i < 3; i++) beep(1250, 1240, .09, .22, 'square', .25 + i*.36), beep(950, 940, .09, .22, 'square', .43 + i*.36) } }
}
function roll(dt){
  for (let b of parked) if (b.moved){
    b.x += b.vx*dt; b.z += b.vz*dt; b.h += b.w*dt; let k = Math.exp(-dt*2.2); b.vx *= k; b.vz *= k; b.w *= Math.exp(-dt*3)
    for (let p of b.parts) for (let o of solid) if (o.kind == 'car' && o.body != b){ let dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz); if (d < 5.6){ d ||= .01; let q = o.body, m = (5.6 - d)*.5; b.x += dx/d*m; b.z += dz/d*m; q.x -= dx/d*m; q.z -= dz/d*m; q.moved = 1; q.vx += b.vx*.1; q.vz += b.vz*.1; settle(q) } }
    for (let p of b.parts){ let i = Math.floor(p.x - HX0), j = Math.floor(p.z - HZ0); if (wall[j*HX + i]){ let s = p.z > MID ? -1 : 1; b.z += s*.4; b.vz *= -.2; b.vx *= .9 } } // against a house: back toward the road
    settle(b); if (Math.abs(b.vx) + Math.abs(b.vz) + Math.abs(b.w)*4 < .3) b.moved = 0
  }
}
function free(){ // set down on the road, rolling, facing the way to go
  freed++; stuck = 0; let g = target, d = car.x < g.x ? 1 : -1; if (Math.abs(car.x - g.x) < 30) d = Math.cos(car.h) < 0 ? -1 : 1
  Object.assign(car, {x: clamp(car.x - (Math.abs(car.x - g.x) < 30 ? d*30 : 0), -600, 600), z: MID, h: d < 0 ? Math.PI : 0, vx: d*30, vz: 0, w: 0, up: 1.2, vy: 0, glance: 0, spotX: car.x, spotZ: MID, spotT: 0}); camH = car.h; layRope(); hiss(.2, 600, .6)
}
function step(dt){
  t += dt; hitT += dt; let go = state == 'go'
  let steer = clamp((keys.r || 0) - (keys.l || 0) + touch.steer, -1, 1), gas = go ? (touch.on ? !touch.back : keys.u) ? 1 : 0 : 0, back = go && (keys.d || touch.back), drift = go && (keys.s || touch.drift)
  if (!go) steer = 0
  car.steer += (steer - car.steer)*Math.min(1, dt*(steer ? 9 : 14))
  let c = Math.cos(car.h), s = Math.sin(car.h), f = car.vx*c + car.vz*s, l = -car.vx*s + car.vz*c, v = Math.hypot(f, l), on = car.up <= 0
  car.road = paved(car.x, car.z); let grip = car.road == 1 ? 9 : car.road ? 7 : 4.5, top = (car.road ? TOP : 88) + (car.boost > 0 ? 28 : 0)
  car.boost = Math.max(0, car.boost - dt)
  let slip = v > 12 ? Math.abs(Math.atan2(l, Math.abs(f))) : 0, sliding = on && slip > .2 && v > 24
  if (on){
    if (drift) grip *= .2; if (car.glance) grip *= .35
    if (gas) f += Math.max(0, (car.boost > 0 ? 95 : 62)*(1 - f/top))*dt*(f < 20 ? 1.5 : 1)
    if (back) f += (f > 1 ? -95 : -62*(1 + f/36))*dt
    if (!gas && !back) f -= f*.55*dt
    if (f > top) f -= (f - top)*1.6*dt
    let was = l; l *= Math.exp(-grip*dt); if (Math.abs(f) > 5) f += Math.sign(f)*(Math.abs(was) - Math.abs(l))*(drift ? .75 : .62) // a slide feeds forward, so corners keep their speed
    let bite = clamp(f/14, -1, 1)*(1 - .42*clamp((v - 40)/70, 0, 1)), want = car.steer*bite*(drift ? v < 48 ? 4.1 : 3.1 : back && f > 1 ? 3.3 : f < 0 ? 2.8 : 2.35); if (drift && want*l < 0 && f > 0) want *= clamp(1.5 - slip*1.35, .1, 1) // hold the slide, don't spin
    car.w += (want - car.w)*Math.min(1, dt*(drift ? 7 : 11))
  } else car.w += (car.steer*1.5 - car.w)*Math.min(1, dt*4) // a little say in the air
  if (car.glance){ let q = clamp(car.glance, -7*dt, 7*dt); car.h += q; car.glance -= q; if (Math.abs(car.glance) < .01) car.glance = 0 }
  car.vx = f*c - l*s; car.vz = f*s + l*c; car.h += car.w*dt; c = Math.cos(car.h); s = Math.sin(car.h) // the nose turns first, the weight follows as the tires bite
  let x0 = car.x; car.x += car.vx*dt; car.z += car.vz*dt

  let nearby = solid.filter(b => { let dx = car.x - b.x, dz = car.z - b.z; return b.near || dx*dx + dz*dz < 400 })
  // two round bumpers, front and back, against walls, trunks, posts and parked cars
  for (let o of [5.6, 0, -5.6]){
    let r = 3, x = car.x + Math.cos(car.h)*o, z = car.z + Math.sin(car.h)*o, px = 0, pz = 0, m = 0
    if (car.up < 5) for (let b of nearby){ let dx = x - b.x, dz = z - b.z, R = r + b.r; if (dx*dx + dz*dz < R*R && !(b.kind == 'car' && car.up > 3.6)){ let d = Math.hypot(dx, dz) || .01; b.hit = t; if (b.of) b.of.hit = t, shove(b, dx/d, dz/d, R - d); else bump(dx/d, dz/d, R - d, b.kind) } }
    let i0 = Math.floor(x - HX0), j0 = Math.floor(z - HZ0)
    for (let j = j0 - 4; j <= j0 + 4; j++) for (let i = i0 - 4; i <= i0 + 4; i++) if (i >= 0 && i < HX && j >= 0 && j < HZ && wall[j*HX + i]){ let dx = x - (i + HX0 + .5), dz = z - (j + HZ0 + .5), d = Math.hypot(dx, dz); if (d < r + .5){ let w = r + .5 - d; px += dx/(d || 1)*w; pz += dz/(d || 1)*w; m = Math.max(m, w) } }
    let d = Math.hypot(px, pz); if (d > .001) bump(px/d, pz/d, m, 'house')
  }
  roll(dt)
  if (Math.abs(car.x) > 618) bump(-Math.sign(car.x), 0, Math.abs(car.x) - 618, 'edge'); if (car.z < -22) bump(0, 1, -22 - car.z, 'edge'); if (car.z > 121) bump(0, -1, car.z - 121, 'edge')

  // up and down: curbs and driveway aprons throw it, the faster the higher
  let gy = ground(car.x, car.z), rd = paved(car.x + c*6, car.z + s*6) == 1
  if (on && rd != car.wasRoad && v > 26){ let across = Math.abs(car.vz)/v; car.vy = Math.min(12, v*(.07 + .16*across)); car.up = .02; if (car.vy > 9) hiss(.1, 500, .5) } car.wasRoad = rd
  if (car.up > 0){ car.vy -= GRAV*dt; car.up += car.vy*dt; air += dt; if (car.up <= 0){ car.up = 0; if (air > .62 && go) trick('AIR ' + air.toFixed(1) + 's', 150*air, 1); if (air > .3) shake = .35, hiss(.12, 220, .9); air = 0; car.vy = 0 } }
  car.y = gy + car.up; car.spin = (car.spin + f*dt/1.32) % 6.28318; car.roll += (clamp(-v*car.w*.0011, -.13, .13) - car.roll)*Math.min(1, dt*7)
  let gp = Math.atan2(ground(car.x + c*6, car.z + s*6) - ground(car.x - c*6, car.z - s*6), 12), pw = car.up > 0 ? clamp(car.vy*.018, -.22, .22) : gp + (gas && f < 50 ? .025 : 0) - (back && f > 8 ? .035 : 0); car.pitch += (pw - car.pitch)*Math.min(1, dt*9)
  car.slip = slip; car.v = v; car.sliding = sliding
  if (!go) return

  // tricks
  if (sliding && drift || sliding && slip > .35){ driftT += dt; slidT = .25; driftPts += v*slip*dt*9 } else if ((slidT -= dt) <= 0 && driftT){ if (driftT > .45 && driftPts > 40){ trick('DRIFT', driftPts); car.boost = Math.min(1.3, driftT*.8); beep(180, 520, .22, .3, 'sawtooth') } driftT = driftPts = 0 }
  for (let b of nearby){
    let dx = car.x - b.x, dz = car.z - b.z, D = dx*dx + dz*dz; if (D > 400 && !b.near) continue
    let gap = 99; for (let o of [5.6, 0, -5.6]) gap = Math.min(gap, Math.hypot(dx + c*o, dz + s*o) - 3.3 - b.r); let q = b.of || b
    if (gap < 2.6 && v > 42) b.near = Math.min(b.near || 9, gap); else if (b.near && gap > 6){ if (t - (q.hit ?? -9) > 1 && t - (q.paid ?? -9) > 1.2){ q.paid = t; trick(b.near < .9 ? 'INCHES' : 'NEAR MISS', b.near < .9 ? 140 : 70); beep(900, 500, .1, .22, 'sine') } b.near = 0 }
  }
  if (combo && (comboT -= dt) <= 0) combo = 0
  // stopped, or getting nowhere, with a foot down: set free at once
  let trying = gas || back; stuck = v < 4 && trying ? stuck + dt : 0; car.spotT = trying ? car.spotT + dt : 0
  if (Math.hypot(car.x - car.spotX, car.z - car.spotZ) > 7 || !trying) car.spotX = car.x, car.spotZ = car.z, car.spotT = 0
  if (stuck > .45 || car.spotT > 1.4) free()
  hang(x0)
  let w = Math.ceil(clock); clock -= dt; if (clock < 10 && Math.ceil(clock) < w && clock > 0) beep(880, 860, .07, .35, 'square')
  if (clock <= 0) clock = 0, finish('Out of time')
}

// ---- hanging: every hook you drive past, close enough, takes the string
const REACH = 74 // from anywhere on the road, to any house
function hang(x0){
  let h = target, d = (h.s ? -1 : 1)*(car.z - h.z); if (d > REACH || d < -4 || car.v < 4) return
  let a = Math.min(x0, car.x) - 9, b = Math.max(x0, car.x) + 9, got = 0, from = bed(-5, 5)
  for (let r of h.runs) r.forEach((k, i) => { if (!k.on && k.x > a && k.x < b){ k.on = t; h.n++; got++; last = k; for (let o of [r[i - 1], r[i + 1]]) if (o?.on) span(h, o, k, from) } })
  if (got){
    let near = clamp((42 - d)/30, 0, 1); passV += (near*.6 + clamp(car.v/90, 0, 1)*.6)*got; passN += got; score += Math.round(got*10*(1 + near*2)*(car.v/40)*mult()); beep(500 + 700*h.n/h.hooks.length, 480 + 700*h.n/h.hooks.length, .05, .3, 'triangle'); comboT = Math.max(comboT, 3)
    if (h.n > h.hooks.length*.6){
      for (let r of h.runs) r.forEach((k, i) => { if (!k.on){ k.on = t; for (let o of [r[i - 1], r[i + 1]]) if (o?.on) span(h, o, k, from) } })
      let q = passV/passN, i = q > .95 ? 3 : q > .72 ? 2 : q > .45 ? 1 : 0; passV = passN = 0; h.done = 1; h.lit = t; count++; look.house(h.i, {lights: true, windows: true, side: h.s ? 'w' : 'e'}); beep(70, 38, .3, 1, 'sine')
      let far = next(); if (state != 'go') return; let plus = Math.max(2, Math.round(1 + far/68*Math.max(.15, 1.3 - count*.045) + i*1.8*Math.max(.3, 1 - count*.025))); clock = Math.min(99, clock + plus)
      trick(['HUNG', 'NICE', 'CLEAN PASS', 'PERFECT'][i] + '  +' + plus + 's', [100, 250, 500, 1000][i], 1); [523, 659, 784, 1047].slice(0, i + 2).forEach((n, j) => beep(n, n, .13, .35, 'square', j*.07))
    }
  }
}
const COL = [['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff5fc0'], ['#ffd08a'], ['#ff3426', '#fff0e0'], ['#7ab8ff', '#dfeaff']]
const wireG = new THREE.BufferGeometry, wireP = new THREE.BufferAttribute(new Float32Array(60000*3), 3); let nWire = 0
wireG.setAttribute('position', wireP); const wires = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({color: '#1d3a28'})); wires.frustumCulled = false; look.scene.add(wires)
function span(h, a, b, from){
  let L = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z); if (L > 6) return
  let n = Math.max(2, Math.round(L/.9)), p = null, c = COL[(h.i*3 + h.s) % 4]
  for (let i = 0; i <= n; i++){ let u = i/n, q = [a.x + (b.x - a.x)*u, a.y + (b.y - a.y)*u - .5*u*(1 - u), a.z + (b.z - a.z)*u + (h.s ? -.1 : .1)]; if (p && nWire < 59990) wireP.array.set([...p, ...q], nWire*3), nWire += 2; p = q; if (i) h.bulbs.push([...q, c[h.bulbs.length % c.length], .16, t + Math.random()*.12, from]) }
  wireP.needsUpdate = true
}

// ---- the string that trails from the spool in the bed
const NR = 26, rp = new Float32Array(NR*3), rq = new Float32Array(NR*3), spool = new THREE.Group, tail = V(0, 0, 0); let ropeL = 30
{ let wood = new THREE.MeshBasicMaterial({color: '#9a7a50'}), coil = new THREE.MeshBasicMaterial({color: '#24452f'}), cyl = (r, w, m, z) => { let q = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20), m); q.rotation.x = Math.PI/2; q.position.z = z; spool.add(q) }; cyl(1.7, .2, wood, 1.6); cyl(1.7, .2, wood, -1.6); cyl(1.25, 3.2, coil, 0); look.scene.add(spool) }
const bed = (o, y, q = 0) => { let c = Math.cos(car.h), s = Math.sin(car.h); return [car.x + c*o - s*q, car.y + y + Math.sin(car.pitch)*o, car.z + s*o + c*q] }
function layRope(){ let a = bed(-5, 5); for (let i = 0; i < NR; i++) rp.set([a[0] + i*1.2, Math.max(a[1] - i, car.y + .1), a[2]], i*3); rq.set(rp) }
const trailG = new THREE.BufferGeometry, trailP = new THREE.BufferAttribute(new Float32Array(NR*3), 3); trailG.setAttribute('position', trailP); const trail = new THREE.Line(trailG, wires.material); trail.frustumCulled = false; look.scene.add(trail)
function stepRope(dt){
  let a = bed(-5, 5), end = last && t - last.on < .3 ? last : null, D = end ? Math.hypot(a[0] - end.x, a[1] - end.y, a[2] - end.z) : 0; ropeL += (Math.max(30, D*1.06) - ropeL)*Math.min(1, dt*(D > ropeL ? 60 : 3)); let seg = ropeL/(NR - 1)
  for (let i = 1; i < NR; i++){ let k = i*3, gy = ground(rp[k], rp[k + 2]) + .1, low = rp[k + 1] < gy + .15, keep = low ? .95 : .992; for (let j = 0; j < 3; j++){ let v = (rp[k + j] - rq[k + j])*keep; rq[k + j] = rp[k + j]; rp[k + j] += v - (j == 1 ? 32*dt*dt : 0) } if (rp[k + 1] < gy) rp[k + 1] = gy }
  for (let it = 0; it < 10; it++){
    rp.set(a, 0); if (end) rp.set([end.x, end.y, end.z], NR*3 - 3)
    for (let i = 0; i < NR - 1; i++){ let p = i*3, q = p + 3, x = rp[q] - rp[p], y = rp[q + 1] - rp[p + 1], z = rp[q + 2] - rp[p + 2], d = Math.hypot(x, y, z) || 1e-6; if (d < seg) continue; let f = (d - seg)/d, wa = i ? .5 : 0; rp[p] += x*f*wa; rp[p + 1] += y*f*wa; rp[p + 2] += z*f*wa; rp[q] -= x*f*(1 - wa); rp[q + 1] -= y*f*(1 - wa); rp[q + 2] -= z*f*(1 - wa) }
  }
}

// ---- controls
const coarse = matchMedia('(pointer: coarse)').matches, KEY = {ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 's', ShiftLeft: 's', ShiftRight: 's'}
let over = 0
function begin(){ wakeSound(); if (state == 'go' || !look.ready || state == 'over' && performance.now() - over < 700) return; reset(); state = 'go'; say(''); beep(400, 900, .2, .4, 'square') }
addEventListener('keydown', e => { let k = KEY[e.code]; if (e.code == 'Enter' && !e.repeat) begin(); if (!k || e.metaKey || e.ctrlKey) return; e.preventDefault(); keys[k] = 1; touch.on = 0; if (!e.repeat && (k == 's' || state == 'wait')) begin() })
addEventListener('keyup', e => { if (KEY[e.code]) keys[KEY[e.code]] = 0 }); addEventListener('blur', () => { for (let k in keys) keys[k] = 0 })
const fingers = new Map
function hands(){ touch.steer = touch.drift = touch.back = 0; for (let [x0, x, y] of fingers.values()) if (x0 < innerWidth*.5) touch.steer = clamp((x - Math.min(10 + padW()/2, x0 + 200))/(padW()*.36), -1, 1); else if (x > innerWidth - 107) touch.drift = 1; else touch.back = 1
  $('#pad i').style.transform = `translateX(${touch.steer*(padW()/2 - 22)}px)`; $('#bDrift').classList.toggle('on', !!touch.drift); $('#bBack').classList.toggle('on', !!touch.back) }
const padW = () => Math.min(220, innerWidth/2 - 20)
canvas.addEventListener('pointerdown', e => { e.preventDefault(); begin(); if (e.pointerType == 'mouse') return; touch.on = 1; canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, [e.clientX, e.clientX, e.clientY]); hands() })
canvas.addEventListener('pointermove', e => { let f = fingers.get(e.pointerId); if (f) f[1] = e.clientX, f[2] = e.clientY, hands() })
for (let n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { fingers.delete(e.pointerId); hands() })
addEventListener('contextmenu', e => e.preventDefault())
const icon = v => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>${v ? '<path d="M16.5 9.5l5 5M21.5 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'}</svg>`

$('#snd').innerHTML = icon(muted); $('#snd').onclick = e => { muted = !muted; try { localStorage['christmas-taxi-mute'] = muted ? 1 : '' } catch (e){} $('#snd').innerHTML = icon(muted); e.currentTarget.blur() }

// ---- the numbers on top
const text = {}, set = (id, v) => { if (text[id] !== v) $('#' + id).textContent = text[id] = v }
function say(s){ $('#say').innerHTML = s; $('#say').style.visibility = s ? 'visible' : 'hidden' }
function pop(s, p){ let b = document.createElement('b'); b.textContent = p ? s + '  ' + p.toLocaleString() : s; let box = $('#pops'); while (box.children.length > 1) box.firstChild.remove(); [...box.children].forEach(d => d.style.top = '36px'); box.append(b); b.animate([{transform: 'scale(1.7)', opacity: 0}, {transform: 'scale(1)', opacity: 1, offset: .12}, {transform: 'scale(1)', opacity: 1, offset: .8}, {transform: 'scale(1)', opacity: 0}], 1300).onfinish = () => b.remove() }
let arrowA = 0
function hud(dt){
  set('time', Math.ceil(clock)); $('#time').classList.toggle('low', clock < 10 && state == 'go'); set('sc', score.toLocaleString()); set('hs', count); set('bs', Math.max(best, score).toLocaleString()); set('mu', 'x' + mult()); $('#mb').style.transform = `scaleX(${combo ? clamp(comboT/5, 0, 1) : 0})`
  let dx = target.x - car.x, dz = target.z - car.z, [ax, az] = aim(), a = Math.atan2(az - car.z, ax - car.x) - camH; a = Math.atan2(Math.sin(a), Math.cos(a)); arrowA += Math.atan2(Math.sin(a - arrowA), Math.cos(a - arrowA))*Math.min(1, dt*12)
  $('#arrow svg').style.transform = `rotateX(48deg) rotateZ(${arrowA}rad)`; let sd = Math.cos(camH)*dz - Math.sin(camH)*dx; set('dist', (sd < 0 ? '\u25c0 ' : '') + Math.round(Math.hypot(dx, dz)) + ' ft' + (sd >= 0 ? ' \u25b6' : ''))
  let p = tail.set(target.x, target.top + 5, target.z).project(cam), m = $('#mark'); if (p.z < 1 && Math.abs(p.x) < 1){ m.style.transform = `translate(${(p.x + 1)*innerWidth/2}px,${Math.max(110, (1 - p.y)*innerHeight/2) + Math.sin(performance.now()/130)*5}px)`; m.style.visibility = 'visible' } else m.style.visibility = 'hidden'
}

// ---- every frame
let camH = Math.PI, camD = 28, camX = 0, camY = 0, camZ = 0, fov = 60, acc = 0, was = performance.now(), ms = 0, msN = 0, msMax = 0, held = 0
function view(dt){
  let v = car.v || 0, vh = v > 10 && car.vx*Math.cos(car.h) + car.vz*Math.sin(car.h) > 0 ? Math.atan2(car.vz, car.vx) : car.h, mid = car.h + Math.atan2(Math.sin(vh - car.h), Math.cos(vh - car.h))*.5
  camH += Math.atan2(Math.sin(mid - camH), Math.cos(mid - camH))*(1 - Math.exp(-dt*6.5)); let tall = innerHeight > innerWidth
  fov += ((tall ? 74 : 58) + clamp(v/110, 0, 1.15)*(tall ? 12 : 20) - fov)*Math.min(1, dt*4); let D = (tall ? 33 : 28) - clamp(v/110, 0, 1)*3, c = Math.cos(camH), s = Math.sin(camH); shake = Math.max(0, shake - dt*2.4)
  while (D > 8 && block[Math.floor(car.z - s*D - HZ0)*HX + Math.floor(car.x - c*D - HX0)]) D -= 1
  // a thick trunk between you and the truck, when slow enough to notice: come in past it
  if (v < 30) for (let b of solid) if (b.kind == 'tree' && b.r > .5){ let k = -((b.x - car.x)*c + (b.z - car.z)*s), off = Math.abs((b.z - car.z)*c - (b.x - car.x)*s); if (k > 11 && k < D + 1 && off < b.r + 2.2) D = Math.max(10, k - b.r - 1.5) }
  camD += (D - camD)*Math.min(1, dt*(D < camD ? 14 : 3)); let n = performance.now()/1000, q = shake*shake*1.3
  let x = car.x - c*camD, z = car.z - s*camD, y = Math.max(ground(x, z) + 3, ground(car.x, car.z) + car.up*.6 + (tall ? 12 : 9.6)); camY += (y - camY)*Math.min(1, dt*9)
  cam.fov = fov; cam.aspect = innerWidth/innerHeight; cam.position.set(x + Math.sin(n*61)*q, camY + Math.sin(n*73)*q, z + Math.sin(n*67)*q); cam.lookAt(car.x + c*14, car.y*.6 + ground(car.x, car.z)*.4 + 5, car.z + s*14); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
const FLY = .42 // seconds for the string to cross to the house
function draw(){
  for (let b of parked) if (b.fresh && b.c.M){ b.fresh = 0; let y = ground(b.x, b.z), p = look.toWalk([b.x, y, b.z]), q = look.toWalk([b.x + Math.cos(b.h), y, b.z + Math.sin(b.h)]), a = Math.atan2(q[1] - p[1], q[0] - p[0]), c = b.c; c.x = p[0]; c.y = p[1]; c.at = [...p, c.at[3]]; c.turn = [Math.cos(a), Math.sin(a), c.turn[2], c.turn[3]]; c.lo = p.map(v => v - 11); c.hi = p.map(v => v + 11) }
  let V = look.V, p = look.toWalk([car.x, car.y, car.z]), q = look.toWalk([car.x + Math.cos(car.h), car.y, car.z + Math.sin(car.h)]), a = Math.atan2(q[1] - p[1], q[0] - p[0]); p[2] -= .0
  if (truck.M){ truck.x = p[0]; truck.y = p[1]; truck.at = [...p, 1000]; truck.turn = [Math.cos(a), Math.sin(a), Math.cos(car.pitch), Math.sin(car.pitch)]; truck.lo = p.map(v => v - 11); truck.hi = p.map(v => v + 11) }
  let gl = V.gl; for (let m of moving){ gl.useProgram(m); gl.uniform4f(m.lean ||= gl.getUniformLocation(m, 'uMove'), car.roll, -car.steer*.5, car.spin, 0) }
  spool.position.set(...bed(-6, 4.2)); spool.rotation.set(car.roll, -car.h, car.pitch, 'YXZ'); trailP.array.set(rp); trailP.needsUpdate = true; wireG.setDrawRange(0, nWire)
  let L = [], blink = Math.floor(t*5) % 2, near = HOUSES.filter(h => h.bulbs.length && Math.abs(h.x - cam.position.x) < 330).sort((a, b) => Math.abs(a.x - car.x) - Math.abs(b.x - car.x))
  for (let i = 1; i < NR; i++){ let k = i*3; L.push([rp[k], rp[k + 1], rp[k + 2], COL[0][i % 5], .13]); if (i > 1) L.push([(rp[k] + rp[k - 3])/2, (rp[k + 1] + rp[k - 2])/2, (rp[k + 2] + rp[k - 1])/2, COL[0][(i + 2) % 5], .13]) }
  for (let h of near){ if (L.length > 900) break; let k = h.lit ? 1 + 1.6*Math.exp((h.lit - t)*4) : 1; for (let b of h.bulbs) if (t - b[5] < FLY){ let u = clamp((t - b[5])/FLY, 0, 1), e = 1 - (1 - u)**2, f = b[6]; L.push([f[0] + (b[0] - f[0])*e, f[1] + (b[1] - f[1])*e + 34*u*(1 - u), f[2] + (b[2] - f[2])*e, b[3], .09]) } else L.push(k > 1.05 ? [b[0], b[1], b[2], b[3], b[4]*k] : b) }
  for (let s of [-2.75, 2.75]){ L.push([...bed(-9.7, 3.4, s), '#ff1008', keys.d || touch.back ? .2 : .1]); L.push([...bed(9.7, 2.9, s), '#fff2d8', .24]) }
  // arrowheads running down the road past the house that wants its lights: drive here
  let way = target.x > car.x + 8 ? 1 : target.x < car.x - 8 ? -1 : Math.cos(car.h) < 0 ? -1 : 1, x0 = target.x0 - 24, len = target.x1 - target.x0 + 48
  for (let i = 0; i < 6; i++){ let u = (i/6 + t*.45) % 1, X = way > 0 ? x0 + u*len : x0 + len - u*len; for (let k = -3; k <= 3; k++){ let x = X - way*Math.abs(k)*1.3, z = MID + k*1.25; L.push([x, ground(x, z) + .25, z, '#ffb414', .09]) } }
  for (let x = target.x0 - 3; x <= target.x1 + 3; x += 5){ let Z = target.z + (target.s ? -1.5 : 1.5); L.push([x, ground(x, Z) + 1.3, Z, '#ffc21a', blink ? .22 : .05]) }
  for (let b of parked) if (t - b.alarm < 2.2 && Math.floor((t - b.alarm)*5) % 2 == 0) for (let [f, w] of [[7, 2.4], [7, -2.4], [-7, 2.4], [-7, -2.4]]) L.push([b.x + Math.cos(b.h)*f - Math.sin(b.h)*w, ground(b.x, b.z) + 2.4, b.z + Math.sin(b.h)*f + Math.cos(b.h)*w, '#ff9a1a', .25])
  look.bulbs(L, {moving: true})
  for (let h of near) if (h.lit) look.V.lamps.push({at: look.toWalk([h.x, 11, h.z + (h.s ? -13 : 13)]), rgb: [1, .86, .62], power: 90 + 480*Math.exp((h.lit - t)*4), reach: 48, size: 0, down: false})
  for (let [o, w, r, y] of [[15, 34, 17, 2.4], [30, 90, 28, 3], [52, 130, 38, 4]]) look.V.lamps.push({at: look.toWalk([car.x + Math.cos(car.h)*o, car.y + y, car.z + Math.sin(car.h)*o]), rgb: [1, .95, .84], power: w, reach: r, size: 0, down: false})
}
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - was)/1000), t0 = performance.now(); was = now
  if (!held){ acc += dt; while (acc > STEP){ step(STEP); stepRope(STEP); acc -= STEP } }
  view(dt); draw(); hud(dt); engine(); let q = performance.now(); if (look.frame(cam, true) && state == 'load') state = 'wait', say(`<b>Taxi</b>Drive the yellow arrows to throw lights on the house. Cut across the lawn for more points.\n${coarse ? 'Left thumb steers. Drift and back up on the right\n\nTap to go' : 'Arrow keys, down to back up, space to drift\n\nPress space to go'}`)
  let e = performance.now() - t0; ms += e; msN++; msMax = Math.max(msMax, e); T.sim += q - t0
}
const T = {sim: 0}
reset(); state = 'load'; camY = car.y + 8; view(.01); requestAnimationFrame(frame)
window.__taxi = {aim, parked, reach: () => REACH, get freed(){ return freed }, car, keys, touch, solid, HOUSES, look, step, stepRope, begin, reset, STEP, get target(){ return target }, get state(){ return state }, get score(){ return score }, get count(){ return count }, get clock(){ return clock }, get combo(){ return combo }, hold: v => held = v, set clock(v){ clock = v }, ground, paved, block, get ms(){ let r = {all: +(ms/msN).toFixed(2), mine: +(T.sim/msN).toFixed(2), max: +msMax.toFixed(1), n: msN, chip: +(look.V.cost || 0).toFixed(1), quality: +look.quality.toFixed(2), bulbs: look.V.sparks.n, stats: look.stats}; ms = msN = msMax = T.sim = 0; return r }}
