// grid: every collected MoMA show (columns) × every work in it (rows), plus tables.
// Ported from sketches/moma-dataviz-shows (draw-grid.js + init.js). Data: data/shows.json.
// Ringed dots in the Full Disclosure column = the 9 works on its unlabeled
// "Expression of Data" wall (Adam's Nov 14 2026 visit, moma-dataviz-shows/research/adam-visit-5926.json).
window.views = window.views || {}
window.views['grid'] = function(sel){
  var wallIds = {110123: 1, 199050: 1, 110352: 1, 110353: 1, 146226: 1, 110349: 1, 110268: 1, 110350: 1, 110422: 1}
  var WALL = '#e63946'

  var root = sel.append('div').attr('class', 'grid-view')
  root.append('h3').text("MoMA's data visualization shows")
  var controls = root.append('div').attr('class', 'grid-controls')
  var btn = controls.append('button').attr('class', 'grid-btn on').text('include inferred work lists')
  controls.append('span').attr('class', 'grid-key').html(
    "<svg width='10' height='10'><circle cx='5' cy='5' r='3.5' fill='#1d3557'/></svg> listed in the show's checklist or sources"
    + " <svg width='10' height='10'><circle cx='5' cy='5' r='3' fill='#fff' stroke='#1d3557'/></svg> inferred from the show's artist list"
    + " <svg width='14' height='14'><circle cx='7' cy='7' r='5.5' fill='none' stroke='" + WALL + "' stroke-width='1.5'/><circle cx='7' cy='7' r='3' fill='#1d3557'/></svg> on Full Disclosure's unlabeled 'Expression of Data' wall")
  var gridDiv = root.append('div').attr('class', 'grid-chart')

  var tables = [
    ['t-works', 'Works in the most shows'],
    ['t-artists', 'Artists in the most shows', 'From work lists plus the artist lists on moma.org for shows with no work list.'],
    ['t-overlap', 'Shows sharing the most works'],
    ['t-shows', 'All shows'],
    ['t-dropped', 'Shows checked and left out', 'Real MoMA shows that came up in the search but have no charts, maps or information design.'],
  ]
  tables.forEach(function(d){
    root.append('h4').text(d[1])
    if (d[2]) root.append('p').attr('class', 'grid-sub').text(d[2])
    root.append('div').attr('class', 'grid-scroll').append('table').attr('class', d[0])
  })
  root.append('p').attr('class', 'grid-sources').html("Data: <a href='data/shows.json'>shows.json</a>, built from moma.org exhibition pages, master checklist and press release PDFs, Wayback captures and MoMA's open <a href='https://github.com/MuseumofModernArt/collection'>collection data</a>. Images load from moma.org.")

  var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/shows.json').then(function(r){ return r.json() }).then(function(data){
    var shows = data.shows
    var fdIndex = shows.findIndex(function(s){ return s.id == '5926' })
    var includeInferred = true

    btn.on('click', function(){
      includeInferred = !includeInferred
      btn.classed('on', includeInferred)
      drawGrid()
    })
    drawGrid()
    var lastW = innerWidth
    window.addEventListener('resize', function(){
      if (Math.abs(innerWidth - lastW) < 40) return
      lastW = innerWidth
      drawGrid()
    })

    function onWall(w, si){ return si == fdIndex && wallIds[(w.url || '').split('/').pop()] }

    function drawGrid(){
      var g = gridDiv.html('')
      var works = data.works.map(function(w){
        var apps = w.shows.filter(function(d){ return includeInferred || d[1] })
        return {w: w, apps: apps, nc: apps.filter(function(d){ return d[1] }).length}
      }).filter(function(d){ return d.apps.length })

      var used = {}
      works.forEach(function(d){ d.apps.forEach(function(a){ used[a[0]] = 1 }) })
      var cols = shows.map(function(s, i){ return i }).filter(function(i){ return used[i] })
      var colX = {}
      cols.forEach(function(si, i){ colX[si] = i })

      var repeats = works.filter(function(d){ return d.apps.length > 1 })
      repeats.sort(function(a, b){
        return b.nc - a.nc || b.apps.length - a.apps.length || a.apps[0][0] - b.apps[0][0]
      })
      var singles = d3.nestBy(works.filter(function(d){ return d.apps.length == 1 }), function(d){ return d.apps[0][0] })

      var narrow = innerWidth < 640
      var labelW = narrow ? 140 : 250
      var avail = g.node().clientWidth - labelW - 10
      var cw = Math.max(narrow ? 12 : 9, Math.min(16, Math.floor(avail/cols.length)))
      var rh = 12, topH = 210, ch = 3
      var repH = repeats.length*rh
      var singleTop = topH + repH + 34
      var maxSingles = d3.max(singles, function(d){ return d.length })
      var width = labelW + cols.length*cw + 4
      var height = singleTop + maxSingles*(ch + 1) + 10

      var svg = g.append('svg').at({width: width, height: height})
      var plot = svg.append('g').translate([labelW, 0])

      plot.appendMany('text.show-label', cols)
        .text(function(si){ var s = shows[si]; return (s.year || '') + '  ' + trunc(s.title, 34) })
        .at({transform: function(si){ return 'translate(' + (colX[si]*cw + cw/2 + 3) + ',' + (topH - 6) + ') rotate(-90)' }})

      // panel behind repeated works, white line at each decade change
      plot.append('rect').at({y: topH, width: cols.length*cw, height: repH, fill: '#EAECED'})
      cols.forEach(function(si, i){
        var prev = cols[i - 1]
        if (prev == null || shows[prev].year.slice(0, 3) == shows[si].year.slice(0, 3)) return
        plot.append('path').at({d: 'M' + i*cw + ',' + topH + 'V' + (topH + repH), stroke: '#fff', strokeWidth: 1.5})
      })

      var row = plot.appendMany('g.row', repeats).translate(function(d, i){ return [0, topH + i*rh] })
      row.append('rect.row-bg').at({x: -labelW, width: labelW + cols.length*cw, height: rh, fill: 'rgba(0,0,0,0)'})
      row.append('text.row-label').text(function(d){ return trunc(d.w.title, narrow ? 22 : 40) })
        .at({x: -6, y: rh - 3, textAnchor: 'end'})
      row.append('path').at({
        d: function(d){ var x = d.apps.map(function(a){ return colX[a[0]]*cw + cw/2 }); return 'M' + d3.min(x) + ',' + rh/2 + 'H' + d3.max(x) },
        stroke: '#9aa5b1', strokeWidth: 1
      })
      row.each(function(d){
        d3.select(this).appendMany('circle.wall-ring', d.apps.filter(function(a){ return onWall(d.w, a[0]) }))
          .at({cx: function(a){ return colX[a[0]]*cw + cw/2 }, cy: rh/2, r: 5.5, fill: 'none', stroke: WALL, strokeWidth: 1.5})
      })
      row.appendMany('circle.dot', function(d){ return d.apps })
        .at({cx: function(a){ return colX[a[0]]*cw + cw/2 }, cy: rh/2, r: function(a){ return a[1] ? 3.5 : 3 },
          fill: function(a){ return a[1] ? '#1d3557' : '#fff' }, stroke: '#1d3557', strokeWidth: 1})

      svg.append('text.section').text((narrow ? 'In 2+ shows (' : 'Works in more than one show (') + repeats.length + ')').at({x: 4, y: topH - 196})
      svg.append('text.section').text((narrow ? 'In one show (' : 'Works in one show (') + d3.sum(singles, function(d){ return d.length }) + ')')
        .at({x: 4, y: singleTop - 8})

      // single-show works, stacked under their show
      var cells = []
      singles.forEach(function(grp){
        var x = colX[+grp.key]*cw
        grp.forEach(function(d, i){ d.cx = x + cw/2; d.cy = singleTop + i*(ch + 1) + ch/2; cells.push(d) })
        plot.appendMany('rect.cell', grp).at({
          x: x + 1, y: function(d, i){ return singleTop + i*(ch + 1) }, width: cw - 2, height: ch,
          fill: function(d){ return d.apps[0][1] ? '#1d3557' : '#a9b4c2' },
          stroke: function(d){ return onWall(d.w, d.apps[0][0]) ? WALL : 'none' }
        })
      })

      // hover: one transparent rect over the whole chart. Above the rows = the show column under the pointer, in the rows = that
      // row, below = the nearest single-show cell, so gaps never drop the tooltip; it hides only when the pointer leaves the chart
      var picked = null, lastTap = null
      var labels = plot.selectAll('.show-label'), cellSel = plot.selectAll('.cell')
      function pick(){
        var m = d3.mouse(plot.node()), x = m[0], y = m[1], p
        if (y < topH) p = {kind: 'show', d: cols[Math.max(0, Math.min(cols.length - 1, Math.floor(x/cw)))]}
        else if (y < topH + repH) p = {kind: 'row', d: repeats[Math.min(repeats.length - 1, Math.floor((y - topH)/rh))]}
        else {
          var bd = Infinity
          cells.forEach(function(c){ var dd = (c.cx - x)*(c.cx - x) + (c.cy - y)*(c.cy - y); if (dd < bd){ bd = dd; p = {kind: 'cell', d: c} } })
        }
        if (!picked || picked.d !== p.d || tip.classed('tooltip-hidden')){
          clear()
          picked = p
          if (p.kind == 'show'){ labels.classed('hov', function(si){ return si === p.d }); showTip(showHtml(shows[p.d])) }
          else if (p.kind == 'row'){ row.filter(function(d){ return d === p.d }).select('.row-bg').st({fill: '#dfe3e6'}); showTip(workHtml(p.d.w)) }
          else { cellSel.filter(function(d){ return d === p.d }).at({fill: '#e63946'}); showTip(workHtml(p.d.w)) }
        } else moveTip()
        return p
      }
      function clear(){
        labels.classed('hov', false)
        row.select('.row-bg').st({fill: 'rgba(0,0,0,0)'})
        cellSel.at({fill: function(d){ return d.apps[0][1] ? '#1d3557' : '#a9b4c2' }})
      }
      svg.append('rect.grid-ov').at({width: width, height: height})
        .on('mousemove', pick)
        .on('mouseleave', function(){ clear(); picked = null; hideTip() })
        // phones: the first tap selects the nearest item, a second tap on it opens its page
        .on('click', function(){
          d3.event.stopPropagation()   // other views hide the shared tooltip on any body click
          var p = pick()
          if (hoverable || lastTap === p.d) p.kind == 'show' ? shows[p.d].url && window.open(shows[p.d].url) : openWork(p.d.w)
          lastTap = p.d
        })
    }

    function showHtml(s){
      return '<div class="tt-title">' + esc(s.title) + '</div><div>' + esc(s.start) + (s.end ? ' to ' + esc(s.end) : '') + '</div>'
        + '<div class="tt-shows">' + s.n + ' works in this data' + (s.reconstructed ? ', list inferred from the artist list' : s.complete ? '' : ', partial list') + '</div>'
    }
    function workHtml(w){
      return (w.img ? '<img src="' + w.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="tt-title">' + esc(w.title) + '</div><div>' + esc(trunc(w.artist, 140)) + '</div><div class="muted">' + esc(w.year) + '</div>'
        + '<div class="tt-shows">' + w.shows.map(function(a){
          var s = shows[a[0]]
          return esc(s.year + ' ' + s.title) + (a[1] ? '' : ' <span class="muted">(inferred)</span>')
            + (onWall(w, a[0]) ? " <span class='tt-wall'>on the unlabeled 'Expression of Data' wall</span>" : '')
        }).join('<br>') + '</div>'
    }

    function showLink(si){
      var s = shows[si]
      return (s.url ? '<a href="' + s.url + '">' + esc(s.title) + '</a>' : esc(s.title)) + ' <span class="muted">' + esc(s.year) + '</span>'
    }
    function showList(apps){
      return apps.map(function(a){ return showLink(a[0]) + (a[1] ? '' : ' <span class="muted">(inferred)</span>') }).join('<br>')
    }
    function table(cls, head, rows){
      var t = root.select('.' + cls)
      t.append('tr').appendMany('th', head).text(function(d){ return d })
      t.appendMany('tr', rows).appendMany('td', function(d){ return d })
        .attr('class', function(d){ return d.c || '' })
        .html(function(d){ return d.h })
    }

    var rep = data.works.filter(function(w){ return w.n > 1 })
      .sort(function(a, b){ return b.nc - a.nc || b.n - a.n || a.shows[0][0] - b.shows[0][0] })
    table('t-works', ['Work', 'Artist', 'Year', 'Shows', 'Inferred too', 'Which shows'], rep.slice(0, 40).map(function(w){
      return [
        {h: w.url ? '<a href="' + w.url + '">' + esc(w.title) + '</a>' : esc(w.title)},
        {h: esc(trunc(w.artist, 90))},
        {h: esc(w.year), c: 'nowrap'},
        {h: w.nc, c: 'n'},
        {h: w.n > w.nc ? '+' + (w.n - w.nc) : '', c: 'n'},
        {h: showList(w.shows)}
      ]
    }))

    table('t-artists', ['Artist', 'Shows', 'Inferred too', 'Which shows'], data.artists.slice(0, 40).map(function(a){
      return [{h: esc(a.name)}, {h: a.nc, c: 'n'}, {h: a.n > a.nc ? '+' + (a.n - a.nc) : '', c: 'n'}, {h: showList(a.shows)}]
    }))

    table('t-overlap', ['Show', 'Show', 'Shared works', 'Inferred too'], data.overlap.slice(0, 20).map(function(o){
      return [{h: showLink(o.a)}, {h: showLink(o.b)}, {h: o.nc, c: 'n'}, {h: o.n > o.nc ? '+' + (o.n - o.nc) : '', c: 'n'}]
    }))

    table('t-shows', ['Dates', 'Show', 'Curators', 'Works', 'Work list', 'Notes'], shows.map(function(s, si){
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

    table('t-dropped', ['Dates', 'Show', 'Why it was left out'], data.dropped.map(function(s){
      return [
        {h: esc(s.start), c: 'nowrap'},
        {h: s.url ? '<a href="' + s.url + '">' + esc(s.title) + '</a>' : esc(s.title)},
        {h: s.note ? '<details><summary>note</summary><p>' + esc(s.note) + '</p></details>' : ''}
      ]
    }))
  })

  function showTip(html){ tip.html('<div class="grid-tip">' + html + '</div>').classed('tooltip-hidden', 0); moveTip() }
  function moveTip(){
    var e = d3.event, w = tip.node().offsetWidth
    if (!e || e.pageX == null) return
    var x = e.pageX + 14
    if (x + w > innerWidth - 8) x = Math.max(8, e.pageX - w - 14)
    tip.st({left: x, top: e.pageY + 14})
  }
  function hideTip(){ tip.classed('tooltip-hidden', 1) }
  function openWork(w){ if (w.url) window.open(w.url) }
  function trunc(s, n){ s = s || ''; return s.length > n ? s.slice(0, n - 1) + '…' : s }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] }) }
}
