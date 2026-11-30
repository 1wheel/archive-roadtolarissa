// style-opte: homage to Barrett Lyon's Opte Project, Mapping the Internet (2003). MoMA is the
// root; departments, shows, works and makers branch out as one force-laid graph, each link lit
// in the neon of the decade it was made. Layout is frozen in data/style-opte.json
// (data/build_style_opte.cjs); nodes the layout doesn't know yet sit beside their parent.
window.views = window.views || {}
;(function(){
var SRC = (document.currentScript || {}).src || location.href
window.views['style-opte'] = function(sel, data){
  var DEPT = {'Architecture & Design': 'A&D', 'Drawings & Prints': 'D&P', 'Painting & Sculpture': 'P&S',
    'Photography': 'Photo', 'Media and Performance': 'Media', 'Film': 'Film'}
  var DEPT_NAME = {'A&D': 'Architecture & Design', 'D&P': 'Drawings & Prints', 'P&S': 'Painting & Sculpture',
    Photo: 'Photography', Media: 'Media and Performance', Film: 'Film', Other: 'No department'}
  var NEON = {1920: '#ff2f6d', 1930: '#ff3b30', 1940: '#ff7f1a', 1950: '#ffc61a', 1960: '#e9ff2b', 1970: '#78ff3c',
    1980: '#1fff9b', 1990: '#19f0ff', 2000: '#2f9bff', 2010: '#8f7dff', 2020: '#ff3df2'}
  var state = {mode: 'all'}

  var works = data.works || {}, artists = data.artists || {}
  var shows = (data.shows || []).filter(s => (s.fit == 'core' || s.fit == 'borderline') && s.year)
  var showById = {}; shows.forEach(s => showById[s.id] = s)
  function dec(y){ return Math.floor(y / 10) * 10 }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function short(t){ t = String(t || '').split(/: | — | \(/)[0].trim(); return t.length > 30 ? t.slice(0, 28).trim() + '…' : t }
  function hash(str){ var h = 2166136261; for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 10000) / 10000 }
  function deptOf(s){
    if (DEPT[s.department]) return DEPT[s.department]
    var c = {}
    ;(s.work_ids || []).forEach(id => { var d = DEPT[(works[id] || {}).department]; if (d) c[d] = (c[d] || 0) + 1 })
    return Object.keys(c).sort((a, b) => c[b] - c[a])[0] || 'Other'
  }

  // graph: root → department → show → work → maker
  var nodes = [], byId = {}, links = []
  function node(id, t, o){ if (!byId[id]){ byId[id] = Object.assign({id, t, nb: []}, o); nodes.push(byId[id]) } return byId[id] }
  function link(a, b, t, d){ var l = {a, b, t, dec: d}; links.push(l); a.nb.push(l); b.nb.push(l) }
  var root = node('root', 0, {name: 'MoMA'})
  shows.forEach(s => {
    var dk = deptOf(s)
    var d = node('d:' + dk, 1, {name: dk, shows: 0, links: 0})
    if (!d.nb.some(l => l.a == root)) link(root, d, 1, null)
    d.shows++
    var sn = node('s:' + s.id, 2, {show: s, dec: dec(s.year)})
    link(d, sn, 2, dec(s.year))
  })
  d3.entries(works).forEach(e => {
    var w = e.value, ss = (w.shows || []).filter(x => showById[x])
    if (!ss.length) return
    var decs = ss.map(x => dec(showById[x].year)).filter((v, i, a) => a.indexOf(v) == i).sort()
    var wn = node('w:' + e.key, 3, {work: w, decs, dec: decs[0]})
    ss.forEach(x => link(byId['s:' + x], wn, 3, dec(showById[x].year)))
    ;(w.artists || []).forEach(a => {
      var mn = node('m:' + a, 4, {artist: artists[a] || {name: a}, decs: {}, nw: 0})
      mn.nw++
      decs.forEach(d => mn.decs[d] = 1)
      link(wn, mn, 4, decs[0])
    })
  })
  nodes.forEach(n => { if (n.t == 4) n.span = Object.keys(n.decs).length })
  nodes.forEach(n => { if (n.t == 2){ var wl = n.nb.filter(l => l.t == 3); n.nw = wl.length; n.br = wl.filter(l => l.b.decs.length > 1).length } })
  var showRank = nodes.filter(n => n.t == 2).sort((a, b) => b.nw - a.nw)
  showRank.forEach((n, i) => n.rank = i)
  nodes.filter(n => n.t == 2).sort((a, b) => b.br - a.br).forEach((n, i) => n.brank = n.br ? i : 1e9)
  var nBridgeWorks = nodes.filter(n => n.t == 3 && n.decs.length > 1).length
  function isBridge(l){ return (l.t == 3 && l.b.decs.length > 1) || (l.t == 4 && l.a.decs.length > 1) }
  var decades = d3.set(links.filter(l => l.dec != null).map(l => l.dec)).values().map(Number).sort((a, b) => a - b)

  sel.html('').classed('opte-view', true)
  sel.append('h3').text('Mapping MoMA, 1929–2026')
  sel.append('div.credit').text('after Barrett Lyon, The Opte Project: Mapping the Internet, 2003')
  var controls = sel.append('div.controls')
  var mt = controls.append('div.toggle')
  mt.appendMany('button', [['all', 'All links'], ['bridge', 'Links across decades']]).text(d => d[1])
    .classed('on', d => d[0] == state.mode)
    .on('click', d => { state.mode = d[0]; mt.selectAll('button').classed('on', e => e[0] == state.mode); draw() })
  var zt = controls.append('div.toggle')
  zt.appendMany('button', [['in', '+'], ['out', '−'], ['reset', 'Reset']]).text(d => d[1])
    .on('click', d => {
      var c = canvas.transition().duration(450)
      if (d[0] == 'reset') zoom.transform(c, d3.zoomIdentity)
      else zoom.scaleBy(c, d[0] == 'in' ? 2 : .5)
    })

  var chart = sel.append('div.chart')
  var canvas = chart.append('canvas')
  // Opte's key: coloured names set on the black, in a corner of the map
  var legend = chart.append('div.legend')
  legend.appendMany('span.chip', decades).st({color: d => NEON[d]}).text(d => d + 's')
  sel.append('div.counts').text(d3.format(',')(shows.length) + ' shows · ' + d3.format(',')(nodes.filter(n => n.t == 3).length) + ' works · ' +
    d3.format(',')(nodes.filter(n => n.t == 4).length) + ' makers · ' + d3.format(',')(nBridgeWorks) + ' works shown in more than one decade')

  var tt = d3.select('body').selectAll('.opte-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip opte-tt tooltip-hidden').merge(tt)

  var W, H, dpr, ctx, base, hover = null, transform = d3.zoomIdentity, quad, armed = false
  var zoom = d3.zoom().scaleExtent([1, 40])
    .filter(() => {
      var e = d3.event
      if (e.type == 'wheel') return armed || e.ctrlKey
      if (e.type == 'touchstart') return e.touches.length > 1
      return !e.button
    })
    .on('zoom', () => { transform = d3.event.transform; draw() })
  canvas.on('mousedown.arm', () => armed = true)
    .call(zoom)
    .on('mouseleave.arm', () => { armed = false; hover = null; hideTT(); draw() })
    .on('mousemove.hover', function(){ pick(d3.mouse(this)) })
    .on('click.hover', function(){ pick(d3.mouse(this)) })

  fetch(new URL('../data/style-opte.json', SRC).href).then(r => r.ok ? r.json() : {pos: {}}).catch(() => ({pos: {}})).then(lay => {
    var pos = lay.pos || {}
    // place nodes in layout order; unknown ones orbit the first parent that has a position
    nodes.forEach(n => { var p = pos[n.id]; if (p){ n.x = p[0]; n.y = p[1] } })
    nodes.forEach(n => {
      if (n.x != null) return
      var par = n.nb.map(l => l.a == n ? null : l.a).filter(p => p && p.x != null)[0] || root
      if (par.x == null){ par.x = 0; par.y = 0 }
      var a = hash(n.id) * 2 * Math.PI, r = [0, 60, 40, 16, 8][n.t]
      n.x = par.x + r * Math.cos(a); n.y = par.y + r * Math.sin(a)
    })
    size()
    var rt = null
    d3.select(window).on('resize.opte', () => { clearTimeout(rt); rt = setTimeout(size, 150) })
  })

  function size(){
    W = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    H = W < 600 ? Math.round(W * 1.18) : Math.round(Math.min(820, W * .8))
    dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    canvas.attr('width', W * dpr).attr('height', H * dpr).st({width: W, height: H})
    chart.st({height: H})
    ctx = canvas.node().getContext('2d')
    // turn the cloud so its long axis runs along the canvas's long side
    var mx = d3.mean(nodes, n => n.x), my = d3.mean(nodes, n => n.y)
    var sxx = d3.mean(nodes, n => (n.x - mx) * (n.x - mx)), syy = d3.mean(nodes, n => (n.y - my) * (n.y - my)), sxy = d3.mean(nodes, n => (n.x - mx) * (n.y - my))
    var th = -.5 * Math.atan2(2 * sxy, sxx - syy) + (H > W ? Math.PI / 2 : 0), ct = Math.cos(th), st = Math.sin(th)
    nodes.forEach(n => { n.rx = (n.x - mx) * ct - (n.y - my) * st; n.ry = (n.x - mx) * st + (n.y - my) * ct })
    var xs = nodes.map(n => n.rx), ys = nodes.map(n => n.ry)
    var x0 = d3.min(xs), x1 = d3.max(xs), y0 = d3.min(ys), y1 = d3.max(ys)
    // leave the bottom strip for the key
    var lh = legend.node().offsetHeight + 8, pad = 14, k = Math.min((W - 2 * pad) / (x1 - x0), (H - lh - 2 * pad) / (y1 - y0))
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
    nodes.forEach(n => { n.bx = W / 2 + (n.rx - cx) * k; n.by = (H - lh) / 2 + (n.ry - cy) * k })
    zoom.extent([[0, 0], [W, H]]).translateExtent([[-W * .25, -H * .25], [W * 1.25, H * 1.25]])
    draw()
  }

  function draw(){
    if (!ctx) return
    var t = transform
    nodes.forEach(n => { n.sx = t.applyX(n.bx); n.sy = t.applyY(n.by) })
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H)
    ctx.globalCompositeOperation = 'lighter'
    var focus = hover ? d3.set(hover.nb.map(l => l.a.id + '>' + l.b.id)) : null
    var lw = Math.min(1.4, .5 * Math.pow(t.k, .35))
    var bright = state.mode == 'all' && !focus ? .42 : .07
    // one path per decade, dim pass then the lit pass on top
    decades.concat(null).forEach(dk => {
      var col = dk == null ? '#ffffff' : NEON[dk]
      ctx.strokeStyle = col
      ctx.lineWidth = lw
      ctx.globalAlpha = bright
      ctx.beginPath()
      links.forEach(l => { if (l.dec == dk) seg(l) })
      ctx.stroke()
      var lit = links.filter(l => l.dec == dk && (focus ? focus.has(l.a.id + '>' + l.b.id) : state.mode == 'bridge' && isBridge(l)))
      if (lit.length){
        ctx.globalAlpha = .95
        ctx.lineWidth = lw * 2
        ctx.beginPath(); lit.forEach(seg); ctx.stroke()
      }
    })
    function seg(l){ ctx.moveTo(l.a.sx, l.a.sy); ctx.lineTo(l.b.sx, l.b.sy) }
    // hubs
    ctx.globalAlpha = 1
    nodes.forEach(n => {
      if (n.t > 2) return
      var r = n.t == 0 ? 4 : n.t == 1 ? 3 : 1 + Math.sqrt(n.nw) * .22 * Math.min(2.5, Math.sqrt(t.k))
      ctx.fillStyle = n.t < 2 ? '#fff' : NEON[n.dec]
      ctx.beginPath(); ctx.arc(n.sx, n.sy, r, 0, 2 * Math.PI); ctx.fill()
    })
    if (hover){
      ctx.globalCompositeOperation = 'source-over'
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(hover.sx, hover.sy, 5, 0, 2 * Math.PI); ctx.stroke()
    }
    labels()
    quad = d3.quadtree().x(n => n.sx).y(n => n.sy).addAll(nodes.filter(n => n.sx > -10 && n.sx < W + 10 && n.sy > -10 && n.sy < H + 10))
  }

  // labels: freeze positions, then place greedily by priority; a label that would collide is dropped
  function labels(){
    var k = transform.k, mobile = W < 600
    var cand = []
    nodes.forEach(n => {
      if (n.sx < 0 || n.sx > W || n.sy < 0 || n.sy > H) return
      if (n.t == 4 && /^(various|unknown|anonymous)/i.test(n.artist.name || '')) return
      if (n.t == 0) cand.push({n, text: 'MoMA', pri: 2e6, cls: 'root'})
      else if (n.t == 1) cand.push({n, text: (DEPT_NAME[n.name] || n.name).toUpperCase(), pri: 1e6 + n.nb.length, cls: 'dept'})
      else if (n.t == 2 && state.mode == 'bridge' && n.brank < (mobile ? 9 : 16) * k) cand.push({n, text: short(n.show.title) + ' ' + n.show.year, pri: 5e4 + n.br, cls: 'show'})
      else if (n.t == 2 && state.mode == 'all' && n.rank < (mobile ? 12 : 30) * k * k) cand.push({n, text: short(n.show.title) + ' ' + n.show.year, pri: 1e4 + n.nw, cls: 'show'})
      else if (n.t == 4 && state.mode == 'bridge' && n.span >= 4 && (!mobile || k > 1.5 || n.span >= 5)) cand.push({n, text: n.artist.name || '', pri: 2e4 + n.span * 100 + n.nw, cls: 'maker'})
      else if (n.t == 4 && k >= 4 && n.nw >= 12 / k * 4) cand.push({n, text: n.artist.name || '', pri: n.nw, cls: 'maker'})
      else if (n.t == 3 && k >= 10) cand.push({n, text: short(n.work.title), pri: n.decs.length, cls: 'work'})
    })
    if (hover){
      cand.forEach(c => { if (c.n == hover) c.pri = 1e9 })
      if (!cand.some(c => c.n == hover)) cand.push({n: hover, text: hover.t == 2 ? short(hover.show.title) + ' ' + hover.show.year : hover.t == 3 ? short(hover.work.title) : hover.t == 4 ? hover.artist.name : 'MoMA', pri: 1e9, cls: 'maker'})
    }
    cand.sort((a, b) => b.pri - a.pri)
    var lb = legend.node(), placed = [[lb.offsetLeft, lb.offsetTop, lb.offsetWidth, lb.offsetHeight]]
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    cand.forEach(c => {
      var fs = c.cls == 'root' ? 13 : c.cls == 'dept' ? 9.5 : mobile ? 10 : 11
      ctx.font = (c.cls == 'root' ? '700 ' : c.cls == 'dept' ? '600 ' : c.cls == 'show' ? '600 ' : '400 ') + fs + 'px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'
      if (ctx.letterSpacing != null) ctx.letterSpacing = c.cls == 'dept' ? '1px' : '0px'
      var w = ctx.measureText(c.text).width, h = fs + 2, x = c.n.sx, y = c.n.sy
      var opts = [[x + 6, y - h / 2], [x - 6 - w, y - h / 2], [x - w / 2, y - 7 - h], [x - w / 2, y + 7]]
      var spot = opts.find(o => o[0] > 2 && o[0] + w < W - 2 && o[1] > 2 && o[1] + h < H - 2 &&
        !placed.some(p => o[0] < p[0] + p[2] + 3 && o[0] + w + 3 > p[0] && o[1] < p[1] + p[3] && o[1] + h > p[1]))
      if (!spot) return
      placed.push([spot[0], spot[1], w, h])
      ctx.strokeStyle = 'rgba(0,0,0,.92)'; ctx.lineWidth = 3.5
      ctx.strokeText(c.text, spot[0], spot[1] + h / 2)
      ctx.fillStyle = c.cls == 'root' ? '#fff' : c.cls == 'dept' ? '#bbb' : c.cls == 'show' ? NEON[c.n.dec] : c.cls == 'maker' ? '#f2f2f2' : '#cfcfcf'
      ctx.fillText(c.text, spot[0], spot[1] + h / 2)
      if (ctx.letterSpacing != null) ctx.letterSpacing = '0px'
    })
  }

  function pick(m){
    if (!quad) return
    var n = quad.find(m[0], m[1], 10) || null
    if (n == hover) return n && moveTT()
    hover = n
    draw()
    if (!n) return hideTT()
    tt.html(ttHtml(n)).classed('tooltip-hidden', false)
    moveTT()
  }
  function moveTT(){
    var e = d3.event, ttw = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }
  function sw(d){ return '<i class="sw" style="background:' + NEON[d] + '"></i>' }
  function ttHtml(n){
    if (n.t == 0) return '<b>MoMA</b><div>' + shows.length + ' shows · ' + links.length.toLocaleString() + ' links</div>'
    if (n.t == 1){
      var ws = d3.sum(n.nb.filter(l => l.t == 2), l => l.b.nw)
      return '<b>' + esc(DEPT_NAME[n.name] || n.name) + '</b><div>' + n.shows + ' shows · ' + ws.toLocaleString() + ' show–work links</div>'
    }
    if (n.t == 2){
      var s = n.show, br = n.nb.filter(l => l.t == 3 && l.b.decs.length > 1).length
      return sw(n.dec) + '<b>' + esc(s.title) + '</b> ' + s.year +
        ((s.curators || []).length ? '<div class="sub">' + esc(s.curators.slice(0, 3).join(', ')) + '</div>' : '') +
        '<div>' + n.nw + ' works' + (br ? ' · ' + br + ' also shown in another decade' : '') + '</div>'
    }
    if (n.t == 3){
      var w = n.work
      return '<b>' + esc(w.title) + '</b>' + (w.year_made ? ' ' + w.year_made : '') +
        '<div class="sub">' + esc(w.artist_display || '') + '</div><div class="shows">' +
        n.nb.filter(l => l.t == 3).map(l => l.a.show).sort((a, b) => a.year - b.year)
          .map(s => sw(dec(s.year)) + '<span>' + s.year + '</span> ' + esc(short(s.title))).join('<br>') + '</div>'
    }
    var a = n.artist
    return '<b>' + esc(a.name) + '</b>' + (a.nationality ? '<div class="sub">' + esc(a.nationality) + (a.birth ? ', born ' + a.birth : '') + '</div>' : '') +
      '<div>' + n.nw + ' work' + (n.nw > 1 ? 's' : '') + '</div><div class="shows">' +
      Object.keys(n.decs).sort().map(d => sw(d) + d + 's').join(' ') + '</div>'
  }
}
})()
