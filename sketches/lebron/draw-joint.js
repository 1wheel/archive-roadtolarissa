// The joint: rebounds x assists grids, one per band of points. The middle three panels
// are the exact slices pts = 26, 27, 28; the 3x3 box outlined on them is the "within 1"
// neighbourhood of 27/7/7, the 7/7 cell on the pts = 27 panel is the empty target, and
// rings mark the games one step away (L1 = 1).
window.drawJoint = function(games, res){
  var sel = d3.select('.c-joint .chart').html('')
  if (!sel.node()) return
  sel.append('div.title').text('Rebounds and assists in each game, by points scored')
  sel.append('div.sub').text('Each cell counts games. Middle panels are single point totals; the outlined box is within 1 of 27/7/7, rings are the games exactly one step away.')

  var isMobile = util.isMobile(sel)
  var totalWidth = util.chartWidth(sel)
  var bands = [
    {label: '\u2264 25 pts', tip: '25 or fewer points', test: function(d){ return d.pts <= 25 }, first: true},
    {label: '26 pts',       tip: '26 points',           test: function(d){ return d.pts === 26 }, slice: true},
    {label: '27 pts',       tip: '27 points',           test: function(d){ return d.pts === 27 }, slice: true, target: true},
    {label: '28 pts',       tip: '28 points',           test: function(d){ return d.pts === 28 }, slice: true},
    {label: '\u2265 29 pts', tip: '29 or more points',  test: function(d){ return d.pts >= 29 }},
  ]
  var MAXV = 15     // cells beyond are folded into the last row/column
  var near1 = res.near.filter(function(d){ return d.l1 === 1 })

  var row = sel.append('div.row')
  var gap = 18
  var pw = isMobile ? Math.floor((totalWidth - 22) / 2) : Math.floor((totalWidth - 4 * 22) / 5)
  var margin = {top: 22, right: 4, bottom: 30, left: 30}
  var cell = Math.floor((pw - margin.left - margin.right) / (MAXV + 1))
  var size = cell * (MAXV + 1)

  bands.forEach(function(b){
    var gs = games.filter(b.test)
    var grid = {}
    gs.forEach(function(d){
      var r = Math.min(d.reb, MAXV), a = Math.min(d.ast, MAXV)
      var k = r + '_' + a
      if (!grid[k]) grid[k] = {reb: r, ast: a, n: 0, games: []}
      grid[k].n++; grid[k].games.push(d)
    })
    var cells = Object.values(grid)
    var nMax = d3.max(cells, function(d){ return d.n })
    var c = d3.conventions({sel: row.append('div'), totalWidth: size + margin.left + margin.right, height: size, margin: margin})
    c.x = d3.scaleLinear().domain([0, MAXV + 1]).range([0, size])
    c.y = d3.scaleLinear().domain([0, MAXV + 1]).range([size, 0])
    c.svg.append('rect').at({width: size, height: size, fill: '#EAECED'})

    // per-panel colour scale (the big outer bands hold ~900 games each, the slices ~60)
    var col = function(n){ return util.seq(Math.pow(n / nMax, 0.6) * 0.95 + 0.05) }
    c.svg.appendMany('rect.cell', cells)
      .at({x: function(d){ return c.x(d.ast) + 0.5 }, y: function(d){ return c.y(d.reb + 1) + 0.5 }, width: cell - 1, height: cell - 1,
           fill: function(d){ return col(d.n) }})
      .on('mousemove', function(d){
        var ex = d.games.length <= 3 ? d.games.map(function(g){ return '<div class="tt-sub">' + util.fmtDate(g.d) + ' ' + g.tm + (g.h ? ' vs ' : ' @ ') + g.op + ' · ' + g.pts + '/' + g.reb + '/' + g.ast + '</div>' }).join('') : ''
        util.showTip('<b>' + d.n + '</b> game' + (d.n === 1 ? '' : 's') + ' with ' + b.tip + ', ' +
          (d.reb === MAXV ? MAXV + '+' : d.reb) + ' reb, ' + (d.ast === MAXV ? MAXV + '+' : d.ast) + ' ast' + ex)
      })
      .on('mouseout', util.hideTip)
    if (b.slice && cell >= 13){
      c.svg.appendMany('text.cell-num', cells.filter(function(d){ return d.n > 0 }))
        .at({x: function(d){ return c.x(d.ast) + cell / 2 }, y: function(d){ return c.y(d.reb + 1) + cell / 2 + 3 }, textAnchor: 'middle'})
        .text(function(d){ return d.n })
    }

    // within-1 box on the three slices
    if (b.slice){
      c.svg.append('rect').at({x: c.x(6), y: c.y(9), width: 3 * cell, height: 3 * cell, fill: 'none', stroke: '#333', strokeWidth: 1.2})
    }
    if (b.target){
      c.svg.append('rect').at({x: c.x(7) + 0.5, y: c.y(8) + 0.5, width: cell - 1, height: cell - 1, fill: 'none', stroke: '#e63946', strokeWidth: 2})
      c.svg.append('text.annotation').text('27/7/7: 0 games')
        .at({x: size - 3, y: c.y(14.4), fontSize: 11, fill: '#e63946', textAnchor: 'end'})
      c.svg.append('path').at({d: 'M ' + c.x(11.5) + ' ' + c.y(14.1) + ' Q ' + c.x(9) + ' ' + c.y(11) + ' ' + c.x(7.9) + ' ' + c.y(8.1), fill: 'none', stroke: '#e63946', strokeWidth: 1})
    }
    // rings for the L1 = 1 games
    if (b.slice){
      var ring = near1.filter(b.test)
      c.svg.appendMany('circle.near', ring)
        .at({cx: function(d){ return c.x(d.ast) + cell / 2 }, cy: function(d){ return c.y(d.reb + 1) + cell / 2 }, r: cell * 0.42,
             fill: 'none', stroke: '#e63946', strokeWidth: 1.5, pointerEvents: 'none'})
    }

    // axes: light ticks every 5
    var tk = d3.range(0, MAXV + 1, 5)
    c.svg.appendMany('text.axis-tick', tk).at({x: function(v){ return c.x(v) + cell / 2 }, y: size + 12, textAnchor: 'middle', fontSize: 10, fill: '#8a8a8a'})
      .text(function(v){ return v })
    c.svg.appendMany('text.axis-tick', tk).at({x: -4, y: function(v){ return c.y(v + 1) + cell / 2 + 3 }, textAnchor: 'end', fontSize: 10, fill: '#8a8a8a'})
      .text(function(v){ return v })
    c.svg.append('text.axis-label').text('assists →').at({x: size, y: size + 26, textAnchor: 'end'})
    if (b.first) c.svg.append('text.axis-label').text('rebounds ↑').at({x: -22, y: size / 2, textAnchor: 'middle', transform: 'rotate(-90 -22 ' + size / 2 + ')'})
    c.svg.append('text.panel-title').text(b.label + ' · ' + gs.length + ' games').at({x: size, y: -8, textAnchor: 'end'})
  })
}
