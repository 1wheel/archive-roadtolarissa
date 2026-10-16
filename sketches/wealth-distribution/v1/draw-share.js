// Share of total household net worth by wealth percentile group (DFA), quarterly.
window.drawShare = function(data){
  var f1 = d3.format('.1f')
  util.lineChart({
    sel: '.c-share .chart',
    quarters: data.quarters,
    series: data.groups.map(g => ({g, values: data.share[g]})),
    yType: 'linear',
    yDomain: [0, 41.5],
    yTicks: [0, 10, 20, 30, 40],
    yTickFormat: d => d + '%',
    endFormat: v => f1(v) + '%',
    ttRow: (g, i) => f1(data.share[g][i]) + '%',
  })
}
