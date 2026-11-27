// regl/WebGL "every membership span" chart, drawn as one BOX PER COMPANY-QUARTER
// (~128,000 cells, quarters x members). Each cell is a quad whose x spans its
// quarter's column. Three buttons morph the vertical layout; the vertex shader
// interpolates each cell between two y targets over ~700ms:
//   stacked : y = the cell's RANK within its quarter (the heatmap; grey OG on top)
//   entry   : y = the COMPANY's row in entry-sorted order  -> cells of one company
//             collapse onto a single horizontal line (the marey, by entry)
//   exit    : y = the company's row in exit-sorted order
// A click during a morph starts the next one from where the cells are drawn.
// A SECOND button row recolours every cell (re-uploading aColor):
//   tenure     : turbo on the cell's running tenure (0..45yr)   [default]
//   start date : turbo on the company's entry year (1962..the as-of date)
//   end date   : turbo on the company's exit year; current members pale
//   max tenure : turbo on the company's total span
//   exit reason: why the company left (util.REASON_COLOR); current members pale
//   tenure @   : a draggable vertical date line; colour = each company's tenure AT
//                that date (date-entry while in the index; grey if not in then)
// OG grey from util.GREY_OG. White background. Retina-crisp via devicePixelRatio.
window.drawRegl = function(data){
  var sel = d3.select('.c-regl .chart').html('')
  if (!sel.node()) return

  // ---- layout (CSS pixels) ----
  var totalWidth = util.chartWidth(sel)
  var isMobile = util.isMobile(sel)
  // left margin + x domain shared with the other time-axis charts so years line up
  var margin = {top: 8, right: 24, bottom: 26, left: isMobile ? 36 : 50}
  var cvW = totalWidth, cvH = 620
  var W = cvW - margin.left - margin.right
  var H = cvH - margin.top - margin.bottom
  var dpr = window.devicePixelRatio || 1

  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Every membership span')
  var head2 = sel.append('div.sp-head').st({marginTop: '-2px'})
  var plotSel = sel.append('div.rg-plot')
  var legendSel = sel.append('div.rg-legend')
  function unavailable(msg){ plotSel.html('').append('div.sp-note').text(msg) }
  if (!window.createREGL) return unavailable('regl failed to load')

  var turbo = util.turbo   // -> [r,g,b] in 0..1
  var TEN_MAX = 45
  var GREY_OG = util.hexRgb(util.GREY_OG)   // same OG grey as the other charts
  var GREY_DIM = [0.93, 0.93, 0.93]          // "not in the index then" for tenure@date
  var REASON_RGB = {}
  Object.keys(util.REASON_COLOR).forEach(function(k){ REASON_RGB[k] = util.hexRgb(util.REASON_COLOR[k]) })
  var PALE = REASON_RGB.still_in              // current members, in the end-date and exit-reason modes
  // colour ranges for the date-based ramps, from the data
  var YEAR_MIN = 1962, YEAR_MAX = data.asOf
  var MAXTEN_MAX = Math.ceil(d3.max(data.spans, function(s){ return s.tenure }))

  // ---- x scale (decimal year) + per-quarter column edges ----
  var columns = data.columns
  var nQ = columns.length
  var x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, W])
  var years = columns.map(function(c){ return c.t })
  // edges[i] = left boundary of quarter i (midpoints between adjacent quarters)
  var edges = new Array(nQ + 1)
  edges[0] = x(years[0]) - (x(years[1]) - x(years[0])) / 2
  for (var i = 1; i < nQ; i++) edges[i] = (x(years[i-1]) + x(years[i])) / 2
  edges[nQ] = x(years[nQ-1]) + (x(years[nQ-1]) - x(years[nQ-2])) / 2

  // ---- company rows for the entry / exit layouts (same order as the marey) ----
  // span key = id + '|' + entry_year (util.parse). id is the UNIQUE company key —
  // tickers are reused over time, so we NEVER group / trace / hit-test by ticker.
  var spans = data.spans, spanByKey = data.spanByKey
  function startKey(s){ return s.og ? -1 : s.start }
  var entrySorted = spans.slice().sort(function(a, b){ return startKey(a) - startKey(b) || a.end - b.end })
  var exitSorted = spans.slice().sort(function(a, b){ return a.end - b.end || startKey(a) - startKey(b) })
  var nCo = spans.length
  var rowEntry = {}, rowExit = {}
  entrySorted.forEach(function(s, r){ rowEntry[s.key] = r })
  exitSorted.forEach(function(s, r){ rowExit[s.key] = r })

  // ---- per-column stacked rank (heatmap order: grey OG on top, ties by exit) ----
  var maxN = 0
  var colMembers = columns.map(function(col){
    var m = col.map(function(row){
      return {key: row.id + '|' + row.entry_year, ey: row.og ? null : row.entry_year,
              exitYear: row.exit_year, isPre: row.og, tenure: row.ten}
    })
    m.sort(function(a, b){
      if (a.isPre !== b.isPre) return a.isPre ? 1 : -1  // grey OG to the top
      return (a.tenure - b.tenure) || (a.exitYear - b.exitYear)
    })
    if (m.length > maxN) maxN = m.length
    return m
  })

  // ---- y in device pixels: each layout normalised to [0,1], mapped into the plot ----
  var topPx = margin.top * dpr, plotH = H * dpr
  // cell TOP; the quad extends one row downward, so rank 0 ends at the bottom edge
  function yStacked(rank){ return topPx + (1 - (rank + 1) / maxN) * plotH }
  function yCompany(rowIdx){ return topPx + rowIdx / nCo * plotH }
  // row heights (device px), >= 1 so nothing vanishes
  var ROW = {stacked: Math.max(1, plotH / maxN), entry: Math.max(1, plotH / nCo)}
  ROW.exit = ROW.entry

  // ---- per-vertex buffers (quad = 2 triangles = 6 verts) ----
  var corners = [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]
  var nCells = 0
  for (var ci = 0; ci < nQ; ci++) nCells += colMembers[ci].length
  var V = nCells * 6
  var aX0 = new Float32Array(V), aX1 = new Float32Array(V)
  var aCornerX = new Float32Array(V), aCornerY = new Float32Array(V)
  var Y = {stacked: new Float32Array(V), entry: new Float32Array(V), exit: new Float32Array(V)}
  var aColor = new Float32Array(V * 3)
  // per-CELL metadata, so we can recolour and hit-test without touching the geometry
  var cellTen = new Float32Array(nCells), cellEntry = new Float32Array(nCells), cellExit = new Float32Array(nCells)
  var cellMaxTen = new Float32Array(nCells), cellPre = new Uint8Array(nCells), cellStill = new Uint8Array(nCells)
  var cellReason = new Array(nCells)

  var vi = 0, cellIdx = 0
  for (ci = 0; ci < nQ; ci++){
    var members = colMembers[ci]
    var nx0 = (margin.left + edges[ci]) * dpr, nx1 = (margin.left + edges[ci + 1]) * dpr
    if (nx1 - nx0 < 1) nx1 = nx0 + 1   // >=1 device px wide
    for (var r = 0; r < members.length; r++){
      var d = members[r], span = spanByKey[d.key]
      var ys = yStacked(r), ye = yCompany(rowEntry[d.key] || 0), yx = yCompany(rowExit[d.key] || 0)
      cellTen[cellIdx] = d.tenure
      cellEntry[cellIdx] = d.isPre ? NaN : span ? span.start : d.ey
      cellExit[cellIdx] = d.exitYear
      cellMaxTen[cellIdx] = span ? span.tenure : 0
      cellPre[cellIdx] = d.isPre ? 1 : 0
      cellStill[cellIdx] = span && span.stillIn ? 1 : 0
      cellReason[cellIdx] = span ? span.reason : 'unknown'
      for (var k = 0; k < 6; k++){
        aX0[vi] = nx0; aX1[vi] = nx1
        aCornerX[vi] = corners[k][0]; aCornerY[vi] = corners[k][1]
        Y.stacked[vi] = ys; Y.entry[vi] = ye; Y.exit[vi] = yx
        vi++
      }
      cellIdx++
    }
  }

  // ---- canvas (retina: drawing buffer = css * dpr) + svg overlay (axis, date line) ----
  var canvasSel = plotSel.append('canvas')
    .at({width: Math.round(cvW * dpr), height: Math.round(cvH * dpr)})
    .st({width: cvW + 'px', height: cvH + 'px'})
  var canvas = canvasSel.node()
  var svg = plotSel.append('svg').at({width: cvW, height: cvH})
  var axisG = svg.append('g.rg-axis').translate([0, margin.top + H + 2])
  axisG.appendMany('g.rg-x-tick', d3.range(1970, 2021, 10))
    .translate(function(d){ return [margin.left + x(d), 0] })
    .each(function(d){
      var g = d3.select(this)
      g.append('line').at({y1: 0, y2: 6, stroke: '#bbb'})
      g.append('text.rg-x-label').text(d).at({y: 18, textAnchor: 'middle'})
    })
  // draggable vertical date line for "tenure @ date" (hidden unless that mode is on)
  var dateG = svg.append('g.rg-dateline').st({display: 'none'})
  dateG.append('line').at({y1: margin.top, y2: margin.top + H})
    .st({stroke: '#1d3557', strokeWidth: 1.5, strokeDasharray: '3 3'})
  var dateLbl = dateG.append('text.rg-date-label')
    .at({y: margin.top - 1, textAnchor: 'middle'})
    .st({fontSize: '11px', fill: '#1d3557', fontWeight: 600,
         paintOrder: 'stroke', stroke: '#fff', strokeWidth: '3px', strokeLinejoin: 'round'})

  // ---- WebGL context. init() redraws every chart on resize; release the previous
  // context first or browsers (which cap live contexts at ~16) refuse a new one ----
  if (window.__regl){ try { window.__regl.destroy() } catch(e){} window.__regl = null }
  var regl = null, why = ''
  try {
    // pixelRatio 1: we size the canvas ourselves and feed device-pixel coords
    regl = window.createREGL({canvas: canvas, pixelRatio: 1, attributes: {antialias: true, alpha: false, preserveDrawingBuffer: true}})
  } catch(e){ why = ': ' + e.message }
  // some environments (headless / no GPU) hand back null instead of throwing. Without a
  // context the buttons are never built, so nothing can call into a missing context.
  if (!regl) return unavailable('WebGL unavailable' + why)
  window.__regl = regl
  canvas.addEventListener('webglcontextlost', function(e){ e.preventDefault() })
  canvas.addEventListener('webglcontextrestored', function(){ window.drawRegl(data) })

  // ---- buttons ----
  var modes = [['stacked','stacked'],['entry','entry'],['exit','exit']]
  var current = modes.some(function(m){ return m[0] === window.__reglMode }) ? window.__reglMode : 'stacked'
  util.buttons(head, modes, function(){ return current }, setMode)
  head2.append('span.sp-label').text('colour by')
  var colorModes = [['tenure','tenure'],['start','start date'],['end','end date'],['max','max tenure']]
  if (data.hasFacts) colorModes.push(['reason','exit reason'])
  colorModes.push(['atdate','tenure at a date'])
  var colorMode = colorModes.some(function(m){ return m[0] === window.__reglColor }) ? window.__reglColor : 'tenure'
  util.buttons(head2, colorModes, function(){ return colorMode }, setColorMode)

  var viewW = Math.round(cvW * dpr), viewH = Math.round(cvH * dpr)
  var colorBuf = regl.buffer({usage: 'dynamic', data: aColor})
  var yBuf = {stacked: regl.buffer(Y.stacked), entry: regl.buffer(Y.entry), exit: regl.buffer(Y.exit)}
  var blendArr = new Float32Array(V), blendBuf = regl.buffer({usage: 'dynamic', data: blendArr})
  var drawCells = regl({
    vert: [
      'precision highp float;',
      // the layout is chosen on the CPU by which two y buffers we feed; the shader
      // mixes a "from" and a "to" top-y, and the two layouts' row heights (uniforms)
      'attribute float aX0, aX1, aCornerX, aCornerY, aYfrom, aYto;',
      'attribute vec3 aColor;',
      'uniform float uMix, uRowFrom, uRowTo, uViewW, uViewH;',
      'varying vec3 vColor;',
      'void main(){',
      '  float xpix = mix(aX0, aX1, aCornerX);',
      '  float ypix = mix(aYfrom, aYto, uMix) + aCornerY * mix(uRowFrom, uRowTo, uMix);',
      '  vColor = aColor;',
      '  gl_Position = vec4(xpix / uViewW * 2.0 - 1.0, 1.0 - ypix / uViewH * 2.0, 0.0, 1.0);',
      '}'
    ].join('\n'),
    frag: [
      'precision highp float;',
      'varying vec3 vColor;',
      'void main(){ gl_FragColor = vec4(vColor, 1.0); }'
    ].join('\n'),
    attributes: {
      aX0: regl.buffer(aX0),
      aX1: regl.buffer(aX1),
      aCornerX: regl.buffer(aCornerX),
      aCornerY: regl.buffer(aCornerY),
      aColor: {buffer: colorBuf, size: 3},
      aYfrom: regl.prop('yfrom'),
      aYto: regl.prop('yto')
    },
    uniforms: {
      uMix: regl.prop('mix'), uRowFrom: regl.prop('rowFrom'), uRowTo: regl.prop('rowTo'),
      uViewW: viewW, uViewH: viewH
    },
    count: V,
    primitive: 'triangles',
    depth: {enable: false}
  })

  // layout state: cells are drawn at mix(from, to, e). `from` is a layout's buffer, or
  // the blend buffer holding where the cells were when a morph was interrupted.
  var st = {fromBuf: yBuf[current], fromArr: Y[current], fromRow: ROW[current], to: current, e: 1}
  function render(){
    regl.clear({color: [1, 1, 1, 1], depth: 1})
    drawCells({yfrom: st.fromBuf, yto: yBuf[st.to], rowFrom: st.fromRow, rowTo: ROW[st.to], mix: st.e})
  }

  // ---- animated transition between layouts ----
  var DUR = 700, rafId = null
  function easeInOut(t){ return t < 0.5 ? 2*t*t : -1 + (4 - 2*t)*t }
  function setMode(mode){
    current = mode; window.__reglMode = mode
    if (mode === st.to && st.e === 1) return
    if (rafId){ cancelAnimationFrame(rafId); rafId = null }
    if (st.e < 1){
      // freeze the cells where they are drawn now; the next morph starts there
      var a = st.fromArr, b = Y[st.to], e = st.e
      for (var i = 0; i < V; i++) blendArr[i] = a[i] + (b[i] - a[i]) * e
      blendBuf.subdata(blendArr)
      st.fromRow = st.fromRow + (ROW[st.to] - st.fromRow) * e
      st.fromBuf = blendBuf; st.fromArr = blendArr
    } else {
      st.fromBuf = yBuf[st.to]; st.fromArr = Y[st.to]; st.fromRow = ROW[st.to]
    }
    st.to = mode; st.e = 0
    var t0 = performance.now()
    function frame(now){
      var p = Math.max(0, Math.min(1, (now - t0) / DUR))
      st.e = easeInOut(p)
      render()
      rafId = p < 1 ? requestAnimationFrame(frame) : null
    }
    rafId = requestAnimationFrame(frame)
  }

  // ================= COLOUR-BY: recompute aColor + re-upload =================
  function colourForCell(i){
    if (colorMode === 'reason') return REASON_RGB[cellReason[i]] || REASON_RGB.unknown
    if (cellPre[i]) return GREY_OG
    if (colorMode === 'tenure') return turbo(cellTen[i] / TEN_MAX)
    if (colorMode === 'start')  return turbo((cellEntry[i] - YEAR_MIN) / (YEAR_MAX - YEAR_MIN))
    if (colorMode === 'end')    return cellStill[i] ? PALE : turbo((cellExit[i] - YEAR_MIN) / (YEAR_MAX - YEAR_MIN))
    if (colorMode === 'max')    return turbo(cellMaxTen[i] / MAXTEN_MAX)
    // 'atdate': tenure of this company AT atDate (grey if not in the index then)
    var entry = cellEntry[i], exit = cellExit[i]
    if (atDate < entry || atDate > exit) return GREY_DIM
    return turbo((atDate - entry) / TEN_MAX)
  }
  function recolour(){
    for (var i = 0; i < nCells; i++){
      var col = colourForCell(i), base = i * 18  // 6 verts * 3 channels
      for (var k = 0; k < 6; k++){
        aColor[base + k*3 + 0] = col[0]
        aColor[base + k*3 + 1] = col[1]
        aColor[base + k*3 + 2] = col[2]
      }
    }
    colorBuf.subdata(aColor)
  }
  function setColorMode(mode){
    colorMode = mode
    window.__reglColor = mode
    var on = mode === 'atdate'
    dateG.st({display: on ? 'inline' : 'none'})
    canvasSel.st({cursor: on ? 'ew-resize' : null})
    if (on) positionDateLine()
    recolour(); drawLegend(); render()
  }

  // ---- colour legend (switches with the colour mode) ----
  function drawLegend(){
    legendSel.html('')
    if (colorMode === 'reason'){
      util.reasonLegendHtml(legendSel.append('div').st({paddingLeft: margin.left + 'px'}), util.legendKeys(data))
      return
    }
    var spec = {
      tenure: [0, TEN_MAX + '+ yrs', 'tenure that quarter'],
      start:  ['1962', String(Math.floor(YEAR_MAX)), 'joined'],
      end:    ['1962', String(Math.floor(YEAR_MAX)), 'left'],
      max:    [0, MAXTEN_MAX + ' yrs', 'total tenure'],
      atdate: [0, TEN_MAX + '+ yrs', 'tenure at the line']
    }[colorMode]
    var extras = [[util.GREY_OG, 'joined before 1962']]
    if (colorMode === 'end') extras.push([util.REASON_COLOR.still_in, 'still in'])
    if (colorMode === 'atdate') extras.push(['#ededed', 'not in the index then'])
    var legW = isMobile ? 130 : 200, steps = 50
    var lsvg = legendSel.append('svg').at({width: totalWidth, height: 30})
    var g = lsvg.append('g').translate([margin.left, 12])
    for (var s = 0; s < steps; s++){
      var f = s / (steps - 1)
      g.append('rect').at({x: f * legW, y: 0, width: legW / steps + 0.6, height: 9, fill: util.turboCss(f)})
    }
    g.append('text').text(spec[2]).at({x: 0, y: -3, fontSize: 10.5, fill: '#888'})
    g.append('text').text(spec[0]).at({x: 0, y: 20, fontSize: 10, fill: '#999'})
    g.append('text').text(spec[1]).at({x: legW, y: 20, fontSize: 10, fill: '#999', textAnchor: 'end'})
    // extra swatches after the ramp, wrapping onto a second line on phones
    var ex = legW + 16, ey = 0, maxX = W
    extras.forEach(function(e){
      var it = g.append('g')
      it.append('rect').at({width: 9, height: 9, fill: e[0], stroke: '#ccc', strokeWidth: 0.5})
      var w = 13 + it.append('text').text(e[1]).at({x: 13, y: 8.5, fontSize: 10.5, fill: '#888'}).node().getComputedTextLength()
      if (ex + w > maxX){ ex = legW + 16; ey += 15 }
      it.translate([ex, ey])
      ex += w + 14
    })
    lsvg.at({height: 36 + ey})
  }

  // ---- date-line handle (drag anywhere on the canvas to recolour live) ----
  // Driven off the canvas's own mouse events (the svg overlay is pointer-events:none),
  // so dragging never steals the hover tooltip's events. It runs from the first
  // sampled quarter to the as-of date.
  var tMin = data.firstT - 0.125, tMax = data.asOf
  var atDate = Math.max(tMin, Math.min(tMax, window.__reglAtDate || 2008))
  function positionDateLine(){
    var px = margin.left + x(atDate)
    dateG.select('line').at({x1: px, x2: px})
    dateLbl.at({x: px}).text(Math.floor(atDate))
  }
  function dateFromPx(mx){ return Math.max(tMin, Math.min(tMax, x.invert(mx - margin.left))) }
  var dragging = false
  function onDrag(mx){
    atDate = dateFromPx(mx); window.__reglAtDate = atDate
    positionDateLine(); recolour(); render()
  }
  canvasSel.on('mousedown.rgdate', function(){
    if (colorMode !== 'atdate') return
    dragging = true; util.hideTip(); onDrag(d3.mouse(this)[0]); d3.event.preventDefault()
  })
  d3.select(window)
    .on('mousemove.rgdate', function(){ if (dragging) onDrag(d3.mouse(canvas)[0]) })
    .on('mouseup.rgdate', function(){ dragging = false })
  // touch: a finger on the plot drags the line (and doesn't scroll the page) in this mode only
  canvasSel.on('touchstart.rgdate touchmove.rgdate', function(){
    if (colorMode !== 'atdate') return
    d3.event.preventDefault()
    util.hideTip(); onDrag(util.pointer(canvas)[0])
  })

  // ================= HOVER TOOLTIP =================
  // hit-test the cell painted under the cursor for the current layout, then show the
  // company's hover card from its span (util.parse)
  function findColumn(plotX){
    if (plotX < edges[0] || plotX >= edges[nQ]) return -1
    var lo = 0, hi = nQ - 1
    while (lo < hi){ var mid = (lo + hi + 1) >> 1; if (edges[mid] <= plotX) lo = mid; else hi = mid - 1 }
    return lo
  }
  var colRank = {}   // column -> {span key: stacked rank}, built the first time a column is hovered
  function rankIn(ci, key){
    var m = colRank[ci]
    if (!m){ m = colRank[ci] = {}; colMembers[ci].forEach(function(d, r){ m[d.key] = r }) }
    return m[key]
  }
  canvasSel.on('mousemove.rgtip touchstart.rgtip touchmove.rgtip', function(){
    if (dragging || (d3.event.type !== 'mousemove' && colorMode === 'atdate')) return
    var p = util.pixelPoint(canvas), plotX = p[0] - margin.left
    // the centre of the device-pixel row under the cursor
    var devY = Math.floor(p[1] * dpr) + 0.5
    if (plotX < 0 || plotX > W || devY < topPx || devY >= topPx + plotH) return util.hideTip()
    if (st.e < 1) return util.hideTip()   // mid-morph: nothing has settled under the cursor
    var ci = findColumn(plotX)
    if (ci < 0) return util.hideTip()
    var key = null
    if (current === 'stacked'){
      // rank r covers device rows [yStacked(r), yStacked(r) + rowH)
      var rank = Math.ceil(maxN * (1 - (devY - topPx) / plotH)) - 1
      var members = colMembers[ci]
      if (rank < 0 || rank >= members.length) return util.hideTip()
      key = members[rank].key
    } else {
      // rows are 1 device px tall but packed closer than that. Of the companies whose
      // row covers this device pixel AND that are in the index this quarter, the GPU
      // shows the one drawn last: the highest stacked rank in this column.
      var order = current === 'entry' ? entrySorted : exitSorted, rh = ROW[current], best = -1
      var lo = Math.max(0, Math.floor((devY - rh - topPx) * nCo / plotH))
      var hi = Math.min(nCo - 1, Math.ceil((devY - topPx) * nCo / plotH))
      for (var ri = lo; ri <= hi; ri++){
        var top = yCompany(ri)
        if (devY < top || devY >= top + rh) continue
        var rk = rankIn(ci, order[ri].key)
        if (rk != null && rk > best){ best = rk; key = order[ri].key }
      }
      if (key == null) return util.hideTip()
    }
    util.showTip(util.tipHtml(spanByKey[key], {atYear: years[ci], atQ: columns[ci].q}))
  }).on('mouseout.rgtip', util.hideTip)

  // ---- initial paint ----
  recolour(); drawLegend()
  if (colorMode === 'atdate'){
    dateG.st({display: 'inline'}); canvasSel.st({cursor: 'ew-resize'}); positionDateLine()
  }
  render()
}
