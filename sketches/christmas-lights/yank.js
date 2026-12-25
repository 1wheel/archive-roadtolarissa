// Yank: January. The strings come down the fast way.
// Feet, pounds and seconds: masses are weight/32, forces are pounds.
import * as THREE from './three.module.min.js'
import {loadStreet, plantStreet, loadHouse, loadFar, Geo, K, C, hooks, runs, slots, lights, houses, groundY, rng} from './street.js?5'
import {itemGeo} from './items.js?5'
import './tries.js'

// ==== the street and how it is drawn (from game.js) ====
const {mask} = await loadStreet('e'), N = houses.length, START = 19
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const canvas = document.getElementById('c'), $ = s => document.querySelector(s)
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
    vK = aK; vWin = aW; vE = aE; 
    #ifdef USE_INSTANCING
    vP = (modelMatrix*instanceMatrix*vec4(transformed, 1.)).xyz;
    #else
    vP = (modelMatrix*vec4(transformed, 1.)).xyz;
    #endif
     vOn = uOn[int(aK.z + .5)];`)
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
moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, {left: -42, right: 42, top: 44, bottom: -40, near: 1, far: 420}); moon.shadow.bias = -.0012; moon.shadow.normalBias = .12
scene.add(moon, moon.target)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false
const put = g => { let m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; scene.add(m); return m }
plantStreet().forEach(put)
loadFar().then(g => put(g).castShadow = false)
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

const houseMesh = {}, loading = {}
const fetchHouse = i => loading[i] ||= loadHouse(i).then(g => { houseMesh[i] = put(g); renderer.shadowMap.needsUpdate = true; return g })

// ==== what things bump into: the house as heights from above and depths from the front ====
const Q = .25, SOLID = {}
function solidOf(i, g){
  let h = houses[i], x0 = h.x0 - 4, nx = Math.ceil((h.x1 - h.x0 + 8)/Q), z0 = -45, nz = 260, ny = 190
  let top = new Float32Array(nx*nz).fill(-99), front = new Float32Array(nx*ny).fill(-99), P = g.attributes.position.array, I = g.index.array
  for (let t = 0; t < I.length; t += 3){
    let a = I[t]*3, b = I[t + 1]*3, c = I[t + 2]*3, L = Math.max(Math.hypot(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]), Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1], P[a + 2] - P[c + 2]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2])), n = Math.min(260, Math.ceil(L/.2))
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++){
      let s = u/n, r = v/n, w = 1 - s - r, x = P[a]*w + P[b]*s + P[c]*r, y = P[a + 1]*w + P[b + 1]*s + P[c + 1]*r, z = P[a + 2]*w + P[b + 2]*s + P[c + 2]*r
      let i = Math.floor((x - x0)/Q), j = Math.floor((z - z0)/Q), k = Math.floor((y + 1)/Q)
      if (i < 0 || i >= nx) continue
      if (j >= 0 && j < nz && y > top[j*nx + i]) top[j*nx + i] = y
      if (k >= 0 && k < ny && z > front[k*nx + i]) front[k*nx + i] = z
    }
  }
  // ground, with the round tops of clipped bushes left out: things land in front of them
  let gx = 2*Math.ceil((h.x1 - h.x0 + 50)), gz = 160, gr = new Float32Array(gx*gz), g0 = h.x0 - 25
  for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) gr[j*gx + i] = groundY(g0 + i*.5, -20 + j*.5)
  return {x0, nx, z0, nz, ny, top, front, gx, gz, gr, g0}
}
let W0 = null
function topAt(x, z){
  let u = (x - W0.x0)/Q - .5, v = (z - W0.z0)/Q - .5, i = Math.floor(u), j = Math.floor(v)
  if (i < 0 || j < 0 || i >= W0.nx - 1 || j >= W0.nz - 1) return -99
  let k = j*W0.nx + i, T = W0.top, a = T[k], b = T[k + 1], c = T[k + W0.nx], d = T[k + W0.nx + 1], hi = Math.max(a, b, c, d)
  if (hi - Math.min(a, b, c, d) > 1.1) return hi
  u -= i; v -= j; return (a*(1 - u) + b*u)*(1 - v) + (c*(1 - u) + d*u)*v
}
const frontAt = (x, y) => { let i = Math.floor((x - W0.x0)/Q), k = Math.floor((y + 1)/Q); return i < 0 || k < 0 || i >= W0.nx || k >= W0.ny ? -99 : W0.front[k*W0.nx + i] }
function gndAt(x, z){
  let u = clamp((x - W0.g0)*2, 0, W0.gx - 1.01), v = clamp((z + 20)*2, 0, W0.gz - 1.01), i = Math.floor(u), j = Math.floor(v), k = j*W0.gx + i, G = W0.gr; u -= i; v -= j
  return (G[k]*(1 - u) + G[k + 1]*u)*(1 - v) + (G[k + W0.gx]*(1 - u) + G[k + W0.gx + 1]*u)*v
}
// depth of a point below the surface, and which way is out. kind 1 roof, 2 wall, 3 ground
const hit = {d: 0, x: 0, y: 1, z: 0, kind: 0}
function touch(x, y, z, r){
  hit.d = 0
  let t = topAt(x, z)
  if (y - r < t){
    let f = frontAt(x, Math.min(y, t - .1))
    if (z - r < f){
      let sx = topAt(x + .5, z) - topAt(x - .5, z), sz = topAt(x, z + .5) - topAt(x, z - .5); if (Math.abs(sx) > 2.2) sx = 0; if (Math.abs(sz) > 2.2) sz = 0
      let n = 1/Math.hypot(sx, 1, sz), up = (t - y + r)*n, out = f - z + r
      if (up < out) hit.d = up, hit.x = -sx*n, hit.y = n, hit.z = -sz*n, hit.kind = 1
      else hit.d = out, hit.x = 0, hit.y = 0, hit.z = 1, hit.kind = 2
    }
  }
  let g = gndAt(x, z) - y + r
  if (g > 0 && (hit.d <= 0 || hit.kind != 1)){ let sx = gndAt(x + .5, z) - gndAt(x - .5, z), sz = gndAt(x, z + .5) - gndAt(x, z - .5), n = 1/Math.hypot(sx, 1, sz); hit.d = g*n; hit.x = -sx*n; hit.y = n; hit.z = -sz*n; hit.kind = 3 }
  return hit.d > 0
}

// ==== ropes: particles joined by wire. Clipped particles are fixed until the clip lets go ====
const TYPES = [{gap: .5, s: .4, power: .42, lb: .035}, {gap: 1, s: .62, power: .7, shape: 1, lb: .09}]
const PCOL = [['#ffae4a'], ['#c4dcff'], ['#ff3528', '#25d455', '#3474ff', '#ffac22', '#ff4fa8'], ['#ff2f28', '#fff0d8']].map(p => p.map(d => new THREE.Color().setStyle(d, THREE.LinearSRGBColorSpace)))
const G0 = 32, SUB = 12, H = 1/60/SUB, BREAK = 48, STIFF = 1500, HAND = 5.5
let n = 0, X, P0, U, IM, CL, SH, ST, FX, TX           // positions, last positions, speeds, 1/mass, clip strength, along-the-run direction, style, force on the clip
let segs = [], ties = [], bodies = [], clips = []
const node = (p, m, clip, dir, st) => { let i = n++; X.set([p.x, p.y, p.z], i*3); P0.set([p.x, p.y, p.z], i*3); IM[i] = clip ? 0 : 1/m; CL[i] = clip; if (dir) SH.set([dir.x, dir.y, dir.z], i*3); ST[i] = st; TX[i] = 0; return i }
const link = (a, b, slack = 1) => segs.push({a, b, L: Math.max(.08, Math.hypot(X[a*3] - X[b*3], X[a*3 + 1] - X[b*3 + 1], X[a*3 + 2] - X[b*3 + 2])*slack), T: 0, cut: false})

// ==== things: one mass, a few points that touch, a round for bumping each other ====
function body(o){
  Object.assign(o, {vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, im: 32/o.lb, still: true, calm: 0, down: false, by: 0, home: o.p.clone(), v0: 0})
  o.ii = o.im/(o.r*o.r*.5); o.pp = o.p.clone(); o.qp = o.q.clone(); bodies.push(o); return o
}
// recentre a shape, keep its bulbs, take the corners of its box as the points that touch
const shapes = {}
function shape(name, make){
  if (shapes[name]) return shapes[name]
  let {geo, bulbs, lb, s = 1} = make(); geo = geo.clone(); geo.scale(s, s, s); geo.computeBoundingBox()
  let c = geo.boundingBox.getCenter(V(0, 0, 0)), e = geo.boundingBox.getSize(V(0, 0, 0)).multiplyScalar(.5); geo.translate(-c.x, -c.y, -c.z)
  let pts = []; for (let k = 0; k < 8; k++) pts.push([(k & 1 ? 1 : -1)*e.x*.85, (k & 2 ? 1 : -1)*e.y*.97, (k & 4 ? 1 : -1)*e.z*.85])
  return shapes[name] = {geo, bulbs: bulbs.map(b => ({...b, p: b.p.clone().multiplyScalar(s).sub(c), s: b.s*s*(b.s > 2 ? .35 : .8)})), c, e, pts, lb}
}
const itemShape = (name, k, lb, s) => shape(name, () => ({...itemGeo(k), lb, s}))
const box = (w, h, col, rib) => shape('box' + w + h + col, () => {
  let g = new Geo(0), bulbs = [], a = w/2; g.box(-a, 0, -a, a, h, a, C(col)); g.box(-.07, 0, -a - .02, .07, h + .02, a + .02, C(rib)); g.box(-a - .02, 0, -.07, a + .02, h + .02, .07, C(rib))
  for (let s of [-1, 1]) g.ball(V(s*.15, h + .1, 0), V(.16, .1, .08), C(rib), 0, 8)
  return {geo: g.done(), bulbs, lb: 1.5 + w*h}
})
const cane = () => shape('cane', () => {
  let g = new Geo(0), P = t => t < .7 ? V(0, t/.7*2.3, 0) : V(.36 - Math.cos((t - .7)/.3*3.3)*.36, 2.3 + Math.sin((t - .7)/.3*3.3)*.4, 0)
  for (let i = 0; i < 20; i++) g.tube(P(i/20), P((i + 1)/20), .09, .09, i % 4 < 2 ? C('#c22a28') : C('#f3ece0'), 0, 8)
  return {geo: g.done(), bulbs: [], lb: 1.5}
})
// the snowman comes apart where a snowman does
const cutMan = (name, lo, hi, lb) => shape(name, () => {
  let g = itemGeo(5).geo, out = new THREE.BufferGeometry(), keep = [], y = g.attributes.position.array
  for (let t = 0; t < y.length/3; t += 3){ let m = (y[t*3 + 1] + y[t*3 + 4] + y[t*3 + 7])/3; if (m >= lo && m < hi) keep.push(t, t + 1, t + 2) }
  for (let k in g.attributes){ let a = g.attributes[k], b = new Float32Array(keep.length*a.itemSize); keep.forEach((v, i) => { for (let j = 0; j < a.itemSize; j++) b[i*a.itemSize + j] = a.array[v*a.itemSize + j] }); out.setAttribute(k, new THREE.BufferAttribute(b, a.itemSize)) }
  return {geo: out, bulbs: [], lb, s: .8}
})
function thing(sh, x, y, z, ry, o){
  let q = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), ry), p = sh.c.clone().applyQuaternion(q).add(V(x, y, z)), m = put(sh.geo); m.matrixAutoUpdate = false
  return body({p, q, sh, mesh: m, pts: sh.pts, lb: sh.lb, r: Math.cbrt(sh.e.x*sh.e.y*Math.max(sh.e.z, .25))*1.05, hold: 3, worth: 50, ...o})
}

// roof snow: lumps, let go when what holds them does
const MAXC = 260, lumpG = (() => { let g = new Geo(0); g.ball(V(0, 0, 0), V(.62, .47, .58), C('#e6ebf5'), K.snow, 12, d => 1 + .16*Math.sin(d.x*5 + 1)*Math.cos(d.z*6) + .1*Math.sin(d.y*9 + d.x*4)); return g.done() })()
const lumps = new THREE.InstancedMesh(lumpG, mat, MAXC); lumps.castShadow = lumps.receiveShadow = true; lumps.frustumCulled = false; scene.add(lumps)
const clipG = (() => { let g = new Geo(0); g.box(-.035, -.07, -.05, .035, .07, .05, C('#d8dde2')); return g.done() })()
const clipM = new THREE.InstancedMesh(clipG, mat, 900); clipM.frustumCulled = false; scene.add(clipM)
// powder off broken snow
const DUST = 700, dustG = new THREE.BufferGeometry(), dP = new THREE.BufferAttribute(new Float32Array(DUST*4), 4), dV = new Float32Array(DUST*4); let dustAt = 0
dustG.setAttribute('position', dP)
const dust = new THREE.Points(dustG, new THREE.ShaderMaterial({uniforms: {k: snow.material.uniforms.k}, transparent: true, depthWrite: false,
  vertexShader: `uniform float k; varying float a; void main(){ vec4 q = viewMatrix*vec4(position, 1.); gl_Position = projectionMatrix*q; float age = position.x > -9000. ? 1. : 0.; a = age; gl_PointSize = clamp(k*.16/-q.z, 1.5, 9.); }`,
  fragmentShader: `varying float a; void main(){ float d = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(.72, .78, .9, .38*a*smoothstep(1., .1, d)); }`})); dust.frustumCulled = false; dust.renderOrder = 5; scene.add(dust); dP.array.fill(-9999)
function puff(x, y, z, k, v = 3){ while (k--){ let i = dustAt++ % DUST; dP.array.set([x + (Math.random() - .5), y + Math.random()*.3, z + (Math.random() - .5), 1], i*4); dV.set([(Math.random() - .5)*v, Math.random()*v*.8, Math.random()*v*.6, .5 + Math.random()*.7], i*4) } }

// ==== dressing a house ====
let house = 19, R, usedMeshes = [], drag = null, pull = null, pulls = 3, score = 0, total = 0, round = 0, simOn = false, quiet = 0, settledAt = 0
const popWait = {t: 0}
let time = 0
async function dress(i){
  let ticket = dress.k = (dress.k || 0) + 1, g = await fetchHouse(i); if (ticket != dress.k) return
  W0 = SOLID[i] ||= solidOf(i, g); SOLID[i].gr0 ||= W0.gr.slice(); W0.gr.set(SOLID[i].gr0)
  house = i; R = rng(i + 3); for (let b of bodies) if (b.mesh) scene.remove(b.mesh)
  segs = []; ties = []; bodies = []; clips = []; n = 0; drag = pull = null; simOn = false; time = 0; popWait.t = 0; dP.array.fill(-9999)
  X = new Float64Array(9000); P0 = new Float64Array(9000); U = new Float64Array(9000); IM = new Float64Array(3000); CL = new Float32Array(3000); SH = new Float32Array(9000); FX = new Float64Array(9000); TX = new Float32Array(3000); ST = new Uint8Array(3000)
  let h = houses[i], mine = runs.filter(r => r.h == i && r.hooks[0].p.z > -14 && r.hooks[0].p.z < 14 && ['gutter', 'gable', 'rail', 'window', 'door', 'post'].includes(r.name)).map(r => ({name: r.name, pts: r.hooks.map(d => d.p.clone()), tight: r.hooks[0].tight}))
  let posts = 0; mine = mine.filter(r => r.name != 'post' || posts++ % 2 == 0 && posts < 6)
  // every edge gets one string, long edges a second looser one; ends are plugged into whatever starts nearby
  for (let r of mine.slice()) if (r.name == 'gutter' || r.name == 'gable'){
    let q = r.pts.map((p, k) => p.clone().add(V(0, k % 2 ? -1.5 : -.15, .12))); mine.push({name: 'swag', pts: q, tight: .16})
  }
  let used = new Set, k = 0, firstClip = p => p
  mine.sort((a, b) => b.pts[0].y - a.pts[0].y)
  while (used.size < mine.length){
    let r = mine.find(r => !used.has(r)), last = null, end = null
    while (r){
      used.add(r); let st = r.name == 'swag' ? [0, 16][k % 2] : r.name == 'gutter' || r.name == 'gable' ? [33, 17, 49][k % 3] : [0, 32, 48][k % 3]; k++   // type + 16*palette, type is 0 or 1
      let T = TYPES[st & 15], m = T.lb/32
      r.pts.forEach((p, j) => {
        let q = r.pts[Math.min(j + 1, r.pts.length - 1)], o = r.pts[Math.max(0, j - 1)], dir = q.clone().sub(o).normalize()
        let c = node(p.clone().add(V(0, 0, .08)), m, (r.name == 'swag' && j % 2 ? 0 : 5 + 5*R()), dir, st)
        if (last != null) span(last, c, j ? r.tight : .12, m, st)
        last = c; if (CL[c]) clips.push(c)
      })
      end = r.pts.at(-1); let best = 13; r = null
      for (let o of mine) if (!used.has(o)) for (let e of [0, 1]){ let d = (e ? o.pts.at(-1) : o.pts[0]).distanceTo(end); if (d < best) best = d, r = o, r.flip = e }
      if (r?.flip) r.pts.reverse()
    }
  }
  function span(a, b, tight, m, st){
    let A = V(...X.subarray(a*3, a*3 + 3)), B = V(...X.subarray(b*3, b*3 + 3)), L = A.distanceTo(B), c = Math.max(1, Math.round(L/.75)), prev = a
    for (let j = 1; j <= c; j++){
      let u = j/c, p = A.clone().lerp(B, u); p.y -= 4*u*(1 - u)*L*tight
      for (let t = 0; t < 6 && j < c && touch(p.x, p.y, p.z, .06); t++) p.x += hit.x*hit.d, p.y += hit.y*hit.d, p.z += hit.z*hit.d
      let q = j == c ? b : node(p, m*.75, 0, null, st); link(prev, q, 1.015); prev = q
    }
  }
  // tie things on
  let near = (x, y, z, max, clipOnly) => { let b = -1, bd = max; for (let j = 0; j < n; j++){ let d = Math.hypot(X[j*3] - x, X[j*3 + 1] - y, X[j*3 + 2] - z); if (d < bd && (!clipOnly || CL[j])) bd = d, b = j } return b }
  let tie = (b, j, at, L, F = 26) => { if (j < 0) return; let q = V(...at), w = q.clone().applyQuaternion(b.q).add(b.p), d = Math.hypot(X[j*3] - w.x, X[j*3 + 1] - w.y, X[j*3 + 2] - w.z); ties.push({b, j, at: q, L: Math.max(L, d*1.03), F, T: 0, cut: false}) }
  let wreath = itemShape('wreath', 0, 4, .72), star = itemShape('star', 4, 1.4, .62), deer = itemShape('deer', 6, 9, .55), bowS = itemShape('bow', 3, .6, .6)
  let boxes = [box(1.3, 1, '#8f2028', '#d9c48a'), box(1, 1.3, '#1c5a40', '#e8e4da'), box(1.1, .8, '#28508c', '#d9c48a')]
  let wins = slots.filter(s => s.h == i && s.type == 'win' && s.p.z > -12 && s.w > 1.4 && s.hgt > 2.5).slice(0, 7)
  for (let s of wins.filter((_, j) => j % 2 == 0 || wins.length < 5)){ let y = s.p.y + s.hgt*.62, b = thing(wreath, s.p.x + Math.sin(s.ry)*.25, y, s.p.z + Math.cos(s.ry)*.25, s.ry, {hold: 7, worth: 60, name: 'wreath'}); tie(b, near(b.p.x, b.p.y + .8, b.p.z, 5), [0, .68, 0], .3) }
  for (let s of slots.filter(s => s.h == i && s.type == 'door' && s.p.z > -12).slice(0, 1)){ let b = thing(wreath, s.p.x, s.p.y, s.p.z + .2, s.ry, {hold: 7, worth: 60, name: 'wreath'}); tie(b, near(b.p.x, b.p.y + .8, b.p.z, 6), [0, .68, 0], .3) }
  // ornaments hang off the loose string
  let hung = 0
  for (let j = 4; j < n - 4; j++) if (!CL[j] && X[j*3 + 1] > 9 && (j*7 + i) % 13 == 0 && hung < 12){
    let sh = hung++ % 2 ? star : bowS, x = X[j*3], y = X[j*3 + 1] - sh.e.y - .25, z = X[j*3 + 2] + .12, b = thing(sh, x - sh.c.x, y - sh.c.y, z - sh.c.z, 0, {hold: 0, worth: 25, hung: true, name: 'ornament'}); tie(b, j, [0, sh.e.y, 0], .2) }
  // roof: deer and a box or two on the porch roof, snow above every gutter
  for (let r of mine.filter(r => r.name == 'gutter' || r.name == 'gable' && Math.abs(r.pts[0].y - r.pts.at(-1).y) < 1)){
    let a = r.pts[0].x < r.pts.at(-1).x ? r.pts[0] : r.pts.at(-1), b = a == r.pts[0] ? r.pts.at(-1) : r.pts[0], w = b.x - a.x
    if (a.y < 18 && w > 12) for (let [u, sh, ry, lb] of [[.24, deer, .15], [.5, deer, .1], [.7, boxes[0], .3], [.8, boxes[1], -.2]]){
      let x = a.x + w*u, z = a.z - 1.9, y = topAt(x, z); if (y < a.y - 1 || y > a.y + 3) continue
      let d = thing(sh, x, y + .02, z, ry, {hold: 5, worth: sh == deer ? 120 : 60, name: sh == deer ? 'deer' : 'box', roof: 1}); tie(d, near(x, a.y, a.z, 6, true), [sh == deer ? .3 : 0, -sh.e.y*.4, 0], .5, 34)
    }
    for (let z = -.9; z > -5; z -= .95) for (let x = a.x + 1 + (z*7 % 1 + 1) % 1*.5; x < b.x - .9; x += 1.12){
      if (bodies.filter(b => b.lump).length >= MAXC) break
      let zz = a.z + z, y = topAt(x, zz), y2 = topAt(x, zz + .6); if (y < a.y - .4 || y > a.y + 5 || Math.abs(y - y2) > 1.2) continue
      if (bodies.some(d => !d.lump && d.roof && Math.abs(d.p.x - x) < 1.3 && Math.abs(d.p.z - zz) < 1.1)) continue
      body({p: V(x, y + .14, zz), q: new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), x*3), pts: [[0, 0, 0]], lump: true, lb: 7, r: .3, hold: 1e9, worth: 4, name: 'snow', s: .85 + .35*R(), edge: a.y})
    }
  }
  // yard: a snowman with a string round the neck, boxes, canes and a deer on the end of a line from the gutter
  let low = mine.filter(r => (r.name == 'gutter' || r.name == 'gable' || r.name == 'window') && r.pts[0].y < 18).sort((a, b) => b.pts[0].distanceTo(b.pts.at(-1)) - a.pts[0].distanceTo(a.pts.at(-1)))[0]
  let yard = (x, z) => groundY(x, z) - .05, mx = h.x0 + (h.x1 - h.x0)*.16, mz = h.f + 11, my = yard(mx, mz)
  let man = [['mb', -9, 2.1, 190], ['mm', 2.1, 3.9, 70], ['mh', 3.9, 9, 22]].map(([a, b, c, lb], j) => { let sh = cutMan(a, b, c, lb); return thing(sh, mx, my, mz, .1, {hold: [1e9, 40, 9][j], worth: [80, 80, 150][j], name: 'snowman', man: 1, r: [1.05, .82, .62][j]}) })
  let yd = [[thing(deer, h.x1 - 5.5, yard(h.x1 - 5.5, h.f + 9), h.f + 9, .3, {hold: 4, worth: 100, name: 'deer'}), .5]]
  for (let [j, x, z] of [[0, 9.5, 8], [1, 11, 8.6], [2, 10.1, 9.6]]) yd.push([thing(boxes[j], h.x1 - x, yard(h.x1 - x, h.f + z), h.f + z, x, {hold: 2, worth: 50, name: 'box'})])
  for (let j = 0; j < 4; j++){ let x = h.x0 + (h.x1 - h.x0)*.3 + j*1.5, z = h.f + 8.5; yd.push([thing(cane(), x, yard(x, z), z, 0, {hold: 3, worth: 40, name: 'cane'})]) }
  let line = (from, list) => { // a string down from the edge, on through the things in the yard
    let last = from; for (let b of list){ let p = b.p.clone().add(V(0, b.sh.e.y*.5, b.sh.e.z + .1)), c = node(p, .003, 0, null, 32); span(last, c, .03, .0012, 32); tie(b, c, [0, b.sh.e.y*.5, b.sh.e.z], .12, 30); last = c } }
  if (low){ let a = low.pts[0].x < low.pts.at(-1).x ? low.pts[0] : low.pts.at(-1), b = a == low.pts[0] ? low.pts.at(-1) : low.pts[0]
    line(near(b.x, b.y, b.z, 9, true), [yd[0][0], yd[2][0], yd[3][0], yd[1][0]]); line(near(a.x, a.y, a.z, 9, true), [man[2], ...yd.slice(4).map(d => d[0])]) }
  P0.set(X); clips = clips.filter(c => CL[c]); lost = []
  pulls = 3; score = 0; chainN = 0; view.x = h.x; hint('Grab a string and rip it down'); draw(); hud(); moon.position.x = h.x - 70; moon.target.position.x = h.x; moon.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = true
  let nx = seq[(seq.indexOf(i) + 1) % seq.length]; for (let j of [nx, i - 1, i + 1]) if (j >= 0 && j < N) fetchHouse(j)
  ready = true
}
const seq = [19, 20, 21, 22, 23]
let ready = false, lost = [], chainN = 0

// ==== the pull ====
function drop(b, by){
  if (b.down) return; b.down = true; b.still = false; b.calm = 0; b.by = by
  if (b.lump){ lost.push(b); tally(b.worth*(by ? 1 : 1), 'snow'); return }
  // knocked loose by something else that was falling counts more each time
  if (by) chainN++; tally(b.worth*(by ? 1 + chainN : 1), b.name)
}
function tally(v, name){ if (!pull) return; pull.v += v; score += v; if (name == 'clip') pull.clips++; else if (name != 'snow') pull.things++ }
function wakeBody(b, by){ if (b.roof && b.still) for (let d of bodies) if (d.lump && !d.down && !d.fuse && Math.hypot(d.p.x - b.p.x, d.p.z - b.p.z) < 2.2) d.fuse = .03 + Math.random()*.2; if (b.still){ b.still = false; b.calm = 0 } if (!b.down) drop(b, by) }
function pop(i, quietly){
  if (!CL[i]) return; CL[i] = 0; IM[i] = 32/(TYPES[ST[i] & 15].lb*.75); tally(10, 'clip')
  let x = X[i*3], y = X[i*3 + 1], z = X[i*3 + 2]
  lost.push({clip: 1, p: V(x, y, z), v: V((Math.random() - .5)*5, 2 + Math.random()*4, 3 + Math.random()*5), a: Math.random()*6, w: 9 + Math.random()*20})
  if (!quietly) sfx.pop(pull ? pull.clips : 0)
  // what the string was holding back
  for (let b of bodies) if (b.lump && !b.down && Math.abs(b.p.x - x) < 2 && Math.abs(b.edge - y) < 2.2 && b.p.z > z - 1.7 && Math.random() < .4) b.fuse = Math.min(b.fuse || 9, .05 + Math.random()*.25)
}
function moveBody(b, rx, ry, rz, nx, ny, nz, c, other){  // push point r by c along n, returns the lambda
  let cx = ry*nz - rz*ny, cy = rz*nx - rx*nz, cz = rx*ny - ry*nx, w = b.still ? 0 : b.im + (cx*cx + cy*cy + cz*cz)*b.ii, l = c/(w + other)
  if (!b.still){
    b.p.x += b.im*l*nx; b.p.y += b.im*l*ny; b.p.z += b.im*l*nz
    let q = b.q, k = .5*b.ii*l, ax = cx*k, ay = cy*k, az = cz*k, X = q.x, Y = q.y, Z = q.z, S = q.w
    q.x += ax*S + ay*Z - az*Y; q.y += ay*S + az*X - ax*Z; q.z += az*S + ax*Y - ay*X; q.w -= ax*X + ay*Y + az*Z; q.normalize()
  }
  return l
}
const rot = V(0, 0, 0)
let order = 1
function substep(){
  time += H; order = -order
  // ropes
  let air = Math.exp(-H*1.5)
  for (let i = 0; i < n; i++){
    let k = i*3; if (!IM[i]) continue
    U[k] *= air; U[k + 1] = U[k + 1]*air - G0*H; U[k + 2] *= air
    let s = Math.hypot(U[k], U[k + 1], U[k + 2]); if (s > 85) s = 85/s, U[k] *= s, U[k + 1] *= s, U[k + 2] *= s
    P0[k] = X[k]; P0[k + 1] = X[k + 1]; P0[k + 2] = X[k + 2]; X[k] += U[k]*H; X[k + 1] += U[k + 1]*H; X[k + 2] += U[k + 2]*H
  }
  for (let b of bodies){
    if (b.fuse && !b.down && (b.fuse -= H) <= 0){ drop(b, 0); b.vz = 1.5; for (let d of bodies) if (d.lump && !d.down && !d.fuse && Math.hypot(d.p.x - b.p.x, d.p.z - b.p.z) < 1.5 && Math.random() < .3) d.fuse = .06 + Math.random()*.2 }
    if (b.still) continue
    b.vy -= G0*H; let k = 1 - H*.12, a = 1 - H*.5; b.vx *= k; b.vy *= k; b.vz *= k; b.wx *= a; b.wy *= a; b.wz *= a
    b.pp.copy(b.p); b.qp.copy(b.q); b.p.x += b.vx*H; b.p.y += b.vy*H; b.p.z += b.vz*H
    let q = b.q, x = q.x, y = q.y, z = q.z, w = q.w, h = .5*H; q.x += h*(b.wx*w + b.wy*z - b.wz*y); q.y += h*(b.wy*w + b.wz*x - b.wx*z); q.z += h*(b.wz*w + b.wx*y - b.wy*x); q.w -= h*(b.wx*x + b.wy*y + b.wz*z); q.normalize()
  }
  for (let c of clips) FX[c*3] = FX[c*3 + 1] = FX[c*3 + 2] = 0
  // the hand: a spring between the cursor and the wire, so a jerk pulls harder than a steady draw
  if (drag){ let k = drag.i*3, dx = drag.x - X[k], dy = drag.y - X[k + 1], dz = drag.z - X[k + 2], d = Math.hypot(dx, dy, dz), w = IM[drag.i], l = Math.min(d/(w + 1/(HAND*H*H)), 70*H*H); drag.F += (l/H/H - drag.F)*.1; if (w && d > 1e-6) l *= w/d, X[k] += dx*l, X[k + 1] += dy*l, X[k + 2] += dz*l; else if (d > 1e-6) FX[k] += dx/d*l/H/H, FX[k + 1] += dy/d*l/H/H, FX[k + 2] += dz/d*l/H/H }
  let hh = H*H, worst = null
  for (let q = 0, m = segs.length; q < m; q++){
    let s = segs[order > 0 ? q : m - 1 - q]; if (s.cut) continue
    let a = s.a*3, b = s.b*3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], d = Math.hypot(dx, dy, dz), c = d - s.L
    if (c <= 0){ s.T *= .9; continue }
    let wa = IM[s.a], wb = IM[s.b], l = c/(wa + wb + s.L/(STIFF*hh)), f = l/hh; dx /= d; dy /= d; dz /= d
    X[a] += wa*l*dx; X[a + 1] += wa*l*dy; X[a + 2] += wa*l*dz; X[b] -= wb*l*dx; X[b + 1] -= wb*l*dy; X[b + 2] -= wb*l*dz
    s.T += (f - s.T)*.08
    if (CL[s.a]) FX[a] += dx*f, FX[a + 1] += dy*f, FX[a + 2] += dz*f
    if (CL[s.b]) FX[b] -= dx*f, FX[b + 1] -= dy*f, FX[b + 2] -= dz*f
    if (s.T > BREAK && (!worst || s.T > worst.T)) worst = s
  }
  if (worst){ worst.cut = true; sfx.snap(); if (pull) pull.snapped = true; let i = worst.a; if (drag) release('snap') }
  for (let t of ties){
    if (t.cut) continue
    rot.copy(t.at).applyQuaternion(t.b.q); let k = t.j*3, dx = X[k] - t.b.p.x - rot.x, dy = X[k + 1] - t.b.p.y - rot.y, dz = X[k + 2] - t.b.p.z - rot.z, d = Math.hypot(dx, dy, dz)
    if (d <= t.L){ t.T *= .9; continue }
    dx /= d; dy /= d; dz /= d; let l = moveBody(t.b, rot.x, rot.y, rot.z, dx, dy, dz, d - t.L, IM[t.j] + t.L/(STIFF*hh)), w = IM[t.j]*l; X[k] -= dx*w; X[k + 1] -= dy*w; X[k + 2] -= dz*w
    let f = l/hh; t.T += (f - t.T)*.08; if (CL[t.j]) FX[k] -= dx*f, FX[k + 1] -= dy*f, FX[k + 2] -= dz*f
    if (t.b.still && t.T > t.b.hold){ wakeBody(t.b, 0); if (t.b.name != 'ornament') sfx.thud(.12, 260) }
    if (t.T > t.F) t.cut = true
  }
  // clips: easy to peel away from the wall, hard to drag along the run
  popWait.t -= H
  for (let c of clips){
    if (!CL[c]) continue
    let k = c*3, along = FX[k]*SH[k] + FX[k + 1]*SH[k + 1] + FX[k + 2]*SH[k + 2], all = FX[k]*FX[k] + FX[k + 1]*FX[k + 1] + FX[k + 2]*FX[k + 2], peel = Math.max(0, all - along*along), e = (peel + along*along/9)/(CL[c]*CL[c])
    TX[c] += (Math.sqrt(e) - TX[c])*.12
    if (TX[c] > 1 && popWait.t <= 0){ pop(c); popWait.t = .009; for (let s of segs) if (s.a == c || s.b == c) s.T *= .8 }
  }
  // contacts
  for (let i = 0; i < n; i++) if (IM[i]){
    let k = i*3; if (!touch(X[k], X[k + 1], X[k + 2], .06)) continue
    let c = Math.min(hit.d, .05), nx = hit.x, ny = hit.y, nz = hit.z, mu = hit.kind == 1 ? .25 : .6; X[k] += nx*c; X[k + 1] += ny*c; X[k + 2] += nz*c
    let dx = X[k] - P0[k], dy = X[k + 1] - P0[k + 1], dz = X[k + 2] - P0[k + 2], q = dx*nx + dy*ny + dz*nz; dx -= q*nx; dy -= q*ny; dz -= q*nz; let d = Math.hypot(dx, dy, dz), f = d > 1e-9 ? Math.min(1, mu*c/d + .02) : 0
    X[k] -= dx*f; X[k + 1] -= dy*f; X[k + 2] -= dz*f
  }
  for (let i = 0; i < n; i++) if (IM[i]){ let k = i*3; U[k] = (X[k] - P0[k])/H; U[k + 1] = (X[k + 1] - P0[k + 1])/H; U[k + 2] = (X[k + 2] - P0[k + 2])/H }
  for (let b of bodies){
    if (b.still) continue
    let deep = 0, mx = 0, my = 0, mz = 0, kind = 0, inV = b.vx*0
    for (let a of b.pts){
      rot.set(a[0], a[1], a[2]).applyQuaternion(b.q); let x = b.p.x + rot.x, y = b.p.y + rot.y, z = b.p.z + rot.z
      if (!touch(x, y, z, b.lump ? b.r*.5 : .02)) continue
      let nx = hit.x, ny = hit.y, nz = hit.z, c = Math.min(hit.d, .035), k = hit.kind, mu = b.lump ? k == 1 ? .035 : .9 : k == 1 ? .22 : .7
      let l = moveBody(b, rot.x, rot.y, rot.z, nx, ny, nz, c, 0); if (c > deep) deep = c, mx = nx, my = ny, mz = nz, kind = k
      // friction against where this point was
      let r0 = tmpA.set(a[0], a[1], a[2]).applyQuaternion(b.qp); rot.set(a[0], a[1], a[2]).applyQuaternion(b.q); let dx = b.p.x + rot.x - b.pp.x - r0.x, dy = b.p.y + rot.y - b.pp.y - r0.y, dz = b.p.z + rot.z - b.pp.z - r0.z, q = dx*nx + dy*ny + dz*nz; dx -= q*nx; dy -= q*ny; dz -= q*nz
      let d = Math.hypot(dx, dy, dz); if (d > 1e-9) moveBody(b, rot.x, rot.y, rot.z, -dx/d, -dy/d, -dz/d, Math.min(d, mu*c + (b.lump && k == 3 ? d*.05 : 0)), 0)
    }
    let ox = b.vx, oy = b.vy, oz = b.vz
    b.vx = (b.p.x - b.pp.x)/H; b.vy = (b.p.y - b.pp.y)/H; b.vz = (b.p.z - b.pp.z)/H
    let q = b.q, o = b.qp, s = 2/H, wx = q.x*o.w - q.w*o.x - q.y*o.z + q.z*o.y, wy = q.y*o.w - q.w*o.y - q.z*o.x + q.x*o.z, wz = q.z*o.w - q.w*o.z - q.x*o.y + q.y*o.x, ww = q.w*o.w + q.x*o.x + q.y*o.y + q.z*o.z; if (ww < 0) s = -s
    b.wx = wx*s; b.wy = wy*s; b.wz = wz*s; let w = Math.hypot(b.wx, b.wy, b.wz); if (w > 24) w = 24/w, b.wx *= w, b.wy *= w, b.wz *= w
    if (deep){
      let vn = ox*mx + oy*my + oz*mz, now = b.vx*mx + b.vy*my + b.vz*mz, want = b.lump ? 0 : vn < -5 ? -vn*.22 : 0; if (now > want) want -= now, b.vx += mx*want, b.vy += my*want, b.vz += mz*want
      if (vn < -7 && time - (b.said || -1) > .12){ b.said = time; land(b, -vn, kind) }
    }
    let sp = Math.hypot(b.vx, b.vy, b.vz) + w*b.r*.4; if (deep && !b.lump) b.wx *= .985, b.wy *= .985, b.wz *= .985, b.vx *= .998, b.vz *= .998
    else if (b.hung) b.wx *= .996, b.wy *= .996, b.wz *= .996
    b.calm = sp < (b.hung ? 1.6 : .9) && (deep || b.hung) ? b.calm + (b.lump && kind == 1 ? H*.25 : H) : 0
    if (b.calm > .35){ b.still = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; if (b.lump && kind == 3) heap(b) }
  }
}
const tmpA = V(0, 0, 0)
// a lump that lands raises the snow under it, so a slide builds a pile
function heap(b){ let i = Math.round((b.p.x - W0.g0)*2), j = Math.round((b.p.z + 20)*2); for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++){ let k = (j + c)*W0.gx + i + a; if (k > 0 && k < W0.gr.length) W0.gr[k] += .22*Math.max(0, 1 - Math.hypot(a, c)/2.6) } }
function land(b, v, kind){
  if (b.lump){ if (kind == 3 || v > 14){ puff(b.p.x, b.p.y, b.p.z, 5, 5); sfx.whump(.05 + v*.004) } b.s = Math.max(.5, b.s*.93) }
  else { sfx.thud(Math.min(.5, .05 + v*.012*Math.min(2, b.lb/4)), b.man ? 70 : b.name == 'box' ? 150 : b.name == 'deer' ? 320 : 220, b.name == 'deer' || b.name == 'ornament'); if (kind == 3) puff(b.p.x, b.p.y - b.r, b.p.z, 4, 3) }
}
// things bump things, and knock clips out as they go by
function bumps(){
  let mv = bodies.filter(b => !b.still)
  for (let a of mv){
    let sp = Math.hypot(a.vx, a.vy, a.vz)
    for (let b of bodies){
      if (a == b || a.lump && b.lump || !b.still && b.lump && !a.lump) continue
      let r = a.r + b.r, dx = b.p.x - a.p.x, dy = b.p.y - a.p.y, dz = b.p.z - a.p.z; if (Math.abs(dx) > r || Math.abs(dy) > r || Math.abs(dz) > r) continue
      let d = Math.hypot(dx, dy, dz); if (d >= r || d < 1e-6) continue
      dx /= d; dy /= d; dz /= d; let vn = (a.vx - b.vx)*dx + (a.vy - b.vy)*dy + (a.vz - b.vz)*dz
      if (vn <= 0) continue
      let push = vn/(a.im + b.im)                      // momentum handed over, in pound-seconds
      if (b.still){ if (b.lump ? sp < 3 : push < b.hold*.055 + .05) { a.vx -= dx*vn*.6; a.vy -= dy*vn*.6; a.vz -= dz*vn*.6; continue } if (b.lump && !b.down){ b.fuse = Math.min(b.fuse || 9, .02); continue } let first = !b.down; wakeBody(b, 1); if (first && !b.hung) sfx.thud(.25, 180) }
      let j = push*1.2; a.vx -= dx*j*a.im; a.vy -= dy*j*a.im; a.vz -= dz*j*a.im; b.vx += dx*j*b.im; b.vy += dy*j*b.im; b.vz += dz*j*b.im
      let t = j*.35; b.wx += dz*t*b.im/b.r*.5; b.wz -= dx*t*b.im/b.r*.5; a.wx -= dz*t*a.im/a.r*.3; a.wz += dx*t*a.im/a.r*.3
      let c = Math.min(.03, (r - d)*.3); a.p.x -= dx*c; a.p.y -= dy*c; a.p.z -= dz*c
    }
    if (sp > 9 && a.lb > 1) for (let c of clips) if (CL[c]){ let k = c*3, r = a.r + .15; if (Math.abs(X[k] - a.p.x) < r && Math.abs(X[k + 1] - a.p.y) < r && Math.abs(X[k + 2] - a.p.z) < r + .4 && a.lb/32*sp > CL[c]*.42) pop(c) }
  }
}

// ==== picture ====
const lm = new THREE.Matrix4(), lq = new THREE.Quaternion(), ls = V(1, 1, 1), col0 = new THREE.Color('#ffd9a0')
function draw(){
  let nb = 0, nw = 0, ns = 0, P = bP.array, Q = bC.array, D = bD.array, L = wP.array
  let bulb = (x, y, z, c, s, i, pat) => { P[nb*3] = x; P[nb*3 + 1] = y; P[nb*3 + 2] = z; Q[nb*3] = c.r; Q[nb*3 + 1] = c.g; Q[nb*3 + 2] = c.b; D[nb*4] = s; D[nb*4 + 1] = i; D[nb*4 + 2] = pat; D[nb*4 + 3] = -100; nb++ }
  let splat = (x, y, z, c, pow, r, i, pat) => { let A = sP.array, B = sC.array, E = sD.array; A[ns*3] = x; A[ns*3 + 1] = y; A[ns*3 + 2] = z; B[ns*3] = c.r*pow; B[ns*3 + 1] = c.g*pow; B[ns*3 + 2] = c.b*pow; E[ns*4] = r; E[ns*4 + 1] = i; E[ns*4 + 2] = pat; E[ns*4 + 3] = -100; ns++ }
  for (let l of lights) if (Math.abs(l.p.x - view.x) < 90) splat(l.p.x, l.p.y, l.p.z, l.col, l.power*(l.h < 0 || l.h == house ? 1 : .2), l.r, 0, 0)
  let run = 0, idx = 0, since = 0
  for (let s of segs){
    if (s.cut) continue
    let a = s.a*3, b = s.b*3; for (let k = 0; k < 3; k++) L[nw*6 + k] = X[a + k], L[nw*6 + 3 + k] = X[b + k]; nw++
    let T = TYPES[ST[s.b] & 15], cols = PCOL[ST[s.b] >> 4]; run += s.L; since += s.L
    while (run > T.gap){ run -= T.gap; let u = clamp(1 - run/s.L, 0, 1), x = X[a] + (X[b] - X[a])*u, y = X[a + 1] + (X[b + 1] - X[a + 1])*u, z = X[a + 2] + (X[b + 2] - X[a + 2])*u, c = cols[idx % cols.length]
      bulb(x, y - .06, z + .03, c, T.s, idx, (T.shape || 0)*8); idx++; if (since > 1.9) splat(x, y, z + .2, c, T.power, 6, idx, 0), since = 0 }
  }
  for (let t of ties) if (!t.cut){ rot.copy(t.at).applyQuaternion(t.b.q).add(t.b.p); let k = t.j*3; L.set([X[k], X[k + 1], X[k + 2], rot.x, rot.y, rot.z], nw++*6) }
  let nl = 0
  for (let b of bodies){
    if (b.lump){ ls.setScalar(b.s); lumps.setMatrixAt(nl++, lm.compose(b.p, b.q, ls)); continue }
    b.mesh.matrix.compose(b.p, b.q, ls.setScalar(1)); b.mesh.matrixWorldNeedsUpdate = true
    b.sh.bulbs.forEach((d, i) => { rot.copy(d.p).applyMatrix4(b.mesh.matrix); let c = d.col ||= new THREE.Color().setStyle(d.c, THREE.LinearSRGBColorSpace); if (d.s > .02) bulb(rot.x, rot.y, rot.z, c, d.s, i, 0); if (i % 9 == 0) splat(rot.x, rot.y, rot.z, c, .4, 5, i, 0) })
  }
  lumps.count = nl; lumps.instanceMatrix.needsUpdate = true
  let nc = 0; ls.setScalar(1)
  for (let c of clips) if (CL[c] && nc < 900) clipM.setMatrixAt(nc++, lm.makeTranslation(X[c*3], X[c*3 + 1] + .04, X[c*3 + 2] - .02))
  for (let d of lost) if (d.clip && nc < 900) clipM.setMatrixAt(nc++, lm.compose(d.p, lq.setFromAxisAngle(rot.set(.6, .5, .62), d.a), ls))
  clipM.count = nc; clipM.instanceMatrix.needsUpdate = true
  bulbG.instanceCount = nb; wireG.setDrawRange(0, nw*2); splatG.instanceCount = ns
  for (let [a, n] of [[bP, nb*3], [bC, nb*3], [bD, nb*4], [wP, nw*6], [sP, ns*3], [sC, ns*3], [sD, ns*4]]){ a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true }
}

let W = 1, HH = 1, view = {x: houses[START].x}, dist = 100
const over = $('#over'), ctx = over.getContext('2d'), ray = new THREE.Raycaster()
function resize(){
  W = innerWidth; HH = innerHeight; renderer.setPixelRatio(dpr); renderer.setSize(W, HH, false); bulbM.uniforms.pxr.value = dpr; over.width = W*dpr; over.height = HH*dpr
}
let camX = houses[START].x, topY = houses[START].top
function place(){
  // stand on the far sidewalk: house, yard and the panel all in view
  let need = W < HH ? 34 : Math.max(44, 46*W/HH), vh = need*HH/W, eye = 11; dist = vh/2/Math.tan(13*Math.PI/180)
  cam.fov = 26; cam.aspect = W/HH; cam.position.set(camX, eye + dist*.07, dist + 3); cam.lookAt(camX, eye, 0); cam.updateProjectionMatrix()
  cam.updateMatrixWorld(); topY += (houses[house].top - topY)*.08; rot.set(camX, topY + 1.5, 0).project(cam); cam.projectionMatrix.elements[9] = rot.y - (W < HH ? .62 : 1.05); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld()
  uX.value = Math.round(camX/25)*25 - XW/2; let q = snow.material.uniforms; q.k.value = HH*dpr*.5*cam.projectionMatrix.elements[5]; q.box.value.set(vh*W/HH*1.4 + 10, Math.max(50, vh*1.2), 60); q.mid.value.set(camX, 14, 30)
  sky.position.x = camX; sky.material.uniforms.asp.value = W/HH
}
const toScreen = (x, y, z) => { rot.set(x, y, z).project(cam); return [(rot.x + 1)*W/2, (1 - rot.y)*HH/2] }

// ==== hands ====
let mouse = [-99, -99], hover = -1
function pick(x, y, R){ let b = -1, bd = R*R; for (let i = 0; i < n; i++){ let [a, c] = toScreen(X[i*3], X[i*3 + 1], X[i*3 + 2]), d = (a - x)**2 + (c - y)**2; if (d < bd) bd = d, b = i } return b }
function aim(x, y){
  mouse = [x, y]; if (!drag) return
  // the further you draw it, the further it comes out from the house toward you
  let px = Math.hypot(x - drag.sx, y - drag.sy)*cam.position.z/(HH*.5*cam.projectionMatrix.elements[5]), z = drag.z0 + Math.min(13, px*.55)
  rot.set(x/W*2 - 1, 1 - y/HH*2, .5).unproject(cam).sub(cam.position); let t = (z - cam.position.z)/rot.z
  drag.x = cam.position.x + rot.x*t; drag.y = cam.position.y + rot.y*t; drag.z = z; if (px > .7 && !drag.t) drag.t = .001
}
canvas.addEventListener('pointerdown', e => {
  sfx.start(); if (!ready || drag || pulls < 1) return
  let i = pick(e.clientX, e.clientY, e.pointerType == 'mouse' ? 26 : 38); if (i < 0) return
  try { canvas.setPointerCapture(e.pointerId) } catch (e){}
  drag = {i, id: e.pointerId, sx: e.clientX, sy: e.clientY, z0: X[i*3 + 2], F: 0, t: 0, x: X[i*3], y: X[i*3 + 1], z: X[i*3 + 2]}
  pull = {v: 0, clips: 0, things: 0}; chainN = 0; simOn = true; quiet = 0; hint(''); aim(e.clientX, e.clientY); hud()
})
canvas.addEventListener('pointermove', e => { if (!drag) hover = ready && pulls ? pick(e.clientX, e.clientY, 26) : -1; if (!drag || drag.id == e.pointerId) aim(e.clientX, e.clientY) })
for (let k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, e => { if (drag?.id == e.pointerId) release() })
const GRIP = 2.6
function release(why){
  if (!drag) return; drag = null; hover = -1
  if (pull.clips || pull.things || pull.snapped){ pulls--; hint(why == 'snap' ? 'The wire broke' : '') } else hint('Pull harder, away from the wall')
  hud()
}
function finish(){ if (pulls < 1 && !finish.done){ finish.done = true; hint(round == seq.length - 1 ? 'That was the last house' : ''); hud() } }

// ==== panel ====
const slot = (name) => { let d = document.createElement('div'); d.className = 's'; d.innerHTML = `<b>${name}</b><span></span>`; d.set = v => { let s = d.lastChild; v = String(v); if (s.textContent != v) s.textContent = v }; return d }
const F = {pulls: slot('pulls'), clips: slot('clips'), things: slot('things'), chain: slot('chain'), pull: slot('this pull'), house: slot('house'), total: slot('total')}
const button = (t, f) => { let b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.onclick = () => { sfx.start(); f(); b.blur() }; return b }
const again = button('again', () => { finish.done = false; dress(house) }), next = button('next', () => { finish.done = false; total += score; score = 0; round = (round + 1) % seq.length; if (!round) total = 0; ready = false; dress(seq[round]) }), snd = button('sound', () => { sfx.off = !sfx.off; snd.style.color = sfx.off ? '#666' : '' })
{ let a = document.createElement('div'), b = document.createElement('div'); a.className = b.className = 'r'; a.append(F.pulls, F.clips, F.things, F.chain, snd); b.append(F.pull, F.house, F.total, again, next); $('#hud').append(a, b) }
function hud(){
  F.pulls.set(pulls + ' left'); F.clips.set(pull ? pull.clips : 0); F.things.set(pull ? pull.things : 0); F.chain.set(chainN); F.pull.set((pull ? pull.v : 0).toLocaleString()); F.house.set(score.toLocaleString()); F.total.set((total + score).toLocaleString()); next.disabled = !finish.done
}
function hint(t){ let h = $('#hint'); if (t) h.textContent = t; h.classList.toggle('on', !!t) }

// ==== sound: short knocks and clicks made on the spot ====
const sfx = {
  off: false, last: {},
  start(){ let A = window.AudioContext || window.webkitAudioContext; if (!A) return; if (this.a){ if (this.a.state != 'running') this.a.resume(); return } let a = this.a = new A(), b = this.b = a.createBuffer(1, a.sampleRate*.4, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random()*2 - 1; this.out = a.createDynamicsCompressor(); this.out.connect(a.destination) },
  hitn(vol, freq, q, len, type = 'bandpass'){ let a = this.a; if (!a || this.off) return; let t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); s.connect(f); f.connect(g); g.connect(this.out); s.start(t, Math.random()*.2, len + .02) },
  tone(vol, f0, f1, len){ let a = this.a; if (!a || this.off) return; let t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + len + .02) },
  gate(k, s){ let t = performance.now(); if (t - (this.last[k] || 0) < s) return false; return this.last[k] = t },
  pop(k){ if (!this.gate('pop', 14)) return; this.hitn(1.1, 1900 + Math.random()*900 + Math.min(k, 40)*22, 3.5, .035); this.tone(.16, 420 + Math.random()*120, 190, .03) },
  snap(){ this.hitn(1.6, 3200, .8, .05, 'highpass'); this.hitn(1.4, 900, 1, .12); this.tone(.4, 700, 90, .1) },
  thud(v, f, rattle){ if (!this.gate('thud' + f, 40)) return; this.tone(v*1.3, f, f*.45, .11); this.hitn(v, f*3, 1, .06); if (rattle) for (let k of [0, 1]) this.hitn(v*.5, 3800 + k*1700, 14, .1) },
  whump(v){ if (!this.gate('w', 45)) return; this.hitn(Math.min(.8, v*4), 210, .7, .16, 'lowpass'); this.tone(v*2, 85, 45, .13) }
}

// ==== frame ====
let last = performance.now(), ms = 0, msMax = 0, acc = 0, wasSim = false
function step(dt){
  let t0 = performance.now(); acc = Math.min(acc + dt, .05)
  while (acc >= 1/60){
    acc -= 1/60
    if (drag?.t){ drag.t += 1/60; if (drag.t > GRIP) release() }
    for (let i = 0; i < SUB; i++){ substep(); if (i % 3 == 2) bumps() }
    for (let d of lost) if (d.clip && !d.rest){ d.v.y -= G0/60; d.p.addScaledVector(d.v, 1/60); d.a += d.w/60; if (touch(d.p.x, d.p.y, d.p.z, .03)){ d.p.y += hit.y*hit.d; d.p.z += hit.z*hit.d; if (hit.kind == 3) d.rest = true; else d.v.multiplyScalar(.4), d.v.z += 1.5 } }
    let D = dP.array; for (let i = 0; i < DUST; i++) if (D[i*4] > -9000){ dV[i*4 + 1] -= 7/60; for (let k = 0; k < 3; k++) D[i*4 + k] += dV[i*4 + k]/60; if ((dV[i*4 + 3] -= 1/60) < 0) D[i*4] = -9999 } dP.needsUpdate = true
    let live = bodies.some(b => !b.still || b.fuse && !b.down), fast = 0; for (let i = 0; i < n; i++) if (IM[i] && Math.hypot(U[i*3], U[i*3 + 1], U[i*3 + 2]) > 1.2) fast++
    quiet = drag || live || fast > 6 ? Math.max(0, quiet - .004) : quiet + 1/60; settledAt = drag ? 0 : settledAt + 1/60
    if (!drag && (quiet > .5 || settledAt > 4.5)){ if (quiet > .5 || settledAt > 12) simOn = false; finish() }
  }
  let m = performance.now() - t0; ms += (m - ms)*.05; msMax = Math.max(msMax, m)
}
function frame(now){
  requestAnimationFrame(frame); let dt = Math.min(.05, (now - last)/1000); last = now; uTime.value += dt
  camX += (view.x - camX)*Math.min(1, dt*5); if (Math.abs(view.x - camX) < .01) camX = view.x; place()
  if (ready && simOn){ step(dt); draw(); hud(); renderer.shadowMap.needsUpdate = true }
  splatM.uniforms.ground.value = 0; renderer.setRenderTarget(frontRT); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(splatScene, flat)
  splatM.uniforms.ground.value = 1; renderer.setRenderTarget(groundRT); renderer.clear(); renderer.render(splatScene, flat); renderer.setRenderTarget(null); renderer.render(scene, cam)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, HH)
  let at = drag ? drag.i : hover
  if (ready && at >= 0 && at < n){
    let [x, y] = toScreen(X[at*3], X[at*3 + 1], X[at*3 + 2]), T = 0; if (drag) for (let s of segs) if (!s.cut && s.T > T) T = s.T; let u = Math.min(1, T/BREAK)
    ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke()
    if (drag){ // how close the wire is to breaking, and how long your grip lasts
      ctx.fillStyle = '#000'; ctx.fillRect(x + 18, y - 16, 62, 14); ctx.fillStyle = u > .75 ? '#ff4a35' : '#fff'; ctx.fillRect(x + 20, y - 14, 58*u, 6); ctx.fillStyle = '#888'; ctx.fillRect(x + 20, y - 6, 58*(1 - drag.t/GRIP), 2)
    }
  }
}
addEventListener('resize', resize); resize(); place(); hud(); requestAnimationFrame(frame); dress(START)
window.__yank = {toScreen, step, dress, reset(){ finish.done = false }, get ready(){ return ready }, get S(){ return {n, segs, ties, bodies, clips, CL, X, U, pull, pulls, score, total, simOn, drag, chainN, house, ms, msMax, time} }}
