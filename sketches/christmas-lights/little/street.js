// Builds the street: houses, plants and snow as merged geometry, plus the hooks lights clip to
// and the slots decorations hang on. Units are feet; z points from the houses to the street.
import * as THREE from '../three.module.min.js'

export const LOT = 46, N = 7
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
export const runs = [], slots = [], lights = [], chimneys = [], hooks = []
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

// ---- parts
// a = eave left, b = eave right, c = ridge right, d = ridge left, seen from outside
function roofPlane(g, a, b, c, d, {sides = [1, 1], trim = WHITE, deep = .5} = {}){
  g.quad(a, b, c, d, ROOF, K.roof)
  let dn = V(0, -deep, 0), low = p => p.clone().add(dn)
  g.quad(low(a), low(b), b, a, trim)
  if (sides[1]) g.quad(low(b), low(c), c, b, trim)
  if (sides[0]) g.quad(low(d), low(a), a, d, trim)
  let U = [0, .004, .015, .035, .07, .15, .25, .35, .45, .55, .65, .75, .85, .93, .965, .985, .996, 1]
  let W = [0, .008, .03, .07, .13, .25, .4, .55, .7, .85, 1]
  let len = a.distanceTo(b), dep = a.clone().lerp(b, .5).distanceTo(c.clone().lerp(d, .5))
  let round = x => { x = Math.min(1, x/.55); return Math.sqrt(1 - (1 - x)*(1 - x)) }
  g.grid(U.length - 1, W.length - 1, (_, __, i, j) => {
    let u = U[i], v = W[j]
    let p = a.clone().lerp(b, u).lerp(d.clone().lerp(c, u), v)
    let e = round(v*dep + .02)
    if (sides[0]) e *= round(u*len)
    if (sides[1]) e *= round((1 - u)*len)
    p.y += .05 + e*(.55 + .3*noise(p.x*.45 + 7, p.z*.45 + p.y*.3))
    return p
  }, SNOW, K.snow)
}

function snowBar(g, x0, x1, y, z0, z1, h = .22){
  g.grid(8, 5, (u, v) => {
    let a = Math.sin(Math.min(1, Math.min(u, 1 - u)*(x1 - x0)/.3)*Math.PI/2), q = v*Math.PI
    return V(x0 + u*(x1 - x0), y + Math.sin(q)*h*a*(.8 + .4*noise(u*(x1 - x0) + x0, z0)), z1 + (z0 - z1)*(.5 - Math.cos(q)*.5))
  }, SNOW, K.snow)
}

function windowAt(g, x, y, w, h, z, o = {}){
  let trim = o.trim || WHITE, t = .32
  g.seed = hash2(x + g.house*17.3, y*1.7)
  let pts = [V(x - w/2, y, z + .06), V(x + w/2, y, z + .06), V(x + w/2, y + h, z + .06), V(x - w/2, y + h, z + .06)]
  let uv = [[0, 0], [1, 0], [1, 1], [0, 1]], n = V(0, 0, 1)
  for (let i of [0, 1, 2, 0, 2, 3]) g.vert(pts[i], n, WHITE, K.pane, [...uv[i], w, h])
  g.box(x - w/2 - t, y - .1, z, x - w/2, y + h + t, z + .22, trim)
  g.box(x + w/2, y - .1, z, x + w/2 + t, y + h + t, z + .22, trim)
  g.box(x - w/2 - t - .1, y + h, z, x + w/2 + t + .1, y + h + t + .1, z + .28, trim)
  g.box(x - w/2 - t - .15, y - .3, z, x + w/2 + t + .15, y, z + .5, trim)
  g.box(x - w/2, y + h*.5 - .08, z, x + w/2, y + h*.5 + .08, z + .16, trim)
  let n2 = o.lites ?? (w > 4 ? 3 : 2)
  for (let i = 1; i < n2; i++){ let q = x - w/2 + w*i/n2; g.box(q - .05, y + (w > 4 ? 0 : h*.5), z, q + .05, y + h, z + .13, trim) }
  snowBar(g, x - w/2 - t - .1, x + w/2 + t + .1, y, z + .04, z + .5, .2)
  if (o.shutter) for (let s of [-1, 1]){
    let q = x + s*(w/2 + t + .65)
    g.box(q - .55, y - .1, z, q + .55, y + h + .2, z + .14, o.shutter, K.clap)
  }
  let e = .34, zz = z + .34
  addRun(g, 'window', along([V(x - w/2 - e, y - .1, zz), V(x - w/2 - e, y + h + e, zz), V(x + w/2 + e, y + h + e, zz), V(x + w/2 + e, y - .1, zz)], 1.8), {tight: .035})
  addSlot(g, 'win', V(x, y, z + .1), {w, hgt: h})
  addLight(g, V(x, y + h*.5, z + 1), '#ffb765', 4, .1*w*h/14)
  if (y < 9) addLight(g, V(x, 3, z + 11), '#ffb765', 7, .07*w*h/14)
}

function doorAt(g, x, y, z, col, trim = WHITE){
  let w = 3.2, h = 7
  g.box(x - w/2, y, z, x + w/2, y + h, z + .12, col)
  g.box(x - w/2 - .35, y, z, x - w/2, y + h, z + .25, trim)
  g.box(x + w/2, y, z, x + w/2 + .35, y + h, z + .25, trim)
  g.box(x - w/2 - .45, y + h, z, x + w/2 + .45, y + h + .45, z + .3, trim)
  g.seed = .5
  let pts = [V(x - .9, y + 5.1, z + .15), V(x + .9, y + 5.1, z + .15), V(x + .9, y + 6.4, z + .15), V(x - .9, y + 6.4, z + .15)], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
  for (let i of [0, 1, 2, 0, 2, 3]) g.vert(pts[i], V(0, 0, 1), WHITE, K.pane, [...uv[i], 1.8, 1.3])
  g.ball(V(x + 1.2, y + 3.3, z + .25), V(.12, .12, .12), C('#c9a24a'), 0, 8)
  addRun(g, 'door', along([V(x - w/2 - .3, y + .2, z + .4), V(x - w/2 - .3, y + h + .4, z + .4), V(x + w/2 + .3, y + h + .4, z + .4), V(x + w/2 + .3, y + .2, z + .4)], 1.7), {tight: .035})
  addSlot(g, 'door', V(x, y + 4.3, z + .3))
  // porch lantern
  let lx = x + w/2 + 1.1
  g.box(lx - .2, y + 5.4, z, lx + .2, y + 6.2, z + .5, C('#ffca7a'), K.glow)
  g.box(lx - .28, y + 6.2, z, lx + .28, y + 6.35, z + .58, C('#22242a'))
  addLight(g, V(lx, y + 5.8, z + 1.2), '#ffb259', 6, .95)
  addLight(g, V(lx, y + 3, z + 9), '#ffb259', 8, .4)
}

function gableRoof(g, axis, x0, x1, z0, z1, y, rise, trim, tag, o = {}){
  let ov = 1.2, cx = (x0 + x1)/2, cz = (z0 + z1)/2
  if (axis == 'z'){
    let s = rise/((x1 - x0)/2), ye = y - ov*s, yr = y + rise, f = z1 + ov, b = z0 - ov
    roofPlane(g, V(x0 - ov, ye, b), V(x0 - ov, ye, f), V(cx, yr, f), V(cx, yr, b), {trim, deep: .75})
    roofPlane(g, V(x1 + ov, ye, f), V(x1 + ov, ye, b), V(cx, yr, b), V(cx, yr, f), {trim, deep: .75})
    addRun(g, tag + ' gable', along([V(x0 - ov, ye - .3, f + .15), V(cx, yr - .3, f + .15), V(x1 + ov, ye - .3, f + .15)], o.step || 2.4), {tight: .12})
    if (!o.noStar) addSlot(g, 'peak', V(cx, yr - Math.min(3.6, rise*.42), z1 + .35), {big: 1})
  } else {
    let s = rise/((z1 - z0)/2), ye = y - ov*s, yr = y + rise, l = x0 - ov, r = x1 + ov
    roofPlane(g, V(l, ye, z1 + ov), V(r, ye, z1 + ov), V(r, yr, cz), V(l, yr, cz), {trim})
    roofPlane(g, V(r, ye, z0 - ov), V(l, ye, z0 - ov), V(l, yr, cz), V(r, yr, cz), {trim})
    addRun(g, tag + ' gutter', along([V(l, ye - .2, z1 + ov + .2), V(r, ye - .2, z1 + ov + .2)], 2.6), {tight: .12})
    if (!o.noRidge) addRun(g, tag + ' ridge', along([V(l, yr + .6, cz), V(r, yr + .6, cz)], 3), {tight: .06})
  }
}

function hipRoof(g, x0, x1, z0, z1, y, rise, trim, tag){
  let ov = 1.6, l = x0 - ov, r = x1 + ov, b = z0 - ov, f = z1 + ov, cz = (z0 + z1)/2, in_ = Math.min((f - b)/2, (r - l)/2)
  let A = V(l + in_, y + rise, cz), B = V(r - in_, y + rise, cz), o = {sides: [0, 0], trim, deep: .6}
  roofPlane(g, V(l, y, f), V(r, y, f), B, A, o); roofPlane(g, V(r, y, b), V(l, y, b), A, B, o)
  roofPlane(g, V(l, y, b), V(l, y, f), A, A, o); roofPlane(g, V(r, y, f), V(r, y, b), B, B, o)
  g.quad(V(l, y - .6, f), V(r, y - .6, f), V(r, y - .6, b), V(l, y - .6, b), trim)
  addRun(g, tag + ' gutter', along([V(l, y - .25, f + .2), V(r, y - .25, f + .2)], 2.6), {tight: .12})
  addRun(g, tag + ' hips', along([V(l, y + .4, f), V(A.x, A.y + .75, cz), V(B.x, B.y + .75, cz), V(r, y + .4, f)], 2.8), {tight: .05})
}

function porch(g, x0, x1, pd, y, sx, spec){
  let {trim, posts = 4, pier, floor = C('#6b6f78'), col} = spec, top = y + 8.3, base = pier ? 3 : 0
  g.box(x0, y - .5, 0, x1, y, pd, floor)
  g.box(x0 + .2, 0, pd - .5, x1 - .2, y - .5, pd - .2, C('#59544f'), K.clap)
  // steps
  let ns = Math.max(3, Math.round(y/.65))
  for (let i = 0; i < ns; i++){
    let ty = y - .1 - (i + 1)*y/(ns + 1), z = pd + i*.95
    g.box(sx - 2.4, 0, z, sx + 2.4, ty, z + .95, C('#7a7c82'))
    snowBar(g, sx - 2.35, sx - 1.3, ty, z, z + .95, .16); snowBar(g, sx + 1.3, sx + 2.35, ty, z, z + .95, .16)
  }
  // posts, beam
  let xs = d3range(posts).map(i => x0 + .6 + (x1 - x0 - 1.2)*i/(posts - 1))
  if (posts > 2) xs = xs.map(x => Math.abs(x - sx) < 2.6 ? sx + (x < sx ? -2.7 : 2.7) : x)
  xs.forEach((x, i) => {
    if (pier) g.box(x - .85, 0, pd - 1.7, x + .85, y + base, pd, pier, K.brick), g.box(x - 1, y + base, pd - 1.85, x + 1, y + base + .3, pd + .15, trim)
    g.box(x - .38, y + base, pd - 1.2, x + .38, top, pd - .45, trim)
    g.box(x - .55, top - .45, pd - 1.35, x + .55, top, pd - .3, trim)
    if (!pier) g.box(x - .52, y, pd - 1.32, x + .52, y + .6, pd - .33, trim)
    let y0 = y + base + .5, n = Math.max(3, Math.round((top - y0)/1.05))*2, zz = pd - .82
    addRun(g, 'post', d3range(n + 1).map(k => V(x + (k % 4 == 0 ? -.45 : k % 4 == 2 ? .45 : 0), y0 + (top - y0)*k/n, zz + (k % 4 == 1 ? .5 : k % 4 == 3 ? -.5 : 0))), {tight: .01, front: k => k % 4 != 3})
    addSlot(g, 'post', V(x, y + base + (top - y - base)*.68, pd - .3))
  })
  g.box(x0, top, pd - 1.4, x1, top + .8, pd - .2, trim)
  g.quad(V(x0, top + .1, 0), V(x1, top + .1, 0), V(x1, top + .1, pd), V(x0, top + .1, pd), C('#8fb0b8'))
  // rails
  let zr = pd - .85, all = [-1, 1].map(s => xs.filter(x => s < 0 ? x < sx - 1.5 : x > sx + 1.5))
  all.forEach(side => {
    if (side.length < 2 || pier && side.length < 2) return
    let a = side[0], b = side.at(-1)
    g.box(a, y + 2.75, zr - .15, b, y + 3, zr + .15, trim); g.box(a, y + .4, zr - .1, b, y + .6, zr + .1, trim)
    for (let x = a + .5; x < b - .2; x += .55) g.box(x - .08, y + .5, zr - .08, x + .08, y + 2.8, zr + .08, trim)
    for (let i = 1; i < side.length; i++) snowBar(g, side[i - 1] + .4, side[i] - .4, y + 3, zr - .15, zr + .15, .22)
    addRun(g, 'rail', along([V(a, y + 2.8, zr + .3), V(b, y + 2.8, zr + .3)], 2), {tight: .22})
  })
  // stair rails
  for (let s of [-1, 1]){
    let x = sx + s*2.5, z1 = pd + ns*.95
    g.tube(V(x, y + 3, pd - .8), V(x, 3, z1), .1, .1, trim, 0, 6)
    g.box(x - .2, 0, z1 - .2, x + .2, 3.3, z1 + .2, trim)
    g.ball(V(x, 3.45, z1), V(.32, .26, .32), SNOW, K.snow, 10)
  }
  // roof
  let ov = 1, ye = top + .8, yr = ye + (spec.rise || 2.6), f = pd + ov, l = x0 - ov, r = x1 + ov
  if (spec.gable){
    let cx = (x0 + x1)/2, rise = spec.gable
    g.tri(V(x0, ye, pd - .3), V(x1, ye, pd - .3), V(cx, ye + rise, pd - .3), col, K.scallop)
    gableRoof(g, 'z', x0, x1, 0, pd - .3, ye, rise, trim, 'porch', {step: 2.2})
  } else {
    let i = Math.min(4, (r - l)*.2), o = {sides: [0, 0], trim, deep: .5}
    roofPlane(g, V(l, ye, f), V(r, ye, f), V(r - i, yr, 0), V(l + i, yr, 0), o)
    roofPlane(g, V(l, ye, 0), V(l, ye, f), V(l + i, yr, 0), V(l + i, yr, 0), o)
    roofPlane(g, V(r, ye, f), V(r, ye, 0), V(r - i, yr, 0), V(r - i, yr, 0), o)
    addRun(g, 'porch gutter', along([V(l, ye - .2, f + .2), V(r, ye - .2, f + .2)], 2.6), {tight: .13})
  }
  addRun(g, 'porch beam', along([V(x0 + .3, top + .2, pd + .05), V(x1 - .3, top + .2, pd + .05)], 2.6), {tight: .2})
}
const d3range = n => Array.from({length: n}, (_, i) => i)

function chimney(g, x, z, y0, y1, col = C('#8a4f3f')){
  g.box(x - 1.2, y0, z - 1, x + 1.2, y1, z + 1, col, K.brick)
  g.box(x - 1.4, y1 - .5, z - 1.2, x + 1.4, y1, z + 1.2, C('#777177'))
  snowBar(g, x - 1.35, x - .5, y1, z - 1.1, z + 1.1, .4); snowBar(g, x + .5, x + 1.35, y1, z - 1.1, z + 1.1, .4)
  chimneys.push({p: V(x, y1 + .3, z).applyMatrix4(g.m), h: g.house})
}

function dormer(g, x, y, z, w, h, col, trim, rise = 2.4){
  g.box(x - w/2, y - 3, z - 9, x + w/2, y + h, z, col, K.clap)
  g.tri(V(x - w/2, y + h, z), V(x + w/2, y + h, z), V(x, y + h + rise, z), col, K.scallop)
  windowAt(g, x, y + .5, w - 2.4, h - 1.3, z, {trim, lites: 2})
  gableRoof(g, 'z', x - w/2, x + w/2, z - 9, z, y + h, rise, trim, 'dormer', {step: 2, noStar: 1})
}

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
  // netted: rows of zigzag over the front
  let pts = [], rows = 4, cols = 5
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++){
    let u = (j % 2 ? cols - 1 - i : i)/(cols - 1), a = (u - .5)*2.7, b = .02 + j*.36 + (i % 2)*.14
    pts.push(V(x + Math.sin(a)*Math.cos(b)*r*1.1, h*.42 + Math.sin(b)*h*.68, z + Math.cos(a)*Math.cos(b)*r))
  }
  addRun(g, 'bush', pts, {tight: .05})
}

function bareTree(g, x, z, h, seed){
  let R = rng(seed), twig = (a, dir, len, r, depth, path) => {
    let b = a.clone().addScaledVector(dir, len)
    g.tube(a, b, r, r*.7, BARK, K.bark, depth < 2 ? 9 : 5)
    if (path) path.push([a, b, r])
    if (depth >= 5) return
    let k = depth == 0 ? 3 : 2 + (R() > .6)
    for (let i = 0; i < k; i++){
      let q = R()*6.28, sp = depth == 0 ? .5 : .45 + R()*.35
      let d = dir.clone().add(V(Math.cos(q + i*6.28/k)*sp, .12 + R()*.2, Math.sin(q + i*6.28/k)*sp*.8)).normalize()
      twig(b, d, len*(depth == 0 ? .52 : .66 + R()*.16), r*.64, depth + 1, i == 0 ? path : null)
    }
  }
  let path = []
  twig(V(x, -.3, z), V(R()*.1 - .05, 1, 0).normalize(), h*.32, h*.021, 0, path)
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

function fence(g, x0, x1, z, col = WHITE){
  for (let x = x0; x <= x1 + .01; x += .62){ g.box(x - .17, 0, z - .06, x + .17, 2.7, z + .06, col); g.ball(V(x, 2.72, z), V(.2, .14, .13), SNOW, K.snow, 6) }
  g.box(x0, .7, z - .14, x1, .95, z - .05, col); g.box(x0, 2, z - .14, x1, 2.25, z - .05, col)
  addRun(g, 'fence', along([V(x0, 2.5, z + .2), V(x1, 2.5, z + .2)], 2.2), {tight: .2})
}

// ---- houses
const FARM = {w: 27, d: 28, F: 2.8, st: 2}
function body(g, w, d, F, H, col, kind, trim){
  g.box(-w/2, 0, -d, w/2, F, 0, C('#76716d'), K.stone)
  g.box(-w/2, F, -d, w/2, H, 0, col, kind)
  for (let x of [-w/2, w/2 - .5]) if (kind != K.brick) g.box(x - .04, F, -.4, x + .54, H, .1, trim)
  g.box(-w/2 - .1, F - .1, -.2, w/2 + .1, F + .25, .18, trim)
}

const HOUSES = [
  // 0 brick colonial
  g => {
    let col = C('#97503f'), trim = C('#f3efe6'), sh = C('#24384a'), F = 2.2, H = 21, w = 36
    body(g, w, 26, F, H, col, K.brick, trim)
    for (let x of [-13, -6.8, 6.8, 13]) windowAt(g, x, F + 2.2, 3, 5.2, 0, {trim, shutter: sh})
    for (let x of [-13, -6.8, 0, 6.8, 13]) windowAt(g, x, F + 11.4, 3, 4.8, 0, {trim, shutter: x ? sh : null})
    doorAt(g, 0, F, 0, C('#a02a2c'), trim)
    porch(g, -4.6, 4.6, 5, F, 0, {trim, posts: 2, gable: 2.6, col: trim})
    gableRoof(g, 'x', -w/2, w/2, -26, 0, H, 9.5, trim, 'roof')
    chimney(g, 15, -13, 24, 36)
    for (let x of [-15, -10, 10, 15]) bush(g, x, 3.6, 1.9)
    evergreen(g, 22.4, 10, 15, 4.6)
  },
  // 1 bungalow
  g => {
    let col = C('#6f8067'), trim = C('#efe6cf'), F = 2.4, H = 12.2, w = 32, br = C('#8b5444')
    body(g, w, 26, F, H, col, K.clap, trim)
    windowAt(g, -9.6, F + 2.4, 6.4, 4.8, 0, {trim}); windowAt(g, 10, F + 2.4, 6, 4.8, 0, {trim})
    doorAt(g, 0, F, 0, C('#7a4a24'), trim)
    porch(g, -15.4, 15.4, 8, F, 0, {trim, posts: 4, pier: br, rise: 1.6})
    gableRoof(g, 'x', -w/2, w/2, -26, 3, H + .5, 12, trim, 'roof')
    dormer(g, 0, 15.6, -1.2, 11, 5.4, col, trim, 3.2)
    chimney(g, -12, -13, 18, 29, br)
    bush(g, -11, 11, 1.7); bush(g, 11, 11, 1.9); bush(g, 7, 11.2, 1.5)
    evergreen(g, -21.6, 5, 21, 5.4)
  },
  // 2 queen anne with a tower
  g => {
    let col = C('#7f6c94'), trim = C('#f0e9f2'), F = 3, H = 22, w = 26
    body(g, w, 28, F, H, col, K.clap, trim)
    windowAt(g, -8.6, F + 2, 4.6, 5.6, 0, {trim}); windowAt(g, -8.4, F + 11.4, 3, 5.2, 0, {trim}); windowAt(g, -1.6, F + 11.4, 3, 5.2, 0, {trim})
    doorAt(g, -.6, F, 0, C('#2f5a56'), trim)
    porch(g, -13, 4, 7, F, -.6, {trim, posts: 4, rise: 2.4, col})
    g.tri(V(-13, H, 0), V(5, H, 0), V(-4, H + 9.4, 0), col, K.scallop)
    windowAt(g, -4, H + 1, 2.4, 3.6, 0, {trim, lites: 1})
    gableRoof(g, 'z', -13, 5, -28, 0, H, 9.4, trim, 'roof', {noStar: 1})
    roofPlane(g, V(5, H, -4), V(14, H, -4), V(14, H + 8, -14), V(3, H + 8, -14), {sides: [0, 1], trim})
    // tower
    let m = g.m.clone(), R = 5.4, top = 25, tx = 10, tz = .6, ap = R*Math.cos(Math.PI/8), half = R*Math.sin(Math.PI/8)
    for (let i = 0; i < 8; i++){
      g.m.copy(m).multiply(new THREE.Matrix4().makeTranslation(tx, 0, tz)).multiply(new THREE.Matrix4().makeRotationY(i*Math.PI/4))
      g.quad(V(-half, 0, ap), V(half, 0, ap), V(half, F, ap), V(-half, F, ap), C('#76716d'), K.stone)
      g.quad(V(-half, F, ap), V(half, F, ap), V(half, top, ap), V(-half, top, ap), col, K.clap)
      g.box(-half - .1, 12.4, ap - .1, half + .1, 13.4, ap + .2, trim); g.box(-half - .2, top - .8, ap - .1, half + .2, top, ap + .4, trim)
      if (i < 2 || i > 6) windowAt(g, 0, F + 2, 2.5, 5.6, ap, {trim, lites: 1}), windowAt(g, 0, F + 12, 2.5, 5.4, ap, {trim, lites: 1})
    }
    g.m.copy(m)
    let cone = (y, r) => k => { let a = k*Math.PI/8; return V(tx + Math.sin(a)*r, y, tz + Math.cos(a)*r) }
    g.grid(24, 10, (u, v) => { let a = u*Math.PI*2, r = (R + 1.3)*(1 - v); return V(tx + Math.sin(a)*r, top + v*13 + Math.min(1, v*12)*.35, tz + Math.cos(a)*r) }, SNOW, K.snow)
    g.grid(24, 1, (u, v) => { let a = u*Math.PI*2; return V(tx + Math.sin(a)*(R + 1.3), top - .5 + v*.55, tz + Math.cos(a)*(R + 1.3)) }, trim, 0)
    g.tube(V(tx, top + 12.6, tz), V(tx, top + 15, tz), .16, .05, C('#c9a24a'))
    addRun(g, 'tower eave', d3range(9).map(k => cone(top - .2, R + 1.5)(k - 4)), {tight: .1})
    let sp = [], turns = 5
    for (let k = 0; k <= turns*8; k++){ let f = k/(turns*8), a = -Math.PI/2 + k*Math.PI/4, r = (R + 1.4)*(1 - f) + .25; sp.push(V(tx + Math.sin(a)*r, top + .5 + f*12.7, tz + Math.cos(a)*r)) }
    addRun(g, 'tower roof', sp, {tight: .06, front: k => k % 8 < 5})
    addSlot(g, 'top', V(tx, top + 15.2, tz), {s: 1.1})
    chimney(g, -8, -16, 24, 36)
    bush(g, -9, 10, 1.8); bush(g, 7, 9, 1.7); bush(g, 13, 8.4, 1.8)
  },
  // 3 the one you start at: front gable, full porch
  g => {
    let col = C('#b9574c'), trim = C('#f6f0e2'), {w, d, F} = FARM, H = 21.4
    body(g, w, d, F, H, col, K.clap, trim)
    windowAt(g, -7.6, F + 2, 5.6, 5.4, 0, {trim}); windowAt(g, 2, F + 2, 3, 5.4, 0, {trim})
    windowAt(g, -7.4, F + 11.6, 3.2, 5.2, 0, {trim}); windowAt(g, 0, F + 11.6, 3.2, 5.2, 0, {trim}); windowAt(g, 7.4, F + 11.6, 3.2, 5.2, 0, {trim})
    doorAt(g, 8.2, F, 0, C('#27574d'), trim)
    porch(g, -13.5, 13.5, 7.4, F, 8.2, {trim, posts: 5, col})
    g.tri(V(-w/2, H, 0), V(w/2, H, 0), V(0, H + 12.4, 0), col, K.scallop)
    g.box(-w/2, H - .3, -.2, w/2, H + .3, .2, trim)
    windowAt(g, 0, H + 1.6, 2.8, 4.2, 0, {trim})
    gableRoof(g, 'z', -w/2, w/2, -d, 0, H, 12.4, trim, 'roof')
    chimney(g, 7, -16, 24, 37)
    bush(g, -11, 10.4, 1.9); bush(g, -6.6, 10.6, 1.7); bush(g, -2.4, 10.4, 1.8); bush(g, 2, 10.6, 1.6)
    evergreen(g, -19.6, 12, 17, 5)
  },
  // 4 foursquare
  g => {
    let col = C('#c9a25c'), trim = C('#f4efe2'), F = 2.8, H = 21.6, w = 29
    body(g, w, 27, F, H, col, K.clap, trim)
    windowAt(g, 7.6, F + 2.1, 6, 5.3, 0, {trim}); windowAt(g, -1, F + 2.1, 2.6, 5.3, 0, {trim})
    windowAt(g, -8.4, F + 11.4, 3.4, 5.2, 0, {trim}); windowAt(g, 0, F + 12.4, 2.6, 4, 0, {trim}); windowAt(g, 8.4, F + 11.4, 3.4, 5.2, 0, {trim})
    doorAt(g, -8.4, F, 0, C('#8f2f2f'), trim)
    porch(g, -14.5, 14.5, 7.6, F, -8.4, {trim, posts: 4, pier: C('#8a5b4a'), rise: 2.7})
    hipRoof(g, -w/2, w/2, -27, 0, H + .6, 9.4, trim, 'roof')
    dormer(g, 0, H + 1.6, -3.4, 7.4, 4, col, trim, 2.2)
    chimney(g, 9, -17, 24, 35)
    bush(g, 1, 10.8, 1.7); bush(g, 5.4, 10.6, 1.9); bush(g, 10, 10.8, 1.8)
    evergreen(g, 20.6, 8, 24, 6)
  },
  // 5 cottage with a steep gable
  g => {
    let col = C('#e4dccb'), trim = C('#5b4637'), F = 1.8, H = 11.6, w = 32
    body(g, w, 24, F, H, col, K.paint, trim)
    windowAt(g, 9.6, F + 2.4, 6.6, 4.8, 0, {trim: WHITE, shutter: C('#3f6a5b')})
    gableRoof(g, 'x', -w/2, w/2, -24, 0, H, 11, trim, 'roof')
    // projecting gable
    g.box(-14, 0, -12, 1, F, 4, C('#76716d'), K.stone); g.box(-14, F, -12, 1, H, 4, col)
    g.tri(V(-14, H, 4), V(1, H, 4), V(-6.5, H + 12.5, 4), col, K.paint)
    for (let s of [-1, 1]) g.quad(V(-6.5 + s*.25, H, 4.12), V(-6.5 + s*.25 + .5, H, 4.12), V(-6.5 + s*.25 + .5, H + 5, 4.12), V(-6.5 + s*.25, H + 5, 4.12), col)
    g.box(-14, H - .25, 3.9, 1, H + .3, 4.2, trim)
    windowAt(g, -10, F + 2.4, 4, 4.8, 4, {trim: WHITE}); windowAt(g, -6.5, H + 2, 3, 4.4, 4, {trim: WHITE})
    doorAt(g, -2.6, F, 4, C('#9b3a2e'), trim)
    for (let i = 0; i < 2; i++) g.box(-5, 0, 4 + i*1.1, -.2, 1.2 - i*.6, 5.1 + i*1.1, C('#7a7c82'))
    let m = g.m.clone(); g.m.multiply(new THREE.Matrix4().makeTranslation(0, 0, 0))
    gableRoof(g, 'z', -14, 1, -12, 4, H, 12.5, trim, 'front')
    g.m.copy(m)
    chimney(g, 12.4, -11, 12, 28, C('#8d7c72'))
    bush(g, 5, 3.2, 1.7); bush(g, 9.4, 3.2, 1.9); bush(g, 14, 3.2, 1.7)
    fence(g, -15, -6, 19); fence(g, 0, 16, 19)
    evergreen(g, -20.4, 9, 13, 4.2)
  },
  // 6 blue farmhouse
  g => {
    let col = C('#5d7f9c'), trim = C('#f3f1ea'), F = 2.6, H = 21, w = 31
    body(g, w, 26, F, H, col, K.clap, trim)
    windowAt(g, -8.6, F + 2.1, 5.4, 5.2, 0, {trim}); windowAt(g, 9.4, F + 2.1, 5, 5.2, 0, {trim})
    for (let x of [-10.6, 0, 10.6]) windowAt(g, x, F + 11.2, 3.2, 5, 0, {trim})
    doorAt(g, 1.2, F, 0, C('#e0b13f'), trim)
    porch(g, -15.5, 15.5, 7.6, F, 1.2, {trim, posts: 6, rise: 2.4})
    gableRoof(g, 'x', -w/2, w/2, -26, 0, H, 9.4, trim, 'roof')
    dormer(g, -7, H + 1.8, -2.6, 6, 4.2, col, trim, 2.4); dormer(g, 7, H + 1.8, -2.6, 6, 4.2, col, trim, 2.4)
    chimney(g, 0, -13, 27, 36)
    bush(g, -12, 10.8, 1.9); bush(g, -7.4, 10.8, 1.7); bush(g, 9, 10.8, 1.8); bush(g, 13, 10.8, 1.7)
    evergreen(g, -21.8, 7, 19, 5.2)
  }
]

export function groundY(x, z){
  let y = .35*noise(x*.11, z*.11) + .12*noise(x*.5, z*.5)
  let bump = (a, b, s) => Math.max(0, 1 - Math.abs((z - a)/b))*s
  let step = (a, b, v) => { let t = Math.min(1, Math.max(0, (v - a)/(b - a))); return t*t*(3 - 2*t) }
  let walk = step(21.4, 22.2, z)*(1 - step(26.8, 27.6, z)), road = step(34.4, 36, z)*(1 - step(64, 65.6, z))
  y = y*(1 - walk*.85)*(1 - road*.85) - walk*.22 - road*.5
  return y + (bump(33.6, 1.7, .9) + bump(66.4, 1.7, .9))*(.6 + .7*noise(x*.35, 3)) - .1
}

export function buildStreet(){
  let geos = []
  for (let i = 0; i < N; i++){
    let g = new Geo(i)
    g.m.makeTranslation((i - 3)*LOT, 0, 0)
    HOUSES[i](g)
    // parkway tree and lamp
    bareTree(g, 18.2, 31, 25 + (i*7 % 5)*1.5, i + 4)
    lampPost(g, -20.6, 30.4)
    geos.push(g.done())
  }
  // what stands behind: bare trees, evergreens, far roofs
  let b = new Geo(0), R = rng(5)
  for (let i = 0; i < 26; i++){
    let x = -215 + i*17 + R()*8, z = -46 - R()*26
    if (R() > .55) evergreen(b, x, z, 26 + R()*18, 7 + R()*3, {bare: 1, seg: 14})
    else {
      let keep = [hooks.length, runs.length]; bareTree(b, x, z, 40 + R()*10, 40 + i)
      hooks.length = keep[0]; runs.length = keep[1]; runCount[0]--
    }
  }
  geos.push(b.done())
  let s = new Geo(0), nx = 300, nz = 130
  s.grid(nx, nz, (u, v, i, j) => { let x = -260 + u*520, z = 95 - 190*v; return V(x, groundY(x, z), z) }, SNOW, K.ground)
  s.grid(40, 12, (u, v) => { let x = -260 + u*520, z = 330 - 235*v; return V(x, groundY(x, z) - (v < 1 ? .2 : 0), z) }, SNOW, K.ground)
  geos.push(s.done())
  return geos
}
