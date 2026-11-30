// style-thinkingmachine: homage to Wattenberg & Walczak's Thinking Machine 4 (2003).
// Shows sit on a chessboard in date order. Every time a work goes on to a later show,
// one translucent curve is played from square to square; the curves pile up into lines of force.
window.views = window.views || {}
window.views['style-thinkingmachine'] = function(sel, data){
  var ORANGE = '#ff7a1f', BLUE = '#4f8dff', TM4 = '110350', REST = .3
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches

  var shows = (data.shows || []).filter(s => s && s.id)
  var showById = {}
  shows.forEach(s => showById[s.id] = s)
  function key(s){ return s.start || (s.year ? s.year + '-06-01' : '9999') }
  function isAnt(s){ return (s.curators || []).some(c => /Antonelli/.test(c)) }

  // hops: consecutive confirmed shows of each work
  var works = d3.entries(data.works || {}).map(d => Object.assign({id: d.key}, d.value))
  var hops = [], deg = {}
  works.forEach(w => {
    var ss = (w.shows || []).filter((id, i, a) => showById[id] && a.indexOf(id) == i)
      .sort((a, b) => d3.ascending(key(showById[a]), key(showById[b])))
    if (ss.length < 2) return
    ss.forEach(id => deg[id] = (deg[id] || 0) + 1)
    for (var i = 1; i < ss.length; i++) hops.push({w, a: ss[i - 1], b: ss[i], step: i})
  })

  var board = shows.filter(s => deg[s.id] || s.fit == 'core')
    .sort((a, b) => d3.ascending(key(a), key(b)))
  var COLS = 8, ROWS = Math.max(8, Math.ceil(board.length / COLS))
  board.forEach((s, i) => { s._sq = i })
  var onBoard = {}
  board.forEach(s => onBoard[s.id] = s)
  hops = hops.filter(h => onBoard[h.a] && onBoard[h.b])

  // fan: hops sharing a pair of squares get spread bends
  var byPair = d3.nestBy(hops, h => h.a + '|' + h.b)
  byPair.forEach(g => g.forEach((h, i) => { h.k = i - (g.length - 1) / 2; h.n = g.length }))
  hops.forEach(h => {
    h.side = isAnt(onBoard[h.b]) ? 'ant' : 'other'
    h.order = key(onBoard[h.b]) + (h.w.id == TM4 ? 'z' : '') + hash(h.w.id)
  })
  hops.sort((x, y) => d3.ascending(x.order, y.order))

  var nAnt = hops.filter(h => h.side == 'ant').length
  var nOther = hops.length - nAnt
  var nAntAnt = hops.filter(h => h.side == 'ant' && isAnt(onBoard[h.a])).length

  function hash(str){ var h = 2166136261; for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) } return ((h >>> 0) % 1e6 + 1e6 + '').slice(1) }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function short(t){
    t = (t || '').replace(/^(Gallery )?\d{3}: /, '').replace(/^Inbox: /, '')
    return t.split(/:|\(| — /)[0].trim()
  }
  function code(t){
    var w = short(t).split(/[\s,–-]+/).filter(d => d && !/^(and|the|of|a|an|in|for|to|on|at|from|as|by)$/i.test(d))
    if (/^\d+$/.test(w[0])) return w[0]
    return w.length == 1 ? w[0].slice(0, 4) : w.slice(0, 3).map(d => d[0].toUpperCase()).join('')
  }

  sel.html('')
  var root = sel.append('div.style-thinkingmachine')
  root.append('h3').text('Lines of force')
  root.append('div.tm-credit').text('after Martin Wattenberg & Marek Walczak, Thinking Machine 4, 2003')

  var score = root.append('div.tm-score')
  var sAnt = score.append('span.tm-s.tm-s-ant')
  sAnt.append('i').st({background: ORANGE})
  sAnt.append('span').text('moves into ' + board.filter(isAnt).length + ' Antonelli shows ')
  var sAntN = sAnt.append('b').text(0)
  sAnt.append('span').text('· ' + nAntAnt + ' from her own')
  var sOth = score.append('span.tm-s')
  sOth.append('i').st({background: BLUE})
  sOth.append('span').text('into ' + board.filter(s => !isAnt(s)).length + ' other shows ')
  var sOthN = sOth.append('b').text(0)
  var replay = score.append('button.tm-btn').text('Think again').on('click', () => play())

  var holder = root.append('div.tm-board')
  var tt = d3.select('body').selectAll('.tm-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip tm-tt tooltip-hidden').merge(tt)

  var W = Math.max(300, Math.min(1000, sel.node().getBoundingClientRect().width || 1000))
  var narrow = W < 600
  var Q = Math.floor(W / COLS), BW = Q * COLS, BH = Q * ROWS
  var svg = holder.append('svg').at({viewBox: [0, 0, BW, BH].join(' '), width: BW, height: BH}).st({width: '100%', height: 'auto', maxWidth: BW + 'px'})
  var defs = svg.append('defs')
  ;[['ant', ORANGE], ['other', BLUE]].forEach(d => {
    var g = defs.append('radialGradient').at({id: 'tm-field-' + d[0]})
    g.append('stop').at({offset: '0%', 'stop-color': d[1], 'stop-opacity': .32})
    g.append('stop').at({offset: '55%', 'stop-color': d[1], 'stop-opacity': .1})
    g.append('stop').at({offset: '100%', 'stop-color': d[1], 'stop-opacity': 0})
  })
  defs.append('clipPath').at({id: 'tm-clip'}).append('rect').at({width: BW, height: BH})

  function cx(i){ return (i % COLS + .5) * Q }
  function cy(i){ return (Math.floor(i / COLS) + .5) * Q }

  // checkerboard
  svg.append('g').appendMany('rect.tm-sq', d3.range(COLS * ROWS))
    .at({x: i => i % COLS * Q, y: i => Math.floor(i / COLS) * Q, width: Q, height: Q})
    .classed('tm-dark', i => (i % COLS + Math.floor(i / COLS)) % 2)

  // influence field, washes in while computing
  var fieldR = d3.scaleSqrt().domain([0, d3.max(board, s => deg[s.id] || 0) || 1]).range([0, Q * 2.2])
  var field = svg.append('g').at({'clip-path': 'url(#tm-clip)'}).appendMany('circle.tm-field', board.filter(s => deg[s.id]))
    .at({cx: s => cx(s._sq), cy: s => cy(s._sq), r: s => fieldR(deg[s.id]), fill: s => 'url(#tm-field-' + (isAnt(s) ? 'ant' : 'other') + ')'})

  // pieces + labels (fixed grid, so labels are placed once and never move)
  var sq = svg.append('g').appendMany('g.tm-show', board).translate(s => [s._sq % COLS * Q, Math.floor(s._sq / COLS) * Q])
  sq.append('rect.tm-hit').at({width: Q, height: Q})
  sq.append('text.tm-piece')
    .at({x: Q / 2, y: Q / 2, dy: '.36em', 'font-size': Q * (narrow ? .5 : .34)})
    .classed('tm-white', isAnt)
    .text(s => isAnt(s) ? '♕' : '♜')
  var pad = narrow ? 3 : 6
  sq.append('text.tm-year').at({x: pad, y: pad, dy: '.8em'}).text(s => s.year || '')
  if (narrow){
    sq.append('text.tm-code').at({x: pad, y: Q - pad}).text(s => code(s.title))
  } else {
    sq.each(function(s){
      var lines = wrap(short(s.title), Math.floor((Q - pad * 2) / 5.6), 2)
      d3.select(this).append('text.tm-name').at({x: pad, y: Q - pad - (lines.length - 1) * 11})
        .appendMany('tspan', lines).at({x: pad, dy: (d, i) => i ? 11 : 0}).text(d => d)
    })
  }
  function wrap(t, n, max){
    var out = [''], words = t.split(' ')
    words.forEach(w => {
      var cur = out[out.length - 1]
      if (!cur || (cur + ' ' + w).length <= n) out[out.length - 1] = cur ? cur + ' ' + w : w
      else out.push(w)
    })
    if (out.length > max){ out = out.slice(0, max); out[max - 1] = out[max - 1].slice(0, n - 1).replace(/[\s/]+$/, '') + '…' }
    return out.map(l => l.length > n + 1 ? l.slice(0, n) + '…' : l)
  }

  // the moves: quadratic arcs bowing left of travel, fanned by count
  function arc(h){
    var i = onBoard[h.a]._sq, j = onBoard[h.b]._sq
    var x0 = cx(i), y0 = cy(i), x1 = cx(j), y1 = cy(j)
    var dx = x1 - x0, dy = y1 - y0, len = Math.sqrt(dx * dx + dy * dy) || 1
    var bend = .28 + h.k * Math.min(.05, .5 / h.n)
    var mx = (x0 + x1) / 2 - dy * bend, my = (y0 + y1) / 2 + dx * bend
    return ['M', x0 + h.k * .6, y0 + h.k * .4, 'Q', mx, my, x1 + h.k * .6, y1 - h.k * .4].join(' ')
  }
  var linesG = svg.append('g.tm-lines')
  var line = linesG.appendMany('path.tm-line', hops)
    .at({d: arc, stroke: h => h.side == 'ant' ? ORANGE : BLUE})
  line.each(function(h){ h.len = this.getTotalLength ? this.getTotalLength() : 200 })

  // the move Thinking Machine 4 itself played: its route through MoMA
  var tmHops = hops.filter(h => h.w.id == TM4)
  var chosen = svg.append('g.tm-chosen').st({opacity: 0})
  chosen.appendMany('path.tm-chosen-line', tmHops).at({d: arc})
  chosen.appendMany('circle.tm-chosen-dot', tmHops.length ? [tmHops[0].a].concat(tmHops.map(h => h.b)) : [])
    .at({cx: id => cx(onBoard[id]._sq), cy: id => cy(onBoard[id]._sq), r: narrow ? 2.5 : 3.5})
  if (tmHops.length){
    // label sits in the empty square after the last show, clear of every piece
    var free = board.length < COLS * ROWS ? board.length : null
    if (free != null){
      var lg = chosen.append('g').translate([free % COLS * Q, Math.floor(free / COLS) * Q])
      var txt = narrow ? ['Thinking', 'Machine 4'] : ['Thinking Machine 4', 'itself: ' + (tmHops.length + 1) + ' shows']
      lg.append('text.tm-chosen-label').at({x: pad, y: Q / 2 - 4})
        .appendMany('tspan', txt).at({x: pad, dy: (d, i) => i ? '1.15em' : 0}).text(d => d)
    }
  }

  // hover: one show's lines stand out
  var hover = null
  sq.on('mouseover', s => { hover = s.id; paintHover(); showTT(s) })
    .on('mousemove', moveTT)
    .on('mouseout', () => { hover = null; paintHover(); tt.classed('tooltip-hidden', true) })
    .on('click', s => { hover = hover == s.id ? null : s.id; paintHover(); hover ? showTT(s) : tt.classed('tooltip-hidden', true) })

  function paintHover(){
    if (running) return
    line.classed('tm-hi', h => hover && (h.a == hover || h.b == hover))
      .classed('tm-lo', h => hover && h.a != hover && h.b != hover)
    sq.classed('tm-lo', s => hover && s.id != hover && !hops.some(h => (h.a == hover && h.b == s.id) || (h.b == hover && h.a == s.id)))
    chosen.st({opacity: hover ? .15 : 1})
  }
  function showTT(s){
    var part = {}
    hops.forEach(h => {
      if (h.a == s.id) part[h.b] = (part[h.b] || 0) + 1
      if (h.b == s.id) part[h.a] = (part[h.a] || 0) + 1
    })
    var rows = d3.entries(part).sort((a, b) => b.value - a.value).slice(0, 6)
    tt.html('<b>' + esc(s.title) + '</b> ' + (s.year || '') +
      '<div class="tm-tt-cur">' + esc((s.curators || []).join(', ') || 'curator not recorded') + '</div>' +
      (rows.length ? '<div class="tm-tt-rows">' + rows.map(r => {
        var o = showById[r.key]
        return '<div><span style="color:' + (isAnt(key(o) < key(s) ? s : o) ? ORANGE : BLUE) + '">' + r.value + '</span> ' +
          esc(short(o.title)) + ' ' + (o.year || '') + '</div>'
      }).join('') + '</div>' : '<div class="tm-tt-cur">no works traced to another show</div>'))
      .classed('tooltip-hidden', false)
    moveTT()
  }
  function moveTT(){
    var e = d3.event
    if (!e || e.pageX == null) return
    var w = tt.node().offsetWidth, x = e.pageX + 14
    if (x + w > window.pageXOffset + window.innerWidth - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }

  // computing: moves flash bright, then settle into the translucent residue
  var running = false, timer = null
  function settle(){
    line.interrupt().attr('style', null).classed('tm-on', true)
    field.interrupt().st({opacity: 1})
    chosen.interrupt().st({opacity: 1})
    sAntN.text(nAnt); sOthN.text(nOther)
    running = false
    paintHover()
  }
  function play(){
    if (timer) timer.stop()
    hover = null
    line.interrupt().classed('tm-on', false).classed('tm-hi', false).classed('tm-lo', false).attr('style', null)
    sq.classed('tm-lo', false)
    field.interrupt().st({opacity: 0})
    chosen.interrupt().st({opacity: 0})
    if (reduce) return settle()
    running = true
    var DUR = 5200, per = DUR / Math.max(1, hops.length), seenA = 0, seenO = 0
    line.each(function(h, i){
      var el = d3.select(this), t0 = i * per + (hash(h.w.id) % 7) * 18
      el.st({'stroke-dasharray': h.len + ' ' + h.len, 'stroke-dashoffset': h.len})
        .transition().delay(t0).duration(260).ease(d3.easeCubicOut)
        .st({opacity: .95, 'stroke-dashoffset': 0, 'stroke-width': 2.2})
        .on('start', () => { if (h.side == 'ant') sAntN.text(++seenA); else sOthN.text(++seenO) })
        .transition().duration(900).ease(d3.easeCubicIn)
        .st({opacity: REST, 'stroke-width': 1})
        .on('end', () => { el.classed('tm-on', true).attr('style', null) })
    })
    field.transition().delay(400).duration(DUR).st({opacity: 1})
    chosen.transition().delay(DUR + 900).duration(700).st({opacity: 1})
      .on('end', settle)
  }

  // first think when the board scrolls into view
  if ('IntersectionObserver' in window && !reduce){
    var io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)){ io.disconnect(); play() }
    }, {threshold: .25})
    io.observe(holder.node())
    field.st({opacity: 0})
  } else settle()
}
