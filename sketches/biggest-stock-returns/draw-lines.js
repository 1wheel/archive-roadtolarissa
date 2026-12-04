// chart 1: every stock's total return, rebased to 0% on the hovered day. Both axes are fixed:
// x spans the whole period and y is one log domain covering every rebased value any baseline produces,
// so rebasing a line is only a vertical shift of a path built once in (x px, log10 value) units.
// Drag to pick a window (buy at the drag start, sell at the end); click to clear it; shift freezes hover.
function drawLines(sel, w){
  sel.html('')
  var n = S.n, dates = S.dates, isPhone = w < 600
  var fs = isPhone ? 9 : 10, lh = fs + 1.5, colW = isPhone ? 68 : 138, ncol = isPhone ? 2 : 4
  var m = {left: 44, right: 6 + colW*ncol, top: 16, bottom: 24}
  var width = w - m.left - m.right, height = isPhone ? 220 : 330
  var svg = sel.append('svg').at({width: w, height: height + m.top + m.bottom})
    .append('g').translate([m.left, m.top])

  var x = d3.scaleTime().domain([dates[0], dates[n - 1]]).range([0, width])
  var xs = dates.map(x)

  S.all.forEach(s => {
    var L = s.L = new Float64Array(n), sufMin = s.sufMin = new Float64Array(n), sufMax = s.sufMax = new Float64Array(n)
    var d = ''
    for (var i = 0; i < n; i++){
      L[i] = Math.log10(s.v[i])
      if (!isNaN(L[i])) d += (d ? 'L' : 'M') + xs[i].toFixed(1) + ',' + L[i].toFixed(5)
    }
    var lo = Infinity, hi = -Infinity
    for (var i = n - 1; i >= 0; i--){
      if (!isNaN(L[i])){ lo = Math.min(lo, L[i]); hi = Math.max(hi, L[i]) }
      sufMin[i] = lo; sufMax[i] = hi
    }
    s.d = d
  })
  if (!S.yDom){
    var lo = 0, hi = 0
    S.all.forEach(s => { for (var i = s.first; i < n; i++){ lo = Math.min(lo, s.sufMin[i] - s.L[i]); hi = Math.max(hi, s.sufMax[i] - s.L[i]) } })
    S.yDom = [Math.pow(10, lo - .05), Math.pow(10, hi + .05)]
  }
  var y = d3.scaleLog().domain(S.yDom).range([height, 0])
  var y0 = y(1), sy = y(10) - y(1)

  svg.append('rect').at({width, height, fill: '#EAECED'})
  var fmtMult = v => v < 1.5 ? fmtPct(v - 1) : v < 4 ? '+' + Math.round((v - 1)*100) + '%' : v + 'x'
  var ticks = [.1, .2, .5, 1, 2, 5, 10, 20, 50, 100].filter(t => t >= S.yDom[0] && t <= S.yDom[1])
  if (isPhone) ticks = ticks.filter(t => [.2, .5, 1, 2, 10, 50].indexOf(t) >= 0)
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
  var order = S.all.slice().sort((a, b) => a.isSp - b.isSp)
  var paths = lineG.appendMany('path', order).at({
    d: d => d.d, fill: 'none', stroke: d => d.color, 'vector-effect': 'non-scaling-stroke'
  })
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
  var readout = d3.select(sel.node().parentNode).select('.readout')

  // base: the 0% day. sel: a dragged window. grid: a window driven by hovering the square
  var state = {base: 0, sel: null, grid: null}
  var lbs

  function update(){
    var win = state.grid || state.sel, b = win ? win[0] : state.base, end = win ? win[1] : n - 1
    lbs = S.all.map(s => s.L[Math.max(b, s.first)])
    paths.at({transform: s => 'translate(0,' + (y0 - sy*lbs[s.isSp ? S.all.length - 1 : s.idx]) + ') scale(1,' + sy + ')'})

    var bx = xs[b]
    preShade.at({width: bx})
    postShade.at({x: win ? xs[end] : 0, width: win ? width - xs[end] : 0})
    baseLine.at({d: 'M' + bx + ',0V' + height})
    baseText.at({x: Math.max(30, Math.min(width - 30, bx))}).text(win ? '' : fmtDay(dates[b]))
    sellLine.at({d: win ? 'M' + xs[end] + ',0V' + height : ''})
    handleG.st({display: state.sel ? null : 'none'})
    if (S.gridZoom) S.gridZoom(state.sel)
    if (state.sel) handles.translate((d, i) => [xs[state.sel[i]], 0]).select('text').text((d, i) => fmtDay(dates[state.sel[i]]))
    d3.select('.c-lines h3').text(win ? 'Return from ' + fmtDay(dates[b]) + ' to ' + fmtDay(dates[end]) : 'Return since ' + fmtDay(dates[b]))

    // a label for every line, read at the window's end, packed into columns at each line's own height
    var hl = S.hl
    var items = S.all.filter(s => !s.off && !isNaN(s.L[end])).map(s => {
      var r = s.L[end] - lbs[s.isSp ? S.all.length - 1 : s.idx]
      return {s, r, y: Math.max(0, Math.min(height, y(Math.pow(10, r))))}
    })
    items.sort((a, b) => (b.s == hl) - (a.s == hl) || b.s.isSp - a.s.isSp || Math.abs(b.r) - Math.abs(a.r))
    var cols = d3.range(ncol).map(() => [])
    var placed = []
    items.forEach(d => {
      for (var c = 0; c < ncol; c++) for (var dy of [0, -3, 3, -6, 6, -10, 10, -15, 15, -22, 22, -30, 30, -40, 40]){
        var yy = d.y + dy
        if (cols[c].every(p => Math.abs(p - yy) >= lh)){ cols[c].push(yy); d.ly = yy; d.c = c; placed.push(d); return }
      }
    })
    labelG.selectAll('*').remove()
    labelG.appendMany('text.label', placed).at({x: d => width + 4 + d.c*colW, y: d => d.ly, dy: '.33em', fill: d => d.s.color})
      .st({fontWeight: d => d.s.isSp || d.s == hl ? 700 : 400, cursor: 'pointer', strokeWidth: 2.5, fontSize: fs + 'px'})
      .text(d => (isPhone ? (d.s.isSp ? 'S&P' : d.s.t) : d.s.name) + ' ' + fmtPct(Math.pow(10, d.r) - 1))
      .on('pointerenter', d => { if (!d3.event.shiftKey && d3.event.pointerType != 'touch') S.highlight(d.s) })
      .on('pointerleave', () => { if (!d3.event.shiftKey) S.highlight(null) })
      .on('click', d => { if (!d.s.isSp) S.toggle(d.s) })

    // readout of a dragged window: best, worst and the S&P
    if (state.sel && !state.grid){
      var r = S.all.filter(s => !s.isSp && !s.off && s.first <= state.sel[0]).map(s => ({s, R: s.v[state.sel[1]]/s.v[state.sel[0]] - 1}))
      r.sort((a, b) => b.R - a.R)
      var spR = S.sp.v[state.sel[1]]/S.sp.v[state.sel[0]] - 1
      var sw = s => '<span class="sw" style="background:' + s.color + '"></span>'
      readout.html('Bought ' + fmtDay(dates[state.sel[0]]) + ', sold ' + fmtDay(dates[state.sel[1]]) + ': best ' + sw(r[0].s) + r[0].s.name + ' ' + fmtPct(r[0].R) +
        ', worst ' + sw(r[r.length - 1].s) + r[r.length - 1].s.name + ' ' + fmtPct(r[r.length - 1].R) + ', S&amp;P 500 ' + fmtPct(spR) + '.')
    } else if (!state.grid) readout.html('')
    styleHl()
  }

  function styleHl(){
    var hl = S.hl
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
  var drag = null, raf = 0
  function later(){ if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); mark() }) }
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
        } else if (i != drag.start) state.sel = [Math.min(i, drag.start), Math.max(i, drag.start)]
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
      if (!drag.moved && !drag.grab){ state.sel = null; state.base = idxAt(d3.mouse(this)[0]) }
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
    var a = Math.round(i - (i - cur[0])*f), b = Math.round(i + (cur[1] - i)*f)
    a = Math.max(0, a); b = Math.min(n - 1, b)
    if (b - a < 5){ a = Math.max(0, Math.min(i - 2, n - 6)); b = a + 5 }
    state.sel = a == 0 && b == n - 1 ? null : [a, b]
    later()
  }
  overlay.node().addEventListener('wheel', ev => {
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

  // the square drives this chart while a cell is hovered
  S.setWindow = function(buy, sell){
    state.grid = buy == null ? null : [buy, sell]
    update()
    if (buy == null && state.sel && S.gridMark) S.gridMark(state.sel[0], state.sel[1])
  }
  update()
}
