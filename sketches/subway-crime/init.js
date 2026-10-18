window.init = function(){
  if (!window.data) return
  drawMultiples(data)
  drawIndex(data)
  drawCompstat(data)
  drawMurder(data)
}

window.DATA_V = '20261018i'
fetch('data.json?v=' + DATA_V).then(r => r.json()).then(d => { window.data = d; init() })

var rT, lastW = window.innerWidth
d3.select(window).on('resize.subway', () => {
  if (window.innerWidth == lastW) return
  lastW = window.innerWidth
  clearTimeout(rT); rT = setTimeout(init, 150)
})
