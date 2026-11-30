window.views = window.views || {}

window.views['style-historyflow'] = function(sel, data){
  var showById = {}
  data.shows.forEach(d => showById[d.id] = d)

  var byWork = {}
  data.labels.forEach(d => (byWork[d.object_id] = byWork[d.object_id] || []).push(d))

  var shortName = {
    'Applied Design': 'Applied Design',
    'Never Alone: Video Games and Other Interactive Design': 'Never Alone',
    'Pirouette: Turning Points in Design': 'Pirouette',
    'Full Disclosure: The Edge of Information Design': 'Full Disclosure',
  }

  var works = Object.keys(byWork)
    .filter(id => byWork[id].length > 1)
    .map(id => {
      var w = data.works[id] || {}
      var labels = byWork[id].slice().sort((a, b) =>
        d3.ascending((showById[a.show_id] || {}).start || a.year + '', (showById[b.show_id] || {}).start || b.year + ''))
      var count = {}, seen = {}
      labels.forEach(l => count[l.show_id] = (count[l.show_id] || 0) + 1)
      var versions = labels.map((l, i) => {
        var s = showById[l.show_id] || {}
        seen[l.show_id] = (seen[l.show_id] || 0) + 1
        var name = shortName[s.title] || (s.title || l.show_id).split(':')[0]
        if (count[l.show_id] > 1) name += ' ' + 'ab'[seen[l.show_id] - 1]
        var words = l.text.split(/\s+/).filter(d => d)
        return {i, l, name, year: s.year || l.year, url: s.url, source: l.source, words,
          keys: words.map(t => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''))}
      })
      versions.forEach((v, i) => {
        v.origin = v.words.map(() => i)
        if (!i) return
        var p = versions[i - 1]
        v.matches = matchRuns(p.keys, v.keys)
        v.matches.forEach(m => d3.range(m.n).forEach(k => v.origin[m.b + k] = p.origin[m.a + k]))
        v.kept = d3.sum(v.matches, m => m.n)
      })
      versions.forEach(v => v.segs = segments(v))
      var title = w.title || id
      var artist = (w.artist_display || '').split(',').slice(0, 2).join(',')
      if (/Cooper/.test(w.artist_display)) artist = 'Muriel Cooper et al.'
      return {id, w, title, artist, versions}
    })
    .sort((a, b) => b.versions.length - a.versions.length || d3.ascending(a.title, b.title))

  // greedy longest-common-run matching; lets moved passages cross like History Flow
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

  // contiguous runs of the same origin
  function segments(v){
    var segs = []
    v.origin.forEach((o, k) => {
      var last = segs[segs.length - 1]
      if (last && last.origin == o) last.n++
      else segs.push({v, origin: o, s: k, n: 1})
    })
    return segs
  }

  var color = ['#2f6db5', '#e8862a', '#3d9a4f', '#b5457b']
  var band = ['#9dbbe0', '#f4c79a', '#a8d6b0', '#dfa6c3']

  var root = sel.append('div.style-historyflow')
  root.append('h3').text('Label history flow')

  var maxWords = d3.max(works, w => d3.max(w.versions, v => v.words.length))
  var grid = root.append('div.hf-grid')
  var tooltip = d3.select('body').selectAppend('div.tooltip.hf-tt.tooltip-hidden')

  var panel = grid.appendMany('div.hf-panel', works)
  var head = panel.append('div.hf-head')
  head.append('a.hf-title')
    .at({href: d => d.w.url || 'https://www.moma.org/collection/works/' + d.id, target: '_blank'})
    .text(d => d.title)
  head.append('div.hf-meta').text(d => [d.artist, d.w.year_made].filter(d => d).join(', '))

  panel.each(function(work){
    var n = work.versions.length
    var c = d3.conventions({
      sel: d3.select(this).append('div'),
      width: 260, height: 190,
      margin: {left: 8, right: 8, top: 8, bottom: 44},
    })
    c.svg.parent().at({viewBox: [0, 0, c.totalWidth, c.totalHeight].join(' '), width: null, height: null})
      .st({width: '100%', height: 'auto'})

    var barW = 22
    var x = d3.scaleLinear().domain([0, n - 1]).range([n == 2 ? 50 : 10, c.width - (n == 2 ? 50 : 10) - barW])
    var y = d3.scaleLinear().domain([0, maxWords]).range([0, c.height])

    c.svg.append('rect.hf-panel-bg').at({x: -8, y: -8, width: c.width + 16, height: c.height + 8})

    var bands = []
    work.versions.forEach((v, i) => {
      (v.matches || []).forEach(m => bands.push({m, a: work.versions[i - 1], b: v, origin: v.origin[m.b]}))
    })

    c.svg.appendMany('path.hf-band', bands)
      .at({
        d: d => {
          var x0 = x(d.a.i) + barW, x1 = x(d.b.i), xm = (x0 + x1) / 2
          var a0 = y(d.m.a), a1 = y(d.m.a + d.m.n), b0 = y(d.m.b), b1 = y(d.m.b + d.m.n)
          return ['M', x0, a0, 'C', xm, a0, xm, b0, x1, b0, 'L', x1, b1, 'C', xm, b1, xm, a1, x0, a1, 'Z'].join(' ')
        },
        fill: d => band[d.origin % band.length],
      })

    var vg = c.svg.appendMany('g', work.versions).translate(d => [x(d.i), 0])

    vg.appendMany('rect.hf-seg', v => v.segs)
      .at({y: d => y(d.s), height: d => Math.max(.5, y(d.n) - .4), width: barW, fill: d => color[d.origin % color.length]})
      .on('mouseover', function(d){
        var vv = d.v, o = work.versions[d.origin]
        c.svg.selectAll('.hf-seg').classed('hf-dim', e => e.origin != d.origin)
        c.svg.selectAll('.hf-band').classed('hf-dim', e => e.origin != d.origin)
        var text = vv.words.slice(d.s, d.s + d.n).join(' ')
        tooltip.classed('tooltip-hidden', false).html(
          '<b>' + vv.name + '</b> ' + vv.year +
          '<div class="hf-tt-sub">' + d.n + ' words ' + (d.origin == vv.i ? 'new here' : 'from ' + o.name + ' ' + o.year) + '</div>' +
          '<div class="hf-tt-text">' + esc(text) + '</div>')
      })
      .on('mousemove', () => {
        var e = d3.event, w = tooltip.node().offsetWidth
        tooltip.st({left: Math.min(e.pageX + 12, window.scrollX + window.innerWidth - w - 8), top: e.pageY + 14})
      })
      .on('mouseout', () => {
        c.svg.selectAll('.hf-dim').classed('hf-dim', false)
        tooltip.classed('tooltip-hidden', true)
      })

    var lab = vg.append('text.hf-vlabel').at({x: barW / 2, y: c.height + 14, textAnchor: 'middle'})
    lab.append('tspan').text(d => d.name)
    lab.append('tspan.hf-year').at({x: barW / 2, dy: 13}).text(d => d.year + ' · ' + d.words.length + 'w')
    lab.append('tspan.hf-kept').at({x: barW / 2, dy: 13})
      .text(d => d.i ? d3.format('.0%')(d.kept / d.words.length) + ' carried over' : '')
      .st({fill: '#666'})
  })

  function esc(s){ return s.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]) }
}
