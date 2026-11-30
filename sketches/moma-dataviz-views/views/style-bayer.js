// style-bayer: Herbert Bayer homage (World Geo-Graphic Atlas, 1953; Airways to Peace, MoMA 1943).
// An atlas plate: azimuthal equidistant world centred on MoMA with distance rings and air-route spokes,
// proportional circles for where makers come from (MoMA core data-vis shows vs other museums' shows),
// Bayer/Isotype pictorial bars by region, and a row of small world discs, one per show.
window.views = window.views || {}
;(function(){
var BASE = ((document.currentScript && document.currentScript.src) || '').replace(/views\/style-bayer\.js.*$/, '')

window.views['style-bayer'] = function(sel, data){
  var RED = '#d4442a', BLACK = '#1b1b1b', SEA = '#cddfe2', LAND = '#eedfb5', RING = '#ffffff', INK = '#3f5f68'
  var MOMA = [40.761, -73.977]
  var fmt = d3.format(','), pct = d3.format('.0%')
  var REGION = [
    {key: 'na', name: 'north america', cc: ['US', 'CA']},
    {key: 'eu', name: 'europe', cc: 'GB DE FR IT NL CH DK AT ES BE SE NO PL FI IE CZ HU PT GR LU IS SK HR SI RS RO LV EE UA CY RU'.split(' ')},
    {key: 'as', name: 'asia', cc: 'JP CN KR IN TW SG MY TH PK'.split(' ')},
    {key: 'oc', name: 'oceania', cc: ['AU', 'NZ']},
    {key: 'la', name: 'latin america', cc: 'MX BR AR CL CO PE VE UY'.split(' ')},
    {key: 'af', name: 'africa & middle east', cc: 'ZA NG KE CI DZ MA IL LB SY TR GE'.split(' ')}
  ]
  var regionOf = {}
  REGION.forEach(r => r.cc.forEach(c => regionOf[c] = r.key))

  sel.html('').classed('bayer', true)
  sel.append('h3').text('where the makers come from')
  sel.append('div.by-credit').text('after herbert bayer, world geo-graphic atlas, 1953, and airways to peace, moma, 1943')
  var plate = sel.append('div.by-plate')
  var tt = d3.select('body').selectAll('.by-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip by-tt tooltip-hidden').merge(tt)
  function showTT(html){ tt.html(html).classed('tooltip-hidden', false); moveTT() }
  function moveTT(){
    var e = d3.event; if (!e) return
    var x = e.pageX + 14, w = tt.node().offsetWidth
    if (x + w > window.innerWidth - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x) + 'px', top: (e.pageY + 12) + 'px'})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  fetch(BASE + 'data/style-bayer.json').then(r => r.json())
    .then(geo => (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 10px Jost'), document.fonts.load('400 9px Jost')]).catch(() => 0) : Promise.resolve()).then(() => draw(geo))).catch(e => { console.warn('style-bayer', e); sel.remove() })

  function draw(geo){
    var countries = (geo.countries || []).filter(c => c && c.cc && isFinite(c.lat) && isFinite(c.lon))
    var tM = d3.sum(countries, c => c.moma || 0), tO = d3.sum(countries, c => c.other || 0)
    if (!tM) return sel.remove()
    countries.forEach(c => { c.sm = (c.moma || 0) / tM; c.so = tO ? (c.other || 0) / tO : 0 })

    var W = plate.node().getBoundingClientRect().width || 1000
    var wide = W >= 760
    var D = wide ? Math.min(580, Math.round(W * .58)) : W
    var R = D / 2 - 2, cx = D / 2, cy = D / 2

    var proj = d3.geoAzimuthalEquidistant().rotate([-MOMA[1], -MOMA[0]]).clipAngle(179.9)
      .scale(R / Math.PI).translate([cx, cy]).precision(.3)
    var path = d3.geoPath(proj)
    var pxMi = proj.scale() / 3958.8, miToPx = mi => pxMi * mi
    var RINGS = d3.range(2000, 12001, 2000)
    countries.forEach(c => { var p = proj([c.lon, c.lat]); c.tx = p[0]; c.ty = p[1] })

    // proportional circles, area = share of each group's makers (same scale on the map and the inset)
    var k = D * .085 / Math.sqrt(d3.max(countries, c => Math.max(c.sm, c.so)))
    countries.forEach(c => {
      c.rm = c.moma ? Math.max(1.3, k * Math.sqrt(c.sm)) : 0
      c.ro = c.other ? Math.max(1.6, k * Math.sqrt(c.so)) : 0
      c.r = Math.max(c.rm, c.ro)
      if (c.cc == 'US'){ c.fx = c.tx; c.fy = c.ty }
    })

    // europe inset: the same projection, enlarged around the rhine, the way bayer's atlas pulls out a crowded plate
    var FOCUS = [9, 49.5], WIN = 1250
    var Di = wide ? Math.min(W - D - 40, Math.round(D * .72)) : W
    var Ri = Di / 2 - 2, Z = Ri / (WIN * pxMi), fp = proj(FOCUS)
    var ix = wide ? D + 40 + (W - D - 40 - Di) / 2 : 0, iy = wide ? 26 : D + 34
    var ic = Di / 2
    var iproj = d3.geoAzimuthalEquidistant().rotate([-MOMA[1], -MOMA[0]]).clipAngle(179.9)
      .scale(proj.scale() * Z).translate([ic - (fp[0] - cx) * Z, ic - (fp[1] - cy) * Z]).precision(.15)
    var eu = countries.filter(c => c.moma || c.other).map(c => {
      var p = iproj([c.lon, c.lat])
      return Object.assign({}, c, {tx: p[0], ty: p[1], fx: null, fy: null, vx: 0, vy: 0})
    }).filter(c => Math.hypot(c.tx - ic, c.ty - ic) < Ri - 10)
    var inEU = {}; eu.forEach(c => inEU[c.cc] = 1)

    function layout(list){
      list.forEach(c => { c.x = c.tx; c.y = c.ty })
      var sim = d3.forceSimulation(list)
        .force('x', d3.forceX(d => d.tx).strength(.06))
        .force('y', d3.forceY(d => d.ty).strength(.06))
        .force('c', d3.forceCollide(d => d.r + 1.5).strength(1).iterations(6))
        .stop()
      for (var i = 0; i < 600; i++) sim.tick()
      list.forEach(c => { c.x = Math.round(c.x * 10) / 10; c.y = Math.round(c.y * 10) / 10 })   // frozen
    }
    layout(countries); layout(eu)

    function drawSyms(g, list){
      var moved = list.filter(c => Math.hypot(c.x - c.tx, c.y - c.ty) > c.r + 1)
      g.appendMany('line', moved).at({x1: d => d.tx, y1: d => d.ty, x2: d => d.x, y2: d => d.y, stroke: BLACK, 'stroke-width': .6})
      g.appendMany('circle', moved).at({cx: d => d.tx, cy: d => d.ty, r: 1.3, fill: BLACK})
      var sym = g.appendMany('g.sym', list.slice().sort((a, b) => b.r - a.r)).translate(d => [d.x, d.y])
      sym.filter(d => d.rm).append('circle').at({r: d => d.rm, fill: RED, stroke: '#fff', 'stroke-width': .7})
      sym.filter(d => d.ro).append('circle').at({r: d => d.ro, fill: 'none', stroke: BLACK, 'stroke-width': 1.3})
      sym.append('circle').at({r: d => d.r + 3, fill: 'rgba(0,0,0,0)'})
        .on('mouseover', d => showTT(countryHTML(d))).on('mousemove', moveTT).on('mouseout', hideTT)
    }
    var meas = plate.append('svg').at({width: 1, height: 1}).st({position: 'absolute', visibility: 'hidden'}).append('g.by-labels').append('text')
    function measure(str, cls){ meas.attr('class', cls).text(str); return meas.node().getComputedTextLength() || str.length * 6 }
    function overlaps(b, boxes, own){
      return boxes.some(o => o.own != own && !(b.x1 < o.x0 || b.x0 > o.x1 || b.y1 < o.y0 || b.y0 > o.y1))
    }
    // labels, placed after the layout is frozen: boxes may not hit each other, any circle, or the disc's edge
    var big = c => c.rm >= 17 && c.name.length * 5.8 < c.rm * 1.9
    function placeLabels(g, list, cand, boxes, ok){
      var labels = []
      cand.forEach(c => {
        var l1 = c.name, l2 = c.moma + ' · ' + (c.other || 0)
        var w = Math.max(measure(l1, ''), measure(l2, 'by-num')) + 3, h = 25, gp = 3
        var opts = [
          [c.x + c.r + gp, c.y - h / 2, 'start'], [c.x - c.r - gp - w, c.y - h / 2, 'end'],
          [c.x - w / 2, c.y - c.r - gp - h, 'middle'], [c.x - w / 2, c.y + c.r + gp, 'middle'],
          [c.x + c.r * .7 + gp, c.y - c.r * .7 - h, 'start'], [c.x + c.r * .7 + gp, c.y + c.r * .7, 'start'],
          [c.x - c.r * .7 - gp - w, c.y - c.r * .7 - h, 'end'], [c.x - c.r * .7 - gp - w, c.y + c.r * .7, 'end'],
          [c.x + c.r + gp, c.y - h, 'start'], [c.x + c.r + gp, c.y, 'start'], [c.x - c.r - gp - w, c.y - h, 'end'], [c.x - c.r - gp - w, c.y, 'end'],
          [c.x - w * .15, c.y - c.r - gp - h, 'start'], [c.x - w * .85, c.y - c.r - gp - h, 'end'], [c.x - w * .15, c.y + c.r + gp, 'start'], [c.x - w * .85, c.y + c.r + gp, 'end']
        ]
        for (var j = 0; j < opts.length; j++){
          var o = opts[j], b = {x0: o[0], x1: o[0] + w, y0: o[1], y1: o[1] + h, own: c.cc}
          if (ok(b) && !overlaps(b, boxes, c.cc)){
            boxes.push(b)
            labels.push({c, l1, l2, x: o[2] == 'start' ? b.x0 : o[2] == 'end' ? b.x1 : (b.x0 + b.x1) / 2, y: b.y0, anchor: o[2]})
            return
          }
        }
      })
      var lab = g.append('g.by-labels').appendMany('text', labels).at({x: d => d.x, y: d => d.y + 11, 'text-anchor': d => d.anchor})
      lab.append('tspan').text(d => d.l1)
      lab.append('tspan.by-num').at({x: d => d.x, dy: 11}).text(d => d.l2)
      g.appendMany('text.by-us', list.filter(big)).each(function(c){
        var ut = d3.select(this).at({x: c.x, y: c.y + (c.cc == 'US' ? c.rm * .42 : -1), 'text-anchor': 'middle'})
        ut.append('tspan').text(c.name)
        ut.append('tspan').at({x: c.x, dy: 10.5}).text(c.moma + ' · ' + (c.other || 0))
      })
    }
    var circleBoxes = list => list.map(c => ({x0: c.x - c.r, x1: c.x + c.r, y0: c.y - c.r, y1: c.y + c.r, own: c.cc}))
    var inDisc = (b, x0, y0, rr) => [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].every(p => Math.hypot(p[0] - x0, p[1] - y0) < rr)

    // ---- map ----
    var svg = plate.append('svg.by-map').at({width: W, height: wide ? D + 4 : D + 40 + Di})
    var map = svg.append('g')
    map.append('path.sea').datum({type: 'Sphere'}).at({d: path, fill: SEA})
    if (geo.land) map.append('path.land').datum(geo.land).at({d: path, fill: LAND})

    // distance rings from 11 West 53rd Street, every 2,000 miles
    map.append('g.rings').appendMany('circle', RINGS).at({cx, cy, r: miToPx, fill: 'none', stroke: RING, 'stroke-width': d => d == 6000 ? 1.6 : .8})

    // air routes: great circles from moma are straight spokes in this projection
    var routeW = d => Math.max(.5, Math.sqrt(d.moma) * .22)
    map.append('g.routes').appendMany('line', countries.filter(c => c.moma && c.cc != 'US'))
      .at({x1: cx, y1: cy, x2: d => d.tx, y2: d => d.ty, stroke: RED, 'stroke-opacity': .45, 'stroke-width': routeW})

    drawSyms(map.append('g.syms'), countries)
    map.append('rect').at({x: cx - 3, y: cy - 3, width: 6, height: 6, fill: '#fff', stroke: BLACK, 'stroke-width': 1.2})
    // the patch the inset enlarges
    map.append('circle.by-foot').at({cx: fp[0], cy: fp[1], r: Ri / Z, fill: 'none', stroke: BLACK, 'stroke-width': .8, 'stroke-dasharray': '2 2', 'pointer-events': 'none'})

    var boxes = circleBoxes(countries)
    var ANG = Math.PI * .75
    var ringLab = RINGS.map(m => {
      var x = cx + Math.cos(ANG) * miToPx(m), y = cy + Math.sin(ANG) * miToPx(m), w = (fmt(m) + ' mi').length * 5.2
      return {m, x, y, b: {x0: x - w / 2 - 2, x1: x + w / 2 + 2, y0: y - 6, y1: y + 6, own: 'ring'}}
    }).filter(d => !overlaps(d.b, boxes, 'ring'))
    ringLab.forEach(d => boxes.push(d.b))
    var cand = countries.filter(c => !inEU[c.cc] && !big(c) && (c.rm >= 4 || c.ro >= 4 || c.moma >= 6)).sort((a, b) => b.r - a.r)
    placeLabels(map, countries, cand, boxes, b => inDisc(b, cx, cy, R - 4))
    map.append('g.by-ringlabels').appendMany('text', ringLab).at({x: d => d.x, y: d => d.y + 3.5, 'text-anchor': 'middle'})
      .text(d => fmt(d.m) + ' mi').classed('key', d => d.m == 6000)

    // ---- europe inset ----
    var ins = svg.append('g.by-inset').translate([ix, iy])
    ins.append('text.by-head').at({x: wide ? 0 : 0, y: -10}).text('europe, enlarged ' + Math.round(Z) + '×')
    ins.append('clipPath').attr('id', 'by-inset-clip').append('circle').at({cx: ic, cy: ic, r: Ri})
    var ig = ins.append('g').attr('clip-path', 'url(#by-inset-clip)')
    var ipath = d3.geoPath(iproj), mo = iproj.translate()
    ig.append('circle').at({cx: ic, cy: ic, r: Ri, fill: SEA})
    if (geo.land) ig.append('path').datum(geo.land).at({d: ipath, fill: LAND})
    ig.appendMany('circle', RINGS).at({cx: mo[0], cy: mo[1], r: m => miToPx(m) * Z, fill: 'none', stroke: RING, 'stroke-width': d => d == 6000 ? 1.6 : 1})
    ig.appendMany('line', eu.filter(c => c.moma)).at({x1: mo[0], y1: mo[1], x2: d => d.tx, y2: d => d.ty, stroke: RED, 'stroke-opacity': .45, 'stroke-width': routeW})
    drawSyms(ig, eu)
    ins.append('circle').at({cx: ic, cy: ic, r: Ri, fill: 'none', stroke: BLACK, 'stroke-width': .8, 'stroke-dasharray': '2 2'})
    var iboxes = circleBoxes(eu)
    var a0 = Math.atan2(ic - mo[1], ic - mo[0])
    var iring = []
    RINGS.forEach(m => {
      var rr = miToPx(m) * Z, w = (fmt(m) + ' mi').length * 5.2 + 4
      for (var j = 0; j < 40; j++){
        var a = a0 + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 6 / rr
        var x = mo[0] + Math.cos(a) * rr, y = mo[1] + Math.sin(a) * rr
        var b = {x0: x - w / 2, x1: x + w / 2, y0: y - 6, y1: y + 6, own: 'ring'}
        if (inDisc(b, ic, ic, Ri - 6) && !overlaps(b, iboxes, 'ring')){ iboxes.push(b); iring.push({m, x, y}); return }
      }
    })
    var icand = eu.filter(c => !big(c) && (c.moma >= 3 || c.other >= 2)).sort((a, b) => b.r - a.r)
    placeLabels(ins, eu, icand, iboxes, b => inDisc(b, ic, ic, Ri - 3))
    ins.append('g.by-ringlabels').appendMany('text', iring).at({x: d => d.x, y: d => d.y + 3.5, 'text-anchor': 'middle'})
      .text(d => fmt(d.m) + ' mi').classed('key', d => d.m == 6000)

    var inside = c => c.mi <= 6000
    var inM = d3.sum(countries.filter(inside), c => c.moma) / tM
    var inO = tO ? d3.sum(countries.filter(inside), c => c.other) / tO : 0

    // key: right column under the inset when wide, under the inset when narrow
    var key = svg.append('g.by-key').translate(wide ? [ix, iy + Di + 30] : [0, iy + Di + 22])
    var KEY = [
      ['moma core data-vis shows, 1943–2026', fmt(tM) + ' makers · ' + pct(inM) + ' within 6,000 mi'],
      ['other museums’ data-vis shows, 1925–2026', fmt(tO) + ' makers · ' + pct(inO) + ' within 6,000 mi'],
      ['moma, 11 w 53 st · rings every 2,000 mi', 'circle area = share of makers · moma · others']
    ]
    var ky = 0
    KEY.forEach((t, i) => {
      var g = key.append('g').translate([0, ky])
      if (i == 0) g.append('circle').at({cx: 7, cy: 0, r: 6, fill: RED})
      if (i == 1) g.append('circle').at({cx: 7, cy: 0, r: 6, fill: 'none', stroke: BLACK, 'stroke-width': 1.3})
      if (i == 2) g.append('rect').at({x: 4, y: -3, width: 6, height: 6, fill: '#fff', stroke: BLACK, 'stroke-width': 1.2})
      var tx = g.append('text').at({x: 19, y: 4})
      tx.append('tspan').text(t[0]); tx.append('tspan.by-num').at({x: 19, dy: 14}).text(t[1])
      ky += 34
    })
    svg.at({height: Math.max(D + 4, (wide ? iy + Di + 30 : iy + Di + 22) + ky)})

    // ---- pictorial bars by region ----
    var regs = REGION.map(r => {
      var cs = countries.filter(c => regionOf[c.cc] == r.key)
      var m = d3.sum(cs, c => c.moma), o = d3.sum(cs, c => c.other)
      var mi = m ? d3.sum(cs, c => c.moma * c.mi) / m : d3.mean(cs, c => c.mi)
      return {name: r.name, m: m / tM, o: tO ? o / tO : 0, nm: m, no: o, mi: mi, cs}
    })
    var unit = .02
    var bcols = wide ? 2 : 1, bgap = 48
    var colW = (W - bgap * (bcols - 1)) / bcols
    var maxFig = Math.ceil(d3.max(regs, r => Math.max(r.m, r.o)) / unit)
    var fw = Math.max(5, Math.min(11, (colW - 44) / maxFig)), fh = fw * 2.2
    var rowH = 26 + fh * 2 + 8, perCol = Math.ceil(regs.length / bcols)
    var bars = plate.append('svg.by-bars').at({width: W, height: (wide ? 34 : 48) + perCol * rowH}).append('g').translate([0, 8])
    var bh = bars.append('text.by-head').at({x: 0, y: 10})
    bh.append('tspan').text('share of makers by region · one figure = 2%')
    bh.append('tspan').at(wide ? {} : {x: 0, dy: 14}).text((wide ? ' · ' : '') + 'average distance from moma')
    var row = bars.appendMany('g.by-row', regs).translate((d, i) => [Math.floor(i / perCol) * (colW + bgap), (wide ? 34 : 48) + (i % perCol) * rowH])
    row.append('text.by-rname').at({x: 0, y: 0}).text(d => d.name)
    row.append('text.by-rmi').at({x: colW - 4, y: 0, 'text-anchor': 'end'}).text(d => d.mi ? '~' + fmt(Math.round(d.mi / 100) * 100) + ' mi' : '')
    ;[['m', RED, 8], ['o', BLACK, 8 + fh + 4]].forEach(spec => {
      var g = row.append('g').translate([0, spec[2]])
      g.each(function(d){
        var n = d[spec[0]] / unit, whole = Math.floor(n), part = n - whole
        var gg = d3.select(this)
        d3.range(Math.ceil(n)).forEach(j => {
          var f = gg.append('g').translate([j * fw, 0])
          var frac = j < whole ? 1 : part
          if (frac < .05) return
          var id = 'by-clip-' + spec[0] + '-' + d.name.replace(/\W/g, '') + '-' + j
          if (frac < 1){
            f.append('clipPath').attr('id', id).append('rect').at({x: 0, y: -1, width: fw * frac, height: fh + 2})
            f.attr('clip-path', 'url(#' + id + ')')
          }
          person(f, fw * .82, fh, spec[1])
        })
        gg.append('text.by-pct').at({x: Math.ceil(n) * fw + 4, y: fh * .75}).text(d[spec[0]] < .005 && d[spec[0]] > 0 ? '<1%' : pct(d[spec[0]]))
      })
    })
    row.append('rect').at({x: 0, y: -12, width: colW, height: rowH - 4, fill: 'rgba(0,0,0,0)'})
      .on('mouseover', d => showTT(regionHTML(d))).on('mousemove', moveTT).on('mouseout', hideTT)

    // ---- one small world per show ----
    var shows = (geo.shows || []).filter(s => s && s.placed > 0)
    var others = {title: 'other museums', year: '1925–2026', n: tO, placed: tO, cc: {}, other: true}
    countries.forEach(c => { if (c.other) others.cc[c.cc] = c.other })
    shows.push(others)
    var cols = wide ? Math.min(shows.length, Math.max(7, Math.floor(W / 140))) : 3
    var gap = wide ? 14 : 10
    var d = (W - gap * (cols - 1)) / cols, dr = d / 2 - 2
    var lines = 3, cellH = d + 14 + lines * 12
    var nrows = Math.ceil(shows.length / cols)
    var ms = plate.append('svg.by-minis').at({width: W, height: 26 + nrows * cellH})
    ms.append('text.by-head').at({x: 0, y: 12}).text('one world per show · area = share of that show’s makers')
    var byCC = {}; countries.forEach(c => byCC[c.cc] = c)
    var mini = ms.appendMany('g.by-mini', shows).translate((s, i) => [(i % cols) * (d + gap), 26 + Math.floor(i / cols) * cellH])
    mini.each(function(s){
      var g = d3.select(this)
      var p2 = d3.geoAzimuthalEquidistant().rotate([-MOMA[1], -MOMA[0]]).clipAngle(179.9)
        .scale(dr / Math.PI).translate([d / 2, d / 2]).precision(1)
      var pth = d3.geoPath(p2)
      g.append('path').datum({type: 'Sphere'}).at({d: pth, fill: SEA})
      if (geo.land) g.append('path').datum(geo.land).at({d: pth, fill: LAND})
      g.append('circle').at({cx: d / 2, cy: d / 2, r: p2.scale() * 6000 / 3958.8, fill: 'none', stroke: RING, 'stroke-width': .8})
      var pts = Object.keys(s.cc || {}).filter(c => byCC[c]).map(c => {
        var p = p2([byCC[c].lon, byCC[c].lat]); return {cc: c, n: s.cc[c], x: p[0], y: p[1]}
      }).sort((a, b) => b.n - a.n)
      var km = d * .12
      g.appendMany('circle', pts).at({cx: q => q.x, cy: q => q.y, r: q => Math.max(1, km * Math.sqrt(q.n / s.placed)),
        fill: s.other ? 'none' : RED, stroke: s.other ? BLACK : '#fff', 'stroke-width': s.other ? 1 : .5})
      var t = g.append('text.by-mt').at({x: 0, y: d + 13})
      t.append('tspan.by-my').text(s.year)
      var title = (s.title || '').toLowerCase().split(/: | \(/)[0]
      var maxc = Math.floor(d / 5.4)
      t.append('tspan').at({x: 0, dy: 12}).text(title.length > maxc ? title.slice(0, maxc - 1) + '…' : title)
      var us = (s.cc || {}).US || 0
      var nl = t.append('tspan.by-num').at({x: 0, dy: 12}).text(fmt(s.placed) + ' makers · ')
      t.append('tspan.by-us-pct').text('us ' + pct(us / s.placed))
      g.append('rect').at({width: d, height: cellH - 4, fill: 'rgba(0,0,0,0)'})
        .on('mouseover', () => showTT(showHTML(s, pts))).on('mousemove', moveTT).on('mouseout', hideTT)
    })

    function countryHTML(c){
      var h = '<b>' + c.name + '</b> · ' + fmt(c.mi) + ' mi from moma<br>'
      h += '<span style="color:' + RED + '">moma ' + fmt(c.moma || 0) + ' makers (' + pct(c.sm) + ')</span> · others ' + (c.other || 0) + ' (' + pct(c.so) + ')'
      if ((c.moma_names || []).length) h += '<div class="by-names">' + c.moma_names.slice(0, 8).map(esc).join(', ') + (c.moma > 8 ? ' …' : '') + '</div>'
      if ((c.other_names || []).length) h += '<div class="by-names by-o">elsewhere: ' + c.other_names.slice(0, 6).map(esc).join(', ') + (c.other > 6 ? ' …' : '') + '</div>'
      return h
    }
    function regionHTML(r){
      var top = r.cs.filter(c => c.moma || c.other).sort((a, b) => b.moma - a.moma).slice(0, 8)
      return '<b>' + r.name + '</b><br>moma ' + fmt(r.nm) + ' makers (' + pct(r.m) + ') · others ' + r.no + ' (' + pct(r.o) + ')' +
        '<div class="by-names">' + top.map(c => c.name + ' ' + c.moma + '·' + (c.other || 0)).join(', ') + '</div>'
    }
    function showHTML(s, pts){
      return '<b>' + esc(s.title) + '</b> · ' + s.year + '<br>' + fmt(s.placed) + ' makers placed' + (s.n > s.placed ? ' of ' + fmt(s.n) : '') +
        '<div class="by-names">' + pts.slice(0, 7).map(q => (byCC[q.cc] ? byCC[q.cc].name : q.cc) + ' ' + q.n).join(', ') + '</div>'
    }
  }

  // Bayer's pictorial man: round head, tapered body, two legs
  function person(g, w, h, color){
    var hr = w * .26, cxh = w / 2
    g.append('circle').at({cx: cxh, cy: hr + .3, r: hr, fill: color})
    var t = hr * 2 + w * .1, b = h * .62
    g.append('path').at({fill: color, d: 'M' + (w * .12) + ' ' + t + 'H' + (w * .88) + 'L' + (w * .76) + ' ' + b +
      'H' + (w * .68) + 'L' + (w * .64) + ' ' + h + 'H' + (w * .53) + 'L' + (w * .5) + ' ' + (b + 1) +
      'L' + (w * .47) + ' ' + h + 'H' + (w * .36) + 'L' + (w * .32) + ' ' + b + 'H' + (w * .24) + 'Z'})
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
}
})()
