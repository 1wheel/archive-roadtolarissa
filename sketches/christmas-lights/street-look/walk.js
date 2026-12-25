// The street of the 3D walk (its engine, plants, cars, rooms, night), as copied and changed by prep/look.py. street-look.js drives it
// Street-level renderer. Overcast light = a grid of voxels that each know how much sky they see (64 directions,
// shadow-mapped on the GPU), plus screen-space contact shade. Siding, brick, shingles are drawn in the shader from feet.
window.makeView = function(canvas, opt){
  opt = opt || {}
  var gl = canvas.getContext('webgl2', {antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep})
  if (!gl) return null
  // `flat` values come from a triangle's first corner, as Metal does it: for WebGL's last corner the browser writes a new index buffer for every such draw, gigabytes of them
  var pv = gl.getExtension('WEBGL_provoking_vertex'); if (pv) pv.provokingVertexWEBGL(pv.FIRST_VERTEX_CONVENTION_WEBGL)
  gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
  var phone = !!opt.phone, base = opt.scene || 'scene/', X = mesher(), {MAT, WIDE} = X
  var V = {gl, MAT, eye: [0, -300, 14], dir: [0, 1, 0], up: [0, 0, 1], fov: 60, only: null, guess: 0, objs: new Map(), trees: null, terrain: null, track: null, plan: null, scale: 1, stats: {}}

  // ------------------------------------------------------------------ shaders
  var head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DArrayShadow;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz)*q.zyx); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h1(i), h1(i + vec2(1, 0)), f.x), mix(h1(i + vec2(0, 1)), h1(i + vec2(1, 1)), f.x), f.y); }
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 enc(vec3 c){ return pow(max(c, 0.), vec3(1./2.2)); }
const vec3 HOR = vec3(.878, .894, .935), ZEN = vec3(.968, .976, .986);
vec3 sky(vec3 d){ float e = max(d.z, 0.); vec2 q = d.xy/(e + .30); return mix(vec3(.915, .925, .945), vec3(.868, .885, .912), smoothstep(.02, .55, e)) + .055*(vn(q*1.3 + 4.) - .5) + .030*(vn(q*3.1) - .5); }
`
  // light reaching a point: xyz = first moment of the visible sky, w = its amount. Measured against the same surface in the open.
  // Two grids: 1 ft voxels around the walker, 3 ft further out
  var light = `
uniform sampler3D uVol, uVol2; uniform vec4 uVolO, uVolP; uniform vec3 uVolS, uVolT; uniform vec4 uOpen; uniform vec3 uEye;
vec4 gL;      // the sky seen from the point last asked for
// the tubes of the station house: 1 inside its walls (py/station_inside.py)
float hall(vec3 p){ if (abs(p.x + 206.) > 25. || abs(p.y - 2007.) > 16. || p.z < 13.3 || p.z > 22.6) return 0.; vec2 q = p.xy - vec2(-227.5, 1998.1); q = vec2(q.x*.99452 - q.y*.10453, q.x*.10453 + q.y*.99452); return q.x > 3.62 && q.x < 42.8 && q.y > .3 && q.y < 23. ? 1. : 0.; }
float shade(vec3 p, vec3 n){
  if (hall(p + n*.12) > 0.){ gL = uOpen*.7; float u = (22.4 - p.z)/9.; return n.z > .5 ? 1. : n.z < -.5 ? mix(.80, .55, u) : mix(1., .84, u*u)*(1. - .10*abs(n.x)); }
  vec3 q = (p + n*uVolO.w - uVolO.xyz)/uVolS, e = min(q, 1. - q)*uVolS; float i = smoothstep(0., 14., min(e.x, e.y))*smoothstep(0., 4., e.z); vec4 L = vec4(0);
  if (i < 1.){ q = (p + n*uVolP.w - uVolP.xyz)/uVolT; e = min(q, 1. - q)*uVolT; float o = smoothstep(0., 40., min(e.x, e.y)); L = o > 0. ? mix(uOpen, textureLod(uVol2, q, 0.), o) : uOpen; }
  if (i > 0.) L = mix(L, textureLod(uVol, (p + n*uVolO.w - uVolO.xyz)/uVolS, 0.), i); gL = L;
  float g = .5 - .5*n.z, up = L.w*.25 + max(L.z, 0.)*.5, op = uOpen.w*.25 + uOpen.z*.5;
  float E = max(L.w*.25 + dot(L.xyz, n)*.5, L.w*.04) + .27*g*up, O = max(uOpen.w*.25 + dot(vec3(0., 0., uOpen.z), n)*.5, uOpen.w*.04) + .27*g*op;
  float v = clamp(E/O, 0., 1.2); v += (1. - min(v, 1.))*.42*sqrt(v);      // what hides the sky is lit too, and hands some of it on
  float az = dot(uOpen.xy, n.xy)*.5/op, form = n.z < 0. ? mix(1., .60, -n.z) : mix(1., 1.05, n.z);
  return 1.12*pow(v, .85)*mix(.46, 1., smoothstep(.0, .50, v))*form*(1. + .35*az);                              // colours picked off the video already hold a street's worth of shade
}
vec3 haze(vec3 c, float d){ return mix(c, HOR, 1. - exp(-d/6000.)); }
`
  // What the wind moves (py/wind.py): the boxes near what is drawn, each with the line its cloth is held at (uWa, along uWu), the way it goes from there (uWw) and how it is blown just now (uWk: ripple, push, drop round the line, phase)
  var windy = `uniform int uWn; uniform vec4 uWa[6], uWu[6], uWw[6], uWk[6];
vec3 wind(vec3 p, inout vec3 n){
  for (int i = 0; i < uWn; i++){
    vec3 a = uWa[i].xyz, u = uWu[i].xyz, w = uWw[i].xyz, m = cross(u, w), d = p - a; vec4 k = uWk[i]; float L = abs(uWa[i].w), R = uWu[i].w, s = dot(d, u), o = dot(d, w), e = dot(d, m);
    if (s < -.02 || s > L + .02 || o < -.05 || o > R + .02 || abs(e) > uWw[i].w) continue;
    if (uWa[i].w < 0.){ s = clamp(s/L, 0., 1.); return p + m*4.*s*(1. - s)*(k.y + k.x*sin(6.*s - k.w)); }      // held at both ends
    float t = clamp((o - .1)/(R - .1), 0., 1.), x = 6.3*o/R + .6*s - k.w, b = k.x*sin(x) + k.y, g = (b + t*k.x*6.3*cos(x))/R, c = cos(k.z), q = sin(k.z); e += t*b;
    vec3 N = vec3(dot(n, u), dot(n, w), dot(n, m)); N = normalize(vec3(N.x, N.y - g*N.z, N.z));
    float f = .55*q*sqrt(t); e += .16*f*sin(s*8.); s = mix(s, L*.5, f);      // hanging down it gathers in folds
    vec3 h = m.z > 0. ? -m : m, W = w*c + h*q, M = cross(u, W); n = u*N.x + W*N.y + M*N.z; return a + u*s + W*o + M*e;
  }
  return p;
}
`
  var meshVS = head + windy + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in uint aM; layout(location=3) in vec4 aC;
uniform mat4 uVP; out vec3 vP, vN; flat out uint vM; flat out vec4 vC;
void main(){ vN = aN; vP = wind(aP, vN); vM = aM; vC = aC; gl_Position = uVP*vec4(vP, 1.); }`
  // what a pane shows of the street, the trees and the sky opposite: the same as the drawn glass
  var mirror = `uniform sampler2D uEnv; uniform float uDay;      // uDay: 1 by day, 0 by night, when a pane mirrors nothing but an even glimmer
vec3 mirror(vec3 E, vec3 n, vec3 p){ vec3 R = reflect(-E, n); vec2 h = vec2(p.x + .033*p.y, p.y - .033*p.x), i = abs(n.x) > abs(n.y) ? h.yx : -h; i *= abs(n.x) > abs(n.y) ? vec2(sign(n.x), 1.) : vec2(sign(n.y), 1.); float x = i.x, o = 3.*vn(vec2(i.y*.13 + 5., n.x < 0. ? 7.5 : 2.5));      // along the wall, and which wall, by the street's own grid: a normal is too coarse for that
  vec2 w = vec2(vn(vec2(x*.9, p.z*.55) + 9.*o), vn(vec2(x*.7 + 20., p.z*1.3) + 9.*o)) - .5;      // o: another stretch of street for every wall; w: no pane is flat; .02: what is mirrored stands about 50 ft off and slides along as one walks
  vec2 q = vec2((atan(R.y, R.x) + .02*x)*.159155 + o, clamp(R.z + .035*w.y, .004, .99)) + vec2(.008*w.x, 0.); q += .003*vec2(vn(q*vec2(90., 21.)), vn(q*vec2(70., 34.) + 7.));
  float a = textureLod(uEnv, q, 1.6 + 1.6*vn(vec2(x*.4, p.z*.4) + o)).r; a = mix(.24, 1., mix(a, .8, .45*vn(vec2(x*.23, p.z*.3) + 3.*o)));
  return mix(.50, 1.1, smoothstep(.34, .64, vn(vec2(x*.29 + 40., p.z*.36) + 5.*o)))*(.27 + .73*pow(1. - abs(dot(n, E)), 5.))*mix(vec3(.24, .245, .25), mix(vec3(.16, .155, .135), lin(sky(R))*a*a, smoothstep(-.03, .02, R.z)), uDay); }
`
  // Solid surfaces and see-through ones (foliage, lattice, mesh) are two programs: `discard` and alpha to coverage would keep the chip from leaving out what is hidden
  var meshFS = thin => head + light + mirror + `
in vec3 vP, vN; flat in uint vM; flat in vec4 vC; out vec4 oC;
uniform float uGuess, uSnow; uniform sampler2D uN, uLawn; uniform vec4 uLawnO, uTurf[7], uPave[3];      // the lawn as site/plants.js lays it out: green, leaves, wear by place; its corner and size; the pictures: colour, layer
float tn(vec2 p){ vec2 i = floor(p), f = fract(p); return textureLod(uN, (i + f*f*(3. - 2.*f) + .5)/256., 0.).r; }      // vn out of a picture: far quicker, but too coarse to take the slope of
// pictures that repeat (TEXTURE.md): colour, and how far the relief turns the surface to its right and up
precision highp sampler2DArray; uniform sampler2DArray uMC, uMR, uMC2, uMR2; uniform vec4 uMat[96]; uniform float uFine;      // uFine: under 1 in a still picture, which can stand more detail
vec3 pcol(float l, vec2 p, vec4 g){ return (l < 100. ? textureGrad(uMC, vec3(p, l), g.xy, g.zw) : textureGrad(uMC2, vec3(p, l - 100.), g.xy, g.zw)).rgb; }
vec2 prel(float l, vec2 p, vec4 g){ return (l < 100. ? textureGrad(uMR, vec3(p, l), g.xy, g.zw) : textureGrad(uMR2, vec3(p, l - 100.), g.xy, g.zw)).rg*2. - 1.; }
float tilt(vec3 n, vec3 q){ float up = gL.w*.25 + max(gL.z, 0.)*.5; return clamp(1. + dot(q - n, .5*gL.xyz - vec3(0., 0., .135*up))/max(gL.w*.25 + .5*dot(gL.xyz, n) + .135*up*(1. - n.z), .02), .3, 1.8); }      // light on the turned surface against the flat one
// how much of this pixel a line of width w covers, lines every p feet; f = pixel size in feet
float ln(float x, float p, float w, float f){ float d = abs(fract(x/p + .5) - .5)*p, c = clamp((min(d + f*.5, w*.5) - max(d - f*.5, -w*.5))/f, 0., 1.); return mix(c, w/p, smoothstep(p*.3, p*.8, f)); }
float see(float p, float f){ return 1. - smoothstep(p*.25, p*.75, f); }
// fallen leaves: one per cell at a random place and angle, five lobes, curled, with a little dark below them
vec4 leaf(vec2 p, float dens, float f){
  vec2 i = floor(p); vec4 o = vec4(0);
  for (int a = -1; a < 2; a++) for (int b = -1; b < 2; b++){
    vec2 c = i + vec2(a, b); vec3 r = h3(c + 17.); if (r.x > dens) continue; vec3 s = h3(c + 91.);
    vec2 q = p - c - .1 - .8*s.xy; float an = s.z*6.283, co = cos(an), si = sin(an); q = vec2(co*q.x + si*q.y, (-si*q.x + co*q.y)/(.45 + .5*r.z));
    float w = .28 + .26*r.y, g = w*.6/max(f, .01), d = length(q)/w; if (d > 1.14 + max(.22, .3/g)) continue; float an2 = atan(q.y, q.x), e = r.y > .35 ? .60 + .40*pow(abs(cos(an2*2.5 + .25*sin(an2 + r.z*20.))), 1.6) : .50 + .42*abs(cos(an2)); e *= .84 + .30*tn(vec2(an2*1.6 + 9., r.z*80.));
    float cv = clamp((e - d)*g + .3, 0., 1.), sd = .5*clamp((e + .22 - d)*g*.5, 0., 1.);
    o = vec4(mix(o.rgb, vec3(.07, .06, .045), sd*(1. - o.a)), max(o.a, sd));
    if (cv > 0.){ vec3 k = mix(vec3(.775, .705, .575), vec3(.55, .445, .32), r.z*r.z*1.15); k = mix(k, vec3(.80, .745, .65), step(.80, s.x)); k *= .95 + .5*q.y + .12*(tn(q*14. + r.xy*50.) - .5) - .07*smoothstep(.07, .0, abs(q.y)/w); o = vec4(mix(o.rgb, lin(k), cv), max(o.a, cv)); }
  } return o;
}
void main(){
  int m = int(vM & 127u), pm = m < 32 ? -1 : min(m - 32, 31)*3; if (pm >= 0) m = int(uMat[pm].w); vec3 n = normalize(vN), E = uEye - vP; float dist = length(E); E /= dist; if (dot(n, E) < 0.) n = -n;
  bool lay = n.z > .5 && (m == 6 || m == 7 || m == 10 || m == 11 || m == 14 || m == 19);      // ground keeps one grid over humps and slopes
  vec3 c = lin(vC.rgb), t = lay || abs(n.z) > .985 ? vec3(1, 0, 0) : normalize(vec3(-n.y, n.x, 0.)), b = lay ? vec3(0, 1, 0) : cross(n, t);
  vec2 uv = vec2(dot(vP, t), dot(vP, b)); if (lay || n.z > .9) uv = vec2(uv.x*.99945 + uv.y*.0331, uv.y*.99945 - uv.x*.0331); vec4 dd = vec4(dFdx(uv), dFdy(uv)); vec2 f = max(vec2(length(dd.xz), length(dd.yw)), 1e-4); float fm = max(f.x, f.y);
  float k = floor(vC.a*255. + .5), al = 1., sh = 1., ao = 1., emit = 0.; vec3 fl = floor(vP*vec3(1, 1, 1));
  if (pm >= 0 && mod(k, 128.) == 0.) k += floor(uMat[pm + 1].y*120. + .5);
  if (pm >= 0 && uMat[pm].z < 0.){ pm = -1; if (m != 6 && m != 8 && m != 10) k = mod(k, 128.); }      // not loaded yet: the drawn stand-in
  vec3 nq = n, add = vec3(0);
  if (pm >= 0){                                                  // a picture
    vec4 A = uMat[pm], B = uMat[pm + 1], C = uMat[pm + 2]; bool tu = k >= 128.; float kk = mod(k, 128.), s = B.y > 0. ? kk/(120.*B.y) : 1.; vec3 ax = tu ? b : t, ay = tu ? -t : b;
    vec2 q = tu ? vec2(uv.y, -uv.x) : uv, z = A.xy*vec2(1, -1)/s, N = vec2(0); vec4 g = (tu ? vec4(dd.y, -dd.x, dd.w, -dd.z) : dd)*z.xyxy*uFine; q.y -= B.x; vec2 p = q*z; vec3 T;
    if (B.y > 0.){ float r = h1(vec2(floor(q.y/(B.y*s)), 5.)); p.x += B.z > 0. ? floor(r*64.)*B.z : r; }      // every course moved sideways by its own amount
    if (C.z > 0.){                                               // two copies, each shown where a slow noise says so
      float v = tn(p*1.1 + 11.)*5., i = floor(v), w; vec2 p1 = p + h3(vec2(i, 3.)).xy, p2 = p + h3(vec2(i + 1., 3.)).xy; vec3 T2 = pcol(A.z, p2, g); T = pcol(A.z, p1, g); w = smoothstep(.35, .65, v - i + .25*(dot(T2 - T, vec3(1))));
      T = mix(T, T2, w); if (C.x > 0.) N = mix(prel(A.z, p1, g), prel(A.z, p2, g), w);
    } else { T = pcol(A.z, p, g); if (C.x > 0.) N = prel(A.z, p, g); }
    c *= T*B.w; nq = n*sqrt(max(0., 1. - dot(N, N))) + ax*N.x + ay*N.y;
    if (m == 6 && B.y == 0. && kk > 0.){ float w = tu ? f.y : f.x, x = tu ? uv.y : uv.x; kk /= 10.; sh = (1. + .09*(h1(vec2(floor(x/kk), 3.)) - .5))*(1. - .50*ln(x, kk, .04, w) - .10*ln(x, kk, .22, w)); }      // joints of a walk
    if (C.y > 0.){ add = C.y*mirror(E, n, vP); c *= 1. - .1*C.y; }      // the pane in front of it is flat
  }` + (thin ? ` else if (m == 15){                                             // clipped leaves
    vec3 w = abs(n); vec2 q = w.z > max(w.x, w.y) ? vP.xy : w.x > w.y ? vP.yz : vP.xz; float a = see(.12, fm), r = tn(q*12.)*.55 + tn(q*27.)*.45, g = tn(q*2.2), lf = smoothstep(.30, .78, r);      // leaves in the light, dark gaps between them
    sh = mix(1., .34 + 1.60*lf, a)*(1. + .55*(g - .5)); c *= mix(vec3(1), mix(vec3(.88, .96, 1.), vec3(1.06, 1.02, .88), lf), a); al = smoothstep(.02, .26, abs(dot(n, E)) + .5*(r - .55)); n = normalize(n + .5*(h3(floor(q*14.)) - .5)*a);
  } else if (m == 17){ float p = (k > 0. ? k : 40.)/120., w = .125; vec2 q = vec2(uv.x + uv.y, uv.x - uv.y)*.7071, g = vec2(length(f))*.75; al = max(ln(q.x, p + w, w, g.x), ln(q.y, p + w, w, g.y)); }
  else if (m == 18){ float p = (k > 0. ? k : 20.)/120., w = .02; al = max(ln(uv.x, p, w, f.x), ln(uv.y, p, w, f.y)); }
  if (al < .02) discard;` : ` else if (m == 1){                                                   // clapboards
    float e = (k > 0. ? k : 40.)/120., r = h1(vec2(floor(uv.y/e), 3.));
    float lap = .46*ln(uv.y + .011, e, .022, f.y) + .17*ln(uv.y + .028, e, .056, f.y) + .11*ln(uv.y + .055, e, .11, f.y);      // the lip above, and the shadow it lays on this board
    sh = (1. - lap)*(1. + .03*(r - .5)*see(e, f.y))*(1. + .03*(tn(uv*vec2(.7, 2.)) - .5)); c *= mix(vec3(1), vec3(1.02, .97, .86), lap);
  } else if (m == 2){                                            // roof shingles
    float e = (k > 0. ? k : 50.)/120., row = floor(uv.y/e), u = uv.x + h1(vec2(row, 7.))*3., w = .42, id = floor(u/w), r = h1(vec2(id, row)), r2 = h1(vec2(floor(u/1.1), row + 50.));
    float a = see(w, f.x)*see(e, f.y); sh = 1. + a*(.30*(r - .5) + .18*(r2 - .5)) - .34*ln(uv.y + .02, e, .045, f.y)*(.6 + .8*r*a) + .10*(tn(uv*.35) - .5);
    sh -= .10*a*ln(u, w, .02, f.x);
  } else if (m == 3){                                            // running bond
    float e = (k > 0. ? k : 27.)/120., l = e*3.13, row = floor(uv.y/e), u = uv.x + .5*l*mod(row, 2.), r = h1(vec2(floor(u/l), row));
    float a = see(e, fm), j = max(ln(uv.y, e, .032, f.y), ln(u, l, .032, f.x)); c = mix(c*(1. + .34*(r - .5)*a), vec3(.42, .39, .35)*(.6 + .8*dot(c, vec3(.4))), j*.55); sh = 1. + .10*(tn(uv*.6) - .5);
  } else if (m == 4) sh = 1. + .07*(tn(uv*22.) - .5)*see(.05, fm) + .06*(tn(uv*.5) - .5);
  else if (m == 5){                                              // glass: the room behind, and over it the street, the trees and the sky it mirrors
    float s = shade(vP, n), x = dot(vP, t), r = smoothstep(.36, .62, tn(vec2(x*.37 + 9.*n.x, vP.z*.31))); c = c*mix(.56, mix(.20, .66, r), uDay)*mix(1., s, .7) + mirror(E, n, vP)*mix(1., s, .75); oC = vec4(enc(haze(c, dist)), 1.); emit = 2.;
  } else if ((m == 6 || m == 10) && uPave[2].w >= 0.){           // concrete, asphalt: the pictures of the walks and the road, in two copies like every material without order; slabs, joints, wear on top
    bool al2 = k >= 128., road = m == 10; float kk = road ? 0. : mod(k, 128.)/10., q = al2 ? uv.y : uv.x, g = al2 ? f.y : f.x, id = kk > 0. ? floor(q/kk) : 0., r = h1(vec2(id, 3.)); vec4 S = uPave[road ? 2 : !lay || kk > 0. && r > .65 ? 1 : 0];
    vec2 p = uv*vec2(.2, -.2) + r*7., N; vec4 gg = dd*vec4(.2, -.2, .2, -.2)*uFine; float v = tn(uv*.22 + 11.)*5., i = floor(v); vec2 p1 = p + h3(vec2(i, 3.)).xy, p2 = p + h3(vec2(i + 1., 3.)).xy; vec3 T = pcol(S.w, p1, gg), T2 = pcol(S.w, p2, gg); float w = smoothstep(.35, .65, v - i + .25*dot(T2 - T, vec3(1)));
    T = mix(T, T2, w)*S.rgb; c *= road ? .32 + .66*T : T; N = mix(prel(S.w, p1, gg), prel(S.w, p2, gg), w); nq = n*sqrt(max(0., 1. - dot(N, N))) + t*N.x + b*N.y; pm = 0;
    float e = lay && uLawnO.z > 0. ? smoothstep(.22, .42, textureLod(uLawn, (vP.xy - uLawnO.xy)*uLawnO.zw, 0.).g) : 0., bl = tn(uv*.45)*.6 + tn(uv*1.9)*.4 - .5, fi = tn(uv*5.) - .5;      // the map of the lawn also knows how near an edge is: dirt gathers there
    if (road){ vec2 y = al2 ? uv.yx : uv; float rag = .34*(tn(y*vec2(.9, 1.5)) - .5) + .24*(tn(y*vec2(3.1, 4.3)) - .5); sh = 1. + .20*(tn(vec2(y.x*.008 + 5., y.y*.24)) - .5) + .07*bl + .12*smoothstep(.0, .09, tn(vec2(y.x*.011, y.y*.62 + 3.)) + rag - .72) + .10*smoothstep(.70, .82, tn(y*vec2(1.6, 4.2) + 30.))*see(.25, fm); }
    else { sh = 1.05 + (.06 + .16*fract(r*7.))*bl + .12*(r - .5); if (kk > 0.) sh *= 1. - .62*ln(q + .05*fi, kk, .045 + .03*bl, g) - .20*ln(q, kk, .30, g)*(1. + fi); }
    float d = e*clamp(.55 + 2.4*bl + .9*fi, 0., 1.); c *= mix(vec3(1), vec3(.68, .655, .59), d);
  } else if (m == 6){                                            // concrete
    float sp = tn(uv*27.)*.5 + tn(uv*61.)*.5 - .5, st = tn(uv*.45)*.6 + tn(uv*1.9)*.4 - .5; sh = 1. + (.90*sp + .7*max(sp - .16, 0.) - .7*max(-.16 - sp, 0.))*see(.045, fm) + .26*st + .16*(tn(uv*6.) - .5)*see(.17, fm);
    if (k > 0.){ bool al2 = k >= 128.; float j = mod(k, 128.)/10., q = al2 ? uv.y : uv.x, g = al2 ? f.y : f.x; sh *= 1. + .09*(h1(vec2(floor(q/j), 3.)) - .5); sh *= 1. - .50*ln(q, j, .04, g) - .10*ln(q, j, .22, g); }
  } else if (m == 7 && uLawnO.z > 0.){                           // the lawn out of pictures: patches about a stride wide, each one of five (straw, mixed, green, leaves on grass, leaves) by what the place is like, the sixth where it is worn, bare soil where nothing is left
    vec2 q0 = (vP.xy - uLawnO.xy)*uLawnO.zw; vec3 w = textureLod(uLawn, q0, 0.).rgb, dye = textureLod(uLawn, q0 + vec2(0, .5), 0.).rgb*2., T[2]; vec2 p = uv*vec2(.2, -.2), N[2]; vec4 g = dd*vec4(.2, -.2, .2, -.2)*uFine; float v = tn(p*1.7 + 11.)*6., i = floor(v), e = .5*(tn(uv*1.9 + 5.) - .5) + .3*(tn(uv*7.) - .5);
    for (int j = 0; j < 2; j++){ vec3 r = h3(vec2(i + float(j), 3.)); float l = w.g + .35*(r.z - .5) + .5*e, y = w.r + .5*(fract(r.z*7.) - .5)*.7 + .2*e; vec4 q = uTurf[l > .80 ? 4 : l > .44 ? 3 : y > .58 ? 2 : y > .26 ? 1 : 0]; vec3 k = pcol(q.w, p + r.xy, g); T[j] = pow(k, vec3(1.25))*q.rgb*mix(vec3(1), dye, l > .80 ? 0. : l > .44 ? smoothstep(-.40, -.05, 1. - k.r/max(k.g, .01)) : 1.); N[j] = prel(q.w, p + r.xy, g); }
    float k2 = smoothstep(.35, .65, v - i + .25*dot(T[1] - T[0], vec3(1))), bare = smoothstep(.46, .70, w.b + e); vec2 N2 = mix(N[0], N[1], k2); c = mix(T[0], T[1], k2);
    c *= mix(vec3(1), mix(vec3(.80, .90, .78), vec3(1.24, 1.22, .98), smoothstep(.34, .64, tn(uv*.7 + 40.)*.65 + tn(uv*2.3)*.35)), smoothstep(-.20, .10, 1. - c.r/max(c.g, .01))*smoothstep(.35, .80, w.r));      // fresh grass and lighter patches of moss; the leaves on it stay tan
    if (bare > 0.){ vec4 q = uTurf[w.b + .3*e > .74 ? 6 : 5]; c = mix(c, pcol(q.w, p + .37, g)*q.rgb, bare); } nq = n*sqrt(max(0., 1. - dot(N2, N2))) + t*N2.x + b*N2.y; pm = 0;
  } else if (m == 11 && uLawnO.z > 0.){                          // beds: small dark bits of the picture of leaves for bark and soil, some leaves in their true size on them
    vec4 q = uTurf[4]; float li = tn(uv*1.1 + 3.)*.6 + tn(uv*3.7)*.4; vec2 p = uv*vec2(.2, -.2), p1 = p*2.7 + .3*tn(uv*.3); vec4 g = dd*vec4(.2, -.2, .2, -.2)*uFine; vec3 T = pcol(q.w, p1, g*2.7)*q.rgb, L = pcol(q.w, p, g)*q.rgb; vec2 N = prel(q.w, p1, g*2.7), M = prel(q.w, p, g);
    float w = smoothstep(.60, .68, li + .5*(dot(L, vec3(.6)) - .3)); c = mix(c, vec3(dot(c, vec3(.36, .42, .22))), .40); T = 1.12*c*pow(dot(T, vec3(.33))*2.6, 1.6)*mix(vec3(1), T/max(dot(T, vec3(.33)), .02), .5); c = mix(T, L*.85, w); N = mix(N, M, w); nq = n*sqrt(max(0., 1. - dot(N, N))) + t*N.x + b*N.y; pm = 0;
  } else if (m == 7){                                            // December lawn: straw, some olive, bare and littered patches, blades, fallen leaves
    float fs = sqrt(f.x*f.y)*.8 + .08*fm; vec2 w = uv + .05*vec2(tn(uv*6.), tn(uv*6. + 9.));
    float bl = fs < .07 ? tn(w*vec2(13., 44.)) + tn(w*mat2(.6, .8, -.8, .6)*vec2(12., 42.)) + tn(w*mat2(-.5, .87, -.87, -.5)*vec2(14., 46.)) - 1.5 : 0.;
    vec2 g = mat2(.80, .60, -.60, .80)*uv; float tu = tn(g*4.3) - .5, cl = tn(g.yx*1.5 + 3.) - .5, pa = tn(g*.33 + 7.) - .5, li = smoothstep(-.02, .28, pa + .5*cl + .3*tu), gr = smoothstep(.02, .30, tn(g*.13 + 31.) - .5 + .5*cl);
    float q = .54 + .62*bl*see(.07, fs) + .62*tu*see(.24, fs) + .50*cl*see(.7, fs) + .25*(tn(g*9.) - .5)*see(.11, fs) - .16*li;
    c *= q < .5 ? mix(vec3(.26, .235, .19), vec3(1), clamp(q*2., 0., 1.)) : mix(vec3(1), vec3(1.80, 1.80, 1.95), clamp(q*2. - 1., 0., 1.2));
    c *= mix(vec3(1), vec3(.70, .80, .52), gr*(1. - .6*li)*(1. - .65*smoothstep(.45, .95, q)))*mix(vec3(1), vec3(.93, .87, .78), li);
    c = mix(c, vec3(.54, .44, .29), .55*smoothstep(.70, .84, tn(uv*2.9 + 50.) + .18*li)*see(.35, fs)*smoothstep(.02, .10, fs));      // leaves too small to draw
    if (fm < .30){ vec4 L = leaf(uv*2.6, (.20 + .45*li)*see(.7, fm), fm*2.6); c = mix(c, L.rgb, L.a*.96); if (fm < .06){ L = leaf(uv*7.5 + 70., (.12 + .35*li)*see(.2, fm), fm*7.5); c = mix(c, L.rgb*.85, L.a*.9); } }
  } else if (m == 8){                                            // boards
    bool al2 = k >= 128.; k = mod(k, 128.); float w = (k > 0. ? k : 55.)/120.; vec2 q = al2 ? uv.yx : uv, g = al2 ? f.yx : f; float r = h1(vec2(floor(q.y/w), 5.));
    sh = 1. - .55*ln(q.y, w, .025, g.y) + see(w, g.y)*(.12*(r - .5)) + .10*(tn(q*vec2(1.5, 38.)) - .5)*see(.03, g.y);
  } else if (m == 9){ vec3 R = reflect(-E, n); float F = .05 + .5*pow(1. - abs(dot(n, E)), 5.); c = mix(c, lin(sky(R))*smoothstep(-.1, .35, R.z), F); }
  else if (m == 10){                                             // old asphalt: aggregate, bands worn pale along the street, scuffs, long thin cracks. q.x runs along the street
    vec2 q = k >= 128. ? uv.yx : uv; float sp = tn(uv*30.)*.55 + tn(uv*75.)*.45, wx = 1.1*vn(uv*.21) + .35*vn(uv*1.3), wy = 1.1*vn(uv*.19 + 40.) + .35*vn(uv*1.1 + 9.);
    float rag = .34*(tn(q*vec2(.9, 1.5)) - .5) + .24*(tn(q*vec2(3.1, 4.3)) - .5) + .18*(tn(q*11.) - .5)*see(.1, fm), pale = smoothstep(.0, .09, tn(vec2(q.x*.011, q.y*.62 + 3.)) + rag - .72), scuff = smoothstep(.70, .82, tn(q*vec2(1.6, 4.2) + 30.))*see(.25, fm);
    sh = 1. + .42*(sp - .5)*see(.045, fm) + .24*(tn(vec2(q.x*.008 + 5., q.y*.24)) - .5) + .09*(tn(uv*1.7) - .5) + .17*pale + .09*scuff;
    float n1 = vn(vec2(uv.x*.02, uv.y*.11 + wx*.25)) - .5, n2 = vn(vec2(uv.x*.13 + wy*.25, uv.y*.015 + 7.)) - .5, d = min(abs(n1)/max(length(vec2(dFdx(n1), dFdy(n1))), 1e-6), 1.25*abs(n2)/max(length(vec2(dFdx(n2), dFdy(n2))), 1e-6)), hw = max(.022/fm, .5);      // d in pixels
    sh *= 1. - .36*min(1., .06/fm)*(1. - smoothstep(hw*.7, hw + .6, d))*smoothstep(.35, .6, tn(uv*.09 + 3.));
  } else if (m == 11){ sh = 1. + .5*(tn(uv*16.) - .5)*see(.08, fm) + .3*(tn(uv*3.) - .5); vec4 L = fm < .30 ? leaf(uv*2.6, .34*see(.7, fm), fm*2.6) : vec4(0); c = mix(c, L.rgb, L.a*.9); sh = mix(sh, 1., L.a); }
  else if (m == 12){                                             // coursed block
    float e = (k > 0. ? k : 80.)/120., l = e*2., row = floor(uv.y/e), u = uv.x + .5*l*mod(row, 2.); vec2 id = vec2(floor(u/l), row), q = vec2(fract(u/l), fract(uv.y/e)) - .5; float r = h1(id), a = see(e, fm);
    vec2 o = vec2(0., .045), g0 = r*vec2(37., 91.); vec3 h;                                          // rock-faced: a height for the chipped face, its slope catches or loses the sky
    for (int i = 0; i < 3; i++){ vec2 p = uv + (i == 1 ? o.yx : i == 2 ? o : vec2(0.)), d = (.5 - abs(vec2(q.x, q.y) + (p - uv)/vec2(l, e)))*vec2(l, e); vec2 w1 = mat2(.92, .39, -.39, .92)*p; h[i] = smoothstep(-.02, .17, min(d.x, d.y) + .07*(tn(p*vec2(3.1, 5.3) + g0) - .5))*(.030 + .085*tn(w1*vec2(2.6, 5.6) + g0) + .040*tn(p*vec2(5.5, 9.5) + g0.yx)); }
    vec2 sl = (h.yz - h.x)/.045; sh = 1. + a*(.07*(r - .5) - .62*see(.12, fm)*sl.y/sqrt(1. + dot(sl, sl)) + .10*(tn(uv*23.) - .5)*see(.05, fm)); sh *= 1. - .22*max(ln(uv.y, e, .03, f.y), ln(u, l, .03, f.x));
  } else if (m == 13) sh = 1. + .5*(tn(uv*vec2(9., 1.6)) - .5) + .25*(tn(uv*vec2(26., 5.)) - .5)*see(.05, fm);
  else if (m == 14){ sh = 1. + .4*(tn(uv*9.) - .5)*see(.1, fm) + .2*(tn(uv*1.2) - .5); if (fm < .30){ float a = see(.7, fm); vec4 L = leaf(uv*2.4, .85*a, fm*2.4), M = leaf(uv*2.9 + 40., .75*a, fm*2.9); c = mix(c, M.rgb*.86, M.a*a); c = mix(c, L.rgb, L.a*a); sh = mix(sh, 1., max(L.a, M.a)*a); } }
  else if (m == 16){                                           // wall shingles
    float e = (k > 0. ? k : 60.)/120., row = floor(uv.y/e), u = uv.x + h1(vec2(row, 11.))*2., w = .46, id = floor(u/w), r = h1(vec2(id, row)), a = see(w, f.x)*see(e, f.y);
    sh = 1. + .13*(r - .5)*a - .42*ln(uv.y + .02, e, .036, f.y) - .30*ln(u + .16*r, w, .018, f.x)*a;
  }
  else if (m == 19) sh = 1. + .7*(tn(uv*11.) - .5)*see(.12, fm) + .25*(tn(uv*2.) - .5);
  else if (m == 20) emit = 1.;`) + `
  if (m == 10) sh *= min(1. + .80*pow(1. - abs(dot(n, E)), 4.), max(1., .52/max(dot(c, vec3(.333))*sh, .01)));      // worn stone in the road catches the sky when seen from low down
  if (abs(n.z) < .5 && emit == 0.){ float dr = tn(vec2(uv.x*1.9, uv.y*.13)) - .5, bg = tn(uv*.33 + 21.) - .5; sh *= 1. + .13*bg + .09*dr*see(.5, fm) + .05*(tn(uv*3.3) - .5)*see(.3, fm); }      // rain streaks and years on walls and trim
  if (uSnow > 0. && emit == 0.){ float sn = uSnow*smoothstep(.30, .62, n.z + .5*(tn(uv*1.7) - .5) + .25*(tn(uv*6.) - .5))*(m == 10 ? .30 + .5*tn(uv*.4) : m == 6 && lay ? .22 + .5*smoothstep(.45, .7, tn(uv*.8)) : 1.); c = mix(c, vec3(.80, .82, .85)*(.93 + .14*tn(uv*9.)), sn); nq = mix(nq, n, sn); add *= 1. - sn; sh = mix(sh, 1., sn); }
  if (emit < 2.){ float s = emit > 0. ? 1.12 : shade(vP, n)*sh; if (emit == 0.) c *= mix(vec3(1), vec3(.88, .855, .815), smoothstep(.52, .16, gL.w/uOpen.w)*(.25 + .75*tn(uv*.9 + 3.)));      // grime where rain and light do not reach
    if (pm >= 0){ c += add*mix(1., s, .75)/max(s, .01); s *= tilt(n, nq); } oC = vec4(enc(haze(c*s, dist)), ${thin ? 'al' : '1.'}); }
  if (uGuess > 0. && (vM & 128u) != 0u){ float w = .5; oC.rgb = mix(oC.rgb, vec3(.86, .16, .13), .75*ln(uv.x + uv.y, w, .10, length(f))); }
}`
  var skyVS = head + `uniform vec3 uF, uR, uU; out vec3 vD; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2)*2. - 1.; vD = uF + uR*p.x + uU*p.y; gl_Position = vec4(p, 1., 1.); }`
  var skyFS = head + `in vec3 vD; out vec4 oC; void main(){ vec3 d = normalize(vD); oC = vec4(mix(sky(d), vec3(.64, .62, .55), smoothstep(-.02, -.30, d.z)), 1.); }`
  var quadVS = `#version 300 es
out vec2 vU; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = p; gl_Position = vec4(p*2. - 1., 0., 1.); }`
  // contact shade within about 2.5 ft, from the depth picture (whole texels only, or flat ground shades itself)
  var aoFS = head + `
in vec2 vU; out vec4 oC; uniform sampler2D uD; uniform vec2 uTan, uNF, uPx; uniform ivec2 uMax; uniform float uSeed, uProj;
vec3 P(ivec2 c){ c = clamp(c, ivec2(0), uMax); float d = texelFetch(uD, c, 0).r*2. - 1., z = 2.*uNF.x*uNF.y/(uNF.y + uNF.x - d*(uNF.y - uNF.x)); return vec3(((vec2(c) + .5)*uPx*2. - 1.)*uTan*z, -z); }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy)*2; vec3 p = P(c); oC = vec4(1., -p.z, 0., 1.); if (-p.z > 900.) return;
  vec3 r = P(c + ivec2(1, 0)), l = P(c - ivec2(1, 0)), t = P(c + ivec2(0, 1)), b = P(c - ivec2(0, 1));
  vec3 dx = l == p || r != p && abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = b == p || t != p && abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b, n = normalize(cross(dx, dy));
  float R = 2.6, rp = min(R*uProj/-p.z, 170.), a0 = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uSeed)*6.2832, s = 0.;
  if (rp < 1.5) return;
  const int N = 11; for (int i = 0; i < N; i++){ float q = (float(i) + fract(uSeed*7.3 + .5))/float(N), a = a0 + float(i)*2.39996; ivec2 u = c + ivec2(round(vec2(cos(a), sin(a))*sqrt(q)*q*rp)); if (u.x < 0 || u.y < 0 || any(greaterThan(u, uMax))) continue;
    vec3 v = P(u) - p; float vv = dot(v, v), up = dot(v, n) - .012 + p.z*.0012, g = max(0., 1. - vv/(R*R)); s += g*g*max(up, 0.)/sqrt(vv + .02); }
  oC.r = clamp(1. - 2.2*s/float(N), 0., 1.);
}`
  var blurFS = head + `
out vec4 oC; uniform sampler2D uA; uniform ivec2 uDir, uMax;      // shade and distance; a texel at another distance does not count
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); float z = texelFetch(uA, c, 0).g, s = 0., w = 0.; for (int i = -3; i <= 3; i++){ vec2 q = texelFetch(uA, clamp(c + uDir*i, ivec2(0), uMax), 0).rg; float g = exp(-float(i*i)*.16)*max(0., 1. - abs(q.g - z)/(.03*z + .06)); s += g*q.r; w += g; } oC = vec4(s/w, z, 0., 1.); }`
  var endFS = head + `
in vec2 vU; out vec4 oC; uniform sampler2D uC, uA; uniform float uAO, uMode, uSeed; uniform vec4 uPart;      // uPart: how much of the buffers is in use, and up to where one may read
void main(){ vec2 u = min(vU*uPart.xy, uPart.zw); vec3 c = texture(uC, u).rgb; if (uMode < .5){ float a = texture(uA, u).r; if (uAO > 1.5) c = vec3(1); if (uAO > 0.) c *= pow(a, 1.3); } c += (h1(gl_FragCoord.xy + uSeed*61.) - .5)/255.; oC = vec4(c, 1.); }`
  // outline picture for laying over a video frame. 1/depth runs in a straight line across any flat face, so its bends are the edges
  var edgeFS = head + `
out vec4 oC; uniform sampler2D uD; uniform vec2 uTan, uNF, uPx;
float I(ivec2 c){ float d = texelFetch(uD, clamp(c, ivec2(0), textureSize(uD, 0) - 1), 0).r*2. - 1.; return (uNF.y + uNF.x - d*(uNF.y - uNF.x))/(2.*uNF.x*uNF.y); }
vec3 P(ivec2 c){ float z = 1./I(c); return vec3(((vec2(c) + .5)*uPx*2. - 1.)*uTan*z, -z); }
vec3 N(ivec2 c, int s){ vec3 p = P(c); return normalize(cross(P(c + ivec2(s, 0)) - p, P(c + ivec2(0, s)) - p)); }
void main(){ ivec2 c = ivec2(gl_FragCoord.xy); ivec2 hi = textureSize(uD, 0) - 4; float w = I(c), e = 0.; if (w < 1./3000. || any(lessThan(c, ivec2(3))) || any(greaterThan(c, hi))){ oC = vec4(0); return; }
  for (int i = 0; i < 2; i++){ ivec2 o = i == 0 ? ivec2(1, 0) : ivec2(0, 1); float a = I(c + o), b = I(c - o); e = max(e, smoothstep(.012, .03, abs(a + b - 2.*w)/w)); }
  if (w > 1./250.){ vec3 l = N(c - 2, -1), r = N(c + 2, 1), q = N(c + ivec2(2, -2), 1), t = N(c + ivec2(-3, 3), -1); e = max(e, smoothstep(.12, .35, max(1. - dot(l, r), 1. - dot(q, t)))*.8); }
  oC = vec4(e); }`
  var depVS = head + `layout(location=0) in vec3 aP; uniform mat4 uVP; void main(){ gl_Position = uVP*vec4(aP, 1.); }`
  var depFS = `#version 300 es
precision lowp float; void main(){}`
  // one slab of four voxel layers, lit from several directions at a time
  var NL = 4, ND = phone ? 4 : 8
  var volFS = head + `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
in vec2 vU; uniform sampler2DArrayShadow uS; uniform mat4 uM[${ND}]; uniform vec4 uL[${ND}]; uniform vec4 uVolO; uniform vec3 uVolS; uniform float uZ[4];
vec4 at(float z){ vec3 p = uVolO.xyz + vec3(vU*uVolS.xy, z); vec4 s = vec4(0); for (int i = 0; i < ${ND}; i++){ vec3 q = (uM[i]*vec4(p, 1.)).xyz*.5 + .5; s += texture(uS, vec4(q.xy, float(i), q.z - .0010))*vec4(uL[i].xyz, 1.)*uL[i].w; } return s; }
void main(){ o0 = at(uZ[0]); o1 = at(uZ[1]); o2 = at(uZ[2]); o3 = at(uZ[3]); }`
  // voxels inside a house see nothing: give them the light of their lit neighbours so walls don't go dark
  var dilFS = head + `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
uniform sampler3D uVol; uniform int uZ0; uniform float uMin;
vec4 at(int z){ ivec3 c = ivec3(gl_FragCoord.xy, z), hi = textureSize(uVol, 0) - 1; vec4 v = texelFetch(uVol, clamp(c, ivec3(0), hi), 0); if (v.w > uMin) return v; vec4 s = vec4(0); float w = 0.;
  for (int k = -1; k < 2; k++) for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++){ vec4 q = texelFetch(uVol, clamp(c + ivec3(i, j, k), ivec3(0), hi), 0); float g = q.w > uMin ? 1./float(1 + i*i + j*j + k*k) : 0.; s += q*g; w += g; } return w > 0. ? s/w : v; }
void main(){ o0 = at(uZ0); o1 = at(uZ0 + 1); o2 = at(uZ0 + 2); o3 = at(uZ0 + 3); }`

  // shaders compile in the background; V.compiled waits for them without holding the page up
  var progs = [], par = gl.getExtension('KHR_parallel_shader_compile')
  V.compiled = async function(){ for (var p of progs){ while (par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 8)); if (!p.u) p.done() } }
  function prog(vs, fs, name){
    var p = gl.createProgram(), S = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { var h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); return h })
    gl.linkProgram(p); p.done = () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(name + ': ' + (gl.getShaderInfoLog(S[0]) || '') + (gl.getShaderInfoLog(S[1]) || '') + gl.getProgramInfoLog(p)); p.u = {}; for (var i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++){ var a = gl.getActiveUniform(p, i), k = a.name.replace('[0]', ''); p.u[k] = gl.getUniformLocation(p, a.name) } return p }
    progs.push(p); return p
  }
  V.prog = prog; V.head = head; V.windy = windy; V.light = light; V.mirror = mirror; V.phone = phone
  var P = {mesh: prog(meshVS, meshFS(false), 'mesh'), thin: prog(meshVS, meshFS(true), 'thin'), sky: prog(skyVS, skyFS, 'sky'), ao: prog(quadVS, aoFS, 'ao'), blur: prog(quadVS, blurFS, 'blur'), end: prog(quadVS, endFS, 'end'), edge: prog(quadVS, edgeFS, 'edge'), dep: prog(depVS, depFS, 'dep'), vol: prog(quadVS, volFS, 'vol'), dil: prog(quadVS, dilFS, 'dil')}
  var none = gl.createVertexArray()
  // the street as window panes mirror it, all round and from level to straight up: sky white, branches and roofs dark
  var env = (function(){
    var c = document.createElement('canvas'), W = c.width = 2048, H = c.height = 512, x = c.getContext('2d'), s = 7, R = () => (s = s*16807%2147483647)/2147483647; x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.lineCap = 'round'
    var at = (px, w, f) => { for (var o of [0, W, -W]) if (px + o > -w && px + o < W + w){ x.save(); x.translate(o, 0); f(); x.restore() } }
    for (var i = 0; i < 26; i++){ let a = i*W/26 + R()*20, w = 50 + R()*30, h = 34 + R()*34, r = 12 + R()*22, g = 95 + R()*85|0, v = R(), j = v < .4 ? 0 : v < .7 ? w*.28 : w*.42; at(a, 100, () => { x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(a - w/2, H); x.lineTo(a - w/2, H - h); x.lineTo(a - j, H - h - r); x.lineTo(a + j, H - h - r); x.lineTo(a + w/2, H - h); x.lineTo(a + w/2, H); x.fill() }) }
    var limb = (px, py, an, l, w) => { if (w < .5) return; var ex = px + Math.sin(an)*l, ey = py - Math.cos(an)*l, bx = (px + ex)/2 + (R() - .5)*l*.2; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(bx, (py + ey)/2, ex, ey); x.stroke(); for (var n = w > 5 ? 3 : 2, k = 0; k < n; k++) limb(ex, ey, an*.85 + (k - (n - 1)/2)*(.55 + R()*.4) + (R() - .5)*.3, l*(.66 + R()*.22), w*(.58 + R()*.12)) }
    for (i = 0; i < 15; i++){ let a = i*W/15 + R()*60, w = 9 + R()*13, l = 60 + R()*55, q = s; at(a, 400, () => { s = q; x.strokeStyle = '#1c1c1c'; limb(a, H + 4, (R() - .5)*.12, l*1.25, w) }) }
    var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t
  })()
  // the values of h1 at 256 x 256 places
  var noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, noise); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 256, 0, gl.RED, gl.UNSIGNED_BYTE, Uint8Array.from({length: 65536}, (_, i) => { var x = (i & 255)*.1031%1, y = (i >> 8)*.1031%1, d = x*(y + 33.33) + y*(x + 33.33) + x*(x + 33.33); return (x + y + 2*d)*(x + d)%1*255 + .5 })); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)

  // ------------------------------------------------------------------ small maths
  var sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2], cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]], norm = a => { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l] }
  function mul(a, b){ var o = new Float32Array(16); for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) o[c*4 + r] = a[r]*b[c*4] + a[4 + r]*b[c*4 + 1] + a[8 + r]*b[c*4 + 2] + a[12 + r]*b[c*4 + 3]; return o }
  function lookM(e, r, u, f){ return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e), -dot(u, e), dot(f, e), 1]) }
  function planes(m){ var o = []; for (var i = 0; i < 6; i++){ var s = i & 1 ? -1 : 1, j = i >> 1; o.push([m[3] + s*m[j], m[7] + s*m[4 + j], m[11] + s*m[8 + j], m[15] + s*m[12 + j]]) } return o }
  function inside(pl, lo, hi){ for (var i = 0; i < pl.length; i++){ var p = pl[i]; if (p[0]*(p[0] > 0 ? hi[0] : lo[0]) + p[1]*(p[1] > 0 ? hi[1] : lo[1]) + p[2]*(p[2] > 0 ? hi[2] : lo[2]) + p[3] < 0) return false } return true }

  V.inside = inside

  // ------------------------------------------------------------------ meshes
  var lawn = /^(ground|beds)/      // the plants stand on these: their engine gets the triangles, too
  function place(o, key){
    var buf = (t, d) => { var b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b }
    o.id = o.name.replace(/\.(bin|json)$/, ''); o.name = key; o.bytes = o.vb.length + o.ib.byteLength; o.step = o.ib.BYTES_PER_ELEMENT; o.born = V.live ? performance.now() : -1e4
    o.vao = gl.createVertexArray(); gl.bindVertexArray(o.vao); o.vbo = buf(gl.ARRAY_BUFFER, o.vb)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 20, 12); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 1, gl.UNSIGNED_BYTE, 20, 15); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 20, 16)
    o.ibo = buf(gl.ELEMENT_ARRAY_BUFFER, o.ib); gl.bindVertexArray(null); if (lawn.test(o.id) && V.takeGround) V.takeGround(key, o.h, o.vb, Uint32Array.from(o.ib), o.lo, o.hi); o.vb = o.ib = null; V.objs.set(key, o); if (o.h.pics) sheets(o)
    if (o.kind == 'house') for (var id of [o.id, ...o.h.covers || []]){ V.covered.set(String(id), o); V.made.add(String(id)) }
    return o
  }
  V.covered = new Map(); V.made = new Set()      // footprints whose detailed model is on the graphics chip, and all that have one
  V.fromJSON = X.fromJSON; V.upload = (name, M) => { V.drop(name); return place(X.prep(name, M, T.like), name) }
  V.drop = function(name){
    var o = V.objs.get(name); if (!o) return; for (var v of [o.vao, o.pvao]) if (v) gl.deleteVertexArray(v); for (var b of [o.vbo, o.ibo, o.pvbo, o.pibo]) if (b) gl.deleteBuffer(b)
    V.objs.delete(name); for (var [id, h] of V.covered) if (h == o) V.covered.delete(id); if (lawn.test(o.id) && V.takeGround) V.takeGround(name)
  }

  // ------------------------------------------------------------------ scene folder
  // Meshes come in pieces: a packed square of a file (tools/pack.js), or the whole file if it has changed since or there is no pack. A worker fetches and unpacks them, nearest first,
  // as many as there is room for. The picture server (keep) takes the files themselves and waits for all of them
  var pieces = new Map(), files = {}, done = [], busy = 0, tick = 0, again = 0, wake = () => 0, ROOM = opt.keep ? 1e12 : phone ? 90e6 : 450e6, REACH = {ground: phone ? 500 : 900, massing: 1100, house: phone ? 260 : 480, site: phone ? 180 : 320}
  var DATA = {'terrain.json': j => V.terrain = j, 'track.json': j => V.track = j, 'plan.json': j => V.plan = j, 'plants.json': j => V.plants = j, 'night.json': j => V.setNight && V.setNight(j), 'wind.json': j => { zones = j; V.dirty() }, 'trees.json': j => V.treeList = j.trees}
  var crew = new Worker(URL.createObjectURL(new Blob([`(${mesher})().work()`], {type: 'text/javascript'})))
  crew.onmessage = e => {
    var {key, L, err} = e.data, p = pieces.get(key); busy--; done.push(...L.map(o => [key, o]), [key]); wake()
    if (err && p){ V.errors[p.file] = err; console.log('scene file', p.file, err); if (/^pack/.test(p.url)){ var f = files[p.file]; f.bad = f.t || f.bad; f.t = 0; clearTimeout(again); again = setTimeout(V.load, 1000) } }      // look again: packed anew since, or the file itself
  }
  V.workers = [crew]; V.stop = () => { for (var w of V.workers) w.terminate() }; V.errors = {}
  V.load = async function(){
    var get = async (f, o) => { var r = await fetch(base + f, o); if (!r.ok) throw Error(r.status); return r.json() }, fresh = {cache: 'no-store'}, none = {files: {}}
    var [ix, pk] = await Promise.all([get('index.json', fresh), opt.keep ? none : get('pack/index.json', fresh).catch(() => none), T.open()]), now = {}, news = [], data = []
    for (let [f, t] of Object.entries(ix.files)) if (!/^(ground|massing)\.json$/.test(f)){
      var k = pk.files[f]; if ((now[f] = files[f]) && files[f].t == t) continue; news.push(f); delete V.errors[f]
      if (DATA[f]){ now[f] = {t, pieces: []}; data.push(get(f + '?' + t).then(DATA[f]).catch(e => { V.errors[f] = String(e.message || e); console.log('scene file', f, V.errors[f]) })); continue }
      if (k && (k.t != t && Date.now() - t > 6e4 || files[f] && files[f].bad == k.t)) k = null      // in the first minute the pack before will do: a new one is on its way
      now[f] = k ? {t: k.t, covers: k.covers, pieces: k.pieces.map(([n, x0, y0, x1, y1, bytes]) => ({key: n, url: `pack/${n}.gz`, lo: [x0, y0], hi: [x1, y1], bytes}))} : {t, pieces: [{key: f + '?' + t, url: f + '?' + t, bytes: 0}]}
    }
    news.push(...Object.keys(files).filter(f => !(f in now))); files = now
    for (var p of pieces.values()) p.old = true      // stays until the new one is here
    V.made = new Set(); V.models = 0; for (var f in files) files[f].pieces = files[f].pieces.map(p => { var q = pieces.get(p.key) || p; pieces.set(q.key, q); return Object.assign(q, {file: f, kind: X.kind(f, files[f]), old: false}) })
    for (f in files) if (X.kind(f, files[f]) == 'house' && ++V.models) for (var id of [f.split('.')[0], ...files[f].covers || []]) V.made.add(String(id))
    tick = 0; V.stream(0); await Promise.all(data)      // the nearest are on their way before the last of the data is here
    if (news.some(f => /^(terrain|trees|plants)/.test(f))) V.plants && V.setPlants ? V.setPlants(V.plants) : V.treeList && V.setTrees && V.setTrees(V.treeList)
    // nobody has made the ground yet: a flat lawn
    if ([...pieces.values()].some(p => p.kind == 'ground')) V.drop('ground_none'); else V.upload('ground_none', V.fromJSON({parts: [{mat: 'grass', color: '#959374', quads: [-2500, -2500, 8.4, 2500, -2500, 8.4, 2500, 4500, 8.4, -2500, 4500, 8.4]}]}))
    if (opt.keep){ while (tick = 0, V.stream(1e9), V.left()) await new Promise(r => wake = r); T.check() } if (news.length) V.dirty(); return news
  }
  // once a frame: put what has arrived on the graphics chip, for ms milliseconds at most; now and then ask for more and let go of what is far or replaced
  V.stream = function(ms){
    for (var a = performance.now(); done.length && performance.now() - a < ms;){
      var [key, o] = done.shift(), p = pieces.get(key); if (!p || !p.objs) continue; if (o){ p.objs.push(place(o, key + '#' + p.objs.length)); continue }
      p.here = true; if (p.objs.length){ p.bytes = p.objs.reduce((s, o) => s + o.bytes, 0); p.lo = [0, 1].map(c => Math.min(...p.objs.map(o => o.lo[c]))); p.hi = [0, 1].map(c => Math.max(...p.objs.map(o => o.hi[c]))) } relight(p); tick = 0
    }
    if (tick++%10) return; var room = ROOM, L = [...pieces.values()].filter(p => !p.old)
    for (p of L){ p.far = p.lo ? Math.hypot(...[0, 1].map(c => Math.max(p.lo[c] - V.eye[c], 0, V.eye[c] - p.hi[c]))) : 0; p.rank = p.far*(p.lo && [0, 1].reduce((s, c) => s + (p.lo[c] + p.hi[c] - 2*V.eye[c])*V.dir[c], 0) < 0 ? 2 : 1) }
    for (p of L.sort((p, q) => p.far - q.far)){ room -= p.bytes; p.want = opt.keep || (p.objs ? room > -.1*ROOM && p.far < REACH[p.kind]*1.1 : room > 0 && p.far < REACH[p.kind]) }
    for (p of pieces.values()) if (p.old ? !(files[p.file] && files[p.file].pieces.some(q => q.want && !q.here)) : p.here && !p.want){ for (o of p.objs || []) V.drop(o.name); relight(p); p.objs = null; p.here = false; if (p.old) pieces.delete(p.key) }
    for (p of L.filter(p => p.want && !p.objs).sort((p, q) => p.rank - q.rank)) if (busy < 10){ busy++; p.objs = []; crew.postMessage({key: p.key, url: new URL(base + p.url, location).href, name: p.file, like: T.like, whole: !!opt.keep}) }
  }
  // the light has to be made again where something came or went
  V.relight = p => relight(p)
  function relight(p){ still = 0; if (p.lo && p.kind != 'ground') for (var g of vol.G) if ([0, 1].every(c => p.lo[c] < g.O[c] + g.S[c] && p.hi[c] > g.O[c])) g.stale = true }
  // how many pieces are still to come, all or those within so many feet (behind one's back half as many), of some kinds or any
  V.left = (r = 1e9, kinds) => [...pieces.values()].filter(p => p.want && !p.here && p.rank < r && (!kinds || kinds.includes(p.kind))).length
  // height of the surface one stands on: the bridge where there is one (null off it), else the ground
  V.height = function(x, y){
    var T = V.terrain; if (!T) return 8.6
    var d = T.deck; if (d){ var a = Math.round((x - d.x0)/d.step), b = Math.round((y - d.y0)/d.step); if (a > 0 && b > 0 && a < d.nx - 1 && b < d.ny - 1 && d.z[b*d.nx + a] != null){ u = (x - d.x0)/d.step; v = (y - d.y0)/d.step; i = u|0; j = v|0; u -= i; v -= j; var s = 0, q = 0; for (var [m, w] of [[0, (1 - u)*(1 - v)], [1, u*(1 - v)], [d.nx, (1 - u)*v], [d.nx + 1, u*v]]){ z = d.z[j*d.nx + i + m]; if (z != null){ s += z*w; q += w } } return s/q } }
    var u = Math.max(0, Math.min(T.nx - 1.001, (x - T.x0)/T.step)), v = Math.max(0, Math.min(T.ny - 1.001, (y - T.y0)/T.step)), i = u|0, j = v|0, k = j*T.nx + i, z = T.z; u -= i; v -= j
    return (z[k]*(1 - u) + z[k + 1]*u)*(1 - v) + (z[k + T.nx]*(1 - u) + z[k + T.nx + 1]*u)*v
  }

  // the camera of a walk at an instant; both shapes of track.json are read
  V.at = function(walk, t){
    var T = V.track && (V.track.walks ? V.track.walks[walk] : V.track[walk]); if (!T) return null
    if (Array.isArray(T)){
      if (!T.length) return null; var D = Math.PI/180, A = {t: [], eye: [], look: [], up: [], fov: []}
      for (var s of T){ var cy = Math.cos(s.yaw*D), sy = Math.sin(s.yaw*D), cp = Math.cos(s.pitch*D), sp = Math.sin(s.pitch*D), cr = Math.cos((s.roll || 0)*D), sr = Math.sin((s.roll || 0)*D); A.t.push(s.t); A.eye.push([s.x, s.y, s.z]); A.look.push([sy*cp, cy*cp, sp]); A.up.push([-sy*sp*cr + cy*sr, -cy*sp*cr - sy*sr, cp*cr]); A.fov.push(s.fov || 66) }
      T = A; if (V.track.walks) V.track.walks[walk] = A; else V.track[walk] = A
    }
    if (!T.t || !T.t.length) return null
    var a = 0, b = T.t.length - 1; t = Math.max(T.t[0], Math.min(T.t[b], t)); while (b - a > 1){ var m = a + b >> 1; if (T.t[m] <= t) a = m; else b = m }
    var k = b > a ? (t - T.t[a])/(T.t[b] - T.t[a] || 1) : 0, mix = P => P[a].map((v, i) => v + (P[b][i] - v)*k), f = T.fov == null ? 66 : Array.isArray(T.fov) ? T.fov[a] + (T.fov[b] - T.fov[a])*k : T.fov
    return {t, eye: mix(T.eye), dir: norm(mix(T.look)), up: T.up ? norm(mix(T.up)) : [0, 0, 1], fov: f, end: T.t[T.t.length - 1], start: T.t[0]}
  }

  // ------------------------------------------------------------------ pictures (TEXTURE.md)
  // Materials that repeat lie as layers in two array textures (1024 and 2048 pixels), so a house stays one draw call; a file's header names its materials,
  // vertex tag 32 is the first of them. Single pictures have a texture each and are drawn after everything else. Both are fetched nearest first.
  var ASTC = null, ANI = gl.getExtension('EXT_texture_filter_anisotropic'), A2 = gl.TEXTURE_2D_ARRAY
  var T = V.tex = {ix: null, like: {}, root: opt.tex || 'tex/', at: {}, pic: {}, busy: new Set(), done: [], want: [], used: {}, gen: 0, tick: 0}
  P.pic = prog(head + windy + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; uniform mat4 uVP; out vec3 vP, vN; out vec2 vT; void main(){ vN = aN; vP = wind(aP, vN); vT = aT; gl_Position = uVP*vec4(vP, 1.); }`, head + light + mirror + `
in vec3 vP, vN; in vec2 vT; out vec4 oC; uniform sampler2D uPic; uniform vec3 uTint; uniform vec4 uKind; uniform vec2 uPx; uniform float uGuess, uSharp;      // uKind: mirrors, soft, shines, not loaded yet
void main(){
  vec3 n = normalize(vN), E = uEye - vP; float dist = length(E); E /= dist; if (dot(n, E) < 0.) n = -n;
  vec4 p = uKind.w > 0. ? vec4(1) : texture(uPic, vT, uSharp); vec2 g = fwidth(vT)*uPx;
  if (uKind.y < .5){ p.a = clamp((p.a - .5)/clamp(max(g.x, g.y), .02, 1.) + .5, 0., 1.); if (p.a < .02) discard; }      // close up the edge is one pixel wide, not one picture dot
  float s = shade(vP, n); vec3 c = p.rgb*uTint*mix(s, 1.12, uKind.z)*(1. - .1*uKind.x); if (uKind.x > 0.) c += uKind.x*mirror(E, n, vP)*mix(1., s, .75);
  if (uGuess > 0.) c = mix(c, vec3(.72, .02, .015), step(.7, fract((vP.x + vP.y + vP.z)*3.)));
  oC = vec4(enc(haze(c, dist)), p.a);
}`, 'pic')
  function para(t, k, wrap){ for (var [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(t, a, b); if (ANI) gl.texParameterf(t, ANI.TEXTURE_MAX_ANISOTROPY_EXT, k) }
  // the arrays: big holds the 2048 ones. relief beside colour. As many layers as there are materials, up to a limit; made anew when more have come
  function pool(big){
    var k = big ? 'big' : 'small', p = T[k], S = 512, n = Math.min(phone ? 24 : 56, Math.ceil(Object.values(T.ix.mat).filter(e => e && (e.px > 1024 && !phone) == big).length/4)*4)
    if (p && p.n >= n) return p; if (p){ p.t.map(t => gl.deleteTexture(t)); p.who.map(m => delete T.at[m]); T.gen++ } p = T[k] = {S, n, who: Array(n).fill(null), keep: []}
    p.t = [gl.SRGB8_ALPHA8, gl.RGBA8].map(f => { var t = gl.createTexture(); gl.bindTexture(A2, t); gl.texStorage3D(A2, Math.log2(S) + 1, f, S, S, n); para(A2, phone ? 4 : 8, gl.REPEAT); return t }); return p
  }
  T.open = async function(){
    var r = await fetch(T.root + 'index.json', {cache: 'no-store'}), was = T.ix; T.ix = r.ok ? await r.json() : {mat: {}, pic: {}}; T.gen++; T.tick = 0; T.like = Object.fromEntries(Object.entries(T.ix.mat).map(([n, e]) => [n, e.like]))
    for (var k of ['mat', 'pic']) for (var n in was ? was[k] : {}) if (!T.ix[k][n] || !was[k][n] || T.ix[k][n].v != was[k][n].v) T.free(k, n)
  }
  T.check = function(){
    for (var e of Object.keys(V.errors)) if (e.startsWith('tex/')) delete V.errors[e]
    for (var o of V.objs.values()) for (var [K, L] of [['mat', (o.h.tex || []).map(m => m.mat || m)], ['pic', (o.pics || []).map(p => p.name)]]) for (n of L) if (!T.ix[K][n]) V.errors[`tex/${K}/${n}`] = `${o.name} uses it but it is not there (py/tex.py packs pictures)`
  }
  T.free = (k, n) => { if (k == 'pic'){ if (T.pic[n]) gl.deleteTexture(T.pic[n]); delete T.pic[n] } else { for (var p of [T.big, T.small]) if (p && p.who.includes(n)) p.who[p.who.indexOf(n)] = null; delete T.at[n] } T.gen++; still = 0 }
  // which ones are wanted, nearest first; a single picture counts by how large it looks. What no longer fits in is let go
  T.sort = function(){
    var mat = {}, pic = {}, e = V.eye, zoom = Math.tan(V.fov*Math.PI/360)/.577, far = b => Math.hypot(...[0, 1, 2].map(c => Math.max(b.lo[c] - e[c], 0, e[c] - b.hi[c])))*zoom
    for (var o of V.objs.values()) if ((o.h.tex || o.pics) && shown(o)){
      var d = o.h.tex && far(o); for (var m of o.h.tex || []){ m = m.mat || m; if (d < 400 && T.ix.mat[m]) mat[m] = Math.min(d, mat[m] ?? 1e9) }      // from 400 ft on a course is no more than a pixel
      for (var p of o.pics || []) if (T.ix.pic[p.name] && far(p)/p.size < 260) pic[p.name] = Math.min(far(p)/p.size, pic[p.name] ?? 1e9)
    }
    if (PAVE.every(m => T.ix.mat[m])){ for (m of OLD) delete mat[m]; for (m of PAVE) mat[m] = 0 }
    var by = q => Object.keys(q).sort((a, b) => q[a] - q[b]), big = m => T.ix.mat[m].px > 1024 && !phone, room = phone ? 48e6 : 160e6
    T.want = []; for (var b of [true, false]){ var L = by(mat).filter(m => big(m) == b); if (L.length){ var q = pool(b); q.keep = L.slice(0, q.n); T.want.push(...q.keep.filter(m => !(m in T.at)).map(m => ['mat', m, mat[m]])) } }
    var size = n => { var [w, h] = (T.ix.pic[n] || {px: [0, 0]}).px; return w*h*(ASTC ? 1.34 : 5.4) }, sum = 0, keep = by(pic).filter(n => (sum += size(n)) < room); for (n of keep) T.used[n] = T.gen
    sum = 0; for (var n of Object.keys(T.pic).sort((a, b) => T.used[b] - T.used[a])) if ((sum += size(n)) > room) T.free('pic', n)
    T.want.push(...keep.filter(n => !(n in T.pic)).map(n => ['pic', n, pic[n]])); T.want = T.want.filter(([k, n]) => !T.busy.has(k + n)).sort((a, b) => a[2] - b[2])
  }
  T.fetch = async function(k, n){
    T.busy.add(k + n); try {
      var e = T.ix[k][n], u = `${T.root}${k}/${n}.`, S = false && k == 'mat' && phone && e.px > 1024 ? 1024 : 0, r = await fetch(`${u}${k == 'mat' ? 'webp' : e.src}?${e.v}`, S ? {headers: {Range: 'bytes=0-' + (1023 + [...Array(11)].reduce((s, _, i) => s + Math.ceil((1 << i)/6)**2*32, 0))}} : {}); if (!r.ok) throw Error(r.status)
      T.done.push([k, n, e, ASTC ? new Uint8Array(await r.arrayBuffer()) : k == 'mat' ? await r.blob().then(b => Promise.all((e.relief ? [0, 512] : [0]).map(y => createImageBitmap(b, 0, y, 512, 512, {premultiplyAlpha: 'none', colorSpaceConversion: 'none'})))) : await createImageBitmap(await r.blob(), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'})])
    } catch (x){ V.errors[`tex/${k}/${n}`] = String(x.message || x); T.ix[k][n] = undefined; T.busy.delete(k + n) } if (T.wake) T.wake()
  }
  T.put = function(k, n, e, u){
    if (!T.ix[k][n] || T.ix[k][n].v != e.v) return; gl.activeTexture(gl.TEXTURE0); var o = 1024, s = 1
    if (k == 'mat'){
      var p = pool(e.px > 1024 && !phone), i = p.who.findIndex(m => !m || !p.keep.includes(m)); if (i < 0) return; if (p.who[i]) delete T.at[p.who[i]]
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (var j = 0; j < (e.relief ? 2 : 1); j++){ gl.bindTexture(A2, p.t[j]); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.texSubImage3D(A2, 0, 0, 0, i, 512, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, u[j]); gl.generateMipmap(A2) }
      p.who[i] = n; T.at[n] = i + (p.S > 1024 ? 100 : 0)
    } else {
      var [w, h] = e.px, t = gl.createTexture(), N = Math.floor(Math.log2(Math.max(w, h))) + 1; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, N, ASTC ? 0x93D0 : gl.SRGB8_ALPHA8, w, h); para(gl.TEXTURE_2D, phone ? 4 : 8, gl.CLAMP_TO_EDGE)
      if (!ASTC){ gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, u); gl.generateMipmap(gl.TEXTURE_2D) }
      else for (l = N - 1; l >= 0; l--){ var a = w >> l || 1, b = h >> l || 1; z = Math.ceil(a/4)*Math.ceil(b/4)*16; gl.compressedTexSubImage2D(gl.TEXTURE_2D, l, 0, 0, a, b, 0x93D0, u.subarray(o, o + z)); o += z }
      T.pic[n] = t
    }
    T.gen++; still = 0
  }
  // once a frame: take in one that has arrived, ask for the next ones
  T.step = function(all){ var q; while (q = T.done.shift()){ T.put(...q); T.busy.delete(q[0] + q[1]); T.tick = 0; if (!all) break } if (T.tick++%12 == 0) T.sort(); while (T.want.length && T.busy.size < 4){ q = T.want.shift(); T.fetch(q[0], q[1]) } }
  V.settleTex = async function(){ if (T.ix) while (T.tick = 0, T.step(true), T.busy.size || T.done.length) if (!T.done.length) await new Promise(r => T.wake = r) }
  // the numbers of a file's materials, before it is drawn: size, layer (-1: not there yet), stand-in | height of a course's foot, a course, sideways step, brightness | relief, mirrors, mixed
  T.fill = function(o, p){
    if (o.texgen != T.gen){ o.texgen = T.gen; o.texf = new Float32Array(o.h.tex.slice(0, 32).flatMap(m => { var n = m.mat || m, e = T.ix && T.ix.mat[n]; return e ? [1/e.w, 1/e.h, OLD.includes(n) && PAVE.every(q => q in T.at) ? -1 : T.at[n] ?? -1, MAT[e.like] || 0, m.z || 0, (e.course || 0)/12, (e.unit || 0)/12/e.w, e.gain, e.relief ? 1 : 0, e.gloss || 0, e.mix ? 1 : 0, 0] : [1, 1, -1, 0, 0, 0, 0, 1, 0, 0, 0, 0] })) }
    gl.uniform4fv(p.u.uMat, o.texf)
  }
  var PAVE = ['conc_buff', 'conc_smooth', 'asph_old']      // walks, smoother slabs and steps, streets
  var OLD = ['street_lexington_old', 'street_lexington_asphalt']      // earlier pictures of the same: drawn as plain concrete and asphalt, that is with those three
  T.bind = function(p){ if (p.u.uPave) gl.uniform4fv(p.u.uPave, PAVE.flatMap(n => { var e = T.ix && T.ix.mat[n], g = e ? e.gain : 1, on = PAVE.every(q => q in T.at); return [g, g, g, on ? T.at[n] : -1] })); [T.small, T.big].forEach((a, i) => [0, 1].forEach(j => { gl.activeTexture(gl.TEXTURE2 + i*2 + j); gl.bindTexture(A2, a ? a.t[j] : blank); gl.uniform1i(p.u[['uMC', 'uMR', 'uMC2', 'uMR2'][i*2 + j]], 2 + i*2 + j) })); gl.uniform1f(p.u.uFine, still ? .62 : 1) }
  var blank = gl.createTexture(); gl.bindTexture(A2, blank); gl.texStorage3D(A2, 1, gl.RGBA8, 1, 1, 1); gl.bindTexture(A2, null)
  // sheets of a file's pictures: rows of points from the bottom up. The picture lies on them by true length, so it does not stretch where they bend
  function sheets(o){
    var F = [], I = [], len = (a, b) => Math.hypot(...sub(a, b)), sum = L => { var s = 0; L = [0, ...L].map(x => s += x); return L.map(x => x/(s || 1)) }
    o.pics = o.h.pics.map(q => {
      var p = q.p, m = p.length, n = p[0].length, U = sum([...Array(n - 1)].map((_, i) => p.reduce((s, r) => s + len(r[i], r[i + 1]), 0))), W = sum([...Array(m - 1)].map((_, j) => p[j].reduce((s, a, i) => s + len(a, p[j + 1][i]), 0))), at = F.length/8, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]
      for (var j = 0; j < m; j++) for (var i = 0; i < n; i++){ var a = p[j][i]; F.push(...a, ...norm(cross(sub(p[j][Math.min(i + 1, n - 1)], p[j][Math.max(i - 1, 0)]), sub(p[Math.min(j + 1, m - 1)][i], p[Math.max(j - 1, 0)][i]))), U[i], 1 - W[j]); for (var c = 0; c < 3; c++){ lo[c] = Math.min(lo[c], a[c]); hi[c] = Math.max(hi[c], a[c]) } }
      var i0 = I.length; for (j = 0; j < m - 1; j++) for (i = 0; i < n - 1; i++){ var k = at + j*n + i; I.push(k, k + 1, k + n + 1, k, k + n + 1, k + n) }
      return {name: q.pic, tint: q.tint ? [1, 3, 5].map(i => (parseInt(q.tint.substr(i, 2), 16)/255)**2.2) : [1, 1, 1], guess: !!q.guess, i0, n: I.length - i0, lo, hi, size: Math.max(.05, len(lo, hi))}
    })
    o.pvao = gl.createVertexArray(); gl.bindVertexArray(o.pvao); o.pvbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, o.pvbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(F), gl.STATIC_DRAW); [3, 3, 2].forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 32, i*12) })
    o.pibo = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o.pibo); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(I), gl.STATIC_DRAW); gl.bindVertexArray(null)
  }
  T.draw = function(vp, pl, pix){
    var L = [], u = P.pic.u; for (var o of V.objs.values()) if (o.pics && shown(o)) for (var p of o.pics){ var d = Math.hypot(...[0, 1, 2].map(c => (p.lo[c] + p.hi[c])/2 - V.eye[c])), e = T.ix && T.ix.pic[p.name]; if (e && p.size > d*pix && (T.pic[p.name] || !e.cut && !e.soft) && inside(pl, p.lo, p.hi) && !cut(p)) L.push([e.soft ? 1e5 - d : d, o, p, e]) }
    if (!L.length) return; L.sort((a, b) => a[0] - b[0]); gl.useProgram(P.pic); V.lightUniforms(P.pic); gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform1i(u.uPic, 2); gl.uniform1f(u.uSharp, still ? -.7 : 0); gl.activeTexture(gl.TEXTURE2); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    for (var [, o, p, e] of L){
      var t = T.pic[p.name], c = t ? [1, 1, 1] : [1, 3, 5].map(i => (parseInt(e.color.substr(i, 2), 16)/255)**2.2); if (e.soft){ gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false) }      // soft ones come last, far to near
      gl.bindTexture(gl.TEXTURE_2D, t || null); V.wind(P.pic, p.lo, p.hi); gl.uniform3fv(u.uTint, p.tint.map((x, i) => x*c[i])); gl.uniform4f(u.uKind, e.gloss || 0, e.soft ? 1 : 0, e.glow || 0, t ? 0 : 1); gl.uniform2fv(u.uPx, e.px); gl.uniform1f(u.uGuess, V.guess && p.guess ? 1 : 0)
      gl.bindVertexArray(o.pvao); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_INT, p.i0*4); V.stats.calls++
    }
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(null)
  }

  // ------------------------------------------------------------------ drawing
  var shown = (o, p) => !V.only || o.kind == 'ground' || V.only.includes(o.id) || (o.kind == 'site' && V.only.some(i => o.id == 'site_' + i)) || (p && p.id != null && V.only.includes(p.id))
  // V.cut (square-on views of a building): leaves out what stands between the camera and the building
  function cut(o, wide){ return V.cut && o.kind != 'ground' && (wide && o.hi[0] - o.lo[0] + o.hi[1] - o.lo[1] > 400 || V.cut([(o.lo[0] + o.hi[0])/2, (o.lo[1] + o.hi[1])/2])) }
  // What comes in while one looks appears over a third of a second, in more and more of the samples of a pixel; the plain block it replaces goes from the same ones
  var now = 0, rise = o => Math.min(1, (now - o.born)/350), some = (v, not) => { if (v < 1){ gl.enable(gl.SAMPLE_COVERAGE); gl.sampleCoverage(v, not); fading = true } else gl.disable(gl.SAMPLE_COVERAGE) }, fading = false
  // casting: 0 a picture, 1 the light nearby, 2 the light further out
  function meshes(pl, casting, pix, thin){
    var n = 0, L = [], T1 = [], draw = (o, i0, c) => { gl.drawElements(gl.TRIANGLES, c, o.step == 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, i0*o.step); n += c; V.stats.calls++ }
    for (var o of V.objs.values()){
      if (V.noTrees && o.id == 'site_clipped' || o.id == V.hide) continue
      if (V.only && o.kind != 'massing' && !shown(o) || o.id == 'site_xmasday' && V.night > .3 || o.id == 'site_xmasnight' && !(V.night > .3)) continue      // lawn figures let down by day, blown up at night
      if (casting && o.kind == 'ground' || !inside(pl, o.lo, o.hi) || !casting && o.kind != 'massing' && cut(o, true)) continue
      o.far = Math.hypot(...[0, 1, 2].map(c => Math.max(o.lo[c] - V.eye[c], 0, V.eye[c] - o.hi[c]))); L.push(o)
    }
    if (!casting) L.sort((a, b) => a.far - b.far)
    for (o of L){
      gl.bindVertexArray(o.vao); var v = casting ? 1 : rise(o); if (v < 1) some(v)
      if (o.cut){
        var k = casting ? 5 - 2*casting : 0; if (!casting) while (k < WIDE.length - 1 && WIDE[k] > o.far*pix*.45) k++
        if (!casting) V.wind(P.mesh, o.lo, o.hi); if (o.cut[k]){ if (!casting && o.h.tex) T.fill(o, P.mesh); draw(o, 0, o.cut[k]) } if (o.tcut[k]) if (casting) draw(o, o.thin, o.tcut[k]); else T1.push([o, k, v])
      } else {
        if (!casting) V.wind(P.mesh, o.lo, o.hi); if (!casting && o.h.tex) T.fill(o, P.mesh)
        var a = 0, b = 0, flush = () => { if (b > a) draw(o, a, b - a); a = b = 0 }
        // neighbours in one call; a few triangles out of view cost less than another call
        for (var p of o.parts){
          var h = p.id && V.covered.get(p.id), q = h ? casting ? 1 : rise(h) : 0; if (q == 1 || !shown(o, p) || !casting && o.kind == 'massing' && cut(p)){ flush(); continue }
          if (o.parts.length > 1 && !inside(pl, p.lo, p.hi)) continue; if (q){ flush(); some(q, true); draw(o, p.i0, p.n); some(1); continue }
          if (b > a && p.i0 - b > 6000) flush(); if (b == a) a = p.i0; b = p.i0 + p.n
        }
        flush()
      }
      if (v < 1) some(1)
    }
    if (T1.length){ thin(); for (var [o, k, v] of T1){ gl.bindVertexArray(o.vao); V.wind(P.thin, o.lo, o.hi); if (o.h.tex) T.fill(o, P.thin); if (v < 1) some(v); draw(o, o.thin, o.tcut[k]); if (v < 1) some(1) } }
    gl.bindVertexArray(null); return n/3
  }

  // --- sky-visibility voxels
  var vol = {sm: phone ? 512 : 1024, dirs: []}; V.vol = vol
  // directions spread over the dome; an overcast sky is three times brighter overhead than at the horizon, a little brighter to the south-west at 1:30 pm
  ;(function(){
    var N = phone ? 32 : 64, sun = norm([-.38, -.85, .42]), A = 0, B = [0, 0, 0]
    for (var i = 0; i < N; i++){ var z = .03 + .97*(i + .5)/N, a = i*2.399963, r = Math.sqrt(1 - z*z), d = [r*Math.cos(a), r*Math.sin(a), z], w = (1 + 2*z)/3*(1 + .55*Math.pow(Math.max(0, dot(d, sun)), 2)); vol.dirs.push({d, w}) }
    vol.dirs = vol.dirs.map((d, i) => [((i*37)%N), d]).sort((a, b) => a[0] - b[0]).map(d => d[1])          // every batch a fair sample
    for (var q of vol.dirs){ A += q.w; for (var c = 0; c < 3; c++) B[c] += q.w*q.d[c] }
    var up = A/4 + B[2]/2; for (q of vol.dirs) q.w /= up; vol.open = [B[0]/up, B[1]/up, B[2]/up, A/up]
    vol.sh = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, vol.sh); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT16, vol.sm, vol.sm, ND)
    for (var [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, k, v)
    vol.sfb = [...Array(ND)].map((_, i) => { var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, vol.sh, 0, i); gl.drawBuffers([gl.NONE]); return f })
    // d: voxel size, move: how far the walker goes before it is made again, snap: its corners stay on this grid
    vol.G = (phone ? [{nx: 128, nz: 40, d: 1.25}, {nx: 128, nz: 20, d: 4}] : [{nx: 176, nz: 48, d: 1}, {nx: 192, nz: 24, d: 3}]).map((g, n) => Object.assign(g, {ahead: n ? 40 : 34, move: n ? 90 : 26, snap: n ? 24 : phone ? 10 : 8, live: 0, round: -1, stale: true, cx: 1e9, cy: 1e9, at: 0, O: [1e9, 1e9, 0, g.d*1.45], S: [g.nx*g.d, g.nx*g.d, g.nz*g.d]}))
    for (var g of vol.G){
      g.tex = [0, 1, 2].map(() => { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, g.nx, g.nx, g.nz); for (var [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v); return t })
      g.fb = g.tex.map(t => [...Array(g.nz/NL)].map((_, z) => { var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (var i = 0; i < NL; i++) gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, t, 0, z*NL + i); gl.drawBuffers([...Array(NL)].map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f }))
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  })()
  function volStart(g, x, y){
    var s = g.snap, cx = Math.round(x/s)*s, cy = Math.round(y/s)*s, h = 1e9, r = g.S[0]/4; for (var i = -2; i < 3; i++) for (var j = -2; j < 3; j++) h = Math.min(h, V.height(cx + i*r, cy + j*r))
    g.next = {cx, cy, O: [cx - g.S[0]/2, cy - g.S[1]/2, Math.floor((h - 2)/g.d)*g.d, g.O[3]]}; g.round = 0; g.stale = false; g.back = g.live ? 0 : 1
    for (var f of g.fb[g.back]){ gl.bindFramebuffer(gl.FRAMEBUFFER, f); for (i = 0; i < NL; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]) }
  }
  function volStep(g){
    var nx = g.next, ds = vol.dirs.slice(g.round*ND, g.round*ND + ND), c = [nx.cx, nx.cy, nx.O[2] + g.S[2]/2], R = g.S[0]*.5, M = new Float32Array(ND*16), L = new Float32Array(ND*4)
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.viewport(0, 0, vol.sm, vol.sm)
    ds.forEach((q, i) => {
      var f = [-q.d[0], -q.d[1], -q.d[2]], r = norm(cross(f, Math.abs(f[2]) > .99 ? [0, 1, 0] : [0, 0, 1])), u = cross(r, f), hx = 0, hy = 0, hz = 0
      for (var a of [-1, 1]) for (var b of [-1, 1]) for (var k of [-1, 1]){ var p = [a*R, b*R, k*g.S[2]/2]; hx = Math.max(hx, Math.abs(dot(p, r))); hy = Math.max(hy, Math.abs(dot(p, u))); hz = Math.max(hz, Math.abs(dot(p, f))) }
      // the box reaches 150 ft further towards the light, to catch what stands outside it
      var n0 = hz + 150, v = lookM(c, r, u, f), o = new Float32Array([1/hx, 0, 0, 0, 0, 1/hy, 0, 0, 0, 0, -2/(hz + n0), 0, 0, 0, (n0 - hz)/(hz + n0), 1]), m = mul(o, v); M.set(m, i*16); L.set([q.d[0], q.d[1], q.d[2], q.w], i*4)
      gl.bindFramebuffer(gl.FRAMEBUFFER, vol.sfb[i]); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.useProgram(P.dep); gl.uniformMatrix4fv(P.dep.u.uVP, false, m); var pl = planes(m); meshes(pl, g == vol.G[0] ? 1 : 2); if (V.drawTreesDepth && !V.only && !V.noTrees) V.drawTreesDepth(m, pl); if (V.drawCarsDepth && !V.only) V.drawCarsDepth(m, pl)
    })
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.viewport(0, 0, g.nx, g.nx); gl.bindVertexArray(none)
    gl.useProgram(P.vol); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, vol.sh); gl.uniform1i(P.vol.u.uS, 0); gl.uniformMatrix4fv(P.vol.u.uM, false, M); gl.uniform4fv(P.vol.u.uL, L); gl.uniform4fv(P.vol.u.uVolO, nx.O); gl.uniform3fv(P.vol.u.uVolS, g.S)
    for (var z = 0; z < g.nz/NL; z++){ gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb[g.back][z]); gl.uniform1fv(P.vol.u.uZ, [0, 1, 2, 3].map(i => (z*NL + i + .5)*g.d)); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.disable(gl.BLEND)
    if (++g.round*ND < vol.dirs.length) return
    // two rounds of filling in, ending in the texture that isn't on screen
    var src = g.back, dst = 2
    for (var it = 0; it < 2; it++){ gl.useProgram(P.dil); gl.bindTexture(gl.TEXTURE_3D, g.tex[src]); gl.uniform1i(P.dil.u.uVol, 0); gl.uniform1f(P.dil.u.uMin, vol.open[3]*.03)
      for (z = 0; z < g.nz/NL; z++){ gl.bindFramebuffer(gl.FRAMEBUFFER, g.fb[dst][z]); gl.uniform1i(P.dil.u.uZ0, z*NL); gl.drawArrays(gl.TRIANGLES, 0, 3) } var s = src; src = dst; dst = s }
    g.live = src; g.O = nx.O; g.cx = nx.cx; g.cy = nx.cy; g.round = -1; g.at = performance.now(); still = 0
  }
  V.bake = function(all){
    var l = Math.hypot(V.dir[0], V.dir[1]) || 1, k = V.only + '|' + !!V.noTrees; if (k != vol.only){ vol.only = k; for (var g of vol.G) g.stale = true }
    for (g of vol.G){
      var x = V.eye[0] + V.dir[0]/l*g.ahead, y = V.eye[1] + V.dir[1]/l*g.ahead
      if (g.round < 0 && (g.stale && (all || performance.now() - g.at > 600) || Math.hypot(x - g.cx, y - g.cy) > g.move)) volStart(g, x, y)      // (at most so often while things come in)
      if (g.round >= 0){ do volStep(g); while (all && g.round >= 0); if (!all) return true }
    }
  }

  // --- picture buffers
  var W = 0, H = 0, B = {}, still = 0, last = ''
  var tex2 = (fmt, w, h, flt) => { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); for (var k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, flt); for (k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); return t }
  var fbo = (c, d) => { var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (c) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); if (d) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); return f }
  function size(w, h){
    if (w == W && h == H) return; for (var k in B){ var o = B[k]; if (o instanceof WebGLTexture) gl.deleteTexture(o); else if (o instanceof WebGLFramebuffer) gl.deleteFramebuffer(o); else if (o instanceof WebGLRenderbuffer) gl.deleteRenderbuffer(o) }
    W = w; H = h; var S = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = f => { var r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, f, w, h); return r }
    B = {mc: rb(gl.RGBA8), md: rb(gl.DEPTH_COMPONENT24), c: tex2(gl.RGBA8, w, h, gl.LINEAR), d: tex2(gl.DEPTH_COMPONENT24, w, h, gl.NEAREST)}
    B.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, B.ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, B.mc); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, B.md)
    B.rs = fbo(B.c, B.d); B.a = tex2(gl.RG16F, w + 1 >> 1, h + 1 >> 1, gl.LINEAR); B.b = tex2(gl.RG16F, w + 1 >> 1, h + 1 >> 1, gl.NEAREST); B.fa = fbo(B.a); B.fb = fbo(B.b); B.ac = tex2(gl.RGBA16F, w, h, gl.NEAREST); B.fac = fbo(B.ac); still = 0
  }
  function quad(p, target, w, h, tx){ gl.bindFramebuffer(gl.FRAMEBUFFER, target || V.screen || null); gl.viewport(0, 0, w, h); gl.useProgram(p); tx.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[n], i) }) ; gl.bindVertexArray(none) }
  V.lightUniforms = function(p){ var [a, b] = vol.G; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, a.tex[a.live]); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_3D, b.tex[b.live]); gl.uniform1i(p.u.uVol, 0); gl.uniform1i(p.u.uVol2, 1); gl.uniform4fv(p.u.uVolO, a.O); gl.uniform3fv(p.u.uVolS, a.S); gl.uniform4fv(p.u.uVolP, b.O); gl.uniform3fv(p.u.uVolT, b.S); gl.uniform4fv(p.u.uOpen, vol.open); gl.uniform3fv(p.u.uEye, V.eye); if (p.u.uEnv){ gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, env); gl.uniform1i(p.u.uEnv, 8); gl.uniform1f(p.u.uDay, 1 - Math.min(1, (V.night || 0)/.4)) } }
  // --- wind. V.windAt: the second to draw it at, 0 for everything as it was modelled (the picture server; also for whoever asked for less motion)
  var zones = [], air = [], gale = null, blown = 0, less = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)')
  function blow(vp, pix, w, h){
    var t = V.windAt != null ? V.windAt : less && less.matches ? 0 : performance.now()/1000, dark = Math.max(0, Math.min(1, ((V.night || 0) - .3)/.45)), x0 = 1, x1 = -1, y0 = 1, y1 = -1; air = []
    for (var z of zones){
      var far = Math.hypot(...[0, 1, 2].map(c => z.a[c] + z.u[c]*z.L/2 - V.eye[c])); if (far > 220) continue
      // one wind for the whole street: gusts travel along it at 22 ft/s, each cloth ripples and swings in its own time
      var s = t - (z.a[1]*.97 - z.a[0]*.24)/22, ph = (z.a[0]*1.7 + z.a[1]*2.3)%6.283, near = t ? Math.min(1, (220 - far)/60)*(1 - (1 - z.calm)*dark) : 0, g = 1 + .22*Math.sin(s*.83) + .13*Math.sin(s*2.17 + 1.3)
      var push = z.swing*near*g*(.55*Math.sin(t*2.9*z.rate**.5 + ph) + .45*Math.sin(s*1.31 + ph*2)), turn = z.turn*dark, amp = (z.wave + z.swing)*near, c = Math.cos(turn), q = Math.sin(turn), m = cross(z.u, z.w), dn = m[2] > 0 ? -1 : 1, W = z.w.map((v, i) => v*c + dn*m[i]*q), M = cross(z.u, W), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], see = amp > far*pix*.7, X0 = 1, X1 = -1, Y0 = 1, Y1 = -1
      for (var k = 0; k < 8; k++){
        var S = k & 1 ? z.L : 0, O = k & 2 ? z.R : -.1, E = (k & 4 ? 1 : -1)*(z.T + amp), p = [0, 1, 2].map(i => z.a[i] + z.u[i]*S + W[i]*O + M[i]*E), P0 = [0, 1, 2].map(i => z.a[i] + z.u[i]*S + z.w[i]*O + m[i]*E); for (var i = 0; i < 3; i++){ lo[i] = Math.min(lo[i], P0[i]); hi[i] = Math.max(hi[i], P0[i]) }
        var v = [0, 1, 3].map(r => vp[r]*p[0] + vp[4 + r]*p[1] + vp[8 + r]*p[2] + vp[12 + r]); if (v[2] < .3){ if (far < z.L + z.R){ X0 = Y0 = -1; X1 = Y1 = 1 } else see = false; continue } X0 = Math.min(X0, v[0]/v[2]); X1 = Math.max(X1, v[0]/v[2]); Y0 = Math.min(Y0, v[1]/v[2]); Y1 = Math.max(Y1, v[1]/v[2])
      }
      X0 = Math.max(-1, X0); Y0 = Math.max(-1, Y0); X1 = Math.min(1, X1); Y1 = Math.min(1, Y1); if (see && X1 > X0 && Y1 > Y0){ x0 = Math.min(x0, X0); x1 = Math.max(x1, X1); y0 = Math.min(y0, Y0); y1 = Math.max(y1, Y1) }
      air.push({far, lo, hi, A: [...z.a, z.taut ? -z.L : z.L], U: [...z.u, z.R], W: [...z.w, z.T], K: [z.wave*near*g, push, turn, (t*6.283*z.rate + ph)%6.283]})
    }
    air.sort((a, b) => a.far - b.far); return x1 > x0 && t ? [x0 - 12/w, y0 - 12/h, x1 + 12/w, y1 + 12/h] : null
  }
  // the boxes that reach into lo..hi, for the program in use
  V.wind = function(p, lo, hi){
    var L = []; for (var z of air) if (L.length < 6 && z.lo[0] < hi[0] && z.hi[0] > lo[0] && z.lo[1] < hi[1] && z.hi[1] > lo[1] && z.lo[2] < hi[2] && z.hi[2] > lo[2]) L.push(z)
    if (L.length || p.wn !== 0) gl.uniform1i(p.u.uWn, p.wn = L.length); if (!L.length) return
    gl.uniform4fv(p.u.uWa, L.flatMap(z => z.A)); gl.uniform4fv(p.u.uWu, L.flatMap(z => z.U)); gl.uniform4fv(p.u.uWw, L.flatMap(z => z.W)); gl.uniform4fv(p.u.uWk, L.flatMap(z => z.K))
  }
  var halton = (i, b) => { var f = 1, r = 0; while (i > 0){ f /= b; r += f*(i%b); i = Math.floor(i/b) } return r }
  // One frame. o.q: how much of the canvas' width and height is really drawn, then stretched over all of it, so that the size can follow the speed without new buffers. o.move: more to come at once, no need to make it clean.
  // While the camera stands still each frame is shifted a little and averaged in, so a still picture ends up clean
  V.frame = function(w, h, o){
    o = o || {}; size(w, h); if (T.ix) T.step(); now = performance.now()
    var f = norm(V.dir), r = norm(cross(f, V.up)), u = cross(r, f), ty = Math.tan(V.fov*Math.PI/360), tx = ty*w/h, near = .3, far = 6000, k = o.q || 1, W1 = Math.round(w*k), H1 = Math.round(h*k), aw = W1 + 1 >> 1, ah = H1 + 1 >> 1
    var key = [w, h, k, V.eye, f, u, V.fov, V.only, V.guess, !!V.cut, V.epoch || 0, V.snow || 0, V.night || 0].join(); if (key != last || o.move || fading){ last = key; still = 0 }
    var rest = still >= (o.max || 24); if (rest && !(gale && now - blown > 24)) return false      // at rest only what the wind moves in view is drawn anew, 30 times a second
    V.stats.calls = 0; fading = false
    var jx = halton(still + 1, 2) - .5, jy = halton(still + 1, 3) - .5, pr = new Float32Array([1/tx, 0, 0, 0, 0, 1/ty, 0, 0, still && !rest ? jx*2/W1 : 0, still && !rest ? jy*2/H1 : 0, -(far + near)/(far - near), -1, 0, 0, -2*far*near/(far - near), 0]), vp = mul(pr, lookM(V.eye, r, u, f)), pl = planes(vp), pix = 2*ty/H1
    gale = blow(vp, pix, W1, H1); blown = now; if (rest){ if (!gale) return false; var [gx, gy, gX, gY] = [gale[0] - .12, gale[1] - .12, gale[2] + .12, gale[3] + .12]; pl = planes(mul([2/(gX - gx), 0, 0, 0, 0, 2/(gY - gy), 0, 0, 0, 0, 1, 0, -(gX + gx)/(gX - gx), -(gY + gy)/(gY - gy), 0, 1], vp)) }
    var trim = (w, h) => { if (!rest) return; var [a, b, c, d] = gale.map((v, i) => Math.max(0, Math.round(((v + (i < 2 ? -.04 : .04))*.5 + .5)*(i & 1 ? h : w)))); gl.enable(gl.SCISSOR_TEST); gl.scissor(a, b, c - a, d - b) }; trim(W1, H1)
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.ms); gl.viewport(0, 0, W1, H1); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL)
    var use = p => { gl.useProgram(p); V.lightUniforms(p); T.bind(p); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, noise); gl.uniform1i(p.u.uN, 6); gl.uniformMatrix4fv(p.u.uVP, false, vp); gl.uniform1f(p.u.uGuess, V.guess); gl.uniform1f(p.u.uSnow, V.snow || 0); if (V.turf) V.turf(p) }
    use(P.mesh); V.stats.tris = meshes(pl, 0, pix, () => { gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use(P.thin) }); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    if (V.drawCars && !V.only){ gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); V.stats.tris += V.drawCars(vp, pl, H1, ty); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE) }
    if (V.drawGame){ gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); V.drawGame(B.ms, W1, H1, vp); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE) }
    if (V.drawTrees && !V.only && !V.noTrees) V.stats.tris += V.drawTrees(vp, pl, {w: W1, h: H1, ty, f, r, u, still})
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (V.drawXmasTrees) V.stats.tris += V.drawXmasTrees(vp, pl)
    gl.useProgram(P.sky); gl.uniform3fv(P.sky.u.uF, f); gl.uniform3fv(P.sky.u.uR, r.map(x => x*tx)); gl.uniform3fv(P.sky.u.uU, u.map(x => x*ty)); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); T.draw(vp, pl, pix); if (V.drawPanes && !V.only) V.drawPanes(vp); if (V.drawTwigs && !V.only && !V.noTrees) V.drawTwigs()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, B.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, B.rs); for (var b of [gl.COLOR_BUFFER_BIT, gl.DEPTH_BUFFER_BIT]) gl.blitFramebuffer(0, 0, W1, H1, 0, 0, W1, H1, b, gl.NEAREST)
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]); gl.disable(gl.DEPTH_TEST)
    if (o.edges){ quad(P.edge, null, w, h, [['uD', B.d]]); gl.uniform2f(P.edge.u.uTan, tx, ty); gl.uniform2f(P.edge.u.uNF, near, far); gl.uniform2f(P.edge.u.uPx, 1/w, 1/h); gl.drawArrays(gl.TRIANGLES, 0, 3); last = ''; return true }
    trim(aw, ah); quad(P.ao, B.fa, aw, ah, [['uD', B.d]]); var q = P.ao.u; gl.uniform2f(q.uTan, tx, ty); gl.uniform2f(q.uNF, near, far); gl.uniform2f(q.uPx, 1/W1, 1/H1); gl.uniform2i(q.uMax, W1 - 1, H1 - 1); gl.uniform1f(q.uSeed, (still*.618034)%1); gl.uniform1f(q.uProj, H1/2/ty); gl.drawArrays(gl.TRIANGLES, 0, 3)
    for (var i = 0; i < 2; i++){ quad(P.blur, i ? B.fa : B.fb, aw, ah, [['uA', i ? B.b : B.a]]); q = P.blur.u; gl.uniform2i(q.uDir, 1 - i, i); gl.uniform2i(q.uMax, aw - 1, ah - 1); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    trim(W1, H1); var pic = V.night > 0 && V.drawNight ? V.drawNight({w: W1, h: H1, W: w, H: h, c: B.c, d: B.d, vp, pl, f, r, u, tx, ty, near, far}) : B.c      // night.js relights the finished day picture
    var end = (to, from, mode) => { var part = mode ? [1, 1, 1, 1] : [W1/w, H1/h, (W1 - .5)/w, (H1 - .5)/h]; quad(P.end, to, w, h, [['uC', from], ['uA', B.a]]); q = P.end.u; gl.uniform1f(q.uAO, V.ao == null ? 1 : V.ao); gl.uniform1f(q.uMode, mode); gl.uniform1f(q.uSeed, mode ? 0 : still); gl.uniform4fv(q.uPart, part); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.disable(gl.SCISSOR_TEST); V.vp = vp; V.last = {d: B.d, W1, H1, w, h, f, r, u, tx, ty, near, far}; if (o.move){ end(null, pic, 0); return true }
    if (still && !rest){ gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1/(still + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA) }
    if (!rest) end(B.fac, pic, 0); gl.disable(gl.BLEND); if (still + 1 >= (o.from || 0)) end(null, B.ac, 1)
    if (gale){ var [sx, sy, sX, sY] = gale.map((v, i) => Math.max(0, Math.round((v*.5 + .5)*(i & 1 ? h : w)))); gl.enable(gl.SCISSOR_TEST); gl.scissor(sx, sy, sX - sx, sY - sy); end(null, pic, 0); gl.disable(gl.SCISSOR_TEST) }      // not averaged: it would smear
    if (!rest) still++; return true
  }
  V.dirty = () => { still = 0 }
  // milliseconds the graphics chip needs for what f draws, averaged, where the browser will say
  var tq = opt.keep ? null : gl.getExtension('EXT_disjoint_timer_query_webgl2'), query = null
  V.timed = function(f){
    if (query && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)){ var ms = Math.min(60, gl.getQueryParameter(query, gl.QUERY_RESULT)/1e6); V.cost = V.cost ? V.cost + (ms - V.cost)*.12 : ms; gl.deleteQuery(query); query = null }
    if (!tq || query) return f(); query = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, query); f(); gl.endQuery(tq.TIME_ELAPSED_EXT)
  }
  // a finished picture on the canvas, for the picture server
  V.shot = function(o){
    canvas.width = o.w; canvas.height = o.h; V.bake(true); last = ''; still = 0
    if (o.edges) V.frame(o.w, o.h, {edges: 1}); else for (var i = 0, n = o.n || 8, one = new Uint8Array(4); i < n; i++){ V.frame(o.w, o.h, {max: n, from: n}); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one) }      // reading a pixel waits for the pass: eight queued at once took 4 GB
  }
  return V
}

// Scene files (WALK.md section 1): reading, cutting up, packing, putting in order for the graphics chip.
// Needs no page: runs in the page, in a worker (started from its text) and in tools/pack.js
window.mesher = function(){
  var MAT = {paint: 0, siding: 1, shingle: 2, brick: 3, stucco: 4, glass: 5, concrete: 6, grass: 7, wood: 8, metal: 9, asphalt: 10, soil: 11, stone: 12, bark: 13, leaves: 14, foliage: 15, shake: 16, lattice: 17, mesh: 18, gravel: 19, light: 20}
  var WIDE = [2, 1, .5, .25, .12, .06, .03, 0], THIN = [15, 17, 18]
  var floats = M => new Float32Array(M.vb.buffer, M.vb.byteOffset, M.h.nv*5), text = (b, o, n) => JSON.parse(new TextDecoder().decode(new Uint8Array(b, o, n)))
  var kind = (name, h) => /^(ground|terrain)/.test(name) ? 'ground' : /^massing/.test(name) ? 'massing' : /^\d/.test(name) || (h.covers || []).length ? 'house' : 'site'

  function parse(buf){
    var hl = new DataView(buf).getUint32(4, true), h = text(buf, 8, hl), o = 8 + hl
    return {h, vb: new Uint8Array(buf, o, h.nv*20), ib: new Uint32Array(buf, o + h.nv*20, h.ni)}
  }
  function fromJSON(j){
    var tx = (j.tex || []).slice(), tag = m => typeof m == 'number' ? m : !m ? 0 : m in MAT ? MAT[m] : 32 + ((tx.findIndex(t => (t.mat || t) == m) + 1 || tx.push(m)) - 1)      // any other name is a picture
    var tri = 0; for (var p of j.parts || []) tri += (p.tris || []).length/9 + (p.quads || []).length/6
    var ab = new ArrayBuffer(tri*60), F = new Float32Array(ab), B = new Uint8Array(ab), I8 = new Int8Array(ab), n = 0
    var tr = (a, b, c, p, col, m) => { var u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), N = [u[1]*v[2] - u[2]*v[1], u[2]*v[0] - u[0]*v[2], u[0]*v[1] - u[1]*v[0]], l = Math.hypot(...N) || 1; for (var q of [a, b, c]){ F.set(q, n*5); for (var i = 0; i < 3; i++){ I8[n*20 + 12 + i] = Math.round(N[i]/l*127); B[n*20 + 16 + i] = col[i] } B[n*20 + 15] = m; B[n*20 + 19] = p.k || 0; n++ } }
    for (p of j.parts || []){
      var col = Array.isArray(p.color) ? p.color : [1, 3, 5].map(i => parseInt((p.color || '#cccccc').substr(i, 2), 16)), m = tag(p.mat) | (p.guess ? 128 : 0), v = (a, i) => [a[i], a[i + 1], a[i + 2]]
      var T = p.tris || [], Q = p.quads || []; if (Array.isArray(T[0])) T = T.flat(2); if (Array.isArray(Q[0])) Q = Q.flat(2)
      for (var i = 0; i < T.length; i += 9) tr(v(T, i), v(T, i + 3), v(T, i + 6), p, col, m)
      for (i = 0; i < Q.length; i += 12){ tr(v(Q, i), v(Q, i + 3), v(Q, i + 6), p, col, m); tr(v(Q, i), v(Q, i + 6), v(Q, i + 9), p, col, m) }
    }
    return {h: Object.assign({}, j, {parts: undefined, nv: n, ni: n}, tx.length ? {tex: tx} : {}), vb: B.subarray(0, n*20), ib: Uint32Array.from({length: n}, (_, i) => i)}
  }

  // some triangles of a file as a file of their own, corners in the order they are first used. to: one -1 for every corner, and left like that
  function pick(M, tris, to, h){
    var ib = new Uint32Array(tris.length*3), from = [], n = 0
    for (var t of tris) for (var c = 0; c < 3; c++){ var v = M.ib[t*3 + c]; if (to[v] < 0){ to[v] = from.length; from.push(v) } ib[n++] = to[v] }
    var V = new Uint32Array(M.vb.buffer, M.vb.byteOffset, M.h.nv*5), W = new Uint32Array(from.length*5); from.forEach((v, i) => { for (var c = 0; c < 5; c++) W[i*5 + c] = V[v*5 + c]; to[v] = -1 })
    return {h: Object.assign(h, {nv: from.length, ni: n}), vb: new Uint8Array(W.buffer), ib}
  }
  // A house stays whole. What reaches along the street is cut into squares, smaller where there is more in it, so that the near ones can come first; blocks that belong to a footprint stay in one piece.
  function split(name, M){
    var h = M.h, k = kind(name, h), to = new Int32Array(h.nv).fill(-1), all = n => Uint32Array.from({length: n}, (_, i) => i)
    if (k == 'house') return [pick(M, all(h.ni/3), to, h)]
    var C = k == 'massing' && h.chunks, n = C ? C.length : h.ni/3, F = floats(M), box = new Float32Array(n*3), size = i => C ? C[i][2]/3 : 1, out = []
    for (var i = 0; i < n; i++){ var a = C ? C[i][1] : i*3, b = C ? a + C[i][2] : a + 3, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (; a < b; a++){ var v = M.ib[a]*5; x0 = Math.min(x0, F[v]); x1 = Math.max(x1, F[v]); y0 = Math.min(y0, F[v + 1]); y1 = Math.max(y1, F[v + 1]) } box[i*3] = (x0 + x1)/2; box[i*3 + 1] = (y0 + y1)/2; box[i*3 + 2] = Math.max(x1 - x0, y1 - y0) }
    function make(L){
      if (!L.length) return; if (!C) return out.push(pick(M, L, to, {tex: h.tex}))
      var at = 0, T = []; for (var i of L) for (var j = 0; j < C[i][2]/3; j++) T.push(C[i][1]/3 + j)
      out.push(pick(M, T, to, {tex: h.tex, chunks: Array.from(L, i => [C[i][0], (at += C[i][2]) - C[i][2], C[i][2]])}))
    }
    function cut(L, x, y, s){
      if (s <= 32 || s <= 512 && L.reduce((n, i) => n + size(i), 0) < 8000) return make(L)
      var q = [[], [], [], []]; s /= 2; for (var i of L) q[(box[i*3] >= x + s) + 2*(box[i*3 + 1] >= y + s)].push(i); q.forEach((L, i) => cut(L, x + (i & 1)*s, y + (i >> 1)*s, s))
    }
    var L = all(n); make(L.filter(i => box[i*3 + 2] > 256)); cut(L.filter(i => box[i*3 + 2] <= 256), -8192, -8192, 16384)
    if (h.pics) out.push({h: {pics: h.pics, nv: 0, ni: 0}, vb: new Uint8Array(0), ib: new Uint32Array(0)})
    return out
  }

  // The packed form: positions in whole steps of 1/512 ft and every place only once, then which place each corner is at, its other eight bytes, the triangles. Each number is the
  // difference from the one before, or how far back the thing was last new; of all numbers the low bytes come first, then the middle and the high ones. gzip does the rest
  function pack(M){
    var {nv, ni} = M.h, F = floats(M), at = new Map(), P = [], R = [], I = [], zig = v => v << 1 ^ v >> 31, hi = 0
    for (var i = 0; i < nv; i++){ var p = [0, 1, 2].map(c => Math.round(F[i*5 + c]*512)), k = p.join(), u = at.get(k), n = P.length/3; if (u == null){ at.set(k, n); P.push(...p) } R.push(u == null ? 0 : n - u) }
    for (var v of M.ib){ I.push(hi - v); if (v == hi) hi++ }
    var h = new TextEncoder().encode(JSON.stringify(Object.assign({}, M.h, {np: P.length/3}))), out = new Uint8Array(4 + h.length + P.length*3 + nv*11 + ni*3), o = 4 + h.length
    new DataView(out.buffer).setUint32(0, h.length, true); out.set(h, 4); var three = L => { for (var b = 0; b < 24; b += 8) for (var v of L) out[o++] = v >> b }
    for (var c = 0; c < 3; c++) three(P.filter((_, i) => i%3 == c).map((v, i, A) => zig(v - (A[i - 1] || 0)))); three(R)
    for (c = 12; c < 20; c++) for (i = 0; i < nv; i++) out[o++] = M.vb[i*20 + c] ^ (i && M.vb[i*20 - 20 + c])
    three(I); return out
  }
  function unpack(buf){
    var hl = new DataView(buf).getUint32(0, true), h = text(buf, 4, hl), {np, nv, ni} = h, B = new Uint8Array(buf), o = 4 + hl, vb = new Uint8Array(nv*20), F = new Float32Array(vb.buffer), P = new Float32Array(np*3), i, c, a
    var three = n => { for (var a = new Uint32Array(n), i = 0; i < n; i++, o++) a[i] = B[o] | B[o + n] << 8 | B[o + 2*n] << 16; o += 2*n; return a }
    for (c = 0; c < 3; c++){ var v = 0; a = three(np); for (i = 0; i < np; i++) P[i*3 + c] = (v += a[i] >>> 1 ^ -(a[i] & 1))/512 }
    a = three(nv); var n = 0; for (i = 0; i < nv; i++){ v = (a[i] ? n - a[i] : n++)*3; F[i*5] = P[v]; F[i*5 + 1] = P[v + 1]; F[i*5 + 2] = P[v + 2] }
    for (c = 12; c < 20; c++) for (i = 0, v = 0; i < nv; i++) vb[i*20 + c] = v ^= B[o++]
    var ib = three(ni), hi = 0; for (i = 0; i < ni; i++) if ((ib[i] = hi - ib[i]) == hi) hi++
    return {h, vb, ib}
  }

  // For drawing: boards along the longer side of their face; solid triangles, then the ones one sees through, each from the widest to the narrowest, so that from afar those less than half a pixel wide can be left off; boxes.
  // like: the drawn material behind each picture (TEXTURE.md)
  function prep(name, M, like){
    var h = M.h, {nv, ni} = h, F = floats(M), B = M.vb, S = new Int8Array(B.buffer, B.byteOffset, nv*20), ib = M.ib, k = kind(name, h), C = h.chunks, o = {name, kind: k, tris: ni/3}, i, c
    var tag = [...Array(128)].map((_, t) => { var m = (h.tex || [])[t - 32]; return m ? MAT[like[m.mat || m]] || 0 : t }), dd = (a, b) => (F[a] - F[b])**2 + (F[a + 1] - F[b + 1])**2 + (F[a + 2] - F[b + 2])**2
    // joints in a concrete walk lie across it: of a rectangle's triangle the longer side is the middle edge
    if (k != 'ground') for (i = 0; i < ni; i += 3){
      var v = [ib[i], ib[i + 1], ib[i + 2]], m = tag[B[v[0]*20 + 15] & 127]; if (m != 8 && !(m == 6 && B[v[0]*20 + 19])) continue
      var [l, a, b] = [[0, 1], [1, 2], [2, 0]].map(([p, q]) => [dd(v[p]*5, v[q]*5), v[p]*5, v[q]*5]).sort((p, q) => p[0] - q[0])[1], nx = S[v[0]*20 + 12], ny = S[v[0]*20 + 13], flat = Math.abs(S[v[0]*20 + 14]) > 125, r = Math.hypot(nx, ny) || 1
      var across = Math.abs((F[b] - F[a])*(flat ? 1 : -ny/r) + (F[b + 1] - F[a + 1])*(flat ? 0 : nx/r)) < .7*Math.sqrt(l) ? 128 : 0; for (c of v) B[c*20 + 19] = B[c*20 + 19] & 127 | across
    }
    if ((k == 'house' || k == 'site') && !C){
      var nt = ni/3, cls = new Uint8Array(nt), at = new Uint32Array(17)
      for (i = 0; i < nt; i++){ a = ib[i*3]*5; b = ib[i*3 + 1]*5; c = ib[i*3 + 2]*5; var l1 = dd(a, b), l2 = dd(b, c), l3 = dd(c, a), w = Math.sqrt(Math.max(0, 2*(l1*l2 + l2*l3 + l3*l1) - l1*l1 - l2*l2 - l3*l3)/4/(Math.max(l1, l2, l3) || 1)), q = 0; while (q < 7 && w < WIDE[q]) q++; if (THIN.includes(tag[B[a*4 + 15] & 127])) q += 8; cls[i] = q; at[q + 1]++ }
      for (q = 0; q < 16; q++) at[q + 1] += at[q]; var solid = at[8]*3, pad = at[8] & 1, jb = new Uint32Array(ni + pad*3)      // (short indices must start at a multiple of four bytes)
      o.cut = [...at.slice(1, 9)].map(n => n*3); o.thin = solid + pad*3; o.tcut = [...at.slice(9)].map(n => n*3 - solid)
      for (i = 0; i < nt; i++){ q = cls[i]; b = (at[q]++ + (q > 7 ? pad : 0))*3; for (c = 0; c < 3; c++) jb[b + c] = ib[i*3 + c] } ib = jb
    }
    var box = (F, s, n, at) => { var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (var i = 0; i < n; i++) for (var v = at(i)*s, c = 0; c < 3; c++){ var q = F[v + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q } return {lo, hi} }
    if (!nv){ F = new Float32Array(h.pics.flatMap(p => p.p.flat(2))); Object.assign(o, box(F, 3, F.length/3, i => i)) } else if (!C) Object.assign(o, box(F, 5, nv, i => i))
    o.parts = C ? C.map(([id, i0, n]) => Object.assign({id: id == null ? null : String(id), i0, n}, box(F, 5, n, i => ib[i0 + i]))) : [{id: null, i0: 0, n: ni, lo: o.lo, hi: o.hi}]
    if (C) for (var [e, f] of [['lo', Math.min], ['hi', Math.max]]) o[e] = [0, 1, 2].map(c => f(...o.parts.map(p => p[e][c])))
    delete h.chunks; return Object.assign(o, {h, vb: B, ib: C || nv > 65535 ? ib : new Uint16Array(ib)})
  }

  // the worker: fetches a file, whole or cut up, or a packed piece of one, and hands back what is to be drawn
  function work(){
    onmessage = async e => { var {key, url, name, like, whole} = e.data; try {
      for (var r, i = 0; i < 4 && !(r && r.ok); i++){ if (i) await new Promise(f => setTimeout(f, 300*i)); r = await fetch(url, {cache: i ? 'reload' : 'force-cache'}).catch(() => 0) } if (!r || !r.ok) throw Error('not there')
      if (/\.gz$/.test(url)) var L = [unpack(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]
      else { var M = /\.bin$/.test(name) ? parse(await r.arrayBuffer()) : fromJSON(await r.json()); L = whole ? [M] : split(name, M) }
      L = L.map(M => prep(name, M, like)); postMessage({key, L}, [...new Set(L.flatMap(o => [o.vb.buffer, o.ib.buffer]))])
    } catch (x){ postMessage({key, L: [], err: String(x.message || x)}) } }
  }
  return {MAT, WIDE, kind, parse, fromJSON, split, pack, unpack, prep, work}
}

// Draws all plants. What grows where: scene/plants.json; what a kind looks like: plants/<family>.js; both described in PLANTS.md. plants/grow.js grows them in workers.
// Four sorts of piece: tubes (trunks, limbs), strips (thin wood), sprays (small models of bare twigs or stalks: near by strips again, the same ones repeated, further off their picture) and
// cards (cut-out pictures of needles, leaves, turf, taken once from small models). A near plant is drawn clump by clump, each by its own distance; pieces lie in random order, so from further off fewer are drawn, each larger; the last ones shrink away, nothing pops.
window.makeTrees = function(V){
  var gl = V.gl, list = [], P = {}, FAM = ['ground', 'trees', 'conifers', 'clipped', 'broadleaf', 'shrubs', 'grasses', 'perennials'], base = V.plantBase || 'plants/'
  var d2 = t => (t.o[0] - V.eye[0])**2 + (t.o[1] - V.eye[1])**2, BOLD = 1.35, SIZE = V.phone ? 512 : 1024, LAYERS = 24, Q = V.phone ? .55 : 1

  // ------------------------------------------------------------------ shaders
  // sky reaching a point (first moment, amount) out of the engine's two voxel grids; then what of it the piece sees inside its own plant, as a light that is linear in the normal
  var light = V.light.replace('uniform vec3 uEye;', 'uniform highp vec3 uEye;') + `
vec4 skyAt(vec3 p){ vec3 q = (p - uVolO.xyz)/uVolS, e = min(q, 1. - q)*uVolS; float i = smoothstep(0., 14., min(e.x, e.y))*smoothstep(0., 4., e.z); vec4 L = vec4(0);
  if (i < 1.){ vec3 r = (p - uVolP.xyz)/uVolT; e = min(r, 1. - r)*uVolT; float o = smoothstep(0., 40., min(e.x, e.y)); L = o > 0. ? mix(uOpen, textureLod(uVol2, r, 0.), o) : uOpen; }
  return i > 0. ? mix(L, textureLod(uVol, q, 0.), i) : L; }
vec4 leafSky(vec4 L, vec4 s){ float a = max(s.w, 0.); a += (1. - a)*.34*sqrt(a); vec3 m = L.xyz*a + s.xyz*.5*L.w; float w = L.w*a, up = w*.25 + max(m.z, 0.)*.5; return vec4(m*.5 - vec3(0, 0, .12*up), w*.25 + .12*up); }
float lum(vec4 l, vec3 n, float thru){ float f = l.w + dot(l.xyz, n), b = l.w - dot(l.xyz, n); return 1.12*pow(max(f, l.w*.12)*(1. - .4*thru) + thru*max(b, l.w*.12), .85); }
`
  var part = `
uniform highp sampler2D uPart; uniform vec4 uT[4];         // origin, step | how many, growth, tail, -1: dense. Of the ground: how many, reach, most growth, distance from which there are fewer | middle, half height, (0: not dense) | how many at the front are left out
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
vec3 tor(vec4 q, vec3 v){ return v + 2.*cross(-q.xyz, cross(-q.xyz, v) + q.w*v); }
vec4 cell(int id, int k){ int i = id*4 + k; return texelFetch(uPart, ivec2(i & 255, i >> 8), 0); }
float alive(float z){ if (float(gl_InstanceID) < uT[3].x) return 0.; if (uT[1].w > 0.){ float g = clamp(z/uT[1].w, 1., uT[1].z), k = (1. - smoothstep(.7, 1., z/uT[1].y))/(g*g); return clamp((k - float(gl_InstanceID)/uT[1].x)/(k*.25 + 1e-5), 0., 1.)*g; } return clamp((uT[1].x - float(gl_InstanceID))*uT[1].z, 0., 1.)*uT[1].y; }
// dense plants darken the voxels they stand in: ask just outside them
vec3 outside(vec3 p){ if (uT[2].w <= 0.) return p + vec3(0, 0, .4); vec3 b = vec3(uT[2].w, uT[2].w, uT[2].z), c = uT[0].xyz + vec3(uT[2].xy, uT[2].z), e = (p - c)/b; float t = length(e); return c + (t > .1 ? e/t : vec3(0, 0, 1))*(b + 1.7); }
`
  P.card = V.prog(V.head + light + part + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; layout(location=2) in uvec4 aI; layout(location=3) in vec4 aS; layout(location=4) in vec4 aT;
uniform mat4 uVP; uniform float uSeg, uAcross; out vec3 vT; out vec4 vL; flat out vec4 vC; out vec3 vE; flat out vec4 vU; flat out vec3 vEdge; out vec3 vQ; out float vDeep;
void main(){
  int id = int(aI.x) | int(aI.y) << 8 | int(aI.z) << 16; vec4 A = cell(id, 0), B = cell(id, 1), C = cell(id, 2), X = cell(id, 3), q = normalize(aQ); vec3 o = uT[0].xyz + aP.xyz*uT[0].w; float g = alive(distance(o, uEye)), size = aP.w/2048., r = float(aI.w)/255.;
  if (X.w > 0.) g *= smoothstep(X.w*.6, X.w, distance(o, uEye)); if (g <= 0.){ gl_Position = vec4(0, 0, 2, 1); return; }
  int w = int(uAcross) + 1; float s = float(gl_VertexID/w)/uSeg, t = float(gl_VertexID%w)/uAcross*2. - 1., bn = mix(C.x, C.y, r), th = bn*s, l = B.x + B.y*s;
  vec3 v = abs(bn) < .01 ? vec3(l, 0, 0) : vec3(B.x + B.y*sin(th)/bn, 0, -B.y*(1. - cos(th))/bn); v.y = t*B.z;
  // a dry leaf is not flat: the edges roll up, the tip bends, the rest buckles
  if (C.z > 0.){ float a = fract(r*7.31 + .3), b = fract(r*13.7 + .7)*2. - 1., c = fract(r*29.3 + .1)*6.3, d = s - .45; a *= a; v.z += C.z*B.y*((t*t - .3)*(.02 + .42*a) + d*d*(.25 + .55*b) + .055*sin(t*2.6 + s*5. + c) + .05*sin(t*5.5 - s*7. + c*3.)); v.y *= 1. - .30*C.z*a*abs(t); v.x -= sign(d)*C.z*B.y*d*d*.25; }
  vDeep = 1.; if (C.z > 0.) vDeep = clamp(.95 + sign(tor(q, vec3(0, 0, 1)).z)*3.2*(v.z/(C.z*B.y) + .04), .38, 1.4);      // hollows are darker, what stands up is lighter
  vQ = v; vec3 p = o + rot(q, v*(X.y > .5 ? vec3(g, min(g, 1.), 1.) : vec3(g)))*size, E = uEye - p; float z = length(E);
  vec4 L = leafSky(skyAt(outside(o)), aS); vec3 m = tor(q, L.xyz), e = tor(q, E/z), u = tor(q, vec3(0, 0, 1)); float c = cos(th), n = sin(th);      // into the card's own directions, bent with it
  #define BEND(w) vec3(c*w.x - n*w.z, w.y, n*w.x + c*w.z)
  vL = vec4(BEND(m), L.w); vE = BEND(e); vU = vec4(BEND(u), C.w); vC = vec4(aT.rgb*aT.rgb*4., r);
  vEdge = vec3(X.x + (uT[1].w < -.9 ? 2. : uT[1].w < 0. ? 4. : 0.), C.z, X.z); vT = vec3(A.x + A.z*s, A.y + A.w*(t*.5 + .5), B.w); gl_Position = uVP*vec4(p, 1.);
}`, V.head + light + `
precision highp sampler2DArray; uniform sampler2DArray uPic, uNor; uniform float uStill; uniform vec2 uHaze;
in vec3 vT; in vec4 vL; flat in vec4 vC; in vec3 vE; flat in vec4 vU; flat in vec3 vEdge; in vec3 vQ; in float vDeep; out vec4 oC;
void main(){
  vec2 f = fwidth(vT.xy)*${SIZE}.; float mag = max(f.x, f.y); vec4 c = texture(uPic, vT); float a = c.a; if (a < .03) discard;
  vec4 m = texture(uNor, vT); m /= max(m.z, .01); vec3 col = c.rgb/a, n = vec3(m.xy*2. - 1., 0.), E = normalize(vE); n.z = sqrt(max(.01, 1. - dot(n, n))); if (vEdge.y > 0.){ vec3 g = normalize(cross(dFdx(vQ), dFdy(vQ)) + 1e-9); if (dot(g, E) < 0.) g = -g; n = normalize(g + vec3(n.xy, 0.)*.8); } else if (E.z < 0.) n.z = -n.z; n = normalize(mix(n, vU.xyz, vEdge.z));
  a = mag < 1. ? (a - .5)/mag + .5 : min(1., a*(vEdge.x > 1.5 ? 1. + .9*clamp(mag*(vEdge.x > 3.5 ? .2 : .6) - .5, 0., 1.) : 1. + .25*min(mag - 1., 1.))); a *= mix(1., smoothstep(.06, .30, abs(E.z)), mod(vEdge.x, 2.)); a += (h1(gl_FragCoord.xy + uStill*17.3 + vC.w*61.) - .5)*min(mix(.24, .9, clamp(mag*.5 - .5, 0., 1.)), 2.*min(a, 1. - a)); if (a < .04) discard;
  float ne = max(dot(n, E), 0.), rz = dot(2.*ne*n - E, vU.xyz), g = m.a*(.045 + .5*pow(1. - ne, 5.))*smoothstep(-.2, .8, rz)*vL.w*4.;
  oC = vec4(enc(mix(col*vC.rgb*vDeep*lum(vL, n, vU.w) + g*HOR, HOR, uHaze.x)), a);
}`, 'card')
  P.line = V.prog(V.head + light + part + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; layout(location=2) in uvec4 aI; layout(location=3) in vec4 aS; layout(location=4) in vec4 aT;
uniform mat4 uVP; uniform int uSegs; uniform vec4 uPix; uniform highp sampler2D uStrip; out vec4 vC;      // uPix: feet a pixel is wide at one foot, width gained for strips left out, haze
vec3 rgb(float f){ return lin(vec3(floor(f/65536.), mod(floor(f/256.), 256.), mod(f, 256.))/255.); }
void main(){
  int id = int(aI.x) | int(aI.y) << 8 | int(aI.z) << 16, nv = 2*(uSegs + 1), s = gl_VertexID/nv, j = gl_VertexID - s*nv; vec4 A = cell(id, 0); vec3 o = uT[0].xyz + aP.xyz*uT[0].w; float size = aP.w/2048.*alive(distance(o, uEye));
  if (size <= 0. || float(s) >= A.y){ gl_Position = vec4(0, 0, 2, 1); return; }
  int k = int(A.x) + s; ivec2 h = ivec2((k & 255)*4, k >> 8); vec4 a = texelFetch(uStrip, h, 0), b = texelFetch(uStrip, h + ivec2(1, 0), 0), c = texelFetch(uStrip, h + ivec2(2, 0), 0), d = texelFetch(uStrip, h + ivec2(3, 0), 0), q = normalize(aQ);
  float t = float(j >> 1)/float(uSegs), sd = float(j & 1)*2. - 1., r = mix(a.w, b.w, t)*size;
  vec3 p = o + rot(q, (1. - t)*(1. - t)*a.xyz + 2.*t*(1. - t)*b.xyz + t*t*c.xyz)*size, T = normalize(rot(q, mix(b.xyz - a.xyz, c.xyz - b.xyz, t) + 1e-5)), E = uEye - p; float z = length(E), m = z*uPix.x*.6; E /= z;
  vec3 F = normalize(cross(T, E) + 1e-6), n = normalize(E + F*sd*.9 + vec3(0, 0, .25)); float w = r*uPix.y, al, g = 0.;
  if (c.w > .5){ vec3 k = cross(c.xyz - a.xyz, b.xyz - a.xyz); vec3 W = normalize(rot(q, length(k) > 1e-7 ? k : vec3(0, 1, 0)) + 1e-6); float v = dot(W, F); W *= v < 0. ? -1. : 1.; v = abs(v)*w; p += sd*(W*w + F*max(0., m - v)); al = clamp(max(v, w*.22)/m, 0., 1.); n = normalize(cross(T, W)); if (dot(n, E) < 0.) n = -n; g = d.z; }
  else { p += sd*F*max(w, m); al = pow(min(1., w/m), .75); }      // thin wood against the sky looks darker in the video than the share of the pixel it covers
  vec4 L = leafSky(skyAt(outside(o)), aS); vec3 col = mix(rgb(d.x), rgb(d.y), t)*aT.rgb*aT.rgb*4.*lum(L, n, c.w > .5 ? .35 : 0.);
  col += g*(.05 + .5*pow(1. - abs(dot(n, E)), 5.))*L.w*4.*HOR; vC = vec4(enc(mix(col, HOR, uPix.z)), al); gl_Position = uVP*vec4(p, 1.);
}`, V.head + `in vec4 vC; uniform float uStill; out vec4 oC; void main(){ float a = vC.a + step(0., uStill)*(h1(gl_FragCoord.xy + uStill*17.3) - .5)*min(.24, 1. - vC.a); if (a < .03) discard; oC = vec4(vC.rgb, a); }`, 'line')
  P.bill = V.prog(V.head + light + part + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; layout(location=2) in uvec4 aI; layout(location=3) in vec4 aS; layout(location=4) in vec4 aT;
uniform mat4 uVP; out vec3 vT; flat out vec3 vC; void main(){
  int id = (int(aI.x) | int(aI.y) << 8 | int(aI.z) << 16) + 1; vec3 o = uT[0].xyz + aP.xyz*uT[0].w, E = uEye - o; float z = length(E), size = aP.w/2048.*alive(z); if (size <= 0.){ gl_Position = vec4(0, 0, 2, 1); return; }
  vec4 A = cell(id, 0), B = cell(id, 1), q = normalize(aQ); E /= z; vec3 X = rot(q, vec3(1, 0, 0)), F = cross(X, E); F /= max(length(F), .15); float s = float(gl_VertexID >> 1), t = float(gl_VertexID & 1)*2. - 1.;
  vC = aT.rgb*aT.rgb*4.*lum(leafSky(skyAt(outside(o)), aS), normalize(E + vec3(0, 0, .35)), 0.); vT = vec3(A.x + A.z*s, A.y + A.w*(((aI.w & 1u) == 0u ? t : -t)*.5 + .5), B.w); gl_Position = uVP*vec4(o + (X*(B.x + B.y*s) + F*t*B.z)*size, 1.);
}`, V.head + `precision highp sampler2DArray; uniform sampler2DArray uPic; uniform float uStill; uniform vec2 uHaze; in vec3 vT; flat in vec3 vC; out vec4 oC;
void main(){ vec4 c = texture(uPic, vT, -.8); float a = min(1., pow(c.a, .8)*uHaze.y); if (a < .03) discard; a += step(0., uStill)*(h1(gl_FragCoord.xy + uStill*17.3 + vC.r*91.) - .5)*min(.3, 2.*min(a, 1. - a)); oC = vec4(enc(mix(c.rgb/c.a*vC, HOR, uHaze.x)), a); }`, 'bill')
  P.rib = V.prog(V.head + light + part + `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 aA; layout(location=3) in vec4 aB;
uniform mat4 uVP; uniform vec4 uPix; uniform float uSeg; uniform vec3 uWood[2]; out vec4 vL, vP; out vec3 vN, vF; out vec4 vC;
void main(){
  if (float(gl_InstanceID) >= uT[1].x){ gl_Position = vec4(0, 0, 2, 1); return; }
  float t = float(gl_VertexID >> 1)/uSeg, sd = float(gl_VertexID & 1)*2. - 1., t2 = t*t, t3 = t2*t; vec3 A = a0.xyz*uT[0].w, B = a1.xyz*uT[0].w; float l = distance(A, B), r = mix(a0.w, a1.w, t)/16000.; vec3 ta = aA.xyz*l, tb = aB.xyz*l;
  vec3 p = uT[0].xyz + (2.*t3 - 3.*t2 + 1.)*A + (t3 - 2.*t2 + t)*ta + (3.*t2 - 2.*t3)*B + (t3 - t2)*tb, T = normalize((6.*t2 - 6.*t)*(A - B) + (3.*t2 - 4.*t + 1.)*ta + (3.*t2 - 2.*t)*tb + 1e-5), E = uEye - p; float z = length(E), m = z*uPix.x*.6; E /= z;
  vec3 F = normalize(cross(T, E) + 1e-6); vL = leafSky(skyAt(outside(p)), vec4(0, 0, 0, max(0., mix(aA.w, aB.w, t)))); vN = E; vF = F; vP = vec4(sd, t*l, r, fract(dot(a0, vec4(.013, .017, .019, .023))));
  vC = vec4(mix(uWood[1], uWood[0], smoothstep(.008, .06, r)), pow(min(1., r*uPix.y/m), .75)*smoothstep(uPix.w, uPix.w*1.7, r/(z*uPix.x))); p += sd*F*max(r*uPix.y, m) + T*(t - .5)*min(r, .2)*.4; gl_Position = uVP*vec4(p, 1.);
}`, V.head + light + `
in vec4 vL, vP; in vec3 vN, vF; in vec4 vC; uniform float uStill; uniform vec4 uPix; out vec4 oC;
void main(){ float s = clamp(vP.x, -1., 1.), a = vC.a + step(0., uStill)*(h1(gl_FragCoord.xy + uStill*17.3) - .5)*min(.24, 1. - vC.a); if (a < .03) discard; vec3 n = normalize(vF*s + vN*sqrt(1.01 - s*s));
  float k = .80 + .28*vP.w + .26*(vn(vec2(vP.y*3. + vP.w*50., s*1.7)) - .5) + smoothstep(.02, .06, vP.z)*.5*(vn(vec2(vP.y*7. + vP.w*90., s*5.)) - .5); oC = vec4(enc(mix(vC.rgb*k*lum(vL, n, 0.), HOR, uPix.z)), a); }`, 'rib')
  P.tube = V.prog(V.head + part + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in float aU; layout(location=3) in float aV;
uniform mat4 uVP; out vec3 vP, vN; out vec2 vU; out vec2 vR; void main(){ vP = aP.xyz*uT[0].w + uT[0].xyz; vN = aN.xyz; vU = vec2(aU/512., aV); vR = vec2(aP.w/8000., aN.w); gl_Position = uVP*vec4(vP, 1.); }`, V.head + light + `
precision highp sampler2DArray; in vec3 vP, vN; in vec2 vU, vR; uniform vec3 uWood[3]; uniform float uSeed; uniform sampler2DArray uBC, uBR; uniform vec4 uBark; out vec4 oC;       // uBark: layer, brightness, relief, not there: draw it
float crack(vec2 p){ return min(abs(vn(p) - .5), abs(vn(p*vec2(1.31, .87) + 31.) - .5)*1.1)*2.; }
// ridges that run up the stem, part and join again; furrows an inch or so apart on an old trunk, finer on limbs. h is the height of the bark, its slope across takes the light
float ridge(vec2 u, float big){ vec2 w = u + vec2(.05*(vn(u*vec2(3., 1.7)) - .5) + .018*(vn(u*vec2(9., 6.)) - .5), 0.); float a = crack(w*vec2(mix(13., 7.5, big), mix(1.5, 1.15, big))), b = crack(w*vec2(23., 3.1) + 7.); return smoothstep(.0, .42, a)*.75 + .25*smoothstep(0., .4, b); }
void main(){
  if (vR.x < .001){ float i = max(vR.y, 0.); i += (1. - i)*.3*sqrt(i); oC = vec4(enc(mix(uWood[2]*(.5 + .9*vn(vP.xy*9. + vP.z*7.))*i, HOR, 1. - exp(-distance(uEye, vP)/6000.))), 1.); return; }
  vec3 n = normalize(vN), E = uEye - vP, dx = dFdx(vP), dy = dFdy(vP); float z = length(E), f = length(fwidth(vP))*.7, big = smoothstep(.2, .8, vR.x), s1 = 1. - smoothstep(.03, .16, f), s2 = 1. - smoothstep(.006, .035, f);
  vec4 du = vec4(dFdx(vU), dFdy(vU))*vec4(1, -1, 1, -1); vec2 uv = vU*vec2(1, -1) + uSeed*vec2(7.3, 11.9), fu = vU*3.;
  if (uBark.w < .5){      // the picture: two copies, each shown where a slow noise says so, so that it does not repeat up the trunk
    float v = vn(uv*vec2(.0, 1.7) + vP.xy*.5 + uSeed*40.)*3., i = floor(v), w = smoothstep(.3, .7, v - i); vec2 p1 = uv + vec2(h1(vec2(i, 3.)), h1(vec2(i, 7.))), p2 = uv + vec2(h1(vec2(i + 1., 3.)), h1(vec2(i + 1., 7.)));
    vec3 c = mix(textureGrad(uBC, vec3(p1, uBark.x), du.xy, du.zw).rgb, textureGrad(uBC, vec3(p2, uBark.x), du.xy, du.zw).rgb, w)*uBark.y; vec2 N = uBark.z*(mix(textureGrad(uBR, vec3(p1, uBark.x), du.xy, du.zw).rg, textureGrad(uBR, vec3(p2, uBark.x), du.xy, du.zw).rg, w)*2. - 1.);
    vec3 T = normalize(dx*du.w - dy*du.y + 1e-7)*sign(du.x*du.w - du.z*du.y), B = cross(n, T); if (dot(B, dx*du.z - dy*du.x)*sign(du.x*du.w - du.z*du.y) < 0.) B = -B; vec3 m = normalize(n*sqrt(max(.05, 1. - dot(N, N))) + T*N.x + B*N.y);
    float in_ = max(vR.y, 0.); in_ += (1. - in_)*.34*sqrt(in_); float th = smoothstep(.12, .95, vR.x), hi = smoothstep(-.5, .8, m.z); oC = vec4(enc(haze(uWood[0]*mix(mix(vec3(.30, .28, .26), vec3(.56, .56, .47), hi), vec3(1), th)*(1. + .25*(vn(fu*vec2(.8, .35) + 7. + uSeed*9.) - .5))*c*shade(vP, m)*in_, z)), 1.); return; }
  vec3 c = uWood[0]*(1. + .22*(vn(fu*vec2(.8, .35) + 7. + uSeed*9.) - .5)); vec3 x = normalize(cross(vec3(0, 0, 1), n) + 1e-4); float k = 1.;
  if (s1 > 0.){ float e = .012, h = ridge(fu, big), hx = ridge(fu + vec2(e, 0.), big), hy = ridge(fu + vec2(0., e*2.), big); float d = mix(.020, .045, big); vec2 g = vec2(hx - h, (hy - h)*.5)/e*d; n = normalize(n - s1*(x*g.x + cross(n, x)*g.y*.5));
    k = mix(1., mix(.27, 1.28, h), s1*mix(.65, 1., big)); if (s2 > 0.) k *= 1. + s2*(.40*(vn(fu*vec2(60., 14.)) - .5) + .34*(vn(fu*vec2(130., 60.)) - .5)); }
  c *= mix(vec3(1), vec3(.86, .98, .74), smoothstep(.45, .8, vn(vP.xy*.8 + vP.z*.35))*.45);                                  // algae and lichen
  float in_ = max(vR.y, 0.); in_ += (1. - in_)*.34*sqrt(in_); oC = vec4(enc(haze(c*k*shade(vP, n)*in_, z)), 1.);
}`, 'tube')
  P.dep = V.prog(V.head + part + `layout(location=0) in vec4 aP; uniform mat4 uVP; void main(){ gl_Position = uVP*vec4(aP.xyz*uT[0].w + uT[0].xyz, 1.); }`, `#version 300 es
precision lowp float; void main(){}`, 'plantdep')
  // what a dense plant hides of the sky: its first pieces, each standing for many
  P.dec = V.prog(V.head + part + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; layout(location=2) in uvec4 aI; uniform mat4 uVP;
void main(){ int id = int(aI.x) | int(aI.y) << 8 | int(aI.z) << 16; vec4 B = cell(id, 1); vec3 v = vec3(B.x + B.y*float(gl_VertexID >> 1), (float(gl_VertexID & 1)*2. - 1.)*B.z, 0.)*aP.w/2048.*uT[1].y; gl_Position = uVP*vec4(uT[0].xyz + aP.xyz*uT[0].w + rot(normalize(aQ), v), 1.); }`, `#version 300 es
precision lowp float; void main(){}`, 'plantdec')
  // taking the pictures: the model from above, four samples a texel and then two by two texels into one
  P.snap = V.prog(`#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; layout(location=3) in vec3 aB; layout(location=4) in vec4 aX; uniform vec4 uBox; uniform mat3 uTurn; out vec3 vN, vC, vB; out vec4 vX; out float vZ;
void main(){ vec3 p = aP*uTurn; vN = aN*uTurn; vC = aC; vB = aB; vX = aX; vZ = p.z/uBox.z; gl_Position = vec4((p.x - uBox.x)/(uBox.y - uBox.x)*2. - 1., p.y/uBox.z, -p.z/uBox.w, 1.); }`, `#version 300 es
precision highp float; in vec3 vN, vC, vB; in vec4 vX; in float vZ; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ vec3 n = normalize(vN); bool f = n.z >= 0.; if (!f) n = -n; vec3 c = f ? vC : vB; float r = abs(vX.y); c *= 1. + vX.w*(.55*smoothstep(.10, .0, r) + .25*smoothstep(.25, .0, abs(fract(vX.x*7. - r*1.6) - .5) - .25) - .12); c *= mix(.62, 1.04, smoothstep(-1., .25, vZ)); o0 = vec4(c, 1.); o1 = vec4(n.xy*.5 + .5, 1., vX.z); }`, 'snap')
  P.half = V.prog(`#version 300 es
uniform vec4 uR; out vec2 vU; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vU = uR.xy + p*uR.zw; gl_Position = vec4(p*2. - 1., 0., 1.); }`, `#version 300 es
precision highp float; in vec2 vU; uniform sampler2D uA; uniform float uFlat; out vec4 o; vec4 four(){ vec2 e = .5/vec2(textureSize(uA, 0))*2.; return .25*(texture(uA, vU + e) + texture(uA, vU - e) + texture(uA, vU + e*vec2(1, -1)) + texture(uA, vU - e*vec2(1, -1))); }
void main(){ vec4 c = uFlat < 0. ? four() : texture(uA, vU); o = uFlat > 1.5 ? vec4(.5, .5, 1., 0.)*c.a : uFlat > .5 ? vec4(c.rgb*c.a, c.a) : c; }`, 'half')

  // ------------------------------------------------------------------ the album: every small model's pictures, and the table that says where they are
  var tex = (target, f) => { var t = gl.createTexture(); gl.bindTexture(target, t); f(); return t }, par = (target, min, mag) => { gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) }
  var album = (f, n) => tex(gl.TEXTURE_2D_ARRAY, () => { gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) - 1, f, n, n, LAYERS); par(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); })
  var pic = album(gl.SRGB8_ALPHA8, SIZE), nor = album(gl.RGBA8, SIZE/2), table = new Float32Array(256*128*4), tTab = tex(gl.TEXTURE_2D, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 256, 128); par(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST) })
  var ROWS = 256, sticks = new Float32Array(1024*ROWS*4), nStick = 0, tStick = tex(gl.TEXTURE_2D, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1024, ROWS); par(gl.TEXTURE_2D, gl.NEAREST, gl.NEAREST) })
  var room = [], have = new Map(), stain = {tab: false, a: 1e9, b: -1, mip: false}, dark = null; for (var i = 0; i < LAYERS; i++) room.push([0, 0, SIZE, SIZE, i])
  // cells are powers of two and lie on multiples of their size, so their small versions don't run into each other
  function cell(w, h){ var b = null; for (var r of room) if (r[2] >= w && r[3] >= h && (!b || r[2]*r[3] < b[2]*b[3] || r[2]*r[3] == b[2]*b[3] && r[4] < b[4])) b = r; if (!b) return null; room.splice(room.indexOf(b), 1); while (b[2] > w || b[3] > h){ if (b[2]/w >= b[3]/h){ b[2] /= 2; room.push([b[0] + b[2], b[1], b[2], b[3], b[4]]) } else { b[3] /= 2; room.push([b[0], b[1] + b[3], b[2], b[3], b[4]]) } } return b }
  // a cell that is free again joins its other half
  function give(b){ for (var i; (i = room.findIndex(r => r[4] == b[4] && r[2] == b[2] && r[3] == b[3] && (r[1] == b[1] && (r[0] ^ b[0]) == b[2] || r[0] == b[0] && (r[1] ^ b[1]) == b[3]))) >= 0;){ var r = room.splice(i, 1)[0]; b = r[1] == b[1] ? [Math.min(r[0], b[0]), b[1], b[2]*2, b[3], b[4]] : [b[0], Math.min(r[1], b[1]), b[2], b[3]*2, b[4]] } room.push(b) }
  // the album is full: what no plant that stands uses any more goes, the workers are told to send it again when it is needed
  var gaps = [], busy = null
  function tidy(){ leave(1e9); var use = new Set([...list, ...tiles.values()].flatMap(t => t.built ? t.w.ids : [])); for (var o of [busy, ...done.map(d => d[1])]) if (o) for (var i of o.ids) use.add(i); var out = []; for (var [id, M] of have) if (!use.has(id)){ (M.cells || []).forEach(give); if (M.strips) gaps.push([table[id*64], M.strips.length/16]); have.delete(id); out.push(id) } if (out.length){ delete V.errors.plants; for (var w of crew) w.postMessage({forget: out}) } }
  function darkroom(){
    if (dark) return dark; var n = SIZE, S = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), rb = f => { var r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, f, n, n); return r }, d = dark = {fb: gl.createFramebuffer(), out: gl.createFramebuffer(), rs: [], tx: []}
    gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); [gl.SRGB8_ALPHA8, gl.RGBA8].forEach((f, i) => gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, rb(f))); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb(gl.DEPTH_COMPONENT24)); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    ;[gl.SRGB8_ALPHA8, gl.RGBA8].forEach(f => { var t = tex(gl.TEXTURE_2D, () => { gl.texStorage2D(gl.TEXTURE_2D, 1, f, n, n); par(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR) }), b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); d.tx.push(t); d.rs.push(b) }); return d
  }
  var images = new Map(), image = n => { var i = images.get(n); if (!i){ images.set(n, i = new Image()); i.onload = () => { i.ok = true; wake() }; i.onerror = () => { i.ok = i.bad = true; V.errors['picture ' + n] = 'not found'; wake() }; i.src = (V.texBase || 'tex/') + 'pic/' + n + '.png' } return i }
  // one model -> its entries in the table. false: a picture of it is still on its way
  function take(M){
    if (have.has(M.id)) return true
    if (M.pic && !image(M.pic.name).ok) return false
    if (M.strips){ var n = M.strips.length/16, g = gaps.findIndex(g => g[1] == n), at; if (g >= 0) at = gaps.splice(g, 1)[0][0]; else { if ((nStick & 255) + n > 256) nStick = (nStick | 255) + 1; at = nStick; nStick += n } sticks.set(M.strips, at*16); stain.a = Math.min(stain.a, at >> 8); stain.b = Math.max(stain.b, at >> 8); table.set([at, n, M.len, 0], M.id*64) }
    var d = darkroom(), big = M.len, px = (M.px || (big < .2 ? 64 : big < .75 || M.strips ? 128 : 256))*SIZE/1024, pw = v => Math.max(8, Math.min(SIZE/2, 2**Math.ceil(Math.log2(v*(M.strips ? .7 : .85))))), im = M.pic && image(M.pic.name)
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE)
    if (M.tris){ var vb = gl.createBuffer(), va = gl.createVertexArray(); gl.bindVertexArray(va); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, M.tris, gl.STATIC_DRAW); [[0, 3, 0], [1, 3, 12], [2, 3, 24], [3, 3, 36], [4, 4, 48]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 64, o) }) }
    for (var c = 0; c < M.cards; c++){
      var [x0, x1, hw] = M.box[c], L = x1 - x0, W = 2*hw, cw = pw(px*L/big), ch = pw(px*W/big), b = cell(cw, ch) || (tidy(), cell(cw, ch)); while (!b && (cw > 8 || ch > 8)) b = cell(cw = Math.max(8, cw/2), ch = Math.max(8, ch/2)); if (!b){ V.errors.plants = 'no room left for pictures of plants'; table.fill(0, (M.id*4 + c + (M.strips ? 1 : 0))*16, (M.id*4 + c + (M.strips ? 1 : 0))*16 + 16); continue }
      (M.cells = M.cells || []).push(b)
      if (M.tris){
        gl.bindFramebuffer(gl.FRAMEBUFFER, d.fb); gl.viewport(0, 0, cw*2, ch*2); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, cw*2, ch*2); for (var i of [0, 1]) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearBufferfv(gl.DEPTH, 0, [1])
        gl.useProgram(P.snap); gl.uniform4f(P.snap.u.uBox, x0, x1, hw, big*1.5); gl.uniformMatrix3fv(P.snap.u.uTurn, false, M.face[c].slice(0, 3).flat()); gl.bindVertexArray(va); gl.drawArrays(gl.TRIANGLES, 0, M.tris.length/16); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.DEPTH_TEST)
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, d.fb); for (i of [0, 1]){ gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, d.rs[i]); gl.blitFramebuffer(0, 0, cw*2, ch*2, 0, 0, cw*2, ch*2, gl.COLOR_BUFFER_BIT, gl.NEAREST) } gl.readBuffer(gl.COLOR_ATTACHMENT0)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.out); gl.useProgram(P.half); gl.uniform1i(P.half.u.uA, 0); gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(empty); if (im && !im.tx && !im.bad) im.tx = tex(gl.TEXTURE_2D, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); par(gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR) })
      for (i of [0, 1]){ gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, i ? nor : pic, 0, b[4]); gl.viewport(b[0] >> i, b[1] >> i, cw >> i, ch >> i); gl.uniform1f(P.half.u.uFlat, im ? 1 + i : -i); gl.bindTexture(gl.TEXTURE_2D, im && im.tx || d.tx[i]); gl.uniform4f(P.half.u.uR, 0, 0, im ? 1 : cw*2/SIZE, im ? 1 : ch*2/SIZE); gl.drawArrays(gl.TRIANGLES, 0, 3) }
      var e = .5/SIZE; table.set([b[0]/SIZE + e, b[1]/SIZE + e, cw/SIZE - 2*e, ch/SIZE - 2*e, x0, L, hw, b[4], M.bend[0], M.bend[1], M.warp, M.thru, M.cards > 1 ? 1 : 0, M.low, M.sky, M.from], (M.id*4 + c + (M.strips ? 1 : 0))*16)
    }
    if (M.tris){ gl.deleteBuffer(vb); gl.deleteVertexArray(va) } delete M.tris; gl.bindFramebuffer(gl.FRAMEBUFFER, null); stain.tab = stain.mip = true; have.set(M.id, M); return true
  }
  // bark: the pictures of site/tex (TEXTURE.md) whose name begins with bark, a layer each in an array of their own
  var bark = {at: {}, t: [0, 1].map(() => tex(gl.TEXTURE_2D_ARRAY, () => gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, 1, 1, 1)))}, peel = (async () => {
    var root = V.tex.root, L = Object.entries((await (await fetch(root + 'index.json')).json()).mat).filter(([n]) => /^bark/.test(n)).slice(0, V.phone ? 4 : 10); if (!L.length) return
    var t = [gl.SRGB8_ALPHA8, gl.RGBA8].map(f => tex(gl.TEXTURE_2D_ARRAY, () => { gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, f, 512, 512, L.length); par(gl.TEXTURE_2D_ARRAY, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); for (var w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, w, gl.REPEAT) }))
    await Promise.all(L.map(async ([n, e], i) => { var q = await fetch(`${root}mat/${n}.webp?${e.v}`); if (!q.ok) return; var u = await q.blob(); u = await Promise.all((e.relief ? [0, 512] : [0]).map(y => createImageBitmap(u, 0, y, 512, 512, {premultiplyAlpha: 'none', colorSpaceConversion: 'none'}))); gl.activeTexture(gl.TEXTURE0); u.forEach((b, j) => { gl.bindTexture(gl.TEXTURE_2D_ARRAY, t[j]); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 512, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D_ARRAY) }); bark.at[n] = [i, e.gain, e.relief ? 1 : 0, 0]; var own = [1, 3, 5].map(k => (parseInt(e.color.substr(k, 2), 16)/255)**2.2), k2 = Math.pow(.112/(own[0]*.3 + own[1]*.6 + own[2]*.1), .7); var l2 = own[0]*.3 + own[1]*.6 + own[2]*.1; bark.at[n].own = own.map((v, c) => (v + l2)/2*k2*[1.04, .97, .95][c]) })); bark.t = t; V.dirty()
  })().catch(e => { V.errors['bark'] = e.message })
  // (own: the picture's own colour, the pale ones as dark as trunks look against the sky)
  // the picture for a kind: bark_maple_silver, bark_maple, then what trees.js says its bark is like, then bark
  var skin = t => { if (t.gen == bark.t) return t.skin; t.gen = bark.t; var w = t.p.kind.split('-'); for (var n of [w.join('_'), w[0], ...[].concat(t.w.skin || [])].map(x => 'bark_' + x).concat('bark')) if (bark.at[n]) return t.skin = bark.at[n]; return t.skin = [0, 1, 0, 1] }
  var empty = gl.createVertexArray()
  function fix(){       // put what is new on the graphics chip
    if (stain.mip){ for (var t of [pic, nor]){ gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY) } stain.mip = false }
    if (stain.tab){ gl.bindTexture(gl.TEXTURE_2D, tTab); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 128, gl.RGBA, gl.FLOAT, table); stain.tab = false }
    if (stain.b >= 0){ gl.bindTexture(gl.TEXTURE_2D, tStick); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, stain.a, 1024, stain.b - stain.a + 1, gl.RGBA, gl.FLOAT, sticks, stain.a*4096); stain.a = 1e9; stain.b = -1 }
  }
  // every strip has two ends and up to three pieces between: one list of corners for all sprays, by number of pieces
  var corners = [1, 2, 3].map(k => { var A = new Uint16Array(112*k*6), n = 0; for (var s = 0; s < 112; s++) for (var i = 0; i < k; i++){ var b = s*2*(k + 1) + i*2; for (var c of [0, 1, 2, 2, 1, 3]) A[n++] = b + c } var o = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, A, gl.STATIC_DRAW); return {k, b: o} })
  // a leaf near by: 4 by 3 squares
  var sheet = (() => { var A = [], b = gl.createBuffer(); for (var i = 0; i < 4; i++) for (var j = 0; j < 3; j++) for (var c of [0, 1, 4, 4, 1, 5]) A.push(i*4 + j + c); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(A), gl.STATIC_DRAW); return {k: 'sheet', b} })()

  // ------------------------------------------------------------------ growing, in workers, nearest first
  var crew = [], asked = new Map(), done = [], reach = 750, news = false, wake = () => 0, kinds = null
  for (i = 0; i < (V.phone ? 2 : 3); i++){ let w = new Worker(base + 'grow.js' + (V.plantVer ? '?' + V.plantVer : '')); w.idle = false; crew.push(w); if (V.workers) V.workers.push(w)
    w.onmessage = e => { var d = e.data; if (d.bad){ V.errors[d.bad.split(':')[0]] = d.bad; console.log('scene file', d.bad); return } w.idle = true; if (d.ready){ kinds = new Set(d.ready); ask(); wake(); return } if (d.err){ V.errors['plant ' + d.err.split(':')[0]] = d.err; console.log('scene file', d.err) } done.push([asked.get(d.key), d.o]); ask(); wake() }
    w.onerror = e => { V.errors.plants = 'grow.js: ' + e.message; asked.clear(); wake() }; w.postMessage({files: FAM.map(f => f + '.js' + (V.plantVer ? '?' + V.plantVer : '')), phone: V.phone}) }
  // the first worker knows the ground and sees to its tiles before all else
  // (for a single picture only what is near or ahead)
  var ahead = t => { var x = t.o[0] - V.eye[0], y = t.o[1] - V.eye[1], d = Math.hypot(x, y), D = V.dir; return !quick || Math.abs(D[2]) > .7 || d < (t.tile ? 30 : 60) + (t.wide || 0) || (x*D[0] + y*D[1])/Math.hypot(D[0], D[1]) > d*.45 - 25 }
  function ask(){ if (!kinds) return; for (var w of crew) if (w.idle){ var best = null, bd = 1e9; if (w == crew[0]) for (var t of tiles.values()) if (!t.built && !t.bad && !asked.has(t.key) && d2(t) < bd && ahead(t)){ bd = d2(t); best = t } if (!best) bd = reach*reach; if (!best) for (t of list) if (!t.built && !t.bad && !asked.has(t.key) && d2(t) < Math.min(bd, t.far*t.far) && ahead(t)){ bd = d2(t); best = t } if (!best) return; asked.set(best.key, best); w.idle = false; w.postMessage({key: best.key, p: best.p, tile: best.tile}) } }
  // a kind nobody has written yet: the nearest relative, or nothing
  function kin(k){ if (!kinds || kinds.has(k)) return k; var c = k.split('-')[0]; return kinds.has(c) ? c : [...kinds].find(x => x.split('-')[0] == c) || (/^(maple|linden|elm|honeylocust|hackberry|ginkgo|yellowwood|kentucky|london|catalpa|oak|birch|crabapple|serviceberry|magnolia|pear|redbud|hawthorn|baldcypress|locust|ash|tree)/.test(k) ? ['tree'] : /^(pine|fir|hemlock|arborvitae|falsecypress|juniper|spruce)/.test(k) ? ['spruce-norway', 'arborvitae'] : /dry|stalks|iris|fern|peony/.test(k) ? ['stalks'] : /grass|sedge|liriope|tussock|miscanthus/.test(k) ? ['miscanthus'] : ['bush']).find(x => kinds.has(x)) }
  // ------------------------------------------------------------------ tiles of ground round the eye: 0 blades and chips, 1 fallen leaves, 2 turf from further off and creepers
  var GR = [{s: 8, far: V.phone ? 22 : 28}, {s: 24, far: V.phone ? 85 : 130}, {s: 24, far: V.phone ? 85 : 130}], tiles = new Map(), spot = null, areas = null
  V.takeGround = (name, h, vb, ib, lo, hi) => { if (h){ if (!V.night0) h.tex = [...new Set([...(h.tex || []), ...TURF])]; vb = vb.slice().buffer; ib = ib.slice().buffer; crew[0].postMessage({land: name, tex: (h.tex || []).map(m => m.mat || m), vb, ib}, [vb, ib]) } else crew[0].postMessage({land: name}); if (h) lots.set(name, [lo, hi]); [lo, hi] = lots.get(name) || []; if (!h) lots.delete(name); afresh(lo, hi) }
  // The lawn itself is pictures of real lawns (site/tex): straw, mixed, green, leaves on grass, leaves. A map a foot to the dot says how green, how strewn and how worn it is where; the engine's ground shader
  // asks here for both (V.turf) and lays them patch by patch. Leaves gather along walks, kerbs and walls. The second half of the map holds a tint: a lawn's own colour against the one its pictures give it
  var LOOK = {lawn_straw: '#ac956f', lawn: '#938b61', lawn_green: '#6f7c4b', lawn_leaf: '#94855f', leaves: '#a38b6f', lawn_bare: '#857b64', soil: '#74685a'}, TURF = Object.keys(LOOK), chart = null, tone3 = h => [1, 3, 5].map(k => (parseInt(h.substr(k, 2), 16)/255)**2.2)
  var ONCE = [[.12, 'lawn_straw'], [.45, 'lawn'], [.8, 'lawn_green']].map(([g, n]) => [g, tone3(LOOK[n])]), sod = g => { var i = g < ONCE[1][0] ? 0 : 1, [a, A] = ONCE[i], [b, B] = ONCE[i + 1], t = Math.max(0, Math.min(1, (g - a)/(b - a))); return A.map((v, c) => v + (B[c] - v)*t) }, dyed = a => a.color ? tone3(a.color).map((v, c) => Math.max(.5, Math.min(1.7, Math.sqrt(v/sod(a.green)[c])))) : [1, 1, 1]
  function survey(J){
    var [x0, y0, x1, y1] = J.land || [-600, 100, 520, 2400], s = V.phone ? 2 : 1, c = document.createElement('canvas'), w = c.width = Math.ceil((x1 - x0)/s), h = Math.ceil((y1 - y0)/s), x = (c.height = 2*h, c).getContext('2d', {willReadFrequently: true}), base = Object.assign({green: .5, litter: .2, wear: .1}, J.lawn), col = a => `rgb(${[a.green, a.litter, a.wear].map(v => Math.round(255*Math.max(0, Math.min(1, v)))).join()})`, ring = r => { r.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); x.closePath() }
    x.setTransform(1/s, 0, 0, 1/s, -x0/s, -y0/s); x.fillStyle = col(base); x.fillRect(x0, y0, x1 - x0, y1 - y0); x.lineJoin = 'round'; x.globalCompositeOperation = 'lighter'
    for (var [wd, k] of [[7, .04], [3, .06], [1.4, .12]]){ x.lineWidth = wd; x.strokeStyle = `rgb(0,${Math.round(255*k)},0)`; x.beginPath(); (J.edges || []).forEach(ring); x.stroke() }
    x.globalCompositeOperation = 'source-over'; for (var a of J.lawns || []) if (a.ring){ x.save(); x.beginPath(); ring(a.ring); x.clip(); x.globalAlpha = .7; x.fillStyle = col(Object.assign({}, base, a)); x.fill(); x.restore(); for (var q of a.spots || []){ x.globalAlpha = .8; x.fillStyle = col(Object.assign({}, base, a, q[3])); x.beginPath(); x.arc(q[0], q[1], q[2], 0, 7); x.fill() } x.globalAlpha = 1 }
    x.setTransform(1/s, 0, 0, 1/s, -x0/s, h - y0/s); x.fillStyle = 'rgb(128,128,128)'; x.fillRect(x0, y0, x1 - x0, y1 - y0); for (a of J.lawns || []) if (a.ring){ a.green == null && (a.green = base.green); a.dye = dyed(a); x.fillStyle = `rgb(${a.dye.map(v => Math.round(v*128)).join()})`; x.beginPath(); ring(a.ring); x.fill() }
    if (chart) gl.deleteTexture(chart.t); chart = {o: [x0, y0, 1/(w*s), .5/(h*s)], t: tex(gl.TEXTURE_2D, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); par(gl.TEXTURE_2D, gl.LINEAR, gl.LINEAR) })}
    var d = x.getImageData(0, 0, w, h).data, G = new Uint8Array(w*h); for (var i = 0; i < G.length; i++) G[i] = d[i*4 + 1]; return {x0, y0, s, w, h, G}
  }
  V.turf = function(p){
    var X = V.tex, on = chart && X && X.ix && TURF.every(n => n in X.at); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, chart && chart.t); gl.uniform1i(p.u.uLawn, 7); gl.uniform4fv(p.u.uLawnO, on ? chart.o : [0, 0, 0, 0])
    if (on) gl.uniform4fv(p.u.uTurf, TURF.flatMap(n => { var e = X.ix.mat[n]; return [...tone3(LOOK[n]).map(f => f*e.gain**(n == 'lawn_bare' || n == 'soil' ? 1 : 1.25)), X.at[n]] }))
  }
  // only the tiles that touch the piece of ground that came or went
  var lots = new Map(); function afresh(lo, hi){ for (var t of [...tiles.values()]) if (!lo || t.tile.x < hi[0] && t.tile.y < hi[1] && t.tile.x + t.tile.s > lo[0] && t.tile.y + t.tile.s > lo[1]){ free(t); t.dead = true; tiles.delete(t.key); spot = null } }
  function around(){
    var e = V.eye; if (spot && Math.hypot(e[0] - spot[0], e[1] - spot[1]) < 1.5) return; spot = [e[0], e[1]]
    GR.forEach((G, l) => { var s = G.s, F = G.far; for (var j = Math.floor((e[1] - F)/s); j*s < e[1] + F; j++) for (var i = Math.floor((e[0] - F)/s); i*s < e[0] + F; i++){ var dx = Math.max(i*s - e[0], 0, e[0] - i*s - s), dy = Math.max(j*s - e[1], 0, e[1] - j*s - s), k = l + ':' + i + ',' + j; if (dx*dx + dy*dy > F*F || tiles.has(k)) continue
      var x = i*s, y = j*s, o = [x + s/2, y + s/2, V.height(x + s/2, y + s/2) || 0]; tiles.set(k, {key: k, l, o, tile: {l, x, y, s, o}, tone: 0, lo: [x, y, o[2] - 2], hi: [x + s, y + s, o[2] + 2]}) } })
    for (var t of tiles.values()) if (Math.max(Math.abs(t.o[0] - e[0]), Math.abs(t.o[1] - e[1])) > GR[t.l].far*1.2 + GR[t.l].s){ free(t); t.dead = true; tiles.delete(t.key) }
    leave(list.reduce((s, t) => s + (t.built ? weight(t) : 0), 0) - (V.phone ? 1.3e6 : 7e6))
  }

  // plants one has left behind stay, until there are too many pieces or no room in the album: then the farthest of them go, and grow again when one comes back
  var weight = t => t.w.nCard + t.w.nLine + t.w.nRib + (t.w.nTube || 0)/3
  function leave(n){ if (n > 0) for (var t of list.filter(t => t.built && d2(t) > (Math.min(reach, t.far)*1.3 + 40)**2).sort((a, b) => d2(b) - d2(a))){ n -= weight(t); free(t); if (n < 0) return } }
  function build(t, w){
    var buf = d => { var b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); return b }; t.w = w; t.va = {}; t.b = {}
    if (w.nCard) t.b.card = buf(w.cards); if (w.nLine) t.b.line = buf(w.lines); if (w.nRib || w.nLimb) t.b.rib = buf(w.ribs)
    if (w.nTube){ t.b.tube = buf(w.tubes); t.vTube = gl.createVertexArray(); gl.bindVertexArray(t.vTube); gl.bindBuffer(gl.ARRAY_BUFFER, t.b.tube); [0, 1, 2, 3].forEach(l => gl.enableVertexAttribArray(l)); gl.vertexAttribPointer(0, 4, gl.SHORT, false, 20, 0); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 20, 8); gl.vertexAttribPointer(2, 1, gl.SHORT, false, 20, 12); gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 20, 16); t.b.ix = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, t.b.ix); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, w.ix, gl.STATIC_DRAW); t.ixt = w.ix.BYTES_PER_ELEMENT == 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT }
    gl.bindVertexArray(null); t.lo = w.lo.map((x, c) => x + t.o[c]); t.hi = w.hi.map((x, c) => x + t.o[c]); var hw = Math.max(w.hi[0] - w.lo[0], w.hi[1] - w.lo[1])/2; t.wide = hw
    t.mid = [(w.lo[0] + w.hi[0])/2, (w.lo[1] + w.hi[1])/2, (w.lo[2] + w.hi[2])/2, w.nCard > 60 && !t.tile ? hw : 0]; w.cards = w.lines = w.ribs = w.tubes = w.ix = w.parts = null; t.built = true
  }
  // the pieces of a plant from the first-th on, ready to be drawn; made when first asked for
  function bind(t, what, first, ix){
    var k = what + first + (ix ? '+' + ix.k : ''), v = t.va[k]; if (v) return gl.bindVertexArray(v); v = t.va[k] = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, t.b[what]); var o = first*24, at = (l, n, f, norm, b) => { gl.enableVertexAttribArray(l); gl.vertexAttribDivisor(l, 1); gl.vertexAttribPointer(l, n, f, norm, 24, o + b) }
    if (what == 'rib'){ at(0, 4, gl.SHORT, false, 0); at(1, 4, gl.SHORT, false, 8); at(2, 4, gl.BYTE, true, 16); at(3, 4, gl.BYTE, true, 20) }
    else { at(0, 4, gl.SHORT, false, 0); at(1, 4, gl.BYTE, true, 8); at(3, 4, gl.BYTE, true, 16); at(4, 4, gl.UNSIGNED_BYTE, true, 20); gl.enableVertexAttribArray(2); gl.vertexAttribDivisor(2, 1); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_BYTE, 24, o + 12) } if (ix) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ix.b)
  }
  function free(t){ if (!t.built) return; for (var k in t.b) gl.deleteBuffer(t.b[k]); for (k in t.va) gl.deleteVertexArray(t.va[k]); if (t.vTube) gl.deleteVertexArray(t.vTube); t.vTube = null; t.built = false; t.w = null }

  // ------------------------------------------------------------------ the list
  V.setPlants = function(J){
    var old = new Map(list.map(t => [t.key, t])); list = []
    for (var q of J.plants || []){ var kd = kin(q.kind); if (kd != q.kind) V.kinless = Object.assign(V.kinless || {}, {[q.kind]: kd || 'nothing'}); if (!kd) continue; var z = (q.z == null ? V.height(q.x, q.y) : q.z) + (q.on || 0), p = Object.assign({}, q, {kind: kd}); delete p.x; delete p.y; delete p.z; p.seed = q.seed || Math.abs(Math.round(q.x*131 + q.y*7919)) + 1
      if (p.crown) p.crown = p.crown.map(c => [+(c[0] - q.x).toFixed(2), +(c[1] - q.y).toFixed(2)])
      var key = JSON.stringify([q.x, q.y, z.toFixed(2), p]), t = old.get(key); if (t) old.delete(key); else { var r = Math.max(q.r || 0, q.w || 0) || (q.h || 5)*.5; t = {key, p, o: [q.x, q.y, z], tone: (p.seed*.6180339)%1, far: 50 + (V.phone ? 90 : 140)*Math.max(q.h || 4, r*.7), lo: [q.x - r, q.y - r, z - 1], hi: [q.x + r, q.y + r, z + (q.h || 5)*1.1]} } list.push(t) }
    for (t of old.values()) free(t); V.trees = list
    var a = JSON.stringify(areas = {beds: J.beds, lawns: J.lawns, drifts: J.drifts, lawn: J.lawn, edges: J.edges}); if (a != V.plantAreas){ V.plantAreas = a; areas.chart = survey(J); delete areas.edges; crew[0].postMessage({areas}); afresh() }
  }
  // the older list (scene/trees.json), as long as there is no scene/plants.json
  V.setTrees = T => { if (V.plants) return V.setPlants(V.plants); V.setPlants({plants: (T || []).map(q => Object.assign({}, q, {kind: {bare: 'tree', oak: 'tree', columnar: 'tree', conifer: 'spruce-norway', bush: 'bush', shrub: 'yew', hedge: 'yew'}[q.kind || 'bare'], clip: q.kind == 'shrub' ? 'mound' : q.kind == 'hedge' ? 'box' : undefined}))}) }

  // every frame: hand out work, nearest first, and take in finished plants for 3 ms at most, so that nothing stutters
  V.growTrees = function(r){
    reach = r; around(); ask(); for (var a = performance.now(), again = []; done.length && performance.now() - a < 3;){ var [t, o] = done.shift(); if (!t) continue; if (!o){ asked.delete(t.key); t.bad = true; continue } busy = o; var all = o.parts.map(take).every(x => x); busy = null; if (!all){ again.push([t, o]); continue } asked.delete(t.key); if (!o.ids.every(i => have.has(i))){ ask(); continue } if (t.tile ? !t.dead : list.includes(t)){ build(t, o); t.born = quick ? -1e9 : fresh = performance.now(); news = news || !t.tile; V.dirty() } }
    if (performance.now() - fresh < 700) V.dirty()
    done.push(...again); if (news && !asked.size){ news = false; for (var g of V.vol.G) g.stale = true }          // they take some of the light
  }
  var quick = false, fresh = -1e9
  V.settleTrees = async function(){ quick = true; await peel; while (V.growTrees(900), !kinds || asked.size) if (!done.length || done.every(([t, o]) => o && o.parts.some(M => !have.has(M.id)))) await new Promise(r => { wake = r; setTimeout(r, 200) }); quick = false; for (var t of [...list, ...tiles.values()]) t.born = -1e9 }

  // ------------------------------------------------------------------ drawing
  var T = new Float32Array(16), put = (p, t, n, grow, tail, skip) => { T[0] = t.o[0]; T[1] = t.o[1]; T[2] = t.o[2]; T[3] = t.w.S; T[4] = n; T[5] = grow; T[6] = tail; T[7] = -t.w.dense; T[8] = t.mid[0]; T[9] = t.mid[1]; T[10] = t.mid[2]; T[11] = t.mid[3]; T[12] = skip || 0; gl.uniform4fv(p.u.uT, T) }
  // so many of n pieces of a given length in feet at this distance, and how much larger each: none smaller on the picture than px pixels
  // of the ground, whose tiles are so large that each piece goes by its own distance: how many the nearest corner needs
  var spread = (p, t, n, len, pix, px, most) => { var F = GR[t.l].far, d0 = len/(px*pix), g = Math.max(1, Math.min(most, t.dist/d0)), x = Math.max(0, Math.min(1, (t.dist/F - .7)/.3)), k = (1 - x*x*(3 - 2*x))/(g*g), N = n*young(t); put(p, t, N, F, most); T[7] = d0; gl.uniform4fv(p.u.uT, T); return [Math.min(n, Math.ceil(N*k)), g] }, young = t => { var a = Math.min(1, (performance.now() - t.born)/500); return a*a }
  var fewer = (n, len, dist, pix, px, most) => { var g = Math.min(most, Math.max(1, px*dist*pix/len)); return [Math.max(1, Math.ceil(n/(g*g))), g] }
  // the clumps of a near plant that are in the picture, nearest first: f(row in the list of clumps, distance). A far one in one go: from the last row, which holds a share of all pieces from everywhere, if that is enough, or all there are
  function clumps(t, L, pl, enough, all, f){
    var far = L.length - 14, S = []; if (t.dist > 45 || t.dist > t.wide*3){ if (enough(far, t.dist)) return f(far, t.dist); if (all(t.dist)) return f(-1, t.dist) }
    for (var i = 0; i < far; i += 14){ var r = L[i + 5], c = [0, 1, 2].map(k => t.o[k] + L[i + 2 + k]); if (V.inside(pl, c.map(x => x - r), c.map(x => x + r))) S.push([i, Math.max(1.5, Math.hypot(c[0] - V.eye[0], c[1] - V.eye[1], c[2] - V.eye[2]) - r)]) }
    S.sort((a, b) => a[1] - b[1]).forEach(s => f(s[0], s[1]))
  }
  V.drawTreesDepth = function(m, pl){
    var see = list.filter(t => t.built && (t.w.nCast || t.mid[3]) && V.inside(pl, t.lo, t.hi)); if (!see.length) return
    gl.useProgram(P.dep); gl.uniformMatrix4fv(P.dep.u.uVP, false, m); for (var t of see) if (t.w.nCast){ put(P.dep, t, 0, 0, 0); gl.bindVertexArray(t.vTube); gl.drawElements(gl.TRIANGLES, t.w.nCast, t.ixt, 0) }
    gl.useProgram(P.dec); gl.uniformMatrix4fv(P.dec.u.uVP, false, m); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tTab); gl.uniform1i(P.dec.u.uPart, 2); gl.activeTexture(gl.TEXTURE0)
    for (t of see) if (t.mid[3]){ var L = t.w.cardLots, n = Math.min(L ? L[L.length - 13] : t.w.nCard, 420); put(P.dec, t, n, Math.min(3, .8*Math.sqrt(t.w.nCard/n)), 0); bind(t, 'card', L ? L[L.length - 14] : 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n) } gl.bindVertexArray(null)
  }
  // the fine twigs are blended in after the sky, which keeps them smooth while one walks; at night they go with the rest, because night.js needs their depth.
  // Until an engine calls V.drawTwigs they are drawn with the rest too
  var soft = false, fine = null
  V.drawTwigs = function(){
    if (!soft){ soft = true; V.dirty(); return } if (!fine) return
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); fine(); fine = null; gl.depthMask(true); gl.disable(gl.BLEND)
  }
  V.drawTrees = function(vp, pl, c){
    fine = null; fix(); var off = V.plantsOff || {}, see = [...list, ...tiles.values()].filter(t => t.built && V.inside(pl, t.lo, t.hi) && !(V.cut && V.cut(t.o)) && !(off.skip && off.skip(t))), pix = 2*c.ty/c.h, hz = d => 1 - Math.exp(-d/6000), S = V.plantStats = {}, L; if (!see.length) return 0; var mild = soft && !(V.night > 0)
    for (var t of see) t.dist = Math.max(1.5, Math.hypot(Math.max(t.lo[0] - V.eye[0], 0, V.eye[0] - t.hi[0]), Math.max(t.lo[1] - V.eye[1], 0, V.eye[1] - t.hi[1]), Math.max(t.lo[2] - V.eye[2], 0, V.eye[2] - t.hi[2]))); see.sort((a, b) => a.dist - b.dist)
    var use = p => { gl.useProgram(p); V.lightUniforms(p); gl.uniformMatrix4fv(p.u.uVP, false, vp); if (p.u.uStill) gl.uniform1f(p.u.uStill, mild && p != P.card ? -1 : c.still); if (p.u.uPart){ gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tTab); gl.uniform1i(p.u.uPart, 2) } }, tris = 0, call = (what, n) => { V.stats.calls++; tris += n; S[what] = (S[what] || 0) + n }
    var slim = t => t.w.nLimb && 2.2*t.dist*pix > .3; if (!off.tube){ use(P.tube);      // limbs thinner than a few pixels: strips too
       bark.t.forEach((x, i) => { gl.activeTexture(gl.TEXTURE3 + i); gl.bindTexture(gl.TEXTURE_2D_ARRAY, x); gl.uniform1i(P.tube.u[i ? 'uBR' : 'uBC'], 3 + i) }); for (t of see) if (t.w.nTube && t.dist < 600){ put(P.tube, t, 0, 0, 0); var dim = (t.p.colors && t.p.colors.bark ? .85 : .62 + .22*t.tone)*(1 - .38*Math.min(1, Math.max(0, t.dist - 15)/90));      // trunks further off stand dark against the sky, as the phone took them
       gl.uniform3fv(P.tube.u.uWood, wood(t).map((v, i) => i < 3 ? v*dim : v)); gl.uniform1f(P.tube.u.uSeed, t.tone); var sk = skin(t); gl.uniform4fv(P.tube.u.uBark, sk); if (sk.own && !(t.p.colors && t.p.colors.bark)) gl.uniform3fv(P.tube.u.uWood, [...sk.own.map(v => v*dim), ...wood(t).subarray(3)]); gl.bindVertexArray(t.vTube); t.wood = (sk.own && !(t.p.colors && t.p.colors.bark) ? sk.own : t.w.bark).map(v => v*dim*.43); var m = slim(t) ? t.w.nCast : t.w.nTube; if (!m) continue; gl.drawElements(gl.TRIANGLES, m, t.ixt, 0); call('tube', m/3) } }
    var least = .16/Q, ribs = (t, first, n, d, all, own) => { gl.uniform3fv(P.rib.u.uWood, own ? [...own, ...own] : wood(t).subarray(0, 6).map((v, i) => v*(i < 3 ? t.w.limb : .82))); var seg = d < 18 ? 3 : d < 45 ? 2 : 1; if (!(n = Math.ceil(n*young(t)))) return; put(P.rib, t, n, 1, 0); gl.uniform1f(P.rib.u.uSeg, seg); gl.uniform4f(P.rib.u.uPix, pix, all ? 1 : 1.25, hz(d), all ? 1e-4 : least); bind(t, 'rib', first); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*seg + 2, n); call('rib', n*2*seg) }
    if (!off.rib){ use(P.rib); for (t of see){ if (t.w.nMid && (!mild || t.dist < 40)) ribs(t, 0, t.w.nMid, t.dist, true); if (t.wood && slim(t) && t.dist < 600) ribs(t, t.w.limbAt, t.w.nLimb, t.dist, true, t.wood) } }
    var twigs = () => {
    if (!off.rib){ use(P.rib); for (var t of see) if (mild && t.w.nMid && t.dist >= 40) ribs(t, 0, t.w.nMid, t.dist, true); for (t of see) if (t.w.nRib > t.w.nMid){ if (!(L = t.w.ribLots)) ribs(t, t.w.nMid, t.w.nRib - t.w.nMid, t.dist)
      // of the thin ones, which lie thickest first, those that are too thin at that distance are left out
      if (L) clumps(t, L, pl, () => true, null, (i, d) => { for (var k = 0; k < 8 && L[i + 6 + k] > least*d*pix; k++); ribs(t, t.w.nMid + L[i], Math.ceil(L[i + 1]*Math.min(1, (k + 1)/8)), d) }) } }
    if (!off.line){
      // sprays: strips while they are large on the picture, their pictures from there on; in between some of each
      var J = [[], []], spray = (t, first, n, d, whole) => { var [m, g] = fewer(whole || n, t.w.lineLen, d, pix, 24/Q, 3.2); m = Math.min(n, Math.ceil(m*young(t))); var on = t.w.lineLen*g/(d*pix), k = Math.ceil(m*Math.max(0, Math.min(1, (on - 135)/40))); if (k) J[0].push([t, first, k, g, d, on, 0]); if (k < m) J[1].push([t, first, m, g, d, on, k]) }
      for (t of see) if (t.w.nLine && !t.tile){ if (t.w.lineLots) clumps(t, L = t.w.lineLots, pl, (i, d) => fewer(t.w.nLine, t.w.lineLen, d, pix, 24/Q, 3.2)[0] <= L[i + 1], d => fewer(t.w.nLine, t.w.lineLen, d, pix, 24/Q, 3.2)[1] < 1.02, (i, d) => i < 0 ? spray(t, 0, t.w.nLine, d) : spray(t, L[i], L[i + 1], d, i == L.length - 14 ? t.w.nLine : 0)); else spray(t, 0, t.w.nLine, t.dist) }
      if (J[0].length){ use(P.line); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tStick); gl.uniform1i(P.line.u.uStrip, 3); for (var [t, first, n, g, d, on] of J[0]){ var all = t.w.strips, s = Math.max(1, Math.ceil(all*Math.min(1, on/190))), seg = on > 260 ? 3 : on > 150 ? 2 : 1; put(P.line, t, n, g, 1/Math.max(1, n*.2)); gl.uniform1i(P.line.u.uSegs, seg); gl.uniform4f(P.line.u.uPix, pix, Math.pow(all/s, .8), hz(d), 0); bind(t, 'line', first, corners[seg - 1]); gl.drawElementsInstanced(gl.TRIANGLES, s*seg*6, gl.UNSIGNED_SHORT, 0, n); call('line', n*s*seg*2) } }
      var G = see.filter(t => t.tile && t.w.nLine); if (J[1].length || G.length){ use(P.bill); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, pic); gl.uniform1i(P.bill.u.uPic, 3); for ([t, first, n, g, d, on, s] of J[1]){ put(P.bill, t, n, g, 1/Math.max(1, n*.2), s); gl.uniform2f(P.bill.u.uHaze, hz(d), BOLD); bind(t, 'line', first); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); call('bill', (n - s)*2) }
        for (t of G){ var [n] = spread(P.bill, t, t.w.nLine, t.w.lineLen, pix, 5/Q, 1.5); gl.uniform2f(P.bill.u.uHaze, hz(t.dist), 1.15); bind(t, 'line', 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); call('ground' + t.l, n*2) } }
    }
    gl.bindVertexArray(null) }
    if (mild) fine = () => { tris = 0; see.reverse(); twigs(); V.stats.tris += tris }; else twigs()
    if (!off.card){ use(P.card); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D_ARRAY, pic); gl.uniform1i(P.card.u.uPic, 3); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D_ARRAY, nor); gl.uniform1i(P.card.u.uNor, 4)
      var cards = (t, first, n, on, d, what) => { if (!n) return; gl.uniform2f(P.card.u.uHaze, hz(d), 0); var warp = t.l == 1 && on > 22, seg = warp ? 4 : on > 60 ? 3 : 1; gl.uniform1f(P.card.u.uSeg, seg); gl.uniform1f(P.card.u.uAcross, warp ? 3 : 1); bind(t, 'card', first, warp ? sheet : null); if (warp) gl.drawElementsInstanced(gl.TRIANGLES, 72, gl.UNSIGNED_SHORT, 0, n); else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2*seg + 2, n); call(what, n*(warp ? 24 : 2*seg)) }
      for (t of see) if (t.w.nCard){ var l = t.w.cardLen, most = Math.max(1.5, Math.min(9, t.wide*.45/l)); if (t.tile){ var [n, g] = spread(P.card, t, t.w.nCard, l, pix, 7/Q, 2.6); cards(t, 0, n, l*g/(t.dist*pix), t.dist, 'ground' + t.l); continue }
        var some = (first, n, d, whole) => { var [m, g] = fewer(whole || n, l, d, pix, 9/Q, most); m = Math.min(n, Math.ceil(m*young(t))); put(P.card, t, m, g, 1/Math.max(1, m*.2)); cards(t, first, m, l*g/(d*pix), d, 'card') }
        if (t.w.cardLots) clumps(t, L = t.w.cardLots, pl, (i, d) => fewer(t.w.nCard, l, d, pix, 9/Q, most)[0] <= L[i + 1], d => fewer(t.w.nCard, l, d, pix, 9/Q, most)[1] < 1.02, (i, d) => i < 0 ? some(0, t.w.nCard, d) : some(L[i], L[i + 1], d, i == L.length - 14 ? t.w.nCard : 0)); else some(0, t.w.nCard, t.dist) } }
    gl.activeTexture(gl.TEXTURE0); gl.bindVertexArray(null); return tris
  }
  var wd = new Float32Array(9), wood = t => { wd.set(t.w.bark, 0); wd.set(t.w.twig, 3); wd.set(t.w.core, 6); return wd }
  V.plantsReady = () => !!kinds; V.plantsList = () => [...list, ...tiles.values()]; V.album = {pic, nor, SIZE, LAYERS, table, have, room}; V.plantsInfo = () => ({kinds: kinds && [...kinds], parts: have.size, strips: nStick, room: room.reduce((a, r) => a + r[2]*r[3], 0)/SIZE/SIZE, built: list.filter(t => t.built).length, list: list.length, asked: asked.size, kinless: V.kinless})
  if (V.plants) V.setPlants(V.plants); else if (V.treeList) V.setTrees(V.treeList)
}

// Parked cars: makeCars(V) draws the models of cars/ (made by py/cars.py) where cars/cars.json puts them. A model is one mesh for every car of its kind, near and far; paint, wheels and plate come with each car.
// Paint is a colour under clear lacquer that mirrors the sky, the houses and the road; panes are drawn last, over the seats behind them
window.makeCars = function(V){
  var gl = V.gl, J = null, models = {}, seen = [], P = {}, none = gl.createVertexArray()
  var vs = V.head + `layout(location=0) in vec3 aP; layout(location=1) in uint aM; layout(location=2) in vec3 aN; uniform mat4 uVP; uniform vec4 uAt, uTurn; out vec3 vP, vN, vL; flat out uint vM;
vec3 put(vec3 v){ v = vec3(v.x*uTurn.z - v.z*uTurn.w, v.y, v.x*uTurn.w + v.z*uTurn.z); return vec3(v.x*uTurn.x - v.y*uTurn.y, v.x*uTurn.y + v.y*uTurn.x, v.z); }
void main(){ vL = aP/2048.; vP = put(vL) + uAt.xyz; vN = put(aN); vM = aM; gl_Position = uVP*vec4(vP, 1.); }`
  var look = V.light + `in vec3 vP, vN, vL; flat in uint vM; uniform vec4 uAt; out vec4 oC;
const float SKY = 2.4;      // brighter than white: the camera clips it, a mirror in dark paint does not
// what stands around a car on this street, by direction: road, houses and hedges, trees, sky
vec3 round_(vec3 R, float soft){ float az = atan(R.y, R.x) + uAt.w, h = .20 + .16*vn(vec2(az*3.2, 1.)) + .07*vn(vec2(az*11., 4.)), t = vn(vec2(az*17., R.z*5.))*.6 + vn(vec2(az*46. + R.z*18., R.z*15.))*.4;
  vec3 house = mix(vec3(.020, .017, .015), vec3(.16, .145, .13), vn(vec2(az*7., R.z*5. + 2.))), road = mix(vec3(.26, .25, .24), vec3(.07, .068, .064), smoothstep(.05, .7, -R.z)), up = mix(vec3(.16, .155, .15), lin(sky(R))*SKY, smoothstep(.22, .75, t + .9*(R.z - h)));
  return mix(mix(road, house, smoothstep(-.10 - soft, -.02 + soft, R.z)), up, smoothstep(h - .03 - soft, h + .05 + soft, R.z)); }
`
  P.body = V.prog(vs, V.head + look + `uniform vec3 uPaint, uRim; uniform vec4 uPl; uniform float uCell; uniform sampler2D uPlate;
void main(){ vec3 E = uEye - vP; float dist = length(E); E /= dist; vec3 n = normalize(vN); int m = int(vM); vec3 c; vec2 w = max(fwidth(vL.yz), 1e-4); float g = 0., f0 = .05, soft = .02, s; bool in_ = dot(n, E) < 0. && m != 11 && m != 12; if (in_) n = -n;
  float ne = max(dot(n, E), 0.); vec3 R = reflect(-E, n);
  if (m == 0){ c = uPaint*mix(.55, .95, ne)*(.84 + .16*smoothstep(.8, 3.6, vL.z)); g = 1.; }
  else if (m == 1){ c = vec3(.008); g = .9; }
  else if (m == 2 || m == 18){ c = vec3(.022, .022, .023); g = .22; soft = .3; }
  else if (m == 3){ c = vec3(.10); g = 1.; f0 = .55; soft = .06; }
  else if (m == 4){ c = uRim*.75; g = .8; f0 = .10 + .25*max(uRim.r, .0); soft = .12; }
  else if (m == 5){ c = vec3(.016, .0155, .015); g = .15; soft = .4; }
  else if (m == 6){ float b = vn(vL.yz*vec2(5., 9.) + 3.); c = mix(vec3(.20, .21, .22), vec3(.55, .57, .58), b*b); g = 1.; f0 = .08; }
  else if (m == 7){ float b = .75 + .25*step(.35, fract(vL.z*9.)); c = vec3(.30, .010, .012)*b; g = 1.; f0 = .06; }
  else if (m == 15){ c = vec3(.36, .13, .035); g = 1.; }
  else if (m == 11){ c = vec3(.055, .052, .05)*(.85 + .3*vn(vL.xy*14.)); }
  else if (m == 10) c = vec3(.022);
  else if (m == 12) c = vec3(.006);
  else if (m == 13){ float a = clamp(1. - max(w.x, w.y)*9., 0., 1.), k = max(step(.62, fract(vL.y*7.)), step(.62, fract(vL.z*11.))); c = vec3(mix(.010, mix(.003, .022, k), a)); g = .25; soft = .3; }
  else if (m == 14){ bool fr = vL.x > 0.; vec2 q = vec2((fr ? -vL.y : vL.y)*-1. + .5, (vL.z - (fr ? uPl.x : uPl.y))*2. + .5); q = clamp(q, .01, .99); c = lin(texture(uPlate, vec2((mod(uCell, 8.) + q.x)/8., (floor(uCell/8.) + 1. - q.y)/16.)).rgb); g = .3; soft = .3; }
  else if (m == 16){ c = vec3(.10, .095, .09); g = .3; soft = .3; f0 = .2; }
  else c = vec3(.004);
  s = shade(vP, n); if (in_ && m < 10){ c = vec3(.035, .034, .033); g = 0.; }
  c *= s; if (g > 0.){ float F = f0 + (1. - f0)*pow(1. - ne, 5.); c = c*(1. - F*g) + round_(R, soft)*F*g*mix(.25, 1., smoothstep(.1, .8, s)); }
  oC = vec4(enc(haze(c, dist)), 1.); }`, 'car')
  P.pane = V.prog(vs, V.head + look + `void main(){ vec3 E = uEye - vP; float dist = length(E); E /= dist; vec3 n = normalize(vN); bool back = dot(n, E) < 0.; if (back) n = -n; float ne = max(dot(n, E), 0.), F = .07 + .93*pow(1. - ne, 5.);
  float s = shade(vP, n), dark = vM == 9u ? .96 : .85; vec3 c = back ? vec3(0) : round_(reflect(-E, n), .02)*F*mix(.3, 1., smoothstep(.1, .8, s)); float a = back ? dark*.7 : 1. - (1. - dark)*(1. - F);
  oC = vec4(enc(haze(c + (back ? 0. : dark)*vec3(.006, .007, .007), dist)), a); }`, 'pane')
  P.spot = V.prog(V.head + `uniform mat4 uVP; uniform vec4 uAt, uTurn; uniform vec4 uBox; uniform vec3 uEye; out vec2 vQ; void main(){ vQ = (vec2(gl_VertexID & 1, gl_VertexID >> 1)*2. - 1.)*(uBox.xy + 2.2); vec3 v = vec3(vQ.x*uTurn.z, vQ.y, vQ.x*uTurn.w); v = vec3(v.x*uTurn.x - v.y*uTurn.y, v.x*uTurn.y + v.y*uTurn.x, v.z) + uAt.xyz; gl_Position = uVP*vec4(mix(v, uEye, min(.25, .7/distance(v, uEye))), 1.); }`, V.head + `in vec2 vQ; uniform vec4 uBox; out vec4 oC;
float far(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){ float d = far(vQ, uBox.xy - .2, .8), a = .80*pow((1. - smoothstep(-1.3, 1.7, d)), 1.6); float x = min(abs(vQ.x - uBox.z), abs(vQ.x - uBox.w)); a = 1. - (1. - a)*(1. - .75*(1. - smoothstep(.25, 1.1, length(vec2(x, (abs(vQ.y) - uBox.y + .4)*1.6))))); oC = vec4(0., 0., 0., 1. - pow(1. - a, .5)); }`, 'car spot')
  P.dep = V.prog(vs, `#version 300 es
precision mediump float; void main(){}`, 'car shade')

  // plates: the state's look, letters and figures made up from the car's number
  var tex = null
  function plates(n){
    var cv = document.createElement('canvas'), x = cv.getContext('2d'), W = 128, H = 64, seed = 7, rnd = () => (seed = seed*16807%2147483647)/2147483647; cv.width = W*8; cv.height = H*16; x.textAlign = 'center'
    for (var i = 0; i < Math.min(n, 128); i++){ x.save(); x.translate(i%8*W, (i >> 3)*H); x.beginPath(); x.rect(0, 0, W, H); x.clip(); var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#b9d3ea'); g.addColorStop(.5, '#eef2f4'); g.addColorStop(1, '#dfe6ea'); x.fillStyle = g; x.fillRect(0, 0, W, H)
      var L = 'ABCDEFGHJKLMNPRSTUVWXYZ', t = L[rnd()*23 | 0] + L[rnd()*23 | 0] + ' '; for (var k = 0; k < 5; k++) t += rnd()*10 | 0; x.fillStyle = '#23407c'; x.font = 'italic bold 13px Georgia'; x.fillText('Illinois', W/2, 13); x.fillStyle = '#a3222b'; x.font = 'bold 29px "Arial Narrow", Arial'; x.fillText(t, W/2, 45, W - 14); x.fillStyle = '#23407c'; x.font = 'bold 8px Arial'; x.fillText('Land of Lincoln', W/2, 59); x.restore() }
    tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  }
  var hex = c => [1, 3, 5].map(i => Math.pow(parseInt(c.substr(i, 2), 16)/255, 2.2))
  var ready = fetch(V.home + 'cars/cars.json').then(r => r.json()).then(j => { J = j; plates(j.cars.length); j.cars.forEach((c, i) => { var m = j.models[c.m], a = (90 - c.h)*Math.PI/180, r = Math.hypot(m.size[0], m.size[1])/2; c.i = i; c.M = m; c.at = [c.x, c.y, c.z, i*1.7]; c.turn = [Math.cos(a), Math.sin(a), Math.cos(c.p || 0), Math.sin(c.p || 0)]; c.lo = [c.x - r, c.y - r, c.z - .6]; c.hi = [c.x + r, c.y + r, c.z + m.size[2] + .6]; c.paint = hex(c.c); c.rim = hex(c.r || '#b4b7ba') }) }).catch(e => { if (V.errors) V.errors['cars.json'] = e.message })
  function get(name){
    var o = models[name], m = J.models[name]; if (o) return o; o = models[name] = {}
    o.got = fetch(V.home + 'cars/' + name + '.gz').then(r => { if (!r.ok) throw Error(r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() }).then(b => {
      var buf = (t, d) => { var q = gl.createBuffer(); gl.bindBuffer(t, q); gl.bufferData(t, d, gl.STATIC_DRAW) }
      o.vao = gl.createVertexArray(); gl.bindVertexArray(o.vao); buf(gl.ARRAY_BUFFER, new Uint8Array(b, 0, m.nv*12)); buf(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(b, m.nv*12)); for (var i = 0; i < 3; i++) gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(0, 3, gl.SHORT, false, 12, 0); gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_SHORT, 12, 6); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 12, 8); gl.bindVertexArray(null); o.on = true; for (var c of J.cars) if (c.m == name) V.relight(c)
    }).catch(e => { if (V.errors) V.errors[name + '.gz'] = e.message }); return o
  }
  V.settleCars = () => ready.then(() => J && Promise.all(J.cars.map(c => get(c.m).got)))
  var place = (p, c) => { gl.uniform4fv(p.u.uAt, c.at); gl.uniform4fv(p.u.uTurn, c.turn) }
  V.drawCarsDepth = function(m, pl){ if (!J) return; gl.useProgram(P.dep); gl.uniformMatrix4fv(P.dep.u.uVP, false, m); for (var c of J.cars){ var o = models[c.m]; if (!o || !o.on || !V.inside(pl, c.lo, c.hi)) continue; var l = c.M.lod[1]; place(P.dep, c); gl.bindVertexArray(o.vao); gl.drawElements(gl.TRIANGLES, l[1], gl.UNSIGNED_SHORT, l[0]*2) } gl.bindVertexArray(null) }
  V.drawCars = function(vp, pl, h, ty){
    seen = []; if (!J) return 0; var tris = 0
    for (var c of J.cars){ var d = Math.hypot(c.x - V.eye[0], c.y - V.eye[1]); if (d > 900) continue; var o = models[c.m] || d < (V.phone ? 130 : 260) ? get(c.m) : 0; if (!o || !o.on || !V.inside(pl, c.lo, c.hi)) continue; c.d = d; c.l = c.M.lod[c.M.size[2]*h/2/ty/Math.max(d, 1) > (V.phone ? 130 : 80) ? 0 : 1]; seen.push(c) }
    if (!seen.length) return 0; seen.sort((a, b) => a.d - b.d); gl.useProgram(P.body); V.lightUniforms(P.body); gl.uniformMatrix4fv(P.body.u.uVP, false, vp); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P.body.u.uPlate, 2)
    for (c of seen){ place(P.body, c); gl.uniform3fv(P.body.u.uPaint, c.paint); gl.uniform3fv(P.body.u.uRim, c.rim); gl.uniform4f(P.body.u.uPl, c.M.plate[0], c.M.plate[1], 0, 0); gl.uniform1f(P.body.u.uCell, c.i); gl.bindVertexArray(models[c.m].vao); gl.drawElements(gl.TRIANGLES, c.l[1], gl.UNSIGNED_SHORT, c.l[0]*2); tris += c.l[1]/3; V.stats.calls++ }
    gl.bindVertexArray(null); return tris
  }
  V.drawPanes = function(vp){
    if (!seen.length) return; gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(P.spot); gl.uniformMatrix4fv(P.spot.u.uVP, false, vp); gl.bindVertexArray(none); gl.uniform3fv(P.spot.u.uEye, V.eye); for (var c of seen){ var m = c.M; place(P.spot, c); gl.uniform4f(P.spot.u.uBox, m.size[0]/2, m.size[1]/2, m.ax, m.ax - m.wb); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4) }
    gl.useProgram(P.pane); V.lightUniforms(P.pane); gl.uniformMatrix4fv(P.pane.u.uVP, false, vp)
    for (var i = seen.length; i--;){ c = seen[i]; place(P.pane, c); gl.bindVertexArray(models[c.m].vao); gl.drawElements(gl.TRIANGLES, c.l[2], gl.UNSIGNED_SHORT, (c.l[0] + c.l[1])*2) } gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true)
  }
}

// Rooms behind the windows, and the Christmas trees in them and on porches (night.json: trees, from py/xmastrees.py; behind, from py/rooms.py). Real branches, baubles and bulbs, one builder for all.
// Panes are drawn solid, so a tree behind one is let through it: each dot is looked up on the line from the eye through the pane, and takes the depth of the pane there.
// So sash, bars and posts still stand before it, and it moves against them as one walks by. A tree on a porch (no panes, or open) also has its true depth.
window.makeXmasTrees = function(V){
  var gl = V.gl, NP = 28, list = [], none = gl.createVertexArray()
  var pane = `uniform mat4 uVP; uniform vec3 uE; uniform vec4 uPa[${NP}], uPn[${NP}]; uniform int uK;
// depth on the picture of what stands at p; q = where the look at it crosses the glass, o = the way that glass faces (0: no glass between)
float through(vec3 p, float slack, out vec3 q, out vec3 o, out float net){
  vec3 d = p - uE; o = vec3(0); q = p; net = 0.;
  for (int i = 0; i < uK; i++){
    vec3 n = vec3(uPn[i].xy, 0.); float a = dot(vec3(uPa[i].xy, 0.) - uE, n), b = dot(d, n); if (a >= 0. || b >= a) continue;
    vec3 c = uE + d*a/b; if (abs(dot(c.xy - uPa[i].xy, vec2(-n.y, n.x))) > uPa[i].w + slack || c.z < uPn[i].z - slack || c.z > uPn[i].w + slack) continue;
    float in_ = clamp((a - b)/8., 0., 1.), l = length(d), k = length(c - uE); q = c - d/l*(.006 + k*k*5e-7 + .014*(1. - in_))/max(-dot(d, n)/l, .15); o = n; net = uPa[i].z; break;
  }
  vec4 z = uVP*vec4(q, 1.); return z.z/z.w*.5 + .5;
}
`
  // ---- rooms: one quad before every pane, on it what the look through it meets: walls, floor, ceiling, a sofa, a cupboard, a door, pictures, lamp and curtains. Nothing of this is built, each dot finds it on its line of sight (py/rooms.py: sizes, light, curtains; the rest from the seed)
  var cloth = `float fold(float s, float z, float w){ float a = s*11. + 6.*vn(vec2(s*1.7, z*.18)), k = 1. - smoothstep(.10, .35, w); return .74 + k*(.20*sin(a) + .10*sin(a*2.3 + 1.) + .14*(vn(vec2(s*24., z*.5)) - .5)) + .12*(vn(vec2(s*1.1, z*.3)) - .5); }
`
  var IN = ['Pane', 'Size', 'Win', 'Org', 'Box', 'Lay', 'Lit', 'Lamp', 'Tree', 'Glow', 'Wall'], room = day => V.prog(V.head + (day ? '#define DAY\n' : '') + IN.map((n, i) => `layout(location=${i}) in vec4 a${n}; flat out vec4 ${n};`).join('\n') + `
uniform mat4 uVP; uniform vec3 uE; uniform float uN; out vec3 vP;
void main(){      // by day a pane lies a hair before the glass, so that the chip leaves out what is hidden
  ${IN.map(n => `${n} = a${n};`).join(' ')} vec2 k = vec2(gl_VertexID == 1 || gl_VertexID == 2 || gl_VertexID == 4 ? 1. : -1., gl_VertexID == 2 || gl_VertexID == 4 || gl_VertexID == 5 ? 1. : 0.);
  vP = vec3(aPane.xy + vec2(-aPane.w, aPane.z)*aSize.x*k.x, mix(aSize.y, aSize.z, k.y)); vec2 d = uE.xy - aPane.xy; float far = length(d);
  gl_Position = dot(d, aPane.zw) <= .02 || far > (uN > 0. ? 900. : 320.) || uN <= 0. && aSize.w == 0. || uN > 0. && aLit.w == 0. ? vec4(2., 2., 2., 1.) : uVP*vec4(vP, 1.);
#ifdef DAY
  vec3 e = uE - vP; float l = length(e); gl_Position = gl_Position.x == 2. && gl_Position.w == 1. ? gl_Position : uVP*vec4(vP + e/l*(.004 + l*l*4e-7)/max(dot(e.xy/l, aPane.zw), .15), 1.);
#endif
}`, V.head + (day ? '#define DAY\n' : '') + V.light + V.mirror + cloth + IN.map(n => `flat in vec4 ${n};`).join(' ') + `
in vec3 vP; out vec4 oC; uniform highp mat4 uVP; uniform vec3 uE; uniform sampler2D uD; uniform float uN, uOn;
// a box in the room: nearer than t it gives its distance and slope
void solid(vec3 o, vec3 d, vec3 a, vec3 b, vec3 c, inout float t, inout vec3 n, inout vec3 col){ vec3 p = (a - o)/d, q = (b - o)/d, l = min(p, q), h = max(p, q); float i = max(max(l.x, l.y), l.z), e = min(min(h.x, h.y), h.z); if (i < e && i > .01 && i < t){ t = i; n = -sign(d)*step(l.yzx, l.xyz)*step(l.zxy, l.xyz); col = c; } }
float dotline(vec3 o, vec3 d, vec3 p, float t){ float k = dot(p - o, d); return k < 0. || k > t ? 9. : length(o + d*k - p); }
void main(){
  vec3 D = normalize(vP - uE), N = vec3(Pane.zw, 0.); float far = length(vP - uE); 
#ifndef DAY
  vec3 q = vP - D*(.003 + far*far*3e-7)/max(-dot(D, N), .15); vec4 cl = uVP*vec4(q, 1.); float z = cl.z/cl.w*.5 + .5; gl_FragDepth = z;
  if (uOn < 0.){ oC = vec4(0., 0., 0., 1.); return; }      // first only the place, on which the light goes afterwards
  float was = texelFetch(uD, ivec2(gl_FragCoord.xy), 0).r; if (abs(was - z) > max(4e-7, .0036/(far*far))) discard;
#endif
  // the room's own frame: along the front, into the room, up from the floor
  vec2 T = vec2(-Org.w, Org.z), rel = vP.xy - Org.xy; vec3 o = vec3(dot(rel, T), -dot(rel, Org.zw), vP.z - Lay.x), d = vec3(dot(D.xy, T), -dot(D.xy, Org.zw), D.z); d += vec3(equal(d, vec3(0)))*1e-5;
  vec3 lo = vec3(Box.x, Box.z, 0.), hi = vec3(Box.y, Box.w, Lay.y - Lay.x), e = mix(lo, hi, step(0., d)), s3 = (e - o)/d; float t = min(min(s3.x, s3.y), s3.z), sd = Lay.z; vec3 n = s3.x <= t ? vec3(-sign(d.x), 0., 0.) : s3.y <= t ? vec3(0., -sign(d.y), 0.) : vec3(0., 0., -sign(d.z)), p = o + d*t;
  bool porch = mod(Wall.w, 2.) > .5, sofa = mod(Wall.w, 4.) > 1.5; vec3 wall = Wall.rgb, col; float W = hi.x - lo.x, r1 = h1(vec2(sd, 1.)), r2 = h1(vec2(sd, 2.)), r3 = h1(vec2(sd, 3.)), r4 = h1(vec2(sd, 4.)), px = far/900. + t/900.;
  if (n.z < 0.) col = vec3(.74, .72, .68);
  else if (n.z > 0.){ col = mix(vec3(.20, .115, .06), vec3(.30, .18, .10), h1(vec2(floor(p.y*3.), sd)))*(.9 + .2*vn(p.xy*vec2(1.5, 9.))); vec2 g = abs(p.xy - vec2(mix(lo.x, hi.x, .5), hi.y*.55)) - vec2(W*.28, 2.8); float m = max(g.x, g.y); if (m < 0. && !porch) col = mix(mix(vec3(.24, .05, .05), vec3(.07, .11, .20), step(.5, r1)), vec3(.42, .34, .22), step(-.45, m)*.8); }
  else {
    float u = n.y != 0. ? p.x : p.y, a = n.y != 0. ? lo.x : max(lo.y, 0.), b = n.y != 0. ? hi.x : hi.y; col = wall;
    if (porch) col *= 1. - .22*smoothstep(.86, .97, fract(p.z*2.6))*(1. - smoothstep(.02, .10, px));
    float dc = mix(a + 2.2, b - 2.2, n.y != 0. ? r2 : r3), dx = abs(u - dc); bool door = n.y != 0. || r1 > .55;      // a door to the next room, with its casing
    if (door && dx < 1.75 && p.z < 7.1){ col = vec3(.70, .67, .60); if (dx < 1.4 && p.z < 6.75) col = porch ? vec3(.12, .07, .05)*(1. + step(3., p.z)*step(dx, 1.)*3.) : wall*mix(.10, .30, smoothstep(0., 6., p.z))*(.7 + .3*r4); }
    else { for (int i = 0; i < 2; i++){ float c = mix(a + 1.6, b - 1.6, fract(r4 + float(i)*.47)); vec2 g = abs(vec2(u - c, p.z - 5.2)) - vec2(.8 + .6*fract(r2*7. + float(i)*.4), .65 + .3*r3); float m = max(g.x, g.y); if (m < 0. && !porch && abs(c - dc) > 3.2) col = m > -.11 ? vec3(.10, .06, .035) : m > -.32 ? vec3(.72, .69, .60) : mix(vec3(.14, .19, .20), vec3(.42, .30, .17), vn(vec2(u, p.z)*2.2 + sd)); } }
    if (p.z < .45) col = vec3(.66, .63, .57);
  }
  if (!porch){
    float sc = mix(lo.x + 4., hi.x - 4., r3); vec3 fab = mix(mix(vec3(.16, .17, .19), vec3(.26, .17, .11), step(.33, r2)), vec3(.13, .19, .16), step(.66, r2)); float by = hi.y - .2;
    solid(o, d, vec3(sc - 3.3, by - 3., .25), vec3(sc + 3.3, by, 1.45), fab*1.1, t, n, col); solid(o, d, vec3(sc - 3.3, by - .9, 1.), vec3(sc + 3.3, by, 2.8), fab, t, n, col);
    float side = r4 < .5 ? lo.x : hi.x, in_ = r4 < .5 ? 1. : -1.; solid(o, d, min(vec3(side, 4.5, 0.), vec3(side + 1.25*in_, 7.8, 5.6)), max(vec3(side, 4.5, 0.), vec3(side + 1.25*in_, 7.8, 5.6*step(.35, r1) + 2.7*step(r1, .35))), vec3(.17, .10, .06), t, n, col);
    if (sofa){ float u = o.x + d.x*(1.3 - o.y)/d.y, ed = 2.75 + .35*vn(vec2(u*2.2, 3.)) + .22*vn(vec2(u*9., 5.)); if (d.y > 0. && o.y < 1.3 && (1.3 - o.y)/d.y < t && abs(u - Tree.x - 4.3) < 3.4 && o.z + d.z*(1.3 - o.y)/d.y < ed){ t = (1.3 - o.y)/d.y; n = vec3(0., -1., 0.); col = vec3(.045, .042, .045); } }      // what stands along the window of 1120
    p = o + d*t;
  }
  vec3 night = vec3(0), day; float sh = shade(vP, N), nearw = max(p.y, 0.);
  vec3 g = min(p - lo, hi - p) + abs(n)*9.; float ao = .55 + .45*smoothstep(0., 1.6, min(g.x, min(g.y, g.z))); col *= ao;
  float sl = d.x*.28/max(d.y, .2) + dot(vP.xy - Pane.xy, vec2(-Pane.w, Pane.z)), zl = vP.z + d.z*.28/max(d.y, .2), fw = fwidth(sl), cov = 0.; vec3 cc = mix(vec3(.80, .74, .62), mix(vec3(.50, .16, .13), vec3(.32, .38, .42), step(.5, r2)), step(.55, r3)); float f = fold(sl + dot(Pane.xy, vec2(-Pane.w, Pane.z)), zl, fw);
  float cu = Lay.w, l = Win.x, rr = Win.y; float mode = floor(cu/10.), lamp = mod(cu, 10.);
  if (mode == 1.){ float w = min((rr - l)*.20, 1.3)*(1. + .12*sin(zl*1.7 + sd)); cov = rr - l > 2.2 && (sl < l + w || sl > rr - w) ? 1. : 0.; }
  else if (mode == 2.){ cov = .50 + .22*f; cc = vec3(.84, .78, .64); }
  else if (mode == 3.){ float bl = mix(Win.w, Win.z, .35 + .5*r1); cov = vP.z > bl ? 1. : 0.; cc = vec3(.82, .79, .72); f = .85 + .15*sin(vP.z*34.)*(1. - smoothstep(.02, .09, fw)); }
  else if (mode == 4.){ cov = .97; }
  if (uN > 0.){
    vec3 F = mix(Lit.rgb, vec3(dot(Lit.rgb, vec3(.35))), porch ? 0. : .28), tl = Glow.rgb*Tree.w; vec3 L = Lamp.xyz - p; float d2 = dot(L, L); vec3 q2 = Tree.xyz - p; float e2 = dot(q2, q2);
    if (lamp == 0.) night = col*F*(.55 + .45*max(-n.z, 0.)); else night = col*F*((porch ? .5 : .17) + 17.*max(dot(n, L)/sqrt(d2), 0.)/(d2 + 7.));
    night += col*tl*(max(dot(n, q2)/sqrt(e2), 0.) + .12)*2.2/(e2 + .8);
    vec3 warm = mix(F, vec3(dot(F, vec3(.4))), .35)*2.6; float b = 9., stem = 9.;      // the lamp itself
    if (lamp == 1.) b = dotline(o, d, Lamp.xyz, t) - .42;
    if (lamp == 2.) for (int i = 0; i < 5; i++){ float a = float(i)*1.2566 + sd; b = min(b, dotline(o, d, Lamp.xyz + vec3(cos(a)*.75, sin(a)*.75, .12*float(i & 1)), t) - .13); }
    if (lamp == 3.) b = dotline(o, d, Lamp.xyz, t) - .48;
    if (lamp == 4.) for (int i = 0; i < 7; i++){ float a = float(i)/6.; b = min(b, dotline(o, d, vec3(mix(lo.x + 1., hi.x - 1., a), Lamp.y + (i % 2 == 0 ? .8 : -.8), Lamp.z - .5*float(i & 1)), t) - .11); }
    if (lamp > 0. && lamp < 4.){ vec2 m = d.xy, w = Lamp.xy - o.xy; float k = dot(w, m)/dot(m, m), zz = o.z + d.z*k; if (k > 0. && k < t && (lamp == 3. ? zz < Lamp.z && zz > 0. : zz > Lamp.z)) stem = length(w - m*k); if (stem < .018 + px*.5) night *= .35; }
    night += warm*(1. - smoothstep(-.02, .05 + px, b)) + warm*.16*exp(-max(b, 0.)*3.2);
    vec3 pq = Tree.xyz - o; float cs = dot(pq, pq); vec3 through = cc*(F*.42*(lamp == 0. ? .6 : 1.) + tl*1.6/(cs + 1.2))*f*f*1.25;
    night = mix(night, through, cov);
    if (Wall.w > 3.5 && Size.y > .5*(Win.z + Win.w) - .3 && lamp > 0.){ vec2 g = vec2(Size.x - abs(dot(vP.xy - Pane.xy, vec2(-Pane.w, Pane.z))), min(vP.z - Size.y, Size.z - vP.z)); g = abs(g - .30); night *= mix(.25, 1., smoothstep(.022, .022 + far*.0012, min(g.x, g.y))); }      // the bars between its panes
    float k = smoothstep(0., .9, uN); vec3 am = exp(k*log(vec3(.0150, .0162, .0190)));
    night = night*uOn + mirror(-D, N, vP)*mix(1., sh, .75)*am; oC = vec4(enc(night), 1.); return;
  }
  // by day only the windows light it: bright near them, dim at the back
  vec3 Lw = normalize(vec3((Box.x + Box.y)*.5, -1., 5.) - p); day = col*sh*(.045 + .30*max(dot(n, Lw), 0.)/(1. + nearw*nearw*.045)); day = mix(day, cc*f*sh*(mode == 2. ? .10 : .17), cov);
  oC = vec4(enc(day + mirror(-D, N, vP)*mix(1., sh, .75)), 1.);
}`, day ? 'rooms by day' : 'rooms'), R = room(0), Rd = room(1), panes = 0, rva = gl.createVertexArray(), rvb = gl.createBuffer()
  V.setRooms = function(L){
    var F = []; panes = 0; for (var [r, P] of L) for (var p of P){ panes++; var on = r[12] + r[13] + r[14] + r[21] > 0
      F.push(p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[12], ...p.slice(7, 11), r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8], r[9], r[10], p[11]*10 + r[11], r[12], r[13], r[14], on ? 1 : 0, r[15], r[16], r[17], 0, r[18], r[19], r[20], r[21], r[22], r[23], r[24], 0, r[25], r[26], r[27], r[28]) }
    gl.bindVertexArray(rva); gl.bindBuffer(gl.ARRAY_BUFFER, rvb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(F), gl.STATIC_DRAW); IN.forEach((_, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, IN.length*16, i*16); gl.vertexAttribDivisor(i, 1) }); gl.bindVertexArray(null)
  }
  var drawRooms = (vp, on) => { if (!panes) return; var R_ = V.night > 0 ? R : Rd; gl.useProgram(R_); V.lightUniforms(R_); gl.uniformMatrix4fv(R_.u.uVP, false, vp); gl.uniform3fv(R_.u.uE, V.eye); gl.uniform1i(R_.u.uD, 5); gl.uniform1f(R_.u.uN, V.night || 0); gl.uniform1f(R_.u.uOn, on); gl.bindVertexArray(rva); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, panes); gl.bindVertexArray(null); V.stats.calls++ }
  var P = V.prog(V.head + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in vec4 aG; uniform mat4 uVP; out vec3 vP, vN; flat out vec4 vC; out vec3 vG;
void main(){ vP = aP; vN = aN.xyz; vC = aC; vG = aG.rgb; gl_Position = uVP*vec4(aP, 1.); }`, V.head + V.light + V.mirror + cloth + pane.replace('uniform mat4 uVP;', 'uniform highp mat4 uVP;') + `
in vec3 vP, vN; flat in vec4 vC; in vec3 vG; out vec4 oC; uniform sampler2D uD; uniform float uN, uOn, uShut; uniform vec3 uRoom;
void main(){
  vec3 q, o; float net, z = through(vP, 0., q, o, net); gl_FragDepth = z; vec3 n = normalize(vN), E = normalize(uE - vP); if (dot(n, E) < 0.) n = -n; bool in_ = o.x != 0. || o.y != 0.; if (!in_ && uShut > 0.) discard;
  float L = in_ ? shade(q, o)*(.30 + .45*max(dot(n, o), 0.))*exp(-length(vP - q)/9.) : shade(vP, n);
  vec3 c = lin(vC.rgb), day = c*L*(.35 + .65*vC.a) + vG*vG*.05; if (in_) day = day*.35 + mirror(E, o, q)*mix(1., shade(q, o), .75);
  float s = dot(q.xy, vec2(-o.y, o.x)), f = net > 0. ? fold(s, q.z, fwidth(s)) : 0., cov = net > 0. ? .50 + .22*f : 0.;
  if (uN < 0.){ oC = vec4(enc(day), 1.); return; }
  float e = texelFetch(uD, ivec2(gl_FragCoord.xy), 0).r; if (abs(e - z) > 2.4e-7 + (in_ ? 0. : 4e-6)) discard;      // by night over the relit picture, on the very dots it covers there
  vec3 night = day*exp(smoothstep(0., .9, uN)*log(vec3(.0150, .0162, .0190))) + uOn*c*(.3 + .7*vC.a)*uRoom + uOn*vG*vG*(in_ ? 1. : 1.2);
  oC = vec4(enc(mix(night, uOn*vec3(.84, .78, .64)*(uRoom*1.4 + .10*vG*vG)*f*f*1.25, cov)), 1.);
}`, 'xmas trees')
  var B = V.prog(V.head + pane + `uniform highp sampler2D uD; uniform vec2 uNF, uSz; uniform float uProj, uOn, uShut; layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; out vec3 vC; flat out float vK;
float far(float d){ return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - (d*2. - 1.)*(uNF.y - uNF.x)); }
void main(){
  vec3 q, o; float net, d = through(aP, 0., q, o, net), see = 0.; gl_Position = uVP*vec4(aP, 1.); gl_PointSize = 1.; vC = vec3(0); float z = gl_Position.w; if (z < .3 || o == vec3(0) && uShut > 0.){ gl_Position = vec4(2., 2., 2., 1.); return; }
  bool in_ = o.x != 0. || o.y != 0.; float core = aC.w*uProj/z, px = max(core, .75), at = far(d), gap = in_ ? .010 + at*at*5e-7 : .3; vec2 c = (gl_Position.xy/z*.5 + .5)*uSz;
  for (int i = 0; i < 5; i++){ vec2 k = i == 0 ? vec2(0) : vec2(i & 1, i >> 1 & 1)*2. - 1.; ivec2 t = ivec2(c + k*px*.8); if (all(greaterThanEqual(t, ivec2(0))) && all(lessThan(t, ivec2(uSz)))) see += step(at - gap, far(texelFetch(uD, t, 0).r))*.2; }
  vK = .13; vC = 1.25*pow(aC.rgb, vec3(1.4))*see*uOn*(.25 + .75*min(core/px, 1.))*(1. - .30*net); gl_PointSize = min(px*2./vK, 500.); if (see <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`, V.head + `
in vec3 vC; flat in float vK; out vec4 oC; void main(){ float r = length(gl_PointCoord*2. - 1.); if (r > 1.) discard; float core = 1. - smoothstep(vK*.7, vK*1.35, r), glow = pow(1. - r, 3.)*.42; oC = vec4(mix(vC, vec3(dot(vC, vec3(.4))), core*.22)*(core*1.15 + glow), 1.); }`, 'xmas bulbs')

  var hex = s => [1, 3, 5].map(i => parseInt(s.substr(i, 2), 16)/255), cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]], unit = a => { var l = Math.hypot(...a) || 1; return a.map(x => x/l) }
  // t: at (foot, scene feet), h, r, lights [colours], n bulbs, size, balls [colours], green, half [x, y] (branches that way only), veil (net curtain before it), spiral (no branches: a string wound to a cone)
  function build(t){
    var s = t.seed || 7, R = () => (s = (s*16807)%2147483647)/2147483647, T = [], lamps = [], [X, Y, Z] = t.at, h = t.h, r = t.r, z0 = t.foot == null ? h*.10 : t.foot, wide = z => r*Math.pow(1 - (z - z0)/(h - z0), .85) + .04
    var tri = (a, b, c, col, k, n) => T.push([a, b, c, n || unit(cross(b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i]))), col, k])
    var green = hex(t.green || '#2f4a34'), wood = [.27, .20, .15], ring = (z, q, n, i) => [q*Math.cos(i*2*Math.PI/n), q*Math.sin(i*2*Math.PI/n), z], cone = (za, qa, zb, qb, n, col, k) => { for (var i = 0; i < n; i++){ var a = ring(za, qa, n, i), b = ring(za, qa, n, i + 1), c = ring(zb, qb, n, i), d = ring(zb, qb, n, i + 1); tri(a, b, d, col, k); tri(a, d, c, col, k) } }
    if (t.spiral){
      var turns = 7, m = 150, p = i => { var u = i/m, a = u*turns*2*Math.PI, q = r*(1 - u) + .03; return [q*Math.cos(a), q*Math.sin(a), h*u] }; cone(0, .03, h, .03, 5, wood, 1)
      for (var i = 0; i < m; i++){ var a = p(i), b = p(i + 1); tri(a, b, [a[0], a[1], a[2] + .035], [.10, .18, .13], 1); tri(b, [b[0], b[1], b[2] + .035], [a[0], a[1], a[2] + .035], [.10, .18, .13], 1) }
      for (i = 0; i < t.n; i++) lamps.push(p((1 - Math.sqrt(1 - i/t.n))*m))
    } else {
      cone(0, h*.018 + .03, z0*1.5, h*.016 + .03, 6, wood, .6); if (!t.half) cone(z0*1.15, r*.58, h*.93, .02, 11, green.map(x => x*.7), -1)
      var rows = Math.round(15 + h*2)
      for (var k = 0; k < rows; k++){
        var u = k/rows, z = z0 + (h - z0)*(1 - Math.pow(1 - u, 1.12)), q = wide(z), N = Math.round(8 + 12*q/(.5 + .35*r))
        for (var i = 0; i < N; i++){
          var a = (i + .5*(k & 1) + .5*R())*2*Math.PI/N, l = q*(.80 + .32*R()), e = [Math.cos(a), Math.sin(a)], w = [-e[1], e[0]], up = .10 + .30*u - .20*R(), sag = .16 + .10*R(), sh = green.map(x => x*(.75 + .5*R()))
          if (t.half && e[0]*t.half[0] + e[1]*t.half[1] < -.1) continue
          var pt = (f, side, dz) => [e[0]*l*f + w[0]*side, e[1]*l*f + w[1]*side, z + l*f*up - l*f*f*sag + dz]
          for (var j = 0; j < 4; j++){ var f = .28 + .19*j, b = l*(.46 - .06*j)*(.8 + .4*R()); for (var g of [-1, 1]) tri(pt(f - .12, 0, .012), pt(f + .13, 0, .012), pt(f + .22, g*b, -.10*b + .05*R()), sh.map(x => x*(.7 + .4*f)), .25 + .75*f, unit([e[0]*.5 + w[0]*g*.35, e[1]*.5 + w[1]*g*.35, .7])) }
          tri(pt(.80, -.05*l, 0), pt(.80, .05*l, 0), pt(1.06, 0, 0), sh.map(x => x*1.15), 1, unit([e[0], e[1], .6]))
        }
      }
      tri([-.04, 0, h*.93], [.04, 0, h*.93], [0, 0, h], green, 1, [0, 0, 1])
      // bulbs along a string that winds down the outside, a little in and out of the branches; baubles hang between
      for (i = 0; i < t.n; i++){ u = 1 - Math.sqrt((i + .5)/t.n); z = z0 + .02*h + (h*.96 - z0)*u; a = i*2.39996 + .5*R(); if (t.half && Math.cos(a)*t.half[0] + Math.sin(a)*t.half[1] < 0) a += Math.PI; q = wide(z)*(.78 + .24*R()); lamps.push([q*Math.cos(a), q*Math.sin(a), z]) }
      var gem = (c, q, col) => { var v = [[q, 0, 0], [0, q, 0], [-q, 0, 0], [0, -q, 0]], f = (a, b, d) => { var n = unit(a.map((x, i) => x + b[i] + d[i])); tri(...[a, b, d].map(x => x.map((y, i) => y + c[i])), col.map(y => y*(.75 + .35*n[2])), 1, n) }; for (var i = 0; i < 4; i++){ f(v[i], v[(i + 1)%4], [0, 0, q]); f(v[(i + 1)%4], v[i], [0, 0, -q]) } }
      var balls = t.balls || ['#a8322c', '#c9a24a', '#b9bec4']; for (i = 0; i < Math.round(8 + 7*h*r/6); i++){ u = 1 - Math.sqrt(R()); z = z0 + .04*h + (h*.88 - z0)*u; a = i*2.39996 + 1; if (t.half && Math.cos(a)*t.half[0] + Math.sin(a)*t.half[1] < 0) a += Math.PI; q = wide(z)*.93; gem([q*Math.cos(a), q*Math.sin(a), z - .08], .075 + .03*R(), hex(balls[i%balls.length])) }
      if (t.top) for (i = 0; i < 5; i++){ a = Math.PI/2 + i*2*Math.PI/5; var c = [0, 0, h + .12], y = t.top == 1 ? [.85, .70, .35] : hex(t.top); for (var g of [0, Math.PI/2]) tri(c.map((x, k) => x + (k == 2 ? .08*Math.cos(a) : 0)), [Math.cos(a)*.22*Math.cos(g), Math.cos(a)*.22*Math.sin(g), c[2] + Math.sin(a)*.22], [Math.cos(a + .6)*.09*Math.cos(g), Math.cos(a + .6)*.09*Math.sin(g), c[2] + Math.sin(a + .6)*.09], y, 1) }
      if (t.lit) lamps.forEach((p, i) => gem(p, .026, hex(t.lights[i%t.lights.length])))
    }
    // the light of its own bulbs on every branch, once and for all
    var cols = t.lights.map(c => hex(c).map(x => Math.pow(x, 2.2))), pw = (t.glow || .6)*.026, buf = new ArrayBuffer(T.length*3*24), F = new Float32Array(buf), U = new Uint8Array(buf), I = new Int8Array(buf), o = 0
    for (var [a, b, c, n, col, k] of T){
      var m = [0, 1, 2].map(i => (a[i] + b[i] + c[i])/3), g = [0, 0, 0]; lamps.forEach((p, i) => { var d = (p[0] - m[0])**2 + (p[1] - m[1])**2 + (p[2] - m[2])**2; if (d < 2.5){ var e = pw/(d + .03)*(1 - d/2.5)**2, x = cols[i%cols.length]; g[0] += x[0]*e; g[1] += x[1]*e; g[2] += x[2]*e } })
      if (k < 0) g = g.map(x => x*.45), k = .45; g = g.map((x, i) => Math.sqrt(Math.min(1, x*(.25 + 1.6*col[i])))*255); for (var v of [a, b, c]){ F[o] = v[0] + X; F[o + 1] = v[1] + Y; F[o + 2] = v[2] + Z; I.set(n.map(x => Math.round(x*127)), o*4 + 12); U.set([...col.map(x => Math.min(255, x*255)), k*255], o*4 + 16); U.set(g, o*4 + 20); o += 6 }
    }
    var L = new Float32Array(lamps.length*7); lamps.forEach((p, i) => L.set([p[0] + X, p[1] + Y, p[2] + Z, ...hex(t.lights[i%t.lights.length]), t.size || .036], i*7))
    var va = (data, set) => { var a = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); set(); gl.bindVertexArray(null); return a }, at = (i, n, ty, no, st, of) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, ty, no, st, of) }
    t.va = va(buf, () => { at(0, 3, gl.FLOAT, false, 24, 0); at(1, 4, gl.BYTE, true, 24, 12); at(2, 4, gl.UNSIGNED_BYTE, true, 24, 16); at(3, 4, gl.UNSIGNED_BYTE, true, 24, 20) }); t.vb = va(L, () => { at(0, 3, gl.FLOAT, false, 28, 0); at(1, 4, gl.FLOAT, false, 28, 12) }); t.tris = T.length; t.bulbs = lamps.length
  }
  V.setXmasTrees = function(L, behind){
    V.setRooms(behind ? behind.list : [])
    list = L || []; for (var t of list){ t.panes = t.panes || []
      t.lo = [t.at[0] - t.r - 3, t.at[1] - t.r - 3, t.at[2] - 1]; t.hi = [t.at[0] + t.r + 3, t.at[1] + t.r + 3, t.at[2] + t.h + 1]; var p = t.panes.slice(0, NP); t.K = p.length; t.net = p.some(q => q[7])
      t.a = new Float32Array(NP*4); t.b = new Float32Array(NP*4); p.forEach((q, i) => { t.a.set([q[0], q[1], q[7] || 0, q[4]], i*4); t.b.set([q[2], q[3], q[5], q[6]], i*4) })
      t.dim = t.dim || [.02, .015, .01]
    }
  }
  var near = pl => list.filter(t => { if (t.net && !t.plain && !V.night || V.only && !V.only.includes(t.house) || !V.inside(pl, t.lo, t.hi) || Math.hypot(t.at[0] - V.eye[0], t.at[1] - V.eye[1]) > 380) return false; if (!t.va) build(t); return true })
  var set = (u, t, vp) => { gl.uniformMatrix4fv(u.uVP, false, vp); gl.uniform3fv(u.uE, V.eye); gl.uniform4fv(u.uPa, t.a); gl.uniform4fv(u.uPn, t.b); gl.uniform1i(u.uK, t.K); gl.uniform1f(u.uShut, t.K && !t.open ? 1 : 0) }
  V.drawXmasTrees = function(vp, pl){
    drawRooms(vp, -1); var see = near(pl), n = 0; if (!see.length) return 0; gl.useProgram(P); V.lightUniforms(P); gl.uniform1i(P.u.uD, 5); gl.uniform1f(P.u.uN, -1); gl.uniform1f(P.u.uOn, 0)
    for (var t of see){ set(P.u, t, vp); gl.bindVertexArray(t.va); gl.drawArrays(gl.TRIANGLES, 0, t.tris*3); n += t.tris; V.stats.calls++; } gl.bindVertexArray(null); return n
  }
  V.drawXmasNight = function(o){      // called by night.js with blending on, before its own bulbs
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, o.d); gl.blendFunc(gl.ONE, gl.ZERO); drawRooms(o.vp, o.on); gl.blendFunc(gl.ONE, gl.ONE)
    var see = near(o.pl); if (!see.length) return; gl.useProgram(P); V.lightUniforms(P); gl.uniform1i(P.u.uD, 5); gl.uniform1f(P.u.uN, V.night); gl.uniform1f(P.u.uOn, o.on); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    for (var t of see){ set(P.u, t, o.vp); gl.uniform3fv(P.u.uRoom, t.dim); gl.bindVertexArray(t.va); gl.drawArrays(gl.TRIANGLES, 0, t.tris*3) }
    gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(B); gl.uniform1i(B.u.uD, 5); gl.uniform2f(B.u.uNF, o.near, o.far); gl.uniform2f(B.u.uSz, o.w, o.h); gl.uniform1f(B.u.uProj, o.h/2/o.ty); gl.uniform1f(B.u.uOn, o.on)
    for (t of see){ set(B.u, t, o.vp); gl.bindVertexArray(t.vb); gl.drawArrays(gl.POINTS, 0, t.bulbs) } gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); V.stats.calls += see.length*2
  }
}

// Night: relights the finished day picture from its depth, so houses, trees and plants need no shader of their own for it.
// V.night 0 = day (nothing here runs), 1 = night, between them dusk. Lamps, Christmas lights and lit rooms come from scene/night.json (NIGHT.md, py/night.py, py/xmas.py).
window.makeNight = function(V){
  if (window.makeXmasTrees) makeXmasTrees(V)
  var gl = V.gl, NL = V.phone ? 12 : 28, NG = V.phone ? 5 : 12, D = {glow: [], lamps: [], bulbs: [], rooms: {}, dark: []}, vao = gl.createVertexArray(), vbo = gl.createBuffer(), none = gl.createVertexArray(), cells = [], paned = new Set(), tex = null, fb = null, W = 0, H = 0
  var quadVS = `#version 300 es
void main(){ gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2)*2. - 1., 0., 1.); }`
  var depth = `uniform sampler2D uD; uniform vec2 uNF;
float far(float d){ return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - (d*2. - 1.)*(uNF.y - uNF.x)); }
`
  // the relit picture: what the sky still gives, and the nearest lamps, on a surface whose slope is read off the depth
  var lit = V.prog(quadVS, V.head + depth + `
out vec4 oC; uniform sampler2D uC; uniform vec2 uTan, uPx; uniform vec3 uEye, uF, uR, uU; uniform float uN, uOn, uTown, uTorch; uniform vec3 uAmb, uMoon, uMoonC; uniform vec4 uLp[${NL}], uLc[${NL}], uGp[${NG}], uGr[${NG}], uGc[${NG}]; uniform int uK, uG;
vec3 P(ivec2 c){ c = clamp(c, ivec2(0), ivec2(1./uPx + .5) - 1); float z = far(texelFetch(uD, c, 0).r); return vec3(((vec2(c) + .5)*uPx*2. - 1.)*uTan*z, z); }
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); vec3 day = lin(texelFetch(uC, c, 0).rgb), p = P(c); vec3 ray = uF + uR*p.x/p.z + uU*p.y/p.z; float k = smoothstep(0., .9, uN), dusk = 4.*k*(1. - k);
  if (texelFetch(uD, c, 0).r >= 1.){       // cloud lit from below by the town
    vec3 d = normalize(ray); float e = max(d.z, 0.), cl = vn(d.xy/(e + .3)*2.2)*.6 + vn(d.xy/(e + .3)*6.)*.4 - .5;
    vec3 nt = lin(mix(vec3(.245, .226, .208), vec3(.150, .158, .172), smoothstep(0., .5, e))*(1. + .30*cl));
    nt = mix(lin(vec3(.040, .052, .085))*(1. + cl), nt, uTown); vec3 sk = exp(mix(log(day + 1e-4), log(nt), k))*(1. + dusk*vec3(-.15, .05, .50))*uAmb;
    if (uMoonC.b > 0.){ float mo = dot(d, uMoon), clear = smoothstep(.25, -.1, cl); vec2 g = vec2(atan(d.y, d.x), d.z)*vec2(90., 110.), i = floor(g); vec3 h = h3(i); sk += clear*step(.93, h.x)*pow(h.y, 6.)*.5*smoothstep(.12, .0, length(g - i - .2 - .6*h.yz)); sk += uMoonC*(smoothstep(.99985, .99990, mo)*30. + .5*pow(max(mo, 0.), 900.) + .06*pow(max(mo, 0.), 40.)); }
    oC = vec4(enc(sk), 1.); return; }
  vec3 r = P(c + ivec2(1, 0)), l = P(c - ivec2(1, 0)), t = P(c + ivec2(0, 1)), b = P(c - ivec2(0, 1));
  vec3 dx = abs(r.z - p.z) < abs(l.z - p.z) ? r - p : p - l, dy = abs(t.z - p.z) < abs(b.z - p.z) ? t - p : p - b, q = cross(dx, dy); q = dot(q, q) > 0. ? normalize(q) : vec3(0., 0., -1.); if (dot(q, p) > 0.) q = -q;
  vec3 n = uR*q.x + uU*q.y + uF*q.z, w = uEye + uR*p.x + uU*p.y + uF*p.z, E = normalize(-ray);
  vec3 am = exp(k*log(vec3(.0150, .0162, .0190)))*(1. + dusk*vec3(-.12, .05, .45))*uAmb, s = vec3(0), shine = vec3(0);
  float grey = 1. - smoothstep(.06, .22, (max(day.r, max(day.g, day.b)) - min(day.r, min(day.g, day.b)))/(max(day.r, max(day.g, day.b)) + .01)), wet = grey*smoothstep(.96, .995, n.z)*(.55 + .9*vn(w.xy*.35))*smoothstep(.25, .75, vn(w.xy*1.7) + .25);
  for (int i = 0; i < uK; i++){
    vec3 L = uLp[i].xyz - w; float d2 = dot(L, L), R = uLp[i].w; if (d2 > R*R) continue; float d = sqrt(d2), fo = 1. - d2*d2/(R*R*R*R); L /= d;
    float down = uLc[i].w > 0. ? smoothstep(-.15, .55, L.z) : 1.;           // a street light on an arm shines down only
    vec3 I = uLc[i].rgb*down*fo*fo/(d2 + 1.5); s += I*(.88*max(dot(n, L), 0.) + .12);
    if (wet > 0.){ vec3 h = normalize(L + E); vec2 a = normalize(E.xy + 1e-5); float u = dot(h.xy, a), v = h.x*a.y - h.y*a.x; shine += I*exp(-u*u/.05 - v*v/.0035)*(.25 + pow(1. - E.z, 3.)); }      // the long streak on wet road
  }
  for (int i = 0; i < uG; i++){ vec3 d = (w - uGp[i].xyz)/uGr[i].xyz; float q = dot(d, d); if (q < 1.) s += uGc[i].rgb*smoothstep(1., .55, q)*(.7 + .3*n.z); }      // cloth and tinsel lit from inside
  if (uMoonC.b > 0.){      // the moon, with the shadows of what the picture shows
    float sh = 1., j = h1(gl_FragCoord.xy); vec3 M = vec3(dot(uMoon, normalize(uR)), dot(uMoon, normalize(uU)), dot(uMoon, uF)); for (int i = 0; i < 20; i++){ float a = .4 + (float(i) + j)*(.25 + .16*float(i)); vec3 v = p + M*a + vec3(0, 0, -.03); if (v.z < .4) break; vec2 q = (v.xy/(v.z*uTan)*.5 + .5)/uPx; if (any(lessThan(q, vec2(0))) || any(greaterThan(q, 1./uPx))) break; float z = far(texelFetch(uD, ivec2(q), 0).r); if (z < v.z - .1 && z > v.z - 2. - a*.35){ sh = 0.; break; } }
    s += uMoonC*max(dot(n, uMoon), 0.)*sh; }
  if (uTorch > 0.){ vec2 a = p.xy/p.z; float g = length(a - vec2(.03, -.05)), ring = exp(-g*g*60.) + .35*exp(-g*g*14.) + .05*exp(-g*g*3.); s += vec3(1., .93, .80)*uTorch*ring*(.2 + .8*max(dot(n, E), 0.))/(6. + p.z*p.z*.45); }
  oC = vec4(enc(day*(am + s*uOn) + shine*wet*uOn*.9), 1.);
}`, 'night')
  // lit rooms: the panes once more, bright where someone is in
  var pane = V.prog(V.head + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in uint aM; layout(location=3) in vec4 aC; uniform mat4 uVP; out vec3 vP, vN; flat out vec3 vC;
void main(){ uint m = aM & 127u; vP = aP; vN = aN; vC = aC.rgb; gl_Position = m == 5u || m == 20u ? uVP*vec4(aP, 1.) : vec4(2., 2., 2., 1.); }`, V.head + depth + `
in vec3 vP, vN; flat in vec3 vC; out vec4 oC; uniform float uOn, uSeed, uLamp; uniform vec4 uLo[8], uHi[8]; uniform vec4 uCo[8]; uniform int uK;
void main(){
  float d = texelFetch(uD, ivec2(gl_FragCoord.xy), 0).r, z = far(d); if (gl_FragCoord.z > d + .3/(z*z)*.3 + 3e-7) discard;
  vec3 c = vec3(1., .74, .43); float g = 0.; if (uLamp > 0.){ if (vP.z < 19.5) discard; oC = vec4(vec3(1., .86, .62)*uOn, 1.); return; }
  if (uK > 0){ for (int i = 0; i < uK; i++) if (all(greaterThan(vP, uLo[i].xyz)) && all(lessThan(vP, uHi[i].xyz))){ g = uLo[i].w; c = mix(vec3(1., .72, .40), vec3(.80, .92, 1.), uHi[i].w); if (uCo[i].w > 0.) c = uCo[i].rgb; } }
  else { vec3 q = floor((vP - normalize(vN)*3.)/vec3(11., 11., 9.5)); vec3 r = h3(q.xy + q.z*17. + uSeed); g = r.x < .30 ? .35 + .5*r.y : 0.; c = mix(c, vec3(1., .86, .66), r.z); }      // nothing known: about one room in three
  if (g <= 0.) discard; vec2 u = vec2(dot(vP.xy, normalize(vec2(-vN.y, vN.x) + 1e-4)), vP.z); float cur = .78 + .22*sin(u.x*9. + 2.*vn(u*3.))*vn(u*vec2(4., .4));      // folds of a curtain
  oC = vec4(enc(lin(c)*g*uOn*cur*(.45 + .75*dot(vC, vec3(.33)))), 1.);
}`, 'pane')
  var mist = V.prog(quadVS, V.head + depth + `
out vec4 oC; uniform vec2 uTan, uPx; uniform vec3 uEye, uF, uR, uU; uniform vec4 uLp[${NL}], uLc[${NL}], uFog; uniform float uOn, uHalo, uLow; uniform int uK;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy); float z = min(far(texelFetch(uD, c, 0).r), 900.); vec3 ray = uF + uR*((gl_FragCoord.x*uPx.x*2. - 1.)*uTan.x) + uU*((gl_FragCoord.y*uPx.y*2. - 1.)*uTan.y); float k = length(ray), D = z*k; vec3 d = ray/k, S = vec3(0);
  float lie = uLow > 0. ? (d.z > .0005 ? (1. - exp(-min(D*d.z/uLow, 40.)))*uLow/d.z : D) : D, T = exp(-uFog.w*lie);
  for (int i = 0; i < uK; i++){ vec3 L = uLp[i].xyz - uEye; float b = dot(L, d), h = sqrt(max(dot(L, L) - b*b, 0.) + .35), m = min(uLp[i].w, 60.); if (h > m) continue; float a = (atan((D - b)/h) + atan(b/h))/h, f = 1. - h/m; S += uLc[i].rgb*a*f*f*exp(-uFog.w*max(b, 0.)); }
  vec3 g = S*uFog.w*uHalo*uOn; g = enc(g/(1. + dot(g, vec3(.5)))); oC = vec4(enc(uFog.rgb)*(1. - T) + g*.8, T*(1. - .8*max(g.r, max(g.g, g.b))));
}`, 'mist')
  // bulbs and lamp heads: a bright core and the glow round it, never smaller than a pixel and a half
  var bulb = V.prog(V.head + V.windy + depth + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; uniform vec3 uEye; uniform float uProj, uOn, uFew, uFogK; uniform vec2 uSz; out vec3 vC; flat out float vK;
void main(){
  vec3 nn = vec3(0, 0, 1); gl_Position = uVP*vec4(wind(aP, nn), 1.); float z = gl_Position.w, core = aC.w*uProj/max(z, .3), px = max(core, .75), see = 0.; vC = vec3(0); vK = aC.w > .2 ? .055 : .13; gl_PointSize = 1.; if (z < .3){ gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 c = (gl_Position.xy/z*.5 + .5)*uSz; for (int i = 0; i < 5; i++){ vec2 o = i == 0 ? vec2(0) : vec2(i & 1, i >> 1 & 1)*2. - 1.; ivec2 t = ivec2(c + o*px*.8); if (all(greaterThanEqual(t, ivec2(0))) && all(lessThan(t, ivec2(uSz)))) see += step(z - aC.w - .6, far(texelFetch(uD, t, 0).r))*.2; }
  float fade = min(core/px, 1.); vC = 1.25*pow(aC.rgb, vec3(1.4))*see*uOn*(.25 + .75*fade)*(aC.w > .07 ? 1. : uFew)*(1. - smoothstep(900., 1600., z))*exp(-uFogK*z); gl_PointSize = min(px*2./vK, 700.); if (see <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`, V.head + `
in vec3 vC; flat in float vK; out vec4 oC; void main(){ float r = length(gl_PointCoord*2. - 1.); if (r > 1.) discard; float core = 1. - smoothstep(vK*.7, vK*1.35, r), glow = pow(1. - r, 3.)*(vK < .1 ? .42 : .5); oC = vec4(mix(vC, vec3(dot(vC, vec3(.4))), core*.22)*(core*1.15 + glow), 1.); }`, 'bulb')

  var hex = s => [1, 3, 5].map(i => parseInt(s.substr(i, 2), 16)/255)
  V.setNight = function(d){
    D = d; if (V.setXmasTrees) V.setXmasTrees(d.trees, d.behind); paned = new Set(d.behind ? d.behind.ids : []); var F = []; D.lamps.forEach(l => { l.rgb = hex(l.color); F.push(...l.at, ...l.rgb, l.size) })
    for (var s of D.strings || []){                                          // a bulb every so many feet, hanging a little between the points
      var C = s.colors.map(hex), i = 0, left = 0; for (var k = 0; k + 1 < s.line.length; k++){ var a = s.line[k], b = s.line[k + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (var x = left; x <= len; x += s.every){ var t = x/(len || 1); F.push(a[0] + (b[0] - a[0])*t, a[1] + (b[1] - a[1])*t, a[2] + (b[2] - a[2])*t - (s.sag || 0)*4*t*(1 - t), ...C[i++%C.length], s.size) } left = x - len }
    }
    for (var b of D.bulbs || []) for (var c = hex(b.color), i = 0; i < b.at.length; i += 3) F.push(b.at[i]/20, b.at[i + 1]/20, b.at[i + 2]/20, ...c, b.size)
    D.glow = D.glow || []; D.glow.forEach(g => g.rgb = hex(g.color).map(v => Math.pow(v, 2.2)*g.power))
    // squares of 60 ft, so that only those in view are drawn; within one the bulbs are shuffled, far away the first few stand for all
    var G = new Map(), n = F.length/7, A = new Float32Array(F.length), at = 0; for (i = 0; i < n; i++){ var q = Math.floor(F[i*7]/60) + ',' + Math.floor(F[i*7 + 1]/60); G.has(q) || G.set(q, []); G.get(q).push(i) }
    cells = [...G.values()].map(L => { var big = L.filter(i => F[i*7 + 6] > .07), s = L.filter(i => F[i*7 + 6] <= .07), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; s = s.map((i, k) => [k*.618034%1, i]).sort((a, b) => a[0] - b[0]).map(a => a[1]); var c = {first: at, big: big.length, n: L.length, lo, hi}; for (var i of [...big, ...s]){ for (var k = 0; k < 7; k++) A[at*7 + k] = F[i*7 + k]; for (k = 0; k < 3; k++){ lo[k] = Math.min(lo[k], F[i*7 + k]); hi[k] = Math.max(hi[k], F[i*7 + k]) } at++ } return c })
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, A, gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.bindVertexArray(null); V.dirty()
  }
  function use(p, o){ gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, o.d); gl.uniform1i(p.u.uD, 0); gl.uniform2f(p.u.uNF, o.near, o.far); gl.uniform1f(p.u.uOn, o.on); if (p.u.uVP) gl.uniformMatrix4fv(p.u.uVP, false, o.vp); return p.u }

  V.drawNight = function(o){
    var {w, h} = o, air = V.air, town = air.town, x = Math.max(0, Math.min(1, (V.night - .30)/.45)), e = V.eye, u; o.on = x*x*(3 - 2*x)
    if (o.W != W || o.H != H){ gl.deleteTexture(tex); gl.deleteFramebuffer(fb); W = o.W; H = o.H; tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); for (var k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0) }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST)
    // the lamps that matter from here: strong and near, and those behind the eye only if their light reaches past it
    var L = o.on > 0 ? (town > 0 ? D.lamps : []).concat(V.lamps || []).map(l => { var d = [0, 1, 2].map(c => l.at[c] - e[c]), ahead = d[0]*o.f[0] + d[1]*o.f[1] + d[2]*o.f[2]; return [l.power/(200 + d[0]*d[0] + d[1]*d[1] + d[2]*d[2]), l, ahead > -l.reach] }).filter(l => l[2] && l[1].power > 0).sort((a, b) => b[0] - a[0]).slice(0, NL).map(l => l[1]) : []
    var A = new Float32Array(NL*4), C = new Float32Array(NL*4); L.forEach((l, i) => { A.set([...l.at, l.reach], i*4); C.set([...l.rgb.map(v => Math.pow(v, 2.2)*l.power), l.down ? 1 : 0], i*4) })
    u = use(lit, o); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, o.c); gl.uniform1i(u.uC, 1); gl.uniform2f(u.uTan, o.tx, o.ty); gl.uniform2f(u.uPx, 1/w, 1/h); gl.uniform3fv(u.uEye, e); gl.uniform3fv(u.uF, o.f); gl.uniform3fv(u.uR, o.r); gl.uniform3fv(u.uU, o.u); gl.uniform1f(u.uN, V.night); gl.uniform1f(u.uTown, town); gl.uniform1f(u.uTorch, air.torch); gl.uniform3fv(u.uAmb, air.amb); gl.uniform3fv(u.uMoon, air.moon); gl.uniform3fv(u.uMoonC, air.moonC); gl.uniform4fv(u.uLp, A); gl.uniform4fv(u.uLc, C); gl.uniform1i(u.uK, L.length)
    var Q = (town > 0 ? D.glow : []).map(g => [Math.hypot(g.at[0] - e[0], g.at[1] - e[1]), g]).filter(([d, g]) => d < 260 && (g.at[0] - e[0])*o.f[0] + (g.at[1] - e[1])*o.f[1] > -4).sort((a, b) => a[0] - b[0]).slice(0, NG), GP = new Float32Array(NG*4), GR = new Float32Array(NG*4), GC = new Float32Array(NG*4); Q.forEach(([, g], i) => { GP.set(g.at, i*4); GR.set(g.r, i*4); GC.set(g.rgb, i*4) })
    gl.uniform4fv(u.uGp, GP); gl.uniform4fv(u.uGr, GR); gl.uniform4fv(u.uGc, GC); gl.uniform1i(u.uG, Q.length); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (!o.on) return tex
    var full = o.on; o.on *= town; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); u = use(pane, o)
    for (var m of town > 0 ? V.objs.values() : []){
      if (m.kind != 'house' && m.id != 'site_street' || V.only && !V.only.includes(m.id) || D.dark.includes(m.id) || paned.has(m.id) || !V.inside(o.pl, m.lo, m.hi) || Math.hypot(...[0, 1].map(c => Math.max(m.lo[c] - e[c], 0, e[c] - m.hi[c]))) > 450) continue
      var R = (D.rooms || {})[m.id] || [], lo = new Float32Array(32), hi = new Float32Array(32), co = new Float32Array(32); R.slice(0, 8).forEach((r, i) => { if (r.color) co.set([...hex(r.color).map(v => Math.pow(v, 1.0)), 1], i*4); lo.set([...r.lo, r.level], i*4); hi.set([...r.hi, r.cold || 0], i*4) })
      gl.uniform1i(u.uK, Math.min(8, R.length)); gl.uniform4fv(u.uCo, co); gl.uniform4fv(u.uLo, lo); gl.uniform4fv(u.uHi, hi); gl.uniform1f(u.uSeed, parseInt(m.id.replace(/\D/g, '') || 7)%97); gl.uniform1f(u.uLamp, m.id == 'site_street' ? 1 : 0)
      gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.cut ? m.cut[7] : m.h.ni, m.step == 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, 0); V.stats.calls++
    }
    if (V.drawXmasNight) V.drawXmasNight(o)
    o.on = full; if (air.fog > 0){      // the air: thickens with distance, lit by the lamps it hangs round
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); u = use(mist, o); gl.uniform2f(u.uTan, o.tx, o.ty); gl.uniform2f(u.uPx, 1/w, 1/h); gl.uniform3fv(u.uEye, e); gl.uniform3fv(u.uF, o.f); gl.uniform3fv(u.uR, o.r); gl.uniform3fv(u.uU, o.u); gl.uniform4fv(u.uLp, A); gl.uniform4fv(u.uLc, C); gl.uniform1i(u.uK, L.length); gl.uniform4f(u.uFog, ...air.fogC, air.fog); gl.uniform1f(u.uHalo, air.halo); gl.uniform1f(u.uLow, air.low); gl.bindVertexArray(none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.blendFunc(gl.ONE, gl.ONE) }
    u = use(bulb, o); gl.uniform3fv(u.uEye, e); gl.uniform1f(u.uProj, h/2/o.ty); gl.uniform1f(u.uFogK, air.fog*.8); gl.uniform2f(u.uSz, w, h); gl.bindVertexArray(vao)
    for (var c of town > 0 ? cells : []) if (V.inside(o.pl, c.lo, c.hi)){ var far = Math.hypot(...[0, 1].map(k => Math.max(c.lo[k] - e[k], 0, e[k] - c.hi[k]))), few = far > 420 ? 6 : far > 160 ? 3 : 1; if (far > 1600) continue; gl.uniform1f(u.uFew, few > 1 ? few*.8 : 1); V.wind(bulb, c.lo, c.hi); gl.drawArrays(gl.POINTS, c.first, c.big + Math.ceil((c.n - c.big)/few)); V.stats.calls++ }
    if (V.sparks && V.sparks.n){ gl.uniform1f(u.uFew, 1); gl.uniform1i(u.uWn, bulb.wn = 0); gl.bindVertexArray(V.sparks.vao); gl.drawArrays(gl.POINTS, 0, V.sparks.n) }
    gl.disable(gl.BLEND); gl.bindVertexArray(null); return tex
  }
}
