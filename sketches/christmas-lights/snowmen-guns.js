// The five earned guns: what each one does to a patch of ground, and how they add up. Gun 0, the plain stream, stays in snowmen.js.
// Damage kinds: heat burst flash web cut shock; an enemy's b.weak scales them. States, in seconds: b.wet b.frozen b.netted b.burning
import * as THREE from './three.module.min.js'
import {mul, KINDS} from './snowmen-enemies.js?5'
import {wound, land, heard} from './snowmen-zones.js?2'

// n: how many shots, fill: seconds for one more; by how well they were earned
export const GUNS = [{s: 'lights'}, {s: 'burst', n: [4, 5, 6], fill: [4.4, 3.7, 3], say: 'Burst. Cracks ice, and finishes what is netted or frozen'}, {s: 'net', n: [2, 3, 4], fill: [6, 5, 4], say: 'Net. Drags a group into a heap. Then burst it'},
  {s: 'strobe', n: [2, 3, 4], fill: [9, 7.5, 6], say: 'Strobe. Freezes what is in front of you.\nThen a burst shatters them'}, {s: 'shock', n: [6, 8, 10], fill: [1.7, 1.4, 1.1], say: 'Shock. Jumps between them, further if they are wet.\nLights make them wet'}, {s: 'flood', n: [1, 2, 3], fill: [11, 9, 7], say: 'Floodlight. Set it down and it holds that spot'}]
let X; export const arm = x => { X = x }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = Math.random, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), dim = (c, k) => [c[0]*k, c[1]*k, c[2]*k], HOT = [1, .5, .14], LAMP = [1, .86, .6], BLUE = [.45, .65, 1]
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), mid = b => V(b.pos.x, b.pos.y + (b.ball ? 1.35 : 2.5)*b.s, b.pos.z), men = () => X.S.men.filter(b => X.alive(b) && !(b.wake > .1))
// strong and weak hits look and sound different; not more than a few a second from any one of them
function show(b, kind){ if (X.T < (b.shown || 0)) return; b.shown = X.T + .35; X.feel(b, kind, mid(b)) }
// everything that hurts one of them. amount: feet of snow off all round; p, d: where and which way, for a bite and a shove
export function hit(b, kind, amount, p, d){
  let {S} = X, k = mul(b, kind); show(b, kind); b.dirty = true; if (amount > .02) b.next = 0
  if (kind == 'burst' || kind == 'shock'){ if (kind == 'burst' && b.frost && b.stun && !b.dead && !b.lump){ if (mul(b, 'flash') >= 1) combo('Frozen, so it shatters'); X.shatter(b, true); if (b.dead) return k; amount *= 1.4 } X.crack(b, k*(kind == 'burst' ? 4 + S.lvl[1] : 1.3 + .3*S.lvl[4])) }
  if (kind == 'flash') X.crack(b, 3*k)
  if (kind == 'shock' && k <= .5 && !(b.wet > 0)) return k      // dry, those only jolt
  b.erode += amount*k*X.HARD()*(b.iced ? .2 : 1)*(b.big ? .15 : 1)/Math.max(.7, b.s)*(b.ball ? 3 : KINDS[b.kind]?.neck || 1)
  if (p && k >= 1 && !b.iced && !b.gone){ let o = mid(b), v = o.clone().sub(p), l = v.length() || 1, t = b.ray(p, v.divideScalar(l), l + 3); if (t < 1e3) b.carve(X.lp.x, X.lp.y, X.lp.z, Math.min(1.1, 1.8*amount*k)*X.HARD()/Math.max(.8, b.s)) }
  if (d && !b.big) b.push.x += d.x, b.push.z += d.z
  return k
}
export function stepStates(b, dt){
  b.wet = Math.max(0, (b.wet || 0) - dt); b.netted = Math.max(0, (b.netted || 0) - dt); b.burning = Math.max(0, (b.burning || 0) - dt); b.frozen = b.frost ? Math.max(0, (b.frozen || 0) - dt) : 0
  if (b.netted) b.wrap = Math.max(b.wrap, .15); if (b.burning && !b.dead){ hit(b, 'heat', dt*.02); b.src = 1; b.flinch = Math.max(b.flinch, .08) }
}
export const soak = (b, t = 4) => { b.wet = Math.max(b.wet || 0, t) }
// the first time two of them add up, say so
function combo(s){ let {S} = X; S.combos ||= {}; if (!S.combos[s]) S.combos[s] = 1, X.say(s, 2.6) }

// ---- one shot
export function fire(i, l){
  let {S, me, snd} = X
  if (i == 1){ S.cool = .7; me.kv += 9; tone(130, 46, .22, 1.8); grit(300, .14, 1.6, 700); lob(1, l, 58) }
  if (i == 2){ S.cool = .9; me.kv += 6; grit(500, .24, 1.7, 1700); tone(240, 90, .14, .9); lob(2, l, 50) }
  if (i == 3){ strobe(l); X.equip(S.prev); S.cool = .3 }
  if (i == 4){ S.cool = .55; me.kv += 4; shock(l) }
  if (i == 5){ S.cool = .8; me.kv += 3; snd.clunk(); let h = X.target(X.dir), d = Math.min(h.t, 30), p = X.eye.clone().addScaledVector(h.d, d), f = V(Math.sin(me.yaw), 0, -Math.cos(me.yaw)); p.addScaledVector(f, -Math.min(d - 4, h.b ? 9 : 2)); X.shoveOut(p, .8); p.y = X.ground(p.x, p.z)
    S.floods.push({p, f, l, t: 0, life: 12 + 3*l, R: 19 + 3*l, a: .56 + .06*l, pool: null}); if (S.floods.length > 3) S.floods[0].t = 99; X.equip(S.prev); S.cool = .3 }
}
const tone = (...a) => X.tone(null, a[0], a[1], a[2], a[3], 'triangle'), grit = (f, dur, vol, f1) => X.grit(null, f, dur, vol, 0, .8, f1)
function lob(g, l, v){      // falls where you aim
  let {S} = X, a = X.muzzle().clone(), h = X.target(X.dir), to = X.eye.clone().addScaledVector(h.d, Math.min(h.t, 75)), t = Math.max(.12, a.distanceTo(to)/v); if (h.b) S.hits++
  if (h.b?.push) to.x += h.b.push.x*t*.5, to.z += h.b.push.z*t*.5; let w = to.clone().sub(a).divideScalar(t); w.y += 14*t; S.lobs.push({g, l, p: a, v: w, t: 0, c: S.col++, to, T: t})
}
function boom(p, l){
  heard(p, 90)
  let {S} = X, R = 7 + 1.2*l, y = X.ground(p.x, p.z), n = 0; X.burst(p, 26, 9, .12); X.grit(p, 520, .3, 5, 0, .6, 130); X.tone(p, 120, 30, .34, 5); X.me.shake = Math.max(X.me.shake, clamp(1 - flat(p, X.me)/45, 0, .6))
  for (let b of men()){ let o = mid(b), e = Math.max(0, o.distanceTo(p) - 1.2*b.s); if (e > R) continue; let u = 1 - .6*e/R, x = o.x - p.x, z = o.z - p.z, q = Math.hypot(x, z) || 1, net = b.netted > 0, ice = b.iced && !b.big; if (net) combo('Netted, so the burst tears them apart'); b.src = 1; b.flinch = .5; n++; wound(b, p, 'burst', 6 + 2*l)
    hit(b, 'burst', (.045 + .015*l)*u*(net ? 5 : ice ? 3 : 1), net || ice ? p : null, net ? null : V(x/q*13*u, 0, z/q*13*u)) }
  for (let b of S.balls) if (b.p.distanceTo(p) < R) X.burst(b.p, 8, 3), b.dead = true; if (n) X.tick(true)
  S.rings.push({p: V(p.x, y, p.z), R, t: 0, T: .32, c: HOT}); let L = []; for (let i = 0; i < 16; i++){ let a = i*2.4, r = Math.sqrt((i + .5)/16)*(4.2 + .5*l), x = p.x + Math.cos(a)*r, z = p.z + Math.sin(a)*r; L.push([x, X.ground(x, z) + .07, z, i]) }
  S.fires.push({p: V(p.x, y, p.z), r: 4.6 + .5*l, t: 0, life: 5 + l, L}); X.warm(V(p.x, 0, p.z), .8)
}
function drop(p, l){
  let {S} = X, R = 8 + 1.2*l, c = V(p.x, 0, p.z), L = men().filter(b => flat(b.pos, c) < R + b.s).sort((a, b) => flat(a.pos, c) - flat(b.pos, c)).slice(0, 5 + 2*l), small = L.filter(b => !b.big), T = 3.6 + .5*l
  if (small.length){ c.set(0, 0, 0); for (let b of small) c.x += b.pos.x/small.length, c.z += b.pos.z/small.length } c.y = X.ground(c.x, c.z)
  for (let b of L){ let t = T*(b.big ? .45 : 1)*Math.max(.4, Math.min(1.5, mul(b, 'web'))); b.netted = t; b.src = 2; b.rush = 0; hit(b, 'web', .05) } if (L.length > 1) X.tick(true); else if (L.length) X.tick(); X.snd.wrap(p); X.grit(p, 380, .2, 3, 0, .8, 160)
  S.nets.push({c, R, L: small, t: 0, T: L.length ? T : 1.6, h: L.length ? Math.max(...L.map(b => (b.ball ? 2.9 : 4.9)*Math.min(b.s, 1.5))) : .1, col: S.col++})
}
function strobe(l){
  let {S, me, eye, dir, T} = X, far = 38 + 7*l, n = 0; X.glare(1); X.snd.flash(); S.rings.push({p: V(me.x, 0, me.z), R: far, t: 0, T: .3, c: [.85, .92, 1], yaw: me.yaw, a: .6})
  for (let b of men()){ let o = mid(b).sub(eye), d = o.length(), e = o.clone().divideScalar(d); if (d > far || Math.abs(Math.atan2(Math.sin(Math.atan2(o.x, -o.z) - me.yaw), Math.cos(Math.atan2(o.x, -o.z) - me.yaw))) > .6 || X.trace(eye, e, d) < d - 2.2) continue
    if (b.big){ if (T < (b.im || 0)) continue; b.im = T + 6 } let wet = b.wet > 0 && !b.big; if (wet) combo('Wet, so they stay frozen longer'); let k = hit(b, 'flash', b.big ? 0 : .02*l); b.stun = Math.max(b.stun, (b.big ? 1.1 + .3*l : (2.4 + .7*l)*(wet ? 1.6 : 1))*clamp(k, .3, 1.6)); b.src = 3; b.frost = true; b.frozen = b.stun; b.vel.set(0, 0, 0); n++ }
  for (let b of S.balls) if (b.p.clone().sub(eye).normalize().dot(dir) > .75) X.burst(b.p, 8, 2), b.dead = true; if (n) S.hits++, X.tick(n > 2)
}
function shock(l){
  let {S, eye} = X, h = X.target(X.dir), far = Math.min(h.t, 48 + 6*l), from = X.muzzle().clone(), to = eye.clone().addScaledVector(h.d, far), b = h.b && h.t <= far && h.b.push && X.alive(h.b) ? h.b : null, seen = [], left = 3 + l
  X.tone(null, 1250, 140, .1, .8, 'sawtooth'); X.grit(null, 3000, .07, 1.8, 0, .6, 900); X.tone(null, 90, 40, .14, 1.6); S.zaps.push({a: from, b: to, t: 0, s: rnd()*9}); X.knock(far)
  heard(b ? X.me : to); if (b) S.hits++, land(b, h.lp, 'shock', 6 + 2*l, h.z); while (b){      // on to the nearest one it hasn't been in; water and the wires of a net carry it further
    seen.push(b); let o = mid(b), wet = b.wet > 0, net = b.netted > 0, reach = wet || net ? 19 : 9; if (wet && seen.length > 1) combo('Wet, so the shock jumps further and hits harder'); b.src = 4; b.stun = Math.max(b.stun, b.big ? .15 : wet ? 1 : .45); b.flinch = .4
    hit(b, 'shock', (.03 + .012*l)*(wet ? 3 : 1), wet && seen.length < 2 ? from : null); X.grit(b, 2300, .06, 2.4, seen.length*.05, 1, 800); X.tone(b, 700, 120, .08, 1.4, 'sawtooth', seen.length*.05)
    if (!wet && left-- <= 0) break; let q = null, m = reach; for (let c of men()) if (!seen.includes(c)){ let d = flat(c.pos, b.pos) - (c.s + b.s - 2)*1.2; if (d < m) m = d, q = c } if (q) S.zaps.push({a: o, b: mid(q), t: -seen.length*.05, s: rnd()*9}); b = seen.length < 14 ? q : null
  }
  if (seen.length) X.tick(seen.length > 2)
}

// ---- one step
export function stepGuns(dt){
  let {S} = X
  for (let f of S.lobs){
    let a = f.p.clone(); f.t += dt; f.v.y -= 28*dt; f.p.addScaledVector(f.v, dt); let d = f.p.clone().sub(a), l = d.length(); d.divideScalar(l); let h = X.aimAt(a, d, l + .4), y = X.ground(f.p.x, f.p.z)
    if (h || f.p.y < y + .2 || f.t > f.T*.7 && X.trace(a.clone().addScaledVector(d, -1), d, l + 1.3) < l + 1.2 || f.t > 4){ f.done = true; if (h) f.p.copy(a).addScaledVector(d, Math.max(0, h.t - .5)); f.p.y = Math.max(f.p.y, y + .6); f.g == 1 ? boom(f.p, f.l) : drop(f.p, f.l) }
  } S.lobs = S.lobs.filter(f => !f.done)
  for (let f of S.fires){ f.t += dt; for (let b of men()) if (flat(b.pos, f.p) < f.r + .8*b.s) b.burning = Math.max(b.burning || 0, .5) } S.fires = S.fires.filter(f => { if (f.t > f.life) X.warm(V(f.p.x, 0, f.p.z), -.8); return f.t <= f.life })
  for (let n of S.nets){ n.t += dt; n.L = n.L.filter(b => X.alive(b)); for (let b of n.L) if (mul(b, 'web') >= 1.5) b.src = 2, hit(b, 'web', dt*.12)      // the ones it suits, it cuts to pieces
    n.L.forEach((b, i) => { let a = i/n.L.length*6.283, r = n.L.length > 1 ? 1.1 + .22*n.L.length : 0, x = n.c.x + Math.cos(a)*r - b.pos.x, z = n.c.z + Math.sin(a)*r - b.pos.z, d = Math.hypot(x, z); if (d > .1){ let k = Math.min(d, dt*(4 + d*3.2))/d; b.pos.x += x*k; b.pos.z += z*k; b.vel.set(0, 0, 0) } })
    if (n.t > .35){ let r = n.L.length ? 3.1 + .4*n.L.length : n.R*.8; n.R += (r - n.R)*Math.min(1, dt*5) } if (n.t > n.T && !n.done){ n.done = true; for (let i = 0; i < 8; i++){ let a = i*.785; S.falling.push({p: V(n.c.x + Math.cos(a)*n.R*.8, n.c.y + 1.5, n.c.z + Math.sin(a)*n.R*.8), vy: 0, c: X.RGB[i % 5]}) } } } S.nets = S.nets.filter(n => !n.done)
  for (let f of S.floods){
    f.t += dt; for (let b of men()){ let x = b.pos.x - f.p.x, z = b.pos.z - f.p.z, d = Math.hypot(x, z); if (d < 1.9*Math.max(1, b.s) && !b.stun && !b.netted){ f.t = 99; X.snd.snap(f.p); X.say('They knocked the floodlight over', 2); break } if (d > f.R + b.s || (x*f.f.x + z*f.f.z)/d < Math.cos(f.a)) continue; b.src = 9; soak(b, 1.5); b.flinch = Math.max(b.flinch, .12); if (!b.big) b.wrap = Math.max(b.wrap, .1); hit(b, 'heat', dt*(.03 + .01*f.l)*(1.2 - .5*d/f.R)) }
  } S.floods = S.floods.filter(f => { if (f.t > f.life && f.pool) free(f); return f.t <= f.life })
  for (let r of S.rings) r.t += dt; S.rings = S.rings.filter(r => r.t < r.T); for (let z of S.zaps) z.t += dt; S.zaps = S.zaps.filter(z => z.t < .22)
}
export const clear = S => { for (let f of S?.floods || []) if (f.pool) free(f); return {lobs: [], fires: [], nets: [], floods: [], rings: [], zaps: []} }

// ---- what you see
const glow = new THREE.MeshBasicMaterial({vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide}), free = f => { X.scene.remove(f.pool); f.pool.geometry.dispose(); f.pool = null }
function pool(f){      // the floodlight's patch, laid over the ground
  let P = [], C = [], I = [], A = 18, B = 10, yaw = Math.atan2(f.f.x, f.f.z); for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++){ let u = i/A*2 - 1, r = 1 + (f.R - 1)*j/B, a = yaw + u*f.a, x = f.p.x + Math.sin(a)*r, z = f.p.z + Math.cos(a)*r, k = .34*(1 - .6*j/B)*Math.min(1, (1 - Math.abs(u))*5 + .15)*(j == B ? .3 : 1); P.push(x, X.ground(x, z) + .16, z); C.push(k, k*.84, k*.55); if (i && j){ let n = i*(B + 1) + j; I.push(n, n - 1, n - B - 2, n, n - B - 2, n - B - 1) } }
  let g = new THREE.BufferGeometry; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); f.pool = new THREE.Mesh(g, glow); f.pool.frustumCulled = false; X.scene.add(f.pool)
}
export function drawGuns(LB){
  let {S, T, me} = X, near = X.powered(), q = new THREE.Quaternion
  for (let f of S.lobs){ if (f.g == 1) for (let j = 0; j < 4; j++) LB.push([f.p.x - f.v.x*j*.012, f.p.y - f.v.y*j*.012, f.p.z - f.v.z*j*.012, dim(HOT, 1 - j*.24), .24 - j*.045]); else { let R = Math.min(3.4, .5 + f.t*9), u = V(f.v.z, 0, -f.v.x).normalize(), was = null, fst; for (let i = 0; i < 12; i++){ let a = i/12*6.283 + f.t*5, p = f.p.clone().addScaledVector(u, Math.cos(a)*R); p.y += Math.sin(a)*R; LB.push([p.x, p.y, p.z, X.RGB[i % 5], .09]); if (was) X.wire(was, p); else fst = p; if (i % 3 == 0) X.wire(f.p, p, .6); was = p } X.wire(was, fst) } }
  for (let f of S.fires){ let k = Math.min(1, (f.life - f.t)*1.2, .3 + f.t*4); for (let [x, y, z, i] of f.L){ let w = Math.sin(T*(11 + i % 5) + i*7)*.5 + .5; LB.push([x, y + w*.35, z, dim([1, .34 + .25*w, .08], k*(.55 + .45*w)), .10 + .1*w]) } }
  for (let n of S.nets){ let D = Math.min(1, n.t*6), at = (r, a) => { let x = n.c.x + Math.cos(a)*r*n.R, z = n.c.z + Math.sin(a)*r*n.R; return V(x, X.ground(x, z) + .1 + n.h*Math.max(0, 1 - r*r*r) + (1 - D)*3, z) }, top = at(0, 0); for (let i = 0; i < 12; i++){ let a = i/12*6.283, was = top; for (let j = 1; j <= 4; j++){ let p = at(j/4, a); X.wire(was, p, .7); X.wire(p, at(j/4, a + .5236), .7); LB.push([p.x, p.y, p.z, X.RGB[(i + j + n.col) % 5], .11]); was = p } } }
  for (let f of S.floods){
    if (!f.pool) pool(f); let on = f.life - f.t > 2.5 || Math.sin(T*30) > -.2; f.pool.visible = on; let h = V(f.p.x, f.p.y + 3.1, f.p.z), r = V(f.f.z, 0, -f.f.x); for (let a of [0, 2.1, 4.2]) X.wire(V(f.p.x + Math.cos(a)*1.1, f.p.y, f.p.z + Math.sin(a)*1.1), h, 3); q.setFromUnitVectors(V(0, 0, 1), f.f); X.put('flood', h, q, 1)
    if (on) for (let i of [-1, 0, 1]) LB.push([h.x + r.x*i*.42 + f.f.x*.4, h.y, h.z + r.z*i*.42 + f.f.z*.4, LAMP, .15]); if (on) for (let i = 1; i < 4; i++) LB.push([f.p.x + f.f.x*f.R*i*.25, f.p.y + 2.2, f.p.z + f.f.z*f.R*i*.25, dim(LAMP, .5), .03])
  }
  for (let r of S.rings){ let u = r.t/r.T, R = r.R*(.25 + .75*Math.sqrt(u)), n = r.yaw == null ? 26 : 22; for (let i = 0; i < n; i++){ let a = r.yaw == null ? i/n*6.283 : r.yaw + (i/(n - 1)*2 - 1)*r.a, x = r.p.x + Math.sin(a)*R, z = r.p.z - Math.cos(a)*R; LB.push([x, X.ground(x, z) + .25, z, dim(r.c, 1 - u*.7), .16]) } }
  for (let z of S.zaps) if (z.t >= 0){ let d = z.b.clone().sub(z.a), l = d.length(), n = clamp(Math.ceil(l/1.3), 3, 30), was = z.a, e = Math.floor(z.t*28) + z.s; for (let i = 1; i <= n; i++){ let p = z.a.clone().addScaledVector(d, i/n), w = i < n ? .55*Math.min(1, p.distanceTo(X.eye)/16) : 0; p.x += Math.sin(i*12.9 + e*5)*w; p.y += Math.sin(i*7.7 + e*9)*w; p.z += Math.sin(i*4.3 + e*7)*w; let L = p.clone().sub(was), m = L.length(), k = Math.min(1, was.distanceTo(X.eye)/16)*(1 - z.t*3); q.setFromUnitVectors(V(0, 0, 1), L.divideScalar(m)); X.put('zap', was, q, k, k, m); if (i % 2 == 0 || i == n) LB.push([p.x, p.y, p.z, dim(BLUE, 1 - z.t*3), i == n ? .22 : .08]); was = p } }
  for (let b of S.men) if (X.alive(b) && b.wet > 0 && !b.frost && Math.hypot(b.pos.x - me.x, b.pos.z - me.z) < 60) for (let i = 0; i < 4; i++){ let u = (T*.9 + i*.27 + b.sd) % 1, a = i*1.7 + b.sd, r = b.s*(b.ball ? 1.3 : 1.12), y = b.pos.y + (3 - 2.8*u*u)*b.s*(b.ball ? .8 : 1); X.put('drip', V(b.pos.x + Math.cos(a)*r, y, b.pos.z + Math.sin(a)*r), q.identity(), 1) }
}
export const kit = (many, make, C) => ({zap: many(make(g => g.tube(V(0, 0, 0), V(0, 0, 1), .035, .035, C('#c4d8ff'), 0, 5)), 260), drip: many(make(g => g.ball(V(0, 0, 0), V(.045, .13, .045), C('#7fb4e6'), 0, 6)), 90), flood: many(make(g => { let k = C('#e0a21c'), d = C('#25282b'); for (let i of [-1, 0, 1]) g.tube(V(i*.42, 0, -.14), V(i*.42, 0, .3), .16, .24, i ? k : k, 0, 12); g.tube(V(-.7, -.02, -.1), V(.7, -.02, -.1), .06, .06, d, 0, 8) }), 4)})

// ---- in the hand
export const HAND = (C, hold) => { let ink = C('#222427'), iron = C('#4d5358'), wood = C('#7a5a38'), tape = C('#7f8488'), black = C('#0c0c0c'), t = (g, z0, z1, r0, r1, c, n = 18) => g.tube(V(0, 0, z0), V(0, 0, z1), r0, r1, c, 0, n), grip = (g, z) => g.tube(V(0, -.1, z), V(0, -.32, z + .03), .04, .045, wood, 0, 10); return [
  g => { hold(g); t(g, .1, -.3, .09, .13, iron); t(g, -.3, -.42, .19, .19, ink, 22); t(g, -.42, -.98, .125, .125, C('#8a2f1c'), 22); t(g, -.98, -1.05, .15, .15, tape, 22); t(g, -1.049, -1.051, .12, .001, black, 22); grip(g, -.66) },
  g => { hold(g); t(g, .1, -.4, .09, .09, iron); t(g, -.4, -.9, .08, .19, C('#2f4a38'), 14); t(g, -.9, -.94, .205, .205, tape, 14); t(g, -.88, -.882, .17, .001, black, 14); grip(g, -.38) },
  g => { hold(g); t(g, .1, -.45, .1, .1, ink); t(g, -.45, -.72, .11, .23, iron, 26); t(g, -.72, -.75, .24, .24, ink, 26); t(g, -.715, -.6, .22, .05, C('#d9dde0'), 26) },
  g => { hold(g); t(g, .1, -.5, .09, .09, ink); for (let z of [-.12, -.22, -.32, -.42]) t(g, z, z - .05, .15, .15, C('#b06a2a')); for (let i of [-1, 1]) g.tube(V(i*.06, 0, -.5), V(i*.2, .02, -.78), .03, .028, iron, 0, 8), g.tube(V(i*.2, .02, -.78), V(i*.11, .02, -1.04), .028, .012, tape, 0, 8); grip(g, -.4) },
  g => { hold(g); t(g, .1, -.55, .05, .05, iron); for (let i of [-1, 0, 1]) g.tube(V(i*.23, .02, -.5), V(i*.23, .02, -.72), .08, .125, C('#e0a21c'), 0, 14); g.tube(V(-.38, .02, -.5), V(.38, .02, -.5), .035, .035, ink, 0, 8); for (let i of [-1, 1]) g.tube(V(i*.1, -.08, -.2), V(i*.16, -.1, -.95), .02, .02, tape, 0, 6) }] }
export function lamps(i, lamp){      // the lights on it: how many shots are left, and whether it is ready
  let {S, T} = X, u = S.ammo[i], ok = u >= 1 && S.cool < .3
  if (i == 1){ for (let k = 0; k < 5; k++) if (u > k) lamp(Math.cos(k*1.257)*.19, Math.sin(k*1.257)*.19, -.43, dim(HOT, .4), .016); if (ok) lamp(0, 0, -1.06, dim(HOT, .5), .045) }
  if (i == 2) for (let k = 0; k < 10; k++) lamp(Math.cos(k*.628)*.2, Math.sin(k*.628)*.2, -.95, dim(X.RGB[k % 5], ok ? .4 : .08), .012)
  if (i == 3) lamp(0, 0, -.72, dim([1, 1, 1], u >= 1 ? .4 : .05), .04)
  if (i == 4) for (let k of [-1, 1]) lamp(k*.11, .02, -1.05, dim(BLUE, ok ? .55 + .25*Math.sin(T*40 + k) : .1), .03)
  if (i == 5) for (let k of [-1, 0, 1]) lamp(k*.23, .02, -.73, dim(LAMP, u >= 1 ? .35 : .05), .05)
}
