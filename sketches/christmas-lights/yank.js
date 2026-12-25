// Yank: January. The strings come down the fast way.
// Feet, pounds and seconds: masses are weight/32, forces are pounds.
import * as THREE from './three.module.min.js'
import {loadStreet, loadHouse, Geo, C, runs, slots, houses, landY, rng} from './street.js?5'
import {itemGeo} from './items.js?5'
import {openLook} from './street-look.js?2'
import './tries.js?2'

// ==== the street: the real block, drawn by street-look.js. Everything here that moves is added to look.scene ====
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), $ = s => document.querySelector(s)
const canvas = $('#c'), cam = new THREE.PerspectiveCamera(50, 1, .3, 6000), START = 19
await loadStreet('e')
const N = houses.length, EYE_Z = 47, plants = fetch('street/e.json?5').then(r => r.json()).then(d => d.plants)
const look = await openLook(canvas, {side: 'e', mood: 'eve', at: [houses[START].x, 6, EYE_Z]}).catch(e => { $('#hint').textContent = e.message; $('#hint').classList.add('on'); throw e })
const scene = look.scene, mat = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
const put = g => { let m = new THREE.Mesh(g, mat); m.frustumCulled = false; scene.add(m); return m }
const MAXW = 6000, wP = new THREE.BufferAttribute(new Float32Array(MAXW*6), 3), wireG = new THREE.BufferGeometry(); wP.setUsage(THREE.DynamicDrawUsage); wireG.setAttribute('position', wP)
const wire = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({color: '#16301f'})); wire.frustumCulled = false; scene.add(wire)

const loading = {}
const fetchHouse = i => loading[i] ||= loadHouse(i)

// ==== what things bump into: the house as heights from above and depths from the front ====
const Q = .25, SOLID = {}
function solidOf(i, g, green){
  let h = houses[i], x0 = h.x0 - 4, nx = Math.ceil((h.x1 - h.x0 + 8)/Q), z0 = -45, nz = 260, ny = 190
  let top = new Float32Array(nx*nz).fill(-99), front = new Float32Array(nx*ny).fill(-99), P = g.attributes.position.array, I = g.index.array, kind = g.attributes.aK.array
  for (let t = 0; t < I.length; t += 3){
    if (kind[I[t]*3] == 4) continue           // the snow that street.js puts on roofs
    let a = I[t]*3, b = I[t + 1]*3, c = I[t + 2]*3, L = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2])), n = Math.min(260, Math.ceil(L/.2))
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++){
      let s = u/n, r = v/n, w = 1 - s - r, x = P[a]*w + P[b]*s + P[c]*r, y = P[a + 1]*w + P[b + 1]*s + P[c + 1]*r, z = P[a + 2]*w + P[b + 2]*s + P[c + 2]*r
      let i = Math.floor((x - x0)/Q), j = Math.floor((z - z0)/Q), k = Math.floor((y + 1)/Q)
      if (i < 0 || i >= nx) continue
      if (j >= 0 && j < nz && y > top[j*nx + i]) top[j*nx + i] = y
      if (k >= 0 && k < ny && z > front[k*nx + i]) front[k*nx + i] = z
    }
  }
  // ground, and the bushes that stand on it
  let gx = 2*Math.ceil((h.x1 - h.x0 + 50)), gz = 160, gr = new Float32Array(gx*gz), g0 = h.x0 - 25
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) {
    let x = g0 + i*.5, z = -20 + j*.5, y = look.height(x, z); if (!isFinite(y)) y = landY(x, z); gr[j*gx + i] = y
    for (let [k, px, pz, ph, pr] of green) if (k == 'fir' || k == 'green'){ let d = Math.hypot(x - px, z - pz)/pr; if (d < 1) gr[j*gx + i] = Math.max(gr[j*gx + i], y + ph*(k == 'fir' ? 1 - d : Math.sqrt(1 - d*d))) }
  }
  return {x0, nx, z0, nz, ny, top, front, gx, gz, gr, g0}
}
let W0 = null
function topAt(x, z){
  let u = (x - W0.x0)/Q - .5, v = (z - W0.z0)/Q - .5, i = Math.floor(u), j = Math.floor(v)
  if (i < 0 || j < 0 || i >= W0.nx - 1 || j >= W0.nz - 1) return -99
  let k = j*W0.nx + i, T = W0.top, a = T[k], b = T[k + 1], c = T[k + W0.nx], d = T[k + W0.nx + 1], hi = Math.max(a, b, c, d)
  if (hi - Math.min(a, b, c, d) > 1.1) return hi
  u -= i; v -= j; return (a*(1 - u) + b*u)*(1 - v) + (c*(1 - u) + d*u)*v
}
const frontAt = (x, y) => { let i = Math.floor((x - W0.x0)/Q), k = Math.floor((y + 1)/Q); return i < 0 || k < 0 || i >= W0.nx || k >= W0.ny ? -99 : W0.front[k*W0.nx + i] }
function gndAt(x, z){
  let u = clamp((x - W0.g0)*2, 0, W0.gx - 1.01), v = clamp((z + 20)*2, 0, W0.gz - 1.01), i = Math.floor(u), j = Math.floor(v), k = j*W0.gx + i, G = W0.gr; u -= i; v -= j
  return (G[k]*(1 - u) + G[k + 1]*u)*(1 - v) + (G[k + W0.gx]*(1 - u) + G[k + W0.gx + 1]*u)*v
}
// depth of a point below the surface, and which way is out. kind 1 roof, 2 wall, 3 ground
const hit = {d: 0, x: 0, y: 1, z: 0, kind: 0}
function touch(x, y, z, r){
  hit.d = 0
  let t = topAt(x, z)
  if (y - r < t){
    let f = frontAt(x, Math.min(y, t - .1))
    if (z - r < f){
      let sx = topAt(x + .5, z) - topAt(x - .5, z), sz = topAt(x, z + .5) - topAt(x, z - .5); if (Math.abs(sx) > 2.2) sx = 0; if (Math.abs(sz) > 2.2) sz = 0
      let n = 1/Math.hypot(sx, 1, sz), up = (t - y + r)*n, out = f - z + r
      if (up < out) hit.d = up, hit.x = -sx*n, hit.y = n, hit.z = -sz*n, hit.kind = 1
      else hit.d = out, hit.x = 0, hit.y = 0, hit.z = 1, hit.kind = 2
    }
  }
  let g = gndAt(x, z) - y + r
  if (g > 0 && (hit.d <= 0 || hit.kind != 1)){ let sx = gndAt(x + .5, z) - gndAt(x - .5, z), sz = gndAt(x, z + .5) - gndAt(x, z - .5), n = 1/Math.hypot(sx, 1, sz); hit.d = g*n; hit.x = -sx*n; hit.y = n; hit.z = -sz*n; hit.kind = 3 }
  return hit.d > 0
}

// ==== ropes: particles joined by wire. Clipped particles are fixed until the clip lets go ====
const TYPES = [{gap: .42, s: .04, lb: .035}, {gap: 1, s: .075, lb: .09}]
const PCOL = [['#ffd08a'], ['#dfeaff'], ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c'], ['#ff3426', '#fff0d8']]
const G0 = 32, SUB = 12, H = 1/60/SUB, BREAK = 48, STIFF = 1500, HAND = 5.5
let n = 0, X, P0, U, IM, CL, SH, ST, FX, TX           // positions, last positions, speeds, 1/mass, clip strength, along-the-run direction, style, force on the clip
let segs = [], ties = [], bodies = [], clips = []
const node = (p, m, clip, dir, st) => { let i = n++; X.set([p.x, p.y, p.z], i*3); P0.set([p.x, p.y, p.z], i*3); IM[i] = clip ? 0 : 1/m; CL[i] = clip; if (dir) SH.set([dir.x, dir.y, dir.z], i*3); ST[i] = st; TX[i] = 0; return i }
const link = (a, b, slack = 1) => segs.push({a, b, L: Math.max(.08, Math.hypot(X[a*3] - X[b*3], X[a*3 + 1] - X[b*3 + 1], X[a*3 + 2] - X[b*3 + 2])*slack), T: 0, cut: false})

// ==== things: one mass, a few points that touch, a round for bumping each other ====
function body(o){
  Object.assign(o, {vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, im: 32/o.lb, still: true, calm: 0, down: false, by: 0, home: o.p.clone(), v0: 0})
  o.ii = o.im/(o.r*o.r*.5); o.pp = o.p.clone(); o.qp = o.q.clone(); bodies.push(o); return o
}
// recentre a shape, keep its bulbs, take the corners of its box as the points that touch
const shapes = {}
function shape(name, make){
  if (shapes[name]) return shapes[name]
  let {geo, bulbs, lb, s = 1} = make(); geo = geo.clone(); geo.scale(s, s, s); geo.computeBoundingBox()
  let c = geo.boundingBox.getCenter(V(0, 0, 0)), e = geo.boundingBox.getSize(V(0, 0, 0)).multiplyScalar(.5); geo.translate(-c.x, -c.y, -c.z)
  let pts = []; for (let k = 0; k < 8; k++) pts.push([(k & 1 ? 1 : -1)*e.x*.85, (k & 2 ? 1 : -1)*e.y*.97, (k & 4 ? 1 : -1)*e.z*.85])
  return shapes[name] = {geo, bulbs: bulbs.map(b => ({...b, p: b.p.clone().multiplyScalar(s).sub(c), s: .022})), c, e, pts, lb}
}
const itemShape = (name, k, lb, s) => shape(name, () => ({...itemGeo(k), lb, s}))
const box = (w, h, col, rib) => shape('box' + w + h + col, () => {
  let g = new Geo(0), bulbs = [], a = w/2; g.box(-a, 0, -a, a, h, a, C(col)); g.box(-.07, 0, -a - .02, .07, h + .02, a + .02, C(rib)); g.box(-a - .02, 0, -.07, a + .02, h + .02, .07, C(rib))
  for (let s of [-1, 1]) g.ball(V(s*.15, h + .1, 0), V(.16, .1, .08), C(rib), 0, 8)
  bulbs.push({p: V(0, h*.6, a + .25), c: '#ffd9a0', s: 1}); return {geo: g.done(), bulbs, lb: 1.5 + w*h}
})
const cane = () => shape('cane', () => {
  let g = new Geo(0), P = t => t < .7 ? V(0, t/.7*2.3, 0) : V(.36 - Math.cos((t - .7)/.3*3.3)*.36, 2.3 + Math.sin((t - .7)/.3*3.3)*.4, 0)
  for (let i = 0; i < 20; i++) g.tube(P(i/20), P((i + 1)/20), .09, .09, i % 4 < 2 ? C('#c22a28') : C('#f3ece0'), 0, 8)
  return {geo: g.done(), bulbs: [], lb: 1.5}
})
// blow-moulded plastic, lit by a bulb inside: hollow, light, tall for its foot
const mold = {
  santa(g){
    let red = C('#c4241c'), white = C('#efe9dc'), skin = C('#e8b48c'), ink = C('#24201e')
    g.ball(V(0, .2, .06), V(.46, .22, .42), ink, 0, 14); g.ball(V(0, .95, 0), V(.62, .85, .52), red, 0, 20); g.tube(V(0, .72, 0), V(0, .86, 0), .635, .635, ink, 0, 20); g.ball(V(0, .79, .62), V(.09, .08, .04), C('#d9b24a'), 0, 8)
    for (let s of [-1, 1]) g.ball(V(s*.52, 1.05, .18), V(.17, .42, .2), red, 0, 12), g.ball(V(s*.5, .68, .36), V(.14, .12, .14), white, 0, 10)
    g.ball(V(0, 1.95, .04), V(.38, .36, .36), skin, 0, 16); g.ball(V(0, 1.72, .18), V(.38, .4, .27), white, 0, 16); g.ball(V(0, 1.97, .4), V(.07, .06, .06), C('#cf6a50'), 0, 8)
    for (let s of [-1, 1]) g.ball(V(s*.13, 2.05, .37), V(.035, .045, .03), ink, 0, 6)
    g.tube(V(0, 2.16, .02), V(0, 2.3, .02), .4, .4, white, 0, 18); g.tube(V(0, 2.3, .02), V(.12, 2.85, 0), .34, .06, red, 0, 16); g.ball(V(.14, 2.88, 0), V(.11, .11, .11), white, 0, 10)
  },
  frosty(g){
    let white = C('#e6e4dc'), ink = C('#24201e'), red = C('#b8261f')
    g.ball(V(0, .62, 0), V(.66, .64, .56), white, 0, 20); g.ball(V(0, 1.52, 0), V(.48, .48, .42), white, 0, 18); g.tube(V(0, 1.72, 0), V(0, 1.86, 0), .4, .36, red, 0, 16); g.quad(V(.1, 1.8, .38), V(.27, 1.8, .36), V(.3, 1.2, .46), V(.13, 1.2, .48), red)
    g.ball(V(0, 2.12, 0), V(.36, .34, .34), white, 0, 16); g.ball(V(0, 2.1, .36), V(.05, .05, .12), C('#d8702a'), 0, 8); for (let s of [-1, 1]) g.ball(V(s*.13, 2.2, .31), V(.035, .045, .03), ink, 0, 6)
    for (let y of [1.35, 1.6]) g.ball(V(0, y, .42), V(.045, .045, .03), ink, 0, 6); g.tube(V(0, 2.36, 0), V(0, 2.41, 0), .46, .46, ink, 0, 16); g.ball(V(0, 2.41, 0), V(.46, .02, .46), ink, 0, 14); g.tube(V(0, 2.41, 0), V(0, 2.85, 0), .28, .3, ink, 0, 16); g.ball(V(0, 2.85, 0), V(.3, .03, .3), ink, 0, 12)
  },
  candle(g){
    let red = C('#c4241c'), white = C('#efe9dc'); g.tube(V(0, 0, 0), V(0, .3, 0), .42, .34, white, 0, 16); g.tube(V(0, .3, 0), V(0, 2.45, 0), .27, .25, red, 0, 16)
    for (let [a, l] of [[0, .5], [1.4, .8], [2.7, .35], [4, .7], [5.2, .45]]) g.tube(V(Math.sin(a)*.25, 2.45, Math.cos(a)*.25), V(Math.sin(a)*.27, 2.45 - l, Math.cos(a)*.27), .07, .05, white, 0, 6)
    g.ball(V(0, 2.45, 0), V(.27, .06, .27), white, 0, 14); g.ball(V(0, 2.8, 0), V(.13, .3, .13), C('#ffb52e'), 0, 12)
  }
}
const figure = (name, lb) => shape(name, () => { let g = new Geo(0); mold[name](g); return {geo: g.done(), bulbs: [{p: V(0, 1.1, .95), c: '#ffca8a', s: 1}, {p: V(0, 2.2, .7), c: '#ffca8a', s: 1}], lb} })
function thing(sh, x, y, z, ry, o){
  let q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), p = sh.c.clone().applyQuaternion(q).add(V(x, y, z)), m = put(sh.geo); m.matrixAutoUpdate = false
  return body({p, q, sh, mesh: m, pts: sh.pts, lb: sh.lb, r: Math.cbrt(sh.e.x*sh.e.y*Math.max(sh.e.z, .25))*1.05, hold: 3, worth: 50, ...o})
}

// dead leaves in the gutters: a flat curl each, falling the way leaves do
const MAXL = 700, leafG = new THREE.PlaneGeometry(.26, .17, 2, 1); { let p = leafG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i))*.5) }
const leafM = new THREE.InstancedMesh(leafG, new THREE.MeshBasicMaterial({side: THREE.DoubleSide}), MAXL); leafM.frustumCulled = false; scene.add(leafM)
let leaves = []
const BROWN = ['#6b4a2c', '#7d5a34', '#55402c', '#8a6a3e', '#4b382a'].map(c => new THREE.Color(c))
const clipG = (() => { let g = new Geo(0); g.box(-.03, -.06, -.04, .03, .06, .04, C('#b9bec2')); return g.done() })()
const clipM = new THREE.InstancedMesh(clipG, mat, 900); clipM.frustumCulled = false; scene.add(clipM)
function shed(x, y, r, k){ for (let d of leaves) if (!d.go && k > 0 && Math.abs(d.x - x) < r && Math.abs(d.y - y) < 1){ d.go = 1; d.vx = Math.sin(d.s*9)*1.5; d.vy = 1 + d.s % 1*2; d.vz = 2 + d.s*7 % 1*2.5; k-- } }
function stepLeaves(dt){ for (let d of leaves) if (d.go == 1){
  let t = time*5 + d.s*20; d.vx += (Math.sin(t)*2.2 - d.vx)*dt*2.5; d.vz += (Math.cos(t*.8)*1.6 + .3 - d.vz)*dt*1.6; d.vy += (-3.2 - Math.sin(t*1.7)*1.4 - d.vy)*dt*4; d.x += d.vx*dt; d.y += d.vy*dt; d.z += d.vz*dt; d.a += dt*(4 + d.s % 1*5)
  if (touch(d.x, d.y, d.z, .03)){ d.y += hit.y*hit.d; d.z += hit.z*hit.d; if (hit.kind == 3) d.go = 2, d.a = 0 } } }

// ==== dressing a house ====
let house = 19, R, usedMeshes = [], drag = null, pull = null, pulls = 3, score = 0, total = 0, round = 0, simOn = false, quiet = 0, settledAt = 0
const popWait = {t: 0}
let time = 0
async function dress(i){
  let ticket = dress.k = (dress.k || 0) + 1, [g, green] = await Promise.all([fetchHouse(i), plants]); camGoal = h0(i); while (!look.ready || look.V.left(60)) { await new Promise(r => setTimeout(r, 80)); if (ticket != dress.k) return }; if (ticket != dress.k) return
  W0 = SOLID[i] ||= solidOf(i, g, green); SOLID[i].gr0 ||= W0.gr.slice(); W0.gr.set(SOLID[i].gr0)
  house = i; R = rng(i + 3); for (let b of bodies) if (b.mesh) scene.remove(b.mesh)
  segs = []; ties = []; bodies = []; clips = []; n = 0; drag = pull = null; simOn = false; time = 0; popWait.t = 0; leaves = []
  X = new Float64Array(9000); P0 = new Float64Array(9000); U = new Float64Array(9000); IM = new Float64Array(3000); CL = new Float32Array(3000); SH = new Float32Array(9000); FX = new Float64Array(9000); TX = new Float32Array(3000); ST = new Uint8Array(3000)
  let h = houses[i], mine = runs.filter(r => r.h == i && r.hooks[0].p.z > -14 && r.hooks[0].p.z < 14 && ['gutter', 'gable', 'rail', 'window', 'door', 'post'].includes(r.name)).map(r => ({name: r.name, pts: r.hooks.map(d => d.p.clone()), tight: r.hooks[0].tight}))
  let posts = 0; mine = mine.filter(r => r.name != 'post' || posts++ % 2 == 0 && posts < 6)
  // every edge gets one string, long edges a second looser one; ends are plugged into whatever starts nearby
  for (let r of mine.slice()) if (r.name == 'gutter' || r.name == 'gable'){
    let q = r.pts.map((p, k) => p.clone().add(V(0, k % 2 ? -1.5 : -.15, .12))); mine.push({name: 'swag', pts: q, tight: .16})
  }
  let used = new Set, k = 0, firstClip = p => p
  mine.sort((a, b) => b.pts[0].y - a.pts[0].y)
  while (used.size < mine.length){
    let r = mine.find(r => !used.has(r)), last = null, end = null
    while (r){
      used.add(r); let st = r.name == 'swag' ? [0, 16][k % 2] : r.name == 'gutter' || r.name == 'gable' ? [33, 17, 49][k % 3] : [0, 32, 48][k % 3]; k++   // type + 16*palette, type is 0 or 1
      let T = TYPES[st & 15], m = T.lb/32
      r.pts.forEach((p, j) => {
        let q = r.pts[Math.min(j + 1, r.pts.length - 1)], o = r.pts[Math.max(0, j - 1)], dir = q.clone().sub(o).normalize()
        let c = node(p.clone().add(V(0, 0, .08)), m, (r.name == 'swag' && j % 2 ? 0 : 6 + 2.4*R()), dir, st)
        if (last != null) span(last, c, j ? r.tight : .12, m, st)
        last = c; if (CL[c]) clips.push(c)
      })
      end = r.pts.at(-1); let best = 13; r = null
      for (let o of mine) if (!used.has(o)) for (let e of [0, 1]){ let d = (e ? o.pts.at(-1) : o.pts[0]).distanceTo(end); if (d < best) best = d, r = o, r.flip = e }
      if (r?.flip) r.pts.reverse()
    }
  }
  function span(a, b, tight, m, st){
    let A = V(...X.subarray(a*3, a*3 + 3)), B = V(...X.subarray(b*3, b*3 + 3)), L = A.distanceTo(B), c = Math.max(1, Math.round(L/.75)), prev = a
    for (let j = 1; j <= c; j++){
      let u = j/c, p = A.clone().lerp(B, u); p.y -= 4*u*(1 - u)*L*tight
      for (let t = 0; t < 6 && j < c && touch(p.x, p.y, p.z, .06); t++) p.x += hit.x*hit.d, p.y += hit.y*hit.d, p.z += hit.z*hit.d
      let q = j == c ? b : node(p, m*.75, 0, null, st); link(prev, q, 1.015); prev = q
    }
  }
  // tie things on
  let near = (x, y, z, max, clipOnly) => { let b = -1, bd = max; for (let j = 0; j < n; j++){ let d = Math.hypot(X[j*3] - x, X[j*3 + 1] - y, X[j*3 + 2] - z); if (d < bd && (!clipOnly || CL[j])) bd = d, b = j } return b }
  let tie = (b, j, at, L, F = 26) => { if (j < 0) return; let q = V(...at), w = q.clone().applyQuaternion(b.q).add(b.p), d = Math.hypot(X[j*3] - w.x, X[j*3 + 1] - w.y, X[j*3 + 2] - w.z); ties.push({b, j, at: q, L: Math.max(L, d*1.03), F, T: 0, cut: false}) }
  let wreath = itemShape('wreath', 0, 4, .72), star = itemShape('star', 4, 1.4, .62), deer = itemShape('deer', 6, 9, .55), bowS = itemShape('bow', 3, .6, .6)
  let boxes = [box(1.3, 1, '#8f2028', '#d9c48a'), box(1, 1.3, '#1c5a40', '#e8e4da'), box(1.1, .8, '#28508c', '#d9c48a')]
  let wins = slots.filter(s => s.h == i && s.type == 'win' && s.p.z > -12 && s.w > 1.4 && s.hgt > 2.5).slice(0, 7)
  for (let s of wins.filter((_, j) => j % 2 == 0 || wins.length < 5)){ let y = s.p.y + s.hgt*.62, b = thing(wreath, s.p.x + Math.sin(s.ry)*.25, y, s.p.z + Math.cos(s.ry)*.25, s.ry, {hold: 7, worth: 60, name: 'wreath'}); tie(b, near(b.p.x, b.p.y + .8, b.p.z, 5), [0, .68, 0], .3) }
  for (let s of slots.filter(s => s.h == i && s.type == 'door' && s.p.z > -12).slice(0, 1)){ let b = thing(wreath, s.p.x, s.p.y, s.p.z + .2, s.ry, {hold: 7, worth: 60, name: 'wreath'}); tie(b, near(b.p.x, b.p.y + .8, b.p.z, 6), [0, .68, 0], .3) }
  // ornaments hang off the loose string
  let hung = 0
  for (let j = 4; j < n - 4; j++) if (!CL[j] && X[j*3 + 1] > 9 && (j*7 + i) % 13 == 0 && hung < 12){
    let sh = hung++ % 2 ? star : bowS, x = X[j*3], y = X[j*3 + 1] - sh.e.y - .25, z = X[j*3 + 2] + .12, b = thing(sh, x - sh.c.x, y - sh.c.y, z - sh.c.z, 0, {hold: 0, worth: 25, hung: true, name: 'ornament'}); tie(b, j, [0, sh.e.y, 0], .2) }
  // the porch roof: plastic figures, a wire deer, a lit box. Leaves in every gutter
  let santa = figure('santa', 6), frosty = figure('frosty', 5), candle = figure('candle', 4)
  for (let r of mine.filter(r => r.name == 'gutter' || r.name == 'gable' && Math.abs(r.pts[0].y - r.pts.at(-1).y) < 1)){
    let a = r.pts[0].x < r.pts.at(-1).x ? r.pts[0] : r.pts.at(-1), b = a == r.pts[0] ? r.pts.at(-1) : r.pts[0], w = b.x - a.x
    if (a.y < 18 && w > 8) for (let [u, sh, ry, name, worth] of [[.1, candle, 0, 'figure', 80], [.27, deer, .15, 'deer', 120], [.45, santa, .1, 'figure', 120], [.6, boxes[0], .3, 'box', 60], [.74, frosty, -.15, 'figure', 100], [.9, candle, .1, 'figure', 80]]){
      if (w < 16 && (sh == candle || sh == deer)) continue
      let x = a.x + w*u, z = a.z - 1.7, y = topAt(x, z); if (y < a.y - 1 || y > a.y + 3) continue
      let d = thing(sh, x, y + .02, z, ry, {hold: 5, worth, name, roof: 1}); tie(d, near(x, a.y, a.z, 6, true), [sh == deer ? .3 : 0, -sh.e.y*.3, sh.e.z*.6], .5, 34)
    }
    if (r.name == 'gutter') for (let k = 0; k < w*11 && leaves.length < MAXL; k++){ let s = R()*10; leaves.push({x: a.x + R()*w, y: a.y + (b.y - a.y)*.5 + .1 + R()*.1, z: a.z - .12 - R()*.22, s, a: s*3, go: 0, vx: 0, vy: 0, vz: 0}) }
  }
  leaves.forEach((d, i) => leafM.setColorAt(i, BROWN[i*7 % 5])); if (leafM.instanceColor) leafM.instanceColor.needsUpdate = true
  // the yard: figures, boxes, canes and a deer wherever the real bushes leave room
  let low = mine.filter(r => (r.name == 'gutter' || r.name == 'gable' || r.name == 'window') && r.pts[0].y < 18).sort((a, b) => b.pts[0].distanceTo(b.pts.at(-1)) - a.pts[0].distanceTo(a.pts.at(-1)))[0], taken = []
  let bare = (x, z, r) => { for (let a = -r; a <= r; a += r) for (let c = -r; c <= r; c += r) if (gndAt(x + a, z + c) > landY(x + a, z + c) + .9 || z + c < 1 || topAt(x + a, z + c) > landY(x, z) + .8) return false; return !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + r) }
  let stand = (sh, u, ry, o) => { let x0 = h.x0 + (h.x1 - h.x0)*u, z0 = h.f + 11, r = Math.max(.45, Math.min(1.1, sh.e.x*.9)), best = null, bd = 1e9
    for (let x = h.x0 + .5; x <= h.x1 - .5; x += .5) for (let z = h.f + 5; z <= Math.min(19, h.f + 15); z += .5){ let d = Math.hypot(x - x0, (z - z0)*.8); if (d < bd && bare(x, z, r)) bd = d, best = [x, z] }
    if (!best) return null; taken.push([...best, r]); return thing(sh, best[0], gndAt(...best) + .01, best[1], ry, o) }
  let left = [stand(santa, .06, .1, {hold: 4, worth: 100, name: 'figure'}), ...[.18, .24, .3].map(u => stand(cane(), u, 0, {hold: 2, worth: 40, name: 'cane'})), stand(frosty, .38, .1, {hold: 4, worth: 100, name: 'figure'})].filter(d => d)
  let right = [stand(deer, .92, .3, {hold: 4, worth: 100, name: 'deer'}), stand(boxes[0], .8, .3, {hold: 2, worth: 50, name: 'box'}), stand(boxes[1], .74, -.2, {hold: 2, worth: 50, name: 'box'}), stand(boxes[2], .67, .5, {hold: 2, worth: 50, name: 'box'}), stand(candle, .58, 0, {hold: 3, worth: 80, name: 'figure'})].filter(d => d)
  let line = (from, list) => { // a string down from the edge, on through the things in the yard
    let last = from; for (let b of list){ let p = b.p.clone().add(V(0, b.sh.e.y*.5, b.sh.e.z + .1)), c = node(p, .003, 0, null, 32); span(last, c, .03, .0012, 32); tie(b, c, [0, b.sh.e.y*.5, b.sh.e.z], .12, 30); last = c } }
  if (low){ let a = low.pts[0].x < low.pts.at(-1).x ? low.pts[0] : low.pts.at(-1), b = a == low.pts[0] ? low.pts.at(-1) : low.pts[0]
    line(near(b.x, b.y, b.z, 9, true), right); line(near(a.x, a.y, a.z, 9, true), left) }
  P0.set(X); clips = clips.filter(c => CL[c]); lost = []
  pulls = 3; score = 0; chainN = 0; hint('Grab a string and rip it down'); draw(); hud()
  let nx = seq[(seq.indexOf(i) + 1) % seq.length]; for (let j of [nx, i - 1, i + 1]) if (j >= 0 && j < N) fetchHouse(j)
  ready = true
}
const seq = [19, 20, 21, 22, 23]
let ready = false, lost = [], chainN = 0

// ==== the pull ====
function drop(b, by){
  if (b.down) return; b.down = true; b.still = false; b.calm = 0; b.by = by
  // knocked loose by something else that was falling counts more each time
  if (by) chainN++; tally(b.worth*(by ? 1 + chainN : 1), b.name)
}
function tally(v, name){ if (!pull) return; pull.v += v; score += v; if (name == 'clip') pull.clips++; else pull.things++ }
function wakeBody(b, by){ if (b.still){ b.still = false; b.calm = 0 } if (!b.down) drop(b, by) }
function pop(i, quietly){
  if (!CL[i]) return; CL[i] = 0; IM[i] = 32/(TYPES[ST[i] & 15].lb*.75); tally(10, 'clip')
  let x = X[i*3], y = X[i*3 + 1], z = X[i*3 + 2]
  lost.push({clip: 1, p: V(x, y, z), v: V((Math.random() - .5)*5, 2 + Math.random()*4, 3 + Math.random()*5), a: Math.random()*6, w: 9 + Math.random()*20})
  if (!quietly) sfx.pop(pull ? pull.clips : 0)
  shed(x, y, 1.1, 7)
}
function moveBody(b, rx, ry, rz, nx, ny, nz, c, other){  // push point r by c along n, returns the lambda
  let cx = ry*nz - rz*ny, cy = rz*nx - rx*nz, cz = rx*ny - ry*nx, w = b.still ? 0 : b.im + (cx*cx + cy*cy + cz*cz)*b.ii, l = c/(w + other)
  if (!b.still){
    b.p.x += b.im*l*nx; b.p.y += b.im*l*ny; b.p.z += b.im*l*nz
    let q = b.q, k = .5*b.ii*l, ax = cx*k, ay = cy*k, az = cz*k, X = q.x, Y = q.y, Z = q.z, S = q.w
    q.x += ax*S + ay*Z - az*Y; q.y += ay*S + az*X - ax*Z; q.z += az*S + ax*Y - ay*X; q.w -= ax*X + ay*Y + az*Z; q.normalize()
  }
  return l
}
const rot = V(0, 0, 0)
let order = 1
function substep(){
  time += H; order = -order
  // ropes
  let air = Math.exp(-H*1.5)
  for (let i = 0; i < n; i++){
    let k = i*3; if (!IM[i]) continue
    U[k] *= air; U[k + 1] = U[k + 1]*air - G0*H; U[k + 2] *= air
    let s = Math.hypot(U[k], U[k + 1], U[k + 2]); if (s > 85) s = 85/s, U[k] *= s, U[k + 1] *= s, U[k + 2] *= s
    P0[k] = X[k]; P0[k + 1] = X[k + 1]; P0[k + 2] = X[k + 2]; X[k] += U[k]*H; X[k + 1] += U[k + 1]*H; X[k + 2] += U[k + 2]*H
  }
  for (let b of bodies){
    if (b.still) continue
    b.vy -= G0*H; let k = 1 - H*.12, a = 1 - H*.5; b.vx *= k; b.vy *= k; b.vz *= k; b.wx *= a; b.wy *= a; b.wz *= a
    b.pp.copy(b.p); b.qp.copy(b.q); b.p.x += b.vx*H; b.p.y += b.vy*H; b.p.z += b.vz*H
    let q = b.q, x = q.x, y = q.y, z = q.z, w = q.w, h = .5*H; q.x += h*(b.wx*w + b.wy*z - b.wz*y); q.y += h*(b.wy*w + b.wz*x - b.wx*z); q.z += h*(b.wz*w + b.wx*y - b.wy*x); q.w -= h*(b.wx*x + b.wy*y + b.wz*z); q.normalize()
  }
  for (let c of clips) FX[c*3] = FX[c*3 + 1] = FX[c*3 + 2] = 0
  // the hand: a spring between the cursor and the wire, so a jerk pulls harder than a steady draw
  if (drag){ let e = H*22; drag.hx += (drag.x - drag.hx)*e; drag.hy += (drag.y - drag.hy)*e; drag.hz += (drag.z - drag.hz)*e; let k = drag.i*3, dx = drag.hx - X[k], dy = drag.hy - X[k + 1], dz = drag.hz - X[k + 2], d = Math.hypot(dx, dy, dz), w = IM[drag.i], l = Math.min(d/(w + 1/(HAND*H*H)), 70*H*H); drag.F += (l/H/H - drag.F)*.1; if (w && d > 1e-6) l *= w/d, X[k] += dx*l, X[k + 1] += dy*l, X[k + 2] += dz*l; else if (d > 1e-6) FX[k] += dx/d*l/H/H, FX[k + 1] += dy/d*l/H/H, FX[k + 2] += dz/d*l/H/H }
  let hh = H*H, worst = null
  for (let q = 0, m = segs.length; q < m; q++){
    let s = segs[order > 0 ? q : m - 1 - q]; if (s.cut) continue
    let a = s.a*3, b = s.b*3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz), c = d - s.L
    if (c <= 0){ s.T *= .9; continue }
    let wa = IM[s.a], wb = IM[s.b], l = c/(wa + wb + s.L/(STIFF*hh)), f = l/hh; dx /= d; dy /= d; dz /= d
    X[a] += wa*l*dx; X[a + 1] += wa*l*dy; X[a + 2] += wa*l*dz; X[b] -= wb*l*dx; X[b + 1] -= wb*l*dy; X[b + 2] -= wb*l*dz
    s.T += (f - s.T)*.08
    if (CL[s.a]) FX[a] += dx*f, FX[a + 1] += dy*f, FX[a + 2] += dz*f
    if (CL[s.b]) FX[b] -= dx*f, FX[b + 1] -= dy*f, FX[b + 2] -= dz*f
    if (s.T > BREAK && (!worst || s.T > worst.T)) worst = s
  }
  if (worst){ worst.cut = true; sfx.snap(); if (pull) pull.snapped = true; let i = worst.a; if (drag) release('snap') }
  for (let t of ties){
    if (t.cut) continue
    rot.copy(t.at).applyQuaternion(t.b.q); let k = t.j*3, dx = X[k] - t.b.p.x - rot.x, dy = X[k + 1] - t.b.p.y - rot.y, dz = X[k + 2] - t.b.p.z - rot.z, d = Math.hypot(dx, dy, dz)
    if (d <= t.L){ t.T *= .9; continue }
    dx /= d; dy /= d; dz /= d; let l = moveBody(t.b, rot.x, rot.y, rot.z, dx, dy, dz, d - t.L, IM[t.j] + t.L/(STIFF*hh)), w = IM[t.j]*l; X[k] -= dx*w; X[k + 1] -= dy*w; X[k + 2] -= dz*w
    let f = l/hh; t.T += (f - t.T)*.08; if (CL[t.j]) FX[k] -= dx*f, FX[k + 1] -= dy*f, FX[k + 2] -= dz*f
    if (t.b.still && t.T > t.b.hold){ wakeBody(t.b, 0); if (t.b.name != 'ornament') sfx.thud(.12, 260) }
    if (t.T > t.F) t.cut = true
  }
  // clips: easy to peel away from the wall, hard to drag along the run
  popWait.t -= H
  for (let c of clips){
    if (!CL[c]) continue
    let k = c*3, along = FX[k]*SH[k] + FX[k + 1]*SH[k + 1] + FX[k + 2]*SH[k + 2], all = FX[k]*FX[k] + FX[k + 1]*FX[k + 1] + FX[k + 2]*FX[k + 2], peel = Math.max(0, all - along*along), e = (peel + along*along/9)/(CL[c]*CL[c])
    TX[c] += (Math.sqrt(e) - TX[c])*.12
    if (TX[c] > 1 && popWait.t <= 0){ pop(c); popWait.t = .009; for (let s of segs) if (s.a == c || s.b == c) s.T *= .8 }
  }
  // contacts
  for (let i = 0; i < n; i++) if (IM[i]){
    let k = i*3; if (!touch(X[k], X[k + 1], X[k + 2], .06)) continue
    let c = Math.min(hit.d, .05), nx = hit.x, ny = hit.y, nz = hit.z, mu = hit.kind == 1 ? .4 : .6; X[k] += nx*c; X[k + 1] += ny*c; X[k + 2] += nz*c
    let dx = X[k] - P0[k], dy = X[k + 1] - P0[k + 1], dz = X[k + 2] - P0[k + 2], q = dx*nx + dy*ny + dz*nz; dx -= q*nx; dy -= q*ny; dz -= q*nz; let d = Math.hypot(dx, dy, dz), f = d > 1e-9 ? Math.min(1, mu*c/d + .02) : 0
    X[k] -= dx*f; X[k + 1] -= dy*f; X[k + 2] -= dz*f
  }
  for (let i = 0; i < n; i++) if (IM[i]){ let k = i*3; U[k] = (X[k] - P0[k])/H; U[k + 1] = (X[k + 1] - P0[k + 1])/H; U[k + 2] = (X[k + 2] - P0[k + 2])/H }
  for (let b of bodies){
    if (b.still) continue
    let deep = 0, mx = 0, my = 0, mz = 0, kind = 0, inV = b.vx*0
    for (let a of b.pts){
      rot.set(a[0], a[1], a[2]).applyQuaternion(b.q); let x = b.p.x + rot.x, y = b.p.y + rot.y, z = b.p.z + rot.z
      if (!touch(x, y, z, .02)) continue
      let nx = hit.x, ny = hit.y, nz = hit.z, c = Math.min(hit.d, .035), k = hit.kind, mu = k == 1 ? .2 : .7
      let l = moveBody(b, rot.x, rot.y, rot.z, nx, ny, nz, c, 0); if (c > deep) deep = c, mx = nx, my = ny, mz = nz, kind = k
      // friction against where this point was
      let r0 = tmpA.set(a[0], a[1], a[2]).applyQuaternion(b.qp); rot.set(a[0], a[1], a[2]).applyQuaternion(b.q); let dx = b.p.x + rot.x - b.pp.x - r0.x, dy = b.p.y + rot.y - b.pp.y - r0.y, dz = b.p.z + rot.z - b.pp.z - r0.z, q = dx*nx + dy*ny + dz*nz; dx -= q*nx; dy -= q*ny; dz -= q*nz
      let d = Math.hypot(dx, dy, dz); if (d > 1e-9) moveBody(b, rot.x, rot.y, rot.z, -dx/d, -dy/d, -dz/d, Math.min(d, mu*c), 0)
    }
    let ox = b.vx, oy = b.vy, oz = b.vz
    b.vx = (b.p.x - b.pp.x)/H; b.vy = (b.p.y - b.pp.y)/H; b.vz = (b.p.z - b.pp.z)/H
    let q = b.q, o = b.qp, s = 2/H, wx = q.x*o.w - q.w*o.x - q.y*o.z + q.z*o.y, wy = q.y*o.w - q.w*o.y - q.z*o.x + q.x*o.z, wz = q.z*o.w - q.w*o.z - q.x*o.y + q.y*o.x, ww = q.w*o.w + q.x*o.x + q.y*o.y + q.z*o.z; if (ww < 0) s = -s
    b.wx = wx*s; b.wy = wy*s; b.wz = wz*s; let w = Math.hypot(b.wx, b.wy, b.wz); if (w > 24) w = 24/w, b.wx *= w, b.wy *= w, b.wz *= w
    if (deep){
      let vn = ox*mx + oy*my + oz*mz, now = b.vx*mx + b.vy*my + b.vz*mz, want = vn < -5 ? -vn*.22 : 0; if (now > want) want -= now, b.vx += mx*want, b.vy += my*want, b.vz += mz*want
      if (vn < -7 && time - (b.said || -1) > .12){ b.said = time; land(b, -vn, kind) }
    }
    let sp = Math.hypot(b.vx, b.vy, b.vz) + w*b.r*.4; if (deep) b.wx *= .985, b.wy *= .985, b.wz *= .985, b.vx *= .998, b.vz *= .998
    else if (b.hung) b.wx *= .996, b.wy *= .996, b.wz *= .996
    b.calm = sp < (b.hung ? 1.6 : .9) && (deep || b.hung) ? b.calm + H : 0
    if (b.calm > .35){ b.still = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0 }
  }
}
const tmpA = V(0, 0, 0)
function land(b, v, kind){
  sfx.thud(Math.min(.5, .05 + v*.012*Math.min(2, b.lb/4)), b.name == 'figure' ? 130 : b.name == 'box' ? 170 : b.name == 'deer' ? 320 : 240, b.name == 'deer' || b.name == 'ornament')
  if (kind == 1) shed(b.p.x, b.p.y - b.r, b.r + .4, 6)
}
// things bump things, and knock clips out as they go by
function bumps(){
  let mv = bodies.filter(b => !b.still)
  for (let a of mv){
    let sp = Math.hypot(a.vx, a.vy, a.vz)
    for (let b of bodies){
      if (a == b) continue
      let r = a.r + b.r, dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z; if (Math.abs(dx) > r || Math.abs(dy) > r || Math.abs(dz) > r) continue
      let d = Math.hypot(dx, dy, dz); if (d >= r || d < 1e-6) continue
      dx /= d; dy /= d; dz /= d; let vn = (a.vx - b.vx)*dx + (a.vy - b.vy)*dy + (a.vz - b.vz)*dz
      if (vn <= 0) continue
      let push = vn/(a.im + b.im)                      // momentum handed over, in pound-seconds
      if (b.still){ if (push < b.hold*.055 + .05){ a.vx -= dx*vn*.6; a.vy -= dy*vn*.6; a.vz -= dz*vn*.6; continue } let first = !b.down; wakeBody(b, 1); if (first && !b.hung) sfx.thud(.25, 180) }
      let j = push*1.2; a.vx -= dx*j*a.im; a.vy -= dy*j*a.im; a.vz -= dz*j*a.im; b.vx += dx*j*b.im; b.vy += dy*j*b.im; b.vz += dz*j*b.im
      let t = j*.35; b.wx += dz*t*b.im/b.r*.5; b.wz -= dx*t*b.im/b.r*.5; a.wx -= dz*t*a.im/a.r*.3; a.wz += dx*t*a.im/a.r*.3
      let c = Math.min(.03, (r - d)*.3); a.p.x -= dx*c; a.p.y -= dy*c; a.p.z -= dz*c
    }
    if (sp > 9 && a.lb > 1) for (let c of clips) if (CL[c]){ let k = c*3, r = a.r + .15; if (Math.abs(X[k] - a.p.x) < r && Math.abs(X[k + 1] - a.p.y) < r && Math.abs(X[k + 2] - a.p.z) < r + .4 && a.lb/32*sp > CL[c]*.42) pop(c) }
  }
}

// ==== picture ====
const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), le = new THREE.Euler(), one = V(1, 1, 1)
function draw(){
  let L = wP.array, nw = 0, run = 0, idx = 0, glow = []
  for (let s of segs){
    if (s.cut) continue
    let a = s.a*3, b = s.b*3; for (let k = 0; k < 3; k++) L[nw*6 + k] = X[a + k], L[nw*6 + 3 + k] = X[b + k]; nw++
    let T = TYPES[ST[s.b] & 15], cols = PCOL[ST[s.b] >> 4]; run += s.L
    while (run > T.gap){ run -= T.gap; let u = clamp(1 - run/s.L, 0, 1); glow.push([X[a] + (X[b] - X[a])*u, X[a + 1] + (X[b + 1] - X[a + 1])*u - .06, X[a + 2] + (X[b + 2] - X[a + 2])*u + .03, cols[idx++ % cols.length], T.s]) }
  }
  for (let t of ties) if (!t.cut){ rot.copy(t.at).applyQuaternion(t.b.q).add(t.b.p); let k = t.j*3; L.set([X[k], X[k + 1], X[k + 2], rot.x, rot.y, rot.z], nw++*6) }
  for (let b of bodies){ b.mesh.matrix.compose(b.p, b.q, one); b.mesh.matrixWorldNeedsUpdate = true; for (let d of b.sh.bulbs) rot.copy(d.p).applyMatrix4(b.mesh.matrix), glow.push([rot.x, rot.y, rot.z, d.c, d.s < 1 ? d.s : .012]) }
  let nc = 0
  for (let c of clips) if (CL[c] && nc < 900) clipM.setMatrixAt(nc++, lm.makeTranslation(X[c*3], X[c*3 + 1] + .04, X[c*3 + 2] - .02))
  for (let d of lost) if (nc < 900) clipM.setMatrixAt(nc++, lm.compose(d.p, lq.setFromAxisAngle(rot.set(.6, .5, .62), d.a), one))
  leaves.forEach((d, i) => leafM.setMatrixAt(i, d.go == 2 ? lm.makeRotationFromEuler(le.set(-1.5 + .3*Math.sin(d.s), 0, d.s*5)).setPosition(d.x, d.y + .02, d.z) : lm.makeRotationFromEuler(le.set(d.a, d.s, d.a*.7)).setPosition(d.x, d.y, d.z)))
  clipM.count = nc; clipM.instanceMatrix.needsUpdate = true; leafM.count = leaves.length; leafM.instanceMatrix.needsUpdate = true; wireG.setDrawRange(0, nw*2); wP.needsUpdate = true; look.bulbs(glow)
}

let W = 1, HH = 1, dpr = Math.min(2, devicePixelRatio || 1)
const over = $('#over'), ctx = over.getContext('2d'), ray = new THREE.Raycaster()
function resize(){
  W = innerWidth; HH = innerHeight; over.width = W*dpr; over.height = HH*dpr
}
const h0 = i => ({x: houses[i].x, top: houses[i].top, f: houses[i].f, w: houses[i].x1 - houses[i].x0}); let camGoal = h0(START), at0 = {...camGoal}
function place(dt){
  // stand in the road at eye height; just wide enough for the peak, the yard above the panel, and both corners
  let k = 1 - Math.exp(-dt*3); for (let j in at0) at0[j] += (camGoal[j] - at0[j])*k
  let ey = look.height(at0.x, EYE_Z) + 5.6; if (!isFinite(ey)) ey = 5.6
  let up = Math.atan((at0.top + 1 - ey)/(EYE_Z - at0.f + 8)), dn = -Math.atan(ey/(EYE_Z - at0.f - 13)), T = W < HH ? .72 : .95, B = -1 + 2*108/HH, F = 20*RAD, p = 0, wide = Math.max((at0.w/2 + 3)/(EYE_Z - at0.f), (at0.w/2 + 1.2)/(EYE_Z - at0.f - 11))
  for (; F < 88*RAD; F += .25*RAD){ let t = Math.tan(F/2); p = up - Math.atan(T*t); if (Math.tan(dn - p)/t >= B && t*W/HH >= wide) break }
  let t = Math.tan(F/2), slack = (Math.tan(dn - p)/t - B)*.35; p += Math.atan(slack*t)
  cam.fov = F/RAD; cam.aspect = W/HH; cam.position.set(at0.x, ey, EYE_Z); cam.rotation.set(p, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
const RAD = Math.PI/180
const toScreen = (x, y, z) => { rot.set(x, y, z).project(cam); return [(rot.x + 1)*W/2, (1 - rot.y)*HH/2] }

// ==== hands ====
let mouse = [-99, -99], hover = -1
function pick(x, y, R){ let b = -1, bd = R*R; for (let i = 0; i < n; i++){ let [a, c] = toScreen(X[i*3], X[i*3 + 1], X[i*3 + 2]), d = (a - x)**2 + (c - y)**2; if (d < bd) bd = d, b = i } return b }
function aim(x, y){
  mouse = [x, y]; if (!drag) return
  // the further you draw it, the further it comes out from the house toward you
  let px = Math.hypot(x - drag.sx, y - drag.sy)*(cam.position.z - drag.z0)/(HH*.5*cam.projectionMatrix.elements[5]), z = drag.z0 + Math.min(13, px*.55)
  rot.set(x/W*2 - 1, 1 - y/HH*2, .5).unproject(cam).sub(cam.position); let t = (z - cam.position.z)/rot.z
  drag.x = cam.position.x + rot.x*t; drag.y = cam.position.y + rot.y*t; drag.z = z; if (px > .7 && !drag.t) drag.t = .001
}
canvas.addEventListener('pointerdown', e => {
  sfx.start(); if (!ready || drag || pulls < 1) return
  let i = pick(e.clientX, e.clientY, e.pointerType == 'mouse' ? 26 : 38); if (i < 0) return
  try { canvas.setPointerCapture(e.pointerId) } catch (e){}
  drag = {i, id: e.pointerId, sx: e.clientX, sy: e.clientY, z0: X[i*3 + 2], F: 0, t: 0, x: X[i*3], y: X[i*3 + 1], z: X[i*3 + 2], hx: X[i*3], hy: X[i*3 + 1], hz: X[i*3 + 2]}
  pull = {v: 0, clips: 0, things: 0}; chainN = 0; simOn = true; quiet = 0; hint(''); aim(e.clientX, e.clientY); hud()
})
canvas.addEventListener('pointermove', e => { if (!drag) hover = ready && pulls ? pick(e.clientX, e.clientY, 26) : -1; if (!drag || drag.id == e.pointerId) aim(e.clientX, e.clientY) })
for (let k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { if (drag?.id == e.pointerId) release() })
const GRIP = 2.6
function release(why){
  if (!drag) return; drag = null; hover = -1
  if (pull.clips || pull.things || pull.snapped){ pulls--; hint(why == 'snap' ? 'The wire broke' : '') } else hint('Pull harder, away from the wall')
  hud()
}
function finish(){ if (pulls < 1 && !finish.done){ finish.done = true; hint(round == seq.length - 1 ? 'That was the last house' : ''); hud() } }

// ==== panel ====
const slot = (name) => { let d = document.createElement('div'); d.className = 's'; d.innerHTML = `<b>${name}</b><span></span>`; d.set = v => { let s = d.lastChild; v = String(v); if (s.textContent != v) s.textContent = v }; return d }
const F = {pulls: slot('pulls'), clips: slot('clips'), things: slot('things'), chain: slot('chain'), pull: slot('this pull'), house: slot('house'), total: slot('total')}
const button = (t, f) => { let b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { sfx.start(); f(); b.blur() }; return b }
const again = button('again', () => { finish.done = false; dress(house) }), next = button('next', () => { finish.done = false; total += score; score = 0; round = (round + 1) % seq.length; if (!round) total = 0; ready = false; dress(seq[round]) }), snd = button('sound', () => { sfx.off = !sfx.off; snd.style.color = sfx.off ? '#666' : '' })
{ let a = document.createElement('div'), b = document.createElement('div'); a.className = b.className = 'r'; a.append(F.pulls, F.clips, F.things, F.chain, snd); b.append(F.pull, F.house, F.total, again, next); $('#hud').append(a, b) }
function hud(){
  F.pulls.set(pulls + ' left'); F.clips.set(pull ? pull.clips : 0); F.things.set(pull ? pull.things : 0); F.chain.set(chainN); F.pull.set((pull ? pull.v : 0).toLocaleString()); F.house.set(score.toLocaleString()); F.total.set((total + score).toLocaleString()); next.disabled = !finish.done
}
function hint(t){ let h = $('#hint'); if (t) h.textContent = t; h.classList.toggle('on', !!t) }

// ==== sound: short knocks and clicks made on the spot ====
const sfx = {
  off: false, last: {},
  start(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (this.a){ if (this.a.state != 'running') this.a.resume(); return } let a = this.a = new A(), b = this.b = a.createBuffer(1, a.sampleRate*.4, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1; this.out = a.createDynamicsCompressor(); this.out.connect(a.destination) },
  hitn(vol, freq, q, len, type = 'bandpass'){ let a = this.a; if (!a || this.off) return; let t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random()*.2, len + .02) },
  tone(vol, f0, f1, len){ let a = this.a; if (!a || this.off) return; let t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + .02) },
  gate(k, s){ let t = performance.now(); if (t - (this.last[k] || 0) < s) return false; return this.last[k] = t },
  pop(k){ if (!this.gate('pop', 14)) return; this.hitn(1.1, 1900 + Math.random()*900 + Math.min(k, 40)*22, 3.5, .035); this.tone(.16, 420 + Math.random()*120, 190, .03) },
  snap(){ this.hitn(1.6, 3200, .8, .05, 'highpass'); this.hitn(1.4, 900, 1, .12); this.tone(.4, 700, 90, .1) },
  thud(v, f, rattle){ if (!this.gate('thud' + f, 40)) return; this.tone(v*1.3, f, f*.45, .11); this.hitn(v, f*3, 1, .06); if (rattle) for (let k of [0, 1]) this.hitn(v*.5, 3800 + k*1700, 14, .1) },
  whump(v){ if (!this.gate('w', 45)) return; this.hitn(Math.min(.8, v*4), 210, .7, .16, 'lowpass'); this.tone(v*2, 85, 45, .13) }
}

// ==== frame ====
let last = performance.now(), ms = 0, msMax = 0, acc = 0, wasSim = false
function step(dt){
  let t0 = performance.now(); acc = Math.min(acc + dt, .05)
  while (acc >= 1/60){
    acc -= 1/60
    if (drag?.t){ drag.t += 1/60; if (drag.t > GRIP) release() }
    for (let i = 0; i < SUB; i++){ substep(); if (i % 3 == 2) bumps() }
    for (let d of lost) if (!d.rest){ d.v.y -= G0/60; d.p.addScaledVector(d.v, 1/60); d.a += d.w/60; if (touch(d.p.x, d.p.y, d.p.z, .03)){ d.p.y += hit.y*hit.d; d.p.z += hit.z*hit.d; if (hit.kind == 3) d.rest = true; else d.v.multiplyScalar(.4), d.v.z += 1.5 } }
    stepLeaves(1/60)
    let live = bodies.some(b => !b.still) || leaves.some(d => d.go == 1), fast = 0; for (let i = 0; i < n; i++) if (IM[i] && Math.hypot(U[i*3], U[i*3 + 1], U[i*3 + 2]) > 1.2) fast++
    quiet = drag || live || fast > 6 ? Math.max(0, quiet - .004) : quiet + 1/60; settledAt = drag ? 0 : settledAt + 1/60
    if (!drag && (quiet > .5 || settledAt > 4.5)){ if (quiet > .5 || settledAt > 12) simOn = false; finish() }
  }
  let m = performance.now() - t0; ms += (m - ms)*.05; msMax = Math.max(msMax, m)
}
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last)/1000); last = now
  place(dt); if (ready && simOn){ step(dt); draw(); hud() }
  look.frame(cam, simOn || !!drag)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, HH)
  let at = drag ? drag.i : hover
  if (ready && at >= 0 && at < n){
    let [x, y] = toScreen(X[at*3], X[at*3 + 1], X[at*3 + 2]), T = 0; if (drag) for (let s of segs) if (!s.cut && s.T > T) T = s.T; let u = Math.min(1, T/BREAK)
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke()
    if (drag){ // how close the wire is to breaking, and how long your grip lasts
      ctx.fillStyle = '#000'; ctx.fillRect(x + 18, y - 16, 62, 14); ctx.fillStyle = u > .75 ? '#ff4a35' : '#fff'; ctx.fillRect(x + 20, y - 14, 58*u, 6); ctx.fillStyle = '#888'; ctx.fillRect(x + 20, y - 6, 58*(1 - drag.t/GRIP), 2)
    }
  }
}
addEventListener('resize', resize); resize(); hud(); hint('Loading'); requestAnimationFrame(frame); dress(START)
window.__yank = {look, cam, draw, toScreen, step, dress, reset(){ finish.done = false }, get ready(){ return ready }, get S(){ return {n, segs, ties, bodies, clips, CL, X, U, pull, pulls, score, total, simOn, drag, chainN, house, ms, msMax, time} }}
