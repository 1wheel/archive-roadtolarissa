// Table: P(27/7/7) in one game, expected 27/7/7 games over his career, P(none), under
// each model; then the better model's numbers for a few neighbouring triples.
window.drawModels = function(games, res){
  var sel = d3.select('.c-models .chart').html('')
  if (!sel.node()) return
  var N = games.length
  sel.append('div.title').text('P(27/7/7) in one game, and over ' + d3.format(',')(N) + ' games')
  var acc = res.accuracy
  sel.append('div.sub').text('Expected count = per-game probability summed over his games. P(none) = chance a career like his has no 27/7/7 game. ' +
    (acc ? (util.isMobile(sel) ? 'The grey second line in each cell refits the model with the game’s own season held out (the next section).' : 'The last two columns refit each model with the game’s own season held out (the next section); the first three use all games.') : ''))

  var ptsAst = res.copula_R ? d3.format('+.2f')(res.copula_R[0][2]) : '−0.16'
  var order = ['uniform', 'indep', 'joint_kde', 'poisson', 'nb_indep', 'nb_copula']
  var labels = {
    uniform: 'Uniform box (17–37, 2–12, 2–12), from the post',
    indep: 'His three marginals, assumed independent',
    joint_kde: 'His joint distribution, smoothed with a 3-D kernel',
    poisson: 'Poisson for each stat given minutes and season; independent',
    nb_indep: 'Negative binomial for each stat given minutes and season; independent',
    nb_copula: 'Negative binomial for each stat given minutes and season, with the three stats’ residuals correlated (points vs assists ' + ptsAst + '; the count model used above)',
  }
  var rows = order.filter(function(k){ return res.models[k] }).map(function(k){ return Object.assign({key: k, name: labels[k], cv: acc && acc.pT[k]}, res.models[k]) })
  var maxE = d3.max(rows, function(d){ return d.expected })
  var wrap = sel.append('div.models-wrap')
  var t = wrap.append('table')
  // on narrow screens the held-out numbers go under the in-sample ones in the same cells
  var stack = acc && util.isMobile(sel)
  var hdr = ['model', 'P(27/7/7) per game', 'expected 27/7/7 games', '', 'P(none)']
  if (acc && !stack) hdr = hdr.concat(['P per game, season held out', 'expected, season held out'])
  t.append('thead').append('tr').appendMany('th', hdr).text(function(d){ return d }).classed('num', function(d, i){ return i !== 0 && i !== 3 }).classed('bar', function(d, i){ return i === 3 }).classed('cv', function(d, i){ return i >= 5 })
  var tr = t.append('tbody').appendMany('tr', rows).classed('hi', function(d){ return d.key === 'nb_copula' })
  tr.append('td').text(function(d){ return d.name })
  var tdP = tr.append('td.num').text(function(d){ return util.fmtP(d.p) })
  var tdE = tr.append('td.num').text(function(d){ return d.expected.toFixed(2) })
  tr.append('td.bar').append('div').st({width: function(d){ return Math.round(110 * d.expected / maxE) + 'px' }})
  tr.append('td.num').text(function(d){ return d3.format('.0%')(d.p_zero) })
  if (acc && !stack){
    tr.append('td.num.cv').text(function(d){ return d.cv ? util.fmtP(d.cv.p) : '' })
    tr.append('td.num.cv').text(function(d){ return d.cv ? d.cv.expected.toFixed(2) : '' })
  }
  if (stack){
    tdP.append('div.cv-under').text(function(d){ return d.cv ? util.fmtP(d.cv.p) + ' held out' : '' })
    tdE.append('div.cv-under').text(function(d){ return d.cv ? d.cv.expected.toFixed(2) + ' held out' : '' })
  }

  // other triples under the correlated count model
  sel.append('div.title').st({marginTop: '22px'}).text('The same, for nearby triples, under the count model')
  sel.append('div.sub').text('Actual = how many times he has had that exact line.')
  var tr2rows = res.triples
  var t2 = sel.append('div.models-wrap').append('table')
  var hdr2 = ['pts / reb / ast', 'P per game', 'expected games', '', 'P(none)', 'actual']
  t2.append('thead').append('tr').appendMany('th', hdr2).text(function(d){ return d }).classed('num', function(d, i){ return i >= 1 && i !== 3 }).classed('bar', function(d, i){ return i === 3 })
  var maxE2 = d3.max(tr2rows, function(d){ return d.expected })
  var tr2 = t2.append('tbody').appendMany('tr', tr2rows).classed('hi', function(d){ return d.triple.join('/') === '27/7/7' })
  tr2.append('td').text(function(d){ return d.triple.join(' / ') })
  tr2.append('td.num').text(function(d){ return util.fmtP(d.p) })
  tr2.append('td.num').text(function(d){ return d.expected.toFixed(2) })
  tr2.append('td.bar').append('div').st({width: function(d){ return Math.round(110 * d.expected / maxE2) + 'px' }})
  tr2.append('td.num').text(function(d){ return d3.format('.0%')(d.p_zero) })
  tr2.append('td.num').text(function(d){ return d.obs })
}
