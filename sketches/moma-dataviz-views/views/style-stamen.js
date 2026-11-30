// style-stamen: after Stamen Design's Watercolor map tiles (2012). A painted world map of where
// the makers in MoMA's data-vis shows (core + borderline) came from, by MoMA's recorded nationality.
// Each blot is pigment pooled on one country: area = distinct makers. Washes are SVG filters
// (turbulence-displaced edges, mottled body, darkened rim), no images.
window.views = window.views || {}
window.views['style-stamen'] = function(sel, data){
  var works = data.works || {}, artists = data.artists || {}

  // nationality -> [atlas country name, anchor lon, lat, region]
  var E = 'eu', R = 'rest'
  var NAT = {
    American: ['United States of America', -97, 39, 'us'], British: ['United Kingdom', -1.6, 52.6, E], Scottish: ['United Kingdom', -1.6, 52.6, E],
    German: ['Germany', 10.2, 51, E], French: ['France', 2.4, 46.8, E], Italian: ['Italy', 12.6, 42.6, E], Dutch: ['Netherlands', 5.4, 52.2, E],
    Japanese: ['Japan', 138.6, 36.4, R], Russian: ['Russia', 38, 55.6, E], Swiss: ['Switzerland', 8.2, 46.8, E], Canadian: ['Canada', -79, 46, R],
    Danish: ['Denmark', 9.4, 56, E], Austrian: ['Austria', 14.6, 47.5, E], Brazilian: ['Brazil', -47, -15, R], Belgian: ['Belgium', 4.5, 50.6, E],
    Argentine: ['Argentina', -63, -34.5, R], Polish: ['Poland', 19.4, 52, E], Swedish: ['Sweden', 15, 60, E], Spanish: ['Spain', -3.7, 40.2, E],
    Norwegian: ['Norway', 9, 61, E], Israeli: ['Israel', 35, 31.3, R], Hungarian: ['Hungary', 19.4, 47.2, E], 'South African': ['South Africa', 25, -29, R],
    'New Zealander': ['New Zealand', 174, -41, R], Czech: ['Czechia', 15.5, 49.8, E], Chinese: ['China', 110, 33, R], Finnish: ['Finland', 25.5, 62, E],
    Mexican: ['Mexico', -100, 21, R], Romanian: ['Romania', 25, 45.8, E], Australian: ['Australia', 146, -33, R], Icelandic: ['Iceland', -19, 65, E],
    Irish: ['Ireland', -8, 53.2, E], Indian: ['India', 78, 22, R], Malaysian: ['Malaysia', 102, 4, R], Lebanese: ['Lebanon', 35.8, 33.9, R],
    Slovak: ['Slovakia', 19.5, 48.7, E], Luxembourger: ['Luxembourg', 6.1, 49.8, E], Turkish: ['Turkey', 33, 39, R], Chilean: ['Chile', -71, -33, R],
    Colombian: ['Colombia', -74, 4.6, R], Croatian: ['Croatia', 16, 45.3, E], Greek: ['Greece', 22.5, 39, E], Peruvian: ['Peru', -76, -10, R],
    Venezuelan: ['Venezuela', -66, 8, R], Singaporean: ['Singapore', 103.8, 1.35, R], Cypriot: ['Cyprus', 33.2, 35, E], Algerian: ['Algeria', 3, 32, R],
    Portuguese: ['Portugal', -8.3, 39.6, E], Korean: ['South Korea', 127.8, 36.5, R], Moroccan: ['Morocco', -6.5, 32.5, R], Latvian: ['Latvia', 24.6, 56.9, E],
    Pakistani: ['Pakistan', 70, 30, R], Slovenian: ['Slovenia', 14.8, 46.1, E], Georgian: ['Georgia', 43.5, 42.2, R], Kenyan: ['Kenya', 37.8, 0.2, R],
    Ivorian: ["Côte d'Ivoire", -5.5, 7.6, R], Taiwanese: ['Taiwan', 121, 23.7, R], Serbian: ['Serbia', 20.8, 44, E], Nigerian: ['Nigeria', 8, 9.5, R],
    Syrian: ['Syria', 38.5, 35, R], Thai: ['Thailand', 101, 15, R], Uruguayan: ['Uruguay', -56, -32.8, R]
  }
  var SHORT = {'United States of America': 'United States', 'United Kingdom': 'Britain'}
  var NARROW = {'United States of America': 'U.S.', 'Netherlands': 'Neth.', 'South Africa': 'S. Africa', 'Switzerland': 'Switz.'}
  var PIG = {us: '#b23a35', eu: '#2f5d8c', rest: '#c27a1c', unk: '#6b7078'}
  var REG = [['us', 'United States'], ['eu', 'Europe'], ['rest', 'everywhere else']]
  var ERAS = [['all', 'All years', 0, 3000], ['e1', '1929–1969', 0, 1969], ['e2', '1970–2007', 1970, 2007], ['e3', '2008–2026', 2008, 3000]]
  var state = {era: 'all'}

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  var fmt = d3.format(',')

  // per era: country -> {makers: {key: nWorks}, shows: set}
  var shows = (data.shows || []).filter(s => (s.fit == 'core' || s.fit == 'borderline') && s.year && (s.work_ids || []).length)
  var eras = {}
  ERAS.forEach(e => {
    var byC = {}, unk = {}, seen = {}, unkShows = {}
    shows.filter(s => s.year >= e[2] && s.year <= e[3]).forEach(s => {
      s.work_ids.forEach(wid => {
        ;((works[wid] || {}).artists || []).forEach(k => {
          var nat = (artists[k] || {}).nationality, m = NAT[nat]
          if (!m){ unk[k] = (unk[k] || 0) + 1; unkShows[s.id] = 1; return }
          var c = byC[m[0]] || (byC[m[0]] = {name: m[0], lon: m[1], lat: m[2], reg: m[3], makers: {}, shows: {}})
          c.makers[k] = (c.makers[k] || 0) + 1
          c.shows[s.id] = 1
          seen[k] = 1
        })
      })
    })
    var list = d3.values(byC).map(c => Object.assign(c, {n: Object.keys(c.makers).length, nShows: Object.keys(c.shows).length}))
    list.sort((a, b) => b.n - a.n)
    var tot = {}
    REG.forEach(r => tot[r[0]] = d3.sum(list.filter(c => c.reg == r[0]), c => c.n))
    eras[e[0]] = {list: list, byC: byC, tot: tot, known: d3.sum(list, c => c.n), unk: Object.keys(unk).length, unkMakers: unk, unkShows: Object.keys(unkShows).length}
  })

  sel.html('').classed('v-stamen', true)
  sel.append('h3').text('Where the makers in MoMA’s data-vis shows came from')
  sel.append('div.st-credit').text('after Stamen Design, Watercolor map tiles, 2012')
  var controls = sel.append('div.st-controls').append('div.st-toggle')
  controls.appendMany('button', ERAS).text(d => d[1]).classed('on', d => d[0] == state.era)
    .on('click', d => { if (state.era == d[0]) return; state.era = d[0]; controls.selectAll('button').classed('on', e => e[0] == state.era); update(true) })

  var wrap = sel.append('div.st-wrap')
  var svg = wrap.append('svg')
  var bar = sel.append('svg.st-bar')

  var tt = d3.select('body').selectAll('.st-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip st-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, ttw = tt.node().offsetWidth, x = e.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 14})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  // topojson -> geojson, inline
  function decode(topo){
    var t = topo.transform, sx = t.scale[0], sy = t.scale[1], tx = t.translate[0], ty = t.translate[1]
    var arcs = topo.arcs.map(a => { var x = 0, y = 0; return a.map(p => { x += p[0]; y += p[1]; return [x * sx + tx, y * sy + ty] }) })
    function arc(i){ var a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return a }
    function ring(r){ var out = []; r.forEach((i, j) => { var a = arc(i); out = out.concat(j ? a.slice(1) : a) }); return out }
    return topo.objects.countries.geometries.map(g => ({
      type: 'Feature', id: g.id, properties: g.properties,
      geometry: g.type == 'Polygon' ? {type: 'Polygon', coordinates: g.arcs.map(ring)}
        : g.type == 'MultiPolygon' ? {type: 'MultiPolygon', coordinates: g.arcs.map(p => p.map(ring))} : null
    })).filter(f => f.geometry && f.properties.name != 'Antarctica' && f.properties.name != 'Fr. S. Antarctic Lands')
  }

  var countries, W, H, k, proj, path, gBlots, gLabels, gHit, gGlaze, rScale, uid = 'st' + Math.round(Math.random() * 1e6)

  fetch('data/style-stamen.json').catch(() => fetch('../data/style-stamen.json')).then(r => {
    if (!r.ok) return fetch('../data/style-stamen.json').then(r => r.json())
    return r.json()
  }).then(topo => {
    countries = decode(topo)
    build()
    var lastW = W
    window.addEventListener('resize', () => {
      var w = Math.round(wrap.node().getBoundingClientRect().width)
      if (Math.abs(w - lastW) > 30){ lastW = w; build() }
    })
  })

  function filters(defs){
    // jetpack .at kebab-cases names, which breaks baseFrequency/stdDeviation
    function fe(parent, tag, o){ var e = parent.append(tag); for (var key in o) e.attr(key, o[key]); return e }
    // edges ragged by noise, body mottled, pigment pooled at the rim
    function wash(id, seed, freq, disp, blur, rimTimes, mottle){
      var f = fe(defs, 'filter', {id: uid + id, x: '-10%', y: '-10%', width: '120%', height: '120%', 'color-interpolation-filters': 'sRGB'})
      fe(f, 'feTurbulence', {type: 'fractalNoise', baseFrequency: freq / k, numOctaves: 4, seed: seed, result: 'n'})
      fe(f, 'feDisplacementMap', {in: 'SourceGraphic', in2: 'n', scale: disp * k, xChannelSelector: 'R', yChannelSelector: 'G', result: 'd'})
      fe(f, 'feGaussianBlur', {in: 'd', stdDeviation: blur * k, result: 'b'})
      fe(f, 'feComposite', {in: 'd', in2: 'b', operator: 'out', result: 'rim'})
      fe(f, 'feTurbulence', {type: 'fractalNoise', baseFrequency: freq * 3 / k, numOctaves: 3, seed: seed + 7, result: 'n2'})
      fe(f, 'feColorMatrix', {in: 'n2', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ' + mottle[0] + ' 0 0 0 ' + mottle[1], result: 'm'})
      fe(f, 'feComposite', {in: 'd', in2: 'm', operator: 'in', result: 'body'})
      var merge = f.append('feMerge')
      fe(merge, 'feMergeNode', {in: 'body'})
      d3.range(rimTimes).forEach(() => fe(merge, 'feMergeNode', {in: 'rim'}))
    }
    wash('land', 2, 0.012, 7, 3, 1, [0.9, 0.35])
    wash('glaze', 5, 0.02, 9, 3, 2, [1.1, 0.05])
    wash('blot', 11, 0.05, 11, 2.2, 2, [1.2, 0.0])
    wash('bar', 17, 0.03, 8, 1.8, 2, [1.2, 0.05])

    var sea = fe(defs, 'filter', {id: uid + 'sea', x: 0, y: 0, width: '100%', height: '100%', 'color-interpolation-filters': 'sRGB'})
    fe(sea, 'feTurbulence', {type: 'fractalNoise', baseFrequency: 0.006 / k, numOctaves: 4, seed: 4, result: 'n'})
    fe(sea, 'feColorMatrix', {in: 'n', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.3 0 0 0 -0.1', result: 'm'})
    fe(sea, 'feComposite', {in: 'SourceGraphic', in2: 'm', operator: 'in'})

    var coast = fe(defs, 'filter', {id: uid + 'coast', x: '-5%', y: '-5%', width: '110%', height: '110%'})
    fe(coast, 'feTurbulence', {type: 'fractalNoise', baseFrequency: 0.02 / k, numOctaves: 3, seed: 8, result: 'n'})
    fe(coast, 'feDisplacementMap', {in: 'SourceGraphic', in2: 'n', scale: 12 * k, xChannelSelector: 'R', yChannelSelector: 'G', result: 'd'})
    fe(coast, 'feGaussianBlur', {in: 'd', stdDeviation: 4 * k})

    var paper = fe(defs, 'filter', {id: uid + 'paper', x: 0, y: 0, width: '100%', height: '100%'})
    fe(paper, 'feTurbulence', {type: 'fractalNoise', baseFrequency: 0.9, numOctaves: 2, seed: 1, result: 'n'})
    fe(paper, 'feColorMatrix', {in: 'n', type: 'matrix', values: '0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  -1.6 0 0 0 0.95'})
  }

  function build(){
    W = Math.max(300, Math.min(1000, Math.round(wrap.node().getBoundingClientRect().width || 1000)))
    k = W / 1000
    H = Math.round(W * 0.5)
    svg.html('').at({width: W, height: H})
    var defs = svg.append('defs')
    filters(defs)

    var fc = {type: 'FeatureCollection', features: countries}
    var outline = d3.geoGraticule().extent([[-180, -57], [180, 80]]).outline()
    proj = d3.geoNaturalEarth1().rotate([-8, 0]).fitExtent([[0, 0], [W, W]], outline)
    var bnd = d3.geoPath(proj).bounds(outline), tr = proj.translate()
    proj.translate([tr[0], tr[1] - bnd[0][1]])
    path = d3.geoPath(proj)
    H = Math.round(bnd[1][1] - bnd[0][1])
    svg.at({height: H})

    svg.append('rect').at({width: W, height: H, fill: '#f4ecd9'})
    svg.append('rect').at({width: W, height: H, fill: '#9cc3c9', opacity: 0.75, filter: 'url(#' + uid + 'sea)'})
    svg.append('path.st-coast').datum(fc).at({d: path, fill: 'none', stroke: '#6f9fb0', 'stroke-width': 9 * k, opacity: 0.55, filter: 'url(#' + uid + 'coast)'})
    svg.append('g').at({filter: 'url(#' + uid + 'land)'}).appendMany('path', countries)
      .at({d: path, fill: '#e2d3a2'})
    gGlaze = svg.append('g.st-glaze').at({filter: 'url(#' + uid + 'glaze)'})
    gBlots = svg.append('g.st-blots').at({filter: 'url(#' + uid + 'blot)'})
    gLabels = svg.append('g.st-labels')
    svg.append('rect').at({width: W, height: H, filter: 'url(#' + uid + 'paper)', opacity: 0.35}).st({'pointer-events': 'none', 'mix-blend-mode': 'multiply'})
    gHit = svg.append('g.st-hit')

    var maxN = d3.max(ERAS, e => d3.max(eras[e[0]].list, c => c.n)) || 1
    // area ∝ makers, the biggest blot gets ~5.2% of the width as radius
    rScale = d3.scaleSqrt().domain([0, maxN]).range([0, 52 * k])

    bar.html('').at({width: W})
    update(false)
  }


  function update(animate){
    var E = eras[state.era], dur = animate ? 650 : 0
    var list = E.list.map(c => Object.assign({}, c, {p: proj([c.lon, c.lat]), r: Math.max(2.2 * Math.sqrt(k), rScale(c.n))}))
    // the unrecorded makers pool in the South Pacific corner (southern Indian Ocean on phones), same scale as the countries
    var pr = Math.max(4, rScale(E.unk)), pi = proj([76, -38]), pu = W < 560 ? [pi[0], Math.min(pi[1], H - pr - 4)] : [pr + 14 * k + 4, H - pr - 10 * k - 4]
    var blots = list.concat([{name: '__unk', reg: 'unk', p: pu, r: pr, n: E.unk}])
    var byName = {}; list.forEach(c => byName[c.name] = c)

    // country glaze: the land that sent makers gets a second, warmer wash
    var g = gGlaze.selectAll('path').data(countries.filter(f => byName[f.properties.name]), f => f.properties.name)
    g.exit().transition().duration(dur).attr('opacity', 0).remove()
    g.enter().append('path').at({d: path, opacity: 0}).merge(g)
      .attr('fill', f => PIG[byName[f.properties.name].reg])
      .transition().duration(dur).attr('opacity', 0.16)

    var b = gBlots.selectAll('circle').data(blots, d => d.name)
    b.exit().transition().duration(dur).attr('r', 0).remove()
    b.enter().append('circle').at({cx: d => d.p[0], cy: d => d.p[1], r: 0}).merge(b)
      .at({fill: d => PIG[d.reg], 'fill-opacity': d => d.reg == 'unk' ? 0.55 : 0.62})
      .transition().duration(dur).at({cx: d => d.p[0], cy: d => d.p[1], r: d => d.r})

    // hit targets: nearest blot within reach (small countries are easy to hover)
    gHit.html('')
    var vor = d3.voronoi().x(d => d.p[0]).y(d => d.p[1]).extent([[0, 0], [W, H]])
    var cells = vor.polygons(blots)
    gHit.appendMany('path', cells.filter(c => c))
      .at({d: c => 'M' + c.join('L') + 'Z', fill: 'transparent'})
      .each(function(c){
        var d = c.data, me = this
        d3.select(me).on('mousemove', () => {
          var m = d3.mouse(me), dx = m[0] - d.p[0], dy = m[1] - d.p[1]
          if (Math.sqrt(dx * dx + dy * dy) > d.r + 22 * Math.max(k, 0.6)) return hideTT(), highlight(null)
          highlight(d.name); showTT(ttHTML(d, E))
        }).on('mouseleave', () => { hideTT(); highlight(null) })
          .on('touchstart', () => { highlight(d.name) }, {passive: true})
      })

    gLabels.html('')
    var tok = update.tok = (update.tok || 0) + 1
    setTimeout(() => { if (tok == update.tok) placeLabels(blots, E) }, dur)
    drawBar(E, dur)
  }

  function highlight(name){
    gLabels.selectAll('g.st-l').classed('dim', d => name && d.name != name)
  }

  function ttHTML(d, E){
    if (d.reg == 'unk'){
      return '<div class="tt-h">No nationality recorded</div><div class="tt-sub">' + fmt(d.n) + ' makers in ' + E.unkShows + ' shows</div>' +
        '<div class="tt-text">' + esc(Object.keys(E.unkMakers).sort((a, b) => E.unkMakers[b] - E.unkMakers[a]).slice(0, 8).map(a => (artists[a] || {}).name || a).join(', ')) + ', …</div>'
    }
    var names = Object.keys(d.makers).sort((a, b) => d.makers[b] - d.makers[a] || ((artists[a] || {}).name || '').localeCompare((artists[b] || {}).name || ''))
    var top = names.slice(0, 8).map(a => (artists[a] || {}).name || a)
    return '<div class="tt-h">' + esc(SHORT[d.name] || d.name) + '</div>' +
      '<div class="tt-sub">' + fmt(d.n) + ' maker' + (d.n == 1 ? '' : 's') + ' · ' + d.nShows + ' show' + (d.nShows == 1 ? '' : 's') + ' · ' + (d.n / E.known < 0.005 ? '<1' : Math.round(100 * d.n / E.known)) + '% of recorded</div>' +
      '<div class="tt-text">' + esc(top.join(', ')) + (names.length > 8 ? ', +' + (names.length - 8) + ' more' : '') + '</div>'
  }

  // frozen layout: blots are final, then labels go in greedily, biggest first, never overlapping
  // each other or another country's blot; crowded ones (Europe) step outward on a leader line
  function placeLabels(blots, E){
    var fs = W < 560 ? 9.5 : 11, lh = fs * 1.15
    var probe = gLabels.append('g.st-l').st({opacity: 0})
    function measure(t, cls){ var e = probe.append('text').attr('class', cls).st({'font-size': fs}).text(t), w = e.node().getComputedTextLength(); e.remove(); return w }
    var maxLabels = W < 560 ? 10 : 26
    function box(x, y, w, h, own){ return {x0: x, y0: y, x1: x + w, y1: y + h, own: own} }
    var placed = blots.map(d => { var q = Math.max(2, d.r * 0.75); return box(d.p[0] - q, d.p[1] - q, 2 * q, 2 * q, d.name) })
    function hits(a, name){
      if (a.x0 < 2 || a.y0 < 2 || a.x1 > W - 2 || a.y1 > H - 2) return true
      return placed.some(b => b.own != name && a.x0 < b.x1 + 2 && a.x1 > b.x0 - 2 && a.y0 < b.y1 + 1 && a.y1 > b.y0 - 1)
    }
    var order = blots.slice().sort((a, b) => b.n - a.n), out = []
    order.forEach(d => {
      if (out.length >= maxLabels) return
      var nm = d.reg == 'unk' ? (W < 560 ? 'unrecorded' : 'no nationality recorded') : W < 560 && NARROW[d.name] || SHORT[d.name] || d.name
      var l1 = nm.toUpperCase(), l2 = fmt(d.n)
      var w = Math.max(measure(l1, ''), measure(l2, 'n')) + 2, h = lh * 2
      var x = d.p[0], y = d.p[1], r = d.r, gap = 3, c
      var cands = d.reg == 'unk' ? [[Math.max(3, x - r), y - r - gap - h, 'start', 0], [x + r + gap, y - h / 2, 'start', 0]] : []
      if (r > w * 0.55 && r * 2 > h * 1.25) cands.push([x - w / 2, y - h / 2, 'middle', 0, 0, 0, 1])
      cands.push([x + r + gap, y - h / 2, 'start', 0], [x - r - gap - w, y - h / 2, 'end', 0], [x - w / 2, y - r - gap - h, 'middle', 0], [x - w / 2, y + r + gap, 'middle', 0])
      ;[0.7, -0.7].forEach(sy => cands.push([x + r * 0.7 + gap, sy < 0 ? y - r * 0.7 - h : y + r * 0.7, 'start', 0], [x - r * 0.7 - gap - w, sy < 0 ? y - r * 0.7 - h : y + r * 0.7, 'end', 0]))
      if (d.n >= 5) [18, 34, 52, 72].forEach(dist => d3.range(0, 360, 20).forEach(a => {
        var rad = a * Math.PI / 180, ex = x + Math.cos(rad) * (r + dist * Math.max(k, 0.55)), ey = y + Math.sin(rad) * (r + dist * Math.max(k, 0.55))
        var right = Math.cos(rad) >= 0
        cands.push([right ? ex : ex - w, ey - h / 2, right ? 'start' : 'end', 1, ex, ey])
      }))
      c = cands.find(c => !hits(box(c[0], c[1], w, h), d.name))
      // last resort for the unrecorded pool: written across its own blot
      if (d.reg == 'unk') cands.push([x - w / 2, y - h / 2, 'middle', 0]), c = c || cands.slice(-1).find(c => !hits(box(c[0], c[1], w, h), d.name))
      if (!c) return
      placed.push(box(c[0], c[1], w, h, d.name))
      var tx = c[2] == 'start' ? c[0] : c[2] == 'end' ? c[0] + w : c[0] + w / 2
      var o = {name: d.name, reg: d.reg, l1: l1, l2: l2, x: tx, y: c[1], anchor: c[2], inside: !!c[6]}
      if (c[3]){
        // leader from the blot rim to the label's near edge
        var ang = Math.atan2(c[5] - y, c[4] - x)
        o.leader = [x + Math.cos(ang) * r * 0.85 - tx, y + Math.sin(ang) * r * 0.85 - c[1], (c[2] == 'start' ? -2 : 2), h / 2]
      }
      out.push(o)
    })
    probe.remove()
    var g = gLabels.appendMany('g.st-l', out).at({transform: d => 'translate(' + d.x + ',' + d.y + ')'}).classed('inside', d => d.inside)
      .st({opacity: 0})
    g.filter(d => d.leader).append('path.lead').at({d: d => 'M' + d.leader[0] + ',' + d.leader[1] + 'L' + d.leader[2] + ',' + d.leader[3], stroke: d => PIG[d.reg]})
    g.append('text').at({y: fs, 'text-anchor': d => d.anchor}).st({'font-size': fs}).text(d => d.l1)
    g.append('text.n').at({y: fs + lh, 'text-anchor': d => d.anchor}).st({'font-size': fs}).text(d => d.l2)
      .attr('fill', d => d.inside ? '#fff' : PIG[d.reg])
    g.transition().duration(250).st({opacity: 1})
  }

  // the split, painted once per era: the selected era's strip is full strength, the others thin washes
  function drawBar(E, dur){
    var narrow = W < 560, fs = narrow ? 10 : 11, lw = narrow ? 64 : 84, rw = narrow ? 34 : 40
    var rowH = narrow ? 22 : 24, bh = narrow ? 12 : 14, top = fs + 10
    bar.at({height: top + rowH * ERAS.length + 2})
    var key = bar.selectAll('g.key').data([0])
    key = key.enter().append('g.key').merge(key).html('')
    var kx = lw
    REG.forEach(r => {
      var t = key.append('text').at({x: kx, y: fs, fill: PIG[r[0]]}).st({'font-size': fs}).text((narrow && r[0] == 'us' ? 'U.S.' : narrow && r[0] == 'rest' ? 'ELSEWHERE' : r[1]).toUpperCase())
      kx += t.node().getComputedTextLength() + 14
    })
    var rows = ERAS.map((e, i) => {
      var X = eras[e[0]], known = X.known || 1, x = lw, bw = W - lw - rw
      return {era: e[0], label: narrow ? e[1].replace(/(\d\d)(\d\d)$/, '$2').replace('All years', 'All') : e[1], y: top + i * rowH,
        segs: REG.map(r => { var s = {reg: r[0], pct: Math.round(100 * X.tot[r[0]] / known), x: x}; s.w = bw * X.tot[r[0]] / known; x += s.w; return s })}
    })
    var g = bar.selectAll('g.row').data(rows, d => d.era)
    var ge = g.enter().append('g.row').on('click', d => { if (state.era == d.era) return; state.era = d.era; controls.selectAll('button').classed('on', e => e[0] == state.era); update(true) })
    ge.append('rect.hit').at({x: 0, y: -4, width: W, height: rowH, fill: 'transparent'})
    ge.append('text.era').at({x: 0, y: bh / 2 + fs * 0.36}).st({'font-size': fs})
    ge.append('g.segs').at({filter: 'url(#' + uid + 'bar)'}).appendMany('rect', d => d.segs)
      .at({y: 0, height: bh, x: d => d.x, width: d => Math.max(0, d.w - 3), fill: d => PIG[d.reg]})
    ge.appendMany('text.pct', d => d.segs).st({'font-size': fs})
      .at({y: bh / 2 + fs * 0.36, x: (d, i) => i == 2 ? W : d.x + 5, 'text-anchor': (d, i) => i == 2 ? 'end' : 'start', fill: (d, i) => i == 2 ? PIG.rest : '#fff'})
      .classed('in', (d, i) => i < 2).text(d => d.pct + '%')
    g = ge.merge(g).at({transform: d => 'translate(0,' + d.y + ')'}).classed('on', d => d.era == state.era)
    g.select('text.era').text(d => d.label)
    g.selectAll('g.segs rect').transition().duration(dur).at({'fill-opacity': function(){ return this.parentNode.parentNode.__data__.era == state.era ? 0.8 : 0.32 }})
  }
}
