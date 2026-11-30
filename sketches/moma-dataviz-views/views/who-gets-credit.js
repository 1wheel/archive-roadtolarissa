window.views = window.views || {}

window.views['who-gets-credit'] = function(sel, data){
  var roles = [
    {key: 'journalist-newsroom', label: 'journalist / newsroom', color: '#1d3557'},
    {key: 'designer', label: 'designer', color: '#8d99a6'},
    {key: 'studio', label: 'studio', color: '#b5bec6'},
    {key: 'academic-lab', label: 'academic / lab', color: '#a3b8a8'},
    {key: 'company', label: 'company', color: '#c9b79c'},
    {key: 'scientist', label: 'scientist', color: '#7a9e9f'},
    {key: 'artist', label: 'artist', color: '#d9cbb3'},
    {key: 'unsure', label: 'low-confidence guess', color: '#fff'},
  ]
  var roleByKey = {}
  roles.forEach(d => roleByKey[d.key] = d)
  var named = {'5926': 1, '5756': 1, '5453': 1, '58': 1}

  var state = {unit: 'works', shows: 'core', low: 'guess'}

  var root = sel.append('div.wgc')
  root.append('h3').text('Who gets credited')

  var controls = root.append('div.wgc-controls')
  function toggle(label, key, opts){
    var ctl = controls.append('div.wgc-ctl')
    ctl.append('span').text(label)
    var btns = ctl.append('div.wgc-toggle').appendMany('button', opts)
      .text(d => d[1])
      .on('click', d => { state[key] = d[0]; render() })
    return () => btns.classed('on', d => state[key] == d[0])
  }
  var syncs = [
    toggle('Count', 'unit', [['works', 'works'], ['names', 'credited names']]),
    toggle('Shows', 'shows', [['core', 'core'], ['all', 'all data vis, 15+ works']]),
    toggle('Low-confidence roles', 'low', [['guess', 'use guess'], ['grey', 'grey out']]),
  ]

  var chart = root.append('div.wgc-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.wgc-tooltip.tooltip-hidden')

  function roleOf(a){
    if (!a) return 'unsure'
    if (state.low == 'grey' && a.role_confidence == 'low') return 'unsure'
    return roleByKey[a.role_guess] ? a.role_guess : 'unsure'
  }

  function tally(workIds){
    var byRole = {}
    roles.forEach(r => byRole[r.key] = {value: 0, names: {}})
    workIds.forEach(wid => {
      var w = data.works[wid]
      if (!w) return
      var ids = w.artists && w.artists.length ? w.artists : [null]
      ids.forEach(aid => {
        var a = aid && data.artists[aid]
        var r = roleOf(a)
        var name = a ? a.name : '(no credit)'
        var n = byRole[r].names
        if (state.unit == 'works'){
          byRole[r].value += 1/ids.length
        } else if (!n[name]){
          byRole[r].value += 1
        }
        n[name] = (n[name] || 0) + 1
      })
    })
    var total = d3.sum(roles, r => byRole[r.key].value)
    var x0 = 0
    var segs = roles.map(r => {
      var v = byRole[r.key].value
      var s = {role: r, value: v, share: total ? v/total : 0, x0: x0, names: byRole[r.key].names}
      x0 += s.share
      return s
    })
    return {segs, total}
  }

  function render(){
    syncs.forEach(f => f())

    var shows = data.shows.filter(s => {
      if (!s.n_works) return false
      if (named[s.id]) return true
      if (state.shows == 'core') return s.fit == 'core'
      return s.is_dataviz && s.fit != 'out' && s.n_works >= 15
    })
    var rows = shows.map(s => Object.assign({show: s}, tally(s.work_ids)))
    var allIds = {}
    shows.forEach(s => s.work_ids.forEach(id => allIds[id] = 1))
    var summary = Object.assign({show: {title: 'All works in these shows', year: ''}, isSummary: true}, tally(Object.keys(allIds)))

    var width = Math.min(1000, root.node().getBoundingClientRect().width || 1000)
    var narrow = width < 640
    var labelW = narrow ? 0 : 270
    var rightW = 44
    var barH = narrow ? 12 : 14
    var rowH = narrow ? 34 : 20
    var top = 72
    var summaryGap = 16
    var innerW = width - labelW - rightW
    var height = top + rowH + summaryGap + rows.length*rowH + 24

    chart.html('')
    var svg = chart.append('svg').at({width, height})
    var g = svg.append('g').translate([labelW, top])

    var x = d3.scaleLinear().range([0, innerW])
    var rowY = (d, i) => d.isSummary ? 0 : rowH + summaryGap + i*rowH
    var barOff = narrow ? rowH - barH - 3 : (rowH - barH)/2

    g.append('rect.wgc-panel').at({x: 0, y: rowH + summaryGap - 4, width: innerW, height: rows.length*rowH + 8})
    g.appendMany('line.wgc-grid', [.25, .5, .75])
      .at({x1: x, x2: x, y1: rowH + summaryGap - 4, y2: rowH + summaryGap + rows.length*rowH + 4})

    var axisY = rowH + summaryGap + rows.length*rowH + 18
    g.appendMany('text.wgc-axis', narrow ? [0, .5, 1] : [0, .25, .5, .75, 1])
      .at({x, y: axisY, textAnchor: d => d == 0 ? 'start' : d == 1 ? 'end' : 'middle'})
      .text(d => d == 1 && !narrow ? '100% of ' + (state.unit == 'works' ? 'works' : 'names') : d*100 + '%')

    var rowSel = g.appendMany('g.wgc-row', [summary].concat(rows))
      .translate((d, i) => [0, rowY(d, i - 1)])
      .classed('named', d => named[d.show.id])
      .classed('summary', d => d.isSummary)

    var lab = rowSel.append('text.wgc-label')
      .at({x: narrow ? 0 : -8, y: narrow ? 10 : rowH/2 + 4, textAnchor: narrow ? 'start' : 'end'})
    lab.append('tspan.wgc-year').text(d => d.show.year ? d.show.year + ' ' : '')
    lab.append('tspan').text(d => trunc(d.show.title.split(':')[0], narrow ? 48 : 34))
      .on('click', d => d.show.url && window.open(d.show.url, '_blank'))
      .st({cursor: d => d.show.url ? 'pointer' : ''})

    rowSel.append('text.wgc-total')
      .at({x: innerW + 6, y: barOff + barH - 2})
      .text(d => Math.round(d.total))

    rowSel.appendMany('rect.wgc-seg', d => d.segs.filter(s => s.value > 0).map(s => Object.assign(s, {row: d})))
      .at({x: d => x(d.x0), width: d => Math.max(0, x(d.share) - x(0) - (d.share > .004 ? 1 : 0)), y: barOff, height: barH})
      .st({fill: d => d.role.color, stroke: d => d.role.key == 'unsure' ? '#bbb' : '', strokeWidth: d => d.role.key == 'unsure' ? .5 : ''})
      .on('mouseover', showTip)
      .on('mousemove', moveTip)
      .on('mouseout', () => tooltip.classed('tooltip-hidden', true))

    // direct labels above the summary bar, staggered when crowded
    var sumSegs = summary.segs.filter(s => s.value > 0)
    var lastX = []
    sumSegs.forEach(s => {
      s.cx = x(s.x0 + s.share/2)
      s.w = s.role.label.length*6 + 8
      s.anchor = s.cx < s.w/2 ? 'start' : s.cx > innerW - s.w/2 ? 'end' : 'middle'
      s.left = s.anchor == 'start' ? s.cx - 4 : s.anchor == 'end' ? s.cx - s.w + 4 : s.cx - s.w/2
      var lvl = 0
      while (s.left < (lastX[lvl] || -1e9)) lvl++
      s.lvl = lvl
      lastX[lvl] = s.left + s.w
    })
    var extra = Math.max(0, d3.max(sumSegs, s => s.lvl) - 3)*14
    svg.at({height: height + extra})
    g.translate([labelW, top + extra])
    var dlBase = narrow ? -4 : barOff
    var dl = g.appendMany('g.wgc-dl', sumSegs).translate(d => [d.cx, 0])
    dl.append('line').at({y1: d => dlBase - 8 - d.lvl*14, y2: barOff})
    dl.append('text').at({y: d => dlBase - 10 - d.lvl*14, textAnchor: d => d.anchor})
      .text(d => d.role.label)
      .st({fill: d => d.role.key == 'journalist-newsroom' ? '#1d3557' : '#555'})
  }

  function trunc(s, n){ return s.length > n ? s.slice(0, n - 1) + '…' : s }

  function showTip(d){
    var names = Object.keys(d.names).sort((a, b) => d.names[b] - d.names[a] || d3.ascending(a, b))
    var max = 24
    var html = '<b>' + d.row.show.title + (d.row.show.year ? ' (' + d.row.show.year + ')' : '') + '</b><br>'
      + '<span class="wgc-tt-role" style="border-color:' + d.role.color + '">' + d.role.label + '</span> '
      + (state.unit == 'works' ? d3.format('.1f')(d.value) + ' works' : d.value + ' names')
      + ' · ' + d3.format('.0%')(d.share)
      + '<div class="wgc-tt-names">' + names.slice(0, max).map(n => esc(n) + (d.names[n] > 1 ? ' <span>' + d.names[n] + '</span>' : '')).join('<br>')
      + (names.length > max ? '<br><span>+' + (names.length - max) + ' more</span>' : '') + '</div>'
    tooltip.html(html).classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event
    var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = e.pageX + 14
    if (left + tw > window.scrollX + window.innerWidth - 8) left = e.pageX - tw - 14
    var topPx = e.pageY + 14
    if (topPx + th > window.scrollY + window.innerHeight - 8) topPx = e.pageY - th - 14
    tooltip.st({left: Math.max(8, left), top: Math.max(window.scrollY + 8, topPx)})
  }
  function esc(s){ return String(s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])) }

  render()
  var lastW = 0
  window.addEventListener('resize', () => {
    var w = root.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 20){ lastW = w; render() }
  })
}
