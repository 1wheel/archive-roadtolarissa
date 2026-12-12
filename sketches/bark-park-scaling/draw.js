// Three charts from curves.json (bpscale/analyze.py): the train-compute frontier, Elo against
// play-time search for fixed nets, and the iso-Elo train/test tradeoff.
var SIZE_COLORS = ['#a6761d', '#4daf4a', '#ff7f00', '#377eb8', '#984ea3', '#e41a1c']
var fmtE = d3.format(',.0f')
var fmtF = d => {
  var e = Math.floor(Math.log10(d)), m = d / Math.pow(10, e)
  return (Math.abs(m - 1) < 1e-6 ? '' : (+m.toFixed(2)) + '×') + '10' + sup(e)
}
function sup(n){ return String(n).split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'['0123456789'.indexOf(c)] || '⁻').join('') }
function sizeLabel(a){ return a.blocks + '×' + a.width }
function anchorLabel(n, narrow){
  if (n == 'random' || narrow) return n
  var m = n.match(/^ab(\d+)(?:r(\d+))?$/)
  return m ? 'alpha-beta d' + m[1] + (m[2] ? ', ' + m[2] + '% random' : '') : n
}

function panel(sel, opts){
  var node = sel.node()
  var w = Math.min(node.getBoundingClientRect().width || 900, 900)
  var c = d3.conventions({sel: sel.html(''), totalWidth: w, height: opts.height || 330,
    margin: {top: 10, right: w < 600 ? 50 : 130, bottom: 40, left: 56}})
  c.narrow = w < 600
  c.x = (opts.xlog ? d3.scaleLog() : d3.scaleLinear()).domain(opts.x).range([0, c.width])
  c.y = (opts.ylog ? d3.scaleLog() : d3.scaleLinear()).domain(opts.y).range([c.height, 0])
  c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
  var xt = opts.xticks || (opts.xlog ? logTicks(c.x.domain()) : c.x.ticks(6))
  var yt = opts.ylog ? logTicks(c.y.domain()) : c.y.ticks(6)
  var g = c.svg.append('g.grid')
  g.appendMany('line', xt).at({x1: c.x, x2: c.x, y1: 0, y2: c.height})
  g.appendMany('line', yt).at({y1: c.y, y2: c.y, x1: 0, x2: c.width})
  c.svg.append('g.axis').translate([0, c.height]).call(d3.axisBottom(c.x).tickValues(xt).tickFormat(opts.xfmt || (opts.xlog ? fmtF : fmtE)))
  c.svg.append('g.axis').call(d3.axisLeft(c.y).tickValues(yt).tickFormat(opts.ylog ? fmtF : fmtE))
  c.svg.append('text.axis-label').text(opts.xlabel).at({x: c.width / 2, y: c.height + 34, textAnchor: 'middle'})
  c.svg.append('text.axis-label').text(opts.ylabel).at({x: -c.height / 2, y: -44, textAnchor: 'middle', transform: 'rotate(-90)'})
  c.plot = c.svg.append('g')
  var id = 'clip-' + (sel.node().parentNode.className + ' ' + sel.node().className).replace(/\W+/g, '-')
  c.svg.append('clipPath').attr('id', id).append('rect').at({width: c.width, height: c.height})
  c.clip = 'url(#' + id + ')'   // for lines that may run past the panel
  return c
}
function logTicks(dom){
  var out = []
  for (var e = Math.ceil(Math.log10(dom[0])); e <= Math.floor(Math.log10(dom[1])); e++) out.push(Math.pow(10, e))
  return out
}

function drawAnchors(c, D){
  var g = c.plot.append('g')
  var as = D.anchors.filter(a => a.elo >= c.y.domain()[0] && a.elo <= c.y.domain()[1])
    .sort((a, b) => a.elo - b.elo)
  var ly = as.map(a => c.y(a.elo))   // labels pushed apart, bottom up, 11px each
  for (var i = 1; i < ly.length; i++) ly[i] = Math.min(ly[i], ly[i - 1] - 11)
  as.forEach((a, i) => {
    g.append('line.anchor-line').at({x1: 0, x2: c.width, y1: c.y(a.elo), y2: c.y(a.elo)})
    g.append('text.anchor-label').text(anchorLabel(a.name, c.narrow)).at({x: c.width + 4, y: ly[i], dy: '.33em'})
  })
}

function hoverDots(c, pts, x, y, r, color, tip){
  c.plot.appendMany('circle', pts).at({cx: d => c.x(x(d)), cy: d => c.y(y(d)), r: r, fill: color, stroke: '#fff', strokeWidth: .5})
    .on('mouseover', d => S.tip(d, tip(d)))
    .on('mouseout', () => S.tip(null))
    .on('click', d => S.tip(d, tip(d), true))
}

function agentTip(a){
  return `<b>${a.run}</b> (${sizeLabel(a)}, ${d3.format(',')(a.params)} params)<br>` +
    `step ${d3.format(',')(a.step)} · ${a.sims} sims (${a.evals} evals/move)<br>` +
    `train ${fmtF(a.train_flops)} FLOPs · test ${fmtF(a.test_flops)} FLOPs/move<br>` +
    `Elo <b>${fmtE(a.elo)}</b> ± ${fmtE(a.se)} (${a.games} games)`
}

window.drawFrontier = function(D){
  var trainSims = 32
  var pts = D.agents.filter(a => a.sims == trainSims)
  var sizes = S.sizes
  var c = panel(d3.select('.c-frontier .chart'), {
    xlog: true, x: d3.extent(pts, d => d.train_flops), y: S.yDomain,
    xlabel: 'training compute (FLOPs)', ylabel: 'Elo at 32 sims (random = 0)'})
  drawAnchors(c, D)
  var line = d3.line().x(d => c.x(d[0])).y(d => c.y(d[1]))
  var mine = d => d.run.endsWith('-s' + S.seed)
  d3.nestBy(pts, d => d.run).sort((a, b) => mine(a[0]) - mine(b[0])).forEach(run => {
    run.sort((a, b) => a.train_flops - b.train_flops)
    var col = SIZE_COLORS[sizes.indexOf(sizeLabel(run[0]))]
    c.plot.append('path').at({d: line(run.map(d => [d.train_flops, d.elo])), fill: 'none', stroke: col, strokeWidth: 1.2, opacity: mine(run[0]) ? .6 : .14})
  })
  Object.keys(D.frontier).sort((a, b) => (a == S.seed) - (b == S.seed)).forEach(s => {
    var f = D.frontier[s]
    c.plot.append('path').at({d: line(f.F.map((x, i) => [x, f.E[i]])), fill: 'none', stroke: '#1d3557', strokeWidth: 2, opacity: s == S.seed ? .85 : .2})
    if (f.slope && s == S.seed){   // fitted incline over the rise
      var lo = d3.min(f.F), hi = d3.max(f.F)
      var xs = f.F.filter((x, i) => f.E[i] > f.E[0] + .2 * (f.E[f.E.length - 1] - f.E[0]) && f.E[i] < f.E[0] + .8 * (f.E[f.E.length - 1] - f.E[0]))
      if (xs.length > 1) c.plot.append('path').at({d: line(d3.extent(xs).map(x => [x, f.slope * Math.log10(x) + f.c])), stroke: '#1d3557', strokeDasharray: '5 3', strokeWidth: 1, fill: 'none'})
    }
  })
  hoverDots(c, pts.filter(mine), d => d.train_flops, d => d.elo, 2.2, d => SIZE_COLORS[sizes.indexOf(sizeLabel(d))], agentTip)
  // Jones's 510 Elo per decade, through the middle of the mean frontier
  var fs = D.frontier_slope
  var f0 = D.frontier[S.seed]
  if (f0){
    var mid = f0.F[Math.floor(f0.F.length / 2)], em = f0.E[Math.floor(f0.F.length / 2)]
    var xj = [mid / 10, mid * 10].map(x => Math.max(c.x.domain()[0], Math.min(c.x.domain()[1], x)))
    c.plot.append('path').at({d: line(xj.map(x => [x, em + 510 * Math.log10(x / mid)])), stroke: '#999', strokeWidth: 1.5, strokeDasharray: '1 3', fill: 'none', clipPath: c.clip})
    var xl = Math.min(c.x(xj[1]), c.width - 4), yl = Math.max(c.narrow ? S.sizes.length * 15 + 34 : 12, c.y(em + 510 * Math.log10(c.x.invert(xl) / mid)))
    c.plot.append('text.ann').text('Jones: 510 Elo per 10×').at({x: xl, y: yl, dy: '.33em', textAnchor: 'end'})
  }
  // legend
  var lg = c.svg.append('g').translate([8, 8])
  sizes.forEach((s, i) => {
    lg.append('rect').at({x: 0, y: i * 15, width: 10, height: 10, fill: SIZE_COLORS[i]})
    lg.append('text.ann').text(s + ' (blocks×width)').at({x: 14, y: i * 15 + 9})
  })
  lg.append('line').at({x1: 0, x2: 10, y1: sizes.length * 15 + 5, y2: sizes.length * 15 + 5, stroke: '#1d3557', strokeWidth: 2})
  lg.append('text.ann').text(D.seeds.length > 1 ? 'frontier (best so far), seed ' + S.seed : 'frontier (best so far)').at({x: 14, y: sizes.length * 15 + 9})
}

window.drawTest = function(D){
  var seed = S.seed
  var pts = D.agents.filter(a => a.run.endsWith('-s' + seed))
  var c = panel(d3.select('.c-test .chart'), {
    xlog: true, x: d3.extent(D.agents, d => d.test_flops), y: S.yDomain,
    xlabel: 'play-time compute per move (FLOPs = evals × 2 × params)', ylabel: 'Elo'})
  drawAnchors(c, D)
  var line = d3.line().x(d => c.x(d.test_flops)).y(d => c.y(d.elo))
  d3.nestBy(pts, d => d.run).forEach(run => {
    var steps = d3.set(run.filter(d => d.sims == 128).map(d => d.step)).values().map(Number).sort(d3.ascending)
    var show = [steps[Math.round((steps.length - 1) / 3)], steps[Math.round(2 * (steps.length - 1) / 3)], steps[steps.length - 1]]
    var col = SIZE_COLORS[S.sizes.indexOf(sizeLabel(run[0]))]
    show.forEach((st, k) => {
      var l = run.filter(d => d.step == st).sort((a, b) => a.test_flops - b.test_flops)
      c.plot.append('path').at({d: line(l), fill: 'none', stroke: col, strokeWidth: 1.4, opacity: [.35, .6, 1][k]})
      hoverDots(c, l, d => d.test_flops, d => d.elo, 2.2, col, agentTip)
      if (k == 2){
        var last = l[l.length - 1]
        c.plot.append('text.ann').text(sizeLabel(last)).at({x: c.x(last.test_flops) - 4, y: c.y(last.elo) + 14, textAnchor: 'end'}).st({fill: col})
      }
    })
  })
  d3.select('.c-test .note').text('per size: checkpoints at 1/3, 2/3 and the end of training (fainter = earlier)')
}

window.drawTrade = function(D){
  // A few Elo levels that at least three sizes reach (in two seeds or more), as in Jones's figure:
  // per level, the least training compute that reaches it at each play-time budget, and the fit.
  if (!S.levels){
    var count = {}
    Object.values(D.tradeoff).forEach(t => d3.nestBy(t.points.filter(d => d.fit), d => d.elo).forEach(lv => {
      if (d3.set(lv.map(d => d.size)).size() >= 3) count[lv.key] = (count[lv.key] || 0) + 1
    }))
    var ok = Object.keys(count).filter(k => count[k] >= 2).map(Number).sort(d3.descending)
    S.levels = []   // from the top down, at least 250 Elo apart, at most four
    ok.forEach(L => { if (S.levels.length < 4 && S.levels.every(x => x - L >= 250)) S.levels.push(L) })
    S.levels.sort(d3.ascending)
  }
  var all = []
  Object.values(D.tradeoff).forEach(v => all = all.concat(v.points.filter(d => d.fit && S.levels.includes(d.elo))))
  var c = panel(d3.select('.c-trade .chart'), {
    xlog: true, ylog: true,
    x: d3.extent(all, d => Math.pow(10, d.log_train)).map((v, i) => v * [.5, 2][i]),
    y: d3.extent(all, d => Math.pow(10, d.log_test)).map((v, i) => v * [.5, 2][i]),
    xlabel: 'training compute (FLOPs)', ylabel: 'play-time compute per move (FLOPs)'})
  var t = D.tradeoff[S.seed]
  var col = d3.scaleOrdinal().domain(S.levels).range(['#8fb3d9', '#4a7fb5', '#1d3557', '#0b1626'])
  var line = d3.line().x(d => c.x(Math.pow(10, d.log_train))).y(d => c.y(Math.pow(10, d.log_test)))
  var f = t && t.fit
  S.levels.forEach(L => {
    var lv = t ? t.points.filter(d => d.fit && d.elo == L).sort((a, b) => a.log_test - b.log_test) : []
    if (!lv.length) return
    if (f){   // Jones's form, log test = a log train + b elo + c, across the level's points
      var xs = d3.extent(lv, d => d.log_train).map((x, i) => x + [-.15, .15][i])
      var seg = xs.map(x => ({log_train: x, log_test: f.a * x + f.b * L + f.c}))
      c.plot.append('path').at({d: line(seg), fill: 'none', stroke: col(L), strokeWidth: 2, clipPath: c.clip})
    }
    hoverDots(c, lv, d => Math.pow(10, d.log_train), d => Math.pow(10, d.log_test), 3, col(L),
      d => `Elo ${fmtE(d.elo)}: <b>${d.size.replace(/w(\d+)b(\d+)/, '$2×$1')}</b> at ${d.sims} sims<br>train ${fmtF(Math.pow(10, d.log_train))} · test ${fmtF(Math.pow(10, d.log_test))} FLOPs/move`)
    var x0 = d3.min(lv, d => d.log_train) - .15, y0 = f ? f.a * x0 + f.b * L + f.c : d3.max(lv, d => d.log_test)   // label the upper-left end of the line
    var px = c.x(Math.pow(10, x0)), inside = px > 70   // too near the axis: label to the right, just above the line
    c.plot.append('text.ann').text(fmtE(L) + ' Elo').at({x: inside ? px - 4 : px + 8, y: c.y(Math.pow(10, y0)) - (inside ? 0 : 8), dy: '.33em', textAnchor: inside ? 'end' : 'start'}).st({fill: col(L), fontWeight: 600})
  })
  d3.select('.c-trade .note').html(`dots: the least training that reaches each Elo at ${d3.set(all.map(d => d.sims)).values().join(', ')} sims (seed ${S.seed}) · lines: Jones's form fitted to every level, slope ${f ? d3.format('.2f')(f.a) : '–'} (Jones −1.2)`)
}

// Runs past the sweep (curves.json `long`, prep.py): Elo at the chosen eval sims against self-play
// games or training FLOPs. The lr-decay resumes start from their seed's 1M-game 4×512 checkpoint.
var LONG_STYLE = {
  '4x512': {color: '#e41a1c'}, '5x768': {color: '#1b9e77'}, '5x768rr1': {color: '#1b9e77', dash: '4 3'},
  'sims64': {color: '#8a8a8a'}, 'lr1e-4': {color: '#1d3557', width: 2.6}, 'cos': {color: '#1d3557', width: 2.6, dash: '6 3'},
  'cos500k': {color: '#1d3557', dash: '1 3'},
}
var DECAY = ['lr1e-4', 'cos']
var fmtG = d => d >= 1e6 ? +(d / 1e6).toFixed(2) + 'M' : +(d / 1e3).toFixed(0) + 'k'

window.drawLong = function(D, sel, xKey, zoom){
  var sims = S.sims
  var x0 = zoom ? 7.8e5 : xKey == 'games' ? 2e4 : 1.5e14
  var lines = D.long.map(l => {
    var p = l.points.filter(d => d.sims == sims)
    if (DECAY.includes(l.key)){   // start from the 1M-game checkpoint it resumed from
      var base = D.long.filter(b => b.key == '4x512' && b.seed == l.seed)[0]
      var b = base && base.points.filter(d => d.sims == sims && d.games >= 999000)[0]
      if (b && p.length) p = [b].concat(p)
    }
    return {l: l, p: p.filter(d => d[xKey] >= x0)}
  }).filter(d => d.p.length > 1)
  var all = d3.merge(lines.map(d => d.p))
  var xmax = d3.max(all, d => d[xKey])
  var c = panel(sel, {
    xlog: !zoom, x: [x0, zoom ? xmax + 1e5 : xmax * 1.9], height: zoom ? 260 : 330, y: [Math.floor((d3.min(all, d => d.elo) - 40) / 100) * 100, Math.ceil((d3.max(all, d => d.elo) + 40) / 100) * 100],
    xticks: zoom ? [8e5, 9e5, 1e6, 1.1e6] : xKey == 'games' ? [2e4, 5e4, 1e5, 2e5, 5e5, 1e6] : [2e14, 5e14, 1e15, 2e15, 5e15, 1e16],
    xfmt: xKey == 'games' ? fmtG : null,
    xlabel: xKey == 'games' ? 'self-play games' : 'training compute (FLOPs)', ylabel: 'Elo at ' + sims + ' sims (random = 0)'})
  drawAnchors(c, D)
  // the lr-decay stretch, 1M to 1.1M games
  var dec = d3.merge(lines.filter(d => DECAY.includes(d.l.key)).map(d => d.p))
  if (dec.length){
    var dx = d3.extent(dec, d => d[xKey])
    c.plot.append('rect.decay').at({x: c.x(dx[0]), width: c.x(dx[1]) - c.x(dx[0]), y: 0, height: c.height})
    c.plot.append('text.ann').text('lr decay').at({x: c.x(dx[0]) - 4, y: c.height - 8, textAnchor: 'end'})
  }
  var line = d3.line().x(d => c.x(d[xKey])).y(d => c.y(d.elo))
  var name = d => d.l.short + ' s' + d.l.seed
  var g = c.plot.appendMany('g.long', lines.sort((a, b) => DECAY.includes(a.l.key) - DECAY.includes(b.l.key)))
  var st = d => LONG_STYLE[d.l.key]
  g.append('path').at({d: d => line(d.p), fill: 'none', stroke: d => st(d).color, strokeWidth: d => st(d).width || 1.4,
    strokeDasharray: d => st(d).dash || null, opacity: d => DECAY.includes(d.l.key) ? 1 : .75})
  var tip = (l, d) => `<b>${l.l.label}</b>, seed ${l.l.seed} <span class='dim'>(${d.run})</span><br>` +
    `${d3.format(',')(d.games)} self-play games · ${fmtF(d.train_flops)} FLOPs<br>` +
    `${d.sims} sims: Elo <b>${fmtE(d.elo)}</b> ± ${fmtE(d.se)} (${d.n} games)`
  g.each(function(l){
    d3.select(this).appendMany('circle', l.p).at({cx: d => c.x(d[xKey]), cy: d => c.y(d.elo), r: 2.4, fill: st(l).color, stroke: '#fff', strokeWidth: .5})
      .on('mouseover', d => { hl(l); S.tip(d, tip(l, d)) })
      .on('mouseout', () => { hl(null); S.tip(null) })
      .on('click', d => S.tip(d, tip(l, d), true))
  })
  function hl(l){ g.classed('faded', d => l && d != l) }
  // end labels for the lr-decay runs, pushed apart top down
  var ends = lines.filter(d => DECAY.includes(d.l.key)).map(d => ({d: d, e: d.p[d.p.length - 1]}))
    .sort((a, b) => b.e.elo - a.e.elo)
  var ly = ends.map(d => c.y(d.e.elo))
  for (var i = 1; i < ly.length; i++) ly[i] = Math.max(ly[i], ly[i - 1] + 12)
  ends.forEach((d, i) => c.plot.append('text.ann').text(name(d.d)).at({x: c.x(d.e[xKey]) + 6, y: ly[i], dy: '.33em'}).st({fill: '#1d3557'}))
  // legend, on the first chart only: one row per family that has a line at these sims
  if (zoom || xKey != 'games') return
  var keys = D.long.map(d => d.key).filter((k, i, a) => a.indexOf(k) == i && lines.some(d => d.l.key == k))
  var lg = c.svg.append('g').translate([8, 8])
  keys.forEach((k, i) => {
    var s = LONG_STYLE[k], lab = D.long.filter(d => d.key == k)[0].label
    lg.append('line').at({x1: 0, x2: 16, y1: i * 15 + 5, y2: i * 15 + 5, stroke: s.color, strokeWidth: s.width || 1.6, strokeDasharray: s.dash || null})
    lg.append('text.ann').text(lab).at({x: 21, y: i * 15 + 9})
  })
}
