import * as THREE from './three.module.min.js'
import {loadStreet, plantStreet, loadHouse, loadFar, hooks, runs, slots, lights, houses, real, groundY} from './street.js?5'
import {itemGeo, KINDS} from './items.js?5'
import {sound} from './sound.js?4'

// which side of the street: a link says, else the one looked at last
const KEY = 'christmas-lights-2'
let SIDE = 'e'
try { SIDE = localStorage[KEY + '-from'] == 'w' ? 'w' : 'e' } catch (e){}
{ let h = location.hash.slice(1); if (/^[ew]\./.test(h)) SIDE = h[0] }
const {mask} = await loadStreet(SIDE), N = houses.length, X1 = 590
// turning around keeps your spot on the block: x runs the other way on the other side
let at = null
try { at = sessionStorage[KEY + '-at']; delete sessionStorage[KEY + '-at'] } catch (e){}
const AT = at ? +at : SIDE == 'e' ? houses[19].x : -243.5
const START = houses.map((d, i) => i).filter(i => runs.some(r => r.h == i && r.name == 'gutter') && slots.some(d => d.h == i && (d.type == 'door' || d.type == 'win'))).reduce((a, b) => Math.abs(houses[a].x - AT) <= Math.abs(houses[b].x - AT) ? a : b)

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x))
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
    let i = [...waiting].reduce((a, b) => Math.abs(houses[a].x - view.x) < Math.abs(houses[b].x - view.x) ? a : b); waiting.delete(i)
    try { put(await loadHouse(i)); renderer.shadowMap.needsUpdate = true; ready++ } catch (e){ console.warn(e) }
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

// ---- hook markers
const dotG = new THREE.BufferGeometry()
dotG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(hooks.flatMap(d => d.front ? [d.p.x, d.p.y, d.p.z + .1] : [0, -99, 0])), 3))
const dotH = new THREE.BufferAttribute(new Float32Array(hooks.length), 1); dotG.setAttribute('h', dotH)
hooks.forEach((d, i) => d.i = i)
const dots = new THREE.Points(dotG, new THREE.ShaderMaterial({
  uniforms: {pxr: bulbM.uniforms.pxr, a: {value: 0}, m: {value: new THREE.Vector2(9, 9)}, asp: {value: 1}}, transparent: true, depthWrite: false,
  vertexShader: `attribute float h; uniform float pxr, a, asp; uniform vec2 m; varying float o; void main(){ vec4 v = modelViewMatrix*vec4(position, 1.); v.xyz *= .995; gl_Position = projectionMatrix*v;
    float d = length((gl_Position.xy/gl_Position.w - m)*vec2(asp, 1.)); o = a*max(h, .75*smoothstep(.34, .05, d)); gl_PointSize = pxr*(3. + 3.*h); }`,
  fragmentShader: `varying float o; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(1., .95, .82, o*smoothstep(1., .6, d)); }`
}))
dots.frustumCulled = false; dots.renderOrder = 5; scene.add(dots)

const ringG = new THREE.InstancedBufferGeometry(); ringG.setAttribute('position', splatG.attributes.position)
const rP = inst(ringG, 'iP', 4, 200)
const rings = new THREE.Mesh(ringG, new THREE.ShaderMaterial({
  uniforms: {uTime, k: snow.material.uniforms.k, pxr: bulbM.uniforms.pxr}, transparent: true, depthWrite: false, depthTest: false,
  vertexShader: `attribute vec4 iP; uniform float uTime, k, pxr; varying vec2 q; varying float r; void main(){ q = position.xy; vec4 v = viewMatrix*vec4(iP.xyz, 1.); r = iP.w*(1. + .1*sin(uTime*3.)); r = max(r, 11.*pxr*-v.z/k); v.xy += q*r; r *= k/-v.z/pxr; gl_Position = projectionMatrix*v; }`,
  fragmentShader: `varying vec2 q; varying float r; void main(){ float d = length(q), w = 2./r; float a = smoothstep(1., 1. - w*.5, d)*smoothstep(1. - w*1.6, 1. - w, d); gl_FragColor = vec4(1., .95, .82, a*.85); }`
})); rings.frustumCulled = false; rings.renderOrder = 7; scene.add(rings); ringG.instanceCount = 0

// ---- state
const hookById = new Map(hooks.map(d => [d.id, d])), slotById = new Map(slots.map(d => [d.id, d]))
let S = {strings: [], items: [], real: new Set}
let visiting = false, undos = []

function encode(){
  let b = [2], vi = n => { while (n > 127){ b.push(n & 127 | 128); n >>>= 7 } b.push(n) }, zz = n => vi(n < 0 ? -n*2 - 1 : n*2)
  vi(S.strings.length)
  for (let s of S.strings){ b.push(s.t | s.c << 4, s.p | (s.n ? 16 : 0) | (s.loose ? 32 : 0)); vi(s.h.length); let last = 0; for (let h of s.h){ zz(h.id - last); last = h.id } }
  vi(S.items.length)
  for (let d of S.items){ b.push(d.k); if (d.slot != null) vi(d.slot); else zz(Math.round(d.x*4)), zz(Math.round(d.z*4)) }
  vi(S.real.size); for (let h of S.real) b.push(h)
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
function decode(str){
  let b = Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), d => d.charCodeAt(0)), i = 1
  if (b[0] != 2) throw Error('version')
  let vi = () => { let n = 0, s = 0, c; do { if (i >= b.length) throw Error('short'); c = b[i++]; n |= (c & 127) << s; s += 7 } while (c & 128); return n }, zz = () => { let n = vi(); return n & 1 ? -(n + 1)/2 : n/2 }
  let out = {strings: [], items: [], real: new Set}, n = vi()
  for (let k = 0; k < n; k++){
    let a = b[i++], q = b[i++], m = vi(), last = 0, ids = []
    for (let j = 0; j < m; j++) ids.push(last += zz())
    let h = ids.map(d => hookById.get(d)).filter(d => d)
    if (h.length && TYPES[a & 15] && PALS[a >> 4]) out.strings.push(makeString(a & 15, a >> 4, q & 3, h, {n: q & 16 ? 1 : 0, loose: !!(q & 32), born: -100}))
  }
  n = vi()
  for (let k = 0; k < n; k++){
    let kd = b[i++]; if (!KINDS[kd]) throw Error('kind')
    let d = KINDS[kd].on ? {k: kd, slot: vi()} : {k: kd, x: zz()/4, z: zz()/4}
    if (d.slot == null || slotById.has(d.slot)) out.items.push({...d, born: -100})
  }
  n = vi(); for (let k = 0; k < n; k++) if (real[b[i]]) out.real.add(b[i++]); else i++
  return out
}
let saveT
function save(){ if (visiting) return; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage[KEY + SIDE] = encode() } catch (e){} }, 250) }
addEventListener('pagehide', () => { if (!visiting) try { localStorage[KEY + SIDE] = encode() } catch (e){} })
function remember(){ undos.push(encode()); if (undos.length > 60) undos.shift(); syncUI() }

// ---- strings. A span hangs in a parabola whose lowest point is on a spring.
function makeString(t, c, p, h, o = {}){
  let s = {t, c, p, h: [h[0]], spans: [], n: 0, loose: false, ...o}
  for (let i = 1; i < h.length; i++) clip(s, h[i], o.born)
  return s
}
function sagOf(a, b){
  let L = a.p.distanceTo(b.p), k = a.run == b.run && Math.abs(a.j - b.j) <= 2 ? Math.min(a.tight, b.tight) : .13
  return Math.min(3.6, L*k)
}
function clip(s, hook, born = uTime.value){
  let a = s.h.at(-1), sag = sagOf(a, hook)
  s.h.push(hook); s.spans.push({a: a.p, b: hook.p, sag, L: a.p.distanceTo(hook.p), y: born < 0 ? sag : sag*2 + .25, v: 0, z: 0, vz: born < 0 ? 0 : 1.2, born, still: born < 0})
}
function unclipLast(s){ s.h.pop(); s.spans.pop() }

let dirty = true, live = null
const tmp = V(0, 0, 0), on = Float32Array.from({length: 32}, (_, i) => i == START ? 1 : .2), goal = on.slice()
let wakes = 0

function layout(){
  let nb = 0, nw = 0, ns = 0, P = bP.array, Q = bC.array, D = bD.array, W = wP.array
  let bulb = (x, y, z, c, s, i, pat, born) => { if (nb >= MAXB) return; P[nb*3] = x; P[nb*3 + 1] = y; P[nb*3 + 2] = z; Q[nb*3] = c.r; Q[nb*3 + 1] = c.g; Q[nb*3 + 2] = c.b; D[nb*4] = s; D[nb*4 + 1] = i; D[nb*4 + 2] = pat; D[nb*4 + 3] = born; nb++ }
  let line = (x, y, z, X, Y, Z) => { if (nw >= MAXB) return; let k = nw*6; W[k] = x; W[k + 1] = y; W[k + 2] = z; W[k + 3] = X; W[k + 4] = Y; W[k + 5] = Z; nw++ }
  let splat = (x, y, z, c, pow, r, i, pat, born) => { if (ns >= MAXS) return; let A = sP.array, B = sC.array, E = sD.array; A[ns*3] = x; A[ns*3 + 1] = y; A[ns*3 + 2] = z; B[ns*3] = c.r*pow; B[ns*3 + 1] = c.g*pow; B[ns*3 + 2] = c.b*pow; E[ns*4] = r; E[ns*4 + 1] = i; E[ns*4 + 2] = pat; E[ns*4 + 3] = born; ns++ }
  for (let l of lights) splat(l.p.x, l.p.y, l.p.z, l.col, l.power*(l.h < 0 ? 1 : on[l.h]), l.r, 0, 0, -100)

  let all = live ? [...S.strings, live] : S.strings
  for (let s of all){
    let T = TYPES[s.t], cols = PCOL[s.c], shape = (T.shape || 0)*8 + s.p, idx = 0, si = 0, since = 1.1
    let spans = s.spans
    if (s.end) spans = [...spans, s.end]
    if (s.tail) spans = [...spans, ...s.tail]
    for (let e of spans){
      let len = e.L*(1 + 2.6*Math.pow(e.y/Math.max(e.L, .5), 2)), n = Math.max(1, Math.round(len/T.gap)), px = e.a.x, py = e.a.y, pz = e.a.z
      if (e.tail) n = Math.max(2, n)
      for (let j = 0; j < n; j++){
        let u = (j + .5)/n, q = 4*u*(1 - u), x = e.a.x + (e.b.x - e.a.x)*u, y = e.a.y + (e.b.y - e.a.y)*u - q*e.y, z = e.a.z + (e.b.z - e.a.z)*u + q*e.z
        line(px, py, pz, x, y, z); px = x; py = y; pz = z
        let c = cols[idx % cols.length], born = e.born < 0 ? e.born : e.born + j*.02
        if (s.t == 3){
          let k = 2 + (idx*7 + idx*idx*3) % 5
          for (let m = 0; m < k; m++) bulb(x + e.z*.1*m, y - .12 - m*.4, z, c, T.s, idx + m*.4, shape, born)
          line(x, y, z, x + e.z*.1*k, y - .1 - k*.4, z)
        } else bulb(x, y - (s.t ? .16 : .05), z, c, T.s, idx, shape, born)
        since += len/n
        if (since >= 1.9){ splat(x, y - (s.t == 3 ? .7 : 0), z + .2, cols[si++ % cols.length], T.power*1.05, 6.5, idx, s.p, born); since = 0 }
        idx++
      }
      line(px, py, pz, e.b.x, e.b.y, e.b.z)
    }
  }
  for (let h of S.real){
    let q = real[h], cols = q.col ||= q.c.map(c => new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace)), n = q.i.length, born = bornReal.get(h) ?? -100
    for (let k = 0; k < n; k++){
      let x = q.p[k*3]/20, y = q.p[k*3 + 1]/20, z = q.p[k*3 + 2]/20, c = cols[q.i[k]], t = born < 0 ? born : born + k/n*3
      bulb(x, y, z + .15, c, clamp(.38 + q.s[k]*9, .45, 1.6), k, 0, t); if (k % 5 == 2) splat(x, y, z + .3, c, .5, 6, k, 0, t)
    }
  }
  for (let d of S.items){
    let {bulbs} = itemGeo(d.k), m = d.mesh.matrix, k = d.mesh.scale.x, tot = {}
    bulbs.forEach((b, i) => {
      tmp.copy(b.p).applyMatrix4(m); let c = b.col ||= new THREE.Color().setStyle(b.c, THREE.LinearSRGBColorSpace)
      if (b.s > .02) bulb(tmp.x, tmp.y, tmp.z, c, b.s*Math.min(1, k), b.i ?? i, b.pat, d.born)
      if (b.power) splat(tmp.x, tmp.y, tmp.z, c, b.power*.35, 7, i, b.pat, d.born)
      else if (i % 7 == 0) splat(tmp.x, tmp.y, tmp.z, c, .5, 6, i, b.pat == 2 ? 0 : b.pat, d.born)
    })
  }
  bulbG.instanceCount = nb; wireG.setDrawRange(0, nw*2); splatG.instanceCount = ns
  for (let [a, n] of [[bP, nb*3], [bC, nb*3], [bD, nb*4], [wP, nw*6], [sP, ns*3], [sC, ns*3], [sD, ns*4]]){ a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true }
  return {nb, ns}
}

function stepSpans(dt){
  let moving = false, all = live ? [...S.strings, live] : S.strings
  for (let s of all) for (let e of s.spans){
    if (e.still) continue
    let w = 46/(1 + e.L*.12)
    e.v += ((e.sag - e.y)*w - e.v*4.2)*dt; e.y += e.v*dt
    e.vz += (-e.z*w*.6 - e.vz*2)*dt; e.z += e.vz*dt
    if (Math.abs(e.v) + Math.abs(e.sag - e.y) + Math.abs(e.z) + Math.abs(e.vz) < .02) e.y = e.sag, e.z = 0, e.still = true
    moving = true
  }
  return moving
}

// ---- items
function mount(d){
  let {geo} = itemGeo(d.k), m = d.mesh = new THREE.Mesh(geo, mat), slot = d.slot != null && slotById.get(d.slot), name = KINDS[d.k].name
  m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false
  if (slot){
    m.position.copy(slot.p); m.rotation.y = slot.ry; d.scale = 1
    if (name == 'wreath' && slot.type == 'win') d.scale = Math.min(.8, slot.w*.27), m.position.y += slot.hgt*.7, m.position.z += .1
    if (name == 'wreath' && slot.type == 'peak') d.scale = 1.35
    if (name == 'wtree') d.scale = Math.min(slot.hgt*.84/4.6, slot.w*.8/2.5), m.position.y += .06
    if (name == 'candle') m.position.y += .1
    if (name == 'star') d.scale = slot.s || 1, slot.type == 'peak' && (m.position.z += .3)
    if (name == 'bow') d.scale = slot.type == 'door' ? 1.1 : .75
  } else m.position.set(d.x, groundY(d.x, d.z) - .08, d.z), d.scale = 1, m.rotation.y = KINDS[d.k].name == 'deer' ? (d.x*7 % 1 > 0 ? .25 : Math.PI - .25) : -.1
  m.scale.setScalar(d.scale); m.updateMatrix(); scene.add(m)
  return d
}
const unmount = d => scene.remove(d.mesh)
function restore(next){
  S.items.forEach(unmount); live = null; autos.length = 0
  S = next; S.items.forEach(mount); dirty = true; renderer.shadowMap.needsUpdate = true; wake(); tailFix()
}

const houseAt = x => houses.reduce((b, h, i) => Math.abs(h.x - x) < Math.abs(houses[b].x - x) ? i : b, 0)
function wake(){
  let touched = new Set([START, ...S.real])
  for (let s of S.strings) if (!s.loose) touched.add(s.h[0].run.h), touched.add(s.h.at(-1).run.h)
  for (let d of S.items) touched.add(d.slot != null ? slotById.get(d.slot).h : houseAt(d.x))
  for (let i = 0; i < N; i++){ let v = touched.has(i) ? 1 : .2; goal[i] = v }
}

// ---- strings that hang themselves: a tapped edge, or a neighbour joining in
const autos = []
function autoRun(run, style, o = {}){
  let h = o.back ? run.hooks.slice().reverse() : run.hooks, s = makeString(style.t, style.c, style.p, [h[0]], {n: o.n ? 1 : 0})
  S.strings.push(s); autos.push({s, h, i: 1, t: uTime.value, every: clamp(2.2/h.length, .035, .11), o}); dirty = true
  return s
}
function stepAutos(){
  for (let k = autos.length; k--;){
    let a = autos[k]
    if (!S.strings.includes(a.s)){ autos.splice(k, 1); continue }
    while (a.i < a.h.length && uTime.value >= a.t + a.i*a.every){
      clip(a.s, a.h[a.i]); dirty = true
      if (a.i % Math.max(1, Math.round(.15/a.every)) == 0 && !a.o.n) sound.clip(.2)
      a.i++
    }
    if (a.i >= a.h.length){ autos.splice(k, 1); finished(a.s) }
  }
}
const THEMES = [[1, 2, 0], [0, 0, 1], [3, 1, 0], [2, 0, 0], [0, 4, 1], [1, 3, 0], [3, 5, 3]]
let nextJoin = 0, strung = 0
const bornReal = new Map
function finished(s){
  wake(); save(); syncUI()
  if (s.n) return
  strung++; if (strung >= 2) nextJoin = nextJoin || uTime.value + 2.5
}
function neighbours(){
  if (!nextJoin || uTime.value < nextJoin || live) return
  let near = stroll ? stroll.x + stroll.dir*34 : view.x
  nextJoin = stroll ? uTime.value + 2.2 : 0
  let mine = new Set(S.strings.filter(s => !s.n && !s.loose).flatMap(s => [s.h[0].run.h, s.h.at(-1).run.h]))
  // a house nobody has touched puts up what hung on it on Christmas Eve 2026; one that had nothing gets a string or two
  let cand = []
  for (let h = 0; h < N; h++){
    if (mine.has(h) || h == START || S.real.has(h)) continue
    let have = S.strings.filter(s => s.n && s.h[0].run.h == h), dark = real[h].i.length < 12
    if (!dark || have.length < 2) cand.push([Math.abs(houses[h].x - near)/36 + (dark ? .8 : 0), h, have, dark])
  }
  if (!cand.length) return
  cand.sort((a, b) => a[0] - b[0]); let [, h, have, dark] = cand[0]
  if (!dark){ S.real.add(h); bornReal.set(h, uTime.value); dirty = true; wake(); save(); return }
  let used = new Set(have.map(s => s.h[0].run)), run = ['gutter', 'gable', 'rail', 'evergreen', 'bush', 'door', 'window'].map(n => runs.find(r => r.h == h && r.name == n && !used.has(r))).find(d => d); if (!run) return
  let [t, c, p] = THEMES[h % 7]
  autoRun(run, run.name == 'evergreen' ? {t: 1, c: 2, p: 1} : {t: run.name == 'gutter' || run.name == 'gable' ? t : 0, c, p}, {n: 1})
}

// ---- the loose end waiting at the start
function tailFix(){ for (let s of S.strings) if (s.loose){ let p = s.h.at(-1).p; s.tail = Array.from({length: 5}, () => ({a: V(0, 0, 0), b: V(0, 0, 0), L: 1, y: 0, z: 0, born: -100, tail: 1})); s.at = p } }
function swayTails(t){
  let any = false
  for (let s of S.strings) if (s.loose && s.tail){
    any = true; let q = s.at.clone()
    s.tail.forEach((e, i) => { e.a.copy(q); let a = Math.sin(t*1.5 - i*.4)*(.1 + i*.07) + .22; q = q.clone().add(V(Math.sin(a)*1.15, -Math.cos(a)*1.15, .1)); e.b.copy(q); e.L = 1.15 })
    s.tip = q
  }
  return any
}

function firstStreet(){
  let g = runs.filter(r => r.h == START && r.name == 'gutter').sort((a, b) => b.hooks.length - a.hooks.length).find((r, i, all) => r.hooks[0].p.y < 15) || runs.find(r => r.h == START)
  let s = makeString(1, 2, 0, g.hooks.slice(0, 4), {loose: true, born: -100})
  return {strings: [s], items: [{k: 0, slot: slots.find(d => d.h == START && (d.type == 'door' || d.type == 'win')).id, born: -100}], real: new Set}
}

// ---- view
let W = 1, H = 1, view = {x: at ? AT : houses[START].x, y: 14, w: 46, vx: 0}, stroll = null, mixS = 0
const zoomMax = () => Math.max(60, Math.min(170, 75*W/H))
const defaultW = () => Math.max(42, 53*W/H)
const viewH = (w = view.w) => w*H/W
const home = vh => vh*.5 - (Math.min(.3, 150/H)*vh + 2 + vh*.075)
function clampView(){
  view.w = clamp(view.w, 13, zoomMax()); let vh = viewH(), lo = home(vh)
  view.x = clamp(view.x, -X1, X1); view.y = clamp(view.y, lo, Math.max(lo, 38 - vh*.25))
}
function resize(){
  let first = W == 1, r = first ? 1 : view.w/defaultW(); W = innerWidth; H = innerHeight
  view.w = defaultW()*r; if (first) view.y = home(viewH())
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); bulbM.uniforms.pxr.value = dpr; clampView()
}
const PZ = 5
function place(t){
  let s = mixS*mixS*(3 - 2*mixS), vh = viewH(), D = vh/2/Math.tan(14*Math.PI/180), ey = 10 + D*.09
  cam.aspect = W/H; cam.fov = 28 + s*(W < H ? 34 : 20)
  let p = V(view.x, ey, PZ + D), look = V(view.x, ey, 0), shift = (view.y - ey)/(vh/2)
  if (s > 0 && stroll){
    let q = V(stroll.x, 6.2 + .1*Math.sin(t*2.2), 49), yaw = stroll.yaw
    p.lerp(q, s); look.lerp(V(stroll.x + Math.sin(yaw)*40, 11.5, 49 - Math.cos(yaw)*40), s); shift *= 1 - s
  }
  let cx = Math.round((s > .5 ? p.x + (stroll?.dir || 0)*40 : p.x)/25)*25, mx = Math.round(cx/75)*75
  uX.value = cx - XW/2; if (moon.target.position.x != mx){ moon.target.position.x = mx; moon.position.x = mx - 70; moon.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true }
  cam.position.copy(p); cam.lookAt(look); cam.near = Math.max(1, p.z > 60 ? 8 : 1); cam.updateProjectionMatrix()
  cam.projectionMatrix.elements[9] = shift; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld()
  let U = snow.material.uniforms; U.k.value = H*dpr*.5*cam.projectionMatrix.elements[5]
  if (s > .5) U.box.value.set(90, 45, 60), U.mid.value.set(p.x + 10, 18, 25)
  else U.box.value.set(view.w*1.35 + 10, Math.max(50, vh*1.2), 60), U.mid.value.set(view.x, view.y, 30)
  sky.position.x = p.x*.94; sky.material.uniforms.asp.value = W/H; dots.material.uniforms.asp.value = W/H
}
const toScreen = p => { let q = tmp.copy(p).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*H/2] }
function onPlane(x, y, z){ let d = V(x/W*2 - 1, 1 - y/H*2, .5).unproject(cam).sub(cam.position); return cam.position.clone().addScaledVector(d, (z - cam.position.z)/d.z) }
function onGround(x, y){ let d = V(x/W*2 - 1, 1 - y/H*2, .5).unproject(cam).sub(cam.position); if (d.y > -1e-4) return null; return cam.position.clone().addScaledVector(d, (.1 - cam.position.y)/d.y) }

function nearHook(x, y, R, last, stick){
  let best, bd = R
  for (let h of hooks){
    if (!h.front || Math.abs(h.p.x - view.x) > view.w) continue
    if (last && last.tight > .05 && h.tight <= .05) continue  // an edge never strays onto a post or a window frame
    let [a, b] = toScreen(h.p), d = Math.hypot(a - x, b - y)
    if (last) d *= h.run != last.run ? (stick ? 1.9 : 1) : Math.abs(h.j - last.j) <= 1 ? .6 : 1
    if (d < bd) bd = d, best = h
  }
  return best
}
function nearSlot(x, y, R, k){
  let best, bd = R
  for (let s of slots){
    if (!KINDS[k].on.includes(s.type)) continue
    let [a, b] = toScreen(slotAt(s)), d = Math.hypot(a - x, b - y); if (d < bd) bd = d, best = s
  }
  return best
}
const slotAt = s => s.type == 'win' ? s.p.clone().add(V(0, s.hgt*.45, .3)) : s.p

// ---- pointer
let tool = 'lights', style = {t: 1, c: 2, p: 0}, hang = 0, yard = 5, active = 0
const ptrs = new Map(); let g = null, lastMove = -9, hover = null, mouse = [-1, -1]
const reach = e => e.pointerType == 'mouse' ? 24 : 36

canvas.addEventListener('pointerdown', e => {
  sound.start(); active = uTime.value; mouse = [e.clientX, e.clientY]
  if (stroll){ endStroll(); return }
  try { canvas.setPointerCapture(e.pointerId) } catch (_){}
  ptrs.set(e.pointerId, [e.clientX, e.clientY]); view.vx = 0
  if (ptrs.size == 2){ if (live) dropLive(); g = {mode: 'pinch', ...pinch()}; return }
  if (ptrs.size > 2) return
  let x = e.clientX, y = e.clientY; g = {mode: 'pan', x, y, x0: x, y0: y, moved: false, type: e.pointerType, last: performance.now()}
  if (tool == 'lights'){
    let loose = S.strings.find(s => s.loose && s.tip && s.tail.some(d => { let [a, b] = toScreen(d.b); return Math.hypot(a - x, b - y) < reach(e) + 8 }))
    if (loose) g.mode = 'string', g.loose = loose, g.hook = loose.h.at(-1)
    else { let h = nearHook(x, y, reach(e)); if (h) g.mode = 'string', g.hook = h }
  } else if (tool == 'yard' || tool == 'hang'){
    let d = nearItem(x, y, KINDS); if (d && d.slot == null) g.mode = 'carry', g.item = d
  }
})
function pinch(){ let [a, b] = [...ptrs.values()]; return {d: Math.hypot(a[0] - b[0], a[1] - b[1]), cx: (a[0] + b[0])/2, cy: (a[1] + b[1])/2} }
function panBy(dx, dy){ let f = view.w/W; view.x -= dx*f; view.y += dy*f; clampView() }
function zoomAt(x, y, k){
  let f0 = view.w/W, wx = view.x + (x - W/2)*f0, wy = view.y - (y - H/2)*f0
  view.w *= k; clampView(); let f = view.w/W; view.x = wx - (x - W/2)*f; view.y = wy + (y - H/2)*f; clampView()
}

canvas.addEventListener('pointermove', e => {
  mouse = [e.clientX, e.clientY]; lastMove = uTime.value; active = uTime.value
  if (!ptrs.has(e.pointerId)) return
  ptrs.set(e.pointerId, [e.clientX, e.clientY]); if (!g) return
  if (g.mode == 'pinch'){ if (ptrs.size < 2) return; let q = pinch(); panBy(q.cx - g.cx, q.cy - g.cy); zoomAt(q.cx, q.cy, g.d/Math.max(q.d, 10)); Object.assign(g, q); return }
  let x = e.clientX, y = e.clientY
  if (!g.moved && Math.hypot(x - g.x0, y - g.y0) < (g.type == 'mouse' ? 4 : 9)) return
  if (g.mode == 'pan'){
    let dx = x - g.x, now = performance.now(); panBy(g.moved ? dx : 0, g.moved ? y - g.y : 0)
    view.vx = view.vx*.6 + .4*(-dx*view.w/W)/Math.max(.008, (now - g.last)/1000); g.last = now
  } else if (g.mode == 'string'){
    if (!g.moved) beginLive()
    trail(g.x, g.y, x, y)
  } else if (g.mode == 'carry'){
    if (!g.moved) remember()
    let p = onGround(x, y); if (p){ let d = g.item; d.x = clamp(p.x, -X1, X1); d.z = clamp(p.z, 9, 33); d.mesh.position.set(d.x, groundY(d.x, d.z) - .08, d.z); d.mesh.updateMatrix(); dirty = true }
  }
  g.x = x; g.y = y; g.moved = true
})
function beginLive(){
  remember()
  if (g.loose){ S.strings.splice(S.strings.indexOf(g.loose), 1); live = g.loose; live.loose = false; live.tail = null; style = {t: live.t, c: live.c, p: live.p}; syncUI() }
  else live = makeString(style.t, style.c, style.p, [g.hook]), sound.clip()
  live.end = {a: g.hook.p, b: g.hook.p.clone(), L: .1, y: .1, v: 0, z: 0, vz: 0, born: uTime.value - .3}
  hint(false)
}
function trail(x0, y0, x1, y1){
  let n = Math.ceil(Math.hypot(x1 - x0, y1 - y0)/7) || 1, R = clamp(1.15*W/view.w, 11, g.type == 'mouse' ? 22 : 26)
  for (let i = 1; i <= n; i++){
    let x = x0 + (x1 - x0)*i/n, y = y0 + (y1 - y0)*i/n, last = live.h.at(-1), h = nearHook(x, y, R, last, live.h.length > 1 && live.h.at(-2).run == last.run)
    if (!h || h == last) continue
    if (h == live.h.at(-2)) unclipLast(live), sound.unclip()
    else clip(live, h), sound.clip()
    dirty = true
  }
}
function dropLive(){
  let s = live; live = null; if (!s) return
  s.end = null
  if (s.h.length < 2){ undos.pop(); syncUI() } else S.strings.push(s), finished(s)
  dirty = true
}
function up(e){
  if (!ptrs.has(e.pointerId)) return
  ptrs.delete(e.pointerId); sound.start()
  let q = g; if (!q) return
  if (q.mode == 'pinch'){ if (!ptrs.size) g = null; return }
  g = null
  if (live) return dropLive()
  if (q.mode == 'carry' && q.moved){ save(); renderer.shadowMap.needsUpdate = true; wake(); return }
  if (q.moved){ if (performance.now() - q.last > 80) view.vx = 0; return }
  if (e.type == 'pointercancel') return
  tap(q.x0, q.y0, q)
}
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up)
canvas.addEventListener('pointerleave', () => { if (!ptrs.size) mouse = [-1, -1] })

function nearItem(x, y){
  let best, bd = 1e9
  for (let d of S.items){
    let {geo} = itemGeo(d.k); if (!geo.boundingBox) geo.computeBoundingBox()
    let b = geo.boundingBox, [ax, ay] = toScreen(V(b.min.x, b.max.y, 0).applyMatrix4(d.mesh.matrix)), [bx, by] = toScreen(V(b.max.x, b.min.y, 0).applyMatrix4(d.mesh.matrix)), pad = 7
    if (ax > bx) [ax, bx] = [bx, ax]
    if (x < ax - pad || x > bx + pad || y < ay - pad || y > by + pad) continue
    let q = Math.hypot(x - (ax + bx)/2, y - (ay + by)/2); if (q < bd) bd = q, best = d
  }
  return best
}
function nearString(x, y, R){
  let best, bd = R
  for (let s of S.strings) for (let e of s.spans) for (let u of [.15, .5, .85]){
    let k = 4*u*(1 - u), [a, b] = toScreen(V(e.a.x + (e.b.x - e.a.x)*u, e.a.y + (e.b.y - e.a.y)*u - k*e.y, e.a.z + (e.b.z - e.a.z)*u)), d = Math.hypot(a - x, b - y); if (d < bd) bd = d, best = s
  }
  return best
}
function tap(x, y, q){
  if (tool == 'lights'){
    if (q.loose){
      // finish the waiting string along its gutter
      remember(); let s = q.loose, run = s.h[0].run; s.loose = false; s.tail = null; hint(false)
      autos.push({s, h: run.hooks, i: s.h.length, t: uTime.value - s.h.length*.11, every: .11, o: {}}); dirty = true; return
    }
    if (!q.hook) return
    let run = q.hook.run, was = S.strings.find(s => s.h.length >= run.hooks.length*.8 && s.h.every(h => h.run == run))
    if (was){
      if (was.t == style.t && was.c == style.c && was.p == style.p){ was.spans.forEach(e => { e.vz += 2; e.still = false }); sound.clip(); return }
      remember(); Object.assign(was, style, {n: 0}); was.spans.forEach((e, i) => e.born = uTime.value + i*.02); sound.pop(); dirty = true; save(); return
    }
    remember(); hint(false); autoRun(run, style, {back: q.hook.j > run.hooks.length*.6})
  } else if (tool == 'hang'){
    let s = nearSlot(x, y, 46, hang); if (!s) return
    remember(); let solo = [0, 3, 4], same = S.items.filter(d => d.slot == s.id && (d.k == hang || solo.includes(d.k) && solo.includes(hang) || [1, 2].includes(d.k) && [1, 2].includes(hang)))
    let had = same.some(d => d.k == hang); same.forEach(d => { unmount(d); S.items.splice(S.items.indexOf(d), 1) })
    if (had) sound.drop(); else add({k: hang, slot: s.id})
    dirty = true; wake(); save()
  } else if (tool == 'yard'){
    let p = onGround(x, y); if (!p) return
    if (p.z < 5 || p.z > 40) return
    remember(); add({k: yard, x: Math.round(clamp(p.x, -X1, X1)*4)/4, z: Math.round(clamp(p.z, 12.5, 32)*4)/4}); wake(); save()
  } else {
    let R = q.type == 'mouse' ? 16 : 26, d = nearItem(x, y), s = !d && nearString(x, y, R)
    let h = !d && !s && [...S.real].find(h => { let a = real[h].p; for (let k = 0; k < a.length; k += 3){ let [u, v] = toScreen(tmp.set(a[k]/20, a[k + 1]/20, a[k + 2]/20)); if (Math.hypot(u - x, v - y) < R) return true } })
    if (h != null && h !== false){ remember(); S.real.delete(h); sound.drop(); dirty = true; wake(); save(); return }
    if (!d && !s) return
    remember()
    if (d) unmount(d), S.items.splice(S.items.indexOf(d), 1), renderer.shadowMap.needsUpdate = true
    else S.strings.splice(S.strings.indexOf(s), 1)
    sound.drop(); dirty = true; wake(); save(); syncUI()
  }
}
function add(d){ d.born = uTime.value + .12; mount(d); d.grow = uTime.value; S.items.push(d); sound.pop(); dirty = true }

canvas.addEventListener('wheel', e => {
  e.preventDefault(); if (stroll) return endStroll()
  active = uTime.value
  if (e.ctrlKey || Math.abs(e.deltaY) > Math.abs(e.deltaX)) zoomAt(e.clientX, e.clientY, Math.exp(clamp(e.deltaY, -60, 60)*(e.ctrlKey ? .01 : .0022))); else panBy(-e.deltaX, 0)
}, {passive: false})
const keys = {}
addEventListener('keydown', e => {
  if (e.key == 'ArrowLeft' || e.key == 'ArrowRight') keys[e.key] = 1
  if (e.key == 'z') undo()
  if (e.key == 'Escape' && stroll) endStroll()
})
addEventListener('keyup', e => delete keys[e.key]); addEventListener('blur', () => { for (let k in keys) delete keys[k] })
for (let t of ['gesturestart', 'contextmenu', 'dblclick']) document.addEventListener(t, e => e.preventDefault())

function undo(){
  if (!undos.length || live) return
  let next = decode(undos.pop()), has = new Set(next.strings.map(s => s.h[0].run))
  for (let h of S.real) next.real.add(h)
  next.strings.push(...S.strings.filter(s => s.n && !has.has(s.h[0].run)).map(s => makeString(s.t, s.c, s.p, s.h, {n: 1, born: -100})))
  restore(next); sound.drop(); save(); syncUI()
}

// ---- a walk down the street
function startStroll(){ if (S.strings.some(s => !s.loose)) nextJoin = uTime.value + 1.5
  stroll = {x: clamp(view.x, -X1 + 30, X1 - 30), dir: view.x > X1 - 250 ? -1 : 1, yaw: 0, on: true}; view.vx = 0; document.body.classList.add('quiet'); hint(false); sound.start(); sound.play(); syncUI() }
function endStroll(){ if (!stroll?.on) return; nextJoin = 0; stroll.on = false; view.x = stroll.x; clampView(); document.body.classList.remove('quiet'); sound.stop(); syncUI() }

// ---- controls
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'>${d}</svg>`
const I = {
  t: ['<path d="M2 9Q12 17 22 9"/><g fill="currentColor" stroke="none"><circle cx="5" cy="12" r="1.3"/><circle cx="8.5" cy="13.7" r="1.3"/><circle cx="12" cy="14.2" r="1.3"/><circle cx="15.5" cy="13.7" r="1.3"/><circle cx="19" cy="12" r="1.3"/></g>',
    '<path d="M2 6Q12 11 22 6"/><path fill="currentColor" d="M6 9c-2 2-2 5 0 7 2-2 2-5 0-7zM12 10c-2 2-2 5 0 7 2-2 2-5 0-7zM18 9c-2 2-2 5 0 7 2-2 2-5 0-7z"/>',
    '<path d="M2 6Q12 11 22 6"/><circle cx="7" cy="12.5" r="3.4" fill="currentColor"/><circle cx="17" cy="12.5" r="3.4" fill="currentColor"/>',
    '<path d="M2 6H22M5 6v7M9 6v12M13 6v6M17 6v11M20.500 6v5" stroke-dasharray="1.500 2.500"/><path d="M2 6H22"/>',
    '<path d="M2 5Q12 9 22 5"/><path fill="currentColor" d="M12 9l1.600 3.400 3.700.4-2.800 2.500.8 3.700L12 17.100 8.700 19l.8-3.700-2.800-2.500 3.700-.4z"/>'],
  p: ['<circle cx="12" cy="12" r="4" fill="currentColor"/>', '<path d="M12 4v16M4 12h16M7.500 7.500l9 9M16.500 7.500l-9 9"/>', '<circle cx="5" cy="12" r="2.500" fill="currentColor"/><circle cx="12" cy="12" r="2.500"/><path d="M17 8l4 4-4 4"/>', '<path d="M2 12q2.500-8 5 0t5 0 5 0 5 0"/>'],
  k: ['<circle cx="12" cy="11" r="6.500" stroke-width="3.500" stroke-dasharray="2.200 1.200"/><path fill="currentColor" d="M12 17l-3.500-1.500v4zM12 17l3.500-1.500v4z"/>', '<path d="M9 20h6M10 20v-9h4v9M12 11V9.500"/><path fill="currentColor" d="M12 3.500c2 2.500 2 5 0 5.500-2-.5-2-3 0-5.500z"/>',
    '<rect x="4" y="3" width="16" height="18"/><path fill="currentColor" d="M12 6l4.500 11h-9zM11 17h2v2h-2z"/>', '<path fill="currentColor" d="M12 9L5 5v8zM12 9l7-4v8zM11 10l-3 9 4-6 4 6-3-9z"/>', '<path fill="currentColor" d="M12 3l2.600 6 6.400.6-4.900 4.300 1.500 6.300L12 16.900 6.400 20.200l1.500-6.300L3 9.600 9.400 9z"/>',
    '<circle cx="12" cy="16.500" r="4.500"/><circle cx="12" cy="9" r="3"/><path d="M8.500 6h7M10 6V3h4v3M12 9l3 .6M7.500 13L4 11M16.500 13l3.500-2"/>', '<path d="M4 12h10l3-5 3 1M5 12v8M7 14v6M13 13v7M15 12v8M17 7l-1-4M17 7l2-4M4 12l-1-1"/>',
    '<path d="M8 21V8a3 3 0 016 0" stroke-width="3" stroke-dasharray="3 1.500"/>', '<path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7C8 7 7 3 9.500 3S12 7 12 7s0-4 2.500-4S16 7 12 7"/>', '<path d="M12 4L5 20h14zM12 4v16M12 4L8.500 20M12 4l3.500 16"/><circle cx="12" cy="3" r="1.500" fill="currentColor"/>'],
  hang: '<circle cx="12" cy="12" r="6.500" stroke-width="3" stroke-dasharray="2.200 1.200"/>', walk: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>', stop: '<path d="M6 6h12v12H6z" fill="currentColor"/>',
  undo: '<path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10H9"/>', off: '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13M10 11v5M14 11v5"/>',
  snd: '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9q2 3 0 6M18.500 6.500q4 5.500 0 11"/>', mute: '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>',
  cam: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>', link: '<path d="M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1"/>', ok: '<path d="M4 12l5 6L20 6"/>', cross: '<path d="M7 20V10a5 5 0 0110 0v9M17 19l-3.500-3.500M17 19l3.500-3.500"/>', home: '<path d="M3 12l9-8 9 8M6 10v10h12V10"/>'
}
const btn = (label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = inner; b.onclick = () => { sound.start(); active = uTime.value; f(b); b.blur() }; return b }
const div = (cls, ...kids) => { let d = document.createElement('div'); d.className = cls; d.append(...kids); return d }
const press = []
function choice(label, inner, is, f){ let b = btn(label, inner, () => { f(); syncUI() }); press.push([b, is]); return b }
const dotsOf = p => `<span class='dots'>${(p.length > 3 ? p.slice(0, 4) : p.length == 1 ? [p[0], p[0], p[0]] : [...p, ...p].slice(0, 4 - p.length % 2)).map(c => `<i style='background:${c}'></i>`).join('')}</span>`
const opts = {
  lights: div('opts', div('row', ...TYPES.map((d, i) => choice(d.name, svg(I.t[i]), () => style.t == i, () => style.t = i)), div('gap'), ...PATS.map((d, i) => choice(d, svg(I.p[i]), () => style.p == i, () => style.p = i))),
    div('row', ...PALS.map((d, i) => choice(['warm white', 'cool white', 'many colors', 'red and white', 'pink and violet', 'blue'][i], dotsOf(d), () => style.c == i, () => style.c = i)))),
  hang: div('opts big', div('row', ...KINDS.slice(0, 5).map((d, i) => choice(d.name == 'wtree' ? 'window tree' : d.name, svg(I.k[i]), () => hang == i, () => hang = i)))),
  yard: div('opts big', div('row', ...KINDS.slice(5).map((d, i) => choice({canes: 'candy canes', tree: 'light tree'}[d.name] || d.name, svg(I.k[i + 5]), () => yard == i + 5, () => yard = i + 5)))),
  off: div('opts', div('say', 'Tap anything to take it down'))
}
const undoB = btn('undo', svg(I.undo), undo)
const tools = div('', ...[['lights', 'lights', I.t[1]], ['hang', 'wreaths, candles, bows', I.hang], ['yard', 'yard', I.k[5]], ['off', 'take down', I.off]].map(([k, l, i]) => choice(l, svg(i), () => tool == k, () => tool = k)), undoB)
tools.id = 'tools'; $('#panel').append(...Object.values(opts), tools)
const walkB = btn('walk down the street', svg(I.walk), () => stroll?.on ? endStroll() : startStroll())
const sndB = btn('sound', svg(I.snd), () => { sound.mute(!sound.muted); try { localStorage[KEY + '-mute'] = sound.muted ? 1 : '' } catch (e){} syncUI() })
const flash = (b, i) => { b.innerHTML = svg(I.ok); setTimeout(() => b.innerHTML = svg(i), 1300) }
const camB = btn('save a picture', svg(I.cam), b => { shoot = b })
const linkB = btn('copy a link to this street', svg(I.link), async b => {
  let url = location.origin + location.pathname + '#' + SIDE + '.' + encode()
  try { await navigator.clipboard.writeText(url); flash(b, I.link) } catch (e){ if (navigator.share) navigator.share({url}).catch(() => {}); else history.replaceState(null, '', url) }
})
const homeB = btn('back to my own street', svg(I.home), () => { history.replaceState(null, '', location.pathname); load() })
const crossB = btn('turn around', svg(I.cross), () => { try { localStorage[KEY + '-from'] = SIDE == 'e' ? 'w' : 'e'; sessionStorage[KEY + '-at'] = -(stroll || view).x } catch (e){} let u = location.pathname; if (location.hash) history.replaceState(null, '', u); location.reload() })
$('#top').append(homeB, crossB, walkB, sndB, camB, linkB)
let shoot = null
function syncUI(){
  for (let [b, is] of press) b.setAttribute('aria-pressed', is())
  for (let k in opts) opts[k].classList.toggle('on', k == tool)
  undoB.disabled = !undos.length; sndB.innerHTML = svg(sound.muted ? I.mute : I.snd); walkB.innerHTML = svg(stroll?.on ? I.stop : I.walk); homeB.style.visibility = visiting ? 'visible' : 'hidden'
}
function hint(t){ let h = $('#hint'); if (t) h.textContent = t; h.classList.toggle('on', !!t) }

function load(){
  let hash = location.hash.slice(1), next, fresh = false; undos = []; strung = 0; visiting = false
  if (hash) try { next = decode(hash.slice(2)); visiting = true } catch (e){}
  if (!next) try { next = localStorage[KEY + SIDE] && decode(localStorage[KEY + SIDE]) } catch (e){}
  if (!next || !visiting && !next.real.size && (!next.strings.length && !next.items.length || next.strings.length == 1 && next.items.length < 2 && next.strings[0].loose && next.strings[0].h.length < 5)) next = firstStreet(), fresh = true
  restore(next); hint(next.strings.some(s => s.loose) ? 'Drag the loose end along the roof' : false); syncUI()
}
addEventListener('hashchange', () => location.reload())

// ---- frame
let last = performance.now(), slow = 0, frames = 0, hoverRun = null, tick = 0
function frame(now){
  requestAnimationFrame(frame)
  let raw = (now - last)/1000, dt = Math.min(.04, raw); last = now; uTime.value += dt; let t = uTime.value; tick++
  if (t > 2 && raw < .5 && dpr > 1.2){ frames++; slow += raw > .03 ? 1 : 0; if (frames > 90){ if (slow > 50){ dpr = Math.max(1.2, dpr*.75); resize() } frames = slow = 0 } }
  // glide
  if (!g && Math.abs(view.vx) > .05){ view.x += view.vx*dt; view.vx *= Math.exp(-dt*3.2); clampView() }
  let k = (keys.ArrowRight || 0) - (keys.ArrowLeft || 0); if (k && !stroll) view.x += k*view.w*.7*dt, clampView()
  if (live){ let m = Math.min(64, W*.13), e = mouse[0] < m ? mouse[0]/m - 1 : mouse[0] > W - m ? 1 - (W - mouse[0])/m : 0; if (e){ view.x += e*view.w*.5*dt; clampView() } }
  if (stroll){
    if (stroll.on){ stroll.x += stroll.dir*4.4*dt*Math.min(1, mixS*1.2); if (stroll.x*stroll.dir > X1 - 20) stroll.dir *= -1; stroll.yaw += (stroll.dir*(W < H ? .5 : .55) - stroll.yaw)*Math.min(1, dt*.7) }
    mixS = clamp(mixS + (stroll.on ? dt : -dt)*.5, 0, 1); if (!stroll.on && mixS == 0) stroll = null
  }
  place(t)

  if (live){
    trail(mouse[0], mouse[1], mouse[0], mouse[1])
    let a = live.h.at(-1), e = live.end, p = onPlane(mouse[0], mouse[1], a.p.z + .5); e.a = a.p; e.b.copy(p); e.L = a.p.distanceTo(p)
    let want = Math.min(4, .5 + e.L*.16), s = 4
    for (let i = 0; i < s; i++){ e.v += ((want - e.y)*60 - e.v*5)*dt/s; e.y += e.v*dt/s; e.vz += (-e.z*30 - e.vz*2.5)*dt/s; e.z += e.vz*dt/s }
    dirty = true
  }
  stepAutos(); neighbours()
  if (stepSpans(dt)) dirty = true
  if (swayTails(t)) dirty = true
  for (let i = 0; i < N; i++) if (Math.abs(on[i] - goal[i]) > .002){ on[i] += clamp(goal[i] - on[i], -dt*.8, dt*.55); dirty = true }
  uOn.value.set(on)
  for (let d of S.items) if (d.grow){ let u = Math.min(1, (t - d.grow)/.6), s = 1 - Math.exp(-6*u)*Math.cos(u*11); if (u >= 1) s = 1, d.grow = 0, renderer.shadowMap.needsUpdate = true; d.mesh.scale.setScalar(d.scale*Math.max(.02, s)); d.mesh.updateMatrix(); dirty = true }
  if (dirty) stats = layout(), dirty = false

  // hook dots
  let show = !stroll && !shoot && tool == 'lights' && t - active < 5, U = dots.material.uniforms
  U.a.value += ((show ? 1 : 0) - U.a.value)*Math.min(1, dt*6); if (shoot) U.a.value = 0
  U.m.value.set(mouse[0]/W*2 - 1, 1 - mouse[1]/H*2)
  let hr = show && !live && mouse[0] >= 0 && tick % 3 == 0 ? nearHook(mouse[0], mouse[1], 24)?.run : live ? live.h.at(-1).run : show ? hoverRun : null
  if (hr != hoverRun){ hoverRun?.hooks.forEach(h => dotH.array[h.i] = 0); hr?.hooks.forEach(h => dotH.array[h.i] = 1); hoverRun = hr; dotH.needsUpdate = true }
  // rings
  let n = 0, ring = (p, r) => { if (n < 200) rP.array.set([p.x, p.y, p.z, r], n++*4) }
  if (!stroll && !shoot){
    if (live) ring(live.h.at(-1).p, .6)
    else for (let s of S.strings) if (s.loose && s.tip && tool == 'lights') ring(s.tip, 1)
    if (tool == 'hang') for (let s of slots) if (KINDS[hang].on.includes(s.type)) ring(slotAt(s), .7)
  }
  ringG.instanceCount = n; rP.needsUpdate = true

  if (tick % 2 || shoot){
    splatM.uniforms.ground.value = 0; renderer.setRenderTarget(frontRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(splatScene, flat)
    splatM.uniforms.ground.value = 1; renderer.setRenderTarget(groundRT); renderer.clear(); renderer.render(splatScene, flat); renderer.setRenderTarget(null)
  }
  renderer.render(scene, cam)
  if (shoot){
    let b = shoot; shoot = null
    canvas.toBlob(async blob => {
      let file = new File([blob], 'christmas-lights.png', {type: 'image/png'})
      if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files: [file]})) return navigator.share({files: [file]}).catch(() => {})
      let a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); flash(b, I.cam)
    })
  }
}
let stats = {}
try { sound.muted = !!localStorage[KEY + '-mute'] } catch (e){}
addEventListener('resize', resize); resize(); load(); requestAnimationFrame(frame); for (let i = 0; i < 4; i++) fetchHouses()
window.__game = {poke(){ dirty = true; wake() }, SIDE, START, houses, get ready(){ return ready }, get S(){ return S }, view, runs, hooks, slots, toScreen, get stats(){ return stats }, info: renderer.info, encode, get live(){ return live }, get dpr(){ return dpr }}
