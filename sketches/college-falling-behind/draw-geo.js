// Teachers by place: median earnings percentile of BA+ teachers by state (fill) and metro
// (circles at CBSA population centroids), ranked against local or all-US full-time workers,
// for 2000, 2020-24 or the change. Below: metros, 2000 vs 2024, with a y = x line.
var geoState = {rank: 'loc', period: '2024'}

window.drawGeo = function(data){
  var geo = data.geo, us = data.us
  var sectionSel = d3.select('.c-geo'), mapSel = sectionSel.select('.chart.map'), scSel = sectionSel.select('.chart.mscatter')
  var w = util.width(mapSel, 760), mobile = w < 560
  var stateById = {}
  geo.states.forEach(d => stateById[d3.format('02')(d.id)] = d)
  var feats = topojson.feature(us, us.objects.states).features.filter(f => stateById[f.id])
  feats.forEach(f => { f.d = stateById[f.id]; f.d.name = f.properties.name })
  var metros = geo.metros.slice().sort((a, b) => b.pop - a.pop)
  metros.forEach(d => d.short = d.name.split(/[-,]/)[0] + ', ' + d.name.split(', ')[1].slice(0, 2))

  var val = (d, k, p) => p == 'change' ? d[k][1] - d[k][0] : d[k][p == '2000' ? 0 : 1]
  var navy = util.navy, warm = '#c0603a', mid = '#f3f1ee'
  var colorLevel = d3.scaleLinear().domain([.25, .5, .75]).range([warm, mid, navy]).interpolate(d3.interpolateLab).clamp(true)
  var colorChange = d3.scaleLinear().domain([-.25, 0, .25]).range([warm, mid, navy]).interpolate(d3.interpolateLab).clamp(true)
  var color = v => (geoState.period == 'change' ? colorChange : colorLevel)(v)

  // ---- map
  var mh = Math.round(w*.62)
  var c = util.conv(mapSel, w, mh, {top: 0, right: 0, bottom: 0, left: 0})
  var proj = d3.geoAlbersUsa().fitSize([w, mh], {type: 'FeatureCollection', features: feats})
  var path = d3.geoPath(proj)
  var tt = mapSel.node().__tt || (mapSel.node().__tt = util.tooltip(mapSel))
  var r = d3.scaleSqrt().domain([0, 2e7]).range([0, mobile ? 11 : 17])
  metros.forEach(d => d.xy = proj([d.lon, d.lat]))

  var stateSel = c.svg.append('g').appendMany('path.state', feats).at({d: path, stroke: '#fff', strokeWidth: .7})
  var metroSel = c.svg.append('g').appendMany('circle.metro', metros.filter(d => d.xy))
    .at({cx: d => d.xy[0], cy: d => d.xy[1], r: d => Math.max(1.8, r(d.pop)), stroke: '#333', strokeWidth: .5})
  var hlPath = c.svg.append('path.hl').at({fill: 'none', stroke: '#111', strokeWidth: 1.6})
  var hlDot = c.svg.append('circle.hl').at({r: 0, fill: 'none', stroke: '#111', strokeWidth: 1.6})

  var f1 = d => util.pt(d), sg = d => util.signed(d)
  function ttHtml(d, isMetro){
    var row = (lab, k) => '<tr' + (k == geoState.rank ? ' class="tt-on"' : '') + '><td>' + lab + '</td><td>' + f1(d[k][0]) + '</td><td>' + f1(d[k][1]) + '</td><td>' + sg(d[k][1] - d[k][0]) + '</td></tr>'
    return '<div class="tt-title">' + esc(d.name) + '</div>' +
      '<table class="tt-tab"><tr><td>teachers with a degree</td><td>2000</td><td>2024</td><td>chg</td></tr>' +
      row('percentile vs local workers', 'loc') + row('percentile vs all US workers', 'nat') +
      '<tr><td>median weekly pay, 2025 $</td><td>' + d3.format(',')(d.ew[0]) + '</td><td>' + d3.format(',')(d.ew[1]) + '</td><td></td></tr>' +
      '<tr><td>college share of local workers</td><td>' + util.pct(d.col[0]) + '</td><td>' + util.pct(d.col[1]) + '</td><td></td></tr></table>' +
      '<div class="tt-note">' + d3.format(',')(d.n_t[0]) + ' / ' + d3.format(',')(d.n_t[1]) + ' teachers sampled' +
      (isMetro && Math.min(d.cov[0], d.cov[1]) < .9 ? ' · PUMAs cover ' + util.pct(Math.min(d.cov[0], d.cov[1])) + ' of the metro' : '') + '</div>'
  }
  function over(d, isMetro){
    var m = d3.mouse(mapSel.node())
    if (isMetro){ hlDot.at({cx: d.xy[0], cy: d.xy[1], r: Math.max(1.8, r(d.pop)) + 2.5}); hlPath.at({d: null}) }
    else { hlPath.at({d: path(d)}); hlDot.at({r: 0}) }
    tt.show(ttHtml(isMetro ? d : d.d, isMetro), m[0], m[1])
  }
  function out(){ hlPath.at({d: null}); hlDot.at({r: 0}); tt.hide() }
  stateSel.on('mousemove', d => over(d, false)).on('touchstart', d => over(d, false)).on('mouseleave', out)
  metroSel.on('mousemove', d => over(d, true)).on('touchstart', d => over(d, true)).on('mouseleave', out)

  // legend: fixed-size svg, only the tick text changes
  var legSel = sectionSel.select('.map-legend').html('').append('span')
  legSel.append('span.leg-label').text('teachers’ percentile')
  var lw = mobile ? 120 : 150, lsvg = legSel.append('svg').at({width: lw + 24, height: 30})
  var gid = 'geo-grad'
  var grad = lsvg.append('defs').append('linearGradient#' + gid)
  ;[0, .5, 1].forEach(t => grad.append('stop').at({offset: t, stopColor: [warm, mid, navy][t*2]}))
  lsvg.append('rect').at({x: 12, y: 4, width: lw, height: 8, fill: 'url(#' + gid + ')', stroke: '#ccc', strokeWidth: .5})
  var legTicks = lsvg.appendMany('text.leg-tick', [0, .5, 1]).at({x: t => 12 + t*lw, y: 26, textAnchor: 'middle'})

  // ---- metro scatter, 2000 vs 2024
  var sw = Math.min(w, 520), margin = {top: 12, right: 12, bottom: 40, left: 44}
  var side = sw - margin.left - margin.right
  var s = util.conv(scSel, sw, side, margin)
  var stt = scSel.node().__tt || (scSel.node().__tt = util.tooltip(scSel))
  s.x.domain([.3, .9]); s.y.domain([.3, .9])
  var ticks = [.3, .4, .5, .6, .7, .8, .9]
  util.chrome(s, ticks, ticks, d => Math.round(d*100), d => Math.round(d*100))
  s.svg.append('path').at({d: 'M' + s.x(.3) + ',' + s.y(.3) + 'L' + s.x(.9) + ',' + s.y(.9), stroke: '#999', strokeWidth: 1, strokeDasharray: '4 3', fill: 'none'})
  s.svg.append('text.annotation.ref-label').text('same rank as 2000').at({transform: 'translate(' + (s.x(.32) - 5) + ',' + (s.y(.32) - 5) + ') rotate(-45)'})
  s.svg.append('text.axis-title').at({x: s.width, y: s.height + 34, textAnchor: 'end'}).text('teachers’ percentile, 2000 →')
  var yTitle = s.svg.append('text.axis-title').at({x: 6, y: 14})
  var sr = d3.scaleSqrt().domain([0, 2e7]).range([0, mobile ? 9 : 13])
  var sdots = s.svg.append('g').appendMany('circle.dot', metros)
    .at({r: d => Math.max(1.5, sr(d.pop)), fill: d => util.shareColor(d.col[1]), stroke: '#fff', strokeWidth: .6, fillOpacity: .9})
  var shl = s.svg.append('circle.hl').at({r: 0, fill: 'none', stroke: '#111', strokeWidth: 1.6})
  var labelG = s.svg.append('g.labels')
  util.legend(sectionSel.select('.sc-legend').html('').append('span.leg-wrap'), mobile ? 110 : 150)
  sectionSel.select('.sc-legend .leg-wrap').insert('span.leg-label', ':first-child').text('college share of local workers, 2024')

  function render(animate){
    var k = geoState.rank, p = geoState.period
    stateSel.at({fill: f => color(val(f.d, k, p))})
    metroSel.at({fill: d => color(val(d, k, p))})
    var tv = p == 'change' ? [-.25, 0, .25] : [.25, .5, .75]
    legTicks.text((t, i) => p == 'change' ? util.signed(tv[i]).replace('.0', '') : Math.round(tv[i]*100))
    out()

    yTitle.text('↑ teachers’ percentile, 2024, vs ' + (k == 'loc' ? 'local' : 'all US') + ' workers')
    var X = d => s.x(d[k][0]), Y = d => s.y(d[k][1])
    ;(animate ? sdots.transition().duration(600) : sdots).at({cx: X, cy: Y})
    // label the extremes among metros with 200+ sampled teachers in both periods
    var big = metros.filter(d => d.n_t[0] >= 200 && d.n_t[1] >= 200)
    var by = f => big.slice().sort((a, b) => f(a) - f(b))
    var picks = [by(d => -d[k][1])[0], by(d => -d[k][1])[1], by(d => d[k][1])[0], by(d => d[k][1])[1], by(d => d[k][1] - d[k][0])[0],
      by(d => d[k][0] - d[k][1])[0], by(d => -d[k][0])[0], by(d => d[k][0])[0]]
    if (!mobile) picks = picks.concat(metros.filter(d => d.id == 12540 || d.id == 41940 || d.id == 35620))
    picks = picks.filter((d, i) => picks.indexOf(d) == i)
    var lab = labelG.html('').appendMany('text.annotation', picks).text(d => d.short)
    util.placeLabels(lab, s, d => {
      var right = X(d) < s.width*.55
      return [X(d), Y(d), right ? 8 : -8, right ? 'start' : 'end', 4]
    }, false)
    if (animate) lab.st({opacity: 0}).transition().delay(450).duration(200).st({opacity: 1})
    shl.at({r: 0}); stt.hide()
    util.hover(s, metros, d => [X(d), Y(d)], function(d){
      shl.at({cx: X(d), cy: Y(d), r: Math.max(1.5, sr(d.pop)) + 2.5})
      stt.show(ttHtml(d, true), X(d) + s.margin.left, Y(d) + s.margin.top)
    }, function(){ shl.at({r: 0}); stt.hide() })
  }

  util.seg(sectionSel, geoState, () => render(true))
  render(false)
}
