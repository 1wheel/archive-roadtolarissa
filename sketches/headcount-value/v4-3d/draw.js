// v4: one fixed frame. x = employees (log; 1-99 staff in a compressed strip), y = dollars per employee (log, 2025
// dollars; a compressed band below for losses). The lenses (revenue, profit, market value) only move dots up or
// down; the margin lens turns the box a quarter-turn about the vertical axis so revenue per employee comes round
// to the x axis (the one 3D move left from the cube). Canvas for panels, lines and dots; an SVG overlay for text.
window.drawV4 = function(M){
  var NAVY = '#1d3557', ORANGE = '#e07a1f', GREY = '#878e95', INK = '#000'
  var PANEL = '#EAECED', PANEL_OFF = '#F5F6F7', DIAG = '#a3a9ae', AGG = '#333'
  var UP = '#2c6fb0', DOWN = '#d0573b'
  var YEARS = M.years, log10 = Math.log10
  var ANCHORS = ['c:walmart', 'c:apple', 'c:nvidia']

  function clamp(v, a, b){ return Math.max(a, Math.min(b, v)) }
  function lerp(a, b, t){ return a + (b - a) * t }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] }) }
  function fmtUSD(v, digits){
    if (v == null || isNaN(v)) return '–'
    var a = Math.abs(v), s = v < 0 ? '−$' : '$', d = digits || 3
    function sig(x){ return (+x.toPrecision(d)).toString() }
    if (a >= 1e12) return s + sig(a / 1e12) + 'T'
    if (a >= 1e9) return s + sig(a / 1e9) + 'B'
    if (a >= 1e6) return s + sig(a / 1e6) + 'M'
    if (a >= 1e3) return s + sig(a / 1e3) + 'k'
    return s + Math.round(a)
  }
  function fmtN(v){ return v == null ? '' : Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  function pct(v){
    if (v == null || !isFinite(v)) return '–'
    var a = Math.abs(v) * 100
    return (v < 0 ? '−' : '') + (a >= 10 ? Math.round(a) : a >= 1 ? a.toFixed(1) : a.toFixed(2)) + '%'
  }

  // ---- lenses ----------------------------------------------------------------------------------------------------
  var VIEWS = {
    rev: {btn: 'Revenue', h1: 'Revenue per employee', xk: 'emp', y: 'rpe', ok: 'okRev', metric: 'rpe',
          yTitle: 'Revenue per employee', list: 'revenue per employee', est: function(r){ return r.revEst || r.revRun }},
    prof: {btn: 'Profit', h1: 'Profit per employee', xk: 'emp', y: 'ppe', ok: 'okProf', metric: 'ppe',
           yTitle: 'Profit per employee', list: 'profit per employee', est: function(r){ return r.profEst }},
    margin: {btn: 'Margin', h1: 'Profit margin', xk: 'rpe', y: 'ppe', ok: 'okMargin', metric: 'margin',
             yTitle: 'Profit per employee', list: 'profit margin', est: function(r){ return r.revEst || r.revRun || r.profEst }},
    value: {btn: 'Market value', btnShort: 'Value', h1: 'Market value per employee', xk: 'emp', y: 'vpe', ok: 'okVal', metric: 'vpe',
            yTitle: 'Market value per employee', list: 'market value per employee', est: function(r){ return r.valBook }}
  }
  // the margin lens is gone: staff cancels out of a margin, so it can't share this frame (it stays a row in the record)
  var VIEW_KEYS = ['rev', 'prof', 'value']
  var LIST_COLS = {
    rev: [{k: 'rpe', t: 'revenue'}, {k: 'ppe', t: 'profit'}],
    prof: [{k: 'ppe', t: 'profit'}, {k: 'rpe', t: 'revenue'}],
    margin: [{k: 'margin', t: 'margin'}, {k: 'ppe', t: 'profit'}],
    value: [{k: 'vpe', t: 'value'}, {k: 'rpe', t: 'revenue'}]
  }
  var DIAGS = {
    rev: {tot: [1e9, 1e10, 1e11, 1e12], unit: 'revenue'},
    prof: {tot: [1e8, 1e9, 1e10, 1e11], unit: 'profit'},
    value: {tot: [1e9, 1e10, 1e11, 1e12, 1e13], unit: 'value'},
    margin: {m: [1, 0.1, 0.01]}
  }

  var state = {view: 'rev', year: 2025, small: false, change: false, hover: null, listHover: null, pin: null, playing: false}
  function focusId(){ return state.hover || state.listHover || state.pin }

  // per company: rows by year
  M.cos.forEach(function(c){ c.byYear = {}; c.rows.forEach(function(r){ c.byYear[r.year] = r }) })

  // ---- dom ---------------------------------------------------------------------------------------------------------
  var root = d3.select('.hv4')
  var wrap = root.select('.chart-wrap')
  var canvas = wrap.select('canvas').node(), ctx = canvas.getContext('2d')
  var svg = wrap.select('svg.overlay'), svgNode = svg.node()
  var gTicks = svg.append('g').st({'pointer-events': 'none'})
  var gDiag = svg.append('g').st({'pointer-events': 'none'})
  var gAgg = svg.append('g').st({'pointer-events': 'none'})
  var gLabs = svg.append('g').st({'pointer-events': 'none'})
  var gYr = svg.append('g').st({'pointer-events': 'none'})
  var gFocus = svg.append('g').st({'pointer-events': 'none'})
  var focusRing = gFocus.append('circle.focus-ring').st({display: 'none'})
  var tt = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  var mctx = document.createElement('canvas').getContext('2d')
  function textW(s, size, weight){
    mctx.font = (weight || 500) + ' ' + size + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'
    return mctx.measureText(s).width
  }

  // ---- geometry: fixed for every lens ----------------------------------------------------------------------------
  // y, top to bottom: '$300M+' bin, $1k-$300M (log), the +-$1k row, losses -$1k to -$100M (log, compressed)
  // x: 1-99 staff (log, compressed), 100 to 3M staff (log); the margin lens: $10k-$300M revenue/employee, '$300M+' bin
  var U = {bin: 0.36, gap: 0.12, row: 0.36, lossK: 0.2, stripK: 0.42}
  var LV = {lo: 3, hi: log10(3e8), lossHi: 8, xHi: log10(3e6), rLo: 4}
  var W, H, mobile, FONT, MARG, P = {}, G = {}, pxX, pxY, dpr, RAD
  // the y geometry of a lens: with the +-$1k row and the loss band (profit), or without them, the log panel taking
  // the whole height (revenue and value, which are never negative)
  var YKEYS = ['binT', 'binB', 'mainT', 'mainB', 'rowT', 'rowB', 'lossT', 'lossB', 'lo']
  function geoFor(view){
    // the log panel starts at $1k for profit, $10k for revenue and value (nothing sits below)
    var loss = lossActive(view), lo = view == 'prof' ? LV.lo : LV.lo + 1
    var units = U.bin + U.gap + (LV.hi - lo) + (loss ? U.gap + U.row + U.gap + (LV.lossHi - LV.lo) * U.lossK : 0)
    var py = P.h / units, g = {pxY: py, lo: lo}
    g.binT = P.t; g.binB = P.t + U.bin * py
    g.mainT = g.binB + U.gap * py; g.mainB = g.mainT + (LV.hi - lo) * py
    if (loss){
      g.rowT = g.mainB + U.gap * py; g.rowB = g.rowT + U.row * py
      g.lossT = g.rowB + U.gap * py; g.lossB = P.b
    } else {
      // folded away just under the panel (clipped)
      g.rowT = g.rowB = g.lossT = g.lossB = P.b + 3
    }
    return g
  }
  function geoNow(){ var g = {pxY: pxY}; YKEYS.forEach(function(k){ g[k] = G[k] }); return g }
  function applyGeo(g){ pxY = g.pxY; YKEYS.forEach(function(k){ G[k] = g[k] }) }
  function size(){
    W = Math.max(300, Math.floor(wrap.node().getBoundingClientRect().width))
    mobile = W < 560
    FONT = mobile ? 10 : 11
    RAD = mobile ? {dot: 2.3, lab: 3.1} : {dot: 2.8, lab: 3.6}
    var top = wrap.node().getBoundingClientRect().top + window.pageYOffset
    H = mobile ? Math.round(W * 1.2) : Math.round(clamp(window.innerHeight - top - 30, 430, Math.min(W * 1.02, 800)))
    MARG = mobile ? {l: 50, r: 8, t: 24, b: 36} : {l: 58, r: 14, t: 28, b: 42}
    P = {l: MARG.l, t: MARG.t, w: W - MARG.l - MARG.r, h: H - MARG.t - MARG.b}
    P.r = P.l + P.w; P.b = P.t + P.h
    pxX = P.w / (2 * U.stripK + U.gap + (LV.xHi - 2))
    applyGeo(geoFor(state.view))
    G.stripL = P.l; G.stripR = P.l + 2 * U.stripK * pxX
    G.mainL = G.stripR + U.gap * pxX; G.mainR = P.r
    G.rBinR = P.r; G.rBinL = P.r - U.bin * pxX; G.rR = G.rBinL - U.gap * pxX; G.rL = P.l
    dpr = window.devicePixelRatio || 1
    wrap.st({height: H + 'px'})
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
    d3.select(canvas).st({width: W + 'px', height: H + 'px'})
    svg.at({width: W, height: H})
  }
  function yMain(lv){ return G.mainB - (lv - G.lo) * pxY }
  function yLoss(lv){ return G.lossT + (lv - LV.lo) * U.lossK * pxY }
  function yOf(v){
    if (v == null || isNaN(v)) return null
    if (v >= 3e8) return (G.binT + G.binB) / 2
    if (v >= 1e3) return yMain(Math.max(G.lo, log10(v)))
    if (v > -1e3) return (G.rowT + G.rowB) / 2
    return yLoss(Math.min(LV.lossHi, log10(-v)))
  }
  function xStaff(e){
    var le = log10(e)
    if (le < 2) return G.stripL + Math.max(0, le) * U.stripK * pxX
    return G.mainL + (Math.min(LV.xHi, le) - 2) * pxX
  }
  function xRev(v){
    if (v >= 3e8) return (G.rBinL + G.rBinR) / 2
    return xRevLv(log10(v))
  }
  function xRevLv(lv){ return G.rL + (clamp(lv, LV.rLo, LV.hi) - LV.rLo) * (G.rR - G.rL) / (LV.hi - LV.rLo) }
  function pos(r, view){
    var V = VIEWS[view], v = r[V.y]
    if (v == null) return null
    if (V.xk == 'rpe') return r.rpe == null ? null : [xRev(r.rpe), yOf(v)]
    return r.emp > 0 ? [xStaff(r.emp), yOf(v)] : null
  }

  // ---- ranks ---------------------------------------------------------------------------------------------------------
  function eligible(r, view){ return r[VIEWS[view].ok] && (state.small || r.emp >= 100) }
  var ranked = {}, rankOf = {}
  function computeRanks(){
    var Y = M.byYear[state.year] || []
    VIEW_KEYS.forEach(function(k){
      var m = VIEWS[k].metric
      var list = Y.filter(function(r){ return eligible(r, k) }).sort(function(a, b){ return b[m] - a[m] })
      ranked[k] = list
      var map = rankOf[k] = {}
      list.forEach(function(r, i){ map[r.id] = i + 1 })
    })
  }
  // #1 and counts in every year, for the time bar
  var yearStats = {}
  function computeYearStats(){
    YEARS.forEach(function(y){
      var Y = M.byYear[y] || [], o = yearStats[y] = {}
      VIEW_KEYS.forEach(function(k){
        var m = VIEWS[k].metric, best = null, n = 0
        Y.forEach(function(r){
          if (pos(r, k) == null && !(k == 'margin' ? r.rpe != null && r.ppe != null : r[VIEWS[k].y] != null)) return
          n++
          if (eligible(r, k) && (!best || r[m] > best[m])) best = r
        })
        o[k] = {top: best, n: n}
      })
    })
  }

  // ---- dots and the tween ----------------------------------------------------------------------------------------------
  var dots = {}, dotList = []
  var tw = null, rested = false, dirty = true
  // under 100 staff: full ink in its lighter strip (drawn, never ranked)
  function visOp(r){ return 1 }
  function retarget(o){
    o = o || {}
    // the y geometry moves with the lens: targets are placed in the new one, the chrome slides between the two
    var gFrom = geoNow()
    applyGeo(geoFor(state.view))
    var gTo = geoNow()
    var Y = M.byYear[state.year] || [], seen = {}
    Y.forEach(function(r){
      var p = pos(r, state.view), d = dots[r.id]
      if (!d){ d = dots[r.id] = {id: r.id, co: r.co, x: p ? p[0] : 0, y: p ? p[1] : 0, op: 0} }
      seen[r.id] = 1
      d.row = r; d.gone = false
      d.fx = d.x; d.fy = d.y; d.fop = d.op
      if (p){ d.tx = p[0]; d.ty = p[1]; d.top = visOp(r) } else { d.tx = d.x; d.ty = d.y; d.top = 0 }
      if (d.fop < 0.03){ d.fx = d.tx; d.fy = d.ty }        // entering dots appear in place
    })
    Object.keys(dots).forEach(function(id){
      if (seen[id]) return
      var d = dots[id]
      d.gone = true; d.fx = d.tx = d.x; d.fy = d.ty = d.y; d.fop = d.op; d.top = 0
    })
    dotList = d3.values(dots)
    chromeCache = {}
    var turn = o.fromView && VIEWS[o.fromView].xk != VIEWS[state.view].xk
    tw = {t0: performance.now(), dur: o.dur == null ? 600 : o.dur, ease: o.linear ? d3.easeLinear : d3.easeCubicInOut,
          from: o.fromView || state.view, to: state.view, turn: turn, back: turn && o.fromView == 'margin', e: 0, ex: 0,
          kind: o.fromView ? 'view' : 'year', gFrom: gFrom, gTo: gTo}
    rested = false; dirty = true
    computeRanks()
    dropHoverLabels(true)
    placeLabels(tw.kind)
    updateList(); updateKey(); updateTitle(); updateScrubFocus(); updateRecord()
  }
  function turnW(e){ var a = e * Math.PI / 2, s = Math.sin(a), c = Math.cos(a); return s / (s + c) }
  function stepTween(now){
    if (!tw) return false
    var t = tw.dur > 0 ? clamp((now - tw.t0) / tw.dur, 0, 1) : 1
    var e = tw.ease(t), ex = tw.turn ? turnW(e) : e
    tw.e = e; tw.ex = ex
    if (tw.gFrom && tw.gTo){
      var gg = {pxY: lerp(tw.gFrom.pxY, tw.gTo.pxY, e)}
      YKEYS.forEach(function(k){ gg[k] = lerp(tw.gFrom[k], tw.gTo[k], e) })
      applyGeo(t >= 1 ? tw.gTo : gg)
    }
    for (var i = 0; i < dotList.length; i++){
      var d = dotList[i]
      d.x = lerp(d.fx, d.tx, ex); d.y = lerp(d.fy, d.ty, e); d.op = lerp(d.fop, d.top, e)
    }
    if (t >= 1){
      dotList.forEach(function(d){ if (d.gone) delete dots[d.id] })
      dotList = d3.values(dots)
      tw = null
      return 'done'
    }
    return true
  }

  // ---- render -----------------------------------------------------------------------------------------------------------
  // during the margin turn the box shows two faces: the old x axis on one (shrinking), the new on the other
  function faceOf(kind){
    if (!tw || !tw.turn) return {k: 1, o: 0}
    var w = tw.ex, a = 1 - w, isNew = kind == VIEWS[tw.to].xk
    // forward (to margin) the new face comes in from the right; back from margin, from the left
    if (!tw.back) return isNew ? {k: w, o: a * P.w} : {k: a, o: 0}
    return isNew ? {k: w, o: 0} : {k: a, o: w * P.w}
  }
  function fx(face, x){ return P.l + face.o + (x - P.l) * face.k }
  function viewOp(k){
    // chrome of a lens fades out and in across a lens change (the margin turn keeps both faces until mid-way)
    if (!tw || tw.from == tw.to) return k == state.view ? 1 : 0
    if (k == tw.to) return clamp((tw.e - 0.45) / 0.55, 0, 1)
    if (k == tw.from) return clamp(1 - tw.e / 0.55, 0, 1)
    return 0
  }

  function render(){
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    ctx.save()
    ctx.beginPath(); ctx.rect(P.l - 1, P.t - 1, P.w + 2, P.h + 2); ctx.clip()
    drawPanels()
    drawDiagonals()
    drawAgg()
    if (state.change) drawChange()
    drawAnchors()
    drawDots()
    drawHistory()
    ctx.restore()
    drawTicks()
    drawLabels()
    drawFocus()
  }

  function mixCol(a, b, t){ return d3.interpolateRgb(a, b)(clamp(t, 0, 1)) }
  function lossActive(view){ return view == 'prof' || view == 'margin' }
  function drawPanels(){
    var kinds = tw && tw.turn ? [VIEWS[tw.from].xk, VIEWS[tw.to].xk] : [VIEWS[state.view].xk]
    // how active the profit-only bands are (the +-$1k row and the loss band)
    var la = !tw || tw.from == tw.to ? (lossActive(state.view) ? 1 : 0) : lerp(lossActive(tw.from) ? 1 : 0, lossActive(tw.to) ? 1 : 0, tw.e)
    var yb = [[G.binT, G.binB, 1], [G.mainT, G.mainB, 1], [G.rowT, G.rowB, la], [G.lossT, G.lossB, la]]
    kinds.forEach(function(kind){
      var face = faceOf(kind)
      var xb = kind == 'emp' ? [[G.stripL, G.stripR, state.small ? 1 : 0], [G.mainL, G.mainR, 1]] : [[G.rL, G.rR, 1], [G.rBinL, G.rBinR, 1]]
      xb.forEach(function(xx){
        yb.forEach(function(yy){
          ctx.fillStyle = mixCol(PANEL_OFF, PANEL, Math.min(xx[2], yy[2]))
          var x0 = fx(face, xx[0]), x1 = fx(face, xx[1])
          ctx.fillRect(x0, yy[0], x1 - x0, yy[1] - yy[0])
        })
      })
      // gridlines: decades
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1
      ctx.beginPath()
      var xs = kind == 'emp' ? [0, 1].map(function(v){ return G.stripL + v * U.stripK * pxX }).concat(d3.range(2, 7).map(function(v){ return G.mainL + (v - 2) * pxX }))
        : d3.range(4, 9).map(function(v){ return xRev(Math.pow(10, v)) })
      xs.forEach(function(x){
        if (kind == 'emp' && x <= G.stripL + 0.5) return
        var X = Math.round(fx(face, x)) + 0.5
        ;[[G.mainT, G.mainB], [G.binT, G.binB], [G.rowT, G.rowB], [G.lossT, G.lossB]].forEach(function(yy){ ctx.moveTo(X, yy[0]); ctx.lineTo(X, yy[1]) })
      })
      var x0 = fx(face, P.l), x1 = fx(face, P.r)
      d3.range(4, 9).forEach(function(v){ var Y = Math.round(yMain(v)) + 0.5; ctx.moveTo(x0, Y); ctx.lineTo(x1, Y) })
      d3.range(4, 9).forEach(function(v){ var Y = Math.round(yLoss(v)) + 0.5; if (Y < G.lossB - 1){ ctx.moveTo(x0, Y); ctx.lineTo(x1, Y) } })
      ctx.stroke()
    })
    // the hinge of the turn
    if (tw && tw.turn){
      var hx = P.l + (tw.back ? tw.ex : 1 - tw.ex) * P.w
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(hx, P.t); ctx.lineTo(hx, P.b); ctx.stroke()
    }
  }

  // per-employee diagonals: a fixed total (revenue, profit, value) on the staff lenses, margins on the margin lens
  function diagSegs(view){
    var D = DIAGS[view], out = []
    if (D.m){
      D.m.forEach(function(m){
        var lm = log10(m), a = Math.max(LV.rLo, LV.lo - lm), b = Math.min(LV.hi, LV.hi - lm)
        if (b <= a) return
        out.push({p0: [xRevLv(a), yMain(a + lm)], p1: [xRevLv(b), yMain(b + lm)],
                  t: m == 1 ? '100% margin' : Math.round(m * 100) + '%', right: b == LV.hi})
      })
      return out
    }
    D.tot.forEach(function(T, i){
      var e0 = Math.max(100, T / 3e8), e1 = Math.min(3e6, T / Math.pow(10, G.lo))
      if (e1 <= e0 * 1.05) return
      out.push({p0: [xStaff(e0), yMain(log10(T / e0))], p1: [xStaff(e1), yMain(log10(T / e1))],
                t: fmtUSD(T) + (i == D.tot.length - 1 ? ' ' + D.unit : ''), right: e1 >= 3e6 * 0.999})
    })
    return out
  }
  function drawDiagonals(){
    VIEW_KEYS.forEach(function(k){
      var op = viewOp(k)
      if (op <= 0.01) return
      var face = faceOf(VIEWS[k].xk)
      ctx.globalAlpha = op
      ctx.strokeStyle = DIAG; ctx.lineWidth = 1; ctx.setLineDash([3, 3])
      ctx.beginPath()
      diagSegs(k).forEach(function(s){ ctx.moveTo(fx(face, s.p0[0]), s.p0[1]); ctx.lineTo(fx(face, s.p1[0]), s.p1[1]) })
      ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1
    })
  }

  // the S&P 500 overall: sum of members' revenue (profit, value) over the sum of their staff
  function aggLines(view, year){
    var A = M.agg[year]
    if (!A) return []
    if (view == 'margin'){
      if (A.rev == null || A.prof == null) return []
      return [{x0: xRev(A.rev), y0: G.mainT, x1: xRev(A.rev), y1: G.mainB, kind: 'v'},
              {x0: G.rL, y0: yOf(A.prof), x1: G.rR, y1: yOf(A.prof), kind: 'h', v: A.margin, cx: xRev(A.rev)}]
    }
    var v = A[{rev: 'rev', prof: 'prof', value: 'value'}[view]]
    if (v == null) return []
    return [{x0: G.mainL, y0: yOf(v), x1: G.mainR, y1: yOf(v), kind: 'h', v: v}]
  }
  function drawAgg(){
    VIEW_KEYS.forEach(function(k){
      var op = viewOp(k)
      if (op <= 0.01) return
      var face = faceOf(VIEWS[k].xk)
      ;[state.year].concat(state.change && changeFrom() ? [changeFrom()] : []).forEach(function(y, j){
        ctx.globalAlpha = op * (j ? 0.55 : 1)
        ctx.strokeStyle = AGG; ctx.lineWidth = 1; ctx.setLineDash(j ? [1, 2] : [4, 3])
        ctx.beginPath()
        aggLines(k, y).forEach(function(s){ ctx.moveTo(fx(face, s.x0), s.y0); ctx.lineTo(fx(face, s.x1), s.y1) })
        ctx.stroke()
      })
      ctx.setLineDash([]); ctx.globalAlpha = 1
    })
  }

  // ---- ten-year change: every company's segment from where it stood then to now -----------------------------
  function changeFrom(){
    var y = state.year, best = null
    YEARS.forEach(function(z){ if (z <= y - 10) best = z })
    if (best == null) YEARS.forEach(function(z){ if (z < y && best == null) best = z })
    return best
  }
  function posLerp(r){
    if (!tw || tw.from == tw.to) return pos(r, state.view)
    var a = pos(r, tw.from), b = pos(r, tw.to)
    if (!a || !b) return b || null
    return [lerp(a[0], b[0], tw.ex), lerp(a[1], b[1], tw.e)]
  }
  // which y band a row sits in on this lens: the log panel ('main') or a clamped row or bin
  function band(r){
    var v = r[VIEWS[state.view].y]
    if (v == null) return null
    if (v >= 3e8) return 'bin'
    if (v >= 1e3) return state.view == 'margin' && r.rpe >= 3e8 ? 'bin' : 'main'
    return v > -1e3 ? 'row' : 'loss'
  }
  function drawChange(){
    var y0 = changeFrom(), m = VIEWS[state.view].metric
    if (y0 == null) return
    var fade = tw && tw.from == tw.to ? tw.e : 1, f = focusId()
    ctx.lineWidth = 1
    dotList.forEach(function(d){
      if (d.gone || !(d.op > 0.05)) return
      var then = d.co.byYear[y0]
      if (!then) return
      var p = posLerp(then)
      if (!p) return
      var a = then[m], b = d.row[m]
      if (a == null || b == null) return
      if (band(then) != band(d.row) || band(d.row) != 'main') return
      var key = d.labPri != null || d.id == f
      ctx.globalAlpha = fade * d.op * (f && d.id != f ? 0.18 : key ? 0.85 : 0.42)
      ctx.strokeStyle = b >= a ? UP : DOWN
      ctx.lineWidth = key ? 1.4 : 1
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(d.x, d.y); ctx.stroke()
    })
    ctx.globalAlpha = 1
  }

  // ---- dots ---------------------------------------------------------------------------------------------------------------
  // figures that aren't comparable on this lens: gross sales (revenue), fund gains, staff at operators, one-off years
  function notComparable(r, view){
    return !!(r.fund || r.opStaff || (view == 'rev' && r.gross) || (r.oneoff && (r.oneoff == 'all' || r.oneoff == view)))
  }
  function dotKind(d){
    var r = d.row
    if (notComparable(r, state.view)) return 'gross'
    if (d.labPri != null) return 'lab'
    return 'grey'
  }
  var LAYER = {grey: 0, gross: 1, lab: 2}
  function drawDots(){
    var f = focusId(), V = VIEWS[tw ? tw.to : state.view]
    var list = dotList.filter(function(d){ return d.op > 0.01 })
    list.sort(function(a, b){ return LAYER[dotKind(a)] - LAYER[dotKind(b)] || (a.id == f) - (b.id == f) })
    list.forEach(function(d){
      var r = d.row, kind = dotKind(d), faint = d.top < 1 && d.top > 0
      var col = faint ? GREY : kind == 'gross' ? '#5f666d' : kind == 'lab' ? NAVY : GREY
      if (d.id == f) col = INK
      var rad = kind == 'grey' && d.id != f ? RAD.dot : RAD.lab
      d.r = rad
      var dim = f && d.id != f ? 0.35 : 1
      ctx.globalAlpha = d.op * dim
      var est = V.est(r), loss = r.ppe != null && r.ppe < 0
      if (kind == 'gross'){
        // not comparable: a hollow diamond, never a colour
        var q = rad + 0.6
        ctx.beginPath(); ctx.moveTo(d.x, d.y - q); ctx.lineTo(d.x + q, d.y); ctx.lineTo(d.x, d.y + q); ctx.lineTo(d.x - q, d.y); ctx.closePath()
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.stroke()
        return
      }
      ctx.beginPath(); ctx.arc(d.x, d.y, est || loss ? rad - 0.5 : rad, 0, 2 * Math.PI)
      if (est){
        ctx.setLineDash([1.6, 1.3]); ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.stroke(); ctx.setLineDash([])
      } else if (loss){
        ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.stroke()
      } else {
        ctx.fillStyle = col; ctx.fill()
        if (kind != 'grey'){ ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.8; ctx.stroke() }
      }
    })
    ctx.globalAlpha = 1
  }

  // ---- a few companies' paths at rest, up to the year on screen: time without hovering ---------------------------------
  var PATHS = ['c:walmart', 'c:exxonmobil', 'c:apple', 'c:nvidia', 'c:janestreet', 'c:tether']
  function drawAnchors(){
    var f = focusId()
    ctx.lineJoin = 'round'
    PATHS.forEach(function(id){
      var c = M.byId[id]
      if (!c || id == f) return
      var prev = null
      ctx.strokeStyle = NAVY; ctx.lineWidth = 1.1; ctx.globalAlpha = f ? 0.2 : 0.5
      ctx.beginPath()
      c.rows.forEach(function(r){
        if (r.year > state.year) return
        var p = posLerp(r)
        if (!p || band(r) != 'main'){ prev = null; return }
        if (r.year == state.year && dots[id] && !dots[id].gone) p = [dots[id].x, dots[id].y]
        if (prev && r.year - prev.year <= 6) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1])
        prev = r
      })
      ctx.stroke()
    })
    ctx.globalAlpha = 1
  }

  // ---- one company's whole history (hover, list row, search or click) ----------------------------------------------
  var histPts = []
  function drawHistory(){
    histPts = []
    var f = focusId()
    if (!f || !M.byId[f]) return
    var c = M.byId[f], pts = []
    c.rows.forEach(function(r){
      var p = posLerp(r)
      if (p) pts.push({r: r, x: p[0], y: p[1]})
    })
    // the current year's point is the moving dot
    var d = dots[f]
    pts.forEach(function(p){ if (d && p.r.year == state.year && !d.gone){ p.x = d.x; p.y = d.y } })
    histPts = pts
    if (pts.length < 2) return
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.lineJoin = 'round'
    for (var i = 1; i < pts.length; i++){
      var a = pts[i - 1], b = pts[i]
      var gap = b.r.year - a.r.year > 1
      var band = (a.r.ppe != null && b.r.ppe != null && VIEWS[state.view].y == 'ppe') && ((a.r.ppe > -1e3) != (b.r.ppe > -1e3) || (a.r.ppe >= 1e3) != (b.r.ppe >= 1e3))
      ctx.globalAlpha = gap || band ? 0.55 : 0.9
      ctx.setLineDash(gap || band ? [2, 3] : [])
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1
    ctx.fillStyle = INK
    pts.forEach(function(p){ ctx.beginPath(); ctx.arc(p.x, p.y, 1.7, 0, 2 * Math.PI); ctx.fill() })
  }

  // ---- axes and chrome text -------------------------------------------------------------------------------------------
  var POW = ['1', '10', '100', '1k', '10k', '100k', '1M', '10M', '100M', '1B']
  function tickData(){
    var out = []
    // y (every lens)
    d3.range(3, 9).forEach(function(v){ out.push({id: 'y' + v, x: P.l - 7, y: yMain(v) + FONT * 0.35, t: '$' + POW[v], a: 'end', op: clamp(1 - (G.lo - v) * 2, 0, 1)}) })
    out.push({id: 'ybin', x: P.l - 7, y: (G.binT + G.binB) / 2 + FONT * 0.35, t: '$300M+', a: 'end', op: 1, cls: 'band'})
    var pa = !tw || tw.from == tw.to ? (lossActive(state.view) ? 1 : 0) : lerp(lossActive(tw.from) ? 1 : 0, lossActive(tw.to) ? 1 : 0, tw.e)
    // the +-$1k row and the loss band exist only on the profit lens
    out.push({id: 'yrow', x: P.l - 7, y: (G.rowT + G.rowB) / 2 + FONT * 0.35, t: '±$1k', a: 'end', op: pa, cls: 'band'})
    ;[4, 6, 8].forEach(function(v){
      if (mobile && v == 4) return
      out.push({id: 'yl' + v, x: P.l - 7, y: Math.min(yLoss(v), G.lossB - 2) + FONT * 0.35, t: '−$' + POW[v] + (v == 8 && !mobile ? '+' : ''), a: 'end', op: pa})
    })
    // x: staff, or revenue per employee on the margin lens
    var kinds = tw && tw.turn ? [VIEWS[tw.from].xk, VIEWS[tw.to].xk] : [VIEWS[state.view].xk]
    kinds.forEach(function(kind){
      var face = faceOf(kind)
      var op = !tw || !tw.turn ? 1 : kind == VIEWS[tw.to].xk ? clamp((tw.e - 0.5) / 0.5, 0, 1) : clamp(1 - tw.e / 0.5, 0, 1)
      var yy = P.b + FONT + 5
      if (kind == 'emp'){
        ;[0, 1].forEach(function(v){ out.push({id: 'xe' + v, x: fx(face, G.stripL + v * U.stripK * pxX), y: yy, t: POW[v], a: v ? 'middle' : 'start', op: op * (state.small ? 1 : 0.6)}) })
        d3.range(2, 7).forEach(function(v){ out.push({id: 'xe' + v, x: fx(face, G.mainL + (v - 2) * pxX), y: yy, t: POW[v], a: 'middle', op: op}) })
        out.push({id: 'xet', x: fx(face, P.r), y: yy + FONT + 5, t: 'Employees →', a: 'end', op: op, cls: 'title'})
        out.push({id: 'xes', x: fx(face, (G.stripL + G.stripR) / 2), y: yy + FONT + 5, t: mobile ? 'under 100' : 'under 100 staff', a: 'middle', op: op * (state.small ? 1 : 0.6), cls: 'band'})
      } else {
        d3.range(4, 9).forEach(function(v){ out.push({id: 'xr' + v, x: fx(face, xRev(Math.pow(10, v))), y: yy, t: '$' + POW[v], a: 'middle', op: op}) })
        out.push({id: 'xrbin', x: fx(face, G.rBinR), y: yy, t: '$300M+', a: 'end', op: op, cls: 'band'})
        out.push({id: 'xrt', x: fx(face, P.r), y: yy + FONT + 5, t: 'Revenue per employee →', a: 'end', op: op, cls: 'title'})
      }
    })
    // y title: the lens, faded across a change
    VIEW_KEYS.forEach(function(k){
      var op = !tw || tw.from == tw.to ? (k == state.view ? 1 : 0) : (VIEWS[k].yTitle == VIEWS[tw.to].yTitle && VIEWS[k].yTitle == VIEWS[tw.from].yTitle ? (k == tw.to ? 1 : 0)
        : k == tw.to ? clamp((tw.e - 0.4) / 0.6, 0, 1) : k == tw.from ? clamp(1 - tw.e / 0.6, 0, 1) : 0)
      if (op > 0.01) out.push({id: 'yt' + k, x: 2, y: P.t - 11, t: '↑ ' + VIEWS[k].yTitle + ', 2025 dollars', a: 'start', op: op, cls: 'title'})
    })
    return out
  }
  function drawTicks(){
    var data = tickData()
    var sel = gTicks.selectAll('text').data(data, function(d){ return d.id })
    sel.exit().remove()
    sel = sel.enter().append('text').merge(sel)
    sel.attr('class', function(d){ return 'halo ' + (d.cls == 'title' ? 'ax-title' : d.cls == 'band' ? 'tick band' : 'tick') })
      .text(function(d){ return d.t }).at({x: function(d){ return d.x }, y: function(d){ return d.y }, 'text-anchor': function(d){ return d.a }})
      .st({opacity: function(d){ return d.op }})
    // chrome text inside the panel: diagonal and S&P labels
    var dl = [], al = []
    VIEW_KEYS.forEach(function(k){
      var op = viewOp(k)
      if (op <= 0.01) return
      chromeItems(k, faceOf(VIEWS[k].xk), op).forEach(function(d){ (d.agg ? al : dl).push(d) })
    })
    var ds = gDiag.selectAll('text').data(dl, function(d){ return d.id })
    ds.exit().remove()
    ds = ds.enter().append('text.diag-lab.panel-halo').merge(ds)
    ds.text(function(d){ return d.t }).at({x: function(d){ return d.x }, y: function(d){ return d.y }, 'text-anchor': function(d){ return d.a }})
      .st({opacity: function(d){ return d.op }})
    var as = gAgg.selectAll('text').data(al, function(d){ return d.id })
    as.exit().remove()
    as = as.enter().append('text.panel-halo').merge(as)
    as.attr('class', function(d){ return 'agg-lab panel-halo' + (d.old ? ' old' : '') }).text(function(d){ return d.t })
      .at({x: function(d){ return d.x }, y: function(d){ return d.y }, 'text-anchor': function(d){ return d.a }})
      .st({opacity: function(d){ return d.op }})
  }
  // diagonal labels sit at the lower-right end of each line, inside the panel; the S&P label at the rule's left end
  // The S&P label sits at the left end of its rule. Each diagonal's label takes the first of a few spots along its
  // line that covers no dot and stays off the rule (spots chosen on the targets, once per lens, year and size).
  var chromeCache = {}
  function chromeSpots(k){
    var key = k + ' ' + state.year + ' ' + W + ' ' + H + ' ' + state.change + ' ' + state.small
    if (chromeCache[key]) return chromeCache[key]
    var fs = 10, out = [], taken = []
    var pts = dotList.filter(function(d){ return d.top > 0.5 && !d.gone }).map(function(d){ return [d.tx, d.ty, d.labPri != null] })
    var rules = []
    ;[state.year].concat(state.change && changeFrom() ? [changeFrom()] : []).forEach(function(y, j){
      aggLines(k, y).forEach(function(s){
        if (s.kind != 'h') return
        rules.push(s.y0)
        var t = j ? String(y) : k == 'margin' ? 'S&P 500 overall, ' + pct(s.v) + ' margin' : 'S&P 500 overall ' + fmtUSD(s.v, 2)
        var x = k == 'margin' ? s.cx + 5 : j ? s.x1 - 4 : s.x0 + 4
        var d = {id: 'a' + k + j, x: x, y: s.y0 + (j ? 11 : -4), t: t, a: j && k != 'margin' ? 'end' : 'start', old: j > 0, agg: true}
        d.box = textBox(d.x, d.y, textW(d.t, fs, 400), d.a)
        taken.push(d.box); out.push(d)
      })
    })
    diagSegs(k).forEach(function(s, i){
      var w = textW(s.t, fs, 400), up = s.p1[1] < s.p0[1]       // lines rise to the right on the margin lens
      var cands = []
      ;[1, 0.8, 0.62, 0.45].forEach(function(t, j){
        var x = lerp(s.p0[0], s.p1[0], t), y = lerp(s.p0[1], s.p1[1], t)
        if (j == 0){ x -= 4; if (!up && !s.right) y -= 4 }
        // the two sides of the line: text set into the corner away from it
        if (up){ cands.push([x - 4, y - 4, 'end'], [x + 4, y + 12, 'start']) }
        else { cands.push([x - 4, y + 12, 'end'], [x + 4, y - 4, 'start']) }
      })
      var best = null
      cands.forEach(function(c, ci){
        var b = textBox(c[0], c[1], w, c[2])
        if (b[0] < P.l + 2 || b[2] > P.r - 2 || b[1] < G.mainT + 1 || b[3] > G.mainB - 1) return
        var sc = ci * 0.3
        pts.forEach(function(p){ if (circleHit(p[0], p[1], RAD.dot + 1, b)) sc += p[2] ? 30 : 3 })
        rules.forEach(function(ry){ if (ry > b[1] - 2 && ry < b[3] + 2) sc += 20 })
        taken.forEach(function(o){ if (overlap(o, b)) sc += 50 })
        if (!best || sc < best.sc) best = {sc: sc, x: c[0], y: c[1], a: c[2], box: b}
      })
      if (!best) return
      taken.push(best.box)
      out.push({id: 'd' + k + i, x: best.x, y: best.y, t: s.t, a: best.a, box: best.box})
    })
    return (chromeCache[key] = out)
  }
  function chromeItems(k, face, op){
    return chromeSpots(k).map(function(d){
      var x = fx(face, d.x)
      return Object.assign({}, d, {x: x, op: op, box: textBox(x, d.y, d.box[2] - d.box[0] - 2, d.a)})
    })
  }
  // the label boxes of the lens being moved to, for the label placer
  function targetBoxes(){ return chromeItems(state.view, {k: 1, o: 0}, 1).map(function(d){ return d.box }) }

  // ---- labels: the lens's top 10 (the list), the biggest gross-sales and fund-gains dots, three anchors ----------
  function textBox(x, y, w, anchor){
    var x0 = anchor == 'start' ? x : anchor == 'end' ? x - w : x - w / 2
    return [x0 - 1, y - FONT * 0.8 - 1, x0 + w + 1, y + FONT * 0.25 + 1]
  }
  function overlap(a, b){ return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3] }
  function circleHit(cx, cy, r, b){
    var x = clamp(cx, b[0], b[2]), y = clamp(cy, b[1], b[3])
    return (cx - x) * (cx - x) + (cy - y) * (cy - y) < r * r
  }
  function candidates(r){
    r = r + 1.5
    var out = [], mid = FONT * 0.35
    out.push({dx: r + 2, dy: mid, a: 'start', pen: 0, kind: 'E'})
    out.push({dx: -r - 2, dy: mid, a: 'end', pen: 0.3, kind: 'W'})
    out.push({dx: 0, dy: -r - 3, a: 'middle', pen: 0.6, kind: 'N'})
    out.push({dx: 0, dy: r + FONT + 1, a: 'middle', pen: 0.8, kind: 'S'})
    ;(mobile ? [12, 22, 33] : [13, 24, 37, 52, 69]).forEach(function(v, i){
      ;[-1, 1].forEach(function(sv){
        ;[1, -1].forEach(function(sh){
          out.push({dx: sh * (r + 9), dy: sv * v + mid, a: sh > 0 ? 'start' : 'end', pen: 1.4 + i * 0.8 + (sh < 0 ? 0.3 : 0), kind: 'L', sv: sv, sh: sh})
        })
        out.push({dx: 0, dy: sv > 0 ? r + v + FONT : -r - v, a: 'middle', pen: 1.7 + i * 0.8, kind: 'V', sv: sv})
      })
    })
    return out
  }
  function leaderSegs(x, y, r, c){
    var mid = FONT * 0.35
    if (c.kind == 'L'){ var yl = y + c.dy - mid; return [[x, y + c.sv * (r + 1), x, yl], [x, yl, x + c.dx - c.sh * 3, yl]] }
    if (c.kind == 'V') return [[x, y + c.sv * (r + 1), x, c.sv > 0 ? y + c.dy - FONT * 0.85 - 1 : y + c.dy + 3]]
    return []
  }
  function segHitsBox(g, b){
    if (g[0] == g[2]) return g[0] > b[0] && g[0] < b[2] && Math.max(g[1], g[3]) > b[1] && Math.min(g[1], g[3]) < b[3]
    return g[1] > b[1] && g[1] < b[3] && Math.max(g[0], g[2]) > b[0] && Math.min(g[0], g[2]) < b[2]
  }
  function segsCross(g, h){
    var gv = g[0] == g[2], hv = h[0] == h[2]
    if (gv == hv) return false
    var v = gv ? g : h, o = gv ? h : g
    return v[0] > Math.min(o[0], o[2]) && v[0] < Math.max(o[0], o[2]) && o[1] > Math.min(v[1], v[3]) && o[1] < Math.max(v[1], v[3])
  }
  // where a label can go, scored; x, y are the dot's resting place
  function bestSpot(it, boxes, segs, force){
    var x = it.x, y = it.y, r = it.r, w = textW(it.text, FONT, it.bold ? 700 : 500), best = null
    candidates(r).forEach(function(c){
      var b = textBox(x + c.dx, y + c.dy, w, c.a)
      if (b[0] < P.l + 1 || b[2] > P.r - 1 || b[1] < 1 || b[3] > P.b - 1) return
      var hit = boxes.some(function(o){ return overlap(o, b) })
      if (hit && !force) return
      var s = c.pen + (hit ? 1000 : 0) + (it.prev && it.prev == c.kind + c.sv + c.sh ? -0.6 : 0)
      var mine = leaderSegs(x, y, r, c)
      mine.forEach(function(g){
        boxes.forEach(function(o){ if (segHitsBox(g, o)) s += 8 })
        segs.forEach(function(h){ if (segsCross(g, h)) s += 4 })
      })
      segs.forEach(function(h){ if (segHitsBox(h, b)) s += 8 })
      var near = [b[0] - 5, b[1] - 4, b[2] + 5, b[3] + 4]
      for (var i = 0; i < it.others.length; i++){
        var o = it.others[i]
        if (o === it.d) continue
        var lab = o.labPri != null
        if (circleHit(o.tx, o.ty, (o.r || RAD.dot) + 1, b)) s += lab ? 14 : 0.9
        else if (lab && circleHit(o.tx, o.ty, (o.r || RAD.dot) + 1, near)) s += 5
      }
      if (!best || s < best.s) best = {s: s, dx: c.dx, dy: c.dy, a: c.a, kind: c.kind, sv: c.sv, sh: c.sh, box: b, segs: mine, key: c.kind + c.sv + c.sh}
    })
    return best
  }

  var labels = {}, oldLabels = [], prevSpot = {}
  function labelSet(){
    var V = VIEWS[state.view], out = [], seen = {}
    function add(r, pri, text, extra){
      if (!r || seen[r.id]) return
      var d = dots[r.id]
      if (!d || d.top < 0.9) return
      seen[r.id] = 1
      out.push(Object.assign({d: d, r: r, pri: pri, text: text || r.co.short}, extra || {}))
    }
    var f = focusId()
    if (f && M.byId[f] && M.byId[f].byYear[state.year]) add(M.byId[f].byYear[state.year], -1, null, {bold: true, focus: true})
    ;(ranked[state.view] || []).slice(0, 10).forEach(function(r, i){ add(r, i, null, {rank: i + 1}) })
    // what the ranking leaves out, named on the chart: gross sales and fund gains, profit above revenue
    var Y = (M.byYear[state.year] || []).filter(function(r){ return (state.small || r.emp >= 100) && pos(r, state.view) })
    function top(f, m){ return Y.filter(f).sort(function(a, b){ return b[m] - a[m] }) }
    // one of each, quietly: the top gross-sales dot and the top fund-gains dot
    if (state.view == 'rev'){
      top(function(r){ return r.gross }, 'rpe').slice(0, 1).forEach(function(r){ add(r, 10.2, r.co.short + ' · gross sales', {gross: true}) })
      if (!mobile) top(function(r){ return r.fund }, 'rpe').slice(0, 1).forEach(function(r){ add(r, 10.6, r.co.short + ' · fund gains', {gross: true}) })
    }
    if (state.view == 'prof' && !mobile) top(function(r){ return r.fund }, 'ppe').slice(0, 1).forEach(function(r){ add(r, 10.6, r.co.short + ' · fund gains', {gross: true}) })
    // and the top of the under-100 strip, with its headcount: the ranking leaves it out
    var m0 = VIEWS[state.view].metric
    ;(M.byYear[state.year] || []).filter(function(r){ return r.emp > 0 && r.emp < 100 && r[m0] > 0 && !notComparable(r, state.view) && pos(r, state.view) })
      .sort(function(a, b){ return b[m0] - a[m0] }).slice(0, 1)
      .forEach(function(r){ add(r, 10.8, r.co.short + ' · ' + fmtN(r.emp) + ' staff', {gross: true}) })
    if (state.view == 'margin'){
      top(function(r){ return r.gross && r.margin != null && r.rpe < 3e8 }, 'ppe').slice(0, 1).forEach(function(r){ add(r, 10.2, r.co.short + ' · gross sales', {gross: true}) })
      top(function(r){ return r.margin > 1 }, 'ppe').slice(0, 1).forEach(function(r){ add(r, 10.4, r.co.short + ' · ' + pct(r.margin)) })
    }
    ANCHORS.forEach(function(id, i){ var c = M.byId[id]; add(c && c.byYear[state.year], 11 + i) })
    return out
  }
  // Labels are placed on the targets of the move in progress, so they ride their dots and land where they belong.
  // A lens change fades the old set out and the new one in; a year change keeps the labels that stay.
  function placeLabels(kind){
    var prev = labels
    // labels still fading from the last move keep fading
    var fading = oldLabels.filter(function(o){ return o.opNow > 0.03 && dots[o.d.id] }).map(function(o){ return Object.assign(o, {op0: o.opNow}) })
    dotList.forEach(function(d){ d.labPri = null })
    var items = labelSet()
    items.forEach(function(it){ it.d.labPri = it.pri })
    var others = dotList.filter(function(d){ return d.top > 0.5 && !d.gone })
    var boxes = targetBoxes(), segs = [], out = {}
    var maxNames = mobile ? 6 : 10
    items.sort(function(a, b){ return a.pri - b.pri })
    items.forEach(function(it){
      it.x = it.d.tx; it.y = it.d.ty; it.r = RAD.lab
      it.others = others; it.prev = prevSpot[it.d.id]
      var c = null
      if (!it.rank || it.rank <= maxNames || ANCHORS.indexOf(it.d.id) >= 0) c = bestSpot(it, boxes, segs, false)
      // the top 3 always get their name; a top-10 name with no room gets its rank number
      if (!c && it.rank && it.rank <= 3) c = bestSpot(it, boxes, segs, true)
      if (!c && it.rank){ var num = Object.assign({}, it, {text: String(it.rank)}); c = bestSpot(num, boxes, segs, false); if (c){ it.text = String(it.rank); it.num = true } }
      if (!c && it.focus) c = bestSpot(it, boxes, segs, true)
      if (!c) return
      it.spot = c
      boxes.push(c.box); segs.push.apply(segs, c.segs)
      prevSpot[it.d.id] = c.key
      out[it.d.id] = it
    })
    var leaving = []
    d3.values(prev).forEach(function(it){
      if (it.hoverOnly || !it.spot) return
      if (kind == 'view' || !out[it.d.id]) leaving.push(Object.assign({}, it, {op0: it.opNow == null ? 1 : it.opNow}))
    })
    d3.values(out).forEach(function(it){
      var was = prev[it.d.id]
      it.mode = kind != 'view' && was && !was.hoverOnly && was.spot ? 'stay' : 'enter'
      it.op0 = it.mode == 'stay' ? (was.opNow == null ? 1 : was.opNow) : 0
    })
    oldLabels = fading.filter(function(o){ return !out[o.d.id] || kind == 'view' }).concat(leaving)
    labels = out
  }
  function leaderPath(x, y, r, c){
    var mid = FONT * 0.35
    if (c.kind == 'L'){ var yl = y + c.dy - mid; return 'M' + x + ',' + (y + c.sv * (r + 1)) + 'V' + yl + 'H' + (x + c.dx - c.sh * 3) }
    if (c.kind == 'V') return 'M' + x + ',' + (y + c.sv * (r + 1)) + 'V' + (c.sv > 0 ? y + c.dy - FONT * 0.85 - 1 : y + c.dy + 3)
    return null
  }
  function drawLabels(){
    var f = focusId(), e = tw ? tw.e : 1, isView = tw && tw.kind == 'view'
    var items = d3.values(labels).filter(function(it){ return dots[it.d.id] })
    items.forEach(function(it){
      var k = it.mode == 'stay' || it.hoverOnly ? e : clamp((e - (isView ? 0.72 : 0.45)) / (isView ? 0.28 : 0.55), 0, 1)
      it.opNow = lerp(it.op0 == null ? 1 : it.op0, 1, k) * (it.d.op > 0.05 ? 1 : 0)
      it.key = it.d.id
    })
    oldLabels.forEach(function(it){
      it.opNow = tw ? it.op0 * clamp(1 - e / (isView ? 0.35 : 0.45), 0, 1) : 0
      it.key = 'o:' + it.d.id
    })
    items = items.concat(oldLabels.filter(function(it){ return it.opNow > 0.01 && dots[it.d.id] }))
    var sel = gLabs.selectAll('g.lab').data(items, function(it){ return it.key })
    sel.exit().remove()
    var en = sel.enter().append('g.lab')
    en.append('path.leader'); en.append('text.halo')
    sel = en.merge(sel)
    sel.each(function(it){
      var g = d3.select(this), c = it.spot, d = it.d
      g.attr('class', 'lab' + (it.gross ? ' gross' : '') + (it.focus || d.id == f ? ' focus' : '') + (it.num ? ' num' : ''))
      g.st({opacity: it.opNow * (f && d.id != f ? 0.35 : 1), display: it.opNow > 0.01 ? null : 'none'})
      g.select('text').text(it.text).at({x: d.x + c.dx, y: d.y + c.dy, 'text-anchor': c.a})
      g.select('path').at({d: leaderPath(d.x, d.y, it.r, c)})
    })
  }
  // hover: a label for a dot that has none, placed around the labels already up
  function focusLabel(){
    var f = focusId()
    if (!f || labels[f]) return
    var d = dots[f]
    if (!d || d.gone || d.op < 0.5) return
    var boxes = targetBoxes(), segs = []
    d3.values(labels).forEach(function(it){ if (it.spot){ boxes.push(it.spot.box); segs.push.apply(segs, it.spot.segs) } })
    var it = {d: d, r: RAD.lab, x: d.x, y: d.y, text: d.co.short, bold: true, focus: true, mode: 'stay',
              others: dotList.filter(function(o){ return o.op > 0.5 && !o.gone })}
    var c = bestSpot(it, boxes, segs, false) || bestSpot(it, boxes, segs, true)
    if (!c) return
    it.spot = c; it.op0 = 1; it.opNow = 1; it.hoverOnly = true
    labels[f] = it
  }
  function dropHoverLabels(all){
    Object.keys(labels).forEach(function(id){ if (labels[id].hoverOnly && (all || id != focusId())) delete labels[id] })
  }

  function drawFocus(){
    var f = focusId(), d = f && dots[f]
    if (!d || d.gone || d.op < 0.3){ focusRing.st({display: 'none'}); gYr.selectAll('text').remove(); return }
    focusRing.st({display: null}).at({cx: d.x, cy: d.y, r: RAD.lab + 3.5})
    // years on the history line: first, last and the record
    var pts = histPts, out = []
    if (pts.length > 1){
      var m = VIEWS[state.view].metric, rec = null
      pts.forEach(function(p){ if (p.r[m] != null && (!rec || p.r[m] > rec.r[m])) rec = p })
      var pick = [pts[0], pts[pts.length - 1]]
      if (rec && pick.indexOf(rec) < 0) pick.push(rec)
      var taken = []
      // only the focused company's own label is in the way (the others are dimmed)
      var fl = labels[f]
      if (fl && fl.spot) taken.push(textBox(fl.d.x + fl.spot.dx, fl.d.y + fl.spot.dy, textW(fl.text, FONT, 700), fl.spot.a))
      pick.forEach(function(p){
        if (p.r.year == state.year) return
        var t = String(p.r.year), w = textW(t, 10, 600)
        var spots = [[5, -5, 'start'], [-5, -5, 'end'], [5, 13, 'start'], [-5, 13, 'end']]
        for (var i = 0; i < spots.length; i++){
          var x = p.x + spots[i][0], y = p.y + spots[i][1], b = textBox(x, y, w, spots[i][2])
          if (b[0] < P.l || b[2] > P.r || b[1] < P.t || b[3] > P.b) continue
          if (taken.some(function(o){ return overlap(o, b) })) continue
          taken.push(b)
          out.push({id: 'y' + p.r.year, x: x, y: y, t: t, a: spots[i][2]})
          break
        }
      })
    }
    var s = gYr.selectAll('text').data(out, function(d){ return d.id })
    s.exit().remove()
    s.enter().append('text.yr-lab.halo').merge(s).text(function(d){ return d.t })
      .at({x: function(d){ return d.x }, y: function(d){ return d.y }, 'text-anchor': function(d){ return d.a }})
  }

  // ---- the loop ---------------------------------------------------------------------------------------------------------
  var stats = {render: []}
  function frame(now){
    var glide = tw && tw.kind == 'year' && state.playing && tw.yearFrom != null ? tw : null
    var st = stepTween(now)
    if (st) dirty = true
    // while playing, the thumb moves through calendar time with the dots
    if (glide){
      var gx = lerp(scX(glide.yearFrom), scX(state.year), glide.e)
      thumb.translate([gx, 0])
      scYl.st({opacity: function(y){ return Math.abs(scX(y) - gx) < 24 ? 0 : 1 }})
    }
    if (st == 'done' && glide) updateScrub()
    if (dirty){
      var t0 = performance.now()
      render()
      stats.render.push(performance.now() - t0); if (stats.render.length > 600) stats.render.shift()
      dirty = false
    }
    if (st == 'done') onRest()
    requestAnimationFrame(frame)
  }
  function onRest(){
    rested = true
    oldLabels = []
    d3.values(labels).forEach(function(it){ it.op0 = 1; it.opNow = 1; it.mode = 'stay' })
    focusLabel()
    dirty = true
  }

  // ---- list --------------------------------------------------------------------------------------------------------------
  var listSel = root.select('.top-list'), headSel = root.select('.top-head'), ruleSel = root.select('.top-rule')
  var headTitle = headSel.append('div.ttl'), headCols = headSel.append('div.cols')
  headCols.append('span'); var hc1 = headCols.append('span.sort'), hc2 = headCols.append('span')
  function RH(){ return mobile ? 26 : 21 }
  function swatch(r, view, col){
    var est = VIEWS[view].est(r), loss = r.ppe != null && r.ppe < 0
    col = col || NAVY
    if (notComparable(r, view)) return '<svg width="9" height="9"><path d="M4.5,0.8L8.2,4.5L4.5,8.2L0.8,4.5Z" fill="#fff" stroke="#5f666d" stroke-width="1.2"/></svg>'
    if (est) return '<svg width="8" height="8"><circle cx="4" cy="4" r="3.2" fill="none" stroke="' + col + '" stroke-width="1.3" stroke-dasharray="1.6 1.3"/></svg>'
    if (loss) return '<svg width="8" height="8"><circle cx="4" cy="4" r="3.2" fill="none" stroke="' + col + '" stroke-width="1.3"/></svg>'
    return '<svg width="8" height="8"><circle cx="4" cy="4" r="3.6" fill="' + col + '"/></svg>'
  }
  function fmtMetric(k, v){ return k == 'margin' ? pct(v) : fmtUSD(v, 2) }
  function updateList(){
    var view = state.view, cols = LIST_COLS[view], rh = RH()
    var items = (ranked[view] || []).slice(0, 10).map(function(r, i){ return {r: r, rank: i + 1} })
    var f = state.pin || state.listHover
    if (f && !items.some(function(it){ return it.r.id == f })){
      var c = M.byId[f], r = c && c.byYear[state.year]
      if (r) items.push({r: r, rank: rankOf[view][r.id] || null, extra: true})
    }
    headTitle.text('Top 10 by ' + VIEWS[view].list)
    hc1.text(cols[0].t); hc2.text(cols[1].t)
    listSel.st({height: (items.length + (items.some(function(it){ return it.extra }) ? 0.4 : 0)) * rh + 'px'})
    var sel = listSel.selectAll('div.r:not(.leaving)').data(items, function(it){ return it.r.id })
    sel.exit().classed('leaving', true).st({opacity: 0}).transition().delay(320).duration(0).remove()
    var en = sel.enter().append('div.r').st({opacity: 0, top: function(it, i){ return (it.extra ? 10.4 : i) * rh + 'px' }})
    en.append('span.k'); en.append('span.n'); en.append('span.v.v1'); en.append('span.v.v2')
    en.on('mouseenter', function(it){ if (isTouch) return; state.listHover = it.r.id; d3.select(this).classed('hov', true); focusChanged() })
      .on('mouseleave', function(){ if (isTouch) return; state.listHover = null; d3.select(this).classed('hov', false); focusChanged() })
      .on('click', function(it){ togglePin(it.r.id) })
    var all = en.merge(sel)
    all.classed('extra', function(it){ return !!it.extra }).classed('pin', function(it){ return it.r.id == state.pin })
    all.select('.k').text(function(it){ return it.rank || '–' })
    all.select('.n').html(function(it){ return swatch(it.r, view) + esc(it.r.co.short) })
    all.select('.v1').text(function(it){ return fmtMetric(cols[0].k, it.r[cols[0].k]) }).classed('sort', true)
    all.select('.v2').text(function(it){ return fmtMetric(cols[1].k, it.r[cols[1].k]) })
    all.order()
    var n = 0
    requestAnimationFrame(function(){
      all.st({top: function(it, i){ return (it.extra ? items.length - 1 + 0.4 : i) * rh + 'px' }, opacity: 1})
    })
    ruleSel.text({
      rev: '100+ staff. Not ranked: gross sales, fund gains, run rates, REITs whose operators employ the staff, one-off years.',
      prof: '100+ staff. Not ranked: fund gains, REITs whose operators employ the staff, one-off years.',
      value: '100+ staff. Not ranked: book equity, REITs whose operators employ the staff.'
    }[view])
  }

  // one caveat per company-year: its own note, else the one that matters on this lens
  function noteFor(r, view){
    if (r.specific) return r.specific
    if (view == 'value' && r.valBook) return 'Value is book equity, not a market price'
    if (r.fund) return 'Revenue and profit are fund gains, not firm income'
    if (r.gross && view != 'value' && view != 'prof') return 'Revenue is ' + r.co.gross
    if (r.revRun && (view == 'rev' || view == 'margin')) return 'Revenue is the year-end run rate'
    if (r.margin > 1 && view != 'value') return 'Profit exceeds revenue: one-time gains or tax items'
    if (r.gross) return 'Revenue is ' + r.co.gross
    return null
  }
  // ---- record (side column; under the chart on narrow screens) and tooltip ------------------------------------
  var CAT = {ai_lab: 'AI lab', ai_app: 'AI app', prop_trading: 'Trading firm', hedge_fund: 'Hedge fund',
    commodity_trader: 'Commodity trader', internet_platform: 'Internet platform', reit: 'REIT', mortgage_reit: 'Mortgage REIT',
    gse: 'Mortgage agency', lng: 'LNG exporter', semis: 'Chips', big_tech: 'Big tech', oil_gas: 'Oil and gas',
    royalty: 'Royalty company', crypto: 'Crypto', games: 'Games', asset_manager: 'Asset manager', anchor: null,
    energy_trading: 'Energy trading', internet_infra: 'Internet infrastructure', ad_tech: 'Ad tech', payments: 'Payments',
    exchange: 'Exchange', broker: 'Broker', insurance: 'Insurance', bank: 'Bank', pharma: 'Pharma', distribution: 'Distribution',
    tobacco: 'Tobacco', refining: 'Refining', midstream: 'Pipelines', holding_company: 'Holding company', leasing: 'Aircraft leasing',
    aerospace: 'Aerospace', hardware: 'Hardware', conglomerate: 'Conglomerate'}
  var COUNTRY = {GB: 'UK', NL: 'Netherlands', CH: 'Switzerland', SE: 'Sweden', CN: 'China', CA: 'Canada', DE: 'Germany',
    KY: 'Cayman Islands', SG: 'Singapore', IN: 'India', FR: 'France', TW: 'Taiwan', IE: 'Ireland', SV: 'El Salvador',
    BS: 'Bahamas', KR: 'South Korea', JP: 'Japan', AE: 'UAE', FI: 'Finland', SA: 'Saudi Arabia', NO: 'Norway',
    BM: 'Bermuda', DK: 'Denmark'}
  var recSide = root.select('.record-side'), recUnder = root.select('.record-under')
  function recordHtml(r){
    var c = r.co, y = r.year
    var sub = [CAT[c.cat] || c.sector, c.country && c.country != 'US' ? COUNTRY[c.country] || c.country : null,
               r.mem ? 'S&P 500' : null].filter(Boolean).join(' · ')
    function rk(view){ var k = rankOf[view] && rankOf[view][r.id]; return k ? '#' + k + ' of ' + ranked[view].length : '' }
    function est(f, t){ return f ? ' <span class="est">' + (t || 'est.') + '</span>' : '' }
    var h = '<div class="rec-h">' + esc(c.name) + '<span class="y">' + y + '</span>' + (state.pin == r.id ? '<span class="x" title="Clear">×</span>' : '') + '</div>'
    if (sub) h += '<div class="rec-sub">' + esc(sub) + '</div>'
    h += '<table><tr><th></th><th>total</th><th>per employee</th><th></th></tr>'
    h += '<tr><td>Employees</td><td class="v">' + fmtN(r.emp) + '</td><td></td><td></td></tr>'
    h += '<tr><td>Revenue</td><td class="v">' + (r.rev != null ? fmtUSD(r.rev) + est(r.revEst) + est(r.revRun, 'run rate') : '–') + '</td><td class="v">' + fmtUSD(r.rpe) + '</td><td class="v rk">' + rk('rev') + '</td></tr>'
    h += '<tr><td>Profit</td><td class="v">' + (r.prof != null ? fmtUSD(r.prof) + est(r.profEst) : '–') + '</td><td class="v">' + fmtUSD(r.ppe) + '</td><td class="v rk">' + rk('prof') + '</td></tr>'
    var vl = r.valBook ? 'Book equity' : r.valRound ? 'Valuation' : 'Market value'
    h += '<tr><td>' + vl + '</td><td class="v">' + (r.val != null ? fmtUSD(r.val) : '–') + '</td><td class="v">' + fmtUSD(r.vpe) + '</td><td class="v rk">' + rk('value') + '</td></tr>'
    h += '<tr><td>Margin</td><td class="v">' + pct(r.margin) + '</td><td></td><td class="v rk">' + rk('margin') + '</td></tr>'
    h += '</table>'
    var note = noteFor(r, state.view)
    if (note) h += '<div class="rec-note">' + esc(note) + '</div>'
    if (y != 2025) h += '<div class="rec-src">Totals in ' + y + ' dollars, per employee in 2025 dollars.</div>'
    if (r.src.length) h += '<div class="rec-src">Sources: ' + esc(r.src.join(', ')) + '</div>'
    return h
  }
  // the side column shows the focused company, or else the lens's #1; under the chart only a focused company
  function updateRecord(){
    var f = focusId(), c = f && M.byId[f], r = c && c.byYear[state.year]
    var top = (ranked[state.view] || [])[0]
    recSide.html(r ? recordHtml(r) : top ? '<div class="rec-cap">#1 by ' + esc(VIEWS[state.view].list) + '</div>' + recordHtml(top) : '')
    recUnder.html(r ? recordHtml(r) : '')
    root.selectAll('.record .x').on('click', function(){ state.pin = null; focusChanged() })
  }
  function tipHtml(r){
    var V = VIEWS[state.view]
    function rk(view){ var k = rankOf[view] && rankOf[view][r.id]; return k ? ' <span class="rk">#' + k + '</span>' : '' }
    var h = '<div class="tt-h">' + esc(r.co.name) + ' <span class="y">' + r.year + '</span></div>'
    h += '<div>' + fmtN(r.emp) + ' employees</div>'
    var per = state.view == 'value' ? fmtUSD(r.vpe) + ' value' + rk('value') + ', ' + fmtUSD(r.rpe) + ' revenue'
      : state.view == 'margin' ? pct(r.margin) + ' margin' + rk('margin') + ', ' + fmtUSD(r.ppe) + ' profit'
      : fmtUSD(r.rpe) + ' revenue' + rk('rev') + ', ' + fmtUSD(r.ppe) + ' profit' + rk('prof')
    h += '<div>' + per + (state.view == 'margin' ? ' per employee' : ' per employee') + '</div>'
    var note = noteFor(r, state.view)
    if (note) h += '<div class="tt-note">' + esc(note) + '</div>'
    return h
  }
  function showTip(d){
    if (mobile || isTouch){ hideTip(); return }
    tt.html(tipHtml(d.row)).classed('tooltip-hidden', false)
    var rect = wrap.node().getBoundingClientRect()
    var px = rect.left + window.pageXOffset + d.x, py = rect.top + window.pageYOffset + d.y
    var w = tt.node().offsetWidth, h = tt.node().offsetHeight
    var left = px + 14, top = py - h - 12
    if (left + w > window.pageXOffset + document.documentElement.clientWidth - 8) left = px - 14 - w
    if (top < window.pageYOffset + 4) top = py + 14
    tt.st({left: left + 'px', top: top + 'px'})
  }
  function hideTip(){ tt.classed('tooltip-hidden', true) }

  // ---- focus: hover, list row, pin ------------------------------------------------------------------------------------
  function focusChanged(){
    dropHoverLabels()
    if (rested || !tw) focusLabel()
    updateList(); updateRecord(); updateScrubFocus()
    dirty = true
  }
  function togglePin(id){
    state.pin = state.pin == id ? null : id
    focusChanged()
  }
  var isTouch = false
  function nearest(px, py, maxD){
    var best = null, bd = maxD * maxD
    dotList.forEach(function(d){
      if (d.gone || d.op < 0.5) return
      var dx = d.x - px, dy = d.y - py, q = dx * dx + dy * dy
      if (q < bd){ bd = q; best = d }
    })
    return best
  }
  function ptOf(e){ var r = svgNode.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  svgNode.addEventListener('pointermove', function(e){
    if (e.pointerType != 'mouse'){ return }
    isTouch = false
    var p = ptOf(e), d = nearest(p[0], p[1], 14)
    var id = d ? d.id : null
    if (id != state.hover){ state.hover = id; focusChanged() }
    if (d) showTip(d); else hideTip()
    svg.st({cursor: d ? 'pointer' : null})
  })
  svgNode.addEventListener('pointerleave', function(e){
    if (e.pointerType != 'mouse') return
    if (state.hover){ state.hover = null; focusChanged() }
    hideTip()
  })
  var downAt = null
  svgNode.addEventListener('pointerdown', function(e){ downAt = {x: e.clientX, y: e.clientY, t: performance.now(), type: e.pointerType} })
  svgNode.addEventListener('pointerup', function(e){
    if (!downAt) return
    var moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y), type = downAt.type
    downAt = null
    if (moved > 8) return
    if (type != 'mouse') isTouch = true
    var p = ptOf(e), d = nearest(p[0], p[1], type == 'mouse' ? 14 : 22)
    if (d){ state.pin = state.pin == d.id ? null : d.id; if (type != 'mouse') state.hover = null }
    else state.pin = null
    if (type != 'mouse') hideTip()
    focusChanged()
  })
  document.addEventListener('keydown', function(e){
    if (e.key == 'Escape' && state.pin && document.activeElement !== findInput.node()){ state.pin = null; focusChanged() }
  })

  // ---- controls (built once) --------------------------------------------------------------------------------------------
  var viewBtns = root.select('.views').appendMany('button', VIEW_KEYS)
    .on('click', function(k){ setView(k) })
  function labelViews(){ viewBtns.text(function(k){ return mobile && VIEWS[k].btnShort ? VIEWS[k].btnShort : VIEWS[k].btn }) }
  function updateViewBtns(){ viewBtns.classed('on', function(k){ return k == state.view }).at({'aria-pressed': function(k){ return k == state.view }}) }
  // the two toggles are gone: under-100 staff is always drawn (never ranked) and "since" read as confetti; the
  // anchors' paths now carry time at rest. The state flags stay false.
  var togRoot = root.select('.toggles').st({display: 'none'})
  var smallBtn = togRoot.append('button').on('click', function(){
    state.small = !state.small
    computeYearStats(); updateScrubBars()
    retarget({dur: 450})
    updateToggles()
  })
  smallBtn.append('span.box'); smallBtn.append('span').text('Under 100 staff')
  var changeBtn = togRoot.append('button').on('click', function(){
    state.change = !state.change
    updateToggles(); updateKey(); dirty = true
  })
  changeBtn.append('span.box'); var changeTxt = changeBtn.append('span')
  function updateToggles(){
    smallBtn.classed('on', state.small).at({'aria-pressed': state.small})
    var y0 = changeFrom()
    changeTxt.text('Since ' + (y0 || state.year - 10))
    changeBtn.classed('on', state.change && !!y0).at({'aria-pressed': state.change && !!y0}).property('disabled', !y0)
  }

  // key: data labels only
  var keySel = root.select('.key')
  function updateKey(){
    var view = state.view, n = {mem: 0, other: 0, gross: 0, est: 0, loss: 0}, V = VIEWS[view]
    ;(M.byYear[state.year] || []).forEach(function(r){
      if (pos(r, view) == null) return
      if (r.mem) n.mem++; else n.other++
      if (notComparable(r, view)) n.gross++
      if (V.est(r)) n.est++
      if (r.ppe != null && r.ppe < 0) n.loss++
    })
    var dot = function(col){ return '<svg width="8" height="8"><circle cx="4" cy="4" r="3.4" fill="' + col + '"/></svg>' }
    var ring = function(dash){ return '<svg width="8" height="8"><circle cx="4" cy="4" r="3.1" fill="none" stroke="#555" stroke-width="1.3"' + (dash ? ' stroke-dasharray="1.6 1.3"' : '') + '/></svg>' }
    var line = function(col, dash){ return '<svg width="16" height="8"><line x1="0" x2="16" y1="4" y2="4" stroke="' + col + '" stroke-width="1.5"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/></svg>' }
    var it = []
    var diamond = '<svg width="9" height="9"><path d="M4.5,0.8L8.2,4.5L4.5,8.2L0.8,4.5Z" fill="#fff" stroke="#5f666d" stroke-width="1.2"/></svg>'
    it.push(dot(GREY) + fmtN(n.mem) + ' S&P 500 members' + (n.other ? ', ' + fmtN(n.other) + ' others' : ''))
    if (n.gross) it.push(diamond + 'not comparable')
    if (n.est) it.push(ring(true) + 'estimate')
    if (n.loss) it.push(ring(false) + 'loss')
    if (state.change && changeFrom()) it.push(line(UP) + 'up ' + line(DOWN) + 'down since ' + changeFrom())
    keySel.html(it.map(function(s){ return '<span class="it">' + s + '</span>' }).join(''))
  }
  function updateTitle(){
    root.select('.h-lens').text(VIEWS[state.view].h1)
    root.select('.h-year').text(state.year)
    root.select('.foot').text(state.view == 'prof' ? 'Under 100 staff and losses on compressed scales; under 100 staff is never ranked.' : 'Under 100 staff on a compressed scale, never ranked.')
  }

  // ---- time bar: the #1 of each year (bars), the S&P 500 overall (dashed), companies on the chart (hairlines) ------------
  var timebar = root.select('.timebar')
  var playBtn = timebar.append('button.play').at({'aria-label': 'Play'}).on('click', togglePlay)
  var playPath = playBtn.append('svg').at({width: 11, height: 11}).append('path').at({fill: 'currentColor'})
  function drawPlay(){
    playPath.at({d: state.playing ? 'M1,0H4.5V11H1ZM6.5,0H10V11H6.5Z' : 'M1,0L11,5.5L1,11Z'})
    playBtn.at({'aria-label': state.playing ? 'Pause' : 'Play'})
  }
  var sc = timebar.append('svg.scrub').at({tabindex: 0, role: 'slider', 'aria-label': 'Year', 'aria-valuemin': 1959, 'aria-valuemax': 2025})
  var scX = d3.scaleLinear().domain([1957.5, 2025.5]), SC = {t: 4, b: 34, h: 62}
  var scY = d3.scaleLog().domain([1e5, 3e8]).clamp(true), scYm = d3.scaleLinear().domain([0, 1]).clamp(true)
  var scGap = sc.append('rect.gap'), scGapLab = sc.append('text.gap-lab').text('no data')
  var scBars = sc.appendMany('rect.bar', YEARS)
  var scCnt = sc.appendMany('rect.cnt', YEARS)
  var scAgg = sc.append('path.agg')
  var scFocus = sc.append('g')
  var scYl = sc.appendMany('text.yl', [1960, 1980, 2000, 2020]).text(function(y){ return y }).at({'text-anchor': 'middle'})
  var scTopLab = sc.append('text.lab.halo').text('#1')
  var scAggLab = sc.append('text.lab.halo').text('S&P 500')
  var thumb = sc.append('g.thumb')
  thumb.append('line').at({y1: SC.t - 2, y2: SC.b + 9})
  var thumbYear = thumb.append('text.halo').at({y: SC.b + 22, 'text-anchor': 'middle'})
  var SW = 300
  function scV(view, v){ return view == 'margin' ? scYm(v) : scY(v) }
  function layoutScrub(){
    SW = Math.max(200, timebar.node().getBoundingClientRect().width - (mobile ? 52 : 44))
    sc.at({width: SW, height: SC.h})
    scX.range([6, SW - 6])
    scY.range([SC.b, SC.t]); scYm.range([SC.b, SC.t])
    scGap.at({x: scX(1984.6), width: scX(1992.4) - scX(1984.6), y: SC.t, height: SC.b - SC.t})
    scGapLab.at({x: (scX(1984.6) + scX(1992.4)) / 2, y: (SC.t + SC.b) / 2 + 3, 'text-anchor': 'middle'})
      .st({display: scX(1992.4) - scX(1984.6) > 36 ? null : 'none'})
    scYl.at({x: function(y){ return scX(y) }, y: SC.b + 22})
    updateScrubBars()
    updateScrub()
  }
  function updateScrubBars(){
    var view = state.view, bw = Math.max(2, Math.min(5, (scX(2001) - scX(2000)) * 0.62))
    scBars.each(function(y){
      var s = yearStats[y] && yearStats[y][view], top = s && s.top, v = top ? top[VIEWS[view].metric] : null
      var yy = v != null ? scV(view, v) : SC.b
      d3.select(this).at({x: scX(y) - bw / 2, width: bw, y: yy, height: Math.max(0, SC.b - yy)})
    })
    scCnt.each(function(y){
      var n = yearStats[y] && yearStats[y][view] ? yearStats[y][view].n : 0
      var hh = Math.min(7, n / 600 * 7)
      d3.select(this).at({x: scX(y) - bw / 2, width: bw, y: SC.b + 2, height: hh})
    })
    var m = {rev: 'rev', prof: 'prof', value: 'value', margin: 'margin'}[view]
    var pts = YEARS.map(function(y){ var a = M.agg[y]; return a && a[m] != null ? [scX(y), scV(view, a[m]), y] : null }).filter(Boolean)
    var dd = ''
    pts.forEach(function(p, i){ dd += (i && p[2] - pts[i - 1][2] < 9 ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1) })
    scAgg.at({d: dd})
    // the name goes on the first point whose label stays off the 'no data' gap
    var first = pts[0], gx0 = scX(1984.6), gx1 = scX(1992.4), lw = textW('S&P 500', 10, 400)
    pts.some(function(p){ if (!(p[0] + 5 < gx1 && p[0] + 5 + lw > gx0)){ first = p; return true } })
    scAggLab.at({x: first ? first[0] + 5 : 0, y: first ? Math.max(SC.t + 8, first[1] - 4) : 0}).st({display: first ? null : 'none'})
    updateScrub()
  }
  function updateScrub(){
    thumb.translate([scX(state.year), 0])
    var s = yearStats[state.year] && yearStats[state.year][state.view], top = s && s.top
    thumbYear.text(state.year)
    // the bar under the thumb, named: this year's #1
    var right = scX(state.year) > SW / 2
    scTopLab.text(top ? '#1 ' + top.co.short + ' ' + fmtMetric(VIEWS[state.view].metric, top[VIEWS[state.view].metric]) : '')
      .at({x: scX(state.year) + (right ? -6 : 6), y: SC.t + 8, 'text-anchor': right ? 'end' : 'start'})
    // the 'no data' note gives way to the #1 label
    var lw = top ? textW(scTopLab.text(), 10, 400) : 0, lx0 = right ? scX(state.year) - 6 - lw : scX(state.year) + 6, lx1 = lx0 + lw
    var gx0 = scX(1984.6), gx1 = scX(1992.4)
    scGapLab.st({opacity: lx1 > gx0 && lx0 < gx1 ? 0 : 1})
    scBars.classed('on', function(y){ return y == state.year })
    scCnt.classed('on', function(y){ return y == state.year })
    scYl.st({opacity: function(y){ return Math.abs(scX(y) - scX(state.year)) < 24 ? 0 : 1 }})
    sc.at({'aria-valuenow': state.year})
  }
  function updateScrubFocus(){
    var f = focusId(), c = f && M.byId[f], view = state.view, m = VIEWS[view].metric
    var pts = c ? c.rows.filter(function(r){ return r.year >= 1957 && r[m] != null && (view != 'margin' || r.margin > -0.5) }) : []
    var s = scFocus.selectAll('circle').data(pts)
    s.exit().remove()
    s.enter().append('circle.fpt').at({r: 1.8}).merge(s)
      .at({cx: function(r){ return scX(r.year) }, cy: function(r){ return r[m] > 0 || view == 'margin' ? scV(view, r[m]) : SC.b }})
  }
  function yearAt(clientX){
    var v = scX.invert(clientX - sc.node().getBoundingClientRect().left), best = YEARS[0]
    YEARS.forEach(function(y){ if (Math.abs(y - v) < Math.abs(best - v)) best = y })
    return best
  }
  var scDrag = false
  sc.node().addEventListener('pointerdown', function(e){
    scDrag = true
    try { sc.node().setPointerCapture(e.pointerId) } catch (err){}
    stopPlay()
    var y = yearAt(e.clientX)
    if (y != state.year) setYear(y, 350)
  })
  sc.node().addEventListener('pointermove', function(e){
    if (!scDrag) return
    var y = yearAt(e.clientX)
    if (y != state.year) setYear(y, 300)
  })
  ;['pointerup', 'pointercancel'].forEach(function(t){ sc.node().addEventListener(t, function(){ scDrag = false }) })
  sc.node().addEventListener('keydown', function(e){
    var i = YEARS.indexOf(state.year)
    if (e.key == 'ArrowLeft' || e.key == 'ArrowDown') i = Math.max(0, i - 1)
    else if (e.key == 'ArrowRight' || e.key == 'ArrowUp') i = Math.min(YEARS.length - 1, i + 1)
    else if (e.key == 'Home') i = 0
    else if (e.key == 'End') i = YEARS.length - 1
    else return
    e.preventDefault(); stopPlay()
    if (YEARS[i] != state.year) setYear(YEARS[i], 350)
  })

  // play: calendar time, 0.45 s a year, so the five- and nine-year gaps take as long as they cover
  var MS_YEAR = 450, playTimer = null
  function togglePlay(){
    if (state.playing) return stopPlay()
    state.playing = true; drawPlay()
    if (state.year >= YEARS[YEARS.length - 1]){
      setYear(YEARS[0], 500)
      playTimer = setTimeout(step, 1100)
    } else step()
  }
  function step(){
    if (!state.playing) return
    var i = YEARS.indexOf(state.year)
    if (i >= YEARS.length - 1) return stopPlay()
    var next = YEARS[i + 1], dur = (next - state.year) * MS_YEAR
    setYear(next, dur, true)
    playTimer = setTimeout(step, dur + 60)
  }
  function stopPlay(){
    state.playing = false; drawPlay()
    if (playTimer) clearTimeout(playTimer)
    playTimer = null
  }

  // ---- find a company -------------------------------------------------------------------------------------------------
  var findInput = root.select('.find input'), findList = root.select('.find-list')
  var findIndex = M.cos.filter(function(c){ return c.rows.some(function(r){ return YEARS.indexOf(r.year) >= 0 }) }).map(function(c){
    var ys = c.rows.filter(function(r){ return YEARS.indexOf(r.year) >= 0 }).map(function(r){ return r.year })
    return {c: c, key: (c.name + ' ' + c.short).toLowerCase(), y0: ys[0], y1: ys[ys.length - 1]}
  })
  var findHits = [], findAct = 0
  function runFind(){
    var q = findInput.property('value').trim().toLowerCase()
    if (!q){ findList.classed('open', false); return }
    findHits = findIndex.filter(function(x){ return x.key.indexOf(q) >= 0 }).sort(function(a, b){
      var sa = a.key.indexOf(q) == 0 ? 0 : 1, sb = b.key.indexOf(q) == 0 ? 0 : 1
      return sa - sb || (b.c.kind == 'c') - (a.c.kind == 'c') || b.y1 - a.y1 || a.c.name.localeCompare(b.c.name)
    }).slice(0, 8)
    findAct = 0
    var s = findList.selectAll('div').data(findHits)
    s.exit().remove()
    s.enter().append('div').on('mousedown', function(x){ d3.event.preventDefault(); pick(x) }).merge(s)
      .classed('act', function(x, i){ return i == findAct })
      .html(function(x){ return esc(x.c.name) + '<span class="yr">' + (x.y0 == x.y1 ? x.y0 : x.y0 + '–' + x.y1) + '</span>' })
    findList.classed('open', findHits.length > 0)
  }
  function pick(x){
    findInput.property('value', x.c.short)
    findList.classed('open', false)
    findInput.node().blur()
    state.pin = x.c.id
    if (!x.c.byYear[state.year]){
      // jump to the company's nearest year on the chart
      var best = null
      YEARS.forEach(function(y){ if (x.c.byYear[y] && (best == null || Math.abs(y - state.year) < Math.abs(best - state.year))) best = y })
      if (best != null){ stopPlay(); setYear(best, 500); return }
    }
    focusChanged()
  }
  findInput.on('input', runFind)
    .on('focus', runFind)
    .on('blur', function(){ setTimeout(function(){ findList.classed('open', false) }, 120) })
    .on('keydown', function(){
      var e = d3.event
      if (e.key == 'ArrowDown'){ findAct = Math.min(findHits.length - 1, findAct + 1); e.preventDefault() }
      else if (e.key == 'ArrowUp'){ findAct = Math.max(0, findAct - 1); e.preventDefault() }
      else if (e.key == 'Enter'){ if (findHits[findAct]) pick(findHits[findAct]); e.preventDefault(); return }
      else if (e.key == 'Escape'){ findInput.property('value', ''); findList.classed('open', false); state.pin = null; focusChanged(); return }
      else return
      findList.selectAll('div').classed('act', function(x, i){ return i == findAct })
    })

  // ---- state changes ----------------------------------------------------------------------------------------------------
  function setYear(y, dur, linear){
    if (y == state.year && tw) return
    var y0 = state.year
    state.year = y
    state.hover = null      // the dot under the pointer moves away
    hideTip()
    retarget({dur: dur == null ? 600 : dur, linear: linear})
    tw.yearFrom = y0
    updateScrub(); updateToggles()
  }
  function setView(k){
    if (k == state.view) return
    var from = state.view
    state.view = k
    state.hover = null
    hideTip()
    updateViewBtns(); updateScrubBars()
    retarget({dur: VIEWS[from].xk != VIEWS[k].xk ? 750 : 550, fromView: from})
  }

  // ---- go -----------------------------------------------------------------------------------------------------------------
  computeYearStats()
  size()
  labelViews(); updateViewBtns(); updateToggles(); drawPlay(); layoutScrub()
  render()
  retarget({dur: 0})
  window.addEventListener('resize', (function(){
    var t, w0 = window.innerWidth
    return function(){
      clearTimeout(t)
      t = setTimeout(function(){
        size(); labelViews(); layoutScrub()
        retarget({dur: 0})
      }, 120)
    }
  })())
  requestAnimationFrame(frame)

  // for checking in a headless browser
  window.hv4.v4 = {state: state, setView: setView, setYear: setYear, dots: function(){ return dots }, labels: function(){ return labels },
    rested: function(){ return !tw && rested }, ranked: function(){ return ranked }, geo: function(){ return {P: P, G: G, W: W, H: H} },
    pin: function(id){ state.pin = id; focusChanged() }, hover: function(id){ state.hover = id; focusChanged() }, stats: stats,
    pos: pos, togglePlay: togglePlay}
}
