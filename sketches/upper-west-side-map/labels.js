// Lettering on a 2d canvas over the map. place() runs when the view settles: labels already up keep their
// spot if it still works, then new ones fill in, street names on stretches not hidden by buildings.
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
  // measured once at 100 px and scaled, so sizes can follow the zoom smoothly
  function width(font, t, sp, s){ var k = font(100) + t; if (meas[k] == null){ ctx.font = font(100); meas[k] = ctx.measureText(t).width/100 } return meas[k]*s + (sp || 0)*s*t.length }
  var STF = s => `600 ${s}px Franklin`, FADE = 220, now = () => performance.now()
  var OFF = {lm: 0, bd: 0, sh: 0, fd: 1}, TRY = [(w, h) => [[0, -h/2 - 3], [0, h*.6], [w*.6 + 4, -h*.3], [-w*.6 - 4, -h*.3], [0, -h*1.3]], (w, h) => [[w/2 + 6, 0], [-w/2 - 6, 0]], (w, h) => [[0, 0], [0, -h], [0, h]]]
  // where and how big a label is for this camera
  function shape(q, c){
    var k = q.k, s = q.st ? Math.min(q.st.a ? 16 : 14, Math.max(9.5, (q.st.a ? 44 : 36)/c.px*.75)) : Math.max(k.min, Math.min(k.max, k.ft/c.px)), sp = q.st ? .04 : k.sp, font = q.st ? STF : k.font
    var w = Math.max(...q.ls.map(t => width(font, t, sp, s))), h = q.ls.length*s*1.05, p = project(c, q.x, q.y, q.z), ang = 0; if (q.d && q.d.k == 'sub') w += q.d.s.length*s*1.15 + 3
    if (q.x2 != null){ var e = project(c, q.x2, q.y2, q.z); ang = Math.atan2(e[1] - p[1], e[0] - p[0]); if (q.fl == null) q.fl = Math.cos(ang) < 0; else if (Math.cos(ang)*(q.fl ? -1 : 1) < -.2) q.fl = !q.fl; if (q.fl) ang += Math.PI }
    var o = q.st ? [0, 0] : TRY[OFF[q.d.k] == null ? 2 : OFF[q.d.k]](w, h)[q.t]
    return {s, w, h, ang, x: p[0] + o[0], y: p[1] + o[1], ox: o[0], font: font(s), sp: sp || 0}
  }
  function boxes(g, n){ var bs = [], ca = Math.cos(g.ang), sa = Math.sin(g.ang), m = Math.min(g.w, g.h); if (n < 2) return [[g.x - g.w/2 - 1, g.y - g.h/2, g.x + g.w/2 + 1, g.y + g.h/2]]
    for (var i = 0; i < n; i++){ var u = (i/(n - 1) - .5)*(g.w - m); bs.push([g.x + u*ca - m/2, g.y + u*sa - m/2, g.x + u*ca + m/2, g.y + u*sa + m/2]) } return bs }

  // Labels stay where they are for as long as that spot works. Anything that has to change fades
  function place(c, id){
    var out = [], grid = [], old = new Map(placed.filter(q => !q.out).map(q => [q.key, q])), kept = {}, had = new Map(); old.forEach(q => q.d && had.set(q.d.i, q))
    var hit = b => grid.some(g => b[0] < g[2] && b[2] > g[0] && b[1] < g[3] && b[3] > g[1]), mx = c.w*.3, my = c.h*.3, inside = b => b[2] > -mx && b[0] < c.w + mx && b[3] > -my && b[1] < c.h + my
    var sx = id.w/c.w, sy = id.h/c.h, open = (x, y) => { var i = Math.floor(x*sx), j = id.h - 1 - Math.floor(y*sy); return i < 0 || j < 0 || i >= id.w || j >= id.h ? 0 : [0, 1, .45][id.m[j*id.w + i]] }
    var clear = (x, y, ang, w, s) => { var nx = -Math.sin(ang), ny = Math.cos(ang), sc = 0, n = 0; for (var q = -.5; q <= .5; q += .1) for (var v = -1; v <= 1; v++){ sc += open(x + Math.cos(ang)*q*w + nx*v*s*.38, y + Math.sin(ang)*q*w + ny*v*s*.38); n++ } return sc/n }
    var add = q => { var o = old.get(q.key); if (o) q = o; else q.t0 = now(); out.push(q); return q }
    var order = data.labels.map((d, i) => Object.assign({i}, d)).sort((a, b) => a.p - b.p || had.has(b.i) - had.has(a.i))
    function point(d){
      var k = KIND[d.k], was = had.get(d.i); if (k.hide && k.ft/c.px < k.hide*(was ? .85 : 1)) return
      var ts = TRY[OFF[d.k] == null ? 2 : OFF[d.k]](1, 1).map((_, i) => i); if (was) ts = [was.t].concat(ts.filter(t => t != was.t))
      for (var t of ts){
        var q = {key: d.i + '_' + t, d, k, t, ls: (k.caps ? d.n.toUpperCase() : d.n).split('|'), x: d.x, y: d.y, z: d.z}; if (d.k == 'area') q.x2 = d.x + 48.3, q.y2 = d.y + 87.5
        var bs = boxes(shape(q, c), q.x2 == null ? 1 : 9); if (!bs.some(inside) || bs.some(hit)) continue
        grid.push(...bs); add(q); return
      }
    }
    order.filter(d => d.p <= 1).forEach(point)
    data.streets.forEach((st, si) => {
      var raw = (st.a ? 44 : 36)/c.px, mine = [...old.values()].filter(q => q.st == st); if (raw < (mine.length ? 6.8 : 7.5)) return
      var got = [], gap = Math.max(430, c.w*.42), cand = [], g0 = shape({st, ls: [st.n], x: 0, y: 0, z: 0}, c), w = g0.w, s = g0.s
      mine.forEach(q => {
        var g = shape(q, c), off = g.x < w/2 || g.x > c.w - w/2 || g.y < 12 || g.y > c.h - 12; if (!inside([g.x, g.y, g.x, g.y]) || !off && clear(g.x, g.y, g.ang, g.w, g.s) < .62 || got.some(p => Math.hypot(p[0] - g.x, p[1] - g.y) < gap*.55)) return
        var bs = boxes(g, 7); if (bs.some(hit)) return; got.push([g.x, g.y]); grid.push(...bs); add(q)
      })
      st.l.forEach(l => {
        var P = []; for (var i = 0; i < l.length; i += 2) P.push(project(c, l[i], l[i + 1]))
        var L = 0, seg = []; for (i = 1; i < P.length; i++){ var d = Math.hypot(P[i][0] - P[i-1][0], P[i][1] - P[i-1][1]); seg.push([L, d, i]); L += d }
        var at = u => { u = Math.max(0, Math.min(L, u)); var g = seg.find(g => u <= g[0] + g[1]) || seg[seg.length - 1], t = g[1] ? (u - g[0])/g[1] : 0, a = P[g[2]-1], b = P[g[2]]; return [a[0] + (b[0] - a[0])*t, a[1] + (b[1] - a[1])*t, l[g[2]*2-2] + (l[g[2]*2] - l[g[2]*2-2])*t, l[g[2]*2-1] + (l[g[2]*2+1] - l[g[2]*2-1])*t] }
        if (L < w*1.1) return
        for (var u = w/2; u <= L - w/2; u += 14){
          var m = at(u); if (m[0] < w*.35 || m[0] > c.w - w*.35 || m[1] < 12 || m[1] > c.h - 12) continue
          if (got.some(g => Math.hypot(g[0] - m[0], g[1] - m[1]) < gap)) continue
          var a = at(u - w/2), b = at(u + w/2), chord = Math.hypot(b[0] - a[0], b[1] - a[1]); if (chord < w*.985) continue
          var sc = clear(m[0], m[1], Math.atan2(b[1] - a[1], b[0] - a[0]), w, s); if (sc > .8) cand.push({sc: sc - Math.hypot(m[0] - c.w/2, m[1] - c.h/2)/9000, m, a, b})
        }
      })
      cand.sort((a, b) => b.sc - a.sc)
      for (var e of cand){
        if (got.length > 3) break; if (got.some(g => Math.hypot(g[0] - e.m[0], g[1] - e.m[1]) < gap)) continue
        var q = {key: 's' + si + '_' + e.m[2].toFixed(0) + '_' + e.m[3].toFixed(0), st, ls: [st.n], x: e.m[2], y: e.m[3], z: 0, x2: e.m[2] + (e.b[2] - e.a[2])/2, y2: e.m[3] + (e.b[3] - e.a[3])/2}, bs = boxes(shape(q, c), 7); if (bs.some(hit)) continue
        got.push(e.m); grid.push(...bs); add(q)
      }
    })
    order.filter(d => d.p > 1).forEach(point)
    var keep = new Set(out), t = now(); placed.forEach(q => { if (!keep.has(q)){ q.out = q.out || t; if (t - q.out < FADE) out.push(q) } }); placed = out; api.n = keep.size
  }
  var again
  function draw(c, dpr){
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, c.w, c.h); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
    var t = now(), busy = false, still = window.lowest // the screenshot server wants no fades
    placed.forEach(q => {
      var al = still ? +!q.out : Math.min(1, (t - q.t0)/FADE)*(q.out ? Math.max(0, 1 - (t - q.out)/FADE) : 1); if (al < 1 && !(q.out && al == 0)) busy = !still; if (al <= 0) return
      var g = shape(q, c), k = q.k; if (g.x < -200 || g.y < -60 || g.x > c.w + 200 || g.y > c.h + 60) return
      ctx.save(); ctx.globalAlpha = al; ctx.translate(g.x, g.y); if (g.ang) ctx.rotate(g.ang)
      ctx.font = g.font; if (g.sp && 'letterSpacing' in ctx) ctx.letterSpacing = g.sp*g.s + 'px'
      ctx.fillStyle = q.st ? '#3a342c' : q.d.n == 'Hudson River' ? '#5480ad' : k.c; ctx.strokeStyle = q.d && q.d.k == 'area' ? 'rgba(255,255,255,.0)' : 'rgba(255,255,255,.88)'; ctx.lineWidth = q.st ? 2.5 : 3.2
      if (q.d && q.d.k == 'sub'){
        var r = g.s*.56, x0 = -g.w/2 + r; ctx.font = `800 ${g.s*.82}px Franklin`
        q.d.s.split('').forEach(b => { ctx.beginPath(); ctx.arc(x0, 0, r + 1.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.beginPath(); ctx.arc(x0, 0, r, 0, 7); ctx.fillStyle = BUL[b]; ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(b, x0, .5); x0 += r*2 + 1.5 })
        ctx.font = g.font; ctx.textAlign = 'left'; ctx.fillStyle = k.c; ctx.strokeText(q.ls[0], x0 - r + 3, .5); ctx.fillText(q.ls[0], x0 - r + 3, .5)
      } else {
        if (k && k.dot){ ctx.beginPath(); ctx.arc(-g.ox, 0, 3, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,.88)'; ctx.lineWidth = 3.2 }
        q.ls.forEach((t, i) => { var yy = (i - (q.ls.length - 1)/2)*g.s*1.05; ctx.strokeText(t, 0, yy); ctx.fillText(t, 0, yy) })
      }
      ctx.restore()
    })
    cancelAnimationFrame(again); if (busy) again = requestAnimationFrame(() => draw(c, dpr))
  }
  var api = {place, draw, project, n: 0, spots: c => placed.filter(q => !q.out).map(q => { var g = shape(q, c); return [q.key, g.x, g.y, g.s] })}; return api
}
