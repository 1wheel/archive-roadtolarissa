// style-beck: homage to Harry Beck's London Underground diagram (1933). Every data-vis piece in
// Full Disclosure (2026) that MoMA had shown before is a line; pieces with the same itinerary share
// one line. Pieces and earlier showings: data/fd-units.json (data/build_fd-units.py, story/F_thennow.py's
// 22, split catalog pairs folded, loans included, Wind Map out). Shows are stations, evenly spaced in date order (Beck's trick:
// topology, not distance). Rings mark interchanges. The river splits shows Paola Antonelli
// curated (north bank) from the rest. Layout is annealed once per orientation, then frozen
// with its labels.
window.views = window.views || {}
var BECK_SRC = document.currentScript && document.currentScript.src
window.views['style-beck'] = function(sel, data, fdu){
  if (!fdu) return fetch(new URL('../data/fd-units.json', BECK_SRC || location.href)).then(r => r.json())
    .then(fdu => window.views['style-beck'](sel, data, fdu))
  var FD = '5926'
  var COLORS = ['#DC241F', '#0019A8', '#00782A', '#B36305', '#9B0056', '#000000', '#0098D4',
    '#EF7B10', '#00A4A7', '#A0A5A9', '#F3A9BB', '#FFD300', '#84B817', '#6950A1']
  var FONT = "'Gill Sans', 'Gill Sans MT', 'Johnston', Calibri, 'Trebuchet MS', sans-serif"
  var RIVER = '#a9d6f2', INK = '#10257a'

  var shows = data.shows || [], works = {}
  fdu.units.forEach(u => works[u.unit] = {title: u.title, year_made: ((data.works || {})[u.wid] || {}).year_made || u.made, shows: u.prior.concat([FD])})
  var showById = {}
  shows.forEach(s => showById[s.id] = s)

  function when(s){
    var m = String((s && s.start) || '').match(/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/)
    if (m) return new Date(+m[1], m[2] ? m[2] - 1 : 6, m[3] ? +m[3] : (m[2] ? 15 : 1))
    return s && s.year ? new Date(s.year, 6, 1) : null
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function showName(s){
    var t = String(s.title || s.id).replace(/\s*\(.*?\)\s*/g, ' ').trim()
    var m = t.match(/^(\d+|Gallery \d+):\s*(.*)$/)
    if (m) return (/^\d+$/.test(m[1]) ? 'Gallery ' + m[1] : m[1]) + ': ' + m[2].split(/:| — /)[0].trim()
    return t.split(/:| — /)[0].trim()
  }
  function workName(t){ return String(t || '').replace(/\s*\(.*?\)/g, '').split(/:| from the | from /)[0].trim() }
  function year(s){ var d = when(s); return d ? d.getFullYear() : '' }
  function antonelli(s){ return (s.curators || []).some(c => /antonelli/i.test(c)) }

  sel.html('').classed('bk-view', true)
  var title = sel.append('h3').text('Every line into Full Disclosure')
  sel.append('div.bk-credit').text('after Harry Beck, London Underground map, 1933')
  if (!showById[FD]) return

  // lines = distinct itineraries of returning Full Disclosure works
  var byKey = {}
  Object.keys(works).forEach(id => {
    var w = works[id]
    var ss = (w.shows || []).filter(s => showById[s] && when(showById[s]))
    if (ss.indexOf(FD) < 0) return
    ss = ss.filter((s, i) => ss.indexOf(s) == i)
      .sort((a, b) => when(showById[a]) - when(showById[b]) || (a < b ? -1 : 1))
    ss = ss.slice(0, ss.indexOf(FD) + 1)
    if (ss.length < 2) return
    var k = ss.join('>')
    ;(byKey[k] = byKey[k] || {stops: ss, works: []}).works.push(id)
  })
  var lines = Object.values(byKey)
  if (!lines.length) return
  lines.forEach(l => {
    var names = []
    l.works.forEach(id => { var n = workName(works[id].title); if (names.indexOf(n) < 0) names.push(n) })
    l.name = names[0] + (names.length > 1 ? ' +' + (l.works.length - 1) : l.works.length > 1 ? ' ×' + l.works.length : '')
  })
  lines.sort((a, b) => b.stops.length - a.stops.length || when(showById[a.stops[0]]) - when(showById[b.stops[0]]) || (a.name < b.name ? -1 : 1))
  lines.forEach((l, i) => {
    l.i = i
    l.key = l.stops.join('>')
    l.color = COLORS[i % COLORS.length]
    var hsl = d3.hsl(l.color)
    l.text = d3.hsl(l.color).l > .6 || (hsl.h > 40 && hsl.h < 70) ? d3.hsl(hsl.h, hsl.s, .36) + '' : l.color
  })
  var nFD = Object.keys(works).filter(id => (works[id].shows || []).indexOf(FD) > -1).length
  var nRet = d3.sum(lines, l => l.works.length), byOrigin = {}
  lines.forEach(l => byOrigin[l.stops[0]] = (byOrigin[l.stops[0]] || 0) + l.works.length)
  var top = Object.keys(byOrigin).sort((a, b) => byOrigin[b] - byOrigin[a])[0]
  title.text(nRet + ' of Full Disclosure’s ' + nFD + ' data-vis works had shown before; ' + byOrigin[top] + ' left from ' +
    showName(showById[top]).replace(/^Design and the /, '') + ', ' + year(showById[top]))
  var stIds = {}
  lines.forEach(l => l.stops.forEach(s => stIds[s] = 1))
  var stations = Object.keys(stIds).map(id => showById[id])
    .sort((a, b) => when(a) - when(b) || (a.id < b.id ? -1 : 1))
    .map((s, col) => ({id: s.id, show: s, col: col, north: antonelli(s), fd: s.id == FD,
      lines: lines.filter(l => l.stops.indexOf(s.id) > -1), name: showName(s), year: year(s)}))
  var stById = {}
  stations.forEach(s => stById[s.id] = s)
  var edges = []
  lines.forEach(l => l.stops.slice(1).forEach((b, i) => edges.push({l: l, a: stById[l.stops[i]], b: stById[b], key: l.stops[i] + '>' + b})))
  var edgeKeys = edges.map(e => e.key).filter((k, i, a) => a.indexOf(k) == i)

  var tt = d3.select('body').selectAll('.bk-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip bk-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, w = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + w > window.innerWidth + window.pageXOffset - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  var canvas = document.createElement('canvas').getContext('2d')
  function measure(t, size, bold){ canvas.font = (bold ? '600 ' : '') + size + 'px ' + FONT; return canvas.measureText(t).width * 1.04 + t.length * .4 }
  function wrap(t, maxW, size, bold){
    var out = [], cur = ''
    t.split(' ').forEach(w => {
      var nxt = cur ? cur + ' ' + w : w
      if (cur && measure(nxt, size, bold) > maxW){ out.push(cur); cur = w } else cur = nxt
    })
    if (cur) out.push(cur)
    return out
  }
  function rng(seed){ return function(){ seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

  // geometry helpers in flow space: u runs with time, v across
  function segHit(s, t){
    function o(ax, ay, bx, by, cx, cy){ return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) }
    var d1 = o(t.x1, t.y1, t.x2, t.y2, s.x1, s.y1), d2 = o(t.x1, t.y1, t.x2, t.y2, s.x2, s.y2)
    var d3_ = o(s.x1, s.y1, s.x2, s.y2, t.x1, t.y1), d4 = o(s.x1, s.y1, s.x2, s.y2, t.x2, t.y2)
    return ((d1 > 1e-6 && d2 < -1e-6) || (d1 < -1e-6 && d2 > 1e-6)) && ((d3_ > 1e-6 && d4 < -1e-6) || (d3_ < -1e-6 && d4 > 1e-6))
  }
  function segBox(s, b){
    var t0 = 0, t1 = 1, dx = s.x2 - s.x1, dy = s.y2 - s.y1
    var p = [-dx, dx, -dy, dy], q = [s.x1 - b.u0, b.u1 - s.x1, s.y1 - b.v0, b.v1 - s.y1]
    for (var i = 0; i < 4; i++){
      if (p[i] == 0){ if (q[i] < 0) return false }
      else {
        var r = q[i] / p[i]
        if (p[i] < 0){ if (r > t1) return false; if (r > t0) t0 = r }
        else { if (r < t0) return false; if (r < t1) t1 = r }
      }
    }
    return true
  }
  function boxBox(a, b){ return a.u0 < b.u1 && b.u0 < a.u1 && a.v0 < b.v1 && b.v0 < a.v1 }

  function layout(P){
    var g = P.g, ringR = P.ringR, riverH = P.riverH
    stations.forEach(s => {
      var n = s.lines.length
      s.minR = Math.ceil(((n - 1) / 2 * g + ringR + riverH + 6) / g)
      var size = s.fd ? P.fs + 3 : P.fs
      var nameLines = P.horiz ? wrap(s.name.toUpperCase(), s.fd ? 1e9 : P.maxW, size, s.fd) : [s.name.toUpperCase()]
      if (!P.horiz && measure(nameLines[0], size, s.fd) > P.maxW) nameLines = wrap(s.name.toUpperCase(), P.maxW, size, s.fd)
      s.txt = nameLines.concat([String(s.year)])
      s.size = size
      s.tw = d3.max(s.txt, (t, i) => measure(t, i == s.txt.length - 1 ? P.fs - 1 : size, s.fd && i < s.txt.length - 1))
      s.th = (s.txt.length - 1) * size * 1.08 + (P.fs - 1) * 1.15
    })

    var banks = [['curated by Paola Antonelli', -1], ['other or uncredited curators', 1]].map(d => {
      var w = measure(d[0], P.fs - .5, 0) + 4, h = P.fs + 2, u0 = stations[0].col * P.colW
      var box = P.horiz ? {u0: u0 + P.colW * .45, u1: u0 + P.colW * .45 + w, v0: d[1] < 0 ? -P.riverH - 3 - h : P.riverH + 3, v1: d[1] < 0 ? -P.riverH - 3 : P.riverH + 3 + h}
        : {u0: u0 - P.colW * .9 - h / 2, u1: u0 - P.colW * .9 + h / 2, v0: d[1] < 0 ? -P.riverH - 7 - w : P.riverH + 7, v1: d[1] < 0 ? -P.riverH - 7 : P.riverH + 7 + w}
      return {text: d[0], side: d[1], box: box}
    })

    function geom(st){
      var pos = {}
      st.order.forEach((li, k) => pos[li] = k)
      stations.forEach(s => {
        s.u = s.col * P.colW
        var ls = s.lines.slice().sort((a, b) => pos[a.i] - pos[b.i])
        s.off = {}
        ls.forEach((l, k) => s.off[l.i] = (st.r[s.id] + k - (ls.length - 1) / 2) * g)
        var vs = ls.map(l => s.off[l.i])
        s.v0 = d3.min(vs); s.v1 = d3.max(vs)
        var half = s.fd ? P.fdHalf : ringR
        s.box = {u0: s.u - half, u1: s.u + half, v0: s.v0 - ringR, v1: s.v1 + ringR}
        var side = s.fd ? 0 : st.side[s.id], gap = s.lines.length == 1 ? P.tick + 3 : 4
        var w = P.horiz ? s.tw : s.th, h = P.horiz ? s.th : s.tw
        var al = st.al[s.id], ua = s.fd && P.horiz ? s.u - P.fdHalf : al == 1 ? s.u - (P.horiz ? 6 : -3) : al == 2 ? s.u + (P.horiz ? 6 : -3) - w : s.u - w / 2
        s.lab = side ? {u0: ua, u1: ua + w, v0: s.box.v1 + gap, v1: s.box.v1 + gap + h}
          : {u0: ua, u1: ua + w, v0: s.box.v0 - gap - h, v1: s.box.v0 - gap}
      })
      var segs = [], pts = {}
      lines.forEach(l => pts[l.i] = [])
      edges.forEach(e => {
        var A = [e.a.u, e.a.off[e.l.i]], B = [e.b.u, e.b.off[e.l.i]]
        var dx = B[0] - A[0], dv = B[1] - A[1], sg = dv < 0 ? -1 : 1, p = Math.min(P.pad, dx / 4)
        var dd = Math.min(Math.abs(dv), dx - 2 * p), rest = Math.abs(dv) - dd, ps
        if (Math.abs(dv) < .01) ps = [A, B]
        else if (st.mode[e.key]) ps = [A, [B[0] - p - dd, A[1]], [B[0] - p, A[1] + sg * dd], [B[0] - p, B[1]], B]
        else ps = [A, [A[0] + p, A[1]], [A[0] + p, A[1] + sg * rest], [A[0] + p + dd, B[1]], B]
        ps = ps.filter((q, i) => i == 0 || Math.abs(q[0] - ps[i - 1][0]) + Math.abs(q[1] - ps[i - 1][1]) > .01)
        ps.slice(1).forEach((q, i) => segs.push({l: e.l.i, a: e.a.id, b: e.b.id, end: i == 0 || i == ps.length - 2, x1: ps[i][0], y1: ps[i][1], x2: q[0], y2: q[1]}))
        var arr = pts[e.l.i]
        ps.forEach((q, i) => { if (!(i == 0 && arr.length)) arr.push(q) })
      })
      return {segs: segs, pts: pts}
    }

    function cost(st){
      var G = geom(st), segs = G.segs, c = 0, inf = P.lw / 2 + 3
      var fixed = banks.map(b => b.box)
      for (var i = 0; i < segs.length; i++){
        var s = segs[i]
        for (var j = i + 1; j < segs.length; j++){
          var t = segs[j]
          if (s.l != t.l && segHit(s, t)) c += 14
        }
        stations.forEach(z => {
          var b = z.box
          if ((!s.end || (z.id != s.a && z.id != s.b)) && segBox(s, {u0: b.u0 - inf, u1: b.u1 + inf, v0: b.v0 - inf, v1: b.v1 + inf})) c += 400
          var lb = z.lab
          if (segBox(s, {u0: lb.u0 - inf, u1: lb.u1 + inf, v0: lb.v0 - inf, v1: lb.v1 + inf})) c += 400
        })
        fixed.forEach(b => { if (segBox(s, {u0: b.u0 - inf, u1: b.u1 + inf, v0: b.v0 - 2, v1: b.v1 + 2})) c += 120 })
      }
      var riv = {u0: -1e5, u1: 1e5, v0: -riverH - 3, v1: riverH + 3}
      var vmin = 1e9, vmax = -1e9
      stations.forEach((z, i) => {
        if (boxBox(z.lab, riv)) c += 900
        fixed.forEach(b => { if (boxBox(z.lab, b) || boxBox(z.box, b)) c += 80 })
        stations.forEach((y, j) => {
          if (j > i && boxBox(z.lab, {u0: y.lab.u0 - 3, u1: y.lab.u1 + 3, v0: y.lab.v0 - 2, v1: y.lab.v1 + 2})) c += 250
          if (j != i && boxBox(z.lab, y.box)) c += 200
        })
        vmin = Math.min(vmin, z.lab.v0, z.box.v0); vmax = Math.max(vmax, z.lab.v1, z.box.v1)
      })
      edges.forEach(e => {
        var dv = Math.abs(e.b.off[e.l.i] - e.a.off[e.l.i])
        if (dv > .01) c += 1.5 + dv / g * .25
      })
      banks.forEach(b => { vmin = Math.min(vmin, b.box.v0); vmax = Math.max(vmax, b.box.v1) })
      var ext = vmax - vmin
      c += ext / g * P.compact
      if (P.maxExt && ext > P.maxExt) c += (ext - P.maxExt) * 200
      return c
    }

    function fresh(){
      var st = {r: {}, mode: {}, side: {}, al: {}, order: lines.map(l => l.i)}, nN = 0, nS = 0
      stations.forEach(s => {
        st.r[s.id] = s.north ? -(s.minR + (nN++ % 3) * 2) : s.minR + (nS++ % 3) * 2
        st.side[s.id] = s.north ? 0 : 1
        st.al[s.id] = 0
      })
      edgeKeys.forEach(k => st.mode[k] = 1)
      return st
    }
    function thaw(z){
      // a saved layout applies only if it names exactly these stations, edges and lines
      if (!z || !z.r) return null
      var st = fresh(), lk = {}
      lines.forEach(l => lk[l.key] = l.i)
      if (stations.some(s => z.r[s.id] == null) || edgeKeys.some(k => z.mode[k] == null)) return null
      if (!z.order || z.order.length != lines.length || z.order.some(k => lk[k] == null)) return null
      stations.forEach(s => {
        st.r[s.id] = s.north ? Math.min(-s.minR, z.r[s.id]) : Math.max(s.minR, z.r[s.id])
        st.side[s.id] = P.horiz ? z.side[s.id] || 0 : s.north ? 0 : 1; st.al[s.id] = z.al[s.id] || 0
      })
      edgeKeys.forEach(k => st.mode[k] = z.mode[k])
      st.order = z.order.map(k => lk[k])
      return st
    }
    var saved = thaw(P.saved), best = 1e18, bestSt
    var seeds = saved ? [1933] : P.seeds || [1933, 1938, 1949]
    seeds.forEach(seed => {
      var rand = rng(seed)
      var st = saved ? JSON.parse(JSON.stringify(saved)) : fresh()
      var cur = cost(st)
      if (cur < best){ best = cur; bestSt = JSON.parse(JSON.stringify(st)) }
      var N = P.iters, T0 = saved ? 3 : 30, T1 = .3
      for (var it = 0; it < N; it++){
        var T = T0 * Math.pow(T1 / T0, it / N)
        var m = rand(), undo
        if (m < .5){
          var s = stations[Math.floor(rand() * stations.length)], old = st.r[s.id]
          var nv = old + (rand() < .5 ? -1 : 1) * (1 + Math.floor(rand() * 3))
          nv = s.north ? Math.max(-P.rmax, Math.min(-s.minR, nv)) : Math.min(P.rmax, Math.max(s.minR, nv))
          st.r[s.id] = nv; undo = () => st.r[s.id] = old
        } else if (m < .65){
          var k = edgeKeys[Math.floor(rand() * edgeKeys.length)]
          st.mode[k] = 1 - st.mode[k]; undo = () => st.mode[k] = 1 - st.mode[k]
        } else if (m < .8 && lines.length > 1){
          var a = Math.floor(rand() * (lines.length - 1)), o = st.order
          var tmp = o[a]; o[a] = o[a + 1]; o[a + 1] = tmp
          undo = () => { var t2 = o[a]; o[a] = o[a + 1]; o[a + 1] = t2 }
        } else if (m < .9){
          var z2 = stations[Math.floor(rand() * stations.length)], oa = st.al[z2.id]
          st.al[z2.id] = (oa + 1 + Math.floor(rand() * 2)) % 3; undo = () => st.al[z2.id] = oa
        } else if (P.horiz) {
          var z = stations[Math.floor(rand() * stations.length)]
          st.side[z.id] = 1 - st.side[z.id]; undo = () => st.side[z.id] = 1 - st.side[z.id]
        }
        var nc = cost(st)
        if (nc <= cur || rand() < Math.exp((cur - nc) / T)){
          cur = nc
          if (nc < best){ best = nc; bestSt = JSON.parse(JSON.stringify(st)) }
        } else undo()
      }
    })
    var G = geom(bestSt)
    // window.BECK_ITERS (set before load) re-bakes data/style-beck.json from this state
    window.__beckState = window.__beckState || {}
    window.__beckState[P.horiz ? 'h' : 'v'] = {r: bestSt.r, mode: bestSt.mode, side: bestSt.side, al: bestSt.al, order: bestSt.order.map(i => lines[i].key)}
    return {pts: G.pts, cost: best, banks: banks, st: bestSt, stations: stations.map(s => ({id: s.id, u: s.u, off: Object.assign({}, s.off), v0: s.v0, v1: s.v1, box: s.box, lab: s.lab, side: s.fd ? 0 : bestSt.side[s.id], al: bestSt.al[s.id], txt: s.txt, size: s.size}))}
  }

  var cache = {}
  var chart = sel.append('div.bk-chart')
  var legend = sel.append('div.bk-legend')

  function draw(){
    var W = chart.node().clientWidth || 900
    var horiz = W >= 680
    var P = horiz
      ? {horiz: 1, g: 11, lw: 5, ringR: 4.6, riverH: 9, fdHalf: 9, pad: 14, tick: 5, fs: 10.5, rmax: 26, compact: .35, iters: 2500}
      : {horiz: 0, g: 8, lw: 3.8, ringR: 3.5, riverH: 7, fdHalf: 7, pad: 11, tick: 4, fs: 10, rmax: 20, compact: .6, iters: 2500}
    var nCol = stations.length
    var termW = horiz ? d3.max(lines, l => measure(l.name, P.fs, 0)) + 22 : 0
    if (horiz) P.colW = Math.max(40, (W - termW - 40) / Math.max(1, nCol - 1)), P.maxW = Math.max(60, P.colW * 1.6)
    else P.colW = 46, P.maxW = 96, P.maxExt = W - 8
    var key = (horiz ? 'h' : 'v') + Math.round(P.colW)
    P.saved = savedLayouts[horiz ? 'h' : 'v']
    if (window.BECK_ITERS){ P.iters = window.BECK_ITERS; P.saved = null; P.seeds = window.BECK_SEEDS }
    var L = cache[key] = cache[key] || layout(P)
    var S = {}
    L.stations.forEach(s => S[s.id] = s)

    var vmin = d3.min(L.stations, s => Math.min(s.lab.v0, s.box.v0)), vmax = d3.max(L.stations, s => Math.max(s.lab.v1, s.box.v1))
    var umin = d3.min(L.stations, s => Math.min(s.lab.u0, s.box.u0)), umax = d3.max(L.stations, s => Math.max(s.lab.u1, s.box.u1))
    L.banks.forEach(b => { vmin = Math.min(vmin, b.box.v0); vmax = Math.max(vmax, b.box.v1); umin = Math.min(umin, b.box.u0) })
    vmin = Math.min(vmin, -P.riverH - 14); vmax = Math.max(vmax, P.riverH + 14)
    var fdS = S[FD]
    if (horiz) umax = Math.max(umax, fdS.u + P.fdHalf + termW)
    var padU = horiz ? 6 : 34, padV = 8
    var Wsvg = horiz ? W : W, Hsvg = horiz ? vmax - vmin + 2 * padV : umax - umin + 2 * padU + 10
    var ox = horiz ? -umin + padU : (W - (vmax - vmin)) / 2 - vmin
    var oy = horiz ? -vmin + padV : -umin + padU
    if (horiz && umax - umin + 2 * padU > W) ox = -umin
    function X(u, v){ return horiz ? u + ox : v + ox }
    function Y(u, v){ return horiz ? v + oy : u + oy }

    chart.html('')
    var svg = chart.append('svg').at({width: Wsvg, height: Hsvg})
    var gR = svg.append('g.river')
    // river: straight through the middle, 45° turns off both ends like Beck's Thames
    var r0 = umin - 20, r1 = umax + 20, rv = horiz ? [[r0, 28], [r0 + 28, 0], [r1 - 28, 0], [r1, -28]] : [[r0, 0], [r1 - 28, 0], [r1, -28]]
    gR.append('path').at({d: 'M' + rv.map(p => [X(p[0], p[1]), Y(p[0], p[1])]).join('L'),
      fill: 'none', stroke: RIVER, 'stroke-width': P.riverH * 2, 'stroke-linejoin': 'round'})
    gR.appendMany('text.bank', L.banks).text(d => d.text)
      .at({x: d => horiz ? X(d.box.u0 + 2, 0) : (d.side < 0 ? X(0, d.box.v1) : X(0, d.box.v0)),
        y: d => horiz ? Y(0, d.box.v1) - 3 : Y((d.box.u0 + d.box.u1) / 2, 0) + P.fs * .35,
        'text-anchor': d => horiz || d.side > 0 ? 'start' : 'end'})

    function rounded(ps){
      var pp = ps.map(p => [X(p[0], p[1]), Y(p[0], p[1])])
      var d = 'M' + pp[0]
      for (var i = 1; i < pp.length - 1; i++){
        var a = pp[i - 1], b = pp[i], c = pp[i + 1]
        var l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1])
        var r = Math.min(9, l1 / 2, l2 / 2)
        var p1 = [b[0] + (a[0] - b[0]) * r / l1, b[1] + (a[1] - b[1]) * r / l1]
        var p2 = [b[0] + (c[0] - b[0]) * r / l2, b[1] + (c[1] - b[1]) * r / l2]
        d += 'L' + p1 + 'Q' + b + ' ' + p2
      }
      return d + 'L' + pp[pp.length - 1]
    }

    var gL = svg.append('g.lines')
    var lineSel = gL.appendMany('g.bk-line', lines)
    lineSel.append('path.case').at({d: l => rounded(L.pts[l.i]), 'stroke-width': P.lw + 2.4})
    lineSel.append('path.ln').at({d: l => rounded(L.pts[l.i]), stroke: l => l.color, 'stroke-width': P.lw})
    lineSel.append('path.hit').at({d: l => rounded(L.pts[l.i]), 'stroke-width': Math.max(12, P.lw + 8)})

    function lineTT(l){
      var ws = l.works.map(id => works[id]).sort((a, b) => (a.title < b.title ? -1 : 1))
      var stops = l.stops.map(id => stById[id])
      return '<b style="color:' + l.text + '">' + esc(l.name) + '</b>' +
        '<div class="bk-sub">' + stops.map(s => s.year + ' ' + esc(s.name)).join(' → ') + '</div>' +
        ws.slice(0, 8).map(w => '<div class="bk-w">' + esc(w.title) + (w.year_made ? ', ' + w.year_made : '') + '</div>').join('') +
        (ws.length > 8 ? '<div class="bk-w">+' + (ws.length - 8) + ' more</div>' : '')
    }
    function focus(ls){
      var on = {}
      ls.forEach(l => on[l.i] = 1)
      lineSel.classed('dim', l => ls.length && !on[l.i])
      svg.selectAll('.stn').classed('dim', s => ls.length && !s.lines.some(l => on[l.i]))
      legend.selectAll('.bk-key').classed('dim', l => ls.length && !on[l.i])
    }
    lineSel.on('mousemove', l => { focus([l]); showTT(lineTT(l)) }).on('mouseout', () => { focus([]); hideTT() })

    var gS = svg.append('g.stations')
    var stn = gS.appendMany('g.stn', stations)
    stn.each(function(s){
      var g = d3.select(this), Ls = S[s.id]
      var offs = s.lines.map(l => Ls.off[l.i])
      if (s.fd){
        var b = Ls.box
        g.append('rect.term').at({x: Math.min(X(b.u0, b.v0), X(b.u1, b.v1)), y: Math.min(Y(b.u0, b.v0), Y(b.u1, b.v1)),
          width: Math.abs(X(b.u1, b.v1) - X(b.u0, b.v0)), height: Math.abs(Y(b.u1, b.v1) - Y(b.u0, b.v0)), rx: P.fdHalf, ry: P.fdHalf})
      } else if (s.lines.length == 1){
        // a line's first stop gets Beck's terminal bar across the line, other stops a tick
        var l = s.lines[0], v = offs[0], dir = Ls.side ? 1 : -1, v0t = l.stops[0] == s.id ? v - dir * (P.lw / 2 + 1) : v
        g.append('line.tick').at({x1: X(Ls.u, v0t), y1: Y(Ls.u, v0t), x2: X(Ls.u, v + dir * (P.lw / 2 + P.tick)), y2: Y(Ls.u, v + dir * (P.lw / 2 + P.tick)),
          stroke: l.color, 'stroke-width': P.lw * .8})
      } else {
        var v0 = d3.min(offs), v1 = d3.max(offs)
        g.append('line.conn').at({x1: X(Ls.u, v0), y1: Y(Ls.u, v0), x2: X(Ls.u, v1), y2: Y(Ls.u, v1), 'stroke-width': P.ringR * 1.1})
        g.appendMany('circle.ring', offs).at({cx: v => X(Ls.u, v), cy: v => Y(Ls.u, v), r: P.ringR})
      }
      var lb = Ls.lab
      var cx = horiz ? (Ls.al == 2 && !s.fd ? X(lb.u1, 0) : Ls.al == 1 || s.fd ? X(lb.u0, 0) : X((lb.u0 + lb.u1) / 2, 0)) : Ls.side ? X(0, lb.v0) : X(0, lb.v1)
      var anchor = horiz ? (Ls.al == 2 && !s.fd ? 'end' : Ls.al == 1 || s.fd ? 'start' : 'middle') : Ls.side ? 'start' : 'end'
      var n = Ls.txt.length, lh = Ls.size * 1.08
      var top = horiz ? Y(0, lb.v0) : Y((lb.u0 + lb.u1) / 2, 0) - ((n - 1) * lh + (P.fs - 1) * 1.15) / 2
      var t = g.append('text.lab').classed('fd', s.fd).at({'text-anchor': anchor})
      Ls.txt.forEach((line, i) => {
        var last = i == n - 1
        t.append('tspan').at({x: cx, y: top + (last ? (n - 1) * lh + (P.fs - 1) * .9 : (i + .82) * lh)})
          .classed('yr', last).st({'font-size': last ? P.fs - 1 : Ls.size}).text(line)
      })
      g.append('rect.hitbox').at({x: Math.min(X(lb.u0, lb.v0), X(lb.u1, lb.v1)) - 2, y: Math.min(Y(lb.u0, lb.v0), Y(lb.u1, lb.v1)) - 2,
        width: Math.abs(X(lb.u1, lb.v1) - X(lb.u0, lb.v0)) + 4, height: Math.abs(Y(lb.u1, lb.v1) - Y(lb.u0, lb.v0)) + 4})
    })
    stn.on('mousemove', s => {
      focus(s.lines)
      var sh = s.show, nW = d3.sum(s.lines, l => l.works.length)
      showTT('<b>' + esc(sh.title) + '</b><div class="bk-sub">' + esc([sh.start, sh.end].filter(Boolean).join(' – ')) + '</div>' +
        '<div class="bk-w">' + esc((sh.curators || []).join(', ') || 'no curator credited') + '</div>' +
        '<div class="bk-w">' + nW + ' of the returning works · ' + s.lines.length + ' line' + (s.lines.length > 1 ? 's' : '') + '</div>')
    }).on('mouseout', () => { focus([]); hideTT() })

    // terminus line names (desktop) or a key under the map (phone)
    legend.html('')
    if (horiz){
      svg.append('g.term-labels').appendMany('text', lines).text(l => l.name)
        .at({x: X(fdS.u + P.fdHalf + 7, 0), y: l => Y(0, fdS.off[l.i]) + P.fs * .36, fill: l => l.text})
        .on('mousemove', l => { focus([l]); showTT(lineTT(l)) }).on('mouseout', () => { focus([]); hideTT() })
    } else {
      var key = legend.appendMany('div.bk-key', lines)
      key.append('span.sw').st({background: l => l.color})
      key.append('span').text(l => l.name).st({color: l => l.text})
    }
  }

  var savedLayouts = {}
  fetch(new URL('../data/style-beck.json', BECK_SRC || location.href)).then(r => r.ok ? r.json() : {}).catch(() => ({}))
    .then(j => { savedLayouts = j || {}; draw() })
  var rt, lastW = sel.node().clientWidth
  window.addEventListener('resize', () => {
    clearTimeout(rt)
    rt = setTimeout(() => { var w = sel.node().clientWidth; if (w != lastW){ lastW = w; draw() } }, 150)
  })
}
