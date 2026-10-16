// Cross-tab sections (.crosstabs): self-contained. Reads crosstabs.json, states.json and cutoffs.json
// (for the nominal factor and the national reference lines); follows the page's dollars toggle.
;(function(){
  var cs = {real: true, year: 2025, trendDim: 'age'}
  var V = '20261016b'   // bump when crosstabs.json / states.json change
  var get = f => fetch(f + '?v=' + V).then(r => r.json())
  var ct, cut, sd

  function draw(){
    if (ct && cut){ drawGroups(ct, cut, cs); drawTrends(ct, cut, cs); drawComposition(ct, cs) }
    if (sd) drawStates(sd)
  }

  // follow the global dollars toggle without replacing its handler
  d3.selectAll('.global .dollars button').on('click.crosstabs', function(){ cs.real = this.dataset.v == 'real'; draw() })

  d3.selectAll('.crosstabs .cutoff-legend').each(function(){
    var leg = d3.select(this)
    ;['top50', 'top10', 'top1', 'top01'].forEach(g => {
      var it = leg.append('span.item')
      it.append('span.dot').st({background: util.COLORS[g], borderColor: util.COLORS[g]})
      it.append('span').text(util.LABELS[g])
    })
    var it = leg.append('span.item')
    it.append('span.dot.hollow')
    it.append('span').text('95% interval wider than ±25%')
    if (this.parentNode.classList.contains('c-groups')){
      var it2 = leg.append('span.item')
      it2.append('span.dash')
      it2.append('span').text('all households')
    }
  })

  function setupToggles(){
    var short = document.documentElement.clientWidth < 560
    d3.selectAll('.crosstabs .year-toggle').selectAll('button').data(ct.years).enter().append('button')
      .text(d => short ? "'" + String(d).slice(2) : d).classed('on', d => d == cs.year)
      .on('click', y => {
        cs.year = y
        d3.selectAll('.crosstabs .year-toggle button').classed('on', d => d == y)
        drawGroups(ct, cut, cs); drawComposition(ct, cs)
      })
    var names = {age: 'age', income: 'income', educ: 'education', race: 'race/ethnicity', housing: 'housing'}
    d3.select('.crosstabs .dim-toggle').selectAll('button').data(Object.keys(ct.dims)).enter().append('button')
      .text(d => names[d]).classed('on', d => d == cs.trendDim)
      .on('click', d => {
        cs.trendDim = d
        d3.selectAll('.crosstabs .dim-toggle button').classed('on', b => b == d)
        drawTrends(ct, cut, cs)
      })
  }

  Promise.all([get('crosstabs.json'), get('cutoffs.json')])
    .then(([a, b]) => { ct = a; cut = b; setupToggles(); draw() })
    .catch(e => d3.select('.c-groups .chart').text('could not load crosstabs.json'))
  get('states.json').then(d => { sd = d; draw() })
    .catch(e => d3.select('.c-states .chart').text('could not load states.json'))

  var rT, lastW = window.innerWidth
  d3.select(window).on('resize.crosstabs', () => {
    if (window.innerWidth == lastW) return
    lastW = window.innerWidth
    clearTimeout(rT); rT = setTimeout(draw, 150)
  })
})()
