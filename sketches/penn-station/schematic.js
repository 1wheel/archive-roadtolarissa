// Penn Station cutaway schematic: an exploded axonometric of the station's
// four levels (street, upper concourses, lower concourses, tracks), then a
// locator plan out to 11th Ave, then HTML panels (reach table, train direction,
// wrong-exit recap, notes) that reflow on phones.
// Mounts into div#schematic. Needs the d3 v4 + jetpack bundle and palette.js.
//
// Frame: prep/frame.md. x = meters grid-east (8th Ave = 0, 7th Ave = 274),
// y = meters grid-north (31st St = 0, 33rd St = 156). Geometry comes from
// data/*.json, simplified to rectangles. Labels are hand-placed, either in
// frame meters on a level or in screen px of the viewBox.
//
// Two layouts: 'wide' (1340 px viewBox, every label on the drawing) and
// 'narrow' (below 700 px: a cropped cutaway with only markers and short names;
// the step text and entrance list move into HTML underneath).
(function(){
  var root, D0, lastMode
  var DATA = ['layout', 'buildings', 'paths']
  var base = (document.currentScript && document.currentScript.src || '').replace(/schematic\.js.*$/, '')
  function init(){
    root = d3.select('#schematic')
    if (!root.node()) return
    Promise.all(DATA.map(function(d){ return window.pennJSON ? window.pennJSON(d + '.json') : fetch(base + 'data/' + d + '.json').then(function(r){ return r.json() }) }))
      .then(function(r){
        D0 = {}; DATA.forEach(function(k, i){ D0[k] = r[i] })
        render()
        var tm
        window.addEventListener('resize', function(){ clearTimeout(tm); tm = setTimeout(function(){ if (modeNow() !== lastMode) render() }, 150) })
      })
      .catch(function(e){ console.error('schematic', e && e.stack || e) })
  }
  function modeNow(){ return root.node().clientWidth < 700 ? 'narrow' : 'wide' }
  function render(){ lastMode = modeNow(); draw(D0, lastMode) }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init)
  else init()

  // ---- palette (shared with explore.js through palette.js) ------------------
  var PAL = window.PENN_PALETTE || {}
  var C = {
    ink: '#222', plate: '#f4f2ec', plateEdge: '#d6d1c4', plateSide: '#e5e1d6',
    block: '#ebe8e0', road: '#fbfaf7', bldg: '#d9d4c8', bldgDark: '#c4bdae', msg: '#d3ccbd',
    conc: PAL.neutralTint || '#ddd4c1', concStroke: PAL.neutral || '#8f8470',
    njt: PAL.njt || '#d8651f', njtTint: PAL.njtTint || '#f7e0cd',
    lirr: PAL.lirr || '#5d7f3e', lirrTint: PAL.lirrTint || '#e0e8d5',
    west: PAL.west || '#8a6d3b', westTint: PAL.westTint || '#ede3cd',
    shared: PAL.shared || '#eba77a',
    mid: '#2b2b2b',
    r123: PAL.r123 || '#ee352e', ace: PAL.ace || '#0039a6', seven: PAL.seven || '#b933ad',
    platform: PAL.platform || '#d6d1c5', highline: PAL.highline || '#5b7a4a'
  }
  var DAG = '†'   // marks unverified items; see footnote

  // ---- projection -----------------------------------------------------------
  // Each level has its own foreshortening (KYL): the street and concourse
  // plates are drawn flat to save height, and the track plate is opened up so
  // the 11 platforms get room. Screen x does not depend on KY, so drop lines
  // between levels stay vertical.
  var W, S, KX = 0.26, KYL, OX, EXT, LV = {}, NARROW
  function setup(mode){
    NARROW = mode === 'narrow'
    var top, gap
    if (!NARROW) {
      W = 1340; S = 1.5; OX = 570; top = 92; gap = 20
      KYL = { street: 0.36, upper: 0.34, lower: 0.34, track: 0.86 }
      EXT = {
        street: { x: [-292, 322], y: [-16, 250] },
        upper:  { x: [-62, 296],  y: [-14, 170] },
        lower:  { x: [-62, 296],  y: [-14, 176] },
        track:  { x: [-292, 318], y: [-14, 162] }
      }
    } else {
      W = 400; S = 0.84; OX = 94; top = 60; gap = 44
      KYL = { street: 0.62, upper: 0.62, lower: 0.62, track: 0.85 }
      EXT = {
        street: { x: [-100, 290], y: [-16, 250] },
        upper:  { x: [-62, 290],  y: [-14, 170] },
        lower:  { x: [-62, 290],  y: [-14, 176] },
        track:  { x: [-100, 290], y: [-14, 162] }
      }
    }
    LV = {}
    LV.street = top + EXT.street.y[1] * S * KYL.street
    var bottom = LV.street - EXT.street.y[0] * S * KYL.street
    ;['upper', 'lower', 'track'].forEach(function(l){
      // extra room above the tracks for the step text in the right column
      LV[l] = bottom + gap + (l === 'track' && !NARROW ? 80 : 0) + EXT[l].y[1] * S * KYL[l]
      bottom = LV[l] - EXT[l].y[0] * S * KYL[l]
    })
    LV.bottom = bottom
    // NJ Transit's pit is a half level: drawn on the lower plate, raised
    LV.pit = LV.lower - (NARROW ? 6 : 9); KYL.pit = KYL.lower; EXT.pit = EXT.lower
  }
  function P(x, y, l){ return [OX + x * S + y * S * KX, LV[l] - y * S * KYL[l]] }
  function topY(l){ return LV[l] - EXT[l].y[1] * S * KYL[l] }
  function botY(l){ return LV[l] - EXT[l].y[0] * S * KYL[l] }
  function angOf(l){ return r1(-Math.atan2(KYL[l], KX) * 180 / Math.PI) }
  function pathOf(pts, l, close){
    return 'M' + pts.map(function(p){ return P(p[0], p[1], l).map(r1).join(',') }).join('L') + (close === false ? '' : 'Z')
  }
  function rectPts(x0, y0, x1, y1){ return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] }
  function r1(v){ return Math.round(v * 10) / 10 }
  // Frame note (research/ultra/INDEX.md N1): the OSM platform and track ways
  // in layout.json sit about 3-5 m south of the street-, elevator- and
  // CAD-based positions used for everything else here (NJT pit, Hilton
  // Passageway, R135, the 1/2/3). The drawing uses the street frame, so
  // layout.json tracks and platforms are moved north by DY.
  var DY = 4.4
  // platform centre lines, street frame (vertical.truth.md)
  var PY = { 1: 9.9, 2: 24.0, 3: 38.1, 4: 52.1, 5: 66.2, 6: 80.3, 7: 94.3, 8: 108.4, 9: 121.5, 10: 136, 11: 150 }

  // ---- helpers ------------------------------------------------------------
  // lines: array of strings; **bold** spans allowed
  function mtext(g, x, y, lines, cls, opts){
    opts = opts || {}
    var t = g.append('text').at({ x: r1(x), y: r1(y), class: (cls || 'ann') + (opts.halo === false ? '' : ' halo') })
    if (opts.anchor) t.at({ textAnchor: opts.anchor })
    var lh = opts.lh || 15
    lines.forEach(function(ln, i){
      var ts = t.append('tspan').at({ x: r1(x), dy: i ? lh : 0 })
      String(ln).split(/(\*\*[^*]+\*\*)/).forEach(function(part){
        if (!part) return
        if (/^\*\*/.test(part)) ts.append('tspan').at({ class: 'b' }).text(part.slice(2, -2))
        else ts.append('tspan').text(part)
      })
    })
    if (opts.fill) t.st({ fill: opts.fill })
    if (opts.back) backing(t, opts.back)
    return t
  }
  // a paper box behind a label, so lines and dashed guides do not run through it
  function backing(t, pad){
    var n = t.node(), b = n.getBBox(); pad = typeof pad === 'number' ? pad : 1.5
    if (!b.width) return
    d3.select(n.parentNode).insert('rect', function(){ return n }).at({ x: r1(b.x - pad), y: r1(b.y - pad + 1), width: r1(b.width + 2 * pad), height: r1(b.height + 2 * pad - 2), fill: '#f7f5f0', opacity: .94 }).classed('lab-back', true)
  }
  // color the i-th line (0-based) of an mtext block
  function lineColor(t, i, color){ d3.select(t.node().childNodes[i]).at({ class: 'dest' }).st({ fill: color }) }
  function line(g, pts, cls, extra){
    var el = g.append('path').at({ d: 'M' + pts.map(function(p){ return p.map(r1).join(',') }).join('L'), class: cls || (extra ? null : 'leader'), fill: 'none' })
    extra = Object.assign({}, extra || {})
    ;['markerEnd', 'markerStart'].forEach(function(k){ if (extra[k]) { el.at(k === 'markerEnd' ? 'marker-end' : 'marker-start', extra[k]); delete extra[k] } })
    if (Object.keys(extra).length) el.st(extra)
    return el
  }
  function dot(g, p, r, fill){ return g.append('circle').at({ cx: r1(p[0]), cy: r1(p[1]), r: r || 2, fill: fill || C.ink }) }
  // Route markers: the 1/2/3 route uses red squares, the A/C/E route blue circles.
  function stepMarker(g, p, n, route){
    var m = g.append('g').at({ class: 'glyph step', transform: 'translate(' + p.map(r1) + ')' })
    if (route === 'r') m.append('rect').at({ x: -8.5, y: -8.5, width: 17, height: 17, fill: C.r123, stroke: '#fff', strokeWidth: 2 })
    else m.append('circle').at({ r: 9, fill: C.ace, stroke: '#fff', strokeWidth: 2 })
    m.append('text').at({ class: 'step-num', y: 4.2 }).text(n)
    return m
  }
  function letterMarker(g, p, ch){
    var m = g.append('g').at({ class: 'glyph letter', transform: 'translate(' + p.map(r1) + ')' })
    m.append('rect').at({ x: -8, y: -8, width: 16, height: 16, fill: C.ink, stroke: '#fff', strokeWidth: 1.2 })
    m.append('text').at({ class: 'step-num', y: 4.2 }).text(ch)
    return m
  }
  // letter marker plus a one-line callout to its right (or left)
  function letterNote(g, p, ch, txt, left){
    letterMarker(g, p, ch)
    if (txt) mtext(g, p[0] + (left ? -13 : 13), p[1] + 4, [txt], 'callout', { anchor: left ? 'end' : 'start' })
  }
  function bullet(g, x, y, ch, color, r){
    r = Math.max(r || 7, NARROW ? 0 : 8.2)
    var b = g.append('g').at({ transform: 'translate(' + [x, y].map(r1) + ')' })
    b.append('circle').at({ r: r, fill: color })
    b.append('text').at({ y: r * .43, textAnchor: 'middle' }).st({ fontSize: r * 1.35, fontWeight: 700, fill: '#fff' }).text(ch)
    return b
  }
  // Marks for vertical circulation: the house icons of the plans (concourse.js glyph), tinted by the concourse
  // they leave from. Stair = steps in an open box, escalator = a slanted line in a solid box, elevator = two arrows.
  function vmark(g, p, kind, color, k){
    k = k || 1
    var sz = 8.5 * k, u = sz / 12
    var m = g.append('g').at({ transform: 'translate(' + r1(p[0] - sz / 2) + ',' + r1(p[1] - sz / 2) + ')' })
    m.append('rect').at({ width: r1(sz), height: r1(sz), fill: kind === 'escalator' ? color : '#fff', stroke: color, strokeWidth: .9 })
    if (kind === 'stair') m.append('path').at({ d: 'M' + [1.8 * u, 10 * u].map(r1) + 'H' + r1(4 * u) + 'V' + r1(7.8 * u) + 'H' + r1(6.2 * u) + 'V' + r1(5.6 * u) + 'H' + r1(8.4 * u) + 'V' + r1(3.4 * u) + 'H' + r1(10.4 * u), fill: 'none', stroke: color, strokeWidth: 1 })
    if (kind === 'escalator') m.append('path').at({ d: 'M' + [1.4 * u, 10.4 * u].map(r1) + 'H' + r1(3.8 * u) + 'L' + [8.2 * u, 3 * u].map(r1) + 'H' + r1(10.6 * u), fill: 'none', stroke: '#fff', strokeWidth: 1.2 })
    if (kind === 'elevator') m.append('path').at({ d: 'M' + [3.2 * u, 5.2 * u].map(r1) + 'L' + [6 * u, 2.2 * u].map(r1) + 'L' + [8.8 * u, 5.2 * u].map(r1) + 'Z M' + [3.2 * u, 6.8 * u].map(r1) + 'L' + [6 * u, 9.8 * u].map(r1) + 'L' + [8.8 * u, 6.8 * u].map(r1) + 'Z', fill: color })
    return m
  }
  // Sign glyphs: flat, redrawn, facing the reader
  function signBox(g, x, y, w, h, bg, parts, cls){
    var s = g.append('g').at({ class: 'glyph ' + (cls || ''), transform: 'translate(' + [x, y].map(r1) + ')' })
    s.append('rect').at({ width: w, height: h, fill: bg })
    parts.forEach(function(p){
      s.append('text').at({ x: p.x, y: p.y, textAnchor: p.anchor || 'start' })
        .st({ fontSize: p.size || 10, fill: p.fill || '#fff', fontWeight: p.bold === false ? 400 : 700, letterSpacing: p.ls || 0 })
        .text(p.t)
    })
    return s
  }
  // pictograms for stair / escalator / elevator, 11px boxes in a row
  function picto(g, x, y, types){
    var k = g.append('g').at({ class: 'glyph picto', transform: 'translate(' + [x, y].map(r1) + ')' })
    types.forEach(function(t, i){
      var p = k.append('g').at({ transform: 'translate(' + (i * 13) + ',0)' })
      p.append('rect').at({ width: 11, height: 11, fill: '#fff', stroke: '#333', strokeWidth: .9 })
      if (t === 'stair') p.append('path').at({ d: 'M2,9H4V7H6V5H8V3H9.5', fill: 'none', stroke: '#333', strokeWidth: 1.1 })
      if (t === 'escalator') {
        p.append('path').at({ d: 'M1.8,9.2H3.6L7.6,3.4H9.4', fill: 'none', stroke: '#333', strokeWidth: 1.1 })
        p.append('path').at({ d: 'M2.6,6.6L5.8,2.2', fill: 'none', stroke: '#333', strokeWidth: .7 })
      }
      if (t === 'elevator') p.append('path').at({ d: 'M3,4.6L5.5,2L8,4.6Z M3,6.6L5.5,9.2L8,6.6Z', fill: '#333' })
    })
    return k
  }
  function textAt(g, x, y, l, lines, cls, anchor, lh, dx, dy){
    var p = P(x, y, l)
    return mtext(g, p[0] + (dx || 0), p[1] + (dy || 0), lines, cls, { anchor: anchor || 'middle', lh: lh || 13 })
  }
  // annotation with a leader. at: [x, y, level] or screen [sx, sy];
  // d: text offset from the point; elbow: bend offset; le: leader end offset
  function A(g, s){
    var p = s.at.length === 3 ? P(s.at[0], s.at[1], s.at[2]) : s.at
    var tx = p[0] + s.d[0], ty = p[1] + s.d[1]
    var anchor = s.anchor || (s.d[0] < 0 ? 'end' : 'start')
    var t = mtext(g, tx, ty, s.lines, s.cls || 'ann', { anchor: anchor, lh: s.lh })
    if (s.lead !== false) {
      var end
      if (s.le) end = [p[0] + s.le[0], p[1] + s.le[1]]
      else {
        var bb = t.node().getBBox()
        var my = Math.max(bb.y + 6, Math.min(bb.y + bb.height - 6, s.elbow ? p[1] + s.elbow[1] : p[1]))
        if (s.side === 'top') end = [anchor === 'end' ? bb.x + bb.width - 10 : anchor === 'start' ? bb.x + 10 : bb.x + bb.width / 2, bb.y - 1]
        else if (s.side === 'bottom') end = [anchor === 'end' ? bb.x + bb.width - 10 : anchor === 'start' ? bb.x + 10 : bb.x + bb.width / 2, bb.y + bb.height + 1]
        else end = [anchor === 'end' ? bb.x + bb.width + 4 : bb.x - 4, my]
      }
      var pts = [p]
      if (s.elbow) pts.push([p[0] + s.elbow[0], p[1] + s.elbow[1]])
      pts.push(end)
      line(g, pts, s.light ? 'leader-light' : 'leader', s.stroke ? { stroke: s.stroke } : null)
      if (s.dot !== false) dot(g, p, 1.8, s.stroke || '#444')
    }
    return t
  }

  // ==========================================================================
  function draw(D, mode){
    setup(mode)
    root.selectAll('*').remove()
    root.classed('narrow', NARROW)
    var svg = root.append('svg').at({ class: 'cut' })
    var defs = svg.append('defs')
    ;[['ps-arrow', C.ink, 7], ['ps-arrow-o', C.njt, 4.5]].forEach(function(a){
      defs.append('marker').attr('id', a[0]).attr('viewBox', '0 0 10 10').attr('refX', 8).attr('refY', 5).attr('markerWidth', a[2]).attr('markerHeight', a[2]).attr('orient', 'auto')
        .append('path').at({ d: 'M0,0L10,5L0,10Z', fill: a[1] })
    })
    // camelCase SVG attributes go through .attr; jetpack's .at would hyphenate them
    var hatch = defs.append('pattern').attr('id', 'ps-hatch').attr('width', 6).attr('height', 6).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
    hatch.append('rect').at({ width: 6, height: 6, fill: '#f1eee7' })
    hatch.append('line').at({ x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#b9b2a2', strokeWidth: 1.2 })

    var B = {}
    D.buildings.buildings.forEach(function(b){ (b.tags || []).forEach(function(t){ (B[t] = B[t] || []).push(b) }) })

    var ax = svg.append('g').at({ class: 'axon' })
    var gPlates = ax.append('g'), gTrack = ax.append('g'), gLower = ax.append('g'), gUpper = ax.append('g'), gStreet = ax.append('g')
    var gConn = ax.append('g'), gRoute = ax.append('g'), gAnn = ax.append('g')

    ;['street', 'upper', 'lower', 'track'].forEach(function(l){
      var e = EXT[l], x0 = e.x[0], x1 = e.x[1], y0 = e.y[0], y1 = e.y[1], T = 6
      var a = P(x0, y0, l), b = P(x1, y0, l), c = P(x1, y1, l)
      gPlates.append('path').at({ d: 'M' + a + 'L' + b + 'L' + [b[0], b[1] + T] + 'L' + [a[0], a[1] + T] + 'Z', fill: C.plateEdge })
      gPlates.append('path').at({ d: 'M' + b + 'L' + c + 'L' + [c[0], c[1] + T] + 'L' + [b[0], b[1] + T] + 'Z', fill: C.plateSide })
      gPlates.append('path').at({ d: pathOf(rectPts(x0, y0, x1, y1), l), fill: C.plate, stroke: C.plateEdge, strokeWidth: .8 })
    })

    drawStreet(gStreet, B)
    drawUpper(gUpper)
    drawLower(gLower)
    drawTrack(gTrack, D.layout)
    drawConnections(gConn)
    drawRoutes(gRoute)
    var yEnd = NARROW ? drawNarrow(gAnn, D.layout) : drawAnnotations(gAnn, D.layout)
    var H = Math.ceil(yEnd + 12)
    svg.attr('viewBox', [0, 0, W, H].join(' '))
    drawZoom(svg, ax)

    root.append('p').at({ class: 'sh-foot sh-dag' }).text(DAG + ' Not confirmed by a current official source.')
    // phones: the step list and the track key sit under the cropped drawing
    if (NARROW) {
      var nh = root.append('div').at({ class: 'sch-html' })
      drawSteps(nh)
      var lk = nh.append('div').at({ class: 'sh-block' })
      lk.append('h3').text('The black letters')
      var rl = lk.append('div').at({ class: 'sh-rec sh-rec-short' })
      LETTER_SHORT.forEach(function(it){
        var d = rl.append('div')
        d.append('span').at({ class: 'mk mk-l' }).text(it[0])
        d.append('span').text(it[1])
      })
    }
    // the rest of the panels mount further down the page when index.html has their divs (exits and street
    // orientation after the 3D model; the track-access table after the concourse plans)
    function mount(id){
      var m = d3.select('#' + id)
      if (!m.node()) return root.append('div')
      m.selectAll('*').remove(); m.classed('narrow', NARROW)
      return m
    }
    var hs = mount('sch-street')
    drawEntrances(hs.append('div').at({ class: 'sch-html' }))
    drawKey(hs.append('div').at({ class: 'sch-html sch-key' }))
    if (!NARROW) { LOC = LOC_WIDE; LOC.k = (W - 2 * LOC.left) / (LOC.x1 - LOC.x0); drawLocator(hs.append('svg').at({ class: 'loc' }), D, W, true) } // the full figure width
    else {
      // phones: the same map in two stacked, overlapping panels, west (11th to 8th Ave) over east (8th to 6th Ave)
      var wn = hs.node().clientWidth || 360
      ;[[-905, -120], [-250, 640]].forEach(function(xr, i){
        var k = (wn - 8) / (xr[1] - xr[0])
        LOC = { x0: xr[0], x1: xr[1], y0: -96, y1: 290, k: k, left: 4, top: i ? 22 : 46, id: 'n' + i }
        drawLocator(hs.append('svg').at({ class: 'loc loc-n' }), D, wn, i === 0)
      })
    }
    drawReach(mount('sch-reach').append('div').at({ class: 'sch-html' }))
  }

  // ==========================================================================
  // ZOOM: the route from the 1 2 3 to the pit, and on phones down to tracks 1 to 12, at two to three times the
  // scale of the cutaway. A copy of the drawing, cropped; labels cut by the crop are dropped, and text, markers and
  // strokes keep about their size in the main drawing.
  function drawZoom(svg, ax){
    // the crop: the IRT SUBWAY door, R135, the Hilton Passageway, the link and the pit, with the pit in the middle
    var pts = [P(186, 2, 'pit'), P(262, 82, 'lower'), P(258, 104, 'lower'), P(182, 94, 'lower'), P(214, 2, 'pit')]
    var x0 = d3.min(pts, function(p){ return p[0] }) - 14, x1 = d3.max(pts, function(p){ return p[0] }) + 16
    var y0 = d3.min(pts, function(p){ return p[1] }) - 34, y1 = d3.max(pts, function(p){ return p[1] }) + 14
    var pc = P(200, 38, 'pit')[0], half = Math.max(pc - x0, x1 - pc)
    if (!NARROW) { x0 = pc - half; x1 = pc + half }
    var cw = x1 - x0, chh = y1 - y0
    var wrapW = root.node().clientWidth || W
    var outW = NARROW ? Math.min(wrapW, 420) : Math.min(wrapW - 24, 1200)
    var z = outW / cw
    var box = root.append('div').at({ class: 'sch-zoom' })
    box.append('h3').text(NARROW ? 'The route, closer' : 'The route from the 1 2 3 to the pit, closer')
    var row = box.append('div').at({ class: 'sch-zoom-row' })
    var z2 = row.append('svg').at({ class: 'cut cut-zoom' }).attr('viewBox', [x0, y0, cw, chh].map(r1).join(' ')).st({ maxWidth: outW + 'px' })
    z2.node().appendChild(svg.select('defs').node().cloneNode(true))
    var cl = ax.node().cloneNode(true)
    z2.node().appendChild(cl)
    var k = 1.12 / z
    var ot = ax.node().querySelectorAll('text'), ct = cl.querySelectorAll('text')
    for (var i = ot.length - 1; i >= 0; i--) {
      var o = ot[i], c = ct[i]
      var inGlyph = o.closest && o.closest('.glyph')
      var bb = null
      try { bb = o.getBBox() } catch (e) { bb = null }
      var tr = o.getAttribute('transform')
      var inside = bb && bb.width > 0 && !tr && bb.x >= x0 + 2 && bb.x + bb.width <= x1 - 2 && bb.y >= y0 + 2 && bb.y + bb.height <= y1 - 2
      if (inGlyph) continue
      if (!inside) { c.parentNode.removeChild(c); continue }
      var fs = parseFloat(getComputedStyle(o).fontSize) || 12
      c.style.fontSize = (fs * k) + 'px'
      c.style.strokeWidth = (2 * k) + 'px'
      // the first line stays on its anchor; the rest close up with the smaller type
      var tsp = c.querySelectorAll('tspan')
      for (var j = 0; j < tsp.length; j++) { var dy = parseFloat(tsp[j].getAttribute('dy')); if (dy) tsp[j].setAttribute('dy', r1(dy * k * 100) / 100) }
      // text anchored at its start or end shrinks toward that anchor, which is where its leader points
    }
    // markers and glyph groups keep their screen size, around their own origin
    cl.querySelectorAll('.glyph').forEach(function(gq){
      var t = gq.getAttribute('transform') || ''
      if (/translate\(/.test(t) && !/scale\(/.test(t)) gq.setAttribute('transform', t + ' scale(' + r1(1.15 / z * 100) / 100 + ')')
    })
    // the route numbers are placed again for this scale, next to their own spots
    cl.querySelectorAll('.glyph.step, .steplead').forEach(function(e){ e.parentNode.removeChild(e) })
    cl.querySelectorAll('circle').forEach(function(c){ if (!(c.closest && c.closest('.glyph'))) { var r = parseFloat(c.getAttribute('r')) || 2; c.setAttribute('r', r1(Math.max(r * 1.3 / z, 1.2 / z * 2) * 100) / 100) } })
    // the zoom's own names, at the size of the main drawing's labels
    var lab = d3.select(z2.node()).append('g')
    var L = [
      [263, 134, 'upper', '1 2 3 platforms', 'end', [-14, -4]],
      [257, 108, 'upper', 'IRT SUBWAY door', 'end', [-8, -4]],
      [251, 86, 'lower', 'R135', 'middle', [0, 22]],
      [222, 88, 'lower', 'Hilton Passageway', 'middle', [0, -9]],
      [193, 24, 'pit', 'The pit', 'end', [-8, 0]],
      [206, 76, 'lower', 'Link', 'start', [10, 4]],
      NARROW ? null : [236, 160, 'lower', 'LIRR Concourse', 'middle', [0, 4]],
      [256, 106, 'lower', 'Down one flight from the IRT SUBWAY door', 'end', [-12, -40]]
    ]
    L.forEach(function(l){
      if (!l) return
      var q = P(l[0], l[1], l[2]), x = q[0] + l[5][0] / z, y = q[1] + l[5][1] / z
      if (x < x0 || x > x1 || y < y0 || y > y1) return
      lab.append('text').at({ x: r1(x * 100) / 100, y: r1(y * 100) / 100, class: 'ann b halo', textAnchor: l[4] }).st({ fontSize: (12.5 * k) + 'px', strokeWidth: (2.4 * k) + 'px' }).text(l[3])
    })
    // the doors in walking order: 11 and 12 in the link, then 9 and 10 and 7 and 8 on the pit's west wall
    ;[[195, 80, 'lower', '11 | 12', -26, -24], [194.5, 66, 'pit', '9 | 10', -22, 0], [194.5, 52, 'pit', '7 | 8', -14, 16]].forEach(function(d){
      var q = P(d[0], d[1], d[2]), w = 40 * k, h = 15 * k, gx = q[0] + d[4] * k - w, gy = q[1] + d[5] * k - h / 2
      lab.append('path').at({ d: 'M' + [q[0], q[1]].map(r1) + 'L' + [gx + w, gy + h / 2].map(r1), stroke: '#1d3a6e', strokeWidth: 1, fill: 'none' })
      lab.append('circle').at({ cx: r1(q[0]), cy: r1(q[1]), r: r1(1.8 * k * 100) / 100, fill: '#1d3a6e' })
      lab.append('rect').at({ x: r1(gx * 100) / 100, y: r1(gy * 100) / 100, width: r1(w * 100) / 100, height: r1(h * 100) / 100, fill: '#1d3a6e' })
      lab.append('text').at({ x: r1((gx + w / 2) * 100) / 100, y: r1((gy + h * .78) * 100) / 100, textAnchor: 'middle' }).st({ fontSize: (11.5 * k) + 'px', fontWeight: 700, fill: '#fff' }).text(d[3])
    })
    // route numbers 1 to 6, each beside its spot with a short leader
    var ZM = { 1: [256, 112, 'upper', 16, -6], 2: null, 3: [254, 91, 'lower', 18, 8], 4: [228, 86, 'lower', 0, 18], 5: [201, 76, 'lower', 24, -14], 6: [200, 44, 'pit', 26, 4] }
    STEPS.forEach(function(st){
      if (st.n > 6) return
      var zm = ZM[st.n], p = zm ? P(zm[0], zm[1], zm[2]) : stepAt(st), off = zm ? [zm[3], zm[4]] : [16, 0]
      if (p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) return
      var mx = p[0] + off[0] * k, my = p[1] + off[1] * k
      if (Math.hypot(off[0], off[1]) > 15) { lab.append('path').at({ d: 'M' + [p[0], p[1]].map(r1) + 'L' + [mx, my].map(r1), stroke: C.r123, strokeWidth: 1.1, fill: 'none' }); lab.append('circle').at({ cx: r1(p[0]), cy: r1(p[1]), r: r1(2.2 * k * 100) / 100, fill: C.r123 }) }
      var m = stepMarker(lab, [mx, my], st.n, 'r'); m.attr('transform', m.attr('transform') + ' scale(' + r1(k * 100) / 100 + ')')
    })
    z2.st({ height: 'auto' })
  }

  // ==========================================================================
  // LOCATOR: flat plan, 11th Ave to 6th Ave, 29th to 35th St (wide layout only)
  var LOC_WIDE = { x0: -905, x1: 640, y0: -96, y1: 300, k: 0.8, left: 22, top: 58, id: 'w' }, LOC = LOC_WIDE
  function Lp(x, y){ return [LOC.left + (x - LOC.x0) * LOC.k, LOC.top + (LOC.y1 - y) * LOC.k] }
  function drawLocator(svg, D, VW, first){
    var w = (LOC.x1 - LOC.x0) * LOC.k, h = (LOC.y1 - LOC.y0) * LOC.k
    var inX = function(x){ return x >= LOC.x0 && x <= LOC.x1 }
    svg.attr('viewBox', [0, 0, VW, Math.ceil(LOC.top + h + 14)].join(' '))
    if (NARROW) svg.st({ width: '100%', height: 'auto' })
    var g = svg.append('g')
    g.append('clipPath').at({ id: 'ps-loc-clip-' + LOC.id }).append('rect').at({ x: LOC.left, y: LOC.top, width: w, height: h })
    var m = g.append('g').at({ clipPath: 'url(#ps-loc-clip-' + LOC.id + ')' })
    m.append('rect').at({ x: LOC.left, y: LOC.top, width: w, height: h, fill: C.road })
    var keyTags = { msg: 1, penn2: 1, penn1: 1, farley: 1, macys: 1, hy10: 1, hy15: 1, hy30: 1, hy35: 1, hy50: 1, hy55: 1, hyshops: 1, shed: 1, mw1: 1, mw2: 1, mw4: 1, mw5: 1, mweugene: 1, mwpendry: 1 }
    D.buildings.buildings.forEach(function(b){
      var tags = b.tags || []
      var key = tags.some(function(t){ return keyTags[t] })
      var hotel = tags.indexOf('hotelpenn') >= 0, vessel = tags.indexOf('vessel') >= 0
      b.poly.forEach(function(poly){
        var d = poly.map(function(ring){ return 'M' + ring.map(function(p){ return Lp(p[0], p[1]).map(r1).join(',') }).join('L') + 'Z' }).join('')
        m.append('path').at({ d: d, fill: hotel ? 'url(#ps-hatch)' : vessel ? '#b9a58a' : key ? C.bldgDark : C.bldg, stroke: hotel ? '#b9b2a2' : 'none', fillRule: 'evenodd' })
      })
    })
    D.paths.features.forEach(function(f){
      if (f.kind !== 'highline' && f.kind !== 'connector') return
      var pts = f.line || f.poly
      m.append('path').at({ d: 'M' + pts.map(function(p){ return Lp(p[0], p[1]).map(r1).join(',') }).join('L'), fill: 'none', stroke: C.highline, strokeWidth: f.kind === 'connector' ? 2.2 : 3.4, strokeDasharray: f.kind === 'connector' ? '4 2' : null, strokeLinecap: 'round' })
    })
    var pb = [Lp(0, 156), Lp(274, 0)]
    m.append('rect').at({ x: pb[0][0], y: pb[0][1], width: pb[1][0] - pb[0][0], height: pb[1][1] - pb[0][1], fill: 'none', stroke: C.ink, strokeWidth: 1.6 })
    ;[[-699, 202]].forEach(function(p){ var q = Lp(p[0], p[1]); bullet(m, q[0], q[1], '7', C.seven, NARROW ? 8.2 : 6.5) })
    // street names inside the map, on the roadbeds
    ;[['30th St', -79.3, -450], ['31st St', 0, -232], ['32nd St', 77.2, 430], ['33rd St', 156, -450], ['34th St', 240.8, -450]].forEach(function(s){
      var sx = s[2]
      if (NARROW) { if (s[0] === '32nd St' || LOC.x1 < 0) return; sx = 470 }
      var p = Lp(sx, s[1])
      m.append('text').at({ x: p[0], y: p[1] + 3.5, class: 'street-name halo', textAnchor: 'middle' }).text(s[0])
    })
    // taxis and buses, same spots as on the street level (low confidence)
    function chip(x, y, txt, bg, fg){
      var fs = 11, p = Lp(x, y), w = txt.length * fs * .65 + 8, h = fs + 3.5
      signBox(m, p[0] - w / 2, p[1] - h / 2, w, h, bg, [{ t: txt, x: w / 2, y: h / 2 + fs * .36, anchor: 'middle', size: fs, fill: fg }])
    }
    // phones: the east panel carries them, nudged clear of the Garden label and the panel edge
    if (NARROW && LOC.x1 > 600) {
      chip(300, 44, 'TAXI' + DAG, '#f5c400', '#111'); chip(-142, 4, 'TAXI' + DAG, '#f5c400', '#111')
      chip(130, 241, 'M34 SBS' + DAG, '#3a3a3a', '#fff'); chip(-165, 241, 'M34 SBS' + DAG, '#3a3a3a', '#fff'); chip(-6, -40, 'M20' + DAG, '#3a3a3a', '#fff')
    }
    if (!NARROW) {
      chip(8, 112, 'TAXI' + DAG, '#f5c400', '#111'); chip(268, 52, 'TAXI' + DAG, '#f5c400', '#111'); chip(-142, 4, 'TAXI' + DAG, '#f5c400', '#111')
      chip(130, 241, 'M34 SBS' + DAG, '#3a3a3a', '#fff'); chip(-200, 241, 'M34 SBS' + DAG, '#3a3a3a', '#fff'); chip(-6, -40, 'M20' + DAG, '#3a3a3a', '#fff')
    }
    m.append('rect').at({ x: LOC.left, y: LOC.top, width: w, height: h, fill: 'none', stroke: '#bbb' })

    ;[['11th Ave', -823], ['10th Ave', -548.7], ['9th Ave', -274.4], ['8th Ave', 0], ['7th Ave', 274.2], ['6th Ave', 548.6]].forEach(function(a){
      if (!inX(a[1] - 20) || !inX(a[1] + 20)) return
      var p = Lp(a[1], LOC.y1)
      g.append('text').at({ x: p[0], y: p[1] - 6, textAnchor: 'middle', class: 'ave-name' }).text(a[0])
    })
    var lab = [
      { t: ['Madison Square', 'Garden'], at: [104, 74], cls: 'bldg-b' },
      { t: ['Farley Building'], at: [-144, 94], cls: 'bldg-b' },
      { t: ['Moynihan Train Hall', 'and post office'], at: [-144, 72], cls: 'bldg', lh: 12 },
      { t: ['Herald Sq.'], at: [596, 205], cls: 'bldg' },
      { t: ['One Penn', 'Plaza'], at: [138, 204], cls: 'bldg', lh: 12 },
      { t: ['11 Penn', 'Plaza'], at: [338, 44], cls: 'bldg', lh: 12 },
      { t: ['Hotel', 'Pennsylvania', 'site'], at: [352, 136], cls: 'bldg', lh: 12 },
      { t: ['Manhattan West'], at: [-411, 92], cls: 'bldg-b' },
      { t: ['Hudson Yards'], at: [-632, 166], cls: 'bldg-b', anchor: 'end' },
      { t: ['Vessel'], at: [-728, 2], cls: 'bldg' },
      { t: ['34 St–Hudson Yards'], at: [-683, 200], cls: 'bldg', anchor: 'start' },
      { t: ['High Line'], at: [-878, -46], cls: 'bldg-b', anchor: 'start' },
      { t: ['Spur'], at: [-566, -46], cls: 'bldg' },
      { t: ['Moynihan Connector'], at: [-418, -24], cls: 'bldg', anchor: 'start' }
    ]
    if (NARROW) {
      lab = lab.filter(function(d){ return d.t[0] !== 'Spur' && d.t[0] !== '11 Penn' && d.t[0] !== 'One Penn' && d.t[0] !== 'Farley Building' && !(LOC.x1 < 0 && /Moynihan Train/.test(d.t[0])) })
      lab = lab.map(function(d){
        if (d.t[0] === 'Moynihan Train Hall') return { t: ['Moynihan', 'Train Hall'], at: [-144, 92], cls: 'bldg-b', lh: 12 }
        if (d.t[0] === 'Herald Sq.') return { t: ['Herald Sq.'], at: [632, 205], cls: 'bldg', anchor: 'end' }
        return d
      })
    }
    lab.forEach(function(d){
      if (!inX(d.at[0])) return
      var p = Lp(d.at[0], d.at[1])
      mtext(g, p[0], p[1], d.t, d.cls, { anchor: d.anchor || 'middle', lh: d.lh || 13 })
    })
    // Penn Station tag on the outline of the station block
    var tg = Lp(0, 0)
    if (inX(0) && inX(100)) { var pw = 88, ph = 16; signBox(g, tg[0] + 1, tg[1] - ph, pw, ph, C.ink, [{ t: 'Penn Station', x: pw / 2, y: 12, anchor: 'middle', size: 11.5 }]) }
    if (inX(352)) letterNote(g, Lp(NARROW ? 300 : 352, 283), 'F', NARROW ? "Macy's" : "Macy's, a long block east of 7th Ave")
    if (inX(-760)) letterNote(g, Lp(-760, 50), 'G', '')
    // the cutaway's street letters, so a corner on this map can be matched to the list above
    ;[[NARROW ? 226 : 228, NARROW ? 104 : 96, 'A'], [-62, 40, 'B'], [92, 112, 'C'], [NARROW ? 172 : 196, 157, 'D'], [NARROW ? 465 : 428, 108, 'E']].forEach(function(q){ if (inX(q[0])) letterMarker(g, Lp(q[0], q[1]), q[2]) })
    if (LOC.x1 < 0) { var pe = Lp(LOC.x1, 40); g.append('path').at({ d: 'M' + [pe[0] - 2, pe[1]].map(r1) + 'l-9,-6v12Z', fill: C.ink }); mtext(g, pe[0] - 14, pe[1] + 4, ['Penn Station'], 'bldg-b', { anchor: 'end' }) }
    // the street entrances, numbered and colored as in the list above (positions at the corner or doorway)
    var ENT_AT = {
      1: [[262, 12]], 2: [[262, 72]], 3: [[262, 144]], 4: [[290, 84]], 5: [[226, 146]], 6: [[262, 230]],
      7: [[200, 222]], 8: [[12, 12], [12, 144]], 9: [[-24, 12], [-24, 146], [-92, 6], [-190, 150]]
    }
    if (NARROW) { ENT_AT[2] = [[262, 70]]; ENT_AT[3] = [[266, 144]]; ENT_AT[4] = [[306, 92]]; ENT_AT[5] = [[226, 150]]; ENT_AT[7] = [[200, 198]]; ENT_AT[8] = [[-6, 14], [-6, 150]]; ENT_AT[9] = [[-42, 150], [-150, 150]] }
    ENTR_LIST.forEach(function(e, i){
      ;(ENT_AT[i + 1] || []).forEach(function(q){ if (inX(q[0])) entMarker(g, Lp(q[0], q[1]), i + 1, e[0]) })
    })
    if (first) g.append('text').at({ x: LOC.left, y: 20, class: 'hed' }).text('THE NEIGHBORHOOD')
    if (!(LOC.x1 > 600)) return
    var na = g.append('g').at({ transform: 'translate(' + [LOC.left + w - (NARROW ? 20 : 30), LOC.top + h - 36] + ')' })
    na.append('path').at({ d: 'M0,-14L5,4L0,0L-5,4Z', fill: C.ink })
    na.append('text').at({ y: 18, textAnchor: 'middle', class: 'tiny halo' }).st(NARROW ? { fontSize: '11px' } : {}).text('Uptown')
  }

  // ==========================================================================
  // STREET LEVEL
  function drawStreet(g, B){
    var l = 'street', e = EXT.street
    g.append('clipPath').at({ id: 'ps-street-clip' }).append('path').at({ d: pathOf(rectPts(e.x[0], e.y[0], e.x[1], e.y[1]), l) })
    var c = g.append('g').at({ clipPath: 'url(#ps-street-clip)' })
    c.append('path').at({ d: pathOf(rectPts(e.x[0], e.y[0], e.x[1], e.y[1]), l), fill: C.block })
    ;[
      rectPts(-400, -11, 400, 11), rectPts(-400, 146, 400, 166), rectPts(-400, 226, 400, 256),
      rectPts(274, 70, 400, 84),
      rectPts(-286, -40, -262, 300), rectPts(-14, -40, 14, 300), rectPts(262, -40, 287, 300)
    ].forEach(function(r){ c.append('path').at({ d: pathOf(r, l), fill: C.road }) })
    c.append('path').at({ d: pathOf(rectPts(14, 147, 262, 165), l), fill: '#eef1e4' })   // Plaza33
    ;['msg', 'penn2', 'penn1', 'penn11', 'penn5', 'farley', 'hotelpenn'].forEach(function(t){
      ;(B[t] || []).forEach(function(b){
        b.poly.forEach(function(poly){
          c.append('path').at({ d: poly.map(function(ring){ return pathOf(ring, l) }).join(''), fill: t === 'hotelpenn' ? 'url(#ps-hatch)' : t === 'msg' ? C.msg : C.bldg, stroke: t === 'hotelpenn' ? '#b9b2a2' : '#fff', strokeWidth: .8, fillRule: 'evenodd' })
        })
      })
    })
    // Moynihan hall (street level) and the post office front on 8th Ave
    c.append('path').at({ d: pathOf(rectPts(-152, 19, -38, 134), l), fill: C.westTint, stroke: C.west, strokeWidth: 1 })
    c.append('path').at({ d: pathOf(rectPts(-38, 36, -30, 119), l), fill: '#e1dccf', stroke: '#a39a86', strokeWidth: .6 })
    g.append('path').at({ d: [0, 1, 2, 3].map(function(i){ return 'M' + P(-37.5 + i * 2.3, 37, l).map(r1) + 'L' + P(-37.5 + i * 2.3, 118, l).map(r1) }).join(''), stroke: '#8f8470', strokeWidth: .6 })
    // avenue traffic direction
    function chev(x, y0, y1){ line(c, [P(x, y0, l), P(x, y1, l)], null, { stroke: '#9a9a9a', strokeWidth: 1.2, markerEnd: 'url(#ps-arrow)', opacity: .7 }) }
    chev(274, 214, 176); chev(0, 60, 96)
  }

  // ==========================================================================
  // UPPER CONCOURSES
  function concPoly(g, pts, l, kind){
    var fill = { njt: C.njtTint, lirr: C.lirrTint, west: C.westTint }[kind] || C.conc
    var stroke = { njt: C.njt, lirr: C.lirr, west: C.west }[kind] || C.concStroke
    return g.append('path').at({ d: pathOf(pts, l), fill: fill, stroke: stroke, strokeWidth: 1 })
  }
  // 8th Ave Concourse platform gates [x, platform, kind] (vertical.truth §4):
  // the W and E gates are reversible escalators, not stairs; track 17 is a
  // stair (whether it also has an escalator is disputed, so none is drawn).
  var MAIN_GATES = [[85, 2, 'escalator'], [53, 3, 'escalator'], [85, 3, 'escalator'],
    [52, 4, 'escalator'], [88, 4, 'escalator'], [52, 5, 'escalator'], [88, 5, 'escalator'], [52, 6, 'escalator'], [88, 6, 'escalator'],
    [52, 7, 'escalator'], [88, 7, 'escalator'], [52, 8, 'escalator'], [88, 8, 'escalator'], [55, 9, 'stair']]
  // NJ Transit platform doors [x, platform, kind, where] (vertical.truth §1e,
  // njt.truth M3-M6). Pit west wall x 194.5 (B escalators), east wall 205.5
  // (A escalators); 5/6 is stair only, 7/8 escalator only; 11/12 leave from
  // the short Level A hall north of the pit.
  var NJT_GATES = [
    [193.5, 1, 'escalator'], [195.5, 1, 'stair'], [204.5, 1, 'escalator'], [206.5, 1, 'stair'],
    [193.5, 2, 'escalator'], [195.5, 2, 'stair'], [204.5, 2, 'escalator'], [206.5, 2, 'stair'],
    [194.5, 3, 'stair'], [194.5, 4, 'escalator'], [194.5, 5, 'escalator'], [210, 5, 'stair'],
    [195, 6, 'escalator'], [197, 6, 'stair'], [206.5, 6, 'stair']
  ]
  // NJ Transit upper hall (Level B), njt.truth §1.2
  var NJT_HALL = [[168.5, 5], [168.5, 75], [228, 75], [228, 57], [225, 52.7], [220, 46.7], [217, 39.6], [216, 31.5], [216, 23], [235, 23], [235, 14], [204, 14], [204, 5]]
  // the pit and its NE lobe (vertical.truth §1a)
  var PIT = [[194.5, 7], [205.5, 7], [205.5, 53], [218, 53], [218, 65], [205.5, 65], [205.5, 70], [194.5, 70]]
  function drawUpper(g){
    var l = 'upper'
    concPoly(g, rectPts(131, 75, 259, 85), l)                    // corridor to 7th Ave & 32nd St
    concPoly(g, rectPts(32, 24, 131, 125), l)                    // 8th Ave Concourse
    concPoly(g, [[34, 110], [16, 132], [24, 140], [44, 120]], l)  // diagonal to 8th & 33rd
    concPoly(g, [[34, 40], [22, 26], [30, 18], [44, 28]], l)      // diagonal to 8th & 31st
    concPoly(g, NJT_HALL, l, 'njt')                              // NJT 7th Ave Concourse
    var k = NARROW ? .6 : 1
    MAIN_GATES.forEach(function(s){ vmark(g, P(s[0], PY[s[1]], l), s[2], C.mid, k) })
    // NJ Transit's track elevators P1A-P5A, on the hall's west wall
    ;[1, 2, 3, 4, 5].forEach(function(n){ vmark(g, P(167, PY[n], l), 'elevator', C.njt, k * .85) })
    draw123(g, l)
  }
  // The 1/2/3 at 7th Ave: platforms about 15 ft below the street, near the
  // upper level's depth (INDEX N2). Fig 14-9 positions (subway123.truth §1.1).
  function draw123(g, l){
    var y1 = EXT[l].y[1] - 1
    g.append('path').at({ d: pathOf(rectPts(258.6, 58, 289.4, y1), l), fill: '#f4e4e2', stroke: C.r123, strokeWidth: .6 })
    ;[[259, 262, 100.4], [270.5, 278.4, 62.4], [285, 289, 110]].forEach(function(p){
      g.append('path').at({ d: pathOf(rectPts(p[0], p[2], p[1], y1), l), fill: '#d3cdbf', stroke: '#b9b2a2', strokeWidth: .5 })
    })
    ;[264.5, 268.5, 280.5, 283.5].forEach(function(x){
      g.append('path').at({ d: pathOf([[x, 50], [x, y1]], l, false), stroke: C.r123, strokeWidth: NARROW ? 1 : 1.3, fill: 'none' })
    })
    // a downtown 1 at the platform, front car (dark) at the 32nd St end
    for (var i = 0; i < 5; i++) {
      var a = 101 + i * 15.6, b = Math.min(a + 15, y1)
      if (a >= y1) break
      g.append('path').at({ d: pathOf(rectPts(263.3, a, 265.7, b), l), fill: i ? '#8c8c8c' : '#333', stroke: '#fff', strokeWidth: .4 })
    }
    var zz = []
    for (var j = 0; j <= 8; j++) zz.push([256 + 36 * j / 8, y1 + (j % 2 ? 4 : 0)])
    g.append('path').at({ d: pathOf(zz, l, false), fill: 'none', stroke: '#fff', strokeWidth: 3.5 })
  }

  // ==========================================================================
  // LOWER CONCOURSES
  function drawLower(g){
    var l = 'lower'
    concPoly(g, rectPts(229, 164, 240, 210), l, 'lirr')           // passage up to 34th St
    concPoly(g, rectPts(145, 164, 156, 192), l, 'lirr')           // stairs up to One Penn Plaza
    concPoly(g, rectPts(-52, 26, -26, 166), l, 'west')            // West End Concourse
    concPoly(g, rectPts(-26, 146, 242, 164), l, 'lirr')           // LIRR Concourse
    concPoly(g, rectPts(118, 90, 137, 146), l, 'lirr')            // Central Corridor
    concPoly(g, rectPts(137, 90, 184, 146), l, 'lirr')            // LIRR ticketing block
    concPoly(g, rectPts(79, 82, 246, 90), l)                      // Hilton Passageway, on the 32nd St line
    concPoly(g, rectPts(53, 0, 79, 146), l)                       // Exit Concourse
    concPoly(g, rectPts(196, 70, 207, 82), l, 'njt')              // NJT's short Level A hall to the pit
    // 1/2/3 fare control areas at Level A: R135 (south) and R138 (north)
    ;[rectPts(246, 83, 262, 105), rectPts(262, 97, 281, 104), rectPts(242, 156, 270, 169)].forEach(function(r){
      g.append('path').at({ d: pathOf(r, l), fill: '#f6dcda', stroke: C.r123, strokeWidth: .9 })
    })
    drawPit(g)
  }
  // The pit, NJ Transit's track floor: half a level above the Hilton
  // Passageway and half a flight below the ticket hall. Drawn as a raised
  // block on the lower plate.
  function drawPit(g){
    var n = PIT.length
    for (var i = 0; i < n; i++) {
      var a = PIT[i], b = PIT[(i + 1) % n]
      var south = a[1] === b[1] && b[0] > a[0], east = a[0] === b[0] && b[1] > a[1]
      if (!south && !east) continue
      var pts = [P(a[0], a[1], 'pit'), P(b[0], b[1], 'pit'), P(b[0], b[1], 'lower'), P(a[0], a[1], 'lower')]
      g.append('path').at({ d: 'M' + pts.map(function(p){ return p.map(r1) }).join('L') + 'Z', fill: south ? '#e9b48c' : '#f0c8a8', stroke: C.njt, strokeWidth: .6 })
    }
    concPoly(g, PIT, 'pit', 'njt')
    // the few steps down from the pit's north end to the Level A hall
    var k = NARROW ? 2 : 3
    for (var j = 1; j <= k; j++) {
      var f = j / (k + 1), y = P(0, 70, 'pit')[1] * (1 - f) + P(0, 70, 'lower')[1] * f
      g.append('path').at({ d: 'M' + [P(196, 70, 'pit')[0], y].map(r1) + 'H' + r1(P(207, 70, 'pit')[0]), stroke: C.njt, strokeWidth: .6 })
    }
  }

  // ==========================================================================
  // TRACK LEVEL
  var TRAIN = { track: 9, x0: -2, x1: 206 }
  // landing groups on the track plate, colored by the concourse they come from
  var LAND = {
    njt:  { color: '#d8651f', name: 'NJ Transit concourse', x: 190 },
    main: { color: '#9b8f73', name: '8th Ave Concourse', x: 84 },
    exit: { color: '#2b2b2b', name: 'Exit Concourse', x: 55 },
    lirr: { color: '#5d7f3e', name: 'LIRR concourses', x: 135 },
    wec:  { color: '#8a6d3b', name: 'West End Concourse', x: -42 },
    moy:  { color: '#c2a370', name: 'Moynihan', x: -95 }
  }
  var LAND_OF = { njt7: 'njt', mezz: 'njt', main: 'main', exit: 'exit', central: 'lirr', lirr_block: 'lirr', lirr: 'lirr', wec: 'wec', moynihan: 'moy' }
  // Every platform landing: layout.json, with the NJ Transit and 8th Ave
  // gates replaced by the truth-file lists above. The WEC's platform links
  // are stairs; Moynihan's are escalators (vertical.truth §4).
  function landings(L){
    var out = []
    L.platform_connections.forEach(function(k){
      if (k.from === 'mezz' || k.from === 'main' || !k.platform) return
      var kind = k.kind
      if (k.from === 'wec' && kind === 'stair+escalator') kind = 'stair'
      if (k.from === 'moynihan') kind = 'escalator'
      // vertical.truth §4: the Exit Concourse links to 9/10 and 11/12 each
      // include one escalator (LIKELY); which side is not sourced, W is drawn
      if (k.from === 'exit' && (k.platform === 5 || k.platform === 6) && k.side === 'W') kind = 'escalator'
      out.push({ grp: LAND_OF[k.from], p: k.platform, x: k.x, kind: kind })
    })
    MAIN_GATES.forEach(function(s){ out.push({ grp: 'main', p: s[1], x: s[0], kind: s[2] }) })
    NJT_GATES.forEach(function(s){ out.push({ grp: 'njt', p: s[1], x: s[0], kind: s[2] }) })
    return out.filter(function(d){ return d.grp })
  }
  function drawTrack(g, L){
    var l = 'track', e = EXT.track
    g.append('clipPath').at({ id: 'ps-track-clip' }).append('path').at({ d: pathOf(rectPts(e.x[0], e.y[0], e.x[1], e.y[1]), l) })
    var c = g.append('g').at({ clipPath: 'url(#ps-track-clip)' })
    L.platforms.forEach(function(p){
      var hw = Math.max(p.width_m, 5) / 2, y = p.y + DY
      c.append('path').at({ d: pathOf(rectPts(p.x0, y - hw, p.x1, y + hw), l), fill: '#d3cdbf' })
    })
    // West throat: tracks 1-16 fan into the two North River Tunnel tubes (they
    // can reach 1-19); LIRR tracks 17-21 lead to the West Side Yard instead.
    L.tracks.forEach(function(t){
      var color = t.id <= 16 ? C.njt : C.lirr
      var east = t.stub ? t.bumper_x : 340
      var pts
      var ty = t.y + DY
      if (t.id <= 16) { var tube = t.id <= 8 ? 75 : 80; pts = [[-310, tube], [-276, tube], [-248, ty], [east, ty]] }
      else pts = [[-310, 146], [-276, 146], [-248, ty], [east, ty]]
      var shared = t.id >= 13 && t.id <= 16
      c.append('path').at({ d: pathOf(pts, l, false), fill: 'none', stroke: color, strokeWidth: t.id <= 4 ? 1.7 : 1.1, strokeDasharray: shared ? '5 3' : null, opacity: shared ? .75 : 1 })
      if (t.stub) line(c, [P(t.bumper_x, ty - 2.4, l), P(t.bumper_x, ty + 2.4, l)], null, { stroke: C.ink, strokeWidth: 2.4 })
    })
    // the two tubes, drawn heavier where they leave the plate
    // hudson.truth A2: twin land tunnels under 32nd St, south tube y 75, north
    // tube y 80; their portal is on the east side of 10th Ave, off the plate
    ;[75, 80].forEach(function(y){ c.append('path').at({ d: pathOf([[-310, y], [-276, y]], l, false), stroke: C.njt, strokeWidth: 3, fill: 'none' }) })
    c.append('path').at({ d: pathOf([[-310, 146], [-276, 146]], l, false), stroke: C.lirr, strokeWidth: 2.4, fill: 'none' })
    // the example train: 8 cars on track 9, front at the 8th Ave end (where it stops is illustrative)
    var t = L.tracks[TRAIN.track - 1], n = 8, len = (TRAIN.x1 - TRAIN.x0) / n, ty3 = t.y + DY
    for (var i = 0; i < n; i++) {
      var x0 = TRAIN.x0 + i * len + .8, x1 = TRAIN.x0 + (i + 1) * len - .8
      var pts = i === 0 ? [[x0 + 6, ty3 - 3], [x1, ty3 - 3], [x1, ty3 + 3], [x0 + 6, ty3 + 3], [x0, ty3]] : rectPts(x0, ty3 - 3, x1, ty3 + 3)
      g.append('path').at({ d: pathOf(pts, l), fill: i === 0 || i === n - 1 ? '#1a2b57' : '#56617a', stroke: '#fff', strokeWidth: .6 })
    }
    // where each concourse's stairs, escalators and elevators reach the
    // platforms. Stair: solid bar across the platform. Escalator: open bar.
    // Elevator: square on the platform's centre line.
    var PL = {}
    L.platforms.forEach(function(p){ PL[p.id] = p })
    var sw = NARROW ? 1.6 : 2.6
    landings(L).forEach(function(k){
      var p = PL[k.p]
      if (!p) return
      var col = LAND[k.grp].color, y = p.y + DY, hw = Math.max(p.width_m, 5) / 2 + 1.2
      if (k.kind === 'elevator') { vmark(g, P(k.x, y, l), 'elevator', col, NARROW ? .6 : .9); return }
      var a = P(k.x, y - hw, l), b = P(k.x, y + hw, l)
      if (k.kind === 'escalator') {
        line(g, [a, b], null, { stroke: col, strokeWidth: sw + 2.2 })
        line(g, [a, b], null, { stroke: '#fff', strokeWidth: sw - .6 })
      } else line(g, [a, b], null, { stroke: col, strokeWidth: sw })
    })
  }

  // ==========================================================================
  // CONNECTIONS between levels
  // dest: the concourse each street entrance leads to (sets the drop-line color)
  var ENTR = [
    { id: '7av32', at: [252, 80.2], to: 'upper', land: [240, 80], dest: 'main' },
    { id: '7av31', at: [254, 16], to: 'upper', land: [232, 18.5], dest: 'njt' },
    { id: 'el618', at: [245, 166], to: 'lower', land: [245, 163], dest: 'r123' },
    { id: 'eeg33', at: [224.1, 151], to: 'lower', land: [224.1, 155], dest: 'lirr' },
    { id: 'lirr34', at: [234.7, 219], to: 'lower', land: [234.7, 208], dest: 'lirr' },
    { id: 'opp33', at: [150.5, 190], to: 'lower', land: [150.5, 189], dest: 'lirr' },
    { id: '8av33msg', at: [21, 135], to: 'upper', land: [20, 135], dest: 'main' },
    { id: '8av31msg', at: [26, 22], to: 'upper', land: [26, 22], dest: 'main' }
  ]
  function destColor(d){ return d === 'njt' ? C.njt : d === 'lirr' ? C.lirr : d === 'west' ? C.west : d === 'r123' ? C.r123 : '#7a705e' }
  function drawConnections(g){
    // the station box (31st to 33rd St) and the two avenue lines, carried down
    // through every underground level so "8th Ave end" can be read anywhere
    ;['upper', 'lower', 'track'].forEach(function(l){
      ;[0, 156].forEach(function(y){ g.append('path').at({ d: pathOf([[0, y], [274, y]], l, false), fill: 'none', stroke: '#b3ac9c', strokeDasharray: '3 3', strokeWidth: .8 }) })
      ;[0, 274].forEach(function(x){
        g.append('path').at({ d: pathOf([[x, EXT[l].y[0]], [x, EXT[l].y[1]]], l, false), fill: 'none', stroke: '#8d8778', strokeDasharray: '5 3', strokeWidth: 1 })
      })
    })
    var levels = ['street', 'upper', 'lower', 'track']
    ;[0, 274].forEach(function(x){
      for (var i = 0; i < 3; i++) line(g, [[P(x, 0, levels[i])[0], P(x, 0, levels[i])[1] + 7], P(x, 0, levels[i + 1])], 'leader-light', { strokeDasharray: '2 3' })
    })
    // Moynihan: escalators drop straight from the hall to tracks 5-16 (one tinted band)
    var edge = P(0, EXT.street.y[0], 'street')[1] + 6
    var m = [[P(-95, 34, 'street')[0], edge], [P(-95, 102, 'street')[0], edge], P(-95, 102, 'track'), P(-95, 34, 'track')]
    // drawn as two thin edges, not a filled band, so it does not read as a solid shaft through the plates
    line(g, [m[0], m[3]], null, { stroke: C.west, strokeWidth: .8, strokeDasharray: '3 2', opacity: .75 })
    line(g, [m[1], m[2]], null, { stroke: C.west, strokeWidth: .8, strokeDasharray: '3 2', opacity: .75 })
    // Moynihan down to the West End Concourse
    line(g, [P(-44, 110, 'street'), P(-44, 110, 'lower')], null, { stroke: C.west, strokeWidth: 1.1 })
    ENTR.forEach(function(e){
      var a = P(e.at[0], e.at[1], 'street'), b = P(e.land[0], e.land[1], e.to), col = destColor(e.dest)
      // the 33rd St subway elevator drops right beside the route's red dashed
      // stair, so it gets a thin solid gray shaft instead of a red dashed line
      var el = e.id === 'el618'
      line(g, [a, b], null, el ? { stroke: '#8a8a8a', strokeWidth: 1 } : { stroke: col, strokeWidth: 1.4, strokeDasharray: '4 2' })
      g.append('rect').at({ x: r1(a[0] - 3.5), y: r1(a[1] - 3.5), width: 7, height: 7, fill: '#fff', stroke: col, strokeWidth: 1.8 })
      g.append('circle').at({ cx: r1(b[0]), cy: r1(b[1]), r: 3.5, fill: col, stroke: '#fff', strokeWidth: 1.4 })
    })
    // One Penn Plaza lobby runs through to a second door on 34th St
    var o1 = P(150.5, 190, 'street'), o2 = P(150.5, 232, 'street')
    line(g, [o1, o2], null, { stroke: C.lirr, strokeWidth: 1.2 })
    g.append('rect').at({ x: r1(o2[0] - 3.5), y: r1(o2[1] - 3.5), width: 7, height: 7, fill: '#fff', stroke: C.lirr, strokeWidth: 1.8 })
    ;[
      [[72, 72, 'upper'], [72, 72, 'lower'], '#777'],     // escalator and stair to the Exit Concourse
      [[219, 65, 'upper'], [205.5, 52, 'pit'], C.njt]     // the ramp, hall to pit
    ].forEach(function(k){
      var a = P(k[0][0], k[0][1], k[0][2]), b = P(k[1][0], k[1][1], k[1][2])
      line(g, [a, b], null, { stroke: k[2], strokeWidth: .9 })
      dot(g, a, 1.8, k[2]); dot(g, b, 1.8, k[2])
    })
    // the five stairs from NJ Transit's upper hall down half a flight into the
    // pit (vertical.truth §1c, njt.truth M9): U1 and U2 on the west corridor
    // (CONFIRMED), U3-U5 on the east side (LIKELY). [upper x, y, pit x, y]
    var k = NARROW ? .55 : .8
    ;[[191, 59, 195.5, 59], [191, 19, 195.5, 19], [209, 63, 209, 62], [207.5, 49, 204.5, 49], [208.5, 17.5, 204.5, 17.5]].forEach(function(u){
      var a = P(u[0], u[1], 'upper'), b = P(u[2], u[3], 'pit')
      line(g, [a, b], null, { stroke: C.njt, strokeWidth: NARROW ? .6 : .8, opacity: .8 })
      vmark(g, a, 'stair', C.njt, k); vmark(g, b, 'stair', C.njt, k)
    })
    // the 32nd St subway exit east of 7th Ave (R137) is closed
    if (!NARROW) {
      var cx = P(318, 86, 'street')
      g.append('rect').at({ x: r1(cx[0] - 4), y: r1(cx[1] - 4), width: 8, height: 8, fill: '#fff', stroke: '#888', strokeWidth: 1.2 })
      g.append('path').at({ d: 'M' + [cx[0] - 2.5, cx[1] - 2.5].map(r1) + 'l5,5M' + [cx[0] + 2.5, cx[1] - 2.5].map(r1) + 'l-5,5', stroke: '#888', strokeWidth: 1.2 })
    }
  }

  // ==========================================================================
  // ROUTE from a downtown 1 to the Dover train on track 9 (subway123.truth
  // §1.7, njt.truth §1.3-1.6, INDEX N2): down the O5/O6 stair to R135, gently
  // downhill west into the Hilton Passageway, south into NJ Transit's short
  // Level A hall, up a few steps into the pit, then down escalator 5B to 9/10.
  var ROUTE = {
    r: [
      [[260.5, 113, 'upper'], [257, 108, 'upper']],
      [[257, 108, 'upper'], [256, 104, 'lower'], 'dash'],              // O5/O6 stair down
      [[256, 104, 'lower'], [254, 91, 'lower'], [246, 86, 'lower'], [201, 86, 'lower'], [201, 70.5, 'lower']],
      [[201, 70.5, 'lower'], [201, 70, 'pit'], [199, 62, 'pit'], [195.5, 62, 'pit']],   // up a few steps
      [[195.5, 62, 'pit'], [195.5, 61, 'track'], 'dash']             // escalator 5B down to tracks 9/10
    ]
  }
  // small arrowhead at the middle of a screen segment, pointing a -> b
  function chevron(g, a, b, color, size){
    var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy)
    if (len < 22) return
    var m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ang = Math.atan2(dy, dx) * 180 / Math.PI, k = size || 5.5
    g.append('path').at({ d: 'M' + k + ',0L' + (-k) + ',' + (-k * .85) + 'L' + (-k * .45) + ',0L' + (-k) + ',' + (k * .85) + 'Z',
      transform: 'translate(' + m.map(r1) + ') rotate(' + r1(ang) + ')', fill: color, stroke: '#fff', strokeWidth: 1, strokeLinejoin: 'round' })
  }
  function drawRoutes(g){
    var gc = g.append('g'), gl = g.append('g'), gh = g.append('g')
    ;[['r', C.r123]].forEach(function(rc){
      ROUTE[rc[0]].forEach(function(seg){
        var dash = seg[seg.length - 1] === 'dash'
        var pts = seg.filter(function(s){ return s !== 'dash' }).map(function(s){ return P(s[0], s[1], s[2]) })
        var sw = dash ? (NARROW ? 1.6 : 2.2) : (NARROW ? 2.2 : 3)
        line(gc, pts, null, { stroke: '#fff', strokeWidth: sw + 4, strokeLinejoin: 'round', strokeLinecap: 'round' })
        line(gl, pts, null, { stroke: rc[1], strokeWidth: sw, strokeLinejoin: 'round', strokeDasharray: dash ? '5 3' : null })
        for (var i = 1; i < pts.length; i++) chevron(gh, pts[i - 1], pts[i], rc[1], NARROW ? 4 : 5.5)
      })
    })
  }

  // Steps of the worked example. at: route point; m: marker offset (px).
  // tx/ty: text position in px (wide layout), anchor. Steps 1-3 stack in the
  // right column; ab: the text sits under the track plate.
  // Sources: subway123.truth §1.7 and §1.9 (car, doorway, R135, ramp
  // direction), njt.truth §1.3-1.6 and vertical.truth §1d-1e (pit, steps,
  // 11/12 doors, escalators 2A/2B).
  // Markers carry the numbers of the seven-step walk told below the drawing (concourse.js) and in the 3D walk,
  // so marker N here is step N there.
  var STEPS = [
    { k: 'r', n: 1, at: [260.5, 113, 'upper'], m: [20, 2], mn: [12, -8] },
    { k: 'r', n: 2, at: null, m: [14, 0], mn: [11, 0] },
    { k: 'r', n: 3, at: [254, 91, 'lower'], m: [16, 6], mn: [12, 10] },
    { k: 'r', n: 4, at: [226, 86, 'lower'], m: [0, -14], mn: [0, -14] },
    // 5 and 6 sit off the narrow pit, in the open plate south-east of it, on short leaders, so the pit and its
    // stairs stay visible
    { k: 'r', n: 5, at: [201, 78, 'lower'], m: [40, 8], mn: [-16, -16], lead: true },
    { k: 'r', n: 6, at: [205, 40, 'pit'], m: [46, 32], mn: [36, 22], lead: true },
    { k: 'r', n: 7, at: [195.5, 61, 'track'], m: [18, 16], mn: [13, 12] }
  ]
  // thin red leader from a route point to its offset marker, with a dot on the route
  function stepLead(g, p, m){
    line(g, [p, [p[0] + m[0] * .7, p[1] + m[1] * .7]], null, { stroke: C.r123, strokeWidth: 1.1 }).classed('steplead', true)
    dot(g, p, NARROW ? 1.8 : 2.2, C.r123).classed('steplead', true)
  }
  // marker 2 sits halfway down the O5/O6 stair, between the upper and lower plates
  function stepAt(st){
    if (st.n !== 2) return P(st.at[0], st.at[1], st.at[2])
    var a = P(257, 108, 'upper'), b = P(256, 104, 'lower')
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  }
  // the short version, in the right column of the cutaway and under it on phones
  var SUMMARY = [
    [1, 'Front car of a downtown 1 (car 4 on a 2 or 3)'],
    [2, 'Through the IRT SUBWAY door, down one flight'],
    [3, 'Turnstiles, then right, gently down into the Hilton Passageway'],
    [4, 'Walk west about 45 m (150 ft)'],
    [5, 'Turn left, then up a few steps into the pit'],
    [6, 'Find your door, walking south'],
    [7, 'Down to the platform. The front of the train is west']
  ]
  // Find your track: the doors in the order a walker meets them coming south from the Hilton Passageway
  // (njt.truth M3, M6; INDEX). Right = the west wall when walking south. Escalator sides follow the A/B letters.
  var TRACK_KEY = [
    ['11\u2009|\u200912', 'In the link, before the steps up. Escalator 6B and a stair on the right, a stair on the left.', 'In the link, before the steps up', 'In the link'],
    ['9\u2009|\u200910', 'First in the pit. Escalator 5B on the right, a stair door by the ramp on the left.', 'First in the pit, escalator 5B', 'First, 5B'],
    ['7\u2009|\u20098', 'Escalator 4B on the right.', 'Escalator 4B', '4B'],
    ['5\u2009|\u20096', 'A stair on the right. No escalator.', 'Stair only', 'Stair only'],
    ['3\u2009|\u20094', 'Escalator 2B and a stair' + DAG + ' on the right, escalator 2A on the left.', 'Escalators 2B and 2A, a stair' + DAG, '2B and 2A'],
    ['1\u2009|\u20092', 'Last, at the south end. Escalator 1B and a stair on the right, 1A on the left.', 'Last, escalators 1B and 1A', 'Last, 1B']
  ]
  // compact door list under step 6 of the right column: two doors per row, in walking order
  function trackKey(g, x, y){
    TRACK_KEY.forEach(function(r, i){
      var cx = x + (i % 2) * 104, cy = y + Math.floor(i / 2) * 18
      var cg = g.append('g').at({ class: 'glyph', transform: 'translate(' + r1(cx) + ',' + r1(cy) + ')' })
      cg.append('rect').at({ width: 40, height: 15, fill: '#1d3a6e' })
      cg.append('text').at({ x: 20, y: 11.8, textAnchor: 'middle' }).st({ fontSize: 11.5, fontWeight: 700, fill: '#fff' }).text(r[0])
      mtext(g, cx + 42, cy + 11, [r[3]], 'small', { halo: false })
    })
    return y + 2 * 18 + 14
  }
  function wrapLines(txt, w){ // about 6.3 px per character at the ann size
    var n = Math.floor(w / 6.4), words = txt.split(' '), out = [], cur = ''
    words.forEach(function(wd){ if (cur && (cur + ' ' + wd).length > n) { out.push(cur); cur = wd } else cur = cur ? cur + ' ' + wd : wd })
    if (cur) out.push(cur)
    return out
  }
  var ROUTE_NAME = { r: 'From the 1, 2, 3' }
  function stepText(s){ return s.lines.join(' ').replace(/\*\*/g, '') }
  // route tag: a route-colored marker plus the line bullets ("From the (1)(2)(3)")
  function routeTag(g, x, y, k, anchor){
    var tg = g.append('g').at({ class: 'glyph rtag' })
    var color = k === 'r' ? C.r123 : C.ace, chars = k === 'r' ? ['1', '2', '3'] : ['A', 'C', 'E']
    var t = tg.append('text').at({ x: 0, y: 4, class: 'ann b' }).text('From the')
    var tw = t.node().getComputedTextLength()
    chars.forEach(function(ch, i){ bullet(tg, tw + 13 + i * 17, 0, ch, color, 7.5) })
    var w = tw + 13 + 2 * 17 + 8
    tg.at({ transform: 'translate(' + r1(anchor === 'end' ? x - w : x) + ',' + r1(y) + ')' })
    return w
  }

  // ==========================================================================
  // ANNOTATIONS, wide layout. Returns the lowest y used.
  function drawAnnotations(g, L){
    var s = 'street', u = 'upper', lo = 'lower', t = 'track'

    // ---- level names in the left margin
    ;[
      ['street', 'STREET', ['Moynihan Train Hall,', 'in the Farley Building,', 'is at street level.']],
      ['upper', 'UPPER CONCOURSES', ['About 15 feet down' + DAG + '. NJ', 'Transit’s ticket hall is here,', 'at about the depth of the', '1 2 3 platforms.']],
      ['lower', 'LOWER CONCOURSES', ['About 30 feet down. The', '1 2 3 turnstiles open onto', 'this level. NJ Transit’s pit', 'is half a level higher.']],
      ['track', 'TRACKS', ['The rails are 39 to 58 feet', 'below the street. 21 tracks', 'on 11 platforms.']]
    ].forEach(function(d){
      var y = topY(d[0]) + 12
      g.append('text').at({ x: 24, y: r1(y), class: 'lvl-name' }).text(d[1])
      mtext(g, 24, y + 16, d[2], 'lvl-sub', { lh: 13.5 })
    })
    // avenue names on the back edge of each underground plate
    ;['upper', 'lower', 'track'].forEach(function(l){
      ;[['8th Ave', 0], ['7th Ave', 274]].forEach(function(a){
        var back = l === 'track' || a[1] > 0, p = P(a[1], EXT[l].y[back ? 1 : 0], l)
        mtext(g, p[0] + (a[1] ? 5 : -5), p[1] + (back ? 9 : 17), [a[0]], 'ave-ref', { anchor: a[1] ? 'start' : 'end' })
      })
    })

    // ---- compass and route title along the top
    var cy = 20, mid = 640
    var tw = g.append('text').at({ x: r1(mid - 24), y: r1(cy), class: 'hed', textAnchor: 'end' }).text('WEST · 8TH AVE').node().getBBox()
    var te = g.append('text').at({ x: r1(mid + 24), y: r1(cy), class: 'hed', textAnchor: 'start' }).text('7TH AVE · EAST').node().getBBox()
    var ya = cy - 4.5, xw = tw.x - 60, xe = te.x + te.width + 60
    line(g, [[tw.x - 10, ya], [xw + 8, ya]], null, { stroke: C.njt, strokeWidth: 2 })
    line(g, [[te.x + te.width + 10, ya], [xe - 8, ya]], null, { stroke: C.ink, strokeWidth: 1.4 })
    g.append('path').at({ d: 'M' + [xw, ya].map(r1) + 'l11,-5v10Z', fill: C.njt })
    g.append('path').at({ d: 'M' + [xe, ya].map(r1) + 'l-10,-4.5v9Z', fill: C.ink })
    line(g, [[mid, cy - 13], [mid, cy + 3]], null, { stroke: C.ink, strokeWidth: 1 })
    g.append('text').at({ x: 24, y: 52, class: 'hed' }).text('FROM THE 1 2 3 TO YOUR NJ TRANSIT TRAIN')
    var rx = 24
    ;['r'].forEach(function(k){
      var mk = stepMarker(g, [rx + 9, 71], 1, k); mk.select('text').text('')
      rx += 24 + routeTag(g, rx + 24, 71, k) + 14
    })

    // ---- STREET plate
    var msg = P(106, 66, s)
    letterMarker(g, [msg[0] - 66, msg[1] - 4], 'C')
    mtext(g, msg[0] - 54, msg[1], ['Madison Square Garden'], 'bldg-b', { anchor: 'start' })
    mtext(g, msg[0] - 54, msg[1] + 13, ['round wall'], 'bldg', { anchor: 'start' })
    textAt(g, -95, 88, s, ['**Moynihan Train Hall**'], 'conc')
    textAt(g, -95, 62, s, ['Amtrak, LIRR · 5 a.m. to 1 a.m.'], 'conc-sub', 'middle', 12)
    textAt(g, -214, 60, s, ['Farley Building'], 'bldg', 'middle', 12)
    textAt(g, 96, 206, s, ['One Penn Plaza'], 'bldg')
    textAt(g, 214, 52, s, ['Two Penn', 'Plaza'], 'bldg', 'middle', 11)
    ;[['W 31st St', 0], ['W 33rd St', 156], ['W 34th St', 241]].forEach(function(d){
      textAt(g, -262, d[1], s, [d[0]], 'street-name', 'middle', 12, 0, 3.5)
    })
    var ang = angOf('street')
    ;[['9th Ave', -274, 200], ['8th Ave', 0, 200], ['7th Ave', 274, 196]].forEach(function(d){
      var p = P(d[1], d[2], s)
      g.append('text').at({ transform: 'translate(' + p.map(r1) + ') rotate(' + ang + ')', y: 3.5, class: 'street-name halo', textAnchor: 'middle' }).text(d[0])
    })

    // 7th Ave side: entrances in a column right of the plate, each naming the
    // concourse its stairs lead to (line color matches the drop line)
    var colX = 1100, prevBot = 28
    ;[
      { at: [234.7, 219], name: '34th St near 7th Ave', to: 'LIRR entrance → LIRR, tracks 13–21', dest: 'lirr', types: ['stair', 'escalator', 'elevator'] },
      { at: [245, 166], name: '7th Ave & 33rd St, NW corner', to: 'Subway elevator → 1 2 3, LIRR Concourse', dest: 'r123', types: ['elevator'] },
      { at: [224.1, 151], name: '33rd St near 7th Ave', to: 'East End Gateway → LIRR, tracks 13–21', dest: 'lirr', types: ['stair', 'escalator'] },
      { at: [252, 80.2], name: '7th Ave & 32nd St', to: ['Main entrance → corridor to the', '8th Ave Concourse'], dest: 'main', types: ['stair', 'escalator', 'elevator'] },
      { at: [318, 86], name: '32nd St east of 7th Ave', to: 'Subway exit, closed', dest: 'closed', types: [] },
      { at: [254, 16], name: '7th Ave & 31st St', to: 'NJ Transit entrance → its ticket hall', dest: 'njt', types: ['stair', 'escalator', 'elevator'] }
    ].forEach(function(e){
      var p = P(e.at[0], e.at[1], s)
      var y = prevBot + 22
      var tos = [].concat(e.to)
      var tt = mtext(g, colX, y, ['**' + e.name + '**'].concat(tos), 'ann', { anchor: 'start', lh: 13.5 })
      tos.forEach(function(_, i){ lineColor(tt, i + 1, e.dest === 'closed' ? '#888' : destColor(e.dest)) })
      var lpts = [p, [colX - 6, y - 4]]
      if (e.at[0] === 252) { var eP = P(304, 128, s); lpts.splice(1, 0, [colX - 12, eP[1] + 12]) }
      line(g, lpts, e.dest === 'closed' ? 'leader-light' : 'leader')
      var bb = tt.node().getBBox(), w1 = tt.select('tspan').node().getComputedTextLength()
      picto(g, bb.x + w1 + 6, bb.y + 2, e.types)
      prevBot = y + 13.5 * tos.length
    })
    // One Penn Plaza lobby, above the plate
    var opp = P(150.5, 232, s)
    var ot = mtext(g, 806, 56, ['**One Penn Plaza lobby' + DAG + '**', 'doors on 33rd and 34th Sts', '→ LIRR Concourse'], 'ann', { anchor: 'start', lh: 13.5 })
    lineColor(ot, 2, C.lirr)
    line(g, [opp, [opp[0], 86]], 'leader')
    // 8th Ave corners: one block above the plate; leaders run up 8th Ave
    var eb = mtext(g, 520, 56, ['**8th Ave & 31st St, 8th Ave & 33rd St**', 'Garden corners → 8th Ave Concourse', 'Across 8th Ave, Moynihan doors'], 'ann', { anchor: 'start', lh: 13.5 })
    lineColor(eb, 1, destColor('main')); lineColor(eb, 2, C.west)
    var ebb = eb.node().getBBox()
    picto(g, ebb.x + eb.select('tspan').node().getComputedTextLength() + 6, ebb.y + 2, ['stair', 'escalator'])
    ;[[21, 135, 20, 214], [26, 22, 20, 214]].forEach(function(c, i){
      var a = P(c[0], c[1], s), up = P(c[2], c[3], s)
      line(g, [a, [up[0] + i * 6, up[1]], [up[0] + i * 6, ebb.y + ebb.height + 2]], 'leader')
    })
    ;[[-30, 128], [-30, 27]].forEach(function(c, i){
      var pm = P(c[0], c[1], s), up = P(-22, 236, s)
      g.append('rect').at({ x: r1(pm[0] - 3.5), y: r1(pm[1] - 3.5), width: 7, height: 7, fill: C.west, stroke: '#fff', strokeWidth: 1 })
      line(g, [pm, [up[0] + i * 6, up[1]], [up[0] + i * 6, ebb.y + ebb.height + 2]], 'leader', { stroke: C.west })
    })
    // Moynihan mid-block doors on 31st and 33rd Sts
    ;[[-142, 19, 'Moynihan door', 0], [-133, 134, 'Moynihan door, rideshare' + DAG, 1]].forEach(function(d){
      var p = P(d[0], d[1], s)
      g.append('rect').at({ x: r1(p[0] - 3.5), y: r1(p[1] - 3.5), width: 7, height: 7, fill: C.west, stroke: '#fff', strokeWidth: 1 })
      mtext(g, p[0] - 8, p[1] + (d[3] ? -4 : 4), [d[2]], 'callout', { anchor: 'end' })
    })

    // taxis and buses (positions from the 2022 NJT map and OSM, low confidence)
    function taxi(x, y, unv){
      var p = P(x, y, s), w = unv ? 37 : 31
      w += 6; signBox(g, p[0] - w / 2, p[1] - 8, w, 15, '#f5c400', [{ t: 'TAXI' + (unv ? DAG : ''), x: w / 2, y: 11.5, anchor: 'middle', size: 11, fill: '#111' }])
    }
    function bus(x, y, txt){
      var p = P(x, y, s), w = txt.length * 7.2 + 8
      signBox(g, p[0] - w / 2, p[1] - 8, w, 15, '#3a3a3a', [{ t: txt, x: w / 2, y: 11.5, anchor: 'middle', size: 11, fill: '#fff' }])
    }
    taxi(8, 100, 1); taxi(268, 60, 1); taxi(-112, 2, 1)
    bus(60, 241, 'M34 SBS' + DAG); bus(-150, 241, 'M34 SBS' + DAG); bus(10, -12, 'M20' + DAG)

    // wrong-exit letters on the street plate, each with a one-line callout
    letterNote(g, P(228, 96, s), 'A', 'Glass canopy, lit sign', true)
    letterNote(g, P(-62, 40, s), 'B', 'Columns, wide steps', true)
    letterNote(g, P(196, 157, s), 'D', 'Glass box on a car-free plaza', true)
    letterNote(g, P(304, 128, s), 'E', 'Boarded-up site', true)

    // ---- UPPER plate
    textAt(g, 36, 152, u, ['**8th Ave Concourse**, under the Garden'], 'conc-sub', 'start', 12)
    textAt(g, 150, 85, u, ['Krispy Kreme'], 'conc-sub', 'start', 12, 0, -3)
    textAt(g, 146, 118, u, ['**NJ Transit 7th Ave Concourse**'], 'conc-sub', 'start', 12).st({ fill: C.njt })
    line(g, [P(198, 108, u), P(198, 78, u)], 'leader', { stroke: C.njt })
    A(g, { at: [221, 42, u], d: [34, 12], lines: ['ticket windows'], cls: 'conc-sub', light: true, elbow: [20, 0] })
    // departure board: video walls at both ends of the 8th Ave Concourse
    var bp = P(44, 74, u)
    var bx = 470, by = topY(u) + 14
    boardGlyph(g, bx, by)
    line(g, [[bx + 116, by + 30], [bp[0] - 2, bp[1]]], 'leader-light')
    mtext(g, bx + 58, by - 4, ['Board, redrawn' + DAG], 'tiny', { anchor: 'middle' })
    // track sign glyph, hung over the W escalator to tracks 11 and 12
    var ss = P(52, 80.3, u), sx = 596, sy = botY(u) - 39
    signBox(g, sx, sy, 48, 29, '#1d3a6e', [{ t: '11 | 12', x: 24, y: 12.5, anchor: 'middle', size: 11.5 }, { t: 'West', x: 24, y: 25, anchor: 'middle', size: 11, bold: false }])
    line(g, [[sx + 40, sy + 8], ss], 'leader-light')
    mtext(g, sx, sy - 4, ['Track sign' + DAG], 'tiny', { anchor: 'start' })
    // Moynihan escalators: sentence with a leader to the brown drop band
    var mb = P(-95, 40, u)
    mtext(g, 426, topY(u) + 14, ['Moynihan’s escalators go', 'straight down to tracks 5 to 16.'], 'small', { anchor: 'end', lh: 12 })
    line(g, [[430, topY(u) + 15], [mb[0] - 2, topY(u) + 15]], 'leader', { stroke: C.west })

    // ---- LOWER plate
    textAt(g, -20, 70, lo, ['West End', 'Concourse'], 'conc', 'start', 12)
    textAt(g, 84, 40, lo, ['Exit', 'Concourse'], 'conc', 'start', 12)
    // west of the hall-to-pit stairs and the East End Gateway drop
    // centred in the open stretch of the LIRR Concourse between the WEC track-sign leader and the 19/EXIT sign
    textAt(g, 12, 155, lo, ['**LIRR Concourse**', 'under 33rd St'], 'conc-sub', 'middle', 12, 0, 3.5)
    // under the passageway band, so it does not stack onto "LIRR tickets" above it
    textAt(g, 132, 86, lo, ['Hilton Passageway'], 'conc-sub', 'middle', 12, 0, 13)
    textAt(g, 142, 124, lo, ['LIRR tickets'], 'conc-sub', 'middle', 11, 0, 3)
    A(g, { at: [194.5, 9, 'pit'], d: [-12, 38], lines: ['**The pit**, NJ Transit’s mezzanine, half', 'a level above the Hilton Passageway'], cls: 'conc-sub', anchor: 'end', light: true, lh: 12, stroke: C.njt, side: 'top' })
    // WEC track sign, hung at the WEC's north end
    var wq = P(-52, 150, lo), wsx = wq[0] - 56, wsy = topY(lo) + 2
    signBox(g, wsx - 3, wsy, 34, 28, '#0a4ea2', [{ t: '17', x: 14, y: 16, anchor: 'middle', size: 15, fill: '#ffd200' }, { t: 'Track', x: 14, y: 25, anchor: 'middle', size: 11, bold: false }])
    mtext(g, wsx - 2, wsy + 10, [DAG], 'tiny', { anchor: 'end' })   // sign colors are unsourced
    line(g, [[wsx + 28, wsy + 12], P(-48, 150, lo)], 'leader-light')
    // LIRR track and exit signs, hung in the LIRR Concourse. They sit in the
    // clear corridor between the Exit Concourse drop (x 72) and the
    // hall-to-pit stairs (x 191); the note goes left of the Exit drop.
    var lq = P(62, 160, lo), lsx = lq[0] - 4, lsy = topY(lo) - 21
    signBox(g, lsx, lsy, 22, 17, '#ffcc00', [{ t: '19', x: 11, y: 13, anchor: 'middle', size: 12, fill: '#111' }])
    signBox(g, lsx + 25, lsy, 32, 17, '#00843d', [{ t: 'EXIT', x: 16, y: 12.5, anchor: 'middle', size: 11 }])
    mtext(g, lsx + 57, lsy + 12, [DAG], 'tiny', {})
    line(g, [[lsx + 25, lsy + 17], lq], 'leader-light')
    var xd = P(72, 72, lo)[0]
    letterMarker(g, [xd - 14, lsy + 8], 'I')
    mtext(g, xd - 27, lsy + 6, ['Green exit signs' + DAG, 'mean the LIRR'], 'callout', { anchor: 'end', lh: 12 })
    A(g, { at: [-52, 40, lo], d: [-84, 8], lines: ['The West End Concourse and Moynihan', 'reach tracks 5 to 21, **never 1 to 4.**'], anchor: 'end', light: true, lh: 13 })

    // ---- TRACK plate
    L.platforms.forEach(function(p){
      var q = P(320, p.y + DY, t), a = p.tracks[0], b = p.tracks[1]
      var tt = g.append('text').at({ x: r1(q[0] + 4), y: r1(q[1] + 3.8), class: 'plat-num' }).text(a)
      var w = tt.node().getComputedTextLength()
      if (b) {
        g.append('rect').at({ x: r1(q[0] + 7 + w), y: r1(q[1] - 4), width: 5, height: 8, fill: '#c9c2b2' })
        g.append('text').at({ x: r1(q[0] + 15 + w), y: r1(q[1] + 3.8), class: 'plat-num' }).text(b)
      }
    })
    var tq2 = P(320, 160, t)
    mtext(g, tq2[0] + 4, tq2[1] - 2, ['**Tracks**, by platform'], 'tiny', {})
    ;[
      { a: 0.5, b: 24, lines: ['**NJ Transit only**. These', 'tracks dead-end at 7th Ave.'], color: C.njt },
      { a: 29, b: 79, lines: ['**NJ Transit and Amtrak**'], color: C.njt },
      { a: 83.5, b: 107, lines: ['**Amtrak, LIRR and,**', '**sometimes, NJ Transit**'], color: C.njt, dash: true },
      { a: 111, b: 149.5, lines: ['**LIRR only**'], color: C.lirr }
    ].forEach(function(d){
      var a = P(334, d.a + DY, t), b = P(334, d.b + DY, t), dx = 40
      line(g, [[a[0] + dx, a[1]], [b[0] + dx, b[1]]], null, { stroke: d.color, strokeWidth: 2.4, strokeDasharray: d.dash ? '4 2' : null })
      mtext(g, (a[0] + b[0]) / 2 + dx + 7, (a[1] + b[1]) / 2 + 4 - (d.lines.length - 1) * 6, d.lines, 'small', { lh: 12 })
    })
    var tr = L.tracks[TRAIN.track - 1]
    var f0 = P(TRAIN.x0, tr.y + DY, t), f1 = P(TRAIN.x1, tr.y + DY, t)
    mtext(g, f0[0] - 6, f0[1] - (NARROW ? 2 : 13), ['**Front car**', 'of a train on track 9'], 'small', { anchor: 'end', lh: 12 }) // above the platform row, clear of the stair glyphs
    mtext(g, f1[0] + 8, f1[1] - 2, ['**Last car**'], 'small', { anchor: 'start' })
    var hb = P(258, -4, t)
    letterMarker(g, hb, 'H')
    mtext(g, hb[0] + 12, hb[1] + 4, ['A bumper block means you face east'], 'callout', {})
    // landing-group labels along the front edge of the track plate
    // each label hangs below the plate on a thin leader that runs up to the
    // group's first landing
    var ly = botY(t) + 15
    ;[['moy', -95, PY[3], 'Moynihan', 'middle', 0], ['wec', -36, PY[3], 'West End', 'middle', 0], ['exit', 55, PY[1], 'Exit Conc.', 'end', 0],
      ['main', 85, PY[2], '8th Ave Concourse', 'start', 0], ['njt', 194.5, PY[1], 'NJ Transit pit', 'middle', 0]].forEach(function(d){
      var gp = LAND[d[0]], a = P(d[1], d[2] - 4, t), f = P(d[1], -14, t)
      var lx = f[0] + (d[4] === 'end' ? 3 : d[4] === 'start' ? -3 : 0)
      mtext(g, lx, ly + d[5], [d[3]], 'land', { anchor: d[4], fill: gp.color })
      line(g, [a, [f[0], ly - 10 + d[5]]], null, { stroke: gp.color, strokeWidth: 1 })
    })
    mtext(g, P(-292, -14, t)[0] + 4, ly, ['Where each concourse reaches the platforms'], 'land', { anchor: 'start', fill: '#555' })
    // key to the stair, escalator and elevator marks, in the left margin
    var ky = topY(t) + 70
    ;[['stair', 'Stairs'], ['escalator', 'Escalators'], ['elevator', 'Elevators']].forEach(function(d, i){
      vmark(g, [30, ky + i * 15 - 4], d[0], C.ink)
      mtext(g, 42, ky + i * 15, [d[1]], 'lvl-sub', { halo: false })
    })
    // west throat
    var nw = P(-310, 77.5, t)
    line(g, [[nw[0] - 2, nw[1]], [nw[0] - 26, nw[1]]], null, { stroke: C.njt, strokeWidth: 3 })
    g.append('path').at({ d: 'M' + [nw[0] - 38, nw[1]].map(r1) + 'l12,-6v12Z', fill: C.njt })
    mtext(g, nw[0] - 8, nw[1] + 17, ['North River Tunnels', 'to **New Jersey**.', 'Portal at 10th Ave'], 'small', { anchor: 'end', lh: 12 })
    var ny = P(-310, 146, t)
    line(g, [[ny[0] - 2, ny[1]], [ny[0] - 18, ny[1] - 14]], null, { stroke: C.lirr, strokeWidth: 2.4 })
    mtext(g, ny[0] - 14, ny[1] - 20, ['West Side Yard (LIRR storage)'], 'small', { anchor: 'start' })
    var ne = P(196, 162, t)
    // ends short of the red drop to track 9
    var dropX = P(195.5, 61, t)[0]
    mtext(g, Math.min(ne[0], dropX - 12), ne[1] - 4, ['East River Tunnels to Queens (Amtrak, LIRR) →'], 'tiny', { anchor: 'end' })
    // the direction arrow under the plate
    var ay = ly + 34, ax0 = 470
    line(g, [[880, ay], [ax0 + 10, ay]], null, { stroke: C.njt, strokeWidth: 4 })
    g.append('path').at({ d: 'M' + [ax0, ay] + 'l16,-9v18Z', fill: C.njt })
    mtext(g, ax0 + 26, ay - 9, ['**Trains to New Jersey leave this way**'], 'ann', { anchor: 'start' })

    // ---- numbered route: markers on the drawing, the short steps as a list in the right column
    var colBot = prevBot + 30
    STEPS.forEach(function(st){
      var p = stepAt(st)
      if (st.lead) stepLead(g, p, st.m)
      stepMarker(g, [p[0] + st.m[0], p[1] + st.m[1]], st.n, st.k)
    })
    var sx = 1104, sy = Math.max(prevBot + 34, 0)
    routeTag(g, sx, sy - 14, 'r', 'start')
    sy += 12
    SUMMARY.forEach(function(r){
      var ls = wrapLines(r[1], W - sx - 34)
      stepMarker(g, [sx + 8.5, sy - 4], r[0], 'r')
      mtext(g, sx + 24, sy, ls, 'ann', { lh: 14.5 })
      sy += ls.length * 14.5 + 5
      // step 6: the doors in walking order, right under it
      if (r[0] === 6) sy = trackKey(g, sx + 24, sy - 9) + 15
    })
    return ay + 52
  }

  // ==========================================================================
  // ANNOTATIONS, narrow layout: markers and short names only
  function drawNarrow(g, L){
    var s = 'street', u = 'upper', lo = 'lower', t = 'track'
    // compass
    mtext(g, 6, 16, ['← WEST · 8TH AVE'], 'hed-n', { fill: C.njt })
    mtext(g, 6, 30, ['Trains leave this way to New Jersey'], 'tiny-n', {})
    mtext(g, W - 6, 16, ['7TH AVE · EAST →'], 'hed-n', { anchor: 'end' })
    ;[['street', 'STREET', ''], ['upper', 'UPPER CONCOURSES', 'about 15 ft down' + DAG + ', 1 2 3 platforms'],
      ['lower', 'LOWER CONCOURSES', 'about 30 ft, pit half a level up'], ['track', 'TRACKS', 'rails 39 to 58 ft down']].forEach(function(d){
      // the level name, then its depth on a line of its own, both above the plate
      var y = topY(d[0]) - (d[2] ? 20 : 6)
      mtext(g, 6, y, [d[1]], 'lvl-n', { halo: true, back: 1 })
      if (d[2]) mtext(g, 6, y + 14, [d[2]], 'tiny-n', { back: 1 })
    })
    var ang = angOf('street')
    ;[['8th Ave', 0, 200], ['7th Ave', 274, 122]].forEach(function(d){
      var p = P(d[1], d[2], s)
      g.append('text').at({ transform: 'translate(' + p.map(r1) + ') rotate(' + ang + ')', y: 3, class: 'tiny-n halo', textAnchor: 'middle' }).text(d[0])
    })
    ;[['31st St', 0, 120], ['33rd St', 156, -50], ['34th St', 241, -50]].forEach(function(d){ textAt(g, d[2], d[1], s, [d[0]], 'tiny-n', 'middle', 10, 0, 3) })
    textAt(g, 96, 84, s, ['Madison Square', 'Garden'], 'name-n', 'middle', 12)
    textAt(g, -84, 90, s, ['Moynihan', 'Train Hall'], 'name-n', 'middle', 11)
    // entrance names, short
    ;[
      [234.7, 219, '34th near 7th', 'end', -8], [224.1, 151, '33rd near 7th', 'end', -8], [248.7, 81.3, '7th & 32nd', 'end', -8], [241, 14.6, '7th & 31st', 'end', -8],
      [21, 135, '8th & 33rd', 'start', 8], [26, 22, '8th & 31st', 'start', 8]
    ].forEach(function(d){
      var p = P(d[0], d[1], s)
      mtext(g, p[0] + d[4], p[1] + 3.5, [d[2]], 'ent-n', { anchor: d[3] })
    })
    textAt(g, 112, 116, u, ['8th Ave Concourse'], 'name-n', 'middle', 11)
    // west of the hall-to-pit stairs, clear of the route and 7th & 31st drops
    textAt(g, 178, 46, u, ['NJ Transit', 'ticket hall'], 'name-n', 'end', 12)
    textAt(g, -39, 92, lo, ['West', 'End'], 'name-n', 'middle', 10)
    textAt(g, 66, 36, lo, ['Exit'], 'name-n', 'middle', 10)
    textAt(g, 150, 155, lo, ['LIRR Concourse'], 'name-n', 'middle', 10, 0, 3)
    textAt(g, 178, 34, 'pit', ['NJT', 'pit'], 'name-n', 'end', 11)
    // tracks
    var a = P(268, 0.5 + DY, t), b = P(286, 149.5 + DY, t)
    // the route's doors and the two ends: 1 and 2, 9 and 10, 11 and 12, at the east end of the tracks
    ;[[1, 2, 0], [9, 10, 5], [11, 12, -5]].forEach(function(pr){
      var ty = (L.tracks[pr[0] - 1].y + L.tracks[pr[1] - 1].y) / 2 + DY, q = P(268, ty, t)
      mtext(g, q[0] + 4, q[1] + 4 + pr[2], [pr[0] + ' | ' + pr[1]], pr[0] === 9 ? 'tiny-n b' : 'tiny-n', { anchor: 'start', halo: true, back: 1.5 })
    })
    mtext(g, b[0] - 2, b[1] - 4, ['Track 21'], 'tiny-n', { anchor: 'end' })
    var tr = L.tracks[TRAIN.track - 1], f0 = P(TRAIN.x0, tr.y + DY, t)
    mtext(g, f0[0] - 4, f0[1] - 6, ['Front'], 'tiny-n b', { anchor: 'end', halo: true, back: 1 })
    ;['street', 'upper', 'lower', 'track'].forEach(function(l){
      var p = P(EXT[l].x[0], EXT[l].y[0], l)
      mtext(g, p[0] + 3, p[1] - 3, ['← To NJ'], 'nj-tag-n', {})
    })
    // letters and steps
    letterMarker(g, P(246, 102, s), 'A'); letterMarker(g, P(-14, 60, s), 'B'); letterMarker(g, P(48, 62, s), 'C')
    letterMarker(g, P(186, 178, s), 'D'); letterMarker(g, P(252, 12, t), 'H'); letterMarker(g, P(14, 128, lo), 'I')
    STEPS.forEach(function(st){
      var p = stepAt(st)
      if (st.lead) stepLead(g, p, st.mn)
      stepMarker(g, [p[0] + st.mn[0], p[1] + st.mn[1]], st.n, st.k)
    })
    // key to the stair, escalator and elevator marks
    var ky = LV.bottom + 22, kx = 6
    ;[['stair', 'Stair'], ['escalator', 'Escalator'], ['elevator', 'Elevator']].forEach(function(d){
      vmark(g, [kx + 6, ky - 4], d[0], C.ink, 1.2)
      var tt = mtext(g, kx + 15, ky, [d[1]], 'tiny-n', { halo: false })
      kx += 15 + tt.node().getComputedTextLength() + 16
    })
    return ky + 6
  }

  // departure board glyph (generic; the current screens are unverified)
  function boardGlyph(g, x, y){
    var w = 116, h = 58
    var s = g.append('g').at({ class: 'glyph board', transform: 'translate(' + [x, y].map(r1) + ')' })
    s.append('rect').at({ width: w, height: h, fill: '#111' })
    ;[['TO', 6, 'start'], ['TRK', 108, 'end']].forEach(function(h){
      s.append('text').at({ x: h[1], y: 12, textAnchor: h[2] }).st({ fontSize: 11, fill: '#aaa', fontWeight: 700, letterSpacing: '.04em' }).text(h[0])
    })
    ;[['Trenton', '#f54f5e', ''], ['Dover', '#28943b', '9'], ['Raritan', '#ff9315', '']].forEach(function(r, i){
      var yy = 25.5 + i * 13
      s.append('rect').at({ x: 6, y: yy - 8, width: 3.5, height: 9, fill: r[1] })
      s.append('text').at({ x: 13, y: yy }).st({ fontSize: 11, fill: '#f2b233' }).text(r[0])
      s.append('text').at({ x: 108, y: yy, textAnchor: 'end' }).st({ fontSize: 11, fill: r[2] ? '#fff' : '#666', fontWeight: 700 }).text(r[2] || '–')
    })
    return s
  }
  function subwaySign(g, x, y, lines, color, sub){
    var s = g.append('g').at({ class: 'glyph subway', transform: 'translate(' + [x, y].map(r1) + ')' })
    s.append('rect').at({ width: 84, height: 22, fill: '#111' })
    s.append('rect').at({ width: 84, height: 1.6, fill: '#fff', opacity: .7 })
    lines.forEach(function(ch, i){ bullet(s, 11 + i * 15, 12, ch, color, 6) })
    s.append('text').at({ x: 79, y: 15, textAnchor: 'end' }).st({ fontSize: 11, fill: '#fff', fontWeight: 700 }).text(sub)
    return s
  }

  // ==========================================================================
  // HTML panels under the drawing: they reflow on phones.
  var RECOVER = [
    ['A', 'If you see a glass canopy and a lit Penn Station sign, you are at 7th Ave and 32nd St, the east end. Traffic on 7th Ave runs downtown.'],
    ['B', 'If you see a columned building with wide steps, you are on 8th Ave, the west end. The steps go up to the post office. The train hall doors are at the 31st and 33rd St corners.'],
    ['C', 'If you see the round wall of Madison Square Garden, the station is under it. Traffic on 8th Ave, its west side, runs uptown.'],
    ['D', 'If you see a glass box with escalators on a plaza without cars, you are on 33rd St near 7th Ave, at the LIRR’s East End Gateway.'],
    ['E', 'If you see a boarded-up construction site, you are across 7th Ave from the station, at the old Hotel Pennsylvania site. Cross 7th Ave and walk west.'],
    ['F', "If you see Macy's, you are at Herald Square, a long block east of 7th Ave. Walk west on 34th St."],
    ['G', 'If you see the Hudson Yards towers or Vessel, you are between 10th and 11th Aves, two long blocks west of Moynihan. Walk east on 31st or 33rd St.'],
    ['H', 'Underground, if you see a bumper block at the end of tracks 1 to 4, you are facing east, toward 7th Ave.'],
    ['I', 'Green exit signs' + DAG + ' mean the LIRR Concourse, along 33rd St on the north side. Blue signs' + DAG + ' mean the West End Concourse, at the 8th Ave end.']
  ]
  // the letters on the narrow cutaway, keyed right under it
  var LETTER_SHORT = [
    ['A', 'Glass canopy and lit sign, 7th Ave and 32nd St'],
    ['B', 'Moynihan Train Hall, columns and wide steps, 8th Ave'],
    ['C', 'Madison Square Garden’s round wall'],
    ['D', 'Glass box on a car-free plaza, 33rd St near 7th Ave'],
    ['H', 'A bumper block: you face east, toward 7th Ave'],
    ['I', 'Green exit signs' + DAG + ' mean the LIRR']
  ]
  var ENTR_LIST = [
    ['njt', '7th Ave & 31st St', 'NJ Transit entrance. Escalators, a stair' + DAG + ' and an elevator lead to NJ Transit’s ticket hall.'],
    ['main', '7th Ave & 32nd St', 'Main entrance. Leads to the corridor to the 8th Ave Concourse, which passes NJ Transit’s ticket hall.'],
    ['r123', '7th Ave & 33rd St, NW corner', 'Subway elevator to the 1 2 3 turnstiles and the LIRR Concourse.'],
    ['closed', '32nd St east of 7th Ave', 'The subway exit here is closed.'],
    ['lirr', '33rd St near 7th Ave', 'East End Gateway. Leads to the LIRR Concourse, tracks 13 to 21.'],
    ['lirr', '34th St near 7th Ave', 'LIRR entrance. Leads to the LIRR Concourse.'],
    ['lirr', 'One Penn Plaza lobby' + DAG, 'Doors on 33rd and 34th Sts. Leads to the LIRR Concourse.'],
    ['main', '8th Ave & 33rd St and 8th Ave & 31st St', 'Garden corners. Lead to the 8th Ave Concourse.'],
    ['west', 'Moynihan Train Hall', 'Doors at 8th Ave & 31st St, 8th Ave & 33rd St, and mid-block on 31st and 33rd Sts. Reaches tracks 5 to 16 directly, never 1 to 4.']
  ]
  // On phones E, F and G fall outside the cropped drawing, so they get their own group.
  function drawKey(h){
    var groups = NARROW
      ? [['How to tell where you are', 'ABCDEFGHI']]
      : [['How to tell where you are', 'ABCDEFGHI']]
    groups.forEach(function(gr){
      var rc = h.append('div').at({ class: 'sh-block' })
      rc.append('h3').text(gr[0])
      var rl = rc.append('div').at({ class: 'sh-rec' })
      RECOVER.filter(function(it){ return gr[1].indexOf(it[0]) >= 0 }).forEach(function(it){
        var d = rl.append('div')
        d.append('span').at({ class: 'mk mk-l' }).text(it[0])
        d.append('span').text(it[1])
      })
    })
  }
  function drawSteps(h){
    // phones: the numbered markers' short steps, as in the desktop right column
    var st = h.append('div').at({ class: 'sh-block' })
    st.append('h3').text('The red numbers')
    var rl = st.append('div').at({ class: 'sh-rec sh-rec-short' })
    SUMMARY.forEach(function(r){
      var d = rl.append('div')
      d.append('span').at({ class: 'mk mk-r' }).text(r[0])
      d.append('span').text(r[1])
    })
    var tk = h.append('div').at({ class: 'sh-block' })
    tk.append('h3').text('Find your track')
    tk.append('p').text('In the order you reach the doors, walking south from the Hilton Passageway:')
    var tl = tk.append('ul').at({ class: 'sh-tk' })
    TRACK_KEY.forEach(function(r){ var li = tl.append('li'); li.append('span').at({ class: 'tk' }).text(r[0]); li.append('span').text(r[1]) })
  }
  function entColor(k){ return k === 'closed' ? '#9a9a9a' : destColor(k) }
  function entMarker(g, p, n, k){
    var m = g.append('g').at({ class: 'glyph ent', transform: 'translate(' + p.map(r1) + ')' })
    m.append('rect').at({ x: -7, y: -7, width: 14, height: 14, fill: entColor(k), stroke: '#fff', strokeWidth: 1.2 })
    m.append('text').at({ y: 4, textAnchor: 'middle', fill: '#fff' }).st({ fontSize: '11px', fontWeight: 700 }).text(n)
    return m
  }
  function drawEntrances(h){
    var en = h.append('div').at({ class: 'sh-block' })
    en.append('h3').text('Street entrances')
    var ul = en.append('ul').at({ class: 'sh-ent' })
    ENTR_LIST.forEach(function(e, i){
      var li = ul.append('li')
      li.append('span').at({ class: 'chip' }).st({ background: entColor(e[0]) }).text(i + 1)
      li.append('b').text(e[1] + '. ')
      li.append('span').text(e[2])
    })
  }
  function drawReach(h){
    var two = h.append('div').at({ class: 'sh-two' })
    var mx = two.append('div').at({ class: 'sh-block' })
    mx.append('h3').text('Which concourse reaches which tracks')
    var rows = [
      ['NJ Transit 7th Ave Concourse', [1, 12], C.njt],
      ['Exit Concourse', [1, 21], C.mid],
      ['8th Ave Concourse', [3, 17], C.mid],
      ['LIRR concourses', [13, 21], C.lirr],
      ['West End Concourse', [5, 21], C.west],
      ['Moynihan Train Hall', [5, 16], C.west]
    ]
    var grid = mx.append('div').at({ class: 'mx' })
    var hr = grid.append('div').at({ class: 'mx-row mx-head' })
    hr.append('div').at({ class: 'mx-lab' }).text('Track')
    for (var k = 1; k <= 21; k++) hr.append('div').at({ class: 'mx-k' }).st({ borderTopColor: k <= 12 ? C.njt : k <= 16 ? C.shared : C.lirr }).text(NARROW && k % 2 === 0 ? '' : k)
    rows.forEach(function(r){
      var row = grid.append('div').at({ class: 'mx-row' })
      row.append('div').at({ class: 'mx-lab' }).text(r[0])
      for (var k = 1; k <= 21; k++) row.append('div').at({ class: 'mx-c' }).st({ background: k >= r[1][0] && k <= r[1][1] ? r[2] : '#f1efe9' })
    })
    mx.append('p').at({ class: 'sh-note' }).text('From the 8th Ave Concourse, tracks 1 and 2 are reached through the Exit Concourse below it. Moynihan reaches tracks 17 to 21 only through the West End Concourse.')
    var dirb = two.append('div').at({ class: 'sh-block' })
    dirb.append('h3').text('Which way the train goes')
    ;[
      'The front car is at the 8th Ave end. On weekdays from 6 a.m. to 8 p.m., the first and last open cars are quiet cars' + DAG + '.',
      'Some NJ Transit trains run east after unloading, empty, to Sunnyside Yard in Queens' + DAG + '. Amtrak trains on tracks 5 to 16 and LIRR trains can leave east.',
      'Where trains stop along the longer platforms of tracks 5 to 12 is not published' + DAG + '.'
    ].forEach(function(t){ dirb.append('p').text(t) })
  }
})()
