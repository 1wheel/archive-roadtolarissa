function drawParade(states, onHover){
  var sel = d3.select('.chart').html('')
  var {width, height} = sel.node().getBoundingClientRect()
  var pad = {left: 16, right: 12, top: 16, bottom: 26}
  var alaska = states[states.length - 1]
  var rest = states.slice(0, -1)

  // linear scale: drawn height is exactly proportional to land area
  var w = width - pad.left - pad.right
  var alaskaHeight = Math.min(height - pad.top - pad.bottom, w/1.95)
  var pxPerSqMi = alaskaHeight/alaska.land
  // the phone's chart is short, so stand it in the middle of the space under the readout
  var baseline = Math.min(height - pad.bottom, 190 + alaskaHeight + (height - 190 - alaskaHeight)*.15)

  states.forEach(d => {
    d.h = d.land*pxPerSqMi
    d.w = d.width*d.h
    d.strokeWidth = Math.min(1, d.h/25)
  })

  // Ordered by right edge, smaller in front, so every state shows at least a strip of its
  // right side. Strips are part constant (so the specks separate) and part the state's width.
  // The biggest get a set share of their width, enough to know California by its outline.
  var share = {TX: .4, CA: .95, MT: .35, NM: .35, AZ: .3}
  var steps = rest.map((d, i) => i && !share[d.abbr] ? w*.006 + d.w*.2 : 0)
  var x = pad.left + rest[0].w
  var k = (width - pad.right - alaskaHeight*.12 - x - d3.sum(rest, d => d.w*(share[d.abbr] || 0)))/d3.sum(steps)
  rest.forEach((d, i) => d.x1 = x += share[d.abbr] ? d.w*share[d.abbr] : steps[i]*k)
  alaska.x1 = width - pad.right
  // a wide one near the left (Tennessee) can't hang off the page
  states.forEach((d, i) => { if (i) d.x1 = Math.max(d.x1, pad.left + d.w, states[i - 1].x1 + w*.002) })

  states.forEach(d => {
    d.x0 = d.x1 - d.w
    d.cx = d.x0 + d.w/2
    d.path = d.rings.map(r => 'M' + r.map(p => (d.x0 + p[0]*d.h).toFixed(3) + ',' + (baseline - p[1]*d.h).toFixed(3)).join('L') + 'Z').join('')
  })

  var svg = sel.append('svg').at({width, height})
  // biggest at the back
  svg.appendMany('path.state', states.slice().reverse())
    .at({d: d => d.path, strokeWidth: d => d.strokeWidth})
    .classed('alt', d => states.indexOf(d) % 2 == 0)
  svg.append('path.active')

  placeLabels(states, width, height)
  svg.appendMany('text.label', states.filter(d => d.label))
    .at({x: d => d.label.x, y: d => d.label.y, dy: '.35em'})
    .st({fontSize: d => d.label.size})
    .text(d => d.label.text)

  sel.on('mousemove touchstart touchmove', () => {
    var e = d3.event.touches ? d3.event.touches[0] : d3.event
    var hit = document.elementFromPoint(e.clientX, e.clientY)
    var d = hit && hit.classList.contains('state') && d3.select(hit).datum()
    var x = e.clientX - sel.node().getBoundingClientRect().left
    onHover(d || states.find(d => x <= d.x1) || alaska)
  })
  sel.on('mouseleave', () => onHover(null))
}

// A name goes where it fits entirely inside the part of the state still showing
function placeLabels(states, width, height){
  var ctx = d3.select(document.createElement('canvas')).at({width, height}).node().getContext('2d', {willReadFrequently: true})
  states.slice().reverse().forEach((d, i) => {
    ctx.fillStyle = ctx.strokeStyle = `rgb(${(50 - i)*5},0,0)`
    var p = new Path2D(d.path)
    ctx.fill(p)
    ctx.lineWidth = 1
    ctx.stroke(p)
  })
  var px = ctx.getImageData(0, 0, width, height).data
  var W = Math.floor(width)
  var id = (x, y) => px[(y*W + x)*4]

  states.forEach((d, i) => {
    d.label = null
    if (d.h < 12) return
    var mine = (i + 1)*5
    for (var size of [16, 13, 11, 9]){
      if (size > d.h/6) continue
      for (var text of [d.name, d.abbr]){
        ctx.font = size + 'px -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif'
        var tw = Math.ceil(ctx.measureText(text).width) + 4, th = size + 1
        var best = null
        for (var y = 0; y < height - th; y += 2){
          for (var x = Math.max(0, Math.floor(d.x0)); x < Math.min(W, d.x0 + d.w) - tw; x += 2){
            if (id(x, y) != mine || id(x + tw, y + th) != mine) continue
            var ok = true
            for (var yy = y; ok && yy <= y + th; yy += 3) for (var xx = x; xx <= x + tw; xx += 2) if (id(xx, yy) != mine){ ok = false; break }
            if (!ok) continue
            var score = Math.abs(x + tw/2 - d.cx)
            if (!best || score < best.score) best = {x: x + tw/2, y: y + th/2, size, text, score, tw, th}
          }
        }
        if (best){ d.label = best; break }
      }
      if (d.label) break
    }
  })

  // labels hidden while a state behind them is raised over them
  states.forEach(d => {
    var p = new Path2D(d.path)
    d.covers = new Set(states.filter(e => e != d && e.label && [-1, 0, 1].some(s => [-1, 1].some(t =>
      ctx.isPointInPath(p, e.label.x + s*e.label.tw/2, e.label.y + t*e.label.th/2)))))
  })
}
