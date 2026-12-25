// The street and its night look, copied from game.js so the live game stays as it is.
// Everything fling.js needs from the street comes through here: swap this file to swap the look.
import * as THREE from './three.module.min.js'
import {loadStreet, plantStreet, loadHouse, loadFar, lights, houses, runs, groundY} from './street.js?5'
export {THREE, houses, runs, lights, groundY}
const {mask} = await loadStreet('e'), START = 19
export const view = {x: houses[START].x, w: 46}
export const meshes = {houses: [], plants: []}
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
const SW = 512, SWF = 64, swept = new THREE.DataTexture(new Uint8Array(SW*SW), SW, SW, THREE.RedFormat); swept.minFilter = swept.magFilter = THREE.LinearFilter
const sweptAt = {value: new THREE.Vector4(0, 0, SWF, 0)}
const mat = new THREE.MeshLambertMaterial({vertexColors: true, side: THREE.DoubleSide})
mat.onBeforeCompile = s => {
  Object.assign(s.uniforms, {tF: {value: frontRT.texture}, tG: {value: groundRT.texture}, uOn, uTime, uX, tM: {value: maskT}, tS: {value: swept}, uS: sweptAt})
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec3 aK; attribute vec4 aW; attribute float aE; varying float vE; varying vec3 vK, vP; varying vec4 vWin; varying float vOn; uniform float uOn[32];`)
    .replace('#include <project_vertex>', `#include <project_vertex>
    vK = aK; vWin = aW; vE = aE; vP = (modelMatrix*vec4(transformed, 1.)).xyz; vOn = uOn[int(aK.z + .5)];`)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vK, vP; varying vec4 vWin; varying float vOn; varying float vE; uniform sampler2D tF, tG, tM, tS; uniform vec4 uS; uniform float uTime, uX;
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
    vec2 sq = (vP.xz - uS.xy)/uS.z; float bareS = sq.x > 0. && sq.x < 1. && sq.y > 0. && sq.y < 1. && vP.y > 7. ? texture2D(tS, sq).r : 0.;
    if (kd == 4.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .09, .11), bareS*.75);
    if (kd == 9.){ float nn = vn(vP.xy*5. + vP.z*3.); diffuseColor.rgb *= .55 + .9*nn; float s = smoothstep(.5, .85, wn.y*.8 + nn*.42); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.82, .87, .95), s*.9); }
    if (kd == 5. ) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .95), smoothstep(.45, .75, wn.y));
    if (kd < 4. || kd == 8.){ float gy = dot(diffuseColor.rgb, vec3(.3, .6, .1)); diffuseColor.rgb = max(vec3(0.), mix(vec3(gy), diffuseColor.rgb, 1.75)); }
    if (kd < 7. || kd == 8. || kd == 12.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .95), kd == 4. ? 0. : (1. - bareS)*vE*smoothstep(.5, .8, wn.y + .3*vn(vP.xz*1.7) - .15));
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
plantStreet().forEach(g => { meshes.plants.push(g); put(g) })
loadFar().then(g => put(g).castShadow = false)
// houses arrive nearest first, four at a time
const waiting = new Set(houses.keys()); let ready = 0
async function fetchHouses(){
  while (waiting.size){
    let i = [...waiting].reduce((a, b) => Math.abs(houses[a].x - view.x) < Math.abs(houses[b].x - view.x) ? a : b); waiting.delete(i)
    try { meshes.houses[i] = await loadHouse(i); put(meshes.houses[i]); renderer.shadowMap.needsUpdate = true; ready++ } catch (e){ console.warn(e) }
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
    float on = bulbOn(pat, iD.y, uTime)*step(0., age); float pop = 1.;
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

for (let i = 0; i < 4; i++) fetchHouses()
export const setDpr = d => dpr = d
export {START, V, clamp, canvas, $, renderer, dpr, scene, cam, PCOL, XW, uX, frontRT, groundRT, splatG, splatM, splatScene, flat, sP, sC, sD, uTime, uOn, moon, sky, snow, bulbG, bulbM, bP, bC, bD, wireG, wP, swept, sweptAt, SW, SWF}
