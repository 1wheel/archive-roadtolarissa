// More charts: district students by grade in 2005, 2015, 2025, with an inset of
// 12th graders per 100 eighth graders four years earlier (a11) and the 9th/8th ratio note (a3)
window.drawGradeProfile = function(data){
  if (!data.a4 || !data.a11 || !data.a3) return
  var mob = util.isMobile()
  var c = util.chart('.c-grade-profile .chart', mob ? 300 : 320, {left: 44, right: 40, top: 12, bottom: 24})
  var GR = util.GR, YEARS = [2005, 2015, 2025]
  var COL = {2005: '#c9c9c9', 2015: '#b5b5b5', 2025: util.NAVY}

  var byKey = {}
  data.a4.forEach(d => byKey[d.year + '-' + d.grade] = d)
  var series = YEARS.map(year => ({year, vals: GR.map((g, i) => ({i, g, v: byKey[year + '-' + g].doe}))}))

  c.x = d3.scaleLinear().domain([0, 12]).range([0, c.width])
  c.y.domain([0, 120000])
  c.xAxis.scale(c.x).tickValues(d3.range(13)).tickFormat(i => mob && i % 2 && i != 9 ? '' : GR[i])
  c.yAxis.ticks(6).tickFormat(d => d ? util.fk(d) : 0)
  d3.drawAxis(c)
  util.ggPlot(c)

  var X = d => c.x(d.i), Y = d => c.y(d.v)
  var line = d3.line().x(X).y(Y)
  var lineG = c.svg.append('g')
  series.forEach(s => {
    var navy = s.year == 2025
    lineG.append('path').at({d: line(s.vals), fill: 'none', stroke: COL[s.year], strokeWidth: navy ? 2.5 : 2})
    lineG.appendMany('circle', s.vals).at({cx: X, cy: Y, r: navy ? 2.6 : 2, fill: COL[s.year]})
  })

  // end labels at 12th grade, nudged apart (2015 and 2025 end 2,000 students apart)
  var ends = series.map(s => ({year: s.year, y: c.y(s.vals[12].v)})).sort((a, b) => a.y - b.y)
  for (var k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 13)
  ends.forEach(e => c.svg.append('text.end-label')
    .at({x: c.width + 6, y: e.y, dy: '.33em', fill: e.year == 2025 ? util.NAVY : '#888'})
    .st({fontWeight: e.year == 2025 ? 600 : 400}).text(e.year))

  // 9th / 8th ratio callout at the 2005 ninth-grade peak (upper left of the panel is empty)
  var r3 = y => data.a3.find(d => d.year == y).ratio9to8
  var p05 = series[0].vals[9]
  util.leader(c.svg, X(p05) - 5, Y(p05), X(p05) - 16, Y(p05))
  util.note(c.svg, X(p05) - 20, Y(p05) + 1,
    ['9th grade ÷ 8th grade', r3(2005).toFixed(2) + ' in 2005, ' + r3(2025).toFixed(2) + ' in 2025'], {anchor: 'end'})

  // inset in the empty band below 40k: 12th graders per 100 eighth graders four years earlier
  var rows = data.a11.filter(d => d.year >= 2009 && d.year <= 2025)
  var ix0 = c.x(.25), ix1 = c.x(mob ? 8.6 : 8), iy0 = c.y(41000), iy1 = c.height - 6
  var ins = c.svg.append('g').translate([ix0, iy0])
  var iw = ix1 - ix0, ih = iy1 - iy0
  ins.append('rect').at({x: -6, y: -4, width: iw + 12, height: ih + 6, fill: '#fff'})
  var pad = {l: 26, r: 30, t: 44, b: 14}
  var ix = d3.scaleLinear().domain([2009, 2025]).range([pad.l, iw - pad.r])
  var iy = d3.scaleLinear().domain([70, 115]).range([ih - pad.b, pad.t])
  ins.append('text').at({x: 0, y: 6}).st({fontSize: 11, fontWeight: 600, fill: '#333'})
    .text('12th graders per 100 8th graders')
  ins.append('text').at({x: 0, y: 19}).st({fontSize: 10.5, fill: '#888'})
    .text('four years earlier, 2009-2025')
  ;[80, 100].forEach(v => ins.append('text').at({x: pad.l - 4, y: iy(v), dy: '.33em', textAnchor: 'end'})
    .st({fontSize: 10, fill: '#8a8a8a'}).text(v))
  ;[2009, 2025].forEach(yr => ins.append('text').at({x: ix(yr), y: ih - 1, textAnchor: 'middle'})
    .st({fontSize: 10, fill: '#8a8a8a'}).text(yr))
  ins.append('path').at({d: `M${pad.l},${iy(100)}H${iw - pad.r}`, stroke: '#555', strokeWidth: 1, strokeDasharray: '2 2'})
  var iline = d3.line().x(d => ix(d.year)).y(d => iy(d.doe_ratio*100))
  ins.append('path').at({d: iline(rows), fill: 'none', stroke: util.NAVY, strokeWidth: 2})
  var first = rows.find(d => d.doe_ratio >= 1), last = rows[rows.length - 1]
  ins.append('circle').at({cx: ix(last.year), cy: iy(last.doe_ratio*100), r: 2.6, fill: util.NAVY})
  ins.append('text.annotation').at({x: ix(last.year) + 5, y: iy(last.doe_ratio*100), dy: '.33em'}).text(Math.round(last.doe_ratio*100))
  ins.append('circle').at({cx: ix(first.year), cy: iy(first.doe_ratio*100), r: 2.6, fill: util.NAVY})
  util.note(ins, Math.max(ix(first.year), 80), iy(first.doe_ratio*100) - 11, 'First above 100 in ' + first.year, {anchor: 'middle'})

  // hover: inset by year, main panel by grade
  var hl = c.svg.append('path').at({stroke: '#555', strokeWidth: 1, pointerEvents: 'none', opacity: 0})
  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var m = d3.mouse(this), i = Math.max(0, Math.min(12, Math.round(c.x.invert(m[0]))))
      hl.at({d: `M${c.x(i)},0V${c.height}`, opacity: 1})
      util.tt(`<div class='tt-h'>${util.gradeName(GR[i])} grade, district schools</div>` +
        series.slice().reverse().map(s => util.ttRow('Fall ' + s.year, util.f(s.vals[i].v), COL[s.year])).join('') +
        util.ttRow('Change since 2005', util.pct((series[2].vals[i].v/series[0].vals[i].v - 1)*100, 0)))
    })
    .on('mouseout', () => { hl.at({opacity: 0}); util.ttHide() })
  var ihl = ins.append('path').at({stroke: '#555', strokeWidth: 1, pointerEvents: 'none', opacity: 0})
  ins.append('rect').at({x: -6, y: -4, width: iw + 12, height: ih + 6, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      hl.at({opacity: 0})
      var yr = Math.round(ix.invert(d3.mouse(this)[0])), d = rows.find(r => r.year == yr)
      if (!d) return ihl.at({opacity: 0})
      ihl.at({d: `M${ix(yr)},${pad.t - 4}V${ih - pad.b}`, opacity: 1})
      util.tt(`<div class='tt-h'>Fall ${yr} (${util.sy(yr)})</div>` +
        util.ttRow('District 12th grade', util.f(d.doe_g12)) +
        util.ttRow('8th grade, fall ' + (yr - 4), util.f(d.doe_g8_4yrs)) +
        util.ttRow('Per 100 8th graders', Math.round(d.doe_ratio*100), util.NAVY))
    })
    .on('mouseout', () => { ihl.at({opacity: 0}); util.ttHide() })
  ins.raise()
}
