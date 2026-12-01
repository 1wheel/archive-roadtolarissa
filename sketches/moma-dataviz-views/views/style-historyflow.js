window.views = window.views || {}

// after Viégas & Wattenberg, History Flow (2003): each label version is a vertical line,
// its length the label's word count, colored by the show whose team first wrote each passage.
// Passages that survive to the next version are joined by straight-edged ribbons. Labels arrive as word ids
// (base.json labels[].tok, no text): passages match on ids, the tooltip shows word blocks.
window.views['style-historyflow'] = function(sel, data){
  var showById = {}
  ;(data.shows || []).forEach(d => showById[d.id] = d)

  var shortName = {
    'Never Alone: Video Games and Other Interactive Design': 'Never Alone',
    'Pirouette: Turning Points in Design': 'Pirouette',
    'Full Disclosure: The Edge of Information Design': 'Full Disclosure',
  }

  function decYear(l){
    var s = showById[l.show_id] || {}
    var m = (s.start || '').match(/^(\d{4})-(\d\d)(?:-(\d\d))?/)
    if (m) return +m[1] + (+m[2] - 1) / 12 + ((+m[3] || 1) - 1) / 365
    return (+l.year || +s.year || 2000) + .5
  }

  var byWork = {}
  ;(data.labels || []).forEach(l => {
    if (!l || l.object_id == null || !l.tok) return
    ;(byWork[l.object_id] = byWork[l.object_id] || []).push(l)
  })

  var works = Object.keys(byWork).filter(id => byWork[id].length > 1).map(id => {
    var w = (data.works || {})[id] || {}
    var labels = byWork[id].map((l, i) => ({l, i, t: decYear(l)}))
      .sort((a, b) => a.t - b.t || a.i - b.i)
    var count = {}, seen = {}
    labels.forEach(d => count[d.l.show_id] = (count[d.l.show_id] || 0) + 1)
    var versions = labels.map((d, i) => {
      var l = d.l, s = showById[l.show_id] || {}
      seen[l.show_id] = (seen[l.show_id] || 0) + 1
      var words = l.tok.filter(d => d)
      return {
        i, l, t: d.t, show: l.show_id, year: s.year || l.year,
        name: shortName[s.title] || (s.title || l.show_id + '').split(':')[0],
        part: count[l.show_id] > 1 ? seen[l.show_id] : 0,
        words, keys: words,
      }
    })
    versions.forEach((v, i) => {
      v.origin = v.words.map(() => i)
      v.matches = []
      if (!i) return
      var p = versions[i - 1]
      v.matches = matchRuns(p.keys, v.keys)
      v.matches.forEach(m => d3.range(m.n).forEach(k => v.origin[m.b + k] = p.origin[m.a + k]))
    })
    versions.forEach(v => v.segs = segments(v))
    var last = versions[versions.length - 1]
    var carried = last.words.length ? d3.sum(last.origin, o => o != last.i) / last.words.length : 0

    var title = w.title || id
    var parts = (w.artist_display || '').split(/,\s*/).filter(d => d)
    var artist = /Cooper/.test(w.artist_display) ? 'Muriel Cooper et al.'
      : parts.length > 2 ? parts.slice(0, 2).join(', ') + ' et al.' : parts.join(', ')
    var url = w.url || (/^\d+$/.test(id) ? 'https://www.moma.org/collection/works/' + id : null)
    return {id, title, artist, url, versions, carried, maxWords: d3.max(versions, v => v.words.length)}
  })
  .sort((a, b) => b.carried - a.carried || d3.ascending(a.title, b.title))

  if (!works.length) return

  // greedy longest-common-run matching (runs of 3+ words); moved passages cross, as in History Flow
  function matchRuns(A, B){
    var usedA = A.map(() => 0), usedB = B.map(() => 0), out = []
    while (true){
      var best = {n: 0}, prev = new Array(B.length + 1).fill(0)
      for (var i = 1; i <= A.length; i++){
        var cur = new Array(B.length + 1).fill(0)
        for (var j = 1; j <= B.length; j++){
          if (!usedA[i - 1] && !usedB[j - 1] && A[i - 1] && A[i - 1] == B[j - 1]){
            cur[j] = prev[j - 1] + 1
            if (cur[j] > best.n) best = {n: cur[j], a: i - cur[j], b: j - cur[j]}
          }
        }
        prev = cur
      }
      if (best.n < 3) break
      d3.range(best.n).forEach(k => { usedA[best.a + k] = 1; usedB[best.b + k] = 1 })
      out.push(best)
    }
    return out.sort((x, y) => x.b - y.b)
  }

  function segments(v){
    var segs = []
    v.origin.forEach((o, k) => {
      var last = segs[segs.length - 1]
      if (last && last.origin == o) last.n++
      else segs.push({v, origin: o, s: k, n: 1})
    })
    return segs
  }

  // one color per author (the show whose label first wrote the words), in show order
  var authorList = []
  works.forEach(w => w.versions.forEach(v => {
    if (!authorList.some(a => a.show == v.show)) authorList.push({show: v.show, name: v.name, year: v.year, t: v.t})
  }))
  authorList.sort((a, b) => a.t - b.t)
  var palette = {'1328': '#f08a24', '5453': '#1f9d6a', '5756': '#e0428e', '5926': '#2a5fb8'}
  var spare = ['#8a5cc2', '#c9a400', '#d1495b', '#3a9fbf']
  authorList.forEach((a, i) => a.color = palette[a.show] || spare[i % spare.length])
  var colorOf = {}
  authorList.forEach(a => colorOf[a.show] = a.color)
  function authorOf(work, o){ return work.versions[o].show }

  var mode = 'revision'
  var root = sel.append('div.style-historyflow')
  root.append('h3').text('Label history flow')
  root.append('div.hf-credit').html('after Fernanda Viégas &amp; Martin Wattenberg, <i>History Flow</i>, 2003')

  var bar = root.append('div.hf-bar')
  var legend = bar.append('div.hf-legend')
  var key = legend.appendMany('div.hf-key', authorList)
    .on('mouseover', a => highlight(e => e.author == a.show))
    .on('mouseout', () => highlight(null))
  key.append('span.hf-swatch').st({background: a => a.color})
  key.append('span').text(a => a.name + ' ' + a.year)

  var toggle = bar.append('div.hf-toggle')
  toggle.appendMany('button', [['revision', 'by revision'], ['date', 'by date']])
    .text(d => d[1])
    .classed('on', d => d[0] == mode)
    .on('click', d => {
      if (d[0] == mode) return
      mode = d[0]
      toggle.selectAll('button').classed('on', e => e[0] == mode)
      place(true)
    })

  var body = root.append('div.hf-body')
  var tooltip = d3.select('body').selectAppend('div.tooltip.hf-tt.tooltip-hidden')

  var tMin = d3.min(works, w => w.versions[0].t), tMax = d3.max(works, w => w.versions[w.versions.length - 1].t)
  var layout, lastWidth

  function render(){
    body.html('')
    var mobile = (root.node().clientWidth || 1000) < 640
    root.classed('hf-mobile', mobile)

    var headRow = body.append('div.hf-row.hf-colhead')
    headRow.append('div.hf-name')
    headRow.append('div.hf-chart')
    headRow.append('div.hf-num').text(mobile ? 'kept' : 'carried over')

    var rows = body.appendMany('div.hf-row', works)
    var name = rows.append('div.hf-name')
    name.append('a.hf-title')
      .at({href: d => d.url, target: '_blank'})
      .text(d => d.title)
    name.append('div.hf-artist').text(d => d.artist)
    var chart = rows.append('div.hf-chart')
    rows.append('div.hf-num').text(d => d3.format('.0%')(d.carried))

    var cw = chart.node().clientWidth
    var k = mobile ? .62 : .8, padL = 14, padR = 0, top = 15, tail = mobile ? 34 : 64
    layout = {k, top, x0: padL, x1: cw - padR, tail}
    var y0 = Math.floor(tMin), y1 = Math.ceil(tMax)
    var xDate = d3.scaleLinear().domain([y0, y1]).range([padL, cw - padR - tail])
    layout.xDate = xDate

    chart.each(function(work){
      var h = top + work.maxWords * k + 4
      var svg = d3.select(this).append('svg').at({width: cw, height: h})
      work.svg = svg

      svg.append('g.hf-grid').appendMany('line', d3.range(y0, y1 + 1))
        .at({x1: xDate, x2: xDate, y1: top, y2: h})

      var ribbons = []
      work.versions.forEach((v, i) => v.matches.forEach(m => {
        ribbons.push({m, a: work.versions[i - 1], b: v, origin: v.origin[m.b], author: authorOf(work, v.origin[m.b])})
      }))
      work.ribbonSel = svg.appendMany('path.hf-ribbon', ribbons)
        .at({fill: d => colorOf[d.author]})
        .on('mouseover', d => hover(work, d.b, d.m.b, d.m.n, d.origin))
        .on('mousemove', move)
        .on('mouseout', unhover)

      // the latest label as it stands now, carried on to the right edge
      work.tailSel = svg.appendMany('rect.hf-seg.hf-tail', work.versions[work.versions.length - 1].segs)
        .at({y: d => top + d.s * k, height: d => Math.max(.6, d.n * k), fill: d => colorOf[authorOf(work, d.origin)]})
        .on('mouseover', d => hover(work, d.v, d.s, d.n, d.origin))
        .on('mousemove', move)
        .on('mouseout', unhover)

      work.vSel = svg.appendMany('g.hf-version', work.versions)
      work.vSel.appendMany('rect.hf-seg', v => v.segs)
        .each(d => d.author = authorOf(work, d.origin))
        .at({y: d => top + d.s * k, height: d => Math.max(.6, d.n * k), width: 4, x: -2, fill: d => colorOf[d.author]})
        .on('mouseover', d => hover(work, d.v, d.s, d.n, d.origin))
        .on('mousemove', move)
        .on('mouseout', unhover)
      work.vSel.append('text.hf-year')
        .at({y: top - 4, textAnchor: 'middle', fill: v => colorOf[v.show]})
        .text(v => v.year + (v.part ? 'ab'[v.part - 1] || '' : ''))
    })

    var axis = body.append('div.hf-row.hf-axisrow')
    axis.append('div.hf-name')
    var axSvg = axis.append('div.hf-chart').append('svg').at({width: cw, height: 18})
    layout.axis = axSvg.append('g.hf-axis')
    var every = mobile ? 4 : 2
    var ticks = d3.range(y0, y1 + 1).filter(y => (y - y0) % every == 0)
    var yl = Math.floor(tMax)
    ticks = ticks.filter(y => y <= yl)
    if (yl - ticks[ticks.length - 1] >= every / 2) ticks.push(yl)
    layout.axis.appendMany('text', ticks).at({x: xDate, y: 12, textAnchor: 'middle'}).text(d => d)
    axis.append('div.hf-num')

    place(false)
  }

  // x positions for each mode, frozen before drawing; same-date versions get a minimum gap
  function positions(work){
    var n = work.versions.length, L = layout
    if (mode == 'revision'){
      var step = (L.x1 - L.tail - L.x0) / Math.max(1, n - 1)
      return work.versions.map((v, i) => L.x0 + i * step)
    }
    var xs = work.versions.map(v => L.xDate(v.t)), gap = 40
    for (var i = 1; i < n; i++) if (xs[i] - xs[i - 1] < gap) xs[i] = xs[i - 1] + gap
    var over = xs[n - 1] - (L.x1 - L.tail)
    if (over > 0) xs = xs.map(x => x - over)
    return xs
  }

  function place(animate){
    var L = layout, k = L.k, top = L.top
    var t = animate ? d3.transition().duration(750).ease(d3.easeCubicInOut) : null
    root.classed('hf-date', mode == 'date')
    works.forEach(work => {
      var xs = positions(work)
      work.versions.forEach((v, i) => v.x = xs[i])
      ;(t ? work.vSel.transition(t) : work.vSel).attr('transform', v => 'translate(' + v.x + ',0)')
      ;(t ? work.ribbonSel.transition(t) : work.ribbonSel).attr('d', d => {
        var xa = d.a.x + 2, xb = d.b.x - 2
        var a0 = top + d.m.a * k, a1 = top + (d.m.a + d.m.n) * k
        var b0 = top + d.m.b * k, b1 = top + (d.m.b + d.m.n) * k
        return 'M' + [xa, a0] + 'L' + [xb, b0] + 'L' + [xb, b1] + 'L' + [xa, a1] + 'Z'
      })
      var xl = xs[xs.length - 1] + 2
      ;(t ? work.tailSel.transition(t) : work.tailSel).attr('x', xl).attr('width', Math.max(0, L.x1 - xl))
      var gs = work.svg.select('.hf-grid')
      ;(t ? gs.transition(t) : gs).style('opacity', mode == 'date' ? 1 : 0)
    })
    ;(t ? L.axis.transition(t) : L.axis).style('opacity', mode == 'date' ? 1 : 0)
  }

  function highlight(fn){
    works.forEach(w => {
      if (!w.svg) return
      w.svg.selectAll('.hf-seg, .hf-ribbon').classed('hf-dim', fn ? e => !fn(e) : false)
    })
  }

  function hover(work, v, s, n, origin){
    work.svg.selectAll('.hf-seg, .hf-ribbon').classed('hf-dim', e => e.origin != origin)
    var o = work.versions[origin]
    tooltip.classed('tooltip-hidden', false).html(
      '<div class="hf-tt-head"><span style="color:' + colorOf[v.show] + '">' + esc(v.name + ' ' + v.year) + '</span>' +
      ' · ' + esc(work.title) + '</div>' +
      '<div class="hf-tt-sub">' + n + ' words, ' +
      (origin == v.i ? 'new here' : 'first written for <span style="color:' + colorOf[o.show] + '">' + esc(o.name + ' ' + o.year) + '</span>') + '</div>' +
      '<div class="hf-tt-blocks">' + d3.range(Math.min(n, 120)).map(() => '<i style="background:' + colorOf[o.show] + '"></i>').join('') + (n > 120 ? ' …' : '') + '</div>')
    move()
  }
  function move(){
    var e = d3.event
    if (!e || e.pageX == null) return
    var w = tooltip.node().offsetWidth
    tooltip.st({left: Math.max(8, Math.min(e.pageX + 12, window.scrollX + window.innerWidth - w - 8)), top: e.pageY + 14})
  }
  function unhover(){
    highlight(null)
    tooltip.classed('tooltip-hidden', true)
  }

  function esc(s){ return (s + '').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]) }

  render()
  lastWidth = root.node().clientWidth
  var timer
  window.addEventListener('resize', () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      var w = root.node().clientWidth
      if (w && w != lastWidth){ lastWidth = w; render() }
    }, 200)
  })
}
