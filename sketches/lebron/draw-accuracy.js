// Out-of-sample accuracy of every model (analysis/accuracy.py): each season held out in
// turn, the models refit on the other 22 and scored on the held-out season's actual lines.
// Three rows: log score per model relative to the uniform box (dots with season-bootstrap
// intervals); PIT histograms per stat for the count models; expected vs observed count per
// model for every line that occurred 3+ times, 27/7/7's neighbourhood in red.
window.drawAccuracy = function(games, res){
  var sel = d3.select('.c-accuracy .chart').html('')
  if (!sel.node() || !res.accuracy) return
  var acc = res.accuracy, N = acc.n
  var fmt = d3.format(',')
  sel.append('div.title').text('How well each model predicts games it has not seen')
  sel.append('div.sub').text('Each of the ' + acc.folds + ' seasons is held out in turn; every model is refit on the other ' + (acc.folds - 1) +
    ' and scores the held-out season’s actual pts / reb / ast lines, given each game’s minutes. ' + fmt(N) + ' games, each scored once.')

  var isMobile = util.isMobile(sel)
  var totalWidth = util.chartWidth(sel)
  var order = acc.models
  var labels = acc.labels
  var RED = '#e63946', GREY = '#9aa6b8'
  var SHORT = util.MODEL_SHORT

  // ---------------------------------------------------------------- 1. log score dot plots
  sel.append('div.title.small').text('Log score: how likely each model said the lines that happened were')
  sel.append('div.sub').text('Mean of log p(actual pts / reb / ast) per held-out game, in nats; a difference of 0.1 means one model made the typical game 10% likelier. Lines: 95% intervals from resampling seasons. Higher is better.')
  var rows = order.map(function(k){ return Object.assign({key: k, name: labels[k]}, acc.logscore[k], {shape: acc.support[k]}) })
  var rowH = isMobile ? 40 : 28
  var rowD = sel.append('div.row')
  var pwD = isMobile ? totalWidth : Math.floor((totalWidth - 22) / 2)
  function dotPanel(opts){
    var margin = {top: 22, right: isMobile ? 48 : 56, bottom: 30, left: opts.labels ? 250 : 8}
    if (isMobile) margin.left = 4
    var c = d3.conventions({sel: rowD.append('div'), totalWidth: pwD, height: rowH * rows.length, margin: margin})
    var vals = rows.filter(function(d){ return opts.v(d) != null })
    var xMin = d3.min(vals, function(d){ return opts.lo(d) }), xMax = d3.max(vals, function(d){ return opts.hi(d) })
    if (opts.zero){ xMin = Math.min(0, xMin); xMax = Math.max(0, xMax) }
    var pad = (xMax - xMin) * 0.08
    c.x = d3.scaleLinear().domain([xMin - pad, xMax + pad]).range([0, c.width])
    c.y = d3.scaleBand().domain(rows.map(function(d){ return d.key })).range([0, c.height])
    c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 4 : 5).tickFormat(d3.format(opts.zero ? '+.2f' : '.1f'))
    c.yAxis = d3.axisLeft(c.y).tickFormat(function(k){ return isMobile || !opts.labels ? '' : labels[k] })
    d3.drawAxis(c)
    util.ggPlot(c, {noY: true})
    c.svg.selectAll('.y text').at({x: -8}).st({fontSize: 11.5, fill: '#444'})
    if (opts.zero) c.svg.append('line').at({x1: c.x(0), x2: c.x(0), y1: 0, y2: c.height, stroke: '#777', strokeWidth: 1, strokeDasharray: '2 2'})
    var cy = function(d){ return c.y(d.key) + c.y.bandwidth() * (isMobile ? 0.68 : 0.5) }
    var g = c.svg.appendMany('g.row', rows)
    var has = g.filter(function(d){ return opts.v(d) != null })
    has.append('line').at({x1: function(d){ return c.x(opts.lo(d)) }, x2: function(d){ return c.x(opts.hi(d)) }, y1: cy, y2: cy, stroke: util.NAVY, strokeWidth: 1.5})
    has.append('circle').at({cx: function(d){ return c.x(opts.v(d)) }, cy: cy, r: 4.5, fill: util.NAVY})
    has.append('text.annotation').text(function(d){ return d3.format(opts.zero ? '+.2f' : '.2f')(opts.v(d)) })
      .at({x: function(d){ return c.x(opts.hi(d)) + 5 }, y: function(d){ return cy(d) + 4 }, fontSize: 11})
    if (isMobile || !opts.labels){
      g.append('text').text(function(d){ return isMobile ? d.name : '' }).at({x: 0, y: function(d){ return c.y(d.key) + 11 }, fontSize: 11, fill: '#444'})
    }
    var box = rows[0]
    if (opts.boxAt != null){
      c.svg.append('circle').at({cx: c.x(opts.boxAt), cy: cy(box), r: 4.5, fill: '#fff', stroke: util.NAVY, strokeWidth: 1.5})
    }
    var bt = c.svg.append('text.annotation.grey').at({x: opts.boxAt != null ? c.x(opts.boxAt) + 8 : 4, y: cy(box) + (opts.boxText.length > 1 ? -2 : 4), fontSize: 10.5})
    opts.boxText.forEach(function(t, i){ bt.append('tspan').text(t).at({x: opts.boxAt != null ? c.x(opts.boxAt) + 8 : 4, dy: i ? 12 : 0}) })
    c.svg.append('text.panel-title').text(opts.title).at({x: 0, y: -9, fontSize: 11.5})
    c.svg.append('text.axis-label').text(opts.xlabel).at({x: c.width, y: c.height + 28, textAnchor: 'end'})
  }
  dotPanel({title: 'All ' + fmt(N) + ' games', labels: true, v: function(d){ return d.mean_all }, lo: function(d){ return d.mean_all + d.lo - d.rel }, hi: function(d){ return d.mean_all + d.hi - d.rel },
    boxText: ['−∞: the ' + fmt(acc.n_outbox) + ' games outside', 'it get probability 0'], xlabel: 'mean log p per game, nats'})
  dotPanel({title: 'The ' + fmt(acc.n_inbox) + ' games inside the box, relative to the box', labels: false, zero: true, boxAt: 0,
    v: function(d){ return d.key === 'uniform' ? null : d.rel_inbox }, lo: function(d){ return d.inbox_lo }, hi: function(d){ return d.inbox_hi },
    boxText: ['−7.84 on every in-box game'], xlabel: 'nats per game, relative to the box'})
  var pr = acc.pairs['nb_copula-nb_indep'], pn = acc.pairs['nb_indep-poisson'], sp = acc.support, sc = sp.nb_copula
  sel.append('div.model-note').text(
    'The box’s shortfall is mostly support: ' + fmt(sp.n_out) + ' of his games (' + d3.format('.0%')(sp.share_out) + ') fall outside 17–37 / 2–12 / 2–12, where it gives probability 0. ' +
    'Its shape costs less: a count model confined to the same box would beat it by ' + d3.format('+.2f')(sc.shape) + ' nats per game [' + d3.format('+.2f')(sc.shape_lo) + ', ' + d3.format('+.2f')(sc.shape_hi) + '], ' +
    'and the count model spends ' + d3.format('.2f')(-sc.support_cost) + ' nats per in-box game to cover the outside ones. ' +
    'Correlating the residuals improves the negative binomial by ' + d3.format('+.3f')(pr.diff) + ' nats per game [' + d3.format('+.3f')(pr.lo) + ', ' + d3.format('+.3f')(pr.hi) +
    '], winning ' + pr.seasons_won + ' of ' + acc.folds + ' seasons; the negative binomial beats the Poisson by ' + d3.format('+.3f')(pn.diff) + ' [' + d3.format('+.3f')(pn.lo) + ', ' + d3.format('+.3f')(pn.hi) + '].')

  // ---------------------------------------------------------------- 2. PIT histograms
  sel.append('div.title.small').st({marginTop: '26px'}).text('Calibration of the count models, stat by stat')
  sel.append('div.sub').text('Where each held-out game’s actual stat fell in the distribution the model predicted for it (probability integral transform, 10 bins). A calibrated model is flat at ' +
    (N / 10).toFixed(0) + ' games per bin. Bars: negative binomial. Red outline: Poisson.')
  var rowP = sel.append('div.row')
  var pw2 = isMobile ? totalWidth : Math.floor((totalWidth - 44) / 3)
  var stats = [{key: 'pts', label: 'points'}, {key: 'reb', label: 'rebounds'}, {key: 'ast', label: 'assists'}]
  stats.forEach(function(st){
    var nb = acc.pit.nb_indep[st.key], po = acc.pit.poisson[st.key]
    var data = nb.hist.map(function(v, i){ return {i: i, nb: v, po: po.hist[i]} })
    var c = d3.conventions({sel: rowP.append('div'), totalWidth: pw2, height: 130, margin: {top: 22, right: 6, bottom: 30, left: 34}})
    c.x = d3.scaleBand().domain(d3.range(10)).range([0, c.width]).padding(0.15)
    var yMax = Math.max(d3.max(data, function(d){ return Math.max(d.nb, d.po) }), N / 10 * 1.3)
    c.y = d3.scaleLinear().domain([0, yMax]).range([c.height, 0])
    c.xAxis = d3.axisBottom(c.x).tickFormat(function(i){ return i === 0 ? '0' : i === 9 ? '1' : '' })
    c.yAxis = d3.axisLeft(c.y).ticks(3)
    d3.drawAxis(c)
    util.ggPlot(c, {noX: true})
    c.svg.selectAll('.x text').at({y: 6, textAnchor: function(d){ return d === 0 ? 'start' : 'end' }, x: function(d){ return d === 0 ? -c.x.bandwidth() / 2 : c.x.bandwidth() / 2 }})
    c.svg.appendMany('rect', data).at({x: function(d){ return c.x(d.i) }, width: c.x.bandwidth(), y: function(d){ return c.y(d.nb) }, height: function(d){ return c.height - c.y(d.nb) }, fill: GREY})
    var step = d3.line().x(function(d){ return c.x(d.i) }).y(function(d){ return c.y(d.po) }).curve(d3.curveStepAfter)
    c.svg.append('path').at({d: step(data) + 'H' + (c.x(9) + c.x.bandwidth()), fill: 'none', stroke: RED, strokeWidth: 1.3})
    c.svg.append('line').at({x1: 0, x2: c.width, y1: c.y(N / 10), y2: c.y(N / 10), stroke: '#333', strokeWidth: 1, strokeDasharray: '2 2', opacity: 0.6})
    c.svg.append('text.panel-title').text(st.label).at({x: -28, y: -9})
    c.svg.append('text.axis-label').text('χ² NB ' + nb.chi2.toFixed(0) + (nb.p < 0.01 ? ' (p < 0.01)' : ' (p ' + nb.p.toFixed(2) + ')') + ' · Poisson ' + po.chi2.toFixed(0) + (po.p < 0.01 ? ' (p < 0.01)' : ' (p ' + po.p.toFixed(2) + ')'))
      .at({x: c.width, y: -9, textAnchor: 'end'})
    c.svg.append('text.axis-label').text('percentile of the predicted distribution').at({x: c.width, y: c.height + 26, textAnchor: 'end'})
  })

  // ---------------------------------------------------------------- 3. expected vs observed per line
  var lines3 = acc.lines.filter(function(d){ return d.obs >= 3 })
  sel.append('div.title.small').st({marginTop: '26px'}).text('Expected vs actual count of every line that happened 3+ times')
  var nZero = acc.line_fit.uniform.n_zero
  sel.append('div.sub').text(lines3.length + ' lines. Each model’s expected count is summed over its held-out predictions, so a model never sees the games it is scored on. Red: lines within 1 of 27/7/7 in every stat. The diagonal is expected = actual; picking lines by their actual count puts them above it for every model, so compare the models, not the gap' +
    (nZero ? ' (hollow dots: the ' + nZero + ' lines the box gives probability 0)' : '') + '. Under each panel: the mean |log(actual / expected)| over the lines, and the selection-free check, the ' + acc.top[order[0]].n + ' lines that model rates likeliest with how many games they actually produced.')
  var rowS = sel.append('div.row')
  var pw3 = isMobile ? Math.floor((totalWidth - 22) / 2) : Math.floor((totalWidth - 5 * 22) / 6)
  var xDom = [0.1, 12], yDom = [2.5, 10]
  order.forEach(function(k){
    var fit = acc.line_fit[k]
    var pts = lines3.map(function(d){ return {x: d.exp[k], y: d.obs, near: d.near, line: d.pts + '/' + d.reb + '/' + d.ast} })
    var c = d3.conventions({sel: rowS.append('div'), totalWidth: pw3, height: pw3 - 20, margin: {top: 32, right: 6, bottom: 74, left: 26}})
    c.x = d3.scaleLog().domain(xDom).range([0, c.width]).clamp(true)
    c.y = d3.scaleLog().domain(yDom).range([c.height, 0])
    c.xAxis = d3.axisBottom(c.x).tickValues([0.1, 0.3, 1, 3, 10]).tickFormat(function(d){ return d >= 1 ? d : d.toString().replace(/^0/, '') })
    c.yAxis = d3.axisLeft(c.y).tickValues([3, 5, 7]).tickFormat(d3.format('d'))
    d3.drawAxis(c)
    util.ggPlot(c)
    c.svg.append('line').at({x1: c.x(yDom[0]), y1: c.y(yDom[0]), x2: c.x(yDom[1]), y2: c.y(yDom[1]), stroke: '#777', strokeWidth: 1, strokeDasharray: '2 2'})
    c.svg.appendMany('circle', pts.filter(function(d){ return !d.near }))
      .at({cx: function(d){ return c.x(Math.max(d.x, xDom[0])) }, cy: function(d){ return c.y(d.y) }, r: 2.6, fill: function(d){ return d.x > 0 ? GREY : '#fff' }, stroke: GREY, strokeWidth: 1, fillOpacity: 0.8})
    c.svg.appendMany('circle', pts.filter(function(d){ return d.near }))
      .at({cx: function(d){ return c.x(Math.max(d.x, xDom[0])) }, cy: function(d){ return c.y(d.y) }, r: 3.2, fill: function(d){ return d.x > 0 ? RED : '#fff' }, stroke: RED, strokeWidth: 1.2})
    var t1 = c.svg.append('text.panel-title').at({x: -22, y: -19, fontSize: 11})
    t1.append('tspan').text(SHORT[k][0])
    t1.append('tspan').text(SHORT[k][1]).at({x: -22, dy: 12})
    c.svg.append('text.axis-label').text('expected').at({x: c.width, y: c.height + 26, textAnchor: 'end'})
    c.svg.append('text.axis-label').text('actual').at({x: -22, y: c.height + 26})
    var top = acc.top[k]
    c.svg.append('text.axis-label').text('mean |log ratio| ' + fit.mal.toFixed(2)).at({x: -22, y: c.height + 42, fontSize: 10})
    c.svg.append('text.axis-label').text('its ' + top.n + ' likeliest lines:').at({x: -22, y: c.height + 54, fontSize: 10})
    c.svg.append('text.axis-label').text(top.exp.toFixed(0) + ' expected, ' + top.obs + ' actual').at({x: -22, y: c.height + 66, fontSize: 10})
  })
}
