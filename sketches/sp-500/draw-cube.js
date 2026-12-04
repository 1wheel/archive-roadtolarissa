// regl/WebGL 3D view of every company-quarter: one pillar per cell, standing on the floor at
//   x = its quarter's column, y = its rank in the quarter by tenure (the heatmap's stack: newest
//   at the front, longest-tenured at the back, grey OG behind them), height z = its tenure.
// Ranks rise with tenure, so each column is a staircase climbing away from the camera and
// plain depth testing shows every pillar's top and the riser above its shorter neighbour.
// Grey (joined by mid-1962) tenure is a lower bound counted from mid-1962; those pillars are
// drawn 10 years taller (OG_PAD), a block behind the rest. Decile lines and numbers use the
// real tenures. Faces are shaded by direction (tops = legend colour, risers and sides darker).
// Orthographic camera with one fixed framing: per layout one scale and one screen spot for a
// fixed rotation centre, shared by every view and every angle between them, fitted once to the
// above, tilted, square-on and side views so the data fits (and clears the caption box). The
// low front view fits that framing too, within the margins, without being part of the fit.
// A flight only turns the chart about that centre, so it never zooms or refits.
// The story (the .cb-step cards in index.html, in a caption box with dots, Back/Next and the
// arrow keys) builds the chart up in eleven steps: the floor and the first quarter, a sweep
// through time, one company (Disney) to show how to read it, the median drawn from near the side,
// the newer half cut away to its face, that face straight on, the other deciles, the class of
// July 1, 1976 and its climb, the grey survivors, then free play. Every step is an absolute state (camera, sweep
// front, line clips, per-group fades, notes), so Back and the dots tween to it from whatever is
// drawn. Drag orbits at every step, also during a sweep. The lit class and the traced or
// hovered company are drawn a second time as thin caps at their tenure in front of
// everything, so they show from the side too.
// Hover = colour-id pick pass into a framebuffer. Phones get one column per year.
window.drawCube = function(data){
  var sel = d3.select('.c-cube .chart').html('')
  if (!sel.node()) return
  var isMobile = util.isMobile(sel)
  cancelAnimationFrame(window.__cubeRaf)   // a flight left running by the previous draw

  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Members by tenure, in 3D')
  var plotSel = sel.append('div.cb-plot')
  function unavailable(msg){ d3.select('.c-cube').classed('cb-js', false); plotSel.html('').append('div.sp-note').text(msg) }
  if (!window.createREGL) return unavailable('regl failed to load')

  // ---- layout (CSS px). World units are CSS px too: X in 0..W, rank Y in 0..H, tenure Z in 0..H ----
  var totalWidth = util.chartWidth(sel)
  var margin = isMobile ? {top: 42, right: 40, bottom: 30, left: 36} : {top: 38, right: 48, bottom: 30, left: 50}
  var W = totalWidth - margin.left - margin.right
  var maxN = d3.max(data.columns, function(c){ return c.length })
  var H = isMobile ? 360 : maxN
  var cvW = totalWidth, cvH = margin.top + H + margin.bottom
  var dpr = window.devicePixelRatio || 1
  var viewW = Math.round(cvW * dpr), viewH = Math.round(cvH * dpr)
  var rowH = H / maxN

  var AGE_MAX = 45
  var maxTen = d3.max(data.rows, function(d){ return d.ten })
  // the grey (joined by mid-1962) firms' tenure is counted from mid-1962, a lower bound. Their
  // pillars are drawn 10 years taller, as if they had joined in mid-1952, so they stand as a
  // block behind everyone counted from their real start. Only the heights: the decile lines and
  // the step numbers use the tenures as in the 2D charts
  var OG_PAD = 10
  var zMax = Math.ceil(maxTen + OG_PAD)
  var zS = d3.scaleLinear().domain([0, zMax]).range([0, H])
  var x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, W])
  var pxYr = x(1) - x(0)

  // ---- columns: every quarter, or on phones the last quarter of each year ----
  var nAll = data.columns.length
  var cols = data.columns.filter(function(c, i){ return !isMobile || (nAll - 1 - i) % 4 === 0 })
  var nQ = cols.length
  var years = cols.map(function(c){ return c.t })
  var edges = new Array(nQ + 1)
  edges[0] = x(years[0]) - (x(years[1]) - x(years[0])) / 2
  for (var i = 1; i < nQ; i++) edges[i] = (x(years[i-1]) + x(years[i])) / 2
  edges[nQ] = x(years[nQ-1]) + (x(years[nQ-1]) - x(years[nQ-2])) / 2
  var t0 = years[0], tEnd = years[nQ - 1], colYrs = years[1] - years[0]

  // ---- per-instance buffers (one box per company-quarter) ----
  var coIdx = {}
  data.spans.forEach(function(s, i){ coIdx[s.key] = i })
  // heatmap order: grey OG on top, then tenure ascending, ties by exit year
  var keyOfRow = function(r){ return r.id + '|' + r.entry_year }
  var zOf = function(row){ return zS(row.ten + (row.og ? OG_PAD : 0)) }
  var srt = cols.map(function(col){
    return col.slice().sort(function(a, b){
      if (a.og !== b.og) return a.og ? 1 : -1
      return (a.ten - b.ten) || (a.exit_year - b.exit_year)
    })
  })
  // each column is born from the one before it: per column, each row's place in it, and the
  // rows of the previous column that are gone from this one (they leave as the column forms)
  var rankIn = srt.map(function(m){ var o = {}; m.forEach(function(row, r){ o[keyOfRow(row)] = r }); return o })
  var gone = srt.map(function(m, ci){
    if (!ci) return []
    return srt[ci - 1].map(function(row, r){ return [row, r] }).filter(function(d){ return rankIn[ci][keyOfRow(d[0])] == null })
  })
  var nCell = 0, nGone = 0
  cols.forEach(function(c, ci){ nCell += c.length; nGone += gone[ci].length })
  var nInst = nCell + nGone
  var aX0 = new Float32Array(nInst), aX1 = new Float32Array(nInst), aY0 = new Float32Array(nInst)
  var aZ = new Float32Array(nInst), aCo = new Float32Array(nInst), aOg = new Float32Array(nInst)
  var aColor = new Float32Array(nInst * 3), aPick = new Uint8Array(nInst * 3)
  // aPrev: the cell's place in the previous column (rank Y, height Z), its kind (0 carried
  // over, 1 newcomer, 2 a leaver's ghost, 3 the first column) and its rank as a share of the
  // column (0 front, 1 back)
  var aPrev = new Float32Array(nInst * 4)
  var instCol = new Uint16Array(nInst), instKey = new Array(nInst), instByKey = {}
  // start of each cell's stint (pre-1962 members: the floor), for the class highlight, and
  // whether the stint is still in, for the grey survivors
  var aEnt = new Float32Array(nInst), aStill = new Float32Array(nInst)
  // the median cut's face: per column, the first cell of the older half (rank ceil(i), i =
  // (n - 1) / 2), outside the grey block and where the median is measured, gets the median
  // line's height and rank coordinate [Z, Y], so the cut face's top edge is the line exactly.
  // -1 elsewhere
  var aFace = new Float32Array(nInst * 2).fill(-1)
  var psByT = {}
  data.pctSeries.forEach(function(d){ psByT[d.t] = d })
  var C76 = [1976.49, 1976.5]   // the stints that joined on July 1, 1976
  var c76Pts = []               // per column, the class's cells: [X, mean Y, Z, t]
  // the cube's own grey, lighter than the 2D charts' GREY_OG: the block stands 10 years
  // above everyone behind the coloured terrain, so it is drawn near-white with faint faces
  // and recedes; its shape still reads from the steps between pillars. While the story is
  // about the grey block it is drawn darker (OG_DARK, full face shading)
  var CUBE_OG = '#e8e8e8', OG_DARK = '#c3c5c8'
  var k = 0
  cols.forEach(function(col, ci){
    var cl = [], m = srt[ci], pm = ci ? srt[ci - 1] : null
    m.forEach(function(row, r){
      var key = keyOfRow(row)
      aX0[k] = edges[ci]; aX1[k] = edges[ci + 1]
      aY0[k] = r * rowH; aZ[k] = zOf(row)
      var pr = ci ? rankIn[ci - 1][key] : null
      aPrev[k*4] = pr != null ? pr * rowH : aY0[k]; aPrev[k*4+1] = pr != null ? zOf(pm[pr]) : aZ[k]
      aPrev[k*4+2] = !ci ? 3 : pr != null ? 0 : 1; aPrev[k*4+3] = r / Math.max(1, m.length - 1)
      aCo[k] = coIdx[key] != null ? coIdx[key] : -1
      aOg[k] = row.og ? 1 : 0
      var c = row.og ? [0, 0, 0] : util.turbo(Math.min(1, row.ten / AGE_MAX))
      aColor[k*3] = c[0]; aColor[k*3+1] = c[1]; aColor[k*3+2] = c[2]
      var id = k + 1
      aPick[k*3] = id & 255; aPick[k*3+1] = (id >> 8) & 255; aPick[k*3+2] = (id >> 16) & 255
      instCol[k] = ci; instKey[k] = key
      ;(instByKey[key] = instByKey[key] || []).push(k)
      var span = data.spanByKey[key]
      aEnt[k] = span ? span.start : util.floor
      aStill[k] = span && span.stillIn ? 1 : 0
      var pc = psByT[col.t], mi = (m.length - 1) / 2
      if (pc && pc.meas.p50 && !row.og && r === Math.ceil(mi - 1e-9)){ aFace[k*2] = zS(pc.p50); aFace[k*2+1] = (mi + 0.5) * rowH }
      if (aEnt[k] >= C76[0] && aEnt[k] <= C76[1]) cl.push(k)
      k++
    })
    if (cl.length) c76Pts.push([(edges[ci] + edges[ci + 1]) / 2,
      d3.mean(cl, function(j){ return aY0[j] }) + rowH / 2, d3.mean(cl, function(j){ return aZ[j] }), years[ci], cl.length])
  })
  // the leavers' ghosts: drawn only while their column forms, never picked (pick id 0)
  cols.forEach(function(col, ci){
    var n1 = srt[ci - 1] ? srt[ci - 1].length : 1
    gone[ci].forEach(function(d){
      var row = d[0], r = d[1]
      aX0[k] = edges[ci]; aX1[k] = edges[ci + 1]
      aY0[k] = r * rowH; aZ[k] = zOf(row); aCo[k] = -1; aOg[k] = row.og ? 1 : 0
      aPrev[k*4] = r * rowH; aPrev[k*4+1] = aZ[k]; aPrev[k*4+2] = 2; aPrev[k*4+3] = r / Math.max(1, n1 - 1)
      var c = row.og ? [0, 0, 0] : util.turbo(Math.min(1, row.ten / AGE_MAX))
      aColor[k*3] = c[0]; aColor[k*3+1] = c[1]; aColor[k*3+2] = c[2]
      instCol[k] = ci; aEnt[k] = -1; aStill[k] = 0
      k++
    })
  })
  // a cell's top centre, and its place in its column's stack as a percentile
  function cellPt(j){ return [(aX0[j] + aX1[j]) / 2, aY0[j] + rowH / 2, aZ[j]] }
  function pctOf(j){ return Math.round(100 * Math.round(aY0[j] / rowH) / (cols[instCol[j]].length - 1)) }

  // unit box template: top (+z) and the four sides; the bottom is never seen (pitch 0..90deg)
  var faces = [[[0,0,1],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]],
               [[0,-1,0],[[0,0,0],[1,0,0],[1,0,1],[0,0,1]]],
               [[0,1,0],[[1,1,0],[0,1,0],[0,1,1],[1,1,1]]],
               [[-1,0,0],[[0,1,0],[0,0,0],[0,0,1],[0,1,1]]],
               [[1,0,0],[[1,0,0],[1,1,0],[1,1,1],[1,0,1]]]]
  var tPos = [], tNrm = []
  faces.forEach(function(f){ [0,1,2,0,2,3].forEach(function(j){ tPos.push(f[1][j]); tNrm.push(f[0]) }) })

  // ---- canvas + svg overlay ----
  var canvasSel = plotSel.append('canvas')
    .at({width: viewW, height: viewH})
    .st({width: cvW + 'px', height: cvH + 'px'})
  var canvas = canvasSel.node()
  var svg = plotSel.append('svg').at({width: cvW, height: cvH})

  if (window.__reglCube){ try { window.__reglCube.destroy() } catch(e){} window.__reglCube = null }
  var regl = null, why = ''
  try {
    regl = window.createREGL({canvas: canvas, pixelRatio: 1, extensions: ['ANGLE_instanced_arrays'],
      attributes: {antialias: true, alpha: false, preserveDrawingBuffer: true}})
  } catch(e){ why = ': ' + e.message }
  if (!regl) return unavailable('WebGL unavailable' + why)
  window.__reglCube = regl
  canvas.addEventListener('webglcontextlost', function(e){ e.preventDefault() })
  canvas.addEventListener('webglcontextrestored', function(){ window.drawCube(data) })

  // ---- the story's traced companies: Disney (class of 1976) and the longest-standing member
  // with a known start (Weyerhaeuser). Looked up in the data; -1 if missing ----
  function inC76(s){ return s && !s.og && s.start >= C76[0] && s.start <= C76[1] }
  var disSpan = data.spans.filter(function(s){ return s.id === 'DIS' && inC76(s) })[0] || null
  var oldSpan = data.spans.filter(function(s){ return s.stillIn && !s.og && !s.afterGrid && instByKey[s.key] })
    .sort(function(a, b){ return a.start - b.start })[0] || null
  var HID = [disSpan ? coIdx[disSpan.key] : -1, oldSpan ? coIdx[oldSpan.key] : -1]

  var inst = function(buf, size){ return {buffer: buf, size: size, divisor: 1} }
  var pickFbo = regl.framebuffer({width: viewW, height: viewH, depth: true})
  var drawBoxes = regl({
    vert: [
      'precision highp float;',
      'attribute vec3 aPos, aNrm, aColor, aPick;',
      'attribute vec4 aPrev;',
      'attribute vec2 aFace;',
      'attribute float aX0, aX1, aY0, aZ, aCo, aEnt, aOg, aStill;',
      'uniform mat4 uM;',
      'uniform vec2 uWin, uHid, uHiw, uHik;',
      'uniform vec4 uLv;',
      'uniform vec3 uOgPale, uOgDark;',
      'uniform float uRowH, uDz, uHov, uPick, uCap, uFade, uTx, uRampX, uK1, uClsA, uLy, uYz, uOgTone, uSlideY, uInX, uCut, uCutC, uLf;',
      'varying vec3 vColor;',
      'void main(){',
      // the sweep: each column is born from the one before it as the front uTx comes within
      // uRampX of it (g 0 -> 1). Its leavers' ghosts step out of the old stack and sink away,
      // oldest first; then the companies that stayed slide over from their place and height in
      // the previous column to their new rank, a quarter older; then the newcomers slide in
      // at the front. The first column slides in from the left, back rows first. Not formed
      // yet = not drawn and not pickable
      '  float xc = 0.5 * (aX0 + aX1);',
      '  float g = clamp(1.0 + (uTx - xc) / uRampX, 0.0, 1.0);',
      '  if (g <= 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '  float kind = aPrev.z, dx = aX1 - aX0, sx = 0.0, wf = 0.0;',
      '  float Y = aY0, Z = aZ;',
      '  if (kind < 0.5){',
      '    float u = smoothstep(0.3, 0.8, g);',
      '    sx = -dx * (1.0 - u); Y = mix(aPrev.x, aY0, u); Z = mix(aPrev.y, aZ, u);',
      '  } else if (kind < 1.5){',
      '    float u = smoothstep(0.65, 1.0, g);',
      '    if (u <= 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '    Y = aY0 - uSlideY * (1.0 - u); wf = 1.0 - u;',
      '  } else if (kind < 2.5){',
      '    float u = clamp((g - 0.35 * (1.0 - aPrev.w)) / 0.45, 0.0, 1.0);',
      '    if (u >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '    u = u * u * (3.0 - 2.0 * u);',
      '    sx = -dx * (1.0 - u); Z = aZ * (1.0 - u); wf = u;',
      '  } else {',
      '    float u = clamp((g - 0.5 * (1.0 - aPrev.w)) / 0.5, 0.0, 1.0);',
      '    if (u <= 0.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '    u = u * u * (3.0 - 2.0 * u);',
      '    sx = -uInX * (1.0 - u); wf = 1.0 - u;',
      '  }',
      // the median cut: the cells in front of the median rank (the newer half) slide forward,
      // sink and fade out, the front rows first, so the half that stays ends in the median
      // face, facing the camera. The face cell takes the median's exact height and rank
      '  float face = step(0.0, aFace.x), yLo = Y;',
      '  if (uCut > 0.0){',
      '    if (aPrev.w < 0.5 - 1e-4){',
      '      float u = clamp((uCut - aPrev.w) / 0.5, 0.0, 1.0);',
      '      if (u >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '      u = u * u * (3.0 - 2.0 * u);',
      '      Y -= uSlideY * 2.0 * u; yLo = Y; Z *= 1.0 - u; wf = max(wf, u);',
      '    } else if (face > 0.5){ Z = mix(Z, aFace.x, uCut); yLo = mix(Y, max(Y, aFace.y), uCut); }',
      '  }',
      // the class cut: everyone but the July 1976 class fades out and sinks to the floor; the
      // class's own pillars never move
      '  if (uCutC > 0.0){',
      '    float inC = step(uWin.x, aEnt) * step(aEnt, uWin.y);',
      '    if (inC < 0.5){',
      '      float u = uCutC;',
      '      if (u >= 1.0){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      '      wf = max(wf, smoothstep(0.0, 0.6, u)); Z *= 1.0 - smoothstep(0.4, 1.0, u);',
      '    }',
      '  }',
      // the lit class: its first year at the level lvC; the rest of its years too, faded in by
      // uClsA (the class's own step), so its colour comes and goes smoothly. And the traced
      // companies (up to their fronts)
      '  float inCls = step(uWin.x, aEnt) * step(aEnt, uWin.y);',
      '  float cLv = mix(max(uLv.w, 1.0 - uClsA), uLv.w, step(xc, uK1));',
      '  float h0 = step(0.0, uHid.x) * step(abs(aCo - uHid.x), 0.5) * step(xc, uHik.x);',
      '  float h1 = step(0.0, uHid.y) * step(abs(aCo - uHid.y), 0.5) * step(xc, uHik.y);',
      '  float hov = (uHov >= 0.0 && abs(aCo - uHov) < 0.5) ? 1.0 : 0.0;',
      // magenta: the hovered company, else the traced one (a hover replaces it)
      // only in the cap pass: the main pass draws its pillars like everyone else's, so the
      // company shows as a thin ribbon at its tenure, not as a wall of whole pillars
      '  float mag = uCap * (uHov >= 0.0 ? hov : max(h0 * uHiw.x, h1 * uHiw.y));',
      // fades: every group has a level (1 = follows the rest); a cell fades by the lowest level
      // among the rest and the groups it belongs to: grey, grey still in, the lit class, the
      // companies in their first year (the front of each column), the traced company
      '  float grp = 1.0;',
      '  grp = min(grp, mix(1.0, uLv.y, aOg));',
      '  grp = min(grp, mix(1.0, uLv.z, aOg * aStill));',
      '  grp = min(grp, mix(1.0, cLv, inCls));',
      '  grp = min(grp, mix(1.0, uLy, (1.0 - aOg) * step(aZ, uYz)));',
      '  grp = min(grp, mix(1.0, uLf, face));',
      '  grp = min(grp, 1.0 - mag);',
      '  float dm = min(uLv.x, grp);',
      // the cap pass draws only the magenta company and the lit class
      '  if (uCap > 0.5 && mag < 0.01 && (inCls < 0.5 || cLv > 0.99)){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }',
      // a pillar from the floor to its tenure (fades never change it); a cap is a uDz-thick slab around the top
      '  float zt = Z;',
      '  float z0 = uCap > 0.5 ? zt - 0.5 * uDz : 0.0, z1 = uCap > 0.5 ? zt + 0.5 * uDz : zt;',
      // the magenta ribbon is a few rows deep, so it reads as a line from above too
      '  float yw = mag > 0.5 ? max(3.0 * uRowH, 2.0) : uRowH;',
      '  float py = face > 0.5 && mag < 0.5 ? mix(yLo, Y + uRowH, aPos.y) : Y + 0.5 * (uRowH - yw) + aPos.y * yw;',
      '  vec3 p = vec3(mix(aX0, aX1, aPos.x) + sx, py, mix(z0, z1, aPos.z));',
      '  gl_Position = uM * vec4(p, 1.0);',
      // tops keep the legend colour; the risers (facing along the rank axis) and the sides
      // (facing along time) are darker, so each step between pillars shows. Grey: pale with a
      // much flatter shade, or darker and fully shaded while it is the subject (uOgTone)
      '  float shade = aNrm.z > 0.5 ? 1.0 : abs(aNrm.y) > 0.5 ? 0.8 : 0.66;',
      '  float ogShade = mix(1.0 - (1.0 - shade) * 0.35, 1.0 - (1.0 - shade) * 0.75, uOgTone);',
      '  vec3 base = aOg > 0.5 ? mix(uOgPale, uOgDark, uOgTone) * ogShade : aColor * shade;',
      // near the side view the cells fade toward white so the decile lines carry the chart
      // (grey less, so its top diagonal still shows); a lit group keeps its colour
      '  float f = max(uFade * (1.0 - 0.45 * aOg) * grp, 0.92 * dm);',
      '  vColor = uPick > 0.5 ? aPick : mix(mix(base, vec3(0.96), max(f, wf)), vec3(1.0, 0.0, 1.0), mag);',
      '}'
    ].join('\n'),
    frag: 'precision highp float; varying vec3 vColor; void main(){ gl_FragColor = vec4(vColor, 1.0); }',
    attributes: {
      aPos: tPos, aNrm: tNrm,
      aX0: inst(regl.buffer(aX0), 1), aX1: inst(regl.buffer(aX1), 1), aY0: inst(regl.buffer(aY0), 1),
      aZ: inst(regl.buffer(aZ), 1), aCo: inst(regl.buffer(aCo), 1),
      aEnt: inst(regl.buffer(aEnt), 1), aOg: inst(regl.buffer(aOg), 1), aStill: inst(regl.buffer(aStill), 1),
      aColor: inst(regl.buffer(aColor), 3), aPrev: inst(regl.buffer(aPrev), 4), aFace: inst(regl.buffer(aFace), 2),
      aPick: {buffer: regl.buffer({data: aPick, type: 'uint8'}), size: 3, normalized: true, divisor: 1}
    },
    uniforms: {
      uM: regl.prop('M'), uHov: regl.prop('hov'), uPick: regl.prop('pick'),
      uCap: regl.prop('cap'), uFade: regl.prop('fade'), uRowH: rowH, uWin: C76, uHid: HID, uYz: zS(1) - 1e-3,
      uOgPale: util.hexRgb(CUBE_OG), uOgDark: util.hexRgb(OG_DARK),
      uTx: function(){ return x(cur.T) }, uRampX: function(){ return Math.max(1e-3, cur.ramp * pxYr) },
      uK1: function(){ return x(K76 + 1) }, uClsA: function(){ return cur.clsA }, uHik: function(){ return [x(cur.KH0), x(cur.KH1)] },
      uHiw: function(){ return [cur.hiW0, cur.hiW1] },
      uLv: function(){ return [cur.lvR, cur.lvOg, cur.lvSv, cur.lvC] }, uLy: function(){ return cur.lvY },
      uCut: function(){ return cur.cut }, uCutC: function(){ return cur.cutC }, uLf: function(){ return cur.lvF },
      // newcomers slide in from this far in front; the first column from this far to the left
      uSlideY: 0.08 * H, uInX: Math.max(12, 2 * pxYr), uOgTone: function(){ return cur.ogTone },
      // the caps: as thick as a column is wide in years (phones: a year), and at least one
      // device px, so from the side the 1976 class draws one unbroken staircase
      uDz: Math.max(zS(isMobile ? 1 : 0.25), 1 / dpr)
    },
    framebuffer: regl.prop('fbo'),
    scissor: {enable: function(c, p){ return !!p.box }, box: function(c, p){ return p.box || {x: 0, y: 0, width: viewW, height: viewH} }},
    depth: {enable: true},
    count: tPos.length,
    instances: nInst,
    primitive: 'triangles'
  })
  // the floor: the ggplot panel grey with white lines every ten years, under the pillars.
  // It carries the first steps, before the cells cover it, and fades to white after
  var drawQuad = regl({
    vert: 'precision highp float; attribute vec2 aP; uniform mat4 uM; uniform vec4 uR; uniform float uZ;' +
      ' void main(){ gl_Position = uM * vec4(mix(uR.x, uR.z, aP.x), mix(uR.y, uR.w, aP.y), uZ, 1.0); }',
    frag: 'precision highp float; uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, 1.0); }',
    attributes: {aP: [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]},
    uniforms: {uM: regl.prop('M'), uR: regl.prop('r'), uZ: regl.prop('z'), uC: regl.prop('c')},
    depth: {enable: true},
    count: 6
  })
  var PANEL = util.hexRgb('#EAECED'), gridYrs = d3.range(1970, 2021, 10)

  // ---- camera: pitch (0 = from above, 90deg = from the side) and yaw around the z axis ----
  var deg = Math.PI / 180
  // tilted: Adam's pick from dragging, time running from the top left toward the viewer, rank
  // receding to the back right, so the deciles read as a fan of ridgelines
  // (phones: a third of a turn less, or the narrow plot squeezes the years together).
  // square: tilted but square on, so a line's falls and rises along time compare fairly.
  // front: lower and square on, so the band of first-year companies along the front shows its width
  var TILT = 63 * deg, YAW_TILT = (isMobile ? -30 : -60) * deg
  var VIEW = {top: [0, 0], tilt: [TILT, YAW_TILT], front: [40 * deg, 0], square: [60 * deg, 0], side: [90 * deg, 0], near: [78 * deg, -6 * deg],
    // the 1976 class, cut out of the rest: half way up and turned, so its pillars stand as a
    // solid wedge climbing back through the ranks. Only the class stands there, so like the
    // front view it fits the shared framing without being part of the fit
    cls: [45 * deg, (isMobile ? -20 : -30) * deg]}
  var view = 'tilt'
  // the rotation centre: toward the back right, where the data's bulk is, so one framing fits
  // the tilted and square views together
  var F0 = [0.7 * W, 0.7 * H, 0.4 * H]
  var plotRect = [margin.left, margin.top, margin.left + W, margin.top + H]
  // the data's outline: the floor, the grey block's top at the left end (it holds nearly every
  // rank in 1962) and the oldest firm at the back right. The front right is about 0 years tall
  var hullPts = [[0,0,0],[0,H,0],[W,0,0],[W,H,0],[0,0,zS(OG_PAD)],[0,H,zS(OG_PAD)],[W,H,H]]
  function dot3(a, b){ return a[0]*b[0] + a[1]*b[1] + a[2]*b[2] }
  // screen right, screen up and depth (away from the camera) as world directions
  function rot(p, y){
    var cp = Math.cos(p), sp = Math.sin(p), cy = Math.cos(y), sy = Math.sin(y)
    return {r: [cy, -sy, 0], u: [sy * cp, cy * cp, sp], d: [sy * sp, cy * sp, -cp]}
  }
  // the largest scale, and the centre's screen spot, at which the outline fits the plot in every
  // view of vs ([pitch, yaw, clear the caption box]) and clears the box where asked. Grid search
  // over the spot, then a local refinement
  function fitFrame(vs, box){
    var V = vs.map(function(v){
      var R = rot(v[0], v[1])
      var pts = hullPts.map(function(h){ var d = [h[0] - F0[0], h[1] - F0[1], h[2] - F0[2]]; return [dot3(R.r, d), -dot3(R.u, d)] })
      var o = {pts: pts, ax: null}
      if (box && v[2]){
        var ring = d3.polygonHull(pts), axes = [[1, 0], [0, 1]]
        ring.forEach(function(a, i){ var b = ring[(i + 1) % ring.length]; axes.push([b[1] - a[1], a[0] - b[0]]) })
        o.ax = axes.map(function(n){
          var pr = pts.map(function(p){ return n[0] * p[0] + n[1] * p[1] })
          var rc = [n[0] * box[0] + n[1] * box[1], n[0] * box[2] + n[1] * box[1], n[0] * box[2] + n[1] * box[3], n[0] * box[0] + n[1] * box[3]]
          return {n: n, lo: d3.min(pr), hi: d3.max(pr), rlo: d3.min(rc), rhi: d3.max(rc)}
        })
      }
      return o
    })
    var r = plotRect
    function sAt(AX, AY){
      var s = Infinity
      V.forEach(function(v){
        v.pts.forEach(function(p){
          if (p[0] > 0) s = Math.min(s, (r[2] - AX) / p[0]); else if (p[0] < 0) s = Math.min(s, (r[0] - AX) / p[0])
          if (p[1] > 0) s = Math.min(s, (r[3] - AY) / p[1]); else if (p[1] < 0) s = Math.min(s, (r[1] - AY) / p[1])
        })
        // the outline (convex, scaled about the spot) must clear the box along some axis
        if (v.ax){
          var best = 0
          v.ax.forEach(function(a){
            var c = a.n[0] * AX + a.n[1] * AY
            if (c < a.rlo) best = Math.max(best, a.hi > 0 ? (a.rlo - c) / a.hi : Infinity)
            if (c > a.rhi) best = Math.max(best, a.lo < 0 ? (c - a.rhi) / -a.lo : Infinity)
          })
          s = Math.min(s, best)
        }
      })
      return Math.max(0, s)
    }
    var bs = -1, bx = 0, by = 0, N = 24
    for (var i = 0; i <= N; i++) for (var j = 0; j <= N; j++){
      var AX = r[0] + (r[2] - r[0]) * i / N, AY = r[1] + (r[3] - r[1]) * j / N, s = sAt(AX, AY)
      if (s > bs){ bs = s; bx = AX; by = AY }
    }
    var st = (r[2] - r[0]) / N
    for (var it = 0; it < 60 && st > 0.25; it++){
      var moved = false
      ;[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]].forEach(function(d){
        var s = sAt(bx + d[0] * st, by + d[1] * st)
        if (s > bs + 1e-9){ bs = s; bx += d[0] * st; by += d[1] * st; moved = true }
      })
      if (!moved) st /= 2
    }
    return {s: bs * 0.985, a: [bx, by]}
  }
  function lerpView(a, b, n){
    var out = []
    for (var i = 1; i < n; i++){ var t = i / n; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, false]) }
    return out
  }
  var FIT = {}, capRect = null
  function fitAll(){
    // one framing for every view and every angle between them, so a flight only turns the
    // chart: the scale and the rotation centre's screen spot never change
    var tl = VIEW.tilt.concat(true), sq = VIEW.square.concat(true), sd = VIEW.side.concat(true)
    var j = fitFrame([tl, sq, sd, VIEW.top.concat(false)].concat(lerpView(tl, sq, 8), lerpView(sq, sd, 8), lerpView(tl, sd, 8)), capRect)
    FIT.top = FIT.tilt = FIT.front = FIT.square = FIT.side = FIT.cls = FIT.near = j
  }

  // drawn state: the camera (pitch and yaw from a view, dPitch/dYaw the drag's orbit offset,
  // s and the centre's spot ax/ay the framing, fx/fy/fz the world point at that spot, uz the
  // pinch zoom) and the story's content (see STEPS)
  var cur = {}, tw = {}
  var CAMK = ['pitch', 'yaw', 'dPitch', 'dYaw', 'uz', 's', 'fx', 'fy', 'fz', 'ax', 'ay']
  function pitchNow(){ return Math.max(0, Math.min(90 * deg, cur.pitch + cur.dPitch)) }
  function yawNow(){ return cur.yaw + cur.dYaw }
  // near the side view the cells fade toward white so the decile lines carry the chart
  function sideFade(){ return Math.max(0, Math.min(1, (pitchNow() / deg - 55) / 30)) * cur.sf }
  var proj = null   // affine rows: canvas px x, canvas px y, depth = r[0]*X + r[1]*Y + r[2]*Z + r[3]
  function setCamera(){
    var R = rot(pitchNow(), yawNow()), s = cur.s * cur.uz, F = [cur.fx, cur.fy, cur.fz]
    proj = [[s * R.r[0], s * R.r[1], s * R.r[2], cur.ax - s * dot3(R.r, F)],
            [-s * R.u[0], -s * R.u[1], -s * R.u[2], cur.ay + s * dot3(R.u, F)],
            [R.d[0], R.d[1], R.d[2], -dot3(R.d, [W / 2, H / 2, H / 2])]]
  }
  function project(X, Y, Z){
    return [proj[0][0]*X + proj[0][1]*Y + proj[0][2]*Z + proj[0][3],
            proj[1][0]*X + proj[1][1]*Y + proj[1][2]*Z + proj[1][3]]
  }
  function matrix(){
    var D = Math.sqrt(W*W + 2*H*H)
    var r0 = proj[0].map(function(v, i){ return v * 2 / cvW - (i === 3 ? 1 : 0) })
    var r1 = proj[1].map(function(v, i){ return -v * 2 / cvH + (i === 3 ? 1 : 0) })
    var r2 = proj[2].map(function(v){ return v / D })
    var rows = [r0, r1, r2, [0, 0, 0, 1]], M = new Float32Array(16)
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) M[c*4 + r] = rows[r][c]
    return M
  }

  // ---- svg overlay: axes, legend, decile lines, notes ----
  var axG = svg.append('g')
  // every ten years (phones: twenty, or the tilt crowds them)
  var xTicks = axG.appendMany('text.cb-tick', d3.range(1970, 2021, isMobile ? 20 : 10)).text(function(d){ return d }).at({textAnchor: 'middle'})
  var zTicks = axG.appendMany('text.cb-tick', d3.range(0, zMax, 10)).text(function(d){ return d }).at({textAnchor: 'end'})
  // rotated, so the start of the text is at the bottom
  var yTitleRank = axG.append('text.cb-title').text('← newer  ·  longer-tenured →').at({textAnchor: 'middle'})
  var yTitleTen = axG.append('text.cb-title').text('years in the index').at({textAnchor: 'middle'})

  // the heatmap's age legend, right-aligned in the top margin
  var legW = isMobile ? 150 : 210, legH = 9, steps = 60
  var legG = svg.append('g').translate([margin.left + W - legW, 14])
  for (var s2 = 0; s2 < steps; s2++){ var f = s2/(steps-1); legG.append('rect').at({x: f*legW, y: 0, width: legW/steps+0.6, height: legH, fill: util.turboCss(f)}) }
  legG.append('text.cb-title').text('age in index').at({x: legW, y: -5, textAnchor: 'end'})
  var ogW = legG.append('text.cb-tick').text(isMobile ? 'by mid-1962, +10 yrs' : 'joined by mid-1962, drawn +10 yrs').at({x: -12, y: 8, textAnchor: 'end'}).node().getComputedTextLength()
  var ogSw = legG.append('rect').at({x: -12 - ogW - 12, y: 0, width: legH, height: legH, fill: CUBE_OG, stroke: '#ccc', strokeWidth: 0.5})
  ;[[0,'0 yr'],[15,'15'],[30,'30'],[45,'45+']].forEach(function(d){
    legG.append('text.cb-tick').text(d[1]).at({x: d[0]/AGE_MAX*legW, y: legH+11, textAnchor: d[0] === 0 ? 'start' : d[0] >= AGE_MAX ? 'end' : 'middle'})
  })
  var ogMix = d3.interpolateRgb(CUBE_OG, OG_DARK)

  // decile lines, styled as in the decile chart (plus the 90th). Each point sits on the cell
  // at that decile's rank, at its tenure, so it lies inside the box cloud; drawn only where
  // the decile no longer rests on pre-1962 firms (d.meas, util.parse)
  var NAVY = '#1d3557'
  var pctMeta = {
    p90: {color: '#b3c3d6', width: 1.3, op: 0.85, label: '90th'},
    p80: {color: '#8ea7c2', width: 1.3, op: 0.85, label: '80th'},
    p70: {color: '#7d99b7', width: 1.3, op: 0.9,  label: '70th'},
    p60: {color: '#5d7ea6', width: 1.3, op: 0.9,  label: '60th'},
    p50: {color: NAVY,      width: 3.0, op: 1,    label: '50th'},
    p40: {color: '#5d7ea6', width: 1.3, op: 0.9,  label: '40th'},
    p30: {color: '#7d99b7', width: 1.3, op: 0.9,  label: '30th'},
    p20: {color: '#8ea7c2', width: 1.3, op: 0.85, label: '20th'},
    p10: {color: '#9fb4cc', width: 1.3, op: 0.85, label: '10th'}
  }
  // only the quarters drawn as columns (phones: one a year), so each line point sits on a column's pillars
  var colT = {}
  years.forEach(function(t){ colT[t] = 1 })
  var ps = data.pctSeries, psCol = ps.filter(function(d){ return colT[d.t] })
  var deciles = ['p90', 'p80', 'p70', 'p60', 'p40', 'p30', 'p20', 'p10', 'p50']
    .filter(function(key){ return ps.some(function(d){ return d.meas[key] }) })
    .map(function(key){
      var p = +key.slice(1)
      return {key: key, m: pctMeta[key], toNavy: d3.interpolateRgb(pctMeta[key].color, NAVY), pts: psCol.map(function(d){
        return {meas: d.meas[key], t: d.t, X: x(d.t), Y: ((d.n - 1) * p / 100 + 0.5) * rowH, Z: zS(d[key])}
      })}
    })
  var decKeys = deciles.map(function(d){ return d.key })
  var decG = svg.append('g')
  var line = d3.line().defined(function(d){ return d.meas })
  deciles.forEach(function(d){
    // white halo under each line so it reads over the turbo colours
    d.halo = decG.append('path').at({stroke: '#fff', fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round'})
    d.path = decG.append('path').at({stroke: d.m.color, strokeWidth: d.m.width, fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round'})
    d.label = decG.append('text.cb-dec').text(d.m.label).at({fill: d.m.color})
  })
  // a line's world point at year t (interpolated between quarters), or null where not measured
  function decAt(key, t){
    var d = deciles.filter(function(e){ return e.key === key })[0]
    if (!d) return null
    var j = d3.bisector(function(q){ return q.t }).left(d.pts, t)
    var a = d.pts[Math.max(0, j - 1)], b = d.pts[Math.min(d.pts.length - 1, j)]
    if (!a.meas || !b.meas) return a.meas ? [a.X, a.Y, a.Z] : b.meas ? [b.X, b.Y, b.Z] : null
    var u = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0
    return [a.X + (b.X - a.X) * u, a.Y + (b.Y - a.Y) * u, a.Z + (b.Z - a.Z) * u]
  }

  // ---- numbers for the step text (data-v slots in index.html) and the notes ----
  var f1 = d3.format('.1f'), cs = data.columns, lastC = cs[cs.length - 1]
  function nOg(c){ return c.filter(function(r){ return r.og }).length }
  var keyOf = function(r){ return r.id + '|' + r.entry_year }
  var ordinal = function(n){ var s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]) }
  var c76 = data.spans.filter(inC76)
  var rem76 = data.spans.filter(function(s){ return s.exit >= C76[0] && s.exit <= C76[1] })
  var med = ps.filter(function(d){ return d.meas.p50 }), medLo = med[d3.scan(med, function(a, b){ return a.p50 - b.p50 })]
  var j76 = d3.bisector(function(d){ return d.t }).left(ps, C76[1])   // the first quarter after the class joined
  // the longest run of quarters in which percentile p sits on the class (both of its
  // interpolation neighbours are class members)
  function run(p){
    var best = [], cur = []
    cs.forEach(function(c){
      var srt = c.slice().sort(function(a, b){ return a.ten - b.ten }), lo = Math.floor((srt.length - 1) * p / 100)
      cur = [srt[lo], srt[lo + 1]].every(function(r){ return r && inC76(data.spanByKey[keyOf(r)]) }) ? cur.concat(c.t) : []
      if (cur.length > best.length) best = cur
    })
    return best
  }
  var runs = {r10: run(10), r50: run(50), r80: run(80)}
  function runTxt(r, sep){ return r.length ? Math.floor(r[0]) + (sep || ' to ') + Math.floor(r[r.length - 1]) : '' }
  function yy(a, b){ return a === b ? String(a) : a + '–' + String(b).slice(2) }
  function runYY(r){ return yy(Math.floor(r[0]), Math.floor(r[r.length - 1])) }
  // the class's start back to a date: start = year + (day of year - 1) / 365.25 (util.decDate)
  function dateOf(t){ return new Date(Date.UTC(Math.floor(t), 0, 1 + Math.round(t % 1 * 365.25))) }
  var d76 = dateOf(c76[0].start)
  // grey left in the first count, and when it was down to a half and a quarter of that
  var og0 = nOg(cs[0]), ogNow = nOg(lastC)
  var colAt = function(f){ return cs.filter(function(c){ return nOg(c) <= og0 * f })[0] }
  var half = colAt(1 / 2), quarter = colAt(1 / 4)
  // the five calendar years in which the most grey companies left
  var ogEnd = {}
  cs.forEach(function(c){ ogEnd[Math.floor(c.t)] = nOg(c) })
  var steep = {n: -1}
  for (var y = Math.floor(t0) + 1; ogEnd[y + 4] != null; y++){
    var nLeft = ogEnd[y - 1] - ogEnd[y + 4]
    if (nLeft > steep.n) steep = {a: y, b: y + 4, n: nLeft}
  }
  // companies added per calendar year (stints by start date), full years only
  var addY = {}, yrA = Math.ceil(t0 - 0.5), yrB = Math.floor(data.asOf) - 1
  data.spans.forEach(function(s){ if (!s.og){ var y = Math.floor(s.start); addY[y] = (addY[y] || 0) + 1 } })
  var addYrs = d3.range(yrA, yrB + 1)
  var maxYr = addYrs.reduce(function(a, b){ return (addY[b] || 0) > (addY[a] || 0) ? b : a })
  var peakYr = addYrs.filter(function(y){ return y > maxYr }).reduce(function(a, b){ return (addY[b] || 0) > (addY[a] || 0) ? b : a }, maxYr + 1)
  var decMean = d3.nest().key(function(y){ return y < 1970 ? 1960 : Math.floor(y / 10) * 10 })
    .rollup(function(v){ return d3.mean(v, function(y){ return addY[y] || 0 }) }).entries(addYrs)
  var decNow = decMean[decMean.length - 1], decPeak = decMean.reduce(function(a, b){ return b.value > a.value ? b : a })
  // the biggest single days of additions (stints sharing a start date)
  var byDay = d3.nest().key(function(s){ return s.start.toFixed(3) }).rollup(function(v){ return v.length })
    .entries(data.spans.filter(function(s){ return !s.og })).sort(function(a, b){ return b.value - a.value })
  // the decile lows of the 20th to 40th percentiles, and the deciles at their highs in the last year
  function lowOf(key){ var m = ps.filter(function(d){ return d.meas[key] }); return m.length ? m[d3.scan(m, function(a, b){ return a[key] - b[key] })] : null }
  var lows = ['p20', 'p30', 'p40'].map(lowOf).filter(Boolean)
  var lowA = d3.min(lows, function(d){ return Math.floor(d.t) }), lowB = d3.max(lows, function(d){ return Math.floor(d.t) })
  var highs = decKeys.filter(function(key){
    var m = ps.filter(function(d){ return d.meas[key] })
    return m.length && m[0].t < tEnd - 20 && m[d3.scan(m, function(a, b){ return b[key] - a[key] })].t > tEnd - 1
  }).sort(function(a, b){ return +a.slice(1) - +b.slice(1) })
  var andList = function(a){ return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] }
  var dis = disSpan && instByKey[disSpan.key], old = oldSpan && instByKey[oldSpan.key]
  // the class of 1976, one end per member: its last cell, where it left (or the last quarter)
  var c76End = c76.filter(function(s){ return instByKey[s.key] }).map(function(s){
    var js = instByKey[s.key], j = js[js.length - 1]
    return {s: s, pt: cellPt(j), t: years[instCol[j]], still: s.stillIn}
  })
  function c76Of(id){ return c76End.filter(function(e){ return e.s.id === id })[0] }
  var nums = {
    mid: 'mid-' + Math.floor(util.floor),   // the data floor, 1962.5
    firstYr: Math.floor(t0), lastYr: Math.floor(tEnd),
    d76: d3.utcFormat('%B %-d, %Y')(d76),
    og0: og0, ogNow: ogNow, new0: cs[0].length - og0,
    halfYr: half && Math.floor(half.t), quarterYr: quarter && Math.floor(quarter.t),
    steepA: steep.a, steepB: steep.b, steepN: steep.n,
    medFirst: f1(med[0].p50), medFirstYr: Math.floor(med[0].t), medMin: f1(medLo.p50), medMinYr: Math.floor(medLo.t),
    medLast: f1(ps[ps.length - 1].p50),
    lastMo: d3.timeFormat('%B %Y')(new Date(Math.floor(lastC.t), Math.floor(lastC.t % 1 * 12), 15)),
    lid: f1(lastC.t - util.floor), lidPad: f1(lastC.t - util.floor + OG_PAD),
    p90Yr: Math.floor(ps.filter(function(d){ return d.meas.p90 })[0].t),
    lowYrs: lows.length ? yy(lowA, lowB) : null,
    peakYr: peakYr, peakN: addY[peakYr], maxYr: maxYr,
    addsNow: Math.round(decNow.value), decNowYr: decNow.key, c76Yr: d76.getUTCFullYear(), decPeakN: Math.round(decPeak.value), decPeak: decPeak.key + 's', decNow: decNow.key + 's',
    highs: highs.length ? andList(highs.map(function(key){ return ordinal(+key.slice(1)) })) : null,
    c76: c76.length, rem76: rem76.length, remOg76: rem76.filter(function(s){ return s.og }).length,
    nextDay: byDay.length > 1 ? byDay[1].value : null,
    p10a: f1(ps[j76 - 1].p10), p10b: f1(ps[j76].p10),
    r10: runTxt(runs.r10), r50: runTxt(runs.r50), r80: runTxt(runs.r80),
    still76: c76.filter(function(s){ return s.stillIn }).length,
    age76: f1(lastC.t - d3.mean(c76, function(s){ return s.start })),
    disPct0: dis ? ordinal(pctOf(dis[0])) : null, disPctNow: dis ? ordinal(pctOf(dis[dis.length - 1])) : null,
    disYrs: disSpan ? Math.floor(disSpan.tenure) : null,
    oldName: oldSpan ? oldSpan.name : null, oldYrs: oldSpan ? f1(oldSpan.tenure) : null,
    oldJoin: oldSpan ? d3.utcFormat('%B %Y')(dateOf(oldSpan.start)) : null
  }
  window.__cubeNums = nums
  d3.selectAll('.c-cube .cb-steps [data-v]').each(function(){ var v = nums[this.dataset.v]; if (v != null && v !== '') this.textContent = v })

  // ---- steps: every step is an absolute state ----
  // view: the camera. T: the sweep front (columns up to T stand), ramp: years
  // ahead of it over which a column forms out of the one before it. L: each line's clip year (drawn up to it, the label
  // riding the pen tip). dec: line weights, navy: lines drawn navy. Fades, each a level (0 = in
  // full, 1 = follows the rest): lvR the rest, lvOg grey, lvSv grey still in, lvC the 1976
  // class (lit up to its front KC), lvY companies in their first year.
  // cut: the older half of every column (behind the median rank) taken away.
  // ogTone: grey drawn darker. hiW0/hiW1: the traced companies in magenta, up to KH0/KH1.
  // floorA, legA: the floor and the legend. notes: pinned to world points; a note with a gate
  // [field, t] shows once that field (a sweep) passes t, the rest once the camera has settled
  var END = tEnd + 2, PRE = t0 - colYrs - 0.01, K76 = c76Pts.length ? c76Pts[0][3] + 0.05 : C76[1]
  var DIS0 = disSpan ? disSpan.start - 0.1 : END
  var BASE = {view: 'tilt', T: END, ramp: 1, KC: K76, KH0: DIS0, KH1: END,
    lvR: 0, lvOg: 1, lvSv: 1, lvC: 1, lvY: 1, lvF: 1, sf: 1, cut: 0, cutC: 0, clsA: 0, ogTone: 0, floorA: 0, legA: 1, hiW0: 0, hiW1: 0,
    L: END, dec: 1, navy: []}
  var lastPt = function(key){ return decAt(key, tEnd) }
  // the grey block's front top edge in the column at year t
  function ogEdge(t){
    var ci = Math.min(nQ - 1, d3.bisector(function(v){ return v }).left(years, t)), c = cols[ci], n0 = c.length - nOg(c)
    return [x(years[ci]), n0 * rowH, zS(years[ci] - util.floor + OG_PAD)]
  }
  function c76At(t){ return c76Pts.length ? c76Pts[Math.min(c76Pts.length - 1, d3.bisector(function(p){ return p[3] }).left(c76Pts, t))] : null }
  var midRun = function(r){ return r.length ? (r[0] + r[r.length - 1]) / 2 : null }
  var c0 = cols[0], n00 = c0.length - nOg(c0)
  var survNames = ['IBM', 'KO', 'PG', 'XOM'].filter(function(id){ return data.spans.some(function(s){ return s.id === id && s.og && s.stillIn }) })
    .map(function(id){ return {IBM: 'IBM', KO: 'Coca-Cola', PG: 'P&G', XOM: 'ExxonMobil'}[id] })
  function medNotes(){
    return [{pt: decAt('p50', med[0].t), text: [nums.medFirst + ' yrs in ' + nums.medFirstYr], at: 'above', dx: 0, dy: -16, gate: ['L_p50', med[0].t]},
            {pt: decAt('p50', medLo.t), text: [nums.medMin + ' yrs, ' + nums.medMinYr], at: 'below', dx: 0, dy: 16, gate: ['L_p50', medLo.t], phone: true},
            {pt: lastPt('p50'), text: [nums.medLast + ' now'], at: 'above', dx: -6, dy: -16, gate: ['L_p50', tEnd]}]
  }
  function disNotes(){
    return [dis && {pt: cellPt(dis[0]), text: ['Disney joins, ' + nums.disPct0 + ' percentile'], at: 'end', dx: -16, dy: 14, gate: ['KH0', disSpan.start + 0.3]},
            dis && {pt: cellPt(dis[dis.length - 1]), text: [nums.disPctNow + ' after ' + nums.disYrs + ' years'], at: 'start', dx: 16, dy: 18, gate: ['KH0', tEnd], phone: true}]
  }
  var STEPS = [
    // 1. the floor, then the first count rises on it: the grey block
    {T: t0, ramp: colYrs * 0.9, L: PRE, floorA: 1, ogTone: 1, dur: {T: 1500},
      notes: [{pt: [W, 0, 0], text: ['newest in front'], at: 'start', dx: 10, dy: 8},
              {pt: [W, H, 0], text: ['longest in the index', 'at the back'], at: 'below', dx: -10, dy: 14},
              {pt: [x(t0), (n00 + og0 / 2) * rowH, zS(t0 - util.floor + OG_PAD)], text: [og0 + ' already in by ' + nums.mid], at: 'start', dx: 44, dy: 52, pat: 'above', pdx: 0, pdy: -26, gate: ['T', t0], phone: true}]},
    // 2. the sweep through time
    {T: END, L: PRE, floorA: 1, ogTone: 1, dur: {T: 6000},
      notes: [{pt: ogEdge(steep.b + 0.99), text: [steep.n + ' left, ' + yy(steep.a, steep.b)], at: 'end', dx: -14, dy: -12, gate: ['T', steep.b + 0.99]},
              half && {pt: ogEdge(half.t), text: ['half gone, ' + Math.floor(half.t)], at: 'end', dx: -14, dy: -12, gate: ['T', half.t]},
              quarter && {pt: ogEdge(quarter.t), text: ['three quarters, ' + Math.floor(quarter.t)], at: 'end', dx: -14, dy: -12, gate: ['T', quarter.t]},
              {pt: ogEdge(tEnd), text: [ogNow + ' left'], at: 'above', dx: 0, dy: -18, gate: ['T', tEnd], phone: true}]},
    // 3. one company, Disney: how to read the chart. It comes in at the front and, as newcomers
    // join in front of it and older companies leave behind it, moves back and grows taller
    {L: PRE, dec: 0, lvR: 0.8, hiW0: 1, KH0: END, dur: {KH0: 3500}, notes: disNotes()},
    // 4. near the side, so the median reads almost as a flat line, and drawn on. Nothing cut yet;
    // the side fade held back (sf), so the cells keep their colour for the cut
    {view: 'near', sf: 0.35, L: END, dec: {p50: 1, _: 0}, navy: ['p50'], dur: {L: 3000}},
    // 5. the cut: the newer half slides away against the coloured cells, leaving the face whose
    // top edge is the median; then the rest fades
    {view: 'near', sf: 0.35, lvR: 0.9, lvF: 0, cut: 1, L: END, dec: {p50: 1, _: 0}, navy: ['p50'], wait: {lvR: 1900}},
    // 6. the same cut straight on: the median as a line chart of tenure over time, with its numbers
    {view: 'side', lvR: 0.9, lvF: 0, cut: 1, L: END, dec: {p50: 1, _: 0}, navy: ['p50'], notes: medNotes()},
    // 7. the half back, and the other deciles fade in, with their 2026 highs
    {view: 'side', lvR: 0.2, L: END, navy: ['p50'],
      notes: [lows.length && {pt: decAt('p20', lows[0].t), text: ['20th to 40th', 'bottom out, ' + nums.lowYrs], at: 'end', dx: -46, dy: 40, pdx: -14, pdy: 64, gate: ['L_p20', lows[0].t + 0.3], phone: true},
              highs.length && {pt: lastPt(highs[highs.length - 1]), text: ['highs, ' + nums.lastYr], at: 'above', dx: -18, dy: -18, gate: ['L_' + highs[highs.length - 1], tEnd]}]},
    // 8. July 1, 1976
    {view: 'front', lvR: 0.92, lvC: 0, lvY: 0, KC: END, dur: {KC: 0}, dec: {p10: 1, p20: 1, _: 0.15}, navy: ['p10', 'p20'],
      notes: [c76Pts.length && {pt: c76Pts[0].slice(0, 3), text: [c76.length + ' in on ' + nums.d76], at: 'start', dx: 50, dy: -78, phone: true},
              {pt: decAt('p10', ps[j76].t), text: ['10th: ' + nums.p10a + ' → ' + nums.p10b + ' yrs'], at: 'end', dx: -14, dy: -52}]},
    // 9. the class, cut out of the rest
    {view: 'cls', lvR: 1, lvC: 0, cutC: 1, clsA: 1, KC: END, dec: {p10: 1, p50: 1, p80: 1, _: 0}, navy: ['p10', 'p50', 'p80'], dur: {KC: 0},
      notes: [runs.r10.length && {pt: c76At(midRun(runs.r10)).slice(0, 3), text: ['the 10th, ' + runYY(runs.r10)], at: 'above', dx: -14, dy: -40, gate: ['KC', runs.r10[runs.r10.length - 1]]},
              runs.r50.length && {pt: c76At(midRun(runs.r50)).slice(0, 3), text: ['the median, ' + runYY(runs.r50)], at: 'below', dx: 0, dy: 18, gate: ['KC', runs.r50[runs.r50.length - 1]]},
              runs.r80.length && {pt: c76At(midRun(runs.r80)).slice(0, 3), text: ['the 80th, ' + runYY(runs.r80)], at: 'above', dx: 0, dy: -18, gate: ['KC', runs.r80[runs.r80.length - 1]]},
              c76Pts.length && {pt: c76Pts[c76Pts.length - 1].slice(0, 3), text: [nums.still76 + ' still in'], at: 'above', dx: -8, dy: -16, gate: ['KC', tEnd], phone: true}]
      // a few members by name, where they left
      .concat([['chen:PABSTBREWINGCO', 'Pabst Brewing', 'below', 0, 20, true], ['CCI@1975', 'Citicorp', 'end', -18, 20], ['JPM@1976', 'J.P. Morgan', 'start', 16, 36],
               ['AET', 'Aetna', 'end', -16, 30, true], ['DIS', 'Disney', 'end', -24, 56]].map(function(d){
        var e = c76Of(d[0])
        return e && {pt: e.pt, text: [d[1] + (e.still ? '' : ', ' + Math.floor(e.s.exit))], at: d[2], dx: d[3], dy: d[4], gate: ['KC', e.t], phone: d[5], small: true}
      }))},
    // 10. the grey survivors and the longest-standing member with a known start
    {lvR: 0.9, lvOg: 0.75, lvSv: 0, ogTone: 1, KC: END, KH0: END, hiW1: 1, dec: 0,
      notes: [{pt: [x(tEnd), (lastC.length - ogNow / 2) * rowH, zS(tEnd - util.floor + OG_PAD)], text: [ogNow + ' grey still in'].concat(survNames.length ? [survNames.join(', ') + ' …'] : []), at: 'above', dx: -30, dy: -22, pat: 'end', pdx: -26, pdy: 14, phone: true},
              old && {pt: cellPt(old[old.length - 1]), text: [oldSpan.name + ',', 'in since ' + d3.utcFormat('%b %Y')(dateOf(oldSpan.start))], at: 'start', dx: 16, dy: 26}]},
    // 11. explore
    {KC: END, KH0: END}
  ].map(function(st){
    st.notes = (st.notes || []).filter(function(n){ return n && n.pt && (!isMobile || n.phone) })
    // phones: some notes take their own offsets
    if (isMobile) st.notes.forEach(function(n){ if (n.pdx != null){ n.dx = n.pdx; n.dy = n.pdy; n.at = n.pat || n.at } })
    return st
  })
  var CLS = STEPS.map(function(st){ return st.view }).indexOf('cls')
  var FADEK = ['ramp', 'cut', 'cutC', 'clsA', 'lvR', 'lvOg', 'lvSv', 'lvC', 'lvY', 'lvF', 'sf', 'ogTone', 'floorA', 'legA', 'hiW0', 'hiW1']
    .concat(decKeys.map(function(k){ return 'dec_' + k }), decKeys.map(function(k){ return 'nv_' + k }))
  var SWEEPK = ['T', 'KC', 'KH0', 'KH1'].concat(decKeys.map(function(k){ return 'L_' + k }))
  // which way a fade brings something forward: these come forward as they rise, the levels as they fall
  var UP_IN = {cut: 1, cutC: 1, clsA: 1, ogTone: 1, floorA: 1, legA: 1, hiW0: 1, hiW1: 1}
  decKeys.forEach(function(k){ UP_IN['dec_' + k] = 1; UP_IN['nv_' + k] = 1 })
  function per(v, key){ return typeof v === 'number' ? v : v[key] != null ? v[key] : v._ }
  // the flat target state of a step
  function stateOf(i, viewName){
    var st = Object.assign({}, BASE, STEPS[i]), v = VIEW[viewName || st.view], fr = FIT[viewName || st.view]
    var o = {pitch: v[0], yaw: v[1], dPitch: 0, dYaw: 0, uz: 1, s: fr.s}
    var F = F0, A = fr.a
    o.fx = F[0]; o.fy = F[1]; o.fz = F[2]; o.ax = A[0]; o.ay = A[1]
    FADEK.concat(SWEEPK).forEach(function(k){ if (k in st) o[k] = st[k] })
    decKeys.forEach(function(k){
      o['L_' + k] = per(st.L, k); o['dec_' + k] = per(st.dec, k); o['nv_' + k] = st.navy.indexOf(k) >= 0 ? 1 : 0
    })
    return o
  }

  // ---- notes: a dot on the data point, a short leader and the text, white-haloed ----
  var noteData = []
  STEPS.forEach(function(st, i){ st.notes.forEach(function(n){ n.step = i; noteData.push(n) }) })
  var noteSel = decG.appendMany('g.cb-note', noteData).classed('small', function(n){ return n.small })
  noteSel.append('line').at({stroke: NAVY, strokeWidth: 1})
  noteSel.append('circle').at({r: 2.6, fill: NAVY, stroke: '#fff', strokeWidth: 1})
  // step 6: a dot where each member of the 1976 class ends, once the class's front passes it
  // and the class as a band as wide as its members still in, 46 thinning to 8
  var bandSel = decG.insert('path', ':first-child').at({fill: NAVY, class: 'cb-band'})
  var endSel = decG.insert('g', ':first-child').appendMany('circle.cb-end', c76End).at({r: 2.2, fill: '#fff', stroke: NAVY, strokeWidth: 1.2})
  var noteTxt = noteSel.append('text.cb-dec').at({fill: NAVY})
  noteTxt.appendMany('tspan', function(n){ return n.text }).text(function(t){ return t })

  function drawOverlay(){
    // opacity ramps in pitch: 0 at a degrees, 1 at b degrees (or the reverse when a > b)
    function ramp(a, b){ return Math.max(0, Math.min(1, (pitchNow() / deg - a) / (b - a))) }
    // the years follow the front edge of what stands: the cut face while the newer half is away
    xTicks.each(function(t){ var p = project(x(t), 0.5 * H * cur.cut, 0); d3.select(this).at({x: p[0], y: p[1] + 16}) })
    // the tenure ticks and the axis titles sit on the left edge, which only lines up with the
    // data while the camera looks square on (yaw near 0); hidden in the near-side view (yaw -6)
    var sq = Math.max(0, 1 - Math.abs(yawNow()) / (3 * deg))
    zTicks.each(function(t){ var p = project(0, 0, zS(t)); d3.select(this).at({x: p[0] - 6, y: p[1] + 4}) }).st({opacity: ramp(70, 85) * sq})
    // one axis title at a time: they share a spot, left of the data's left edge
    var e0 = project(0, 0, 0), eR = project(0, H, 0), eT = project(0, 0, zS(40))
    yTitleRank.at({transform: 'translate(' + (e0[0] - 30) + ',' + (e0[1] + eR[1]) / 2 + ') rotate(-90)'}).st({opacity: ramp(20, 5) * sq})
    yTitleTen.at({transform: 'translate(' + (e0[0] - 30) + ',' + (e0[1] + eT[1]) / 2 + ') rotate(-90)'}).st({opacity: ramp(65, 85) * sq})
    legG.st({opacity: cur.legA})
    ogSw.at({fill: ogMix(cur.ogTone)})
    // the decile lines: SVG over the canvas, so no part of a line is hidden behind nearer cells.
    // Each is clipped at its pen tip (its L, never past the sweep front T)
    var f = sideFade()
    deciles.forEach(function(d){
      var Lk = Math.min(cur['L_' + d.key], cur.T), pts = []
      for (var j = 0; j < d.pts.length && d.pts[j].t <= Lk; j++){ var q = d.pts[j], p = project(q.X, q.Y, q.Z); p.meas = q.meas; p.X = q.X; pts.push(p) }
      var nx = d.pts[j]
      if (pts.length && nx && nx.meas && d.pts[j - 1].meas){
        var a = d.pts[j - 1], u = (Lk - a.t) / (nx.t - a.t), e = project(a.X + (nx.X - a.X) * u, a.Y + (nx.Y - a.Y) * u, a.Z + (nx.Z - a.Z) * u)
        e.meas = true; e.X = a.X + (nx.X - a.X) * u; pts.push(e)
      }
      var tip = null
      for (var i = pts.length - 1; i >= 0 && !tip; i--) if (pts[i].meas) tip = pts[i]
      // full strength and half again as thick once the cells have faded; navy when a step lights it
      var w = d.m.width * (1 + 0.6 * f), k = cur['dec_' + d.key], nv = cur['nv_' + d.key]
      var col = d.toNavy(nv), dl = tip ? line(pts) : null
      d.halo.at({d: dl, strokeWidth: w + 2.4}).st({opacity: 0.9 * (1 - f) * k})
      d.path.at({d: dl, strokeWidth: w + (Math.max(w, 2.4) - w) * nv, stroke: col}).st({opacity: (d.m.op + (1 - d.m.op) * Math.max(f, nv)) * k})
      // near the side the label clears the data's side face: right of the column's back corner
      var lx = tip ? tip[0] + Math.max(0, project(tip.X + pxYr * colYrs / 2, H, 0)[0] - tip[0]) * ramp(70, 78) : 0
      d.label.at({x: tip ? lx + 6 : -99, y: tip ? tip[1] + 4 : -99, fill: col}).st({opacity: tip ? k : 0})
    })
    // notes: the current step's, once the camera has settled and (for a gated one) its sweep has passed
    var stepI = window.__cubeStep, still = !camBusy(), faded = !fadeBusy()
    // the class's band, dots and notes fade with the class's colour (clsA)
    var clsA = cur.clsA, bandOn = story && clsA > 0.003, bp = []
    if (bandOn){
      var cp = c76Pts.filter(function(q){ return q[3] <= cur.KC }).map(function(q){ var p = project(q[0], q[1], q[2]); p.n = q[4]; return p })
      var wk = isMobile ? 0.2 : 0.3
      cp.forEach(function(p, i){
        var a = cp[Math.max(0, i - 1)], b = cp[Math.min(cp.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1
        var w = p.n * wk / 2
        bp.push([p[0] - dy / l * w, p[1] + dx / l * w]); bp.unshift([p[0] + dy / l * w, p[1] - dx / l * w])
      })
    }
    bandSel.at({d: bp.length > 2 ? 'M' + bp.join('L') + 'Z' : null}).st({opacity: 0.3 * clsA})
    endSel.each(function(e){
      var on = bandOn && cur.KC >= e.t + 0.01, g = d3.select(this)
      g.st({opacity: on ? clsA : 0})
      if (on){ var p = project(e.pt[0], e.pt[1], e.pt[2]); g.at({cx: p[0], cy: p[1]}) }
    })
    noteSel.each(function(n){
      var gate = n.gate ? cur[n.gate[0]] >= n.gate[1] - 1e-6 : faded
      var on = n.step === CLS ? bandOn && gate : story && n.step === stepI && still && gate
      var g = d3.select(this)
      if (on !== !!n.on){ n.on = on; g.classed('on', on) }
      if (n.step === CLS) g.st({opacity: on ? clsA : 0, transition: 'none'})
      if (!on && n.step !== stepI && n.step !== prevStep) return
      var p = project(n.pt[0], n.pt[1], n.pt[2]), q = [p[0] + n.dx, p[1] + n.dy], nl = n.text.length
      g.select('line').at({x1: p[0], y1: p[1], x2: q[0], y2: q[1]})
      g.select('circle').at({cx: p[0], cy: p[1]})
      var tx = n.at === 'start' ? q[0] + 4 : n.at === 'end' ? q[0] - 4 : q[0]
      var ty = n.at === 'above' ? q[1] - 5 - (nl - 1) * 13 : n.at === 'below' ? q[1] + 12 : q[1] + 4 - (nl - 1) * 6.5
      // keep the text on the canvas (the leader stretches to follow)
      if (n.w == null) n.w = d3.max(g.selectAll('tspan').nodes(), function(t){ return t.getComputedTextLength() }) || 0
      var x0 = n.at === 'start' ? tx : n.at === 'end' ? tx - n.w : tx - n.w / 2
      tx += Math.max(0, 3 - x0) - Math.max(0, x0 + n.w - (cvW - 3))
      ty += Math.max(0, 12 - ty) - Math.max(0, ty + (nl - 1) * 13 - (cvH - 4))
      g.select('text').at({textAnchor: n.at === 'start' ? 'start' : n.at === 'end' ? 'end' : 'middle'})
        .selectAll('tspan').at({x: tx, y: function(t, j){ return ty + j * 13 }})
    })
  }

  // ---- render ----
  var hovCo = -1, M = null
  function render(){
    setCamera(); M = matrix()
    var fade = 0.85 * sideFade()
    regl.poll()
    regl.clear({color: [1, 1, 1, 1], depth: 1})
    if (cur.floorA > 0.003){
      var fc = PANEL.map(function(v){ return 1 + (v - 1) * cur.floorA }), gw = 1.3 / (cur.s * cur.uz)
      drawQuad([{M: M, r: [edges[0], 0, edges[nQ], H], z: -0.6, c: fc}].concat(gridYrs.map(function(yr){
        return {M: M, r: [x(yr) - gw / 2, 0, x(yr) + gw / 2, H], z: -0.3, c: [1, 1, 1]}
      })))
    }
    drawBoxes({M: M, hov: hovCo, pick: 0, cap: 0, fade: fade, fbo: null, box: null})
    // the magenta company and the lit class again, as caps in front of every pillar: from the
    // side a lit pillar shows only between the next shorter tenure and its own, often under a px
    if (hovCo >= 0 || cur.hiW0 > 0.01 || cur.hiW1 > 0.01 || cur.lvC < 0.99){
      regl.clear({depth: 1})
      drawBoxes({M: M, hov: hovCo, pick: 0, cap: 1, fade: fade, fbo: null, box: null})
    }
    drawOverlay()
  }

  // ---- tweens: one rAF loop moves every field of cur that has a tween. The camera fields fly
  // in 1.5s; the content fields fade (0.8s) or sweep (linear, by years). A drag or the slider
  // stops only the camera fields, so a sweep keeps going while the chart is turned ----
  var rafId = null, prevStep = -1, reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  function setT(k, b, delay, dur, ease){
    var a = cur[k]
    if (Math.abs(a - b) < 1e-7){ cur[k] = b; delete tw[k]; return }
    if (!(dur > 0)){ cur[k] = b; delete tw[k]; return }
    tw[k] = {a: a, b: b, t0: performance.now() + (delay || 0), dur: dur, ease: ease || d3.easeCubicInOut, log: k === 's' || k === 'uz'}
  }
  function busyOf(keys){ for (var k in tw) if (!keys || keys.indexOf(k) >= 0) return true; return false }
  function camBusy(){ return busyOf(CAMK) }
  function fadeBusy(){ return busyOf(FADEK) }
  function stopCam(){ CAMK.forEach(function(k){ delete tw[k] }) }
  function frame(now){
    for (var k in tw){
      var o = tw[k], p = (now - o.t0) / o.dur
      if (p < 0) continue
      if (p >= 1){ cur[k] = o.b; delete tw[k]; continue }
      var e = o.ease(p)
      cur[k] = o.log ? o.a * Math.pow(o.b / o.a, e) : o.a + (o.b - o.a) * e
    }
    render()
    rafId = window.__cubeRaf = busyOf() ? requestAnimationFrame(frame) : null
  }
  function kick(){
    util.hideTip(); setHov(-1, true)
    if (!rafId) rafId = window.__cubeRaf = requestAnimationFrame(frame)
  }
  // fly from what is drawn to a target state. jump: a dot more than one step away, so every
  // move is capped at 2s and nothing replays
  function flyTo(tg, jump, sweepDur, wait){
    var pn = pitchNow(), yn = yawNow()
    // turn the short way home; the drag offset folds into the base angle
    cur.pitch = pn; cur.dPitch = 0
    cur.yaw = tg.yaw + (((yn - tg.yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI; cur.dYaw = 0
    var moves = CAMK.some(function(k){ return k in tg && Math.abs(cur[k] - tg[k]) > 1e-4 })
    var capT = function(d, dl){ return jump ? Math.max(0, Math.min(d, 2000 - dl)) : d }
    var bd = reduce ? 0 : moves ? 1100 : 250, fd = reduce ? 0 : moves ? 900 : 300
    CAMK.forEach(function(k){ if (k in tg) setT(k, tg[k], 0, reduce ? 0 : 1500) })
    // a fade or sweep already heading to the same value keeps going (Next during a sweep)
    var running = function(k){ return !jump && tw[k] && Math.abs(tw[k].b - tg[k]) < 1e-9 }
    FADEK.forEach(function(k){
      if (!(k in tg) || running(k)) return
      var inn = UP_IN[k] ? tg[k] > cur[k] : tg[k] < cur[k], dl = wait && wait[k] != null && !reduce ? wait[k] : k === 'ramp' ? bd : inn ? fd : 0
      setT(k, tg[k], dl, reduce ? 0 : capT(k === 'cut' || k === 'cutC' ? 1400 : 800, dl))
    })
    SWEEPK.forEach(function(k){
      if (!(k in tg) || running(k)) return
      var a = cur[k], b = tg[k]
      if (b >= a){
        var d = sweepDur && sweepDur[k] === 0 ? 0 : sweepDur && (sweepDur[k] || sweepDur[k.slice(0, 2)] || sweepDur[k[0]]) || Math.min(6000, 95 * (Math.min(b, tEnd + 0.5) - Math.max(a, t0 - 1)))
        setT(k, b, bd, reduce ? 0 : capT(d, bd), d3.easeLinear)
      } else setT(k, b, 0, reduce || (sweepDur && sweepDur[k] === 0) ? 0 : Math.min(1500, Math.max(400, 30 * (Math.min(a, tEnd + 0.5) - Math.max(b, t0 - 1)))), d3.easeLinear)
    })
    kick()
  }

  // ---- buttons and slider: they turn the camera only; the step's content stays ----
  function goView(v){
    view = v
    btns.classed('on', function(d){ return d[0] === view })
    var tg = stateOf(window.__cubeStep, v), o = {}
    CAMK.forEach(function(k){ o[k] = tg[k] })
    flyTo(o, false)
    slider.property('value', VIEW[v][0] / deg)
  }
  var btns = util.buttons(head, [['top', 'from above'], ['tilt', 'tilted'], ['side', 'from the side']], function(){ return view }, goView)
  // the slider: pitch, with yaw rising from 0 from above to the tilt's and back to 0 from the
  // side; the framing follows (the shared one up to the tilt, easing to the side's after)
  function sliderCam(a){
    var t = a <= TILT ? a / TILT : (90 * deg - a) / (90 * deg - TILT), u = a <= TILT ? 0 : (a - TILT) / (90 * deg - TILT)
    var A = FIT.tilt, B = FIT.side
    return {pitch: a, yaw: YAW_TILT * Math.sin(Math.max(0, t) * Math.PI / 2), dPitch: 0, dYaw: 0, uz: 1,
      s: A.s * Math.pow(B.s / A.s, u), ax: A.a[0] + (B.a[0] - A.a[0]) * u, ay: A.a[1] + (B.a[1] - A.a[1]) * u, fx: F0[0], fy: F0[1], fz: F0[2]}
  }
  var slider = head.append('input.cb-slider')
    .at({type: 'range', min: 0, max: 90, step: 0.5, 'aria-label': 'camera angle'})
    .on('input', function(){
      stopCam()
      var o = sliderCam(this.value * deg)
      cur.pitch = o.pitch; cur.yaw = o.yaw
      ;['dPitch', 'dYaw', 'uz', 's', 'ax', 'ay', 'fx', 'fy', 'fz'].forEach(function(k){ setT(k, o[k], 0, reduce ? 0 : 300, d3.easeCubicOut) })
      // a button stays lit only while the camera sits on its view
      view = null
      for (var v in VIEW) if (Math.abs(o.pitch - VIEW[v][0]) < 0.01 && Math.abs(o.yaw - VIEW[v][1]) < 0.01) view = v
      btns.classed('on', function(d){ return d[0] === view })
      util.hideTip(); setHov(-1, true)
      if (busyOf()) kick(); else render()
    })

  // ---- hover: colour-id pick pass, scissored to the pixel under the pointer ----
  function pickAt(cx, cy){
    var px = Math.floor(cx * dpr), py = viewH - 1 - Math.floor(cy * dpr)
    if (px < 0 || py < 0 || px >= viewW || py >= viewH) return -1
    var box = {x: px, y: py, width: 1, height: 1}, out
    regl.clear({color: [0, 0, 0, 0], depth: 1, framebuffer: pickFbo})
    drawBoxes({M: M, hov: -1, pick: 1, cap: 0, fade: 0, fbo: pickFbo, box: box})
    out = regl.read({framebuffer: pickFbo, x: px, y: py, width: 1, height: 1})
    return (out[0] | (out[1] << 8) | (out[2] << 16)) - 1
  }
  function setHov(co, quiet){
    if (co === hovCo) return
    hovCo = co
    if (!quiet) render()
  }
  function hover(){
    if (rafId) return
    var e = util.evt(), r = canvas.getBoundingClientRect()
    var id = pickAt(e.clientX - r.left, e.clientY - r.top)
    if (id < 0 || id >= nInst){ util.hideTip(); return setHov(-1) }
    var span = data.spanByKey[instKey[id]]
    if (!span){ util.hideTip(); return setHov(-1) }
    setHov(aCo[id])
    util.showTip(util.tipHtml(span, {atYear: years[instCol[id]], atQ: cols[instCol[id]].q}))
  }

  // ---- orbit, like a 3D viewer: drag turns the chart as if grabbing it (sideways = yaw, free
  // all the way round; up and down = pitch, 0..90deg), a full-width drag is half a turn, about
  // the fixed centre and without rescaling. Ctrl/cmd-wheel or a trackpad pinch zooms; a
  // double-click flies back to the step's view. Touch: one finger sideways turns (a vertical
  // swipe still scrolls the page), two fingers tip (up and down) and pinch-zoom. A tap or a
  // still mouse hovers ----
  var ptrs = {}, drag = null, rate = Math.PI / cvW
  function orbit(dx, dy){
    stopCam()
    cur.dYaw += dx * rate
    cur.dPitch = Math.max(-cur.pitch, Math.min(90 * deg - cur.pitch, cur.dPitch - dy * rate))
    if (rafId) return   // the running loop draws it
    render()
  }
  function zoomBy(z){
    stopCam()
    cur.uz = Math.max(0.4, Math.min(4, cur.uz * z))
    if (!rafId) render()
  }
  function pair(){
    var p = d3.values(ptrs)
    return {x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)}
  }
  canvasSel.st({touchAction: 'pan-y'})
  canvasSel
    .on('pointerdown', function(){
      var e = d3.event
      ptrs[e.pointerId] = {x: e.clientX, y: e.clientY}
      canvas.setPointerCapture(e.pointerId)
      var n = d3.keys(ptrs).length
      if (n === 1) drag = {x: e.clientX, y: e.clientY, moved: false, touch: e.pointerType !== 'mouse'}
      else if (n === 2){ drag = {two: pair(), moved: true}; util.hideTip(); setHov(-1, true) }
    })
    .on('pointermove', function(){
      var e = d3.event
      if (!ptrs[e.pointerId]) return e.pointerType === 'mouse' ? hover() : null
      ptrs[e.pointerId] = {x: e.clientX, y: e.clientY}
      if (!drag) return
      if (drag.two){
        if (d3.keys(ptrs).length < 2) return
        var q = pair()
        if (drag.two.d > 0 && q.d > 0){ stopCam(); cur.uz = Math.max(0.4, Math.min(4, cur.uz * q.d / drag.two.d)) }
        orbit(0, q.y - drag.two.y)
        drag.two = q
        return
      }
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y
      if (!drag.moved && dx*dx + dy*dy < 36) return
      if (!drag.moved){ drag.moved = true; util.hideTip(); setHov(-1, true) }
      // one finger only turns: its vertical part is the page's scroll
      orbit(dx, drag.touch ? 0 : dy)
      drag.x = e.clientX; drag.y = e.clientY
    })
    .on('pointerup pointercancel', function(){
      var e = d3.event
      delete ptrs[e.pointerId]
      var tap = drag && !drag.two && !drag.moved && e.type === 'pointerup'
      if (!d3.keys(ptrs).length) drag = null
      else if (drag && drag.two){   // one finger of two lifted: carry on turning with the other
        var p = d3.values(ptrs)[0]; drag = {x: p.x, y: p.y, moved: true, touch: true}
      }
      if (tap) hover()
    })
    .on('pointerleave', function(){ if (d3.event.pointerType === 'mouse' && !drag){ util.hideTip(); setHov(-1) } })
    .on('dblclick', function(){
      d3.event.preventDefault()
      var tg = stateOf(window.__cubeStep), o = {}
      CAMK.forEach(function(k){ o[k] = tg[k] })
      view = STEPS[window.__cubeStep].view || 'tilt'
      btns.classed('on', function(d){ return d[0] === view })
      slider.property('value', tg.pitch / deg)
      flyTo(o, false)
    })
  canvas.addEventListener('wheel', function(e){
    if (!e.ctrlKey && !e.metaKey) return   // a plain wheel scrolls the page
    e.preventDefault()
    zoomBy(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.002)))
  }, {passive: false})
  // two fingers on the chart turn it instead of scrolling the page
  canvas.addEventListener('touchmove', function(e){ if (e.touches.length > 1 && e.cancelable) e.preventDefault() }, {passive: false})

  // ---- caption box: dots, Back/Next and the step text (over the chart; under it on phones).
  // Every step's text sits in one grid cell, so the box keeps the tallest one's height ----
  var stepEls = d3.selectAll('.c-cube .cb-steps .cb-step').nodes()
  var story = stepEls.length === STEPS.length
  window.__cubeStep = story ? Math.max(0, Math.min(STEPS.length - 1, window.__cubeStep || 0)) : STEPS.length - 1
  d3.select('.c-cube').classed('cb-js', story)
  var dots, txt, back, next
  if (story){
    // over the plot's empty top-left, 40px in to clear the side view's tenure ticks; under the
    // chart when the plot is too narrow for the box to miss the cells and the legend
    var capOver = totalWidth >= 850
    var cap = sel.append('div.cb-cap').classed('over', capOver)
    if (capOver) cap.st({top: plotSel.node().offsetTop, left: margin.left + 40})
    var nav = cap.append('div.cb-nav')
    back = nav.append('button').text('Back').on('click', function(){ go(window.__cubeStep - 1) })
    dots = nav.append('span.cb-dots').appendMany('button.cb-dot', STEPS)
      .at({'aria-label': function(d, i){ return 'step ' + (i + 1) }}).on('click', function(d, i){ go(i) })
    next = nav.append('button').text('Next').on('click', function(){ go(window.__cubeStep + 1) })
    txt = cap.append('div.cb-txt').appendMany('div', stepEls).html(function(el){ return el.innerHTML })
    // the box in canvas px, with a little air, for the framing to keep the data clear of
    var cn = cap.node()
    if (capOver) capRect = [cn.offsetLeft - 8, -10, cn.offsetLeft + cn.offsetWidth + 8, cn.offsetHeight + 10]
  }
  fitAll()
  function setCap(i){
    if (!story) return
    dots.classed('on', function(d, j){ return j === i }); txt.classed('on', function(d, j){ return j === i })
    back.property('disabled', i === 0); next.property('disabled', i === STEPS.length - 1)
  }
  function go(i){
    if (i < 0 || i >= STEPS.length) return
    prevStep = window.__cubeStep
    var jump = Math.abs(i - prevStep) > 1
    window.__cubeStep = i; setCap(i)
    view = STEPS[i].view || 'tilt'
    btns.classed('on', function(d){ return d[0] === view })
    slider.property('value', VIEW[view][0] / deg)
    // the replay of a sweep starts from the step's own start, so going forward one step
    // never shows a sweep from a later state
    flyTo(stateOf(i), jump, jump ? null : STEPS[i].dur, jump ? null : STEPS[i].wait)
  }
  // arrow keys step while the chart is on screen
  d3.select(window).on('keydown.cube', story ? function(){
    var e = d3.event, r = sel.node().getBoundingClientRect()
    if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return
    if (r.bottom < 0 || r.top > innerHeight) return
    e.preventDefault(); go(window.__cubeStep + (e.key === 'ArrowRight' ? 1 : -1))
  } : null)

  // a redraw (resize, the companion data arriving) lands on the current step's state
  cur = stateOf(window.__cubeStep)
  view = STEPS[window.__cubeStep].view || 'tilt'
  btns.classed('on', function(d){ return d[0] === view })
  slider.property('value', cur.pitch / deg)
  setCap(window.__cubeStep)
  // the first time the chart scrolls into view, step 1 starts from the empty floor and the
  // first count rises on it
  if (window.__cubeIO) window.__cubeIO.disconnect()
  if (story && !reduce && !window.__cubeIntro && window.__cubeStep === 0 && window.IntersectionObserver){
    cur.T = PRE
    window.__cubeIO = new IntersectionObserver(function(es){
      if (!es[0].isIntersecting) return
      window.__cubeIO.disconnect(); window.__cubeIntro = true
      setTimeout(function(){ if (window.__cubeStep === 0 && !busyOf()) flyTo(stateOf(0), false, STEPS[0].dur) }, 300)
    }, {threshold: 0.6})
    window.__cubeIO.observe(canvas)
  }
  render()
}
