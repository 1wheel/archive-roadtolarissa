// one dot per name + sex: x total births (log), y share born in the peak year (log)
window.drawScatter = function(){
  var sel = d3.select('.chart')
  sel.selectAll('svg, canvas').remove()

  var isPhone = innerWidth <= 900
  var totalW = sel.node().offsetWidth
  var panelH = 176
  var m = {left: 40, right: isPhone ? 8 : 14, top: isPhone ? panelH + 30 : 22, bottom: 40}
  var width = totalW - m.left - m.right
  var height = sel.node().offsetHeight - m.top - m.bottom

  var x = d3.scaleLog().domain([280, 6.5e6]).range([0, width])
  var y = d3.scaleLog().domain([.0112, 1.22]).range([height, 0])

  var svg = sel.insert('svg', '.panel').at({width: totalW, height: height + m.top + m.bottom})
    .append('g').translate([m.left, m.top])
  svg.append('rect').at({width, height, fill: '#EAECED'})

  var xTicks = [1e3, 1e4, 1e5, 1e6], yTicks = [.02, .05, .1, .2, .5, 1]
  svg.appendMany('path', xTicks).at({d: d => 'M' + x(d) + ' 0V' + height, stroke: '#fff'})
  svg.appendMany('path', yTicks).at({d: d => 'M0 ' + y(d) + 'H' + width, stroke: '#fff'})
  svg.append('g.axis').appendMany('text', xTicks)
    .text(d => d == 1e6 ? '1M' : d/1e3 + 'k').at({x: d => x(d), y: height + 16, textAnchor: 'middle'})
  svg.append('g.axis').appendMany('text', yTicks)
    .text(d => d*100 + '%').at({x: -7, y: d => y(d), dy: '.33em', textAnchor: 'end'})
  svg.append('text.axis-label').text('US births with the name, 1880–2025').at({x: width, y: height + 34, textAnchor: 'end'})
  svg.append('text.axis-label').text('% born in the name’s peak year').at({x: -m.left, y: -9})

  // panel sits in the empty corner on desktop, above the plot on phones
  var pw = isPhone ? totalW : Math.min(width*.46, 540), ph = isPhone ? panelH : Math.min(224, y(.205) - 10)
  d3.select('.panel').st({
    left: isPhone ? 0 : m.left + width - pw - 10, top: isPhone ? 0 : m.top + 10,
    width: pw, height: ph, border: isPhone ? '1px solid #ccc' : '0'
  })
  drawPanel.size = {width: pw, height: ph}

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

  names.forEach(d => { d.px = x(d.total); d.py = y(d.share) })

  // dots binned on a grid, so label placement can count what it would cover
  var shown, placed, quad, grid, cell = 6, cols = Math.ceil(width/cell) + 1
  var r = isPhone ? 1 : 1.8

  function dotsIn(b){
    var n = 0
    for (var i = Math.max(0, Math.floor(b.x0/cell)); i <= Math.min(cols - 1, Math.floor(b.x1/cell)); i++)
      for (var j = Math.max(0, Math.floor(b.y0/cell)); j <= Math.floor(b.y1/cell); j++)
        (grid[j*cols + i] || []).forEach(d => { if (d.px > b.x0 - r && d.px < b.x1 + r && d.py > b.y0 - r && d.py < b.y1 + r) n++ })
    return n
  }
  var hits = (a, b, p) => a.x0 < b.x1 + p && a.x1 > b.x0 - p && a.y0 < b.y1 + p && a.y1 > b.y0 - p

  function update(){
    shown = names.filter(d => state.recent || !d.recent)
    quad = d3.quadtree().x(d => d.px).y(d => d.py).addAll(shown)
    grid = {}
    shown.forEach(d => {
      var k = Math.floor(d.py/cell)*cols + Math.floor(d.px/cell);
      (grid[k] = grid[k] || []).push(d)
    })

    ctx.clearRect(-m.left, -m.top, totalW, height + m.top + m.bottom)
    // drawn in order of total, so neither color sits on top of the other
    shown.forEach(d => {
      ctx.fillStyle = d.recent ? 'rgba(217,105,42,.55)' : 'rgba(29,53,87,.42)'
      ctx.beginPath(); ctx.arc(d.px, d.py, r, 0, 2*Math.PI); ctx.fill()
    })
    drawLabels()
    if (!state.cur) return
    if (shown.includes(state.cur)) return drawHover()
    state.locked = null
    show(names.find(d => d.key == 'Kizzy F'))
  }

  // Order: how many names are both more common and more bound to one year (0 = on the edge).
  // Settled and recent names are ranked apart so recent ones don't take the whole edge,
  // but a recent one still has to be near the edge of everything.
  function drawLabels(){
    var first = ['Christop M', 'Bethzy F', 'Kizzy F', 'Kunta M', 'Deneen F', 'Katina F', 'Ailany F', 'Debbie F', 'Brittany F', 'Debra F', 'Linda F']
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
    var panel = {x0: width - pw - 10, x1: width, y0: 0, y1: isPhone ? -1 : ph + 10}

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
      c.dot = {x0: d.px - r, x1: d.px + r, y0: d.py - r, y1: d.py + r}
      c.spots = []
      spots.forEach(([dx, dy, a, cost]) => {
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
    drawScatter.placed = placed

    labelSel.html('')
    labelSel.appendMany('path.leader', placed.filter(p => p.line))
      .at({d: p => 'M' + p.d.px + ' ' + (p.d.py - r - 1) + 'L' + p.line.lx + ' ' + p.line.y0})
    var text = labelSel.appendMany('text.label', placed)
      .at({x: p => p.tx, y: p => p.ty, dy: '.34em', textAnchor: p => ['start', 'middle', 'end'][p.a*2]})
      .classed('is-recent', p => p.d.recent)
    text.append('tspan').text(p => p.d.label)
    text.append('tspan.yr').text(p => p.d.after)
    labelSel.appendMany('circle', placed)
      .at({r: r + .6, cx: p => p.d.px, cy: p => p.d.py, fill: p => p.d.recent ? '#d9692a' : '#1d3557'})
  }

  function drawHover(){
    var d = state.cur
    hoverSel.html('')
    labelSel.selectAll('text, path').st({opacity: 1})
    var locked = state.locked == d
    hoverSel.append('circle').at({cx: d.px, cy: d.py, r: 5.5, fill: locked ? '#000' : '#fff', stroke: '#000', strokeWidth: 2})

    var str = d.label + d.after, w = ctx.measureText(str).width + 12
    // right, left, above, below: whichever covers the least
    var [bx, by] = [[10, -9], [-10 - w, -9], [8, -27], [8, 9], [-8 - w, -27], [-8 - w, 9], [8, -Math.min(27, d.py)]]
      .map(([dx, dy]) => [d.px + dx, d.py + dy])
      .filter(([x0, y0]) => x0 >= 0 && x0 + w <= width && y0 >= 0 && y0 + 18 <= height)
      .map(([x0, y0]) => [x0, y0, d3.sum(placed.filter(p => p.d != d), p => { var b = {x0, x1: x0 + w, y0, y1: y0 + 18}; return 2*hits(p.dot, b, 5) + hits(p.box, b, 1) + (p.line ? hits(p.line, b, 0) : 0) })])
      .sort((a, b) => a[2] - b[2])[0]
    hoverSel.append('rect').at({x: bx, y: by, width: w, height: 18, fill: '#000'})
    hoverSel.append('text').text(str).at({x: bx + 6, y: by + 9, dy: '.34em'}).st({fill: '#fff', fontWeight: 600, fontSize: isPhone ? 11 : 12})
    // a label half under the box reads badly, so fade it out
    labelSel.selectAll('text, path').filter(p => p.d == d || hits(p.box, {x0: bx, x1: bx + w, y0: by, y1: by + 18}, 1)).st({opacity: 0})
  }

  // the nearest dot, or the name whose label is under the pointer
  function at([px, py], radius){
    var label = !quad.find(px, py, 4) && placed.find(p => px > p.box.x0 - 2 && px < p.box.x1 + 2 && py > p.box.y0 - 2 && py < p.box.y1 + 2)
    return label ? label.d : quad.find(px, py, radius)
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

  drawScatter.update = update
  drawScatter.hover = drawHover
  update()
}
