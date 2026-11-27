// 'By group': one small chart per group of hand-researched companies, on the big chart's axes, sorted by the
// group's median per employee (latest year). Each keeps the S&P cloud as a faint texture and the S&P median as its
// one reference line, and names every line it can. Pointing at a line fills the readout; clicking a chart opens
// that group on the big chart.
window.drawGrid = function(){
  var M = S.model, st = S.state
  var NAVY = '#1d3557', ACCENT = '#e4572e', PANEL = '#EAECED', INK = '#2a2f38', LOSSBG = '#F1F2F3', ZBG = '#E2E5E8'

  var root = d3.select('.hv .grid').html('')
  var colW = Math.floor(d3.select('.hv .chart-col').node().getBoundingClientRect().width) || 800
  var mobile = colW < 560
  var coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches)
  var cols = mobile ? 2 : colW >= 820 ? 4 : 3
  var gapX = mobile ? 12 : 22, gapY = mobile ? 24 : 26, titleH = mobile ? 34 : 24, axisH = 15
  var pw = Math.floor((colW - gapX*(cols - 1))/cols)
  var ph = Math.round(pw*(mobile ? 1.18 : 1))
  var n = M.groups.length, nRows = Math.ceil(n/cols)
  var cellH = titleH + ph + axisH
  var H = nRows*cellH + (nRows - 1)*gapY
  root.st({height: H + 'px'})
  var dpr = Math.min(window.devicePixelRatio || 1, 2)

  var x = d3.scaleLog().domain(S.XD).range([0, pw])
  var YS = S.makeY(ph, true), panelH = YS.panelH
  var rows = M.rows, N = rows.length
  var xs = new Float64Array(N)
  for (var i = 0; i < N; i++) xs[i] = rows[i].emp > 0 ? x(Math.max(S.XD[0], Math.min(S.XD[1], rows[i].emp))) : NaN

  function canvas(cls){
    var c = root.append('canvas.' + cls).at({width: Math.round(colW*dpr), height: Math.round(H*dpr)}).st({width: colW + 'px', height: H + 'px', position: 'absolute', left: 0, top: 0})
    var ctx = c.node().getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    return ctx
  }
  var bgCtx = canvas('gbg'), fgCtx = canvas('gfg')
  var svg = root.append('svg').at({width: colW, height: H}).st({position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none'})
  var textG = svg.append('g'), labelG = svg.append('g')
  var titles = root.append('div')

  var cells = [], benchBox = null
  function layout(){
    var order = M.groupOrder(st.measure)
    cells = order.map((d, k) => {
      var col = k % cols, row = Math.floor(k/cols)
      return {g: d.g, k, col, row, ox: col*(pw + gapX), oy: row*(cellH + gapY) + titleH}
    })
  }

  var regOf = (m, f, i) => S.regions(m, f).reg[i]
  var pinned = g => g == 2 || g == 4 || g == 5
  function linesOf(m, f){
    return v => {
      var sc = YS.SC[m][f]
      return f == 'per' ? [sc(v), sc(v)] : [sc(v*S.XD[0]), sc(v*S.XD[1])]
    }
  }

  // ---------- the static layer: panels, grid, the S&P texture, the median ----------
  function drawStatic(){
    var m = st.measure, f = st.frame, hm = panelH(m), sc = YS.SC[m][f], D = S.DOM[m][f]
    bgCtx.clearRect(0, 0, colW, H)
    textG.html('')
    var Y = YS.get(m, f), tex = S.bgLists(m, f).all
    var med = M.median[m][S.Y1], medY = med ? linesOf(m, f)(med.v) : null
    var levels = d3.range(Math.ceil(Math.log10(D[0])), Math.floor(Math.log10(D[1])) + 1).map(e => Math.pow(10, e))
    cells.forEach(c => {
      var ctx = bgCtx
      ctx.save()
      ctx.translate(c.ox, c.oy)
      ctx.fillStyle = PANEL; ctx.fillRect(0, 0, pw, hm)
      if (m == 'prof'){
        ctx.fillStyle = ZBG; ctx.fillRect(0, YS.ZERO_Y - YS.ZROW/2, pw, YS.ZROW)
        ctx.fillStyle = LOSSBG; ctx.fillRect(0, YS.LOSS_TOP, pw, YS.LOSS_H)
      }
      ctx.beginPath(); ctx.rect(0, 0, pw, hm); ctx.clip()
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1
      ;[1, 100, 1e4, 1e6].forEach(v => { ctx.beginPath(); ctx.moveTo(x(v), 0); ctx.lineTo(x(v), hm); ctx.stroke() })
      levels.forEach(v => {
        var y = f == 'per' ? sc(v) : sc(v)
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw, y); ctx.stroke()
      })
      ctx.restore()
      // the S&P cloud: every company-year as a faint dot
      ctx.save()
      ctx.translate(c.ox, c.oy)
      ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip()
      ctx.fillStyle = INK; ctx.globalAlpha = .055
      var own = new Set(c.g.ids)
      for (var j = 0; j < tex.length; j++){
        var i = tex[j], y = Y[i]
        if (y === y && !own.has(rows[i].id)) ctx.fillRect(xs[i] - .65, y - .65, 1.3, 1.3)
      }
      ctx.globalAlpha = 1
      if (medY){
        ctx.beginPath(); ctx.rect(0, 0, pw, hm); ctx.clip()
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2
        ctx.beginPath(); ctx.moveTo(0, medY[0]); ctx.lineTo(pw, medY[1]); ctx.stroke()
      }
      ctx.restore()
      // axes: y values on the first chart of each row, staff under every chart
      var g = textG.append('g').translate([c.ox, c.oy])
      if (c.col == 0) g.appendMany('text', levels.filter((v, i) => (i % (mobile ? 2 : 1) == 0 || levels.length < 5) && sc(v) > 14))
        .at({x: 3, y: v => sc(v) - 3}).attr('class', 'gtick').text(v => S.usd(v))
      g.appendMany('text', [1, 100, 1e4, 1e6]).at({x: v => x(v), y: ph + 11, textAnchor: v => v == 1 ? 'start' : v == 1e6 ? 'end' : 'middle'})
        .text(v => v == 1 ? '1' : v == 100 ? '100' : v == 1e4 ? '10k' : '1M staff')
      if (m == 'prof'){
        g.append('text').at({x: 3, y: YS.LOSS_TOP + 11}).text('Loss ↓')
        if (c.col == 0) g.append('text.gtick').at({x: 3, y: YS.ZERO_Y + 3.5}).text('≈ $0').st({fontSize: '9.5px'})
      }
      benchBox = null
      c.benchBox = null
      if (medY && c.k == 0){
        // level: at the left, above the rule; rising: near the bottom, right of the rule
        var txt = 'S&P median ' + S.usd(med.v, 3), w = measureText(txt, 10.5, 600), tx, ty
        if (f == 'per'){ tx = pw - 3 - w; ty = medY[0] - 4 }
        else { ty = hm - 8; tx = Math.max(3, pw*(ty - medY[0])/(medY[1] - medY[0]) + 6) }
        g.append('text.gbench').at({x: tx, y: ty}).text(txt)
        benchBox = c.benchBox = [tx - 1, ty - 10, w + 2, 13]
      }
      if (!c.g.ids.some(id => M.plot[m][M.byId[id].idx].pts.length))
        g.append('text').at({x: pw/2, y: hm/2, textAnchor: 'middle'}).text('No ' + S.MEASURE[m] + ' figures').st({fill: '#888'})
    })
    // titles: each opens its group on the big chart
    titles.html('')
    cells.forEach(c => {
      titles.append('button.gtitle').attr('type', 'button').st({left: c.ox + 'px', top: (c.oy - titleH) + 'px', minHeight: titleH + 'px'})
        .on('click', () => open(c))
        .html(esc(c.g.label) + '<span class=go>›</span>')
    })
  }
  var esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

  // ---------- the group's lines ----------
  function endOf(s, m, f){
    var L = M.plot[m][s.idx], pts = L.pts.filter(r => regOf(m, f, r._i) && !pinned(regOf(m, f, r._i)))
    var fy = pts.filter(r => r.kind != 'event')
    return fy.length ? fy[fy.length - 1] : pts[pts.length - 1] || null
  }
  var qts = []
  function drawLines(){
    var m = st.measure, f = st.frame, Y = YS.get(m, f), hm = panelH(m), acc = st.hover && st.hover.s
    fgCtx.clearRect(0, 0, colW, H)
    labelG.html('')
    qts = []
    cells.forEach(c => {
      var ctx = fgCtx, items = [], obsPts = [], obsSegs = [], all = []
      ctx.save()
      ctx.translate(c.ox, c.oy)
      var list = c.g.ids.map(id => M.byId[id])
      // the hovered line last, on top
      list.sort((a, b) => (a == acc) - (b == acc))
      list.forEach(s => {
        var on = s == acc, col = on ? ACCENT : NAVY, segs = S.segsOf(s, m, f)
        ;[0, 1].forEach(pass => segs.forEach(sg => {
          var y1 = Y[sg.a], y2 = Y[sg.b]
          if (y1 !== y1 || y2 !== y2) return
          ctx.save()
          ctx.beginPath()
          if (sg.loss) ctx.rect(0, YS.LOSS_TOP, pw, YS.LOSS_H); else ctx.rect(0, 0, pw, hm)
          ctx.clip()
          ctx.beginPath(); ctx.moveTo(xs[sg.a], y1); ctx.lineTo(xs[sg.b], y2)
          if (pass == 0){ ctx.strokeStyle = sg.loss ? LOSSBG : PANEL; ctx.lineWidth = 3.2; ctx.globalAlpha = .8; ctx.stroke() }
          else {
            ctx.strokeStyle = col; ctx.lineWidth = on ? 1.9 : 1.3; ctx.globalAlpha = acc && !on ? .45 : 1
            ctx.setLineDash(sg.est ? [1.2, 2.2] : []); ctx.stroke()
            obsSegs.push([xs[sg.a], y1, xs[sg.b], y2])
          }
          ctx.restore()
        }))
        var pts = M.plot[m][s.idx].pts.concat(m == 'rev' ? M.plot.rev[s.idx].rr : [])
        pts.forEach(r => {
          var y = Y[r._i], g = regOf(m, f, r._i)
          if (y !== y || !g) return
          all.push([xs[r._i], y, s, r])
          obsPts.push([xs[r._i], y, 2])
          if (pinned(g)){
            ctx.globalAlpha = acc && !on ? .45 : 1
            ctx.beginPath(); ctx.arc(xs[r._i], y, 2, 0, 2*Math.PI); ctx.fillStyle = PANEL; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = col; ctx.stroke()
          }
        })
        var e = endOf(s, m, f)
        if (!e) return
        ctx.globalAlpha = acc && !on ? .45 : 1
        ctx.beginPath(); ctx.arc(xs[e._i], Y[e._i], on ? 3 : 2.4, 0, 2*Math.PI); ctx.fillStyle = col; ctx.fill()
        if (on && st.hover.r && Y[st.hover.r._i] === Y[st.hover.r._i]){
          ctx.globalAlpha = 1; ctx.lineWidth = 1.8; ctx.strokeStyle = '#111'
          ctx.beginPath(); ctx.arc(xs[st.hover.r._i], Y[st.hover.r._i], 5.5, 0, 2*Math.PI); ctx.stroke()
        }
        var mk = S.mark(s, m)
        var txt = s.short + mk, w = measureText(txt, 11, 600)
        var p = M.perEmp(e, m)
        items.push({lines: [{parts: [[txt, 600]], size: 11, cls: 'glabel' + (on ? ' hover' : '')}], w: Math.ceil(w) + 1, h: 11,
          ax: xs[e._i], ay: Y[e._i], r: 2.6, pri: on ? -1 : -p/1e12, optional: !on, maxScore: 34, id: s.id, leaders: [10, 18, 28]})
      })
      ctx.restore()
      // names: the most per employee first; the ones that can't fit are left for pointing at
      placeLabels(items, {x0: 1, y0: 1, x1: pw - 1, y1: ph - 1, pts: obsPts, segs: obsSegs, boxes: c.benchBox ? [c.benchBox] : [], leaders: [10]})
      var lg = labelG.append('g').translate([c.ox, c.oy])
      items.forEach(it => {
        if (it.hidden) return
        if (it.leader) lg.append('path').at({d: 'M' + it.leader.map(p => p.join(',')).join('L'), stroke: '#7d848b', strokeDasharray: '1.5 2', fill: 'none'})
        var al = it.align || 'start', tx = al == 'end' ? it.x + it.w : al == 'middle' ? it.x + it.w/2 : it.x
        lg.append('text').attr('class', it.lines[0].cls).at({x: tx, y: it.y + 9.5, textAnchor: al}).append('tspan.p0').text(it.lines[0].parts[0][0])
      })
      qts.push(d3.quadtree().x(d => d[0]).y(d => d[1]).addAll(all))
    })
  }

  // ---------- pointing and clicking ----------
  function cellAt(px, py){
    for (var k = 0; k < cells.length; k++){
      var c = cells[k]
      if (px >= c.ox - 4 && px <= c.ox + pw + 4 && py >= c.oy - 4 && py <= c.oy + ph + 4) return c
    }
    return null
  }
  function find(px, py, rad){
    var c = cellAt(px, py)
    if (!c) return null
    var d = qts[c.k] && qts[c.k].find(px - c.ox, py - c.oy, rad)
    return d ? {c, s: d[2], r: d[3]} : {c}
  }
  var hit = svg.append('rect').at({width: colW, height: H, fill: 'none'}).st({pointerEvents: 'all'})
  hit.on('mousemove', function(){
    if (coarse) return
    var p = d3.mouse(this), d = find(p[0], p[1], 10)
    hit.st({cursor: d && d.c ? 'pointer' : null})
    var h = d && d.s ? {s: d.s, r: d.r} : null
    if ((h && st.hover && h.s == st.hover.s && h.r == st.hover.r) || (!h && !st.hover)) return
    st.hover = h
    drawLines()
    S.ui.readout()
  })
  hit.on('mouseleave', () => { if (st.hover){ st.hover = null; drawLines(); S.ui.readout() } })
  hit.on('click', function(){
    var p = d3.mouse(this), d = find(p[0], p[1], coarse ? 18 : 10)
    if (!d) return
    if (coarse && d.s && !(st.sel && st.sel.s == d.s)){
      // the first tap on a line fills the readout; a second tap opens the group
      st.sel = {s: d.s, r: d.r}; st.hover = {s: d.s, r: d.r}
      drawLines(); S.ui.readout()
      return
    }
    open(d.c, d.s ? {s: d.s, r: d.r} : null)
  })
  function open(c, sel){
    st.hover = null
    S.setView('one', c.g.ids)
    if (sel && S.chart){ st.sel = sel; S.chart.setHighlights() }
    S.ui.showChart()
  }

  function redraw(){
    layout()
    drawStatic()
    drawLines()
  }

  // viewport coordinates of a company's segments, for the fly between views
  function linePage(s){
    var c = cells.filter(c => c.g.ids.indexOf(s.id) > -1)[0]
    if (!c) return []
    var m = st.measure, f = st.frame, Y = YS.get(m, f), box = root.node().getBoundingClientRect(), out = []
    S.segsOf(s, m, f).forEach(sg => {
      var y1 = Y[sg.a], y2 = Y[sg.b]
      if (y1 === y1 && y2 === y2) out.push([sg.a, sg.b, box.left + c.ox + xs[sg.a], box.top + c.oy + y1, box.left + c.ox + xs[sg.b], box.top + c.oy + y2, sg.est])
    })
    return out
  }

  return {redraw, linePage, destroy: () => root.html(''), fade: o => { fgCtx.canvas.style.opacity = o; labelG.st({opacity: o}) }}
}

// ---------- the fly between the big chart and the small ones: every group's lines travel to their new place ----------
S.flyBetween = function(from, to){
  if (from == to || !S.chart || !S.grid || !S.model) return
  if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return
  var M = S.model, st = S.state, ids = []
  M.groups.forEach(g => g.ids.forEach(id => ids.push(id)))
  // the side being left is hidden already; show it for a moment to measure it
  var hv = d3.select('.hv')
  hv.classed('grid-view', from == 'grid')
  var A = new Map(ids.map(id => [id, (from == 'grid' ? S.grid : S.chart).linePage(M.byId[id])]))
  hv.classed('grid-view', to == 'grid')
  var B = new Map(ids.map(id => [id, (to == 'grid' ? S.grid : S.chart).linePage(M.byId[id])]))
  var lit = new Set(st.highlights)
  var segs = []
  ids.forEach(id => {
    var a = A.get(id), b = new Map(B.get(id).map(d => [d[0]*1e5 + d[1], d]))
    a.forEach(d => {
      var e = b.get(d[0]*1e5 + d[1])
      if (!e) return
      // lines that are background on the big chart fade as they arrive there (or leave from there)
      var faint = from == 'grid' ? !lit.has(id) : false
      segs.push({a: d, b: e, faint, est: d[6]})
    })
  })
  if (!segs.length) return
  var W = window.innerWidth, H = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2)
  var c = d3.select('body').append('canvas.hv-fly').at({width: W*dpr, height: H*dpr})
    .st({position: 'fixed', left: 0, top: 0, width: W + 'px', height: H + 'px', pointerEvents: 'none', zIndex: 50})
  var ctx = c.node().getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  if (to == 'grid') S.grid.fade(0)
  var dest = to == 'grid' ? d3.select('.hv .grid') : d3.selectAll('.hv .chart canvas.fg, .hv .chart svg.over')
  dest.st({opacity: to == 'grid' ? null : 0})
  var t0 = performance.now()
  var timer = d3.timer(() => {
    var k = Math.min(1, (performance.now() - t0)/700), t = d3.easeCubicInOut(k)
    ctx.clearRect(0, 0, W, H)
    ctx.lineWidth = 1.4; ctx.strokeStyle = '#1d3557'; ctx.lineCap = 'round'
    segs.forEach(d => {
      ctx.globalAlpha = d.faint ? 1 - t*.85 : 1
      ctx.setLineDash(d.est ? [1.2, 2.2] : [])
      ctx.beginPath()
      ctx.moveTo(d.a[2] + (d.b[2] - d.a[2])*t, d.a[3] + (d.b[3] - d.a[3])*t)
      ctx.lineTo(d.a[4] + (d.b[4] - d.a[4])*t, d.a[5] + (d.b[5] - d.a[5])*t)
      ctx.stroke()
    })
    if (k >= 1){
      timer.stop()
      c.remove()
      if (to == 'grid') S.grid.fade(1)
      dest.st({opacity: null})
    }
  })
}
