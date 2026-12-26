// First person on the real roofs: hang the string from house to house, and let it catch you when you slip. Units: feet, pounds, seconds.
import * as THREE from './three.module.min.js'
import {loadStreet, loadHouse, houses, runs} from './street.js?5'
import {openLook} from './street-look.js?6'
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), $ = s => document.querySelector(s)

// ---- the street: everything that knows how it is drawn
const FIRST = 19, LAST = 28, canvas = $('#c')
await loadStreet('e')
const look = await openLook(canvas, {side: 'e', mood: 'eve', at: [houses[FIRST].x - 8, 19, -2]}), scene = look.scene, ground = look.height
look.bright(1.8)
for (let i = FIRST; i <= LAST; i++) look.house(i, {windows: false, lights: false})
// ---- the end of the street

// ---- what is solid: each house has its own 2 ft cells of triangles
const S = 2, NX = 20, NY = 26, NZ = 36, solids = []
async function solid(h){
  let g = await loadHouse(h), p = g.attributes.position.array, k = g.attributes.aK.array, ix = g.index.array, Q = []
  for (let i = 0; i < ix.length; i += 3){
    // kind 4 is snow lying .42 on the roof: its top, let down, is the roof itself (which is left out where snow hid it)
    let snow = Math.round(k[ix[i]*3]) == 4, q = [0, 1, 2].flatMap(j => { let a = ix[i + j]*3; return [p[a], p[a + 1] - (snow ? .42 : 0), p[a + 2]] })
    if (!snow || slope(q) > .3) Q.push(q)
  }
  grid(h, Q)
  // a few porch roofs have a hole where the file left out a piece under the snow: bridge it from side to side
  let x0 = houses[h].x0 - .5, n = Math.round((houses[h].x1 + .5 - x0)*2), m = Q.length
  for (let [z0, rows, y0, y1, eave] of [[2.5, 16, 19, 12.6, 13.6], [-7, 62, 44, 18.5, 0]]){
    let Y = []; for (let j = 0; j <= rows; j++){ let row = Y[j] = Array.from({length: n + 1}, (_, i) => topAt(x0 + i/2, z0 - j/2, y0, y1)), was = row.slice(), good = i => was[i] > 0
      for (let i = 0; i <= n; i++) if (!good(i)){ let a = i, b = i; while (a >= 0 && !good(a)) a--; while (b <= n && !good(b)) b++; if (!eave && b - a > 9) continue; if (eave && (a < 0) != (b > n)){       // only the thin gutter is left on that side
        let k = a < 0 ? b : a, out = null, d = a < 0 ? .1 : -.1; for (let x = a < 0 ? x0 : x0 + n/2; Math.abs(x - x0 - i/2) > .1; x += d){ let y = topAt(x, z0 - j/2, y0, y1); if (y > 0){ out = [x, y]; break } }
        if (out) row[i] = out[1] + (was[k] - out[1])*(x0 + i/2 - out[0])/(x0 + k/2 - out[0]) - 100; continue } if (a >= 0 && b <= n) row[i] = was[a] + (was[b] - was[a])*(i - a)/(b - a) - 100 } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++){ let c = [Y[j][i], Y[j][i + 1], Y[j + 1][i + 1], Y[j + 1][i]]; if (c.some(y => y < -500) || c.every(y => y > 0)) continue; c = c.map(y => y < 0 ? y + 100 : y); if (Math.max(...c) - Math.min(...c) > 1.6) continue; let X = x0 + i/2, z = z0 - j/2; Q.push([X, c[0], z, X + .5, c[1], z, X + .5, c[2], z - .5], [X, c[0], z, X + .5, c[2], z - .5, X, c[3], z - .5]) }
  }
  if (Q.length > m) grid(h, Q)
}
const slope = q => { let x = (q[4] - q[1])*(q[8] - q[2]) - (q[5] - q[2])*(q[7] - q[1]), y = (q[5] - q[2])*(q[6] - q[0]) - (q[3] - q[0])*(q[8] - q[2]), z = (q[3] - q[0])*(q[7] - q[1]) - (q[4] - q[1])*(q[6] - q[0]); return Math.abs(y)/(Math.hypot(x, y, z) || 1) }
function grid(h, Q){
  let T = [], ox = houses[h].x - 20, oy = -6, oz = -60, cells = Array.from({length: NX*NY*NZ})
  for (let q of Q){
    let ux = q[3] - q[0], uy = q[4] - q[1], uz = q[5] - q[2], vx = q[6] - q[0], vy = q[7] - q[1], vz = q[8] - q[2], x = uy*vz - uz*vy, y = uz*vx - ux*vz, z = ux*vy - uy*vx, l = Math.hypot(x, y, z); if (l < 1e-5) continue
    if (y < 0) x = -x, y = -y, z = -z
    let n = T.length/12; T.push(...q, x/l, y/l, z/l)
    let lo = [0, 1, 2].map(j => Math.min(q[j], q[j + 3], q[j + 6])), hi = [0, 1, 2].map(j => Math.max(q[j], q[j + 3], q[j + 6])), O = [ox, oy, oz], M = [NX, NY, NZ], a = lo.map((v, j) => Math.max(0, Math.floor((v - O[j] - .8)/S))), b = hi.map((v, j) => Math.min(M[j] - 1, Math.floor((v - O[j] + .8)/S)))
    for (let cy = a[1]; cy <= b[1]; cy++) for (let cz = a[2]; cz <= b[2]; cz++) for (let cx = a[0]; cx <= b[0]; cx++) if (Math.abs((ox + cx*S + 1 - q[0])*x/l + (oy + cy*S + 1 - q[1])*y/l + (oz + cz*S + 1 - q[2])*z/l) < 1.74 + .8) (cells[(cy*NZ + cz)*NX + cx] ||= []).push(n)
  }
  solids[h] = {T: Float64Array.from(T), cells, ox, oy, oz, mark: new Int32Array(T.length/12), n: 0}
}
let cx, cy, cz
function near(T, k, px, py, pz){
  let ax = T[k], ay = T[k + 1], az = T[k + 2], bx = T[k + 3] - ax, by = T[k + 4] - ay, bz = T[k + 5] - az, ex = T[k + 6] - ax, ey = T[k + 7] - ay, ez = T[k + 8] - az, set = (v, w) => { cx = ax + bx*v + ex*w; cy = ay + by*v + ey*w; cz = az + bz*v + ez*w }
  let x = px - ax, y = py - ay, z = pz - az, d1 = bx*x + by*y + bz*z, d2 = ex*x + ey*y + ez*z; if (d1 <= 0 && d2 <= 0) return set(0, 0)
  x = px - T[k + 3]; y = py - T[k + 4]; z = pz - T[k + 5]; let d3 = bx*x + by*y + bz*z, d4 = ex*x + ey*y + ez*z; if (d3 >= 0 && d4 <= d3) return set(1, 0)
  let vc = d1*d4 - d3*d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return set(d1/(d1 - d3), 0)
  x = px - T[k + 6]; y = py - T[k + 7]; z = pz - T[k + 8]; let d5 = bx*x + by*y + bz*z, d6 = ex*x + ey*y + ez*z; if (d6 >= 0 && d5 <= d6) return set(0, 1)
  let vb = d5*d2 - d1*d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return set(0, d2/(d2 - d6))
  let va = d3*d6 - d5*d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0){ let w = (d4 - d3)/(d4 - d3 + d5 - d6); return set(1 - w, w) }
  let d = 1/(va + vb + vc); set(vb*d, vc*d)
}
// push a ball out of the houses; f(nx, ny, nz) hears of each touch
function push(p, r, f){
  let hit = false
  for (let s of solids) if (s && p.x > s.ox && p.x < s.ox + NX*S && p.z > s.oz && p.z < s.oz + NZ*S && p.y > s.oy && p.y < s.oy + NY*S){
    let c = s.cells[(Math.floor((p.y - s.oy)/S)*NZ + Math.floor((p.z - s.oz)/S))*NX + Math.floor((p.x - s.ox)/S)]; if (!c) continue
    for (let n of c){
      let k = n*12, T = s.T, d = (p.x - T[k])*T[k + 9] + (p.y - T[k + 1])*T[k + 10] + (p.z - T[k + 2])*T[k + 11]; if (d > r || d < -r) continue
      near(T, k, p.x, p.y, p.z); let x = p.x - cx, y = p.y - cy, z = p.z - cz, l = Math.hypot(x, y, z); if (l >= r || l < 1e-7) continue
      let q = (r - l)/l; p.x += x*q; p.y += y*q; p.z += z*q; hit = true; f?.(x/l, y/l, z/l)
    }
  }
  return hit
}
// first thing on the way from a to b: the share of the way, or 1
const hitN = V(0, 1, 0)
function ray(a, b){
  let best = 1, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 1e-6) return 1
  for (let s of solids) if (s && Math.min(a.x, b.x) < s.ox + NX*S && Math.max(a.x, b.x) > s.ox){
    let id = ++s.n, m = Math.ceil(L/.7)
    for (let i = 0; i <= m; i++){     // cells reach .8 past their edges, so steps of .7 miss nothing
      let u = i/m; if (u - .8/m*1.5 > best) break
      let x = Math.floor((a.x + dx*u - s.ox)/S), y = Math.floor((a.y + dy*u - s.oy)/S), z = Math.floor((a.z + dz*u - s.oz)/S); if (x < 0 || y < 0 || z < 0 || x >= NX || y >= NY || z >= NZ) continue
      let c = s.cells[(y*NZ + z)*NX + x], T = s.T; if (!c) continue
      for (let n of c){
        if (s.mark[n] == id) continue; s.mark[n] = id
        let k = n*12, nx = T[k + 9], ny = T[k + 10], nz = T[k + 11], v = dx*nx + dy*ny + dz*nz; if (Math.abs(v) < 1e-9) continue
        let t = ((T[k] - a.x)*nx + (T[k + 1] - a.y)*ny + (T[k + 2] - a.z)*nz)/v; if (t < 0 || t >= best) continue
        let px = a.x + dx*t, py = a.y + dy*t, pz = a.z + dz*t; near(T, k, px, py, pz)
        if ((px - cx)**2 + (py - cy)**2 + (pz - cz)**2 < 1e-6){ best = t; hitN.set(nx, ny, nz); if (v > 0) hitN.negate() }
      }
    }
  }
  return best
}
const ra = V(0, 0, 0), rb = V(0, 0, 0)
function topAt(x, z, y0, y1){ ra.set(x, y0, z); rb.set(x, y1, z); let u = ray(ra, rb); return u < 1 ? y0 + (y1 - y0)*u : -1e9 }

// ---- sounds: all short
const snd = {
  start(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!this.a){ let a = this.a = new A, n = a.createBuffer(1, a.sampleRate*.4, a.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1; this.n = n } if (this.a.state != 'running') this.a.resume() },
  hiss(f, q, v, t){ if (!this.a || this.off) return; let a = this.a, s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(), T = a.currentTime; s.buffer = this.n; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; g.gain.setValueAtTime(v, T); g.gain.exponentialRampToValueAtTime(.0005, T + t); s.connect(b).connect(g).connect(a.destination); s.start(T, Math.random()*.1, t) },
  tone(f, f1, v, t, type = 'sine'){ if (!this.a || this.off) return; let a = this.a, o = a.createOscillator(), g = a.createGain(), T = a.currentTime; o.type = type; o.frequency.setValueAtTime(f, T); o.frequency.exponentialRampToValueAtTime(f1, T + t); g.gain.setValueAtTime(v, T); g.gain.exponentialRampToValueAtTime(.0005, T + t); o.connect(g).connect(a.destination); o.start(T); o.stop(T + t) },
  step(v){ this.hiss(900 + Math.random()*500, .8, .11*v, .07); this.tone(95, 60, .13*v, .06) }, scrape(v){ this.hiss(1900 + Math.random()*900, 1.2, .07*v, .1) }, clip(){ this.hiss(3600, 3, .2, .03); this.tone(1500, 900, .06, .03, 'square') },
  pop(){ this.hiss(2500, 1, .4, .05); this.tone(420, 120, .25, .07, 'square') }, grab(){ this.hiss(600, 1, .25, .06); this.tone(140, 80, .2, .08) }, lurch(v){ this.tone(170, 55, .4*v, .14, 'triangle'); this.hiss(1200, 2, .2*v, .08) }, thud(v){ this.tone(75, 34, .8*v, .2); this.hiss(260, .8, .5*v, .16) }, on(){ this.tone(120, 118, .18, .16, 'square'); this.hiss(4200, 2, .12, .04) }
}

// ---- the job: marked points along each house's front gutters and gables
const marks = []
for (let r of runs) if (r.h >= FIRST && r.h <= LAST && (r.name == 'gutter' || r.name == 'gable') && r.hooks[0].p.z > -13 && Math.min(...r.hooks.map(h => h.p.y)) > 8){
  let n = r.hooks.length - 1, m = Math.max(1, Math.round(n/3)); for (let i = 0; i <= m; i++){ let p = r.hooks[Math.round(i/m*n)].p; if (!marks.some(d => d.p.distanceTo(p) < 2)) marks.push({h: r.h, p: p.clone(), name: r.name, clip: null}) }
}
const byHouse = h => marks.filter(d => d.h == h), COLS = ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c'], HAVE = 160, MORE = 105
const POP = {gutter: 820, gable: 820, shingle: 560, peak: 1500}

// ---- state
const isTouch = matchMedia('(pointer:coarse)').matches
let P, clips, live, done, falls, t0, clock, have, over, msg = '', msgT = 0
const keys = {}, pad = {x: 0, y: 0}; let lesson = 9, looked = 0, way = null, say = '', letOut = false, jumpHeld = false, grabHeld = false, jumpAt = -9, started = false, T = 0
const spawn = h => { let m = byHouse(h).filter(d => d.name == 'gutter' && d.p.y < 18), z = (m[0]?.p.z ?? 0) - 1.9, x = houses[h].x - 7; for (let k of [0, 3, -3, 6, 9, 12]) for (let dz of [0, -1, 1]){ let y = topAt(x + k, z + dz, 19, 9); if (y > 9) return V(x + k, y + .05, z + dz) } return V(houses[h].x, topAt(houses[h].x, -20, 44, 9) + .1, -20) }
function reset(){
  let f = spawn(FIRST)
  P = {f, v: V(0, 0, 0), n: V(0, 1, 0), on: false, air: 0, yaw: -Math.PI/2, pitch: -.18, tall: 5.3, eye: f.y + 5.3, dip: 0, dipV: 0, bob: 0, hold: null, haul: null, down: 0, home: FIRST, still: 0, run: false, crawl: false, slide: 0, sound: 0, sink: 0, stood: f.y}
  for (let m of marks) m.clip = null
  let m = byHouse(FIRST).filter(d => d.p.y < 18).sort((a, b) => a.p.x - b.p.x)[0]
  clips = []; done = new Set; falls = 0; clock = 0; have = HAVE; over = false; started = false; live = {piv: [], lock: false, L: 0, T: 0, sag: V(0, -1, 0), sagV: V(0, 0, 0), last: null}
  addClip(m.p.clone(), 'gutter', m, Infinity); for (let i = FIRST; i <= LAST; i++) look.house(i, {windows: false, lights: false})
  lesson = 0; looked = 0; way = null; say = ''; msgT = 0; guide()
}
function hint(t, s = 4){ msg = t; msgT = s }

// ---- the string: clip to clip, then over whatever it bends round, to the reel on your belt
const belt = () => V(P.f.x, P.f.y + (P.crawl ? 1.7 : 3.2), P.f.z)
const spanLen = s => s.a.distanceTo(s.b)*1.035 + .15
function addClip(p, kind, mark, hold = POP[kind]){
  let prev = clips.at(-1), c = {p, kind, mark, hold, t: T, span: null}; if (mark) mark.clip = c
  if (prev){ let path = [prev.p, ...live.piv.map(d => d.p), p]; c.span = {pts: [], a: prev.p, b: p, path, len: 0, bounce: 1.2, bv: 0, lit: -1, warm: 0}; c.span.len = path.slice(1).reduce((s, q, i) => s + q.distanceTo(path[i]), 0)*1.035 + .15 }
  clips.push(c); live.piv = []; live.lock = false; live.last = null
}
const used = () => clips.reduce((s, c) => s + (c.span?.len || 0), 0)
function livePath(){ let a = clips.at(-1).p, s = 0; for (let d of live.piv){ s += a.distanceTo(d.p); a = d.p } return [s, a] }
function unclip(){ let c = clips.pop(); if (c.mark) c.mark.clip = null; live.piv = []; live.last = null; return c }
function bend(){       // the string goes round what stands between
  let b = belt(), at = live.piv.at(-1)?.p || clips.at(-1).p, before = live.piv.length > 1 ? live.piv.at(-2).p : clips.at(-1).p
  if (live.piv.length && ray(before, b) >= .985){ live.piv.pop(); live.last = b; return }
  if (ray(at, b) < .97 && live.last && live.piv.length < 8){
    let lo = live.last.clone(), hi = b.clone(); if (ray(at, lo) < .97){ live.last = b; return }
    for (let i = 0; i < 6; i++){ let m = lo.clone().lerp(hi, .5); if (ray(at, m) < .97) hi = m; else lo = m }
    let u = ray(at, hi), n = hitN.clone(), p = at.clone().lerp(hi, u); p.addScaledVector(n, .12).y += .1
    if (p.distanceTo(at) > .5 && ray(at, p) > .97) live.piv.push({p})
  }
  live.last = b
}

// ---- hands: the nearest edge, ridge or chimney top within reach
const DIRS = Array.from({length: 12}, (_, i) => i%2 ? -(i + 1)/2 : i/2).map(i => i*Math.PI/6)
// a real edge: open above, and nothing between it and your chest
function open(e){
  if (Math.abs(topAt(e.p.x, e.p.z, e.p.y + 4.5, e.p.y - .6) - e.p.y) > .5 || Math.abs(topAt(e.to.x, e.to.z, e.to.y + 4.5, e.to.y - .6) - e.to.y) > .3) return false
  if (topAt(e.to.x, e.to.z, 44, e.to.y + 4.5) > 0) return false      // a window sill: the way over it leads into the house
  ra.set(P.f.x, P.f.y + (P.crawl ? 2 : 4.4), P.f.z); let c = ra.clone(), h = V(e.p.x + Math.sin(e.dir)*.45, e.p.y + .1, e.p.z + Math.cos(e.dir)*.45); return ray(c, h) >= 1
}
function findEdge(){
  let best = null, hi = P.f.y + 8, min = P.on ? .9 : 1.4
  // under a roof its underside is no edge, so look for the outer end of it
  let cover = topAt(P.f.x, P.f.z, P.f.y + 13, P.f.y + 3)
  for (let a of DIRS){
    let ang = P.yaw + a, fx = -Math.sin(ang), fz = -Math.cos(ang), was = null, lid = false
    for (let d = .1; d < 3.1; d += .25){
      let y = topAt(P.f.x + fx*d, P.f.z + fz*d, cover > 0 ? P.f.y + 13 : hi, P.f.y - 1), up = Math.abs(hitN.y)
      if (y > P.f.y + min && y <= hi && up > .3){
        let step = (was == null || was < y - 1) && !lid, peak = P.on && !step && topAt(P.f.x + fx*(d + .4), P.f.z + fz*(d + .4), hi, P.f.y - 1) < y - .08 && was < y
        if (step && d > .15 || peak){
          let sc = d + Math.abs(a)*.7 - (y - P.f.y)*.05; if (!best || sc < best.sc){ let old = best
            let to = null; for (let k of [.8, 1.2, .5]){ let ty = topAt(P.f.x + fx*(d + k), P.f.z + fz*(d + k), y + 1.6, y - 1.2); if (ty > -99 && Math.abs(hitN.y) > .3){ to = V(P.f.x + fx*(d + k), ty + .05, P.f.z + fz*(d + k)); break } }
            best = {sc, p: V(P.f.x + fx*d, y, P.f.z + fz*d), to: to || V(P.f.x + fx*d, y + .05, P.f.z + fz*d), dir: ang}; if (!open(best)) best = old
          } break
        }
      }
      // standing under the eaves: the edge is where the roof overhead stops
      if (d < .2 && y > P.f.y + 3 && up > .3) lid = true
      else if (lid && was != null && y < was - 1 && was <= hi){ let e = d - .25, sc = e + Math.abs(a)*.15 + .4, ty = topAt(P.f.x + fx*(e - .8), P.f.z + fz*(e - .8), was + 2, was - 1.5); if (ty > -99 && Math.abs(hitN.y) > .3 && (!best || sc < best.sc)){ let old = best; best = {sc, p: V(P.f.x + fx*e, was, P.f.z + fz*e), to: V(P.f.x + fx*(e - .8), ty + .05, P.f.z + fz*(e - .8)), dir: ang + Math.PI}; if (!open(best)) best = old } break }
      was = y
    }
  }
  return best
}
function haul(){ let h = P.hold; P.haul = {t: 0, a: P.f.clone(), b: h.to, m: V(h.p.x + Math.sin(h.dir)*.95, 0, h.p.z + Math.cos(h.dir)*.95)}; P.hold = null; P.v.set(0, 0, 0); snd.scrape(1) }

// ---- one step of the body. Grip is shared between holding you on the slope and moving you, so a steep roof wins when you run
const G = 32.2, MASS = 170/G, EA = 2200, DT = 1/120, R = .75, w = V(0, 0, 0), q = V(0, 0, 0)
let tick = 0
function step(dt){
  tick++; T += dt; if (msgT > 0) msgT -= dt
  if (P.down){ P.down -= dt; if (P.down <= 0){ P.down = 0; back() } return }
  let fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), mx = clamp((keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + pad.x, -1, 1), my = clamp((keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + pad.y, -1, 1), l = Math.hypot(mx, my); if (l > 1) mx /= l, my /= l
  w.set(fx*my - fz*mx, 0, fz*my + fx*mx); let push1 = Math.min(1, l), run = keys.ShiftLeft || keys.ShiftRight || pad.run
  if (l && !started){ started = true }
  if (started && !over) clock += dt
  if (P.on && push1 && !run && !P.slide && lesson != 3 && T - jumpAt > .15){
    let chest = V(P.f.x, P.f.y + 2.5, P.f.z), sure = (x, z, d = 1.1) => ray(chest, V(chest.x + x*1.9, chest.y, chest.z + z*1.9)) < 1 || [d, d + .35, d + .7].some(d => topAt(P.f.x + x*d, P.f.z + z*d, P.f.y + 2.5, P.f.y - 14) > 9), a = (sure(w.x, w.z, .5) ? [0, .8, -.8, 1.35, -1.35] : [1.75, -1.75, 2.2, -2.2]).find(a => sure(w.x*Math.cos(a) - w.z*Math.sin(a), w.x*Math.sin(a) + w.z*Math.cos(a)))
    if (a == null) w.set(0, 0, 0), push1 = 0; else if (a) w.set(w.x*Math.cos(a) - w.z*Math.sin(a), 0, w.x*Math.sin(a) + w.z*Math.cos(a))
  }
  let reach = grabHeld || jumpHeld && !P.on
  if (way?.edge && P.on && T - jumpAt < .1 && !P.hold && !P.haul){ jumpAt = -9; P.hold = {...way.edge, w: 0, auto: 0}; snd.grab(); haul() }
  if (P.haul){ let h = P.haul; h.t += dt/.75; let u = clamp(h.t, 0, 1), up = clamp(u/.7, 0, 1), on = clamp((u - .5)/.5, 0, 1); up = up*up*(3 - 2*up); on = on*on*(3 - 2*on); let out = Math.min(1, u*4), X = h.a.x + (h.m.x - h.a.x)*out, Z = h.a.z + (h.m.z - h.a.z)*out; P.f.set(X + (h.b.x - X)*on, h.a.y + (h.b.y + .1 - h.a.y)*up, Z + (h.b.z - Z)*on); P.crawl = true; P.on = false; P.air = 0; live.lock = false; live.last = null; if (u >= 1){ P.haul = null; P.up = T; P.v.set(0, -1, 0); snd.step(1); P.low = .5; P.stood = P.f.y } return }
  if (P.hold){
    if (!reach && !(P.hold.auto > T)) P.hold = null
    else if (T - jumpAt < .15 || (my > .5 || jumpHeld) && (P.hold.w += dt) > .3) return jumpAt = -9, haul()
  } else if (reach && tick%4 == 0 && T > (P.noGrab || 0)){ let e = findEdge(); if (e && !(P.on && e.p.y < P.f.y + 2 && P.v.length() < 3 && P.n.y > .85)){ P.hold = {...e, w: 0, auto: 0}; snd.grab() } }

  let steep = P.n.y < .84      // 33 degrees
  P.low = Math.max(0, (P.low || 0) - dt); P.crawl = P.on && (steep && !run || keys.KeyC || P.low > 0 && !run); P.air += dt
  let v = P.v, leap = () => { let s = Math.hypot(v.x, v.z); if (run && push1 && !P.crawl && s > 6 && s < 17){ let l = Math.hypot(w.x, w.z) || 1; v.x = w.x/l*17; v.z = w.z/l*17 } }
  v.y -= G*dt
  if (P.hold){      // hanging by the hands: arms are ropes that pull a little
    let sx = P.hold.p.x - P.f.x, sy = P.hold.p.y - P.f.y - 5, sz = P.hold.p.z - P.f.z, d = Math.hypot(sx, sy, sz), arm = 2.1
    if (d > arm){ let out = -(v.x*sx + v.y*sy + v.z*sz)/d, a = (d - arm)*260 + Math.max(0, out)*22; v.x += sx/d*a*dt; v.y += sy/d*a*dt; v.z += sz/d*a*dt }
    v.multiplyScalar(1 - 2.2*dt); if (d > 6) P.hold = null
  }
  if (P.on){
    let n = P.n, slip = v.length(), hands = P.crawl || P.hold, mu = hands ? (slip > 6 ? .72 : 1.2) : slip > 6 && P.slide > .25 ? .58 : .82; if (n.y > .9) mu = 1.3
    let top = (P.crawl ? 4.6 : run ? 17 : 8.5)*push1, wn = w.dot(n); q.copy(w).addScaledVector(n, -wn); if (q.lengthSq() > 1e-6) q.normalize().multiplyScalar(top)
    // what it would take to be at the wished speed, and what the shoes can give
    let vn = v.dot(n), ax = (q.x - v.x + n.x*vn), ay = (q.y - v.y + n.y*vn), az = (q.z - v.z + n.z*vn), a = Math.hypot(ax, ay, az), can = mu*G*n.y*dt, pull = G*Math.sqrt(1 - n.y*n.y)
    if (a > can){ let s = can/a; ax *= s; ay *= s; az *= s }
    v.x += ax; v.y += ay; v.z += az
    // sliding: moving downhill faster than asked
    let g = Math.hypot(n.x, n.z), down = g > .1 ? (v.x*n.x + v.z*n.z)/g : 0, ask = g > .1 ? Math.max(0, (q.x*n.x + q.z*n.z)/g) : 0; P.slide = down > ask + 2.5 && pull > can/dt*.75 ? P.slide + dt : 0
    if (T - jumpAt < .15 && !P.hold && T - (P.up || -9) > .5){ jumpAt = -9; v.y = Math.max(v.y, 0)*.5 + (P.crawl ? 10 : 13.6); leap(); if (steep){ v.x += n.x*3; v.z += n.z*3 } P.on = false; P.air = 1; P.leap = T; snd.step(1.3) }
  } else {
    if (T - jumpAt < .12 && P.air < .2 && !P.hold && !live.T){ jumpAt = -9; v.y = 13.6; leap(); P.air = 1; P.leap = T; snd.step(1.3) }
    let a = live.T > 40 ? 11 : v.x*w.x + v.z*w.z < 11 ? 9 : 0; v.x += w.x*a*dt; v.z += w.z*a*dt
  }

  // the reel on your belt pays out freely and jams when you drop, like a seat belt
  bend(); let [round, at] = livePath(), b = belt(), D = b.distanceTo(at), left = have - used(), perch = P.on && P.f.y < 9, firm = P.on && !(perch && jumpHeld) && (v.length() < 5 || !P.slide)
  if (!live.lock && !P.hold && (!P.on && v.y < -8 && P.f.y < P.stood - 2.2 || P.slide > .3 && v.length() > 10)) live.lock = true, live.L = round + D + .1, live.fresh = true
  if (perch && jumpHeld && !live.lock && !P.hold) live.lock = true, live.L = round + D
  if (live.lock && (firm || P.hold)) live.lock = false
  if (lesson == 3 && !P.on && !P.hold && !live.lock && v.y < -5) live.lock = true, live.fresh = true, live.L = Math.min(round + D, Math.max(2.5, at.y - ground(P.f.x, P.f.z) - 10.4))      // the first catch is a safe one
  let L = Math.min(live.lock ? live.L : 1e9, left); live.T = 0; live.tied = left < round + D
  if (jumpHeld && live.lock && (!P.on || perch) && round + D > L - .3){ live.L = Math.max(round + 1.3, live.L - 4.6*dt); if (D < 5.5 && tick%6 == 0){ let e = findEdge(); if (e){ P.hold = {...e, w: 0, auto: T + .3}; haul() } } }
  if (tick%6 == 0) live.over = live.lock && !P.on && round + D > L - .3 && topAt(P.f.x, P.f.z, P.f.y + .3, P.f.y - 14) > 9      // hanging over a roof: the reel lets you down to it
  if ((keys.KeyC || letOut || live.over && !jumpHeld) && live.lock && !P.on) live.L += 5*dt
  if (live.over && live.lock && !P.on){ v.x *= 1 - 3*dt; v.z *= 1 - 3*dt }
  let ext = round + D - L; if (ext > 0){
    let ux = (at.x - b.x)/D, uy = (at.y - b.y)/D, uz = (at.z - b.z)/D, out = -(v.x*ux + v.y*uy + v.z*uz), long = Math.max(lesson < 5 ? 9 : 3, L), f = EA*ext/long + Math.max(-40, out*26); f = clamp(f, 0, 4000)
    if (live.lock && live.fresh && f > 250){ live.fresh = false; snd.lurch(clamp(f/900, .3, 1)) }
    live.T = f; live.max = Math.max(live.max || 0, f); let a = f/MASS*dt; v.x += ux*a; v.y += uy*a; v.z += uz*a; if (!P.on) v.multiplyScalar(1 - .25*dt)
    let c = clips.at(-1); if (f > c.hold && lesson > 4 && T - (live.popped || 0) > .05){       // the clip lets go and the next one gets its turn
      let len = c.span.len, at = c.p.clone(); unclip(); live.L += len; live.popped = T; live.fresh = true; pops.push({p: at, t: T}); snd.pop(); if (!done.has(c.mark?.h)) ; else if (c.mark) dark(c.mark.h)
      if (ray(clips.at(-1).p, b) < .97) live.piv = [{p: at}]
    }
  }

  let was = P.f.clone(), sp = v.length()*dt; P.f.addScaledVector(v, dt)
  let on = false, nx = 0, ny = -1, nz = 0, vy = v.y, vv = v.clone(), touch = (x, y, z) => { let d = v.x*x + v.y*y + v.z*z; if (d < 0){ v.x -= x*d; v.y -= y*d; v.z -= z*d } if (y > .35){ on = true; if (y > ny) nx = x, ny = y, nz = z } }
  if (sp > .3){ ra.set(was.x, was.y + R, was.z); rb.set(P.f.x, P.f.y + R, P.f.z); let u = ray(ra, rb); if (u < 1){ P.f.lerpVectors(was, P.f, Math.max(0, u - .1)) } }
  for (let it = 0; it < 3; it++){ let any = false; for (let h of [R, P.crawl ? 1.6 : 2.6, P.crawl ? 2.2 : 4.7]){ q.set(P.f.x, P.f.y + h, P.f.z); if (push(q, R, h == R ? touch : (x, y, z) => { let d = v.x*x + v.y*y + v.z*z; if (d < 0) v.x -= x*d, v.y -= y*d, v.z -= z*d })) P.f.set(q.x, q.y - h, q.z), any = true } if (!any) break }
  if (!on && P.on && v.y < 10 && !P.slide){      // keep the feet down over a crest
    let y = topAt(P.f.x, P.f.z, P.f.y + .5, P.f.y - .8); if (y > -99 && Math.abs(hitN.y) > .5){ P.f.y = y + R*(1/Math.abs(hitN.y) - 1); on = true; nx = hitN.x; ny = hitN.y; nz = hitN.z; if (ny < 0) nx = -nx, ny = -ny, nz = -nz; let d = v.x*nx + v.y*ny + v.z*nz; v.x -= nx*d; v.y -= ny*d; v.z -= nz*d }
  }
  let gy = ground(P.f.x, P.f.z), ledge = on && P.f.y < 9 && !P.hold && live.T < 40 && !jumpHeld; P.ledge = ledge ? (P.ledge || 0) + dt : 0; let low = on && P.f.y < 9 && P.f.y < gy + 6.5 && !(live.lock && live.T > 40) || P.ledge > 5 && lesson > 4      // the lawn, or a porch floor or step: down is down
  if (P.f.y < gy || low){ if (!low) P.f.y = gy; let hard = clamp(-vy/40, .25, 1), soft = vy > -11 || lesson < 5; snd.thud(hard); P.dipV = -14*hard; P.down = 1.5; if (!soft) falls++; P.v.set(0, 0, 0); P.hold = null; live.lock = false; live.T = 0; hint(soft ? 'Down on the lawn. Back up you go.' : 'You fell. Back up you go.', 2.2); hud(); return }
  if (on){
    if (!P.on || P.air > .15){ let hit = vv.x*nx + vv.y*ny + vv.z*nz; if (hit < -4){ P.dipV += Math.max(-9, hit*.35); snd.step(clamp(-hit/12, .5, 2)) } }
    P.air = 0; P.stood = P.f.y; P.n.lerp(q.set(nx, ny, nz), .35).normalize()
    let h = houses.findIndex((d, i) => i >= FIRST - 3 && P.f.x > d.x0 - 1 && P.f.x < d.x1 + 1); if (h >= FIRST && P.f.y > 9) P.home = Math.min(LAST, h)
  }
  P.on = on && (T - (P.leap ?? -9) > .1)
  // slipped in under the shingles: up through them again
  if (P.on && P.f.y > 9 && tick%10 == 0){ let y = topAt(P.f.x, P.f.z, P.f.y + 2.5, P.f.y + .5); P.under = y > 0 && Math.abs(hitN.y) > .5 ? (P.under || 0) + 1 : 0; if (P.under > 2) P.f.y = y + .1, P.under = 0 }
  // wedged somewhere with nothing underfoot
  P.still = !P.on && !P.hold && live.T < 40 && v.length() < 1.2 + G*dt*2 && was.distanceTo(P.f) < .01 ? P.still + dt : 0; if (P.still > 1.2){ P.still = 0; back() }
  let speed = Math.hypot(v.x, v.z)
  if (P.on){ if (P.slide > .1){ P.sound += dt; if (P.sound > .09) P.sound = 0, snd.scrape(clamp(speed/14, .4, 1.3)) } else { P.bob += speed*dt; P.sound += speed*dt/(P.crawl ? 1.7 : run ? 4.6 : 2.7); if (P.sound > 1) P.sound = 0, snd.step(P.crawl ? .5 : run ? 1 : .7) } }
}
function back(){ P.f.copy(spawn(P.home)); P.v.set(0, 0, 0); P.hold = P.haul = null; P.on = false; live.lock = false; live.piv = []; live.last = null; P.eye = P.f.y + 5; P.stood = P.f.y; P.yaw = -Math.PI/2; P.pitch = -.18; P.air = 0; P.slide = 0
  // the string is run back up to you; take in clips if there isn't enough of it
  while (clips.length > 1 && used() + clips.at(-1).p.distanceTo(belt()) > have) unclip() }

// ---- clipping
const cam = new THREE.PerspectiveCamera(70, 1, .1, 900); cam.rotation.order = 'YXZ'
let aim = null
function findAim(){
  let d = cam.getWorldDirection(V(0, 0, 0)), e = cam.position, best = null
  for (let m of marks) if (!m.clip){ let to = m.p.clone().sub(e), l = to.length(); if (l > 8) continue; let a = to.angleTo(d); if (a < .3 && (!best || a < best.a)) best = {a, m, p: m.p, kind: m.name} }
  if (best) return best
  let c = clips.at(-1); if (clips.length > 1 && lesson > 4 && !done.has(c.mark?.h) && T - c.t > 1.5){ let to = c.p.clone().sub(e), l = to.length(); if (l < 8 && to.angleTo(d) < .07) return {off: true, p: c.p} }
  let b = e.clone().addScaledVector(d, 7), u = ray(e, b); if (u >= 1) return null
  let p = e.clone().lerp(b, u).addScaledVector(hitN, .08), y = topAt(p.x, p.z, p.y + 3, p.y - .6), peak = [[.7, 0], [-.7, 0], [0, .7], [0, -.7]].filter(([x, z]) => topAt(p.x + x, p.z + z, p.y + 3, p.y - .5) > -99).length < 3 || Math.abs(hitN.y) < .2 && p.y > 29
  let chimney = Math.abs(y - p.y) < 6 && p.y > 28 && peak
  return {p, kind: chimney ? 'peak' : 'shingle'}
}
const pops = []
function clip(){
  if (over || P.down) return
  let a = findAim(); if (!a){ hint(way?.near ? 'Look at the ring, then clip.' : 'Too far to reach. Go to the ring.', 1.5); return }
  if (a.off){ unclip(); snd.clip(); hud(); return }
  if (used() + livePath()[0] + livePath()[1].distanceTo(a.p) > have){ hint('Not enough string. Click your last clip to take it back.', 3); return }
  if (clips.at(-1).p.distanceTo(a.p) < .6) return
  addClip(a.p.clone(), a.kind, a.m); snd.clip()
  if (a.m){ let L = byHouse(a.m.h), n = L.filter(m => !m.clip).length; if (!n && !done.has(a.m.h)) finish(a.m.h); else if (n && lesson > 4) hint(n + ' left on this house', 1.5) }
  if (lesson == 2 && a.m) lesson = 3
  hud()
}
function finish(h){
  done.add(h); have += MORE; for (let c of clips) if (c.mark?.h == h) c.hold = Infinity      // a lit house stays lit
  look.house(h, {windows: true, lights: true}); snd.on(); let k = 0
  for (let c of clips) if (c.span && c.span.lit < 0) c.span.lit = T + k++*.12
  let next = Array.from({length: LAST - FIRST + 1}, (_, i) => FIRST + i).find(i => !done.has(i))
  if (next == null){ over = true; let s = clock + falls*10, best = +(localStorage['christmas-lights-roof'] || 1e9); if (s < best) localStorage['christmas-lights-roof'] = s; hint(`The whole row is lit: ${time(clock)}, ${falls} ${falls == 1 ? 'fall' : 'falls'}.\n${s < best ? 'Your best yet.' : 'Your best counts as ' + time(best) + ' with falls.'}`, 1e9) }
  else hint(`Lit! ${MORE} ft more string.`, 2.5)
}
function dark(h){ done.delete(h); have -= MORE; look.house(h, {windows: false, lights: false}); for (let c of clips) if (c.mark?.h == h && c.span) c.span.lit = -1 }
const time = s => `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2, '0')}`

// ---- the guide: what to do next, one thing at a time, and where. 0 look, 1 walk, 2 clip, 3 step off, 4 climb back, 5 the rest
const touchy = () => document.documentElement.classList.contains('touch'), hanging = () => !P.haul && !P.hold && (live.lock && !P.on || P.on && P.f.y < 9)
const ends = [], climbs = []
function endOf(h){ return ends[h] ||= (() => { let z = spawn(h).z; for (let x = houses[h].x + 15; x > houses[h].x; x -= .1){ let y = topAt(x, z, 19, 9); if (y > 9) return V(x, y, z) } return spawn(h) })() }
// places on the porch roof where a jump reaches the roof above
function climbsOf(h){ return climbs[h] ||= (() => {
  let keep = [P.f, P.yaw, P.on, P.crawl], out = []; P.on = P.crawl = false
  for (let x = houses[h].x0 - 1; x < houses[h].x1 + 1; x += 1) for (let z = 1; z > -9; z -= 1){ let y = topAt(x, z, 19, 9); if (y < 9 || Math.abs(hitN.y) < .8) continue; P.f = V(x, y + 2.4, z); P.yaw = 0; let e = findEdge(); if (e && e.to.y > y + 5 && e.to.y > 18 && Math.hypot(e.p.x - x, e.p.z - z) < 2.2) out.push({e, p: e.p, stand: V(x, y, z)}) }
  ;[P.f, P.yaw, P.on, P.crawl] = keep; return out })() }
function guide(){
  let tch = touchy() || isTouch, key = (a, b) => tch ? b : a, far = p => Math.hypot(p.x - P.f.x, p.z - P.f.z), h = goal()
  if (h == null || over) return null
  if (lesson == 0 && looked > .7) lesson = 1
  if (lesson == 4 && P.on && P.f.y > 9) lesson = 5, hint('Good. The string always holds you.', 2.2)
  if (lesson == 3 && live.lock && !P.on) lesson = 4
  let L = byHouse(h).filter(m => !m.clip), up = P.f.y > 18, cost = m => m.p.distanceTo(P.f) + (m.p.y > 18 != up ? 40 : 0), m = L.slice().sort((a, b) => cost(a) - cost(b))[0]
  if (lesson == 0) return {say: key(noLock ? 'Hold the mouse and drag to look around.' : 'Click, then move the mouse to look around.', 'Slide your right thumb to look around.'), at: m.p}
  if (!P.on && !P.hold && !P.haul && !live.lock && way && lesson != 0) return way.at ? way : null
  if (P.hold || P.haul) return way
  if (hanging()) return live.over && lesson > 4 ? {say: 'The string is letting you down to the roof.'} : {say: key('The string has you. Hold Space to climb.', 'The string has you. Hold climb.') + (lesson > 4 ? key('\nC lets string out.', '\nHold let out to go down.') : ''), climb: 1}
  if (lesson == 3){ let c = clips.at(-1).p; return {say: 'Now step off the edge. The string will hold you.', at: V(c.x, c.y + .6, c.z + 1.6), off: 1} }
  if (P.home < h && P.f.y > 9 && P.f.x < endOf(P.home).x + 2){       // on to the next house
    let e = endOf(P.home); if (up) return {say: 'Go off the edge to the porch roof.\nThe string lets you down.', at: V(clamp(P.f.x, houses[P.home].x0 + 5, e.x - 5), e.y + .5, e.z + .5)}
    let d = e.x - P.f.x; P.idle = d < 8 && P.on && Math.hypot(P.v.x, P.v.z) < 4 ? P.idle ?? T : null; if (P.idle != null && T - P.idle > .5) P.short = true; if (d > 11.5) P.short = false; if (P.short) return {say: 'Back to the ring first, for a run-up.', at: V(e.x - 13, e.y + 1, e.z)}; return d > 6.5 ? {say: key('Run at the ring: W and Shift.', 'Run at the ring: push your thumb far up.'), at: V(e.x + .5, e.y + 1, e.z), run: 1} : {say: key('Jump! Keep Space held to grab on.', 'Jump! Keep it held to grab on.'), at: V(e.x + .5, e.y + 1, e.z), run: 1, jump: 1}
  }
  let e = V(P.f.x, P.eye, P.f.z), near = m.p.distanceTo(e) < 7.4
  if (m.p.y > 18 && !up && !near){ let c = climbsOf(h).slice().sort((a, b) => a.stand.distanceTo(P.f) + a.stand.distanceTo(m.p)*.5 - b.stand.distanceTo(P.f) - b.stand.distanceTo(m.p)*.5)[0]
    if (c) return far(c.stand) > 2 ? {say: 'Next is the main roof. Go to the ring.', at: c.p} : {say: key('Face the ring. Hold Space to climb up.', 'Face the ring. Hold jump to climb up.'), at: c.p, edge: c.e} }
  if (lesson == 1 && near) lesson = 2
  if (lesson == 2 && !near) lesson = 1
  return near ? {say: key('Look at the ring and click to clip the string.', 'Look at the ring and tap clip.'), at: m.p, near: 1} : {say: lesson == 1 ? key('Walk to the ring: W A S D.', 'Walk to the ring: left thumb.') : 'Go to the ring.', at: m.p}
}

// ---- drawing the string: green wire, a bulb every foot
const CAP = 2600, wireG = new THREE.BufferGeometry, wp = new Float32Array(CAP*9), wc = new Float32Array(CAP*9), wi = []
for (let i = 0; i < CAP*3; i++) wc.set([[.05, .13, .07], [.09, .2, .11], [.03, .08, .05]][i%3], i*3)
wireG.setAttribute('position', new THREE.BufferAttribute(wp, 3)); wireG.setAttribute('color', new THREE.BufferAttribute(wc, 3)); wireG.setIndex(new THREE.BufferAttribute(new Uint32Array(CAP*18), 1))
const wire = new THREE.Mesh(wireG, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})); wire.frustumCulled = false; scene.add(wire)
const sockG = new THREE.CylinderGeometry(.042, .035, .14, 5), sock = new THREE.InstancedMesh(sockG, new THREE.MeshBasicMaterial({color: '#1d3a26'}), 1400); sock.frustumCulled = false; scene.add(sock)
function hang(a, b, len, sag, out, keep){       // a hanging curve of the right length, laid on whatever is under it
  let d = a.distanceTo(b), s = Math.sqrt(Math.max(0, .375*d*(len - d))), n = Math.max(1, Math.round(d)); if (s > 6) s = 6
  for (let i = out.length ? 1 : 0; i <= n; i++){ let u = i/n, k = 4*u*(1 - u)*s, p = V(a.x + (b.x - a.x)*u + sag.x*k, a.y + (b.y - a.y)*u + sag.y*k, a.z + (b.z - a.z)*u + sag.z*k); if (i && i < n){ push(p, .09); push(p, .09) } out.push(p) }
}
function strings(dt){
  let L = [], wn = 0, sn = 0, ix = wireG.index.array, iN = 0, m4 = new THREE.Matrix4
  let draw = (pts, lit, k0) => {      // nothing right in front of the eyes
    pts = pts.filter(p => p.distanceToSquared(cam.position) > 2)
    for (let i = 0; i < pts.length && wn < CAP; i++){
      let p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1, sx = -tz/l, sz = tx/l, r = clamp(p.distanceTo(cam.position)*.0016, .009, .022)      // quarter-inch wire, a little fatter far off so it can be seen
      if (l < .05) sx = 1, sz = 0
      wp.set([p.x + sx*r, p.y - r*.6, p.z + sz*r, p.x, p.y + r, p.z, p.x - sx*r, p.y - r*.6, p.z - sz*r], wn*9)
      if (i) for (let j = 0; j < 3; j++){ let A = (wn - 1)*3 + j, B = (wn - 1)*3 + (j + 1)%3; ix.set([A, B, B + 3, A, B + 3, A + 3], iN); iN += 6 } wn++
      if (i && sn < 1400){ m4.makeTranslation(p.x, p.y - .06, p.z); sock.setMatrixAt(sn++, m4); let c = rgb[(k0 + i)%5], v = lit(i); if (p.distanceToSquared(cam.position) > 1.2) L.push([p.x, p.y - .19, p.z, [c[0]*v, c[1]*v, c[2]*v], .075]) }
    }
  }
  let k = 0
  for (let c of clips) if (c.span){ let s = c.span; if (s.bounce || !s.pts.length){ s.bv += (-s.bounce*70 - s.bv*5)*dt; s.bounce += s.bv*dt; if (Math.abs(s.bounce) + Math.abs(s.bv) < .02) s.bounce = 0; s.pts = []; let sag = V(0, -1 - s.bounce*.6, 0), sum = 0; for (let i = 1; i < s.path.length; i++) sum += s.path[i].distanceTo(s.path[i - 1]); for (let i = 1; i < s.path.length; i++){ let d = s.path[i].distanceTo(s.path[i - 1]); hang(s.path[i - 1], s.path[i], d*s.len/sum, sag, s.pts) } }
    let age = s.lit < 0 ? -1 : T - s.lit; draw(s.pts, i => age*40 > i ? 1.15 : .16, k); k += s.pts.length }
  if (!P.down){
    let b = belt(), f = V(-Math.sin(P.yaw), 0, -Math.cos(P.yaw)), [round, at] = livePath(), pts = [], a = clips.at(-1).p, end = b.clone().addScaledVector(f, .55).add(V(-f.z*.45, -.35, f.x*.45)), acc = V(-P.v.x*.05, -1, -P.v.z*.05).normalize(); live.sag.lerp(acc, Math.min(1, dt*5))
    for (let d of [...live.piv.map(d => d.p), end]){ let l = a.distanceTo(d); hang(a, d, live.T > 30 ? l : l*1.02 + .15, live.sag, pts); a = d }
    draw(pts, () => .16, k)
  }
  wireG.setDrawRange(0, iN); wireG.attributes.position.needsUpdate = true; wireG.index.needsUpdate = true; sock.count = sn; sock.instanceMatrix.needsUpdate = true
  for (let m of marks) if (!m.clip && Math.abs(m.p.x - P.f.x) < 75) L.push([m.p.x, m.p.y + .1, m.p.z, m == aim?.m ? [1, 1, 1] : [.42, .46, .5], m == aim?.m ? .1 : .07])
  for (let i = pops.length; i--;) if (T - pops[i].t > .25) pops.splice(i, 1); else L.push([pops[i].p.x, pops[i].p.y, pops[i].p.z, [1, .8, .4], .12])
  look.bulbs(L, {moving: true})
}
const rgb = COLS.map(c => { let d = new THREE.Color(c); return d.getHex(THREE.SRGBColorSpace) }).map(n => [(n >> 16)/255, (n >> 8 & 255)/255, (n & 255)/255])

// ---- marks over the picture, readouts, controls
const oc = $('#over'), ox = oc.getContext('2d'); let W = 1, H = 1, dpr = 1
function resize(){ W = innerWidth; H = innerHeight; dpr = Math.min(2, devicePixelRatio || 1); oc.width = W*dpr; oc.height = H*dpr; cam.aspect = W/H; cam.fov = W < H ? 82 : 68; cam.updateProjectionMatrix() }
addEventListener('resize', resize); resize()
function overlay(){
  ox.setTransform(dpr, 0, 0, dpr, 0, 0); ox.clearRect(0, 0, W, H); if (P.down) return
  let to = p => { let d = p.clone().project(cam), v = p.clone().sub(cam.position).dot(cam.getWorldDirection(V(0, 0, 0))); return [(d.x + 1)*W/2, (1 - d.y)*H/2, v] }
  ox.lineWidth = 1.5; ox.strokeStyle = '#fff'; ox.fillStyle = '#fff'
  if (aim){ let [x, y, v] = to(aim.p); if (v > 0){ ox.globalAlpha = aim.m ? 1 : .55; ox.beginPath(); ox.arc(x, y, aim.m ? 13 : 7, 0, 7); ox.stroke(); if (aim.off){ ox.beginPath(); ox.moveTo(x - 5, y - 5); ox.lineTo(x + 5, y + 5); ox.moveTo(x + 5, y - 5); ox.lineTo(x - 5, y + 5); ox.stroke() } } }
  ox.globalAlpha = .8; ox.beginPath(); ox.arc(W/2, H/2, 1.7, 0, 7); ox.fill()
  // the one thing to go for: a ring, or an arrow when it is out of the picture
  if (way?.at){
    let [x, y, v] = to(way.at), ft = Math.round(way.at.distanceTo(cam.position)) + ' ft', m = 34, top = 150; ox.font = '14px system-ui'; ox.textAlign = 'center'; ox.shadowColor = '#000'; ox.shadowBlur = 4; ox.globalAlpha = 1
    if (v > 0 && x > m && x < W - m && y > top && y < H - 80){ let k = 1 - T*1.1%1; ox.lineWidth = 3; ox.beginPath(); ox.arc(x, y, 19, 0, 7); ox.stroke(); ox.globalAlpha = 1 - k; ox.beginPath(); ox.arc(x, y, 19 + 26*k, 0, 7); ox.stroke(); ox.globalAlpha = 1; if (!way.near) ox.fillText(ft, x, y + 38) }
    else { let d = way.at.clone().sub(cam.position).applyQuaternion(cam.quaternion.clone().invert()), a = Math.atan2(-d.y, d.x); if (v < 0 && Math.abs(d.y) < Math.abs(d.x)) a = d.x > 0 ? 0 : Math.PI; let r = Math.min(W/2 - 40, H/2 - 160, 230), X = W/2 + Math.cos(a)*r, Y = H/2 + Math.sin(a)*r; ox.save(); ox.translate(X, Y); ox.rotate(a); ox.beginPath(); ox.moveTo(18, 0); ox.lineTo(-10, -14); ox.lineTo(-10, 14); ox.fill(); ox.restore(); ox.fillText(ft, X - Math.cos(a)*30, Y - Math.sin(a)*30 + 5) }
    ox.shadowBlur = 0
  }
  ox.globalAlpha = 1
  if (touch0){ ox.globalAlpha = .4; ox.beginPath(); ox.arc(touch0[0], touch0[1], 44, 0, 7); ox.stroke(); ox.beginPath(); ox.arc(touch0[0] + pad.x*44, touch0[1] - pad.y*44, 18, 0, 7); ox.fill(); ox.globalAlpha = 1 }
}
const goal = () => { for (let i = FIRST; i <= LAST; i++) if (!done.has(i)) return i; return null }
$('#bar').innerHTML = ['house', 'left', 'string', 'falls', 'time'].map(k => `<div><small>${k}</small><b></b></div>`).join(''); const slot = [...$('#bar').querySelectorAll('b')]; let hudT = 0
function hud(){ let h = goal() ?? LAST, put = [`${h - FIRST + 1}/${LAST - FIRST + 1}`, byHouse(h).filter(m => !m.clip).length, Math.max(0, Math.round(have - used() - livePath()[0] - livePath()[1].distanceTo(belt()))) + ' ft', falls, time(clock)]; put.forEach((t, i) => { if (slot[i].textContent !== String(t)) slot[i].textContent = t }) }
const btn = (label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = inner; b.onclick = () => { snd.start(); f(b); b.blur() }; $('#top').append(b) }, svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'>${d}</svg>`
const ON = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>', OFF = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>'
btn('start over', svg('<path d="M5 12a7 7 0 107-7H7M10 2L7 5l3 3"/>'), () => reset()); btn('sound', svg(ON), b => { snd.off = !snd.off; b.innerHTML = svg(snd.off ? OFF : ON) })

const press = (down) => { if (down && !jumpHeld) jumpAt = T; jumpHeld = down }, turn = (dx, dy, k) => { looked += Math.hypot(dx, dy)*k; P.yaw -= dx*k; P.pitch = clamp(P.pitch - dy*k, -1.5, 1.5) }
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey) return; if (e.code == 'Space'){ e.preventDefault(); if (!e.repeat) press(true) } else if (e.code == 'KeyE') grabHeld = true; else if (e.code == 'KeyR' && !e.repeat && P.down == 0) back(); if (/^Arrow/.test(e.code)) e.preventDefault(); keys[e.code] = true; snd.start() })
addEventListener('keyup', e => { if (e.code == 'Space') press(false); if (e.code == 'KeyE') grabHeld = false; keys[e.code] = false })
addEventListener('blur', () => { for (let k in keys) keys[k] = false; press(false); grabHeld = false; pad.x = pad.y = pad.run = 0 })
const locked = () => document.pointerLockElement == canvas; let drag = null, touch0 = null, moveId = null, lookId = null, lookAt = null, noLock = false
canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('mousedown', e => { snd.start(); if (e.button == 2){ grabHeld = true; return } if (e.button) return
  if (locked()) return clip(); drag = {x: e.clientX, y: e.clientY, far: 0}
  if (!noLock) try { let p = canvas.requestPointerLock(); p?.catch?.(() => noLock = true) } catch (e){ noLock = true } })
document.addEventListener('pointerlockerror', () => noLock = true); let lockT = 0; document.addEventListener('pointerlockchange', () => { lockT = performance.now(); if (locked()) drag = null })
addEventListener('mousemove', e => { if (locked()){ if (performance.now() - lockT > 60) turn(clamp(e.movementX, -200, 200), clamp(e.movementY, -200, 200), .0021) } else if (drag){ let dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY; turn(dx, dy, .005) } })
addEventListener('mouseup', e => { if (e.button == 2) grabHeld = false; else if (drag){ if (noLock && drag.far < 5) clip(); drag = null } })
if (isTouch) document.documentElement.classList.add('touch')
addEventListener('touchstart', () => document.documentElement.classList.add('touch'), {once: true, passive: true})
canvas.addEventListener('touchstart', e => { e.preventDefault(); snd.start(); for (let t of e.changedTouches) if (t.clientX < W*.45 && moveId == null) moveId = t.identifier, touch0 = [t.clientX, t.clientY]; else if (lookId == null) lookId = t.identifier, lookAt = [t.clientX, t.clientY] }, {passive: false})
canvas.addEventListener('touchmove', e => { e.preventDefault(); for (let t of e.changedTouches) if (t.identifier == moveId){ let x = (t.clientX - touch0[0])/44, y = -(t.clientY - touch0[1])/44, l = Math.hypot(x, y); if (l > 1) x /= l, y /= l; pad.x = x; pad.y = y; pad.run = l > 1.6 } else if (t.identifier == lookId){ turn(t.clientX - lookAt[0], t.clientY - lookAt[1], .0065); lookAt = [t.clientX, t.clientY] } }, {passive: false})
const lift = e => { for (let t of e.changedTouches) if (t.identifier == moveId) moveId = touch0 = null, pad.x = pad.y = pad.run = 0; else if (t.identifier == lookId) lookId = null }; canvas.addEventListener('touchend', lift); canvas.addEventListener('touchcancel', lift)
{ let j = $('#jump'), h = $('#hand'), t = 0, on = (b, f, g) => { b.addEventListener('pointerdown', e => { e.preventDefault(); snd.start(); b.classList.add('down'); f() }); for (let k of ['pointerup', 'pointercancel']) b.addEventListener(k, () => { if (b.classList.contains('down')) b.classList.remove('down'), g(k) }) }
  on(j, () => press(true), () => press(false)); on(h, () => { t = performance.now(); if (hanging()) letOut = true, t = 0; else grabHeld = true }, k => { grabHeld = letOut = false; if (k == 'pointerup' && t && performance.now() - t < 260) clip() }) }

// ---- frame
let last = 0, acc = 0, cpu = [], hold = false
function camera(dt){
  let tall = P.crawl || P.haul ? 3 : 5.3; P.tall += (tall - P.tall)*Math.min(1, dt*9); P.dipV += (-P.dip*170 - P.dipV*19)*dt; P.dip += P.dipV*dt; P.dip = clamp(P.dip, -2.2, .4)
  P.sink += ((P.down ? 1 : 0) - P.sink)*Math.min(1, dt*(P.down ? 12 : 30)); let y = P.f.y + P.tall*(1 - P.sink) + .7*P.sink; if (P.on || P.haul) P.eye += (y - P.eye)*Math.min(1, dt*22); else P.eye = P.eye + (y - P.eye)*Math.min(1, dt*45)
  let speed = Math.hypot(P.v.x, P.v.z), k = P.on ? Math.min(1, speed/9)*.045 : 0; cam.position.set(P.f.x, P.eye + P.dip + Math.sin(P.bob*2.1)*k, P.f.z); cam.rotation.set(P.pitch, P.yaw, 0); cam.updateMatrixWorld()
}
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.1, (now - last)/1000); last = now; let c0 = performance.now()
  if (!hold){ acc += dt; let n = 0; while (acc >= DT && n++ < 12){ step(DT); acc -= DT } if (acc > DT) acc = 0 }
  camera(dt); aim = tick && !P.down ? findAim() : null; strings(Math.min(.03, dt)); overlay()
  way = P.down ? null : guide(); let line = msgT > 0 ? msg : way?.say || ''; if (line != say) $('#say').textContent = say = line
  if (touchy()){ let on = hanging(), a = on ? 'let out' : 'clip', b = on ? 'climb' : 'jump'; if ($('#hand').textContent != a) $('#hand').textContent = a; if ($('#jump').textContent != b) $('#jump').textContent = b }
  if ((hudT += dt) > .1) hudT = 0, hud()
  $('#black').style.opacity = P.down ? clamp((.45 - P.down)*3, 0, 1) : 0; let c1 = performance.now(); if (cpu.push(c1 - c0) > 240) cpu.shift()
  look.frame(cam, true)
}
await Promise.all([FIRST - 1, FIRST, FIRST + 1].map(solid)); reset(); resize(); requestAnimationFrame(t => { last = t; frame(t) })
for (let i = FIRST + 2; i <= LAST; i++) await solid(i)
await solid(FIRST - 2)
window.__roof = {pad, get way(){ return way }, get lesson(){ return lesson }, set lesson(v){ lesson = v }, get say(){ return say }, get over(){ return over }, climbsOf, endOf, get P(){ return P }, get live(){ return live }, get clips(){ return clips }, get done(){ return done }, get falls(){ return falls }, get aim(){ return aim }, get cpu(){ return cpu }, get T(){ return T }, keys, marks, press, grab: v => grabHeld = v, clip, step, back, reset, topAt, spawn, findEdge, houses, look, pause: v => hold = v, addClip, cam, push, used, get have(){ return have }, set have(v){ have = v }, ready: true}
