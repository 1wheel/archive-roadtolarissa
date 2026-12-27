// The Times parade on the left, ten states mirrored on the right, California as tall as the giant
async function initArch(){
  var all = await (await fetch('states-zoom.json?v=20261227c')).json()
  // share: how much of each state's width it adds to the row; the rest overlaps the state before
  var picks = [['CA', 1], ['NV', .62], ['ID', .72], ['IL', .9], ['AL', .92], ['IN', .92], ['ME', .95], ['NH', 1], ['NJ', 1], ['DE', 1]]
  var states = picks.map(([abbr, share]) => {
    var d = all.find(d => d.abbr == abbr)
    var width = d3.max(d.rings, r => d3.max(r, p => p[0]))
    return {...d, share, width, drawn: d3.sum(d.rings, r => Math.abs(d3.polygonArea(r)))*d.land*d.land}
  })

  // measured in the screenshot's pixels
  var img = {width: 710, height: 750, baseline: 723, top: 43}
  var giant = img.baseline - img.top
  var caLand = states[0].land

  function render(){
    var sel = d3.select('.arch-chart').html('')
    var width = sel.node().clientWidth
    var stacked = width < 740
    var names = width > 1100
    var minSlot = names ? 62 : 26 // room for the small states' labels
    var left = 10, right = 10

    // image pixels -> screen pixels, as big as fits; the slots of the smallest states don't shrink
    var rowWidth = k => d3.sum(states, d => Math.max(minSlot, d.share*d.width*d.land/caLand*giant*k)) + left + right
    var avail = k => width - (stacked ? 0 : img.width*k)
    var k = 1
    while (rowWidth(k) > avail(k)) k -= .001

    var imgK = stacked ? width/img.width : k
    var x0 = stacked ? 0 : img.width*k
    var y0 = stacked ? img.height*imgK + 56 : 0
    var baseline = y0 + img.baseline*k
    var pxPerSqMi = giant*k/caLand
    var height = baseline + 40

    d3.select('.arch').classed('stacked', stacked)
    d3.selectAll('.arch .t-states').st({left: x0 + (stacked ? 0 : left), top: stacked ? y0 - 28 : -30})
    d3.select('.arch .credit').st({top: img.height*imgK + 6})

    var svg = sel.append('svg').at({width, height})
    svg.append('image').at({href: 'nyt-parade-2025.png', width: img.width*imgK, height: img.height*imgK})

    svg.append('rect').at({x: x0, y: y0, width: width - x0, height: img.height*k, fill: '#f4f5f5'})
    var ticks = d3.range(0, caLand, stacked ? 50000 : 25000)
    svg.appendMany('path.grid', ticks)
      .at({d: d => `M${x0},${baseline - d*pxPerSqMi}H${width}`})

    var x = x0 + left
    states.forEach(d => {
      d.h = d.land*pxPerSqMi
      d.w = d.width*d.h
      var slot = Math.max(minSlot, d.share*d.w)
      x += slot
      d.x0 = slot == minSlot ? x - slot/2 - d.w/2 : x - d.w
      // label the part that isn't behind the state in front
      d.labelX = x - slot/2
      d.path = d.rings.map(r => 'M' + r.map(p => (d.x0 + p[0]*d.h).toFixed(2) + ',' + (baseline - p[1]*d.h).toFixed(2)).join('L') + 'Z').join('')
    })
    svg.appendMany('path.state', states)
      .at({d: d => d.path, strokeWidth: d => Math.min(1, d.h/25)})
      .classed('alt', (d, i) => i % 2)

    svg.appendMany('text.tick', ticks.slice(1))
      .at({x: width - 8, y: d => baseline - d*pxPerSqMi, dy: '.33em'})
      .text((d, i) => d3.format(',')(d) + (i == ticks.length - 2 ? ' square miles of land' : ''))

    svg.appendMany('text.arch-label', states)
      .translate(d => [d.labelX, baseline + 14])
      .appendMany('tspan', d => names ? (d.w < 60 ? d.name.split(' ') : [d.name]) : [d.abbr])
      .at({x: 0, dy: (d, i) => i*13})
      .text(d => d)

    sel.st({height})
    window.arch = {k, states, baseline, pxPerSqMi, stacked}
  }
  render()
  var last = window.innerWidth
  d3.select(window).on('resize.arch', () => { if (last != window.innerWidth){ last = window.innerWidth; render() } })
}
