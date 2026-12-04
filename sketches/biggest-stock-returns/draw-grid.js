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
uniform vec2 uSize; uniform float uVx, uVy, uVs; uniform int uN, uNs, uMetric, uHl, uMode, uAnn;
uniform vec2 uSt[${MAXS}];    // x: on, y: first listed day
uniform vec3 uCol[${MAXS}];
uniform float uLmax, uMinYr, uTmin;
out vec4 o;
float S(int d, int r){ return texelFetch(uS, ivec2(d, r), 0).r; }
float M(int d, int r){ return texelFetch(uM, ivec2(d, r), 0).r; }
void main(){
  int X = int(floor(uVx + gl_FragCoord.x/uSize.x*uVs)), Y = int(floor(uVy + gl_FragCoord.y/uSize.y*uVs));
  if (X < 0 || Y < 0 || X >= uN || Y >= uN){ o = uMode == 0 ? vec4(.96, .96, .96, 1.) : vec4(0.); return; }
  if (X == Y){ o = uMode == 0 ? vec4(1.) : vec4(0.); return; }
  bool best = Y > X;
  int a = best ? X : Y, b = best ? Y : X;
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
  var xTitle = svg.append('text.axis-label').at({x: side, y: side + 30, textAnchor: 'end'})
  var yTitle = svg.append('text.axis-label').at({x: -6, y: -10, textAnchor: 'start'})
  svg.append('clipPath#sq-clip').append('rect').at({width: side, height: side})
  var clipG = svg.append('g').at({'clip-path': 'url(#sq-clip)'})
  var diag = clipG.append('path').at({stroke: '#fff', strokeWidth: 1.5})
  var bestLabel = svg.append('text.label.half').at({x: 10, y: 22}).st({fontSize: isPhone ? 13 : 16, fontWeight: 700}).text('Best stock')
  var worstLabel = svg.append('text.label.half').at({x: side - 10, y: side - 12, textAnchor: 'end'}).st({fontSize: isPhone ? 13 : 16, fontWeight: 700}).text('Worst stock')
  var findG = clipG.append('g').at({'pointer-events': 'none'})
  var regionG = clipG.append('g.regions').at({'pointer-events': 'none'})
  var markG = clipG.append('g').at({'pointer-events': 'none'})
  // back to the full square (also Esc); sits over the square's corner so it never moves anything
  var resetBtn = sel.append('button.sq-reset').text('Reset zoom').st({left: mg.left + ox + side - 4 + 'px', top: mg.top + 4 + 'px', visibility: 'hidden'})
    .on('click', () => { setFull(); sync(); draw() })
  // a click on the square takes the best company out; this puts it back
  var undoStock = null
  var undoBtn = sel.append('button.sq-reset.sq-undo').st({left: mg.left + ox + 4 + 'px', top: mg.top + side - 25 + 'px', visibility: 'hidden'})
    .on('click', () => { var s = undoStock; undoStock = null; if (s) S.toggle(s, false) })
  // the wheel only zooms with ctrl or cmd, or after a press on the square; otherwise it scrolls the page
  var hint = sel.append('div.wheel-hint').text(isPhone ? 'Pinch to zoom' : 'Pinch or ctrl + scroll to zoom').st({left: mg.left + ox + side/2 + 'px', top: mg.top + side/2 + 'px'})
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
  ;['uS', 'uM', 'uSize', 'uVx', 'uVy', 'uVs', 'uN', 'uNs', 'uMetric', 'uHl', 'uMode', 'uAnn', 'uSt', 'uCol', 'uLmax', 'uMinYr', 'uTmin'].forEach(k => U[k] = gl.getUniformLocation(prog, k))
  gl.uniform1i(U.uS, 0); gl.uniform1i(U.uM, 1); gl.uniform1i(U.uNs, ns); gl.uniform1i(U.uN, n)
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

  // the view, like a map: the day at the left edge (vx), at the bottom edge (vy) and the number of days
  // across (vs). Dragging, wheel, pinch and double-click change only these, which are shader uniforms
  var vx = 0, vy = 0, vs = n, MINVS = Math.max(3, side/20)
  var dayX = d => (d - vx)/vs*side, dayY = d => side - (d - vy)/vs*side
  function clampView(){
    vs = Math.max(MINVS, Math.min(n, vs))
    vx = Math.max(0, Math.min(n - vs, vx)); vy = Math.max(0, Math.min(n - vs, vy))
    // within 12 px of the diagonal the view snaps onto it, so the strip shows one range
    if (Math.abs(vy - vx)*side/vs < 12) vx = vy = (vx + vy)/2
  }
  function setFull(){ vx = vy = 0; vs = n }
  if (S.zoomView){ vx = S.zoomView.vx; vy = S.zoomView.vy; vs = S.zoomView.vs; clampView() }
  // the strip gets the days on each axis: one band on the diagonal, a second (y) range when panned off it
  function sync(){
    var r = v0 => [Math.max(0, Math.floor(v0)), Math.min(n - 1, Math.ceil(v0 + vs) - 1)]
    S.zoomView = vs >= n - .5 ? null : {vx, vy, vs, x: r(vx), y: vx == vy ? null : r(vy)}
    if (S.linesSel) S.linesSel(S.zoomView)
  }
  // the strip's range sets the x axis; keepOff keeps the square's distance from the diagonal
  S.gridZoom = function(z, keepOff){
    var V = S.zoomView
    if (!z && !V) return
    if (z && V && z[0] == V.x[0] && z[1] == V.x[1] && keepOff == !!V.y) return
    if (z){ var off = keepOff && V ? vy - vx : 0; vs = z[1] - z[0] + 1; vx = z[0]; vy = z[0] + off; clampView() } else setFull()
    draw(); sync()
  }

  function render(mode, size, fb){
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb || null)
    gl.viewport(0, 0, size, size)
    gl.uniform2f(U.uSize, size, size); gl.uniform1f(U.uVx, vx); gl.uniform1f(U.uVy, vy); gl.uniform1f(U.uVs, vs)
    gl.uniform1i(U.uMetric, ['tr', 'ex', 'al'].indexOf(S.metric)); gl.uniform1i(U.uMode, mode)
    gl.uniform1i(U.uHl, S.hl && !S.hl.isSp ? S.hl.idx : -1)
    var st = new Float32Array(MAXS*2)
    stocks.forEach((s, j) => st.set([s.off ? 0 : 1, s.first], j*2))
    gl.uniform2fv(U.uSt, st)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  var keyTimer
  function draw(){
    var t0 = performance.now()
    render(0, W)
    S.lastDrawMs = performance.now() - t0
    drawAxes()
    diag.at({d: 'M' + dayX(0) + ',' + dayY(0) + 'L' + dayX(n) + ',' + dayY(n)})
    resetBtn.st({visibility: vs < n - .5 ? 'visible' : 'hidden'})
    if (undoStock && !undoStock.off) undoStock = null
    undoBtn.text(undoStock ? undoStock.name + ' off · undo' : '').st({visibility: undoStock ? 'visible' : 'hidden'})
    // each half's label only while some of that half is in view
    bestLabel.st({visibility: vy + vs > vx + 1 ? 'visible' : 'hidden'})
    worstLabel.st({visibility: vx + vs > vy + 1 ? 'visible' : 'hidden'})
    // the id pass reads pixels back, so it waits until drawing has been idle for 200 ms
    clearTimeout(keyTimer); keyTimer = setTimeout(idPass, 200)
    // region labels fade while the view or the set of companies is changing, then come back placed afresh
    if (viewKey() != labeledKey) regionG.st({opacity: 0})
    // all notes sit in one grid cell, so switching metric never changes the height
    var mn = sec.select('.metric-note')
    if (!mn.selectAll('span').size()) mn.appendMany('span', METRICS).html(d => d.note +
      (d.key == 'al' ? '' : SHADE == 'ann' ? ' Darker cells gained or lost faster per year.' : ' Darker cells gained or lost more in total.'))
    mn.selectAll('span').st({visibility: d => d.key == S.metric ? 'visible' : 'hidden'})
  }

  // id pass: who owns each cell, sampled on a 512 grid, for the legend shares and for finding rare companies
  function idPass(){
    if ((press && press.moved) || pinch){ keyTimer = setTimeout(idPass, 200); return }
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
    var k = viewKey()
    if (k != labeledKey){ labeledKey = k; drawRegions() }
    regionG.st({opacity: 1})
  }

  // company names written inside their regions. The id pass is grouped into connected regions (per
  // company and half); each name goes at the region's deepest point (a chamfer distance transform),
  // in the biggest size whose box stays inside the region, biggest regions first, never overlapping.
  // Positions are kept in day units, and a name stays where it was while its region still holds it.
  var labeledKey = null, prevLabels = new Map()
  var measure = document.createElement('canvas').getContext('2d')
  function viewKey(){ return [vx, vy, vs, S.metric, stocks.filter(s => s.off).map(s => s.t)].join() }
  // the corner 'Best stock' and 'Worst stock' labels, so company names keep clear of them
  function halfBoxes(){
    return [bestLabel, worstLabel].filter(l => l.style('visibility') != 'hidden').map(l => {
      var b = l.node().getBBox(); return [b.x - 4, b.y - 4, b.x + b.width + 4, b.y + b.height + 4]
    })
  }
  function drawRegions(){
    var G = 256, cp = side/G, N = G*G, key = new Int32Array(N), dist = new Float32Array(N), comp = new Int32Array(N).fill(-1)
    for (var r = 0; r < G; r++) for (var c = 0; c < G; c++){
      var k = ((r*2 + 1)*ID + c*2 + 1)*4, j = idPx[k] - 1
      key[r*G + c] = j < 0 ? 0 : (j + 1)*2 + (idPx[k + 1] > 200 ? 1 : 0)
    }
    // chamfer distance (in cells) to the nearest cell of another region or the edge
    var D = (r, c) => r < 0 || c < 0 || r >= G || c >= G ? 0 : dist[r*G + c]
    for (var r = 0; r < G; r++) for (var c = 0; c < G; c++){
      var i = r*G + c
      dist[i] = !key[i] ? 0 : Math.min(D(r - 1, c) + 1, D(r, c - 1) + 1, D(r - 1, c - 1) + 1.4, D(r - 1, c + 1) + 1.4)
      if (key[i] && (r && key[i - G] != key[i] || c && key[i - 1] != key[i])) dist[i] = Math.min(dist[i], 1)
    }
    for (var r = G - 1; r >= 0; r--) for (var c = G - 1; c >= 0; c--){
      var i = r*G + c
      if (!key[i]) continue
      dist[i] = Math.min(dist[i], D(r + 1, c) + 1, D(r, c + 1) + 1, D(r + 1, c + 1) + 1.4, D(r + 1, c - 1) + 1.4)
      if (r < G - 1 && key[i + G] != key[i] || c < G - 1 && key[i + 1] != key[i]) dist[i] = Math.min(dist[i], 1)
    }
    // connected regions and their deepest cell
    var regions = [], q = new Int32Array(N)
    for (var i0 = 0; i0 < N; i0++){
      if (!key[i0] || comp[i0] >= 0) continue
      var id = regions.length, qh = 0, qt = 0, best = i0, size = 0
      comp[i0] = id; q[qt++] = i0
      while (qh < qt){
        var i = q[qh++]; size++
        if (dist[i] > dist[best]) best = i
        var r = (i/G) | 0, c = i % G
        ;[[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(([rr, cc]) => {
          if (rr < 0 || cc < 0 || rr >= G || cc >= G) return
          var ii = rr*G + cc
          if (comp[ii] < 0 && key[ii] == key[i0]){ comp[ii] = id; q[qt++] = ii }
        })
      }
      regions.push({id, key: key[i0], size, best})
    }
    regions.sort((a, b) => b.size - a.size)
    var maxFs = isPhone ? 16 : 24, count = {}, placed = halfBoxes(), labels = [], next = new Map()
    var fits = (cell, id, w, h) => {
      var r = (cell/G) | 0, c = cell % G, bw = Math.ceil(w/2/cp), bh = Math.ceil(h/2/cp)
      if (r - bh < 0 || r + bh >= G || c - bw < 0 || c + bw >= G) return false
      for (var rr = r - bh; rr <= r + bh; rr++) for (var cc = c - bw; cc <= c + bw; cc++) if (comp[rr*G + cc] != id) return false
      return true
    }
    regions.forEach(rg => {
      if (rg.size*cp*cp < 150) return
      var s = stocks[(rg.key >> 1) - 1], name = s.t, lk = s.t + (rg.key & 1 ? 'B' : 'W')
      // at most two names per company and half, so a patchy company isn't written everywhere
      if ((count[lk] = (count[lk] || 0)) >= 2) return
      // the cell holding this name's previous spot, if it is still inside this region
      var prev = prevLabels.get(lk), prevCell = -1
      if (prev){
        var pc = Math.floor((prev.dx - vx)/vs*G), pr = Math.floor((prev.dy - vy)/vs*G)
        if (pc >= 0 && pr >= 0 && pc < G && pr < G && comp[pr*G + pc] == rg.id) prevCell = pr*G + pc
      }
      // size follows the region: about a third of its inscribed height, 9 to 24 px, stepping down until it fits
      var fs0 = Math.round(Math.max(9, Math.min(maxFs, .35*2*dist[rg.best]*cp)))
      for (var fs = fs0; fs >= 9; fs--){
        measure.font = '600 ' + fs + 'px -apple-system, Helvetica, Arial, sans-serif'
        var w = measure.measureText(name).width + 6, h = fs*1.15
        if (2*dist[rg.best]*cp < h) continue
        var cell = prevCell >= 0 && fits(prevCell, rg.id, w, h) ? prevCell : fits(rg.best, rg.id, w, h) ? rg.best : -1
        if (cell < 0) continue
        var x = (cell % G + .5)*cp, y = side - (((cell/G) | 0) + .5)*cp
        var box = [x - w/2, y - h/2, x + w/2, y + h/2]
        if (placed.some(b => b[0] < box[2] && box[0] < b[2] && b[1] < box[3] && box[1] < b[3])) return
        placed.push(box); count[lk]++
        labels.push({name, x, y, fs})
        if (!next.has(lk)) next.set(lk, {dx: vx + x/side*vs, dy: vy + (side - y)/side*vs, fs})
        return
      }
    })
    prevLabels = next
    regionG.selectAll('*').remove()
    regionG.appendMany('text.rlabel', labels).at({x: d => d.x, y: d => d.y, dy: '.35em', textAnchor: 'middle'})
      .st({fontSize: d => d.fs + 'px'}).text(d => d.name)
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

  // both axes share one tick step, picked from the days in view. Thinning keeps every step-th tick
  // counted from a fixed calendar origin, so panning never swaps which dates are labelled
  function drawAxes(){
    var span = vs*365.25/252
    var kind = span > 900 ? 'y' : span > 300 ? 'q' : span > 90 ? 'm' : span > 25 ? 'w' : 'd'
    var tick = {y: d3.timeYear, q: d3.timeMonth.every(3), m: d3.timeMonth, w: d3.timeWeek, d: d3.timeDay}[kind]
    var fmt = kind == 'y' ? d3.timeFormat(isPhone ? '\u2019%y' : '%Y') : kind == 'q' || kind == 'm' ? d3.timeFormat(isPhone ? '%b \u2019%y' : '%b %Y') : d3.timeFormat('%b %-d')
    var minGap = kind == 'y' && isPhone ? 30 : isPhone ? 50 : 62
    var unit = {y: 250, q: 61, m: 19, w: 4, d: 1}[kind]   // fewest trading days between two ticks
    var step = Math.max(1, Math.ceil(minGap/(unit*side/vs)))
    var ord = d => kind == 'd' ? d.i : kind == 'w' ? d3.timeWeek.count(dates[0], d.t) : kind == 'y' ? d.t.getFullYear()
      : (d.t.getFullYear()*12 + d.t.getMonth())/(kind == 'q' ? 3 : 1)
    function ticks(v0, pos){
      var i0 = Math.max(0, Math.ceil(v0)), i1 = Math.min(n - 1, Math.floor(v0 + vs))
      if (i1 <= i0) return []
      var ts = tick.range(dates[i0], +dates[i1] + 1).map(t => ({t, i: d3.bisectLeft(dates, t)})).filter(d => d.i >= i0 && d.i <= i1)
      if (i0 == 0 && kind == 'y') ts.unshift({t: dates[0], i: 0})
      ts = ts.filter(d => Math.round(ord(d)) % step == 0)
      ts.forEach(d => d.p = pos(d.i))
      return ts
    }
    var tx = ticks(vx, dayX), ty = ticks(vy, dayY)
    axG.selectAll('*').remove()
    // x labels start at their tick; one that would run past the margin is left out, not moved
    axG.appendMany('text', tx).at({x: d => d.p, y: side + 14, textAnchor: 'start'}).text(d => fmt(d.t))
      .st({visibility: function(d){ return d.p + this.getComputedTextLength() > side + mg.right ? 'hidden' : 'visible' }})
    axG.appendMany('path', tx).at({d: d => 'M' + d.p + ',' + side + 'v4', stroke: '#aaa'})
    axG.appendMany('text', ty.filter(d => d.p > 7)).at({x: -6, y: d => d.p, dy: '.33em', textAnchor: 'end'}).text(d => fmt(d.t))
    axG.appendMany('path', ty).at({d: d => 'M-4,' + d.p + 'h4', stroke: '#aaa'})
    // day and week labels have no year, so the axis titles carry it
    function yrs(v0){
      var a = dates[Math.max(0, Math.ceil(v0))].getFullYear(), b = dates[Math.min(n - 1, Math.floor(v0 + vs))].getFullYear()
      return kind == 'w' || kind == 'd' ? ', ' + (a == b ? a : a + '–' + b) : ''
    }
    xTitle.text('Bought (best) · sold (worst)' + yrs(vx) + ' →')
    yTitle.text('↑ Sold (best) · bought (worst)' + yrs(vy))
  }

  function drawKey(cb, cw, tb, tw){
    var met = S.metric, keyEl = sec.select('.key').html('')
    var head = keyEl.append('div.khead')
    head.append('span').text('Share of the square in view, best / worst. Hover a company to find it, click to take it out.')
    var short = {JNJ: 'J&J', PG: 'P&G', BAC: 'BofA'}
    head.append('a.reset').at({href: '#'}).text('reset').st({visibility: S.off.size ? 'visible' : 'hidden'}).on('click', () => {
      d3.event.preventDefault(); stocks.forEach(s => s.off = false); S.toggle(stocks[0], false)
    })
    var ki = keyEl.append('div.kgrid').appendMany('span.ki', stocks)
      .classed('faded', d => S.hl && S.hl != d).classed('off', d => d.off)
      .on('pointerenter', d => { if (!d3.event.shiftKey && d3.event.pointerType != 'touch') S.highlight(d) })
      .on('pointerleave', () => { if (!d3.event.shiftKey) S.highlight(null) })
      .on('click', d => S.toggle(d))
    ki.append('span.sw').st({background: d => d.off ? '#fff' : d.color, borderColor: d => d.color})
    ki.append('span.nm').text(d => short[d.t] || d.name)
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
    if (buy == null){ buyCol.at({d: ''}); cellB.at({width: 0, height: 0}); cellW.at({width: 0, height: 0}); return }
    var x = dayX(buy + .5), yy = dayY(buy + .5)
    // windows bought that day: the column above the diagonal and the row right of it
    buyCol.at({d: 'M' + x + ',0V' + yy + 'H' + side})
    if (sell == null || sell <= buy){ cellB.at({width: 0, height: 0}); cellW.at({width: 0, height: 0}); return }
    var bs = Math.max(side/vs, 7)
    cellB.at({x: dayX(buy + .5) - bs/2, y: dayY(sell + .5) - bs/2, width: bs, height: bs})
    cellW.at({x: dayX(sell + .5) - bs/2, y: dayY(buy + .5) - bs/2, width: bs, height: bs})
  }

  // GPU vs CPU check on random cells of the full square (run from the console: S.checkGrid())
  S.checkGrid = function(N){
    if (!hasFloatFB) return 'no float framebuffer'
    N = N || 1000
    var fb = gl.createFramebuffer(), t = gl.createTexture(), size = 1024
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, size, size, 0, gl.RGBA, gl.FLOAT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
    var keep = [vx, vy, vs]; setFull()
    var out = {}, px = new Float32Array(4)
    ;['tr', 'al'].forEach(met => {
      var keepM = S.metric; S.metric = met
      render(2, size, fb)
      var worst, mism = 0, maxErr = 0, maxRel = 0, n2 = 0, mismList = []
      for (var q = 0; q < N; q++){
        var c = Math.floor(Math.random()*size), r = Math.floor(Math.random()*size)
        var X = Math.floor((c + .5)/size*vs), Y = Math.floor((r + .5)/size*vs)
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
    vx = keep[0]; vy = keep[1]; vs = keep[2]; draw()
    return out
  }

  S.redrawGrid = draw
  S.listeners.push(draw)
  S.onToggle = null
  draw()

  // hover / touch a cell: the same math on the CPU for that one cell. Shift freezes hover.
  var row = (s, v, extra) => '<div><span class="sw" style="background:' + s.color + '"></span>' + s.name + '<span class="num">' + v + (extra || '') + '</span></div>'
  var perYr = (R, yrs) => yrs >= 1 ? ', ' + fmtPct(Math.pow(1 + R, 1/yrs) - 1) + '/yr' : ''
  var raf = 0, lastEv, shown = null, tipR = null, tipB = null
  function cellAt(p){
    var X = Math.floor(vx + p[0]/side*vs), Y = Math.floor(vy + (side - p[1])/side*vs)
    if (X < 0 || X >= n || Y < 0 || Y >= n || X == Y) return null
    var best = Y > X
    return {best, a: best ? X : Y, b: best ? Y : X}
  }
  function rank(c){
    var met = S.metric, st = []
    for (var j = 0; j < ns; j++) if (stocks[j].first <= c.a && !stocks[j].off){ var s2 = cellStats(P, c.a, c.b, j); s2.s = stocks[j]; st.push(s2) }
    var keyf = met == 'al' ? (s2 => s2.al) : (s2 => s2.R)
    st.sort((u, v) => c.best ? keyf(v) - keyf(u) : keyf(u) - keyf(v))
    return st
  }
  function show(ev){
    var c = cellAt(ev.p)
    if (!c){ leave(); return }
    var met = S.metric, ia = c.a, ib = c.b, yrs = (days[ib] - days[ia])/365.25
    var st = rank(c)
    if (!st.length){ leave(); return }
    var Rm = st[0].Rm
    var nd = Math.round(yrs*365.25)
    var html = '<div class="t-head"><b style="color:#000">' + (c.best ? 'Best' : 'Worst') + ' stock</b><br>bought ' + fmtDay(dates[ia]) + '<br>sold ' + fmtDay(dates[ib]) + ' (' +
      (yrs < 1 ? nd + (nd == 1 ? ' day' : ' days') : d3.format('.1f')(yrs) + ' years') + ')</div>'
    st.slice(0, 2).forEach(s2 => {
      if (met == 'tr') html += row(s2.s, fmtPct(s2.R), perYr(s2.R, yrs))
      else if (met == 'ex') html += row(s2.s, fmtPct(s2.R - Rm), ' vs S&amp;P')
      else html += row(s2.s, fmtPct(s2.al), ' alpha') + '<div class="sub">return ' + fmtPct(s2.R) + ', beta ' + d3.format('.2f')(s2.beta) + '</div>'
    })
    html += row(sp, fmtPct(Rm), met == 'tr' ? perYr(Rm, yrs) : '')
    // the panel never chases the pointer: beside the square when there is room, in the half away from
    // the tap on phones, otherwise in the corner away from the pointer, moving only once the pointer crosses into the far third
    var r = canvas.node().getBoundingClientRect(), px = r.left + scrollX, py = r.top + scrollY, TW = 230
    if (document.documentElement.clientWidth - r.right >= TW + 28) S.showTipAt(html, px + side + 16, py, 0, 0)
    else if (isPhone) S.showTipAt(html, px + side/2, ev.p[1] < side/2 ? py + side - 34 : py + 34, .5, ev.p[1] < side/2 ? 1 : 0)
    else {
      var p = ev.p
      if (tipR == null){ tipR = p[0] < side/2; tipB = p[1] < side/2 }
      if (p[0] < side/3) tipR = true; else if (p[0] > side*2/3) tipR = false
      if (p[1] < side/3) tipB = true; else if (p[1] > side*2/3) tipB = false
      S.showTipAt(html, tipR ? px + side - 10 : px + 10, tipB ? py + side - 34 : py + 34, tipR ? 1 : 0, tipB ? 1 : 0)
    }
    shown = c
    S.gridMark(ia, ib)
    S.setWindow(ia, ib, st.slice(0, 2).map(s2 => s2.s))
  }
  function leave(){
    S.hideTip(); S.gridMark(null); shown = null
    if (S.setWindow) S.setWindow(null)
  }
  // map-style navigation: drag pans, wheel or pinch zooms around the pointer, double-click zooms in.
  // A press that moves less than 4 px is a click: toggles the company (mouse) or inspects (touch)
  var cn = canvas.node(), ptrs = new Map(), press = null, pinch = null, drawRaf = 0, clickTimer
  function redraw(){ if (!drawRaf) drawRaf = requestAnimationFrame(() => { drawRaf = 0; draw(); sync() }) }
  function local(ev){ var r = cn.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top] }
  function zoomAt(p, f){
    var dx = vx + p[0]/side*vs, dy = vy + (side - p[1])/side*vs
    vs = Math.max(MINVS, Math.min(n, vs*f))
    vx = dx - p[0]/side*vs; vy = dy - (side - p[1])/side*vs
    clampView(); redraw()
  }
  var engaged = false
  cn.addEventListener('pointerdown', ev => {
    ptrs.set(ev.pointerId, local(ev))
    if (ev.pointerType != 'touch') engaged = true
    try { cn.setPointerCapture(ev.pointerId) } catch (e){}
    if (ptrs.size == 2){
      var q = [...ptrs.values()]
      pinch = {d: Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) || 1, vs: vs, mid: [(q[0][0] + q[1][0])/2, (q[0][1] + q[1][1])/2], vx: vx, vy: vy}
      press = null; leave(); return
    }
    press = {p: local(ev), vx: vx, vy: vy, moved: false, touch: ev.pointerType == 'touch', shift: ev.shiftKey}
  })
  cn.addEventListener('pointermove', ev => {
    if (ptrs.has(ev.pointerId)) ptrs.set(ev.pointerId, local(ev))
    if (pinch && ptrs.size == 2){
      var q = [...ptrs.values()], d = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) || 1
      var mid = [(q[0][0] + q[1][0])/2, (q[0][1] + q[1][1])/2]
      var dx = pinch.vx + pinch.mid[0]/side*pinch.vs, dy = pinch.vy + (side - pinch.mid[1])/side*pinch.vs
      vs = Math.max(MINVS, Math.min(n, pinch.vs*pinch.d/d))
      vx = dx - mid[0]/side*vs; vy = dy - (side - mid[1])/side*vs
      clampView(); redraw(); return
    }
    if (press){
      var p = local(ev), ddx = p[0] - press.p[0], ddy = p[1] - press.p[1]
      if (!press.moved && Math.hypot(ddx, ddy) >= 4){ press.moved = true; leave(); cn.style.cursor = 'grabbing' }
      // one finger never pans (the page scrolls instead); two fingers pinch and pan
      if (press.moved && !press.touch){
        vx = press.vx - ddx/side*vs; vy = press.vy + ddy/side*vs
        clampView(); redraw(); return
      }
    }
    if (ev.pointerType != 'touch' && !ev.shiftKey){ lastEv = {pageX: ev.pageX, pageY: ev.pageY, pointerType: ev.pointerType, p: local(ev)}; if (!raf) raf = requestAnimationFrame(() => { raf = 0; show(lastEv) }) }
  })
  function up(ev){
    ptrs.delete(ev.pointerId)
    if (ptrs.size < 2) pinch = null
    var pr = press; press = null; cn.style.cursor = ''
    if (!pr || pr.moved || ev.type == 'pointercancel') return
    lastEv = {pageX: ev.pageX, pageY: ev.pageY, pointerType: ev.pointerType, p: local(ev)}
    if (pr.touch){
      // a second tap on the same cell closes it
      var c0 = cellAt(lastEv.p)
      if (shown && c0 && c0.a == shown.a && c0.b == shown.b) leave(); else show(lastEv)
      return
    }
    if (pr.shift) return
    // wait out a possible double-click before taking the company out
    clearTimeout(clickTimer)
    var c = cellAt(lastEv.p)
    clickTimer = setTimeout(() => { if (!c) return; var st = rank(c); if (st.length){ undoStock = st[0].s; S.toggle(st[0].s); show(lastEv) } }, 250)
  }
  cn.addEventListener('pointerup', up); cn.addEventListener('pointercancel', up)
  cn.addEventListener('dblclick', ev => { clearTimeout(clickTimer); zoomAt(local(ev), .5) })
  cn.addEventListener('wheel', ev => {
    if (!ev.ctrlKey && !ev.metaKey && !engaged){ S.flashHint(hint); return }
    ev.preventDefault()
    zoomAt(local(ev), Math.exp(Math.max(-.5, Math.min(.5, ev.deltaY*(ev.ctrlKey ? .01 : .002)))))
  }, {passive: false})
  cn.addEventListener('pointerleave', ev => { engaged = false; if (ev.pointerType != 'touch' && !ev.shiftKey && !press){ cancelAnimationFrame(raf); raf = 0; leave() } })
  // a tap anywhere off the square closes a tapped cell
  if (S.docDown) document.removeEventListener('pointerdown', S.docDown, true)
  S.docDown = ev => { if (shown && ev.pointerType == 'touch' && ev.target != cn) leave() }
  document.addEventListener('pointerdown', S.docDown, true)
  if (S.escKey) window.removeEventListener('keydown', S.escKey)
  S.escKey = ev => { if (ev.key == 'Escape' && vs < n - .5){ setFull(); sync(); draw() } }
  window.addEventListener('keydown', S.escKey)
}
