// Hanging lights by throwing. The loose end flies to where you look; hold and you drag it about. Whatever comes down over a hook is caught by it.
// Pulling on past a hook draws the slack out of what already hangs, most from the last stretch, less from each one before it.
import * as THREE from './three.module.min.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a)*t
const N = 15, FAR = 11, REACH = 11.5, GAP = 4.2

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
  const leash = (J, p, r = REACH) => { let h = tip(J).p, l = p.distanceTo(h); return l > r ? p.sub(h).multiplyScalar(r/l).add(h) : p }
  function neat(J){
    let bad = 0, n = 0; for (let s of J.spans){ let k = Math.abs(s.a - s.b); bad += clamp((sag(s) - .28)/1.5, 0, 1)*k + (k - 1)*.8; n += k } return clamp(1 - bad/Math.max(3, n), 0, 1)
  }
  const lay = (J, a, b) => { J.R = Array.from({length: N}, (_, i) => { let p = a.clone().lerp(b, i/(N - 1)); p.y -= 4*i/(N - 1)*(1 - i/(N - 1))*.3; return p }); J.O = J.R.map(p => p.clone()); J.u = {} }
  function fling(J, to, snap){ let from = J.got.length ? J.D.clone() : muzzle().clone(), l = from.distanceTo(to); J.fly = {from, to, t: 0, T: J.got.length ? clamp(.2 + l/45, .24, .5) : clamp(.25 + l/75, .35, .8), up: J.got.length ? 1.6 + l*.16 : 2 + l*.1, snap}; J.v.set(0, 0, 0); snd.toss() }
  function press(J){
    let c = point(J), r = touch ? 3.2 : 2.4, snap = -1, m = r; if (!J.got.length) return fling(J, J.H[J.first].p.clone(), J.first); J.miss = 0
    for (let k = 1; k <= 2; k++){ let i = ahead(J, k); if (i < 0) break; let q = J.H[i].p, d = Math.hypot(q.x - c.x, q.y - c.y); if (d < m) m = d, snap = i }
    if (snap >= 0){ J.miss = 1.5 + m*.6; let h = J.H[snap]; c = h.p.clone(); c.x += h.n[0]*.4 + h.t[0]*J.d*1.1; c.y += h.n[1]*.4 + h.t[1]*J.d*1.1 } fling(J, leash(J, c), snap)
  }
  function grab(J, i, f){      // hook i takes the string, f of the way along the loose part
    let a = J.got.at(-1); if (a == null){ J.got.push(i); J.L = 3; lay(J, J.H[i].p, J.D) } else {
      let c = J.H[a].p.distanceTo(J.H[i].p), s = spanOf(J, a, i, c + clamp(.6 + .8*Math.max(0, (J.pk[i] || 1.4) - (J.H[i].r ? 1.5 : 1.3)), 0, 2)); J.got.push(i); J.spans.push(s); J.L = Math.max(1, J.L*(1 - f)); let p = J.H[i].p, k = f*(N - 1), R = J.R; J.R = Array.from({length: N}, (_, j) => { let x = k + j/(N - 1)*(N - 1 - k), q = Math.min(N - 2, Math.floor(x)); return R[q].clone().lerp(R[q + 1], x - q) }); J.R[0].copy(p); J.O = J.R.map(p => p.clone()); J.u = {} }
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
    let R = J.R, O = J.O, h = tip(J).p, D = J.D
    if (J.fly){
      let f = J.fly; f.t += dt; let u = Math.min(1, f.t/f.T); if (held && u < .6 && f.snap < 0) f.to.lerp(leash(J, point(J)), .2); let x = f.from.clone().lerp(f.to, u); x.y += 4*u*(1 - u)*f.up; J.v.subVectors(x, D).divideScalar(dt); D.copy(x); J.L = Math.max(J.L, D.distanceTo(h) + .25 + f.up*.12)
      if (u >= 1){ J.fly = null; J.v.multiplyScalar(.15); if (f.snap >= 0 && (f.snap - J.got.at(-1))*J.d > 0){ let L = []; for (let i = J.got.at(-1) + J.d; ; i += J.d){ L.push(i); if (i == f.snap) break } for (let i of L){ let o = over(J, i); if (i == f.snap) J.pk[i] = Math.max(J.pk[i] || 0, J.miss); if (i == f.snap || o && o[0] > -.3) grab(J, i, o ? o[1] : .8) } } }
    } else if (held){
      let c = leash(J, point(J), FAR), a = V(0, 0, 0).subVectors(c, D).multiplyScalar(110).addScaledVector(J.v, -13); J.v.addScaledVector(a, dt); let s = J.v.length(); if (s > 22) J.v.multiplyScalar(22/s); D.addScaledVector(J.v, dt); let d = D.distanceTo(h), e = d - J.L
      if (atEnd(J) && d > 4){ strain(J, dt); if (J.over) return } else if (J.ten > 0) slacken(J)
      if (e > 0){ J.L = Math.max(J.L, Math.min(d, REACH + 1)) } else if (J.L > d*1.03 + .3) J.L = Math.max(d*1.03 + .3, J.L - 5*dt)
      let c0 = point(J).distanceTo(h) - FAR; J.hard = c0 > 8 ? (J.hard || 0) + dt : 0; if (J.hard > .5 && J.got.length > 1){ J.hard = -1.2; let s = J.spans.pop(); J.got.pop(); J.L += s.len; lay(J, tip(J).p, D); snd.twang(D); J.why = 'Too hard. It came off'; J.whyT = 1.4; h = tip(J).p; R = J.R; O = J.O }
    } else { J.v.y -= 32*dt; J.v.multiplyScalar(Math.exp(-1.6*dt)); D.addScaledVector(J.v, dt); if (D.y < me.y + .3) D.y = me.y + .3, J.v.multiplyScalar(.5); if (J.L > 3.6) J.L -= 6*dt; let d = D.distanceTo(h); if (d > J.L){ tmp.subVectors(D, h).divideScalar(d); D.copy(h).addScaledVector(tmp, J.L); let o = J.v.dot(tmp); if (o > 0) J.v.addScaledVector(tmp, -o) } }
    if (J.R != R) R = J.R, O = J.O, h = tip(J).p; let l = J.L/(N - 1); for (let i = 1; i < N - 1; i++){ let p = R[i], o = O[i], x = p.x, y = p.y, z = p.z, k = .988; p.x += (x - o.x)*k; p.y += (y - o.y)*k - 32*dt*dt; p.z += (z - o.z)*k; o.set(x, y, z) }
    R[0].copy(h); R[N - 1].copy(D); for (let it = 0; it < 14; it++) for (let i = 0; i < N - 1; i++){ let a = R[i], b = R[i + 1]; tmp.subVectors(b, a); let d = tmp.length(); if (d <= l) continue; let wa = i ? 1 : 0, wb = i < N - 2 ? 1 : 0; if (!(wa + wb)) continue; tmp.multiplyScalar((d - l)/d/(wa + wb)); if (wa) a.add(tmp); if (wb) b.sub(tmp) }
    for (let i = 1; i < N - 1; i++) R[i].z = Math.max(R[i].z, h.z + .05*Math.min(1, i/3))
    { let i = ahead(J), h = J.H[i]; J.on = held && !J.fly && i >= 0 && Math.hypot(D.x - h.p.x, D.y - h.p.y) < (touch ? 1.1 : .8) ? (J.on || 0) + dt : 0; if (J.on > .3){ J.on = 0; J.pk[i] = 2; grab(J, i, .92) } }
    if (J.t - J.caught > .05) for (let k = 1; k <= 3; k++){      // what has come down over a hook
      let i = ahead(J, k); if (i < 0) break; let o = over(J, i), p = J.u[i]; J.u[i] = o ? o[0] : null; if (o && o[0] > 0) J.pk[i] = Math.max(J.pk[i] || 0, o[0]); if (!(o && p > 0 && p < 5 && o[0] <= 0)) continue
      for (let m = 1, a0 = J.got.at(-1); m <= k; m++){ let j = a0 + m*J.d, q = over(J, j); if (m == k || q && q[0] > 0) grab(J, j, q ? q[1] : .7) } break
    }
  }
  function guide(J){      // where to point next: over the hook and past it, then down; at the end, on past it
    if (!J.got.length) return J.H[J.first].p.clone(); let i = ahead(J), h = J.H[i < 0 ? J.got.at(-1) : i], g = h.p.clone(), k = i < 0 ? [6, 0] : h.r ? J.u[i] > .25 ? [1.2, -1.5] : [.9, 1.3] : h.corner && !(J.u[i] > .3) ? [.6, 2.3] : J.u[i] > .3 ? [3, -.9] : [2, 1.9]
    g.x += h.t[0]*J.d*k[0] + h.n[0]*k[1]; g.y += h.t[1]*J.d*k[0] + h.n[1]*k[1]; return g
  }
  const ends = E => { let H = E.H ||= hooksOf(E); return [0, H.length - 1] }
  function near(E, deg){ look2(); let b = -1, m = Math.cos(deg*Math.PI/180); for (let i of ends(E)){ let c = tmp.subVectors(E.H[i].p, eye).normalize().dot(dir); if (c > m) m = c, b = i } return b }
  return {
    // every step: true while the trigger is the string's and not the gun's
    step(dt, firing){
      let J = S().job, E = edgeNow(), fresh = firing && !was; was = firing; if (!E && !J) return false
      if (!J){ if (!firing) return false; let i = near(E, touch ? 9 : 5); if (i < 0) return false; J = S().job = {E, H: E.H, k: E.h + '-' + E.i, first: i, d: i ? -1 : 1, got: [], spans: [], R: null, u: {}, pk: {}, ten: 0, pops: 0, D: muzzle().clone(), v: V(0, 0, 0), L: 3, t: 0, caught: 0, idle: 0, whyT: 0, q: 1, mine: true}; begin(J); press(J); fresh = false }
      if (fresh){ let a = 9; for (let h of J.H){ let c = tmp.subVectors(h.p, eye).normalize().dot(dir); a = Math.min(a, Math.acos(clamp(c, -1, 1))) } J.mine = !live() || a < .3; if (J.mine && !J.fly) press(J) } if (!firing) J.mine = false
      let held = firing && J.mine; J.held = held; J.t += dt; J.idle = held || J.fly ? 0 : J.idle + dt; J.whyT -= dt; for (let s of J.spans) s.w = Math.max(0, s.w - dt*1.5)
      if (!J.got.length){ let f = J.fly; f.t += dt; let u = Math.min(1, f.t/f.T); J.D.lerpVectors(f.from, f.to, u); J.D.y += 4*u*(1 - u)*f.up; if (u >= 1) J.fly = null, grab(J, J.first, 0) } else { sim(J, dt/2, held); if (S().job == J) sim(J, dt/2, held) }
      J.q = neat(J); if (atEnd(J) && !J.fly && (J.over || !held && J.ten > .25 || J.idle > 2.5)) finish(J, 1); else if (J.idle > 9){ let k = Math.abs(J.got.at(-1) - J.first)/(J.H.length - 1); k > .5 ? finish(J, k) : S().job = null }
      return firing && (J.mine || S().job != J)
    },
    part: J => Math.abs((J.got.at(-1) ?? J.first) - J.first)/(J.H.length - 1),
    aim(){ let J = S().job; if (J) return guide(J); let E = edgeNow(); if (!E) return null; let [a, b] = ends(E); look2(); a = E.H[a].p; b = E.H[b].p; return tmp.subVectors(a, eye).normalize().dot(dir) > V(0, 0, 0).subVectors(b, eye).normalize().dot(dir) ? a : b },
    mark(){ let J = S().job; if (!J || !J.got.length) return this.aim(); return atEnd(J) ? guide(J) : J.H[ahead(J)].p },
    undo(){ let J = S().job; if (!J) return false; if (J.got.length < 2) S().job = null; else { J.got.pop(); J.L += J.spans.pop().len; lay(J, tip(J).p, J.D) } return true },
    words(){ let J = S().job; if (!J) return ''; if (J.whyT > 0) return J.why; if (!J.got.length) return ' '; if (atEnd(J)) return (J.ten >= GLOW ? 'Let go now' : 'Pull past the end, let go when it glows') + `. ${Math.round(J.q*100)}% neat`; return J.got.length < 3 ? (touch ? 'Hold, swing it up over the next hook' : 'Hold, swing it up and over the next hook') : `${Math.round(J.q*100)}% neat` },
    // bulbs every .8 ft along what hangs, and the points of its wire
    points(J, gap = .8){ let out = []; J.spans.forEach((s, m) => { let a = J.H[s.a], b = J.H[s.b], n = Math.max(2, Math.round(s.c/gap)), g = sag(s), w = Math.sin(J.t*17 + m)*s.w*.12, tx = Math.abs(b.p.x - a.p.x)/s.c, o = a.n; for (let i = m ? 1 : 0; i <= n; i++){ let u = i/n, p = a.p.clone().lerp(b.p, u), k = 4*u*(1 - u); p.y -= k*(g + w)*Math.max(tx, .15); p.x += k*(g + w)*.5*(1 - tx)*Math.sign(o[0] || 1); if (a.r && b.r) p.z += (Math.min(a.s, b.s) % 2 ? -1 : 1)*Math.sin(Math.PI*u)*a.r*1.15; p.k = J.k; out.push(p) } }); return out },
    draw({wire, bulb, weight, RGB, T}){
      let J = S().job, E = edgeNow(), glow = (p, c, r) => bulb(p, c, r)
      if (E && !J){ ends(E); for (let h of E.H) glow(h.p, [.55, .38, .1].map(v => v*(.7 + .3*Math.sin(T*6 - h.s))), .06) }
      if (!J) return; let got = new Set(J.got), nx = ahead(J); J.H.forEach((h, i) => { if (!got.has(i)) glow(h.p, i == nx ? [1, .75, .2].map(v => v*(.75 + .25*Math.sin(T*9))) : [.4, .27, .07], i == nx ? .13 : .06) })
      let P = this.points(J), o = null; P.forEach((p, i) => { if (o) wire(o, p, 1.2); o = p; glow(p, RGB[i % 5], .085) })
      if (J.R && J.got.length){ for (let i = 1; i < N; i++) wire(J.R[i - 1], J.R[i], 1.2); for (let i = 1; i < N; i += 1 + (J.L < 6)) glow(J.R[i], J.ten >= GLOW ? [1.5, 1.4, 1.1] : RGB[(P.length + i) % 5], J.ten >= GLOW ? .16 : .075) }
      weight(J.D); let a = muzzle().clone(), l = a.distanceTo(J.D), q = a; for (let i = 1; i <= 12; i++){ let u = i/12, p = a.clone().lerp(J.D, u); p.y -= 4*u*(1 - u)*(J.held ? .35 : 1.5)*Math.min(1, l/12); wire(q, p, .45); q = p }
      if (J.got.length && !atEnd(J) && !J.fly){ let h = tip(J).p, b = J.H[nx], e = b.p.clone(); e.x += b.t[0]*J.d*1.4; e.y += b.t[1]*J.d*1.4; for (let i = 1; i < 12; i++){ let u = (i + T*2 % 1)/12, p = h.clone().lerp(e, u), k = 4*u*(1 - u)*1.9; p.x += b.n[0]*k; p.y += b.n[1]*k; p.z += .3; glow(p, [.5, .5, .5], .022) } }
    }
  }
}
