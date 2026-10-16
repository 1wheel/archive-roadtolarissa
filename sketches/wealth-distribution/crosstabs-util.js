// helpers for the cross-tab sections (draw-groups/trends/composition/states)
window.ctUtil = (function(){
  // place the shared tooltip next to the current mouse event
  function showTT(html){
    util.tt.html(html).classed('tooltip-hidden', false)
    var ttW = util.tt.node().offsetWidth, ex = d3.event.pageX, ey = d3.event.pageY
    var left = ex + 16 + ttW > window.scrollX + document.documentElement.clientWidth ? ex - 16 - ttW : ex + 16
    util.tt.st({left: Math.max(window.scrollX + 4, left), top: ey - 20})
  }
  function hideTT(){ util.tt.classed('tooltip-hidden', true) }

  var DIM_LABELS = {age: 'Age of head', income: 'Income percentile', educ: 'Education of head', race: 'Race or ethnicity', housing: 'Housing'}
  var SHORT = {'No high school diploma': 'No HS diploma', 'High school diploma': 'HS diploma', 'Other or multiple': 'Other/multiple', 'Renter or other': 'Renter/other'}

  return {showTT, hideTT, DIM_LABELS, SHORT}
})()
