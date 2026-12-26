// Hanging lights by throwing. Hold to pull back, let go to throw that hard: the arc is drawn as it grows, and the hooks it would come down over light up.
// Too soft falls short, too high goes over the roof, too far along runs out of string and yanks a hook or two loose. With nothing held, looking about swings the loose end.
// Past the last hook the same hold pulls it all tight: let go while it glows.
import * as THREE from './three.module.min.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a)*t
const N = 15, REACH = 14.5, GAP = 4.2, LOFT = .22, G = 32

// hooks along an edge: p, the way it runs (t) and which side the string has to come over (n)
export function hooksOf(E){
  let {P, A, len} = E, m = Math.max(2, Math.round(len/GAP)), at = s => { let i = 1; while (i < A.length - 1 && A[i] < s) i++; return P[i - 1].clone().lerp(P[i], clamp((s - A[i - 1])/(A[i] - A[i - 1] || 1), 0, 1)) }
  let L = Array.from({length: m + 1}, (_, i) => { let s = i/m*len, a = at(Math.max(0, s - .8)), b = at(Math.min(len, s + .8)), l = Math.hypot(b.x - a.x, b.y - a.y) || 1, t = [(b.x - a.x)/l, (b.y - a.y)/l], n = [-t[1], t[0]]; if (n[1] < -.01) n = [-n[0], -n[1]]; if (Math.abs(t[0]) < .2) n = [t[1] < 0 ? 1 : -1, 0]; return {p: at(s), t, n, s} }), c = E.post
  if (c){ let e = L[c.out > 0 ? m : 0], q = Math.SQRT1_2; e.t = [q, -q*c.out]; e.n = [q*c.out, q]; e.corner = 1; let W = Array.from({length: 4}, (_, k) => { let u = k % 2 ? -c.out : c.out; return {p: V(c.x + u*c.r, c.y - k*c.gap, c.z), t: [0, c.out > 0 ? -1 : 1], n: [u, 0], s: k, r: c.r} }); L = c.out > 0 ? L.concat(W) : W.reverse().concat(L) } return L
}
export function throwing({me, eye, dir, look2, muzzle, snd, touch, S, edgeNow, begin, finish, live}){
  let was = false, tmp = V(0, 0, 0)
  const slackOf = s => Math.max(0, s.len - s.c), sag = s => Math.min(3, Math.sqrt(.375*s.c*slackOf(s)))
  const spanOf = (J, a, b, len) => { let c = J.H[a].p.distanceTo(J.H[b].p); return {a, b, c, len: Math.max(len, c*1.002), w: 1} }
  const tip = J => J.H[J.got.at(-1)], ahead = (J, k = 1) => { let i = J.got.at(-1) + J.d*k; return i >= 0 && i < J.H.length ? i : -1 }, atEnd = J => ahead(J) < 0
  function point(J){      // where you look, on the front of the house
    look2(); let z = (J.got.length ? tip(J) : J.H[J.first]).p.z + .35, k = dir.z < -.12 || dir.z > .12 ? (z - eye.z)/dir.z : 40; if (k < 0 || k > 90) k = 40; return V(eye.x + dir.x*k, eye.y + dir.y*k, z)
  }
  function neat(J){
    let bad = 0, n = 0; for (let s of J.spans){ let k = Math.abs(s.a - s.b); bad += clamp((sag(s) - .28)/1.5, 0, 1)*k + (k - 1)*.8; n += k } return clamp(1 - bad/Math.max(3, n), 0, 1)
  }
  const lay = (J, a, b) => { J.R = Array.from({length: N}, (_, i) => { let p = a.clone().lerp(b, i/(N - 1)); p.y -= 4*i/(N - 1)*(1 - i/(N - 1))*.3; return p }); J.O = J.R.map(p => p.clone()); J.u = {} }
  // how hard, for so long held: full in .8 s, then the arm wavers
  const power = t => t < .8 ? t/.8 : .9 + .1*Math.cos((t - .8)*5)
  const at = (f, t) => V(f.m.x + f.v.x*t, f.m.y + f.v.y*t - G/2*t*t, f.m.z + f.v.z*t)
  // where a throw this hard comes down, and what it does there
  function flight(J, pw){
    let m = muzzle().clone(), c = point(J).sub(m), h = Math.hypot(c.x, c.z) || 1, el = Math.min(1.4, Math.atan2(c.y, h) + LOFT), need = h/Math.cos(el)/Math.sqrt(2/G*Math.max(.3, h*Math.tan(el) - c.y)), V0 = 16 + (Math.max(60, need*1.25) - 16)*pw, f = {m, pw, v: V(c.x/h*Math.cos(el)*V0, Math.sin(el)*V0, c.z/h*Math.cos(el)*V0), list: [], kind: 'short'}
    let z = (J.got.length ? tip(J) : J.H[J.first]).p.z + .3, T = (z - m.z)/f.v.z, y = m.y - me.y - .2, Tg = (f.v.y + Math.sqrt(Math.max(0, f.v.y*f.v.y + 2*G*y)))/G; if (!(T > 0) || Tg < T){ f.T = Math.max(.05, Tg); f.q = at(f, f.T); return f }
    f.T = T; let q = f.q = at(f, T); if (!J.got.length){ let e = J.H[J.first], d = Math.hypot(q.x - e.p.x, q.y - e.p.y); if (d < (touch ? 2.7 : 2)) f.list.push(J.first), f.kind = 'on', f.out = d; else f.kind = q.y > e.p.y ? 'over' : 'wall'; return f }
    let a = tip(J), wide = touch ? .6 : .3, k0 = 1, nx = J.H[ahead(J)]; f.out = 0
    if (nx.r){      // a post: come down against it past the next hook and the weight whips round, two hooks at a throw
      let c = J.E.post, x = Math.abs(q.x - c.x), y = (q.y - nx.p.y)*nx.t[1]*J.d; f.kind = x > (touch ? 3 : 2.5) ? 'wide' : y < -.6 ? 'near' : y > 5.5 ? nx.t[1]*J.d > 0 ? 'over' : 'wall' : 'on'
      if (f.kind == 'on') for (let k = 1; k <= 2; k++){ let i = ahead(J, k); if (i >= 0 && J.H[i].r) f.list.push(i) } f.out = Math.max(.8, x + .3); while (f.kind != 'on' && ahead(J, k0) >= 0 && J.H[ahead(J, k0)].r) k0++; if (f.kind == 'on' || ahead(J, k0) < 0) return f; if ((q.x - J.H[ahead(J, k0)].p.x)*J.H[ahead(J, k0)].t[0]*J.d + (q.y - J.H[ahead(J, k0)].p.y)*J.H[ahead(J, k0)].t[1]*J.d < -.15) return f      // past the post altogether: on to what comes after it, at a price
    }
    for (let k = k0; k < k0 + 3; k++){      // over the next hook, and the next, as far as it goes past them on the outside
      let i = ahead(J, k); if (i < 0) break; let e = J.H[i], tt = p => ((p.x - e.p.x)*e.t[0] + (p.y - e.p.y)*e.t[1])*J.d, uu = p => (p.x - e.p.x)*e.n[0] + (p.y - e.p.y)*e.n[1], tq = tt(q), u = e.corner ? Math.max(uu(q), q.y - e.p.y, Math.abs(q.x - J.E.post.x) < 2.5 && tt(q) > 0 ? .3 : -9) : uu(q), tp = tt(a.p), W = 4.4
      if (tq < -.15){ if (k == k0) f.kind = u > W ? 'over' : u < -.5 ? 'wall' : 'near'; break } let x = !e.corner && tp < 0 ? mix(uu(a.p), u, tp/(tp - tq)) : u; if (u > W || x < -wide){ if (k == k0) f.kind = u > W ? 'over' : 'wall'; break } if (e.r) break
      f.list.push(i); f.out = Math.max(f.out, u); f.kind = 'on'; a = e
    }
    if (q.distanceTo(tip(J).p) > REACH && f.kind != 'wall') f.kind = 'yank', f.list = []; return f
  }
  const SAY = {short: 'Too soft. It fell short', wall: 'Off the wall. Harder, or look higher', near: 'Not far enough along', over: 'Over the roof! Haul it back', wide: 'Wide of the post', yank: 'Too far! It yanked loose'}
  function loose(J, k){ J.v.set(J.fly.v.x*.25*k, 3*k, -J.fly.v.z*.22); J.fly = null; J.u = {}; if (J.got.length) lay(J, tip(J).p, J.D) }
  function land(J){
    let f = J.fly, n = f.list.length; J.D.copy(f.q); J.throws++; (J.log ||= []).push(f.kind + (n || '')); if (f.kind != 'on') J.why = SAY[f.kind], J.whyT = 1.5
    if (f.kind == 'on'){ for (let i of f.list) J.pk[i] = Math.max(0, f.out - 1.5)*.45 + .08*(n - 1); if (J.got.length) J.L = J.D.distanceTo(tip(J).p) + .4, lay(J, tip(J).p, J.D); J.drop = f.list.slice(); J.dropT = 0; J.fly = null; J.v.set(0, -2, 0); return }
    if (f.kind == 'over' || f.kind == 'wide'){ f.past = 1; return } if (f.kind == 'yank'){ let k = Math.min(J.got.length - 1, f.pw > .85 ? 2 : 1); while (k-- > 0) J.got.pop(), J.spans.pop(); for (let s of J.spans) s.len += .1, s.w = 1; snd.twang(J.D); J.L = 8 } else if (f.kind != 'near') snd.snap(J.D); loose(J, 1)
  }
  function grab(J, i, f){      // hook i takes the string, f of the way along the loose part
    let a = J.got.at(-1); if (a == null){ J.got.push(i); J.L = 3; lay(J, J.H[i].p, J.D) } else {
      let c = J.H[a].p.distanceTo(J.H[i].p), s = spanOf(J, a, i, c + clamp(.6 + .8*(J.pk[i] ?? .3), 0, 2)); J.got.push(i); J.spans.push(s); J.L = Math.max(1, J.L*(1 - f)); let p = J.H[i].p, k = f*(N - 1), R = J.R; J.R = Array.from({length: N}, (_, j) => { let x = k + j/(N - 1)*(N - 1 - k), q = Math.min(N - 2, Math.floor(x)); return R[q].clone().lerp(R[q + 1], x - q) }); J.R[0].copy(p); J.O = J.R.map(p => p.clone()); J.u = {} }
    J.caught = J.t; J.n = J.got.length; snd.clip(J.got.length*6); snd.hook()
  }
  function over(J, i){      // how far outside hook i the loose string passes, and where along it; null when it doesn't get that far
    let h = J.H[i], best = null, pt = 0, pu = 0; for (let j = 0; j < N; j++){ let x = J.R[j].x - h.p.x, y = J.R[j].y - h.p.y, t = (x*h.t[0] + y*h.t[1])*J.d, u = x*h.n[0] + y*h.n[1]; if (j && pt < 0 && t >= 0){ let k = pt/(pt - t), v = mix(pu, u, k); if (!best || Math.abs(v) < Math.abs(best[0])) best = [v, (j - 1 + k)/(N - 1)] } pt = t; pu = u } return best
  }
  // the pull at the end: it draws in up to a foot a stretch. Let go while it glows; hold on longer and it springs loose
  const GLOW = touch ? .74 : .8, HOLD = 1.5
  function slacken(J){ for (let s of J.spans) if (s.l0) s.len = s.l0, s.l0 = 0; J.ten = 0 }
  function strain(J, dt){
    let was = J.ten; J.ten += dt/HOLD; if (J.ten <= 0) return; let f = clamp(J.ten/.9, 0, 1); f *= f*f; for (let s of J.spans){ s.l0 ||= s.len; s.len = s.c + Math.max(.004*s.c, s.l0 - s.c - f*.72) } if (Math.floor(was*6) != Math.floor(J.ten*6)) snd.creak(tip(J).p); if (was < GLOW && J.ten >= GLOW) snd.clip(14)
    if (J.ten < 1) return; if (J.pops++){ for (let s of J.spans) s.len += .22; J.over = 1; return }
    slacken(J); for (let s of J.spans) s.len += .22, s.w = 1; J.ten = -.35; snd.twang(J.D); J.why = 'Held too long. It sprang loose, pull again'; J.whyT = 1.4
  }
  function sim(J, dt, held){
    let R = J.R, O = J.O, h = tip(J).p, D = J.D, free = 0
    if (J.fly) J.L = Math.max(J.L, D.distanceTo(h)*1.03 + .3)
    else if (held){ D.lerp(muzzle(), 1 - Math.exp(-13*dt)); J.L = D.distanceTo(h) + .15; J.v.set(0, 0, 0); if (atEnd(J)){ strain(J, dt); if (J.over) return } }
    else {      // nothing held: it hangs, and goes to the side you look to
      free = !J.drop?.length; let c = point(J); J.v.x += clamp((c.x - D.x)*14, -42, 42)*dt; J.v.y -= G*dt; J.v.multiplyScalar(Math.exp(-1.6*dt)); D.addScaledVector(J.v, dt); if (D.y < me.y + .3) D.y = me.y + .3, J.v.multiplyScalar(.5); if (free && J.L > 3.6) J.L -= 9*dt
      let d = D.distanceTo(h); if (d > J.L){ tmp.subVectors(D, h).divideScalar(d); D.copy(h).addScaledVector(tmp, J.L); let o = J.v.dot(tmp); if (o > 0) J.v.addScaledVector(tmp, -o) } }
    if (J.R != R) R = J.R, O = J.O, h = tip(J).p; let l = J.L/(N - 1); for (let i = 1; i < N - 1; i++){ let p = R[i], o = O[i], x = p.x, y = p.y, z = p.z, k = .988; p.x += (x - o.x)*k; p.y += (y - o.y)*k - 32*dt*dt; p.z += (z - o.z)*k; o.set(x, y, z) }
    R[0].copy(h); R[N - 1].copy(D); for (let it = 0; it < 14; it++) for (let i = 0; i < N - 1; i++){ let a = R[i], b = R[i + 1]; tmp.subVectors(b, a); let d = tmp.length(); if (d <= l) continue; let wa = i ? 1 : 0, wb = i < N - 2 ? 1 : 0; if (!(wa + wb)) continue; tmp.multiplyScalar((d - l)/d/(wa + wb)); if (wa) a.add(tmp); if (wb) b.sub(tmp) }
    for (let i = 1; i < N - 1; i++) R[i].z = Math.max(R[i].z, h.z + .05*Math.min(1, i/3))
    if (!free || Math.abs(D.z - h.z) > 3) J.u = {}; else if (J.t - J.caught > .05) for (let k = 1; k <= 3; k++){      // what has come down over a hook
      let i = ahead(J, k); if (i < 0) break; let o = over(J, i), p = J.u[i]; J.u[i] = o ? o[0] : null; if (!(o && p > 0 && p < 5 && o[0] <= 0)) continue
      for (let m = 1, a0 = J.got.at(-1); m <= k; m++){ let j = a0 + m*J.d, q = over(J, j); if (m == k || q && q[0] > 0) grab(J, j, q ? q[1] : .7) } break
    }
  }
  function guide(J){      // where to look: a little over the next hook and past it
    if (!J.got.length) return J.H[J.first].p.clone(); let i = ahead(J); if (i < 0) return tip(J).p.clone(); let h = J.H[i], g = h.p.clone(), k = h.corner ? [.7, 1] : [1.3, 1]; if (h.r) return V(J.E.post.x, h.p.y + h.t[1]*J.d*1.5, h.p.z)
    g.x += h.t[0]*J.d*k[0] + h.n[0]*k[1]; g.y += h.t[1]*J.d*k[0] + h.n[1]*k[1]; return g
  }
  const ends = E => { let H = E.H ||= hooksOf(E); return [0, H.length - 1] }
  function near(E, deg){ look2(); let b = -1, m = Math.cos(deg*Math.PI/180); for (let i of ends(E)){ let c = tmp.subVectors(E.H[i].p, eye).normalize().dot(dir); if (c > m) m = c, b = i } return b }
  return {
    // every step: true while the trigger is the string's and not the gun's
    step(dt, firing){
      let J = S().job, E = edgeNow(), fresh = firing && !was; was = firing; if (!E && !J) return false
      if (!J){ if (!firing) return false; let i = near(E, touch ? 9 : 5); if (i < 0) return false; J = S().job = {E, H: E.H, k: E.h + '-' + E.i, first: i, d: i ? -1 : 1, got: [], spans: [], R: null, u: {}, pk: {}, ten: 0, pops: 0, D: muzzle().clone(), v: V(0, 0, 0), L: 3, pw: 0, throws: 0, t: 0, caught: 0, idle: 0, whyT: 0, q: 1, mine: true}; begin(J); fresh = false }
      if (fresh){ let a = 9; for (let h of J.H){ let c = tmp.subVectors(h.p, eye).normalize().dot(dir); a = Math.min(a, Math.acos(clamp(c, -1, 1))) } J.mine = !live() || a < .3 }
      let busy = J.fly || J.drop?.length, held = firing && J.mine && !busy; J.held = held; J.t += dt; J.idle = held || busy ? 0 : J.idle + dt; J.whyT -= dt; for (let s of J.spans) s.w = Math.max(0, s.w - dt*1.5)
      if (held && !(J.got.length && atEnd(J))) J.pw += dt; else if (J.pw && !busy){ if (!firing) J.fly = {...flight(J, power(J.pw)), t: 0}, J.v.copy(J.fly.v), snd.toss(); J.pw = 0 }      // let go
      if (!firing) J.mine = false
      if (J.fly){ let f = J.fly; f.t += dt; J.D.copy(at(f, f.t)); if (!f.past && f.t >= f.T) land(J); else if (f.past && f.t > f.T + .3){ snd.snap(J.D); J.L = 9; loose(J, 1); J.v.z = 14 } }
      if (J.drop?.length && (J.dropT -= dt) <= 0){ let i = J.drop.shift(), a = J.got.length && tip(J).p; J.dropT = .08; grab(J, i, a ? clamp(a.distanceTo(J.H[i].p)/Math.max(.1, J.L), 0, .95) : 0) }
      if (!J.got.length){ if (held) J.D.lerp(muzzle(), 1 - Math.exp(-13*dt)); else if (!J.fly){ J.v.y -= G*dt; J.D.addScaledVector(J.v, dt); if (J.D.y < me.y + .3) J.D.y = me.y + .3, J.v.multiplyScalar(.5) } } else { sim(J, dt/2, held); if (S().job == J) sim(J, dt/2, held) }
      J.q = neat(J); if (J.got.length && atEnd(J) && !busy && (J.over || !held && J.ten > .25 || J.idle > 2.5)) finish(J, 1); else if (J.idle > 9){ let k = Math.abs((J.got.at(-1) ?? J.first) - J.first)/(J.H.length - 1); k > .5 ? finish(J, k) : S().job = null }
      return firing && (J.mine || S().job != J)
    },
    see(){ let J = S().job; return J?.pw ? flight(J, power(J.pw)) : null },      // what letting go now would do
    want(){ let J = S().job; if (!J || !J.pw && !(J.got.length && atEnd(J))) return !(J?.fly || J?.drop?.length); if (J.got.length && atEnd(J)) return J.ten < .88; let f = this.see(), g = guide(J); return !(f.kind == 'on' && f.q.y > g.y - .5) && J.pw < 2.5 },      // for players who aren't there: hold or not, when aimed at aim()
    part: J => Math.abs((J.got.at(-1) ?? J.first) - J.first)/(J.H.length - 1),
    aim(){ let J = S().job; if (J) return guide(J); let E = edgeNow(); if (!E) return null; let [a, b] = ends(E); look2(); a = E.H[a].p; b = E.H[b].p; return tmp.subVectors(a, eye).normalize().dot(dir) > V(0, 0, 0).subVectors(b, eye).normalize().dot(dir) ? a : b },
    mark(){ let J = S().job; if (!J || !J.got.length) return this.aim(); return atEnd(J) ? guide(J) : J.H[ahead(J)].p },
    undo(){ let J = S().job; if (!J) return false; if (J.got.length < 2) S().job = null; else { if (J.fly || J.drop?.length) return true; J.got.pop(); J.L += J.spans.pop().len; lay(J, tip(J).p, J.D) } return true },
    words(){ let J = S().job; if (!J) return ''; if (J.whyT > 0) return J.why; if (!J.got.length) return 'Hold for harder, let go to throw'; if (atEnd(J)) return (J.ten >= GLOW ? 'Let go now' : 'Hold to pull it tight, let go when it glows') + `. ${Math.round(J.q*100)}% neat`; return J.got.length < 3 ? 'Now over the next hook, or the next two' : `${Math.round(J.q*100)}% neat` },
    // bulbs every .8 ft along what hangs, and the points of its wire
    points(J, gap = .8){ let out = []; J.spans.forEach((s, m) => { let a = J.H[s.a], b = J.H[s.b], n = Math.max(2, Math.round(s.c/gap)), g = sag(s), w = Math.sin(J.t*17 + m)*s.w*.12, tx = Math.abs(b.p.x - a.p.x)/s.c, o = a.n; for (let i = m ? 1 : 0; i <= n; i++){ let u = i/n, p = a.p.clone().lerp(b.p, u), k = 4*u*(1 - u); p.y -= k*(g + w)*Math.max(tx, .15); p.x += k*(g + w)*.5*(1 - tx)*Math.sign(o[0] || 1); if (a.r && b.r) p.z += (Math.min(a.s, b.s) % 2 ? -1 : 1)*Math.sin(Math.PI*u)*a.r*1.15; p.k = J.k; out.push(p) } }); return out },
    draw({wire, bulb, weight, dot, RGB, T}){
      let J = S().job, E = edgeNow(), glow = (p, c, r) => bulb(p, c, r)
      if (E && !J){ ends(E); for (let h of E.H) glow(h.p, [.55, .38, .1].map(v => v*(.7 + .3*Math.sin(T*6 - h.s))), .06) }
      if (!J) return; let got = new Set(J.got), nx = ahead(J); J.H.forEach((h, i) => { if (!got.has(i)) glow(h.p, i == nx ? [1, .75, .2].map(v => v*(.75 + .25*Math.sin(T*9))) : [.4, .27, .07], i == nx ? .13 : .06) })
      let P = this.points(J), o = null; P.forEach((p, i) => { if (o) wire(o, p, 1.2); o = p; glow(p, RGB[i % 5], .085) })
      if (J.R && J.got.length){ for (let i = 1; i < N; i++) wire(J.R[i - 1], J.R[i], 1.2); for (let i = 1; i < N; i += 1 + (J.L < 6)) if (J.R[i].distanceTo(eye) > 5) glow(J.R[i], J.ten >= GLOW ? [1.5, 1.4, 1.1] : RGB[(P.length + i) % 5], J.ten >= GLOW ? .16 : .075) }
      if (J.D.distanceTo(muzzle()) > 2) weight(J.D); let a = muzzle().clone(), l = a.distanceTo(J.D), q = a; for (let i = 1; i <= 12; i++){ let u = i/12, p = a.clone().lerp(J.D, u); p.y -= 4*u*(1 - u)*(J.held ? .35 : 1.5)*Math.min(1, l/12); wire(q, p, .45); q = p }
      if (J.pw){ let f = flight(J, power(J.pw)), c = f.kind == 'on' ? 1 : f.kind == 'short' ? 0 : 2, big = p => p.distanceTo(eye)*.0052; for (let i = 3; i <= 24; i++){ let p = at(f, f.T*i/24); dot(c, p, big(p)) } dot(c, f.q, big(f.q)*2.6); for (let i of f.list) dot(1, J.H[i].p, big(J.H[i].p)*2.4) }      // where it would go if you let go now
    }
  }
}
