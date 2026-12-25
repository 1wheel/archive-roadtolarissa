import {THREE, houses, runs, lights, groundY, view, meshes, setDpr, START, V, clamp, canvas, $, renderer, dpr, scene, cam, PCOL, XW, uX, frontRT, groundRT, splatG, splatM, splatScene, flat, sP, sC, sD, uTime, uOn, moon, sky, snow, bulbG, bulbM, bP, bC, bD, wireG, wP, swept, sweptAt, SW, SWF} from './fling-scene.js?1'
import {Geo, K, C} from './street.js?5'

// ---- what the string can hit: triangles of the house and its neighbors, branches as capsules, in 1 ft cells. Units are feet.
const R = .16, NX = 100, NY = 56, NZ = 90, box = {x: 0, y: 0, z: -48}
const SNOWY = 1, WOOD = 2, BARK = 3, LEAF = 4, STONE = 5, LEDGE = 6, GROUND = 7
const MU = [0, .2, .55, .8, 1, .8, 1.4, .9]      // bulbs and sockets drag more than bare cord; snow barely holds
let T, tk, nT, Q, qk, nQ, cs, cl, ledge, gh, col = -1
function buildCollider(h){
  box.x = Math.round(houses[h].x) - NX/2; box.y = Math.floor(groundY(houses[h].x, 20)) - 5
  let tris = [], kinds = [], caps = [], inside = (a, b, c, k, lo, n) => a[k] < lo && b[k] < lo && c[k] < lo || a[k] > lo + n && b[k] > lo + n && c[k] > lo + n
  let add = g => {
    let p = g.attributes.position.array, ks = g.attributes.aK.array, E = g.attributes.aE?.array, ix = g.index?.array, n = ix ? ix.length : p.length/3, at = i => { let k = ix ? ix[i] : i; return [p[k*3], p[k*3 + 1], p[k*3 + 2], k] }
    for (let i = 0; i < n; i += 3){
      let a = at(i), kd = Math.round(ks[a[3]*3]); if (kd == 11) continue
      if (kd == 5 && !ix){     // a branch: walk round the tube's faces to get its two ends and thickness
        let A = [0, 0, 0], B = [0, 0, 0], m = 0, j = i, first = a
        for (;; j += 6){
          let q = at(j), b = at(j + 5); m++; for (let k = 0; k < 3; k++) A[k] += q[k], B[k] += b[k]
          let nx = at(j + 1); if (m > 2 && Math.hypot(nx[0] - first[0], nx[1] - first[1], nx[2] - first[2]) < 1e-4 || m > 10) break
        }
        i = j + 3; A = A.map(d => d/m); B = B.map(d => d/m); let b0 = at(j + 5)
        if (!inside(A, B, B, 0, box.x, NX) && !inside(A, B, B, 1, box.y, NY) && !inside(A, B, B, 2, box.z, NZ)) caps.push([...A, ...B, Math.hypot(first[0] - A[0], first[1] - A[1], first[2] - A[2]), Math.hypot(b0[0] - B[0], b0[1] - B[1], b0[2] - B[2])])
        continue
      }
      let b = at(i + 1), c = at(i + 2); if (inside(a, b, c, 0, box.x, NX) || inside(a, b, c, 1, box.y, NY) || inside(a, b, c, 2, box.z, NZ)) continue
      let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2], x = uy*vz - uz*vy, y = uz*vx - ux*vz, z = ux*vy - uy*vx, l = Math.hypot(x, y, z); if (l < 1e-6) continue
      tris.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], x/l, y/l, z/l)
      kinds.push(kd == 9 ? LEAF : kd == 5 ? BARK : Math.abs(y/l) > .5 && (kd == 4 || kd == 8 || E && E[a[3]] > .4) ? SNOWY : kd == 3 || kd == 6 ? STONE : WOOD)
    }
  }
  for (let i = h - 1; i <= h + 1; i++) if (meshes.houses[i]) add(meshes.houses[i])
  meshes.plants.forEach(add)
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
  gh = new Float32Array((NX*2 + 1)*(NZ*2 + 1)); for (let j = 0; j <= NZ*2; j++) for (let i = 0; i <= NX*2; i++) gh[j*(NX*2 + 1) + i] = groundY(box.x + i/2, box.z + j/2)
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

// ---- the string: two 25 ft sets plugged together, as 101 points half a foot apart, with a 1 lb throw bag on the first
const N = 101, L = .5, DT = 1/600, G = 32.2, BAG = 160, MAXD = .15
const newRope = () => ({p: new Float64Array(N*3), q: new Float64Array(N*3), con: new Uint8Array(N), ct: new Float32Array(N), t: 0, still: 0, mark: new Float64Array(N*3), hits: 0})
const w0 = 1/BAG
function coil(r, x, z){       // laid in loops on the snow beside the pole
  for (let i = 0; i < N; i++){ let a = i*.62, rr = .8 + .12*Math.sin(i*1.7), px = x + .9 + Math.sin(a)*rr, pz = z + .2 + Math.cos(a)*rr*.8; r.p.set([px, floorY(px, pz) + R + .02 + (N - i)*.004, pz], i*3) }
  r.q.set(r.p); r.con.fill(0); r.t = 0; r.still = 0; r.hits = 0
}
function launch(r, at, v){ r.p.set([at.x, at.y, at.z], 0)
  // the first few feet lead up from the coil to the bag
  let n = 11; for (let i = 1; i < n; i++) for (let k = 0; k < 3; k++) r.p[i*3 + k] = r.p[k] + (r.p[n*3 + k] - r.p[k])*i/n
  r.q.set(r.p); r.q[0] -= v.x*DT; r.q[1] -= v.y*DT; r.q[2] -= v.z*DT }
let slid = null, clinks = 0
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
  if (slid && om == SNOWY && t*(1 - s) > .0012) slid(p[k], p[k + 1], p[k + 2], onx*0 + tx/t, tz/t)
}

// ---- snow scraped off where a string slides, and the bits that fall
const clumps = {n: 0, p: new Float32Array(400*3), v: new Float32Array(400*3)}, clG = new THREE.BufferGeometry(); clG.setAttribute('position', new THREE.BufferAttribute(clumps.p, 3)); clumps.p.fill(-99)
const clM = new THREE.Points(clG, new THREE.ShaderMaterial({uniforms: {k: snow.material.uniforms.k}, transparent: true, depthWrite: false,
  vertexShader: 'uniform float k; void main(){ vec4 q = viewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*q; gl_PointSize = max(1.5, k*.13/-q.z); }', fragmentShader: 'void main(){ if (length(gl_PointCoord - .5) > .5) discard; gl_FragColor = vec4(.5, .56, .7, .85); }'})); clM.frustumCulled = false; scene.add(clM)
function scrape(x, y, z, tx, tz){
  if (y < 7) return
  let u = Math.floor((x - sweptAt.value.x)/SWF*SW), v = Math.floor((z - sweptAt.value.y)/SWF*SW), D = swept.image.data; if (u < 1 || v < 1 || u > SW - 2 || v > SW - 2) return
  let c = v*SW + u, fresh = D[c] < 120; D[c] = Math.min(255, D[c] + 40); for (let o of [-1, 1, SW, -SW]) D[c + o] = Math.min(190, D[c + o] + 14); swept.needsUpdate = true
  if (fresh && Math.random() < .3){ let i = clumps.n++ % 400; clumps.p.set([x, y, z], i*3); clumps.v.set([tx*2 + Math.random() - .5, .5 + Math.random(), tz*2 + 1.5 + Math.random()], i*3) }
}
function fall(dt){
  let P = clumps.p, U = clumps.v
  for (let i = 0; i < 400; i++){ let k = i*3; if (P[k + 1] < -50) continue; U[k + 1] -= G*dt; for (let j = 0; j < 3; j++) P[k + j] += U[k + j]*dt; if (P[k + 1] < floorY(P[k], P[k + 2])) P[k + 1] = -99 }
  clG.attributes.position.needsUpdate = true
}

// ---- the launcher: a throw-line slingshot on a pole, the kind tree crews use
let SZ = 31      // how far out from the houses the pole stands
const gear = new Geo(0), ink = C('#24272b')
gear.tube(V(0, 0, 0), V(0, 4.6, 0), .055, .055, ink, K.paint, 8); for (let s of [-1, 1]) gear.tube(V(0, 4.6, 0), V(s*.42, 5.1, 0), .045, .04, ink, K.paint, 7), gear.tube(V(s*.42, 5.1, 0), V(s*.42, 6, 0), .04, .035, ink, K.paint, 7)
const matOf = (() => { let m; scene.traverse(d => { if (d.isMesh && d.geometry == meshes.plants[0]) m = d.material }); return m })()
const pole = new THREE.Mesh(gear.done(), matOf); pole.castShadow = true; scene.add(pole)
const bagG = new Geo(0); bagG.ball(V(0, 0, 0), V(.13, .2, .13), C('#c8602a'), K.paint, 10); const bagGeo = bagG.done()
const bags = [], bagAt = i => bags[i] ||= (() => { let m = new THREE.Mesh(bagGeo, matOf); scene.add(m); return m })()

// ---- play
let H = START, S = [], score = [], fly = null, pull = null, over = false, W = 1, Hh = 1, said = '', perf = {ms: 0, n: 0, max: 0}, clock = 0
const best = (() => { try { return JSON.parse(localStorage['christmas-lights-fling'] || '{}') } catch (e){ return {} } })()
let standX = houses[H].x      // the pole stands wherever you press on the snow
const hand = () => V(standX, floorY(standX, SZ) + 5.7, SZ)
// no standing inside a tree, a hedge or the lamp post: step aside to the nearest clear spot
const clearAt = (x, z) => { if (col != H) return true; for (let h of [1, 2.5, 5.7]) for (let a = -.9; a < 2.2; a += .3) for (let b = -.9; b < 1.6; b += .3) if (push(x + a, floorY(x + a, z + b) + h, z + b)) return false; return true }
function stand(x, z = SZ){
  let x0 = clamp(x, houses[H].x - 24, houses[H].x + 24); standX = x0; SZ = clamp(z, 14, 32.5)
  for (let d = 0; d < 12; d += .5){ let s = [d, -d].find(d => clearAt(x0 + d, SZ)); if (s != null){ standX = x0 + s; break } }
  pole.position.set(standX, groundY(standX, SZ) - .1, SZ); renderer.shadowMap.needsUpdate = true }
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
  let r = newRope(); r.house = H; r.c = [2, 0, 3, 5, 1][S.length % 5]; coil(r, standX, SZ); launch(r, pouch(a), a.dir.clone().multiplyScalar(a.v)); r.mark.set(r.p); r.lit = null; S.push(r); fly = r; clock = 0; snd.sling(a.pw); draw()
}
const NAMES = {roof: 'roof', chimney: 'chimney', tree: 'tree', porch: 'porch'}
function settle(r){
  let up = 0, got = new Set; r.lit = new Uint8Array(N); r.born = uTime.value
  for (let i = 0; i < N; i++){
    let k = i*3, y = r.p[k + 1]; if (y - floorY(r.p[k], r.p[k + 2]) < .8) continue
    r.lit[i] = 1; if (i % 2) up++
    let m = r.t - r.ct[i] < .5 ? r.con[i] : 0, ground = floorY(houses[H].x, 10)
    if (m == BARK || m == LEAF) got.add('tree'); else if (m == STONE && y - ground > 23) got.add('chimney'); else if (m && m != GROUND && r.p[k + 2] > houses[H].f - 14 && y - ground > 5 && y - ground < 17) got.add('porch'); else if (m == SNOWY || m == LEDGE) got.add('roof')
  }
  r.got = [...got]; let s = up + got.size*10; score.push(s); fly = null
  say(up ? `${up} ft up` + (got.size ? `, ${[...got].map(d => NAMES[d]).join(' + ')} +${got.size*10}` : '') : 'All on the ground'); if (up) snd.power()
  if (S.length == 5){ over = true; let t = score.reduce((a, b) => a + b, 0), old = best[H] || 0; best[H] = Math.max(old, t); try { localStorage['christmas-lights-fling'] = JSON.stringify(best) } catch (e){} say(said + `\nHouse total ${t} ft${old ? t > old ? ', your best yet' : `, best ${old}` : ''}`); nextB.classList.add('go') }
  draw()
}
function goTo(h, wipe){
  H = h; col = -1; if (wipe) for (let i = kept.length; i--;) if (kept[i].house == H) kept.splice(i, 1); if (!wipe) kept.push(...S.filter(r => r.lit)); S = []; score = []; fly = pull = null; over = false; arc = []
  view.x = houses[H].x; stand(view.x, 31); swept.image.data.fill(0); swept.needsUpdate = true; sweptAt.value.set(view.x - 32, -48, SWF, 0); renderer.shadowMap.needsUpdate = true; nextB.classList.remove('go'); say('Press on the snow to stand there, pull back, let go'); draw()
}
const kept = []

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

canvas.addEventListener('pointerdown', e => { snd.on(); if (fly || over || pull || col != H) return; canvas.setPointerCapture(e.pointerId); let q = snowAt(e.clientX, e.clientY); if (q) stand(q.x, q.z); pull = {id: e.pointerId, x: e.clientX, y: e.clientY, a: aimOf(0, 0)} })
canvas.addEventListener('pointermove', e => { if (pull?.id != e.pointerId) return; pull.a = aimOf(e.clientX - pull.x, Math.max(0, e.clientY - pull.y)); pull.d = true })
const up = e => { if (pull?.id != e.pointerId) return; let a = pull.a; pull = null; arc = []; if (e.type == 'pointerup' && a.pw > .08) fire(a) }
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)

// ---- aim dots
const arcG = new THREE.BufferGeometry(), arcP = new THREE.BufferAttribute(new Float32Array(60), 3); arcG.setAttribute('position', arcP)
const arcM = new THREE.Points(arcG, new THREE.PointsMaterial({color: '#fff', size: 4, sizeAttenuation: false, transparent: true, opacity: .75, depthTest: false})); arcM.frustumCulled = false; arcM.renderOrder = 8; scene.add(arcM)

function resize(){ W = innerWidth; Hh = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, Hh, false); bulbM.uniforms.pxr.value = dpr }
const tmp = V(0, 0, 0), toScreen = p => { let q = tmp.copy(p).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*Hh/2] }
function place(){
  let vh = Math.max(50, 40*Hh/W), D = vh/2/Math.tan(14*Math.PI/180), g = groundY(view.x, 32), ey = g + 8 + D*.09; view.w = vh*W/Hh
  cam.aspect = W/Hh; cam.fov = 28; cam.near = 5; cam.position.set(view.x, ey, 5 + D); cam.lookAt(view.x, ey, 0); cam.updateProjectionMatrix()
  let m = cam.projectionMatrix.elements, foot = (g - ey)*m[5]/(5 + D - 32); m[9] = foot + 1 - 2*(W < Hh ? 150 : 84)/Hh
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld()
  let cx = Math.round(view.x/25)*25; uX.value = cx - XW/2; if (moon.target.position.x != cx){ moon.target.position.x = cx; moon.position.x = cx - 70; moon.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true }
  let U = snow.material.uniforms; U.k.value = Hh*dpr*.5*m[5]; U.box.value.set(view.w*1.35 + 10, Math.max(50, vh*1.2), 60); U.mid.value.set(view.x, 14, 30); sky.position.x = view.x*.94; sky.material.uniforms.asp.value = W/Hh
}
function snowAt(x, y){      // the spot of front yard under the pointer, if that's what is there
  let o = cam.position, d = V(x/W*2 - 1, 1 - y/Hh*2, .5).unproject(cam).sub(o).normalize(), g = floorY(view.x, 24), p
  for (let i = 0; i < 3; i++){ let t = (g - o.y)/d.y; if (t < 0) return; p = o.clone().addScaledVector(d, t); if (p.z < 11 || p.z > 60) return; g = floorY(p.x, Math.min(p.z, 34)) }
  return p
}
function layout(){
  let nb = 0, nw = 0, ns = 0, P = bP.array, A = bC.array, D = bD.array, Wi = wP.array, t = uTime.value
  let line = (x, y, z, X, Y, Z) => { Wi.set([x, y, z, X, Y, Z], nw++*6) }
  let splat = (x, y, z, c, pow, r, i, born) => { sP.array.set([x, y, z], ns*3); sC.array.set([c.r*pow, c.g*pow, c.b*pow], ns*3); sD.array.set([r, i, 0, born], ns++*4) }
  for (let l of lights) if (Math.abs(l.p.x - view.x) < 220) splat(l.p.x, l.p.y, l.p.z, l.col, l.power*(l.h < 0 ? 1 : uOn.value[l.h]), l.r, 0, -100)
  let all = [...kept, ...S].filter(r => Math.abs(houses[r.house].x - view.x) < 120), rest = null
  if (!fly && !over && col == H){ rest = ghost; coil(ghost, standX, SZ); let b = pull ? pouch(pull.a) : hand().add(V(0, -.6, .15)); launch(ghost, b, V(0, 0, 0)); ghost.c = [2, 0, 3, 5, 1][S.length % 5]; ghost.lit = null; all.push(ghost) }
  all.forEach((r, n) => {
    let p = r.p, cols = PCOL[r.c]
    for (let i = 0; i < N; i++){
      let k = i*3; if (i) line(p[k - 3], p[k - 2], p[k - 1], p[k], p[k + 1], p[k + 2])
      if (i % 2 == 0) continue
      let j = i >> 1, c = cols[j % cols.length], on = r.lit?.[i], born = on ? r.born + (N - i)*.006 : -100, dim = on ? 1 : r.lit ? .1 : .3
      P.set([p[k], p[k + 1] - .1, p[k + 2]], nb*3); A.set([c.r*dim, c.g*dim, c.b*dim], nb*3); D.set([.72, j, 8, born], nb*4); nb++
      if (on && j % 2 == 0) splat(p[k], p[k + 1] - .1, p[k + 2] + .2, c, .8, 5.5, j, born)
    }
    let m = bagAt(n); m.visible = true; m.position.set(p[0], p[1], p[2])
  })
  for (let n = all.length; n < bags.length; n++) bags[n].visible = false
  if (rest){ let x = standX, y = pole.position.y + 6, b = rest.p; line(x - .42, y, SZ, b[0], b[1], b[2]); line(x + .42, y, SZ, b[0], b[1], b[2]) } else { let x = standX, y = pole.position.y + 6; line(x - .42, y, SZ, x, y - .9, SZ + .1); line(x + .42, y, SZ, x, y - .9, SZ + .1) }
  bulbG.instanceCount = nb; wireG.setDrawRange(0, nw*2); splatG.instanceCount = ns
  for (let [a, n] of [[bP, nb*3], [bC, nb*3], [bD, nb*4], [wP, nw*6], [sP, ns*3], [sC, ns*3], [sD, ns*4]]){ a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true }
}
function simulate(dt){
  clock = Math.min(clock + dt, .05); slid = scrape; clinks = 0; let t0 = performance.now(), n = 0, r = fly
  while (clock >= DT){ clock -= DT; step(r, true); n++ }
  slid = null; if (!n) return
  let ms = performance.now() - t0; perf.ms += ms; perf.n++; perf.max = Math.max(perf.max, ms); perf.steps = (perf.steps || 0) + n
  if (clinks && uTime.value - (r.clink || 0) > .045) r.clink = uTime.value, snd.clink()
  if (r.t - r.still > .4){ let m = 0; for (let i = 0; i < N*3; i += 3) m = Math.max(m, Math.hypot(r.p[i] - r.mark[i], r.p[i + 1] - r.mark[i + 1], r.p[i + 2] - r.mark[i + 2])); r.mark.set(r.p); r.still = r.t; if (r.t > 1.4 && m < (r.t > 3 ? .3 : .12) || r.t > 7) settle(r) }
}
let last = performance.now(), tick = 0, slow = 0, frames = 0
function frame(now){
  requestAnimationFrame(frame); let raw = (now - last)/1000, dt = Math.min(.05, raw); last = now; uTime.value += dt; tick++
  if (raw < .5 && dpr > 1.2){ frames++; slow += raw > .03; if (frames > 90){ if (slow > 50) setDpr(Math.max(1.2, dpr*.75)), resize(); frames = slow = 0 } }
  if (col != H && meshes.houses[H] && (H < 1 || meshes.houses[H - 1]) && (H > houses.length - 2 || meshes.houses[H + 1])) buildCollider(H), stand(standX)
  if (fly) simulate(dt)
  if (gh) fall(dt)
  for (let i = 0; i < houses.length; i++) uOn.value[i] = i == H ? 1 : .2
  if (pull?.d) preview(), pull.d = false
  arc.forEach((p, i) => arcP.setXYZ(i, p.x, p.y, p.z)); arcP.needsUpdate = true; arcG.setDrawRange(0, arc.length)
  place(); if (gh) layout()
  if (tick % 2){ splatM.uniforms.ground.value = 0; renderer.setRenderTarget(frontRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(splatScene, flat); splatM.uniforms.ground.value = 1; renderer.setRenderTarget(groundRT); renderer.clear(); renderer.render(splatScene, flat); renderer.setRenderTarget(null) }
  renderer.render(scene, cam)
}
addEventListener('resize', resize); resize(); goTo(START); requestAnimationFrame(frame)
window.__fling = {get S(){ return S }, get H(){ return H }, get col(){ return col }, get fly(){ return fly }, get score(){ return score }, get said(){ return said }, perf, houses, floorY: (x, z) => floorY(x, z), goTo, toScreen, hand, stand, crosses, get cap(){ return [nT, nQ, cl.length] }}
