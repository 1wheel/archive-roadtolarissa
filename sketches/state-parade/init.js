async function init(){
  var states = await (await fetch('states.json?v=20261227a')).json()

  // rings are normalized to height 1; area is the real polygon's, not the bounding box's
  states.forEach(d => {
    d.width = d3.max(d.rings, r => d3.max(r, p => p[0]))
    d.shapeArea = d3.sum(d.rings, r => Math.abs(d3.polygonArea(r)))
    d.drawn = d.shapeArea*d.land*d.land
  })

  var ref = states.find(d => d.abbr == 'RI')
  states.forEach(d => {
    d.trueRatio = d.land/ref.land
    d.drawnRatio = d.drawn/ref.drawn
  })

  window.states = states
  var alaska = states[states.length - 1]
  var active = null
  var frozen = false

  function setActive(d){
    active = d
    d3.select('.active').at({d: d ? d.path : '', strokeWidth: d ? d.strokeWidth : 0})
    d3.selectAll('.label').st({opacity: e => !d || e == d || !d.covers.has(e) ? 1 : 0})
    d3.select('.name').classed('on', d)

    // Alaska's numbers when nothing is hovered
    d = d || alaska
    var fmt = v => v < 1000 ? d3.format(v < 100 ? '.1f' : '.0f')(v) : d3.format(',')(+d3.format('.3r')(v))
    d3.select('.name').text(d.name)
    d3.select('.land').text(d3.format(',.0f')(d.land) + ' sq mi')
    d3.select('.true-ratio').text(fmt(d.trueRatio) + '× Rhode Island’s land')
    d3.select('.drawn-ratio').text(fmt(d.drawnRatio) + '× Rhode Island’s drawn area')
  }

  d3.select(window)
    .on('keydown', () => { if (d3.event.key == 'Shift') frozen = true })
    .on('keyup', () => { if (d3.event.key == 'Shift') frozen = false })
    .on('blur', () => frozen = false)
    .on('resize', render)

  function render(){
    drawParade(states, d => { if (!frozen && d != active) setActive(d) })
    setActive(active)
  }
  render()
}
