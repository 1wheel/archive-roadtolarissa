async function init(){
  var data = await (await fetch('data.json?v=20261227a')).json()

  var versions = [
    {title: 'Everyone’s income doubles', sub: 'Hypothetical', later: 'Doubled', fn: d => d.y1965*2},
    // growth falls in even steps from 2.1x in row 1 to 1.7x in row 100
    {title: 'Growth is flatter at the top', sub: 'Hypothetical: 2.1× at the bottom, 1.7× at the top', later: 'Flatter', fn: d => d.y1965*(2.1 - .4*(d.row - 1)/99)},
    {title: 'What happened', sub: '1965 and 2025', later: '2025', fn: d => d.y2025},
  ]
  versions.forEach(v => {
    v.rows = data.map(d => ({row: d.row, then: d.y1965, now: v.fn(d)}))
    v.rows.forEach(d => {
      d.growth = d.then ? d.now/d.then : null
      d.thenRatio = d.then/v.rows[49].then
      d.nowRatio = d.now/v.rows[49].now
    })
  })
  window.versions = versions
  var actual = versions[2].rows

  var usd = d3.format('$,.0f')
  var ratio = x => d3.format('.2f')(x) + '×'

  // same pixels per doubling of income in both density charts
  var mid = Math.sqrt(actual[49].then*actual[49].now)
  var span = [150, 1.5e6]
  var smoothing = 'Each row smoothed by about ±20% of its income; the three $0 rows are left out'
  var wides = [
    {title: 'Distribution of income', sub: smoothing, draw: drawDensity, keys: ['then', 'now'], domain: span,
      ticks: [1e3, 1e4, 1e5, 1e6], tickFormat: v => v == 1e6 ? '$1M' : '$' + v/1000 + 'k',
      readout: d => `Row ${d.row}: ${usd(d.then)} in 1965, ${usd(d.now)} in 2025`},
    {title: 'Distribution of income ÷ each year’s median', sub: smoothing, draw: drawDensity, keys: ['thenRatio', 'nowRatio'], domain: span.map(d => d/mid),
      ticks: [.01, .1, 1, 10], tickFormat: v => v + '×',
      readout: d => `Row ${d.row}: ${ratio(d.thenRatio)} the median in 1965, ${ratio(d.nowRatio)} in 2025`},
    {title: 'Income growth by row, 1965 to 2025', sub: 'The article’s 1965 incomes are 2025 incomes scaled down with growth estimates', draw: drawGrowth,
      readout: d => `Row ${d.row}: ${d.growth ? ratio(d.growth) : '$0 in both years'}`},
  ]

  var active = 100
  var frozen = false

  var colSel = d3.select('.columns').appendMany('div.column', versions)
  colSel.append('h2').text(d => d.title)
  colSel.append('div.sub').text(d => d.sub)
  colSel.append('div.readout')
  colSel.append('div.panel.linear')
  colSel.append('div.panel.log')

  var wideSel = d3.select('.wides').appendMany('div.wide', wides)
  wideSel.append('h2').text(d => d.title)
  wideSel.append('div.sub').text(d => d.sub)
  wideSel.append('div.wide-readout')
  wideSel.append('div.panel')

  function setActive(row){
    active = row
    colSel.each(function(v){
      var d = v.rows[row - 1]
      var cells = [
        ['row', 'Row ' + row], ['then', '1965'], ['later', v.later], ['key', 'growth'],
        ['key', 'income'], ['', usd(d.then)], ['', usd(d.now)], ['', d.growth ? ratio(d.growth) : '–'],
        ['key', '÷ median'], ['', ratio(d.thenRatio)], ['', ratio(d.nowRatio)], ['', ''],
      ]
      d3.select(this).select('.readout').html('').appendMany('div', cells)
        .attr('class', d => d[0]).text(d => d[1])
    })
    wideSel.select('.wide-readout').text(v => v.readout(actual[row - 1]))
    d3.selectAll('.panel').each(function(){ this.setRow(row) })
  }

  var onHover = row => { if (!frozen && row != active) setActive(row) }

  function render(){
    colSel.each(function(v){
      d3.select(this).selectAll('.panel').each(function(){
        drawPanel(d3.select(this), v, this.classList.contains('log'), onHover)
      })
    })
    wideSel.each(function(v){ v.draw(d3.select(this).select('.panel'), actual, onHover, v) })
    setActive(active)
  }

  d3.select(window)
    .on('keydown', () => { if (d3.event.key == 'Shift') frozen = true })
    .on('keyup', () => { if (d3.event.key == 'Shift') frozen = false })
    .on('blur', () => frozen = false)
    .on('resize', render)
  render()
}
