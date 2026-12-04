// hl-curators: one dot per curator with 20+ collection works debuting in their themed shows through 2014 and 8+ of
// those re-shown within 10 years. x = share of their debuts they show again within 10 years, y = of debuts re-shown
// by anyone, share re-shown only in their own shows. Narrow rehang filter. Toggles: sources (all / installation-photo
// tags only / documented only) and documentation (as recorded / equal documentation: Antonelli's and Kinchin's
// 1990+ record thinned to the 1960s-80s capture rate, hollow dots with 90% whiskers; curators whose shows are mostly
// after 1990 dimmed; all-history window only) and window (2006–2026, the default: only shows from 2006 on / 1929–2026).
// Data: data/hl-curators.json (data/build_hl-curators.py).
window.views = window.views || {}
window.views['hl-curators'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9ba1a6', A = 'Paola Antonelli', K = 'Juliet Kinchin'
  var NAMED = {'Paola Antonelli': 'Antonelli', 'Juliet Kinchin': 'Kinchin', 'William S. Lieberman': 'Lieberman',
    'John Szarkowski': 'Szarkowski', 'Alfred H. Barr, Jr.': 'Barr', 'Ann Temkin': 'Temkin',
    'Patricia Juncosa Vecchierini': 'Juncosa Vecchierini', 'Edward Steichen': 'Steichen'}
  var SOURCES = [['all', 'all sources'], ['photo', 'install-photo tags only'], ['nodv', 'documented only']]
  var DOCS = [['rec', 'as recorded'], ['eq', 'equal documentation']]
  var WINS = [['2006', '2006–2026'], ['all', '1929–2026']], J = 'Patricia Juncosa Vecchierini'
  var pct = d3.format('.0%'), pct1 = d3.format('.1%')
  var state = {win: '2006', src: 'all', doc: 'rec'}

  var root = sel.append('div.hl-cur')
  root.append('h3').text('Curators, one dot each')
  var tg = root.append('div.hl-cur-toggles')
  var tWin = tg.append('div.hl-cur-toggle'), tDoc = tg.append('div.hl-cur-toggle'), tSrc = tg.append('div.hl-cur-toggle')
  var chart = root.append('div.hl-cur-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/hl-curators.json?v=1796366956').then(r => r.json()).then(data => {
    tWin.appendMany('button', WINS).text(d => d[1]).on('click', d => { state.win = d[0]; if (d[0] == '2006') state.doc = 'rec'; update(true) })
    tDoc.appendMany('button', DOCS).text(d => d[1]).on('click', d => {
      state.doc = d[0]; if (d[0] == 'eq') { state.src = 'all'; state.win = 'all' } update(true) })
    tSrc.appendMany('button', SOURCES).text(d => d[1]).on('click', d => { if (state.doc == 'eq') return; state.src = d[0]; update(true) })

    var lastWidth = 0, c, x, y, R, mobile, gDot, gEq, gMed, gLab
    function render(){
      var width = Math.min(760, root.node().getBoundingClientRect().width || 760)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      mobile = width < 600
      c = d3.conventions({sel: chart, totalWidth: width, height: mobile ? width - 60 : 460,
        margin: {top: 22, right: mobile ? 10 : 20, bottom: 34, left: mobile ? 32 : 40}})
      x = d3.scaleLinear().domain([0, .3]).range([0, c.width])
      y = d3.scaleLinear().domain([0, 1]).range([c.height, 0])
      R = mobile ? 3.5 : 4.5

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      var xt = [0, .05, .1, .15, .2, .25, .3], yt = [0, .25, .5, .75, 1]
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('text.hl-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(pct)
      c.svg.appendMany('text.hl-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(pct)
      c.svg.append('text.hl-axis').at({x: c.width, y: c.height + 30, textAnchor: 'end'})
        .text(mobile ? 'debuts they re-show within 10 yrs →' : 'share of works debuting in their shows that they show again within 10 years →')
      c.svg.append('text.hl-axis').at({x: 0, y: -9})
        .text(mobile ? '↑ of re-shown debuts, re-shown only by them' : '↑ of those debuts re-shown by anyone, share re-shown only in their own shows')
      gEq = c.svg.append('g.hl-cur-eq')
      gDot = c.svg.append('g')
      gMed = c.svg.append('path.hl-cur-med').at({stroke: '#000', strokeWidth: 2})
      gLab = c.svg.append('g')
      update(false)
    }

    function update(anim){
      tWin.selectAll('button').classed('on', d => d[0] == state.win)
      tDoc.selectAll('button').classed('on', d => d[0] == state.doc)
      tSrc.selectAll('button').classed('on', d => d[0] == state.src).classed('off', state.doc == 'eq')
      var W = state.win == '2006' ? data.w2006 : data, v = state.src == 'all' ? W : W.variants[state.src], eq = state.doc == 'eq'
      var pts = v.rows.slice().sort((a, b) => (a.name == A) - (b.name == A) || !!NAMED[a.name] - !!NAMED[b.name])
      var dur = anim ? 600 : 0
      var faded = d => eq && (d.name == A || d.name == K || (d.post1990 || 0) > .5)

      var dots = gDot.selectAll('circle.hl-cur-dot').data(pts, d => d.name)
      dots.exit().transition().duration(dur/2).attr('r', 0).remove()
      dots = dots.enter().append('circle.hl-cur-dot')
        .at({cx: d => x(d.own), cy: d => y(d.onlyme), r: 0, stroke: '#fff', strokeWidth: .8})
        .on('mouseover', function(d){ showTip.call(this, d) }).on('mousemove', moveTip).on('mouseout', hideTip)
        .merge(dots).order()
      dots.transition().duration(dur)
        .at({cx: d => x(d.own), cy: d => y(d.onlyme), r: R, fill: d => d.name == A ? NAVY : GRAY,
          fillOpacity: d => faded(d) ? (d.name == A || d.name == K ? .3 : .16) : d.name == A || NAMED[d.name] ? 1 : .8})

      // equal documentation: Antonelli and Kinchin at their thinned medians, 90% intervals as whiskers
      var E = eq ? [A, K].filter(n => data.equal[n]).map(n => Object.assign({name: n, rec: data.rows.find(r => r.name == n)}, data.equal[n])) : []
      var em = gEq.selectAll('g.hl-cur-eqm').data(E, d => d.name)
      em.exit().remove()
      var ee = em.enter().append('g.hl-cur-eqm')
      ee.append('path.hl-cur-move')
      ee.append('path.hl-cur-whisk')
      ee.append('circle.hl-cur-hollow').on('mouseover', d => showTip(d.rec, d)).on('mousemove', moveTip).on('mouseout', hideTip)
      em = ee.merge(em)
      em.select('.hl-cur-move').at({d: d => 'M' + x(d.rec.own) + ',' + y(d.rec.onlyme) + 'L' + x(d.own.med) + ',' + y(d.onlyme.med),
        stroke: d => d.name == A ? NAVY : '#777', strokeDasharray: '2 2', fill: 'none', strokeWidth: 1})
      em.select('.hl-cur-whisk').at({d: d => 'M' + x(d.own.lo) + ',' + y(d.onlyme.med) + 'H' + x(d.own.hi)
        + 'M' + x(d.own.med) + ',' + y(d.onlyme.lo) + 'V' + y(d.onlyme.hi), stroke: d => d.name == A ? NAVY : '#666', strokeWidth: 1.2, fill: 'none'})
      em.select('.hl-cur-hollow').at({cx: d => x(d.own.med), cy: d => y(d.onlyme.med), r: R + .5, fill: '#EAECED',
        stroke: d => d.name == A ? NAVY : '#666', strokeWidth: 2})

      // median curator: a cross at the two medians
      var mx = x(v.median.own), my = y(v.median.onlyme), S = 7
      gMed.transition().duration(dur).attr('d', 'M' + (mx - S) + ',' + my + 'H' + (mx + S) + 'M' + mx + ',' + (my - S) + 'V' + (my + S))

      // labels, placed after the dots settle
      gLab.html('')
      setTimeout(() => labels(pts, E, mx, my, S, faded), anim ? dur : 0)
    }

    function labels(pts, E, mx, my, S, faded){
      gLab.html('')
      var at = d => { var e = E.find(e => e.name == d.name); return e ? [x(e.own.med), y(e.onlyme.med)] : [x(d.own), y(d.onlyme)] }
      var boxes = [], circles = pts.map(d => ({x: x(d.own), y: y(d.onlyme)})).concat([{x: mx, y: my}])
        .concat(E.map(e => ({x: x(e.own.med), y: y(e.onlyme.med)})))
      E.forEach(e => d3.range(0, 1.01, .05).forEach(t => circles.push(   // whiskers are obstacles too
        {x: x(e.own.lo + t*(e.own.hi - e.own.lo)), y: y(e.onlyme.med)}, {x: x(e.own.med), y: y(e.onlyme.lo + t*(e.onlyme.hi - e.onlyme.lo))})))
      var labs = [{text: 'median curator', cx: mx, cy: my, rr: S + 2, cls: 'm'}]
        .concat(pts.filter(d => NAMED[d.name] && (d.name == J || !(faded(d) && !E.find(e => e.name == d.name))))
          .map(d => ({text: NAMED[d.name], cx: at(d)[0], cy: at(d)[1], rr: R + 3, cls: d.name == A ? 'a' : '', d: d})))
      labs.forEach(l => {
        var t = gLab.append('text.hl-label').classed('a', l.cls == 'a').classed('m', l.cls == 'm').text(l.text)
        var w = t.node().getComputedTextLength(), h = 11, cx = l.cx, cy = l.cy, rr = l.rr, best = null
        var cands = [
          [cx + rr, cy, 'start'], [cx - rr, cy, 'end'], [cx, cy - rr - 4, 'middle'], [cx, cy + rr + 8, 'middle'],
          [cx + rr*.7, cy - rr*.7 - 3, 'start'], [cx - rr*.7, cy - rr*.7 - 3, 'end'], [cx + rr*.7, cy + rr*.7 + 5, 'start'], [cx - rr*.7, cy + rr*.7 + 5, 'end'],
          [cx + rr + 10, cy - 14, 'start'], [cx + rr + 10, cy + 14, 'start'], [cx - rr - 10, cy - 14, 'end'], [cx - rr - 10, cy + 14, 'end'],
          [cx + rr + 18, cy - 26, 'start'], [cx + rr + 18, cy + 26, 'start'], [cx - rr - 18, cy - 26, 'end'], [cx - rr - 18, cy + 26, 'end'],
        ]
        cands.forEach((p, i) => {
          var x0 = p[2] == 'start' ? p[0] : p[2] == 'end' ? p[0] - w : p[0] - w/2
          var b = {x0: x0 - 1, x1: x0 + w + 1, y0: p[1] - h/2 - 1, y1: p[1] + h/2 + 1}
          var cost = i*.01
          if (b.x0 < 0 || b.x1 > c.width || b.y0 < 0 || b.y1 > c.height) cost += 100
          boxes.forEach(o => { if (overlap(b, o)) cost += 20 })
          circles.forEach(o => {
            var qx = Math.max(b.x0, Math.min(o.x, b.x1)), qy = Math.max(b.y0, Math.min(o.y, b.y1))
            if ((qx - o.x)*(qx - o.x) + (qy - o.y)*(qy - o.y) < R*R) cost += 1
          })
          if (!best || cost < best.cost) best = {cost: cost, p: p, b: b}
        })
        t.at({x: best.p[0], y: best.p[1], dy: '.35em', textAnchor: best.p[2]})
        if (l.d) t.on('mouseover', () => showTip(l.d)).on('mousemove', moveTip).on('mouseout', hideTip)
        boxes.push(best.b)
        if (Math.hypot(best.p[0] - cx, best.p[1] - cy) > rr + 9){
          var lx = best.p[2] == 'start' ? best.b.x0 : best.p[2] == 'end' ? best.b.x1 : best.p[0]
          var ly = best.p[2] == 'middle' ? (best.p[1] < cy ? best.b.y1 : best.b.y0) : best.p[1]
          gLab.insert('path', ':first-child').at({d: 'M' + lx + ',' + ly + 'L' + cx + ',' + cy, stroke: '#888', strokeWidth: .7})
        }
      })
    }
    render()
    d3.select(window).on('resize.hl-cur', render)

    function showTip(d, e){
      d3.select(this).classed('active', true)
      tooltip.html('<b>' + d.name + '</b><div class="cur-scat-tip-sub">' + (d.dept || 'no department') + '</div>'
        + '<div class="cur-scat-tip-sub">' + d.n_debuts + ' works debuted in their shows through 2014; they showed ' + d.n_own + ' (' + pct(d.own) + ') again within 10 years. '
        + 'Of ' + d.n_reshown + ' re-shown by anyone, ' + d.n_onlyme + ' (' + pct(d.onlyme) + ') only in their own shows.</div>'
        + (d.name != A && d.with_ant ? '<div class="cur-scat-tip-sub">credited with Antonelli on ' + d.with_ant + ' of ' + d.n_shows + ' shows</div>' : '')
        + (e ? '<div class="cur-scat-tip-sub">equal documentation (1990+ record thinned to 45%, 200 draws): ' + pct1(e.own.med)
          + ' [' + pct1(e.own.lo) + '–' + pct1(e.own.hi) + '] re-shown by them, ' + pct1(e.onlyme.med) + ' [' + pct1(e.onlyme.lo) + '–' + pct1(e.onlyme.hi) + '] only by them</div>' : '')
        + thumbs((data.thumbs || {})[state.win == '2006' ? '2006' : 'all'], d.name))
        .classed('tooltip-hidden', false).classed('bdl-tip', false)
      moveTip()
    }
  })

  // works that debuted in their shows and that they showed again, as hotlinked thumbnails (data.thumbs, story/img_lookup.json)
  function thumbs(T, name){
    var t = (T || {})[name] || []
    return t.length ? '<div class="hl-cur-tip-th">' + t.map(w => '<img src="' + w[1] + '" title="' + w[0].replace(/"/g, '&quot;') + '" alt="" referrerpolicy="no-referrer" onerror="this.remove()">').join('') + '</div>' : ''
  }
  function overlap(a, b){ return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0) }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    if (!e || e.pageX == null) return
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){
    d3.select(this).classed('active', false)
    tooltip.classed('tooltip-hidden', true)
  }
}
