Promise.all(['data.json', 'buckets.json', 'doublings.json'].map(d => fetch(d).then(r => r.json()))).then(([data, buckets, doublings]) => {
  function render(){
    if (!d3.select('.wy').node().offsetWidth) return // not laid out yet; resize renders it
    drawYears(d3.select('.c-years .chart').html(''), data.groups)
    drawDoublings(d3.select('.c-dw .chart').html(''), doublings.wealth, true)
    drawDoublings(d3.select('.c-di .chart').html(''), doublings.income, false)
    drawBuckets(d3.select('.c-wealth .chart').html(''), buckets, 'wealth')
    drawBuckets(d3.select('.c-income .chart').html(''), buckets, 'income')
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
