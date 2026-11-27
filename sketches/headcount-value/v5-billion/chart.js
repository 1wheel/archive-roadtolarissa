// chart.js: every company in every year on one log axis of workers per $1B, fewest at the top. It is also the year
// control: click or drag to a year, or use the arrow keys. Hover (mouse) or tap (touch) a line to read it.
//
// x: the years with an S&P 500 total. Before 1993 the totals come from Fortune's industrials lists, so those years
// are snapshot columns; a gap breaks the axis before 1993. The latest year (still being reported) ends the axis.
// Faint lines: every S&P 500 member and every company researched by hand. Black line: the S&P 500 as one company,
// dashed where fewer than 400 members report. Dark gray line along the top: each year's fewest, named where a new
// company first takes the lead. Gray lines named at the right: the companies drawn as blocks below.
window.History = (function(){
  var F = V5Fmt
  var DOMAIN = {prof: [1, 1e6], rev: [1, 1e5], value: [0.1, 1e5]}
  var FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif"
  var mctx = document.createElement('canvas').getContext('2d')
  function textW(s, font){ mctx.font = font; return mctx.measureText(s).width }
  function tickText(v){
    if (v >= 1e6) return v / 1e6 + 'M'
    if (v >= 1e3) return v / 1e3 + 'k'
    return String(v)
  }
  function shortYr(y){ return '’' + String(y).slice(2) }

  function History(node, opts){
    var self = this
    this.node = node
    this.opts = opts
    this.m = opts.model
    this.base = node.appendChild(document.createElement('canvas'))
    this.base.className = 'h-base'
    this.mid = node.appendChild(document.createElement('canvas'))
    this.mid.className = 'h-mid'
    this.svg = d3.select(node).append('svg').attr('class', 'h-svg')
    this.gAxis = this.svg.append('g')
    this.gOver = this.svg.append('g').attr('class', 'h-over')     // lines and labels that fade during a metric change
    this.gCast = this.gOver.append('g').attr('class', 'h-cast')
    this.gSp = this.gOver.append('g').attr('class', 'h-sp')
    this.gRec = this.gOver.append('g').attr('class', 'h-rec')
    this.gHl = this.svg.append('g').attr('class', 'h-hl')
    this.gMark = this.svg.append('g').attr('class', 'h-mark')
    this.gLab = this.gOver.append('g').attr('class', 'h-lab')
    this.gHover = this.svg.append('g').attr('class', 'h-hover')
    node.tabIndex = 0
    node.setAttribute('role', 'slider')
    node.setAttribute('aria-label', 'Year')
    this.hlId = null
    this.hover = null
    this.lineList = []
    this.bindPointer()
    node.addEventListener('keydown', function(ev){
      var S = self.slots, i = S.indexOf(self.year), k = ev.key
      if (k == 'ArrowLeft' || k == 'ArrowDown') i -= ev.shiftKey ? 5 : 1
      else if (k == 'ArrowRight' || k == 'ArrowUp') i += ev.shiftKey ? 5 : 1
      else if (k == 'Home') i = 0
      else if (k == 'End') i = S.indexOf(self.m.YFULL) >= 0 ? S.indexOf(self.m.YFULL) : S.length - 1
      else return
      ev.preventDefault()
      self.opts.onYear(S[Math.max(0, Math.min(S.length - 1, i))], 'key')
    })
  }

  // ---- layout ---------------------------------------------------------------------------------------------------------
  History.prototype.size = function(){
    var W = Math.max(280, this.node.clientWidth), phone = W < 560
    var labFont = (phone ? '10.5px ' : '11px ') + FONT
    // the right margin holds the names of the lines; as wide as the longest, within limits
    var lw = 0
    ;(this.rightItems || []).forEach(function(it){ lw = Math.max(lw, textW(it.text, (it.bold ? '600 ' : '') + labFont)) })
    var mr = Math.round(Math.max(phone ? 58 : 84, Math.min(phone ? 104 : 156, lw + 12)))
    var mg = {l: phone ? 30 : 38, r: mr, t: 30}
    var ph = phone ? 268 : 380
    var band = 14, gap = 6
    var H = mg.t + ph + gap + band + 24
    this.dim = {W: W, H: H, mg: mg, ph: ph, band: band, gap: gap, phone: phone, labFont: labFont,
                py0: mg.t, py1: mg.t + ph, by: mg.t + ph + gap + band / 2, ax: mg.t + ph + gap + band + 17}
    var dpr = window.devicePixelRatio || 1
    ;[this.base, this.mid].forEach(function(cv){
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr)
      cv.style.width = W + 'px'; cv.style.height = H + 'px'
    })
    this.dpr = dpr
    this.node.style.height = H + 'px'
    this.svg.attr('width', W).attr('height', H)
  }

  // x: one column per year the page steps through, with a gap before 1993
  function layoutX(slots, D){
    var pre = slots.filter(function(y){ return y < 1993 }).length, gap = pre ? 1 : 0
    var x0 = D.mg.l, x1 = D.W - D.mg.r - 4, u = (x1 - x0) / (slots.length + gap)
    var xOf = {}
    slots.forEach(function(y, i){ xOf[y] = x0 + (i + 0.5 + (i >= pre ? gap : 0)) * u })
    return {xOf: xOf, u: u, pre: pre, x0: x0, x1: x1, gapX: pre ? [x0 + pre * u, x0 + (pre + gap) * u] : null}
  }

  // every company as runs of points over the columns; loss years sit in the band below and break the line
  History.prototype.geometry = function(metric, X, y, slots){
    var m = this.m, D = this.dim, dom = y.domain(), out = [], byId = {}
    m.ents.forEach(function(e){
      var pts = []
      slots.forEach(function(yr, i){
        var d = m.get(e, yr, metric)
        if (!d) return
        if (d.loss) pts.push({i: i, yr: yr, x: X.xOf[yr], y: D.by, loss: true, d: d})
        else pts.push({i: i, yr: yr, x: X.xOf[yr], y: y(Math.max(dom[0], Math.min(dom[1], d.n))), d: d})
      })
      if (!pts.length) return
      var g = {e: e, pts: pts, byYr: {}}
      pts.forEach(function(p){ g.byYr[p.yr] = p })
      out.push(g)
      byId[e.id] = g
    })
    return {list: out, byId: byId, X: X, y: y, slots: slots, metric: metric}
  }
  // points joined into runs: consecutive columns, both on the scale, not across the break
  function runs(pts, pre){
    var out = [], cur = []
    pts.forEach(function(p, k){
      var prev = pts[k - 1]
      var join = prev && !p.loss && !prev.loss && p.i == prev.i + 1 && !(pre && p.i == pre)
      if (!join && cur.length) { out.push(cur); cur = [] }
      if (!p.loss) cur.push(p)
    })
    if (cur.length) out.push(cur)
    return out
  }
  History.prototype.runs = function(g){ return runs(g.pts, this.X.pre) }

  // ---- state ----------------------------------------------------------------------------------------------------------
  History.prototype.setMetric = function(metric, animate){
    var old = this.geo
    this.metric = metric
    this.render(animate && old && old.metric != metric ? old : null)
  }
  // list: [{id, pick, pinYear}] the companies named on the chart (the blocks' cast and the picks)
  History.prototype.setLines = function(list){
    this.lineList = list
    if (this.metric) this.render(null)
  }

  History.prototype.render = function(from){
    var self = this, m = this.m, metric = this.metric
    this.slots = m.slots(metric)
    this.rightItems = this.labelItems()
    this.size()
    var D = this.dim
    this.X = layoutX(this.slots, D)
    this.y = d3.scaleLog().domain(DOMAIN[metric]).range([D.py0 + 4, D.py1 - 4]).clamp(true)
    this.geo = this.geometry(metric, this.X, this.y, this.slots)
    this.spPts = this.spPoints(metric)
    this.recPts = this.recordPoints(metric)
    var pts = []
    this.geo.list.forEach(function(g){ g.pts.forEach(function(p){ pts.push({g: g, p: p}) }) })
    this.qt = d3.quadtree().x(function(o){ return o.p.x }).y(function(o){ return o.p.y }).addAll(pts)
    this.node.setAttribute('aria-valuemin', this.slots[0])
    this.node.setAttribute('aria-valuemax', this.slots[this.slots.length - 1])
    this.drawAxis()
    if (this.morph) { this.morph.stop(); this.morph = null }
    if (from) {
      var self2 = this
      this.gOver.classed('fading', true)
      this.morph = d3.timer(function(el){
        var t = Math.min(1, el / 520)
        self2.drawBase(from, d3.easeCubicInOut(t))
        if (t >= 1) {
          self2.morph.stop(); self2.morph = null
          self2.drawOver()
          self2.gOver.classed('fading', false)
        }
      })
    } else {
      this.drawBase()
      this.drawOver()
    }
    if (this.year != null) this.setYear(this.year)
    if (this.hlId) { var id = this.hlId; this.hlId = null; this.highlight(id) }
  }

  // ---- the S&P 500 line and the record line --------------------------------------------------------------------------
  History.prototype.spPoints = function(metric){
    var self = this, m = this.m
    return this.slots.map(function(yr, i){
      var s = m.sp(yr, metric)
      if (!s.n) return null
      return {i: i, yr: yr, x: self.X.xOf[yr], y: self.y(s.n), sparse: s.sparse, s: s}
    }).filter(Boolean)
  }
  History.prototype.recordPoints = function(metric){
    var self = this, m = this.m, seen = {}
    return this.slots.map(function(yr, i){
      var d = m.leaders(yr, metric)[0]
      if (!d) return null
      var first = !seen[d.e.id]
      seen[d.e.id] = 1
      return {i: i, yr: yr, x: self.X.xOf[yr], y: self.y(d.n), d: d, first: first}
    }).filter(Boolean)
  }

  // ---- canvas: panel, grid and every company's line ---------------------------------------------------------------------
  History.prototype.drawPanel = function(ctx){
    var D = this.dim, X = this.X, y = this.y
    ctx.fillStyle = '#eaeced'
    var spans = X.gapX ? [[X.x0, X.gapX[0]], [X.gapX[1], X.x1]] : [[X.x0, X.x1]]
    spans.forEach(function(s){ ctx.fillRect(s[0], D.py0, s[1] - s[0], D.ph) })
    if (this.metric == 'prof') spans.forEach(function(s){ ctx.fillRect(s[0], D.by - D.band / 2, s[1] - s[0], D.band) })
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 1
    ctx.beginPath()
    this.ticks().forEach(function(v){
      var yy = Math.round(y(v)) + 0.5
      spans.forEach(function(s){ ctx.moveTo(s[0], yy); ctx.lineTo(s[1], yy) })
    })
    ;[2000, 2010, 2020].forEach(function(yr){
      var xx = X.xOf[yr]
      if (xx == null) return
      xx = Math.round(xx) + 0.5
      ctx.moveTo(xx, D.py0); ctx.lineTo(xx, D.py1)
    })
    ctx.stroke()
  }

  function lerp(a, b, t){ return a + (b - a) * t }
  History.prototype.drawBase = function(from, t){
    var self = this, D = this.dim, ctx = this.base.getContext('2d'), dpr = this.dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, D.W, D.H)
    this.drawPanel(ctx)
    var to = this.geo, pre = this.X.pre
    function pass(geo, other, alpha, fwd){
      // fwd: draw geo moving from other's positions (fading in); else geo moving toward other's (fading out)
      ctx.globalAlpha = alpha
      // each company's line stroked on its own, faint, so the field darkens where lines bunch instead of reading as
      // one flat grey band
      ctx.strokeStyle = 'rgba(25,25,25,0.035)'
      ctx.lineWidth = 1
      var dots = []
      geo.list.forEach(function(g){
        var o = other && other.byId[g.e.id]
        function pos(p){
          var q = o && o.byYr[p.yr]
          if (!q || q.loss || p.loss || t == null) return [p.x, p.y]
          return fwd ? [lerp(q.x, p.x, t), lerp(q.y, p.y, t)] : [lerp(p.x, q.x, t), lerp(p.y, q.y, t)]
        }
        ctx.beginPath()
        runs(g.pts, geo.X.pre).forEach(function(r){
          if (r.length == 1) { dots.push(pos(r[0])); return }
          r.forEach(function(p, k){ var xy = pos(p); if (k) ctx.lineTo(xy[0], xy[1]); else ctx.moveTo(xy[0], xy[1]) })
        })
        ctx.stroke()
      })
      ctx.fillStyle = 'rgba(25,25,25,0.22)'
      dots.forEach(function(xy){ ctx.beginPath(); ctx.arc(xy[0], xy[1], 0.95, 0, 7); ctx.fill() })
      // loss years: dots in the band, spread across the column
      if (geo.metric == 'prof' && (fwd || t == null)) {
        ctx.fillStyle = 'rgba(25,25,25,0.28)'
        geo.list.forEach(function(g){
          g.pts.forEach(function(p){
            if (!p.loss) return
            var h = hash(g.e.id)
            ctx.beginPath()
            ctx.arc(p.x + (h - 0.5) * geo.X.u * 0.7, D.by + (hash(g.e.id + 'l') - 0.5) * (D.band - 5), 0.95, 0, 7)
            ctx.fill()
          })
        })
      }
      ctx.globalAlpha = 1
    }
    if (from && t != null && t < 1) {
      pass(from, to, 1 - t, false)
      pass(to, from, t, true)
      // the named lines and the S&P 500 move too, so they can be followed
      this.morphLines(ctx, from, to, t)
    } else {
      pass(to, null, 1, true)
    }
  }
  function hash(s){
    var h = 2166136261
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
    return ((h >>> 0) % 10000) / 10000
  }
  History.prototype.morphLines = function(ctx, from, to, t){
    var self = this
    ;(this.lineList || []).forEach(function(o){
      if (o.pinYear) return
      var a = from.byId[o.id], b = to.byId[o.id]
      if (!b) return
      ctx.strokeStyle = o.pick ? '#d9480f' : '#8a8a8a'
      ctx.lineWidth = o.pick ? 1.75 : 1.25
      ctx.globalAlpha = t
      ctx.beginPath()
      runs(b.pts, to.X.pre).forEach(function(r){
        r.forEach(function(p, k){
          var q = a && a.byYr[p.yr], x = q && !q.loss ? lerp(q.x, p.x, t) : p.x, y = q && !q.loss ? lerp(q.y, p.y, t) : p.y
          if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y)
        })
      })
      ctx.stroke()
      ctx.globalAlpha = 1
    })
  }

  History.prototype.ticks = function(){
    var dom = this.y.domain(), out = []
    for (var v = dom[0]; v <= dom[1] * 1.001; v *= 10) out.push(+v.toPrecision(1))
    return out
  }

  // ---- axes -------------------------------------------------------------------------------------------------------------
  History.prototype.drawAxis = function(){
    var self = this, D = this.dim, X = this.X, g = this.gAxis, metric = this.metric
    g.selectAll('*').remove()
    var ticks = this.ticks()
    g.selectAll('text.yt').data(ticks).enter().append('text').attr('class', 'yt')
      .attr('x', D.mg.l - 5).attr('y', function(v){ return self.y(v) }).attr('dy', '.33em').attr('text-anchor', 'end')
      .text(function(v, i){ return (i == ticks.length - 1 ? '≥' : '') + tickText(v) })
    if (metric == 'prof') {
      g.append('text').attr('class', 'yt').attr('x', D.mg.l - 5).attr('y', D.by).attr('dy', '.33em')
        .attr('text-anchor', 'end').text('loss')
    }
    var word = {prof: 'profit', rev: 'revenue', value: 'market value'}[metric]
    g.append('text').attr('class', 'ax-t').attr('x', D.mg.l).attr('y', D.py0 - 10)
      .text('Workers per $1B of ' + word + (D.phone ? '' : ', 2025 dollars'))
    // which way is better, inside the panel
    g.append('text').attr('class', 'ax-dir').attr('x', X.x0 + 6).attr('y', D.py0 + 13).text('↑ fewer')
    g.append('text').attr('class', 'ax-dir').attr('x', X.x0 + 6).attr('y', D.py1 - 7).text('↓ more')
    // years: every snapshot column before 1993 that has room, then the decades and the ends
    var cand = []
    this.slots.forEach(function(yr, i){
      if (yr < 1993) cand.push({yr: yr, text: i == 0 ? String(yr) : shortYr(yr), pri: i == 0 || i == X.pre - 1 ? 1 : 2})
      else if (yr == 1993 || yr == 1994 && X.pre == 0 || yr % 10 == 0 || yr == self.slots[self.slots.length - 1])
        cand.push({yr: yr, text: String(yr), pri: yr % 10 == 0 ? 1 : 2})
    })
    var font = '11px ' + FONT, placed = []
    cand.sort(function(a, b){ return a.pri - b.pri || a.yr - b.yr }).forEach(function(c){
      var w = textW(c.text, font), x = X.xOf[c.yr]
      var box = [x - w / 2 - 3, x + w / 2 + 3]
      if (placed.some(function(p){ return box[0] < p.box[1] && box[1] > p.box[0] })) return
      c.box = box
      placed.push(c)
    })
    this.xTicks = g.selectAll('text.xt').data(placed).enter().append('text').attr('class', 'xt')
      .attr('x', function(c){ return X.xOf[c.yr] }).attr('y', D.ax).attr('text-anchor', 'middle').text(function(c){ return c.text })
    if (X.gapX) {
      // the break: two short slashes on the axis line
      var gx = (X.gapX[0] + X.gapX[1]) / 2
      g.append('path').attr('class', 'ax-brk')
        .attr('d', 'M' + (gx - 4) + ',' + (D.ax - 3) + 'l3,-8M' + (gx + 1) + ',' + (D.ax - 3) + 'l3,-8')
    }
  }

  // ---- svg: the named lines, the S&P 500, the record line and their labels -------------------------------------------
  History.prototype.labelItems = function(){
    var self = this, m = this.m, metric = this.metric, out = []
    if (!metric) return out
    var slots = m.slots(metric), last = slots[slots.length - 1]
    var s = m.sp(m.YFULL, metric)
    if (s.n) out.push({id: 'sp', text: 'S&P 500 ' + F.fmt3(s.n), bold: true, yr: m.YFULL, sp: true})
    ;(this.lineList || []).forEach(function(o){
      if (o.pinYear) return
      var e = m.byId[o.id], d = null
      for (var i = slots.length - 1; i >= 0 && !d; i--) d = m.get(e, slots[i], metric)
      if (!d) return
      // names only: the line may end in a later year than the one on screen; the year's numbers are in the blocks
      out.push({id: o.id, text: m.nameAt(e, d.year), pick: o.pick, d: d, yr: d.year, early: slots.indexOf(d.year) < slots.length - 3})
    })
    return out
  }

  History.prototype.drawOver = function(){
    var self = this, D = this.dim, X = this.X, m = this.m, line = d3.line()
    // the companies named at the right (gray) and picks (orange)
    var cast = (this.lineList || []).filter(function(o){ return !o.pinYear }).map(function(o){
      var g = self.geo.byId[o.id]
      if (!g) return null
      var segs = self.runs(g)
      return {id: o.id, pick: o.pick, d: segs.map(function(r){
        return r.length > 1 ? line(r.map(function(p){ return [p.x, p.y] })) : 'M' + r[0].x + ',' + r[0].y + 'h0.01'
      }).join('')}
    }).filter(Boolean)
    var cs = this.gCast.selectAll('path').data(cast, function(d){ return d.id })
    cs.exit().remove()
    cs.enter().append('path').merge(cs).attr('class', function(d){ return 'cast' + (d.pick ? ' pick' : '') })
      .attr('d', function(d){ return d.d })
    // the S&P 500: solid where 400 or more members report, dashed where fewer
    this.gSp.selectAll('*').remove()
    var sp = this.spPts, segs = []
    for (var i = 1; i < sp.length; i++) {
      var a = sp[i - 1], b = sp[i]
      if (b.i != a.i + 1 || (X.pre && b.i == X.pre)) continue
      segs.push({d: 'M' + a.x + ',' + a.y + 'L' + b.x + ',' + b.y, sparse: a.s.sparse || b.s.sparse})
    }
    this.gSp.selectAll('path').data(segs).enter().append('path')
      .attr('class', function(d){ return 'sp' + (d.sparse ? ' sparse' : '') }).attr('d', function(d){ return d.d })
    // isolated S&P points (a column with no neighbor)
    var lone = sp.filter(function(p, k){
      var a = sp[k - 1], b = sp[k + 1]
      var ja = a && a.i == p.i - 1 && !(X.pre && p.i == X.pre), jb = b && b.i == p.i + 1 && !(X.pre && b.i == X.pre)
      return !ja && !jb
    })
    this.gSp.selectAll('circle').data(lone).enter().append('circle').attr('class', 'sp-dot')
      .attr('cx', function(p){ return p.x }).attr('cy', function(p){ return p.y }).attr('r', 1.8)
    this.drawRecord()
    this.drawRight()
  }

  // each year's fewest (REITs, royalty and holding companies, funds and gross sales left out), joined; a name where
  // a company first takes the lead
  History.prototype.drawRecord = function(){
    var self = this, D = this.dim, X = this.X, g = this.gRec, rp = this.recPts
    g.selectAll('*').remove()
    if (!rp.length) return
    var d = ''
    rp.forEach(function(p, k){
      var a = rp[k - 1]
      var join = a && p.i == a.i + 1 && !(X.pre && p.i == X.pre)
      d += (join ? 'L' : 'M') + p.x + ',' + p.y
    })
    g.append('path').attr('class', 'rec').attr('d', d)
    g.selectAll('circle').data(rp).enter().append('circle').attr('class', 'rec-dot')
      .attr('cx', function(p){ return p.x }).attr('cy', function(p){ return p.y }).attr('r', D.phone ? 1.6 : 1.9)
    // names, placed greedily: right of and above the point, then the other corners, then a little higher
    var font = (D.phone ? '10px ' : '10.5px ') + FONT, LH = D.phone ? 11 : 12
    var placed = [], out = []
    var xMax = X.x1 - 2, xMin = X.x0 + 2
    // keep clear of the panel's direction words
    placed.push([X.x0, D.py0, X.x0 + 70, D.py0 + 18])
    // on a phone, only holders that keep the lead for two years or more are named
    var held = {}
    rp.forEach(function(p){ held[p.d.e.id] = (held[p.d.e.id] || 0) + 1 })
    rp.filter(function(p){ return p.first && (!D.phone || held[p.d.e.id] >= 2) }).forEach(function(p){
      var name = self.m.nameAt(p.d.e, p.yr), w = textW(name, '600 ' + font) + 4
      var opts = [[4, -5, 'start'], [-4, -5, 'end'], [4, 11, 'start'], [-4, 11, 'end'], [4, -5 - LH, 'start'], [-4, -5 - LH, 'end'],
                  [4, 11 + LH, 'start'], [-4, 11 + LH, 'end']]
      for (var k = 0; k < opts.length; k++) {
        var o = opts[k], tx = p.x + o[0], ty = p.y + o[1]
        var x0 = o[2] == 'start' ? tx : tx - w, x1 = x0 + w
        var box = [x0 - 1, ty - LH + 3, x1 + 1, ty + 2]
        if (x0 < xMin || x1 > xMax || box[1] < D.py0 + 1 || box[3] > D.py1 - 1) continue
        if (placed.some(function(b){ return box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1] })) continue
        placed.push(box)
        out.push({p: p, name: name, x: tx, y: ty, anchor: o[2], lead: Math.abs(o[1]) > 12})
        return
      }
    })
    this.recLabels = out
    var lab = g.selectAll('g.rl').data(out).enter().append('g').attr('class', 'rl')
    lab.filter(function(o){ return o.lead }).append('path').attr('class', 'rl-lead')
      .attr('d', function(o){ return 'M' + o.p.x + ',' + o.p.y + 'L' + o.p.x + ',' + (o.y + (o.y < o.p.y ? 2 : -9)) })
    lab.append('text').attr('x', function(o){ return o.x }).attr('y', function(o){ return o.y })
      .attr('text-anchor', function(o){ return o.anchor }).text(function(o){ return o.name })
    lab.on('mouseenter', function(o){ if (!self.dragging) self.opts.onHover({e: o.p.d.e, year: o.p.yr}, 'label') })
      .on('mouseleave', function(){ if (!self.dragging) self.opts.onHover(null) })
  }

  // names at the right end of each named line, pushed apart; a line that ends early is named at its end
  History.prototype.drawRight = function(){
    var self = this, D = this.dim, X = this.X, m = this.m
    var LH = D.phone ? 11.5 : 12.5, items = []
    this.rightItems.forEach(function(it){
      var p
      if (it.sp) { var q = self.spPts[self.spPts.length - 1]; if (!q) return; p = {x: q.x, y: q.y} }
      else {
        var g = self.geo.byId[it.id], pt = g && g.byYr[it.yr]
        if (!pt) return
        p = {x: pt.x, y: pt.loss ? D.by : pt.y}
      }
      items.push(Object.assign({}, it, {px: p.x, py: p.y, y: p.y}))
    })
    var col = items.filter(function(it){ return !it.early }), inl = items.filter(function(it){ return it.early })
    col.sort(function(a, b){ return a.y - b.y })
    var top = D.py0 + 5, bot = this.metric == 'prof' ? D.by + 4 : D.py1 - 2
    col.forEach(function(it, i){ it.ly = Math.max(it.y, i ? col[i - 1].ly + LH : top) })
    for (var i = col.length - 1; i >= 0; i--) {
      var maxY = i < col.length - 1 ? col[i + 1].ly - LH : bot
      col[i].ly = Math.max(top, Math.min(col[i].ly, maxY))
    }
    // a second downward pass, in case the top clamp pushed labels together
    col.forEach(function(it, i){ if (i && it.ly < col[i - 1].ly + LH) it.ly = col[i - 1].ly + LH })
    var lx = X.x1 + 8
    var g = this.gLab
    g.selectAll('*').remove()
    var maxW = D.W - lx - 2
    function fit(text, bold){
      var f = (bold ? '600 ' : '') + D.labFont
      if (textW(text, f) <= maxW) return text
      var name = text
      while (name.length > 3 && textW(name + '…', f) > maxW) name = name.slice(0, -1)
      return name + '…'
    }
    var rows = g.selectAll('g.rt').data(col).enter().append('g')
      .attr('class', function(it){ return 'rt' + (it.sp ? ' rt-sp' : '') + (it.pick ? ' pick' : '') })
    rows.append('path').attr('class', 'rt-lead').attr('d', function(it){
      return 'M' + (it.px + 3) + ',' + it.py + 'L' + (X.x1 + 2) + ',' + it.py + 'L' + (lx - 2) + ',' + it.ly
    })
    rows.append('text').attr('x', lx).attr('y', function(it){ return it.ly }).attr('dy', '.33em')
      .text(function(it){ return fit(it.text, it.bold) })
    var il = g.selectAll('g.ri').data(inl).enter().append('g').attr('class', function(it){ return 'ri' + (it.pick ? ' pick' : '') })
    il.append('text').attr('x', function(it){ return it.px + 5 }).attr('y', function(it){ return it.py }).attr('dy', '.33em')
      .text(function(it){ return it.text })
    g.selectAll('g.rt, g.ri')
      .on('mouseenter', function(it){ if (!self.dragging) self.opts.onHover(it.sp ? null : {e: m.byId[it.id], year: self.year, line: true}, 'label') })
      .on('mouseleave', function(){ if (!self.dragging) self.opts.onHover(null) })
      .on('click', function(it){ if (!it.sp) self.opts.onHover({e: m.byId[it.id], year: self.year, line: true}, 'tap') })
  }

  History.prototype.highlight = function(id){
    if (id === this.hlId) return
    this.hlId = id
    this.drawHl()
  }
  History.prototype.drawHl = function(){
    var self = this, g = this.gHl, id = this.hlId
    g.selectAll('*').remove()
    this.gOver.classed('dim', !!id)
    if (!id || !this.geo || !this.geo.byId[id]) return
    var gg = this.geo.byId[id], line = d3.line()
    var pick = this.lineList.some(function(o){ return o.id == id && o.pick && !o.pinYear })
    g.append('path').attr('class', 'hl' + (pick ? ' pick' : '')).attr('d', this.runs(gg).map(function(r){
      return r.length > 1 ? line(r.map(function(p){ return [p.x, p.y] })) : 'M' + r[0].x + ',' + r[0].y + 'h0.01'
    }).join(''))
    gg.pts.forEach(function(p){
      if (p.loss) g.append('circle').attr('class', 'hl-loss' + (pick ? ' pick' : '')).attr('cx', p.x).attr('cy', p.y).attr('r', 2.4)
    })
    if (this.year != null) this.markHl()
  }
  History.prototype.markHl = function(){
    var g = this.gHl, gg = this.hlId && this.geo.byId[this.hlId]
    g.selectAll('circle.hl-yr').remove()
    var p = gg && gg.byYr[this.hoverYear || this.year]
    if (p) g.append('circle').attr('class', 'hl-yr').attr('cx', p.x).attr('cy', p.y).attr('r', 3.6)
  }

  // ---- the selected year --------------------------------------------------------------------------------------------------
  History.prototype.setYear = function(year){
    var self = this, m = this.m, D = this.dim, X = this.X
    this.year = year
    this.node.setAttribute('aria-valuenow', year)
    this.node.setAttribute('aria-valuetext', String(year))
    var x = X.xOf[year]
    var ctx = this.mid.getContext('2d'), dpr = this.dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, D.W, D.H)
    if (x == null) return
    var hw = Math.max(1.5, X.u / 2)
    ctx.fillStyle = 'rgba(255,255,255,0.6)'
    ctx.fillRect(x - hw, D.py0, hw * 2, D.ph)
    if (this.metric == 'prof') ctx.fillRect(x - hw, D.by - D.band / 2, hw * 2, D.band)
    // that year's companies, darker: the column reads as a swarm
    ctx.fillStyle = 'rgba(20,20,20,0.22)'
    var r = D.phone ? 1 : 1.15
    this.geo.list.forEach(function(g){
      var p = g.byYr[year]
      if (!p) return
      ctx.beginPath()
      ctx.arc(p.loss ? p.x + (hash(g.e.id) - 0.5) * X.u * 0.7 : p.x, p.loss ? D.by + (hash(g.e.id + 'l') - 0.5) * (D.band - 5) : p.y, r, 0, 7)
      ctx.fill()
    })
    var g = this.gMark
    g.selectAll('*').remove()
    g.append('line').attr('class', 'mk').attr('x1', x).attr('x2', x).attr('y1', D.py0).attr('y2', D.ax - 13)
    // the named companies and the S&P 500 at this year
    var dots = []
    ;(this.lineList || []).forEach(function(o){
      if (o.pinYear && o.pinYear != year) return
      var gg = self.geo.byId[o.id], p = gg && gg.byYr[year]
      if (p) dots.push({x: p.x, y: p.y, pick: o.pick})
    })
    g.selectAll('circle.cd').data(dots).enter().append('circle').attr('class', function(d){ return 'cd' + (d.pick ? ' pick' : '') })
      .attr('cx', function(d){ return d.x }).attr('cy', function(d){ return d.y }).attr('r', D.phone ? 2 : 2.4)
    var sp = this.spPts.filter(function(p){ return p.yr == year })[0]
    if (sp) g.append('circle').attr('class', 'sp-yr').attr('cx', sp.x).attr('cy', sp.y).attr('r', 3.2)
    // pinned-year picks are one dot, named where they sit
    ;(this.lineList || []).forEach(function(o){
      if (!o.pinYear) return
      var gg = self.geo.byId[o.id], p = gg && gg.byYr[o.pinYear]
      if (!p) return
      var d = p.d
      g.append('circle').attr('class', 'cd pick pin').attr('cx', p.x).attr('cy', p.y).attr('r', 3)
      g.append('text').attr('class', 'pin-t').attr('x', p.x + 5).attr('y', p.y - 5)
        .text(m.nameAt(d.e, o.pinYear) + ' ' + o.pinYear + ' ' + (d.loss ? 'loss' : F.fmt3(d.n)))
    })
    var yx = Math.max(X.x0 + 16, Math.min(X.x1 - 16, x))
    g.append('rect').attr('class', 'mk-bg').attr('x', yx - 19).attr('y', D.ax - 13).attr('width', 38).attr('height', 17)
    g.append('text').attr('class', 'mk-yr').attr('x', yx).attr('y', D.ax).attr('text-anchor', 'middle').text(year)
    if (this.xTicks) this.xTicks.style('opacity', function(c){ return Math.abs(X.xOf[c.yr] - yx) < 34 ? 0 : 1 })
    // this year's leader: its name in bold
    var lead = m.leaders(year, this.metric)[0]
    this.gRec.selectAll('g.rl').classed('on', function(o){ return !!lead && o.p.d.e === lead.e })
    if (this.hlId) this.markHl()
  }

  // ---- pointer: click or drag sets the year; hover a line to read it ---------------------------------------------------
  History.prototype.yearAt = function(px){
    var S = this.slots, X = this.X, best = S[0], bd = Infinity
    S.forEach(function(y){ var d = Math.abs(X.xOf[y] - px); if (d < bd) { bd = d; best = y } })
    return best
  }
  History.prototype.nearest = function(px, py, r){
    var o = this.qt && this.qt.find(px, py, r)
    return o ? {e: o.g.e, year: o.p.yr, p: o.p} : null
  }
  History.prototype.bindPointer = function(){
    var self = this, node = this.node, drag = null
    function pos(ev){ var b = node.getBoundingClientRect(); return [ev.clientX - b.left, ev.clientY - b.top] }
    function inPlot(p){ var D = self.dim; return p[0] >= self.X.x0 - 4 && p[0] <= self.X.x1 + 4 && p[1] <= D.H }
    node.addEventListener('pointerdown', function(ev){
      if (ev.button > 0) return
      if (ev.target.closest && ev.target.closest('g.rt, g.ri, g.rl')) return
      var p = pos(ev)
      if (!inPlot(p)) return
      drag = {x0: p[0], y0: p[1], moved: false, id: ev.pointerId, type: ev.pointerType}
      if (ev.pointerType == 'mouse') {
        node.setPointerCapture(ev.pointerId)
        self.dragging = true
        self.hoverAt(null)
        self.opts.onYear(self.yearAt(p[0]), 'drag')
      }
    })
    node.addEventListener('pointermove', function(ev){
      var p = pos(ev)
      if (drag) {
        if (Math.abs(p[0] - drag.x0) > 6) { drag.moved = true; self.dragging = true }
        if (drag.moved || drag.type == 'mouse') self.opts.onYear(self.yearAt(p[0]), 'drag')
        return
      }
      if (ev.pointerType != 'mouse') return
      self.hoverAt(inPlot(p) ? self.nearest(p[0], p[1], 7) : null)
    })
    function up(ev){
      if (!drag) return
      var p = pos(ev), d = drag
      drag = null
      self.dragging = false
      if (d.type == 'mouse') {
        var h = self.nearest(p[0], p[1], 7)
        self.hoverKey = null
        self.hoverAt(h)
        if (!d.moved && !h) self.opts.onHover(null, 'clear')
        return
      }
      if (d.moved) return
      // a tap sets the year; a tap on a line also reads it
      self.opts.onYear(self.yearAt(p[0]), 'click')
      var hit = self.nearest(p[0], p[1], 9)
      self.opts.onHover(hit ? {e: hit.e, year: hit.year} : null, 'tap')
      self.hoverAt(hit, true)
    }
    node.addEventListener('pointerup', up)
    node.addEventListener('pointercancel', function(){ drag = null; self.dragging = false })
    node.addEventListener('mouseleave', function(){ if (!drag) self.hoverAt(null) })
  }
  History.prototype.hoverAt = function(hit, quiet){
    var g = this.gHover
    var key = hit ? hit.e.id + hit.year : null
    if (key === this.hoverKey && !quiet) return
    this.hoverKey = key
    g.selectAll('*').remove()
    if (hit) g.append('circle').attr('class', 'hv').attr('cx', hit.p.x).attr('cy', hit.p.loss ? this.dim.by : hit.p.y).attr('r', 4.2)
    if (!quiet) this.opts.onHover(hit ? {e: hit.e, year: hit.year} : null, 'hover')
  }

  History.prototype.resize = function(){
    if (!this.metric) return
    this.render(null)
  }

  // ---- the slim year bar pinned to the top of the screen once the chart scrolls away --------------------------------------
  // The same columns as the chart, with the S&P 500 as one company on the same log scale (fewer at the top).
  function YearBar(node, opts){
    var self = this
    this.node = node
    this.opts = opts
    this.m = opts.model
    node.innerHTML = '<div class=yb-in><button class=play type=button aria-label="Play the years"><svg width=10 height=12 viewBox="0 0 10 12">' +
      '<path class=i-play d="M0 0L10 6L0 12Z"/><path class=i-stop d="M0 1H9V11H0Z"/></svg></button>' +
      '<span class=yb-yr></span><span class=yb-sp></span><div class=yb-track tabindex=0 role=slider aria-label=Year></div></div>'
    this.track = node.querySelector('.yb-track')
    this.svg = d3.select(this.track).append('svg').attr('width', '100%').attr('height', 30)
    var drag = false
    function yearAt(ev){
      var b = self.track.getBoundingClientRect(), px = ev.clientX - b.left
      var best = self.slots[0], bd = Infinity
      self.slots.forEach(function(y){ var d = Math.abs(self.xOf[y] - px); if (d < bd) { bd = d; best = y } })
      return best
    }
    this.track.addEventListener('pointerdown', function(ev){ drag = true; self.track.setPointerCapture(ev.pointerId); opts.onYear(yearAt(ev), 'drag') })
    this.track.addEventListener('pointermove', function(ev){ if (drag) opts.onYear(yearAt(ev), 'drag') })
    this.track.addEventListener('pointerup', function(){ drag = false })
    this.track.addEventListener('pointercancel', function(){ drag = false })
    this.track.addEventListener('keydown', function(ev){
      var S = self.slots, i = S.indexOf(self.year), k = ev.key
      if (k == 'ArrowLeft' || k == 'ArrowDown') i -= ev.shiftKey ? 5 : 1
      else if (k == 'ArrowRight' || k == 'ArrowUp') i += ev.shiftKey ? 5 : 1
      else return
      ev.preventDefault()
      opts.onYear(S[Math.max(0, Math.min(S.length - 1, i))], 'key')
    })
    if (window.ResizeObserver) new ResizeObserver(function(){ self.draw() }).observe(this.track)
  }
  YearBar.prototype.setMetric = function(metric){
    this.metric = metric
    this.slots = this.m.slots(metric)
    this.draw()
  }
  YearBar.prototype.draw = function(){
    var self = this, m = this.m
    if (!this.slots) return
    var W = this.track.clientWidth, H = 30
    if (!(W > 20)) return
    var S = this.slots, pre = S.filter(function(y){ return y < 1993 }).length, gap = pre ? 1 : 0
    var u = (W - 4) / (S.length + gap)
    this.xOf = {}
    S.forEach(function(y, i){ self.xOf[y] = 2 + (i + 0.5 + (i >= pre ? gap : 0)) * u })
    var vals = S.map(function(y){ var s = m.sp(y, self.metric); return s.n })
    var ext = d3.extent(vals.filter(Boolean))
    var ys = d3.scaleLog().domain(ext[0] ? [ext[0] / 1.15, ext[1] * 1.15] : [1, 10]).range([4, H - 9])
    var svg = this.svg
    svg.selectAll('*').remove()
    svg.append('path').attr('class', 'yb-base').attr('d', 'M2,' + (H - 3.5) + 'H' + (W - 2))
    S.forEach(function(y){
      svg.append('path').attr('class', 'yb-tick' + (y % 10 == 0 ? ' dec' : '')).attr('d', 'M' + self.xOf[y] + ',' + (H - 3.5) + 'v' + (y % 10 == 0 ? -4 : -2))
    })
    var d = ''
    S.forEach(function(y, i){
      if (!vals[i]) return
      var join = i && vals[i - 1] && !(pre && i == pre)
      d += (join ? 'L' : 'M') + self.xOf[y] + ',' + ys(vals[i])
    })
    svg.append('path').attr('class', 'yb-sp-line').attr('d', d)
    var x = this.xOf[this.year]
    if (x != null) {
      svg.append('path').attr('class', 'yb-mk').attr('d', 'M' + x + ',1V' + (H - 1))
      var i0 = S.indexOf(this.year)
      if (vals[i0]) svg.append('circle').attr('class', 'yb-dot').attr('cx', x).attr('cy', ys(vals[i0])).attr('r', 2.6)
    }
  }
  YearBar.prototype.setYear = function(year){
    this.year = year
    var sp = this.m.sp(year, this.metric)
    this.node.querySelector('.yb-yr').textContent = year
    this.node.querySelector('.yb-sp').textContent = sp.n ? 'S&P 500 ' + F.fmt3(sp.n) : ''
    this.track.setAttribute('aria-valuenow', year)
    this.draw()
  }

  History.YearBar = YearBar
  return History
})()
