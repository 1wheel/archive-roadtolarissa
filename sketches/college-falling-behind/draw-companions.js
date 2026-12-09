// Long-run CPS charts (EPI CPS-ORG extracts, our calculations) plus the teacher
// breakdown from the census/ACS rebuild. Hover readouts go in a fixed-height slot
// above each chart, so nothing below moves.
var GRAY = '#8d8d8d', LIGHT = '#6f8fb8', ORANGE = '#d1603d'

function lineChart(id, years, series, opts){
  var box = d3.select('#' + id), chartSel = box.select('.chart'), readSel = box.select('.readout')
  var w = util.width(chartSel, opts.maxW || 460), mobile = w < 400
  var margin = {top: 10, right: mobile ? 14 : 70, bottom: 26, left: 40}
  var c = util.conv(chartSel, w, opts.height || 200, margin)
  c.x.domain(d3.extent(years))
  c.y.domain(opts.y)
  util.chrome(c, opts.xTicks || [1980, 1990, 2000, 2010, 2020], opts.yTicks, d => d, opts.yFmt)

  ;(opts.bands || []).forEach(b => c.svg.append('rect').at({x: c.x(b[0]) - 2, width: c.x(b[1]) - c.x(b[0]) + 4, height: c.height, fill: '#fff', opacity: .55}))
  ;(opts.vlines || []).forEach(v => c.svg.append('path').at({d: 'M' + c.x(v) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1.5, strokeDasharray: '3 3'}))
  if (opts.zero) c.svg.append('path').at({d: 'M0,' + c.y(0) + 'H' + c.width, stroke: '#999', strokeWidth: 1})

  series.forEach(s => {
    var pts = years.map((y, i) => [y, s.values[i]]).filter(d => d[1] != null)
    s.pts = pts
    // gapYears: draw those points as a dashed bridge instead of the solid line
    var gap = s.dash ? [] : opts.gapYears || [], inGap = d => gap.includes(d[0])
    c.svg.append('path').at({d: d3.line().defined(d => !inGap(d)).x(d => c.x(d[0])).y(d => c.y(d[1]))(pts),
      stroke: s.color, strokeWidth: s.dash ? 1.3 : 2, strokeDasharray: s.dash || null, fill: 'none'})
    if (gap.length) c.svg.append('path').at({d: d3.line().x(d => c.x(d[0])).y(d => c.y(d[1]))(pts.filter(d => d[0] >= gap[0] - 1 && d[0] <= gap[gap.length - 1] + 1)),
      stroke: s.color, strokeWidth: 1.3, strokeDasharray: '2 2', fill: 'none'})
    var last = pts[pts.length - 1]
    if (!mobile && s.label) s.endLabel = c.svg.append('text.annotation.end-label')
      .at({x: c.x(last[0]) + 4, y: c.y(last[1]) + 4 + (s.labelDy || 0), fill: s.color}).text(s.label)
  })
  // end labels that would touch: push apart, top to bottom
  if (opts.spreadLabels){
    var labs = series.filter(s => s.endLabel).map(s => s.endLabel).sort((a, b) => a.attr('y') - b.attr('y'))
    labs.forEach((l, i) => { if (i && l.attr('y') - labs[i - 1].attr('y') < 12) l.attr('y', +labs[i - 1].attr('y') + 12) })
  }
  ;(opts.marks || []).forEach(m => {
    c.svg.append('circle').at({cx: c.x(m.x), cy: c.y(m.y), r: 3.5, fill: '#fff', stroke: '#111', strokeWidth: 1.3})
  })
  if (opts.marksLabel) c.svg.append('text.annotation').at(opts.marksLabel.at(c)).text(opts.marksLabel.text)

  var rule = c.svg.append('path').at({stroke: '#333', strokeWidth: 1, d: null})
  var dots = c.svg.append('g').appendMany('circle', series).at({r: 0, fill: d => d.color, stroke: '#fff', strokeWidth: 1})

  function readout(i){
    var y = years[i]
    readSel.html('<b>' + y + '</b> ' + series.filter(s => s.values[i] != null && !s.noReadout).map(s =>
      '<span class="ro-item"><i style="background:' + s.color + '"></i>' + s.name + ' <b>' + opts.roFmt(s.values[i]) + '</b></span>').join(' ') +
      (opts.roExtra ? opts.roExtra(i) : ''))
  }
  readout(opts.defaultIndex != null ? opts.defaultIndex : years.length - 1)

  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove touchmove', function(){
      var mx = d3.mouse(this)[0], yr = Math.round(c.x.invert(mx))
      var i = Math.max(0, Math.min(years.length - 1, years.indexOf(Math.max(years[0], Math.min(years[years.length - 1], yr)))))
      rule.at({d: 'M' + c.x(years[i]) + ',0V' + c.height})
      dots.at({cx: c.x(years[i]), cy: s => s.values[i] == null ? -99 : c.y(s.values[i]), r: s => s.values[i] == null ? 0 : 3.5})
      readout(i)
    })
    .on('mouseleave', function(){
      rule.at({d: null}); dots.at({r: 0})
      readout(opts.defaultIndex != null ? opts.defaultIndex : years.length - 1)
    })
  return c
}

window.drawCompanions = function(data){
  var P = data.premium, G = data.gradPct, T = data.penalty, N = data.nondegree, V = data.ventiles
  var pctF = d => Math.round(d*100) + '%', pt0 = d => Math.round(d*100)
  var partial = y => y == 2026 ? ' <span class="ro-note">Jan–Oct only</span>' : y == 2025 ? ' <span class="ro-note">no October</span>' : ''

  lineChart('comp-premium', P.years, [
    {name: 'ours', label: 'ours', values: P.premium, color: util.navy},
    {name: 'EPI published', label: 'EPI', values: P.epi, color: GRAY, dash: '4 3', labelDy: 10},
  ], {y: [.2, .7], yTicks: [.2, .3, .4, .5, .6, .7], yFmt: pctF, defaultIndex: P.years.indexOf(2025), roFmt: d => '+' + Math.round(d*100) + '%', roExtra: i => partial(P.years[i])})

  lineChart('comp-pctile', G.years, [
    {name: 'BA+', label: 'BA+', values: G.ba, color: util.navy},
    {name: 'BA+ under 30', label: 'BA+ <30', values: G.ba_young, color: LIGHT},
    {name: 'BA+ teachers', label: 'teachers', values: G.teachers_nyt_ba, color: ORANGE},
    {name: 'high school only', label: 'HS only', values: G.hs, color: GRAY},
  ], {y: [.3, .8], yTicks: [.3, .4, .5, .6, .7, .8], yFmt: pt0, roFmt: d => (d*100).toFixed(1),
    defaultIndex: G.years.indexOf(2025), roExtra: i => partial(G.years[i]),
    marks: [{x: 2000, y: .6678}, {x: 2024, y: .5434}],
    marksLabel: {text: '○ NYT teachers (census/ACS)', at: c => ({x: 4, y: c.height - 6})}})

  lineChart('comp-penalty', T.years, [
    {name: 'all', label: 'all', values: T.all, color: util.navy},
    {name: 'women', label: 'women', values: T.women, color: ORANGE},
    {name: 'men', label: 'men', values: T.men, color: LIGHT},
    {name: 'EPI all', label: 'EPI', values: T.epi_all, color: GRAY, dash: '4 3', noReadout: false, labelDy: 10},
  ], {y: [-.4, .1], yTicks: [-.4, -.3, -.2, -.1, 0, .1], yFmt: d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(Math.round(d*100)) + '%',
    zero: true, defaultIndex: T.years.indexOf(2024), gapYears: [1994, 1995],
    roFmt: d => (d > 0 ? '+' : '−') + Math.abs(d*100).toFixed(1) + '%',
    roExtra: i => (T.years[i] == 1994 ? ' <span class="ro-note">imputed pay kept (no flag)</span>' :
      T.years[i] == 1995 ? ' <span class="ro-note">imputed pay kept Jan–Aug</span>' : '') + partial(T.years[i])})

  lineChart('comp-nondegree', N.years, [
    {name: 'grads in non-degree jobs', label: '', values: N.ba_nondegree_M, color: util.navy},
  ], {y: [0, 25], yTicks: [0, 5, 10, 15, 20, 25], yFmt: d => d + (d == 25 ? 'M' : ''), vlines: [1992, 2003, 2011, 2020],
    xTicks: [1990, 2000, 2010, 2020],
    roFmt: d => d.toFixed(1) + 'M',
    defaultIndex: N.years.indexOf(2025),
    roExtra: i => partial(N.years[i]) + ' <span class="ro-item">' + pctF(N.share_of_ba[i]) + ' of grads, ' + pctF(N.share_of_ft[i]) + ' of FT workers</span>'})

  drawVentiles(V)
  drawTeacherGroups(data.teachers, data.metro)
}

function drawVentiles(V){
  var box = d3.select('#comp-ventiles'), chartSel = box.select('.chart'), readSel = box.select('.readout')
  var w = util.width(chartSel, 940), mobile = w < 560
  var margin = {top: 6, right: 8, bottom: 26, left: 40}
  var c = util.conv(chartSel, w, mobile ? 180 : 220, margin)
  var x = d3.scaleBand().domain(V.years).range([0, c.width])
  var y = d3.scaleBand().domain(d3.range(20)).range([c.height, 0])
  c.svg.appendMany('rect.cell', d3.merge(V.share.map((row, i) => row.map((v, j) => ({year: V.years[i], j, v})))))
    .at({x: d => x(d.year), y: d => y(d.j), width: x.bandwidth() + .5, height: y.bandwidth() + .5, fill: d => util.shareColor(d.v)})
  c.svg.append('g').translate([0, c.height]).call(d3.axisBottom(x).tickValues(V.years.filter(y => y % 10 == 0)).tickSize(0).tickPadding(8))
  c.svg.append('g').call(d3.axisLeft(y).tickValues([0, 9, 19]).tickFormat(j => j == 0 ? 'bottom' : j == 19 ? 'top 5%' : 'middle').tickSize(0).tickPadding(4))
  c.svg.selectAll('.domain').remove()
  var hl = c.svg.append('rect').at({fill: 'none', stroke: '#111', strokeWidth: 1.5, width: x.bandwidth(), height: y.bandwidth(), opacity: 0})

  var leg = readSel
  function readout(d){
    if (!d) return leg.html('<span class="ro-item">college share of each 5% slice of full-time earners; hover a cell</span>')
    leg.html('<b>' + d.year + '</b> <span class="ro-item">earners ranked ' + (d.j*5) + '–' + (d.j*5 + 5) + 'th percentile: <b>' + Math.round(d.v*100) + '%</b> have a degree</span>')
  }
  readout(null)
  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var m = d3.mouse(this), i = Math.floor(m[0]/x.step()), j = 19 - Math.floor(m[1]/y.step())
      if (i < 0 || i >= V.years.length || j < 0 || j > 19) return
      var d = {year: V.years[i], j, v: V.share[i][j]}
      hl.at({x: x(d.year), y: y(j), opacity: 1}); readout(d)
    })
    .on('mouseleave', () => { hl.at({opacity: 0}); readout(null) })
}

function drawTeacherGroups(T, M){
  var box = d3.select('#comp-teachers'), chartSel = box.select('.chart'), readSel = box.select('.readout')
  var w = util.width(chartSel, 940), mobile = w < 560
  var k = T.k12
  var rows = [
    ['All K-12 teachers', k['2000'].college, k['2024'].college],
    ['Bachelor’s only', k['2000'].ba_only, k['2024'].ba_only],
    ['Graduate degree', k['2000'].graduate, k['2024'].graduate],
    ['Men', k['2000'].men_col, k['2024'].men_col],
    ['Women', k['2000'].women_col, k['2024'].women_col],
    ['Under 35', k['2000'].age_lt35_col, k['2024'].age_lt35_col],
    ['35–49', k['2000'].age35_49_col, k['2024'].age35_49_col],
    ['50 and over', k['2000'].age50p_col, k['2024'].age50p_col],
    ['Bakersfield (local rank)', M['12540']['2000'].teachers_col, M['12540']['2024'].teachers_col],
    ['San Jose (local rank)', M['41940']['2000'].teachers_col, M['41940']['2024'].teachers_col],
  ].map(([name, a, b]) => ({name, a, b}))

  var margin = {top: 6, right: 16, bottom: 26, left: mobile ? 150 : 190}
  var c = util.conv(chartSel, w, rows.length*24, margin)
  c.x.domain([.4, .8])
  c.y = d3.scaleBand().domain(rows.map(d => d.name)).range([0, c.height])
  util.chrome(c, [.4, .5, .6, .7, .8], [], d => Math.round(d*100), d => d)
  c.svg.selectAll('.y').remove()
  var g = c.svg.appendMany('g.row', rows).translate(d => [0, c.y(d.name) + c.y.bandwidth()/2])
  g.append('text.row-label').at({x: -8, y: 4, textAnchor: 'end'}).text(d => d.name)
  g.append('path').at({d: d => 'M' + c.x(d.a.pct) + ',0H' + c.x(d.b.pct), stroke: '#999', strokeWidth: 2})
  g.append('circle').at({cx: d => c.x(d.a.pct), r: 4.5, fill: '#fff', stroke: util.navy, strokeWidth: 1.5})
  g.append('circle').at({cx: d => c.x(d.b.pct), r: 4.5, fill: util.navy})
  var hl = c.svg.append('rect').at({x: -margin.left, width: c.width + margin.left, height: c.y.bandwidth(), fill: 'none', stroke: '#111', opacity: 0})

  function readout(d){
    if (!d) return readSel.html('<span class="ro-item"><i class="ring"></i>2000 <i style="background:' + util.navy + '"></i>2024 · median percentile among all full-time workers; metro rows rank within the metro</span>')
    readSel.html('<b>' + esc(d.name) + '</b> <span class="ro-item">' + util.pt(d.a.pct) + ' → <b>' + util.pt(d.b.pct) + '</b> (' + util.signed(d.b.pct - d.a.pct) + ' pts)' +
      (d.a.earn ? ' · median pay $' + Math.round(d.a.earn/1000) + 'K → $' + Math.round(d.b.earn/1000) + 'K (2025 $)' : '') + '</span>')
  }
  readout(null)
  g.append('rect').at({x: -margin.left, y: -c.y.bandwidth()/2, width: c.width + margin.left, height: c.y.bandwidth(), fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => { hl.at({y: c.y(d.name), opacity: 1}); readout(d) })
    .on('mouseout', () => { hl.at({opacity: 0}); readout(null) })
}
