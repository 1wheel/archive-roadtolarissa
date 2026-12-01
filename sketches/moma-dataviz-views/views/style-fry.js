window.views = window.views || {}

// after Ben Fry, The Preservation of Favoured Traces (2009): each exhibition's texts are an
// "edition"; every word is colored by the earliest edition in which its phrase was written. The texts arrive as word
// ids (data/style-fry.json tok, from data/build_labels_tok.py; the vocabulary and the texts stay private), so each
// word is drawn as a block, not a glyph. base.json labels the press texts miss are merged in at build time.
window.views['style-fry'] = function(sel, data){
  var root = sel.append('div.v-fry')
  root.append('h3').text('Favoured traces')
  root.append('div.fry-credit').text('after Ben Fry, The Preservation of Favoured Traces, 2009')

  var showById = {}
  ;(data.shows || []).forEach(function(d){ showById[d.id] = d })
  var works = data.works || {}

  var strip = root.append('div.fry-strip')
  var wrap = root.append('div.fry-wrap')
  var canvas = wrap.append('canvas.fry-text')
  var over = wrap.append('canvas.fry-over')
  var tt = d3.select('body').selectAppend('div.tooltip.fry-tt.tooltip-hidden')

  var N = 5   // a phrase is 5 words in a row
  var PAL = ['#6b4c9a', '#2c6fbb', '#1b9e77', '#a6961c', '#d95f02', '#c2477e', '#8c6d31', '#5aa0c8', '#333']
  var SANS = '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif'

  fetch('data/style-fry.json').catch(function(){ return null })
    .then(function(r){ return r && r.ok ? r : fetch('../data/style-fry.json') })
    .then(function(r){ return r.json() })
    .then(init)

  var eds, edById, blocks, state = {ed: null}, layout, rows

  function startOf(s){ return s.start || (s.year ? s.year + '-06' : '9999') }
  function short(t){ return (t || '').split(':')[0] }

  function init(raw){
    var kindOrder = {'wall text': 0, 'label': 1, 'handout': 2, 'moma.org gallery label': 3}
    blocks = (raw || []).filter(function(d){ return d && d.tok && d.show }).map(function(d, i){
      return {d: d, show: d.show, work: d.work, kind: d.kind || 'label', ids: d.tok.filter(function(t){ return t }), i: i}
    })
    blocks.forEach(function(b){
      var s = showById[b.show] || {}
      b.s = s; b.start = startOf(s)
      b.w = b.work && works[b.work]
    })
    blocks.sort(function(a, b){
      return d3.ascending(a.start, b.start) || d3.ascending(a.show, b.show)
        || (kindOrder[a.kind] || 0) - (kindOrder[b.kind] || 0) || a.i - b.i
    })

    eds = d3.nestBy(blocks, function(b){ return b.show }).map(function(g){
      var s = g[0].s
      return {id: g.key, blocks: g, start: g[0].start, year: s.year || (g[0].d.year) || '', title: short(s.title || g.key), s: s}
    }).sort(function(a, b){ return d3.ascending(a.start, b.start) })
    edById = {}
    eds.forEach(function(e, i){ e.i = i; e.color = i == eds.length - 1 ? PAL[PAL.length - 1] : PAL[i % (PAL.length - 1)]; edById[e.id] = e })

    // first appearance of every 5-word phrase
    var first = {}
    blocks.forEach(function(b){
      b.words = b.ids.map(function(t){ return {k: t, b: b} })
      b.kw = b.words
      b.kw.forEach(function(w, i){ w.ki = i })
      b.ed = edById[b.show]
      b.gk = []
      for (var i = 0; i + N <= b.kw.length; i++){
        var key = b.kw.slice(i, i + N).map(function(w){ return w.k }).join(' ')
        b.gk.push(key)
        var f = first[key]
        if (!f || b.ed.i < f.b.ed.i) first[key] = {b: b, i: i}
      }
    })
    blocks.forEach(function(b){
      b.words.forEach(function(w){ w.o = b.ed; w.src = null })
      b.gk.forEach(function(key, i){
        var f = first[key]
        if (f.b.ed.i >= b.ed.i) return
        for (var j = i; j < i + N; j++){
          var w = b.kw[j]
          if (w.o.i > f.b.ed.i){ w.o = f.b.ed; w.src = {b: f.b, i: f.i + (j - i)} }
        }
      })
      b.words.forEach(function(w, i){ if (!w.k){ var p = b.words[i - 1]; if (p){ w.o = p.o; w.src = null } } })
    })

    // shares per edition, by origin
    eds.forEach(function(e){
      var c = {}, n = 0
      e.blocks.forEach(function(b){ b.kw.forEach(function(w){ c[w.o.id] = (c[w.o.id] || 0) + 1; n++ }) })
      e.n = n
      e.segs = eds.filter(function(o){ return c[o.id] }).map(function(o){ return {o: o, v: c[o.id]} })
      e.inherited = n ? (n - (c[e.id] || 0)) / n : 0
    })
    state.ed = eds[eds.length - 1]

    drawStrip()
    draw()
    var lastW = 0
    d3.select(window).on('resize.fry', function(){
      var w = wrap.node().clientWidth
      if (w != lastW){ lastW = w; drawStrip(); draw() }
    })
  }


  // the editions in parallel, like Fry's first sketch: bar length = words, colored by origin
  function drawStrip(){
    strip.html('')
    var W = Math.min(1000, strip.node().clientWidth || 1000)
    var narrow = W < 600
    var labW = narrow ? 128 : 220, pctW = 34
    var maxN = d3.max(eds, function(e){ return e.n })
    var x = d3.scaleLinear().domain([0, maxN]).range([0, W - labW - pctW - 8])
    var rowH = narrow ? 17 : 15
    var svg = strip.append('svg').at({width: W, height: eds.length * rowH + 4})
    var row = svg.appendMany('g.fry-row', eds).translate(function(d, i){ return [0, i * rowH + 2] })
      .classed('on', function(d){ return d == state.ed })
      .on('click', function(d){ state.ed = d; svg.selectAll('.fry-row').classed('on', function(e){ return e == d }); draw(true) })
    row.append('rect.fry-hit').at({width: W, height: rowH, y: -1})
    row.append('text.fry-yr').at({x: 0, y: rowH - 5}).text(function(d){ return d.year })
    row.append('text.fry-ed').at({x: narrow ? 30 : 34, y: rowH - 5}).text(function(d){
      var t = d.title, max = narrow ? 15 : 30
      return t.length > max ? t.slice(0, max - 1).replace(/\s+$/, '') + '…' : t
    }).st({fill: function(d){ return d.color }})
    row.each(function(e){
      var acc = 0
      d3.select(this).appendMany('rect.fry-seg', e.segs).at({
        x: function(s){ var v = labW + x(acc); acc += s.v; return v },
        y: 2, height: rowH - 6,
        width: function(s){ return Math.max(.6, x(s.v)) },
        fill: function(s){ return s.o.color },
      })
      d3.select(this).append('text.fry-pct').at({x: labW + x(e.n) + 5, y: rowH - 5})
        .text(e.inherited >= .005 ? d3.format('.0%')(e.inherited) + ' older' : '')
    })
  }

  function draw(fade){
    if (!eds) return
    var W = Math.min(1000, wrap.node().clientWidth || 1000)
    var narrow = W < 600
    var fs = narrow ? 4.2 : 5.2, lh = fs * 1.32
    var ncol = narrow ? 2 : 5, gap = narrow ? 10 : 16
    var colW = (W - gap * (ncol - 1)) / ncol
    var ctx = canvas.node().getContext('2d')
    var font = fs + 'px ' + SANS, sp = fs * .45, BW = fs * 2.3   // every word is one block BW wide
    ctx.font = font
    var e = state.ed
    var headH = 9

    rows = []
    e.blocks.forEach(function(b, bi){
      if (bi) rows.push({type: 'gap', h: lh * 1.1})
      var head = b.w ? short(b.w.title) : ''
      if (head) rows.push({type: 'head', h: headH, t: head, b: b})
      var line = [], x = 0
      b.words.forEach(function(w){
        var tw = w.tw = BW
        if (x && x + tw > colW){ rows.push({type: 'line', h: lh, words: line}); line = []; x = 0 }
        w.lx = x; x += tw + sp
        line.push(w)
      })
      if (line.length) rows.push({type: 'line', h: lh, words: line})
    })
    function pack(cap, commit){
      var col = 0, y = 0, maxY = 0
      for (var i = 0; i < rows.length; i++){
        var r = rows[i], need = r.type == 'head' ? r.h + lh * 2 : r.h
        if (y && y + need > cap){
          col++; y = 0
          if (col >= ncol) return Infinity
        }
        if (commit){ r.skip = !y && r.type == 'gap'; r.x = col * (colW + gap); r.y = y }
        if (!y && r.type == 'gap') continue
        y += r.h; maxY = Math.max(maxY, y)
      }
      return maxY
    }
    var lo = d3.sum(rows, function(r){ return r.h }) / ncol, hi = lo * 2 + 50
    while (pack(hi) == Infinity) hi *= 1.5
    for (var it = 0; it < 30; it++){ var mid = (lo + hi) / 2; if (pack(mid) == Infinity) lo = mid; else hi = mid }
    var maxY = pack(hi, true)
    var H = Math.ceil(maxY) + 4
    layout = {W: W, H: H, lh: lh, colW: colW}

    var dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    ;[canvas, over].forEach(function(c){
      c.at({width: W * dpr, height: H * dpr}).st({width: W + 'px', height: H + 'px'})
    })
    wrap.st({height: H + 'px'})
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)

    rows.forEach(function(r){
      if (r.skip) return
      if (r.type == 'head'){
        ctx.font = '600 ' + (narrow ? 6 : 6.5) + 'px ' + SANS
        ctx.fillStyle = '#999'
        var t = r.t
        while (t.length > 3 && ctx.measureText(t).width > colW) t = t.slice(0, -2) + '…'
        ctx.fillText(t.toUpperCase(), r.x, r.y + 6.5)
        return
      }
      if (r.type != 'line') return
      ctx.font = font
      r.words.forEach(function(w){
        w.x = r.x + w.lx; w.y = r.y; w.row = r
        var own = w.o == e
        ctx.fillStyle = w.o.color
        ctx.globalAlpha = own ? .55 : 1
        if (!own){
          ctx.globalAlpha = .16
          ctx.fillRect(w.x - sp / 2, w.y, w.tw + sp, lh)
          ctx.globalAlpha = 1
        }
        ctx.fillRect(w.x, r.y + lh*.18, w.tw, fs*.82)
      })
      ctx.globalAlpha = 1
    })
    if (fade) wrap.st({opacity: .2}).transition().duration(350).st({opacity: 1})

    over.on('mousemove', hover).on('mouseleave', unhover).on('click', click)
    over.on('touchstart', hover)
  }

  function wordAt(){
    var m = d3.mouse(over.node()), best
    rows.forEach(function(r){
      if (r.type != 'line' || r.skip) return
      if (m[0] < r.x - 2 || m[0] > r.x + layout.colW + 2 || m[1] < r.y || m[1] > r.y + r.h) return
      r.words.forEach(function(w){
        var dx = m[0] < w.x ? w.x - m[0] : Math.max(0, m[0] - (w.x + w.tw))
        if (!best || dx < best.dx) best = {w: w, dx: dx}
      })
    })
    return best && best.dx < 8 ? best.w : null
  }

  function runOf(w){
    var ws = w.b.words, i = ws.indexOf(w), a = i, z = i
    while (a > 0 && ws[a - 1].o == w.o) a--
    while (z < ws.length - 1 && ws[z + 1].o == w.o) z++
    return {a: a, z: z}
  }
  function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') }
  function snippet(ws, a, z, mark, color){   // word blocks: the run in its edition's color, 10 words either side in gray
    var lo = Math.max(0, a - 10), hi = Math.min(ws.length, z + 11)
    return '<span class="fry-wb">' + (lo ? '… ' : '') + ws.slice(lo, hi).map(function(d, k){
      var j = lo + k
      return '<i style="background:' + ((mark ? mark[j] : j >= a && j <= z) ? color : '#d0d3d6') + '"></i>'
    }).join('') + (hi < ws.length ? ' …' : '') + '</span>'
  }
  function who(b){
    return b.w ? short(b.w.title) + (b.w.artist_display ? ', ' + b.w.artist_display.split(/[,(]/)[0] : '') : b.kind
  }

  var hovered
  function hover(){
    var w = wordAt()
    if (!w){ unhover(); return }
    var r = runOf(w), b = w.b, L = layout, wi = b.words.indexOf(w)
    var cap = w.o == b.ed ? 10 : 30
    r.a = Math.max(r.a, wi - cap); r.z = Math.min(r.z, wi + cap)
    var ctx = over.node().getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, L.W, L.H)
    ctx.fillStyle = w.o.color; ctx.globalAlpha = .3
    b.words.slice(r.a, r.z + 1).forEach(function(d){
      if (d.row && !d.row.skip) ctx.fillRect(d.x - 1, d.y, d.tw + 2, L.lh)
    })
    ctx.globalAlpha = 1

    var html = '<div class="tt-h">' + esc(b.ed.title) + ' <span class="tt-y">' + b.ed.year + '</span></div>'
    html += '<div class="tt-sub">' + esc(who(b).slice(0, 110)) + '</div>'
    html += '<div class="tt-text">' + snippet(b.words, r.a, r.z, null, w.o.color) + '</div>'
    var src = null
    for (var j = r.a; j <= r.z && !src; j++) src = b.words[j].src
    if (w.o != b.ed){
      html += '<div class="tt-from" style="border-color:' + w.o.color + '"><span style="color:' + w.o.color + '">first written for ' + esc(w.o.title) + ' ' + w.o.year + '</span>'
      if (src){
        // highlight the source words whose 5-word phrases this run shares
        var sb = src.b, G = {}, mark = {}, ms = []
        b.gk.forEach(function(key, i){ var w0 = b.words.indexOf(b.kw[i]), w1 = b.words.indexOf(b.kw[i + N - 1]); if (w1 >= r.a && w0 <= r.z) G[key] = 1 })
        sb.gk.forEach(function(key, i){ if (G[key]) for (var j = i; j < i + N; j++){ var wi = sb.words.indexOf(sb.kw[j]); mark[wi] = 1; ms.push(wi) } })
        var si = ms.length ? d3.min(ms) : sb.words.indexOf(sb.kw[src.i]), sz = ms.length ? Math.min(d3.max(ms), si + 40) : si
        html += '<div class="tt-sub">' + esc(who(sb).slice(0, 110)) + '</div>'
        html += '<div class="tt-text">' + snippet(sb.words, si, sz, ms.length ? mark : null, w.o.color) + '</div>'
      }
      html += '</div>'
    }
    tt.html(html).classed('tooltip-hidden', false)
    var ev = d3.event
    var px = ev.touches ? ev.touches[0].pageX : ev.pageX, py = ev.touches ? ev.touches[0].pageY : ev.pageY
    var tw = tt.node().offsetWidth, vw = window.innerWidth + window.scrollX
    var left = px + 14 + tw > vw - 8 ? Math.max(8, px - tw - 14) : px + 14
    var th = tt.node().offsetHeight, vb = window.innerHeight + window.scrollY
    var top = py + 14 + th > vb - 8 ? Math.max(window.scrollY + 8, py - th - 14) : py + 14
    tt.st({left: left + 'px', top: top + 'px'})
    hovered = w
    var url = b.w && b.w.url || (b.work && /^\d+$/.test(b.work) ? 'https://www.moma.org/collection/works/' + b.work : b.s.url)
    hovered.url = url
    over.st({cursor: url ? 'pointer' : 'default'})
  }

  function unhover(){
    hovered = null
    var c = over.node()
    c.getContext('2d').setTransform(1, 0, 0, 1, 0, 0)
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
    tt.classed('tooltip-hidden', true)
  }
  function click(){ if (hovered && hovered.url) window.open(hovered.url, '_blank') }
}
