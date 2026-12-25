// Walk the real block at dusk with a wagon: find what's lost under the leaves, do one small job by hand at each house, light it up.
import * as THREE from './three.module.min.js'
import {loadStreet, runs, houses, Geo, C} from './street.js?5'
import {openLook, MOODS} from './street-look.js?2'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a)*t, ease = t => t*t*(3 - 2*t), RAD = Math.PI/180
const $ = s => document.querySelector(s), canvas = $('#c')
let seed = 5; const rnd = () => (seed = seed*16807 % 2147483647)/2147483647

// ---- the street: all of it comes from street-look.js; this is the only part that knows how
const START = V(252, 0, 21)
$('#todo').textContent = 'Loading'
const {mask} = await loadStreet('e'), look = await openLook(canvas, {side: 'e', mood: 'dusk', at: [START.x, 6, START.z]}), scene = look.scene
const ground = look.height, concrete = (() => { let d = mask.getContext('2d').getImageData(0, 0, 1280, 160).data; return (x, z) => d[(clamp(Math.floor(z + 60), 0, 159)*1280 + clamp(Math.floor(x + 640), 0, 1279))*4 + 1] > 120 })()
// what really hung here on Christmas Eve, sorted by house, so that houses can come on one at a time
const night = await (await fetch(new URL('street-look/scene/night.json', import.meta.url))).json(), west = (await (await fetch('street/w.json?5')).json()).houses
const homes = [...houses.map((h, i) => ({k: 'e' + i, x: h.x, z: 0})), ...west.map((h, i) => ({k: 'w' + i, x: -h.x, z: 99}))], lit = new Set
const homeOf = at => { let [x, , z] = look.toGame([at[0], at[1], at[2] ?? 10]), b = null, m = 1e9; for (let h of homes) if ((h.z > 50) == (z > 50)){ let d = Math.abs(h.x - x); if (d < m) m = d, b = h.k } return b }
const lampH = night.lamps.map(l => l.power > 100 ? '' : homeOf(l.at)), glowH = night.glow.map(l => homeOf(l.at)), roomH = night.behind.list.map(r => homeOf([r[0][0], r[0][1], 10])), roomOff = night.behind.list.map(([r, p]) => [r.map((v, i) => i == 12 || i == 13 || i == 14 || i == 21 ? 0 : v), p])
const bulbH = night.bulbs.flatMap(b => { let by = {}; for (let i = 0; i < b.at.length; i += 3) (by[homeOf([b.at[i]/20, b.at[i + 1]/20])] ||= []).push(b.at[i], b.at[i + 1], b.at[i + 2]); return Object.entries(by).map(([h, at]) => ({...b, at, h})) })
night.trees.forEach(t => { let h = homeOf(t.at), n = 0; Object.defineProperty(t, 'bulbs', {get: () => lit.has(h) ? n : 0, set: v => n = v}) })
const objH = {}
function showNight(){
  // houses whose rooms nobody recorded stay dark until their turn
  for (let o of look.V.objs.values()) if (!objH[o.id] && o.lo) objH[o.id] = homeOf([(o.lo[0] + o.hi[0])/2, (o.lo[1] + o.hi[1])/2])
  let on = h => !h || lit.has(h)
  look.V.setNight({...night, lamps: night.lamps.filter((_, i) => on(lampH[i])), glow: night.glow.filter((_, i) => on(glowH[i])), bulbs: bulbH.filter(b => on(b.h)), behind: {ids: night.behind.ids, list: night.behind.list.map((r, i) => on(roomH[i]) ? r : roomOff[i])}, dark: Object.keys(objH).filter(id => id != 'site_street' && !on(objH[id]))})
}
// the evening goes on as houses come on: from blue hour to the real night
let hour = 0, hourTo = 0, hourWas = -1
function setHour(){
  if (Math.abs(hour - hourWas) < .002) return; hourWas = hour
  let a = {...MOODS.dusk, night: .44, grade: [1.3, 1.02, 1.1, 0]}, b = {night: 1, fog: .0007, fogC: [.030, .030, .029], halo: .5, amb: [1, 1, 1], bloom: .3, torch: 0, grade: [1.22, 1.12, 1.05, .02]}
  for (let k in b) look.air[k] = Array.isArray(b[k]) ? b[k].map((v, i) => mix(a[k][i], v, hour)) : mix(a[k] ?? b[k], b[k], hour)
  look.V.night = look.air.night; look.V.dirty()   // a flashlight, until everything is on
}
showNight(); setHour()
// ---- the end of the street

// ---- things: geometry in plain daylight colours, a little shaded by which way it faces
const solid = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
function make(f, rough = 0){
  let g = new Geo(0); f(g); let b = g.done(), c = b.attributes.color.array, n = b.attributes.normal.array
  for (let i = 0; i < c.length; i += 3){ let s = (.74 + .26*n[i + 1])*(1 - rough + 2*rough*rnd()); c[i] *= s; c[i + 1] *= s; c[i + 2] *= s }
  for (let k of ['aK', 'aW']) b.deleteAttribute(k)
  let m = new THREE.Mesh(b, solid); m.frustumCulled = false; return m
}
const RED = C('#a3231f'), STEEL = C('#8d9196'), WOOD = C('#a5794a'), DARK = C('#1c1d1f'), GREEN = C('#1f3b2a'), ORANGE = C('#c8571b')

const allRopes = []
class Rope {
  constructor(pts, {n = 30, L, r = .02, col = GREEN, side = 6, stiff = 0, lift = () => 0} = {}){
    let len = 0, at = [0]; for (let i = 1; i < pts.length; i++) at.push(len += pts[i].distanceTo(pts[i - 1]))
    this.n = n; this.L = L || len; this.r = r; this.side = side; this.p = new Float32Array(n*3); this.pins = new Map; this.awake = true; this.floor = true; this.stiff = stiff; this.lift = lift
    for (let i = 0; i < n; i++){ let s = len*i/(n - 1), k = 1; while (k < pts.length - 1 && at[k] < s) k++; let q = pts[k - 1].clone().lerp(pts[k], (s - at[k - 1])/((at[k] - at[k - 1]) || 1)); this.p.set([q.x, q.y, q.z], i*3) }
    this.q = this.p.slice(); let g = this.g = new THREE.BufferGeometry(), ix = [], cc = new Float32Array(n*side*3)
    for (let i = 0; i < n; i++) for (let j = 0; j < side; j++){ let s = .7 + .3*Math.cos(j/side*6.283); cc.set([col.r*s, col.g*s, col.b*s], (i*side + j)*3); if (i < n - 1){ let a = i*side + j, b = i*side + (j + 1)%side; ix.push(a, b, b + side, a, b + side, a + side) } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n*side*3), 3)); g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); g.setIndex(ix)
    this.mesh = new THREE.Mesh(g, solid); this.mesh.frustumCulled = false; scene.add(this.mesh); allRopes.push(this); this.draw()
  }
  at(i){ return V(this.p[i*3], this.p[i*3 + 1], this.p[i*3 + 2]) }
  // the point a share u of the way along
  along(u){ let f = clamp(u, 0, 1)*(this.n - 1), i = Math.min(this.n - 2, Math.floor(f)); return this.at(i).lerp(this.at(i + 1), f - i) }
  step(dt, solids){
    if (!this.awake) return
    let {p, q, n} = this, seg = this.L/(n - 1), G = 32*dt*dt
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++){ let a = i*3 + k, v = (p[a] - q[a])*.992; if (v > .5) v = .5; if (v < -.5) v = -.5; q[a] = p[a]; p[a] += v - (k == 1 ? G : 0) }
    for (let it = 0; it < 26; it++){
      for (let [i, v] of this.pins){ p[i*3] = v.x; p[i*3 + 1] = v.y; p[i*3 + 2] = v.z }
      for (let i = 0; i < n - 1; i++) this.link(i, i + 1, seg, 1)
      if (this.stiff) for (let i = 0; i < n - 2; i++) this.link(i, i + 2, seg*2*this.stiff, -1)
      if (solids && it % 3 == 0) for (let i = 0; i < n; i++) for (let s of solids){ let dx = p[i*3] - s.x, dz = p[i*3 + 2] - s.z, d = Math.hypot(dx, dz); if (d < s.r){ d ||= .001; p[i*3] = s.x + dx/d*s.r; p[i*3 + 2] = s.z + dz/d*s.r } }
    }
    for (let [i, v] of this.pins){ p[i*3] = v.x; p[i*3 + 1] = v.y; p[i*3 + 2] = v.z }
    if (this.floor) for (let i = 0; i < n; i++){ let a = i*3; if (this.pins.has(i)) continue; let y = ground(p[a], p[a + 2]) + this.lift(p[a], p[a + 2]) + this.r + .02; if (p[a + 1] < y){ p[a + 1] = y; q[a + 1] = y; q[a] += (p[a] - q[a])*.55; q[a + 2] += (p[a + 2] - q[a + 2])*.55 } }
  }
  link(i, j, seg, sign){
    let p = this.p, a = i*3, b = j*3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x*x + y*y + z*z) || 1e-6; if ((d - seg)*sign < 0) return
    let wa = this.pins.has(i) ? 0 : 1, wb = this.pins.has(j) ? 0 : 1; if (!(wa + wb)) return
    let f = (d - seg)/d/(wa + wb); p[a] += x*f*wa; p[a + 1] += y*f*wa; p[a + 2] += z*f*wa; p[b] -= x*f*wb; p[b + 1] -= y*f*wb; p[b + 2] -= z*f*wb
  }
  draw(){
    let P = this.g.attributes.position.array, {n, side, r, p} = this, t = V(0, 0, 0), e = V(0, 0, 0), f = V(0, 0, 0)
    for (let i = 0; i < n; i++){
      let a = Math.max(0, i - 1)*3, b = Math.min(n - 1, i + 1)*3; t.set(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]).normalize(); e.set(.13, 1, .21).cross(t).normalize(); f.copy(t).cross(e)
      for (let j = 0; j < side; j++){ let q = j/side*6.283, c = Math.cos(q)*r, s = Math.sin(q)*r, k = (i*side + j)*3; P[k] = p[i*3] + f.x*c + e.x*s; P[k + 1] = p[i*3 + 1] + f.y*c + e.y*s; P[k + 2] = p[i*3 + 2] + f.z*c + e.z*s }
    }
    this.g.attributes.position.needsUpdate = true
  }
}

// ---- strings of bulbs: a wire, sockets, glass
const MULTI = ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c'], WARM = ['#ffcf87'], strands = [], MAXB = 900
const sockG = new THREE.CylinderGeometry(.027, .032, .09, 7); sockG.translate(0, .035, 0)
const bulbG = new THREE.LatheGeometry([[0, 0], [.028, -.005], [.042, -.045], [.046, -.075], [.036, -.12], [.018, -.155], [0, -.17]].map(p => new THREE.Vector2(...p)), 9)
const socks = new THREE.InstancedMesh(sockG, new THREE.MeshBasicMaterial({color: '#1d3a28'}), MAXB), glass = new THREE.InstancedMesh(bulbG, new THREE.MeshBasicMaterial({color: '#fff'}), MAXB)
socks.frustumCulled = glass.frustumCulled = false; scene.add(socks, glass)
// o: {rope or pts, gap, cols, size, on, born, skip: a bulb that is missing}
const strand = o => { strands.push(o = {gap: 1, cols: MULTI, size: .075, on: false, born: 0, lean: strands.length, ...o}); if (o.pts){ let g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(o.pts, false, 'catmullrom', .1), o.pts.length*2, .012, 5); o.wire = new THREE.Mesh(g, new THREE.MeshBasicMaterial({color: '#16301f'})); scene.add(o.wire) } bulbsDirty = true; return o }
let bulbsDirty = true, sparksAt = 0
function spotsOf(o){
  if (o.spots && !o.rope?.awake) return o.spots
  let P = o.pts || Array.from({length: o.rope.n}, (_, i) => o.rope.at(i)), out = [], left = o.gap*.5
  for (let i = 1; i < P.length; i++){ let d = P[i].distanceTo(P[i - 1]); for (; left <= d; left += o.gap) out.push(P[i - 1].clone().lerp(P[i], left/d)); left -= d }
  return o.spots = out
}
const mM = new THREE.Matrix4, mE = new THREE.Euler, mC = new THREE.Color
function drawBulbs(t){
  let k = 0, L = [], more = false
  for (let o of strands) spotsOf(o).forEach((p, i) => {
    if (k >= MAXB) return
    let age = t - o.born - i*(o.pace ?? .03), on = o.on && age > 0 && !(o.flick && Math.sin(t*37) + Math.sin(t*61) > o.flick), c = o.cols[i % o.cols.length]; if (o.on && age < 0) more = true
    mM.makeRotationFromEuler(mE.set(Math.sin(i*7.1 + o.lean)*.35, 0, Math.sin(i*3.7 + o.lean)*.35)).scale(V(1, 1, 1).multiplyScalar(o.size/.075)).setPosition(p.x, p.y - .04, p.z); socks.setMatrixAt(k, mM); glass.setMatrixAt(k, mM); mC.set(c); if (!on) mC.multiplyScalar(.45); glass.setColorAt(k++, mC)
    if (on) L.push([p.x, p.y - .11, p.z, c, o.size])
  })
  for (let e of extraBulbs) if (e.on()) L.push(e.at())
  socks.count = glass.count = k; for (let m of [socks, glass]) m.instanceMatrix.needsUpdate = true; if (glass.instanceColor) glass.instanceColor.needsUpdate = true
  look.bulbs(L); return more
}
const extraBulbs = []
const sagged = (P, k = .02) => P.flatMap((b, i) => { if (!i) return [b]; let a = P[i - 1], L = a.distanceTo(b), sag = Math.min(.35, L*L*k + .02), out = []; for (let j = 1; j <= 5; j++){ let u = j/5; out.push(V(mix(a.x, b.x, u), mix(a.y, b.y, u) - 4*sag*u*(1 - u), mix(a.z, b.z, u))) } return out })
const hooksOf = (h, name, k = 0) => runs.filter(r => r.h == h && r.name == name)[k].hooks.map(d => d.p.clone())
const green = (await (await fetch('street/e.json?5')).json()).plants.filter(d => d[0] == 'green')
// a net of lights over the front of the bush nearest x, z
const netOn = (x, z) => { let [, bx, bz, h, r] = green.reduce((a, b) => Math.hypot(b[1] - x, b[2] - z) < Math.hypot(a[1] - x, a[2] - z) ? b : a), g = ground(bx, bz), out = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++){ let u = (j % 2 ? 6 - i : i)/6, a = (u - .5)*2.7, b = -.35 + j*.34 + (i % 2)*.16; out.push(V(bx + Math.sin(a)*Math.cos(b)*r*1.06, g + h*.45 + Math.sin(b)*h*.57, bz + Math.cos(a)*Math.cos(b)*r*1.06)) } return out }

// ---- leaves: everything is hidden under them
const LEAFN = 1500, LC = ['#8a5a2b', '#a06a30', '#7a4a26', '#b3803c', '#6d4526', '#96602c'].map(d => new THREE.Color(d))
const leafG = (() => { let R = [1, .5, .86, .45, .7, .35, .3, .35, .7, .45, .86, .5], P = [0, .02, 0], ix = []; R.forEach((r, i) => { let a = i/12*6.283; P.push(Math.sin(a)*r*.17, Math.abs(Math.sin(a))*r*.035, Math.cos(a)*r*.17); ix.push(0, i + 1, (i + 1) % 12 + 1) }); let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setIndex(ix); return g })()
const leafM = new THREE.InstancedMesh(leafG, new THREE.MeshBasicMaterial({color: '#fff', side: THREE.DoubleSide}), LEAFN); leafM.frustumCulled = false; scene.add(leafM)
const leaves = []; let leafDirty = true
function leaf(x, z, h = 0){ let l = {x, z, y: 0, h, vx: 0, vy: 0, vz: 0, a: rnd()*6.28, b: rnd()*.7 - .35, c: rnd()*.7 - .35, s: .75 + rnd()*.6, fly: 0}; l.y = ground(x, z) + .04 + h; leafM.setColorAt(leaves.length, mC.copy(LC[Math.floor(rnd()*6)]).multiplyScalar(.75 + rnd()*.4)); leaves.push(l); leafM.instanceColor.needsUpdate = true; return l }
function heap(x, z, n, r){ return Array.from({length: n}, () => { let a = rnd()*6.28, q = Math.pow(rnd(), .7)*r; return leaf(x + Math.sin(a)*q, z + Math.cos(a)*q, (1 - q/r)*.28*rnd()) }) }
function kick(l, vx, vy, vz){ l.fly = 1; l.vx = vx; l.vy = vy; l.vz = vz; leafDirty = true }
function stepLeaves(dt){
  for (let l of leaves) if (l.fly){
    l.vy -= 13*dt; let d = Math.exp(-dt*2.2); l.vx = l.vx*d + Math.sin(l.a*3 + l.y*5)*dt*2; l.vz *= d; l.vy = Math.max(l.vy*d, -3); l.x += l.vx*dt; l.y += l.vy*dt; l.z += l.vz*dt; l.a += dt*4; l.b += Math.sin(l.a)*dt*5
    let g = ground(l.x, l.z) + .04 + l.h; if (l.y < g && l.vy < 0) l.y = g, l.fly = 0, l.b *= .3; leafDirty = true
  }
}
function drawLeaves(){ if (!leafDirty) return; leafDirty = false; leaves.forEach((l, i) => { mM.makeRotationFromEuler(mE.set(l.b, l.a, l.c)).scale(V(l.s, l.s, l.s)).setPosition(l.x, l.y, l.z); leafM.setMatrixAt(i, mM) }); leafM.count = leaves.length; leafM.instanceMatrix.needsUpdate = true }

// ---- sound: steps, clicks and thuds only
let ac, out, muted = false, hiss
try { muted = !!localStorage['christmas-cozy-mute'] } catch (e){}
function wakeSound(){ if (!ac){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A; out = ac.createGain(); out.gain.value = .4; out.connect(ac.destination); hiss = ac.createBuffer(1, ac.sampleRate*.3, ac.sampleRate); let d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1 } if (ac.state != 'running') ac.resume() }
function thud(f0, f1, dur, vol, type = 'sine', at = 0){ if (!ac || muted) return; let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .002); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02) }
function grit(f, dur, vol, at = 0, q = 1.2){ if (!ac || muted) return; let s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + at; s.buffer = hiss; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random()*.15, dur + .02) }
const snd = {
  step(hard){ if (hard) thud(120, 62, .07, .2), grit(420, .05, .14); else for (let i = 0; i < 4; i++) grit(900 + Math.random()*1300, .03 + Math.random()*.03, .12, i*.022 + Math.random()*.012, 2) },
  click(v = .3){ grit(2300, .012, v, 0, 3); thud(420, 180, .03, v*.7, 'triangle') }, plug(){ thud(170, 55, .13, .7); grit(1500, .02, .5, 0, 2); grit(1100, .02, .35, .05, 2) }, relay(){ thud(260, 120, .035, .22, 'triangle') }, rustle(v = .1){ grit(1100 + Math.random()*900, .05, v, 0, 1.6) }
}

// ---- the wagon, and what rides in it
const wagon = {x: START.x - 5, z: START.z + 1.2, a: Math.PI/2, y: 0, roll: 0, seam: 0}, wagonM = new THREE.Group
{
  let body = make(g => {
    g.box(-.72, .72, -1.45, .72, .78, 1.45, RED); for (let s of [-1, 1]){ g.box(s*.72 - .03, .72, -1.45, s*.72 + .03, 1.12, 1.45, RED); g.box(-.75, .72, s*1.45 - .03, .75, 1.12, s*1.45 + .03, RED); g.tube(V(-.7, .42, s*.95), V(.7, .42, s*.95), .04, .04, DARK, 0, 6); g.box(-.4, .42, s*.95 - .06, .4, .72, s*.95 + .06, DARK) }
    g.box(-.62, .8, -.2, .5, 1.42, 1.2, C('#9a7f55')); g.box(-.56, 1.43, -.14, .44, 1.44, 1.14, C('#2a2620'))
  })
  let coil = make(g => { for (let k = 0; k < 5; k++) for (let i = 0; i < 26; i++){ let p = i => { let a = i/26*6.283 + k, r = .32 + .07*Math.sin(a*3 + k); return V(-.06 + Math.sin(a)*r, 1.47 + k*.035 + .05*Math.sin(a*2 + k*2), .5 + Math.cos(a)*r*1.3) }; g.tube(p(i), p(i + 1), .018, .018, GREEN, 0, 4); if (i % 5 == k) g.ball(p(i).add(V(0, .03, 0)), V(.045, .045, .06), C(MULTI[(i + k) % 5]).multiplyScalar(.6), 0, 6) } })
  wagonM.add(body, coil); wagon.wheels = [-1, 1].flatMap(sx => [-1, 1].map(sz => { let w = make(g => { let n = 18; for (let i = 0; i < n; i++){ let p = i => V(0, Math.sin(i/n*6.283)*.36, Math.cos(i/n*6.283)*.36); g.tube(p(i), p(i + 1), .06, .06, DARK, 0, 6) } for (let i = 0; i < 5; i++) g.tube(V(0, 0, 0), V(0, Math.sin(i/5*6.283)*.33, Math.cos(i/5*6.283)*.33), .035, .03, C('#d8d3c6'), 0, 4) }); w.position.set(sx*.82, .42, sz*.95); wagonM.add(w); return w }))
  scene.add(wagonM)
}
const poleM = make(g => { g.tube(V(0, 0, 0), V(0, 1, 0), .045, .036, WOOD, 0, 8) }), tipM = make(g => { g.tube(V(0, -.25, 0), V(0, .12, 0), .02, .02, STEEL, 0, 6); g.tube(V(0, .12, 0), V(.14, .2, 0), .02, .018, STEEL, 0, 6); g.tube(V(0, .12, 0), V(-.14, .2, 0), .02, .018, STEEL, 0, 6); g.ball(V(0, -.22, 0), V(.06, .1, .06), DARK, 0, 8) })
const rakeM = make(g => { g.tube(V(0, .1, 0), V(0, 4.4, 3.3), .05, .045, WOOD, 0, 8); for (let i = -7; i <= 7; i++){ let x = i/7*.95; g.tube(V(0, .32, .16), V(x, .12, -.12), .02, .016, C('#c49a3c'), 0, 4); g.tube(V(x, .12, -.12), V(x*1.03, -.04, -.05), .016, .012, C('#c49a3c'), 0, 4) } g.tube(V(-.55, .2, .02), V(.55, .2, .02), .02, .02, STEEL, 0, 5) })
const bulbHand = new THREE.Group; { let b = new THREE.Mesh(bulbG, new THREE.MeshBasicMaterial({color: '#a8301c'})), s = make(g => { for (let i = 0; i < 26; i++){ let p = i => V(Math.sin(i*.8)*.024, .004 + i*.0024, Math.cos(i*.8)*.024); g.tube(p(i), p(i + 1), .005, .005, C('#b98f4a'), 0, 4) } g.tube(V(0, 0, 0), V(0, .066, 0), .021, .021, C('#caa257'), 0, 9) }); bulbHand.add(b, s); bulbHand.glass = b }
const plugGeo = (male, col) => make(g => { g.box(-.075, -.05, -.17, .075, .05, .1, col); g.tube(V(0, 0, .08), V(0, 0, .22), .045, .025, col, 0, 7); if (male) for (let s of [-1, 1]) g.box(s*.035 - .006, -.02, -.29, s*.035 + .006, .02, -.17, C('#c9b37a')); else g.box(-.05, -.03, -.172, .05, .03, -.169, C('#0a0a0a')) })
const wreathM = (() => { // sprigs of fir all round a ring, a bow at the bottom
  let g = new THREE.Group; g.add(make(q => {
    for (let i = 0; i < 1500; i++){ let a = rnd()*6.28, b = rnd()*6.28, rr = .17 + rnd()*.09, d = V(Math.sin(a)*Math.cos(b), Math.cos(a)*Math.cos(b), Math.sin(b)*.8), o = V(Math.sin(a)*.78, -1.15 + Math.cos(a)*.78, .24).addScaledVector(d, rr*.55), e = d.clone().add(V(Math.cos(a), -Math.sin(a), 0).multiplyScalar(.9 + rnd()*.5)).normalize(), w = V(rnd() - .5, rnd() - .5, rnd() - .5).cross(e).normalize().multiplyScalar(.012), c = C(['#2c4a2c', '#35562f', '#233d29', '#41603a'][i % 4]), t = o.clone().addScaledVector(e, .13 + rnd()*.09); q.tri(o.clone().add(w), o.clone().sub(w), t, c, 0) }
    for (let s of [-1, 1]){ q.ball(V(s*.17, -1.9, .5), V(.17, .1, .06), RED, 0, 10); q.quad(V(s*.02, -1.92, .5), V(s*.11, -1.92, .5), V(s*.24, -2.4, .5), V(s*.12, -2.36, .52), RED) } q.ball(V(0, -1.91, .53), V(.06, .07, .05), C('#b3322c'), 0, 8); q.tube(V(0, -.2, .15), V(0, 0, .05), .012, .012, DARK, 0, 4)
  }, .3)); return g })()
const cordCoil = make(g => { for (let k = 0; k < 4; k++) for (let i = 0; i < 24; i++){ let p = i => { let a = i/24*6.283; return V(Math.sin(a)*(.5 + k*.05), .06 + k*.03, Math.cos(a)*(.42 + k*.05)) }; g.tube(p(i), p(i + 1), .03, .03, ORANGE, 0, 5) } g.box(.42, .05, .3, .6, .15, .62, ORANGE) })
for (let m of [poleM, tipM, rakeM, bulbHand, wreathM, cordCoil]) scene.add(m), m.visible = false

// ---- what is lost, and where. Loose ones are extras for the wagon
const things = [
  {k: 'bulb', x: 230.5, z: 26.5, m: bulbHand, name: 'the missing bulb', big: 2, n: 60, r: .8}, {k: 'cord', x: 188, z: 26, m: cordCoil, name: 'the extension cord', big: 1, n: 80, r: 1.1, dy: .08}, {k: 'wreath', x: 385, z: 26.5, m: wreathM, name: 'the wreath', big: 1, n: 70, r: 1.3}
]
const BALLS = [[244, 28.5, '#b3202b'], [214, 24.8, '#c99a2e'], [178.5, 19], [165, 26, '#2d5fa8'], [276, 26, '#1e7a4c'], [301, 24.9, '#b3202b'], [340, 26.8, '#c99a2e'], [366, 24.6, '#2d5fa8']]
BALLS.forEach(([x, z, c = '#b8bcc4'], i) => { let m = make(g => { g.ball(V(0, .13, 0), V(.13, .13, .13), C(c), 0, 14); g.tube(V(0, .25, 0), V(0, .3, 0), .03, .03, C('#c9b37a'), 0, 6) }); scene.add(m); things.push({k: 'ball' + i, x, z, m, ball: 1, name: 'an ornament', big: 1, n: 14, r: .45, c}) })
for (let d of things){ d.m.visible = true; d.y = ground(d.x, d.z); d.m.position.set(d.x, d.y + .02 + (d.dy || 0), d.z); if (d.k == 'wreath') d.m.position.y += .25, d.m.rotation.set(-1.35, .4, 0), d.m.position.z += -.9; if (d.k == 'bulb') d.m.rotation.set(1.3, .5, 0), d.m.position.y += .2; d.leaves = heap(d.x, d.z, d.n, d.r) }
const have = new Set, flying = []
function take(d){
  have.add(d.k); d.gone = true; for (let l of d.leaves){ let a = Math.atan2(l.x - d.x, l.z - d.z); kick(l, Math.sin(a)*(1.5 + rnd()*2.5), 3 + rnd()*3, Math.cos(a)*(1.5 + rnd()*2.5)); l.h = 0 }
  for (let i = 0; i < 6; i++) grit(900 + Math.random()*1200, .05, .16, i*.03, 1.6); thud(180, 90, .08, .25, 'sine', .1)
  flying.push({d, t: 0, from: d.m.position.clone(), r: d.m.rotation.clone(), slot: have.size})
  if (d.ball) say('An ornament. That goes in the wagon', 2.5); else say('Found ' + d.name, 3)
}

// ---- you
const me = {x: START.x, z: START.z, yaw: -.55, pitch: .06, vx: 0, vz: 0, walked: 0, side: 1, bob: 0}, keys = {}, pad = [0, 0], EYE = 5.4, cam = new THREE.PerspectiveCamera(62, 1, .12, 6000); cam.rotation.order = 'YXZ'
const trees = () => (look.V.trees || []).filter(t => t.p.d).map(t => { let g = look.toGame(t.o); return {x: g[0], z: g[2], r: t.p.d/2 + 1.1} }); let trunks = null
let W = 1, H = 1, P = {x: -1, y: -1, down: false, dx: 0, dy: 0, touch: false}, uT = 0

// a hand: whatever is held lags behind the pointer by its weight
class Hand { constructor(p){ this.p = p.clone(); this.v = V(0, 0, 0) } to(t, k, c, dt){ this.v.addScaledVector(t.clone().sub(this.p), k*dt).multiplyScalar(Math.exp(-c*dt)); this.p.addScaledVector(this.v, dt); return this.p } }
const ray = new THREE.Raycaster, ndc = new THREE.Vector2, plane = new THREE.Plane
function hit(n, at){ ndc.set(P.x/W*2 - 1, 1 - (P.y - (P.touch ? 54 : 0))/H*2); ray.setFromCamera(ndc, cam); plane.setFromNormalAndCoplanarPoint(n, at); return ray.ray.intersectPlane(plane, V(0, 0, 0)) }
const UP = V(0, 1, 0), OUT = V(0, 0, 1), gy = (x, z, h = 0) => V(x, ground(x, z) + h, z)

// ---- pushing a plug home: line it up, then lean on it until it goes in
class Plug {
  constructor(a, b, col, tailA, tailB){
    // a: where the loose half lies, b: where the other half lies, facing it
    this.b = b; this.dir = b.clone().sub(a).setY(0).normalize(); this.home = b.clone().addScaledVector(this.dir, -.34); this.h = new Hand(a); this.in = 0; this.male = plugGeo(true, col); this.fem = plugGeo(false, col); scene.add(this.male, this.fem)
    this.ang = Math.atan2(-this.dir.x, -this.dir.z); this.fem.position.copy(b); this.fem.rotation.y = this.ang + Math.PI; this.male.rotation.y = this.ang + .5; this.male.position.copy(a)
    this.rope = new Rope([a, ...tailA], {n: 34, L: tailA.reduce((s, p, i) => s + p.distanceTo(i ? tailA[i - 1] : a), 0)*1.12, col, r: .028}); this.rope.pins.set(this.rope.n - 1, tailA.at(-1).clone()); this.rope2 = new Rope([b.clone().addScaledVector(this.dir, .2), ...tailB], {n: 26, col, r: .028}); this.rope2.awake = false; this.pin()
  }
  pin(){ this.rope.pins.set(0, this.male.position.clone().addScaledVector(V(Math.sin(this.male.rotation.y), 0, Math.cos(this.male.rotation.y)), .2)) }
  step(dt, held){
    let want = hit(UP, V(this.b.x, this.b.y + .1, this.b.z)), to = held && want ? want : null, d = this.h.p.distanceTo(this.home), near = d < .3
    if (this.in > 0 || near && to){
      let push = to ? clamp(to.clone().sub(this.home).dot(this.dir), -1, 1) : 0
      if (push > .04) this.in = Math.min(1, this.in + dt*(.5 + push*2)*(this.in > .55 ? .55 : 1.3)); else if (push < -.3) this.in = Math.max(0, this.in - dt*3)
      let q = this.home.clone().addScaledVector(this.dir, this.in*.11); q.x += this.in > 0 && push > 0 ? Math.sin(uT*40)*.003 : 0; this.h.to(q, 260, 24, dt); this.male.rotation.y += (this.ang - this.male.rotation.y)*Math.min(1, dt*14); if (this.in >= 1) snd.plug()
    } else { if (to) this.h.to(V(to.x, Math.max(to.y, ground(to.x, to.z) + .22), to.z), 130, 13, dt); else this.h.to(V(this.h.p.x, ground(this.h.p.x, this.h.p.z) + .08, this.h.p.z), 90, 14, dt); this.male.rotation.y += (this.ang + clamp(this.h.v.x*.08, -.5, .5) - this.male.rotation.y)*Math.min(1, dt*6) }
    this.male.position.copy(this.h.p); this.pin(); return this.in >= 1
  }
}

// ---- the jobs. pose: where you stand and what you look at, wide: feet that must fit across. All held things move in step(), true when done
const done = new Set, job = {}
const strings = {}
// 19: one bulb short
{
  let H19 = hooksOf(19, 'gutter'), x = 247.8, top = V(x, 13.45, .15), line = H19.map(p => p.clone()); strings.e19 = strand({pts: sagged(line), gap: 1})
  let tail = new Rope([top, V(x, 6.7, .55)], {n: 16, r: .013, L: 6.9}); tail.floor = false; tail.pins.set(0, top); tail.awake = false; let own = strand({rope: tail, gap: 1.05}), sock = make(g => { g.tube(V(0, 0, 0), V(0, .13, 0), .036, .03, C('#1d3a28'), 0, 9); g.tube(V(0, .002, 0), V(0, .004, 0), .027, .001, C('#050505'), 0, 9) }); scene.add(sock); let hang = () => { sock.position.copy(tail.at(15)).y -= .13 }; hang()
  own.gap = 1.02
  let s = {h: 19, need: 'bulb', name: 'Fix the dead string', torch: .06, spot: V(247, 0, 19), pose: () => { let q = tail.at(15); return {p: V(q.x + .1, q.y + .02, q.z + 1.75), l: V(q.x, q.y - .24, q.z), wide: .8, fov: 44} },
    start(){ tail.awake = true; s.a = 0; s.t = 0; scene.add(bulbHand); bulbHand.rotation.set(0, 0, 0); s.hand = new Hand(tail.at(15).add(V(.25, -.62, .1))); s.stage = 0 },
    say: () => s.stage ? 'Turn it in: keep dragging to the right' : 'Put the bulb up into the socket',
    ring: () => s.stage ? null : tail.at(15).add(V(0, -.13, 0)),
    step(dt){
      tail.step(dt); hang(); let mouth = sock.position.clone()
      if (!s.stage){
        let w = hit(OUT, mouth); if (w) s.hand.to(w.add(V(0, .03, 0)), 170, 15, dt); let d = s.hand.p.clone().add(V(0, .066, 0)).sub(mouth), q = tail.q; if (d.length() < .12) q[45] -= d.x*.03, q[47] -= d.z*.03
        if (Math.hypot(d.x, d.z) < .05 && Math.abs(d.y) < .055) s.stage = 1, snd.click(.18), tail.pins.set(15, tail.at(15))
        bulbHand.position.copy(s.hand.p); bulbHand.rotation.z = clamp(-s.hand.v.x*.12, -.6, .6)
      } else {
        // fingers only turn it one way; it gets tighter as it goes
        let go = P.down ? Math.max(0, P.dx)/(P.touch ? 50 : 70)*(1 - .5*s.t) : 0; s.a += go; s.t = Math.min(1, s.a/14); if (Math.floor(s.a/1.3) != Math.floor((s.a - go)/1.3)) snd.click(.06 + s.t*.1)
        let m = tail.pins.get(15); m.x = 247.8 + Math.sin(s.a*2)*.004; bulbHand.position.copy(mouth).y -= .066 - s.t*.062; bulbHand.rotation.set(0, s.a, Math.sin(s.a)*.05*(1 - s.t))
        if (s.t > .6 && s.t < 1){ for (let o of [strings.e19, own]) o.on = true, o.born = -99, o.flick = 1.75 - s.t*1.3; bulbsDirty = true }
        return s.t >= 1
      }
    },
    end(){ tail.awake = false; for (let o of [strings.e19, own]) o.on = true, o.flick = 0, o.born = uT; own.born = uT - .4; bulbHand.glass.material.color.set('#ff5a36'); s.lit = true }}
  extraBulbs.push({on: () => s.lit || s.stage == 1 && s.t > .6 && Math.sin(uT*37) + Math.sin(uT*61) < 1.75 - s.t*1.3, at: () => [bulbHand.position.x, bulbHand.position.y - .08, bulbHand.position.z, '#ff3b20', active == s ? .05 : .08]}); job.j19 = s
}
// 18: the join is somewhere under the leaves
{
  let c = V(215.6, 0, 14), a = gy(214.6, 14.7, .07), b = gy(216.1, 14.1, .07), rake = new Hand(gy(218.6, 16.4, .3)), pile, plug, net = strand({pts: netOn(215.8, 2.1), gap: .55, cols: WARM, size: .05, pace: .012}), strip = p => p.x > 212.2 && p.x < 219.4 && Math.abs(p.z - (14.7 - (p.x - 214.6)*.4)) < 1
  plug = new Plug(a, b, GREEN, [gy(213.2, 15.3, .05), gy(211.6, 16, .05)], [gy(218, 13.4, .05), gy(219.4, 11.5, .05), gy(219.6, 8, .05), gy(217.5, 4.6, .3)])
  pile = Array.from({length: 760}, () => { let x, z, q; do { x = rnd()*2 - 1; z = rnd()*2 - 1; q = Math.hypot(x, z) } while (q > 1); return leaf(c.x + x*4.4, c.z + z*2.7, (1 - q*q)*.3*rnd()) }); let pileN = 0, under = 1, cell = new Map
  let s = {h: 18, name: 'Rake up the leaves', spot: V(215.6, 0, 20), pose: () => ({p: V(215.6, ground(215.6, 20) + 6, 20.6), l: gy(215.6, 13.6), wide: 9.5, fov: 56}), pile, rake,
    start(){ rakeM.visible = true; s.stage = 0; pileN = pile.filter(strip).length },
    say: () => s.stage ? 'Push the plug in' : 'The plug is somewhere under there. Press and rake', ring: () => s.stage ? plug.fem.position : null,
    step(dt){
      if (s.stage){ rake.to(gy(220.5, 16.5, .3), 40, 9, dt); s.put(); return plug.step(dt, P.down) }
      let w = hit(UP, gy(c.x, c.z)), was = rake.p.clone(); if (w){ w.x = clamp(w.x, 209.5, 222); w.z = clamp(w.z, 9.4, 18.6); w.y = ground(w.x, w.z) + (P.down ? .03 : .5); rake.to(w, P.down ? 90 : 120, 13, dt) }
      let vx = rake.v.x, vz = rake.v.z, sp = Math.hypot(vx, vz), n = 0
      if (P.down && rake.p.y < ground(rake.p.x, rake.p.z) + .22 && sp > .6) for (let l of pile){
        let dx = l.x - rake.p.x, dz = l.z - rake.p.z; if (Math.abs(dx) > 1.12 || Math.abs(dz) > .42 || l.fly && l.vy > 1) continue
        let slip = .72 + .3*((l.s*7.7) % 1); l.x += vx*dt*slip + (rnd() - .5)*.03; l.z += vz*dt*slip + (rnd() - .5)*.03; l.a += (rnd() - .5)*.6; l.b = rnd()*1.2 - .6; n++; leafDirty = true; if (rnd() < .012*sp) kick(l, vx*.5 + rnd() - .5, 2 + rnd()*2, vz*.5 + rnd() - .5)
      }
      if (n && (s.r = (s.r || 0) + dt*sp) > .5) s.r = 0, snd.rustle(.05 + Math.min(.12, n*.002))
      if ((s.tick = (s.tick || 0) + 1) % 4 == 0){ cell.clear(); for (let l of pile){ let k = Math.round(l.x*1.6) + ',' + Math.round(l.z*1.6), q = cell.get(k) || 0; cell.set(k, q + 1); if (!l.fly){ l.h += (Math.min(.75, q*.0085) - l.h)*.25; l.y = ground(l.x, l.z) + .04 + l.h } } }
      under = pile.filter(strip).length/pileN; s.left = under; s.put()
      if (under < .2){ s.stage = 1; snd.click(.25); for (let l of pile) if (strip(l)) kick(l, (l.x - 215.6)*.8, 2.5, -2 - rnd()*2) }
    },
    put(){ rakeM.position.copy(rake.p); rakeM.rotation.set(P.down && !s.stage ? 0 : -.1, clamp(rake.v.x*.05, -.4, .4), clamp(-rake.v.x*.03, -.2, .2)) },
    end(){ rakeM.visible = false; net.on = true; net.born = uT; plug.rope.awake = false }}; job.j18 = s
}
// 17: up on the gutter with the long pole
{
  let G = hooksOf(17, 'gutter'), NH = 8, at = Array.from({length: NH}, (_, i) => { let u = i/(NH - 1)*(G.length - 1), k = Math.min(G.length - 2, Math.floor(u)); return G[k].clone().lerp(G[k + 1], u - k).add(V(0, -.12, .18)) }), n = 78, L = at[0].distanceTo(at[NH - 1])*1.035, idx = i => Math.round(i/(NH - 1)*(n - 1))
  let clips = at.map(p => { let m = make(g => { g.tube(V(0, .16, -.12), V(0, .02, -.02), .014, .014, STEEL, 0, 4); g.tube(V(0, .02, -.02), V(0, .06, .09), .014, .014, STEEL, 0, 4) }); m.position.copy(p); scene.add(m); return m }), rope, own, tip, wob = V(0, 0, 0), wv = V(0, 0, 0)
  let s = {h: 17, name: 'Hang the string', spot: V(172.7, 0, 19.5), camx: 166, at, pose: () => ({p: V(s.camx, ground(s.camx, 14) + 5.6, 14.6), l: V(s.camx, 11.6, 1), wide: 8.4, fov: 56}),
    start(){ s.i = 1; let q = at[0]; rope = s.rope = new Rope([q, V(q.x + .6, 8, 4), gy(q.x + 1.6, 9.5, .1), gy(q.x + 5, 10.4, .1), gy(q.x + 2.2, 11.2, .1), gy(q.x + 6, 11.6, .1)], {n, L, r: .013}); rope.pins.set(0, q); own = s.own = strand({rope, gap: 1}); s.f = idx(1); tip = s.tip = new Hand(V(q.x + 2, 11.5, 2.3)); poleM.visible = tipM.visible = true },
    say: () => 'Lift the wire over the next hook, then let it down onto it', ring: () => at[s.i],
    step(dt){
      let w = hit(OUT, V(0, 0, at[0].z + .12)); if (w){ w.x = clamp(w.x, at[0].x - 2, at[NH - 1].x + 2); w.y = clamp(w.y, 5, 15.2); let a0 = tip.v.clone(); tip.to(w, 62, 7.5, dt); wv.addScaledVector(tip.v.clone().sub(a0), -.55).addScaledVector(wob, -90*dt).multiplyScalar(Math.exp(-3.2*dt)); wob.addScaledVector(wv, dt) }
      // the wire holds the pole back once it runs out of slack
      let end = tip.p.clone().add(wob), prev = at[s.i - 1], room = (idx(s.i) - idx(s.i - 1))/(n - 1)*L*1.18, d = end.distanceTo(prev); if (d > room){ let pull = end.clone().sub(prev).multiplyScalar(1 - room/d); tip.p.sub(pull); tip.v.addScaledVector(pull, -6); end.sub(pull) }
      s.f += (idx(s.i) - s.f)*Math.min(1, dt*9); let k = Math.round(s.f); for (let i of [...rope.pins.keys()]) if (!at.some((_, j) => j < s.i && idx(j) == i)) rope.pins.delete(i)
      rope.pins.set(k, end); rope.step(dt); own.spots = null
      let h = at[s.i], dx = Math.abs(end.x - h.x), dy = end.y - h.y; if (dx < .55 && dy > .02) s.over = true; if (dx > .9) s.over = false
      if (s.over && dx < .55 && dy < .1 && dy > -.6 && tip.v.y < .2){ rope.pins.delete(k); rope.pins.set(idx(s.i), h); snd.click(.4); thud(300, 150, .05, .2, 'triangle'); s.over = false; tip.v.y -= 2.5; s.i++; if (s.i == NH) return true }
      s.camx += (clamp(tip.p.x*.4 + h.x*.6, at[0].x + 3, at[NH - 1].x - 3) - s.camx)*Math.min(1, dt*1.6)
      let hand = V(s.camx + .7, cam.position.y - 1.7, cam.position.z - 2.2), dir = end.clone().sub(hand), len = dir.length(); poleM.position.copy(hand); poleM.scale.set(1, len, 1); poleM.quaternion.setFromUnitVectors(UP, dir.normalize()); tipM.position.copy(end).y -= .14; tipM.rotation.z = wob.x*.4
    },
    end(){ poleM.visible = tipM.visible = false; own.on = true; own.born = uT; own.spots = null; s.settle = 1.6 }, after(dt){ if (s.settle > 0){ s.settle -= dt; rope.step(dt); own.spots = null; if (s.settle <= 0) rope.awake = false; return true } }}; job.j17 = s
}
// 20: a cord that only just reaches, caught round the little tree
{
  // the ivy in this yard is ankle deep, and the cord lies on top of it
  let ivy = (x, z) => x > 265.5 && x < 279.3 && z < 17.5 && z > .5 ? .42 : 0, from = gy(269, 7.2, .12), tree = {x: 273.2, z: 3.1, r: .3}, to = gy(285.6, 10.2, .16), rope, end, hand, own = [[287.7, 4.5], [291.1, 4.2], [285.3, 4.8]].map(([x, z], i) => strand({pts: netOn(x, z), gap: .55, cols: i == 1 ? WARM : MULTI, size: .05, pace: .012})), male = plugGeo(true, GREEN)
  let box = make(g => { g.tube(V(0, -.2, 0), V(0, 1, 0), .035, .035, DARK, 0, 6); g.box(-.15, .55, -.1, .15, 1, .1, DARK); g.box(-.1, .62, .1, .1, .74, .13, STEEL) }); box.position.copy(from); male.position.copy(to); male.rotation.y = Math.PI/2; scene.add(box, male); new Rope([to.clone().add(V(.2, 0, 0)), gy(286.6, 9.4, .05), gy(287.4, 7.4, .05), V(287.7, ground(287.7, 5) + 1.2, 6)], {n: 16, r: .02}).awake = false
  let s = {h: 20, need: 'cord', name: 'Run the extension cord', spot: V(281, 0, 19.5), camx: 276.5, to, pose: () => ({p: V(s.camx, ground(s.camx, 20) + 7.2, 21.5), l: V(s.camx, ground(s.camx, 7) + .8, 6.5), wide: 11, fov: 58}),
    start(){ let e = gy(279.6, 9.2, .1); rope = s.rope = new Rope([from.clone().add(V(0, .65, .15)), gy(270.4, 5.4, .05), gy(272.2, 2.3, .05), gy(273.6, 1.9, .05), gy(274.8, 3.4, .05), gy(277, 7.4, .05), e], {n: 64, L: 18.9, r: .045, col: C('#e8701c'), lift: ivy}); rope.pins.set(0, from.clone().add(V(0, .65, .15))); end = plugGeo(false, ORANGE); scene.add(end); hand = s.hand = new Hand(e); s.i = 63; cordCoil.removeFromParent(); snd.plug() },
    say: () => s.caught ? "It's caught behind the little tree. Bring it back round the front" : 'Pull the cord across to the bushes', ring: () => s.caught ? null : to,
    step(dt){
      let w = P.down ? hit(UP, gy(hand.p.x, hand.p.z, .5)) : null, near = hand.p.distanceTo(to) < 1.2
      if (w){ w.x = clamp(w.x, 266, 290); w.z = clamp(w.z, -1, 18); w.y = ground(w.x, w.z) + 1; if (near) w.copy(to).x -= .34; hand.to(w, near ? 160 : 80, 11, dt) } else hand.to(gy(hand.p.x, hand.p.z, .1 + ivy(hand.p.x, hand.p.z)), 60, 11, dt)
      rope.pins.set(63, hand.p.clone()); rope.step(dt, [tree])
      // a rope that is stretched pulls the hand back
      let len = 0, a = rope.at(0); for (let i = 1; i < 64; i++){ let b = rope.at(i); len += a.distanceTo(b); a = b } let over = len - 18.9, back = rope.at(61).sub(hand.p).normalize(); if (over > .22) hand.p.addScaledVector(back, Math.min(.6, (over - .22)*.5)), hand.v.addScaledVector(back, (over - .22)*300*dt)
      let behind = 0; for (let i = 0; i < 64; i++){ let q = rope.at(i); if (Math.abs(q.x - tree.x) < .8 && q.z < tree.z) behind++ } if (behind < 2) s.caught = false; else if (over > .22 && hand.p.x > 280) s.caught = true; if (s.caught && hand.p.x < tree.x - .5 && hand.p.z > tree.z) s.caught = false; s.over = over
      let q = rope.at(62); end.position.copy(hand.p); end.rotation.y = hand.p.distanceTo(to) < .8 ? -Math.PI/2 : Math.atan2(q.x - hand.p.x, q.z - hand.p.z); s.camx += (clamp(hand.p.x, 274, 283) - s.camx)*Math.min(1, dt*1.8)
      if (hand.p.distanceTo(to) < .6 && P.down){ hand.p.copy(to).x -= .29; end.position.copy(hand.p); rope.pins.set(63, hand.p.clone()); snd.plug(); return true }
    },
    end(){ own.forEach((o, i) => { o.on = true; o.born = uT + i*.35 }); s.settle = 1.5 }, after(dt){ if (s.settle > 0){ s.settle -= dt; rope.step(dt, [tree]); if (s.settle <= 0) rope.awake = false; return true } }}; job.j20 = s
}
// 22: the wreath that blew off the door
{
  let nail = V(355.55, 10.15, .3), nm = make(g => { g.tube(V(0, 0, -.2), V(0, .02, .1), .02, .02, STEEL, 0, 6) }); nm.position.copy(nail); scene.add(nm); let hand, th = 0, tv = 0, tilt = 0, stuck
  let hexs = Array.from({length: 14}, (_, i) => { let a = i/14*6.283; return [Math.sin(a)*.78, -1.15 + Math.cos(a)*.78] })
  let s = {h: 22, need: 'wreath', name: 'Hang the wreath', torch: .3, spot: V(355.6, 0, 19.5), pose: () => ({p: V(355.6, 8.7, 6.6), l: V(355.6, 8.5, 0), wide: 4.6, fov: 54}),
    start(){ hand = s.hand = new Hand(V(355.6, 9.2, 1.7)); scene.add(wreathM); wreathM.rotation.set(0, 0, 0); stuck = Array.from({length: 34}, () => { let a = rnd()*6.28, r = .55 + rnd()*.4, l = leaf(0, 0); l.stuck = [Math.sin(a)*r, -1.15 + Math.cos(a)*r, .28 + rnd()*.12]; l.h = 0; return l }); s.n = stuck.length },
    say: () => s.n > 5 ? 'It is full of leaves. Shake them out' : 'Hang it on the nail', ring: () => s.n > 5 ? null : nail,
    put(){ wreathM.position.copy(hand.p); wreathM.rotation.set(tilt, 0, th); for (let l of stuck) if (l.stuck){ let q = V(...l.stuck).applyEuler(wreathM.rotation).add(hand.p); l.x = q.x; l.y = q.y; l.z = q.z; leafDirty = true } },
    step(dt){
      let w = hit(OUT, V(0, 0, 1.2)), v0 = hand.v.x, v1 = hand.v.y; if (w){ w.x = clamp(w.x, 352.6, 358.8); w.y = clamp(w.y, 7.2, 12); w.z = s.n > 5 ? 1.5 : .5; hand.to(w, 95, 9, dt) }
      let ax = (hand.v.x - v0)/dt, ay = (hand.v.y - v1)/dt; tv += (-(32 + ay)*Math.sin(th)*.75 - ax*Math.cos(th)*.75)*dt - tv*1.3*dt; th += tv*dt; if (Math.abs(th) > 1.2) th = Math.sign(th)*1.2, tv *= -.3
      let jerk = Math.hypot(ax, ay)*.6 + Math.abs(tv)*9; for (let l of stuck) if (l.stuck && jerk > 38 && rnd() < (jerk - 34)*.0006){ l.stuck = null; kick(l, hand.v.x*.5 + tv + rnd() - .5, 1 + rnd(), 1 + rnd()*1.5); s.n--; snd.rustle(.13) }
      s.put(); if (s.n <= 5 && Math.hypot(hand.p.x - nail.x, hand.p.y - nail.y) < .2 && hand.v.length() < 5) return true
    },
    end(){ for (let l of stuck) if (l.stuck) l.stuck = null, kick(l, 0, 1, 1); hand.p.copy(nail).z += .02; snd.click(.35); thud(200, 90, .08, .3); s.settle = 4; s.lit = true },
    after(dt){ if (s.settle > 0){ s.settle -= dt; tv += -32*Math.sin(th)*.75*dt - tv*1.6*dt; th += tv*dt; s.put(); if (Math.abs(tv) > .5 && Math.abs(th) < .05) snd.relay(); return true } }}; job.j22 = s
  hexs.forEach(([x, y], i) => extraBulbs.push({on: () => s.lit, at: () => { let q = V(x, y, .46).applyEuler(wreathM.rotation).add(wreathM.position); return [q.x, q.y, q.z, i % 3 ? '#ffcf87' : '#ff5030', .05] }}))
}
// 21: the last plug
{
  let strs = [strand({pts: sagged(hooksOf(21, 'gutter')), gap: 1}), strand({pts: sagged(hooksOf(21, 'gutter', 1)), gap: 1})], plug = new Plug(gy(324, 16.2, .1), gy(325.4, 15.5, .1), ORANGE, [gy(322.6, 17, .05), gy(320.6, 17.2, .05)], [gy(326.8, 14.4, .05), gy(327.6, 11, .05), gy(327, 6, .05)])
  let s = {h: 21, name: 'Plug in the last house', torch: .12, spot: V(324.7, 0, 20), last: 1, pose: () => ({p: V(324.7, ground(324.7, 19) + 3.6, 19), l: gy(324.7, 15.6), wide: 3.6, fov: 50}), plug, start(){}, say: () => 'Everything else is lit. Push it in', ring: () => plug.fem.position, step: dt => plug.step(dt, P.down), end(){ plug.rope.awake = false; strs.forEach((o, i) => { o.on = true; o.born = uT + i*.7 }) }}; job.j21 = s
}
// ---- what to do next
const ORDER = ['bulb', 'j19', 'j18', 'j17', 'cord', 'j20', 'wreath', 'j22', 'j21']
const next = () => { for (let k of ORDER){ if (k[0] == 'j' ? done.has(k) : have.has(k) || things.find(d => d.k == k).gone) continue; if (k[0] == 'j') return {k, job: job[k], at: job[k].spot, text: job[k].name}; let d = things.find(d => d.k == k); return {k, thing: d, at: V(d.x, 0, d.z), text: 'Find ' + d.name} } return null }
const usable = () => { // the nearest thing you could do from here
  let best = null, m = 1e9; for (let d of things) if (!d.gone){ let q = Math.hypot(d.x - me.x, d.z - me.z); if (q < 6 && q < m) m = q, best = {thing: d, text: 'Pick up'} }
  for (let k in job){ let j = job[k]; if (done.has(k) || j.need && !have.has(j.need) || j.last && done.size < 5) continue; let q = Math.hypot(j.spot.x - me.x, (j.spot.z - me.z)*.8) - 2.5; if (q < 5.5 && q < m) m = q, best = {k, job: j, text: 'Start'} }
  return best
}
let active = null, camT = 0, camFrom = null, show = null, sayT = 0, sayText = '', finale = null, queue = [], can = null
function say(t, s){ sayText = t; sayT = s }
function use(){
  wakeSound(); if (finale?.over) return
  if (active || show || finale) return
  let c = usable(); if (!c) return
  if (c.thing){ take(c.thing); return }
  active = c.job; active.k = c.k; camT = 0; camFrom = {p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov}; P.down = false; P.x = W/2; P.y = H*.6; sayT = 0; active.start(); $('#act').blur()
}
const near = (x, n) => homes.filter(h => !lit.has(h.k) && !Object.values(job).some(j => 'e' + j.h == h.k)).sort((a, b) => Math.abs(a.x - x) + (a.z ? 12 : 0) - Math.abs(b.x - x) - (b.z ? 12 : 0)).slice(0, n)
function finish(){
  let j = active; done.add(j.k); active = null; j.end(); let h = houses[j.h]; hourTo = j.last ? 1 : done.size*.15; bulbsDirty = true
  queue.push({t: uT + .5, k: ['e' + j.h]}); if (!j.last) near(h.x, 5).forEach((d, i) => queue.push({t: uT + 1.6 + i*.45, k: [d.k]}))
  camT = 0; camFrom = {p: cam.position.clone(), q: cam.quaternion.clone(), f: cam.fov}
  if (j.last){ finale = {t: 0}; homes.filter(d => !lit.has(d.k) && d.k != 'e21').sort((a, b) => Math.abs(a.x - 318) - Math.abs(b.x - 318)).forEach((d, i) => queue.push({t: uT + 3 + i*.13, k: [d.k]})) }
  else show = {t: 0, p: V(h.x + (j.h == 17 ? 3 : 0), ground(h.x, 23) + 5.6, 23.4), l: V(h.x, 11, 0)}
}

// ---- drawing the camera from a pose
const camGoal = {p: V(0, 0, 0), q: new THREE.Quaternion, f: 60}, tmpC = new THREE.PerspectiveCamera
function poseTo(o){ let d = o.p.clone().sub(o.l), a = W/H, half = Math.tan(o.fov*RAD/2)*a*d.length(), k = o.wide ? Math.max(1, o.wide/2/half) : 1; camGoal.p.copy(o.l).addScaledVector(d, k); tmpC.position.copy(camGoal.p); tmpC.up.set(0, 1, 0); tmpC.lookAt(o.l); camGoal.q.copy(tmpC.quaternion); camGoal.f = o.fov }
const baseFov = () => W < H*.75 ? 76 : 62
function fromCam(){ let e = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ'); me.yaw = -e.y; me.pitch = e.x }

// ---- moving
function walk(dt){
  trunks ||= look.ready && look.V.trees?.length ? trees() : null
  let turn = (keys.r || 0) - (keys.l || 0), f = clamp((keys.f || 0) - (keys.b || 0) - pad[1], -1, 1), q = clamp((keys.sr || 0) - (keys.sl || 0) + pad[0], -1, 1), v = keys.run ? 11 : 7, sy = Math.sin(me.yaw), cy = Math.cos(me.yaw), k = 1 - Math.exp(-dt*7); me.yaw += turn*1.5*dt
  let behind = Math.hypot(wagon.x - me.x, wagon.z - me.z) > 6 ? .93 : 1; me.vx += ((sy*f + cy*q)*v*behind - me.vx)*k; me.vz += ((-cy*f + sy*q)*v*behind - me.vz)*k; if (Math.hypot(me.vx, me.vz) < .03) me.vx = me.vz = 0
  me.x = clamp(me.x + me.vx*dt, 150, 402); me.z = clamp(me.z + me.vz*dt, 17.6, 33.5); for (let t of trunks || []){ let dx = me.x - t.x, dz = me.z - t.z, d = Math.hypot(dx, dz); if (d < t.r) me.x = t.x + dx/(d || 1)*t.r, me.z = t.z + dz/(d || 1)*t.r }
  let sp = Math.hypot(me.vx, me.vz), w = me.walked; me.walked += sp*dt; if (Math.floor(me.walked/2.5) != Math.floor(w/2.5)){ snd.step(concrete(me.x, me.z)); if (!concrete(me.x, me.z)) for (let l of leaves) if (!l.fly && Math.hypot(l.x - me.x, l.z - me.z) < .8) kick(l, me.vx*.3 + rnd() - .5, 1.5 + rnd(), me.vz*.3 + rnd() - .5) }
  me.bob += (Math.min(1, sp/6) - me.bob)*Math.min(1, dt*6)
}
const hold = V(0, 0, 0), handleM = make(g => { g.tube(V(0, 0, 0), V(0, 0, 1), .028, .028, DARK, 0, 6) }), gripM = make(g => { g.tube(V(-.22, 0, 0), V(.22, 0, 0), .035, .035, DARK, 0, 7) }); scene.add(handleM, gripM)
function pullWagon(dt){
  // the handle is 3 ft of steel: the front of the wagon goes where it is pulled, the back follows
  let hx = me.x - Math.sin(me.yaw + .5)*1, hz = me.z + Math.cos(me.yaw + .5)*1, fx = wagon.x + Math.sin(wagon.a)*1.5, fz = wagon.z + Math.cos(wagon.a)*1.5, dx = hx - fx, dz = hz - fz, d = Math.hypot(dx, dz), R = 3
  if (d > R && !active){ let k = (d - R)/d, nx = fx + dx*k, nz = fz + dz*k, a = Math.atan2(nx - wagon.x, nz - wagon.z), da = Math.atan2(Math.sin(a - wagon.a), Math.cos(a - wagon.a)); wagon.a += clamp(da, -3*dt, 3*dt); let ox = wagon.x, oz = wagon.z; wagon.x = nx - Math.sin(wagon.a)*1.5; wagon.z = nz - Math.cos(wagon.a)*1.5; let go = Math.hypot(wagon.x - ox, wagon.z - oz); wagon.roll += go/.42; let s = wagon.seam; wagon.seam += go; if (concrete(wagon.x, wagon.z) && Math.floor(wagon.seam/5) != Math.floor(s/5)) thud(150, 80, .03, .1, 'triangle'), thud(140, 75, .03, .08, 'triangle', .16); moving = true }
  let f = ground(wagon.x + Math.sin(wagon.a), wagon.z + Math.cos(wagon.a)), b = ground(wagon.x - Math.sin(wagon.a), wagon.z - Math.cos(wagon.a)); wagonM.position.set(wagon.x, (f + b)/2 - .02, wagon.z); wagonM.rotation.set(Math.atan2(b - f, 2), wagon.a, 0, 'YXZ'); wagon.wheels.forEach(w => w.rotation.x = wagon.roll)
  fx = wagon.x + Math.sin(wagon.a)*1.5; fz = wagon.z + Math.cos(wagon.a)*1.5; let fy = f + .6, up = d > 4.5 || active || show || finale; hold.set(up ? fx + Math.sin(wagon.a)*.6 : hx, up ? fy + 2 : ground(hx, hz) + 2.4, up ? fz + Math.cos(wagon.a)*.6 : hz); handleM.position.set(fx, fy, fz); let dir = hold.clone().sub(handleM.position), len = dir.length(); handleM.scale.set(1, 1, Math.min(3.2, len)); handleM.quaternion.setFromUnitVectors(OUT, dir.normalize()); gripM.position.copy(handleM.position).addScaledVector(dir, Math.min(3.2, len)); gripM.rotation.y = wagon.a
}
function fly(dt){
  for (let f of [...flying]){
    f.t += dt/.95; let u = ease(Math.min(1, f.t)), i = BALLS.length, slot = f.d.ball ? V(-.45 + (f.slot % 4)*.3, .84, -1.2 + Math.floor(f.slot/4)*.32) : {bulb: V(.25, 1.52, .1), cord: V(-.05, .95, -.8), wreath: V(0, 1.75, .5)}[f.d.k], to = slot.clone().applyMatrix4(wagonM.matrixWorld), front = V(me.x + Math.sin(me.yaw)*2.4, cam.position.y - .5, me.z - Math.cos(me.yaw)*2.4), a = f.from.clone().lerp(front, u), b = front.clone().lerp(to, u); f.d.m.position.copy(a.lerp(b, u)); f.d.m.rotation.set(mix(f.r.x, 0, u), f.r.y + u*3, 0)
    if (f.t >= 1){ flying.splice(flying.indexOf(f), 1); thud(150, 80, .06, .25); f.d.m.rotation.set(0, 0, 0); f.d.m.position.copy(slot); if (f.d.k == 'wreath') f.d.m.rotation.x = -1.4, f.d.m.position.z += .9, f.d.m.position.y = 1.5; f.d.m.updateMatrix(); wagonM.add(f.d.m) }
  }
}

// ---- controls
const act = $('#act'), K = {ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', ArrowRight: 'r', KeyA: 'sl', KeyD: 'sr', ShiftLeft: 'run', ShiftRight: 'run'}
act.onclick = use
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; if (K[e.code]){ keys[K[e.code]] = 1; e.preventDefault() } if ((e.code == 'Space' || e.code == 'Enter' || e.code == 'KeyE') && !e.repeat){ e.preventDefault(); use() } }); addEventListener('keyup', e => { if (K[e.code]) keys[K[e.code]] = 0 }); addEventListener('blur', () => { for (let k in keys) keys[k] = 0; P.down = false })
let lookId = null
canvas.addEventListener('pointerdown', e => { e.preventDefault(); wakeSound(); canvas.setPointerCapture(e.pointerId); if (lookId != null) return; lookId = e.pointerId; P.x = e.clientX; P.y = e.clientY; P.touch = e.pointerType == 'touch'; P.down = true; P.tap = performance.now(); P.sx = P.x; P.sy = P.y })
canvas.addEventListener('pointermove', e => { if (lookId != null && e.pointerId != lookId) return; let dx = e.clientX - P.x, dy = e.clientY - P.y; P.x = e.clientX; P.y = e.clientY; if (P.down){ P.dx += dx; P.dy += dy; if (!active && !show){ let k = cam.fov*RAD/H*1.15; me.yaw -= dx*k; me.pitch = clamp(me.pitch + dy*k, -1.2, 1.2) } } })
const upP = e => { if (e.pointerId != lookId) return; lookId = null; P.down = false; if (!active && performance.now() - P.tap < 280 && Math.hypot(P.x - P.sx, P.y - P.sy) < 8 && can){ let q = ringAt && Math.hypot(P.x - ringAt[0], P.y - ringAt[1]); if (q < 90) use() } }; canvas.addEventListener('pointerup', upP); canvas.addEventListener('pointercancel', upP)
{ let p = $('#pad'), nub = p.firstElementChild, id = null, set = e => { let b = p.getBoundingClientRect(), x = clamp((e.clientX - b.left - 62)/42, -1, 1), y = clamp((e.clientY - b.top - 62)/42, -1, 1); pad[0] = Math.abs(x) < .15 ? 0 : x; pad[1] = Math.abs(y) < .15 ? 0 : y; nub.style.transform = `translate(${x*37}px,${y*37}px)` }, off = e => { if (e.pointerId != id) return; id = null; pad[0] = pad[1] = 0; nub.style.transform = '' }; p.onpointerdown = e => { e.preventDefault(); wakeSound(); p.setPointerCapture(id = e.pointerId); set(e) }; p.onpointermove = e => { if (e.pointerId == id) set(e) }; p.onpointerup = p.onpointercancel = off }
const icon = v => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>${v ? '<path d="M16.5 9.5l5 5M21.5 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'}</svg>`
$('#snd').innerHTML = icon(muted); $('#snd').onclick = e => { muted = !muted; try { localStorage['christmas-cozy-mute'] = muted ? 1 : '' } catch (e){} $('#snd').innerHTML = icon(muted); e.currentTarget.blur() }
addEventListener('contextmenu', e => e.preventDefault()); document.addEventListener('gesturestart', e => e.preventDefault())
const shown = {}, set = (id, v) => { if (shown[id] !== v) $(id).textContent = shown[id] = v }

// ---- each frame
let moving = false, ringAt = null, last = performance.now(), ms = 0, msN = 0
function ui(){
  let n = next(), balls = things.filter(d => d.ball && d.gone).length; can = active || show || finale && !finale.over ? null : usable()
  let at = active ? active.ring?.() : can ? (can.thing ? V(can.thing.x, can.thing.y + .25, can.thing.z) : null) : n?.thing && Math.hypot(n.at.x - me.x, n.at.z - me.z) < 45 ? V(n.at.x, n.thing.y + .3, n.at.z) : n?.job && !show && !finale ? V(n.job.spot.x, ground(n.job.spot.x, 19) + .3, n.job.spot.z) : null
  if (show || finale && !finale.over) at = null
  ringAt = null; let el = $('#ring'); if (at){ let q = at.clone().project(cam); if (q.z < 1 && Math.abs(q.x) < 1 && Math.abs(q.y) < 1) ringAt = [(q.x + 1)*W/2, (1 - q.y)*H/2] }
  if (ringAt) el.style.transform = `translate(${ringAt[0].toFixed(1)}px,${ringAt[1].toFixed(1)}px) scale(${(1 + .06*Math.sin(uT*3)).toFixed(3)})`; let o = ringAt ? .85 : 0; if (shown.o !== o) el.style.opacity = shown.o = o
  let gone = finale && !n; set('#todo', active ? active.name : gone ? `The whole block, ${balls} of ${BALLS.length} ornaments` : n ? n.text : ''); set('#lit', `${done.size}/6`)
  let d = n && !active && !gone ? Math.hypot(n.at.x - me.x, n.at.z - me.z) : 0; set('#far', d > 4 ? Math.round(d) + ' ft' : ''); $('#way').style.visibility = d > 4 ? 'visible' : 'hidden'; if (d > 4) $('#way svg').style.transform = `rotate(${((Math.atan2(n.at.x - me.x, -(n.at.z - me.z)) - me.yaw)/RAD).toFixed(0)}deg)`
  set('#act', active ? '' : can ? can.text : ''); act.disabled = !can; act.style.visibility = can ? 'visible' : 'hidden'
  set('#say', active ? active.say() : sayT > 0 ? sayText : '')
}
function frame(now){
  requestAnimationFrame(frame); let dt = clamp((now - last)/1000, .001, .05); last = now; step(dt); render()
}
function step(dt){
  uT += dt; sayT -= dt; moving = false
  if (active){ moving = true; camT = Math.min(1, camT + dt/1.1); poseTo(active.pose()); let u = ease(camT); cam.position.copy(camFrom.p).lerp(camGoal.p, u); cam.quaternion.copy(camFrom.q).slerp(camGoal.q, u); cam.fov = mix(camFrom.f, camGoal.f, u); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
    if (camT > .85){ let n = Math.max(1, Math.round(dt/.0125)), dx = P.dx, t0 = performance.now(); P.dx = dx/n; for (let i = 0; i < n && active; i++) if (active.step(dt/n)) finish(); ms += performance.now() - t0; msN++ } P.dx = P.dy = 0; bulbsDirty = true }
  else if (show || finale && !finale.over){
    moving = true; let o = show || finale, len = show ? 4.6 : 0; o.t += dt; if (P.tap && P.down && show && show.t > 1.5) show.t = Math.max(show.t, len)
    if (finale){ let u = ease(clamp(o.t/5, 0, 1)), v = ease(clamp((o.t - 7)/9, 0, 1)), x = mix(mix(324.7, 318, u), 306, v), z = mix(21, 47, u), y = ground(x, 45) + mix(5.6, 8, u); camGoal.p.set(x, y, z); let yaw = v < .5 ? mix(0, .85, ease(v*2)) : mix(.85, -1.0, ease(v*2 - 1)); camGoal.q.setFromEuler(new THREE.Euler(.1, -yaw, 0, 'YXZ')); camGoal.f = baseFov() + 6; if (o.t > 18){ o.over = true; me.x = 306; me.z = 33; hourTo = 1 } } else { poseTo({...show, fov: baseFov() + 4}) }
    camT = Math.min(1, camT + dt/1.7); let u = ease(camT); cam.position.copy(camFrom.p).lerp(camGoal.p, u); cam.quaternion.copy(camFrom.q).slerp(camGoal.q, u); cam.fov = mix(camFrom.f, camGoal.f, u)
    if (show && show.t >= len){ me.x = show.p.x; me.z = 22.8; fromCam(); show = null } if (finale?.over){ fromCam(); say('The whole block is lit. Have a look around', 8) } P.dx = P.dy = 0
  } else {
    walk(dt); P.dx = P.dy = 0; let b = Math.sin(me.walked/2.5*Math.PI*2)*.045*me.bob; cam.position.set(me.x + Math.cos(me.yaw)*Math.sin(me.walked/2.5*Math.PI)*.04*me.bob, ground(me.x, me.z) + EYE + b, me.z); cam.rotation.set(me.pitch, -me.yaw, 0); cam.fov += (baseFov() - cam.fov)*Math.min(1, dt*4); if (me.vx || me.vz) moving = true
  }
  cam.aspect = W/H; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  for (let k in job) if (done.has(k) && job[k].after?.(dt)) moving = bulbsDirty = true
  pullWagon(dt); if (flying.length) fly(dt), moving = true; stepLeaves(dt); if (leafDirty) moving = true
  while (queue.length && queue.some(q => q.t <= uT)){ let q = queue.filter(q => q.t <= uT); queue = queue.filter(q => q.t > uT); q.forEach(q => q.k.forEach(k => lit.add(k))); showNight(); snd.relay(); moving = true }
  if (Math.abs(hourTo - hour) > .001) hour += clamp(hourTo - hour, -dt*.05, dt*.05), setHour()
}
let torch = 0
function render(){
  // a flashlight once it gets dark, until everything is on; held closer, it is dimmer
  let t = 190*ease(clamp(hour/.4, 0, 1))*(1 - ease(clamp((hour - .8)/.2, 0, 1)))*(active ? active.torch ?? 1 : show || finale ? 0 : 1); if (Math.abs(t - torch) > .5) torch += (t - torch)*.12, look.air.torch = torch, moving = true
  drawLeaves(); for (let r of allRopes) if (r.awake) r.draw(); if (bulbsDirty) bulbsDirty = drawBulbs(uT), moving = true
  ui(); look.frame(cam, moving)
}
function resize(){ W = innerWidth; H = innerHeight; if (!active) cam.fov = baseFov() }
addEventListener('resize', resize); resize();
requestAnimationFrame(frame)
window.__cozy = {me, job, done, have, things, use, look, cam, step, render, houses, lit, P, ORDER, next, usable, wagon, leaves, hour: v => { hour = hourTo = v; setHour() }, get active(){ return active }, get show(){ return show }, get finale(){ return finale }, get ringAt(){ return ringAt }, get ms(){ let v = ms/msN; ms = msN = 0; return v }}
