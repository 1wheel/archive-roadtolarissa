// Some of them leave you alone and go for the houses you have lit. A house goes dark bulb by bulb; when the last one is out,
// the gun it powers drops to its plain version and stays empty until lights go back up. init(ctx) once, then the calls below.
let G, D = {}, paid = 1, told = 0, el, ring; const LINE = 1500, WAVE = 400, SAVE = 50, LOST = 1000
const h01 = i => { let s = Math.sin(i*78.233 + 3)*43758.5453; return s - Math.floor(s) }
export function init(ctx){
  G = ctx; let c = document.createElement('style'); c.textContent = '#raid,#raidring{position:absolute;pointer-events:none;opacity:0;will-change:transform}#raid{left:50%;top:50%;width:0;height:0}#raid i{position:absolute;left:-15px;top:-138px;border:15px solid transparent;border-top:0;border-bottom:22px solid #ff3b20}#raidring{left:0;top:0;width:74px;height:74px;margin:-37px 0 0 -37px;border:4px solid #ff3b20}'
  addEventListener('hung', e => hung(e.detail.h)); document.head.append(c); el = document.createElement('div'); el.id = 'raid'; el.innerHTML = '<i></i>'; ring = document.createElement('div'); ring.id = 'raidring'; document.querySelector('#near').before(el, ring)
}
export function fresh(){ D = {}; paid = 1; told = 0; if (el) el.style.opacity = ring.style.opacity = 0; if (G) for (let h of G.YARDS) D[h] = {n: 0, out: 0, lost: false, hit: -99, call: -99, kept: {}, spots: null} }
const st = h => G.STR[h], front = h => ({x: G.yardX(h), z: G.houses[h].f})
export const lost = h => !!D[h]?.lost, lit = h => st(h).L.length > 0 && !lost(h), out = (h, i) => D[h] && (D[h].lost || h01(i + h*31)*st(h).L.length < D[h].out)
export const beset = h => D[h] && !D[h].lost && G.T() - D[h].hit < 3.2, flicker = h => beset(h) ? .35 + .65*Math.abs(Math.sin(G.T()*31 + h)*Math.sin(G.T()*13.7)) : 1
const raiders = h => G.S().men.filter(b => b.prey == h && G.alive(b)).length
export function recruit(b, n){      // called for each one that arrives; who goes for a house depends only on the seed
  let S = G.S(), L = G.YARDS.filter(h => lit(h) && Math.abs(G.yardX(h) - G.me.x) < 150); if (!L.length || S.w < 1 || !['walk', 'iced'].includes(b.kind) && !b.wrecker) return
  let first = !told && n >= 4; if (!first && !b.wrecker && G.luck(S.seed, S.w, 400 + n) > (S.w < 2 ? .16 : .3)) return
  let on = L.filter(raiders), pick = on.length > 1 ? on : L; pick = pick.filter(h => raiders(h) < (L.length < 2 ? 1 : S.w > 4 ? 3 : 2)); if (!pick.length) return
  b.prey = pick[Math.floor(G.luck(S.seed, S.w, 440 + n)*pick.length)]; b.side = (n % 3 - 1)*6
}
// what this one walks at and swings for: you, or the front of a house
export function target(b){
  if (b.prey == null || !G.powered() || lost(b.prey) || !lit(b.prey)){ if (b.prey != null && G.powered()) b.prey = null; b.atHouse = false; return G.me }
  if (Math.hypot(b.pos.x - G.me.x, b.pos.z - G.me.z) < 10){ b.atHouse = false; return G.me }
  let f = front(b.prey), t = b.aimAt ||= {vx: 0, vz: 0}; t.x = f.x + b.side; t.z = f.z - 2; t.y = G.ground(t.x, t.z); b.atHouse = true; return t
}
export function smash(b){      // his swing landed on the house
  let h = b.prey, d = D[h]; if (!d || d.lost){ b.atHouse = false; return } let s = st(h), at = s.mid; d.out += Math.max(2, s.L.length*(b.big ? .3 : .14)); d.hit = G.T(); G.snd.snap(at); G.snd.tink(at); G.grit(at, 2400, .16, 2.4, .05, 1, 1100); G.burst(b.pos.clone().setY(b.pos.y + 6), 8, 5)
  if (!told){ told = 1; G.say('That one wants the house, not you.\nStop him before its lights are out', 5) } else if (G.T() - d.call > 9) d.call = G.T(), G.tone(at, 520, 300, .22, 2.2, 'square'), G.tone(at, 520, 300, .22, 2.2, 'square', .28)
  if (d.out >= s.L.length) lose(h)
}
function lose(h){
  let d = D[h], S = G.S(); d.lost = true; d.kept = {}; S.score -= LOST; S.kept = (S.kept || 0) - LOST; G.look.house(h, {lights: false, windows: false}); heat(h, -1); G.snd.outage(); G.shake(.5)
  for (let k in S.done) if (k.split('-')[0] == h){ let g = S.done[k].g; if (g && S.lvl[g]) d.kept[g] = S.lvl[g], S.lvl[g] = 1, S.ammo[g] = 0 }
  G.say(`House dark, -${LOST}${Object.keys(d.kept).length ? '. Its gun is weak now' : ''}.\nHang lights on it again to get it back`, 5)
}
export function saved(b){ if (b.prey == null || lost(b.prey)) return; let S = G.S(); S.score += SAVE; S.kept = (S.kept || 0) + SAVE }      // stopped before its house went dark
function relight(h){ let d = D[h], S = G.S(); for (let g in d.kept) S.lvl[g] = Math.max(d.kept[g], S.lvl[g]), S.ammo[g] = G.full(+g); let was = d.lost; Object.assign(d, {out: 0, lost: false, kept: {}, hit: -99}); G.houseOn(h); heat(h, 1); if (was) G.say('House back on. Gun back to full', 3) }
function heat(h, k){ let d = D[h], f = front(h); if (k > 0 == !!d.spots) return; if (k > 0) d.spots = [-9, 0, 9].map(x => ({x: f.x + x, y: 0, z: f.z + 5})); for (let p of d.spots) G.warm(p, .3*k); if (k < 0) d.spots = null }
export function hung(h){ if (D[h]) relight(h) }      // lights just went up on it
export function step(){
  let S = G.S(); for (let h of G.YARDS){ let n = st(h).L.length; if (n && !D[h].n) relight(h); D[h].n = n }
  if (!S.job){ let h = near(); if (h != null){ if (S.ask?.h != h) G.startHang(h) } else if (S.ask) G.stopHang() } else if (S.ask && lost(S.ask.h) && pressed(13, 0)) G.stopHang(), G.say('Too close. You let go of the string', 2)      // look at a dark house and its hooks light up
  if (S.w > paid && S.mode == 'play'){ let k = S.w > 2 ? G.YARDS.filter(lit).length : 0; paid = S.w; if (k) S.score += WAVE*k, S.kept = (S.kept || 0) + WAVE*k }
}
// someone is close, or is what you are aiming at: the trigger has to be the gun's
const pressed = (r, a) => { let m = G.me; return G.S().men.some(b => { if (!G.alive(b) || b.wake > 0) return false; let x = b.pos.x - m.x, z = m.z - b.pos.z, d = Math.hypot(x, z), w = Math.atan2(x, z) - m.yaw; return d < r || d < 90 && Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) < a }) }
export function near(){      // a dark house close by that you are facing: it can be strung up again, even in a fight
  let S = G.S(), m = G.me; if (S.mode != 'play' || S.finale || S.end || S.going || !G.powered()) return null; if (pressed(24, .16)) return null; let best = null, r = 62
  for (let h of G.YARDS) if (lost(h)){ let f = front(h), d = Math.hypot(f.x - m.x, f.z - m.z), a = Math.atan2(f.x - m.x, m.z - f.z) - m.yaw; if (d < r && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < .6) r = d, best = h } return best
}
export function end(){ let S = G.S(), k = G.YARDS.filter(lit).length; for (let h of G.YARDS) if (lost(h)) G.look.house(h, {lights: false, windows: false}); if (!S.ended) S.ended = true, S.homes = k, S.score += k*LINE, S.kept = (S.kept || 0) + k*LINE }
export const line = () => `${G.S().homes || 0} of ${G.YARDS.length} houses lit ${G.S().kept < 0 ? '-' : '+'}${Math.abs(G.S().kept || 0).toLocaleString()}`
export function hud(){
  let S = G.S(), h = S.mode == 'play' && G.powered() && !pressed(12, 0) ? G.YARDS.filter(beset).sort((a, b) => D[b].out/st(b).L.length - D[a].out/st(a).L.length)[0] : null, p = h != null && st(h).mid, q = p && G.scr(p), see = q && q[2], on = Math.sin(G.T()*9) > -.3 ? 1 : .35
  el.style.opacity = p && !see ? on : 0; ring.style.opacity = see ? on : 0; if (see) ring.style.transform = `translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px)`; else if (p) el.style.transform = `rotate(${Math.atan2(p.x - G.me.x, G.me.z - p.z) - G.me.yaw}rad)`
}
export const debug = () => D
