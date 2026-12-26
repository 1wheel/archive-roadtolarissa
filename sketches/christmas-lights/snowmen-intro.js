// The opening: 1120 on an ordinary winter day with a carol on somebody's radio. The sun drops, the block's real lights come on, the tune dies,
// and the light-up snowman in the yard turns his head. Everything here is the real figure, read out of the picture engine. Feet, seconds.
import * as THREE from './three.module.min.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), mix = (a, b, t) => a + (b - a)*t, ease = (a, b, t) => { t = clamp((t - a)/(b - a)); return t*t*(3 - 2*t) }, RAD = Math.PI/180
const lin = v => v < .04045 ? v/12.92 : Math.pow((v + .055)/1.055, 2.4), hash = i => { let s = Math.sin(i*127.1)*43758.5453; return s - Math.floor(s) }
const KEY = 'christmas-snowmen-intro', seen = () => { try { return !!localStorage[KEY] } catch (e){ return false } }

// ---- a real yard figure, taken out of the engine's own mesh: its loose pieces, each named by part(center, size, color), and folded away there
export function grab(look, box, part){
  let L = look.V, gl = L.gl, out = {}, got = 0
  for (let o of L.objs.values()) if (o.id == 'site_xmas' && !o.unsnowed && o.h.nv <= 6e4){
    let a = look.toGame(o.lo), b = look.toGame(o.hi); if (Math.max(a[0], b[0]) < box[0] || Math.min(a[0], b[0]) > box[1] || Math.max(a[2], b[2]) < box[2] || Math.min(a[2], b[2]) > box[3]) continue; o.unsnowed = true
    let n = o.h.nv, d = new ArrayBuffer(n*20), F = new Float32Array(d), B = new Uint8Array(d), N = new Int8Array(d), I = o.step == 2 ? new Uint16Array(o.h.ni) : new Uint32Array(o.h.ni), P = new Float32Array(n*3), up = new Int32Array(n), root = i => { while (up[i] != i) i = up[i] = up[up[i]]; return i }
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, o.vbo); gl.getBufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(d)); gl.bindBuffer(gl.COPY_READ_BUFFER, o.ibo); gl.getBufferSubData(gl.COPY_READ_BUFFER, 0, I); gl.bindBuffer(gl.COPY_READ_BUFFER, null)
    for (let i = 0; i < n; i++){ let q = look.toGame([F[i*5], F[i*5 + 1], F[i*5 + 2]]); P.set(q, i*3); up[i] = q[0] > box[0] && q[0] < box[1] && q[2] > box[2] && q[2] < box[3] && q[1] < box[4] ? i : -1 }
    for (let i = 0; i < I.length; i += 3) if (up[I[i]] >= 0) for (let k of [I[i + 1], I[i + 2]]) if (up[k] >= 0) up[root(k)] = root(I[i])
    let S = new Map; for (let i = 0; i < n; i++) if (up[i] >= 0){ let r = root(i), s = S.get(r); if (!s) S.set(r, s = {lo: [9e9, 9e9, 9e9], hi: [-9e9, -9e9, -9e9], c: [B[i*20 + 16], B[i*20 + 17], B[i*20 + 18]]}); for (let k = 0; k < 3; k++) s.lo[k] = Math.min(s.lo[k], P[i*3 + k]), s.hi[k] = Math.max(s.hi[k], P[i*3 + k]) }
    for (let s of S.values()) s.name = part(s.lo.map((v, k) => (v + s.hi[k])/2), s.lo.map((v, k) => s.hi[k] - v), s.c)
    for (let i = 0; i < I.length; i += 3) if (up[I[i]] >= 0 && up[I[i + 1]] >= 0 && up[I[i + 2]] >= 0){ let m = S.get(root(I[i])).name; if (!m) continue; let g = out[m] ||= {p: [], c: []}
      for (let k = 0; k < 3; k++){ let j = I[i + k], e = .72 + .28*(N[j*20 + 14]/127*.5 + .5) + (B[j*20 + 15] == 32 ? (hash(j) - .5)*.13 : 0); g.p.push(P[j*3], P[j*3 + 1], P[j*3 + 2]); g.c.push(...[16, 17, 18].map(q => lin(clamp(B[j*20 + q]/255*e)))) } }
    for (let i = 0; i < n; i++) if (up[i] >= 0) F.set(o.lo, i*5), got++
    if (got){ gl.bindBuffer(gl.ARRAY_BUFFER, o.vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(d)) } gl.bindBuffer(gl.ARRAY_BUFFER, null); L.dirty()
  }
  return got ? out : null
}
export const geo = (g, at) => { let b = new THREE.BufferGeometry, p = Float32Array.from(g.p); for (let i = 0; i < p.length; i += 3) p[i] -= at[0], p[i + 1] -= at[1], p[i + 2] -= at[2]; b.setAttribute('position', new THREE.BufferAttribute(p, 3)); b.setAttribute('color', new THREE.BufferAttribute(Float32Array.from(g.c), 3)); return b }

export function opening(x){
  const {look, scene, me, say, snd, tone, grit, growl, KIT, many, WHITE, TOUCH, dare, night: NIGHT, houses} = x, L = look.V
  // where he stands, and the middle of his head, from the model the yard was built from
  const STAND = [308.87, .55, 9.04], BOX = [306, 310.75, 7, 11.7, 7], KEYS = ['#bar', '#guns', '#str', '#x', '#near', '#arrow', '#mark']
  const KEYBOX = document.querySelector('#keys'); let at = null, head = null, him = null, skull = null, face = null, bulbs = [], glows = [], lamp = null, t = -1, on = false, short = false, done = {}, lids = 0, hero = null, up = 1, rise = .6, look0 = -18*RAD
  const HE = [.84, .745, .84]      // half the width, height and depth of the head

  // ---- his own light: his bulbs are taken out of the night's list and drawn here, so they can move with him
  const near = q => { let g = look.toGame(q); return g[0] > 306 && g[0] < 311 && g[2] > 6.5 && g[2] < 12.2 }
  const lights = fetch(new URL('street-look/scene/night.json', import.meta.url)).then(r => r.json()).then(d => {
    for (let b of d.bulbs){ let keep = []; for (let i = 0; i < b.at.length; i += 3){ let q = [b.at[i]/20, b.at[i + 1]/20, b.at[i + 2]/20]; if (near(q)) bulbs.push([...look.toGame(q), [1, 3, 5].map(k => parseInt(b.color.substr(k, 2), 16)/255), b.size]); else keep.push(b.at[i], b.at[i + 1], b.at[i + 2]) } b.at = keep }
    glows = d.glow.filter(g => near(g.at)).map(g => ({g, at: g.at.slice(), power: g.power, rgb: [1, 3, 5].map(k => Math.pow(parseInt(g.color.substr(k, 2), 16)/255, 2.2))})); lamp = d.lamps.find(l => near(l.at)); if (lamp) lamp = {l: lamp, power: lamp.power}; return d }).catch(() => null)
  let given = false

  function build(){      // his pieces: body, head with the hat, and the scarf by itself
    let g = grab(look, BOX, (c, s, k) => 'p' + (parts.push([c, s, k]) - 1)); if (!g) return false; let [bx, y0, bz] = STAND; at = [bx, y0, bz]; head = [bx, y0 + 4.38, bz]
    let G = {body: {p: [], c: []}, head: {p: [], c: []}, hat: {p: [], c: []}, scarf: {p: [], c: []}}
    parts.forEach(([c, s, k], i) => {
      let q = g['p' + i]; if (!q) return; let y = c[1] - y0, r = Math.hypot(c[0] - head[0], c[2] - head[2]), e = Math.hypot(r/HE[0], (y - 4.38)/HE[1]), dark = Math.max(...k) < 70, m = 'body'
      if (y > 4.86 && r < 1.05) m = 'hat'; else if (y > 3.55 && y < 4.2 && r < 1.1 && (k[0] > 130 && k[1] < 90 && s[0] > 1.2 || k[0] > 225 && s[0] < .5 && r > .7 && e > 1.05)) m = 'scarf'; else if (y > 3.95 && dark && e < 1.2 && c[0] > bx - .75) return; else if (y > 3.95 && (k[2] > 190 && e < 1.08 || k[0] > 225 && k[1] > 120 && k[1] < 150)) m = 'head'      // the drawn-on eyes and smile are left out: they have to move
      G[m].p.push(...q.p); G[m].c.push(...q.c) })
    // looped yarn: short flat tufts all over the three balls
    let I = 0; for (let [m, x0, y1, z0, a, h, n] of [['body', 0, 1.45, 0, 1.5, 1.44, 5200], ['body', 0, 3.19, 0, 1.125, .84, 2600], ['head', 0, 4.38, 0, .84, .745, 1700]]) for (let i = 0; i < n; i++, I++){
      let u = 1 - 2*(i + .5)/n, w = Math.sqrt(1 - u*u), f = i*2.39996, q = [Math.cos(f)*w, u, Math.sin(f)*w]; if (m == 'head' && q[1] > .72) continue; let c = [bx + x0 + q[0]*(a + .012), y0 + y1 + q[1]*(h + .012), bz + z0 + q[2]*(a + .012)], e = new THREE.Vector3(q[0]/a, q[1]/h, q[2]/a).normalize(), s = new THREE.Vector3(hash(I) - .5, hash(I + .3) - .5, hash(I + .6) - .5).cross(e).normalize(), t = s.clone().cross(e), k = lin(.60 + .36*hash(I + .1) + .05*q[1])
      for (let [g, l] of [[-.036, -.012], [.036, -.012], [0, .026]]) G[m].p.push(...c.map((v, j) => v + s.getComponent(j)*g + t.getComponent(j)*l)), G[m].c.push(k, k, k*1.02) }
    him = new THREE.Group; skull = new THREE.Group; him.add(skull); him.position.set(...at); skull.position.set(head[0] - bx, head[1] - y0, head[2] - bz); scene.add(him); let mesh = (g, to, o) => { let m = new THREE.Mesh(geo(g, o), SKIN); m.frustumCulled = false; to.add(m); return m }
    mesh(G.body, him, at); mesh(G.head, skull, head); mesh(G.hat, skull, head); mesh(G.scarf, him, at)
    for (let b of bulbs) b.head = b[1] - y0 > 4 && Math.hypot(b[0] - head[0], b[2] - head[2]) < 1.1
    // the same hat and scarf, for him to keep when he is loose
    KIT.hisHat = many(geo(G.hat, [bx, y0 + 4.95, bz]), 2); KIT.hisScarf = many(geo(G.scarf, [bx, y0 + 3.86, bz]), 2)
    face = makeFace(); skull.add(face.mesh); pose(0); return true
  }
  const parts = [], SKIN = WHITE.clone()

  // ---- the face: two buttons and a line on the round of his head. All of it is drawn again each frame from five numbers
  function makeFace(){
    let n = 3000, g = new THREE.BufferGeometry, p = new Float32Array(n*3), c = new Float32Array(n*3); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); let mesh = new THREE.Mesh(g, WHITE); mesh.frustumCulled = false; let k = 0
    let on = (a, e, o = .02) => { a *= RAD; e *= RAD; let q = [Math.sin(a)*Math.cos(e), Math.sin(e), Math.cos(a)*Math.cos(e)], m = [0, 1, 2].map(i => q[i]/HE[i]), l = Math.hypot(...m); return q.map((v, i) => v*HE[i] + m[i]/l*o) }
    let tri = (a, b, d, s) => { if (k + 3 > n) return; for (let q of [a, b, d]) p.set(q, k*3), c.set(s, k*3), k++ }, quad = (a, b, d, e, s) => { tri(a, b, d, s); tri(a, d, e, s) }
    return {mesh, eyes: [on(-39.7, 22.8, .08), on(2.2, 22.2, .08)], draw({frown, brow, open, teeth, glow}){
      k = 0; let ink = [.004, .004, .005], ice = [.30, .42, .50], N = 18, A = i => mix(-44, 12.9, i/N), mid = -15.5, bend = i => { let u = i/N*2 - 1; return mix(-17.5 + 20.3*Math.pow(Math.abs(u), 1.9), -5 - 17*Math.pow(Math.abs(u), 1.7), frown) }, wide = 1 + .22*open, X = i => mid + (A(i) - mid)*wide
      let hi = i => bend(i) + 1.0 + open*(1 - Math.pow(Math.abs(i/N*2 - 1), 3))*(5 + 1.5*hash(i + 3)), lo = i => bend(i) - 1.0 - open*(1 - Math.pow(Math.abs(i/N*2 - 1), 3))*(9 + 3*hash(i + 40))
      for (let i = 0; i < N; i++) quad(on(X(i), lo(i), .025), on(X(i + 1), lo(i + 1), .025), on(X(i + 1), hi(i + 1), .025), on(X(i), hi(i), .025), ink)
      if (teeth > .02) for (let i = 1; i < N - 1; i++){ let h = hi(i) - lo(i), m = X(i + .5); tri(on(X(i), hi(i) + .6, .03), on(m, hi(i) - h*teeth*(.45 + .45*hash(i + 7)), .09), on(X(i + 1), hi(i + 1) + .6, .03), ice); if (i % 2) tri(on(X(i), lo(i) - .4, .03), on(m, lo(i) + h*teeth*(.3 + .3*hash(i + 17)), .08), on(X(i + 1), lo(i + 1) - .4, .03), ice) }
      for (let e of [-1, 1]){
        let a = e < 0 ? -39.7 : 2.2, y = 22.5, r = 4.4 + 2.6*glow, M = 14, P = (j, q, o) => { let b = j/M*Math.PI*2, u = Math.cos(b)*r*q, v = Math.sin(b)*r*q*1.1; v = Math.min(v, mix(9, 1.2 + -e*-u*.55, brow)); return on(a + u, y + v, o) }
        for (let j = 0; j < M; j++) tri(on(a, y - .5, .05), P(j, 1, .04), P(j + 1, 1, .04), ink); if (glow > .01) for (let j = 0; j < M; j++) tri(on(a - e*.8, y - 1.2, .075), P(j, .36*glow, .07).map((v, i) => v), P(j + 1, .36*glow, .07), [.9*glow, 2*glow, 2.8*glow])
        if (brow > .01){      // a hard ridge of snow comes down out of the hat, low at the nose
          let b = q => { let u = q*8.5*e, d = mix(42, 28.2, brow) + mix(0, 5.5, brow)*q; return [a + u, d] }, w = 2.5*Math.min(1, brow*2)
          for (let j = -5; j < 5; j++){ let [a0, y0] = b(j/5), [a1, y1] = b((j + 1)/5), s = [.17, .19, .21], q = [.05, .055, .065]; quad(on(a0, y0 - w, .05), on(a1, y1 - w, .05), on(a1, y1, .17), on(a0, y0, .17), q); quad(on(a0, y0, .17), on(a1, y1, .17), on(a1, y1 + w, .03), on(a0, y0 + w, .03), s) } } }
      g.setDrawRange(0, k); g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = true }}
  }

  // ---- the plan. [first time, every time after], seconds after the click
  const PLAN = {sun: [[2.0, 6.0], [0, 1.2]], homes: [[4.6, 7.9], [.45, 1.25]], tune: [[8.2, 10.9], [.7, 2.1]], head: [[8.9, 10.2], [1.0, 1.4]], frown: [[10.2, 11.3], [1.35, 1.75]], brow: [[10.7, 11.5], [1.5, 1.85]], eyes: [[11.2, 11.7], [1.7, 1.95]], teeth: [[11.4, 12.1], [1.75, 2.1]], out: [[12.0, 12.6], [2.0, 2.3]], loose: [[12.7, 12.7], [2.35, 2.35]], gun: [[12.9, 13.5], [2.4, 2.9]], play: [[13.6, 13.6], [3, 3]]}
  const when = k => PLAN[k][short ? 1 : 0], part = k => ease(...when(k), t)
  const ORDER = houses.map((h, i) => [i, Math.abs(h.x - 318.4)]).sort((a, b) => b[1] - a[1]).map(q => q[0]).filter(i => i != 21)      // down the block to 1120, which is last
  let dark = 1, sent = '', day = null; const shine = KIT.puddle.material = WHITE.clone(), tell = (name, d) => { if (sent != name) sent = name, dispatchEvent(new CustomEvent(name, {detail: d})) }
  function sky(u){      // 0 day, 1 the game's own night
    dark = u; shine.color.setScalar(1 + 1.1*(1 - u));     let a = look.air, n = NIGHT(), low = 4*u*(1 - u), k = clamp((u - .25)/.75); L.night = a.night = Math.max(.004, u); a.fog = mix(0, n.fog, k); a.fogC = [.13, .15, .24].map((v, i) => mix(v, n.fogC[i], k)); a.amb = [1.12, .93, .88].map((v, i) => mix(mix(1, v, low), n.amb[i], u*u)); a.moonC = n.moonC.map(v => v*k*k); a.bloom = mix(.16, n.bloom, u); a.torch = n.torch*k
    a.grade = day = [mix(.93, n.grade[0], u), mix(1.03, n.grade[1], u), mix(1.06, n.grade[2], u), mix(.012, n.grade[3], u)]
  }
  // ---- between waves it is day, and how low the sun is says how long is left. No clock: S.prep is seconds until dark
  function days(dt){
    let S = x.S(), rest = S.mode == 'play' && (S.going || S.w > 0 && S.prep > 0), last = S.w == 7, to = 1, W = Math.min(7, .5*(S.day || 8)), wave = S.going ? S.w + 1 : S.w
    if (rest){ let p = S.prep, noon = last ? .24 : 0; to = S.going ? noon : p > W ? noon + .13*(1 - Math.min(1, (p - W)/Math.max(1, S.day - W))) : mix(noon + .13, 1, Math.pow(1 - p/W, 1.25)); if (S.going || p > W) tell('morning', {wave, secs: S.going ? null : p}); else tell('sunset', {wave, secs: p}) }
    if (dark == to){ if (to == 1 && !rest && sent && sent != 'nightfall') tell('nightfall', {wave: S.w}); return tune(dt, rest) }
    let was = dark, v = to > dark ? Math.min(to, dark + dt*.52) : Math.max(to, dark - dt*.36), town = look.air.town; sky(v); look.air.town = town; if (v == 1) Object.assign(look.air, NIGHT(), {town}); tune(dt, rest)
  }
  let quietly = 0, bend = 0
  function tune(dt, rest){      // the radio again, softly, until the sun goes
    let want = rest && dark < .5; if (want && !src) music(), quietly = 0; if (!src) return; let a = x.ac(); if (!a) return; quietly = Math.max(0, Math.min(1, quietly + (want ? dt/2.5 : -dt/1.6))); let k = clamp((dark - .16)/.62)
    src.playbackRate.value = Math.max(.12, (.72 + .28*Math.min(1, quietly*1.6))*(1 - .75*k)); dull.frequency.value = mix(2600, 420, k); vol.gain.value = x.muted() ? 0 : .30*quietly*(1 - ease(.6, 1, k)); wide.pan.value = 0; if (!want && (quietly <= 0 || k >= 1)) hush()
  }
  function pose(f){ if (face) face.draw(typeof f == 'number' ? {frown: 0, brow: 0, open: 0, teeth: 0, glow: 0} : f) }
  function calm(v){ for (let k of KEYS) document.querySelector(k).style.visibility = v ? 'hidden' : '' }

  // ---- the carol: Jingle Bells (1857) for a small reed organ, a plucked bass and off-beat chords, as a kitchen radio would have it. Worked out once, before it is needed
  let tape = null, src = null, vol = null, dull = null, wide = null
  async function record(){
    let R = 24000, q = .31, O = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!O) return; let o = new O(1, Math.ceil(R*q*64), R), end = o.createBiquadFilter(), hp = o.createBiquadFilter(), mixer = o.createDynamicsCompressor()
    end.type = 'lowpass'; end.frequency.value = 2300; hp.type = 'highpass'; hp.frequency.value = 130; mixer.threshold.value = -20; end.connect(hp); hp.connect(mixer); mixer.connect(o.destination)
    let hz = m => 440*2**((m - 69)/12), reed = o.createPeriodicWave(new Float32Array(8), Float32Array.from([0, 1, .42, .3, .12, .1, .04, .03])), note = (m, a, n, v, kind) => {
      let t = a*q, d = n*q, g = o.createGain(), w = o.createOscillator(); w.setPeriodicWave(reed); w.frequency.value = hz(m); g.connect(end); w.connect(g)
      if (kind == 'pluck'){ g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + d) } else { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .035); g.gain.setValueAtTime(v*.86, t + Math.max(.04, d - .07)); g.gain.linearRampToValueAtTime(0, t + d - .008); let b = o.createOscillator(), bg = o.createGain(); b.frequency.value = 5; bg.gain.value = hz(m)*.0035; b.connect(bg); bg.connect(w.frequency); b.start(t); b.stop(t + d) }
      w.start(t); w.stop(t + d + .02) }
    // in D; [note, beats]
    let F = 66, A = 69, D = 62, E = 64, G = 67, line = [[F, 1], [F, 1], [F, 2], [F, 1], [F, 1], [F, 2], [F, 1], [A, 1], [D, 1.5], [E, .5], [F, 4], [G, 1], [G, 1], [G, 1.5], [G, .5], [G, 1], [F, 1], [F, 1], [F, .5], [F, .5]], tune = [...line, [F, 1], [E, 1], [E, 1], [F, 1], [E, 2], [A, 2], ...line, [A, 1], [A, 1], [G, 1], [E, 1], [D, 4]], b = 0
    for (let [m, n] of tune){ note(m, b, n, .30); note({[F]: D, [A]: F, [D]: 57, [E]: 61, [G]: 64}[m], b, n, .13); b += n }
    let I = [50, [57, 62, 66]], IV = [43, [59, 62, 67]], V7 = [45, [57, 61, 67]]; [I, I, I, I, IV, I, V7, V7, I, I, I, I, IV, I, V7, I].forEach(([r, c], i) => { note(r, i*4, 1.7, .34, 'pluck'); note(r - 5 < 40 ? r + 7 : r - 5, i*4 + 2, 1.7, .3, 'pluck'); for (let k of [1, 3]) for (let m of c) note(m, i*4 + k, .8, .075, 'pluck') })
    tape = await o.startRendering()
  }
  record().catch(() => {})
  function music(){ let a = x.ac(); if (!a || !tape || src) return; src = a.createBufferSource(); src.buffer = tape; src.loop = true; vol = a.createGain(); vol.gain.value = 0; dull = a.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 4000; wide = a.createStereoPanner(); src.connect(dull); dull.connect(vol); vol.connect(wide); wide.connect(x.out()); src.start() }
  function hush(fast){ if (!src) return; let a = x.ac(), s = src; try { vol.gain.cancelScheduledValues(a.currentTime); vol.gain.setTargetAtTime(0, a.currentTime, fast ? .05 : .2); s.stop(a.currentTime + 1) } catch (e){} src = null }

  // ---- turning a decoration into one of them
  function wake({kind = 'walk', x: px, z: pz, size, group, dress}){
    if (group) group.visible = false; let b = x.man(kind, px, pz, size); b.wake = 0; if (dress) dress(b)
    for (let y of [1, 2.6, 4.2]) x.burst(V(px, b.pos.y + y, pz), 26, 5, .15); snd.crunch(b); snd.stomp(b); return b
  }
  function loose(){      // his own hat and scarf stay on
    let S = x.S(); hero = wake({x: at[0], z: at[2], size: 1.3, group: him, dress(b){
      S.items = S.items.filter(i => i.own != b || !(i.k == 'hat' || i.k == 'stick' && i.f)); let q = new THREE.Quaternion().setFromEuler(new THREE.Euler(.16, 0, .13)), own = (k, y, z, s, f, iy, iz) => S.items.push({k, f, own: b, lp: V(b.hx*(f ? 1 : .8), y, z), in: V(b.hx*(f ? 1 : .7), iy, iz), q: f ? q : new THREE.Quaternion, s, sx: 1})
      own('hisHat', 4.68, .5, .72, true, 4.55, .5); own('hisScarf', 3.62, .16, .8, false, 3.45, .1) }}); snd.growl(hero); growl(hero, 74, 150, .9, 5, .05, 1.8); me.shake = Math.max(me.shake, .45)
  }
  function wave(){      // the rest of the first wave, on its way down the block
    let e = at ? 0 : 1; for (let [dx, z] of [[-46, 15], [-54, 42], [-63, 21], [50, 30], [-40, 50]].slice(1 - e, 5)) more.push([me.x + dx, z])
  }
  let more = [], gap = 0; const spawn = dt => { if (more.length && (gap -= dt) < 0) gap = .14, x.man('walk', ...more.shift()).wake = 0 }      // one at a time: making one takes a moment
  function finish(){      // the end of it, however it is reached: exactly the game's own night
    on = false; t = -1; hush(); sky(1); Object.assign(look.air, NIGHT(), {town: 1}); look.house('all', {lights: false, windows: false}); if (him && !done.loose) loose(); done.loose = true; if (him) him.visible = false; if (!done.wave) wave(); calm(false); rise = .25; x.play(); try { localStorage[KEY] = 1 } catch (e){}
  }

  // ---- the button that shows it again
  const css = document.createElement('style'); css.textContent = '#watch{position:absolute;left:50%;top:calc(356px + env(safe-area-inset-top));width:220px;height:36px;margin-left:-110px;font-size:14px;visibility:hidden}#watch.early{top:calc(204px + env(safe-area-inset-top))}#watch:hover{background:#fff;color:#000}'; document.head.append(css)
  const w = document.createElement('button'); w.id = 'watch'; w.type = 'button'; w.textContent = 'watch the opening'; document.body.append(w); let full = false; w.onclick = e => { e.stopPropagation(); w.blur(); full = true; x.again() }

  return {
    wake, grab, get on(){ return on }, get at(){ return at }, get t(){ return t }, set t(v){ t = v }, get hero(){ return hero }, get tape(){ return tape }, get src(){ return src }, sky, pose, get him(){ return him }, parts,
    use: () => !dare && !x.quiet(),
    get dark(){ return dark }, night: () => dark > .97 || x.quiet(),
    // by day a lit bulb hardly shows, so each is drawn as the coloured glass it is
    beads(LB){
      let k = 1 - clamp((dark - .3)/.35), m = KIT.bead; if (k <= 0) return; let n = 0; for (let b of LB){ if (n >= m.instanceMatrix.count) break; let c = b[3], t = Math.max(...c); if (t < .02) continue; bm.makeScale(1, 1, 1).scale(tmp.setScalar(k*Math.max(b[4]*1.3, Math.min(.3, Math.hypot(b[0] - me.x, b[1] - me.y - 5.4, b[2] - me.z)*.0042)))).setPosition(b[0], b[1], b[2]); m.setMatrixAt(n, bm); t = Math.max(.45, Math.min(1, t))/t; m.setColorAt(n++, bc.setRGB(lin(c[0]*t), lin(c[1]*t), lin(c[2]*t))) }
      m.count = n; if (m.instanceColor) m.instanceColor.needsUpdate = true
    },
    // the start screen: the same street, an ordinary day
    stage(){
      hush(true); on = false; t = -1; done = {}; more = []; hero = null; sent = ''; if (!this.use()){ sky(1); Object.assign(look.air, NIGHT(), {town: 1}); calm(false); up = 0; if (him) him.visible = false; return false } let S = x.S(); for (let b of S.men) x.drop(b); S.men = []; S.items = []; Object.assign(me, {x: 315, z: 27.5, yaw: -.3, pitch: -.02}); me.y = look.height(me.x, me.z); up = 1; calm(true); sky(0); look.air.town = 1; if (him) him.visible = true, skull.rotation.set(0, 0, 0), him.rotation.set(0, 0, 0), him.position.set(...at), SKIN.color.setScalar(1); pose(0); return true
    },
    start(){ if (!this.use()) return false; x.S().mode = 'intro'; say(''); if (!him){ finish(); return true } short = seen() && !full; full = false; on = true; t = 0; rise = .6; music(); return true },
    skip(){ if (on && t > .3) finish() },
    // the eye is drawn to him, if you are looking his way: how much of the usual width is seen
    get zoom(){ if (!on || !him) return 1; let a = Math.atan2(at[0] - me.x, me.z - at[2]) - me.yaw; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); return 1 - .56*ease(when('head')[0] - .3, when('frown')[0], t)*(1 - ease(when('loose')[0], when('gun')[1], t))*(1 - ease(.22, .5, a)) },
    // 0 in the hands, 1 out of sight
    get low(){ return up },
    get grade(){ return dark < 1 && x.S().mode != 'won' ? day : null },
    frame(dt){
      if (!him && look.ready) build(); if (him && !given) lights.then(d => { if (d && !given) given = true, L.setNight(d) }); let S = x.S(), show = S.mode == 'ready' && seen() && this.use() || S.mode == 'won'; w.style.visibility = show ? 'visible' : ''; w.classList.toggle('early', S.mode == 'ready'); KEYBOX.style.opacity = on ? 0 : ''
      if (him && !this.use()) him.visible = false; if (!on){ if (S.mode == 'ready' && this.use()) sky(0); else { if (L.night < .9 && !this.use()) sky(1); up = Math.max(0, up - dt/rise), spawn(dt); if (S.mode != 'ready' && !x.quiet()) days(dt) } return }
      let was = t; t += dt; let hit = k => was < k && t >= k, S0 = when('homes'), n = ORDER.length
      sky(part('sun')); if (t < when('out')[0]) for (let i = 0; i <= n; i++){ let q = S0[0] + (S0[1] - S0[0])*(i/n)**.8; if (hit(q)){ let h = i < n ? ORDER[i] : 21; look.house(h, {lights: true, windows: true}); if (i < n) look.house(h, {side: 'w', lights: true, windows: true}); if (i % 3 == 0 || h == 21) tone({x: houses[h].x, z: 5}, 190, 120, .06, .9, 'triangle') } }
      if (src){ let a = x.ac(), k = clamp((t - when('tune')[0])/(when('tune')[1] - when('tune')[0])), pan = Math.atan2(at[0] - me.x, me.z - at[2]) - me.yaw; src.playbackRate.value = Math.max(.12, 1 - .78*k**1.3 + (k > 0 ? .025*Math.sin(t*9)*k : 0)); dull.frequency.value = mix(4000, 420, k); vol.gain.value = x.muted() ? 0 : .85*Math.min(1, t*2.5)*(1 - ease(.62, 1, k)); wide.pan.value = clamp(Math.sin(pan)*.45, -.45, .45); if (k >= 1) hush() } else if (t < when('tune')[0]) music()
      let to = Math.atan2(me.x - head[0], me.z - head[2]), h = part('head'), f = part('frown'), ev = part('eyes'), jerk = h > 0 && h < 1 ? Math.round(h*7)/7*.6 + h*.4 : h; skull.rotation.set(.10*f, (to - look0 + .14)*jerk, .16*f*Math.sin(t*1.3 + 1) + (f > .9 ? (Math.random() - .5)*.025 : 0), 'YXZ'); him.rotation.z = f >= 1 ? (Math.random() - .5)*.022*(1 + 2*part('out')) : 0
      pose({frown: f, brow: part('brow'), open: part('teeth'), teeth: part('teeth'), glow: ev}); let e = when('head'); for (let k = 0; k < 4; k++) if (hit(mix(e[0], e[1], k/4))) grit(him.position, 330 + k*45, .1, 2.4, 0, 3, 240); if (hit(when('brow')[0])) growl(him.position, 58, 44, 1.1, 3.4, 0, .7); if (hit(when('teeth')[0])) growl(him.position, 80, 130, .7, 4, 0, 1.5), snd.crunch(him.position)
      let cold = part('brow'); SKIN.color.setScalar(mix(1, .42, part('teeth'))); for (let q of glows) if (q.g.rgb) q.g.rgb = q.rgb.map((v, i) => v*q.power*mix(.6, [.22, .5, 1.1][i], cold))      // the light in him goes cold
      let o = when('out'); if (t >= o[0]){ let u = (t - o[0])/(o[1] - o[0]); if (!done.out) done.out = true, snd.outage(); look.air.town = u > .12 && u < .24 || u > .4 && u < .5 ? 1 : 0; if (u > .55 && !done.dark) done.dark = true, look.house('all', {lights: false, windows: false}); if (u >= 1) look.air.town = 1 }
      if (t >= when('loose')[0] && !done.loose) done.loose = done.wave = true, loose(), wave(); if (done.wave) spawn(dt); let g = when('gun'); up = 1 - ease(g[0], g[1], t); if (t >= g[0]) calm(false); if (t >= when('play')[0]) finish()
    },
    // his lights, while he is still a decoration
    glow(LB){
      if (!him || !him.visible || !on && x.S().mode != 'ready') return; let k = done.dark ? 0 : clamp((L.night - .3)/.45)*(t > when('homes')[1] || t < 0 ? 1 : 0)*(look.air.town || .0), c = part('brow'), v = V(), n = 0
      if (on && k > 0) for (let b of bulbs) if (n++ % 2){ v.set(b[0], b[1], b[2]); if (b.head) v.sub(tmp.set(...head)).applyEuler(skull.rotation).add(tmp); LB.push([v.x, v.y, v.z, b[3].map((q, i) => q*k*mix(.6, [.25, .45, .7][i], c)), b[4]]) }
      let e = on ? part('eyes') : 0; if (e > 0) for (let q of face.eyes){ v.set(...q).multiplyScalar(1.03).applyEuler(skull.rotation).add(tmp.set(...head)); LB.push([v.x, v.y, v.z, [.42*e, .8*e, e], .05]) }
    }
  }
}
const tmp = V(), bm = new THREE.Matrix4, bc = new THREE.Color
