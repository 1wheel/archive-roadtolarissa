// How close he has come: games by distance from 27/7/7 (L1 = |pts-27|+|reb-7|+|ast-7|,
// and max-abs), observed bars beside the count model's expected count at each distance.
// The games themselves are listed in the voxel section's side panel.
window.drawDistance = function(games, res){
  var sel = d3.select('.c-distance .chart').html('')
  if (!sel.node()) return
  sel.append('div.title').text('Distance from 27/7/7')
  sel.append('div.sub').text('Navy: his games. Grey: what the count model expects at that distance over the same 1,924 games; the model is a negative binomial for each stat given minutes and season, with the three stats’ residuals correlated (its numbers are in the table below).')

  var isMobile = util.isMobile(sel)
  var totalWidth = util.chartWidth(sel)
  var row = sel.append('div.row')
  var panels = [
    {key: 'l1',   label: 'L1 distance: |pts − 27| + |reb − 7| + |ast − 7|', max: 10},
    {key: 'linf', label: 'max-abs distance: largest of the three gaps',  max: 6},
  ]
  var pw = isMobile ? totalWidth : Math.floor((totalWidth - 30) / 2)
  var margin = {top: 24, right: 8, bottom: 36, left: 40}

  panels.forEach(function(pn){
    var obs = res.dist_obs[pn.key], exp = res.dist_exp[pn.key]
    var data = d3.range(0, pn.max + 1).map(function(d){ return {d: d, obs: obs[d] || 0, exp: exp[d]} })
    var beyond = d3.sum(Object.keys(obs).filter(function(k){ return +k > pn.max }), function(k){ return obs[k] })
    var c = d3.conventions({sel: row.append('div'), totalWidth: pw, height: 200, margin: margin})
    c.x = d3.scaleBand().domain(data.map(function(d){ return d.d })).range([0, c.width]).padding(0.25)
    c.y = d3.scaleLinear().domain([0, d3.max(data, function(d){ return Math.max(d.obs, d.exp) }) * 1.12]).range([c.height, 0])
    c.xAxis = d3.axisBottom(c.x)
    c.yAxis = d3.axisLeft(c.y).ticks(4)
    d3.drawAxis(c)
    util.ggPlot(c, {noX: true})
    c.svg.selectAll('.x text').at({y: 6})

    var half = c.x.bandwidth() / 2
    var g = c.svg.appendMany('g.dist', data)
      .on('mousemove', function(d){
        util.showTip('<b>distance ' + d.d + '</b>: ' + d.obs + ' games<div class="tt-sub">model expects ' + d.exp.toFixed(1) + '</div>')
      })
      .on('mouseout', util.hideTip)
    g.append('rect').at({x: function(d){ return c.x(d.d) }, width: half, y: function(d){ return c.y(d.obs) }, height: function(d){ return c.height - c.y(d.obs) }, fill: util.NAVY})
    g.append('rect').at({x: function(d){ return c.x(d.d) + half }, width: half, y: function(d){ return c.y(d.exp) }, height: function(d){ return c.height - c.y(d.exp) }, fill: '#b8bec8'})
    g.append('text.annotation').text(function(d){ return d.obs })
      .at({x: function(d){ return c.x(d.d) + half / 2 }, y: function(d){ return c.y(d.obs) - 3 }, textAnchor: 'middle', fontSize: 9.5})
    g.append('text.annotation.grey').text(function(d){ return d.d > 3 ? '' : d.exp < 10 ? d.exp.toFixed(1) : Math.round(d.exp) })
      .at({x: function(d){ return c.x(d.d) + half * 1.5 }, y: function(d){ return c.y(d.exp) - 3 }, textAnchor: 'middle', fontSize: 9})

    c.svg.append('text.panel-title').text(pn.label).at({x: 0, y: -10, fontSize: 11.5})
    c.svg.append('text.axis-label').text('distance from 27/7/7 \u00b7 ' + beyond + ' more games are further than ' + pn.max).at({x: c.width, y: c.height + 30, textAnchor: 'end'})
  })

  // ---- every model's expected count at each L1 distance, from predictions of games it had not seen ----
  var acc = res.accuracy
  if (!acc) return
  sel.append('div.title.small').st({marginTop: '22px'}).text('L1 distance under every model, each season predicted from the other ' + (acc.folds - 1))
  sel.append('div.sub').text('Navy: his games, the same in every panel. Grey: what each model expects at that distance when it is fit without the season it is predicting (the accuracy section below explains). Numbers: expected games at distance 0, 1, 2; \u03c7\u00b2 over distances 0\u20136.')
  var row2 = sel.append('div.row')
  var pw2 = isMobile ? Math.floor((totalWidth - 22) / 2) : Math.floor((totalWidth - 5 * 22) / 6)
  var SHORT = util.MODEL_SHORT
  var obs2 = acc.dist.l1.obs
  var yMax2 = Math.max(d3.max(obs2.slice(0, 7)), d3.max(acc.models, function(k){ return d3.max(acc.dist.l1[k].slice(0, 7)) }))
  acc.models.forEach(function(k){
    var exp = acc.dist.l1[k]
    var data = d3.range(0, 7).map(function(d){ return {d: d, obs: obs2[d], exp: exp[d]} })
    var c = d3.conventions({sel: row2.append('div'), totalWidth: pw2, height: 120, margin: {top: 32, right: 4, bottom: 44, left: 30}})
    c.x = d3.scaleBand().domain(data.map(function(d){ return d.d })).range([0, c.width]).padding(0.25)
    c.y = d3.scaleLinear().domain([0, yMax2 * 1.12]).range([c.height, 0])
    c.xAxis = d3.axisBottom(c.x)
    c.yAxis = d3.axisLeft(c.y).ticks(3)
    d3.drawAxis(c)
    util.ggPlot(c, {noX: true})
    c.svg.selectAll('.x text').at({y: 6})
    var half = c.x.bandwidth() / 2
    var g = c.svg.appendMany('g.dist', data)
    g.append('rect').at({x: function(d){ return c.x(d.d) }, width: half, y: function(d){ return c.y(d.obs) }, height: function(d){ return c.height - c.y(d.obs) }, fill: util.NAVY})
    g.append('rect').at({x: function(d){ return c.x(d.d) + half }, width: half, y: function(d){ return c.y(d.exp) }, height: function(d){ return c.height - c.y(d.exp) }, fill: '#b8bec8'})
    g.append('text.annotation.grey').text(function(d){ return d.d > 2 ? '' : d.exp < 10 ? d.exp.toFixed(1) : Math.round(d.exp) })
      .at({x: function(d){ return c.x(d.d) + half * 1.5 }, y: function(d){ return c.y(d.exp) - 3 }, textAnchor: 'middle', fontSize: 9})
    var parts = SHORT[k] || [acc.labels[k], '']
    var t1 = c.svg.append('text.panel-title').at({x: -26, y: -20, fontSize: 11})
    t1.append('tspan').text(parts[0])
    t1.append('tspan').text(parts[1]).at({x: -26, dy: 12})
    c.svg.append('text.axis-label').text('L1 distance from 27/7/7').at({x: c.width, y: c.height + 28, textAnchor: 'end'})
    c.svg.append('text.axis-label').text('\u03c7\u00b2 ' + acc.dist.l1[k + '_chi2'].toFixed(0) + ' over distances 0\u20136').at({x: -26, y: c.height + 40, fontSize: 10})
  })
}
