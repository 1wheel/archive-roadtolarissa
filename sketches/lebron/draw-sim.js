// Simulated careers from the count model (NB given minutes and season, residuals correlated): distribution of the number of exact 27/7/7
// games across 4,000 replays of his 1,924 games, with the observed count (0) marked.
window.drawSim = function(games, res){
  var sel = d3.select('.c-sim .chart').html('')
  if (!sel.node()) return
  sel.append('div.title').text('Number of 27/7/7 games in ' + d3.format(',')(res.sim.S) + ' simulated careers')
  sel.append('div.sub').text('Each career replays his actual minutes, seasons and playoff games through the count model (negative binomial given minutes and season, residuals correlated). Mean ' + res.sim.mean.toFixed(2) + ' such games per career.')

  var isMobile = util.isMobile(sel)
  var totalWidth = Math.min(util.chartWidth(sel), 520)
  var data = res.sim.hist.map(function(p, i){ return {k: i, p: p} }).filter(function(d, i){ return i < 10 })
  var c = d3.conventions({sel: sel.append('div'), totalWidth: totalWidth, height: 200, margin: {top: 24, right: 10, bottom: 36, left: 40}})
  c.x = d3.scaleBand().domain(data.map(function(d){ return d.k })).range([0, c.width]).padding(0.2)
  c.y = d3.scaleLinear().domain([0, d3.max(data, function(d){ return d.p }) * 1.15]).range([c.height, 0])
  c.xAxis = d3.axisBottom(c.x)
  c.yAxis = d3.axisLeft(c.y).ticks(4).tickFormat(d3.format('.0%'))
  d3.drawAxis(c)
  util.ggPlot(c, {noX: true})
  c.svg.selectAll('.x text').at({y: 6})

  c.svg.appendMany('rect', data)
    .at({x: function(d){ return c.x(d.k) }, width: c.x.bandwidth(), y: function(d){ return c.y(d.p) }, height: function(d){ return c.height - c.y(d.p) },
         fill: function(d){ return d.k === 0 ? util.NAVY : '#9aa6b8' }})
    .on('mousemove', function(d){ util.showTip('<b>' + d.k + '</b> games: ' + d3.format('.1%')(d.p) + ' of simulated careers') })
    .on('mouseout', util.hideTip)
  c.svg.appendMany('text.annotation.grey', data).text(function(d){ return d3.format('.0%')(d.p) })
    .at({x: function(d){ return c.x(d.k) + c.x.bandwidth() / 2 }, y: function(d){ return c.y(d.p) - 4 }, textAnchor: 'middle', fontSize: 10})
  c.svg.append('text.annotation').text('his career: 0 games, as in ' + d3.format('.0%')(res.sim.p_zero) + ' of simulated careers')
    .at({x: c.x(0), y: -8, fontSize: 11})
  c.svg.append('text.axis-label').text('exact 27/7/7 games in the career').at({x: c.width, y: c.height + 30, textAnchor: 'end'})
  c.svg.append('text.axis-label').text('share of careers').at({x: -34, y: -22})
}
