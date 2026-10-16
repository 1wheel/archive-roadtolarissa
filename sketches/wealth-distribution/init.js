window.state = {real: true}

window.init = function(){
  var data = window.cutoffData
  if (!data) return
  drawCutoffs(data, state)
  drawGrowth(data, state)
}

util.toggle('.global .dollars', v => { state.real = v == 'real'; init() })

window.DATA_V = '20261016a'   // bump when cutoffs.json changes so browsers refetch
fetch('cutoffs.json?v=' + window.DATA_V)
  .then(r => r.json())
  .then(data => { window.cutoffData = data; init() })
  .catch(e => d3.select('.c-cutoffs .chart').text('could not load cutoffs.json'))

var rT, lastW = window.innerWidth
d3.select(window).on('resize.wealth', () => {
  if (window.innerWidth == lastW) return
  lastW = window.innerWidth
  clearTimeout(rT); rT = setTimeout(init, 150)
})
