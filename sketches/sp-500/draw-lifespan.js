// Coda chart: the famous "shrinking corporate lifespan" line, reproduced from
// THIS dataset with the Foster/Innosight method (implied lifespan = 1 / churn,
// churn = deletions per year / 500, 7-yr trailing mean), plotted against the
// MEASURED mean tenure of the companies in the index each quarter. With churn
// constant, 1 / churn is exactly that mean (exponential lifetimes: the mean age of
// the members equals the mean lifespan), so the two lines measure the same thing.
// (The median would sit at ln 2 / churn, about 0.69 of it.) The mean is a band:
// its lower edge counts pre-1962 members from the 1962.5 floor, as every chart
// does; its upper edge counts them from their recorded entry, at most the March
// 1957 launch. It starts once fewer than half the members are pre-1962, as the
// decile chart's median does.
window.drawLifespan = function(data){
  // resetChart also drops the inline size d3.conventions left on the div last time
  var chartSel = util.resetChart('.c-lifespan .chart')
  if (!chartSel.node()) return

  // width / breakpoint / x-domain / left margin shared with the other time-axis charts
  var totalWidth = util.chartWidth(chartSel)
  var isMobile = util.isMobile(chartSel)
  var margin = isMobile
    ? {top: 34, right: 64, bottom: 40, left: 36}
    : {top: 38, right: 150, bottom: 48, left: 50}

  var c = d3.conventions({
    sel: chartSel,
    totalWidth: totalWidth,
    height: (isMobile ? 340 : 400) - margin.top - margin.bottom,
    margin: margin
  })

  // ---- implied lifespan = 1 / (7-yr trailing mean of deletions/500) ----
  // deletions per calendar year from the spans (a re-entry is its own stint, so
  // each exit counts once; a renumbering of the same company is not a deletion).
  // The current year is partial, so the series ends with the last full year. Each
  // value is plotted at the end of its 7-year window, the date it describes.
  var delsByYear = {}
  data.spans.forEach(function(s){
    if (s.stillIn || s.reason === 'not_a_real_exit') return
    var y = Math.floor(s.exit)
    delsByYear[y] = (delsByYear[y] || 0) + 1
  })
  var lastFull = Math.floor(data.asOf) - 1
  var implied = []
  for (var y = 1972; y <= lastFull; y++){
    var sum = 0
    for (var k = 0; k < 7; k++) sum += (delsByYear[y - k] || 0) / 500
    var churn = sum / 7
    if (churn > 0) implied.push({t: y + 1, year: y, v: 1 / churn})
  }

  // ---- measured mean tenure per quarter, as a band (see the header) ----
  var mean = []
  data.columns.forEach(function(col, i){
    if (data.pctSeries[i].cens >= 0.5) return
    var lo = 0, hi = 0
    col.forEach(function(d){
      lo += d.ten
      hi += d.og ? Math.max(0, d.t - Math.max(util.LAUNCH, d.entry_year || util.LAUNCH)) : d.ten
    })
    mean.push({t: col.t, v: lo / col.length, hi: hi / col.length})
  })

  var vMax = d3.max(implied.concat(mean), function(d){ return Math.max(d.v, d.hi || 0) })
  c.x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, c.width])
  c.y = d3.scaleLinear().domain([0, Math.max(36, Math.ceil((vMax + 2) / 6) * 6)]).range([c.height, 0]).clamp(true)
  var yTicks = [0, 10, 20, 30]
  var xTicks = c.x.ticks(isMobile ? 5 : 8)
  c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8).tickFormat(d3.format('d'))
  c.yAxis = d3.axisLeft(c.y).tickValues(yTicks).tickFormat(function(d){ return d })

  var lineGen = d3.line()
    .x(function(d){ return c.x(d.t) })
    .y(function(d){ return c.y(d.v) })

  var IMPLIED_COLOR = '#c44536', MEASURED_COLOR = '#1d3557'
  c.svg.append('path').at({d: d3.area().x(function(d){ return c.x(d.t) }).y0(function(d){ return c.y(d.v) })
    .y1(function(d){ return c.y(d.hi) })(mean), fill: MEASURED_COLOR, opacity: 0.22})
  c.svg.append('path').at({d: lineGen.y(function(d){ return c.y(d.hi) })(mean), stroke: MEASURED_COLOR, strokeWidth: 1,
    fill: 'none', opacity: 0.6, strokeLinejoin: 'round'})
  lineGen.y(function(d){ return c.y(d.v) })
  c.svg.append('path').at({d: lineGen(implied), stroke: IMPLIED_COLOR, strokeWidth: 2.2,
    fill: 'none', strokeDasharray: '6 4', strokeLinejoin: 'round', strokeLinecap: 'round'})
  c.svg.append('path').at({d: lineGen(mean), stroke: MEASURED_COLOR, strokeWidth: 2.6,
    fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round'})

  // ---- annotation: the churn spike the forecasts extrapolate ----
  // the year with the most deletions inside the trough's 7-year window
  var trough = implied.reduce(function(a, b){ return b.v < a.v ? b : a })
  var spike = d3.range(trough.year - 6, trough.year + 1).reduce(function(a, b){
    return (delsByYear[b] || 0) > (delsByYear[a] || 0) ? b : a })
  var label = isMobile ? spike + ' churn spike' : 'dot-com churn spike: ' + delsByYear[spike] + ' exits in ' + spike
  // set below both lines across the label's width, on a short leader, so its halo
  // covers neither line
  var halfYrs = label.length * 2.9 / (c.width / (util.X_DOMAIN[1] - util.X_DOMAIN[0])) + 1
  var under = mean.concat(implied).filter(function(d){ return Math.abs(d.t - trough.t) <= halfYrs })
  var lowV = d3.min(under, function(d){ return d.v })
  var ly = Math.min(c.height - 6, c.y(lowV) + 26)
  c.svg.append('line').at({x1: c.x(trough.t), x2: c.x(trough.t), y1: c.y(trough.v) + 4, y2: ly - 11,
    stroke: '#8a5a52', strokeWidth: 1, opacity: 0.55})
  c.svg.append('text').text(label)
    .at({x: c.x(trough.t), y: ly, textAnchor: 'middle', fontSize: 10.5,
      fill: '#8a5a52', stroke: '#EAECED', strokeWidth: 2.6})
    .st({paintOrder: 'stroke'})

  // ---- end dots + two-line labels (white halo, house style) ----
  var annoSel = c.svg.append('g.anno')
  var LABEL_SIZE = 11, LABEL_WEIGHT = 600
  function endLabel(series, color, lines, dy){
    var last = series[series.length - 1]
    annoSel.append('circle').at({cx: c.x(last.t), cy: c.y(last.v), r: 3,
      fill: color, stroke: '#fff', strokeWidth: 1})
    lines.forEach(function(txt, i){
      annoSel.append('text').text(txt)
        .at({x: c.x(last.t) + 8, y: c.y(last.v) + dy + i * 13, textAnchor: 'start',
          fontSize: LABEL_SIZE, fontWeight: i ? 400 : LABEL_WEIGHT, fill: color,
          stroke: '#fff', strokeWidth: 2.6})
        .st({paintOrder: 'stroke'})
    })
  }
  // the label pair that sits higher goes above its dot
  var iLast = implied[implied.length - 1], mLast = mean[mean.length - 1]
  var impliedUp = iLast.v >= mLast.v
  endLabel(implied, IMPLIED_COLOR,
    isMobile ? ['1 ÷ churn'] : ['“implied lifespan”', '1 ÷ churn (their method)'], impliedUp ? -8 : 4)
  endLabel(mean, MEASURED_COLOR,
    isMobile ? ['mean', 'measured'] : ['mean tenure', 'measured'], impliedUp ? 4 : -8)

  c.svg.append('text.subtitle').text(isMobile
      ? 'The famous “shrinking lifespan” vs measured tenure'
      : 'The famous “shrinking corporate lifespan” line vs measured tenure')
    .at({x: 0, y: -margin.top + 22, fontSize: 13, fontWeight: 600, fill: '#444'})

  // ---- axes ---- (ggPlot: no domain, no tick marks; white gridlines do the work)
  util.ggAxes(c, {yTicks: yTicks, xTicks: xTicks})
}
