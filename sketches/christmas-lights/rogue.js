// Rogue: hang strings, throw the switch, watch the current score its way down the wire. Eight houses, one new rule after each.
import * as THREE from './three.module.min.js'
import {loadStreet, plantStreet, runs, houses, rng} from './street.js?5'
import {openLook} from './street-look.js?6'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), $ = s => document.querySelector(s)
const canvas = $('#c'), over2d = $('#o'), X = over2d.getContext('2d'), KEY = 'christmas-lights-rogue'

// ======== the rules. Nothing in here draws, so a script can play thousands of runs.
const ROW = [19, 20, 22, 23, 24, 25, 26, 21]
const TARGET = [350, 750, 1300, 2400, 4500, 8000, 14000, 26000]
const TYPES = [
  {name: 'minis', n: 44, gap: .8, glow: 1, amp: .35, size: .05}, {name: 'C9s', n: 34, gap: 1.05, glow: 2, amp: 1, size: .085},
  {name: 'globes', n: 22, gap: 1.6, glow: 4, amp: .9, size: .13}, {name: 'icicles', n: 30, gap: 1.15, glow: 2, amp: .8, size: .045}, {name: 'stars', n: 16, gap: 2.2, glow: 6, amp: 1.2, size: .12}
]
const PALS = [
  {k: 'w', c: ['#ffb45a']}, {k: 'c', c: ['#dbe6ff']}, {k: 'rgbyp', c: ['#ff3426', '#2fd04a', '#3b6cff', '#ffb21a', '#ff5fc0']},
  {k: 'rc', c: ['#ff3426', '#fff2dc']}, {k: 'pvb', c: ['#ff5fc0', '#a45cff', '#3b6cff']}, {k: 'b', c: ['#3b6cff']}, {k: 'rg', c: ['#ff3426', '#2fd04a']}
]
const UPS = {
  fifth: ['Every fifth', 'Every 5th bulb fires three times.'],
  holly: ['Red and green', 'Each red bulb beside a green one: +1 mult.'],
  peak: ['Rooftop', 'Bulbs within 8 ft of the highest edge glow ×6.'],
  ice: ['Icicle maker', 'Three strings of minis become icicles. On a gutter or gable they glow ×6.'],
  long: ['Long haul', 'Every 10 bulbs in a row on one edge: +8 mult.'],
  dodgy: ['Dodgy bulb', 'The 12th bulb doubles mult. 1 in 8, it kills the string there.'],
  air: ['Mid-air', 'Bulbs hanging between two edges glow +2.'],
  panes: ['Window shopper', 'Each new window: +3 extra mult.'],
  back: ['Bounce back', 'At the end, the last 8 bulbs fire again.'],
  hot: ['Running hot', '+1 mult for every amp over the limit.'],
  fuse: ['Spare fuses', 'The first trip on every house is forgiven, and that string gets ×2 mult.'],
  blue: ['Blue', 'Every blue bulb: +0.5 mult.'],
  mono: ['One color', 'Strings of a single color finish with ×1.5 mult.'],
  mix: ['Odd one out', 'A kind of string this house hasn\'t had yet: ×1.5 mult.'],
  first: ['Big opening', 'The first string on each house finishes with ×2 mult.'],
  row: ['Good street', '+1 mult for every house you\'ve lit.'],
  ladder: ['Tall ladder', 'Bulbs above 18 ft glow +6.'],
  led: ['LEDs', 'Bulbs draw half the amps and glow +1.'],
  porch: ['Curb appeal', 'Bulbs on posts, rails, doors and plants: +0.3 mult.'],
  domino: ['Domino', 'Each new part fires the 3 bulbs before it again.'],
  grow: ['Practice', 'Every house you light from now on: the first 10 bulbs of a string glow +1.'],
  globe: ['Heavy glass', 'Globes fire twice.'],
  wild: ['Odd bulbs', 'White bulbs, warm or cool, count as red, green and blue, and glow +1.'],
  star: ['Star power', 'A string of minis becomes stars. Every star: +1 mult.'],
  half: ['Second wind', 'Past halfway, bulbs glow double.'],
  cord: ['Longer strings', 'Every string has 10 more bulbs.'],
  amps: ['Bigger breaker', '+30 amps, and +1 mult for every 10 amps already running.'],
  box: ['Bigger box', 'Five strings for each house instead of four, and +25 amps.'],
  stars: ['Box of stars', 'Two strings of minis in your box become stars.'],
  globes: ['Box of globes', 'Three strings of minis in your box become globes.']
}
const QUIRK = {
  4: ['Old wiring', 'Old wiring: 20 fewer amps here.'], 6: ['No ladder', 'No ladder: nothing above 18 ft glows here.'], 8: ['Home', 'Home. Last one: windows and doors add no mult here.']
}
const BOX = [[0, 0], [0, 2], [0, 3], [1, 2], [1, 3], [1, 6], [2, 0], [3, 1], [2, 4]]
const PLANT = new Set(['evergreen', 'bush', 'tree', 'post', 'rail', 'door', 'lamp post'])
const seeded = (...a) => rng(a.reduce((h, v) => Math.imul(h ^ v, 2654435761) >>> 0, 977) % 1e9)

let site = []           // per stop: the hooks you can reach, and how high the highest is
const has = (R, k) => R.ups.includes(k), count = (R, k) => R.ups.filter(d => d == k).length
function newRun(seed){ let R = {seed, h: 0, ups: [], box: BOX.map(d => d.slice()), grown: 0, fresh: true}; deal(R); return R }
function deal(R){
  let r = seeded(R.seed, R.h, 1), deck = R.box.map(d => d.slice()).map(d => [r(), d]).sort((a, b) => a[0] - b[0]).map(d => d[1])
  Object.assign(R, {hand: deck.slice(0, has(R, 'box') ? 5 : 4).map(([t, p]) => ({t, p, used: false})), total: 0, load: 0, flips: 0, parts: [], kinds: [], over: '', fused: false})
}
const limit = R => 70 + 30*count(R, 'amps') + 25*count(R, 'box') - (QUIRK[R.h + 1]?.[0] == 'Old wiring' ? 20 : 0)
const bulbsIn = (R, t) => TYPES[t].n + 10*count(R, 'cord')
const ampOf = (R, t) => TYPES[t].amp*(has(R, 'led') ? .5 : 1)
const risk = (R, load) => clamp((load - limit(R))*.02, 0, .95)
const room = (R, t) => bulbsIn(R, t)*TYPES[t].gap
const pathLen = h => h.slice(1).reduce((s, d, i) => s + d.p.distanceTo(h[i].p), 0)
// which bulb sits where: its height, what it lies on, and the first bulb past each hook
function lay(R, t, path){
  let gap = TYPES[t].gap, out = [], at = 0, max = bulbsIn(R, t), k = 0, touch = []
  path.forEach((b, i) => {
    if (!i){ touch.push([0, b.run]); return }
    let a = path[i - 1], L = a.p.distanceTo(b.p), same = a.run == b.run && Math.abs(a.j - b.j) <= 2
    for (; k < max && (k + .5)*gap <= at + L; k++){ let u = ((k + .5)*gap - at)/L; out.push({y: a.p.y + (b.p.y - a.p.y)*u, run: same ? a.run : null, i: i - 1, u}) }
    at += L; if (b.run != a.run) touch.push([Math.min(k, max - 1), b.run])
  })
  return {bulbs: out, touch}
}
function flip(R, t, p, path, dry){
  let T = TYPES[t], P = PALS[p], {bulbs, touch} = lay(R, t, path), n = bulbs.length, ev = [], glow = 0, mult = 1, luck = seeded(R.seed, R.h, R.flips, 7), load = R.load + n*ampOf(R, t), chance = R.ups.includes('fuse') && !R.fused ? 0 : risk(R, load), odds = risk(R, load), q = QUIRK[R.h + 1]?.[0]
  let H = {}; for (let k of R.ups) H[k] = 1
  let parts = new Set(R.parts), keys = P.k, col = i => keys[(i % keys.length + keys.length) % keys.length], wild = c => H.wild && (c == 'w' || c == 'c'), top = site[R.h].top
  let push = (k, g, m, x, why) => { glow += g; mult += m; if (x) mult *= x; ev.push({k, g, m, x, why, glow, mult}) }
  let trips = luck() < odds, dud = H.dodgy && n > 11 && luck() < 1/8 && !dry
  if (H.row && R.h) push(0, 0, R.h, 0, ['row'])
  if (H.hot && load > limit(R)) push(0, 0, Math.floor(load - limit(R)), 0, ['hot'])
  if (H.amps && R.load >= 10) push(0, 0, Math.floor(R.load/10)*count(R, 'amps'), 0, ['amps'])
  let streak = 0, was = null, ti = 0
  let fire = (k, again) => {
    let b = bulbs[k], g = T.glow + (k < 10 ? R.grown : 0) + (H.led ? 1 : 0) + (wild(col(k)) ? 1 : 0), m = 0, why = again ? [again] : [], c = col(k), name = b.run?.name
    if (H.ladder && b.y > 18) g += 6, why.push('ladder')
    if (H.air && !b.run) g += 2, why.push('air')
    if (H.peak && b.y > top - 8) g *= 6, why.push('peak')
    if (H.ice && t == 3 && (name == 'gutter' || name == 'gable')) g *= 6, why.push('ice')
    if (H.half && k >= n/2) g *= 2, why.push('half')
    if (q == 'No ladder' && b.y > 18) g = 0
    if (H.holly && k){ let d = col(k - 1); if (c == 'r' && d == 'g' || c == 'g' && d == 'r' || wild(c) && (wild(d) || d == 'r' || d == 'g') || wild(d) && (c == 'r' || c == 'g')) m += 1, why.push('holly') }
    if (H.blue && (c == 'b' || wild(c))) m += .5, why.push('blue')
    if (H.star && t == 4) m += 1, why.push('star')
    if (H.porch && PLANT.has(name)) m += .3, why.push('porch')
    push(k, g, m, 0, why)
  }
  for (let k = 0; k < n; k++){
    if (dud && k == 11){ ev.push({k, g: 0, m: 0, x: 0, dud: 1, why: ['dodgy'], glow, mult}); break }
    fire(k)
    if (H.globe && t == 2) fire(k, 'globe')
    if (H.fifth && k % 5 == 4) fire(k, 'fifth'), fire(k, 'fifth')
    while (ti < touch.length && touch[ti][0] <= k){
      let r = touch[ti++][1], id = r.h*128 + r.i; if (parts.has(id)) continue; parts.add(id)
      let pane = r.name == 'window' || r.name == 'door'; if (q == 'Home' && pane) continue
      push(k, 0, 1 + (H.panes && r.name == 'window' ? 3 : 0), 0, H.panes && r.name == 'window' ? ['part', 'panes'] : ['part'])
      if (H.domino) for (let i = Math.max(0, k - 3); i < k; i++) fire(i, 'domino')
    }
    let r = bulbs[k].run; streak = r && r == was ? streak + 1 : 1; was = r
    if (H.long && r && streak % 10 == 0) push(k, 0, 8, 0, ['long'])
    if (H.dodgy && k == 11) push(k, 0, 0, 2, ['dodgy'])
  }
  if (!dud && n){
    if (H.back) for (let k = n - 1; k >= Math.max(0, n - 8); k--) fire(k, 'back')
    if (H.mono && keys.length == 1) push(n - 1, 0, 0, 1.5, ['mono'])
    if (H.mix && !R.kinds.includes(t)) push(n - 1, 0, 0, 1.5, ['mix'])
    if (trips && H.fuse && !R.fused && !dry) push(n - 1, 0, 0, 2, ['fuse'])
    if (H.first && !R.flips) push(n - 1, 0, 0, 2, ['first'])
  }
  let out = {ev, bulbs, touch, load, chance, score: Math.round(glow*mult), trips, fused: trips && !!H.fuse && !R.fused, parts: [...parts]}
  if (dry) return out
  R.load = load; R.flips++; R.parts = out.parts; R.kinds.push(t)
  if (out.fused) R.fused = true
  else if (trips){ R.over = 'trip'; out.stop = Math.floor(ev.length*(.35 + .6*luck())); return out }
  R.total += out.score
  return out
}
const won = R => R.total >= TARGET[R.h], spare = R => R.hand.filter(d => !d.used).length
function offers(R){
  let r = seeded(R.seed, R.fresh ? 50 : R.h, 3), pool = Object.keys(UPS).filter(k => k == 'amps' || k == 'cord' || !has(R, k)), out = []
  if (R.fresh) pool = pool.filter(k => !['row', 'grow', 'amps', 'hot', 'fuse'].includes(k))      // these do nothing yet at house one
  if (!R.box.some(d => d[0] == 0)) pool = pool.filter(k => !SWAP[k])
  while (out.length < 4) out.push(pool.splice(Math.floor(r()*pool.length), 1)[0])
  return out
}
const SWAP = {stars: [4, 2], globes: [2, 3], ice: [3, 3], star: [4, 1]}       // which kind, how many strings of minis turn into it
function take(R, k){
  R.ups.push(k); if (SWAP[k]){ let [t, n] = SWAP[k]; for (let d of R.box) if (d[0] == 0 && n) d[0] = t, n-- }
  if (R.ups.slice(0, -1).includes('grow')) R.grown++
  if (R.fresh) R.fresh = false; else R.h++
  deal(R)
}
// a path somebody might drag: along an edge, then over to whatever is near
function wander(R, t, r, care){
  let S = site[R.h], max = room(R, t), seen = new Set(R.parts), h = S.hooks[Math.floor(r()*S.hooks.length)], path = [h], left = max, used = new Set([h]), dir = r() < .5 ? 1 : -1, keep = r()
  let mark = d => seen.add(d.run.h*128 + d.run.i); mark(h)
  for (let i = 0; i < 80; i++){
    let next = null; if (r() < (care ? .35 + .6*keep : .8)) next = h.run.hooks[h.j + dir]
    if (!next || used.has(next) || !next.front){
      let L = S.hooks.filter(d => !used.has(d) && d.run != h.run && d.p.distanceTo(h.p) < (care ? 11 : 16)); if (care){ let F = L.filter(d => !seen.has(d.run.h*128 + d.run.i)); if (F.length) L = F }
      L.sort((a, b) => a.p.distanceTo(h.p) - b.p.distanceTo(h.p)); next = L[Math.floor(r()*Math.min(L.length, care ? 3 : 8))] || h.run.hooks[h.j + (dir = -dir)]; if (next && next.run != h.run) dir = next.j < next.run.hooks.length/2 ? 1 : -1
    }
    if (!next || used.has(next)) break
    let d = next.p.distanceTo(h.p); if (d > left) break
    left -= d; path.push(next); used.add(next); mark(next); h = next
  }
  return path
}
// the simulated players: how many paths they look at, how they pick rules
function play(seed, {looks = 1, pick = 'random', open} = {}){
  let R = newRun(seed), r = seeded(seed, 99), log = []
  let choose = L => {
    let k = L[Math.floor(r()*L.length)]
    if (pick == 'try'){      // tries each rule on a few strings at the next house
      let bv = -1; for (let q of L){ let C = structuredClone(R); take(C, q); let v = 0, rr = seeded(seed, R.h, 55); for (let d of C.hand){ let b = 0; for (let i = 0; i < 6; i++){ let o = flip(C, d.t, d.p, wander(C, d.t, rr, 1), true); b = Math.max(b, o.score) } v += b } v *= 1 + .5*((q == 'amps') + (q == 'led')) + .2*(q == 'grow')*(7 - R.h); if (v > bv) bv = v, k = q }
    }
    take(R, k)
  }
  if (open == 'none') R.fresh = false; else if (open) take(R, open); else choose(offers(R).slice(0, 3))
  for (;;){
    while (!R.over && !won(R) && spare(R)){
      let best = null
      R.hand.forEach(d => { if (d.used) return; for (let i = 0; i < looks; i++){ let path = wander(R, d.t, r, looks > 1); if (path.length < 2) continue; let o = flip(R, d.t, d.p, path, true), need = TARGET[R.h] - R.total, v = looks == 1 ? r() : o.score*(1 - o.chance)/Math.pow(Math.max(6, o.load - R.load), .5); if (looks > 1 && o.score >= need) v = 1e9*(1 - o.chance) + o.score; if (!best || v > best.v) best = {v, d, path, o} } })
      if (!best) break
      best.d.used = true; flip(R, best.d.t, best.d.p, best.path)
    }
    log.push(R.total)
    if (R.over || !won(R)) return {h: R.h, won: false, trip: !!R.over, log, ups: R.ups}
    if (R.h == 7) return {h: 8, won: true, log, ups: R.ups}
    choose(offers(R).slice(0, spare(R) ? 4 : 3))
  }
}

// ======== the street. Everything that loads or draws it is here.
await loadStreet('e'); plantStreet()
ROW.forEach((h, i) => {
  let H = houses[h], own = runs.filter(r => !['lamp post', 'tree'].includes(r.name) && r.hooks.every(d => d.p.x > H.x0 - 5 && d.p.x < H.x1 + 5 && d.p.z < 24) && (r.h == h || PLANT.has(r.name)))
  // the real bushes are fuller than the shapes the hooks were made for: bring those hooks out to the leaves
  for (let q of own) if (q.name == 'bush' || q.name == 'evergreen'){ let n = q.hooks.length, cx = q.hooks.reduce((s, d) => s + d.p.x, 0)/n, cz = q.hooks.reduce((s, d) => s + d.p.z, 0)/n; for (let d of q.hooks) if (!d.moved) d.moved = 1, d.p.x = cx + (d.p.x - cx)*1.12, d.p.z = cz + (d.p.z - cz)*1.12 + .9 }
  let hk = own.flatMap(r => r.hooks).filter(d => d.front); site[i] = {hooks: hk, top: Math.max(...own.filter(r => r.h == h).flatMap(r => r.hooks).map(d => d.p.y)), x: (H.x0 + H.x1)/2, own}
})
const look = await openLook(canvas, {side: 'e', mood: 'eve', at: [site[0].x, 9, 50]}).catch(e => { $('#busy').textContent = e.message; throw e })
look.clear(20); look.bright(1.5)
const dark = (i, off) => look.house(ROW[i], {lights: !off, windows: !off})      // a house stays dark until its target is met, then what really hung there comes on too
const cam = new THREE.PerspectiveCamera(40, 1, .5, 6000); cam.rotation.order = 'YXZ'
let W = 1, H = 1, view = {x: site[0].x, x0: site[0].x, x1: site[0].x, t: 9, d: 1}, shake = 0
const tmp = V(0, 0, 0), DIST = 57
function resize(){ W = innerWidth; H = innerHeight; let q = Math.min(2, devicePixelRatio || 1); over2d.width = W*q; over2d.height = H*q; X.setTransform(q, 0, 0, q, 0, 0) }
function place(dt){
  view.t += dt; let u = clamp(view.t/view.d, 0, 1); u = u*u*(3 - 2*u); view.x = view.x0 + (view.x1 - view.x0)*u
  let wide = W >= 900, l = wide ? 360 : 6, r = W - 6, t = wide ? 50 : 226, b = H - (wide ? 20 : 126), F = Math.min((r - l)/36, (b - t)/40)*DIST
  cam.aspect = W/H; cam.fov = 2*Math.atan(H/2/F)*180/Math.PI; cam.updateProjectionMatrix()
  let yaw = Math.atan(((l + r)/2 - W/2)/F), pitch = Math.atan(((t + b)/2 - H/2)/F), y = 10
  cam.position.set(view.x, y, DIST); cam.rotation.set(Math.atan((16.500 - y)/DIST) + pitch + shake*.004*Math.sin(now*70), yaw + shake*.004*Math.cos(now*61), 0); cam.updateMatrixWorld(); shake *= Math.exp(-dt*9)
}
const toScreen = p => { let q = tmp.copy(p).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*H/2] }

// ---- wire, sockets, glass
const MAXB = 1800, wireM = new THREE.MeshBasicMaterial({color: '#1c3a27'}), glassM = new THREE.MeshBasicMaterial({color: '#fff'})
const glassG = new THREE.LatheGeometry([[0, .05], [.03, .04], [.036, 0], [.046, -.075], [.036, -.12], [.018, -.155], [0, -.17]].map(p => new THREE.Vector2(...p)), 8)
const glass = new THREE.InstancedMesh(glassG, glassM, MAXB); glass.frustumCulled = false; look.scene.add(glass); glass.setColorAt(0, new THREE.Color('#fff'))
const M4 = new THREE.Matrix4, col3 = new THREE.Color
let strung = [], now = 0, dirty = true, moving = false      // strung: every string on the block this run
const along = (a, b, u, sag, out = V(0, 0, 0)) => { out.lerpVectors(a.p, b.p, u); out.y -= 4*u*(1 - u)*sag; out.z += .12; return out }
const sagOf = (a, b) => { let L = a.p.distanceTo(b.p); return Math.min(1.6, L*(a.run == b.run ? .025 : .07)) }
function shape(s){
  let R = G, {bulbs, touch} = lay(s.R || R, s.t, s.path); s.bulbs = bulbs; s.touch = touch; s.at = bulbs.map(b => along(s.path[b.i], s.path[b.i + 1], b.u, sagOf(s.path[b.i], s.path[b.i + 1])))
  if (s.mesh) look.scene.remove(s.mesh), s.mesh.geometry.dispose(); s.mesh = null
  if (s.path.length > 1){ let pts = []; for (let i = 1; i < s.path.length; i++){ let a = s.path[i - 1], b = s.path[i], n = a.run == b.run ? 3 : 6; for (let j = i > 1 ? 1 : 0; j <= n; j++) pts.push(along(a, b, j/n, sagOf(a, b))) }
    s.mesh = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length*2, .022, 4), wireM); s.mesh.frustumCulled = false; look.scene.add(s.mesh) }
  dirty = true
}
function drop(s){ if (s?.mesh) look.scene.remove(s.mesh), s.mesh.geometry.dispose(); dirty = true }
function draw(){
  let n = 0, L = [], all = cur ? [...strung, cur] : strung
  for (let s of all){
    let T = TYPES[s.t], C = PALS[s.p].c, near = Math.abs(s.at[0]?.x - view.x) < 130; if (!near) continue
    s.at.forEach((p, k) => {
      let c = C[k % C.length], lit = s.lit?.[k], drops = s.t == 3 ? 2 + (k*7 + k*k*3) % 4 : 1
      for (let j = 0; j < drops && n < MAXB; j++){
        let y = p.y - (s.t == 3 ? .1 + j*.33 : .05), f = lit == null ? 0 : 1 + 2.2*Math.exp(-(now - lit)*7), z = s.t == 3 ? .7 : T.size/.075
        M4.makeScale(z, z, z).setPosition(p.x, y, p.z); glass.setMatrixAt(n, M4); glass.setColorAt(n++, col3.set(c).multiplyScalar(lit == null ? .8 : 1))
        if (f) L.push([p.x, y - .06, p.z + .05, c, T.size*(s.dim || 1)*Math.sqrt(f)*1.25])
      }
    })
  }
  glass.count = n; glass.instanceMatrix.needsUpdate = true; glass.instanceColor.needsUpdate = true; look.bulbs(L, {moving})
}

// ======== sounds: ticks, dings, one slam
const snd = {
  ctx: null, muted: false,
  wake(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx ||= new A(); if (this.ctx.state != 'running') this.ctx.resume() },
  tone(f, v, d, type = 'triangle', f2 = f, w = 0){ let c = this.ctx; if (!c || this.muted) return; let o = c.createOscillator(), g = c.createGain(), t = c.currentTime + w; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d) },
  clip(){ this.tone(1300, .07, .03, 'square', 700) }, off(){ this.tone(420, .1, .06, 'triangle', 240) },
  throw(){ this.tone(240, .4, .05, 'square', 90); this.tone(1900, .1, .02, 'square', 600) },
  tick(u, v = 1){ this.tone(330*Math.pow(2, u*2), .1*v, .045, 'triangle'); this.tone(2600, .02*v, .012, 'square') },
  ding(i){ let f = 523*Math.pow(2, [0, 2, 4, 7, 9][i % 5]/12 + Math.min(2, Math.floor(i/5))); this.tone(f, .16, .16); this.tone(f*2, .06, .1) },
  times(){ this.tone(90, .5, .2, 'sine', 50); this.tone(784, .16, .2); this.tone(1175, .13, .26, 'triangle', 1175, .04) },
  slam(b){ this.tone(110, .6, .28, 'sine', 40); this.tone(420, .2, .06, 'square', 120); if (b) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .14, .35, 'triangle', f, .05 + i*.05)) },
  trip(){ this.tone(1800, .3, .05, 'square', 90); this.tone(160, .6, .3, 'sawtooth', 30); this.tone(700, .2, .5, 'triangle', 40, .05) },
  pick(){ this.tone(660, .14, .07); this.tone(990, .12, .12, 'triangle', 990, .06) }
}

// ======== the game
let G = null, cur = null, sel = 0, state = 'load', anim = null, best = {}, pops = [], mouse = null, gest = null, dings = 0, scoreShown = 0
try { best = JSON.parse(localStorage[KEY + '-best'] || '{}'); snd.muted = !!localStorage[KEY + '-mute'] } catch (e){}
const fmt = v => v < 1e5 ? Math.round(v).toLocaleString('en-US') : v < 1e6 ? (v/1e3).toFixed(0) + 'k' : v < 1e9 ? (v/1e6).toFixed(1) + 'M' : v.toExponential(1).replace('+', '')
const fmtM = v => v < 100 ? (Math.round(v*10)/10).toString() : fmt(v)
const say = t => $('#say').textContent = t
const save = () => { try { localStorage[KEY] = JSON.stringify({seed: G.seed, h: G.h, ups: G.ups, box: G.box, grown: G.grown}) } catch (e){} }
const button = (html, f, label) => { let b = document.createElement('button'); b.type = 'button'; b.innerHTML = html; if (label) b.title = label, b.setAttribute('aria-label', label); b.onclick = () => { snd.wake(); f(b); b.blur() }; return b }
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${d}</svg>`
const I = {snd: '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>', mute: '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>', link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>', ok: '<path d="M4 12l5 6L20 6"/>', again: '<path d="M19 12a7 7 0 11-2-5M19 4v4h-4"/>'}
const sndB = button(svg(snd.muted ? I.mute : I.snd), () => { snd.muted = !snd.muted; sndB.innerHTML = svg(snd.muted ? I.mute : I.snd); try { localStorage[KEY + '-mute'] = snd.muted ? 1 : '' } catch (e){} }, 'sound')
const link = async b => { let url = location.origin + location.pathname + '#' + G.seed; try { await navigator.clipboard.writeText(url); let was = b.innerHTML; b.innerHTML = b.closest('#top') ? svg(I.ok) : '<b>Copied</b><span>Same boxes, same offers</span>'; setTimeout(() => b.innerHTML = was, 1200) } catch (e){ history.replaceState(null, '', url) } }
$('#top').append(button(svg(I.again), () => start(), 'new run'), sndB, button(svg(I.link), link, 'copy a link to this run'))
const upB = Array.from({length: 8}, (_, i) => { let b = button('', () => { let k = G.ups[i]; if (k) say(UPS[k][0] + ': ' + UPS[k][1]) }); b.onmouseenter = () => { let k = G?.ups[i]; if (k && state == 'hang') say(UPS[k][0] + ': ' + UPS[k][1]) }; return b }); $('#ups').append(...upB)
const cardB = Array.from({length: 5}, (_, i) => button('', () => choose(i))); $('#deal').append(...cardB)
$('#go').onclick = () => { snd.wake(); go(); $('#go').blur() }

function sync(){
  let L = limit(G), load = G.load, t = TARGET[G.h]
  if (state == 'hang' && cur) load += cur.bulbs.length*ampOf(G, cur.t)
  let r = risk(G, load), held = r && has(G, 'fuse') && !G.fused; if (held) r = 0
  $('#house').textContent = `house ${G.h + 1} of 8`; $('#target').textContent = 'of ' + fmt(t)
  $('#amps').className = load > L ? 'hot' : ''; $('#amps').innerHTML = `<b>${Math.round(load)}/${L} A</b>${held ? 'fuse ready' : r ? Math.round(r*100) + '% trip' : 'safe'}`
  upB.forEach((b, i) => { let k = G.ups[i]; b.textContent = k ? UPS[k][0] : ''; b.dataset.k = k || ''; b.disabled = !k })
  cardB.forEach((b, i) => { let d = G.hand[i]; b.disabled = !d || d.used || state != 'hang'; b.setAttribute('aria-pressed', !!d && !d.used && i == sel); b.innerHTML = d ? `<span class='dots'>${Array.from({length: 5}, (_, j) => `<i style='background:${PALS[d.p].c[j % PALS[d.p].c.length]}'></i>`).join('')}</span><span>${TYPES[d.t].name}</span><span>${!d.used && i == sel && cur ? bulbsIn(G, d.t) - cur.bulbs.length : bulbsIn(G, d.t)} left</span>` : '' })
  let B = $('#go'), on = state == 'hang' && cur && cur.bulbs.length > 0; B.disabled = !on; B.className = on && r ? 'risk' : ''; B.textContent = on && r ? `Throw the switch (${Math.round(r*100)}% trip)` : 'Throw the switch'
}
function nums(glow, mult){ $('#glow').textContent = fmt(glow); $('#mult').textContent = fmtM(mult) }
function total(v){ scoreShown = v; $('#total').textContent = fmt(v); $('#bar i').style.transform = `scaleX(${clamp(v/TARGET[G.h], 0, 1)})` }
function choose(i){ let d = G.hand[i]; if (!d || d.used || state != 'hang') return; sel = i; snd.clip(); if (cur){ Object.assign(cur, {t: d.t, p: d.p}); while (cur.path.length > 1 && pathLen(cur.path) > room(G, d.t)) cur.path.pop(); shape(cur) } sync() }
function moveTo(i){ let x = site[i].x; view.x0 = view.x; view.x1 = x; view.t = 0; view.d = clamp(Math.abs(x - view.x)/30, .3, 3.2) }
function begin(){
  drop(cur); cur = null; state = 'hang'; sel = 0; $('#over').classList.remove('on'); anim = null; nums(0, 1); total(0); moveTo(G.h); save(); sync(); ROW.forEach((_, i) => dark(i, i >= G.h))
  let q = QUIRK[G.h + 1]; say(q ? q[1] : G.h ? 'Each part of the house you reach first adds 1 to mult.' : 'Drag along the edges of the house to hang a string, then throw the switch.')
}
function open(){
  state = 'offer'; drop(cur); cur = null; anim = null; nums(0, 1); total(0); moveTo(0); sync(); ROW.forEach((_, i) => dark(i, true)); say('Eight houses. After each one you get another rule.')
  panel('Pick a rule to start with:', [...offers(G).slice(0, 3).map(k => pickB(k)), (() => { let b = button('<b></b><span></span>', () => {}); b.disabled = true; return b })()])
}
function start(seed){ strung.forEach(drop); strung = []; G = newRun(seed ?? 1 + Math.floor(Math.random()*999999)); if (location.hash) history.replaceState(null, '', location.pathname); open() }
function go(){
  if (state == 'run'){ anim.fast = true; return }
  if (state != 'hang' || !cur || !cur.bulbs.length) return
  let d = G.hand[sel], s = cur; d.used = true; cur = null; s.lit = []; strung.push(s)
  let o = flip(G, d.t, d.p, s.path); anim = {o, s, i: 0, t: -.22, wait: 0, phase: 'run', from: scoreShown}; state = 'run'; dings = 0; snd.throw(); say(o.fused ? 'The spare fuse held. No more on this house.' : ''); sync()
}
function hit(k){ let b = upB.find(b => b.dataset.k == k); if (!b) return; b.classList.add('hit'); clearTimeout(b.t); b.t = setTimeout(() => b.classList.remove('hit'), 160) }
const pop = (p, text, col, size, life = .8) => { pops.push({p: p.clone(), text, col, size, t: now, life, dx: (Math.random() - .5)*26}); if (pops.length > 40) pops.shift() }
function run(dt){
  let a = anim, {o, s} = a; moving = true; a.t += dt*(a.fast ? 5 : 1)
  if (a.phase == 'run'){
    let stop = o.stop ?? o.ev.length, over = o.load > limit(G)
    if (over) s.dim = .75 + .5*Math.random()
    while (a.t > a.wait && a.i < stop){
      let e = o.ev[a.i], u = a.i/Math.max(40, o.ev.length), p = s.at[e.k]
      s.lit[e.k] = now; nums(e.glow, e.mult); a.p = p; a.wait += Math.max(.016, .085*Math.pow(.955, a.i))
      if (e.dud){ snd.trip(); pop(p, 'dud', '#ff6a5a', 22, 1.2); say('The dodgy bulb killed the rest of the string.') }
      else if (e.x){ snd.times(); shake = 1.6; pop(p, '×' + e.x, '#ff6a5a', 40, 1.1); a.wait += .3 }
      else if (e.m >= 1){ snd.ding(dings++); pop(p, '+' + fmtM(e.m), '#ff7a68', 20 + Math.min(14, e.m*2)); a.wait += .07*Math.pow(.93, dings) + .02 }
      else snd.tick(u, e.why.length > 1 || e.g > 8 ? 1.4 : 1)
      if (e.g > 5 && !e.m && (a.i % 2 == 0 || e.g > 12)) pop(p, '+' + fmt(e.g), '#9cc2ff', 13 + Math.min(12, e.g*.4), .55)
      e.why.forEach(hit); a.i++
    }
    if (a.i >= stop){
      if (o.stop != null){ snd.trip(); shake = 4; strung.filter(d => d.h == G.h).forEach(d => d.lit = null); s.lit = null; dirty = true; a.phase = 'dead'; a.t = 0; nums(0, 0); sync() }
      else if (a.t > a.wait + .28){ s.dim = 1; a.phase = 'tally'; a.t = 0; snd.slam(G.total >= TARGET[G.h] && a.from < TARGET[G.h]); shake = 1 + Math.min(3, o.score/TARGET[G.h]*2); if (G.total >= TARGET[G.h]) dark(G.h, false); s.at.forEach((_, k) => { if (s.lit[k] != null) s.lit[k] = now }) }
    }
  } else if (a.phase == 'tally'){
    let u = clamp(a.t/.55, 0, 1); total(a.from + (G.total - a.from)*(1 - Math.pow(1 - u, 3)))
    if (u == 1 && a.t > (won(G) ? 1 : .6)){ total(G.total); anim = null; after() }
  } else if (a.phase == 'dead' && a.t > 1.1){ anim = null; end('The breaker tripped', `House ${G.h + 1} went dark with ${fmt(G.total)} of ${fmt(TARGET[G.h])}.`) }
}
function after(){
  if (won(G)) return G.h == 7 ? end('The whole block is lit', `${fmt(G.total)} on the last house. Seed ${G.seed}.`, true) : offer()
  if (!spare(G)) return end('Out of strings', `${fmt(TARGET[G.h] - G.total)} short at house ${G.h + 1}.`)
  state = 'hang'; sel = G.hand.findIndex(d => !d.used); nums(0, 1); sync(); let r = risk(G, G.load + 12)
  say(`${fmt(TARGET[G.h] - G.total)} to go.` + (r ? ' You\'re near the breaker\'s limit.' : ''))
}
function panel(title, L){ let P = $('#over'); P.innerHTML = ''; let h = document.createElement('h1'); h.textContent = title; P.append(h, ...L); P.classList.add('on') }
const pickB = k => { let b = button(`<b>${UPS[k][0]}</b><span>${UPS[k][1]}</span>`, () => { snd.pick(); take(G, k); begin() }); b.dataset.up = k; return b }
function offer(){
  state = 'offer'; sync(); let s = spare(G)
  panel(`House ${G.h + 1} is lit. Pick one:`, offers(G).map((k, i) => { let lock = i == 3 && !s, b = button(`<b>${lock ? 'Fourth pick' : UPS[k][0]}</b><span>${lock ? 'Opens when you finish a house with a string to spare.' : UPS[k][1]}</span>`, () => { snd.pick(); take(G, k); begin() }); b.disabled = lock; b.dataset.up = k; return b }))
}
function end(title, line, w){
  state = 'over'; sync(); let far = w ? 8 : G.h, was = best.far ?? -1; if (far > was){ best.far = far; try { localStorage[KEY + '-best'] = JSON.stringify(best) } catch (e){} }
  try { delete localStorage[KEY] } catch (e){}
  say(''); let seed = G.seed, names = G.ups.map(k => UPS[k][0]).join(', ')
  panel(title, [button(`<b>New run</b><span>${line}</span>`, () => start()), button(`<b>Same run again</b><span>Same boxes, same offers (seed ${seed})</span>`, () => start(seed)), button('<b>Copy a link to this run</b><span>For somebody else to try</span>', link), (() => { let b = button(`<b>Best: ${best.far >= 8 ? 'the whole block' : best.far + (best.far == 1 ? ' house' : ' houses')} lit</b><span>${names ? 'You had: ' + names : 'No rules picked up this time'}</span>`, () => {}); b.disabled = true; return b })()])
}

// ======== hands
function near(x, y, R, last, used){
  let b, bd = R; for (let h of site[G.h].hooks){ if (used?.has(h)) continue; let [u, v] = toScreen(h.p), d = Math.hypot(u - x, v - y); if (last) d *= h.run != last.run ? 1.9 : Math.abs(h.j - last.j) <= 1 ? .7 : 1.4; if (d < bd) bd = d, b = h } return b
}
canvas.addEventListener('pointerdown', e => {
  snd.wake(); mouse = [e.clientX, e.clientY]; if (state == 'run'){ anim.fast = true; return } if (state != 'hang' || gest) return
  try { canvas.setPointerCapture(e.pointerId) } catch (_){}
  let R = e.pointerType == 'mouse' ? 26 : 38, h = near(...mouse, R), end = cur?.path.at(-1); if (!h) return
  if (end){ let [u, v] = toScreen(end.p); if (Math.hypot(u - mouse[0], v - mouse[1]) < R) h = end }
  if (h != end){ drop(cur); let d = G.hand[sel]; cur = {t: d.t, p: d.p, path: [h], h: G.h, R: G}; shape(cur); snd.clip() }
  gest = {id: e.pointerId, x: mouse[0], y: mouse[1], x0: mouse[0], y0: mouse[1], type: e.pointerType}; sync()
})
canvas.addEventListener('pointermove', e => {
  mouse = [e.clientX, e.clientY]; if (!gest || gest.id != e.pointerId || !cur) return
  let {x, y} = gest, n = Math.ceil(Math.hypot(mouse[0] - x, mouse[1] - y)/6) || 1, ch = false, R = gest.type == 'mouse' ? 18 : 24, used = new Set(cur.path.slice(0, -2))
  if (!gest.moved && Math.hypot(mouse[0] - gest.x0, mouse[1] - gest.y0) < 5) return
  gest.moved = true
  for (let i = 1; i <= n; i++){
    let last = cur.path.at(-1), h = near(x + (mouse[0] - x)*i/n, y + (mouse[1] - y)*i/n, R, last, used); if (!h || h == last) continue
    if (h == cur.path.at(-2)) cur.path.pop(), snd.off(), ch = true, used = new Set(cur.path.slice(0, -2))
    else { if (pathLen(cur.path) + last.p.distanceTo(h.p) > room(G, cur.t)){ gest.short = now; continue } used.add(cur.path.at(-2)); cur.path.push(h); snd.clip(); ch = true }
  }
  gest.x = mouse[0]; gest.y = mouse[1]; if (ch) shape(cur), sync()
})
function up(e){
  if (!gest || gest.id != e.pointerId) return; let q = gest; gest = null; if (!cur) return
  if (!q.moved && cur.path.length == 1){      // a tap runs the string along that edge
    let h = cur.path[0], r = h.run.hooks, d = h.j > r.length/2 ? -1 : 1; for (let j = h.j + d; r[j] && r[j].front; j += d){ if (pathLen(cur.path) + r[j].p.distanceTo(cur.path.at(-1).p) > room(G, cur.t)) break; cur.path.push(r[j]) }
    shape(cur); snd.clip()
  }
  if (cur.path.length < 2){ drop(cur); cur = null }
  sync()
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up); canvas.addEventListener('pointerleave', () => { if (!gest) mouse = null })
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.target.tagName == 'SELECT') return
  if (e.code == 'Space' || e.key == 'Enter'){ if (state == 'hang' || state == 'run'){ e.preventDefault(); snd.wake(); go() } }
  else if (/^[1-5]$/.test(e.key)){ if (state == 'hang') choose(+e.key - 1); else if (state == 'offer') $('#over').querySelectorAll('button')[+e.key - 1]?.click() }
  else if ((e.key == 'z' || e.key == 'Escape') && state == 'hang' && cur){ drop(cur); cur = null; snd.off(); sync() }
})
for (let t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault())

// ---- drawn over the picture: the edges, the loose end, the numbers that jump off the wire
function overlay(){
  X.clearRect(0, 0, W, H); X.lineCap = 'round'
  if (state == 'hang' && view.t >= view.d){
    let had = new Set(G.parts); if (cur) for (let h of cur.path) had.add(h.run.h*128 + h.run.i)
    for (let r of site[G.h].own){
      let P = r.hooks.filter(d => d.front).map(d => toScreen(d.p)); if (!P.length) continue
      let done = had.has(r.h*128 + r.i); X.fillStyle = done ? 'rgba(255,255,255,.28)' : 'rgba(255,205,130,.85)'
      for (let [x, y] of P){ X.beginPath(); X.arc(x, y, done ? 1.2 : 1.8, 0, 7); X.fill() }
    }
    if (cur){
      X.strokeStyle = 'rgba(255,255,255,.75)'; X.lineWidth = 1.5; X.beginPath(); cur.path.forEach((h, i) => { let [x, y] = toScreen(h.p); i ? X.lineTo(x, y) : X.moveTo(x, y) }); X.stroke()
      let C = PALS[cur.p].c; cur.at.forEach((p, k) => { let [x, y] = toScreen(p); X.fillStyle = C[k % C.length]; X.beginPath(); X.arc(x, y + 1.5, clamp(TYPES[cur.t].size*32, 1.6, 3.6), 0, 7); X.fill() })
      let [x, y] = toScreen(cur.path.at(-1).p); X.lineWidth = 2; X.strokeStyle = gest?.short > now - .25 ? '#ff6a5a' : '#fff'; X.beginPath(); X.arc(x, y, 9, 0, 7); X.stroke()
      if (gest && mouse){ X.setLineDash([3, 5]); X.beginPath(); X.moveTo(x, y); X.lineTo(...mouse); X.stroke(); X.setLineDash([]) }
    } else if (mouse){ let h = near(...mouse, 26); if (h){ let [x, y] = toScreen(h.p); X.lineWidth = 2; X.strokeStyle = '#fff'; X.beginPath(); X.arc(x, y, 9, 0, 7); X.stroke() } }
  }
  if (anim?.phase == 'run' && anim.p){ let [x, y] = toScreen(anim.p), g = X.createRadialGradient(x, y, 0, x, y, 26); g.addColorStop(0, 'rgba(255,250,235,.95)'); g.addColorStop(.25, 'rgba(255,225,170,.45)'); g.addColorStop(1, 'rgba(255,200,120,0)'); X.fillStyle = g; X.fillRect(x - 26, y - 26, 52, 52) }
  X.textAlign = 'center'; X.textBaseline = 'middle'; pops = pops.filter(q => now - q.t < q.life)
  for (let q of pops){ let u = (now - q.t)/q.life, [x, y] = toScreen(q.p), z = q.size*(1 + .7*Math.exp(-u*14)); X.globalAlpha = Math.min(1, (1 - u)*2.500); X.font = `700 ${z}px system-ui`; X.lineWidth = 4; X.strokeStyle = 'rgba(0,0,0,.8)'; let px = clamp(x + q.dx*u, 24, W - 24), py = y - 14 - 44*(1 - Math.pow(1 - u, 2)); X.strokeText(q.text, px, py); X.fillStyle = q.col; X.fillText(q.text, px, py) }
  X.globalAlpha = 1
  if (anim?.phase == 'tally' && anim.t < .9){ let u = anim.t/.9, [x, y] = toScreen(tmp.set(site[G.h].x, 20, 0).clone()); X.globalAlpha = Math.min(1, (1 - u)*3); X.font = `800 ${clamp(W*.13, 44, 84)*(1 + .9*Math.exp(-u*16))}px system-ui`; X.lineWidth = 9; X.strokeStyle = '#000'; X.lineJoin = 'round'; let t = fmt(anim.o.score); X.strokeText(t, x, y); X.fillStyle = '#ffcf7a'; X.fillText(t, x, y); X.globalAlpha = 1 }
}

let last = performance.now(), cost = {draw: 0, look: 0, n: 0}, calm = 0
function frame(t){
  requestAnimationFrame(frame); let dt = clamp((t - last)/1000, 0, .1); last = t; now += dt; moving = false
  if (anim) run(dt)
  if (moving) calm = .5; else calm -= dt
  place(dt); let a = performance.now()
  if (dirty || calm > 0) draw(), moving = true, dirty = false
  let b = performance.now(); let ok = look.frame(cam, moving); let c = performance.now(); cost.draw += b - a; cost.look += c - b; cost.n++
  $('#busy').textContent = ok ? '' : 'Loading'; if (ok) overlay()
}
addEventListener('resize', resize); resize()
window.__rogue = {jump(i){ G.h = i; deal(G); begin() }, look, newRun, take, site, TYPES, PALS, UPS, TARGET, play, wander, flip, toScreen, start, seeded, cost, cam, houses, get G(){ return G }, get state(){ return state }, get cur(){ return cur }, choose, near}
{ let h = location.hash.slice(1), s = null; try { s = JSON.parse(localStorage[KEY] || 'null') } catch (e){}
  if (/^\d+$/.test(h)) start(+h); else if (s && site[s.h] && s.ups.every(k => UPS[k])){ G = {...s, fresh: false}; deal(G); begin() } else start() }
addEventListener('hashchange', () => { if (/^#\d+$/.test(location.hash)) start(+location.hash.slice(1)) })
requestAnimationFrame(frame)
