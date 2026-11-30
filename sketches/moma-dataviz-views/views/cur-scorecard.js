// cur-scorecard: one row per curator with 5+ themed shows that have work lists, eight small bars.
// Click a column header to sort; the toggle credits only each show's first-listed curator.
// Data: data/cur-scorecard.json (data/build_cur-scorecard.py).
window.views = window.views || {}
window.views['cur-scorecard'] = function(sel){
  var NAVY = '#1d3557'
  var ANCHORS = ['Arthur Drexler', 'Juliet Kinchin', 'John Szarkowski', 'William S. Lieberman', 'Alfred H. Barr, Jr.', 'Ann Temkin']
  var cols = [
    {key: 'shows', long: ['shows', 'with lists'], short: 'shows', fmt: d => d},
    {key: 'dpy', long: ['debuts', 'per year'], short: 'debuts/yr', fmt: d => Math.round(d)},
    {key: 'self', long: ['re-shows last', 'in own show'], short: 'from own shows', pct: true},
    {key: 'ownrep', long: ['shows repeating', 'own earlier works'], short: 'own repeats', pct: true},
    {key: 'acqshows', long: ['shows with', 'own intake'], short: 'own intake', pct: true},
    {key: 'others', long: ['intake shown by', 'others in 10 yrs'], short: 'others reuse', pct: true},
    {key: 'rerun', long: ['works that', 'were re-shows'], short: 're-show share', pct: true},
    {key: 'gap', long: ['median yrs', 'since last show'], short: 'gap, yrs', fmt: d => d.toFixed(d < 10 ? 1 : 0)},
  ]
  cols.forEach(c => { if (c.pct) c.fmt = d => Math.round(d*100) + '%' })

  var root = sel.append('div.cur-sc')
  root.append('h3').text('Curator scorecard')
  var toggle = root.append('div.cur-sc-toggle')
  var chart = root.append('div.cur-sc-chart')
  root.append('div.cur-sc-note').text('Themed shows only (no collection galleries, rehangs or acquisition roundups). Intake: works whose first MoMA show was the curator’s and that were accessioned from 2 years before to 1 year after it; MoMA doesn’t record who acquired a work.')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  var variant = 'all', sortKey = 'self', data

  toggle.append('button').text('lead curator only')
    .on('click', function(){
      variant = variant == 'all' ? 'lead' : 'all'
      d3.select(this).classed('on', variant == 'lead')
      lastWidth = 0; render()
    })

  fetch('data/cur-scorecard.json').then(r => r.json()).then(d => {
    data = d
    render()
    d3.select(window).on('resize.cur-sc', render)
  })

  var lastWidth = 0
  function render(){
    var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
    if (width == lastWidth || !data) return
    lastWidth = width
    chart.html('')
    var mobile = width < 600
    var rows = data.rows.filter(d => d[variant]).map(d => Object.assign({name: d.name, dept: d.dept}, d[variant]))
    var col = cols.find(c => c.key == sortKey)
    rows.sort((a, b) => (a[sortKey] == null) - (b[sortKey] == null) || b[sortKey] - a[sortKey] || b.shows - a.shows)

    var ROW = mobile ? 15 : 15, labelW = mobile ? 96 : 150
    var c = d3.conventions({
      sel: chart, totalWidth: width, height: rows.length*ROW,
      margin: {top: mobile ? 78 : 44, right: mobile ? 2 : 6, bottom: 6, left: labelW}
    })
    var cw = c.width/cols.length, pad = mobile ? 4 : 8
    var barW = mobile ? cw - pad : cw - pad - 30

    // headers: the only control
    var head = c.svg.appendMany('g.cur-sc-head', cols)
      .translate((d, i) => [i*cw, 0])
      .classed('on', d => d.key == sortKey)
      .on('click', d => { sortKey = d.key; lastWidth = 0; render() })
    head.append('rect').at({x: -2, y: mobile ? -76 : -42, width: cw, height: mobile ? 76 : 40, fill: 'rgba(0,0,0,0)'})
    if (mobile){
      head.append('text').at({transform: 'translate(3,-6) rotate(-55)'}).text(d => d.short + (d.key == sortKey ? ' ▾' : ''))
    } else {
      head.appendMany('text', d => d.long.map((t, j) => ({t: t, j: j, d: d})))
        .at({x: 0, y: e => -22 + e.j*13}).text(e => e.t + (e.j == 1 && e.d.key == sortKey ? ' ▾' : ''))
    }

    // per column: track, median line, bars
    cols.forEach((col, i) => {
      var vals = rows.map(d => d[col.key]).filter(v => v != null)
      var max = col.pct ? 1 : d3.max(vals)
      var x = d3.scaleLinear().domain([0, max]).range([0, barW])
      col.x = x
      var g = c.svg.append('g').translate([i*cw, 0])
      g.append('rect').at({width: barW, height: c.height, fill: '#EAECED'})
      var med = d3.median(vals)
      g.append('path').at({d: 'M' + x(med) + ',0V' + c.height, stroke: '#888', strokeDasharray: '2 2'})
      var row = g.appendMany('g', rows).translate((d, j) => [0, j*ROW])
      row.filter(d => d[col.key] != null).append('rect')
        .at({y: 3, height: ROW - 6, width: d => Math.max(1, x(d[col.key])), fill: color})
      row.filter(d => d[col.key] == null).append('text.cur-sc-na').at({x: 2, y: ROW/2, dy: '.33em'}).text('–')
      if (!mobile) row.filter(d => d[col.key] != null).append('text.cur-sc-val')
        .at({x: barW + 3, y: ROW/2, dy: '.33em', fill: d => d.name == 'Paola Antonelli' ? NAVY : '#555'})
        .text(d => col.fmt(d[col.key]))
    })

    var label = c.svg.appendMany('text.cur-sc-label', rows)
      .at({x: -6, y: (d, j) => j*ROW + ROW/2, dy: '.33em', textAnchor: 'end', fill: d => d.name == 'Paola Antonelli' ? NAVY : ANCHORS.includes(d.name) ? '#222' : '#777'})
      .classed('a', d => d.name == 'Paola Antonelli').classed('anchor', d => ANCHORS.includes(d.name))
      .text(d => d.name.replace(', Jr.', ''))
    label.each(function(){
      var str = this.textContent
      while (this.getComputedTextLength() > labelW - 10 && str.length > 4){
        str = str.slice(0, -1).trim(); this.textContent = str + '…'
      }
    })

    c.svg.appendMany('rect.cur-sc-hit', rows)
      .at({x: -labelW, y: (d, j) => j*ROW, width: labelW + c.width, height: ROW})
      .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
  }

  function color(d){ return d.name == 'Paola Antonelli' ? NAVY : ANCHORS.includes(d.name) ? '#555' : '#aaa' }

  function pct(v){ return v == null ? '–' : Math.round(v*100) + '%' }
  function showTip(d){
    var html = '<b>' + d.name + '</b>'
      + '<div class="cur-sc-tip-sub">' + (d.dept || '') + ' · ' + d.y0 + '–' + d.y1 + ' · ' + d.shows + ' themed shows with lists (' + d.credited + ' credited)</div>'
      + '<div>' + d.debuts + ' MoMA debuts, ' + d.dpy + ' a year</div>'
      + '<div>' + d.reshows + ' of ' + d.apps + ' works were re-shows (' + pct(d.rerun) + '), median ' + (d.gap == null ? '–' : d.gap) + ' yrs since last shown</div>'
      + '<div>' + d.same + ' of ' + d.known + ' re-shows last shown in own show (' + pct(d.self) + '); '
      + pct(d.pool) + ' of their department’s listed works in those years were in their shows</div>'
      + '<div>' + d.ownrepN + ' of ' + (d.shows - 1) + ' later shows repeat a work from their earlier shows</div>'
      + '<div>' + d.intake + ' intake works; ' + d.acqshowsN + ' of ' + d.shows + ' shows include one (' + d.backN + ' only via earlier intake)</div>'
      + '<div>' + d.oth10 + ' of ' + d.old + ' intake works debuting by 2014 were in a show by other listed curators within 10 yrs (' + d.othall + ' of ' + d.intake + ' ever)</div>'
    tooltip.html(html).classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
