// One wobbly ladder and a coil of lights, on the real houses. Feet, and the same coordinates as street.js.
import * as THREE from './three.module.min.js'
import {loadStreet, loadHouse, runs, houses, landY, Geo} from './street.js?5'
import {openLook} from './street-look.js?6'
import './tries.js'

const canvas = document.getElementById('c'), $ = s => document.querySelector(s), V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), START = 19
const cam = new THREE.PerspectiveCamera(30, 1, .5, 6000), view = {x: 0, y: 8, w: 28}
let now_ = 0

// ---- the street
const HOME = new URL('.', import.meta.url), json = u => fetch(new URL(u, HOME)).then(r => r.json())
const [{mask}, look, street, yard] = await Promise.all([loadStreet('e'), openLook(canvas, {side: 'e', at: [243, 9, 40]}), json('street/e.json?5'), json('street-look/scene/plants.json')]).catch(e => { $('#say').textContent = e.message; throw e })
look.clear(15, {yard: true}); look.bright(1.7)
// nothing taller than a hedge between you and the ladder
look.V.plantsOff = {skip: t => t.p && (z => z > -1.5 && z < 66 && ((t.p.h || 0) > 4.2 || t.p.kind == 'tree'))(look.toGame(t.o)[2])}

// what the ladder stands on: concrete is firm and slick, dead leaves slide, wet winter lawn gives, a planting bed gives more
const inside = (R, x, y) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if (R[i][1] > y != R[j][1] > y && x < (R[j][0] - R[i][0])*(y - R[i][1])/(R[j][1] - R[i][1]) + R[i][0]) c = !c; return c }
const GROUND = {concrete: {mu: .3, sink: 0}, leaves: {mu: .2, sink: .7}, lawn: {mu: .55, sink: 1}, bed: {mu: .5, sink: 2}}
function groundKind(x, z){
  let i = Math.floor(x + 640), j = Math.floor(z + 60); if (i >= 0 && i < 1280 && j >= 0 && j < 160 && mask[(j*1280 + i)*4 + 1] > 128) return 'concrete'
  let [e, n] = look.toWalk([x, 0, z]); if (yard.beds.some(b => b.ring && inside(b.ring, e, n))) return 'bed'
  let l = yard.lawns.find(b => b.ring && inside(b.ring, e, n)); return (l?.litter ?? yard.lawn.litter) > .42 ? 'leaves' : 'lawn'
}
const bushes = street.plants.filter(p => p[0] != 'tree').map(([k, x, z, h, r]) => ({x, z, h, r: Math.min(r, h*.8), y: landY(x, z)}))

// ---- how far forward each house reaches, on a one foot grid, and the steps a ladder's feet can stand on
const GX = 1280, GY = 56, depth = new Float32Array(GX*GY).fill(-99), solid = new Map
const known = new Map
async function survey(h){ // the walls and steps of one house, without the old snow caps
  if (known.has(h) || !houses[h]) return known.get(h); let ok; known.set(h, new Promise(r => ok = r))
  let g = await loadHouse(h), P = g.attributes.position.array, K = g.attributes.aK.array, I = g.index.array, low = []
  for (let t = 0; t < I.length; t += 3){
    if (K[I[t]*3] == 4) continue
    let [a, b, c] = [I[t]*3, I[t + 1]*3, I[t + 2]*3], n = Math.ceil(Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1]))*1.5) || 1
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++){
      let u = i/n, v = j/n, w = 1 - u - v, X = P[a]*w + P[b]*u + P[c]*v, Y = P[a + 1]*w + P[b + 1]*u + P[c + 1]*v, x = Math.floor(X + 640), y = Math.floor(Y)
      if (y < 0 || y >= GY || x < 0 || x >= GX) continue
      let k = y*GX + x, z = P[a + 2]*w + P[b + 2]*u + P[c + 2]*v; if (z > depth[k]) depth[k] = z
      if (Y < 5 && z > -3) low.push(X, Y, z)
    }
  }
  g.dispose(); solid.set(h, low); if (job && job.h == h) footing(); ok()
}

// ---- short sounds: creak, clip, crunch
let ac, out, muted = false, hiss
try { muted = !!localStorage['christmas-ladder-mute'] } catch (e){}
function wakeSound(){
  if (!ac){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A; out = ac.createGain(); out.gain.value = .35; out.connect(ac.destination); hiss = ac.createBuffer(1, ac.sampleRate*.4, ac.sampleRate); let d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1 }
  if (ac.state != 'running') ac.resume()
}
function beep(f0, f1, dur, vol = .5, type = 'triangle', at = 0){
  if (!ac || muted) return
  let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + dur)
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02)
}
function thump(freq, dur, vol){
  if (!ac || muted) return
  let s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime
  s.buffer = hiss; f.type = 'lowpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur)
}
let creakAt = 0
const creak = v => { if (simT < creakAt) return; creakAt = simT + .16 + Math.random()*.2; let f = 210 + Math.random()*90; beep(f, f*.8, .07, .1 + v*.25, 'sawtooth') }

// ---- jobs: each house's porch edge, then its gable or upper gutter
const lerp = (a, b, u) => a + (b - a)*u, PITCH = 1.6
function line(run){ // a run as points left to right
  let p = run.hooks.map(h => h.p.clone()); if (p[0].x > p.at(-1).x) p.reverse()
  return p.filter((d, i) => !i || d.x > p[i - 1].x + .05)
}
const jobs = []
for (let h of [19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 18, 17, 16, 15, 14, 13, 12]){
  let all = runs.filter(r => r.h == h && (r.name == 'gutter' || r.name == 'gable')).map(r => { let p = line(r), y = p.reduce((a, d) => a + d.y, 0)/p.length; return {p, y, w: p.at(-1).x - p[0].x, z: p[0].z} }).filter(d => d.w > 7.5)
  for (let set of [all.filter(d => d.y < 17), all.filter(d => d.y >= 17)]) if (set.length) jobs.push({h, high: set[0].y >= 17, ...set.sort((a, b) => b.w - a.w || b.z - a.z)[0]})
}
let job = null, jobN = 0, clips = [], order = []
const at = (x, k) => { let p = job.p, i = 1; while (i < p.length - 1 && p[i].x < x) i++; let a = p[i - 1], b = p[i]; return lerp(a[k], b[k], clamp((x - a.x)/(b.x - a.x), 0, 1)) }
const slope = x => (at(x + .3, 'y') - at(x - .3, 'y'))/.6
let floor = [], kinds = [], floorX = 0
const kindAt = x => GROUND[kinds[clamp(Math.round((x - floorX)*2), 0, kinds.length - 1)]] || GROUND.lawn
function footing(){ // the ground, or the porch steps, along the line the ladder's feet stand on
  let pts = solid.get(job.h) || [], x0 = job.p[0].x - 3, n = Math.ceil((job.w + 6)*2), f = Array.from({length: n}, (_, i) => landY(x0 + i/2, job.fz) + .04), step = f.slice()
  for (let k = 0; k < pts.length; k += 3) if (Math.abs(pts[k + 2] - job.fz) < .5){ let i = Math.round((pts[k] - x0)*2); if (f[i] != null) f[i] = Math.max(f[i], pts[k + 1]) }
  let top = f.map((_, i) => Math.max(...f.slice(Math.max(0, i - 2), i + 3)))
  kinds = top.map((v, i) => v > step[i] + .25 ? 'concrete' : groundKind(x0 + i/2, job.fz)); floor = top.map((_, i) => { let s = top.slice(Math.max(0, i - 1), i + 2); return s.reduce((a, b) => a + b, 0)/s.length }); floorX = x0
}
const floorAt = x => { let u = clamp((x - floorX)*2, 0, floor.length - 1.001), i = Math.floor(u); return lerp(floor[i], floor[i + 1], u - i) }

// ---- the ladder and the person, in the plane the ladder leans in: x along the house, r up the ladder's slope
// The ladder is a rigid body on two feet in the yard, held at the top only by rubbing on the gutter.
// The person is a weight on a springy tether to the rung they stand on, so every lean pushes back on the ladder.
const G0 = 32.2, STEP = 1/480, WIDE = .78, ML = 1.15, MP = 5.4, SMAX = 2.9, HOLD = .24
const T = {hold: 62, kick: .4, mu: .52, muk: .34, kt: 230, grip: 3.55, sinkAt: .8, sink: .5, wp: 17, zp: .3, slide: .022, hopY: 6.6, hopX: 4.6}
const L = {x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, len: 14, lc: 13}, P = {x: 0, y: 0, vx: 0, vy: 0, s: 0, sv: 0, h: 0}
const inp = {x: 0, y: 0, reach: null}
let mode = 'on', simT = 0, anchor = null, sliding = false, feet = [], cool = 0, off = 0, lift = 0, carryT = 0, stride = 0, load = 1, away = null, hold = 0, aimed = null, tug = 0, downT = 0
const stats = {t: 0, moves: 0, falls: 0, lean: 0, going: false}
let out_ = 0

function geom(x){ // the slope the ladder leans at
  let gy = floorAt(x), y = at(x, 'y') - .15, z = at(x, 'z') + .25, len = Math.hypot(y - gy, job.fz - z)
  return {gy, len, s: (y - gy)/len, c: (job.fz - z)/len}
}
let F = null // geometry at the feet, refreshed each step
const LP = (u, v) => { let q = v - L.len/2, c = Math.cos(L.a), s = Math.sin(L.a); return [L.x + u*c + q*s, L.y - u*s + q*c] }
const toLocal = (X, R) => { let dx = X - L.x, dy = R - L.y, c = Math.cos(L.a), s = Math.sin(L.a); return [dx*c - dy*s, dx*s + dy*c + L.len/2] }
const world = (X, R, n = 0) => V(X, F.gy + lift + R*F.s + n*F.c, job.fz - R*F.c + n*F.s)
const plane = p => [p.x, (p.y - F.gy)*F.s + (job.fz - p.z)*F.c]

function setJob(n){
  jobN = (n + jobs.length)%jobs.length; job = jobs[jobN]
  // the feet stand out from the wall; an upper ladder also has to clear the porch below it
  let y = job.p.reduce((a, d) => Math.max(a, d.y), 0), z = Math.max(...job.p.map(d => d.z)), low = jobs.find(d => d.h == job.h && !d.high)
  job.fz = z + (y - .5)*.27; if (job.high && low){ let lz = Math.max(...low.p.map(d => d.z)) + 1, ly = low.y; job.fz = Math.max(job.fz, z + (lz - z)*y/(y - ly)) }
  footing(); clips = []; order = []
  let D = 0; for (let i = 1; i < job.p.length; i++) D += job.p[i].distanceTo(job.p[i - 1])
  let k = Math.round(D/PITCH), gap = D/k
  for (let i = 0, j = 1, run = 0; i <= k; i++){ let want = i*gap; while (j < job.p.length - 1 && run + job.p[j].distanceTo(job.p[j - 1]) < want) run += job.p[j].distanceTo(job.p[j - 1]), j++; let a = job.p[j - 1], b = job.p[j]; clips.push({p: a.clone().lerp(b, clamp((want - run)/a.distanceTo(b), 0, 1)), on: false, t: 0, sag: .1, v: 0}) }
  job.gap = gap; near = bushes.filter(b => b.x > job.p[0].x - 14 && b.x < job.p.at(-1).x + 14 && b.z > -8 && b.z < 30); Object.assign(stats, {t: 0, moves: 0, falls: 0, lean: 0, going: false}); done = 0
  buildLadder(); stand(job.p[0].x + Math.min(3.2, job.w*.2))
  survey(job.h); survey(job.h - 1); survey(job.h + 1); look.house(job.h, {lights: false, windows: true})
}
function stand(x){
  L.lc = 0; F = geom(x); L.lc = F.len; L.len = F.len + 1.1; Object.assign(L, {x, y: L.len/2, a: 0, vx: 0, vy: 0, w: 0})
  Object.assign(P, {x, y: 3.2, vx: 0, vy: 0, s: 0, sv: 0, h: 0}); mode = 'on'; plant(); lift = 0; loose = null; doll = null; out_ = 0; hold = 0; cool = 0; off = 0; newString()
}
function plant(){ anchor = null; feet = [{sink: .04, ax: null}, {sink: .04, ax: null}]; sliding = false }

// how the body folds as it leans out: hips and shoulders, in ladder coordinates
function body(s, h){ let hu = s*.72, hv = h + Math.sqrt(Math.max(1, 2.86*2.86 - hu*hu)), a = s*.33; return {hu, hv, a, su: hu + 1.7*Math.sin(a), sv: hv + 1.7*Math.cos(a)} }
const ARM = 2.05
function wantLean(U, V){ let d = Math.sign(U); for (let s = 0; s < SMAX; s += .08){ let b = body(d*s, P.h); if (Math.hypot(U - b.su, V - b.sv) < ARM) return d*s } return d*SMAX }

function step(dt){
  simT += dt; if (doll) return stepDoll(dt)
  if (stats.going && !done) stats.t += dt
  cool -= dt
  let foot = LP(0, 0)[0]; F = geom(foot)
  if (mode == 'carry'){
    carryT += dt; lift += ((inp.x ? .45 : 0) - lift)*Math.min(1, dt*9)
    let v = carryT > .3 ? inp.x*3.6 : 0; L.vx += (v - L.vx)*Math.min(1, dt*8)
    L.x = clamp(L.x + L.vx*dt, job.p[0].x + .6, job.p.at(-1).x - .6); F = geom(L.x); L.lc = F.len; L.len = F.len + 1.1; L.y = L.len/2; L.a = Math.sin(simT*7)*.012; P.x = L.x; P.y = 3.2; P.vx = L.vx; P.s = 0; stride += Math.abs(L.vx)*dt
    if (!inp.x && lift < .04){ mode = 'on'; lift = 0; L.a = 0; L.vx = L.vy = L.w = P.vx = P.vy = 0; plant(); stats.moves++; thump(700, .12, .8) }
    return
  }
  out_ = Math.abs(P.s) > 1.5 ? out_ + dt : Math.max(0, out_ - dt*4); if (out_ > .8) creak(.2) // hang out there and the top starts to creep along the wet gutter
  let xt = LP(0, L.lc)[0], tgtLen = geom(clamp(xt, job.p[0].x, job.p.at(-1).x)).len; L.lc += (tgtLen - L.lc)*Math.min(1, dt*6)
  let nl = L.lc + 1.1; L.y += (nl - L.len)/2; L.len = nl

  // climbing: each rung shifts your weight from foot to foot
  let top = L.lc - (job.high ? 3.5 : 4.35), climb = clamp(inp.y, -1, 1)*(inp.y > 0 ? 3.1 : 4.6)
  if (Math.abs(P.s) > .9) climb = 0
  let was = P.h; P.h = clamp(P.h + climb*dt, 0, top); if (P.h > .02) stats.going = true
  if (P.h != was){ stride += Math.abs(P.h - was); if (Math.floor(stride) != Math.floor(stride - Math.abs(P.h - was))) thump(1400, .04, .25) }
  // hop, or on the ground pick the ladder up and carry it
  if (inp.x && P.h < .05){ mode = 'carry'; carryT = 0; P.h = 0; stats.going = true; return }
  if (inp.x && cool < 0 && load > .3){ cool = .62; let v = T.hopX*inp.x; L.vx = v; P.vx = v; L.vy = P.vy = T.hopY; L.w = L.w*.4 + inp.x*T.kick*P.h/9; plant(); beep(150, 230, .08, .4) }

  // reach
  let want = 0, tgt = inp.reach && P.h > 1 ? inp.reach() : null; aimed = null
  if (tgt){ let q = toLocal(...tgt.at); want = wantLean(...q); aimed = tgt.clip; away = q } else { away = null; if (P.h > .5) want = clamp(-L.a*4, -.7, .7) }
  P.sv += (clamp((want - P.s)*6, -4, 4) - P.sv)*Math.min(1, dt*9); P.s += P.sv*dt
  let step_ = P.h != was ? .1*Math.sin(stride*Math.PI) : 0, b = body(P.s, P.h)
  let [tx, ty] = LP(P.s + step_, P.h + 3.2 - .12*P.s*P.s), M = L.w
  let tvx = L.vx + M*(P.y - L.y), tvy = L.vy - M*(P.x - L.x), k = MP*T.wp*T.wp, c = 2*T.zp*MP*T.wp
  let fx = (tx - P.x)*k + (tvx - P.vx)*c, fy = (ty - P.y)*k + (tvy - P.vy)*c, cap = 1500; fx = clamp(fx, -cap, cap); fy = clamp(fy, -cap, cap)
  let Fx = 0, Fy = -ML*G0, Tq = 0, push = (X, R, ax, ay) => { Fx += ax; Fy += ay; Tq += ax*(R - L.y) - ay*(X - L.x) }
  push(P.x, P.y, -fx, -fy)
  // the string from the last clip drags on you
  tug = 0
  if (order.length){ let c = plane(clips[order.at(-1)].p), dx = c[0] - P.x, dy = c[1] - P.y - 1.5, d = Math.hypot(dx, dy); if (d > 2){ tug = 3 + .9*d; fx += dx/d*tug; fy += dy/d*tug } }

  // feet: springy, they rub, and a foot that carries most of the weight sinks
  let W = (ML + MP)*G0, sum = 0
  feet.forEach((f, i) => {
    let [X, R] = LP(i ? WIDE : -WIDE, 0), vx = L.vx + L.w*(R - L.y), vy = L.vy - L.w*(X - L.x), pen = -f.sink - R; f.n = 0
    if (pen < 0){ f.ax = null; return }
    let n = Math.max(0, pen*5200 - vy*170), was = f.was || 0; f.n = n; sum += n
    if (f.ax == null) f.ax = X
    let fr = (f.ax - X)*2400 - vx*60, ground = kindAt(X), m = n*ground.mu; if (Math.abs(fr) > m) fr = Math.sign(fr)*m, f.ax = X
    push(X, R, fr, n); let over = Math.min(n/W, 1.3) - T.sinkAt; if (over > 0 && f.sink < .7) f.sink += over*T.sink*ground.sink*dt
  })
  load += (Math.min(1.5, sum/W) - load)*Math.min(1, dt*40)
  // top: held only by friction, less once it is moving
  let [X, R] = LP(0, L.lc), vx = L.vx + L.w*(R - L.y), x0 = job.p[0].x - .5, x1 = job.p.at(-1).x + .5
  if (X > x0 && X < x1){
    off = 0
    let N = load*W*(ML*L.len/2 + MP*Math.max(8, P.h + 3.2))/(ML + MP)/L.lc*T.grip/L.lc, wear = 1 - .6*clamp((out_ - .8)/2.2, 0, 1), m = N*(sliding ? T.muk : T.mu)*wear; if (anchor == null) anchor = X
    let fr = (anchor - X)*T.kt - vx*9
    if (Math.abs(fr) > m){ fr = Math.sign(fr)*m; anchor = X + fr/T.kt; sliding = true; creak(1) } else if (Math.abs(vx) < .25) sliding = false
    if (job.high) fr -= slope(X)*T.slide*W*load*.5
    push(X, R, fr, 0)
    if (!tgt && P.h > .5 && cool < .2) push(X, R, clamp(-(L.a*T.hold*15 + L.w*T.hold*4.5), -T.hold, T.hold), 0) // both hands free: you steady it, up to a point
  } else off += dt
  let I = ML*(L.len*L.len)/12
  L.vx += Fx/ML*dt; L.vy += Fy/ML*dt; L.w += Tq/I*dt; L.x += L.vx*dt; L.y += L.vy*dt; L.a += L.w*dt; L.w *= 1 - .25*dt
  P.vx += fx/MP*dt; P.vy += (fy/MP - G0)*dt; P.x += P.vx*dt; P.y += P.vy*dt
  if (Math.abs(L.a) > .1 && Math.abs(L.w) > .1) creak(.4)

  // hand on the clip long enough: it's on
  if (aimed != null && !clips[aimed].on){ let r = reachNow(); hold = r < .3 ? hold + dt : 0; if (hold > HOLD) clipOn(aimed) } else hold = 0
  if (Math.abs(L.a) > .33 || off > .12 || !isFinite(L.a)) fall()
}
// how far the hand is from what it is reaching for
function reachNow(){ if (!away) return 9; let [u] = toLocal(P.x, P.y), b = body(u, P.h); return Math.max(0, Math.hypot(away[0] - b.su, away[1] - b.sv) - ARM - .22) }
let done = 0
function clipOn(i){
  let c = clips[i]; c.on = true; rest = [...mouse]; c.t = now_; c.sag = .9; order.push(i); hold = 0; stats.lean = Math.max(stats.lean, Math.abs(away[0])); stats.going = true
  let n = order.length; beep(1500, 900, .035, .5, 'square'); beep(300*Math.pow(2, Math.min(n, 18)/12), 302*Math.pow(2, Math.min(n, 18)/12), .14, .35, 'triangle', .04); newString()
  if (n == clips.length){ done = simT; look.house(job.h, {lights: true}); beep(90, 60, .25, .8); beep(440, 442, .2, .4, 'square', .1); beep(660, 662, .3, .4, 'square', .2); score = Math.max(0, Math.round(feetUp()*20 + stats.lean*30 - stats.t*2 - stats.falls*50)); let k = 'christmas-ladder-' + jobN; try { was = +localStorage[k] || 0; if (score > was) localStorage[k] = score } catch (e){} }
}
let score = 0, was = 0
const feetUp = () => { let n = 0; for (let i = 1; i < clips.length; i++) n += clips[i].on && clips[i - 1].on; return n*(job.gap || 0) }

// ---- the loose string: last clip to the coil on your shoulder
const SEG = 26
let loose = null
function newString(){ if (!order.length){ loose = null; return } let a = clips[order.at(-1)].p, b = coilAt(); loose = {n: SEG, p: new Float32Array(SEG*3), q: new Float32Array(SEG*3), a, free: false}; for (let i = 0; i < SEG; i++){ let u = i/(SEG - 1); loose.p.set([lerp(a.x, b.x, u), lerp(a.y, b.y, u) - Math.sin(u*Math.PI)*.4, lerp(a.z, b.z, u) + .15], i*3) } loose.q.set(loose.p) }
const jt = {} // joints, world
const coilAt = () => jt.pel ? jt.pel.clone().lerp(jt.neck, .3).add(V(0, 0, .35)) : world(P.x, P.y, 1)
function stepRope(r, dt, a, b, len){
  let {p, q, n} = r, seg = len/(n - 1), g = G0*dt*dt
  for (let i = 0; i < n*3; i++){ let v = (p[i] - q[i])*.992; q[i] = p[i]; p[i] += v - (i%3 == 1 ? g : 0) }
  for (let it = 0; it < 9; it++){
    if (a) p.set([a.x, a.y, a.z], 0); if (b) p.set([b.x, b.y, b.z], n*3 - 3)
    for (let i = 0; i < n*3 - 3; i += 3){ let x = p[i + 3] - p[i], y = p[i + 4] - p[i + 1], z = p[i + 5] - p[i + 2], d = Math.hypot(x, y, z) || 1e-6; if (d < seg) continue; let f = (d - seg)/d*.5; x *= f; y *= f; z *= f; p[i] += x; p[i + 1] += y; p[i + 2] += z; p[i + 3] -= x; p[i + 4] -= y; p[i + 5] -= z }
  }
  if (a) p.set([a.x, a.y, a.z], 0); if (b) p.set([b.x, b.y, b.z], n*3 - 3)
  for (let i = 0; i < n*3; i += 3) keep(p, q, i, .12)
}
function keep(p, q, i, r){ // out of the snow and the house
  for (let b of near) if (Math.hypot(p[i] - b.x, p[i + 2] - b.z) < b.r && p[i + 1] < b.y + b.h && p[i + 1] > b.y + b.h*.35){ let v = p[i + 1] - q[i + 1]; if (v < -.03 && doll && simT > (b.t || 0)){ b.t = simT + .15; thump(2600, .14, .5); burst(p[i], p[i + 1], p[i + 2], 6, 3) } for (let k = 0; k < 3; k++) q[i + k] += (p[i + k] - q[i + k])*.12 }
  let g = landY(p[i], p[i + 2]) + .02 + r; if (p[i + 1] < g){ p[i + 1] = g; q[i + 1] = g; q[i] += (p[i] - q[i])*.35; q[i + 2] += (p[i + 2] - q[i + 2])*.35; return true }
  let x = Math.floor(p[i] + 640), y = Math.floor(p[i + 1]), d = x >= 0 && x < GX && y >= 0 && y < GY ? depth[y*GX + x] + r : -99; if (p[i + 2] < d && p[i + 2] > d - 3) p[i + 2] = q[i + 2] = Math.min(d, p[i + 2] + .05)
}

// ---- falling: person, ladder and coil turn into points and sticks
const NAMES = ['pel', 'neck', 'head', 'shL', 'shR', 'elL', 'elR', 'haL', 'haR', 'hiL', 'hiR', 'knL', 'knR', 'ftL', 'ftR'], IX = Object.fromEntries(NAMES.map((d, i) => [d, i]))
const BONES = 'pel neck,neck head,neck shL,neck shR,shL shR,pel shL,pel shR,pel hiL,pel hiR,hiL hiR,hiL shL,hiR shR,hiL neck,hiR neck,shL elL,elL haL,shR elR,elR haR,hiL knL,knL ftL,hiR knR,knR ftR'.split(',').map(d => d.split(' ').map(k => IX[k])), LENS = [1.7, .5, .55, .55, 1.1, 1.8, 1.8, .3, .3, .6, 1.8, 1.8, 1.75, 1.75, 1.05, 1, 1.05, 1, 1.45, 1.4, 1.45, 1.4]
const APART = [['head', 'pel', 1.7], ['knL', 'shL', 1.2], ['knR', 'shR', 1.2], ['knL', 'knR', .45], ['ftL', 'ftR', .4], ['ftL', 'hiL', 1], ['ftR', 'hiR', 1], ['haL', 'shL', .6], ['haR', 'shR', .6], ['elL', 'elR', .8]].map(([a, b, d]) => [IX[a], IX[b], d])
let doll = null
const puffs = []
let near = [] // bushes by the job
function burst(x, y, z, n, v){ for (let i = 0; i < n; i++){ let a = Math.random()*6.28, s = v*(.3 + Math.random()); puffs.push({x, y, z, vx: Math.cos(a)*s, vy: s*1.1, vz: Math.sin(a)*s*.7, t: 0, l: .4 + Math.random()*.5, r: .07 + Math.random()*.12}) } if (puffs.length > 260) puffs.splice(0, puffs.length - 260) }
function fall(){
  stats.falls++; pose(); beep(520, 130, .35, .4, 'sawtooth')
  let n = 15, p = new Float32Array((n + 4)*3), q = new Float32Array((n + 4)*3), dir = Math.sign(L.a) || 1, dt = STEP*2
  NAMES.forEach((k, i) => p.set([jt[k].x, jt[k].y, jt[k].z], i*3))
  let corner = [[-WIDE, 0], [WIDE, 0], [-WIDE, L.len], [WIDE, L.len]].map(([u, v]) => world(...LP(u, v))); corner.forEach((c, i) => p.set([c.x, c.y, c.z], (n + i)*3))
  for (let i = 0; i < n + 4; i++){ let R = i < n ? (p[i*3 + 1] - F.gy)/F.s : i < n + 2 ? 0 : L.len, X = p[i*3]; q[i*3] = p[i*3] - (L.vx + L.w*(R - L.y))*dt; q[i*3 + 1] = p[i*3 + 1] - (L.vy - L.w*(X - L.x))*dt; q[i*3 + 2] = p[i*3 + 2] - (.6 + R*.42)*dt }
  let coil = {n: 44, p: new Float32Array(132), q: new Float32Array(132)}; for (let i = 0; i < 44; i++){ let a = i*.75, c = coilAt(); coil.p.set([c.x + Math.cos(a)*.75, c.y - .2 + Math.sin(a)*.9, c.z + .1*Math.sin(i*1.7)], i*3); coil.q.set([coil.p[i*3] - (L.vx + L.w*7)*dt + (Math.random() - .5)*.05, coil.p[i*3 + 1] - .02, coil.p[i*3 + 2] - .02 - Math.random()*.03], i*3) }
  doll = {p, q, n, t: 0, hit: false, coil, quiet: 0, dir, grip: .3}; loose && (loose.free = false)
  // the last couple of clips come off with you
  for (let k = 0; k < 2 && order.length; k++){ let c = clips[order.pop()]; c.on = false; beep(1100, 500, .05, .4, 'square', .12 + k*.09) }
  if (loose && !order.length) loose.a = null
}
function stick(p, a, b, len, wa = .5, wb = .5, only = 0){ a *= 3; b *= 3; let x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.hypot(x, y, z) || 1e-6; if (only && d > len) return; let f = (d - len)/d; p[a] += x*f*wa; p[a + 1] += y*f*wa; p[a + 2] += z*f*wa; p[b] -= x*f*wb; p[b + 1] -= y*f*wb; p[b + 2] -= z*f*wb }
let even = 0
function stepDoll(){
  if (even ^= 1) return // half rate is plenty
  let dt = STEP*2, {p, q, n} = doll, g = G0*dt*dt; doll.t += dt
  let quick = 0
  for (let i = 0; i < p.length; i++){ let v = p[i] - q[i]; if (i < n*3) quick = Math.max(quick, Math.abs(v)/dt); v *= .9995; q[i] = p[i]; p[i] += v - (i%3 == 1 ? g : 0) }
  let D = Math.hypot(WIDE*2, L.len)
  for (let it = 0; it < 7; it++){
    BONES.forEach(([a, b], i) => stick(p, a, b, LENS[i])); APART.forEach(([a, b, d]) => stick(p, a, b, d, .5, .5, 1))
    stick(p, n, n + 1, WIDE*2); stick(p, n + 2, n + 3, WIDE*2); stick(p, n, n + 2, L.len); stick(p, n + 1, n + 3, L.len); stick(p, n, n + 3, D); stick(p, n + 1, n + 2, D)
    // hands hang on for a moment
    if (doll.t < doll.grip) for (let h of [IX.haL, IX.haR]){ let a = doll.dir > 0 ? n + 1 : n, u = clamp((P.h + 4.5)/L.len, 0, 1), k = h*3, A = a*3, B = A + 6; for (let j = 0; j < 3; j++) p[k + j] += (lerp(p[A + j], p[B + j], u) - p[k + j])*.3 }
  }
  for (let i = 0; i < n + 4; i++){
    let k = i*3, r = i < n ? (i < 3 || i > 8 && i < 11 ? .3 : .16) : .1, vy = (p[k + 1] - q[k + 1])/dt
    if (keep(p, q, k, r)){ if (vy < -7){ burst(p[k], p[k + 1], p[k + 2], Math.min(16, -vy*.6), Math.min(7, -vy*.22)); if (simT > doll.thump || !doll.thump){ doll.thump = simT + .09; thump(i < n ? 420 : 1500, .16, Math.min(1.4, -vy*.05)); if (i >= n) beep(700, 640, .12, .2, 'square') } } if (i < 3) doll.hit = true }
  }
  let e = V(p[0], p[1] + .3, p[2]); stepRope(doll.coil, dt, e, null, 30); if (loose) stepRope(loose, dt, loose.a, e, loose.a ? Math.max(9, loose.a.distanceTo(e)*1.03) : 12)
  doll.quiet = quick < 1.2 ? doll.quiet + dt : 0
  if (doll.t > 1.1 && (inp.x || inp.y || inp.press) || doll.quiet > .7 && doll.t > 1.6 || doll.t > 4.5){ inp.press = 0; stand(clamp(LP(0, 0)[0], job.p[0].x + 1.5, job.p.at(-1).x - 1.5)) }
}

// ---- drawing
const MAXW = 4000, wireG = new THREE.BufferGeometry, wP = new THREE.BufferAttribute(new Float32Array(MAXW*6), 3); wP.setUsage(THREE.DynamicDrawUsage); wireG.setAttribute('position', wP)
const wire = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({color: '#2c4a36'})); wire.frustumCulled = false; look.scene.add(wire)
const mat = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide})
// sockets on the wire, clips on the gutter, and what a landing kicks up: leaves and bits of grass
const many = (geo, color, n) => { let m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({color, side: THREE.DoubleSide}), n); m.frustumCulled = false; m.count = 0; look.scene.add(m); return m }
const sockets = many(new THREE.CylinderGeometry(.03, .03, .1, 6), '#24402e', 1200), hooksM = many(new THREE.BoxGeometry(.09, .16, .12), '#e8e4d8', 64), bits = many(new THREE.PlaneGeometry(.2, .15), '#a5713c', 260)
const m4 = new THREE.Matrix4, eu = new THREE.Euler, spot = (m, i, x, y, z, a = 0, b = 0) => m.setMatrixAt(i, m4.makeRotationFromEuler(eu.set(a, b, a*.7)).setPosition(x, y, z))
const COLS = ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c']
function layout(dt){
  let L = [], nw = 0, W3 = wP.array, ns = 0, bulb = (x, y, z, j) => { L.push([x, y - .13, z, COLS[j%5], .09]); if (ns < 1200) spot(sockets, ns++, x, y - .04, z) }
  let seg = (x, y, z, X, Y, Z) => { if (nw < MAXW) W3.set([x, y, z, X, Y, Z], nw++*6) }
  let hung = cl => {
    for (let i = 1; i < cl.length; i++){
      let a = cl[i - 1], b = cl[i]; if (!a.on || !b.on) continue; let sag = Math.max(a.sag, b.sag), px = a.p.x, py = a.p.y, pz = a.p.z + .12
      for (let k = 1; k <= 6; k++){ let u = k/6, x = lerp(a.p.x, b.p.x, u), y = lerp(a.p.y, b.p.y, u) - 4*u*(1 - u)*sag, z = lerp(a.p.z, b.p.z, u) + .12; seg(px, py, pz, x, y, z); px = x; py = y; pz = z }
      for (let k = 0; k < 2; k++){ let u = .25 + k*.5; bulb(lerp(a.p.x, b.p.x, u), lerp(a.p.y, b.p.y, u) - 4*u*(1 - u)*sag, lerp(a.p.z, b.p.z, u) + .14, i*2 + k) }
    }
  }
  let rope = (p, n, gap) => { let k = 0, need = .3; for (let i = 0; i < n*3 - 3; i += 3){ let x = p[i + 3] - p[i], y = p[i + 4] - p[i + 1], z = p[i + 5] - p[i + 2], l = Math.hypot(x, y, z); seg(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5]); while (need < l){ let u = need/l; bulb(p[i] + x*u, p[i + 1] + y*u, p[i + 2] + z*u, k++); need += gap } need -= l } }
  for (let c of clips){ c.v += ((.13 - c.sag)*90 - c.v*4)*dt; c.sag += c.v*dt }
  hung(clips); for (let j of finished) if (Math.abs(j.clips[0].p.x - view.x) < 90) hung(j.clips)
  if (loose) rope(loose.p, loose.n, .8)
  if (doll) rope(doll.coil.p, doll.coil.n, 1.5)
  else { let c = coilAt(), pts = []; for (let i = 0; i <= 33; i++){ let a = i*.76, r = .62 + .05*(i%4); pts.push(c.x + Math.cos(a)*r*.75 + .12, c.y + .1 + Math.sin(a)*r, c.z + .05*(i%3)) } rope(pts, 34, 1e9) }
  // a headlamp, so you can see the work and the work can see you
  while (L.length%6) L.push([0, -50, 0, '#000000', .001]); let h = jt.head; for (let k = 0; k < 6; k++) L.push([h.x + (doll ? 0 : .02*k), h.y + .5, h.z - (doll ? 0 : 1.1), '#c9b08a', .02])
  clips.forEach((c, i) => spot(hooksM, i, c.p.x, c.p.y + .04, c.p.z + .1)); hooksM.count = clips.length; hooksM.instanceMatrix.needsUpdate = true
  let k = 0; for (let i = puffs.length; i--;){ let p = puffs[i]; p.t += dt; if (p.t > p.l){ puffs.splice(i, 1); continue } p.vy -= 14*dt; p.vx *= 1 - 1.5*dt; p.x += p.vx*dt; p.y = Math.max(landY(p.x, p.z) + .05, p.y + p.vy*dt); p.z += p.vz*dt; spot(bits, k++, p.x, p.y, p.z, p.t*9 + i, i) } bits.count = k; bits.instanceMatrix.needsUpdate = true
  sockets.count = ns; sockets.instanceMatrix.needsUpdate = true; wireG.setDrawRange(0, nw*2); wP.needsUpdate = true; look.bulbs(L, {moving: true})
}
const finished = []

// ---- ladder: a base section and a fly section that slides up it
const FIB = new THREE.Color('#e0702c'), ALU = new THREE.Color('#c9d0d6'), RUB = new THREE.Color('#1c1d20')
let sect = [], ladderG = new THREE.Group; ladderG.matrixAutoUpdate = false; look.scene.add(ladderG)
function buildLadder(){
  sect.forEach(m => { ladderG.remove(m); m.geometry.dispose() })
  let y = Math.max(...job.p.map(d => d.y)), len = y*1.06 + 1.5, B = len*.62
  sect = [0, 1].map(k => {
    let g = new Geo(0), w = k ? WIDE - .13 : WIDE, n = k ? .13 : 0
    for (let s of [-1, 1]){ g.box(s*w - .06, 0, n - .13, s*w + .06, B, n + .02, FIB); if (!k) g.box(s*w - .13, -.08, -.22, s*w + .13, .16, .12, RUB); else g.box(s*w - .08, B - .3, n - .16, s*w + .08, B + .02, n + .05, RUB) }
    for (let v = .9; v < B - .2; v++) g.tube(V(-w, v, n - .055), V(w, v, n - .055), .062, .062, ALU, 0, 7)
    let m = new THREE.Mesh(g.done(), mat); ladderG.add(m); return m
  }); sect.B = B
}
const mtx = new THREE.Matrix4
function drawLadder(){
  let a, b, c
  if (doll){ let {p, n} = doll, at = i => V(p[(n + i)*3], p[(n + i)*3 + 1], p[(n + i)*3 + 2]); a = at(0).add(at(1)).multiplyScalar(.5); b = at(2).add(at(3)).multiplyScalar(.5); c = at(1).sub(at(0)) }
  else { a = world(...LP(0, 0)); b = world(...LP(0, L.len)); c = world(...LP(1, 0)).sub(a) }
  let y = b.sub(a).normalize(), z = c.normalize().cross(y).normalize(), x = y.clone().cross(z); mtx.makeBasis(x, y, z).setPosition(a); ladderG.matrix.copy(mtx); ladderG.matrixWorldNeedsUpdate = true
  sect[1].position.y = L.len - sect.B
}

// ---- the person: true size, seen from behind
const limbs = {}
{
  let coat = new THREE.Color('#c9a877'), jean = new THREE.Color('#5f6f8c'), boot = new THREE.Color('#3a2a1e'), skin = new THREE.Color('#b98266'), hat = new THREE.Color('#a0382e'), glove = new THREE.Color('#1b1b1e')
  let add = (name, f) => { let g = new Geo(0); f(g); let m = limbs[name] = new THREE.Mesh(g.done(), mat); m.matrixAutoUpdate = false; look.scene.add(m) }
  add('torso', g => { g.ball(V(0, .95, 0), V(.42, 1.15, .62), coat, 0, 16, d => d.y < 0 ? 1 + .1*d.y : 1); g.ball(V(0, .05, 0), V(.42, .42, .52), jean, 0, 14); g.ball(V(-.02, 1.85, 0), V(.27, .2, .3), coat, 0, 10) })
  add('head', g => { g.tube(V(0, -.1, 0), V(0, .2, 0), .17, .16, skin, 0, 8); g.ball(V(.03, .38, 0), V(.32, .41, .27), skin, 0, 14); g.ball(V(-.02, .55, 0), V(.36, .33, .31), hat, 0, 14); g.ball(V(-.02, .92, 0), V(.12, .12, .12), hat, 0, 8) })
  for (let s of 'LR'){
    add('thigh' + s, g => g.tube(V(0, 0, 0), V(0, 1.45, 0), .31, .23, jean, 0, 10)); add('shin' + s, g => { g.ball(V(0, 0, 0), V(.23, .23, .23), jean, 0, 8); g.tube(V(0, 0, 0), V(0, 1.35, 0), .23, .17, jean, 0, 10) })
    add('foot' + s, g => { g.ball(V(.2, .05, 0), V(.45, .17, .18), boot, 0, 10); g.tube(V(0, .1, 0), V(0, .5, 0), .2, .2, boot, 0, 8) })
    add('upper' + s, g => { g.ball(V(0, 0, 0), V(.25, .25, .25), coat, 0, 8); g.tube(V(0, 0, 0), V(0, 1.05, 0), .23, .18, coat, 0, 9) }); add('fore' + s, g => { g.ball(V(0, 0, 0), V(.18, .18, .18), coat, 0, 8); g.tube(V(0, 0, 0), V(0, .9, 0), .18, .13, coat, 0, 9); g.ball(V(0, 1, 0), V(.13, .18, .15), glove, 0, 8) })
  }
}
function ik(a, b, l1, l2, pole){ // the elbow or knee
  let d = b.clone().sub(a), D = clamp(d.length(), .3, l1 + l2 - .02); d.normalize(); let e = a.clone().addScaledVector(d, D), c = (l1*l1 + D*D - l2*l2)/(2*D), h = Math.sqrt(Math.max(0, l1*l1 - c*c)), n = pole.clone().addScaledVector(d, -pole.dot(d)).normalize()
  return [a.clone().addScaledVector(d, c).addScaledVector(n, h), e]
}
let handS = V(0, 0, 0), handOK = false
function pose(){
  let W3 = (u, v, n) => world(...LP(u, v), n), up = P.h > .3 && mode != 'carry', [u, v] = toLocal(P.x, P.y), s = up ? clamp(u, -3.3, 3.3) : 0, bob = clamp(v - (P.h + 3.2 - .12*P.s*P.s), -.5, .5), b = body(s, P.h), n = 1.05 + (up ? 0 : .5)
  jt.pel = W3(b.hu, b.hv + bob, n); jt.neck = W3(b.su, b.sv + bob, n - .1); let ax = [Math.cos(b.a), -Math.sin(b.a)]
  jt.head = W3(b.su + Math.sin(b.a*.5)*.5, b.sv + bob + Math.cos(b.a*.5)*.5, n - .15)
  jt.shL = W3(b.su - .55*ax[0], b.sv + bob - .1 - .55*ax[1], n - .1); jt.shR = W3(b.su + .55*ax[0], b.sv + bob - .1 + .55*ax[1], n - .1)
  jt.hiL = W3(b.hu - .27, b.hv + bob, n); jt.hiR = W3(b.hu + .27, b.hv + bob, n)
  let st = stride%2, lf = k => { let f = ((stride + k)%2 + 2)%2; return up ? Math.floor(P.h + .001) - (f < 1 ? 0 : 1) + (f < 1 ? 0 : f - 1)*1 + (P.h%1)*.2 + .1 : mode == 'carry' && inp.x ? Math.max(0, Math.sin((stride*1.6 + k)*Math.PI))*.35 + .15 : .15 }
  if (up && !inp.y){ var fl = P.h + .05, fr = P.h + .05 } else var fl = Math.max(.1, lf(0)), fr = Math.max(.1, lf(1))
  // leaning far, the outside leg comes off the rung
  let far = Math.max(0, Math.abs(s) - 1.5), A = W3(-.32 + (s < 0 ? s*far*.28 : 0), fl + (s < 0 ? far*.5 : 0), up ? .22 : 1.4), C = W3(.32 + (s > 0 ? s*far*.28 : 0), fr + (s > 0 ? far*.5 : 0), up ? .22 : 1.4), kp = V(0, .2, -1);
  [jt.knL, jt.ftL] = ik(jt.hiL, A, 1.45, 1.4, kp.clone().add(V(-.5, 0, 0))); [jt.knR, jt.ftR] = ik(jt.hiR, C, 1.45, 1.4, kp.clone().add(V(.5, 0, 0)))
  let railV = P.h + 4 + bob, side = away ? Math.sign(away[0]) || 1 : 0, rail = d => W3(d*WIDE, up ? railV - Math.abs(s)*.25 : 4.2, .1)
  let hL = side < 0 ? null : rail(side > 0 ? (s > 1 ? 1 : -1) : -1), hR = side > 0 ? null : rail(side < 0 ? (s < -1 ? -1 : 1) : 1)
  if (side){ let r = W3(away[0], away[1], .35); if (!handOK) handS.copy(side > 0 ? jt.haR || r : jt.haL || r); handOK = true; handS.lerp(r, .25); if (side > 0) hR = handS.clone(); else hL = handS.clone() } else handOK = false;
  [jt.elL, jt.haL] = ik(jt.shL, hL, 1.05, 1, V(-1, -.6, .5)); [jt.elR, jt.haR] = ik(jt.shR, hR, 1.05, 1, V(1, -.6, .5))
}
function drawGuy(){
  if (doll) NAMES.forEach((k, i) => (jt[k] ||= V(0, 0, 0)).fromArray(doll.p, i*3)); else pose()
  let right = jt.shR.clone().sub(jt.shL).normalize(), spine = jt.neck.clone().sub(jt.pel).normalize(), face = spine.clone().cross(right).normalize()
  let bone = (m, a, b, f = face) => { let y = b.clone().sub(a).normalize(), z = f.clone().cross(y); if (z.lengthSq() < .01) z = right.clone(); z.normalize(); let x = y.clone().cross(z); m.matrix.makeBasis(x, y, z).setPosition(a); m.matrixWorldNeedsUpdate = true }
  bone(limbs.torso, jt.pel, jt.neck); bone(limbs.head, jt.neck, jt.head)
  for (let s of 'LR'){
    bone(limbs['upper' + s], jt['sh' + s], jt['el' + s]); bone(limbs['fore' + s], jt['el' + s], jt['ha' + s]); bone(limbs['thigh' + s], jt['hi' + s], jt['kn' + s]); bone(limbs['shin' + s], jt['kn' + s], jt['ft' + s]); bone(limbs['foot' + s], jt['ft' + s], jt['kn' + s])
  }
}
let W = 1, H = 1
function resize(){ W = innerWidth; H = innerHeight; }
let PZ = 3
function place(dt, first){
  let tall = H > W, vh = Math.max(tall ? 27 : 19.5, 17*H/W); view.w += (vh*W/H - view.w)*(first ? 1 : Math.min(1, dt*3)); vh = view.w*H/W
  let who = doll ? jt.pel : world(P.x, P.y), reachX = away && !doll ? clamp(away[0]*.12, -1, 1) : 0
  let wx = who.x + reachX, wy = Math.max(F.gy + vh*(tall ? .3 : .385), who.y + (tall ? -1 : .6)), k = first ? 1 : 1 - Math.exp(-dt*(doll ? 6 : 3.5)); view.x += (wx - view.x)*k; view.y += (wy - view.y)*k; PZ += (job.fz - 1 - PZ)*k
  let back = Math.max(26, vh*1.35), jig = doll && doll.t < .8 && doll.hit ? .05 : 0
  cam.aspect = W/H; cam.fov = 2*Math.atan(vh/2/back)*180/Math.PI; cam.position.set(view.x + 4 + (Math.random() - .5)*jig, view.y - 1.5, PZ + back); cam.lookAt(view.x, view.y, PZ); cam.updateProjectionMatrix(); cam.updateMatrixWorld()
}
const toScreen = p => { let q = V(p.x, p.y, p.z).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*H/2] }

// ---- controls: hold to reach, buttons or keys to climb and hop
const mouse = [0, 0]
let rest = null // once a clip is on you straighten up, until the pointer moves on
const reaching = () => rest && Math.hypot(mouse[0] - rest[0], mouse[1] - rest[1]) < 14 ? null : (rest = null, pointerReach())
function pointerReach(){ // where the pointer is on the ladder's plane, snapped to a clip near it
  let best = null, d0 = Math.max(38, 1.15*W/view.w); clips.forEach((c, i) => { if (c.on) return; let q = toScreen(c.p), d = Math.hypot(q[0] - mouse[0], q[1] - mouse[1]); if (d < d0) d0 = d, best = i })
  if (best != null) return {clip: best, at: plane(clips[best].p)}
  let o = cam.position, r = V(mouse[0]/W*2 - 1, 1 - mouse[1]/H*2, .5).unproject(cam).sub(o), n = V(0, F.c, F.s), a = V(0, F.gy, job.fz), t = a.sub(o).dot(n)/r.dot(n), p = o.clone().addScaledVector(r, t)
  return {clip: null, at: plane(p)}
}
const press = () => { wakeSound(); if (doll) inp.press = 1; if (done && simT - done > .8){ next(); return true } }
function next(){ if (done) finished.push({clips, gap: job.gap}); setJob(jobN + 1); fresh = true }
let pid = null
canvas.addEventListener('pointerdown', e => { e.preventDefault(); if (press() || pid != null) return; pid = e.pointerId; try { canvas.setPointerCapture(pid) } catch (e){} mouse[0] = e.clientX; mouse[1] = e.clientY; rest = null; inp.reach = reaching })
canvas.addEventListener('pointermove', e => { if (e.pointerId == pid || pid == null) mouse[0] = e.clientX, mouse[1] = e.clientY })
const lift_ = e => { if (e.pointerId == pid) pid = null, inp.reach = null }
addEventListener('pointerup', lift_); addEventListener('pointercancel', lift_)
const KEYS = {ArrowLeft: ['x', -1], KeyA: ['x', -1], ArrowRight: ['x', 1], KeyD: ['x', 1], ArrowUp: ['y', 1], KeyW: ['y', 1], ArrowDown: ['y', -1], KeyS: ['y', -1]}, held = new Map
const sync = () => { inp.x = inp.y = 0; for (let [k, v] of held.values()) inp[k] = v }
addEventListener('keydown', e => { let k = KEYS[e.code]; if (!k) return; e.preventDefault(); if (e.repeat) return; if (press()) return; held.set(e.code, k); sync() }); addEventListener('keyup', e => { held.delete(e.code); sync() }); addEventListener('blur', () => { held.clear(); sync(); inp.reach = null; pid = null })
for (let b of document.querySelectorAll('#pad button')){ let k = KEYS[b.dataset.k]; b.addEventListener('pointerdown', e => { e.preventDefault(); if (press()) return; b.setPointerCapture(e.pointerId); held.set(b.dataset.k, k); sync() }); for (let t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { held.delete(b.dataset.k); sync() }) }
const icon = v => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>${v ? '<path d="M16.5 9.5l5 5M21.5 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'}</svg>`
$('#snd').innerHTML = icon(muted); $('#snd').onclick = e => { muted = !muted; try { localStorage['christmas-ladder-mute'] = muted ? 1 : '' } catch (e){} $('#snd').innerHTML = icon(muted); e.currentTarget.blur() }
$('#skip').onclick = e => { wakeSound(); next(); e.currentTarget.blur() }
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('resize', resize)
const text = {}, set = (id, v) => { if (text[id] !== v) $('#' + id).textContent = text[id] = v }

let last = performance.now(), acc = 0, ms = 0, msN = 0, drawMs = 0, fresh = true, paused = false; const gaps = []
function frame(now){
  requestAnimationFrame(frame)
  let raw = (now - last)/1000, dt = Math.min(.05, raw); last = now; now_ += dt; gaps.push(raw*1000); if (gaps.length > 600) gaps.shift()
  let t0 = performance.now(); if (!paused && look.ready) acc += dt; while (acc > STEP) step(STEP), acc -= STEP
  drawGuy(); if (!doll && loose) for (let i = 0; i < 4; i++) stepRope(loose, dt/4 || .001, loose.a, coilAt(), loose.a.distanceTo(coilAt())*1.05 + .7)
  let t1 = performance.now(); ms += t1 - t0; msN++
  drawLadder(); place(dt, fresh); fresh = false; layout(dt); look.frame(cam, true); drawMs += performance.now() - t1
  // ring on the clip under the pointer, closing onto it while the hand holds
  let near = !doll && !done && mouse[0] ? pointerReach().clip : null, ring = $('#ring'); ring.style.opacity = near != null ? .9 : 0
  if (near != null){ let q = toScreen(clips[near].p); ring.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) scale(${(1 - .6*hold/HOLD).toFixed(2)})` }
  set('ft', Math.round(feetUp()) + '/' + Math.round((clips.length - 1)*job.gap)); set('tm', Math.floor(stats.t/60) + ':' + String(Math.floor(stats.t%60)).padStart(2, '0')); set('mv', stats.moves); set('fl', stats.falls); set('ln', stats.lean.toFixed(1))
  set('say', !look.ready ? 'Loading' : done ? `${score}${score > was ? (was ? ', new best' : '') : `, best ${was}`}\nPress for the next one` : doll ? '' : stats.falls == 0 && jobN == 0 && !order.length ? (P.h < 3 ? 'Hold up to climb' : 'Hold on a clip to reach for it') : jobN == 0 && order.length > 2 && !stats.moves ? 'Out of reach? Climb down and carry the ladder, or hop it' : '')
}
resize(); setJob(0); pose(); requestAnimationFrame(frame)
window.__ladder = {L, P, T, inp, jobs, stats, step, STEP, setJob, next, plane, world, LP, toLocal, toScreen, reachNow, feetUp, view, finished, get order(){ return order }, get clips(){ return clips }, get doll(){ return doll }, get mode(){ return mode }, get done(){ return done }, get feet(){ return feet }, get job(){ return job }, look, cam, kinds: () => kinds, get ready(){ return look.ready && solid.has(job.h) }, set paused(v){ paused = v }, get ms(){ let v = {phys: ms/msN, draw: drawMs/msN, gpu: look.V.cost, quality: look.quality, frame: gaps.slice().sort((a, b) => a - b)[gaps.length >> 1]}; for (let k in v) v[k] = +(v[k] || 0).toFixed(2); ms = msN = drawMs = 0; gaps.length = 0; return JSON.stringify(v) }}
