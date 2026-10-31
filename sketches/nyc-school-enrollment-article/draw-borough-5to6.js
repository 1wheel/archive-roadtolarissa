// Main story: average 5th->6th change by borough, stacked bar per borough (a1.boroughs).
// drawBoroughYears (More charts): one small panel per borough by 6th-grade year (a13).
window.drawBorough5to6 = function(data){
  if (!data.a1 || !data.a13) return
  var mob = util.isMobile()
  var C = {district: util.GREY, charter: util.NAVY, private: util.LIGHT}
  var SHORT = {'Staten Island': mob ? 'Staten Is.' : 'Staten Island'}
  var nm = b => SHORT[b] || b

  // DOE here is geographic-district schools only (District 75/79 listed separately in a1)
  var B = data.a1.boroughs.map(d => Object.assign({}, d, {net: d.doe56 + d.charter56 + d.private56}))
    .sort((a, b) => a.doe56 - b.doe56)
  var totDoe = d3.sum(B, d => d.doe56), totCharter = d3.sum(B, d => d.charter56)
  B.forEach(d => { d.shareDoe = d.doe56 / totDoe; d.shareCharter = d.charter56 / totCharter })

  // ---- top: average stacked bars ----
  var c = util.chart('.c-borough-5to6 .chart', mob ? 220 : 240, {left: mob ? 44 : 48, right: 10, top: 14, bottom: 22})
  c.x = d3.scaleBand().domain(B.map(d => d.boro)).range([0, c.width]).paddingInner(.3).paddingOuter(.15)
  c.y.domain([-1420, 1050])
  c.xAxis = d3.axisBottom(c.x).tickFormat(nm)
  c.yAxis.tickValues([-1200, -800, -400, 0, 400, 800]).tickFormat(v => (v > 0 ? '+' : v < 0 ? '−' : '') + util.f(Math.abs(v)))
  d3.drawAxis(c)
  util.ggPlot(c, {noX: true})
  // borough names sit at the top of the panel's bottom edge; move x axis to the bottom
  c.svg.selectAll('.x text').st({fill: '#555', fontSize: mob ? 10.5 : 11.5})
  c.svg.append('path.zero').at({d: `M0,${c.y(0)}H${c.width}`})

  var bw = c.x.bandwidth()
  var col = c.svg.appendMany('g', B).translate(d => [c.x(d.boro), 0])
  var segs = d => [
    {k: 'district', y0: 0, y1: d.doe56},
    {k: 'charter', y0: 0, y1: d.charter56},
    {k: 'private', y0: d.charter56, y1: d.charter56 + d.private56},
  ]
  col.appendMany('rect', segs)
    .at({x: 0, width: bw, y: s => c.y(Math.max(s.y0, s.y1)), height: s => Math.abs(c.y(s.y0) - c.y(s.y1)), fill: s => C[s.k]})
  // net tick, a little wider than the bar
  col.append('path').at({d: d => `M-3,${c.y(d.net)}H${bw + 3}`, stroke: '#000', strokeWidth: 2.5})
  // district loss value under each bar
  col.append('text').at({x: bw/2, y: d => c.y(d.doe56) + 12, textAnchor: 'middle'}).st({fontSize: mob ? 10 : 11, fill: '#666'})
    .text(d => util.fs(d.doe56))

  // direct labels inside the Bronx bar
  var bx = B.find(d => d.boro == 'Bronx'), gx = c.x('Bronx')
  var inBar = (y, t, fill, w) => col.filter(d => d == bx).append('text')
    .at({x: bw/2, y, dy: '.33em', textAnchor: 'middle'}).st({fill, fontSize: mob ? 10 : 11, fontWeight: w || 400}).text(t)
  inBar(c.y(bx.charter56/2), 'Charter', '#fff', 600)
  inBar(c.y(bx.charter56 + bx.private56/2), 'Private', util.NAVY)
  inBar(c.y(bx.net) + 12, 'Net ' + util.fs(bx.net), '#000', 600)
  inBar(c.y(bx.doe56 * .62), 'District', '#444', 600)
  inBar(c.y(bx.doe56 * .62) + 14, Math.round(bx.shareDoe * 100) + '% of city', '#444')
  inBar(c.y(bx.doe56 * .62) + 27, 'district loss', '#444')

  col.append('rect').at({x: -c.x.step() * c.x.paddingInner()/2, width: c.x.step(), y: 0, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => util.tt(
      `<div class='tt-h'>${d.boro}, average 5th to 6th grade</div>` +
      util.ttRow('District schools', util.fs(d.doe56), C.district) +
      util.ttRow('Charter', util.fs(d.charter56), C.charter) +
      util.ttRow('Private', util.fs(d.private56), C.private) +
      util.ttRow('<b>Net</b>', '<b>' + util.fs(d.net) + '</b>') +
      `<div class='tt-note'>District loss is ${util.pct(100 * d.doe56 / d.doe5)} of ${util.f(d.doe5)} 5th graders, ` +
      `${Math.round(d.shareDoe*100)}% of the citywide district loss. Charter gain is ${Math.round(d.shareCharter*100)}% of the citywide charter gain. ` +
      `District 75/79 (not shown) ${util.fs(d.d75_56)}.</div>`))
    .on('mouseout', util.ttHide)
}

// More charts: one small panel per borough, district change (grey) and charter change (navy) by 6th-grade year.
// a13 'fall' is the 5th-grade fall; plotted at fall + 1, the fall the class reached 6th grade.
// 2016 and 2017 have no school-level file; 2020 (first pandemic fall) was left out of the school-level averages.
window.drawBoroughYears = function(data){
  if (!data.a1 || !data.a13) return
  var mob = util.isMobile()
  var C = {district: util.GREY, charter: util.NAVY}
  var order = data.a1.boroughs.slice().sort((a, b) => a.doe56 - b.doe56).map(d => d.boro)
  var rows = data.a13.map(d => Object.assign({}, d, {year: d.fall + 1}))
  var years = d3.range(2014, 2026), NODATA = [2016, 2017, 2020]

  var wrap = d3.select('.c-borough-years .chart').html('')
  wrap.append('div.key').html(
    `<span class='k' style='background:${C.district}'></span>District schools` +
    `<span class='k' style='background:${C.charter}'></span>Charter schools` +
    `<span class='k hatch'></span>Year not counted`)
  var pw = wrap.node().getBoundingClientRect().width
  var ncol = mob ? 2 : 5, gap = 14, left = mob ? 40 : 44, right = 8
  var cellW = (pw - left - right - gap * (ncol - 1)) / ncol
  var ph = mob ? 110 : 120, titleH = 18, axisH = 18, rowH = titleH + ph + axisH + 10
  var nrow = Math.ceil(order.length / ncol)
  var svg = wrap.append('svg').at({width: pw, height: nrow * rowH})
  // raw .attr: jetpack's .at would kebab-case patternUnits/patternTransform
  svg.append('defs').append('pattern').attr('id', 'b56-hatch').attr('width', 4).attr('height', 4)
    .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
    .append('path').attr('d', 'M0,0V4').attr('stroke', '#c4c8cc').attr('stroke-width', 1.5)

  var x = d3.scaleBand().domain(years).range([0, cellW]).paddingInner(.22).paddingOuter(.1)
  var y = d3.scaleLinear().domain([-2500, 1000]).range([ph, 0])
  var xbw = x.bandwidth(), hw = xbw/2

  order.forEach((boro, i) => {
    var ci = i % ncol, ri = Math.floor(i / ncol)
    var g = svg.append('g').translate([left + ci * (cellW + gap), ri * rowH + titleH])
    var p = {svg: g, x, y, width: cellW, height: ph}
    g.append('text').at({x: 0, y: -6}).st({fontSize: 12, fontWeight: 600, fill: boro == 'Bronx' ? util.NAVY : '#333'}).text(boro)

    g.append('rect.bg-rect').at({width: cellW, height: ph, fill: '#EAECED'})
    util.pandemicBand(p, [2021, 2022])
    NODATA.forEach(yr => g.append('rect').at({x: x(yr) - x.step() * x.paddingInner()/2, width: x.step(), height: ph, fill: 'url(#b56-hatch)'}))
    ;[-2000, -1000, 0, 1000].forEach(v => {
      g.append('path').at({d: `M0,${y(v)}H${cellW}`, stroke: v ? '#fff' : '#555', strokeWidth: 1}).st({shapeRendering: 'crispEdges'})
      if (ci == 0) g.append('text').at({x: -5, y: y(v), dy: '.33em', textAnchor: 'end'}).classed('axis-t', true)
        .st({fill: '#8a8a8a', fontSize: 10.5}).text(v ? (v > 0 ? '+' : '−') + util.fk(Math.abs(v)) : 0)
    })
    ;[2014, 2020, 2025].forEach(yr => g.append('text')
      .at({x: x(yr) + xbw/2, y: ph + 13, textAnchor: 'middle'}).st({fill: '#8a8a8a', fontSize: 10.5}).text("'" + String(yr).slice(2)))

    var R = rows.filter(d => d.boro == boro)
    var bar = g.appendMany('g', R).translate(d => [x(d.year), 0])
    // district (left half) and charter (right half) side by side, each from zero
    bar.append('rect').at({width: hw, y: d => y(Math.max(0, d.doe56)), height: d => Math.abs(y(0) - y(d.doe56)), fill: C.district})
    bar.append('rect').at({x: hw, width: hw, y: d => y(Math.max(0, d.charter56)), height: d => Math.abs(y(0) - y(d.charter56)), fill: C.charter})

    bar.append('rect').at({x: -x.step() * x.paddingInner()/2, width: x.step(), height: ph, fill: 'rgba(0,0,0,0)'})
      .on('mouseover', d => util.tt(
        `<div class='tt-h'>${d.boro}, 5th grade fall ${d.fall} → 6th grade fall ${d.year}</div>` +
        util.ttRow('District schools', util.fs(d.doe56) + ' (' + util.pct(d.doe56pct) + ')', C.district) +
        util.ttRow('Charter', util.fs(d.charter56), C.charter) +
        util.ttRow('Private', util.fs(d.private56), util.LIGHT) +
        `<div class='tt-note'>${util.f(d.doe5)} district 5th graders</div>`))
      .on('mouseout', util.ttHide)

    if (boro == 'Bronx'){
      var r = R.find(d => d.year == 2021)
      if (r) util.note(g, x(2021) - 3, y(-2250), util.pct(r.doe56pct) + ' in 2021', {cls: 'dark', anchor: 'end'}).st({fontSize: 10.5})
    }
  })
}
