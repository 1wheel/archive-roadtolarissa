// The real block at night, drawn by the 3D walk's own engine (street-look/, made by prep/look.py). Same feet as street.js:
// x along the street, y up, z from the houses to the road (kerb at 35), same house numbers and hooks. To use it:
//
//   const look = await openLook(canvas, {side: 'e', mood: 'eve', at: [x, y, z]})   // at: where to load from first
//   look.scene.add(mesh)                                              // your things: MeshBasicMaterial in their plain daylight colour; the street's lamps light them
//   look.bulbs([[x, y, z, '#ffd490', size], ...])                     // glowing points, size in feet (a C9 is .07); they throw their light on what is near
//   look.mood('fog')                                            // any of MOODS below, any time; look.air holds its numbers and may be changed
//   look.frame(camera, moving)                                        // every frame, any centred THREE.PerspectiveCamera; moving = something changed since the last one
//
// For games (none of these need calling; each may be called at any time):
//   side-on     look.clear(20): leaves out trees, lamp posts, cars and the houses opposite (and their lights) that stand nearer the camera than z = 20 (the parkway trees are at 26 to 34).
//               look.clear(20, {yard: true}) leaves out the trees in the front yards too; look.clear(null) puts all back. One house fills the picture from about 45 ft, three from about 110,
//               and the camera may stand where the opposite houses are: cam.position.set(243, 12, 100). The other side of the street: look.clear(79), camera at z = 0 or so.
//   own things  anything three.js draws, InstancedMesh too, may move every frame: pass moving = true, and set frustumCulled = false on an InstancedMesh whose parts wander. MeshBasicMaterial only, no lights.
//   bulbs       look.bulbs(list, {moving: true}) every frame, for a thousand or so. Colours may be [r, g, b] (0 to 1). In list order every 6 share one lamp, so keep the order and keep neighbours together.
//               Only the 28 (phone 12) lamps that matter most to the picture light the street; {lamps: false} for bulbs that only glow.
//   both sides  both are always there. look.across([x, y, z], 'w') turns a point in the other side's own numbers (street/w.json) into this side's.
//   houses      look.house(19, {lights: false, windows: false}) turns off what really hung on house 19 and its windows; look.house('all', {...}) every house; {side: 'w'} the other side's. Numbers as in street.js.
//   readable    look.bright(1.6): lifts the dark (1 is the real night, 1.5 to 2.5 for play); keeps through mood changes
//   phones      noticed by itself (fewer lamps, less detail); openLook(canvas, {phone: true, sharp: 1.25}) is the cheapest: sharp is the most device pixels drawn per CSS pixel (2, phones 1.5)
//
// Before (three.js, own street): renderer.render(scene, cam). A lens shift (projectionMatrix.elements[8 or 9]) is not supported: point the camera instead.
import * as THREE from './three.module.min.js'

const HOME = new URL('street-look/', import.meta.url).href, D = [-.032, 1].map(v => v/Math.hypot(.032, 1)), E = [D[1], -D[0]], G0 = 8
const QUAD = `#version 300 es
out vec2 vU; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = p; gl_Position = vec4(p*2. - 1., 0., 1.); }`
const RND = `#version 300 es
precision highp float; precision highp int; in vec2 vU; out vec4 oC;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
`
const POST = RND + `precision highp sampler2D; uniform sampler2D uC, uD; uniform vec4 uPart, uFx, uGrade; uniform vec2 uTan; uniform vec3 uEye, uF, uR, uU; uniform float uT, uH, uGrain, uGround;
float far(vec2 u){ float d = texelFetch(uD, ivec2(clamp(u, vec2(0), vec2(.9999))*uPart.xy), 0).r; return 2.*uPart.z*uPart.w/(uPart.w + uPart.z - (d*2. - 1.)*(uPart.w - uPart.z)); }
vec3 V(vec2 u){ float z = far(u); return vec3((u*2. - 1.)*uTan*z, z); }
vec3 W(vec3 p){ return uR*p.x + uU*p.y + uF*p.z; }
vec3 soft(vec2 u, float l){ vec2 e = exp2(l)*.5/vec2(textureSize(uC, 0)); return (textureLod(uC, u + e, l).rgb + textureLod(uC, u - e, l).rgb + textureLod(uC, u + e*vec2(1, -1), l).rgb + textureLod(uC, u - e*vec2(1, -1), l).rgb)*.25; }
void main(){
  vec2 u = vU; vec3 c = texture(uC, u).rgb; vec3 p = V(u), w = W(p) + uEye; float base = log2(uH/800.);
  if (uFx.w > 0. && p.z < 130. && w.z < uGround + .45){      // a wet road and walk: what stands above them, upside down and drawn out
    vec2 e = 1.5/uPart.xy; vec3 dx = V(u + vec2(e.x, 0.)) - p, dy = V(u + vec2(0., e.y)) - p, n = normalize(W(cross(dx, dy))); if (n.z < 0.) n = -n;
    float grey = 1. - smoothstep(.10, .30, (max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)))/(max(c.r, max(c.g, c.b)) + .05)), pud = smoothstep(.30, .62, vn(w.xy*.16) + .25*(vn(w.xy*.9) - .5)), m = smoothstep(.93, .985, n.z)*smoothstep(130., 45., p.z)*uFx.w*mix(.35, 1., grey);
    if (m > .02){
      vec3 rip = vec3(vn(w.xy*vec2(5., 3.) + uT*.15) - .5, vn(w.xy*vec2(3., 5.) + 9.) - .5, 0.)*mix(.05, .006, pud), E = normalize(w - uEye), R0 = reflect(E, normalize(vec3(0, 0, 1) + rip)), R = normalize(vec3(R0.xy, max(R0.z, .03))), r = vec3(dot(R, uR), dot(R, uU), dot(R, uF)), hit = vec3(0); float s = .5, j = h1(gl_FragCoord.xy), got = 0.; vec2 q = u;
      for (int i = 0; i < 34; i++){ vec3 v = p + r*s*(1. + .10*j); if (v.z < .4) break; q = v.xy/(v.z*uTan)*.5 + .5; if (q.x < 0. || q.x > 1. || q.y > 1. || q.y < 0.) break; float z = far(q); if (z < v.z - .03 - .004*v.z && z > v.z - 2. - s*.25){ got = 1.; break; } if (z > 1000. && s > 90.){ got = 1.; break; } s *= 1.17; }
      float F = .04 + .96*pow(1. - abs(E.z), 5.), edge = smoothstep(0., .06, min(q.x, 1. - q.x))*smoothstep(0., .08, 1. - q.y); vec3 sky = soft(vec2(u.x, .92), base + 5.), k = sky; if (got > 0.){ k = vec3(0); for (int i = -2; i < 3; i++) k += textureLod(uC, q + vec2(0., float(i)*mix(.018, .003, pud)), base + mix(3.2, .8, pud)).rgb*.2; k = mix(sky, k, edge); }
      k *= k; c = mix(c, c*mix(.62, .45, pud), m); c = sqrt(c*c + k*m*(F*2.2 + .16)*mix(.7, 1.2, pud)); } }
  vec3 b = vec3(0); for (int i = 0; i < 6; i++){ vec3 s = soft(u, base + 1.5 + float(i)*1.05); s = max(s - .20, 0.); b += s*s*(.30 - .025*float(i)); } c += b*uFx.x*1.5;
  c *= uGrade.x; float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, uGrade.z); c = pow(max(c, 0.), vec3(uGrade.y))*pow(.42, 1. - uGrade.y); c *= vec3(1. + uGrade.w, 1., 1. - uGrade.w); c = mix(c, 1. - exp(-(c - .7)/.3)*.3, step(.7, c)); vec2 q = u - .5; c *= 1. - .35*dot(q, q);
  c += (h1(gl_FragCoord.xy + fract(uT)*611.) - .5)*uGrain*(1.3 - l); oC = vec4(c, 1.);
}`
const TAPE = RND + `uniform sampler2D uC, uP, uM; uniform float uT, uOut;
vec3 yuv(vec3 c){ float y = dot(c, vec3(.299, .587, .114)); return vec3(y, c.b - y, c.r - y); } vec3 rgb(vec3 v){ return vec3(v.x + v.z, v.x - .194*v.y - .509*v.z, v.x + v.y); }
void main(){
  if (uOut < .5){
    vec2 px = 1./vec2(textureSize(uC, 0)), u = vU; vec3 c = texture(uC, u).rgb, ref = texture(uM, u).rgb; float avg = 0.; for (int i = 0; i < 9; i++) avg += dot(textureLod(uM, vec2(float(i%3) + .5, float(i/3) + .5)/3., 8.).rgb, vec3(.111));
    float hunt = .20*sin(uT*1.3) *smoothstep(.2, .9, vn(vec2(uT*.22, 3.))) + .10*(vn(vec2(uT*2.4, 7.)) - .5), gain = clamp(.27/(avg + .05), .7, 1.7)*(1. + hunt); c *= gain;
    vec3 st = vec3(0); for (int i = 0; i < 12; i++) st += max(textureLod(uM, vec2(u.x, (float(i) + .5)/12.), 3.5).rgb - .62, 0.); c += st*vec3(.10, .07, .10);      // bright points draw a line down the chip
    c = c + (h3(gl_FragCoord.xy + floor(uT*30.)*17.) - .5)*.15*(1.15 - clamp(c.g, 0., 1.)) + (h1(vec2(gl_FragCoord.y, floor(uT*30.))) - .5)*.025;
    vec3 o = texture(uP, u + vec2(0., 0.)).rgb; c = max(mix(o, c, .55), o*.86 - .02); oC = vec4(c, 1.); return; }
  float line = floor(vU.y*240.), tear = smoothstep(.035, 0., vU.y)*.05*(vn(vec2(vU.y*260., uT*30.)) - .2), wob = (vn(vec2(line*.35, uT*9.)) - .5)*.0016 + tear; vec2 u = vU + vec2(wob, 0.), e = vec2(.0016, 0.);
  float y = yuv(texture(uC, u).rgb*1.5 - .25*(texture(uC, u + e).rgb + texture(uC, u - e).rgb)).x; vec2 k = vec2(0); for (int i = 0; i < 7; i++) k += yuv(texture(uC, u - vec2(.0035*float(i) - .006, 0.)).rgb).yz/7.;
  vec3 c = rgb(vec3(y, k*1.15)); c = c*.93 + .035; c *= .95 + .05*sin(vU.y*480.*3.14159); vec2 q = vU - .5; c *= 1. - .5*dot(q, q); oC = vec4(c, 1.);
}`
const script = src => new Promise((ok, no) => { let s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error(src)); document.head.append(s) })
const hex = s => [1, 3, 5].map(i => parseInt(s.substr(i, 2), 16)/255)

// fog: per foot; low: it lies this deep; halo: how much lamps light the air; town: is there current; torch: a flashlight; amb: the sky's own light
// post: bloom, grade (exposure, contrast, colour, warmth), wet, cam, grain
const BASE = {night: 1, fog: .0007, fogC: [.030, .030, .029], low: 0, halo: .5, town: 1, torch: 0, amb: [1, 1, 1], moon: [0, 0, 1], moonC: [0, 0, 0], bloom: .30, grade: [1.22, 1.12, 1.05, .02], wet: 0, cam: 0, grain: .012, over: 0}
const MOON = [.56, -.52, .64]
export const MOODS = {
  eve: {},                                                                                                      // 24 Dec 2026 as filmed: bare ground, low cloud
  outage: {fog: .0009, fogC: [.004, .006, .012], town: 0, torch: 320, amb: [.55, .75, 1.25], moon: MOON, moonC: [.050, .064, .100], bloom: .32, grade: [1.25, 1.08, 1, -.02], grain: .02},
  fog: {fog: .017, fogC: [.034, .035, .036], halo: .16, amb: [1.1, 1.15, 1.2], wet: 1, bloom: .6, grade: [1.15, 1.05, 1.05, 0]},
  dusk: {night: .52, fog: .0012, fogC: [.10, .15, .30], halo: .4, amb: [.62, .80, 1.35], bloom: .3, grade: [1.05, 1.08, 1.12, -.01]},
  camcorder: {bloom: .6, cam: 1, amb: [1.8, 1.65, 1.5], grade: [1.9, 1.15, 1.25, .03], grain: 0},
  toomuch: {over: 1, bloom: .3, fog: .0014, fogC: [.034, .030, .032], halo: .4, grade: [1.05, 1.1, 1.15, .02]}
}

export async function openLook(canvas, {side = 'e', mood = 'eve', at = [243, 5.5, 24], phone = matchMedia('(hover: none) and (pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700, sharp = phone ? 1.5 : 2} = {}){
  if (!window.makeView) await script(HOME + 'walk.js?6')
  const V = window.makeView(canvas, {phone, scene: HOME + 'scene/', tex: HOME + 'tex/'}); if (!V) throw Error('This browser has no WebGL2')
  const gl = V.gl; V.home = HOME; V.plantBase = HOME + 'plants/'; V.air = {...BASE}; V.night = 1
  window.makeTrees(V); window.makeCars(V); window.makeNight(V)

  // game feet to the walk's (east, north, up)
  const s = side == 'e' ? -1 : 1, O = side == 'e' ? [118.3, 1090] : [89.2, 1090]
  const toWalk = ([x, y, z]) => { let a = s*x - 290, c = s*(z - 35); return [O[0] + a*D[0] + c*E[0], O[1] + a*D[1] + c*E[1], y + G0] }
  const toGame = ([x, y, z]) => { let a = (x - O[0])*D[0] + (y - O[1])*D[1], c = (x - O[0])*E[0] + (y - O[1])*E[1]; return [s*(a + 290), z - G0, s*c + 35] }
  const other = side == 'e' ? 'w' : 'e', PLACE = {e: [-1, 118.3], w: [1, 89.2]}
  const placed = (q, x, y) => { let [t, ox] = PLACE[q], a = (x - ox)*D[0] + (y - 1090)*D[1], c = (x - ox)*E[0] + (y - 1090)*E[1]; return [t*(a + 290), t*c + 35] }      // [x, z] in side q's own numbers
  const across = ([x, y, z], q = other) => { let [t, ox] = PLACE[q], a = t*x - 290, c = t*(z - 35); return toGame([ox + a*D[0] + c*E[0], 1090 + a*D[1] + c*E[1], y + G0]) }
  const turn = ([x, y, z]) => [s*(x*D[0] + z*E[0]), s*(x*D[1] + z*E[1]), y]
  const o = toWalk([0, 0, 0]), M = new THREE.Matrix4().makeBasis(new THREE.Vector3(...turn([1, 0, 0])), new THREE.Vector3(...turn([0, 1, 0])), new THREE.Vector3(...turn([0, 0, 1]))).setPosition(...o)

  // the game's own things, drawn into the same picture before the lamps light it
  const scene = new THREE.Scene, cam = new THREE.Camera, rt = new THREE.WebGLRenderTarget(4, 4); rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; rt.depthBuffer = false
  let renderer = null, cutBox = [0, 0, 4, 4]; const cutTo = gl.scissor.bind(gl); gl.scissor = (...a) => { cutBox = a; cutTo(...a) }      // asking the chip for it stalls the frame
  V.drawGame = function(fb, w, h, vp){
    if (!scene.children.length) return
    if (!renderer){ renderer = new THREE.WebGLRenderer({canvas, context: gl}); renderer.autoClear = false }
    let cut = gl.isEnabled(gl.SCISSOR_TEST), box = cutBox
    renderer.resetState(); rt.width = w; rt.height = h; rt.viewport.set(0, 0, w, h); rt.scissor.set(...box); rt.scissorTest = cut
    renderer.setRenderTargetFramebuffer(rt, fb); renderer.setRenderTarget(rt)
    cam.projectionMatrix.fromArray(vp).multiply(M); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.resetState()
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); if (cut){ gl.enable(gl.SCISSOR_TEST); gl.scissor(...box) }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
  }

  // bulbs: a glow each, and one lamp for every few feet of them
  const vbo = gl.createBuffer(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo)
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindVertexArray(null)
  let own = new Float32Array(0), nOwn = 0, ownLamps = [], room = 0, base = 0; const seen = {}, rgb = c => typeof c == 'string' ? seen[c] ||= hex(c) : c
  function bulbs(L, {moving = false, lamps = true} = {}){
    let near = new Map; if (own.length < L.length*7) own = new Float32Array(L.length*7 + 700); let was = nOwn; nOwn = L.length
    for (let i = 0; i < L.length; i++){
      let b = L[i], p = toWalk(b), c = rgb(b[3]); own.set(p, i*7); own.set(c, i*7 + 3); own[i*7 + 6] = b[4] ?? .07; if (!lamps) continue
      let k = moving ? i/6 | 0 : [b[0]/5, b[1]/4, b[2]/5].map(Math.round).join(), q = near.get(k); if (!q) near.set(k, q = {n: 0, at: [0, 0, 0], rgb: [0, 0, 0]}); q.n++; for (let j = 0; j < 3; j++) q.at[j] += p[j], q.rgb[j] += c[j]
    }
    ownLamps = [...near.values()].map(q => ({at: q.at.map(v => v/q.n), rgb: q.rgb.map(v => v/q.n), power: Math.min(14, q.n*1.4), reach: 22, size: 0, down: false}))
    if (base + nOwn > room) light(); else { gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, base*28, own, 0, nOwn*7); shine() }
  }

  // every house overloaded: strings on every edge the game knows, both sides of the street
  let crowd = null
  const COLS = [['#ff3426', '#ffb21a', '#2fd04a', '#3b6cff', '#ff5fc0'], ['#ffd08a'], ['#dfeaff'], ['#ff3426', '#ffffff'], ['#3b6cff', '#7ab8ff'], ['#2fd04a', '#ff3426'], ['#c060ff', '#ff5fc0', '#38e0ff']]
  async function overload(){
    let L = []; for (let q of ['e', 'w']){
      let d = await (await fetch(new URL(`street/${q}.json?5`, import.meta.url))).json(), t = q == 'e' ? -1 : 1, O = q == 'e' ? [118.3, 1090] : [89.2, 1090]
      d.houses.forEach((h, i) => h.runs.forEach(([name, pts], j) => { let c = COLS[(i*3 + j*(name == 'window' ? 2 : 1)) % COLS.length], k = 0
        pts.forEach((p, n) => { let b = pts[n + 1], m = b ? Math.max(1, Math.round(Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2])/.42)) : 1; if (b && Math.hypot(b[0] - p[0], b[1] - p[1], b[2] - p[2]) > 5) m = 1
          for (let v = 0; v < m; v++){ let u = v/m, P = b ? p.map((x, i) => x + (b[i] - x)*u) : p, a = t*P[0] - 290, e = t*(P[2] - 35); L.push([O[0] + a*D[0] + e*E[0], O[1] + a*D[1] + e*E[1], P[1] + G0 - (name == 'gutter' ? .25*4*u*(1 - u) : 0), ...hex(c[k++ % c.length]), name == 'gutter' ? .075 : .05]) } }) }))
    }
    let lamps = new Map; for (let p of L){ let k = [p[0]/9, p[1]/9, p[2]/8].map(Math.round).join(), q = lamps.get(k) || lamps.set(k, {n: 0, s: [0, 0, 0, 0, 0, 0]}).get(k); q.n++; for (let j = 0; j < 6; j++) q.s[j] += p[j] }
    return {L, lamps: [...lamps.values()].map(q => ({at: q.s.slice(0, 3).map(v => v/q.n), rgb: q.s.slice(3).map(v => v/q.n), power: Math.min(30, q.n*.7), reach: 30, size: 0, down: false}))}
  }
  function light(){
    let more = V.air.over && crowd; base = more ? crowd.L.length : 0; room = base + nOwn + 200; gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, room*28, gl.DYNAMIC_DRAW)
    if (more) gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(crowd.L.flat())); if (nOwn) gl.bufferSubData(gl.ARRAY_BUFFER, base*28, own, 0, nOwn*7); shine()
  }
  function shine(){ V.sparks = {vao, n: base + nOwn}; V.lamps = base ? ownLamps.concat(crowd.lamps) : ownLamps; V.dirty() }

  // what really hung there, house by house
  let real = null, XS = null, off = {}, stale = false, cutBefore = false; const setNight = V.setNight; V.setNight = d => { real = d; stale = true; setNight(d) }
  const homes = Promise.all(['e', 'w'].map(async q => [q, (await (await fetch(new URL(`street/${q}.json?5`, import.meta.url))).json()).houses.map(h => +h.x)])).then(L => { XS = Object.fromEntries(L); stale = true })
  function whose(x, y){ let q = placed('e', x, y)[1] < 35 ? 'e' : 'w', [gx, gz] = placed(q, x, y); if (gz > 24) return ''; let L = XS[q], b = 0; L.forEach((h, i) => { if (Math.abs(h - gx) < Math.abs(L[b] - gx)) b = i }); return Math.abs(L[b] - gx) < 32 ? q + b : '' }
  function house(i, {side: q = side, ...o}){ for (let k of i == 'all' ? XS ? Object.keys(XS).flatMap(q => XS[q].map((_, i) => q + i)) : ['all'] : [q + i]) off[k] = {...off.all, ...off[k], ...o}; stale = true }
  function relight(){
    if (!stale || !real || !XS) return; stale = false; if (off.all){ let a = off.all; delete off.all; for (let q in XS) XS[q].forEach((_, i) => off[q + i] = {...a, ...off[q + i]}) } if (!V.cut && !Object.keys(off).length && !cutBefore) return; cutBefore = !!V.cut
    let on = (k, p) => { let h = off[whose(p[0], p[1])]; return !h || h[k] !== false }, shut = V.cut || (() => false), L = p => !shut(p) && on('lights', p)
    setNight({...real, lamps: real.lamps.filter(l => l.power >= 100 || L(l.at)).map(l => l.power >= 100 && shut(l.at) ? {...l, size: 0} : l), glow: real.glow.filter(g => L(g.at)), trees: real.trees.filter(t => L(t.at)),
      bulbs: real.bulbs.map(b => { let at = []; for (let i = 0; i < b.at.length; i += 3) if (L([b.at[i]/20, b.at[i + 1]/20])) at.push(b.at[i], b.at[i + 1], b.at[i + 2]); return {...b, at} }),
      behind: {...real.behind, list: real.behind.list.filter(r => !shut(r[0]) && on('windows', r[0]))}, dark: {includes: id => { let m = [...V.objs.values()].find(m => m.id == id); if (!m || m.kind != 'house') return false; let c = [(m.lo[0] + m.hi[0])/2, (m.lo[1] + m.hi[1])/2]; return shut(c) || !on('windows', c) }}})
  }

  // side-on: nothing between the camera and the houses
  function clear(z, {yard = false} = {}){
    V.dirty(); stale = true; V.epoch = (V.epoch || 0) + 1; if (z == null){ V.cut = null; V.plantsOff = null; return } let before = p => { let g = toGame([p[0], p[1], 0])[2], e = toGame(V.eye)[2]; return e > z ? g > z : g < z }
    V.cut = before; V.plantsOff = {skip: t => yard && t.p && t.p.d && (g => g > 4 && g < 95)(toGame(t.o)[2])}
  }
  let lift = 1; function bright(k){ lift = k; setMood(look.moodName) }
  async function setMood(name){
    look.moodName = name in MOODS ? name : 'eve'; Object.assign(V.air, BASE, MOODS[look.moodName]); V.air.amb = V.air.amb.map(v => v*lift**2.2); V.air.grade = V.air.grade.map((v, i) => i ? v : v*lift**.25); V.night = V.air.night; light()
    if (V.air.over && !crowd){ crowd = await overload(); light() }
  }

  // ---- the finished picture on its way to the canvas
  const post = V.prog(QUAD, POST, 'post'), tape = V.prog(QUAD, TAPE, 'tape'), none = gl.createVertexArray(); let B = null
  const tex = (w, h, n) => { let t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, n, gl.RGBA8, w, h); for (let [k, v] of [[gl.TEXTURE_MIN_FILTER, n > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); let f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return {t, f, w, h} }
  const kill = b => { gl.deleteTexture(b.t); gl.deleteFramebuffer(b.f) }
  function buffers(w, h){
    if (B && B.w == w && B.h == h) return; if (B) [B.pic, ...B.cam].forEach(kill); let cw = 640, ch = Math.round(640*h/w); if (h > w){ ch = 640; cw = Math.round(640*w/h) }
    B = {w, h, pic: tex(w, h, Math.floor(Math.log2(Math.max(w, h))) + 1), cam: [tex(cw, ch, 1), tex(cw, ch, 1)]}; V.screen = B.pic.f; V.dirty()
  }
  const use = (p, to, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, to); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.SCISSOR_TEST); gl.useProgram(p); gl.bindVertexArray(none); return p.u }
  const put = (u, k, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[k], i) }
  function finish(drawn){
    let a = V.air, o = V.last, t = performance.now()/1000 % 3600, u; if (!o) return
    if (drawn){ gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, B.pic.t); gl.generateMipmap(gl.TEXTURE_2D) } else if (!a.cam) return
    let [c0, c1] = B.cam; u = use(post, a.cam ? c1.f : null, a.cam ? c1.w : B.w, a.cam ? c1.h : B.h)
    put(u, 'uC', 0, B.pic.t); put(u, 'uD', 1, o.d); gl.uniform4f(u.uPart, o.W1, o.H1, o.near, o.far); gl.uniform2f(u.uTan, o.tx, o.ty); gl.uniform3fv(u.uEye, V.eye); gl.uniform3fv(u.uF, o.f); gl.uniform3fv(u.uR, o.r); gl.uniform3fv(u.uU, o.u); gl.uniform1f(u.uT, t); gl.uniform1f(u.uH, B.h)
    gl.uniform4f(u.uFx, a.bloom, 0, 0, a.wet); gl.uniform4fv(u.uGrade, a.grade); gl.uniform1f(u.uGrain, a.grain); gl.uniform1f(u.uGround, V.height(V.eye[0], V.eye[1])); gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!a.cam) return
    // the tape: what was there a moment ago lingers, the exposure hunts, colour is coarse and late
    let q = c1; u = use(tape, c0.f, c0.w, c0.h); put(u, 'uC', 0, q.t); put(u, 'uP', 1, B.old || q.t); put(u, 'uM', 2, B.pic.t); gl.uniform1f(u.uT, t); gl.uniform1f(u.uOut, 0); gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!B.keep) B.keep = tex(c0.w, c0.h, 1), B.cam.push(B.keep); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, c0.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, B.keep.f); gl.blitFramebuffer(0, 0, c0.w, c0.h, 0, 0, c0.w, c0.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); B.old = B.keep.t
    u = use(tape, null, B.w, B.h); put(u, 'uC', 0, c0.t); put(u, 'uP', 1, c0.t); put(u, 'uM', 2, B.pic.t); gl.uniform1f(u.uT, t); gl.uniform1f(u.uOut, 1); gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  const eye = toWalk(at); V.eye = eye; V.dir = turn([0, 0, -1]); V.fov = 60
  canvas.style.visibility = 'hidden'
  await Promise.all([V.load(), V.compiled()])

  const p = new THREE.Vector3, d = new THREE.Vector3, up = new THREE.Vector3; let quality = V.phone ? .75 : 1, ready = false, was = '', moved = 0, born = performance.now(), n = 0
  const look = {V, scene, bulbs, house, clear, bright, across, mood: setMood, air: V.air, toWalk, toGame, side, get ready(){ return ready }, get quality(){ return quality }, left: () => V.left(400), stats: V.stats,
    height: (x, z) => { let q = toWalk([x, 0, z]); return V.height(q[0], q[1]) - G0 },
    frame(camera, moving = false){
      let now = performance.now(), dpr = Math.min(sharp, devicePixelRatio || 1), w = Math.max(2, Math.round(canvas.clientWidth*dpr)), h = Math.max(2, Math.round(canvas.clientHeight*dpr))
      if (canvas.width != w || canvas.height != h){ canvas.width = w; canvas.height = h; V.dirty() } buffers(w, h)
      camera.updateMatrixWorld(); V.eye = toWalk(p.setFromMatrixPosition(camera.matrixWorld).toArray()); V.dir = turn(camera.getWorldDirection(d).toArray()); V.up = turn(up.set(0, 1, 0).transformDirection(camera.matrixWorld).toArray()); V.fov = camera.fov
      relight(); V.stream(ready ? 3 : 12); V.growTrees(750)
      if (!ready){      // unseen until the ground and what stands close by are there
        if (V.left(200, ['ground', 'massing']) || V.left(120) && now - born < 6000){ V.frame(w, h, {move: true}); return false }
        V.bake(true); ready = V.live = true; canvas.style.visibility = ''
      }
      let key = [V.eye, V.dir, V.fov].join(); if (key != was || moving) moved = now; was = key
      // while things move, only so much of the picture's width and height is drawn as the chip manages in 12 ms
      if (now - moved < 250 && ++n%12 == 0 && V.cost && (V.cost > 14 || V.cost < 10)) quality = Math.max(.5, Math.min(1, quality*Math.max(.85, Math.min(1.05, Math.sqrt(12/V.cost)))))
      let move = now - moved < 250; V.timed(() => { V.bake(false); finish(V.frame(w, h, {q: move ? quality : 1, move})) })
      return true
    }}
  setMood(mood)
  return look
}
