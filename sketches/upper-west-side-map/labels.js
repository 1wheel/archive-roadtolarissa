// Lettering on a 2d canvas over the map. place() runs when the view settles: it picks what fits,
// biggest names first, and puts street names on stretches of street that aren't hidden by buildings.
window.makeLabels = function(canvas, data, height){
  var ctx = canvas.getContext('2d'), placed = [], meas = {}
  var KIND = { // size in feet on the drawing, min and max css px, ink
    area: {ft: 95, min: 13, max: 44, font: s => `${s}px Caslon`, sp: .32, c: '#5c7f6c', caps: 1},
    hood: {ft: 70, min: 12, max: 30, font: s => `${s}px Caslon`, sp: .3, c: '#3d362d', caps: 1},
    lm: {ft: 30, min: 10, max: 17, font: s => `800 ${s}px Franklin`, c: '#1f1a15'},
    bd: {ft: 19, min: 9, max: 14, hide: 7, font: s => `600 ${s}px Franklin`, c: '#4b4339'},
    sh: {ft: 24, min: 9.5, max: 15, hide: 6, font: s => `800 ${s}px Franklin`, c: '#7a4c84'},
    fd: {ft: 14, min: 9, max: 13, hide: 7.5, font: s => `600 ${s}px Franklin`, c: '#7a4c84', dot: 1},
    pk: {ft: 20, min: 9, max: 14, hide: 6, font: s => `700 ${s}px Franklin`, c: '#3f7a5c'},
    sub: {ft: 26, min: 10, max: 15, hide: 3, font: s => `700 ${s}px Franklin`, c: '#1f1a15'}
  }
  var BUL = {A: '#2a5caa', B: '#e8702a', C: '#2a5caa', D: '#e8702a', 1: '#d8372c', 2: '#d8372c', 3: '#d8372c'}
  // z is height above the ground there
  function project(c, x, y, z){
    var f = x*c.f[0] + y*c.f[1]; z = (z || 0) + height(x, y)
    return [c.w/2 + (x*c.r[0] + y*c.r[1] - c.cx)/c.px, c.h/2 - (f*c.sp + z*c.ze*c.cp - c.cy)/c.px]
  }
  function width(font, t, sp, s){ var k = font + t; if (meas[k] == null){ ctx.font = font; meas[k] = ctx.measureText(t).width } return meas[k] + (sp || 0)*s*t.length }

  function place(c, id){
    var out = [], grid = [...document.querySelectorAll('#info, #panel:not([hidden])')].map(d => { var b = d.getBoundingClientRect(); return [b.left - 6, b.top - 6, b.right + 6, b.bottom + 6] }), old = new Map(placed.map(d => [d.key, d]))
    var hit = b => grid.some(g => b[0] < g[2] && b[2] > g[0] && b[1] < g[3] && b[3] > g[1]), inside = b => b[2] > 0 && b[0] < c.w && b[3] > 0 && b[1] < c.h
    var sx = id.w/c.w, sy = id.h/c.h, open = (x, y) => { var i = Math.floor(x*sx), j = id.h - 1 - Math.floor(y*sy); return i < 0 || j < 0 || i >= id.w || j >= id.h ? 0 : [0, 1, .45][id.m[j*id.w + i]] }
    var order = data.labels.map((d, i) => Object.assign({i}, d)).sort((a, b) => a.p - b.p)
    function point(d){
      var k = KIND[d.k], raw = k.ft/c.px; if (k.hide && raw < k.hide) return
      var s = Math.max(k.min, Math.min(k.max, raw)), font = k.font(s), ls = (k.caps ? d.n.toUpperCase() : d.n).split('|'), w = Math.max(...ls.map(t => width(font, t, k.sp, s))), h = ls.length*s*1.05
      if (d.k == 'sub') w += d.s.length*s*1.15 + 3
      var p = project(c, d.x, d.y, d.z), ang = 0
      if (d.k == 'area'){ var q = project(c, d.x + .483*100, d.y + .875*100); ang = Math.atan2(q[1] - p[1], q[0] - p[0]); if (Math.cos(ang) < 0) ang += Math.PI }
      var tries = d.k == 'lm' || d.k == 'bd' || d.k == 'sh' ? [[0, -h/2 - 3], [0, h*.6], [w*.6 + 4, -h*.3], [-w*.6 - 4, -h*.3], [0, -h*1.3]] : d.k == 'fd' ? [[w/2 + 6, 0], [-w/2 - 6, 0]] : [[0, 0], [0, -h], [0, h]]
      for (var t of tries){
        var x = p[0] + t[0], y = p[1] + t[1], ca = Math.abs(Math.cos(ang)), sa = Math.abs(Math.sin(ang)), n = ang ? 9 : 1, bs = []
        for (var i = 0; i < n; i++){ var u = n == 1 ? 0 : (i/(n - 1) - .5)*(w - h), bw = n == 1 ? w : h; bs.push([x + u*Math.cos(ang) - bw/2 - 1, y + u*Math.sin(ang) - h/2, x + u*Math.cos(ang) + bw/2 + 1, y + u*Math.sin(ang) + h/2]) }
        if (!bs.some(inside) || bs.some(hit)) continue
        grid.push(...bs); out.push({key: d.i, d, k, s, font, ls, ang, x: d.x, y: d.y, z: d.z, ox: t[0], oy: t[1], w}); return
      }
    }
    order.filter(d => d.p <= 1).forEach(point)
    // streets
    var near = {}
    data.streets.forEach((st, si) => {
      var raw = (st.a ? 44 : 36)/c.px; if (raw < 7.5) return
      var s = Math.min(st.a ? 16 : 14, Math.max(9.5, raw*.75)), font = `600 ${s}px Franklin`, w = width(font, st.n, .04, s), cand = []
      st.l.forEach((l, li) => {
        var P = []; for (var i = 0; i < l.length; i += 2) P.push(project(c, l[i], l[i + 1]))
        var L = 0, seg = []; for (i = 1; i < P.length; i++){ var d = Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]); seg.push([L, d, i]); L += d }
        var at = u => { u = Math.max(0, Math.min(L, u)); var g = seg.find(g => u <= g[0] + g[1]) || seg[seg.length - 1], t = g[1] ? (u - g[0])/g[1] : 0, a = P[g[2]-1], b = P[g[2]]; return [a[0] + (b[0] - a[0])*t, a[1] + (b[1] - a[1])*t, l[g[2]*2-2] + (l[g[2]*2] - l[g[2]*2-2])*t, l[g[2]*2-1] + (l[g[2]*2+1] - l[g[2]*2-1])*t] }
        if (L < w*1.1) return
        for (var u = w/2; u <= L - w/2; u += 14){
          var m = at(u); if (m[0] < w*.35 || m[0] > c.w - w*.35 || m[1] < 12 || m[1] > c.h - 12) continue
          var a = at(u - w/2), b = at(u + w/2), chord = Math.hypot(b[0] - a[0], b[1] - a[1]); if (chord < w*.985) continue
          var ang = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(ang), ny = Math.cos(ang), sc = 0, n = 0
          for (var q = -.5; q <= .5; q += .1) for (var v = -1; v <= 1; v++){ sc += open(m[0] + Math.cos(ang)*q*w + nx*v*s*.38, m[1] + Math.sin(ang)*q*w + ny*v*s*.38); n++ }
          sc /= n; if (sc > .8) cand.push({sc: sc - Math.hypot(m[0] - c.w/2, m[1] - c.h/2)/9000, m, ang: Math.cos(ang) < 0 ? ang + Math.PI : ang})
        }
      })
      cand.sort((a, b) => b.sc - a.sc); var got = []
      for (var q of cand){
        if (got.some(g => Math.hypot(g[0] - q.m[0], g[1] - q.m[1]) < Math.max(430, c.w*.42))) continue
        var bs = []; for (var i = 0; i < 7; i++){ var u = (i/6 - .5)*(w - s); bs.push([q.m[0] + u*Math.cos(q.ang) - s/2, q.m[1] + u*Math.sin(q.ang) - s/2, q.m[0] + u*Math.cos(q.ang) + s/2, q.m[1] + u*Math.sin(q.ang) + s/2]) }
        if (bs.some(hit)) continue
        got.push(q.m); grid.push(...bs); out.push({key: 's' + si + '_' + got.length, st, s, font, ls: [st.n], ang: q.ang, dir: 1, x: q.m[2], y: q.m[3], z: 0, ox: 0, oy: 0, w, a0: q.ang})
        if (got.length > 3) break
      }
    })
    order.filter(d => d.p > 1).forEach(point)
    placed = out; api.n = out.length
  }
  function draw(c, dpr){
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, c.w, c.h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
    var bear = Math.atan2(c.f[0], c.f[1])
    placed.forEach(q => {
      if (q.bear == null) q.bear = bear, q.px = c.px
      var p = project(c, q.x, q.y, q.z), k = q.k, x = p[0] + q.ox, y = p[1] + q.oy
      if (x < -200 || y < -60 || x > c.w + 200 || y > c.h + 60) return
      var turned = Math.abs(Math.sin((bear - q.bear)/2)); if (q.ang && turned > .02) { ctx.globalAlpha = Math.max(0, 1 - turned*12); if (!ctx.globalAlpha) { ctx.globalAlpha = 1; return } }
      ctx.save(); ctx.translate(x, y); if (q.ang) ctx.rotate(q.ang)
      ctx.font = q.font; var sp = q.st ? .04 : k.sp || 0; if (sp && 'letterSpacing' in ctx) ctx.letterSpacing = sp*q.s + 'px'
      ctx.fillStyle = q.st ? '#3a342c' : q.d.n == 'Hudson River' ? '#5480ad' : k.c; ctx.strokeStyle = q.d && q.d.k == 'area' ? 'rgba(255,255,255,.0)' : 'rgba(255,255,255,.88)'; ctx.lineWidth = q.st ? 2.5 : 3.2
      if (q.d && q.d.k == 'sub'){
        var r = q.s*.56, x0 = -q.w/2 + r; ctx.font = `800 ${q.s*.82}px Franklin`
        q.d.s.split('').forEach(b => { ctx.beginPath(); ctx.arc(x0, 0, r + 1.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.beginPath(); ctx.arc(x0, 0, r, 0, 7); ctx.fillStyle = BUL[b]; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(b, x0, .5); x0 += r*2 + 1.5 })
        ctx.font = q.font; ctx.textAlign = 'left'; ctx.fillStyle = k.c; ctx.strokeText(q.ls[0], x0 - r + 3, .5); ctx.fillText(q.ls[0], x0 - r + 3, .5)
      } else {
        if (k && k.dot){ ctx.beginPath(); ctx.arc(-q.ox, 0, 3, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.88)'; ctx.lineWidth = 3.2 }
        q.ls.forEach((t, i) => { var yy = (i - (q.ls.length - 1)/2)*q.s*1.05; ctx.strokeText(t, 0, yy); ctx.fillText(t, 0, yy) })
      }
      ctx.restore(); ctx.globalAlpha = 1
    })
  }
  var api = {place, draw, project, n: 0}; return api
}
