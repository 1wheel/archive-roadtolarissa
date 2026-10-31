// Loads data/main.json plus the angle files, builds controls ONCE, then calls each draw fn.
// Draw fns redraw only their .chart div (marks); controls live outside it and are never rebuilt.
var V = '20261031d'
window.state = {flowMode: 'count', censusPeriod: '2011'}

// [window function name, container selector] — More-charts files may be missing; each call is guarded
window.CHARTS = [
  ['drawFlowBars', '.c-flow-bars'],
  ['drawSchoolEnds', '.c-school-ends'],
  ['drawBorough5to6', '.c-borough-5to6'],
  ['drawTransitionDumbbell', '.c-transition-dumbbell'],
  ['drawCensusVsSchools', '.c-census-vs-schools'],
  ['drawBoroughYears', '.c-borough-years'],
  ['drawGradeProfile', '.c-grade-profile'],
  ['drawSectorShare', '.c-sector-share'],
  ['drawPrivateAffiliation', '.c-private-affiliation'],
  ['drawHomeschool', '.c-homeschool'],
  ['drawDistrictMap', '.c-district-map'],
]

var FILES = {
  main: 'main.json',
  a1: 'a1-district-5to6.json', a3: 'a3-ninth-grade-bulge.json', a4: 'a4-longrun-by-grade.json',
  a7: 'a7-private-by-affiliation.json', a8: 'a8-homeschool.json', a9: 'a9-continuing-schools.json',
  a11: 'a11-twelfth-vs-eighth.json', a12: 'a12-sector-share-by-grade.json', a13: 'a13-borough-5to6-by-year.json',
}

function drawOne(name){
  var fn = window[name]
  if (typeof fn != 'function' || !window.data) return
  try { fn(window.data) } catch (e){ console.error(name, e) }
}
window.drawAll = () => CHARTS.forEach(d => drawOne(d[0]))

function buildControls(){
  util.toggle('.c-flow-bars .toggle',
    [{label: 'students', value: 'count'}, {label: 'percent of district 5th grade', value: 'pct'}],
    state.flowMode, v => { state.flowMode = v; drawOne('drawFlowBars') })
  util.toggle('.c-census-vs-schools .toggle',
    [{label: 'all years, 2012-2025', value: '2011'}, {label: "comptroller's seven classes", value: 'report'}],
    state.censusPeriod, v => { state.censusPeriod = v; drawOne('drawCensusVsSchools') })
}

Promise.all(Object.keys(FILES).map(k =>
  fetch('data/' + FILES[k] + '?v=' + V).then(r => r.ok ? r.json() : null).catch(() => null).then(d => [k, d])
)).then(pairs => {
  var data = {}
  pairs.forEach(([k, d]) => data[k] = d)
  window.data = data
  buildControls()
  drawAll()
})

var rT, lastW = window.innerWidth
d3.select(window).on('resize.page', () => {
  if (window.innerWidth == lastW) return
  lastW = window.innerWidth
  clearTimeout(rT); rT = setTimeout(drawAll, 150)
})
