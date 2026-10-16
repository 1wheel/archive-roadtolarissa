// Correlation matrices: raw, after minutes (residuals from a linear fit on minutes), and
// after minutes + season + playoffs (Pearson residuals from the count models). Then the
// per-season residual correlations of the three stats, to see whether the structure moved.
window.drawCorr = function(games, res){
  var sel = d3.select('.c-corr .chart').html('')
  if (!sel.node()) return
  sel.append('div.title').text('Correlation between the counting stats, before and after controlling for minutes')
  sel.append('div.sub').text('Left: raw. Middle: residuals after minutes. Right: residuals after minutes, season and playoffs (the residual correlations the count model uses to pair the three stats).')

  var isMobile = util.isMobile(sel)
  var totalWidth = util.chartWidth(sel)
  var mats = [
    {label: 'raw', stats: res.corr.stats, m: res.corr.raw},
    {label: 'after minutes', stats: res.corr.stats_partial, m: res.corr.partial_min},
    {label: 'after minutes, season, playoffs', stats: res.corr.stats_partial, m: res.corr.partial_full},
  ]
  var row = sel.append('div.row')
  var pw = isMobile ? Math.min(totalWidth, 360) : Math.floor((totalWidth - 44) / 3)
  var div = d3.scaleLinear().domain([-0.7, 0, 0.7]).range(['#c0392b', '#ffffff', '#1d3557']).clamp(true)
  var NAMES = {mp: 'min', pts: 'pts', reb: 'reb', ast: 'ast', stl: 'stl', blk: 'blk', tov: 'tov', fga: 'fga', fta: 'fta'}

  mats.forEach(function(mt){
    var n = mt.stats.length
    var margin = {top: 28, right: 2, bottom: 2, left: 30}
    var cell = Math.floor((pw - margin.left - margin.right) / n)
    var size = cell * n
    var c = d3.conventions({sel: row.append('div'), totalWidth: size + margin.left + margin.right, height: size, margin: margin})
    var cells = []
    mt.stats.forEach(function(a, i){ mt.stats.forEach(function(b, j){ cells.push({a: a, b: b, i: i, j: j, v: mt.m[i][j]}) }) })
    c.svg.appendMany('rect', cells)
      .at({x: function(d){ return d.j * cell + 0.5 }, y: function(d){ return d.i * cell + 0.5 }, width: cell - 1, height: cell - 1,
           fill: function(d){ return d.i === d.j ? '#f4f4f4' : div(d.v) }})
      .on('mousemove', function(d){ if (d.i !== d.j) util.showTip('<b>' + NAMES[d.a] + ' × ' + NAMES[d.b] + '</b>: ' + d.v.toFixed(2) + '<div class="tt-sub">' + mt.label + '</div>') })
      .on('mouseout', util.hideTip)
    c.svg.appendMany('text', cells.filter(function(d){ return d.i !== d.j }))
      .at({x: function(d){ return d.j * cell + cell / 2 }, y: function(d){ return d.i * cell + cell / 2 + 3 }, textAnchor: 'middle',
           fontSize: cell < 26 ? 8 : 9.5, fill: function(d){ return Math.abs(d.v) > 0.4 ? '#fff' : '#333' }, pointerEvents: 'none'})
      .text(function(d){ return (d.v < 0 ? '−' : '') + Math.abs(d.v).toFixed(2).replace(/^0/, '') })
    c.svg.appendMany('text', mt.stats).at({x: function(d, i){ return i * cell + cell / 2 }, y: -4, textAnchor: 'middle', fontSize: 10, fill: '#666'}).text(function(d){ return NAMES[d] })
    c.svg.appendMany('text', mt.stats).at({x: -4, y: function(d, i){ return i * cell + cell / 2 + 3 }, textAnchor: 'end', fontSize: 10, fill: '#666'}).text(function(d){ return NAMES[d] })
    c.svg.append('text.panel-title').text(mt.label).at({x: -margin.left + 2, y: -17, fontSize: 11.5})
  })

  // ---- per-season residual correlations ----
  sel.append('div.title').st({marginTop: '26px'}).text('The same three pairs, season by season, after minutes')
  sel.append('div.sub').text('Residual correlation within each season (regular season and playoffs together). Shaded bands are the eras.')
  var pairs = [{key: 'pts_ast', label: 'pts × ast', color: '#c0392b'}, {key: 'reb_ast', label: 'reb × ast', color: '#1d3557'}, {key: 'pts_reb', label: 'pts × reb', color: '#999'}]
  var ps = res.per_season
  var c = d3.conventions({sel: sel.append('div'), totalWidth: Math.min(totalWidth, 700), height: 190, margin: {top: 20, right: 70, bottom: 30, left: 40}})
  c.x = d3.scaleLinear().domain([2003, 2026]).range([0, c.width])
  c.y = d3.scaleLinear().domain([-0.45, 0.45]).range([c.height, 0])
  c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8).tickFormat(d3.format('d'))
  c.yAxis = d3.axisLeft(c.y).ticks(4).tickFormat(d3.format('+.1f'))
  d3.drawAxis(c)
  util.ggPlot(c)
  // eras
  var eras = [{k: 'CLE1', a: 2003, b: 2010}, {k: 'MIA', a: 2010, b: 2014}, {k: 'CLE2', a: 2014, b: 2018}, {k: 'LAL', a: 2018, b: 2026}]
  c.svg.appendMany('rect.era', eras).at({x: function(d){ return c.x(d.a) }, width: function(d){ return c.x(d.b) - c.x(d.a) }, y: 0, height: c.height,
    fill: function(d){ return util.ERA_COLORS[d.k] }, opacity: 0.07})
  c.svg.appendMany('text.axis-label', eras).text(function(d){ return util.ERA_LABELS[d.k].split(' ')[0] })
    .at({x: function(d){ return c.x((d.a + d.b) / 2) }, y: c.height - 5, textAnchor: 'middle'})
  c.svg.append('line').at({x1: 0, x2: c.width, y1: c.y(0), y2: c.y(0), stroke: '#999', strokeWidth: 1})
  pairs.forEach(function(pr){
    var line = d3.line().x(function(d){ return c.x(+d.season.slice(0, 4) + 0.5) }).y(function(d){ return c.y(d[pr.key]) })
    c.svg.append('path').at({d: line(ps), fill: 'none', stroke: pr.color, strokeWidth: 1.6})
    c.svg.appendMany('circle', ps).at({cx: function(d){ return c.x(+d.season.slice(0, 4) + 0.5) }, cy: function(d){ return c.y(d[pr.key]) }, r: 2.5, fill: pr.color})
      .on('mousemove', function(d){ util.showTip('<b>' + d.season + '</b> ' + pr.label + ': ' + d3.format('+.2f')(d[pr.key]) + '<div class="tt-sub">' + d.n + ' games · ' + d.pts + ' / ' + d.reb + ' / ' + d.ast + ' per game</div>') })
      .on('mouseout', util.hideTip)
    var last = ps[ps.length - 1]
    c.svg.append('text.annotation').text(pr.label).at({x: c.width + 6, y: c.y(last[pr.key]) + 4, fill: pr.color, fontSize: 11})
  })
  c.svg.append('text.axis-label').text('residual correlation').at({x: -34, y: -8})
}
