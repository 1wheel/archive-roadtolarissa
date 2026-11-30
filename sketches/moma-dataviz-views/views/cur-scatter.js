// cur-scatter: one dot per curator, color = department.
// Default: x = share of the works that debuted in their themed shows (through 2014) that they show again within
// 10 years (own), y = of those debuts re-shown by anyone in 10 years, the share re-shown only in their own shows
// (onlyme). Size = debuts. Data: data/cur-scatter.json (data/build_cur-scatter.py).
// Other buttons: pool vs self (dashed y = x = no-favoritism baseline) etc. from data/cur-scorecard.json
// (data/build_cur-scorecard.py) + ownShare from data/cur-shows-with-repeats.json; size = shows for those.
window.views = window.views || {}
window.views['cur-scatter'] = function(sel){
  var NAVY = '#1d3557', A = 'Paola Antonelli'
  var depts = [
    ['Architecture and Design', '#6d93c4', 'Arch. & Design'],
    ['Drawings and Prints', '#a07400', 'Drawings & Prints'],
    ['Painting and Sculpture', '#b8432f', 'Painting & Sculpture'],
    ['Photography', '#2a8a7e', 'Photography'],
    ['other', '#999', 'other'],
  ]
  var dcolor = {}
  depts.forEach(d => dcolor[d[0]] = d[1])
  var color = d => d.name == A ? NAVY : dcolor[d.dept] || '#999'
  var NAMED = [A, 'Arthur Drexler', 'Juliet Kinchin', 'John Szarkowski', 'William S. Lieberman', 'Alfred H. Barr, Jr.',
    'Edward Steichen', 'Ann Temkin', 'William S. Rubin']

  var pctF = v => Math.round(v*100) + '%'
  var metrics = [
    {key: 'own', btn: 'shows their own stuff', label: 'works debuted in their shows that they show again within 10 years', short: 'own debuts they re-show in 10 yrs', share: true, deb: true},
    {key: 'onlyme', btn: 'no one else shows it', label: 'of those re-shown by anyone in 10 years, re-shown only in their own shows', short: 'of re-shown debuts, only in own shows', share: true, deb: true},
    {key: 'pool', btn: 'dept share', label: 'share of their department’s listed works that were in their shows', short: 'share of dept’s works in their shows', share: true},
    {key: 'self', btn: 'from own shows', label: 're-shows whose previous showing was their own show', short: 're-shows last shown in own show', share: true},
    {key: 'rerun', btn: 're-show share', label: 'works in their shows that were re-shows', short: 'works that were re-shows', share: true},
    {key: 'ownrep', btn: 'own repeats', label: 'later shows repeating a work from their earlier shows', short: 'shows repeating own works', share: true},
    {key: 'ownShare', btn: 'own repeats/show', label: 'median share of a show’s works that are their own repeats', short: 'median own-repeat share per show', share: true},
    {key: 'others', btn: 'others reuse', label: 'intake shown by other curators within 10 years', short: 'intake shown by others in 10 yrs', share: true},
    {key: 'acqshows', btn: 'own intake', label: 'shows that include their own intake', short: 'shows with own intake', share: true},
    {key: 'gap', btn: 'gap, yrs', label: 'median years since a re-shown work was last shown', short: 'median yrs since last shown', fmt: d => d.toFixed(d < 10 ? 1 : 0)},
    {key: 'dpy', btn: 'debuts/yr', label: 'collection works debuting in their shows per year active', short: 'debuts per year active', fmt: d => Math.round(d)},
    {key: 'spy', btn: 'shows/yr', label: 'themed shows with work lists per year active', short: 'shows per year active', fmt: d => d.toFixed(1)},
  ]
  metrics.forEach(m => { if (m.share) m.fmt = pctF })
  var byKey = {}
  metrics.forEach(m => byKey[m.key] = m)

  var state = {x: 'own', y: 'onlyme', variant: 'all'}

  var root = sel.append('div.cur-scat')
  root.append('h3').text('Curators, one dot each')
  var controls = root.append('div.cur-scat-controls')
  var keyDiv = root.append('div.cur-scat-key')
  var chart = root.append('div.cur-scat-chart')
  var note = root.append('div.cur-scat-note')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  var rowsX = controls.append('div.cur-scat-row')
  rowsX.append('span.cur-scat-lab').text('x')
  rowsX.appendMany('button', metrics).text(d => d.btn).attr('data-axis', 'x')
    .on('click', d => { state.x = d.key; lastWidth = 0; render() })
  var rowsY = controls.append('div.cur-scat-row')
  rowsY.append('span.cur-scat-lab').text('y')
  rowsY.appendMany('button', metrics).text(d => d.btn).attr('data-axis', 'y')
    .on('click', d => { state.y = d.key; lastWidth = 0; render() })
  var rowV = controls.append('div.cur-scat-row')
  rowV.append('span.cur-scat-lab').text('')
  rowV.appendMany('button', [['all', 'all credited curators'], ['lead', 'lead curator only']]).text(d => d[1]).attr('data-variant', d => d[0])
    .on('click', d => { state.variant = d[0]; lastWidth = 0; render() })

  keyDiv.appendMany('span', depts).st({color: d => d[1]}).text(d => d[2])
  keyDiv.append('span').st({color: NAVY, fontWeight: 700}).text('● Antonelli')

  var data, reps = {}, deb
  Promise.all([
    fetch('data/cur-scorecard.json').then(r => r.json()),
    fetch('data/cur-shows-with-repeats.json').then(r => r.json()),
    fetch('data/cur-scatter.json').then(r => r.json()),
  ]).then(([sc, rp, cs]) => {
    data = sc
    deb = cs
    var have = {}
    sc.rows.forEach(d => have[d.name] = true)
    d3.entries(cs).forEach(e => { if (!have[e.key]) sc.rows.push({name: e.key, dept: e.value.dept, all: {}, lead: {}}) })
    rp.forEach(d => reps[d.name + '|' + (d.lead ? 'lead' : 'all')] = d)
    render()
    d3.select(window).on('resize.cur-scat', render)
  })

  var lastWidth = 0
  function render(){
    var width = Math.min(900, chart.node().getBoundingClientRect().width || 900)
    if (width == lastWidth || !data) return
    lastWidth = width
    chart.html('')
    controls.selectAll('button[data-axis=x]').classed('on', d => d.key == state.x)
    controls.selectAll('button[data-axis=y]').classed('on', d => d.key == state.y)
    controls.selectAll('button[data-variant]').classed('on', d => d[0] == state.variant)

    var mobile = width < 600
    var mx = byKey[state.x], my = byKey[state.y]
    var rows = data.rows.filter(d => d[state.variant] || (deb[d.name] && deb[d.name][state.variant])).map(d => {
      var o = Object.assign({name: d.name, dept: d.dept, rawDept: d.dept}, d[state.variant])
      var rp = reps[d.name + '|' + state.variant]
      o.ownShare = rp ? rp.ownShare : null
      o.spy = o.shows ? o.shows/(o.y1 - o.y0 + 1) : null
      var c = deb[d.name] && deb[d.name][state.variant]
      o.deb = c && c.n_debuts >= 20 && c.n_reshown >= 8 ? c : null
      o.own = o.deb ? o.deb.own : null
      o.onlyme = o.deb ? o.deb.onlyme : null
      return o
    })
    var pts = rows.filter(d => d[state.x] != null && d[state.y] != null)
    var diag = (state.x == 'pool' && state.y == 'self') || (state.x == 'self' && state.y == 'pool')

    var size = mobile ? width : Math.min(width, 900)
    var c = d3.conventions({
      sel: chart, totalWidth: size, height: mobile ? width - 40 : 560,
      margin: {top: 24, right: mobile ? 12 : 24, bottom: 40, left: mobile ? 34 : 44}
    })
    function scale(m, range){
      var max = m.share ? 1 : d3.max(pts, d => d[m.key])
      if (m.share && d3.max(pts, d => d[m.key]) < .6) max = d3.max(pts, d => d[m.key])*1.12
      return d3.scaleLinear().domain([0, max]).range(range).nice()
    }
    var x = scale(mx, [0, c.width]), y = scale(my, [c.height, 0])
    var bydeb = mx.deb || my.deb, sz = d => bydeb ? d.deb.n_debuts : d.shows
    var r = d3.scaleSqrt().domain([0, d3.max(pts, sz)]).range([0, mobile ? 11 : 16])
    var R = d => Math.max(2.5, r(sz(d)))

    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    var xt = x.ticks(mobile ? 4 : 6), yt = y.ticks(mobile ? 4 : 6)
    var tf = m => m.share ? pctF : d => d
    c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
    c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
    c.svg.appendMany('text.cur-scat-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(tf(mx))
    c.svg.appendMany('text.cur-scat-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(tf(my))
    c.svg.append('text.cur-scat-axis').at({x: c.width, y: c.height + 31, textAnchor: 'end'}).text((mobile ? mx.short : mx.label) + ' →')
    c.svg.append('text.cur-scat-axis').at({x: 0, y: -9}).text('↑ ' + (mobile ? my.short : my.label))

    var boxes = mobile ? [] : [{x0: 0, x1: 170, y0: 0, y1: 40}]  // occupied label rects (size key first), for collision checks
    if (diag){
      var top = Math.min(x.domain()[1], y.domain()[1])
      c.svg.append('path').at({d: 'M' + x(0) + ',' + y(0) + 'L' + x(top) + ',' + y(top), stroke: '#555', strokeWidth: 1.2, strokeDasharray: '5 4'})
      var ex = x(top*.97), ey = y(top*.97), ang = Math.atan2(y(top) - y(0), x(top) - x(0))
      var dl = c.svg.append('text.cur-scat-diag')
        .at({transform: 'translate(' + ex + ',' + ey + ') rotate(' + ang*180/Math.PI + ')', textAnchor: 'end', dy: 13})
        .text(mobile ? 're-shows in proportion to dept share' : 're-shows in proportion to your share of the department')
      // the rotated label as a chain of small boxes so other labels avoid it
      var len = dl.node().getComputedTextLength(), ux = Math.cos(ang), uy = Math.sin(ang)
      for (var s = 0; s < len; s += 8){
        var px = ex - ux*s - uy*9, py = ey - uy*s + ux*9
        boxes.push({x0: px - 5, x1: px + 5, y0: py - 5, y1: py + 5})
      }
    }

    if (state.x == 'own' && state.y == 'onlyme'){
      var ql = [
        [c.width - 6, 14, 'end', 're-shows own work, nobody else does'],
        [c.width - 6, c.height - 8, 'end', mobile ? 're-shows own work, others do too' : 're-shows own work, others pick it up too'],
      ]
      ql.forEach(q => {
        var t = c.svg.append('text.cur-scat-quad').at({x: q[0], y: q[1], textAnchor: q[2]}).text(q[3])
        var w = t.node().getComputedTextLength()
        var x0 = q[2] == 'end' ? q[0] - w : q[0]
        boxes.push({x0: x0 - 1, x1: x0 + w + 1, y0: q[1] - 10, y1: q[1] + 3})
      })
    }

    pts.sort((a, b) => (a.name == A) - (b.name == A) || sz(b) - sz(a))
    c.svg.appendMany('circle.cur-scat-dot', pts)
      .at({cx: d => x(d[state.x]), cy: d => y(d[state.y]), r: R,
        fill: color, fillOpacity: d => d.name == A ? .95 : .6,
        stroke: d => d.name == A ? '#000' : '#fff', strokeWidth: d => d.name == A ? 1.5 : .8})
      .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

    // labels: named curators plus a few outliers for this axis pair
    var want = NAMED.slice()
    function extreme(f, n){ pts.slice().sort((a, b) => f(b) - f(a)).slice(0, n).forEach(d => { if (!want.includes(d.name)) want.push(d.name) }) }
    var nx = v => (v - x.domain()[0])/(x.domain()[1] - x.domain()[0]), ny = v => (v - y.domain()[0])/(y.domain()[1] - y.domain()[0])
    if (diag) extreme(d => d.self - d.pool, 4)
    extreme(d => ny(d[state.y]), 2)
    extreme(d => nx(d[state.x]), 2)
    extreme(d => nx(d[state.x]) + ny(d[state.y]), 1)
    var byName = {}
    pts.forEach(d => byName[d.name] = d)
    var circles = pts.map(d => ({x: x(d[state.x]), y: y(d[state.y]), r: R(d)}))
    var lg = c.svg.append('g')
    want.filter(n => byName[n]).forEach(n => {
      var d = byName[n], cx = x(d[state.x]), cy = y(d[state.y]), rr = R(d) + 3
      var t = lg.append('text.cur-scat-label').classed('a', n == A).text(mobile ? lastName(n) : n.replace(', Jr.', ''))
        .on('mouseover', () => showTip(d)).on('mousemove', moveTip).on('mouseout', hideTip)
      var w = t.node().getComputedTextLength(), h = 11
      var cands = [
        [cx + rr, cy, 'start'], [cx - rr, cy, 'end'], [cx, cy - rr - 4, 'middle'], [cx, cy + rr + 8, 'middle'],
        [cx + rr*.7, cy - rr*.7 - 3, 'start'], [cx - rr*.7, cy - rr*.7 - 3, 'end'], [cx + rr*.7, cy + rr*.7 + 5, 'start'], [cx - rr*.7, cy + rr*.7 + 5, 'end'],
        [cx + rr + 10, cy - 12, 'start'], [cx - rr - 10, cy - 12, 'end'], [cx + rr + 10, cy + 12, 'start'], [cx - rr - 10, cy + 12, 'end'],
        [cx, cy - rr - 18, 'middle'], [cx, cy + rr + 22, 'middle'],
      ]
      var best = null
      cands.forEach((p, i) => {
        var x0 = p[2] == 'start' ? p[0] : p[2] == 'end' ? p[0] - w : p[0] - w/2
        var b = {x0: x0 - 1, x1: x0 + w + 1, y0: p[1] - h/2 - 1, y1: p[1] + h/2 + 1}
        var cost = i*.01
        if (b.x0 < -2 || b.x1 > c.width + (mobile ? 8 : 20) || b.y0 < 0 || b.y1 > c.height) cost += 100
        boxes.forEach(o => { cost += 10*overlap(b, o) })
        circles.forEach(o => {
          var qx = Math.max(b.x0, Math.min(o.x, b.x1)), qy = Math.max(b.y0, Math.min(o.y, b.y1))
          if ((qx - o.x)*(qx - o.x) + (qy - o.y)*(qy - o.y) < o.r*o.r) cost += 1
        })
        if (!best || cost < best.cost) best = {cost: cost, p: p, b: b}
      })
      if (best.cost >= 10 && n != A){ t.remove(); return }
      t.at({x: best.p[0], y: best.p[1], dy: '.35em', textAnchor: best.p[2]})
      boxes.push(best.b)
      if (Math.hypot(best.p[0] - cx, best.p[1] - cy) > rr + 9){
        var lx = best.p[2] == 'start' ? best.b.x0 : best.p[2] == 'end' ? best.b.x1 : best.p[0]
        var ly = best.p[2] == 'middle' ? (best.p[1] < cy ? best.b.y1 : best.b.y0) : best.p[1]
        lg.insert('path', ':first-child').at({d: 'M' + lx + ',' + ly + 'L' + cx + ',' + cy, stroke: '#888', strokeWidth: .7})
      }
    })

    // size key, top left inside the panel
    if (!mobile){
      var sk = c.svg.append('g.cur-scat-size').translate([10, bydeb ? 26 : 22])
      sk.append('text.cur-scat-tick').at({x: 0, y: 0}).text(bydeb ? 'debuts' : 'shows')
      var kx = bydeb ? 44 : 38
      ;(bydeb ? [100, 1000] : [10, 30, 60]).forEach(v => {
        sk.append('circle').at({cx: kx + r(v), cy: -4, r: r(v), fill: 'none', stroke: '#888'})
        sk.append('text.cur-scat-tick').at({x: kx + 2*r(v) + 2, y: 0}).text(v)
        kx += 2*r(v) + 20
      })
    }

    note.text(bydeb
      ? pts.length + ' curators with 20+ collection works debuting in their themed shows through 2014 and 8+ of them re-shown within 10 years'
        + (state.variant == 'lead' ? ' (debuts counted only where they were first-listed curator)' : ' (co-curated shows count for every listed curator)')
        + '. Re-shows in themed shows with no listed curator are left out. Size = debuts.'
      : (diag ? 'Dashed line: re-shows drawn from your own shows exactly as often as your shows hold the department’s works. ' : '')
      + pts.length + ' curators with 5+ themed shows with work lists' + (state.variant == 'lead' ? ', credited only as first-listed curator' : '') + '. Size = shows.')
  }

  function overlap(a, b){
    var w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)
    return w > 0 && h > 0 ? 1 : 0
  }
  function lastName(n){ var p = n.replace(/, Jr\.$/, '').split(' '); return p[p.length - 1] }

  function showTip(d){
    d3.select(this).classed('active', true)
    var line = m => '<tr><td>' + m.short + '</td><td>' + (d[m.key] == null ? '–' : m.fmt(d[m.key])) + '</td></tr>'
    tooltip.html('<b>' + d.name + '</b>'
      + '<div class="cur-scat-tip-sub">' + (d.rawDept || 'no department') + (d.shows ? ' · ' + d.y0 + '–' + d.y1 + ' · ' + d.shows + ' themed shows with lists' : '') + '</div>'
      + (d.deb ? '<div class="cur-scat-tip-sub">' + d.deb.n_debuts + ' debuts through 2014; ' + d.deb.n_own + ' re-shown by them in 10 yrs. Of ' + d.deb.n_reshown
        + ' re-shown by anyone: ' + d.deb.n_onlyme + ' only by them, ' + (d.deb.n_reshown - d.deb.n_onlyme) + ' (' + pctF(d.deb.others) + ') picked up by another curator</div>' : '')
      + '<table class="cur-scat-tip">' + metrics.map(line).join('') + '</table>'
      + (d.known ? '<div class="cur-scat-tip-sub">' + d.same + ' of ' + d.known + ' re-shows from own shows</div>' : ''))
      .classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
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
