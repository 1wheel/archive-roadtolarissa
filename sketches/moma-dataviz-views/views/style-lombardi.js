// style-lombardi: after Mark Lombardi's Narrative Structures (MoMA owns his BNL drawing, 1998).
// Lombardi drew people and institutions as circled names on a rough time line, with pencil
// arcs for relationships, arrows for the direction of a transfer, broken lines for links he
// could not confirm and red for the key transaction. Here the institutions are Paola Antonelli's
// shows (2001-2026) plus the other shows her works passed through. Above the line: every work
// from Design and the Elastic Mind (2008) or Full Disclosure (2026) that MoMA showed more than
// once, one arc per hop. Below: Antonelli and her co-curators, one arc per show. Red: the
// accession of the Elastic Mind gifts in 2008. Layout and labels are computed once and frozen.
window.views = window.views || {}

window.views['style-lombardi'] = function(sel, data){
  var EM = '58', FD = '5926', ANT = 'Paola Antonelli'
  var FONT = '"Architects Daughter", "Bradley Hand", "Segoe Print", cursive'
  var fixName = {'Patricia Juncosa-Vecchierini': 'Patricia Juncosa Vecchierini'}
  var notPeople = {'Research Assistant': 1}

  var root = sel.append('div.v-lombardi')
  root.append('div.lb-credit')
    .text('after Mark Lombardi, BNL, Reagan, Bush, Thatcher, and the Arming of Iraq, c. 1979–90 (4th version), 1998')
  var scroll = root.append('div.scroll')
  var tt = d3.select('body').selectAppend('div.tooltip.lombardi-tt.tooltip-hidden')

  var shows = data.shows || [], works = data.works || {}
  var showById = {}
  shows.forEach(function(s){ showById[String(s.id)] = s })
  if (!showById[EM] || !showById[FD]) return

  function yf(s){
    var m = String(s.start || '').match(/^(\d{4})-(\d\d)(?:-(\d\d))?/)
    if (m) return +m[1] + (m[2] - 1)/12 + ((+m[3] || 15) - 1)/365
    return s.year ? +s.year + .5 : null
  }
  function curs(s){
    return (s.curators || []).filter(function(c){ return !notPeople[c] }).map(function(c){ return fixName[c] || c })
  }
  function shortTitle(s){
    var t = String(s.title || s.id).replace(/\s*\(.*?\)\s*/g, ' ').trim()
    var g = t.match(/^(\d{3}):\s*(.*)$/)
    if (g) t = g[2]
    t = t.split(/: | — /)[0].trim()
    if (s.id == 'seoul2015') t = 'Hyundai Card, Seoul'
    if (t.length > 24) t = t.slice(0, 23).trim() + '…'
    return t
  }
  function yy(y){ return '’' + String(Math.floor(y)).slice(2) }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] }) }

  // ---- data: the works that travel, the shows they pass through, the people
  var chains = []
  d3.keys(works).forEach(function(id){
    var w = works[id]
    var ok = function(s){ return showById[s] && yf(showById[s]) != null }
    var conf = (w.shows || []).map(String).filter(ok)
    var cand = (w.candidate_shows || []).map(String).filter(function(s){ return ok(s) && conf.indexOf(s) < 0 })
    var all = conf.concat(cand)
    if (conf.length < 2 || (conf.indexOf(EM) < 0 && conf.indexOf(FD) < 0)) return
    var stops = all.map(function(s){ return {id: s, cand: cand.indexOf(s) >= 0, t: yf(showById[s])} })
      .sort(function(a, b){ return a.t - b.t })
    chains.push({id: id, w: w, stops: stops, em: conf.indexOf(EM) >= 0, fd: conf.indexOf(FD) >= 0,
      acq: +w.year_acquired || null})
  })

  var antShows = shows.filter(function(s){ return curs(s).indexOf(ANT) >= 0 && yf(s) != null })
  var nodeIds = {}
  antShows.forEach(function(s){ nodeIds[s.id] = 1 })
  chains.forEach(function(c){ c.stops.forEach(function(p){ nodeIds[p.id] = 1 }) })
  var nodes = d3.keys(nodeIds).map(function(id){
    var s = showById[id]
    return {id: id, s: s, t: yf(s), ant: curs(s).indexOf(ANT) >= 0, n: (s.work_ids || []).length, arcs: 0}
  }).sort(function(a, b){ return a.t - b.t })
  var nodeById = {}
  nodes.forEach(function(d){ nodeById[d.id] = d })

  var people = {}
  antShows.forEach(function(s){
    curs(s).forEach(function(c){ (people[c] = people[c] || {id: c, shows: []}).shows.push(nodeById[s.id]) })
  })
  var ant = people[ANT]
  var cos = d3.values(people).filter(function(p){ return p.id != ANT })

  var ctx = document.createElement('canvas').getContext('2d')
  function tw(str, size){ ctx.font = size + 'px ' + FONT; return ctx.measureText(str).width }

  function render(){
    var W = Math.max(1040, Math.min(1180, sel.node().getBoundingClientRect().width || 1000))
    var xL = 40, xR = W - 270
    var ROWS = 11, Y0 = 280, H = Y0 + 27 + ROWS*15 + 290
    // Lombardi's time line is elastic: the crowded Antonelli decade 2007-16 gets half the sheet
    var x = d3.scaleLinear().domain([2000.8, 2007.5, 2016.5, 2026.8]).range([xL, xL + (xR - xL)*.08, xL + (xR - xL)*.68, xR])

    // shows on the line: radius by known works, pushed apart, then frozen
    nodes.forEach(function(d){
      d.hub = d.id == EM || d.id == FD
      d.r = d.hub ? 11 : Math.max(3, Math.min(8, 2.6 + Math.sqrt(d.n)*.45))
      d.x = x(d.t); d.y = Y0; d.arcs = 0
    })
    for (var it = 0; it < 40; it++){
      for (var i = 1; i < nodes.length; i++){
        var a = nodes[i - 1], b = nodes[i], gap = a.r + b.r + 7
        if (b.x - a.x < gap){ var m = (gap - (b.x - a.x))/2; a.x -= m; b.x += m }
      }
      if (it < 30) nodes.forEach(function(d){ d.x += (x(d.t) - d.x)*.05 })
    }
    var shift = Math.max(0, xL - nodes[0].x) - Math.max(0, nodes[nodes.length - 1].x - xR)
    nodes.forEach(function(d){ d.x += shift })

    // work arcs: one per hop, nested when hops share endpoints
    var hops = [], hopGroups = {}
    chains.forEach(function(c){
      for (var i = 1; i < c.stops.length; i++){
        var a = nodeById[c.stops[i - 1].id], b = nodeById[c.stops[i].id]
        var key = a.id + '>' + b.id
        var g = hopGroups[key] = hopGroups[key] || {a: a, b: b, list: []}
        var h = {chain: c, a: a, b: b, cand: c.stops[i - 1].cand || c.stops[i].cand, k: g.list.length}
        g.list.push(h); hops.push(h)
        a.arcs++; b.arcs++
      }
    })
    hops.forEach(function(h){
      var ax = h.a.x, bx = h.b.x, dx = Math.max(4, bx - ax)
      var s = Math.min(Math.min(dx*.42, Y0 - 60) + h.k*2.4, Y0 - 30)
      var R = (dx*dx/4 + s*s)/(2*s)
      var ay = Y0 - h.a.r, by = Y0 - h.b.r
      h.path = 'M' + ax.toFixed(1) + ',' + ay.toFixed(1) + 'A' + R.toFixed(1) + ',' + R.toFixed(1) +
        ' 0 ' + (s > dx/2 ? 1 : 0) + ' 1 ' + bx.toFixed(1) + ',' + by.toFixed(1)
      h.apex = [(ax + bx)/2, Y0 - s]
    })

    // collision boxes for everything that carries text or a mark
    var boxes = []
    function hit(b){
      if (b.x0 < 4 || b.x1 > W - 4 || b.y0 < 4 || b.y1 > H - 4) return true
      for (var i = 0; i < boxes.length; i++){
        var o = boxes[i]
        if (b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0) return true
      }
      return false
    }
    nodes.forEach(function(d){ boxes.push({x0: d.x - d.r - 1, x1: d.x + d.r + 1, y0: d.y - d.r - 1, y1: d.y + d.r + 1}) })

    // Full Disclosure's fan: each travelled work it shows, in order of first MoMA showing
    var fdNode = nodeById[FD], emNode = nodeById[EM]
    var fan = chains.filter(function(c){ return c.fd })
      .sort(function(a, b){ return a.stops[0].t - b.stops[0].t || (a.w.title < b.w.title ? -1 : 1) })
    var fanX = Math.max(fdNode.x + 60, xR + 40), fanStep = 15
    // the fan rises from the hub so the time line below stays clear for show names
    var fanY0 = Math.max(20, Y0 - 14 - (fan.length - 1)*fanStep)
    // names in one column, year of first MoMA showing in a second, and a brace on the
    // works that came out of Elastic Mind
    fan.forEach(function(c, i){
      var t = String(c.w.title || '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/ from the .*/i, '').replace(/:.*$/, '').trim()
      if (t.length > 26) t = t.slice(0, 25).trim() + '…'
      c.fanLabel = t
      c.fanSince = yy(c.stops[0].t)
      c.fromEM = c.stops[0].id == EM
      c.fx = fanX; c.fy = fanY0 + i*fanStep
    })
    var fanNameW = d3.max(fan, function(c){ return tw(c.fanLabel, 11) }) || 0
    var fanYearX = fanX + fanNameW + 10 + tw('’08', 11)
    fan.forEach(function(c){
      boxes.push({x0: c.fx - 2, x1: fanYearX + 2, y0: c.fy - 10, y1: c.fy + 3})
    })
    var fanHead = fan.length ? {x: fanYearX, y: fan[0].fy - 17, txt: 'first shown'} : null
    if (fanHead) boxes.push({x0: fanHead.x - tw(fanHead.txt, 10) - 2, x1: fanHead.x + 2, y0: fanHead.y - 10, y1: fanHead.y + 3})
    var emFan = fan.filter(function(c){ return c.fromEM })
    var brace = null
    if (emFan.length > 1){
      brace = {x: fanYearX + 6, y0: emFan[0].fy - 9, y1: emFan[emFan.length - 1].fy + 2,
        txt: emFan.length + ' of ' + fan.length + ' from Elastic Mind'}
      brace.tw = tw(brace.txt, 10)
      if (brace.tw > brace.y1 - brace.y0 + 10 || brace.x + 16 > W - 4) brace = null
      else boxes.push({x0: brace.x - 1, x1: brace.x + 16, y0: brace.y0, y1: brace.y1})
    }

    // show labels: rows under then over the line, a leader tick when lifted off the first row
    nodes.forEach(function(d){
      d.label = (d.hub ? String(d.s.title).split(':')[0] : shortTitle(d.s)) + ' ' + yy(d.t)
      d.size = d.hub ? 14 : 11
      d.lw = tw(d.label, d.size)
      d.prio = (d.hub ? 1e4 : 0) + d.arcs*10 + (d.ant ? 30 : 0)
    })
    // labels hang off plumb lines, written to the right; placed right to left so they
    // step down leftwards in a staircase and no plumb line crosses a name
    // Elastic Mind's name is lettered over its own sheaf of arcs, where nothing hangs below
    nodes.filter(function(d){ return d.id == EM }).forEach(function(d){
      var b = {x0: d.x - d.lw/2 - 2, x1: d.x + d.lw/2 + 2, y0: Y0 - d.r - 22, y1: Y0 - d.r - 4}
      if (hit(b)) return
      boxes.push(b)
      d.lx = d.x - d.lw/2; d.ly = Y0 - d.r - 8; d.lead = null; d.placed = 1
    })
    // only Antonelli's shows are named; the others she borrowed through are dotted, named on hover
    nodes.filter(function(d){ return d.ant && !d.placed }).sort(function(a, b){ return b.x - a.x }).forEach(function(d){
      var cands = []
      for (var k = 0; k < ROWS; k++) cands.push({x0: d.x - 2, y: Y0 + 27 + k*15 + (d.hub ? 3 : 0), k: k})
      for (var k = 0; k < ROWS; k++) cands.push({x0: d.x - d.lw + 2, y: Y0 + 27 + k*15 + (d.hub ? 3 : 0), k: k})
      for (var i = 0; i < cands.length; i++){
        var c = cands[i], b = {x0: c.x0 - 2, x1: c.x0 + d.lw + 2, y0: c.y - d.size + (d.hub ? -2 : 1), y1: c.y + 4}
        var lead = [d.x, d.y + d.r + 2, b.y0 + 1]
        var lb = {x0: d.x - 1, x1: d.x + 1, y0: lead[1] + 1, y1: b.y0}
        if (hit(b) || (lb.y1 > lb.y0 && hit(lb))) continue
        boxes.push(b, lb)
        d.lx = c.x0; d.ly = c.y; d.lead = lead
        return
      }
    })

    // red: the 2008 accession of the Elastic Mind works that kept travelling
    var emAcq = chains.filter(function(c){ return c.em && c.acq == 2008 })
    var emAcqAll = d3.values(works).filter(function(w){
      return (w.shows || []).map(String).indexOf(EM) >= 0 && +w.year_acquired == 2008 })
    var acqLabel = emAcqAll.length + ' Elastic Mind works accessioned 2008'
    var acqLabel2 = emAcq.length + ' shown again'
    var acqW = Math.max(tw(acqLabel, 11), tw(acqLabel2, 11)), acq = null
    var acqC = []
    for (var dy = 60; dy <= 200; dy += 15) for (var dx = -160; dx <= 160; dx += 20) acqC.push([dx, dy])
    acqC.sort(function(a, b){ return (a[0]*a[0] + a[1]*a[1]*.5) - (b[0]*b[0] + b[1]*b[1]*.5) })
    acqC.some(function(o){
      var a = {x: emNode.x + o[0], y: Y0 + o[1], r: 5}
      var b = {x0: a.x - 7, x1: a.x + a.r + 5 + acqW + 3, y0: a.y - 9, y1: a.y + 20}
      if (hit(b)) return false
      boxes.push(b); acq = a; return true
    })

    // people below: co-curators on tiers, Antonelli at the bottom with every show fanned to her
    ant.r = 8
    ant.x = d3.mean(ant.shows, function(s){ return s.x }); ant.y = H - 70
    ant.lw = tw(ANT, 15)
    boxes.push({x0: ant.x - 10, x1: ant.x + 10, y0: ant.y - 10, y1: ant.y + 10})
    boxes.push({x0: ant.x - ant.lw/2 - 3, x1: ant.x + ant.lw/2 + 3, y0: ant.y + 12, y1: ant.y + 30})
    var pTop = Y0 + 27 + ROWS*15 + 25
    cos.forEach(function(p){
      p.n = p.shows.length
      p.tx = d3.mean(p.shows, function(s){ return s.x })
      p.r = 2.2 + Math.sqrt(p.n)*1.1
      p.lw = tw(p.id, 11)
    })
    cos.sort(function(a, b){ return b.n - a.n || a.tx - b.tx })
    cos.forEach(function(p){
      var tiers = [0, 32, 64, 96, 128].map(function(t){ return pTop + t })
      var dxs = [0, 20, -20, 40, -40, 70, -70, 110, -110, 160, -160]
      for (var j = 0; j < dxs.length; j++){
        for (var i = 0; i < tiers.length; i++){
          var px = p.tx + dxs[j], py = tiers[i]
          var right = px + p.r + 4 + p.lw < W - 8
          var lx = right ? px + p.r + 4 : px - p.r - 4 - p.lw
          var nb = {x0: px - p.r - 2, x1: px + p.r + 2, y0: py - p.r - 2, y1: py + p.r + 2}
          var lb = {x0: lx - 2, x1: lx + p.lw + 2, y0: py - 9, y1: py + 5}
          if (!hit(nb) && !hit(lb)){
            boxes.push(nb, lb)
            p.x = px; p.y = py; p.lx = lx; p.ly = py + 4
            return
          }
        }
      }
    })

    var plinks = []
    d3.values(people).filter(function(p){ return p.x != null }).forEach(function(p){
      p.shows.forEach(function(s){
        var dx = s.x - p.x, dy = s.y + s.r - p.y, dist = Math.sqrt(dx*dx + dy*dy) || 1
        var R = dist*(p == ant ? 1.15 : 1.6)
        plinks.push({p: p, s: s, ant: p == ant,
          path: 'M' + p.x.toFixed(1) + ',' + p.y.toFixed(1) + 'A' + R.toFixed(1) + ',' + R.toFixed(1) +
            ' 0 0 ' + (dx > 0 ? 0 : 1) + ' ' + s.x.toFixed(1) + ',' + (s.y + s.r).toFixed(1)})
      })
    })

    // figures written at the crest of a sheaf of 4+ arcs
    var counts = d3.values(hopGroups).filter(function(g){ return g.list.length >= 4 }).map(function(g){
      var top = g.list[g.list.length - 1], txt = String(g.list.length)
      return {x: top.apex[0], y: top.apex[1] - 5, txt: txt, w: tw(txt, 11)}
    }).filter(function(c){
      var b = {x0: c.x - c.w/2 - 2, x1: c.x + c.w/2 + 2, y0: c.y - 10, y1: c.y + 2}
      if (hit(b)) return false
      boxes.push(b); return true
    })

    // ---- draw
    scroll.html('')
    var svg = scroll.append('svg').at({width: W, height: H})
    var defs = svg.append('defs')
    var fp = defs.append('filter#lombardi-pencil').at({x: '-5%', y: '-5%', width: '110%', height: '110%'})
    fp.append('feTurbulence').at({type: 'fractalNoise', baseFrequency: .8, numOctaves: 2, seed: 4, result: 'n'})
    fp.append('feDisplacementMap').at({in: 'SourceGraphic', in2: 'n', scale: 1.3})
    var fg = defs.append('filter#lombardi-grain').at({x: 0, y: 0, width: '100%', height: '100%'})
    fg.append('feTurbulence').at({type: 'fractalNoise', baseFrequency: .7, numOctaves: 3, seed: 9})
    fg.append('feColorMatrix').at({type: 'matrix', values: '0 0 0 0 .42  0 0 0 0 .40  0 0 0 0 .36  0 0 0 .16 0'})
    ;[['lb-arrow', '#2b2a28'], ['lb-arrow-red', '#b3261e']].forEach(function(m){
      defs.append('marker').at({id: m[0], viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto', markerUnits: 'userSpaceOnUse'})
        .append('path').at({d: 'M1,1.5L9,5L1,8.5', fill: 'none', stroke: m[1], strokeWidth: 1.1})
    })

    svg.append('rect.paper').at({width: W, height: H})
    svg.append('rect.grain').at({width: W, height: H, filter: 'url(#lombardi-grain)'})

    var pencil = svg.append('g').at({filter: 'url(#lombardi-pencil)'})
    var pSel = pencil.append('g').appendMany('path.plink', plinks)
      .at({d: function(d){ return d.path }})
      .classed('ant', function(d){ return d.ant })
    var hSel = pencil.append('g').appendMany('path.hop', hops)
      .at({d: function(d){ return d.path }, 'marker-end': 'url(#lb-arrow)'})
      .classed('cand', function(d){ return d.cand })
    var fanSel = pencil.append('g').appendMany('path.spoke', fan)
      .at({d: function(c){ return 'M' + (fdNode.x + fdNode.r + 1) + ',' + Y0 + 'L' + (c.fx - 5) + ',' + (c.fy - 3.5) }})
    if (acq) pencil.append('path.acq').at({
      d: 'M' + (emNode.x + emNode.r*.6) + ',' + (Y0 + emNode.r*.8) + 'Q' + (emNode.x + 8) + ',' + acq.y + ' ' + (acq.x - acq.r - 2) + ',' + acq.y,
      'marker-end': 'url(#lb-arrow-red)'})

    var nSel = svg.append('g').appendMany('g.show', nodes)
      .translate(function(d){ return [d.x, d.y] })
      .classed('ant', function(d){ return d.ant })
      .classed('hub', function(d){ return d.hub })
    nSel.append('circle').at({r: function(d){ return d.r }})
    nSel.filter(function(d){ return d.hub }).append('circle.inner').at({r: function(d){ return d.r - 3.5 }})

    if (acq){
      svg.append('circle.acqnode').at({cx: acq.x, cy: acq.y, r: acq.r})
      var acqT = svg.append('text.acqlbl').at({x: acq.x + acq.r + 5, y: acq.y + 4})
      acqT.append('tspan').text(acqLabel)
      acqT.append('tspan.sub').at({x: acq.x + acq.r + 5, dy: 14}).text(acqLabel2)
    }

    var ppl = d3.values(people).filter(function(p){ return p.x != null })
    var peSel = svg.append('g').appendMany('g.person', ppl)
      .translate(function(p){ return [p.x, p.y] })
      .classed('ant', function(p){ return p == ant })
    peSel.append('circle').at({r: function(p){ return p.r }})

    var lbl = svg.append('g.lbl')
    lbl.appendMany('path.lead', nodes.filter(function(d){ return d.lead }))
      .at({d: function(d){ return 'M' + d.lead[0] + ',' + d.lead[1] + 'L' + d.lead[0] + ',' + d.lead[2] }})
    var slSel = lbl.appendMany('text.slbl', nodes.filter(function(d){ return d.lx != null }))
      .at({x: function(d){ return d.lx }, y: function(d){ return d.ly }})
      .classed('hub', function(d){ return d.hub })
      .classed('other', function(d){ return !d.ant })
      .text(function(d){ return d.label })
    var plSel = lbl.appendMany('text.plbl', cos.filter(function(p){ return p.lx != null }))
      .at({x: function(p){ return p.lx }, y: function(p){ return p.ly }})
      .text(function(p){ return p.id })
    var alSel = lbl.append('text.antlbl').at({x: ant.x, y: ant.y + 26, textAnchor: 'middle'}).text(ANT)
    var flSel = lbl.appendMany('text.flbl', fan)
      .at({x: function(c){ return c.fx }, y: function(c){ return c.fy }})
    flSel.append('tspan').text(function(c){ return c.fanLabel })
    flSel.append('tspan.since').at({x: fanYearX, textAnchor: 'end'}).text(function(c){ return c.fanSince })
    if (fanHead) lbl.append('text.fanhead').at({x: fanHead.x, y: fanHead.y, textAnchor: 'end'}).text(fanHead.txt)
    if (brace){
      var bx = brace.x, bm = (brace.y0 + brace.y1)/2
      pencil.append('path.brace').at({d: 'M' + bx + ',' + brace.y0 + 'Q' + (bx + 4) + ',' + brace.y0 + ' ' + (bx + 4) + ',' + (brace.y0 + 6) +
        'L' + (bx + 4) + ',' + (bm - 4) + 'Q' + (bx + 4) + ',' + bm + ' ' + (bx + 7) + ',' + bm +
        'Q' + (bx + 4) + ',' + bm + ' ' + (bx + 4) + ',' + (bm + 4) + 'L' + (bx + 4) + ',' + (brace.y1 - 6) +
        'Q' + (bx + 4) + ',' + brace.y1 + ' ' + bx + ',' + brace.y1})
      lbl.append('text.bracelbl').at({transform: 'translate(' + (bx + 15) + ',' + bm + ') rotate(90)', textAnchor: 'middle'}).text(brace.txt)
    }
    lbl.appendMany('text.count', counts).at({x: function(c){ return c.x }, y: function(c){ return c.y }, textAnchor: 'middle'})
      .text(function(c){ return c.txt })

    // Lombardi's title, lettered into the lower corner of the sheet
    var t1 = 'Paola Antonelli, Design and the Elastic Mind,', t2 = 'and Full Disclosure, c. 2001–26 (1st version)'
    var tW = Math.max(tw(t1, 15), tw(t2, 15))
    var leftFree = !hit({x0: 18, x1: 18 + tW, y0: H - 54, y1: H - 10})
    var tg = svg.append('g.title').translate([leftFree ? 18 : W - 18, H - 38])
    tg.append('text').text(t1)
    tg.append('text').at({y: 22}).text(t2)
    if (!leftFree) tg.selectAll('text').at({textAnchor: 'end'})

    // ---- hover
    function focus(t){
      root.classed('hovering', true)
      var on = {}
      hSel.classed('hl', function(h){ var y = t.hop(h); if (y) on[h.a.id] = on[h.b.id] = 1; return y })
      pSel.classed('hl', function(l){ var y = t.plink(l); if (y){ on[l.s.id] = 1; on['p:' + l.p.id] = 1 } return y })
      nSel.classed('hl', function(d){ return on[d.id] })
      slSel.classed('hl', function(d){ return on[d.id] })
      peSel.classed('hl', function(p){ return on['p:' + p.id] })
      plSel.classed('hl', function(p){ return on['p:' + p.id] })
      alSel.classed('hl', on['p:' + ANT])
      flSel.classed('hl', function(c){ return t.chain(c) })
      fanSel.classed('hl', function(c){ return t.chain(c) })
    }
    function unfocus(){
      root.classed('hovering', false)
      svg.selectAll('.hl').classed('hl', false)
      tt.classed('tooltip-hidden', true)
    }
    function move(){
      var e = d3.event, w = tt.node().offsetWidth
      var left = e.pageX + 14
      if (left + w > window.innerWidth + window.pageXOffset - 8) left = e.pageX - w - 14
      tt.st({left: Math.max(4, left), top: e.pageY + 12})
    }
    var no = function(){ return false }
    function chainFocus(c){
      focus({hop: function(h){ return h.chain == c }, plink: no, chain: function(x){ return x == c }})
      var w = c.w
      tt.classed('tooltip-hidden', false).html('<div class="tt-h">' + esc(w.title) + '</div>' +
        '<div class="tt-line">' + esc(w.artist_display) + (w.year_made ? ', ' + w.year_made : '') + '</div>' +
        '<div class="tt-line">' + (c.acq ? 'acquired ' + c.acq : esc(w.credit || 'not in the collection')) + '</div>' +
        c.stops.map(function(p){ return '<div class="tt-note">' + Math.floor(p.t) + ' ' + esc(shortTitle(showById[p.id])) + (p.cand ? ' (inferred)' : '') + '</div>' }).join(''))
    }
    function showFocus(d){
      var has = function(c){ return c.stops.some(function(p){ return p.id == d.id }) }
      focus({hop: function(h){ return h.a == d || h.b == d }, plink: function(l){ return l.s == d }, chain: has})
      var s = d.s, n = chains.filter(has).length
      tt.classed('tooltip-hidden', false).html('<div class="tt-h">' + esc(s.title) + '</div>' +
        '<div class="tt-line">' + esc(String(s.start || s.year || '').slice(0, 10)) + '</div>' +
        (curs(s).length ? '<div class="tt-line">' + esc(curs(s).join(', ')) + '</div>' : '') +
        '<div class="tt-line">' + n + ' travelling work' + (n == 1 ? '' : 's') + '</div>' +
        '<div class="tt-note">' + (d.n || 0) + ' known works' + (s.list_complete ? '' : ', list partial') + '</div>')
    }
    function personFocus(p){
      focus({hop: no, plink: function(l){ return l.p == p }, chain: no})
      tt.classed('tooltip-hidden', false).html('<div class="tt-h">' + esc(p.id) + '</div>' +
        p.shows.slice().sort(function(a, b){ return a.t - b.t }).map(function(s){ return '<div class="tt-note">' + Math.floor(s.t) + ' ' + esc(shortTitle(s.s)) + '</div>' }).join(''))
    }

    hSel.on('mouseover', function(h){ chainFocus(h.chain) }).on('mousemove', move).on('mouseout', unfocus)
    flSel.on('mouseover', chainFocus).on('mousemove', move).on('mouseout', unfocus)
    nSel.on('mouseover', showFocus).on('mousemove', move).on('mouseout', unfocus)
      .on('click', function(d){ if (d.s.url) window.open(d.s.url, '_blank', 'noopener') })
    slSel.on('mouseover', showFocus).on('mousemove', move).on('mouseout', unfocus)
    peSel.on('mouseover', personFocus).on('mousemove', move).on('mouseout', unfocus)
    plSel.on('mouseover', personFocus).on('mousemove', move).on('mouseout', unfocus)
    svg.selectAll('.acqnode, .acqlbl').on('mouseover', function(){
      focus({hop: function(h){ return emAcq.indexOf(h.chain) >= 0 }, plink: no, chain: function(c){ return emAcq.indexOf(c) >= 0 }})
      tt.classed('tooltip-hidden', false).html('<div class="tt-h">Accessioned 2008</div>' +
        '<div class="tt-line">' + emAcqAll.length + ' Elastic Mind works</div>' +
        '<div class="tt-line">' + emAcq.length + ' shown again</div>')
    }).on('mousemove', move).on('mouseout', unfocus)
    alSel.on('mouseover', function(){ personFocus(ant) }).on('mousemove', move).on('mouseout', unfocus)
  }

  var fontReady = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('12px "Architects Daughter"'), new Promise(function(r){ setTimeout(r, 1500) })])
    : Promise.resolve()
  fontReady.then(render, render)
}
