// Each cutoff indexed to its 1989 value (1989 = 1).
window.drawGrowth = function(data, state){
  var k = i => state.real ? 1 : data.toNominal[i]
  var series = data.groups.map(g => {
    var v = data.real[g].map((x, i) => x*k(i))
    return {g, dollars: v, values: v.map(x => x/v[0])}
  })
  var all = d3.merge(series.map(d => d.values))
  var fx = v => d3.format('.1f')(v) + '×'
  util.lineChart({
    sel: '.c-growth .chart',
    years: data.years,
    series,
    yDomain: [Math.min(.8, d3.min(all)*.95), d3.max(all)*1.1],
    yTicks: [.8, 1, 1.5, 2, 3, 4, 6, 8].filter(t => t <= d3.max(all)*1.1),
    yTickFormat: d => d + '×',
    endFormat: fx,
    ttRow: (d, i) => fx(d.values[i]) + '<span class="sub">' + util.fmtUsd(d.dollars[i]) + '</span>',
  })
}
