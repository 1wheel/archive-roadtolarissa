// Minimum net worth to be in each top group, by survey year; log y, shaded band = 95% CI.
window.drawCutoffs = function(data, state){
  var k = i => state.real ? 1 : data.toNominal[i]
  var series = data.groups.map(g => ({
    g,
    values: data.real[g].map((v, i) => v*k(i)),
    lo: data.real[g].map((v, i) => (v - 1.96*data.se[g][i])*k(i)),
    hi: data.real[g].map((v, i) => (v + 1.96*data.se[g][i])*k(i)),
    se: data.se[g].map((v, i) => v*k(i)),
  }))
  var ticks = [3e4, 1e5, 3e5, 1e6, 3e6, 1e7, 3e7, 1e8]
  util.lineChart({
    sel: '.c-cutoffs .chart',
    years: data.years,
    series,
    yDomain: [state.real ? 8e4 : 3e4, 1e8],
    yTicks: ticks.filter(t => t >= (state.real ? 8e4 : 3e4)),
    yTickFormat: d => d >= 1e6 ? '$' + d/1e6 + 'M' : '$' + d/1e3 + 'K',
    endFormat: util.fmtUsd,
    ttRow: (d, i) => util.fmtUsd(d.values[i]) + '<span class="sub">±' + util.fmtUsd(1.96*d.se[i]) + '</span>',
  })
}
