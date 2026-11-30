window.views = window.views || {}

window.views['style-wefeelfine'] = function(sel, data){
  var root = sel.append('div.v-wff')
  root.append('h3').html('In 2017 MoMA’s labels said <i>computer</i>. In 2026 they say <i>data</i>.')
  root.append('div.wff-credit').text('after Jonathan Harris & Sep Kamvar, We Feel Fine, 2006')

  var panel = root.append('div.wff-panel')
  var nav = panel.append('div.wff-nav')
  var stage = panel.append('div.wff-stage')
  var canvas = stage.append('canvas')
  var svg = stage.append('svg')
  var tip = stage.append('div.wff-tip.wff-hidden')
  var card = stage.append('div.wff-card.wff-hidden')
  var key = panel.append('div.wff-key')

  var COLORS = {'1328': '#7bd84c', '3863': '#2f9bff', '5453': '#b07cff', '5535': '#ff5cb3',
    '5609': '#36dcc2', '5756': '#ffcf3a', '5779': '#ff8a36', '5926': '#ff4646'}
  var EXTRA = ['#9ad0ff', '#e0e0e0', '#c9ff7a', '#ffa3a3']

  // the "feelings": words whose sentences get harvested into mounds. First match wins.
  var WORDS = [
    {k: 'data', rx: /\bdata(sets?)?\b/i},
    {k: 'computer', rx: /\bcomputers?\b/i},
    {k: 'AI', rx: /artificial(ly)? intelligen|\bAI\b|machine learning/},
    {k: 'information', rx: /\binformation\b/i},
    {k: 'program', rx: /\bprogram(s|med|ming|mers?)?\b/i},
    {k: 'machine', rx: /\bmachines?\b/i},
    {k: 'system', rx: /\bsystems?\b/i},
    {k: 'interactive', rx: /\binteract\w*/i},
    {k: 'digital', rx: /\bdigital\b/i},
    {k: 'map', rx: /\bmap(s|ping|ped)?\b/i},
    {k: 'visualization', rx: /\bvisuali[sz]\w*/i}
  ]
  var MODES = [
    {k: 'madness', label: 'madness'},
    {k: 'word', label: 'by word'},
    {k: 'show', label: 'by show'},
    {k: 'year', label: 'by year'},
    {k: 'work', label: 'by work'}
  ]

  var showById = {}
  ;(data.shows || []).forEach(function(d){ showById[String(d.id)] = d })
  var works = data.works || {}

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] }) }
  function short(t){ return String(t || '').split(':')[0].replace(/^Refik Anadol$/, 'Refik Anadol').trim() }

  fetch('data/style-wefeelfine.json').catch(function(){ return null })
    .then(function(r){ return r && r.ok ? r : fetch('../data/style-wefeelfine.json') })
    .then(function(r){ return r.json() })
    .then(init)
    .catch(function(e){ console.warn('style-wefeelfine: no data', e); sel.remove() })

  function init(raw){
    var rows = (raw || []).filter(function(d){ return d && d.text && showById[d.show] })
    if (!rows.length) return sel.remove()

    var shows = d3.nest().key(function(d){ return d.show }).entries(rows).map(function(g){
      var s = showById[g.key]
      return {id: g.key, title: s.title || g.key, short: short(s.title), year: +(s.year || g.values[0].year) || 0,
        start: s.start || String(s.year || ''), n: g.values.length}
    }).sort(function(a, b){ return d3.ascending(a.start, b.start) || d3.ascending(a.id, b.id) })
    var extraI = 0
    shows.forEach(function(s){ s.color = COLORS[s.id] || EXTRA[extraI++ % EXTRA.length] })
    var showI = {}
    shows.forEach(function(s, i){ showI[s.id] = s })

    var blocks = {}
    var W, H, R, mobile
    function sizeUp(){
      W = Math.max(300, stage.node().getBoundingClientRect().width || 900)
      mobile = W < 640
      R = mobile ? 0.62 : 0.9
    }
    sizeUp()

    var ps = rows.map(function(d, i){
      var s = showI[d.show]
      var w = d.work && works[d.work] ? works[d.work] : null
      var word = null
      for (var j = 0; j < WORDS.length; j++) if (WORDS[j].rx.test(d.text)){ word = WORDS[j].k; break }
      var p = {i: i, d: d, show: s, color: s.color, year: +d.year || s.year, work: w, workId: w ? d.work : null,
        word: word, len: d.text.length, phase: Math.random() * 6.28, speed: 0.5 + Math.random(),
        vx: (Math.random() - .5) * .5, vy: (Math.random() - .5) * .5}
      var bk = d.show + '|' + d.block
      ;(blocks[bk] = blocks[bk] || []).push(p)
      p.block = blocks[bk]
      return p
    })
    function radius(p){ return (1.7 + Math.sqrt(p.len) / 4.2) * R }
    ps.forEach(function(p){ p.r = radius(p) })

    // ---- layouts: computed once per mode, then frozen ----
    var GAP = 0.7
    function piles(groups, opts){
      var nRows = mobile ? Math.ceil(groups.length / 4) : 1
      var perRow = Math.ceil(groups.length / nRows)
      var colW = (W - 16) / perRow
      var labelH = opts.labelH || 34
      var top = opts.top || 58
      // one bead scale per layout (so piles stay comparable) that lets the tallest mound fill its row
      var rowH = (H - top - 8) / nRows
      var est = d3.max(groups, function(g){
        return d3.sum(g.items, function(p){ var r = p.r + GAP; return Math.PI * r * r }) / ((colW - 10) * 0.74)
      })
      var k = Math.max(1, Math.min(2.3, Math.sqrt((rowH - labelH - 34) * 1.25 / est)))
      var rowsH = d3.range(nRows).map(function(){ return rowH })
      var out = {pos: {}, labels: [], h: H, k: k}
      var nodes = []
      groups.forEach(function(g, gi){
        var ri = Math.floor(gi / perRow), ci = gi % perRow
        var nInRow = Math.min(perRow, groups.length - ri * perRow)
        var off = (W - nInRow * colW) / 2
        var cx = off + colW * (ci + .5)
        var base = top + d3.sum(rowsH.slice(0, ri + 1)) - labelH
        g.cx = cx; g.base = base; g.colW = colW
        g.items.forEach(function(p){
          nodes.push({p: p, x: cx + (Math.random() - .5) * colW * .5, y: base - Math.random() * 120, r: p.r * k + GAP,
            cx: cx, base: base, x0: cx - colW / 2 + 5, x1: cx + colW / 2 - 5})
        })
        out.labels.push({x: cx, y: base + 14, lines: g.lines, colW: colW})
      })
      var sim = d3.forceSimulation(nodes)
        .force('x', d3.forceX(function(n){ return n.cx }).strength(.06))
        .force('y', d3.forceY(function(n){ return n.base }).strength(.09))
        .force('c', d3.forceCollide(function(n){ return n.r }).iterations(3))
        .stop()
      for (var t = 0; t < 260; t++){
        sim.tick()
        nodes.forEach(function(n){
          if (n.y > n.base - n.r) n.y = n.base - n.r
          if (n.x < n.x0 + n.r) n.x = n.x0 + n.r
          if (n.x > n.x1 - n.r) n.x = n.x1 - n.r
        })
      }
      nodes.forEach(function(n){ out.pos[n.p.i] = [n.x, n.y] })
      return out
    }

    function wordGroups(){
      var by = d3.nest().key(function(p){ return p.word }).map(ps.filter(function(p){ return p.word }))
      return WORDS.map(function(w){
        var items = by.get(w.k) || []
        return {k: w.k, items: items, mean: d3.mean(items, function(p){ return p.year }) || 0}
      }).filter(function(g){ return g.items.length >= 3 })
        .sort(function(a, b){ return a.mean - b.mean })
        .map(function(g){
          sortForPile(g.items)
          g.lines = [{t: g.k, c: 'wff-lab'}, {t: g.items.length + ' · avg ' + Math.round(g.mean), c: 'wff-n'}]
          return g
        })
    }
    // older shows sink to the bottom of each pile, so the strata read like sediment
    function sortForPile(items){ items.sort(function(a, b){ return d3.ascending(a.show.start, b.show.start) || a.i - b.i }) }

    function wrap2(t, n){
      var parts = t.split(' → '), lines = [], cur = ''
      parts.forEach(function(x){ if (cur && (cur + ' → ' + x).length > n){ lines.push(cur + ' →'); cur = x } else cur = cur ? cur + ' → ' + x : x })
      if (cur) lines.push(cur)
      return lines
    }
    function wrap(t, maxCh){
      var words = t.split(' '), lines = [], cur = ''
      words.forEach(function(w){
        if (cur && (cur + ' ' + w).length > maxCh){ lines.push(cur); cur = w } else cur = cur ? cur + ' ' + w : w
      })
      if (cur) lines.push(cur)
      return lines.slice(0, 2)
    }

    var layouts = {}
    function layout(k){
      if (!H && k != 'work'){
        H = Math.max(mobile ? 480 : 520, layout('work').h)
      }
      if (layouts[k]) return layouts[k]
      var L
      if (k == 'word'){
        L = piles(wordGroups(), {})
        L.note = ps.filter(function(p){ return !p.word }).length + ' sentences use none of these words'
      } else if (k == 'show'){
        var gs = shows.map(function(s){
          var items = ps.filter(function(p){ return p.show === s })
          sortForPile(items)
          return {items: items, s: s}
        })
        var colCh = Math.max(8, Math.floor(((W - 16) / (mobile ? 4 : gs.length)) / 6.2))
        gs.forEach(function(g){
          g.lines = wrap(g.s.short, colCh).map(function(t){ return {t: t, c: 'wff-lab'} })
            .concat([{t: g.s.year + ' · ' + g.items.length, c: 'wff-n'}])
        })
        L = piles(gs, {labelH: 46})
      } else if (k == 'year'){
        var ys = d3.nest().key(function(p){ return p.year }).entries(ps)
          .sort(function(a, b){ return a.key - b.key })
          .map(function(g){
            sortForPile(g.values)
            return {items: g.values, lines: [{t: g.key, c: 'wff-lab'}, {t: g.values.length + '', c: 'wff-n'}]}
          })
        L = piles(ys, {})
      } else if (k == 'work'){
        L = workLayout()
      } else {
        L = {pos: {}, labels: [], h: 0}
      }
      return layouts[k] = L
    }

    function workLayout(){
      var tied = ps.filter(function(p){ return p.workId })
      var ws = d3.nest().key(function(p){ return p.workId }).entries(tied).map(function(g){
        var shs = d3.nest().key(function(p){ return p.show.id }).entries(g.values)
          .sort(function(a, b){ return d3.ascending(showI[a.key].start, showI[b.key].start) })
        return {id: g.key, items: g.values, work: works[g.key], shows: shs,
          value: d3.sum(g.values, function(p){ var r = p.r + GAP; return Math.PI * r * r }) / 0.6}
      })
      var top = 58, h = mobile ? Math.round(W + 40) : 600
      var LABW = mobile ? 0 : 250
      var pack = d3.pack().size([W - 20 - LABW, h - top - 10]).padding(mobile ? 10 : 18)
      var rootH = d3.hierarchy({children: ws}).sum(function(d){ return d.value || 0 })
        .sort(function(a, b){ return b.value - a.value })
      pack(rootH)
      var nodes = [], out = {pos: {}, labels: [], h: h, rings: []}
      rootH.children.forEach(function(c){
        var w = c.data, cx = c.x + 10, cy = c.y + top
        w.cx = cx; w.cy = cy; w.R = c.r
        var nS = w.shows.length
        w.shows.forEach(function(sg, si){
          var dx = nS > 1 ? (si - (nS - 1) / 2) * c.r * 0.9 / nS * 1.6 : 0
          sg.values.forEach(function(p){
            nodes.push({p: p, x: cx + dx + Math.random() - .5, y: cy + Math.random() - .5, r: p.r + GAP, tx: cx + dx, ty: cy})
          })
        })
        if (nS > 1) out.rings.push({x: cx, y: cy, r: c.r})
      })
      var sim = d3.forceSimulation(nodes)
        .force('x', d3.forceX(function(n){ return n.tx }).strength(.12))
        .force('y', d3.forceY(function(n){ return n.ty }).strength(.12))
        .force('c', d3.forceCollide(function(n){ return n.r }).iterations(3))
        .stop()
      for (var t = 0; t < 220; t++) sim.tick()
      nodes.forEach(function(n){ out.pos[n.p.i] = [n.x, n.y] })

      // label only the works MoMA labeled in more than one show: desktop in a right-hand column with
      // right-angle leaders, mobile as numbered rings with a list below the pack
      var multi = ws.filter(function(w){ return w.shows.length > 1 }).sort(function(a, b){ return a.cy - b.cy })
            multi.forEach(function(w, i){
        var t = (w.work && w.work.title) || ''
        if (t.length > 30) t = t.slice(0, 28).replace(/[\s,:;]+\S*$/, '') + '…'
        w.label = t
        w.sub = w.shows.map(function(g){ return showI[g.key].short + ' ' + showI[g.key].year }).join(' → ')
        w.subParts = w.shows.map(function(g){ return {t: showI[g.key].year + '', c: showI[g.key].color} })
      })
      // numbered above each ring; names listed in a column (desktop: right of the pack, mobile: below it)
      var lx = mobile ? 10 : W - LABW + 14, ly = mobile ? h + 8 : top + 30
      multi.forEach(function(w, i){
        out.labels.push({x: w.cx, y: w.cy - w.R - 5, anchor: 'middle', lines: [{t: i + 1 + '', c: 'wff-num'}]})
        var sub = wrapSub(w.sub, mobile ? 52 : 40)
        out.labels.push({x: lx, y: ly, anchor: 'start', lines: [{t: (i + 1) + '  ' + w.label, c: 'wff-lab'}].concat(sub)})
        ly += 14 + sub.length * 12 + 12
      })
      if (mobile) out.h = ly + 4
      function wrapSub(t, n){ return wrap2(t, n).map(function(x){ return {t: x, c: 'wff-n'} }) }
      out.note = mobile ? tied.length + ' of ' + ps.length + ' sentences name a work' : tied.length + ' of ' + ps.length + ' sentences name a work · rings: works labeled in more than one show, left to right in show order'
      return out
    }

    // stage height comes from the work pack; piles then scale their beads to fill it
    layout('madness')  // sets H from the work pack; the other modes lay out on first use, so load isn't one 1s task
    var dpr = Math.min(window.devicePixelRatio || 1, innerWidth < 640 ? 1.5 : 2)
    canvas.at({width: W * dpr, height: H * dpr}).st({width: W + 'px', height: H + 'px'})
    svg.at({width: W, height: H})
    stage.st({height: H + 'px'})
    var ctx = canvas.node().getContext('2d')
    ctx.scale(dpr, dpr)

    ps.forEach(function(p){ p.x = Math.random() * W; p.y = 40 + Math.random() * (H - 50) })

    // ---- nav + key ----
    var mode = 'madness', touched = false, kNow = 1, kTarget = 1
    var btns = nav.appendMany('button', MODES).text(function(m){ return m.label })
      .on('click', function(m){ touched = true; setMode(m.k) })

    var keyItems = key.appendMany('span.wff-k', shows)
    keyItems.append('i').st({background: function(s){ return s.color }})
    keyItems.append('span').text(function(s){ return s.short + ' ' + s.year })

    function setMode(k){
      mode = k
      btns.classed('on', function(m){ return m.k == k })
      hideTip(); hideCard()
      var L = layout(k)
      kTarget = L.k || 1
      ps.forEach(function(p){
        var pos = L.pos[p.i]
        if (!pos && p.t) p.scatter = [Math.random() * W, 60 + Math.random() * (H - 70)]
        p.t = pos ? pos : null
        p.delay = pos ? Math.random() * 25 : 0
      })
      drawLabels(L)
    }

    function drawLabels(L){
      svg.selectAll('*').remove()
      ;(L.links || []).forEach(function(pts){
        svg.append('path.wff-link').at({d: 'M' + pts.join('L')})
      })
      ;(L.rings || []).forEach(function(r){
        svg.append('circle').at({cx: r.x, cy: r.y, r: r.r + 3, class: 'wff-ring'})
      })
      ;(L.labels || []).forEach(function(l){
        var t = svg.append('text').at({x: l.x, y: l.y, 'text-anchor': l.anchor || 'middle'})
        l.lines.forEach(function(line, i){
          t.append('tspan').at({x: l.x, dy: i ? (line.c == 'wff-n' ? 12 : 12) : 0, class: line.c}).text(line.t)
        })
      })
      if (L.note) svg.append('text.wff-note').at({x: 9, y: 46}).text(L.note)
      svg.selectAll('text').st({opacity: 0}).transition().delay(500).duration(500).st({opacity: 1})
    }

    // ---- animation ----
    var hover = null, frame = 0, running = false, timer = null
    function tick(){
      frame++
      var now = frame / 60
      kNow += (kTarget - kNow) * .07
      ctx.clearRect(0, 0, W, H)
      ctx.fillStyle = '#0a0a0a'
      ctx.fillRect(0, 0, W, H)
      for (var pass = 0; pass < 2; pass++){
        for (var i = 0; i < ps.length; i++){
          var p = ps[i]
          var free = !p.t
          if ((pass == 0) != (free && mode != 'madness')) continue
          if (free && p.scatter){
            p.x += (p.scatter[0] - p.x) * .04; p.y += (p.scatter[1] - p.y) * .04
            if (Math.abs(p.scatter[0] - p.x) + Math.abs(p.scatter[1] - p.y) < 2) p.scatter = null
          } else if (free){
            p.x += p.vx * p.speed; p.y += p.vy * p.speed
            p.vx += (Math.random() - .5) * .04; p.vy += (Math.random() - .5) * .04
            p.vx *= .99; p.vy *= .99
            if (p.x < -6) p.x = W + 6; if (p.x > W + 6) p.x = -6
            if (p.y < 34) { p.y = 34; p.vy = Math.abs(p.vy) }
            if (p.y > H - 4) { p.y = H - 4; p.vy = -Math.abs(p.vy) }
          } else if (p.delay > 0){
            p.delay--
          } else {
            p.x += (p.t[0] - p.x) * .09; p.y += (p.t[1] - p.y) * .09
          }
          var wob = free ? 0 : .5
          var x = p.x + Math.sin(now * p.speed + p.phase) * wob, y = p.y + Math.cos(now * p.speed * .8 + p.phase) * wob
          p.dx = x; p.dy = y
          var dim = free && mode != 'madness'
          ctx.globalAlpha = dim ? .13 : (hover && hover.block === p.block && hover !== p ? 1 : .88)
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(x, y, dim ? p.r * .7 : p.r * (free ? 1 : kNow), 0, 6.2832)
          ctx.fill()
        }
      }
      if (hover){
        ctx.globalAlpha = 1
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5
        var hr = hover.r * (hover.t ? kNow : 1)
        ctx.beginPath(); ctx.arc(hover.dx, hover.dy, hr + 3, 0, 6.2832); ctx.stroke()
        ctx.fillStyle = hover.color
        ctx.beginPath(); ctx.arc(hover.dx, hover.dy, hr + 1.5, 0, 6.2832); ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    function start(){ if (!running){ running = true; timer = d3.timer(tick) } }
    function stop(){ if (running){ running = false; timer.stop() } }

    // ---- hover + click ----
    function nearest(mx, my){
      var best = null, bd = 1e9
      ps.forEach(function(p){
        if (!p.t && mode != 'madness') return
        var dx = p.dx - mx, dy = p.dy - my, d = dx * dx + dy * dy
        var lim = (p.r * (p.t ? kNow : 1) + (mobile ? 7 : 4)); if (d < lim * lim && d < bd){ bd = d; best = p }
      })
      return best
    }
    function hl(p, text){
      var w = WORDS.filter(function(w){ return w.k == p.word })[0]
      var s = esc(text)
      if (!w) return s
      var g = new RegExp(w.rx.source, w.rx.flags.indexOf('i') >= 0 ? 'gi' : 'g')
      return s.replace(g, function(m){ return '<b style="color:' + p.color + '">' + m + '</b>' })
    }
    function meta(p){
      var bits = ['<span class="wff-dot" style="background:' + p.color + '"></span>' + esc(p.show.short) + ', ' + p.show.year]
      if (p.work) bits.push(esc(p.work.title || '') + (p.work.year_made ? ', ' + p.work.year_made : ''))
      return bits.join(' · ')
    }
    stage.on('mousemove', function(){
      if (!card.classed('wff-hidden')) return
      var m = d3.mouse(stage.node())
      var p = nearest(m[0], m[1])
      if (p !== hover){ hover = p; stage.st({cursor: p ? 'pointer' : null}) }
      if (!p) return hideTip()
      tip.html('<div class="wff-tip-t">' + hl(p, p.d.text) + '</div><div class="wff-meta">' + meta(p) + '</div>')
        .classed('wff-hidden', false)
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var x = m[0] + 14, y = m[1] + 14
      if (x + tw > W - 4) x = m[0] - tw - 14
      if (x < 4) x = 4
      if (y + th > H - 4) y = m[1] - th - 14
      tip.st({left: x + 'px', top: Math.max(4, y) + 'px'})
    })
    stage.on('mouseleave', function(){ hover = null; hideTip() })
    stage.on('click', function(){
      if (!card.classed('wff-hidden')){
        if (d3.event.target.tagName != 'A') hideCard()
        return
      }
      var m = d3.mouse(stage.node())
      var p = nearest(m[0], m[1])
      if (p) openCard(p)
    })
    function hideTip(){ tip.classed('wff-hidden', true) }
    function hideCard(){ card.classed('wff-hidden', true) }
    function openCard(p){
      touched = true
      hideTip()
      var blk = p.block.slice().sort(function(a, b){ return a.d.i - b.d.i })
      var html = '<div class="wff-x">×</div><div class="wff-card-in">'
      blk.forEach(function(q){
        html += q === p ? '<p class="wff-me">' + hl(q, q.d.text) + '</p>' : '<p>' + esc(q.d.text) + '</p>'
      })
      var url = p.work && p.work.url ? p.work.url : (showById[p.show.id] || {}).url
      html += '<div class="wff-meta">' + meta(p) + (p.d.kind ? ' · ' + esc(p.d.kind) : '') +
        (url ? ' · <a href="' + esc(url) + '" target="_blank" rel="noopener">moma.org</a>' : '') + '</div></div>'
      card.html(html).classed('wff-hidden', false)
      var me = card.select('.wff-me').node()
      if (me) card.node().scrollTop = Math.max(0, me.offsetTop - 40)
    }

    // ---- run only while visible; settle the swarm into word mounds once ----
    setMode('madness')
    tick()
    var auto = null
    if ('IntersectionObserver' in window){
      new IntersectionObserver(function(es){
        es.forEach(function(e){
          if (e.isIntersecting){
            start()
            if (!touched && !auto) auto = setTimeout(function(){ if (!touched) setMode('word') }, 2600)
          } else stop()
        })
      }, {threshold: .15}).observe(stage.node())
    } else start()
  }
}
