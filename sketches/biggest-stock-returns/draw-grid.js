// chart 2: one cell per pair of trading days. Above the diagonal (bought across, sold up) the best stock,
// below it (sold across, bought up) the worst. Drawn by a WebGL2 fragment shader: every screen pixel maps
// to its own (buy, sell) day pair in the current view and loops over the companies, so any redraw
// (zoom, toggle, metric, highlight) is new uniforms and one draw call.
var METRICS = [
  {key: 'tr', label: 'Total return', note: 'Above the diagonal, each cell is a window bought on the date along the bottom and sold on the date up the side, coloured by the stock with the highest total return. Below it the axes swap and each window shows the worst stock, the best one to have shorted.'},
  {key: 'ex', label: 'Minus the S&P 500', note: 'Subtracting the S&P 500’s return doesn’t change which stock is best or worst, so here the shade is how far the best stock beat the index, or how far the worst one trailed it.'},
  {key: 'al', label: 'Alpha', note: 'Alpha is a stock’s return minus beta times the S&P 500’s return. Beta is how much the stock moved with the index day to day during that window, so a stock that swung twice as hard as the market has to beat double the market’s return. Above the diagonal is the highest alpha, below it the lowest.'}
]
// ?shade=log shades by the total multiple instead of the per-year rate (kept for comparison stills)
var SHADE = /shade=log/.test(location.search) ? 'log' : 'ann'
var MAXS = 48   // most companies the shader loops over

var VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`
var FS = `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D uS;   // rows j: log index, ns+j: prefix sum of r_j, 2ns+j: prefix sum of r_j*r_m
uniform highp sampler2D uM;   // rows: log S&P index, prefix r_m, prefix r_m^2, day number
uniform vec2 uSize; uniform float uPa, uMv; uniform int uNs, uMetric, uHl, uMode, uAnn;
uniform vec2 uSt[${MAXS}];    // x: on, y: first listed day
uniform vec3 uCol[${MAXS}];
uniform float uLmax, uMinYr, uTmin;
out vec4 o;
float S(int d, int r){ return texelFetch(uS, ivec2(d, r), 0).r; }
float M(int d, int r){ return texelFetch(uM, ivec2(d, r), 0).r; }
void main(){
  int X = int(floor(gl_FragCoord.x/uSize.x*uMv)), Y = int(floor(gl_FragCoord.y/uSize.y*uMv));
  if (X == Y){ o = uMode == 0 ? vec4(1.) : vec4(0.); return; }
  bool best = Y > X;
  int a = int(uPa) + (best ? X : Y), b = int(uPa) + (best ? Y : X);
  float lm = M(b, 0) - M(a, 0), Rm = exp(lm) - 1., d = float(b - a);
  float Sx = M(b, 1) - M(a, 1), varx = M(b, 2) - M(a, 2) - Sx*Sx/d;
  float yrs = (M(b, 3) - M(a, 3))/365.25;
  float bv = best ? -1e30 : 1e30, bg = 0.; int bj = -1;
  for (int j = 0; j < ${MAXS}; j++){
    if (j >= uNs) break;
    if (uSt[j].x < .5 || uSt[j].y > float(a)) continue;
    float g = S(b, j) - S(a, j), R = exp(g) - 1., v = g;
    if (uMetric == 2){
      float Sy = S(b, uNs + j) - S(a, uNs + j), Sxy = S(b, 2*uNs + j) - S(a, 2*uNs + j);
      float beta = varx > 1e-5*d ? (Sxy - Sx*Sy/d)/varx : 1.;
      v = R - beta*Rm;
    }
    if (best ? v > bv : v < bv){ bv = v; bj = j; bg = g; }
  }
  if (bj < 0){ o = uMode == 0 ? vec4(1.) : vec4(0.); return; }
  if (uMode == 1){ o = vec4(float(bj + 1)/255., best ? 1. : .5, 0., 1.); return; }
  if (uMode == 2){ o = vec4(float(bj), bv, best ? 1. : 0., 1.); return; }
  float t = 1.;
  if (uMetric != 2){
    float g = bg - (uMetric == 1 ? lm : 0.);
    if (!best) g = -g;
    if (uAnn == 1) g /= max(yrs, uMinYr);
    t = uTmin + (1. - uTmin)*clamp(g/uLmax, 0., 1.);
  }
  if (uHl >= 0) t = bj == uHl ? 1. : t*.35;
  o = vec4(mix(vec3(1.), uCol[bj], t), 1.);
}`

function drawGrid(sec, w){
  var n = S.n, dates = S.dates, stocks = S.stocks, sp = S.sp, ns = stocks.length, isPhone = w < 600

  var ctl = sec.select('.controls')
  if (S.metric != 'tr' && !ctl.selectAll('button').size()){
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

  var sel = sec.select('.chart').html('')
  var mg = {left: isPhone ? 40 : 66, right: 10, top: 22, bottom: 36}
  // wide screens put the notes and legend in a column beside the square. The square fits in the
  // window under the sticky line strip, so the strip, the square and its axes are all on screen at once
  var sideW = w >= 1100 ? 380 : 0, cw = w - sideW
  sec.select('.gwrap').classed('side', !!sideW)
  sec.select('.gside').st({width: sideW ? sideW + 'px' : ''})
  var stripH = d3.select('.c-lines').node().offsetHeight + sec.select('h3').node().offsetHeight + 22
  var side = Math.floor(Math.min(cw - mg.left - mg.right, 1700, Math.max(isPhone ? 240 : 420, window.innerHeight - stripH - mg.top - mg.bottom - 8)))
  var ox = sideW ? 0 : Math.max(0, Math.floor((cw - mg.left - mg.right - side)/2))
  var dpr = window.devicePixelRatio || 1, W = Math.round(side*dpr)
  sel.st({height: side + mg.top + mg.bottom + 'px'})
  var canvas = sel.append('canvas').at({width: W, height: W})
    .st({left: mg.left + ox + 'px', top: mg.top + 'px', width: side + 'px', height: side + 'px'})
  var svg = sel.append('svg').at({width: cw, height: side + mg.top + mg.bottom})
    .st({position: 'relative'}).append('g').translate([mg.left + ox, mg.top])
  var axG = svg.append('g.axis')
  svg.append('text.axis-label').at({x: side, y: side + 30, textAnchor: 'end'}).text('Bought (best) · sold (worst) →')
  svg.append('text.axis-label').at({x: -6, y: -10, textAnchor: 'start'}).text('↑ Sold (best) · bought (worst)')
  svg.append('path').at({d: 'M0,' + side + 'L' + side + ',0', stroke: '#fff', strokeWidth: 1.5})
  svg.append('text.label.half').at({x: 10, y: 22}).st({fontSize: isPhone ? 13 : 16, fontWeight: 700}).text('Best stock')
  svg.append('text.label.half').at({x: side - 10, y: side - 12, textAnchor: 'end'}).st({fontSize: isPhone ? 13 : 16, fontWeight: 700}).text('Worst stock')
  var findG = svg.append('g').at({'pointer-events': 'none'})
  var markG = svg.append('g').at({'pointer-events': 'none'})
  var buyCol = markG.append('path').at({stroke: '#000', strokeWidth: 1, fill: 'none'})
  var cellB = markG.append('rect').at({fill: 'none', stroke: '#000', strokeWidth: 1.5})
  var cellW = markG.append('rect').at({fill: 'none', stroke: '#000', strokeWidth: 1.5})

  var LMAX = SHADE == 'ann' ? Math.log(3) : Math.log(20), MINYR = 28/365.25, TMIN = .35

  // ---- WebGL setup: textures uploaded once per page, programs per canvas ----
  var gl = canvas.node().getContext('webgl2', {antialias: false, preserveDrawingBuffer: true})
  if (!gl){ sel.append('p').st({color: '#c00'}).text('This chart needs WebGL2.'); return }
  var hasFloatFB = !!gl.getExtension('EXT_color_buffer_float')
  function sh(type, src){ var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(s); return s }
  var prog = gl.createProgram()
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog)
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw gl.getProgramInfoLog(prog)
  gl.useProgram(prog)
  var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  function tex(unit, data, w, h){
    var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, w, h, 0, gl.RED, gl.FLOAT, data)
  }
  // log index (not raw ratios) so float32 keeps precision; prefix sums rebased per row to start near 0
  var sData = new Float32Array(n*ns*3), mData = new Float32Array(n*4)
  for (var j = 0; j < ns; j++) for (var i = 0; i < n; i++){
    var v = stocks[j].v[i]
    sData[j*n + i] = isNaN(v) ? 0 : Math.log(v)
    sData[(ns + j)*n + i] = P.Py[i*ns + j]
    sData[(2*ns + j)*n + i] = P.Pxy[i*ns + j]
  }
  for (var i = 0; i < n; i++){ mData[i] = Math.log(sp.v[i]); mData[n + i] = P.Px[i]; mData[2*n + i] = P.Pxx[i]; mData[3*n + i] = days[i] - days[0] }
  tex(0, sData, n, ns*3); tex(1, mData, n, 4)
  var U = {}
  ;['uS', 'uM', 'uSize', 'uPa', 'uMv', 'uNs', 'uMetric', 'uHl', 'uMode', 'uAnn', 'uSt', 'uCol', 'uLmax', 'uMinYr', 'uTmin'].forEach(k => U[k] = gl.getUniformLocation(prog, k))
  gl.uniform1i(U.uS, 0); gl.uniform1i(U.uM, 1); gl.uniform1i(U.uNs, ns)
  gl.uniform1f(U.uLmax, LMAX); gl.uniform1f(U.uMinYr, MINYR); gl.uniform1f(U.uTmin, TMIN); gl.uniform1i(U.uAnn, SHADE == 'ann' ? 1 : 0)
  var col = new Float32Array(MAXS*3)
  stocks.forEach((s, j) => { var c = d3.rgb(s.color); col.set([c.r/255, c.g/255, c.b/255], j*3) })
  gl.uniform3fv(U.uCol, col)

  // offscreen target for the id pass (legend shares, finding a highlighted company's cells)
  var ID = 512, idFb = gl.createFramebuffer(), idTex = gl.createTexture()
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, idTex)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ID, ID, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  gl.bindFramebuffer(gl.FRAMEBUFFER, idFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, idTex, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  var idPx = new Uint8Array(ID*ID*4)

  // the view: days pa..pb. The top chart's picked range zooms the square to the windows inside it
  var pa = 0, pb = n - 1, mv = n
  function setView(){
    var z = S.zoomSel
    pa = z ? z[0] : 0; pb = z ? z[1] : n - 1
    if (pb - pa < 2){ pb = Math.min(n - 1, pa + 2); pa = pb - 2 }
    mv = pb - pa + 1
  }
  S.gridZoom = function(z){
    var same = (!z && !S.zoomSel) || (z && S.zoomSel && z[0] == S.zoomSel[0] && z[1] == S.zoomSel[1])
    if (same) return
    S.zoomSel = z && z.slice()
    draw()
  }

  function render(mode, size, fb){
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb || null)
    gl.viewport(0, 0, size, size)
    gl.uniform2f(U.uSize, size, size); gl.uniform1f(U.uPa, pa); gl.uniform1f(U.uMv, mv)
    gl.uniform1i(U.uMetric, ['tr', 'ex', 'al'].indexOf(S.metric)); gl.uniform1i(U.uMode, mode)
    gl.uniform1i(U.uHl, S.hl && !S.hl.isSp ? S.hl.idx : -1)
    var st = new Float32Array(MAXS*2)
    stocks.forEach((s, j) => st.set([s.off ? 0 : 1, s.first], j*2))
    gl.uniform2fv(U.uSt, st)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  var keyTimer
  function draw(){
    setView()
    var t0 = performance.now()
    render(0, W)
    S.lastDrawMs = performance.now() - t0
    drawAxes()
    // the id pass reads pixels back, so it waits until the pointer settles
    clearTimeout(keyTimer); keyTimer = setTimeout(idPass, 60)
    // all notes sit in one grid cell, so switching metric never changes the height
    var mn = sec.select('.metric-note')
    if (!mn.selectAll('span').size()) mn.appendMany('span', METRICS).html(d => d.note +
      (d.key == 'al' ? '' : SHADE == 'ann' ? ' Darker cells gained or lost faster per year.' : ' Darker cells gained or lost more in total.'))
    mn.selectAll('span').st({visibility: d => d.key == S.metric ? 'visible' : 'hidden'})
  }

  // id pass: who owns each cell, sampled on a 512 grid, for the legend shares and for finding rare companies
  function idPass(){
    render(1, ID, idFb)
    gl.readPixels(0, 0, ID, ID, gl.RGBA, gl.UNSIGNED_BYTE, idPx)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    var cb = new Float64Array(ns), cw = new Float64Array(ns), tb = 0, tw = 0
    for (var k = 0; k < ID*ID; k++){
      var j = idPx[k*4] - 1
      if (j < 0) continue
      if (idPx[k*4 + 1] > 200){ cb[j]++; tb++ } else { cw[j]++; tw++ }
    }
    drawKey(cb, cw, tb, tw)
    drawFind()
  }

  // a highlighted company's cells get small rings so a few days near the diagonal can still be found
  function drawFind(){
    findG.selectAll('*').remove()
    var hl = S.hl
    if (!hl || hl.isSp) return
    var cs = side/ID, pts = [], seen = new Set()
    for (var r = 0; r < ID; r++) for (var c = 0; c < ID; c++){
      var k = (r*ID + c)*4
      if (idPx[k] - 1 != hl.idx) continue
      var key = Math.floor(c/12) + ',' + Math.floor(r/12)   // one ring per 12-sample block
      if (seen.has(key)) continue
      seen.add(key); pts.push([(c + .5)*cs, side - (r + .5)*cs])
    }
    if (pts.length > 400) return   // a big owner is easy to see already
    findG.appendMany('circle', pts).at({cx: d => d[0], cy: d => d[1], r: 6, fill: 'none', stroke: '#000', strokeWidth: 1.2})
  }

  function drawAxes(){
    var cs = side/mv, d0 = dates[pa], d1 = dates[pb]
    var span = (d1 - d0)/864e5, zoomed = S.zoomSel != null
    var tick = span > 900 ? d3.timeYear : span > 300 ? d3.timeMonth.every(3) : span > 90 ? d3.timeMonth : span > 25 ? d3.timeWeek : d3.timeDay
    var fmt = span > 900 ? (isPhone ? d3.timeFormat('’%y') : d3.timeFormat('%Y')) : span > 90 ? d3.timeFormat(isPhone ? '%b' : '%b %Y') : d3.timeFormat('%b %-d')
    var ts = tick.range(d0, d1).map(t => ({t, a: d3.bisectLeft(dates, t) - pa})).filter(d => d.a >= 0 && d.a < mv)
    if (span > 900 && !zoomed) ts.unshift({t: d0, a: 0})
    var minGap = isPhone ? 30 : 58, kept = []
    ts.forEach(d => { if (!kept.length || (d.a - kept[kept.length - 1].a)*cs >= minGap) kept.push(d) })
    ts = kept
    axG.selectAll('*').remove()
    axG.appendMany('text', ts).at({x: d => d.a*cs, y: side + 14, textAnchor: 'start'}).text(d => fmt(d.t))
    axG.appendMany('path', ts).at({d: d => 'M' + d.a*cs + ',' + side + 'v4', stroke: '#aaa'})
    axG.appendMany('text', ts).at({x: -6, y: d => (mv - d.a)*cs, textAnchor: 'end'}).text(d => fmt(d.t))
    axG.appendMany('path', ts).at({d: d => 'M-4,' + (mv - d.a)*cs + 'h4', stroke: '#aaa'})
  }

  function drawKey(cb, cw, tb, tw){
    var met = S.metric, keyEl = sec.select('.key').html('')
    var head = keyEl.append('div.khead')
    head.append('span').text('Share of the square in view, best / worst. Hover a company to find it, click to take it out.')
    head.append('a.reset').at({href: '#'}).text('reset').st({visibility: S.off.size ? 'visible' : 'hidden'}).on('click', () => {
      d3.event.preventDefault(); stocks.forEach(s => s.off = false); S.toggle(stocks[0], false)
    })
    var ki = keyEl.append('div.kgrid').appendMany('span.ki', stocks)
      .classed('faded', d => S.hl && S.hl != d).classed('off', d => d.off)
      .on('pointerenter', d => { if (!d3.event.shiftKey && d3.event.pointerType != 'touch') S.highlight(d) })
      .on('pointerleave', () => { if (!d3.event.shiftKey) S.highlight(null) })
      .on('click', d => S.toggle(d))
    ki.append('span.sw').st({background: d => d.off ? '#fff' : d.color, borderColor: d => d.color})
    ki.append('span.nm').text(d => d.name)
    ki.append('span.pct').text(d => d.off ? 'off' : fmtShare(cb[d.idx]/tb) + ' / ' + fmtShare(cw[d.idx]/tw))
    var ticks = SHADE == 'ann' ? [[0, '0', '0'], [Math.log(1.5), '+50%', '−33%'], [Math.log(2), '+100%', '−50%'], [Math.log(3), '+200% a year', '−67% a year']]
      : [[0, '0', '0'], [Math.log(2), '+100%', '−50%'], [Math.log(5), '+400%', '−80%'], [Math.log(20), '20x', '−95%']]
    var grey = d3.interpolateRgb('#fff', '#444')
    var shG = keyEl.append('div.shade').st({visibility: met == 'al' ? 'hidden' : 'visible'})
    shG.append('span.kl').text(met == 'ex' ? 'vs S&P' : 'Shade')
    ;[1, 2].forEach(c => {
      var g = shG.append('span.sg')
      g.append('span.kl2').text(c == 1 ? 'best' : 'worst')
      var t = g.appendMany('span.ki', ticks)
      t.append('span.sw').st({background: d => grey(TMIN + (1 - TMIN)*Math.min(1, d[0]/LMAX))})
      t.append('span').text(d => d[c])
    })
  }
  function fmtShare(p){ return !p ? '0' : p < .005 ? '<1%' : d3.format('.0%')(p) }

  S.gridMark = function(buy, sell){
    var m = mv, cs = side/m
    var a = buy == null ? -1 : buy - pa
    if (a < 0 || a >= m){ buyCol.at({d: ''}); cellB.at({width: 0, height: 0}); cellW.at({width: 0, height: 0}); return }
    var x = a*cs + cs/2, yy = (m - 1 - a)*cs + cs/2
    // windows bought that day: the column above the diagonal and the row right of it
    buyCol.at({d: 'M' + x + ',0V' + yy + 'H' + side})
    if (sell == null || sell <= buy){ cellB.at({width: 0, height: 0}); cellW.at({width: 0, height: 0}); return }
    var b = Math.min(sell - pa, m - 1), bs = Math.max(cs, 7)
    cellB.at({x: a*cs + cs/2 - bs/2, y: (m - 1 - b)*cs + cs/2 - bs/2, width: bs, height: bs})
    cellW.at({x: b*cs + cs/2 - bs/2, y: (m - 1 - a)*cs + cs/2 - bs/2, width: bs, height: bs})
  }

  // GPU vs CPU check on random cells of the full square (run from the console: S.checkGrid())
  S.checkGrid = function(N){
    if (!hasFloatFB) return 'no float framebuffer'
    N = N || 1000
    var fb = gl.createFramebuffer(), t = gl.createTexture(), size = 1024
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, size, size, 0, gl.RGBA, gl.FLOAT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    var keep = S.zoomSel; S.zoomSel = null; setView()
    var out = {}, px = new Float32Array(4)
    ;['tr', 'al'].forEach(met => {
      var keepM = S.metric; S.metric = met
      render(2, size, fb)
      var worst, mism = 0, maxErr = 0, maxRel = 0, n2 = 0, mismList = []
      for (var q = 0; q < N; q++){
        var c = Math.floor(Math.random()*size), r = Math.floor(Math.random()*size)
        var X = Math.floor((c + .5)/size*mv), Y = Math.floor((r + .5)/size*mv)
        if (X == Y) continue
        gl.readPixels(c, r, 1, 1, gl.RGBA, gl.FLOAT, px)
        var best = Y > X, a = best ? X : Y, b = best ? Y : X
        var st = []
        for (var j = 0; j < ns; j++) if (stocks[j].first <= a && !stocks[j].off){ var s2 = cellStats(P, a, b, j); s2.j = j; s2.v = met == 'al' ? s2.al : Math.log(1 + s2.R); st.push(s2) }
        st.sort((u, v) => best ? v.v - u.v : u.v - v.v)
        n2++
        if (st[0].j != px[0]){
          var gap = Math.abs(st[0].v - st[1].v)
          mism++; if (mismList.length < 5) mismList.push({a, b, cpu: stocks[st[0].j].t, gpu: stocks[px[0]].t, gap})
        } else { if (Math.abs(st[0].v - px[1]) > maxErr) worst = {a, b, v: st[0].v}; maxErr = Math.max(maxErr, Math.abs(st[0].v - px[1])); maxRel = Math.max(maxRel, Math.abs(st[0].v - px[1])/Math.max(1, Math.abs(st[0].v))) }
      }
      out[met] = {cells: n2, mismatches: mism, maxAbsErr: maxErr, maxRelErr: maxRel, worst, examples: mismList}
      S.metric = keepM
    })
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t)
    S.zoomSel = keep; draw()
    return out
  }

  S.redrawGrid = draw
  S.listeners.push(draw)
  S.onToggle = null
  draw()

  // hover / touch a cell: the same math on the CPU for that one cell. Shift freezes hover.
  var row = (s, v, extra) => '<div><span class="sw" style="background:' + s.color + '"></span>' + s.name + '<span class="num">' + v + (extra || '') + '</span></div>'
  var perYr = (R, yrs) => yrs >= .25 ? ', ' + fmtPct(Math.pow(1 + R, 1/yrs) - 1) + '/yr' : ''
  var raf = 0, lastEv
  function cellAt(p){
    var X = Math.floor(p[0]/side*mv), Y = Math.floor((side - p[1])/side*mv)
    if (X < 0 || X >= mv || Y < 0 || Y >= mv || X == Y) return null
    var best = Y > X
    return {best, a: (best ? X : Y) + pa, b: (best ? Y : X) + pa}
  }
  function rank(c){
    var met = S.metric, st = []
    for (var j = 0; j < ns; j++) if (stocks[j].first <= c.a && !stocks[j].off){ var s2 = cellStats(P, c.a, c.b, j); s2.s = stocks[j]; st.push(s2) }
    var keyf = met == 'al' ? (s2 => s2.al) : (s2 => s2.R)
    st.sort((u, v) => c.best ? keyf(v) - keyf(u) : keyf(u) - keyf(v))
    return st
  }
  function inspect(){
    if (d3.event.shiftKey) return
    lastEv = {pageX: d3.event.pageX, pageY: d3.event.pageY, pointerType: d3.event.pointerType, p: d3.mouse(canvas.node())}
    if (!raf) raf = requestAnimationFrame(() => { raf = 0; show(lastEv) })
  }
  function show(ev){
    var c = cellAt(ev.p)
    if (!c){ leave(); return }
    var met = S.metric, ia = c.a, ib = c.b, yrs = (days[ib] - days[ia])/365.25
    var st = rank(c)
    if (!st.length){ leave(); return }
    var Rm = st[0].Rm
    var html = '<div class="t-head"><b style="color:#000">' + (c.best ? 'Best' : 'Worst') + ' stock</b><br>bought ' + fmtDay(dates[ia]) + '<br>sold ' + fmtDay(dates[ib]) + ' (' +
      (yrs < 1 ? Math.round(yrs*365.25) + ' days' : d3.format('.1f')(yrs) + ' years') + ')</div>'
    st.slice(0, 2).forEach(s2 => {
      if (met == 'tr') html += row(s2.s, fmtPct(s2.R), perYr(s2.R, yrs))
      else if (met == 'ex') html += row(s2.s, fmtPct(s2.R - Rm), ' vs S&amp;P')
      else html += row(s2.s, fmtPct(s2.al), ' alpha') + '<div class="sub">return ' + fmtPct(s2.R) + ', beta ' + d3.format('.2f')(s2.beta) + '</div>'
    })
    html += row(sp, fmtPct(Rm), met == 'tr' ? perYr(Rm, yrs) : '')
    // the panel snaps to the far corner of the other half, so it never chases the pointer
    var r = canvas.node().getBoundingClientRect(), px = r.left + scrollX, py = r.top + scrollY
    if (c.best) S.showTipAt(html, px + r.width - 10, py + r.height - 34, 1, 1)
    else S.showTipAt(html, px + 10, py + 34, 0, 0)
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
      var c = cellAt(d3.mouse(this))
      if (!c) return
      var st = rank(c)
      if (st.length){ S.toggle(st[0].s); show(lastEv) }
    })
    .on('pointerleave', () => { if (d3.event.pointerType != 'touch' && !d3.event.shiftKey){ cancelAnimationFrame(raf); raf = 0; leave() } })
}
