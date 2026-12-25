// Knot: a heap of tangled lights on a real front walk. Pull the strings apart; each one that comes free gets hung.
import * as THREE from './three.module.min.js'
import {loadStreet, runs, houses} from './street.js?5'
import {openLook} from './street-look.js?3'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), $ = s => document.querySelector(s), Q0 = new URLSearchParams(location.search)
const canvas = $('#c'), cam = new THREE.PerspectiveCamera(46, 1, .3, 6000), LEVELS = [[2, 1], [2, 2], [3, 3], [3, 5], [4, 5], [4, 7]]
const mask = (await loadStreet('e')).mask.getContext('2d').getImageData(0, 0, 1280, 160).data, HOUSES = [19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 18, 17, 16, 15].filter(i => runs.some(r => r.h == i && r.name == 'gutter'))
const LIFT = +Q0.get('lift') || .07
let level = Math.max(0, (+Q0.get('house') || 1) - 1)

// ---- the street around one house (the only place the street comes in)
const spot = {x: 0, z: 13}
function goTo(i){      // the middle of the front walk: the paved strip nearest the front of the house
  spot.z = 13; let x = Math.round(houses[i].x), best = 0, on = dx => mask[((spot.z + 60)*1280 + x + dx + 640)*4 + 1] > 110
  for (let dx = -14, a = null; dx <= 14; dx++){ if (on(dx) && a == null) a = dx; if (!on(dx) && a != null){ let m = (a + dx)/2; if (!best || Math.abs(m) < Math.abs(best)) best = m || .01; a = null } }
  spot.x = x + best; spot.z = i == 19 ? 17.5 : 13      // a hedge crowds the walk at the first one
}
goTo(HOUSES[level % HOUSES.length])
const look = await openLook(canvas, {side: 'e', at: [spot.x, 5.5, spot.z + 7]}).catch(e => { $('#hint').textContent = e.message; $('#hint').classList.add('on'); throw e })
const paved = (x, z) => mask[((Math.floor(z) + 60)*1280 + Math.floor(x) + 640)*4 + 1]/255, walkway = (x, z) => { x -= .5; z -= .5; let i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j; return (paved(i, j)*(1 - u) + paved(i + 1, j)*u)*(1 - v) + (paved(i, j + 1)*(1 - u) + paved(i + 1, j + 1)*u)*v }
const groundY = (x, z) => look.height(x, z) + .05 + LIFT*Math.min(1, walkway(x, z)*1.6)   // the paving stands proud of the surveyed ground


// ---- rope: every string is a chain of nodes; every pair of nearby segments keeps the side it was on, so nothing passes through
const SEG = .5, NODES = 49, EVERY = 3, WIRE = .1, BULB_R = .22, SUB = 12, H0 = 1/60/SUB, GRAV = 85, VMAX = 34, PULL = 3500
function makeSim(ns, seed){
  let n = ns*NODES, X = new Float64Array(n*3), P = new Float64Array(n*3), U = new Float64Array(n*3)
  let R = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296 }
  let S = {n, ns, X, U, R, gone: new Array(ns).fill(false), holds: [], wall: 99, pairs: [], tick: 0, clack: 0, leaks: 0}
  let old = new Map, cell = new Map
  const sid = i => i/NODES | 0, isBulb = i => i % NODES % EVERY == 1
  S.isBulb = isBulb
  // closest points of segments i and j; writes s, t, dx, dy, dz, d
  let s = 0, t = 0, dx = 0, dy = 0, dz = 0, d = 0
  function close(i, j){
    let a = i*3, b = a + 3, c = j*3, e = c + 3
    let ux = X[b] - X[a], uy = X[b + 1] - X[a + 1], uz = X[b + 2] - X[a + 2], vx = X[e] - X[c], vy = X[e + 1] - X[c + 1], vz = X[e + 2] - X[c + 2]
    let wx = X[a] - X[c], wy = X[a + 1] - X[c + 1], wz = X[a + 2] - X[c + 2]
    let A = ux*ux + uy*uy + uz*uz + 1e-9, B = ux*vx + uy*vy + uz*vz, E = vx*vx + vy*vy + vz*vz + 1e-9, C = ux*wx + uy*wy + uz*wz, F = vx*wx + vy*wy + vz*wz, D = A*E - B*B
    s = D > 1e-6*A*E ? Math.min(1, Math.max(0, (B*F - C*E)/D)) : .5
    t = (B*s + F)/E
    if (t < 0){ t = 0; s = Math.min(1, Math.max(0, -C/A)) } else if (t > 1){ t = 1; s = Math.min(1, Math.max(0, (B - C)/A)) }
    dx = wx + ux*s - vx*t; dy = wy + uy*s - vy*t; dz = wz + uz*s - vz*t; d = Math.sqrt(dx*dx + dy*dy + dz*dz)
  }
  const rad = (i, s) => { let r = WIRE; if (isBulb(i)) r = Math.max(r, WIRE + (BULB_R - WIRE)*(1 - s*1.5)); if (isBulb(i + 1)) r = Math.max(r, WIRE + (BULB_R - WIRE)*(1 - (1 - s)*1.5)); return r }
  function broad(){
    cell.clear(); let next = [], now = new Map, C = 1.5
    for (let i = 0; i < n - 1; i++){
      if (i % NODES == NODES - 1 || S.gone[sid(i)]) continue
      let mx = Math.floor((X[i*3] + X[i*3 + 3])/2/C), mz = Math.floor((X[i*3 + 2] + X[i*3 + 5])/2/C)
      for (let gx = mx - 1; gx <= mx + 1; gx++) for (let gz = mz - 1; gz <= mz + 1; gz++){
        let q = cell.get(gx*4096 + gz); if (!q) continue
        for (let j of q){
          if (i - j < 4 && sid(i) == sid(j)) continue
          if (Math.abs(X[i*3 + 1] - X[j*3 + 1]) > 1.9) continue
          close(i, j); if (d > .95) continue
          let k = i*4096 + j, p = old.get(k)
          if (!p){ let m = d > 1e-6 ? 1/d : 0; p = {i, j, x: m ? dx*m : 0, y: m ? dy*m : 1, z: dz*m, hit: 0, nap: 0} }
          now.set(k, p); next.push(p)
        }
      }
      let k = mx*4096 + mz, q = cell.get(k); q ? q.push(i) : cell.set(k, [i])
    }
    for (let [k, p] of old) if (p.flip && !now.has(k)) S.leaks++
    old = now; S.pairs = next
  }
  function sub(){
    let h = H0, g = GRAV*h
    for (let i = 0; i < n; i++){
      if (S.gone[sid(i)]) continue
      let a = i*3; U[a + 1] -= g
    }
    for (let q of S.holds){
      let a = q.i*3, fx = (q.x - X[a])*3000, fy = (q.y - X[a + 1])*3000, fz = (q.z - X[a + 2])*3000, f = Math.hypot(fx, fy, fz), m = f > PULL ? PULL/f : 1
      q.lag = Math.hypot(q.x - X[a], q.z - X[a + 2])
      U[a] += (fx*m - U[a]*70)*h; U[a + 1] += (fy*m - U[a + 1]*70)*h; U[a + 2] += (fz*m - U[a + 2]*70)*h
    }
    for (let i = 0; i < n; i++){
      if (S.gone[sid(i)]) continue
      let a = i*3, v = Math.hypot(U[a], U[a + 1], U[a + 2]), m = v > VMAX ? VMAX/v : 1
      for (let k = a; k < a + 3; k++){ P[k] = X[k]; X[k] += U[k]*m*h }
    }
    for (let it = 0; it < 2; it++){
      for (let q = 0; q < ns; q++){
        if (S.gone[q]) continue
        for (let z = 0, up = S.tick & 1; z < NODES - 1; z++){
          let a = (q*NODES + (up ? NODES - 2 - z : z))*3, b = a + 3, x = X[b] - X[a], y = X[b + 1] - X[a + 1], w = X[b + 2] - X[a + 2], l = Math.sqrt(x*x + y*y + w*w) + 1e-9, c = (l - SEG)/l*.5
          X[a] += x*c; X[a + 1] += y*c; X[a + 2] += w*c; X[b] -= x*c; X[b + 1] -= y*c; X[b + 2] -= w*c
        }
        // a wire has some spring: it doesn't fold flat
        if (!it) for (let z = 0; z < NODES - 2; z++){
          let a = (q*NODES + z)*3, b = a + 6, x = X[b] - X[a], y = X[b + 1] - X[a + 1], w = X[b + 2] - X[a + 2], l = Math.sqrt(x*x + y*y + w*w) + 1e-9
          if (l < SEG*1.88){ let c = (l - SEG*1.88)/l*.12; X[a] += x*c; X[a + 1] += y*c; X[a + 2] += w*c; X[b] -= x*c; X[b + 1] -= y*c; X[b + 2] -= w*c }
        }
      }
      for (let p of S.pairs){
        // too far apart to meet for the next few steps
        if (p.nap > 0){ if (it) p.nap--; continue }
        close(p.i, p.j); let r = rad(p.i, s) + rad(p.j, t), m = d > 1e-7 ? 1/d : 0, nx = dx*m, ny = dy*m, nz = dz*m, e = d
        if (!m) nx = p.x, ny = p.y, nz = p.z
        if (d < r && nx*p.x + ny*p.y + nz*p.z < 0) nx = -nx, ny = -ny, nz = -nz, e = -d, p.flip = 1; else p.flip = 0
        p.x = nx; p.y = ny; p.z = nz
        if (e >= r){ p.hit = 0; if (it && e > r + .1) p.nap = Math.min(3, (e - r)/.1 | 0); continue }
        let a = p.i*3, b = a + 3, c = p.j*3, f = c + 3, s1 = 1 - s, t1 = 1 - t, W = s1*s1 + s*s + t1*t1 + t*t, L = Math.min(.12, r - e)/W
        // friction along the touching wires
        let rx = s1*(X[a] - P[a]) + s*(X[b] - P[b]) - t1*(X[c] - P[c]) - t*(X[f] - P[f]), ry = s1*(X[a+1] - P[a+1]) + s*(X[b+1] - P[b+1]) - t1*(X[c+1] - P[c+1]) - t*(X[f+1] - P[f+1]), rz = s1*(X[a+2] - P[a+2]) + s*(X[b+2] - P[b+2]) - t1*(X[c+2] - P[c+2]) - t*(X[f+2] - P[f+2])
        let rn = rx*nx + ry*ny + rz*nz; rx -= rn*nx; ry -= rn*ny; rz -= rn*nz
        let rl = Math.sqrt(rx*rx + ry*ry + rz*rz), mu = rl > 1e-9 ? Math.min(1/W, .1*L/rl) : 0
        if (!p.hit){ p.hit = 1; S.clack = Math.max(S.clack, Math.abs(rn)/h) }
        let qx = nx*L - rx*mu, qy = ny*L - ry*mu, qz = nz*L - rz*mu
        X[a] += qx*s1; X[a+1] += qy*s1; X[a+2] += qz*s1; X[b] += qx*s; X[b+1] += qy*s; X[b+2] += qz*s
        X[c] -= qx*t1; X[c+1] -= qy*t1; X[c+2] -= qz*t1; X[f] -= qx*t; X[f+1] -= qy*t; X[f+2] -= qz*t
      }
    }
    let damp = 1 - 1.6*h
    for (let i = 0; i < n; i++){
      if (S.gone[sid(i)]) continue
      let a = i*3, r = isBulb(i) ? BULB_R : WIRE, low = X[a + 1] < r + .02
      if (X[a + 1] < r) X[a + 1] = r
      if (S.wall < 50){ let q = Math.hypot(X[a], X[a + 2]); if (q > S.wall){ let m = Math.max(S.wall/q, 1 - .004); X[a] *= m; X[a + 2] *= m } }
      for (let k = a; k < a + 3; k++) U[k] = (X[k] - P[k])/h*damp
      if (low){ let v = Math.hypot(U[a], U[a + 2]), m = v > 0 ? Math.max(0, 1 - 60*h/v) : 0; U[a] *= m; U[a + 2] *= m; if (U[a + 1] > 0 && U[a + 1] < 1) U[a + 1] = 0 }
    }
    S.tick++
  }
  S.frame = () => { for (let k = 0; k < SUB; k++){ if (k % 4 == 0) broad(); sub() } }
  // crossings seen from above, per string
  S.cross = () => {
    let out = new Array(ns).fill(0)
    for (let i = 0; i < n - 1; i++){
      if (i % NODES == NODES - 1 || S.gone[sid(i)]) continue
      let ax = X[i*3], az = X[i*3 + 2], bx = X[i*3 + 3], bz = X[i*3 + 5]
      for (let j = (sid(i) + 1)*NODES; j < n - 1; j++){
        if (j % NODES == NODES - 1 || S.gone[sid(j)]) continue
        let cx = X[j*3], cz = X[j*3 + 2]; if (Math.abs(cx - ax) > 1.1 || Math.abs(cz - az) > 1.1) continue
        let ex = X[j*3 + 3], ez = X[j*3 + 5], o = (px, pz, qx, qz, rx, rz) => (qx - px)*(rz - pz) - (qz - pz)*(rx - px)
        if (o(ax, az, bx, bz, cx, cz)*o(ax, az, bx, bz, ex, ez) < 0 && o(cx, cz, ex, ez, ax, az)*o(cx, cz, ex, ez, bx, bz) < 0) out[sid(i)]++, out[sid(j)]++
      }
    }
    return out
  }
  // strings start side by side, then get dragged over and under each other with the same moves you have to undo them with
  for (let q = 0; q < ns; q++) for (let z = 0; z < NODES; z++){
    let a = (q*NODES + z)*3; X[a] = (z - (NODES - 1)/2)*SEG*.9; X[a + 1] = .4; X[a + 2] = (q - (ns - 1)/2)*1.9 + .5*Math.sin(z*.75 + q)
  }
  S.tangle = function*(moves){
    let pos = i => [X[i*3], X[i*3 + 2]]
    function* carry(hold, x, z, y, v = 26){
      for (let k = 0; k < 90; k++){
        let ex = x - hold.x, ez = z - hold.z, l = Math.hypot(ex, ez), st = v/60; hold.y += Math.max(-.12, Math.min(.12, y - hold.y))
        if (l < st){ if (Math.abs(hold.y - y) < .13) return; S.frame(); yield; continue }
        hold.x += ex/l*st; hold.z += ez/l*st; S.frame(); yield
      }
    }
    const grab = (i, y) => { let h = {i, x: X[i*3], z: X[i*3 + 2], y}; S.holds.push(h); return h }, drop = h => S.holds.splice(S.holds.indexOf(h), 1)
    for (let m = 0; m < moves; m++){
      S.wall = Math.max(4.4 + ns*.35, 10 - m*1.8)
      let a = m % ns, b = (a + 1 + Math.floor(R()*(ns - 1))) % ns, end = R() < .5 ? 0 : NODES - 1, i = a*NODES + end, j = b*NODES + 5 + Math.floor(R()*(NODES - 10))
      // lift their wire, put our end under it, then bring it back over the top
      let hb = grab(j, 2.6); yield* carry(hb, hb.x, hb.z, 2.6)
      let ha = grab(i, 1); let [jx, jz] = pos(j), dir = Math.atan2(jz - ha.z, jx - ha.x), x2 = jx + Math.cos(dir)*2.4, z2 = jz + Math.sin(dir)*2.4
      yield* carry(ha, jx - Math.cos(dir)*1.5, jz - Math.sin(dir)*1.5, 1.6); yield* carry(ha, x2, z2, .3); drop(hb)
      for (let k = 0; k < 18; k++){ S.frame(); yield }
      let side = R() < .5 ? 1 : -1
      yield* carry(ha, x2 + Math.cos(dir + side*1.6)*2, z2 + Math.sin(dir + side*1.6)*2, 2.4); yield* carry(ha, jx - Math.cos(dir)*2, jz - Math.sin(dir)*2, 2.4); drop(ha)
      let c = grab(Math.floor(R()*S.n), 2.4), q = R()*6.28; yield* carry(c, Math.cos(q)*3, Math.sin(q)*3, 2.4); drop(c)
    }
    for (let k = 0; k < 100; k++){ S.wall = Math.max(4.4 + ns*.35, S.wall - .06); S.frame(); yield }
    S.wall = 99
    for (let k = 0; k < 30; k++){ S.frame(); yield }
    S.leaks = 0
  }
  return S
}
// ---- end rope

// ---- the strings as things: twisted green wire, sockets, C9 glass. One sim unit is F feet.
const F = .36, FEET = NODES*SEG*F, MAXN = 4, DIV = 4, SIDES = 7, RINGS = (NODES - 1)*DIV + 1, PER = NODES/EVERY | 0, SR = 4
const HEX = ['#ff2a1c', '#2f6bff', '#ffa01e', '#18d060'], DIM = ['#8a160e', '#1a3a8c', '#8a5610', '#0c7034'], COLS = HEX.map(c => new THREE.Color(c)), DEAD = new THREE.Color('#15171c')
let wC, wC0
const wg = new THREE.BufferGeometry(), NV = MAXN*(RINGS*SIDES + PER*SR*SIDES), wP = new THREE.BufferAttribute(new Float32Array(NV*3), 3)
{
  let ix = [], col = new Float32Array(NV*3), v = 0, tube = r => { for (let i = 0; i < r - 1; i++) for (let k = 0; k < SIDES; k++){ let a = v + i*SIDES + k, b = v + i*SIDES + (k + 1) % SIDES; ix.push(a, b, a + SIDES, b, b + SIDES, a + SIDES) } }
  for (let s = 0; s < MAXN; s++){ tube(RINGS); col.fill(0, v*3, (v + RINGS*SIDES)*3); for (let i = v; i < v + RINGS*SIDES; i++) col.set([.035, .13, .055], i*3); v += RINGS*SIDES; for (let b = 0; b < PER; b++){ tube(SR); for (let i = v; i < v + SR*SIDES; i++) col.set([.022, .085, .037], i*3); v += SR*SIDES } }
  wg.setIndex(ix); wg.setAttribute('position', wP); wC = new THREE.BufferAttribute(col, 3); wg.setAttribute('color', wC); wC0 = col.slice()
}
const wires = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})); look.scene.add(wires); wires.frustumCulled = false
const glassG = new THREE.LatheGeometry([[.001, .215], [.012, .205], [.026, .178], [.041, .135], [.051, .09], [.052, .06], [.044, .03], [.034, 0]].map(d => new THREE.Vector2(...d)), 14)
const glass = new THREE.InstancedMesh(glassG, new THREE.MeshBasicMaterial({side: THREE.DoubleSide}), MAXN*PER), M4 = new THREE.Matrix4, ZERO = new THREE.Matrix4().makeScale(0, 0, 0); glass.frustumCulled = false; for (let i = 0; i < MAXN*PER; i++) glass.setMatrixAt(i, ZERO), glass.setColorAt(i, DEAD); look.scene.add(glass)

// the wire's shadow on the ground, and the shade where one wire lies under another
const shG = new THREE.BufferGeometry(), hP = new THREE.BufferAttribute(new Float32Array(MAXN*(NODES - 1)*18), 3); shG.setAttribute('position', hP)
const shadow = new THREE.Mesh(shG, new THREE.MeshBasicMaterial({color: '#000', transparent: true, opacity: .5, depthWrite: false, side: THREE.DoubleSide})); shadow.frustumCulled = false; look.scene.add(shadow)
const shade = new Float32Array(MAXN*NODES)
function shades(){
  let P = hP.array, v = 0; P.fill(0); shade.fill(1)
  for (let p of S.pairs) if (p.hit && Math.abs(p.y) > .35){ let i = p.y > 0 ? p.j : p.i; shade[i] = shade[i + 1] = .3 }
  for (let s of strs) if (!s.fly) for (let z = 0; z < NODES - 1; z++){
    let a = (s.q*NODES + z)*3, b = a + 3, ax = W3[a], az = W3[a + 2], bx = W3[b], bz = W3[b + 2], l = Math.hypot(bx - ax, bz - az) || 1, up = S.X[a + 1]*F, w = .024*Math.max(0, 1 - up*1.5), nx = -(bz - az)/l*w, nz = (bx - ax)/l*w, o = up*.12
    let ya = groundY(ax, az) + .014, yb = groundY(bx, bz) + .014; ax += o; bx += o; az -= o; bz -= o
    P.set([ax + nx, ya, az + nz, ax - nx, ya, az - nz, bx + nx, yb, bz + nz, bx + nx, yb, bz + nz, ax - nx, ya, az - nz, bx - nx, yb, bz - nz], v); v += 18
  }
  hP.needsUpdate = true
}

// where a string goes on the house: along the porch gutter first, then whatever comes next
function housePath(i){
  let order = ['gutter', 'gable', 'rail'], rs = runs.filter(r => r.h == i && order.includes(r.name)).sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name) || a.hooks[0].p.y - b.hooks[0].p.y), out = []
  for (let r of rs){ let pts = r.hooks.map(h => h.p.clone().add(V(0, .02, .12))); for (let k = 1; k < pts.length; k++){ let a = pts[k - 1], b = pts[k], n = Math.max(1, Math.round(a.distanceTo(b)/.05)); for (let j = 0; j < n; j++){ let u = j/n; out.push(a.clone().lerp(b, u).add(V(0, -.05*4*u*(1 - u), 0))) } } }
  return out
}

// ---- sounds: a few short knocks
let ac, muted = false; try { muted = !!localStorage['knot-mute'] } catch (e){}
function snd(f, vol, dur, type = 'triangle', to = f){ if (!ac || muted) return; let t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur) }
function crack(){ if (!ac || muted) return; let n = ac.sampleRate*.09 | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random()*2 - 1)*Math.pow(1 - i/n, 5); let s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = 1800; g.gain.value = .5; s.connect(f).connect(g).connect(ac.destination); s.start(); snd(3900, .1, .07) }
const wakeSound = () => { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state != 'running') ac.resume() }

// ---- the game
let S = null, mode = 'load', time = 0, broken = 0, cross = [], calm = [], up = 1, upWant = 1, upTill = 0, path = [], hung = 0, strs = [], begun = false, job = null, gen = 0, ticks = 0, idle = 0, still = 0, ms = 0
const W3 = new Float32Array(MAXN*NODES*3), world = (x, y, z, o, k) => { let X = spot.x + x*F, Z = spot.z + z*F; o[k] = X; o[k + 1] = groundY(X, Z) + y*F + .01; o[k + 2] = Z }
async function start(l, seed = Math.random()*1e6 | 0){
  let me = ++gen; level = l; mode = 'load'; S = null; upWant = 1; begun = false; time = broken = hung = 0; hint(''); hud()
  let hi = HOUSES[l % HOUSES.length]; goTo(hi)
  let [ns, mv] = LEVELS[Math.min(l, LEVELS.length - 1)]; path = housePath(hi)
  let sim, tries = 0
  // a heap that already lies apart isn't one
  for (;;){ sim = makeSim(ns, seed + tries*77); for (let i of [0]){ let it = sim.tangle(mv), t = performance.now(); while (!it.next().done) if (performance.now() - t > 14){ await new Promise(r => setTimeout(r)); if (me != gen) return; t = performance.now() } } if (Math.min(...sim.cross()) > 1 || ++tries > 6) break }
  let mx = 0, mz = 0; for (let i = 0; i < sim.n; i++) mx += sim.X[i*3]/sim.n, mz += sim.X[i*3 + 2]/sim.n
  for (let i = 0; i < sim.n; i++) sim.X[i*3] -= mx, sim.X[i*3 + 2] -= mz
  S = sim; idle = 0; S.holds.length = 0; S.clack = 0; cross = S.cross(); calm = cross.map(() => 0)
  strs = Array.from({length: ns}, (_, q) => ({q, dead: new Set, dir: Array.from({length: PER}, () => V(S.R() - .5, S.R() - .2, S.R() - .5).normalize()), lit: 1, fly: null}))
  while (!look.ready){ await new Promise(r => setTimeout(r, 50)); if (me != gen) return } mode = 'play'; upWant = 0; hint('Drag a wire. Get each string clear of the others.'); hud()
}
function free(q){
  let s = strs[q]; if (s.fly) return
  S.gone[q] = true; for (let [id, h] of ptrs) if ((h.i/NODES | 0) == q) letGo(id)
  let n0 = Math.round(hung/.05), from = W3.slice(q*NODES*3, (q + 1)*NODES*3); hung += FEET + .3
  s.fly = {t: 0, from, to: Array.from({length: NODES}, (_, z) => path[Math.min(path.length - 1, n0 + Math.round(z*SEG*F/.05))] || V(0, 0, 0))}; s.lit = 0
  snd(160, .18, .08, 'square', 90)
  upTill = 3.1; upWant = 1; [...ptrs.keys()].forEach(letGo); hint('')
}
function smash(h){
  let q = h.i/NODES | 0, z = h.i % NODES, s = strs[q], b = Array.from({length: PER}, (_, i) => i).filter(i => !s.dead.has(i)).sort((a, b) => Math.abs(a*EVERY + 1 - z) - Math.abs(b*EVERY + 1 - z))[0]
  if (b == null) return; s.dead.add(b); broken++; crack(); hud()
}
function hint(t){ let h = $('#hint'); if (t) h.textContent = t; h.classList.toggle('on', !!t) }
const clock = t => (t/60 | 0) + ':' + String(t % 60 | 0).padStart(2, '0')
$('#left').innerHTML = COLS.slice(0, 4).map(c => `<span><i style='background:#${c.getHexString()}'></i><b style='width:22px'></b></span>`).join('')
const slotsN = [...document.querySelectorAll('#left span')], set = (el, t) => { if (el.textContent != t) el.textContent = t }
function hud(){
  set($('#hs'), level + 1); set($('#tm'), clock(time)); set($('#bk'), broken)
  slotsN.forEach((d, q) => { let on = S && q < S.ns; d.style.visibility = on ? '' : 'hidden'; if (on) set(d.lastChild, S.gone[q] ? '✓' : cross[q]) })
}
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${d}</svg>`, spk = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>'
const btn = (l, i, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = l; b.setAttribute('aria-label', l); b.innerHTML = i; b.onclick = () => { wakeSound(); f(b); b.blur() }; $('#bar').lastElementChild.append(b); return b }
btn('new tangle', svg('<path d="M19 12a7 7 0 11-2-5M17 3v4h-4"/>'), () => start(level))
const mi = () => svg(spk + (muted ? '<path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'))
btn('sound', mi(), b => { muted = !muted; try { localStorage['knot-mute'] = muted ? 1 : '' } catch (e){} b.innerHTML = mi() })

// ---- hands: each pointer holds one spot on a wire, lifted about a foot
let W = 1, H = 1; const ptrs = new Map, tmp = V(0, 0, 0)
function rayAt(x, y, h, o){ let d = V(x/W*2 - 1, 1 - y/H*2, .5).unproject(cam).sub(cam.position); if (d.y > -.02*d.length()) d.y = -.02*d.length(); let k = (h - cam.position.y)/d.y; o.x = (cam.position.x + d.x*k - spot.x)/F; o.z = (cam.position.z + d.z*k - spot.z)/F; let r = Math.hypot(o.x, o.z); if (r > 15) o.x *= 15/r, o.z *= 15/r; return o }
function pick(x, y, R){
  let best = -1, bs = 1e9
  for (let i = 0; i < S.n; i++){ if (S.gone[i/NODES | 0]) continue; tmp.fromArray(W3, i*3); let dist = tmp.distanceTo(cam.position); tmp.project(cam); let d = Math.hypot((tmp.x + 1)*W/2 - x, (1 - tmp.y)*H/2 - y); if (d < R && d + dist*40 < bs) bs = d + dist*40, best = i }
  return best
}
canvas.addEventListener('pointerdown', e => {
  hot = -1
  wakeSound(); if (mode == 'done' && up > .9){ start(level + 1); return }
  if (mode != 'play' || up > .25) return
  let i = pick(e.clientX, e.clientY, e.pointerType == 'mouse' ? 30 : 46); if (i < 0) return
  try { canvas.setPointerCapture(e.pointerId) } catch (er){}
  let h = {i, x: S.X[i*3], y: S.X[i*3 + 1], z: S.X[i*3 + 2], lag: 0, stuck: 0, sx: e.clientX, sy: e.clientY}, p = rayAt(e.clientX, e.clientY, W3[i*3 + 1], {}); h.ox = h.x - p.x; h.oz = h.z - p.z
  ptrs.set(e.pointerId, h); S.holds.push(h); canvas.classList.add('on'); snd(900, .05, .02); begun = true; hint('')
})
let hot = -1
canvas.addEventListener('pointermove', e => { if (e.pointerType == 'mouse' && !ptrs.size && mode == 'play' && up < .25){ let i = pick(e.clientX, e.clientY, 30); hot = i < 0 ? -1 : i/NODES | 0 } let h = ptrs.get(e.pointerId); if (h) h.sx = e.clientX, h.sy = e.clientY })
function letGo(id){ let h = ptrs.get(id); if (!h) return; ptrs.delete(id); S.holds.splice(S.holds.indexOf(h), 1); if (!ptrs.size) canvas.classList.remove('on') }
for (let t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, e => letGo(e.pointerId))

function play(dt){
  ticks++
  for (let [id, h] of ptrs){
    h.y = Math.min(2.7, h.y + .16); let gy = groundY(spot.x + h.x*F, spot.z + h.z*F); rayAt(h.sx, h.sy, gy + h.y*F, h); h.ox *= .93; h.oz *= .93; h.x += h.ox; h.z += h.oz
    let v = Math.hypot(S.U[h.i*3], S.U[h.i*3 + 2]); h.stuck = h.lag > 1.7 && v < 7 ? h.stuck + dt : Math.max(0, h.stuck - dt*2)
    if (h.stuck > .45){ smash(h); letGo(id) }
  }
  let t = performance.now(); if (ptrs.size || S.holds.length) idle = 0
  if (idle < 20){ S.frame(); ms = ms*.95 + (performance.now() - t)*.05; let v = 0; for (let i = 0; i < S.U.length; i++) if (!S.gone[i/3/NODES | 0]) v = Math.max(v, Math.abs(S.U[i])); idle = v < .8 ? idle + 1 : 0 }
  if (S.clack > 9) snd(1900 + Math.random()*1500, Math.min(.06, S.clack*.002), .03); S.clack = 0
  if (ticks % 3 == 0){ cross = S.cross(); for (let q = 0; q < S.ns; q++) if (!S.gone[q]){ calm[q] = cross[q] ? 0 : calm[q] + 1; if (calm[q] > 3 && begun) free(q) } }
}

// ---- drawing the strings
const T = V(0, 0, 0), A = V(0, 0, 0), B = V(0, 0, 0), D = V(0, 0, 0), Q = V(0, 0, 0), ease = u => u*u*(3 - 2*u)
function shape(){
  let P = wP.array, v = 0, pts = []
  for (let i = 0; i < MAXN*PER; i++) glass.setMatrixAt(i, ZERO)
  if (S) shades(), wC.array.set(wC0), wC.needsUpdate = true
  if (S) for (let s of strs){
    let o = s.q*NODES*3, held = !s.fly && (hot == s.q || [...ptrs.values()].some(h => (h.i/NODES | 0) == s.q))      // the string in hand burns brighter
    if (!s.fly) for (let z = 0; z < NODES; z++) world(S.X[o + z*3], S.X[o + z*3 + 1], S.X[o + z*3 + 2], W3, o + z*3)
    else for (let z = 0; z < NODES; z++){ let e = ease(clamp((s.fly.t - .35 - z/NODES*.8)/.9, 0, 1)), a = s.fly.from, k = z*3, b = s.fly.to[z], w = Math.sin(e*Math.PI); W3[o + k] = a[k] + (b.x - a[k])*e; W3[o + k + 1] = a[k + 1] + (b.y - a[k + 1])*e + w*.8; W3[o + k + 2] = a[k + 2] + (b.z - a[k + 2])*e + w*1.6 }
    let g = (z, c) => W3[o + clamp(z, 0, NODES - 1)*3 + c]
    let ring = (x, y, z, r, tw) => { for (let k = 0; k < SIDES; k++){ let q = k/SIDES*Math.PI*2, R = tw == null ? r : r*(.62 + .38*Math.abs(Math.cos(q - tw))), c = Math.cos(q), d = Math.sin(q), nx = A.x*c + B.x*d, ny = A.y*c + B.y*d, nz = A.z*c + B.z*d; P[v] = x + nx*R; P[v + 1] = y + ny*R; P[v + 2] = z + nz*R; v += 3 } }
    A.set(1, 0, 0)
    for (let i = 0; i < RINGS; i++){
      let z = Math.min(NODES - 2, i/DIV | 0), u = i/DIV - z, p = [0, 0, 0], u2 = u*u, u3 = u2*u
      for (let c = 0; c < 3; c++){ let a = g(z - 1, c), b = g(z, c), d = g(z + 1, c), e = g(z + 2, c); p[c] = .5*(2*b + (d - a)*u + (2*a - 5*b + 4*d - e)*u2 + (3*b - a - 3*d + e)*u3); T.setComponent(c, d - a + 2*(2*a - 5*b + 4*d - e)*u + 3*(3*b - a - 3*d + e)*u2) }
      T.normalize(); A.addScaledVector(T, -A.dot(T)); if (A.lengthSq() < 1e-4) A.set(T.y, -T.x, .01); A.normalize(); B.crossVectors(T, A)
      { let h = shade[s.q*NODES + z]*(1 - u) + shade[s.q*NODES + z + 1]*u; if (h < .99 && !s.fly) for (let k = v; k < v + SIDES*3; k++) wC.array[k] *= h }
      ring(...p, i < 2 || i > RINGS - 3 ? .034 : .019, i < 2 || i > RINGS - 3 ? null : i*.62)
    }
    for (let b = 0; b < PER; b++){
      let z = b*EVERY + 1, d = s.dir[b]; T.set(g(z + 1, 0) - g(z - 1, 0), g(z + 1, 1) - g(z - 1, 1), g(z + 1, 2) - g(z - 1, 2)).normalize()
      if (s.fly) d.lerp(Q.set(0, -1, .25), clamp(s.fly.t - .8, 0, 1)*.08); else if (S.X[o + z*3 + 1] < .7) d.y += Math.max(0, .12 - d.y)*.2
      d.addScaledVector(T, -d.dot(T)); if (d.lengthSq() < .01) d.set(T.z, .3, -T.x); d.normalize()
      let x = g(z, 0), y = g(z, 1), w = g(z, 2); A.crossVectors(d, T).normalize(); B.crossVectors(d, A)
      ring(x - d.x*.012, y - d.y*.012, w - d.z*.012, .028); ring(x + d.x*.02, y + d.y*.02, w + d.z*.02, .038); ring(x + d.x*.1, y + d.y*.1, w + d.z*.1, .04); ring(x + d.x*.105, y + d.y*.105, w + d.z*.105, .03)
      let dead = s.dead.has(b), k = s.q*PER + b, h = dead ? .3 : 1, X = x + d.x*.1, Y = y + d.y*.1, Z = w + d.z*.1
      M4.set(A.x, d.x*h, B.x, X, A.y, d.y*h, B.y, Y, A.z, d.z*h, B.z, Z, 0, 0, 0, 1); glass.setMatrixAt(k, M4); glass.setColorAt(k, dead ? DEAD : COLS[s.q])
      if (!dead && s.lit) pts.push([X + d.x*.09, Y + d.y*.09, Z + d.z*.09, s.fly || held ? HEX[s.q] : DIM[s.q], s.fly ? .07 : held ? .06 : .045])
    }
  }
  P.fill(0, v); wP.needsUpdate = glass.instanceMatrix.needsUpdate = glass.instanceColor.needsUpdate = true; look.bulbs(pts)
}

// ---- frame
function resize(){ W = innerWidth; H = innerHeight; cam.aspect = W/H; cam.updateProjectionMatrix() }
addEventListener('resize', resize); resize()
const TORCH = +Q0.get('torch') || 13      // a headlamp while you look down at the heap
let last = performance.now(), acc = 0, cpu = 0
function frame(now){
  requestAnimationFrame(frame); let c0 = performance.now()
  let raw = (now - last)/1000, dt = Math.min(.07, raw); last = now
  if (S){
    if (mode == 'play' && up < .3 && look.ready){ if (begun) time += dt; acc = Math.min(acc + dt, ms > 9 ? .018 : .068); while (acc >= 1/60) play(1/60), acc -= 1/60; hud() }
    for (let s of strs) if (s.fly){ let t = s.fly.t; s.fly.t += dt; if (t < 2.25 && s.fly.t >= 2.25) s.lit = 1, snd(120, .25, .06, 'square', 70), snd(2400, .06, .02) }
    if (upTill > 0 && (upTill -= dt) <= 0){
      if (S.gone.every(d => d)){
        let k = 'knot-best-' + level, old = 0; try { old = +localStorage[k]; if (!old || time < old) localStorage[k] = time.toFixed(1) } catch (e){}
        mode = 'done'; still = 6; hint(`${clock(time)}, ${broken} broken` + (old ? `. Best ${clock(Math.min(old, time))}` : ''))
      } else upWant = 0
    }
    if (mode == 'done' && (still -= dt) < 0) start(level + 1)
  }
  up += clamp(upWant - up, -dt*1.15, dt*1.4)
  let e = ease(up), tall = W < H, gy = groundY(spot.x, spot.z), hx = houses[HOUSES[level % HOUSES.length]].x
  cam.position.set(spot.x + (hx - spot.x)*e*.4, gy + 5.5, spot.z + (tall ? 6.4 : 5.4) + e*(tall ? 10 : 6)); cam.fov = (tall ? 60 : 45) + e*(tall ? 14 : 13)
  Q.set(spot.x, gy + .1, spot.z + (tall ? .5 : .25)).lerp(T.set(hx + (spot.x - hx)*.3, 10.5, 0), e); cam.lookAt(Q); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
  shape()
  let pull = Math.max(0, ...[...ptrs.values()].map(h => h.lag/1.7)); $('#pull i').style.transform = `scaleX(${Math.min(1, pull).toFixed(3)})`
  look.air.torch = TORCH*(1 - e); look.frame(cam, true); cpu = cpu*.95 + (performance.now() - c0)*.05
}
window.__knot = {look, get S(){ return S }, get mode(){ return mode }, get up(){ return up }, get cross(){ return cross }, get time(){ return time }, get broken(){ return broken }, get level(){ return level }, get ms(){ return ms }, get cpu(){ return cpu }, NODES, start, at(i){ tmp.fromArray(W3, i*3).project(cam); return [(tmp.x + 1)*W/2, (1 - tmp.y)*H/2] }}
requestAnimationFrame(frame); start(level, +Q0.get('seed') || undefined)
