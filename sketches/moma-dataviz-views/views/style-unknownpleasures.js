// style-unknownpleasures: homage to Peter Saville's Unknown Pleasures sleeve (1979), itself
// Harold Craft's 1970 stacked plot of pulsar CP 1919. One ridgeline per data-vis show, in
// opening order top to bottom; each ridge is the kernel density of its works' age at opening
// (sqrt scale) or of year made. Lower ridges are filled black so they hide the ones behind.
window.views = window.views || {}
window.views['style-unknownpleasures'] = function(sel, data){
  var MIN_WORKS = 8, AGE_MAX = 120, Y0 = 1880, Y1 = 2027, K = 240

  var works = data.works || {}
  var rows = (data.shows || []).filter(s => s && s.is_dataviz && s.year && (s.fit == 'core' || s.fit == 'borderline')).map(s => {
    var seen = {}, ws = []
    ;(s.work_ids || []).forEach(id => {
      var w = works[id]
      if (!w || !w.year_made || seen[id]) return
      seen[id] = 1
      ws.push({id: id, made: +w.year_made, age: Math.max(0, s.year - w.year_made)})
    })
    var t = s.start && s.start.length >= 4 ? s.start : String(s.year)
    return {s: s, ws: ws, t: t}
  }).filter(d => d.ws.length >= MIN_WORKS)
    .sort((a, b) => d3.ascending(a.t, b.t) || d3.ascending(a.s.year, b.s.year))
  if (!rows.length) return

  // works this show inherited from an earlier show in the list (e.g. Elastic Mind 2008 -> Full Disclosure 2026)
  var byId = {}
  rows.forEach(d => { byId[d.s.id] = d })
  rows.forEach(d => {
    var ages = d.ws.map(e => e.age).sort(d3.ascending)
    d.med = d3.quantile(ages, .5)
    var from = {}
    d.ws.forEach(e => {
      var prior = ((works[e.id] || {}).shows || []).map(x => byId[x]).filter(p => p && p != d && p.t < d.t)
      e.seen = prior.length > 0
      prior.forEach(p => { from[p.s.id] = (from[p.s.id] || 0) + 1 })
    })
    d.nSeen = d.ws.filter(e => e.seen).length
    var top = Object.keys(from).sort((a, b) => from[b] - from[a])[0]
    d.from = top ? {d: byId[top], n: from[top]} : null
  })

  // x in a unit space per mode; densities are sampled on the same K points so paths morph
  var modes = {
    age: {
      u: e => e.age > AGE_MAX ? null : Math.sqrt(e.age) / Math.sqrt(AGE_MAX),
      bw: .022,
      ticks: [0, 1, 5, 10, 25, 50, 100],
      tu: v => Math.sqrt(v) / Math.sqrt(AGE_MAX),
      fmt: v => v,
      axis: 'years old at opening'
    },
    made: {
      u: e => e.made < Y0 ? null : (e.made - Y0) / (Y1 - Y0),
      bw: .009,
      ticks: [1900, 1925, 1950, 1975, 2000, 2026],
      tu: v => (v - Y0) / (Y1 - Y0),
      fmt: v => v,
      axis: 'year made'
    }
  }
  var PAD = .1   // flat lead-in and lead-out on each side, as on the sleeve
  var grid = d3.range(K).map(i => -PAD + (1 + 2 * PAD) * i / (K - 1))

  Object.keys(modes).forEach(m => {
    var M = modes[m], gmax = 0
    rows.forEach(d => {
      var us = d.ws.map(M.u).filter(u => u != null)
      var dens = grid.map(g => {
        var s = 0
        us.forEach(u => { var z = (g - u) / M.bw; s += Math.exp(-.5 * z * z) })
        return s / d.ws.length
      })
      d[m] = dens
      gmax = Math.max(gmax, d3.max(dens))
    })
    // global scale, sqrt-compressed so a broad spread still reads beside a sharp spike
    rows.forEach(d => { d[m] = d[m].map(v => Math.pow(v / gmax, .62)) })
  })

  var state = {mode: 'age'}

  function shortTitle(s){
    var t = (s.title || '').replace(/\s*\(.*?\)\s*/g, ' ').trim()
    t = t.replace(/^Design and the /, '').replace(/^\d{3}: /, '')
    var c = t.indexOf(':')
    if (/^(Projects|Inbox|Projects \d+)$/.test(t.slice(0, c))) t = t.slice(c + 1).trim()
    else if (c > 6) t = t.slice(0, c)
    var max = window.innerWidth < 640 ? 17 : 26
    if (t.length > max) t = t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…'
    return t
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }

  sel.html('').classed('style-unknownpleasures', true)
  var head = sel.append('div.up-head')
  head.append('h3').text('The pulse drifts from the new')
  head.append('div.up-credit').text('after Peter Saville, Unknown Pleasures, 1979, from Harold Craft’s plot of pulsar CP 1919')
  var controls = sel.append('div.up-controls')
  var tg = controls.append('div.up-toggle')
  tg.appendMany('button', [['age', 'Age at opening'], ['made', 'Year made']]).text(d => d[1])
    .classed('on', d => d[0] == state.mode)
    .on('click', d => {
      if (state.mode == d[0]) return
      state.mode = d[0]
      tg.selectAll('button').classed('on', e => e[0] == state.mode)
      update(true)
    })

  var chartSel = sel.append('div.up-chart')
  var tt = d3.select('body').selectAll('.up-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip up-tt tooltip-hidden').merge(tt)

  var c = {}
  function layout(){
    var W = Math.min(1000, chartSel.node().getBoundingClientRect().width || 1000)
    var narrow = W < 640
    c.W = W
    c.narrow = narrow
    c.left = narrow ? 34 : 64
    c.right = narrow ? 104 : 210
    c.step = narrow ? 8.5 : 12.5
    c.amp = c.step * (narrow ? 6 : 6.5)
    c.top = c.amp + (narrow ? 10 : 16)
    c.H = c.top + c.step * (rows.length - 1) + (narrow ? 46 : 60)
    var plotW = W - c.left - c.right
    c.x = d3.scaleLinear().domain([-PAD, 1 + PAD]).range([c.left, c.left + plotW])
    rows.forEach((d, i) => { d.y = c.top + i * c.step })
  }

  function pathFor(d, m){
    var vals = d[m]
    var pts = grid.map((g, i) => [c.x(g), d.y - vals[i] * c.amp])
    var line = 'M' + pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('L')
    return line
  }
  function fillFor(d, m){
    return pathFor(d, m) + 'L' + c.x(1 + PAD).toFixed(1) + ',' + (d.y + c.step * 1.5).toFixed(1) +
      'L' + c.x(-PAD).toFixed(1) + ',' + (d.y + c.step * 1.5).toFixed(1) + 'Z'
  }

  var svg, gRidges, gAxis, gRug
  function render(){
    layout()
    chartSel.html('')
    svg = chartSel.append('svg').at({width: c.W, height: c.H})
    svg.append('rect').at({width: c.W, height: c.H, fill: '#000'})

    gRidges = svg.append('g')
    var rg = gRidges.appendMany('g.up-row', rows)
      .classed('core', d => d.s.fit == 'core')
      .classed('fd', d => d.s.id == '5926')
    // the fill (black, extends below the baseline) hides ridges above; the stroke is the line
    rg.append('path.up-fill').at({d: d => fillFor(d, state.mode)})
    rg.append('path.up-line').at({d: d => pathFor(d, state.mode)})

    gRug = svg.append('g.up-rug')

    // labels: year column at left (first show of each year), titles at right
    var lastYear = null
    var labels = svg.append('g.up-labels')
    rows.forEach((d, i) => {
      d.showYear = d.s.year != lastYear
      lastYear = d.s.year
    })
    var yearRows = rows.filter(d => d.showYear)
    // keep year labels apart (at least one font height)
    var minGap = c.narrow ? 9 : 11, prev = -1e9
    yearRows.forEach(d => { d.yy = d.y; if (d.yy - prev < minGap) d.yy = null; else prev = d.yy })
    labels.appendMany('text.up-year', yearRows.filter(d => d.yy != null))
      .at({x: c.left - 10, y: d => d.yy, dy: '.33em', 'text-anchor': 'end'})
      .text(d => c.narrow ? "'" + String(d.s.year).slice(2) : d.s.year)

    var titled = rows.filter(d => !c.narrow || d.s.fit == 'core')
    prev = -1e9
    titled.forEach(d => { d.ty = Math.max(d.y, prev + (c.narrow ? 9 : c.step)); prev = d.ty })
    labels.appendMany('text.up-title', titled)
      .classed('core', d => d.s.fit == 'core')
      .at({x: c.W - c.right + 10, y: d => d.ty, dy: '.33em'})
      .text(d => shortTitle(d.s))

    gAxis = svg.append('g.up-axis')
    drawAxis(false)

    // hover: nearest baseline at or below the pointer
    svg.append('rect').at({width: c.W, height: c.H, fill: 'transparent'})
      .on('mousemove', function(){
        var m = d3.mouse(this)
        var i = Math.round((m[1] - c.top + c.step * .6) / c.step)
        i = Math.max(0, Math.min(rows.length - 1, i))
        hover(rows[i])
      })
      .on('mouseleave', () => hover(null))
      .on('touchstart', () => { touched = hovered }, {passive: true})
      .on('click', function(){
        var m = d3.mouse(this)
        var d = rows[Math.max(0, Math.min(rows.length - 1, Math.round((m[1] - c.top + c.step * .6) / c.step)))]
        // on touch the first tap shows the ridge, a second tap on it opens moma.org
        if (touched !== undefined && touched != d){ touched = undefined; hover(d); return }
        touched = undefined
        if (d.s.url) window.open(d.s.url, '_blank')
      })
  }

  function drawAxis(animate){
    var M = modes[state.mode]
    var yb = c.top + c.step * (rows.length - 1) + (c.narrow ? 16 : 22)
    var ticks = M.ticks.filter(v => !c.narrow || v != 1)
    gAxis.html('')
    gAxis.append('line').at({x1: c.x(0), x2: c.x(1), y1: yb, y2: yb})
    var tk = gAxis.appendMany('g', ticks).translate(v => [c.x(M.tu(v)), yb])
    tk.append('line').at({y1: 0, y2: 4})
    tk.append('text').at({y: 15, 'text-anchor': 'middle'}).text(M.fmt)
    gAxis.append('text.up-axis-label').at({x: c.x(.5), y: yb + (c.narrow ? 30 : 34), 'text-anchor': 'middle'}).text(M.axis)
    if (animate) gAxis.style('opacity', 0).transition().duration(400).style('opacity', 1)
  }

  function update(animate){
    var m = state.mode
    var rg = gRidges.selectAll('g.up-row')
    var tr = rg.transition().duration(animate ? 1100 : 0).ease(d3.easeCubicInOut).delay((d, i) => animate ? i * 9 : 0)
    tr.select('.up-fill').attr('d', d => fillFor(d, m))
    tr.select('.up-line').attr('d', d => pathFor(d, m))
    drawAxis(animate)
    hover(null)
  }

  var hovered = null, touched
  function hover(d){
    if (d == hovered) return
    hovered = d
    gRidges.selectAll('g.up-row').classed('on', e => e == d)
    gRidges.classed('dim', !!d)
    svg.selectAll('text.up-title').classed('on', e => e == d)
    gRug.html('')
    if (!d){ tt.classed('tooltip-hidden', true); return }
    // raise isn't wanted (hidden-line order); draw a rug of the works under the baseline instead
    var M = modes[state.mode]
    var us = d.ws.map(M.u).filter(u => u != null)
    // tall tick: first time in this list; short dim tick: shown in an earlier show
    var ticks = d.ws.map(e => ({u: M.u(e), seen: e.seen})).filter(e => e.u != null)
    gRug.appendMany('line', ticks).classed('seen', e => e.seen)
      .at({x1: e => c.x(e.u), x2: e => c.x(e.u), y1: d.y + 3, y2: e => d.y + 3 + c.step * (e.seen ? .4 : .9)})

    var yrs = d.ws.map(e => e.made).sort(d3.ascending)
    var html = '<div class="tt-h">' + esc(d.s.title) + '</div>' +
      '<div class="tt-sub">' + esc(d.s.start ? d.s.start.slice(0, 7) : d.s.year) + (d.s.venue && d.s.venue != 'MoMA' ? ' · ' + esc(d.s.venue) : '') + ' · ' + esc(d.s.fit) + '</div>' +
      '<div>' + d.ws.length + ' dated works' + (d.s.list_complete ? '' : ' (partial list)') + '</div>' +
      '<div>median ' + d3.format('.0f')(d.med) + ' yrs old · made ' + yrs[0] + '–' + yrs[yrs.length - 1] + '</div>' +
      (d.nSeen ? '<div class="tt-seen">' + d.nSeen + ' shown before · ' + d.from.n + ' from ' + esc(shortTitle(d.from.d.s)) + ' ' + d.from.d.s.year + '</div>' : '')
    tt.html(html).classed('tooltip-hidden', false)
    var box = svg.node().getBoundingClientRect()
    var tw = tt.node().offsetWidth, th = tt.node().offsetHeight
    var left = box.left + window.scrollX + c.x(1 + PAD) - tw
    if (c.narrow) left = box.left + window.scrollX + 8
    var top = box.top + window.scrollY + d.y + c.step * 2
    if (top + th > box.top + window.scrollY + c.H) top = box.top + window.scrollY + d.y - c.amp - th - 6
    tt.st({left: Math.max(4, left), top: top})
  }

  render()
  var lastW = chartSel.node().getBoundingClientRect().width
  d3.select(window).on('resize.unknownpleasures', () => {
    var w = chartSel.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 4){ lastW = w; hovered = null; render() }
  })
}
