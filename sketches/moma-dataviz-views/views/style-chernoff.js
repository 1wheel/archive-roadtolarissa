// style-chernoff: after Herman Chernoff, "The Use of Faces to Represent Points in k-Dimensional Space Graphically" (1973).
// One plotter-drawn face per kind of work in MoMA's themed shows 2006–2026 (showings of owned works), the eight kinds of
// p-kind-ladders: data vis, three other digital A&D kinds, three older A&D kinds, painting & sculpture. Features:
// face width = works acquired per year 2006–26 (log), face height = showings (sqrt), eye size = share of showings already in
// an earlier themed show, mouth curve = that share minus the share from random draws of what MoMA owned (up = more repeats
// than the draws; flat outside the default scope, which alone has draws), nose length = median age when shown, pupils = share of showings in Antonelli's shows (look right = more),
// brow tilt = median year made moving between the first and last periods (raised outer end = newer). A keyed face sits first.
// Scope buttons swap the set of showings; faces morph. n < 5 draws no face, n < 20 draws it dashed.
// Hover: nearest face; Shift freezes; tap locks. Data: data/p-kind-ladders.json (data/build_p-kind-ladders.py).
window.views = window.views || {}
window.views['style-chernoff'] = function(sel){
  var root = sel.append('div.sch')
  root.append('h3').html('after Herman Chernoff, <i>faces</i> (1973)')
  var ctl = root.append('div.sch-ctl')
  var leg = root.append('div.sch-leg')
  var wrap = root.append('div.sch-wrap').attr('data-sweep', 1)
  root.append('div.sch-src').text('Source: MoMA exhibition records and collection data; showings of owned works in themed shows, 2006–2026, refuted appearances dropped. Kinds and baselines as in the kind-ladder chart above.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {scope: 'all'}, inside = false, cur = null
  var pct = v => Math.round(v*100) + '%'

  fetch('data/p-kind-ladders.json?v=1796390000').then(r => r.json()).then(data => {
    var K = data.kinds
    var SCOPES = [['all', 'all themed shows'], ['same', data.dv_shows + ' shows that hung owned data vis'], ['ant', 'Antonelli’s shows'],
      ['nofd', 'without Full Disclosure'], ['kb', 'kind-blind sources']]
    leg.html([['head width', 'works acquired per year'], ['head height', 'showings'], ['eyes', 'share shown before'],
      ['mouth', 'shown before minus random draws (up = more)'], ['nose', 'median age when shown'], ['pupils', 'Antonelli share (right = more)'],
      ['brows', 'median year made, first → last period (outer end up = newer)'], ['dashed', 'under 20 showings']]
      .map(d => '<span><b>' + d[0] + '</b> ' + d[1] + '</span>').join(''))
    ctl.append('div.sch-toggle').appendMany('button', SCOPES).text(d => d[1])
      .on('click', d => { d3.event.stopPropagation(); if (state.scope != d[0]){ state.scope = d[0]; update(true) } })

    // feature scales, fixed across scopes so the faces can be compared between them
    var allN = d3.merge(Object.values(data.scopes).map(s => Object.values(s).map(v => v.n)))
    var fw = d3.scaleLog().domain([.5, 100]).range([.55, 1]).clamp(true)
    var fh = d3.scaleSqrt().domain([0, d3.max(allN)]).range([.7, 1.1]).clamp(true)
    var eye = d3.scaleLinear().domain([0, 1]).range([.04, .24]).clamp(true)
    var mouth = d3.scaleLinear().domain([-.5, .5]).range([-.26, .26]).clamp(true)
    var nose = d3.scaleSqrt().domain([0, 70]).range([.05, .34]).clamp(true)
    var brow = d3.scaleLinear().domain([-30, 30]).range([-.14, .14]).clamp(true)

    // a face's parameters for one kind in the current scope (k == null: the key face, all features at mid values)
    function params(k){
      var v = k ? data.scopes[state.scope][k.k] : null
      if (k && (!v || v.n < 5)) return null
      var p = k ? {
        w: fw(data.pool[k.k].buys_per_yr), h: fh(v.n), eye: eye(v.rerun), mouth: v.null == null ? 0 : mouth(v.rerun - v.null),
        nose: nose(v.age), look: (v.ant - .5)*.8, brow: brow(v.v ? v.v.m2 - v.v.m1 : 0), low: v.n < 20}
        : {w: .82, h: .92, eye: .13, mouth: .1, nose: .2, look: .25, brow: .06, low: false}
      return p
    }

    // Chernoff's construction, simplified: an ellipse head, two elliptical eyes with pupils, eyebrows, a nose line, a parabola mouth.
    // Coordinates are in units of the cell's half-width.
    function facePath(p){
      var line = d3.line().curve(d3.curveBasis)
      var hw = p.w, hh = p.h, o = {}
      o.head = ellipse(0, 0, hw, hh)
      var ex = hw*.4, ey = -hh*.18, er = p.eye
      o.eyeL = ellipse(-ex, ey, er*1.3, er)
      o.eyeR = ellipse(ex, ey, er*1.3, er)
      var px = p.look*er*1.3*.7
      o.pupils = [[-ex + px, ey], [ex + px, ey]]
      o.pr = Math.max(1.2/40, er*.35)
      var by = ey - er - .1
      o.brows = 'M' + [-ex - .17, by + p.brow] + 'L' + [-ex + .15, by - p.brow*.4] + 'M' + [ex - .15, by - p.brow*.4] + 'L' + [ex + .17, by + p.brow]
      o.nose = 'M' + [0, ey + .06] + 'L' + [0, ey + .06 + p.nose]
      var my = hh*.5, mw = hw*.42
      o.mouth = line([[-mw, my - p.mouth], [0, my + p.mouth], [mw, my - p.mouth]])
      return o
    }
    function ellipse(cx, cy, rx, ry){
      return 'M' + [cx - rx, cy] + 'A' + [rx, ry, 0, 1, 0, cx + rx, cy] + 'A' + [rx, ry, 0, 1, 0, cx - rx, cy] + 'Z'
    }

    var g, svg, lastW = 0, faces
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var cols = W < 600 ? 4 : 8, cw = W/cols, rows = Math.ceil(8/cols)
      var S = Math.min(cw*.42, 54), ch = S*2.24 + 40
      g = {cols: cols, cw: cw, ch: ch, S: S, phone: W < 600}
      wrap.html('')
      svg = wrap.append('svg').at({width: W, height: ch*rows})
      var cells = K
      faces = svg.appendMany('g.sch-face', cells)
        .classed('key', d => d.key).classed('dv', d => d.k == 'data vis')
        .at({transform: (d, i) => 'translate(' + ((i % cols) + .5)*cw + ',' + (Math.floor(i/cols)*ch + S*1.12 + 4) + ')'})
      faces.each((d, i) => { d.cx = ((i % cols) + .5)*cw; d.cy = Math.floor(i/cols)*ch + S*1.12 + 4 })
      var inner = faces.append('g.sch-in').at({transform: 'scale(' + S + ')'})
      ;['head', 'eyeL', 'eyeR', 'brows', 'nose', 'mouth'].forEach(c => inner.append('path.sch-' + c).at({'vector-effect': 'non-scaling-stroke'}))
      inner.appendMany('circle.sch-pupil', [0, 1])
      faces.append('text.sch-lab').at({y: S*1.12 + 14, textAnchor: 'middle'}).text(d => g.phone ? d.short.replace('painting & sculpture', 'paint & sculpt') : d.short)
      faces.append('text.sch-n').at({y: S*1.12 + 26, textAnchor: 'middle'})
      g.ring = svg.append('rect.sch-ring').st({display: 'none'})
      svg.append('rect.sch-hit').at({width: W, height: ch*rows})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
      update(false)
    }

    function update(animate){
      ctl.selectAll('button').classed('on', d => d[0] == state.scope)
      var t = s => animate ? s.transition().duration(650).ease(d3.easeCubicInOut) : s
      faces.each(function(d){
        var p = params(d.key ? null : d), f = d3.select(this)
        d.p = p
        f.classed('gone', !p).classed('low', p && p.low)
        if (!p) return f.select('.sch-n').text('n < 5')
        var o = facePath(p)
        ;['head', 'eyeL', 'eyeR', 'brows', 'nose', 'mouth'].forEach(c => t(f.select('.sch-' + c)).attr('d', o[c]))
        t(f.selectAll('.sch-pupil')).at({cx: (_, i) => o.pupils[i][0], cy: (_, i) => o.pupils[i][1], r: o.pr})
        if (!d.key) f.select('.sch-n').text(data.scopes[state.scope][d.k].n + ' showings')
      })
      if (cur) showTip(cur)
    }

    function pick(m){
      var best = null, bd = Infinity
      faces.each(d => { var dd = Math.hypot(d.cx - m[0], d.cy - m[1]); if (dd < bd){ bd = dd; best = d } })
      if (best) showTip(best)
    }
    function showTip(d){
      cur = d
      g.ring.st({display: null}).at({x: d.cx - g.cw/2 + 2, y: d.cy - g.S*1.12 - 2, width: g.cw - 4, height: g.ch - 6})
      var html
      if (d.key){
        html = '<div class="sch-t">reading a face</div><table class="sch-tb">'
          + [['head width', 'works acquired per year, 2006–26 (log)'], ['head height', 'showings in the scope'], ['eye size', 'share already in an earlier themed show'],
            ['mouth', 'that share minus random draws of what MoMA owned: up = more repeats'], ['nose', 'median age when shown'],
            ['pupils', 'share in Antonelli’s shows: right = more'], ['brows', 'median year made, first → last period: outer end up = newer']]
            .map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>'
      } else {
        var v = data.scopes[state.scope][d.k], pool = data.pool[d.k]
        html = '<div class="sch-t">' + d.label + '</div><div class="sch-s">' + SCOPES.find(s => s[0] == state.scope)[1] + '</div>'
        html += !v || v.n < 5 ? '<div class="sch-s">fewer than 5 showings</div>' : '<table class="sch-tb">'
          + [['showings', v.n + ' in ' + v.shows + ' shows' + (v.n < 20 ? ' (few)' : '')],
            ['acquired / yr', pool.buys_per_yr + ' (none in ' + pool.years_none + ' of 21 years)'],
            ['shown before', pct(v.rerun) + (v.rerun_ci ? ' (95% CI ' + pct(v.rerun_ci[0]) + '–' + pct(v.rerun_ci[1]) + ')' : '')],
            ['random draws', v.null == null ? 'all themed shows only (mouth drawn flat)' : pct(v.null)],
            ['median age', v.age + ' yrs' + (v.age_ci ? ' (95% CI ' + v.age_ci[0] + '–' + v.age_ci[1] + ')' : '')],
            ['Antonelli', pct(v.ant)],
            ['median made', v.v ? v.v.m1 + ' (' + v.v.p1 + ') → ' + v.v.m2 + ' (' + v.v.p2 + ')' : '–']]
            .map(r => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('') + '</table>'
      }
      tip.html(html).classed('tooltip-hidden', false).classed('sch-tip', true)
      var e = d3.event
      if (!e || e.pageX == null) return
      tip.st({left: 0})
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX)), top: top})
    }
    function move(){
      inside = true
      if (d3.event.shiftKey && tip.classed('sch-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      cur = null
      if (g) g.ring.st({display: 'none'})
      tip.classed('tooltip-hidden', true).classed('sch-tip', false)
    }

    render()
    d3.select(window).on('resize.sch', render)
      .on('keyup.sch', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('sch-tip')) hide() })
    d3.select('body').on('click.sch', () => { if (tip.classed('sch-tip')) hide() })
  })
}
