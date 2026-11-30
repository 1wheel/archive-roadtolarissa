// style-minard: after Minard's 1869 map of the Russian campaign. The tan band is the Design and the
// Elastic Mind (2008) cohort still on the march: its width at each show is how many of the 2008
// objects appear at that show or a later one. It loses the loans when they go home, then thins
// show by show; the black strand is the part that reaches Full Disclosure (2026). Below, in place
// of Minard's thermometer, the median age of the cohort objects on view at each stop.
// Wide screens run time left to right; phones run it down the page.
window.views = window.views || {}
window.views['style-minard'] = function(sel, data){
  var EM = '58', FD = '5926'
  var shows = data.shows || [], works = data.works || {}
  var showById = {}
  shows.forEach(s => showById[s.id] = s)
  if (!showById[EM]) return

  function when(s){
    var m = String(s.start || '').match(/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/)
    if (m) return new Date(+m[1], m[2] ? m[2] - 1 : 6, m[3] ? +m[3] : (m[2] ? 15 : 1))
    return s.year ? new Date(s.year, 6, 1) : null
  }
  function ends(s, next){
    var m = String(s.end || '').match(/^(\d{4})-(\d\d)-(\d\d)/)
    var e = m ? new Date(+m[1], m[2] - 1, +m[3]) : d3.timeMonth.offset(when(s), 3)
    return next && e > next ? next : e
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function short(t){ t = String(t || '').split(/:| — /)[0].trim(); return t.length > 28 ? t.slice(0, 26) + '…' : t }
  function workShort(t){ t = String(t || '').split(/ from the | \(|:/)[0].trim(); return t.length > 30 ? t.slice(0, 28) + '…' : t }
  var fmt = d3.timeFormat('%b %Y'), fmtShort = d3.timeFormat('%b ’%y')

  var t0 = when(showById[EM])
  var cohort = (showById[EM].work_ids || []).filter(id => works[id])
  var byShow = {}
  cohort.forEach(id => (works[id].shows || []).forEach(sid => {
    var s = showById[sid]
    if (s && when(s) && when(s) >= t0) (byShow[sid] = byShow[sid] || []).push(id)
  }))
  var stops = Object.keys(byShow).map(sid => ({show: showById[sid], date: when(showById[sid]), works: byShow[sid]}))
    .sort((a, b) => a.date - b.date || (a.show.id == EM ? -1 : 1))
  if (!stops.length) return
  var last = {}
  stops.forEach((d, i) => d.works.forEach(id => last[id] = i))
  var fdStop = stops.find(d => d.show.id == FD)
  var fdWorks = fdStop ? fdStop.works : []
  var fdSet = {}
  fdWorks.forEach(id => fdSet[id] = 1)
  stops.forEach((d, i) => {
    d.S = cohort.filter(id => last[id] >= i).length
    d.lost = cohort.filter(id => last[id] == i)
    d.end = ends(d.show, stops[i + 1] && stops[i + 1].date)
    var ages = d.works.map(id => +works[id].year_made).filter(y => y > 1800).map(y => d.date.getFullYear() - y)
    d.age = ages.length >= 3 ? d3.median(ages) : null
  })
  var nFD = fdWorks.length
  var emStop = stops[0]
  var loans = emStop.lost.filter(id => !works[id].year_acquired && !works[id].date_acquired).length, keptUnseen = emStop.lost.length - loans
  var ageStops = stops.filter(d => d.age != null)
  var tEnd = stops[stops.length - 1].end

  sel.html('').classed('mn-view', true)
  sel.append('h3').text('Figurative map of the successive losses in objects of Design and the Elastic Mind, 2008–2026')
  sel.append('div.mn-credit').text('after Charles Joseph Minard, Carte figurative des pertes successives en hommes de l’Armée française dans la campagne de Russie 1812–1813, 1869')
  var chart = sel.append('div.chart')

  var tt = d3.select('body').selectAll('.mn-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip mn-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, w = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + w > window.innerWidth + window.pageXOffset - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }
  function list(ids){
    return ids.map(id => '<div class="mn-w' + (fdSet[id] ? ' fd' : '') + '">' + esc(works[id].title) + '</div>').join('')
  }

  function draw(){
    var W = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    var vert = W < 640
    chart.html('')
    var svg = chart.append('svg').at({width: W, height: 100})
    var k, base, T, P, H, A, AP, ageTop

    // P(date, o): the point on the route at date, o px off the baseline (the black edge)
    if (!vert){
      k = Math.min(0.62, Math.max(0.35, W / 1600))
      base = 30 + cohort.length * k
      T = d3.scaleTime().domain([new Date(2007, 10, 1), tEnd]).range([58, W - 190])
      P = (t, o) => [T(t), base - o]
    } else {
      k = Math.min(0.24, (W - 140) / 2 / cohort.length)
      base = Math.min(120, W * 0.31)
      T = d3.scaleTime().domain([new Date(2007, 11, 1), tEnd]).range([44, 44 + 19.5 * 46])
      P = (t, o) => [base + o, T(t)]
    }

    // the band: hold each stop's width while the show is up, then taper to the next stop
    var edge = []
    stops.forEach(d => { edge.push([d.date, d.S]); edge.push([d.end, d.S]) })
    function poly(get){
      var a = edge.map(e => P(e[0], get(e) * k)), b = edge.map(e => P(e[0], 0)).reverse()
      return 'M' + a.concat(b).join('L') + 'Z'
    }
    var rules = svg.append('g.rules')
    var bg = svg.append('g.band')
    bg.append('path.tan').at({d: poly(e => e[1])})
    if (nFD) bg.append('path.ink').at({d: poly(() => nFD)})
    var ticks = svg.append('g.wticks')
    var labels = svg.append('g.towns'), counts = svg.append('g.counts')

    // town labels: positions are frozen, then measured, then collisions resolved
    var towns = stops.map(d => ({d: d, text: short(d.show.title)}))
    var tl = labels.appendMany('text', towns).text(t => t.text)
      .classed('em', t => t.d.show.id == EM || t.d.show.id == FD)
    tl.each(function(t){ t.w = this.getComputedTextLength() })
    var ageMax = Math.max(25, Math.ceil((d3.max(ageStops, d => d.age) || 0) / 5) * 5)

    if (!vert){
      // like Minard's towns, names (with the count still marching) sit above the route; the first
      // stop is written on top of its column, the rest stack in rows with thin leaders down to the band
      tl.append('tspan.n').text(t => ' ' + t.d.S)
      tl.each(function(t){ t.w = this.getComputedTextLength() })
      var restTop = base - d3.max(stops.slice(1), d => d.S) * k
      var rowEnd = []
      towns.forEach((t, i) => {
        t.x = T(t.d.date)
        if (!i){ t.y = base - t.d.S * k - 7; return }
        var r = 0
        while (rowEnd[r] != null && rowEnd[r] + 8 > t.x) r++
        rowEnd[r] = t.x + t.w
        t.r = r
        t.y = restTop - 9 - r * 14
      })
      tl.at({x: t => t.x, y: t => t.y})
      labels.insert('g', 'text').appendMany('line', towns.slice(1))
        .at({x1: t => t.x, x2: t => t.x, y1: t => base - t.d.S * k, y2: t => t.y + 3})

      ageTop = base + 34
      var ageH = 130
      A = d3.scaleLinear().domain([0, ageMax]).range([ageTop, ageTop + ageH])
      AP = (t, a) => [T(t), A(a)]
      H = ageTop + ageH + 34
    } else {
      towns.forEach(t => { t.y0 = T(t.d.date) + 4; t.x = base + t.d.S * k + 7 })
      var prev = -99
      towns.forEach(t => { t.y = Math.max(t.y0, prev + 13); prev = t.y })
      tl.at({x: t => t.x, y: t => t.y})
      tl.filter((t, i) => i).append('tspan.n').text(t => '  ' + t.d.S)
      counts.append('text').text(emStop.S).at({x: base + emStop.S * k, y: T(emStop.date) - 4, textAnchor: 'end'})
      labels.insert('g', 'text').appendMany('line', towns.filter(t => t.y - t.y0 > 2))
        .at({x1: t => t.x - 6, x2: t => t.x - 2, y1: t => t.y0 - 4, y2: t => t.y - 4})
      ageTop = base - 10
      A = d3.scaleLinear().domain([0, ageMax]).range([ageTop, 34])
      AP = (t, a) => [A(a), T(t)]
      H = T(tEnd) + 20
    }

    // the first river crossing: the loans go home
    if (emStop.lost.length){
      var la = svg.append('g.loss')
      var lp = vert ? [base + cohort.length * k + 7, T(emStop.date) + 17] : [T(emStop.end) + 8, base - cohort.length * k + 10]
      la.append('text').at({x: lp[0], y: lp[1]}).text('−' + loans + ' loans went home')
      if (keptUnseen) la.append('text').at({x: lp[0], y: lp[1] + 12}).text('−' + keptUnseen + ' acquisitions never shown again')
    }

    // thermometer
    var tg = svg.append('g.temp')
    var aTicks = d3.range(0, ageMax + 1, 5)
    tg.appendMany('line.grid', aTicks).at(vert
      ? {x1: A, x2: A, y1: T.range()[0] - 6, y2: T(tEnd)}
      : {x1: T.range()[0], x2: T.range()[1], y1: A, y2: A})
    tg.appendMany('text.ytick', aTicks).text(d => d ? d + (vert ? '' : ' yrs') : '0').at(vert
      ? {x: A, y: T.range()[0] - 10, textAnchor: 'middle'}
      : {x: T.range()[0] - 8, y: d => A(d) + 3.5, textAnchor: 'end'})
    tg.append('text.ytitle').text(vert ? 'median age, yrs' : 'median age of the 2008 objects on view').at(vert
      ? {x: A(0), y: T.range()[0] - 24, textAnchor: 'end'}
      : {x: T.range()[0] - 8 - 30, y: ageTop - 12})

    rules.appendMany('line', ageStops).at(vert
      ? {x1: d => A(d.age), x2: base, y1: d => T(d.date), y2: d => T(d.date)}
      : {x1: d => T(d.date), x2: d => T(d.date), y1: base, y2: d => A(d.age)})
    tg.append('path').at({d: d3.line()(ageStops.map(d => AP(d.date, d.age)))})
    var pts = tg.appendMany('g.pt', ageStops).translate(d => AP(d.date, d.age))
    pts.append('circle').at({r: 2.2})
    // Minard writes each reading beside its point ("−26° le 7 X.bre"). Try spots around the point and
    // keep the first that clears the line, the rules and the labels already placed.
    var segs = []
    ageStops.forEach((d, i) => {
      if (i) segs.push([AP(ageStops[i - 1].date, ageStops[i - 1].age), AP(d.date, d.age)])
      segs.push(vert ? [[A(d.age), T(d.date)], [base, T(d.date)]] : [[T(d.date), base], [T(d.date), A(d.age)]])
    })
    var boxes = []
    tg.selectAll('text.ytick').each(function(){ var b = this.getBBox(); boxes.push([b.x, b.y, b.x + b.width, b.y + b.height]) })
    function clear(b){
      if (boxes.some(o => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3])) return false
      return !segs.some(sg => {
        var n = Math.ceil(Math.hypot(sg[1][0] - sg[0][0], sg[1][1] - sg[0][1]) / 2)
        for (var j = 0; j <= n; j++){
          var x = sg[0][0] + (sg[1][0] - sg[0][0]) * j / n, y = sg[0][1] + (sg[1][1] - sg[0][1]) * j / n
          if (x > b[0] && x < b[2] && y > b[1] && y < b[3]) return true
        }
      })
    }
    var spots = vert
      ? [[-6, 3.5, 'end'], [6, 3.5, 'start'], [-6, -6, 'end'], [-6, 13, 'end']]
      : [[-5, 14, 'end'], [5, -6, 'start'], [-5, -6, 'end'], [5, 14, 'start'], [0, 15, 'middle'], [0, -7, 'middle']]
    pts.append('text').each(function(d){
      var s = d3.select(this), v = String(Math.round(d.age * 10) / 10), p = AP(d.date, d.age), fit
      ;(vert ? [0] : [1, 0]).some(withDate => spots.some(sp => {
        s.text(null)
        if (vert) s.text(v)
        else { s.append('tspan.v').text(v + ' yrs'); if (withDate) s.append('tspan.dt').text(' ' + fmtShort(d.date)) }
        s.at({x: sp[0], y: sp[1], textAnchor: sp[2]})
        var b = this.getBBox(), bb = [p[0] + b.x - 1, p[1] + b.y, p[0] + b.x + b.width + 1, p[1] + b.y + b.height]
        if (clear(bb)){ fit = bb; return true }
      }))
      if (fit) boxes.push(fit)
    })

    // years
    var yrs = d3.range(2008, tEnd.getFullYear() + 1, 2)
    var xg = svg.append('g.xaxis')
    if (vert){
      xg.appendMany('text', yrs).text(d => '’' + String(d).slice(2)).at({x: 0, y: d => T(new Date(d, 0, 1)) + 3.5})
    } else {
      xg.appendMany('text', yrs).text(d => d).at({x: d => T(new Date(d, 0, 1)), y: H - 12, textAnchor: 'middle'})
    }

    // the survivors, named at the end of the march
    if (nFD){
      var names = svg.append('g.names')
      var nm = fdWorks.map(id => ({id: id, text: workShort(works[id].title)})).sort((a, b) => d3.ascending(a.text.toLowerCase(), b.text.toLowerCase()))
      var nx, ny
      if (!vert){ nx = T(tEnd) + 12; ny = base + 30 }
      else { nx = base; ny = H + 22 }
      names.append('text.hd').text(nFD + ' reach Full Disclosure').at({x: nx, y: ny - 17})
      var rows = names.appendMany('text.nm', nm).text(d => d.text).at({x: nx, y: (d, i) => ny + i * 13})
      if (vert) H = ny + nm.length * 13
      rows.on('mouseover', d => {
        rows.classed('on', e => e == d)
        tl.classed('hit', t => t.d.works.indexOf(d.id) > -1)
        ticks.selectAll('*').remove()
        ticks.appendMany('circle', stops.filter(s => s.works.indexOf(d.id) > -1))
          .at({r: 3, cx: s => P(s.date, nFD * k / 2)[0], cy: s => P(s.date, nFD * k / 2)[1]})
      }).on('mouseout', () => { rows.classed('on', 0); tl.classed('hit', 0); ticks.selectAll('*').remove() })
    }

    // hover a stop
    svg.append('g.hit').appendMany('rect', stops).each(function(d, i){
      var p0 = P(d.date, 0), p1 = P(stops[i + 1] ? stops[i + 1].date : tEnd, 0), wide = cohort.length * k + 10
      d3.select(this).at(vert
        ? {x: base - 4, y: p0[1] - 2, width: wide, height: Math.max(6, p1[1] - p0[1])}
        : {x: p0[0] - 2, y: base - wide, width: Math.max(6, p1[0] - p0[0]), height: wide + 6})
    }).at({fill: 'rgba(0,0,0,0)'})
      .on('mousemove', d => {
        tl.classed('hit', t => t.d == d)
        showTT('<b>' + esc(d.show.title) + '</b><div class="mn-sub">' + fmt(d.date) + ' · ' + d.works.length +
          ' of the 2008 objects on view' + (d.show.list_complete || d.show.id == EM ? '' : ' (partial list)') +
          ' · ' + d.S + ' still marching</div>' + (d.show.id == EM ? '' : list(d.works)) +
          (d.lost.length && d.show.id != EM && d.show.id != FD ? '<div class="mn-sub mn-last">last seen here: ' + d.lost.length + '</div>' : ''))
      })
      .on('mouseout', () => { tl.classed('hit', 0); hideTT() })

    svg.at({height: H})
  }

  draw()
  var rt, lw = sel.node().getBoundingClientRect().width
  window.addEventListener('resize', () => {
    clearTimeout(rt)
    rt = setTimeout(() => { var w = sel.node().getBoundingClientRect().width; if (w != lw){ lw = w; draw() } }, 150)
  })
}
