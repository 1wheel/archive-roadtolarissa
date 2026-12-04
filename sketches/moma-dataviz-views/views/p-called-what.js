// p-called-what: what MoMA's texts call the makers. A black-square toggle fades between
//  - the two New York Times pieces in Full Disclosure (2026): the byline as published, each name with its current NYT staff-page
//    line, joined to MoMA's listing (checklist and work page: The New York Times, then the same 9 names) and the extended label's
//    people noun (navy box) and work nouns (gray underline); below, the show's other 20 pieces with the role words its texts
//    attach to their makers (dark: label, wall-text or checklist words, hand-read; gray: credit lines; '—' neither);
//  - a dot matrix of role nouns in 8 A&D shows' press texts: dot area = distinct uses per 10,000 words, hollow = journalism.
// Under 700px the card pairs stack (row numbers replace the join lines); under 980px the matrix transposes (nouns become rows),
// since ten noun columns need ~73px each beside the show labels.
// Data: data/p-called-what.json, built by data/build_p-called-what.py.
window.views = window.views || {}
window.views['p-called-what'] = function(sel){
  var mode = 'nyt'
  var esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  var fmt = d3.timeFormat('%B %-d, %Y'), parse = d3.timeParse('%Y-%m-%d')
  var comma = d3.format(',')

  var root = sel.append('div.pcw')
  root.append('h3').text('What MoMA’s texts call the makers')
  var controls = root.append('div.pcw-controls').append('div.pcw-toggle')
  var stage = root.append('div.pcw-stage')
  var s1 = stage.append('div.pcw-s1')
  var s2 = stage.append('div.pcw-s2').st({display: 'none', opacity: 0})
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/p-called-what.json?v=1796378931').then(r => r.json()).then(data => {
    var w1 = 0, w2 = 0
    controls.appendMany('button', [['nyt', 'The New York Times pieces'], ['shows', data.shows.length + ' A&D shows']])
      .text(d => d[1]).classed('on', d => d[0] == mode)
      .on('click', d => { d3.event.stopPropagation(); setMode(d[0]) })

    function setMode(m){
      if (m == mode) return
      mode = m
      controls.selectAll('button').classed('on', d => d[0] == m)
      hide()
      var out = m == 'nyt' ? s2 : s1, inn = m == 'nyt' ? s1 : s2
      out.interrupt().transition().duration(170).st({opacity: 0}).on('end', () => {
        out.st({display: 'none'})
        inn.st({display: null, opacity: 0})
        render()
        inn.transition().duration(260).st({opacity: 1})
      })
    }

    function render(){
      if (mode == 'nyt'){
        var W = s1.node().getBoundingClientRect().width
        if (W && W != w1){ w1 = W; renderNyt(W) }
      } else {
        var W2 = s2.node().getBoundingClientRect().width
        if (W2 && W2 != w2){ w2 = W2; renderShows(W2) }
      }
    }

    // ------------------------------------------------------------------ state 1: the two NYT pieces
    function renderNyt(W){
      var mobile = W < 700
      s1.html('').classed('pcw-mobile', mobile)
      data.cards.forEach(c => {
        var pair = s1.append('div.pcw-pair')
        var ph = pair.append('div.pcw-ph')
        thumb(ph.append('div.pcw-thumb'), c.img)
        var pt = ph.append('div.pcw-pt')
        pt.append('a.pcw-hl').at({href: c.url, target: '_blank', rel: 'noopener'}).text(c.headline)
        pt.append('div.pcw-sub').text('nytimes.com · ' + fmt(parse(c.date)))

        var cards = pair.append('div.pcw-cards')
        var L = cards.append('div.pcw-card.pcw-by')
        var ck = L.append('div.pcw-ck')
        ck.append('span').text('Byline · nytimes.com')
        var lg = ck.append('span.pcw-lg')
        lg.append('span.pcw-chip.pcw-chip-lg').text('current staff page')
        L.append('div.pcw-org.pcw-org-by').text('By')
        var rl = L.appendMany('div.pcw-r', c.byline.map((p, i) => ({p: p, i: i, c: c, side: 'by'})))
        rl.append('span.pcw-num').text(d => d.i + 1)
        var nm = rl.append('span.pcw-nm')
        nm.append('span').text(d => d.p.name)
        nm.filter(d => d.p.both).append('span.pcw-two').text('2')
        rl.append('span.pcw-chip').classed('blank', d => d.p.blank).text(d => d.p.title)
        L.append('div.pcw-desk').html('staff-page desk: graphics <b>' + (c.desks.graphics || 0) + '</b> · reporter <b>' + (c.desks.reporter || 0) + '</b>')

        var svg = cards.append('svg.pcw-links')
        var R = cards.append('div.pcw-card.pcw-moma')
        R.append('div.pcw-ck').text('MoMA 2026')
        R.append('div.pcw-org').text(c.org)
        var rr = R.appendMany('div.pcw-r', c.byline.map((p, i) => ({p: p, i: i, c: c, side: 'moma', name: c.record[i]})))
        rr.append('span.pcw-num').text(d => d.i + 1)
        var nm2 = rr.append('span.pcw-nm')
        nm2.append('span').text(d => d.name)
        nm2.filter(d => d.p.both).append('span.pcw-two').text('2')
        var lt = R.append('div.pcw-lt')
        lt.append('i').text(c.moma_title)
        lt.append('span').text(', ' + c.moma_year)
        R.append('div.pcw-lm').text(c.medium)
        R.append('div.pcw-lm').text(c.credit)
        var lx = R.append('div.pcw-lx')
        lx.append('span.pcw-x.pcw-box').datum({doc: c.doc, kind: 'people'}).text(c.people_phrase)
        c.work_phrases.forEach(w => {
          lx.append('span').text(' … ')
          lx.append('span.pcw-x.pcw-u').datum({doc: c.doc, kind: 'work'}).text(w)
        })
        lx.append('span').text(' …')
        lx.selectAll('.pcw-x').on('mousemove', phraseTip).on('mouseleave', hide)
          .on('click', function(d){ d3.event.stopPropagation(); phraseTip.call(this, d) })

        // join lines from each byline row to the same name in MoMA's listing (desktop only; phones read the row numbers)
        if (!mobile){
          // a staff-page line that wraps makes its byline row taller; the MoMA row takes the same height so the lines stay level
          var lh = rl.nodes().map(n => n.getBoundingClientRect().height)
          rr.style('height', (d, i) => lh[i] + 'px')
          var cb = cards.node().getBoundingClientRect(), lb = L.node().getBoundingClientRect(), rb = R.node().getBoundingClientRect()
          var x1 = lb.right - cb.left, x2 = rb.left - cb.left
          var ys = sel => sel.nodes().map(n => { var b = n.getBoundingClientRect(); return b.top - cb.top + b.height/2 })
          var yl = ys(rl), yr = ys(rr)
          svg.appendMany('path', c.byline.map((p, i) => ({p: p, i: i})))
            .at({d: d => 'M' + x1 + ',' + yl[d.i] + 'h8L' + (x2 - 8) + ',' + yr[d.i] + 'h8'})
        }

        // nearest name row under the pointer (rows abut, so it never drops between names)
        var rows = cards.selectAll('.pcw-r')
        function pick(){
          var t = d3.event.target
          if (t.closest && t.closest('.pcw-x')) return
          var mx = d3.event.clientX, my = d3.event.clientY, best = null, bd = 1e9
          // in the phrase line, the gaps between phrases ('…') show the nearest phrase
          var lxEl = t.closest && t.closest('.pcw-lx')
          if (lxEl){
            d3.select(lxEl).selectAll('.pcw-x').each(function(d){
              Array.from(this.getClientRects()).forEach(b => {
                var dx = mx < b.left ? b.left - mx : mx > b.right ? mx - b.right : 0, dy = my < b.top ? b.top - my : my > b.bottom ? my - b.bottom : 0
                if (dx + 4*dy < bd){ bd = dx + 4*dy; best = d }
              })
            })
            return best ? phraseTip(best) : hide()
          }
          rows.each(function(d){
            var b = this.getBoundingClientRect()
            if (mx < b.left - 64 || mx > b.right + 64) return
            var dy = my < b.top ? b.top - my : my > b.bottom ? my - b.bottom : 0
            if (dy < bd){ bd = dy; best = d }
          })
          if (best && bd < 5) nameTip(best)
          else hide()
        }
        cards.on('mousemove', pick).on('mouseleave', hide)
          .on('click', function(){ d3.event.stopPropagation(); pick() })
      })

      // the other 20 pieces
      var ot = s1.append('div.pcw-others')
      var oh = ot.append('div.pcw-ot')
      oh.append('span.t').text('Full Disclosure’s other ' + data.others.length + ' pieces')
      var lgs = oh.append('span.pcw-olg')
      lgs.append('span').html('<b>designers</b> label, wall text or checklist')
      lgs.append('span').html('<b class="cr">Gift of the designer</b> credit line')
      lgs.append('span').html('<b class="cr">—</b> neither')
      var orow = ot.append('div.pcw-orow')
      var per = mobile ? 4 : 10
      var items = orow.appendMany('div.pcw-o', data.others).st({width: (W / per) + 'px'})
      items.each(function(o){ thumb(d3.select(this).append('div.pcw-othumb'), o.img) })
      var ow = items.append('div.pcw-ow')
      ow.each(function(o){
        var el = d3.select(this)
        o.words.forEach(w => el.append('span.w').text(w))
        o.credit.forEach(c => el.append('span.cr').text(c.w))
        if (!o.words.length && !o.credit.length) el.append('span.cr').text('—')
      })
      function pickO(){
        var mx = d3.event.clientX, my = d3.event.clientY, best = null, bd = 1e9
        items.each(function(o){
          var b = this.getBoundingClientRect(), dx = mx - (b.left + b.width/2), dy = my < b.top ? b.top - my : my > b.bottom ? my - b.bottom : 0
          var dd = dx*dx + dy*dy*4
          if (dd < bd){ bd = dd; best = o }
        })
        if (best) otherTip(best)
      }
      orow.on('mousemove', pickO).on('mouseleave', hide)
        .on('click', function(){ d3.event.stopPropagation(); pickO() })

      function lightName(key){
        s1.selectAll('.pcw-r').classed('on', d => d.p.key == key)
        s1.selectAll('.pcw-links path').classed('on', d => d.p.key == key)
        s1.classed('lit', true)
      }

      function nameTip(d){
        unlight()
        lightName(d.p.key)
        var p = d.p
        var line = !p.page ? 'no NYT staff page found' : p.blank ? 'staff page has no title line' : 'staff page: ' + esc(p.title)
        show('<div class="pcw-tip-title">' + esc(d.side == 'moma' ? d.name : p.name) + '</div>'
          + '<div class="pcw-tip-sub">' + line + '</div>'
          + '<div class="pcw-tip-sub">desk: <b>' + p.desk + '</b>' + (p.inferred ? ' (read from their bylines)' : '') + '</div>'
          + (p.both ? '<div class="pcw-tip-k">on both pieces</div>' : '')
          + '<div class="pcw-tip-k">staff page as captured 2025–26, not as of ' + d.c.date.slice(0, 4) + '</div>')
      }
    }

    // ------------------------------------------------------------------ state 2: role nouns in 8 A&D shows' texts
    var mx = null
    function renderShows(W){
      var mobile = W < 980
      s2.html('').classed('pcw-mobile', mobile)
      var nouns = data.nouns, shows = data.shows
      var maxRate = d3.max(shows, s => d3.max(nouns, n => s.cells[n.k].rate))
      var leg = s2.append('div.pcw-leg2')
      // desktop: shows are rows, nouns columns; phones: transposed. Journalism (the practice) sits apart in its own panel
      var rows = mobile ? nouns : shows, cols = mobile ? shows : nouns
      var gapR = mobile ? 10 : 0, gapC = mobile ? 0 : 14
      var LW = mobile ? 92 : Math.min(250, Math.round(W * .26))
      var RH = mobile ? 31 : 46
      var CW = (W - LW - gapC) / cols.length
      var rmax = Math.min(CW, RH) / 2 - (mobile ? 1.5 : 3)
      var r = d3.scaleSqrt().domain([0, Math.max(30, maxRate)]).range([0, rmax])
      var kwords = s => d3.format('.1f')(s.words / 1000) + 'k'
      var svg = s2.append('svg.pcw-mx').at({width: W})
      var TOP = 40
      if (mobile){
        var probe = svg.append('g.pcw-cl').append('text')
        var ml = d3.max(shows, s => { probe.text(s.short + ' ' + kwords(s)); return probe.node().getComputedTextLength() })
        probe.node().parentNode.remove()
        TOP = Math.ceil(ml) + 12
      }
      var xs = cols.map((c, j) => LW + CW*(j + .5) + (c.hollow ? gapC : 0))
      var ys = rows.map((x, i) => TOP + RH*(i + .5) + (x.hollow ? gapR : 0))
      var H = d3.max(ys) + RH/2 + 2
      svg.at({height: H})

      var nMain = mobile ? rows.filter(x => !x.hollow).length : cols.filter(x => !x.hollow).length
      var panels = mobile
        ? [[LW, TOP, W, TOP + RH*nMain], [LW, TOP + RH*nMain + gapR, W, H - 2]]
        : [[LW, TOP, LW + CW*nMain, H - 2], [LW + CW*nMain + gapC, TOP, W, H - 2]]
      panels.forEach(p => {
        svg.append('rect.pcw-panel').at({x: p[0], y: p[1], width: p[2] - p[0], height: p[3] - p[1]})
        xs.filter(x => x > p[0] && x < p[2]).forEach(x => svg.append('line.pcw-grid').at({x1: x, x2: x, y1: p[1], y2: p[3]}))
        ys.filter(y => y > p[1] && y < p[3]).forEach(y => svg.append('line.pcw-grid').at({x1: p[0], x2: p[2], y1: y, y2: y}))
      })

      var split = l => l.replace('/', '/\n').replace(' (', '\n(').split('\n')
      var cl = svg.appendMany('g.pcw-cl', cols).translate((c, j) => [xs[j], TOP - 6])
      if (mobile){
        cl.classed('fd', c => c.id == '5926')
        var ct = cl.append('text').at({transform: 'rotate(-90)', dy: '.32em'})
        ct.append('tspan.t').text(c => c.short)
        ct.append('tspan.w').text(c => ' ' + kwords(c))
      } else {
        cl.classed('hollow', n => n.hollow).append('text').at({textAnchor: 'middle'}).each(function(n){
          var parts = split(n.label)
          d3.select(this).appendMany('tspan', parts).at({x: 0, dy: (p, i) => i ? '1.15em' : (parts.length > 1 ? '-1.15em' : 0)}).text(p => p)
        })
      }
      var rl = svg.appendMany('g.pcw-rl', rows).translate((x, i) => [0, ys[i]])
      if (mobile){
        rl.classed('hollow', n => n.hollow).append('text').each(function(n){
          var parts = split(n.label)
          d3.select(this).appendMany('tspan', parts).at({x: 0, dy: (p, i) => i ? '1.1em' : (parts.length > 1 ? '-.22em' : '.32em')}).text(p => p)
        })
      } else {
        rl.classed('fd', s => s.id == '5926')
        rl.append('text').each(function(s){
          var ls = [s.label, comma(s.words) + ' words, ' + s.docs + ' documents'].concat(s.note ? [s.note] : []), t = d3.select(this)
          ls.forEach((l, i) => {
            t.append('tspan').attr('class', i ? 'w' : 't').at({x: 0, dy: i ? '1.3em' : (.32 - (ls.length - 1) * .62) + 'em'}).text(l)
            if (!i) t.append('tspan.y').text(' ' + s.year)
          })
        })
      }

      var cells = []
      rows.forEach((x, i) => cols.forEach((c, j) => {
        var s = mobile ? c : x, n = mobile ? x : c
        cells.push({s: s, n: n, c: s.cells[n.k], x: xs[j], y: ys[i]})
      }))
      var g = svg.appendMany('g.pcw-cell', cells).translate(d => [d.x, d.y])
      g.filter(d => d.c.k).append('circle.pcw-dot').at({r: d => Math.max(1.6, r(d.c.rate))})
        .classed('fd', d => d.s.id == '5926').classed('hollow', d => d.n.hollow)
      g.filter(d => !d.c.k).append('text.pcw-zero').at({dy: '.35em'}).text('0')
      var ring = svg.append('circle.pcw-ring').st({display: 'none'})

      // legend: three reference sizes, then the hollow dot, the zero and the navy row
      var R30 = r(30), lsv = leg.append('svg').at({height: 2*R30 + 4}), lx = 2
      ;[5, 15, 30].forEach(v => {
        lsv.append('circle.pcw-dot').at({cx: lx + r(v), cy: R30 + 2, r: r(v)})
        var vt = lsv.append('text.pcw-lt2').at({x: lx + 2*r(v) + 3, y: R30 + 2, dy: '.35em'}).text(v)
        lx += 2*r(v) + 3 + vt.node().getComputedTextLength() + 10
      })
      var lt = lsv.append('text.pcw-lt2').at({x: lx, y: R30 + 2, dy: '.35em'}).text('distinct uses per 10,000 words')
      lsv.at({width: lx + lt.node().getComputedTextLength() + 2})
      var l2 = leg.append('div.pcw-leg2b')
      l2.append('span').html('<svg width="14" height="14"><circle class="pcw-dot fd" cx="7" cy="7" r="5"></circle></svg>Full Disclosure')
      l2.append('span').html('<svg width="14" height="14"><circle class="pcw-dot hollow" cx="7" cy="7" r="5"></circle></svg>journalism, the practice')
      l2.append('span').html('<svg width="14" height="14"><text class="pcw-zero" x="7" y="7" dy=".35em">0</text></svg>none')

      // nearest cell under the pointer
      svg.append('rect.pcw-hit').at({x: LW - 4, y: TOP, width: W - LW + 4, height: H - TOP})
        .on('mousemove', pickC).on('mouseleave', hide)
        .on('click', function(){ d3.event.stopPropagation(); pickC() })
      function pickC(){
        var m = d3.mouse(svg.node()), best = null, bd = 1e9
        cells.forEach(d => { var dd = (d.x - m[0])*(d.x - m[0]) + (d.y - m[1])*(d.y - m[1]); if (dd < bd){ bd = dd; best = d } })
        if (!best) return
        ring.st({display: null}).at({cx: best.x, cy: best.y, r: best.c.k ? Math.max(5, r(best.c.rate) + 2.5) : 7})
        cl.classed('on', c => c == (mobile ? best.s : best.n))
        rl.classed('on', x => x == (mobile ? best.n : best.s))
        cellTip(best)
      }
      mx = {ring: ring, labels: svg.selectAll('g.pcw-cl, g.pcw-rl')}
    }

    // ------------------------------------------------------------------ tooltips
    function phraseTip(d){
      unlight()
      show('<div class="pcw-tip-title">Full Disclosure extended labels</div>'
        + '<div class="pcw-tip-sub">press.moma.org PDF, file dated 09.27.26</div>'
        + '<div class="pcw-tip-k">' + (d.kind == 'people' ? 'noun for the makers' : 'noun for their work') + '</div>')
    }
    function otherTip(o){
      unlight()
      s1.selectAll('.pcw-o').classed('on', x => x == o)
      var where = o.where ? ' <span>· ' + esc(o.where) + '</span>' : ''
      show((o.img ? '<img class="pcw-tip-img" src="' + esc(o.img) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="pcw-tip-title">' + esc(o.t) + '</div>'
        + '<div class="pcw-tip-sub">' + esc(o.makers) + (o.made ? ', ' + esc(o.made) : '') + (o.kind == 'loan' ? ' · loan' : '') + '</div>'
        + (o.words.length ? '<div class="pcw-tip-row">role words: <b>' + o.words.map(esc).join('; ') + '</b>' + where + '</div>' : '')
        + o.credit.map(c => '<div class="pcw-tip-row cr">credit line: <b>' + esc(c.w) + '</b> <span>· ' + c.docs.join(', ') + '</span></div>').join('')
        + (!o.words.length && !o.credit.length ? '<div class="pcw-tip-row cr">no role word in the hand-read texts or credit lines</div>' : ''))
    }
    function cellTip(d){
      var c = d.c, s = d.s
      var html = '<div class="pcw-tip-title">' + esc(s.label) + ', ' + s.year + ' · ' + esc(d.n.label) + '</div>'
        + '<div class="pcw-tip-sub"><b>' + c.k + '</b> distinct use' + (c.k == 1 ? '' : 's') + ' in ' + comma(s.words) + ' words · <b>'
        + d3.format('.1f')(c.rate) + '</b> per 10,000</div>'
        + (s.note ? '<div class="pcw-tip-k">' + esc(s.note) + '</div>' : '')
      html += c.snips.map(x => {
        var i = x.i, a = esc(x.s.slice(0, i)), n = esc(x.s.slice(i, i + x.n.length)), b = esc(x.s.slice(i + x.n.length))
        return '<div class="pcw-tip-sn">“…' + a + '<b>' + n + '</b>' + b + '…” <span>' + esc(x.doc) + '</span></div>'
      }).join('')
      if (c.k > c.snips.length) html += '<div class="pcw-tip-k">' + c.snips.length + ' of ' + c.k + ' shown</div>'
      show(html)
    }
    function unlight(){
      s1.classed('lit', false).selectAll('.pcw-r.on, .pcw-links path.on, .pcw-o.on').classed('on', false)
      if (mx){ mx.ring.st({display: 'none'}); mx.labels.classed('on', false) }
    }
    function show(html){
      tip.html(html).classed('tooltip-hidden', false).classed('pcw-tip', true)
      tip.select('img').on('load', place)
      place()
    }
    var lastE = null
    function place(){
      // a tooltip image that loads late re-places the tooltip from the last pointer event
      var e = d3.event && d3.event.pageX != null ? (lastE = d3.event) : lastE; if (!e) return
      tip.st({left: 0})   // measure unsqueezed: near the right edge the old left shrinks the box to fit
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4 + window.scrollX, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: top})
    }
    function hide(){
      unlight()
      if (tip.classed('pcw-tip')) tip.classed('tooltip-hidden', true).classed('pcw-tip', false)   // leave other views' tooltips alone
    }

    render()
    d3.select(window).on('resize.pcw', render)
    d3.select('body').on('click.pcw', hide)
  })

  function thumb(c, src){
    if (!src) return c.classed('none', true)
    c.append('img').at({src: src, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''})
      .on('error', function(){ this.remove(); c.classed('none', true) })
  }
}
