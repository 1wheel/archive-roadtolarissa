// To New Jersey: a side elevation of the North River Tunnels and the Gateway tunnel, from Penn Station to the
// portal in North Bergen, cut along the south tube. West is on the left. Heights and depths are measured from
// sea level (NAVD88, within 0.1 m of mean sea level at the Battery) and drawn 3 times true scale, the same
// pivot as undercity.html. Long rows wrap, like lines of text.
// Data: data/hudson.json (prep/hudson_build.py; hudson.truth.md: PRR 1908 grades, FEIS reads for Gateway),
// data/ground.json (lidar bare earth, for the ground east of the 10th Ave portal).
// Frame: prep/frame.md (x m grid east, 8th Ave = 0; z m NAVD88).
(function(){
  var base = (document.currentScript && document.currentScript.src || '').replace(/tunnel\.js.*$/, '')
  var VE = 3, FT = 0.3048
  var C = { ink: '#1f1f1f', ink2: '#5a5a5a', water: '#d3e1ea', waterEdge: '#8faabd', silt: '#e4d9c0', rock: '#d2cdc2', earth: '#e9e4d8',
    njt: (window.PENN_PALETTE || {}).njt || '#d8651f', gw: '#1d3557', box: '#f4f2ec' }
  var root, D, G, lastW

  function init(){
    root = document.getElementById('tunnel')
    if (!root) return
    Promise.all(['hudson', 'ground'].map(function(n){ return fetch(base + 'data/' + n + '.json').then(function(r){ return r.json() }) }))
      .then(function(r){
        D = r[0]; G = decodeGround(r[1])
        draw()
        var tm
        window.addEventListener('resize', function(){ clearTimeout(tm); tm = setTimeout(function(){ if (root.clientWidth !== lastW) draw() }, 150) })
      })
      .catch(function(e){ console.error('tunnel', e && e.stack || e) })
  }

  // lidar bare earth along the tube line (y ~ 76), east of the portal
  function decodeGround(g){
    var bin = atob(g.z_b64), n = bin.length / 2, z = new Int16Array(n)
    for (var i = 0; i < n; i++) { var v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); z[i] = v > 32767 ? v - 65536 : v }
    return function(x, y){
      var c = Math.round((x - g.x0) / g.dx), r = Math.round((y - g.y0) / g.dx)
      if (c < 0 || c >= g.nx || r < 0 || r >= g.ny) return null
      return z[r * g.nx + c] / 10
    }
  }
  function interp(T, x){
    for (var i = 0; i < T.length - 1; i++) {
      var a = T[i], b = T[i + 1]
      if ((x - a[0]) * (x - b[0]) <= 0) return a[1] + (b[1] - a[1]) * (x - a[0]) / ((b[0] - a[0]) || 1)
    }
    return null
  }
  function f(v){ return Math.round(v * 10) / 10 }
  function esc(s){ return s.replace(/&/g, '&amp;') }

  function draw(){
    var W = root.clientWidth, narrow = W < 700
    lastW = W
    var tor = D.nrt.tor_table, ab = D.nrt.axis_above_tor, ro = D.nrt.r_out
    var gw = D.gateway.axis.map(function(p){ return [p[0], p[1]] }), rg = D.gateway.r_out
    var cut = D.cut.slice().sort(function(a, b){ return b[0] - a[0] })
    var cutT = cut.map(function(c){ return [c[0], c[2]] }), rockT = cut.map(function(c){ return [c[0], c[3]] })
    // ground: lidar east of the portal (the yard cut, then the street at Penn), the hudson.json section west of it
    function ground(x){
      if (x > -530) { var v = G(x, 76); return v == null ? 9.7 : v }
      return interp(cutT, x)
    }
    function rockAt(x){ return x > -530 ? null : interp(rockT, x) }
    function wetAt(x){ var c = cut.reduce(function(b, c){ return Math.abs(c[0] - x) < Math.abs(b[0] - x) ? c : b }, cut[0]); return x < -530 && c[4] }
    // rails east of the portal: Penn's rails (about -2.3 m) down to the portal grade (hudson.truth A2)
    var EAST = [[300, -2.3], [-250, -2.3], [-533.5, tor[0][1]]]
    function rail(x){ return x > -533.5 ? interp(EAST, x) : interp(tor, x) }

    // rows run east to west, each drawn with west on the left; the trip reads right to left, row after row
    // equal spans, so every row shares one left axis
    var rows = narrow
      ? [[300, -740], [-740, -1780], [-1780, -2820], [-2820, -3860], [-3860, -4900]]
      : [[300, -1434], [-1434, -3167], [-3167, -4900]]
    var L = narrow ? 38 : 64, R = narrow ? 12 : 14
    var span = Math.max.apply(null, rows.map(function(r){ return r[0] - r[1] })), k = (W - L - R) / span, kv = k * VE
    var lab = narrow ? 11 : 12

    var out = '', y = 0, placed = []
    var LABELS = [
      // x, z, text lines, anchor, dy (px), cls
      [137, 9.7, ['Penn Station'], 'middle', -8, 'b'],
      [-533.5, 2, ['10th Ave portal'], 'middle', -16, '', 'w'],
      [-533.5, -6, ['10th Ave portal'], 'middle', 16, '', 'n'], // phones: under the rails, off the 10th Ave tick
      [-761, 2, ['Manhattan shaft, 1903' + '\u2020'], 'middle', -12, ''],
      [-1050, 2.3, ['12th Ave shaft' + '\u2020'], 'middle', -12, 'g', 'w'],
      [-1072, 2.3, ['12th Ave shaft' + '\u2020'], 'end', -8, 'g', 'n'], // phones: west of the shaft, off the tubes
      [-1850, 0, ['Hudson River'], 'middle', 14, 'b'],
      [-1300, -10, ['river silt'], 'middle', 0, 'i'],
      // in the river, above the tubes: clear of the riverbed line and the Gateway band
      [-1590, -2, ['North River Tunnels, 1910'], 'middle', 12, 'o', 'w'],
      [-1510, 0, ['North River Tunnels,', 'opened 1910'], 'end', -21, 'o', 'n'], // phones: above the water line, off the band
      [-1640, -36, ['Gateway tunnel' + '\u2020' + ', under construction'], 'middle', 26, 'g', 'w'],
      [-1950, -40, ['Gateway tunnel' + '\u2020' + ', dashed, under construction,', 'its rails about 140 ft below sea level'], 'middle', 34, 'g', 'n'],
      [-2114, -27.6, ['Low point of the rails, about', '90 ft below sea level'], 'middle', -26, '', 'n'],
      // wide: in the water above the riverbed, with a short leader down to the rails
      [-2114, -27.6, ['Low point of the rails,', 'about 90 ft below sea level'], 'middle', 0, '', 'w', 'water'],
      [-2240, -40.7, ['Gateway rails about 140 ft', 'below sea level' + '\u2020'], 'middle', 22, 'g', 'w'],
      [-2510, 4, ['New Jersey shore'], 'middle', -8, ''],
      [-2778, 4, ['Weehawken shaft, now a vent'], 'middle', -12, ''],
      [-3260, 58, ['Bergen Hill, the Palisades'], 'middle', -10, ''],
      [-3950, 64, ['Under Bergen Hill'], 'middle', -12, '', 'n'], // phones: the row between the Palisades and the portal
      [-4613, 9, ['Bergen Hill portal'], 'middle', -12, '']
    ]
    rows.forEach(function(rw, ri){
      var x0 = rw[1], x1 = rw[0]
      var xs = []
      for (var x = x1; x >= x0; x -= 5) xs.push(x)
      var top = 12, bot = -20
      xs.forEach(function(x){
        var g0 = ground(x); if (g0 != null) top = Math.max(top, g0 + 4)
        var zg = interp(gw, x); if (zg != null) bot = Math.min(bot, zg - rg - 6)
        var zt = rail(x); if (zt != null) bot = Math.min(bot, zt - 6)
      })
      top = Math.max(top, 20)
      if (!narrow && x1 > -2300 && x0 < -2240) bot -= 14 // room under the Gateway band for its label
      var hasAve = x1 > -1100, head = (narrow ? 0 : 16) + (hasAve ? 16 : 0) + 8, post = ''
      // every row starts (its east end) at the same right edge, where the row above runs on
      var X = function(x){ return W - R - (x1 - x) * k }, XL = X(x0), Y = function(z){ return y + head + (top - z) * kv }
      var P = function(a){ return a.map(function(p){ return f(p[0]) + ',' + f(p[1]) }).join(' ') }
      var yb = Y(bot)
      var ytop = y + head - 6
      out += '<clipPath id="tn-clip-' + ri + '"><rect x="' + f(XL) + '" y="' + f(ytop) + '" width="' + f(X(x1) - XL) + '" height="' + f(yb - ytop) + '"/></clipPath><g clip-path="url(#tn-clip-' + ri + ')">'
      // ground: rock, with silt and fill over it where the rock line (hudson.json) is below the surface
      var gpts = xs.map(function(x){ return [X(x), Y(ground(x))] })
      out += '<polygon points="' + P(gpts.concat([[X(x0), yb + 2], [X(x1), yb + 2]])) + '" fill="' + C.rock + '"/>'
      var sx = xs.filter(function(x){ var r = rockAt(x); return r != null && r < ground(x) })
      if (sx.length) out += '<polygon points="' + P(sx.map(function(x){ return [X(x), Y(ground(x))] }).concat(sx.slice().reverse().map(function(x){ return [X(x), Y(rockAt(x))] }))) + '" fill="' + C.silt + '"/>'
      var wx = xs.filter(function(x){ return wetAt(x) })
      if (wx.length) {
        out += '<polygon points="' + P(wx.map(function(x){ return [X(x), Y(0)] }).concat(wx.slice().reverse().map(function(x){ return [X(x), Y(ground(x))] }))) + '" fill="' + C.water + '"/>'
        out += '<line x1="' + f(X(wx[0])) + '" x2="' + f(X(wx[wx.length - 1])) + '" y1="' + f(Y(0)) + '" y2="' + f(Y(0)) + '" stroke="' + C.waterEdge + '" stroke-width="1"/>'
      }
      out += '<polyline points="' + P(gpts) + '" fill="none" stroke="' + C.ink2 + '" stroke-width="1"/>'
      // sea level and depth lines, in feet
      ;[200, 150, 100, 50, 0, -50, -100, -150].forEach(function(ft){
        var yy = Y(ft * FT); if (yy < ytop + 4 || yy > yb - 2) return
        out += '<line x1="' + f(XL) + '" x2="' + f(W - R) + '" y1="' + f(yy) + '" y2="' + f(yy) + '" stroke="#fff" stroke-width="' + (ft ? .8 : 1.4) + '" opacity="' + (ft ? .75 : 1) + '"/>'
        post += '<line x1="' + f(XL - 4) + '" x2="' + f(XL) + '" y1="' + f(yy) + '" y2="' + f(yy) + '" stroke="#999"/>'
        post += '<text class="tn-s" x="' + f(XL - 6) + '" y="' + f(yy + 3.5) + '" text-anchor="end">' + (ft === 0 ? (narrow ? '0' : 'sea level') : (ft < 0 ? '−' : '+') + Math.abs(ft) + (narrow ? '' : ' ft')) + '</text>'
      })
      // Penn Station's box, street to rails
      if (x1 > 0) {
        out += '<rect x="' + f(X(0)) + '" y="' + f(Y(9.7)) + '" width="' + f(X(274) - X(0)) + '" height="' + f(Y(-3.6) - Y(9.7)) + '" fill="' + C.box + '" stroke="' + C.ink2 + '" stroke-width="1"/>'
      }
      // Gateway: two tubes side by side, drawn as one dashed band (under construction)
      var gt = [], gb = []
      xs.forEach(function(x){ var z = interp(gw, x); if (z != null) { gt.push([X(x), Y(z + rg)]); gb.push([X(x), Y(z - rg)]) } })
      if (gt.length) out += '<polygon points="' + P(gt.concat(gb.reverse())) + '" fill="rgba(255,255,255,.6)" stroke="' + C.gw + '" stroke-width="1.2" stroke-dasharray="4 2.5"/>'
      // west of the Bergen Hill portal the line runs out on an embankment, not in the air
      var emb = xs.filter(function(x){ return x < D.nrt.portal_x && rail(x) != null && ground(x) != null && rail(x) + ab - ro > ground(x) })
      if (emb.length > 1) out += '<polygon points="' + P(emb.map(function(x){ return [X(x), Y(rail(x) + ab - ro)] }).concat(emb.slice().reverse().map(function(x){ return [X(x), Y(ground(x)) + 1] }))) + '" fill="#c9bc9c" stroke="' + C.ink2 + '" stroke-width=".6"/>'
      // shafts
      D.shafts.forEach(function(s){
        var cx = s.cx, w = Math.max(3, (s.top_len || 10) * k)
        if (cx < x0 || cx > x1) return
        var zt = s.ztop != null ? s.ztop : ground(cx), zb = s.zbot != null ? s.zbot : interp(tor, cx) + ab + ro
        out += '<rect x="' + f(X(cx) - w / 2) + '" y="' + f(Y(zt)) + '" width="' + f(w) + '" height="' + f(Y(zb) - Y(zt)) + '" fill="#fff" stroke="' + C.ink2 + '" stroke-width=".8"/>'
      })
      D.gateway.items.forEach(function(it){
        if (it.kind !== 'shaft' || it.name !== '12th Ave shaft') return
        var cx = it.lx; if (cx < x0 || cx > x1) return
        // the shaft is drawn down to the top of the tubes it meets and left open at the bottom, so its dashes never
        // cross the Gateway band or the 1910 tubes
        var w = Math.max(3, 40 * k), zg = interp(gw, cx), zn = interp(tor, cx)
        var zb = Math.max(it.z0, zg != null ? zg + rg : -1e9, zn != null ? zn + ab + ro : -1e9)
        var sl = X(cx) - w / 2, sr = X(cx) + w / 2
        out += '<rect x="' + f(sl) + '" y="' + f(Y(it.z1)) + '" width="' + f(w) + '" height="' + f(Y(zb) - Y(it.z1)) + '" fill="#fff" fill-opacity=".75"/>'
        out += '<path d="M' + f(sl) + ',' + f(Y(zb)) + 'V' + f(Y(it.z1)) + 'H' + f(sr) + 'V' + f(Y(zb)) + '" fill="none" stroke="' + C.gw + '" stroke-width=".9" stroke-dasharray="3 2"/>'
      })
      // North River Tunnels: the 1910 tubes, and the tracks east of the portal
      var nt = [], nb = [], rl = []
      xs.forEach(function(x){
        if (x <= -533.5) { var z = interp(tor, x); if (z != null) { nt.push([X(x), Y(z + ab + ro)]); nb.push([X(x), Y(z + ab - ro)]) } }
        var r = rail(x); if (r != null && x >= -540) rl.push([X(x), Y(r)])
      })
      if (nt.length) out += '<polygon points="' + P(nt.concat(nb.reverse())) + '" fill="' + C.njt + '"/>'
      if (rl.length) out += '<polyline points="' + P(rl) + '" fill="none" stroke="' + C.njt + '" stroke-width="2.4"/>'
      out += '</g>' + post
      // avenues along the top of the first row(s)
      ;[['7th Ave', 274.2], ['8th Ave', 0], ['9th Ave', -274.4], ['10th Ave', -548.7], ['11th Ave', -823], ['12th Ave', -1097.9]].forEach(function(a){
        if (a[1] < x0 || a[1] > x1) return
        var gx = X(a[1]), gz = Y(ground(a[1]))
        var ay0 = y + head - 14
        // the tick stops at the top of the drawing, so it never runs through the labels inside it
        out += '<line x1="' + f(gx) + '" x2="' + f(gx) + '" y1="' + f(ay0 + 3) + '" y2="' + f(Math.min(gz, ytop + 2)) + '" stroke="#999" stroke-width=".8"/>'
        out += '<text class="tn-s" x="' + f(gx) + '" y="' + f(ay0) + '" text-anchor="middle">' + a[0] + '</text>'
        placed.push({ x0: gx - 24, x1: gx + 24, y0: ay0 - 11, y1: ay0 + 3 })
      })
      // row title: where this row starts and ends
      if (!narrow) out += '<text class="tn-row" x="' + f(XL) + '" y="' + f(y + 10) + '" text-anchor="start">' + ['Manhattan', 'Under the Hudson to Weehawken', 'Under Bergen Hill to North Bergen'][ri] + '</text>'
      // labels in this row
      LABELS.forEach(function(d){
        var x = d[0]; if (x < x0 || x > x1) return
        if (narrow && (d[5] === 'i' || d[6] === 'w')) return
        if (!narrow && d[6] === 'n') return
        var lx = X(x), ly = d[7] === 'water' ? Y(0) + lab + 1 : Y(d[1]) + d[4], cw = (narrow ? 5.9 : 6.4) * Math.max.apply(null, d[2].map(function(t){ return t.length }))
        var lh = lab + 2, h = d[2].length * lh
        var bx = function(){ return d[3] === 'middle' ? lx - cw / 2 : d[3] === 'end' ? lx - cw : lx }
        var b0 = bx(); if (b0 < XL + 2) lx += XL + 2 - b0; if (bx() + cw > X(x1) - 2) lx -= bx() + cw - X(x1) + 2
        var tries = [0, -lh, lh, -2 * lh, 2 * lh], ok = null
        for (var t = 0; t < tries.length && ok == null; t++) {
          var r = { x0: bx(), x1: bx() + cw, y0: ly + tries[t] - lab, y1: ly + tries[t] - lab + h }
          if (r.y0 < ytop - 22 || r.y1 > yb + (narrow ? 40 : 24)) continue
          if (!placed.some(function(q){ return r.x0 < q.x1 + 4 && r.x1 > q.x0 - 4 && r.y0 < q.y1 && r.y1 > q.y0 })) { ok = tries[t]; placed.push(r) }
        }
        if (ok == null) return
        ly += ok
        if (d[7] === 'water') { var ay0 = Y(d[1]); out += '<line x1="' + f(X(x)) + '" x2="' + f(X(x)) + '" y1="' + f(ly + lab + 6) + '" y2="' + f(ay0) + '" stroke="' + C.ink + '" stroke-width=".9"/><circle cx="' + f(X(x)) + '" cy="' + f(ay0) + '" r="2" fill="none" stroke="' + C.ink + '"/>' }
        d[2].forEach(function(t, j){
          out += '<text class="tn-l ' + d[5] + '" x="' + f(lx) + '" y="' + f(ly + j * (lab + 2)) + '" text-anchor="' + d[3] + '">' + esc(t) + '</text>'
        })
      })
      // the trip runs west: an arrow off the left end of a row, picked up at the right end of the next
      if (ri < rows.length - 1) {
        var ay = Y(rail(x0) + ab)
        out += '<path d="M' + f(XL + 1) + ',' + f(ay) + 'l8,-5v10Z" fill="' + C.njt + '"/>'
      }
      if (ri > 0) {
        var by = Y(rail(x1) + ab), bx = X(x1)
        out += '<path d="M' + f(bx - 9) + ',' + f(by) + 'l8,-5v10Z" fill="' + C.njt + '"/>'
      }
      y = yb + (narrow ? 40 : 30)
    })
    var foot = narrow
      ? ['West is to the left. Heights and depths from', 'sea level, in feet, drawn 3 times true scale.']
      : ['West is to the left. Heights and depths are measured from sea level, in feet, and drawn 3 times true scale. The rows run on from one to the next.']
    foot.forEach(function(t, j){ out += '<text class="tn-s" x="' + L + '" y="' + f(y + j * 15) + '">' + t + '</text>' })
    y += foot.length * 15
    root.innerHTML = '<svg class="tn" width="' + W + '" height="' + Math.ceil(y + 4) + '" viewBox="0 0 ' + W + ' ' + Math.ceil(y + 4) + '">' + out + '</svg>' +
      '<p class="tn-cap">Every NJ Transit train to New Jersey leaves Penn heading west and enters one of the two North River Tunnels at 10th Ave. They are single-track tubes, opened in 1910. The Gateway tunnel, dashed, is being built beside and below them' + '†' + '.</p>'
  }

  var css = document.createElement('style')
  css.textContent = '#tunnel .tn{ display: block; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; }' +
    '#tunnel .tn text{ paint-order: stroke; stroke: #fff; stroke-width: 2px; stroke-opacity: .85; stroke-linejoin: round; fill: #222; }' +
    '#tunnel .tn-s{ font-size: 11px; fill: #555 !important; }' +
    '#tunnel .tn-row{ font-size: 11px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; fill: #555 !important; }' +
    '#tunnel .tn-l{ font-size: 12px; }' +
    '#tunnel .tn-l.b{ font-weight: 700; }' +
    '#tunnel .tn-l.o{ font-weight: 700; fill: #b4500f !important; }' +
    '#tunnel .tn-l.g{ fill: #1d3557 !important; }' +
    '#tunnel .tn-l.i{ font-style: italic; fill: #7a6d52 !important; }' +
    '#tunnel .tn-cap{ font-size: 13px; color: #555; max-width: 680px; line-height: 1.45; margin: 6px 0 0; }' +
    '@media (max-width: 699px){ #tunnel .tn-l{ font-size: 11px; } }'
  document.head.appendChild(css)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()
})()
