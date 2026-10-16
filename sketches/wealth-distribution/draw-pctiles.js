// Dense percentiles: Zipf (log-log survival) plot, local Pareto exponent, decade-of-rank alpha by year.
// Self-contained component: drawPctiles(container, data, {real}) builds its own sections and controls
// inside `container`, keeps its state per instance, and namespaces every class with pct-.
// Returns {setReal(bool), redraw()}. Needs d3 v4 jetpack, util.js (lineChart, fmtUsd, COLORS) and a .tooltip div.
;(function(){
  var CSS = `
.pct-root .pct-z-line{ fill: none; stroke-width: 1.5px; stroke-linejoin: round; }
.pct-root .pct-z-line.pct-dim{ opacity: .45; stroke-width: 1px; }
.pct-root .pct-z-line.pct-ghost{ stroke: #c4c8cc; stroke-width: 1px; }
.pct-root .pct-z-line.pct-focus-line{ stroke-width: 2.5px; }
.pct-root .pct-z-band{ opacity: .25; pointer-events: none; }
.pct-root .pct-guide{ fill: none; stroke: #888; stroke-width: 1px; stroke-dasharray: 4 3; pointer-events: none; }
.pct-root .pct-note{ font-size: 11px; fill: #777; }
.pct-root .pct-forbes{ fill: #fff; stroke-width: 2px; pointer-events: none; }
.pct-root .pct-fdot{ pointer-events: none; }
.pct-root .pct-fdot.pct-dim{ opacity: .3; }
.pct-root .pct-forbes-link{ fill: none; stroke: #999; stroke-width: 1px; stroke-dasharray: 1 3; pointer-events: none; }
.pct-root .pct-mark-dot{ stroke: #fff; stroke-width: 2px; pointer-events: none; }
.pct-root .pct-mark-label{ font-size: 11px; fill: #333; paint-order: stroke; stroke: #EAECED; stroke-width: 3.5px; stroke-linejoin: round; pointer-events: none; }
.pct-root .pct-panel-title{ font-size: 12px; font-weight: 600; fill: #333; }
.pct-root .pct-multiples{ display: flex; flex-wrap: wrap; }
.pct-root .pct-lit-band{ fill: #fff; opacity: .7; }
.pct-root .pct-lnorm{ fill: none; stroke-width: 1.2px; stroke-dasharray: 2 3; opacity: .9; pointer-events: none; }
.pct-root .pct-a-band{ opacity: .1; pointer-events: none; }
.pct-root .pct-a-line{ fill: none; stroke-width: 2px; stroke-linejoin: round; }
.pct-root .pct-thin-n{ stroke-dasharray: 5 3; }
.pct-root .pct-hover-line{ stroke: #555; stroke-width: 1px; pointer-events: none; }
.pct-root .pct-hover-dot{ stroke: #fff; stroke-width: 2px; pointer-events: none; }
.pct-root .pct-end-label{ font-size: 12px; fill: #333; paint-order: stroke; stroke: #fff; stroke-width: 3.5px; stroke-linejoin: round; }
.pct-root .pct-years{ display: flex; flex-wrap: wrap; gap: 3px; margin: 2px 0 8px; }
.pct-root .pct-years button{ font: inherit; font-size: 11px; color: #555; background: #fff; border: 1px solid #e3e3e3; border-radius: 10px; padding: 1px 7px; cursor: pointer; }
.pct-root .pct-years button .pct-k{ display: inline-block; width: 10px; height: 3px; vertical-align: middle; margin-right: 4px; }
.pct-root .pct-years button.pct-on{ border-color: #1d3557; color: #1d3557; font-weight: 600; }
.pct-root .pct-key{ font-size: 11px; color: #888; margin: 4px 0 0; }
.pct-root .pct-key svg{ display: inline-block; vertical-align: middle; overflow: visible; }
`
  function injectCSS(){
    if (document.getElementById('pct-style')) return
    var s = document.createElement('style'); s.id = 'pct-style'; s.textContent = CSS; document.head.appendChild(s)
  }

  var fmtUsd = v => util.fmtUsd(v)
  var fmtShare = s => s >= .01 ? d3.format('.0f')(s*100) + '%' : s >= 1e-3 ? d3.format('.1f')(s*100) + '%'
    : s >= 1e-4 ? d3.format('.2f')(s*100) + '%' : d3.format('.4f')(s*100) + '%'
  var TICKLAB = {1: '100%', .5: '50%', .1: '10%', .01: '1%', .001: '0.1%', .0001: '0.01%', .00001: '0.001%', .000001: '0.0001%',
    1e-7: '0.00001%', 1e-8: '0.000001%', 1e-9: '0.0000001%'}
  var shareTickFmt = s => TICKLAB[s] || fmtShare(s)
  var usdTick = d => d >= 1e12 ? '$' + d/1e12 + 'T' : d >= 1e9 ? '$' + d/1e9 + 'B' : d >= 1e6 ? '$' + d/1e6 + 'M' : '$' + d/1e3 + 'K'
  var GROUPS = [[50, 'Top 50%'], [90, 'Top 10%'], [99, 'Top 1%'], [99.9, 'Top 0.1%']]
  var KEY_DASH = (dash, w) => `<svg width='22' height='6'><path d='M0 3H22' stroke='#555' stroke-width='${w}' stroke-dasharray='${dash}'/></svg>`
  var DIAMOND = `<svg width='12' height='12'><path d='M6 1L11 6L6 11L1 6Z' fill='#fff' stroke='#555' stroke-width='1.5'/></svg>`
  var DOTS = `<svg width='16' height='8'><circle cx='3' cy='4' r='1.8' fill='#555'/><circle cx='8' cy='4' r='1.8' fill='#555'/><circle cx='13' cy='4' r='1.8' fill='#555'/></svg>`
  var nInst = 0

  function ggPlot(c){
    c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
    c.svg.selectAll('.domain').remove()
    c.svg.selectAll('.tick').selectAll('line').remove()
    c.svg.selectAll('.x text').at({y: 6})
    c.svg.selectAll('.y text').at({x: -6})
    c.svg.selectAll('.x .tick').selectAppend('path.grid').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
    c.svg.selectAll('.y .tick').selectAppend('path.grid').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
  }
  function showTT(html){
    var tt = d3.select('.tooltip')
    tt.html(html).classed('tooltip-hidden', false)
    var ttW = tt.node().offsetWidth, ex = d3.event.pageX, ey = d3.event.pageY
    var left = ex + 16 + ttW > window.scrollX + document.documentElement.clientWidth ? ex - 16 - ttW : ex + 16
    tt.st({left: left, top: ey - 20})
  }
  var hideTT = () => d3.select('.tooltip').classed('tooltip-hidden', true)
  var row = (k, label, v) => '<div class="tt-row"><span>' + (k ? '<span class="k" style="background:' + k + '"></span>' : '') +
    label + '</span><span class="v">' + v + '</span></div>'
  var widthOf = sel => Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 10)

  // segmented toggle in the house .toggle style
  function toggle(parent, opts, value, cb){
    var t = parent.append('span.toggle')
    var b = t.appendMany('button', opts).text(d => d[1]).classed('on', d => d[0] == value)
    b.on('click', d => { b.classed('on', e => e == d); cb(d[0]) })
    return t
  }

  // lognormal reference: alpha(S) = phi(z) / (sigma S), z = upper-tail quantile of S
  function erfc(x){ // Numerical Recipes erfc, |err| < 1.2e-7
    var z = Math.abs(x), t = 1/(1 + z/2)
    var r = t*Math.exp(-z*z - 1.26551223 + t*(1.00002368 + t*(.37409196 + t*(.09678418 + t*(-.18628806 + t*(.27886807 +
      t*(-1.13520398 + t*(1.48851587 + t*(-.82215223 + t*.17087277)))))))))
    return x >= 0 ? r : 2 - r
  }
  function zOfUpper(S){ var lo = -10, hi = 10; for (var i = 0; i < 70; i++){ var m = (lo + hi)/2; (.5*erfc(m/Math.SQRT2) > S ? lo = m : hi = m) } return (lo + hi)/2 }
  var lognAlpha = (S, sig) => { var z = zOfUpper(S); return Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)/(sig*S) }

  window.drawPctiles = function(container, data, opts){
    injectCSS()
    opts = opts || {}
    var id = ++nInst
    var st = {real: opts.real !== false, view: 'all', hi: data.years[data.years.length - 1],
      sel: [1989, 2007, 2025].filter(y => data.years.indexOf(y) > -1), method: 'alpha50'}
    var ramp = d3.interpolateLab('#86b6ef', '#0d366b')   // dataviz sequential blue, steps 250 -> 700
    var yearColor = y => ramp(data.years.indexOf(+y)/(data.years.length - 1))

    var root = d3.select(container).html('').classed('pct-root', true)
    var sz = root.append('section.pct-zipf')
    sz.append('h2').text('Share of households with at least a given net worth')
    toggle(sz.append('div.controls'), [['all', 'all years'], ['small', 'by year']], st.view, v => { st.view = v; drawZipf() })
    var zYears = sz.append('div.pct-years'), zChart = sz.append('div.chart')
    sz.append('p.pct-key').html(KEY_DASH('4 3', 1) + ' Pareto slope α = 1.5 through the top 1% · ' + DIAMOND + ' Forbes 400 cutoff (400 ÷ households) · ' + DOTS + ' Forbes 400 list, rank ÷ households')

    var sa = root.append('section.pct-alpha')
    sa.append('h2').text('Local Pareto exponent α, by rank')
    var aCtl = sa.append('div.controls')
    aCtl.append('span.ctl-label').text('estimate')
    toggle(aCtl, [['alpha50', 'slope, ±0.5 decades'], ['alpha', 'slope, ±0.25 decades'], ['alphaB', 'mean above ÷ cutoff']], st.method, v => { st.method = v; drawAlpha() })
    var aYears = sa.append('div.pct-years'), aChart = sa.append('div.chart')
    sa.append('p.pct-key').html(KEY_DASH('5 3', 2) + ' fewer than 100 respondents above · ' + KEY_DASH('2 3', 1.2) + ' lognormal fit to the middle (P25–P75)')

    var sb = root.append('section.pct-bands')
    sb.append('h2').text('α across each step in rank, by year')
    var bChart = sb.append('div.chart')

    function yearSeries(y){
      var i = data.years.indexOf(y), k = st.real ? 1 : data.toNominal[i]
      return data.pct.map((p, j) => ({y, p, s: Math.round((100 - p)*1e4)/1e6, v: data.q[y][j]*k,
        lo: (data.q[y][j] - 1.96*data.qse[y][j])*k, hi: (data.q[y][j] + 1.96*data.qse[y][j])*k, n: data.nAbove[y][j]}))
        .filter(d => d.v > 0)
    }
    function forbesPt(y){
      var f = data.forbes.filter(d => d.year == y)[0]
      return f ? {y, s: f.share, v: st.real ? f.real : f.nominal, f} : null
    }
    // Forbes 400 list as a survival curve: N members with at least $v -> share N / SCF households
    function forbesSeries(y){
      var L = data.forbesList && data.forbesList[y]
      if (!L) return []
      var i = data.years.indexOf(y), H = data.households[i], k = st.real ? 1 / data.toNominal[i] : 1
      return L.surv.map(([N, v]) => ({y, N, s: N/H, v: v*k, L}))
    }
    var forbesTT = d => '<div class="tt-q">' + d.y + ' · ' + d.L.list + '</div>' +
      row(null, 'members with ≥ ' + fmtUsd(d.v), d3.format(',')(d.N)) + row(null, 'share of households', fmtShare(d.s)) +
      (d.L.complete ? '' : row(null, 'list', 'partial'))
    var pointTT = d => '<div class="tt-q">' + d.y + ' · top ' + fmtShare(d.s) + '</div>' +
      row(null, 'net worth ≥', fmtUsd(d.v) + '<span class="sub">' + fmtUsd(Math.max(d.lo, 0)) + '–' + fmtUsd(d.hi) + '</span>') +
      row(null, 'respondents above', d.n)

    // ---- 1. Zipf plot ----
    function zipfPanel(sel, o){
      var c = d3.conventions({sel, totalWidth: o.w, height: o.h, margin: o.margin})
      c.x = d3.scaleLog().domain([1e3, 1e12]).range([0, c.width]).clamp(true)
      c.y = d3.scaleLog().domain([1, 1e-9]).range([0, c.height])
      var xt = o.small ? [1e4, 1e6, 1e8, 1e10, 1e12] : o.narrow ? [1e3, 1e5, 1e7, 1e9, 1e11] : d3.range(3, 13).map(e => Math.pow(10, e))
      var yt = o.small ? [1, .01, 1e-4, 1e-6, 1e-8] : o.narrow ? [1, .01, 1e-4, 1e-6, 1e-8] : d3.range(0, 10).map(e => Math.pow(10, -e))
      c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).tickValues(xt).tickFormat(usdTick))
      c.svg.append('g.y.axis').call(d3.axisLeft(c.y).tickValues(yt).tickFormat(shareTickFmt))
      if (o.small && !o.showX) c.svg.selectAll('.x text').remove()
      if (o.small && !o.showY) c.svg.selectAll('.y text').remove()
      ggPlot(c)
      return c
    }
    var zline = c => d3.line().x(d => c.x(d.v)).y(d => c.y(d.s))
    var zband = c => d3.area().y(d => c.y(d.s)).x0(d => c.x(Math.max(d.lo, 1e3))).x1(d => c.x(d.hi))

    function decorate(c, y, small){
      var g = c.svg.select('.pct-focus').html('')
      var ser = yearSeries(y), col = yearColor(y)
      g.append('path.pct-z-band').at({d: zband(c)(ser), fill: col})
      var p99 = ser.filter(d => d.p == 99)[0]
      var vAt = s => p99.v*Math.pow(s/p99.s, -1/1.5), sAt = v => p99.s*Math.pow(v/p99.v, -1.5)
      var guide = [Math.max(1e3, vAt(1)), Math.min(1e12, vAt(1e-9))].map(v => ({v, s: sAt(v)}))
      g.append('path.pct-guide').at({d: zline(c)(guide)})
      if (!small) g.append('text.pct-note').at({x: c.x(vAt(1e-5)) + 6, y: c.y(1e-5)}).text('α = 1.5')
      g.append('path.pct-z-line.pct-focus-line').at({d: zline(c)(ser), stroke: col})
      g.appendMany('circle.pct-fdot', forbesSeries(y)).at({cx: d => c.x(d.v), cy: d => c.y(d.s), r: small ? 1.3 : 2, fill: col})
      var f = forbesPt(y), last = ser[ser.length - 1]
      if (f){
        g.append('path.pct-forbes-link').at({d: zline(c)([last, f])})
        g.append('path.pct-forbes').at({d: d3.symbol().type(d3.symbolDiamond).size(small ? 40 : 70)(), stroke: col})
          .translate([c.x(f.v), c.y(f.s)])
        if (!small) g.append('text.pct-mark-label').at({x: c.x(f.v) - 9, y: c.y(f.s) - 12, dy: '.33em', textAnchor: 'end'})
          .text('Forbes 400 cutoff ' + fmtUsd(f.v))
      }
      var marks = GROUPS.map(([p, label]) => Object.assign({label}, ser.filter(d => d.p == p)[0]))
      g.appendMany('circle.pct-mark-dot', marks).at({cx: d => c.x(d.v), cy: d => c.y(d.s), r: small ? 3 : 4.5, fill: col})
      if (!small) g.appendMany('text.pct-mark-label', marks)
        .at({x: d => c.x(d.v) + 8, y: d => c.y(d.s) - 7}).text(d => d.label + ' ' + fmtUsd(d.v))
    }

    function zipfAll(){
      var w = widthOf(zChart.html('')), isMobile = w < 560
      var c = zipfPanel(zChart, {w, h: isMobile ? 380 : 520, narrow: isMobile, margin: {top: 10, right: 20, bottom: 26, left: isMobile ? 66 : 74}})
      var all = data.years.map(y => ({y, ser: yearSeries(y), fs: forbesSeries(y)}))
      var lines = c.svg.append('g').appendMany('path.pct-z-line', all).at({d: d => zline(c)(d.ser), stroke: d => yearColor(d.y)})
        .classed('pct-dim', d => d.y != st.hi)
      var fdots = c.svg.append('g').appendMany('circle.pct-fdot.pct-dim', d3.merge(all.map(d => d.fs)))
        .at({cx: d => c.x(d.v), cy: d => c.y(d.s), r: 1.2, fill: d => yearColor(d.y)})
      c.svg.append('g.pct-focus')
      decorate(c, st.hi, false)

      var cand = d3.merge(all.map(d => d.ser.filter(e => e.s <= .9).concat(d.fs))).concat(data.years.map(forbesPt).filter(d => d))
      cand.forEach(d => { d.px = c.x(d.v); d.py = c.y(d.s) })
      var hdot = c.svg.append('circle.pct-hover-dot').at({r: 5}).st({display: 'none'})
      c.svg.append('rect.pct-overlay').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var [mx, my] = d3.mouse(this)
          var d = cand[d3.scan(cand, (a, b) => Math.hypot(a.px - mx, a.py - my) - Math.hypot(b.px - mx, b.py - my))]
          if (d.y != st.hi){ st.hi = d.y; lines.classed('pct-dim', e => e.y != d.y); decorate(c, d.y, false); legendZ() }
          hdot.st({display: ''}).at({cx: d.px, cy: d.py, fill: yearColor(d.y)})
          showTT(d.f
            ? '<div class="tt-q">' + d.y + ' · Forbes 400 cutoff</div>' + row(null, 'net worth', fmtUsd(d.v)) +
              row(null, 'share of households', fmtShare(d.s)) + row(null, 'α from top 0.1%', d3.format('.2f')(d.f.alphaFrom999)) +
              row(null, 'α from top 0.01%', d3.format('.2f')(d.f.alphaFrom9999)) + row(null, 'source', d.f.src)
            : d.L ? forbesTT(d) : pointTT(d))
        })
        .on('mouseleave', () => { hdot.st({display: 'none'}); hideTT() })
    }

    function zipfSmall(){
      var W = widthOf(zChart.html('')), cols = W < 560 ? 2 : 4, pw = Math.floor(W/cols), ph = Math.round(pw*.8)
      var all = data.years.map(y => ({y, ser: yearSeries(y)}))
      zChart.style('height', null)   // d3.conventions pinned the height on the all-years render
      var grid = zChart.append('div.pct-multiples')
      data.years.forEach((y, i) => {
        var cell = grid.append('div').st({width: pw, height: ph + 26, marginBottom: 6})
        var c = zipfPanel(cell, {w: pw, h: ph, small: true, showX: i >= data.years.length - cols, showY: i % cols == 0,
          margin: {top: 6, right: 8, bottom: 20, left: i % cols == 0 ? 64 : 8}})
        c.svg.append('g').appendMany('path.pct-z-line.pct-ghost', all.filter(d => d.y != y)).at({d: d => zline(c)(d.ser)})
        c.svg.append('g.pct-focus')
        decorate(c, y, true)
        c.svg.append('text.pct-panel-title').at({x: c.width - 6, y: 16, textAnchor: 'end'}).text(y)
        var ser = yearSeries(y).concat(forbesSeries(y))
        var hdot = c.svg.append('circle.pct-hover-dot').at({r: 4, fill: yearColor(y)}).st({display: 'none'})
        c.svg.append('rect.pct-overlay').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
          .on('mousemove', function(){
            var my = d3.mouse(this)[1]
            var d = ser[d3.scan(ser, (a, b) => Math.abs(c.y(a.s) - my) - Math.abs(c.y(b.s) - my))]
            hdot.st({display: ''}).at({cx: c.x(d.v), cy: c.y(d.s)})
            showTT(d.L ? forbesTT(d) : pointTT(d))
          })
          .on('mouseleave', () => { hdot.st({display: 'none'}); hideTT() })
      })
    }

    function legendZ(){
      zYears.html('').st({display: st.view == 'all' ? '' : 'none'})
        .appendMany('button', data.years).classed('pct-on', d => d == st.hi)
        .html(d => '<span class="pct-k" style="background:' + yearColor(d) + '"></span>' + d)
        .on('click', d => { st.hi = d; drawZipf() })
    }
    function drawZipf(){ legendZ(); (st.view == 'all' ? zipfAll : zipfSmall)() }

    // ---- 2. local alpha vs share above ----
    function drawAlpha(){
      var w = widthOf(aChart.html('')), isMobile = w < 560
      var c = d3.conventions({sel: aChart, totalWidth: w, height: isMobile ? 280 : 360, margin: {top: 10, right: isMobile ? 44 : 56, bottom: 26, left: 40}})
      c.x = d3.scaleLog().domain([.5, 1e-4]).range([0, c.width])
      c.y = d3.scaleLinear().domain([0, 3]).range([c.height, 0]).clamp(true)
      c.svg.append('g.x.axis').translate(c.height, 1)
        .call(d3.axisBottom(c.x).tickValues([.5, .1, .01, 1e-3, 1e-4]).tickFormat(s => 'top ' + shareTickFmt(s)))
      c.svg.append('g.y.axis').call(d3.axisLeft(c.y).ticks(6))
      ggPlot(c)
      c.svg.append('rect.pct-lit-band').at({x: 0, width: c.width, y: c.y(1.6), height: c.y(1.4) - c.y(1.6)})
      c.svg.append('text.pct-note').at({x: 6, y: c.y(1.6) - 4}).text('literature, top US wealth: 1.4–1.6')
      c.svg.append('text.pct-note').at({x: 6, y: 14}).text('α')

      var key = st.method
      var sMax = key == 'alpha50' ? Math.pow(10, -.55) : .5   // keep the fit window off the zero/negative net worth rows
      var series = st.sel.slice().sort().map(y => ({y, pts: data.s.map((s, j) => ({S: Math.pow(10, s), a: data[key][y][j], se: data[key + 'Se'][y][j], n: data.nAboveS[y][j]}))
        .filter(d => d.a != null && d.se != null && d.S <= sMax)}))
      var line = d3.line().x(d => c.x(d.S)).y(d => c.y(d.a))
      var area = d3.area().x(d => c.x(d.S)).y0(d => c.y(d.a - 1.96*d.se)).y1(d => c.y(d.a + 1.96*d.se))
      var lnLine = d3.line().x(d => c.x(d.S)).y(d => c.y(d.a)).defined(d => d.a < 3.05)
      series.forEach(sr => {
        var col = yearColor(sr.y), sig = data.logn[sr.y].sigma
        if (key != 'alphaB') c.svg.append('path.pct-lnorm').at({stroke: col, d: lnLine(sr.pts.map(d => ({S: d.S, a: lognAlpha(d.S, sig)})))})
        c.svg.append('path.pct-a-band').at({d: area(sr.pts), fill: col})
        var solid = sr.pts.filter(d => d.n >= 100), thin = sr.pts.filter(d => d.n < 100)
        if (thin.length && solid.length) thin.unshift(solid[solid.length - 1])
        c.svg.append('path.pct-a-line').at({d: line(solid), stroke: col})
        if (thin.length > 1) c.svg.append('path.pct-a-line.pct-thin-n').at({d: line(thin), stroke: col})
      })
      var ends = series.map(sr => ({y: sr.y, y0: c.y(sr.pts[sr.pts.length - 1].a)})).sort((a, b) => a.y0 - b.y0)
      ends.forEach((d, i) => { d.yy = i ? Math.max(d.y0, ends[i - 1].yy + 14) : d.y0 })
      c.svg.appendMany('text.pct-end-label', ends).at({x: c.width + 6, y: d => d.yy, dy: '.33em'}).text(d => d.y)

      var hover = c.svg.append('g').st({display: 'none'})
      var hLine = hover.append('line.pct-hover-line').at({y1: 0, y2: c.height})
      var hDots = hover.appendMany('circle.pct-hover-dot', series).at({r: 5, fill: d => yearColor(d.y)})
      var Ss = data.s.map(s => Math.pow(10, s)).filter(S => S <= .5)
      c.svg.append('rect.pct-overlay').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var mx = d3.mouse(this)[0]
          var S = Ss[d3.scan(Ss, (a, b) => Math.abs(c.x(a) - mx) - Math.abs(c.x(b) - mx))]
          var at = sr => sr.pts.filter(d => d.S == S)[0]
          hover.st({display: ''}); hLine.at({x1: c.x(S), x2: c.x(S)})
          hDots.st({display: d => at(d) ? '' : 'none'}).at({cx: c.x(S), cy: d => at(d) ? c.y(at(d).a) : 0})
          showTT('<div class="tt-q">α at top ' + fmtShare(S) + '</div>' + series.map(sr => { var d = at(sr); return d
            ? row(yearColor(sr.y), sr.y, d3.format('.2f')(d.a) + '<span class="sub">±' + d3.format('.2f')(1.96*d.se) + ' · n ' + d.n + '</span>') : '' }).join(''))
        })
        .on('mouseleave', () => { hover.st({display: 'none'}); hideTT() })

      aYears.html('').appendMany('button', data.years).classed('pct-on', d => st.sel.indexOf(d) > -1)
        .html(d => '<span class="pct-k" style="background:' + yearColor(d) + '"></span>' + d)
        .on('click', d => {
          var i = st.sel.indexOf(d)
          if (i > -1){ if (st.sel.length > 1) st.sel.splice(i, 1) } else st.sel.push(d)
          drawAlpha()
        })
    }

    // ---- 3. alpha per step in rank, by year (house lineChart; keys namespaced in util's label/color maps) ----
    function drawBands(){
      var names = ['50%→10%', '10%→1%', '1%→0.1%', '0.1%→0.01%'], gs = ['top50', 'top10', 'top1', 'top01']
      var pre = widthOf(bChart) < 560 ? '' : 'top '   // narrow: drop "top " so the longest end label fits the margin
      names.forEach((n, i) => { util.LABELS['pctBand' + i] = pre + n; util.COLORS['pctBand' + i] = util.COLORS[gs[i]] })
      var series = names.map((n, i) => {
        var values = data.years.map(y => data.band[y][i]), se = data.years.map(y => data.bandSe[y][i])
        return {g: 'pctBand' + i, values, se, lo: values.map((v, j) => Math.max(.3, v - 1.96*se[j])), hi: values.map((v, j) => v + 1.96*se[j])}
      })
      util.lineChart({
        sel: bChart.node(), years: data.years, series,
        yDomain: [.4, 3.2], yTicks: [.5, .75, 1, 1.5, 2, 3], yTickFormat: d => d,
        endFormat: d3.format('.2f'),
        ttRow: (d, i) => d3.format('.2f')(d.values[i]) + '<span class="sub">±' + d3.format('.2f')(1.96*d.se[i]) + '</span>',
      })
    }

    function redraw(){ drawZipf(); drawAlpha(); drawBands() }
    redraw()
    var lastW = window.innerWidth, rT
    d3.select(window).on('resize.pct' + id, () => {
      if (window.innerWidth == lastW) return
      lastW = window.innerWidth; clearTimeout(rT); rT = setTimeout(redraw, 150)
    })
    // alpha is unit-free, so only the Zipf plot depends on dollars
    return {redraw, setReal(v){ st.real = !!v; drawZipf() }}
  }
})()
