// Canvas Marey of S&P 500 membership spans.
// Two stacked panels share one year axis; each company is a 1px hairline from its
// entry date (the 1962.5 floor for OG members) to its exit date (the as-of date if
// still in). Panel A sorted by entry, panel B by exit. Colour by total tenure
// (turbo; grey if OG) or by exit reason.
window.drawMarey = function(data){
  var sel = d3.select('.c-marey .chart').html('')
  if (!sel.node()) return
  var isMobile = util.isMobile(sel)
  var modes = [['tenure', 'tenure']]
  if (data.hasFacts) modes.push(['reason', 'exit reason'])
  function mode(){ var m = window.__mareyColor; return modes.some(function(d){ return d[0] === m }) ? m : 'tenure' }

  // ---- spans (start / end / tenure / stillIn defined once in util.parse) ----
  // group/trace/hit-test by d.id (UNIQUE) — tickers are reused over time.
  var spans = data.spans
  function startKey(d){ return d.og ? -1 : d.start }
  var byEntry = spans.slice().sort(function(a, b){ return startKey(a) - startKey(b) || a.end - b.end })
  var byExit = spans.slice().sort(function(a, b){ return a.end - b.end || startKey(a) - startKey(b) })

  var turbo = util.turboCss
  var totalWidth = util.chartWidth(sel)
  // left margin + x domain shared with the other time-axis charts so years line up
  var margin = {top: 22, right: 24, bottom: 28, left: isMobile ? 36 : 50}
  var W = totalWidth - margin.left - margin.right
  var x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, W])
  var ratio = window.devicePixelRatio || 1
  function snap(v){ return Math.round(v * ratio) / ratio }

  // colour: tenure ramp, capped so 45+yr reads deepest. OG = grey.
  var TEN_MAX = 45
  var tenScale = d3.scaleLinear().domain([0, TEN_MAX]).range([0, 1]).clamp(true)
  var GREY_OG = util.GREY_OG
  function colorFor(d, md){
    if (md === 'reason') return util.REASON_COLOR[d.reason] || util.REASON_COLOR.unknown
    return d.og ? GREY_OG : turbo(tenScale(d.tenure))
  }

  var xTickYears = []
  for (var yy = 1970; yy <= 2020; yy += 10) xTickYears.push(yy)

  // ---- header: subtitle + colour toggle (built once; a click repaints both panels) ----
  var head = sel.append('div.sp-head')
  head.append('span.marey-sub').text('Each hairline is one membership span')
  if (modes.length > 1){
    head.append('span.sp-label').text('colour')
    util.buttons(head, modes, mode, function(m){ window.__mareyColor = m; repaint() })
  }

  var painters = []
  function buildPanel(opts){
    var rows = opts.rows, n = rows.length
    var H = n            // exactly 1px per company (no sub-pixel overlap)
    var plotSel = sel.append('div.plot')
    var totalH = H + margin.top + margin.bottom
    var cvW = W + margin.left + margin.right

    // --- base canvas: one solid 1px row per membership stint ---
    var canvas = plotSel.append('canvas')
      .at({width: cvW * ratio, height: totalH * ratio})
      .st({width: cvW + 'px', height: totalH + 'px'}).node()
    var ctx = canvas.getContext('2d')
    ctx.scale(ratio, ratio)
    ctx.translate(margin.left, margin.top)
    painters.push(function(md){
      ctx.clearRect(-margin.left, -margin.top, cvW, totalH)
      rows.forEach(function(d, i){
        var x0 = snap(x(d.start)), x1 = snap(x(d.end))
        ctx.fillStyle = colorFor(d, md)
        ctx.fillRect(x0, i, Math.max(x1 - x0, 1), 1)
      })
    })

    // --- svg overlay (axis + label + highlight + hover) ---
    var svg = plotSel.append('svg')
      .at({width: cvW, height: totalH})
      .append('g').translate([margin.left, margin.top])

    var xAxisG = svg.append('g.axis').translate([0, H])
    xAxisG.appendMany('g.x-tick', xTickYears)
      .translate(function(d){ return [x(d), 0] })
      .each(function(d){
        var g = d3.select(this)
        g.append('line').at({y1: 0, y2: 6, stroke: '#bbb'})
        g.append('text.x-label').text(d).at({y: 18, textAnchor: 'middle'})
      })

    // one neutral hand-placed label per panel, in the top margin (not over the first rows)
    svg.append('text.panel-label')
      .text(opts.label)
      .at({x: 0, y: -8})

    // the hovered stint, drawn in the svg (no second full-size canvas)
    var hiLine = svg.append('line').at({stroke: '#111', strokeWidth: 3}).st({display: 'none', pointerEvents: 'none'})
    var hit = svg.append('rect')
      .at({width: W, height: H, fill: 'none', 'pointer-events': 'all'})
    function hideTip(){ util.hideTip(); hiLine.st({display: 'none'}) }
    util.hover(hit, function(){
        // the centre of the pixel under the cursor, against where the canvas is painted
        var p = util.pixelPoint(canvas), px = p[0] - margin.left, py = p[1] - margin.top
        var i = Math.floor(py)
        if (px < 0 || px > W || i < 0 || i >= n) return hideTip()
        var d = rows[i]
        // only on (or within 4px of) the hairline in that row
        if (px < x(d.start) - 4 || px > x(d.end) + 4) return hideTip()
        hiLine.at({x1: x(d.start), x2: Math.max(x(d.end), x(d.start) + 1), y1: i + 0.5, y2: i + 0.5}).st({display: null})
        util.showTip(util.tipHtml(d))
      }, hideTip)
  }

  buildPanel({rows: byEntry, label: 'sorted by entry'})
  buildPanel({rows: byExit, label: 'sorted by exit'})

  // ---- legend (switches with the colour mode) ----
  var legSel = sel.append('div.plot').st({marginTop: '8px'})
  function repaint(){
    var md = mode()
    painters.forEach(function(p){ p(md) })
    legSel.html('')
    if (md === 'reason'){
      util.reasonLegendHtml(legSel.append('div').st({paddingLeft: margin.left + 'px'}), util.legendKeys(data))
      return
    }
    var legW = isMobile ? 180 : 240, legH = 9
    var lsvg = legSel.append('svg').at({width: totalWidth, height: 34})
      .append('g').translate([margin.left, 8])
    var steps = 60
    for (var s = 0; s < steps; s++){
      var f = s / (steps - 1)
      lsvg.append('rect').at({x: f * legW, y: 0, width: legW / steps + 0.6, height: legH, fill: turbo(f)})
    }
    lsvg.append('rect').at({x: legW + 16, y: 0, width: legH, height: legH, fill: GREY_OG})
    lsvg.append('text.legend-tick').text('joined before 1962').at({x: legW + 30, y: legH})
    lsvg.append('text.legend-title').text('years in the index').at({x: 0, y: -1})
    ;[[0, '0'], [22, '22'], [45, '45+ yrs']].forEach(function(d){
      var f = d[0] / TEN_MAX
      var anchor = d[0] === 0 ? 'start' : (d[0] >= TEN_MAX ? 'end' : 'middle')
      lsvg.append('text.legend-tick').text(d[1]).at({x: f * legW, y: legH + 12, textAnchor: anchor})
    })
  }
  repaint()
}
