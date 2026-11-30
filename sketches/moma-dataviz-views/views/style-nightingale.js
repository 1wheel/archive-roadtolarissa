// style-nightingale: homage to Florence Nightingale's Diagram of the Causes of Mortality in the
// Army in the East (1858). Two coxcomb roses, one per period: shows before Design and the Elastic
// Mind (1929–2007) and from it on (2008–2026). Each wedge is the decade a work was made; blue, red
// and black wedges are measured from the centre (area = works) for screen, paper and object works,
// overlaid largest-behind as in the original. Dotted outline = medium not recorded.
// Medium classes come from data/mediums.json (built for the mediums view), regrouped into three.
window.views = window.views || {}
window.__nightingaleMed = document.currentScript ? new URL('../data/mediums.json', document.currentScript.src).href : 'data/mediums.json'
window.views['style-nightingale'] = function(sel, data){
  var NDEC = 13, STEP = 2 * Math.PI / NDEC, A0 = -Math.PI / 2
  var CLASSES = [
    {key: 'screen', label: 'On screen', sub: 'software, video, digital images', color: '#9fbccc'},
    {key: 'paper', label: 'On paper', sub: 'prints, drawings, maps, books', color: '#e3a39b'},
    {key: 'object', label: 'Objects', sub: 'models, products, sculpture', color: '#3a3532'},
    {key: 'unk', label: 'Medium not recorded', sub: '', color: 'none'}
  ]
  var byKey = {}
  CLASSES.forEach(c => byKey[c.key] = c)
  var GROUP = {software: 'screen', video: 'screen', digital: 'screen', print: 'paper', map: 'paper', book: 'paper', object: 'object'}
  var state = {set: 'core'}
  var shows = (data.shows || []).filter(s => s && s.year)
  var works = data.works || {}

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function decOf(y){ return y < 1910 ? 0 : Math.min(NDEC - 1, Math.floor((y - 1900) / 10)) }
  function decLabel(i){ return i == 0 ? 'before 1910' : (1900 + i * 10) + 's' }

  sel.html('').classed('ng-view', true)
  sel.append('h3').html('Diagram of the Ages of the Works<br><span>in MoMA’s Data-Visualization Exhibitions.</span>')
  sel.append('div.ng-credit').text('after Florence Nightingale, Diagram of the Causes of Mortality in the Army in the East, 1858')
  var controls = sel.append('div.controls')
  var ctl = controls.append('div.ctl')
  ctl.append('span.ctl-label').text('Shows')
  var tg = ctl.append('div.toggle')
  tg.appendMany('button', [['core', 'Core data vis'], ['all', 'All data vis']]).text(d => d[1])
    .classed('on', d => state.set == d[0])
    .on('click', d => {
      if (state.set == d[0]) return
      state.set = d[0]
      tg.selectAll('button').classed('on', e => state.set == e[0])
      render(true)
    })
  var chart = sel.append('div.chart')
  var key = sel.append('div.ng-key')

  var tt = d3.select('body').selectAll('.ng-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip ng-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, w = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + w > window.innerWidth + window.pageXOffset - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  var medOf = {}
  function cls(id){
    var m = medOf[id]
    if (m) return GROUP[m] || 'unk'
    var t = String((works[id] || {}).medium || '').toLowerCase()
    if (!t) return 'unk'
    if (/software|video|digital|interactive|animation|website/.test(t)) return 'screen'
    if (/paper|print|lithograph|ink\b|pencil|book|map|photograph|canvas/.test(t)) return 'paper'
    return 'object'
  }

  // counts per mode, per rose (0 = 1929–2007, 1 = 2008–2026), per decade, per class
  var model = {}
  function build(){
    ['core', 'all'].forEach(mode => {
      var fit = mode == 'core' ? {core: 1} : {core: 1, borderline: 1}
      model[mode] = [0, 1].map(ri => {
        var ss = shows.filter(s => fit[s.fit] && (ri ? s.year >= 2008 : s.year < 2008))
        var seen = {}, firstShow = {}
        ss.forEach(s => (s.work_ids || []).forEach(id => {
          if (!works[id] || seen[id]) return
          seen[id] = 1; firstShow[id] = s
        }))
        var ids = Object.keys(seen)
        var decs = d3.range(NDEC).map(i => {
          var o = {i: i, ids: {}}
          CLASSES.forEach(c => o.ids[c.key] = [])
          return o
        })
        var undated = 0
        ids.forEach(id => {
          var y = +works[id].year_made
          if (!y || y < 1000) return undated++
          decs[decOf(y)].ids[cls(id)].push(id)
        })
        decs.forEach(d => {
          d.n = {}; d.tot = 0
          CLASSES.forEach(c => { d.n[c.key] = d.ids[c.key].length; d.tot += d.ids[c.key].length })
        })
        return {ri: ri, decs: decs, nWorks: ids.length, undated: undated, firstShow: firstShow,
          nShows: ss.filter(s => (s.work_ids || []).some(id => works[id])).length,
          y0: ri ? 2008 : d3.min(ss, s => s.year) || 1929, y1: ri ? d3.max(ss, s => s.year) || 2026 : 2007}
      })
    })
  }

  function maxN(d){ return d3.max(CLASSES, c => d.n[c.key]) || 0 }
  function pt(a, r){ return [r * Math.sin(a), -r * Math.cos(a)] }
  // bounding box of a rose's wedges in sqrt(works) units
  function unitBox(ri, mode){
    var b = {x0: -1, x1: 1, y0: -1, y1: 1}
    ;[mode].forEach(mode => model[mode][ri].decs.forEach(d => {
      var r = Math.sqrt(maxN(d))
      d3.range(0, 1.0001, .125).forEach(t => {
        var p = pt(A0 + (d.i + t) * STEP, r)
        b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0])
        b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1])
      })
    }))
    return b
  }

  var arc = d3.arc().innerRadius(0)
  var svg, gRose, measure

  function textW(txt, cls){
    measure.attr('class', cls).text(txt)
    return measure.node().getComputedTextLength()
  }

  // pure layout of one rose at scale k: wedge radii, then labels placed clear of the frozen wedges
  function roseLayout(ri, mode, k){
    var R = model[mode][ri], rad = n => k * Math.sqrt(n)
    var sectR = R.decs.map(d => rad(maxN(d)))
    // scale ring: a round number both roses in this show set reach
    var ringN = [10, 25, 50, 100, 200].filter(v => v <= d3.min(model[mode], RR => d3.max(RR.decs, maxN))).pop() || 10
    var rr = rad(ringN)
    var ext = {x0: -rr, x1: rr, y0: -rr, y1: rr}
    function grow(b){ ext.x0 = Math.min(ext.x0, b.x0); ext.x1 = Math.max(ext.x1, b.x1); ext.y0 = Math.min(ext.y0, b.y0); ext.y1 = Math.max(ext.y1, b.y1) }
    R.decs.forEach(d => d3.range(0, 1.0001, .125).forEach(t => {
      var p = pt(A0 + (d.i + t) * STEP, sectR[d.i]); grow({x0: p[0], x1: p[0], y0: p[1], y1: p[1]})
    }))
    function inWedge(x, y){
      var r = Math.sqrt(x * x + y * y)
      var a = Math.atan2(x, -y) - A0
      a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
      return r < sectR[Math.min(NDEC - 1, Math.floor(a / STEP))] + 2
    }
    function free(box, placed){
      var hitW = [[0, 0], [.5, 0], [1, 0], [0, 1], [.5, 1], [1, 1], [0, .5], [1, .5]]
        .some(q => inWedge(box.x0 + q[0] * (box.x1 - box.x0), box.y0 + q[1] * (box.y1 - box.y0)))
      return !hitW && !placed.some(o => box.x0 < o.x1 && box.x1 > o.x0 && box.y0 < o.y1 && box.y1 > o.y0)
    }
    var placed = []
    var ringW = textW(ringN + ' works', 'ringt')
    var ringBox = {x0: -ringW / 2 - 2, x1: ringW / 2 + 2, y0: -rr - 13, y1: -rr}
    var ring = free(ringBox, []) ? {x: 0, y: -rr - 4, text: ringN + ' works'} : null
    if (ring) placed.push(ringBox)
    var labels = R.decs.filter(d => d.tot > 0).map(d => {
      var text = decLabel(d.i), w = textW(text, 'labt'), h = 10
      var am = A0 + (d.i + .5) * STEP, sx = Math.sin(am), sy = -Math.cos(am)
      var anchor = sx > .3 ? 'start' : sx < -.3 ? 'end' : 'middle'
      var box, x0, y0
      for (var r = Math.max(sectR[d.i], 10) + 6, tries = 0; tries < 250; tries++, r += 2){
        var x = r * sx, y = r * sy
        x0 = anchor == 'start' ? x : anchor == 'end' ? x - w : x - w / 2
        y0 = sy < -.3 ? y - h : sy > .3 ? y : y - h / 2
        box = {x0: x0 - 2, x1: x0 + w + 2, y0: y0 - 1, y1: y0 + h + 1}
        if (free(box, placed)) break
      }
      placed.push(box); grow(box)
      return {i: d.i, text: text, x: x0, y: y0 + h - 1.5}
    })
    var capY = ext.y0 - 26
    var t1 = (ri + 1) + '. ' + R.y0 + ' to ' + R.y1
    var t2 = R.nWorks + ' works in ' + R.nShows + ' shows' + (R.undated ? ', ' + R.undated + ' undated' : '')
    var cw = Math.max(textW(t1, 'capnum'), textW(t2, 'capsub'))
    grow({x0: -cw / 2, x1: cw / 2, y0: capY - 30, y1: capY + 3})
    return {R: R, rad: rad, sectR: sectR, rr: rr, ring: ring, labels: labels, cap: {y: capY, t1: t1, t2: t2}, ext: ext}
  }

  function render(animate){
    var W = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    var small = W < 620
    var M = small ? 10 : 20, gap = small ? 48 : 110

    if (!svg || animate === 'resize'){
      chart.html('')
      svg = chart.append('svg')
      svg.append('rect.paper')
      measure = svg.append('text').st({visibility: 'hidden'})
      svg.append('line.ng-link')
      svg.append('g.ng-pivot')
      gRose = svg.appendMany('g.rose', [0, 1])
      gRose.append('g.ring')
      gRose.append('g.wedges')
      gRose.append('g.labels')
      gRose.append('g.hits')
      gRose.append('g.cap')
      animate = false
    }
    svg.at({width: Math.round(W)})

    // one scale for both periods; shrink until every label fits
    var b = [unitBox(0, state.set), unitBox(1, state.set)]
    var k = small ? (W - 2 * M - 90) / Math.max(b[0].x1 - b[0].x0, b[1].x1 - b[1].x0)
      : (W - 2 * M - gap - 160) / ((b[0].x1 - b[0].x0) + (b[1].x1 - b[1].x0))
    k = Math.min(k, (small ? 340 : 470) / Math.max(b[0].y1 - b[0].y0, b[1].y1 - b[1].y0))
    var L
    for (var it = 0; it < 6; it++){
      L = {}
      ;[state.set].forEach(mode => L[mode] = [0, 1].map(ri => roseLayout(ri, mode, k)))
      var need = d3.max([state.set], mode => {
        var e = L[mode].map(l => l.ext)
        return small ? d3.max(e, x => x.x1 - x.x0) : (e[0].x1 - e[0].x0) + (e[1].x1 - e[1].x0) + gap
      })
      if (need <= W - 2 * M) break
      k *= (W - 2 * M) / need * .98
    }
    var lay = L[state.set], e = lay.map(l => l.ext)
    var cx = [], cy = [], H
    if (!small){
      // rose 2 on the left, rose 1 on the right, as in the original
      var used = (e[0].x1 - e[0].x0) + (e[1].x1 - e[1].x0) + gap
      var off = M + (W - 2 * M - used) / 2
      cx[1] = off - e[1].x0
      cx[0] = cx[1] + e[1].x1 + gap - e[0].x0
      var yc = M + 10 - Math.min(e[0].y0, e[1].y0)
      cy = [yc, yc]
      H = yc + Math.max(e[0].y1, e[1].y1) + M + 6
    } else {
      cx = [0, 1].map(ri => W / 2 - (e[ri].x0 + e[ri].x1) / 2)
      cy[0] = M + 10 - e[0].y0
      cy[1] = cy[0] + e[0].y1 + gap - e[1].y0
      H = cy[1] + e[1].y1 + M + 6
    }
    var dur = animate ? 900 : 0
    svg.transition().duration(dur).at({height: Math.round(H)})
    svg.select('rect.paper').at({width: W}).transition().duration(dur).at({height: H})
    gRose.transition().duration(dur).attr('transform', ri => 'translate(' + cx[ri] + ',' + cy[ri] + ')')
    // stacked on phones: the dashed line stops above rose 2's caption instead of running through it
    var ly2 = small ? cy[1] + lay[1].cap.y - 36 : cy[1]
    svg.select('line.ng-link').transition().duration(dur).at({x1: cx[0], y1: cy[0], x2: cx[1], y2: ly2})

    gRose.each(function(ri){
      var g = d3.select(this), l = lay[ri], R = l.R, rad = l.rad
      var flat = []
      R.decs.forEach(d => {
        var order = CLASSES.filter(c => c.key != 'unk').slice().sort((a, b) => d.n[b.key] - d.n[a.key])
        order.concat([byKey.unk]).forEach((c, z) => flat.push({id: d.i + '-' + c.key, d: d, c: c, n: d.n[c.key], z: z}))
      })
      var p = g.select('g.wedges').selectAll('path').data(flat, f => f.id)
      p = p.enter().append('path')
        .attr('class', f => 'w ' + f.c.key)
        .each(function(f){ this._r = rad(f.n) })
        .merge(p)
      p.sort((a, b) => (a.c.key == 'unk') - (b.c.key == 'unk') || (a.d.i - b.d.i) || (a.z - b.z))
        .st({fill: f => f.c.color})
        .transition().duration(dur)
        .attrTween('d', function(f){
          var a0 = A0 + f.d.i * STEP, a1 = a0 + STEP
          var ir = d3.interpolate(this._r || 0, rad(f.n))
          this._r = rad(f.n)
          return t => arc({startAngle: a0, endAngle: a1, outerRadius: ir(t)}) || ''
        })

      var ring = g.select('g.ring').selectAll('circle').data([0])
      ring.enter().append('circle').merge(ring).transition().duration(dur).at({r: l.rr})
      var ringT = g.select('g.ring').selectAll('text').data(l.ring ? [l.ring] : [])
      ringT.exit().remove()
      ringT.enter().append('text').attr('class', 'ringt').merge(ringT).text(f => f.text).at({x: 0, y: f => f.y, 'text-anchor': 'middle'})

      var lt = g.select('g.labels').selectAll('text').data(l.labels, f => f.i)
      lt.exit().remove()
      lt.enter().append('text').attr('class', 'labt').at({x: f => f.x, y: f => f.y}).merge(lt)
        .text(f => f.text).transition().duration(dur).at({x: f => f.x, y: f => f.y})

      var cap = g.select('g.cap').html('')
      cap.append('text').attr('class', 'capnum').at({x: 0, y: l.cap.y - 17, 'text-anchor': 'middle'}).text(l.cap.t1)
      cap.append('text').attr('class', 'capsub').at({x: 0, y: l.cap.y, 'text-anchor': 'middle'}).text(l.cap.t2)

      var hits = g.select('g.hits').selectAll('path').data(R.decs, d => d.i)
      hits.enter().append('path').merge(hits)
        .attr('d', d => arc({startAngle: A0 + d.i * STEP, endAngle: A0 + (d.i + 1) * STEP, outerRadius: Math.max(l.sectR[d.i] + 4, 14)}))
        .on('mouseover', function(d){
          g.selectAll('g.wedges path').classed('dim', f => f.d.i != d.i)
          var rows = CLASSES.filter(c => d.n[c.key]).map(c => '<div class="ng-row"><i class="sw ' + c.key + '"></i>' + c.label + ' <b>' + d.n[c.key] + '</b></div>').join('')
          var sample = []
          CLASSES.forEach(c => d.ids[c.key].forEach(id => sample.push(id)))
          sample.sort((a, b) => ((works[b].shows || []).length - (works[a].shows || []).length))
          var list = sample.slice(0, 5).map(id => '<div class="ng-w">' + esc(works[id].title) + ' <span>' + esc(works[id].year_made) + '</span></div>').join('')
          showTT('<div class="ng-h">Made ' + esc(decLabel(d.i)) + '</div><div class="ng-sub">shown ' + R.y0 + '–' + R.y1 + ' · ' + d.tot + ' works</div>' +
            (d.tot ? rows + '<div class="ng-list">' + list + '</div>' : ''))
        })
        .on('mousemove', function(){
          var ev = d3.event, w = tt.node().offsetWidth
          var x = ev.pageX + 14
          if (x + w > window.innerWidth + window.pageXOffset - 8) x = ev.pageX - w - 14
          tt.st({left: Math.max(4, x), top: ev.pageY + 12})
        })
        .on('mouseout', function(){ g.selectAll('g.wedges path').classed('dim', false); hideTT() })
    })

    // pivot label on the dashed line, in the gap between the roses
    var piv = svg.select('g.ng-pivot').html('')
    var gy = small ? (cy[0] + e[0].y1 + ly2) / 2 : cy[0]
    var gx = small ? cx[0] + (cx[1] - cx[0]) * (gy - cy[0]) / (ly2 - cy[0]) + 7 : cx[1] + e[1].x1 + gap / 2
    if (small) piv.append('text').at({x: gx, y: gy + 4}).text('Elastic Mind, 2008')
    else {
      piv.append('text').at({x: gx, y: gy - 7, 'text-anchor': 'middle'}).text('Elastic Mind')
      piv.append('text').at({x: gx, y: gy + 15, 'text-anchor': 'middle'}).text('2008')
    }
    piv.raise()
  }
  function drawKey(){
    key.html('')
    var it = key.appendMany('div.ng-k', CLASSES)
    it.append('svg').at({width: 30, height: 18}).append('path')
      .attr('class', c => 'w ' + c.key)
      .st({fill: c => c.color})
      .attr('d', d3.arc().innerRadius(0).outerRadius(26).startAngle(.35).endAngle(1.05)())
      .attr('transform', 'translate(2,22)')
    it.append('span').html(c => '<b>' + c.label + '</b>' + (c.sub ? ' <em>' + c.sub + '</em>' : ''))
    key.append('div.ng-k.ng-note').text('Wedge = decade the work was made · area from the centre = works')
  }

  function go(){
    build()
    drawKey()
    render(false)
    var lastW = window.innerWidth
    d3.select(window).on('resize.ng', () => {
      if (Math.abs(window.innerWidth - lastW) < 20) return
      lastW = window.innerWidth
      render('resize')
    })
  }
  var fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('11px "IM Fell English SC"'), document.fonts.load('italic 11px "IM Fell English"')]).catch(() => 0) : Promise.resolve()
  Promise.all([fetch(window.__nightingaleMed).then(r => r.ok ? r.json() : {}).catch(() => ({})), fontsReady]).then(res => {
    var m = res[0]
    Object.keys(m || {}).forEach(id => { var v = m[id]; medOf[id] = Array.isArray(v) ? v[0] : v })
    go()
  })
}
