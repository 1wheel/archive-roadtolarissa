// Log-log connected scatter: x = employees, y = revenue | profit | market value, per employee (the default) or the
// total. One line per company over time.
//
// Tiers, bottom to top: every company not picked is one faint texture (lines on desktop, dots on phones); the ten
// companies with the most per employee are mid-grey lines named at their best year (the list beside the chart);
// the picked companies are navy, named at their latest point; whatever is pointed at is orange, with its year and
// value printed at the point. One reference line: the median S&P 500 company, a white rule.
//
// Layers: svg.under (panel, grid, axes), canvas.bg (the texture), svg.mid (median rule, big year), canvas.fg
// (named lines, year dots), svg.over (labels, mouse).
window.S = window.S || {}

// chart size; the page reserves the same box before the data arrives (see index.html)
S.layout = function(W){
  var mobile = W < 560
  var mg = {top: 30, right: mobile ? 8 : 14, bottom: mobile ? 36 : 40, left: mobile ? 42 : 54}
  var pw = W - mg.left - mg.right
  var ph = mobile ? Math.round(Math.min(pw*1.3, window.innerHeight*.64))
    : Math.round(Math.min(pw*.75, Math.max(420, window.innerHeight - 290)))
  return {W, mobile, mg, pw, ph, H: mg.top + ph + mg.bottom}
}

// ---------- domains, shared with the small charts ----------
S.XD = [1, 3e6]
S.DOM = {
  rev:   {tot: [1e6, 1e12], per: [1e4, 3e8]},
  prof:  {tot: [1e7, 3e11], per: [3e3, 3e8]},
  value: {tot: [1e7, 1e13], per: [1e4, 3e9]},
}
// losses use the same floor as profits: anything closer to zero sits in the '≈ $0' row between the two panels
S.LOSSD = {tot: [1e7, 3e11], per: [3e3, 3e8]}
S.NOUN = {rev: 'revenue', prof: 'profit', value: 'market value'}
S.TITLE = {rev: 'Revenue', prof: 'Profit', value: 'Market value'}

// where each row sits in a measure and frame: reg 0 none, 1 panel, 2 pinned low (for profit the '≈ $0' row),
// 3 loss panel, 4 pinned at the top, 5 pinned under the loss panel; q = the plotted quantity (losses as positive)
S.regions = (function(){
  var cache = {}
  return function(m, f){
    var k = m + f
    if (cache[k]) return cache[k]
    var M = S.model, rows = M.rows, N = rows.length, V = M.realV[m], flag = M.inM[m]
    var reg = new Uint8Array(N), q = new Float64Array(N).fill(NaN), D = S.DOM[m][f], LD = S.LOSSD[f]
    for (var i = 0; i < N; i++){
      if (!flag[i]) continue
      var v = V[i], e = rows[i].emp
      if (v !== v || !(e > 0)) continue
      var u = f == 'tot' ? v : v/e
      if (m == 'prof' && u < D[0]){
        if (u > -LD[0]){ reg[i] = 2; q[i] = u }
        else { q[i] = -u; reg[i] = -u > LD[1] ? 5 : 3 }
        continue
      }
      q[i] = u
      reg[i] = u < D[0] ? 2 : u > D[1] ? 4 : 1
    }
    return cache[k] = {reg, q}
  }
})()

// a company's line segments in a measure and frame: links whose two ends sit in the same panel
S.segsOf = function(s, m, f){
  var c = s._segs || (s._segs = {}), k = m + f
  if (c[k]) return c[k]
  var reg = S.regions(m, f).reg, L = S.model.plot[m][s.idx], out = []
  L.links.forEach(l => { var ra = reg[l.a]; if (ra == reg[l.b] && (ra == 1 || ra == 3)) out.push({a: l.a, b: l.b, est: l.est, loss: ra == 3}) })
  if (m == 'rev') L.rrLinks.forEach(l => { if (reg[l.a] == 1 && reg[l.b] == 1) out.push({a: l.a, b: l.b, est: true, loss: false}) })
  return c[k] = out
}

// the background texture as index lists: line segments, points no line reaches, pinned points, and every point
S.bgLists = (function(){
  var cache = {}
  return function(m, f){
    var k = m + f
    if (cache[k]) return cache[k]
    var M = S.model, reg = S.regions(m, f).reg, ok = M.bgOK[m], N = M.rows.length
    var segs = [], touched = new Uint8Array(N), dots = [], pins = [], all = []
    M.series.forEach(s => {
      var L = M.plot[m][s.idx]
      L.links.forEach(l => {
        if (!ok[l.a] || !ok[l.b]) return
        var ra = reg[l.a]
        if (ra != reg[l.b] || (ra != 1 && ra != 3)) return
        segs.push(l.a, l.b); touched[l.a] = 1; touched[l.b] = 1
      })
      L.pts.forEach(r => {
        var i = r._i, g = reg[i]
        if (!ok[i] || !g) return
        if (g == 1 || g == 3){ all.push(i); if (!touched[i]) dots.push(i) } else pins.push(i)
      })
    })
    return cache[k] = {segs: Int32Array.from(segs), dots: Int32Array.from(dots), pins: Int32Array.from(pins), all: Int32Array.from(all)}
  }
})()

// y positions for one chart size
S.makeY = function(ph, mobile){
  var ZGAP = 3, ZROW = mobile ? 10 : 12, LOSS_H = mobile ? 50 : 72
  var panelH = m => m == 'prof' ? ph - 2*ZGAP - ZROW - LOSS_H : ph
  var Y = {ZGAP, ZROW, LOSS_H, panelH, ZERO_Y: panelH('prof') + ZGAP + ZROW/2, LOSS_TOP: ph - LOSS_H, SC: {}, SCL: {}}
  ;['rev', 'prof', 'value'].forEach(m => {
    Y.SC[m] = {}
    ;['tot', 'per'].forEach(f => Y.SC[m][f] = d3.scaleLog().domain(S.DOM[m][f]).range([panelH(m), 0]))
  })
  ;['tot', 'per'].forEach(f => Y.SCL[f] = d3.scaleLog().domain(S.LOSSD[f]).range([Y.LOSS_TOP + 5, ph - 5]))
  var cache = {}
  Y.get = function(m, f){
    var k = m + f
    if (cache[k]) return cache[k]
    var R = S.regions(m, f), reg = R.reg, q = R.q, N = reg.length, y = new Float64Array(N).fill(NaN)
    var sc = Y.SC[m][f], scl = Y.SCL[f], hm = panelH(m)
    for (var i = 0; i < N; i++){
      var g = reg[i]
      if (!g) continue
      y[i] = g == 1 ? sc(q[i]) : g == 2 ? (m == 'prof' ? Y.ZERO_Y : hm - 1) : g == 3 ? scl(q[i]) : g == 4 ? 1 : ph - 2
    }
    return cache[k] = y
  }
  return Y
}

window.drawChart = function(){
  var M = S.model, st = S.state
  var NAVY = '#1d3557', ACCENT = '#e4572e', PANEL = '#EAECED', ZBG = '#E2E5E8', LOSSBG = '#F1F2F3', INK = '#2a2f38'
  var LEAD = '#959ca3', LEADMARK = '#4f565e'

  // ---------- layout ----------
  var root = d3.select('.hv .chart').html('')
  var LY = S.layout(Math.floor(d3.select('.hv .chart-col').node().getBoundingClientRect().width) || 800)
  var W = LY.W, mobile = LY.mobile, mg = LY.mg, pw = LY.pw, ph = LY.ph, H = LY.H
  var coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches)
  var dpr = Math.min(window.devicePixelRatio || 1, 2)
  var LW = mobile ? 1.6 : 1.8, DOT = mobile ? 3 : 3.3
  root.st({height: H + 'px'})

  function svgLayer(cls){
    var svg = root.append('svg.' + cls).at({width: W, height: H})
    return svg.append('g').translate([mg.left, mg.top])
  }
  function canvasLayer(cls, ratio){
    var r = ratio || dpr
    var c = root.append('canvas.' + cls).at({width: Math.round(W*r), height: Math.round(H*r)}).st({width: W + 'px', height: H + 'px'})
    var ctx = c.node().getContext('2d')
    ctx.setTransform(r, 0, 0, r, mg.left*r, mg.top*r)
    return ctx
  }
  var gU = svgLayer('under')
  // the background redraws every frame of a 600ms move; a 1x canvas keeps that smooth on high-dpi screens,
  // and the sharp canvas is repainted once the move settles
  var bgCtx = canvasLayer('bg')
  var bgLoCtx = dpr > 1 ? canvasLayer('bg-lo', 1) : null
  if (bgLoCtx) d3.select(bgLoCtx.canvas).st({visibility: 'hidden'})
  function useLo(on){
    if (!bgLoCtx) return
    d3.select(bgLoCtx.canvas).st({visibility: on ? 'visible' : 'hidden'})
    d3.select(bgCtx.canvas).st({visibility: on ? 'hidden' : 'visible'})
  }
  var gM = svgLayer('mid').st({pointerEvents: 'none'})
  var fgCtx = canvasLayer('fg')
  var gO = svgLayer('over')

  // ---------- scales ----------
  var XD = S.XD, DOM = S.DOM
  var x = d3.scaleLog().domain(XD).range([0, pw])
  var YS = S.makeY(ph, mobile), SC = YS.SC, SCL = YS.SCL, panelH = YS.panelH, LOSS_TOP = YS.LOSS_TOP, LOSS_H = YS.LOSS_H
  var rows = M.rows, N = rows.length, RV = M.realV
  var xs = new Float64Array(N)
  for (var i = 0; i < N; i++) xs[i] = rows[i].emp > 0 ? x(Math.max(XD[0], Math.min(XD[1], rows[i].emp))) : NaN
  var regOf = (m, f, i) => S.regions(m, f).reg[i]
  var pinned = g => g == 2 || g == 4 || g == 5

  // a frame is a (possibly half-finished) move from one measure and frame to another
  var cur = {m: st.measure, f: st.frame}, anim = null
  function settledFrame(){ return {mA: cur.m, fA: cur.f, mB: cur.m, fB: cur.f, t: 1} }
  function frameNow(){ return anim ? anim.fr : settledFrame() }
  function P_(fr){ return {A: YS.get(fr.mA, fr.fA), B: YS.get(fr.mB, fr.fB), t: fr.t, fr} }
  function yAt(P, i){ var a = P.A[i], b = P.B[i]; return a !== a ? b : b !== b ? a : a + (b - a)*P.t }
  function pres(P, i){
    var a = P.A[i] === P.A[i], b = P.B[i] === P.B[i]
    return a && b ? 1 : a ? 1 - P.t : b ? P.t : 0
  }
  var lerp = (a, b, t) => a + (b - a)*t
  var hMain = fr => lerp(panelH(fr.mA), panelH(fr.mB), fr.t)
  var lossOn = fr => (fr.mA == 'prof' ? 1 - fr.t : 0) + (fr.mB == 'prof' ? fr.t : 0)
  var mfB = fr => fr.t < .5 ? [fr.mA, fr.fA] : [fr.mB, fr.fB]

  // ---------- formatting ----------
  var usd = S.usd
  function cnt(v){
    var q = +v.toPrecision(2)
    return q >= 1e6 ? q/1e6 + 'M' : q >= 1e3 ? q/1e3 + 'k' : String(q)
  }
  var comma = d3.format(',')
  var yy = y => '’' + String(y).slice(2)
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  var yearOf = (r, m) => M.rankYear(r, m)

  // ---------- chrome: panel, grid, iso-lines, axes ----------
  var clipId = 'hv-clip-' + Math.random().toString(36).slice(2, 8)
  var clipRect = gU.append('clipPath').attr('id', clipId).append('rect').at({width: pw, height: ph})
  var panelRect = gU.append('rect').at({width: pw, height: ph, fill: PANEL})
  // under 100 staff: drawn, never ranked
  var smallRect = gU.append('rect').at({width: x(100), height: ph, fill: '#F1F2F3'})
  var lossG = gU.append('g').st({opacity: 0})
  lossG.append('rect').at({y: YS.ZERO_Y - YS.ZROW/2, width: pw, height: YS.ZROW, fill: ZBG})
  lossG.append('rect').at({y: LOSS_TOP, width: pw, height: LOSS_H, fill: LOSSBG})
  lossG.append('text.tick-label').at({x: -6, y: YS.ZERO_Y, dy: '.33em', textAnchor: 'end'}).text('≈ $0')
  var guideG = gU.append('g').at({clipPath: 'url(#' + clipId + ')'})

  // lines of constant per-employee value and of constant total; both are straight in either frame
  function lineY(kind, v, m, f){
    var sc = SC[m][f]
    if (kind == 'per') return f == 'tot' ? [sc(v*XD[0]), sc(v*XD[1])] : [sc(v), sc(v)]
    return f == 'tot' ? [sc(v), sc(v)] : [sc(v/XD[0]), sc(v/XD[1])]
  }
  var MAXTOT = {rev: 1e12, prof: 1e12, value: 1e13}
  var lineOn = (kind, v, m) => {
    var D = DOM[m][kind]
    return v >= D[0]*.999 && v <= D[1]*1.001 && (kind == 'per' || v <= MAXTOT[m])
  }
  var xTicks = [1, 10, 100, 1e3, 1e4, 1e5, 1e6]
  guideG.appendMany('path', xTicks).at({d: v => 'M' + x(v) + ',0V' + ph, stroke: '#fff', strokeWidth: 1, strokeOpacity: .7})
  var PER_LINES = d3.range(3, 10).map(e => Math.pow(10, e))
  var TOT_LINES = d3.range(6, 14).map(e => Math.pow(10, e))
  var perSel = guideG.appendMany('path', PER_LINES).at({stroke: '#fff', fill: 'none'})
  var totSel = guideG.appendMany('path', TOT_LINES).at({stroke: '#fff', fill: 'none'})

  // y tick labels sit at the left end of whichever lines are level in the frame
  var TICKS = PER_LINES.map(v => ({kind: 'per', v})).concat(TOT_LINES.map(v => ({kind: 'tot', v})))
  var tickSel = gU.appendMany('text.tick-label', TICKS).at({x: -6, dy: '.33em', textAnchor: 'end'}).text(d => usd(d.v))
  var LOSS_TICKS = {tot: mobile ? [1e8, 1e10] : [1e8, 1e9, 1e10, 1e11], per: mobile ? [1e4, 1e6] : [1e4, 1e6, 1e8]}
  var lossTicks = [].concat(LOSS_TICKS.tot.map(v => ({f: 'tot', v})), LOSS_TICKS.per.map(v => ({f: 'per', v})))
  var lossTickSel = lossG.appendMany('text.tick-label', lossTicks).at({x: -6, dy: '.33em', textAnchor: 'end'}).text(d => '−' + usd(d.v))
  var lossLines = lossG.appendMany('path', lossTicks).at({stroke: '#fff', strokeWidth: 1, fill: 'none'})
  lossG.append('text.axis-title').at({x: 4, y: LOSS_TOP + 12}).text('Loss ↓')

  // x axis
  var xAxis = gU.append('g').translate([0, ph])
  var xFmt = v => v == 1e6 ? (mobile ? '1M' : '1 million') : mobile ? cnt(v) : comma(v)
  xAxis.appendMany('text.tick-label', xTicks).at({x: v => x(v), y: 16, textAnchor: 'middle'}).text(xFmt)
  var minor = []
  for (var e = 0; e < 7; e++) for (var k = 2; k < 10; k++){ var v = k*Math.pow(10, e); if (v <= XD[1]) minor.push(v) }
  xAxis.appendMany('path', minor).at({d: v => 'M' + x(v) + ',0v' + (v/Math.pow(10, Math.floor(Math.log10(v))) == 3 ? 4 : 2.5), stroke: '#b5bac0'})
  xAxis.append('text.axis-title').at({x: pw, y: 33, textAnchor: 'end'}).text('Employees →')
  var yTitle = gU.append('text.axis-title').at({x: -mg.left + 2, y: -12})
  var minorG = gU.append('g')
  function drawMinorY(){
    minorG.html('')
    var m = cur.m, f = cur.f, D = DOM[m][f], sc = SC[m][f], out = []
    for (var e = Math.floor(Math.log10(D[0])); e <= Math.ceil(Math.log10(D[1])); e++)
      for (var k = 2; k < 10; k++){ var v = k*Math.pow(10, e); if (v > D[0] && v < D[1]) out.push(v) }
    minorG.appendMany('path', out).at({d: v => 'M-' + (v/Math.pow(10, Math.floor(Math.log10(v))) == 3 ? 4 : 2.5) + ',' + sc(v) + 'H0', stroke: '#b5bac0'})
  }

  function drawChrome(fr){
    var A = {m: fr.mA, f: fr.fA}, B = {m: fr.mB, f: fr.fB}, t = fr.t
    var hm = hMain(fr)
    clipRect.at({height: hm})
    panelRect.at({height: hm})
    smallRect.at({height: hm})
    lossG.st({opacity: lossOn(fr)})
    function lines(sel, kind){
      sel.each(function(v){
        var a = lineY(kind, v, A.m, A.f), b = lineY(kind, v, B.m, B.f)
        var on = lerp(lineOn(kind, v, A.m) ? 1 : 0, lineOn(kind, v, B.m) ? 1 : 0, t)
        // the lines that are level in a frame are the grid; the diagonals are fainter
        var lvA = kind == A.f, lvB = kind == B.f, wd = lerp(lvA ? 1.3 : .9, lvB ? 1.3 : .9, t), op = lerp(lvA ? 1 : .75, lvB ? 1 : .75, t)
        d3.select(this).at({d: 'M0,' + lerp(a[0], b[0], t) + 'L' + pw + ',' + lerp(a[1], b[1], t), strokeWidth: wd}).st({opacity: on*op})
      })
    }
    lines(perSel, 'per'); lines(totSel, 'tot')
    tickSel.each(function(d){
      var a = lineY(d.kind, d.v, A.m, A.f)[0], b = lineY(d.kind, d.v, B.m, B.f)[0]
      // (the profit panel's bottom tick would sit on the '≈ $0' label)
      var oa = d.kind == A.f && lineOn(d.kind, d.v, A.m) && a >= -1 && a <= panelH(A.m) + (A.m == 'prof' ? -8 : 1) ? 1 : 0
      var ob = d.kind == B.f && lineOn(d.kind, d.v, B.m) && b >= -1 && b <= panelH(B.m) + (B.m == 'prof' ? -8 : 1) ? 1 : 0
      // a tick that stays put stays; one that moves fades out where it was in the first half of the move and in
      // where it lands during the second, so no two labels ever slide over each other
      var still = oa && ob && Math.abs(a - b) < 1
      var y = still ? b : t < .5 ? a : b
      var op = still ? 1 : t < .5 ? (oa ? 1 - 2*t : 0) : (ob ? 2*t - 1 : 0)
      d3.select(this).at({y}).st({opacity: op, display: op ? null : 'none'})
    })
    minorG.st({opacity: t == 1 ? 1 : 0})
    var fl = t < .5 ? A.f : B.f
    lossTickSel.st({opacity: d => d.f == fl ? 1 : 0}).at({y: d => SCL[d.f](d.v)})
    lossLines.st({opacity: d => d.f == fl ? 1 : 0}).at({d: d => 'M0,' + SCL[d.f](d.v) + 'H' + pw})
  }
  function setTitles(){
    var m = cur.m, f = cur.f
    yTitle.text('↑ ' + S.TITLE[m] + (f == 'per' ? ' per employee' : '') + ', 2025 dollars')
    var title = S.TITLE[m] + ' per employee'
    d3.select('.hv h1').text(title)
    document.title = title
  }

  // ---------- iso-line labels: level text where each diagonal meets the top or right edge ----------
  var isoG = gO.append('g.iso-labels').st({pointerEvents: 'none'})
  var isoBoxes = []
  function drawIsoLabels(){
    isoG.html('')
    isoBoxes = []
    var m = cur.m, f = cur.f, hm = panelH(m), D = DOM[m][f], out = []
    if (f == 'per'){
      // lines of constant total fall to the right; each enters through the top edge (or the left, where it meets
      // the y tick of the same value, so it needs no label of its own)
      TOT_LINES.filter(v => lineOn('tot', v, m)).forEach(v => {
        var xc = v/D[1]
        if (xc < XD[0]*1.4 || xc > XD[1]/3) return
        out.push({v, px: x(xc) + 4, py: 12, anchor: 'start'})
      })
      out.forEach((d, i) => d.txt = usd(d.v) + (i == out.length - 1 ? ' ' + S.NOUN[m] : ''))
    } else {
      // lines of constant per-employee value rise to the right: through the top edge, or the right edge
      PER_LINES.filter(v => lineOn('per', v, m)).forEach(v => {
        var xc = D[1]/v
        if (xc >= XD[0]*1.4 && xc <= XD[1]*.85) out.push({v, px: x(xc) - 5, py: 12, anchor: 'end'})
        else if (xc > XD[1]*.85){
          var yc = SC[m][f](v*XD[1])
          if (yc > 30 && yc < hm - 30) out.push({v, px: pw - 5, py: yc + 13, anchor: 'end'})
        }
      })
      out.sort((a, b) => a.px - b.px)
      out.forEach((d, i) => d.txt = usd(d.v) + (i == 0 ? ' per employee' : ''))
    }
    out.forEach(d => {
      isoG.append('text.iso-label').at({x: d.px, y: d.py, textAnchor: d.anchor}).text(d.txt)
      var w = measureText(d.txt, 11)
      isoBoxes.push([d.anchor == 'end' ? d.px - w : d.px, d.py - 10, w, 13])
    })
    // the lighter strip on the left
    var zt = mobile ? 'under 100 staff' : 'under 100 staff, not ranked', zw = measureText(zt, 10.5), zx = x(100) - 5
    if (zx > zw + 6 && f == 'per'){
      isoG.append('text.small-zone').at({x: zx, y: hm - 6, textAnchor: 'end'}).text(zt)
      isoBoxes.push([zx - zw - 1, hm - 16, zw + 2, 13])
    }
  }

  // ---------- background: every company not named, one faint tone ----------
  var pairCache = {}
  function segPairs(kA, kB){
    var k = kA + '|' + kB
    if (pairCache[k]) return pairCache[k]
    var A = S.bgLists(kA.slice(0, -3), kA.slice(-3)).segs, B = S.bgLists(kB.slice(0, -3), kB.slice(-3)).segs
    if (kA == kB) return pairCache[k] = {both: A, aOnly: new Int32Array(0), bOnly: new Int32Array(0)}
    var setA = new Set(), setB = new Set(), both = [], aOnly = [], bOnly = []
    for (var j = 0; j < A.length; j += 2) setA.add(A[j]*1e5 + A[j+1])
    for (var j = 0; j < B.length; j += 2) setB.add(B[j]*1e5 + B[j+1])
    for (var j = 0; j < A.length; j += 2) (setB.has(A[j]*1e5 + A[j+1]) ? both : aOnly).push(A[j], A[j+1])
    for (var j = 0; j < B.length; j += 2) if (!setA.has(B[j]*1e5 + B[j+1])) bOnly.push(B[j], B[j+1])
    return pairCache[k] = {both: Int32Array.from(both), aOnly: Int32Array.from(aOnly), bOnly: Int32Array.from(bOnly)}
  }
  function strokeSegs(ctx, segs, P){
    if (!segs.length) return
    ctx.beginPath()
    var lastB = -1
    for (var j = 0; j < segs.length; j += 2){
      var a = segs[j], b = segs[j+1]
      if (a != lastB) ctx.moveTo(xs[a], yAt(P, a))
      ctx.lineTo(xs[b], yAt(P, b))
      lastB = b
    }
    ctx.stroke()
  }
  function fillDots(ctx, list, P, r){
    if (!list.length) return
    ctx.beginPath()
    for (var j = 0; j < list.length; j++){
      var i = list[j], px = xs[i], py = yAt(P, i)
      if (py !== py) continue
      ctx.moveTo(px + r, py); ctx.arc(px, py, r, 0, 2*Math.PI)
    }
    ctx.fill()
  }
  function fillSquares(ctx, list, P, s){
    var h = s/2
    for (var j = 0; j < list.length; j++){
      var i = list[j], py = yAt(P, i)
      if (py === py) ctx.fillRect(xs[i] - h, py - h, s, s)
    }
  }
  function ringDots(ctx, list, P, r){
    if (!list.length) return
    ctx.beginPath()
    for (var j = 0; j < list.length; j++){
      var i = list[j], py = yAt(P, i)
      if (py !== py) continue
      ctx.moveTo(xs[i] + r, py); ctx.arc(xs[i], py, r, 0, 2*Math.PI)
    }
    ctx.stroke()
  }
  function clipPanels(ctx, fr){
    ctx.beginPath(); ctx.rect(0, 0, pw, hMain(fr))
    if (lossOn(fr) > .01){ ctx.rect(0, YS.ZERO_Y - YS.ZROW/2, pw, YS.ZROW); ctx.rect(0, LOSS_TOP, pw, LOSS_H) }
    ctx.clip()
  }
  var BG_A = mobile ? .1 : .075
  function drawBg(fr, lo){
    var ctx = lo && bgLoCtx ? bgLoCtx : bgCtx, P = P_(fr)
    ctx.clearRect(-mg.left, -mg.top, W, H)
    // year mode shows that year's dots only
    if (st.year != null) return
    var kA = fr.mA + fr.fA, kB = fr.mB + fr.fB
    var LA = S.bgLists(fr.mA, fr.fA), LB = S.bgLists(fr.mB, fr.fB), same = kA == kB
    var thin = lo && bgLoCtx ? .7 : 1
    ctx.save()
    clipPanels(ctx, fr)
    ctx.lineJoin = 'round'
    ctx.fillStyle = INK; ctx.strokeStyle = INK
    var parts = same ? [[LA, 1]] : [[LA, 1 - P.t], [LB, P.t]]
    if (mobile){
      // a phone draws each company-year as a dot: the cloud, not 1,300 tangled lines
      parts.forEach(d => { if (d[1] > .01){ ctx.globalAlpha = .075*d[1]; fillSquares(ctx, d[0].all, P, 1.7) } })
    } else {
      var pr = segPairs(kA, kB)
      ctx.lineWidth = .6
      ctx.globalAlpha = BG_A*thin; strokeSegs(ctx, pr.both, P)
      if (P.t < 1){ ctx.globalAlpha = BG_A*thin*(1 - P.t); strokeSegs(ctx, pr.aOnly, P) }
      if (P.t > 0){ ctx.globalAlpha = BG_A*thin*P.t; strokeSegs(ctx, pr.bOnly, P) }
      parts.forEach(d => { if (d[1] > .01){ ctx.globalAlpha = .2*d[1]; fillDots(ctx, d[0].dots, P, 1) } })
    }
    // figures off the scale, pinned to an edge or the '≈ $0' row: hollow
    ctx.lineWidth = .7
    parts.forEach(d => { if (d[1] > .01){ ctx.globalAlpha = .22*d[1]; ringDots(ctx, d[0].pins, P, 1.7) } })
    ctx.restore()
  }

  // ---------- named lines: leaders, picks, and whatever is pointed at ----------
  function litSegs(s, fr){
    var sa = S.segsOf(s, fr.mA, fr.fA), sb = S.segsOf(s, fr.mB, fr.fB), out = []
    if (sa === sb){ sa.forEach(sg => out.push([sg, 1])); return out }
    var kb = new Map(sb.map(sg => [sg.a*1e5 + sg.b, sg])), ka = new Set(sa.map(sg => sg.a*1e5 + sg.b))
    sa.forEach(sg => { var b = kb.get(sg.a*1e5 + sg.b); out.push(b ? [fr.t < .5 ? sg : b, 1] : [sg, 1 - fr.t]) })
    sb.forEach(sg => { if (!ka.has(sg.a*1e5 + sg.b)) out.push([sg, fr.t]) })
    return out
  }
  function seriesPts(s, m){
    var L = M.plot[m][s.idx]
    return m == 'rev' ? L.pts.concat(L.rr) : L.pts
  }
  function clipSeg(ctx, sg, fr){
    ctx.beginPath()
    if (sg.loss) ctx.rect(0, LOSS_TOP, pw, LOSS_H); else ctx.rect(0, 0, pw, hMain(fr))
    ctx.clip()
  }
  // o: {color, lw, alpha, dots (a dot on every year), mark (one row to mark), ring (the row pointed at)}
  function drawSeries(ctx, s, fr, P, o){
    var segs = litSegs(s, fr)
    ctx.save()
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'
    ;[0, 1].forEach(pass => {
      segs.forEach(d => {
        var sg = d[0], w = d[1]
        if (w < .01) return
        var y1 = yAt(P, sg.a), y2 = yAt(P, sg.b)
        if (y1 !== y1 || y2 !== y2) return
        ctx.save()
        clipSeg(ctx, sg, fr)
        ctx.beginPath(); ctx.moveTo(xs[sg.a], y1); ctx.lineTo(xs[sg.b], y2)
        if (pass == 0){
          ctx.globalAlpha = .85*w*o.alpha; ctx.strokeStyle = sg.loss ? LOSSBG : PANEL; ctx.lineWidth = o.lw + 2.4; ctx.stroke()
        } else {
          ctx.globalAlpha = w*o.alpha; ctx.strokeStyle = o.color; ctx.lineWidth = o.lw
          // dotted: estimates, run-rates and private valuations
          ctx.setLineDash(sg.est ? [Math.max(1.2, o.lw*.8), o.lw*1.7] : []); ctx.stroke()
        }
        ctx.restore()
      })
    })
    var mf = mfB(fr), m = mf[0], f = mf[1], pts = seriesPts(s, m)
    var vis = pts.filter(r => regOf(m, f, r._i) && pres(P, r._i) > .01)
    function dot(r, rad, kind){
      var px = xs[r._i], py = yAt(P, r._i)
      if (py !== py) return
      ctx.globalAlpha = o.alpha*(fr.mA == fr.mB && fr.fA == fr.fB ? 1 : pres(P, r._i))
      ctx.setLineDash([])
      ctx.beginPath(); ctx.arc(px, py, rad, 0, 2*Math.PI)
      if (kind == 'hollow'){ ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = o.color; ctx.stroke() }
      else if (kind == 'ring'){ ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke() }
      else { ctx.fillStyle = o.color; ctx.fill(); if (kind == 'big'){ ctx.lineWidth = 1.2; ctx.strokeStyle = '#fff'; ctx.stroke() } }
    }
    vis.forEach(r => {
      var g = regOf(m, f, r._i)
      if (pinned(g)) dot(r, o.dots ? 2.6 : 2.2, 'hollow')
      else if (o.dots) dot(r, mobile ? 1.6 : 1.8)
    })
    var fy = vis.filter(r => r.kind != 'event' && !pinned(regOf(m, f, r._i)))
    var end = fy.length ? fy[fy.length - 1] : vis.filter(r => !pinned(regOf(m, f, r._i))).pop()
    if (end && o.endDot !== false) dot(end, o.rDot || DOT, 'big')
    if (o.mark && regOf(m, f, o.mark._i) && !pinned(regOf(m, f, o.mark._i))){ var c0 = o.color; o.color = o.markColor || c0; dot(o.mark, o.rDot || DOT, 'big'); o.color = c0 }
    if (o.ring && regOf(m, f, o.ring._i)) dot(o.ring, (o.rDot || DOT) + 3.2, 'ring')
    ctx.restore()
  }

  function accentSeries(){ return st.hover ? st.hover.s : st.sel ? st.sel.s : null }
  function accentRow(){ var h = st.hover || st.sel; return h ? h.r : null }
  // the ten companies with the most per employee in any year, named on the chart as a key to the list; hidden
  // while a whole group is picked
  function leaderList(m){
    if (st.year != null || st.highlights.length > 6) return []
    return M.ranking(m, null).slice(0, 10)
  }
  // the most per employee among companies under 100 staff, any year: named once, since the list leaves them out
  var tinyCache = {}
  function tinyLeader(m){
    if (st.year != null || st.highlights.length > 6) return []
    var k = m + cur.f
    if (tinyCache[k]) return tinyCache[k]
    var best = null
    M.series.forEach((s, si) => M.plot[m][si].pts.forEach(r => {
      if (!(r.emp > 0 && r.emp < 100) || !r.member || r.kind != 'fy') return
      if (r.scope == 'bulk' && !r.confirmedEmp) return
      if (m == 'rev' && (r.gross || r.revType == 'run_rate')) return
      if (S.db.why(r, m) || M.excluded(r) || regOf(m, cur.f, r._i) != 1) return
      if (m == 'value' && r.valueType != 'market_cap' && r.valueType != 'valuation') return
      var p = RV[m][r._i]/r.emp
      if (p > 0 && (!best || p > best.p)) best = {s, r, p}
    }))
    return tinyCache[k] = best ? [best] : []
  }
  function drawFg(fr){
    var ctx = fgCtx, P = P_(fr)
    ctx.clearRect(-mg.left, -mg.top, W, H)
    if (st.year != null){ drawYearDots(ctx, fr, P); return }
    var acc = accentSeries(), hl = new Set(st.highlights)
    var dim = acc ? .35 : 1
    var LEADW = mobile ? .9 : 1
    ;(fr.mA == fr.mB ? [[fr.mB, 1]] : [[fr.mA, 1 - fr.t], [fr.mB, fr.t]]).forEach(d => {
      if (d[1] < .01) return
      leaderList(d[0]).forEach(l => {
        if (l.s == acc || hl.has(l.s.id)) return
        drawSeries(ctx, l.s, fr, P, {color: LEAD, markColor: LEADMARK, lw: LEADW, alpha: dim*d[1], mark: l.r, endDot: false, rDot: mobile ? 2.4 : 2.7})
      })
    })
    st.highlights.forEach(id => {
      var s = M.byId[id]
      if (s != acc) drawSeries(ctx, s, fr, P, {color: NAVY, lw: LW, alpha: dim, dots: true})
    })
    if (acc) drawSeries(ctx, acc, fr, P, {color: ACCENT, lw: LW + .3, alpha: 1, dots: true, ring: accentRow()})
  }

  // ---------- the S&P median: a white rule ----------
  var benchLine = gM.append('path').at({stroke: '#fff', strokeWidth: mobile ? 2.4 : 3, fill: 'none'})
    .at({clipPath: 'url(#' + clipId + ')'})
  var benchSeg = null
  function benchValue(m){
    var Y = st.year == null ? S.Y1 : Math.floor(st.year + 1e-6)
    return M.median[m][Math.min(S.Y1, Math.max(S.Y0, Y))]
  }
  function drawBench(fr){
    var a = benchValue(fr.mA), b = benchValue(fr.mB)
    if (!a || !b){ benchLine.st({opacity: 0}); benchSeg = null; return }
    var ya = lineY('per', a.v, fr.mA, fr.fA), yb = lineY('per', b.v, fr.mB, fr.fB), t = fr.t
    var y0 = lerp(ya[0], yb[0], t), y1 = lerp(ya[1], yb[1], t)
    benchLine.at({d: 'M0,' + y0 + 'L' + pw + ',' + y1}).st({opacity: 1})
    benchSeg = [0, y0, pw, y1]
  }
  var benchLabelG = gO.append('g.bench-label').st({pointerEvents: 'none'})
  var benchBoxes = []
  function drawBenchLabel(){
    benchLabelG.html('')
    benchBoxes = []
    var b = benchValue(cur.m)
    if (!b) return
    var m = cur.m, f = cur.f, ends = lineY('per', b.v, m, f), hm = panelH(m)
    var yr = st.year == null ? S.Y1 : Math.floor(st.year + 1e-6)
    var who = b.year < 1995 ? 'Median of ' + b.n + ' S&P industrials' : 'Median S&P 500 company'
    var txt = who + ' ' + yy(b.year) + ' ' + usd(b.v, 3)
    if (mobile) txt = (b.year < 1995 ? 'Median S&P industrial ' : 'S&P 500 median ') + usd(b.v, 3)
    var w = measureText(txt, mobile ? 11 : 11.5, 600), px, py
    if (f == 'per'){
      // level: in the empty lower left, above the rule
      px = 6; py = ends[0] - 6
    } else {
      // rising: where the rule nears the bottom, to its right
      var yc = hm - (mobile ? 20 : 26), xc = pw*(yc - ends[0])/(ends[1] - ends[0])
      px = Math.max(4, xc + 8); py = yc + 4
    }
    if (!(py > 14 && py < hm - 2)) return
    benchLabelG.append('text.bench').at({x: px, y: py}).text(txt)
    benchBoxes.push([px - 1, py - 11, w + 2, 14])
  }

  // ---------- year mode: dots with five-year tails ----------
  // a company glides from one point to its next when no full list lies between them (so the five-year Fortune
  // lists before 1993 glide during play); otherwise it holds its last point, faded, until the next one
  var YEARS = () => M.years[cur.m]
  function listBetween(ta, tb){
    var ys = YEARS()
    for (var i = 0; i < ys.length; i++) if (ys[i] > ta + 1e-6 && ys[i] < tb - 1e-6) return true
    return false
  }
  function posAt(s, T, P, m, f){
    var L = M.plot[m][s.idx], times = L.times, pts = L.pts, n = pts.length
    if (!n) return null
    var lo = 0, hi = n
    while (lo < hi){ var mid = (lo + hi) >> 1; if (times[mid] <= T + 1e-9) lo = mid + 1; else hi = mid }
    if (lo == 0) return null
    var a = pts[lo - 1], ta = times[lo - 1], ya = yAt(P, a._i)
    if (ya !== ya) return null
    var b = lo < n ? pts[lo] : null, tb = b ? times[lo] : Infinity, age = T - ta
    var ga = regOf(m, f, a._i)
    if (b && age > 1e-6 && !listBetween(ta, tb)){
      var yb = yAt(P, b._i), gb = regOf(m, f, b._i)
      if (yb === yb && ga == gb && (ga == 1 || ga == 3)){
        var k = age/(tb - ta)
        return {x: lerp(xs[a._i], xs[b._i], k), y: lerp(ya, yb, k), r: k < .5 ? a : b, g: ga, moving: true}
      }
      if (age > (tb - ta)/2 && yb === yb) return {x: xs[b._i], y: yb, r: b, g: gb}
    }
    if (age <= 1 + 1e-6) return {x: xs[a._i], y: ya, r: a, g: ga}
    if (b && tb - ta <= 10) return {x: xs[a._i], y: ya, r: a, g: ga, held: true}
    return null
  }
  function tailPath(ctx, s, T, P, m, f, p){
    var L = M.plot[m][s.idx], pts = L.pts, times = L.times, last = null
    for (var j = 0; j < pts.length; j++){
      var tj = times[j]
      if (tj <= T - 5 || tj > T + 1e-9) continue
      var r = pts[j], py = yAt(P, r._i), g = regOf(m, f, r._i)
      if (py !== py || (g != 1 && g != 3)) { last = null; continue }
      if (last && tj - last.t <= 6 && g == last.g) ctx.lineTo(xs[r._i], py); else ctx.moveTo(xs[r._i], py)
      last = {t: tj, g}
    }
    if (p && last && !p.held && p.g == last.g && (p.g == 1 || p.g == 3)) ctx.lineTo(p.x, p.y)
  }
  var yearDots = [], topYear = [], dotById = new Map()
  function drawYearDots(ctx, fr, P){
    var T = st.year, mf = mfB(fr), m = mf[0], f = mf[1], hl = new Set(st.highlights), acc = accentSeries(), ok = M.bgOK[m]
    yearDots = []; dotById = new Map()
    var groups = {bg: [], lit: [], acc: []}
    M.series.forEach(s => {
      var isLit = hl.has(s.id) || s == acc
      var p = posAt(s, T, P, m, f)
      if (!p) return
      if (!isLit && !ok[p.r._i]) return
      var g = s == acc ? 'acc' : isLit ? 'lit' : 'bg'
      groups[g].push([s, p])
      yearDots.push([p.x, p.y, s, p.r, p.held, p.g])
      dotById.set(s.id, p)
    })
    ctx.save()
    clipPanels(ctx, fr)
    ctx.lineJoin = 'round'
    var STY = {
      bg:  {tail: INK, ta: .1, fill: '#5d656f', fa: .55, r: mobile ? 1.6 : 2, lw: .6},
      lit: {tail: NAVY, ta: .75, fill: NAVY, fa: 1, r: mobile ? 3.2 : 3.8, lw: 1.5},
      acc: {tail: ACCENT, ta: .85, fill: ACCENT, fa: 1, r: mobile ? 3.4 : 4, lw: 1.7},
    }
    ;['bg', 'lit', 'acc'].forEach(g => {
      var sty = STY[g], list = groups[g]
      ctx.globalAlpha = sty.ta; ctx.strokeStyle = sty.tail; ctx.lineWidth = sty.lw
      ctx.beginPath(); list.forEach(d => { if (!d[1].held) tailPath(ctx, d[0], T, P, m, f, d[1]) }); ctx.stroke()
      list.forEach(d => {
        var p = d[1]
        ctx.globalAlpha = sty.fa*(p.held ? .3 : 1)
        ctx.beginPath(); ctx.arc(p.x, p.y, sty.r, 0, 2*Math.PI)
        if (pinned(p.g)){ ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = sty.fill; ctx.stroke() }
        else { ctx.fillStyle = sty.fill; ctx.fill(); if (g != 'bg'){ ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke() } }
      })
    })
    if (acc && st.hover && dotById.get(acc.id)){
      var p = dotById.get(acc.id)
      ctx.globalAlpha = 1; ctx.lineWidth = 2; ctx.strokeStyle = '#111'
      ctx.beginPath(); ctx.arc(p.x, p.y, STY.acc.r + 3, 0, 2*Math.PI); ctx.stroke()
    }
    ctx.restore()
  }
  function yearLeaders(){
    var Y = Math.floor(st.year + 1e-6), m = cur.m
    return M.ranking(m, Math.max(S.Y0, Math.min(S.Y1, Y))).filter(d => dotById.has(d.s.id)).slice(0, mobile ? 3 : 5)
  }
  function placeYearLabels(){
    yearLabelG.html('')
    if (st.year == null) return
    var fr = settledFrame(), m = cur.m, hl = new Set(st.highlights), acc = accentSeries(), items = []
    var Y = Math.floor(st.year + 1e-6)
    topYear = yearLeaders()
    st.highlights.forEach(id => {
      var s = M.byId[id], p = dotById.get(id)
      if (!p || s == st.hover && st.hover) return
      var ry = yearOf(p.r, m)
      items.push(makeItem([line([[S.shortAt(s, ry) + mark(s, m), 600], [p.held ? ' ' + yy(ry) : '', 400], [' ' + vt(p.r, m), 400]], mobile ? 12 : 12.5, 'name' + (p.held ? ' held' : ''))],
        {ax: p.x, ay: p.y, r: 4, pri: 0, id: s.id, leaders: mobile ? [12, 22] : [14, 24, 34]}))
    })
    topYear.forEach((d, i) => {
      if (hl.has(d.s.id) || d.s == acc) return
      var p = dotById.get(d.s.id), ry = yearOf(d.r, m)
      items.push(makeItem([line([[S.shortAt(d.s, ry) + mark(d.s, m), 600], [' ' + vt(d.r, m), 400]], mobile ? 11 : 11.5, 'lead')],
        {ax: p.x, ay: p.y, r: 3, pri: i == 0 ? -1 : 1 + i/10, optional: i > 0, maxScore: 40, id: d.s.id, leaders: [12, 20]}))
    })
    var boxes = isoBoxes.concat(benchBoxes, bigYearBox ? [bigYearBox] : [])
    placeLabels(items, {x0: 1, y0: 1, x1: pw - 1, y1: ph - 1, pts: yearDots.filter(d => !d[4]).map(d => [d[0], d[1], 2.2]),
      segs: benchSeg ? [benchSeg] : [], boxes, leaders: [12]})
    renderLabels(yearLabelG, items)
    items.forEach(it => { if (!it.hidden) it.home = dotById.get(it.id) && {x: it.ax, y: it.ay} })
    yearItems = items.filter(it => !it.hidden)
  }
  var yearItems = []
  // while playing, labels placed at the last full list ride along with their dots
  function moveYearLabels(){
    yearItems.forEach(it => {
      var p = dotById.get(it.id)
      if (!p || !it.home){ it.g && it.g.st({opacity: 0}); return }
      it.g && it.g.st({opacity: null}).attr('transform', 'translate(' + (p.x - it.home.x).toFixed(1) + ',' + (p.y - it.home.y).toFixed(1) + ')')
    })
  }

  // ---------- labels ----------
  var labelG = gO.append('g.labels').st({pointerEvents: 'none'})
  var yearLabelG = gO.append('g.year-labels').st({pointerEvents: 'none'})
  var hoverG = gO.append('g.hover-labels').st({pointerEvents: 'none'})
  var line = (parts, size, cls) => ({parts, size, cls})
  var mark = S.mark
  // a label's number: per employee, or the total when the vertical axis is the total
  var vt = (r, m) => S.valText(r, m, cur.f)

  // a label is a stack of lines; each line a list of [text, font-weight] parts
  function makeItem(lines, extra){
    var w = 0, h = 0
    lines.forEach(l => {
      l.w = d3.sum(l.parts, p => measureText(p[0], l.size, p[1]))
      w = Math.max(w, l.w); h += l.size + 3
    })
    return Object.assign({lines, w: Math.ceil(w) + 1, h: h - 1, r: 3.5}, extra)
  }
  function at(r, P){ return {ax: xs[r._i], ay: yAt(P, r._i), row: r} }
  function rrText(s, r){
    var k = S.RR_LABEL[s.id + ' ' + r.date]
    if (k) return k
    var d = r.date.split('-')
    return MONTHS[+d[1] - 1] + ' ' + yy(+d[0]) + ' run-rate'
  }
  function seriesGeometry(s, P, m, f, fr){
    var pts = [], segs = []
    seriesPts(s, m).forEach(r => {
      var py = yAt(P, r._i)
      if (regOf(m, f, r._i) && py === py) pts.push([xs[r._i], py, 3.2])
    })
    S.segsOf(s, m, f).forEach(sg => segs.push([xs[sg.a], yAt(P, sg.a), xs[sg.b], yAt(P, sg.b)]))
    return {pts, segs}
  }
  function endOf(s, m, f){
    var pts = seriesPts(s, m).filter(r => regOf(m, f, r._i))
    var fy = pts.filter(r => r.kind != 'event')
    return fy.length ? fy[fy.length - 1] : pts[pts.length - 1] || null
  }

  // all-years labels: picks at their latest point, the leaders at their best year
  var pinnedLabels = {}, placedFixed = []
  function placeFixedLabels(){
    labelG.html('')
    placedFixed = []
    if (st.year != null) return
    var fr = settledFrame(), P = P_(fr), m = cur.m, f = cur.f, fk = m + f
    var pin = pinnedLabels[fk] = pinnedLabels[fk] || {}
    var items = [], obsPts = [], obsSegs = benchSeg ? [benchSeg] : [], boxes = isoBoxes.concat(benchBoxes)
    var leaders = leaderList(m), leadBy = new Map(leaders.map(d => [d.s, d])), hl = new Set(st.highlights)
    var many = st.highlights.length > 6
    var size = mobile ? 12 : 12.5
    // picks with the most per employee get their names first when there are many
    var order = st.highlights.map(id => M.byId[id]).map(s => {
      var e = endOf(s, m, f)
      return {s, e, p: e ? RV[m][e._i]/e.emp : -Infinity}
    }).sort((a, b) => b.p - a.p)
    order.forEach((d, oi) => {
      var s = d.s, end = d.e
      var geo = seriesGeometry(s, P, m, f, fr)
      obsPts = obsPts.concat(geo.pts); obsSegs = obsSegs.concat(geo.segs)
      if (!end) return
      var lead = leadBy.get(s)
      var lim = many && oi >= (mobile ? 5 : 9)
      var common = {pri: lim ? 2 + oi/100 : 0, optional: lim, maxScore: 30, leaders: mobile ? [12, 22] : [14, 24, 36]}
      if (lead && lead.r != end && regOf(m, f, lead.r._i)){
        // the record and the latest point both get a number, and both carry the name
        items.push(makeItem([line([[s.short + mark(s, m), 600], [' ' + yy(yearOf(lead.r, m)), 400], [' ' + vt(lead.r, m), 400]], size, 'name')],
          Object.assign(at(lead.r, P), {id: s.id, pri: lead.rank == 1 ? -1 : 0, leaders: common.leaders})))
        items.push(makeItem([line([[s.short + ' ', 600], [yy(yearOf(end, m)) + ' ' + vt(end, m), 400]], 11.5, 'name end')],
          Object.assign(at(end, P), {id: s.id + '|end', pri: .5, optional: true, maxScore: 24, leaders: [12, 20]})))
      } else {
        var y = yearOf(end, m), yr = y != S.Y1 ? ' ' + yy(y) : ''
        var val = vt(end, m) + (end.kind == 'event' && m == 'rev' && end.revType == 'run_rate' ? ' run-rate' : '')
        items.push(makeItem([line([[s.short + mark(s, m), 600], [yr, 400], [' ' + val, 400]], size, 'name')],
          Object.assign(at(end, P), {id: s.id}, common, {pri: lead && lead.rank == 1 ? -1 : common.pri})))
      }
      // where the line starts
      var vis = seriesPts(s, m).filter(r => regOf(m, f, r._i) && r.kind != 'event')
      if (!many && vis.length > 3 && vis[0] != end)
        items.push(makeItem([line([[String(vis[0].year), 400]], 11, 'yr')], Object.assign(at(vis[0], P), {id: s.id + '|start', pri: 3, near: true, optional: true, maxScore: 10})))
      // run-rates: the last one on the dotted path
      if (m == 'rev' && st.highlights.length <= 10){
        var rr = M.plot.rev[s.idx].rr.filter(r => regOf(m, f, r._i) == 1)
        var lr = rr[rr.length - 1]
        if (lr && lr != end) items.push(makeItem([line([[s.short + ' ', 600], [rrText(s, lr) + ' ' + vt(lr, m), 400]], 11, 'yr')],
          Object.assign(at(lr, P), {id: s.id + '|rr', pri: 2.5, leaders: [12, 20], optional: true, maxScore: mobile ? 20 : 40})))
      }
    })
    // the leaders: #1 by name, the rest by their number in the list beside the chart
    leaders.forEach(d => {
      if (hl.has(d.s.id) || !regOf(m, f, d.r._i)) return
      var a = at(d.r, P)
      obsPts.push([a.ax, a.ay, 2.6])
      if (d.rank == 1)
        items.push(makeItem([line([[d.s.short + mark(d.s, m), 600], [' ' + yy(yearOf(d.r, m)), 400], [' ' + vt(d.r, m), 400]], mobile ? 11 : 11.5, 'lead')],
          Object.assign(a, {id: d.s.id, pri: -1, maxScore: 59, r: 2.7, leaders: [12, 20, 30, 44]})))
      else if (!mobile || d.rank <= 5)
        items.push(makeItem([line([[String(d.rank), 600]], mobile ? 10.5 : 11, 'lead-n')],
          Object.assign(a, {id: d.s.id, pri: 1 + d.rank/100, optional: true, maxScore: 40, r: 2.7, leaders: [8, 14]})))
    })
    // the tiny staffs the 100-staff rule leaves out: the top one by name, with its headcount
    if (!mobile && !many) tinyLeader(m).forEach(d => {
      var a = at(d.r, P)
      if (a.ay !== a.ay || hl.has(d.s.id)) return
      items.push(makeItem([line([[S.shortAt(d.s, yearOf(d.r, m)) + mark(d.s, m), 600], [' ' + yy(yearOf(d.r, m)) + ' ' + vt(d.r, m) + ' · ' + comma(d.r.emp) + ' staff', 400]], 11, 'tiny')],
        Object.assign(a, {id: d.s.id + '|tiny', pri: 3, optional: true, maxScore: 40, r: 2.4, leaders: [12, 20, 30]})))
    })
    // a name keeps its place when another company is added
    var free = []
    items.forEach(it => {
      var p = it.id && pin[it.id]
      if (p && p.row == it.row._i && p.w == it.w && p.h == it.h){
        Object.assign(it, {x: p.x, y: p.y, align: p.align, leader: p.leader, fixed: true, hidden: false})
        boxes.push([it.x, it.y, it.w, it.h])
      } else free.push(it)
    })
    placeLabels(free, {x0: 1, y0: 1, x1: pw - 1, y1: ph - 1, pts: obsPts, segs: obsSegs, boxes, leaders: [12]})
    Object.keys(pin).forEach(id => { if (!items.some(it => it.id == id)) delete pin[id] })
    free.forEach(it => {
      if (it.id && !it.hidden) pin[it.id] = {row: it.row._i, w: it.w, h: it.h, x: it.x, y: it.y, align: it.align, leader: it.leader}
    })
    renderLabels(labelG, items)
    placedFixed = items.filter(it => !it.hidden)
  }

  function renderLabels(g, items){
    items.forEach(it => {
      if (it.hidden) return
      var lg = g.append('g').attr('data-id', it.id || null)
      it.g = lg
      if (it.leader){
        var d = 'M' + it.leader.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')
        lg.append('path.leader-halo').at({d})
        lg.append('path.leader').at({d})
      }
      var al = it.align || 'start', tx = al == 'end' ? it.x + it.w : al == 'middle' ? it.x + it.w/2 : it.x
      var y = it.y
      it.lines.forEach(l => {
        var t = lg.append('text.label').attr('class', 'label ' + l.cls).at({x: tx, y: y + l.size*.86, textAnchor: al}).st({fontSize: l.size + 'px'})
        l.parts.forEach((p, i) => { if (p[0]) t.append('tspan').attr('class', i == 0 ? 'p0' : 'p' + i).text(p[0]) })
        y += l.size + 3
      })
    })
  }

  // ---------- hover: the line in orange, with its first, best, latest and pointed-at years ----------
  var qtAll = null, qtLit = null, own = new Map(), qtDirty = true
  function buildQuadtrees(){
    var all = [], lit = []
    own = new Map()
    var hl = new Set(st.highlights), acc = accentSeries()
    function push(d, isLit){
      all.push(d)
      if (isLit) lit.push(d)
      var o = own.get(d[2]); if (!o) own.set(d[2], o = []); o.push(d)
    }
    if (st.year != null){
      yearDots.forEach(d => push([d[0], d[1], d[2], d[3]], hl.has(d[2].id)))
    } else {
      var fr = settledFrame(), P = P_(fr), m = cur.m, f = cur.f, ok = M.bgOK[m], reg = S.regions(m, f).reg
      var lead = new Set(leaderList(m).map(d => d.s))
      M.series.forEach(s => {
        var isLit = hl.has(s.id) || lead.has(s) || s == acc
        seriesPts(s, m).forEach(r => {
          if (!reg[r._i] || (!isLit && !ok[r._i]) || (r.kind == 'event' && !isLit)) return
          var py = yAt(P, r._i)
          if (py === py) push([xs[r._i], py, s, r], isLit)
        })
      })
    }
    qtAll = d3.quadtree().x(d => d[0]).y(d => d[1]).addAll(all)
    qtLit = d3.quadtree().x(d => d[0]).y(d => d[1]).addAll(lit)
    qtDirty = false
  }
  function nearest(px, py, rad){
    if (qtDirty) buildQuadtrees()
    var c = qtAll.find(px, py, rad)
    if (!c) return null
    var d = Math.hypot(c[0] - px, c[1] - py)
    // a named line wins a near tie
    var h = qtLit.find(px, py, Math.min(rad, d + 4))
    if (h) c = h
    // keep the current company while its own point is about as close
    if (st.hover && c[2] != st.hover.s){
      var mine = own.get(st.hover.s) || [], best = null, bd = Infinity
      mine.forEach(q => { var dd = Math.hypot(q[0] - px, q[1] - py); if (dd < bd){ bd = dd; best = q } })
      if (best && bd <= rad && bd <= Math.hypot(c[0] - px, c[1] - py) + 1.5) return best
    }
    return c
  }

  function setHover(d){
    var h = d ? {s: d[2], r: d[3]} : null
    var same = (h && st.hover && h.s == st.hover.s && h.r == st.hover.r) || (!h && !st.hover)
    if (same) return
    st.hover = h
    drawFg(frameNow())
    drawHoverLabels()
    S.ui.readout()
  }

  function drawHoverLabels(){
    hoverG.html('')
    labelG.selectAll('g').st({opacity: null})
    yearLabelG.selectAll('g').st({opacity: null})
    var h = st.hover || st.sel
    if (!h || anim || !h.r) return
    var s = h.s, m = cur.m, f = cur.f, fr = settledFrame(), P = P_(fr)
    var boxes = isoBoxes.concat(benchBoxes, st.year != null && bigYearBox ? [bigYearBox] : [])
    var keep = (g, list) => list.forEach(it => {
      if (it.id && it.id.split('|')[0] == s.id){ it.g && it.g.st({opacity: 0}); return }
      boxes.push([it.x, it.y, it.w, it.h])
    })
    keep(labelG, placedFixed)
    keep(yearLabelG, yearItems)
    var size = mobile ? 12 : 12.5
    if (st.year != null){
      // year mode: name, year and value beside the dot
      var p = dotById.get(s.id)
      if (!p) return
      var ry = yearOf(p.r, m)
      var it = makeItem([line([[S.shortAt(s, ry) + mark(s, m), 600], [' ' + yy(ry), 400], [' ' + vt(p.r, m), 400]], size, 'name hover')],
        {ax: p.x, ay: p.y, r: 6, pri: 0, leaders: [14, 24]})
      placeLabels([it], {x0: 1, y0: 1, x1: pw - 1, y1: ph - 1, pts: [], segs: benchSeg ? [benchSeg] : [], boxes})
      renderLabels(hoverG, [it])
      return
    }
    var pts = seriesPts(s, m).filter(r => regOf(m, f, r._i) && yAt(P, r._i) === yAt(P, r._i))
    if (!pts.length) return
    var fy = pts.filter(r => r.kind != 'event')
    var first = fy[0], last = endOf(s, m, f), peak = null
    fy.forEach(r => { if (regOf(m, f, r._i) == 1 && (!peak || RV[m][r._i]/r.emp > RV[m][peak._i]/peak.emp)) peak = r })
    var cur_ = h.r && pts.indexOf(h.r) > -1 ? h.r : null
    var items = [], seen = new Set()
    function add(r, txt, extra){
      if (!r || seen.has(r)) return
      seen.add(r)
      items.push(makeItem(txt, Object.assign(at(r, P), extra)))
    }
    var tag = r => r.kind == 'event' ? (m == 'rev' && r.revType == 'run_rate' ? rrText(s, r) : MONTHS[+r.date.split('-')[1] - 1] + ' ' + yy(+r.date.split('-')[0]))
      : r.kind == 'ttm' ? 'Year to ' + MONTHS[+r.date.split('-')[1] - 1] + ' ' + yy(+r.date.split('-')[0]) : yy(yearOf(r, m))
    var name = s.short + mark(s, m)
    if (cur_ && cur_ != last) add(cur_, [line([[tag(cur_) + ' ', 600], [vt(cur_, m), 600]], size, 'name hover')], {pri: -2, r: 6.5, leaders: [14, 24, 36]})
    add(last, [line([[name, 600], [' ' + tag(last), 400], [' ' + vt(last, m), 400]], size, 'name hover')], {pri: -1, r: last == cur_ ? 6.5 : 4, leaders: [14, 24, 36]})
    if (first && first != last) add(first, [line([[String(first.year) + ' ' + vt(first, m), 400]], 11.5, 'yr hover')], {pri: 1, near: true, optional: true, maxScore: 16})
    if (peak && peak != last && peak != first) add(peak, [line([[tag(peak) + ' ' + vt(peak, m), 400]], 11.5, 'yr hover')], {pri: 1.5, near: true, optional: true, maxScore: 16})
    var geo = seriesGeometry(s, P, m, f, fr)
    placeLabels(items, {x0: 1, y0: 1, x1: pw - 1, y1: ph - 1, pts: geo.pts, segs: geo.segs.concat(benchSeg ? [benchSeg] : []), boxes, leaders: [12]})
    renderLabels(hoverG, items)
  }

  // ---------- picks ----------
  function refreshHighlights(){
    resolveSel()
    drawFg(frameNow())
    if (st.year == null) placeFixedLabels(); else placeYearLabels()
    qtDirty = true
    drawHoverLabels()
    S.ui.update()
    S.writeHash()
  }
  // the row a picked company shows now: its point in the year, or the same row (else its latest) in all years
  function rowNow(s, r){
    var m = cur.m
    if (st.year != null){
      var p = dotById.get(s.id)
      if (p) return p.r
      var sh = M.shownAt(m, s.idx, Math.floor(st.year + 1e-6))
      return sh ? sh.r : null
    }
    var pts = seriesPts(s, m)
    if (r && pts.indexOf(r) > -1) return r
    if (r){
      // the same year in the new measure
      var same = pts.filter(q => q.year == r.year && q.kind == r.kind)[0]
      if (same) return same
    }
    return endOf(s, m, cur.f)
  }
  function resolveSel(){
    if (!st.sel) return
    var r = rowNow(st.sel.s, st.sel.r)
    if (r) st.sel.r = r
    else st.sel = null
  }

  // ---------- mouse and touch ----------
  var hit = gO.append('rect').at({x: -4, y: -4, width: pw + 8, height: ph + 8, fill: 'none'}).st({pointerEvents: 'all', cursor: 'crosshair'})
  hit.on('mousemove', function(){
    if (coarse || anim) return
    var p = d3.mouse(this)
    setHover(nearest(p[0], p[1], 12))
  })
  hit.on('mouseleave', () => { if (!coarse) setHover(null) })
  hit.on('click', function(){
    if (anim) return
    var p = d3.mouse(this)
    var d = nearest(p[0], p[1], coarse ? 22 : 12)
    // a click or tap picks the point for the readout; it never adds or removes a line by itself
    st.sel = d ? {s: d[2], r: d[3]} : null
    if (coarse) st.hover = null
    drawFg(frameNow())
    qtDirty = true
    drawHoverLabels()
    S.ui.update()
    S.writeHash()
  })

  // ---------- moves between measures and frames ----------
  function render(fr, lo){ drawChrome(fr); drawBg(fr, lo); drawFg(fr); drawBench(fr) }
  function settle(){
    anim = null
    render(settledFrame())
    useLo(false)
    setTitles()
    drawMinorY()
    syncYearText()
    placeBigYear()
    drawScrubber()
    // the labels are placed in the next frame, so the last frame of the move paints first
    requestAnimationFrame(() => {
      if (anim) return
      drawIsoLabels()
      drawBenchLabel()
      isoG.st({opacity: 0}).transition().duration(200).st({opacity: 1})
      benchLabelG.st({opacity: 0}).transition().duration(200).st({opacity: 1})
      if (st.year == null){ placeFixedLabels(); labelG.st({opacity: 1}) }
      else { drawFg(settledFrame()); placeYearLabels() }
      resolveSel()
      qtDirty = true
      drawHoverLabels()
      S.ui.update()
    })
  }
  function go(m, f){
    if (anim){ anim.timer.stop(); cur = {m: anim.fr.mB, f: anim.fr.fB}; anim = null }
    if (playTimer) stopPlay(true)
    var fr = {mA: cur.m, fA: cur.f, mB: m, fB: f, t: 0}
    var moving = placedFixed.filter(it => it.g && it.id && it.id.indexOf('|') < 0 && it.row)
    // names ride along with their points; their numbers and every other label step aside until the move settles
    labelG.selectAll('g').filter(function(){ var id = this.getAttribute('data-id'); return !id || id.indexOf('|') > -1 }).remove()
    labelG.selectAll('tspan.p1, tspan.p2').st({opacity: 0})
    labelG.selectAll('path.leader, path.leader-halo').remove()
    cur = {m, f}
    var mChanged = fr.mA != m
    st.measure = m; st.frame = f
    if (st.year != null) st.year = snapYear(st.year)
    st.hover = null; hoverG.html('')
    isoG.st({opacity: 0}); benchLabelG.st({opacity: 0})
    yearLabelG.html(''); yearItems = []
    S.syncButtons()
    S.writeHash()
    useLo(true)
    var switched = false
    anim = {fr, timer: d3.timer(el => {
      var k = Math.min(1, el/600)
      fr.t = d3.easeCubicInOut(k)
      // every word on the page switches to the new measure at the midpoint, with the tick labels
      if (!switched && fr.t >= .5){
        switched = true
        setTitles()
        if (mChanged){ S.ui.readout(); S.ui.chips(); S.ui.ranks() }
      }
      if (k < 1){
        render(fr, true)
        var P = P_(fr)
        moving.forEach(it => {
          var y = yAt(P, it.row._i)
          if (y !== y) it.g.st({opacity: 0})
          else it.g.attr('transform', 'translate(0,' + (y - it.ay).toFixed(1) + ')')
        })
      } else { anim.timer.stop(); settle() }
    })}
  }

  // ---------- year control ----------
  var playTimer = null
  var yc = d3.select('.hv .year-ctl')
  var scrubW = pw - (mobile ? 98 : 88)
  yc.select('.scrub').st({left: mg.left + 'px', width: scrubW + 'px'})
  yc.select('.all').st({right: mg.right + 'px'})
  yc.select('.play').st({left: Math.max(0, mg.left - (mobile ? 44 : 42)) + 'px'})
  var SH = mobile ? 54 : 70, TRACK = mobile ? 30 : 38
  var scrubSvg = yc.select('.scrub').html('').append('svg').at({width: scrubW, height: SH})
    .attr('role', 'slider').attr('tabindex', 0).attr('aria-label', 'year')
    .attr('aria-valuemin', S.Y0).attr('aria-valuemax', S.Y1)
  var sx = d3.scaleLinear().domain([S.Y0, S.Y1]).range([6, scrubW - 6])
  var stripG = scrubSvg.append('g'), trackG = scrubSvg.append('g')
  var decades = d3.range(1960, 2030, mobile ? 20 : 10)
  scrubSvg.appendMany('text.scrub-label', decades).at({x: sx, y: TRACK + 16, textAnchor: 'middle'}).text(y => y)
  var handle = scrubSvg.append('rect').at({width: 9, height: 18, y: TRACK - 9, fill: '#000'})
  var stripTip = scrubSvg.append('text.strip-tip').at({y: 9})
  function snapYear(y){
    var ys = M.years[cur.m]
    return ys.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a, ys[0])
  }
  // the strip over the track: each full list's #1 per employee, darker when it sets a record
  function drawScrubber(){
    var m = cur.m, ys = M.years[m], tops = M.tops[m]
    trackG.html('')
    // the track is solid where every year has a list, dotted across the five-year Fortune lists
    var firstAnnual = ys.filter((y, i) => ys.slice(i).every((z, j) => z == y + j))[0] || S.Y1
    trackG.append('path').at({d: 'M' + sx(S.Y0) + ',' + (TRACK + .5) + 'H' + sx(firstAnnual), stroke: '#111', strokeWidth: 1, strokeDasharray: '1.5 2.5'})
    trackG.append('path').at({d: 'M' + sx(firstAnnual) + ',' + (TRACK + .5) + 'H' + sx(S.Y1), stroke: '#111', strokeWidth: 1.4})
    trackG.appendMany('path', ys.filter(y => y < firstAnnual)).at({d: y => 'M' + sx(y) + ',' + (TRACK - 3) + 'v7', stroke: '#111'})
    trackG.appendMany('path', decades.filter(y => y >= firstAnnual)).at({d: y => 'M' + sx(y) + ',' + TRACK + 'v5', stroke: '#111'})
    if (!mobile && ys[0] < 1990 && firstAnnual > 1970){
      var x0 = sx(ys[0]), x1 = sx(firstAnnual) - 4, yb = TRACK + 25
      trackG.append('path').at({d: 'M' + x0 + ',' + (yb - 3) + 'v3H' + x1 + 'v-3', stroke: '#aaa', fill: 'none'})
      trackG.append('text.scrub-note').at({x: (x0 + x1)/2, y: yb + 11, textAnchor: 'middle'}).text('Fortune lists, mostly one year in five')
    }
    stripG.html('')
    if (tops.length){
      var ext = d3.extent(tops, d => d.p)
      var sy = d3.scaleLog().domain([ext[0]/1.2, ext[1]*1.05]).range([TRACK - 7, 14])
      var best = tops.reduce((a, b) => b.p > a.p ? b : a)
      stripG.appendMany('circle', tops).at({cx: d => sx(d.year), cy: d => sy(d.p), r: mobile ? 1.9 : 2.3,
        fill: d => d.record ? '#3b4048' : '#bfc4ca'})
        .on('mouseenter', d => { if (!coarse) stripTip.text(S.shortAt(d.s, d.year) + mark(d.s, m) + ' ' + yy(d.year) + ' ' + S.perText(d.r, m))
          .at({x: Math.min(scrubW - 4, Math.max(4, sx(d.year))), textAnchor: sx(d.year) > scrubW*.7 ? 'end' : sx(d.year) < scrubW*.3 ? 'start' : 'middle'}); stripRec.st({opacity: 0}) })
        .on('mouseleave', () => { stripTip.text(''); stripRec.st({opacity: 1}) })
      var bx = sx(best.year), anchor = bx > scrubW - 40 ? 'end' : bx < 40 ? 'start' : 'middle'
      var stripRec = stripG.append('text.strip-rec').at({x: anchor == 'end' ? bx + 4 : anchor == 'start' ? bx - 4 : bx, y: sy(best.p) - 5, textAnchor: anchor})
        .text('#1 ' + S.shortAt(best.s, best.year) + ' ' + yy(best.year))
    }
    var on = st.year != null
    handle.st({display: on ? null : 'none'}).at({x: sx(on ? st.year : S.Y1) - 4.5})
    scrubSvg.attr('aria-valuenow', on ? Math.round(st.year) : null).attr('aria-valuetext', on ? Math.round(st.year) : 'all years')
    yc.select('.all').classed('on', !on).attr('aria-pressed', !on)
    yc.select('.play').classed('playing', !!playTimer).attr('aria-label', playTimer ? 'pause' : 'play')
  }
  function scrubTo(px){ setYear(snapYear(Math.max(S.Y0, Math.min(S.Y1, sx.invert(px)))), true) }
  scrubSvg.on('mousedown', function(){
    d3.event.preventDefault()
    scrubTo(d3.mouse(scrubSvg.node())[0])
    d3.select(window).on('mousemove.scrub', () => scrubTo(d3.mouse(scrubSvg.node())[0]))
      .on('mouseup.scrub', () => d3.select(window).on('mousemove.scrub', null).on('mouseup.scrub', null))
  })
  scrubSvg.on('touchstart', function(){ d3.event.preventDefault(); scrubTo(d3.touches(scrubSvg.node())[0][0]) })
  scrubSvg.on('touchmove', function(){ d3.event.preventDefault(); scrubTo(d3.touches(scrubSvg.node())[0][0]) })
  scrubSvg.on('keydown', function(){
    var k = d3.event.key, ys = M.years[cur.m], i = st.year == null ? ys.length - 1 : ys.indexOf(snapYear(st.year))
    var ni = k == 'ArrowLeft' || k == 'ArrowDown' ? i - 1 : k == 'ArrowRight' || k == 'ArrowUp' ? i + 1 : k == 'Home' ? 0 : k == 'End' ? ys.length - 1 : null
    if (ni == null) return
    d3.event.preventDefault()
    setYear(ys[Math.max(0, Math.min(ys.length - 1, ni))], true)
  })

  // the big year sits in the empty corner: top right when y is per employee, bottom right for totals.
  // On a desktop, moving the mouse across it moves through time.
  var bigYear = gM.append('text.big-year').at({textAnchor: 'end'})
  var heldNote = gM.append('text.held-note').at({textAnchor: 'end'})
  var bigHit = gO.append('rect').at({fill: 'none', width: 0, height: 0}).st({pointerEvents: 'all', cursor: 'ew-resize'})
  var bigYearBox = null
  function placeBigYear(){
    var hm = panelH(cur.m), size = mobile ? 40 : 72, top = cur.f == 'per'
    var base = top ? size*.78 + (mobile ? 18 : 24) : hm - (mobile ? 10 : 14)
    bigYear.at({x: pw - 10, y: base}).st({fontSize: size + 'px'})
    heldNote.at({x: pw - 12, y: top ? base + 15 : base - size*.78})
    var on = st.year != null
    var bw = size*2.3
    bigYearBox = on ? [pw - 10 - bw, base - size*.75 - 2, bw + 4, size*.75 + 18] : null
    bigHit.at({x: pw - 10 - bw, y: base - size*.78, width: on && !mobile ? bw : 0, height: on && !mobile ? size*.85 : 0})
  }
  bigHit.on('mousemove', function(){
    if (st.year == null) return
    var p = d3.mouse(this)
    var x0 = +bigHit.attr('x'), w = +bigHit.attr('width')
    var y = snapYear(S.Y0 + (S.Y1 - S.Y0)*Math.max(0, Math.min(1, (p[0] - x0)/w)))
    if (y != Math.round(st.year)) setYear(y, true)
  })

  function syncYearText(){
    var on = st.year != null, Y = on ? Math.floor(st.year + 1e-6) : null
    if (on && playTimer) Y = arrivalYear()
    bigYear.text(on ? Y : '')
    var med = on ? M.median[cur.m][Y] : null
    heldNote.text(on && med && med.year < Y - 1 ? med.year + ' list' : '')
  }
  // the last full list reached: what the labels, the list and the readout describe while playing
  function arrivalYear(){
    var ys = M.years[cur.m], T = st.year, a = ys[0]
    ys.forEach(y => { if (y <= T + 1e-6) a = y })
    return a
  }
  var lastYearInt = null
  function setYear(y, fromUser){
    var was = st.year != null
    if ((fromUser || y == null) && playTimer) stopPlay(true)
    st.year = y == null ? null : playTimer ? y : snapYear(y)
    st.hover = null; hoverG.html('')
    resolveSelYear()
    var fr = frameNow()
    if (was != (y != null)){ drawBg(fr); labelG.html(''); placedFixed = []; yearLabelG.html(''); yearItems = [] }
    drawFg(fr)
    var yi = y == null ? null : Math.floor(st.year + 1e-6)
    if (yi != lastYearInt || was != (y != null)){
      lastYearInt = yi
      drawBench(fr)
      drawBenchLabel()
      S.ui.readout(); S.ui.ranks(); S.ui.chips()
    }
    syncYearText()
    placeBigYear()
    drawScrubber()
    if (y == null){ yearLabelG.html(''); yearItems = []; placeFixedLabels() }
    else if (!playTimer) placeYearLabels()
    qtDirty = true
    drawHoverLabels()
    S.writeHash()
  }
  // a picked company follows the year: its point that year, or no pick when it has none
  function resolveSelYear(){
    if (!st.sel) return
    if (st.year == null){ resolveSel(); return }
    var sh = M.shownAt(cur.m, st.sel.s.idx, Math.floor(st.year + 1e-6))
    if (sh) st.sel.r = sh.r; else st.sel = null
  }
  function stopPlay(quiet){
    if (!playTimer) return
    playTimer.stop(); playTimer = null
    if (quiet) return
    // a paused frame is always a full list, with every label placed again
    lastYearInt = null
    setYear(snapYear(st.year))
  }
  function togglePlay(){
    if (playTimer){ stopPlay(); return }
    if (st.view == 'grid') return
    var ys = M.years[cur.m]
    var i0 = st.year == null || snapYear(st.year) >= ys[ys.length - 1] ? 0 : ys.indexOf(snapYear(st.year))
    var seq = ys.slice(i0)
    // a quarter second a year; a glide between five-year lists takes a little longer
    var tms = [0]
    for (var i = 1; i < seq.length; i++) tms.push(tms[i-1] + (seq[i] - seq[i-1] > 1 ? 420 : 250))
    setYear(seq[0])
    var lastArr = null
    playTimer = d3.timer(el => {
      var j = d3.bisectRight(tms, el) - 1
      if (j >= seq.length - 1){ st.year = seq[seq.length - 1]; stopPlay(); return }
      var k = (el - tms[j])/(tms[j+1] - tms[j])
      st.year = seq[j] + (seq[j+1] - seq[j])*k
      var fr = frameNow()
      drawFg(fr)
      handle.at({x: sx(st.year) - 4.5})
      var arr = arrivalYear()
      if (arr != lastArr){
        lastArr = arr
        syncYearText()
        drawBench(fr); drawBenchLabel()
        placeYearLabels()
        S.ui.ranks(); S.ui.readout(); S.ui.chips()
      } else moveYearLabels()
    })
    drawScrubber()
  }

  // ---------- first paint; the other measures' positions are computed while the page is idle ----------
  setTitles()
  render(settledFrame())
  drawMinorY()
  drawIsoLabels()
  drawBenchLabel()
  syncYearText()
  placeBigYear()
  drawScrubber()
  if (st.year != null){ drawFg(settledFrame()); placeYearLabels() } else placeFixedLabels()
  if (st.sel){ resolveSelYear(); drawFg(settledFrame()); drawHoverLabels() }
  var idle = window.requestIdleCallback || (f => setTimeout(f, 300))
  var warm = [['rev', 'per'], ['rev', 'tot'], ['prof', 'per'], ['prof', 'tot'], ['value', 'per'], ['value', 'tot']]
  ;(function next(){
    if (!warm.length) return
    idle(() => {
      var w = warm.shift()
      YS.get(w[0], w[1])
      S.bgLists(w[0], w[1])
      if (!mobile && w[0] + w[1] != cur.m + cur.f){ segPairs(cur.m + cur.f, w[0] + w[1]); segPairs(w[0] + w[1], cur.m + cur.f) }
      M.ranking(w[0], null)
      next()
    })
  })()

  return {
    setMeasure: m => go(m, cur.f),
    setFrame: f => go(cur.m, f),
    // the measure changed while the chart was hidden behind the small charts
    syncMeasure: () => { cur = {m: st.measure, f: st.frame}; if (st.year != null) st.year = snapYear(st.year); settle() },
    setYear, togglePlay,
    setHighlights: () => { st.hover = null; refreshHighlights() },
    addHighlight: (id, select, r) => {
      if (st.highlights.indexOf(id) < 0) st.highlights.push(id)
      if (select){ var s = M.byId[id]; st.sel = {s, r: r || null} }
      refreshHighlights()
    },
    removeHighlight: id => {
      st.highlights = st.highlights.filter(d => d != id)
      refreshHighlights()
    },
    // light a company from the panel without adding it
    preview: (s, r) => {
      // touch screens send a mouseenter before each tap; only a real pointer previews
      if (anim || coarse) return
      if (!s){ setHover(null); return }
      r = rowNow(s, r)
      if (!r) return
      setHover([0, 0, s, r])
    },
    pick: s => { var r = rowNow(s); if (!r) return; st.sel = {s, r}; drawFg(frameNow()); drawHoverLabels(); S.ui.update(); S.writeHash() },
    rowNow: (s, r) => rowNow(s, r),
    destroy: () => { if (anim) anim.timer.stop(); if (playTimer) playTimer.stop(); playTimer = null; d3.select(window).on('mousemove.scrub', null) },
    // page coordinates of a company's point in the current view (used by the headless checks)
    pointAt: (id, year) => {
      var s = M.byId[id], m = cur.m, P = P_(settledFrame())
      if (!s) return null
      var r = st.year != null ? (dotById.get(id) || {}).r : seriesPts(s, m).filter(r => yearOf(r, m) == year && r.kind != 'event')[0]
      if (!r) return null
      var py = st.year != null ? dotById.get(id).y : yAt(P, r._i), px = st.year != null ? dotById.get(id).x : xs[r._i]
      if (py !== py) return null
      var box = root.node().getBoundingClientRect()
      return [box.left + window.scrollX + mg.left + px, box.top + window.scrollY + mg.top + py]
    },
    // page coordinates of every point of a company, for the fly between views
    linePage: (s) => {
      var m = cur.m, P = P_(settledFrame()), box = root.node().getBoundingClientRect(), out = []
      S.segsOf(s, m, cur.f).forEach(sg => {
        var y1 = yAt(P, sg.a), y2 = yAt(P, sg.b)
        if (y1 === y1 && y2 === y2) out.push([sg.a, sg.b, box.left + mg.left + xs[sg.a], box.top + mg.top + y1, box.left + mg.left + xs[sg.b], box.top + mg.top + y2, sg.est])
      })
      return out
    },
    info: () => ({pw, ph, mobile, labels: placedFixed.map(it => it.lines.map(l => l.parts.map(p => p[0]).join('')).join(' / ')),
      yearLabels: yearItems.map(it => it.lines.map(l => l.parts.map(p => p[0]).join('')).join(' / ')),
      hover: hoverG.selectAll('text').nodes().map(n => n.textContent)}),
  }
}
