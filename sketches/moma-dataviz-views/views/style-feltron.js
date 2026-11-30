// style-feltron: after Nicholas Felton's 2010 Annual Report, the biography of his late father
// rebuilt decade by decade from calendars and slides. Here: Paola Antonelli's data-vis shows,
// 2001-2026, rebuilt from MoMA's records — a week calendar, three decade spreads, and the thread
// of works Design and the Elastic Mind (2008) brought in that keep coming back, into Full Disclosure.
window.views = window.views || {}
window.views['style-feltron'] = function(sel, data){
  var S = data.shows || [], W = data.works || {}, A = data.artists || {}
  var EM = '58', FD = '5926', Y0 = 2001, Y1 = 2026
  var showById = {}
  S.forEach(s => showById[s.id] = s)

  function parseD(t){
    var m = String(t || '').match(/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/)
    if (!m) return null
    return {d: new Date(Date.UTC(+m[1], m[2] ? m[2] - 1 : 6, m[3] ? +m[3] : 1)), full: !!m[3]}
  }
  var DAY = 864e5
  var ant = S.filter(s => (s.curators || []).some(c => /Antonelli/.test(c)) && s.fit != 'out' && s.year >= Y0 && s.year <= Y1)
    .map(s => {
      var a = parseD(s.start) || parseD(String(s.year)), b = parseD(s.end), est = false
      var t0 = a.d.getTime(), t1
      if (b && b.full && b.d.getTime() >= t0) t1 = b.d.getTime()
      else { t1 = t0 + 180 * DAY; est = true }
      return {s: s, id: s.id, t0: t0, t1: t1, est: est, works: (s.work_ids || []).filter(id => W[id])}
    })
    .sort((a, b) => a.t0 - b.t0)
  if (!ant.length) return
  var antById = {}
  ant.forEach(o => antById[o.id] = o)

  var ERAS = [{k: '2000s', y0: 2001, y1: 2009}, {k: '2010s', y0: 2010, y1: 2019}, {k: '2020s', y0: 2020, y1: 2026}]
  function eraOf(y){ return ERAS.filter(e => y >= e.y0 && y <= e.y1)[0] }

  // debut: first Antonelli show listing the work; every later listing is a re-showing
  var debut = {}, reshow = []
  ant.forEach(o => o.works.forEach(id => {
    if (!debut[id]) debut[id] = o
    else reshow.push({id: id, from: debut[id], to: o})
  }))

  function role(k){
    var r = A[k] && A[k].role_guess
    return r == 'journalist-newsroom' ? 'newsroom' : r == 'academic-lab' || r == 'scientist' ? 'lab' : r || 'unknown'
  }
  var ROLES = [['designer', 'Designers'], ['studio', 'Studios'], ['lab', 'Labs'], ['company', 'Companies'], ['newsroom', 'Newsrooms'], ['artist', 'Artists']]
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function short(t, n){ t = String(t || '').split(/: | \(/)[0]; return t.length > n ? t.slice(0, Math.max(1, n - 1)) + '…' : t }
  function maker(w){
    var a = (w.artists || []).map(k => A[k] && A[k].name).filter(Boolean)
    return a.length ? a[0] + (a.length > 1 ? ' +' + (a.length - 1) : '') : (w.artist_display || '')
  }
  var fmt = d3.format(',')
  function isAcc(id){ return id == EM || id == FD }
  function timesShown(id){ return ant.filter(o => o.works.indexOf(id) > -1) }

  // tooltip
  var tt = d3.select('body').selectAll('.flt-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip flt-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, w = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + w > window.scrollX + window.innerWidth - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 16})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }
  function hover(s, f){ s.on('mousemove', function(d){ showTT(f(d)) }).on('mouseleave', hideTT) }
  function showLine(o){ return '<br><span class="m">' + o.s.year + '</span> ' + esc(o.s.title) }

  sel.html('').classed('flt', true)
  var lastW = 0
  function render(){
    sel.html('')
    var W0 = lastW = sel.node().offsetWidth
    var narrow = W0 < 620

    // ---- cover
    var head = sel.append('div.flt-head')
    head.append('div.flt-name').text('Paola Antonelli')
    var hr = head.append('div.flt-hr')
    hr.append('span').text('Data-vis shows at MoMA')
    hr.append('b').text(Y0 + '–' + Y1)
    head.append('div.flt-credit').text('after Nicholas Felton, The 2010 Feltron Annual Report, 2011')

    var allWorks = d3.set([].concat.apply([], ant.map(o => o.works))).values()
    var makers = d3.set([].concat.apply([], allWorks.map(id => W[id].artists || []))).values()
    var days = 0
    for (var t = Date.UTC(Y0, 0, 1); t < Date.UTC(Y1 + 1, 0, 1); t += DAY) if (ant.some(o => t >= o.t0 && t <= o.t1)) days++
    var fromEM = reshow.filter(r => r.from.id == EM).length
    var cover = [
      {k: 'Shows', v: ant.length},
      {k: 'Days a show was open', v: fmt(days)},
      {k: 'Works listed', v: fmt(allWorks.length)},
      {k: 'Makers', v: fmt(makers.length)},
      {k: 'Re-showings', v: fmt(reshow.length)},
      {k: 'of them from Elastic Mind', v: fmt(fromEM), acc: 1}
    ]
    var cv = sel.append('div.flt-cover').appendMany('div.flt-stat', cover).classed('acc', d => d.acc)
    cv.append('div.flt-v').text(d => d.v)
    cv.append('div.flt-k').text(d => d.k)

    // ---- calendar: one cell per week, one row per year
    var cal = section(sel, 'Calendar', 'each week a show was open')
    var cw0 = cal.node().offsetWidth
    var labX = 30, cw = Math.max(5, Math.min(12, Math.floor((cw0 - labX - (narrow ? 0 : 300)) / 53)))
    var gridW = 53 * cw, txtX = labX + gridW + 10, txtW = cw0 - txtX
    var years = d3.range(Y0, Y1 + 1)
    var csvg = cal.append('svg').at({width: cw0, height: 14 + years.length * cw})
    csvg.appendMany('text.flt-tick', 'JFMAMJJASOND'.split('')).at({x: (d, i) => labX + (i * 52 / 12 + .5) * cw, y: 9}).text(d => d)
    var yr = csvg.appendMany('g', years).translate((d, i) => [0, 14 + i * cw])
    yr.append('text.flt-tick').at({x: labX - 6, y: cw - 1, textAnchor: 'end'}).text(d => d % 5 == 0 || d == Y0 || cw >= 10 ? d : '')
    var cells = []
    years.forEach((y, yi) => d3.range(53).forEach(k => {
      var t = Date.UTC(y, 0, 1) + (7 * k + 3) * DAY
      if (new Date(t).getUTCFullYear() != y) return
      var open = ant.filter(o => t >= o.t0 && t <= o.t1)
      cells.push({y: y, yi: yi, k: k, t: t, open: open})
    }))
    var cell = csvg.appendMany('rect.flt-cell', cells).at({
      x: d => labX + d.k * cw, y: d => 14 + d.yi * cw, width: cw - 1, height: cw - 1,
      class: d => 'flt-cell ' + (!d.open.length ? 'c0' : d.open.some(o => isAcc(o.id)) ? 'cacc' : d.open.some(o => o.s.fit == 'core') ? 'ccore' : 'cbord'),
      fillOpacity: d => d.open.length && d.open.every(o => o.est) ? .45 : 1
    })
    hover(cell.filter(d => d.open.length), d => '<b>' + d3.utcFormat('%b %-d, %Y')(new Date(d.t)) + '</b>' + d.open.map(o => showLine(o) + (o.est ? ' <span class="m">(end date unknown)</span>' : '')).join(''))
    if (txtW > 90){
      var per = Math.floor(txtW / 5.9)
      yr.each(function(y){
        var opened = ant.filter(o => new Date(o.t0).getUTCFullYear() == y)
        if (!opened.length) return
        var tx = d3.select(this).append('text.flt-cal-t').at({x: txtX, y: cw - 1.5})
        var used = 0
        opened.forEach((o, i) => {
          var room = per - used - (i ? 3 : 0)
          if (room < 6) return
          var s = short(o.s.title, Math.min(room, 34))
          tx.append('tspan').text((i ? ' / ' : '') + s).classed('acc-t', isAcc(o.id)).classed('core-t', o.s.fit == 'core')
          used += s.length + (i ? 3 : 0)
        })
      })
    }
    cal.append('div.flt-key').html('<span><i class="cacc"></i>Elastic Mind, Full Disclosure</span> <span><i class="ccore"></i>core data-vis show</span> <span><i class="cbord"></i>borderline</span> <span><i class="cest"></i>end date unknown</span>')

    // ---- decade spreads
    var eras = ERAS.map(e => {
      var shows = ant.filter(o => o.s.year >= e.y0 && o.s.year <= e.y1)
      var ws = d3.set([].concat.apply([], shows.map(o => o.works))).values()
      var mk = d3.set([].concat.apply([], ws.map(id => W[id].artists || []))).values()
      var isNew = id => eraOf(debut[id].s.year) == e
      var ret = ws.filter(id => !isNew(id))
      var ages = [].concat.apply([], shows.map(o => o.works.filter(id => W[id].year_made).map(id => o.s.year - W[id].year_made)))
      var rc = {}
      mk.forEach(k => rc[role(k)] = (rc[role(k)] || 0) + 1)
      var cnt = {}
      shows.forEach(o => o.works.forEach(id => cnt[id] = (cnt[id] || 0) + 1))
      var top = ws.filter(id => cnt[id] > 1 || !isNew(id))
        .sort((a, b) => timesShown(b).length - timesShown(a).length || cnt[b] - cnt[a] || (W[a].year_made || 9999) - (W[b].year_made || 9999))
        .slice(0, 4)
      return {e: e, shows: shows, ws: ws, mk: mk, newN: ws.length - ret.length, retEM: ret.filter(id => debut[id].id == EM).length, retO: ret.filter(id => debut[id].id != EM).length,
        age: ages.length ? Math.round(d3.median(ages)) : null, rc: rc, top: top, cnt: cnt}
    })
    var sp = sel.append('div.flt-spreads')
    var spread = sp.appendMany('div.flt-spread', eras)
    var sh = spread.append('div.flt-era')
    sh.append('span.flt-era-n').text(d => d.e.k)
    sh.append('span.flt-era-y').text(d => d.e.y0 + '–' + d.e.y1)
    var mx = {shows: d3.max(eras, d => d.shows.length), ws: d3.max(eras, d => d.ws.length), mk: d3.max(eras, d => d.mk.length), age: d3.max(eras, d => d.age) || 1}
    var stats = spread.append('div.flt-grid').appendMany('div.flt-cellstat', d => [
      {k: 'Shows', v: d.shows.length, f: d.shows.length / mx.shows},
      {k: 'Works', v: d.ws.length, f: d.ws.length / mx.ws},
      {k: 'Makers', v: d.mk.length, f: d.mk.length / mx.mk},
      {k: 'Median age of a work when shown', v: d.age != null ? d.age + ' yrs' : '—', f: d.age != null ? d.age / mx.age : null, acc: 1}
    ])
    stats.classed('acc', d => d.acc)
    stats.append('div.flt-v2').text(d => d.v)
    stats.append('div.flt-k').text(d => d.k)
    stats.filter(d => d.f != null).append('div.flt-mini').append('i').st({width: d => Math.max(2, 100 * d.f) + '%'})

    // new vs returning
    var nb = spread.append('div.flt-bar')
    nb.append('div.flt-k').text('Works, by where they first appeared')
    var nrow = nb.append('div.flt-stack')
    nrow.appendMany('i', d => [
      {c: 'ink', n: d.newN, l: 'new this decade', d: d},
      {c: 'acc', n: d.retEM, l: 'back from Elastic Mind', d: d},
      {c: 'mid', n: d.retO, l: 'back from another earlier show', d: d}
    ].filter(p => p.n))
      .at({class: p => p.c}).st({flexGrow: p => p.n})
      .call(hover, p => '<b>' + p.d.e.k + '</b><br>' + p.n + ' of ' + p.d.ws.length + ' works ' + p.l)
    nb.append('div.flt-stack-l').html(d => '<span>' + d.newN + ' new</span>' + (d.retEM ? '<span class="acc-t">' + d.retEM + ' Elastic Mind</span>' : '') + (d.retO ? '<span class="mid-t">' + d.retO + ' earlier</span>' : ''))

    // makers by role
    var rb = spread.append('div.flt-bar')
    rb.append('div.flt-k').text('Makers, by kind')
    rb.append('div.flt-roles').appendMany('div.flt-role', d => ROLES.map(r => ({r: r, n: d.rc[r[0]] || 0, tot: d.mk.length})))
      .call(hover, p => '<b>' + p.r[1] + '</b><br>' + p.n + ' of ' + p.tot + ' makers')
      .html(p => '<span>' + p.r[1] + '</span><i style="width:' + (p.tot ? Math.max(p.n ? 1 : 0, 100 * p.n / p.tot) : 0) + '%"></i><b class="' + (p.r[0] == 'newsroom' && p.n ? 'acc-t' : '') + '">' + p.n + '</b>')
      .classed('nr', p => p.r[0] == 'newsroom')

    // returning works
    var tb = spread.append('div.flt-bar')
    tb.append('div.flt-k').text('Most-shown works')
    var li = tb.append('ol.flt-list').appendMany('li', d => d.top.map(id => ({id: id, w: W[id], n: timesShown(id), c: d.cnt[id]})))
    li.append('span.flt-li-n').text(p => p.n.length).classed('acc-t', p => debut[p.id].id == EM)
    var lt = li.append('span.flt-li-t')
    lt.append('b').text(p => short(p.w.title, 30))
    lt.append('span').text(p => short(maker(p.w), 26) + (p.w.year_made ? ', ' + p.w.year_made : ''))
    hover(li, p => '<b>' + esc(p.w.title) + '</b><br>' + esc(p.w.artist_display) + p.n.map(showLine).join(''))

    // ---- where re-showings come from
    var src = section(sel, 'Re-showings', 'by the Antonelli show that first listed the work')
    var bySrc = d3.nest().key(r => r.from.id).entries(reshow)
      .map(g => ({o: antById[g.key], n: g.values.length, e: ERAS.map(e => g.values.filter(r => eraOf(r.to.s.year) == e).length), works: d3.set(g.values.map(r => r.id)).size()}))
      .sort((a, b) => b.n - a.n).slice(0, 8)
    var smax = d3.max(bySrc, d => d.n) || 1
    var srow = src.append('div.flt-src').appendMany('div.flt-src-r', bySrc).classed('acc', d => d.o.id == EM)
    srow.append('span.flt-src-y').text(d => d.o.s.year)
    srow.append('span.flt-src-t').text(d => short(d.o.s.title, narrow ? 44 : 40))
    var sbar = srow.append('span.flt-src-b')
    sbar.appendMany('i', d => d.e.map((n, i) => ({n: n, i: i, d: d})).filter(p => p.n))
      .at({class: p => 'e' + p.i}).st({width: p => (100 * p.n / smax) + '%'})
    srow.append('span.flt-src-n').text(d => d.n)
    hover(srow, d => '<b>' + esc(d.o.s.title) + '</b>, ' + d.o.s.year + '<br>' + d.works + ' of its works came back ' + d.n + ' times' + ERAS.map((e, i) => d.e[i] ? '<br><span class="m">' + e.k + '</span> ' + d.e[i] : '').join(''))
    src.append('div.flt-key').html('re-shown in <span><i class="e0"></i>2000s</span> <span><i class="e1"></i>2010s</span> <span><i class="e2"></i>2020s</span>')

    // ---- Full Disclosure: the works shown before
    var fdo = showById[FD]
    var fdW = ((fdo && fdo.work_ids) || []).filter(id => W[id])
    var back = fdW.map(id => ({id: id, w: W[id], prev: (W[id].shows || []).filter(s => s != FD && showById[s] && showById[s].year <= Y1).map(s => showById[s])}))
      .filter(d => d.prev.length)
      .map(d => { d.prev.sort((a, b) => (a.start || a.year + '') < (b.start || b.year + '') ? -1 : 1); d.first = d.prev[0]; return d })
      .sort((a, b) => (b.first.id == EM) - (a.first.id == EM) || a.first.year - b.first.year || b.prev.length - a.prev.length)
    if (back.length){
      var emBack = back.filter(d => d.first.id == EM)
      var acqY = d3.set(emBack.map(d => d.w.year_acquired).filter(Boolean)).values()
      var fds = section(sel, 'Full Disclosure, 2026', 'its works shown at MoMA before')
      var fcs = fds.append('div.flt-cover.small').appendMany('div.flt-stat', [
        {k: 'Works matched', v: fdW.length},
        {k: 'Shown before', v: back.length},
        {k: 'First shown in Elastic Mind', v: emBack.length, acc: 1},
        {k: acqY.length == 1 ? 'Year all of those were acquired' : 'Years those were acquired', v: acqY.join(', ') || '—', acc: 1}
      ]).classed('acc', d => d.acc)
      fcs.append('div.flt-v').text(d => d.v)
      fcs.append('div.flt-k').text(d => d.k)

      var fw = fds.node().offsetWidth
      var tW = narrow ? 0 : Math.min(300, Math.round(fw * .34)), rh = narrow ? 34 : 22
      var x = d3.scaleLinear().domain([Y0 - .5, Y1 + .5]).range([tW + 6, fw - 10])
      var fsvg = fds.append('svg').at({width: fw, height: 18 + back.length * rh + 6})
      var ticks = narrow ? [2001, 2008, 2015, 2020, 2026] : [2001, 2005, 2008, 2010, 2015, 2020, 2026]
      fsvg.appendMany('text', ticks)
        .at({x: d => x(d), y: 10, textAnchor: 'middle', class: d => 'flt-tick' + (d == 2008 || d == 2026 ? ' acc-t' : '')}).text(d => narrow && d != 2008 && d != 2026 ? "'" + String(d).slice(2) : d)
      ;[2008, 2026].forEach(y => fsvg.append('path.flt-guide').at({d: 'M' + x(y) + ' 14V' + (18 + back.length * rh)}))
      var row = fsvg.appendMany('g.flt-fd-r', back).translate((d, i) => [0, 18 + i * rh])
      row.append('rect').at({x: 0, width: fw, height: rh, fill: 'transparent'})
      row.append('path.flt-rowrule').at({d: 'M0 ' + (rh - .5) + 'H' + fw})
      var cy = narrow ? rh - 10 : rh / 2
      row.append('text').at({x: 0, y: narrow ? 12 : rh / 2 + 4, class: d => 'flt-fd-t' + (d.first.id == EM ? ' acc-t' : '')})
        .text(d => short(d.w.title, narrow ? 46 : Math.floor(tW / 6.4)))
      row.each(function(d){
        var g = d3.select(this)
        var pts = d.prev.concat([fdo]).map(s => ({s: s, x: x(s.year), ant: !!antById[s.id]}))
        // same-year shows sit side by side
        var seen = {}
        pts.forEach(p => { var k = p.s.year; seen[k] = (seen[k] || 0) + 1; p.x += 8 * (seen[k] - 1) })
        g.append('path').at({d: 'M' + d3.min(pts, p => p.x) + ' ' + cy + 'H' + d3.max(pts, p => p.x), class: 'flt-thread' + (d.first.id == EM ? ' acc-s' : '')})
        g.appendMany('circle', pts).at({cx: p => p.x, cy: cy, r: p => isAcc(p.s.id) ? 4.5 : 3.2,
          class: p => (isAcc(p.s.id) ? 'dacc' : p.ant ? 'dink' : 'dopen')})
      })
      hover(row, d => '<b>' + esc(d.w.title) + '</b><br>' + esc(d.w.artist_display) + (d.w.year_made ? ', ' + d.w.year_made : '') + (d.w.year_acquired ? '<br><span class="m">acquired ' + d.w.year_acquired + '</span>' : '') + d.prev.concat([fdo]).map(s => '<br><span class="m">' + s.year + '</span> ' + esc(s.title) + (antById[s.id] ? '' : ' <span class="m">(another curator)</span>')).join(''))
      fds.append('div.flt-key').html('<span><i class="dacc r"></i>Elastic Mind, Full Disclosure</span> <span><i class="dink r"></i>Antonelli show</span> <span><i class="dopen r"></i>another curator</span>')
    }
  }

  function section(parent, title, sub){
    var s = parent.append('div.flt-sec')
    var h = s.append('div.flt-st')
    h.append('b').text(title)
    if (sub) h.append('span').text(sub)
    return s
  }

  render()
  var rt
  d3.select(window).on('resize.feltron', () => {
    clearTimeout(rt)
    rt = setTimeout(() => { if (Math.abs(sel.node().offsetWidth - lastW) > 20) render() }, 200)
  })
}
