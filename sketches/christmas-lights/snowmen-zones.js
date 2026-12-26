// What happens depends on where a shot lands. Every character carries a few spots; a light counts for the one it touches, a burst for all that are near.
// What the names mean and what decorations use is in the notes above zones(). init(ctx) once, from snowmen.js
import * as THREE from './three.module.min.js'
import {mul} from './snowmen-enemies.js?5'
let X; export const init = x => { X = x }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = Math.random, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), turn = a => Math.atan2(Math.sin(a), Math.cos(a)), one = V(), two = V(), q0 = new THREE.Quaternion
const isEye = k => k.startsWith('eye'), pal = [.16, .13, .1]
const at = (b, z) => typeof z.at == 'function' ? z.at(b) : z.at, world = (b, p) => { let v = V(...p); if (b.warp) b.warp(v); return v.applyMatrix4(b.m) }, open = (b, z) => !z.broken && (!z.if || z.if(b))
const turned = (b, i) => { let c = V(b.hx || 0, 4.24, .56), p = i.lp.clone(); if (i.f && b.hq) p.sub(c).applyQuaternion(b.hq).add(c); return [p.x, p.y, p.z] }
const eyeOf = (b, side) => X.S.items.find(i => i.own == b && isEye(i.k) && (i.lp.x - (b.hx || 0))*side > 0)
const stick = (b, side) => { let a = b.arm?.[side > 0 ? 1 : 0]; return a?.own == b ? a : null }
const once = (k, s) => { let S = X.S; S.spots ||= {}; if (!S.spots[k] && X.quietNow()) S.spots[k] = 1, X.say(s, 3) }
const wood = p => { X.burst(p, 7, 4, .07); X.grit(p, 1300, .05, 3, 0, .8, 500); X.tone(p, 330, 85, .13, 2.6, 'square') }

// ---- the spots. {name, at: [x, y, z] in his own feet or b => that, r, hp, on(b, z, how), if(b), band: only the height counts, item}
function usual(b){
  let eye = side => ({name: side < 0 ? 'eyeR' : 'eyeL', r: .3, hp: b.big ? 9 : 3, at: b => { let i = eyeOf(b, side); return i ? turned(b, i) : [0, -99, 0] }, if: b => !b.iced && !!eyeOf(b, side), gone: b => !eyeOf(b, side), on: b => eyeOut(b, side)})
  let arm = side => ({name: side < 0 ? 'armR' : 'armL', side, r: .42, hp: b.big ? 28 : b.kind == 'iced' ? 7 : 4, at: b => { let i = stick(b, side); return i ? [i.lp.x, i.lp.y, i.lp.z] : [0, -99, 0] }, if: b => !!stick(b, side), gone: b => !stick(b, side), on: b => dropArm(b, side)}), bare = b => !b.iced
  if (b.kind == 'roll') return [{name: 'ball', at: [0, 1.35, 0], r: 9, hp: 5, if: b => b.ball && b.phase == 'go', on: veer}]
  let L = [eye(-1), eye(1), arm(-1), arm(1)]
  if (b.kind == 'caller') L.unshift({name: 'mouth', at: b => [b.hx, 4, 1.15], r: .55, hp: 4, on: hush})
  if (b.kind == 'stare') return [...L, {name: 'knees', at: [0, .9, 0], band: true, r: .6, hp: 11, on: shrink}]
  let low = b.big ? [30, 40] : [9, 13]; L.push({name: 'base', at: [0, .55, 0], band: true, r: .5, hp: low[0], if: bare, on: (b, z) => { limp(b, .6); if (z.hp == low[0]) z.hp = low[1], z.got = 0, z.broken = 0; else root(b, b.big ? 4 : 6) }})
  if (!b.big) L.push({name: 'middle', at: [0, 1.85, 0], band: true, r: .28, hp: 8, if: bare, on: b => halve(b, 1.85)})
  return L
}
export function zones(b, L){ b.zones = (L || usual(b)).map(z => ({got: 0, broken: 0, ...z})); b.limp ??= 1; b.eyes = 2; b.armless ??= 0; for (let a of b.arm || []) for (let i = 0; i < 12 && a.own == b && b.at(a.in.x, a.in.y, a.in.z) < .12; i++) a.in.x *= .85, a.in.z *= .85; return b }      // arms start firmly in the snow

// the spot at p, in his own feet
function spot(b, p, extra = 0){ let best = null, m = 1; for (let z of b.zones || []) if (open(b, z)){ let c = at(b, z), d = (z.band ? Math.abs(p.y - c[1]) : Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]))/(z.r + extra); if (d < m) m = d, best = z } return best }
function take(b, z, kind, n){
  if (!z || !open(b, z) || !X.alive(b)) return; z.got = (z.got || 0) + n*clamp(mul(b, kind), .5, 2)*X.HARD(); b.sore = X.T; if (z.got < z.hp) return
  z.broken = X.T; X.S.broke = (X.S.broke || 0) + 1; if (z.item?.own == b) X.loosen(z.item); X.tick(true); z.on(b, z, kind); dispatchEvent(new CustomEvent('zone', {detail: {b, name: z.name, how: kind}}))
}
// one landed at p (his own feet); z: the arm it hit, if it hit an arm
export function land(b, p, kind, n, z){
  if (!b.zones || !X.alive(b) || b.lump) return; if (kind == 'heat' && !z && p.y > 3.6) b.sorehead = (b.sorehead || 0) + n
  if (b.iced && !b.big && !z){ let c = b.chip; if (!c || c.p.distanceTo(p) > 1) c = b.chip = {p: p.clone(), n: 0}; if (b.patch) return; c.p.lerp(p, .1); if ((c.n += n) < 16) return      // the same place long enough and the ice there gives way
    b.patch = c.p; b.carve(c.p.x, c.p.y, c.p.z, .4); b.next = 0; X.snd.crack(b); X.burst(c.p.clone().applyMatrix4(b.m), 12, 5, .12); X.tick(true); once('patch', 'His ice is open there. Keep at it') }
  take(b, z || spot(b, p, .06), kind, n)
}
export const soft = (b, p) => b.iced && b.patch && b.patch.distanceTo(p) < .95      // through the ice
// from anywhere: p a point in the world, null for all of him; everything near it takes some
export function wound(b, p, kind, n){ if (!b.zones || !X.alive(b)) return; if (!p) return b.zones.forEach(z => take(b, z, kind, n)); let R = 5; for (let z of [...b.zones]) if (open(b, z)){ let c = at(b, z), w = z.band ? world(b, [0, c[1], 0]) : world(b, c), d = Math.max(0, w.distanceTo(p) - b.s); if (d < R) take(b, z, kind, n*(1 - d/R)) } }

// arms are thin and stand clear of the snow: does this shot meet one before far?
export function arms(o, d, far){
  let best = null; for (let b of X.S.men) if (b.zones && X.alive(b) && b.pos.distanceToSquared(o) < 1e4) for (let z of b.zones) if (z.side && open(b, z)){
    let i = stick(b, z.side); if (!i) continue; let a = one.copy(i.lp).applyMatrix4(b.m), l = 1.75*i.s*b.s, u = two.set(0, .04, 1).normalize().applyQuaternion(q0.copy(b.q).multiply(i.dq || i.q)), w = a.clone().sub(o), k = u.dot(d), e = w.dot(d), f = w.dot(u), D = 1 - k*k, s = clamp(D < 1e-4 ? 0 : (k*e - f)/D, 0, l), t = e + s*k; if (t < 1 || t > far) continue
    let gap = w.addScaledVector(u, s).addScaledVector(d, -t).length(); if (gap < .13*b.s + t*.004){ far = t; best = {b, t, z, lp: i.lp.clone().addScaledVector(two.applyQuaternion(q0.copy(b.q).invert()), s/b.s), ld: d.clone().transformDirection(b.inv)} }
  } return best
}
export const over = h => h.b && X.alive(h.b) && !h.b.lump && !h.b.asleep ? h.z || (h.b.iced && !h.b.big ? soft(h.b, h.lp) && {name: 'patch'} : spot(h.b, h.lp, .06)) : null

// ---- what comes of it
export function dropArm(b, side){
  let i = stick(b, side), k = side > 0 ? 2 : 1; if ((b.offs || 0) & k) return; b.offs = (b.offs || 0) | k; one.set(0, 0, 0); if (i){ let p = i.lp.clone().applyMatrix4(b.m); X.loosen(i); i.v.addScaledVector(one.copy(p).sub(X.me).setY(0).normalize(), 5); wood(p) } b.armless = Math.min(2, (b.armless || 0) + 1); b.cost = (b.cost || 14)*.5; b.swing = 0; b.flinch = 1; if (!b.big) b.reel = X.T + 1, b.grab = Math.max(b.grab || 0, 2.2); b.push.addScaledVector(one, 4)
  if (b.kind == 'throw'){ b.kind = 'walk'; b.v *= 1.25; b.told = false; once('throw', "He can't throw now") } if (b.armless > 1) b.ram = true, b.v *= 1.2
}
export function limp(b, k){ b.limp = Math.max(.3, (b.limp ?? 1)*k); b.list = .16*(rnd() < .5 ? -1 : 1); X.snd.crunch(b); X.burst(one.copy(b.pos).setY(b.pos.y + .6), 14, 4) }
export function root(b, secs){ b.rootT = Math.max(b.rootT || 0, X.T + secs); b.rush = 0; X.snd.thud(b) }
export function eyeOut(b, side){
  let i = eyeOf(b, side); if (i) X.loosen(i); X.burst(world(b, [b.hx || 0, 4.4, 1.1]), 9, 5); X.snd.ow(b); b.flinch = .5; b.eyes = Math.max(0, (b.eyes ?? 2) - 1); b.off = side; if (!b.eyes) blind(b)
}
export function blind(b){ if (b.dark) return; b.eyes = 0; b.dark = true; b.prey = null; b.lurk = false; b.rush = 0; b.ear = X.T; once('blind', 'Blind. He goes by the sound of your shots') }
export function wild(b, secs){ if ((b.wildT || 0) > X.T) return; b.wildT = X.T + secs; b.reel = X.T + .7; b.lurk = false; b.swing = 0; X.snd.growl(b) }
export function hush(b){ if (b.hushed) return; b.hushed = true; b.howl = 0; b.cd = 1e9; b.nerve = 1e9; for (let i of X.S.items.filter(i => i.own == b && i.k.startsWith('maw'))) X.loosen(i); X.snd.ow(b); X.burst(world(b, [b.hx || 0, 4, 1.2]), 14, 5); once('hush', 'That shut him up') }
export function shrink(b){ if (b.kneel) return; b.kneel = true; slab(b, .9); limp(b, 1.35) }
export function halve(b, y){ if (b.crawl) return; slab(b, y); b.halved = true }
function slab(b, y){ let {d, nx, ny, cell: c} = b, j = Math.round((y - b.oy)/c); for (let i = 0; i < d.length; i++) if (Math.abs(Math.floor(i/nx) % ny - j) < 1) d[i] = -c; b.dirty = true; b.next = 0; b.src ??= 0; X.snd.crunch(b); X.burst(world(b, [0, y, 0]), 26, 6) }
function veer(b, z){ let v = b.vel, a = (rnd() < .5 ? -1 : 1)*(.7 + rnd()*.5), x = v.x*Math.cos(a) - v.z*Math.sin(a); v.z = v.x*Math.sin(a) + v.z*Math.cos(a); v.x = x; z.broken = 0; z.got = -6; X.snd.crunch(b); X.burst(b.pos, 12, 5) }
function ends(b, secs, share){ b.ends = Math.min(b.ends || 1e9, X.T + secs); b.prey = null; b.lurk = b.still = false; b.floor = share }

// called with the pieces he is in after each melt, biggest first. A cut through the middle leaves the top going on alone; a head shot off leaves the rest
export function sever(b, L){
  if (!L.length || !b.zones || b.own && b.kind != 'tinsel' || b.big || b.ball || b.dead || b.lump || !b.head0) return L; let main = L[0], top = L.reduce((m, p) => p[3] > m[3] ? p : m, main)
  if (L.length > 1 && !b.headless && top[3] > b.head0*.3){
    let low = L.reduce((m, p) => p[2] < m[2] ? p : m, main); if (top != low && top[1] > b.n0*.2){ L = [top, ...L.filter(p => p != top)]; b.zones = b.zones.filter(z => !['base', 'middle', 'knees'].includes(z.name)); b.n0 = top[1]; b.low0 = 1e9; if (!b.kneel || b.halved) b.crawl = true, b.cost = 5, b.limp = Math.min(b.limp, .7), ends(b, 6, .5); return L } }
  if (!b.headless && main[3] < b.head0*.22 && main[1] > b.n0*.3 && !(b.frost && b.stun) && (L.length > 1 && top[3] > b.head0*.25 || b.sorehead > 10)) behead(b, main[1])
  return L
}
function behead(b, n){ b.headless = true; b.eyes = 0; b.swing = 0; b.wildT = X.T + 9; b.reel = X.T + .5; b.howl = 0; b.zones = b.zones.filter(z => z.side || z.band); b.cost = (b.cost || 14)*1.25; b.limp = Math.max(b.limp, .8); b.swing = b.grab = 0; ends(b, 9, .4*n/b.n0); X.snd.crunch(b); X.tick(true); once('head', 'No head. Keep clear, he hits anyone') }
export const roll = (b, c) => { let x = b.pos.x - X.me.x, z = b.pos.z - X.me.z, l = Math.hypot(x, z) || 1, s = rnd() < .5 ? -1 : 1; c.vel.set((x - z*s*.7)/l*8, 5, (z + x*s*.7)/l*8); c.erode += .02 }      // a head goes off away from you

// ---- how he goes with it. A shot is heard where it lands, or from the gun if it landed on one of them
export const heard = (p, r = 60) => { X.S.noise = {x: p.x, z: p.z, t: X.T, r} }
const nearest = b => { let m = 1e9, o = null; for (let k of X.S.men) if (k != b && X.alive(k) && !(k.wake > 0)){ let d = Math.hypot(k.pos.x - b.pos.x, k.pos.z - b.pos.z); if (d < m) m = d, o = k } return [o, m] }
export function steer(b, dt, go, mx, mz, D){
  let {T, me, S} = X, p = b.pos; if (b.ends && T > b.ends) return X.kill(b), [0, mx, mz]
  if (!b.stun && !b.ball) for (let z of b.zones) if (z.gone && !z.broken && !b.headless && z.gone(b)) z.broken = T, z.on(b, z, 'heat')      // it melted out or fell off some other way
  if (b.rootT){ if (T < b.rootT) return [0, mx, mz]; b.rootT = 0; X.snd.crunch(b); X.burst(p, 16, 5) }
  let mad = b.headless || (b.wildT || 0) > T; if (mad || b.dark){
    if (T < (b.reel || 0)) return [0, mx, mz]; let [o, m] = nearest(b), to = null
    if (b.headless || mad){ if (T > (b.pick || 0)) b.pick = T + 1.1 + rnd()*.7, b.way = rnd()*6.283, b.to = rnd() < .8 ? (o && m < 13 && m < D ? o : me) : null; to = b.to && (b.to.pos || b.to); go = b.headless ? 2.8 : 1.5 }
    else { let n = S.noise; if (n && n.t > b.ear && Math.hypot(n.x - p.x, n.z - p.z) < n.r) b.ear = n.t, b.go = {x: n.x, z: n.z}; if (D < 13 || T - b.ear > 5) b.go = null; to = b.go || me; go = b.go && Math.hypot(b.go.x - p.x, b.go.z - p.z) < 3 ? 0 : 1 }
    if (to) mx = to.x - p.x, mz = to.z - p.z; else mx = Math.sin(b.way), mz = Math.cos(b.way); let l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l
    if (o && m < 3.4*(b.s + o.s) && T > (b.clout || 0) && !b.stun && !b.wrap && b.armless < 2){ b.clout = T + 1.2; b.act = .4; if (b.swing <= 0 || !b.swing) b.swing = .01; let k = o.pos.clone().sub(p).setY(0).normalize(); o.push.addScaledVector(k, o.big ? 0 : 13); o.erode += o.big ? .02 : o.iced ? .03 : (b.headless ? .1 : .06)/o.s; o.iced && X.crack(o, 1.2); o.flinch = .6; o.dirty = true; o.src = b.src; o.lurk = false; X.snd.thud(o); X.snd.crunch(o); X.burst(o.pos.clone().setY(o.pos.y + 3*o.s), 14, 6) }
  } else if (b.eyes == 1 && D > 11 && go > 0){ let a = b.off*(.55 + .3*Math.sin(b.t*.7)), x = mx*Math.cos(a) + mz*Math.sin(a); mz = mz*Math.cos(a) - mx*Math.sin(a); mx = x }
  return [go*(b.limp ?? 1), mx, mz]
}
// a head knocked half away
export function half(b, share){ if (b.zones && !b.big && !b.own && !b.ball && !b.reeled && share < .62 && b.sorehead > 2){ b.reeled = true; wild(b, 3) } }
// nobody left who can't be got at: if nothing at all has happened for a long while, what is left melts away
export function stale(dt){
  let {S} = X, L = S.men.filter(X.alive); if (S.mode == 'play' && S.prep > 0 && !S.going){ if ((S.calmT = (S.calmT || 0) + dt) > 180) S.job = null, S.prep = .01 } else S.calmT = 0      // hanging lights can't hold a wave off for ever
  if (S.mode != 'play' || !L.length || S.prep > 0 || S.going){ S.idle = 0; return } let k = Math.round(L.reduce((a, b) => a + b.n + (b.armor < 1e8 ? b.armor*50 : 0), 0)/40) + '.' + L.length + '.' + X.struck(); if (k != S.idleK) S.idleK = k, S.idle = 0; else S.idle = (S.idle || 0) + dt
  if (S.idle > 70) for (let b of L) if (!b.big) X.kill(b)
}
export function draw(LB){ for (let b of X.S.men) if (b.patch && b.iced && X.alive(b)) for (let i = 0; i < 7; i++){ let a = i*.9, p = b.patch, r = Math.hypot(p.x, p.z) || 1, w = world(b, [p.x*1.05 + Math.cos(a)*.5*p.z/r, p.y + Math.sin(a)*.5, p.z*1.05 - Math.cos(a)*.5*p.x/r]); LB.push([w.x, w.y, w.z, [.9, .3, .08], .045]) } }
export const api = {zones, wound, dropArm, limp, root, eyeOut, blind, wild, halve, hush, shrink, over, arms, land}
