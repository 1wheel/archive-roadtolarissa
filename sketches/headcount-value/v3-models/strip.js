// The sticky bar over the chart: the play button, the readout (the S&P 500 median for the year, or the picked
// company or group), the year slider (the S&P 500 median per employee over time, dragged or arrowed to set the year,
// with a picked company's line on the same scale) and, under a rule, the dollar axis.
function makeStrip(sel, model, chart){
  var dispatch = d3.dispatch('year', 'play')
  var fmtN = hv.fmt.n
  var bar = sel.select('.timebar')
  var playB = bar.select('.play')
  var ro = bar.select('.readout'), roBig = ro.select('.ro-big'), ro1 = ro.select('.ro-1'), ro2 = ro.select('.ro-2')
  var svg = bar.select('svg.strip')
  var panel = svg.append('rect').attr('class', 'panel')
  var gTicks = svg.append('g').attr('class', 'yticks')
  var gLines = svg.append('g').attr('class', 'lines')
  var gMarks = svg.append('g').attr('class', 'marks')
  var gCur = svg.append('g').attr('class', 'curyear')
  var axis = sel.select('svg.axisbar')
  var st = null, W = 0, H = 0, x = null, y = null
  var WORD = {rev: 'revenue', prof: 'profit', value: 'market value'}

  function medians(metric, staff){
    return model.years(metric).map(function(yr){
      var a = model.stats(yr, metric, staff).all
      return a ? {year: yr, v: a.med} : null
    }).filter(function(p){ return p && p.v > 0 })
  }

  function render(state){
    st = state
    var D = chart.D()
    bar.classed('years', st.view == 'years')
    drawAxis()
    readout()
    playB.classed('playing', !!st.playing).attr('aria-label', st.playing ? 'Pause' : 'Play the years')
    if (st.view == 'years') return
    W = Math.max(120, Math.round(svg.node().getBoundingClientRect().width))
    H = D.mobile ? 44 : 52
    svg.attr('width', W).attr('height', H)
    var years = model.years(st.metric), sp = medians(st.metric, st.staff)
    var c = st.find && model.index()[st.find]
    var co = c ? c.series[st.metric].filter(function(p){ return p.v > 0 }) : []
    x = d3.scaleLinear().domain([years[0], years[years.length - 1]]).range([D.mobile ? 6 : 8, W - (D.mobile ? 8 : 10)])
    var vals = sp.map(function(p){ return p.v }).concat(co.map(function(p){ return p.v }))
    var lo = d3.min(vals), hi = d3.max(vals)
    if (hi/lo < 2.5){ var m = Math.sqrt(hi*lo); lo = m/1.6; hi = m*1.6 }
    y = d3.scaleLog().domain([lo/1.12, hi*1.12]).range([H - 16, 8])
    panel.attr('x', 0).attr('y', 0).attr('width', W).attr('height', H)

    // decade labels inside the panel's foot, clear of the year box
    var dec = d3.range(Math.ceil(years[0]/10)*10, years[years.length - 1] + 1, 10).filter(function(v){ return !D.mobile || v % 20 == 0 })
    var tl = gTicks.selectAll('text').data(dec.filter(function(v){ return Math.abs(x(v) - x(st.year)) > (D.mobile ? 26 : 30) }), function(v){ return v })
    tl.exit().remove()
    tl.enter().append('text').merge(tl).attr('x', x).attr('y', H - 3).attr('text-anchor', 'middle').text(function(v){ return v })

    // the S&P median: dashed and lighter while it is only the Fortune 500 industrials, dotted over the gap
    var segs = []
    for (var i = 1; i < sp.length; i++){
      var a = sp[i - 1], b = sp[i]
      var kind = b.year - a.year > 5 ? 'gap' : b.year < 1994 ? 'old' : a.year < 1994 ? 'join' : 'new'
      segs.push({k: a.year + '-' + b.year, kind: kind, d: 'M' + x(a.year).toFixed(1) + ',' + y(a.v).toFixed(1) + 'L' + x(b.year).toFixed(1) + ',' + y(b.v).toFixed(1)})
    }
    var sl = gLines.selectAll('path.sp').data(segs, function(s){ return s.k })
    sl.exit().remove()
    sl.enter().append('path').merge(sl).attr('class', function(s){ return 'sp ' + s.kind + (c ? ' under' : '') }).attr('d', function(s){ return s.d })
    var path = ''
    co.forEach(function(p, i){
      var gap = i && (p.year - co[i - 1].year > 5 || years.filter(function(yy){ return yy > co[i - 1].year && yy < p.year }).length)
      path += (i && !gap ? 'L' : 'M') + x(p.year).toFixed(1) + ',' + y(p.v).toFixed(1)
    })
    var cl = gLines.selectAll('path.co').data(co.length ? [path] : [])
    cl.exit().remove()
    cl.enter().append('path').attr('class', 'co').merge(cl).attr('d', function(d){ return d })

    // landmarks: where the series starts, its peak since 1994, and which stretch is industrials only
    var marks = [], money = chart.money
    if (sp.length){
      var first = sp[0], modern = sp.filter(function(p){ return p.year >= 1994 })
      var peak = modern.slice().sort(function(a, b){ return b.v - a.v })[0]
      marks.push({k: 'first', x: x(first.year) + 3, y: y(first.v) + (y(first.v) > H/2 ? -5 : 11), a: 'start', t: money(first.v)})
      if (peak && peak.year != st.year && peak.year != years[years.length - 1]){
        marks.push({k: 'peak', x: x(peak.year), y: y(peak.v) - 5, a: 'middle', t: (D.mobile ? '' : peak.year + ' ') + money(peak.v), dot: [x(peak.year), y(peak.v)]})
      }
      var oldS = sp.filter(function(p){ return p.year < 1994 })
      if (oldS.length > 2 && !D.mobile && !c && st.year >= 1994){
        var ox = (x(oldS[0].year) + x(oldS[oldS.length - 1].year))/2
        marks.push({k: 'old', x: ox, y: 11, a: 'middle', t: 'Fortune 500 industrials', cls: 'old'})
      }
    }
    var mk = gMarks.selectAll('g.mk').data(marks, function(m){ return m.k })
    mk.exit().remove()
    var mE = mk.enter().append('g').attr('class', 'mk')
    mE.append('circle').attr('r', 2)
    mE.append('text')
    mk = mk.merge(mE).attr('class', function(m){ return 'mk ' + (m.cls || '') })
    mk.select('circle').style('display', function(m){ return m.dot ? null : 'none' })
      .attr('cx', function(m){ return m.dot ? m.dot[0] : 0 }).attr('cy', function(m){ return m.dot ? m.dot[1] : 0 })
    mk.select('text').attr('x', function(m){ return m.x }).attr('y', function(m){ return m.y }).attr('text-anchor', function(m){ return m.a })
      .text(function(m){ return m.t })

    // the year: a black line with a knob on the line being read, and the year in a box at its foot
    var yr = st.year, cx = x(yr)
    var on = co.filter(function(p){ return p.year == yr })[0] || sp.filter(function(p){ return p.year == yr })[0]
    var cur = gCur.selectAll('line').data([0])
    cur.enter().append('line').merge(cur).attr('x1', cx).attr('x2', cx).attr('y1', 0).attr('y2', H - 13)
    var knob = gCur.selectAll('circle').data(on ? [on] : [])
    knob.exit().remove()
    knob.enter().append('circle').attr('r', 4.2).merge(knob).attr('cx', cx).attr('cy', function(p){ return y(p.v) })
      .classed('co', !!(on && co.indexOf(on) > -1))
    var bw = D.mobile ? 30 : 34, bx = Math.max(0, Math.min(W - bw, cx - bw/2))
    var box = gCur.selectAll('rect').data([0])
    box.enter().append('rect').merge(box).attr('x', bx).attr('y', H - 13).attr('width', bw).attr('height', 13)
    var bt = gCur.selectAll('text').data([yr])
    bt.enter().append('text').merge(bt).attr('x', bx + bw/2).attr('y', H - 3).attr('text-anchor', 'middle').text(yr)

    svg.attr('aria-valuemin', years[0]).attr('aria-valuemax', years[years.length - 1])
      .attr('aria-valuenow', yr).attr('aria-valuetext', yr + ', ' + roBig.text() + ' ' + ro1.text())
  }

  // the big number and two lines under it
  function readout(){
    var D = chart.D(), money = chart.money, yr = st.year, metric = st.metric
    var s = model.stats(yr, metric, st.staff), idx = model.index()
    var c = st.find && idx[st.find]
    var staffTxt = st.staff >= 1000 ? ' · ' + fmtN(st.staff) + '+ staff' : ''
    var big = '–', l1 = '', l2 = '', found = false
    if (st.view == 'years'){
      var years = model.years(metric), last = years[years.length - 1]
      if (c){
        var ser = c.series[metric].filter(function(p){ return p.d.emp >= st.staff })
        if (ser.length){
          var a = ser[0], b = ser[ser.length - 1]
          big = chart.est(b.d, money(b.v)); found = true
          l1 = b.d.name + ', ' + b.year
          l2 = a != b ? chart.est(a.d, money(a.v)) + ' in ' + a.year : WORD[metric] + ' per employee'
        } else { l1 = c.name; l2 = 'no ' + WORD[metric] + ' figures' }
      } else {
        var pts = model.years(metric).map(function(y){
          var r = st.group ? model.stats(y, metric, st.staff).rows[st.group] : model.stats(y, metric, st.staff).all
          return r && (!st.group || r.n >= MIN_MEDIAN) ? {year: y, v: r.med} : null
        }).filter(Boolean)
        if (pts.length){
          var p0 = pts[0], p1 = pts[pts.length - 1]
          big = money(p1.v)
          l1 = (st.group ? ROWNAME[st.group] : 'S&P 500') + ' median, ' + p1.year + staffTxt
          l2 = money(p0.v) + ' in ' + p0.year
        } else {
          // a hand-picked row has no median: its top company in the latest year it has one
          var yy = years.slice().reverse().filter(function(y){ return topOf(y) })[0]
          if (yy) groupTop(yy)
          else l1 = ROWNAME[st.group]
        }
      }
    } else if (c){
      var F = chart.now(), d = F && F.dots.filter(function(q){ return q.id == c.id && q.kind == 'fy' && !q.hidden })[0]
      if (d){
        big = chart.est(d, money(d.v)); found = true
        l1 = d.name + ', ' + (d.carried || yr)
        if (d.gross || d.fund || d.book) l2 = (d.gross ? 'gross sales' : d.fund ? (d.ncShort || 'fund gains') : 'book equity') + ', not ranked'
        else {
          var peers = model.dots(yr, metric).filter(function(q){ return q.kind == 'fy' && !q.gross && !q.fund && !q.book && q.emp >= st.staff })
          var rk = 1
          peers.forEach(function(q){ if (q.v > d.v) rk++ })
          var med = s.all && s.all.med
          l2 = '#' + rk + ' of ' + peers.length + (med > 0 && d.v > 0 ? ' · ' + chart.times(d.v/med).replace('the median', 'the S&P median') : '')
        }
      } else {
        l1 = c.name
        l2 = 'no ' + WORD[metric] + ' figure for ' + yr + (c.frames[metric].length ? '' : '')
      }
    } else if (st.group){
      var r = s.rows[st.group], n = model.dots(yr, metric).filter(function(q){ return q.bm == st.group && q.kind == 'fy' && q.emp >= st.staff }).length
      if (r && r.n >= MIN_MEDIAN){
        big = money(r.med)
        l1 = ROWNAME[st.group] + ' median, ' + yr
        l2 = n + ' compan' + (n == 1 ? 'y' : 'ies')
      } else if (topOf(yr)) groupTop(yr)
      else { l1 = ROWNAME[st.group] + ', ' + yr; l2 = 'no figures' }
    } else {
      big = s.all ? money(s.all.med) : '–'
      l1 = (D.mobile ? 'S&P median, ' : 'S&P 500 median, ') + yr + (D.mobile ? '' : staffTxt)
      l2 = yr < 1994 ? 'Fortune 500 industrials only' : fmtN(s.members) + ' of ' + model.extra.index_size[yr] + (D.mobile ? ' in the index' : ' in the index that year')
    }
    function topOf(y){
      return model.dots(y, metric).filter(function(q){ return q.bm == st.group && q.kind == 'fy' && !q.gross && !q.fund && !q.book && q.emp >= st.staff })
        .sort(function(a, b){ return b.v - a.v })[0]
    }
    function groupTop(y){
      var t = topOf(y), n = model.dots(y, metric).filter(function(q){ return q.bm == st.group && q.kind == 'fy' && q.emp >= st.staff }).length
      big = chart.est(t, money(t.v))
      l1 = ROWNAME[st.group] + ' · top: ' + t.name
      l2 = (t.carried || y) + ' · ' + n + ' compan' + (n == 1 ? 'y' : 'ies') + ', no median'
    }
    roBig.text(big).classed('found', found)
    ro1.text(l1)
    ro2.text(l2)
  }

  function drawAxis(){
    var D = chart.D(), X = chart.x(st.metric)
    axis.attr('width', D.W).attr('height', D.mobile ? 18 : 20)
    var data = X.ticks.filter(X.labelled).map(function(v){ return {k: 'v' + v, x: X(v), t: chart.tickFmt(v)} })
    if (!D.mobile) X.minor.forEach(function(v){ data.push({k: 'm' + v, x: X(v), t: chart.tickFmt(v), minor: true}) })
    d3.keys(X.bins).forEach(function(b){ data.push({k: b, x: (X.bins[b].x0 + X.bins[b].x1)/2, t: D.mobile ? chart.binShort(X, b) : chart.binShort(X, b), bin: true}) })
    var t = axis.selectAll('text.tick').data(data, function(d){ return st.metric + d.k })
    t.exit().remove()
    t.enter().append('text').attr('class', 'tick').merge(t)
      .classed('minor', function(d){ return !!d.minor }).classed('bin', function(d){ return !!d.bin })
      .attr('x', function(d){ return d.x }).attr('y', D.mobile ? 13 : 14)
      .attr('text-anchor', function(d){ return d.bin ? 'middle' : d.x > D.x1 - 14 ? 'end' : d.x < X.main[0] + 10 && D.mobile ? 'start' : 'middle' })
      .text(function(d){ return d.t })
    var title = {rev: 'Revenue', prof: 'Profit', value: 'Market value'}[st.metric] + ' per employee, 2025 $'
    var tt = axis.selectAll('text.title').data(D.mobile ? [] : [title])
    tt.exit().remove()
    tt.enter().append('text').attr('class', 'title').merge(tt).attr('x', D.x0 - 14).attr('y', 14).attr('text-anchor', 'end').text(function(d){ return d })
  }

  // ---- input: drag or click with a mouse; on touch, a sideways drag of 8px or more (so scrolling never moves it) ----
  function yearAt(px){
    var years = model.years(st.metric), v = x.invert(px), best = years[0]
    years.forEach(function(yr){ if (Math.abs(yr - v) < Math.abs(best - v)) best = yr })
    return best
  }
  var drag = null
  function setYear(px){
    var yr = yearAt(px)
    if (yr != st.year) dispatch.call('year', null, yr, {quick: true})
  }
  svg.on('pointerdown', function(){
    var e = d3.event, p = d3.mouse(this)
    drag = {cx: e.clientX, cy: e.clientY, active: e.pointerType == 'mouse', id: e.pointerId}
    if (drag.active){
      try { this.setPointerCapture(e.pointerId) } catch (err) {}
      setYear(p[0])
      e.preventDefault()
    }
  })
  svg.on('pointermove', function(){
    if (!drag) return
    var e = d3.event
    if (!drag.active){
      var dx = e.clientX - drag.cx, dy = e.clientY - drag.cy
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)){ drag = null; return }
      if (Math.abs(dx) < 8) return
      drag.active = true
      try { this.setPointerCapture(e.pointerId) } catch (err) {}
    }
    setYear(d3.mouse(this)[0])
  })
  svg.on('pointerup pointercancel', function(){
    var was = drag && drag.active
    drag = null
    if (was) dispatch.call('year', null, st.year, {settle: true})
  })
  svg.on('keydown', function(){
    var years = model.years(st.metric), i = years.indexOf(st.year), k = d3.event.key, j = i
    if (k == 'ArrowLeft' || k == 'ArrowDown') j = Math.max(0, i - 1)
    else if (k == 'ArrowRight' || k == 'ArrowUp') j = Math.min(years.length - 1, i + 1)
    else if (k == 'Home') j = 0
    else if (k == 'End') j = years.length - 1
    else return
    d3.event.preventDefault()
    if (j != i) dispatch.call('year', null, years[j], {})
  })
  playB.on('click', function(){ dispatch.call('play') })

  return {
    render: render,
    on: function(t, f){ dispatch.on(t, f); return this },
  }
}
