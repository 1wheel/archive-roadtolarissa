window.views = window.views || {}

;(function(){
  var src = document.currentScript && document.currentScript.src
  if (!src || document.querySelector('link[href*="show-overlap.css"]')) return
  var l = document.createElement('link')
  l.rel = 'stylesheet'; l.href = src.replace(/\.js(\?.*)?$/, '.css')
  document.head.appendChild(l)
})()

window.views['show-overlap'] = function(sel, data){
  var works = data.works, artists = data.artists
  // base.json shows are already sorted by start date; wrap so other views see untouched rows
  var shows = data.shows.map(d => Object.assign({}, d))

  function norm(s){ return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim() }

  shows.forEach(s => {
    s.oWorks = (s.work_ids || []).filter(id => works[id])
    s.oArtists = {}
    ;(s.artists_listed || []).forEach(n => { s.oArtists[norm(n)] = n })
    s.oWorks.forEach(id => (works[id].artists || []).forEach(k => {
      if (artists[k]) s.oArtists[norm(artists[k].name)] = artists[k].name
    }))
  })

  var pairs = {works: [], artists: []}
  shows.forEach((a, i) => shows.forEach((b, j) => {
    if (j >= i) return
    var bw = {}; b.oWorks.forEach(id => bw[id] = 1)
    var sw = a.oWorks.filter(id => bw[id])
    if (sw.length) pairs.works.push({a, b, items: sw})
    var sa = Object.keys(a.oArtists).filter(k => b.oArtists[k]).map(k => a.oArtists[k])
    if (sa.length) pairs.artists.push({a, b, items: sa})
  }))

  var mode = 'works', selected = null

  sel.html('').classed('show-overlap', true)
  sel.append('h3').text('Show-to-show overlap')

  var controls = sel.append('div.so-controls')
  var btns = controls.appendMany('button', ['works', 'artists'])
    .text(d => 'Shared ' + d)
    .on('click', d => { mode = d; selected = null; render() })
  var key = controls.append('div.so-key')

  var chartSel = sel.append('div.so-chart')
  var listSel = sel.append('div.so-list')

  var tt = d3.select('body').selectAppend('div.tooltip.so-tooltip.tooltip-hidden')

  function render(){
    btns.classed('active', d => d == mode)
    var ps = pairs[mode]
    var inSet = {}
    ps.forEach(p => { inSet[p.a.id] = 1; inSet[p.b.id] = 1 })
    var rows = shows.filter(s => inSet[s.id])
    rows.forEach((s, i) => s.oi = i)
    var max = d3.max(ps, p => p.items.length)

    var color = d3.scaleSequential(d3.interpolateRgb('#d4dce6', '#1d3557'))
      .domain([0, Math.sqrt(max)])
    var c = d => color(Math.sqrt(d))

    // key: tiny ramp with end labels
    key.html('')
    var kw = 120
    var ksvg = key.append('svg').at({width: kw + 30, height: 26})
    var grad = ksvg.append('defs').append('linearGradient').at({id: 'so-grad'})
    d3.range(0, 1.01, .1).forEach(t => grad.append('stop').at({offset: t, 'stop-color': c(1 + t * (max - 1))}))
    ksvg.append('rect').at({x: 14, y: 4, width: kw, height: 8, fill: 'url(#so-grad)'})
    ksvg.append('text').at({x: 14, y: 23, textAnchor: 'middle'}).text(1)
    ksvg.append('text').at({x: 14 + kw, y: 23, textAnchor: 'middle'}).text(max)
    key.append('span').text('shared ' + mode)

    var W = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    var labelW = W < 600 ? 120 : 230
    var n = rows.length
    var cs = Math.max(2, (W - labelW - 10) / n)
    var ch = Math.max(cs, 10)
    var fs = Math.min(11, ch - 1)

    chartSel.html('')
    var c0 = d3.conventions({
      sel: chartSel, width: cs * n, height: ch * n,
      margin: {left: labelW, top: 6, right: 4, bottom: 34}
    })
    var svg = c0.svg

    // gray panel triangle behind cells
    svg.append('path').at({
      d: ['M', 0, ch, 'L', 0, ch * n, 'L', cs * (n - 1), ch * n, 'Z'].join(' '),
      fill: '#EAECED'
    })

    // decade ticks along bottom and as faint grid lines
    var decades = []
    rows.forEach((s, i) => {
      var dec = Math.floor(s.year / 10) * 10
      if (!decades.length || decades[decades.length - 1].dec != dec) decades.push({dec, i})
    })
    var axis = svg.append('g.so-axis').translate([0, ch * n])
    axis.appendMany('line', decades.filter(d => d.i > 0)).at({
      x1: d => d.i * cs, x2: d => d.i * cs, y1: d => -ch * (n - d.i), y2: 0, stroke: '#fff', strokeWidth: 1
    })
    svg.appendMany('line.so-hgrid', decades.filter(d => d.i > 0)).at({
      x1: 0, x2: d => d.i * cs, y1: d => d.i * ch, y2: d => d.i * ch, stroke: '#fff', strokeWidth: 1
    })
    var minGap = 26
    var lastX = -1e9
    var shownDecades = decades.filter(d => {
      if (d.i * cs - lastX < minGap) return false
      lastX = d.i * cs; return true
    })
    axis.appendMany('text', shownDecades)
      .at({x: d => d.i * cs, y: 14, textAnchor: 'start'})
      .text(d => (d.dec < 2000 && W < 600 ? "'" + (d.dec + '').slice(2) : d.dec) + (d.i == 0 ? '' : ''))
    axis.append('text.so-axis-title').at({x: 0, y: 29}).text('Shows ordered by opening date →')

    var cells = svg.appendMany('rect.so-cell', ps).at({
      x: d => d.b.oi * cs, y: d => d.a.oi * ch,
      width: Math.max(1, cs - (cs > 5 ? 1 : 0)), height: ch - 1,
      fill: d => c(d.items.length)
    })

    if (cs >= 13){
      svg.appendMany('text.so-num', ps).at({
        x: d => d.b.oi * cs + (cs - 1) / 2, y: d => d.a.oi * ch + (ch - 1) / 2,
        dy: '.35em', textAnchor: 'middle',
        fill: d => d.items.length > max * .3 ? '#fff' : '#1d3557',
        fontSize: Math.min(10, cs - 4)
      }).text(d => d.items.length)
    }

    // row labels
    var rowLabels = svg.appendMany('text.so-row', rows).at({
      x: -6, y: d => d.oi * ch + ch / 2, dy: '.35em', textAnchor: 'end', fontSize: fs
    })
    rowLabels.append('tspan').text(d => trunc(d.title, labelW - 40, fs))
    rowLabels.append('tspan.so-yr').text(d => ' ' + d.year)

    // diagonal marks: a short tick where each show's own column starts
    var diag = svg.appendMany('rect.so-diag', rows).at({
      x: d => d.oi * cs, y: d => d.oi * ch, width: Math.max(1, cs - (cs > 5 ? 1 : 0)), height: ch - 1,
      fill: '#d9dcde'
    })

    var hl = svg.append('rect.so-hl').at({fill: 'none', stroke: '#000', strokeWidth: 1.5, opacity: 0})
    var sl = svg.append('rect.so-sl').at({fill: 'none', stroke: '#000', strokeWidth: 2, opacity: 0})

    function focus(d){
      rowLabels.classed('on', s => d && (s == d.a || s == d.b))
      diag.classed('on', s => d && (s == d.a || s == d.b))
    }

    cells
      .on('mouseover', function(d){
        focus(d)
        hl.at({x: d.b.oi * cs - .5, y: d.a.oi * ch - .5, width: cs, height: ch, opacity: 1})
        tt.classed('tooltip-hidden', false).html(
          `<div class="tt-num">${d.items.length} shared ${mode.replace(/s$/, d.items.length == 1 ? '' : 's')}</div>` +
          `<div>${d.b.title} <span class="tt-yr">${d.b.year}</span></div>` +
          `<div>${d.a.title} <span class="tt-yr">${d.a.year}</span></div>`)
      })
      .on('mousemove', () => moveTT())
      .on('mouseout', () => {
        hl.at({opacity: 0}); tt.classed('tooltip-hidden', true); focus(selected)
      })
      .on('click', d => { selected = d; drawSelected() })

    rowLabels
      .on('mouseover', s => {
        var n2 = ps.filter(p => p.a == s || p.b == s).length
        tt.classed('tooltip-hidden', false).html(
          `<div class="tt-num">${s.title}</div><div>${s.start || s.year}${s.venue && s.venue != 'MoMA' ? ' · ' + s.venue : ''}</div>` +
          `<div>${mode == 'works' ? s.oWorks.length + ' works' : Object.keys(s.oArtists).length + ' artists'} · overlaps ${n2} shows</div>` +
          `<div class="tt-yr">${s.list_complete ? 'full list' : 'partial list'}${s.list_source && s.list_source != 'none' ? ': ' + s.list_source : ''}</div>`)
      })
      .on('mousemove', () => moveTT())
      .on('mouseout', () => tt.classed('tooltip-hidden', true))
      .on('click', s => window.open(s.url, '_blank'))

    function drawSelected(){
      focus(selected)
      if (!selected){ sl.at({opacity: 0}); listSel.html(''); return }
      var d = selected
      sl.at({x: d.b.oi * cs - .5, y: d.a.oi * ch - .5, width: cs, height: ch, opacity: 1})
      listSel.html('')
      var hd = listSel.append('div.so-list-hd')
      hd.append('a').at({href: d.b.url, target: '_blank'}).text(d.b.title + ' ' + d.b.year)
      hd.append('span').text(' × ')
      hd.append('a').at({href: d.a.url, target: '_blank'}).text(d.a.title + ' ' + d.a.year)
      hd.append('div.so-count').text(d.items.length + ' shared ' + (d.items.length == 1 ? mode.slice(0, -1) : mode))

      if (mode == 'works'){
        var items = d.items.map(id => Object.assign({id}, works[id]))
          .sort((x, y) => d3.ascending(x.year_made || 9999, y.year_made || 9999))
        var li = listSel.append('ol.so-items').appendMany('li', items)
        li.append('span.so-yr').text(w => w.year_made || '')
        li.append(w => {
          var e = document.createElement(w.url ? 'a' : 'span')
          if (w.url){ e.href = w.url; e.target = '_blank' }
          e.textContent = w.title || 'Untitled'
          return e
        }).classed('so-t', true)
        li.append('span.so-a').text(w => w.artist_display ? ' ' + w.artist_display : '')
        li.append('span.so-n').text(w => ' ' + w.shows.length + ' shows')
      } else {
        var it = d.items.slice().sort(d3.ascending)
        listSel.append('ol.so-items.so-artists').appendMany('li', it).text(t => t)
      }
    }

    if (!selected){
      selected = ps.slice().sort((x, y) => y.items.length - x.items.length)[0]
    }
    drawSelected()
  }

  function moveTT(){
    var e = d3.event, x = e.pageX, y = e.pageY
    var tw = tt.node().offsetWidth
    var left = x + 14 + tw > window.innerWidth + window.scrollX - 8 ? x - tw - 14 : x + 14
    tt.st({left: left, top: y + 14})
  }

  var ctx = document.createElement('canvas').getContext('2d')
  function trunc(s, w, fs){
    ctx.font = fs + 'px sans-serif'
    if (ctx.measureText(s).width <= w) return s
    while (s.length > 3 && ctx.measureText(s + '…').width > w) s = s.slice(0, -1)
    return s.replace(/[\s,:–-]+$/, '') + '…'
  }

  render()
  var lastW = 0
  window.addEventListener('resize', () => {
    var w = sel.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 20){ lastW = w; render() }
  })
}
