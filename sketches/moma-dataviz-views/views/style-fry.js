window.views = window.views || {}

window.views['style-fry'] = function(sel, data){
  var root = sel.append('div.v-fry')
  root.append('h3').text('Every label, set small')

  var showById = {}
  data.shows.forEach(function(d){ showById[d.id] = d })

  var state = {n: 6}
  var controls = root.append('div.fry-controls')
  var ctl = controls.append('div.fry-ctl')
  ctl.append('span').text('Repeated phrase')
  var buttons = ctl.append('div.fry-toggle').appendMany('button', [4, 6, 10, 16])
    .text(function(d){ return d + ' words' })
    .on('click', function(d){ state.n = d; mark(); draw() })
  var key = controls.append('div.fry-key')

  var wrap = root.append('div.fry-wrap')
  var canvas = wrap.append('canvas.fry-text')
  var over = wrap.append('canvas.fry-over')
  var tt = d3.select('body').selectAppend('div.tooltip.fry-tt.tooltip-hidden')

  var CROSS = '#1d3557', SAME = '#8b939c', ONCE = '#cdd2d7'

  fetch('data/style-fry.json').catch(function(){ return null })
    .then(function(r){ return r && r.ok ? r : fetch('../data/style-fry.json') })
    .then(function(r){ return r.json() })
    .then(init)

  var blocks, words, rows, layout

  function norm(w){ return w.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9'°%]+/g, '').replace(/^'+|'+$/g, '') }

  function init(raw){
    var kindOrder = {'wall text': 0, 'label': 1, 'handout': 2, 'moma.org gallery label': 3}
    blocks = raw.map(function(d, i){
      var s = showById[d.show] || {}
      var w = d.work && data.works[d.work]
      return {i: i, d: d, show: d.show, showTitle: (s.title || d.show_title || '').split(':')[0],
        year: s.year || d.year || '', start: s.start || String(s.year || d.year || ''),
        url: (w && w.url) || (d.work ? 'https://www.moma.org/collection/works/' + d.work : s.url),
        work: w, kind: d.kind}
    })
    blocks.sort(function(a, b){
      return d3.ascending(a.start, b.start) || d3.ascending(a.show, b.show)
        || kindOrder[a.kind] - kindOrder[b.kind] || a.i - b.i
    })
    words = []
    blocks.forEach(function(b, bi){
      b.bi = bi
      b.words = b.d.text.split(/\s+/).filter(function(t){ return t }).map(function(t){
        var w = {t: t, k: norm(t), b: b, wi: 0}
        words.push(w)
        return w
      })
      b.keyWords = b.words.filter(function(w){ return w.k })
      b.keyWords.forEach(function(w, i){ w.ki = i })
    })
    mark()
    draw()
    var lastW = 0
    d3.select(window).on('resize.fry', function(){
      var w = wrap.node().clientWidth
      if (w != lastW){ lastW = w; draw() }
    })
  }

  // tag each word: 2 = inside a phrase that also appears in another show, 1 = only elsewhere in the same show
  function mark(){
    buttons.classed('on', function(d){ return d == state.n })
    var n = state.n
    var grams = {}
    blocks.forEach(function(b){
      b.grams = []
      for (var i = 0; i + n <= b.keyWords.length; i++){
        var key = b.keyWords.slice(i, i + n).map(function(w){ return w.k }).join(' ')
        b.grams.push(key)
        ;(grams[key] = grams[key] || []).push({b: b, i: i})
      }
    })
    words.forEach(function(w){ w.c = 0; w.occ = null })
    blocks.forEach(function(b){
      b.grams.forEach(function(key, i){
        var occ = grams[key]
        if (occ.length < 2) return
        var others = occ.filter(function(o){ return o.b != b })
        if (!others.length) return
        var c = others.some(function(o){ return o.b.show != b.show }) ? 2 : 1
        for (var j = i; j < i + n; j++){
          var w = b.keyWords[j]
          if (c >= w.c){ w.c = c; if (!w.occ || c > w.occOf) { w.occ = others; w.occOf = c; w.occAt = j - i } }
        }
      })
    })
    var nk = 0, n2 = 0, n1 = 0
    words.forEach(function(w){ if (!w.k) return; nk++; if (w.c == 2) n2++; if (w.c == 1) n1++ })
    // punctuation-only tokens take their neighbour's tone
    blocks.forEach(function(b){ b.words.forEach(function(w, i){ if (!w.k) w.c = (b.words[i - 1] || {}).c || 0 }) })

    var fmt = d3.format('.0%')
    key.html('')
    var items = [
      {c: CROSS, t: 'also in another show’s text', v: n2 / nk},
      {c: SAME, t: 'repeated within one show', v: n1 / nk},
      {c: ONCE, t: 'once', v: (nk - n1 - n2) / nk},
    ]
    var it = key.appendMany('span.fry-item', items)
    it.append('i').st({background: function(d){ return d.c }})
    it.append('span').text(function(d){ return d.t + ' ' + fmt(d.v) })
    key.append('span.fry-count').text(d3.format(',')(nk) + ' words, ' + blocks.length + ' texts')
  }

  function draw(){
    if (!blocks) return
    var W = Math.min(1000, wrap.node().clientWidth || 1000)
    var narrow = W < 600
    var fs = narrow ? 3.2 : 4.2, lh = fs * 1.3
    var ncol = narrow ? 3 : 6, gap = narrow ? 10 : 14
    var colW = (W - gap * (ncol - 1)) / ncol
    var ctx = canvas.node().getContext('2d')
    var font = fs + 'px Menlo, Consolas, "Courier New", monospace'
    ctx.font = font
    var cw = ctx.measureText('MMMMMMMMMM').width / 10
    var cpl = Math.max(10, Math.floor(colW / cw))
    var headH = 16, blockGap = lh * 1.2

    // rows of words, plus a header row at each new show
    rows = []
    var prevShow
    blocks.forEach(function(b){
      if (b.show != prevShow){
        if (prevShow) rows.push({type: 'gap', h: lh * 3})
        rows.push({type: 'head', h: headH, b: b})
        prevShow = b.show
      } else rows.push({type: 'gap', h: blockGap})
      var line = [], len = 0
      b.words.forEach(function(w){
        var l = w.t.length
        if (len && len + 1 + l > cpl){ rows.push({type: 'line', h: lh, words: line}); line = []; len = 0 }
        w.ci = len ? len + 1 : 0
        len = w.ci + l
        line.push(w)
      })
      if (line.length) rows.push({type: 'line', h: lh, words: line})
    })

    var total = d3.sum(rows, function(r){ return r.h })
    var target = total / ncol
    var col = 0, y = 0, maxY = 0
    rows.forEach(function(r){
      if (y > target && col < ncol - 1 && r.type != 'line' || y > target + 40 && col < ncol - 1){
        col++; y = 0
        if (r.type == 'gap') { r.skip = true; return }
      }
      r.col = col; r.x = col * (colW + gap); r.y = y
      y += r.h
      maxY = Math.max(maxY, y)
    })
    var H = Math.ceil(maxY) + 4
    layout = {W: W, H: H, cw: cw, lh: lh, fs: fs, colW: colW, gap: gap}

    var dpr = window.devicePixelRatio || 1
    ;[canvas, over].forEach(function(c){
      c.at({width: W * dpr, height: H * dpr}).st({width: W + 'px', height: H + 'px'})
    })
    wrap.st({height: H + 'px'})
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    ctx.textBaseline = 'alphabetic'

    rows.forEach(function(r){
      if (r.skip) return
      if (r.type == 'head'){
        ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'
        ctx.fillStyle = '#111'
        var t = r.b.showTitle, yr = ' ' + r.b.year
        while (t.length > 4 && ctx.measureText(t + '…' + yr).width > colW) t = t.slice(0, -1)
        if (t != r.b.showTitle) t = t.replace(/\s+$/, '') + '…'
        ctx.fillText(t, r.x, r.y + 10)
        var tw = ctx.measureText(t).width
        ctx.font = '400 10px -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'
        ctx.fillStyle = '#888'
        ctx.fillText(yr, r.x + tw, r.y + 10)
        ctx.fillStyle = '#111'
        ctx.fillRect(r.x, r.y + headH - 3, colW, 0.5)
        return
      }
      if (r.type != 'line') return
      ctx.font = font
      r.words.forEach(function(w){
        w.x = r.x + w.ci * cw; w.y = r.y; w.row = r
        ctx.fillStyle = w.c == 2 ? CROSS : w.c == 1 ? SAME : ONCE
        ctx.fillText(w.t, w.x, r.y + fs)
      })
    })

    over.on('mousemove', hover).on('mouseleave', unhover).on('click', click)
    over.on('touchstart', hover)
  }

  function wordAt(){
    var m = d3.mouse(over.node())
    var L = layout, best
    for (var i = 0; i < rows.length; i++){
      var r = rows[i]
      if (r.type != 'line' || r.skip) continue
      if (m[0] < r.x - 2 || m[0] > r.x + L.colW + 2 || m[1] < r.y - 0.5 || m[1] > r.y + r.h + 0.5) continue
      r.words.forEach(function(w){
        var dx = m[0] < w.x ? w.x - m[0] : Math.max(0, m[0] - (w.x + w.t.length * L.cw))
        if (!best || dx < best.dx) best = {w: w, dx: dx}
      })
    }
    return best && best.dx < 8 ? best.w : null
  }

  function runOf(w){
    var ws = w.b.words, i = ws.indexOf(w), a = i, z = i
    if (!w.c) return [w]
    while (a > 0 && ws[a - 1].c == w.c) a--
    while (z < ws.length - 1 && ws[z + 1].c == w.c) z++
    return ws.slice(a, z + 1)
  }

  function esc(s){ return s.replace(/&/g, '&amp;').replace(/</g, '&lt;') }

  var hovered
  function hover(){
    var w = wordAt()
    if (!w){ unhover(); return }
    var run = runOf(w)
    var L = layout
    var ctx = over.node().getContext('2d')
    var dpr = window.devicePixelRatio || 1
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, L.W, L.H)

    // the whole text this word belongs to, boxed lightly
    var bw = w.b.words.filter(function(d){ return d.row })
    ctx.fillStyle = 'rgba(29,53,87,.06)'
    bw.forEach(function(d){ ctx.fillRect(d.x - .5, d.y, d.t.length * L.cw + L.cw, L.lh) })

    // the other places this phrase appears, linked by arcs like distellamap jumps
    var targets = []
    if (w.c && w.occ){
      var seen = {}
      w.occ.forEach(function(o){
        var start = o.b.keyWords[o.i], key = o.b.bi + ':' + o.i
        if (seen[key] || !start.row) return
        seen[key] = 1
        targets.push({o: o, w: start})
      })
    }
    var col = w.c == 2 ? CROSS : SAME
    var src = run[0].row ? run[0] : w
    var sx = src.x, sy = src.y + L.lh / 2
    targets.forEach(function(t){
      ctx.fillStyle = col
      for (var j = 0; j < state.n; j++){
        var kw = t.o.b.keyWords[t.o.i + j]
        if (kw && kw.row){
          ctx.fillRect(kw.x - .5, kw.y, kw.t.length * L.cw + 1, L.lh)
        }
      }
      var tx = t.w.x, ty = t.w.y + L.lh / 2
      var bend = Math.min(160, Math.abs(tx - sx) * .35 + Math.abs(ty - sy) * .25 + 20)
      ctx.beginPath()
      ctx.moveTo(sx, sy)
      ctx.bezierCurveTo(sx - bend, sy, tx - bend, ty, tx, ty)
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 3; ctx.stroke()
      ctx.strokeStyle = col; ctx.lineWidth = 1; ctx.stroke()
    })
    ctx.fillStyle = col
    run.forEach(function(d){ if (d.row) ctx.fillRect(d.x - .5, d.y, d.t.length * L.cw + 1, L.lh) })

    // tooltip: who wrote it, and a readable window of the tiny text
    var b = w.b
    var html = '<div class="tt-h">' + esc(b.showTitle) + ' <span class="tt-y">' + b.year + '</span></div>'
    var sub = b.kind + (b.work ? ' · ' + b.work.title + (b.work.artist_display ? ', ' + b.work.artist_display : '') : b.d.head ? ' · ' + b.d.head.split(' / ').slice(0, 2).join(', ') : '')
    html += '<div class="tt-sub">' + esc(sub.slice(0, 120)) + '</div>'
    var ws = b.words, i0 = ws.indexOf(run[0]), i1 = ws.indexOf(run[run.length - 1])
    var a = Math.max(0, i0 - 18), z = Math.min(ws.length, i1 + 19)
    var txt = (a ? '… ' : '') + ws.slice(a, z).map(function(d, k){
      var t = esc(d.t), j = a + k
      if (w.c && j >= i0 && j <= i1) t = '<b class="c' + w.c + '">' + t + '</b>'
      return t
    }).join(' ') + (z < ws.length ? ' …' : '')
    html += '<div class="tt-text">' + txt + '</div>'
    if (targets.length){
      var shows = d3.nestBy(targets, function(t){ return t.o.b.show + '|' + t.o.b.kind })
      html += '<div class="tt-also">' + shows.map(function(g){
        var ob = g[0].o.b
        return esc(ob.showTitle) + ' ' + ob.year + ', ' + ob.kind + (g.length > 1 ? ' ×' + g.length : '')
      }).join('<br>') + '</div>'
    }
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event
    var px = (e.touches ? e.touches[0].pageX : e.pageX), py = (e.touches ? e.touches[0].pageY : e.pageY)
    var tw = tt.node().offsetWidth
    var left = Math.min(px + 14, window.innerWidth + window.scrollX - tw - 8)
    if (px + 14 + tw > window.innerWidth + window.scrollX - 8) left = Math.max(8, px - tw - 14)
    tt.st({left: left + 'px', top: (py + 14) + 'px'})
    hovered = w
    over.st({cursor: b.url ? 'pointer' : 'default'})
  }

  function unhover(){
    hovered = null
    if (layout){
      var ctx = over.node().getContext('2d')
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, over.node().width, over.node().height)
    }
    tt.classed('tooltip-hidden', true)
  }

  function click(){
    if (hovered && hovered.b.url) window.open(hovered.b.url, '_blank')
  }
}
