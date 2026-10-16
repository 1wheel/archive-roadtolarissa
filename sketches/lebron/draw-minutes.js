// Points and assists against minutes played, one dot per game coloured by era, with the
// count model's fitted mean for each era (its season effects averaged within the era).
window.drawMinutes = function(games, res){
  var sel = d3.select('.c-minutes .chart').html('')
  if (!sel.node()) return
  sel.append('div.title').text('Points and assists against minutes, by era')
  sel.append('div.sub').text('One dot per game. Lines: the negative binomial model’s mean at each minute total, per era (regular season).')

  var isMobile = util.isMobile(sel)
  var totalWidth = util.chartWidth(sel)
  var row = sel.append('div.row')
  var pw = isMobile ? totalWidth : Math.floor((totalWidth - 30) / 2)
  var eraOf = res.era_of_season
  var ERAS = ['CLE1', 'MIA', 'CLE2', 'LAL']
  // deterministic jitter from the date string
  function hash(s){ var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003; return h / 1000003 - 0.5 }

  ;[{key: 'pts', label: 'points', max: 62}, {key: 'ast', label: 'assists', max: 20}].forEach(function(pn){
    var c = d3.conventions({sel: row.append('div'), totalWidth: pw, height: isMobile ? 230 : 270, margin: {top: 24, right: 10, bottom: 36, left: 36}})
    c.x = d3.scaleLinear().domain([10, 56]).range([0, c.width])
    c.y = d3.scaleLinear().domain([0, pn.max]).range([c.height, 0])
    c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8)
    c.yAxis = d3.axisLeft(c.y).ticks(5)
    d3.drawAxis(c)
    util.ggPlot(c)

    c.svg.appendMany('circle', games)
      .at({cx: function(d){ return c.x(d.mp) }, cy: function(d){ return c.y(d[pn.key] + hash(d.d + pn.key) * 0.8) }, r: isMobile ? 1.6 : 2,
           fill: function(d){ return util.ERA_COLORS[eraOf[d.s + '-' + String(d.s + 1).slice(2)]] || '#999' }, opacity: 0.35})
      .on('mousemove', function(d){ util.showTip(util.gameTip(d)) })
      .on('mouseout', util.hideTip)

    ERAS.forEach(function(e){
      var pts = res.curves[pn.key][e]
      var line = d3.line().x(function(d){ return c.x(d[0]) }).y(function(d){ return c.y(d[1]) })
      c.svg.append('path').at({d: line(pts), fill: 'none', stroke: util.ERA_COLORS[e], strokeWidth: 2.2})
        .st({paintOrder: 'stroke'})
    })
    var lx = 4, ly = 13
    ERAS.forEach(function(e){
      var t = c.svg.append('text.annotation').text(util.ERA_LABELS[e]).at({x: lx, y: ly, fill: util.ERA_COLORS[e], fontSize: 10})
      var w = t.node().getComputedTextLength()
      if (lx + w > c.width - 4){ lx = 4; ly += 14; t.at({x: lx, y: ly}) }
      lx += w + 12
    })
    c.svg.append('text.panel-title').text(pn.label + ' vs minutes').at({x: 0, y: -10})
    c.svg.append('text.axis-label').text('minutes played').at({x: c.width, y: c.height + 30, textAnchor: 'end'})
  })
}
