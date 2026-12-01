var incomeBy = 'income'

fetch('income.json?v=1').then(r => r.json()).then(d => {
  window.inc = d
  drawIncome()
})

d3.selectAll('.by button').on('click', function(){
  incomeBy = this.dataset.by
  d3.selectAll('.by button').classed('on', function(){ return this.dataset.by == incomeBy })
  drawIncome()
})

function barPanel(sel, title, vals, fmt, color, xLabels, o){
  o = o || {}
  var div = sel.append('div.panel')
  div.append('div.ptitle').text(title)
  var w = div.node().getBoundingClientRect().width
  var c = d3.conventions({sel: div, totalWidth: w, height: o.height || 130, margin: {left: o.left || 38, right: 4, top: o.top || 6, bottom: o.bottom || 22}})
  c.x = d3.scaleBand().domain(d3.range(10)).range([0, c.width]).padding(.18)
  c.y = d3.scaleLinear().domain([0, d3.max(vals)*1.08]).range([c.height, 0]).nice(4)
  c.svg.append('g.y.axis').call(d3.axisLeft(c.y).ticks(4).tickFormat(fmt))
  c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
  c.svg.selectAll('.domain').remove()
  c.svg.selectAll('.tick line').remove()
  c.svg.selectAll('.y .tick').append('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff'})
  c.svg.selectAll('.y text').at({x: -4})
  c.svg.appendMany('rect.bar', vals).at({x: (v, i) => c.x(i), width: c.x.bandwidth(), y: c.y, height: v => c.height - c.y(v), fill: color})
  c.svg.appendMany('text.val', vals).at({x: (v, i) => c.x(i) + c.x.bandwidth()/2, y: v => c.y(v) - 3, textAnchor: 'middle'})
    .text(fmt)
  c.svg.append('text.xl').at({y: c.height + (o.bottom ? o.bottom - 4 : 15)}).text(xLabels[0])
  c.svg.append('text.xl').at({x: c.width, y: c.height + (o.bottom ? o.bottom - 4 : 15), textAnchor: 'end'}).text(xLabels[1])
}

function drawIncome(){
  var d = window.inc
  var f0 = d3.format(',.0f'), f1 = d3.format(',.1f')

  var top = d3.select('.inc-top').html('')
  var incLabels = ['Lowest income', 'Highest income']
  barPanel(top, 'Her chart, as printed: trees per zip code', d.chalabi, f0, '#6b8f3a', incLabels)
  barPanel(top, 'Reproduced: trees per zip code', d.described.bars, f0, '#1d3557', incLabels)
  barPanel(top, 'Same deciles on census tracts: trees per tract', d.best.bars, f0, '#1d3557', incLabels)

  var rows = d[incomeBy]
  var labels = incomeBy == 'income' ? incLabels : ['Least white', 'Most white']
  var grid = d3.select('.inc-grid').html('')
  ;[['alive', 'Trees per zip code', f0, '#1d3557'],
    ['per_km2', 'Trees per km² of land outside parks', f0, '#1d3557'],
    ['per_km', 'Trees per km of surveyed street', f0, '#1d3557'],
    ['per_1k', 'Trees per 1,000 residents', f0, '#1d3557'],
    ['park_acres', 'Park acres per zip code', f0, '#6b8f3a'],
    ['park_acres_1k', 'Park acres per 1,000 residents', f1, '#6b8f3a']
  ].forEach(m => barPanel(grid, m[1], rows.map(r => r[m[0]]), m[2], m[3], labels))
}

fetch('recon.json?v=1').then(r => r.json()).then(d => {
  var her = window.inc ? window.inc.chalabi : [270, 277, 222, 317, 262, 423, 391, 545, 831, 733]
  var tr = d3.select('.recon tbody').html('').appendMany('tr', d.rows)
  tr.append('td').text(r => r.label + ' (' + d3.format(',')(r.n) + ' units)')
  tr.append('td').each(function(r){
    var w = 110, h = 34, x = d3.scaleBand().domain(d3.range(10)).range([0, w]).padding(.15)
    var y = d3.scaleLinear().domain([0, Math.max(d3.max(her), d3.max(r.bars))]).range([h, 0])
    var svg = d3.select(this).append('svg').at({width: w, height: h})
    svg.appendMany('rect', r.bars).at({x: (v, i) => x(i), width: x.bandwidth(), y: v => y(v), height: v => h - y(v), fill: '#1d3557'})
    svg.appendMany('rect', her).at({x: (v, i) => x(i), width: x.bandwidth(), y: v => y(v), height: v => h - y(v), fill: 'none', stroke: '#888', strokeWidth: .8})
  })
  tr.append('td.num').text(r => d3.format(',')(r.rmse))
  tr.append('td.num').text(r => d3.format('.2f')(r.r).replace('-', '−'))
  tr.append('td.num').text(r => r.k + '×')
  tr.append('td.num').text(r => r.rmse_scaled)
})
