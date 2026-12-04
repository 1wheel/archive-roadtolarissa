// Heatmap of the group's companies by age, after the sp-500 sketch's membership heatmap (draw-heatmap.js there):
// x = year, one column per year; each column stacks that year's companies by age, youngest at the bottom and
// oldest on top, with unknown founding (no founding row, or an entity year not in the data) grey above them.
// Colour = age that year in ten age buckets, viridis (legend in the right margin). Hover boxes one company's cells in
// every year it appears, keyed by the company object (stable id), never by ticker.
window.drawHeat = function(D){
  var st = window.state, mob = util.isMobile(), ent = st.mode == 'entity'
  var sec = d3.select('.c-heat')
  sec.select('.chart-title').text((ent ? 'Legal entities' : 'Companies') + ' in the ' + util.groupName(st) +
    ' stacked by age, oldest on top')

  var c = util.chart(sec.select('.chart').node(), 500, util.margin(), 'scs')
  var ctx = c.layers[1], top = c.top
  util.xAxis(c, st)
  var y0 = Math.ceil(c.x.domain()[0])
  c.y = d3.scaleLinear().range([c.height, 0])
  c.yAxis = d3.axisLeft(c.y).tickValues([])
  d3.drawAxis(c)
  util.ggPlot(c, {noY: true})
  var runs = util.flagRuns(D, st)
  util.hatch(c.svg, c, runs, 'heat-none', {kinds: ['none']})
  c.svg.append('text.axis-title').text('older ↑').at({x: -6, y: 4, textAnchor: 'end'})

  // ---- columns: [{y, list: [{c, f, age}]}], youngest first; unknown founding last (on top)
  var cols = util.YEARS.filter(y => y >= y0).map(y => {
    var g = util.group(D, y, st) || []
    var list = g.map(co => {
      var f = util.found(co, y, st.mode)
      return {c: co, f, age: f == null ? null : y - f}
    })
    list.sort((a, b) => (a.age == null) - (b.age == null) || a.age - b.age || a.c.jit - b.c.jit)
    return {y, list}
  })
  var nMax = st.sp ? d3.max(cols, d => d.list.length) : st.n
  var h = c.height / nMax, gy = nMax < 100 ? .25 : 0  // hairline between cells under 100

  // ten age buckets, roughly log-spaced; the last is open-ended. Viridis, youngest darkest, so a dark cell means a
  // recent founding here as on the founding-era chart
  var EDGES = [0, 5, 10, 20, 30, 40, 60, 80, 100, 150, 200]
  var BUCKETS = EDGES.map((e, i) => [e, i < EDGES.length - 1 ? EDGES[i + 1] : Infinity])
  BUCKETS.forEach((b, i) => b.color = d3.interpolateViridis(i / (BUCKETS.length - 1)))
  var bucketOf = age => BUCKETS.find(b => age < b[1])
  var color = d => d.age == null ? util.UNK.color : bucketOf(Math.max(0, d.age)).color

  cols.forEach(col => {
    var x0 = c.x(col.y - .5), x1 = c.x(col.y + .5)
    col.list.forEach((d, i) => {
      ctx.fillStyle = color(d)
      // edges snapped to whole pixels, so 1px cells don't blur into bands
      var yt = Math.round(c.height - (i + 1) * h), yb = Math.round(c.height - i * h)
      ctx.fillRect(x0 + .25, yt + gy, x1 - x0 - .5, yb - yt - 2 * gy)
    })
  })
  util.hatch(top, c, runs, 'heat-thin', {kinds: ['thin'], over: true})

  // ---- legend: one swatch per age bucket, oldest on top, grey 'unknown' below
  var lg = top.append('g').translate([c.width + 8, 18])
  lg.append('text.label-head').text(ent ? 'entity age' : 'age').at({y: -8})
  BUCKETS.slice().reverse().concat([{color: util.UNK.color, unk: true}]).forEach((b, i) => {
    var y = i * 16 + (b.unk ? 6 : 0)
    lg.append('rect').at({y, width: 10, height: 10, fill: b.color})
    lg.append('text.end-label').at({x: 14, y: y + 5, dy: '.33em'})
      .text(b.unk ? 'unknown' : b[1] == Infinity ? b[0] + '+' : b[0] + '–' + b[1])
  })

  // ---- hover: the company under the pointer, boxed in every year it appears
  var hl = top.append('g.hl')
  var hit = top.append('rect.hit').at({width: c.width, height: c.height, fill: 'transparent'})
  util.hover(hit, move, () => { hl.html(''); util.ttHide() })
  function move(m){
    var y = util.yearAt(c, m[0]), col = cols[y - y0]
    // the cell whose snapped pixel rows hold the pointer's row
    var py = Math.floor(m[1]), i = Math.floor((c.height - py - .5) / h)
    while (i > 0 && Math.round(c.height - i * h) <= py) i--
    while (Math.round(c.height - (i + 1) * h) > py) i++
    var fl = util.flag(D, y, st)
    var flNote = fl ? `<div class='tt-note'>${util.flagText(fl, y, st)}</div>` : ''
    hl.html('')
    var d = col && col.list[i]
    if (!d) return util.tt(`<div class='tt-h'>${y}</div>` + (flNote || `<div class='tt-note'>no company here</div>`))
    cols.forEach(q => {
      var j = q.list.findIndex(e => e.c == d.c)
      if (j < 0) return
      var bh = Math.max(h - 1, 4), x0 = c.x(q.y - .5)
      var box = {x: x0 + .5, y: c.height - (j + .5) * h - bh / 2, width: c.x(q.y + .5) - x0 - 1, height: bh, fill: 'none'}
      hl.append('rect').at(Object.assign({stroke: '#fff', strokeWidth: 3}, box))
      hl.append('rect').at(Object.assign({stroke: '#000', strokeWidth: q == col ? 2 : 1}, box))
    })
    var age = d.age == null ? '' : `<div class='tt-line'>${ent ? 'legal entity ' : ''}${d.age} years old in ${y}</div>`
    util.tt(util.companyHtml(d.c, y, st.mode, age) + flNote)
  }
  util.flagNote(sec, D, st)
}
