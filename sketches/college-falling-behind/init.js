var FILES = {occ: 'occupations', gender: 'occupations-gender', teachers: 'teachers', metro: 'metro-teachers',
  premium: 'college-premium', penalty: 'teacher-penalty', gradPct: 'grad-percentile', ventiles: 'grad-ventiles', nondegree: 'nondegree-jobs', geo: 'geo-teachers', us: 'states-10m',
  tAnnual: 'teachers-annual', tAcs: 'teachers-acs-annual', tStates: 'teachers-states', spending: 'school-spending', naep: 'naep', moved: 'who-moved'}

var data = null
Promise.all(Object.keys(FILES).map(k => fetch('data/' + FILES[k] + '.json').then(r => r.json()).then(d => [k, d])))
  .then(pairs => {
    data = {}
    pairs.forEach(([k, d]) => data[k] = d)
    data.occ = data.occ.occupations
    data.gender = data.gender.occupations
    drawAll()
  })

function drawAll(){
  if (!data) return
  ;['drawScatter', 'drawGender', 'drawShare', 'drawGeo', 'drawMoved', 'drawCompanions', 'drawTeachers', 'drawText'].forEach(name => {
    try { window[name](data) } catch (e){ console.error(name, e) }
  })
}

// redraw only when the width actually changes (phones fire resize on scroll)
var lastW = window.innerWidth, resizeTid
d3.select(window).on('resize', function(){
  clearTimeout(resizeTid)
  resizeTid = setTimeout(function(){
    if (window.innerWidth === lastW) return
    lastW = window.innerWidth
    drawAll()
  }, 150)
})
