// chart 2: one cell per holding window (bought across, sold up), coloured by the best stock over it
var METRICS = [
  {key: 'tr', label: 'Total return', note: 'Each cell is one holding window, bought on the date across the bottom and sold on the date up the side, coloured by the stock with the highest total return over it.'},
  {key: 'ex', label: 'Minus the S&P 500', note: 'Subtracting the S&P 500’s return leaves the same winner in every cell, so here each cell is shaded by how far the winner beat the index. The palest cells are windows where it won by less than 10 points.'},
  {key: 'al', label: 'Alpha', note: 'Alpha is a stock’s return minus beta times the S&P 500’s return. Beta is how much the stock moved with the index day to day during that window, so a stock that swung twice as hard as the market has to beat double the market’s return to win.'}
]

function drawGrid(sec, w){
  var n = S.n, dates = S.dates, stocks = S.stocks, sp = S.sp, isPhone = w < 600

  // controls are built once and survive redraws
  var ctl = sec.select('.controls')
  if (!ctl.selectAll('button').size()){
    ctl.appendMany('button', METRICS).text(d => d.label).classed('on', d => d.key == S.metric)
      .on('click', d => {
        S.metric = d.key
        ctl.selectAll('button').classed('on', e => e.key == S.metric)
        S.redrawGrid()
      })
  }

  // period ends: first day, then the last trading day of every week (month on phones)
  var key = isPhone ? (d => d.getFullYear()*12 + d.getMonth()) : (d => +d3.timeMonday.floor(d))
  var E = [0]
  for (var i = 1; i < n; i++) if (i == n - 1 || key(dates[i + 1]) != key(dates[i])) E.push(i)
  var m = E.length

  var C = compute(E)

  var sel = sec.select('.chart').html('')
  var mg = {left: 40, right: 10, top: 22, bottom: 34}
  var side = Math.min(w - mg.left - mg.right, 640), cs = side/m
  var dpr = window.devicePixelRatio || 1
  sel.st({height: side + mg.top + mg.bottom + 'px'})
  var canvas = sel.append('canvas').at({width: Math.round(side*dpr), height: Math.round(side*dpr)})
    .st({left: mg.left + 'px', top: mg.top + 'px', width: side + 'px', height: side + 'px'})
  var ctx = canvas.node().getContext('2d')
  var svg = sel.append('svg').at({width: mg.left + side + mg.right, height: side + mg.top + mg.bottom})
    .st({position: 'relative'}).append('g').translate([mg.left, mg.top])

  // axes: year ticks at the first period of each year
  var yrs = []
  E.forEach((e, a) => { var y = dates[e].getFullYear(); if (!yrs.length || yrs[yrs.length - 1].y != y) yrs.push({y, a}) })
  var yl = d => isPhone ? '’' + String(d.y).slice(2) : d.y
  var ax = svg.append('g.axis')
  ax.appendMany('text', yrs).at({x: d => d.a*cs, y: side + 14, textAnchor: 'start'}).text(yl)
  ax.appendMany('path', yrs).at({d: d => 'M' + d.a*cs + ',' + side + 'v4', stroke: '#aaa'})
  ax.appendMany('text', yrs).at({x: -6, y: d => (m - d.a)*cs, textAnchor: 'end'}).text(yl)
  ax.appendMany('path', yrs).at({d: d => 'M-4,' + (m - d.a)*cs + 'h4', stroke: '#aaa'})
  svg.append('text.axis-label').at({x: side, y: side + 28, textAnchor: 'end'}).text('Bought →')
  svg.append('text.axis-label').at({x: -6, y: -10, textAnchor: 'end'}).text('Sold ↑')
  svg.append('path').at({d: 'M0,' + side + 'L' + side + ',0', stroke: '#ddd'})
  var box = svg.append('rect').at({fill: 'none', stroke: '#000', strokeWidth: 1.5, 'pointer-events': 'none'})

  // colour lookup: 0..1 strength steps blended from white
  var STEPS = 24
  function ramp(c){ var f = d3.interpolateRgb('#fff', c); return d3.range(STEPS + 1).map(k => f(k/STEPS)) }
  stocks.forEach(s => s.ramp = ramp(s.color))
  var exScale = d3.scaleLog().domain([.1, 20]).range([.18, 1]).clamp(true)

  function draw(){
    var met = S.metric, hl = S.hl
    var W = met == 'al' ? C.alW1 : C.trW1
    ctx.clearRect(0, 0, canvas.node().width, canvas.node().height)
    for (var a = 0; a < m; a++){
      var x0 = Math.round(a*cs*dpr), x1 = Math.round((a + 1)*cs*dpr)
      for (var b = a + 1; b < m; b++){
        var k = a*m + b, wi = W[k]
        if (wi < 0) continue
        var s = stocks[wi], t = 1
        if (met == 'ex'){ var ex = C.trV1[k] - C.spR[k]; t = ex <= .1 ? .18 : exScale(ex) }
        if (hl && hl != s) t = Math.min(t, .12)
        ctx.fillStyle = s.ramp[Math.round(t*STEPS)]
        var y0 = Math.round((m - 1 - b)*cs*dpr), y1 = Math.round((m - b)*cs*dpr)
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      }
    }
    drawKey()
    sec.select('.metric-note').text(METRICS.find(d => d.key == met).note)
  }

  function drawKey(){
    var W = S.metric == 'al' ? C.alW1 : C.trW1, cnt = new Float64Array(stocks.length), tot = 0
    for (var k = 0; k < W.length; k++) if (W[k] >= 0){ cnt[W[k]]++; tot++ }
    var items = stocks.filter(s => s.color != OTHER).map(s => ({s, p: cnt[s.idx]/tot}))
    items.sort((a, b) => b.p - a.p)
    var other = stocks.filter(s => s.color == OTHER && cnt[s.idx]).map(s => s.name)
    var po = d3.sum(stocks.filter(s => s.color == OTHER), s => cnt[s.idx])/tot
    var keyEl = sec.select('.key').html('')
    var ki = keyEl.appendMany('span.ki', items).classed('faded', d => S.hl && S.hl != d.s)
      .on('mouseover', d => S.highlight(d.s)).on('mouseout', () => S.highlight(null))
      .on('click', d => S.highlight(S.hl == d.s ? null : d.s))
    ki.append('span.sw').st({background: d => d.s.color})
    ki.append('span').text(d => d.s.name)
    ki.append('span.pct').text(d => d.p < .001 ? '0%' : d3.format('.0%')(d.p) == '0%' ? '<1%' : d3.format('.0%')(d.p))
    var ko = keyEl.append('span.ki').at({title: other.join(', ')})
    ko.append('span.sw').st({background: OTHER})
    ko.append('span').text('Others')
    ko.append('span.pct').text(po < .005 ? '<1%' : d3.format('.0%')(po))
  }

  S.redrawGrid = draw
  S.listeners.push(draw)
  draw()

  // hover / touch a cell
  var row = (s, v, extra) => '<div><span class="sw" style="background:' + s.color + '"></span>' + s.name + '<span class="num">' + fmtPct(v) + (extra || '') + '</span></div>'
  function inspect(){
    var ev = d3.event, p = d3.mouse(canvas.node())
    var a = Math.floor(p[0]/cs), b = m - 1 - Math.floor(p[1]/cs)
    if (a < 0 || b >= m || b <= a || p[0] > side || p[1] < 0){ leave(); return }
    var k = a*m + b, met = S.metric
    var bs = Math.max(cs, 5)
    box.at({x: a*cs + cs/2 - bs/2, y: (m - 1 - b)*cs + cs/2 - bs/2, width: bs, height: bs})
    var yrsHeld = (dates[E[b]] - dates[E[a]])/(365.25*864e5)
    var html = '<div class="t-head">Bought ' + fmtDay(dates[E[a]]) + '<br>sold ' + fmtDay(dates[E[b]]) + ' (' +
      (yrsHeld < 1 ? Math.round(yrsHeld*52) + ' weeks' : d3.format('.1f')(yrsHeld) + ' years') + ')</div>'
    var spR = C.spR[k]
    if (met == 'tr'){
      html += row(stocks[C.trW1[k]], C.trV1[k]) + (C.trW2[k] >= 0 ? row(stocks[C.trW2[k]], C.trV2[k]) : '')
    } else if (met == 'ex'){
      html += row(stocks[C.trW1[k]], C.trV1[k] - spR, ' vs S&amp;P') + (C.trW2[k] >= 0 ? row(stocks[C.trW2[k]], C.trV2[k] - spR, ' vs S&amp;P') : '')
    } else {
      var ar = (i, v, bt) => row(stocks[i], v, ' alpha') + '<div style="color:#999;font-size:11px;margin:-2px 0 2px 13px;white-space:nowrap">return ' + fmtPct(C[bt == 1 ? 'alR1' : 'alR2'][k]) + ', beta ' + d3.format('.2f')(C[bt == 1 ? 'alB1' : 'alB2'][k]) + '</div>'
      html += ar(C.alW1[k], C.alV1[k], 1) + (C.alW2[k] >= 0 ? ar(C.alW2[k], C.alV2[k], 2) : '')
    }
    html += row(sp, spR)
    S.showTip(html, ev)
    S.setWindow(E[a], E[b])
  }
  function leave(){
    box.at({width: 0, height: 0}); S.hideTip()
    if (S.setWindow) S.setWindow(null)
  }
  canvas.on('pointermove', inspect).on('pointerdown', () => { if (d3.event.pointerType == 'touch') S.highlight(null); inspect() })
    .on('pointerleave', () => { if (d3.event.pointerType != 'touch') leave() })
}

// winners and runners-up for every window between two period ends.
// Beta per window from daily returns: cov(r_i, r_m)/var(r_m), via prefix sums.
function compute(E){
  var n = S.n, stocks = S.stocks, sp = S.sp.v, m = E.length, ns = stocks.length
  if (S.cache && S.cache.m == m) return S.cache
  var rm = new Float64Array(n)
  for (var k = 1; k < n; k++) rm[k] = sp[k]/sp[k - 1] - 1
  var Px = new Float64Array(n), Pxx = new Float64Array(n)
  for (var k = 1; k < n; k++){ Px[k] = Px[k - 1] + rm[k]; Pxx[k] = Pxx[k - 1] + rm[k]*rm[k] }
  var P = stocks.map(s => {
    var Py = new Float64Array(n), Pxy = new Float64Array(n)
    for (var k = 1; k < n; k++){
      var r = s.v[k]/s.v[k - 1] - 1
      if (isNaN(r)) r = 0   // only before listing, and those windows are skipped
      Py[k] = Py[k - 1] + r; Pxy[k] = Pxy[k - 1] + r*rm[k]
    }
    return {Py, Pxy}
  })
  var N = m*m, I8 = () => new Int8Array(N).fill(-1), F = () => new Float32Array(N)
  var C = {m, trW1: I8(), trV1: F(), trW2: I8(), trV2: F(), alW1: I8(), alV1: F(), alW2: I8(), alV2: F(),
    alB1: F(), alB2: F(), alR1: F(), alR2: F(), spR: F()}
  for (var a = 0; a < m; a++){
    var ia = E[a]
    for (var b = a + 1; b < m; b++){
      var ib = E[b], k = a*m + b, Rm = sp[ib]/sp[ia] - 1
      var d = ib - ia, Sx = Px[ib] - Px[ia], Sxx = Pxx[ib] - Pxx[ia], varx = Sxx - Sx*Sx/d
      C.spR[k] = Rm
      var t1 = -Infinity, t2 = -Infinity, tw1 = -1, tw2 = -1, a1 = -Infinity, a2 = -Infinity, aw1 = -1, aw2 = -1, b1 = 0, b2 = 0, r1 = 0, r2 = 0
      for (var j = 0; j < ns; j++){
        var s = stocks[j]
        if (s.first > ia) continue
        var R = s.v[ib]/s.v[ia] - 1
        if (R > t1){ t2 = t1; tw2 = tw1; t1 = R; tw1 = j } else if (R > t2){ t2 = R; tw2 = j }
        var pj = P[j], Sy = pj.Py[ib] - pj.Py[ia], Sxy = pj.Pxy[ib] - pj.Pxy[ia]
        var beta = varx > 0 ? (Sxy - Sx*Sy/d)/varx : 1
        var al = R - beta*Rm
        if (al > a1){ a2 = a1; aw2 = aw1; b2 = b1; r2 = r1; a1 = al; aw1 = j; b1 = beta; r1 = R }
        else if (al > a2){ a2 = al; aw2 = j; b2 = beta; r2 = R }
      }
      C.trW1[k] = tw1; C.trV1[k] = t1; C.trW2[k] = tw2; C.trV2[k] = t2
      C.alW1[k] = aw1; C.alV1[k] = a1; C.alW2[k] = aw2; C.alV2[k] = a2
      C.alB1[k] = b1; C.alB2[k] = b2; C.alR1[k] = r1; C.alR2[k] = r2
    }
  }
  S.cache = C
  return C
}
