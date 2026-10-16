// Average net worth per household (group net worth / DFA household count), indexed to 1989:Q3 = 1.
window.drawAvg = function(data, state){
  var last = data.cpi.length - 1
  var avg = g => data.nw[g].map((v, i) => v*1e12/data.hh[g][i]*(state.real ? data.cpi[last]/data.cpi[i] : 1))
  var series = data.groups.map(g => {
    var a = avg(g)
    return {g, avg: a, values: a.map(v => v/a[0])}
  })
  var all = d3.merge(series.map(d => d.values))
  var log = state.avgScale == 'log'
  var fx = v => (v < 10 ? d3.format('.1f')(v) : d3.format('.0f')(v)) + '×'
  util.lineChart({
    sel: '.c-avg .chart',
    quarters: data.quarters,
    series,
    yType: log ? 'log' : 'linear',
    yDomain: log ? [d3.min(all)*.9, d3.max(all)*1.1] : [0, Math.ceil(d3.max(all))],
    yTicks: log ? [.1, .2, .3, .5, 1, 2, 3, 5, 10, 20].filter(t => t >= d3.min(all)*.9 && t <= d3.max(all)*1.1) : null,
    yTickFormat: d => d + '×',
    endFormat: fx,
    ttRow: (g, i) => {
      var s = series.find(d => d.g == g)
      return fx(s.values[i]) + '<span class="sub">' + util.fmtUsd(s.avg[i]) + '</span>'
    },
  })
}
