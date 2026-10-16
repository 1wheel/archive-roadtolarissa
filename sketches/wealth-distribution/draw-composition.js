// Who is in the national top 10/1/0.1% by net worth, by age of head and by income group,
// against all households. 100% stacked bars, ordinal blue ramp (validated, light).
window.drawComposition = function(ct, state){
  var sel = d3.select('.c-comp .chart').html('')
  var comp = ct.composition[state.year]
  var w = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)
  var isMobile = w < 560
  var RAMP = ['#86b6ef', '#5598e7', '#2a78d6', '#1c5cab', '#104281']
  var TIERS = [['all', 'All households'], ['top10', 'Top 10%'], ['top1', 'Top 1%'], ['top01', 'Top 0.1%']]
  var pct = d3.format('.0%')

  ;[['ageM', 'By age of head'], ['incomeM', 'By income percentile']].forEach(([dim, title]) => {
    var labels = ct.merged[dim]
    var panel = sel.append('div.panel')
    panel.append('div.panel-title-html').text(title)
    var leg = panel.append('div.legend')
    labels.forEach((l, i) => {
      var it = leg.append('span.item')
      it.append('span.sw').st({background: RAMP[i]})
      it.append('span').text(l)
    })
    var barH = 26, gap = 8
    var c = d3.conventions({sel: panel.append('div'), totalWidth: w, height: TIERS.length*(barH + gap) - gap,
      margin: {top: 4, right: 14, bottom: 22, left: isMobile ? 96 : 150}})
    c.x = d3.scaleLinear().domain([0, 1]).range([0, c.width])
    c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).tickValues([0, .25, .5, .75, 1]).tickFormat(pct))
    c.svg.selectAll('.domain').remove(); c.svg.selectAll('.tick line').remove()
    c.svg.selectAll('.x text').at({y: 6})

    var bars = c.svg.appendMany('g.cbar', TIERS).translate((d, i) => [0, i*(barH + gap)])
    bars.append('text.row-label').at({x: -8, y: barH/2, dy: '.33em', textAnchor: 'end'})
      .text(d => d[1] + (d[0] == 'all' ? '' : isMobile ? '' : ' by wealth'))
      .classed('bold', d => d[0] != 'all')
    bars.appendMany('g.seg', t => {
      var x0 = 0
      return comp[t[0]][dim].map((v, i) => {
        var s = {t, i, v, x0, se: comp[t[0]][dim + 'Se'][i], base: comp.all[dim][i], label: labels[i]}
        x0 += v; return s
      })
    }).each(function(d){
      var g = d3.select(this), x0 = c.x(d.x0), wd = Math.max(0, c.x(d.v) - c.x(0) - 2)
      g.append('rect').at({x: x0 + (d.i ? 1 : 0), width: Math.max(0, wd + (d.i ? 0 : 1)), height: barH, fill: RAMP[d.i], rx: 2})
      if (wd > 30) g.append('text.seg-label').at({x: x0 + wd/2 + 1, y: barH/2, dy: '.33em', textAnchor: 'middle'}).st({fill: d.i >= 2 ? '#fff' : '#1a1a1a'})
        .text(pct(d.v))
      g.append('rect').at({x: x0, width: c.x(d.v) - c.x(0), height: barH, fill: 'rgba(0,0,0,0)'})
        .on('mouseover', () => ctUtil.showTT('<div class="tt-q">' + d.t[1] + (d.t[0] == 'all' ? '' : ' by net worth') + ' · ' + state.year + '</div>' +
          '<div class="tt-row"><span><span class="k sw" style="background:' + RAMP[d.i] + '"></span>' + d.label + '</span><span class="v">' +
          d3.format('.1%')(d.v) + (d.t[0] == 'all' ? '' : '<span class="sub">±' + d3.format('.1f')(196*d.se) + ' pts</span>') + '</span></div>' +
          (d.t[0] == 'all' ? '' : '<div class="tt-row"><span>All households</span><span class="v">' + d3.format('.1%')(d.base) + '</span></div>')))
        .on('mouseout', ctUtil.hideTT)
    })
  })

  // share of each wealth tier whose income is NOT in the top 1% by income
  var st = sel.append('div.panel')
  st.append('div.panel-title-html').text('Not in the top 1% by income')
  var tiles = st.append('div.tiles').appendMany('div.tile', TIERS.slice(1))
  tiles.append('div.tile-v').text(t => pct(comp[t[0]].notTopInc))
  tiles.append('div.tile-l').html(t => 'of the ' + t[1].toLowerCase() + ' by net worth' +
    '<span class="sub"> ±' + d3.format('.0f')(196*comp[t[0]].notTopIncSe) + ' pts</span>')
}
