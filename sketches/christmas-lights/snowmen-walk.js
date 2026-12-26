// Bodies that walk: a carved shape with bones in it. Feet are put down on the street and stay there until their turn comes; the body goes over them.
// A rig is {bones: n, of(x, y, z) -> [bone, other, how much of the other], legs: [{b: [bones], hip, knee, foot, bend, part}], parts, pose}. Bone 0 is the trunk.
import * as THREE from './three.module.min.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a)*k, h = Math.hypot
const a = V(), b1 = V(), c = V(), K = V(), F = V(), q = new THREE.Quaternion, M = new THREE.Matrix4, inv = new THREE.Matrix4, eul = new THREE.Euler
// turn about a point; k: longer or shorter along the way
function about(m, at, to, quat, k = 1){ m.compose(to, quat, a.set(k, k, k)); return m.multiply(M.makeTranslation(-at.x, -at.y, -at.z)) }

export function rig(b, R, x){      // x: ground, step(b, leg): a foot comes down; lp, ld: where a ray went in
  let L = R.legs.map(l => ({...l, hip: V(...l.hip), foot: V(...l.foot), knee: l.knee && V(...l.knee), w: V(), from: V(), up: false, ok: 1})), n = R.bones, B = Array.from({length: n}, () => new THREE.Matrix4), Q = Array.from({length: n}, () => new THREE.Quaternion), rest = null, bw = null, nv = 0
  let W = b.walk = {L, B, Q, ph: b.sd % 1, sp: 0, roll: 0, vr: 0, pitch: 0, vp: 0, set: false}
  for (let l of L){ if (l.knee) l.a = l.knee.distanceTo(l.hip), l.c = l.foot.distanceTo(l.knee), l.ua = l.knee.clone().sub(l.hip).normalize(), l.uc = l.foot.clone().sub(l.knee).normalize(); l.len = l.foot.distanceTo(l.hip); l.dir = l.foot.clone().sub(l.hip).normalize() }
  // after the mesh is made: remember how it stands at rest and which bone each corner hangs on
  let build = b.build; b.build = burn => { build.call(b, burn); let p = b.g.attributes.position.array, ix = b.g.index.array, e = b.g.drawRange.count; nv = 0; for (let i = 0; i < e; i++) if (ix[i] >= nv) nv = ix[i] + 1; rest = p.slice(0, nv*3); bw = new Float32Array(nv*3); for (let i = 0; i < nv; i++){ let [s, t = 0, k = 0] = R.of(rest[i*3], rest[i*3 + 1], rest[i*3 + 2]); bw[i*3] = s; bw[i*3 + 1] = t; bw[i*3 + 2] = k } skin() }
  function skin(){
    if (!rest) return; let P = b.g.attributes.position, p = P.array; for (let i = 0; i < nv; i++){ let X = rest[i*3], y = rest[i*3 + 1], z = rest[i*3 + 2], e = B[bw[i*3]].elements, k = bw[i*3 + 2], u = e[0]*X + e[4]*y + e[8]*z + e[12], v = e[1]*X + e[5]*y + e[9]*z + e[13], w = e[2]*X + e[6]*y + e[10]*z + e[14]
      if (k){ e = B[bw[i*3 + 1]].elements; u += (e[0]*X + e[4]*y + e[8]*z + e[12] - u)*k; v += (e[1]*X + e[5]*y + e[9]*z + e[13] - v)*k; w += (e[2]*X + e[6]*y + e[10]*z + e[14] - w)*k } p[i*3] = u; p[i*3 + 1] = v; p[i*3 + 2] = w } P.needsUpdate = true }
  // a shot meets the body where it is now, and bites where that is at rest
  let o1 = V(), d1 = V(), o2 = [], d2 = []; for (let i = 0; i < n; i++) o2.push(V()), d2.push(V())
  b.ray = (o, d, far) => {
    let s = 1/b.s, st = b.cell*.5; o1.copy(o).applyMatrix4(b.inv); d1.copy(d).transformDirection(b.inv); let H = b.ny*b.cell/2, cy = b.oy + H, Rr = h(b.nx*b.cell/2, H)*1.2, dot = o1.x*d1.x + (o1.y - cy)*d1.y + o1.z*d1.z, D = dot*dot - (o1.x**2 + (o1.y - cy)**2 + o1.z**2) + Rr*Rr; if (D < 0) return Infinity
    for (let i = 0; i < n; i++){ inv.copy(B[i]).invert(); o2[i].copy(o1).applyMatrix4(inv); d2[i].copy(d1).applyMatrix4(inv).sub(a.set(0, 0, 0).applyMatrix4(inv)) }
    D = Math.sqrt(D); for (let t = Math.max(0, -dot - D), t1 = Math.min(-dot + D, far*s); t < t1; t += st) for (let i = 0; i < n; i++){ let X = o2[i].x + d2[i].x*t, y = o2[i].y + d2[i].y*t, z = o2[i].z + d2[i].z*t; if (b.at(X, y, z) > 0 && R.of(X, y, z)[0] == i){ x.lp.set(X, y, z); x.ld.copy(d2[i]).normalize(); return t/s } } return Infinity }
  b.warp = p => { let [s, t, k] = R.of(p.x, p.y, p.z); if (k) c.copy(p).applyMatrix4(B[t]); p.applyMatrix4(B[s]); if (k) p.lerp(c, k); return Q[s] }
  const home = (l, out) => out.set(l.foot.x, 0, l.foot.z).multiplyScalar(b.s).applyAxisAngle(a.set(0, 1, 0), b.yaw).add(b1.set(b.pos.x, 0, b.pos.z)), land = p => { p.y = x.ground(p.x, p.z) }
  W.hit = (vr, vp) => { W.vr += vr; W.vp += vp }; W.reset = () => W.set = false
  // vx, vz: how fast it really went. G: {stride: feet for a whole round, duty: share of it a foot is down, off per leg, lift, rock, nod, bob}; o: lean, roll, up of its own
  W.step = (dt, vx, vz, G, o = {}) => {
    let sp = h(vx, vz), s = b.s, live = L.filter(l => l.ok > .45), y0 = x.ground(b.pos.x, b.pos.z)
    if (!W.set){ for (let l of L) home(l, l.w), land(l.w), l.up = false; W.set = true }
    let rate = G.rate ?? sp/G.stride, T = 1/Math.max(rate, .01), moving = sp > .4; if (moving) W.ph = G.phase != null ? G.phase : (W.ph + rate*dt) % 1
    let bend = 0, side = 0, dip = 0; L.forEach((l, i) => {
      let u = (W.ph + G.off[i]) % 1; home(l, F); if (h(l.w.x - F.x, l.w.z - F.z) > l.len*s*2.4) l.w.copy(F), land(l.w), l.up = false
      if (moving){
        if (u < G.duty){ if (l.up){ l.up = false; land(l.w); if (l.ok > .45) x.step(b, i, sp) } l.t = 0 }
        else { if (!l.up) l.up = true, l.from.copy(l.w); let k = (u - G.duty)/(1 - G.duty), left = (1 - k)*(1 - G.duty)*T + G.duty*T/2, e = k*k*(3 - 2*k); F.x += vx*left; F.z += vz*left; l.w.x = mix(l.from.x, F.x, e); l.w.z = mix(l.from.z, F.z, e); land(l.w); l.w.y += G.lift*s*Math.sin(Math.PI*Math.pow(k, G.snap || 1)) }
      } else {      // standing: one foot after the other goes back under him
        if (!l.up && h(l.w.x - F.x, l.w.z - F.z) > .28*s && !L.some(m => m != l && m.up)) l.up = true, l.from.copy(l.w), l.t = 0
        if (l.up){ l.t = Math.min(1, (l.t || 0) + dt*3.6); let e = l.t*l.t*(3 - 2*l.t); l.w.x = mix(l.from.x, F.x, e); l.w.z = mix(l.from.z, F.z, e); land(l.w); l.w.y += G.lift*.5*s*Math.sin(Math.PI*l.t); if (l.t >= 1) l.up = false, x.step(b, i, 1) } }
      if (l.ok <= .45){ let k = moving ? (u < G.duty ? Math.sin(u/G.duty*Math.PI) : 0) : .6; dip = Math.max(dip, k); side += Math.sign(l.hip.x)*k; if (Math.abs(l.hip.z) > .3) bend += Math.sign(l.hip.z)*k } })
    // the trunk: goes over the foot that carries it, and gives a little when it is hit
    let w = W.ph*Math.PI*2, e = Math.min(1, dt*12), R0 = moving ? G.rock || 0 : 0; W.vr += (-W.roll*90 - W.vr*9)*dt; W.vp += (-W.pitch*80 - W.vp*9)*dt; W.roll += W.vr*dt; W.pitch += W.vp*dt; W.R = mix(W.R || 0, R0*Math.cos(w - (G.lag || 0)), e); W.N = mix(W.N || 0, moving ? (G.nod || 0)*Math.cos(w*(G.beat || 2)) : 0, e)
    W.lift = mix(W.lift || 0, moving ? (G.bob || 0)*s*(.5 + .5*Math.cos(w*(G.beat || 2) + (G.bobAt || 0))) : 0, e); let down = 0; if (G.vault){ let best = 1e9; for (let l of live) if (!l.up){ home(l, F); let e = h(F.x - l.w.x, F.z - l.w.z), k = l.len*s; best = Math.min(best, Math.sqrt(Math.max(.2*k*k, k*k - e*e)) - k) } if (best < 1e8) down = best } W.down = mix(W.down || 0, down, Math.min(1, dt*18)); W.dip = mix(W.dip || 0, dip, e); W.side = mix(W.side || 0, side, e); W.bend = mix(W.bend || 0, bend, e)
    b.pos.y = y0 + (o.up || 0) + W.lift + W.down - W.dip*.22*s; b.q.setFromEuler(eul.set((o.lean || 0) + W.pitch + W.N + W.bend*.10, b.yaw, (o.roll || 0) + W.roll + W.R - W.side*.16, 'YXZ')); b.place(); W.sp = sp; bones(o) }
  function bones(o = {}){
    for (let i = 0; i < n; i++) B[i].identity(), Q[i].identity(); R.pose?.(b, W, (i, at, rx, ry, rz) => { q.setFromEuler(eul.set(rx, ry, rz, 'YXZ')); Q[i].copy(q); about(B[i], at, at, q) })
    for (let l of L){
      if (o.trail != null){ q.setFromEuler(eul.set(o.trail + (l.hip.x > 0 ? .1 : -.1)*Math.sin(x.T*9), 0, 0)); for (let i of l.b) Q[i].copy(q), about(B[i], l.hip, l.hip, q); continue }
      F.copy(l.w).applyMatrix4(b.inv); K.subVectors(F, l.hip); let D = K.length() || .01; K.divideScalar(D)
      if (!l.knee){ q.setFromUnitVectors(l.dir, K); Q[l.b[0]].copy(q); about(B[l.b[0]], l.hip, l.hip, q, clamp(D/l.len, .84, 1.06)); continue }
      let m = clamp(D, Math.abs(l.a - l.c) + .05, (l.a + l.c)*.998), u = (l.a*l.a - l.c*l.c + m*m)/(2*m), v = Math.sqrt(Math.max(0, l.a*l.a - u*u)); b1.set(0, 0, l.bend).addScaledVector(K, -K.z*l.bend).normalize(); F.copy(l.hip).addScaledVector(K, m); let kn = c.copy(l.hip).addScaledVector(K, u).addScaledVector(b1, v)
      q.setFromUnitVectors(l.ua, a.subVectors(kn, l.hip).normalize()); Q[l.b[0]].copy(q); about(B[l.b[0]], l.hip, l.hip, q); q.setFromUnitVectors(l.uc, a.subVectors(F, kn).normalize()); Q[l.b[1]].copy(q); about(B[l.b[1]], l.knee, kn, q) }
    skin() }
  W.bones = bones
  // how much is left of each part it can lose. parts: {name: f(x, y, z)}
  let count = () => { let N = {}; for (let k in R.parts) N[k] = 0; let {nx, ny, nz, d, cell} = b; for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let e = 0; e < nx; e++, i++) if (d[i] > 0) for (let g in R.parts) if (R.parts[g](b.ox + e*cell, b.oy + j*cell, b.oz + k*cell)) N[g]++; return N }, N0 = count(); W.left = Object.fromEntries(Object.keys(N0).map(k => [k, 1]))
  W.check = () => { let N = count(); for (let k in N) W.left[k] = N0[k] ? N[k]/N0[k] : 1; for (let l of L) if (l.part) l.ok = W.left[l.part] }
  return W
}
