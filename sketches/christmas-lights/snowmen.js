// Christmas lights are hot. Shoot them at the snowmen. Units: feet, seconds.
import * as THREE from './three.module.min.js'
import {loadStreet, loadHouse, houses, runs, Geo, C} from './street.js?5'
import {openLook} from './street-look.js?6'
import {KINDS, CODES, mul, foes} from './snowmen-enemies.js?1'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a)*t, RAD = Math.PI/180, $ = s => document.querySelector(s), canvas = $('#c')
const TOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches, rnd = Math.random, COLS = ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff5fc0'], RGB = COLS.map(c => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16)/255))

// ---- the street: everything that knows how it is drawn
const YARDS = [19, 20, 21], X0 = -548, X1 = 602, Z0 = -46, Z1 = 146      // the whole block, both sides of the street
let cars = []; const plain = window.fetch      // cars parked where the fight is are left out
window.fetch = async (u, o) => { let r = await plain(u, o); if (!String(u).endsWith('cars.json')) return r; let j = await r.json(), d = [-.032, 1].map(v => v/Math.hypot(.032, 1)); j.cars = j.cars.filter(c => { let a = (c.x - 118.3)*d[0] + (c.y - 1090)*d[1], e = (c.x - 118.3)*d[1] - (c.y - 1090)*d[0], x = -a - 290, z = 35 - e; return x < 198 || x > 368 || z > 80 }); cars = j.cars; window.fetch = plain; return {ok: true, json: async () => j} }
await loadStreet('e')
const look = await openLook(canvas, {side: 'e', mood: 'eve', at: [243, 5.5, 34], sharp: 1.5}), scene = look.scene, ground = look.height
const cam = new THREE.PerspectiveCamera(62, 1, .1, 6000); cam.rotation.order = 'YXZ'
const AIR = {fog: .0011, fogC: [.010, .013, .022], torch: 34, amb: [.55, .70, 1.05], moon: [.56, -.52, .64], moonC: [.050, .062, .094], bloom: .36, grade: [1.3, 1.1, 1.08, -.01]}
const darken = () => { look.mood('eve'); Object.assign(look.air, AIR, {town: 1}); look.house('all', {lights: false, windows: false}) }
const houseOn = h => look.house(h, {lights: true, windows: true}), allOn = () => { look.house('all', {lights: true, windows: true}); for (let i = 0; i < 40; i++){ look.house(i, {lights: true, windows: true}); look.house(i, {side: 'w', lights: true, windows: true}) } }
darken()

// ---- what a bulb can stick to: house triangles in 2 ft cells, branches, shrubs, the ground
const S2 = 2, NX = 20, NY = 26, NZ = 36, solids = []
const PLAN = Object.fromEntries(await Promise.all(['e', 'w'].map(async q => [q, await (await fetch(`street/${q}.json?5`)).json()]))), W0 = look.across([0, 0, 0], 'w')      // the other side is this one turned half round
const both = (q, x, z) => q == 'e' ? [x, z] : [W0[0] - x, W0[2] - z]
// what stops feet: houses, parked cars, trunks and lamp posts, all along the block
const BOX = ['e', 'w'].flatMap(q => PLAN[q].houses.map((h, i) => { let a = both(q, h.x0 - .5, h.f + 1), b = both(q, h.x1 + .5, h.f - 46); return {q, i, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]), house: true} }))
for (let c of cars){ let [x, , z] = look.toGame([c.x, c.y, 8]); BOX.push({x0: x - 7.6, x1: x + 7.6, z0: z - 3, z1: z + 3}) }
async function solid(B){
  let q = B.q, h = PLAN[q].houses[B.i], b = new Uint8Array(await (await fetch(`street/${q}${B.i}.bin.gz?5`)).arrayBuffer()); b = b[0] == 31 && b[1] == 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer
  let L = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), n = H.nv, o = 4 + L, I = new Int16Array(b, o, n*4), k = new Uint8Array(b, o + n*12, n*4), ix = new Uint32Array(b, o + n*20 + H.np*16, H.ni), p = new Float32Array(n*3), T = [], deep = 0
  for (let i = 0; i < n; i++){ let [x, z] = both(q, I[i*4]*.005 + h.x, I[i*4 + 2]*.005); p[i*3] = x; p[i*3 + 1] = I[i*4 + 1]*.005; p[i*3 + 2] = z; if (I[i*4 + 1] < 1600) deep = Math.min(deep, I[i*4 + 2]*.005) }
  let ox = both(q, h.x, 0)[0] - 20, oy = -6, oz = q == 'e' ? -60 : W0[2] - 12, O = [ox, oy, oz], M = [NX, NY, NZ], cells = Array.from({length: NX*NY*NZ}); if (q == 'e') B.z0 = Math.max(B.z0 - 14, deep - .5); else B.z1 = Math.min(B.z1 + 14, W0[2] - deep + .5)
  let t0 = performance.now(); for (let i = 0; i < ix.length; i += 3){
    if (i % 1500 == 0 && performance.now() - t0 > 4) await new Promise(r => setTimeout(r, 8)), t0 = performance.now()
    if (k[ix[i]*4 + 3] == 4) continue      // snow the first game laid on the roofs
    let q = [0, 1, 2].flatMap(j => { let a = ix[i + j]*3; return [p[a], p[a + 1], p[a + 2]] }), ux = q[3] - q[0], uy = q[4] - q[1], uz = q[5] - q[2], vx = q[6] - q[0], vy = q[7] - q[1], vz = q[8] - q[2], x = uy*vz - uz*vy, y = uz*vx - ux*vz, z = ux*vy - uy*vx, l = Math.hypot(x, y, z); if (l < 1e-5) continue
    let n = T.length/12, lo = [0, 1, 2].map(j => Math.min(q[j], q[j + 3], q[j + 6])), hi = [0, 1, 2].map(j => Math.max(q[j], q[j + 3], q[j + 6])), a = lo.map((v, j) => Math.max(0, Math.floor((v - O[j] - .1)/S2))), b = hi.map((v, j) => Math.min(M[j] - 1, Math.floor((v - O[j] + .1)/S2)))
    T.push(...q, x/l, y/l, z/l)
    for (let cy = a[1]; cy <= b[1]; cy++) for (let cz = a[2]; cz <= b[2]; cz++) for (let cx = a[0]; cx <= b[0]; cx++) if (Math.abs((ox + cx*S2 + 1 - q[0])*x/l + (oy + cy*S2 + 1 - q[1])*y/l + (oz + cz*S2 + 1 - q[2])*z/l) < 1.85) (cells[(cy*NZ + cz)*NX + cx] ||= []).push(n)
  }
  solids.push({T: Float64Array.from(T), cells, ox, oy, oz, mark: new Int32Array(T.length/12), n: 0, id: B.q + B.i})
}
let asking = false; async function near(){      // the houses round the player, one at a time
  if (asking) return; let d = b => Math.hypot(Math.max(b.x0 - me.x, me.x - b.x1, 0), Math.max(b.z0 - me.z, me.z - b.z1, 0)), b = BOX.filter(b => b.house && !b.got && d(b) < 85).sort((a, b) => d(a) - d(b))[0]; if (!b) return
  b.got = asking = true; try { await solid(b) } catch (e){ b.got = false } asking = false
}
let rods = [], shrubs = []
const known = new WeakMap
function plants(one){      // read back from the trees that are drawn; one: at most one new tree, so no frame waits long
  let gl = look.V.gl, R = [], B = [], fresh = 0; gl.bindVertexArray(null)
  let read = (b, n) => { let d = new ArrayBuffer(n); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.getBufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(d)); return d }
  for (let t of look.V.trees || []){
    let c = look.toGame(t.o); if (Math.abs(c[0] - me.x) > 75 || Math.abs(c[2] - me.z) > 75 || !t.built) continue
    let w = t.w, S = w.S, key = t.b.rib || t.b.tube || w, old = known.get(key); if (old){ R.push(...old); continue } if (one && fresh && !w.dense) continue; let all = R; R = []; let at = (I, i) => look.toGame([I[i]*S + t.o[0], I[i + 1]*S + t.o[1], I[i + 2]*S + t.o[2]]), n = w.nRib + w.nLimb
    if (w.dense){ let a = look.toGame([t.lo[0], t.lo[1], t.o[2]]), b = look.toGame([t.hi[0], t.hi[1], t.hi[2]]); B.push([c[0], c[1], c[2], Math.abs(a[0] - b[0])*.43, b[1] - c[1], Math.abs(a[2] - b[2])*.43]); R = all; continue } fresh++
    if (n && t.b.rib){ let d = read(t.b.rib, n*24), I = new Int16Array(d), U = new Uint16Array(d); for (let i = 0; i < n; i++){ let o = i*12, ra = U[o + 3]/16000; if (ra > .03) R.push([...at(I, o), ...at(I, o + 4), ra]) } }
    if (w.nTube && t.b.tube){
      gl.bindBuffer(gl.ARRAY_BUFFER, t.b.tube); let d = read(t.b.tube, gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE)), I = new Int16Array(d), U = new Uint16Array(d), F = new Float32Array(d), was = null
      for (let i = 0, m = I.length/10; i < m;){
        let v = F[i*5 + 4], j = i, s = [0, 0, 0]; while (j < m && F[j*5 + 4] == v && U[j*10 + 3] == U[i*10 + 3]){ let q = at(I, j*10); for (let k = 0; k < 3; k++) s[k] += q[k]; j++ }
        let q = at(I, i*10), cc = s.map(d => d/(j - i)), ring = {c: cc, r: Math.max(U[i*10 + 3]/8000, Math.min(2.5, Math.hypot(q[0] - cc[0], q[1] - cc[1], q[2] - cc[2]))), v}
        if (was && v > was.v) R.push([...was.c, ...cc, ring.r]); was = ring; i = j
      }
    }
    known.set(key, R); all.push(...R); R = all
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null); R.push([328.2, 0, 30.7, 328.2, 11.5, 30.7, .3]); rods = R; shrubs = B; return fresh
}
function unsnow(){      // the light-up snowman that really stands at 1120 looks like a target: fold it away
  let V = look.V, gl = V.gl; for (let o of V.objs.values()) if (o.id == 'site_xmas' && !o.unsnowed){
    let a = look.toGame(o.lo), b = look.toGame(o.hi); if (Math.max(a[0], b[0]) < 306 || Math.min(a[0], b[0]) > 311 || Math.max(a[2], b[2]) < 7 || Math.min(a[2], b[2]) > 12 || o.h.nv > 6e4) continue; o.unsnowed = true
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, o.vbo); let F = new Float32Array(o.h.nv*5), n = 0; gl.getBufferSubData(gl.ARRAY_BUFFER, 0, F)
    for (let i = 0; i < F.length; i += 5){ let p = look.toGame([F[i], F[i + 1], F[i + 2]]); if (p[0] > 306 && p[0] < 310.75 && p[2] > 7 && p[2] < 11.7 && p[1] < 7){ F[i] = o.lo[0]; F[i + 1] = o.lo[1]; F[i + 2] = o.lo[2]; n++ } }
    if (n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, F); gl.bindBuffer(gl.ARRAY_BUFFER, null); V.dirty(); if (n) unsnow.done = true
  }
}
const wn = V(0, 1, 0)
function trace(o, d, far){      // first thing in the way, ft; wn: which way it faces
  let best = far, a0, a1; wn.set(0, 1, 0)
  for (let t = 1; t < best; t += 1.2){ let x = o.x + d.x*t, y = o.y + d.y*t, z = o.z + d.z*t; if (y < 8 && y < ground(x, z)){ let lo = t - 1.2, hi = t; for (let i = 0; i < 6; i++){ let m = (lo + hi)/2; if (o.y + d.y*m < ground(o.x + d.x*m, o.z + d.z*m)) hi = m; else lo = m } best = lo; break } }
  for (let b of shrubs){ let ox = (o.x - b[0])/b[3], oy = (o.y - b[1] - b[4]*.45)/(b[4]*.55), oz = (o.z - b[2])/b[5], x = d.x/b[3], y = d.y/(b[4]*.55), z = d.z/b[5], A = x*x + y*y + z*z, B = ox*x + oy*y + oz*z, c = ox*ox + oy*oy + oz*oz - 1, D = B*B - A*c; if (D < 0) continue; let t = (-B - Math.sqrt(D))/A; if (t > .5 && t < best) best = t, wn.set(ox + x*t, oy + y*t, oz + z*t).normalize() }
  for (let r of rods){      // where the shot passes closest to the branch
    let ux = r[3] - r[0], uy = r[4] - r[1], uz = r[5] - r[2], wx = o.x - r[0], wy = o.y - r[1], wz = o.z - r[2], b = d.x*ux + d.y*uy + d.z*uz, c = ux*ux + uy*uy + uz*uz, e = d.x*wx + d.y*wy + d.z*wz, f = ux*wx + uy*wy + uz*wz, D = c - b*b; if (D < 1e-9) continue
    let s = clamp((f - b*e)/D, 0, 1), t = s*b - e; if (t < .5 || t > best) continue; let x = wx + d.x*t - ux*s, y = wy + d.y*t - uy*s, z = wz + d.z*t - uz*s, q = x*x + y*y + z*z, R = r[6] + .03; if (q < R*R){ best = t - Math.sqrt(R*R - q); wn.set(-d.x, -d.y, -d.z) }
  }
  for (let s of solids){
    { let a = o.x + d.x*best, b = o.z + d.z*best; if (Math.max(o.x, a) < s.ox || Math.min(o.x, a) > s.ox + NX*S2 || Math.max(o.z, b) < s.oz || Math.min(o.z, b) > s.oz + NZ*S2) continue }
    let id = ++s.n, m = Math.ceil(best/.7)
    for (let i = 0; i <= m; i++){
      let t = i*.7, x = Math.floor((o.x + d.x*t - s.ox)/S2), y = Math.floor((o.y + d.y*t - s.oy)/S2), z = Math.floor((o.z + d.z*t - s.oz)/S2); if (t > best + 1) break; if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) continue
      let c = s.cells[(y*NZ + z)*NX + x], T = s.T; if (!c) continue
      for (let n of c){
        if (s.mark[n] == id) continue; s.mark[n] = id; let k = n*12, nx = T[k + 9], ny = T[k + 10], nz = T[k + 11], v = d.x*nx + d.y*ny + d.z*nz; if (Math.abs(v) < 1e-9) continue
        let t = ((T[k] - o.x)*nx + (T[k + 1] - o.y)*ny + (T[k + 2] - o.z)*nz)/v; if (t < .3 || t >= best) continue
        let p = [o.x + d.x*t, o.y + d.y*t, o.z + d.z*t], ok = true, sg = 0
        for (let e = 0; e < 3; e++){ let a = k + e*3, b = k + (e + 1)%3*3, ex = T[b] - T[a], ey = T[b + 1] - T[a + 1], ez = T[b + 2] - T[a + 2], qx = p[0] - T[a], qy = p[1] - T[a + 1], qz = p[2] - T[a + 2], w = (ey*qz - ez*qy)*nx + (ez*qx - ex*qz)*ny + (ex*qy - ey*qx)*nz; if (w < -1e-6) ok = false }
        if (ok){ best = t; wn.set(nx, ny, nz); if (v > 0) wn.negate() }
      }
    }
  }
  return best
}
// what stops feet: trunks, a lamp post, two tall shrubs; walls stop snowmen
const POSTS = [[309.3, 29.3, .5], [328.2, 30.7, .4], [269.8, 28.9, 1.1], [351.7, 25.5, 1.1], [220, 29.8, 1.1], [320.1, 8, 1.9], [237.3, 13.4, 1.2], [335.7, 70.6, 1.9], [295.5, 70.6, 1.7], [252.8, 69.5, 1], [215, 70.1, 1.8], [224.1, 70.7, .4], [229, 21, .2], [346, 21, .2], [272, 24, .2], [310, 22, .2]]
for (let q of ['e', 'w']) for (let [x, z, r] of [...PLAN[q].plants.filter(p => p[0] == 'tree' && p[3] > 12).map(p => [p[1], p[2], p[5]*.5 + .12]), ...PLAN[q].lamps.map(l => [...l, .3])]){ [x, z] = both(q, x, z); if (!POSTS.some(p => Math.hypot(p[0] - x, p[1] - z) < 2.5)) POSTS.push([x, z, r]) }
function shoveOut(p, r, walls){
  for (let c of POSTS){ let x = p.x - c[0], z = p.z - c[1]; if (x > 6 || x < -6 || z > 6 || z < -6) continue; let d = Math.hypot(x, z) || .01, R = r + c[2]; if (d < R){ p.x += x/d*(R - d); p.z += z/d*(R - d); if (p == me){ let k = me.vx*z - me.vz*x > 0 ? .07 : -.07; p.x += z/d*k; p.z -= x/d*k } } }      // walking straight at a trunk slides round it
  for (let w of BOX) if (p.x > w.x0 - r && p.x < w.x1 + r && p.z > w.z0 - r && p.z < w.z1 + r){ let a = p.x - w.x0 + r, b = w.x1 + r - p.x, c = w.z1 + r - p.z, d = p.z - w.z0 + r, m = Math.min(a, b, c, d); if (m == c) p.z += c; else if (m == d) p.z -= d; else p.x += m == a ? -a : b }
}

// ======== SNOWMAN SHAPE AND FACE: the snow, its parts, face(), man(). Everything about how they look, down to END SHAPE; only their drawing (draw) and movement (stepMan) are elsewhere
// ---- snow: a block of numbers, feet inside the surface, drawn where they cross zero
const HEAD = 3.72, FACE = [0, 4.24, .56, .64], MAN = [[0, .98, -.14, 1.14], [0, 2.55, .06, .86], [0, 3.3, -.2, .74], FACE], BALL = [[0, 1.35, 0, 1.35]]
const ns = (x, y, z) => { let s = Math.sin(x*12.9898 + y*78.233 + z*37.719)*43758.5453; return s - Math.floor(s) }
const lump = (x, y, z) => Math.sin(x*3.1 + y*1.7)*Math.sin(z*2.9 + y*2.3 + 1)*.035 + Math.sin(x*7.3 + z*5.1)*Math.sin(y*6.7 + 2)*.018
const MAXC = 60000, vid = new Int32Array(MAXC), lab = new Int32Array(MAXC), stack = new Int32Array(MAXC), P3 = new Float32Array(90000), I3 = new Uint32Array(270000)
class Snow {
  constructor(balls, cell, s, from){
    this.cell = cell; this.s = s
    if (from) Object.assign(this, {nx: from.nx, ny: from.ny, nz: from.nz, ox: from.ox, oy: from.oy, oz: from.oz, d: from.d.slice(), d0: from.d0, tint: from.tint, sd: from.sd})
    else {
      let R = Math.max(...balls.map(b => Math.max(Math.abs(b[0]), Math.abs(b[2])*.8) + b[3])) + .1, top = Math.max(...balls.map(b => b[1] + b[3])) + .1, nx = Math.ceil(R*2/cell) + 3, ny = Math.ceil(top/cell) + 3; Object.assign(this, {nx, ny, nz: nx, ox: -(nx - 1)*cell/2, oy: -cell*1.5, oz: -(nx - 1)*cell/2, sd: rnd()*99, tint: rnd()})
      let d = this.d = new Float32Array(nx*ny*nx), n = 0
      for (let k = 0; k < nx; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++){ let x = this.ox + i*cell, y = this.oy + j*cell, z = this.oz + k*cell, v = -9; for (let b of balls){ let e = b[3] - Math.hypot(x - b[0], y - b[1], z - b[2]), h = Math.max(.1 - Math.abs(v - e), 0)/.1; v = Math.max(v, e) + h*h*.025 } v = Math.min(v + lump(x + this.sd, y, z)*1.5, y); if (!i || !j || !k || i == nx - 1 || j == ny - 1 || k == nx - 1) v = Math.min(v, -.05); d[(k*ny + j)*nx + i] = v }
      this.d0 = d.slice()
    }
    this.n0 = this.count(); this.n = this.n0; this.pos = V(0, 0, 0); this.q = new THREE.Quaternion; this.piv = V(0, 0, 0); this.sy = 1; this.erode = 0; this.dirty = true; this.next = 0; this.born = 0
    let g = this.g = new THREE.BufferGeometry(); this.cap = 0; this.mesh = new THREE.Mesh(g, WHITE); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.m = this.mesh.matrix; this.inv = new THREE.Matrix4
  }
  count(){ let n = 0, d = this.d; for (let i = 0; i < d.length; i++) if (d[i] > 0) n++; return n }
  place(){ let {m, s, piv} = this; m.compose(this.pos, this.q, one.set(s, s*this.sy, s)); tv.copy(piv).negate(); m2.makeTranslation(tv.x, tv.y, tv.z); m.multiply(m2); this.inv.copy(m).invert(); this.mesh.matrixWorldNeedsUpdate = true }
  at(x, y, z){ let c = this.cell, i = (x - this.ox)/c, j = (y - this.oy)/c, k = (z - this.oz)/c, a = i | 0, b = j | 0, e = k | 0; if (i < 0 || j < 0 || k < 0 || a >= this.nx - 1 || b >= this.ny - 1 || e >= this.nz - 1) return -1; i -= a; j -= b; k -= e; let d = this.d, n = (e*this.ny + b)*this.nx + a, X = this.nx, Y = X*this.ny, l = (p, q, t) => p + (q - p)*t; return l(l(l(d[n], d[n + 1], i), l(d[n + X], d[n + X + 1], i), j), l(l(d[n + Y], d[n + Y + 1], i), l(d[n + Y + X], d[n + Y + X + 1], i), j), k) }
  carve(x, y, z, r){
    let c = this.cell, R = r + c*1.5, {nx, ny, nz, d} = this, a = Math.max(0, Math.ceil((x - R - this.ox)/c)), b = Math.min(nx - 1, Math.floor((x + R - this.ox)/c)), e = Math.max(0, Math.ceil((y - R - this.oy)/c)), f = Math.min(ny - 1, Math.floor((y + R - this.oy)/c)), g = Math.max(0, Math.ceil((z - R - this.oz)/c)), h = Math.min(nz - 1, Math.floor((z + R - this.oz)/c))
    for (let k = g; k <= h; k++) for (let j = e; j <= f; j++) for (let i = a; i <= b; i++){ let v = Math.hypot(this.ox + i*c - x, this.oy + j*c - y, this.oz + k*c - z) - r, n = (k*ny + j)*nx + i; if (v < d[n]) d[n] = v }
    this.dirty = true
  }
  // where a ray (world) goes in, ft, or Infinity; lp: that place in this snow's own numbers
  ray(o, d, far){
    tv.copy(o).applyMatrix4(this.inv); let e = tw.copy(d).transformDirection(this.inv), k = 1/this.s, c = this.cell*.5, H = this.ny*this.cell/2, cy = this.oy + H, R = Math.hypot(this.nx*this.cell/2, H), B = tv.x*e.x + (tv.y - cy)*e.y + tv.z*e.z, D = B*B - (tv.x*tv.x + (tv.y - cy)**2 + tv.z*tv.z) + R*R; if (D < 0) return Infinity
    D = Math.sqrt(D); let t = Math.max(0, -B - D), t1 = Math.min(-B + D, far*k); for (; t < t1; t += c) if (this.at(tv.x + e.x*t, tv.y + e.y*t, tv.z + e.z*t) > 0){ lp.set(tv.x + e.x*t, tv.y + e.y*t, tv.z + e.z*t); ld.copy(e); return t/k } return Infinity
  }
  build(burn){
    let {nx, ny, nz, d, d0, cell, ox, oy, oz} = this, X = nx, Y = nx*ny, nv = 0, ni = 0
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++){
      let n = (k*ny + j)*nx + i, a = d[n], b = d[n + 1], c = d[n + X], e = d[n + X + 1], f = d[n + Y], g = d[n + Y + 1], h = d[n + Y + X], l = d[n + Y + X + 1], s = (a > 0) + (b > 0) + (c > 0) + (e > 0) + (f > 0) + (g > 0) + (h > 0) + (l > 0); if (!s || s == 8) continue
      let x = 0, y = 0, z = 0, m = 0, t
      if (a > 0 != b > 0) x += a/(a - b), m++; if (c > 0 != e > 0) x += c/(c - e), y++, m++; if (f > 0 != g > 0) x += f/(f - g), z++, m++; if (h > 0 != l > 0) x += h/(h - l), y++, z++, m++
      if (a > 0 != c > 0) y += a/(a - c), m++; if (b > 0 != e > 0) y += b/(b - e), x++, m++; if (f > 0 != h > 0) y += f/(f - h), z++, m++; if (g > 0 != l > 0) y += g/(g - l), x++, z++, m++
      if (a > 0 != f > 0) z += a/(a - f), m++; if (b > 0 != g > 0) z += b/(b - g), x++, m++; if (c > 0 != h > 0) z += c/(c - h), y++, m++; if (e > 0 != l > 0) z += e/(e - l), x++, y++, m++
      if (nv >= 29990 || ni > 269980) break
      vid[n] = nv; P3[nv*3] = ox + (i + x/m)*cell; P3[nv*3 + 1] = oy + (j + y/m)*cell; P3[nv*3 + 2] = oz + (k + z/m)*cell; nv++; let A = a > 0
      if (j && k && A != b > 0) quad(vid[n], vid[n - X], vid[n - X - Y], vid[n - Y], A)
      if (i && k && A != c > 0) quad(vid[n], vid[n - Y], vid[n - Y - 1], vid[n - 1], A)
      if (i && j && A != f > 0) quad(vid[n], vid[n - 1], vid[n - 1 - X], vid[n - X], A)
    }
    function quad(a, b, c, e, f){ if (f) I3[ni++] = a, I3[ni++] = b, I3[ni++] = c, I3[ni++] = a, I3[ni++] = c, I3[ni++] = e; else I3[ni++] = a, I3[ni++] = c, I3[ni++] = b, I3[ni++] = a, I3[ni++] = e, I3[ni++] = c }
    if (nv > this.cap){ this.cap = Math.ceil(nv*1.4) + 200; this.g.dispose(); this.g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.cap*3), 3)); this.g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.cap*3), 3)); this.g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.cap*7), 1)) }
    let p = this.g.attributes.position, c = this.g.attributes.color, C = c.array, ix = this.g.index; p.array.set(P3.subarray(0, nv*3)); ni = Math.min(ni, this.cap*7); ix.array.set(I3.subarray(0, ni)); let s = this.s, wet = this.dead ? .85 : this.sog || 1, cold = this.stun > .1 && this.frost && !this.dead
    for (let v = 0; v < nv; v++){
      let x = P3[v*3], y = P3[v*3 + 1], z = P3[v*3 + 2], n = (Math.round((z - oz)/cell)*ny + Math.round((y - oy)/cell))*nx + Math.round((x - ox)/cell), deep = clamp((d0[n] - .05)*7, 0, 1), g = .58 + .15*ns(Math.round(x*9), Math.round(y*9), Math.round(z*9)), dirt = clamp(ns(Math.round(x*4), Math.round(y*4 + this.sd), Math.round(z*4))*2 - 1.05 + Math.max(0, 1.1 - y)*.5 + .5*Math.max(0, Math.sin(x*2.3 + this.sd)*Math.sin(y*1.9 + this.sd*2)*Math.sin(z*2.1 + 2)), 0, .8)
      if (ns(Math.round(x*17), Math.round(y*17), Math.round(z*17)) > .86) dirt = .95; let r = mix(g*.97, .25, dirt), q = mix(g*1.01, .235, dirt), b = mix(g*1.05, .20, dirt); r = mix(r, .27, deep*.85)*wet; q = mix(q, .34, deep*.85)*wet; b = mix(b, .42, deep*.85)*wet
      for (let e of burn){ let k = 1 - ((x - e.lp.x)**2 + (y - e.lp.y)**2 + (z - e.lp.z)**2)*s*s/1.1; if (k > 0){ k *= k; r = mix(r, .35 + .65*e.c[0], k*.8); q = mix(q, .35 + .65*e.c[1], k*.8); b = mix(b, .35 + .65*e.c[2], k*.8) } }
      if (this.iced && !this.dead){ let k = .75 + .5*ns(Math.round(x*5), Math.round(y*5), Math.round(z*5)); r = .24*k; q = .40*k; b = .56*k; if (k > 1.18) r = .7, q = .85, b = .95 }
      if (cold){ r = r*.42 + .10; q = q*.62 + .24; b = b*.55 + .45 }
      C[v*3] = lin(r); C[v*3 + 1] = lin(q); C[v*3 + 2] = lin(b)
    }
    p.needsUpdate = c.needsUpdate = ix.needsUpdate = true; this.g.setDrawRange(0, ni)
  }
  // which cells hang together; returns their sizes, biggest first: [label, cells, lowest row, cells above the neck]
  parts(){
    let {d, nx, ny} = this, X = nx, Y = nx*ny, L = [], hy = Math.round((HEAD - this.oy)/this.cell); lab.fill(0, 0, d.length)
    for (let s = 0; s < d.length; s++) if (d[s] > 0 && !lab[s]){
      let id = L.length + 1, n = 0, lo = 999, up = 0, top = 0; stack[top++] = s; lab[s] = id
      while (top){ let i = stack[--top], y = Math.floor(i/X)%ny; n++; if (y < lo) lo = y; if (y >= hy) up++; for (let j of [i - 1, i + 1, i - X, i + X, i - Y, i + Y]) if (d[j] > 0 && !lab[j]) lab[j] = id, stack[top++] = j }
      L.push([id, n, lo, up])
    }
    return L.sort((a, b) => b[1] - a[1])
  }
}
const lin = v => v < .04045 ? v/12.92 : Math.pow((v + .055)/1.055, 2.4), WHITE = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide}), one = V(1, 1, 1), tv = V(0, 0, 0), tw = V(0, 0, 0), lp = V(0, 0, 0), ld = V(0, 0, 0), m2 = new THREE.Matrix4, tq = new THREE.Quaternion, UP = V(0, 1, 0), Q1 = new THREE.Quaternion

// ---- small things, drawn many at a time: coal, carrots, hats, sticks, snow in the air, puddles, wire
const make = f => { let g = new Geo(0); f(g); let b = g.done(); for (let k of Object.keys(b.attributes)) if (k != 'position' && k != 'color') b.deleteAttribute(k); return b }
const many = (geo, n) => { let m = new THREE.InstancedMesh(geo, WHITE, n); m.frustumCulled = false; m.count = 0; scene.add(m); return m }
const KIT = {
  ...Object.fromEntries([0, 1, 2].map(v => ['eye' + v, many(make(g => {      // a ragged hole under a slab of ice that slants down to the nose, and a cold point far back in it
    let k = C('#020304'), n = 13, P = i => { let a = i/n*Math.PI*2, r = 1 + .22*Math.sin(i*2.7 + v*2) , x = Math.cos(a)*[.23, .19, .21][v]*r, y = Math.sin(a)*[.13, .2, .16][v]*r; y = Math.min(y, .075 + x*.42); return V(x, y, .03 - (x*x + y*y)*.75) }
    for (let i = 0; i < n; i++) g.tri(V(0, 0, .035), P(i), P(i + 1), k, 0); if (v == 1) for (let x of [-.08, .03]) g.tri(V(x - .03, -.14, .01), V(x + .035, -.14, .01), V(x + .01, -.36 - x, -.05), k, 0)
    let f = new THREE.Color(1.6, 3.2, 4.4); g.ball(V(-.035, -.015, .045), V([.045, .038, .052][v], [.03, .042, .022][v], .02), f, 0, 7)
    let c = C('#77828a'), d = C('#4b5358'); g.tube(V(-.25, -.04, .03), V(-.02, .1, .09), .05, .09, c, 0, 5); g.tube(V(-.02, .1, .09), V(.25, .2, -.05), .09, .035, d, 0, 5) }), 60)])),
  ...Object.fromEntries([0, 1, 2, 3].map(v => ['maw' + v, many(make(g => {      // a torn hole with its corners dragged down, splinters of ice above and broken twigs below
    let k = C('#030303'), n = 15, w = [.56, .47, .6, .5][v], sk = [-.07, .08, .03, -.09][v], z = (x, y) => Math.sqrt(Math.max(.05, 1 - x*x - (y - .3)*(y - .3))) - .954, J = i => ns(i, v + 1, 3), X = i => (i/n*2 - 1)*w, up = i => { let u = i/n*2 - 1; return .17 - .36*Math.pow(Math.abs(u), 1.7) + sk*u*.5 + (J(i) - .5)*.07 }, lo = i => { let u = i/n*2 - 1; return Math.min(up(i) - .015, -.3 - .10*Math.pow(Math.abs(u), 1.5) + sk*u*.8 + [.0, -.12, .02, -.05][v]*(1 - u*u) + (J(i + 40) - .5)*.08) }, P = (x, y, e) => V(x, y, z(x, y) + e)
    for (let i = 0; i < n; i++) g.quad(P(X(i), lo(i), .04), P(X(i + 1), lo(i + 1), .04), P(X(i + 1), up(i + 1), .04), P(X(i), up(i), .04), k)
    for (let i = 1; i < n - 1; i++){ let h = up(i) - lo(i), m = (X(i) + X(i + 1))/2 + (J(i + 9) - .5)*.05; if (J(i + 3) > .2) g.tri(P(X(i), up(i) + .02, .055), P(m, up(i) - h*(.3 + .55*J(i + 5)), .085), P(X(i + 1) - .015, up(i + 1) + .02, .055), C(J(i) > .5 ? '#93a3ab' : '#66747c'), 0); if (J(i + 21) > .55) g.tube(P(m, lo(i) - .05, .05), P(m + (J(i) - .5)*.12, lo(i) + h*(.3 + .35*J(i + 2)), .09), .022, .004, C('#3a2c20'), 0, 5) }
    if (v % 2 == 0) for (let i of [2, 11]) g.tri(P(X(i), lo(i), .045), P(X(i + 1), lo(i + 1), .045), P(X(i) + .02, lo(i) - .22, .04), k, 0) }), 40)])),
  hole: many(make(g => { let k = C('#040404'); for (let s of [-1, 1]) g.tri(V(s*.015, .09, .03), V(s*.075, -.06, .015), V(s*.02, -.035, .035), k, 0) }), 60), leaf: many(make(g => { let c = C('#4a3018'), d = C('#33200f'), L = [V(0, -.2, 0), V(.12, -.06, .03), V(.09, .08, .02), V(0, .22, .05), V(-.11, .06, .01), V(-.1, -.08, .04)]; for (let i = 0; i < 6; i++) g.tri(V(0, 0, .03), L[i], L[(i + 1) % 6], i % 2 ? c : d, 0) }), 160),
  coal: many(make(g => g.ball(V(0, 0, 0), V(.085, .08, .07), C('#121212'), 0, 7)), 400), carrot: many(make(g => { g.tube(V(0, 0, -.12), V(0, 0, .3), .085, .062, C('#54301a'), 0, 7); g.tube(V(0, 0, .3), V(.03, .03, .31), .062, .02, C('#8a5a34'), 0, 7) }), 40),
  hat: many(make(g => { let f = C('#141210'), r = C('#2b2119'); g.ball(V(0, .03, 0), V(.72, .04, .7), f, 0, 20, d => { let a = Math.atan2(d.x, d.z); return 1 + .16*Math.sin(a*3 + 1) - .34*Math.max(0, Math.sin(a*2 - .6))**6 }); g.tube(V(0, .02, 0), V(.07, .3, .03), .47, .44, f, 0, 16); g.tube(V(.07, .3, .03), V(-.1, .52, .1), .44, .5, r, 0, 16); g.ball(V(-.1, .5, .1), V(.5, .1, .46), f, 0, 14, d => 1 + .2*Math.sin(Math.atan2(d.x, d.z)*4)); for (let k = 0; k < 5; k++){ let a = k*1.4; g.tri(V(Math.cos(a)*.62, .03, Math.sin(a)*.62), V(Math.cos(a + .25)*.62, .03, Math.sin(a + .25)*.62), V(Math.cos(a + .1)*.8, -.2, Math.sin(a + .1)*.8), r, 0) } }), 40),
  pail: many(make(g => { let f = C('#54493f'), r = C('#3b2a20'), k = C('#2c2622'); g.tube(V(0, -.12, 0), V(.04, .3, .02), .57, .48, f, 0, 18); g.tube(V(.04, .3, .02), V(-.03, .74, -.05), .48, .4, r, 0, 18); g.ball(V(-.03, .74, -.05), V(.41, .05, .38), k, 0, 14); g.tube(V(0, -.13, 0), V(0, -.06, 0), .6, .6, k, 0, 18); g.ball(V(.3, .2, .34), V(.16, .2, .1), k, 0, 8) }), 40),
  stick: many(make(g => { let b = C('#33271f'), t = C('#6b5a48'); g.tube(V(0, 0, -.35), V(0, -.06, .7), .075, .06, b, 0, 7); g.tube(V(0, -.06, .7), V(0, .16, 1.4), .06, .05, b, 0, 7); g.ball(V(0, -.06, .7), V(.08, .08, .08), b, 0, 7); g.tube(V(0, 0, .3), V(.16, .3, .5), .03, .006, b, 0, 5); for (let k of [-1.5, -.5, .5, 1.5]){ let a = V(k*.05, .16, 1.38), m = V(k*.17, .3 - Math.abs(k)*.03, 1.68), e = V(k*.2, .1, 1.98); g.tube(a, m, .036, .028, b, 0, 5); g.tube(m, e, .028, .004, t, 0, 5) } g.tube(V(-.03, .1, 1.2), V(-.27, .02, 1.42), .034, .02, b, 0, 5); g.tube(V(-.27, .02, 1.42), V(-.22, -.1, 1.62), .02, .003, t, 0, 5) }), 160),
  bit: many(make(g => g.ball(V(0, 0, 0), V(1, .8, .9), C('#dfe4ea'), 0, 7)), 420), slush: many(make(g => { for (let i = 0; i < 9; i++){ let a = i*2.4, r = .2 + .55*Math.sqrt(i/9); g.ball(V(Math.cos(a)*r, .02, Math.sin(a)*r), V(.24 - i*.012, .17 - i*.01, .2), C(i % 3 ? '#e2e4e4' : '#bfc5c8'), 0, 8) } }), 80), puddle: many(make(g => { let c = C('#a3a9ab'); g.ball(V(0, 0, 0), V(1, .05, 1), c, 0, 26, d => 1 + .13*Math.sin(Math.atan2(d.x, d.z)*3 + 1) + .08*Math.sin(Math.atan2(d.x, d.z)*7)) }), 80),
  bell: many(make(g => { let w = C('#5b4a38'), b = C('#c98a1c'); g.tube(V(0, 0, 0), V(0, 5.6, 0), .1, .1, w, 0, 10); g.tube(V(0, 5.5, 0), V(0, 5.5, .9), .07, .07, w, 0, 8); g.tube(V(0, 5.45, .75), V(0, 5.1, .75), .14, .3, b, 0, 20); g.tube(V(0, 5.1, .75), V(0, 4.45, .75), .3, .4, b, 0, 20); g.tube(V(0, 4.45, .75), V(0, 4.3, .75), .4, .56, b, 0, 20); g.ball(V(0, 4.25, .75), V(.12, .12, .12), C('#3a3e42'), 0, 10) }), 3),
  beam: many(make(g => g.tube(V(0, 0, 0), V(0, 0, 1), .02, .02, C('#8dffa0'), 0, 5)), 4), breaker: many(make(g => { let m = C('#6f7478'), k = C('#3a3e42'); g.tube(V(0, 0, 0), V(0, 4.9, 0), .11, .11, C('#5b4a38'), 0, 10); for (let i = 0; i < 9; i++) g.tube(V(-.42 + i*.105, 3.2, .16), V(-.42 + i*.105, 4.7, .16), .1, .1, i % 8 ? m : k, 0, 6); g.tube(V(0, 3.7, .26), V(0, 4.25, .36), .06, .05, C('#b3261c'), 0, 8) }), 3), gold: many(make(g => g.tube(V(0, 0, 0), V(0, 0, 1), .045, .045, C('#c98a1c'), 0, 5)), 300), wire: many(make(g => g.tube(V(0, 0, 0), V(0, 0, 1), .016, .016, C('#12331d'), 0, 4)), 1400), weight: many(make(g => g.ball(V(0, 0, 0), V(.13, .13, .13), C('#4b4e52'), 0, 10)), 24)
}
const put = (k, pos, q, sx, sy = sx, sz = sx) => { let m = KIT[k]; if (m.count >= m.instanceMatrix.count) return; m2.compose(pos, q, one.set(sx, sy, sz)); m.setMatrixAt(m.count++, m2) }
function gold(a, b){ tw.subVectors(b, a); let l = tw.length(); if (l < .01) return; tq.setFromUnitVectors(FWD, tw.divideScalar(l)); put('gold', a, tq, 1, 1, l) }
function wire(a, b, w = 1){ tw.subVectors(b, a); let l = tw.length(); if (l < .001) return; tq.setFromUnitVectors(FWD, tw.divideScalar(l)); put('wire', a, tq, w, w, l) } const FWD = V(0, 0, 1)

// ---- the edges of each house you can hang lights along, and what is hung there
const STR = {}, EDGE = {}
for (let h of YARDS){
  STR[h] = {h, L: [], W: [], mid: V(0, 0, 0), on: 0}
  EDGE[h] = ['gutter', 'gable'].map(k => runs.find(r => r.h == h && r.name == k && r.hooks[0].p.z > -13)).filter(d => d).map((R, i) => { let q = R.hooks.map(d => d.p), P = []; if (i) q = q.concat(q.slice(0, -1).reverse().map(p => V(2*q.at(-1).x - p.x, p.y, p.z)));      // over the peak and down the other side
    for (let i = 0; i < q.length - 1; i++){ let m = Math.max(1, Math.round(q[i].distanceTo(q[i + 1])/.25)); for (let j = 0; j < m; j++) P.push(q[i].clone().lerp(q[i + 1], j/m)) } P.push(q.at(-1).clone()); for (let p of P) p.y -= .15, p.z += .14; let A = [0]; for (let i = 1; i < P.length; i++) A.push(A[i - 1] + P[i].distanceTo(P[i - 1])); return {h, i, P, A, len: A.at(-1)} })
}

// ---- state
const KIND = KINDS
// [house, how many at once, who comes in this order]
const CODE = CODES
const wave = (h, cap, L, o = {}) => [h, cap, L.split(' ').flatMap(d => Array(+d.slice(1) || 1).fill(CODE[d[0]])), o]
// road: which way down the street some of them come, 1 or -1, 2 for both; all: every one of them; prep: seconds before they do
const WAVES = [wave(19, 6, 'w w w s w t w'), wave(19, 7, 'w2 s t w2 r w2 s w2 t w r w', {road: 1, prep: 24, lines: 1, job: 1}),
  wave(20, 8, 't w2 i w2 s w r t w2 i w s r w2', {road: 2, prep: 24, lines: 2, job: 1}), wave(20, 8, 'u w3 r t w u s i w2 r w u w', {road: 1, prep: 8, cut: 9, lurk: 'w3 s w'}),
  wave(20, 8, 'c w3 t i w2 u s w2 r2 c w t i w', {road: 2, prep: 24, lines: 2, job: 1}), wave(21, 9, 'i2 c w2 t w2 u s2 w r i w2 t c w r u w', {road: 1, prep: 24, lines: 2, job: 1}),
  wave(21, 9, 's2 i c w3 t u w r i s2 w2 c t i w2 u r w', {road: 2, prep: 8, cut: 14, lurk: 'w s u i s w'}), wave(21, 5, 'g', {road: 2, prep: 8, lurk: 'w s i w s'})]
const NEWS = {1: 'Hang lights on this house for a gun', 2: 'From both ends now. Lights glance off the icy ones:\nbig bulbs crack them', 4: 'One more edge, one more gun', 5: 'Last yard. Hang this house too', 7: 'He is iced over. Crack him open.\nBig bulbs, laser or strobe'}
let S, quiet = false, T = 0, sayT = 0; const me = {x: 243, z: 35, y: 0, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: 0, air: false, walked: 0, ice: 0, kick: 0, kv: 0, shake: 0, land: 0}
const say = (s, t = 3.5) => { if (!quiet){ $('#say').textContent = s; sayT = t } }
const HX = X1 - X0 + 40, HZ = 220, heat = new Float32Array(HX*HZ), hc = (x, z) => clamp(Math.floor(z - Z0 + 10), 0, HZ - 1)*HX + clamp(Math.floor(x - X0 + 20), 0, HX - 1)
function warm(p, k, R = 6){ if (p.y > 10) k *= .35; let a = Math.floor(p.x - X0 + 20), b = Math.floor(p.z - Z0 + 10); for (let j = Math.max(0, b - R); j <= Math.min(HZ - 1, b + R); j++) for (let i = Math.max(0, a - R); i <= Math.min(HX - 1, a + R); i++){ let d = Math.hypot(i - a, j - b)/R; if (d < 1) heat[j*HX + i] += k*(1 - d)*(1 - d) } }
function fresh(){
  if (S) for (let b of [...S.men, ...S.lumps]) drop(b)
  S = {mode: 'ready', w: -1, t: 0, shots: 0, hits: 0, falls: 0, wait: 0, gun: 0, prev: 0, lvl: [1, 0, 0, 0, 0], ammo: [0, 0, 0, 0, 0], used: [0, 0, 0, 0, 0], flashT: 0, beam: null, lines: 0, hung: [], end: null, prep: 0, opt: {}, red: [], taught: 0, job: null, done: {}, tally: Array.from({length: 9}, () => [0, 0, 0]), pow: 'on', powT: 0, since: 0, cutDone: false, sw: null, lever: 0, dark: 0, stage: 1, skill: 0, tries: 0, score: 0, risks: 0, won: 0, top: 1, streak: 0, over: 0, extra: 0, early: false, took: 0, finale: 0, men: [], lumps: [], fly: [], burn: [], wraps: [], bolas: [], balls: [], bulbs: [], falling: [], wires: [], items: [], pud: [], bits: [], str: 3, strT: 0, cool: 0, col: 0, killed: 0, going: false, queue: [], cap: 1}
  heat.fill(0); for (let h of YARDS) Object.assign(STR[h], {on: 0, L: [], W: []})
  Object.assign(me, {x: 243, z: 35, vx: 0, vz: 0, vy: 0, yaw: 0, pitch: -.03, air: false, ice: 0}); me.y = ground(me.x, me.z); next()
}
const most = () => S.falls < 2 ? 10 : Math.max(-1, 9 - 2*S.falls)      // how hard it may push
const drop = b => { scene.remove(b.mesh); b.g.dispose(); b.gone = true }
const isEye = k => k.startsWith('eye'), isMaw = k => k.startsWith('maw')
function face(b, thin = 0){      // eyes, mouth, nose: any that are missing. Never the same twice
  let have = (f, x) => S.items.some(i => i.own == b && f(i.k) && (!x || i.lp.x*x - (b.hx || 0)*x > 0)), [fx, cy, cz, r] = b.ball ? [0, 1.35, 0, 1.35] : FACE, cx = fx + (b.ball ? 0 : b.hx || 0), k = r - thin, Z = V(0, 0, 1)
  let put = (kind, x, y, z, q, s, sx = 1) => { let n = V(x, y, z).normalize(); let it = {k: kind, f: !b.ball, own: b, lp: V(cx, cy, cz).addScaledVector(n, k), in: V(cx, cy, cz).addScaledVector(n, r*.7 - thin), q: q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.asin(n.y), Math.atan2(n.x, n.z), 0, 'YXZ'))), s: s*r, sx}; S.items.push(it); return it }, roll = a => new THREE.Quaternion().setFromAxisAngle(Z, a), wide = b.kind == 'stare' ? 1.35 : 1.1
  for (let x of [-1, 1]) if (!have(isEye, x)) put('eye' + Math.floor(rnd()*3), x*(.36 + rnd()*.06), .2 + (rnd() - .5)*.14, .9, roll(x*(.05 + rnd()*.22)), wide*(1.15 + rnd()*.55), x)
  if (!have(isMaw)) put('maw' + Math.floor(rnd()*4), (rnd() - .5)*.12, -.34, .92, roll((rnd() - .5)*.14), 1.08 + rnd()*.25, rnd() < .5 ? 1 : -1)
  if (!have(k => k == 'carrot' || k == 'hole')){ if (rnd() < .3) put('carrot', .03, .02, 1, new THREE.Quaternion, .85); else put('hole', .02, .02, 1, roll((rnd() - .5)*.3), 1.25) }
}
function man(kind, x, z, size){
  let still = kind == 'stand', K = KIND[still ? 'walk' : kind], big = kind == 'giant', bent = (rnd() < .5 ? -1 : 1)*(.12 + rnd()*.16), b = new Snow(big ? MAN : K.body ? K.body.map(([x, y, z, r], i, L) => [x + (i == L.length - 1 ? .25*bent : 0), y, z, r*(i < L.length - 1 ? .95 + rnd()*.1 : 1)]) : MAN.map(([x, y, z, r], i) => [[-.5, .9, 1.3, .25][i]*bent, y, z, r*(i < 3 ? .93 + rnd()*.14 : 1)]), big ? .11 : .165, size || (K.body ? K.s*(.96 + rnd()*.08) : (K.s || 1)*(big ? 1 : 1.2 + rnd()*.12))); Object.assign(b, {weak: K.weak || {}, wind: K.wind, cost: K.cost, reach: K.reach || 0, hx: big ? 0 : .25*bent, tilt: (rnd() - .5)*.7, hq: new THREE.Quaternion, kind: still ? 'walk' : kind, still, v: K.v, yaw: 0, cd: 2 + rnd()*2, t: rnd()*9, grab: 0, stun: 0, wrap: 0, flinch: 0, base: 0, legs: 1, big, lean: 0, act: 0, iced: kind == 'iced' || big && (S.stage || 1) < 2, armor: big ? 24 : K.armor || 1, shots: 0, cut: 0, vel: V(0, 0, 0), push: V(0, 0, 0), frost: false, step: 0, spin: 0, roll: false})
  b.pos.set(x, ground(x, z), z); b.yaw = Math.atan2(me.x - x, me.z - z); b.q.setFromAxisAngle(UP, b.yaw); b.place(); scene.add(b.mesh)
  let add = (k, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { let c = V(x, y, z), it = {k, own: b, lp: c, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), s, in: c.clone().multiplyScalar(1)}; let ax = b.d0 && 0; it.in.sub(tv.set(0, y > HEAD - .1 ? 4.24 : y > 1.9 ? 2.55 : .98, y > HEAD - .1 ? .56 : 0)).multiplyScalar(k == 'stick' ? .85 : .82).add(tv); S.items.push(it); return it }
  face(b); for (let i = 0; i < 6; i++){ let y = .5 + rnd()*2.6, a = (rnd() - .5)*2.4, r = 1.6; while (r > .1 && b.at(Math.sin(a)*r, y, Math.cos(a)*r) <= 0) r -= .04; add('leaf', Math.sin(a)*(r + .02), y, Math.cos(a)*(r + .02), rnd()*.6 - .3, a, rnd()*6, .8 + rnd()*.7) }
  if (K.body) FOE.dress(b, add); else b.arm = [add('stick', -.7 + b.hx, 3.05, .1, -.25, -.75, 0, 1.15 + rnd()*.35), add('stick', .7 + b.hx, 3.05, .1, -.25, .75, 0, 1.15 + rnd()*.35)]
  let top = (k, x, y, z, rx, ry, rz, s) => { let i = add(k, x + b.hx, y, z, rx, ry, rz, s); i.f = true; i.in.set(b.hx, 4.55, .5); return i }
  if (K.body); else if (kind == 'throw') top('pail', .05, 4.68, .5, .3, 0, -.3, .95); else if (big || (kind == 'walk' || kind == 'iced') && rnd() < .45) top('hat', .08, 4.7, .46, .22, rnd()*6, .28, .9); else for (let i = 0; i < 4; i++) top('stick', (i - 1.5)*.2, 4.66, .4, -1.25 + rnd()*.5, (i - 1.5)*.7 + rnd()*.4, 0, .3 + rnd()*.28)
  if (big){ b.stage = Math.max(1, S.stage); if (b.stage == 3){ b.iced = true; b.armor = 1e9; S.opt = {...S.opt, cut: 2.5}; S.cutDone = false } if (b.stage == 4) b.v = 6.2, b.heads = S.heads }
  S.men.push(b); b.dirty = true; b.build([]); return b
}
KIT.shard = many(make(g => { let c = C('#7f97a6'), d = C('#a9bfcb'); g.tube(V(0, -.12, 0), V(.02, .4, .03), .12, .075, c, 0, 5); g.tube(V(.02, .4, .03), V(.05, .85, .1), .075, .008, d, 0, 5) }), 260)
// ======== END SHAPE
const alive = b => !b.dead && !b.gone, left = () => S.men.reduce((n, b) => n + alive(b), 0) + (S.queue?.length || 0), up1 = () => S.men.reduce((n, b) => n + alive(b), 0), yard = () => WAVES[Math.min(S.w, WAVES.length - 1)][0], yardX = h => (houses[h].x0 + houses[h].x1)/2
function pay(){ if (!S.over || S.over != S.w) return ''; S.over = 0; S.won += 300; S.score += 300; return 'The overload paid off: +300\n' }
function next(){
  let paid = pay(); if (paid) say(paid, 3)
  S.w++; if (S.w >= WAVES.length) return win(); let [h, cap, L, opt] = WAVES[S.w], cx = yardX(h); S.going = false
  if (S.w && S.again != S.w && WAVES[S.w - 1][0] != h && Math.abs(me.x - cx) > 15){ S.w--; S.going = h; return }
  if (S.end) S.end = null, S.lines = Math.min(3, S.lines + 1); if (S.again == S.w){ if (++S.tries > 1) S.skill = Math.max(-3, Math.min(S.skill, 2) - 2) } else { S.tries = 0; let k = iced - S.took; if (S.w > 1) S.skill = clamp(S.skill + (k < 2 ? 2 : k < 5 ? 1 : 0), -3, most()); if (S.risks) S.skill = Math.min(S.skill, S.w) } S.took = iced
  L = L.slice(); let g = S.w > 6 ? [] : S.w > 3 ? ['iced', 'walk', 'throw', 'slush', 'stare', 'walk', 'roll', 'caller'] : S.w > 0 ? ['walk', 'throw', 'walk', 'stare', 'roll'] : []; if (S.skill > 0) for (let i = 0; i < Math.min(6, S.skill)*3 && g.length; i++) L.splice(Math.floor((i + 1)*L.length/(Math.min(6, S.skill)*3 + 1)), 0, g[i % g.length]); else if (S.skill < 0 && S.w < 7) L = L.filter((_, i) => i % 7 < 7 + S.skill)
  if ((L.includes('iced') || L.includes('giant')) && !S.lvl[1] && !S.lvl[3] && !S.lvl[4]) S.free = give(1)      // never iced ones without something that cracks them
  let easy = S.tries > 2 && S.w < 7; if (easy) L = L.filter((_, i) => i % 3 < 2)      // the fourth go at a wave is a third shorter
  S.queue = L; S.cap = Math.max(3, Math.min(14, cap + (S.skill > 0 ? Math.ceil(S.skill*.7) : S.skill) - easy*2)); S.gate = 0; S.sent = 0; if (S.pow != 'on') light(); S.since = 0; if (S.again != S.w) S.cutDone = false; S.opt = opt; let back = S.again == S.w; S.prep = back || S.early ? 0 : opt.prep || 0; S.early = false; S.again = S.w; if (S.w > 0) S.lines = clamp(S.lines + 1, opt.lines || 0, 3); S.new = false; S.pair = pair(h, opt)
  if (NEWS[S.w] && S.stage == 1 && !back) say(paid + NEWS[S.w], 6); else if (S.stage > 1) say('He is still where you left him', 4)
  if (S.w == 0) for (let [k, x, z] of [['walk', 243, 14], ['walk', 226, 24], ['walk', 262, 14], ['walk', 258, 55], ['walk', 224, 52]]) man(k, x, z).wake = 0; else if (back && S.stage == 1) for (let i = 0; i < 4 && S.queue.length; i++) come()
}
function far(b){      // left behind: he turns up again nearer, where you aren't looking
  let open = 0; for (let i = 0; i < 24 && !open; i++){      // a place with a clear way to you
    let a = me.yaw + Math.PI + (rnd() - .5)*(2.2 + i*.2), d = 50 + rnd()*10 - i*1.2; b.pos.x = clamp(me.x + Math.sin(a)*d, X0, X1); b.pos.z = clamp(me.z - Math.cos(a)*d, Z0, Z1); shoveOut(b.pos, 1.5); open = 1
    for (let k = 0; k <= 1 && open; k += .04){ let x = mix(b.pos.x, me.x, k), z = mix(b.pos.z, me.z, k); if (BOX.some(w => w.house && x > w.x0 - 1.4 && x < w.x1 + 1.4 && z > w.z0 - 1.4 && z < w.z1 + 1.4)) open = k > .97 ? 1 : 0 }
  } b.held = 0; b.wx = b.pos.x; b.wz = b.pos.z
}
function come(){      // the next one out of the dark: the gaps between the houses, or over the road behind you
  let k = S.queue.shift(), x, z, h = yard(), cx = yardX(h), H = houses[h], n = S.sent++, gaps = [[H.x0 - 5.5, -7], [H.x1 + 5.5, -7], [cx - 24, 60], [H.x1 + 5.5, -7], [H.x0 - 5.5, -7], [cx + 24, 60]]; [x, z] = k == 'giant' ? [H.x0 - 6, -14] : k == 'throw' ? [cx + (n % 2 ? 24 : -24), n % 3 ? 12 : 52] : k == 'stare' ? [cx + (n % 2 ? 21 : -21), n % 3 ? 48 : 12] : gaps[(n + S.w) % 6]
  let o = S.opt.road, road = o && k != 'giant' && k != 'throw' && (S.opt.all || n % 2 == 0); if (road){ let e = o == 2 ? n % 4 ? -1 : 1 : o; x = cx + e*(43 + n % 3); z = 44 + n*7 % 15 }
  let b = man(k, clamp(x, X0, X1), z); if (Math.abs(me.x - cx) > 45 || me.z > 75 || me.z < 0) far(b); b.wake = .1; b.v *= 1 + Math.min(.55, S.w*.1) + .05*S.skill; if (k == 'giant') b.v = KIND.giant.v; S.gate = S.w < 1 ? 1 : clamp(.7 - .05*S.skill, .25, .8)
}
function win(){ pay(); S.w = WAVES.length; S.mode = 'won'; S.sw = null; S.queue = []; S.endAt = T; allOn(); look.mood('eve'); snd.win(); let b = 0; try { b = +localStorage['christmas-snowmen-best'] || 0; if (!quiet && (!b || S.t < b)) localStorage['christmas-snowmen-best'] = b = S.t } catch (e){} let n = Math.max(0, S.score), top = n; try { top = Math.max(n, +localStorage['christmas-snowmen-score'] || 0); if (!quiet) localStorage['christmas-snowmen-score'] = top } catch (e){} say(`Score ${n.toLocaleString()}${top > n ? `, best ${top.toLocaleString()}` : ', your best'}\n${S.risks} risk${S.risks == 1 ? '' : 's'} +${S.won.toLocaleString()}, streak to x${S.top}, frozen x${S.falls}${S.falls ? ` -${S.falls*200}` : ''}\n${clock(S.t)}, best ${clock(b || S.t)}, ${acc()}% on target\n${TOUCH ? 'Tap shoot' : 'Click'} to go again`, 1e9) }
function lose(){ S.mode = 'lost'; S.falls++; S.score -= 200; S.endAt = T; snd.lost(); say('Frozen solid', 1) }
function thaw(){ for (let b of [...S.men, ...S.lumps]) drop(b); S.items = S.items.filter(i => !i.own); Object.assign(S, {men: [], lumps: [], burn: [], wraps: [], balls: [], bolas: [], mode: 'play', str: 3}); me.ice = 0; S.queue = []; if (S.end) S.end = null, S.lines++; me.vx = me.vz = 0; S.w--; S.wait = 0; S.job = null; S.over = 0; for (let i = 1; i < 5; i++) if (S.lvl[i]) S.ammo[i] = full(i); next() }
const clock = t => `${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2, '0')}`, acc = () => S.shots ? Math.round(S.hits/S.shots*100) : 0

// ---- the guns. n: how many shots (seconds, for the laser), fill: seconds for one more; by how well they were earned
const GUNS = [{s: 'lights'}, {s: 'big', n: [8, 10, 12], fill: [1.5, 1.2, .9], say: 'Big bulbs. Right through one and into the next'}, {s: 'icicle', n: [7, 9, 11], fill: [1.2, 1, .8], say: 'Icicles. Up close, they shove'},
  {s: 'strobe', n: [2, 3, 4], fill: [10, 8, 6.5], say: 'Strobe. Freezes everyone you see. Then one hit shatters them'}, {s: 'laser', n: [4.5, 6, 7.5], fill: [3.4, 2.8, 2.2], say: 'Laser. Hold it and slice'}]
const full = i => GUNS[i].n[S.lvl[i] - 1]*(1 + .5*S.extra), COLD = [.62, .82, 1], GREEN = [.2, 1, .35]
function give(i, l = 1){ let news = !S.lvl[i]; S.lvl[i] = Math.max(l, S.lvl[i]); S.ammo[i] = full(i); equip(i); return news ? GUNS[i].say : '' }
function equip(i){ if (!S.lvl[i] || S.gun == i) return; if (S.gun != 3) S.prev = S.gun; S.last = S.gun + 1; S.gun = i; S.cool = Math.max(S.cool, .14); me.draw = 1; snd.equip(i) }
function cycle(k){ let i = S.gun; do i = (i + k + 5) % 5; while (!S.lvl[i]); equip(i) }
function special(dt){
  let i = S.gun, l = S.lvl[i]; if (i == 4 ? S.ammo[4] <= 0 : S.ammo[i] < 1){ snd.empty(); equip(S.prev != i && (!S.prev || S.ammo[S.prev] >= 1) ? S.prev : 0); return }
  if (i == 4) return beam(dt, l); if (S.cool > 0) return; look2()
  if (i == 3){ if (T < S.flashT) return; S.flashT = T + (X2() ? 3.5 : 1.2); S.ammo[3]--; strobe(l); equip(S.prev); S.cool = .3; return }
  S.ammo[i]--; S.shots++; S.used[i] = T
  if (i == 1){
    S.cool = .5; me.kv += 9; snd.big(); let h = target(dir), a = muzzle().clone(); if (h.b) S.hits++; knock(h.t)
    S.fly.push({a, to: eye.clone().addScaledVector(h.d, h.t), b: h.b, lp: h.lp, ld: h.ld, n: h.n, c: RGB[S.col++ % 5], t: 0, g: 1, T: clamp(h.t/95, .02, 1.6), lost: h.far, G: {r0: .35, r: .52 + .12*l, grow: .1, v: 8, T: .6, big: 1.1, l, left: l, pop: l > 1 ? .55 + .22*l : 0}})
  } else {
    S.cool = .42; me.kv += 7; snd.ice(); let a = muzzle().clone(), w = trace(eye, dir, 27), any = false, r = V(Math.cos(me.yaw), 0, Math.sin(me.yaw)), u = r.clone().cross(dir), N = 9 + 5*l; knock(20)
    for (let k = 0; k < N; k++){
      let q = k*2.4, e = Math.sqrt((k + .3)/N)*(.1 + .012*l), d = dir.clone().addScaledVector(r, Math.cos(q)*e).addScaledVector(u, Math.sin(q)*e).normalize(), h = aimAt(eye, d, Math.max(w, 9)), t = h ? h.t : k < 5 ? trace(eye, d, 27) : 27, n = wn.clone()
      if (h){ any = true; let m = h.b; if (m.push){ let f = 60/N*(1.1 + .15*l)*(1 - h.t/40)/Math.max(.6, m.s*m.s); m.push.x += d.x*f; m.push.z += d.z*f; m.stun = Math.max(m.stun, m.big ? 0 : .3) } }
      S.fly.push({a, to: eye.clone().addScaledVector(d, t), b: h?.b, lp: h?.lp, ld: h?.ld, n, c: COLD, t: 0, g: 2, T: t/150, lost: !h && t > 26, ice: true, mute: k > 1, G: {r0: .2, r: .40 + .05*l, grow: .25, v: 2.6, T: .7, big: 0}})
    }
    if (any) S.hits++
  }
}
// iced over: ordinary bulbs glance off until something hotter cracks it
function crack(b, k){ if (!b.iced) return; if (X2()) k *= 2; b.armor -= k; if (b.armor > 0) return; b.iced = false; b.dirty = true; b.next = 0; snd.crack(b); burst(tv.copy(b.pos).setY(b.pos.y + 3*b.s), b.big ? 60 : 24, 5, .13); if (b.big) stage(b, 2) }
function shatter(b){
  if (!b.frost || !b.stun || b.dead || b.lump) return; if (b.big){ b.erode += .05; b.frost = false; b.dirty = true; snd.crunch(b); return }
  let {d, nx, ny, nz} = b, C = Array.from({length: 7}, () => [rnd()*nx, rnd()*ny, rnd()*nz]), w = .9; for (let i = 0; i < d.length; i++) if (d[i] > 0){ let x = i % nx, y = Math.floor(i/nx) % ny, z = Math.floor(i/nx/ny), p = 1e9, q = 1e9; for (let c of C){ let e = Math.hypot(x - c[0], y - c[1], z - c[2]); if (e < p) q = p, p = e; else if (e < q) q = e } if (q - p < w*2) d[i] = -b.cell }
  b.src = 3; b.stun = 0; b.dirty = true; b.next = 0; snd.crack(b); burst(tv.copy(b.pos).setY(b.pos.y + 2.8*b.s), 34, 8, .13); kill(b)
}
const knock = far => { for (let b of S.balls){ tv.subVectors(b.p, eye); let t = tv.dot(dir); if (t > 0 && t < far + 2 && tv.addScaledVector(dir, -t).length() < 1.1 + t*.05){ burst(b.p, 10, 3); b.dead = true } } }
function strobe(l){
  glare = 1; snd.flash(); S.shots++; let n = 0
  for (let b of S.men) if (alive(b)){ tv.set(b.pos.x, b.pos.y + (b.ball ? 0 : 2.6*b.s), b.pos.z).sub(eye); let d = tv.length(), e = tv.clone().divideScalar(d); if (d > 75 || e.dot(dir) < Math.cos(42*RAD) || trace(eye, e, d) < d - 2.2) continue; if (b.big && T < (b.im || 0)) continue; if (b.big) b.im = T + 6; b.stun = b.big ? 1.1 + .3*l : (2.4 + .8*l)*Math.max(.6, mul(b, 'flash')); FOE.feel(b, 'flash', tv.copy(b.pos).setY(b.pos.y + 3*b.s)); crack(b, 3); b.erode += b.big ? 0 : .035*(l - 1); b.frost = b.dirty = true; b.next = 0; b.vel.set(0, 0, 0); n++ }
  for (let b of S.balls) if (tv.subVectors(b.p, eye).normalize().dot(dir) > .75) burst(b.p, 8, 2), b.dead = true; if (n) S.hits++, tick()
}
function beam(dt, l){      // cuts where it crosses the snow; between frames too, so a quick sweep leaves no teeth
  S.ammo[4] = Math.max(0, S.ammo[4] - dt); S.used[4] = T; look2(); let d1 = TOUCH ? target(dir).d.clone() : dir.clone(), w = trace(eye, d1, 150), d0 = S.beam && T - S.beam.T < .05 ? S.beam.d : d1, n = clamp(Math.ceil(d0.angleTo(d1)/.006), 1, 9), hit = null, end = w
  for (let i = 1; i <= n; i++){
    let d = d0.clone().lerp(d1, i/n).normalize(), h = aimAt(eye, d, w); if (i == n) end = h ? h.t : w; if (!h) continue; hit = h.b; h.b.src = 4; shatter(h.b); if (!h.b.iced) h.b.erode += dt/n*(h.b.big ? .03 : .12 + .06*l)*(X2() ? 2 : 1), h.b.dirty = true; let s = h.b.s, r = Math.max([.15, .2, .27][l - 1], h.b.cell*s*.95)/s*(1 + 1.7*Math.min(1, h.b.cut/.45))*HARD()*Math.sqrt(mul(h.b, 'cut')); if (i == n && rnd() < .08) FOE.feel(h.b, 'cut', tv.copy(h.lp).applyMatrix4(h.b.m)); if (i == n) h.b.cut = Math.min(.6, h.b.cut + dt*2)
    crack(h.b, dt*2.4/n); if (h.b.iced && h.b.big){ h.b.flinch = .12; continue }
    for (let t = 0; t < (1 + .45*l)/Math.min(s, 1.5); t += r) h.b.carve(h.lp.x + h.ld.x*t, h.lp.y + h.ld.y*t, h.lp.z + h.ld.z*t, r); h.b.flinch = .12
  }
  knock(end); if (!S.beam || T - S.beam.T > .3) snd.laser(); let k = S.beam?.k || 0; k += dt; if (k > .11){ k = 0; S.shots++; if (hit) S.hits++, tick(); snd.laser(hit) } S.beam = {d: d1, T, k, to: eye.clone().addScaledVector(d1, end), snow: !!hit}
}

// ---- shooting
const eye = V(0, 0, 0), dir = V(0, 0, 0), o1 = V(0, 0, 0)
function look2(){ eye.set(me.x, me.y + 5.45, me.z); let c = Math.cos(me.pitch); dir.set(Math.sin(me.yaw)*c, Math.sin(me.pitch), -Math.cos(me.yaw)*c) }
const aimAt = (o, d, far) => { let best = far, b = null, l = null, e = null; for (let m of [...S.men, ...S.lumps]) if (!m.gone){ let t = m.ray(o, d, best); if (t < best) best = t, b = m, l = lp.clone(), e = ld.clone() } return b && {b, lp: l, ld: e, t: best} }
const HELP = () => (TOUCH ? 7 : 2.4)*RAD
// what a shot along d would hit; near misses are bent onto the snow
function target(d){
  let w = trace(eye, d, 150), n = wn.clone(), h = aimAt(eye, d, w); if (h) return {...h, d}
  let bb = null, ba = HELP(); for (let m of S.men) if (alive(m)) for (let c of MAN){ tv.set(c[0], c[1], c[2]); if (m.at(tv.x, tv.y, tv.z) < .04) continue; tv.applyMatrix4(m.m).sub(eye); let r = tv.length(), a = Math.acos(clamp(tv.dot(d)/r, -1, 1)) - Math.atan(c[3]*m.s/r); if (a < ba) ba = a, bb = tv.clone().divideScalar(r) }
  if (bb) for (let u of [.15, .3, .5, .75, 1]){ let e = d.clone().lerp(bb, u).normalize(), w2 = trace(eye, e, 150), h = aimAt(eye, e, w2); if (h) return {...h, d: e} }
  return {t: w, n, d, far: w >= 150}
}
const muzzle = () => o1.set(.26, -.2, -1.35).applyEuler(eul.set(me.pitch, -me.yaw, 0, 'YXZ')).add(eye), eul = new THREE.Euler
function shoot(){
  if (S.gun) return special(1/60); if (S.cool > 0) return; S.cool = .105; look2(); let sp = .004, d = dir.clone().add(tv.set((rnd() - .5)*sp, (rnd() - .5)*sp, (rnd() - .5)*sp)).normalize(), h = target(d), a = muzzle().clone(), ci = S.col++ % 5
  S.shots++; if (h.b) S.hits++; me.kv += 2.6; snd.shot()
  let to = eye.clone().addScaledVector(h.d, h.t), ball = S.balls.find(b => { tv.subVectors(b.p, eye); let t = tv.dot(dir); return t > 0 && t < h.t && tv.addScaledVector(dir, -t).length() < .55 + t*.02 }); if (ball){ burst(ball.p, 10, 3); ball.dead = true; if (!h.b) S.hits++; tick(); to = ball.p.clone() }
  S.fly.push({a, to, b: ball ? null : h.b, lp: h.lp, ld: h.ld, n: h.n, c: RGB[ci], t: 0, g: 0, T: clamp(a.distanceTo(to)/190, .02, .9), lost: h.far || !!ball})
}
function toss(){
  if (S.mode != 'play' || S.str < 1) return; S.str--; look2(); let h = target(dir); S.shots++; me.kv += 5; snd.toss(); let a = muzzle().clone(), d = eye.clone().addScaledVector(h.d, h.t).sub(a).normalize(); S.bolas.push({p: a, v: d.multiplyScalar(85).add(tv.set(0, 1.2, 0)), t: 0, aim: h.b})
}
function through(e){      // a big bulb comes out of the back and goes on into whoever is behind; a well-earned one bursts on the way out
  let G = e.G, b = e.b; if (!G.big) return letGo(e); if (G.pop && !b.iced){ b.carve(e.lp.x, e.lp.y, e.lp.z, G.pop/b.s); burst(tv.copy(e.lp).applyMatrix4(b.m), 16, 6) }
  let o = e.lp.clone().applyMatrix4(b.m), d = e.ld.clone().transformDirection(b.m), h = null; if (G.left > 0) for (let m of S.men) if (m != b && alive(m)){ let v = V(0, 2.6, 0).applyMatrix4(m.m).sub(o), l = v.length(); if (l > 26 || v.dot(d)/l < .86) continue; let q = m.ray(o, v.divideScalar(l), 30); if (q < (h?.t || 30)) h = {t: q, b: m, lp: lp.clone(), ld: ld.clone()} }
  if (!h) return letGo(e); S.fly.push({a: o, to: h.lp.clone().applyMatrix4(h.b.m), b: h.b, lp: h.lp, ld: h.ld, n: UP, c: e.c, t: 0, g: 1, T: clamp(h.t/95, .02, .5), G: {...G, left: G.left - 1}})
}
const embed = (b, lp, ld, c, G) => S.burn.push({b, lp: lp.clone(), ld: ld.clone(), c, t: 0, G})
function stick(p, c, k = .22, life = 40){ p = p.clone(); if (S.bulbs.length > 300){ let q = S.bulbs.shift(); warm(q.p, -q.k) } S.bulbs.push({p, c, k, t: T, die: T + life*(.85 + rnd()*.3), s: k > .8 ? .17 : .085}); warm(p, k) }
function burst(p, n, v, s = .09){ if (quiet) return; for (let i = 0; i < n && S.bits.length < 400; i++) S.bits.push({p: V(p.x + (rnd() - .5)*.5, p.y + (rnd() - .5)*.5, p.z + (rnd() - .5)*.5), v: V((rnd() - .5)*v*2, rnd()*v, (rnd() - .5)*v*2), s: s*(.4 + rnd()), t: 0, life: .7 + rnd()*.8}) }
function wrapUp(b, y){      // round the body at this height, then in through it
  let R = [], c = y > HEAD - .25 ? .4 : .02; for (let i = 0; i < 16; i++){ let a = i/16*Math.PI*2, r = 2.2; while (r > .05 && b.at(Math.sin(a)*r, y, Math.cos(a)*r + c) <= 0) r -= .05; R.push(r + .03) } S.wraps.push({b, y, R, r: 0, t: 0, c: S.col++}); b.src = 5; b.wrap = 3*Math.max(.35, mul(b, 'web')); FOE.feel(b, 'web', tv.copy(b.pos).setY(b.pos.y + 3*b.s))
}
function blast(h){
  let s = STR[h]; if (s.on || !s.L.length || !powered()) return; s.on = T; houseOn(h); snd.blast(); me.shake = 1; flash = 1; let cx = yardX(h)
  for (let b of S.men) if (alive(b) && Math.abs(b.pos.x - cx) < 42){ b.src = 8; crack(b, 3); b.erode += b.big ? .04 : .2; b.stun = 2.5; b.dirty = true; b.next = 0; burst(tv.copy(b.pos).setY(b.pos.y + 3), 14, 6) }
  for (let x = cx - 14; x < cx + 14; x += 5) for (let z = 4; z < 24; z += 5) warm({x, y: 0, z}, .5); say('')
}
let flash = 0, glare = 0
// ---- the power: flickers, then the whole block goes. The switch that brings it back is the far one, and some of them stand in the dark on the way.
// Out of the light you slowly freeze over; bulbs you shoot ahead keep you warm, slow them down and show where they are
const SWITCH = [[229, 21], [346, 21]], powered = () => S.pow != 'off', lit = () => heat[hc(me.x, me.z)] > .07, LEVER = 5
function power(dt){
  let c = S.opt?.cut, a = look.air; if (X2()) c = Math.min(c || 1e9, S.blow); if (S.mode == 'play' && S.pow == 'on' && c && !S.cutDone && S.prep <= 0 && (S.since += dt) > c) cutIt()
  if (S.pow == 'warn'){ S.powT += dt; let n = [0, .75, 1.35].filter(t => S.powT > t).length; if (n > S.clunk) S.clunk = n, snd.clunk(); a.town = [.12, .5, .92].some((t, i) => S.powT > [0, .75, 1.35][i] && S.powT < t + .12) ? .1 : 1; if (S.powT > 1.9) dark() }
  if (S.pow == 'off' && S.sw){ S.powT += dt; let p = S.sw, near = Math.hypot(p[0] - me.x, p[1] - me.z) < 6; if (S.mode == 'play' && near){ if ((S.lever || 0) % 1 + dt >= 1) snd.clunk(); S.lever += dt; if (S.lever > LEVER) light() } else if (S.powT % 5 < dt) snd.buzz({x: p[0], z: p[1]}) }
}
function cutIt(){ S.pow = 'warn'; S.powT = 0; S.cutDone = true; S.clunk = 0 }
function lurkers(){      // asleep on the straight way to the switch, fewer out on the road
  let [x, z] = S.sw, D = Math.hypot(x - me.x, z - me.z), e = Math.sign(x - me.x), L = (S.opt.lurk || 'w3 s w').split(' ').flatMap(d => Array(+d.slice(1) || 1).fill(CODE[d[0]])); if (S.skill > 1) L.push('walk', 'walk'); if (S.skill > 2) L.push('stare', 'walk'); if (S.skill < 0) L = L.slice(0, 3)
  L.forEach((k, i) => { let u = Math.max(24/D, mix(.32, .9, (i + .5)/L.length)); if (u > .95) return; let road = i % 3 == 2, b = man(k, me.x + (x - me.x)*u, road ? 44 + i*5 % 12 : mix(me.z, z, u)*.4 + 25*.6 + (i % 2 ? 4 : -4)); b.wake = 0; b.lurk = true; b.v *= 1.15 })
}
function dark(){ S.pow = 'off'; S.powT = 0; S.lever = 0; S.sw = Math.abs(SWITCH[0][0] - me.x) > Math.abs(SWITCH[1][0] - me.x) ? SWITCH[0] : SWITCH[1]; lurkers(); Object.assign(look.air, {town: 0, torch: 20, amb: AIR.amb.map(v => v*.45)}); for (let h of YARDS) if (STR[h].L.length) look.house(h, {lights: false, windows: false}); snd.outage(); me.shake = .5; say(S.dark++ ? 'Power is out. The far switch' : 'Power is out. Get to the far switch.\nShoot lights ahead to stay warm', 6) }
function light(){ S.pow = 'on'; Object.assign(look.air, {town: 1, torch: AIR.torch, amb: AIR.amb}); for (let h of YARDS) if (STR[h].L.length) houseOn(h); flash = .7; snd.lever(); S.sw = null; for (let b of S.men) if (alive(b)){ b.lurk = false; if (b.big && S.stage == 3) stage(b, 4) } if (S.mode == 'play' && !S.finale) say(S.stage == 4 ? 'The light cracked him. Here he comes.\nString him up and go for the neck' : 'Lights back on', S.stage == 4 ? 6 : 2) }

// ---- lights along a gutter or a gable. Hold and follow the edge: how close and how evenly is how good the gun gets
const GRADE = ['', 'Sloppy', 'Neat', 'Perfect'], grade = q => q >= .88 ? 3 : q >= .68 ? 2 : 1
const jobNow = () => { if (S.mode != 'play' || S.prep <= 0 || S.end || S.going || !S.opt.job) return null; if (S.job) return S.job.E; let L = EDGE[yard()], d = S.done, now = L.find(E => d[E.h + '-' + E.i]?.w == S.w); return now ? d[now.h + '-' + now.i].l < 3 && d[now.h + '-' + now.i].n < 3 ? now : null : L.find(E => !d[E.h + '-' + E.i]) || null }
const along = (J, s) => { let {P, A, len} = J.E, t = clamp(J.rev ? len - s : s, 0, len), i = 1; while (i < A.length - 1 && A[i] < t) i++; return P[i - 1].clone().lerp(P[i], (t - A[i - 1])/(A[i] - A[i - 1] || 1)) }
const jobAt = () => { let E = jobNow(); if (!E) return null; if (S.job) return along(S.job, Math.min(E.len, S.job.s + 1.1)); let [a, b] = [E.P[0], E.P.at(-1)]; look2(); return tv.subVectors(a, eye).normalize().dot(dir) > tw.subVectors(b, eye).normalize().dot(dir) ? a : b }
function decorate(dt){      // true while the trigger is hanging lights and not shooting
  if (S.lift) return true; let E = jobNow(); if (!E) return false; look2(); let J = S.job
  if (!J){ let a = jobAt(), k = '' + E.h + '-' + E.i; if (tv.subVectors(a, eye).normalize().dot(dir) < Math.cos((TOUCH ? 7 : 4)*RAD)) return false; J = S.job = {E, k, rev: a == E.P.at(-1), s: 0, v: 0, N: [], bad: 0, off: false, t: T}; S.prep = Math.max(S.prep, 20); STR[E.h].L = STR[E.h].L.filter(p => p.k != k); STR[E.h].W = STR[E.h].W.filter(w => w[0].k != k); say(''); snd.hook() }
  let b = 9, at = J.s, off = 0; for (let s = Math.max(0, J.s - 1.5); s <= Math.min(E.len, J.s + 4); s += .2){ let p = along(J, s), t = tv.subVectors(p, eye).dot(dir); tv.copy(eye).addScaledVector(dir, t).sub(p); let d = tv.length(); if (d < b){ b = d; at = s; let q = along(J, Math.min(E.len, s + .3)).sub(along(J, Math.max(0, s - .3))).normalize(), up = Math.abs(q.x); off = tv.y*up - tv.x*q.y*Math.sign(q.x || 1) } }
  J.off = b > 2.6; J.held = T; if (J.off) return true; let ds = Math.max(0, at - J.s), dead = TOUCH ? .5 : .28; J.v += (ds/dt - J.v)*Math.min(1, dt*6); let to = J.s + ds
  while (J.N.length*.4 <= to){ let dev = Math.sign(off)*Math.max(0, Math.abs(off) - dead), sag = clamp((J.v - 6.5)/11, 0, 1); J.N.push([dev, sag]); J.bad += clamp(Math.abs(dev)/1.1 + sag*.9, 0, 1); if (J.N.length % 5 == 0) snd.clip(J.N.length) }
  J.q = 1 - J.bad/J.N.length; J.s = to; if (J.s > E.len - .5) hungIt(); return true
}
const spots = J => J.N.map(([dev, sag], i) => { let s = i*.4, u = (s/3.2)%1, p = along(J, s), q = along(J, Math.min(J.E.len, s + .3)).sub(along(J, Math.max(0, s - .3))).normalize(), up = Math.abs(q.x); p.y += dev*up - (.12 + sag*1.5)*4*u*(1 - u); p.x -= dev*q.y*Math.sign(q.x || 1); p.k = J.k; return p })
function hungIt(part = 1){
  let J = S.job, h = J.E.h, q = J.q*part, l = part < 1 ? 1 : grade(q), old = S.done[J.k], st = STR[h], P = spots(J).filter((_, i) => i % 2 == 0); S.job = null; S.lift = true;      // let go before anything else happens
  P.forEach((p, i) => { if (i) st.W.push([P[i - 1], p]) }); st.L.push(...P); st.mid = P[P.length >> 1].clone(); st.on = 0; houseOn(h); snd.done(l); flash = .35
  let g = old ? old.g : [1, 2, 3, 4].find(i => !S.lvl[i]), best = Math.max(l, old?.l || 0), up = !old || l > old.l; S.done[J.k] = {g, l: best, w: S.w, n: (old?.n || 0) + 1}; if (g && up){ S.lvl[g] = best; S.ammo[g] = full(g); S.used[g] = 0; equip(g) }
  say(`${GRADE[l]}, ${Math.round(q*100)}%\n${!old ? GUNS[g]?.say || '' : up ? 'Stronger now' : 'The first one was better. You keep it'}`, 6); S.prep = Math.min(S.prep, best > 2 ? 7 : 14)
}

// ---- a string across the street. E takes an end where a ring shows, E or walking up to it hooks the other end on. It holds them until too many push
const ANCH = [[309.3, 29.3, .55], [328.2, 30.7, .35], [269.8, 28.9, 1.15], [351.7, 25.5, 1.15], [220, 29.8, 1.15], [335.7, 70.6, 1.9], [295.5, 70.6, 1.7], [252.8, 69.5, 1.05], [215, 70.1, 1.8], [224.1, 70.7, .35]].concat(POSTS.slice(16).filter(p => p[1] > 20 && p[1] < 35 || p[1] > 65 && p[1] < 80)).map(([x, z, r]) => ({x, z, r})).concat(YARDS.flatMap(h => [houses[h].x0 + .4, houses[h].x1 - .4].map(x => ({x, z: houses[h].f, r: .35, wall: true}))))
const REACH = 18, span = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), hookOn = (a, b) => { let l = span(a, b); return V(a.x + (b.x - a.x)/l*a.r, ground(a.x + (b.x - a.x)/l*a.r, a.z + (b.z - a.z)/l*a.r) + 3.5, a.z + (b.z - a.z)/l*a.r) }
const fits = (a, b) => { let l = span(a, b); return a != b && l > 7 && l < 50 && !(a.wall && b.wall && Math.abs(a.x - b.x) > 17) && !S.hung.some(L => L.a == a && L.b == b || L.a == b && L.b == a) }
// where one would do most good now: between this yard and the way they come
function pair(h, o){ if (!o.road) return null; let e = o.road == 2 ? S.w % 2 ? -1 : 1 : o.road, cx = yardX(h), best = null, m = 99; for (let a of ANCH) for (let b of ANCH) if (a.z < 40 && b.z > 60 && fits(a, b)){ let x = ((a.x + b.x)/2 - cx)*e, l = span(a, b) + Math.abs(x - 20)*.4; if (x > 4 && x < 38 && l < m) m = l, best = [a, b] } return best }
function spotAt(){      // what E would do here, always the nearest sensible thing to where you point
  if (S.mode != 'play' || S.w < 1) return null; let P = S.pair && (S.end || S.lines > 0) && (S.end || !S.opt.job || !jobNow() || S.done[jobNow().h + '-' + jobNow().i]) && fits(...S.pair) ? S.pair : null, dist = a => Math.hypot(a.x - me.x, a.z - me.z), ring = S.end ? P && (S.end == P[0] ? P[1] : S.end == P[1] ? P[0] : null) : P && (dist(P[0]) < dist(P[1]) ? P[0] : P[1])
  if (S.end) ring ||= ANCH.filter(a => fits(S.end, a) && a.z > 60 != S.end.z > 60).sort((a, b) => span(S.end, a) - span(S.end, b))[0]
  let best = null, m = 1; for (let a of ANCH) if (S.end ? fits(S.end, a) && (!ring || a == ring || dist(a) < REACH*.7) : dist(a) < REACH){ let d = dist(a), off = Math.abs(Math.atan2(Math.sin(Math.atan2(a.x - me.x, me.z - a.z) - me.yaw), Math.cos(Math.atan2(a.x - me.x, me.z - a.z) - me.yaw))), k = (off/(d < 5 ? 3 : .55) + d*.004)*(a == ring ? .35 : 1); if (k < m) m = k, best = a }
  if (S.end){ if (ring && (!best || dist(ring) < REACH)) best = ring; return {a: S.end, b: best, ring: best || ring, near: best && dist(best) < REACH, d: best ? dist(best) : 0} }
  if (S.lines < 1) return best ? {no: 'No long string left. More next wave', ring: null} : null
  if (!best) return ring ? {ring, far: true} : null
  let to = ring == best ? P[P[0] == best ? 1 : 0] : ANCH.filter(b => fits(best, b)).sort((x, y) => (x.z > 60 != best.z > 60 ? 0 : 30) + span(best, x) - (y.z > 60 != best.z > 60 ? 0 : 30) - span(best, y))[0]; return to ? {a: null, b: best, to, ring: best, near: true} : null
}
let why = '', whyT = 0; const no = t => { why = t; whyT = 1.8; snd.empty() }
function use(){
  if (S.mode != 'play') return; let q = spotAt(); if (!q) return no(S.w < 1 ? 'Nothing to hang yet' : S.end ? 'No tree that way' : S.lines ? 'Go up to a tree or a lamp post' : 'No long string left. More next wave'); if (q.no) return no(q.no)
  if (S.end){ if (q.near) return hang(S.end, q.b); if (Math.hypot(S.end.x - me.x, S.end.z - me.z) < 9) return unhang(); return no(q.b ? `Closer. ${Math.ceil(q.d - REACH)} ft to go` : 'Point at a tree or a post') }
  if (!q.near) return no(`Go up to the ringed ${q.ring.wall ? 'corner' : 'tree'}`); S.end = q.b; S.lines--; snd.hook(); if (S.taught < 1) S.taught = 1, say('Now take it over the road', 5)
}
function unhang(){ if (S.end) S.end = null, S.lines++, snd.empty() }
function lineOf(a, b){ let p = hookOn(a, b), q = hookOn(b, a), len = Math.hypot(q.x - p.x, q.z - p.z), n = Math.round(len/1.1); return {a, b, p, q, len, n, ux: (q.x - p.x)/len, uz: (q.z - p.z)/len, off: new Float32Array(n + 1), hp: 10, w: 0, bump: [], on: new Map, shake: 1} }
function hang(a, b){ let q = hookOn(b, a); S.hung.push(lineOf(a, b)); S.end = null; S.new = true; if (S.hung.length > 5) takeDown(S.hung.shift()); snd.hook(); snd.wrap(q); if (S.taught < 2) S.taught = 2, say('It holds them back. Keep it between you and them', 5) }
const nodeAt = (L, i, v) => { let u = i/L.n; v.lerpVectors(L.p, L.q, u); let g = ground(v.x, v.z); v.y = mix(v.y, g + 2.75, 4*u*(1 - u)) + Math.sin(T*30 + i)*L.shake*.12; v.x -= L.uz*L.off[i]; v.z += L.ux*L.off[i]; return v }
function press(b, ox, oz, dt){      // he can't get past a string: he leans on it, it gives, and it burns into him
  let p = b.pos; for (let L of S.hung){
    let nx = -L.uz, nz = L.ux, side = L.on.get(b) || ((ox - L.p.x)*nx + (oz - L.p.z)*nz < 0 ? -1 : 1), u = ((p.x - L.p.x)*L.ux + (p.z - L.p.z)*L.uz)/L.len; if (u < -.03 || u > 1.03){ L.on.delete(b); continue }
    let strain = 1 - L.hp/10, give = (.4 + 2*strain)*clamp(4*u*(1 - u), .15, 1), R = 1.0*b.s, d = ((p.x - L.p.x)*nx + (p.z - L.p.z)*nz)*side; let t0 = ((ox - L.p.x)*L.ux + (oz - L.p.z)*L.uz), t1 = ((p.x - L.p.x)*L.ux + (p.z - L.p.z)*L.uz), across = ((me.x - L.p.x)*nx + (me.z - L.p.z)*nz)*side < 0
    if (across && d < R + 6 && b.phase != 'go'){ let t = clamp(mix(t0, t1, .15), 1.2, L.len - 1.2); p.x += L.ux*(t - t1); p.z += L.uz*(t - t1); t1 = t }      // no squeezing round the end
    if (d > R + 1) L.on.delete(b); else L.on.set(b, side); if (d > R - give + .02){ if (d < R) L.bump.push([u, side*(d - R)]); continue } let t = t1, e = (R - give)*side; p.x = L.p.x + L.ux*t + nx*e; p.z = L.p.z + L.uz*t + nz*e; L.bump.push([u, -side*give])
    if (b.phase == 'go'){ L.hp -= 1.4; FOE.halve(b); L.shake = 1; snd.twang(p); burst(tv.set(p.x, p.y, p.z), 8, 3); continue }
    if (b.stun || b.still) continue; L.w += (b.big ? 4.6 : b.s < .6 ? .35 : b.s < .9 ? .6 : 1)*(powered() ? 1 : 1.6); if (!powered()) continue; b.erode += dt*.02/b.s; b.hold = (b.hold || 0) + dt; b.dirty = true; b.src = 6; if (S.taught < 3) S.taught = 3, say('Got them. Shoot', 3)
    if (T > (b.burnt || 0)){ b.burnt = T + .13; L.shake = Math.max(L.shake, .35); let y = ground(p.x, p.z) + 2.8, k = Math.max(.05, R - .1 - b.hold*.055); tv.set(p.x - nx*side*k, y, p.z - nz*side*k).applyMatrix4(b.inv); b.carve(tv.x, tv.y, tv.z, .27/b.s); if (rnd() < .3) snd.creak(p); if (rnd() < .25) burst(tw.set(p.x - nx*side*R, y, p.z - nz*side*R), 1, 1.5) }
  }
}
function takeDown(L){ for (let i = 0; i <= L.n; i++) S.falling.push({p: nodeAt(L, i, V(0, 0, 0)), vy: 1, c: RGB[i % 5]}) }
function strings(dt){
  for (let L of S.hung){
    L.hp = Math.min(10, L.hp - dt*(L.w <= 0 ? -.2 : L.w <= 3.2 ? .3*L.w : .85*L.w)); L.shake = Math.max(L.hp < 3 && L.w ? .5 : 0, L.shake - dt*2); L.w = 0
    for (let i = 0; i <= L.n; i++){ let t = 0, u = i/L.n; for (let [v, d] of L.bump){ let k = u < v ? u/Math.max(v, .02) : (1 - u)/Math.max(1 - v, .02); if (Math.abs(d*k) > Math.abs(t)) t = d*k } L.off[i] += (t - L.off[i])*Math.min(1, dt*14) } L.bump = []
    if (L.hp <= 0){ L.done = true; let m = nodeAt(L, L.n >> 1, V(0, 0, 0)); snd.snap(m); S.red.push({p: m, t: T}); takeDown(L); say('It snapped. Too many on it', 2.5); if (!S.pair) S.pair = pair(yard(), S.opt) }
  } S.hung = S.hung.filter(L => !L.done); S.red = S.red.filter(r => T - r.t < 2.5)
  if (S.end){ let q = spotAt(); if (q?.b && Math.hypot(q.b.x - me.x, q.b.z - me.z) < 5.5 + q.b.r) hang(S.end, q.b) } whyT -= dt
}
function drawStrings(){
  let v = V(0, 0, 0), was = V(0, 0, 0), g0 = V(0, 0, 0), g1 = V(0, 0, 0)
  for (let L of S.hung){ let low = L.hp < 3.5; for (let i = 0; i <= L.n; i++){ nodeAt(L, i, v); if (i) wire(was, v, 1.3); if (powered()) LB.push([v.x, v.y, v.z, low && Math.sin(T*22 + i) < 0 ? dim(RGB[i % 5], .3) : RGB[i % 5], .1]); was.copy(v) } for (let i = 0; i <= 14; i++){ g1.lerpVectors(L.p, L.q, i/14); g1.y = ground(g1.x, g1.z) + .05; if (i) gold(g0, g1); g0.copy(g1) } }
  for (let r of S.red) LB.push([r.p.x, r.p.y, r.p.z, [1, .1, .05], (T - r.t)%.5 < .3 ? .22 : .05])
  let line = (a, b, lit) => { let l = a.distanceTo(b), n = Math.max(2, Math.round(l/1.3)); for (let i = 0; i <= n; i++){ let u = i/n; v.lerpVectors(a, b, u); v.y = Math.max(ground(v.x, v.z) + .15, v.y - Math.min(1.6, l*.05)*4*u*(1 - u)); if (i && lit) wire(was, v, 1.2); LB.push([v.x, v.y, v.z, lit ? dim(RGB[i % 5], powered() ? 1 : .08) : dim([1, .75, .35], .35 + .2*Math.sin(T*6 - i*.7)), lit ? .09 : .06]); was.copy(v) } }
  let q = spotAt(); if (S.end){ let hand = V(me.x + Math.cos(me.yaw)*.9 + Math.sin(me.yaw)*1.2, me.y + 3.4, me.z + Math.sin(me.yaw)*.9 - Math.cos(me.yaw)*1.2); line(hookOn(S.end, {x: me.x, z: me.z}), hand, true); if (q?.b) line(hand, hookOn(q.b, S.end), false) } else if (q?.near) line(hookOn(q.b, q.to), hookOn(q.to, q.b), false)
  if (q?.ring && powered()){ let a = q.ring, k = .75 + .25*Math.sin(T*7), y = ground(a.x, a.z + (a.wall ? 1 : 0)); for (let j = 0; j < 2; j++) for (let i = 0; i < 12; i++){ let c = i/12*Math.PI*2, R = a.r + .22; LB.push([a.x + Math.cos(c)*R, y + 3.2 + j*.7, a.z + Math.sin(c)*R, dim([1, .7, .2], k), .09]) } }
}

// ---- the big one, in four parts. 1: iced over, crack him. 2: open, he calls the small ones. 3: he puts the power out and ices over again; the switch cracks him. 4: he runs, and a string holds him
function stage(b, n){
  if (b.stage == n) return; b.stage = S.stage = n; b.cd = 1.5; snd.stomp(b); me.shake = Math.max(me.shake, .8)
  if (n == 2) say('Open. Now melt him', 4)
  if (n == 3){ b.iced = true; b.armor = 1e9; mend(b); if (S.pow == 'on') cutIt(); say('He is freezing over again', 4) }
  if (n == 4){ b.iced = false; for (let i = 0; i < b.d.length; i++) b.d[i] -= .13; mend(b); b.v = 6.2; b.dirty = true; S.lines = Math.max(1, S.lines); S.pair = pair(yard(), {road: b.pos.x > me.x ? 1 : -1}) }
}
function again(b){      // twice he grows a new head, quicker and angrier each time, and calls whoever is left
  b.heads = (b.heads ?? 2) - 1; if (b.heads < 0) return false; S.heads = b.heads; mend(b); face(b, .13); b.v += 1; b.cd = .8; b.stun = 0; b.frost = false; snd.stomp(b); me.shake = Math.max(me.shake, .8); say(b.heads ? 'He grew a new head. Twice more' : 'Another head. Once more', 3); S.lines = Math.max(1, S.lines)
  for (let [k, x, z] of [['iced', -18, 46], ['iced', 18, 46], ['walk', 0, 52], ['roll', 26, 40]]) if (up1() < 12) man(k, clamp(b.pos.x + x, X0, X1), z).wake = 0; return true
}
function mend(b){ let thin = b.stage == 4 ? .13 : 0; for (let i = 0; i < b.d.length; i++) if (b.d[i] < b.d0[i] - thin) b.d[i] = b.d0[i] - thin; b.erode = 0; b.dirty = true; b.next = 0 }
function finale(){      // dark for a moment, then every house and every tree on the block
  S.finale = T; S.queue = []; S.end = null; S.sw = null; S.pow = 'off'; look.air.town = 0; for (let h of YARDS) look.house(h, {lights: false, windows: false}); say(''); snd.outage(); me.shake = 1
  for (let m of S.men) if (!m.big && alive(m)) m.erode = 1
}
function allLit(){
  S.pow = 'on'; Object.assign(look.air, {town: 1, torch: AIR.torch, amb: AIR.amb}); allOn(); flash = 1; me.shake = .6; snd.blast(); S.hung = []; let far = ANCH.filter(a => a.z > 60), near = ANCH.filter(a => a.z < 40 && !a.wall)
  for (let a of near) for (let b of far) if (fits(a, b) && S.hung.length < 7) S.hung.push(lineOf(a, b)); for (let i = 0; i < near.length; i++){ let b = near.filter(b => b.x > near[i].x).sort((a, b) => a.x - b.x)[0]; if (b && fits(near[i], b)) S.hung.push(lineOf(near[i], b)) }
  for (let h of YARDS){ let st = STR[h]; st.on = 0; for (let E of EDGE[h]) if (!S.done[E.h + '-' + E.i]){ let was = null; for (let i = 0; i < E.P.length; i += 3){ st.L.push(E.P[i]); if (was) st.W.push([was, E.P[i]]); was = E.P[i] } } }
}

// ---- melting
function process(b){
  let burn = S.burn.filter(e => e.b == b), d = b.d; if (b.erode > 0){ for (let i = 0; i < d.length; i++) d[i] -= b.erode; b.erode = 0 }
  let L = b.parts(), main = L[0]; if (!main || main[1] < 8){ b.n = 0; return vanish(b) }
  if (b.big && !b.dead && b.stage < 4){ if (b.iced) mend(b); else if (b.head0 && main[3] < b.head0*.4 || main[1] < b.n0*.5) stage(b, 3); if (b.iced) L = b.parts(), main = L[0] }
  let head = L.reduce((m, p) => p[3] > (m?.[3] || 0) ? p : m, null)
  for (let p of L.slice(1)){ if (!b.lump && !b.dead && p[1] > b.n0*.025 || p[1] > b.n0*.08) split(b, p, p == head); for (let i = 0; i < d.length; i++) if (lab[i] == p[0]) d[i] = -b.cell; if (p[1] <= b.n0*.025) burst(tv.copy(b.pos).setY(b.pos.y + 2*b.s), 4, 3) }
  for (let it of S.items) if (it.own == b && b.at(it.in.x, it.in.y, it.in.z) <= 0) loosen(it)
  let was = b.n; b.n = main[1]; if (!b.dead && !b.lump) { let v = (was - b.n)*(b.cell*b.s)**3; S.tally[b.src ?? 7][0] += v; if (b.frost) S.tally[3][0] += v }
  if (b.lump){ if (b.n < 25) return vanish(b) }
  else {
    b.head0 ||= Math.max(1, main[3]); b.base = Math.max(0, b.oy + (main[2] - .5)*b.cell); let low = 0, lo0 = b.low0, X = b.nx; { let r = Math.round((1.7 - b.oy)/b.cell); for (let k = 0; k < b.nz; k++) for (let i = (k*b.ny)*X, e = i + r*X; i < e; i++) if (d[i] > 0) low++ } b.low0 ||= low; b.legs = low/b.low0
    if (b.legs < .3 && !b.dead && !b.fell){ b.fell = true; snd.crunch(b); burst(b.pos, 12, 3) }
    if (!b.dead && (!b.ball && main[3] < b.head0*.22 || b.n < b.n0*.24)){ if (b.big && b.stage == 4 && again(b)) return b.build(burn); kill(b) }
  }
  b.build(burn)
}
function split(b, p, isHead){
  let c = new Snow(null, b.cell, b.s, b); let n = 0, x = 0, y = 0, z = 0; for (let i = 0; i < c.d.length; i++) if (lab[i] != p[0]) c.d[i] = Math.min(c.d[i], -b.cell*.5); else { n++; x += i % c.nx; y += Math.floor(i/c.nx)%c.ny; z += Math.floor(i/c.nx/c.ny) }
  let w = c.cell; c.piv.set(c.ox + x/n*w, c.oy + y/n*w, c.oz + z/n*w); c.pos.copy(c.piv).applyMatrix4(b.m); c.q.copy(b.q); Object.assign(c, {lump: true, n0: b.n0, n, r: Math.cbrt(n*w*w*w*.239)*c.s*.92, vel: V((rnd() - .5)*4 + (b.pos.x - me.x)*.08, 2.4, (rnd() - .5)*4 + (b.pos.z - me.z)*.08), born: T, low: true}); c.place(); scene.add(c.mesh); S.lumps.push(c)
  for (let it of S.items) if (it.own == b){ let i = Math.round((it.in.x - b.ox)/w), j = Math.round((it.in.y - b.oy)/w), k = Math.round((it.in.z - b.oz)/w); if (lab[(k*b.ny + j)*b.nx + i] == p[0]) it.own = c }
  for (let e of S.burn) if (e.b == b){ let i = clamp(Math.round((e.lp.x - b.ox)/w), 0, b.nx - 1), j = clamp(Math.round((e.lp.y - b.oy)/w), 0, b.ny - 1), k = clamp(Math.round((e.lp.z - b.oz)/w), 0, b.nz - 1); if (lab[(k*b.ny + j)*b.nx + i] == p[0]) e.b = c }
  c.build([]); snd.crunch(b)
}
function loosen(it){ let b = it.own; it.own = null; it.p = it.lp.clone().applyMatrix4(b.m); it.wq = b.q.clone().multiply(it.q); it.s *= b.s; it.v = V((rnd() - .5)*4, 2 + rnd()*2, (rnd() - .5)*4); it.w = V(rnd() - .5, rnd() - .5, rnd() - .5).normalize(); it.t = 0 }
function vanish(b){ if (b.big && !b.dead) kill(b); for (let it of S.items) if (it.own == b) loosen(it); for (let e of S.burn) if (e.b == b) letGo(e); S.burn = S.burn.filter(e => e.b != b); S.wraps = S.wraps.filter(w => w.b != b); drop(b); S.men = S.men.filter(m => m != b); S.lumps = S.lumps.filter(m => m != b) }
function letGo(e){ let p = e.lp.clone().applyMatrix4(e.b.m); S.falling.push({p, vy: 0, c: e.c, k: e.G?.big, ice: e.c == COLD}) }
function kill(b){ b.dead = T; S.killed++; streak(b); S.top = Math.max(S.top, mult()); S.score += (b.big ? 500 : b.s < .6 ? 5 : 10)*mult()*(X2() ? 2 : 1); S.tally[b.src ?? 7][1]++; tick(true); snd.kill(b); burst(tv.copy(b.pos).setY(b.pos.y + 2*b.s), b.big ? 80 : 26, 5); S.pud.push({p: b.pos.clone(), r: .5, R: 1.9*b.s, t: rnd()*6, b: T}); if (S.pud.length > 70) S.pud.shift(); if (b.big) finale() }

// ---- worth the risk? The breaker can be overloaded before a wave: twice the damage, and the power will probably blow. The bell calls the next wave onto the last one: every gun holds more, for good.
// Melting them close by without being struck builds a streak, and each one melted then refills the guns
const BELL = {20: [272, 24], 21: [310, 22]}, X2 = () => S.over == S.w && S.over > 0, HARD = () => (X2() ? 1.3 : 1)*(1 + .14*S.extra), sign = (a, b) => { let c = document.createElement('canvas'); c.width = 640; c.height = 200; let g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 640, 200); g.textAlign = 'center'; g.fillStyle = '#ffc46a'; g.font = '56px system-ui, sans-serif'; g.fillText(a, 320, 82, 610); g.fillStyle = '#fff'; g.font = '44px system-ui, sans-serif'; g.fillText(b, 320, 152, 610); let t = new THREE.CanvasTexture(c), m = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2), new THREE.MeshBasicMaterial({map: t, side: THREE.DoubleSide})); m.material.color.setScalar(2.2); m.visible = false; m.frustumCulled = false; scene.add(m); return m }
const SIGN = {over: sign('Shoot: guns x2, never empty', 'The power may blow'), bell: sign('Shoot: every gun up a level', 'Next wave comes now')}
const OFF = V(0, 0, 0); function offer(){
  if (S.mode != 'play' || S.going || !powered() || S.finale) return null
  if (S.w > 0 && S.prep > 0 && !S.over){ let cx = yardX(yard()), [x, z] = Math.abs(SWITCH[0][0] - cx) < Math.abs(SWITCH[1][0] - cx) ? SWITCH[0] : SWITCH[1]; return {k: 'over', p: OFF.set(x, ground(x, z) + 4, z)} }
  let n = WAVES[S.w + 1], b = BELL[yard()]; if (b && n && n[0] == yard() && !n[3].job && S.prep <= 0 && !S.queue.length && up1() > 1) return {k: 'bell', p: OFF.set(b[0], ground(...b) + 4.8, b[1] + .75)}
  return null
}
function offers(dt){      // hold fire on it for a moment, so a stray shot never takes it
  let o = offer(); S.offer = o; if (!o){ S.take = 0; return } look2(); let d = tv.subVectors(o.p, eye), l = d.length(), on = firing && !S.job && !S.lift && d.divideScalar(l).dot(dir) > Math.cos(Math.max(Math.atan(1.3/l), (TOUCH ? 4 : 2)*RAD)) && !aimAt(eye, dir, l); S.take = on ? (S.take || 0) + dt : Math.max(0, (S.take || 0) - dt*2); if (S.take < .9) return
  S.take = 0; me.shake = .5
  if (o.k == 'over'){ S.over = S.w; S.risks++; for (let i = 1; i < 5; i++) if (S.lvl[i]) S.ammo[i] = full(i); S.blow = rnd() < .6 ? 14 + rnd()*14 : 1e9; snd.lever(); burst(o.p, 20, 8); say('Overloaded. Twice as hard, never empty.\nGet through it unfrozen for +300', 4) }
  else { S.extra++; S.risks++; S.won += 500; S.score += 500; if (X2()) S.over++; for (let i = 1; i < 5; i++) if (S.lvl[i]) S.lvl[i] = Math.min(3, S.lvl[i] + 1), S.ammo[i] = full(i); snd.bell(o.p); S.early = true; S.wait = 0; next(); say('Every gun up a level, +500.\nHere they come', 3) }
}
function streak(b){ let d = Math.hypot(b.pos.x - me.x, b.pos.z - me.z), was = mult(); S.streak = Math.min(4, S.streak + (d < 16 ? .5 : d < 25 ? .25 : .06)); let m = mult(); if (m > 1){ for (let i = 1; i < 5; i++) if (S.lvl[i]) S.ammo[i] = Math.min(full(i), S.ammo[i] + full(i)*.07*m); S.strT += m*.6 } if (m > was){ tone(null, 260 + m*90, 260 + m*90, .12, .4, 'triangle'); if (!S.told) S.told = true, say('Streak x2. Melt them close: it refills your guns.\nGetting hit ends it', 4) } }
const mult = () => 1 + Math.floor(S.streak + 1e-6)

// ---- the snowmen: kinds in snowmen-enemies.js
const FOE = foes({me, V, rnd, THREE, heat, hc, ground, alive, RGB, burst: (...a) => burst(...a), inView: b => inView(b), kill: b => kill(b), warm: (...a) => warm(...a), say: (...a) => say(...a), quietNow: () => sayT < .4, get S(){ return S }, get T(){ return T }, get snd(){ return snd }})
const inView = b => { let a = Math.atan2(b.pos.x - me.x, -(b.pos.z - me.z)) - me.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); let half = Math.atan(Math.tan(cam.fov*RAD/2)*cam.aspect); return Math.abs(a) < Math.max(.45, half*.96) }
function hurt(b, v, x, z, cost){ me.ice += cost*(1 + .04*Math.max(0, S.skill))*(S.w == 7 ? Math.max(1, 1.8 - .4*S.tries) : 1); iced++; S.streak = 0; S.calm = 0; me.vx += x*v; me.vz += z*v; me.vy = Math.max(me.vy, 4.5); me.air = true; me.shake = Math.max(me.shake, .7); ouch = 1; snd.hurt(); if (me.ice >= 100 && S.mode == 'play') lose() }
let ouch = 0, iced = 0
function stepMan(b, dt){
  b.t += dt; let p = b.pos; if (alive(b) && !b.still && !b.stun && S.mode == 'play' && T > (S.hum || 0)){ let d = Math.hypot(p.x - me.x, p.z - me.z); if (d < 45 && rnd() < .06){ S.hum = T + .9 + rnd()*1.6; snd.mutter(b) } } b.flinch = Math.max(0, b.flinch - dt); b.cut = Math.max(0, b.cut - dt); b.stun = Math.max(0, b.stun - dt); b.wrap = Math.max(0, b.wrap - dt); b.grab = Math.max(0, b.grab - dt)
  if (b.frost && !b.stun) b.frost = false, b.dirty = true; if (b.push.lengthSq() > .01){ p.x += b.push.x*dt; p.z += b.push.z*dt; b.push.multiplyScalar(Math.exp(-dt*4.5)) }
  if (b.dead){ let k = T - b.dead; b.erode += dt*(b.big ? .16 : .42)*(.4 + k); b.sy = Math.max(.45, b.sy - dt*.35); b.dirty = true; b.piv.y = Math.min(b.base, b.piv.y + dt*7); b.place(); return }
  let dx = me.x - p.x, dz = me.z - p.z, D = Math.hypot(dx, dz) || .1, h = (b.kind == 'slush' ? .3 : 1)*heat[hc(p.x, p.z)], go = 0, mx = dx/D, mz = dz/D
  if (D > (b.big ? 130 : 95) && !b.lurk && !b.still && !inView(b)) return far(b)
  let quick = FOE.pre(b, dt, D)
  if (b.lurk){ if (D < 15 || b.n < b.n0*.985 || b.flinch) b.lurk = false; go = 0 }
  if (b.still){ if (b.n < b.n0*.93 || T - S.begun > 7) b.still = false; b.yaw = Math.atan2(dx, dz) } else if ((b.wake -= dt) > 0) go = 0
  else if (S.mode != 'play') go = 0
  else if (b.kind == 'stare') go = inView(b) ? 0 : 1
  else if (b.kind == 'throw' && !b.lurk){ if (T > (b.look || 0)){ b.look = T + .4 + rnd()*.2; let o = p.clone().setY(p.y + 4.4*b.s), d = V(me.x - o.x, me.y + 4.5 - o.y, me.z - o.z), l = d.length(); b.sees = trace(o, d.divideScalar(l), l) > l - 2.5 } go = D > 34 || !b.sees ? 1 : D < 17 ? -.7 : 0; if (!b.sees) b.cd = Math.max(b.cd, .6); b.cd -= dt*(b.flinch ? .3 : 1); if (b.cd < .5 && !b.told && D < 60 && !b.stun && !b.wrap){ b.told = true; snd.warn(b) } if (b.cd < .5 && b.told) b.act = .35; if (b.cd < 0 && D < 60 && !b.stun && !b.wrap && b.arm.some(a => a.own == b)){ b.cd = 2.6 + rnd()*1.1; b.told = false; lob(b, 1) } if (!go){ mx = Math.cos(b.t*.4)*mz; mz = -Math.cos(b.t*.4)*dx/D; go = .6 } }
  else if (b.big){ go = 1; b.cd -= b.stun ? 0 : dt; if (b.cd < 0){ b.cd = b.stage == 4 ? 2 : 2.6; if (D > 12 && b.stage != 3) for (let i of [-1, 0, 1]) lob(b, i ? 1.3 : 2.1, i*4.5); b.more = (b.more || 0) + 1; if (b.stage == 1 && b.more % 2 == 0 && up1() < 8) for (let s of [-1, 1]) man(b.more % 4 ? 'walk' : 'throw', clamp(me.x + s*34, X0, X1), 48).wake = 0; if (b.stage == 2 && b.more % 2 == 1 && up1() < 11) for (let i = 0; i < 3; i++) man('walk', p.x + (i - 1)*6, p.z + 7).wake = 0; if (b.stage == 4 && b.more % 3 == 1 && up1() < 9) for (let s of [-1, 1]) man(['stare', 'iced', 'roll'][b.more % 9 / 3 | 0], clamp(p.x + s*16, X0, X1), 46).wake = 0 } if (b.stage == 3) go = .55; else {      // now and then he stops, leans and charges in a straight line: step aside, freeze him or have a string in the way
      if (b.stun || b.wrap) b.rush = 0; if (!b.rush && (b.wait = (b.wait ?? 3) - dt) < 0 && D > 9 && D < 62){ b.rush = 2.5; b.wait = b.stage == 4 ? 3 : 4.5; snd.stomp(b); snd.roar(b); if (!S.warned) S.warned = true, say('He charges. Step aside', 2.5) }
      if (b.rush > 0){ b.rush = Math.max(0, b.rush - dt); if (b.rush > 1.85){ go = 0; b.rx = me.x + me.vx*.5 - p.x; b.rz = me.z + me.vz*.5 - p.z; let l = Math.hypot(b.rx, b.rz) || 1; b.rx /= l; b.rz /= l } else { go = 21/b.v/(b.flinch ? .45 : 1); mx = b.rx; mz = b.rz } } } }
  else if (b.kind == 'roll') return rollMan(b, dt, D, dx, dz, h)
  else go = FOE.go(b, D) ?? 1
  let R0 = b.big ? 12 : 8.5 + b.reach; if (!b.rush && go > 0 && D < R0) go = D < R0 - 1.5 ? -.7 : 0
  if (b.stun || b.lurk) go = 0
  let k = (b.wrap ? .12 : 1)*(b.legs < .3 ? .45 : 1)*(b.flinch ? .45 : 1)/(1 + h*1.3), sp = go*b.v*quick*k*(powered() ? 1 : 1.3)*(b.big || b.rush || b.kind == 'stare' ? 1 : b.jerk == 1 ? 2.5 : .42); b.erode += h*dt*.022/b.s; if (h > .1 || b.erode > .01) b.dirty = true
  { let u = (b.t*.62 + b.sd) % 1; if (u > .72 && b.jerk < 1 && go > 0) grit(b, 420, .16, 1.6, 0, 2, 900); b.jerk = u > .72 ? 1 : Math.max(0, (b.jerk || 0) - dt*5); if (b.jerk < 1) b.jerk = Math.min(b.jerk, .99) }
  let ox = b.wx ?? p.x, oz = b.wz ?? p.z; p.x += mx*sp*dt; p.z += mz*sp*dt
  for (let m of S.men) if (m != b && alive(m)){ let x = p.x - m.pos.x, z = p.z - m.pos.z, d = Math.hypot(x, z) || .1, R = 1.35*(b.s + m.s); if (d < R) p.x += x/d*(R - d)*.4, p.z += z/d*(R - d)*.4 }
  shoveOut(p, 1.1*b.s, true); press(b, ox, oz, dt); b.wx = p.x; b.wz = p.z; p.y = ground(p.x, p.z); let run = Math.hypot(p.x - ox, p.z - oz); b.step += run
  b.held = Math.max(0, (b.held || 0) + (sp > .2 && D > 13 && run < sp*dt*.35 ? dt : -dt*.5)); if (b.n != b.nw || D < 13) b.nw = b.n, b.idle = 0; else b.idle += dt; if ((b.held > (inView(b) ? 6 : 2) || b.idle > (inView(b) ? 32 : 16)) && !b.big && !b.lurk) return b.idle = 0, far(b)
  if (b.step > 1.7*b.s){ b.step = 0; snd.scuff(b); if (b.legs < .3) burst(p, 2, 1) }
  let want = Math.atan2(dx, dz), da = Math.atan2(Math.sin(want - b.yaw), Math.cos(want - b.yaw)); if (!(b.kind == 'stare' && !go)) b.yaw += clamp(da, -1.6*dt, 1.6*dt)
  let gait = Math.min(1, run/dt/3), a = b.t*(b.big ? 2.75 : 5.5)/1 - .6, worn = 1 - b.n/b.n0, shake = (b.frost ? .012 : b.flinch*.25)*Math.sin(b.t*60); b.lean += ((b.rush > 1.85 ? -.3 : b.rush ? .35 : b.legs < .3 ? .5 : 0) + .06 + (b.jerk == 1 ? .24 : 0)*gait + worn*.18 - b.lean)*Math.min(1, dt*5)
  b.q.setFromEuler(eul.set(b.lean, b.yaw, (Math.sin(a/2)*.17 + worn*.16*Math.sin(b.t*1.3))*gait + worn*.1 + shake, 'YXZ')); p.y += Math.abs(Math.sin(a))*.12*gait*b.s; b.piv.y = Math.min(b.base, b.piv.y + dt*9); if (b.piv.y > b.base) b.piv.y = b.base; b.act = Math.max(0, b.act - dt); b.place()
  if (b.swing > 0){ if (b.stun || b.wrap) b.swing = 0; else if ((b.swing -= dt) <= 0){ b.act = .3; b.grab = 2; if (D < R0 + 2) hurt(b, b.big ? 22 : 11, dx/D, dz/D, b.big ? 24 : b.cost || 14); else snd.miss(b) } }
  else if ((b.rush > 0 && b.rush < 1.85 ? D < 6.5 : D < R0 + 1) && !b.grab && !b.stun && !b.lurk && S.mode == 'play' && !b.still){ if (b.rush > 0){ b.grab = 1.6; b.rush = 0; hurt(b, 26, dx/D, dz/D, 26) } else if (T > (S.swung || 0) || b.big){ S.swung = T + .55; b.swing = b.big ? .8 : b.wind || .65; snd.growl(b) } }
}
function rollMan(b, dt, D, dx, dz, h){      // folds into a ball, comes straight at you, stops, looks again
  let p = b.pos; b.erode += h*dt*.022; if (h > .1) b.dirty = true
  if (!b.ball){
    b.ball = 1; b.sy = 1; let old = b; S.items = S.items.filter(i => i.own != b); scene.remove(b.mesh); let c = new Snow(BALL, .165, b.s); for (let k of ['d', 'd0', 'nx', 'ny', 'nz', 'ox', 'oy', 'oz', 'n', 'n0', 'mesh', 'g', 'cap', 'm']) b[k] = c[k]; b.head0 = b.low0 = 0; b.lump = 0; b.dirty = true; scene.add(b.mesh); b.piv.set(0, 1.35, 0); b.phase = 'aim'; b.cd = 1
    face(b); b.build([])
  }
  let r = 1.35*b.s*Math.cbrt(clamp(b.n/b.n0, .1, 1)); b.cd -= dt*(b.stun ? 0 : 1); let v = b.vel
  if (b.phase == 'aim'){ v.multiplyScalar(Math.exp(-dt*3)); tq.setFromEuler(eul.set(0, Math.atan2(dx, dz), 0)); b.q.slerp(tq, Math.min(1, dt*6)); if (b.cd < .45){ p.x += Math.sin(T*70)*.03; if (!b.told) b.told = true, snd.warn(b) } if (b.cd < 0 && S.mode == 'play' && !b.wrap){ b.phase = 'go'; b.told = false; b.cd = clamp(D/14 + .8, 1.2, 3.4); let k = b.v/D/(1 + h*.7); v.set(dx*k, 0, dz*k); snd.scuff(b) } }
  else { if (b.cd < 0 || b.wrap || b.stun){ b.phase = 'aim'; b.cd = 1.5 } }
  if (b.lost > 3){ b.lost = 0; return far(b) }
  let ox = p.x, oz = p.z; p.x += v.x*dt; p.z += v.z*dt; let bx = p.x, bz = p.z; shoveOut(p, r, true); p.x = clamp(p.x, X0, X1); p.z = clamp(p.z, Z0, Z1); if (Math.hypot(p.x - bx, p.z - bz) > .02 && b.phase == 'go'){ v.multiplyScalar(-.3); b.phase = 'aim'; b.cd = 1.6; b.lost = (b.lost || 0) + (D > 25); snd.crunch(b); burst(p, 10, 4) }
  press(b, b.wx ?? ox, b.wz ?? oz, dt); b.wx = p.x; b.wz = p.z
  let l = Math.hypot(v.x, v.z); if (l > .5){ tq.setFromAxisAngle(tv.set(v.z/l, 0, -v.x/l), l*dt/r); b.q.premultiply(tq); b.step += l*dt; if (b.step > 3){ b.step = 0; snd.scuff(b) } } p.y = ground(p.x, p.z) + r; b.place()
  if (D < r + 1.5 && !b.grab && !b.stun && S.mode == 'play' && b.phase == 'go'){ b.grab = 1.5; hurt(b, 18, dx/D, dz/D, 15); v.multiplyScalar(-.35); b.phase = 'aim'; b.cd = 1.8 }
}
function lob(b, s, side = 0){ let p = V(.95, 4.6, .4).applyMatrix4(b.m), to = V(me.x + me.vx*.25, me.y + 4.2, me.z + me.vz*.25); if (side){ let l = Math.hypot(to.x - p.x, to.z - p.z); to.set(to.x - (to.z - p.z)/l*side, to.y, to.z + (to.x - p.x)/l*side) } let D = p.distanceTo(to), t = D/(s > 1 ? 30 : 34); b.act = .4; snd.toss2(b); S.balls.push({p, v: to.sub(p).divideScalar(t).add(tv.set(0, 11*t, 0)), s: .3*s, t: 0}) }

// ---- one step of everything
const life = f => f.ice ? [.16, 8] : f.G?.big || f.k ? [1.1, 45] : [.22, 40]      // how hot, how long
function step(dt){
  if (S.mode == 'play' && S.w > 0 && S.w < 7 && !S.risks && S.prep <= 0 && powered() && up1() && (S.calm = (S.calm || 0) + dt) > 10){ S.calm = 0; if (S.skill < most() && !S.tries){ S.skill++; S.cap = Math.min(14, S.cap + 1); if (S.queue.length > 2) S.queue.splice(2, 0, ...[['walk', 'roll'], ['throw', 'stare', 'walk'], ['walk', 'iced']][(S.skill + 9) % 3].map(k => k == 'iced' && !(S.lvl[1] || S.lvl[3] || S.lvl[4]) ? 'walk' : k)) } }
  if (S.mode == 'lost' && T - S.endAt > .8) thaw(); offers(dt)
  T += dt; if (S.mode == 'play') S.t += dt; S.cool -= dt; if (S.str < 3 && (S.strT += dt) > 5){ S.strT = 0; S.str++; snd.ready() }
  if (!firing) S.lift = false; if (firing && S.mode == 'play' && !decorate(dt)) S.tally[S.gun][2] += dt, shoot(); if (S.job && S.prep <= 0){ S.job.s > S.job.E.len/2 ? hungIt(S.job.s/S.job.E.len) : S.job = null }
  if (X2()) for (let i = 1; i < 5; i++) if (S.lvl[i]) S.ammo[i] = full(i)
  for (let i = 1; i < 5; i++) if (S.lvl[i] && T - S.used[i] > .5) S.ammo[i] = Math.min(full(i), S.ammo[i] + dt/GUNS[i].fill[S.lvl[i] - 1]*(1 + .5*S.extra))
  { let old = S.bulbs.some(b => T > b.die); if (old) S.bulbs = S.bulbs.filter(b => { if (T > b.die) warm(b.p, -b.k); return T <= b.die }) }
  for (let f of S.fly){ f.t += dt; if (f.G && f.b && !f.b.gone) f.to.copy(f.lp).applyMatrix4(f.b.m); if (f.t < f.T) continue; f.done = true; if (f.b && !f.b.gone && f.b.at(f.lp.x + f.ld.x*.12, f.lp.y + f.ld.y*.12, f.lp.z + f.ld.z*.12) > -.25){ embed(f.b, f.lp, f.ld, f.c, f.G); f.b.src = f.g; shatter(f.b); let ice0 = f.b.iced; crack(f.b, f.g == 1 ? 1.4 + .5*f.G.l : f.g == 2 ? .06 : .035); if (ice0 && f.g != 1){ snd.glance(f.b); if (S.taught < 9 && f.b.shots++ > 5) S.taught = 9, say('It glances off the ice.\nBig bulbs, laser or strobe', 4) } if (!ice0 && !f.mute) FOE.feel(f.b, f.g == 1 ? 'burst' : f.ice ? 'cut' : 'heat', f.to); f.b.flinch = ice0 ? .05 : .22*Math.min(1, mul(f.b, 'heat')); if (!f.mute) tick(), snd.hit(f.b); burst(f.to, f.G?.big ? 14 : f.ice ? 1 : 2, f.G?.big ? 4 : 2.5) } else if (f.b){ let d = tv.subVectors(f.to, f.a).normalize().clone(), t = trace(f.to, d, 80); stick(f.to.clone().addScaledVector(d, Math.max(0, t - .06)), f.c, ...life(f)) } else if (!f.lost){ let q = f.to; stick(q.clone().addScaledVector(f.n, .06), f.c, ...life(f)); if (!f.mute) snd.tink(q); for (let h of YARDS) if (!STR[h].on && S.w > 0 && h == yard() && STR[h].L.some(p => p.distanceTo(q) < 1.5)) blast(h) } }
  S.fly = S.fly.filter(f => !f.done)
  // bulbs in the snow melt a way in, then drop out
  for (let e of S.burn) if (e.G){ e.t += dt; let G = e.G, s = e.b.s/(e.b.iced ? .45 : e.b.frost ? 1.35 : 1)/Math.sqrt(Math.min(1.6, mul(e.b, G.big ? 'burst' : 'cut'))); e.lp.addScaledVector(e.ld, dt*G.v/s); e.b.carve(e.lp.x, e.lp.y, e.lp.z, Math.max(mix(G.r0, G.r, Math.min(1, e.t/G.grow))*HARD()*(e.b.big ? .56 : 1)/s, e.b.cell*.7)); if (e.t > G.T) through(e), e.done = true } else { e.t += dt; let s = e.b.s/(e.b.iced ? .35 : e.b.frost ? 1.35 : 1)/Math.sqrt(mul(e.b, 'heat')), r = (.13 + (e.b.big ? .05 : .27)*Math.min(1, e.t/.7))*HARD()/s; if (e.t < 1.5) e.lp.addScaledVector(e.ld, dt*.42/s); e.b.carve(e.lp.x, e.lp.y, e.lp.z, r); if (e.t > 1.7){ letGo(e); e.done = true } } S.burn = S.burn.filter(e => !e.done)
  for (let w of S.wraps){ w.t += dt; w.r += dt*(w.b.big ? .2 : .36*mul(w.b, 'web'))/w.b.s; let b = w.b, ok = 0; for (let i = 0; i < 16; i++){ let a = i/16*Math.PI*2, r = Math.max(0, w.R[i] - w.r); if (r > .05) ok++; b.carve(Math.sin(a)*r, w.y, Math.cos(a)*r, .16/b.s) } if (!ok || w.t > 4 || b.dead && w.t > 2.4){ w.done = true; for (let i = 0; i < 16; i += 2){ let a = i/16*Math.PI*2, p = V(Math.sin(a)*.5, w.y, Math.cos(a)*.5).applyMatrix4(b.m); S.falling.push({p, vy: 0, c: RGB[(w.c + i) % 5]}) } } } S.wraps = S.wraps.filter(w => !w.done)
  for (let f of S.falling){ f.vy -= 32*dt; f.p.y += f.vy*dt; let y = ground(f.p.x, f.p.z) + .06; if (f.p.y < y){ f.p.y = y; f.done = true; stick(f.p, f.c, ...life(f)) } } S.falling = S.falling.filter(f => !f.done)
  for (let b of S.bolas){
    b.t += dt; let a = b.p.clone(); if (b.aim && alive(b.aim)){ tv.set(0, HEAD - .3, 0).applyMatrix4(b.aim.m).sub(b.p).normalize().multiplyScalar(85); b.v.lerp(tv, Math.min(1, dt*9)) } else b.v.y -= 16*dt; b.p.addScaledVector(b.v, dt); let sp = b.v.length(), d = tw.copy(b.v).divideScalar(sp).clone()
    let m = S.men.find(m => { if (!alive(m)) return false; let q = tv.set(0, 2.6, 0).applyMatrix4(m.m), t = clamp(q.sub(a).dot(d), 0, sp*dt), c = V(0, 2.6, 0).applyMatrix4(m.m), e = a.clone().addScaledVector(d, t); return Math.hypot(e.x - c.x, e.z - c.z) < 1.5*m.s + .9 && Math.abs(e.y - c.y) < 2.6*m.s })
    if (m){ b.done = true; S.hits++; tick(); snd.wrap(m); shatter(m); let y = clamp(V(b.p.x, b.p.y, b.p.z).applyMatrix4(m.inv).y, .8, 3.7); if (y > 2.75 && !m.ball) y = 3.8; if (m.ball) y = 1.35; wrapUp(m, y); let q = S.men.filter(k => k != m && alive(k)).sort((x, z) => x.pos.distanceTo(m.pos) - z.pos.distanceTo(m.pos))[0]; if (q && q.pos.distanceTo(m.pos) < 11*Math.max(m.s, 1)){ wrapUp(q, q.ball ? 1.35 : 3.8); S.links = (S.links || []).filter(l => !l.a.gone && !l.b.gone); S.links.push({a: m, b: q, t: T}) } continue }
    let t = trace(a, d, sp*dt + .2); if (t < sp*dt + .15 || b.t > 3){ b.done = true; let c = a.addScaledVector(d, Math.max(0, t - .1)), r = V(-d.z, 0, d.x).normalize(), was = null; if (b.t < 3){ snd.tink(c); for (let i = 0; i < 12; i++){ let p = c.clone().addScaledVector(r, (i - 5.5)*.85); p.y = c.y > ground(p.x, p.z) + 1.2 ? c.y - .4*Math.sin(i/11*Math.PI) : ground(p.x, p.z) + .07; stick(p, RGB[i % 5], .3); if (was) S.wires.push([was, p.clone()]); was = p.clone() } while (S.wires.length > 260) S.wires.shift(); for (let h of YARDS) if (!STR[h].on && S.w > 0 && h == yard() && STR[h].L.some(p => p.distanceTo(c) < 3)) blast(h) } }
  } S.bolas = S.bolas.filter(b => !b.done)
  for (let b of S.balls){ b.t += dt; b.v.y -= 22*dt; b.p.addScaledVector(b.v, dt); let d = Math.hypot(b.p.x - me.x, b.p.z - me.z); if (!b.dead && S.mode == 'play' && d < .9 + b.s && b.p.y > me.y && b.p.y < me.y + 6.2){ b.dead = true; let l = Math.hypot(b.v.x, b.v.z); burst(b.p, 16, 4); hurt(null, 9 + b.s*10, b.v.x/l, b.v.z/l, 9 + b.s*20) } else if (b.p.y < ground(b.p.x, b.p.z) + .1 || b.t > 5){ if (!b.dead){ burst(b.p, 12, 4); snd.splat(b.p); S.bulbs = S.bulbs.filter(q => { let k = q.p.distanceTo(b.p) < 3.2 + b.s*3; if (k) warm(q.p, -q.k); return !k }) } b.dead = true } } S.balls = S.balls.filter(b => !b.dead)
  for (let b of [...S.men]) if (!b.gone) stepMan(b, dt); strings(dt); power(dt)
  for (let c of S.lumps){ let p = c.pos, g = ground(p.x, p.z) + c.r*.9, v = c.vel; v.y -= 32*dt; p.addScaledVector(v, dt); shoveOut(p, c.r, true); if (p.y < g){ if (v.y < -6) snd.thud(c), burst(p, 5, 3); p.y = g; v.y = v.y < -3 ? -v.y*.22 : 0; v.x *= Math.exp(-dt*1.1); v.z *= Math.exp(-dt*1.1) } let l = Math.hypot(v.x, v.z); if (l > .1){ tq.setFromAxisAngle(tv.set(v.z/l, 0, -v.x/l), l*dt/c.r); c.q.premultiply(tq) } c.erode += dt*(T - c.born > 2.2 ? .11 : .02)*(1 + 2*heat[hc(p.x, p.z)]); c.dirty = true; c.place() }
  let n = 0; for (let b of [...S.men, ...S.lumps]) if (!b.gone && b.dirty && T > b.next && n < 3){ b.next = T + (b.big ? .12 : b.dead || b.lump ? .09 : .065); b.dirty = false; n += b.big ? 2 : 1; process(b) }
  for (let i of S.items) if (!i.own && !i.rest){ i.t += dt; i.v.y -= 32*dt; i.p.addScaledVector(i.v, dt); tq.setFromAxisAngle(i.w, dt*7); i.wq.premultiply(tq); let y = ground(i.p.x, i.p.z) + (i.k == 'hat' || i.k == 'pail' ? .1 : .07); if (i.p.y < y){ i.p.y = y; i.rest = true; let e = eul.setFromQuaternion(i.wq, 'YXZ'); i.wq.setFromEuler(eul.set(i.k == 'hat' ? .12 : i.k == 'stick' ? -.25 : 0, e.y, i.k == 'pail' ? 1.35 : .1)); if (i.k == 'pail') i.p.y += .35*i.s } }
  if (S.items.length > 340){ let i = S.items.findIndex(i => i.rest); if (i >= 0) S.items.splice(i, 1) }
  for (let b of S.bits){ b.t += dt; b.v.y -= 24*dt; b.p.addScaledVector(b.v, dt); let y = ground(b.p.x, b.p.z) + .03; if (b.p.y < y) b.p.y = y, b.v.set(0, 0, 0) } S.bits = S.bits.filter(b => b.t < b.life)
  for (let p of S.pud) if (p.r < p.R) p.r += dt*.8
  if (!powered() && !lit() && S.mode == 'play'){ if (me.ice < 48) me.ice += dt*(S.skill < 0 ? 2.6 : 4.2) } else me.ice = clamp(me.ice - dt*(3 + 7*Math.min(1.5, heat[hc(me.x, me.z)]))*(S.w == 7 ? Math.min(1.3, .1 + .5*S.tries) : clamp(1 - .14*S.skill, .25, 1.3)), 0, 100)
  if (S.finale && S.mode == 'play'){ let t = T - S.finale; if (t > 2.2 && !S.shown) S.shown = true, allLit(); if (t > 3.6) win() }
  else if (S.mode == 'play'){ if (S.going){ if (Math.abs(me.x - yardX(S.going)) < 15 && me.z < 46) next() } else if (S.prep > 0){ S.prep -= S.job && firing ? dt*.25 : dt; if (S.new && S.prep > 2.5 && !jobNow()) S.prep = 2.5 } else if (S.queue?.length && powered() && (S.gate -= dt) < 0 && up1() < S.cap) come(); else if (!left()){ if ((S.wait += dt) > 1.2){ S.wait = 0; if (S.w == WAVES.length - 1) win(); else next() } } else S.wait = 0 }
}
function walk(dt){
  let fx = (keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0) + pad[0], fz = (keys.KeyW || keys.ArrowUp || 0) - (keys.KeyS || keys.ArrowDown || 0) - pad[1], l = Math.max(1, Math.hypot(fx, fz)), run = keys.ShiftLeft || keys.ShiftRight || TOUCH && Math.hypot(pad[0], pad[1]) > .93, sp = S.mode == 'play' || S.mode == 'won' ? (run ? 17 : 11.5)*(1 - me.ice*.003) : 0, c = Math.cos(me.yaw), s = Math.sin(me.yaw), wx = (fx*c + fz*s)/l*sp, wz = (fx*s - fz*c)/l*sp, k = 1 - Math.exp(-dt*(me.air ? 2.2 : 13))
  me.vx += (wx - me.vx)*k; me.vz += (wz - me.vz)*k; let ox = me.x, oz = me.z; me.x += me.vx*dt; me.z += me.vz*dt; shoveOut(me, .8); me.x = clamp(me.x, X0, X1); me.z = clamp(me.z, Z0, Z1)
  let g = ground(me.x, me.z); if (keys.Space && !me.air && sp){ me.vy = 13; me.air = true; snd.jump() } if (me.air){ me.vy -= 34*dt; me.y += me.vy*dt; if (me.y <= g){ me.y = g; me.air = false; me.land = Math.min(1, -me.vy/18); me.vy = 0; snd.step(true) } } else { me.y += (g - me.y)*Math.min(1, dt*14); let d = Math.hypot(me.x - ox, me.z - oz); me.walked += d; if ((me.foot = (me.foot || 0) + d) > (run ? 4.2 : 3.1)){ me.foot = 0; snd.step() } }
  me.land = Math.max(0, me.land - dt*4); me.draw = Math.max(0, (me.draw || 0) - dt*5); me.kv += (-me.kick*420 - me.kv*30)*dt; me.kick += me.kv*dt; me.shake = Math.max(0, me.shake - dt*2.6)
}

// ---- sound: placed left, right and behind (duller), and by distance; nothing loops and nothing is longer than a second
let ac, out, ears, muted = false, noise, voices = 0
try { muted = !!localStorage['christmas-snowmen-mute'] } catch (e){}
function wakeSound(){
  if (!ac){
    let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A({latencyHint: 'interactive'}); out = ac.createDynamicsCompressor(); out.threshold.value = -16; out.ratio.value = 4; out.attack.value = .002; out.release.value = .12
    let g = ac.createGain(), clip = ac.createWaveShaper(); g.gain.value = .65; clip.curve = Float32Array.from({length: 1025}, (_, i) => Math.tanh((i/512 - 1)*1.4)/Math.tanh(1.4)); ears = ac.createAnalyser(); ears.fftSize = 2048; out.connect(g); g.connect(clip); clip.connect(ears); ears.connect(ac.destination)
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); let d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd()*2 - 1
  }
  if (ac.state != 'running') ac.resume()
}
for (let e of ['pointerdown', 'mousedown', 'click', 'touchend', 'keydown']) addEventListener(e, wakeSound, {capture: true, passive: true})
const mum = at => !ac || muted || quiet || ac.state != 'running' || voices > 70 || at && (at.pos || at).distanceToSquared && Math.hypot((at.pos || at).x - me.x, (at.pos || at).z - me.z) > 110
function spot(at, vol){
  let g = ac.createGain(), p = ac.createStereoPanner(), f = null; at = at?.pos || at
  if (at){ let dx = at.x - me.x, dz = at.z - me.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, -dz) - me.yaw, back = Math.max(0, -Math.cos(a))*Math.min(1, d/5); p.pan.value = Math.sin(a)*Math.min(1, d/4)*.9; vol *= 1/(1 + d*d/420); f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(500, 9000*(1 - back*.86)/(1 + d/45)) }
  g.gain.value = vol; if (f) g.connect(f), f.connect(p); else g.connect(p); p.connect(out); return g
}
function play(n, t, dur, stop){ voices++; n.onended = () => voices--; n.stop(t + dur + .03) }
function tone(at, f0, f1, dur, vol, type = 'sine', t0 = 0){ if (mum(at)) return; let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0; o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .002); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(spot(at, vol)); o.start(t); play(o, t, dur) }
function grit(at, f, dur, vol, t0 = 0, q = 1.3, f1 = f){ if (mum(at)) return; let s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime + t0; s.buffer = noise; b.type = 'bandpass'; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); b.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + .003); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(b); b.connect(g); g.connect(spot(at, vol)); s.start(t, rnd()*.2); play(s, t, dur) }
// a throat: a rough low note shaken fast, through two mouth shapes that move
function growl(at, f0, f1, dur, vol, t0 = 0, open = 1){
  if (mum(at)) return; let t = ac.currentTime + t0, o = ac.createOscillator(), o2 = ac.createOscillator(), sh = ac.createOscillator(), sg = ac.createGain(), g = ac.createGain(), end = spot(at, vol)
  o.type = o2.type = 'sawtooth'; for (let [k, m] of [[o, 1], [o2, 1.03]]) k.frequency.setValueAtTime(f0*m, t), k.frequency.linearRampToValueAtTime(f1*m, t + dur); sh.type = 'square'; sh.frequency.value = 23 + rnd()*9; sg.gain.value = .4; sh.connect(sg); let am = ac.createGain(); am.gain.value = .6; sg.connect(am.gain); o.connect(am); o2.connect(am)
  for (let [a, b, q] of [[260, 480*open, 3], [700, 1100*open, 5]]){ let k = ac.createBiquadFilter(); k.type = 'bandpass'; k.Q.value = q; k.frequency.setValueAtTime(a, t); k.frequency.linearRampToValueAtTime(b, t + dur*.4); k.frequency.linearRampToValueAtTime(a*.8, t + dur); am.connect(k); k.connect(g) }
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(2.2, t + dur*.25); g.gain.linearRampToValueAtTime(0, t + dur); g.connect(end); o.start(t); o2.start(t); sh.start(t); play(o, t, dur); o2.stop(t + dur + .03); sh.stop(t + dur + .03)
}
const snd = {
  shot(){ tone(null, 420 + rnd()*50, 95, .07, .75, 'triangle'); grit(null, 1100, .05, .8, 0, .7, 500) }, big(){ tone(null, 150, 38, .28, 2, 'triangle'); grit(null, 420, .16, 1.8, 0, .6, 160); grit(null, 1600, .03, .9) }, ice(){ grit(null, 2100, .09, 1.5, 0, .7, 700); tone(null, 340, 80, .1, 1.1, 'triangle') }, flash(){ grit(null, 2600, .05, 1.6, 0, .5); tone(null, 110, 34, .34, 2); tone(null, 900, 120, .16, .7, 'sawtooth') }, laser(h){ tone(null, h ? 165 : 220, h ? 150 : 214, .1, h ? .5 : .3, 'sawtooth'); if (h) grit(null, 1300, .08, .7, 0, .8) }, toss(){ grit(null, 500, .2, 1.4, 0, .8, 1300); tone(null, 210, 70, .16, .9, 'triangle') },
  douse(b){ grit(b, 1500, .16, 1.1, 0, .8, 500) }, scream(b){ growl(b, 210, 330, 1.1, 5, 0, 2.2); growl(b, 317, 260, .9, 3, .08, 1.9) }, ow(b){ growl(b, 190, 95, .22, 2, 0, 1.5) },
  hit(b){ grit(b, 420 + rnd()*200, .07, 2.6, 0, .8); tone(b, 170, 70, .07, 1.5); grit(b, 2300, .13, .9, .03, 1.2, 1300) }, tick(k){ if (k) tone(null, 330, 200, .1, .7, 'square'), tone(null, 95, 50, .12, 1.2); else tone(null, 700, 500, .02, .22, 'square') }, tink(p){ tone(p, 620 + rnd()*150, 420, .03, .5, 'triangle') }, glance(b){ tone(b, 980 + rnd()*160, 620, .05, 1.2, 'square'); grit(b, 1900, .03, 1) }, crack(b){ for (let i = 0; i < 4; i++) grit(b, 1700 - i*300, .05, 2.6, i*.05, 1.6); tone(b, 420, 90, .16, 2, 'square') },
  crunch(b){ for (let i = 0; i < 5; i++) grit(b, 300 + rnd()*500, .08, 2.4, i*.042, 1) }, thud(b){ tone(b, 105, 34, .22, 3); grit(b, 240, .12, 2.4, 0, .7); tone(b, 80, 34, .12, 1.4, 'sine', .19) }, kill(b){ snd.crunch(b); growl(b, 120, 42, .5, 3); tone(b, 150, 36, .32, 2.4); grit(b, 1900, .3, 1.1, .1, 1, 700) }, scuff(b){ let v = b.big ? 3 : 1; grit(b, b.big ? 190 : 380 + rnd()*160, .1, 1.7*v, 0, 1.2); grit(b, 1000 + rnd()*300, .06, .8*v, .05, 5, 700); tone(b, b.big ? 62 : 100, 40, .09, 1.1*v) },
  growl(b){ growl(b, b.big ? 58 : 88 + rnd()*20, b.big ? 78 : 140, b.big ? .8 : .5, b.big ? 3.5 : 2, 0, 1.3) }, mutter(b){ growl(b, b.big ? 48 : 70 + rnd()*25, b.big ? 42 : 58, .55 + rnd()*.3, .9, 0, .8) }, warn(b){ growl(b, 105, 175, .4, 3.2, 0, 1.6); grit(b, 600, .16, 1.4, .1, 1, 1100) }, miss(b){ grit(b, 500, .14, 1.8, 0, .9, 1200) }, toss2(b){ grit(b, 700, .16, 2.2, 0, .9, 1500); tone(b, 190, 90, .1, 1) }, splat(p){ grit(p, 480, .1, 2.4, 0, .7); tone(p, 130, 60, .08, 1.4) },
  hurt(){ tone(null, 150, 38, .3, 2.6); grit(null, 420, .18, 2.2, 0, .7, 200); grit(null, 1400, .1, .8, .04) }, wrap(b){ for (let i = 0; i < 4; i++) tone(b, 260 + i*50, 230 + i*50, .05, 1.2, 'triangle', i*.05); grit(b, 800, .12, 1.4) }, ready(){ tone(null, 330, 440, .07, .45, 'triangle') }, step(h){ grit(null, 420 + rnd()*200, .05, h ? 1.4 : .8, 0, 1); if (h) tone(null, 100, 45, .1, .9) }, jump(){ grit(null, 420, .07, .4) },
  stomp(b){ tone(b, 72, 26, .42, 5); grit(b, 200, .2, 3.4, 0, .7) }, roar(b){ growl(b, 52, 92, .95, 9, 0, 1.7); growl(b, 78, 60, .8, 5, .12, 1.2); tone(b, 60, 30, .6, 3) }, clunk(){ tone(null, 95, 40, .16, 2.2); grit(null, 260, .08, 1.7, 0, .7) }, outage(){ grit(null, 1500, .06, 1.8, 0, .6); tone(null, 200, 28, .9, 2.6, 'sawtooth'); grit(null, 200, .24, 2.4, .02, .7); tone(null, 60, 30, .5, 2, 'sine', .3) }, lever(){ tone(null, 120, 50, .12, 2.4); grit(null, 900, .05, 1.8); tone(null, 55, 110, .45, 1.4, 'sawtooth', .08) }, buzz(p){ for (let i of [0, .14]) tone(p, 415, 415, .08, 1.3, 'square', i) }, bell(p){ for (let f of [310, 466, 620]) tone(p, f, f*.99, .5, 1.8, 'triangle') },
  clip(i){ tone(null, 300 + i*4, 260 + i*4, .04, .5, 'triangle'); grit(null, 900, .02, .6) }, done(l){ [196, 262, 330, 392].slice(0, l + 1).forEach((f, i) => tone(null, f, f, .24, .8, 'triangle', i*.09)); grit(null, 600, .1, 1) }, hook(){ tone(null, 260, 390, .08, .8, 'triangle'); grit(null, 900, .04, 1) }, twang(p){ tone(p, 210, 110, .3, 2.4, 'triangle') }, creak(p){ tone(p, 150 + rnd()*40, 110, .08, 1, 'sawtooth') }, snap(p){ grit(p, 1300, .06, 3, 0, .7); tone(p, 420, 60, .25, 2.4, 'triangle') }, equip(i){ grit(null, 700 + i*120, .04, 1); tone(null, 180 + i*40, 260 + i*50, .07, .7, 'triangle', .04) }, empty(){ tone(null, 200, 120, .07, .7, 'square') },
  blast(){ tone(null, 85, 26, .7, 3.4); grit(null, 900, .45, 2.4, 0, .5, 180); tone(null, 440, 60, .3, 1, 'sawtooth') }, lost(){ growl(null, 60, 95, .9, 1.6); tone(null, 180, 40, .8, 1.6, 'triangle') }, win(){ [196, 247, 294, 392, 494].forEach((f, i) => tone(null, f, f, .4, .8, 'triangle', i*.11)) }
}

// ---- hud
const button = (label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = inner; b.onclick = () => { f(); b.blur() }; $('#top').append(b); return b }
const ic = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'>${d}</svg>`
button('start over', ic("<path d='M5 12a7 7 0 107-7H8M11 2L8 5l3 3'/>"), () => { restart() })
const mute = () => { muted = !muted; try { localStorage['christmas-snowmen-mute'] = muted ? 1 : '' } catch (e){} drawSnd(); if (!muted) wakeSound(), snd.done(1) }, drawSnd = () => sb.innerHTML = ic("<path fill='currentColor' d='M4 9h4l5-4v14l-5-4H4z'/>" + (muted ? "<path d='M16.5 9.500l5 5M21.500 9.500l-5 5'/>" : "<path d='M16 9q2 3 0 6'/>")) + `<span>sound ${muted ? 'off' : 'on'}</span>`, sb = button('sound', '', mute); sb.id = 'snd'; drawSnd()
$('#bar').innerHTML = ['time', 'snowmen', 'score', 'streak'].map(k => `<div><small>${k}</small><span></span></div>`).join(''); const cells = [...document.querySelectorAll('#bar span')], pips = [...document.querySelectorAll('#str i')], slots = GUNS.map((g, i) => { let d = document.createElement('div'); d.innerHTML = `${TOUCH ? '' : `<kbd>${i + 1}</kbd>`}<small>${g.s}</small><b></b><i></i>`; d.onpointerdown = e => { equip(i); e.preventDefault() }; $('#guns').append(d); return d }), text = (e, s) => { if (e.textContent != s) e.textContent = s }
let hitT = 0, big = false; function tick(k){ hitT = k ? .3 : .12; big = big && hitT > 0 || !!k; snd.tick(k) }
const scr = p => { tv.copy(p).project(cam); let f = tw.subVectors(p, cam.position).dot(dir) > 0; return [(tv.x + 1)*W/2, (1 - tv.y)*H/2, f && Math.abs(tv.x) < .92 && Math.abs(tv.y) < .92] }
function hud(dt){
  $('#ver').style.opacity = S.mode == 'ready' ? 1 : 0
  text(cells[0], clock(S.t)); text(cells[1], left()); text(cells[2], Math.max(0, S.score).toLocaleString()); text(cells[3], 'x' + mult()); $('#guns').classList.toggle('hot', X2()); pips.forEach((p, i) => p.classList.toggle('on', i < 3 ? i < S.str : i - 3 < S.lines)); if (sayT > 0 && sayT < 1e8 && (sayT -= dt) <= 0) $('#say').textContent = ''
  slots.forEach((d, i) => { let c = (S.lvl[i] ? 'has l' + (i && S.lvl[i]) : '') + (S.gun == i ? ' on' : ''); if (d.className != c) d.className = c; let k = !S.lvl[i] ? 0 : i ? Math.round(S.ammo[i]/full(i)*50)/50 : 1; if (d.k !== k) d.k = k, d.lastChild.style.transform = `scaleX(${k})` })
  hitT = Math.max(0, hitT - dt); if (!hitT) big = false; $('#hit').style.opacity = hitT ? 1 : 0; $('#hit').style.transform = `scale(${big ? 1.7 : 1})`; $('#ice').style.opacity = clamp(me.ice/75, 0, 1); ouch = Math.max(0, ouch - dt*4); glare = Math.max(0, glare - dt*2.6); $('#hurt').style.opacity = Math.max(ouch*.4, glare*glare*.62)
  let a = null, near = '', m = null; look2()
  if (S.mode == 'play'){
    if (S.going) a = V(yardX(S.going), me.y + 4, 24), near = 'Next yard', m = a
    else { let L = S.men.filter(b => alive(b) && !(b.wake > 0) && !b.hid).map(b => [b.pos.clone().setY(b.pos.y + 3*b.s), b]); if (L.length && !L.some(([p]) => scr(p)[2])) a = L.sort((x, y) => x[0].distanceTo(eye) - y[0].distanceTo(eye))[0][0]
      let s = STR[yard()]; if (powered() && s.L.length && !s.on && (up1() > 3 || S.men.some(b => b.big && b.n < b.n0*.75)) && S.w > 0 && S.prep <= 0){ m = s.mid; near = scr(m)[2] ? 'Shoot the lights on the house' : '' } }
  }
  { let q = S.mode == 'play' && !S.going && spotAt(), key = TOUCH ? '“Hang”' : 'R'; if (q?.ring){ let c = V(q.ring.x, ground(q.ring.x, q.ring.z) + 4, q.ring.z); if (S.prep > 0 || S.end) m = c, a = c; if (S.end) near = q.near ? `${key}: hook it on` : q.b ? `${Math.ceil(q.d)} ft to go` : ''; else if (q.near && !near) near = `${key}: string from here${S.prep > 0 ? '' : ''}`; else if (S.prep > 0) near = 'Go to the ring' } if (S.prep > 0) near += `${near ? '\n' : ''}They come in ${Math.ceil(S.prep)}`; { let c = jobAt(), J = S.job; if (c && !(q?.near && S.end)){ let d = S.done[yard() + '-' + jobNow().i]; if (J || !d || !q?.ring){ m = c; a = c; near = (S.lift ? '' : J ? J.off && firing ? 'Back to the ring' : firing ? `${Math.round(J.q*100)}% neat` : 'Hold and keep following the edge' : d ? 'Again, neater, for a stronger one' : `Aim at the ring, hold, follow the edge`) + `\nThey come in ${Math.ceil(S.prep)}` } } } if (whyT > 0) near = why }
  if (S.mode == 'play' && S.sw){ let p = S.sw, d = Math.hypot(p[0] - me.x, p[1] - me.z); m = a = V(p[0], ground(...p) + 4.5, p[1]); near = d < 6 ? `Stay by the switch, ${Math.ceil(LEVER - S.lever)}` : `Switch, ${Math.ceil(d)} ft${S.lever ? '. Go back, nearly on' : ''}\n${lit() ? '' : 'Freezing. Light the way ahead'}` }
  let q = m && scr(m); $('#mark').style.opacity = q && q[2] ? .9 : 0; if (q) $('#mark').style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; if (a && scr(a)[2]) a = null
  if (a){ let d = Math.atan2(a.x - me.x, -(a.z - me.z)) - me.yaw; $('#arrow').style.transform = `rotate(${d}rad)` } $('#arrow').style.opacity = a ? 1 : 0; text($('#near'), near)
  $('#x').classList.toggle('on', S.mode != 'won' && !!aimed)
}
let aimed = null

// ---- the launcher: a length of drain pipe, a leaf blower's motor and a coil of lights
const gun = new THREE.Group; gun.matrixAutoUpdate = false; scene.add(gun)
const pvc = C('#c9c8c2'), tape = C('#7f8488'), ink = C('#222427'), org = C('#c8551b'), wood = C('#7a5a38'), iron = C('#4d5358'), hold = g => { g.tube(V(0, -.06, -.02), V(0, -.36, .07), .045, .05, wood, 0, 10); g.tube(V(0, -.02, .05), V(0, -.02, .5), .13, .17, org, 0, 18); g.tube(V(0, -.02, .3), V(0, -.02, .36), .16, .165, ink, 0, 18) }
for (let f of [
  g => { g.tube(V(0, 0, .1), V(0, 0, -1.2), .075, .075, pvc, 0, 18); g.tube(V(0, 0, -1.2), V(0, 0, -1.28), .09, .09, tape, 0, 18); g.tube(V(0, 0, -1.279), V(0, 0, -1.281), .072, .001, C('#0c0c0c'), 0, 18); g.tube(V(0, 0, -.62), V(0, 0, -.5), .08, .08, tape, 0, 18); g.tube(V(0, 0, -.1), V(0, 0, -.02), .082, .082, tape, 0, 18); hold(g); g.tube(V(0, -.05, -.72), V(0, -.27, -.69), .04, .045, wood, 0, 10) },
  g => { hold(g); g.tube(V(0, 0, .1), V(0, 0, -.35), .1, .16, iron, 0, 20); g.tube(V(0, 0, -.35), V(0, 0, -.95), .16, .16, C('#2f4a38'), 0, 20); g.tube(V(0, 0, -.95), V(0, 0, -1.02), .185, .185, tape, 0, 20); g.tube(V(0, 0, -1.019), V(0, 0, -1.021), .15, .001, C('#0c0c0c'), 0, 20); for (let z of [-.42, -.6, -.78]) g.tube(V(0, .13, z), V(0, .21, z), .045, .05, C('#1d3a27'), 0, 10); g.tube(V(0, -.12, -.6), V(0, -.33, -.57), .04, .045, wood, 0, 10) },
  g => { hold(g); g.tube(V(0, 0, .1), V(0, 0, -.8), .06, .06, pvc, 0, 16); g.tube(V(-.42, 0, -.8), V(.42, 0, -.8), .05, .05, pvc, 0, 14); for (let i = -4; i <= 4; i++) g.tube(V(i*.095, 0, -.82), V(i*.1, 0, -1.02 - .2*Math.abs(Math.sin(i*2.1 + 1))), .032, .004, C('#a9cfe8'), 0, 8); g.tube(V(0, -.05, -.5), V(0, -.27, -.47), .04, .045, wood, 0, 10) },
  g => { hold(g); g.tube(V(0, 0, .1), V(0, 0, -.45), .1, .1, ink, 0, 18); g.tube(V(0, 0, -.45), V(0, 0, -.72), .11, .23, iron, 0, 26); g.tube(V(0, 0, -.72), V(0, 0, -.75), .24, .24, ink, 0, 26); g.tube(V(0, 0, -.715), V(0, 0, -.60), .22, .05, C('#d9dde0'), 0, 26) },
  g => { hold(g); g.tube(V(0, 0, .1), V(0, 0, -.75), .1, .1, ink, 0, 18); g.tube(V(0, 0, -.75), V(0, 0, -.95), .1, .055, iron, 0, 18); for (let z of [-.15, -.3, -.45, -.6]) g.tube(V(0, 0, z), V(0, 0, z - .04), .115, .115, iron, 0, 18); g.tube(V(0, .1, -.1), V(0, .1, -.65), .014, .014, C('#1f8f3a'), 0, 8) }]){ let m = new THREE.Mesh(make(f), WHITE); m.frustumCulled = false; gun.add(m) }
const rings = [2, 3].map(l => { let c = C(l == 3 ? '#ffc23c' : '#b9c0c6'), m = new THREE.Mesh(make(g => { for (let i = 0; i < l; i++) g.tube(V(0, 0, -.06 - i*.09), V(0, 0, -.11 - i*.09), .185, .185, c, 0, 22) }), WHITE); m.frustumCulled = false; scene.add(m); m.matrixAutoUpdate = false; return m })
const coil = u => { let a = u*Math.PI*2*3.6; return V(Math.cos(a)*.088, Math.sin(a)*.088, -.18 - u*.9) }
const gm = new THREE.Matrix4
function drawGun(){
  let sway = Math.sin(me.walked*1.05)*.012, bob = Math.abs(Math.cos(me.walked*1.05))*.012; gm.compose(tv.set(.27 + sway, -.27 - bob - me.land*.05 - (me.draw || 0)*.16, -.30 + me.kick*.45), tq.setFromEuler(eul.set(me.kick*.5 + .05 - (me.draw || 0)*.5, .09, 0)), one.set(.52, .52, .52)); gun.matrix.multiplyMatrices(cam.matrixWorld, gm); gun.matrixWorldNeedsUpdate = true; gun.children.forEach((m, i) => m.visible = i == S.gun); rings.forEach((m, i) => { m.visible = S.gun > 0 && S.lvl[S.gun] == i + 2; m.matrix.copy(gun.matrix); m.matrixWorldNeedsUpdate = true }); let lamp = (x, y, z, c, r) => { tw.set(x, y, z).applyMatrix4(gun.matrix); LB.push([tw.x, tw.y, tw.z, c, r]) }
  if (S.beam && T - S.beam.T < .06){ let a = tv.set(0, 0, -.96).applyMatrix4(gun.matrix).clone(), d = tw.subVectors(S.beam.to, a), l = d.length(); tq.setFromUnitVectors(FWD, d.divideScalar(l)); let w = [1, 1.7, 2.8][S.lvl[4] - 1]*(1 + .2*Math.sin(T*90)); put('beam', a, tq, w, w, l); LB.push([S.beam.to.x, S.beam.to.y, S.beam.to.z, GREEN, S.beam.snow ? .13 : .07]) }
  let u = S.gun && S.ammo[S.gun]; if (S.gun == 1){ for (let i = 0; i < 3; i++) if (u > i) lamp(0, .27, -.42 - i*.18, dim(RGB[(S.col + 1 + i) % 5], .5), .028); if (u >= 1 && S.cool < .3) lamp(0, 0, -1.03, dim(RGB[S.col % 5], .6), .05); return }
  if (S.gun == 2){ for (let i = -4; i <= 4; i += 2) lamp(i*.1, 0, -1.04, dim(COLD, S.cool > .2 ? .15 : .4), .012); return } if (S.gun == 3){ lamp(0, 0, -.72, dim([1, 1, 1], glare ? 1 : u >= 1 ? .4 : .05), .04 + glare*.1); return } if (S.gun == 4){ lamp(0, 0, -.97, dim(GREEN, u > 0 ? .8 : .1), .022); return }
  let was = null; for (let i = 0; i <= 44; i++){ let p = coil(i/44).applyMatrix4(gun.matrix); if (was) wire(was, p, .3); was = p }
  let roll = (S.col + clamp(1 - S.cool/.105, 0, 1)) % 5; for (let i = 0; i < 12; i++){ let u = (i + roll % 1)/12, p = coil(u); p.x *= 1.2; p.y *= 1.2; p.applyMatrix4(gun.matrix); LB.push([p.x, p.y, p.z, dim(RGB[((Math.floor(S.col) - i) % 5 + 5) % 5], .3), .013]) }
}
const dim = (c, k) => [c[0]*k, c[1]*k, c[2]*k]; let LB = []
function draw(){
  for (let k in KIT) KIT[k].count = 0; LB = []; let q0 = Q1.identity()
  for (let b of S.men) if (b.hq && !b.ball && !b.dead && !b.frost){ let a = Math.atan2(me.x - b.pos.x, me.z - b.pos.z) - b.yaw, slow = b.kind == 'stare' ? 0 : 1; a = clamp(Math.atan2(Math.sin(a), Math.cos(a)), -.6, .6); b.hq.setFromEuler(eul.set(-.02 - b.lean*.7, a, b.tilt + slow*.16*Math.sin(b.t*.8) + (b.jerk || 0)*.35, 'YXZ')); b.gape = mix(b.gape || .7, b.swing > 0 || b.told || b.act > 0 || b.rush > 0 ? 1.75 : .85 + .1*Math.sin(b.t*1.7) + .4*(b.jerk || 0), .16) }
  for (let i of S.items) if (i.own){ let b = i.own; tw.copy(i.lp); let sq = i.q; if (i.f && b.hq){ tw.sub(tv.set(b.hx, FACE[1], FACE[2])).applyQuaternion(b.hq).add(tv); tw.applyMatrix4(b.m); tq.copy(b.q).multiply(Q1.copy(b.hq)).multiply(sq); let k = i.s*b.s, m = isMaw(i.k) ? b.gape || .85 : 1; if (m != 1) tw.add(tv.set(0, -.12*(m - .85)*k, .10*(m - .1)*k).applyQuaternion(tq)); put(i.k, tw, tq, k*(i.sx || 1), k*m, k); continue } if (i.k == 'stick' && !b.dead && !b.frost){ let R = i.lp.x > 0 ? 1 : -1, c = b.t*(b.big ? 2 : 3.6) + R; sq = Q1.setFromEuler(eul.set((R*b.tilt > 0 ? -.55 : .12) + .14*Math.sin(c) + .5*(1 - b.n/b.n0)*(R > 0), R*(.42 + .1*Math.sin(c*.7)), 0, 'YXZ')) } if (i.k == 'stick' && b.swing > 0) sq = Q1.setFromEuler(eul.set(-1.25*Math.min(1, (.6 - b.swing)*4), i == b.arm?.[1] ? .5 : -.5, 0, 'YXZ')); else if (i.k == 'stick' && b.act > 0 && i == b.arm?.[1]) sq = Q1.setFromEuler(eul.set(-1.2*b.act/.4, 1.1, 0, 'YXZ')); tw.applyMatrix4(b.m); tq.copy(b.q).multiply(sq); let k = i.s*b.s; put(i.k, tw, tq, k*(i.sx || 1), k, k) } else put(i.k, i.p, i.wq, i.s*(i.sx || 1), i.s, i.s)
  Q1.identity(); for (let b of S.bits) put('bit', b.p, Q1, b.s*(1 - b.t/b.life*.7)); for (let b of S.balls) put('bit', b.p, Q1, b.s); for (let p of S.pud){ tw.copy(p.p); if (!p.q){ let e = p.R*.7, x = tw.x, z = tw.z, L = [ground(x - e, z), ground(x + e, z), ground(x, z - e), ground(x, z + e), ground(x, z)]; p.y = Math.max(L[4], (L[0] + L[1])/2, (L[2] + L[3])/2) + .1; p.q = new THREE.Quaternion().setFromUnitVectors(UP, V((L[0] - L[1])/2/e, 1, (L[2] - L[3])/2/e).normalize()) } tw.y = p.y; tq.setFromAxisAngle(UP, p.t).premultiply(p.q); put('puddle', tw, tq, p.r, 1, p.r); let u = Math.max(0, 1 - (T - p.b)/50); put('slush', tw, tq, p.r*(.35 + .6*u), 1.5*u + .2, p.r*(.35 + .6*u)); let dx = me.x - tw.x, dz = me.z - tw.z, l = Math.hypot(dx, dz) || 1; if (l < 60 && powered()) LB.push([tw.x - dx/l*p.r*.45, tw.y + .03, tw.z - dz/l*p.r*.45, dim([1, .82, .6], .22 + .06*Math.sin(T*2 + p.t)), .07]) }
  for (let b of S.bulbs){ let k = b.die - T; k = k > 4 ? 1 : Math.sin(T*(9 + b.die % 5)) + Math.sin(T*23 + b.die*7) > (2.2 - k)*.7 ? .35 + k*.16 : .06; LB.push([b.p.x, b.p.y, b.p.z, k < 1 ? dim(b.c, k) : b.c, b.s]) } for (let f of S.falling) LB.push([f.p.x, f.p.y, f.p.z, f.c, f.k ? .16 : .08])
  for (let f of S.fly){ let u = f.t/f.T; for (let j = 0; j < 3; j++){ let v = Math.max(0, u - j*.035/f.T*1); tw.lerpVectors(f.a, f.to, v); LB.push([tw.x, tw.y, tw.z, dim(f.c, 1 - j*.32), (.1 - j*.02)*(f.G?.big ? 1.8 + .35*f.G.l : f.ice ? .6 : 1)*(X2() ? 1.5 : 1)]) } }
  for (let e of S.burn){ tw.copy(e.lp).addScaledVector(e.ld, -.06).applyMatrix4(e.b.m); LB.push([tw.x, tw.y, tw.z, e.c, e.G?.big ? .2 : e.G ? .06 : .1]) }
  for (let w of S.wraps){ let was = null, fst = null; for (let i = 0; i < 16; i++){ let a = i/16*Math.PI*2, r = Math.max(.03, w.R[i] - w.r + .05), p = V(Math.sin(a)*r, w.y + Math.sin(a*2)*.05, Math.cos(a)*r).applyMatrix4(w.b.m); LB.push([p.x, p.y, p.z, RGB[(w.c + i) % 5], .08]); if (was) wire(was, p); else fst = p; was = p } wire(was, fst) }
  for (let l of S.links || []) if (!l.a.gone && !l.b.gone && T - l.t < 4 && alive(l.a) && alive(l.b)){ let a = V(0, 3.3, 0).applyMatrix4(l.a.m), b = V(0, 3.3, 0).applyMatrix4(l.b.m), was = null; for (let i = 0; i <= 10; i++){ let u = i/10, p = a.clone().lerp(b, u); p.y -= 4*u*(1 - u)*.8; if (was) wire(was, p); was = p; LB.push([p.x, p.y, p.z, RGB[i % 5], .08]) } }
  for (let b of S.bolas){ let d = tw.copy(b.v).normalize(), r = V(-d.z, 0, d.x).normalize(), was = null; for (let i = 0; i < 12; i++){ let a = b.t*16, u = (i - 5.5)*.34, p = b.p.clone().addScaledVector(r, Math.cos(a)*u); p.y += Math.sin(a)*u; LB.push([p.x, p.y, p.z, RGB[i % 5], .09]); if (was) wire(was, p); was = p; if (!i || i == 11) put('weight', p, Q1, 1) } }
  for (let w of S.wires) wire(w[0], w[1])
  for (let h of YARDS) if (Math.abs(yardX(h) - me.x) < 90){ let s = STR[h], k = s.on ? .1 : S.w > 0 && h == yard() && s.L.length && up1() > 3 ? .75 + .25*Math.sin(T*6) : 1; for (let w of s.W) wire(w[0], w[1]); if (powered()) s.L.forEach((p, i) => LB.push([p.x, p.y, p.z, dim(RGB[i % 5], k), .085])) }
  for (let p of SWITCH) if (S.w > 0){ let [x, z] = p, y = ground(x, z); put('breaker', tw.set(x, y, z), Q1.identity(), 1); let off = S.sw == p; if (off ? T % .7 < .42 : true) LB.push([x + .3, y + 4.95, z + .2, off ? [1, .08, .04] : [.1, .5, .15], off ? .24 : .05]) }
  { let L = S.men.filter(alive).sort((a, b) => a.pos.distanceToSquared(me) - b.pos.distanceToSquared(me)).slice(0, 9); for (let i of S.items) if (isEye(i.k) && L.includes(i.own)){ let b = i.own, hot = b.swing > 0 || b.told || b.rush > 0 ? 1.6 : .5 + .5*(1 - b.n/b.n0) + .1*Math.sin(T*7 + b.t); if (b.stun > 0) hot = .12; tw.copy(i.lp); if (i.f){ tw.sub(tv.set(b.hx, FACE[1], FACE[2])).applyQuaternion(b.hq); tw.multiplyScalar(1.12).add(tv) } tw.applyMatrix4(b.m); LB.push([tw.x, tw.y, tw.z, dim([.42, .78, 1], hot*.5), .036*b.s*clamp(b.pos.distanceTo(eye)/24, 1, 2)]) } }
  { let E = jobNow(), J = S.job, d = E && S.done[E.h + '-' + E.i]; if (E && (J || !d)) for (let i = 0, K = J || {E}; i <= E.len; i += 1.2){ if (J && i < J.s) continue; let p = along(K, i); LB.push([p.x, p.y, p.z, dim([1, .7, .2], .3 + .22*Math.sin(T*6 - i*.8)), .05]) }
    if (J){ let P = spots(J), was = null; P.forEach((p, i) => { if (was) wire(was, p); was = p; if (i % 2 == 0) LB.push([p.x, p.y, p.z, RGB[(i >> 1) % 5], .085]) }); if (was && firing && !J.off){ let a = muzzle().clone(), l = a.distanceTo(was), o = a.clone(); for (let i = 1; i <= 12; i++){ let u = i/12, p = a.clone().lerp(was, u); p.y -= 4*u*(1 - u)*.9; wire(o, p, .45); o = p; if (i < 12) LB.push([p.x, p.y, p.z, RGB[i % 5], .05]) } } } }
  { let b = BELL[yard()], o = S.offer; if (b) put('bell', tw.set(b[0], ground(...b), b[1]), Q1.identity(), 1)
    for (let k in SIGN){ let m = SIGN[k], on = o?.k == k; m.visible = on; if (!on) continue; let D = o.p.distanceTo(eye), z = Math.max(1, D/(W < H ? 13 : 19)), q = Math.min(1, 5/D); m.position.copy(o.p); m.position.y += 1.6 + z; m.position.sub(cam.position).multiplyScalar(q).add(cam.position); m.scale.setScalar(z*q);      // held close, so no tree hides it
      m.quaternion.copy(cam.quaternion); m.updateMatrixWorld(); let n = 14; for (let i = 0; i < n; i++){ let a = i/n*Math.PI*2, r = Math.max(.9, D*.035); tw.set(Math.cos(a)*r, Math.sin(a)*r, 0).applyQuaternion(cam.quaternion).add(o.p); LB.push([tw.x, tw.y, tw.z, i/n < (S.take || 0)/.9 ? [1, .1, .05] : dim([1, .7, .2], .6 + .3*Math.sin(T*6 + i)), .04 + D*.0016]) } }
    if (X2()) for (let [x, z] of SWITCH) if (rnd() < .4) LB.push([x + rnd() - .5, ground(x, z) + 4 + rnd(), z + .3, [.6, .8, 1], .12]) }
  FOE.glow(LB); drawStrings(); drawGun(); for (let k in KIT) KIT[k].instanceMatrix.needsUpdate = true; look.bulbs(LB)
}

// ---- hands
let W = 0, H = 0, locked = false, firing = false, held = false; const keys = {}, pad = [0, 0], looks = new Map
const turn = (dx, dy, k) => { me.yaw += dx*k; me.pitch = clamp(me.pitch - dy*k, -1.4, 1.4) }
function begin(){ wakeSound(); if (S.mode == 'ready' && look.ready){ S.mode = 'play'; S.begun = T; say('') } else if (T - (S.endAt || 0) > (S.mode == 'lost' ? .25 : .9)){ if (S.mode == 'lost') thaw(); else if (S.mode == 'won') restart(true) } }
function restart(go){ fresh(); darken(); say(TOUCH ? 'Hold shoot' : 'Click to shoot', 1e9); if (go) begin() }
canvas.addEventListener('pointerdown', e => { if (e.pointerType == 'mouse'){ if (!locked && canvas.requestPointerLock && !window.__nolock) try { canvas.requestPointerLock()?.catch?.(() => {}) } catch (e){} begin(); if (e.button == 2) toss(); else if (e.button == 0) firing = true; if (!locked) looks.set(e.pointerId, [e.clientX, e.clientY]) } else { wakeSound(); looks.set(e.pointerId, [e.clientX, e.clientY]) } })
let wheeled = 0; canvas.addEventListener('wheel', e => { e.preventDefault(); if (Math.abs(e.deltaY) > 3 && performance.now() - wheeled > 160) wheeled = performance.now(), cycle(e.deltaY > 0 ? 1 : -1) }, {passive: false}); canvas.oncontextmenu = e => e.preventDefault(); document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement == canvas; if (locked) looks.clear(); else firing = false })
addEventListener('pointermove', e => { if (locked) turn(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), .0021); else if (looks.has(e.pointerId)){ let p = looks.get(e.pointerId); turn(e.clientX - p[0], e.clientY - p[1], e.pointerType == 'mouse' ? .0045 : .0064); p[0] = e.clientX; p[1] = e.clientY } })
const up = e => { if (e.pointerType == 'mouse' && e.button != 2) firing = false; looks.delete(e.pointerId) }; addEventListener('pointerup', up); addEventListener('pointercancel', up)
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey) return; let k = e.code; if (/^Digit[1-5]/.test(k)) equip(k[5] - 1); if (!/^(Key[WASDQERFXCM]|Arrow|Space|Shift|Enter|Backspace)/.test(k)) return; e.preventDefault(); keys[k] = 1; if (e.repeat) return; wakeSound()
  if (k == 'KeyQ') equip(S.last && S.lvl[S.last - 1] && S.last - 1 != S.gun ? S.last - 1 : 0); if (k == 'KeyE') cycle(1); if (k == 'KeyF') toss(); if (k == 'KeyR') use(); if (k == 'KeyX' || k == 'Backspace') unhang(); if (k == 'KeyC') firing = true, begin(); if (k == 'KeyM') mute(); if (k == 'Enter'){ if (S.prep > 0) S.prep = Math.min(S.prep, .1); begin() }
}); addEventListener('keyup', e => { keys[e.code] = 0; if (e.code == 'KeyC') firing = false }); addEventListener('blur', () => { for (let k in keys) keys[k] = 0; firing = false })
{ let p = $('#pad'), id = null, mv = e => { let r = p.getBoundingClientRect(), x = (e.clientX - r.left)/r.width*2 - 1, y = (e.clientY - r.top)/r.height*2 - 1, l = Math.max(1, Math.hypot(x, y)*1.02); pad[0] = x/l; pad[1] = y/l; p.firstChild.style.transform = `translate(${pad[0]*41}px,${pad[1]*41}px)` }; p.onpointerdown = e => { begin(); id = e.pointerId; p.setPointerCapture(id); mv(e) }; p.onpointermove = e => { if (e.pointerId == id) mv(e) }; p.onpointerup = p.onpointercancel = () => { id = null; pad[0] = pad[1] = 0; p.firstChild.style.transform = '' }
  let f = $('#fire'); f.onpointerdown = e => { begin(); firing = true; f.setPointerCapture(e.pointerId); looks.set(e.pointerId, [e.clientX, e.clientY]) }; f.onpointerup = f.onpointercancel = e => { firing = false; looks.delete(e.pointerId) }; $('#toss').onpointerdown = () => { begin(); toss() }; $('#swap').onpointerdown = () => cycle(1); $('#use').onpointerdown = () => { begin(); use() }; let j = $('#jump'); j.onpointerdown = () => { begin(); keys.Space = 1 }; j.onpointerup = j.onpointercancel = j.onpointerleave = () => keys.Space = 0 }

// ---- frame
let last = performance.now(), over = 0, grown = 0; const cost = [0, 0, 0]
function frame(now){
  requestAnimationFrame(frame); let dt = clamp((now - last)/1000, .001, .1); last = now; let t0 = performance.now()
  if (W != innerWidth || H != innerHeight){ W = innerWidth; H = innerHeight; cam.aspect = W/H; cam.fov = W < H ? 76 : 62; cam.updateProjectionMatrix() }
  if (look.ready) near()
  if (look.ready && !held){
    if (now > grown){ grown = now + (plants(true) ? 60 : 1500); if (!unsnow.done) unsnow() }
    walk(dt); over += dt; let n = 0; while (over > 1/60 && n++ < 6){ over -= 1/60; step(1/60) } if (n > 6) over = 0
    look2(); let h = target(dir); aimed = h.b && !h.b.dead ? h.b : null
  }
  flash = Math.max(0, flash - dt*1.6); if (S.mode != 'won') look.air.grade = [AIR.grade[0]*(1 + flash*.9), AIR.grade[1], AIR.grade[2], AIR.grade[3]]
  let j = me.shake*me.shake*.05; { let d = 9; for (let L of S.hung){ let x = me.x - L.p.x, z = me.z - L.p.z, u = x*L.ux + z*L.uz; if (u > 0 && u < L.len) d = Math.min(d, Math.abs(x*L.uz - z*L.ux)) } me.duck = (me.duck || 0) + ((d < 1.8 && !me.air ? 1 - d/1.8 : 0)*2.3 - (me.duck || 0))*Math.min(1, dt*12) }
  cam.position.set(me.x + (rnd() - .5)*j, me.y + 5.45 - me.duck + Math.sin(me.walked*2.1)*.03 - me.land*.22, me.z); cam.rotation.set(me.pitch + me.kick*.012 + (rnd() - .5)*j*.3, -me.yaw, 0); cam.updateMatrixWorld()
  draw(); hud(dt); let c = performance.now() - t0; cost[0] += c; cost[1]++; cost[2] = Math.max(cost[2], c); look.frame(cam, true)
  if (look.ready && !frame.said){ frame.said = 1; say(TOUCH ? 'Hold shoot' : 'Click to shoot', 1e9) }
}
fresh(); requestAnimationFrame(frame)
// a browser may keep an old copy of the page for hours: ask for the newest, and move to it once, only before a run
const VER = +new URL(import.meta.url).search.slice(1) || 0; $('#ver').textContent = 'version ' + VER
async function newer(){ try { let n = +(await (await fetch('snowmen.html', {cache: 'no-store'})).text()).match(/snowmen\.js\?(\d+)/)[1], u = new URL(location.href); if (n > VER && S.mode == 'ready' && u.searchParams.get('v') != n){ u.searchParams.set('v', n); location.replace(u) } } catch (e){} }
if (VER){ newer(); document.addEventListener('visibilitychange', () => { if (!document.hidden && S.mode == 'ready') newer() }) }
window.__snow = {waves: WAVES.length, get S(){ return S }, me, keys, look, step, walk, fresh, cost, STR, YARDS, yardX, target, look2, dir, eye, scr, alive, left, begin, blast, man, toss, give, equip, unsnow, use, spotAt, SWITCH, dark, light, lit, stage, finale, jobNow, jobAt, EDGE, yard, WAVES, offer, mult, hang, ANCH, fits, kill, solids, next, get ice(){ return iced }, get aimed(){ return aimed }, set fire(v){ firing = v }, set held(v){ held = v }, set quiet(v){ quiet = v }, plants, get T(){ return T }, BOX, POSTS, drop, face, snd, get sound(){ return {ac, ears, muted, voices} }, mute}
