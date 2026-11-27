// Market cap of every member while it was in the index: one canvas line per stint
// (row.m.mcap from sp500-market.parquet: company market cap in USD, all share
// classes; the second share class of a company, mcap_once === false, is skipped).
// Log scale, $100M to $10T. Points more than 1.01 years apart are not joined:
// before the mid-1990s most values are year-end only, and some years have none.
// The strip above the plot shades each year by the share of member companies that
// have a value. Hover: the line nearest the cursor (within 6px), drawn in the svg,
// with the cap at that point and its peak. Colour: one colour or exit reason.
window.drawMcap = function(data){
  var sel = util.resetChart('.c-mcap .chart')
  if (!sel.node()) return
  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Market cap of every member while in the index')
  if (data.pending){ sel.append('div.sp-note').text('Loading…'); return }
  if (!data.hasMarket){ sel.append('div.sp-note').text('Market data did not load.'); return }

  function mode(){ return data.hasFacts && window.__mcapColor === 'reason' ? 'reason' : 'one' }
  if (data.hasFacts){
    head.append('span.sp-label').text('colour')
    util.buttons(head, [['one', 'one colour'], ['reason', 'exit reason']], mode, function(m){ window.__mcapColor = m; paint() })
  }
  var legend = sel.append('div.sp-legend')

  // ---- one polyline per stint: [t, mcap, q] at the member quarters with a value ----
  var GAP = 1.01
  var lines = []
  data.spans.forEach(function(s){
    var pts = []
    s.rows.forEach(function(d){ var m = d.m; if (m && m.mcap > 0 && m.mcap_once !== false) pts.push([d.t, m.mcap, d.q]) })
    if (!pts.length) return
    pts.sort(function(a, b){ return a[0] - b[0] })
    lines.push({s: s, pts: pts, peak: pts.reduce(function(a, b){ return b[1] > a[1] ? b : a })})
  })
  // exits on top of the current members in the reason colouring
  lines.sort(function(a, b){ return (b.s.stillIn ? 1 : 0) - (a.s.stillIn ? 1 : 0) })

  // ---- the share of member companies with a value, per calendar year ----
  var cover = d3.nestBy(data.rows.filter(function(d){ return !d.m || d.m.mcap_once !== false }), function(d){ return Math.floor(d.t) })
    .map(function(g){
      var all = {}, valued = {}
      g.forEach(function(d){ var k = d.id + '|' + d.entry_year; all[k] = 1; if (d.m && d.m.mcap > 0) valued[k] = 1 })
      var n = d3.keys(all).length, v = d3.keys(valued).length
      return {year: +g.key, n: n, v: v, share: n ? v / n : 0}
    })

  // ---- layout: canvas (panel, grid, lines) under an svg (strip, labels, highlight, hover) ----
  var isMobile = util.isMobile(sel), totalWidth = util.chartWidth(sel)
  // phones: 8px wider than the other time axes, for the '$100M' labels
  var margin = {top: 40, right: isMobile ? 14 : 24, bottom: 28, left: isMobile ? 44 : 50}
  var plot = sel.append('div.mc-plot')
  var canvas = plot.append('canvas').node()
  var c = d3.conventions({sel: plot, totalWidth: totalWidth, height: isMobile ? 260 : 360, margin: margin})
  var dpr = window.devicePixelRatio || 1
  var cw = c.width + margin.left + margin.right, ch = c.height + margin.top + margin.bottom
  d3.select(canvas).at({width: Math.round(cw * dpr), height: Math.round(ch * dpr)}).st({width: cw + 'px', height: ch + 'px'})
  var ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr); ctx.translate(margin.left, margin.top)

  c.x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, c.width])
  c.y = d3.scaleLog().domain([1e8, 1e13]).range([c.height, 0])
  var yTicks = [1e8, 1e9, 1e10, 1e11, 1e12, 1e13]
  var xTicks = c.x.ticks(isMobile ? 5 : 8)
  var yLabel = {1e8: '$100M', 1e9: '$1B', 1e10: '$10B', 1e11: '$100B', 1e12: '$1T', 1e13: '$10T'}
  c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8).tickFormat(d3.format('d'))
  c.yAxis = d3.axisLeft(c.y).tickValues(yTicks).tickFormat(function(v){ return yLabel[v] })
  // the svg keeps only the tick labels; the panel and the grid are painted under the lines
  util.ggAxes(c, {}).remove()
  if (isMobile) c.svg.selectAll('.y text').at({fontSize: 10})

  function lineColor(L, md){
    if (md === 'one') return '#1d3557'
    return util.REASON_COLOR[L.s.reason] || util.REASON_COLOR.unknown
  }
  function paint(){
    var md = mode()
    ctx.clearRect(-margin.left, -margin.top, cw, ch)
    ctx.fillStyle = '#EAECED'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.globalAlpha = 1
    ctx.beginPath()
    yTicks.forEach(function(v){ var y = Math.round(c.y(v)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(c.width, y) })
    xTicks.forEach(function(v){ var x = Math.round(c.x(v)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, c.height) })
    ctx.stroke()
    ctx.save()
    ctx.beginPath(); ctx.rect(0, 0, c.width, c.height); ctx.clip()
    ctx.lineWidth = 1; ctx.lineJoin = 'round'
    lines.forEach(function(L){
      var col = lineColor(L, md)
      ctx.globalAlpha = md === 'one' ? 0.2 : L.s.stillIn ? 0.9 : 0.6
      ctx.strokeStyle = col; ctx.fillStyle = col
      ctx.beginPath()
      var P = L.pts
      for (var i = 0; i < P.length; i++){
        var x = c.x(P[i][0]), y = c.y(P[i][1])
        if (i && P[i][0] - P[i - 1][0] <= GAP) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.stroke()
      // a value with no neighbour within a year would draw nothing: a dot instead
      for (i = 0; i < P.length; i++){
        var lone = !(i && P[i][0] - P[i - 1][0] <= GAP) && !(i < P.length - 1 && P[i + 1][0] - P[i][0] <= GAP)
        if (lone) ctx.fillRect(c.x(P[i][0]) - 1, c.y(P[i][1]) - 1, 2, 2)
      }
    })
    ctx.restore()
    ctx.globalAlpha = 1
    legend.html('')
    if (md === 'reason') util.reasonLegendHtml(legend, util.legendKeys(data))
  }

  // ---- coverage strip ----
  var stripG = c.svg.append('g').translate([0, -24])
  var shade = d3.interpolateRgb('#EAECED', '#1d3557')
  stripG.appendMany('rect', cover.filter(function(d){ return d.year >= util.X_DOMAIN[0] && d.year < util.X_DOMAIN[1] })).at({
    x: function(d){ return c.x(d.year) }, width: function(d){ return Math.max(1, c.x(d.year + 1) - c.x(d.year) - 0.5) },
    y: 0, height: 10, fill: function(d){ return shade(d.share) }
  }).call(util.hover, function(d){
    util.showTip('<div class="tt-tick">' + d.year + '</div><div class="tt-row"><b>' + Math.round(100 * d.share) + '%</b> of ' + d.n
      + ' member companies have a market cap here</div>')
  }, util.hideTip)
  stripG.append('text').text(isMobile ? 'share of members with a value, by year' : 'share of members with a market cap, by year (darker = more)')
    .at({y: -5, fontSize: 10.5, fill: '#888'})

  // ---- hover: the nearest line within 6px. Segments are bucketed by 8px columns ----
  var BIN = 8, bins = []
  function addSeg(L, x0, y0, x1, y1, p0, p1){
    var seg = {L: L, x0: x0, y0: y0, x1: x1, y1: y1, p0: p0, p1: p1}
    for (var b = Math.floor(Math.min(x0, x1) / BIN); b <= Math.floor(Math.max(x0, x1) / BIN); b++) (bins[b] = bins[b] || []).push(seg)
  }
  lines.forEach(function(L){
    var P = L.pts
    for (var i = 0; i < P.length; i++){
      var x = c.x(P[i][0]), y = c.y(P[i][1])
      if (i < P.length - 1 && P[i + 1][0] - P[i][0] <= GAP) addSeg(L, x, y, c.x(P[i + 1][0]), c.y(P[i + 1][1]), P[i], P[i + 1])
      else addSeg(L, x, y, x, y, P[i], P[i])
    }
  })
  function nearest(mx, my){
    var best = null, bestD = 36
    for (var b = Math.floor((mx - 6) / BIN); b <= Math.floor((mx + 6) / BIN); b++){
      ;(bins[b] || []).forEach(function(s){
        var dx = s.x1 - s.x0, dy = s.y1 - s.y0, l2 = dx * dx + dy * dy
        var u = l2 ? Math.max(0, Math.min(1, ((mx - s.x0) * dx + (my - s.y0) * dy) / l2)) : 0
        var ex = s.x0 + u * dx - mx, ey = s.y0 + u * dy - my, d2 = ex * ex + ey * ey
        if (d2 < bestD){ bestD = d2; best = {s: s, u: u} }
      })
    }
    return best
  }
  var hiG = c.svg.append('g').st({pointerEvents: 'none'})
  function pathFor(L){
    var P = L.pts, d = ''
    for (var i = 0; i < P.length; i++){
      d += (i && P[i][0] - P[i - 1][0] <= GAP ? 'L' : 'M') + c.x(P[i][0]).toFixed(1) + ',' + c.y(P[i][1]).toFixed(1)
      if (!(i && P[i][0] - P[i - 1][0] <= GAP) && !(i < P.length - 1 && P[i + 1][0] - P[i][0] <= GAP)) d += 'h0.01'
    }
    return d
  }
  var hiHalo = hiG.append('path').at({fill: 'none', stroke: '#fff', strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round'})
  var hiLine = hiG.append('path').at({fill: 'none', stroke: '#111', strokeWidth: 1.6, strokeLinejoin: 'round', strokeLinecap: 'round'})
  var hiDot = hiG.append('circle').at({r: 3.5, fill: '#111', stroke: '#fff', strokeWidth: 1.2}).st({display: 'none'})
  var hiL = null
  function clear(){ hiL = null; hiHalo.at({d: null}); hiLine.at({d: null}); hiDot.st({display: 'none'}); util.hideTip() }
  util.hover(c.svg.append('rect').at({width: c.width, height: c.height, fill: 'transparent'}), function(){
    var p = util.pointer(this), hit = nearest(p[0], p[1])
    if (!hit) return clear()
    var L = hit.s.L, pt = hit.u < 0.5 ? hit.s.p0 : hit.s.p1
    if (L !== hiL){ hiL = L; var d = pathFor(L); hiHalo.at({d: d}); hiLine.at({d: d}) }
    hiDot.at({cx: c.x(pt[0]), cy: c.y(pt[1])}).st({display: null})
    util.showTip(util.tipHtml(L.s, {atQ: pt[2], extra:
      '<div class="tt-row">market cap then <b>' + util.fmtUsd(pt[1]) + '</b></div>'
      + '<div class="tt-row">peak <b>' + util.fmtUsd(L.peak[1]) + '</b> in ' + L.peak[2].slice(0, 4) + '</div>'}))
  }, clear)

  paint()
}
