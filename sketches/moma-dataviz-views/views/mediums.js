// mediums: per data-vis show, its known works split by the form they take
// (software, video, digital image, map, print/drawing, book/periodical, object).
// Top: share of classified works on a screen, by show year. Below: one bar per show.
// Medium classes come from data/mediums.json (built by data/build_mediums.py).
window.views = window.views || {}
window.__mediumsJSON = document.currentScript ? new URL('../data/mediums.json', document.currentScript.src).href : 'data/mediums.json'
window.views['mediums'] = function(sel, data){
  var FD = '5926', NAVY = '#1d3557'
  var CLASSES = [
    {key: 'software', label: 'Software', color: '#1d3557', screen: true},
    {key: 'video', label: 'Video', color: '#45729c', screen: true},
    {key: 'digital', label: 'Digital image', color: '#93b3cf', screen: true},
    {key: 'map', label: 'Map', color: '#565c62'},
    {key: 'print', label: 'Print, drawing, photo', color: '#8b9298'},
    {key: 'book', label: 'Book, periodical', color: '#b5bbc0'},
    {key: 'object', label: 'Object', color: '#d7dbde'},
    {key: 'unknown', label: 'Unclassified', color: '#fff'},
  ]
  var byKey = {}
  CLASSES.forEach((c, i) => { c.i = i; byKey[c.key] = c })

  var state = {set: 'all', lists: 'all', scale: 'share', sort: 'date', unknown: 'show'}

  sel.html('').classed('mediums', true)
  sel.append('h3').text('What form the work takes')
  var controls = sel.append('div.controls')
  var chartSel = sel.append('div.chart')
  var tt = d3.select('body').selectAll('.mediums-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip mediums-tt tooltip-hidden').merge(tt)

  function toggle(label, key, opts){
    var ctl = controls.append('div.ctl')
    ctl.append('span.ctl-label').text(label)
    var g = ctl.append('div.toggle')
    g.appendMany('button', opts).text(d => d[1])
      .classed('on', d => state[key] == d[0])
      .on('click', d => {
        state[key] = d[0]
        g.selectAll('button').classed('on', e => state[key] == e[0])
        render()
      })
  }
  toggle('Shows', 'set', [['all', 'All data-vis'], ['core', 'Core']])
  toggle('Work lists', 'lists', [['all', 'All'], ['complete', 'Complete only']])
  toggle('Bars', 'scale', [['share', 'Share'], ['count', 'Count']])
  toggle('Sort', 'sort', [['date', 'Date'], ['screen', 'Screen share']])
  toggle('Unclassified', 'unknown', [['show', 'Show'], ['drop', 'Drop']])

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function pct(x){ return Math.round(x * 100) + '%' }
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, r = tt.node().getBoundingClientRect()
    var px = e.pageX + 14, py = e.pageY + 14
    if (px + r.width > window.scrollX + document.documentElement.clientWidth - 8) px = e.pageX - r.width - 14
    tt.st({left: Math.max(4, px) + 'px', top: py + 'px'})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  var allShows
  fetch(window.__mediumsJSON).then(r => r.json())
    .then(med => {
      allShows = data.shows.filter(s => s.is_dataviz).map(s => {
        var seen = {}, ws = []
        s.work_ids.forEach(id => {
          var w = data.works[id]
          if (!w || seen[id]) return
          seen[id] = true
          var m = med[id] || ['unknown', '']
          ws.push({id: id, w: w, cls: m[0], basis: m[1]})
        })
        return {s: s, id: s.id, year: s.year, title: s.title, fit: s.fit, ws: ws}
      }).filter(d => d.ws.length && d.year)
      render()
      window.addEventListener('resize', () => {
        clearTimeout(window.__mediumsResize)
        window.__mediumsResize = setTimeout(render, 150)
      })
    })

  function summarize(ws){
    var counts = CLASSES.map(c => ({c: c, ws: ws.filter(e => e.cls == c.key)}))
    var known = ws.filter(e => e.cls != 'unknown').length
    var screen = ws.filter(e => byKey[e.cls].screen).length
    return {counts: counts, n: ws.length, known: known, screen: screen, screenShare: known ? screen / known : null}
  }

  function render(){
    if (!allShows) return
    var shows = allShows.filter(d =>
      (state.set == 'all' || d.fit == 'core' || d.id == FD) &&
      (state.lists == 'all' || d.s.list_complete))
    shows.forEach(d => Object.assign(d, summarize(d.ws)))
    var drop = state.unknown == 'drop'
    if (drop) shows = shows.filter(d => d.known)

    chartSel.html('')
    var width = Math.min(1000, chartSel.node().getBoundingClientRect().width || 1000)
    var narrow = width < 560

    // ---------- top: screen share by year ----------
    var mTop = {top: 18, right: 14, bottom: 26, left: 40}
    var tw = width - mTop.left - mTop.right, th = narrow ? 150 : 190
    var svgT = chartSel.append('svg').at({width: width, height: th + mTop.top + mTop.bottom})
    var gT = svgT.append('g').translate([mTop.left, mTop.top])
    var x = d3.scaleLinear().domain([1930, 2027]).range([0, tw])
    var y = d3.scaleLinear().domain([0, 1]).range([th, 0])
    var r = d3.scaleSqrt().domain([0, 350]).range([0, narrow ? 11 : 15])

    gT.append('rect.bg-rect').at({width: tw, height: th, fill: '#EAECED'})
    var xt = x.ticks(narrow ? 5 : 10), yt = [0, .25, .5, .75, 1]
    gT.appendMany('line.grid', xt).at({x1: x, x2: x, y1: 0, y2: th})
    gT.appendMany('line.grid', yt).at({x1: 0, x2: tw, y1: y, y2: y})
    gT.appendMany('text.axis-tick', xt).at({x: x, y: th + 16, textAnchor: 'middle'}).text(d => d)
    gT.appendMany('text.axis-tick', yt).at({x: -6, y: d => y(d) + 4, textAnchor: 'end'}).text(pct)
    gT.append('text.axis-title').at({x: 6, y: 14}).text(narrow ? 'Share of works on a screen' : 'Works on a screen (software, video, digital image), share of classified works')

    var dots = shows.filter(d => d.known)
    var dot = gT.appendMany('circle.show-dot', dots.slice().sort((a, b) => b.known - a.known))
      .at({cx: d => x(d.year), cy: d => y(d.screenShare), r: d => Math.max(2.5, r(d.known)),
        fill: d => d.id == FD ? NAVY : 'rgba(120,128,135,.35)',
        stroke: d => d.id == FD ? NAVY : '#6f767c'})
      .on('mouseover', d => { hoverShow(d); showTT(showHTML(d)) })
      .on('mousemove', d => showTT(showHTML(d)))
      .on('mouseout', () => { hoverShow(null); hideTT() })

    var labelIds = [FD, '58', '1071', '5453', '3863']
    var lab = dots.filter(d => labelIds.includes(d.id))
    gT.appendMany('text.annotation', lab)
      .classed('light', d => d.id != FD)
      .at({x: d => x(d.year) + (narrow || d.year > 2015 ? -1 : 1) * (Math.max(2.5, r(d.known)) + 4),
        y: d => y(d.screenShare) + (d.id == '1071' ? 12 : d.id == '3863' ? -6 : 4),
        textAnchor: d => narrow || d.year > 2015 ? 'end' : 'start'})
      .text(d => shortTitle(d.title, narrow ? 16 : 24))

    // ---------- bottom: one bar per show ----------
    var labelW = narrow ? 130 : 290, nW = narrow ? 34 : 70
    var mB = {top: 60, right: nW, bottom: 10, left: labelW}
    var bw = width - mB.left - mB.right
    var rowH = 15, barH = 11
    var order = shows.slice()
    if (state.sort == 'screen') order.sort((a, b) => d3.descending(a.screenShare || 0, b.screenShare || 0) || a.year - b.year)

    var total = summarize([].concat.apply([], shows.map(d => d.ws)))
    total.title = 'All shows above'; total.isTotal = true
    var rows = [total].concat(order)
    var bh = rows.length * rowH + 8
    var svgB = chartSel.append('svg.bars').at({width: width, height: bh + mB.top + mB.bottom})
    var gB = svgB.append('g').translate([mB.left, mB.top])

    var maxN = d3.max(order, d => drop ? d.known : d.n) || 1
    var xc = d3.scaleLinear().domain([0, maxN]).range([0, bw])
    function segs(d){
      var denom = drop ? d.known : d.n, x0 = 0, out = []
      d.counts.forEach(e => {
        if (drop && e.c.key == 'unknown') return
        var v = e.ws.length
        var w = state.scale == 'share' || d.isTotal ? (denom ? v / denom * bw : 0) : xc(v)
        out.push({row: d, c: e.c, ws: e.ws, v: v, share: denom ? v / denom : 0, x: x0, w: w})
        x0 += w
      })
      return out
    }

    gB.append('rect.bg-rect').at({x: 0, y: rowH - 2, width: bw, height: bh - rowH - 4, fill: '#EAECED'})
    var gx = state.scale == 'share' ? [0, .25, .5, .75, 1].map(v => v * bw) : xc.ticks(narrow ? 3 : 6).map(xc)
    var gl = state.scale == 'share' ? ['0%', '25%', '50%', '75%', '100%'] : xc.ticks(narrow ? 3 : 6).map(String)
    gB.appendMany('line.grid', gx).at({x1: d => d, x2: d => d, y1: rowH - 2, y2: bh - 6})
    gB.appendMany('text.axis-tick', gx).at({x: d => d, y: bh + 6, textAnchor: 'middle'})
      .text((d, i) => gl[i])

    var row = gB.appendMany('g.row', rows)
      .translate((d, i) => [0, i * rowH + (i ? 6 : 0) - 4])
      .classed('fd', d => d.id == FD)
      .classed('total', d => d.isTotal)

    row.append('text.row-label')
      .at({x: -8, y: barH - 1, textAnchor: 'end'})
      .text(d => d.isTotal ? d.title : (narrow ? '' : d.year + '  ') + shortTitle(d.title, narrow ? 13 : 40))
      .on('mouseover', d => { if (!d.isTotal){ hoverShow(d); showTT(showHTML(d)) } })
      .on('mousemove', d => { if (!d.isTotal) showTT(showHTML(d)) })
      .on('mouseout', () => { hoverShow(null); hideTT() })
      .on('click', d => { if (d.s && d.s.url) window.open(d.s.url, '_blank') })
    if (narrow) row.filter(d => !d.isTotal).append('text.row-year').at({x: -labelW + 2, y: barH - 1}).text(d => d.year)

    row.appendMany('rect.seg', segs)
      .at({x: d => d.x, y: 0, width: d => Math.max(0, d.w), height: barH,
        fill: d => d.c.color, stroke: d => d.c.key == 'unknown' ? '#c3c8cd' : 'none'})
      .on('mouseover', d => showTT(segHTML(d)))
      .on('mousemove', d => showTT(segHTML(d)))
      .on('mouseout', hideTT)

    row.append('text.row-n')
      .at({x: d => state.scale == 'count' && !d.isTotal ? xc(drop ? d.known : d.n) + 5 : bw + 6, y: barH - 1})
      .text(d => (drop ? d.known : d.n) + (d.isTotal || (d.s && d.s.list_complete) ? '' : (narrow ? '+' : ' known')))

    // direct labels for the classes over the total bar
    var tsegs = segs(total).filter(d => d.w > 0)
    var placed = []
    tsegs.forEach(d => {
      var cx = d.x + d.w / 2, txt = d.c.label, tw2 = txt.length * 5.6
      var line = 0
      while (placed.some(p => p.line == line && Math.abs(p.cx - cx) < (p.tw + tw2) / 2 + 6)) line++
      placed.push({cx: cx, tw: tw2, line: line, d: d})
    })
    var lg = gB.append('g.class-labels').translate([0, -4])
    placed.forEach(p => {
      var ly = -10 - p.line * 13
      var anchor = p.cx - p.tw / 2 < -labelW + 4 ? 'start' : p.cx + p.tw / 2 > bw + nW ? 'end' : 'middle'
      lg.append('line.leader').at({x1: p.cx, x2: p.cx, y1: ly + 3, y2: 0})
      lg.append('text.class-label').at({x: p.cx, y: ly, textAnchor: anchor})
        .st({fill: p.d.c.screen ? NAVY : '#555', fontWeight: p.d.c.screen ? 600 : 400})
        .text(p.d.c.label)
    })
    svgB.at({height: bh + mB.top + mB.bottom})
    var maxLine = d3.max(placed, p => p.line) || 0
    if (maxLine > 2){
      var extra = (maxLine - 2) * 13
      svgB.at({height: bh + mB.top + mB.bottom + extra})
      gB.translate([mB.left, mB.top + extra])
    }

    function hoverShow(d){
      dot.classed('faded', e => d && e != d).classed('hl', e => d && e == d)
      row.classed('faded', e => d && !e.isTotal && e != d)
    }
  }

  function shortTitle(t, n){
    t = t.replace(/\s*\(collection gallery.*$/i, '').replace(/\s*\(Collection .*$/i, '')
    return t.length > n ? t.slice(0, n - 1).trim() + '…' : t
  }

  function showHTML(d){
    var rows = d.counts.filter(e => e.ws.length).map(e =>
      `<div class="tt-row"><span class="sw" style="background:${e.c.color}"></span>${esc(e.c.label)}<b>${e.ws.length}</b></div>`).join('')
    return `<div class="tt-show">${d.year} · ${esc(d.s.venue || '')}</div>
      <div class="tt-title">${esc(d.title)}</div>
      ${rows}
      <div class="tt-num">${d.known ? pct(d.screenShare) + ' of classified works on a screen' : ''}</div>
      <div class="tt-num">${d.n} known works · ${esc(d.s.list_complete ? 'complete list' : 'partial list')}</div>
      <div class="tt-src">${esc(d.s.list_source)}</div>`
  }

  function segHTML(d){
    var ws = d.ws.slice(0, 8).map(e => `<li>${esc(e.w.title)}${e.w.year_made ? ', ' + e.w.year_made : ''}</li>`).join('')
    var more = d.ws.length > 8 ? `<div class="tt-num">+ ${d.ws.length - 8} more</div>` : ''
    return `<div class="tt-show">${d.row.isTotal ? 'All shows above' : d.row.year + ' · ' + esc(d.row.title)}</div>
      <div class="tt-title">${esc(d.c.label)}: ${d.v} (${pct(d.share)})</div>
      <ul>${ws}</ul>${more}`
  }
}
