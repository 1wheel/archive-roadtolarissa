window.views = window.views || {}

window.views['makers'] = function(sel, data){
  var europe = 'Austrian Belgian British Croatian Cypriot Czech Danish Dutch Finnish French Georgian German Greek Hungarian Icelandic Irish Italian Latvian Luxembourger Norwegian Polish Portuguese Romanian Russian Scottish Serbian Slovak Spanish Swedish Swiss'.split(' ')
  var isEurope = {}
  europe.forEach(d => isEurope[d] = 1)

  var splits = {
    gender: {
      cats: [
        {key: 'female', label: 'women', color: '#1d3557', text: '#fff'},
        {key: 'male', label: 'men', color: '#a7b0b8', text: '#222'},
        {key: 'org', label: 'organizations', short: 'orgs', color: '#d8d1c3', text: '#222'},
        {key: 'unknown', label: 'unknown', color: '#fff', text: '#888'},
      ],
      of: a => a.is_org ? 'org' : (a.gender == 'female' || a.gender == 'male') ? a.gender : 'unknown',
    },
    nationality: {
      cats: [
        {key: 'American', label: 'American', short: 'US', color: '#1d3557', text: '#fff'},
        {key: 'Europe', label: 'European', short: 'Europe', color: '#a7b0b8', text: '#222'},
        {key: 'Other', label: 'rest of world', short: 'other', color: '#d8d1c3', text: '#222'},
        {key: 'unknown', label: 'unknown', color: '#fff', text: '#888'},
      ],
      of: a => {
        var n = a.nationality
        if (!n || n == 'Nationality unknown') return 'unknown'
        return n == 'American' ? 'American' : isEurope[n] ? 'Europe' : 'Other'
      },
    },
  }

  var state = {split: 'gender', unknown: 'show', shows: 'core'}

  var root = sel.append('div.mk')
  root.append('h3').text('Who the makers are')

  var controls = root.append('div.mk-controls')
  function toggle(label, key, opts){
    var ctl = controls.append('div.mk-ctl')
    ctl.append('span').text(label)
    var btns = ctl.append('div.mk-toggle').appendMany('button', opts)
      .text(d => d[1])
      .on('click', d => { state[key] = d[0]; render() })
    return () => btns.classed('on', d => state[key] == d[0])
  }
  var syncs = [
    toggle('Split by', 'split', [['gender', 'gender'], ['nationality', 'nationality']]),
    toggle('Unknowns', 'unknown', [['show', 'show'], ['drop', 'leave out']]),
    toggle('Shows', 'shows', [['core', 'core'], ['all', 'all data vis, 15+ works']]),
  ]

  var chart = root.append('div.mk-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.mk-tooltip.tooltip-hidden')

  // distinct credited makers per show, from confirmed work links
  var shows = data.shows.filter(s => s.is_dataviz && s.n_works > 0)
  shows.forEach(s => {
    var seen = {}
    s.makers = []
    s.uncredited = 0
    s.work_ids.forEach(wid => {
      var w = data.works[wid]
      if (!w) return
      if (!w.artists || !w.artists.length) s.uncredited++
      ;(w.artists || []).forEach(aid => {
        var a = data.artists[aid]
        if (!a || seen[aid]) return
        seen[aid] = 1
        s.makers.push(a)
      })
    })
  })

  function render(){
    syncs.forEach(f => f())
    var split = splits[state.split]
    var cats = split.cats.filter(c => state.unknown == 'show' || c.key != 'unknown')

    var rows = shows
      .filter(s => state.shows == 'core' ? s.fit == 'core' : s.n_works >= 15)
      .map(s => {
        var groups = {}
        cats.forEach(c => groups[c.key] = [])
        s.makers.forEach(a => {
          var k = split.of(a)
          if (groups[k]) groups[k].push(a)
        })
        var total = d3.sum(cats, c => groups[c.key].length)
        var x0 = 0
        var segs = cats.map(c => {
          var n = groups[c.key].length
          var seg = {show: s, cat: c, makers: groups[c.key], n, share: total ? n/total : 0, x0}
          x0 += seg.share
          return seg
        })
        return {show: s, segs, total, all: s.makers.length}
      })
      .filter(d => d.total > 0)

    chart.html('')
    var width = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    var narrow = width < 560
    var labelW = narrow ? 148 : 290
    var rowH = 22, barH = 15
    var c = d3.conventions({
      sel: chart,
      width: width - labelW - 52,
      height: rows.length*rowH,
      margin: {left: labelW, right: 52, top: 34, bottom: 22},
    })
    var x = d3.scaleLinear().range([0, c.width])

    c.svg.append('rect.mk-panel').at({x: 0, y: -6, width: c.width, height: c.height + 6})
    c.svg.appendMany('line.mk-grid', [.25, .5, .75])
      .at({x1: x, x2: x, y1: -6, y2: c.height})
    c.svg.append('g.mk-axis').translate([0, c.height + 14])
      .appendMany('text', narrow ? [0, .5, 1] : [0, .25, .5, .75, 1])
      .at({x: x, textAnchor: d => d == 0 ? 'start' : d == 1 ? 'end' : 'middle'})
      .text(d3.format('.0%'))

    var rowSel = c.svg.appendMany('g.mk-row', rows)
      .translate((d, i) => [0, i*rowH])
      .classed('fd', d => d.show.id == '5926')

    var maxChars = narrow ? 15 : 38
    rowSel.append('text.mk-label')
      .at({x: -8, y: barH/2, dy: '.33em', textAnchor: 'end'})
      .each(function(d){
        var t = d3.select(this)
        var title = d.show.title.split(':')[0]
        if (title.length > maxChars) title = title.slice(0, maxChars - 1).trim() + '…'
        t.append('tspan.mk-year').text((narrow ? "'" + String(d.show.year).slice(2) : d.show.year) + '  ')
        t.append('tspan').text(title)
      })

    rowSel.appendMany('rect.mk-seg', d => d.segs.filter(s => s.n))
      .at({
        x: d => x(d.x0),
        width: d => Math.max(0, x(d.share) - .5),
        height: barH,
        fill: d => d.cat.color,
      })
      .classed('unk', d => d.cat.key == 'unknown')
      .on('mouseover', showTip)
      .on('mousemove', moveTip)
      .on('mouseout', () => tooltip.classed('tooltip-hidden', true))

    rowSel.appendMany('text.mk-pct', d => d.segs.filter(s => x(s.share) > 30))
      .at({x: d => x(d.x0) + 4, y: barH/2, dy: '.33em', fill: d => d.cat.text})
      .text(d => Math.round(d.share*100))

    rowSel.append('text.mk-total')
      .at({x: c.width + 6, y: barH/2, dy: '.33em'})
      .classed('partial', d => !d.show.list_complete)
      .text(d => (d.total == d.all ? d.total : d.total + '/' + d.all) + (d.show.list_complete ? '' : '+'))

    // direct labels: name each category above the first row it is wide in
    var labels = cats.map(cat => {
      var best = null
      rows.forEach((r, i) => {
        var s = r.segs.find(s => s.cat.key == cat.key)
        if (!best && x(s.share) > (narrow ? 22 : 44)) best = {s, i}
      })
      return best && {cat, s: best.s, i: best.i}
    }).filter(d => d)
    labels.forEach(d => {
      var cx = x(d.s.x0 + d.s.share/2)
      var y = d.i*rowH
      var g = c.svg.append('g.mk-dl')
      g.append('line').at({x1: cx, x2: cx, y1: -14, y2: y})
      g.append('text').at({x: cx, y: -18, textAnchor: 'middle'}).text(narrow && d.cat.short || d.cat.label)
    })
    // avoid overlap among labels on the top line
    var texts = c.svg.selectAll('.mk-dl text').nodes()
      .sort((a, b) => +a.getAttribute('x') - +b.getAttribute('x'))
    var right = -Infinity
    texts.forEach(t => {
      var w = t.getComputedTextLength()
      var cx = +t.getAttribute('x')
      if (cx - w/2 < right + 6) cx = right + 6 + w/2
      cx = Math.min(cx, c.width - w/2)
      t.setAttribute('x', cx)
      right = cx + w/2
    })

    c.svg.append('text.mk-axis')
      .at({x: c.width + 6, y: -18}).text('makers')
  }

  function showTip(d){
    var names = d.makers.map(a => a.name)
    var shown = names.slice(0, 8).join(', ') + (names.length > 8 ? ', +' + (names.length - 8) + ' more' : '')
    var nat = ''
    if (state.split == 'nationality' && d.cat.key != 'unknown'){
      var counts = d3.nestBy(d.makers, a => a.nationality)
        .sort((a, b) => b.length - a.length).slice(0, 5)
      nat = '<div class="mk-tt-names">' + counts.map(g => g.key + ' ' + g.length).join(' · ') + '</div>'
    }
    tooltip.classed('tooltip-hidden', false).html(
      '<b>' + d.show.title + '</b> <span class="mk-tt-dim">' + d.show.year + '</span>' +
      '<div class="mk-tt-dim">' + d.show.list_source + (d.show.list_complete ? '' : ' (partial list)') + '</div>' +
      '<div class="mk-tt-cat" style="border-color:' + d.cat.color + '">' +
        d.cat.label + ': ' + d.n + ' of ' + d3.sum(d3.select(this.parentNode).datum().segs, s => s.n) +
        ' (' + Math.round(d.share*100) + '%)</div>' + nat +
      '<div class="mk-tt-names">' + shown + '</div>')
    moveTip()
  }
  function moveTip(){
    var e = d3.event
    var tw = tooltip.node().offsetWidth
    var left = e.pageX + 12
    if (left + tw > window.innerWidth - 8) left = e.pageX - tw - 12
    tooltip.st({left: Math.max(8, left), top: e.pageY + 14})
  }

  render()
  var lastW = sel.node().getBoundingClientRect().width
  window.addEventListener('resize', () => {
    var w = sel.node().getBoundingClientRect().width
    if (w != lastW){ lastW = w; render() }
  })
}
