// reruns: one row per work in 2+ MoMA shows. Line from year made to last show,
// open tick = made, square = acquired, dots = shows. Rows sorted by first show.
// One show is highlighted (Elastic Mind 2008 by default); click any dot to switch.
window.views = window.views || {}
window.views['reruns'] = function(sel, data){
  var showById = {}
  data.shows.forEach(d => showById[d.id] = d)
  var showT = s => {
    var m = (s.start || '').match(/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/)
    if (m) return +m[1] + ((+m[2] || 7) - 1)/12 + ((+m[3] || 1) - 1)/365
    return s.year ? s.year + 0.5 : null
  }

  var allWorks = d3.entries(data.works)
    .filter(d => d.value.shows && d.value.shows.length >= 2)
    .map(d => {
      var w = d.value
      var shows = w.shows.map(id => showById[id]).filter(s => s && showT(s) != null)
        .map(s => ({id: s.id, t: showT(s), s: s}))
      shows.sort((a, b) => a.t - b.t)
      return {id: d.key, w: w, shows: shows, made: w.year_made, acq: w.year_acquired,
        first: shows[0] ? shows[0].t : 9999, n: shows.length}
    })
    .filter(d => d.n >= 2)

  var state = {min: 2, sort: 'first', hi: '58'}

  var root = sel.append('div').attr('class', 'reruns')
  root.append('h3').text('Reruns: works shown in two or more MoMA exhibitions')

  var controls = root.append('div').attr('class', 'reruns-controls')
  function buttonRow(label, key, opts){
    var g = controls.append('div').attr('class', 'reruns-group')
    g.append('span').attr('class', 'reruns-label').text(label)
    g.appendMany('button', opts)
      .text(d => d[1])
      .on('click', d => { state[key] = d[0]; render() })
      .classed('active', d => state[key] == d[0])
    return g
  }
  var gMin = buttonRow('Shows', 'min', [[2, '2+'], [3, '3+'], [4, '4+']])
  var gSort = buttonRow('Sort by', 'sort', [['first', 'first show'], ['made', 'year made'], ['acq', 'year acquired']])

  var hiSel = controls.append('div').attr('class', 'reruns-group')
  hiSel.append('span').attr('class', 'reruns-label').text('Highlight')
  var showCounts = {}
  allWorks.forEach(d => d.shows.forEach(s => showCounts[s.id] = (showCounts[s.id] || 0) + 1))
  var showOpts = Object.keys(showCounts).map(id => showById[id])
    .sort((a, b) => showT(a) - showT(b))
  var select = hiSel.append('select').on('change', function(){ state.hi = this.value; render() })
  select.appendMany('option', showOpts)
    .attr('value', d => d.id)
    .text(d => Math.floor(showT(d)) + ' ' + d.title.slice(0, 60) + ' (' + showCounts[d.id] + ')')

  var chart = root.append('div').attr('class', 'reruns-chart').st({position: 'relative'})
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  function render(){
    gMin.selectAll('button').classed('active', d => state.min == d[0])
    gSort.selectAll('button').classed('active', d => state.sort == d[0])
    select.property('value', state.hi)

    var works = allWorks.filter(d => d.n >= state.min)
    var key = {
      first: d => d.first,
      made: d => d.made || d.first,
      acq: d => d.acq || d.first,
    }[state.sort]
    works.sort((a, b) => key(a) - key(b) || a.first - b.first || (a.made || 0) - (b.made || 0))
    works.forEach((d, i) => d.i = i)
    var isHi = d => d.shows.some(s => s.id == state.hi)
    var ROW = works.length < 100 ? 12 : 6

    chart.html('')
    var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
    var mobile = width < 600
    var c = d3.conventions({
      sel: chart, totalWidth: width, height: works.length*ROW,
      margin: {top: 46, right: mobile ? 10 : 150, bottom: 30, left: 10}
    })

    var minYear = d3.min(works, d => Math.min(d.made || 9999, d.acq || 9999, d.first))
    c.x = d3.scaleLinear().domain([Math.floor(minYear/10)*10, 2027]).range([0, c.width])
    var y = i => i*ROW + ROW/2

    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    var ticks = c.x.ticks(mobile ? 5 : 12)
    c.svg.appendMany('path', ticks).at({d: d => 'M' + c.x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
    var fmt = d3.format('d')
    c.svg.append('g').translate([0, c.height]).call(d3.axisBottom(c.x).tickValues(ticks).tickFormat(fmt).tickSize(0).tickPadding(6))
      .call(g => g.select('.domain').remove())
    c.svg.append('g').call(d3.axisTop(c.x).tickValues(ticks).tickFormat(fmt).tickSize(0).tickPadding(6))
      .call(g => g.select('.domain').remove())
      .selectAll('text').at({fill: '#666'})

    // highlighted show: vertical rule + direct label
    var hs = showById[state.hi]
    if (hs){
      var hx = c.x(showT(hs))
      c.svg.append('path').at({d: 'M' + hx + ',0V' + c.height, stroke: '#1d3557', strokeWidth: 1, strokeDasharray: '2 2', opacity: .6})
    }

    var row = c.svg.appendMany('g.reruns-row', works).translate(d => [0, y(d.i)])

    row.append('rect').at({x: 0, y: -ROW/2, width: c.width, height: ROW, fill: 'rgba(0,0,0,0)'})
      .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

    var color = d => isHi(d) ? '#1d3557' : '#999'
    row.append('path').at({
      d: d => {
        var x0 = c.x(Math.min(d.made || d.first, d.acq || d.first, d.first))
        return 'M' + x0 + ',0H' + c.x(d.shows[d.n - 1].t)
      },
      stroke: color, strokeWidth: d => isHi(d) ? 1 : .6, opacity: d => isHi(d) ? .7 : .5,
      pointerEvents: 'none'
    })
    // made: short vertical tick
    row.filter(d => d.made).append('path')
      .at({d: d => 'M' + c.x(d.made) + ',-2.5v5', stroke: color, strokeWidth: 1, pointerEvents: 'none'})
    // acquired: small square
    row.filter(d => d.acq).append('rect')
      .at({x: d => c.x(d.acq) - 2, y: -2, width: 4, height: 4, fill: '#fff', stroke: color, strokeWidth: 1, pointerEvents: 'none'})
    // shows: dots; click to highlight that show
    row.appendMany('circle', d => d.shows.map(s => ({s: s, w: d})))
      .at({cx: d => c.x(d.s.t), r: d => d.s.id == state.hi ? 2.8 : 2.2,
        fill: d => d.s.id == state.hi ? '#1d3557' : isHi(d.w) ? '#457b9d' : '#555',
        cursor: 'pointer'})
      .on('mouseover', d => showTip(d.w, d.s)).on('mousemove', moveTip).on('mouseout', hideTip)
      .on('click', d => { state.hi = d.s.id; render() })

    // direct labels for the most-shown works
    if (!mobile){
      var lastY = -99
      var labeled = works.filter(d => d.n >= (state.min >= 4 ? 4 : 5)).filter(d => {
        if (y(d.i) - lastY < 11) return false
        lastY = y(d.i); return true
      })
      row.filter(d => labeled.indexOf(d) > -1).append('text')
        .at({x: d => c.x(d.shows[d.n - 1].t) + 5, dy: '.33em', class: 'reruns-halo'})
        .text(d => d.w.title.slice(0, 28) + (d.w.title.length > 28 ? '…' : '') + ' ' + d.n)
    }

    if (hs){
      var hiWorks = works.filter(isHi)
      var ly = hiWorks.length ? y(hiWorks[0].i) : 0
      var right = hx > c.width*0.6
      c.svg.append('text').at({x: hx + (right ? -6 : 6), y: Math.max(ly - 8, 10), textAnchor: right ? 'end' : 'start', class: 'reruns-halo reruns-hilabel'})
        .text(hs.title.split(':')[0] + ', ' + Math.floor(showT(hs)) + ' · ' + hiWorks.length + ' works')
    }

    // key in the top margin, drawn as data marks
    var keyG = c.svg.append('g').translate([0, -36]).attr('class', 'reruns-key')
    var kx = 0
    ;[['made', 'tick'], ['acquired', 'square'], ['shown', 'dot']].forEach(k => {
      var g = keyG.append('g').translate([kx, 0])
      if (k[1] == 'tick') g.append('path').at({d: 'M0,-2.5v5', stroke: '#555'})
      if (k[1] == 'square') g.append('rect').at({x: -2, y: -2, width: 4, height: 4, fill: '#fff', stroke: '#555'})
      if (k[1] == 'dot') g.append('circle').at({r: 2.2, fill: '#555'})
      g.append('text').at({x: 6, dy: '.33em'}).text(k[0])
      kx += 70
    })
    keyG.translate([c.width - kx + 10, -36])
  }

  function showTip(d, hover){
    var w = d.w
    var html = '<b>' + esc(w.title) + '</b><div class="reruns-tip-sub">' + esc(w.artist_display || '') + '</div>'
      + '<div class="reruns-tip-sub">made ' + (w.year_made || '?') + ' · acquired ' + (w.year_acquired || '?') + '</div>'
      + d.shows.map(s => '<div class="reruns-tip-show' + (hover && hover.id == s.id ? ' cur' : '') + (s.id == state.hi ? ' hi' : '') + '">'
        + Math.floor(s.t) + ' ' + esc(s.s.title) + '</div>').join('')
    tooltip.html(html).classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth
    var x = e.pageX + 12
    if (x + tw > window.scrollX + window.innerWidth - 8) x = e.pageX - tw - 12
    tooltip.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
  function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }

  render()
  var lastW = window.innerWidth
  window.addEventListener('resize', () => { if (window.innerWidth != lastW){ lastW = window.innerWidth; render() } })
}
