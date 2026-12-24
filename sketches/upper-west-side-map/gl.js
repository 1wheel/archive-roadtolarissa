// Orthographic ink-line renderer. Pass 1 writes colour + face id, pass 2 finds the
// edges between faces and inks them, pass 3 (idle only) box-filters a 2x image down.
window.makeGL = function(canvas, hdr, buf){
  var gl = canvas.getContext('webgl2', {antialias: false, alpha: false, preserveDrawingBuffer: true})
  if (!gl) return null

  // --- unpack
  var o = 0, nv = hdr.verts, nf = hdr.faces, nt = hdr.trees
  var take = (T, n) => { var a = new T(buf, o, n); o += Math.ceil(n*T.BYTES_PER_ELEMENT/4)*4; return a }
  var vp = take(Int16Array, nv*3), cnt = take(Uint16Array, nf), di = take(Int32Array, hdr.idx), fd = take(Float32Array, nf*12), tr = take(Int16Array, nt*5)
  var verts = new Int16Array(nv*4), vf = new Uint32Array(nv)
  for (var f = 0, v = 0; f < nf; f++) for (var k = 0; k < cnt[f]; k++, v++) vf[v] = f
  for (var i = 0; i < nv; i++) for (var c = 0; c < 3; c++) verts[i*4 + c] = vp[c*nv + i]
  var idx = new Uint32Array(di.length), acc = 0
  for (i = 0; i < di.length; i++) idx[i] = acc += di[i]
  // face table: the base scene first, then room for tiles in lots of 2048 faces (3 rows)
  var LOT = 2048, lot0 = Math.ceil(nf/LOT), lots = new Uint8Array(innerWidth < 700 ? 220 : 480), TW = 2048, TH = (lot0 + lots.length)*3, ft = new Float32Array(TW*lot0*3*4)
  for (f = 0; f < nf; f++) for (c = 0; c < 12; c++) ft[f*12 + c] = fd[c*nf + f]
  var trees = new Float32Array(nt*4)
  for (i = 0; i < nt; i++) for (c = 0; c < 4; c++) trees[i*4 + c] = tr[c*nt + i]/8 + (hdr.O[c] || 0)

  // --- the ground is draped over a height grid: every ground triangle is cut along the grid so all layers share one surface
  var [tx0, ty0, tD, tnx, tny] = hdr.ter, hm = take(Int16Array, tnx*tny), ter = Float32Array.from(hm, d => d/16)
  function height(x, y){
    var u = Math.max(0, Math.min(tnx - 1.001, (x - tx0)/tD)), v = Math.max(0, Math.min(tny - 1.001, (y - ty0)/tD)), i = u|0, j = v|0, k = j*tnx + i, a = ter[k], b = ter[k+1], c = ter[k+tnx], d = ter[k+tnx+1]; u -= i; v -= j
    return u + v <= 1 ? a + u*(b - a) + v*(c - a) : d + (1 - u)*(c - d) + (1 - v)*(b - d)
  }
  var solid = hdr.solid, gv = [], gi = [], gf = [], bz = new Float32Array(nt*2)
  ;(function(){
    // keep the part of polygon P (x, y pairs) where a*x + b*y <= c
    var cut = (P, a, b, c) => { var out = [], n = P.length; for (var i = 0; i < n; i += 2){ var j = (i + 2)%n, d0 = a*P[i] + b*P[i+1] - c, d1 = a*P[j] + b*P[j+1] - c; if (d0 <= 0) out.push(P[i], P[i+1]); if (d0*d1 < 0){ var t = d0/(d0 - d1); out.push(P[i] + (P[j] - P[i])*t, P[i+1] + (P[j+1] - P[i+1])*t) } } return out }
    for (var i = solid; i < idx.length; i += 3){
      var f = vf[idx[i]], lay = vp[2*nv + idx[i]]/8*.02 - 1, P = [], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
      for (var k = 0; k < 3; k++){ var v = idx[i + k], x = (vp[v]/8 + hdr.O[0] - tx0)/tD, y = (vp[nv + v]/8 + hdr.O[1] - ty0)/tD; P.push(x, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
      for (var a = Math.floor(x0); a < x1; a++){
        var A = a <= x0 && a + 1 >= x1 ? P : cut(cut(P, -1, 0, -a), 1, 0, a + 1); if (A.length < 6) continue
        var b0 = 1e9, b1 = -1e9; for (k = 1; k < A.length; k += 2){ b0 = Math.min(b0, A[k]); b1 = Math.max(b1, A[k]) }
        for (var b = Math.floor(b0); b < b1; b++){
          var B = b <= b0 && b + 1 >= b1 ? A : cut(cut(A, 0, -1, -b), 0, 1, b + 1); if (B.length < 6) continue
          var g = b*tnx + a, h00 = ter[g], h10 = ter[g+1], h01 = ter[g+tnx], h11 = ter[g+tnx+1]
          for (var s = 0; s < 2; s++){
            var C = s ? cut(B, -1, -1, -(a + b + 1)) : cut(B, 1, 1, a + b + 1); if (C.length < 6) continue
            var n0 = gv.length/4
            for (k = 0; k < C.length; k += 2){ var u = C[k] - a, w = C[k+1] - b; gv.push(C[k]*tD + tx0, C[k+1]*tD + ty0, (s ? h11 + (1 - u)*(h01 - h11) + (1 - w)*(h10 - h11) : h00 + u*(h10 - h00) + w*(h01 - h00)) + lay, 1); gf.push(f) }
            for (k = 1; k < C.length/2 - 1; k++) gi.push(n0, n0 + k, n0 + k + 1)
          }
        }
      }
    }
    for (i = 0; i < nt; i++){ bz[i*2] = height(trees[i*4], trees[i*4 + 1]); bz[i*2 + 1] = tr[4*nt + i]/8 }
  })()

  var head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D;
uniform sampler2D uF; uniform vec2 uR, uFw, uC, uHalf; uniform float uSP, uCP, uZE, uPx;
vec4 F(uint f, int k){ int i = int(f)*3 + k; return texelFetch(uF, ivec2(i%2048, i/2048), 0); }
vec3 view(vec3 p){ float fw = dot(p.xy, uFw), z = p.z*uZE; return vec3(dot(p.xy, uR), fw*uSP + z*uCP, -fw*uCP + z*uSP); }
vec4 clip(vec3 v){ return vec4((v.xy - uC)/uHalf, -v.z/9000., 1.); }
float hs(vec2 p){ p = fract(p*vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x); }
`
  var faceVS = head + `
uniform vec3 uOrg; uniform float uScl; uniform uint uBase;
layout(location=0) in vec4 aP; layout(location=1) in uint aF; layout(location=2) in vec4 aU;
flat out uint vF; out vec3 vP; out vec4 vU;
void main(){ vF = aF + uBase; vU = aU*.125; vP = aP.xyz*uScl + uOrg; gl_Position = clip(view(vP)); }`
  var faceFS = head + `
flat in uint vF; in vec3 vP; in vec4 vU; layout(location=0) out vec4 oC; layout(location=1) out uint oF;
const vec3 ROOF[11] = vec3[11](vec3(252,250,244),vec3(236,199,160),vec3(240,226,241),vec3(226,205,176),vec3(250,249,246),vec3(190,182,168),vec3(178,203,187),vec3(214,229,226),vec3(116,106,94),vec3(246,240,226),vec3(62,96,150));
const vec3 LIT[11] = vec3[11](vec3(238,230,214),vec3(222,172,124),vec3(224,200,226),vec3(205,176,140),vec3(236,233,226),vec3(190,182,168),vec3(150,182,163),vec3(196,216,214),vec3(116,106,94),vec3(232,223,205),vec3(62,96,150));
const vec3 DIM[11] = vec3[11](vec3(205,194,176),vec3(184,134,92),vec3(190,162,194),vec3(172,142,108),vec3(210,206,198),vec3(190,182,168),vec3(118,152,133),vec3(162,188,188),vec3(100,91,80),vec3(204,194,175),vec3(62,96,150));
const vec3 GRD[33] = vec3[33](vec3(203,222,240),vec3(255),vec3(240,233,219),vec3(248,245,237),vec3(216,235,219),vec3(203,229,209),vec3(196,225,206),vec3(226,222,212),vec3(247,229,203),vec3(236,226,205),vec3(226,238,214),vec3(240,229,211),vec3(226,205,229),vec3(255,253,247),vec3(233,156,150),vec3(150,175,213),vec3(236,226,205),vec3(255),vec3(234,230,221),vec3(240,207,120),vec3(240,178,130),vec3(211,234,214),vec3(176,212,184),vec3(236,196,206),vec3(247,233,204),vec3(222,205,190),vec3(238,232,218),vec3(238,233,223),vec3(222,196,160),vec3(236,206,176),vec3(255),vec3(228,221,208),vec3(226,219,207));
const vec3 INK = vec3(62,54,44);
uniform sampler2D uH;
vec2 sg(ivec2 p){ p = clamp(p, ivec2(1), ivec2(${tnx - 2},${tny - 2})); return vec2(texelFetch(uH, p + ivec2(1,0), 0).r - texelFetch(uH, p - ivec2(1,0), 0).r, texelFetch(uH, p + ivec2(0,1), 0).r - texelFetch(uH, p - ivec2(0,1), 0).r)/${(2*tD).toFixed(1)}; }
vec2 slope(vec2 p){ vec2 q = (p - vec2(${tx0.toFixed(2)},${ty0.toFixed(2)}))/${tD.toFixed(1)}; ivec2 i = ivec2(floor(q)); vec2 f = fract(q); return mix(mix(sg(i), sg(i + ivec2(1,0)), f.x), mix(sg(i + ivec2(0,1)), sg(i + ivec2(1,1)), f.x), f.y); }
float ln(float d, float hw){ return (1. - smoothstep(hw - uPx*.5, hw + uPx*.5, abs(d)))*min(1., 2.4*hw/uPx); }
// an opening: q = (left, bottom, width, height) in ft. The glass sits back in the wall, so from above you see the sill and one side of the reveal
vec3 pane(vec4 q, vec3 n, vec3 col, vec4 c, float t, float seed){
  int ty = int(c.x + .5) & 15, nc = (int(c.x + .5)>>4) & 15, nr = int(c.x + .5)>>8; float px = uPx, u = q.x, v = q.y, w = q.z, h = q.w;
  float rise = ty == 1 || ty == 5 ? min(w*.5, h*.6) : ty == 2 ? w*.16 : 0., e = 9.;
  if (ty == 3){ vec2 o = vec2(u/w - .5, v/h - .5)*2.; e = (1. - length(o))*w*.5; if (e < 0.) discard; }
  else { e = min(min(u, w - u), min(v, h - v)); if (rise > 0. && v > h - rise){ vec2 o = vec2(u/w*2. - 1., (v - h + rise)/rise); e = (1. - length(o))*min(w*.5, rise); if (e < 0.) discard; } }
  float dn = max(.18, -dot(n.xy, uFw)), rc = c.y*.6, du = rc*dot(uFw, vec2(-n.y, n.x))/dn, dz = -uSP/(uZE*uCP)*rc/dn;
  if (px > 1.1) { du *= .5; dz *= .5; }
  float gu = u + du, gv = v + dz, fs = gu > w ? (w - u)/du : gu < 0. ? -u/du : 9., fb = gv < 0. && ty != 3 ? -v/dz : 9.; bool see = min(fs, fb) > 1.;
  float dk = ty == 6 ? .40 : ty == 8 ? .62 : ty == 4 || ty == 5 ? .60 : ty == 7 ? .22 : ty == 9 ? .44 : .5, k = dk; vec3 o = col;
  if (!see){ o = fb < fs ? mix(col, vec3(252,250,244), .55) : col*(du > 0. ? .86 : .93); k = fb < fs ? .02 : .10; }
  else {
    if (ty < 4 || ty == 9){
      float r = hs(vec2(seed*31., 7.)), bl = r < .42 ? .16 + r*.8 : 0.; k = dk + .08*(hs(vec2(seed*17., 3.)) - .5);
      if (px < .8 && ty < 3 && gv > h*(1. - bl)) k = .27;                                                    // a blind part way down
      float fr = 1. - smoothstep(.2 - px*.5, .2 + px*.5, min(e, min(gu, w - gu))); for (int i = 1; i < nc; i++) fr = max(fr, ln(gu - w*float(i)/float(nc), .1));
      for (int i = 1; i < nr; i++) fr = max(fr, ln(gv - h*float(i)/float(nr), .12)); k = mix(k, .12, fr*clamp(1.5 - px, 0., .9));
    } else if (ty == 4 || ty == 5){
      float tr = h > 7.4 ? h - 1.9 : h; if (gv > tr) k = .42; k = mix(k, .2, ln(gv - tr, .16)*.8);
      if (px < .35){ float lw = w/float(max(nc, 1)), pu = mod(gu, lw), pv = mod(gv, tr*.5); if (gv < tr && min(min(pu, lw - pu), min(pv, tr*.5 - pv)) < .42) k = .46; k = mix(k, .78, ln(pu, .06)*step(1.5, float(nc))); }
    } else if (ty == 6){
      if (gv < 1.5) k = .16; for (int i = 1; i < nc; i++) k = mix(k, .1, ln(gu - w*float(i)/float(nc), .16)); k = mix(k, .1, ln(gv - 1.5, .14)); k = mix(k, .1, ln(gv - h*.8, .18));
    } else if (ty == 7){ if (px < .8) k = mix(k, .42, step(.62, fract(gv/1.1))*.7); }
  }
  k = max(k, (1. - smoothstep(.12, .12 + px, e))*.62*clamp(1.6 - px, 0., 1.)); return mix(o, INK, k);
}
void main(){
  oF = vF; vec4 a = F(vF,0), b = F(vF,1), c = F(vF,2);
  int code = int(a.x+.5), kind = code & 3, ex = (code>>2) & 3, st = (code>>4) & 15, tone = (code>>8) & 31; float px = uPx;
  if (kind == 2){
    int gs = code>>4; vec3 gc = GRD[gs]; if (gs == 0 || gs == 2 || gs == 16 || gs > 17 && gs < 21 || gs == 30){ oC = vec4(gc/255., 1.); return; }
    // slope: shaded like the buildings are, plus a contour every 10 ft in the parks
    if (px < .9 && gs >= 21){ vec2 q = vec2(vP.x*.8755 - vP.y*.4833, vP.x*.4833 + vP.y*.8755); float jw = max(.12, px*.35), k = 0.;
      if (gs == 21){ vec2 c0 = floor(q/2.4); k = hs(c0 + 900.) > .86 && abs(fract(q.x/2.4) - .5) < .12 && fract(q.y/2.4) < .5 ? .16 : 0.; }
      else if (gs == 22 || gs == 23){ vec2 c0 = floor(q/1.3), o = fract(q/1.3) - .5; float r = hs(c0 + 400.); k = length(o + (r - .5)*.4) < .22 + r*.12 ? .32 : 0.; }
      else if (gs == 27){ k = min(fract(q.x/4.)*4., fract(q.y/4. + .5*mod(floor(q.x/4.), 2.))*4.) < jw ? .16 : 0.; }
      else if (gs == 28){ k = fract(q.y/.9)*.9 < jw ? .24 : 0.; }
      else if (gs == 31){ vec2 u = vec2(q.x/3., q.y/2.6); u.x += .5*mod(floor(u.y), 2.); vec2 o = abs(fract(u) - .5); k = max(o.x, o.y*.6 + o.x*.6) > .5 - jw*.4 ? .22 : 0.; }
      else if (gs == 32){ vec2 u = vec2(q.x/1.1 + .5*mod(floor(q.y/.8), 2.), q.y/.8); vec2 o = fract(u); k = min(o.x*1.1, o.y*.8) < jw ? .18 : 0.; }
      gc = mix(gc, gs == 21 || gs == 22 ? vec3(92,146,120) : INK, k); }
    vec2 g = slope(vP.xy); float sl = length(g); gc *= 1. + clamp(dot(g, uFw*.75 - uR*.75), -.32, .16)*(gs == 1 ? .30 : .62);
    if (gs >= 4 && gs <= 10 && gs != 8 || gs == 13 || gs == 21){ float q = (vP.z + 1.)/10., d = abs(q - floor(q + .5))*10./max(sl, .004)*1.; if (sl > .035) gc = mix(gc, vec3(112,158,132), .55*(1. - smoothstep(.35 + uPx*.35, .35 + uPx*1.0, d))*clamp(1.7 - uPx*.22, 0., 1.)); }
    oC = vec4(gc/255., 1.); return;
  }
  vec2 n = vec2(cos(a.y), sin(a.y)); if (kind == 1 && dot(n, uFw) > 0.) n = -n; float sd = c.w; vec3 col; tone = min(tone, 10);
  if (kind == 0){
    col = ROOF[tone];
    if (a.z < .985){
      float lit = dot(n, normalize(uR*.6 - uFw*.8)); col *= .9 + .09*lit;
      float sp = max(1.5, px*3.2), k = fract(dot(vP.xy, n)/sp);
      if (st == 11){ sp = max(c.x, px*3.); k = fract(dot(vP.xy, vec2(-n.y, n.x))/sp); }
      if (px < 2.2 && k < min(.5, px*.55/sp)) col *= .8;
    } else {
      col *= 1. - .018*sd;
      if (px < .8 && hs(floor(vP.xy/.9) + 4000.) > .985) col *= .88;
    }
    oC = vec4(col/255., 1.); return;
  }
  float t = smoothstep(-.14, .14, dot(n, uR));
  col = mix(DIM[tone], LIT[tone], t)*(1. - .05*(sd - .5));
  vec2 ax = vec2(-n.y, n.x); float u = dot(vP.xy, ax) - b.x, z = vP.z - a.z, W = b.y, top = b.z, bot = b.w, fh = c.x, bw = abs(c.y), dk = .5 + .06*t, ink = 0.;
  float sp = 3.2*px, hatch = fract(z/sp);
  if (st == 13){ oC = vec4(pane(vU, vec3(n, 0.), col, c, t, hs(floor(vec2(dot(vP.xy, ax) - vU.x, z - vU.y)*2.) + 300.))/255., 1.); return; }
  if (st == 15){ float s = c.x, k = z - bot; if (top - z > .28 && k > .3){ if (s < px*2.2){ if ((int(gl_FragCoord.x) + int(gl_FragCoord.y)) % 2 == 0) discard; } else if (fract(u/s)*s > max(c.y, px*.8)) discard; } }
  else if (st == 14){
    if (t < .5 && hatch < .28) ink = .16;
    float row = floor(z/c.x), jz = fract(z/c.x)*c.x, jw = max(.13, px*.3);
    if (z < c.y && px < .9){ if (jz < jw) ink = max(ink, .34); if (px < .4 && fract(u/3.4 + .5*mod(row, 2.))*3.4 < jw) ink = max(ink, .28); }
    else if (px < .32 && c.z == 1.){ vec2 q = vec2(u/.68 + .5*mod(floor(z/.25), 2.), z/.25); if (hs(floor(q) + sd*70.) > .955 && fract(q.x) < .88 && fract(q.y) < .72) ink = max(ink, .20); }
    else if (px < .32 && c.z == 2.){ float r2 = floor(z/1.5); if (fract(z/1.5)*1.5 < jw || fract(u/3. + .5*mod(r2, 2.))*3. < jw) ink = max(ink, .10); }
  } else if (st == 7){
    if (px < .9 && (fract(u/1.1) < .3 || abs(mod(z - bot, 4.) - 2.) < .25)) ink = .35;
  } else if (st == 12){
    float mw = max(c.x, px*3.); vec2 q = vec2(fract(u/mw)*mw, fract((z - bot)/c.y)*c.y); if (min(q.x, mw - q.x) < max(.18, px*.35) || min(q.y, c.y - q.y) < max(.18, px*.35)) ink = .42;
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
layout(location=0) in vec2 aQ; layout(location=1) in vec4 aT; layout(location=2) in vec2 aB; out vec2 vQ; flat out vec4 vT; flat out float vS;
void main(){
  vec3 v = view(vec3(aT.xy, aB.x)); float h = aT.z*uZE*uCP, r = aT.w; vS = fract(aT.x*7.13 + aT.y*3.7);
  float y0 = 0., y1 = max(h + r*.3, r*2.2); vQ = vec2(aQ.x*r*1.15, mix(y0, y1, aQ.y*.5 + .5)); vT = vec4(h, r, aB.y, 0.);
  v.xy += vQ; v.z += vQ.y*uSP/uCP + r*1.15; gl_Position = clip(v);
}`
  var treeFS = head + `
in vec2 vQ; flat in vec4 vT; flat in float vS; layout(location=0) out vec4 oC; layout(location=1) out uint oF;
void main(){
  float r = vT.y, cy = max(vT.x - r*.72, r*1.15); int kd = int(vT.z + .5); vec2 p = vec2(vQ.x, vQ.y - cy)/r;
  if (kd == 1) p.x *= 1.05 - .22*clamp(p.y, -1., 1.);                                  // elm: wider at the top
  if (kd == 2){ cy = vT.x*.55; float k = clamp((vQ.y - vT.x*.12)/(vT.x*.9), 0., 1.); p = vec2(vQ.x/(r*.95*(1.02 - k)*(.82 + .18*fract(k*4.5))), (vQ.y - cy)/(vT.x*.47)); p.y = clamp(p.y, -2., 2.)*.98; if (abs(p.x) < 1.) p = p*vec2(.98, .7); } // conifer
  if (kd == 3){ p.x *= 2.1; p.y *= .72; }                                               // columnar
  if (kd == 4){ cy = r*.55; p = vec2(vQ.x, (vQ.y - cy)*1.5)/r; }                          // shrub
   float q = length(p), an = atan(p.y, p.x), nl = 7. + floor(vS*4.);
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
vec3 vn(vec4 a){ if ((int(a.x + .5) & 3) == 1) a.z = 0.; vec2 n = vec2(cos(a.y), sin(a.y))*sqrt(max(0., 1. - a.z*a.z)); float f = dot(n, uFw), z = a.z/uZE; vec3 v = normalize(vec3(dot(n, uR), f*uSP + z*uCP, -f*uCP + z*uSP)); return v.z < 0. ? -v : v; }
// x: strength of the line between this pixel and its neighbour, y: 1 when it is a soft (ground) line
vec2 line(ivec2 p, ivec2 d, uint f, vec4 fa, vec3 nf, float zf){
  ivec2 q = clamp(p + d, ivec2(0), lim); uint g = texelFetch(uId, q, 0).r; if (g == f) return vec2(0.);
  bool sf = f >= TREE, sg = g >= TREE; if (sf && sg) return vec2(0.);
  float zg = -(texelFetch(uDep, q, 0).r*2. - 1.)*9000.;
  if (f == TREE || g == TREE) return (f == TREE) == (zf > zg) ? vec2(0.) : vec2((f == TREE ? int(F(g,0).x + .5) : int(fa.x + .5)) % 4 == 2 ? 0. : .9, 0.);
  if (sf || sg) return vec2(0.);
  vec4 ga = F(g, 0); int kf = int(fa.x + .5), kg = int(ga.x + .5); bool ff = (kf & 3) == 2, gf = (kg & 3) == 2;
  if (ff && gf){ int s = max(kf>>4, kg>>4), m = min(kf>>4, kg>>4); if (s == 12 || s == 14 || s == 15 || s >= 18 || kf>>4 == kg>>4 && s != 3) return vec2(0.); if (s == 13 && (m == 1 || m == 3)) return vec2(0.); return vec2(.8, 1.); }
  if (ff != gf) return vec2(abs(zf - zg) < 25. ? .8 : 1.15, 0.);
  int tf = (kf>>8) & 31, tg = (kg>>8) & 31; bool pt = kf + kg >= 8192; if (((kf>>4) & 15) == 15 || ((kg>>4) & 15) == 15) return vec2(tf == 8 || tg == 8 ? 0. : .3, 0.); float soften = pt ? clamp(1.25 - uPx*.45, .45, 1.) : 1.; vec3 ng = vn(ga); vec3 dv = vec3(vec2(d)*ftp, zg - zf); float gap = min(abs(dot(nf, dv)), abs(dot(ng, dv))), nn = dot(nf, ng);
  if (gap < (pt ? .11 : 1.0)){
    if (fa.w != ga.w) return vec2(nn > .97 ? .7 : .85, 0.);
    if (nn > .9 || tf == 5 || tg == 5) return vec2(0.);
    return vec2(tf == 3 ? .35 : .7*soften, 0.);
  }
  if (tf == 3 && tg == 3) return vec2(.35, 0.);
  float dz = abs(zf - zg); return vec2(dz < 8. ? .7*soften : dz < 50. ? 1. : 1.3, 0.);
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
  buffer(gl.ARRAY_BUFFER, bz); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1)
  var vaoG = gl.createVertexArray(); gl.bindVertexArray(vaoG)
  buffer(gl.ARRAY_BUFFER, new Float32Array(gv)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0)
  buffer(gl.ARRAY_BUFFER, new Uint32Array(gf)); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, 0)
  buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(gi)); var gn = gi.length; gv = gf = gi = null
  var vaoQ = gl.createVertexArray(); gl.bindVertexArray(vaoQ)
  buffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)

  var tex = () => { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); var P = (a, b) => gl.texParameteri(gl.TEXTURE_2D, a, b)
    P(gl.TEXTURE_MIN_FILTER, gl.NEAREST); P(gl.TEXTURE_MAG_FILTER, gl.NEAREST); P(gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); P(gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t }
  var tF = tex(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, TW, TH); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, lot0*3, gl.RGBA, gl.FLOAT, ft)

  var tH = tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, tnx, tny, 0, gl.RED, gl.FLOAT, ter)

  // --- detailed blocks, streamed in when close enough to see them
  var tiles = new Map(), busy = 0, clock = 0, onTile = null, FAR = 1.5
  var sites = [], blocks = hdr.blocks.map(b => ({id: b[0], i0: b[1], i1: b[2], x0: b[3], y0: b[4], x1: b[5], y1: b[6], h: b[7] + 110}))
  // parks, yards and street furniture: extra tiles with nothing to hide in the base scene
  function addSites(index){ for (var k in index) if (Array.isArray(index[k])){ var q = index[k]; blocks.push({id: k, site: 1, i0: 0, i1: 0, x0: q[1], y0: q[2], x1: q[3], y1: q[4], h: q[5], far: q[6] || FAR}); index[k] = q[0] } }
  var far = b => b.far || FAR, FARMOST = 4
  async function load(b, v){
    busy++; var t = {state: 'load', used: clock}; tiles.set(b.id, t)
    try {
      var r = await fetch(`tiles/${b.id}.bin.gz?${v}`); if (!r.ok) throw Error(r.status)
      var d = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), [nv, ni, nF, ox, oy, top] = new Int32Array(d, 0, 6), o = 24
      var need = Math.ceil(nF/LOT), at = room(need); if (at < 0){ tiles.delete(b.id); return }
      var fd = new Float32Array(d, o, nF*12), di = new Int32Array(d, o += nF*48, ni), df = new Int32Array(d, o += ni*4, nv), p = new Int16Array(d, o += nv*4, nv*3), q = new Uint8Array(d, o + Math.ceil(nv*6/4)*4, nv*4)
      var tx = new Float32Array(TW*need*3*4), ix = new Uint32Array(ni), vb = new Int16Array(nv*4), ub = new Uint8Array(nv*4), fb = new Uint32Array(nv), acc = 0, i, c
      for (i = 0; i < nF; i++) for (c = 0; c < 12; c++) tx[i*12 + c] = fd[c*nF + i]
      for (i = 0; i < ni; i++) ix[i] = acc += di[i]
      for (i = 0, acc = 0; i < nv; i++){ fb[i] = acc += df[i]; for (c = 0; c < 3; c++) vb[i*4 + c] = p[c*nv + i]; for (c = 0; c < 4; c++) ub[i*4 + c] = q[c*nv + i] }
      lots.fill(1, at, at + need); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tF); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, (lot0 + at)*3, TW, need*3, gl.RGBA, gl.FLOAT, tx)
      t.vao = gl.createVertexArray(); gl.bindVertexArray(t.vao); t.b = [buffer(gl.ARRAY_BUFFER, vb)]; gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 8, 0)
      t.b.push(buffer(gl.ARRAY_BUFFER, fb)); gl.enableVertexAttribArray(1); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, 0)
      t.b.push(buffer(gl.ARRAY_BUFFER, ub)); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, false, 0, 0)
      t.b.push(buffer(gl.ELEMENT_ARRAY_BUFFER, ix)); gl.bindVertexArray(null)
      Object.assign(t, {state: 'ok', n: ni, at, need, base: (lot0 + at)*LOT, org: [ox/10, oy/10, 1000]}); b.h = Math.max(b.h, top)
    } catch (e){ t.state = 'none' } finally { busy--; if (onTile) onTile() }
  }
  function drop(id){ var t = tiles.get(id); lots.fill(0, t.at, t.at + t.need); t.b.forEach(x => gl.deleteBuffer(x)); gl.deleteVertexArray(t.vao); tiles.delete(id) }
  function room(n){ // first gap that fits, dropping whatever has gone unseen longest
    for (;;){
      for (var i = 0, k = 0; i < lots.length; i++){ k = lots[i] ? 0 : k + 1; if (k == n) return i - n + 1 }
      var old = [...tiles].filter(d => d[1].state == 'ok' && d[1].used < clock).sort((a, b) => a[1].used - b[1].used)[0]
      if (!old) return -1; drop(old[0])
    }
  }
  function seen(cam, b){
    var sx = [], sy = []; for (var i = 0; i < 4; i++){ var x = i & 1 ? b.x1 : b.x0, y = i & 2 ? b.y1 : b.y0; sx.push(x*cam.r[0] + y*cam.r[1]); sy.push((x*cam.f[0] + y*cam.f[1])*cam.sp) }
    var hw = cam.w*cam.px/2, hh = cam.h*cam.px/2
    return Math.max(...sx) > cam.cx - hw && Math.min(...sx) < cam.cx + hw && Math.max(...sy) + b.h*cam.ze*cam.cp > cam.cy - hh && Math.min(...sy) < cam.cy + hh
  }
  // ask for what this view needs, nearest the middle first. Returns how many blocks are still on their way
  function stream(cam, index){
    if (cam.px > FARMOST) return 0
    clock++; var D = b => Math.hypot((b.x0 + b.x1)/2*cam.r[0] + (b.y0 + b.y1)/2*cam.r[1] - cam.cx, ((b.x0 + b.x1)/2*cam.f[0] + (b.y0 + b.y1)/2*cam.f[1])*cam.sp - cam.cy)
    var v = blocks.filter(b => cam.px <= far(b) && index[b.id] && seen(cam, b)); v.forEach(b => { var t = tiles.get(b.id); if (t) t.used = clock })
    var w = v.filter(b => !tiles.has(b.id)).sort((a, b) => D(a) - D(b)); w.slice(0, Math.max(0, 5 - busy)).forEach(b => load(b, index[b.id]))
    return w.length + busy
  }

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
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, tH); gl.useProgram(pf.p); common(pf.u, cam); gl.uniform1i(pf.u.uH, 4); gl.uniform3f(pf.u.uOrg, hdr.O[0], hdr.O[1], 0); gl.uniform1f(pf.u.uScl, .125); gl.uniform1ui(pf.u.uBase, 0)
    var det = blocks.filter(b => cam.px <= far(b) && (tiles.get(b.id) || 0).state == 'ok'), from = 0
    gl.bindVertexArray(vaoF); gl.vertexAttrib4f(2, 0, 0, 0, 0)
    if (cam.only) det = det.filter(b => cam.only.includes(b.id)); else det.filter(b => !b.site).concat({i0: solid, i1: 0}).forEach(b => { if (b.i0 > from) gl.drawElements(gl.TRIANGLES, b.i0 - from, gl.UNSIGNED_INT, from*4); from = b.i1 })
    gl.uniform1f(pf.u.uScl, 1); gl.uniform3f(pf.u.uOrg, 0, 0, 0); gl.bindVertexArray(vaoG); gl.drawElements(gl.TRIANGLES, gn, gl.UNSIGNED_INT, 0)
    gl.uniform1f(pf.u.uScl, 1/32)
    det.forEach(b => { if (!seen(cam, b)) return; var t = tiles.get(b.id); gl.uniform3f(pf.u.uOrg, ...t.org); gl.uniform1ui(pf.u.uBase, t.base); gl.bindVertexArray(t.vao); gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0) })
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
    var m = new Uint8Array(w*h); for (var i = 0; i < a.length; i++) m[i] = a[i] >= 0xFFFFFFFE ? 2 : a[i] >= nf ? 0 : (Math.round(ft[a[i]*12]) & 3) == 2 ? 1 : 0
    return {w, h, m}
  }
  return {gl, height, drop, addSites, render, ids, stream, tiles, blocks, set onTile(f){ onTile = f }}
}
