// style-windmap: homage to Viégas & Wattenberg's Wind Map. Each work is a particle stream
// that starts at the year it was made and flows through every MoMA show it was in.
window.views = window.views || {}
window.views['style-windmap'] = function(sel, data){
  var NAVY = '#1d3557', FD = '5926', Y0 = 1929, Y1 = 2026
  var state = {set: 'show', hl: FD, playing: !matchMedia('(prefers-reduced-motion: reduce)').matches}
  var hoverShow = null, raf = null, visible = true

  var showById = {}
  data.shows.forEach(s => showById[s.id] = s)
  var allWorks = d3.entries(data.works)
    .map(d => Object.assign({id: d.key}, d.value))
    .filter(w => w.shows && w.shows.some(id => showById[id] && showById[id].year))
  var shows = data.shows.filter(s => s.year && s.work_ids && s.work_ids.length)

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function hash(str){ var h = 2166136261; for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }
  function short(t){ return t.split(/:| — /)[0].trim() }

  sel.html('').classed('wm-view', true)
  sel.append('h3').text('Works drifting through MoMA shows')
  var controls = sel.append('div.controls')
  function toggle(label, key, opts){
    var ctl = controls.append('div.ctl')
    if (label) ctl.append('span.ctl-label').text(label)
    var g = ctl.append('div.toggle')
    g.appendMany('button', opts).text(d => d[1])
      .classed('on', d => state[key] == d[0])
      .on('click', d => {
        state[key] = d[0]
        g.selectAll('button').classed('on', e => state[key] == e[0])
        if (key == 'set') build(); else { drawNodes(); paintStatic() }
      })
  }
  toggle('Streams start at', 'set', [['show', 'First show'], ['made', 'Year made']])
  toggle('Highlight', 'hl', [[FD, 'Full Disclosure'], ['', 'None']])
  var playBtn = controls.append('div.ctl').append('div.toggle').append('button')
    .on('click', () => { state.playing = !state.playing; setPlay() })

  var chart = sel.append('div.chart')
  var canvas = chart.append('canvas')
  var svg = chart.append('svg')

  var tt = d3.select('body').selectAll('.wm-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip wm-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, ttw = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  var W, H, M = {top: 14, right: 12, bottom: 24, left: 12}, x, ctx, dpr, nodes, nodeById, works, particles, quad, STEP = 1.5

  function build(){
    W = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    H = Math.round(Math.max(380, Math.min(560, W * 0.56)))
    var iw = W - M.left - M.right, ih = H - M.top - M.bottom
    x = d3.scaleLinear().domain([Y0, Y1]).range([M.left, M.left + iw])

    works = allWorks.filter(w => state.set == 'made' || w.shows.filter(id => showById[id]).length > 1)

    // shows: x fixed at start year, y settled by a force layout that pulls shows sharing works together
    var r = d3.scaleSqrt().domain([1, 366]).range([2.2, W < 600 ? 9 : 13])
    nodes = shows.map(s => ({id: s.id, s: s, r: r(s.work_ids.length), fx: x(s.year + (+(s.start || '').slice(5, 7) || 6) / 12 - 0.5), y: M.top + ih * hash(s.id)}))
    nodeById = {}
    nodes.forEach(n => nodeById[n.id] = n)
    var pair = {}
    allWorks.forEach(w => {
      var ss = w.shows.filter(id => nodeById[id])
      for (var i = 1; i < ss.length; i++){ var k = ss[i - 1] + '|' + ss[i]; pair[k] = (pair[k] || 0) + 1 }
    })
    var links = d3.entries(pair).map(d => ({source: d.key.split('|')[0], target: d.key.split('|')[1], n: d.value}))
    var sim = d3.forceSimulation(nodes)
      .force('link', d3.forceLink(links).id(d => d.id).strength(d => Math.min(1, 0.05 + d.n / 12)))
      .force('collide', d3.forceCollide(d => d.r + 2.5).iterations(3))
      .stop()
    for (var i = 0; i < 300; i++) sim.tick()
    // rank-spread the settled order over the full height, then relax overlaps only
    nodes.slice().sort((a, b) => a.y - b.y).forEach((n, i) => n.y = M.top + 8 + (ih - 16) * i / (nodes.length - 1))
    sim.force('link', null).force('y', d3.forceY(d => d.y).strength(0.15)).alpha(0.6)
    for (var i = 0; i < 200; i++){
      sim.tick()
      nodes.forEach(n => n.y = Math.max(M.top + n.r, Math.min(M.top + ih - n.r, n.y)))
    }
    nodes.forEach(n => n.x = n.fx)

    // each work: horizontal wind from year made into its first show, then curves show to show
    var quadPts = []
    works.forEach(w => {
      var ns = w.shows.map(id => nodeById[id]).filter(Boolean)
      w.n = ns.length
      var off = (hash(w.id) - 0.5) * 1.7
      var pts = []
      var y0 = ns[0].y + off * ns[0].r
      var xs = state.set == 'made' && w.year_made && w.year_made < Y1 ? Math.max(M.left, x(w.year_made)) : ns[0].x - 6
      if (xs > ns[0].x) xs = ns[0].x - 6
      for (var px = xs; px < ns[0].x; px += STEP) pts.push(px, y0)
      for (var j = 1; j < ns.length; j++){
        var a = ns[j - 1], b = ns[j]
        var ax = a.x, ay = a.y + off * a.r, bx = b.x, by = b.y + off * b.r
        var dx = Math.max(10, bx - ax) / 2
        // sample bezier, then resample by arc length
        var seg = [], prev = null, len = 0
        for (var t = 0; t <= 1.0001; t += 0.01){
          var u = 1 - t
          var qx = u*u*u*ax + 3*u*u*t*(ax + dx) + 3*u*t*t*(bx - dx) + t*t*t*bx
          var qy = u*u*u*ay + 3*u*u*t*ay + 3*u*t*t*by + t*t*t*by
          if (prev) len += Math.hypot(qx - prev[0], qy - prev[1])
          seg.push([qx, qy, len]); prev = [qx, qy]
        }
        for (var s = 0, k = 0; s < len; s += STEP){
          while (k < seg.length - 2 && seg[k + 1][2] < s) k++
          var f = (s - seg[k][2]) / Math.max(1e-6, seg[k + 1][2] - seg[k][2])
          pts.push(seg[k][0] + f * (seg[k + 1][0] - seg[k][0]), seg[k][1] + f * (seg[k + 1][1] - seg[k][1]))
        }
      }
      pts.push(ns[ns.length - 1].x, ns[ns.length - 1].y + off * ns[ns.length - 1].r)
      w.pts = new Float32Array(pts)
      w.np = pts.length / 2
      w.inShow = {}
      ns.forEach(n => w.inShow[n.id] = 1)
      if (w.n > 1) for (var q = 0; q < w.np; q += 4) quadPts.push([w.pts[2*q], w.pts[2*q + 1], w])
    })
    quad = d3.quadtree().x(d => d[0]).y(d => d[1]).addAll(quadPts)

    particles = []
    works.forEach(w => {
      var cnt = Math.max(1, Math.round(w.np * STEP / (w.n > 1 ? 30 : 110)))
      for (var i = 0; i < cnt; i++) particles.push({w: w, i: Math.floor(Math.random() * w.np), sp: 1 + Math.random() * 0.6})
    })

    dpr = window.devicePixelRatio || 1
    canvas.at({width: W * dpr, height: H * dpr}).st({width: W, height: H})
    ctx = canvas.node().getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    chart.st({height: H})
    svg.at({width: W, height: H})
    drawAxis()
    drawNodes()
    paintStatic()
    setPlay()
  }

  function drawAxis(){
    svg.html('')
    var ax = svg.append('g.axis').translate([0, H - M.bottom + 8])
    var ticks = d3.range(1930, 2030, W < 600 ? 20 : 10)
    ax.appendMany('text', ticks).at({x: x, y: 8, textAnchor: 'middle'}).text(d => d)
    svg.append('g.grid').appendMany('line', ticks)
      .at({x1: x, x2: x, y1: M.top, y2: H - M.bottom + 2})
    svg.append('g.nodes')
    svg.append('g.labels')
    svg.append('rect.hit').at({width: W, height: H, fill: 'transparent'})
      .on('mousemove', function(){
        var m = d3.mouse(this), best = null, bd = 1e9
        nodes.forEach(n => { var d = Math.hypot(n.x - m[0], n.y - m[1]) - n.r; if (d < bd){ bd = d; best = n } })
        if (bd < 5){
          setHover(best.id)
          var s = best.s
          return showTT('<b>' + esc(s.title) + '</b><br>' + s.year + ' · ' + s.work_ids.length + ' works' +
            (s.list_complete ? '' : ' known (partial list)') + (s.venue != 'MoMA' ? '<br>' + esc(s.venue) : ''))
        }
        setHover(null)
        var hit = quad.find(m[0], m[1], 8)
        if (hit){
          var w = hit[2]
          return showTT('<b>' + esc(w.title) + '</b><br>' + esc((w.artist_display || '').slice(0, 90)) +
            (w.year_made ? ', ' + w.year_made : '') + '<div class="wm-shows">' +
            w.shows.filter(id => showById[id]).map(id => '<div><span>' + showById[id].year + '</span> ' + esc(short(showById[id].title)) + '</div>').join('') + '</div>')
        }
        hideTT()
      })
      .on('mouseleave', () => { setHover(null); hideTT() })
      .on('click', () => {
        var id = hoverShow
        if (id && showById[id].url) window.open(showById[id].url, '_blank')
      })
  }

  function hlId(){ return hoverShow || state.hl }
  function setHover(id){
    if (id == hoverShow) return
    hoverShow = id
    svg.select('.hit').st({cursor: id ? 'pointer' : null})
    drawNodes()
    paintStatic()
  }

  function drawNodes(){
    var h = hlId()
    svg.select('.nodes').html('').appendMany('circle', nodes)
      .at({cx: d => d.x, cy: d => d.y, r: d => d.r})
      .classed('on', d => d.id == h)
    // label the shows most works pass through more than once, plus the highlighted one
    var recur = {}
    allWorks.forEach(w => { if (w.shows.length > 1) w.shows.forEach(id => recur[id] = (recur[id] || 0) + 1) })
    var top = nodes.slice().sort((a, b) => (recur[b.id] || 0) - (recur[a.id] || 0)).slice(0, W < 600 ? 4 : 9)
    var hn = nodeById[h]
    top = top.filter(n => n != hn)
    if (hn) top.unshift(hn)
    var lab = svg.select('.labels').html('').appendMany('text', top)
      .classed('on', d => d.id == h)
      .text(d => short(d.s.title) + ' ' + d.s.year)
    var placed = []
    lab.each(function(d){
      var right = d.x < W * 0.62, el = d3.select(this)
      el.at({x: d.x + (right ? 1 : -1) * (d.r + 4), y: d.y + 4, textAnchor: right ? 'start' : 'end'})
      var b = this.getBBox()
      var hit = placed.some(p => b.x < p.x + p.width + 4 && p.x < b.x + b.width + 4 && b.y < p.y + p.height && p.y < b.y + b.height)
      if (hit && d.id != h) return el.remove()
      placed.push(b)
    })
  }

  // static frame: faint full paths, so the picture reads when paused or reduced-motion
  function paintStatic(){
    if (!ctx) return
    ctx.clearRect(0, 0, W, H)
    var h = hlId()
    ;[false, true].forEach(isHl => {
      ctx.beginPath()
      works.forEach(w => {
        if (!!w.inShow[h] != isHl) return
        ctx.moveTo(w.pts[0], w.pts[1])
        for (var i = 3; i < w.np; i += 3) ctx.lineTo(w.pts[2*i], w.pts[2*i + 1])
        ctx.lineTo(w.pts[2*w.np - 2], w.pts[2*w.np - 1])
      })
      ctx.strokeStyle = isHl ? 'rgba(29,53,87,.32)' : 'rgba(80,80,80,' + (state.playing ? 0.035 : 0.09) + ')'
      ctx.lineWidth = isHl ? 0.8 : 0.6
      ctx.stroke()
    })
  }

  function frame(){
    raf = null
    if (!state.playing || !visible) return
    // fade toward the static frame: wipe a bit of alpha each frame (trails), then redraw faint paths rarely
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = 'rgba(0,0,0,.075)'
    ctx.fillRect(0, 0, W * dpr, H * dpr)
    ctx.restore()
    var h = hlId()
    var groups = [[], [], []] // single-show gray, recurring gray, highlighted navy
    particles.forEach(p => {
      var w = p.w, i0 = Math.floor(p.i)
      p.i += p.sp
      var i1 = Math.floor(p.i)
      if (i1 >= w.np){ p.i = 0; return }
      groups[w.inShow[h] ? 2 : w.n > 1 ? 1 : 0].push(w.pts[2*i0], w.pts[2*i0 + 1], w.pts[2*i1], w.pts[2*i1 + 1])
    })
    var styles = [['rgba(90,90,90,.28)', 0.8], ['rgba(40,40,40,.6)', 1.1], ['rgba(29,53,87,.85)', 1.3]]
    groups.forEach((g, k) => {
      ctx.beginPath()
      for (var i = 0; i < g.length; i += 4){ ctx.moveTo(g[i], g[i + 1]); ctx.lineTo(g[i + 2], g[i + 3]) }
      ctx.strokeStyle = styles[k][0]; ctx.lineWidth = styles[k][1]
      ctx.stroke()
    })
    raf = requestAnimationFrame(frame)
  }

  function setPlay(){
    playBtn.text(state.playing ? 'Pause' : 'Play').classed('on', !state.playing)
    paintStatic()
    if (state.playing && !raf && visible) raf = requestAnimationFrame(frame)
  }

  if (window.IntersectionObserver){
    new IntersectionObserver(es => {
      visible = es[0].isIntersecting
      if (visible && state.playing && !raf && ctx) raf = requestAnimationFrame(frame)
    }).observe(sel.node())
  }

  build()
  var lastW = W
  window.addEventListener('resize', () => {
    clearTimeout(build.t)
    build.t = setTimeout(() => {
      var nw = Math.min(1000, sel.node().getBoundingClientRect().width)
      if (nw != lastW){ lastW = nw; build() }
    }, 200)
  })
}
