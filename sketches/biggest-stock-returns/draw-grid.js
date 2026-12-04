// chart 2: one cell per holding window. Above the diagonal (bought across, sold up) the best stock,
// below it (sold across, bought up) the worst. Daily on wide screens (computed in grid-worker.js),
// weekly as a first paint while the daily grid computes, monthly on phones.
var METRICS = [
  {key: 'tr', label: 'Total return', note: 'Above the diagonal, each cell is a window bought on the date along the bottom and sold on the date up the side, coloured by the stock with the highest total return. Below it the axes swap and each window is coloured by the stock with the lowest.'},
  {key: 'ex', label: 'Minus the S&P 500', note: 'Subtracting the S&P 500’s return doesn’t change which stock is best or worst, so here the shade is how far the best stock beat the index, or how far the worst one trailed it.'},
  {key: 'al', label: 'Alpha', note: 'Alpha is a stock’s return minus beta times the S&P 500’s return. Beta is how much the stock moved with the index day to day during that window, so a stock that swung twice as hard as the market has to beat double the market’s return. Above the diagonal is the highest alpha, below it the lowest.'}
]
// ?shade=log shades by the total multiple instead of the per-year rate (kept for comparison stills)
var SHADE = /shade=log/.test(location.search) ? 'log' : 'ann'

function drawGrid(sec, w){
  var n = S.n, dates = S.dates, stocks = S.stocks, sp = S.sp, ns = stocks.length, isPhone = w < 600

  var ctl = sec.select('.controls')
  if (!ctl.selectAll('button').size()){
    ctl.appendMany('button', METRICS).text(d => d.label).classed('on', d => d.key == S.metric)
      .on('click', d => {
        S.metric = d.key
        ctl.selectAll('button').classed('on', e => e.key == S.metric)
        S.redrawGrid()
      })
  }

  if (!S.P){
    S.P = gridPrep(stocks.map(s => s.v), sp.v, stocks.map(s => s.first))
    S.days = dates.map(d => d/864e5)
  }
  var P = S.P, days = S.days

  function periods(monthly){
    var key = monthly ? (d => d.getFullYear()*12 + d.getMonth()) : (d => +d3.timeMonday.floor(d))
    var E = [0]
    for (var i = 1; i < n; i++) if (i == n - 1 || key(dates[i + 1]) != key(dates[i])) E.push(i)
    var t0 = performance.now(), G = gridCompute(P, E, stocks.map(s => !s.off))
    console.log('grid ' + E.length + ' periods in ' + Math.round(performance.now() - t0) + ' ms')
    return G
  }
  var G = isPhone ? (S.Gphone || (S.Gphone = periods(true))) : (S.Gdaily || S.Gweek || (S.Gweek = periods(false)))

  var sel = sec.select('.chart').html('')
  var mg = {left: isPhone ? 40 : 66, right: 10, top: 22, bottom: 36}
  // as big as the window allows: full width, but short enough that the whole square fits on screen
  var side = Math.floor(Math.min(w - mg.left - mg.right, 1700, isPhone ? 1e9 : Math.max(560, window.innerHeight - mg.top - mg.bottom - 12)))
  var ox = Math.max(0, Math.floor((w - mg.left - mg.right - side)/2))
  sel.st({height: side + mg.top + mg.bottom + 'px'})
  var canvas = sel.append('canvas')
    .st({left: mg.left + ox + 'px', top: mg.top + 'px', width: side + 'px', height: side + 'px'})
  var ctx = canvas.node().getContext('2d')
  var svg = sel.append('svg').at({width: w, height: side + mg.top + mg.bottom})
    .st({position: 'relative'}).append('g').translate([mg.left + ox, mg.top])
  var axG = svg.append('g.axis')
  svg.append('text.axis-label').at({x: side, y: side + 30, textAnchor: 'end'}).text('Bought (best) · sold (worst) →')
  svg.append('text.axis-label').at({x: -6, y: -10, textAnchor: 'start'}).text('↑ Sold (best) · bought (worst)')
  svg.append('path').at({d: 'M0,' + side + 'L' + side + ',0', stroke: '#fff', strokeWidth: 1.5})
  svg.append('text.label.half').at({x: 10, y: 22}).st({fontSize: isPhone ? 13 : 16, fontWeight: 700}).text('Best stock')
  svg.append('text.label.half').at({x: side - 10, y: side - 12, textAnchor: 'end'}).st({fontSize: isPhone ? 13 : 16, fontWeight: 700}).text('Worst stock')
  // marks shared with the line chart: buy-day column/row and the window's cell in both halves
  var markG = svg.append('g').at({'pointer-events': 'none'})
  var buyCol = markG.append('path').at({stroke: '#000', strokeWidth: 1, fill: 'none'})
  var cellB = markG.append('rect').at({fill: 'none', stroke: '#000', strokeWidth: 1.5})
  var cellW = markG.append('rect').at({fill: 'none', stroke: '#000', strokeWidth: 1.5})

  // colour ramps: strength 0..1 blended from white; RGB triples for ImageData
  var STEPS = 32
  stocks.forEach(s => {
    var f = d3.interpolateRgb('#fff', s.color)
    s.rgb = new Uint8Array((STEPS + 1)*3)
    for (var k = 0; k <= STEPS; k++){ var c = d3.rgb(f(k/STEPS)); s.rgb.set([c.r, c.g, c.b], k*3) }
  })
  // shading: log growth per year (or of the whole window), full colour at +200%/yr (or 20x);
  // windows under four weeks count as four weeks so one-week spikes don't swamp the scale
  var LMAX = SHADE == 'ann' ? Math.log(3) : Math.log(20), MINYR = 28/365.25, TMIN = .35
  function strength(g, yrs){
    if (SHADE == 'ann') g /= Math.max(yrs, MINYR)
    return TMIN + (1 - TMIN)*Math.min(1, Math.max(0, g)/LMAX)
  }

  // the view: periods pa..pb. The top chart's picked window zooms the square to the windows inside it
  var pa, pb, mv
  function setView(){
    var z = S.zoomSel
    pa = z ? per(z[0]) : 0; pb = z ? per(z[1]) : G.m - 1
    if (pb - pa < 2){ pb = Math.min(G.m - 1, pa + 2); pa = pb - 2 }
    mv = pb - pa + 1
  }
  S.gridZoom = function(z){
    var same = (!z && !S.zoomSel) || (z && S.zoomSel && z[0] == S.zoomSel[0] && z[1] == S.zoomSel[1])
    if (same) return
    S.zoomSel = z && z.slice()
    draw()
  }

  var img, imgM
  function draw(){
    setView()
    var met = S.metric, hl = S.hl, E = G.E, row = G.row, V = P.V, spv = P.sp, m = mv
    var B = met == 'al' ? G.aB : G.tB, Wr = met == 'al' ? G.aW : G.tW
    if (!img || imgM != m){
      canvas.at({width: m, height: m})
      img = ctx.createImageData(m, m); imgM = m
      canvas.st({imageRendering: side*(window.devicePixelRatio || 1) > m*1.5 ? 'pixelated' : 'auto'})
    }
    var px = img.data
    px.fill(255)
    var hlIdx = hl ? hl.idx : -1
    for (var A = pa; A <= pb; A++){
      var ia = E[A], oa = ia*ns, spa = spv[ia], da = days[ia], a = A - pa
      for (var Bq = A + 1; Bq <= pb; Bq++){
        var b = Bq - pa
        var ib = E[Bq], k = row[A] + Bq - A - 1, yrs = (days[ib] - da)/365.25
        var lm = met == 'ex' ? Math.log(spv[ib]/spa) : 0
        var j = B[k], t = 1
        if (j >= 0){   // best: pixel (a, m-1-b)
          if (met != 'al') t = strength(Math.log(V[ib*ns + j]/V[oa + j]) - lm, yrs)
          if (hlIdx >= 0) t = j == hlIdx ? 1 : t*.4
          var c = stocks[j].rgb, ci = Math.round(t*STEPS)*3, o = ((m - 1 - b)*m + a)*4
          px[o] = c[ci]; px[o + 1] = c[ci + 1]; px[o + 2] = c[ci + 2]
        }
        j = Wr[k]; t = 1
        if (j >= 0){   // worst: mirrored pixel (b, m-1-a)
          if (met != 'al') t = strength(lm - Math.log(V[ib*ns + j]/V[oa + j]), yrs)
          if (hlIdx >= 0) t = j == hlIdx ? 1 : t*.4
          var c = stocks[j].rgb, ci = Math.round(t*STEPS)*3, o = ((m - 1 - a)*m + b)*4
          px[o] = c[ci]; px[o + 1] = c[ci + 1]; px[o + 2] = c[ci + 2]
        }
      }
    }
    ctx.putImageData(img, 0, 0)
    drawAxes()
    drawKey()
    sec.select('.metric-note').html(METRICS.find(d => d.key == met).note +
      ' The worst half is the <a href="https://roadtolarissa.com/drawdown/">drawdown</a> of the whole group.' +
      (met == 'al' ? '' : SHADE == 'ann' ? ' Darker cells gained or lost faster per year.' : ' Darker cells gained or lost more in total.'))
  }

  function drawAxes(){
    var E = G.E, cs = side/mv, d0 = dates[E[pa]], d1 = dates[E[pb]]
    var span = (d1 - d0)/864e5, zoomed = S.zoomSel != null
    var tick = span > 900 ? d3.timeYear : span > 300 ? d3.timeMonth.every(3) : span > 90 ? d3.timeMonth : d3.timeWeek
    var fmt = span > 900 ? (isPhone ? d3.timeFormat('\u2019%y') : d3.timeFormat('%Y')) : span > 90 ? d3.timeFormat(isPhone ? '%b' : '%b %Y') : d3.timeFormat('%b %-d')
    var ts = tick.range(d0, d1).map(t => ({t, a: d3.bisectLeft(E, d3.bisectLeft(dates, t)) - pa})).filter(d => d.a >= 0 && d.a < mv)
    if (span > 900 && !zoomed) ts.unshift({t: d0, a: 0})
    axG.selectAll('*').remove()
    axG.appendMany('text', ts).at({x: d => d.a*cs, y: side + 14, textAnchor: 'start'}).text(d => fmt(d.t))
    axG.appendMany('path', ts).at({d: d => 'M' + d.a*cs + ',' + side + 'v4', stroke: '#aaa'})
    axG.appendMany('text', ts).at({x: -6, y: d => (mv - d.a)*cs, textAnchor: 'end'}).text(d => fmt(d.t))
    axG.appendMany('path', ts).at({d: d => 'M-4,' + (mv - d.a)*cs + 'h4', stroke: '#aaa'})
  }

  function drawKey(){
    var met = S.metric, keyEl = sec.select('.key').html('')
    var B = met == 'al' ? G.aB : G.tB, Wr = met == 'al' ? G.aW : G.tW
    var cb = new Float64Array(ns), cw = new Float64Array(ns), tot = 0
    for (var A = pa; A <= pb; A++) for (var k = G.row[A], ke = k + pb - A; k < ke; k++){ tot++; if (B[k] >= 0) cb[B[k]]++; if (Wr[k] >= 0) cw[Wr[k]]++ }
    var head = keyEl.append('div.khead')
    head.append('span').text('Share of the square' + (S.zoomSel ? ' (only windows inside the picked dates)' : '') + ', best / worst. Hover a company to find it, click to take it out.')
    if (S.off.size) head.append('a.reset').at({href: '#'}).text('reset').on('click', () => {
      d3.event.preventDefault(); stocks.forEach(s => s.off = false); S.toggle(stocks[0], false)
    })
    var ki = keyEl.append('div.kgrid').appendMany('span.ki', stocks)
      .classed('faded', d => S.hl && S.hl != d).classed('off', d => d.off)
      .on('pointerenter', d => { if (!d3.event.shiftKey && d3.event.pointerType != 'touch') S.highlight(d) })
      .on('pointerleave', () => { if (!d3.event.shiftKey) S.highlight(null) })
      .on('click', d => S.toggle(d))
    ki.append('span.sw').st({background: d => d.off ? '#fff' : d.color, borderColor: d => d.color})
    ki.append('span.nm').text(d => d.name)
    ki.append('span.pct').text(d => d.off ? 'off' : fmtShare(cb[d.idx]/tot) + ' / ' + fmtShare(cw[d.idx]/tot))
    if (met == 'al') return
    var ticks = SHADE == 'ann' ? [[0, '0', '0'], [Math.log(1.5), '+50%', '−33%'], [Math.log(2), '+100%', '−50%'], [Math.log(3), '+200% a year', '−67% a year']]
      : [[0, '0', '0'], [Math.log(2), '+100%', '−50%'], [Math.log(5), '+400%', '−80%'], [Math.log(20), '20x', '−95%']]
    var grey = d3.interpolateRgb('#fff', '#444')
    var sh = keyEl.append('div.shade')
    sh.append('span.kl').text(met == 'ex' ? 'vs S&P' : 'Shade')
    ;[1, 2].forEach(col => {
      var g = sh.append('span.sg')
      g.append('span.kl2').text(col == 1 ? 'best' : 'worst')
      var t = g.appendMany('span.ki', ticks)
      t.append('span.sw').st({background: d => grey(TMIN + (1 - TMIN)*Math.min(1, d[0]/LMAX))})
      t.append('span').text(d => d[col])
    })
  }
  function fmtShare(p){ return p == 0 ? '0' : p < .005 ? '<1%' : d3.format('.0%')(p) }

  // day index -> period index (exact on the daily grid)
  function per(i){ var E = G.E; if (E.length == n) return i; var a = d3.bisectLeft(E, i); return Math.min(a, E.length - 1) }
  S.gridMark = function(buy, sell){
    var m = mv, cs = side/m
    var a = buy == null ? -1 : per(buy) - pa
    if (a < 0 || a >= m){ buyCol.at({d: ''}); cellB.at({width: 0, height: 0}); cellW.at({width: 0, height: 0}); return }
    var x = a*cs + cs/2, yy = (m - 1 - a)*cs + cs/2
    // windows bought that day: the column above the diagonal and the row right of it
    buyCol.at({d: 'M' + x + ',0V' + yy + 'H' + side})
    if (sell == null || sell <= buy){ cellB.at({width: 0, height: 0}); cellW.at({width: 0, height: 0}); return }
    var b = Math.min(per(sell) - pa, m - 1), bs = Math.max(cs, 7)
    cellB.at({x: a*cs + cs/2 - bs/2, y: (m - 1 - b)*cs + cs/2 - bs/2, width: bs, height: bs})
    cellW.at({x: b*cs + cs/2 - bs/2, y: (m - 1 - a)*cs + cs/2 - bs/2, width: bs, height: bs})
  }

  S.redrawGrid = draw
  S.listeners.push(draw)
  draw()

  // daily grid: computed in a worker (about a quarter second), then swapped in; redone when companies are toggled
  function startDaily(){
    if (isPhone || !window.Worker) return
    if (S.worker) S.worker.terminate()
    var t0 = performance.now(), wk = S.worker = new Worker('grid-worker.js?v=20261204c')
    wk.onmessage = e => {
      if (S.worker != wk) return
      S.Gdaily = e.data.G
      S.gridMs = {worker: e.data.ms, total: Math.round(performance.now() - t0)}
      console.log('daily grid: ' + e.data.ms + ' ms in worker, ' + S.gridMs.total + ' ms total')
      wk.terminate(); S.worker = null
      if (S.redrawGrid == draw){ G = S.Gdaily; draw() }
    }
    wk.postMessage({vs: stocks.map(s => s.v), sp: sp.v, first: stocks.map(s => s.first), E: d3.range(n), on: stocks.map(s => !s.off)})
  }
  if (!isPhone && !S.Gdaily && !S.worker) startDaily()
  S.onToggle = function(){
    S.Gdaily = S.Gweek = S.Gphone = null
    G = isPhone ? (S.Gphone = periods(true)) : (S.Gweek = periods(false))
    startDaily()
  }

  // hover / touch a cell; the half decides best or worst. Shift freezes hover.
  var row = (s, v, extra) => '<div><span class="sw" style="background:' + s.color + '"></span>' + s.name + '<span class="num">' + v + (extra || '') + '</span></div>'
  var perYr = (R, yrs) => yrs >= .25 ? ', ' + fmtPct(Math.pow(1 + R, 1/yrs) - 1) + '/yr' : ''
  var raf = 0, lastEv
  function inspect(){
    if (d3.event.shiftKey) return
    lastEv = {pageX: d3.event.pageX, pageY: d3.event.pageY, pointerType: d3.event.pointerType, p: d3.mouse(canvas.node())}
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; show(lastEv) })
  }
  function show(ev){
    var m = mv, E = G.E, cs = side/m, p = ev.p
    var X = Math.floor(p[0]/cs), Y = m - 1 - Math.floor(p[1]/cs)
    if (X < 0 || X >= m || Y < 0 || Y >= m || X == Y){ leave(); return }
    var best = Y > X, a = (best ? X : Y) + pa, b = (best ? Y : X) + pa, ia = E[a], ib = E[b], met = S.metric
    var yrs = (days[ib] - days[ia])/365.25
    var st = []
    for (var j = 0; j < ns; j++) if (stocks[j].first <= ia && !stocks[j].off){ var c = cellStats(P, ia, ib, j); c.s = stocks[j]; st.push(c) }
    var keyf = met == 'al' ? (c => c.al) : (c => c.R)
    st.sort((u, v) => best ? keyf(v) - keyf(u) : keyf(u) - keyf(v))
    var Rm = st[0].Rm
    var html = '<div class="t-head"><b style="color:#000">' + (best ? 'Best' : 'Worst') + ' stock</b><br>bought ' + fmtDay(dates[ia]) + '<br>sold ' + fmtDay(dates[ib]) + ' (' +
      (yrs < 1 ? Math.round(yrs*365.25) + ' days' : d3.format('.1f')(yrs) + ' years') + ')</div>'
    st.slice(0, 2).forEach(c => {
      if (met == 'tr') html += row(c.s, fmtPct(c.R), perYr(c.R, yrs))
      else if (met == 'ex') html += row(c.s, fmtPct(c.R - Rm), ' vs S&amp;P')
      else html += row(c.s, fmtPct(c.al), ' alpha') + '<div class="sub">return ' + fmtPct(c.R) + ', beta ' + d3.format('.2f')(c.beta) + '</div>'
    })
    html += row(sp, fmtPct(Rm), met == 'tr' ? perYr(Rm, yrs) : '')
    S.showTip(html, ev)
    S.gridMark(ia, ib)
    S.setWindow(ia, ib)
  }
  function leave(){
    S.hideTip(); S.gridMark(null)
    if (S.setWindow) S.setWindow(null)
  }
  canvas.on('pointermove', inspect).on('pointerdown', () => { S.touched = d3.event.pointerType == 'touch'; inspect() })
    .on('click', function(){
      if (d3.event.shiftKey || S.touched) return
      var m = mv, cs = side/m, p = d3.mouse(this), X = Math.floor(p[0]/cs), Y = m - 1 - Math.floor(p[1]/cs)
      if (X < 0 || X >= m || Y < 0 || Y >= m || X == Y) return
      var best = Y > X, a = (best ? X : Y) + pa, b = (best ? Y : X) + pa, k = G.row[a] + b - a - 1, met = S.metric
      var j = (best ? (met == 'al' ? G.aB : G.tB) : (met == 'al' ? G.aW : G.tW))[k]
      if (j >= 0){ S.toggle(stocks[j]); show(lastEv) }
    })
    .on('pointerleave', () => { if (d3.event.pointerType != 'touch' && !d3.event.shiftKey){ cancelAnimationFrame(raf); raf = 0; leave() } })
}
