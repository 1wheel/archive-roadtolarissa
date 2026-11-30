// style-tufte: after Edward Tufte's sparkline tables (Beautiful Evidence, 2006).
// One row per work MoMA put in 3+ data-vis shows since 1988 (or carried into Full Disclosure 2026),
// grouped by the show that debuted it. Word-sized graphics on shared scales: show dates, age, label length.
// Red marks Full Disclosure 2026 throughout.
window.views = window.views || {}
window.views['style-tufte'] = function(sel, data){
  var FD = '5926', Y0 = 1988, Y1 = 2026, AGEMAX = 40, WMAX = 200
  var shows = data.shows || [], works = data.works || {}, artists = data.artists || {}
  var showById = {}
  shows.forEach(s => showById[s.id] = s)
  function isDv(id){
    var s = showById[id]
    return s && (s.fit == 'core' || s.fit == 'borderline') && s.year >= Y0 && s.year <= Y1
  }

  var labelsBy = {}
  ;(data.labels || []).forEach(l => {
    if (!l || !l.object_id || !l.text) return
    var arr = labelsBy[l.object_id] = labelsBy[l.object_id] || []
    var y = (showById[l.show_id] || {}).year || l.year
    // keep one label per show (the longer one if a show printed two)
    var n = l.text.trim().split(/\s+/).length
    var prev = arr.filter(d => d.show_id == l.show_id)[0]
    if (prev){ if (n > prev.n) prev.n = n; return }
    arr.push({show_id: l.show_id, year: y, n: n, fd: l.show_id == FD})
  })

  function makerName(w){
    var names = (w.artists || []).map(a => (artists[a] || {}).name).filter(Boolean)
    if (!names.length) names = (w.artist_display || '').replace(/\([^)]*\)/g, '').split(',').map(d => d.trim()).filter(Boolean)
    if (!names.length) return ''
    return names[0] + (names.length > 1 ? ' et al.' : '')
  }
  function cleanTitle(t){ return (t || '').replace(/\s+/g, ' ').trim() }

  var rows = []
  Object.keys(works).forEach(id => {
    var w = works[id]
    if (!w || !Array.isArray(w.shows)) return
    var sh = w.shows.filter(isDv)
      .map(s => showById[s])
      .sort((a, b) => d3.ascending(a.start || a.year + '', b.start || b.year + ''))
    var fd = sh.some(s => s.id == FD)
    if (sh.length < 3 && !(fd && sh.length >= 2)) return
    var made = +w.year_made || null
    var ages = sh.map(s => made ? Math.max(0, s.year - made) : null)
    rows.push({
      id: id, w: w, title: cleanTitle(w.title) || id, maker: makerName(w),
      made: made, acq: +w.year_acquired || null, shows: sh, fd: fd,
      debut: sh[0], last: sh[sh.length - 1],
      age0: ages[0], age1: ages[ages.length - 1],
      labels: (labelsBy[id] || []).slice().sort((a, b) => a.year - b.year)
    })
  })
  if (!rows.length){ sel.append('h3').text('Repeat works'); return }

  // group by debut show; small groups pool into one
  var byDebut = d3.nest().key(d => d.debut.id).entries(rows)
  var groups = [], other = []
  byDebut.forEach(g => g.values.length >= 3 ? groups.push({show: showById[g.key], rows: g.values}) : (other = other.concat(g.values)))
  groups.sort((a, b) => d3.ascending(a.show.start || a.show.year + '', b.show.start || b.show.year + ''))
  if (other.length) groups.push({show: null, rows: other})
  groups.forEach(g => g.rows.sort((a, b) =>
    b.shows.length - a.shows.length || b.last.year - a.last.year || d3.ascending(a.made, b.made) || d3.ascending(a.title, b.title)))

  // ---- layout, fixed from the container width before any drawing
  sel.html('').classed('style-tufte', true)
  var W = Math.min(sel.node().clientWidth || 1000, 1000)
  var narrow = W < 640
  var SPW = narrow ? 138 : 250, AGW = narrow ? 62 : 100, LBW = narrow ? 34 : 56, RH = 16
  var AGT = narrow ? 24 : 44, LBT = narrow ? 28 : 56   // room for the numbers after each graphic
  var x = d3.scaleLinear().domain([Y0, Y1]).range([4, SPW - 4])
  var xa = d3.scaleLinear().domain([0, AGEMAX]).range([3, AGW - 8]).clamp(true)
  var xl = d3.scaleLinear().domain([2013, Y1]).range([3, LBW - 3])
  var yl = d3.scaleLinear().domain([40, WMAX]).range([RH - 3, 3]).clamp(true)

  var root = sel.append('div.tf')
  var fdRows = rows.filter(d => d.fd && d.debut.id != FD)
  var emTop = d3.nest().key(d => d.debut.id).entries(fdRows).sort((a, b) => b.values.length - a.values.length)[0]
  var emShow = emTop && showById[emTop.key]
  root.append('h3.tf-title').text(emShow && emTop.values.length * 2 > fdRows.length
    ? 'Of the ' + fdRows.length + ' reruns in Full Disclosure 2026, ' + emTop.values.length + ' debuted in ' + (emShow.title || '').split(':')[0] + ', ' + emShow.year
    : 'The repeat canon, one line per work')
  root.append('div.tf-credit').html('after Edward Tufte, <i>sparklines</i>, <i>Beautiful Evidence</i>, 2006')

  var tt = d3.select('body').selectAppend('div.tooltip.tf-tt.tooltip-hidden')

  var table = root.append('table.tf-table').classed('narrow', narrow)
  var cols = narrow
    ? [['shows', 'Data-vis shows'], ['age', 'Age'], ['lab', 'Label words']]
    : [['work', 'Work'], ['num', 'Made'], ['num', 'Acq.'], ['shows', 'Data-vis shows, 1988–2026'], ['n', 'n'], ['age', 'Age at debut, last'], ['lab', 'Label words']]
  var colg = table.append('colgroup')
  cols.forEach(c => {
    var w = {shows: SPW + 12, age: AGW + AGT + 14, lab: LBW + LBT + 4, num: 40, n: 24}[c[0]]
    colg.append('col').style('width', w ? w + 'px' : null)
  })
  var thead = table.append('thead')
  thead.append('tr').appendMany('th', cols).attr('class', d => 'h-' + d[0]).text(d => d[1])

  // axis row: range frames, ticks only where the data begins, turns and ends
  var shownYears = []
  rows.forEach(r => r.shows.forEach(s => shownYears.push(s.year)))
  var yMin = d3.min(shownYears), yMax = d3.max(shownYears)
  var agesAll = rows.map(r => r.age1).filter(d => d != null)
  var ax = thead.append('tr.tf-axis')
  cols.forEach(c => {
    var td = ax.append('th').attr('class', 'h-' + c[0])
    if (c[0] == 'shows') frame(td, SPW, x, [yMin, 2008, yMax], d => d)
    if (c[0] == 'age') frame(td, AGW, xa, narrow ? [0, AGEMAX] : [0, 20, AGEMAX], d => d == AGEMAX ? AGEMAX + '+' : d)
    if (c[0] == 'lab') frame(td, LBW, xl, [2013, Y1], d => "'" + String(d).slice(2))
  })
  function frame(td, w, sc, ticks, fmt){
    var svg = td.append('svg').at({width: w, height: 18})
    svg.append('path.tf-frame').at({d: 'M' + sc(ticks[0]) + ',3H' + sc(ticks[ticks.length - 1])})
    ticks.forEach((t, i) => {
      svg.append('path.tf-frame').at({d: 'M' + sc(t) + ',3v3'})
      svg.append('text.tf-tick').at({x: sc(t), y: 15, 'text-anchor': i == 0 ? 'start' : i == ticks.length - 1 ? 'end' : 'middle',
        dx: i == 0 ? -2 : i == ticks.length - 1 ? 2 : 0}).text(fmt(t))
    })
  }

  var tbody = table.append('tbody')
  groups.forEach(g => {
    var head = tbody.append('tr.tf-group').append('td').attr('colspan', cols.length)
    if (g.show){
      head.append('span.g-title').text((g.show.title || '').split(':')[0])
      head.append('span.g-year').text(' ' + g.show.year)
    } else head.append('span.g-title').text('Other debuts')
    head.append('span.g-n').text(g.rows.length)
    var nfd = g.rows.filter(d => d.fd).length
    if (nfd) head.append('span.g-fd').text(nfd + ' in 2026')

    var tr = tbody.appendMany('tr.tf-row', g.rows)
    if (narrow){
      // phone: the work's name gets its own line above its graphics
      tr.each(function(d){
        var t = tbody.insert('tr.tf-trow', () => this).datum(d)
        var td = t.append('td').attr('colspan', cols.length).attr('class', 'c-work')
        td.append('span.ti').text(d.title)
        td.append('span.mk').text(d.maker ? '  ' + d.maker : '')
        t.on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', () => tt.classed('tooltip-hidden', true))
      })
    }
    cols.forEach((c, ci) => {
      var td = tr.append('td').attr('class', 'c-' + c[0])
      if (c[0] == 'work'){
        td.append('span.ti').text(d => d.title)
        td.append('span.mk').text(d => d.maker ? '  ' + d.maker : '')
      }
      if (c[1] == 'Made') td.text(d => d.made || '–')
      if (c[1] == 'Acq.') td.text(d => d.acq || '–').classed('same', d => d.acq && d.acq == d.debut.year)
      if (c[0] == 'n') td.text(d => d.shows.length)
      if (c[0] == 'shows') td.each(function(d){ spark(d3.select(this), d) })
      if (c[0] == 'age') td.each(function(d){ ageCell(d3.select(this), d) })
      if (c[0] == 'lab') td.each(function(d){ labCell(d3.select(this), d) })
    })
    tr.on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', () => tt.classed('tooltip-hidden', true))
  })

  // summary row: works on view per year, on the same time scale
  var workYears = []
  rows.forEach(r => d3.set(r.shows.map(s => s.year)).values().forEach(y => workYears.push(+y)))
  var counts = d3.nest().key(d => d).rollup(v => v.length).entries(workYears).map(d => ({y: +d.key, n: d.value}))
  if (narrow) tbody.append('tr.tf-sumcap').append('td').attr('colspan', cols.length)
    .text(rows.length + ' works on view per year; median age at debut, last')
  var sum = tbody.append('tr.tf-sum')
  cols.forEach(c => {
    var td = sum.append('td').attr('class', 'c-' + c[0])
    if (c[0] == 'work') td.text(rows.length + ' works on view, per year')
    if (c[0] == 'shows'){
      var H = 44, nmax = d3.max(counts, d => d.n)
      var yh = d3.scaleLinear().domain([0, nmax]).range([0, H - 14])
      var svg = td.append('svg').at({width: SPW, height: H})
      svg.appendMany('rect', counts).at({x: d => x(d.y) - 1.5, width: 3, y: d => H - yh(d.n), height: d => yh(d.n)})
        .attr('class', d => d.y == 2026 ? 'bar fd' : 'bar')
      var top = counts.slice().sort((a, b) => b.n - a.n)[0]
      var end = counts.filter(d => d.y == 2026)[0]
      ;[top, end].filter(Boolean).forEach((d, i, arr) => {
        if (i && d == arr[0]) return
        svg.append('text.tf-num').at({x: x(d.y), y: H - yh(d.n) - 3, 'text-anchor': 'middle'})
          .classed('fd', d.y == 2026).text(d.n)
      })
    }
    if (c[0] == 'age'){
      var m0 = d3.median(rows, d => d.age0), m1 = d3.median(rows, d => d.age1)
      ageCell(td, {age0: m0, age1: m1, last: {}, median: true})
    }
  })

  function spark(td, d){
    var svg = td.append('svg').at({width: SPW, height: RH})
    var cy = RH / 2 + .5
    if (d.made){
      var mx = x(Math.max(Y0, d.made))
      svg.append('path.tf-wait').at({d: 'M' + mx + ',' + cy + 'H' + x(d.debut.year)})
      svg.append('path.tf-made').at({d: 'M' + mx + ',' + (cy - 3) + 'v6'}).classed('clipped', d.made < Y0)
    }
    svg.append('path.tf-span').at({d: 'M' + x(d.debut.year) + ',' + cy + 'H' + x(d.last.year)})
    // same-year shows stack by a hair so both stay visible
    var seen = {}
    svg.appendMany('circle', d.shows).at({
      cx: s => x(s.year) + (seen[s.year] = (seen[s.year] || 0) + 1, (seen[s.year] - 1) * 2.5),
      cy: cy, r: s => s.id == FD ? 2.6 : 1.9
    }).attr('class', s => s.id == FD ? 'dot fd' : 'dot')
  }

  function ageCell(td, d){
    var svg = td.append('svg').at({width: AGW + AGT, height: RH}).style('overflow', 'visible')
    if (d.age0 == null){ svg.append('text.tf-num.dim').at({x: AGW + 4, y: RH - 4}).text('–'); return }
    var cy = RH / 2 + .5
    svg.append('path.tf-span').at({d: 'M' + xa(d.age0) + ',' + cy + 'H' + xa(d.age1)})
    svg.append('circle.dot.open').at({cx: xa(d.age0), cy: cy, r: 1.9})
    svg.append('circle').at({cx: xa(d.age1), cy: cy, r: 1.9}).attr('class', d.last.id == FD ? 'dot fd' : 'dot')
    if (d.age1 > AGEMAX) svg.append('path.tf-span').at({d: 'M' + (xa(AGEMAX) + 3) + ',' + (cy - 2.5) + 'l2.5,2.5l-2.5,2.5'})
    svg.append('text.tf-num').at({x: AGW + AGT, y: RH - 4, 'text-anchor': 'end'}).classed('fd', d.last.id == FD)
      .text(d.median ? (narrow ? '' : 'median ') + d.age0 + ', ' + d.age1 : narrow ? d.age1 : d.age0 + ', ' + d.age1)
  }

  function labCell(td, d){
    var L = d.labels
    var svg = td.append('svg').at({width: LBW + LBT, height: RH})
    if (!L.length){ svg.append('text.tf-num.dim').at({x: LBW / 2, y: RH - 4, 'text-anchor': 'middle'}).text('–'); return }
    if (L.length > 1) svg.append('path.tf-line').at({d: 'M' + L.map(l => xl(Math.max(2013, l.year)) + ',' + yl(l.n)).join('L')})
    svg.appendMany('circle', L).at({cx: l => xl(Math.max(2013, l.year)), cy: l => yl(l.n), r: 1.7}).attr('class', l => l.fd ? 'dot fd' : 'dot')
    var lastL = L[L.length - 1]
    svg.append('text.tf-num').at({x: LBW + LBT, y: RH - 4, 'text-anchor': 'end'}).classed('fd', lastL.fd)
      .text(L.length > 1 && !narrow ? L[0].n + '→' + lastL.n : lastL.n)
  }

  function showTip(d){
    var html = '<div class="tt-ti">' + esc(d.title) + '</div><div class="tt-mk">' + esc(d.maker) +
      (d.made ? ', ' + d.made : '') + (d.acq ? ' · acquired ' + d.acq : '') + '</div><table>'
    var lab = {}
    d.labels.forEach(l => lab[l.show_id] = l.n)
    d.shows.forEach(s => {
      html += '<tr' + (s.id == FD ? ' class="fd"' : '') + '><td>' + s.year + '</td><td>' + esc((s.title || '').split(':')[0]) +
        '</td><td>' + (d.made ? 'age ' + Math.max(0, s.year - d.made) : '') + (lab[s.id] ? ' · ' + lab[s.id] + ' w' : '') + '</td></tr>'
    })
    tt.html(html + '</table>').classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tt.node().offsetWidth
    var left = e.pageX + 14
    if (left + tw > window.innerWidth + window.pageXOffset - 8) left = Math.max(8, e.pageX - tw - 14)
    tt.st({left: left + 'px', top: e.pageY + 14 + 'px'})
  }
  function esc(s){ return String(s || '').replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])) }
}
