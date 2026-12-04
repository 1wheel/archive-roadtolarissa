// s2-storyline: every data-vis piece in a MoMA themed show, 2008–2026, as an xkcd-style storyline on a real time axis.
// One line per piece; each of the 17 shows is a knot spanning its run: Antonelli's on the main row (navy outline), other
// curators' on a thinner row above (gray). Owned works rest in a storage band, one lane each by year acquired (then shows,
// then title), and leave it only while shown; hollow ticks = collection-gallery showings. Loans drop in from the top edge.
// A line stays up between shows when the next opens within 60 days of the last one closing (the 2013–15 Floor 3 relay).
// Toggles: storyline | age (y = show year − year made, clipped at 40, navy dashed step = median age of each show) and
// all evidence | documented only (the 46 appearances known only from the hand-built show list, dashed, drop out;
// build_s2-most-cast.py's rule, see data/build_s2-storyline.py).
// Data: data/s2-storyline.json, built by data/build_s2-storyline.py.
window.views = window.views || {}
window.views['s2-storyline'] = function(sel){
  var NAVY = '#1d3557', SLATE = '#6b7680', LOAN = '#b3b8bd', GRAYK = '#9aa1a8'
  var DAY = 864e5, RELAY = 60*DAY, T0 = new Date(2008, 0, 1), T1 = new Date(2027, 6, 1)
  var parse = d3.timeParse('%Y-%m-%d')
  var root = sel.append('div.s2sl')
  root.append('h3').text('Every data-vis piece in a MoMA themed show, 2008–2026')
  var bar = root.append('div.s2sl-bar')
  var legend = root.append('div.s2sl-legend')
  var wrap = root.append('div.s2sl-wrap')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {mode: 'story', ev: 'all'}
  var f1 = v => Math.round(v*10)/10

  fetch('data/s2-storyline.json?v=1796366956').then(r => r.json()).then(data => {
    var shows = data.shows, byId = {}
    shows.forEach(s => { s.t0 = parse(s.start); s.t1 = parse(s.end); s.apps = []; byId[s.id] = s })
    var last = shows[shows.length - 1]   // Full Disclosure: its lines run on to the right edge
    var pieces = data.pieces
    pieces.forEach(p => {
      p.apps.forEach(a => { a.s = byId[a.show]; a.p = p; a.s.apps.push(a) })
      p.galleries.forEach(g => { g.t0 = parse(g.start); g.p = p })
      p.cls = p.owned ? (p.b08 ? 'b08' : 'own') : 'loan'
      p.short = short(p.t)
    })
    var nLanes = pieces.filter(p => p.owned).length
    var order = pieces.slice().sort((a, b) => rank(a) - rank(b) || (a.lane || 0) - (b.lane || 0))
    var fdPieces = pieces.filter(p => p.apps.length && p.apps[p.apps.length - 1].s == last)
    var windMap = pieces.find(p => p.t == 'Wind Map')
    var TH = 13, thumbed = p => p.img && p.apps.length >= 4   // the most-repeated pieces get a thumbnail at their right-edge name
    var shown = a => state.ev == 'all' || a.ev == 'documented'

    var groups = [['mode', [['story', 'storyline'], ['age', 'age']]], ['ev', [['all', 'all evidence'], ['documented', 'documented only']]]]
    bar.appendMany('div.s2sl-toggle', groups).appendMany('button', g => g[1].map(o => ({k: g[0], v: o[0], label: o[1]})))
      .text(d => d.label).on('click', d => { if (state[d.k] != d.v){ state[d.k] = d.v; update(true) } })

    var swatch = (inner, w) => '<svg width="' + (w || 20) + '" height="10">' + inner + '</svg>'
    legend.html([
      ['', swatch('<line x1="1" x2="19" y1="5" y2="5" stroke="' + NAVY + '" stroke-width="2"/>'), 'acquired 2008'],
      ['', swatch('<line x1="1" x2="19" y1="5" y2="5" stroke="' + SLATE + '" stroke-width="1.5"/>'), 'owned, acquired other years'],
      ['', swatch('<line x1="1" x2="19" y1="5" y2="5" stroke="' + LOAN + '" stroke-width="1.5"/>'), 'loan'],
      ['', swatch('<rect x="1" y="1" width="18" height="8" rx="3" fill="#fff" stroke="' + NAVY + '" stroke-width="1.25"/>'), 'show crediting Antonelli'],
      ['', swatch('<rect x="1" y="1" width="18" height="8" rx="3" fill="#fff" stroke="' + GRAYK + '" stroke-width="1.25"/>'), 'other curators'],
      ['', swatch('<circle cx="5" cy="5" r="2.6" fill="#fff" stroke="' + NAVY + '" stroke-width="1.2"/>', 10), 'collection gallery'],
      ['s2sl-k-inf', swatch('<line x1="1" x2="19" y1="5" y2="5" stroke="' + NAVY + '" stroke-width="2" stroke-dasharray="2.4,1.8"/>'), 'hand-built list only'],
      ['s2sl-k-med', swatch('<line x1="1" x2="19" y1="5" y2="5" stroke="' + NAVY + '" stroke-width="1.5" stroke-dasharray="4,2.5"/>'), 'median age']
    ].map(d => '<span class="' + d[0] + '">' + d[1] + d[2] + '</span>').join(''))

    var g, svg, lastW = 0
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      g = geometry(W)
      wrap.html('')
      svg = wrap.append('svg.s2sl-svg').at({width: W, height: g.H}).classed('phone', g.phone)
      draw()
      update(false)
    }

    // ---------------------------------------------------------------- geometry for one width
    function geometry(W){
      // phone: thin lanes and 2-digit years; wide: full knot titles and the names at the right edge
      var phone = W < 600, wide = W >= 800, G = phone ? 3 : wide ? 5 : 4
      var o = {phone: phone, wide: wide, W: W, G: G, PAD: phone ? 2 : 3, LBL: phone ? 10 : 12}
      o.ML = phone ? 20 : 26
      o.MR = wide ? 156 : 4
      o.x = d3.scaleTime().domain([T0, T1]).range([o.ML, W - o.MR])
      o.pxYear = o.x(new Date(2018, 0, 1)) - o.x(new Date(2017, 0, 1))
      var mains = shows.filter(s => s.row == 'main'), others = shows.filter(s => s.row == 'other')
      var mainMax = d3.max(mains, s => s.apps.length)
      // the thin row clears the main-row knots that run at the same time, plus their labels
      var near = 45*DAY
      var liftN = d3.max(mains.filter(m => others.some(r => m.t0 - near < r.t1 && r.t0 - near < m.t1)), m => m.apps.length) || 1
      o.lift = (liftN - 1)*G + 2*o.PAD + o.LBL + (phone ? 5 : 9)
      o.TOP = phone ? 16 : 18
      o.mainH = (mainMax - 1)*G + 2*o.PAD
      o.yMain = o.TOP + o.LBL + o.mainH
      o.yOther = o.yMain - o.lift
      o.yStore = o.yMain + (phone ? 18 : 24)
      o.lane = l => o.yStore + o.PAD + l*G
      o.storeBottom = o.yStore + 2*o.PAD + (nLanes - 1)*G
      o.axisY = o.storeBottom + (phone ? 11 : 14)
      o.H = o.axisY + 4
      o.ageTop = o.yMain - o.mainH + o.PAD
      o.age = d3.scaleLinear().domain([0, 40]).range([o.storeBottom - o.PAD, o.ageTop])
      o.yTop = -1

      // slot of every appearance in each evidence mode; a dropped (hand-built list only) one sits back in its storage lane
      o.slots = {}
      ;['all', 'documented'].forEach(ev => {
        var m = new Map()
        shows.forEach(s => {
          var mem = s.apps.filter(a => ev == 'all' || a.ev == 'documented').sort(slotOrder)
          var base = s.row == 'main' ? o.yMain : o.yOther
          mem.forEach((a, i) => m.set(a, base - o.PAD - (mem.length - 1 - i)*G))
          s.apps.forEach(a => { if (!m.has(a)) m.set(a, o.lane(a.p.lane)) })
        })
        o.slots[ev] = m
      })
      // transition widths, shared by every line entering or leaving one knot so its curves stay parallel
      o.riseW = {}
      shows.forEach(s => {
        var dy = d3.max(s.apps.filter(a => a.p.owned), a => o.lane(a.p.lane) - o.slots.all.get(a)) || 0
        o.riseW[s.id] = Math.max(phone ? 5 : 10, Math.min(phone ? 18 : 44, dy*.3))
        // loans: the deeper the slot, the further out it drops in, so the elbows nest
        s.apps.filter(a => !a.p.owned).sort((a, b) => o.slots.all.get(a) - o.slots.all.get(b))
          .forEach((a, r) => a.dw = (phone ? 4 : 8) + r*(phone ? 1.3 : 2))
      })
      pieces.forEach(p => p.segs = segments(p, o))
      return o
    }
    function slotOrder(a, b){
      return (a.p.owned - b.p.owned) || (a.p.owned ? a.p.lane - b.p.lane : a.p.made - b.p.made || d3.ascending(a.p.t, b.p.t))
    }

    // one piece = a run of segments, each drawn as one cubic so every mode morphs into every other
    function segments(p, o){
      var x = o.x, segs = [], apps = p.apps
      var e = o.phone ? 2.5 : 5
      var xs = a => x(a.s.t0), xe = a => x(a.s.t1)
      var seg = (kind, x0, x1, from, to) => segs.push({p: p, kind: kind, x0: x0, x1: x1, from: from, to: to,
        inf: (from && from.ev == 'hand') || (to && to.ev == 'hand')})
      if (!p.owned){
        apps.forEach(a => {
          var dw = a.dw
          seg('drop', xs(a) - dw, xs(a), 'top', a)
          seg('knot', xs(a), xe(a), a, a)
          if (a.s == last) seg('tail', xe(a), x(T1), a, a)
          else seg('leave', xe(a), xe(a) + dw, a, 'top')
        })
        return segs
      }
      var first = apps[0]
      var inKnot = first && first.s.y <= p.acq   // shown before or in its acquisition year: the line starts in that knot
      var start = inKnot ? null : Math.max(x(T0), x(d3.min([new Date(p.acq, 0, 1)].concat(p.galleries.map(g => g.t0)))))
      if (!apps.length){ seg('store', start, x(T1), null, null); return segs }
      var kw = a => (xe(a) - xs(a))/3
      apps.forEach((a, k) => {
        var prv = apps[k - 1], nxt = apps[k + 1]
        var relayIn = prv && a.s.t0 - prv.s.t1 <= RELAY, relayOut = nxt && nxt.s.t0 - a.s.t1 <= RELAY
        if (!k && !inKnot){
          var rw = Math.min(o.riseW[a.s.id], xs(a) - start - 1)
          if (xs(a) - rw > start + .5) seg('store', start, xs(a) - rw, null, null)
          seg('rise', xs(a) - rw, xs(a), null, a)
        }
        var eIn = relayIn ? Math.min(e, kw(a)) : 0, eOut = relayOut ? Math.min(e, kw(a)) : 0
        seg('knot', xs(a) + eIn, xe(a) - eOut, a, a)
        if (nxt && relayOut) seg('relay', xe(a) - eOut, xs(nxt) + Math.min(e, kw(nxt)), a, nxt)
        else if (nxt){
          var fw = o.riseW[a.s.id], rw2 = o.riseW[nxt.s.id], gap = xs(nxt) - xe(a) - 1
          if (fw + rw2 > gap){ var f = gap/(fw + rw2); fw *= f; rw2 *= f }
          seg('fall', xe(a), xe(a) + fw, a, null)
          seg('store', xe(a) + fw, xs(nxt) - rw2, null, null)
          seg('rise', xs(nxt) - rw2, xs(nxt), null, nxt)
        }
        else if (a.s == last) seg('tail', xe(a), x(T1), a, a)
        else {
          var fw2 = Math.min(o.riseW[a.s.id], x(T1) - xe(a))
          seg('fall', xe(a), xe(a) + fw2, a, null)
          seg('store', xe(a) + fw2, x(T1), null, null)
        }
      })
      return segs
    }

    // age at x: the integer age at each showing, a slope of one year per year around and between them
    function ageAt(p, xx){
      var yr = xx => (xx - g.x(T0))/g.pxYear
      var apps = p.apps, xs = a => g.x(a.s.t0), xe = a => g.x(a.s.t1)
      if (!apps.length) return 2008 + yr(xx) - p.made
      if (xx <= xs(apps[0])) return apps[0].age - (yr(xs(apps[0])) - yr(xx))
      for (var k = 0; k < apps.length; k++){
        var a = apps[k], n = apps[k + 1]
        if (xx <= xe(a)) return a.age
        if (n && xx < xs(n)) return a.age + (n.age - a.age)*(xx - xe(a))/(xs(n) - xe(a))
      }
      var z = apps[apps.length - 1]
      return z.age + yr(xx) - yr(xe(z))
    }
    var ageY = v => g.age(Math.max(0, Math.min(40, v)))

    function segD(sg){
      var x0 = sg.x0, x1 = sg.x1, y0, y1, curve = false
      if (state.mode == 'story'){
        y0 = yRef(sg.from, sg.p); y1 = yRef(sg.to, sg.p)
        curve = /rise|fall|relay|drop|leave/.test(sg.kind)
      } else if (/knot|tail|drop|leave/.test(sg.kind)){
        var a = sg.from == 'top' ? sg.to : sg.from
        y0 = y1 = ageY(a.age)
      } else { y0 = ageY(ageAt(sg.p, x0)); y1 = ageY(ageAt(sg.p, x1)) }
      var c = !curve ? [x0 + (x1 - x0)/3, y0 + (y1 - y0)/3, x0 + 2*(x1 - x0)/3, y0 + 2*(y1 - y0)/3]
        : sg.kind == 'drop' ? [x0, y0 + (y1 - y0)*.6, x0 + (x1 - x0)*.45, y1]
        : sg.kind == 'leave' ? [x0 + (x1 - x0)*.55, y0, x1, y1 + (y0 - y1)*.6]
        : [(x0 + x1)/2, y0, (x0 + x1)/2, y1]
      return 'M' + f1(x0) + ',' + f1(y0) + 'C' + c.map(f1).join(',') + ',' + f1(x1) + ',' + f1(y1)
    }
    function yRef(ref, p){
      if (ref == null) return g.lane(p.lane)
      if (ref == 'top') return g.yTop
      return g.slots[state.ev].get(ref)
    }
    function knotBox(s){
      var mem = s.apps.filter(shown)
      var ys = mem.map(a => state.mode == 'story' ? g.slots[state.ev].get(a) : ageY(a.age))
      // a show with no documented piece keeps a flat knot at its row (story) or at its pieces' median age
      if (!ys.length) ys = [state.mode == 'story' ? (s.row == 'main' ? g.yMain : g.yOther) - g.PAD : d3.median(s.apps, a => ageY(a.age))]
      var x0 = g.x(s.t0), x1 = g.x(s.t1)
      return {x: x0, y: d3.min(ys) - g.PAD, w: Math.max(2, x1 - x0), h: d3.max(ys) - d3.min(ys) + 2*g.PAD}
    }
    function lineEndY(p){   // where a line meets the right edge
      var a = p.apps[p.apps.length - 1]
      return state.mode == 'story' ? g.slots[state.ev].get(a) : ageY(a.age)
    }

    // ---------------------------------------------------------------- draw once per width
    var sel_ = {}
    function draw(){
      sel_ = {}
      var x = g.x
      var panel = svg.append('g.s2sl-panel')
      sel_.panel = panel.append('rect').at({x: x(T0), width: x(T1) - x(T0)})
      var years = d3.range(2009, 2028).map(y => new Date(y, 0, 1))
      sel_.vgrid = panel.appendMany('line.s2sl-vgrid', years).at({x1: x, x2: x})
      sel_.hgrid = panel.appendMany('line.s2sl-hgrid', [0, 10, 20, 30, 40]).at({x1: x(T0), x2: x(T1), y1: g.age, y2: g.age})
      var ax = svg.append('g.s2sl-axis')
      var every = g.phone ? 4 : 2
      ax.appendMany('text.s2sl-year', d3.range(2008, 2028, every)).at({x: y => x(new Date(y, 0, 1)), y: g.axisY, dy: '.2em'})
        .text(y => y)
      sel_.ageAxis = ax.append('g.s2sl-ageaxis')
      sel_.ageAxis.appendMany('text', [0, 10, 20, 30, 40]).at({x: g.ML - 4, y: g.age, dy: '.33em', 'text-anchor': 'end'})
        .text(v => v == 40 ? '40+' : v)
      sel_.ageAxis.append('text.s2sl-axtitle').at({x: g.ML - 4, y: g.age(40) - (g.phone ? 9 : 11)}).text(g.phone ? 'age' : 'years since made')

      // row names, storyline only
      sel_.rows = svg.append('g.s2sl-rows')
      var rowLabel = (cls, txt, t, y) => sel_.rows.append('text.' + cls).at({x: x(t), y: y}).text(txt)
      rowLabel('main', g.phone ? 'Antonelli' : 'Antonelli shows', new Date(2017, 1, 1), g.yMain - 3)
      rowLabel('other', g.phone ? 'others' : 'other curators', new Date(2018, 3, 1), g.yOther - 3)
      rowLabel('store', g.phone ? 'owned' : 'owned, one lane each', new Date(2008, 3, 1), g.lane(g.phone ? 29 : 24))
      if (!g.phone) rowLabel('store', 'by year acquired', new Date(2008, 3, 1), g.lane(27))

      // year acquired, where each later group of lanes begins
      var starts = d3.nest().key(p => p.acq).entries(pieces.filter(p => p.owned && p.acq > 2008 && p.segs[0].kind == 'store'))
        .map(d => { var p0 = d.values.slice().sort((a, b) => a.lane - b.lane)[0]; return {key: d.key, x: p0.segs[0].x0 - 3, y: g.lane(p0.lane)} })
      // drop a year that would touch an earlier one (on phones 2019 runs into 2018, 2025 into 2024), measured widths + halo
      var taken = []
      sel_.rows.appendMany('text.acq', starts).at({x: d => d.x, y: d => d.y, dy: '.33em'}).text(d => d.key)
        .each(function(d){ d.w = this.getBBox().width + 2 })
        .filter(d => { var ok = !taken.some(t => Math.abs(t.y - d.y) < (g.phone ? 6 : 9) && d.x - d.w < t.x && t.x - t.w < d.x); if (ok) taken.push(d); return !ok })
        .remove()

      sel_.knots = svg.append('g.s2sl-knots').appendMany('rect.s2sl-knot', shows).classed('ant', s => s.ant)
        .at({rx: g.phone ? 2 : 3})

      var cid = 's2sl-clip-' + Math.round(Math.random()*1e9)
      svg.append('clipPath').attr('id', cid).append('rect').at({x: 0, y: 0, width: x(T1), height: g.H})
      var lines = svg.append('g.s2sl-lines').attr('clip-path', 'url(#' + cid + ')')
      sel_.pieces = lines.appendMany('g.s2sl-piece', order).attr('class', p => 's2sl-piece ' + p.cls)
      sel_.segs = sel_.pieces.appendMany('path.s2sl-seg', p => p.segs)
        .attr('class', sg => 's2sl-seg ' + sg.kind + (/rise|fall|relay/.test(sg.kind) ? ' move' : '') + (sg.inf ? ' inf' : ''))
      sel_.ticks = svg.append('g.s2sl-ticks').appendMany('circle.s2sl-tick', d3.merge(pieces.map(p => p.galleries)))
        .attr('class', d => 's2sl-tick ' + d.p.cls).at({r: g.phone ? 1.8 : 2.6})

      sel_.median = svg.append('g.s2sl-median')
      sel_.medMain = sel_.median.append('path.main')
      sel_.medOther = sel_.median.append('path.other')
      sel_.medText = sel_.median.appendMany('text', shows.filter(s => s.ant && s.apps.length >= 3))
      sel_.clip = svg.append('g.s2sl-clipped').appendMany('text', shows.filter(s => s.apps.some(a => a.age > 40)))
        .text(s => s.apps.filter(a => a.age > 40).map(a => a.age).sort(d3.ascending).join(', '))

      // knot labels: year + short title (phone: 2-digit year)
      var kl = svg.append('g.s2sl-klabels')
      sel_.leaders = kl.appendMany('line.s2sl-leader', shows)
      sel_.klabels = kl.appendMany('g.s2sl-klabel', shows).classed('ant', s => s.ant)
      sel_.klabels.append('rect.hit')
      var t = sel_.klabels.append('text')
      if (!g.wide) t.text(s => '’' + String(s.y).slice(2))
      else { t.append('tspan.y').text(s => s.y); t.append('tspan').text(s => ' ' + s.st) }
      sel_.klabels.each(function(s){
        var b = this.querySelector('text').getBBox()
        s.lw = b.width
        d3.select(this).select('rect.hit').at({x: -2, y: -g.LBL + 1, width: b.width + 4, height: g.LBL + 2})
      })

      // right-edge names for the lines still on the wall in Full Disclosure (desktop), and Wind Map at its 2025 knot
      sel_.right = svg.append('g.s2sl-right')
      if (g.wide){
        sel_.rLead = sel_.right.appendMany('path.s2sl-rlead', fdPieces).attr('class', p => 's2sl-rlead ' + p.cls)
        sel_.rText = sel_.right.appendMany('text.s2sl-rtext', fdPieces).attr('class', p => 's2sl-rtext ' + p.cls).text(p => p.short)
          .at({x: p => x(T1) + 14 + (thumbed(p) ? TH + 3 : 0), dy: '.33em'})
        sel_.wind = sel_.right.append('text.s2sl-wind').text('Wind Map').at({'text-anchor': 'end', dy: '.33em'})
        var thumb = s => s.append('img').at({src: p => p.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''}).on('error', function(){ this.remove() })
        sel_.rThumb = wrap.appendMany('span.s2sl-thumb', fdPieces.filter(thumbed)).st({left: x(T1) + 14, width: TH, height: TH}).call(thumb)
        sel_.windThumb = wrap.appendMany('span.s2sl-thumb', windMap.img ? [windMap] : []).st({width: TH, height: TH}).call(thumb)
        sel_.windW = sel_.wind.node().getComputedTextLength()
      }

      // hit paths: one wide invisible stroke per piece
      sel_.hits = svg.append('g.s2sl-hits').appendMany('path', order)
      sel_.hits.on('mouseover', overPiece).on('mousemove', moveTip).on('mouseout', out)
        .on('click', p => { d3.event.stopPropagation(); overPiece(p) })
      sel_.klabels.on('mouseover', overKnot).on('mousemove', moveTip).on('mouseout', out)
        .on('click', s => { d3.event.stopPropagation(); overKnot(s) })
      d3.select('body').on('click.s2sl', out)
    }

    // ---------------------------------------------------------------- move everything to the current state
    function update(animate){
      bar.selectAll('button').classed('on', d => state[d.k] == d.v)
      legend.select('.s2sl-k-inf').classed('off', state.ev != 'all')
      legend.select('.s2sl-k-med').classed('off', state.mode != 'age')
      if (!svg) return
      var age = state.mode == 'age'
      svg.classed('age', age).classed('conf', state.ev == 'documented')
      var T = s => animate ? s.transition().duration(700).ease(d3.easeCubicInOut) : s
      var x = g.x

      T(sel_.panel).at(age ? {y: g.ageTop - g.PAD, height: g.storeBottom - g.ageTop + g.PAD} : {y: g.yStore, height: g.storeBottom - g.yStore})
      T(sel_.vgrid).at(age ? {y1: g.ageTop - g.PAD, y2: g.storeBottom} : {y1: g.yStore, y2: g.storeBottom})

      sel_.segs.each(function(sg){ var d = segD(sg); var s = d3.select(this); if (animate) s.transition().duration(700).ease(d3.easeCubicInOut).attr('d', d); else s.attr('d', d) })
      sel_.hits.attr('d', p => p.segs.map(segD).join(''))
      T(sel_.ticks).at({cx: d => x(d.t0), cy: d => age ? ageY(ageAt(d.p, x(d.t0))) : g.lane(d.p.lane)})

      var boxes = new Map(shows.map(s => [s, knotBox(s)]))
      T(sel_.knots).at({x: s => boxes.get(s).x, y: s => boxes.get(s).y, width: s => boxes.get(s).w, height: s => boxes.get(s).h})

      // knot labels: just above each knot, lifted until they clear other labels and knots
      var pos = labelPositions(boxes)
      T(sel_.klabels).attr('transform', s => 'translate(' + f1(pos.get(s).x) + ',' + f1(pos.get(s).y) + ')')
      T(sel_.leaders).at({x1: s => pos.get(s).lx, x2: s => pos.get(s).lx, y1: s => pos.get(s).y + 2, y2: s => pos.get(s).knotTop})
        .style('opacity', s => pos.get(s).knotTop - pos.get(s).y > 9 ? 1 : 0)

      // median age of each show: a navy step through Antonelli's shows, gray dashes for the rest
      var med = new Map(shows.map(s => [s, d3.median(s.apps.filter(shown), a => a.age)]))
      var mains = shows.filter(s => s.ant && med.get(s) != null)   // documented only: shows with no documented piece have no median
      var stepD = mains.map((s, i) => (i ? 'H' + f1(x(s.t0)) + 'V' : 'M' + f1(x(s.t0)) + ',') + f1(ageY(med.get(s))) + 'H' + f1(x(s.t1))).join('')
      var otherD = shows.filter(s => !s.ant && med.get(s) != null).map(s => 'M' + f1(x(s.t0)) + ',' + f1(ageY(med.get(s))) + 'H' + f1(x(s.t1))).join('')
      T(sel_.medMain).attr('d', stepD)
      T(sel_.medOther).attr('d', otherD)
      T(sel_.medText).at({x: s => x(s.t0) + 1, y: s => med.get(s) == null ? 0 : ageY(med.get(s)) - 3}).text(s => med.get(s) == null ? '' : med.get(s))
      T(sel_.clip).at({x: s => x(s.t1) + 3, y: s => ageY(40) + 3.5})

      if (g.wide){
        // right-edge names, piled so they never overlap
        var LH = 10.5, lo = 4, hi = g.H - 6
        var items = fdPieces.map(p => ({p: p, t: lineEndY(p), h: thumbed(p) ? TH + 1.5 : LH})).sort((a, b) => a.t - b.t || a.p.lane - b.p.lane)
        var gap = (a, b) => (a.h + b.h)/2
        items.forEach((d, i) => d.y = Math.max(d.t, i ? items[i - 1].y + gap(items[i - 1], d) : lo))
        for (var i = items.length - 1; i >= 0; i--) items[i].y = Math.min(items[i].y, i < items.length - 1 ? items[i + 1].y - gap(items[i], items[i + 1]) : hi)
        var ry = new Map(items.map(d => [d.p, d]))
        var xr = x(T1)
        T(sel_.rText).attr('y', p => f1(ry.get(p).y))
        T(sel_.rLead).attr('d', p => { var d = ry.get(p); return 'M' + xr + ',' + f1(d.t) + 'L' + (xr + 4) + ',' + f1(d.t) + 'L' + (xr + 10) + ',' + f1(d.y) + 'L' + (xr + 12) + ',' + f1(d.y) })
        var pir = windMap.apps[windMap.apps.length - 1], wx = x(pir.s.t0) - g.riseW[pir.s.id] - 3
        var wy = age ? ageY(ageAt(windMap, wx)) - 6 : g.lane(windMap.lane)
        T(sel_.wind).at({x: wx, y: wy})
        // html thumbs sit in .s2sl-wrap; the svg starts 4px down
        T(sel_.rThumb).style('top', p => f1(ry.get(p).y + 4 - TH/2) + 'px')
        T(sel_.windThumb).style('left', f1(wx - sel_.windW - TH - 3) + 'px').style('top', f1(wy + 4 - TH/2) + 'px')
      }
    }

    function labelPositions(boxes){
      var placed = [], pos = new Map(), xMax = g.x(T1)
      var clear = (x0, x1, yy) => !placed.some(r => x0 < r.x1 + 4 && r.x0 < x1 + 4 && yy - g.LBL + 2 < r.y1 && r.y0 < yy + 2)
        && !shows.some(o => { var b = boxes.get(o); return x0 < b.x + b.w + 2 && b.x - 2 < x1 && yy - g.LBL + 1 < b.y + b.h && b.y < yy + 3 })
      // Antonelli's row first, the thin row's labels fit around them
      shows.slice().sort((a, b) => (b.row == 'main') - (a.row == 'main') || a.t0 - b.t0).forEach(s => {
        var b = boxes.get(s), best = null
        ;[b.x, b.x + b.w - s.lw, b.x + b.w/2 - s.lw/2].forEach(cx => {
          cx = Math.max(1, Math.min(xMax - s.lw, cx))
          var yy = b.y - 3, n = 0
          while (!clear(cx, cx + s.lw, yy) && n++ < 250) yy -= 2
          if (!best || yy > best.y + .5) best = {x: cx, y: yy}
        })
        placed.push({x0: best.x, x1: best.x + s.lw, y0: best.y - g.LBL + 2, y1: best.y + 2})
        // leader from the label down to the knot, inside both
        var lx = Math.max(b.x + 1, Math.min(b.x + b.w - 1, Math.max(best.x + 1, Math.min(best.x + s.lw - 1, b.x + b.w/2))))
        pos.set(s, {x: best.x, y: best.y, knotTop: b.y, lx: f1(lx)})
      })
      shows.forEach(s => pos.get(s).y = Math.max(pos.get(s).y, g.LBL - 1))   // never cut off at the top
      return pos
    }

    // ---------------------------------------------------------------- hover
    function overPiece(p){
      svg.classed('hovering', true)
      sel_.pieces.classed('lit', q => q == p).filter(q => q == p).raise()
      sel_.knots.classed('lit', s => p.apps.some(a => a.s == s && shown(a)))
      sel_.klabels.classed('lit', s => p.apps.some(a => a.s == s && shown(a)))
      sel_.ticks.classed('lit', d => d.p == p)
      if (sel_.rText) sel_.rText.classed('lit', q => q == p)
      var acq = p.owned ? 'acquired ' + p.acq : 'loan'
      var status = a => ({debut: 'debut', rerun: 're-run', loan: 'loan', loan_rerun: 'loan, re-run'})[a.status] + (a.ev == 'hand' ? ' (hand-built list only)' : '')
      var rows = p.apps.filter(shown).map(a => ({t: a.s.t0, html: '<div class="bdl-tip-show' + (a.s.ant ? ' w' : '') + '">' + a.s.y + ' ' + a.s.st
        + ' <span>' + status(a) + '</span></div>'}))
        .concat(p.galleries.map(gg => ({t: gg.t0, html: '<div class="bdl-tip-show s2sl-tip-gal">' + gg.y + ' collection gallery '
          + '<span>' + gg.t.replace(/ \(.*\)$/, '') + '</span></div>'})))
        .sort((a, b) => a.t - b.t)
      tooltip.html(
        (p.img ? '<img class="bdl-tip-img" src="' + p.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="bdl-tip-title">' + p.t + '</div>'
        + '<div class="bdl-tip-sub">' + (p.a || '') + (p.made ? ', ' + p.made : '') + ' · ' + acq + '</div>'
        + (rows.length ? rows.map(r => r.html).join('') : '<div class="bdl-tip-show">no themed show</div>')
      ).classed('tooltip-hidden', false).classed('bdl-tip', true)
      tooltip.select('img').on('load', moveTip)
      moveTip()
    }
    function overKnot(s){
      svg.classed('hovering', true)
      var mem = s.apps.filter(shown)
      sel_.pieces.classed('lit', p => mem.some(a => a.p == p))
      sel_.knots.classed('lit', k => k == s)
      sel_.klabels.classed('lit', k => k == s)
      sel_.ticks.classed('lit', false)
      if (sel_.rText) sel_.rText.classed('lit', p => mem.some(a => a.p == p))
      var c = {n: mem.length, debut: 0, rerun: 0, loan: 0, loan_rerun: 0}
      mem.forEach(a => c[a.status]++)
      var parts = [c.n + (c.n == 1 ? ' piece' : ' pieces')].concat([['debut', 'debut', 'debuts'], ['rerun', 're-run', 're-runs'], ['loan', 'loan', 'loans'], ['loan_rerun', 'returning loan', 'returning loans']]
        .filter(k => c[k[0]]).map(k => c[k[0]] + ' ' + (c[k[0]] == 1 ? k[1] : k[2])))
      var M = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
      var md = t => M[t.getMonth()] + ' ' + t.getDate()
      var dates = s.t0.getFullYear() == s.t1.getFullYear() ? md(s.t0) + ' – ' + md(s.t1) + ', ' + s.t1.getFullYear()
        : md(s.t0) + ', ' + s.t0.getFullYear() + ' – ' + md(s.t1) + ', ' + s.t1.getFullYear()
      tooltip.html(
        '<div class="bdl-tip-title">' + s.title + '</div>'
        + '<div class="bdl-tip-sub">' + dates + (s.venue ? ' · ' + s.venue : '') + '</div>'
        + '<div class="s2sl-tip-cur">' + (s.curators.length ? s.curators.join(', ') : 'no curator named') + '</div>'
        + '<div class="s2sl-tip-n">' + parts.join(' · ') + '</div>'
      ).classed('tooltip-hidden', false).classed('bdl-tip', true)
      moveTip()
    }
    function out(){
      if (!svg) return
      svg.classed('hovering', false)
      sel_.pieces.classed('lit', false).order(); sel_.knots.classed('lit', false); sel_.klabels.classed('lit', false); sel_.ticks.classed('lit', false)
      if (sel_.rText) sel_.rText.classed('lit', false)
      tooltip.classed('tooltip-hidden', true).classed('bdl-tip', false)
    }

    render()
    d3.select(window).on('resize.s2sl', render)
  })

  function rank(p){ return p.owned ? (p.b08 ? 2 : 1) : 0 }
  function short(t){
    var S = {'Architecture and Justice': 'Million Dollar Blocks', 'What the Tulsa Race Massacre Destroyed': 'Tulsa Race Massacre (NYT)',
      'Why Notre Dame Was a Tinderbox': 'Notre Dame Tinderbox (NYT)', 'Printing Black America': 'Printing Black America',
      'The Library of Missing Data Sets': 'Library of Missing Data Sets'}
    var k = Object.keys(S).find(k => t.startsWith(k))
    if (k) return S[k]
    return t.replace(/^"|"/g, '').replace(/ \((Data visualization|New York Times|Pac-Man|Serpico)[^)]*\)/, '').replace(/: Chromosome 18$/, '')
      .replace(/^Wohnung und Städtebau.*/, 'Wohnung und Städtebau')
  }
  function moveTip(){
    var e = d3.event; if (!e || e.pageX == null) return
    var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
}
