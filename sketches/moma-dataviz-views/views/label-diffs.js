// label-diffs: one work's label versions side by side, kept / added / dropped words as blocks. Labels arrive as word ids
// (base.json labels[].tok, no text), so the diff runs on ids and no glyphs are drawn.
window.views = window.views || {}

window.views['label-diffs'] = function(sel, data){
  var showById = {}
  data.shows.forEach(d => showById[d.id] = d)

  var byWork = {}
  data.labels.filter(d => d.tok).forEach(d => (byWork[d.object_id] = byWork[d.object_id] || []).push(d))

  var small = {a:1, an:1, the:1, of:1, in:1, on:1, at:1, to:1, for:1, by:1, and:1, or:1, as:1, is:1, it:1, its:1, with:1, from:1, that:1, this:1, '':1}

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
      labels.forEach((l, i) => l.tokens = i ? diff(labels[i - 1].tok, l.tok) : tok(l.tok).map(t => ({t, type: 'same'})))
      return {id, w, labels, title: w.title || id, artist: w.artist_display || ''}
    })
    .sort((a, b) => b.labels.length - a.labels.length || d3.ascending(a.w.year_made, b.w.year_made))

  var root = sel.append('div.label-diffs')
  root.append('h3').text('Label drift')

  var tooltip = d3.select('body').selectAppend('div.tooltip.ld-tt.tooltip-hidden')

  root.appendMany('div.ld-item', works).each(function(work){ render(d3.select(this), work) })

  function render(item, work){
    var head = item.append('div.ld-work')
    head.append('a.ld-title')
      .at({href: work.w.url || 'https://www.moma.org/collection/works/' + work.id, target: '_blank'})
      .text(work.title)
    head.append('span.ld-meta').text(' ' + [work.artist, work.w.year_made].filter(d => d).join(', '))

    var cols = item.append('div.ld-cols').st({gridTemplateColumns: 'repeat(' + work.labels.length + ', minmax(0, 1fr))'})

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

    col.append('div.ld-text.ld-blocks').appendMany('span', d => d.tokens)
      .attr('class', t => 'ld-' + t.type)
  }

  function tok(ids){ return ids.filter(t => t) }   // 0 = sentence break
  function norm(t){ return t }


  // word LCS, then semantic cleanup so edits read as whole phrases: deleted phrase, then inserted phrase
  function diff(aStr, bStr){
    var a = tok(aStr), b = tok(bStr)
    var an = a.map(norm), bn = b.map(norm)
    var n = a.length, m = b.length
    var L = d3.range(n + 1).map(() => new Uint16Array(m + 1))
    for (var i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--)
      L[i][j] = an[i] == bn[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])

    // runs: {same: [[aTok, bTok], ...]} or {del: [aTok...], add: [bTok...]}
    var runs = []
    function last(){ return runs[runs.length - 1] }
    function push(type, t){
      if (type == 'same'){
        if (!last() || !last().same) runs.push({same: []})
        last().same.push(t)
      } else {
        if (!last() || last().same) runs.push({del: [], add: []})
        last()[type].push(t)
      }
    }
    i = 0; j = 0
    while (i < n || j < m){
      if (i < n && j < m && an[i] == bn[j]){ push('same', [a[i], b[j]]); i++; j++ }
      else if (j == m || (i < n && L[i + 1][j] >= L[i][j + 1])) push('del', a[i++])
      else push('add', b[j++])
    }

    var changed = true
    for (var guard = 0; changed && guard < 500; guard++){
      changed = false
      // drop short equalities sandwiched between edits
      for (var k = 1; k < runs.length - 1; k++){
        var r = runs[k], p = runs[k - 1], q = runs[k + 1]
        if (!r.same) continue
        var len = r.same.length
        var allSmall = r.same.every(t => small[norm(t[1])])
        var pSize = Math.max(p.del.length, p.add.length), qSize = Math.max(q.del.length, q.add.length)
        if ((allSmall && len <= 2) || (len <= 3 && len <= pSize && len <= qSize)){
          runs.splice(k - 1, 3, {del: p.del.concat(r.same.map(t => t[0]), q.del), add: p.add.concat(r.same.map(t => t[1]), q.add)})
          changed = true
          break
        }
      }
      // pull shared leading/trailing words out of each edit into the neighbouring equality
      for (k = 0; k < runs.length; k++){
        r = runs[k]
        if (r.same) continue
        var pre = 0, suf = 0
        while (pre < r.del.length && pre < r.add.length && norm(r.del[pre]) == norm(r.add[pre])) pre++
        while (suf < r.del.length - pre && suf < r.add.length - pre && norm(r.del[r.del.length - 1 - suf]) == norm(r.add[r.add.length - 1 - suf])) suf++
        if (!pre && !suf) continue
        var head = d3.range(pre).map(x => [r.del[x], r.add[x]])
        var tail = d3.range(suf).map(x => [r.del[r.del.length - suf + x], r.add[r.add.length - suf + x]])
        r.del = r.del.slice(pre, r.del.length - suf)
        r.add = r.add.slice(pre, r.add.length - suf)
        var rep = []
        if (head.length) rep.push({same: head})
        if (r.del.length || r.add.length) rep.push(r)
        if (tail.length) rep.push({same: tail})
        runs.splice(k, 1, ...rep)
        // merge adjacent equalities
        for (var x = runs.length - 1; x > 0; x--) if (runs[x].same && runs[x - 1].same){ runs[x - 1].same = runs[x - 1].same.concat(runs[x].same); runs.splice(x, 1) }
        changed = true
        break
      }
    }

    var out = []
    runs.forEach(r => {
      if (r.same) r.same.forEach(t => out.push({t: t[1], type: 'same'}))
      else {
        r.del.forEach(t => out.push({t, type: 'del'}))
        r.add.forEach(t => out.push({t, type: 'add'}))
      }
    })
    return out
  }
}
