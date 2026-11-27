// Cohort lifespan distributions: group companies by the decade they ENTERED (or
// EXITED) the S&P 500 and show how long each lasted as a dot histogram per decade
// (one dot = one company-stint). Still-in companies are right-censored (their true
// lifespan is a lower bound) and drawn hollow; pre-1962 entrants are left-censored
// (counted from the 1962.5 data floor), flagged in the row label. Colour: lifespan
// (turbo) or exit reason.
// Bins are sized in pixels: each bin holds `cols` dot columns side by side and
// stacks upward, so no dot leaves its bin, and each row is as tall as its tallest
// bin. The x axis ends where the longest lifespan's bin ends.
window.drawCohorts = function(data){
  var sel = d3.select('.c-cohorts .chart').html('')
  if (!sel.node()) return
  function mode(){ return window.__cohortMode === 'exit' ? 'exit' : 'entry' }
  function colorMode(){ return data.hasFacts && window.__cohortColor === 'reason' ? 'reason' : 'life' }

  // ---- header + toggles (built once; a click redraws the plot) ----
  var head = sel.append('div.sp-head')
  var title = head.append('span.sp-title')
  util.buttons(head, [['entry', 'by entry decade'], ['exit', 'by exit decade']], mode,
    function(m){ window.__cohortMode = m; render() })
  if (data.hasFacts){
    head.append('span.sp-label').text('colour')
    util.buttons(head, [['life', 'lifespan'], ['reason', 'exit reason']], colorMode,
      function(m){ window.__cohortColor = m; render() })
  }
  var legend = sel.append('div.co-legend')
  var plot = sel.append('div.co-plot')

  // ---- per-stint lifespan = util's span.tenure (exit - entry; still in: to the as-of
  // date; pre-1962 OG: counted from the 1962.5 floor, i.e. a LOWER bound) ----
  var items = data.spans.map(function(s){ return Object.assign({}, s, {life: s.tenure}) })
  var lifeMax = d3.max(items, function(d){ return d.life })
  var DEC = d3.range(1960, Math.floor(data.asOf / 10) * 10 + 1, 10)
  var order = {}
  util.REASONS.concat(['not_a_real_exit', 'unknown', 'still_in']).forEach(function(k, i){ order[k] = i })

  function render(){
    var md = mode(), cm = colorMode()
    title.text(md === 'entry' ? 'How long companies lasted, by the decade they joined'
                              : 'How long companies lasted, by the decade they left')

    // rows. entry: pre-1962 (og) then the 1960s on; exit: the 1960s on, then "still in"
    var rows
    if (md === 'entry'){
      rows = [{key: 'og', label: 'before 1962', items: items.filter(function(d){ return d.og })}]
        .concat(DEC.map(function(dd){ return {key: dd, label: util.decLabel(dd),
          items: items.filter(function(d){ return !d.og && Math.floor(d.start / 10) * 10 === dd })} }))
    } else {
      rows = DEC.map(function(dd){ return {key: dd, label: util.decLabel(dd),
          items: items.filter(function(d){ return !d.stillIn && Math.floor(d.exit / 10) * 10 === dd })} })
        .concat([{key: 'in', label: 'still in', items: items.filter(function(d){ return d.stillIn })}])
    }
    rows = rows.filter(function(r){ return r.items.length })

    legend.html('')
    if (cm === 'reason') util.reasonLegendHtml(legend.append('div'), util.legendKeys(data), {hollowStillIn: true})
    else legend.append('div').html('<svg width="9" height="9"><circle cx="4.5" cy="4.5" r="3.5" fill="#fff" stroke="#9aa6b8"></circle></svg>'
      + 'still in the index &middot; pre-1962 lifespans counted from mid-1962 (lower bounds)')

    // ---- layout: the narrowest bin whose busiest stack fits in maxStack px ----
    var isMobile = util.isMobile(sel), totalWidth = util.chartWidth(sel)
    var margin = {top: 4, right: isMobile ? 10 : 20, bottom: 38, left: isMobile ? 76 : 92}
    var W = totalWidth - margin.left - margin.right
    var dotR = isMobile ? 1.5 : 2.1, gap = 2 * dotR + (isMobile ? 0.4 : 0.6)
    var maxStack = isMobile ? 90 : 66
    var lay
    ;[1.6, 2, 2.5, 3.2, 4, 5].some(function(bw){
      var xMax = Math.ceil(lifeMax / bw + 1e-9) * bw          // the longest lifespan's bin ends on the axis
      var binPx = W * bw / xMax, cols = Math.max(1, Math.floor(binPx / gap)), lev = 0
      rows.forEach(function(row){
        var n = {}
        row.items.forEach(function(d){ var b = Math.floor(d.life / bw); n[b] = (n[b] || 0) + 1 })
        d3.values(n).forEach(function(v){ lev = Math.max(lev, Math.ceil(v / cols)) })
      })
      lay = {bw: bw, xMax: xMax, binPx: binPx, cols: cols, lev: lev}
      return lev * gap <= maxStack
    })
    var colW = lay.binPx / lay.cols

    // stack each row's bins (by lifespan, or by reason then lifespan so colours group)
    var y0 = 0
    rows.forEach(function(row){
      var sorted = row.items.slice().sort(cm === 'reason'
        ? function(a, b){ return order[a.reason] - order[b.reason] || a.life - b.life }
        : function(a, b){ return a.life - b.life })
      row.bins = d3.nestBy(sorted, function(d){ return Math.floor(d.life / lay.bw) })
      var lev = d3.max(row.bins, function(b){ return Math.ceil(b.length / lay.cols) })
      row.top = y0
      row.h = Math.max(isMobile ? 36 : 40, lev * gap + 26)
      row.base = y0 + row.h - 12
      y0 += row.h
    })

    plot.html('').attr('style', null)
    var c = d3.conventions({sel: plot, totalWidth: totalWidth, height: y0, margin: margin})
    c.x = d3.scaleLinear().domain([0, lay.xMax]).range([0, c.width])
    var xTicks = c.x.ticks(isMobile ? 6 : 10)
    c.xAxis = d3.axisBottom(c.x).tickValues(xTicks).tickFormat(function(d){ return d })
    util.ggAxes(c, {xTicks: xTicks, noY: true})
    var lifeColor = d3.scaleLinear().domain([0, lay.xMax]).range([0, 1])

    rows.forEach(function(row){
      row.bins.forEach(function(bin){
        var bx = c.x(+bin.key * lay.bw)
        bin.forEach(function(d, i){
          d._x = bx + (i % lay.cols + 0.5) * colW
          d._y = row.base - Math.floor(i / lay.cols) * gap
        })
      })
      // row label + n
      c.svg.append('text.co-row-label').text(row.label)
        .at({x: -10, y: row.base - 1, textAnchor: 'end', fontSize: isMobile ? 11 : 12, fontWeight: 600, fill: '#444'})
      c.svg.append('text.co-row-n').text(row.items.length)
        .at({x: -10, y: row.base + 12, textAnchor: 'end', fontSize: 9.5, fill: '#aaa'})

      // median lifespan tick (dashed where the row holds censored lifespans: a lower bound)
      var med = d3.median(row.items, function(d){ return d.life })
      var censored = row.items.some(function(d){ return d.stillIn || d.og })
      c.svg.append('line').at({x1: c.x(med), x2: c.x(med), y1: row.base + 4, y2: row.top + 14,
        stroke: '#1d3557', strokeWidth: 1, opacity: 0.5, strokeDasharray: censored ? '2 2' : null})
      c.svg.append('text').text('med ' + med.toFixed(0))
        .at({x: c.x(med) + 3, y: row.top + 11, fontSize: 9, fill: '#1d3557', opacity: 0.7})

      // dots
      c.svg.appendMany('circle.co-dot', row.items)
        .at({cx: function(d){ return d._x }, cy: function(d){ return d._y }, r: dotR,
          fill: function(d){ return d.stillIn ? '#fff' : cm === 'reason' ? util.REASON_COLOR[d.reason] : util.turboCss(lifeColor(d.life)) },
          stroke: function(d){ return d.stillIn ? '#9aa6b8' : 'none' },
          strokeWidth: function(d){ return d.stillIn ? 1 : 0 }})
        .on('mousemove touchstart.tip', function(d){ util.showTip(util.tipHtml(d)) })
        .on('mouseout', util.hideTip)
    })

    c.svg.append('text').text('years lasted in the index →')
      .at({x: 0, y: c.height + 30, fontSize: 10.5, fill: '#999'})
  }
  render()
}
