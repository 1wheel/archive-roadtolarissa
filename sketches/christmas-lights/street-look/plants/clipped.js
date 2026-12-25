// Evergreens that get clipped: yew, box, privet.
var IN = 1/12          // an inch
// a yew branchlet: shoots left and right of a twig, needles in two loose ranks that curve up from each, this year's growth lighter at the tips
function yewSpray(m, R, c){
  var shoot = (o, d, up, L, lt) => {
    var s = cross(up, d), n = Math.max(6, Math.round(L/(.105*IN))), at = t => along(along(o, d, L*t), up, L*.12*t*t); m.stem([at(0), at(.5), at(1)], .0034, .0016, c.stem, .5)
    for (var i = 1; i <= n; i++){ var t = i/n, k = i%2 ? 1 : -1, a = (68 - 40*t)*D + (R() - .5)*.35, l = (.80 - .38*t*t)*IN*(.65 + .5*R()), e = unit([0, 1, 2].map(j => s[j]*k + up[j]*(.55*R() - .05)))
      m.leaf(at(t*.98), [0, 1, 2].map(j => d[j]*Math.cos(a) + e[j]*Math.sin(a)), [0, 1, 2].map(j => up[j] - e[j]*.35 + d[j]*.2), {l, w: .105*IN, shape: 'needle', color: c.leaf, light: clamp(lt + .55*t*t + .35*(R() - .5), 0, 1), back: ['#55603f', '#7d875c'], gloss: .6, curl: .2}) }
  }
  var L = (4.3 + 1.7*R())*IN, w = t => [L*t, .10*L*Math.sin(t*3 + R()*.2), .08*L*t*t]; m.stem([w(0), w(.35), w(.7)], .0055, .003, c.stem, .4)
  shoot(w(.60), [.97, .08, .2], [-.2, 0, 1], L*.42, .45)
  for (var j = 0; j < 7; j++){ var t = .02 + .095*j + .03*R(), f = j*2.4 + R(), a = (48 - 14*t + 22*(R() - .5))*D, e = [Math.cos(f)*Math.sin(a), Math.sin(f)*Math.sin(a)]; shoot(w(t), unit([Math.cos(a), e[0], e[1] + .15]), unit([-.3, -e[1]*.5, 1]), L*(.34 - .08*t)*(.55 + .9*R()), .05 + .45*t*R() + .1*R()) }
}
kind('yew', {
  h: 4, r: 2.5, clip: 'mound', crisp: .75, thick: .30,
  colors: {leaf: ['#2b3323', '#9fa883'], stem: '#6a5442', bark: '#6b5548'},
  parts: {spray: {n: 12, view: 'round', bend: [-.25, .35], thru: .10, make: yewSpray}},
  grow(p, g, R){
    var O = g.outline(), H = p.h - (p.base || 0), S = Math.min(1, .70 + .08*O.r)*clamp(Math.pow(O.area/150, .28), 1, 1.8), b = p.base || 0, n = p.stems || (b > 1 ? 3 : 7), W = Math.max(p.r, p.w || 0)
    // stems up through the middle, boughs that leave them all the way up, bend outwards and fork before the shell
    var st = g.stems(n, {up: b > 1 ? 82 : 60, spread: b > 1 ? .45 : .35, h: b + H*.72, wild: .16, n: 9}); st.forEach(s => g.wood(s, [(s.d || p.d || .05 + .022*p.h)/2, .018], {bark: 'yew'}))
    var hub = [].concat(...st).filter(q => q[2] > b*.94 + .1); if (!hub.length) hub = st.map(s => s[s.length - 1])
    for (var i = 0, m = Math.round(12 + O.area*.22); i < m; i++){
      var q = O.at((i + R())/m, i*.618034 + .3*R(), .3).at, low = hub.filter(x => x[2] < q[2] - .1*H), a = (low.length ? low : hub).reduce((x, y) => Math.abs(q[2] - y[2] - .6*Math.hypot(q[0] - y[0], q[1] - y[1])) + 2*R() < Math.abs(q[2] - x[2] - .6*Math.hypot(q[0] - x[0], q[1] - x[1])) + 2*R() ? y : x), L = dist(a, q), P = [a]
      for (var k = 1; k <= 5; k++){ var t = k/5, o = g.mix(a, q, t); P.push([o[0] + (R() - .5)*.10*L, o[1] + (R() - .5)*.10*L, o[2] - Math.sin(t*Math.PI)*.10*L + (R() - .5)*.06*L]) }
      g.wood(P, [.014 + .006*L, .005]); for (k = 2; k < 5; k++) for (var h = 0; h < 2; h++) g.wood(g.path(P[k], unit([P[k + 1] ? P[k + 1][0] - P[k][0] + (R() - .5)*L*.4 : 0, P[k + 1] ? P[k + 1][1] - P[k][1] + (R() - .5)*L*.4 : 0, (R() - .3)*L*.25]), L*.22, {n: 3}), [.006, .003])
    }
    var shell = (every, inside, light, out, big) => { for (var q of g.skin(every*S, inside)){ var hole = g.noise(q.at[0]*1.3, q.at[1]*1.3, q.at[2]*2.2 + 9); if (hole > .34 + .6*Math.max(0, q.out[2]) && R() < .8) continue; var d = unit([q.out[0]*out + (R() - .5)*1.1, q.out[1]*out + (R() - .5)*1.1, q.out[2]*.45 - .10 + (R() - .5)*.55]); g.put('spray', q.at, d, {up: unit([q.out[0]*.35 + (R() - .5)*.6, q.out[1]*.35 + (R() - .5)*.6, 1]), size: S*big*(.72 + .5*R()), light: clamp(light*(.45 + .75*Math.max(0, q.out[2])) + (R() - .5)*.8 + .2*Math.max(0, q.out[2] - .3), 0, 1.15), tint: (t => [t, t, t])(.62 + .5*Math.max(0, q.out[2]))}) } }
    shell(.165, .08, .58, .85, .76); shell(.27, .34, .16, .5, 1.1); var thin = Math.min(O.r, H*.5); if (thin > .25) g.core(Math.min(.12 + .24*thin, 1.0)); if (b > 1.5 && O.r > 1.2) shell(.42, .5*O.r, .05, .3, 1.4)
  }
})

function boxSprig(m, R, c){
  var L = 1.5*IN*(.8 + .4*R()); m.stem([[0, 0, 0], [L*.5, .003, .002], [L, 0, 0]], .0035, .002, c.stem)
  for (var i = 0, n = 6; i <= n; i++) for (var k of [-1, 1]){ var x = L*(.10 + .88*i/n), a = i*Math.PI/2 + (R() - .5)*.5, s = i == n ? .75 : 1, e = [Math.cos(a)*k, Math.sin(a)*k], u = .55 + .5*i/n; m.leaf([x, 0, 0], [u, e[0], e[1]], [-.9, e[0]*u, e[1]*u], {l: .60*IN*(.8 + .4*R())*s, w: .42*IN*s, shape: 'oval', color: c.leaf, light: .22 + .42*i/n + .80*(R() - .5), back: ['#6f7750', '#8c9166'], gloss: .75, fold: .25, curl: .3}) }
}
kind('boxwood', {
  h: 2.4, r: 1.3, clip: 'ball', crisp: .35, thick: .22,
  colors: {leaf: ['#363c21', '#b0b274'], stem: '#7a6b52', bark: '#7d7362'},
  parts: {sprig: {n: 10, view: 'round', cards: 2, thru: .15, make: boxSprig}},
  grow(p, g, R){
    var O = g.outline(), S = .85 + .1*Math.min(2, O.r), st = g.stems(p.stems || 7, {up: 62, spread: .15*O.r, h: p.h*.62, wild: .12}); st.forEach(s => g.wood(s, [(s.d || p.d || .02 + .014*p.h)/2, .008], {bark: 'box'}))
    for (var i = 0, m = Math.round(16 + O.area*1.1); i < m; i++){ var q = O.at((i + R())/m, i*.618034 + .3*R(), .16), s = st[i%st.length], a = s.reduce((x, y) => dist(y, q.at) < dist(x, q.at) ? y : x); g.wood([a, g.mix(a, q.at, .5).map(x => x + (R() - .5)*.08), q.at], [.012, .004]) }
    var shell = (every, inside, light, out) => { for (var q of g.skin(every*S, inside)) g.put('sprig', q.at, unit([0, 1, 2].map(j => q.out[j]*out*.6 + (R() - .5)*1.7 + (j == 2 ? .30 : 0))), {size: S*(.75 + .5*R()), light: clamp(light + (R() - .5)*.7, 0, 1.15)}) }
    shell(.095, .02, .60, .9); shell(.13, .12, .30, .8); shell(.2, .3, .05, .6); if (O.r > .5) g.core(Math.min(.3*O.r, .5))
  }
})
kind('privet', {like: 'boxwood', h: 4, r: 1.6, clip: 'box', colors: {leaf: ['#3c4429', '#737a4a'], stem: '#847a6a'}})
kind('holly-box', {like: 'boxwood', colors: {leaf: ['#2c3520', '#5f6b3d'], stem: '#6d6152'}})
