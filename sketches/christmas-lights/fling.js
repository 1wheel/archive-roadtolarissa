import {THREE, houses, runs, START, canvas, look, V3 as V, solidHouses, solidPlants} from './fling-scene.js?2'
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
  col = h; stand(standX); say(said0)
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

// ---- the string: two 25 ft sets plugged together, as 101 points half a foot apart, with a 1 lb throw bag on the first
const N = 101, L = .5, DT = 1/600, G = 32.2, BAG = 160, MAXD = .15
const newRope = () => ({p: new Float64Array(N*3), q: new Float64Array(N*3), con: new Uint8Array(N), ct: new Float32Array(N), t: 0, still: 0, mark: new Float64Array(N*3), hits: 0})
const w0 = 1/BAG
function coil(r, x, z){       // laid in loops on the grass beside the pole
  for (let i = 0; i < N; i++){ let a = i*.62, rr = .8 + .12*Math.sin(i*1.7), px = x + .9 + Math.sin(a)*rr, pz = z + .2 + Math.cos(a)*rr*.8; r.p.set([px, floorY(px, pz) + R + .02 + (N - i)*.004, pz], i*3) }
  r.q.set(r.p); r.con.fill(0); r.t = 0; r.still = 0; r.hits = 0
}
function launch(r, at, v){ r.p.set([at.x, at.y, at.z], 0)
  // the first few feet lead up from the coil to the bag
  let n = 11; for (let i = 1; i < n; i++) for (let k = 0; k < 3; k++) r.p[i*3 + k] = r.p[k] + (r.p[n*3 + k] - r.p[k])*i/n
  r.q.set(r.p); r.q[0] -= v.x*DT; r.q[1] -= v.y*DT; r.q[2] -= v.z*DT }
let clinks = 0
function step(r, solid, dt = DT){
  let p = r.p, q = r.q, damp = 1 - (r.t > 4 ? 3 : r.t > 2.5 ? 1 : .12)*dt, g = G*dt*dt
  for (let i = 0; i < N; i++){
    let k = i*3, d = i ? damp : 1, x = p[k], y = p[k + 1], z = p[k + 2]
    p[k] += (x - q[k])*d; p[k + 1] += (y - q[k + 1])*d - g; p[k + 2] += (z - q[k + 2])*d; q[k] = x; q[k + 1] = y; q[k + 2] = z
  }
  for (let it = 0; it < 4; it++) for (let e = 0; e < N - 1; e++){
    let i = it & 1 ? N - 2 - e : e, a = i*3, b = a + 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l2 = dx*dx + dy*dy + dz*dz; if (l2 <= L*L) continue
    let l = Math.sqrt(l2), wa = i ? 1 : w0, s = (l - L)/l/(wa + 1); p[a] += dx*s*wa; p[a + 1] += dy*s*wa; p[a + 2] += dz*s*wa; p[b] -= dx*s; p[b + 1] -= dy*s; p[b + 2] -= dz*s
  }
  // a cord with bulbs on it doesn't fold flat
  for (let i = 0; i < N - 2; i++){ let a = i*3, b = a + 6, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.sqrt(dx*dx + dy*dy + dz*dz), m = L*1.2; if (l < m && l > 1e-6){ let s = (l - m)/l*.02, wa = i ? 1 : w0; p[a] += dx*s*wa; p[a + 1] += dy*s*wa; p[a + 2] += dz*s*wa; p[b] -= dx*s; p[b + 1] -= dy*s; p[b + 2] -= dz*s } }
  if (solid) for (let i = 0; i < N - 1; i++){     // halfway points, so thin rails and twigs can't slip between
    let a = i*3, b = a + 3; if (push((p[a] + p[b])/2, (p[a + 1] + p[b + 1])/2, (p[a + 2] + p[b + 2])/2)){
      p[a] += ox*(i ? 1 : w0*2); p[a + 1] += oy*(i ? 1 : w0*2); p[a + 2] += oz*(i ? 1 : w0*2); p[b] += ox; p[b + 1] += oy; p[b + 2] += oz
      rub(r, i, ox, oy, oz); rub(r, i + 1, ox, oy, oz)
    }
  }
  for (let i = 0; i < N; i++){
    let k = i*3
    if (solid){
      let dx = p[k] - q[k], dy = p[k + 1] - q[k + 1], dz = p[k + 2] - q[k + 2], l = Math.sqrt(dx*dx + dy*dy + dz*dz); if (l > MAXD){ let s = MAXD/l; p[k] = q[k] + dx*s; p[k + 1] = q[k + 1] + dy*s; p[k + 2] = q[k + 2] + dz*s }
      for (let n = 0; n < 2 && push(p[k], p[k + 1], p[k + 2]); n++){
        if (r.t - r.ct[i] > .15 && l/dt > 4) clinks++
        p[k] += ox; p[k + 1] += oy; p[k + 2] += oz; r.con[i] = om; r.ct[i] = r.t; if (!n) rub(r, i, ox, oy, oz)
      }
      if (crosses(q[k], q[k + 1], q[k + 2], p[k], p[k + 1], p[k + 2])) p[k] = q[k], p[k + 1] = q[k + 1], p[k + 2] = q[k + 2]
    }
    let y = floorY(p[k], p[k + 2]) + R*.6
    if (p[k + 1] < y){ let d = y - p[k + 1]; p[k + 1] = y; r.con[i] = GROUND; r.ct[i] = r.t; om = GROUND; onx = onz = 0; ony = 1; rub(r, i, 0, d, 0) }
  }
  r.t += dt
}
function rub(r, i, a, b, c){
  let p = r.p, q = r.q, k = i*3, dx = p[k] - q[k], dy = p[k + 1] - q[k + 1], dz = p[k + 2] - q[k + 2], n = dx*onx + dy*ony + dz*onz, tx = dx - n*onx, ty = dy - n*ony, tz = dz - n*onz, t = Math.sqrt(tx*tx + ty*ty + tz*tz); if (t < 1e-9) return
  let s = Math.min(1, MU[om]*(i ? 1 : 3)*Math.sqrt(a*a + b*b + c*c)/t); p[k] -= tx*s; p[k + 1] -= ty*s; p[k + 2] -= tz*s
}

// ---- the launcher: a throw-line slingshot on a pole, the kind tree crews use
let SZ = 31      // how far out from the houses the pole stands
const gear = new Geo(0), ink = C('#24272b')
gear.tube(V(0, 0, 0), V(0, 4.6, 0), .055, .055, ink, K.paint, 8); for (let s of [-1, 1]) gear.tube(V(0, 4.6, 0), V(s*.42, 5.1, 0), .045, .04, ink, K.paint, 7), gear.tube(V(s*.42, 5.1, 0), V(s*.42, 6, 0), .04, .035, ink, K.paint, 7)
const gearM = new THREE.MeshBasicMaterial({vertexColors: true}), pole = new THREE.Mesh(gear.done(), gearM); look.scene.add(pole)
const bagG = new Geo(0); bagG.ball(V(0, 0, 0), V(.13, .2, .13), C('#e0702c'), K.paint, 10); const bagGeo = bagG.done()
const bags = [], bagAt = i => bags[i] ||= (() => { let m = new THREE.Mesh(bagGeo, gearM); look.scene.add(m); return m })()
// cord, sockets and C9 glass at their real size
const MAXS = 9000, inst = (g, color, n) => { let m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({color}), n); m.frustumCulled = false; m.count = 0; look.scene.add(m); return m }
const cordG = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), sockG = new THREE.CylinderGeometry(.027, .032, .09, 7), glassG = new THREE.LatheGeometry([[0, 0], [.028, -.005], [.042, -.045], [.046, -.075], [.036, -.12], [.018, -.155], [0, -.17]].map(p => new THREE.Vector2(...p)), 8)
const cord = inst(cordG, '#fff', MAXS), sock = inst(sockG, '#1d3a28', MAXS/2), glass = inst(glassG, '#fff', MAXS/2)

// ---- play
let now_ = 0, H = START, S = [], score = [], fly = null, pull = null, over = false, W = 1, Hh = 1, said = '', perf = {ms: 0, n: 0, max: 0}, clock = 0
const best = (() => { try { return JSON.parse(localStorage['christmas-lights-fling'] || '{}') } catch (e){ return {} } })()
let standX = houses[H].x      // the pole stands wherever you press on the lawn
const hand = () => V(standX, floorY(standX, SZ) + 5.7, SZ)
// no standing inside a tree, a hedge or the lamp post: step aside to the nearest clear spot
const clearAt = (x, z) => { if (col != H) return true; for (let h of [1, 2.5, 5.7]) for (let a = -.9; a < 2.2; a += .3) for (let b = -.9; b < 1.6; b += .3) if (push(x + a, floorY(x + a, z + b) + h, z + b)) return false; return true }
function stand(x, z = SZ){
  let x0 = clamp(x, houses[H].x - 24, houses[H].x + 24); standX = x0; SZ = clamp(z, 14, 32.5)
  for (let d = 0; d < 12; d += .5){ let s = [d, -d].find(d => clearAt(x0 + d, SZ)); if (s != null){ standX = x0 + s; break } }
  pole.position.set(standX, look.height(standX, SZ) - .1, SZ) }
function aimOf(dx, dy){ let r = Math.min(230, Hh*.3), pw = clamp(Math.hypot(dx, dy)/r, 0, 1), az = clamp(-dx/r, -1, 1)*.95, v = 36 + 52*pw, el = 1.02; return {pw, dir: V(Math.sin(az)*Math.cos(el), Math.sin(el), -Math.cos(az)*Math.cos(el)), v} }
const pouch = a => hand().addScaledVector(a.dir, -2.6*a.pw)
const ghost = newRope()
let arc = []
function preview(){
  arc = []; let a = pull.a; if (a.pw < .08) return
  coil(ghost, standX, SZ); launch(ghost, pouch(a), a.dir.clone().multiplyScalar(a.v))
  for (let i = 0; i < 540; i++){ step(ghost, false); if (i % 30 == 29) arc.push(V(ghost.p[0], ghost.p[1], ghost.p[2])) }
}
function fire(a){
  let r = newRope(); r.house = H; r.c = S.length % 5; coil(r, standX, SZ); launch(r, pouch(a), a.dir.clone().multiplyScalar(a.v)); r.mark.set(r.p); r.lit = null; S.push(r); fly = r; clock = 0; snd.sling(a.pw); draw()
}
const NAMES = {roof: 'roof', chimney: 'chimney', tree: 'tree', porch: 'porch'}
function settle(r){
  let up = 0, got = new Set; r.lit = new Uint8Array(N); r.born = now_
  for (let i = 0; i < N; i++){
    let k = i*3, y = r.p[k + 1]; if (y - floorY(r.p[k], r.p[k + 2]) < .8) continue
    r.lit[i] = 1; if (i % 2) up++
    let m = r.t - r.ct[i] < .5 ? r.con[i] : 0, ground = floorY(houses[H].x, 10)
    if (m == BARK || m == LEAF) got.add('tree'); else if (m == STONE && y - ground > 23) got.add('chimney'); else if (m && m != GROUND && r.p[k + 2] > houses[H].f - 14 && y - ground > 5 && y - ground < 17) got.add('porch'); else if (m == SHINGLE || m == LEDGE) got.add('roof')
  }
  r.got = [...got]; let s = up + got.size*10; score.push(s); fly = null
  say(up ? `${up} ft up` + (got.size ? `, ${[...got].map(d => NAMES[d]).join(' + ')} +${got.size*10}` : '') : 'All on the ground'); if (up) snd.power()
  if (S.length == 5){ over = true; let t = score.reduce((a, b) => a + b, 0), old = best[H] || 0; best[H] = Math.max(old, t); try { localStorage['christmas-lights-fling'] = JSON.stringify(best) } catch (e){} say(said + `\nHouse total ${t} ft${old ? t > old ? ', your best yet' : `, best ${old}` : ''}`); nextB.classList.add('go') }
  draw()
}
function goTo(h, wipe){
  H = h; col = -1; if (wipe) for (let i = kept.length; i--;) if (kept[i].house == H) kept.splice(i, 1); if (!wipe) kept.push(...S.filter(r => r.lit)); S = []; score = []; fly = pull = null; over = false; arc = []
  view.x = houses[H].x; standX = view.x; SZ = 31; pole.position.set(standX, look.height(standX, SZ) - .1, SZ); buildCollider(H); drawn = ''; nextB.classList.remove('go'); say('Loading'); draw()
}
const kept = [], view = {x: 0}, said0 = 'Press on the lawn to stand there, pull back, let go'; let drawn = ''

// ---- sounds: all under half a second
let ac, out, muted = false; try { muted = !!localStorage['christmas-lights-fling-mute'] } catch (e){}
const snd = {
  on(){ if (ac) return ac.state != 'running' && ac.resume(); let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination) },
  tone(f0, f1, vol, d, type = 'sine', at = 0){ if (!ac || muted) return; let t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + .02) },
  sling(p){ this.tone(190 + p*60, 70, .6, .16, 'triangle'); this.tone(900, 200, .15, .05, 'square') },
  clink(){ let f = 2300 + Math.random()*1900; this.tone(f, f*.97, .09, .05); this.tone(f*1.52, f*1.5, .05, .03) },
  power(){ this.tone(160, 90, .5, .07, 'square'); this.tone(120, 120, .12, .3, 'triangle', .04) }
}

// ---- controls
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${d}</svg>`, SPK = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>'
const btn = (label, d, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = svg(d); b.onclick = () => { snd.on(); f(b); b.blur() }; $('#top').append(b); return b }
btn('start this house again', '<path d="M5 12a7 7 0 107-7H7M10 2L7 5l3 3"/>', () => goTo(H, true))
const nextB = btn('next house', '<path d="M4 12h15M13 6l6 6-6 6"/>', () => goTo((H + 1) % houses.length))
const spk = () => SPK + (muted ? '<path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>')
btn('sound', spk(), b => { muted = !muted; try { localStorage['christmas-lights-fling-mute'] = muted ? 1 : '' } catch (e){} b.innerHTML = svg(spk()) })
$('#bar').innerHTML = [1, 2, 3, 4, 5].map(d => `<div><small>${d}</small><span>&nbsp;</span></div>`).join('') + '<div><small>total ft</small><span>0</span></div>'
const slotsEl = [...document.querySelectorAll('#bar div')]
function say(t){ said = t; $('#say').textContent = t }
function draw(){ slotsEl.forEach((d, i) => { d.lastChild.textContent = i == 5 ? score.reduce((a, b) => a + b, 0) : score[i] ?? ' '; d.classList.toggle('now', i < 5 && i == score.length) }) }

canvas.addEventListener('pointerdown', e => { snd.on(); if (fly || over || pull || col != H) return; canvas.setPointerCapture(e.pointerId); let q = groundAt(e.clientX, e.clientY); if (q) stand(q.x, q.z); pull = {id: e.pointerId, x: e.clientX, y: e.clientY, a: aimOf(0, 0)} })
canvas.addEventListener('pointermove', e => { if (pull?.id != e.pointerId) return; pull.a = aimOf(e.clientX - pull.x, Math.max(0, e.clientY - pull.y)); pull.d = true })
const up = e => { if (pull?.id != e.pointerId) return; let a = pull.a; pull = null; arc = []; if (e.type == 'pointerup' && a.pw > .08) fire(a) }
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)

// ---- the picture
const cam = new THREE.PerspectiveCamera(50, 1, .3, 6000), aimC = $('#aim'), aimX = aimC.getContext('2d')
function resize(){ W = innerWidth; Hh = innerHeight; let d = Math.min(2, devicePixelRatio || 1); aimC.width = W*d; aimC.height = Hh*d; aimX.setTransform(d, 0, 0, d, 0, 0) }
const tmp = V(0, 0, 0), toScreen = p => { let q = tmp.copy(p).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*Hh/2] }
function place(){      // standing in the road: from the pole's foot to a little over the chimney, and the house from side to side
  let z = 64, y = look.height(view.x, 50) + 8, lo = Math.atan2(y - look.height(view.x, 31), z - 31) + .03, hi = Math.atan2(34 - (y - look.height(view.x, 10)), z + 6), bar = (W < Hh ? 90 : 68)/Hh, top = 60/Hh
  let v = (lo + hi)/(1 - bar - top), wide = 2*Math.atan(20/(z - 2)*Hh/W); v = Math.max(v, Math.min(1.5, wide))
  cam.aspect = W/Hh; cam.fov = v*180/Math.PI; cam.position.set(view.x, y, z); cam.rotation.set(v*(.5 - bar) - lo, 0, 0); if (W < Hh) cam.rotation.x = v*.27 - lo; cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
function groundAt(x, y){      // the spot of lawn under the pointer, if that's what is there
  let o = cam.position, d = V(x/W*2 - 1, 1 - y/Hh*2, .5).unproject(cam).sub(o).normalize(), g = floorY(view.x, 24), p
  for (let i = 0; i < 3; i++){ let t = (g - o.y)/d.y; if (t < 0) return; p = o.clone().addScaledVector(d, t); if (p.z < 11 || p.z > 60) return; g = floorY(p.x, Math.min(p.z, 34)) }
  return p
}
const mm = new THREE.Matrix4, qa = new THREE.Quaternion, upV = V(0, 1, 0), dv = V(0, 0, 0), sv = V(1, 1, 1), col3 = new THREE.Color, GREEN = new THREE.Color('#1c3d27'), BAND = new THREE.Color('#a88a5c'), ee = new THREE.Euler
let tint = {}
const mix = (c, k) => tint[c + k] ||= '#' + new THREE.Color(c).convertLinearToSRGB().multiplyScalar(k).getHexString(THREE.LinearSRGBColorSpace)
function layout(){
  let nw = 0, nb = 0, glow = [], t = now_
  let line = (x, y, z, X, Y, Z, r = .016, c = GREEN) => { if (nw >= MAXS) return; dv.set(X - x, Y - y, Z - z); let l = dv.length() || 1e-6; qa.setFromUnitVectors(upV, dv.divideScalar(l)); mm.compose(tmp.set((x + X)/2, (y + Y)/2, (z + Z)/2), qa, sv.set(r, l, r)); cord.setMatrixAt(nw, mm); cord.setColorAt(nw++, c) }
  let all = [...kept, ...S].filter(r => Math.abs(houses[r.house].x - view.x) < 120), rest = null
  if (!fly && !over && col == H){ rest = ghost; coil(ghost, standX, SZ); launch(ghost, pull ? pouch(pull.a) : hand().add(V(0, -.6, .15)), V(0, 0, 0)); ghost.c = S.length % 5; ghost.lit = null; all.push(ghost) }
  all.forEach((r, n) => {
    let p = r.p, cols = COLS[r.c]
    for (let i = 0; i < N; i++){
      let k = i*3; if (i) line(p[k - 3], p[k - 2], p[k - 1], p[k], p[k + 1], p[k + 2])
      if (i % 2 == 0 || nb >= MAXS/2) continue
      let j = i >> 1, c = cols[j % cols.length], on = r.lit?.[i] && t > r.born + (N - i)*.006
      mm.makeRotationFromEuler(ee.set(Math.sin(j*7.1)*.4, 0, Math.sin(j*3.7)*.4)); mm.setPosition(p[k], p[k + 1] - .04, p[k + 2]); sock.setMatrixAt(nb, mm); mm.setPosition(p[k], p[k + 1] - .08, p[k + 2]); glass.setMatrixAt(nb, mm); glass.setColorAt(nb++, col3.set(c))
      if (on) glow.push([p[k], p[k + 1] - .16, p[k + 2], c, .07]); else if (!r.lit) glow.push([p[k], p[k + 1] - .16, p[k + 2], mix(c, .5), .045])
    }
    let m = bagAt(n); m.visible = true; m.position.set(p[0], p[1], p[2])
  })
  for (let n = all.length; n < bags.length; n++) bags[n].visible = false
  let x = standX, y = pole.position.y + 6, b = rest ? rest.p : [x, y - .9, SZ + .1]; for (let s of [-.42, .42]) line(x + s, y, SZ, b[0], b[1], b[2], .02, BAND)
  cord.count = nw; sock.count = glass.count = nb; for (let m of [cord, sock, glass]){ m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true }
  look.bulbs(glow)
}
function simulate(dt){
  clock = Math.min(clock + dt, .05); clinks = 0; let t0 = performance.now(), n = 0, r = fly
  while (clock >= DT){ clock -= DT; step(r, true); n++ }
  if (!n) return
  let ms = performance.now() - t0; perf.ms += ms; perf.n++; perf.max = Math.max(perf.max, ms); perf.steps = (perf.steps || 0) + n
  if (clinks && now_ - (r.clink || 0) > .045) r.clink = now_, snd.clink()
  if (r.t - r.still > .4){ let m = 0; for (let i = 0; i < N*3; i += 3) m = Math.max(m, Math.hypot(r.p[i] - r.mark[i], r.p[i + 1] - r.mark[i + 1], r.p[i + 2] - r.mark[i + 2])); r.mark.set(r.p); r.still = r.t; if (r.t > 1.4 && m < (r.t > 3 ? .3 : .12) || r.t > 7) settle(r) }
}
let last = performance.now()
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last)/1000); last = now; now_ += dt
  if (fly) simulate(dt)
  if (pull?.d) preview()
  let r = S.at(-1), key = [H, col, S.length, kept.length, standX, SZ, pull ? pull.a.pw + '' + pull.a.dir.x : '', over, r?.lit ? now_ < r.born + .8 : '', fly || now_ < (r?.born || 0) + .8 ? now_ : ''].join(), moved = key != drawn
  place(); if (moved && gh) layout(); drawn = key
  if (pull?.d || arc.length || wasArc){ aimX.clearRect(0, 0, W, Hh); aimX.fillStyle = '#fff'; arc.forEach((p, i) => { let [x, y] = toScreen(p); aimX.globalAlpha = .9 - i*.035; aimX.beginPath(); aimX.arc(x, y, 2, 0, 7); aimX.fill() }) } wasArc = arc.length; if (pull) pull.d = false
  look.frame(cam, moved)
}
let wasArc = 0
addEventListener('resize', resize); resize(); goTo(START); requestAnimationFrame(frame)
window.__fling = {get S(){ return S }, get H(){ return H }, get col(){ return col }, get fly(){ return fly }, get score(){ return score }, get said(){ return said }, perf, houses, look, cam, floorY: (x, z) => floorY(x, z), goTo, toScreen, hand, stand, crosses, get cap(){ return [nT, nQ, cl.length] }}
