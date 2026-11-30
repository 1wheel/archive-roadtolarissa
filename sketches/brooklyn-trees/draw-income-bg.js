var bgState = {level: 'tract', area: 'nyc', by: 'income', w: 'units'}

fetch('income_bg.json?v=1').then(r => r.json()).then(d => {
  window.incBg = d
  drawIncomeBg()
})

d3.selectAll('.bg-controls button').on('click', function(){
  var k = this.parentNode.dataset.k
  bgState[k] = this.dataset.v
  d3.select(this.parentNode).selectAll('button').classed('on', function(){ return this.dataset.v == bgState[k] })
  drawIncomeBg()
})

function drawIncomeBg(){
  var s = bgState, L = window.incBg[s.level], A = L[s.area], rows = A[s.by][s.w]
  var f0 = d3.format(',.0f'), f2 = d3.format('.2f'), fr = d3.format('.2f')
  var unit = {zip: 'zip code', tract: 'tract', bg: 'block group'}[s.level]
  var units = {zip: 'zip codes', tract: 'tracts', bg: 'block groups'}[s.level]
  var labels = s.by == 'income' ? ['Lowest income', 'Highest income'] : ['Least white', 'Most white']

  var grid = d3.select('.bg-grid').html('')
  var M = [['alive', 'Trees per ' + unit], ['per_km2', 'Trees per km² of land outside parks'],
    ['per_km', 'Trees per km of surveyed street'], ['per_1k', 'Trees per 1,000 residents']]
  M.forEach(m => barPanel(grid, m[1], rows.map(r => r[m[0]]), f0, '#1d3557', labels))

  var st = A.stats, dropped = d3.entries(L.dropped).filter(d => d.value)
  var ratios = M.map(m => '×' + fr(rows[9][m[0]]/rows[0][m[0]]) + ' ' + {alive: 'per ' + unit, per_km2: 'per km²', per_km: 'per km of street', per_1k: 'per resident'}[m[0]])
  var reg = st.reg, fe = st.reg_fe
  var coef = r => f2(r.coef.log2_income[0]) + ' ± ' + f2(r.coef.log2_income[1]) + ' trees per km per doubling of income, ' +
    f2(r.coef.white[0]/10) + ' ± ' + f2(r.coef.white[1]/10) + ' per 10 points of white share'
  var lines = [
    d3.format(',')(st.n) + ' ' + units + (s.area == 'bk' ? ' in Brooklyn' : '') + '. Citywide, ' + d3.format(',')(L.total - L.nyc.stats.n) + ' of ' + d3.format(',')(L.total) + ' dropped (' +
      dropped.map(d => d.value + ' ' + d.key).join(', ') + ').',
    'Highest vs lowest group: ' + ratios.join(', ') + '.',
    'Spearman across ' + units + ', with ' + (s.by == 'income' ? 'income' : 'white share') + ': ' +
      M.map(m => f2(st[m[0]][s.by]) + ' ' + {alive: 'per ' + unit, per_km2: 'per km²', per_km: 'per km', per_1k: 'per resident'}[m[0]]).join(', ') +
      '. Income vs white share: ' + f2(st.income_white_spearman) + '.',
    'Trees per km of street on log income and white share: R² ' + d3.format('.1%')(reg.r2) + '; ' + coef(reg) + '.' +
      (fe ? ' With borough fixed effects: R² ' + d3.format('.1%')(fe.r2) + '; ' + coef(fe) + '.' : '')
  ]
  if (st.within) lines.push('Spearman of trees per km of street with income, within each borough: ' +
    d3.entries(st.within).map(d => d.key + ' ' + f2(d.value.income) + ' (' + d3.format(',')(d.value.n) + ')').join(', ') + '.')
  d3.select('.bg-stats').html('').appendMany('p', lines).text(d => d)
}
