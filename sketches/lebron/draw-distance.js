// How close he has come: games by distance from 27/7/7 (L1 = |pts-27|+|reb-7|+|ast-7|,
// and max-abs), observed bars beside the count model's expected count at each distance,
// then a table of every game at L1 distance 1 and 2.
window.drawDistance = function(games, res){
  var sel = d3.select('.c-distance .chart').html('')
  if (!sel.node()) return
  sel.append('div.title').text('Distance from 27/7/7')
  sel.append('div.sub').text('Navy: his games. Grey: the count model’s expected number of games at that distance over the same 1,924 games.')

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

  // ---- the near misses ----
  var tbl = d3.select('.c-distance .near-table').html('')
  ;[1, 2].forEach(function(dist){
    var rows = res.near.filter(function(d){ return d.l1 === dist })
    tbl.append('div.dist-head').text(rows.length + ' games at distance ' + dist + (dist === 1 ? ' (one stat off by one)' : ''))
    var t = tbl.append('table')
    var hdr = ['date', 'game', 'pts', 'reb', 'ast', 'min']
    t.append('thead').append('tr').appendMany('th', hdr).text(function(d){ return d }).classed('num', function(d, i){ return i >= 2 })
    var tr = t.append('tbody').appendMany('tr', rows)
    tr.append('td').text(function(d){ return util.fmtDate(d.d) + (d.p ? ' (playoffs)' : '') })
    tr.append('td').text(function(d){ return d.tm + (d.h ? ' vs ' : ' @ ') + d.op + ', ' + d.wl })
    tr.append('td.num').text(function(d){ return d.pts }).st({fontWeight: function(d){ return d.pts !== 27 ? 700 : 400 }})
    tr.append('td.num').text(function(d){ return d.reb }).st({fontWeight: function(d){ return d.reb !== 7 ? 700 : 400 }})
    tr.append('td.num').text(function(d){ return d.ast }).st({fontWeight: function(d){ return d.ast !== 7 ? 700 : 400 }})
    tr.append('td.num').text(function(d){ return Math.round(d.mp) })
  })
}
