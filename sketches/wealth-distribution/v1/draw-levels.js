// Total net worth held by each group, $ trillions; nominal or CPI-adjusted to the last quarter's dollars.
window.drawLevels = function(data, state){
  var series = data.groups.map(g => ({g, values: data.nw[g].map((v, i) => state.real ? v*data.cpi[data.cpi.length - 1]/data.cpi[i] : v)}))
  var all = d3.merge(series.map(d => d.values))
  var log = state.levelsScale == 'log'
  util.lineChart({
    sel: '.c-levels .chart',
    quarters: data.quarters,
    series,
    yType: log ? 'log' : 'linear',
    yDomain: log ? [.1, 100] : [0, Math.ceil(d3.max(all)/10)*10],
    yTicks: log ? [.1, .3, 1, 3, 10, 30, 100] : null,
    yTickFormat: d => d == 0 ? '$0' : d < 1 ? '$' + d*1000 + 'B' : '$' + d + 'T',
    endFormat: util.fmtT,
    ttRow: (g, i) => util.fmtT(series.find(d => d.g == g).values[i]),
  })
}
