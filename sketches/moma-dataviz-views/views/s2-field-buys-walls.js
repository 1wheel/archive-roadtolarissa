// s2-field-buys-walls: three tiers of unit squares on one year axis (2004–2026, plus an 'earlier' column for Arntz, acq. 1999).
// Top, growing up: one square per work given a prize by a data-vis award or best-of list (IIB, FlowingData, Malofiej, DJA, Sigma,
// SND, Webby, Pulitzer, Visualising Data, Datawrapper, Pudding Cup) in its first listed year; a toggle adds the shortlist-only works in
// light gray. Navy = MoMA owns it.
// Middle, growing down: one square per data-vis work MoMA acquired that year, styled by credit line.
// Bottom, growing down: one square per data-vis piece in a themed MoMA show that year; navy = the 2008 batch.
// Links: each owned wall square back to its acquisition square. Click a year for its pieces as hotlinked thumbnails.
// Data: data/s2-field-buys-walls.json (data/build_s2-field-buys-walls.py).
window.views = window.views || {}
window.views['s2-field-buys-walls'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9aa0a6', LIGHT = '#d4d7da', DARK = '#5f6368', PANEL = '#EAECED'
  var Y0 = 2004, Y1 = 2026, EARLY = 1999
  var fmt = d3.format(',')
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
  var LIST = {'iiba:gold': 'IIB gold', 'iiba:silver': 'IIB silver', 'iiba:bronze': 'IIB bronze', 'iiba:winner': 'IIB winner',
    'iiba:honourable': 'IIB honourable mention', 'iiba:shortlist': 'IIB shortlist', 'fd:pick': 'FlowingData best-of',
    'fd:review': 'FlowingData year in review', 'fd:runner-up': 'FlowingData runner-up', 'fd:honorable': 'FlowingData honorable mention',
    'malofiej:best-of-show print': 'Malofiej Best of Show, print', 'malofiej:best-of-show online': 'Malofiej Best of Show, online',
    'malofiej:best-of-show print+online': 'Malofiej Best of Show, print + online'}
  var STATUS = {debut: 'debut', rerun: 're-run', loan: 'loan', loan_rerun: 'loan, shown before'}
  var short = t => t.replace(/ \((?:Data visualization|New York Times)[^)]*\)?/, '').replace(/^Architecture and Justice from the Million Dollar Blocks.*/, 'Million Dollar Blocks')
    .replace(/^Wohnung und Städtebau.*/, 'Wohnung und Städtebau').replace(/^Printing Black America.*/, 'Printing Black America').replace(/^"Rewiring the Spy".*/, 'Rewiring the Spy')

  var root = sel.append('div.s2f')
  root.append('h3').text('Named by the field, acquired by MoMA, on MoMA’s walls, 2004–2026')
  var ctl = root.append('div.s2f-ctl')
  var totals = root.append('div.s2f-totals')
  var wrap = root.append('div.s2f-chart')
  var drawer = root.append('div.s2f-drawer')
  root.append('div.s2f-source').text('Award years: IIB Awards 2012–19, 2022–24 · FlowingData best-of 2008–25, none for 2012 · Malofiej 2005–21 · Data Journalism Awards 2012–19 · Sigma Awards 2020–26 · SND digital 2011–25 · Webby data-vis 2018–26 · Pulitzer winners and finalists whose citation names graphics, maps, interactives or databases 2007–25 · Visualising Data top 10s 2011–19 · Datawrapper favorites 2023–25 · Pudding Cup 2017–25 · shortlists: Malofiej silver and bronze, IIB, DJA and Sigma shortlists, SND Awards of Excellence, Webby honorees and nominees, Pulitzer finalists, projects Visualising Data only names · loans not itemized for 2013–15, 2019 and 2022')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {short: false, news: true, links: true, open: null}

  fetch('data/s2-field-buys-walls.json?v=1796370000').then(r => r.json()).then(data => {
    Object.assign(LIST, data.lab || {})
    var OWN = {}
    data.owned.forEach(d => { OWN[d.unit] = d; d.walls = [] })
    data.wall.forEach(d => { if (d.owned) OWN[d.unit].walls.push(d) })
    data.owned.forEach(d => d.walls.sort((a, b) => d3.ascending(a.st, b.st)))
    data.field.forEach((d, i) => { d.i = i; d.vis = false })
    var col = y => y < Y0 ? EARLY : y
    var cols = [EARLY].concat(d3.range(Y0, Y1 + 1))
    var stackIdx = (arr, key) => { var n = {}; arr.forEach(d => { var k = key(d); d.k = n[k] || 0; n[k] = d.k + 1 }); return n }

    // fixed order inside a column: acquisitions by credit class, walls 2008 batch first (nearest the links), loans last
    var CLS = {designer: 0, funds: 1, other: 2, none: 3}
    var acq = data.owned.slice().sort((a, b) => col(a.acq) - col(b.acq) || CLS[a.cls] - CLS[b.cls] || b.n - a.n || d3.ascending(a.t, b.t))
    var nAcq = stackIdx(acq, d => col(d.acq))
    var wcat = d => d.owned ? (d.b08 ? 0 : 1) : 2
    var wall = data.wall.slice().sort((a, b) => a.y - b.y || wcat(a) - wcat(b) || d3.ascending(a.st, b.st) || d3.ascending(a.t, b.t))
    var nWall = stackIdx(wall, d => d.y)
    var links = wall.filter(d => d.owned)

    var nPrize = data.field.filter(d => d.prize).length
    var groups = [
      {key: 'short', opts: [[false, 'prize lists (' + fmt(nPrize) + ')'], [true, '+ shortlists (' + fmt(data.field.length) + ')']]},
      {key: 'news', opts: [[true, 'all makers'], [false, 'without newsrooms']]},
      {key: 'links', opts: [[true, 'links']]},
    ]
    var btn = ctl.appendMany('div.s2f-seg', groups)
      .appendMany('button', g => g.opts.map(o => ({key: g.key, val: o[0], label: o[1], single: g.opts.length == 1})))
      .text(d => d.label)
      .on('click', d => { state[d.key] = d.single ? !state[d.key] : d.val; update(true) })

    var G, svg, gHit, gTop, gField, gLow, hit, cur, ov, picked, fsq, flab, asq, wsq, lnk, yearT, lastW = 0, lastTap = null, revealed = false

    function render(){
      var W = Math.min(1000, wrap.node().getBoundingClientRect().width || 1000)
      if (W == lastW) return
      lastW = W
      wrap.html('')
      var g = G = {mobile: W < 600}   // W = chart width; the CSS phone rules start at a 632px viewport (W 600)
      g.pitch = g.mobile ? 5 : 8; g.sq = g.pitch - 1; g.brk = g.mobile ? 3 : 10
      var e0 = g.mobile ? 2*g.pitch : 40
      g.colW = Math.min(40, Math.floor((W - e0 - g.brk)/23))
      g.eW = g.mobile ? e0 : g.colW
      g.per = Math.max(1, Math.min(4, Math.floor((g.colW - (g.mobile ? 0 : 5))/g.pitch)))
      g.perE = Math.max(1, Math.min(g.per, Math.floor((g.eW + 1)/g.pitch)))
      g.cx = c => c == EARLY ? 0 : g.eW + g.brk + (c - Y0)*g.colW
      g.cw = c => c == EARLY ? g.eW : g.colW
      g.perC = c => c == EARLY ? g.perE : g.per
      g.sx = (c, k) => g.cx(c) + Math.max(0, Math.floor((g.cw(c) - (g.perC(c)*g.pitch - 1))/2)) + (k % g.perC(c))*g.pitch
      g.row = (c, k) => Math.floor(k/g.perC(c))
      g.width = g.cx(Y1) + g.colW
      g.mid = c => g.cx(c) + g.cw(c)/2

      svg = wrap.append('svg').at({width: g.width, height: 400}).classed('s2f-svg', true)
      gHit = svg.append('g')
      gTop = svg.append('g')
      gField = svg.append('g')
      gLow = svg.append('g')

      // ---- top: field tier name + legend, then one thin bar per list over the years it ran
      var y = legendRow(gTop, 0, 0, g.width, 'Named by the field', [
        {lab: 'on a prize list', fill: GRAY}, {lab: 'shortlists', fill: LIGHT}, {lab: 'MoMA owns', fill: NAVY}])
      y += g.mobile ? 4 : 6
      var LR = g.mobile ? 14 : 15
      data.lists.forEach((l, i) => {
        var runs = [], yy = l.years
        yy.forEach((v, j) => { if (j && v == yy[j - 1] + 1) runs[runs.length - 1][1] = v; else runs.push([v, v]) })
        var ly = y + i*LR
        var lt = gTop.append('text.s2f-list').at({x: g.cx(runs[0][0]) + 1, y: ly + 8}).text(l.name)
        if (g.cx(runs[0][0]) + 1 + lt.node().getComputedTextLength() > g.width) lt.at({x: g.width, textAnchor: 'end'})   // late lists on phones
        gTop.appendMany('rect.s2f-listbar', runs).at({x: r => g.cx(r[0]) + 1, y: ly + 10, width: r => g.cx(r[1]) + g.colW - g.cx(r[0]) - 2, height: 3})
      })
      g.topH = y + data.lists.length*LR + 2

      // ---- field squares (gField origin = top edge of the axis band; they grow up)
      fsq = gField.appendMany('rect.s2f-f', data.field)
        .at({width: g.sq, height: g.sq, fill: d => d.moma ? NAVY : d.prize ? GRAY : LIGHT, opacity: 0})
        .classed('s2f-moma', d => d.moma)
        .st({display: 'none'})
      flab = gField.appendMany('g.s2f-flab', data.field.filter(d => d.moma))
      flab.append('path')
      flab.append('text').text(d => d.t)
      flab.each(function(d){ d.tw = d3.select(this).select('text').node().getComputedTextLength() })
      flab.st({display: 'none'})
      data.field.forEach(d => d.vis = d.lshown = false)

      // ---- low part (gLow origin = top edge of the axis band)
      var AX = g.mobile ? 15 : 18
      var bands = [[EARLY, EARLY], [Y0, Y1]]
      gLow.appendMany('rect', bands).at({x: b => g.cx(b[0]), y: 0, width: b => g.cx(b[1]) + g.cw(b[1]) - g.cx(b[0]), height: AX, fill: PANEL})
      // phones: every third year from 2008; narrow desktop columns: '04; 'earlier' left-aligned when its column is narrow
      var every = g.mobile ? (c => c >= 2008 && (c - 2008) % 3 == 0) : (c => true)
      var label = c => c == EARLY ? 'earlier' : g.mobile || g.colW < 30 ? '’' + String(c).slice(2) : c
      var eL = c => c == EARLY && g.eW < 36, last = c => g.mobile && c == Y1   // the last phone label stays inside the 358px chart
      var lx = c => last(c) ? g.cx(c) + g.colW : eL(c) ? 1 : g.mid(c), la = c => last(c) ? 'end' : eL(c) ? 'start' : 'middle'
      yearT = gLow.appendMany('text.s2f-year', cols.filter(every))
        .at({x: lx, y: AX/2, dy: '.35em', textAnchor: la}).text(label)

      // MoMA tier names + legends: on desktop in the empty 2004–07 columns left of each tier, on phones above it
      var gut = !g.mobile && g.cx(2008) - g.cx(Y0) - 6 >= 150, gx = gut ? g.cx(Y0) : 0, gw = gut ? g.cx(2008) - g.cx(Y0) - 6 : g.width
      var acqLeg = [{lab: g.mobile ? 'designers’ gift' : 'gift of the designer(s)', fill: '#fff', stroke: NAVY},
        {lab: 'museum funds', fill: NAVY}, {lab: g.mobile ? 'other' : 'other credit line', fill: GRAY},
        {lab: g.mobile ? 'no credit line' : 'no credit line found', fill: '#fff', stroke: DARK, dash: '1,1'}]
      var wallLeg = [{lab: '2008 batch', fill: NAVY}, {lab: 'other owned', fill: DARK}, {lab: 'loan', fill: '#fff', stroke: GRAY},
        {lab: 'inferred', fill: NAVY, op: .35, stroke: NAVY, dash: '2,1'}]
      var acqRows = d3.max(cols, c => Math.ceil((nAcq[c] || 0)/g.perC(c)))
      var wallRows = d3.max(cols, c => Math.ceil((nWall[c] || 0)/g.perC(c)))
      if (gut){
        g.yA = AX + 5
        var aBot = legendRow(gLow, gx, g.yA - 2, gw, 'Acquired by MoMA', acqLeg, true)
        g.yW = Math.max(g.yA + acqRows*g.pitch + 92, aBot + 24)
        legendRow(gLow, gx, g.yW - 2, gw, 'On MoMA’s walls', wallLeg, true)
      } else {
        g.yA = legendRow(gLow, 0, AX + 8, gw, 'Acquired by MoMA', acqLeg) + 3
        var wTop = g.yA + acqRows*g.pitch + 52
        g.yW = legendRow(gLow, 0, wTop, gw, 'On MoMA’s walls', wallLeg) + 3
      }
      var yBot = g.yW + wallRows*g.pitch + 2
      gLow.appendMany('text.s2f-year.s2f-year-b', cols.filter(c => c != EARLY && every(c) && (!gut || c >= 2008)))
        .at({x: lx, y: yBot + 10, textAnchor: la}).text(label)
      g.lowH = yBot + 16

      // links under the squares and the legends (the legend halos mask them): acquisition square (bottom edge) -> wall square (top edge)
      var ax = d => g.sx(col(d.acq), d.k) + g.sq/2, ay = d => g.yA + g.row(col(d.acq), d.k)*g.pitch
      var wx = d => g.sx(d.y, d.k) + g.sq/2, wy = d => g.yW + g.row(d.y, d.k)*g.pitch
      lnk = gLow.insert('g', ':first-child').attr('class', 's2f-links').appendMany('path.s2f-link', links)
        .at({d: d => {
          var a = OWN[d.unit], x1 = ax(a), y1 = ay(a) + g.sq, x2 = wx(d), y2 = wy(d), m = (y1 + y2)/2
          return 'M' + x1 + ',' + y1 + 'C' + x1 + ',' + m + ' ' + x2 + ',' + m + ' ' + x2 + ',' + y2
        }, stroke: d => d.b08 ? NAVY : DARK})
        .classed('b08', d => d.b08)

      asq = gLow.appendMany('rect.s2f-a', acq)
      box(asq, d => g.sx(col(d.acq), d.k), ay, d => d.cls == 'designer' || d.cls == 'none')
      asq.at({fill: d => d.cls == 'funds' ? NAVY : d.cls == 'other' ? GRAY : '#fff',
        stroke: d => d.cls == 'designer' ? NAVY : d.cls == 'none' ? DARK : 'none', strokeDasharray: d => d.cls == 'none' ? '1,1' : null})

      wsq = gLow.appendMany('rect.s2f-w', wall)
      var wfill = d => wcat(d) == 0 ? NAVY : wcat(d) == 1 ? DARK : '#fff'
      box(wsq, d => g.sx(d.y, d.k), wy, d => !d.owned || d.ev == 'inferred')
      wsq.at({fill: wfill, fillOpacity: d => d.ev == 'inferred' ? .35 : 1,
        stroke: d => d.ev == 'inferred' ? wfill(d) : d.owned ? 'none' : GRAY, strokeDasharray: d => d.ev == 'inferred' ? '2,1' : null})

      // column shading, the full chart height, under everything
      hit = gHit.appendMany('rect.s2f-hit', cols).at({x: c => g.cx(c), width: g.cw, y: 0})
      // hover: one transparent rect over the whole chart picks the nearest square (else the column under the pointer),
      // so gaps between squares never drop the tooltip; it hides only when the pointer leaves the chart
      cur = svg.append('rect.s2f-cur').at({width: g.sq + 2, height: g.sq + 2}).st({display: 'none'})
      ov = svg.append('rect.s2f-ov').at({width: g.width, height: 400})
        .on('mousemove', () => hover(d3.mouse(svg.node())))
        .on('mouseleave', out)
        .on('click', () => {
          // phones: the first tap selects the nearest square or year, a second tap on it opens its link or the year's drawer
          d3.event.stopPropagation()   // other views hide the shared tooltip on any body click
          var p = hover(d3.mouse(svg.node())), go = hoverable || lastTap === p.d
          lastTap = p.d
          if (!go) return
          if (p.kind == 'f') window.open(p.d.link, '_blank', 'noopener')
          else openDrawer(p.kind == 'a' ? col(p.d.acq) : p.kind == 'w' ? p.d.y : p.d)
        })
      picked = null
      hit.classed('on', d => d === state.open)
      yearT.classed('on', d => d === state.open)
      update(false)
      reveal()
    }

    // first time the chart is on screen: the field rises year by year, then MoMA's buys, then the links run out to the walls
    function reveal(){
      if (revealed) return
      revealed = true
      if (!window.IntersectionObserver || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return
      var f = fsq.filter(d => d.vis), lab = flab.filter(d => d.vis)
      f.at({opacity: 0}); lab.at({opacity: 0}); asq.at({opacity: 0}); wsq.at({opacity: 0})
      lnk.each(function(){ var L = Math.ceil(this.getTotalLength()); d3.select(this).at({strokeDasharray: L + ' ' + L, strokeDashoffset: L}) })
      var io = new IntersectionObserver(es => {
        if (!es.some(e => e.isIntersecting)) return
        io.disconnect()
        var t0 = 800, ly = y => t0 + Math.max(0, y - 2008)*30
        f.transition().delay(d => (d.y - Y0)*25 + G.row(d.y, d.k)*8).duration(220).at({opacity: 1})
        lab.transition().delay(650).duration(300).at({opacity: 1})
        asq.transition().delay(d => d.acq == 2008 ? 550 : 700).duration(250).at({opacity: 1})
        lnk.transition().delay(d => ly(d.y)).duration(650).ease(d3.easeCubicOut).at({strokeDashoffset: 0})
          .on('end', function(){ d3.select(this).at({strokeDasharray: null, strokeDashoffset: null}) })
        wsq.transition().delay(d => ly(d.y) + (d.owned ? 500 : 250)).duration(220).at({opacity: 1})
      }, {threshold: .3})
      io.observe(svg.node())
    }

    // one tier name + legend swatches, wrapping at maxW (brk: swatches start on the line below the name); returns the y below it
    function legendRow(parent, x0, y0, maxW, name, items, brk){
      var g = G, S = g.mobile ? 8 : 9, LH = g.mobile ? 14 : 15
      var t = parent.append('text.s2f-tier').at({x: x0, y: y0 + 11}).text(name)
      var x = brk ? 0 : t.node().getComputedTextLength() + 12, y = y0 + (brk ? LH : 0)
      items.forEach((it, i) => {
        var gi = parent.append('g.s2f-leg')
        var tx = gi.append('text').at({x: S + 4, y: 10}).text(it.lab)
        var w = S + 4 + tx.node().getComputedTextLength()
        if ((x + w > maxW || (brk && i)) && x > 0){ x = 0; y += LH }
        gi.translate([x0 + x, y + 1])
        var st = !!it.stroke
        gi.insert('rect', 'text').at({x: st ? .5 : 0, y: st ? 2.5 : 2, width: st ? S - 1 : S, height: st ? S - 1 : S, fill: it.fill,
          fillOpacity: it.op || 1, stroke: it.stroke || 'none', strokeDasharray: it.dash || null})
        x += w + 12
      })
      return y + LH
    }
    function box(s, x, y, stroked){
      s.at({x: d => x(d) + (stroked(d) ? .5 : 0), y: d => y(d) + (stroked(d) ? .5 : 0),
        width: d => stroked(d) ? G.sq - 1 : G.sq, height: d => stroked(d) ? G.sq - 1 : G.sq})
    }

    function update(animate){
      var g = G, dur = animate ? 650 : 0
      btn.classed('on', d => d.single ? state[d.key] : state[d.key] === d.val)
      wrap.classed('s2f-nolinks', !state.links)

      var vis = data.field.filter(d => (state.short || d.prize) && (state.news || !d.news))
      var rank = d => d.moma ? 2 : d.prize ? 0 : 1   // prize gray at the bottom, shortlist-only above, MoMA-owned on top
      vis.sort((a, b) => a.y - b.y || rank(a) - rank(b) || a.i - b.i)
      var n = stackIdx(vis, d => d.y)
      var fieldRows = d3.max(Object.keys(n), y => Math.ceil(n[y]/g.per))
      var fieldH = fieldRows*g.pitch + 2
      var fy = d => -2 - g.sq - g.row(d.y, d.k)*g.pitch, fx = d => g.sx(d.y, d.k)

      // labels for the navy squares: a band above the tallest stack, rows assigned left to right
      var labs = vis.filter(d => d.moma).sort((a, b) => a.y - b.y)
      labs.forEach((d, i) => {
        var nb = labs[i + 1], pb = labs[i - 1]
        d.anchor = nb && nb.y - d.y <= 3 ? 'end' : pb && d.y - pb.y <= 3 ? 'start' : 'middle'
        d.lx = fx(d) + g.sq/2
        var x0 = d.anchor == 'start' ? d.lx - 1 : d.anchor == 'end' ? d.lx + 1 - d.tw : d.lx - d.tw/2
        d.ext = [Math.max(0, x0), Math.min(g.width, x0 + d.tw)]
        if (d.ext[0] == 0) d.anchor = 'start'
        if (d.ext[1] == g.width) d.anchor = 'end'
        // the flipped anchor moves the text: its real extent is what the label rows must keep apart
        x0 = d.anchor == 'start' ? d.lx - 1 : d.anchor == 'end' ? d.lx + 1 - d.tw : x0
        d.ext = [x0, x0 + d.tw]
      })
      var rowsUsed = []
      labs.forEach(d => {
        d.lrow = 0
        while ((rowsUsed[d.lrow] || []).some(e => e[0] < d.ext[1] + 6 && d.ext[0] < e[1] + 6)) d.lrow++
        ;(rowsUsed[d.lrow] = rowsUsed[d.lrow] || []).push(d.ext)
      })
      var LB = g.mobile ? 12 : 13
      var bandH = (rowsUsed.length || 1)*LB + 4
      var yB = g.topH + bandH + fieldH
      var H = yB + g.lowH

      var t = d3.transition().duration(dur), tr = s => animate ? s.transition(t) : s
      tr(svg).at({height: H})
      tr(gField).translate([0, yB])
      tr(gLow).translate([0, yB])
      tr(hit).at({height: H})
      ov.at({height: H})
      g.yB = yB
      vis.forEach(d => { d.px = fx(d); d.py = fy(d) })

      // squares that were already up slide to their new spot; new ones appear in place; dropped ones fade
      var on = new Set(vis)
      var gone = fsq.filter(d => d.vis && !on.has(d))
      if (animate) gone.transition(t).at({opacity: 0}).on('end', function(){ d3.select(this).st({display: 'none'}) })
      else gone.interrupt().at({opacity: 0}).st({display: 'none'})
      tr(fsq.filter(d => on.has(d) && !d.vis).interrupt().at({x: fx, y: fy}).st({display: null})).at({opacity: 1})
      tr(fsq.filter(d => on.has(d) && d.vis)).at({x: fx, y: fy, opacity: 1})
      data.field.forEach(d => d.vis = on.has(d))
      fsq.classed('s2f-off', d => !d.vis)

      flab.st({display: d => d.vis ? null : 'none'})
      var ly = d => -fieldH - 4 - d.lrow*LB, lp = d => 'M' + d.lx + ',' + (fy(d) - 1) + 'V' + (ly(d) + 2)
      var fl = flab.filter(d => d.vis)
      fl.select('text').at({x: d => d.lx, textAnchor: d => d.anchor})
      fl.filter(d => !d.lshown).each(function(){ d3.select(this).select('text').at({y: ly}); d3.select(this).select('path').at({d: lp}) })
      var old = fl.filter(d => d.lshown)
      tr(old.select('text')).at({y: ly})
      tr(old.select('path')).at({d: lp})
      flab.each(d => d.lshown = d.vis)

      var owns = vis.filter(d => d.moma).length
      totals.text(fmt(vis.length) + ' named · MoMA owns ' + owns + ' · ' + data.owned.length + ' acquired · ' + data.wall.length
        + ' showings, ' + data.wall.filter(d => d.owned && d.b08).length + ' of the 2008 batch')
    }

    // ---- hover
    // nearest visible square within a pitch of the pointer (svg coords), else the column under it
    function hover(m){
      var g = G, x = m[0], y = m[1] - g.yB, best = null, bd = g.pitch
      var near = (kind, d, sx, sy) => {
        var dd = Math.max(Math.abs(x - sx - g.sq/2), Math.abs(y - sy - g.sq/2))
        if (dd < bd){ bd = dd; best = {kind: kind, d: d, x: sx, y: sy} }
      }
      data.field.forEach(d => { if (d.vis) near('f', d, d.px, d.py) })
      acq.forEach(d => near('a', d, g.sx(col(d.acq), d.k), g.yA + g.row(col(d.acq), d.k)*g.pitch))
      wall.forEach(d => near('w', d, g.sx(d.y, d.k), g.yW + g.row(d.y, d.k)*g.pitch))
      if (!best){
        var c = cols.reduce((a, b) => Math.abs(x - g.mid(b)) < Math.abs(x - g.mid(a)) ? b : a)
        best = {kind: 'c', d: c}
      }
      if (!picked || picked.d !== best.d || picked.kind != best.kind || tooltip.classed('tooltip-hidden')){
        out(true)
        picked = best
        if (best.kind == 'c'){ hit.classed('hov', h => h === best.d); colTip(best.d) }
        else {
          cur.st({display: null}).at({x: best.x - 1.5, y: best.y + g.yB - 1.5})
          ;(best.kind == 'f' ? fieldTip : best.kind == 'a' ? acqTip : wallTip)(best.d)
        }
      } else moveTip()
      return best
    }
    function focus(unit, self){
      svg.classed('s2f-focus', true)
      asq.classed('s2f-dim', d => d.unit != unit)
      wsq.classed('s2f-dim', d => d.unit != unit && d != self)
      lnk.classed('hi', d => d.unit == unit)
      fsq.filter('.s2f-moma').classed('s2f-hi', d => d.u == unit)
    }
    function out(keepTip){
      if (keepTip !== true){ tooltip.classed('tooltip-hidden', true); picked = null }
      cur.st({display: 'none'}); hit.classed('hov', false)
      svg.classed('s2f-focus', false)
      asq.classed('s2f-dim', false); wsq.classed('s2f-dim', false); lnk.classed('hi', false)
      fsq.filter('.s2f-moma').classed('s2f-hi', false)
    }
    function img(src){ return src ? '<img class="s2f-tip-img" src="' + esc(src) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '' }
    function showTip(html, above){
      tipAbove = !!above
      tooltip.html(html).classed('tooltip-hidden', false)
      tooltip.select('img').on('load', moveTip)
      moveTip()
    }
    function fieldTip(d){
      if (d.moma) focus(d.u)
      var lists = d.lists.map(l => LIST[l] || l)
      showTip(img(d.img) + '<div class="s2f-tip-t">' + esc(d.t) + '</div><div class="s2f-tip-s">' + esc(d.m) + '</div>'
        + '<div class="s2f-tip-r">' + lists.map(esc).join(' · ') + ' · ' + d.y + (d.award ? ' (awarded ' + d.award + ')' : '') + '</div>'
        + (d.moma ? '<div class="s2f-tip-r s2f-tip-n">MoMA owns, acquired ' + d.acq + '</div>' : ''))
    }
    function colTip(c){
      var nf = data.field.filter(d => d.vis && d.y == c).length, na = acq.filter(d => col(d.acq) == c).length, w = wall.filter(d => d.y == c)
      var no = w.filter(d => d.owned).length
      showTip('<div class="s2f-tip-t">' + (c == EARLY ? 'earlier' : c) + '</div><div class="s2f-tip-r">'
        + [c == EARLY ? '' : fmt(nf) + ' named', na + ' acquired' + (c == EARLY ? ' (1999)' : ''),
           c == EARLY ? '' : w.length + ' on the walls' + (w.length ? ' (' + no + ' owned, ' + (w.length - no) + ' loaned)' : '')].filter(d => d).join(' · ') + '</div>')
    }
    function acqHead(a){
      return img(a.img) + '<div class="s2f-tip-t">' + esc(a.t) + '</div><div class="s2f-tip-s">' + esc(a.a.slice(0, 140))
        + (a.made ? ', ' + esc(a.made) : '') + '</div>'
    }
    function acqTip(a){
      focus(a.unit)
      showTip(acqHead(a) + '<div class="s2f-tip-r">acquired ' + a.acq + (a.dept ? ' · ' + esc(a.dept) : '') + '</div>'
        + '<div class="s2f-tip-r s2f-tip-c">' + (a.credit ? esc(a.credit) : 'no credit line found') + '</div>'
        + '<div class="s2f-tip-r">' + (a.n ? a.n + ' themed showing' + (a.n > 1 ? 's' : '') + ': ' + a.walls.map(w => w.y).join(', ') : 'no themed showings') + '</div>', true)
    }
    function wallTip(d){
      focus(d.owned ? d.unit : '-', d)
      if (!d.owned) wsq.classed('s2f-dim', e => e.unit != d.unit)
      var a = OWN[d.unit]
      showTip(img(a ? a.img : d.img) + '<div class="s2f-tip-t">' + esc(d.t) + '</div>'
        + '<div class="s2f-tip-s">' + esc(d.show) + ', ' + d.y + '</div>'
        + '<div class="s2f-tip-r">' + STATUS[d.status] + (a ? ' · acquired ' + a.acq + (d.b08 ? ' (2008 batch)' : '') : '') + '</div>'
        + (d.ev == 'inferred' ? '<div class="s2f-tip-r">inferred from a partial list</div>' : ''))
    }
    var tipAbove = false
    function moveTip(){
      var e = d3.event
      if (!e || e.pageX == null) return
      var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if ((tipAbove && e.clientY - th - 12 > 0) || e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
      tooltip.st({left: left, top: top})
    }

    // ---- drawer: a year's acquisitions and wall pieces as thumbnails
    function openDrawer(c, quiet){
      state.open = state.open === c ? null : c
      hit.classed('on', d => d === state.open)
      yearT.classed('on', d => d === state.open)
      drawer.html('').classed('open', state.open != null)
      if (state.open == null) return
      var a = acq.filter(d => col(d.acq) == c), w = wall.filter(d => d.y == c)
      var head = drawer.append('div.s2f-dhead')
      head.append('b').text(c == EARLY ? 'earlier' : c)
      head.append('span').text([a.length ? a.length + ' acquired' : '', w.length ? w.length + ' on the walls' : ''].filter(d => d).join(' · ') || 'nothing acquired or hung')
      head.append('button').text('×').on('click', () => openDrawer(c))
      if (a.length) tiles('acquired', a, d => ({img: d.img, t: d.t, cls: 'a-' + d.cls, oid: d.oid, tip: () => acqTip(d)}))
      d3.nest().key(d => d.st + '|' + d.show).sortKeys(d3.ascending).entries(w).forEach(s => {
        tiles(s.values[0].show, s.values, d => {
          var o = OWN[d.unit]
          return {img: o ? o.img : d.img, t: d.t, cls: 'w-' + wcat(d) + (d.ev == 'inferred' ? ' w-inf' : ''), oid: o && o.oid, tip: () => wallTip(d)}
        })
      })
      // gaps between tiles keep the last tile's tooltip; leaving the drawer hides it
      drawer.on('mouseleave', out)
      var r = drawer.node().getBoundingClientRect()
      if (!quiet && r.bottom > window.innerHeight){
        out()
        window.scrollBy({top: Math.min(r.top - 60, r.bottom - window.innerHeight + 16), behavior: 'smooth'})
      }
    }
    function tiles(label, arr, spec){
      var row = drawer.append('div.s2f-drow')
      row.append('div.s2f-dlab').text(label + ' · ' + arr.length)
      var tile = row.append('div.s2f-tiles').appendMany('a.s2f-tile', arr.map(spec))
        .attr('class', d => 's2f-tile ' + d.cls)
        .at({href: d => d.oid ? 'https://www.moma.org/collection/works/' + d.oid : null, target: '_blank', rel: 'noopener'})
        .on('mouseover', d => d.tip()).on('mousemove', moveTip)
      tile.append('span.s2f-tile-t').attr('lang', 'en').text(d => short(d.t))
      tile.filter(d => d.img).classed('has-img', true).append('img')
        .at({referrerpolicy: 'no-referrer', loading: 'lazy', alt: '', src: d => d.img})
        .on('error', function(){ d3.select(this.parentNode).classed('has-img', false); this.remove() })
    }

    render()
    openDrawer(2008, true)   // the 2008 batch's thumbnails show without a click
    d3.select(window).on('resize.s2f', render)
  })
}
