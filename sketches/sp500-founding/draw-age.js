// The top chart: the age of each company (year minus founding year, or minus the year its legal entity was formed)
// in every year it was in the group, so a company that stays in the group draws a line rising one year per year.
// Company lines are on a canvas; the group's median, the S&P 500 median as a reference when a top N is shown, the
// world top 12 of 19 Nov 2026 (orange) and the labels are on the svg above it. The y axis is fixed per scope so it
// holds still while the slider moves: US 0-262 (Lorillard, 1760, is 254 in 2014), world 0-330 (Barclays, 1690, is
// 319 in 2009).
window.drawAge = function(D){
  var st = window.state, mob = util.isMobile(), ent = st.mode == 'entity'
  var sec = d3.select('.c-age')
  sec.select('.chart-title').text((ent ? 'Age of the legal entity of each company in the ' : 'Age of each company in the ') +
    util.groupName(st) + (st.sp ? '' : ' by market cap'))

  var pieces = util.pieces(D, st)
  var c = util.chart(sec.select('.chart').node(), mob ? 400 : 500, util.margin({top: 24}), 'scs')
  var ctx = c.layers[1], top = c.top
  util.xAxis(c, st)
  var y0 = Math.ceil(c.x.domain()[0])
  var ymax = util.isWorld(st) ? 330 : 262
  c.y = d3.scaleLinear().domain([0, ymax]).range([c.height, 0])
  c.yAxis = d3.axisLeft(c.y).tickValues(d3.range(0, ymax, 50)).tickFormat(d3.format('d'))
  d3.drawAxis(c)
  util.ggPlot(c)
  util.hatch(c.svg, c, util.flagRuns(D, st), 'hatch-age')
  c.svg.append('text.axis-title').text(ent ? 'years since the legal entity was formed' : 'years since founding')
    .at({x: -c.margin.left, y: -10})

  // age at decimal year t of piece p; the jitter spreads companies founded in the same year over +-.4 years
  var ageAt = (p, t) => t - p.f + .5 - p.c.jit
  pieces.forEach(p => {
    p.x0 = c.x(p.a - .5); p.x1 = c.x(p.b + .5)
    p.y0 = c.y(ageAt(p, p.a - .5)); p.y1 = c.y(ageAt(p, p.b + .5))
  })

  // ---- company lines: thinner and fainter as the group grows (10 -> 500)
  var t = Math.log((st.sp ? 500 : st.n) / 10) / Math.log(50)
  var lw = 2.3 - 1.4 * t, la = .78 - .62 * t
  ctx.save()
  ctx.beginPath(); ctx.rect(0, 0, c.width, c.height); ctx.clip()
  ctx.lineCap = 'butt'
  ctx.lineWidth = lw
  ctx.strokeStyle = util.NAVY
  ctx.globalAlpha = la
  pieces.forEach(p => {
    if (p.c.tweet || p.standIn) return
    ctx.beginPath(); ctx.moveTo(p.x0, p.y0); ctx.lineTo(p.x1, p.y1); ctx.stroke()
  })
  ctx.strokeStyle = util.STANDIN
  ctx.globalAlpha = Math.min(1, la + .2)
  ctx.setLineDash([1.2, 2.4])
  pieces.forEach(p => {
    if (p.c.tweet || !p.standIn) return
    ctx.beginPath(); ctx.moveTo(p.x0, p.y0); ctx.lineTo(p.x1, p.y1); ctx.stroke()
  })
  ctx.restore()

  // ---- medians, stretched to the edges of the first and last year on the axis
  var med = util.medians(D, st)
  var spMed = st.sp ? null : util.medians(D, {mode: st.mode, sp: true})
  var edge = vals => {
    vals = vals.filter(d => d.y >= y0)
    var a = vals[0], b = vals[vals.length - 1]
    return [Object.assign({}, a, {y: a.y - .5})].concat(vals, [Object.assign({}, b, {y: b.y + .5})])
  }
  var line = d3.line().defined(d => d.ok).x(d => c.x(d.y)).y(d => c.y(d.med))
  var clip = util.clip(top, c, 'age-clip')
  var lg = top.append('g.lines').attr('clip-path', clip)
  if (spMed){
    lg.append('path').at({d: line(edge(spMed)), fill: 'none', stroke: '#fff', strokeOpacity: .85, strokeWidth: 4.2, strokeLinejoin: 'round'})
    lg.append('path').at({d: line(edge(spMed)), fill: 'none', stroke: util.NAVY, strokeWidth: 1.7, strokeDasharray: '5 3', strokeLinejoin: 'round'})
  }
  var tw = pieces.filter(p => p.c.tweet)
  var segD = p => 'M' + p.x0 + ',' + p.y0 + 'L' + p.x1 + ',' + p.y1
  lg.appendMany('path', tw).at({d: segD, stroke: '#fff', strokeWidth: 5, strokeOpacity: .9, fill: 'none'})
  lg.appendMany('path', tw).at({d: segD, stroke: util.ORANGE, strokeWidth: 2.5, fill: 'none',
    strokeDasharray: p => p.standIn ? '1.5 2.5' : null})
  lg.append('path').at({d: line(edge(med)), fill: 'none', stroke: '#fff', strokeOpacity: .85, strokeWidth: 5.5, strokeLinejoin: 'round'})
  lg.append('path').at({d: line(edge(med)), fill: 'none', stroke: '#111', strokeWidth: 2.4, strokeLinejoin: 'round'})

  // ---- right-margin labels: the medians and the world top 12 still in the group in the last year
  var ends = []
  var lastOf = vals => vals[vals.length - 1]
  if (lastOf(med).ok) ends.push({y: c.y(lastOf(med).med), x: c.width, text: 'median', cls: 'lab-median'})
  if (spMed && lastOf(spMed).ok) ends.push({y: c.y(lastOf(spMed).med), x: c.width, text: mob ? 'S&P 500' : 'S&P 500 median', cls: 'lab-sp'})
  tw.filter(p => p.b == util.Y1).forEach(p => ends.push({y: p.y1, x: c.width, text: util.shortName(p.c), cls: 'lab-tweet', co: p.c}))
  util.dodge(ends, mob ? 10.5 : 12, -4, c.height)
  var eg = top.append('g.ends')
  var leadColor = {'lab-median': '#111', 'lab-sp': util.NAVY, 'lab-tweet': util.ORANGE}
  ends.forEach(d => {
    eg.append('path.leader').at({d: 'M' + (c.width + 2) + ',' + d.y + 'L' + (c.width + 7) + ',' + d.ly})
      .st({stroke: leadColor[d.cls]})
    var tx = eg.append('text.end-label').text(d.text).at({x: c.width + 9, y: d.ly, dy: '.33em'}).classed(d.cls, true)
    if (d.co) tx.on('mousemove', () => show(d.co, util.Y1)).on('touchstart', () => show(d.co, util.Y1)).on('mouseout', hide)
  })
  // what orange means, on top of the label column
  if (ends.some(d => d.co)){
    var head = Math.max(10 - c.margin.top, d3.min(ends, d => d.ly) - 27)
    var ht = eg.append('text.label-head').at({x: c.width + 9, y: head})
    ;['world top 12', '19 Nov 2026'].forEach((s, i) => ht.append('tspan').at({x: c.width + 9, dy: i ? '1.15em' : 0}).text(s))
  }

  // ---- hover: a company line -> that company; elsewhere -> the year's medians
  var guide = top.append('line.guide').at({y1: 0, y2: c.height, stroke: '#111', strokeWidth: 1, opacity: 0})
  var hl = top.append('g.hl').attr('clip-path', clip)
  var hit = top.append('rect.hit').at({width: c.width, height: c.height, fill: 'transparent'})
  util.hover(hit, move, hide)

  function move(m){
    var tt = c.x.invert(m[0]), best = null, bd = mob ? 12 : 7
    pieces.forEach(p => {
      if (tt < p.a - .5 || tt > p.b + .5) return
      var dd = Math.abs(c.y(ageAt(p, tt)) - m[1])
      if (dd < bd){ bd = dd; best = p }
    })
    var y = util.yearAt(c, m[0])
    if (best) return show(best.c, Math.max(best.a, Math.min(best.b, y)))
    yearTip(y)
  }
  function show(co, y){
    guide.at({opacity: 0})
    hl.html('')
    pieces.filter(p => p.c == co).forEach(p => {
      hl.append('path').at({d: segD(p), stroke: '#fff', strokeWidth: 5.5, fill: 'none'})
      hl.append('path').at({d: segD(p), stroke: '#000', strokeWidth: 2.6, fill: 'none', strokeDasharray: p.standIn ? '1.5 2.5' : null})
    })
    var f = util.found(co, y, st.mode)
    var age = f == null ? '' : `<div class='tt-line'>${ent ? 'legal entity ' : ''}${y - f} years old in ${y}</div>`
    util.tt(util.companyHtml(co, y, st.mode, age))
  }
  function yearTip(y){
    hl.html('')
    guide.at({x1: c.x(y), x2: c.x(y), opacity: .6})
    var h = `<div class='tt-h'>${y}</div>`
    var m = med[y - util.Y0]
    var yrs = v => v == null ? '–' : Math.round(v) + ' yrs'
    h += util.ttRow('median age, ' + util.esc(util.groupName(st)), m.ok ? yrs(m.med) : '–')
    if (spMed) h += util.ttRow('median age, S&amp;P 500', yrs(spMed[y - util.Y0].med))
    if (m.ok){
      var old = m.cs.filter(co => util.found(co, y, st.mode) != null)
        .sort((a, b) => util.found(a, y, st.mode) - util.found(b, y, st.mode))[0]
      h += `<div class='tt-note'>oldest: ${util.esc(util.shortName(old))}, ${ent ? 'formed' : 'founded'} ${util.found(old, y, st.mode)}</div>`
    }
    var fl = util.flag(D, y, st)
    if (fl) h += `<div class='tt-note'>${util.flagText(fl, y, st)}</div>`
    util.tt(h)
  }
  function hide(){ hl.html(''); guide.at({opacity: 0}); util.ttHide() }
  util.flagNote(sec, D, st)
}
