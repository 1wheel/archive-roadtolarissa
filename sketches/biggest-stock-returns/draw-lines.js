// chart 1: every stock's total return, rebased to 0% on the hovered day. Both axes are fixed:
// x spans the whole period and y covers every rebased value any baseline produces. y is asinh of the
// log multiple, a log scale that gives the -50%..+100% middle about twice the room of a plain log axis.
// Drag to pick a window (buy at the drag start, sell at the end); click to clear it; shift freezes hover.
function drawLines(sel, w){
  sel.html('')
  S.gridZoom = null   // the old square is about to be replaced; it must not reset the zoom kept in S.zoomView
  var n = S.n, dates = S.dates, isPhone = w < 600
  var fs = isPhone ? 9 : 10
  var m = {left: 44, right: 8, top: 14, bottom: 20}
  var width = w - m.left - m.right, height = isPhone ? 90 : 120
  var svg = sel.append('svg').at({width: w, height: height + m.top + m.bottom})
    .append('g').translate([m.left, m.top])

  var x = d3.scaleTime().domain([dates[0], dates[n - 1]]).range([0, width])
  var xs = dates.map(x)

  S.all.forEach(s => {
    var L = s.L = new Float64Array(n), sufMin = s.sufMin = new Float64Array(n), sufMax = s.sufMax = new Float64Array(n)
    var d = ''
    for (var i = 0; i < n; i++){
      L[i] = Math.log10(s.v[i])
    }
    var lo = Infinity, hi = -Infinity
    for (var i = n - 1; i >= 0; i--){
      if (!isNaN(L[i])){ lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]) }
      sufMin[i] = lo; sufMax[i] = hi
    }
    s.d = d
  })
  // the strip draws the S&P 500 and the set's coloured companies (all 41, or the 20 that own most of the square);
  // any other company gets a line while it is highlighted
  var shown = S.all.filter(s => s.isSp || S.bright.has(s.t))
  S.yDoms = S.yDoms || {}
  if (!S.yDoms[S.mode]){
    var lo = 0, hi = 0
    shown.forEach(s => { for (var i = Math.max(0, s.first); i < n; i++){ lo = Math.min(lo, s.sufMin[i] - s.L[i]); hi = Math.max(hi, s.sufMax[i] - s.L[i]) } })
    S.yDoms[S.mode] = [Math.max(.01, Math.pow(10, lo - .05)), Math.pow(10, hi + .05)]
  }
  S.yDom = S.yDoms[S.mode]
  var K = .25, g = L => Math.asinh(L/K), g0 = g(Math.log10(S.yDom[0])), g1 = g(Math.log10(S.yDom[1]))
  var yL = L => height*(g1 - g(L))/(g1 - g0), y = v => yL(Math.log10(v))
  var xsS = xs.map(v => v.toFixed(1))

  svg.append('rect').at({width, height, fill: '#EAECED'})
  var fmtMult = v => v < 1.5 ? fmtPct(v - 1) : v < 4 ? '+' + Math.round((v - 1)*100) + '%' : v + 'x'
  var ticks = [], minGap = isPhone ? 16 : 20
  ;[1, .75, 1.5, .5, 2, 3, .3, 5, .2, 10, .1, 20, 50, 100].forEach(t => {
    if (t >= S.yDom[0] && t <= S.yDom[1] && ticks.every(u => Math.abs(y(u) - y(t)) >= minGap)) ticks.push(t)
  })
  svg.append('g.axis').appendMany('g', ticks).translate(d => [0, y(d)]).each(function(d){
    var g = d3.select(this)
    g.append('path').at({d: 'M0,0H' + width, stroke: '#fff', strokeWidth: d == 1 ? 2 : 1})
    g.append('text').at({x: -6, dy: '.33em', textAnchor: 'end'}).text(fmtMult(d))
  })
  var xAxisG = svg.append('g.axis.x').translate([0, height])
    .call(d3.axisBottom(x).ticks(isPhone ? 4 : 7).tickSize(0).tickPadding(6))
  xAxisG.selectAll('.tick').append('path').at({d: 'M0,0V' + -height, stroke: '#fff'})
  xAxisG.select('.domain').remove()

  svg.append('clipPath#lines-clip').append('rect').at({width, height})
  var lineG = svg.append('g').at({'clip-path': 'url(#lines-clip)'})
  var order = shown.slice().sort((a, b) => a.isSp - b.isSp)
  var paths = lineG.appendMany('path', order).at({
    fill: 'none', stroke: d => d.color
  })
  var extraG = lineG.append('g')
  var preShade = svg.append('rect').at({height, fill: '#fff', opacity: .45, 'pointer-events': 'none'})
  var postShade = svg.append('rect').at({height, fill: '#fff', opacity: .45, 'pointer-events': 'none'})
  var baseLine = svg.append('path').at({stroke: '#000', strokeWidth: 1, 'pointer-events': 'none'})
  var sellLine = svg.append('path').at({stroke: '#000', strokeWidth: 1, strokeDasharray: '3 3', 'pointer-events': 'none'})
  var baseText = svg.append('text.label').at({y: -5, textAnchor: 'middle'})
  var labelG = svg.append('g').st({fontSize: fs + 'px'})
  // draggable buy/sell handles on the x axis once a window is picked
  var handleG = svg.append('g').st({display: 'none'})
  var handles = handleG.appendMany('g', ['a', 'b'])
  handles.append('path').at({d: 'M-5,' + (height + 2) + 'h10l-5,-6z', fill: '#000'})
  handles.append('text.label').at({y: height + 15, textAnchor: 'middle'}).st({fontWeight: 700, fontSize: '11px'})
  // the square's other axis, when it is panned off the diagonal: marked along the top edge
  var handleYG = svg.append('g').st({display: 'none'})
  var handlesY = handleYG.appendMany('g', ['a', 'b'])
  handlesY.append('path').at({d: 'M-5,-2h10l-5,6z', fill: '#000'})
  handlesY.append('text.label').at({y: -5, textAnchor: 'middle'}).st({fontWeight: 700, fontSize: '11px'})
  var readout = d3.select(sel.node().parentNode).select('.readout')

  // two date labels centred on their handles; when they would touch, both slide apart from the gap
  // between the handles, and both shift inward at the plot ends. A pure function of the two days.
  function placePair(texts, ia, ib){
    var t = texts.nodes()
    t[0].textContent = fmtDay(dates[ia]); t[1].textContent = fmtDay(dates[ib])
    var wa = t[0].getComputedTextLength(), wb = t[1].getComputedTextLength()
    var ca = xs[ia], cb = xs[ib], need = (wa + wb)/2 + 6, o = need - (cb - ca)
    if (o > 0){ ca -= o*wa/(wa + wb); cb += o*wb/(wa + wb) }
    var lo = -m.left + 2, hi = width + m.right - 2, sh = 0
    if (ca - wa/2 < lo) sh = lo - (ca - wa/2)
    if (cb + wb/2 + sh > hi) sh = hi - (cb + wb/2)
    ca += sh; cb += sh
    t[0].setAttribute('x', ca - xs[ia]); t[1].setAttribute('x', cb - xs[ib])
    return [[ca - wa/2, ca + wa/2], [cb - wb/2, cb + wb/2]]
  }

  // base: the 0% day. sel: the square's x range (also a dragged buy/sell window). selY: the square's
  // y range when it differs. grid: the window of the hovered cell, with the stocks its tooltip names
  var startView = S.zoomView
  var state = {base: 0, sel: startView ? startView.x.slice() : null, selY: startView && startView.y ? startView.y.slice() : null, grid: null, gridHl: null}
  var lbs, lastB = -1, hlDrawn = null
  function pathD(s){
    var L = s.L, lb = lbs[s.isSp ? S.all.length - 1 : s.idx], d = ''
    for (var i = Math.max(0, s.first); i < n; i++) d += (d ? 'L' : 'M') + xsS[i] + ',' + yL(L[i] - lb).toFixed(1)
    return d
  }
  var sw = s => '<span class="sw" style="background:' + s.color + '"></span>'
  function windowText(a, b){
    var r = S.stocks.filter(s => S.elig(s, a, b)).map(s => ({s, R: s.v[b]/s.v[a] - 1}))
    if (!r.length) return ''
    r.sort((u, v) => v.R - u.R)
    var spR = S.sp.v[b]/S.sp.v[a] - 1
    // fixed-width slots (dates, names, numbers) so nothing in the line slides as the window changes
    var w = r[r.length - 1], dt = (i, p) => '<span class="rd">' + fmtDay(dates[i]) + p + '</span>', pc = (v, p) => '<span class="rp">' + fmtPct(v) + p + '</span>'
    return 'Bought ' + dt(a, ',') + ' sold ' + dt(b, ':') + ' best ' + sw(r[0].s) + '<span class="rn">' + r[0].s.name + '</span>' + pc(r[0].R, ',') +
      ' worst ' + sw(w.s) + '<span class="rn">' + w.s.name + '</span>' + pc(w.R, ',') + ' S&amp;P 500 ' + pc(spR, '.')
  }
  // the year labels' boxes, for stepping aside from the handle dates
  var yearBoxes = null

  function update(){
    var zs = state.sel, zy = state.selY
    // the zoom band: every day on either of the square's axes
    var band = zs ? [Math.min(zs[0], zy ? zy[0] : zs[0]), Math.max(zs[1], zy ? zy[1] : zs[1])] : null
    var win = state.grid || band, b = win ? win[0] : state.base, end = win ? win[1] : n - 1
    // the paths depend only on the 0% day, so they are rebuilt only when it changes
    if (b != lastB){
      lastB = b
      lbs = S.all.map(s => s.L[Math.max(b, s.first)])
      paths.attr('d', pathD)
      hlDrawn = null
    }
    var extra = [...new Set([S.hl].concat(state.grid && state.gridHl || []))].filter(s => s && !s.isSp && !shown.includes(s))
    var ek = extra.map(s => s.idx).join()
    if (ek != hlDrawn){
      hlDrawn = ek
      extraG.selectAll('*').remove()
      extraG.appendMany('path', extra).at({d: pathD, fill: 'none', stroke: d => d.color, strokeWidth: 2.5})
    }

    // the shading always means the zoom band (or, with no band, the days before the 0% day);
    // a hovered cell's window gets only the two thin lines
    preShade.at({width: band ? xs[band[0]] : state.grid ? 0 : xs[b]})
    postShade.at({x: band ? xs[band[1]] : 0, width: band ? width - xs[band[1]] : 0})
    baseLine.at({d: 'M' + xs[b] + ',0V' + height})
    baseText.at({x: Math.max(30, Math.min(width - 30, xs[b]))}).text(win ? '' : fmtDay(dates[b]))
    sellLine.at({d: win ? 'M' + xs[end] + ',0V' + height : ''})
    handleG.st({display: zs ? null : 'none'})
    handleYG.st({display: zy ? null : 'none'})
    // a new range or a cleared one puts the square back on the diagonal; edits of the range keep its offset
    if (S.gridZoom) S.gridZoom(zs, !!zy)
    var boxes = []
    if (zs){ handles.translate((d, i) => [xs[zs[i]], 0]); boxes = boxes.concat(placePair(handles.select('text'), zs[0], zs[1])) }
    if (zy){ handlesY.translate((d, i) => [xs[zy[i]], 0]); placePair(handlesY.select('text'), zy[0], zy[1]) }
    // year ticks step aside for the handle dates (measured boxes, 4 px apart)
    if (!yearBoxes) yearBoxes = xAxisG.selectAll('.tick text').nodes().map(t => { var r = t.getBBox(), px = x(t.__data__); return [px + r.x, px + r.x + r.width] })
    xAxisG.selectAll('.tick text').st({opacity: (d, i) => boxes.some(q => q[0] - 4 < yearBoxes[i][1] && q[1] + 4 > yearBoxes[i][0]) ? 0 : 1})
    d3.select('.c-lines h3').text(win ? 'Return from ' + fmtDay(dates[b]) + ' to ' + fmtDay(dates[end]) : 'Return since ' + fmtDay(dates[b]))

    // only the hovered company gets a label, always in the same corner of the plot
    var hl = S.hl, lab = []
    if (hl && !hl.off && !isNaN(hl.L[end])) lab.push({s: hl, r: hl.L[end] - lbs[hl.isSp ? S.all.length - 1 : hl.idx]})
    labelG.selectAll('*').remove()
    labelG.appendMany('text.label', lab).at({x: 6, y: 12, fill: d => d.s.color})
      .st({fontWeight: 700, strokeWidth: 3, fontSize: (fs + 2) + 'px'})
      .text(d => d.s.name + ' ' + fmtPct(Math.pow(10, d.r) - 1) + (d.s.first > b ? ' since its ' + fmtDay(dates[d.s.first]) + ' IPO' : ''))

    // the readout always describes the window on show: a hovered cell, the picked window,
    // or the two ranges of a square panned off the diagonal
    if (state.grid) readout.html(windowText(state.grid[0], state.grid[1]))
    else if (zs && !zy) readout.html(windowText(zs[0], zs[1]))
    else if (zs){
      var f = d => fmtDay(dates[d[0]]) + ' to ' + fmtDay(dates[d[1]]), buyFirst = zy[0] >= zs[0]
      readout.html('Square in view: bought ' + f(buyFirst ? zs : zy) + ' (' + (buyFirst ? 'bottom' : 'top') + '), sold ' + f(buyFirst ? zy : zs) + ' (' + (buyFirst ? 'top' : 'bottom') + ').')
    } else readout.html('')
    styleHl()
  }

  function styleHl(){
    var hl = S.hl, gh = state.grid && state.gridHl
    // while a cell is hovered, its tooltip's stocks stand out
    if (gh && !hl){
      paths.at({opacity: d => d.off ? .07 : gh.includes(d) || d.isSp ? 1 : .3, strokeWidth: d => gh.includes(d) ? 2.5 : d.isSp ? 2 : 1.2})
      paths.filter(d => gh.includes(d)).raise()
      return
    }
    paths.at({opacity: d => d.off ? .07 : !hl || d == hl ? 1 : .4, strokeWidth: d => d == hl ? 3 : d.isSp ? 2 : 1.2})
    if (hl) paths.filter(d => d == hl).raise()
  }
  S.listeners.push(update)

  function mark(){
    if (!S.gridMark) return
    if (state.sel) S.gridMark(state.sel[0], state.sel[1]); else S.gridMark(state.base, null)
  }
  var overlay = svg.append('rect').at({width, height: height + 22, fill: 'rgba(0,0,0,0)'})
  labelG.raise()
  function idxAt(px){ return Math.max(0, Math.min(n - 1, d3.bisectLeft(xs, px))) }
  var drag = null, raf = 0, wantMark = false
  // one update per frame; mark: false leaves the square's marks alone (the square is driving)
  function later(mk){
    if (mk !== false) wantMark = true
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); if (wantMark){ wantMark = false; mark() } })
  }
  // what a press at x would grab: a window edge, the window itself, or nothing (a new drag)
  function grabAt(px, touch){
    if (!state.sel) return null
    var r = touch ? 16 : 7, xa = xs[state.sel[0]], xb = xs[state.sel[1]]
    if (Math.abs(px - xa) <= r) return 'a'
    if (Math.abs(px - xb) <= r) return 'b'
    if (px > xa && px < xb) return 'move'
    return null
  }
  overlay
    .on('pointerdown', function(){
      var ev = d3.event, px = d3.mouse(this)[0], i = idxAt(px), touch = ev.pointerType == 'touch'
      if (ev.shiftKey) return
      var g = grabAt(px, touch)
      if (touch && !g){ if (!state.sel){ state.base = i; later() } return }
      drag = {start: i, moved: false, grab: g, sel0: state.sel && state.sel.slice()}
      this.setPointerCapture(ev.pointerId)
      if (touch) ev.preventDefault()
    })
    .on('pointermove', function(){
      var ev = d3.event, px = d3.mouse(this)[0], i = idxAt(px)
      if (drag){
        if (Math.abs(i - drag.start) > 2) drag.moved = true
        if (!drag.moved) return
        var s0 = drag.sel0
        if (drag.grab == 'a') state.sel = [Math.min(i, s0[1] - 1), s0[1]]
        else if (drag.grab == 'b') state.sel = [s0[0], Math.max(i, s0[0] + 1)]
        else if (drag.grab == 'move'){
          var len = s0[1] - s0[0], a = Math.max(0, Math.min(n - 1 - len, s0[0] + i - drag.start))
          state.sel = [a, a + len]
        } else if (i != drag.start){ state.sel = [Math.min(i, drag.start), Math.max(i, drag.start)]; state.selY = null }
        later(); return
      }
      var g = grabAt(px, false)
      overlay.st({cursor: g == 'a' || g == 'b' ? 'ew-resize' : g == 'move' ? 'grab' : 'crosshair'})
      if (ev.shiftKey) return
      if (pinch) return
      if (ev.pointerType == 'touch' || !state.sel){ state.base = i; later() }
    })
    .on('pointerup', function(){
      if (!drag) return
      if (!drag.moved && !drag.grab){ state.sel = state.selY = null; state.base = idxAt(d3.mouse(this)[0]) }
      drag = null; later()
    })
    .on('pointerleave', () => {
      if (d3.event.pointerType == 'touch' || d3.event.shiftKey || drag) return
      if (!state.sel) state.base = 0
      S.highlight(null); update()
      if (S.gridMark) state.sel ? S.gridMark(state.sel[0], state.sel[1]) : S.gridMark(null)
    })

  // wheel over the plot widens or narrows the picked range around the pointer's day; pinch does the same
  function zoomAround(i, f){
    var cur = state.sel || [0, n - 1]
    state.grid = null
    var a = Math.round(i - (i - cur[0])*f), b = Math.round(i + (cur[1] - i)*f)
    a = Math.max(0, a); b = Math.min(n - 1, b)
    if (b - a < 5){ a = Math.max(0, Math.min(i - 2, n - 6)); b = a + 5 }
    state.sel = a == 0 && b == n - 1 ? null : [a, b]
    if (!state.sel) state.selY = null
    later()
  }
  // the wheel scrolls the page unless ctrl or cmd is held (a trackpad pinch sends ctrl) or the strip
  // has been pressed since the pointer came in
  var engaged = false, hint = sel.append('div.wheel-hint').text('Pinch or ctrl + scroll to zoom').st({left: m.left + width/2 + 'px', top: m.top + height/2 + 'px'})
  overlay.node().addEventListener('pointerdown', () => engaged = true)
  overlay.node().addEventListener('pointerleave', () => engaged = false)
  overlay.node().addEventListener('wheel', ev => {
    if (!ev.ctrlKey && !ev.metaKey && !engaged){ S.flashHint(hint); return }
    ev.preventDefault()
    zoomAround(idxAt(ev.clientX - overlay.node().getBoundingClientRect().left), Math.exp(Math.max(-1, Math.min(1, ev.deltaY*.003))))
  }, {passive: false})
  var touches = new Map(), pinch = null
  overlay.node().addEventListener('pointerdown', ev => {
    if (ev.pointerType != 'touch') return
    touches.set(ev.pointerId, ev.clientX)
    if (touches.size == 2){
      var xs2 = [...touches.values()]
      pinch = {d: Math.abs(xs2[0] - xs2[1]) || 1, sel: (state.sel || [0, n - 1]).slice(), mid: (xs2[0] + xs2[1])/2}
      drag = null
    }
  })
  overlay.node().addEventListener('pointermove', ev => {
    if (!pinch || !touches.has(ev.pointerId)) return
    touches.set(ev.pointerId, ev.clientX)
    var xs2 = [...touches.values()], d = Math.abs(xs2[0] - xs2[1]) || 1
    var left = overlay.node().getBoundingClientRect().left, i = idxAt(pinch.mid - left)
    state.sel = pinch.sel.slice(); zoomAround(i, pinch.d/d)
  })
  var endTouch = ev => { touches.delete(ev.pointerId); if (touches.size < 2) pinch = null }
  overlay.node().addEventListener('pointerup', endTouch)
  overlay.node().addEventListener('pointercancel', endTouch)

  // the square's pan and zoom set both ranges (S.zoomView already matches, so it doesn't bounce back)
  S.linesSel = function(v){ state.sel = v && v.x.slice(); state.selY = v && v.y && v.y.slice(); later(false) }
  // the square drives this chart while a cell is hovered (hl: the stocks its tooltip names)
  S.setWindow = function(buy, sell, hl){
    state.grid = buy == null ? null : [buy, sell]
    state.gridHl = hl || null
    later(false)
    if (buy == null && state.sel && S.gridMark) S.gridMark(state.sel[0], state.sel[1])
  }
  update()
}
