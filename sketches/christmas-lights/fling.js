import {THREE, houses, runs, START, canvas, look, V3 as V, solidHouses, solidPlants} from './fling-scene.js?4'
import {SPOTS} from './fling-spots.js?2'
import {Geo, K, C} from './street.js?5'
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), $ = s => document.querySelector(s), COLS = [['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c'], ['#ffd08a'], ['#ff3426', '#fff0d8'], ['#3b6cff', '#7ab8ff'], ['#dfeaff']]

// ---- what the string can hit: triangles of the house and its neighbors, branches as capsules, in 1 ft cells. Units are feet.
const R = .16, NX = 100, NY = 56, NZ = 90, box = {x: 0, y: 0, z: -48}
const SHINGLE = 1, WOOD = 2, BARK = 3, LEAF = 4, STONE = 5, LEDGE = 6, GROUND = 7
const MU = [0, .7, .5, .8, 1, .7, 1.4, .8]      // shingle grit holds on a low slope and lets go on a steep one; sockets hook over gutters
let T, tk, nT, Q, nQ, cs, cl, ledge, gh, col = -1, asked = 0
async function buildCollider(h){
  let ask = ++asked; col = -1
  let geos = await solidHouses(h), near; for (let t0 = performance.now();;){ near = solidPlants(houses[h].x - NX/2, houses[h].x + NX/2); if (ask != asked) return; if (near.ok || performance.now() - t0 > 12000) break; await new Promise(f => setTimeout(f, 250)) }
  box.x = Math.round(houses[h].x) - NX/2; box.y = Math.floor(look.height(houses[h].x, 20)) - 5
  let tris = [], kinds = [], caps = [], out = (a, b, c, k, lo, n) => a[k] < lo && b[k] < lo && c[k] < lo || a[k] > lo + n && b[k] > lo + n && c[k] > lo + n, away = (a, b, c) => out(a, b, c, 0, box.x, NX) || out(a, b, c, 1, box.y, NY) || out(a, b, c, 2, box.z, NZ)
  let tri = (a, b, c, kind) => {
    if (away(a, b, c)) return
    let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy*vz - uz*vy, y = uz*vx - ux*vz, z = ux*vy - uy*vx, l = Math.hypot(x, y, z); if (l < 1e-6) return
    tris.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], x/l, y/l, z/l); kinds.push(kind(Math.abs(y/l)))
  }
  for (let {p, k, e, ix} of geos) for (let i = 0; i < ix.length; i += 3){ let at = j => [p[j*3], p[j*3 + 1], p[j*3 + 2]], v = ix[i], kd = Math.round(k[v*3]); tri(at(v), at(ix[i + 1]), at(ix[i + 2]), up => up > .5 && (kd == 8 || e[v] > .4) ? SHINGLE : kd == 3 || kd == 6 ? STONE : WOOD) }
  for (let b of near.blobs){ let m = 12, n = 7, at = (i, j) => { let u = j/n, a = i/m*Math.PI*2, r = b.cone ? 1 - u : Math.sin(Math.PI*(.12 + .88*u)); return [b.x + Math.cos(a)*b.rx*r, b.y0 + (b.y1 - b.y0)*u*.97, b.z + Math.sin(a)*b.rz*r] }; for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) tri(at(i, j), at(i + 1, j), at(i + 1, j + 1), () => LEAF), tri(at(i, j), at(i + 1, j + 1), at(i, j + 1), () => LEAF) }
  for (let c of near.rods){ let a = c.slice(0, 3), b = c.slice(3, 6); if (!away(a, b, b)) caps.push(c) }
  T = Float64Array.from(tris); tk = Uint8Array.from(kinds); nT = kinds.length; nQ = caps.length; Q = Float64Array.from(caps.flat())
  let cells = Array.from({length: NX*NY*NZ}), far = R + .25 + .87, put = (i, x0, y0, z0, x1, y1, z1, ok) => {
    let lo = (v, o) => Math.max(0, Math.floor(v - o - R - .25)), hi = (v, o, n) => Math.min(n - 1, Math.floor(v - o + R + .25))
    for (let y = lo(y0, box.y); y <= hi(y1, box.y, NY); y++) for (let z = lo(z0, box.z); z <= hi(z1, box.z, NZ); z++) for (let x = lo(x0, box.x); x <= hi(x1, box.x, NX); x++) if (ok(x + box.x + .5, y + box.y + .5, z + box.z + .5)) (cells[(y*NZ + z)*NX + x] ||= []).push(i)
  }
  for (let i = 0; i < nT; i++){ let k = i*12, m = (f, d) => f(T[k + d], T[k + 3 + d], T[k + 6 + d]); put(i, m(Math.min, 0), m(Math.min, 1), m(Math.min, 2), m(Math.max, 0), m(Math.max, 1), m(Math.max, 2), (x, y, z) => Math.abs((x - T[k])*T[k + 9] + (y - T[k + 1])*T[k + 10] + (z - T[k + 2])*T[k + 11]) < far) }
  for (let i = 0; i < nQ; i++){ let k = i*8, r = Math.max(Q[k + 6], Q[k + 7]); put(nT + i, Math.min(Q[k], Q[k + 3]) - r, Math.min(Q[k + 1], Q[k + 4]) - r, Math.min(Q[k + 2], Q[k + 5]) - r, Math.max(Q[k], Q[k + 3]) + r, Math.max(Q[k + 1], Q[k + 4]) + r, Math.max(Q[k + 2], Q[k + 5]) + r, (x, y, z) => segD(x, y, z, k) < r + far) }
  cs = new Int32Array(cells.length + 1); let n = 0; cells.forEach((c, i) => { cs[i] = n; n += c ? c.length : 0 }); cs[cells.length] = n; cl = new Int32Array(n); n = 0; for (let c of cells) if (c) for (let i of c) cl[n++] = i
  ledge = new Uint8Array(NX*NY*NZ)      // gutters and rails: brackets, clips and ice hold a cord there
  for (let r of runs) if (Math.abs(r.h - h) < 2 && (r.name == 'gutter' || r.name == 'rail')) for (let i = 1; i < r.hooks.length; i++) for (let u = 0; u < 1; u += .1){ let p = r.hooks[i - 1].p.clone().lerp(r.hooks[i].p, u), x = Math.floor(p.x - box.x), y = Math.floor(p.y - box.y), z = Math.floor(p.z - box.z); if (x >= 0 && y >= 0 && z >= 0 && x < NX && y < NY && z < NZ) ledge[(y*NZ + z)*NX + x] = 1 }
  gh = new Float32Array((NX*2 + 1)*(NZ*2 + 1)); for (let j = 0; j <= NZ*2; j++) for (let i = 0; i <= NX*2; i++) gh[j*(NX*2 + 1) + i] = look.height(box.x + i/2, box.z + j/2)
  col = h
}
function segD(x, y, z, k){ let ax = Q[k], ay = Q[k + 1], az = Q[k + 2], bx = Q[k + 3] - ax, by = Q[k + 4] - ay, bz = Q[k + 5] - az, u = clamp(((x - ax)*bx + (y - ay)*by + (z - az)*bz)/(bx*bx + by*by + bz*bz || 1), 0, 1); return Math.hypot(x - ax - bx*u, y - ay - by*u, z - az - bz*u) }
function floorY(x, z){
  let u = clamp((x - box.x)*2, 0, NX*2 - .001), v = clamp((z - box.z)*2, 0, NZ*2 - .001), i = u | 0, j = v | 0, k = j*(NX*2 + 1) + i; u -= i; v -= j
  return (gh[k]*(1 - u) + gh[k + 1]*u)*(1 - v) + (gh[k + NX*2 + 1]*(1 - u) + gh[k + NX*2 + 2]*u)*v
}
const cellAt = (x, y, z) => { x = Math.floor(x - box.x); y = Math.floor(y - box.y); z = Math.floor(z - box.z); return x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ ? -1 : (y*NZ + z)*NX + x }

// nearest point on a triangle
let cx = 0, cy = 0, cz = 0
function near(px, py, pz, k){
  let ax = T[k], ay = T[k + 1], az = T[k + 2], abx = T[k + 3] - ax, aby = T[k + 4] - ay, abz = T[k + 5] - az, acx = T[k + 6] - ax, acy = T[k + 7] - ay, acz = T[k + 8] - az
  let apx = px - ax, apy = py - ay, apz = pz - az, d1 = abx*apx + aby*apy + abz*apz, d2 = acx*apx + acy*apy + acz*apz, set = (v, w) => { cx = ax + abx*v + acx*w; cy = ay + aby*v + acy*w; cz = az + abz*v + acz*w }
  if (d1 <= 0 && d2 <= 0) return set(0, 0)
  let bpx = px - T[k + 3], bpy = py - T[k + 4], bpz = pz - T[k + 5], d3 = abx*bpx + aby*bpy + abz*bpz, d4 = acx*bpx + acy*bpy + acz*bpz
  if (d3 >= 0 && d4 <= d3) return set(1, 0)
  let vc = d1*d4 - d3*d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1/(d1 - d3), 0)
  let qx = px - T[k + 6], qy = py - T[k + 7], qz = pz - T[k + 8], d5 = abx*qx + aby*qy + abz*qz, d6 = acx*qx + acy*qy + acz*qz
  if (d6 >= 0 && d5 <= d6) return set(0, 1)
  let vb = d5*d2 - d1*d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2/(d2 - d6))
  let va = d3*d6 - d5*d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0){ let w = (d4 - d3)/(d4 - d3 + d5 - d6); return set(1 - w, w) }
  let d = 1/(va + vb + vc); set(vb*d, vc*d)
}
// push a small ball out of everything it touches; ox, oy, oz is how far, om what it hit, on* the way out
let ox = 0, oy = 0, oz = 0, om = 0, onx = 0, ony = 0, onz = 0
function push(x, y, z){
  ox = oy = oz = 0; om = 0
  let c = cellAt(x, y, z); if (c < 0) return false
  let deep = 0
  for (let i = cs[c]; i < cs[c + 1]; i++){
    let j = cl[i], r = R, m
    let X = x + ox, Y = y + oy, Z = z + oz
    if (j < nT){
      let k = j*12, d = (X - T[k])*T[k + 9] + (Y - T[k + 1])*T[k + 10] + (Z - T[k + 2])*T[k + 11]; if (d > r || d < -r) continue
      near(X, Y, Z, k); m = tk[j]
    } else {
      let k = (j - nT)*8, ax = Q[k], ay = Q[k + 1], az = Q[k + 2], bx = Q[k + 3] - ax, by = Q[k + 4] - ay, bz = Q[k + 5] - az, u = clamp(((X - ax)*bx + (Y - ay)*by + (Z - az)*bz)/(bx*bx + by*by + bz*bz || 1), 0, 1)
      cx = ax + bx*u; cy = ay + by*u; cz = az + bz*u; r = R*.6 + Q[k + 6]*(1 - u) + Q[k + 7]*u; m = BARK
    }
    let dx = X - cx, dy = Y - cy, dz = Z - cz, l = Math.sqrt(dx*dx + dy*dy + dz*dz); if (l >= r || l < 1e-7) continue
    let q = (r - l)/l; ox += dx*q; oy += dy*q; oz += dz*q
    if (r - l > deep){ deep = r - l; om = m; onx = dx/l; ony = dy/l; onz = dz/l }
  }
  if (!om) return false
  if (ledge[c] && om != BARK && om != LEAF) om = LEDGE
  return true
}
// does the way from a to b go through a face?
function crosses(ax, ay, az, bx, by, bz){
  let c = cellAt(ax, ay, az); if (c < 0) return false
  for (let i = cs[c]; i < cs[c + 1]; i++){
    let j = cl[i]; if (j >= nT) continue
    let k = j*12, nx = T[k + 9], ny = T[k + 10], nz = T[k + 11], da = (ax - T[k])*nx + (ay - T[k + 1])*ny + (az - T[k + 2])*nz, db = (bx - T[k])*nx + (by - T[k + 1])*ny + (bz - T[k + 2])*nz
    if (da > 0 == db > 0) continue
    let u = da/(da - db), x = ax + (bx - ax)*u, y = ay + (by - ay)*u, z = az + (bz - az)*u; near(x, y, z, k)
    if ((x - cx)**2 + (y - cy)**2 + (z - cz)**2 < 1e-8) return true
  }
  return false
}

// ---- the string: 50 ft as 101 points half a foot apart. The weight on the end (point 0) flies a path worked out beforehand, so it lands
// where it was aimed; the string runs out of the coil in your hand after it. From the landing on, everything is loose.
const N = 101, L = .5, DT = 1/600, G = 32.2, MAXD = .15, w0 = 1/160, CATCH = 1.4
const pathAt = (P, t, k) => P.s[k] + P.v[k]*t - (k == 1 ? G*t*t/2 : 0)
function newRope(plan, spots){
  let r = {p: new Float64Array(N*3), q: new Float64Array(N*3), con: new Uint8Array(N), ct: new Float32Array(N), t: 0, still: 0, mark: new Float64Array(N*3), plan, spots, head: 1, land: 0, held: new Map, near: spots.map(() => 9)}
  let [x, y, z] = plan.s; for (let i = 0; i < N; i++){ let a = i*.9, d = i ? .42 + .05*Math.sin(i*2.3) : 0; r.p.set([x - .5 + Math.sin(a)*d, y - .45 + Math.cos(a)*d, z + .1*Math.sin(i*5.1)], i*3) }
  r.p.set(plan.s, 0); r.q.set(r.p); r.mark.set(r.p); return r
}
let clinks = 0
function step(r, dt = DT){
  let p = r.p, q = r.q, M = r.head, P = r.plan, tl = r.land ? r.t - r.land : 0, damp = 1 - (tl > 2 ? 4 : tl > .8 ? 1.5 : .12)*dt, g = G*dt*dt
  for (let i = r.land ? 0 : 1; i < M; i++){
    if (r.held.has(i)){ let s = r.held.get(i), k = i*3; for (let c = 0; c < 3; c++){ let d = s[c] - p[k + c]; q[k + c] = p[k + c]; p[k + c] += d*Math.min(1, 12*dt) } continue }
    let k = i*3, d = i ? damp : 1, x = p[k], y = p[k + 1], z = p[k + 2]
    p[k] += (x - q[k])*d; p[k + 1] += (y - q[k + 1])*d - g; p[k + 2] += (z - q[k + 2])*d; q[k] = x; q[k + 1] = y; q[k + 2] = z
  }
  r.t += dt
  if (!r.land){
    let t = Math.min(r.t, P.T); for (let c = 0; c < 3; c++) q[c] = p[c], p[c] = pathAt(P, t, c)
    let [x, y, z] = P.s; while (M < N && Math.hypot(p[M*3 - 3] - x, p[M*3 - 2] - y, p[M*3 - 1] - z) > L){ let k = M*3; p[k] = q[k] = x; p[k + 1] = q[k + 1] = y; p[k + 2] = q[k + 2] = z; r.head = ++M }
    if (r.t >= P.T){      // down: what's left of the coil drops, the weight keeps a little of its way along the surface
      r.land = r.t; r.head = M = N; let v = [P.v[0], P.v[1] - G*P.T, P.v[2]], n = P.n, d = Math.min(0, v[0]*n[0] + v[1]*n[1] + v[2]*n[2]); for (let c = 0; c < 3; c++) q[c] = p[c] - (v[c] - d*n[c])*.12*dt
    }
  }
  let W_ = i => i ? r.held.has(i) ? 0 : 1 : r.land && !r.held.has(0) ? w0 : 0, ws = r.w ||= new Float64Array(N); for (let i = 0; i < M; i++) ws[i] = W_(i)
  for (let it = 0; it < 4; it++) for (let e = 0; e < M - 1; e++){
    let i = it & 1 ? M - 2 - e : e, a = i*3, b = a + 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l2 = dx*dx + dy*dy + dz*dz; if (l2 <= L*L) continue
    let wa = ws[i], wb = ws[i + 1]; if (!(wa + wb)) continue
    let l = Math.sqrt(l2), s = (l - L)/l/(wa + wb), sa = s*wa, sb = s*wb; p[a] += dx*sa; p[a + 1] += dy*sa; p[a + 2] += dz*sa; p[b] -= dx*sb; p[b + 1] -= dy*sb; p[b + 2] -= dz*sb
  }
  // a cord with bulbs on it doesn't fold flat
  for (let i = 0; i < M - 2; i++){ let a = i*3, b = a + 6, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.sqrt(dx*dx + dy*dy + dz*dz), m = L*1.2; if (l < m && l > 1e-6){ let s = (l - m)/l*.02, wa = ws[i], wb = ws[i + 2]; p[a] += dx*s*wa; p[a + 1] += dy*s*wa; p[a + 2] += dz*s*wa; p[b] -= dx*s*wb; p[b + 1] -= dy*s*wb; p[b + 2] -= dz*s*wb } }
  let first = r.land ? 0 : 1
  for (let i = first; i < M - 1; i++){     // halfway points, so thin rails and twigs can't slip between
    let a = i*3, b = a + 3, wa = i ? ws[i] : ws[0]*2, wb = ws[i + 1]; if (push((p[a] + p[b])/2, (p[a + 1] + p[b + 1])/2, (p[a + 2] + p[b + 2])/2)){
      p[a] += ox*wa; p[a + 1] += oy*wa; p[a + 2] += oz*wa; p[b] += ox*wb; p[b + 1] += oy*wb; p[b + 2] += oz*wb
      if (wa) rub(r, i, ox, oy, oz); if (wb) rub(r, i + 1, ox, oy, oz)
    }
  }
  for (let i = first; i < M; i++){
    let k = i*3; if (r.held.has(i)) continue
    let dx = p[k] - q[k], dy = p[k + 1] - q[k + 1], dz = p[k + 2] - q[k + 2], l = Math.sqrt(dx*dx + dy*dy + dz*dz); if (l > MAXD){ let s = MAXD/l; p[k] = q[k] + dx*s; p[k + 1] = q[k + 1] + dy*s; p[k + 2] = q[k + 2] + dz*s }
    for (let n = 0; n < 2 && push(p[k], p[k + 1], p[k + 2]); n++){
      if (r.t - r.ct[i] > .15 && l/dt > 4) clinks++
      p[k] += ox; p[k + 1] += oy; p[k + 2] += oz; r.con[i] = om; r.ct[i] = r.t; if (!n) rub(r, i, ox, oy, oz)
    }
    if (crosses(q[k], q[k + 1], q[k + 2], p[k], p[k + 1], p[k + 2])) p[k] = q[k], p[k + 1] = q[k + 1], p[k + 2] = q[k + 2]
    let y = floorY(p[k], p[k + 2]) + R*.6
    if (p[k + 1] < y){ let d = y - p[k + 1]; p[k + 1] = y; r.con[i] = GROUND; r.ct[i] = r.t; om = GROUND; onx = onz = 0; ony = 1; rub(r, i, 0, d, 0) }
  }
  // the hooks take hold of string that comes down on them
  if (r.land) r.spots.forEach((s, j) => {
    if (r.near[j] < 0) return
    let bi = -1, bd = CATCH*CATCH; for (let i = 0; i < N; i++){ let k = i*3, d = (p[k] - s[0])**2 + (p[k + 1] - s[1])**2 + (p[k + 2] - s[2])**2; if (d < bd) bd = d, bi = i; if (d < r.near[j]**2) r.near[j] = Math.sqrt(d) }
    if (bi >= 0 && !r.held.has(bi)) r.held.set(bi, s), r.near[j] = -1
  })
}
// has it come to rest?
function done(r){
  if (!r.land || r.t - r.still < .3) return false
  let m = 0, tl = r.t - r.land; for (let i = 0; i < N*3; i += 3) m = Math.max(m, Math.hypot(r.p[i] - r.mark[i], r.p[i + 1] - r.mark[i + 1], r.p[i + 2] - r.mark[i + 2])); r.mark.set(r.p); r.still = r.t
  return tl > 1 && m < (tl > 2 ? .3 : .12) || tl > 4
}
function rub(r, i, a, b, c){
  let p = r.p, q = r.q, k = i*3, dx = p[k] - q[k], dy = p[k + 1] - q[k + 1], dz = p[k + 2] - q[k + 2], n = dx*onx + dy*ony + dz*onz, tx = dx - n*onx, ty = dy - n*ony, tz = dz - n*onz, t = Math.sqrt(tx*tx + ty*ty + tz*tz); if (t < 1e-9) return
  let s = Math.min(1, MU[om]*(i ? 1 : 3)*Math.sqrt(a*a + b*b + c*c)/t); p[k] -= tx*s; p[k + 1] -= ty*s; p[k + 2] -= tz*s
}

const gearM = new THREE.MeshBasicMaterial({vertexColors: true})
const bagG = new Geo(0); bagG.ball(V(0, 0, 0), V(.13, .2, .13), C('#e0702c'), K.paint, 10); const bagGeo = bagG.done()
const bags = [], bagAt = i => bags[i] ||= (() => { let m = new THREE.Mesh(bagGeo, gearM); look.scene.add(m); return m })()
// cord, sockets and C9 glass at their real size
const MAXS = 9000, inst = (g, color, n) => { let m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({color}), n); m.frustumCulled = false; m.count = 0; look.scene.add(m); return m }
const cordG = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), sockG = new THREE.CylinderGeometry(.027, .032, .09, 7), glassG = new THREE.LatheGeometry([[0, 0], [.028, -.005], [.042, -.045], [.046, -.075], [.036, -.12], [.018, -.155], [0, -.17]].map(p => new THREE.Vector2(...p)), 8)
const cord = inst(cordG, '#fff', MAXS), sock = inst(sockG, '#1d3a28', MAXS/2), glass = inst(glassG, '#fff', MAXS/2)

// ---- where you stand and look
let now_ = 0, H = START, S = [], fly = null, over = '', W = 1, Hh = 1, perf = {ms: 0, n: 0, max: 0}, clock = 0, lit = [], spots = [], wind = null, plan = null, mouse = null, locked = false, noLock = false
const me = {x: houses[H].x, z: 30, yaw: 0, pitch: .12, bob: 0}, keys = {}, stick = [0, 0], coarse = matchMedia('(pointer:coarse)').matches, EYE = 5.5, VMAX = 60
const best = (() => { try { return JSON.parse(localStorage['christmas-lights-fling-hooks'] || '{}') } catch (e){ return {} } })()
const hand = () => { let c = Math.cos(me.yaw), s = Math.sin(me.yaw); return [me.x + c*.7 - s*.9, floorY(me.x, me.z) + EYE - .2, me.z - s*.7 - c*.9] }     // yaw 0 looks at the houses, + turns left
const free = (x, z) => { if (x < houses[H].x - 38 || x > houses[H].x + 38 || z < -30 || z > 41) return false; let g = floorY(x, z); for (let h of [1.4, 3, 5]) for (let a = 0; a < 6; a++) if (push(x + Math.cos(a*1.047)*.8, g + h, z + Math.sin(a*1.047)*.8)) return false; return true }
function walk(dt){
  let f = (keys.KeyW || keys.ArrowUp || 0) - (keys.KeyS || keys.ArrowDown || 0) - stick[1], r = (keys.KeyD || keys.ArrowRight || 0) - (keys.KeyA || keys.ArrowLeft || 0) + stick[0], l = Math.hypot(f, r); if (l < .08) return
  let k = Math.min(1, l)/l*8.5*dt, c = Math.cos(me.yaw), s = Math.sin(me.yaw), dx = (r*c - f*s)*k, dz = (-r*s - f*c)*k
  if (free(me.x + dx, me.z + dz)) me.x += dx, me.z += dz; else if (free(me.x + dx, me.z)) me.x += dx; else if (free(me.x, me.z + dz)) me.z += dz; else if (!free(me.x, me.z)) me.z = Math.min(40, me.z + 4*dt)
  me.bob += k*1.9
}

// ---- aiming: find the point under the crosshair, then the throw that lands there
function ray(o, d, max = 100, from = 1.2){
  for (let t = from; t < max; t += .14){
    let x = o.x + d.x*t, y = o.y + d.y*t, z = o.z + d.z*t
    if (y < floorY(x, z) + .1) return {p: [x, y, z], n: [0, 1, 0], t}
    if (push(x, y, z)) return {p: [x, y, z], n: [onx, ony, onz], t}
  }
}
// fly it: where does the weight first touch something? end: it stops there, a hook takes it
function flight(s, v, end){
  let sp = Math.hypot(...v), P = {s, v}
  for (let t = 0; t < 5;){
    t += .12/Math.max(12, Math.hypot(v[0], v[1] - G*t, v[2])); if (end && t >= end) return {...P, T: end, n: [0, 1, 0]}
    let x = pathAt(P, t, 0), y = pathAt(P, t, 1), z = pathAt(P, t, 2), n = y < floorY(x, z) + R ? [0, 1, 0] : t*sp > 2 && push(x, y, z) ? [onx, ony, onz] : null
    if (n) return {...P, T: t, n}
  }
  return {...P, T: 5, n: [0, 1, 0]}
}
const endOf = P => [0, 1, 2].map(k => pathAt(P, P.T, k)), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
function solve(s, p, high, hook, through){
  let d = dist(s, p), vel = T => [(p[0] - s[0])/T, (p[1] - s[1])/T + G*T/2, (p[2] - s[2])/T], sp = T => Math.hypot(...vel(T)), T = Math.max(.3, d/48), ok = []
  let run = T => { let P = flight(s, vel(T), hook ? T : 0), e = endOf(P); P.end = e; P.high = high; P.hit = through ? P.T > T : dist(e, p) < .7; return P }
  for (let t = T; t < 3; t *= 1.12) if (sp(t) <= VMAX) ok.push(t)
  if (!ok.length){      // too far: the longest throw that way
    let a = Math.atan2(p[0] - s[0], p[2] - s[2]), e = .85, P = flight(s, [Math.sin(a)*Math.cos(e)*VMAX, Math.sin(e)*VMAX, Math.cos(a)*Math.cos(e)*VMAX], 0); P.end = endOf(P); P.far = true; P.high = high; return P
  }
  // straight: the flattest throw that gets there. high: the steepest, up to a 30 ft lob or so
  let ts = high ? ok.filter(t => t < 2.5).reverse() : ok, first; if (!ts.length) ts = [ok[0]]
  for (let t of ts.length > 9 ? ts.filter((_, i) => i % 2 == 0) : ts){ let P = run(t); first ||= P; if (P.hit) return P }
  return first
}
const camDir = (nx, ny) => V(nx, ny, .5).unproject(cam).sub(cam.position).normalize()
const sees = (o, s) => { let d = V(s[0] - o.x, s[1] - o.y, s[2] - o.z), l = d.length(), h = ray(o, d.divideScalar(l), l - 1.1); return !h }
function aim(nx, ny, high){
  let o = cam.position, d = camDir(nx, ny), s = hand(), touch = coarse ? .065 : .035, bi = -1, ba = 9
  spots.forEach((q, i) => { if (lit[i]) return; let e = V(q[0] - o.x, q[1] - o.y, q[2] - o.z), l = e.length(), a = e.angleTo(d); if (a < Math.max(touch, 1.1/l) && a < ba && sees(o, q)) ba = a, bi = i })
  let P, want
  if (bi >= 0) want = spots[bi], P = solve(s, want, high, true), P.spot = bi
  else {
    let h = ray(o, d); if (h) want = h.p, P = solve(s, want, high)
    else {      // sky: just over the top of whatever is under it, and down the far side
      let e = d.clone(); for (let i = 0; i < 24 && !h; i++){ e.y -= .008; h = ray(o, e.normalize()) }
      if (h) want = [h.p[0], h.p[1] + 1.1, h.p[2]], P = solve(s, want, high, false, true), P.past = true
      else want = [o.x + d.x*150, o.y + d.y*150, o.z + d.z*150], P = solve(s, want, high)
    }
  }
  P.want = want; return P
}

// the same string, thrown ahead of time a few milliseconds per frame: what the dashed line shows is what will happen
let ahead = null
const same = (a, b) => a && b && dist(a.end, b.end) < .3 && Math.abs(a.T - b.T) < .06 && dist(a.s, b.s) < .3
function lookAhead(ms){
  if (!plan || fly || over){ ahead = null; return }
  if (!same(ahead?.plan, plan)) ahead = {plan, r: newRope(plan, spots)}
  let t0 = performance.now(); while (!ahead.done && performance.now() - t0 < ms) for (let i = 0; i < 8 && !ahead.done; i++){ step(ahead.r); ahead.done = done(ahead.r) }
}
const caught = r => r.near.map((d, j) => d < 0 ? j : -1).filter(j => j >= 0)

// ---- play
function fire(P){
  if (fly || over || col != H || S.length >= 5) return
  if (same(ahead?.plan, P)) P = ahead.plan
  let r = newRope(P, spots); r.house = H; r.c = S.length % 5; r.lit = null; S.push(r); fly = r; clock = 0; snd.sling(Math.min(1, Math.hypot(...P.v)/VMAX)); say(''); draw()
}
function settle(r){
  let up = 0; r.lit = new Uint8Array(N); r.born = now_; fly = null
  for (let i = 0; i < N; i++) if (r.p[i*3 + 1] - floorY(r.p[i*3], r.p[i*3 + 2]) > .8) r.lit[i] = 1, up++
  r.got = caught(r); let fresh = r.got.filter(j => !lit[j]); for (let j of fresh) lit[j] = true
  let left = lit.filter(d => !d).length, n = S.length; if (up > 4) snd.power()
  if (!left){
    over = 'won'; let old = best[H]; best[H] = Math.min(old || 9, n); try { localStorage['christmas-lights-fling-hooks'] = JSON.stringify(best) } catch (e){}
    say(n == 1 ? 'All with one string!' : `Done with ${n} strings` + (old && old < n ? `, your best is ${old}` : '. Stand in line with two hooks to get both at once')); setTimeout(() => { look.house(H, {lights: true, windows: true}); snd.house() }, 700); nextB.classList.add('go')
  } else if (n == 5) over = 'lost', say(`Out of string, ${left} to go. ${coarse ? 'Tap' : 'Click'} to start over`)
  else say(fresh.length > 1 ? `${fresh.length} hooks with one string` : fresh.length ? 'Got it' : 'Missed the hooks')
  draw()
}
const ORDER = [...SPOTS.keys()]
function goTo(h, wipe){
  if (wipe) for (let i = kept.length; i--;){ if (kept[i].house == h) kept.splice(i, 1) } else kept.push(...S.filter(r => r.lit))
  let moved = h != H || col != h; H = h; S = []; fly = null; wind = plan = ahead = null; over = ''; spots = SPOTS.get(H) || []; lit = spots.map(() => false); look.house(H, {lights: false, windows: false}); nextB.classList.remove('go'); drawn = ''
  if (moved){ me.x = houses[H].x; me.z = 30; me.yaw = 0; me.pitch = .12; col = -1; say('Loading'); buildCollider(H).then(() => { if (col == H){ for (let d = 0; d < 20 && !free(me.x, me.z); d++) me.x = houses[H].x + (d % 2 ? 1 : -1)*d; tell() } }) } else tell()
  draw()
}
const tell = () => say(coarse ? 'Tap a hook to throw the lights at it\nHold for a high throw' : locked || noLock ? 'Look at a hook and click to throw\nHold for a high throw' : 'Click to look around\nWASD to walk')
const kept = []; let drawn = ''

// ---- sounds: all under half a second
let ac, out, muted = false; try { muted = !!localStorage['christmas-lights-fling-mute'] } catch (e){}
const snd = {
  on(){ if (ac) return ac.state != 'running' && ac.resume(); let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination) },
  tone(f0, f1, vol, d, type = 'sine', at = 0){ if (!ac || muted) return; let t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02) },
  sling(p){ this.tone(190 + p*60, 70, .6, .16, 'triangle'); this.tone(900, 200, .15, .05, 'square') },
  clink(){ let f = 2300 + Math.random()*1900; this.tone(f, f*.97, .09, .05); this.tone(f*1.52, f*1.5, .05, .03) },
  hook(){ this.tone(520, 500, .25, .07, 'square'); this.tone(1040, 1040, .18, .22, 'triangle', .03) },
  house(){ this.tone(90, 60, .8, .25, 'triangle'); [262, 392, 523, 784].forEach((f, i) => this.tone(f, f, .16, .4, 'triangle', .05 + i*.03)) },
  power(){ this.tone(160, 90, .5, .07, 'square'); this.tone(120, 120, .12, .3, 'triangle', .04) }
}

// ---- controls
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${d}</svg>`, SPK = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>'
const btn = (label, d, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = svg(d); b.onclick = () => { snd.on(); f(b); b.blur() }; $('#top').append(b); return b }
btn('start this house again', '<path d="M5 12a7 7 0 107-7H7M10 2L7 5l3 3"/>', () => goTo(H, true))
const next = () => goTo(ORDER[(ORDER.indexOf(H) + 1) % ORDER.length]), nextB = btn('next house', '<path d="M4 12h15M13 6l6 6-6 6"/>', next)
const spk = () => SPK + (muted ? '<path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>')
btn('sound', spk(), b => { muted = !muted; try { localStorage['christmas-lights-fling-mute'] = muted ? 1 : '' } catch (e){} b.innerHTML = svg(spk()) })
$('#bar').innerHTML = [1, 2, 3, 4, 5].map(d => `<div><small>string ${d}</small><span>&nbsp;</span></div>`).join('') + '<div><small>hooks</small><span>0</span></div>'
const slotsEl = [...document.querySelectorAll('#bar div')]
let said = ''
function say(t){ said = t; $('#say').textContent = t }
function draw(){ slotsEl.forEach((d, i) => { d.lastChild.textContent = i == 5 ? `${lit.filter(d => d).length}/${lit.length}` : S[i]?.lit ? S[i].got.length || '–' : ' '; d.classList.toggle('now', i < 5 && !over && i == S.filter(r => r.lit).length) }) }

// mouse: click once to look around, then click throws. Without the capture, and on touch: drag looks, a press that stays put throws where it is
const HOLD = .3, turn = (dx, dy, k) => { me.yaw -= dx*k; me.pitch = clamp(me.pitch - dy*k, -1.2, 1.35) }
const inBar = y => y > Hh - 64, inStick = (x, y) => x < Math.min(170, W*.42) && y > Hh - 250
let ptrs = new Map
canvas.addEventListener('contextmenu', e => { e.preventDefault(); wind = null })
canvas.addEventListener('pointerdown', e => {
  snd.on(); if (e.button) return
  if (over == 'lost') return goTo(H, true)
  if (e.pointerType == 'mouse' && !locked && !noLock) return capture()
  if (locked){ wind = {t: now_, x: 0, y: 0}; return }
  canvas.setPointerCapture(e.pointerId); let q = {x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mode: e.pointerType != 'mouse' && inStick(e.clientX, e.clientY) ? 'walk' : 'press'}; ptrs.set(e.pointerId, q)
  if (q.mode == 'press') wind = {t: now_, id: e.pointerId, x: q.x/W*2 - 1, y: 1 - q.y/Hh*2}
})
async function capture(){
  try { await canvas.requestPointerLock() } catch (e){ if (!wasLocked){ noLock = true; tell() } }
}
let wasLocked = false
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement == canvas; if (locked) wasLocked = true; wind = null; for (let k in keys) keys[k] = 0; if (!fly && !over && col == H) tell() })
document.addEventListener('pointerlockerror', () => { if (!wasLocked) noLock = true, tell() })
document.addEventListener('mousemove', e => { if (locked && Math.abs(e.movementX) < 300) turn(e.movementX, e.movementY, .0021) })
document.addEventListener('mouseup', e => { if (locked && !e.button) loose() })
canvas.addEventListener('pointermove', e => {
  mouse = locked ? null : [e.clientX/W*2 - 1, 1 - e.clientY/Hh*2]
  let q = ptrs.get(e.pointerId); if (!q) return
  let dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY
  if (q.mode == 'walk'){ let x = (q.x - q.x0)/44, y = (q.y - q.y0)/44, l = Math.max(1, Math.hypot(x, y)); stick[0] = x/l; stick[1] = y/l }
  else if (q.mode == 'look') turn(dx, dy, -.0042)
  else if (wind?.id == e.pointerId && now_ - wind.t > HOLD) wind.x = q.x/W*2 - 1, wind.y = 1 - q.y/Hh*2      // held still first: now the finger moves the aim
  else if (Math.hypot(q.x - q.x0, q.y - q.y0) > 9){ q.mode = 'look'; if (wind?.id == e.pointerId) wind = null }
})
const lift = e => { let q = ptrs.get(e.pointerId); if (!q) return; ptrs.delete(e.pointerId); if (q.mode == 'walk') stick[0] = stick[1] = 0; else if (wind?.id == e.pointerId){ if (e.type == 'pointerup' && !inBar(q.y)) loose(); wind = null } }
canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift)
function loose(){ if (!wind) return; let w = wind; wind = null; if (fly || over || col != H) return; place(); fire(aim(w.x, w.y, now_ - w.t > HOLD)) }
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; keys[e.code] = 1; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code == 'KeyR') goTo(H, true); if (e.code == 'KeyN' || e.code == 'Enter' && over == 'won') next(); if (e.code == 'Escape') wind = null })
addEventListener('keyup', e => keys[e.code] = 0); addEventListener('blur', () => { for (let k in keys) keys[k] = 0; wind = null })

// ---- the picture
const cam = new THREE.PerspectiveCamera(62, 1, .2, 6000), aimC = $('#aim'), aimX = aimC.getContext('2d')
function resize(){ W = innerWidth; Hh = innerHeight; let d = Math.min(2, devicePixelRatio || 1); aimC.width = W*d; aimC.height = Hh*d; aimX.setTransform(d, 0, 0, d, 0, 0) }
const tmp = V(0, 0, 0), toScreen = p => { let q = tmp.set(...p).applyMatrix4(cam.matrixWorldInverse); if (q.z > -.3) return null; q.applyMatrix4(cam.projectionMatrix); return [(q.x + 1)*W/2, (1 - q.y)*Hh/2] }
function place(){
  cam.aspect = W/Hh; cam.fov = W < Hh ? 74 : 62; cam.position.set(me.x, (gh ? floorY(me.x, me.z) : look.height(me.x, me.z)) + EYE + Math.sin(me.bob)*.05, me.z); cam.rotation.set(me.pitch, me.yaw, 0, 'YXZ'); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
const mm = new THREE.Matrix4, qa = new THREE.Quaternion, upV = V(0, 1, 0), dv = V(0, 0, 0), sv = V(1, 1, 1), col3 = new THREE.Color, GREEN = new THREE.Color('#1c3d27'), ee = new THREE.Euler, tint = {}
const mix = (c, k) => tint[c + k] ||= '#' + new THREE.Color(c).convertLinearToSRGB().multiplyScalar(k).getHexString(THREE.LinearSRGBColorSpace)
const inHand = {p: new Float64Array(N*3)}
function holdCoil(){      // the coil in the left hand, the weight swinging from the right
  let w = wind ? Math.min(1, (now_ - wind.t)/.3) : 0, a = wind ? (now_ - wind.t)*11 : 0, narrow = W < Hh ? .55 : 1, put = (i, x, y, z) => { tmp.set(x, y, z).applyMatrix4(cam.matrixWorld); inHand.p.set([tmp.x, tmp.y, tmp.z], i*3) }
  let sway = Math.sin(me.bob)*.02, bx = 1.0*narrow, by = -.82 + sway, bz = -2, ex = bx + Math.sin(a)*.12*w, ey = by - .42 + w*(.42 - Math.cos(a)*.34), ez = bz + Math.sin(a)*.4*w
  for (let i = 0; i < 6; i++) put(i, ex + (bx - ex)*i/5, ey + (by - ey)*i/5, ez + (bz - ez)*i/5)
  let lx = -1.05*narrow, ly = -1.12 + sway; for (let i = 6; i < 16; i++){ let u = (i - 5)/11; put(i, bx + (lx - bx)*u, by + (ly + .3 - by)*u - Math.sin(u*Math.PI)*.35, bz) }
  for (let i = 16; i < N; i++){ let b = i*.62, d = .3 + .035*Math.sin(i*1.9); put(i, lx + Math.sin(b)*d*.75, ly + Math.cos(b)*d, bz + .1*Math.sin(i*2.7)) }
}
function layout(){
  let nw = 0, nb = 0, glow = [], t = now_
  let line = (x, y, z, X, Y, Z, r = .016) => { if (nw >= MAXS) return; dv.set(X - x, Y - y, Z - z); let l = dv.length() || 1e-6; qa.setFromUnitVectors(upV, dv.divideScalar(l)); mm.compose(tmp.set((x + X)/2, (y + Y)/2, (z + Z)/2), qa, sv.set(r, l, r)); cord.setMatrixAt(nw, mm); cord.setColorAt(nw++, GREEN) }
  let all = [...kept, ...S].filter(r => Math.abs(houses[r.house].x - me.x) < 120)
  if (!fly && !over && col == H){ holdCoil(); inHand.c = S.length % 5; all.push(inHand) }
  all.forEach((r, n) => {
    let p = r.p, cols = COLS[r.c], held = r == inHand, k1 = held ? .25 : .5
    for (let i = 0, n = r.head || N; i < n; i++){      // what is still in the coil while it flies isn't drawn, nor what passes right by your eye
      let k = i*3; if (!held && (p[k] - cam.position.x)**2 + (p[k + 1] - cam.position.y)**2 + (p[k + 2] - cam.position.z)**2 < 2.2) continue
      if (i) line(p[k - 3], p[k - 2], p[k - 1], p[k], p[k + 1], p[k + 2], held ? .007 : .016)
      if (i % 2 == 0 || nb >= MAXS/2) continue
      let j = i >> 1, c = cols[j % cols.length], on = r.lit?.[i] && t > r.born + (N - i)*.006
      mm.makeRotationFromEuler(ee.set(Math.sin(j*7.1)*.4, 0, Math.sin(j*3.7)*.4)); if (held) mm.scale(sv.setScalar(.5)); mm.setPosition(p[k], p[k + 1] - .04, p[k + 2]); sock.setMatrixAt(nb, mm); mm.setPosition(p[k], p[k + 1] - (held ? .06 : .08), p[k + 2]); glass.setMatrixAt(nb, mm); glass.setColorAt(nb++, col3.set(c))
      if (on) glow.push([p[k], p[k + 1] - .16, p[k + 2], c, .07]); else if (!r.lit) glow.push([p[k], p[k + 1] - (held ? .1 : .16), p[k + 2], mix(c, k1), held ? .014 : .045])
    }
    let m = bagAt(n); m.visible = true; m.position.set(p[0], p[1], p[2]); m.scale.setScalar(held ? .55 : 1)
  })
  for (let n = all.length; n < bags.length; n++) bags[n].visible = false
  spots.forEach((s, j) => glow.push([...s, lit[j] ? '#fff0d0' : '#ffb030', lit[j] ? .16 : .12]))
  cord.count = nw; sock.count = glass.count = nb; for (let m of [cord, sock, glass]){ m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
  look.bulbs(glow, {moving: true})
}
// drawn over the picture: hooks still to get, the way the weight will fly, where it lands, how the string will lie
function marks(){
  let g = aimX, line = (ps, f) => { g.beginPath(); let on = false; for (let p of ps){ let q = toScreen(p); if (q) on ? g.lineTo(...q) : g.moveTo(...q); on = !!q } g[f || 'stroke']() }
  g.clearRect(0, 0, W, Hh); g.lineJoin = 'round'
  let will = ahead?.done && plan && !fly ? caught(ahead.r) : []
  spots.forEach((s, j) => {
    if (lit[j]) return
    let q = toScreen(s); if (!q || q[0] < 0 || q[0] > W){      // off to the side: an arrow at that edge
      let c = Math.cos(me.yaw), n = Math.sin(me.yaw), right = (s[0] - me.x)*c - (s[2] - me.z)*n > 0, x = right ? W - 12 : 12, d = right ? -9 : 9, y = Hh*.45; g.fillStyle = '#ffc040'; g.globalAlpha = .9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + d, y - 9); g.lineTo(x + d, y + 9); g.fill(); g.globalAlpha = 1; return
    }
    let l = Math.hypot(s[0] - me.x, s[2] - me.z), r = clamp(420/l, 11, 26) + (will.includes(j) ? 0 : 1.5*Math.sin(now_*4)), on = will.includes(j)
    g.lineWidth = on ? 4 : 2; g.strokeStyle = '#000'; g.globalAlpha = .5; g.beginPath(); g.arc(q[0], q[1], r + 2, 0, 7); g.stroke(); g.globalAlpha = 1; g.strokeStyle = on ? '#fff' : '#ffc040'; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.stroke()
  })
  if (plan && !fly && !over){
    let bad = plan.far || !plan.hit, c = bad ? '#ff6a4a' : '#fff', P = plan
    if (ahead?.done){ let p = ahead.r.p, a = []; for (let i = 0; i < N; i++) a.push([p[i*3], p[i*3 + 1], p[i*3 + 2]]); g.setLineDash([5, 5]); g.lineWidth = 2; g.strokeStyle = '#ffd48a'; g.globalAlpha = .75; line(a); g.setLineDash([]) }
    g.fillStyle = c; let n = Math.min(40, Math.ceil(P.T/.035)); for (let i = 2; i < n; i++){ let q = toScreen([0, 1, 2].map(k => pathAt(P, P.T*i/n, k))); if (!q) continue; g.globalAlpha = .35 + .6*i/n; g.beginPath(); g.arc(...q, 2, 0, 7); g.fill() }
    let e = P.end, m = V(...P.n), u = Math.abs(m.y) > .9 ? V(1, 0, 0) : V(0, 1, 0).cross(m).normalize(), w = m.clone().cross(u).normalize(); u = w.clone().cross(m)
    let ring = d => Array.from({length: 25}, (_, i) => { let a = i/24*Math.PI*2; return [0, 1, 2].map(k => e[k] + (u.getComponent(k)*Math.cos(a) + w.getComponent(k)*Math.sin(a))*d + P.n[k]*.05) })
    g.globalAlpha = .9; g.strokeStyle = c; g.lineWidth = 2.5; line(ring(.75)); g.globalAlpha = .28; line(ring(.75), 'fill'); g.globalAlpha = 1
    if (bad && P.want && !P.past){ let q = toScreen(P.want); if (q){ g.lineWidth = 2; g.beginPath(); g.moveTo(q[0] - 7, q[1] - 7); g.lineTo(q[0] + 7, q[1] + 7); g.moveTo(q[0] + 7, q[1] - 7); g.lineTo(q[0] - 7, q[1] + 7); g.stroke() } }
  }
  if (locked || autoAim){ g.globalAlpha = 1; g.fillStyle = '#000'; g.fillRect(W/2 - 2.5, Hh/2 - 2.5, 5, 5); g.fillStyle = '#fff'; g.fillRect(W/2 - 1.5, Hh/2 - 1.5, 3, 3) }
  if (coarse){ let q = [...ptrs.values()].find(q => q.mode == 'walk'), x = q ? q.x0 : 78, y = q ? q.y0 : Hh - 132; g.globalAlpha = q ? .6 : .35; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 44, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + stick[0]*32, y + stick[1]*32, 15, 0, 7); g.fill() }
  g.globalAlpha = 1
}
let autoAim = false
function simulate(dt){
  clock = Math.min(clock + dt, .05); clinks = 0; let t0 = performance.now(), n = 0, r = fly, end = false
  while (clock >= DT && !end){ clock -= DT; step(r); n++; end = done(r) }
  if (!n) return
  let ms = performance.now() - t0; perf.ms += ms; perf.n++; perf.max = Math.max(perf.max, ms); perf.steps = (perf.steps || 0) + n
  if (clinks && now_ - (r.clink || 0) > .045) r.clink = now_, snd.clink()
  let c = caught(r).length; if (c > (r.c0 || 0)) r.c0 = c, snd.hook()
  if (end) settle(r)
}
let last = performance.now()
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last)/1000); last = now; now_ += dt
  if (col == H) walk(dt)
  place()
  if (fly) simulate(dt)
  plan = null
  if (col == H && !fly && !over){ let at = wind ? [wind.x, wind.y] : locked || autoAim ? [0, 0] : noLock && mouse && !coarse ? mouse : null; if (at) plan = aim(...at, wind && now_ - wind.t > HOLD) }
  lookAhead(5)
  let r = S.at(-1), key = [H, col, S.length, kept.length, me.x, me.z, me.yaw, me.pitch, over, wind ? now_ : '', lit.join(), fly || now_ < (r?.born || 0) + .8 ? now_ : ''].join(), moved = key != drawn
  if (moved && gh) layout(); drawn = key; marks()
  look.frame(cam, moved)
}
look.bright(1.6)
addEventListener('resize', resize); resize(); draw(); goTo(START); requestAnimationFrame(frame)
window.__fling = {get S(){ return S }, get H(){ return H }, get col(){ return col }, get fly(){ return fly }, get lit(){ return lit }, get spots(){ return spots }, set spots(d){ spots = d; lit = d.map(() => false) }, get said(){ return said }, get plan(){ return plan }, get ahead(){ return ahead }, get locked(){ return locked }, get over(){ return over }, set auto(v){ autoAim = v }, perf, me, houses, runs, look, cam, floorY: (x, z) => floorY(x, z), goTo, toScreen, hand, crosses, free, aim, solve, place, newRope, step, done, caught, dist, ray, sees, fire, tris: () => [T, tk, nT, Q, nQ], V, endOf}
