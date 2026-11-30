window.views = window.views || {}

window.views['style-lombardi'] = function(sel, data){
  var root = sel.append('div.v-lombardi')
  root.append('h3').text('Curators, shows and the works they reuse')

  var fixName = {'Patricia Juncosa-Vecchierini': 'Patricia Juncosa Vecchierini'}
  var notPeople = {'Research Assistant': 1}
  var FD = '5926'

  var modes = [
    {key: 'core', label: 'core shows', fn: function(d){ return d.fit == 'core' }},
    {key: 'all', label: 'all data-vis shows', fn: function(d){ return true }},
  ]
  var state = {mode: 'all'}

  var controls = root.append('div.controls')
  var ctl = controls.append('div.ctl')
  ctl.append('span').text('Shows')
  var buttons = ctl.append('div.toggle').appendMany('button', modes)
    .text(function(d){ return d.label })
    .on('click', function(d){ state.mode = d.key; render() })

  var scroll = root.append('div.scroll')

  var tt = d3.select('body').selectAppend('div.tooltip.lombardi-tt.tooltip-hidden')

  var allShows = data.shows.filter(function(d){ return d.is_dataviz && (d.start || d.year) }).map(function(d){
    var t = d.start ? new Date(d.start) : new Date(+d.year, 6, 1)
    var yf = t.getFullYear() + t.getMonth()/12 + t.getDate()/365
    var curators = (d.curators || []).filter(function(c){ return !notPeople[c] })
      .map(function(c){ return fixName[c] || c })
    return {show: d, id: String(d.id), yf: yf, curators: curators,
      work_ids: (d.work_ids || []).map(String).filter(function(w){ return data.works[w] })}
  })

  function textBox(str, cls){
    var m = root.selectAppend('svg.measure').st({position: 'absolute', visibility: 'hidden', width: 0, height: 0})
      .selectAppend('g.lbl').selectAppend('text').attr('class', cls).text(str)
    var b = m.node().getBBox()
    return {w: b.width, h: b.height, a: -b.y}
  }

  function shortTitle(s, n){
    s = s.replace(/\s*\(collection gallery\)/i, '').replace(/^(\d{3}): /, '$1 ')
    var c = s.split(/: /)[0]
    if (c.length < 6) c = s
    return c.length > n ? c.slice(0, n - 1).trim() + '…' : c
  }

  function render(){
    buttons.classed('on', function(d){ return d.key == state.mode })
    var mode = modes.filter(function(d){ return d.key == state.mode })[0]
    var shows = allShows.filter(function(d){ return mode.fn(d.show) })

    // repeat works and repeat curators within the chosen shows
    var workShows = {}, curShows = {}
    shows.forEach(function(s){
      s.work_ids.forEach(function(w){ (workShows[w] = workShows[w] || []).push(s) })
      s.curators.forEach(function(c){ (curShows[c] = curShows[c] || []).push(s) })
    })
    var works = d3.keys(workShows).filter(function(w){ return workShows[w].length > 1 })
      .map(function(w){ return {type: 'work', id: w, work: data.works[w], shows: workShows[w], n: workShows[w].length} })
    var curators = d3.keys(curShows).filter(function(c){ return curShows[c].length > 1 })
      .map(function(c){ return {type: 'curator', id: c, shows: curShows[c], n: curShows[c].length} })

    var linked = {}
    works.concat(curators).forEach(function(d){ d.shows.forEach(function(s){ linked[s.id] = 1 }) })
    var showNodes = shows.filter(function(s){ return linked[s.id] }).map(function(s){
      return {type: 'show', id: s.id, s: s, yf: s.yf, n: 0, works: [], curators: []}
    })
    var showById = {}
    showNodes.forEach(function(d){ showById[d.id] = d })
    works.forEach(function(w){ w.shows = w.shows.map(function(s){ var n = showById[s.id]; n.works.push(w); return n }) })
    curators.forEach(function(c){ c.shows = c.shows.map(function(s){ var n = showById[s.id]; n.curators.push(c); return n }) })

    // frozen layout
    var W = Math.max(760, Math.min(1000, sel.node().getBoundingClientRect().width || 1000))
    var mL = 18, mR = 18
    var nWorks = works.length
    var bands = {
      cur: [42, 150],
      show: [250, 330],
      work: [410, 410 + Math.max(180, Math.min(420, nWorks*2.2))],
    }
    var H = bands.work[1] + 70

    var x = d3.scaleLinear()
      .domain([1929, 1989, 2004, 2027])
      .range([mL + 10, mL + (W - mL - mR)*.24, mL + (W - mL - mR)*.4, W - mR - 6])

    showNodes.forEach(function(d, i){
      d.r = 5
      d.tx = x(d.yf); d.ty = (bands.show[0] + bands.show[1])/2
      d.x = d.tx; d.y = d.ty + (i % 5 - 2)*6
    })
    var sim = d3.forceSimulation(showNodes)
      .force('x', d3.forceX(function(d){ return d.tx }).strength(1))
      .force('y', d3.forceY(function(d){ return d.ty }).strength(.05))
      .force('c', d3.forceCollide(function(d){ return d.r + 7 }))
      .stop()
    for (var i = 0; i < 300; i++) sim.tick()
    showNodes.forEach(function(d){ d.fx = d.x; d.fy = d.y })

    var maxCur = d3.max(curators, function(d){ return d.n }) || 2
    curators.forEach(function(d, i){
      d.r = 2 + Math.sqrt(d.n)*1.3
      d.tx = d3.mean(d.shows, function(s){ return s.x })
      d.ty = bands.cur[1] - (bands.cur[1] - bands.cur[0])*(maxCur == 2 ? .5 : (d.n - 2)/(maxCur - 2))
      d.x = d.tx + (i % 3 - 1)*4; d.y = d.ty + (i % 4)*5
    })
    var maxW = d3.max(works, function(d){ return d.n }) || 2
    works.forEach(function(d, i){
      d.r = 1.6 + (d.n - 1)*1.4
      d.tx = d3.mean(d.shows, function(s){ return s.x })
      d.ty = bands.work[0] + (bands.work[1] - bands.work[0])*(maxW == 2 ? .3 : (d.n - 2)/(maxW - 2))
      d.x = d.tx + (i % 7 - 3)*3; d.y = d.ty + (i % 5)*4
    })
    var others = curators.concat(works)
    var sim2 = d3.forceSimulation(others.concat(showNodes))
      .force('x', d3.forceX(function(d){ return d.tx }).strength(function(d){ return d.type == 'show' ? 0 : .25 }))
      .force('y', d3.forceY(function(d){ return d.ty }).strength(function(d){ return d.type == 'show' ? 0 : .12 }))
      .force('c', d3.forceCollide(function(d){ return d.r + (d.type == 'work' ? 2.2 : 6) }).iterations(2))
      .stop()
    for (var i = 0; i < 400; i++) sim2.tick()
    others.forEach(function(d){
      d.x = Math.max(mL + d.r, Math.min(W - mR - d.r, d.x))
      if (d.type == 'work') d.y = Math.max(bands.show[1] + 30, d.y)
      if (d.type == 'curator') d.y = Math.min(bands.show[0] - 40, Math.max(28, d.y))
    })
    var nodes = showNodes.concat(curators, works)

    // arcs
    var links = []
    curators.forEach(function(c){ c.shows.forEach(function(s){ links.push({a: c, b: s, fd: s.id == FD}) }) })
    works.forEach(function(w){ w.shows.forEach(function(s){ links.push({a: s, b: w, fd: s.id == FD}) }) })
    links.forEach(function(l, i){
      var dx = l.b.x - l.a.x, dy = l.b.y - l.a.y
      var dist = Math.sqrt(dx*dx + dy*dy) || 1
      var rad = dist*(.75 + (i % 5)*.12)
      l.path = 'M' + l.a.x.toFixed(1) + ',' + l.a.y.toFixed(1) +
        'A' + rad.toFixed(1) + ',' + rad.toFixed(1) + ' 0 0 ' + (dx > 0 ? 1 : 0) + ' ' +
        l.b.x.toFixed(1) + ',' + l.b.y.toFixed(1)
    })

    var bandLabels = [
      {x: mL, y: bands.cur[0] - 22, text: 'curators of 2+ shows'},
      {x: mL, y: bands.show[0] - 14, text: 'shows'},
      {x: mL, y: bands.show[1] + 40, text: 'works in 2+ shows'},
    ]

    // labels: greedy placement against nodes, labels and the frame
    nodes.forEach(function(d){
      if (d.type == 'show'){
        d.label = shortTitle(d.s.show.title, 30) + ' ’' + String(Math.floor(d.yf)).slice(2)
        d.size = 12; d.prio = 1000 + (d.s.show.fit == 'core' ? 500 : 0) + d.works.length + d.curators.length*3
      } else if (d.type == 'curator'){
        d.label = d.id; d.size = 11; d.prio = 2000 + d.n
      } else {
        d.label = shortTitle(d.work.title || '', 26); d.size = 11; d.prio = d.n*10
      }
      var tb = textBox(d.label, d.type == 'show' ? 'show' : '')
      d.lw = tb.w; d.lh = tb.h + .5; d.asc = tb.a
    })
    var boxes = nodes.map(function(d){ return {x0: d.x - d.r - 1, x1: d.x + d.r + 1, y0: d.y - d.r - 1, y1: d.y + d.r + 1} })
    function free(b){
      if (b.x0 < 2 || b.x1 > W - 2 || b.y0 < 4 || b.y1 > H - 34) return false
      for (var i = 0; i < boxes.length; i++){
        var o = boxes[i]
        if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) return false
      }
      return true
    }
    bandLabels.forEach(function(b){
      var tb = textBox(b.text, 'band')
      boxes.push({x0: b.x - 2, x1: b.x + tb.w*1.15 + 2, y0: b.y - tb.a, y1: b.y - tb.a + tb.h})
    })
    var used = {}
    var order = nodes.slice().sort(function(a, b){ return b.prio - a.prio })
    order.forEach(function(d){
      if (d.type == 'work' && d.n < 3 && state.mode == 'all') return
      if (used[d.label]) return
      var g = d.r + 3, w = d.lw, h = d.lh, cands = []
      ;[0, 4, 9, 15].forEach(function(o){
        cands.push(
          [d.x + g + o, d.y - h/2, 'start'],
          [d.x - g - o - w, d.y - h/2, 'end'],
          [d.x - w/2, d.y - g - o - h, 'middle'],
          [d.x - w/2, d.y + g + o, 'middle'],
          [d.x + g*.7 + o, d.y - g*.7 - h - o*.3, 'start'],
          [d.x + g*.7 + o, d.y + g*.7 + o*.3, 'start'],
          [d.x - g*.7 - o - w, d.y - g*.7 - h - o*.3, 'end'],
          [d.x - g*.7 - o - w, d.y + g*.7 + o*.3, 'end']
        )
      })
      for (var i = 0; i < cands.length; i++){
        var c = cands[i], b = {x0: c[0] - 1, x1: c[0] + w + 1, y0: c[1], y1: c[1] + h}
        if (free(b)){
          boxes.push(b); used[d.label] = 1
          d.lx = c[0]; d.ly = c[1] + d.asc
          return
        }
      }
    })

    // draw
    scroll.html('')
    var svg = scroll.append('svg').at({width: W, height: H})
    var defs = svg.append('defs')
    var fp = defs.append('filter#lombardi-pencil').at({x: '-5%', y: '-5%', width: '110%', height: '110%'})
    fp.append('feTurbulence').at({type: 'fractalNoise', baseFrequency: .9, numOctaves: 2, seed: 3, result: 'n'})
    fp.append('feDisplacementMap').at({in: 'SourceGraphic', in2: 'n', scale: 1.4})
    var fg = defs.append('filter#lombardi-grain').at({x: 0, y: 0, width: '100%', height: '100%'})
    fg.append('feTurbulence').at({type: 'fractalNoise', baseFrequency: .75, numOctaves: 3, seed: 7})
    fg.append('feColorMatrix').at({type: 'matrix', values: '0 0 0 0 .45  0 0 0 0 .40  0 0 0 0 .32  0 0 0 .22 0'})

    svg.append('rect.paper').at({width: W, height: H})
    svg.append('rect.grain').at({width: W, height: H, filter: 'url(#lombardi-grain)'})

    svg.appendMany('text.band', bandLabels).at({x: function(d){ return d.x }, y: function(d){ return d.y }})
      .text(function(d){ return d.text })

    var axis = svg.append('g.axis').translate([0, H - 22])
    axis.append('line').at({x1: mL, x2: W - mR, filter: 'url(#lombardi-pencil)'})
    var ticks = [1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2005, 2010, 2015, 2020, 2025]
    axis.appendMany('g', ticks).translate(function(d){ return [x(d), 0] })
      .call(function(g){
        g.append('line').at({y1: -3, y2: 3})
        g.append('text').at({y: 16, textAnchor: 'middle'}).text(function(d){ return d })
      })

    var arcSel = svg.append('g').at({filter: 'url(#lombardi-pencil)'})
      .appendMany('path.arc', links)
      .at({d: function(d){ return d.path }})
      .classed('fd', function(d){ return d.fd })

    var nodeSel = svg.appendMany('g.node', nodes)
      .translate(function(d){ return [d.x, d.y] })
      .attr('class', function(d){
        var fdw = d.type == 'work' && d.shows.some(function(s){ return s.id == FD })
        return 'node ' + d.type + (d.id == FD && d.type == 'show' ? ' fd' : '') + (fdw ? ' fdw' : '')
      })
    nodeSel.append('circle').at({r: function(d){ return d.r }})
    nodeSel.filter(function(d){ return d.type == 'show' && d.s.show.fit == 'core' })
      .append('circle.dot').at({r: 1.8})

    var lblSel = svg.append('g.lbl').appendMany('text', nodes.filter(function(d){ return d.lx != null }))
      .at({x: function(d){ return d.lx }, y: function(d){ return d.ly }})
      .attr('class', function(d){ return d.type + (d.type == 'show' && d.id == FD ? ' fd' : '') })
      .text(function(d){ return d.label })

    function neighbors(d){
      var set = {}
      set[d.type + d.id] = 1
      links.forEach(function(l){
        if (l.a == d || l.b == d){ set[l.a.type + l.a.id] = 1; set[l.b.type + l.b.id] = 1 }
      })
      return set
    }

    nodeSel
      .on('mouseover', function(d){
        var nb = neighbors(d)
        root.classed('hovering', true)
        arcSel.classed('hl', function(l){ return l.a == d || l.b == d })
        nodeSel.classed('hl', function(n){ return nb[n.type + n.id] })
        lblSel.classed('hl', function(n){ return nb[n.type + n.id] })
        tt.classed('tooltip-hidden', false).html(ttHtml(d))
      })
      .on('mousemove', function(){
        var e = d3.event, ttw = tt.node().offsetWidth
        var left = e.pageX + 14
        if (left + ttw > window.innerWidth + window.pageXOffset - 8) left = e.pageX - ttw - 14
        tt.st({left: left, top: e.pageY + 12})
      })
      .on('mouseout', function(){
        root.classed('hovering', false)
        arcSel.classed('hl', false); nodeSel.classed('hl', false); lblSel.classed('hl', false)
        tt.classed('tooltip-hidden', true)
      })
      .on('click', function(d){
        var url = d.type == 'show' ? d.s.show.url : d.type == 'work' ? d.work.url : null
        if (url) window.open(url, '_blank', 'noopener')
      })
  }

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] }) }
  function showLine(s){ return esc(shortTitle(s.s.show.title, 40)) + ' (' + Math.floor(s.yf) + ')' }

  function ttHtml(d){
    if (d.type == 'show'){
      var sh = d.s.show
      return '<div class="tt-h">' + esc(sh.title) + '</div>' +
        '<div class="tt-line">' + esc(sh.start ? sh.start.slice(0, 10) : sh.year) + (sh.venue && sh.venue != 'MoMA' ? ' · ' + esc(sh.venue) : '') + '</div>' +
        (d.s.curators.length ? '<div class="tt-line">' + esc(d.s.curators.join(', ')) + '</div>' : '') +
        '<div class="tt-line">' + d.works.length + ' repeat work' + (d.works.length == 1 ? '' : 's') + ' of ' + d.s.work_ids.length + ' known</div>' +
        '<div class="tt-note">' + esc(sh.list_source || 'no work list') + (sh.list_complete ? '' : ' · list partial') + '</div>'
    }
    if (d.type == 'curator'){
      return '<div class="tt-h">' + esc(d.id) + '</div>' +
        '<div class="tt-line">' + d.n + ' shows</div>' +
        d.shows.slice().sort(function(a, b){ return a.yf - b.yf })
          .map(function(s){ return '<div class="tt-note">' + showLine(s) + '</div>' }).join('')
    }
    var w = d.work
    return '<div class="tt-h">' + esc(w.title) + '</div>' +
      '<div class="tt-line">' + esc(w.artist_display) + (w.year_made ? ', ' + w.year_made : '') + '</div>' +
      '<div class="tt-line">in ' + d.n + ' shows</div>' +
      d.shows.slice().sort(function(a, b){ return a.yf - b.yf })
        .map(function(s){ return '<div class="tt-note">' + showLine(s) + '</div>' }).join('')
  }

  var fontReady = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('12px "Architects Daughter"'), new Promise(function(r){ setTimeout(r, 1500) })])
    : Promise.resolve()
  fontReady.then(render, render)
}
