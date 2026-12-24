// Orthographic ink-line renderer. Pass 1 writes colour + face id, pass 2 finds the
// edges between faces and inks them, pass 3 (idle only) box-filters a 2x image down.
window.makeGL = function(canvas, hdr, buf){
  var gl = canvas.getContext('webgl2', {antialias: false, alpha: false, preserveDrawingBuffer: true})
  if (!gl) return null

  // --- unpack
  var o = 0, nv = hdr.verts, nf = hdr.faces, nt = hdr.trees
  var take = (T, n) => { var a = new T(buf, o, n); o += Math.ceil(n*T.BYTES_PER_ELEMENT/4)*4; return a }
  var vp = take(Int16Array, nv*3), cnt = take(Uint16Array, nf), di = take(Int32Array, hdr.idx), fd = take(Float32Array, nf*12), tr = take(Int16Array, nt*4)
  var verts = new Int16Array(nv*4), vf = new Uint32Array(nv)
  for (var f = 0, v = 0; f < nf; f++) for (var k = 0; k < cnt[f]; k++, v++) vf[v] = f
  for (var i = 0; i < nv; i++) for (var c = 0; c < 3; c++) verts[i*4 + c] = vp[c*nv + i]
  var idx = new Uint32Array(di.length), acc = 0
  for (i = 0; i < di.length; i++) idx[i] = acc += di[i]
  var TW = 2048, TH = Math.ceil(nf*3/TW), ft = new Float32Array(TW*TH*4)
  for (f = 0; f < nf; f++) for (c = 0; c < 12; c++) ft[f*12 + c] = fd[c*nf + f]
  var trees = new Float32Array(nt*4)
  for (i = 0; i < nt; i++) for (c = 0; c < 4; c++) trees[i*4 + c] = tr[c*nt + i]/10

  var head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D uF; uniform vec2 uR, uFw, uC, uHalf; uniform float uSP, uCP, uZE, uPx;
vec4 F(uint f, int k){ int i = int(f)*3 + k; return texelFetch(uF, ivec2(i%2048, i/2048), 0); }
vec3 view(vec3 p){ float fw = dot(p.xy, uFw), z = p.z*uZE; return vec3(dot(p.xy, uR), fw*uSP + z*uCP, -fw*uCP + z*uSP); }
vec4 clip(vec3 v){ return vec4((v.xy - uC)/uHalf, -v.z/9000., 1.); }
float hs(vec2 p){ p = fract(p*vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
`
  var faceVS = head + `
layout(location=0) in vec4 aP; layout(location=1) in uint aF;
flat out uint vF; out vec3 vP;
void main(){ vF = aF; vP = aP.xyz*.1; if ((int(F(aF, 0).x + .5) & 3) == 2) vP.z = vP.z*.02 - 1.; gl_Position = clip(view(vP)); }`
  var faceFS = head + `
flat in uint vF; in vec3 vP; layout(location=0) out vec4 oC; layout(location=1) out uint oF;
const vec3 ROOF[6] = vec3[6](vec3(252,250,244),vec3(236,199,160),vec3(240,226,241),vec3(226,205,176),vec3(250,249,246),vec3(190,182,168));
const vec3 LIT[6] = vec3[6](vec3(238,230,214),vec3(222,172,124),vec3(224,200,226),vec3(205,176,140),vec3(236,233,226),vec3(190,182,168));
const vec3 DIM[6] = vec3[6](vec3(205,194,176),vec3(184,134,92),vec3(190,162,194),vec3(172,142,108),vec3(210,206,198),vec3(190,182,168));
const vec3 GRD[18] = vec3[18](vec3(203,222,240),vec3(255),vec3(240,233,219),vec3(248,245,237),vec3(216,235,219),vec3(203,229,209),vec3(196,225,206),vec3(226,222,212),vec3(247,229,203),vec3(236,226,205),vec3(226,238,214),vec3(240,229,211),vec3(226,205,229),vec3(255,253,247),vec3(233,156,150),vec3(150,175,213),vec3(236,226,205),vec3(255));
const vec3 INK = vec3(62,54,44);
void main(){
  oF = vF; vec4 a = F(vF,0), b = F(vF,1), c = F(vF,2);
  int code = int(a.x+.5), kind = code & 3, ex = (code>>2) & 3, st = (code>>4) & 15, tone = code>>8; float px = uPx;
  if (kind == 2){ oC = vec4(GRD[code>>4]/255., 1.); return; }
  vec2 n = vec2(cos(a.y), sin(a.y)); if (kind == 1 && dot(n, uFw) > 0.) n = -n; float sd = c.w; vec3 col; tone = min(tone, 5);
  if (kind == 0){
    col = ROOF[tone];
    if (a.z < .985){
      float lit = dot(n, normalize(uR*.6 - uFw*.8)); col *= .9 + .09*lit;
      float sp = max(1.5, px*3.2), k = fract(dot(vP.xy, n)/sp);
      if (px < 2.2 && k < min(.5, px*.55/sp)) col *= .8;
    } else {
      col *= 1. - .018*sd;
      if (px < .8 && hs(floor(vP.xy/.9) + 4000.) > .985) col *= .88;
    }
    oC = vec4(col/255., 1.); return;
  }
  float t = smoothstep(-.14, .14, dot(n, uR));
  col = mix(DIM[tone], LIT[tone], t)*(1. - .05*(sd - .5));
  vec2 ax = vec2(-n.y, n.x); float u = dot(vP.xy, ax) - b.x, z = vP.z, W = b.y, top = b.z, bot = b.w, fh = c.x, bw = abs(c.y), dk = .5 + .06*t, ink = 0.;
  float sp = 3.2*px, hatch = fract(z/sp);
  if (st == 7){
    if (px < .9 && (fract(u/1.1) < .3 || abs(mod(z - bot, 4.) - 2.) < .25)) ink = .35;
  } else if (ex == 0 || st == 0){
    if (t < .5 && hatch < .28) ink = .16;
  } else {
    float nb = max(1., floor((W - 1.2)/bw + .5)), w = W/nb, fu = fract(u/w), nf = floor(z/fh), fz = z/fh - nf, topc = top - z;
    bool front = ex == 2, base = front && z < fh*1.05;
    float a0 = .27, a1 = .73, b0 = .24, b1 = .76;
    if (st == 1){ float hw = min(.36, 1.7/w); a0 = .5 - hw; a1 = .5 + hw; }
    else if (st == 6){ a0 = .16; a1 = .84; }
    else if (st == 2){ a0 = .10; a1 = .90; b0 = .34; b1 = .80; }
    else if (st == 3){ a0 = .05; a1 = .95; b0 = .12; b1 = .92; }
    else if (st == 4){ a0 = .33; a1 = .67; b0 = .18; b1 = .86; }
    else if (st == 5){ a0 = .25; a1 = .75; b0 = .15; b1 = .80; }
    else if (st == 8){ a0 = .20; a1 = .80; b0 = .10; b1 = .93; }
    if (!front && ex == 1 && (st == 1 || st == 6)){ b0 = .28; b1 = .70; }
    if (ex == 3 && hs(vec2(floor(u/w) + sd*91., 3.)) > .35){ a0 = 2.; a1 = 2.; }
    float lim = front ? 3.2 : 1.6;
    bool iw = fu > a0 && fu < a1 && fz > b0 && fz < b1 && topc > lim;
    if (iw && st == 4){ float cu = (fu - .5)/(a1 - .5), q = (fz - b1 + .25)/.25; if (q > 0. && cu*cu + q*q > 1.) iw = false; }
    float fade = clamp((w*(a1 - a0)/px - .5)/1.2, 0., 1.);
    if (base && st != 3) iw = (bw > 8. || tone == 2) ? (fu > .06 && fu < .94 && fz > .08 && fz < .72) : (fu > a0 - .03 && fu < a1 + .03 && fz > .1 && fz < .72);
    float area = a0 > 1. ? 0. : (a1 - a0)*(b1 - b0), low = area*.55*(1. - fade);
    if (iw){
      ink = (st == 3 ? .33 : dk)*fade + low;
      if (st == 3) ink *= .8 + .4*hs(vec2(floor(u/w) + a.w, nf));
      if (px < .6 && (st == 1 || st == 2 || st == 6)){
        float mid = (fz - b0)/(b1 - b0), mu = (fu - a0)/(a1 - a0);
        if (abs(mid - .5)*(b1 - b0)*fh < .28 || (st != 1 && abs(mu - .5)*(a1 - a0)*w < .28)) ink *= .35;
      }
    } else {
      ink = low;
      if (px < .6 && st == 1 && fu > a0 - .04 && fu < a1 + .04 && fz > b0 - .06 && fz <= b0 && topc > lim && z > fh) ink = .22;
      if (st == 3 && px < 1.2 && fz < .06) ink = .2;
    }
    if (front && px < 1.6 && (st == 1 || st == 6)){
      if (top > 28. && abs(z - fh*1.08) < max(.25, px*.3)) ink = max(ink, .42);
      if (c.y > 0. && bot < 5. && topc > 2.4 && topc < 2.4 + max(.4, px*.5)) ink = max(ink, .6);
      if (c.y > 0. && bot < 5. && topc < 2.4 && px < .6 && fract(u/1.6) < .4) ink = max(ink, .28);
    }
    if (t < .5 && !iw && px < 1.6 && hatch < .26) ink = max(ink, .12);
  }
  oC = vec4(mix(col, INK, min(.85, ink))/255., 1.);
}`
  var treeVS = head + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 aT; out vec2 vQ; flat out vec4 vT; flat out float vS;
void main(){
  vec3 v = view(vec3(aT.xy, 0.)); float h = aT.z*uZE*uCP, r = aT.w; vS = fract(aT.x*7.13 + aT.y*3.7);
  float y0 = 0., y1 = max(h + r*.3, r*2.2); vQ = vec2(aQ.x*r*1.15, mix(y0, y1, aQ.y*.5 + .5)); vT = vec4(h, r, 0., 0.);
  v.xy += vQ; v.z += vQ.y*uSP/uCP + r*1.15; gl_Position = clip(v);
}`
  var treeFS = head + `
in vec2 vQ; flat in vec4 vT; flat in float vS; layout(location=0) out vec4 oC; layout(location=1) out uint oF;
void main(){
  float r = vT.y, cy = max(vT.x - r*.72, r*1.15); vec2 p = vec2(vQ.x, vQ.y - cy)/r; float q = length(p), an = atan(p.y, p.x), nl = 7. + floor(vS*4.);
  float e = .93 + .1*abs(sin(an*nl*.5 + vS*9.)) - .04*sin(an*3. + vS*20.); vec3 c;
  if (q < e){
    float l = p.x*.75 - p.y*.65, t = hs(floor(vec2((vQ.x + vS*50.)/.9 + .6*sin(vQ.y*2.), (vQ.y + vQ.x*.35)/.8)) + 500.);
    if ((e - q)*r < max(uPx*.9, .35)) c = vec3(92,146,120);
    else if (uPx < .8 && t > .955 - .5*max(0., l)) c = vec3(112,164,137);
    else if (l + .35*(t - .5) > .42) c = vec3(146,194,168);
    else if (l + .4*(t - .5) < -.3) c = vec3(217,238,223);
    else c = vec3(181,218,196);
  } else if (abs(vQ.x) < max(.55, uPx*.35) && vQ.y < cy) c = vec3(112,120,98);
  else discard;
  oC = vec4(c/255., 1.); oF = 0xFFFFFFFEu;
}`
  var quadVS = `#version 300 es
in vec2 aQ; out vec2 vU; void main(){ vU = aQ*.5 + .5; gl_Position = vec4(aQ, 0., 1.); }`
  var inkFS = head + `
uniform sampler2D uCol, uDep; uniform usampler2D uId; uniform vec2 uRes; uniform float uLw; out vec4 oC;
const uint NONE = 0xFFFFFFFFu, TREE = 0xFFFFFFFEu;
ivec2 lim; vec2 ftp;
vec3 vn(vec4 a){ vec2 n = vec2(cos(a.y), sin(a.y))*sqrt(max(0., 1. - a.z*a.z)); float f = dot(n, uFw), z = a.z/uZE; vec3 v = normalize(vec3(dot(n, uR), f*uSP + z*uCP, -f*uCP + z*uSP)); return v.z < 0. ? -v : v; }
// x: strength of the line between this pixel and its neighbour, y: 1 when it is a soft (ground) line
vec2 line(ivec2 p, ivec2 d, uint f, vec4 fa, vec3 nf, float zf){
  ivec2 q = clamp(p + d, ivec2(0), lim); uint g = texelFetch(uId, q, 0).r; if (g == f) return vec2(0.);
  bool sf = f >= TREE, sg = g >= TREE; if (sf && sg) return vec2(0.);
  float zg = -(texelFetch(uDep, q, 0).r*2. - 1.)*9000.;
  if (f == TREE || g == TREE) return (f == TREE) == (zf > zg) ? vec2(0.) : vec2((f == TREE ? int(F(g,0).x + .5) : int(fa.x + .5)) % 4 == 2 ? 0. : .9, 0.);
  if (sf || sg) return vec2(0.);
  vec4 ga = F(g, 0); int kf = int(fa.x + .5), kg = int(ga.x + .5); bool ff = (kf & 3) == 2, gf = (kg & 3) == 2;
  if (ff && gf){ int s = max(kf>>4, kg>>4), m = min(kf>>4, kg>>4); if (s == 12 || s == 14 || s == 15 || kf>>4 == kg>>4 && s != 3) return vec2(0.); if (s == 13 && (m == 1 || m == 3)) return vec2(0.); return vec2(.8, 1.); }
  if (ff != gf) return vec2(abs(zf - zg) < 25. ? .8 : 1.15, 0.);
  int tf = kf>>8, tg = kg>>8; vec3 ng = vn(ga); vec3 dv = vec3(vec2(d)*ftp, zg - zf); float gap = min(abs(dot(nf, dv)), abs(dot(ng, dv))), nn = dot(nf, ng);
  if (gap < 1.0){
    if (fa.w != ga.w) return vec2(nn > .97 ? .7 : .85, 0.);
    if (nn > .9 || tf == 5 || tg == 5) return vec2(0.);
    return vec2(tf == 3 ? .35 : .7, 0.);
  }
  if (tf == 3 && tg == 3) return vec2(.35, 0.);
  float dz = abs(zf - zg); return vec2(dz < 8. ? .7 : dz < 50. ? 1. : 1.3, 0.);
}
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy); lim = ivec2(uRes) - 1; ftp = 2.*uHalf/uRes;
  vec3 col = texelFetch(uCol, p, 0).rgb; uint f = texelFetch(uId, p, 0).r; float zf = -(texelFetch(uDep, p, 0).r*2. - 1.)*9000.;
  vec4 fa = f >= TREE ? vec4(0.) : F(f, 0); vec3 nf = f >= TREE ? vec3(0) : vn(fa); vec2 e = vec2(0.); float soft = 0.;
  // walk outwards: a line of weight w (css px) shows where its edge is within w/2
  int n = int(ceil(uLw*.72)); float best = 0.;
  for (int k = 1; k <= n; k++) for (int i = 0; i < 4; i++){
    ivec2 d = i == 0 ? ivec2(k,0) : i == 1 ? ivec2(-k,0) : i == 2 ? ivec2(0,k) : ivec2(0,-k);
    vec2 l = line(p, d, f, fa, nf, zf); float cov = clamp(l.x*uLw*.5 - float(k) + 1., 0., 1.);
    if (l.y > .5) soft = max(soft, cov); else best = max(best, cov*min(1., .55 + l.x*.4));
  }
  col = mix(col, col*vec3(.70,.74,.70), soft*(1. - best)); oC = vec4(mix(col, vec3(58,50,42)/255., best*.84), 1.);
}`
  var outFS = `#version 300 es
precision highp float; uniform sampler2D uT; uniform vec2 uS; in vec2 vU; out vec4 oC;
void main(){ vec2 d = uS*.25; oC = (texture(uT, vU + d) + texture(uT, vU - d) + texture(uT, vU + vec2(d.x, -d.y)) + texture(uT, vU + vec2(-d.x, d.y)))*.25; }`

  function prog(vs, fs){
    var p = gl.createProgram()
    ;[[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(d => {
      var s = gl.createShader(d[0]); gl.shaderSource(s, d[1]); gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
    })
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
    for (var i = 0; i < n; i++){ var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name) }
    return {p, u}
  }
  var pf = prog(faceVS, faceFS), pt = prog(treeVS, treeFS), pi = prog(quadVS, inkFS), po = prog(quadVS, outFS)
  var buffer = (t, d) => { var b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b }

  var vaoF = gl.createVertexArray(); gl.bindVertexArray(vaoF)
  buffer(gl.ARRAY_BUFFER, verts); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 8, 0)
  buffer(gl.ARRAY_BUFFER, vf); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, 0)
  buffer(gl.ELEMENT_ARRAY_BUFFER, idx)
  var quad = new Float32Array([-1,-1, 1,-1, -1,1, 1,1])
  var vaoT = gl.createVertexArray(); gl.bindVertexArray(vaoT)
  buffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  buffer(gl.ARRAY_BUFFER, trees); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1)
  var vaoQ = gl.createVertexArray(); gl.bindVertexArray(vaoQ)
  buffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  var tex = () => { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); var P = (a, b) => gl.texParameteri(gl.TEXTURE_2D, a, b)
    P(gl.TEXTURE_MIN_FILTER, gl.NEAREST); P(gl.TEXTURE_MAG_FILTER, gl.NEAREST); P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t }
  var tF = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, TW, TH, 0, gl.RGBA, gl.FLOAT, ft)

  // targets, one set per size
  function target(w, h){
    var t = {w, h, c: tex()}; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    t.i = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, w, h, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, null)
    t.d = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT32F, w, h, 0, gl.DEPTH_COMPONENT, gl.FLOAT, null)
    t.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.c, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, t.i, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t.d, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    t.o = tex(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    t.fo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.o, 0)
    return t
  }
  var free = t => { [t.c, t.i, t.d, t.o].forEach(x => gl.deleteTexture(x)); [t.fb, t.fo].forEach(x => gl.deleteFramebuffer(x)) }
  var pool = {}
  function get(k, w, h){ var t = pool[k]; if (t && t.w == w && t.h == h) return t; if (t) free(t); return pool[k] = target(w, h) }

  function common(u, cam, w, h){
    gl.uniform1i(u.uF, 0); gl.uniform2f(u.uR, cam.r[0], cam.r[1]); gl.uniform2f(u.uFw, cam.f[0], cam.f[1])
    gl.uniform2f(u.uC, cam.cx, cam.cy); gl.uniform2f(u.uHalf, cam.w*cam.px/2, cam.h*cam.px/2)
    gl.uniform1f(u.uSP, cam.sp); gl.uniform1f(u.uCP, cam.cp); gl.uniform1f(u.uZE, cam.ze); gl.uniform1f(u.uPx, cam.px)
  }
  function scene(t, cam){
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.viewport(0, 0, t.w, t.h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE)
    gl.clearBufferfv(gl.COLOR, 0, [253/255, 252/255, 248/255, 1]); gl.clearBufferuiv(gl.COLOR, 1, [0xFFFFFFFF, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1])
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tF)
    gl.useProgram(pf.p); common(pf.u, cam); gl.bindVertexArray(vaoF); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0)
    gl.useProgram(pt.p); common(pt.u, cam); gl.bindVertexArray(vaoT); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nt)
  }
  // ss: samples per device pixel edge
  function render(cam, dpr, ss, lw){
    var max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192), W = canvas.width, H = canvas.height
    ss = Math.min(ss, max/W, max/H)
    var w = Math.round(W*ss), h = Math.round(H*ss), t = get(ss > 1 ? 'hi' : 'lo', w, h)
    scene(t, cam)
    var direct = ss == 1
    gl.bindFramebuffer(gl.FRAMEBUFFER, direct ? null : t.fo); gl.disable(gl.DEPTH_TEST); gl.useProgram(pi.p); common(pi.u, cam)
    ;[t.c, t.d, t.i].forEach((x, i) => { gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, x) })
    gl.uniform1i(pi.u.uCol, 1); gl.uniform1i(pi.u.uDep, 2); gl.uniform1i(pi.u.uId, 3); gl.uniform2f(pi.u.uRes, w, h)
    gl.uniform1f(pi.u.uLw, Math.max(1, lw*dpr*ss)); gl.bindVertexArray(vaoQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    if (!direct){
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(po.p); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t.o)
      gl.uniform1i(po.u.uT, 1); gl.uniform2f(po.u.uS, 1/W, 1/H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }
  }
  // small id buffer: 1 where open ground (or a tree) is showing. Used to put street names where you can see the street
  function ids(cam, w, h){
    var t = get('id', w, h); scene(t, cam); var a = new Uint32Array(w*h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, w, h, gl.RED_INTEGER, gl.UNSIGNED_INT, a)
    var m = new Uint8Array(w*h); for (var i = 0; i < a.length; i++) m[i] = a[i] >= nf ? 2 : (Math.round(ft[a[i]*12]) & 3) == 2 ? 1 : 0
    return {w, h, m}
  }
  return {gl, render, ids}
}
