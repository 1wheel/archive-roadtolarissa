// style-darboven: after Hanne Darboven, Ein Jahrhundert (1971–75) and On Kawara, Today (1966–2013).
// One framed sheet per year, one written row per month, one "u" per day: ink loops when a core data-vis show
// was open at MoMA, pencil loops for a borderline one, a flat line for silence. Hover a day for its date painting.
window.views = window.views || {}
window.views['style-darboven'] = function(sel, data){
  var DAY = 864e5
  function U(y, m, d){ return Math.round(Date.UTC(y, m, d) / DAY) }
  var OPEN = U(1929, 10, 7)                       // MoMA opened Nov 7, 1929
  var NOW = Math.min(Math.floor(Date.now() / DAY), U(2026, 11, 31))
  var Y0 = 1929, Y1 = 2026

  // end dates the data leaves open: Action! was "ongoing" until Standard Deviations replaced it in the same
  // galleries; the Seoul capsule show had closed by Dec 10, 2015
  var END_FIX = {'1036': '2011-03-01', 'seoul2015': '2015-12-10'}

  function parse(s, end){
    s = String(s == null ? '' : s).trim()
    var m
    if ((m = s.match(/^(\d{4})-(\d\d)-(\d\d)/))) return {d: U(+m[1], m[2] - 1, +m[3])}
    if ((m = s.match(/^(\d{4})-(\d\d)/))) return {d: end ? U(+m[1], +m[2], 0) : U(+m[1], m[2] - 1, 1), approx: 1}
    if (/ongoing|present/i.test(s)) return {d: NOW, approx: 1}
    if ((m = s.match(/(\d{4})/))){
      var y = +m[1]
      if (!end) return {d: U(y, 0, 1), approx: 1}
      if (/spring/i.test(s)) return {d: U(y, 5, 0), approx: 1}
      if (/summer/i.test(s)) return {d: U(y, 8, 0), approx: 1}
      return {d: U(y, 11, 31), approx: 1}
    }
    return null
  }

  var shows = []
  ;(data.shows || []).forEach(s => {
    if (!s || (s.fit != 'core' && s.fit != 'borderline')) return
    var a = parse(s.start)
    if (!a) return
    var fix = END_FIX[String(s.id)]
    var b = parse(fix || s.end, true) || parse(s.start, true)
    if (!b) return
    var lo = Math.max(a.d, OPEN), hi = Math.min(b.d, NOW)
    if (hi < lo) return
    shows.push({id: s.id, title: s.title || String(s.id), core: s.fit == 'core', lo, hi,
      approx: !!(a.approx || b.approx || fix), venue: s.venue})
  })

  // per day: 2 = a core show open, 1 = borderline only, 0 = silence
  var N = NOW - OPEN + 1
  var state = new Uint8Array(N), byDay = new Array(N)
  shows.forEach((s, i) => {
    for (var d = s.lo; d <= s.hi; d++){
      var k = d - OPEN
      state[k] = Math.max(state[k], s.core ? 2 : 1)
      ;(byDay[k] = byDay[k] || []).push(i)
    }
  })
  var silentRun = new Int32Array(N)
  for (var k = 0; k < N; k++) silentRun[k] = state[k] ? 0 : (k ? silentRun[k - 1] : 0) + 1
  var silentLen = new Int32Array(N)   // full length of the silence each quiet day sits in
  for (var k = N - 1; k >= 0; k--) silentLen[k] = state[k] ? 0 : (k < N - 1 && !state[k + 1] ? silentLen[k + 1] : silentRun[k])

  // long silences: any-show gaps of 1,500+ days
  var gaps = []
  for (var k = 0; k < N; k++){
    if (!state[k] && (k == N - 1 || state[k + 1])) {
      var len = silentRun[k]
      if (len >= 1500) gaps.push({lo: OPEN + k - len + 1, hi: OPEN + k, len})
    }
  }
  gaps.sort((a, b) => b.len - a.len)
  gaps = gaps.slice(0, 3)

  function ymd(d){ var t = new Date(d * DAY); return [t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()] }
  gaps.forEach(g => {
    var a = ymd(g.lo), b = ymd(g.hi)
    var y = a[1] == 0 && a[2] == 1 ? a[0] : a[0] + 1
    g.year = y <= b[0] ? y : a[0]
    g.span = a[0] + '–' + b[0]
  })
  var gapByYear = {}
  gaps.forEach(g => gapByYear[g.year] = g)

  function count(lo, hi){
    var n = 0, t = 0
    for (var d = Math.max(lo, OPEN); d <= Math.min(hi, NOW); d++){ t++; if (state[d - OPEN]) n++ }
    return [n, t]
  }
  var early = count(OPEN, U(2006, 11, 31)), late = count(U(2007, 0, 1), NOW)
  var fmt = d3.format(',')

  sel.html('')
  var root = sel.append('div').attr('class', 'dar')
  root.append('h3').text('Every day since MoMA opened, and the days a data vis show was on')
  root.append('div').attr('class', 'dar-credit')
    .text('after Hanne Darboven, Ein Jahrhundert, 1971–75, and On Kawara, Today, 1966–2013')

  var head = root.append('div').attr('class', 'dar-head')
  ;[[early, 'days with a show open, Nov 7, 1929 – 2006'], [late, 'days with a show open, 2007 – today']].forEach(r => {
    var st = head.append('div').attr('class', 'dar-stat')
    st.append('div').attr('class', 'n').html(fmt(r[0][0]) + ' <span>/ ' + fmt(r[0][1]) + '</span>')
    st.append('div').attr('class', 'k').text(r[1])
  })
  var key = head.append('div').attr('class', 'dar-key')
  ;[['core', 'core show open'], ['bord', 'borderline show open'], ['flat', 'no show']].forEach(r => {
    var it = key.append('div')
    var ks = it.append('svg').attr('width', 34).attr('height', 10)
    ks.append('path').attr('class', r[0]).attr('d', r[0] == 'flat' ? 'M1,7.5L33,7.5' : loops(1, 2.5, 7.5, 2.9, 11, 0))
    it.append('span').text(r[1])
  })

  var grid = root.append('div').attr('class', 'dar-gridwrap')
  var tip = root.append('div').attr('class', 'dar-tip hidden')

  // deterministic hand tremor
  function rnd(i){ var x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x) }

  // run of n "u" loops from x, tops at yt, bottoms at yb, each w wide
  function loops(x, yt, yb, w, n, seed){
    var s = 'M' + r2(x) + ',' + r2(yt)
    for (var i = 0; i < n; i++){
      var x1 = x + w * (i + 1), a = 0.82 + 0.3 * rnd(seed + i)
      var b = yt + (yb - yt) * a
      s += 'C' + r2(x1 - w * .92) + ',' + r2(b) + ' ' + r2(x1 - w * .08) + ',' + r2(b) + ' ' + r2(x1) + ',' + r2(yt + (rnd(seed + i + .5) - .5) * .5)
    }
    return s
  }
  function r2(v){ return Math.round(v * 100) / 100 }

  var lastW = 0
  function draw(){
    var W = Math.floor(root.node().getBoundingClientRect().width)
    if (!W || Math.abs(W - lastW) < 2) return
    lastW = W
    grid.selectAll('svg.dar-grid').remove()
    var wide = W >= 700
    var cols = wide ? 10 : 5, gap = wide ? 6 : 5
    var sw = Math.floor((W - gap * (cols - 1)) / cols)
    var padX = wide ? 6 : 4, dayW = (sw - 2 * padX) / 31
    var rowH = wide ? 6.4 : 5.2, topH = wide ? 24 : 20, botH = wide ? 20 : 17
    var sh = Math.round(topH + 12 * rowH + botH)
    var base = wide ? 1920 : 1925
    var nRows = Math.ceil((Y1 - base + 1) / cols)
    var H = nRows * sh + (nRows - 1) * gap
    var amp = rowH * .62

    function sheetXY(y){ var k = y - base; return [(k % cols) * (sw + gap), Math.floor(k / cols) * (sh + gap)] }
    function rowY(m){ return topH + m * rowH + rowH * .2 }

    // the writing for one year, split into runs of one state
    function yearPaths(y, onlyDays){
      var out = {core: '', bord: '', flat: '', hl: ''}
      for (var m = 0; m < 12; m++){
        var nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
        var yt = rowY(m), yb = yt + amp
        var d = 1
        while (d <= nd){
          var day = U(y, m, d)
          if (day < OPEN || day > NOW){ d++; continue }
          var st = onlyDays ? (onlyDays[day] ? 'hl' : null) : ['flat', 'bord', 'core'][state[day - OPEN]]
          var e = d
          while (e + 1 <= nd){
            var nx = U(y, m, e + 1)
            if (nx > NOW) break
            var st2 = onlyDays ? (onlyDays[nx] ? 'hl' : null) : ['flat', 'bord', 'core'][state[nx - OPEN]]
            if (st2 != st) break
            e++
          }
          if (st){
            var x0 = padX + (d - 1) * dayW, n = e - d + 1
            out[st] += st == 'flat'
              ? 'M' + r2(x0 + .3) + ',' + r2(yb) + 'L' + r2(x0 + n * dayW - .3) + ',' + r2(yb + (rnd(day) - .5) * .4)
              : loops(x0, yt, yb, dayW, n, day)
          }
          d = e + 1
        }
      }
      return out
    }

    // the empty sheets before 1929 hold the counts and key: all of it on wide screens, the key on phones
    var blankW = (Y0 - base) * (sw + gap) - gap
    if (wide){
      grid.node().appendChild(head.node())
      head.classed('inrow', true).style('width', blankW + 'px').style('height', sh + 'px')
      head.node().appendChild(key.node())
    } else {
      root.node().insertBefore(head.node(), grid.node())
      head.classed('inrow', false).style('width', null).style('height', null)
      grid.node().appendChild(key.node())
      key.classed('inrow', true).style('width', blankW + 'px').style('height', sh + 'px')
    }

    var svg = grid.append('svg').attr('class', 'dar-grid').attr('width', W).attr('height', H)
    var years = d3.range(base, base + nRows * cols)
    var sheets = svg.selectAll('g.sheet').data(years).enter().append('g')
      .attr('class', y => 'sheet' + (y < Y0 || y > Y1 ? ' blank' : ''))
      .attr('transform', y => 'translate(' + sheetXY(y) + ')')
    sheets.append('rect').attr('class', 'paper').attr('width', sw).attr('height', sh)
    var real = sheets.filter(y => y >= Y0 && y <= Y1)
    real.each(function(y){
      var g = d3.select(this), p = yearPaths(y)
      ;['flat', 'bord', 'core'].forEach(c => { if (p[c]) g.append('path').attr('class', c).attr('d', p[c]) })
      g.append('text').attr('class', 'yr').attr('x', padX).attr('y', topH - (wide ? 7 : 6))
        .style('font-size', (wide ? 20 : 17) + 'px').text(y)
      var c = count(U(y, 0, 1), U(y, 11, 31))[0]
      g.append('text').attr('class', 'cnt' + (c ? '' : ' zero')).attr('x', sw - padX).attr('y', sh - (wide ? 5 : 4))
        .attr('text-anchor', 'end').style('font-size', (wide ? 16 : 14) + 'px').text(c)
      var gp = gapByYear[y]
      if (gp){
        var cy = topH + 6 * rowH
        g.append('text').attr('class', 'sil').attr('x', sw / 2).attr('y', cy).style('font-size', (wide ? 20 : 15) + 'px')
          .text(fmt(gp.len) + ' days')
        g.append('text').attr('class', 'sil sub').attr('x', sw / 2).attr('y', cy + (wide ? 15 : 12)).text(gp.span)
      }
    })

    var hl = svg.append('g').attr('class', 'hl').style('pointer-events', 'none')
    var cursor = svg.append('rect').attr('class', 'cursor').attr('width', dayW + 1).attr('height', rowH).style('display', 'none')
    var hlKey = null

    function hide(){ tip.classed('hidden', true); cursor.style('display', 'none'); hl.html(''); hlKey = null }

    function at(mx, my){
      var c = Math.floor(mx / (sw + gap)), r = Math.floor(my / (sh + gap))
      if (c < 0 || c >= cols || r < 0) return null
      var lx = mx - c * (sw + gap), ly = my - r * (sh + gap)
      var y = base + r * cols + c
      if (y < Y0 || y > Y1 || lx > sw || ly > sh) return null
      var m = Math.floor((ly - topH + rowH * .2) / rowH), d = Math.floor((lx - padX) / dayW) + 1
      if (m < 0 || m > 11 || d < 1) return null
      var nd = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
      if (d > nd) return null
      var day = U(y, m, d)
      if (day < OPEN || day > NOW) return null
      return {y, m, d, day, sx: c * (sw + gap), sy: r * (sh + gap)}
    }

    var MON = ['JAN.', 'FEB.', 'MAR.', 'APR.', 'MAY', 'JUNE', 'JULY', 'AUG.', 'SEPT.', 'OCT.', 'NOV.', 'DEC.']
    function move(){
      var pt = d3.mouse(this), h = at(pt[0], pt[1])
      if (!h) return hide()
      var k = h.day - OPEN, on = byDay[k] || []
      cursor.style('display', null).attr('x', h.sx + padX + (h.d - 1) * dayW - .5).attr('y', h.sy + rowY(h.m) - rowH * .2)

      var key = on.join(',')
      if (key != hlKey){
        hlKey = key
        hl.html('')
        if (on.length){
          var days = {}, ys = {}
          on.forEach(i => { for (var d = shows[i].lo; d <= shows[i].hi; d++){ days[d] = 1; ys[ymd(d)[0]] = 1 } })
          Object.keys(ys).forEach(y => {
            y = +y
            hl.append('path').attr('class', 'hl').attr('transform', 'translate(' + sheetXY(y) + ')').attr('d', yearPaths(y, days).hl)
          })
        }
      }

      tip.html('')
      tip.append('div').attr('class', 'date').text(MON[h.m] + h.d + ',' + h.y)
      if (on.length){
        on.slice().sort((a, b) => shows[b].core - shows[a].core).forEach(i => {
          var s = shows[i]
          tip.append('div').attr('class', 's').html('')
            .call(e => { e.append('span').text(s.title); e.append('i').text(' · ' + (s.core ? 'core' : 'borderline') + (s.venue && s.venue != 'MoMA' ? ' · ' + s.venue : '') + (s.approx ? ' · dates approx.' : '')) })
        })
      } else {
        tip.append('div').attr('class', 'none').text('silent day ' + fmt(silentRun[k]) + ' of ' + fmt(silentLen[k]) + (OPEN + k + silentLen[k] - silentRun[k] >= NOW ? ', so far' : ''))
      }
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var gx = grid.node().offsetLeft, gy = grid.node().offsetTop
      var x = pt[0] + 14, yy = pt[1] + 16
      if (x + tw > W) x = Math.max(0, pt[0] - tw - 14)
      if (yy + th > H) yy = Math.max(0, pt[1] - th - 16)
      tip.classed('hidden', false).style('left', (gx + x) + 'px').style('top', (gy + yy) + 'px')
    }
    svg.on('mousemove', move).on('click', move).on('mouseleave', hide)
  }

  draw()
  var timer
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(draw, 150) })
}
