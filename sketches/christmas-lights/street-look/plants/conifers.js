// Needle trees: a trunk with whorls of boughs, each a fan of needled twigs. Clipped or dense ones (arborvitae, juniper) are shells round a dark core.

// a twig with side shoots, needles all round each of them. ang: of the side shoots; nl: length of a needle; flat: needles parted to two sides
function frond(o){
  return {n: o.n || 6, view: o.view || 'flat', bend: o.bend || [-.15, .55], thru: .12, make(m, R, c){
    var L = o.len, shoot = (a, d, l, lt) => {
      d = unit(d); var end = along(a, d, l), k = Math.round(l/(o.gap || .016)), [u, v] = sides(d); m.stem([a, end], .0055*(o.thick || 1), .003*(o.thick || 1), c.stem, .3)
      for (var i = 1; i <= k; i++){ var t = i/k, f = o.flat ? (i%2 ? 0 : Math.PI) + (R() - .5)*.9 : i*2.4 + R(), e = [0, 1, 2].map(j => u[j]*Math.cos(f) + v[j]*Math.sin(f)), b = (o.stand || 55)*D*(1.05 - .45*t)*(.85 + .3*R()); m.leaf(along(a, d, l*t), [0, 1, 2].map(j => d[j]*Math.cos(b) + e[j]*Math.sin(b)), [0, 0, 1], {l: o.nl*(.75 + .4*R())*(1 - .25*t), w: o.nw || .007, shape: [.8, 1, .75, 0], color: c.leaf, light: clamp(lt + .35*t + .4*(R() - .5), 0, 1), gloss: .35}) }
    }
    shoot([0, 0, 0], [1, .04*(R() - .5), 0], L*(.92 + .1*R()), .3); var s = R() < .5 ? 1 : -1, N = o.side || 9; for (var i = 0; i < N; i++){ var x = L*(.08 + .80*i/N), l = L*(o.fan || .46)*(1 - .72*i/N)*(.75 + .45*R()), a = (o.ang || 52)*D*(.85 + .3*R()); s = -s; shoot([x, 0, 0], [Math.cos(a), s*Math.sin(a), (R() - .5)*.35 - (o.hang || 0)], l, .15 + .3*i/N) }
  }}
}
// boughs in whorls. out: length by height; tilt: degrees above level at the top and at the foot; droop, lift: how they sag and how the ends turn up again; drape: twigs hang from them
function spruce(o){
  return function(p, g, R){
    // nothing hangs into the ground
    var up = (c, v, L) => { v = unit(v); return v[2]*L > .2 - c[2] ? v : unit([v[0], v[1], (.2 - c[2])/L*Math.hypot(v[0], v[1])/Math.sqrt(Math.max(.05, 1 - Math.min(.95, ((.2 - c[2])/L)**2)))]) }
    var h = p.h, b = Math.max(.3, p.base == null ? h*.05 : p.base), r = p.r, step = o.whorl*Math.pow(h/40, .45), lean = p.lean || [0, 0], n = Math.max(6, Math.round(h/2.5)), ax = z => [lean[0]*Math.pow(z/h, 1.3) + .012*h*g.noise(z*.12, 2)*(z/h), lean[1]*Math.pow(z/h, 1.3) + .012*h*g.noise(z*.12, 8)*(z/h), z], T = [], rad = [], d = (p.d || h*.022)/2
    for (var i = 0; i <= n; i++){ var z = h*i/n; T.push(i ? ax(z) : [0, 0, -.3]); rad.push(Math.max(.02, d*Math.pow(1 - z/h*.985, .9))) } g.wood(T, rad, {foot: true}); var S = o.size*Math.pow(clamp(r/10, .3, 1.4), .45), a0 = R()*360, dens = p.density || 1
    for (z = b; z < h*.985; z += step*(.75 + .5*R())){
      var u = (z - b)/(h - b), len = r*o.out(u)*(p.crown ? 1 : 1), k = Math.max(3, Math.round((o.boughs || 6)*(1 - .4*u))); a0 += 40 + 30*R(); for (i = 0; i < k; i++){
        var a = a0 + 360*i/k + (R() - .5)*34, l = Math.max(.35, len*(.60 + .55*R())*(1 + .38*g.noise(Math.sin(a*D)*1.4, Math.cos(a*D)*1.4, z*.12))), t = o.tilt[1] + (o.tilt[0] - o.tilt[1])*Math.pow(u, .8) + (R() - .5)*14, m = Math.max(3, Math.round(l/.9)), q = ax(z + (R() - .5)*step*.5), dd = heading(a, t), P = [q], f = l/m
        for (var j = 1; j <= m; j++){ var w = j/m; dd = unit([dd[0] + (R() - .5)*.14, dd[1] + (R() - .5)*.14, dd[2] + (-o.droop*(1 - w)*1.3 + o.lift*w*w*2.2)*f/l*1.6]); q = along(q, dd, f); if (q[2] < .3) q[2] = .3 + .3*R(); P.push(q) }
        g.wood(P, [Math.min(d*.5, .012 + .0085*l), .006], {side: true}); var L = S*(.8 + .35*(1 - u)), every = o.every*L, sum = 0
        // twigs left and right of the bough, longest in its middle, and one at its end
        g.put('frond', along(P[m], dd, -L*.35), dd, {size: L*(.8 + .3*R()), light: .5 + .5*R()}); for (j = 0; j < (o.inner || 0)*l*dens; j++){ s = l*(.04 + .5*R()); c = P[Math.min(m, Math.round(s/f))]; g.put('frond', c, up(c, [dd[0]*.6 + R() - .5, dd[1]*.6 + R() - .5, .5 - 1.2*R()], L), {size: L*(.8 + .5*R()), light: .25*R(), up: [R() - .5, R() - .5, .6]}) } for (var s = l*(l > 3 ? .07 : .04) + R()*every; s < l; s += every/dens*(.7 + .6*R())){
          j = Math.min(m - 1, Math.floor(s/f)); var c = mix(P[j], P[j + 1], s/f - j), e = unit([0, 1, 2].map(x => P[j + 1][x] - P[j][x])), y = unit(cross([0, 0, 1], e)), v = s/l; for (var h2 of [-1, 1]){ var an = (o.fan || 58)*D*(1 - .35*v)*(.8 + .4*R()), dr = o.drape*(.5 + R())*(1 - .4*v); g.put('frond', c, up(c, [0, 1, 2].map(x => e[x]*Math.cos(an) + y[x]*h2*Math.sin(an) - (x == 2 ? dr : 0)), L), {size: L*(.62 + .5*Math.sin(Math.PI*Math.min(1, v + .15)))*(.8 + .4*R()), light: R(), up: [y[0]*h2*dr*.6 + (R() - .5)*.4, y[1]*h2*dr*.6 + (R() - .5)*.4, 1]}); if (R() < (o.curtain || .4)){ var ou = unit([Math.sin(a*D) + y[0]*h2*.8, Math.cos(a*D) + y[1]*h2*.8, .25]); g.put('frond', along(c, y, h2*L*.35*R()), up(c, [ou[0]*.35 + (R() - .5)*.7, ou[1]*.35 + (R() - .5)*.7, o.drape > .3 ? -1 : .1 - .5*R()], L), {size: L*(.6 + .4*R())*(1 - .3*v), light: .2 + .6*R(), up: ou}) } }
          if (R() < .5) g.put('frond', c, unit([e[0]*.7 + (R() - .5)*.5, e[1]*.7 + (R() - .5)*.5, .30 - o.drape*.4]), {size: L*(.6 + .4*R()), light: .3 + .7*R()})
        } } }
    if (o.core && Math.hypot(...lean) < .06*h) g.core(r*o.core)
  }
}
// an old Norway spruce: boughs of very uneven length, bare near the trunk, their outer part heavy with clumps of shoots, light on top, hanging below; between them one sees through
function shaggy(o){
  return function(p, g, R){
    var h = p.h, b = Math.max(.3, p.base == null ? h*.12 : p.base), r = p.r, step = o.whorl*Math.pow(h/40, .45), lean = p.lean || [0, 0], n = Math.max(6, Math.round(h/2.5)), ax = z => [lean[0]*Math.pow(z/h, 1.3) + .012*h*g.noise(z*.12, 2)*(z/h), lean[1]*Math.pow(z/h, 1.3) + .012*h*g.noise(z*.12, 8)*(z/h), z], T = [], rad = [], d = (p.d || h*.022)/2, S = o.size*Math.pow(clamp(r/10, .35, 1.3), .4)*(g.phone ? 1.25 : 1), dens = (p.density || 1)*(g.phone ? .65 : 1), a0 = R()*360
    for (var i = 0; i <= n; i++){ var z = h*i/n; T.push(i ? ax(z) : [0, 0, -.3]); rad.push(Math.max(.02, d*Math.pow(1 - z/h*.985, .9))) } g.wood(T, rad, {foot: true})
    var clump = (c, e, y, size, m) => { for (var j = 0; j < m; j++){ var f = R(), s = R()*2 - 1, w, l; if (f < .42){ w = [e[0]*.8 + y[0]*s, e[1]*.8 + y[1]*s, .05 + .70*R()]; l = .50 + .50*R() } else if (f < .82){ w = [e[0]*.35 + y[0]*s*.6, e[1]*.35 + y[1]*s*.6, -.45 - .8*R()]; l = .12 + .50*R() } else { w = [R() - .5, R() - .5, .3 - R()]; l = .25*R() }
      w = unit(w); if (c[2] + w[2]*size < .15) w = unit([w[0], w[1], .1]); g.put('frond', [c[0] + (R() - .5)*.7*size, c[1] + (R() - .5)*.7*size, c[2] + (R() - .5)*.45*size], w, {size: size*(.65 + .6*R()), light: l, up: [y[0]*s*.8 + (R() - .5)*.8, y[1]*s*.8 + (R() - .5)*.8, .8]}) } }
    for (z = b; z < h*.985; z += step*(.65 + .7*R())){
      var u = (z - b)/(h - b), len = r*o.out(u), k = Math.max(3, Math.round(o.boughs*(1 - .3*u))); a0 += 40 + 30*R(); for (i = 0; i < k; i++){
        var a = a0 + 360*i/k + (R() - .5)*50, gap = g.noise(Math.sin(a*D)*1.6, Math.cos(a*D)*1.6, z*.13); if (gap < -.38 && R() < .75) continue; var l = Math.max(.6, len*(.55 + .55*R())*(1 + .55*gap)), t = o.tilt[1] + (o.tilt[0] - o.tilt[1])*Math.pow(u, .8) + (R() - .5)*18, m = Math.max(3, Math.round(l/.9)), dd = heading(a, t), q = ax(z), P = [q], f = l/m
        for (var j = 1; j <= m; j++){ var w = j/m; dd = unit([dd[0] + (R() - .5)*.22, dd[1] + (R() - .5)*.22, dd[2] + (-o.droop*(1 - w)*1.3 + o.lift*w*w*2.2)*f/l*1.6 + (R() - .5)*.12]); q = along(q, dd, f); if (q[2] < .5) q[2] = .5; P.push(q) }
        g.wood(P, [Math.min(d*.45, .014 + .0085*l), .008], {side: true}); for (var s = l*Math.min(.36, .10 + .03*l) + .4*R(); s < l; s += o.every*S*(.75 + .5*R())){
          j = Math.min(m - 1, Math.floor(s/f)); var c = mix(P[j], P[j + 1], s/f - j), e = unit([0, 1, 2].map(x => P[j + 1][x] - P[j][x])), y = unit(cross([0, 0, 1], e)), v = s/l, wide = .24*l*Math.sin(Math.PI*Math.min(1, .15 + v*.85)); clump(c, e, y, S*(.8 + .3*R()), Math.round(o.many*dens*(.6 + .7*R())))
          for (var hand of [-1, 1]) if (wide > .8 && R() < .8){ var w2 = wide*(.6 + .8*R()), q2 = along(along(c, y, hand*w2), e, w2*.5); q2[2] -= .25*w2*R(); if (q2[2] < .5) q2[2] = .5; g.wood([c, along(mix(c, q2, .5), [0, 0, 1], .06*w2), q2], [.012, .006], {side: true}); clump(q2, unit([e[0]*.7 + y[0]*hand*.7, e[1]*.7 + y[1]*hand*.7, e[2]]), y, S*(.7 + .3*R()), Math.round(o.many*.8*dens*(.6 + .7*R()))) }
        }
        clump(P[m], dd, unit(cross([0, 0, 1], dd)), S*.85, Math.round(o.many*.7*dens)) } }
    g.put('frond', ax(h*.97), [.02, 0, 1], {size: S, light: .8})
  }
}
var fir = {len: 1, side: 13, nl: .066, nw: .0115, gap: .011, ang: 48, fan: .50}
// the end of a bough: shoots of every length, some with shoots of their own, short needles all round; the tips lighter
function brush(o){
  return {n: o.n || 10, view: 'flat', bend: o.bend || [-.2, .9], thru: .12, px: 256, make(m, R, c){
    var shoot = (a, d, l, lt, deep) => {
      d = unit(d); var k = Math.max(4, Math.round(l/o.gap)), [u, v] = sides(d), P = wander(R, a, d, l, 4, .28, 0); m.stem(P, .0075*(deep ? 1.3 : 1), .003, c.stem, .3)
      for (var i = 1; i <= k; i++){ var t = i/k, q = Math.min(3, Math.floor(t*4)), at = mix(P[q], P[q + 1], t*4 - q), f = i*2.4 + R(), e = [0, 1, 2].map(j => u[j]*Math.cos(f) + v[j]*Math.sin(f)), b = (62 - 22*t)*D*(.8 + .4*R()); m.leaf(at, [0, 1, 2].map(j => d[j]*Math.cos(b) + e[j]*Math.sin(b)), [0, 0, 1], {l: o.nl*(.65 + .5*R())*(1 - .3*t*t), w: o.nw, shape: [.8, 1, .75, 0], color: c.leaf, light: clamp(lt + .55*t*t + .35*(R() - .6), 0, 1), gloss: .3}) }
      if (deep) for (i = 0; i < deep; i++){ t = .06 + .84*Math.pow(R(), .85); q = Math.min(3, Math.floor(t*4)); var s = R() < .5 ? -1 : 1, an = (32 + 34*R())*D, y = [-d[1], d[0], 0], l2 = l*(.62*(1 - t) + .13)*(.45 + .95*R()); shoot(mix(P[q], P[q + 1], t*4 - q), [d[0]*Math.cos(an) + y[0]*s*Math.sin(an), d[1]*Math.cos(an) + y[1]*s*Math.sin(an), d[2] + (R() - .55)*.7], l2, lt*.6 + .25*R(), l2 > .28 ? deep*.35|0 : 0) }
    }
    shoot([0, 0, 0], [1, .05*(R() - .5), 0], .97, .15, o.side || 13)
  }}
}
kind('spruce-norway', {h: 45, r: 11, clip: 'cone', cells: 9000, thick: .22, full: true, colors: {leaf: ['#28351f', '#bccc94'], stem: '#5c4c3c', bark: '#6f6258', twig: '#4b4037'}, parts: {frond: brush({side: 14, nl: .052, nw: .0080, gap: .0085})},
  grow: shaggy({whorl: 1.7, boughs: 6, size: 1.08, every: 1.05, many: 10, out: u => Math.pow(1 - u, .66)*(.78 + .22*Math.min(1, u*4)), tilt: [40, -20], droop: .95, lift: .50})})
kind('spruce-blue', {like: 'spruce-norway', h: 35, r: 9, colors: {leaf: ['#36474a', '#a9bdb6'], stem: '#8a7358', bark: '#7d746a', twig: '#75634f'},
  grow: shaggy({whorl: 1.35, boughs: 7, size: 1.05, every: 1.0, many: 11, out: u => Math.pow(1 - u, .92), tilt: [42, 2], droop: .30, lift: .35})})
kind('spruce-dwarf', {like: 'spruce-norway', h: 5, r: 1.8, cells: 3000, colors: {leaf: ['#38482f', '#7d9060'], stem: '#7a614a', bark: '#7a675a', twig: '#6d5743'}, parts: {frond: frond(Object.assign({}, fir, {len: .36, nl: .034, nw: .005, gap: .011, side: 7, bend: [0, .3]}))},
  grow(p, g, R){ g.wood([[0, 0, -.1], [0, 0, p.h*.5], [0, 0, p.h*.96]], [.035*p.h*.35, .01], {foot: true}); for (var [v, i, l] of [[.12, .02, .6], [.18, .16, .3]]) for (var q of g.skin(v, i)) g.put('frond', q.at, unit([q.out[0] + (R() - .5)*.7, q.out[1] + (R() - .5)*.7, q.out[2] + .75 + (R() - .5)*.4]), {up: [q.out[0] + (R() - .5), q.out[1] + (R() - .5), q.out[2] + .4], size: .8 + .5*R(), light: clamp(l + (R() - .5)*.6, 0, 1)}); g.core(p.r*.28) }})
kind('fir', {like: 'spruce-norway', h: 30, r: 8, colors: {leaf: ['#22301f', '#8aa07c'], stem: '#7d6a55', bark: '#857b70', twig: '#6b5a4a'}, grow: shaggy({whorl: 1.25, boughs: 7, size: 1.05, every: 1.0, many: 11, out: u => Math.pow(1 - u, .9), tilt: [42, 0], droop: .35, lift: .30})})
kind('hemlock', {like: 'spruce-norway', h: 30, r: 9, colors: {leaf: ['#223019', '#8a9c68'], stem: '#6d5442', bark: '#72604f', twig: '#5d4a3c'}, grow: shaggy({whorl: 1.1, boughs: 6, size: 1.0, every: .95, many: 10, out: u => Math.pow(1 - u, .8), tilt: [40, 4], droop: .95, lift: .05})})
// pines: long needles in tufts at the ends of the twigs
var tuft = (nl, n, col) => ({n: 8, view: 'round', bend: [0, .2], thru: .2, make(m, R, c){ m.stem([[0, 0, 0], [nl*.8, 0, 0]], .012, .008, c.stem); for (var i = 0; i < n; i++){ var f = i*2.4 + R(), t = i/n, a = (18 + 62*(1 - t))*D*(.8 + .4*R()); m.leaf([nl*.75*t, 0, 0], [Math.cos(a), Math.cos(f)*Math.sin(a), Math.sin(f)*Math.sin(a) + .15], [0, 0, 1], {l: nl*(.8 + .35*R()), w: .0065, shape: [.8, 1, .8, 0], curl: (R() - .3)*.5, color: c.leaf, light: clamp(.2 + .6*t + .4*(R() - .5), 0, 1), gloss: .3}) } }})
kind('pine-white', {h: 45, r: 12, cells: 3000, colors: {leaf: ['#33442f', '#7f936c'], stem: '#8a7560', bark: '#6f675e', twig: '#7a6a58'}, parts: {frond: Object.assign(tuft(.33, 150), {px: 128})}, grow: spruce({whorl: 1.7, boughs: 5, size: 1.9, out: u => .35 + .75*Math.pow(Math.sin(Math.PI*Math.pow(1 - u, .8)), .7)*(u < .92 ? 1 : .5), tilt: [48, 0], droop: .15, lift: .45, drape: -.18, every: .26})})
kind('pine-mugo', {h: 3.5, r: 3, clip: 'mound', crisp: .3, colors: {leaf: ['#2d3b22', '#6d8048'], stem: '#7d6b58', bark: '#6f665c', twig: '#75654f'}, parts: {frond: tuft(.16, 130)}, grow(p, g, R){ g.stems(9, {spread: .4, up: 50, h: p.h*.7}).forEach(s => g.wood(s, [.05, .02])); for (var [v, i, l] of [[.24, .03, .6], [.32, .25, .25]]) for (var q of g.skin(v, i)) g.put('frond', q.at, unit([q.out[0]*.7 + (R() - .5)*.5, q.out[1]*.7 + (R() - .5)*.5, q.out[2] + .9]), {size: .85 + .5*R(), light: clamp(l + (R() - .5)*.5, 0, 1)}); g.core(Math.min(.8, p.r*.3)) }})

// scale leaves: flat fans that stand on edge
var fan = (L, w, col) => ({n: 10, view: 'flat', bend: [-.2, .5], thru: .12, make(m, R, c){
  var shoot = (a, d, l, deep, lt) => { d = unit(d); var e = along(a, d, l); m.leaf(a, d, [0, 0, 1], {l, w, shape: [.6, 1, 1, .9, .7, .3], color: c.leaf, light: clamp(lt + .3*(R() - .5), 0, 1), gloss: .35, vein: .3}); if (deep) for (var i = 0, n = deep > 1 ? 9 : 5, s = 1; i < n; i++){ s = -s; var t = .12 + .8*i/n, b = s*(42 + 14*R())*D; shoot(along(a, d, l*t), [d[0]*Math.cos(b) - d[1]*Math.sin(b), d[0]*Math.sin(b) + d[1]*Math.cos(b), (R() - .5)*.2], l*(.50 - .30*t)*(.8 + .4*R()), deep - 1, lt + .15) } }
  shoot([0, 0, 0], [1, 0, 0], L*(.85 + .3*R()), 2, .15)
}})
var shell = o => function(p, g, R){
  var O = g.outline(), H = p.h - (p.base || 0), S = o.size*Math.pow(clamp(O.r/1.6, .4, 2), .3); g.wood([[0, 0, -.2], [0, 0, p.h*.45], [0, 0, p.h*.9]], [(p.d || .02*p.h + .05)/2, .012], {foot: true})
  for (var [every, inside, l, out] of o.layers) for (var q of g.skin(every*S, inside)){ var a = R()*6.283, side = unit([Math.cos(a), Math.sin(a), 0]), d = unit([q.out[0]*out + (R() - .5)*.6, q.out[1]*out + (R() - .5)*.6, q.out[2]*out + o.rise + (R() - .5)*.5]); g.put('frond', q.at, d, {up: o.edge ? unit(cross(d, mix(q.out, side, o.edge))) : unit([q.out[0] + (R() - .5)*.8, q.out[1] + (R() - .5)*.8, q.out[2] + .4]), size: S*(.7 + .6*R()), light: clamp(l + (R() - .5)*.6, 0, 1)}) }
  if (p.clip == 'cone' || p.clip == 'column') for (var i = 0; i < 26; i++) g.put('frond', [(R() - .5)*.05*O.r, (R() - .5)*.05*O.r, p.h - H*.13*R()], [(R() - .5)*.7, (R() - .5)*.7, 1], {size: S*(.5 + .4*R()), light: .3 + .6*R(), up: [R() - .5, R() - .5, .1]})          // the tip
  g.core(Math.min(.9, O.r*.34))
}
kind('arborvitae', {h: 14, r: 2.4, clip: 'cone', crisp: .45, colors: {leaf: ['#2f3a22', '#7a8246'], stem: '#8a6a4a', bark: '#85705e', twig: '#7a5f46'}, parts: {frond: fan(.55, .020)}, grow: shell({size: 1, rise: .9, edge: .55, layers: [[.20, .02, .55, .55], [.24, .16, .30, .5], [.34, .34, .08, .5]]})})
kind('falsecypress', {like: 'arborvitae', h: 6, r: 2.6, clip: null, colors: {leaf: ['#5d6428', '#b5ac52'], stem: '#8a6a4a', bark: '#85705e', twig: '#7a5f46'}, parts: {frond: fan(.5, .012)}, grow: shell({size: 1, rise: -.15, layers: [[.19, .02, .55, 1], [.26, .2, .25, 1]]})})
kind('juniper-upright', {like: 'arborvitae', h: 12, r: 2, clip: 'column', colors: {leaf: ['#34423a', '#7f917f'], stem: '#8a6a4a', bark: '#80685a', twig: '#7a5f46'}, parts: {frond: frond({len: .42, nl: .035, nw: .008, gap: .012, stand: 34, side: 8, ang: 32, fan: .5, bend: [-.1, .3]})}, grow: shell({size: 1, rise: 1.4, layers: [[.17, .02, .55, .6], [.24, .16, .25, .6]]})})
kind('juniper-creeping', {like: 'arborvitae', h: 1.6, r: 3, clip: null, colors: {leaf: ['#3b4a40', '#84967c'], stem: '#7d6450', bark: '#75604f', twig: '#6d5745'}, parts: {frond: Object.assign(brush({side: 12, nl: .034, nw: .012, gap: .009, bend: [-.4, .1]}), {n: 6})},
  grow(p, g, R){ var W = Math.max(p.r, p.w || 0); for (var i = 0; i < 14; i++) g.wood(g.path([0, 0, .05], heading(i*137.5, 12 + 14*R()), p.r*(.5 + .4*R()), {n: 4, sag: .3, wild: .12}).map(q => [q[0], q[1], clamp(q[2], .08, p.h*.7)]), [.028, .008])
    for (i = 0, n = Math.round(46*p.r*W*(p.density || 1)*(g.phone ? .6 : 1)); i < n; i++){ var a = i*2.39996, k = Math.sqrt((i + .5)/n), x = Math.cos(a), y = Math.sin(a), l = R(), hill = p.h*(.35 + .5*(1 - k*k)*(1 + .5*g.noise(x*k*p.r*.8, y*k*W*.8, 3))); g.put('frond', [x*k*p.r - x*.3, y*k*W - y*.3, .05 + hill*l], [x + (R() - .5)*1.3, y + (R() - .5)*1.3, .25 + .5*R()*(1 - k)], {size: .6 + .5*R(), light: clamp(l - .15 + .4*R(), 0, 1), up: [(R() - .5)*.5, (R() - .5)*.5, 1]}) } }})
