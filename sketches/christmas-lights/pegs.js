// Pegs: drop a glass ornament down the front of a real house; every bulb it knocks comes on. Light all the red ones.
import * as THREE from './three.module.min.js'
import {loadStreet, runs, slots, houses} from './street.js?5'
import {openLook} from './street-look.js?6'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), {PI, sin, cos, abs, hypot, floor, round, min, max, sqrt} = Math
const canvas = document.getElementById('c'), over = document.getElementById('over'), ctx = over.getContext('2d'), $ = s => document.querySelector(s)
const cam = new THREE.PerspectiveCamera(24, 1, 5, 900), CZ = 100, BZ = 2      // the eye is 100 ft out; the board hangs 2 ft in front of the porch line

// ======== the street: look draws it, street.js says where the edges and windows are
await loadStreet('e')
let look = null
openLook(canvas, {side: 'e', mood: 'eve', at: [244, 16, 70]}).then(l => { look = l; l.clear(20, {yard: true}); l.bright(1.2); l.house('all', {lights: false, windows: false}) }).catch(e => { console.warn(e); say('The street did not load. Reload to try again.') })
const EY = 17, flat = p => { let k = (CZ - BZ)/(CZ - p.z); return [p.x*1, EY + (p.y - EY)*k, k] }

// ======== boards. Units are feet on the plane of the house front
const R = .42, BALL = .5, G = 17, SPEED = 25, DT = 1/240, HW = 14.2, NRED = 22, NBALL = 10
const PAL = [['#ffd08a'], ['#2fd04a', '#3b6cff', '#ffb21a'], ['#8fc4ff', '#dfeaff'], ['#ff5fc0', '#38e0ff', '#ffb21a'], ['#3b6cff', '#7ab8ff'], ['#2fd04a', '#ffffff']]
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296 }
function layout(h){
  let H = houses[h], mid = (H.x0 + H.x1)/2, S = [], px = x => mid + (x - mid)*(CZ - BZ)/(CZ - 0)
  let add = (pts, o = {}) => S.push({pts: pts.map(p => [p[0], p[1]]), ...o})
  let at = (x, y) => [mid + x, y]
  let line = (x0, y0, x1, y1, n, o) => add(Array.from({length: n}, (_, i) => at(x0 + (x1 - x0)*i/(n - 1), y0 + (y1 - y0)*i/(n - 1))), o)
  let swag = (x0, y0, x1, y1, d, n, o) => add(Array.from({length: n}, (_, i) => { let u = i/(n - 1); return at(x0 + (x1 - x0)*u, y0 + (y1 - y0)*u - 4*u*(1 - u)*d) }), o)
  let ring = (x, y, r, n, w = 0, o) => add(Array.from({length: n}, (_, i) => at(x + r*cos(i/n*2*PI), y + r*sin(i/n*2*PI))), {loop: 1, c: at(x, y), r, w, ...o})
  // the house's own edges first, seen from the eye
  let edge = (name, gap = 2.3, f = () => true) => runs.filter(r => r.h == h && r.name == name && r.hooks[0].p.z > -14 && f(r)).forEach(r => {
    let P = r.hooks.map(q => { let k = (CZ - BZ)/(CZ - q.p.z); return [mid + (q.p.x - mid)*k, EY + (q.p.y - EY)*k] }), out = [P[0]], d = 0
    let len = 0; for (let i = 1; i < P.length; i++) len += hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])
    let g = len/max(1, round(len/gap)); for (let i = 1; i < P.length; i++){ let a = P[i - 1], b = P[i], l = hypot(b[0] - a[0], b[1] - a[1]), u = g - d; while (u <= l + 1e-3){ out.push([a[0] + (b[0] - a[0])*u/l, a[1] + (b[1] - a[1])*u/l]); u += g } d = l - (u - g) }
    add(out, {name, real: 1})
  })
  let top = {17: 34, 18: 35, 19: 33.5, 20: 33, 21: 35, 22: 34, 23: 33.5}[h]
  if (h == 19){       // swags, gable to porch
    edge('gable'); edge('gutter'); edge('window', 1.9)
    swag(0, 31, 12.5, 19.5, -1, 7); swag(-10.5, 17.6, 0, 17.6, 2, 6); swag(1, 17.6, 12, 17.6, 2, 6); swag(-4, 27, 5.5, 27, 2.6, 6); swag(-7.5, 22.8, 9.5, 22.8, 1.6, 8)
    swag(-13, 9.8, -4, 11, 1.6, 5); swag(4, 11, 13, 9.8, 1.6, 5); swag(-12, 6, 12, 6, 1.4, 11); line(-1.2, 10.6, -1.2, 7.8, 2)
  } else if (h == 20){ // a net thrown over the whole front
    edge('gable'); edge('gutter')
    for (let j = 0; j < 11; j++){ let y = 29 - j*2.45, w = min(12.6, 4 + (29 - y)*1.02), n = round(w*2/3.3), o = j % 2 ? .5 : 0; if (abs(y - 13.8) < 1) continue; line(-w + o*3.3, y, -w + (n - 1 + o)*(w*2/n) + o, y, n) }
  } else if (h == 22){ // zigzags that throw it side to side
    edge('gutter'); edge('gable')
    line(-3, 31.5, 9.5, 28, 7); line(12.5, 26, -2, 23, 8); line(-12.5, 21, 5, 18, 9); line(12.8, 17.5, 0, 15, 7); line(-12.8, 14, -2, 11, 6); line(12.8, 11.5, 2, 9, 6); line(-12.8, 8.6, 0, 6, 7); line(12.6, 7, 4, 5, 5)
    line(-9, 26, -5, 29, 3); ring(7, 21.3, 1.7, 5, .9)
  } else if (h == 23){ // long icicles
    edge('gable'); edge('gutter')
    for (let i = -6; i <= 6; i++){ let x = i*2.05, t = 30 - abs(i)*1.75, n = [4, 6, 5][(i + 6) % 3]; line(x, t - (i & 1), x, t - (i & 1) - (n - 1)*2, min(n, 2 + floor((t - 15)/2)), {drip: 1}) }
    for (let i = -6; i <= 6; i++) line(i*2.05 + .3, 11.6 - (i & 1)*.9, i*2.05 + .3, [5.6, 7.8, 4.4][(i + 6) % 3], [4, 2, 4][(i + 6) % 3], {drip: 1})
  } else if (h == 18){ // wheels, turning
    edge('gutter')
    ring(0, 25, 4.2, 11, .45); ring(0, 25, 1.6, 4, -.9); ring(-8.4, 19.2, 3.2, 8, -.55); ring(8.4, 19.2, 3.2, 8, .55); ring(-7, 8, 3.1, 8, .5); ring(7, 8, 3.1, 8, -.5)
    add([[-3.4, 17.6], [-1.2, 16.8], [1.2, 16.8], [3.4, 17.6]].map(p => at(...p))); ring(0, 8.4, 1.7, 5, 1.1); swag(-13, 26, -6, 31, 1, 4); swag(6, 31, 13, 26, 1, 4); swag(-3, 5, 3, 5, 1, 4)
  } else {             // everything: a star, two spirals, wheels, swags
    add(Array.from({length: 20}, (_, i) => { let c = i/2, a = floor(c), f = c - a, q = k => { let r = k % 2 ? 2.2 : 5.2, t = PI/2 + k*PI/5; return [r*cos(t), 26.3 + r*sin(t)] }, A = q(a), B = q(a + 1); return at(A[0] + (B[0] - A[0])*f, A[1] + (B[1] - A[1])*f) }), {loop: 1, star: 1})
    edge('gutter'); edge('window', 2, r => r.hooks[0].p.y > 17 && r.hooks[0].p.y < 20)
    for (let s of [-1, 1]) add(Array.from({length: 9}, (_, i) => { let r = .9 + i*.36, t = i*.95; return at(s*(8.6 + r*cos(t)), 8 + r*sin(t)) }))
    ring(-10.2, 24, 2.2, 6, .7); ring(10.2, 24, 2.2, 6, -.7); ring(0, 8, 2, 6, .8); swag(-12.5, 17.5, 12.5, 17.5, 1.6, 11); swag(-4.5, 5, 4.5, 5, .8, 5)
  }
  // sills, porch caps: short hard ledges
  let led = slots.filter(s => s.h == h && s.type == 'win' && s.p.z > -10 && s.p.y > 4).map(s => { let k = (CZ - BZ)/(CZ - s.p.z), x = mid + (s.p.x - mid)*k, y = EY + (s.p.y - EY)*k; return [x - s.w*.42, y, x + s.w*.42, y] }).filter((a, i, L) => !L.slice(0, i).some(b => abs(a[0] - b[0]) < 3 && abs(a[1] - b[1]) < 1.5))
  if (h == 18) led = led.filter(l => l[1] > 27 || l[1] < 0); if (h == 20 || h == 22 || h == 23) led = led.slice(0, 2)
  return {h, mid, top, S, led}
}
const ORDER = [19, 20, 22, 23, 18, 21], NAMES = ['1112', '1116']
function build(i, seed){
  let b = layout(ORDER[i]), r = rng(seed), P = []
  b.S.sort((a, b) => !!b.w - !!a.w).forEach((s, si) => { s.id = si; s.k = []; let col = PAL[(si + i) % PAL.length]
    s.pts.forEach((p, j) => {
      let q = {x: p[0], y: p[1], s: si, a: s.w ? j/s.pts.length*2*PI : 0, type: 0, lit: 0, out: false, sx: 0, sy: 0, vx: 0, vy: 0, col: col[j % col.length], hits: 0}
      if (abs(q.x - b.mid) > HW - .5 || q.y < 3.4 || q.y > b.top + .6) return
      if (!s.w && P.some(o => { let so = b.S[o.s]; if (so.w) return abs(hypot(q.x - so.c[0], q.y - so.c[1]) - so.r) < 1.75; return hypot(o.x - q.x, o.y - q.y) < (so == s ? 1.2 : 1.62) })) return
      P.push(q) }) })
  P.forEach((q, j) => { q.i = j; b.S[q.s].k.push(q) })
  // nothing of the ledges inside a bulb's way
  b.led = b.led.filter(l => !P.some(q => b.S[q.s].w ? hypot((l[0] + l[2])/2 - b.S[q.s].c[0], l[1] - b.S[q.s].c[1]) < b.S[q.s].r + 1.8 : q.x > l[0] - .9 && q.x < l[2] + .9 && abs(q.y - l[1]) < 1.0))
  // reds spread out: of a few at random keep the one farthest from the others
  let red = [], pick = (t, L, min) => { let best, d = -1; for (let k = 0; k < 3; k++){ let q = P[floor(r()*P.length)]; if (q.type) continue; let e = L.length ? min(...L.map(o => hypot(o.x - q.x, o.y - q.y))) : 1; if (e > d) d = e, best = q } if (best) best.type = t, L.push(best) }
  while (red.length < min(NRED, floor(P.length*.3))) pick(1, red, Math.min)
  let sp = []; for (let t of [2, 3, 4, 2, 3, 4]) pick(t, sp, Math.min)
  return Object.assign(b, {P, n: red.length, ly: b.top + 5, gy: b.gy ?? 0, seed})
}
const place1 = (b, q, t) => { let s = b.S[q.s]; if (s.w){ let a = q.a + s.w*t; q.x = s.c[0] + s.r*cos(a); q.y = s.c[1] + s.r*sin(a) } }

// ======== the ornament's flight. World = {b, t, balls, on(event)}; the same code flies the preview
const WAG = {w: 2.5, y: 1.9}, wagX = (b, t) => b.mid + sin(t*.85)*9.6
function step(W, dt = DT){
  let {b} = W; W.t += dt
  for (let s of b.S) if (s.w && s.k.length) for (let q of s.k) place1(b, q, W.t)
  for (let B of W.balls){
    if (B.done) continue
    B.vy -= G*dt; B.x += B.vx*dt; B.y += B.vy*dt; B.age += dt
    let wall = HW - BALL; if (abs(B.x - b.mid) > wall && (B.x - b.mid)*B.vx > 0) B.vx *= -.82, B.x = b.mid + Math.sign(B.x - b.mid)*wall, W.on?.('wall', B)
    for (let q of b.P){
      if (q.out || W.ghost?.has(q)) continue
      let dx = B.x - q.x, dy = B.y - q.y, rr = BALL + (q.type ? R*1.18 : R); if (dx*dx + dy*dy > rr*rr) continue
      let d = hypot(dx, dy) || 1e-4, nx = dx/d, ny = dy/d, s = b.S[q.s], pvx = 0, pvy = 0
      if (s.w) pvx = -s.w*(q.y - s.c[1]), pvy = s.w*(q.x - s.c[0])
      let vn = (B.vx - pvx)*nx + (B.vy - pvy)*ny; B.x = q.x + nx*rr; B.y = q.y + ny*rr
      if (vn < 0){ let j = -vn + max(4, min(-vn*.68, 7 - vn*.27))      // a hard hit gives less back, so it stays among the bulbs
        ; B.vx += nx*j; B.vy += ny*j; let sp = hypot(B.vx, B.vy); if (sp > 34) B.vx *= 34/sp, B.vy *= 34/sp
        if (abs(nx) < .02) B.vx += (q.i % 2 ? .5 : -.5)      // never balance on the very top of one
        W.on?.('peg', B, q, -vn, nx, ny); let n = (B.seen.get(q) || 0) + 1; B.seen.set(q, n); if (n > 2 || B.age > 7) (W.ghost ||= new Set).add(q) } }
    for (let l of b.led){
      if (B.seen.get(l) > 4) continue
      let ex = l[2] - l[0], ey = l[3] - l[1], u = clamp(((B.x - l[0])*ex + (B.y - l[1])*ey)/(ex*ex + ey*ey), 0, 1), dx = B.x - l[0] - ex*u, dy = B.y - l[1] - ey*u, d = hypot(dx, dy); if (d > BALL + .1 || d < 1e-5) continue
      let nx = dx/d, ny = dy/d, vn = B.vx*nx + B.vy*ny; B.x += nx*(BALL + .1 - d); B.y += ny*(BALL + .1 - d)
      if (vn < 0){ let j = max(-vn*1.6, -vn + 2.5); B.vx += nx*j; B.vy += ny*j; if (abs(B.vx) < .8) B.vx += B.x > (l[0] + l[2])/2 ? .9 : -.9; W.on?.('ledge', B, l, -vn); let n = (B.seen.get(l) || 0) + 1; B.seen.set(l, n) } }
    let wx = wagX(b, W.t)
    if (!W.fever && B.y < b.gy + WAG.y + .2 && B.y > b.gy + .4 && B.vy < 0 && abs(B.x - wx) < WAG.w - .15){ B.done = 'wagon'; W.on?.('wagon', B) }
    else if (B.y < b.gy + BALL){ B.done = 'yard'; W.on?.('yard', B) }
    else if (B.age > 22) B.done = 'yard', W.on?.('yard', B)
  }
}
const newBall = (b, vx, vy) => ({x: b.mid, y: b.ly, vx, vy, age: 0, seen: new Map, trail: []})
function aimAt(b, x, y){       // the throw that goes through the pointer
  let dx = x - b.mid, dy = b.ly - y, s = SPEED, ax = max(.02, abs(dx)), k = G*ax*ax/(2*s*s), D = ax*ax - 4*k*(k - dy), t = D > 0 ? (-ax + sqrt(D))/(2*k) : dy/ax
  t = max(t, -.35); let c = 1/sqrt(1 + t*t); return [Math.sign(dx || 1)*s*c, -s*t*c]
}
function ghostRun(b, t, v, secs){      // where it would go: exact, on copies
  let W = {b, t, balls: [newBall(b, ...v)], ghost: new Set}, path = [], hits = 0; W.on = k => { if (k == 'peg') hits++ }
  for (let i = 0, n = secs*240; i < n && !W.balls[0].done && hits < 24; i++){ step(W); if (i % 5 == 4) path.push([W.balls[0].x, W.balls[0].y]) }
  for (let s of b.S) if (s.w) for (let q of s.k) place1(b, q, t); return path
}

// ======== a game: ten ornaments, one house
let B = null, idx = 0, W = {b: null, t: 0, balls: []}, mode = 'load', balls = 0, score = 0, shot = null, guide = 0, aim = [0, -SPEED], T = 0, fin = null, slow = 1, zoom = 0, zx = 0, zy = 0, lastRed = null, sh = 0
let best = {}; const KEY = 'christmas-lights-pegs'; try { best = JSON.parse(localStorage[KEY] || '{}') } catch (e){}
const left = () => B.P.filter(q => q.type == 1 && !q.lit).length, mult = n => n > B.n*.6 ? 1 : n > B.n*.4 ? 2 : n > B.n*.24 ? 3 : n > B.n*.12 ? 5 : 10
async function open(i, seed = Math.random()*1e9 | 0){
  idx = i; mode = 'load'; fin = null; zoom = 0; slow = 1; say('Loading the house'); sync()
  while (!look?.ready) await new Promise(f => setTimeout(f, 60)); if (idx != i) return
  B = build(i, seed); B.gy = look.height(B.mid, 9); W = {b: B, t: W.t, balls: [], on: event}; balls = NBALL; score = 0; guide = 0; shot = null; pops.length = parts.length = 0; aim = [0, -SPEED]
  look.house('all', {lights: false, windows: false}); lamps = ''; resize(); mode = 'aim'; path = null; say(TOUCH ? 'Drag to aim, let go to drop. Light every red bulb.' : 'Point and click to drop it. Light every red bulb.'); sync()
}
function drop(){
  if (mode != 'aim') return; mode = 'fly'; balls--; W.balls = [newBall(B, ...aim)]; W.ghost = null; W.fever = false; shot = {n: 0, pts: 0, reds: 0, back: false, last: null}; if (guide) guide--; path = null; snd.drop(); say(''); sync()
}
function light(q, wave){
  if (q.lit) return false; q.lit = T; if (!wave){ shot.n++; let n = left(), m = mult(n + (q.type == 1)); let p = (q.type == 1 ? 100 : q.type ? 50 : 10)*m; shot.pts += p; snd.note(shot.n); if (q.type == 1) shot.reds++, pop(q.x, q.y + 1, p + '', '#fff') } return true
}
function event(k, o, q, v, nx, ny){
  if (k == 'peg'){
    let f = clamp(v*.13, .3, 1.8); q.vx -= nx*f*7; q.vy -= ny*f*7; let s = B.S[q.s].k, j = s.indexOf(q); for (let d of [-1, 1]){ let n = s[j + d]; if (n) n.vx -= nx*f*3, n.vy -= ny*f*3 }
    spark(q.x, q.y, 4, q.type == 1 ? '#ff6a50' : q.col, v*.35)
    if (!light(q)){ snd.tick(); return }
    if (q.type == 1){ let l = shot.last; if (l && hypot(l[0] - o.x, l[1] - o.y) > 14 && o.y < l[1] + 30 && l[2] == o) shot.pts += 500, pop(q.x, q.y + 2.4, 'long shot 500', '#ffd08a'); shot.last = [q.x, q.y, o]; if (!left()) return finale(q) }
    if (q.type == 2 && W.balls.length < 6){ let sp = hypot(o.vx, o.vy); W.balls.push({...o, vx: -o.vx || 3, vy: o.vy, seen: new Map, trail: [], age: o.age}); pop(q.x, q.y + 1.6, 'split', '#ffd08a'); snd.split() }
    if (q.type == 3){ guide += 2; pop(q.x, q.y + 1.6, 'next path shown', '#ffd08a'); snd.split() }
    if (q.type == 4){ pop(q.x, q.y + 1.6, 'whole string', '#ffd08a'); snd.split(); let L = s.slice().sort((a, b) => abs(s.indexOf(a) - j) - abs(s.indexOf(b) - j)); L.forEach((n, i) => { if (n != q) queue.push([T + .05*i, () => { if (light(n)){ spark(n.x, n.y, 5, n.col, 3); if (n.type == 1 && !left() && !fin) finale(n) } }]) }) }
    sync()
  } else if (k == 'ledge') snd.knock(v); else if (k == 'wall') snd.knock(2)
  else if (k == 'wagon'){ if (!fin){ balls++; pop(o.x, B.gy + 4, 'ornament back', '#fff'); snd.back(); spark(o.x, B.gy + 2, 10, '#ffd08a', 5) } }
  else if (k == 'yard'){
    if (fin){ let i = clamp(floor((o.x - B.mid + HW)/(HW*2/5)), 0, 4), p = BUCK[i]; score += p; fin.got = i; pop(o.x, B.gy + 4.5, '+' + p, '#fff'); snd.back() } else snd.smash()
    spark(o.x, B.gy + .3, 16, '#ffb9ae', 6); sync()
  }
}
const BUCK = [1000, 2500, 5000, 2500, 1000], queue = []
function endShot(){      // what was lit steps out of the way
  for (let q of B.P) if (q.lit) q.out = true
  let p = shot.pts*max(1, shot.n); score += p; if (shot.n >= 15 && !fin) balls++, pop(B.mid, B.ly - 5, shot.n + ' bulbs: ornament back', '#ffd08a'), snd.back()
  if (fin) return
  if (!balls){ mode = 'over'; say(`Out of ornaments, ${left()} red ${left() == 1 ? 'bulb' : 'bulbs'} dark.`) }
  else { mode = 'aim'; say(shot.n ? `${shot.n} bulbs, ${p.toLocaleString()} points` : 'Nothing. Try the edges.') }
  path = null; sync()
}
function finale(q){
  fin = {t: T, x: q.x, y: q.y, got: -1, lit: false}; W.fever = true; mode = 'won'; snd.boom(); spark(q.x, q.y, 60, '#ffe2b0', 14); slow = .12
  let far = p => hypot(p.x - q.x, p.y - q.y); for (let p of B.P) if (!p.lit) queue.push([T + .25 + far(p)*.035, () => { light(p, true); p.out = true; spark(p.x, p.y, 3, p.col, 3) }])
  score += balls*2000
}
function done(){
  let b = best[idx] || 0; if (score > b) best[idx] = score; try { localStorage[KEY] = JSON.stringify(best) } catch (e){}
  say(`${balls} ${balls == 1 ? 'ornament' : 'ornaments'} to spare. ${score.toLocaleString()} points${score > b && b ? ', your best' : ''}.`); fin.done = true; sync()
}

// ======== sounds: struck glass, knocks, and one big noise at the end
const SC = [0, 2, 4, 7, 9]
const snd = {
  c: null, muted: false,
  wake(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (!this.c){ this.c = new A(); this.o = this.c.createDynamicsCompressor(); this.o.connect(this.c.destination) } if (this.c.state != 'running') this.c.resume() },
  tone(f, v, d, type = 'sine', f2 = f, at = 0){ let c = this.c; if (!c || this.muted) return; let o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (f2 != f) o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(this.o); o.start(t); o.stop(t + d + .02) },
  grit(v, d, f, at = 0){ let c = this.c; if (!c || this.muted) return; let n = c.sampleRate*d | 0, b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random()*2 - 1)*(1 - i/n)**3; let s = c.createBufferSource(), q = c.createBiquadFilter(), g = c.createGain(); q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.2; g.gain.value = v; s.buffer = b; s.connect(q); q.connect(g); g.connect(this.o); s.start(c.currentTime + at) },
  hz: n => 261.6*2**((SC[n % 5] + 12*floor(n/5))/12),
  note(n){ let f = this.hz(min(n - 1, 19)); this.tone(f, .3, .5, 'triangle'); this.tone(f*2.76, .07, .12); this.tone(f*.5, .1, .1) },
  tick(){ this.tone(1900, .05, .04) }, knock(v){ this.tone(230, min(.3, .06 + v*.012), .07, 'triangle', 130) }, drop(){ this.tone(520, .18, .09, 'triangle', 260) },
  split(){ this.tone(660, .16, .1, 'triangle'); this.tone(990, .16, .16, 'triangle', 990, .07) }, back(){ [0, 4, 7, 12].forEach((k, i) => this.tone(392*2**(k/12), .2, .2, 'triangle', undefined, i*.06)) }, smash(){ this.grit(.5, .16, 5200); this.grit(.3, .1, 2400, .03); this.tone(140, .2, .08, 'sine', 70) },
  hold(){ this.tone(98, .3, 1.3, 'triangle', 196) }, miss(){ this.tone(300, .2, .5, 'triangle', 120) },
  boom(){ this.tone(65, .8, .9, 'sine', 38); this.grit(.6, .5, 900); let ch = [[0, 4, 7], [5, 9, 12], [7, 11, 14], [12, 16, 19]]; for (let i = 0; i < 24; i++) this.tone(this.hz(i % 20), .13, .3, 'triangle', undefined, .1 + i*.045); ch.forEach((c, i) => c.forEach(k => { for (let o of [1, 2]) this.tone(130.8*o*2**(k/12), .085, i == 3 ? 2.6 : .5, 'sawtooth', undefined, .3 + i*.42) })); this.tone(55, .6, .5, 'sine', 40, 1.56) }
}

// ======== the picture. The house is only redrawn when a bulb changes; bulbs, wire and ornament are drawn over it
let WW = 1, HH = 1, dpr = 1, S0 = 20, cy = 16, tmp = V(0, 0, 0), dirty = true, path = null, lamps = '', pt = null
const TOUCH = matchMedia('(pointer: coarse)').matches
function resize(){
  WW = innerWidth; HH = innerHeight; dpr = min(2, devicePixelRatio || 1); over.width = WW*dpr; over.height = HH*dpr; if (!B) return
  let mt = WW > 700 ? 14 : 96, mb = 86, yb = B.gy - 1.6, yt = B.ly + 1.6; S0 = min(WW/(HW*2 + .8), (HH - mt - mb)/(yt - yb)); let spare = HH - mt - mb - S0*(yt - yb); cy = yb + (HH/2 - mb - spare*.45)/S0; sprites(); dirty = true; path = null
}
function camera(){
  let z = zoom*zoom*(3 - 2*zoom), k = 1 + z*(HH > WW ? 1.1 : 1.7); cam.aspect = WW/HH; cam.fov = 2*Math.atan(HH/2/(S0*k)/(CZ - BZ))*180/PI; cam.position.set(B.mid, EY, CZ)
  let sx = sh*sin(T*71)*.12, sy = sh*sin(T*83)*.12; cam.lookAt(B.mid + (zx - B.mid)*z + sx, cy + (zy - cy)*z + sy, BZ); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); PX = S0*k
}
let PX = 20
const scr = (x, y) => { tmp.set(x, y, BZ).project(cam); return [(tmp.x + 1)*WW/2, (1 - tmp.y)*HH/2] }
const unscr = (x, y) => { tmp.set(x/WW*2 - 1, 1 - y/HH*2, .5).unproject(cam).sub(cam.position); let k = (BZ - CZ)/tmp.z; return [B.mid + tmp.x*k, EY + tmp.y*k] }
// a bulb: glass drop in a green socket. Ordinary ones are plain smoky glass; targets are red with a white hoop; the three special ones are round with a mark
const SP = {}; let SK = 0
function sprite(key, r, f){ let c = document.createElement('canvas'), n = Math.ceil(r*2*3.4); c.width = c.height = n; let g = c.getContext('2d'); g.translate(n/2, n/2); g.scale(r, r); f(g); SP[key] = c }
function glass(g, col, r = 1, drop = true){
  g.fillStyle = '#23402c'; g.fillRect(-.3, -1.28*r, .6, .5); g.beginPath(); if (drop){ g.moveTo(0, 1.25*r); g.bezierCurveTo(.5*r, .85*r, .95*r, .3*r, .82*r, -.3*r); g.bezierCurveTo(.7*r, -.9*r, -.7*r, -.9*r, -.82*r, -.3*r); g.bezierCurveTo(-.95*r, .3*r, -.5*r, .85*r, 0, 1.25*r) } else g.arc(0, 0, r, 0, 7)
  let q = g.createRadialGradient(-.3*r, -.3*r, .1, 0, .1, 1.35*r); col.forEach((c, i) => q.addColorStop(i/(col.length - 1), c)); g.fillStyle = q; g.fill(); g.lineWidth = .1; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke()
  g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(-.34*r, -.32*r, .13*r, .26*r, .5, 0, 7); g.fill()
}
function sprites(){
  SK = S0*R*dpr*1.7
  sprite('0', SK, g => glass(g, ['#a9b6bd', '#56636c', '#2a3238'])); sprite('1', SK, g => { glass(g, ['#ff8a78', '#e3201a', '#7c0b0a'], 1.02); g.strokeStyle = '#fff'; g.lineWidth = .17; g.beginPath(); g.arc(0, .08, 1.46, 0, 7); g.stroke() })
  let mark = f => g => { glass(g, ['#ffe6a8', '#d99a2b', '#74480c'], 1.2, false); g.strokeStyle = g.fillStyle = '#1b1204'; g.lineWidth = .24; g.lineCap = g.lineJoin = 'round'; f(g) }
  sprite('2', SK, mark(g => { for (let x of [-.42, .42]){ g.beginPath(); g.arc(x, 0, .3, 0, 7); g.fill() } }))
  sprite('3', SK, mark(g => { for (let i of [-1, 0, 1]){ g.beginPath(); g.arc(i*.5, -.4*i*i + .25, .17, 0, 7); g.fill() } }))
  sprite('4', SK, mark(g => { g.beginPath(); g.moveTo(.2, -.75); g.lineTo(-.35, .1); g.lineTo(.3, 0); g.lineTo(-.2, .75); g.stroke() }))
  sprite('ball', BALL*S0*dpr*1.7, g => { let q = g.createRadialGradient(-.35, -.4, .05, 0, 0, 1); q.addColorStop(0, '#fff'); q.addColorStop(.18, '#dfe9f2'); q.addColorStop(.55, '#8fa3b5'); q.addColorStop(.85, '#4b5c6c'); q.addColorStop(1, '#c8d4de'); g.fillStyle = '#b08a3c'; g.fillRect(-.22, -1.2, .44, .35); g.strokeStyle = '#d8b25c'; g.lineWidth = .09; g.beginPath(); g.arc(0, -1.3, .17, 0, 7); g.stroke(); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.strokeStyle = 'rgba(190,40,30,.95)'; g.lineWidth = .17; g.beginPath(); g.ellipse(0, 0, .97, .3, 0, 0, PI); g.stroke(); g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.ellipse(-.38, -.42, .2, .13, -.7, 0, 7); g.fill() })
  for (let k in SP) if (k.startsWith('g')) delete SP[k]
}
const glow = c => { let k = 'g' + c; if (!SP[k]) sprite(k, 26, g => { let q = g.createRadialGradient(0, 0, 0, 0, 0, 1.6); q.addColorStop(0, '#fff'); q.addColorStop(.12, c); q.addColorStop(.3, c + '66'); q.addColorStop(1, c + '00'); g.fillStyle = q; g.fillRect(-1.7, -1.7, 3.4, 3.4) }); return SP[k] }
const img = (s, x, y, w, a = 0) => { if (a){ ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(s, -w/2, -w/2, w, w); ctx.restore() } else ctx.drawImage(s, x - w/2, y - w/2, w, w) }
const pops = [], parts = [], pop = (x, y, t, c) => pops.push({x, y, t, c, at: performance.now()/1000}), spark = (x, y, n, c, v) => { for (let i = 0; i < n && parts.length < 700; i++){ let a = Math.random()*2*PI, s = v*(.3 + Math.random()); parts.push({x, y, vx: cos(a)*s, vy: sin(a)*s + v*.4, c, t: .35 + Math.random()*.6, l: 1}) } }
let extra = null
function shine(){      // tell the street what is lit; it throws light on the siding
  let L = [], c = floor(T*7), e = fin && T - fin.t
  for (let q of B.P) if (q.lit){ let col = q.type == 1 ? '#ff3426' : q.type ? '#ffb21a' : q.col; if (e > 1.6 && (q.i + c) % 7 == 0) col = '#ffffff'; L.push([q.x, q.y, BZ, col, .1]) }
  if (e > .5){ extra ||= runs.filter(r => r.h == B.h && r.hooks[0].p.z > -14).flatMap((r, j) => { let o = []; r.hooks.forEach((h, i) => { let n = r.hooks[i + 1]; if (!n) return; let d = h.p.distanceTo(n.p); if (d > 5) return; for (let u = 0; u < 1; u += .7/max(.7, d)) o.push([h.p.x + (n.p.x - h.p.x)*u, h.p.y + (n.p.y - h.p.y)*u, h.p.z + (n.p.z - h.p.z)*u + .2, PAL[j % PAL.length][o.length % PAL[j % PAL.length].length], .085]) }); return o }); L.push(...extra.filter((p, i) => hypot(p[0] - fin.x, p[1] - fin.y) < (e - .5)*34 && (e < 1.6 || (i + c) % 5))) } else extra = null
  let key = L.length + (e > 1.6 ? ' ' + c : ''); if (key != lamps){ lamps = key; look.bulbs(L, {moving: !!fin}); dirty = true }
}
function draw(){
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, WW, HH); let u = PX, now = performance.now()/1000
  // side wires
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(190,200,190,.22)'; ctx.lineWidth = 1; for (let s of [-1, 1]){ ctx.beginPath(); ctx.moveTo(...scr(B.mid + s*HW, B.gy)); ctx.lineTo(...scr(B.mid + s*HW, B.top + 1)); ctx.stroke() }
  // wire from bulb to bulb
  for (let s of B.S){ if (s.k.length < 2) continue; ctx.strokeStyle = 'rgba(60,92,66,.95)'; ctx.lineWidth = max(1, u*.075); ctx.beginPath(); let k = s.loop ? [...s.k, s.k[0]] : s.k, p = null
    for (let q of k){ let a = scr(q.x + q.sx, q.y + q.sy + R*1.1); if (p && hypot(a[0] - p[0], a[1] - p[1]) < u*4.6) ctx.quadraticCurveTo((a[0] + p[0])/2, (a[1] + p[1])/2 + u*.35, a[0], a[1]); else ctx.moveTo(...a); p = a } ctx.stroke() }
  for (let l of B.led){ let a = scr(l[0], l[1]), b = scr(l[2], l[3]); ctx.lineWidth = u*.24; ctx.strokeStyle = '#1b1d1f'; ctx.beginPath(); ctx.moveTo(a[0], a[1] + u*.05); ctx.lineTo(b[0], b[1] + u*.05); ctx.stroke(); ctx.lineWidth = u*.11; ctx.strokeStyle = '#d9d4c6'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke() }
  let w = u*R*6.8/2*1.18
  for (let q of B.P){ let [x, y] = scr(q.x + q.sx, q.y + q.sy)
    if (!q.lit){ img(SP[q.type], x, y, u*R*6.8, clamp(q.sx*.8, -.7, .7)); continue }
    let c = q.type == 1 ? '#ff3426' : q.type ? '#ffb21a' : q.col, a = min(1, (T - q.lit)*5), hot = 1 + 1.6*max(0, 1 - (T - q.lit)*2.5), k = q.out ? .62 : 1; ctx.globalCompositeOperation = 'lighter'; img(glow(c), x, y, w*1.25*k*hot); ctx.globalCompositeOperation = 'source-over'
    if (!q.out){ ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, u*R, 0, 7); ctx.stroke() } }
  // yard: wagon, or the boxes to land in
  if (!fin) wagon(...scr(wagX(B, W.t), B.gy), u); else if (T - fin.t > .4) for (let i = 0; i < 5; i++){ let a = scr(B.mid - HW + i*HW*.4, B.gy), b = scr(B.mid - HW + (i + 1)*HW*.4, B.gy + 2.6), hot = fin.got == i; ctx.fillStyle = hot ? 'rgba(255,196,90,.55)' : 'rgba(0,0,0,.55)'; ctx.fillRect(a[0] + 1, b[1], b[0] - a[0] - 2, a[1] - b[1]); ctx.strokeStyle = '#ffd08a'; ctx.lineWidth = 1.5; ctx.strokeRect(a[0] + 1, b[1], b[0] - a[0] - 2, a[1] - b[1]); text(BUCK[i], (a[0] + b[0])/2, (a[1] + b[1])/2 + 5, '#fff', 13) }
  // the hanger the ornament drops from, and its first stretch of path
  let [lx, ly] = scr(B.mid, B.ly), ang = Math.atan2(aim[0], -aim[1]); ctx.save(); ctx.translate(lx, ly); ctx.rotate(-ang); ctx.fillStyle = '#14161a'; ctx.strokeStyle = '#b59a5a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(-u*.68, -u*1.0, u*1.36, u*1.75); ctx.fill(); ctx.stroke(); ctx.restore()
  if (mode == 'aim'){
    path ||= ghostRun(B, W.t, aim, guide ? 9 : .62); let n = guide ? path.length : min(path.length, 30)
    for (let i = 1; i < n; i += 2){ let [x, y] = scr(...path[i]); ctx.globalAlpha = guide ? .85*(1 - .6*i/n) : 1 - i/n; ctx.fillStyle = '#fff6dc'; ctx.beginPath(); ctx.arc(x, y, max(1.2, u*.1), 0, 7); ctx.fill() } ctx.globalAlpha = 1
    img(SP.ball, lx - sin(-ang)*-0, ly, u*BALL*6.8)
    if (pt && aiming){ let [x, y] = pt; ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y); ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7); ctx.stroke() }
  }
  for (let b of W.balls){ if (b.done) continue; b.trail.forEach((p, i) => { let [x, y] = scr(...p); ctx.globalAlpha = i/b.trail.length*.22; ctx.fillStyle = '#e8f1fa'; ctx.beginPath(); ctx.arc(x, y, u*BALL*(.3 + .6*i/b.trail.length), 0, 7); ctx.fill() }); ctx.globalAlpha = 1; img(SP.ball, ...scr(b.x, b.y), u*BALL*6.8, (b.rot || 0)) }
  if (parts.length){ ctx.globalCompositeOperation = 'lighter'; for (let p of parts) ctx.globalAlpha = min(1, p.t*2.5), img(glow(p.c), ...scr(p.x, p.y), u*.55*p.l); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over' }
  for (let i = pops.length; i--;){ let p = pops[i], a = (now - p.at)/1.3; if (a > 1){ pops.splice(i, 1); continue } let [x, y] = scr(p.x, p.y + a*1.4); ctx.globalAlpha = min(1, 2 - a*2); text(p.t, clamp(x, 60, WW - 60), y, p.c, 15); ctx.globalAlpha = 1 }
}
function text(t, x, y, c, s){ ctx.font = `600 ${s}px -apple-system,system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineJoin = 'round'; ctx.strokeText(t, x, y); ctx.fillStyle = c; ctx.fillText(t, x, y) }
function wagon(x, y, u){
  let w = WAG.w*u, h = u*1.05, b = y - u*.75; ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(x, y, w*1.05, u*.22, 0, 0, 7); ctx.fill()
  ctx.strokeStyle = '#8b9199'; ctx.lineWidth = max(1, u*.1); ctx.beginPath(); ctx.moveTo(x + w*.9, b); ctx.lineTo(x + w*1.35, b - u*1.3); ctx.stroke()
  let g = ctx.createLinearGradient(0, b - h, 0, b); g.addColorStop(0, '#c9382c'); g.addColorStop(.2, '#a3201a'); g.addColorStop(1, '#5c0f0c'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - w, b - h); ctx.lineTo(x + w, b - h); ctx.lineTo(x + w*.93, b); ctx.lineTo(x - w*.93, b); ctx.closePath(); ctx.fill()
  ctx.strokeStyle = '#f0d9c8'; ctx.lineWidth = max(1.2, u*.12); ctx.beginPath(); ctx.moveTo(x - w, b - h); ctx.lineTo(x + w, b - h); ctx.stroke()
  for (let s of [-.62, .62]){ let r = u*.5; ctx.fillStyle = '#1c1c1e'; ctx.beginPath(); ctx.arc(x + w*s, y - r, r, 0, 7); ctx.fill(); ctx.fillStyle = '#c9c4b6'; ctx.beginPath(); ctx.arc(x + w*s, y - r, r*.5, 0, 7); ctx.fill() }
}

// ======== hands
let aiming = null
const setAim = (x, y) => { pt = [x, y]; let q = unscr(x, y); aim = aimAt(B, ...q); path = null }
canvas.addEventListener('pointerdown', e => { snd.wake(); if (mode != 'aim') return; if (aiming && aiming.id != e.pointerId){ aiming = null; pt = null; say('Put back.'); return } canvas.setPointerCapture(e.pointerId); aiming = {id: e.pointerId, touch: e.pointerType != 'mouse'}; setAim(e.clientX, e.clientY); if (aiming.touch) say('Let go to drop, or slide to the top to cancel.') })
canvas.addEventListener('pointermove', e => { if (mode != 'aim' || aiming && aiming.id != e.pointerId || e.pointerType != 'mouse' && !aiming) return; setAim(e.clientX, e.clientY) })
canvas.addEventListener('pointerup', e => { if (!aiming || aiming.id != e.pointerId) return; let t = aiming.touch; aiming = null; pt = null; if (mode != 'aim') return; if (t && e.clientY < scr(B.mid, B.ly)[1] || e.button == 2){ say('Put back.'); return } drop() })
canvas.addEventListener('pointercancel', () => { aiming = null; pt = null })
addEventListener('keydown', e => { if (e.code == 'Space'){ e.preventDefault(); snd.wake(); mode == 'aim' ? drop() : goB.style.visibility == 'visible' && goB.click() } let k = {ArrowLeft: 1, ArrowRight: -1}[e.key]; if (k && mode == 'aim'){ let a = Math.atan2(aim[0], -aim[1]) - k*(e.shiftKey ? .03 : .006); a = clamp(a, -1.75, 1.75); aim = [SPEED*sin(a), -SPEED*cos(a)]; path = null } })
const btn = (label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = inner; b.onclick = () => { snd.wake(); f(b); b.blur() }; return b }
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'>${d}</svg>`, SPK = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>'
const sndB = btn('sound', svg(SPK + '<path d="M16 9q2 3 0 6"/>'), () => { snd.muted = !snd.muted; sndB.innerHTML = svg(SPK + (snd.muted ? '<path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6"/>')) })
$('#top').append(btn('start this house again', svg('<path d="M19 12a7 7 0 11-2-5M17 3v4h-4"/>'), () => open(idx)), sndB)
const hB = ORDER.map((_, i) => btn('house ' + (i + 1), i + 1, () => open(i))), goB = btn('go on', '', () => mode == 'over' ? open(idx) : open((idx + 1) % 6)); goB.id = 'go'; $('#bar').append(...hB, goB)
function say(t){ $('#say').textContent = t }
function sync(){
  if (!B) return; $('#balls').textContent = `${balls} left`; $('#reds').textContent = `${B.n - left()}/${B.n} red`; $('#score').textContent = (score + (shot && mode == 'fly' ? shot.pts*shot.n : 0)).toLocaleString()
  hB.forEach((b, i) => { b.setAttribute('aria-pressed', i == idx); b.classList.toggle('done', !!best[i]) }); let g = mode == 'over' || fin?.done; goB.style.visibility = g ? 'visible' : 'hidden'; goB.textContent = mode == 'over' ? 'Again' : idx == 5 ? 'From the top' : 'Next house'
}

// ======== frame
let last = performance.now(), acc = 0, cpu = 0, cpuN = 0, held = false
function frame(now){
  requestAnimationFrame(frame); let raw = min(.05, (now - last)/1000); last = now
  if (!look || !B || mode == 'load'){ if (look){ let b = B || {mid: 244}; cam.position.set(b.mid, EY, CZ); cam.fov = 24; cam.aspect = innerWidth/innerHeight; cam.lookAt(b.mid, EY, 0); cam.updateProjectionMatrix(); look.frame(cam) } return }
  let t0 = performance.now(), want = 1
  // the last red one: time slows as the ornament comes near it
  if (mode == 'fly' && left() == 1){ let q = lastRed = B.P.find(q => q.type == 1 && !q.lit), n = W.balls.filter(b => !b.done).sort((a, b) => hypot(a.x - q.x, a.y - q.y) - hypot(b.x - q.x, b.y - q.y))[0], d = n ? hypot(n.x - q.x, n.y - q.y) : 99, near = n && d < 5.5 && ((q.x - n.x)*n.vx + (q.y - n.y)*n.vy > 0 || d < 2)
    if (near){ want = clamp(d*.05, .1, .3); if (!held) snd.hold(); held = true; zx = (n.x + q.x)/2; zy = (n.y + q.y)/2 } else if (held){ held = false; if (!n || n.y < q.y) snd.miss() } }
  let e = fin ? T - fin.t : 0; if (fin){ want = e < .25 ? .12 : .55; if (e < .3) zx = fin.x, zy = fin.y; held = e < .22 } else if (mode != 'fly') held = false
  slow += (want - slow)*min(1, raw*(want < slow ? 14 : 5)); let z1 = held ? 1 : 0, z0 = zoom; zoom += clamp(z1 - zoom, -raw*(fin ? 2.6 : 1.8), raw*2.6); if (zoom != z0) dirty = true
  sh = fin && e < .9 ? .9 - e : 0; if (sh) dirty = true
  let dt = raw*(fin && !W.balls.some(b => !b.done) ? 1 : slow); T += fin ? raw*(e < .25 ? .4 : 1) : dt
  if (mode == 'fly' || fin){ acc += dt; while (acc > DT){ acc -= DT; step(W) } } else { W.t += dt; for (let s of B.S) if (s.w) for (let q of s.k) place1(B, q, W.t); if (B.S.some(s => s.w)) path = null }
  for (let b of W.balls) if (!b.done){ b.trail.push([b.x, b.y]); if (b.trail.length > 12) b.trail.shift(); b.rot = (b.rot || 0) - b.vx*dt*.35 }
  for (let i = 0; i < queue.length; i++) if (queue[i][0] <= T) queue.splice(i--, 1)[0][1]()
  if (mode == 'fly' && W.balls.every(b => b.done) && !queue.length) endShot()
  if (fin && !fin.done && e > 1 && W.balls.every(b => b.done)){ endShot(); done() }
  if (fin && !fin.on && e > .55) fin.on = true, look.house('all', {lights: true, windows: true}), dirty = true
  if (fin && e < 9 && Math.random() < raw*(e < 5 ? 5 : 2)){ let x = B.mid + (Math.random() - .5)*HW*2, y = B.top + Math.random()*7 - 1; spark(x, y, 26, ['#ffd08a', '#ff5fc0', '#38e0ff', '#2fd04a', '#ff6a50'][floor(Math.random()*5)], 9) }
  for (let q of B.P){ if (!(q.sx || q.sy || q.vx || q.vy)) continue; let d = min(.03, dt); q.vx += (-q.sx*160 - q.vx*5)*d; q.vy += (-q.sy*260 - q.vy*7)*d; q.sx = clamp(q.sx + q.vx*d, -.6, .6); q.sy = clamp(q.sy + q.vy*d, -.45, .45); if (abs(q.sx) + abs(q.sy) + abs(q.vx) + abs(q.vy) < .02) q.sx = q.sy = q.vx = q.vy = 0 }
  for (let i = parts.length; i--;){ let p = parts[i]; p.t -= raw; if (p.t <= 0){ parts.splice(i, 1); continue } p.vy -= 12*raw; p.x += p.vx*raw; p.y += p.vy*raw }
  camera(); shine(); let t1 = performance.now(); draw(); let t2 = performance.now(); look.frame(cam, zoom > 0 && zoom < 1 || sh > 0); dirty = false; cpu += performance.now() - t0; cpuN++; ms.draw = t2 - t1; ms.look = performance.now() - t2
}
const ms = {}
// a player in numbers: 'random', or picks the best of n throws and then misses by some angle
function play(i, seed, n, miss){
  let b = build(i, seed), r = rng(seed + 9), w = {b, t: r()*50, balls: []}, balls = NBALL, used = 0, lit = 0, longest = 0; b.gy = 0; let reds = () => b.P.filter(q => q.type == 1 && !q.lit).length
  let fly = (ang, real) => { let hit = new Set, red = 0, W = {b, t: w.t, balls: [newBall(b, SPEED*sin(ang), -SPEED*cos(ang))], ghost: null, on(k, o, q){ if (k == 'peg' && !hit.has(q) ){ hit.add(q); if (q.type == 4) b.S[q.s].k.forEach(n => hit.add(n)); if (q.type == 2 && W.balls.length < 6) W.balls.push({...o, vx: -o.vx || 3, seen: new Map, trail: []}) } if (k == 'wagon') W.back = (W.back || 0) + 1 }}; while (W.balls.some(b => !b.done)) step(W); let L = [...hit].filter(q => !q.lit); if (real){ L.forEach(q => { q.lit = 1; q.out = true }); w.t = W.t + 1.5; longest = max(longest, ...W.balls.map(b => b.age)); lit += L.length; if (W.back) balls += W.back; if (L.length >= 15) balls++ } return L.reduce((a, q) => a + (q.type == 1 ? 10 : 1), 0) }
  while (balls > 0 && reds()){ balls--; used++; let a = (r() - .5)*3, bestV = -1; if (n) for (let k = 0; k < n; k++){ let c = -1.5 + 3*(k + r())/n, v = fly(c); if (v > bestV) bestV = v, a = c } if (n) a += (r() + r() - 1)*miss*2; fly(a, true) }
  return {reds: reds(), balls, used, lit, of: b.P.length, longest}
}
window.__pegs = {ghost: (v, s) => ghostRun(B, W.t, v, s), nearly(){ let L = B.P.filter(q => q.type == 1 && !q.lit); L.slice(1).forEach(q => { q.lit = T; q.out = true }); B.P.forEach(q => { if (q.type > 1) q.type = 0 }); sync(); return [L[0].x, L[0].y] }, open, play, drop, build, ms, get b(){ return B }, get W(){ return W }, get mode(){ return mode }, get fin(){ return fin }, get look(){ return look }, get cpu(){ return cpu/cpuN }, clear(){ cpu = cpuN = 0 }, setAim, scr: (x, y) => scr(x, y), left, get balls(){ return balls }, get aim(){ return aim }, set aim(v){ aim = v; path = null }}
addEventListener('resize', resize); resize(); open(0); requestAnimationFrame(frame)
