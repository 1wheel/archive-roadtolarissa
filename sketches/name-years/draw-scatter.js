// one dot per name + sex: x total births (log), y share (log) born in
// kind 'kl' is different: x share born in the peak decade, y how far the last digits are from all births (KL, bits), size total, color top digit
// kind 'digit': years ending in the name's top final digit, 'year': its peak year
window.drawScatter = function(kind){
  var isDigit = kind == 'digit', isKl = kind == 'kl'
  var sel = d3.select('.chart.' + kind)
  sel.selectAll('svg, canvas').remove()

  var isPhone = innerWidth <= 900
  var totalW = sel.node().offsetWidth
  var panelH = 176
  var m = {left: 40, right: isPhone ? 8 : 14, top: isPhone ? panelH + 30 : 22, bottom: 40}
  var width = totalW - m.left - m.right
  var height = sel.node().offsetHeight - m.top - m.bottom

  var x = isKl ? d3.scaleLinear().domain([.06, 1.04]).range([0, width]) : d3.scaleLog().domain([280, 6.5e6]).range([0, width])
  var y = d3.scaleLog().domain(isKl ? [.00004, 5.5] : isDigit ? [.097, 1.1] : [.0112, 1.22]).range([height, 0])

  var svg = sel.insert('svg', '.panel').at({width: totalW, height: height + m.top + m.bottom})
    .append('g').translate([m.left, m.top])
  svg.append('rect').at({width, height, fill: '#EAECED'})

  var xTicks = isKl ? [.2, .4, .6, .8, 1] : [1e3, 1e4, 1e5, 1e6]
  var yTicks = isKl ? [.0001, .001, .01, .1, 1] : isDigit ? [.1, .2, .3, .5, 1] : [.02, .05, .1, .2, .5, 1]
  svg.appendMany('path', xTicks).at({d: d => 'M' + x(d) + ' 0V' + height, stroke: '#fff'})
  svg.appendMany('path', yTicks).at({d: d => 'M0 ' + y(d) + 'H' + width, stroke: '#fff'})
  svg.append('g.axis').appendMany('text', xTicks)
    .text(d => isKl ? Math.round(d*100) + '%' : d == 1e6 ? '1M' : d/1e3 + 'k').at({x: d => x(d), y: height + 16, textAnchor: 'middle'})
  svg.append('g.axis').appendMany('text', yTicks)
    .text(d => isKl ? d : Math.round(d*100) + '%').at({x: -7, y: d => y(d), dy: '.33em', textAnchor: 'end'})
  svg.append('text.axis-label').text(isKl ? '% born in the name’s peak decade' : 'US births with the name, 1880–2025').at({x: width, y: height + 34, textAnchor: 'end'})
  svg.append('text.axis-label').text(isKl ? 'last digit KL, bits' : isDigit ? '% born in years ending in the name’s top digit' : '% born in the name’s peak year').at({x: -m.left, y: -9})

  var digitColor = d => d3.hcl(d*36 + 15, 62, d % 2 ? 46 : 63) + ''
  if (isKl){
    var key = svg.append('g.axis').translate([width - 150, -9])
    key.append('text').text('top digit, size = births').at({x: -8, textAnchor: 'end', opacity: isPhone ? 0 : 1})
    key.appendMany('text', d3.range(10)).text(d => d).at({x: d => d*15 + 7, textAnchor: 'middle'}).st({fill: digitColor, fontWeight: 700})
  }

  // panel sits in the empty corner on desktop, above the plot on phones
  var pw = isPhone ? totalW : Math.min(width*(isKl ? .37 : .46), 540), ph = isPhone ? panelH : isKl ? Math.min(200, height*.36) : Math.min(224, y(.205) - 10)
  var panelSel = sel.select('.panel').st({
    left: isPhone ? 0 : m.left + width - pw - 10, top: isPhone ? 0 : isKl ? m.top + height - ph - 10 : m.top + 10,
    width: pw, height: ph, border: isPhone ? '1px solid #ccc' : '0'
  })

  var dpr = window.devicePixelRatio || 1
  var canvas = sel.insert('canvas', '.panel').at({width: totalW*dpr, height: (height + m.top + m.bottom)*dpr})
    .st({width: totalW, height: height + m.top + m.bottom})
  var ctx = canvas.node().getContext('2d')
  ctx.scale(dpr, dpr)
  ctx.translate(m.left, m.top)

  var over = sel.append('svg.labels').at({width: totalW, height: height + m.top + m.bottom})
    .append('g').translate([m.left, m.top])
  var labelSel = over.append('g')
  var hoverSel = over.append('g')

  var r = isPhone ? 1 : 1.8
  // each chart has its own copy of a name, with this chart's share, label and position
  var nodes = names.map(d => {
    var n = Object.create(d)
    n.src = d
    if (isDigit){ n.share = d.digitShare; n.after = ' ' + d.digit + 's' + (d.cut ? ', cut off' : '') }
    if (isKl){ n.share = d.kl; n.after = ' ' + d.digit + 's' + (d.cut ? ', cut off' : '') }
    n.px = x(isKl ? d.decadeShare : n.total); n.py = y(n.share)
    n.r = isKl ? Math.max(isPhone ? 1.2 : 2, Math.sqrt(d.total/5.3e6)*(isPhone ? 12 : 22)) : r
    n.color = isKl ? digitColor(d.digit) : d.recent ? '#d9692a' : '#1d3557'
    return n
  })
  var curNode = () => nodes[state.cur.i]

  // dots binned on a grid, so label placement can count what it would cover
  var shown, placed, quad, grid, cell = 6, cols = Math.ceil(width/cell) + 1

  function dotsIn(b){
    var n = 0
    for (var i = Math.max(0, Math.floor(b.x0/cell)); i <= Math.min(cols - 1, Math.floor(b.x1/cell)); i++)
      for (var j = Math.max(0, Math.floor(b.y0/cell)); j <= Math.floor(b.y1/cell); j++)
        (grid[j*cols + i] || []).forEach(d => { if (d.px > b.x0 - r && d.px < b.x1 + r && d.py > b.y0 - r && d.py < b.y1 + r) n++ })
    return n
  }
  var hits = (a, b, p) => a.x0 < b.x1 + p && a.x1 > b.x0 - p && a.y0 < b.y1 + p && a.y1 > b.y0 - p

  function update(){
    shown = nodes.filter(d => state.recent || !d.recent)
    quad = d3.quadtree().x(d => d.px).y(d => d.py).addAll(shown)
    grid = {}
    shown.forEach(d => {
      var k = Math.floor(d.py/cell)*cols + Math.floor(d.px/cell);
      (grid[k] = grid[k] || []).push(d)
    })

    ctx.clearRect(-m.left, -m.top, totalW, height + m.top + m.bottom)
    // drawn in order of total, so neither color sits on top of the other
    shown.forEach(d => {
      ctx.fillStyle = isKl ? d.color : d.recent ? 'rgba(217,105,42,.55)' : 'rgba(29,53,87,.42)'
      ctx.globalAlpha = isKl ? .6 : 1
      ctx.beginPath(); ctx.arc(d.px, d.py, d.r, 0, 2*Math.PI); ctx.fill()
    })
    drawLabels()
    if (state.cur) drawHover()
  }

  // Order: how many names are both more common and more bound to one year (0 = on the edge).
  // Settled and recent names are ranked apart so recent ones don't take the whole edge,
  // but a recent one still has to be near the edge of everything.
  function drawLabels(){
    var first = ['Christop M', 'Bethzy F', 'Kizzy F', 'Kunta M', 'Deneen F', 'Katina F', 'Ailany F', 'Debbie F', 'Brittany F', 'Debra F', 'Linda F'].concat(isDigit ? ['Jaime F', 'Ashanti F', 'Marquita F'] : [])
    var cands = [], nearEdge = new Set(), topAll = []
    shown.forEach(d => {
      if (topAll.length == 20 && d.share <= topAll[19]) return
      nearEdge.add(d)
      topAll = topAll.concat(d.share).sort((a, b) => b - a).slice(0, 20)
    })
    ;[0, 1].forEach(recent => {
      var maxRank = recent ? 8 : 20
      var top = [] // highest shares so far, descending
      shown.forEach(d => { // shown is sorted by total, descending
        if (d.recent != recent || recent && !nearEdge.has(d)) return
        var i = top.findIndex(s => s < d.share)
        if (i == -1) i = top.length
        if (i < maxRank){
          if (!d.cut) top.splice(i, 0, d.share) // data errors don't push real names off the edge
          if (top.length > maxRank) top.pop()
          cands.push({d, rank: i*(recent ? 3 : 1), first: first.includes(d.key) || d.cut && !isPhone})
        }
      })
    })
    cands.sort((a, b) => a.rank - b.rank || b.d.total - a.d.total)

    ctx.font = '600 ' + (isPhone ? 11 : 12) + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'
    var h = isPhone ? 10 : 11
    var panel = {x0: width - pw - 10, x1: width, y0: isKl ? height - ph - 10 : 0, y1: isPhone ? -1 : isKl ? height : ph + 10}
    if (isPhone) panel.y0 = -1

    // [dx, dy, anchor (0 start, .5 middle, 1 end), cost]
    var spots = [
      [6, 0, 0, 0], [5, -7, 0, .2], [0, -10, .5, .4], [5, 6, 0, .8], [0, 10, .5, 1], [-6, 0, 1, 1], [-5, -7, 1, isPhone ? 3 : 1.5], [-5, 7, 1, isPhone ? 3 : 1.5],
      [10, -15, 0, 1.8], [16, -24, 0, 2.6], [0, -22, .5, 2.4], [24, -34, 0, 3.5], [0, -34, .5, 3.5],
      [-8, -20, 1, 2.8], [2, -30, 1, 3.5]
    ]
    // everything about a spot that doesn't depend on the other labels
    cands.forEach(c => {
      var d = c.d, w = ctx.measureText(d.label + d.after).width
      c.value = c.first ? 60 : (2 + 40/Math.pow(1 + c.rank, 1.5))*(d.recent ? .35 : 1)
      c.dot = {x0: d.px - d.r, x1: d.px + d.r, y0: d.py - d.r, y1: d.py + d.r}
      c.spots = []
      spots.forEach(([dx, dy, a, cost]) => {
        // step out past big circles
        if (dx) dx += Math.sign(dx)*(d.r - r)
        if (dy && a == .5) dy += Math.sign(dy)*(d.r - r)
        var x0 = d.px + dx - a*w, yc = d.py + dy
        var box = {x0, x1: x0 + w, y0: yc - h/2, y1: yc + h/2}
        if (box.x0 < 3 || box.x1 > width - 3 || box.y0 < 3 || box.y1 > height - 3) return
        if (hits(box, panel, 4)) return
        var n = dotsIn(box)
        if (n > (c.first ? 2 : 0) + isPhone) return // a dot under the text reads as part of it
        // dots just off the ends make it unclear whose label it is
        cost += n*(isPhone ? .6 : 1.2) + (dotsIn({x0: box.x0 - 3, x1: box.x1 + 3, y0: box.y0 - 2, y1: box.y1 + 2}) - n)*.5
        // leader from the dot to the nearest edge of the text
        var lx = Math.max(box.x0, Math.min(box.x1, d.px)), ly = box.y1 + 1
        if (Math.hypot(lx - d.px, ly - d.py) > (isPhone ? 20 : 28)) return
        var line = Math.abs(dy) > 12 && {x0: Math.min(d.px, lx), x1: Math.max(d.px, lx), y0: ly, y1: d.py, lx}
        c.spots.push({d, gain: c.value - cost, box, cost, line, dx, dy, a, dot: c.dot, wide: {x0: c.dot.x0 - 4, x1: c.dot.x1 + 4, y0: c.dot.y0, y1: c.dot.y1}, tx: d.px + dx, ty: yc})
      })
      c.spots.sort((a, b) => a.cost - b.cost)
    })
    cands = cands.filter(c => c.spots.length)

    // add a label wherever it is worth more than the ones it knocks out, until nothing improves.
    // a few shuffled starts, keep the best. seeded, so reloads match
    var clash = (p, q) =>
      hits(p.box, q.box, 3) || hits(p.box, q.wide, 4) || hits(q.box, p.wide, 4) ||
      p.line && (hits(p.line, q.box, 2) || hits(p.line, q.dot, 2)) ||
      q.line && (hits(q.line, p.box, 2) || hits(q.line, p.dot, 2)) ||
      p.line && q.line && hits(p.line, q.line, 1)
    var seed = 1, random = () => (seed = seed*16807 % 2147483647)/2147483647
    var bestScore = -1
    d3.range(isPhone ? 24 : 12).forEach(i => {
      cands.forEach(c => c.order = c.rank + (i ? random()*(1 + c.rank) : 0))
      var order = cands.slice().sort((a, b) => a.order - b.order), set = []
      for (var pass = 0, changed = true; changed && pass < 12; pass++){
        changed = false
        order.forEach(c => {
          var best = null, bestGain = .001
          c.spots.forEach(p => {
            if (p.gain <= bestGain || set.includes(p)) return
            var out = set.filter(q => q.d == p.d || clash(p, q)), gain = p.gain - d3.sum(out, q => q.gain)
            if (gain > bestGain){ bestGain = gain; best = {p, out} }
          })
          if (!best) return
          set = set.filter(q => !best.out.includes(q)).concat(best.p)
          changed = true
        })
      }
      var score = d3.sum(set, p => p.gain)
      if (score > bestScore){ bestScore = score; placed = set }
    })
    chart.placed = placed

    labelSel.html('')
    labelSel.appendMany('path.leader', placed.filter(p => p.line))
      .at({d: p => 'M' + p.d.px + ' ' + (p.d.py - p.d.r - 1) + 'L' + p.line.lx + ' ' + p.line.y0})
    var text = labelSel.appendMany('text.label', placed)
      .at({x: p => p.tx, y: p => p.ty, dy: '.34em', textAnchor: p => ['start', 'middle', 'end'][p.a*2]})
      .classed('is-recent', p => p.d.recent && !isKl)
    text.append('tspan').text(p => p.d.label)
    text.append('tspan.yr').text(p => p.d.after)
    labelSel.appendMany('circle', placed)
      .at({r: p => p.d.r + (p.d.r > 4 ? 0 : .6), cx: p => p.d.px, cy: p => p.d.py, fill: p => p.d.color, stroke: p => p.d.r > 4 ? '#fff' : 'none', strokeWidth: .7})
  }

  function drawHover(){
    var d = curNode()
    hoverSel.html('')
    drawPanel(d, kind, panelSel, {width: pw, height: ph})
    var locked = state.locked == d.src

    // a labeled name lights up in place; any other goes right of its dot, left only at the right edge
    var p = placed.find(p => p.d == d), h = 18
    var w = ctx.measureText(d.label + d.after).width
    var left = !p && d.px + 13 + d.r - r + w + 5 > width
    var tx = p ? p.box.x0 : left ? d.px - 13 - d.r + r - w : d.px + 13 + d.r - r
    var ty = p ? p.ty : Math.max(h/2, Math.min(height - h/2, d.py))
    hoverSel.append('rect').at({x: tx - 5, y: ty - h/2, width: w + 10, height: h, fill: '#000'})
    var text = hoverSel.append('text').at({x: p ? p.tx : tx, y: ty, dy: '.34em', textAnchor: ['start', 'middle', 'end'][p ? p.a*2 : 0]}).st({fill: '#fff', fontWeight: 600, fontSize: isPhone ? 11 : 12})
    text.append('tspan').text(d.label)
    text.append('tspan').text(d.after).st({fontWeight: 400})
    hoverSel.append('circle').at({cx: d.px, cy: d.py, r: Math.max(4, d.r + 1), fill: locked ? '#000' : '#fff', stroke: '#000', strokeWidth: 2})
  }

  // the nearest dot, or the name whose label is under the pointer
  function at([px, py], radius){
    var label = !quad.find(px, py, 4) && placed.find(p => px > p.box.x0 - 2 && px < p.box.x1 + 2 && py > p.box.y0 - 2 && py < p.box.y1 + 2)
    var d = label ? label.d : quad.find(px, py, radius)
    return d && d.src
  }

  // mouse: hover shows, click locks or unlocks. touch: tap locks
  svg.append('rect.hit').at({width, height})
    .on('mousemove', function(){
      if (state.locked || d3.event.shiftKey) return
      var d = at(d3.mouse(this), 15) // small, so the mouse can cross empty space to the panel's link
      if (d && d != state.cur) show(d)
    })
    .on('click', function(){
      var d = at(d3.mouse(this), 40)
      state.locked = d && d != state.locked ? d : null
      show(d || state.cur)
    })

  var chart = {kind, nodes, update, hover: drawHover}
  update()
  return chart
}
