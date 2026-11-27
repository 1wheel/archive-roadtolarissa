// Canvas heatmap of S&P 500 membership: x = quarter, y = rank (newest at the
// bottom). Colour toggles between AGE (turbo), DECADE JOINED and EXIT REASON (how
// the company eventually left). Grey = undatable pre-1962 OG members, forced to the
// top of every column. Hover boxes one company's cell (keyed by UNIQUE id) in every
// quarter it appears, in magenta. Tickers are reused over time (old vs modern
// ADM/TXT) so we group/trace/hit-test by d.id, NEVER d.ticker. Re-runnable on resize.
window.drawHeatmap = function(data){
  var sel = d3.select('.c-heatmap .chart').html('')
  if (!sel.node()) return
  var isMobile = util.isMobile(sel)
  var modes = [['age', 'age'], ['decade', 'decade joined']]
  if (data.hasFacts) modes.push(['reason', 'exit reason'])
  function mode(){ var m = window.__heatMode; return modes.some(function(d){ return d[0] === m }) ? m : 'age' }

  // ---- header + toggle (built once per draw; a click repaints the cells + legend) ----
  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Members stacked by tenure')
  util.buttons(head, modes, mode, function(m){ window.__heatMode = m; paint() })
  var keyRow = sel.append('div.sp-legend')

  // ---- per-column member objects + trace index ----
  // Each column row carries the UNIQUE id (for tracing) plus the span key for the
  // tooltip. og/ten come from util.parse so every chart agrees on tenure.
  var columns = data.columns.map(function(col, ci){
    var m = col.map(function(row){
      var key = row.id + '|' + row.entry_year, span = data.spanByKey[key]
      return {id: row.id, key: key, entry: row.entry_year, exit: row.exit_year, isPre: row.og, ten: row.ten,
        reason: span ? span.reason : 'unknown'}
    })
    return {q: col.q, year: col.t, idx: ci, m: m, n: m.length}
  })

  // trace by UNIQUE id (NOT ticker — tickers are reused across distinct companies,
  // so a ticker index would highlight the wrong firm's cells).
  var idRows = {}
  columns.forEach(function(col){
    // grey OG on top, then tenure ascending, then exit_year ascending. The exit
    // secondary is a STABLE tie-break so neighbours don't churn quarter-to-quarter.
    col.m.sort(function(a, b){
      if (a.isPre !== b.isPre) return a.isPre ? 1 : -1   // grey OG on top
      return (a.ten - b.ten) || (a.exit - b.exit)        // young bottom -> old top
    })
    col.m.forEach(function(d, r){
      (idRows[d.id] || (idRows[d.id] = [])).push({ci: col.idx, r: r})
    })
  })

  // ---- layout ----
  var totalWidth = util.chartWidth(sel)
  var margin = isMobile ? {top: 30, right: 14, bottom: 44, left: 36} : {top: 38, right: 24, bottom: 48, left: 50}
  var maxN = d3.max(columns, function(d){ return d.n })

  // canvas (the cells) + svg on top (legend, axes, hover). H = maxN so each company
  // is exactly 1px tall; the canvas is sized for devicePixelRatio so it's crisp.
  var plotSel = sel.append('div.hm-plot')
  var W = totalWidth - margin.left - margin.right
  var H = maxN
  var ratio = window.devicePixelRatio || 1
  var totalH = H + margin.top + margin.bottom
  var cvW = W + margin.left + margin.right

  var years = columns.map(function(d){ return d.year })
  var x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, W])   // shared domain: years line up across charts

  var canvas = plotSel.append('canvas')
    .at({width: cvW * ratio, height: totalH * ratio})
    .st({width: cvW + 'px', height: totalH + 'px'}).node()
  var ctx = canvas.getContext('2d')
  ctx.scale(ratio, ratio); ctx.translate(margin.left, margin.top)

  var svg = plotSel.append('svg')
    .at({width: cvW, height: totalH})
    .append('g').translate([margin.left, margin.top])

  // ---- colour scales ----
  var AGE_MAX = 45
  var ageScale = d3.scaleLinear().domain([0, AGE_MAX]).range([0, 1]).clamp(true)
  var GREY_OG = util.GREY_OG
  var turbo = util.turboCss
  var decades = [1960, 1970, 1980, 1990, 2000, 2010, 2020]
  var decadeColor = {1960:'#1d3557', 1970:'#2a6f97', 1980:'#2a9d8f', 1990:'#8ab17d', 2000:'#e9c46a', 2010:'#f4a261', 2020:'#e76f51'}
  function decOf(ey){ return Math.max(1960, Math.min(2020, Math.floor(ey / 10) * 10)) }
  function colorFor(m, md){
    if (md === 'reason') return util.REASON_COLOR[m.reason] || util.REASON_COLOR.unknown
    if (m.isPre) return GREY_OG
    return md === 'age' ? turbo(ageScale(m.ten)) : decadeColor[decOf(m.entry)]
  }

  // ---- cells ----
  // column edges halfway between samples, snapped to DEVICE pixels, so quarters come
  // out 6 or 7 device px wide at dpr 2 rather than 3 or 4 whole CSS px
  var nC = columns.length
  var colEdges = new Array(nC + 1)
  colEdges[0] = x(years[0]) - (x(years[1]) - x(years[0])) / 2
  for (var i = 1; i < nC; i++) colEdges[i] = (x(years[i-1]) + x(years[i])) / 2
  colEdges[nC] = x(years[nC-1]) + (x(years[nC-1]) - x(years[nC-2])) / 2
  colEdges = colEdges.map(function(v){ return Math.round(v * ratio) / ratio })
  function cellX(ci){ var x0 = colEdges[ci]; return {x0: x0, w: Math.max(1 / ratio, colEdges[ci+1] - x0)} }
  // rank r fills the 1px row [H-r-1, H-r): rank 0 (newest) on the bottom edge

  var legG = svg.append('g.hm-legend')
  function paint(){
    var md = mode()
    ctx.clearRect(-margin.left, -margin.top, cvW, totalH)
    columns.forEach(function(col, ci){
      var gx = cellX(ci)
      for (var r = 0; r < col.n; r++){ ctx.fillStyle = colorFor(col.m[r], md); ctx.fillRect(gx.x0, H - r - 1, gx.w, 1) }
    })
    drawLegend(md)
  }

  // ---- axes + labels ----
  // Adam's ggplot style: no heavy domain line, small grey ticks + labels. Styles
  // inline so they override style.css.
  var xTickYears = []; for (var yy = 1970; yy <= 2020; yy += 10) xTickYears.push(yy)
  var xAxisG = svg.append('g.hm-axis').translate([0, H])
  xAxisG.appendMany('g.hm-x-tick', xTickYears)
    .translate(function(d){ return [x(d), 0] })
    .each(function(d){
      var g = d3.select(this)
      g.append('line')
        .at({y1: 0, y2: 6})
        .st({display: 'inline', stroke: '#d8d8d8', strokeWidth: 1})
      g.append('text.hm-x-label').text(d)
        .at({y: 18, textAnchor: 'middle'})
        .st({fontSize: '11px', fill: '#8a8a8a'})
    })
  svg.append('text.hm-y-title').text('↑ longer-tenured  ·  newer ↓')
    .at({textAnchor: 'middle', transform: 'rotate(-90)'}).attr('x', -H / 2).attr('y', -margin.left + 12)

  // ---- legend (switches with mode; exit reasons get an html row that wraps) ----
  function drawLegend(md){
    legG.html('')
    keyRow.html('').st({display: md === 'reason' ? null : 'none'})
    if (md === 'reason'){ util.reasonLegendHtml(keyRow, util.legendKeys(data)); return }
    if (md === 'age'){
      var legW = isMobile ? 150 : 210, legX = W - legW, legH = 9, steps = 60
      legG.translate([legX, -margin.top + 14])
      for (var s2 = 0; s2 < steps; s2++){ var f = s2/(steps-1); legG.append('rect').at({x: f*legW, y: 0, width: legW/steps+0.6, height: legH, fill: turbo(ageScale(f*AGE_MAX))}) }
      legG.append('text.hm-legend-title').text('age in index').at({x: legW, y: -5, textAnchor: 'end'})
      // the grey swatch, labelled as in the decade legend, left of the ramp
      var ogW = legG.append('text.hm-legend-tick').text('before 1962').at({x: -12, y: 8, textAnchor: 'end'}).node().getComputedTextLength()
      legG.append('rect').at({x: -12 - ogW - 12, y: 0, width: legH, height: legH, fill: GREY_OG})
      ;[[0,'0 yr'],[15,'15'],[30,'30'],[45,'45+']].forEach(function(d){ var ff = d[0]/AGE_MAX, a = d[0]===0?'start':(d[0]>=AGE_MAX?'end':'middle'); legG.append('text.hm-legend-tick').text(d[1]).at({x: ff*legW, y: legH+11, textAnchor: a}) })
    } else {
      // swatches laid out by their measured label widths, right-aligned to the plot
      var items = [['before 1962', GREY_OG]].concat(decades.map(function(d){ return [util.decLabel(d), decadeColor[d]] }))
      var pad = isMobile ? 8 : 14, lx = 0
      items.forEach(function(it){
        var g = legG.append('g').translate([lx, 0])
        g.append('rect').at({width: 9, height: 9, fill: it[1]})
        lx += 12 + g.append('text.hm-legend-tick').text(it[0]).at({x: 12, y: 8}).node().getComputedTextLength() + pad
      })
      var lw = lx - pad
      legG.translate([W - lw, -margin.top + 14])
      legG.append('text.hm-legend-title').text('decade joined').at({x: lw, y: -5, textAnchor: 'end'})
    }
  }

  // ================= HOVER: magenta boxes on every quarter of one company =================
  // drawn in the svg (not a second full-size canvas): white halos first, then the boxes
  var hiG = svg.append('g').st({pointerEvents: 'none'})
  var hiHalo = hiG.append('path').at({fill: '#fff'}), hiBox = hiG.append('path').at({fill: '#f0f'})
  var hiId = null
  function clearHi(){ if (hiId === null) return; hiId = null; hiHalo.at({d: null}); hiBox.at({d: null}) }
  function drawHi(id){
    if (id === hiId) return
    hiId = id
    var BOX = 4, halo = '', box = ''
    ;(idRows[id] || []).forEach(function(p){
      var gx = cellX(p.ci)
      var x0 = Math.round(gx.x0 + gx.w / 2 - BOX / 2), y0 = Math.round(H - p.r - 0.5 - BOX / 2)
      halo += 'M' + (x0 - 1) + ',' + (y0 - 1) + 'h' + (BOX + 2) + 'v' + (BOX + 2) + 'h' + -(BOX + 2) + 'Z'
      box += 'M' + x0 + ',' + y0 + 'h' + BOX + 'v' + BOX + 'h' + -BOX + 'Z'
    })
    hiHalo.at({d: halo}); hiBox.at({d: box})
  }

  var hit = svg.append('rect').at({width: W, height: H, fill: 'none', 'pointer-events': 'all'})
  // the column whose (device-snapped) edges contain px; -1 outside the data
  function findColumn(px){
    if (px < colEdges[0] || px >= colEdges[nC]) return -1
    var lo = 0, hi = nC - 1
    while (lo < hi){ var mid = (lo + hi + 1) >> 1; if (colEdges[mid] <= px) lo = mid; else hi = mid - 1 }
    return lo
  }
  function hideTip(){ util.hideTip(); clearHi() }
  util.hover(hit, function(){
      // the centre of the pixel under the cursor, against where the canvas is painted
      var p = util.pixelPoint(canvas), px = p[0] - margin.left, py = p[1] - margin.top
      if (px < 0 || px > W || py < 0 || py >= H) return hideTip()
      var ci = findColumn(px)
      if (ci < 0) return hideTip()
      var col = columns[ci]
      var r = H - 1 - Math.floor(py)
      if (r < 0 || r >= col.n) return hideTip()
      var m = col.m[r]
      drawHi(m.id)
      util.showTip(util.tipHtml(data.spanByKey[m.key], {atYear: col.year, atQ: col.q}))
    }, hideTip)

  paint()
}
