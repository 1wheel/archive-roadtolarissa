// chart 1: every stock's total return, rebased to 0% on the hovered (or held) day.
// Log y axis, so rebasing a line is a vertical shift: each path is built once in (x px, log10 value)
// units and only its transform changes on hover.
function drawLines(sel, w){
  sel.html('')
  var n = S.n, dates = S.dates, isPhone = w < 600
  var m = {left: 44, right: isPhone ? 86 : 118, top: 16, bottom: 24}
  var width = w - m.left - m.right, height = isPhone ? 360 : 470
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

  svg.append('rect').at({width, height, fill: '#EAECED'})
  var yAxisG = svg.append('g.axis')
  var xAxisG = svg.append('g.axis.x').translate([0, height])
    .call(d3.axisBottom(x).ticks(isPhone ? 4 : 7).tickSize(0).tickPadding(6))
  xAxisG.selectAll('.tick').append('path').at({d: 'M0,0V' + -height, stroke: '#fff'})
  xAxisG.select('.domain').remove()

  svg.append('clipPath#lines-clip').append('rect').at({width, height})
  var lineG = svg.append('g').at({'clip-path': 'url(#lines-clip)'})
  var order = S.all.slice().sort((a, b) => (a.isSp ? 2 : a.color != OTHER ? 1 : 0) - (b.isSp ? 2 : b.color != OTHER ? 1 : 0))
  var paths = lineG.appendMany('path', order).at({
    d: d => d.d, fill: 'none', stroke: d => d.color,
    strokeWidth: d => d.isSp ? 2 : d.color == OTHER ? 1 : 1.5, 'vector-effect': 'non-scaling-stroke'
  })
  var preShade = svg.append('rect').at({height, fill: '#fff', opacity: .55, 'pointer-events': 'none'})
  var baseLine = svg.append('path').at({stroke: '#000', strokeWidth: 1, 'pointer-events': 'none'})
  var sellLine = svg.append('path').at({stroke: '#000', strokeWidth: 1, strokeDasharray: '3 3', 'pointer-events': 'none'})
  var baseText = svg.append('text.label').at({y: -5, textAnchor: 'middle'})
  var labelG = svg.append('g')

  var state = {base: 0, pinned: false, sell: null}
  var y, lbs

  function update(){
    var b = state.base
    lbs = S.all.map(s => s.L[Math.max(b, s.first)])
    var lo = 0, hi = 0
    S.all.forEach((s, i) => {
      var j = Math.max(b, s.first)
      lo = Math.min(lo, s.sufMin[j] - lbs[i]); hi = Math.max(hi, s.sufMax[j] - lbs[i])
    })
    var pad = (hi - lo)*.04
    y = d3.scaleLog().domain([Math.pow(10, lo - pad), Math.pow(10, hi + pad)]).range([height, 0])
    var y0 = y(1), sy = y(10) - y(1)
    paths.at({transform: s => 'translate(0,' + (y0 - sy*lbs[s.isSp ? S.all.length - 1 : s.idx]) + ') scale(1,' + sy + ')'})

    // y ticks: 1-2-5 steps (or denser/sparser to land on ~5-7 ticks), labelled as % change
    var cands = [[1, 1.5, 2, 3, 5, 7.5], [1, 2, 5], [1, 3], [1]]
    var ticks
    for (var c of cands){
      ticks = []
      for (var k = -3; k <= 3; k++) c.forEach(v => { var t = v*Math.pow(10, k); if (t >= y.domain()[0] && t <= y.domain()[1]) ticks.push(t) })
      if (ticks.length <= (isPhone ? 6 : 8)) break
    }
    yAxisG.selectAll('*').remove()
    yAxisG.appendMany('g', ticks).translate(d => [0, y(d)]).each(function(d){
      var g = d3.select(this)
      g.append('path').at({d: 'M0,0H' + width, stroke: '#fff', strokeWidth: d == 1 ? 2 : 1})
      g.append('text').at({x: -6, dy: '.33em', textAnchor: 'end'}).text(fmtPct(d - 1))
    })

    var bx = xs[b]
    preShade.at({width: bx})
    baseLine.at({d: 'M' + bx + ',0V' + height})
    baseText.at({x: Math.max(30, Math.min(width - 30, bx))}).text(fmtDay(dates[b]))
    sellLine.at({d: state.sell == null ? '' : 'M' + xs[state.sell] + ',0V' + height})
    d3.select('.base-date').text(fmtDay(dates[b]) + (state.pinned ? ' (held, click to let go)' : ''))

    // end labels: coloured lines, the S&P and the highlighted one are all labelled and pushed apart;
    // grey lines get a label only where one fits
    var hl = S.hl
    var items = S.all.map((s, i) => ({s, y: y(Math.pow(10, s.L[n - 1] - lbs[i])), r: s.L[n - 1] - lbs[i]}))
    var must = items.filter(d => d.s == hl || d.s.isSp || d.s.color != OTHER).sort((a, b) => a.y - b.y)
    must.forEach((d, i) => d.ly = i ? Math.max(d.y, must[i - 1].ly + 11) : d.y)
    var over = must.length ? must[must.length - 1].ly - (height + 4) : 0
    for (var i = must.length - 1; i >= 0 && over > 0; i--){
      must[i].ly -= over
      over = i ? must[i - 1].ly - (must[i].ly - 11) : 0
    }
    var placed = must.slice()
    items.filter(d => must.indexOf(d) < 0).sort((a, b) => b.r - a.r).forEach(d => {
      if (!placed.some(p => Math.abs(p.ly - d.y) < 11)){ d.ly = d.y; placed.push(d) }
    })
    labelG.selectAll('*').remove()
    labelG.appendMany('text.label', placed).at({x: width + 4, y: d => d.ly, dy: '.33em', fill: d => d.s.color == OTHER ? '#777' : d.s.isSp ? '#000' : d.s.color})
      .st({fontWeight: d => d.s.isSp || d.s == hl ? 700 : 400})
      .text(d => (isPhone && !d.s.isSp ? d.s.t : d.s.name) + ' ' + fmtPct(Math.pow(10, d.r) - 1))
      .on('mouseover', d => S.highlight(d.s)).on('mouseout', () => S.highlight(null))
    styleHl()
  }

  function styleHl(){
    var hl = S.hl
    paths.at({opacity: d => !hl || d == hl ? 1 : .18, strokeWidth: d => d == hl ? 3 : d.isSp ? 2 : d.color == OTHER ? 1 : 1.5})
    if (hl) paths.filter(d => d == hl).raise()
  }
  S.listeners.push(update)

  // pointer: hover moves the baseline; click holds it; with a held baseline, hover reads a line
  var overlay = svg.append('rect').at({width, height, fill: 'rgba(0,0,0,0)'}).lower()
  overlay.raise()
  labelG.raise()
  function idxAt(px){ return Math.max(0, Math.min(n - 1, d3.bisectLeft(xs, px))) }
  overlay
    .on('pointermove', function(){
      var ev = d3.event, p = d3.mouse(this), i = idxAt(p[0])
      if (ev.pointerType == 'touch' || !state.pinned){
        state.base = i; S.hideTip(); update(); return
      }
      // held: nearest line at this x
      var best = null, bd = 18
      S.all.forEach((s, k) => {
        if (isNaN(s.L[i]) || i < state.base && s.first > state.base) return
        var yy = y(Math.pow(10, s.L[i] - lbs[k]))
        if (Math.abs(yy - p[1]) < bd){ bd = Math.abs(yy - p[1]); best = s }
      })
      S.highlight(best)
      if (best){
        var j = Math.max(state.base, best.first)
        var r = best.v[i]/best.v[j] - 1
        S.showTip('<div class="t-head">' + fmtDay(dates[j]) + ' to ' + fmtDay(dates[i]) + '</div><b>' + best.name + '</b><span class="num">' + fmtPct(r) + '</span>', ev)
      } else S.hideTip()
    })
    .on('pointerdown', function(){
      var ev = d3.event, i = idxAt(d3.mouse(this)[0])
      if (ev.pointerType == 'touch'){ state.pinned = true; state.base = i; update(); return }
      state.pinned = !state.pinned
      state.base = i
      S.highlight(null); S.hideTip(); update()
    })
    .on('pointerleave', () => {
      if (d3.event.pointerType == 'touch') return
      if (!state.pinned) state.base = 0
      S.hideTip(); S.highlight(null); update()
    })

  // the grid drives this chart while a cell is hovered
  S.setWindow = function(buy, sell){
    if (buy == null){
      state.sell = null
      if (!state.pinned) state.base = 0
      else state.base = state.heldBase
    } else {
      if (state.heldBase == null || state.sell == null) state.heldBase = state.base
      state.base = buy; state.sell = sell
    }
    update()
  }
  update()
}
