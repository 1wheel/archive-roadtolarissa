window.init = function(){
  if (!window.data) return
  var d = window.data
  d.byKey = {}
  d.rows.forEach(r => d.byKey[r.year + ':' + r.grade] = r)
  d.years = d3.extent(d.rows, r => r.year)
  drawByGrade(d)
  drawByYear(d)
  drawCohort(d)
  drawFlows(d)
  drawShare(d)
}

fetch('data.json?v=20261031a').then(r => r.json()).then(d => { window.data = d; init() })

var rT, lastW = window.innerWidth
d3.select(window).on('resize.page', () => {
  if (window.innerWidth == lastW) return
  lastW = window.innerWidth
  clearTimeout(rT); rT = setTimeout(init, 150)
})
