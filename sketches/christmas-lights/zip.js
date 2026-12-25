// Zip: hang strings of lights between real points on the block and send a sled down them.
import * as THREE from './three.module.min.js'
import {loadStreet, plantStreet, loadHouse, loadFar, runs, lights, houses, groundY, Geo} from './street.js?5'
import './tries.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const canvas = document.getElementById('c'), $ = s => document.querySelector(s)
const view = {x: 260, y: 20, w: 90}

// ======== the street and everything that draws it. To swap in a better-looking street, replace this block:
// it has to give renderer, scene, cam, dpr, geos (house meshes by index), ready, uTime, uOn, uX, moon, snow, sky, and the bulb/wire/splat/ring buffers.
const {mask} = await loadStreet('e')
const renderer = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'})
const gl2 = renderer.getContext()
gl2.getExtension('EXT_color_buffer_float'); gl2.getExtension('EXT_color_buffer_half_float')
let dpr = Math.min(devicePixelRatio || 1, 2)
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 1, 900)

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
const geos = []
async function fetchHouses(){
  while (waiting.size){
    let i = [...waiting].reduce((a, b) => Math.abs(houses[a].x - view.x) < Math.abs(houses[b].x - view.x) ? a : b); waiting.delete(i)
    try { put(geos[i] = await loadHouse(i)); renderer.shadowMap.needsUpdate = true; ready++ } catch (e){ console.warn(e) }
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
  vertexShader: `attribute vec4 iP; uniform float uTime, k, pxr; varying vec2 q; varying float r; void main(){ q = position.xy; vec4 v = viewMatrix*vec4(iP.xyz, 1.); r = iP.w; r = max(r, (iP.w < .5 ? 4. : 11.)*pxr*-v.z/k); v.xy += q*r; r *= k/-v.z/pxr; gl_Position = projectionMatrix*v; }`,
  fragmentShader: `varying vec2 q; varying float r; void main(){ float d = length(q), w = 2./r; float a = smoothstep(1., 1. - w*.5, d)*smoothstep(1. - w*1.6, 1. - w, d); gl_FragColor = vec4(1., .95, .82, a*.85); }`
})); rings.frustumCulled = false; rings.renderOrder = 7; scene.add(rings); ringG.instanceCount = 0

// ======== end of the street

const G = 32.2, HANG = 2.7, MAX = 50, DT = 1/240, tmp = V(0, 0, 0)
view.x = 263; const FIRST = [19, 20, 21, 22, 18, 23]
for (let i = 0; i < 4; i++) fetchHouses()

// ---- where a string can be tied: chimneys read off the house meshes, the rest from the street's own hooks
const run = (h, name, f = () => true) => runs.filter(r => r.h == h && r.name == name && f(r))
function chimney(h){
  let p = geos[h].attributes.position.array, s = [0, 0, 0], n = 0, top = houses[h].top
  for (let v = 0; v < p.length; v += 3) if (p[v + 1] > top - .7) s[0] += p[v], s[1] += p[v + 1], s[2] += p[v + 2], n++
  return V(s[0]/n, top + .1, s[2]/n)
}
function pegsOf(h){
  let out = {c: chimney(h)}, g = run(h, 'gable').filter(r => r.hooks.some(q => q.p.y > 25)), all = g.flatMap(r => r.hooks).map(q => q.p)
  if (all.length){ out.p = all.reduce((a, b) => a.y > b.y ? a : b); out.gl = all.reduce((a, b) => a.x < b.x ? a : b); out.gr = all.reduce((a, b) => a.x > b.x ? a : b); if (Math.abs(out.gl.x - out.p.x) < 4) delete out.gl; if (Math.abs(out.gr.x - out.p.x) < 4) delete out.gr }
  let u = run(h, 'gutter', r => r.hooks[0].p.y > 20).flatMap(r => r.hooks).map(q => q.p)
  if (u.length){ out.ul = u.reduce((a, b) => a.x < b.x ? a : b); out.ur = u.reduce((a, b) => a.x > b.x ? a : b) }
  let q = run(h, 'gutter', r => r.hooks[0].p.y < 16).flatMap(r => r.hooks).map(q => q.p)
  if (q.length){ out.l = q.reduce((a, b) => a.x < b.x ? a : b); out.r = q.reduce((a, b) => a.x > b.x ? a : b) }
  return out
}

// ---- what is under the sled: for each x, the top of the house and the top of its porch, chimneys left out
const surf = new Map
function surface(h){
  if (surf.has(h)) return surf.get(h)
  let g = geos[h], p = g.attributes.position.array, ix = g.index.array, d = houses[h], x0 = Math.floor(d.x0*2) - 4, nx = Math.ceil(d.x1*2) + 4 - x0, nz = 120, H = new Float32Array(nx*nz).fill(-9)
  for (let t = 0; t < ix.length; t += 3){
    let [a, b, c] = [ix[t]*3, ix[t + 1]*3, ix[t + 2]*3], ax = p[a]*2 - x0, az = p[a + 2]*2 + 90, bx = p[b]*2 - x0, bz = p[b + 2]*2 + 90, cx = p[c]*2 - x0, cz = p[c + 2]*2 + 90
    let D = (bz - cz)*(ax - cx) + (cx - bx)*(az - cz); if (Math.abs(D) < 1e-6) continue
    for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); i <= Math.min(nx - 1, Math.max(ax, bx, cx)); i++) for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= Math.min(nz - 1, Math.max(az, bz, cz)); j++){
      let u = ((bz - cz)*(i - cx) + (cx - bx)*(j - cz))/D, v = ((cz - az)*(i - cx) + (ax - cx)*(j - cz))/D; if (u < 0 || v < 0 || u + v > 1) continue
      let y = u*p[a + 1] + v*p[b + 1] + (1 - u - v)*p[c + 1]; if (y > H[j*nx + i]) H[j*nx + i] = y
    }
  }
  let make = porch => {
    let y = new Float32Array(nx).fill(-9), z = new Float32Array(nx)
    for (let i = 0; i < nx; i++) for (let j = nz - 1; j >= 0; j--){ let q = H[j*nx + i]; if (porch && q > 17) break; if (q > y[i] + .02) y[i] = q, z[i] = (j - 90)/2 }
    let f = (a, m) => a.map((_, i) => { let v = a[i]; for (let k = -5; k <= 5; k++) v = m(v, a[clamp(i + k, 0, nx - 1)]); return v })
    y = f(f(y, Math.min), Math.max); return {y, z}
  }
  let o = {x0, nx, all: make(false), porch: make(true)}; surf.set(h, o); return o
}
function under(x, y){ // highest surface at or below y
  let best = {y: groundY(x, 12) , z: 12, k: 0}
  for (let h of L.houses){
    let s = surface(h), u = x*2 - s.x0, i = Math.floor(u); if (i < 0 || i >= s.nx - 1) continue
    for (let t of [s.all, s.porch]){
      let a = t.y[i], b = t.y[i + 1]; if (a < 5 || b < 5) continue
      let q = a + (b - a)*(u - i); if (q <= y && q > best.y) best = {y: q, z: t.z[i], k: 1, m: clamp((b - a)*2, -3, 3)}
    }
  }
  return best
}

// ---- strings
const restSag = (d, l) => Math.sqrt(Math.max(0, .375*d*(l - d)))
function hang(a, b, l){ let A = pegs[a].p, B = pegs[b].p, d = A.distanceTo(B); return {a, b, A, B, d, l: Math.max(l, d*1.004), sag: 0, sv: 0, lit: new Map} }
const curveY = (s, x) => { let u = (x - s.A.x)/(s.B.x - s.A.x); return s.A.y + (s.B.y - s.A.y)*u - 4*u*(1 - u)*restSag(s.d, s.l) }
const spanZ = (s, x) => s.A.z + (s.B.z - s.A.z)*(x - s.A.x)/(s.B.x - s.A.x)
const between = (s, x, pad = 0) => (x - s.A.x)*(x - s.B.x) < 0 && Math.min(Math.abs(x - s.A.x), Math.abs(x - s.B.x)) > pad

// ---- the sled. On a string its pulley keeps |PA| + |PB| to the string's length, so a tight one is a fast straight
// line and a loose one a deep scoop. Off the end it falls under real gravity until its hook drops over another string.
const sled = () => { let p = pegs[L.from].p.clone(); p.x += L.dir*.6; return {p, v: V(L.dir*6, 0, 0), on: null, free: 9, last: null, th: 0, w: 0, t: 0, idle: 0, got: new Set, top: 0, off: V(0, 0, 0), ground: false, end: null, ev: []} }
function board(R, s, o){
  let dir = s.B.clone().sub(s.A).normalize(), z0 = R.p.z; R.on = s; R.ground = false
  if (o){ let n = o.clone().addScaledVector(dir, (o == s.A ? 1 : -1)*1.25); R.off.add(R.p).sub(n); R.p.copy(n) }
  else { R.p.z = spanZ(s, R.p.x); R.off.z += z0 - R.p.z }
  R.v.z = R.v.x*(s.B.z - s.A.z)/(s.B.x - s.A.x)
  if (o){ let k = o == s.A ? 1 : -1; R.v.copy(dir).multiplyScalar(k*Math.max(2, Math.abs(R.v.dot(dir)))) }
}
const g1 = V(0, 0, 0), g2 = V(0, 0, 0)
function step(R, strings){
  let vx0 = R.v.x, vy0 = R.v.y, y0 = R.p.y, x0 = R.p.x, s = R.on
  R.t += DT; R.free += DT; R.v.y -= G*DT
  if (s){
    g1.copy(R.p).sub(s.A); g2.copy(R.p).sub(s.B); let a = g1.length(), b = g2.length(), st = a + b - s.l
    g1.divideScalar(a).add(g2.divideScalar(b)); let gl = Math.max(.05, g1.length()); g1.divideScalar(gl)
    if (st > 0){ let vn = R.v.dot(g1), f = Math.min(2600, 420*st/gl) + (vn > 0 ? 14 : 5)*vn; if (f > 0) R.v.addScaledVector(g1, -f*DT) }
    let sp = R.v.length(); if (sp > 0) R.v.multiplyScalar(Math.max(0, 1 - DT*(.45/Math.max(sp, .5) + .0022*sp)))
    // stay in the string's own upright plane
    let zz = spanZ(s, R.p.x); R.p.z += (zz - R.p.z)*.2; R.v.z = R.v.x*(s.B.z - s.A.z)/(s.B.x - s.A.x)
  } else { R.v.z *= 1 - 1.5*DT; let sp = R.v.length(); R.v.multiplyScalar(1 - DT*.002*sp) }
  R.p.addScaledVector(R.v, DT); R.off.multiplyScalar(1 - 7*DT)
  if (s){
    let e = R.p.distanceTo(s.A) < 1.1 || (R.p.x - s.A.x)*(s.B.x - s.A.x) < 0 ? s.A : R.p.distanceTo(s.B) < 1.1 || (R.p.x - s.B.x)*(s.A.x - s.B.x) < 0 ? s.B : null
    if (e){
      // over the hook onto the next string if there is one going its way, else into the air
      let far = q => q.A == e ? q.B : q.A, next = strings.filter(q => q != s && (q.A == e || q.B == e) && (far(q).x - e.x)*R.v.x > 0)
      R.last = s; R.free = 0; R.on = null
      if (next.length && R.p.distanceTo(e) < 3){ let q = next.reduce((a, b) => far(a).y > far(b).y ? a : b); board(R, q, e); R.ev.push('over') } else R.ev.push('off')
    }
  } else {
    for (let q of strings) if (between(q, R.p.x, .8) && (q != R.last || R.free > .35)){ if (between(q, x0) && y0 >= curveY(q, x0) && R.p.y < curveY(q, R.p.x)){ board(R, q); R.ground = false; R.ev.push('catch'); break } }
  }
  if (!R.on){
    let b = under(R.p.x, Math.max(y0, R.p.y) - HANG + .5 + Math.abs(R.v.x)*DT*3)
    if (R.p.y - HANG <= b.y){
      let m = b.k ? b.m : 0, n = Math.hypot(1, m), tv = (R.v.x + R.v.y*m)/n, hit = Math.abs(R.v.y - R.v.x*m)/n
      if (!R.ground) R.ev.push(b.k ? 'roof' : 'snow'), tv *= Math.max(.5, 1 - hit*.008); R.ground = true; R.roof = b.k; R.m = m
      let f = (b.k ? .05 : .7)*G/n*DT; tv = Math.sign(tv)*Math.max(0, Math.abs(tv) - f); R.v.x = tv/n; R.v.y = tv*m/n; R.p.y = b.y + HANG; R.off.z += (R.p.z - b.z)*.05; R.p.z += (b.z - R.p.z)*.05
    } else if (R.ground && R.p.y - HANG > b.y + .25) R.ground = false
  } else if (R.p.y - HANG < groundY(R.p.x, 12)){ R.end = 'It dragged in the snow. Tighten that string.'; return }
  // the sled swings under the pulley
  let ax = (R.v.x - vx0)/DT, ay = (R.v.y - vy0)/DT + G; ax = clamp(ax, -300, 300); ay = clamp(ay, -100, 300)
  if (R.ground) R.th += (Math.atan(R.m) - R.th)*.08, R.w = 0; else { R.w += (-(ay*Math.sin(R.th) + ax*Math.cos(R.th))/2 - R.w*1.6)*DT; R.w = clamp(R.w, -7, 7); R.th += R.w*DT }
  let sp = R.v.length(); R.top = Math.max(R.top, sp)
  let bx = R.p.x + Math.sin(R.th)*1.8, by = R.p.y - Math.cos(R.th)*1.8
  L.gifts.forEach((q, i) => { if (!R.got.has(i) && Math.hypot(q[0] - bx, q[1] - by) < 2.4) R.got.add(i), R.ev.push('gift') })
  if (Math.hypot(L.goal.x - bx, L.goal.y - by) < 2.3) R.won = 1; if (R.won){ R.end = 'win'; return }
  R.idle = sp < 1.6 ? R.idle + DT : 0
  if (R.idle > .7) R.end = R.on ? 'It ran out of speed. Tighten a string, or give it more drop.' : R.roof ? 'It stopped on the roof.' : 'Down in the snow.'
  if (R.t > 25 || Math.abs(R.p.x - L.mid) > L.w*.5 + 25) R.end = 'It got away.'
}
function sim(spec){ let ss = spec.map(d => hang(...d)), R = sled(), path = []; first(R, ss); while (!R.end){ step(R, ss); if (!(path.n = (path.n || 0) + 1, path.n % 12)) path.push([+R.p.x.toFixed(2), +R.p.y.toFixed(2), R.on ? 1 : 0]) } return {end: R.end, got: R.got.size, t: R.t, top: R.top, ev: R.ev, path, used: ss.reduce((a, s) => a + s.l, 0)} }
// a string tied where the sled starts carries it from the first moment
function first(R, ss){ let e = pegs[L.from].p, far = q => q.A == e ? q.B : q.A, q = ss.filter(q => (q.A == e || q.B == e) && (far(q).x - e.x)*L.dir > 0).sort((a, b) => far(b).y - far(a).y)[0]; if (q) R.v.x = L.dir*6, board(R, q, e), R.off.set(0, 0, 0) }

// ---- levels. Pegs are house number in the row + which part of the house
const LEVELS = [
  {houses: [19, 20], from: '19c', dir: 1, len: 45, pegs: '19c 19p 19gr 19r 20c 20p 20gl 20l 20r', to: '20r', say: 'Send the sled from the chimney to the ring. Drag from hook to hook to hang a string.', hung: [[253, 23, '19p', '20p'], [264, 16.5, '19p', '20p'], [276, 17, '19p', '20p']]},
  {houses: [19, 20, 21], from: '19c', dir: 1, len: 85, pegs: '19c 19p 19gr 19r 20c 20p 20gl 20l 20r 21c 21ul 21ur 21l 21r', to: '21r', say: 'Pull a string down to loosen it. A loose one throws the sled upward off its end.', hung: [[259, 25, '19p', '20p'], [288.5, 19.5, '20p', '21ur'], [301.5, 11.4, '20r', '21l']]},
  {houses: [21, 22, 23], from: '21c', dir: 1, len: 80, pegs: '21c 21ur 21r 22c 22ul 22ur 22p 23c 23p 23gr 23l 23r', to: '23p', say: 'Two houses over, and nearly as high as you started.', hung: [[336, 31, '21c', '22c'], [359, 31, '22c', '23c'], [376, 24, '22ur', '23p']]},
  {houses: [20, 21, 22, 23], from: '23c', dir: -1, len: 112, pegs: '20c 20p 20r 21c 21ul 21ur 21l 21r 22c 22ul 22ur 23c 23p 23l', to: '20r', say: 'Not enough string to reach. Let it fly.', hung: [[376, 23.5, '22ur', '23p'], [334, 14.8, '21r', '22ul'], [299.5, 12, '20r', '21l']]}
]
const KEY = 'christmas-lights-zip'
LEVELS.forEach(l => l.gifts = [])
let best = {}; try { best = JSON.parse(localStorage[KEY] || '{}') } catch (e){}
let L, lv = 0, pegs = {}, strings = [], R = null, draft = null, W = 1, H = 1, won = 0, goalAt = 0
const used = () => strings.reduce((a, s) => a + s.l, 0)
async function open(i){
  lv = i; L = LEVELS[i]; R = null; draft = null; strings = []; L.ready = false; won = 0; uOn.value.fill(.2)
  let xs = L.houses.map(h => houses[h]); L.x0 = Math.min(...xs.map(d => d.x0)); L.x1 = Math.max(...xs.map(d => d.x1)); L.mid = (L.x0 + L.x1)/2; L.w = L.x1 - L.x0 + 12
  view.x = L.mid; say('')
  while (L.houses.some(h => !geos[h])) await new Promise(f => setTimeout(f, 60))
  if (L != LEVELS[lv]) return
  pegs = {}; let c = {}; L.pegs.split(' ').forEach(k => { let h = parseInt(k), p = (c[h] ||= pegsOf(h))[k.replace(/\d+/, '')]; if (p) pegs[k] = {k, p} })
  let g = pegs[L.to].p; L.goal = V(g.x, g.y - .4, g.z); L.gifts = L.hung.map(d => [d[0], d[1], cable(d[2], d[3], d[0])[2]])
  if (!L.portraitX) L.start = pegs[L.from].p
  L.houses.forEach(surface); L.ready = true
  try { let s = JSON.parse(localStorage[KEY + '-' + lv] || '[]'); strings = s.filter(d => pegs[d[0]] && pegs[d[1]]).map(d => hang(...d)) } catch (e){}
  if (used() > L.len + .01) strings = []
  resize(); say(L.say); sync()
}
const keep = () => { try { localStorage[KEY + '-' + lv] = JSON.stringify(strings.map(s => [s.a, s.b, +s.l.toFixed(2)])) } catch (e){} }

function go(){
  if (R && !R.end){ R = null; say(L.say); sync(); return }
  if (!L.ready) return
  strings.forEach(s => s.lit.clear()); R = sled(); first(R, strings); won = 0; uOn.value.fill(.2); say(''); R.off.z = 1.6; snd.clack(.5); sync()
}
function finish(){
  if (R.end == 'win'){
    won = uTime.value; let left = Math.floor(L.len - used()), b = best[lv]; snd.on()
    if (!b || R.got.size > b[0] || R.got.size == b[0] && left > b[1]) best[lv] = [R.got.size, left]
    try { localStorage[KEY] = JSON.stringify(best) } catch (e){}
    say(`Made it: ${R.got.size} of ${L.gifts.length} parcels, ${left} ft of string to spare. Best: ${best[lv][0]} parcels, ${best[lv][1]} ft.`)
  } else say(R.end)
  sync()
}

// ---- sounds: short knocks and clicks only
const snd = {
  ctx: null, muted: false,
  wake(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; this.ctx ||= new A(); if (this.ctx.state != 'running') this.ctx.resume() },
  tone(f, v, d, type = 'triangle', f2 = f){ let c = this.ctx; if (!c || this.muted) return; let o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d) },
  clack(v = 1){ this.tone(1500, .1*v, .035, 'square', 700); this.tone(310, .22*v, .07, 'triangle', 170) },
  thud(){ this.tone(120, .5, .16, 'sine', 45) }, tick(v){ this.tone(900 + v*22, .035, .018, 'square') }, tie(){ this.tone(420, .14, .05, 'triangle', 300) },
  gift(){ this.tone(980, .14, .07); this.tone(1470, .1, .12) }, on(){ this.tone(70, .4, .22, 'sine', 55); this.tone(1200, .12, .03, 'square', 300) }
}

// ---- view
const resize = () => { W = innerWidth; H = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); bulbM.uniforms.pxr.value = dpr; view.w = Math.max(L.w, 43*W/(H - 170)); if (view.w*H/W > 86) view.w = Math.max(50, 86*W/H); if (R == null && view.w < L.w && L.ready) view.x = pegs[L.from].p.x + L.dir*view.w*.3; look() }
const look = () => { let h = Math.max(0, (L.w - view.w)/2); view.x = clamp(view.x, L.mid - h, L.mid + h) }
function place(){
  let vh = view.w*H/W, D = vh/2/Math.tan(14*Math.PI/180), f = H/vh, cy = (H/2 - 74)/f - 1
  // the ground sits just above the buttons, whatever the shape of the screen
  let ey = 13 + D*.05, shift = (cy - ey)/(vh/2); cam.aspect = W/H; cam.fov = 28; cam.near = 5
  cam.position.set(view.x, ey, D); cam.lookAt(view.x, ey, 0); cam.updateProjectionMatrix(); cam.projectionMatrix.elements[9] = shift; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld()
  let cx = Math.round(view.x/25)*25, mx = Math.round(cx/75)*75; uX.value = cx - XW/2
  if (moon.target.position.x != mx){ moon.target.position.x = mx; moon.position.x = mx - 70; moon.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true }
  let U = snow.material.uniforms; U.k.value = H*dpr*.5*cam.projectionMatrix.elements[5]; U.box.value.set(view.w*1.35 + 10, Math.max(50, vh*1.2), 60); U.mid.value.set(view.x, cy, 30)
  sky.position.x = view.x*.94; sky.material.uniforms.asp.value = W/H
}
const toScreen = p => { let q = tmp.copy(p).project(cam); return [(q.x + 1)*W/2, (1 - q.y)*H/2] }
const atZ = (x, y, z) => { let q = V(x/W*2 - 1, 1 - y/H*2, .5).unproject(cam).sub(cam.position); return cam.position.clone().addScaledVector(q, (z - cam.position.z)/q.z) }

// ---- hands: hook to hook ties a string, pulling one sets its slack, a tap takes it down, anything else pans
const nearPeg = (x, y, r, not) => { let b, d = r; for (let k in pegs){ if (k == not) continue; let q = toScreen(pegs[k].p), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) d = e, b = k } return b }
function nearString(x, y, r){
  let b, d = r; for (let s of strings) for (let i = 1; i < 24; i++){ let u = i/24, q = toScreen(tmp2.lerpVectors(s.A, s.B, u).setY(tmp2.y - 4*u*(1 - u)*restSag(s.d, s.l))), e = Math.hypot(q[0] - x, q[1] - y); if (e < d) d = e, b = {s, u} } return b
}
const tmp2 = V(0, 0, 0); let grab = null, mouse = [-1, -1], hover = null
canvas.addEventListener('pointerdown', e => {
  if (grab || !L.ready) return; snd.wake(); canvas.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; mouse = [x, y]
  let run = R && !R.end, R0 = e.pointerType == 'mouse' ? 20 : 30, k = !run && nearPeg(x, y, R0), s = !run && !k && nearString(x, y, R0)
  if (R?.end) R = null, say(L.say), sync()
  grab = {id: e.pointerId, x, y, k, s, moved: 0, vx: view.x, l0: s && s.s.l}
  if (k) draft = {a: k, to: null}
})
canvas.addEventListener('pointermove', e => {
  mouse = [e.clientX, e.clientY]; if (!grab){ hover = !R && L.ready ? nearPeg(...mouse, 20) : null; return } if (grab.id != e.pointerId) return
  grab.moved = Math.max(grab.moved, Math.hypot(e.clientX - grab.x, e.clientY - grab.y))
  if (draft) draft.to = nearPeg(...mouse, e.pointerType == 'mouse' ? 24 : 34, draft.a), sync()
  else if (grab.s && grab.moved > 5){
    let {s, u} = grab.s, p = atZ(...mouse, s.A.z + (s.B.z - s.A.z)*u), y = s.A.y + (s.B.y - s.A.y)*u - p.y, sag = Math.max(0, y)/(4*u*(1 - u))
    s.l = clamp(s.d + 8/3*sag*sag/s.d, s.d*1.004, Math.min(s.d*1.3, MAX, L.len - used() + s.l)); sync()
  } else if (!grab.s && !(R && !R.end)) view.x = grab.vx - (e.clientX - grab.x)*view.w/W, look()
})
const drop = e => {
  if (!grab || grab.id != e.pointerId) return; let g = grab, d = draft; grab = draft = null
  if (e.type == 'pointercancel'){ sync(); return }
  if (d?.to) tie(d.a, d.to)
  else if (g.s && g.moved <= 5) strings.splice(strings.indexOf(g.s.s), 1), snd.tie()
  keep(); sync()
}
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop)
function tie(a, b, l){
  if (strings.some(s => s.a == a && s.b == b || s.a == b && s.b == a)) return
  if (Math.abs(pegs[a].p.x - pegs[b].p.x) < 3) return say('Too steep for the pulley.')
  let d = pegs[a].p.distanceTo(pegs[b].p)*1.004, left = L.len - used(); if (d > MAX) return say(`Too far: one string reaches ${MAX} ft and that is ${Math.ceil(d)}.`)
  if (d > left) return say(`That needs ${Math.ceil(d)} ft and you have ${Math.floor(left)}.`)
  strings.push(hang(a, b, l || Math.min(left, MAX, d*1.004))); snd.tie()
}

// ---- controls
const btn = (label, inner, f) => { let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = inner; b.onclick = () => { snd.wake(); f(b); b.blur() }; return b }
const svg = d => `<svg viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='1.6'>${d}</svg>`
const goB = btn('send the sled', 'Send', go); goB.id = 'go'
const clearB = btn('take every string down', svg('<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>'), () => { R = null; strings = []; say(L.say); keep(); sync() })
const SPK = '<path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/>', sndB = btn('sound', svg(SPK + '<path d="M16 9q2 3 0 6"/>'), () => { snd.muted = !snd.muted; sndB.innerHTML = svg(SPK + (snd.muted ? '<path d="M16.500 9.500l5 5M21.500 9.500l-5 5"/>' : '<path d="M16 9q2 3 0 6"/>')) })
const lvB = LEVELS.map((_, i) => btn('street ' + (i + 1), i + 1, () => open(i)))
$('#bar').append(...lvB, goB, clearB, sndB)
addEventListener('keydown', e => { if (e.code == 'Space'){ e.preventDefault(); snd.wake(); go() } })
function say(t){ if ($('#say').textContent != t) $('#say').textContent = t }
function sync(){
  let left = L.len - used(), over = draft?.to && pegs[draft.a].p.distanceTo(pegs[draft.to].p)*1.004; if (over) left -= over
  $('#left').textContent = Math.floor(left) + ' ft left'; $('#left').className = left < 0 ? 'short' : ''; $('#got').textContent = `${R ? R.got.size : 0}/${L.gifts.length} parcels`
  goB.textContent = R && !R.end ? 'Stop' : R ? 'Again' : 'Send'; lvB.forEach((b, i) => b.setAttribute('aria-pressed', i == lv)); clearB.disabled = !strings.length
}

// ---- the sled itself: 3 1/2 ft, plank deck, steel runners, a parcel tied on, hung by two ropes from a pulley
const wood = new THREE.Color('#8a5a32'), steel = new THREE.Color('#8d2a22'), iron = new THREE.Color('#6d7480'), rope = new THREE.Color('#b9a37c'), paper = new THREE.Color('#a8803f'), red = new THREE.Color('#a3201c')
function parcel(g, x, y, z, s, c = paper){ g.box(x - .5*s, y, z - .38*s, x + .5*s, y + .6*s, z + .38*s, c); g.box(x - .06*s, y - .01, z - .39*s, x + .06*s, y + .61*s, z + .39*s, red); g.box(x - .51*s, y - .01, z - .05*s, x + .51*s, y + .61*s, z + .05*s, red) }
const sledG = (() => {
  let g = new Geo(31), y = -HANG
  for (let z of [-.5, -.17, .17, .5]) g.box(-1.7, y + .52, z - .14, 1.6, y + .6, z + .14, wood)
  for (let z of [-.5, .5]){ g.box(-1.7, y, z - .035, 1.5, y + .08, z + .035, steel); g.tube(V(1.5, y + .04, z), V(1.95, y + .3, z), .045, .045, steel); g.tube(V(1.95, y + .3, z), V(1.6, y + .56, z), .045, .045, steel); for (let x of [-1.1, .9]) g.box(x - .05, y + .06, z - .04, x + .05, y + .53, z + .04, steel) }
  parcel(g, -.35, y + .6, 0, 1); parcel(g, .7, y + .6, .05, .7, new THREE.Color('#2f5a45'))
  for (let x of [-1.6, 1.5]) for (let z of [-.5, .5]) g.tube(V(x, y + .56, z), V(0, -.35, 0), .025, .025, rope, 0, 4)
  g.tube(V(0, -.4, 0), V(0, .1, .09), .04, .04, iron, 0, 5); g.tube(V(0, .13, -.06), V(0, .13, .06), .2, .2, iron, 0, 12)
  return g.done()
})()
const sledM = put(sledG); sledM.visible = false
const giftG = (() => { let g = new Geo(31); parcel(g, 0, -.45, 0, 1.25); return g.done() })(), giftM = [0, 1, 2].map(() => put(giftG))
const cable = (a, b, x) => { let A = pegs[a].p, B = pegs[b].p, u = (x - A.x)/(B.x - A.x); return [x, A.y + (B.y - A.y)*u + 1.2 - 4*u*(1 - u)*1.2, A.z + (B.z - A.z)*u] }

// ---- drawing the strings: bulbs a foot apart, dull until the pulley has gone over them
const COL = ['#ff3528', '#25d455', '#3474ff', '#ffac22', '#ff4fa8'].map(d => new THREE.Color().setStyle(d, THREE.LinearSRGBColorSpace)), lamp = new THREE.Color(1, .62, .26)
function layout(t){
  let nb = 0, nw = 0, ns = 0, P = bP.array, Q = bC.array, D = bD.array, Wr = wP.array
  let bulb = (x, y, z, c, m, s, i, born) => { P[nb*3] = x; P[nb*3 + 1] = y; P[nb*3 + 2] = z; Q[nb*3] = c.r*m; Q[nb*3 + 1] = c.g*m; Q[nb*3 + 2] = c.b*m; D[nb*4] = s; D[nb*4 + 1] = i; D[nb*4 + 2] = 8; D[nb*4 + 3] = born; nb++ }
  let line = (x, y, z, X, Y, Z) => { Wr.set([x, y, z, X, Y, Z], nw++*6) }
  let splat = (x, y, z, c, pow, r, born) => { if (ns >= MAXS) return; sP.array.set([x, y, z], ns*3); sC.array.set([c.r*pow, c.g*pow, c.b*pow], ns*3); sD.array.set([r, 0, 0, born], ns++*4) }
  for (let l of lights) if (Math.abs(l.p.x - view.x) < 210) splat(l.p.x, l.p.y, l.p.z, l.col, l.power*(l.h < 0 ? 1 : uOn.value[l.h]), l.r, -100)
  let q = V(0, 0, 0)
  let span = (A, B, sag, n0, s) => {
    let len = A.distanceTo(B) + 8/3*sag*sag/Math.max(1, A.distanceTo(B)), m = Math.max(2, Math.ceil(len/1.2)), px = A.x, py = A.y, pz = A.z
    for (let i = 1; i <= m; i++){ let u = i/m; q.lerpVectors(A, B, u); q.y -= 4*u*(1 - u)*sag; line(px, py, pz, q.x, q.y, q.z); px = q.x; py = q.y; pz = q.z }
    if (s) for (let j = Math.ceil(n0); j < n0 + len; j++){ let u = (j - n0)/len; q.lerpVectors(A, B, u); q.y -= 4*u*(1 - u)*sag; let lit = s.lit.get(j), c = COL[((j % 5) + 5) % 5]; bulb(q.x, q.y - .13, q.z, c, lit == null ? .2 : 1, .72, j, lit ?? -100); if (lit != null && j % 2 == 0) splat(q.x, q.y, q.z + .2, c, .8, 6.5, lit) }
    return len
  }
  for (let s of strings){
    if (R && R.on == s){ let a = R.p.distanceTo(s.A), b = R.p.distanceTo(s.B), ex = Math.max(0, s.l - a - b), P2 = R.p.clone().add(R.off), n = span(s.A, P2, restSag(a, a + ex*a/(a + b)) + .012*a, .5, s); span(P2, s.B, restSag(b, b + ex*b/(a + b)) + .012*b, .5 + n, s) }
    else span(s.A, s.B, Math.max(0, restSag(s.d, s.l) + s.sag), .5, s)
  }
  if (draft){ let A = pegs[draft.a].p, B = draft.to ? pegs[draft.to].p : atZ(...mouse, A.z); span(A, B, .02*A.distanceTo(B), .5, null); let n = Math.ceil(A.distanceTo(B)); for (let j = 1; j < n; j++){ q.lerpVectors(A, B, j/n); q.y -= 4*j/n*(1 - j/n)*.02*n; bulb(q.x, q.y - .13, q.z, COL[j % 5], .45, .72, j, -100) } }
  if (L.ready && L.gifts.length){
    new Set(L.hung.map(d => d[2] + ' ' + d[3])).forEach(k => { let [a, b] = k.split(' '), n = 30, last; for (let i = 0; i <= n; i++){ let q = cable(a, b, pegs[a].p.x + (pegs[b].p.x - pegs[a].p.x)*i/n); if (last) line(...last, ...q); last = q } })
    L.hung.forEach((d, i) => { if (!R?.got.has(i)) line(...cable(d[2], d[3], d[0]), d[0], d[1] + .3, L.gifts[i][2]), bulb(d[0], d[1] + .5, L.gifts[i][2] + .6, lamp, .8, .8, i, -100) })
  }
  if (sledM.visible){ q.set(1.35, -HANG + .85, .1).applyMatrix4(sledM.matrix); bulb(q.x, q.y, q.z, lamp, 1, .9, 0, -100); splat(q.x, q.y, q.z + 1, lamp, 1.1, 8, -100) }
  bulbG.instanceCount = nb; wireG.setDrawRange(0, nw*2); splatG.instanceCount = ns
  for (let a of [bP, bC, bD, wP, sP, sC, sD]) a.needsUpdate = true
}

let last = performance.now(), acc = 0, tick = 0, phys = 0, physN = 0
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last)/1000); last = now; uTime.value += dt; let t = uTime.value; tick++
  if (!L.ready){ place(); renderer.render(scene, cam); return }
  if (R && !R.end){
    acc += dt; let t0 = performance.now(), was = R.on
    while (acc > DT && !R.end){
      acc -= DT; let s = R.on, x = R.p.x; step(R, strings)
      if (s && R.on != s) s.sag = 0, s.sv = -14
      if (R.on){ let q = R.on, j = Math.round(R.p.distanceTo(q.A)); if (q.j != j){ let a = q.j ?? j, d = Math.sign(j - a) || 1; for (let k = a; k != j + d; k += d) if (!q.lit.has(k)) q.lit.set(k, t); if (j % 2 == 0) snd.tick(R.v.length()); q.j = j } }
    }
    phys += performance.now() - t0; physN++
    for (let e of R.ev.splice(0)) e == 'gift' ? (snd.gift(), sync()) : e == 'roof' || e == 'snow' ? snd.thud() : snd.clack(e == 'catch' ? 1 : .6)
    let b = Math.round(R.v.length()*.6818); $('#fast').textContent = b + ' mph'
    if (view.w < L.w) view.x += (R.p.x + clamp(R.v.x*.35, -12, 12) - view.x)*Math.min(1, dt*5), look()
    if (R.end) finish()
  } else if (R && won && t - won < 3.5){ for (acc += dt; acc > DT; acc -= DT){ step(R, strings); R.end = 'win' } for (let e of R.ev.splice(0)) if (e == 'roof' || e == 'snow') snd.thud() }
  else if (!R) $('#fast').textContent = best[lv] ? `best ${best[lv][0]}/${L.gifts.length} ${best[lv][1]}ft` : '0 mph'
  if (!R) strings.forEach(s => s.j = null)
  for (let s of strings){ s.sv += (-s.sag*190 - s.sv*2.2)*dt; s.sag += s.sv*dt; s.sag = clamp(s.sag, -2, 2) }
  if (won) for (let h of L.houses){ let u = clamp((t - won)*1.6 - Math.abs(houses[h].x - L.goal.x)/45, 0, 1); uOn.value[h] = .2 + .8*u }
  place()
  sledM.visible = true; let r = R || {p: pegs[L.from].p, off: V(0, 0, 0), th: 0}
  sledM.matrixAutoUpdate = false; sledM.position.copy(r.p).add(r.off); if (!R) sledM.position.x += L.dir*.6, sledM.position.z += 1.6
  sledM.rotation.set(0, L.dir < 0 ? Math.PI : 0, L.dir < 0 ? -r.th : r.th); sledM.updateMatrix()
  giftM.forEach((m, i) => { let g = L.gifts[i]; m.visible = !!g && !R?.got.has(i); if (g) m.position.set(...g), m.rotation.y = .5*Math.sin(t*.4 + i*2) })
  if (tick % 3 == 0 && R && !R.end) renderer.shadowMap.needsUpdate = true
  let n = 0, ring = (p, r) => rP.array.set([p.x, p.y, p.z, r], n++*4)
  ring(L.goal, 2.6)
  if (!R || R.end) for (let k in pegs) if (k != L.to) ring(pegs[k].p, k == hover || k == draft?.a || k == draft?.to ? 1 : .35)
  if (draft?.to == L.to || hover == L.to) ring(pegs[L.to].p, 1)
  ringG.instanceCount = n; rP.needsUpdate = true
  layout(t)
  if (tick % 2){ splatM.uniforms.ground.value = 0; renderer.setRenderTarget(frontRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(splatScene, flat); splatM.uniforms.ground.value = 1; renderer.setRenderTarget(groundRT); renderer.clear(); renderer.render(splatScene, flat); renderer.setRenderTarget(null) }
  renderer.render(scene, cam)
}
addEventListener('resize', () => resize())
window.__zip = {LEVELS, open, sim, tie, go, hang, toScreen, view, get L(){ return L }, get pegs(){ return pegs }, get strings(){ return strings }, get R(){ return R }, get ms(){ return phys/physN }, under}
open(0); requestAnimationFrame(frame)
