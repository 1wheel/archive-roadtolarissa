// Hold 1120 until dawn. Elves can't cross a lit string.
import * as THREE from './three.module.min.js'
import {loadStreet, runs, Geo, C} from './street.js?5'
import {openLook} from './street-look.js?6'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a)*t, RAD = Math.PI/180, $ = s => document.querySelector(s), canvas = $('#c')
let seed = 7; const rnd = () => (seed = seed*16807 % 2147483647)/2147483647, vrnd = Math.random

// ---- the street: everything that knows how it is drawn
const HOUSE = 21
await loadStreet('e')
const look = await openLook(canvas, {side: 'e', mood: 'outage', at: [320, 5.5, 18]}), scene = look.scene
const cam = new THREE.PerspectiveCamera(60, 1, .12, 6000); cam.rotation.order = 'YXZ'
// the block has no current; this house runs on its own box. torch: the light in your other hand
const NIGHT = {fog: .0012, fogC: [.006, .008, .014], torch: 70, amb: [.68, .86, 1.3], moonC: [.044, .055, .084]}
Object.assign(look.air, NIGHT); prune()
let wasDark = null; function dark(on){ look.air.torch = on ? 20 + 12*(Math.sin(S.t*23) > .2) : 70; if (on === wasDark) return; wasDark = on; let k = on ? .62 : 1; look.air.amb = NIGHT.amb.map(v => v*k); look.air.moonC = NIGHT.moonC.map(v => v*k) }
function daybreak(k){ Object.assign(look.air, {night: mix(1, .44, k), town: k > .3 ? 1 : 0, torch: 70*(1 - k), fog: .0012, fogC: [.10*k, .13*k, .24*k], amb: [mix(.95, .9, k), mix(1.2, .95, k), mix(1.8, 1.3, k)], moonC: [0, 0, 0], halo: .4}); look.V.night = look.air.night; look.V.dirty() }

// ---- the ground: 1 ft squares from X0, Z0. What stands there, and how high the floor is
const X0 = 276, Z0 = -14, NX = 84, NZ = 78, cell = (x, z) => clamp(Math.floor(z - Z0), 0, NZ - 1)*NX + clamp(Math.floor(x - X0), 0, NX - 1)
const land = new Float32Array((NX + 1)*(NZ + 1)); for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) land[j*(NX + 1) + i] = look.height(X0 + i, Z0 + j)
function ground(x, z){ let u = clamp(x - X0, 0, NX - .01), v = clamp(z - Z0, 0, NZ - .01), i = u | 0, j = v | 0, k = j*(NX + 1) + i; u -= i; v -= j; return (land[k]*(1 - u) + land[k + 1]*u)*(1 - v) + (land[k + NX + 1]*(1 - u) + land[k + NX + 2]*u)*v }
const PORCH = 4.62, onPorch = (x, z) => x > 307 && x < 317.6 && z > -3.6 && z < 4.2 && (x > 310 || z < -.7), onSteps = (x, z) => x >= 317.6 && x < 325.6 && z > .9 && z < 4.05
const floor = (x, z) => onPorch(x, z) ? PORCH : onSteps(x, z) ? Math.max(ground(x, z), 3.95 - .6*(x - 318)) : ground(x, z)
// [x0, x1, z0, z1, top]
const BOX = [[306.7, 331.6, -60, -3.5, 30], [317.4, 329.3, -60, 1, 30], [310, 317.3, 4, 4.5, 6.75], [309.7, 310.3, -.7, 4.5, 6.75], [307, 310.3, -1, -.5, 6.75], [306.7, 307.2, -4, -.5, 6.75], [317.3, 323.9, 4, 4.3, 7], [269, 294.6, -60, 3.4, 30], [342, 369.5, -60, 3, 30], [331.7, 334.2, -8, 10.4, 5.4], [283, 296.4, 3.4, 6.2, 5]]
// x, z, r, top: trunks and posts, shrubs, and what stands in the yard
const TRUNK = [[309.3, 29.3, .42, 20], [328.2, 30.7, .32, 12], [351.7, 25.5, 1.1, 30], [334.8, 70.7, .9, 30], [294.6, 70.7, .85, 30]]
const ROUND = [...TRUNK, [297.5, .9, 1.7, 6], [308.8, 9.3, 1.5, 7], [310.6, 9.8, .7, 3.5], [308.6, 15.6, .7, 3.6], [315.5, 9.9, 1, 4], [318, 10.2, .7, 4], [319.7, 10.2, .8, 4], [321.4, 10.2, .7, 4]]
const LEAVES = [[308.8, 9.3, 2.6], [297.5, .9, 2.6]]
function solid(x, z, r, y = -9){ for (let b of BOX) if (x > b[0] - r && x < b[1] + r && z > b[2] - r && z < b[3] + r && y + .7 < b[4]) return true; for (let c of ROUND) if ((x - c[0])**2 + (z - c[1])**2 < (c[2] + r)**2) return true; return false }
const wall = new Uint8Array(NX*NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) wall[j*NX + i] = solid(X0 + i + .5, Z0 + j + .5, .28) ? 1 : 0
const cy = new Float32Array(NX*NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) cy[j*NX + i] = floor(X0 + i + .5, Z0 + j + .5)
const DOOR = [314.3, -2.9], OUTLET = V(326.6, 2, 1.08), PANEL = V(328.35, 3.9, 1.1)

// ---- what a string can be clipped to
const CLIPS = runs.filter(r => r.h == HOUSE || r.h == HOUSE - 1 || r.h == HOUSE + 1).flatMap(r => r.hooks.map(d => d.p.clone())).filter(p => p.y < 15 && p.x > X0 + 4 && p.x < X0 + NX - 4)
for (let x = 310.5; x < 317.5; x += 1) CLIPS.push(V(x, 6.72, 4.55)); for (let z = .4; z < 4; z += 1.2) CLIPS.push(V(309.65, 6.72, z)); for (let y of [8, 9.5, 11, 12.5]) CLIPS.push(V(308.6, y, -.35)); for (let x = 318.4; x < 324; x += 1.3) CLIPS.push(V(x, 3.95 - .6*(x - 318) + 3.32, 4.15)); for (let x of [312.4, 316]) CLIPS.push(V(x, 11.4, -3.35)); for (let y of [5, 7, 9]) CLIPS.push(V(329.35, y, 1))

// ---- strings
const TYPES = [
  {k: 'warm', say: 'slows them', gap: .6, size: .045, cols: ['#ffcf87'], amp: .022, R: 5, lamp: .34},
  {k: 'big', say: 'burns them', gap: 1.2, size: .085, cols: ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c'], amp: .11, R: 5.5, lamp: .62},
  {k: 'blink', say: 'stuns them', gap: 1.2, size: .065, cols: ['#c0d0ee'], amp: .05, R: 6.5, lamp: .6}
], LIMIT = 15, FULL = 100
// n: how many of each kind. in: the ways in they use
const WAVES = [
  {n: [5, 0, 0, 0, 0, 0], in: 'AB', over: 30, get: [0, 50, 0], say: 'Here they come'},
  {n: [8, 0, 0, 0, 0, 0], in: 'ABC', over: 34, get: [40, 20, 0], say: 'Now round the side too'},
  {n: [8, 3, 0, 0, 0, 0], in: 'ABC', over: 36, get: [0, 20, 30], say: 'Red hats chew through string'},
  {n: [9, 3, 4, 0, 3, 0], in: 'ABCD', over: 40, get: [30, 20, 0], say: 'Brown hats go for the front window'},
  {n: [11, 4, 5, 0, 4, 1], in: 'ABCD', over: 44, get: [20, 25, 15], say: 'Watch the amps: over 15 and the breaker trips'},
  {n: [15, 5, 6, 4, 7, 2], in: 'ABCD', over: 52, get: [20, 20, 15], say: 'Blue hats pull the plug. The last wave'}
], AMPS = 4      // the wave the breaker starts to matter
const KIND = [{hp: 30, v: 2.3}, {hp: 24, v: 2.8}, {hp: 26, v: 2.6}, {hp: 28, v: 3.1}, {hp: 17, v: 5}, {hp: 115, v: 1.7, s: 1.3}]      // shambler, gnawer, climber, plug puller, runner, foreman
let S, quiet = false
function fresh(sd = Math.floor(vrnd()*1e9) + 1){
  seed = sd; S = {wave: 0, mode: 'prep', left: 1e9, shy: 0, stock: WAVES[0].get.slice(), stakes: 8, strings: [], cur: null, elves: [], queue: [], t: 0, teach: 0, door: FULL, plug: true, trip: false, heat: 0, short: 0, amps: 0, charge: 3, killed: 0, bolas: [], dirty: true, sid: 0, blinkOn: 0, trips: 0}
  power(); fields()
}
class Str {
  constructor(type){ this.type = type; this.id = ++S.sid; this.nodes = []; this.n = 0; this.p = new Float32Array(0); this.q = this.p; this.pins = new Map; this.rest = []; this.cut = []; this.lit = []; this.len = 0; this.awake = 2; this.born = S.t }
  add(node){
    let last = this.nodes.at(-1); this.nodes.push(node); let a = last?.pos, b = node.pos, old = this.n
    if (!a){ this.grow([b], []); node.i = 0 }
    else { let L = a.distanceTo(b)*1.035 + .12, m = Math.max(1, Math.round(L/1.2)); this.len += L; this.grow(Array.from({length: m}, (_, i) => a.clone().lerp(b, (i + 1)/m)), Array(m).fill(L/m)); node.i = old + m - 1 }
    if (node.kind != 'loose') this.pins.set(node.i, {v: b.clone(), hold: node.stake ? 2 : 3.4, stake: node.stake, node}); this.awake = 3; S.dirty = true
  }
  grow(pts, rest){ let n = this.n + pts.length, p = new Float32Array(n*3), q = new Float32Array(n*3); p.set(this.p); q.set(this.q); pts.forEach((v, i) => { p.set([v.x, v.y, v.z], (this.n + i)*3); q.set([v.x, v.y, v.z], (this.n + i)*3) }); this.p = p; this.q = q; for (let r of rest) this.rest.push(r), this.cut.push(0); this.n = n; while (this.lit.length < n) this.lit.push(0) }
  step(dt){
    if (this.awake <= 0) return; let {p, q, n} = this, G = 32*dt*dt, most = 0
    for (let a = 0; a < n*3; a++){ let v = clamp((p[a] - q[a])*.982, -.4, .4); q[a] = p[a]; p[a] += v - (a % 3 == 1 ? G : 0) }
    for (let it = 0; it < 14; it++){
      for (let [i, d] of this.pins) p[i*3] = d.v.x, p[i*3 + 1] = d.v.y, p[i*3 + 2] = d.v.z; if (this.drag) for (let [i, e] of this.drag){ p[i*3] = e.x; p[i*3 + 1] = e.y + .35; p[i*3 + 2] = e.z }
      for (let i = 0; i < n - 1; i++){ if (this.cut[i]) continue; let a = i*3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x*x + y*y + z*z) || 1e-6, L = this.rest[i]; if (d < L) continue; let wa = this.pins.has(i) ? 0 : 1, wb = this.pins.has(i + 1) ? 0 : 1, f = wa + wb ? (d - L)/d/(wa + wb) : 0; p[a] += x*f*wa; p[a + 1] += y*f*wa; p[a + 2] += z*f*wa; p[b] -= x*f*wb; p[b + 1] -= y*f*wb; p[b + 2] -= z*f*wb }
    }
    for (let i = 0; i < n; i++){ let a = i*3; if (!this.pins.has(i)){ let y = floor(p[a], p[a + 2]) + .05; if (p[a + 1] < y){ p[a + 1] = y; q[a] += (p[a] - q[a])*.6; q[a + 2] += (p[a + 2] - q[a + 2])*.6 } } most = Math.max(most, Math.abs(p[a] - q[a]) + Math.abs(p[a + 1] - q[a + 1]) + Math.abs(p[a + 2] - q[a + 2])) }
    this.awake -= dt; if (this.awake <= 0){ this.awake = 0; S.dirty = true }
  }
}
const stringFrom = (type, nodes) => { let s = new Str(type); nodes.forEach(d => s.add(d)); S.strings.push(s); return s }
const usable = type => S.stock[type] - S.strings.filter(s => s.type == type).reduce((a, s) => a + s.len, 0)
const stakesLeft = () => S.stakes - S.strings.reduce((a, s) => a + s.nodes.filter(d => d.stake).length, 0)

// what has current: from the outlet along unbroken wire, through anything plugged into anything
function power(){
  let on = S.plug && !S.trip, todo = []; S.amps = 0
  for (let s of S.strings){ s.was = s.lit; s.lit = Array(s.n).fill(0); if (on) for (let d of s.nodes) if (d.kind == 'outlet') todo.push([s, d.i]) }
  let joins = S.strings.flatMap(s => s.nodes.filter(d => d.kind == 'join' && s.pins.has(d.i)).map(d => [s, d.i, d.to, d.j]))
  while (todo.length){ let [s, i] = todo.pop(); if (s.lit[i]) continue; s.lit[i] = 1; if (i && !s.cut[i - 1]) todo.push([s, i - 1]); if (i < s.n - 1 && !s.cut[i]) todo.push([s, i + 1]); for (let [a, i1, b, i2] of joins){ if (a == s && i1 == i && S.strings.includes(b)) todo.push([b, i2]); if (b == s && i2 == i) todo.push([a, i1]) } }
  for (let s of S.strings) for (let i = 0; i < s.n - 1; i++) if (s.lit[i] && s.lit[i + 1]) S.amps += s.rest[i]*TYPES[s.type].amp
}
const LT = [0, 1, 2].map(() => new Float32Array(NX*NZ)), glare = new Float32Array(NX*NZ)
function light(){
  for (let L of LT) L.fill(0)
  let put = (x, y, z, R, k, L) => { let i0 = Math.max(0, Math.floor(x - R - X0)), i1 = Math.min(NX - 1, Math.ceil(x + R - X0)), j0 = Math.max(0, Math.floor(z - R - Z0)), j1 = Math.min(NZ - 1, Math.ceil(z + R - Z0)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++){ let c = j*NX + i, dx = X0 + i + .5 - x, dz = Z0 + j + .5 - z, dy = cy[c] + 1.6 - y, d = Math.sqrt(dx*dx + dz*dz + dy*dy); if (d < R) L[c] += k*(1 - d/R) } }
  for (let s of S.strings) for (let i = 0; i < s.n; i++) if (s.lit[i]) put(s.p[i*3], s.p[i*3 + 1], s.p[i*3 + 2], TYPES[s.type].R, .34, LT[s.type])
  if (S.plug && !S.trip) put(314.6, 11.4, -3, 9, .5, LT[0])      // the porch light
  for (let c = 0; c < glare.length; c++){ for (let L of LT) if (L[c] > 1) L[c] = 1; glare[c] = LT[0][c]*.5 + LT[1][c] + LT[2][c]*.6 }
}

// ---- ways in: A the steps, B over the porch wall, C over its side, D the front window, O the outlet. How far each square is from each; going round 40 ft beats a lit string
const F = {}, heapC = new Int32Array(NX*NZ*8), heapD = new Float32Array(NX*NZ*8)
// a lit string low enough to walk into is a wall to an elf: which squares, and which string
const BAR = new Uint8Array(NX*NZ), barOf = Array(NX*NZ)
function bars(){
  BAR.fill(0); let put = (x, z, w) => { let c = cell(x, z); BAR[c] = 1; barOf[c] = w }
  for (let s of S.strings) for (let i = 0; i < s.n - 1; i++){ if (!s.lit[i] || !s.lit[i + 1] || s.cut[i]) continue
    let a = i*3, w = [s, i], m = 7, ox, oz; for (let k = 0; k <= m; k++){ let u = k/m, x = mix(s.p[a], s.p[a + 3], u), y = mix(s.p[a + 1], s.p[a + 4], u), z = mix(s.p[a + 2], s.p[a + 5], u)
      if (y - cy[cell(x, z)] < 6.5){ put(x, z, w); if (k && Math.floor(x) != Math.floor(ox) && Math.floor(z) != Math.floor(oz)) put(ox, z, w) } ox = x; oz = z
      if (y < 9 && z > 3.7 && z < 5.4 && x > 309.4 && x < 317.8) put(x, 5.5, w); if (y < 9 && x > 308.8 && x < 310.8 && z > -.9 && z < 4.8){ put(308.5, z, w); if (z < 2.9) put(308.5, .5, w) } } }      // along the top of the porch wall: nobody climbs there
}
function flow(goals){
  let D = new Float32Array(NX*NZ).fill(1e9), n = 0, push = (c, d) => { let i = n++; while (i){ let p = (i - 1) >> 1; if (heapD[p] <= d) break; heapD[i] = heapD[p]; heapC[i] = heapC[p]; i = p } heapD[i] = d; heapC[i] = c }
  for (let c of goals) push(c, D[c] = BAR[c] ? 40 : 0)
  while (n){ let c = heapC[0], d = heapD[0], ld = heapD[--n], lc = heapC[n], i = 0; for (;;){ let k = i*2 + 1; if (k >= n) break; if (k + 1 < n && heapD[k + 1] < heapD[k]) k++; if (heapD[k] >= ld) break; heapD[i] = heapD[k]; heapC[i] = heapC[k]; i = k } heapD[i] = ld; heapC[i] = lc
    if (d > D[c]) continue; let x = c % NX, z = c/NX | 0
    for (let dz = -1; dz < 2; dz++) for (let dx = -1; dx < 2; dx++){ if (!dx && !dz) continue; let a = x + dx, b = z + dz; if (a < 0 || b < 0 || a >= NX || b >= NZ) continue; let e = b*NX + a; if (wall[e] || Math.abs(cy[e] - cy[c]) > 1.5 || dx && dz && (wall[z*NX + a] || wall[b*NX + x] || BAR[z*NX + a] || BAR[b*NX + x])) continue; let q = d + (dx && dz ? 1.414 : 1) + (BAR[c] ? 40 : 0); if (q < D[e] && n < heapC.length - 2) D[e] = q, push(e, q) } }
  return D
}
const near = (x, z, r) => { let o = []; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (!wall[j*NX + i] && Math.hypot(X0 + i + .5 - x, Z0 + j + .5 - z) < r) o.push(j*NX + i); return o }
const row = (x0, x1, z0, z1) => { let o = []; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (!wall[cell(x + .5, z + .5)]) o.push(cell(x + .5, z + .5)); return o }
const G = {A: near(...DOOR, 1.6).filter(c => cy[c] > 4), B: row(311, 316, 5, 5), C: row(308, 308, 0, 3), D: near(328, 2.4, 1.1), O: near(OUTLET.x, 2.4, 1.2)}
const FROM = {A: [[318, 60], [332, 60]], B: [[300, 60], [310, 61]], C: [[284, 57], [301, -12]], D: [[342, 60], [354, 57]]}, NAME = {A: 'the steps', B: 'the porch wall', C: 'the side of the porch', D: 'the front window'}
// where a string closes each one
const SPOT = {A: [OUTLET.clone().add(V(0, 0, .2)), V(323.6, 3.91, 4.15)], B: [V(323.6, 3.91, 4.15), V(316.5, 6.72, 4.55), V(310.5, 6.72, 4.55)], C: [V(310.5, 6.72, 4.55), V(309.65, 6.72, .4)], D: [V(323.6, 3.91, 4.15), V(329.8, 0, 5.4), V(329.35, 5, 1)]}; SPOT.D[1].y = ground(329.8, 5.4) + 3
const ways = () => WAVES[Math.min(5, S.wave)].in
function down(f, c, x, z){ let b = 1e9, n = -1; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++){ let a = x + i, d = z + j; if (!i && !j || a < 0 || d < 0 || a >= NX || d >= NZ) continue; let k = d*NX + a, w = f[k] + (i && j ? .4 : 0); if (wall[k] || Math.abs(cy[k] - cy[c]) > 1.5 && !wall[c] || i && j && (wall[z*NX + a] || wall[d*NX + x] || BAR[z*NX + a] || BAR[d*NX + x])) continue; if (w < b) b = w, n = k } return n }
function track(k, [x, z]){ let c = cell(x, z), o = [], f = F[k]; for (let i = 0; i < 150; i++){ if (BAR[c]) return {o, shut: true}; o.push([X0 + c % NX + .5, Z0 + (c/NX | 0) + .5]); if (f[c] < 1) break; let n = down(f, c, c % NX, c/NX | 0); if (n < 0 || f[n] >= f[c]) break; c = n } return {o, shut: false} }
function fields(){ light(); bars(); let w = ways(); for (let k in G) if (k == 'O' ? S.wave > 4 : w.includes(k)) F[k] = flow(G[k]); S.tracks = {}; for (let k of w) S.tracks[k] = FROM[k].map(p => track(k, p)) }
const shut = k => !!S.tracks[k]?.every(t => t.shut)

// ---- elves
const elf = (k, x, z) => ({k, x, z, y: floor(x, z), a: 0, hp: KIND[k].hp*(1 + .12*S.wave), s: KIND[k].s || .92 + rnd()*.18, v: KIND[k].v*(.88 + rnd()*.24)*(S.wave ? 1 : .8), ph: rnd()*6, st: 'walk', t: 0, tint: rnd(), gait: rnd(), wob: rnd()*9, trip: 0, hot: 0, bell: rnd()*.8, wrap: 0, stun: 0})
const alive = e => e.st != 'dead'
function come(k, way, wait){ let p = FROM[way][Math.floor(rnd()*2)], e = elf(k, p[0] + rnd()*5 - 2.5, p[1] + rnd()*3 - 1.5); e.way = way; e.wait = wait; S.elves.push(e); return e }
function startWave(){
  if (S.mode != 'prep') return; if (S.cur) tieOff(); S.teach = 9; for (let e of S.elves) e.wait = false; let w = WAVES[S.wave], q = [], abc = [...w.in].filter(k => k != 'D')
  w.n.forEach((n, k) => { for (let i = 0; i < n; i++) q.push({k, way: k == 2 ? 'D' : abc[(i + k) % abc.length], at: (k == 5 ? .55 : k == 4 ? .3 : 0) + rnd()*(k == 5 ? .4 : k == 4 ? .65 : .95)}) }); q.forEach(d => d.at *= w.over); q.sort((a, b) => a.at - b.at); q[0].at = 0; S.queue = q; S.mode = 'wave'; S.wt = 0; fields(); say(w.say, 5); snd.start()
}
// the first two: one up the steps, one over the wall. Each stands there until its way is shut
function teach(){
  if (S.teach == 0){ let e = come(0, 'A', true); e.x = 322.3; e.z = 14.5; e.hp = 22; e.v = 2.6; S.teach = 1 }
  else if (S.teach == 1 && shut('A')){ S.elves[0].wait = false; S.teach = 2; say('It’s lit. Watch', 3) }
  else if (S.teach == 2 && S.elves[0].bumps){ S.teach = 3; say('Elves can’t cross a lit string', 4); let e = come(0, 'B', true); e.x = 313; e.z = 14.5; e.hp = 22; e.v = 2.6 }
  else if (S.teach == 3 && shut('B')){ S.elves[1].wait = false; S.teach = 4; if (S.cur) tieOff(); say('Both ways in are shut', 4) }
  else if (S.teach == 4 && !S.elves.some(alive)){ S.teach = 5; S.left = 12; say('Five more are coming.\nA string breaks when it’s hit too often: stand by the break and hold ' + (TOUCH ? '“use”' : 'E'), 11) }
}
function die(e){ e.st = 'dead'; e.t = 0; S.killed++; snd.heap(e); for (let i = 0; i < 14; i++) puff(e.x, e.y + .4 + vrnd()*1.6, e.z, .5) }
function cutAt(s, i){ i = clamp(i, 0, s.n - 2); if (s.cut[i]) return; s.cut[i] = 1; s.awake = 4; S.dirty = true; S.short = 3; let p = s.p.subarray(i*3, i*3 + 3); spark(p[0], p[1], p[2], 16); snd.zap(p); s.q[i*3 + 1] -= .3; s.q[i*3 + 4] -= .3 }
const TOUGH = [6, 8, 6], HURT = [9, 12, 8]
function bump(e, w){      // into a lit string: it burns, they reel back, and the string is one hit nearer to breaking
  let [s, i] = w, big = e.k == 5 ? 3 : 1, p = {x: s.p[i*3], y: s.p[i*3 + 1], z: s.p[i*3 + 2]}; e.bumps = (e.bumps || 0) + 1; e.idle = 0; e.st = 'reel'; e.t = 0; e.hp -= HURT[s.type]; e.slow = s.type == 0 ? 7 : 0; e.stay = s.type == 2 ? 3.2 : 1.5; e.back = [e.x - p.x, e.z - p.z]; let d = Math.hypot(...e.back) || 1; e.back = e.back.map(v => v/d); e.a = Math.atan2(-e.back[0], -e.back[1])
  for (let k = 0; k < 9; k++) puff(e.x, e.y + .8 + vrnd()*1.6, e.z, .35, k < 3); spark(p.x, p.y, p.z, 5); snd.sizzle(e); s.awake = Math.max(s.awake, 1.2); s.q[i*3] += e.back[0]*.12; s.q[i*3 + 2] += e.back[1]*.12
  let q = null; for (let k of s.pins.keys()) if (k <= i && (q == null || k > q)) q = k; s.hits ||= {}; if ((s.hits[q] = (s.hits[q] || 0) + big) >= TOUGH[s.type]){ s.hits[q] = 0; cutAt(s, i); S.broke = (S.broke || 0) + 1 }
  if (e.hp <= 0) return die(e); if (e.bumps % 2 == 0 && e.k != 2){ let o = [...ways()].find(k => k != 'D' && !shut(k)); if (o && e.y < 3) e.way = o }
}
function stepElf(e, dt){
  e.t += dt; if (e.st == 'dead') return; let c = cell(e.x, e.z), up = e.y > 4 || cy[c] < 3, l0 = LT[0][c], l1 = LT[1][c], l2 = LT[2][c], K = KIND[e.k]
  if (e.wait){ e.a = Math.atan2(318 - e.x, 4 - e.z); return } let burn = l1*1.2; if (e.wrap > 0){ e.wrap -= dt; burn += 15 } e.hp -= burn*dt; e.hot = burn; if (burn > 2 && vrnd() < burn*dt*.55) puff(e.x, e.y + 1 + vrnd()*1.5, e.z, .3, vrnd() < .25)
  if (e.hp <= 0) return die(e)
  e.trip -= dt; if (e.stun > 0){ e.stun -= dt; return } if (e.wrap > 0) return
  if (e.st == 'reel'){ if (e.t < .55){ let x = e.x + e.back[0]*6*dt, z = e.z + e.back[1]*6*dt, k = cell(x, z); if (!wall[k] && !BAR[k] && Math.abs(cy[k] - cy[c]) < 1.5) e.x = x, e.z = z; e.y += (floor(e.x, e.z) - e.y)*Math.min(1, dt*12) } if (e.t > e.stay) e.st = 'walk'; return }
  if (e.st == 'climb'){ let u = Math.min(1, e.t/2.1), v = u < .55 ? 0 : (u - .55)/.45; if (e.way == 'C') e.x = mix(309.1, 311.4, v), e.a = Math.PI/2; else e.z = mix(5.1, 3.1, v), e.a = Math.PI; e.y = u < .55 ? mix(e.y0, 5.9, u/.55) : u < .75 ? 6.75 : mix(6.75, PORCH, (u - .75)/.25); if (u >= 1){ e.st = 'walk'; e.over = true; snd.thump(e, .5) } return }
  // you are in the way: they pull the string out of your hands, or put a shoulder into you
  if (e.st == 'away'){ if (e.t > 2.4){ e.st = 'walk'; if (e.held){ e.held.drag = null; e.held = null } return } let a = Math.atan2(e.x - me.x, e.z - me.z); go(e, Math.sin(a), Math.cos(a), dt*1.5); if (e.held) e.held.awake = 1.5; return }
  let mx = me.x - e.x, mz = me.z - e.z, md = Math.hypot(mx, mz) || 1
  if (S.shy <= 0 && md < 1.7 && Math.abs(e.y - me.y) < 2.2 && e.st != 'bang'){ S.shy = 3.2; me.daze = S.cur ? .5 : .9; me.vx = mx/md*15; me.vz = mz/md*15; me.dip = 1; e.a = Math.atan2(mx, mz); snd.shove(e)
    if (S.cur && S.cur.nodes.length > 1){ let s = S.cur, d = s.nodes.at(-1); S.cur = null; if (d.i) s.pins.delete(d.i), d.off = true, s.drag = new Map([[d.i, e]]), e.held = s, e.st = 'away', e.t = 0, s.awake = 3; S.dirty = true; S.lost = (S.lost || 0) + 1; say('It pulled the string out of your hands', 2.5) }
    else { if (S.cur) S.strings.splice(S.strings.indexOf(S.cur), 1), S.cur = null, S.dirty = true; S.charge = Math.max(0, S.charge - 1); S.shoved = (S.shoved || 0) + 1 } return }
  if (md < 9 && S.shy <= 0 && Math.abs(e.y - me.y) < 1.5 && (e.k == 0 || e.k == 4) && e.gait > (S.cur ? .45 : .8) && S.wave && (e.chase = (e.chase || 0) + dt) < 6 && go(e, mx/md, mz/md, dt)) return
  if ((e.idle = (e.idle || 0) + dt) > 9){ e.idle = 0; if (e.st == 'walk' && Math.hypot(e.x - (e.wx ?? 1e3), e.z - e.wz) < 1.2){ let p = FROM[e.way][0]; e.x = p[0]; e.z = p[1]; e.y = floor(e.x, e.z) } e.wx = e.x; e.wz = e.z }      // wedged: start over from across the street
  // teeth
  if (e.k == 1){
    if (e.st == 'chew'){ let [s, i] = e.bite; if (!S.strings.includes(s) || s.cut[i] || !s.lit[i]){ e.st = 'walk'; return } if (vrnd() < dt*5) spark(s.p[i*3], s.p[i*3 + 1], s.p[i*3 + 2], 1), snd.gnaw(e); if (e.t > 3){ cutAt(s, i); e.stun = 1.6; e.hp -= 9; e.st = 'walk'; e.full = (e.full || 0) + 1 } return }
    if (!(e.full >= 2) && (e.look = (e.look || 0) - dt) < 0){ e.look = .5; let b = 11; e.goal = null; for (let s of S.strings) for (let i = 1; i < s.n - 1; i++) if (s.lit[i] && !s.cut[i]){ let h = s.p[i*3 + 1] - e.y; if (h > 3.1 || h < -1) continue; let d = Math.hypot(s.p[i*3] - e.x, s.p[i*3 + 2] - e.z); if (d < b) b = d, e.goal = [s, i], e.hunt = 0 } }
    if (e.goal){ let [s, i] = e.goal, dx = s.p[i*3] - e.x, dz = s.p[i*3 + 2] - e.z, d = Math.hypot(dx, dz); if (d < 1.5){ e.st = 'chew'; e.t = 0; e.bite = e.goal; e.goal = null; e.a = Math.atan2(dx, dz); return } if ((e.hunt += dt) < 6 && go(e, dx/d, dz/d, dt)) return; e.goal = null; e.look = 5 }
  }
  let f = e.k == 3 && S.plug && !e.done ? F.O : e.over || e.y > 4 ? F.A : F[e.way] || F.A
  if (f[c] < 1.2){
    if (f == F.B || f == F.C){ e.st = 'climb'; e.t = 0; e.y0 = e.y; if (f == F.B) e.x = clamp(e.x, 311, 316.6); return }
    if (f == F.O){ e.st = 'pull'; e.a = Math.PI; if ((e.tug = (e.tug || 0) + dt) > 2.2){ e.done = true; e.st = 'walk'; S.plug = false; S.dirty = true; snd.unplug(); say('They pulled the plug. It’s under the front window', 4) } return }
    if (e.st != 'bang'){ e.st = 'bang'; e.t = 0; e.nb = .3 } let at = f == F.D ? [328, .5] : DOOR; e.a = Math.atan2(at[0] - e.x, at[1] - .6 - e.z); e.nb -= dt; if (e.nb < 0){ e.nb = .8 + rnd()*.5; S.door -= e.k == 5 ? 4 : 1.3; snd.bang(at); if (S.door <= 0) lose() } return
  }
  if (e.st == 'bang' || e.st == 'pull') e.st = 'walk'
  let n = down(f, c, c % NX, c/NX | 0), bx = n < 0 ? 318 - e.x : X0 + n % NX + .5 - e.x, bz = n < 0 ? 8 - e.z : Z0 + (n/NX | 0) + .5 - e.z
  let d = Math.hypot(bx, bz) || 1, w = Math.sin(S.t*.9 + e.wob)*.35; bx /= d; bz /= d; go(e, bx + bz*w, bz - bx*w, dt)
}
function go(e, dx, dz, dt){
  let c = cell(e.x, e.z), step = .55 + .45*Math.sin(e.ph*2), v = e.v*((e.slow -= dt) > 0 ? .5 : 1)*(.5 + step)*(S.wave > 4 ? 1.06 : 1), sx = 0, sz = 0
  for (let o of S.elves) if (o != e && alive(o)){ let x = e.x - o.x, z = e.z - o.z, d = x*x + z*z; if (d < 1.2 && d > 1e-5){ d = Math.sqrt(d); sx += x/d*(1.1 - d); sz += z/d*(1.1 - d) } }
  let want = Math.atan2(dx, dz), da = ((want - e.a + Math.PI*3) % (Math.PI*2)) - Math.PI; e.a += clamp(da, -5*dt, 5*dt); let x = e.x + (dx*v + sx*2)*dt, z = e.z + (dz*v + sz*2)*dt, moved = false, hit = null
  let free = (x, z) => { let k = cell(x, z); if (BAR[k] && !BAR[c]){ hit = barOf[k]; return false } return !wall[k] && Math.abs(cy[k] - cy[c]) < 1.5 || wall[c] }; if (free(x, e.z)) e.x = x, moved = true; if (free(e.x, z)) e.z = z, moved = true
  e.y += (floor(e.x, e.z) - e.y)*Math.min(1, dt*12); e.ph += v*dt*2.1/e.s; let f = Math.floor(e.ph/Math.PI*2); if (f != e.foot){ e.foot = f; snd.foot(e) }
  if (hit && e.st == 'walk'){ if (e.k == 1 && !(e.full >= 2)){ e.st = 'chew'; e.t = 0; e.bite = hit; e.a = Math.atan2(hit[0].p[hit[1]*3] - e.x, hit[0].p[hit[1]*3 + 2] - e.z) } else bump(e, hit); return true }
  return moved
}
function lose(){ if (S.mode == 'lost') return; S.door = 0; S.mode = 'lost'; S.plug = false; S.dirty = true; S.endAt = S.t; snd.crash(); say(`They got in.\nWave ${S.wave + 1} of 6, ${S.killed} elves down.\n${TOUCH ? 'Tap' : 'Click'} to try again`, 1e9) }
function tripIt(){ S.trip = true; S.trips++; S.heat = 0; S.dirty = true; snd.clunk(); say('The breaker tripped. The box is right of the front window', 5) }

function step(dt){
  S.t += dt; let b = S.t % 2.2 < .3; S.blinkOn = b && !S.wasB; S.wasB = b
  if (S.mode == 'prep'){ if (S.teach < 5 && started) teach(); S.left -= dt; if (S.left <= 0) startWave() }
  if (S.mode == 'wave'){
    S.wt += dt; while (S.queue.length && S.queue[0].at <= S.wt && S.elves.length < 90){ let q = S.queue.shift(); come(q.k, q.way) }
    if (!S.queue.length && !S.elves.some(alive)){
      S.wave++; if (S.wave == 6){ S.mode = 'dawn'; S.endAt = S.t; S.door = Math.max(S.door, 1); snd.good(); say(`Dawn. The door held.\n${S.killed} elves down, breaker tripped ${S.trips} ${S.trips == 1 ? 'time' : 'times'}.\n${TOUCH ? 'Tap' : 'Click'} to play again`, 1e9) }
      else { S.mode = 'prep'; S.left = 45; S.door = Math.min(FULL, S.door + 20); WAVES[S.wave].get.forEach((v, i) => S.stock[i] += v); S.stakes += 2; let g = WAVES[S.wave].get; snd.good(); say(`Quiet, for now. More string: ${g.map((v, i) => v ? `${v} ft ${TYPES[i].k}` : '').filter(Boolean).join(', ')}.\n${['Next they come round the side as well. Warm string slows them', 'Next: red hats, who chew string. Blinking string stuns', 'Next: brown hats, who want the front window', 'Next: all of it is on one 15 amp breaker. Don’t overload it', 'Next: blue hats, who pull the plug. This is the last wave'][S.wave - 1]}`, 9) }
    }
  }
  for (let e of S.elves) stepElf(e, dt)
  if (S.elves.length > 60) S.elves.splice(0, S.elves.length, ...S.elves.filter((e, i) => alive(e) || e.t < 25))
  for (let s of S.strings) s.step(dt)
  if (S.dirty){ S.dirty = false; power(); light(); S.fieldAt = 0 }
  if (S.strings.some(s => s.awake > 0) && (S.lightAt = (S.lightAt || 0) - dt) < 0) S.lightAt = .4, light()
  if ((S.fieldAt = (S.fieldAt || 0) - dt) < 0) S.fieldAt = 2, fields()
  if (S.shy > 0) S.shy -= dt; if (S.short > 0) S.short -= dt; let a = S.amps ? S.amps + (S.short > 0 ? 6.5 : 0) : 0; S.load = a
  if (a > LIMIT && S.wave >= AMPS){ S.heat += dt*(a - LIMIT)*.35 + dt*.15; if ((S.hum = (S.hum || 0) - dt) < 0) S.hum = .3, snd.hum(S.heat); if (S.heat > 1) tripIt() } else S.heat = Math.max(0, S.heat - dt*.5)
  if (S.charge < 3 && S.plug && !S.trip) S.charge = Math.min(3, S.charge + dt/7)
  for (let b of S.bolas){ b.t += dt; if (b.hit){ b.x = b.hit.x; b.y = b.hit.y + 1.3; b.z = b.hit.z; if (b.hit.wrap <= 0 || !alive(b.hit)) b.done = true; continue } b.vy -= 26*dt; b.x += b.vx*dt; b.y += b.vy*dt; b.z += b.vz*dt; for (let e of S.elves) if (alive(e) && Math.hypot(e.x - b.x, e.z - b.z) < 1.25*e.s && b.y > e.y - .2 && b.y < e.y + 3.6*e.s){ b.hit = e; e.wrap = 3.6; if (e.held){ e.held.drag = null; e.held = null } if (e.st != 'climb') e.st = 'walk'; snd.wrap(e); break } if (b.y < floor(b.x, b.z) + .1 && !b.hit){ b.y = floor(b.x, b.z) + .1; b.vx *= .8; b.vz *= .8; b.vy = 0; if (b.t > 2.5) b.done = true } }
  S.bolas = S.bolas.filter(b => !b.done)
}

// ---- sparks and ash
const bits = []
function spark(x, y, z, n){ if (quiet) return; for (let i = 0; i < n; i++) bits.push({x, y, z, vx: vrnd()*8 - 4, vy: vrnd()*6, vz: vrnd()*8 - 4, t: 0, life: .25 + vrnd()*.4, hot: 1}) }
function puff(x, y, z, r, ember){ if (quiet || bits.length > 260) return; bits.push({x: x + (vrnd() - .5)*r*2, y, z: z + (vrnd() - .5)*r*2, vx: (vrnd() - .5)*.6, vy: .8 + vrnd()*1.2, vz: (vrnd() - .5)*.6, t: 0, life: .8 + vrnd()*1.2, hot: ember ? .5 : 0, ash: !ember, a: vrnd()*6}) }

// ---- sound: placed left and right and by distance
let ac, out, muted = false, noise; const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches
try { muted = !!localStorage['christmas-elves-mute'] } catch (e){}
function wakeSound(){ if (!ac){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A; out = ac.createDynamicsCompressor(); let g = ac.createGain(); g.gain.value = .5; out.connect(g); g.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate*.4, ac.sampleRate); let d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1 } if (ac.state != 'running') ac.resume() }
function place(at, vol){ let g = ac.createGain(), p = ac.createStereoPanner(); if (at){ let dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, -dz) - me.yaw; p.pan.value = Math.sin(a)*Math.min(1, d/4)*.85; vol *= 1/(1 + d*d/90)*(Math.cos(a) < 0 ? .8 : 1) } g.gain.value = vol; g.connect(p); p.connect(out); return g }
function tone(at, f0, f1, dur, vol, type = 'sine', t0 = 0){ if (!ac || muted || quiet) return; let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .003); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(place(at, vol)); o.start(t); o.stop(t + dur + .02) }
function grit(at, f, dur, vol, t0 = 0, q = 1.3){ if (!ac || muted || quiet) return; let s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + t0; s.buffer = noise; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b); b.connect(g); g.connect(place(at, vol)); s.start(t, Math.random()*.1, dur + .02) }
let bellBusy = 0
const snd = {
  // a bent sleigh bell on the toe of every other boot
  foot(e){ if (quiet || !ac) return; let d = Math.hypot(e.x - me.x, e.z - me.z); if (d < 16) grit(e, 700 + Math.random()*900, .05, .16); if (e.foot % 2 || ac.currentTime < bellBusy || d > 60) return; bellBusy = ac.currentTime + .11; let f = 620 + e.tint*380; tone(e, f, f*.985, .13, .22, 'triangle'); tone(e, f*2.76, f*2.7, .07, .10); grit(e, 3100, .025, .12, .03, 4) },
  step(hard){ if (hard) tone(null, 110, 60, .07, .16), grit(null, 420, .05, .1); else for (let i = 0; i < 3; i++) grit(null, 800 + Math.random()*1300, .04, .08, i*.024, 2) },
  clip(){ grit(null, 2300, .012, .4, 0, 3); tone(null, 420, 180, .03, .3, 'triangle') }, plug(){ tone(null, 170, 55, .13, .7); grit(null, 1500, .02, .5, 0, 2) }, unplug(){ tone(OUTLET, 90, 200, .06, .8); grit(OUTLET, 1300, .04, .8, 0, 2) },
  pop(p){ tone(p, 900, 240, .04, .6, 'square'); grit(p, 2600, .03, .7, 0, 2) }, zap(p){ let q = {x: p[0], z: p[2]}; for (let i = 0; i < 5; i++) grit(q, 2400 + Math.random()*1800, .03, 1.4, i*.05*Math.random() + i*.03, .8); tone(q, 120, 70, .22, .7, 'sawtooth') }, gnaw(e){ grit(e, 1900, .02, .5, 0, 3) },
  clunk(){ tone(null, 210, 42, .22, 1.4); grit(null, 900, .03, 1.2, 0, 1); tone(null, 70, 30, .6, .9, 'sine', .03) }, reset(){ tone(null, 300, 120, .06, .9, 'triangle'); tone(null, 120, 60, .16, 1, 'sine', .05); grit(null, 1800, .02, .8, 0, 2) }, hum(h){ tone(PANEL, 118, 121, .22, .35 + h*.5, 'sawtooth') },
  heap(e){ grit(e, 380, .22, .9, 0, .8); tone(e, 110, 45, .14, .7); tone(e, 700, 520, .16, .35, 'triangle', .08) }, shove(e){ tone(e, 130, 48, .14, 1.2); for (let i = 0; i < 3; i++) grit(e, 500 + i*260, .06, .9, i*.05, 1) }, trip(e){ tone(e, 150, 50, .12, .8, 'sine', .15); tone(e, 820, 700, .12, .4, 'triangle', .18) }, thump(e, v){ tone(e, 120, 50, .12, v) }, bang([x, z]){ tone({x, z}, 95, 40, .16, 1.6); grit({x, z}, 260, .06, 1, 0, 1) }, sizzle(e){ for (let i = 0; i < 6; i++) grit(e, 3200 + Math.random()*2200, .05, 1.1*(1 - i/7), i*.035, .7); tone(e, 640, 230, .16, .5, 'square') }, wrap(e){ for (let i = 0; i < 4; i++) grit(e, 2600, .015, .8, i*.045, 3) }, toss(){ grit(null, 700, .12, .3, 0, .7) },
  crash(){ tone(null, 90, 28, .7, 1.6); for (let i = 0; i < 6; i++) grit(null, 300 + i*200, .16, 1, i*.05, .8) }, good(){ tone(null, 196, 196, .16, .4, 'triangle'); tone(null, 294, 294, .3, .4, 'triangle', .16) }, start(){ tone(null, 98, 92, .5, .6, 'triangle') }
}

// ---- how an elf is made: filthy felt, about 3 ft of it
const plain = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
function make(f, rough = .22){ let g = new Geo(0); f(g); let b = g.done(), c = b.attributes.color.array, n = b.attributes.normal.array; for (let i = 0; i < c.length; i += 3){ let s = (.72 + .28*n[i + 1])*(1 - rough + 2*rough*vrnd()); c[i] *= s; c[i + 1] *= s; c[i + 2] *= s } for (let k of ['aK', 'aW', 'aE']) if (b.attributes[k]) b.deleteAttribute(k); return b }
const FELT = C('#cfc6b4'), SKIN = C('#8b9180'), BOOT = C('#3a2a1e'), BRASS = C('#8a6d33'), TRIM = C('#8d887c'), MOUTH = C('#241612')
const PART = {
  body: make(g => { let R = [[.80, .50], [1.0, .44], [1.3, .34], [1.62, .29], [1.9, .22], [1.98, .13]]; for (let i = 1; i < R.length; i++) g.tube(V(0, R[i - 1][0], 0), V(0, R[i][0], 0), R[i - 1][1], R[i][1], FELT, 0, 11); for (let i = 0; i < 9; i++){ let a = i/9*6.283; g.ball(V(Math.sin(a)*.44, .74, Math.cos(a)*.44), V(.13, .15, .1), FELT, 0, 6) } g.tube(V(0, 1.24, 0), V(0, 1.33, 0), .375, .355, BOOT, 0, 11); g.box(-.07, 1.23, .33, .07, 1.35, .39, BRASS); g.ball(V(0, 1.55, .3), V(.035, .035, .03), BRASS, 0, 5) }),
  head: make(g => { g.ball(V(0, 2.2, 0), V(.27, .30, .27), SKIN, 0, 12); g.ball(V(0, 2.03, .07), V(.18, .14, .2), SKIN, 0, 9); g.ball(V(0, 2.19, .30), V(.055, .06, .10), C('#9a8478'), 0, 7); for (let s of [-1, 1]){ g.ball(V(s*.11, 2.28, .215), V(.068, .06, .05), MOUTH, 0, 7); g.tube(V(s*.24, 2.2, 0), V(s*.52, 2.36, -.07), .09, .012, SKIN, 0, 6); g.box(s*.04 - .02, 2.015, .235, s*.04 + .02, 2.07, .265, C('#a89f7c')) } g.ball(V(0, 2.03, .22), V(.12, .045, .05), MOUTH, 0, 7) }, .14),
  hat: make(g => { let P = [V(0, 2.36, -.02), V(0, 2.62, -.03), V(.05, 2.86, -.09), V(.15, 3.0, -.21), V(.26, 2.98, -.37)], R = [.30, .21, .14, .08, .035]; for (let i = 1; i < P.length; i++) g.tube(P[i - 1], P[i], R[i - 1], R[i], FELT, 0, 10); for (let i = 0; i < 11; i++){ let a = i/11*6.283; g.ball(V(Math.sin(a)*.29, 2.37, Math.cos(a)*.29 - .02), V(.09, .07, .09), TRIM, 0, 6) } g.ball(V(.28, 2.93, -.41), V(.065, .065, .065), BRASS, 0, 8) }),
  arm: make(g => { g.tube(V(0, 0, 0), V(0, -.42, 0), .11, .10, FELT, 0, 7); g.tube(V(0, -.42, 0), V(0, -.66, .02), .13, .15, FELT, 0, 7); g.ball(V(0, -.78, .03), V(.075, .12, .06), SKIN, 0, 7); for (let i of [-1, 0, 1]) g.tube(V(i*.04, -.84, .04), V(i*.06, -.99, .07), .022, .012, SKIN, 0, 4) }),
  leg: make(g => { g.tube(V(0, 0, 0), V(0, -.62, 0), .10, .075, FELT, 0, 7); g.tube(V(0, -.55, 0), V(0, -.86, 0), .11, .10, BOOT, 0, 7); g.ball(V(0, -.86, .09), V(.10, .08, .21), BOOT, 0, 8); g.tube(V(0, -.86, .26), V(0, -.72, .42), .06, .025, BOOT, 0, 6); g.ball(V(0, -.69, .43), V(.05, .05, .05), BRASS, 0, 7) })
}
const MAXE = 100, COL = [['#39492f', '#3d5236'], ['#3a4531', '#7c2620'], ['#4d4534', '#7a5a34'], ['#37434a', '#3d5a78'], ['#57312a', '#a59a84'], ['#2f3b28', '#5a1e1a']]
const M = {}; for (let [k, n] of [['body', 1], ['head', 1], ['hat', 1], ['arm', 2], ['leg', 2]]){ let m = M[k] = new THREE.InstancedMesh(PART[k], plain, MAXE*n); m.frustumCulled = false; m.count = 0; scene.add(m); m.setColorAt(0, new THREE.Color('#fff')) }
const m4 = new THREE.Matrix4, root = new THREE.Matrix4, loc = new THREE.Matrix4, eu = new THREE.Euler, qu = new THREE.Quaternion, col = new THREE.Color, one = V(1, 1, 1), tv = V(0, 0, 0)
const at = (m, px, py, pz, rx = 0, ry = 0, rz = 0, s = one) => m.compose(tv.set(px, py, pz), qu.setFromEuler(eu.set(rx, ry, rz, 'YXZ')), s)
function drawElves(eyes){
  let n = 0, na = 0
  for (let e of S.elves){
    if (n >= MAXE) break; let dead = e.st == 'dead', ph = Math.round(e.ph*2.6)/2.6, sw = Math.sin(ph), t = Math.round(S.t*9)/9, j = Math.sin(t*13 + e.wob*7)*.04, lean = .16 + .1*e.gait, roll = Math.sin(ph)*.10*(1 + e.gait), aL = -1.25 - .25*sw, aR = -1.05 + .25*sw, sp = .22, lL = sw*.6, lR = -sw*.6, y = e.y - Math.abs(Math.sin(ph))*.05, headX = -.05 + j, headZ = roll*1.8 + Math.sin(e.wob)*.25, hatUp = 0, sq = V(e.s, e.s, e.s)
    if (e.st == 'fall'){ let u = clamp(e.t*4.5, 0, 1), b = clamp((e.t - 1.2)*2.4, 0, 1); lean = mix(mix(.2, 1.5, u), .25, b); aL = aR = mix(-2.9, -1.2, b); y += .22*u*(1 - b) }
    else if (e.wrap > 0){ aL = aR = -.12; sp = .02; roll = Math.sin(t*22)*.16; lean = Math.sin(t*17)*.12; lL = lR = 0 }
    else if (e.stun > 0){ aL = aR = -2.45 + j*2; lean = -.22 + j; sp = -.32; headX = -.3 }
    else if (e.st == 'chew'){ lean = .75; aL = aR = -1.35; headX = .25 + Math.sin(t*26)*.16; headZ = Math.sin(t*19)*.2 }
    else if (e.st == 'bang'){ let h = Math.max(0, 1 - (e.nb || 0)*2.2); aL = -1.7 - h*.9; aR = -1.4 - Math.max(0, .6 - h)*1.1; lean = .2 + h*.12 }
    else if (e.st == 'pull'){ lean = -.2 + .16*Math.sin(t*9); aL = aR = -1.35 }
    else if (e.st == 'climb'){ aL = -2.7 + .5*Math.sin(t*8); aR = -2.7 - .5*Math.sin(t*8); lean = .15; lL = Math.sin(t*8)*.8 - .3; lR = -lL }
    else if (e.hot > 4) aL = -1.9 + j*4, headX = .3
    if (dead){ let u = clamp(e.t*3.2, 0, 1), k = 1 - .66*u*u; sq = V(e.s*(1 + .3*u), e.s*k, e.s*(1 + .3*u)); lean = .3*(1 - u); aL = mix(aL, -1.1, u); aR = mix(aR, -.3, u); sp = mix(.2, .9, u); lL = 1.4*u; lR = -1.2*u; hatUp = 1.7*u; y = e.y - .24*u*e.s; headX = .9*u }
    at(root, e.x, y, e.z, 0, e.a, 0, sq); root.multiply(at(loc, 0, .9, 0, lean, 0, roll)).multiply(at(loc, 0, -.9, 0))
    M.body.setMatrixAt(n, root); let [c0, c1] = COL[e.k]; M.body.setColorAt(n, col.set(c0).multiplyScalar((1.1 + e.tint*.8)*(dead ? 1.7 : 1))); m4.copy(root).multiply(at(loc, 0, 1.95, 0, headX, dead ? .8 : 0, headZ)).multiply(at(loc, 0, -1.95, 0)); M.head.setMatrixAt(n, m4); M.head.setColorAt(n, col.setScalar(.8 + e.gait*.35))
    if (!dead){ let sh = S.trip || !S.plug ? 1 : .8; for (let s of [-1, 1]){ tv.set(s*.11, 2.285, .27).applyMatrix4(m4); eyes.push([tv.x, tv.y, tv.z, [.62*sh, .52*sh, .20*sh], .03*e.s]) } }
    if (dead){ let u = clamp(e.t*3.2, 0, 1); at(m4, e.x, y + mix(2.36*e.s, 1.0*e.s, u*u), e.z, .16*u, e.a + e.wob*.1*u, (e.gait - .5)*.7*u, V(e.s, e.s, e.s)).multiply(at(loc, 0, -2.36, 0)) } M.hat.setMatrixAt(n, m4); M.hat.setColorAt(n, col.set(c1).multiplyScalar(1.1 + e.tint*.8))
    for (let s of [-1, 1]){ m4.copy(root).multiply(at(loc, s*.24, 1.82, 0, s < 0 ? aL : aR, 0, -s*-sp)); M.arm.setMatrixAt(na, m4); M.arm.setColorAt(na, col.set(c0).multiplyScalar(1 + e.tint*.4)); let L = s < 0 ? lL : lR; m4.copy(root).multiply(at(loc, s*.15, .92, 0, L - lean*.8, 0, 0)); if (dead && e.t > .25) at(m4, e.x, e.y + .16, e.z, -1.42, e.a + s*(.3 + e.gait*.3), 0, V(e.s, e.s, e.s)), m4.multiply(at(loc, s*.16, -.16, 0)); M.leg.setMatrixAt(na, m4); M.leg.setColorAt(na++, col.set(e.gait > .5 ? '#6d655a' : '#4d4a44')) }
    n++
  }
  for (let k in M){ M[k].count = k == 'arm' || k == 'leg' ? na : n; M[k].instanceMatrix.needsUpdate = true; if (M[k].instanceColor) M[k].instanceColor.needsUpdate = true }
}

// ---- the box, the outlet, stakes, wire, sockets and ash
scene.add(new THREE.Mesh(make(g => { let p = PANEL; g.box(p.x - .62, p.y - .9, p.z - .1, p.x + .62, p.y + .9, p.z + .22, C('#5d6266')); g.box(p.x - .54, p.y - .82, p.z + .22, p.x + .54, p.y + .82, p.z + .26, C('#686d71')); g.box(p.x + .34, p.y - .12, p.z + .26, p.x + .42, p.y + .12, p.z + .34, C('#2c2e30')); g.tube(V(p.x - .3, p.y + .9, p.z + .05), V(p.x - .3, p.y + 2.4, p.z + .05), .07, .07, C('#5d6266'), 0, 7); let o = OUTLET; g.box(o.x - .25, o.y - .32, o.z - .1, o.x + .25, o.y + .32, o.z + .16, C('#686d71')); g.box(o.x - .17, o.y - .24, o.z + .16, o.x + .17, o.y + .24, o.z + .18, C('#8a8780')) }, .05), plain))
const stakeM = new THREE.InstancedMesh(make(g => { g.tube(V(0, -.3, 0), V(0, 2.95, 0), .035, .03, C('#6d7174'), 0, 6); g.tube(V(0, 2.95, 0), V(.07, 3.05, 0), .03, .02, C('#6d7174'), 0, 5) }, .05), plain, 40), ashM = new THREE.InstancedMesh(new THREE.PlaneGeometry(.05, .03), new THREE.MeshBasicMaterial({color: '#8d8a84', side: THREE.DoubleSide}), 300), sockM = new THREE.InstancedMesh(new THREE.CylinderGeometry(.024, .03, .09, 5), new THREE.MeshBasicMaterial({color: '#1d3a28'}), 1100), glassM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 6), new THREE.MeshBasicMaterial({color: '#fff'}), 1100)
glassM.setColorAt(0, col); for (let m of [stakeM, ashM, sockM, glassM]) m.frustumCulled = false, m.count = 0, scene.add(m)
const MW = 1600, wireG = new THREE.BufferGeometry, wireP = new Float32Array(MW*12); wireG.setAttribute('position', new THREE.BufferAttribute(wireP, 3)); { let ix = []; for (let i = 0; i < MW; i++) ix.push(i*4, i*4 + 1, i*4 + 2, i*4 + 1, i*4 + 3, i*4 + 2); wireG.setIndex(ix) }
const wireM = new THREE.Mesh(wireG, new THREE.MeshBasicMaterial({color: '#20402d', side: THREE.DoubleSide})); wireM.frustumCulled = false; scene.add(wireM)
let nw = 0; const eye = V(0, 0, 0)
function wire(ax, ay, az, bx, by, bz, w = .016){ if (nw >= MW) return; let dx = bx - ax, dy = by - ay, dz = bz - az, ex = eye.x - ax, ey = eye.y - ay, ez = eye.z - az, cx = dy*ez - dz*ey, c2 = dz*ex - dx*ez, cz = dx*ey - dy*ex, l = Math.hypot(cx, c2, cz) || 1, k = Math.max(w, Math.hypot(ex, ey, ez)*.0009)/l; cx *= k; c2 *= k; cz *= k; wireP.set([ax - cx, ay - c2, az - cz, ax + cx, ay + c2, az + cz, bx - cx, by - c2, bz - cz, bx + cx, by + c2, bz + cz], nw++*12) }
function drawThings(){
  let L = [], dim = [], k = 0, ns = 0, na = 0, t = S.t; nw = 0; eye.copy(cam.position)
  let bulb = (x, y, z, T, i, on, sc = 1) => { let c = T.cols[i % T.cols.length], s = T.size*sc; if (k < 1100){ m4.makeRotationZ(Math.sin(i*7.1)*.5).scale(tv.set(sc, sc, sc)).setPosition(x, y - .03, z); sockM.setMatrixAt(k, m4); m4.makeScale(s*.55, s, s*.55).setPosition(x, y - .06 - s*.8, z); glassM.setMatrixAt(k, m4); glassM.setColorAt(k++, col.set(c).multiplyScalar(on ? 1 : .35)) } if (on) L.push([x, y - .06 - s*.8, z, c, s]) }
  // six bulbs share a lamp: round up with copies, and count only the real ones
  let fill = f => { let n = L.length % 6; while (dim.length < Math.floor(L.length/6)) dim.push(f); if (n){ while (L.length % 6) L.push(L.at(-1).slice()); dim.push(f*n/6) } }
  let blink = t % 2.2 < .3 || t % 2.2 > .42 && t % 2.2 < .55
  for (let s of S.strings){
    let T = TYPES[s.type], p = s.p, g = 0; for (let d of s.nodes) if (d.stake && !d.off && ns < 40){ m4.makeTranslation(d.pos.x, d.pos.y - 3, d.pos.z); stakeM.setMatrixAt(ns++, m4) }
    for (let i = 0; i < s.n - 1; i++){ if (s.cut[i]) continue; let a = i*3, on = s.lit[i] && s.lit[i + 1] && (s.type != 2 || blink) && !(S.short > 0 && vrnd() < .3) && !(S.heat > .3 && vrnd() < S.heat*.4); wire(p[a], p[a + 1], p[a + 2], p[a + 3], p[a + 4], p[a + 5]); let m = T.gap < 1 ? 2 : 1; for (let v = 0; v < m; v++){ let u = (v + .5)/m; bulb(mix(p[a], p[a + 3], u), mix(p[a + 1], p[a + 4], u), mix(p[a + 2], p[a + 5], u), T, g++, on) } }
    fill(T.lamp)
  }
  // the end in your hand, and the one you throw
  let up = V(0, 1, 0), f = cam.getWorldDirection(V(0, 0, 0)), r = f.clone().cross(up).normalize(), hand = cam.position.clone().addScaledVector(f, 1.5).addScaledVector(r, .55).addScaledVector(up, -.62 + Math.sin(me.walked*2)*.02), T = TYPES[S.cur ? S.cur.type : 1], live = S.plug && !S.trip
  if (S.cur){      // where it will hang if you click now; else the loose end in your hand
    let a = S.cur.nodes.at(-1).pos, g = target && !target.no && target.kind != 'done' ? target.pos : null, b = g || hand, d = a.distanceTo(b), n = Math.max(3, Math.min(24, Math.round(d/1.2))), on = S.cur.lit.at(-1), was = a, sag = Math.min(1.2, d*.09)
    for (let i = 1; i <= n; i++){ let u = i/n, q = a.clone().lerp(b, u); q.y -= sag*4*u*(1 - u); let h = floor(q.x, q.z) + .06; if (q.y < h) q.y = h; wire(was.x, was.y, was.z, q.x, q.y, q.z); if (g ? i < n : d - u*d > 1.2) bulb(q.x, q.y, q.z, T, i, on && (!g || t % .5 < .34)); was = q } fill(T.lamp*.5)
    if (g){ wire(g.x, g.y, g.z, hand.x, hand.y, hand.z, .008); if (target.stake && ns < 40){ m4.makeTranslation(g.x, g.y - 3, g.z); stakeM.setMatrixAt(ns++, m4) } }
  }
  else if (S.charge >= 1){ let was = null, n = 9; for (let i = 0; i <= n; i++){ let a = i/n*5.4 + .5, sw = Math.sin(S.t*2.1 + i*.4)*.02 + me.vr*.02, q = hand.clone().addScaledVector(r, Math.sin(a)*.17 + sw).addScaledVector(up, Math.cos(a)*.24 - .16).addScaledVector(f, i*.012); if (was) wire(was.x, was.y, was.z, q.x, q.y, q.z, .006); if (i % 2) bulb(q.x, q.y, q.z, TYPES[1], i, live, .28); was = q } fill(.35) }
  for (let b of S.bolas){ let was = null; for (let i = 0; i < 12; i++){ let a, q; if (b.hit){ a = i/12*14; q = V(b.x + Math.sin(a)*.42, b.y - .75 + i*.12, b.z + Math.cos(a)*.42) } else { a = b.t*17; let u = (i/11 - .5)*2.2; q = V(b.x + Math.cos(a)*u*b.rx, b.y + Math.sin(a)*u*.7 + .3, b.z + Math.cos(a)*u*b.rz) } if (was) wire(was.x, was.y, was.z, q.x, q.y, q.z); bulb(q.x, q.y, q.z, TYPES[1], i, live); was = q } }
  for (let b of bits) if (b.hot) L.push([b.x, b.y, b.z, b.hot == 1 ? '#ffe2a0' : '#ff7a2a', b.hot == 1 ? .02 : .014]); else if (na < 300){ m4.makeRotationFromEuler(eu.set(b.a + b.t*3, b.a, b.t*2)).setPosition(b.x, b.y, b.z); ashM.setMatrixAt(na++, m4) }
  while (L.length % 6) L.push(L.at(-1).slice()); let lamps = L.length/6
  if (S.trip) { if (t % 1 < .5) L.push([PANEL.x + .1, PANEL.y + .55, PANEL.z + .3, '#ff2010', .05]) } else L.push([PANEL.x + .1, PANEL.y + .55, PANEL.z + .3, S.load > LIMIT && S.wave >= AMPS ? '#ffb000' : '#20c040', .02])
  if (!S.plug && t % 1 < .5) L.push([OUTLET.x, OUTLET.y + .4, OUTLET.z + .2, '#ff2010', .03])
  if (live) L.push([314.6, 10.9, -2.6, '#ffdc9c', .12])
  for (let [s, i] of broken()) L.push([s.p[i*3], s.p[i*3 + 1] + .25, s.p[i*3 + 2], t % .7 < .4 ? '#ff2010' : '#601008', .09])
  drawElves(L); marks(L); look.bulbs(L, {moving: true}); let own = look.V.lamps = look.V.lamps.slice(0, lamps); own.forEach((l, i) => l.power *= dim[i] ?? 1)      // eyes shine but light nothing
  if (live) own.push({at: look.toWalk([314.6, 10.9, -2.2]), rgb: [1, .8, .5], power: 11, reach: 20, size: 0, down: false})
  if (S.trip) own.push({at: look.toWalk([PANEL.x, PANEL.y + .6, PANEL.z + 1]), rgb: [1, .1, .05], power: t % 1 < .5 ? 1.6 : 0, reach: 9, size: 0, down: false})
  sockM.count = glassM.count = k; stakeM.count = ns; ashM.count = na; wireG.setDrawRange(0, nw*6); wireG.attributes.position.needsUpdate = true; for (let m of [sockM, glassM, stakeM, ashM]) m.instanceMatrix.needsUpdate = true; glassM.instanceColor.needsUpdate = true
}

// on the ground: red dots walk every open way in, right up to the house; a shut one stops, pale, at the string. A gold line lies under each string that stops them
function marks(L){
  if (S.mode == 'lost' || S.mode == 'dawn' || S.trip || !S.plug) return; let calm = S.mode == 'prep', seen = new Set, ways = Object.keys(S.tracks).filter(k => S.teach < 5 ? S.teach < 3 ? k == 'A' : k != 'C' : true)
  for (let k of ways) for (let T of S.tracks[k].slice(0, S.teach < 5 ? 1 : 2)) for (let i = 0; i < T.o.length; i++){ let f = (i - S.t*5) % 3; if (f < 0) f += 3; if (f >= 1) continue; let [x, z] = T.o[i]; if (z > 40 && calm && i % 8 > 3) continue; let c = cell(x, z)*2 + (T.shut ? 1 : 0); if (seen.has(c)) continue; seen.add(c); let v = calm ? 1 : .45; L.push([x, floor(x, z) + .1, z, T.shut ? [.25*v, .32*v, .3*v] : [1.3*v, .10*v, .04*v], T.shut ? .05 : .085]) }
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (BAR[j*NX + i] && !wall[j*NX + i]) for (let q of [.25, .75]) L.push([X0 + i + q, cy[j*NX + i] + .06, Z0 + j + .5, [.95, .62, .16], .035])
}

// ---- you
const me = {x: 319, z: 19, y: 0, yaw: .1, pitch: 0, daze: 0, dip: 0, vx: 0, vz: 0, vr: 0, walked: 0, foot: 0}, keys = {}, pad = [0, 0]; let tool = 1, started = false, using = 0, sayT = 0, target = null, locked = false
let said = ''; const say = (s, t = 3) => { if (quiet) return; said = s; sayT = t }
const REACH = 18, mouse = [0, 0]      // mouse: where on the picture you point, the middle when the mouse is captured
const HOUSES = [BOX[0], BOX[1], BOX[7], BOX[8]], hidden = (o, p) => { let L = o.distanceTo(p), v = V(0, 0, 0); for (let t = 1; t < L - 1.4; t += .5){ v.lerpVectors(o, p, t/L); if (HOUSES.some(b => v.x > b[0] && v.x < b[1] && v.z > b[2] && v.z < b[3])) return true } return false }
const plant = (x, z) => z < 34.4 && z > Z0 + 2 && !onPorch(x, z) && !onSteps(x, z) && !solid(x, z, .1)
// what a click would do here: always the nearest sensible thing to where you point, or {no: why not}
function aim(){
  let o = cam.position, d = V(mouse[0], mouse[1], .5).unproject(cam).sub(o).normalize(), best = null, b = 1, v = V(0, 0, 0), wide = TOUCH ? .4 : .32, last = S.cur?.nodes.at(-1).pos, ring = tool != 3 && guide()?.[1]
  let tryAt = (p, w, node, far = REACH) => { v.copy(p).sub(o); let L = v.length(), al = v.dot(d); if (L > far || al < L*.5) return; let off = Math.sqrt(Math.max(0, L*L - al*al))/al; let k = (off/w + L*.004)*(ring && ring.distanceTo(p) < .7 ? .35 : 1); if (off < w && k < b && !hidden(o, p)) b = k, best = {pos: p.clone(), ...node} }
  if (tool == 3){ for (let s of S.strings) for (let i = 0; i < s.n; i++) tryAt(v.fromArray(s.p, i*3).clone(), .2, {string: s}); return best || {no: 'Point at a string to take it down'} }
  if (!S.cur){      // a string starts where there is current, so it lights as you go
    if (TYPES.every((_, i) => usable(i) < 3)) return {no: 'No string left. Take some down to use it again'}
    tryAt(OUTLET.clone().add(V(0, 0, .2)), wide, {kind: 'outlet'}); for (let s of S.strings) for (let i = 0; i < s.n; i++) if (s.lit[i]) tryAt(v.fromArray(s.p, i*3).clone(), wide*.7, {kind: 'join', to: s, j: i})
    return best || {no: 'Start at the outlet or on any lit string'}
  }
  let L = p => last.distanceTo(p)*1.035 + .12, left = usable(S.cur.type), ok = q => L(q.pos) > left + .01 ? {...q, no: `Too far: ${Math.ceil(L(q.pos) - left)} ft more than you have left`} : q
  if (S.cur.nodes.length > 1){ tryAt(last, .06, {kind: 'done'}, 30); if (best) return best }
  let g = null; for (let t = 1.5; t < 26 && !g; t += .15){ let x = o.x + d.x*t, y = o.y + d.y*t, z = o.z + d.z*t; if (y < floor(x, z) || solid(x, z, 0, y - .7)) g = [x, z, t, y < floor(x, z) + .3] }
  for (let c of TRUNK){ let ox = o.x - c[0], oz = o.z - c[1], a = d.x*d.x + d.z*d.z, r = c[2] + Math.min(.5, .03*Math.hypot(ox, oz)), h = ox*d.x + oz*d.z, k = h*h - a*(ox*ox + oz*oz - r*r); if (k < 0) continue; let t = (-h - Math.sqrt(k))/a, y = o.y + d.y*t; if (t > 0 && t < REACH && y > ground(c[0], c[1]) + .3 && !hidden(o, V(o.x + d.x*t, y, o.z + d.z*t))){ let n = Math.hypot(ox, oz); return ok({pos: V(c[0] + ox/n*(c[2] + .06), Math.min(y, 14), c[1] + oz/n*(c[2] + .06)), kind: 'clip'}) } }
  let lawn = g && g[3] && g[2] < REACH && plant(g[0], g[1]); for (let p of CLIPS) if (last.distanceTo(p) > .8) tryAt(p, lawn ? .09 : wide, {kind: 'clip'}); if (best) return ok(best)
  // open lawn: a stake. Pointing past it, or at something with no hook, puts one as far out that way as will do
  if (stakesLeft() < 1) return {no: 'No stakes left. Use a rail, a gutter or a tree'}
  let h = Math.hypot(d.x, d.z) || 1, far = Math.min(g ? g[2]*h : 12, lawn ? REACH : 12); for (let t = far; t > 2.5; t -= .5){ let x = o.x + d.x/h*t, z = o.z + d.z/h*t; if (!plant(x, z)) continue; if (Math.hypot(x - last.x, z - last.z) < 1.6) return S.cur.nodes.length > 1 ? {pos: last.clone(), kind: 'done'} : {no: 'Closer than that and it can’t hang. Walk on a little'}; return ok({pos: V(x, ground(x, z) + 3, z), kind: 'clip', stake: true}) }
  return {no: o.z > 38 ? 'You can’t put a stake in the road' : 'Nothing to hang it on there. Try a rail, a gutter, a tree or the lawn'}
}
function elfAhead(){ let o = cam.position, d = cam.getWorldDirection(V(0, 0, 0)), b = .13, r = null; for (let e of S.elves) if (alive(e) && e.wrap <= 0){ let v = V(e.x, e.y + 1.4, e.z).sub(o), al = v.dot(d); if (al < 1 || al > 34) continue; let off = Math.sqrt(Math.max(0, v.lengthSq() - al*al))/al; if (off < Math.max(b, 1.1/al)) b = off, r = {e, d: al} } return r }
function toss(){
  if (!S.plug || S.trip){ say('Your string is dead too', 2); return } if (S.charge < 1){ say('Untangling the next one', 1.4); return }
  S.charge--; let hit = elfAhead(), o = cam.position, d = cam.getWorldDirection(V(0, 0, 0)), v = 34; if (hit){ let e = hit.e, t = Math.hypot(e.x - o.x, e.z - o.z)/30; d = V((e.x - o.x)/t, (e.y + 1.4 - o.y + .3)/t + 13*t, (e.z - o.z)/t); v = 1 } S.bolas.push({x: o.x + Math.cos(me.yaw)*.4, y: o.y - .3, z: o.z + Math.sin(me.yaw)*.4, vx: d.x*v, vy: d.y*v + (hit ? 0 : 5), vz: d.z*v, t: 0, rx: Math.cos(me.yaw), rz: Math.sin(me.yaw)}); snd.toss()
}
function tieOff(){ let s = S.cur; S.cur = null; if (!s) return; if (s.nodes.length < 2) S.strings.splice(S.strings.indexOf(s), 1); S.dirty = true }
function undo(){ let s = S.cur; if (!s) return; S.strings.splice(S.strings.indexOf(s), 1); S.cur = null; S.dirty = true; snd.pop(); if (s.nodes.length > 1){ let n = new Str(s.type); s.nodes.slice(0, -1).forEach(d => n.add(d)); S.strings.push(S.cur = n) } }
const broken = () => S.strings.flatMap(s => s.cut.flatMap((c, i) => c ? [[s, i]] : []).concat(s.nodes.filter(d => d.off).map(d => [s, d.i])))
// the one thing to do next, and where
function guide(){
  if (S.mode != 'prep' && S.mode != 'wave' || !started) return null; let tap = TOUCH ? 'Tap' : 'Click', d = p => Math.hypot(p.x - me.x, p.z - me.z), hold = TOUCH ? 'hold “use”' : 'hold E'
  if (S.trip) return [`All the lights are out. Go to the box and ${hold}`, PANEL]; if (!S.plug) return [`The plug is out. Go to the outlet and ${hold}`, OUTLET]
  let e = S.charge >= 1 && S.elves.filter(e => alive(e) && e.st == 'bang' && e.wrap <= 0).sort((a, b) => d(a) - d(b))[0]; if (e) return [`An elf is at the ${e.z > .8 || e.x > 322 ? 'window' : 'door'}. ${tap} it to throw lights at it`, V(e.x, e.y + 1.4, e.z)]
  let B = broken().map(([s, i]) => V(...s.p.subarray(i*3, i*3 + 3))).sort((a, b) => d(a) - d(b)); if (B.length) return [`A string is broken, and dark past the break. Go to the red light and ${hold}`, B[0]]
  let k = [...(S.teach < 5 ? S.teach < 3 ? 'A' : 'AB' : ways())].find(k => !shut(k)); if (!k) return S.teach < 5 || S.mode == 'wave' ? null : ['Every way in is shut. Add a second string where you like,\nor “bring it on”' + (TOUCH ? '' : ' (Enter)'), null]
  let P = SPOT[k], at = p => S.cur.nodes.some(d => Math.hypot(d.pos.x - p.x, d.pos.z - p.z) < .7), why = S.teach < 3 ? 'An elf is coming up the steps.' : S.teach < 5 ? 'Another wants to climb the porch wall.' : `Open: ${NAME[k]}.`
  if (S.cur){ let f = S.cur.nodes[0], i = f.kind == 'join' && f.pos.distanceTo(P[0]) < 4 ? 1 : 0; while (i < P.length && at(P[i])) i++; return i < P.length ? [`${why}\n${tap} the ring to run the string there`, P[i]] : [`${why}\nRun the string across the red dots`, null] }
  let b = 1e9, q = OUTLET; for (let s of S.strings) for (let i = 0; i < s.n; i++) if (s.lit[i]){ let v = V(...s.p.subarray(i*3, i*3 + 3)), e = v.distanceTo(P[0]); if (e < b) b = e, q = v } return [`${why}\n${tap} the ring to start a string`, q]
}
let actAt = 0, flash = 0
const no = t => { flash = 1.6; flashed = t; if (!quiet) grit(null, 500, .03, .25, 0, 2) }; let flashed = ''
function act(){
  if (!started) return; if (S.mode == 'lost' || S.mode == 'dawn'){ if (S.t - S.endAt > 1.5) restart(); return }
  target = aim(); let e = S.mode == 'wave' && !S.cur && tool != 3 && elfAhead(); if (e && (target.no || e.d < 14 || e.e.st == 'bang')) return toss(); if (target.no) return S.mode == 'wave' && !S.cur && tool != 3 ? toss() : no(target.no)
  if (tool == 3){ let s = target.string; S.strings.splice(S.strings.indexOf(s), 1); if (S.cur == s) S.cur = null; S.dirty = true; snd.pop(s.nodes[0].pos); return }
  let {pos, kind, to, j, stake} = target
  if (kind == 'done'){ if (performance.now() - actAt < 450) return; tieOff(); snd.plug(); return } actAt = performance.now()
  if (!S.cur){ if (usable(tool) < 3){ let i = TYPES.findIndex((_, i) => usable(i) >= 3); pick(i) } S.cur = new Str(tool); S.cur.add({pos, kind, to, j}); S.strings.push(S.cur); snd.clip(); snd.plug(); return }
  S.cur.add({pos, kind, stake}); snd.clip(); if (usable(S.cur.type) < 1.5) tieOff(), no('That’s all of that string')
}
function mendable(){ let b = 10, r = null; for (let s of S.strings){ for (let i = 0; i < s.n - 1; i++) if (s.cut[i]) for (let k of [i, i + 1]){ let d = Math.hypot(s.p[k*3] - me.x, s.p[k*3 + 2] - me.z); if (d < b) b = d, r = {s, i} } for (let d of s.nodes) if (d.off){ let q = Math.hypot(d.pos.x - me.x, d.pos.z - me.z); if (q < b) b = q, r = {s, d} } } return r }
function useWhat(){ let d = p => Math.hypot(p.x - me.x, p.z - me.z); if (S.trip && d(PANEL) < 6.5) return ['hold to reset the breaker', 1.1]; if (!S.plug && S.mode != 'lost' && d(OUTLET) < 6) return ['plug it back in', .5]; if (S.mode != 'lost' && mendable()) return ['hold to mend the string', .7]; if (S.cur) return ['done with this string', 0]; return null }
const quick = () => { let u = useWhat(); if (started && u && !u[1]) usedUp = true, used() }
function used(){ if (S.trip && Math.hypot(PANEL.x - me.x, PANEL.z - me.z) < 6.5){ S.trip = false; S.heat = 0; S.short = 0; S.dirty = true; snd.reset(); if (S.amps > LIMIT && S.wave >= AMPS) say('Still over 15 amps', 3) } else if (!S.plug && Math.hypot(OUTLET.x - me.x, OUTLET.z - me.z) < 6){ S.plug = true; S.dirty = true; snd.plug() } else { let m = mendable(); if (m) mend(m), snd.clip(); else tieOff() } }
function mend({s, i, d}){ if (d){ d.off = false; s.pins.set(d.i, {v: d.pos.clone(), hold: d.stake ? 2 : 3.4, stake: d.stake, node: d}) } else { s.cut[i] = 0; let a = i*3; for (let k = 0; k < 3; k++) if (!s.pins.has(i + 1)) s.p[a + 3 + k] = s.q[a + 3 + k] = s.p[a + k]; } s.hits = {}; s.awake = 3; S.dirty = true }
function restart(){ fresh(); wasDark = null; toOutlet(); bits.length = 0; look.mood('outage'); Object.assign(look.air, NIGHT); prune(); say('') }
// the four yews round the steps are left out: they hide the way in
function prune(){ look.V.plantsOff = {skip: t => t.p && /^1120-yew/.test(t.p.id)}; look.V.dirty() }
// in the hand from the start: the big bulbs, plugged in
function toOutlet(){ Object.assign(me, {x: 330.4, z: 11.4, y: floor(330.4, 11.4), yaw: innerWidth < innerHeight ? -.95 : -1.22, pitch: -.2, vx: 0, vz: 0, daze: 0}); if (tool != 1) pick(1); S.cur = new Str(1); S.cur.add({pos: OUTLET.clone().add(V(0, 0, .2)), kind: 'outlet'}); S.strings.push(S.cur); teach(); power(); fields() }

let W = 0, H = 0
function walk(dt){
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) - pad[1], q = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0) + pad[0], l = Math.hypot(f, q); if (l > 1) f /= l, q /= l; me.vr += ((q || 0) - me.vr)*dt*5
  let leafy = (x, z) => me.y < 3 && LEAVES.some(c => (x - c[0])**2 + (z - c[1])**2 < c[2]**2), v = keys.ShiftLeft || keys.ShiftRight || Math.hypot(...pad) > .85 ? 13 : 8.5, grab = 0; if (me.daze > 0){ me.daze -= dt; v *= .12 } me.dip = Math.max(0, me.dip - dt*1.6); for (let e of S.elves) if (alive(e) && e.stun <= 0 && e.wrap <= 0 && Math.hypot(e.x - me.x, e.z - me.z) < 1.7 && Math.abs(e.y - me.y) < 2) grab++; if (grab) v *= .4
  me.yaw += ((keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0))*2*dt; let s = Math.sin(me.yaw), c = Math.cos(me.yaw), k = 1 - Math.exp(-dt*(me.daze > 0 ? 3 : 11)); me.vx += ((s*f + c*q)*v - me.vx)*k; me.vz += ((-c*f + s*q)*v - me.vz)*k
  let x = clamp(me.x + me.vx*dt, X0 + 6, X0 + NX - 6), z = clamp(me.z + me.vz*dt, Z0 + 2, 62), stuck = solid(me.x, me.z, .5, me.y), under = leafy(me.x, me.z), ok = (x, z) => (stuck || !solid(x, z, .5, me.y)) && (under || !leafy(x, z)) && floor(x, z) - me.y < 1.3, was = [me.x, me.z]
  if (ok(x, z)) me.x = x, me.z = z; else { let D = Math.hypot(me.vx, me.vz)*dt, a = Math.atan2(me.vx, me.vz); for (let t of [.4, -.4, .8, -.8, 1.2, -1.2]){ let X = was[0] + Math.sin(a + t)*D*Math.cos(t), Z = was[1] + Math.cos(a + t)*D*Math.cos(t); if (ok(X, Z)){ me.x = X; me.z = Z; break } } }
  let y = floor(me.x, me.z); me.y += (y - me.y)*Math.min(1, dt*(y > me.y ? 13 : 9)); me.walked += Math.hypot(me.vx, me.vz)*dt; if (me.walked - me.foot > 3){ me.foot = me.walked; snd.step(me.x > 320 && me.x < 327 && me.z > 2 && me.z < 14 || onPorch(me.x, me.z) || me.z > 35) }
}
const barEls = ['wave', 'time', 'amps', 'door'].map(k => { let d = document.createElement('div'), s = document.createElement('small'), b = document.createElement('span'); s.textContent = k; d.append(s, b); $('#bar').append(d); return [d, s, b] }), put = (el, s) => { if (el.textContent !== s) el.textContent = s }
const button = (box, label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = inner; b.onclick = () => { wakeSound(); f(); b.blur() }; box.append(b); return b }
const goB = button($('#top'), 'start the wave', 'bring it on', () => { started = true; startWave() }), sndB = button($('#top'), 'sound', '', () => { muted = !muted; try { localStorage['christmas-elves-mute'] = muted ? 1 : '' } catch (e){} drawSnd() }); goB.id = 'go'
const drawSnd = () => sndB.innerHTML = `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path fill='currentColor' d='M4 9h4l5-4v14l-5-4H4z'/>${muted ? "<path d='M16.5 9.5l5 5M21.5 9.5l-5 5'/>" : "<path d='M16 9q2 3 0 6M18.5 6.500q4 5.500 0 11'/>"}</svg>`; drawSnd(); sndB.style.width = '44px'
const toolB = [...TYPES.map((T, i) => button($('#tools'), T.k, `<b></b><span>${T.k}: ${T.say.replace(' them', '')}</span>`, () => pick(i))), button($('#tools'), 'take down', '<b>4</b><span>take down</span>', () => pick(3))]
function pick(i){ if (S.cur && S.cur.type == i && tool == i) return undo(); if (S.cur && S.cur.type != i) tieOff(); tool = i; toolB.forEach((b, k) => b.setAttribute('aria-pressed', k == i)) }
function hud(){
  let wave = S.mode == 'wave', n = S.queue.length + S.elves.filter(alive).length, t = Math.max(0, Math.ceil(S.left)); put(barEls[0][2], `${Math.min(6, S.wave + 1)} of 6`); put(barEls[1][1], wave ? 'elves' : 'time'); put(barEls[1][2], wave ? '' + n : S.mode == 'prep' ? S.left > 1e8 ? '–' : `${t/60 | 0}:${String(t % 60).padStart(2, 0)}` : '–')
  let a = S.trip ? 'tripped' : !S.plug ? 'no plug' : `${(S.load || 0).toFixed(1)}/15`; if (S.wave < AMPS && !S.trip && S.plug) a = '–'; put(barEls[2][2], a); barEls[2][0].className = S.trip || !S.plug || S.load > LIMIT && S.wave >= AMPS ? 'bad' : ''; put(barEls[3][2], `${Math.max(0, Math.ceil(S.door))}`); barEls[3][0].className = S.door < 35 ? 'bad' : ''
  goB.disabled = S.mode != 'prep'; TYPES.forEach((T, i) => { put(toolB[i].firstChild, S.stock[i] ? `${Math.max(0, Math.floor(usable(i)))} ft` : 'later'); toolB[i].style.opacity = S.stock[i] ? 1 : .45 })
  let G = guide(), g = $('#goal'); put($('#say'), sayT > 0 ? said : G ? G[0] : ''); let q0 = G?.[1]?.clone().project(cam), on = !!q0, off = on && (q0.z > 1 || Math.abs(q0.x) > .94 || Math.abs(q0.y) > .8); if (off && q0.z > 1){ let a = Math.atan2(G[1].x - me.x, -(G[1].z - me.z)) - me.yaw; q0.set(Math.sin(a) > 0 ? 1 : -1, 0, 0) }
  g.style.opacity = on ? 1 : 0; if (on) g.style.transform = `translate(${(clamp(q0.x, -.9, .9) + 1)/2*W}px,${(1 - clamp(q0.y, -.55, .5))/2*H}px) scale(${1 + .12*Math.sin(S.t*6)})`; put(g, off ? q0.x < 0 ? '‹' : '›' : '')
  let e = wave && !S.cur && tool != 3 && elfAhead(), u = useWhat(), tap = TOUCH ? 'Tap' : 'Click', T = target = started && (S.mode == 'prep' || wave) ? aim() : null; if (e && T && !T.no && e.d >= 14) e = null; let q = e ? V(e.e.x, e.e.y + 1.5, e.e.z) : T?.pos, bad = !e && T?.no
  let left = T && S.cur && !bad ? Math.max(0, Math.floor(usable(S.cur.type) - S.cur.nodes.at(-1).pos.distanceTo(T.pos))) : 0, high = T && !bad && S.cur && T.kind == 'clip' && T.pos.y - floor(T.pos.x, T.pos.z) > 8
  let line = !T ? '' : flash > 0 ? flashed : e ? `${tap}: throw a string at it` : bad ? T.no : T.string ? `${tap}: take this string down` : T.kind == 'done' ? `${tap} again: done with this string` : !S.cur ? `${tap}: start a string here` : `${tap}: ${T.stake ? 'put a stake here' : 'hang it here'}, ${left} ft left${high ? '. High: they’ll walk under' : ''}`
  put($('#near'), `${line}\n${u ? `${TOUCH ? '“Use”' : 'E'}: ${u[0]}${S.cur && !u[1] ? TOUCH ? '' : ' · Right click: undo' : ''}` : ''}`); $('#near').className = flash > 0 ? 'no' : ''
  let r = $('#ring'); if (q){ q = q.clone().project(cam); r.style.transform = `translate(${(q.x + 1)/2*W}px,${(1 - q.y)/2*H}px)` } r.style.opacity = q ? 1 : 0; r.style.borderColor = e ? S.charge >= 1 && S.plug && !S.trip ? '#ff6a3a' : '#777' : bad ? '#ff4030' : '#fff'; $('#dot').style.opacity = locked || TOUCH || window.__nolock ? .8 : 0
  put($('#act'), e ? 'throw' : tool == 3 ? 'take' : T?.kind == 'done' ? 'done' : !S.cur ? 'start' : 'hang'); put($('#use'), S.cur && u && !u[1] ? 'done' : 'use')
}

// ---- hands
const begin = () => { wakeSound(); if (!started){ started = true; sayT = 0 } }
canvas.addEventListener('pointerdown', e => { let first = !started; begin(); if (first && e.pointerType != 'mouse') looks.set(e.pointerId, [e.clientX, e.clientY]); if (e.pointerType == 'mouse'){ if (!locked && canvas.requestPointerLock && !window.__nolock){ try { canvas.requestPointerLock()?.catch?.(() => {}) } catch (e){} } if (e.button == 2) S.cur ? undo() : toss(); else if (locked) mouse[0] = mouse[1] = 0, act(); else drag = [e.clientX, e.clientY, first ? 99 : 0]; return } looks.set(e.pointerId, [e.clientX, e.clientY]); looks.tap = first ? null : [e.clientX, e.clientY, performance.now()]; if (S.mode == 'lost' || S.mode == 'dawn') act() })
let drag = null; const looks = new Map; document.addEventListener('pointerlockchange', () => locked = document.pointerLockElement == canvas); canvas.oncontextmenu = e => e.preventDefault()
const turn = (dx, dy, k) => { me.yaw += dx*k; me.pitch = clamp(me.pitch - dy*k, -1.35, 1.35) }
const point = (x, y) => { mouse[0] = x/innerWidth*2 - 1; mouse[1] = 1 - y/innerHeight*2 }
addEventListener('pointermove', e => { if (locked) mouse[0] = mouse[1] = 0; else if (e.pointerType == 'mouse') point(e.clientX, e.clientY); if (locked) turn(clamp(e.movementX, -180, 180), clamp(e.movementY, -180, 180), .0022); else if (drag){ turn(e.clientX - drag[0], e.clientY - drag[1], .0045); drag[2] += Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]); drag[0] = e.clientX; drag[1] = e.clientY } else if (looks.has(e.pointerId)){ let p = looks.get(e.pointerId); turn(e.clientX - p[0], e.clientY - p[1], .0062); p[0] = e.clientX; p[1] = e.clientY } })
// a tap on the picture hangs it right there
addEventListener('pointerup', e => { if (drag && !locked && drag[2] < 14 && e.button == 0) act(); drag = null; let p = looks.tap; if (p && looks.has(e.pointerId) && performance.now() - p[2] < 350 && Math.hypot(e.clientX - p[0], e.clientY - p[1]) < 14){ point(e.clientX, e.clientY); act(); mouse[0] = mouse[1] = 0 } looks.delete(e.pointerId) }); addEventListener('pointercancel', e => { drag = null; looks.delete(e.pointerId) })
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; if (!e.repeat){ if (/^Digit[1-4]$/.test(e.code)) pick(e.code[5] - 1); if (e.code == 'KeyF') begin(), toss(); if (e.code == 'KeyE') quick(); if (e.code == 'KeyQ' || e.code == 'Backspace') undo(); if (e.code == 'Enter') begin(), startWave(); if (e.code == 'Space') begin(), act() } if (/^(Key[WASDE]|Arrow|Space|Shift|Enter)/.test(e.code)){ begin(); keys[e.code] = 1; e.preventDefault() } }); addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (let k in keys) keys[k] = 0 })
{ let p = $('#pad'), id = null, mv = e => { let r = p.getBoundingClientRect(), x = (e.clientX - r.left)/r.width*2 - 1, y = (e.clientY - r.top)/r.height*2 - 1, l = Math.max(1, Math.hypot(x, y)*1.05); pad[0] = x/l; pad[1] = y/l; p.firstChild.style.transform = `translate(${pad[0]*37}px,${pad[1]*37}px)` }; p.onpointerdown = e => { begin(); id = e.pointerId; p.setPointerCapture(id); mv(e) }; p.onpointermove = e => { if (e.pointerId == id) mv(e) }; p.onpointerup = p.onpointercancel = () => { id = null; pad[0] = pad[1] = 0; p.firstChild.style.transform = '' }
  $('#act').onpointerdown = e => { begin(); act() }; let u = $('#use'); u.onpointerdown = e => { begin(); u.setPointerCapture(e.pointerId); quick(); keys.KeyE = 1 }; u.onpointerup = u.onpointercancel = () => keys.KeyE = 0 }

// ---- frame
let last = performance.now(), acc = 0, dawn = 0, cost = [0, 0]
function frame(now){
  requestAnimationFrame(frame); let dt = clamp((now - last)/1000, .001, .12); last = now; let t0 = performance.now()
  if (W != innerWidth || H != innerHeight){ W = innerWidth; H = innerHeight; cam.aspect = W/H; cam.fov = W < H ? 78 : 60; cam.updateProjectionMatrix() }
  if (started && look.ready && !held){
    if (S.mode != 'lost') walk(dt); acc += dt; while (acc > 1/30){ acc -= 1/30; step(1/30) }
    let u = useWhat(); if (me.daze > 0) using = 0; if (keys.KeyE && u && !usedUp){ using += dt; if (using >= u[1]) using = 0, usedUp = true, used() } else if (!keys.KeyE) using = 0, usedUp = false
  }
  for (let b of bits){ b.t += dt; if (b.hot == 1) b.vy -= 22*dt; b.x += b.vx*dt; b.y += b.vy*dt; b.z += b.vz*dt } for (let i = bits.length; i--;) if (bits[i].t > bits[i].life) bits.splice(i, 1)
  if (sayT > 0 && sayT < 1e8) sayT -= dt; if (flash > 0) flash -= dt
  if (S.mode == 'dawn') daybreak(clamp((S.t - S.endAt)/9, 0, 1)); else if (S.mode != 'lost') dark(S.trip || !S.plug)
  cam.position.set(me.x, me.y + 5.35 + Math.sin(me.walked*2.1)*.035 - Math.sin(me.dip*Math.PI)*.8, me.z); cam.rotation.set(me.pitch, -me.yaw, 0); cam.updateMatrixWorld()
  drawThings(); hud(); cost[0] += performance.now() - t0; cost[1]++; look.frame(cam, true)
  if (look.ready && !frame.said){ frame.said = 1; say(`Zombie elves want in. They can’t cross a lit string.\n${TOUCH ? 'Tap' : 'Click'} to start`, 1e9) }
}
let usedUp = false, held = false
fresh(); pick(1); toOutlet(); requestAnimationFrame(frame)

// ---- for the tests: a player who isn't there, or one with a plan
const N = (x, y, z, o = {}) => ({pos: V(x, y, z), kind: 'clip', ...o}), stake = (x, z) => N(x, ground(x, z) + 3, z, {stake: true}), plugN = () => ({pos: OUTLET.clone().add(V(0, 0, .2)), kind: 'outlet'})
// walk: ft a second; hand: seconds to aim and clip; see: seconds to notice trouble; aimed: share of throws that hit
function sim(plan, {seed = 1, walk = 7, hand = 1.6, see = 2.5, aimed = .6, throws = true, fix = true, idle = false} = {}){
  let keep = S, was = {...me}; quiet = true; fresh(seed); S.teach = 9; S.left = 40; let log = [], jobs = [], tags = {}, b = {x: 326, z: 7, busy: 0, seen: 0, cur: null}, late = 0
  let owed = t => jobs.reduce((a, j) => a + (j.type == t ? j.L : 0), 0) + (b.cur?.type == t ? b.cur.L - b.cur.s.len : 0), usableB = t => usable(t) - owed(t), all = () => S.strings.reduce((a, s) => a + s.len*TYPES[s.type].amp, 0) + jobs.reduce((a, j) => a + j.L*TYPES[j.type].amp, 0)
  let hang = (type, nodes, tag) => { let L = 0; for (let i = 1; i < nodes.length; i++) L += nodes[i].pos.distanceTo(nodes[i - 1].pos)*1.035 + .12; if (L > usableB(type) || nodes.filter(d => d.stake).length > stakesLeft() - jobs.reduce((a, j) => a + j.nodes.filter(d => d.stake).length, 0)) return false; jobs.push({type, nodes: nodes.slice(), L, tag}); return true }
  let goTo = (p, extra) => { let d = Math.max(0, Math.hypot(p.x - b.x, p.z - b.z) - 5); if (d){ let k = d/Math.hypot(p.x - b.x, p.z - b.z); b.x += (p.x - b.x)*k; b.z += (p.z - b.z)*k; b.z = Math.max(b.z, 4.8) } b.busy = d/walk + extra }
  let bot = dt => {
    if (idle) return; me.x = b.x; me.z = b.z; me.y = floor(b.x, b.z); if (S.shoved || S.lost){ b.busy = Math.max(b.busy, .4) + 1.2; S.shoved = S.lost = 0 }
    if (b.job){ b.busy -= dt; if (b.busy > 0) return; let j = b.job; b.job = null; j(); return }
    let bad = fix && (S.trip || !S.plug || S.strings.some(s => s.cut.includes(1) || s.nodes.some(d => d.off))); b.seen = bad ? b.seen + dt : 0
    if (bad && b.seen > see){ if (b.cur) S.cur = null, b.cur = null
      if (S.trip){ goTo(PANEL, 1.6); b.job = () => { S.trip = false; S.heat = 0; S.short = 0; S.dirty = true }; return } if (!S.plug){ goTo(OUTLET, 1.1); b.job = () => { S.plug = true; S.dirty = true }; return }
      let m = null, D = 1e9; for (let s of S.strings){ let i = s.cut.indexOf(1); if (i >= 0){ let p = {x: s.p[i*3], z: s.p[i*3 + 2]}, d = Math.hypot(p.x - b.x, p.z - b.z); if (d < D) D = d, m = [{s, i}, p] } for (let q of s.nodes) if (q.off){ let d = Math.hypot(q.pos.x - b.x, q.pos.z - b.z); if (d < D) D = d, m = [{s, d: q}, q.pos] } } goTo(m[1], 1.3); b.job = () => mend(m[0]); return }
    let urgent = throws && S.mode == 'wave' && S.charge >= 1 && S.plug && !S.trip && S.elves.filter(e => alive(e) && e.wrap <= 0 && Math.hypot(e.x - b.x, e.z - b.z) < 26 && Math.hypot(e.x - 318, e.z - 4) < 22).sort((p, q) => F.A[cell(p.x, p.z)] - F.A[cell(q.x, q.z)])[0]
    if (urgent && !b.cur){ b.busy = 1.1; b.job = () => { if (S.charge < 1) return; S.charge--; if (alive(urgent) && rnd() < aimed) urgent.wrap = 3.6 }; return }
    if (!b.cur && jobs.length){ let j = jobs.shift(), s = new Str(j.type); S.strings.push(s); if (j.tag) tags[j.tag] = s; b.cur = {type: j.type, L: j.L, s, left: j.nodes} } if (!b.cur){ b.job = null; return }
    let c = b.cur, n = {...c.left.shift()}; if (n.after){ let t = tags[n.after]; if (!t || !S.strings.includes(t)){ S.strings.splice(S.strings.indexOf(c.s), 1); b.cur = null; return } n.kind = 'join'; n.to = t; n.j = t.n - 1 } goTo(n.pos, hand); S.cur = c.s.nodes.length ? c.s : null
    b.job = () => { if (b.cur != c) return; c.s.add(n); S.cur = c.s; if (!c.left.length){ S.cur = null; b.cur = null } }
  }
  try { while (S.mode == 'prep'){
    let w = S.wave; plan?.(S, {N, stake, plugN, hang, usable: usableB, amps: all, LIMIT, TYPES}); 
    let t = 0, peak = 0; while ((S.mode == 'prep' || S.mode == 'wave') && S.wave == w && t < 300){ step(1/30); if (S.mode == 'wave') t += 1/30; peak = Math.max(peak, S.load || 0); bot(1/30) }
    log.push([w + 1, Math.round(S.door), Math.round(t), S.trips, +peak.toFixed(1)]); if (t >= 300){ log.push('stuck', ...S.elves.filter(alive).map(e => [e.k, e.x | 0, e.z | 0, e.st])); break } } } finally { var o = {mode: S.mode, wave: S.wave, killed: S.killed, log}; quiet = false; S = keep; Object.assign(me, was); power(); fields() } return o }
window.__elves = {get S(){ return S }, me, look, sim, N, stake, plugN, startWave, step, guide, stringFrom, shut, BAR, SPOT, floor0: floor, get tool(){ return tool }, act, used, aim, elf, cell, F, LT, G, wall, cy, CLIPS, cost, tripIt, cutAt, usable, cam, fields, ground, floor, NX, NZ, X0, Z0, set started(v){ started = v }, get target(){ return target }, set held(v){ held = v }, hold: {OUTLET, PANEL}}
