// The street: real houses, plants and ground from street/ (made by prep/build.py), plus the hooks lights clip to
// and the slots decorations hang on. Units are feet; z points from the houses to the road, whose kerb is at 35.
import * as THREE from './three.module.min.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)

export function rng(seed){
  let a = seed*7919 + 13 | 0
  return () => {
    a = a + 0x6D2B79F5 | 0
    let t = Math.imul(a ^ a >>> 15, 1 | a)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0)/4294967296
  }
}
const hash2 = (x, y) => { let s = Math.sin(x*127.1 + y*311.7)*43758.5453; return s - Math.floor(s) }
export function noise(x, y){
  let i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j
  f = f*f*(3 - 2*f); g = g*g*(3 - 2*g)
  return (hash2(i, j)*(1 - f) + hash2(i + 1, j)*f)*(1 - g) + (hash2(i, j + 1)*(1 - f) + hash2(i + 1, j + 1)*f)*g
}

export const K = {paint: 0, clap: 1, scallop: 2, brick: 3, snow: 4, bark: 5, stone: 6, pane: 7, roof: 8, needle: 9, glow: 10, ground: 11}

export class Geo {
  constructor(house = 0){ this.p = []; this.n = []; this.c = []; this.k = []; this.w = []; this.house = house; this.m = new THREE.Matrix4(); this.seed = 0 }
  vert(p, n, col, kind, w){
    let q = p.clone().applyMatrix4(this.m), r = n.clone().transformDirection(this.m)
    this.p.push(q.x, q.y, q.z); this.n.push(r.x, r.y, r.z); this.c.push(col.r, col.g, col.b)
    this.k.push(kind, this.seed, this.house); this.w.push(...(w || [0, 0, 0, 0]))
  }
  tri(a, b, c, col, kind, na, nb, nc){
    let n = na || b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    this.vert(a, n, col, kind); this.vert(b, nb || n, col, kind); this.vert(c, nc || n, col, kind)
  }
  quad(a, b, c, d, col, kind = 0){ this.tri(a, b, c, col, kind); this.tri(a, c, d, col, kind) }
  box(x0, y0, z0, x1, y1, z1, col, kind = 0){
    let p = (i, j, k) => V(i ? x1 : x0, j ? y1 : y0, k ? z1 : z0)
    this.quad(p(0,0,1), p(1,0,1), p(1,1,1), p(0,1,1), col, kind)
    this.quad(p(1,0,0), p(0,0,0), p(0,1,0), p(1,1,0), col, kind)
    this.quad(p(1,0,1), p(1,0,0), p(1,1,0), p(1,1,1), col, kind)
    this.quad(p(0,0,0), p(0,0,1), p(0,1,1), p(0,1,0), col, kind)
    this.quad(p(0,1,1), p(1,1,1), p(1,1,0), p(0,1,0), col, kind)
    this.quad(p(0,0,0), p(1,0,0), p(1,0,1), p(0,0,1), col, kind)
  }
  // grid of points with smooth normals
  grid(nu, nv, f, col, kind){
    let P = [], NN = []
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i/nu, j/nv, i, j))
    let at = (i, j) => P[Math.max(0, Math.min(nv, j))*(nu + 1) + Math.max(0, Math.min(nu, i))]
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++){
      let n = at(i + 1, j).clone().sub(at(i - 1, j)).cross(at(i, j + 1).clone().sub(at(i, j - 1)))
      NN.push(n.lengthSq() > 1e-12 ? n.normalize() : V(0, 1, 0))
    }
    let colAt = typeof col == 'function' ? col : () => col
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++){
      let q = [j*(nu + 1) + i, j*(nu + 1) + i + 1, (j + 1)*(nu + 1) + i + 1, (j + 1)*(nu + 1) + i]
      for (let t of [0, 1, 2, 0, 2, 3]) this.vert(P[q[t]], NN[q[t]], colAt(P[q[t]], NN[q[t]]), kind)
    }
  }
  ball(c, r, col, kind = 0, seg = 14, f = () => 1){
    this.grid(seg, Math.ceil(seg*.7), (u, v) => {
      let a = u*Math.PI*2, b = (v - .5)*Math.PI, d = V(Math.cos(b)*Math.sin(a), Math.sin(b), Math.cos(b)*Math.cos(a))
      let s = f(d)
      return V(c.x + d.x*r.x*s, c.y + d.y*r.y*s, c.z + d.z*r.z*s)
    }, col, kind)
  }
  tube(a, b, ra, rb, col, kind = 0, seg = 7){
    let t = b.clone().sub(a).normalize(), s = Math.abs(t.y) > .9 ? V(1, 0, 0) : V(0, 1, 0)
    let e = t.clone().cross(s).normalize(), g = e.clone().cross(t).normalize()
    let P = (o, r, i) => { let q = i/seg*Math.PI*2; let d = e.clone().multiplyScalar(Math.cos(q)).addScaledVector(g, Math.sin(q)); return [o.clone().addScaledVector(d, r), d] }
    for (let i = 0; i < seg; i++){
      let [a0, n0] = P(a, ra, i), [a1, n1] = P(a, ra, i + 1), [b0] = P(b, rb, i), [b1] = P(b, rb, i + 1)
      this.tri(a0, a1, b1, col, kind, n0, n1, n1); this.tri(a0, b1, b0, col, kind, n0, n1, n0)
    }
  }
  done(){
    let g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n)
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('color', f(this.c, 3))
    g.setAttribute('aK', f(this.k, 3)); g.setAttribute('aW', f(this.w, 4))
    return g
  }
}

export const C = h => new THREE.Color(h)
const SNOW = C('#eef2fa'), WHITE = C('#efece4'), ROOF = C('#4a4a55'), BARK = C('#4d413b'), GREEN = C('#24513a')

// ---- the street's registry
export const runs = [], slots = [], lights = [], hooks = [], houses = [], real = []
const runCount = {}, slotCount = {}

function addRun(g, name, pts, {tight = .1, front = () => true} = {}){
  let h = g.house, i = runCount[h] = (runCount[h] ?? -1) + 1
  let run = {h, i, name, hooks: []}
  pts.slice(0, 128).forEach((p, j) => {
    let hook = {id: h*8192 + i*128 + j, p: p.clone().applyMatrix4(g.m), run, j, tight, front: front(j)}
    run.hooks.push(hook); hooks.push(hook)
  })
  runs.push(run)
  return run
}
function addSlot(g, type, p, o = {}){
  let h = g.house, i = slotCount[h] = (slotCount[h] ?? -1) + 1
  let e = new THREE.Euler().setFromRotationMatrix(g.m, 'YXZ')
  slots.push({id: h*128 + i, h, type, p: p.clone().applyMatrix4(g.m), ry: e.y, ...o})
}
const addLight = (g, p, col, r, power) => lights.push({p: p.clone().applyMatrix4(g.m), col: C(col), r, power, h: g.house})

// points about `step` apart along a polyline, corners kept
function along(pts, step){
  let out = [pts[0]]
  for (let i = 1; i < pts.length; i++){
    let n = Math.max(1, Math.round(pts[i].distanceTo(pts[i - 1])/step))
    for (let k = 1; k <= n; k++) out.push(pts[i - 1].clone().lerp(pts[i], k/n))
  }
  return out
}

const d3range = n => Array.from({length: n}, (_, i) => i)

export function evergreen(g, x, z, h, r, o = {}){
  let R = rng(x*3 + z + h), tiers = Math.max(4, Math.round(h/1.7)), y0 = o.low ?? h*.06
  g.tube(V(x, 0, z), V(x, h*.3, z), h*.022, h*.02, BARK, K.bark)
  for (let t = 0; t < tiers; t++){
    let f = t/tiers, yb = y0 + (h - y0)*f, yt = Math.min(h, yb + (h - y0)/tiers*2.1), rb = r*(1 - f)*(.94 + .12*R()) + .12, ph = R()*9, seg = o.seg || 30
    g.grid(seg, 4, (u, v) => {
      let a = u*Math.PI*2, k = Math.pow(1 - v, 1.15), jag = 1 + (.16*Math.sin(a*7 + ph) + .1*Math.sin(a*13 + ph*2))*(1 - v)
      let rr = rb*k*jag, droop = (1 - v)*(1 - v)*rb*(.2 + .1*Math.sin(a*7 + ph))
      return V(x + Math.sin(a)*rr, yb + (yt - yb)*v - droop, z + Math.cos(a)*rr)
    }, GREEN, K.needle)
  }
  if (o.bare) return
  // lights go round and round, eight hooks a turn
  let turns = Math.max(3, Math.round(h/2.6)), n = Math.min(127, turns*8), pts = []
  for (let k = 0; k <= n; k++){
    let f = k/n, a = -Math.PI/2 + k/8*Math.PI*2, yy = y0 + (h - y0)*(.05 + .9*f), rr = r*(1 - (yy - y0)/(h - y0))*1.02 + .3
    pts.push(V(x + Math.sin(a)*rr, yy, z + Math.cos(a)*rr))
  }
  addRun(g, 'evergreen', pts, {tight: .07, front: k => k % 8 < 5})
  addSlot(g, 'top', V(x, h + .5, z), {s: Math.min(1.5, h/14)})
}

function bush(g, x, z, r, h = r*1.15){
  g.ball(V(x, h*.42, z), V(r, h*.62, r*.9), GREEN, K.needle, 22, d => 1 + .1*Math.sin(d.x*9 + x)*Math.cos(d.y*8 + d.z*6))
  bushRun(g, x, z, r, h)
}
function bushRun(g, x, z, r, h){
  // netted: rows of zigzag over the front
  let pts = [], rows = 4, cols = 5
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){
    let u = (j % 2 ? cols - 1 - i : i)/(cols - 1), a = (u - .5)*2.7, b = .02 + j*.36 + (i % 2)*.14
    pts.push(V(x + Math.sin(a)*Math.cos(b)*r*1.1, h*.42 + Math.sin(b)*h*.68, z + Math.cos(a)*Math.cos(b)*r))
  }
  addRun(g, 'bush', pts, {tight: .05})
}

function bareTree(g, x, z, h, seed, d, fork){
  let R = rng(seed), twig = (a, dir, len, r, depth, path) => {
    let b = a.clone().addScaledVector(dir, len)
    g.tube(a, b, r, r*(depth ? .7 : .85), BARK, K.bark, depth < 2 ? 9 : 5)
    if (path) path.push([a, b, r])
    if (depth >= 5 || r < .035) return
    let k = depth == 0 ? 3 : 2 + (R() > .6)
    for (let i = 0; i < k; i++){
      let q = R()*6.28, sp = depth == 0 ? .5 : .45 + R()*.35
      let d = dir.clone().add(V(Math.cos(q + i*6.28/k)*sp, .12 + R()*.2, Math.sin(q + i*6.28/k)*sp*.8)).normalize()
      twig(b, d, depth == 0 ? (h - fork)*.3 : len*(.68 + R()*.16), r*.62, depth + 1, i == 0 ? path : null)
    }
  }
  let path = []
  twig(V(x, -.3, z), V(R()*.1 - .05, 1, 0).normalize(), fork, Math.max(.1, d*.25), 0, path)
  let pts = [], k = 0
  path.slice(0, 3).forEach(([a, b, r]) => {
    let n = Math.max(6, Math.round(a.distanceTo(b)/.55))
    for (let i = 0; i < n; i++, k++){
      let p = a.clone().lerp(b, i/n), q = k*Math.PI/2
      if (p.y > .8) pts.push(p.add(V(Math.sin(q)*(r + .12), 0, Math.cos(q)*(r + .12))))
    }
  })
  addRun(g, 'tree', pts, {tight: .01, front: i => pts[i].z > z - .15})
}

function lampPost(g, x, z){
  let ink = C('#23272e')
  g.tube(V(x, 0, z), V(x, 1.4, z), .5, .34, ink, 0, 10); g.tube(V(x, 1.4, z), V(x, 10.2, z), .2, .15, ink, 0, 8)
  g.tube(V(x, 10.2, z), V(x, 10.5, z), .5, .6, ink, 0, 10)
  g.ball(V(x, 11.4, z), V(.78, 1, .78), C('#ffd9a0'), K.glow, 14)
  g.ball(V(x, 12.4, z), V(.62, .34, .62), SNOW, K.snow, 12)
  addRun(g, 'lamp post', d3range(29).map(k => V(x + [-.3, 0, .3, 0][k % 4], 1.4 + k*.31, z + [0, .32, 0, -.32][k % 4])), {tight: .01, front: k => k % 4 != 3})
  addSlot(g, 'post', V(x, 9, z + .3), {always: 1})
  lights.push({p: V(x, 11, z + .5).applyMatrix4(g.m), col: C('#ffbd73'), r: 9, power: .85, h: -1}, {p: V(x, 3, z).applyMatrix4(g.m), col: C('#ffbd73'), r: 15, power: .62, h: -1})
}


function twigs(g, x, z, h, r){
  let R = rng(x*7 + z)
  for (let i = 0; i < 16; i++){
    let a = R()*6.28, b = V(x + Math.sin(a)*r*.25, 0, z + Math.cos(a)*r*.25), c = V(x + Math.sin(a)*r*(.4 + R()*.5), h*(.6 + R()*.4), z + Math.cos(a)*r*(.4 + R()*.5)), m = b.clone().lerp(c, .55)
    g.tube(b, m, .06, .045, BARK, K.bark, 4); g.tube(m, c, .045, .02, BARK, K.bark, 4)
    g.tube(m, V(c.x + R() - .5, c.y*(.8 + R()*.2), c.z + R() - .5), .035, .015, BARK, K.bark, 4)
  }
  bushRun(g, x, z, r, h)
}

// ---- ground: surveyed heights, with a mask of what is road (red) and what is walk (green)
let G, mask, side
const step = (a, b, v) => { let t = Math.min(1, Math.max(0, (v - a)/(b - a))); return t*t*(3 - 2*t) }
const bare = (x, z, c) => { let i = Math.floor(x + 640), j = Math.floor(z + 60); return i < 0 || i > 1279 || j < 0 ? 0 : mask[(Math.min(j, 159)*1280 + i)*4 + c]/255 }
const soft = (x, z, c) => (bare(x - .5, z - .5, c) + bare(x + .5, z - .5, c) + bare(x - .5, z + .5, c) + bare(x + .5, z + .5, c))/4
export function landY(x, z){
  let u = Math.min(319.99, Math.max(0, (x + 640)/4)), v = Math.min(38.99, Math.max(0, (Math.min(z, 32) + 120)/4)), i = Math.floor(u), j = Math.floor(v), a = G.h, k = j*321 + i; u -= i; v -= j
  return (a[k]*(1 - u) + a[k + 1]*u)*(1 - v) + (a[k + 321]*(1 - u) + a[k + 322]*u)*v
}
export function groundY(x, z){
  let rd = z > 64 ? 0 : soft(x, z, 0), wk = z > 72 ? 0 : soft(x, z, 1), open = (1 - rd)*(1 - wk)
  let snow = (.42 + .3*noise(x*.11, z*.11) + .12*noise(x*.5, z*.5))*open - rd*.5
  let bank = Math.max(0, 1 - Math.abs((z - 33.4)/1.8)) + Math.max(0, 1 - Math.abs((z - 65.6)/1.8))
  return landY(x, z) + snow + bank*(.5 + .6*noise(x*.35, 3))*open
}

async function gz(url){
  let r = await fetch(url); if (!r.ok) throw Error(url + ' ' + r.status)
  let b = new Uint8Array(await r.arrayBuffer())
  return b[0] == 31 && b[1] == 139 ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b.buffer
}
const LIN = Float32Array.from({length: 256}, (_, i) => { i /= 255; return i < .04045 ? i/12.92 : Math.pow((i + .055)/1.055, 2.4) })

export async function loadStreet(s){
  side = s
  let img = new Image(); img.src = `street/${s}-ground.png?5`
  let [d] = await Promise.all([fetch(`street/${s}.json?5`).then(r => r.json()), img.decode()])
  let c = document.createElement('canvas'); c.width = 1280; c.height = 160; let q = c.getContext('2d', {willReadFrequently: true}); q.drawImage(img, 0, 0); mask = q.getImageData(0, 0, 1280, 160).data
  G = d
  d.houses.forEach((h, i) => {
    houses.push(h); real.push(h.real); let g = new Geo(i)
    for (let [name, pts, tight] of h.runs) addRun(g, name, pts.map(p => V(...p)), {tight, front: name == 'post' ? k => k % 4 != 3 : undefined})
    for (let [type, x, y, z, ry, wh] of h.slots){
      let p = V(x, y, z); addSlot(g, type, p, {ry, ...(wh ? {w: wh[0], hgt: wh[1]} : {})}); if (type != 'win' && type != 'door') continue
      if (type == 'door'){ addLight(g, V(x, y + 2.6, z + 2), '#ffb259', 7, 1); addLight(g, V(x, 3, z + 10), '#ffb259', 8, .35); continue }
      let a = Math.min(2.2, wh[0]*wh[1]/14); addLight(g, V(x, y + wh[1]*.5, z + 1), '#ffb765', 4, .1*a); if (y < 11) addLight(g, V(x, 3, Math.max(z, h.f - 6) + 9), '#ffb765', 7, .07*a)
    }
  })
  d.houses.forEach((h, i) => { if (!h.slots.some(s => s[0] == 'door')){ let g = new Geo(i); addLight(g, V(h.x, 10, h.f - 8), '#ffb259', 8, .8); addLight(g, V(h.x, 3, h.f + 2), '#ffb259', 8, .3) } })
  return {mask: c}
}
const nearest = x => houses.reduce((b, h, i) => Math.abs(h.x - x) < Math.abs(houses[b].x - x) ? i : b, 0)

export function plantStreet(){
  let by = houses.map((_, i) => new Geo(i))
  G.plants.forEach(([k, x, z, h, r, d, fork], i) => {
    let g = by[nearest(x)], n = runs.length; if ((runCount[g.house] ?? 0) > 60) return
    g.m.makeTranslation(0, landY(x, z) + .1, 0)
    if (k == 'fir') evergreen(g, x, z, h, Math.max(1, Math.min(r, h*.32)), {seg: 26})
    else if (k == 'green') bush(g, x, z, r, h)
    else if (k == 'twigs') twigs(g, x, z, h, Math.min(r, 3))
    else bareTree(g, x, z, h, i + 4, d, Math.min(fork, h*.45))
  })
  for (let [x, z] of G.lamps){ let g = by[nearest(x)]; g.m.makeTranslation(0, landY(x, z) + .1, 0); lampPost(g, x, z) }
  let out = by.filter(g => g.p.length).map(g => g.done())
  for (let a = -640; a < 640; a += 160){
    let s = new Geo(0); s.grid(70, 90, (u, v) => { let x = a + u*160, z = v < .12 ? 330 - v/.12*250 : 80 - Math.pow((v - .12)/.88, 1.25)*200; return V(x, groundY(x, z), z) }, SNOW, K.ground); out.push(s.done())
  }
  return out
}

// one house file: header, then positions, normals, colour + kind, size + open to the sky, panes, triangles
export async function loadHouse(i){
  let b = await gz(`street/${side}${i}.bin.gz?5`), L = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, L))), n = h.nv, o = 4 + L
  let p = new Int16Array(b, o, n*4), nn = new Int8Array(b, o += n*8, n*4), c = new Uint8Array(b, o += n*4, n*4), s = new Uint8Array(b, o += n*4, n*4), w = new Float32Array(b, o += n*4, h.np*4), ix = new Uint32Array(b, o + h.np*16, h.ni)
  let P = new Float32Array(n*3), C3 = new Float32Array(n*3), A = new Float32Array(n*3), E = new Float32Array(n), WW = new Float32Array(n*4); WW.set(w)
  for (let k = 0; k < n; k++){
    P[k*3] = p[k*4]*.005 + h.x; P[k*3 + 1] = p[k*4 + 1]*.005; P[k*3 + 2] = p[k*4 + 2]*.005
    C3[k*3] = LIN[c[k*4]]; C3[k*3 + 1] = LIN[c[k*4 + 1]]; C3[k*3 + 2] = LIN[c[k*4 + 2]]
    let kd = c[k*4 + 3]; A[k*3] = kd; A[k*3 + 1] = s[k*4]/(kd == 7 ? 255 : 120); A[k*3 + 2] = i; E[k] = s[k*4 + 1]/255
  }
  let g = new THREE.BufferGeometry(), f = (a, m, z) => new THREE.BufferAttribute(a, m, z)
  g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(nn, 4, true)); g.setAttribute('color', f(C3, 3)); g.setAttribute('aK', f(A, 3)); g.setAttribute('aW', f(WW, 4)); g.setAttribute('aE', f(E, 1)); g.setIndex(f(ix, 1))
  return g
}
export async function loadFar(){
  let b = await gz(`street/${side}-far.bin.gz?5`), n = new DataView(b).getUint32(0, true), p = new Int16Array(b, 4, n*4), nn = new Int8Array(b, 4 + n*8, n*4), g = new THREE.BufferGeometry(), P = new Float32Array(n*3), C3 = new Float32Array(n*3), A = new Float32Array(n*3)
  for (let k = 0; k < n; k++){ for (let j = 0; j < 3; j++) P[k*3 + j] = p[k*4 + j]*.05; let up = nn[k*4 + 1] > 40; C3.set(up ? [.8, .85, .95] : [.12, .11, .13], k*3); A[k*3] = up ? K.snow : 0 }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C3, 3)); g.setAttribute('aK', new THREE.BufferAttribute(A, 3))
  return g
}
