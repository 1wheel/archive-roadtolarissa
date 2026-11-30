function drawGrid(data, includeInferred){
  var sel = d3.select('.grid').html('')
  var shows = data.shows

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
  var avail = sel.node().clientWidth - labelW - 10
  var cw = Math.max(narrow ? 12 : 9, Math.min(16, Math.floor(avail/cols.length)))
  var rh = 12, topH = 210, ch = 3
  var repH = repeats.length*rh
  var singleTop = topH + repH + 34
  var maxSingles = d3.max(singles, function(d){ return d.length })
  var width = labelW + cols.length*cw + 4
  var height = singleTop + maxSingles*(ch + 1) + 10

  var svg = sel.append('svg').at({width: width, height: height})
  var plot = svg.append('g').translate([labelW, 0])

  // show labels
  plot.appendMany('text.show-label', cols)
    .text(function(si){ var s = shows[si]; return (s.year || '') + '  ' + trunc(s.title, 34) })
    .at({transform: function(si){ return 'translate(' + (colX[si]*cw + cw/2 + 3) + ',' + (topH - 6) + ') rotate(-90)' }})
    .on('click', function(si){ if (shows[si].url) window.open(shows[si].url) })
    .on('mouseover', function(si){ showTip(showHtml(shows[si])) })
    .on('mousemove', moveTip).on('mouseout', hideTip)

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
  row.appendMany('circle.dot', function(d){ return d.apps })
    .at({cx: function(a){ return colX[a[0]]*cw + cw/2 }, cy: rh/2, r: function(a){ return a[1] ? 3.5 : 3 },
      fill: function(a){ return a[1] ? '#1d3557' : '#fff' }, stroke: '#1d3557', strokeWidth: 1})
  row.on('mouseover', function(d){ d3.select(this).select('.row-bg').st({fill: '#dfe3e6'}); showTip(workHtml(d.w)) })
    .on('mousemove', moveTip)
    .on('mouseout', function(){ d3.select(this).select('.row-bg').st({fill: 'rgba(0,0,0,0)'}); hideTip() })
    .on('click', function(d){ openWork(d.w) })
    .st({cursor: 'pointer'})

  svg.append('text.section').text((narrow ? 'In 2+ shows (' : 'Works in more than one show (') + repeats.length + ')').at({x: 4, y: topH - 196})
  svg.append('text.section').text((narrow ? 'In one show (' : 'Works in one show (') + d3.sum(singles, function(d){ return d.length }) + ')')
    .at({x: 4, y: singleTop - 8})

  // single-show works, stacked under their show
  singles.forEach(function(g){
    var x = colX[+g.key]*cw
    plot.appendMany('rect.cell', g).at({
      x: x + 1, y: function(d, i){ return singleTop + i*(ch + 1) }, width: cw - 2, height: ch,
      fill: function(d){ return d.apps[0][1] ? '#1d3557' : '#a9b4c2' }
    })
    .on('mouseover', function(d){ d3.select(this).at({fill: '#e63946'}); showTip(workHtml(d.w)) })
    .on('mousemove', moveTip)
    .on('mouseout', function(d){ d3.select(this).at({fill: d.apps[0][1] ? '#1d3557' : '#a9b4c2'}); hideTip() })
    .on('click', function(d){ openWork(d.w) })
  })

  function showHtml(s){
    return '<div class="tt-title">' + esc(s.title) + '</div><div>' + esc(s.start) + (s.end ? ' to ' + esc(s.end) : '') + '</div>'
      + '<div class="tt-shows">' + s.n + ' works in this data' + (s.reconstructed ? ', list inferred from the artist list' : s.complete ? '' : ', partial list') + '</div>'
  }
  function workHtml(w){
    return (w.img ? '<img src="' + w.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
      + '<div class="tt-title">' + esc(w.title) + '</div><div>' + esc(trunc(w.artist, 140)) + '</div><div class="muted">' + esc(w.year) + '</div>'
      + '<div class="tt-shows">' + w.shows.map(function(a){ var s = shows[a[0]]; return esc(s.year + ' ' + s.title) + (a[1] ? '' : ' <span class="muted">(inferred)</span>') }).join('<br>') + '</div>'
  }
}

var tip = d3.select('.tooltip')
function showTip(html){ tip.html(html).classed('tooltip-hidden', 0); moveTip() }
function moveTip(){
  var e = d3.event, w = tip.node().offsetWidth
  var x = e.pageX + 14
  if (x + w > innerWidth - 8) x = Math.max(8, e.pageX - w - 14)
  tip.st({left: x, top: e.pageY + 14})
}
function hideTip(){ tip.classed('tooltip-hidden', 1) }
function openWork(w){ if (w.url) window.open(w.url) }
function trunc(s, n){ s = s || ''; return s.length > n ? s.slice(0, n - 1) + '…' : s }
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] }) }
