fetch('data.json').then(r => r.json()).then(data => {
  function render(){
    if (!d3.select('.wy').node().offsetWidth) return // not laid out yet; resize renders it
    drawYears(d3.select('.c-years .chart').html(''), data.groups)
    drawMonths(d3.select('.c-months .chart').html(''), data)
  }
  render()

  var w = window.innerWidth
  window.addEventListener('resize', () => {
    if (w == window.innerWidth) return
    w = window.innerWidth
    render()
  })
})
