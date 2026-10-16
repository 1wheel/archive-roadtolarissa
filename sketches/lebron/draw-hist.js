// Three histograms (pts, reb, ast) over every game. The target value (27 / 7 / 7) is
// filled navy, Gelman's uniform box is the faint flat outline (its expected count per
// value), the dashed line is his mean, the thin line is the count model's marginal.
window.drawHist = function(games, res){
  var sel = d3.select('.c-hist .chart').html('')
  if (!sel.node()) return
  var N = games.length
  sel.append('div.title').text('Points, rebounds and assists per game, ' + d3.format(',')(N) + ' games')
  sel.append('div.sub').text('Navy bar: the value in 27/7/7. Flat outline: the uniform box in the post. Dashed: his mean. Thin line: the count model’s marginal.')

  var isMobile = util.isMobile(sel)
  var totalWidth = util.chartWidth(sel)
  var panels = [
    {key: 'pts', label: 'points',   target: 27, box: [17, 37], max: 60},
    {key: 'reb', label: 'rebounds', target: 7,  box: [2, 12],  max: 20},
    {key: 'ast', label: 'assists',  target: 7,  box: [2, 12],  max: 19},
  ]
  var row = sel.append('div.row')
  var pw = isMobile ? totalWidth : Math.floor((totalWidth - 44) / 3)
  var margin = {top: 26, right: 8, bottom: 34, left: 36}

  panels.forEach(function(pn){
    var counts = d3.range(0, pn.max + 1).map(function(v){ return {v: v, n: res.hist[pn.key][v] || 0, pred: (res.cal_marg[pn.key].pred[v] || 0)} })
    var c = d3.conventions({sel: row.append('div'), totalWidth: pw, height: isMobile ? 190 : 210, margin: margin})
    c.x = d3.scaleLinear().domain([-0.5, pn.max + 0.5]).range([0, c.width])
    var yMax = d3.max(counts, function(d){ return d.n })
    c.y = d3.scaleLinear().domain([0, yMax * 1.08]).range([c.height, 0])
    c.xAxis = d3.axisBottom(c.x).ticks(pn.key === 'pts' ? (isMobile ? 6 : 7) : 10).tickFormat(d3.format('d'))
    c.yAxis = d3.axisLeft(c.y).ticks(4)
    d3.drawAxis(c)
    util.ggPlot(c)

    var bw = c.x(1) - c.x(0)
    c.svg.appendMany('rect.bar', counts)
      .at({x: function(d){ return c.x(d.v - 0.5) + 0.5 }, width: Math.max(1, bw - 1),
           y: function(d){ return c.y(d.n) }, height: function(d){ return c.height - c.y(d.n) },
           fill: function(d){ return d.v === pn.target ? util.NAVY : '#9aa6b8' }})
      .on('mousemove', function(d){
        util.showTip('<b>' + d.v + ' ' + pn.label + '</b>: ' + d.n + ' games, ' + d3.format('.1%')(d.n / N) +
          '<div class="tt-sub">model marginal ' + d.pred.toFixed(1) + '</div>')
      })
      .on('mouseout', util.hideTip)

    // model marginal as a thin line
    var line = d3.line().x(function(d){ return c.x(d.v) }).y(function(d){ return c.y(d.pred) })
    c.svg.append('path').at({d: line(counts), fill: 'none', stroke: '#1d3557', strokeWidth: 1, opacity: 0.55})

    // uniform box: expected count per value if uniform on [box]
    var per = N / (pn.box[1] - pn.box[0] + 1)
    c.svg.append('rect').at({x: c.x(pn.box[0] - 0.5), width: c.x(pn.box[1] + 0.5) - c.x(pn.box[0] - 0.5),
      y: c.y(per), height: c.height - c.y(per), fill: 'none', stroke: '#777', strokeWidth: 1, strokeDasharray: '3 2', opacity: 0.6})
    c.svg.append('text.annotation.grey').text('uniform ' + pn.box[0] + '–' + pn.box[1])
      .at({x: c.x(pn.box[0] - 0.5) + 3, y: c.y(per) + 11, textAnchor: 'start', fontSize: 10})

    // mean
    var mean = res.means[pn.key]
    c.svg.append('line').at({x1: c.x(mean), x2: c.x(mean), y1: 0, y2: c.height, stroke: '#333', strokeWidth: 1, strokeDasharray: '2 2', opacity: 0.6})
    c.svg.append('text.annotation.grey').text('mean ' + mean.toFixed(1)).at({x: c.x(mean) + 4, y: c.height - 6, fontSize: 10.5})

    // target
    var t = counts[pn.target]
    c.svg.append('text.annotation').text(pn.target + ' ' + pn.label + ': ' + t.n + ' games, ' + d3.format('.1%')(t.n / N))
      .at({x: c.x(pn.target) + 8, y: 12, textAnchor: 'start', fontSize: 11})
    c.svg.append('line').at({x1: c.x(pn.target), x2: c.x(pn.target), y1: 4, y2: c.y(t.n) - 2, stroke: util.NAVY, strokeWidth: 1, strokeDasharray: '2 2', opacity: .8})

    c.svg.append('text.panel-title').text(pn.label + ' per game').at({x: -30, y: -10})
    c.svg.append('text.axis-label').text('games').at({x: c.width, y: -10, textAnchor: 'end'})
  })
}
