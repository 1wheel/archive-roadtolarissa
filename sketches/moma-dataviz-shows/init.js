fetch('data/shows.json').then(function(r){ return r.json() }).then(function(data){
  var shows = data.shows
  var includeInferred = true

  d3.select('.tog-inferred').on('click', function(){
    includeInferred = !includeInferred
    d3.select(this).classed('on', includeInferred)
    drawGrid(data, includeInferred)
  })
  drawGrid(data, includeInferred)
  var lastW = innerWidth
  window.addEventListener('resize', function(){
    if (Math.abs(innerWidth - lastW) < 40) return
    lastW = innerWidth
    drawGrid(data, includeInferred)
  })

  function showLink(si){
    var s = shows[si]
    return (s.url ? '<a href="' + s.url + '">' + esc(s.title) + '</a>' : esc(s.title)) + ' <span class="muted">' + esc(s.year) + '</span>'
  }
  function showList(apps){
    return apps.map(function(a){ return showLink(a[0]) + (a[1] ? '' : ' <span class="muted">(inferred)</span>') }).join('<br>')
  }
  function table(sel, head, rows){
    var t = d3.select(sel)
    t.append('tr').appendMany('th', head).text(function(d){ return d })
    t.appendMany('tr', rows).appendMany('td', function(d){ return d })
      .attr('class', function(d){ return d.c || '' })
      .html(function(d){ return d.h })
  }

  var rep = data.works.filter(function(w){ return w.n > 1 })
    .sort(function(a, b){ return b.nc - a.nc || b.n - a.n || a.shows[0][0] - b.shows[0][0] })
  table('.t-works', ['Work', 'Artist', 'Year', 'Shows', 'Inferred too', 'Which shows'], rep.slice(0, 40).map(function(w){
    return [
      {h: w.url ? '<a href="' + w.url + '">' + esc(w.title) + '</a>' : esc(w.title)},
      {h: esc(trunc(w.artist, 90))},
      {h: esc(w.year), c: 'nowrap'},
      {h: w.nc, c: 'n'},
      {h: w.n > w.nc ? '+' + (w.n - w.nc) : '', c: 'n'},
      {h: showList(w.shows)}
    ]
  }))

  table('.t-artists', ['Artist', 'Shows', 'Inferred too', 'Which shows'], data.artists.slice(0, 40).map(function(a){
    return [{h: esc(a.name)}, {h: a.nc, c: 'n'}, {h: a.n > a.nc ? '+' + (a.n - a.nc) : '', c: 'n'}, {h: showList(a.shows)}]
  }))

  table('.t-overlap', ['Show', 'Show', 'Shared works', 'Inferred too'], data.overlap.slice(0, 20).map(function(o){
    return [{h: showLink(o.a)}, {h: showLink(o.b)}, {h: o.nc, c: 'n'}, {h: o.n > o.nc ? '+' + (o.n - o.nc) : '', c: 'n'}]
  }))

  table('.t-shows', ['Dates', 'Show', 'Curators', 'Works', 'Work list', 'Notes'], shows.map(function(s, si){
    var kind = !s.n ? 'no online work list'
      : s.list == 'checklist' ? 'press checklist'
      : s.reconstructed ? 'inferred from artist list'
      : !s.complete ? 'partial' : 'checklist or full listing'
    return [
      {h: esc(s.start) + (s.end ? '<br><span class="muted">' + esc(s.end) + '</span>' : ''), c: 'nowrap'},
      {h: showLink(si)},
      {h: esc(s.curators)},
      {h: s.n, c: 'n'},
      {h: s.n ? kind : '<span class="muted">' + kind + '</span>'},
      {h: s.note ? '<details><summary>note</summary><p>' + esc(s.note) + '</p></details>' : ''}
    ]
  }))

  table('.t-dropped', ['Dates', 'Show', 'Why it was left out'], data.dropped.map(function(s){
    return [
      {h: esc(s.start), c: 'nowrap'},
      {h: s.url ? '<a href="' + s.url + '">' + esc(s.title) + '</a>' : esc(s.title)},
      {h: s.note ? '<details><summary>note</summary><p>' + esc(s.note) + '</p></details>' : ''}
    ]
  }))
})
