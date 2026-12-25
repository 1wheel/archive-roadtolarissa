// Grows plants from their entries in scene/plants.json, in workers, so the page never waits. The kinds are written in site/plants/<family>.js (PLANTS.md);
// here are their tools: small models (m), growing (g), and what no kind needs to think about: the sky each piece sees inside its own plant, and the packing for site/plants.js.
var D = Math.PI/180, KINDS = {}, PARTS = [], COVERS = {}, LEAVES = {}, ENV = {phone: false}
var rng = s => () => { s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0)/4294967296 }
var hash = s => { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0 }
var dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2], cross = (a, b) => [a[1]*b[2] - a[2]*b[1], a[2]*b[0] - a[0]*b[2], a[0]*b[1] - a[1]*b[0]]
var unit = v => { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0]/l, v[1]/l, v[2]/l] }, along = (a, d, k) => [a[0] + d[0]*k, a[1] + d[1]*k, a[2] + d[2]*k], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
var mix = (a, b, k) => [a[0] + (b[0] - a[0])*k, a[1] + (b[1] - a[1])*k, a[2] + (b[2] - a[2])*k], toward = (a, b, k) => unit(mix(a, b, k)), clamp = (x, a, b) => Math.max(a, Math.min(b, x))
var turn = (v, ax, an) => { var c = Math.cos(an), s = Math.sin(an), k = dot(ax, v)*(1 - c), x = cross(ax, v); return [v[0]*c + x[0]*s + ax[0]*k, v[1]*c + x[1]*s + ax[1]*k, v[2]*c + x[2]*s + ax[2]*k] }
var heading = (b, up) => [Math.sin(b*D)*Math.cos(up*D), Math.cos(b*D)*Math.cos(up*D), Math.sin(up*D)]
// two directions at right angles to v and to each other; the first is level where it can be
var sides = v => { var a = Math.abs(v[2]) > .999 ? [1, 0, 0] : unit([-v[1], v[0], 0]); return [a, cross(v, a)] }
var lin = c => [1, 3, 5].map(i => Math.pow(parseInt(c.substr(i, 2), 16)/255, 2.2))
// a colour, or a pair from dark to light with l saying where between
var shade = (c, l) => Array.isArray(c) ? typeof c[0] == 'number' ? c : mix(lin(c[0]), lin(c[c.length - 1]), l == null ? .5 : l) : lin(c || '#808080')
// an entry's colours are taken off the video, where leaves and twigs stand half in each other's shade: how much lighter the plant must be made to look like that. Never past the lightest of its kind
var raise = (own, std) => { var l = c => dot(shade(c, 1), [.21, .72, .07]); return clamp(l(std)*(Array.isArray(std) && typeof std[0] != 'number' ? 1 : 1.5)/l(own), 1, 2.2) }
// the colour of the entry that tints a part, by the part's name; all others take the leaves'
var DYE = {twig: 'twig', head: 'head', plume: 'head', cone: 'head', leaf: 'leaf', husk: 'leaf', held: 'leaf', berry: 'berry'}
// smooth noise in space, -1..1
function noise(seed){
  var h = (x, y, z) => { var n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647) + Math.imul(seed | 0, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0)/2147483648 - 1 }
  return (x, y, z) => { var i = Math.floor(x), j = Math.floor(y), k = Math.floor(z = z || 0), u = x - i, v = y - j, w = z - k, s = 0; u = u*u*(3 - 2*u); v = v*v*(3 - 2*v); w = w*w*(3 - 2*w)
    for (var c = 0; c < 8; c++) s += h(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2))*(c & 1 ? u : 1 - u)*(c & 2 ? v : 1 - v)*(c & 4 ? w : 1 - w); return s }
}

// ------------------------------------------------------------------ the book of kinds
function kind(names, def){
  for (var n of [].concat(names)){
    var up = def.like && KINDS[def.like], K = Object.assign({}, up, def, {name: n, colors: Object.assign({}, up && up.colors, def.colors), parts: Object.assign({}, up && up.parts)})
    for (var q in def.parts || {}) K.parts[q] = book(n, q, def.parts[q], K)
    if (up && def.colors) for (q in K.parts) if (!(def.parts || {})[q]) K.parts[q] = book(n, q, up.parts[q].def, K)          // other colours, other pictures
    KINDS[n] = K
  }
}
// every variant of every part gets a number, the same in all workers because they read the same files in the same order
function book(kn, name, def, K){ var e = {first: PARTS.length, n: def.n || 1, def, name}; for (var v = 0; v < e.n; v++) PARTS.push({K, name, def, v, key: kn + '/' + name + '/' + v}); return e }
function cover(name, def){ var K = COVERS[name] = Object.assign({colors: {}}, def, {name}); K.parts = {}; for (var q in def.parts || {}) K.parts[q] = book(name, q, def.parts[q], K) }
function leaf(name, def){ var K = LEAVES[name] = Object.assign({colors: {}}, def, {name}); K.parts = {}; for (var q in def.parts || {}) K.parts[q] = book('leaf ' + name, q, def.parts[q], K) }

// ------------------------------------------------------------------ small models
var SHAPE = {needle: [.55, .95, 1, 1, .95, .6, .05], strap: [.7, .95, 1, 1, 1, .92, .7, 0], lance: [.12, .55, .92, 1, .86, .62, .34, 0], oval: [.12, .66, .93, 1, .95, .74, .42, 0], egg: [.15, .85, 1, .95, .80, .58, .30, 0], round: [.2, .78, .97, 1, .97, .78, .45, 0], heart: [.55, 1, .98, .86, .68, .46, .2, 0], scale: [.8, 1, .9, .55, 0]}
// lobed leaves: the outline of one half, [along, out], foot to tip
var LOBED = {
  maple: [[0, 0], [-.10, .10], [-.02, .22], [-.10, .37], [.08, .36], [.16, .30], [.20, .47], [.33, .44], [.40, .50], [.52, .44], [.50, .30], [.46, .19], [.62, .24], [.74, .27], [.80, .15], [.88, .10], [1, 0]],
  oak: [[0, 0], [.10, .05], [.18, .17], [.26, .19], [.31, .09], [.38, .12], [.45, .33], [.54, .32], [.57, .14], [.64, .15], [.70, .30], [.78, .25], [.80, .12], [.88, .12], [.95, .10], [1, 0]]
}
// solid: a model of strips once more as a body, no stem thinner than that, to take its picture for the view from afar
function model(id, solid){
  var q = PARTS[id], P = q.def, R = rng(hash(q.key)), T = [], S = [], area = 0, lines = P.view == 'lines' && !solid, len = 0, m = {}
  var put = (p, n, c, b, s, t, gl, ve) => { var k = m.shade ? m.shade(p) : 1; T.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0]*k, c[1]*k, c[2]*k, b[0]*k, b[1]*k, b[2]*k, s, t, gl, ve) }
  var tri = (a, b, c) => { put(...a); put(...b); put(...c) }
  m.stem = (pts, r0, r1, color, light) => {
    if (solid){ r0 = Math.max(r0, solid); r1 = Math.max(r1, solid*.8) } var c = shade(color || '#6b6152', light), n = pts.length, i; for (i = 1; i < n; i++){ var l = dist(pts[i], pts[i - 1]); len += l; area += l*(r0 + r1)*.8 }
    if (lines){ if (n == 2) pts = [pts[0], mix(pts[0], pts[1], .5), pts[1]], n = 3; for (i = 0; i + 1 < n; i += 2){ var a = pts[i], z = pts[Math.min(n - 1, i + 2)], b = i + 2 < n ? pts[i + 1] : mix(a, z, .5), k = x => r0 + (r1 - r0)*x/(n - 1); S.push({a, b: [0, 1, 2].map(j => 2*b[j] - (a[j] + z[j])/2), c: z, r0: k(i), r1: k(Math.min(n - 1, i + 2)), c0: c, c1: c, flat: 0, gloss: 0}) } return }
    var ring = []; for (i = 0; i < n; i++){ var d = unit([0, 1, 2].map(j => pts[Math.min(n - 1, i + 1)][j] - pts[Math.max(0, i - 1)][j])), [u, v] = sides(d), r = r0 + (r1 - r0)*i/(n - 1), o = []; for (var s = 0; s <= 6; s++){ var x = Math.cos(s*Math.PI/3), y = Math.sin(s*Math.PI/3), nn = [0, 1, 2].map(j => u[j]*x + v[j]*y); o.push([along(pts[i], nn, r), nn, c, c, .5, 0, 0, 0]) } ring.push(o) }
    for (i = 1; i < n; i++) for (s = 0; s < 6; s++){ tri(ring[i - 1][s], ring[i - 1][s + 1], ring[i][s + 1]); tri(ring[i - 1][s], ring[i][s + 1], ring[i][s]) }
  }
  m.leaf = (o, dir, up, L) => {
    var X = unit(dir), Y = unit(cross(up, X)), Z = cross(X, Y), l = L.l, w = L.w, cl = L.curl || 0, fo = L.fold || 0, ro = (L.rough || 0)*l, nq = ro && noise(R()*1e6|0), c = shade(L.color, L.light), b = L.back ? shade(L.back, L.light) : c.map(x => x*.92 + .01), gl = L.gloss || 0, ve = L.vein || 0
    if (!(Math.abs(dot(up, X)) < .9999)) { Y = sides(X)[0]; Z = cross(X, Y) }
    var pos = (u, v) => { var th = cl*u, x = Math.abs(cl) < 1e-3 ? u : Math.sin(th)/cl, z = Math.abs(cl) < 1e-3 ? 0 : -(1 - Math.cos(th))/cl, ax = Math.abs(v)*Math.sin(fo), ay = v*Math.cos(fo); if (ro) z += (nq(u*2.6, v/l*2.6) + .55*nq(u*6, v/l*6, 3))*ro/l; return [0, 1, 2].map(j => o[j] + X[j]*(x*l + ax*Math.sin(th)) + Z[j]*(z*l + ax*Math.cos(th)) + Y[j]*ay) }
    var nor = (u, side, v) => { if (ro){ var e = .02, w = v || 0; return unit(cross([0, 1, 2].map(j => pos(u + e, w)[j] - pos(u - e, w)[j]), [0, 1, 2].map(j => pos(u, w + e*l)[j] - pos(u, w - e*l)[j]))) } var th = cl*u, s = -Math.sin(fo)*side, k = Math.cos(fo); return [0, 1, 2].map(j => X[j]*Math.sin(th)*k + Z[j]*Math.cos(th)*k + Y[j]*s) }
    area += l*w*.7; len += l
    if (lines){ var a = pos(0, 0), z = pos(1, 0), h = pos(.5, 0); S.push({a, b: [0, 1, 2].map(j => 2*h[j] - (a[j] + z[j])/2), c: z, r0: w/2, r1: L.shape == 'strap' ? w*.3 : w*.06, c0: L.foot ? shade(L.foot, L.light) : c, c1: c, flat: 1, gloss: gl}); return }
    var lob = LOBED[L.shape]
    for (var side of [-1, 1]){
      var memo = new Map(), vt = (u, v) => { var k = Math.round(u*4096)*8192 + Math.round(v*4096), q = memo.get(k); if (!q) memo.set(k, q = [pos(u, v*w*side), nor(u, side, v*w*side), c, b, u, v*2*side, gl, ve]); return q }
      var fine = (a, b, d, k) => { if (!k) return tri(vt(...a), vt(...b), vt(...d)); var m1 = [(a[0] + b[0])/2, (a[1] + b[1])/2], m2 = [(b[0] + d[0])/2, (b[1] + d[1])/2], m3 = [(d[0] + a[0])/2, (d[1] + a[1])/2]; fine(a, m1, m3, k - 1); fine(m1, b, m2, k - 1); fine(m3, m2, d, k - 1); fine(m1, m2, m3, k - 1) }
      if (lob){ for (var i = 1; i < lob.length; i++) fine([.42, 0], lob[i - 1], lob[i], ro ? 2 : 0) }
      else { var sh = Array.isArray(L.shape) ? L.shape : SHAPE[L.shape || 'oval'], n = sh.length - 1; for (i = 1; i <= n; i++){ var p0 = [(i - 1)/n, 0], p1 = [(i - 1)/n, sh[i - 1]/2], q1 = [i/n, sh[i]/2], q0 = [i/n, 0]; fine(p0, p1, q1, ro ? 1 : 0); fine(p0, q1, q0, ro ? 1 : 0) } }
    }
  }
  m.ball = (o, r, color, light) => { var c = shade(color, light), P2 = (i, j) => { var a = i*Math.PI/4, e = (j/4 - .5)*Math.PI, n = [Math.cos(a)*Math.cos(e), Math.sin(a)*Math.cos(e), Math.sin(e)]; return [along(o, n, r), n, c, c, .5, 0, 0, 0] }; area += 3*r*r; if (lines) return m.stem([along(o, [0, 0, 1], -r*.8), along(o, [0, 0, 1], r*.8)], r, r*.8, color, light); for (var i = 0; i < 8; i++) for (var j = 0; j < 4; j++){ tri(P2(i, j), P2(i + 1, j), P2(i + 1, j + 1)); tri(P2(i, j), P2(i + 1, j + 1), P2(i, j + 1)) } }
  m.picture = (name, l, w) => { m.pic = {name, l, w: w || l}; area += l*(w || l)*.6 }
  P.make(m, R, q.K.colors, q.v)
  var o = {id, view: P.view || 'flat', area, bend: P.bend || [0, 0], thru: P.thru == null ? .25 : P.thru, px: P.px || 0, warp: P.warp || 0, low: P.low ? 1 : 0, sky: P.sky || 0, from: P.from || 0, cards: P.cards || (P.view == 'round' || P.view == 'ball' ? 3 : 1)}
  var mc = [0, 0, 0], ma = 1e-9, sum = (c, a) => { ma += a; for (var j = 0; j < 3; j++) mc[j] += c[j]*a }; for (var s of S) sum(mix(s.c0, s.c1, .5), dist(s.a, s.c)*(s.r0 + s.r1)); for (var i = 0; i < T.length; i += 48) sum(T.slice(i + 6, i + 9), Math.hypot(...cross([0, 1, 2].map(j => T[i + 16 + j] - T[i + j]), [0, 1, 2].map(j => T[i + 32 + j] - T[i + j])))); o.mean = mc.map(x => Math.max(.004, x/ma))
  // the cards it is seen on: directions along and up the picture, towards the eye, and where on the x axis they stand
  o.face = lines ? [] : [[[1, 0, 0], [0, 1, 0], [0, 0, 1], 0], [[1, 0, 0], [0, 0, 1], [0, -1, 0], 0], [[0, 1, 0], [0, 0, 1], [1, 0, 0], P.view == 'round' ? .5 : 0]].slice(0, o.cards)
  if (lines){ S.sort((a, b) => dist(b.a, b.c)*(b.r0 + b.r1) - dist(a.a, a.c)*(a.r0 + a.r1)); S.length = Math.min(S.length, 64); var F = new Float32Array(S.length*16), pk = c => (Math.round(clamp(Math.pow(c[0], 1/2.2), 0, 1)*255) << 16) + (Math.round(clamp(Math.pow(c[1], 1/2.2), 0, 1)*255) << 8) + Math.round(clamp(Math.pow(c[2], 1/2.2), 0, 1)*255); S.forEach((s, i) => F.set([...s.a, s.r0, ...s.b, s.r1, ...s.c, s.flat, pk(s.c0), pk(s.c1), s.gloss, 0], i*16)); o.strips = F; o.len = S.reduce((a, s) => Math.max(a, Math.hypot(...s.c)), .01); var far = model(id, o.len/430); o.tris = far.tris; o.box = far.box; o.face = far.face; o.cards = 1 }
  else if (m.pic){ o.pic = m.pic; o.box = [[0, m.pic.l, m.pic.w/2]]; o.len = Math.max(m.pic.l, m.pic.w) }
  else {
    o.tris = new Float32Array(T); o.box = o.face.map(([u, v]) => { var x0 = 1e9, x1 = -1e9, w = 0; for (var i = 0; i < T.length; i += 16){ var a = T[i]*u[0] + T[i + 1]*u[1] + T[i + 2]*u[2], b = Math.abs(T[i]*v[0] + T[i + 1]*v[1] + T[i + 2]*v[2]); if (a < x0) x0 = a; if (a > x1) x1 = a; if (b > w) w = b } var e = .02*Math.max(x1 - x0, 2*w); return [x0 - e, x1 + e, w + e] })
    o.len = Math.max(o.box[0][1] - o.box[0][0], 2*o.box[0][2]); if (P.view == 'round' && o.face[2]) o.face[2][3] = o.box[0][1]*.55
  }
  return o
}
var MODEL = new Map(), modelOf = id => { var o = MODEL.get(id); if (!o) MODEL.set(id, o = model(id)); return o }

// ------------------------------------------------------------------ outlines: clipped shapes, or the usual roundish one
// half width as a share of r, and the height, from the bottom up
function profile(p){
  var h = p.h, b = p.base || 0, H = h - b, c = p.clip, P = [], n = 28, el = (a, k) => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), k)), 1/k)
  if (Array.isArray(c)){ var m = Math.max(...c.map(q => q[0])); P = c.map(q => [q[0]/m, q[1]]); if (P[0][0] > .02) P.unshift([0, P[0][1]]); if (P[P.length - 1][0] > .02) P.push([0, P[P.length - 1][1]]); return P }
  if (c == 'ball') for (var i = 0; i <= n; i++){ var a = -Math.cos(i/n*Math.PI); P.push([el(a, 2.15), b + H*(a + 1)/2]) }
  else if (c == 'dome'){ P.push([0, b + H*.05], [.5, b + H*.025], [.82, b]); for (i = 0; i <= n; i++){ a = i/n*Math.PI/2; P.push([(i < 3 ? .93 + .035*i : 1)*Math.pow(Math.cos(a), .74), b + H*(.10 + .90*Math.pow(Math.sin(a), .86))]) } }
  else if (c == 'mound'){ P.push([0, b], [.9, b]); for (i = 0; i <= n; i++){ a = i/n*Math.PI/2; P.push([Math.pow(Math.cos(a), .8)*(1 - .07*Math.pow(1 - i/n, 6)), b + H*Math.pow(Math.sin(a), .85)]) } }
  else if (c == 'box' || c == 'flat') P.push([0, b], [.93, b], [.985, b + H*.08], [1, b + H*.3], [1, h - Math.min(.35, H*.2)], [.985, h - Math.min(.14, H*.08)], [.94, h - .03], [.85, h], [0, h])
  else if (c == 'cone') P.push([0, b], [.75, b], [.95, b + H*.05], [1, b + H*.12], [.90, b + H*.3], [.66, b + H*.55], [.38, b + H*.78], [.16, b + H*.93], [.05, h], [0, h])
  else if (c == 'column') P.push([0, b], [.85, b], [1, b + H*.08], [1, b + H*.6], [.92, b + H*.8], [.7, b + H*.92], [.4, b + H*.98], [0, h])
  else { P.push([0, b], [.35, b]); for (i = 0; i <= n; i++){ a = i/n; P.push([.42 + .58*Math.pow(Math.sin(Math.min(1, a/.58)*Math.PI/2), .8) - (a > .58 ? Math.pow((a - .58)/.42, 2.4) : 0)*1, b + H*(.04 + .96*a)]) } P = P.map(q => [Math.max(0, q[0]), q[1]]) }
  return P
}
function outline(p, nz){
  var P = profile(p), box = p.clip == 'box', E = box ? 7 : 2.05, W = p.w || p.r, cb = Math.cos((p.bearing || 0)*D), sb = Math.sin((p.bearing || 0)*D), crisp = p.crisp == null ? (p.clip ? .7 : 0) : p.crisp
  // the shape seen from above, points evenly spaced round it
  var plan = [], L = [0], N = 128; for (var i = 0; i <= 720; i++){ var a = i/360*Math.PI, x = Math.cos(a), y = Math.sin(a), q = [Math.sign(x)*Math.pow(Math.abs(x), 2/E)*p.r, Math.sign(y)*Math.pow(Math.abs(y), 2/E)*W]; plan.push(q); if (i) L.push(L[i - 1] + Math.hypot(q[0] - plan[i - 1][0], q[1] - plan[i - 1][1])) }
  var per = L[720], j = 0, ring = []; for (i = 0; i < N; i++){ while (L[j + 1] < per*i/N) j++; var k = (per*i/N - L[j])/(L[j + 1] - L[j] || 1); ring.push([plan[j][0] + (plan[j + 1][0] - plan[j][0])*k, plan[j][1] + (plan[j + 1][1] - plan[j][1])*k]) }
  var seg = [], A = 0, R0 = Math.min(p.r, W); for (i = 1; i < P.length; i++){ var dr = (P[i][0] - P[i - 1][0])*R0, dz = P[i][1] - P[i - 1][1], l = Math.hypot(dr, dz); A += l*per*(P[i][0] + P[i - 1][0])/2; seg.push({A, i, dr, dz, l}) }
  var at = r => { for (var i = 1; i < P.length; i++) if (r <= P[i][1]) return P[i - 1][0] + (P[i][0] - P[i - 1][0])*(r - P[i - 1][1])/(P[i][1] - P[i - 1][1] || 1); return 0 }
  var rough = Math.min(.6, .10*R0)*(p.clip ? .35 : 1), loose = (1 - crisp)*Math.min(.45, .16*R0)
  var O = {area: A, r: R0, top: p.h, base: p.base || 0}
  // one point of the surface: a of its area (0..1, from the bottom up), t round it (0..1)
  O.at = (a, t, inside) => {
    a *= A; for (var i = 0; i < seg.length - 1 && seg[i].A < a; i++); var s = seg[i], a0 = i ? seg[i - 1].A : 0, k = (a - a0)/(s.A - a0 || 1), r0 = P[s.i - 1][0], r1 = P[s.i][0], kk = Math.abs(r1 - r0) < 1e-4 ? k : (Math.sqrt(r0*r0 + (r1*r1 - r0*r0)*k) - r0)/(r1 - r0), r = r0 + (r1 - r0)*kk, z = P[s.i - 1][1] + s.dz*kk
    var u = (t - Math.floor(t))*N, j = Math.floor(u), f = u - j, p0 = ring[j%N], p1 = ring[(j + 1)%N], x = p0[0] + (p1[0] - p0[0])*f, y = p0[1] + (p1[1] - p0[1])*f, tx = p1[0] - p0[0], ty = p1[1] - p0[1], tl = Math.hypot(tx, ty) || 1, nn = unit([ty/tl*s.dz, -tx/tl*s.dz, -s.dr])
    var X = x*r, Y = y*r, d = rough*nz(X*.9 + 7, Y*.9, z*.9) + rough*.5*nz(X*2.3, Y*2.3 + 5, z*2.3) + loose*Math.max(-.2, nz(X*4.5, Y*4.5, z*4.5 + 3)) - (inside || 0)
    var q = [X + nn[0]*d, Y + nn[1]*d, Math.max((p.base || 0)*.98 + .02, z + nn[2]*d)]
    return {at: [q[0]*cb + q[1]*sb, -q[0]*sb + q[1]*cb, q[2]], out: [nn[0]*cb + nn[1]*sb, -nn[0]*sb + nn[1]*cb, nn[2]]}
  }
  O.inside = (x, y, z) => { var u = Math.abs(x*cb - y*sb), v = Math.abs(x*sb + y*cb), r = Math.pow(Math.pow(u/p.r, E) + Math.pow(v/W, E), 1/E); if (z < P[0][1] || z > P[P.length - 1][1]) return -Math.max(P[0][1] - z, z - P[P.length - 1][1], .01); return Math.min((at(z) - r)*R0, (P[P.length - 1][1] - z)*1.2, (z - P[0][1])*1.2 + (p.base ? 0 : 1)) }
  return O
}

// ------------------------------------------------------------------ growing one plant
function quat(X, Z){ var Y = cross(Z, X), t = X[0] + Y[1] + Z[2], s; if (t > 0){ s = Math.sqrt(t + 1)*2; return [(Y[2] - Z[1])/s, (Z[0] - X[2])/s, (X[1] - Y[0])/s, s/4] } if (X[0] > Y[1] && X[0] > Z[2]){ s = Math.sqrt(1 + X[0] - Y[1] - Z[2])*2; return [s/4, (Y[0] + X[1])/s, (Z[0] + X[2])/s, (Y[2] - Z[1])/s] } if (Y[1] > Z[2]){ s = Math.sqrt(1 + Y[1] - X[0] - Z[2])*2; return [(Y[0] + X[1])/s, s/4, (Z[1] + Y[2])/s, (Z[0] - X[2])/s] } s = Math.sqrt(1 + Z[2] - X[0] - Y[1])*2; return [(Z[0] + X[2])/s, (Z[1] + Y[2])/s, s/4, (X[1] - Y[0])/s] }
function grower(p, K, R){
  var g = {cards: [], lines: [], chains: []}, nz = noise(p.seed), dye = {}, out
  g.noise = nz; g.toward = toward; g.unit = unit; g.turn = turn; g.along3 = along; g.heading = heading; g.sides = sides; g.mix = mix; g.phone = ENV.phone; g.p = p; g.as = (k, q) => { K = k; p = q }
  // the plant's own colours against those its pictures were made with (or the mean of the model, where the kind names none)
  var tone = (name, l, M) => { var own = p.colors && (p.colors[name] || name == 'twig' && p.colors.stem), std = K.colors[name]; if (!std && !own) return [1, 1, 1]; var base = std ? shade(std, .5) : M.mean, c = shade(own || std, l == null ? .5 : l), k = own ? raise(own, std || base) : 1; return [c[0]*k/base[0], c[1]*k/base[1], c[2]*k/base[2]] }
  g.put = (part, at, dir, o) => {
    o = o || {}; var e = K.parts[part]; if (!e) throw Error(K.name + ' has no part ' + part); var id = e.first + (o.v == null ? Math.floor(R()*e.n) : o.v%e.n), M = modelOf(id), X = unit(dir), up = o.up || [0, 0, 1], Y = cross(up, X), l = Math.hypot(Y[0], Y[1], Y[2]); if (l < .02){ Y = turn(sides(X)[0], X, R()*6.28); l = 1 } Y = [Y[0]/l, Y[1]/l, Y[2]/l]; var Z = cross(X, Y)
    var t = tone(e.def.dye || DYE[part] || (K.colors.leaf ? 'leaf' : K.colors.stem ? 'stem' : 'bark'), o.light, M); if (o.tint) t = [t[0]*o.tint[0], t[1]*o.tint[1], t[2]*o.tint[2]]; if (p.dead && R() < p.dead || o.dead){ var gr = (t[0] + t[1] + t[2])/3; t = [gr*2.1, gr*1.35, gr*.75] }
    var q = {id, at, size: o.size || 1, t, rnd: R(), area: M.area*(o.size || 1)**2, len: M.len*(o.size || 1), mid: along(at, X, (M.box[0][0] + M.box[0][1])/2*(o.size || 1)), X}
    if (M.view == 'lines'){ q.q = quat(X, Z); g.lines.push(q); return }
    for (var i = 0; i < M.cards; i++){ var [fu, fv, fn, off] = M.face[i], w = v => [0, 1, 2].map(j => X[j]*v[0] + Y[j]*v[1] + Z[j]*v[2]), c = Object.assign({}, q, {card: i, area: q.area/M.cards, q: quat(w(fu), w(fn))}); if (off) c.at = along(at, X, off*q.size); g.cards.push(c) }
  }
  // a stem as a list of points; what leaves another begins inside it
  g.wood = (pts, r, o) => { o = o || {}; r = r.length == pts.length ? r.slice() : pts.map((_, i) => r[0] + (r[r.length - 1] - r[0])*Math.pow(i/(pts.length - 1), .8)); var c = {pts: pts.map(q => q.slice()), r, o}; g.chains.push(c); return c }
  g.skeleton = (s, o) => {
    var n = s.parent.length, X = s.x, r = s.r, kid = new Int32Array(n).fill(-1), P = i => [X[i*3], X[i*3 + 1], X[i*3 + 2]]; for (var i = n - 1; i > 0; i--){ var q = s.parent[i]; if (kid[q] < 0 || r[i] > r[kid[q]]) kid[q] = i }
    for (i = 0; i < n; i++){ if (i && kid[s.parent[i]] == i) continue; var pts = [], rr = [], c = i; if (i){ pts.push(P(s.parent[i])); rr.push(Math.min(r[s.parent[i]], r[i]*1.15)) } for (; c >= 0; c = kid[c]){ pts.push(P(c)); rr.push(r[c]) } if (pts.length > 1) g.chains.push({pts, r: rr, o: Object.assign({}, o, {foot: i == 0, side: i && r[s.parent[i]]}), parts: null}) }
  }
  g.path = (at, dir, len, o) => { o = o || {}; var n = o.n || Math.max(3, Math.min(14, Math.round(len/(o.step || .5)))), d = unit(dir), q = at, P = [q], st = len/n; for (var i = 0; i < n; i++){ var k = o.wild == null ? .18 : o.wild; d = unit([d[0] + (R() - .5)*k*2, d[1] + (R() - .5)*k*2, d[2] + (R() - .5)*k*2 + (o.rise || 0)*st - (o.sag || 0)*st*i/n]); q = along(q, d, st); P.push(q) } return P }
  g.along = (pts, part, every, o) => {
    o = o || {}; var L = 0, seg = []; for (var i = 1; i < pts.length; i++){ var l = dist(pts[i], pts[i - 1]); seg.push([L, l]); L += l } var a0 = R()*6.28, n = 0, a = (o.angle == null ? 50 : o.angle)*D
    for (var s = (o.from || 0)*L + every*R(); s < (o.to == null ? 1 : o.to)*L; s += every*(.75 + .5*R())){ for (i = 0; i < seg.length - 1 && seg[i][0] + seg[i][1] < s; i++); var k = (s - seg[i][0])/seg[i][1], at = mix(pts[i], pts[i + 1], k), d = unit([0, 1, 2].map(j => pts[i + 1][j] - pts[i][j])), [u, v] = sides(d), hands = o.pairs ? 2 : 1
      for (var h = 0; h < hands; h++){ var b = o.ranks ? (n%2 ? Math.PI : 0) + (R() - .5)*.5 : a0 + (o.pairs ? n*Math.PI/2 + h*Math.PI : n*2.39996) + (R() - .5)*.4, e = [0, 1, 2].map(j => u[j]*Math.cos(b) + v[j]*Math.sin(b)), f = [0, 1, 2].map(j => d[j]*Math.cos(a) + e[j]*Math.sin(a)); g.put(part, at, f, Object.assign({}, o, {size: (o.size || 1)*(.75 + .5*R()), up: o.up || [0, 1, 2].map(j => d[j]*Math.sin(a) - e[j]*Math.cos(a))})) } n++ }
  }
  var O = () => out || (out = outline(p, nz)); g.outline = O
  g.inside = (x, y, z) => O().inside(x, y, z)
  g.skin = (every, inside) => { var o = O(), n = Math.round(o.area/(every*every)*(p.density || 1)*(ENV.phone ? .6 : 1)), L = [], t0 = R(); for (var i = 0; i < n; i++){ var q = o.at((i + R())/n, t0 + i*.6180339887 + (R() - .5)*.3/Math.sqrt(n), (inside || 0)*(.75 + .5*R())); if (p.gaps && p.gaps.some(([b, z, s]) => { var d = heading(b, 0), k = Math.hypot(q.at[0], q.at[1]) || 1; return Math.acos(clamp((q.at[0]*d[0] + q.at[1]*d[1])/k, -1, 1))*k < s && Math.abs(q.at[2] - z) < s && R() < .9 })) continue; L.push(q) } return L }
  // the dark heart of a dense plant, so many feet below its outline: nothing shows through it, and what lies behind it costs nothing
  g.core = (inside, color) => { g.heart = {inside, color} }
  g.fill = n => { var L = [], W = Math.max(p.r, p.w || 0), b = p.base || 0; for (var i = 0; i < n*40 && L.length < n; i++){ var q = [(R()*2 - 1)*W, (R()*2 - 1)*W, b + R()*(p.h - b)]; if (O().inside(...q) > 0) L.push(q) } return L }
  g.trim = pts => { for (var i = 1; i < pts.length; i++) if (O().inside(...pts[i]) < 0) return pts.slice(0, Math.max(2, i)); return pts }
  g.stems = (n, o) => { o = o || {}; var list = Array.isArray(n) ? n : null, m = list ? list.length : n, L = [], h = o.h || p.h*.75, a0 = R()*360; for (var i = 0; i < m; i++){ var s = list ? list[i] : null, b = s && s[3] != null ? s[3] : a0 + i*137.5 + (R() - .5)*40, up = s && s[4] != null ? 90 - s[4] : (o.up == null ? 65 : o.up) + (R() - .5)*20, f = s ? [s[0], s[1], -.15] : [Math.sin(b*D)*(o.spread || .1)*R(), Math.cos(b*D)*(o.spread || .1)*R(), -.1], P = g.path(f, heading(b, up), h*(.8 + .4*R())/Math.max(.5, Math.sin(up*D)), Object.assign({n: 7, rise: .12, wild: .14}, o)); if (p.clip) P = P.concat().slice(0, Math.max(3, P.findIndex(q => q[2] > (p.base || 0) + .15*p.h && g.outline().inside(q[0], q[1], q[2]) < .12) + 1 || P.length)); if (s && s[2]) P.d = s[2]; L.push(P) } return L }
  return g
}

// how much of an overcast sky each piece sees between the others of its plant: leaf area on a grid of cells, thinned out along 16 directions
var DIRS = [...Array(16)].map((_, i) => { var z = .06 + .92*(i + .5)/16, a = i*2.399963, r = Math.sqrt(1 - z*z); return {d: [r*Math.cos(a), r*Math.sin(a), z], w: (1 + 2*z)/3} }), DW = DIRS.reduce((a, q) => a + q.w, 0), DM = [0, 1, 2].map(c => DIRS.reduce((a, q) => a + q.w*q.d[c], 0)/DW)
function inner(pieces, wood, K){
  if (!pieces.length) return () => [0, 0, 0, 1]
  var lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (var q of pieces) for (var c = 0; c < 3; c++){ lo[c] = Math.min(lo[c], q.at[c], q.mid[c]); hi[c] = Math.max(hi[c], q.at[c], q.mid[c]) }
  var s = Math.max(.12, Math.cbrt((hi[0] - lo[0] + .3)*(hi[1] - lo[1] + .3)*(hi[2] - lo[2] + .3)/(K.cells || 5000))); lo = lo.map(x => x - s*.6); var n = [0, 1, 2].map(c => Math.ceil((hi[c] - lo[c])/s) + 1), nx = n[0], ny = n[1], nzz = n[2], A = new Float32Array(nx*ny*nzz), k = (K.thick == null ? .55 : K.thick)/(s*s*s)
  for (q of pieces) for (var part of q.len > s*1.5 ? [-.25, .25] : [0]){ var x = (q.mid[0] + part*q.len*q.X[0] - lo[0])/s - .5, y = (q.mid[1] + part*q.len*q.X[1] - lo[1])/s - .5, z = (q.mid[2] + part*q.len*q.X[2] - lo[2])/s - .5, i = Math.floor(x), j = Math.floor(y), l = Math.floor(z); x -= i; y -= j; z -= l; for (c = 0; c < 8; c++){ var a = i + (c & 1), b = j + (c >> 1 & 1), d = l + (c >> 2); if (a < 0 || b < 0 || d < 0 || a >= nx || b >= ny || d >= nzz) continue; A[(d*ny + b)*nx + a] += q.area*(part ? .5 : 1)*(c & 1 ? x : 1 - x)*(c & 2 ? y : 1 - y)*(c & 4 ? z : 1 - z) } }
  var B = new Float32Array(A.length*4); for (l = 0; l < nzz; l++) for (j = 0; j < ny; j++) for (i = 0; i < nx; i++){
    var m = [0, 0, 0, 0]; for (var {d: e, w} of DIRS){ var t = A[(l*ny + j)*nx + i]*k*s*.35; x = i + .5; y = j + .5; z = l + .5; var e0 = e[0], e1 = e[1], e2 = e[2], ks = k*s; for (;;){ x += e0; y += e1; z += e2; if (x < 0 || y < 0 || x >= nx || y >= ny || z >= nzz) break; t += A[((z|0)*ny + (y|0))*nx + (x|0)]*ks; if (t > 5) break } t = Math.exp(-t)*w/DW; m[0] += t*e[0]; m[1] += t*e[1]; m[2] += t*e[2]; m[3] += t }
    B.set([m[0] - m[3]*DM[0], m[1] - m[3]*DM[1], m[2] - m[3]*DM[2], m[3]], ((l*ny + j)*nx + i)*4) }
  return p => { var x = clamp((p[0] - lo[0])/s - .5, 0, nx - 1.001), y = clamp((p[1] - lo[1])/s - .5, 0, ny - 1.001), z = clamp((p[2] - lo[2])/s - .5, 0, nzz - 1.001), i = x|0, j = y|0, l = z|0, o = [0, 0, 0, 0]; x -= i; y -= j; z -= l; for (var c = 0; c < 8; c++){ var w = (c & 1 ? x : 1 - x)*(c & 2 ? y : 1 - y)*(c & 4 ? z : 1 - z), b = (Math.min(nzz - 1, l + (c >> 2))*ny + Math.min(ny - 1, j + (c >> 1 & 1)))*nx + Math.min(nx - 1, i + (c & 1)); for (var a = 0; a < 4; a++) o[a] += B[b*4 + a]*w } return o }
}

// ------------------------------------------------------------------ wood: chains of points -> tubes with bark, and curved strips for the thin
// the bark lies on a tube as a pattern that repeats a whole number of times round it, about every 3 ft on a trunk, and gets finer as the limb gets thinner
var TUBE = .085          // feet of radius from which wood is a tube
function smooth(pts, r, far){      // points close enough together for the bends to be round
  var P = [], n = pts.length; for (var i = 0; i < n - 1; i++){
    var a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n - 1, i + 2)], l = dist(b, c), k = Math.max(1, Math.min(6, Math.round(l/Math.max(.42, r[i]*1.8)))); for (var j = 0; j < k; j++){ var t = j/k, t2 = t*t, t3 = t2*t; P.push([[0, 1, 2].map(c2 => .5*(2*b[c2] + (c[c2] - a[c2])*t + (2*a[c2] - 5*b[c2] + 4*c[c2] - d[c2])*t2 + (3*b[c2] - a[c2] - 3*c[c2] + d[c2])*t3)), r[i] + (r[i + 1] - r[i])*t]) } }
  P.push([pts[n - 1], r[n - 1]]); return P
}
function timber(chains, p, K, R, sky){
  var V = [], I = [], IS = [], rib = [], limb = [], nv = 0, nz = noise(p.seed + 5)
  for (var ch of chains){
    var pts = ch.pts, rs = ch.r, N = pts.length, m = 0; while (m < N && rs[m] >= TUBE) m++
    if (m >= 2){
      var P = smooth(pts.slice(0, Math.min(N, m + 1)), rs.slice(0, Math.min(N, m + 1))), r0 = P[0][1], ns = r0 > .9 ? 28 : r0 > .5 ? 20 : r0 > .25 ? 12 : r0 > .14 ? 8 : 7, ux = null, v = 0, foot = ch.o.foot, round = Math.max(1, Math.round(r0*6.28318/3)), flare = (p.flare || 1.6)*(p.d || 1)*.5, cs = P.map(q => sky(q[0])), M = P.length
      for (var j = 0; j < M; j++){
        var o = P[j][0], r = P[j][1], d = unit([0, 1, 2].map(c => P[Math.min(M - 1, j + 1)][0][c] - P[Math.max(0, j - 1)][0][c])); if (!ux) ux = sides(d)[0]; var k = dot(ux, d); ux = unit([ux[0] - k*d[0], ux[1] - k*d[1], ux[2] - k*d[2]]); var w = cross(d, ux); if (j) v += dist(P[j][0], P[j - 1][0])*round/6.28318/r
        // where a branch leaves: a collar that widens into the wood it comes from
        if (ch.o.side && j < 4) r = Math.max(r, Math.min(ch.o.side*.92, r*[1.55, 1.3, 1.12, 1.03][Math.min(3, Math.round(j*dist(P[0][0], P[1][0])/Math.max(.12, r0*.7)))]))
        for (var s = 0; s <= ns; s++){
          var an = s/ns*6.28318, ca = Math.cos(an), sa = Math.sin(an), nx = [0, 1, 2].map(c => ux[c]*ca + w[c]*sa), rr = r
          if (r > .2){ rr *= 1 + .05*nz(nx[0]*1.4 + o[0]*.5, nx[1]*1.4 + o[1]*.5, o[2]*.7) + .025*nz(nx[0]*3.2, nx[1]*3.2 + 9, o[2]*1.6); if (foot && o[2] < 3*r){ var f = Math.pow(1 - clamp(o[2]/(2.6*r0), 0, 1), 2.4), lobes = .5 + .5*Math.max(-.7, nz(Math.cos(an)*1.9 + 3, Math.sin(an)*1.9, 1.5 + p.seed%9)*1.7); rr += (flare - r0)*f*Math.max(0, lobes) + .10*r0*f } }
          var c2 = Math.min(127, Math.round(clamp(cs[j][3], 0, 1)*127)); V.push([o[0] + nx[0]*rr, o[1] + nx[1]*rr, o[2] + nx[2]*rr, r, nx, c2, s/ns*round, v]); nv++
          if (j && s){ var a = nv - 1, b = nv - 2, c = a - ns - 1, e = b - ns - 1; (r > .3 ? I : IS).push(a, b, c, b, e, c) }
        }
      }
    } else m = 0
    // the thin rest: a bent strip from point to point, two at a time where it is straight enough; the limbs as well, for trees further off
    var ta = i => unit([0, 1, 2].map(c => pts[Math.min(N - 1, i + 1)][c] - pts[Math.max(0, i - 1)][c]))
    for (j = 0; j < Math.min(m, N - 1); j++) if (rs[j + 1] <= .3) limb.push({a: pts[j], b: pts[j + 1], ra: rs[j], rb: rs[j + 1], ta: ta(j), tb: ta(j + 1), sa: sky(pts[j])[3], sb: sky(pts[j + 1])[3]})
    for (j = Math.min(m, N - 1); j < N - 1; j += step){ var step = j + 2 < N && rs[j] < .02 && dot(ta(j), ta(j + 2)) > .86 ? 2 : 1, e = j + step; rib.push({a: pts[j], b: pts[e], ra: rs[j], rb: rs[e], ta: ta(j), tb: ta(e), sa: sky(pts[j])[3], sb: sky(pts[e])[3]}) }
  }
  return {V, I, IS, rib, limb}
}
function heart(g, w, sky){
  var O = g.outline(), N = 26, M = 12, nv = w.V.length, d = g.heart.inside, I = [], H = O.top - O.base, zc = O.base + H*.42, s = Math.max(.25, 1 - d/O.r), sz = Math.max(.4, 1 - d/H*1.6 - (g.p.clip == 'cone' ? .16 : 0))
  for (var j = 0; j <= M; j++) for (var i = 0; i <= N; i++){ var q = O.at(clamp(j/M, .001, .999), i/N, 0), e = [q.at[0]*s, q.at[1]*s, zc + (q.at[2] - zc)*sz], c = sky(e)[3]; w.V.push([...e, 0, q.out, Math.round(clamp(c, 0, 1)*127), 0, 0]); if (i && j){ var a = nv + j*(N + 1) + i; I.push(a, a - 1, a - N - 1, a - 1, a - N - 2, a - N - 1) } }
  w.I = I.concat(w.I)
}

// ------------------------------------------------------------------ one plant, packed
function grow(p, have){
  var K = KINDS[p.kind]; if (!K) throw Error('no kind ' + p.kind); var q = Object.assign({}, K.defaults); for (var k of ['h', 'r', 'clip', 'crisp', 'base', 'd', 'density']) if (K[k] != null) q[k] = K[k]; for (k in p) if (p[k] != null) q[k] = p[k]
  if (p.h && !p.r && K.h && K.r) q.r = K.r*p.h/K.h; q.seed = p.seed || 1; q.colors = p.colors || {}
  var R = rng(q.seed*7919 + hash(p.kind)), g = grower(q, K, R); K.grow(q, g, R)
  return pack(g, q, K, R, have)
}
function pack(g, p, K, R, have){
  var sky = g.flat ? () => [0, 0, 0, 1] : inner(g.cards.concat(g.lines), null, K), w = timber(g.chains, p, K, R, sky), ext = 1; if (g.heart) heart(g, w, sky); for (var a of [g.cards, g.lines]) for (var q of a) for (var c = 0; c < 3; c++) ext = Math.max(ext, Math.abs(q.at[c])); for (q of w.rib) for (c = 0; c < 3; c++) ext = Math.max(ext, Math.abs(q.a[c]), Math.abs(q.b[c])); for (q of w.V) for (c = 0; c < 3; c++) ext = Math.max(ext, Math.abs(q[c]))
  var S = ext/32700, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], see = (q, r) => { for (var c = 0; c < 3; c++){ if (q[c] - r < lo[c]) lo[c] = q[c] - r; if (q[c] + r > hi[c]) hi[c] = q[c] + r } }
  var by = x => clamp(Math.round(x), 0, 255), sb = x => clamp(Math.round(x), -127, 127), used = new Set(), sh = L => { for (var i = L.length - 1; i > 0; i--){ var j = Math.floor(R()*(i + 1)), e = L[i]; L[i] = L[j]; L[j] = e } return L }
  // near plants are drawn clump by clump: up to 16 lots of neighbours [first, how many, middle, radius, sizes at each eighth], put in order by ord; behind them that share of all once more, for the view from afar
  var lots = (L, at, len, ord, more) => {
    ord(L); if (g.flat || L.length < 480) return {L, T: null}
    var out = [], cut = (A, n) => { if (n < 2) return out.push(ord(A)); var s = [0, 1, 2].map(c => { var a = 1e9, b = -1e9; for (var q of A){ var v = at(q)[c]; if (v < a) a = v; if (v > b) b = v } return b - a }), c = s.indexOf(Math.max(...s)), h = A.length >> 1, m = Float64Array.from(A, q => at(q)[c]).sort()[h], lo = [], hi = []; for (q of A){ v = at(q)[c]; (v < m || v == m && lo.length < h ? lo : hi).push(q) } cut(lo, n/2); cut(hi, n/2) }
    var far = L.slice(0, Math.ceil(L.length*more)); cut(L.slice(), 16); out.push(far); var T = new Float32Array(out.length*14), first = 0
    out.forEach((A, i) => { var m = [0, 1, 2].map(c => A.reduce((s, q) => s + at(q)[c], 0)/A.length), r = 0; for (var q of A) r = Math.max(r, dist(at(q), m) + len(q)); T.set([first, A.length, ...m, r, ...[1, 2, 3, 4, 5, 6, 7, 8].map(k => A[Math.min(A.length - 1, Math.round(A.length*k/8))].ra || 0)], i*14); first += A.length })
    return {L: [].concat(...out), T}
  }
  // a piece: where and how big | which way | which, a random number | the sky it sees: tilt and amount | its tint
  var bits = L => { var B = new ArrayBuffer(L.length*24), I = new Int16Array(B), U = new Uint8Array(B), Y = new Int8Array(B); L.forEach((q, i) => { var o = i*24, l = sky(q.mid), id = q.id*4 + (q.card || 0); used.add(q.id); see(q.at, q.len); I[i*12] = Math.round(q.at[0]/S); I[i*12 + 1] = Math.round(q.at[1]/S); I[i*12 + 2] = Math.round(q.at[2]/S); I[i*12 + 3] = clamp(Math.round(q.size*2048), 1, 32767); for (var c = 0; c < 4; c++) Y[o + 8 + c] = sb(q.q[c]*127); U[o + 12] = id & 255; U[o + 13] = id >> 8 & 255; U[o + 14] = id >> 16; U[o + 15] = q.rnd*255; for (c = 0; c < 3; c++) Y[o + 16 + c] = sb(l[c]*254); Y[o + 19] = sb(l[3]*127); for (c = 0; c < 3; c++) U[o + 20 + c] = by(Math.sqrt(q.t[c])*127.5); U[o + 23] = 0 }); return B }
  var A = lots(g.cards, q => q.at, q => q.len, sh, .5), L = lots(g.lines, q => q.at, q => q.len, sh, .5), mean = L => L.length ? L.reduce((a, q) => a + q.len, 0)/L.length : 0
  var o = {S, cards: bits(A.L), lines: bits(L.L), nCard: g.cards.length, nLine: g.lines.length, cardLots: A.T, lineLots: L.T, cardLen: mean(g.cards), lineLen: mean(g.lines)}
  // thick strips first; the thin ones thickest first, those too thin to see are left out
  var big = (a, b) => b.ra - a.ra; w.rib.sort(big); var cut = w.rib.findIndex(e => e.ra < .03); if (cut < 0) cut = w.rib.length; var H = lots(w.rib.slice(cut), e => e.a, e => dist(e.a, e.b), L => L.sort(big), 1); A = w.rib.slice(0, cut).concat(H.L); o.limbAt = A.length; o.nLimb = w.limb.length; A = A.concat(w.limb); var B = new ArrayBuffer(A.length*24), I = new Int16Array(B), Y = new Int8Array(B), W = new Uint16Array(B)
  A.forEach((e, i) => { see(e.a, e.ra); see(e.b, e.rb); for (var c = 0; c < 3; c++){ I[i*12 + c] = Math.round(e.a[c]/S); I[i*12 + 4 + c] = Math.round(e.b[c]/S); Y[i*24 + 16 + c] = sb(e.ta[c]*127); Y[i*24 + 20 + c] = sb(e.tb[c]*127) } W[i*12 + 3] = clamp(Math.round(e.ra*16000), 1, 65535); W[i*12 + 7] = clamp(Math.round(e.rb*16000), 1, 65535); Y[i*24 + 19] = sb(e.sa*127); Y[i*24 + 23] = sb(e.sb*127) }); o.ribs = B; o.nRib = w.rib.length; o.nMid = cut; o.ribLots = H.T
  var n = w.V.length; if (n){ B = new ArrayBuffer(n*20); var F = new Float32Array(B); I = new Int16Array(B); Y = new Int8Array(B); W = new Uint16Array(B); w.V.forEach((q, i) => { see(q, 0); I[i*10] = Math.round(q[0]/S); I[i*10 + 1] = Math.round(q[1]/S); I[i*10 + 2] = Math.round(q[2]/S); W[i*10 + 3] = clamp(Math.round(q[3]*8000), 1, 65535); for (var c = 0; c < 3; c++) Y[i*20 + 8 + c] = sb(q[4][c]*127); Y[i*20 + 11] = q[5]; I[i*10 + 6] = Math.round(q[6]*512); F[i*5 + 4] = q[7] }); o.tubes = B; o.ix = n < 65536 ? new Uint16Array(w.I.concat(w.IS)) : new Uint32Array(w.I.concat(w.IS)); o.nTube = o.ix.length; o.nCast = w.I.length }
  if (lo[0] > hi[0]){ lo = [-.1, -.1, 0]; hi = [.1, .1, .1] } o.lo = lo; o.hi = hi
  var send = new Set(have || []); o.ids = [...used]; o.parts = o.ids.filter(id => !send.has(id)).map(modelOf)
  o.strips = 0; for (var id of used){ var M = modelOf(id); if (M.strips) o.strips = Math.max(o.strips, M.strips.length/16) }
  var kd = K.colors, c1 = shade(p.colors.bark || kd.bark || p.colors.stem || kd.stem || '#7d766a', .5), own = p.colors.twig || p.colors.stem, kt = kd.twig || kd.stem || kd.bark || '#5b4f49', c2 = shade(own || kt, .5).map(x => x*(own ? raise(own, kt) : 1)); o.bark = c1; o.twig = c2; o.limb = K.limb || .82*(p.colors.bark ? raise(p.colors.bark, kd.bark || kd.stem || '#7d766a') : 1); o.skin = Array.isArray(K.skin) ? K.skin[p.seed%K.skin.length] : K.skin; o.core = shade(g.heart && g.heart.color || p.colors.leaf || kd.leaf || '#2c3524', 0).map(x => x*.5); o.dense = g.heart ? 1 : K.full ? .5 : 0
  return o
}

// ------------------------------------------------------------------ ground: what stands and lies on it, made in square tiles
// LAND: the ground's meshes as the page draws them, their level triangles sorted into cells of 4 ft, so that every blade stands on what one sees
var LAND = new Map(), AREA = {}, FLOOR = {7: 'lawn', 11: 'soil', 14: 'leaves', 19: 'gravel'}, GN = noise(4711)
var floor = n => { n = n.replace(/^(grass|turf)/, 'lawn').replace(/^(dirt|earth)/, 'soil').replace(/^(leaf|litter)/, 'leaves'); return Object.keys(COVERS).find(k => n.startsWith(k)) || '' }
function land(d){
  if (!d.vb) return LAND.delete(d.land)
  var F = new Float32Array(d.vb), B = new Int8Array(d.vb), I = new Uint32Array(d.ib), T = [], lo = [1e9, 1e9], hi = [-1e9, -1e9], lim = (x, a) => clamp(x, [-1500, -1500][a], [1500, 4000][a]), what = [...Array(128)].map((_, t) => t < 32 ? FLOOR[t] || '' : floor(d.tex[t - 32] || ''))
  for (var i = 0; i < I.length; i += 3) if (Math.abs(B[I[i]*20 + 14]) > 50){ T.push(i); for (var k = 0; k < 3; k++) for (var c = 0; c < 2; c++){ var v = lim(F[I[i + k]*5 + c], c); if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v } }
  if (!T.length) return LAND.delete(d.land); var i0 = Math.floor(lo[0]/4), j0 = Math.floor(lo[1]/4), nx = Math.floor(hi[0]/4) - i0 + 1, ny = Math.floor(hi[1]/4) - j0 + 1, at = new Uint32Array(nx*ny + 1), list = null
  for (var pass = 0; pass < 2; pass++){ for (i of T){ var X = [0, 1, 2].map(k => F[I[i + k]*5]), Y = [0, 1, 2].map(k => F[I[i + k]*5 + 1]), a = clamp(Math.floor(Math.min(...X)/4) - i0, 0, nx - 1), b = clamp(Math.floor(Math.max(...X)/4) - i0, 0, nx - 1), e = clamp(Math.floor(Math.min(...Y)/4) - j0, 0, ny - 1), f = clamp(Math.floor(Math.max(...Y)/4) - j0, 0, ny - 1); for (var y = e; y <= f; y++) for (var x = a; x <= b; x++) if (pass) list[--at[y*nx + x]] = i; else at[y*nx + x]++ }
    if (!pass){ for (k = 0; k < nx*ny; k++) at[k + 1] += at[k]; list = new Uint32Array(at[nx*ny]) } }
  LAND.set(d.land, {F, B, I, at, list, i0, j0, nx, ny, what})
}
// the topmost level surface at a point: height, slope, which cover its material asks for ('' on walks and streets)
function under(x, y){
  var best = null; for (var G of LAND.values()){ var a = Math.floor(x/4) - G.i0, b = Math.floor(y/4) - G.j0; if (a < 0 || b < 0 || a >= G.nx || b >= G.ny) continue; var c = b*G.nx + a, F = G.F
    for (var k = G.at[c]; k < G.at[c + 1]; k++){ var i = G.list[k], p = G.I[i]*5, q = G.I[i + 1]*5, r = G.I[i + 2]*5, x0 = F[p], y0 = F[p + 1], ax = F[q] - x0, ay = F[q + 1] - y0, bx = F[r] - x0, by = F[r + 1] - y0, D2 = ax*by - ay*bx; if (Math.abs(D2) < 1e-7) continue; var u = ((x - x0)*by - (y - y0)*bx)/D2, v = (ax*(y - y0) - ay*(x - x0))/D2; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; var z = F[p + 2] + u*(F[q + 2] - F[p + 2]) + v*(F[r + 2] - F[p + 2]); if (!best || z > best.z){ var n = G.B, m = p*4; best = {z, up: [n[m + 12]/127, n[m + 13]/127, n[m + 14]/127], cover: G.what[n[m + 15] & 127]} } } }
  if (best && best.up[2] < 0) best.up = best.up.map(v => -v); return best
}
var inRing = (r, x, y) => { for (var o = false, i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y != r[j][1] > y && x < (r[j][0] - r[i][0])*(y - r[i][1])/(r[j][1] - r[i][1]) + r[i][0]) o = !o; return o }
var pick = (w, r) => { var s = 0, k; for (k in w) s += w[k]; r *= s; for (k in w) if ((r -= w[k]) <= 0) return k; return k }
function tile(d, have){
  var {l, x, y, s, o} = d, R = rng(hash(l + ',' + x + ',' + y)), g = grower({seed: 7, h: 1, r: s, colors: {}}, {name: 'ground', parts: {}, colors: {}}, R), q, i; g.flat = true
  var near = L => (L || []).filter(a => { if (!a.box){ var P = a.ring || a.line, w = 1 + (a.width || 0); a.box = [Math.min(...P.map(p => p[0])) - w, Math.min(...P.map(p => p[1])) - w, Math.max(...P.map(p => p[0])) + w, Math.max(...P.map(p => p[1])) + w] } return a.box[0] < x + s && a.box[1] < y + s && a.box[2] > x && a.box[3] > y })
  var beds = near(AREA.beds), lawns = near(AREA.lawns), base = Object.assign({green: .5, length: .2, clumps: .02, wear: .1, litter: .2, leaves: {maple: 1}}, AREA.lawn)
  // what is at a point. The border of a bed wanders a little
  var spot = (px, py) => { var q = under(px, py); if (!q) return null; var a = base, u = px + .28*GN(px*1.7, py*1.7), v = py + .28*GN(px*1.7 + 9, py*1.7); q.x = px; q.y = py; q.at = [px - o[0], py - o[1], q.z - o[2]]; if (!q.cover){ q.cover = 'hard'; q.a = a; return q }
    for (var L of lawns) if (inRing(L.ring, px, py)) a = Object.assign({}, a, L); for (L of beds) if (inRing(L.ring, u, v) && !(L.holes || []).some(h => inRing(h, u, v))){ a = Object.assign({}, base, {litter: .15}, L); q.cover = L.covers ? pick(L.covers, clamp(.5 + .75*GN(px*.6, py*.6, 5), 0, .999)) : L.cover || 'mulch' }
    for (L of a.spots || []) if (Math.hypot(px - L[0], py - L[1]) < L[2]*(1 + .3*GN(px*.9, py*.9, 7))) a = Object.assign({}, a, L[3]); q.a = a; return q }
  var way = c => !c ? null : l == (c.far ? 2 : 0) ? [c.per, c.lie] : l == 2 && c.wide, M = Math.max(0, ...Object.values(COVERS).map(c => (way(c) || [0])[0])); for (i = 0; i < M*s*s*(ENV.phone ? .6 : 1); i++){ q = spot(x + R()*s, y + R()*s); if (!q) continue; var c = COVERS[q.cover], W = way(c); if (!W || R()*M > W[0]) continue; g.as(c, {colors: q.a.colors || {}}); W[1](q, g, R, spot) }
  if (l == 1){
    var C = AREA.chart, strewn = q => { if (q.cover != 'lawn' || !C) return q.a.litter; var i = Math.floor((q.x - C.x0)/C.s), j = Math.floor((q.y - C.y0)/C.s); return i < 0 || j < 0 || i >= C.w || j >= C.h ? 0 : C.G[j*C.w + i]/255*.45 }      // on the lawn half of them are in its picture
    // leaves: so much of the ground hidden, more here and less there, each lying its own way
    var drop = (q, share, lift) => { var L = LEAVES[pick(q.a.leaves, R())] || LEAVES.maple || Object.values(LEAVES)[0]; if (!L) return; var b = R()*6.283, t = (R() - .4)*.35, t2 = .84 + .85*R()*R(), u = q.up, e = unit([Math.cos(b), Math.sin(b), 0]), n = unit([u[0] + (R() - .5)*.5*lift, u[1] + (R() - .5)*.5*lift, u[2]*(R() < .45 ? -1 : 1)]); e = unit([e[0], e[1], e[2] - (dot(e, u))/(u[2] || 1) + Math.max(0, t)*.5]); g.as(L, {colors: {}}); g.put('one', [q.at[0], q.at[1], q.at[2] + (q.cover == 'hard' ? .015 : q.cover == 'lawn' ? (q.a.length || .2)*(.35 + .65*R()) : .06) + R()*.05*lift + (q.heap || 0)], e, {up: n, size: q.cover == 'lawn' ? .22 + .62*R()*R()*(q.a.whole || 1) : R() < .34 ? .22 + .3*R() : .5 + .55*R(), tint: [t2*1.02, t2, t2*(1.06 - .16*R())]}) }
    var N = 9*(ENV.phone ? .6 : 1); for (i = 0; i < N*s*s; i++){ q = spot(x + R()*s, y + R()*s); if (!q || q.cover == 'water') continue; var w = q.cover == 'hard' ? .006 : q.cover == 'leaves' ? Math.max(.75, q.a.litter) : strewn(q), k = w > .6 ? 1 : clamp(1 + 1.5*GN(q.x*.33, q.y*.33, 11) + .9*GN(q.x*1.3, q.y*1.3, 12), .08, 3); if (R()*9*.085 < -Math.log(1 - Math.min(.93, w*k))) drop(q, w, 1) }
    for (var f of near(AREA.drifts)){ var P = f.line || f.ring.concat([f.ring[0]]), wd = f.width || 1, dp = f.depth || .15, sum = 0, G = []; for (i = 1; i < P.length; i++){ var len = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); G.push([sum, len]); sum += len } var m = Math.round(sum*wd*(14 + 60*dp)); for (var z = 0; z < m; z++){ var t = R()*sum, e = G.findIndex(h => h[0] + h[1] >= t), h = (t - G[e][0])/G[e][1], side = (R() + R() - 1)*wd*.6*(1 + .5*GN(t*.4, 3)), dx = (P[e + 1][0] - P[e][0])/G[e][1], dy = (P[e + 1][1] - P[e][1])/G[e][1], a = P[e][0] + dx*h*G[e][1] - dy*side, b = P[e][1] + dy*h*G[e][1] + dx*side; if (a < x || b < y || a >= x + s || b >= y + s) continue; q = spot(a, b); if (!q) continue; q.a = Object.assign({}, q.a, {leaves: f.leaves || q.a.leaves}); q.heap = R()*dp*Math.max(0, 1 - Math.abs(side)/wd*1.6); drop(q, 1, 1.6) } }
  }
  return pack(g, {seed: 7, colors: {}}, {colors: {}}, R, have)
}

// ------------------------------------------------------------------ the page's side: {init}, then one job at a time
var ready = null, sent = new Set()
onmessage = e => {
  var d = e.data; if (d.land){ try { land(d) } catch (x){ postMessage({bad: 'ground: ' + x.message}) } return } if (d.areas){ AREA = d.areas; return } if (d.forget){ for (var i of d.forget){ sent.delete(i); MODEL.delete(i) } return }
  if (d.files){ ENV.phone = d.phone; for (var f of d.files) try { importScripts(f) } catch (x){ if (!/404|failed to load|NetworkError/i.test(String(x.message))) postMessage({bad: f + ': ' + x.message}) } postMessage({ready: Object.keys(KINDS), covers: Object.keys(COVERS), n: PARTS.length}); return }
  try { var t0 = performance.now(), o = d.tile ? tile(d.tile, sent) : grow(d.p, sent), move = [o.cards, o.lines, o.ribs]; if (o.tubes) move.push(o.tubes, o.ix.buffer); for (var q of o.parts) sent.add(q.id); o.ms = performance.now() - t0; postMessage({key: d.key, o}, move) }
  catch (x){ postMessage({key: d.key, err: (d.p ? d.p.kind + ' ' + (d.p.id || '') : 'ground') + ': ' + (x.stack || x).toString().split('\n').slice(0, 3).join(' | ')}) }
}
