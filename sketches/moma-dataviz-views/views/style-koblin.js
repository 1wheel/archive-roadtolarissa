// style-koblin: after Aaron Koblin, Flight Patterns (2005). Every appearance of a work is a flight.
// Above the runway: works flown again from one MoMA show to a later one. Below: each work's maiden
// flight, from the year it was made to its first show. Thin strokes, additive blending, no markers:
// the hubs light up from traffic alone. Time is projected on a log lookback scale, like a map projection.
window.views = window.views || {}
window.views['style-koblin'] = function(sel, data){
  var Y0 = 1880, YN = 2026.99
  var ROLE = {
    designer: ['designer', '#3fa2ff'],
    artist: ['artist', '#ffb340'],
    studio: ['studio or company', '#ff4f9a'], company: ['studio or company', '#ff4f9a'],
    'academic-lab': ['lab', '#6dff8e'], scientist: ['lab', '#6dff8e'],
    'journalist-newsroom': ['newsroom', '#ff4f9a']
  }
  var OTHER = '#c8c8c8'
  var SHORT = {
    '58': 'Elastic Mind', '1071': 'Talk to Me', '1328': 'Applied Design', '1421': 'A Collection of Ideas',
    '1501': 'This Is for Everyone', '5453': 'Never Alone', '5756': 'Pirouette', '5926': 'Full Disclosure',
    '2748': 'Cubism and Abstract Art', '5072': 'Engineer, Agitator, Constructor', '1036': 'Action!',
    '3863': 'Thinking Machines', '5100': 'Energy', '5472': 'Gallery 216: Systems', '1138': 'Standard Deviations',
    '5254': 'Search Engines', '2686': 'Information', '311': 'Compass in Hand', '77': 'Transforming Chronologies',
    '87': 'Transforming Chronologies', '970': 'On Line'
  }
  var FIRST = ['5926', '58']   // label these first
  var KOBLIN = '110268'        // Flight Patterns itself

  var works = data.works || {}, artists = data.artists || {}
  var showById = {}
  ;(data.shows || []).forEach(s => { if (s && s.id != null && s.year) showById[s.id] = s })

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function hash(str){ var h = 2166136261; for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }
  function showT(s){ var m = +(String(s.start || '').slice(5, 7)) || 6; return s.year + (m - 0.5) / 12 }
  function shortName(s){ return SHORT[s.id] || String(s.title || s.id).split(/:| — /)[0].trim() }
  function yr(y){ return '’' + String(Math.floor(y)).slice(2) }

  // flights
  var flights = [], hubs = {}
  function hub(id){ return hubs[id] || (hubs[id] = {id: id, s: showById[id], t: showT(showById[id]), inn: [], out: [], maiden: []}) }
  d3.entries(works).forEach(e => {
    var w = e.value || {}
    var ss = (w.shows || []).filter(id => showById[id])
    if (!ss.length) return
    var a0 = (w.artists || []).map(a => artists[a]).filter(Boolean)[0]
    var role = ROLE[a0 && a0.role_guess] || null
    var color = role ? role[1] : OTHER
    var base = {id: e.key, w: w, color: color, role: role ? role[0] : 'other'}
    if (w.year_made && +w.year_made <= showById[ss[0]].year){
      var f = Object.assign({kind: 'm', ta: Math.max(Y0, +w.year_made + 0.5), tb: showT(showById[ss[0]]), to: ss[0]}, base)
      flights.push(f); hub(ss[0]).maiden.push(f)
    }
    for (var i = 1; i < ss.length; i++){
      if (ss[i] == ss[i - 1]) continue
      var g = Object.assign({kind: 'r', ta: showT(showById[ss[i - 1]]), tb: showT(showById[ss[i]]), from: ss[i - 1], to: ss[i], leg: i}, base)
      if (g.tb < g.ta){ var tmp = g.ta; g.ta = g.tb; g.tb = tmp }
      flights.push(g); hub(ss[i - 1]).out.push(g); hub(ss[i]).inn.push(g)
    }
  })
  var re = flights.filter(f => f.kind == 'r'), maiden = flights.filter(f => f.kind == 'm')
  var hubList = d3.values(hubs)
  hubList.forEach(h => h.deg = h.inn.length + h.out.length)

  sel.html('').classed('kb-view', true)
  sel.append('h3').text('Flight patterns of MoMA’s data vis collection')
  var head = sel.append('div.kb-head')
  head.append('div.kb-credit').text('after Aaron Koblin, Flight Patterns, 2005')
  var legend = head.append('div.kb-legend')
  legend.appendMany('span', [['designer', '#3fa2ff'], ['artist', '#ffb340'], ['studio, company or newsroom', '#ff4f9a'], ['lab', '#6dff8e']])
    .html(d => '<i style="background:' + d[1] + '"></i>' + d[0])
  var replay = head.append('div.kb-btn').append('button').text('Replay').on('click', () => play())

  var chart = sel.append('div.kb-chart')
  var canvas = chart.append('canvas')
  var svg = chart.append('svg')

  var tt = d3.select('body').selectAll('.kb-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip kb-tt tooltip-hidden').merge(tt)

  var W, H, x, yA, yB, topH, botH, ctx, dpr, raf = null, focus = null, labeled = [], done = false, lastW = 0
  var L = t => Math.log(2030 - t)

  function build(){
    W = Math.max(300, Math.min(1000, sel.node().getBoundingClientRect().width || 1000))
    lastW = W
    var small = W < 600
    var M = {l: small ? 8 : 14, r: small ? 10 : 18}
    topH = small ? 190 : 290
    botH = small ? 130 : 200
    yA = topH + 14
    yB = yA + 12 + 2 * 14 + 16 + 2 * 14 + 4
    H = yB + botH + 10
    var x0 = M.l, x1 = W - M.r
    x = t => x0 + (x1 - x0) * (L(Y0) - L(Math.min(YN, t))) / (L(Y0) - L(YN))

    flights.forEach(f => {
      f.xa = x(f.ta); f.xb = x(f.tb)
      var dx = Math.abs(f.xb - f.xa), j = 0.9 + 0.2 * hash(f.id + (f.leg || 0))
      if (f.kind == 'r'){
        f.y0 = yA
        f.h = -Math.max(6, 2 * (topH - 8) * Math.pow(dx / (x1 - x0), 0.62)) * j
      } else {
        f.y0 = yB
        f.h = Math.max(4, 2 * (botH - 6) * Math.pow(dx / (x1 - x0), 0.62)) * j
      }
      f.cx = (f.xa + f.xb) / 2; f.cy = f.y0 + f.h
    })
    hubList.forEach(h => h.x = x(h.t))

    dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    canvas.at({width: Math.round(W * dpr), height: Math.round(H * dpr)}).st({width: W, height: H})
    ctx = canvas.node().getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    chart.st({height: H})
    svg.at({width: W, height: H})
    drawChrome(small)
    if (done) paint(1e9)
  }

  function drawChrome(small){
    svg.html('')
    // runway lines
    svg.append('line.kb-runway').at({x1: x(Y0), x2: x(YN), y1: yA, y2: yA})
    svg.append('line.kb-runway').at({x1: x(Y0), x2: x(YN), y1: yB, y2: yB})
    // year axis in the middle of the band, between the two label groups
    var ticks = small ? [1900, 1950, 1980, 2000, 2010, 2020] : [1880, 1925, 1950, 1970, 1990, 2000, 2010, 2015, 2020, 2023, 2026]
    var axY = yA + 12 + 2 * 14 + 8
    svg.append('g.kb-axis').appendMany('text', ticks).at({x: x, y: axY, textAnchor: (d, i) => i == 0 ? 'start' : 'middle'})
      .text((d, i) => i == 0 && d == Y0 ? '≤' + d : d)
    svg.append('text.kb-side').at({x: x(Y0), y: 14}).text('shown again, show to show')
    svg.append('text.kb-side').at({x: x(Y0), y: H - 6}).text('made, to first MoMA show')

    // hub labels in two groups of two lanes: reuse hubs hang from runway A, maiden-flight hubs stand on runway B.
    // lane 0 sits next to its runway; a tick may only pass through lanes it doesn't collide with.
    var meas = svg.append('text.kb-lab')
    labeled = []
    function place(cand, laneY, y0){
      var occ = [[], []], ticksAt = []
      function free(lane, a, b){ return occ[lane].every(r => b < r[0] || a > r[1]) }
      cand.forEach(h => {
        var txt = shortName(h.s) + ' ' + yr(h.s.year)
        meas.text(txt)
        var tw = meas.node().getComputedTextLength()
        var sides = [[h.x - 2, h.x + 4 + tw + 6], [h.x - 4 - tw - 6, h.x + 2]].filter(r => r[0] > 2 && r[1] < W - 2)
        var placed = false
        for (var k = 0; k < 2 && !placed; k++){
          var tickOk = true
          for (var j = 0; j < k && tickOk; j++) tickOk = free(j, h.x - 1.5, h.x + 1.5)
          if (!tickOk) break
          sides.forEach(r => {
            if (placed || !free(k, r[0], r[1]) || !ticksAt.every(t => t.lane <= k || t.x < r[0] || t.x > r[1])) return
            occ[k].push(r); ticksAt.push({x: h.x, lane: k})
            labeled.push({h: h, y0: y0, ly: laneY(k), txt: txt, flip: r[0] < h.x - 3})
            placed = true
          })
        }
      })
    }
    var candR = hubList.filter(h => h.deg > 0).sort((a, b) => b.deg - a.deg).slice(0, small ? 6 : 12)
    FIRST.forEach(id => { if (hubs[id] && candR.indexOf(hubs[id]) < 0) candR.push(hubs[id]) })
    candR.sort((a, b) => (FIRST.indexOf(b.id) + 1 ? 100 : 0) - (FIRST.indexOf(a.id) + 1 ? 100 : 0) || b.deg - a.deg)
    place(candR, k => yA + 12 + k * 14, yA)
    var done1 = labeled.map(d => d.h)
    var candM = hubList.filter(h => h.maiden.length >= 40 && done1.indexOf(h) < 0).sort((a, b) => b.maiden.length - a.maiden.length).slice(0, small ? 4 : 10)
    place(candM, k => yB - 8 - k * 14, yB)
    meas.remove()
    var lg = svg.append('g.kb-labels').appendMany('g', labeled)
    var ty = d => d.ly - 3.5
    lg.append('line').at({x1: d => d.h.x, x2: d => d.h.x, y1: d => d.y0, y2: ty})
    lg.append('line').at({x1: d => d.h.x, x2: d => d.h.x + (d.flip ? -3 : 3), y1: ty, y2: ty})
    lg.append('text').at({x: d => d.h.x + (d.flip ? -5 : 5), y: d => d.ly, textAnchor: d => d.flip ? 'end' : 'start'})
      .text(d => d.txt).classed('kb-lab', true)

    // Koblin's own work, labeled at the apex of its longest leg
    var kl = re.filter(f => f.id == KOBLIN).sort((a, b) => Math.abs(b.xb - b.xa) - Math.abs(a.xb - a.xa))[0]
    if (kl){
      svg.append('text.kb-self').at({x: kl.cx, y: kl.y0 + kl.h / 2 - 6, textAnchor: 'middle'}).text('Flight Patterns itself')
    }

    svg.append('rect.kb-hit').at({width: W, height: H})
      .on('mousemove', hover).on('touchstart', hover).on('mouseleave', () => { focus = null; tt.classed('tooltip-hidden', true); svg.selectAll('.kb-labels g').classed('on', false); if (done) paint(1e9) })
  }

  function strokeFlight(f, u, alpha, lw){
    var x0 = f.xa, y0 = f.y0, cx = f.cx, cy = f.cy, x2 = f.xb, y2 = f.y0
    ctx.globalAlpha = alpha; ctx.lineWidth = lw; ctx.strokeStyle = f.color
    ctx.beginPath(); ctx.moveTo(x0, y0)
    if (u >= 1) ctx.quadraticCurveTo(cx, cy, x2, y2)
    else {
      var ax = x0 + (cx - x0) * u, ay = y0 + (cy - y0) * u
      var bx = cx + (x2 - cx) * u, by = cy + (y2 - cy) * u
      ctx.quadraticCurveTo(ax, ay, ax + (bx - ax) * u, ay + (by - ay) * u)
      f.hx = ax + (bx - ax) * u; f.hy = ay + (by - ay) * u
    }
    ctx.stroke()
  }

  function paint(t){
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'lighter'
    var heads = []
    var fo = focus ? (f => f.to == focus.id || f.from == focus.id) : null
    var aM = W < 600 ? 0.05 : 0.075, aR = W < 600 ? 0.5 : 0.42
    for (var pass = 0; pass < 2; pass++){
      var list = pass ? re : maiden
      for (var i = 0; i < list.length; i++){
        var f = list[i]
        if (t < f.ta) continue
        var u = f.tb > f.ta ? Math.min(1, (t - f.ta) / (f.tb - f.ta)) : 1
        var a = f.kind == 'r' ? aR : aM, lw = f.kind == 'r' ? 1 : 0.8
        if (fo){ if (fo(f)){ a = Math.min(1, a * 2.2); lw *= 1.3 } else a *= 0.18 }
        if (f.id == KOBLIN && !fo){ a = 0.95; lw = 1.4; f.colorKeep = f.color; f.color = '#ffffff' }
        strokeFlight(f, u, a, lw)
        if (f.colorKeep){ f.color = f.colorKeep; f.colorKeep = null }
        if (u < 1) heads.push(f)
      }
    }
    // planes: bright heads of flights still in the air
    ctx.globalAlpha = 0.9
    heads.forEach(f => { ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.hx, f.hy, f.kind == 'r' ? 1.6 : 1.1, 0, 7); ctx.fill() })
    ctx.globalCompositeOperation = 'source-over'
    if (t < YN){
      ctx.globalAlpha = 0.85; ctx.fillStyle = '#fff'
      ctx.font = (W < 600 ? 22 : 34) + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'
      ctx.textAlign = 'right'
      ctx.fillText(Math.floor(Math.max(Y0, t)), W - 14, W < 600 ? 50 : 66)
    }
    ctx.globalAlpha = 1
  }

  function play(){
    if (raf) cancelAnimationFrame(raf)
    done = false
    focus = null
    var dur = 9000, t0 = null
    var la = L(Y0) - 0.02, lb = L(YN)
    function frame(now){
      if (t0 == null) t0 = now
      var p = Math.min(1, (now - t0) / dur)
      // the clock runs evenly in projected space: decades early, months at the end
      var t = 2030 - Math.exp(la - (la - lb) * p)
      paint(p >= 1 ? 1e9 : t)
      if (p < 1) raf = requestAnimationFrame(frame)
      else { raf = null; done = true }
    }
    raf = requestAnimationFrame(frame)
  }

  function hover(){
    if (!done) return
    var m = d3.mouse(this), best = null, bd = 16
    hubList.forEach(h => { if (h.deg + h.maiden.length < 1) return; var d = Math.abs(h.x - m[0]) - (h.deg ? 2 : 0); if (d < bd){ bd = d; best = h } })
    if (best != focus){ focus = best; paint(1e9) }
    svg.selectAll('.kb-labels g').classed('on', d => focus && d.h == focus)
    if (!focus){ tt.classed('tooltip-hidden', true); return }
    var h = focus, s = h.s
    var again = {}
    h.inn.concat(h.out).forEach(f => again[f.id] = f.w)
    var top = d3.entries(again).sort((a, b) => (b.value.shows || []).length - (a.value.shows || []).length).slice(0, 4)
    var html = '<b>' + esc(s.title) + '</b> ' + s.year +
      '<div class="kb-n"><span>' + h.inn.length + '</span> flown in from earlier shows · <span>' + h.out.length + '</span> flown on later · <span>' + h.maiden.length + '</span> shown at MoMA for the first time</div>'
    if (top.length) html += '<div class="kb-w">' + top.map(d => esc(String(d.value.title || '').slice(0, 48)) + ' <span>' + (d.value.shows || []).length + ' shows</span>').join('<br>') + '</div>'
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event.touches ? d3.event.touches[0] : d3.event, ttw = tt.node().offsetWidth
    var px = e.pageX + 14
    if (px + ttw > window.innerWidth + window.pageXOffset - 8) px = e.pageX - ttw - 14
    tt.st({left: Math.max(4, px), top: e.pageY + 14})
  }

  build()
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduce || !window.IntersectionObserver){ done = true; paint(1e9) }
  else {
    paint(Y0 - 1)
    var io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)){ io.disconnect(); play() }
    }, {threshold: 0.35})
    io.observe(chart.node())
  }
  window.addEventListener('resize', () => {
    var w = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    if (Math.abs(w - lastW) > 4) build()
    if (!raf) paint(done ? 1e9 : Y0 - 1)
  })
}
