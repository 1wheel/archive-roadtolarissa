// p-kind-ladders: data vis next to the three other digital A&D kinds, three older A&D kinds and painting & sculpture in
// MoMA's themed shows 2006–2026. Five dot-plot panels share one row-label column: median age when shown (95% CI), median
// year made in the first and last period with 10+ showings (ghost tick = first median + years between the periods), share
// of showings already in an earlier themed show since 2006 (95% CI; diamond and band = random draws from what MoMA owned,
// default scope only), works acquired per year 2006–26 (log, the same in every scope), share of showings in Antonelli's
// shows. Scope buttons swap the set of showings and the dots slide; n < 5 hides a dot, n < 20 draws it hollow and dashed.
// At phone widths the panels stack, each with its own short row labels.
// Data: data/p-kind-ladders.json, built by data/build_p-kind-ladders.py from story/L_age_showings.csv, L_age_kinds.csv, L_age.json.
window.views = window.views || {}
window.views['p-kind-ladders'] = function(sel){
  var NAVY = '#1d3557', DARK = '#5b636b', MID = '#9aa1a8', REF = '#4a5057'
  var state = {scope: 'all'}
  var root = sel.append('div.pkl')
  root.append('h3').text('Data vis and seven other kinds in MoMA’s themed shows, 2006–2026: showings of owned works')
  var controls = root.append('div.pkl-controls')
  var legend = root.append('div.pkl-legend')
  var chart = root.append('div.pkl-chart')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var pct = v => Math.round(v*100) + '%'
  var num = v => v == null ? '–' : (+v).toFixed(v % 1 ? 1 : 0)
  var esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

  fetch('data/p-kind-ladders.json?v=1796390000').then(r => r.json()).then(data => {
    var K = data.kinds
    K.forEach((k, i) => { k.i = i; k.col = k.k == 'data vis' ? NAVY : k.group == 'digital' ? DARK : k.group == 'trad' ? MID : REF })
    var SCOPES = [['all', 'all themed shows'], ['same', data.dv_shows + ' shows that hung owned data vis'], ['ant', 'Antonelli’s shows'],
                  ['nofd', 'without Full Disclosure'], ['kb', 'kind-blind sources']]
    var scopeName = () => SCOPES.find(s => s[0] == state.scope)[1]
    var PANELS = [
      {key: 'age', title: 'median age when shown (yrs)', w: 1, dom: [0, 70], type: 'sqrt',
       ticks: [0, 5, 10, 20, 40, 70], grid: [5, 10, 20, 30, 40, 50, 60]},
      {key: 'vint', title: 'median year made, first period → last period', w: 1.45, dom: [1950, 2025],
       ticks: [1960, 1980, 2000, 2020], grid: d3.range(1950, 2026, 10)},
      {key: 'rerun', title: 'shown in an earlier themed show since 2006', w: 1, dom: [0, 1],
       ticks: [0, .5, 1], grid: [.25, .5, .75], fmt: pct},
      {key: 'acq', title: 'works acquired per year, 2006–26', w: 1, dom: [.5, 100], type: 'log',
       ticks: [1, 10, 100], grid: [1, 2, 5, 10, 20, 50]},
      {key: 'ant', title: 'share of showings in Antonelli’s shows', w: 1, dom: [0, 1],
       ticks: [0, .5, 1], grid: [.25, .5, .75], fmt: pct}]

    controls.append('div.pkl-toggle').appendMany('button', SCOPES).text(d => d[1])
      .on('click', d => { d3.event.stopPropagation(); state.scope = d[0]; hide(); update(true) })

    // legend: one swatch per mark type, drawn with the chart's own classes
    var LEG = [['ci', '95% CI'], ['null', 'random draws from what MoMA owned'], ['low', 'fewer than 20 showings'],
               ['span', 'first period → last period'], ['ghost', 'first median + years elapsed']]
    var li = legend.appendMany('span', LEG)
    li.append('svg').at({width: d => d[0] == 'span' || d[0] == 'ci' || d[0] == 'null' ? 30 : 12, height: 14}).each(function(d){
      var g = d3.select(this).append('g').translate([d[0] == 'span' || d[0] == 'ci' || d[0] == 'null' ? 15 : 6, 7]).st({'--c': NAVY})
      if (d[0] == 'ci'){ g.append('line.pkl-ci').at({x1: -12, x2: 12}); g.append('circle.pkl-dot').at({r: 4.3}) }
      if (d[0] == 'null'){ g.append('rect.pkl-nband').at({x: -10, width: 20, y: -6, height: 12}); g.append('path.pkl-diam').at({d: diamond(4.6)}) }
      if (d[0] == 'low') g.append('circle.pkl-dot.low').at({r: 4.3})
      if (d[0] == 'span'){ g.append('line.pkl-conn').at({x1: -9, x2: 9}); g.append('circle.pkl-first').at({cx: -9, r: 4}); g.append('circle.pkl-dot').at({cx: 9, r: 4.3}) }
      if (d[0] == 'ghost') g.append('line.pkl-ghost').at({y1: -5.5, y2: 5.5})
    })
    li.append('span').text(d => d[1])

    var W0 = 0, mobile, RH, HG, R, rowsH, svgs = []
    var rowY = i => i*RH + (i == 7 ? HG : 0) + RH/2
    function render(){
      var W = chart.node().getBoundingClientRect().width
      if (!W || W == W0) return
      W0 = W
      mobile = W < 840
      hide()
      RH = mobile ? 15 : 22; HG = mobile ? 7 : 9; R = mobile ? 3.7 : 4.6
      rowsH = 8*RH + HG
      var AXH = 17, GP = mobile ? 0 : 14
      var LABW = mobile ? Math.min(118, Math.round(W*.3)) : 172
      chart.html('').classed('pkl-mobile', mobile)
      svgs = []
      var tw = d3.sum(PANELS, p => p.w)
      if (!mobile){
        var row = chart.append('div.pkl-row')
        labels(row.append('div.pkl-labs').st({width: LABW + 'px', marginRight: GP + 'px'}), true)
        var unit = (W - LABW - GP*PANELS.length)/tw
        // each panel's svg reaches over the gap to its right, so the hover never drops between panels
        PANELS.forEach((p, j) => {
          var pw = Math.floor(unit*p.w), gap = j < PANELS.length - 1 ? GP : 0
          var col = row.append('div.pkl-panel').st({width: pw + gap + 'px'})
          col.append('div.pkl-ph').st({width: pw + 'px'}).text(p.title)
          panel(col, p, pw, AXH, gap)
        })
        var heads = row.selectAll('.pkl-ph, .pkl-lhead'), hh = d3.max(heads.nodes(), n => n.offsetHeight)
        heads.st({height: hh + 'px'})
      } else {
        PANELS.forEach(p => {
          var blk = chart.append('div.pkl-block')
          blk.append('div.pkl-ph').text(p.title)
          var row = blk.append('div.pkl-row')
          labels(row.append('div.pkl-labs').st({width: LABW + 'px'}), false)
          panel(row, p, W - LABW, AXH, 0)
        })
      }
      update(false)
    }

    // row labels: kind name (short on phones), showings in the current scope on wide screens; hover for the most-shown works
    function labels(col, wide){
      if (wide) col.append('div.pkl-lhead').append('span').text('showings')
      var body = col.append('div.pkl-lrows').st({height: rowsH + 'px'})
      body.append('div.pkl-band').st({top: 0, height: 4*RH + 'px'})
      body.append('div.pkl-hair').st({top: 7*RH + HG/2 + 'px'})
      // architecture and painting & sculpture split the hairline gap between them, so the label hover never drops there
      var lab = body.appendMany('div.pkl-lab', K).st({top: k => rowY(k.i) - RH/2 - (k.i == 7 ? HG/2 : 0) + 'px', height: k => RH + (k.i >= 6 ? HG/2 : 0) + 'px',
        paddingTop: k => k.i == 7 ? HG/2 + 'px' : 0, paddingBottom: k => k.i == 6 ? HG/2 + 'px' : 0})
        .classed('dv', k => k.k == 'data vis')
        .on('mousemove', k => thumbTip(k)).on('mouseleave', hide)
        .on('click', k => { d3.event.stopPropagation(); thumbTip(k) })
      lab.append('span.t').text(k => wide ? k.label : k.short)
      if (wide) lab.append('span.n')
    }

    function panel(parent, p, PW, AXH, gap){
      var PAD = mobile ? 6 : 8
      var x = (p.type == 'sqrt' ? d3.scaleSqrt() : p.type == 'log' ? d3.scaleLog() : d3.scaleLinear()).domain(p.dom).range([PAD, PW - PAD])
      var svg = parent.append('svg.pkl-svg').at({width: PW + gap, height: rowsH + AXH})
      svg.append('rect').at({width: PW, height: rowsH, fill: '#EAECED'})
      svg.append('rect.pkl-pband').at({width: PW, height: 4*RH})
      svg.appendMany('line.pkl-grid', p.grid.concat(p.ticks).filter((v, i, a) => a.indexOf(v) == i))
        .classed('minor', v => p.ticks.indexOf(v) < 0).at({x1: x, x2: x, y1: 0, y2: rowsH})
      svg.append('line.pkl-phair').at({x1: 0, x2: PW, y1: 7*RH + HG/2, y2: 7*RH + HG/2})
      svg.appendMany('rect.pkl-hl', K).at({y: k => rowY(k.i) - RH/2, width: PW, height: RH})
      var tl = v => String(p.fmt ? p.fmt(v) : v), lastR = -Infinity
      var tk = svg.appendMany('text.pkl-tick', p.ticks).at({x: x, y: rowsH + 12,
        textAnchor: v => x(v) < tl(v).length*3 ? 'start' : x(v) > PW - tl(v).length*3 ? 'end' : 'middle'}).text(tl)
      tk.each(function(){ var b = this.getBBox(); if (b.x < lastR + 3) d3.select(this).remove(); else lastR = b.x + b.width })
      var m = svg.appendMany('g.pkl-m', K).translate(k => [0, rowY(k.i)]).st({'--c': k => k.col})
        .classed('ref', k => k.group == 'ref').classed('dv', k => k.k == 'data vis')
      if (p.key == 'rerun'){ m.append('rect.pkl-nband').at({y: -RH*.36, height: RH*.72}); }
      if (p.key == 'age' || p.key == 'rerun'){ m.append('line.pkl-ci'); m.append('path.pkl-clip') }
      if (p.key == 'vint'){ m.append('line.pkl-conn'); m.append('line.pkl-ghost').at({y1: -RH*.34, y2: RH*.34}); m.append('circle.pkl-first').at({r: R - .4}) }
      m.append('circle.pkl-dot').at({r: R})
      if (p.key == 'rerun') m.append('path.pkl-diam').at({d: diamond(R + 1.2)})
      m.filter(k => k.k == 'data vis').append('text.pkl-val').at({dy: '.33em', x: PW/2})
      if (p.key == 'ant') svg.append('text.pkl-note').at({x: PW/2, y: rowY(3.5), dy: '.33em', textAnchor: 'middle'}).text('100% in this scope')
      svg.on('mousemove', function(){ pick(p, d3.mouse(this)) }).on('mouseleave', hide)
        .on('click', function(){ d3.event.stopPropagation(); pick(p, d3.mouse(this)) })
      svgs.push({p: p, svg: svg, x: x, m: m, PW: PW})
    }

    // the panel's reading for one kind in the current scope
    function read(p, k){
      var d = data.scopes[state.scope][k.k], s = {k: k, d: d, hide: d.n < 5, low: d.n < 20}
      if (p.key == 'age'){ s.v = d.age; s.ci = d.age_ci }
      if (p.key == 'rerun'){ s.v = d.rerun; s.ci = d.rerun_ci; s.nv = d.null; s.nci = d.null_ci }
      if (p.key == 'vint'){ s.vv = d.v; s.v = d.v && d.v.m2; s.hide = s.hide || !d.v; s.low = false }
      if (p.key == 'acq'){ s.q = data.pool[k.k]; s.v = s.q.buys_per_yr; s.hide = s.low = false }
      if (p.key == 'ant'){ s.v = d.ant; s.hide = s.hide || state.scope == 'ant' }
      return s
    }

    function update(animate){
      controls.selectAll('button').classed('on', d => d[0] == state.scope)
      var t = d3.transition().duration(animate ? 600 : 0)
      chart.selectAll('.pkl-lab .n').text(k => data.scopes[state.scope][k.k].n)
      chart.selectAll('.pkl-note').transition(t).style('opacity', state.scope == 'ant' ? 1 : 0)
      svgs.forEach(P => {
        var x = P.x, p = P.p, lo = x.domain()[0], hi = x.domain()[1]
        P.m.each(function(k){
          var s = read(p, k), g = d3.select(this)
          g.transition(t).style('opacity', s.hide ? 0 : 1)
          g.classed('low', s.low)
          if (s.hide) return
          var cx = x(s.v)
          g.select('.pkl-dot').transition(t).at({cx: cx})
          if (p.key == 'vint'){
            g.select('.pkl-first').transition(t).at({cx: x(s.vv.m1)})
            g.select('.pkl-conn').transition(t).at({x1: x(s.vv.m1), x2: cx})
            g.select('.pkl-ghost').transition(t).at({x1: x(s.vv.ghost), x2: x(s.vv.ghost)})
          }
          if (g.select('.pkl-ci').size()){
            var c = s.ci || [s.v, s.v], cut = c[1] > hi
            g.select('.pkl-ci').transition(t).at({x1: x(Math.max(lo, c[0])), x2: x(Math.min(hi, c[1]))}).style('opacity', s.ci ? 1 : 0)
            g.select('.pkl-clip').at({d: 'M-4,-3L0,0L-4,3', transform: 'translate(' + x(hi) + ',0)'}).transition(t).style('opacity', cut ? 1 : 0)
          }
          if (p.key == 'rerun'){
            var on = s.nv != null, nc = s.nci || [s.v, s.v]
            g.select('.pkl-nband').transition(t).at({x: x(nc[0]), width: Math.max(1.5, x(nc[1]) - x(nc[0]))}).style('opacity', on ? 1 : 0)
            g.select('.pkl-diam').transition(t).at({transform: 'translate(' + x(on ? s.nv : s.v) + ',0)'}).style('opacity', on ? 1 : 0)
          }
          // the data-vis reading, printed beside its marks: right of them if it fits, else left
          var tx = g.select('.pkl-val')
          if (tx.size()){
            var str = valText(p, s), xs = [cx]
            if (p.key == 'vint') xs.push(x(s.vv.m1))
            if (s.ci) xs.push(x(Math.max(lo, s.ci[0])), x(Math.min(hi, s.ci[1])))
            tx.text(str)
            var right = d3.max(xs) + R + 5, left = d3.min(xs) - R - 6, w = tx.node().getComputedTextLength()
            var useRight = p.key == 'vint' ? left - w < 2 : right + w < P.PW - 2
            tx.transition(t).at({x: useRight ? right : left - w})
          }
        })
      })
    }

    function valText(p, s){
      if (p.key == 'age') return num(s.v) + ' yrs'
      if (p.key == 'vint') return num(s.vv.m1) + '→' + num(s.vv.m2)
      if (p.key == 'acq') return num(s.v) + ' a year'
      return pct(s.v)
    }

    // nearest row with a visible mark: the tooltip never drops between rows
    function pick(p, mouse){
      var best = null, bd = Infinity
      K.forEach(k => { var s = read(p, k), dd = Math.abs(mouse[1] - rowY(k.i)); if (!s.hide && dd < bd){ bd = dd; best = s } })
      if (!best || mouse[1] > rowsH + 4) return hide()
      light(best.k)
      var s = best, d = s.d, k = s.k, html = '<div class="pkl-tip-k">' + scopeName() + '</div>'
        + '<div class="pkl-tip-title" style="color:' + (k.k == 'data vis' ? NAVY : '#222') + '">' + k.label + '</div>'
      var nn = '<div class="pkl-tip-n">' + d.n + ' showings of owned works in ' + d.shows + ' show' + (d.shows == 1 ? '' : 's') + '</div>'
      var ci = c => c ? '<div class="pkl-tip-sub">95% CI ' + c.join('–') + '</div>' : ''
      if (p.key == 'age') html += '<div class="pkl-tip-v">median age when shown: <b>' + num(s.v) + ' yrs</b></div>' + ci(s.ci) + nn
      if (p.key == 'vint'){
        var v = s.vv
        html += '<div class="pkl-tip-v">median year made</div>'
          + '<div class="pkl-tip-sub">shows opened ' + v.p1 + ': <b>' + num(v.m1) + '</b> (' + v.n1 + ' showings)</div>'
          + '<div class="pkl-tip-sub">shows opened ' + v.p2 + ': <b>' + num(v.m2) + '</b> (' + v.n2 + ' showings)</div>'
          + '<div class="pkl-tip-sub">' + num(v.m1) + ' + ' + num(v.yrs) + ' years elapsed = ' + num(v.ghost) + '</div>' + nn
      }
      if (p.key == 'rerun'){
        html += '<div class="pkl-tip-v">shown in an earlier themed show since 2006: <b>' + pct(s.v) + '</b></div>'
          + (s.ci ? '<div class="pkl-tip-sub">95% CI ' + pct(s.ci[0]) + '–' + pct(s.ci[1]) + '</div>' : '')
          + (s.nv != null ? '<div class="pkl-tip-sub">random draws from what MoMA owned: ' + pct(s.nv) + ' (95%: ' + pct(s.nci[0]) + '–' + pct(s.nci[1]) + ')</div>' : '') + nn
      }
      if (p.key == 'acq'){
        var q = s.q
        html += '<div class="pkl-tip-v">works acquired per year, 2006–26: <b>' + num(q.buys_per_yr) + '</b></div>'
          + '<div class="pkl-tip-sub">' + d3.format(',')(q.total) + ' acquired in 21 years; ' + q.years_none + ' years with none</div>'
          + '<div class="pkl-tip-sub">' + d3.format(',')(q.owned) + ' owned in 2026; ' + d3.format(',')(q.shown) + ' of them in a themed show 2006–26</div>'
      }
      if (p.key == 'ant') html += '<div class="pkl-tip-v">share of showings in Antonelli’s shows: <b>' + pct(s.v) + '</b></div>'
        + '<div class="pkl-tip-sub">' + d.ant_n + ' of ' + d.n + ' showings</div>' + nn
      showTip(html, p.key + k.k + state.scope)
    }

    function thumbTip(k){
      light(k)
      if (tipKey == k.k + state.scope){ tip.classed('tooltip-hidden', false).classed('pkl-tip', true); return place() }
      var d = data.scopes[state.scope][k.k]
      showTip('<div class="pkl-tip-k">most-shown works, 2006–2026</div>'
        + '<div class="pkl-tip-title" style="color:' + (k.k == 'data vis' ? NAVY : '#222') + '">' + k.label + '</div>'
        + k.thumbs.map(w => '<div class="pkl-tip-w"><div class="pkl-tip-img"><img src="' + esc(w.img) + '" referrerpolicy="no-referrer" onerror="this.remove()"></div>'
          + '<div><div class="pkl-tip-wt">' + esc(w.t) + '</div><div class="pkl-tip-sub">' + esc(w.a) + (w.made ? ', ' + w.made : '') + '</div>'
          + '<div class="pkl-tip-sub">' + w.n + ' show' + (w.n == 1 ? '' : 's') + '</div></div></div>').join('')
        + '<div class="pkl-tip-n">' + scopeName() + ': ' + d.n + ' showings of owned works in ' + d.shows + ' show' + (d.shows == 1 ? '' : 's') + '</div>', k.k + state.scope)
    }

    function light(k){
      chart.selectAll('.pkl-hl').classed('on', j => j == k)
      chart.selectAll('.pkl-lab').classed('on', j => j == k)
    }
    var tipKey = null
    function showTip(html, key){
      if (key != tipKey) tip.html(html)
      tipKey = key
      tip.classed('tooltip-hidden', false).classed('pkl-tip', true)
      place()
    }
    function place(){
      var e = d3.event; if (!e || e.pageX == null) return
      tip.st({left: 0})   // measure unsqueezed: near the right edge the old left shrinks the box to fit
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4 + window.scrollX, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var tp = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) tp = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left + 'px', top: tp + 'px'})
    }
    function hide(){
      tipKey = null
      chart.selectAll('.pkl-hl, .pkl-lab').classed('on', false)
      if (tip.classed('pkl-tip')) tip.classed('tooltip-hidden', true).classed('pkl-tip', false)   // leave other views' tooltips alone
    }

    render()
    d3.select(window).on('resize.pkl', render)
    d3.select('body').on('click.pkl', hide)
  })

  function diamond(s){ return 'M0,' + -s + 'L' + s + ',0L0,' + s + 'L' + -s + ',0Z' }
}
