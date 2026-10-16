// Small multiples of household net worth on log-spaced bins, one panel per survey year.
// Self-contained: wealthHist.mount({sel, histUrl, cutUrl, dollarsSel}) renders controls, legend and
// panels into `sel`. Classes are prefixed wh-; needs d3 (jetpack) and util.js (COLORS, LABELS, fmtUsd).
// dollarsSel: an existing nominal/real toggle to follow (e.g. the main page's '.global .dollars');
// omit it and the module draws its own.
window.wealthHist = (function(){
  var MIN_N = 30, BAR = '#7d8fa6', SPARSE = '#c3ccd7', FLOOR = 1e-5, LOGTOP = .15
  var FORBES = '#3a3a3a', FLOOR_H = 4e-9   // households log y reaches one household in ~250M, so single Forbes members show
  var FIT = [7, 9]   // log10 $ range for the power-law fit line ($10M to $1B)

  var CSS = `
.wh-root .wh-controls{ display: flex; flex-wrap: wrap; gap: 6px 16px; margin-bottom: 6px; }
.wh-root .wh-ctl{ display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
.wh-root .wh-title{ font-size: 16px; margin: 18px 0 6px; font-weight: 600; }
.wh-root .wh-grid{ display: grid; column-gap: 14px; row-gap: 18px; margin-top: 12px; }
.wh-root .wh-panel-title{ font-size: 13px; font-weight: 600; color: #333; margin: 0 0 2px 0; }
.wh-root .wh-legend{ display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 12px; color: #555; margin-top: 8px; align-items: center; }
.wh-root .wh-legend .wh-sw{ display: inline-block; vertical-align: middle; margin-right: 5px; }
.wh-root .wh-bar{ shape-rendering: crispEdges; }
.wh-root .wh-forbes{ shape-rendering: crispEdges; fill: ${FORBES}; }
.wh-root .wh-panel-note{ font-weight: 400; color: #999; }
.wh-root .wh-ghost{ fill: none; stroke: #1a1a1a; stroke-width: .9px; stroke-opacity: .55; stroke-linejoin: round; pointer-events: none; }
.wh-root .wh-fit{ stroke: #1a1a1a; stroke-width: 1px; stroke-dasharray: 3 2; pointer-events: none; }
.wh-root .wh-fit-label{ font-size: 10px; fill: #333; paint-order: stroke; stroke: #EAECED; stroke-width: 3px; }
.wh-root .wh-cut{ stroke-width: 1.5px; pointer-events: none; }
.wh-root .wh-cut-label, .wh-root .wh-neg-val{ font-size: 10px; fill: #555; }
.wh-root .wh-hover{ fill: rgba(0,0,0,0); }
.wh-root .wh-hover.active{ fill: rgba(29,53,87,.1); }
.wh-root .axis text{ font-size: 10px; }
`

  function toggle(parent, label, cls, opts, cur, cb){
    var g = parent.append('span.wh-ctl')
    g.append('span.ctl-label').text(label)
    var btns = g.append('span.toggle.' + cls).appendMany('button', opts)
      .text(d => d[1]).at({'data-v': d => d[0]}).classed('on', d => d[0] == cur)
      .on('click', d => { btns.classed('on', e => e == d); cb(d[0]) })
  }

  function mount(opts){
    if (!document.getElementById('wh-style')) d3.select('head').append('style#wh-style').text(CSS)
    var root = d3.select(opts.sel).html('').classed('wh-root', true)
    var state = {real: true, weight: 'h', compare: 'first', ylog: true}
    var data = {}
    var tt = d3.select('body').selectAppend('div.tooltip.tooltip-hidden.wh-tooltip')
    function render(){ if (data.hist && data.cut) draw(root, data.hist, data.cut, state, tt) }

    var ctl = root.append('div.wh-controls')
    if (opts.dollarsSel){
      var ext = d3.selectAll(opts.dollarsSel + ' button')
      ext.each(function(){ if (d3.select(this).classed('on')) state.real = this.dataset.v == 'real' })
      ext.on('click.wealthHist', function(){ state.real = this.dataset.v == 'real'; render() })
    } else {
      toggle(ctl, 'dollars', 'wh-dollars', [['nominal', 'nominal'], ['real', '2025 dollars']], 'real', v => { state.real = v == 'real'; render() })
    }
    toggle(ctl, 'share of', 'wh-weight', [['h', 'households'], ['d', 'net worth']], state.weight, v => { state.weight = v; render() })
    toggle(ctl, 'y', 'wh-yscale', [['lin', 'linear'], ['log', 'log']], 'log', v => { state.ylog = v == 'log'; render() })
    toggle(ctl, 'compare to', 'wh-compare', [['first', '1989'], ['prev', 'previous survey'], ['none', 'none']], state.compare, v => { state.compare = v; render() })
    root.append('h2.wh-title')
    root.append('div.wh-legend')
    root.append('div.wh-grid')

    var V = opts.v || '20261016c'
    Promise.all([fetch((opts.histUrl || 'hist.json') + '?v=' + V).then(r => r.json()),
                 fetch((opts.cutUrl || 'cutoffs.json') + '?v=' + V).then(r => r.json())])
      .then(([h, c]) => { data.hist = h; data.cut = c; render() })
      .catch(e => root.select('.wh-grid').text('could not load hist.json'))

    var rT, lastW = window.innerWidth
    d3.select(window).on('resize.wealthHist' + (opts.id || ''), () => {
      if (window.innerWidth == lastW) return
      lastW = window.innerWidth
      clearTimeout(rT); rT = setTimeout(render, 150)
    })
    return {state, render}
  }

  // least squares slope of log10(share) on log10($) over bins in FIT with a nonzero share
  function paretoFit(r, wk, lg0, perDec){
    var pts = []
    r[wk].forEach((v, b) => {
      if (b < 2 || v <= 0) return
      var x = lg0 + (b - 2 + .5)/perDec
      if (x >= FIT[0] && x < FIT[1]) pts.push([x, Math.log10(v)])
    })
    if (pts.length < 4) return null
    var mx = d3.mean(pts, d => d[0]), my = d3.mean(pts, d => d[1])
    var slope = d3.sum(pts, d => (d[0] - mx)*(d[1] - my)) / d3.sum(pts, d => (d[0] - mx)*(d[0] - mx))
    return {slope, at: x => my + slope*(x - mx)}
  }

  function draw(root, hist, cut, state, tt){
    var recs = hist[state.real ? 'real' : 'nominal'], wk = state.weight, ylog = state.ylog
    var perDec = hist.perDecade
    var lg0 = Math.log10(hist.lo), lgEnd = Math.log10(hist.hiForbes || hist.hi)
    var nb = 2 + Math.round((lgEnd - lg0)*perDec)
    // Forbes 400 overlay: on top of SCF households (log y), or as a share of SCF + Forbes wealth
    var showF = wk == 'd' || ylog
    var floor = ylog && wk == 'h' ? FLOOR_H : FLOOR
    var scaleOf = r => wk == 'd' && r.forbes ? r.forbes.scale : 1
    var val = (r, b) => (r[wk][b] || 0)*scaleOf(r)
    var pct = v => (Math.abs(v) < .00095 && v != 0 ? d3.format('.2r') : d3.format('.1f'))(v*100) + '%'
    var shown = v => ylog ? v >= floor : true    // log y: drop empty / below-floor bins

    var yMin, yMax
    if (ylog){ yMin = floor; yMax = LOGTOP }
    else {
      yMax = Math.ceil(d3.max(recs, r => d3.max(r[wk].slice(1), v => v*scaleOf(r)))*100 + .3)/100
      yMin = wk == 'd' ? d3.min(recs, r => r.d[0]*scaleOf(r))*1.2 : 0
    }

    root.select('.wh-title').text((wk == 'h' ? 'Share of households' : 'Share of total net worth') + ' per bin, by net worth')
    var hasF = recs.some(r => r.forbes)

    var gridSel = root.select('.wh-grid').html('')
    var cw = gridSel.node().getBoundingClientRect().width || 1000
    var cols = cw >= 860 ? 5 : cw >= 600 ? 3 : 2
    gridSel.st({gridTemplateColumns: 'repeat(' + cols + ', 1fr)'})
    var pw = Math.floor((cw - 14*(cols - 1))/cols)

    // legend
    var legend = root.select('.wh-legend').html('')
    cut.groups.forEach(g => {
      var it = legend.append('span')
      it.append('svg.wh-sw').at({width: 4, height: 13}).append('rect').at({x: 1, width: 1.5, height: 13, fill: util.COLORS[g]})
      it.append('span').text(util.LABELS[g] + ' cutoff')
    })
    if (state.compare != 'none'){
      var it = legend.append('span')
      it.append('svg.wh-sw').at({width: 18, height: 10}).append('path.wh-ghost').at({d: 'M0 9 H6 V2 H12 V6 H18'})
      it.append('span').text(state.compare == 'first' ? '1989' : 'previous survey')
    }
    if (ylog && wk == 'h'){
      var it = legend.append('span')
      it.append('svg.wh-sw').at({width: 18, height: 10}).append('path.wh-fit').at({d: 'M0 2 L18 9'})
      it.append('span').text('power-law fit, $10M–$1B (slope −α)')
    }
    var it = legend.append('span')
    it.append('svg.wh-sw').at({width: 10, height: 10}).append('rect').at({width: 10, height: 10, fill: SPARSE})
    it.append('span').text('fewer than 30 respondents')
    if (showF && hasF){
      var it = legend.append('span')
      it.append('svg.wh-sw').at({width: 10, height: 10}).append('rect.wh-forbes').at({width: 10, height: 10})
      it.append('span').text(wk == 'd' ? 'Forbes 400, same-year list (share of SCF + Forbes total)' : 'Forbes 400, same-year list (not in the SCF)')
    }

    var binLabel = b => {
      if (b == 0) return 'Below $0'
      if (b == 1) return '$0 to $1K'
      return util.fmtUsd(Math.pow(10, lg0 + (b - 2)/perDec)) + ' to ' + util.fmtUsd(Math.pow(10, lg0 + (b - 1)/perDec))
    }

    recs.forEach((r, yi) => {
      var year = r.year, col = yi % cols
      var cell = gridSel.append('div.wh-panel')
      var pt = cell.append('div.wh-panel-title').text(year)
      if (showF && hasF && !r.forbes) pt.append('span.wh-panel-note').text(' · no Forbes list')
      var c = d3.conventions({sel: cell.append('div'), totalWidth: pw, height: pw < 200 ? 110 : 128,
        margin: {top: 24, right: 6, bottom: 18, left: floor < FLOOR ? 40 : 34}})

      // x layout: two categorical bars (<$0, $0-1K), a gap, then the log axis
      var bw0 = c.width / ((lgEnd - lg0)*perDec + 6)
      var lw = Math.max(5, bw0*1.6), gap = 6
      var xL = [0, lw + 1]
      c.x = d3.scaleLinear().domain([lg0, lgEnd]).range([2*lw + 1 + gap, c.width])
      c.y = ylog ? d3.scaleLog().domain([yMin, yMax]).range([c.height, 0]).clamp(true)
                 : d3.scaleLinear().domain([yMin, yMax]).range([c.height, 0])
      var base = ylog ? c.height : c.y(0)

      c.svg.append('g.x.axis').translate(c.height, 1)
        .call(d3.axisBottom(c.x).tickValues(d3.range(lg0, lgEnd + .01, 1)).tickFormat(d => (pw < 240 ? {4: '$10K', 7: '$10M', 10: '$10B'} : {4: '$10K', 6: '$1M', 8: '$100M', 10: '$10B'})[d] || ''))
      var yT = !ylog ? d3.range(0, yMax + 1e-9, .02).map(v => Math.round(v*100)/100)
        : floor < FLOOR ? [1e-8, 1e-6, 1e-4, 1e-2] : [1e-5, 1e-4, 1e-3, 1e-2, 1e-1]
      var yF = ylog ? (d => ({1e-8: '1/100M', 1e-6: '1/1M', 1e-5: '.001%', 1e-4: '.01%', 1e-3: '.1%', 1e-2: '1%', 1e-1: '10%'})[d]) : d3.format('.0%')
      c.svg.append('g.y.axis').call(d3.axisLeft(c.y).tickValues(yT).tickFormat(d => col == 0 ? yF(d) : ''))
      // ggPlot chrome (util keeps its ggPlot private)
      c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
      c.svg.selectAll('.domain').remove()
      c.svg.selectAll('.tick').selectAll('line').remove()
      c.svg.selectAll('.x text').at({y: 5})
      c.svg.selectAll('.y text').at({x: -4})
      c.svg.selectAll('.x .tick').append('path.grid').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
      c.svg.selectAll('.y .tick').append('path.grid').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
      c.svg.append('rect').at({x: 2*lw + 1, width: gap, y: -1, height: c.height + 2, fill: '#fff'})
      c.svg.append('text').at({x: lw + .5, y: c.height + 13, textAnchor: 'middle', fill: '#8a8a8a'}).st({fontSize: 10}).text('<$1K')
      if (!ylog && yMin < 0) c.svg.append('path').at({d: 'M 0 ' + c.y(0) + ' H ' + c.width, stroke: '#9aa3ad', strokeWidth: 1})

      var bx0 = b => b < 2 ? xL[b] : c.x(lg0 + (b - 2)/perDec)
      var bx1 = b => b < 2 ? xL[b] + lw : c.x(lg0 + (b - 1)/perDec)
      var bins = d3.range(nb).map(b => ({b, v: val(r, b), n: r.n[b] || 0, f: r.forbes && r.forbes.n[b] || 0}))
      var clipTop = v => Math.min(yMax, v)

      c.svg.appendMany('rect.wh-bar', bins.filter(d => d.b < r[wk].length && shown(d.v)))
        .at({x: d => bx0(d.b) + .25, width: d => Math.max(.5, bx1(d.b) - bx0(d.b) - .5),
          y: d => ylog ? c.y(d.v) : c.y(Math.max(0, clipTop(d.v))),
          height: d => ylog ? c.height - c.y(d.v) : Math.abs(c.y(clipTop(d.v)) - base),
          fill: d => d.n < MIN_N ? SPARSE : BAR})
      // Forbes 400 stacked on the SCF bar of the same bin (the SCF excludes them), so bar = SCF + Forbes
      if (showF && r.forbes){
        var fv = b => r.forbes[wk][b]
        var fb = bins.filter(d => d.f > 0 && (!ylog || fv(d.b) + d.v >= floor))
        var top = d => Math.min(yMax, d.v + fv(d.b)), bot = d => shown(d.v) && d.v > 0 ? d.v : (ylog ? yMin : 0)
        c.svg.appendMany('rect.wh-forbes', fb)
          .at({x: d => bx0(d.b) + .25, width: d => Math.max(.5, bx1(d.b) - bx0(d.b) - .5),
            y: d => c.y(top(d)), height: d => Math.max(.75, (ylog ? c.y(Math.max(yMin, bot(d))) : c.y(bot(d))) - c.y(top(d)))})
      }
      var clipped = bins.filter(d => d.v > yMax)
      c.svg.appendMany('path', clipped).at({d: d => ['M', bx0(d.b) - 1, 6, 'L', bx1(d.b) + 1, 3].join(' '), stroke: '#fff', strokeWidth: 2})
      if (wk == 'h') c.svg.append('text.wh-neg-val').at({x: xL[0], y: -5}).text(d3.format('.0f')(r.h[0]*100) + '%')

      // comparison outline: step line over shown bins, broken at gaps
      var ci = state.compare == 'first' ? 0 : state.compare == 'prev' ? yi - 1 : -1
      var cmp = ci >= 0 && ci != yi ? recs[ci] : null
      if (cmp){
        var cv = b => val(cmp, b)
        var ok = b => shown(cv(b)) && cv(b) <= yMax
        var hy = b => c.y(Math.max(yMin, cv(b)))
        var d = [0, 1].filter(ok).map(b => 'M' + bx0(b) + ',' + hy(b) + 'H' + bx1(b)).join('')
        var open = false
        for (var b = 2; b < cmp[wk].length; b++){
          if (!ok(b)){ if (open && !ylog) d += 'V' + base; open = false; continue }
          d += open ? 'V' + hy(b) : 'M' + bx0(b) + ',' + (ylog ? hy(b) : base) + 'V' + hy(b)
          d += 'H' + bx1(b); open = true
        }
        if (open && !ylog) d += 'V' + base
        c.svg.append('path.wh-ghost').at({d})
      }

      // power-law fit over the top tail (households, log y)
      if (ylog && wk == 'h'){
        var f = paretoFit(r, wk, lg0, perDec)
        if (f){
          var xa = FIT[0], xb = FIT[1]
          c.svg.append('line.wh-fit').at({x1: c.x(xa), y1: c.y(Math.pow(10, f.at(xa))), x2: c.x(xb), y2: c.y(Math.pow(10, f.at(xb)))})
          c.svg.append('text.wh-fit-label').at({x: c.x(xb) + 4, y: Math.min(c.height - 4, c.y(Math.pow(10, f.at(xb))) - 2)})
            .text('α ' + d3.format('.1f')(-f.slope))
        }
      }

      // cutoff ticks
      var k = state.real ? 1 : cut.toNominal[yi]
      var cuts = cut.groups.map(g => ({g, v: cut.real[g][yi]*k}))
      c.svg.appendMany('line.wh-cut', cuts)
        .at({x1: d => c.x(Math.log10(d.v)), x2: d => c.x(Math.log10(d.v)), y1: -2, y2: c.height, stroke: d => util.COLORS[d.g]})
      if (yi == 0){
        var short = {top50: '50%', top10: '10%', top1: '1%', top01: '.1%'}
        c.svg.appendMany('text.wh-cut-label', cuts)
          .at({x: d => c.x(Math.log10(d.v)), y: d => d.g == 'top10' || d.g == 'top01' ? -15 : -5, textAnchor: d => d.g == 'top01' ? 'start' : 'middle'})
          .text(d => short[d.g])
      }

      // hover
      var hov = c.svg.appendMany('rect.wh-hover', bins.filter(d => d.b < r[wk].length || d.f))
        .at({x: d => bx0(d.b), width: d => bx1(d.b) - bx0(d.b), y: 0, height: c.height})
        .on('mousemove', function(d){
          hov.classed('active', e => e == d)
          var F = r.forbes, sc = F ? F.scale : 1
          var rows = [['households', pct(r.h[d.b] || 0)], ['net worth', pct((r.d[d.b] || 0)*sc)]]
          if (cmp) rows.push([cmp.year + ' ' + (wk == 'h' ? 'households' : 'net worth'), pct(val(cmp, d.b))])
          rows.push(['respondents', d3.format(',.0f')(d.n) + (d.n < MIN_N ? ' (few)' : '')])
          if (!d.n && d.f) rows = []
          if (F && d.f) rows.push(['Forbes 400 members', d.f + (F.complete ? '' : ' (partial list, gaps interpolated)')],
            ['Forbes 400 net worth', pct(F.d[d.b])])
          tt.html('<div class="tt-q">' + year + ': ' + binLabel(d.b) + '</div>' + rows.map(x =>
            '<div class="tt-row"><span>' + x[0] + '</span><span class="v">' + x[1] + '</span></div>').join(''))
            .classed('tooltip-hidden', false)
          var ttW = tt.node().offsetWidth, ex = d3.event.pageX, ey = d3.event.pageY
          var left = ex + 16 + ttW > window.scrollX + document.documentElement.clientWidth ? ex - 16 - ttW : ex + 16
          tt.st({left: left, top: ey - 20})
        })
        .on('mouseleave', () => {
          hov.classed('active', false)
          tt.classed('tooltip-hidden', true)
        })
    })
  }

  return {mount, draw}
})()
