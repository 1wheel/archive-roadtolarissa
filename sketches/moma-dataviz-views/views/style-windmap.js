// style-windmap: after Fernanda Viégas & Martin Wattenberg, Wind Map (hint.fm, 2012; MoMA 163892).
// Their method, kept: a gridded vector field, particles seeded at random where the field is nonzero
// (biased toward slow air), age 1–40 frames, 0.75px gray strokes whose brightness tracks speed
// (90 + 350·s), a rgba(40,40,40,.02) wash each 40ms frame for long trails, a white mask around the
// land, a top speed / average readout, a six-row animated legend and a hover callout.
// Here the "wind" is MoMA works moving from one show to their next show. Land = one band per
// curatorial department (Paola Antonelli's shows get their own), spanning the years it has stations.
// Each show-to-show corridor is splatted into the grid with its work count, so the wind is fastest
// where many works travel together.
window.views = window.views || {}
window.views['style-windmap'] = function(sel, data){
  var shows = (data.shows || []).filter(s => s && s.id != null && +s.year)
  var showById = {}
  shows.forEach(s => showById[s.id] = s)
  var works = data.works || {}
  var EM = '58', FD = '5926'

  function curNames(s){ return (s.curators || []).map(c => typeof c == 'string' ? c : (c && c.name) || '') }
  function laneOf(s){
    if (curNames(s).some(c => /Antonelli/.test(c))) return 'pa'
    var d = s.department || ''
    return /Architecture/.test(d) ? 'ad' : /Drawings/.test(d) ? 'dp' : /Painting/.test(d) ? 'ps' : /Photo/.test(d) ? 'ph' : 'ot'
  }
  var LANES = [['ph', 'Photography'], ['ot', 'Media, film & unassigned'], ['ps', 'Painting & Sculpture'],
    ['dp', 'Drawings & Prints'], ['ad', 'Architecture & Design'], ['pa', 'Paola Antonelli’s shows']]
  var SHORT = {58: 'Elastic Mind', 5926: 'Full Disclosure', 1071: 'Talk to Me', 1328: 'Applied Design', 5756: 'Pirouette',
    2776: 'The Machine', 2753: 'Word and Image', 1036: 'Action!', 1501: 'This Is for Everyone', 1421: 'A Collection of Ideas',
    5453: 'Never Alone', 2735: 'Bauhaus', 5108: 'Gallery 513', 1138: 'Standard Deviations', 5100: 'Energy', 106: 'SAFE',
    319: 'Rough Cut', 970: 'On Line', 443: 'Typography and the Poster', 5072: 'Engineer, Agitator, Constructor',
    77: 'Transforming Chronologies', 87: 'Transforming Chronologies II', 5148: 'Gallery 417', 5472: 'Gallery 216',
    3863: 'Thinking Machines', 1273: 'Inventing Abstraction', 5254: 'Gallery 209', 5125: 'Gallery 415', 5300: 'A Raft', 1335: 'A Trip from Here to There', 1386: 'There Will Never Be Silence', 2714: 'How Should We Live?', 1810: 'The Graphic Revolution', 148: 'Changing of the Avant-Garde', 2101: 'Information Art', 15: 'Digitally Mastered', 311: 'Compass in Hand', 3104: 'Drawing from the Modern'}
  function short(s){
    if (SHORT[s.id]) return SHORT[s.id]
    var t = String(s.title || '').split(/:| — | \(/)[0].trim()
    if (t.length > 24) t = t.slice(0, 22).replace(/\s+\S*$/, '') + '…'
    return t
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function f1(x){ return (Math.round(x * 10) / 10).toFixed(1) }
  function startKey(s){ return (s.start || String(s.year)) + '' }
  function frac(s){ var m = +(String(s.start || '').slice(5, 7)); return s.year + (m ? (m - 0.5) / 12 : 0.5) }
  function hash(str){ var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }

  // corridors: consecutive shows of one work
  var corById = {}, nMoves = 0, nWorks = 0, emFd = 0, paPa = 0
  Object.keys(works).forEach(id => {
    var w = works[id]
    if (!w) return
    var ss = (w.shows || []).filter(i => showById[i]).sort((a, b) => startKey(showById[a]) < startKey(showById[b]) ? -1 : 1)
    if (ss.indexOf(EM) > -1 && ss.indexOf(FD) > -1) emFd++
    if (ss.length > 1) nWorks++
    for (var i = 1; i < ss.length; i++){
      if (ss[i] == ss[i - 1]) continue
      var k = ss[i - 1] + '|' + ss[i]
      var c = corById[k] = corById[k] || {a: showById[ss[i - 1]], b: showById[ss[i]], works: []}
      c.works.push(Object.assign({id: id}, w))
      nMoves++
      if (laneOf(c.a) == 'pa' && laneOf(c.b) == 'pa') paPa++
    }
  })
  var cors = d3.values(corById)
  cors.forEach(c => c.n = c.works.length)
  var vol = {}
  cors.forEach(c => { vol[c.a.id] = (vol[c.a.id] || 0) + c.n; vol[c.b.id] = (vol[c.b.id] || 0) + c.n })
  var stations = shows.filter(s => vol[s.id])
  var paShows = stations.filter(s => laneOf(s) == 'pa').length
  sel.html('').classed('wm-view', true)
  if (!cors.length) return sel.append('div').text('No works recorded in more than one show.')

  // page chrome, laid out like hint.fm/wind: title + rule, left column with readout and legend
  var head = sel.append('div.wm-head')
  head.append('div.wm-title').text('wind map of works moving between MoMA shows')
  head.append('div.wm-credit').text('after Fernanda Viégas & Martin Wattenberg, Wind Map, 2012')
  var body = sel.append('div.wm-body')
  var side = body.append('div.wm-side')
  var dataBox = side.append('div.wm-data')
  dataBox.append('div.wm-day').text(d3.min(cors, c => c.a.year) + '–' + d3.max(cors, c => c.b.year))
  dataBox.append('div').text(nWorks + ' works, ' + nMoves + ' moves')
  dataBox.append('div.wm-explain').text('(move = a work’s next MoMA show)')
  var speedBox = dataBox.append('div.wm-speeds')
  var statBox = dataBox.append('div.wm-stats')
  statBox.append('div').html('Antonelli → Antonelli: <b>' + Math.round(100 * paPa / nMoves) + '% of moves</b>')
  statBox.append('div.wm-explain').text('(' + paShows + ' of ' + stations.length + ' shows)')
  if (emFd) statBox.append('div').html('Elastic Mind → Full Disclosure: <b>' + emFd + ' works</b>')
  var legendBox = side.append('div.wm-legend')
  var LEG = [1, 3, 5, 10, 15, 20]
  var legRows = legendBox.appendMany('div.wm-leg', LEG)
  legRows.append('canvas').at({width: 80, height: 20})
  legRows.append('span').text(d => d + (d == 1 ? ' work' : ' works'))

  var chart = body.append('div.wm-chart')
  var canvas = chart.append('canvas')
  var svg = chart.append('svg')
  var callout = chart.append('div.wm-callout').st({display: 'none'})

  var W, H, M, x, ctx, dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2), bands, laneByKey, nodes, nodeById, G = 3, gw, gh, FX, FY, top, ref, avg, windy, quad, parts

  var BG = 'rgb(40,40,40)', WASH = 'rgba(40,40,40,.02)', v = [0, 0]
  var GRAYS = d3.range(256).map(i => 'rgb(' + i + ',' + i + ',' + i + ')')
  function grayFor(s){ return Math.min(255, 90 + Math.round(350 * Math.sqrt(s))) }   // sqrt so one work still shows
  function pxFor(s){ return 3.2 * Math.sqrt(s) }

  // legend: constant fields at 1…20 works, colored against this map's top speed, as on hint.fm
  var legends = []
  legRows.select('canvas').each(function(spd){
    var cv = this, g = cv.getContext('2d'), ps
    legends.push({
      reset(){
        cv.width = 80 * dpr; cv.height = 20 * dpr; cv.style.width = '80px'; cv.style.height = '20px'
        g.setTransform(dpr, 0, 0, dpr, 0, 0)
        g.fillStyle = BG; g.fillRect(0, 0, 80, 20)
        ps = d3.range(30).map(() => ({x: Math.random() * 80, y: Math.random() * 20, age: 1 + 40 * Math.random()}))
      },
      step(){
        g.fillStyle = WASH; g.fillRect(0, 0, 80, 20)
        var s = Math.min(1, spd / ref)
        g.lineWidth = 0.75; g.strokeStyle = GRAYS[grayFor(s)]
        g.beginPath()
        ps.forEach(p => {
          if (p.age-- <= 0 || p.x > 80){ p.x = Math.random() * 80; p.y = Math.random() * 20; p.age = 1 + 40 * Math.random(); return }
          g.moveTo(p.x, p.y); p.x += pxFor(s); g.lineTo(p.x, p.y)
        })
        g.stroke()
      }
    })
  })

  function build(){
    var cw = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    var wide = cw >= 720
    body.classed('wide', wide)
    W = Math.round(wide ? cw - 190 : cw)
    H = Math.round(wide ? 560 : 540)
    M = {top: 4, right: 4, bottom: 22, left: 4}
    var iw = W - M.left - M.right
    var bp = wide ? 0.34 : 0.26
    x = d3.scaleLinear().domain([1929, 2000, 2027.6]).range([M.left, M.left + iw * bp, M.left + iw])

    // bands: height ~ sqrt(stations), each band's land spans its first to last station
    var used = LANES.filter(l => stations.some(s => laneOf(s) == l[0]))
    var wts = used.map(l => Math.sqrt(stations.filter(s => laneOf(s) == l[0]).length) + 1.2)
    var tot = d3.sum(wts), y = M.top, ih = H - M.top - M.bottom
    laneByKey = {}
    bands = used.map((l, i) => {
      var ss = stations.filter(s => laneOf(s) == l[0])
      var b = {key: l[0], name: l[1], y0: y, y1: y + ih * wts[i] / tot,
        x0: Math.max(M.left, x(d3.min(ss, frac)) - 14), x1: Math.min(W - M.right, x(d3.max(ss, frac)) + 14)}
      y = b.y1
      return laneByKey[b.key] = b
    })

    // stations: x fixed at show date, y settled inside the band, pulled toward linked shows
    nodes = stations.map(s => {
      var b = laneByKey[laneOf(s)]
      return {id: s.id, s: s, b: b, r: 1.1 * Math.pow((s.work_ids && s.work_ids.length) || vol[s.id], 0.3), fx: x(frac(s)),
        y: (b.y0 + b.y1) / 2 + (hash(s.id) - 0.5) * (b.y1 - b.y0) * 0.6}
    })
    nodeById = {}
    nodes.forEach(n => nodeById[n.id] = n)
    var links = cors.filter(c => laneOf(c.a) == laneOf(c.b)).map(c => ({source: c.a.id, target: c.b.id, n: c.n}))
    var sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).strength(d => 0.03 + Math.min(0.2, d.n / 60)))
      .force('y', d3.forceY(d => d.b.y0 + (0.22 + 0.62 * hash(d.id + 'y')) * (d.b.y1 - d.b.y0)).strength(0.04))   // spread stations over the band
      .force('collide', d3.forceCollide(d => d.r + 8).iterations(3))
      .stop()
    for (var i = 0; i < 320; i++){
      sim.tick()
      nodes.forEach(n => n.y = Math.max(n.b.y0 + n.r + 19, Math.min(n.b.y1 - n.r - 15, n.y)))
    }
    nodes.forEach(n => { n.x = n.fx; n.vx = n.vy = 0 })

    // corridor curves, resampled every 1.5px with unit tangents
    var qpts = []
    cors.forEach(c => {
      var A = nodeById[c.a.id], B = nodeById[c.b.id], ax = A.x, ay = A.y, bx = B.x, by = B.y
      var dx = Math.max(12, (bx - ax) / 2), pts = [], acc = 1.5, px = ax, py = ay
      for (var t = 0.004; t <= 1.0001; t += 0.004){
        var u = 1 - t
        var qx = u*u*u*ax + 3*u*u*t*(ax + dx) + 3*u*t*t*(bx - dx) + t*t*t*bx
        var qy = u*u*u*ay + 3*u*u*t*ay + 3*u*t*t*by + t*t*t*by
        var l = Math.hypot(qx - px, qy - py)
        acc += l
        if (acc >= 1.5 && l > 0){ pts.push([qx, qy, (qx - px) / l, (qy - py) / l]); acc = 0 }
        px = qx; py = qy
      }
      c.pts = pts
      pts.forEach((p, i) => { if (i % 3 == 0) qpts.push([p[0], p[1], c]) })
    })
    quad = d3.quadtree().x(d => d[0]).y(d => d[1]).addAll(qpts)

    // vector field: each corridor adds n works × a gaussian around its path (max over the path, so a
    // corridor counts once wherever it passes); corridors sharing air add up
    gw = Math.ceil(W / G) + 2; gh = Math.ceil(H / G) + 2
    FX = new Float32Array(gw * gh); FY = new Float32Array(gw * gh)
    var tW = new Float32Array(gw * gh), tX = new Float32Array(gw * gh), tY = new Float32Array(gw * gh), touched = []
    cors.forEach(c => {
      var sig = 2.2 + 0.9 * Math.sqrt(c.n), rad = Math.ceil(2.6 * sig / G), inv = 1 / (2 * sig * sig)
      c.pts.forEach(p => {
        var ci = Math.round(p[0] / G), cj = Math.round(p[1] / G)
        for (var i = Math.max(0, ci - rad); i <= Math.min(gw - 1, ci + rad); i++)
          for (var j = Math.max(0, cj - rad); j <= Math.min(gh - 1, cj + rad); j++){
            var ddx = i * G - p[0], ddy = j * G - p[1], w = Math.exp(-(ddx*ddx + ddy*ddy) * inv)
            if (w < 0.03) continue
            var k = j * gw + i
            if (!tW[k]) touched.push(k)
            if (w > tW[k]){ tW[k] = w; tX[k] = p[2]; tY[k] = p[3] }
          }
      })
      touched.forEach(k => { FX[k] += tW[k] * c.n * tX[k]; FY[k] += tW[k] * c.n * tY[k]; tW[k] = 0 })
      touched = []
    })
    top = 0; windy = []
    var sum = 0, landCells = 0
    for (var j = 0; j < gh; j++) for (var i = 0; i < gw; i++){
      var k = j * gw + i
      if (!inLand(i * G, j * G)){ FX[k] = FY[k] = 0; continue }
      var s = Math.hypot(FX[k], FY[k])
      landCells++; sum += s
      if (s > top) top = s
      if (s > 0.08) windy.push(k)
    }
    top = top || 1
    var sp = windy.map(k => Math.hypot(FX[k], FY[k])).sort((a, b) => a - b)
    ref = Math.max(20, sp[Math.floor(sp.length * 0.99)] || 1)   // brightness reference: the busy stations would otherwise wash out every corridor
    avg = sum / Math.max(1, landCells)
    speedBox.html('top speed: <b>' + f1(top) + ' works</b><br>average: <b>' + f1(avg) + ' works</b>')

    dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    canvas.at({width: W * dpr, height: H * dpr}).st({width: W + 'px', height: H + 'px'})
    ctx = canvas.node().getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H)
    chart.st({width: W + 'px', height: H + 'px'})
    svg.at({width: W, height: H})

    var np = Math.max(400, Math.min(W < 600 ? 1400 : 3200, Math.round(windy.length * 0.22)))
    parts = windy.length ? d3.range(np).map(() => makeParticle()) : []
    drawSvg()
    legends.forEach(l => l.reset())
    for (var f = 0; f < 90; f++){ step(); legends.forEach(l => l.step()) } // warm start, so the still frame reads
    kick()
  }

  function inLand(px, py){
    for (var i = 0; i < bands.length; i++){ var b = bands[i]; if (py >= b.y0 && py < b.y1) return px >= b.x0 && px <= b.x1 }
    return false
  }
  function field(px, py, out){
    var a = px / G, b = py / G, i = Math.floor(a), j = Math.floor(b)
    if (i < 0 || j < 0 || i >= gw - 1 || j >= gh - 1){ out[0] = out[1] = 0; return out }
    var fa = a - i, fb = b - j, k = j * gw + i
    var w00 = (1 - fa) * (1 - fb), w10 = fa * (1 - fb), w01 = (1 - fa) * fb, w11 = fa * fb
    out[0] = FX[k] * w00 + FX[k + 1] * w10 + FX[k + gw] * w01 + FX[k + gw + 1] * w11
    out[1] = FY[k] * w00 + FY[k + 1] * w10 + FY[k + gw] * w01 + FY[k + gw + 1] * w11
    return out
  }

  // hint.fm's seeding: a random spot with nonzero wind, accepted more often where the wind is slow
  function makeParticle(){
    var k
    for (var tries = 0; tries < 11; tries++){
      k = windy[Math.floor(Math.random() * windy.length)]
      if (Math.random() > Math.min(1, Math.hypot(FX[k], FY[k]) / ref) * 0.9) break
    }
    var px = (k % gw) * G + (Math.random() - 0.5) * G, py = Math.floor(k / gw) * G + (Math.random() - 0.5) * G
    return {x: px, y: py, age: 1 + 40 * Math.random()}
  }

  function step(){
    ctx.fillStyle = WASH
    ctx.fillRect(0, 0, W, H)
    ctx.lineWidth = 0.75
    var buckets = {}
    parts.forEach((p, i) => {
      if (p.age <= 0){ parts[i] = makeParticle(); return }
      field(p.x, p.y, v)
      var sp = Math.hypot(v[0], v[1])
      p.age--
      if (sp < 0.02) return
      var s = Math.min(1, sp / ref), d = pxFor(s) / sp
      var nx = p.x + v[0] * d, ny = p.y + v[1] * d
      var c = grayFor(s)
      ;(buckets[c] = buckets[c] || []).push(p.x, p.y, nx, ny)
      p.x = nx; p.y = ny
    })
    for (var c in buckets){
      var b = buckets[c]
      ctx.beginPath()
      for (var i = 0; i < b.length; i += 4){ ctx.moveTo(b[i], b[i + 1]); ctx.lineTo(b[i + 2], b[i + 3]) }
      ctx.strokeStyle = GRAYS[c]
      ctx.stroke()
    }
  }

  function drawSvg(){
    svg.html('')
    // white mask outside each band's land (the us-mask-white.png of the original)
    var mask = svg.append('g.mask')
    bands.forEach(b => {
      mask.append('rect').at({x: 0, y: b.y0 - 0.5, width: Math.max(0, b.x0), height: b.y1 - b.y0 + 1})
      mask.append('rect').at({x: b.x1, y: b.y0 - 0.5, width: Math.max(0, W - b.x1), height: b.y1 - b.y0 + 1})
    })
    mask.append('rect').at({x: 0, y: 0, width: W, height: M.top})
    mask.append('rect').at({x: 0, y: H - M.bottom, width: W, height: M.bottom})
    svg.append('g.borders').appendMany('line', bands.slice(1).map((b, i) => [bands[i], b]))
      .at({x1: d => Math.max(d[0].x0, d[1].x0), x2: d => Math.min(d[0].x1, d[1].x1), y1: d => d[1].y0, y2: d => d[1].y0})

    var ticks = W < 600 ? [1940, 1970, 2000, 2010, 2020] : [1940, 1960, 1980, 2000, 2005, 2010, 2015, 2020, 2025]
    svg.append('g.axis').appendMany('text', ticks).at({x: d => x(d), y: H - 7, textAnchor: 'middle'}).text(d => d)

    // stations and labels, placed greedily after the layout is frozen (as CityDisplay.markCities does)
    var ms = document.createElement('canvas').getContext('2d')
    ms.font = '10px Verdana, Geneva, sans-serif'
    var taken = []
    function free(r, labelsOnly){ return !taken.some(t => !(labelsOnly && t.dot) && !(r.x + r.w < t.x || r.x > t.x + t.w || r.y + r.h < t.y || r.y > t.y + t.h)) }
    var laneLab = []
    ms.font = '9px Verdana, Geneva, sans-serif'
    bands.forEach(b => {
      var t = b.name.toUpperCase(), w = ms.measureText(t).width * 1.12 + 2
      if (w > b.x1 - b.x0 - 10 && b.x0 - 10 > w) return laneLab.push({x: b.x0 - 6, y: b.y0 + 3, b: b, t: t, out: true}) // no room on land: set it in the white margin
      if (w > b.x1 - b.x0 - 10) t = t.split(/[ ,&]/)[0], w = ms.measureText(t).width * 1.12 + 2
      var r = {x: b.x0 + 5, y: b.y0 + 3, w: w, h: 11, b: b, t: t}
      taken.push(r); laneLab.push(r)
    })
    ms.font = '10px Verdana, Geneva, sans-serif'
    nodes.forEach(n => taken.push({x: n.x - n.r - 1, y: n.y - n.r - 1, w: 2 * n.r + 2, h: 2 * n.r + 2, dot: 1}))
    var isKey = n => n.id == EM || n.id == FD
    var must = n => isKey(n) || n.id == '1036'   // Action!: the far end of the strongest gust
    var order = nodes.slice().sort((a, b) => isKey(b) - isKey(a) || must(b) - must(a) || vol[b.id] - vol[a.id])
    var labs = []
    order.forEach(n => {
      if (vol[n.id] < 3 && !must(n)) return
      var t = short(n.s), w = ms.measureText(t).width * (isKey(n) ? 1.1 : 1)
      var cand = [[n.x - w / 2, n.y + n.r + 2], [n.x - w / 2, n.y - n.r - 13], [n.x + n.r + 3, n.y - 6], [n.x - n.r - 3 - w, n.y - 6],
        [n.x - w + n.r, n.y + n.r + 2], [n.x - w + n.r, n.y - n.r - 13], [n.x - n.r, n.y + n.r + 2], [n.x - n.r, n.y - n.r - 13], [n.x - w, n.y + n.r + 2], [n.x - w, n.y - n.r - 13]]
      // the two key shows get a second pass that may cover a small dot, never another label
      for (var i = 0; i < cand.length * (must(n) ? 2 : 1); i++){
        var c = cand[i % cand.length], r = {x: c[0] - 3, y: c[1], w: w + 6, h: 11}
        if (r.x < n.b.x0 + 2 || r.x + r.w > n.b.x1 - 2 || r.y < n.b.y0 + 1 || r.y + r.h > n.b.y1 - 1) continue
        if (!free(r, i >= cand.length)) continue
        taken.push(r); labs.push({n: n, t: t, x: c[0], y: c[1] + 9})
        return
      }
      if (isKey(n)) console.warn('windmap: no room for', t)
    })
    svg.append('g.lanes').appendMany('text', laneLab).at({x: d => d.x, y: d => d.y + 8, textAnchor: d => d.out ? 'end' : null}).classed('out', d => d.out).text(d => d.t)
    svg.append('g.dots').appendMany('circle', nodes).at({cx: d => d.x, cy: d => d.y, r: d => d.r}).classed('key', isKey)
    svg.append('g.labels').appendMany('text', labs).at({x: d => d.x, y: d => d.y}).text(d => d.t).classed('key', d => isKey(d.n))

    svg.append('rect.hit').at({width: W, height: H - M.bottom, fill: 'transparent'})
      .on('mousemove', hover).on('mouseleave', () => callout.st({display: 'none'}))
      .on('click', () => { if (hover.show && hover.show.url) window.open(hover.show.url, '_blank') })
  }

  function hover(){
    var m = d3.mouse(this)
    hover.show = null
    if (!inLand(m[0], m[1])) return callout.st({display: 'none'})
    var best = null, bd = 1e9
    nodes.forEach(n => { var d = Math.hypot(n.x - m[0], n.y - m[1]) - n.r; if (d < bd){ bd = d; best = n } })
    var band = bands.filter(b => m[1] >= b.y0 && m[1] < b.y1)[0]
    var html
    if (best && bd < 3){
      var s = hover.show = best.s
      html = '<b>' + esc(s.title) + '</b><br>' + s.year + ' · ' + esc(curNames(s).slice(0, 2).join(', ')) +
        '<br>' + vol[s.id] + ' moves in or out'
    } else {
      field(m[0], m[1], v)
      var sp = Math.hypot(v[0], v[1])
      html = '<div class="wm-cs"><b>' + f1(sp) + ' works</b> wind speed</div>' + Math.floor(x.invert(m[0])) + ' · ' + esc(band.name)
      var hit = sp > 0.3 && quad.find(m[0], m[1], 14)
      if (hit){
        var c = hit[2], ws = c.works.slice().sort((a, b) => (b.title == 'Wind Map') - (a.title == 'Wind Map'))
        html += '<div class="wm-route"><b>' + c.n + '</b> ' + esc(short(c.a)) + ' ' + c.a.year + ' → ' + esc(short(c.b)) + ' ' + c.b.year +
          ws.slice(0, 3).map(w => '<div>' + esc(w.title) + '</div>').join('') + (c.n > 3 ? '<div>+' + (c.n - 3) + ' more</div>' : '') + '</div>'
      }
    }
    svg.select('.hit').st({cursor: hover.show && hover.show.url ? 'pointer' : null})
    callout.html(html).st({display: 'block'})
    var cw = callout.node().offsetWidth, ch = callout.node().offsetHeight
    var lx = m[0] + 14 + cw > W ? m[0] - cw - 14 : m[0] + 14
    var ly = m[1] + 14 + ch > H ? m[1] - ch - 10 : m[1] + 14
    callout.st({left: Math.max(0, lx) + 'px', top: Math.max(0, ly) + 'px'})
  }

  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  var visible = true, timer = null
  function kick(){
    if (reduce || timer || !visible) return
    timer = setTimeout(function go(){
      timer = null
      if (!visible || document.hidden || !sel.node().isConnected) return
      step(); legends.forEach(l => l.step())
      timer = setTimeout(go, 40)
    }, 40)
  }
  if (window.IntersectionObserver){
    new IntersectionObserver(es => { visible = es[0].isIntersecting; kick() }).observe(sel.node())
  }
  document.addEventListener('visibilitychange', kick)

  build()
  var lastW = sel.node().getBoundingClientRect().width
  window.addEventListener('resize', () => {
    clearTimeout(build.t)
    build.t = setTimeout(() => {
      var nw = sel.node().getBoundingClientRect().width
      if (Math.abs(nw - lastW) > 2){ lastW = nw; build() }
    }, 200)
  })
}
