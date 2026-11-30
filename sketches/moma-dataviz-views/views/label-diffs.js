window.views = window.views || {}

window.views['label-diffs'] = function(sel, data){
  var showById = {}
  data.shows.forEach(d => showById[d.id] = d)

  var byWork = {}
  data.labels.forEach(d => (byWork[d.object_id] = byWork[d.object_id] || []).push(d))

  var works = Object.keys(byWork)
    .filter(id => byWork[id].length > 1)
    .map(id => {
      var w = data.works[id] || {}
      var labels = byWork[id].slice().sort((a, b) => d3.ascending((showById[a.show_id] || {}).start || a.year + '', (showById[b.show_id] || {}).start || b.year + ''))
      var seen = {}
      labels.forEach(l => {
        var s = showById[l.show_id] || {}
        seen[l.show_id] = (seen[l.show_id] || 0) + 1
        l.showTitle = (s.title || l.show_id).split(':')[0]
        l.showUrl = s.url
        l.showYear = s.year || l.year
        l.dupe = seen[l.show_id]
      })
      labels.forEach(l => { if (seen[l.show_id] > 1) l.showTitle += ' (' + 'ab'[l.dupe - 1] + ')' })
      labels.forEach((l, i) => l.tokens = i ? diff(labels[i - 1].text, l.text) : tok(l.text).map(t => ({t, type: 'same'})))
      return {id, w, labels, title: w.title || id, artist: w.artist_display || ''}
    })
    .sort((a, b) => b.labels.length - a.labels.length || d3.ascending(a.w.year_made, b.w.year_made))

  var root = sel.append('div.label-diffs')
  root.append('h3').text('Label drift')

  var buttons = root.append('div.ld-buttons').appendMany('div.ld-button', works)
    .text(d => d.title)
    .on('click', render)

  var head = root.append('div.ld-work')
  var cols = root.append('div.ld-cols')

  var tooltip = d3.select('body').selectAppend('div.tooltip.ld-tt.tooltip-hidden')

  render(works[0])

  function render(work){
    buttons.classed('active', d => d == work)

    head.html('')
    head.append('a.ld-title')
      .at({href: work.w.url || 'https://www.moma.org/collection/works/' + work.id, target: '_blank'})
      .text(work.title)
    head.append('span.ld-meta').text(' ' + [work.artist, work.w.year_made].filter(d => d).join(', '))

    cols.html('').st({gridTemplateColumns: 'repeat(' + work.labels.length + ', minmax(0, 1fr))'})

    var col = cols.appendMany('div.ld-col', work.labels)

    var h = col.append('div.ld-head')
      .on('mouseover', d => {
        tooltip.classed('tooltip-hidden', false)
          .html('<b>' + d.showTitle + '</b> ' + d.showYear + '<br>' + d.source)
      })
      .on('mousemove', () => tooltip.st({left: d3.event.pageX + 12, top: d3.event.pageY + 12}))
      .on('mouseout', () => tooltip.classed('tooltip-hidden', true))
    h.append('a').at({href: d => d.showUrl, target: '_blank'}).text(d => d.showTitle)
    h.append('span.ld-year').text(d => ' ' + d.showYear)

    col.append('div.ld-stats').html((d, i) => {
      var words = d.tokens.filter(t => t.type != 'del').length
      if (!i) return words + ' words'
      var add = d.tokens.filter(t => t.type == 'add').length
      var del = d.tokens.filter(t => t.type == 'del').length
      var same = d.tokens.filter(t => t.type == 'same').length
      return words + ' words · <span class="ld-add">+' + add + '</span> <span class="ld-del">−' + del + '</span> · '
        + d3.format('.0%')(same / (same + del)) + ' kept'
    })

    col.append('div.ld-text').appendMany('span', d => d.tokens)
      .attr('class', t => 'ld-' + t.type)
      .text(t => t.t + ' ')
  }

  function tok(s){ return s.trim().split(/\s+/) }
  function norm(s){ return s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\w'’-]/g, '') }

  // word LCS; returns tokens of b with deletions from a interleaved
  function diff(aStr, bStr){
    var a = tok(aStr), b = tok(bStr)
    var an = a.map(norm), bn = b.map(norm)
    var n = a.length, m = b.length
    var L = d3.range(n + 1).map(() => new Uint16Array(m + 1))
    for (var i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--)
      L[i][j] = an[i] == bn[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
    var out = []
    i = 0; j = 0
    while (i < n && j < m){
      if (an[i] == bn[j]){ out.push({t: b[j], type: 'same'}); i++; j++ }
      else if (L[i + 1][j] >= L[i][j + 1]) out.push({t: a[i++], type: 'del'})
      else out.push({t: b[j++], type: 'add'})
    }
    while (i < n) out.push({t: a[i++], type: 'del'})
    while (j < m) out.push({t: b[j++], type: 'add'})
    return out
  }
}
