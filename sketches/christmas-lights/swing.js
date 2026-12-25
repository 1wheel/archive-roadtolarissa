// Swing down the block on strings of lights. The rendering half is copied from game.js.
import * as THREE from './three.module.min.js'
import {loadStreet, plantStreet, loadHouse, loadFar, hooks, runs, lights, houses, real, groundY, Geo} from './street.js?5'
import './tries.js'

const {mask} = await loadStreet('e'), N = houses.length, START = 19
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const view = {x: houses[START].x + 14, y: 20, w: 60}
const pl = {x: 0, y: 0, vx: 0, vy: 0, dir: 1, a: 0, state: 'wait'} // wait, fly, swing, dead
// The street: everything that loads or draws it sits between here and "how far forward"; coordinates are street.js feet.
const canvas = document.getElementById('c'), $ = s => document.querySelector(s)
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'})
const gl2 = renderer.getContext()
gl2.getExtension('EXT_color_buffer_float'); gl2.getExtension('EXT_color_buffer_half_float')
let dpr = Math.min(devicePixelRatio || 1, 2)
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 900)

// ---- styles of string
const TYPES = [
  {name: 'mini lights', gap: .5, s: .62, power: .5}, {name: 'big bulbs', gap: 1.05, s: 1.15, power: .75, shape: 1},
  {name: 'globes', gap: 1.9, s: 1.7, power: 1.05, shape: 2}, {name: 'icicles', gap: .6, s: .5, power: .75}, {name: 'stars', gap: 1.7, s: 1.5, power: .7, shape: 3}
]
const PALS = [['#ffae4a'], ['#c4dcff'], ['#ff3528', '#25d455', '#3474ff', '#ffac22', '#ff4fa8'], ['#ff2f28', '#fff0d8'], ['#ff5aa5', '#a86bff', '#4fd0ff'], ['#2f6bff', '#7fc4ff']]
const PCOL = PALS.map(p => p.map(d => { let c = new THREE.Color(); c.setStyle(d, THREE.LinearSRGBColorSpace); return c }))
const PATS = ['steady', 'twinkle', 'chase', 'glow']

const BULB = `
float hsh(float n){ return fract(sin(n*91.345)*47453.5453); }
float bulbOn(float pat, float idx, float t){
  float h = hsh(idx);
  if (pat < .5) return 1.;
  if (pat < 1.5) return .3 + .7*smoothstep(-.7, .5, sin(t*(.9 + h*1.3) + h*50.));
  if (pat < 2.5) return .22 + .78*pow(.5 + .5*cos(idx*2.0944 - t*2.), 2.);
  if (pat < 3.5) return .45 + .55*(.5 + .5*sin(t*1.1));
  return .8 + .2*sin(t*7. + idx) * sin(t*4.3 + idx*3.);
}`

// ---- the light bulbs throw, kept in two flat maps: one facing the houses, one lying on the snow
const XW = 400, Y0 = -2, YH = 48, Z0 = -14, ZD = 78, uX = {value: -200}
const rt = (w, h) => new THREE.WebGLRenderTarget(w, h, {type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter})
const frontRT = rt(1024, 128), groundRT = rt(1024, 192)
const MAXS = 24000, splatG = new THREE.InstancedBufferGeometry()
splatG.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1,-1,0, 1,-1,0, 1,1,0, -1,-1,0, 1,1,0, -1,1,0]), 3))
const inst = (g, name, n, max) => { let a = new THREE.InstancedBufferAttribute(new Float32Array(max*n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a }
const sP = inst(splatG, 'iP', 3, MAXS), sC = inst(splatG, 'iC', 3, MAXS), sD = inst(splatG, 'iD', 4, MAXS)
const uTime = {value: 0}
const splatM = new THREE.ShaderMaterial({
  uniforms: {ground: {value: 0}, uTime, uX}, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
  vertexShader: `attribute vec3 iP, iC; attribute vec4 iD; uniform float ground, uTime, uX; varying vec2 q; varying vec3 c; varying float z, r;
  ${BULB}
  void main(){
    q = position.xy; z = iP.z; r = iD.x; c = iC*bulbOn(iD.z, iD.y, uTime)*smoothstep(0., .5, uTime - iD.w);
    if (iD.z > .5 && iD.z < 1.5) c = iC*(.72 + .1*sin(uTime + iD.y));
    vec2 p = iP.xy; float R = r;
    if (ground > .5){ p = iP.xz; R = r*.8 + iP.y*.6; c *= 1.15/(1. + iP.y*iP.y/50.); r = R*.8; }
    p += q*R;
    vec2 n = ground > .5 ? vec2((p.x - uX)/${XW}., (p.y - ${Z0}.)/${ZD}.) : vec2((p.x - uX)/${XW}., (p.y - ${Y0}.)/${YH}.);
    gl_Position = vec4(n*2. - 1., 0., 1.);
  }`,
  fragmentShader: `varying vec2 q; varying vec3 c; varying float z, r;
  void main(){ float d = length(q); if (d > 1.) discard; float w = 1. - d; vec3 o = c*w*w/(1. + d*d*r*r*.22); gl_FragColor = vec4(o, z*(o.r + o.g + o.b)); }`
})
const splats = new THREE.Mesh(splatG, splatM); splats.frustumCulled = false
const splatScene = new THREE.Scene(); splatScene.add(splats)
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1)

// ---- one material for everything solid
const uOn = {value: new Float32Array(32).fill(.2)}
const maskT = new THREE.CanvasTexture(mask); maskT.flipY = false; maskT.anisotropy = 4
const mat = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide})
mat.onBeforeCompile = s => {
  Object.assign(s.uniforms, {tF: {value: frontRT.texture}, tG: {value: groundRT.texture}, uOn, uTime, uX, tM: {value: maskT}})
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec3 aK; attribute vec4 aW; attribute float aE; varying float vE; varying vec3 vK, vP; varying vec4 vWin; varying float vOn; uniform float uOn[32];`)
    .replace('#include <project_vertex>', `#include <project_vertex>
    vK = aK; vWin = aW; vE = aE; vP = (modelMatrix*vec4(transformed, 1.)).xyz; vOn = uOn[int(aK.z + .5)];`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vK, vP; varying vec4 vWin; varying float vOn; varying float vE; uniform sampler2D tF, tG, tM; uniform float uTime, uX;
    float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
    vec3 room(){
      vec2 wh = vWin.zw; vec3 r = normalize(vP - cameraPosition), o = vec3(vWin.xy*wh, 0.);
      float sd = vK.y; r.z = min(r.z, -.05);
      float zb = -9. - sd*5.; vec3 lo = vec3(-4. - sd*4., -2.6, zb), hi = vec3(wh.x + 3. + sd*3., wh.y + 1.6, 0.);
      vec3 t3 = mix((lo - o)/r, (hi - o)/r, step(0., r)); float t = min(min(abs(t3.x), abs(t3.y)), abs(t3.z)); vec3 p = o + r*t;
      vec3 wall = mix(vec3(.95, .62, .3), mix(vec3(.9, .55, .36), vec3(.75, .68, .42), fract(sd*7.)), .6);
      vec3 c = wall; if (p.y < -2.5) c = vec3(.42, .22, .1); else if (p.y > wh.y + 1.5) c = vec3(1., .82, .55);
      vec3 L = vec3(wh.x*(.15 + .7*fract(sd*13.)), 1.7, zb + 2.5); vec3 d = p - L;
      c *= .3 + 2.1/(1. + dot(d, d)*.055);
      if (t3.z == t || p.z < zb + .05){ vec2 q = abs(p.xy - vec2(wh.x*fract(sd*5.), wh.y*.62)) - vec2(1.1, .8); if (max(q.x, q.y) < 0.) c *= max(q.x, q.y) > -.14 ? .35 : .6 + .5*vn(p.xy*2.); }
      vec3 cl = o + r*clamp(dot(L - o, r), 0., t); float ds = length((cl - L)*vec3(1., 1.1, 1.));
      c = mix(c, vec3(2.3, 1.75, 1.), smoothstep(.85, .6, ds));
      float cu = min(vWin.x, 1. - vWin.x)*wh.x, wv = .16*wh.x + .1*sin(vWin.y*5.) + (1. - vWin.y)*.05*wh.x;
      float f = .75 + .25*sin(vWin.x*wh.x*16.);
      vec3 cc = mix(vec3(1., .72, .42), vec3(.92, .5, .36), step(.6, fract(sd*3.)))*f*.85;
      c = mix(c, cc, smoothstep(wv + .06, wv, cu)*.92);
      float fr = min(min(vWin.x, 1. - vWin.x)*wh.x, min(vWin.y, 1. - vWin.y)*wh.y);
      float on = clamp(vOn*1.05 - (vOn < .9 ? .5*step(.42, fract(sd*11.)) : 0.), .04, 1.);
      vec3 dark = vec3(.035, .05, .1) + vec3(.05, .07, .12)*vWin.y;
      return mix(dark, c*vec3(.86, .66, .42), on) + vec3(.1, .13, .2)*smoothstep(.3, 0., fr)*vn(vWin.xy*wh*7.);
    }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
    float kd = floor(vK.x + .5); vec2 px = fwidth(vP.xy);
    float along = abs(dFdx(vP.x)) + abs(dFdy(vP.x)) > abs(dFdx(vP.z)) + abs(dFdy(vP.z)) ? vP.x : vP.z;
    if (kd == 12.){ vec2 q = vec2(along + vP.y, along - vP.y)*2.2; if (min(fract(q.x), fract(q.y)) > .42 && px.y < .25) discard; diffuseColor.rgb *= .8; }
    else if (kd == 13.){ if (fract(along*3.) > .3 && px.y < .15) discard; }
    else if (kd == 1.){ float co = vK.y > .1 ? vK.y : .4, y = vP.y/co, f = fract(y), k = smoothstep(.6, .2, px.y/co); diffuseColor.rgb *= mix(.92, mix(.6, 1., smoothstep(0., .24, f))*(.95 + .08*f), k)*(.96 + .08*h21(vec2(floor(y), floor(along*.13)))); }
    else if (kd == 2.){ vec2 q = vP.xy/vec2(.8, .62); float rw = floor(q.y); q.x += .5*mod(rw, 2.); vec2 f = fract(q) - vec2(.5, .62); float e = f.y < 0. ? length(f*vec2(1., .95)) : abs(f.x); float k = smoothstep(.55, .2, px.y/.62); diffuseColor.rgb *= mix(.85, .55 + .45*smoothstep(.52, .4, e), k)*(.92 + .14*h21(vec2(floor(q.x), rw))); }
    else if (kd == 3.){ vec2 q = vec2(along/.78, vP.y/.3); float rw = floor(q.y); q.x += .5*mod(rw, 2.); vec2 f = fract(q); float m = step(.07, f.x)*step(.15, f.y), k = smoothstep(.6, .25, px.y/.3); vec3 br = diffuseColor.rgb*(.78 + .44*h21(vec2(floor(q.x), rw))); diffuseColor.rgb = mix(diffuseColor.rgb*.96, mix(vec3(.42, .38, .36), br, m), k); }
    else if (kd == 5.) diffuseColor.rgb *= .7 + .6*vn(vec2(along*5., vP.y*1.2));
    else if (kd == 6.) diffuseColor.rgb *= .7 + .5*vn(vec2(along*1.3, vP.y*1.6));
    else if (kd == 8.) diffuseColor.rgb *= .75 + .4*vn(vP.xy*3.);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    vec3 wn = inverseTransformDirection(normal, viewMatrix);
    if (kd == 9.){ float nn = vn(vP.xy*5. + vP.z*3.); diffuseColor.rgb *= .55 + .9*nn; float s = smoothstep(.5, .85, wn.y*.8 + nn*.42); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .87, .95), s*.9); }
    if (kd == 5. ) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .95), smoothstep(.45, .75, wn.y));
    if (kd < 4. || kd == 8.){ float gy = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = max(vec3(0.), mix(vec3(gy), diffuseColor.rgb, 1.75)); }
    if (kd < 7. || kd == 8. || kd == 12.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .95), kd == 4. ? 0. : vE*smoothstep(.5, .8, wn.y + .3*vn(vP.xz*1.7) - .15));
    if (kd == 11.){
      vec3 M = texture2D(tM, vec2((vP.x + 640.)/1280., (min(vP.z, 99.) + 60.)/160.)).rgb*step(-59., vP.z)*step(vP.z, 72.); float w = M.g*(1. - M.r), rd = M.r;
      float tr = 0.; for (int i = 0; i < 4; i++){ float c = i == 0 ? 41. : i == 1 ? 46. : i == 2 ? 52. : 57.; tr = max(tr, smoothstep(1.3, .5, abs(vP.z - c + .5*sin(vP.x*.03)))); }
      float n = vn(vP.xz*vec2(.6, 1.6));
      diffuseColor.rgb *= 1. - w*(.24 + .14*n) - rd*(.14 + tr*(.22 + .16*n));
    }
    if (kd == 4. || kd == 11.){ vec2 q = vP.xz*2.2 + vP.y; normal = normalize(normal + (viewMatrix*vec4(vn(q) - .5, 0., vn(q + 9.) - .5, 0.)).xyz*.22); }`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    {
      vec4 F = texture2D(tF, vec2((vP.x - uX)/${XW}., (vP.y - ${Y0}.)/${YH}.)); float fs = F.r + F.g + F.b, dz = F.a/max(fs, 1e-4) - vP.z;
      vec3 G = texture2D(tG, vec2((vP.x - uX)/${XW}., (vP.z - ${Z0}.)/${ZD}.)).rgb;
      float up = smoothstep(.35, .8, wn.y)*smoothstep(4., 2.8, vP.y), out_ = smoothstep(3., 7., vP.z);
      vec3 L = F.rgb/(1. + dz*dz*.1)*smoothstep(-3., .4, dz + (1. - max(wn.z, 0.))*3.);
      L = mix(L + G*.55*out_*exp(-max(vP.y, 0.)*.16), G, up);
      L /= 1. + .42*max(L.r, max(L.g, L.b));
      reflectedLight.indirectDiffuse += diffuseColor.rgb*L*1.5;
      if (kd == 4. || kd == 11.){
        vec2 g = floor(vP.xz*9. + vP.y*5.); float s = step(.9965, h21(g))*smoothstep(.35, .1, px.x*3.);
        reflectedLight.indirectDiffuse += s*(.25 + L)*(.5 + .5*sin(uTime*1.3 + h21(g + 3.)*40. + cameraPosition.x*2.));
      }
    }`)
    .replace('#include <opaque_fragment>', `
    if (kd == 7.) outgoingLight = room();
    if (kd == 10.) outgoingLight = diffuseColor.rgb*1.5;
    outgoingLight = 1. - exp(-outgoingLight*1.35);
    outgoingLight = mix(outgoingLight, vec3(.055, .08, .17), smoothstep(-50., -190., vP.z)*.88);
    #include <opaque_fragment>`)
}

scene.add(new THREE.HemisphereLight('#5a74c4', '#3a4478', .72))
const moon = new THREE.DirectionalLight('#a3bcff', .8)
moon.position.set(-70, 92, 95); moon.castShadow = true
moon.shadow.mapSize.set(4096, 1024); Object.assign(moon.shadow.camera, {left: -190, right: 190, top: 62, bottom: -52, near: 1, far: 420}); moon.shadow.bias = -.0012; moon.shadow.normalBias = .12
scene.add(moon, moon.target)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false
const put = g => { let m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m }
plantStreet().forEach(put)
loadFar().then(g => put(g).castShadow = false)
// houses arrive nearest first, four at a time
const waiting = new Set(houses.keys()); let ready = 0
async function fetchHouses(){
  while (waiting.size){
    let i = [...waiting].reduce((a, b) => Math.abs(houses[a].x - view.x - 40*pl.dir) < Math.abs(houses[b].x - view.x - 40*pl.dir) ? a : b); waiting.delete(i)
    try { let g = await loadHouse(i); put(g); front(i, g); renderer.shadowMap.needsUpdate = true; ready++ } catch (e){ console.warn(e) }
  }
}
renderer.shadowMap.needsUpdate = true

// ---- sky
const sky = new THREE.Mesh(new THREE.PlaneGeometry(1400, 620), new THREE.ShaderMaterial({
  uniforms: {uTime, cx: {value: 0}, asp: {value: 1}}, depthWrite: false,
  vertexShader: `varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }`,
  fragmentShader: `varying vec3 p; uniform float uTime, asp; float h(vec2 q){ q = fract(q*vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x*q.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
  void main(){
    float y = clamp((p.y + 100.)/190., 0., 1.); vec3 c = mix(vec3(.13, .16, .3), vec3(.022, .035, .095), pow(y, .7));
    c += vec3(.12, .08, .07)*exp(-max(p.y + 100., 0.)*.022);
    vec2 g = floor(p.xy/3.2), f = fract(p.xy/3.2) - .5; float s = h(g); vec2 o = vec2(h(g + 7.), h(g + 13.))*.6 - .3;
    c += step(.93, s)*smoothstep(.13, .02, length(f - o))*(.25 + .75*h(g + 3.))*(.7 + .3*sin(uTime*(.5 + s) + s*400.))*smoothstep(-70., -20., p.y);
    vec2 m = p.xy - vec2(asp < 1. ? -17. : 52., asp < 1. ? -14. : -29.); float d = length(m);
    c += vec3(.2, .24, .36)*exp(-d*.055) + vec3(.1, .12, .2)*exp(-d*.018);
    c = mix(c, vec3(.96, .95, .88)*(.82 + .2*vn(m*.45 + 4.)), smoothstep(7.2, 6.8, d));
    float cl = vn(p.xy*vec2(.012, .04) + uTime*.004)*.6 + vn(p.xy*vec2(.03, .09) - uTime*.003)*.4; c = mix(c, vec3(.15, .18, .3), smoothstep(.5, .85, cl)*.42);
    gl_FragColor = vec4(c, 1.);
  }`
}))
sky.position.set(0, 95, -170); sky.renderOrder = -5; scene.add(sky)

// ---- snow in the air, chimney smoke
const SNOWN = 1100, snowG = new THREE.BufferGeometry(), sr = new Float32Array(SNOWN*3).map(() => Math.random())
snowG.setAttribute('position', new THREE.BufferAttribute(sr, 3))
const snow = new THREE.Points(snowG, new THREE.ShaderMaterial({
  uniforms: {uTime, box: {value: V(1, 1, 1)}, mid: {value: V(0, 0, 0)}, k: {value: 1}}, transparent: true, depthWrite: false,
  vertexShader: `uniform float uTime, k; uniform vec3 box, mid; varying float a; void main(){
    vec3 s = position, p = s*box; float v = 1.6 + s.x*1.6; p.y -= uTime*v; p.x += uTime*.7 + sin(uTime*.6 + s.z*40.)*1.1; p.z += sin(uTime*.4 + s.x*50.)*.8;
    p = mod(p - mid + box*.5, box) + mid - box*.5; vec4 q = viewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*q;
    float z = k*(.13 + .13*s.y)/-q.z; gl_PointSize = clamp(z, 1.5, 22.); a = min(1., z/1.5)*(.35 + .5*s.z)*smoothstep(3., 9., -q.z); }`,
  fragmentShader: `varying float a; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(.86, .91, 1., a*smoothstep(1., .25, d)); }`
}))
snow.frustumCulled = false; snow.renderOrder = 6; scene.add(snow)

const chimneys = houses.filter((_, i) => i % 3 == 0).map(d => ({p: V(d.x, d.top - .5, d.f - 24), h: houses.indexOf(d)})), PUFF = 9, smokeG = new THREE.BufferGeometry()
smokeG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(chimneys.flatMap(d => Array.from({length: PUFF}, () => [d.p.x, d.p.y, d.p.z]).flat())), 3))
smokeG.setAttribute('s', new THREE.BufferAttribute(new Float32Array(chimneys.flatMap((d, i) => Array.from({length: PUFF}, (_, j) => [j/PUFF, d.h]).flat())), 2))
const smoke = new THREE.Points(smokeG, new THREE.ShaderMaterial({
  uniforms: {uTime, uOn, k: snow.material.uniforms.k}, transparent: true, depthWrite: false,
  vertexShader: `attribute vec2 s; uniform float uTime, k, uOn[32]; varying float a; void main(){
    float f = fract(uTime*.045 + s.x + s.y*.37); vec3 p = position + vec3(f*f*8. + sin(uTime*.5 + f*6. + s.y)*f*1.2, f*15., 0.); vec4 q = viewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*q;
    gl_PointSize = min(k*(1.6 + f*6.)/-q.z, 250.); a = .17*smoothstep(0., .12, f)*(1. - f)*smoothstep(.3, .9, uOn[int(s.y + .5)]); }`,
  fragmentShader: `varying float a; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(.55, .6, .75, a*pow(max(0., 1. - d), 1.4)); }`
}))
smoke.frustumCulled = false; smoke.renderOrder = 3; scene.add(smoke)

// ---- bulbs and wire
const MAXB = 60000, bulbG = new THREE.InstancedBufferGeometry()
bulbG.setAttribute('position', splatG.attributes.position)
const bP = inst(bulbG, 'iP', 3, MAXB), bC = inst(bulbG, 'iC', 3, MAXB), bD = inst(bulbG, 'iD', 4, MAXB)
const bulbM = new THREE.ShaderMaterial({
  uniforms: {uTime, k: snow.material.uniforms.k, pxr: {value: 1}}, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
  vertexShader: `attribute vec3 iP, iC; attribute vec4 iD; uniform float uTime, k, pxr; varying vec2 q; varying vec3 c; varying float sh, cr;
  ${BULB}
  void main(){
    q = position.xy; float pat = mod(iD.z, 8.); sh = floor(iD.z/8. + .01); float age = uTime - iD.w;
    float on = bulbOn(pat, iD.y, uTime)*step(0., age); float pop = 1. + 1.3*exp(-max(age, 0.)*5.);
    vec4 v = viewMatrix*vec4(iP, 1.); v.xyz *= 1. - .45/length(v.xyz);
    float want = iD.x*pop, px = want*k/-v.z, mn = 4.2*pxr; float r = want*max(1., mn/max(px, .001));
    cr = sh > 2.5 ? .55 : sh > 1.5 ? .3 : .2; c = iC*on*(px < mn ? mix(.55, 1., px/mn) : 1.); if (iD.x < .02) r = 0.;
    v.xy += q*r; gl_Position = projectionMatrix*v;
  }`,
  fragmentShader: `varying vec2 q; varying vec3 c; varying float sh, cr;
  void main(){
    float d = length(q); if (d > 1.) discard; float e = d, w = max(fwidth(d), .04);
    if (sh > 2.5){ float a = atan(q.x, q.y), s = 3.14159/5.; a = abs(mod(a + s, 2.*s) - s); e = d*(cos(a) + sin(a)*1.55); }
    if (sh > .5 && sh < 1.5) e = length(q*vec2(1.15, .82) + vec2(0., .02));
    float core = smoothstep(cr + w, cr - w, e), halo = pow(1. - d, 3.2)*.5;
    vec3 hot = mix(c, vec3(1.)*max(c.r, max(c.g, c.b)), sh > 1.5 && sh < 2.5 ? .42 : .55*smoothstep(cr, 0., e));
    gl_FragColor = vec4(hot*core + c*halo, 1.);
  }`
})
const bulbMesh = new THREE.Mesh(bulbG, bulbM); bulbMesh.frustumCulled = false; bulbMesh.renderOrder = 4; scene.add(bulbMesh)
const wireG = new THREE.BufferGeometry(), wP = new THREE.BufferAttribute(new Float32Array(MAXB*6), 3); wP.setUsage(THREE.DynamicDrawUsage)
wireG.setAttribute('position', wP)
const wire = new THREE.LineSegments(wireG, new THREE.LineBasicMaterial({color: '#0c1512', transparent: true, opacity: .8})); wire.frustumCulled = false; scene.add(wire)

const ringG = new THREE.InstancedBufferGeometry(); ringG.setAttribute('position', splatG.attributes.position)
const rP = inst(ringG, 'iP', 4, 200)
const rings = new THREE.Mesh(ringG, new THREE.ShaderMaterial({
  uniforms: {uTime, k: snow.material.uniforms.k, pxr: bulbM.uniforms.pxr}, transparent: true, depthWrite: false, depthTest: false,
  vertexShader: `attribute vec4 iP; uniform float uTime, k, pxr; varying vec2 q; varying float r; void main(){ q = position.xy; vec4 v = viewMatrix*vec4(iP.xyz, 1.); r = iP.w*(1. + .1*sin(uTime*3.)); r = max(r, 11.*pxr*-v.z/k); v.xy += q*r; r *= k/-v.z/pxr; gl_Position = projectionMatrix*v; }`,
  fragmentShader: `varying vec2 q; varying float r; void main(){ float d = length(q), w = 2./r; float a = smoothstep(1., 1. - w*.5, d)*smoothstep(1. - w*1.6, 1. - w, d); gl_FragColor = vec4(1., .95, .82, a*.85); }`
})); rings.frustumCulled = false; rings.renderOrder = 7; scene.add(rings); ringG.instanceCount = 0

// ---- how far forward each house reaches, on a one foot grid: strings lie on it, chimneys and peaks come from it
const GX = 1280, GY = 56, depth = new Float32Array(GX*GY).fill(-99), spots = []
const addSpot = (p, h, kind) => spots.push({x: p.x, y: p.y, z: p.z, h, kind})
function front(h, g){
  let P = g.attributes.position.array, I = g.index.array
  for (let t = 0; t < I.length; t += 3){
    let [a, b, c] = [I[t]*3, I[t + 1]*3, I[t + 2]*3], n = Math.ceil(Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1]))*1.5) || 1
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++){
      let u = i/n, v = j/n, w = 1 - u - v, x = Math.floor(P[a]*w + P[b]*u + P[c]*v + 640), y = Math.floor(P[a + 1]*w + P[b + 1]*u + P[c + 1]*v)
      if (y < 0 || y >= GY || x < 0 || x >= GX) continue
      let k = y*GX + x, z = P[a + 2]*w + P[b + 2]*u + P[c + 2]*v; if (z > depth[k]) depth[k] = z
    }
  }
  let d = houses[h], top = []
  for (let x = Math.floor(d.x0 + 640); x <= d.x1 + 640; x++){ let y = GY - 1; while (y > 0 && depth[y*GX + x] < -45) y--; top.push([x, y]) }
  let peak = top.reduce((a, b) => b[1] > a[1] ? b : a)
  let near = -9
  top.forEach(([x, y], i) => {
    let chimney = y > 14 && [-4, 4].every(k => !top[i + k] || top[i + k][1] < y - 2)
    if ((chimney || x == peak[0]) && x - near > 3) near = x, addSpot({x: x - 639.5, y: y + .8, z: depth[y*GX + x] + .2}, h, 'chimney')
  })
}
for (let r of runs){
  let hs = r.hooks.filter(d => d.front)
  if (r.name == 'gutter' || r.name == 'gable') hs.forEach((d, i) => { if (d.p.y > 9 && i % 2 == 0) addSpot(d.p, r.h, r.name) })
  if (r.name == 'tree' && hs.length){ let d = hs.reduce((a, b) => b.p.y > a.p.y ? b : a); if (d.p.y > 9 && d.p.z > -25) addSpot(d.p, r.h, 'tree') }
  if (r.name == 'evergreen'){ let d = hs.at(-1); if (d?.p.y > 9 && d.p.z > -25) addSpot(d.p, r.h, 'tree') }
  if (r.name == 'lamp post') addSpot({x: r.hooks[0].p.x, y: r.hooks.at(-1).p.y + 2, z: r.hooks[0].p.z}, r.h, 'lamp')
}

// ---- short sounds
let ac, out, muted = false
try { muted = !!localStorage['christmas-swing-mute'] } catch (e){}
function wakeSound(){ if (!ac){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; ac = new A; out = ac.createGain(); out.gain.value = .35; out.connect(ac.destination) } if (ac.state != 'running') ac.resume() }
function beep(f0, f1, dur, vol = .5, type = 'triangle', at = 0){
  if (!ac || muted) return
  let o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.001, t + dur)
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .02)
}

// ---- strings: chains of points pulled down by gravity, pinned at one end or both
const GRAV = 32.2, STEP = 1/180, SEG = 22
let ropes = [], cur = null, runNo = 0, still = true
function makeRope(a, x, y){
  let r = {a, b: null, n: SEG, L: 0, p: new Float32Array(SEG*3), q: new Float32Array(SEG*3), born: uTime.value, run: runNo, pal: [2, 0, 5, 4, 3][runNo % 5], age: 0, awake: true}
  let dx = x - a.x, dy = y - a.y, L = Math.hypot(dx, dy)
  for (let i = 0; i < SEG; i++){ let u = i/(SEG - 1), w = Math.sin(u*Math.PI*3)*1.3*(1 - u); r.p.set([a.x + dx*u - dy/L*w, a.y + dy*u + dx/L*w, a.z + (pl.z - a.z)*u], i*3) }
  r.q.set(r.p); return r
}
function stepRope(r, dt){
  let {p, q, n} = r, seg = r.L/(n - 1), g = GRAV*dt*dt, keep = r.b ? .982 : .995
  r.age += dt
  for (let i = 3; i < n*3; i += 3) for (let k = 0; k < 3; k++){ let v = (p[i + k] - q[i + k])*keep; q[i + k] = p[i + k]; p[i + k] += v - (k == 1 ? g : 0) }
  let pin = (i, x, y, z) => { p[i*3] = x; p[i*3 + 1] = y; p[i*3 + 2] = z }, end = r == cur ? 1 : r.b ? 2 : 0, ex, ey, ez
  if (end == 1) ex = hand.x, ey = hand.y, ez = hand.z
  if (end == 2){ let u = Math.min(1, r.fly += dt*9); ex = r.from[0] + (r.b.x - r.from[0])*u; ey = r.from[1] + (r.b.y - r.from[1])*u; ez = r.from[2] + (r.b.z - r.from[2])*u }
  // the held end takes up slack as it shortens
  if (r == cur && end) for (let i = 1, f = Math.min(1, dt*6); i < n - 1; i++){ let u = i/(n - 1), k = i*3, x = (r.a.x + (ex - r.a.x)*u - p[k])*f, y = (r.a.y + (ey - r.a.y)*u - p[k + 1])*f; p[k] += x; q[k] += x; p[k + 1] += y; q[k + 1] += y }
  for (let it = 0; it < 14; it++){
    pin(0, r.a.x, r.a.y, r.a.z); if (end) pin(n - 1, ex, ey, ez)
    for (let i = 0; i < n - 1; i++){
      let a = i*3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], d = Math.sqrt(x*x + y*y + z*z) || 1e-6; if (d < seg) continue
      let wa = i == 0 ? 0 : 1, wb = end && i == n - 2 ? 0 : 1; if (!(wa + wb)) continue
      let f = (d - seg)/d/(wa + wb); x *= f; y *= f; z *= f
      p[a] += x*wa; p[a + 1] += y*wa; p[a + 2] += z*wa; p[b] -= x*wb; p[b + 1] -= y*wb; p[b + 2] -= z*wb
    }
  }
  pin(0, r.a.x, r.a.y, r.a.z); if (end) pin(n - 1, ex, ey, ez)
  if (r != cur || pl.state == 'dead') for (let i = 1; i < n - (end ? 1 : 0); i++){
    let k = i*3, gx = Math.floor(p[k] + 640), gy = Math.floor(p[k + 1]), d = gy >= 0 && gy < GY && gx >= 0 && gx < GX ? depth[gy*GX + gx] + .3 : -99
    if (p[k + 2] < d){ p[k + 2] = q[k + 2] = Math.min(d, p[k + 2] + 30*dt); q[k] += (p[k] - q[k])*.3 }
    let gr = groundAt(p[k]) + .2; if (p[k + 1] < gr) p[k + 1] = q[k + 1] = gr, q[k] = p[k]
  }
  if (r != cur && r.age > 7) r.awake = false, still = false
}
const PZ = 15, GRIP = 2.9, hand = {x: 0, y: 0, z: PZ}, groundLine = Float32Array.from({length: 1281}, (_, i) => groundY(i - 640, PZ)), groundAt = x => groundLine[clamp(Math.round(x + 640), 0, 1280)]

// ---- the swinger
const X0 = -520, X1 = 586, REACH = 33, HOLD = 4.2
let holding = false, line = null, cool = 0, feet = 0, strung = 0, far = 0, best = 0, deadAt = 0, simT = 0, lost = 0
try { best = +localStorage['christmas-swing-best'] || 0 } catch (e){}
const visited = new Set
function reset(){
  // on the porch roof, by its left corner
  let e = runs.filter(d => d.h == START && d.name == 'gutter').flatMap(d => d.hooks).filter(d => d.p.y > 8 && d.p.y < 15).reduce((a, b) => b.p.x < a.p.x ? b : a).p
  Object.assign(pl, {x: e.x + 2.6, y: e.y + 3.3, z: e.z - .6, vx: 0, vy: 0, dir: 1, a: 0, state: 'wait'}); far = pl.x; setHand()
  line = null; cur = null; feet = strung = 0; cool = 0; if (ropes.length > 70) ropes.splice(0, ropes.length - 70), still = false
}
// the catch: ahead and above, near forty five degrees, high enough to swing under
function aim(){
  let hit = null, low = 1e9
  for (let s of spots){
    if (line && s == line.s || s == pl.last) continue
    let dx = (s.x - pl.x)*pl.dir, dy = s.y - pl.y, d = Math.hypot(dx, dy); if (d > REACH || d < 6 || dy < 3 || dx < 1) continue
    let room = s.y - groundAt(s.x), c = Math.abs(Math.atan2(dy, dx) - .85)*14 + Math.abs(d - 19)*.5 + Math.max(0, 19 - room)*1.3 + (s.kind == 'chimney' ? -3 : 0)
    if (s == target) c -= 2.5
    if (c < low) low = c, hit = s
  }
  return hit
}
let target = null
function grab(s){
  let dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy), sp = Math.hypot(pl.vx, pl.vy)
  // the swing keeps most of the speed you arrive with
  let tx = -dy/d, ty = dx/d, vt = pl.vx*tx + pl.vy*ty; if (tx*pl.dir < 0) tx = -tx, ty = -ty, vt = -vt
  vt = Math.max(vt, sp*.86); pl.vx = tx*vt; pl.vy = ty*vt
  let room = s.y - groundAt(s.x) - 4.2
  line = {s, L: d, want: Math.max(5, Math.min(d*.86, room)), t: 0}; pl.state = 'swing'; pl.last = s
  if (cur){
    let r = cur; r.b = s; r.fly = 0; r.from = [hand.x, hand.y, hand.z]; r.age = 0
    let D = Math.hypot(s.x - r.a.x, s.y - r.a.y, s.z - r.a.z); r.L = D*1.06 + .4; strung += r.L; r.done = true
  }
  cur = makeRope(s, hand.x, hand.y); cur.L = d; ropes.push(cur)
  let f = 190*Math.pow(2, Math.round(clamp(s.y, 8, 44)/3)/12*1.5); beep(f, f*1.02, .16, .55); beep(f*3, f*2, .05, .2, 'square')
  if (!visited.has(s.h)){ visited.add(s.h); bornReal.set(s.h, uTime.value); still = false; beep(330, 332, .09, .3, 'square', .07); beep(495, 497, .16, .3, 'square', .14) }
}
const bornReal = new Map
function letGo(snap){
  line = null; pl.state = 'fly'; cool = .09
  if (snap){ beep(500, 90, .2, .5, 'sawtooth'); return }
  let sp = Math.hypot(pl.vx, pl.vy); if (pl.vx*pl.dir > 0 && sp < 45) pl.vy += 2.5 // a pull on the way out
  beep(300 + sp*5, 480 + sp*9, .09, .28)
}
function down(){
  if (holding) return; holding = true; wakeSound()
  if (pl.state == 'dead'){ if (simT - deadAt < .35) return; reset() }
  if (pl.state == 'wait'){ runNo++; pl.last = null; pl.state = 'fly'; pl.vx = 15; pl.vy = 10; cool = .12; beep(110, 70, .08, .5) }
}
function up(){ if (!holding) return; holding = false; if (line) letGo() }
function die(){
  pl.state = 'dead'; deadAt = simT; line = null; beep(110, 34, .22, .9)
  if (cur){ cur.age = 0; cur.L = Math.min(cur.L, 24); cur = null }
  let s = Math.round(feet + strung); lost = s - best; if (s > best){ best = s; try { localStorage['christmas-swing-best'] = s } catch (e){} }
}
function step(dt){
  simT += dt; cool -= dt
  if (pl.state == 'fly' || pl.state == 'swing'){
    target = aim()
    if (holding && !line && cool < 0 && target) grab(target)
    pl.vy -= GRAV*dt
    if (line){
      line.t += dt; if (line.t > HOLD) letGo(true)
    }
    if (line){
      let {s} = line, dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy), tx = -dy/d, ty = dx/d, vt = pl.vx*tx + pl.vy*ty
      // legs pumping, the way you do on a swing
      if (vt*pl.dir > 0 && dy < 0 && Math.abs(vt) < 38) pl.vx += tx*pl.dir*8*dt, pl.vy += ty*pl.dir*8*dt
      if (line.L > line.want) line.L = Math.max(line.want, line.L - 11*dt)
    }
    pl.x += pl.vx*dt; pl.y += pl.vy*dt; pl.z += (PZ - pl.z)*Math.min(1, dt*3)
    if (line){
      let {s, L} = line, dx = pl.x - s.x, dy = pl.y - s.y, d = Math.hypot(dx, dy)
      if (d > L){ dx /= d; dy /= d; pl.x = s.x + dx*L; pl.y = s.y + dy*L; let vr = pl.vx*dx + pl.vy*dy; if (vr > 0) pl.vx -= dx*vr, pl.vy -= dy*vr }
      cur.L = Math.max(L, d) - GRIP + .1
    } else {
      pl.vx *= 1 - .05*dt
      if (cur) cur.L = Math.hypot(hand.x - cur.a.x, hand.y - cur.a.y, hand.z - cur.a.z)*1.05 + .3
    }
    // the ends of the block turn you round
    if (pl.x > X1 && pl.dir > 0 || pl.x < X0 && pl.dir < 0){ if (line) letGo(); pl.dir *= -1; pl.vx = pl.dir*Math.max(30, Math.abs(pl.vx)); pl.vy = Math.max(pl.vy, 24); far = pl.x; pl.last = null; beep(200, 600, .2, .5) }
    let go = (pl.x - far)*pl.dir; if (go > 0) feet += go, far = pl.x
    if (pl.y < groundAt(pl.x) + 2.7) die()
  } else if (pl.state == 'dead'){
    // tumbles to a stop in the snow
    let low = groundAt(pl.x) + .75; pl.vy -= GRAV*dt; pl.y += pl.vy*dt; pl.x += pl.vx*dt; if (pl.y < low) pl.y = low, pl.vy = 0, pl.vx *= Math.exp(-dt*5)
  }
  pose(dt)
  for (let r of ropes) if (r.awake) stepRope(r, dt)
}

// ---- drawing
const on = new Float32Array(32).fill(.2)
let base = null
function layout(){
  let P = bP.array, Q = bC.array, D = bD.array, W = wP.array, A = sP.array, B = sC.array, E = sD.array, nb = 0, nw = 0, ns = 0
  let bulb = (x, y, z, c, s, i, pat, born, dim = 1) => { if (nb >= MAXB) return; let a = nb*3, b = nb*4; P[a] = x; P[a + 1] = y; P[a + 2] = z; Q[a] = c.r*dim; Q[a + 1] = c.g*dim; Q[a + 2] = c.b*dim; D[b] = s; D[b + 1] = i; D[b + 2] = pat; D[b + 3] = born; nb++ }
  let splat = (x, y, z, c, pow, r, i, pat, born) => { if (ns >= MAXS) return; let a = ns*3, b = ns*4; A[a] = x; A[a + 1] = y; A[a + 2] = z; B[a] = c.r*pow; B[a + 1] = c.g*pow; B[a + 2] = c.b*pow; E[b] = r; E[b + 1] = i; E[b + 2] = pat; E[b + 3] = born; ns++ }
  let rope = r => {
    let {p, n} = r, cols = PCOL[r.pal], since = 1, k = 0, need = .5, old = r.run < runNo, warn = r == cur && line && line.t > HOLD - 1.2 && Math.sin(simT*45) > 0, dim = warn ? .15 : old ? .7 : 1
    for (let i = 0; i < n - 1; i++){
      let a = i*3, b = a + 3, x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2], L = Math.hypot(x, y, z)
      if (nw < MAXB) W.set([p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2]], nw++*6)
      while (need < L){
        let u = need/L, c = cols[k % cols.length], X = p[a] + x*u, Y = p[a + 1] + y*u, Z = p[a + 2] + z*u; need += 1.05
        bulb(X, Y - .1, Z, c, .8, k, 8, r.born + k*.004, dim); if (k % 2 == 0) splat(X, Y, Z + .2, c, .8*dim, 6.5, k, 0, r.born); k++
      }
      need -= L
    }
  }
  if (!still || !base){
    for (let l of lights) if (l.h < 0) splat(l.p.x, l.p.y, l.p.z, l.col, l.power, l.r, 0, 0, -100)
    for (let h of visited){
      for (let l of lights) if (l.h == h) splat(l.p.x, l.p.y, l.p.z, l.col, l.power, l.r, 0, 0, bornReal.get(h))
      let q = real[h], cols = q.col ||= q.c.map(c => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace)), n = q.i.length, t0 = bornReal.get(h)
      for (let k = 0; k < n; k++){ let x = q.p[k*3]/20, y = q.p[k*3 + 1]/20, z = q.p[k*3 + 2]/20, c = cols[q.i[k]], t = t0 + k/n*.8; bulb(x, y, z + .15, c, clamp(.38 + q.s[k]*9, .45, 1.6), k, 0, t); if (k % 5 == 2) splat(x, y, z + .3, c, .5, 6, k, 0, t) }
    }
    for (let r of ropes) if (!r.awake) rope(r)
    base = {nb, nw, ns}; still = true
    for (let [a, n] of [[bP, nb*3], [bC, nb*3], [bD, nb*4], [wP, nw*6], [sP, ns*3], [sC, ns*3], [sD, ns*4]]) a.all = n
  }
  ({nb, nw, ns} = base)
  for (let r of ropes) if (r.awake) rope(r)
  bulbG.instanceCount = nb; wireG.setDrawRange(0, nw*2); splatG.instanceCount = ns
  for (let [a, n, f] of [[bP, nb*3, base.nb*3], [bC, nb*3, base.nb*3], [bD, nb*4, base.nb*4], [wP, nw*6, base.nw*6], [sP, ns*3, base.ns*3], [sC, ns*3, base.ns*3], [sD, ns*4, base.ns*4]]){ let from = a.all ? 0 : f; a.all = 0; a.clearUpdateRanges(); a.addUpdateRange(from, n - from); a.needsUpdate = true }
}
// ---- the person: true size, joints worked out from how the body is moving, limbs drawn between them
const J = {a: 0, va: 0, leg: 0, vl: 0, kn: .3}
function setHand(){
  if (line){ let dx = line.s.x - pl.x, dy = line.s.y - pl.y, d = Math.hypot(dx, dy) || 1; hand.x = pl.x + dx/d*GRIP; hand.y = pl.y + dy/d*GRIP }
  else if (pl.state == 'fly') hand.x = pl.x - pl.dir*Math.cos(J.a)*.9 - Math.sin(J.a)*1.7, hand.y = pl.y + 1.5
  else hand.x = pl.x + pl.dir*.5, hand.y = pl.y + .1
  hand.z = pl.z + .4
}
function pose(dt){
  // lean and legs are on springs, so they trail the swing and overshoot a little
  let want = line ? Math.atan2(pl.x - line.s.x, line.s.y - pl.y) : pl.state == 'fly' ? clamp(-pl.vx*.012, -.5, .5) : pl.state == 'dead' ? -pl.dir*1.5 : 0, k = pl.state == 'dead' ? 60 : 110
  J.va += ((want - J.a)*k - J.va*15)*dt; J.a += J.va*dt
  let w = pl.state == 'wait' ? 0 : pl.state == 'dead' ? .25 : line ? pl.dir*(pl.vx*pl.dir > 0 && pl.vy < 0 ? -.35 : .75) : pl.dir*.45
  J.vl += ((w - J.leg)*45 - J.vl*9)*dt; J.leg += J.vl*dt
  let kn = pl.state == 'wait' ? .06 : pl.state == 'dead' ? .5 : line ? (pl.vy < 0 ? .9 : .25) : .8; J.kn += (kn - J.kn)*Math.min(1, dt*7); setHand()
}
const guy = new THREE.Group, limbs = {}
{
  let coat = new THREE.Color('#8d7a60'), jean = new THREE.Color('#474d58'), boot = new THREE.Color('#3a2a1e'), skin = new THREE.Color('#b98266'), hat = new THREE.Color('#5e3634'), glove = new THREE.Color('#1b1b1e')
  let add = (name, f) => { let g = new Geo(0); f(g); let m = limbs[name] = new THREE.Mesh(g.done(), mat); guy.add(m) }
  // each limb runs from 0 up to its length
  add('torso', g => { g.ball(V(0, 1, 0), V(.42, 1.2, .62), coat, 0, 16, d => d.y < 0 ? 1 + .1*d.y : 1); g.ball(V(0, .12, 0), V(.4, .42, .52), jean, 0, 14); g.ball(V(-.02, 2.02, 0), V(.27, .2, .3), coat, 0, 10) })
  add('head', g => { g.ball(V(.03, .33, 0), V(.32, .41, .27), skin, 0, 14); g.ball(V(-.02, .5, 0), V(.36, .33, .31), hat, 0, 14); g.ball(V(.35, .28, 0), V(.07, .09, .06), skin, 0, 6) })
  for (let s of 'LR'){
    add('thigh' + s, g => g.tube(V(0, 0, 0), V(0, 1.45, 0), .31, .23, jean, 0, 10)); add('shin' + s, g => { g.ball(V(0, 0, 0), V(.23, .23, .23), jean, 0, 8); g.tube(V(0, 0, 0), V(0, 1.35, 0), .23, .17, jean, 0, 10) })
    add('foot' + s, g => { g.ball(V(.2, .1, 0), V(.45, .17, .18), boot, 0, 10); g.tube(V(0, -.35, 0), V(0, .1, 0), .2, .2, boot, 0, 8) })
    add('upper' + s, g => { g.ball(V(0, 0, 0), V(.25, .25, .25), coat, 0, 8); g.tube(V(0, 0, 0), V(0, 1.05, 0), .23, .18, coat, 0, 9) }); add('fore' + s, g => { g.ball(V(0, 0, 0), V(.18, .18, .18), coat, 0, 8); g.tube(V(0, 0, 0), V(0, .9, 0), .18, .13, coat, 0, 9); g.ball(V(0, 1, 0), V(.13, .18, .15), glove, 0, 8) })
  }
  scene.add(guy)
}
function drawGuy(){
  let {a, leg, kn} = J, d = pl.dir, ux = -Math.sin(a), uy = Math.cos(a), hx = pl.x - ux*.55, hy = pl.y - uy*.55, sx = hx + ux*1.75, sy = hy + uy*1.75
  let lay = (n, x, y, z, ang) => { let m = limbs[n]; m.position.set(x, y, z); m.rotation.z = ang*d; m.scale.x = 1 }
  // the whole figure is built facing right and mirrored
  let X = x => (x - pl.x)*d; guy.position.set(pl.x, 0, 0); guy.scale.set(d, 1, 1); guy.updateMatrix()
  lay('torso', X(hx), hy, pl.z, a); lay('head', X(sx + ux*.42), sy + uy*.42, pl.z, a*.6)
  for (let [s, o] of [['L', -1], ['R', 1]]){
    let th = a + leg*(o < 0 ? 1 : .72) + (pl.state == 'fly' ? o*.3 : pl.state == 'wait' ? o*.12 : 0), z = pl.z + o*.24, kx = hx + Math.sin(th)*1.45, ky = hy - Math.cos(th)*1.45, sh = th - d*kn*(o < 0 ? 1 : 1.2), fx = kx + Math.sin(sh)*1.35, fy = ky - Math.cos(sh)*1.35
    lay('thigh' + s, X(hx), hy, z, th + Math.PI); lay('shin' + s, X(kx), ky, z, sh + Math.PI); lay('foot' + s, X(fx), fy, z, sh*.8)
    // arms: two bone reach for the wire, or out for balance
    let tx = hand.x, ty = hand.y - (o < 0 && line ? .3 : 0)
    if (o < 0 && !line) pl.state == 'fly' ? (tx = sx + d*1.7, ty = sy + .7) : pl.state == 'dead' ? (tx = sx + d*1.5, ty = sy - .1) : (tx = sx - d*.2, ty = sy - 1.8)
    let D = clamp(Math.hypot(tx - sx, ty - sy), .3, 1.98), q = Math.atan2(ty - sy, tx - sx), b = Math.acos(clamp((1.05*1.05 + D*D - 1)/(2*1.05*D), -1, 1))*-d, e = q + b, ex = sx + Math.cos(e)*1.05, ey = sy + Math.sin(e)*1.05, f = Math.atan2(ty - ey, tx - ex), az = pl.z + o*.5
    lay('upper' + s, X(sx), sy - .1, az, e - Math.PI/2); lay('fore' + s, X(ex), ey - .1, az, f - Math.PI/2)
  }
}
let W = 1, H = 1, camX = 0, camY = 0
function resize(){ W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); bulbM.uniforms.pxr.value = dpr; view.w = Math.max(40, 42*W/H) }
function place(dt, t){
  let vh = view.w*H/W, lead = view.w*.2*pl.dir, low = vh/2 - 3 - vh*(H > W ? .16 : 0)
  let wx = pl.x + (pl.state == 'dead' ? 0 : lead + clamp(pl.vx*.1, -5, 5)), wy = Math.max(low, pl.y - vh*.24)
  let k = 1 - Math.exp(-dt*5); if (Math.abs(wx - view.x) > 150) view.x = wx; view.x += (wx - view.x)*k; view.y += (wy - view.y)*k
  let D = vh/2/Math.tan(14*Math.PI/180), ey = 10 + D*.05, shift = (view.y - ey)/(vh/2)
  let mx = Math.round(view.x/75)*75; uX.value = Math.round(view.x/25)*25 - XW/2
  if (moon.target.position.x != mx){ moon.target.position.x = mx; moon.position.x = mx - 70; moon.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true }
  cam.aspect = W/H; cam.position.set(view.x, ey, PZ + D); cam.lookAt(view.x, ey, 0); cam.near = 8; cam.updateProjectionMatrix()
  cam.projectionMatrix.elements[9] = shift; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld()
  let U = snow.material.uniforms; U.k.value = H*dpr*.5*cam.projectionMatrix.elements[5]; U.box.value.set(view.w*1.35 + 10, Math.max(50, vh*1.2), 60); U.mid.value.set(view.x, view.y, 30)
  sky.position.x = cam.position.x*.94; sky.material.uniforms.asp.value = W/H
}
const icon = v => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>${v ? '<path d="M16.5 9.5l5 5M21.5 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>'}</svg>`
$('#snd').innerHTML = icon(muted); $('#snd').onclick = e => { muted = !muted; try { localStorage['christmas-swing-mute'] = muted ? 1 : '' } catch (e){} $('#snd').innerHTML = icon(muted); e.currentTarget.blur() }
canvas.addEventListener('pointerdown', e => { e.preventDefault(); down() }); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', up)
addEventListener('keydown', e => { if (e.code != 'Space' && e.code != 'ArrowUp') return; e.preventDefault(); if (!e.repeat) down() }); addEventListener('keyup', e => { if (e.code == 'Space' || e.code == 'ArrowUp') up() })
addEventListener('contextmenu', e => e.preventDefault()); addEventListener('resize', resize)
const text = {}, set = (id, v) => { if (text[id] !== v) $('#' + id).textContent = text[id] = v }

let last = performance.now(), acc = 0, ms = 0, msN = 0, slow = 0, frames = 0
function frame(now){
  requestAnimationFrame(frame)
  let raw = (now - last)/1000, dt = Math.min(.05, raw); last = now; uTime.value += dt
  if (raw < .5 && dpr > 1.2){ frames++; slow += raw > .03; if (frames > 90){ if (slow > 50) dpr = Math.max(1.2, dpr*.75), resize(); frames = slow = 0 } }
  let t0 = performance.now(); acc += dt; while (acc > STEP) step(STEP), acc -= STEP; ms += performance.now() - t0; msN++
  for (let i = 0; i < N; i++) on[i] += ((visited.has(i) ? 1 : .2) - on[i])*Math.min(1, dt*8); uOn.value.set(on)
  drawGuy()
  place(dt, uTime.value); layout()
  let n = 0; if (target && !line && (pl.state == 'fly')) rP.array.set([target.x, target.y, target.z, .5], 0), n = 1; ringG.instanceCount = n; rP.needsUpdate = true
  let sc = Math.round(feet + strung); set('ft', Math.round(feet)); set('lt', Math.round(strung)); set('sc', sc); set('bs', Math.max(best, sc))
  set('say', pl.state == 'wait' ? 'Hold to throw a string and swing\nLet go to jump' : pl.state == 'dead' ? (lost > 0 ? 'New best' : 'Down') + '\nPress to go again' : '')
  splatM.uniforms.ground.value = 0; renderer.setRenderTarget(frontRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(splatScene, flat)
  splatM.uniforms.ground.value = 1; renderer.setRenderTarget(groundRT); renderer.clear(); renderer.render(splatScene, flat); renderer.setRenderTarget(null)
  renderer.render(scene, cam)
}
resize(); reset(); view.x = pl.x + view.w*.2; for (let i = 0; i < 4; i++) fetchHouses(); requestAnimationFrame(frame)
window.__swing = {pl, spots, step, STEP, down, up, reset, view, get target(){ return target }, get line(){ return line }, get ready(){ return ready }, get score(){ return [Math.round(feet), Math.round(strung)] }, get ropes(){ return ropes }, get ms(){ let v = ms/msN; ms = msN = 0; return v }, N}
