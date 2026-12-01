// s2-full-disclosure: the 22 data-vis works on the Full Disclosure (2026) checklist, one row each, grouped as hung
// (Expression of Data wall / shown before, elsewhere in the show / first time at MoMA). Each row: thumbnail, title and a
// timeline with a tick at the year made, a diamond at acquisition, a dot per earlier MoMA showing (navy = Antonelli show,
// #555 = other themed show, hollow = collection gallery, ring = as a loan, dashed = on the hand-built list or a label citation only)
// and the 2026 dot. Toggles fold the 2023–26 acquisitions to hairlines and drop the dashed dots ('no hand-added evidence',
// the same filter name as st-podium and s2-most-cast).
// Data: data/s2-full-disclosure.json, built by data/build_s2-full-disclosure.py.
window.views = window.views || {}
window.views['s2-full-disclosure'] = function(sel){
  var A = 'Paola Antonelli'
  var GROUPS = [['wall', 'The Expression of Data wall'], ['before', 'Shown before, elsewhere in the show'], ['new', 'First time at MoMA']]
  var state = {acq: 'hung', ev: 'all'}

  var root = sel.append('div.s2fd')
  root.append('h3').text('Full Disclosure (2026), piece by piece')
  var head = root.append('div.s2fd-head')
  var controls = root.append('div.s2fd-controls')
  var legend = root.append('div.s2fd-legend')
  var chart = root.append('div.s2fd-chart')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var showShort = t => t.split(': ')[0].replace(/^Design and the /, '').replace(/ Design over Time$/, '').replace(/^Gallery /, '')
  var surname = n => n.split(' ').slice(1).join(' ')   // Millar Fisher, Juncosa Vecchierini
  var gal = m => 'collection gallery' + (m.cur.length ? ' · ' + m.cur.join(', ') : '')

  fetch('data/s2-full-disclosure.json').then(r => r.json()).then(data => {
    var units = data.units, fd = data.fd
    var nIn = {}
    units.forEach(u => {
      u.recent = u.acq >= 2023
      u.prior.forEach(p => { p.u = u; nIn[p.id] = (nIn[p.id] || 0) + 1 })
      u.fdm = {u: u, fd: true, id: fd.id, d: fd.d, y: 2026, t: fd.t, cur: fd.cur, cls: u.kind == 'loan' ? 'loan' : 'ta'}
    })
    nIn[fd.id] = units.length
    var shows = {}
    units.forEach(u => u.prior.forEach(p => { if (p.cls != 'gallery') shows[p.id] = {id: p.id, d: p.d, t: p.t, n: nIn[p.id], ant: p.cur.includes(A)} }))
    shows[fd.id] = {id: fd.id, d: fd.d, t: fd.t, n: units.length, ant: true, fd: true}

    // header: numbers only, hover one to light its rows
    var stats = head.appendMany('div.s2fd-stat', [
      {k: 'shown at MoMA before', f: u => vis(u) && u.prior.some(pv)},
      {k: 'from the 2008 batch', f: u => vis(u) && u.b08}])
    stats.append('div.k').text(d => d.k)
    var val = stats.append('div.v')
    stats.on('mouseover', d => focus(d.f)).on('mouseout', () => focus(null))
      .on('click', d => { d3.event.stopPropagation(); focus(focused == d.f ? null : d.f) })

    var TOGGLES = [['acq', [['hung', 'as hung'], ['without', 'without 2023–26 acquisitions']]],
                   ['ev', [['all', 'all evidence'], ['confirmed', 'no hand-added evidence']]]]
    controls.appendMany('div.s2fd-toggle', TOGGLES).appendMany('button', d => d[1].map(b => [d[0], b[0], b[1]]))
      .text(d => d[2]).on('click', d => { state[d[0]] = d[1]; update(true) })

    var LEG = [['ta', 'Antonelli show'], ['to', 'other themed show'], ['gallery', 'collection gallery'], ['loan', 'as a loan'],
      ['weak', 'hand-built list or label citation only'], ['acq', 'acquired'], ['made', 'made'], ['fd', 'Full Disclosure, 2026: its nth MoMA showing']]
    var li = legend.appendMany('span', LEG)
    li.append('svg').at({width: d => d[0] == 'fd' ? 17 : 12, height: 17}).each(function(d){
      var g = d3.select(this).append('g').translate([d[0] == 'fd' ? 8.5 : 6, 8.5])
      if (d[0] == 'acq') g.append('path.s2fd-acq').at({d: diamond(4.3)})
      else if (d[0] == 'made') g.append('path.s2fd-made').at({d: 'M0,-5V5'})
      else if (d[0] == 'fd'){ g.append('circle.s2fd-dot.ta.fd').at({r: 8}); g.append('text.s2fd-nth').at({dy: '.36em', textAnchor: 'middle'}).text('n') }
      else if (d[0] == 'weak') g.append('circle.s2fd-dot.ta.weak').at({r: 4.5})
      else g.append('circle.s2fd-dot.' + d[0]).at({r: 4.5})
    })
    li.append('span').text(d => d[1])

    var x, mobile, lastW = 0, rows, panels, R
    function render(){
      var W = chart.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      mobile = W < 600
      var TH = 20, GAP = mobile ? 5 : 8, NAME = mobile ? 114 : Math.min(290, Math.round(W*.29))
      var LEFT = TH + NAME + 2*GAP, TW = W - LEFT, RH = 24
      R = mobile ? 3.6 : 4.6
      x = d3.scaleLinear().domain(mobile ? [2005, 2027] : [2000, 2027]).range([5, TW - 9])
      chart.html('').st({'--left': LEFT + 'px'}).classed('s2fd-mobile', mobile)

      // show names over their columns; most-shared first, skipping any that would collide
      var placed = [], minGap = mobile ? 14 : 16
      d3.values(shows).sort((a, b) => b.n - a.n || a.d - b.d).forEach(s => {
        if (s.n < 2 || placed.some(p => !p.fd && Math.abs(x(p.d) - x(s.d)) < minGap)) return
        placed.push(s)
      })
      var top = chart.append('svg.s2fd-top').at({width: TW}).st({marginLeft: LEFT + 'px'})
      var lab = top.appendMany('g.s2fd-show', placed)
        .classed('fd', s => s.fd).classed('other', s => !s.ant)
        .on('mousemove', s => dotTip(markOf(s.id), true)).on('mouseleave', hide)
        .on('click', s => { d3.event.stopPropagation(); dotTip(markOf(s.id), true) })
      lab.append('path').at({d: 'M0,0V-6'})
      var hit = lab.append('rect.s2fd-hit')
      var txt = lab.append('text').at({transform: 'translate(-2,-8) rotate(45)', textAnchor: 'end', dy: '.32em'}).text(s => showShort(s.t))
      hit.each(function(s, i){ var n = txt.nodes()[i], w = n.getComputedTextLength() + 6
        d3.select(this).at({transform: n.getAttribute('transform'), x: -w, y: -8, width: w, height: 16}) })
      // the labels lean up-left at 45°, so the strip is as tall as the longest one times sin 45°; Full Disclosure's
      // label sits flat along the top with a leader down to its column
      var topH = Math.ceil(d3.max(txt.filter(s => !s.fd).nodes(), n => n.getComputedTextLength())*Math.SQRT1_2) + 16
      top.at({height: topH})
      lab.translate(s => [x(s.d), topH - 1])
      lab.filter(s => s.fd).select('path').at({d: 'M0,0V' + (14 - topH)})
      lab.filter(s => s.fd).selectAll('text, rect').at({transform: 'translate(' + (mobile ? 6 : 8) + ',' + (10 - topH) + ')', dy: 0})
      lab.filter(s => s.fd).select('rect').at({y: -12})

      panels = []
      var groupSel = chart.appendMany('div.s2fd-group', GROUPS)
      var body = groupSel.append('div.s2fd-rows')
      body.each(function(g){
        var panel = d3.select(this).append('svg.s2fd-panel').at({width: TW}).st({left: LEFT + 'px'})
        panel.append('rect').at({width: TW, height: '100%', fill: '#EAECED'})
        panel.appendMany('line.s2fd-grid', d3.range(Math.ceil(x.domain()[0]/5)*5, 2027, 5))
          .at({x1: x, x2: x, y1: 0, y2: '100%'})
        panel.appendMany('line.s2fd-guide', placed.filter(s => !s.fd)).at({x1: s => x(s.d), x2: s => x(s.d), y1: 0, y2: '100%'})
        panel.append('rect.s2fd-band').at({x: x(fd.d) - (mobile ? 8 : 11), width: mobile ? 16 : 22, height: '100%'})
        panel.append('line.s2fd-hl').at({y1: 0, y2: '100%'}).st({display: 'none'})
        panels.push(panel)
      })
      var gt = body.append('div.s2fd-gtitle').st({width: (mobile ? LEFT - 4 : LEFT - GAP) + 'px'})
      gt.append('span.t').text(g => g[1])
      gt.append('span.n')

      rows = body.appendMany('div.s2fd-row', g => units.filter(u => u.group == g[0])).st({height: RH + 'px'})
      var lb = rows.append('div.s2fd-lab').st({width: LEFT + 'px', gap: GAP + 'px'})
        .on('mousemove', u => rowTip(u)).on('mouseleave', hide)
        .on('click', u => { d3.event.stopPropagation(); rowTip(u) })
      var th = lb.append('div.s2fd-thumb').classed('loan', u => u.kind == 'loan')
      th.filter(u => u.img).append('img').at({src: u => u.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''})
        .on('error', function(u){ var c = d3.select(this.parentNode); this.remove(); chip(c) })
      chip(th.filter(u => !u.img))
      var nm = lb.append('div.s2fd-name').st({width: NAME + 'px'})
      nm.append('span.t').text(u => mobile ? u.tiny : u.short)
      if (!mobile) nm.append('span.m').text(u => u.maker)

      var svg = rows.append('svg.s2fd-tl').at({width: TW, height: RH})
        .on('mousemove', function(u){ pick(u, d3.mouse(this)[0]) }).on('mouseleave', hide)
        .on('click', function(u){ d3.event.stopPropagation(); pick(u, d3.mouse(this)[0]) })
      var g = svg.append('g').translate([0, RH/2])
      // made: a tick, or a caret at the left edge when it is off the axis; dotted run from there to the first mark
      var x0 = x.domain()[0], off = u => u.made + .5 < x0
      g.append('line.s2fd-pre').at({x1: u => x(Math.max(x0, u.made + .5))})
      g.filter(off).append('path.s2fd-edge').at({d: 'M' + (x(x0) + 2) + ',-3.5L' + (x(x0) - 2) + ',0L' + (x(x0) + 2) + ',3.5'})
      g.append('line.s2fd-life')
      g.filter(u => !off(u)).append('path.s2fd-made').at({d: u => 'M' + x(u.made + .5) + ',-5V5'})
      g.filter(u => u.acq_d).append('path.s2fd-acq').at({d: diamond(mobile ? 3.7 : 4.6), transform: u => 'translate(' + x(u.acq_d) + ',0)'})
      g.append('circle.s2fd-dot.fd').at({cx: x(fd.d), r: mobile ? 6.4 : 8}).attr('class', u => 's2fd-dot fd ' + u.fdm.cls)
      g.append('text.s2fd-nth').at({x: x(fd.d), dy: '.36em', textAnchor: 'middle'}).classed('loan', u => u.kind == 'loan')
      g.appendMany('circle.s2fd-dot.prior', u => u.prior)
        .attr('class', p => 's2fd-dot prior ' + p.cls + (p.flag ? ' weak' : '') + (p.cls == 'loan' && !p.cur.includes(A) ? ' other' : ''))
        .at({cx: p => x(p.d), r: R})

      chart.append('svg.s2fd-axis').at({width: TW, height: 18}).st({marginLeft: LEFT + 'px'})
        .appendMany('text', d3.range(Math.ceil(x.domain()[0]/5)*5, 2027, 5)).at({x: x, y: 12, textAnchor: 'middle'}).text(d => d)
      update(false)
    }

    var vis = u => !(state.acq == 'without' && u.recent)
    var pv = p => !(state.ev == 'confirmed' && p.flag)
    var start = u => d3.min([u.acq_d].concat(u.prior.filter(pv).map(p => p.d)).filter(d => d)) || fd.d

    function update(animate){
      controls.selectAll('button').classed('on', d => state[d[0]] == d[1])
      var t = d3.transition().duration(animate ? 450 : 0)
      rows.classed('gone', u => !vis(u))
      rows.selectAll('.s2fd-dot.prior').transition(t).attr('r', p => pv(p) ? R : 0)
      rows.select('.s2fd-life').transition(t).at({x1: u => x(start(u)), x2: x(fd.d)})
      rows.select('.s2fd-pre').transition(t).at({x2: u => x(start(u))})
      rows.select('.s2fd-nth').text(u => 1 + u.prior.filter(pv).length)
      chart.selectAll('.s2fd-gtitle .n').text(g => units.filter(u => u.group == g[0] && vis(u)).length)

      var shown = units.filter(u => vis(u)), before = shown.filter(u => u.prior.some(pv)).length
      var vals = [[before, shown.length], [units.filter(u => vis(u) && u.b08).length]]
      val.each(function(d, i){
        var el = d3.select(this), v = vals[i], old = el.datum().cur || v
        el.datum().cur = v
        el.transition(t).tween('text', () => {
          var a = d3.interpolateRound(old[0], v[0]), b = v[1] != null && d3.interpolateRound(old[1], v[1])
          return k => el.html(a(k) + (b ? ' <span>of ' + b(k) + '</span>' : ''))
        })
      })
      if (focused) focus(focused)
    }

    var focused = null
    function focus(f){
      focused = f
      chart.classed('focus', !!f)
      rows.classed('lit', u => f && f(u))
      stats.classed('on', d => d.f == f)
    }

    // nearest mark in the row under the pointer, else the row itself
    function pick(u, mx){
      var best = null, bd = mobile ? 12 : 9
      u.prior.filter(pv).concat([u.fdm]).forEach(m => { var dd = Math.abs(x(m.d) - mx); if (dd < bd){ bd = dd; best = m } })
      if (best) dotTip(best)
      else rowTip(u)
    }

    function markOf(id){
      if (id == fd.id) return units[0].fdm
      var p = null
      units.forEach(u => u.prior.forEach(q => { if (q.id == id && !p) p = q }))
      return p
    }

    // guide line through the hovered mark: a gallery's works can go up on different dates (gallery 216: 2022 and 2023)
    function lightShow(id, d){
      chart.classed('dimmed', true).classed('fdlit', id == fd.id)
      chart.selectAll('.s2fd-dot').classed('hl', function(){ var m = d3.select(this).datum(); return (m.fdm ? m.fdm.id : m.id) == id })
      panels.forEach(p => p.select('.s2fd-hl').st({display: null}).at({x1: x(d), x2: x(d)}))
      chart.selectAll('.s2fd-show').classed('hl', s => s.id == id)
    }
    function unlight(){
      chart.classed('dimmed', false).classed('fdlit', false)
      chart.selectAll('.s2fd-dot').classed('hl', false)
      chart.selectAll('.s2fd-show').classed('hl', false)
      panels.forEach(p => p.select('.s2fd-hl').st({display: 'none'}))
    }

    function dotTip(m, label){
      rows.classed('on', u => !label && u == m.u)
      lightShow(m.id, m.d)
      var n = units.filter(u => vis(u) && (m.fd || u.prior.some(p => p.id == m.id && pv(p)))).length
      var who = m.cls == 'gallery' ? gal(m) : m.cur.length ? m.cur.join(', ') : 'no curator credited'
      showTip('<div class="s2fd-tip-k">' + m.y + '</div>'
        + '<div class="s2fd-tip-title">' + m.t + '</div>'
        + '<div class="s2fd-tip-sub">' + who + '</div>'
        + (!label && m.cls == 'loan' ? '<div class="s2fd-tip-sub">' + m.u.short + ' shown as a loan</div>' : '')
        + (!label && m.note ? '<div class="s2fd-tip-sub">' + m.u.short + ': ' + m.note + '</div>' : '')
        + (!label && m.src ? '<div class="s2fd-tip-flag">' + m.src + '</div>' : '')
        + (m.fd ? '' : '<div class="s2fd-tip-n"><b>' + n + '</b> of these ' + units.filter(vis).length + ' works were in it</div>'))
    }

    function rowTip(u){
      unlight()
      rows.classed('on', v => v == u)
      var ps = u.prior.filter(pv)
      showTip((u.img ? '<img class="s2fd-tip-img" src="' + u.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="s2fd-tip-title">' + u.title + '</div>'
        + '<div class="s2fd-tip-sub">' + u.artist + ', ' + u.made + '</div>'
        + '<div class="s2fd-tip-sub">' + (u.kind == 'loan' ? 'loan · ' + u.credit : 'acquired ' + u.acq + ' · ' + u.credit) + '</div>'
        + '<div class="s2fd-tip-sub">Full Disclosure: ' + (u.section ? u.section + ' · ' : '') + u.rows + ' checklist ' + (u.rows > 1 ? 'entries' : 'entry') + '</div>'
        + (ps.length ? ps.map(p => '<div class="s2fd-tip-show ' + p.cls + (p.flag ? ' weak' : '') + '">' + p.y + ' ' + p.t
            + ' <span>· ' + (p.cls == 'gallery' ? gal({cur: p.cur.map(surname)}) : p.cur.length ? p.cur.map(surname).join(', ') : 'no curator credited')
            + (p.cls == 'loan' ? ' · as a loan' : '') + (p.note ? ' · ' + p.note : '')
            + (p.flag ? ' · ' + ({handbuilt: 'hand-built list only', citation: 'label citation only'}[p.flag] || 'inferred') : '') + '</span></div>').join('')
          : '<div class="s2fd-tip-show none">' + (u.prior.length ? 'earlier MoMA showings: hand-built list only' : 'no earlier MoMA showing') + '</div>'))
    }

    function showTip(html){
      tip.html(html).classed('tooltip-hidden', false).classed('s2fd-tip', true)
      tip.select('img').on('load', place)
      place()
    }
    function place(){
      var e = d3.event; if (!e || e.pageX == null) return
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var tp = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) tp = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: tp})
    }
    function hide(){
      unlight()
      if (rows) rows.classed('on', false)
      tip.classed('tooltip-hidden', true).classed('s2fd-tip', false)
    }

    render()
    d3.select(window).on('resize.s2fd', render)
    d3.select('body').on('click.s2fd', () => { hide(); if (focused) focus(null) })
  })

  function chip(c){
    c.classed('chip', true).append('span').text(u => {
      if (u.kind == 'loan') return 'loan'
      var w = u.short.split(/\s+/).filter(w => !/^(the|of|a|and)$/i.test(w))
      return w.length == 1 ? w[0].slice(0, 2) : w[0][0] + w[1][0]
    })
  }
  function diamond(s){ return 'M0,' + -s + 'L' + s + ',0L0,' + s + 'L' + -s + ',0Z' }
}
