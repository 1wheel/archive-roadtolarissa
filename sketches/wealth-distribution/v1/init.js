window.state = {real: true, levelsScale: 'log', avgScale: 'log'}

window.init = function(){
  var data = window.wealthData
  if (!data) return
  if (!data.cpi) state.real = false
  drawShare(data)
  drawLevels(data, state)
  drawAvg(data, state)
}

util.toggle('.global .dollars', v => { state.real = v == 'real'; init() })
util.toggle('.c-levels .scale', v => { state.levelsScale = v; init() })
util.toggle('.c-avg .scale', v => { state.avgScale = v; init() })

window.DATA_V = '20261016a'   // bump when data.json changes so browsers refetch
fetch('data.json?v=' + window.DATA_V)
  .then(r => r.json())
  .then(data => { window.wealthData = data; init() })
  .catch(e => d3.select('.c-share .chart').text('could not load data.json'))

var rT, lastW = window.innerWidth
d3.select(window).on('resize.wealth', () => {
  if (window.innerWidth == lastW) return
  lastW = window.innerWidth
  clearTimeout(rT); rT = setTimeout(init, 150)
})
