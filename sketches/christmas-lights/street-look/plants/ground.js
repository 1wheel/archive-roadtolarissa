// What stands and lies on the ground: blades of lawn, chips of mulch, creepers, fallen leaves. The turf, soil and mulch between are the ground's own picture.
// per: pieces in a square foot, seen within 28 ft. far: seen to 130 ft like the leaves. wide: [pieces, lie] what else the cover has for further off

// a third of the blades catch the light, the others lie in the shade of their neighbours
var straw = R => R() < .30 ? .70 + .42*R() : .50*R()
var GREEN = ['#3f5422', '#c2cc84'], STRAW = ['#84764a', '#f0e2b4'], TAN = ['#7c6844', '#ecdab0']
// a clump of longer grass, blades arching over to the ground all round
var fountain = (L, n, cols) => ({n: 8, view: 'lines', px: 256, make(m, R, c){ for (var i = 0; i < n; i++){ var a = (3 + 66*Math.pow(R(), .8))*D, b = R()*6.283, sa = Math.sin(a), d = [Math.cos(a), sa*Math.cos(b), sa*Math.sin(b)], r = .07*R(); m.leaf([0, r*Math.cos(b), r*Math.sin(b)], d, [-sa, Math.cos(a)*Math.cos(b), Math.cos(a)*Math.sin(b)], {l: L*(.4 + .6*R())*(1 - .25*sa), w: .009 + .006*R(), shape: 'strap', curl: 1.0 + 1.5*R(), color: cols[R() < .8 ? 0 : 1], light: straw(R)}) } }})
var stand = (g, part, q, dir, tilt, H, o) => { var s = Math.sin(dir), c = Math.cos(dir), k = Math.cos(tilt), t = Math.sin(tilt), h = H*.5*o.size*.94; g.put(part, [q.at[0] - s*t*h, q.at[1] + c*t*h, q.at[2] + k*h], [c, s, -(q.up[0]*c + q.up[1]*s)/q.up[2]], Object.assign({up: [s*k, -c*k, t]}, o)) }
// how green, how light and how long the turf is at a point: patches a stride and a hand wide; null where it is worn away
var sward = (q, g, R) => {
  var a = q.a, x = q.x, y = q.y, worn = a.wear*1.5 - .28 + .55*g.noise(x*.42, y*.42, 1) + .35*g.noise(x*1.6, y*1.6, 2); if (worn > .62 + .5*R()) return null
  var gr = a.green + .38*g.noise(x*.23, y*.23, 4) + .34*g.noise(x*.9, y*.9, 5) + .22*g.noise(x*3.1, y*3.1, 6), t = (.95 + .55*R()*R())*(1 + .20*g.noise(x*2.3, y*2.3, 7) + .10*g.noise(x*.8, y*.8, 11)), w = .07*g.noise(x*.5, y*.5, 8)
  return {green: R() < clampy(gr*1.15), k: (a.length || .2)/.2, big: g.noise(x*1.35, y*1.35, 9), tint: [t*(1 + w), t, t*(1 - w*1.5)].map((v, c) => v*(a.dye ? a.dye[c] : 1))}
}
// the lawn's picture shows the turf; what stands on it near by are single tufts of short blades, here and there a longer clump
var blades = (cols, l, open) => ({n: 12, view: 'lines', px: 128, make(m, R, c){ for (var i = 0; i < 15; i++){ var a = (R() - .5)*2*open, b = R()*6.283, s = Math.sin(a), d = [Math.cos(a), s*Math.cos(b), s*Math.sin(b)]; m.leaf([0, (R() - .5)*.16, (R() - .5)*.10], d, [-s, Math.cos(a)*Math.cos(b), Math.cos(a)*Math.sin(b)], {l: l*(.35 + .85*R()), w: .0075*(.6 + .7*R()), shape: 'strap', curl: (R() - .3)*1.6, color: cols[R() < .7 ? 0 : 1], light: straw(R)}) } }})
cover('lawn', {per: 9, colors: {leaf: '#808080'}, parts: {green: blades([GREEN, STRAW], .19, .75), straw: blades([STRAW, TAN], .17, 1.05),
  tussock: fountain(.62, 44, [TAN, STRAW]), tuft: fountain(.62, 44, [GREEN, TAN])}, lie(q, g, R){
  var s = sward(q, g, R); if (!s) return; var cl = q.a.clumps, dir = R()*6.283
  if (R() < (cl - .3)*.45*(s.big > -.1 ? 1.3 : .3)) for (var i = 0; i < 2; i++) g.put(s.green ? 'tuft' : 'tussock', q.at, [q.up[0] + .45*Math.cos(dir), q.up[1] + .45*Math.sin(dir), q.up[2]], {up: [Math.sin(dir + i*1.6), -Math.cos(dir + i*1.6), 0], size: s.k*(.45 + .4*R()), tint: s.tint})
  else g.put(s.green ? 'green' : 'straw', q.at, [q.up[0] + .5*Math.cos(dir)*R(), q.up[1] + .5*Math.sin(dir)*R(), q.up[2]], {up: [Math.sin(dir), -Math.cos(dir), 0], size: s.k*(.7 + .6*R())*(1 + cl*.4*s.big), tint: s.tint})
}})
var clampy = v => Math.max(0, Math.min(1, v))

// dark shredded bark
var chips = (n, col, len, wide) => (m, R) => { for (var i = 0; i < n; i++){ var a = R()*6.283, r = .2*Math.sqrt(R()), b = R()*6.283, e = (R() - .3)*.9, l = len*(.35 + 1.1*R()*R() + .2); m.leaf([r*Math.cos(a), r*Math.sin(a), .005 + .02*R()], [Math.cos(b)*Math.cos(e), Math.sin(b)*Math.cos(e), Math.sin(e)], [(R() - .5)*.8, (R() - .5)*.8, 1], {l, w: wide*(.5 + R()), shape: 'strap', curl: (R() - .5)*.8, color: col, light: R()*R()}) } }
cover('mulch', {per: 9, colors: {leaf: '#808080'}, parts: {chip: {n: 10, view: 'lines', make: chips(12, ['#2e2420', '#8a7462'], .13, .022)}}, lie(q, g, R){ var b = R()*6.283, t = .7 + .5*R(); g.put('chip', q.at, [Math.cos(b), Math.sin(b), 0], {up: q.up, size: .7 + .8*R(), tint: [t, t, t]}); if (R() < .012) g.put('chip', q.at, [Math.cos(b), Math.sin(b), 0], {up: q.up, size: 1.8, tint: [1.4, 1.35, 1.25]}) }})
cover('soil', {per: 4, colors: {leaf: '#808080'}, parts: {bit: {n: 8, view: 'lines', make: chips(9, ['#3a2f28', '#94826c'], .16, .012)}}, lie(q, g, R){ var b = R()*6.283, t = .75 + .5*R(); g.put('bit', q.at, [Math.cos(b), Math.sin(b), 0], {up: q.up, size: .6 + .8*R(), tint: [t, t, t]}) }})
cover('leaves', {per: 2, colors: {leaf: '#808080'}, parts: {bit: {n: 6, view: 'lines', make: chips(6, ['#6b5540', '#bca27c'], .12, .02)}}, lie(q, g, R){ var b = R()*6.283; g.put('bit', q.at, [Math.cos(b), Math.sin(b), 0], {up: q.up, size: .7 + .8*R()}) }})
cover('needles', {per: 10, colors: {leaf: '#808080'}, parts: {bit: {n: 8, view: 'lines', make: chips(16, ['#5a3f2a', '#b08a5c'], .19, .006)}}, lie(q, g, R){ var b = R()*6.283; g.put('bit', q.at, [Math.cos(b), Math.sin(b), 0], {up: q.up, size: .7 + .8*R()}) }})
cover('stones', {per: 7, colors: {leaf: '#808080'}, parts: {bit: {n: 8, view: 'ball', make(m, R){ m.ball([0, 0, 0], .06, ['#77736b', '#b5b1a7'], R()) }}}, lie(q, g, R){ var b = R()*6.283, t = .7 + .5*R(); g.put('bit', q.at, [Math.cos(b), Math.sin(b), 0], {up: q.up, size: .6 + 1.2*R(), tint: [t, t, t]}) }})

// creepers: leafy shoots that cover the ground
var creeper = (shape, l, w, col, n, gloss) => ({n: 8, view: 'flat', make(m, R, c){ for (var i = 0; i < n; i++){ var a = i*2.4 + R(), r = .16*Math.sqrt((i + .5)/n), b = a + (R() - .5)*1.4, s = .7 + .6*R(); m.leaf([r*Math.cos(a), r*Math.sin(a), .03*R()], [Math.cos(b), Math.sin(b), .25*R()], [(R() - .5)*.7, (R() - .5)*.7, 1], {l: l*s, w: w*s, shape, color: c.leaf, light: R(), fold: .25, curl: .4, vein: .5, gloss}) } }})
var mat = (g, R, q) => { var b = R()*6.283, t = .78 + .4*R(); return [q.at.slice(0, 2).concat(q.at[2] + .06 + .16*R()), [Math.cos(b), Math.sin(b), (R() - .5)*.5], {up: [q.up[0] + (R() - .5)*.8, q.up[1] + (R() - .5)*.8, q.up[2]], size: .8 + .7*R(), light: R(), tint: [t, t, t]}] }
cover('ivy', {far: 1, per: 13, colors: {leaf: ['#1f2a1a', '#56673e']}, parts: {tuft: creeper([.5, 1, .8, .95, .6, .3, 0], .16, .15, 0, 9, .35)}, lie(q, g, R){ g.put('tuft', ...mat(g, R, q)) }})
cover('pachysandra', {far: 1, per: 13, colors: {leaf: ['#33421f', '#7c8c4a']}, parts: {tuft: creeper([.15, .4, .75, 1, .95, .6, 0], .17, .07, 0, 13, .5)}, lie(q, g, R){ g.put('tuft', ...mat(g, R, q)) }})
cover('vinca', {far: 1, per: 13, colors: {leaf: ['#23311c', '#5b6d3c']}, parts: {tuft: creeper('oval', .10, .05, 0, 18, .5)}, lie(q, g, R){ g.put('tuft', ...mat(g, R, q)) }})
cover('juniper', {far: 1, per: 12, colors: {leaf: ['#3a4636', '#77846b']}, parts: {tuft: {n: 8, view: 'flat', make(m, R, c){ for (var i = 0; i < 8; i++){ var a = (R() - .5)*1.9, l = .22 + .16*R(); for (var k = 0; k < 16; k++){ var u = k/16, b = a + (k%2 ? .6 : -.6); m.leaf([l*u*Math.cos(a), l*u*Math.sin(a), .02*u], [Math.cos(b), Math.sin(b), .3], [0, 0, 1], {l: .055*(1.1 - .6*u), w: .013, shape: 'lance', color: c.leaf, light: R()}) } } }}}, lie(q, g, R){ g.put('tuft', ...mat(g, R, q)) }})

// ------------------------------------------------------------------ fallen leaves, dried: buckled, some lying on their backs
var DRY = [['#c09a70', '#e0c8a8'], ['#d0ac82', '#efdcc0'], ['#a07c58', '#cdb090'], ['#c9b294', '#ebdfcc'], ['#86603f', '#b8987a'], ['#d6b080', '#f2deb8'], ['#b48c64', '#dcc0a0'], ['#ddcdb4', '#f5eddf']]
var dry = (shape, l, w, stalk, lobes) => ({n: 12, view: 'flat', warp: 1, sky: .15, thru: .12, make(m, R, c, v){ var C = DRY[v%8]; m.leaf([stalk*.5, 0, 0], [1, 0, 0], [0, 0, 1], {l, w: w*(v%3 == 2 ? .6 : .92), shape, color: C[0], back: C[1], vein: .8, rough: .035, light: R(), gloss: .1}); if (stalk) m.stem([[0, .01, 0], [stalk*.3, 0, .01], [stalk*.55, 0, 0]], .004, .004, '#6d533a') }})
leaf('maple', {parts: {one: dry('maple', .36, .40, .18)}})
leaf('maple-silver', {parts: {one: dry('maple', .30, .30, .16)}})
leaf('oak', {parts: {one: dry('oak', .48, .30, .05)}})
leaf('linden', {parts: {one: dry('heart', .27, .24, .12)}})
leaf('elm', {parts: {one: dry('egg', .28, .14, .02)}})
leaf('hydrangea', {parts: {one: dry('egg', .40, .26, .08)}})
leaf('catalpa', {parts: {one: dry('heart', .62, .50, .2)}})
leaf('planetree', {parts: {one: dry('maple', .55, .62, .2)}})
leaf('ginkgo', {parts: {one: dry([.05, .25, .6, .95, 1, .8, .2], .20, .26, .16)}})
leaf('honeylocust', {parts: {one: {n: 8, view: 'flat', bend: [-.3, .5], make(m, R, c, v){ var C = DRY[v%8]; for (var i = 0; i < 5; i++){ var a = R()*6.283, b = R()*6.283, r = .10*Math.sqrt(R()); m.leaf([r*Math.cos(a), r*Math.sin(a), 0], [Math.cos(b), Math.sin(b), 0], [0, 0, 1], {l: .075, w: .026, shape: 'oval', color: C[0], back: C[1]}) } }}}})
// the thin red-brown stalks the leaves leave behind: they gather in a fringe along the walks
leaf('stalks', {parts: {one: {n: 10, view: 'lines', make(m, R){ for (var i = 0; i < 6; i++){ var a = R()*6.283, r = .16*Math.sqrt(R()), b = R()*6.283, P = [[r*Math.cos(a), r*Math.sin(a), .02*R()]], k = (R() - .5)*1.6, l = .14 + .30*R(); for (var j = 1; j < 5; j++){ b += k*.5 + (R() - .5)*.5; P.push([P[j - 1][0] + l*Math.cos(b)/4, P[j - 1][1] + l*Math.sin(b)/4, .012 + .05*R()]) } m.stem(P, .0045, .0022, ['#6a4030', '#b98460'], R()) } }}}})
leaf('mixed', {parts: {one: {n: 12, view: 'flat', warp: 1, sky: .15, thru: .12, make(m, R, c, v){ [dry('maple', .34, .36, .16), dry('oak', .42, .26, .05), dry('heart', .25, .22, .1), dry('egg', .28, .15, .03)][v%4].make(m, R, c, v) }}}})
