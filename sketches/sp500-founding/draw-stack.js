// Shared 100% stacked chart: the share of each category among the year's companies (rows from util.shareRows,
// cats listed bottom to top). Each company is one cell of its year's column, in stack order and then by founding
// year, so a company that stays keeps its color and roughly its place (at 500 a year a cell is about 1px). Every
// category that appears gets a label in the right margin, in stack order, beside its band in the last year (muted
// when the band is empty that year). opts: {id, height, st, D, cats, rows}
window.drawStack = function(sel, opts){
  var mob = util.isMobile(), st = opts.st, D = opts.D, cats = opts.cats, rows = opts.rows
  var c = util.chart(sel, opts.height, util.margin(), 'scs')
  var ctx = c.layers[1], top = c.top
  util.xAxis(c, st)
  var y0 = Math.ceil(c.x.domain()[0])
  var vis = rows.filter(r => r.y >= y0)
  c.y = d3.scaleLinear().domain([0, 1]).range([c.height, 0])
  c.yAxis = d3.axisLeft(c.y).tickValues([0, .25, .5, .75, 1]).tickFormat(d3.format('.0%'))
  d3.drawAxis(c)
  util.ggPlot(c)
  var runs = util.flagRuns(D, st)
  util.hatch(c.svg, c, runs, opts.id + '-none', {kinds: ['none']})

  var hatched = cats.filter(k => k.hatch)
  var defs = c.svg.append('defs')
  hatched.forEach(k => {
    var id = opts.id + '-' + k.key.replace(/\W/g, '')
    var pat = defs.append('pattern').at({id, width: 5, height: 5})
      .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(-45)')
    pat.append('rect').at({width: 5, height: 5, fill: k.color})
    pat.append('rect').at({width: 1.6, height: 5, fill: k.hatch})
    k.fill = 'url(#' + id + ')'
  })

  // cumulative bounds per year
  rows.forEach(r => {
    var acc = 0
    r.cum = {}
    cats.forEach(k => {
      var v = r.ok ? r.shares[k.key] || 0 : 0
      r.cum[k.key] = [acc, acc + v]
      acc += v
    })
  })

  // ---- one cell per company, hairline gaps between columns, and between cells under 100
  var fills = {}
  cats.forEach(k => fills[k.key] = k.color)
  hatched.forEach(k => {
    var t = document.createElement('canvas')
    t.width = t.height = 6
    var g = t.getContext('2d')
    g.fillStyle = k.color; g.fillRect(0, 0, 6, 6)
    g.strokeStyle = k.hatch; g.lineWidth = 1.5
    g.beginPath(); g.moveTo(-1, 7); g.lineTo(7, -1); g.moveTo(5, 7); g.lineTo(7, 5); g.moveTo(-1, 1); g.lineTo(1, -1); g.stroke()
    fills[k.key] = ctx.createPattern(t, 'repeat')
  })
  vis.forEach(r => {
    if (!r.ok) return
    var x0 = c.x(r.y - .5), x1 = c.x(r.y + .5), h = c.height / r.n, gy = r.n < 100 ? .25 : 0  // hairline between cells under 100
    ctx.fillStyle = '#fff'
    ctx.fillRect(x0, 0, x1 - x0, c.height)
    r.list.forEach((d, i) => {
      ctx.fillStyle = fills[d.k]
      // edges snapped to whole pixels, so 1px cells don't blur into bands
      var yt = Math.round(c.height - (i + 1) * h), yb = Math.round(c.height - i * h)
      ctx.fillRect(x0 + .25, yt + gy, x1 - x0 - .5, yb - yt - 2 * gy)
    })
  })
  util.hatch(top, c, runs, opts.id + '-thin', {kinds: ['thin'], over: true})

  // ---- labels: every category that appears, in stack order, at its band in the last year
  var lab = top.append('g.labels')
  var last = rows[rows.length - 1]
  var ends = cats.filter(k => vis.some(r => r.ok && r.counts[k.key] > 0)).reverse().map(k => {
    var b = last.ok ? last.cum[k.key] : [0, 0]
    return {k, y: c.y((b[0] + b[1]) / 2), on: last.ok && b[1] > b[0]}
  })
  util.dodge(ends, mob ? 11 : 12, 4, c.height - 4)
  ends.forEach(d => {
    if (d.on && Math.abs(d.ly - d.y) > 1.5)
      lab.append('path.leader').at({d: 'M' + (c.width + 1) + ',' + d.y + 'L' + (c.width + 5) + ',' + d.ly})
    lab.append('rect').at({x: c.width + 6, y: d.ly - 4, width: 8, height: 8, fill: d.k.fill || d.k.color, opacity: d.on ? 1 : .45})
    var t = lab.append('text.end-label').classed('muted', !d.on).at({x: c.width + 17, y: d.ly, dy: '.33em'})
    var names = util.names(d.k)
    for (var n = 0; n < names.length; n++)
      if (t.text(names[n]).node().getComputedTextLength() <= c.margin.right - 19) break
  })

  // ---- hover: the company under the pointer, boxed in every year of the chart
  var hl = top.append('g.hl')
  var hit = top.append('rect.hit').at({width: c.width, height: c.height, fill: 'transparent'})
  util.hover(hit, move, () => { hl.html(''); util.ttHide() })

  function move(m){
    var y = util.yearAt(c, m[0]), r = rows[y - util.Y0], fl = util.flag(D, y, st)
    var flNote = fl ? `<div class='tt-note'>${util.flagText(fl, y, st)}</div>` : ''
    hl.html('')
    if (!r.ok) return util.tt(`<div class='tt-h'>${y}</div>` + (flNote || `<div class='tt-note'>no known values</div>`))
    // the cell whose snapped pixel rows hold the pointer's row
    var h = c.height / r.n, py = Math.floor(m[1]), i = Math.floor((c.height - py - .5) / h)
    while (i > 0 && Math.round(c.height - i * h) <= py) i--
    while (Math.round(c.height - (i + 1) * h) > py) i++
    i = Math.max(0, Math.min(r.n - 1, i))
    var d = r.list[i], k = cats.find(k => k.key == d.k)
    vis.forEach(q => {
      if (!q.ok) return
      var j = q.list.findIndex(e => e.c == d.c)
      if (j < 0) return
      var h = c.height / q.n, bh = Math.max(h - 1, 4), x0 = c.x(q.y - .5)
      var box = {x: x0 + .5, y: c.height - (j + .5) * h - bh / 2, width: c.x(q.y + .5) - x0 - 1, height: bh, fill: 'none'}
      hl.append('rect').at(Object.assign({stroke: '#fff', strokeWidth: 3}, box))
      hl.append('rect').at(Object.assign({stroke: '#000', strokeWidth: q == r ? 2 : 1}, box))
    })
    util.tt(util.companyHtml(d.c, y, st.mode,
      util.ttRow(k.label, r.counts[d.k] + ' of ' + r.n + ' in ' + y, k.swatch || k.color)) + flNote)
  }
  util.flagNote(d3.select(sel.parentNode), D, st)
  return c
}
