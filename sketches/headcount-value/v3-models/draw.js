// Three arrangements of the same company-year dots on one axis of dollars per employee (log scale, with side bins
// for losses, gross sales and values off the scale):
//   'all'    one swarm of every company in the year, with the S&P 500 median
//   'rows'   one swarm per business row, rows sorted by their median, the hand-picked groups after the sectors
//   'years'  every slider year stacked, latest at the top: one tick per company, the median and middle half joined
//            down the page, and threads for chosen companies
// Dots are keyed by company, so changing the view or the year moves the same marks.
function makeChart(sel, model, layout){
  var fmt = hv.fmt.usd, fmtN = hv.fmt.n
  var dispatch = d3.dispatch('pick', 'focus', 'clear', 'more', 'openyear')
  var chartEl = sel.node()
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  // named in every view and year where they have a dot; the per-employee leaders are named by rank
  var REF = ['c:walmart', 'c:apple', 'c:exxonmobil', 'c:nvidia', 'c:janestreet', 'c:anthropic']
  var THREADS = ['c:walmart', 'c:exxonmobil', 'c:apple', 'c:nvidia']
  var AX = {rev: {lo: 2e4, hi: 2e8}, prof: {lo: 1e3, hi: 1e8}, value: {lo: 2e4, hi: 1e9}}
  var LAST = model.LAST

  var canvas = sel.append('canvas').attr('class', 'years-canvas')
  var svg = sel.append('svg').attr('class', 'main')
  var defs = svg.append('defs')
  ;[['hv3-arrow', '#1d3557'], ['hv3-arrow-m', '#6f777f'], ['hv3-arrow-f', '#e4572e']].forEach(function(a){
    defs.append('marker').attr('id', a[0]).attr('viewBox', '0 0 8 8').attr('refX', 7.5).attr('refY', 4)
      .attr('markerWidth', 6).attr('markerHeight', 6).attr('orient', 'auto')
      .append('path').attr('d', 'M0,0.6 L8,4 L0,7.4 z').attr('fill', a[1])
  })

  var root = svg.append('g')
  var gPanel = root.append('g').attr('class', 'panels')
  var gIqr = root.append('g').attr('class', 'iqrs')
  var gGrid = root.append('g').attr('class', 'grid')
  var gGhost = root.append('g').attr('class', 'ghosts')
  var gMed = root.append('g').attr('class', 'meds')
  var gNotes = root.append('g').attr('class', 'notes')
  var gGuides = root.append('g').attr('class', 'guides')
  var gThreads = root.append('g').attr('class', 'threads')
  var gArrows = root.append('g').attr('class', 'arrows')
  var gDots = root.append('g').attr('class', 'dots')
  var gRing = root.append('g').attr('class', 'rings')
  var gLabels = root.append('g').attr('class', 'labels')
  var gRank = root.append('g').attr('class', 'ranktext')
  var gYears = root.append('g').attr('class', 'yearlabels')
  var gAxisB = root.append('g').attr('class', 'axis axis-bottom')
  var ring = gRing.append('circle').attr('class', 'ring').style('opacity', 0)
  var namesL = sel.append('div').attr('class', 'names')

  var ctx = document.createElement('canvas').getContext('2d')
  var FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif"
  function textW(s, size, weight){
    ctx.font = (weight || 400) + ' ' + size + 'px ' + FONT
    return ctx.measureText(s).width
  }

  var D = {}, xCache = {}, cur = null, labelTimer = null, hoverD = null, tipD = null

  function resize(){
    var W = Math.round(chartEl.getBoundingClientRect().width)
    var mobile = W < 640
    D = {
      W: W, mobile: mobile, key: 'w' + W, touch: D.touch,
      left: mobile ? 0 : 228, right: mobile ? 1 : 4,
      // a bigger dot on wide screens: the one swarm fills the height it is given instead of a 270px strip
      r: mobile ? 2.05 : W >= 1100 ? 3.6 : 3.1, pad: mobile ? .45 : W >= 1100 ? .9 : .75, fs: 11,
      top: mobile ? 6 : 8, nameH: mobile ? 26 : 0, bandMin: mobile ? 24 : 44, pickMin: mobile ? 36 : 46, bandPad: mobile ? 8 : 10,
      gap: mobile ? 4 : 6, emptyH: mobile ? 0 : 20, blockGap: mobile ? 34 : 44,
      yearPx: mobile ? 13 : 15, stripH: mobile ? 9 : 10, breakH: mobile ? 34 : 40,
    }
    D.x0 = D.left + (mobile ? 1 : 14)
    D.x1 = W - D.right
    D.x = xScale
    xCache = {}
    svg.attr('width', W)
  }

  // ---- x: log dollars per employee, and the side bins ----------------------------------------------------------------
  function xScale(metric){
    if (xCache[metric]) return xCache[metric]
    var c = AX[metric], need = model.binsNeeded(metric, c.lo, c.hi), mob = D.mobile
    var BW = {loss: mob ? 32 : 52, under: mob ? 12 : 16, over: mob ? 14 : 20, gross: mob ? 30 : 46}
    var sep = mob ? 7 : 12, x = D.x0, right = D.x1, bins = {}
    if (need.loss){ bins.loss = {x0: x, x1: x + BW.loss}; x += BW.loss + sep }
    if (need.under){ bins.under = {x0: x, x1: x + BW.under}; x += BW.under + sep }
    if (need.gross){ bins.gross = {x0: right - BW.gross, x1: right}; right -= BW.gross + sep }
    if (need.over){ bins.over = {x0: right - BW.over, x1: right}; right -= BW.over + sep }
    var s = d3.scaleLog().domain([c.lo, c.hi]).range([x, right]).clamp(true)
    var f = function(v){ return v > 0 ? s(v) : x }
    f.slot = function(d){
      if (d.gross) return bins.gross ? 'gross' : null
      if (!(d.v > 0)) return bins.loss ? 'loss' : bins.under ? 'under' : null
      if (d.v < c.lo) return bins.under ? 'under' : null
      if (d.v > c.hi) return bins.over ? 'over' : null
      return null
    }
    f.px = function(d){ var b = f.slot(d); return b ? (bins[b].x0 + bins[b].x1)/2 : f(d.v) }
    f.bins = bins
    f.main = [x, right]
    f.lo = c.lo
    f.hi = c.hi
    f.metric = metric
    f.ticks = d3.range(3, 10).map(function(e){ return Math.pow(10, e) }).filter(function(v){ return v >= c.lo && v <= c.hi })
    f.labelled = function(v){ return !((v == c.lo && bins.under) || (v == c.hi && bins.over)) }
    f.minor = d3.range(3, 9).map(function(e){ return 3*Math.pow(10, e) }).filter(function(v){ return v > c.lo && v < c.hi })
    return (xCache[metric] = f)
  }
  function tickFmt(v){
    var a = Math.abs(v), s = v < 0 ? '−$' : '$'
    return s + (a >= 1e9 ? a/1e9 + 'B' : a >= 1e6 ? a/1e6 + 'M' : a >= 1e3 ? a/1e3 + 'k' : a)
  }
  function binLabel(X, b){
    return b == 'loss' ? 'lost money' : b == 'gross' ? 'gross sales' : b == 'under' ? '< ' + tickFmt(X.lo) : '> ' + tickFmt(X.hi)
  }
  function binShort(X, b){
    return b == 'loss' ? 'loss' : b == 'gross' ? 'gross' : b == 'under' ? '<' + tickFmt(X.lo) : '>' + tickFmt(X.hi)
  }
  function money(v){ return v < 0 ? '−' + fmt(-v).replace('−', '') : fmt(v) }
  function est(d, s){ return !d.est ? s : d.v < 0 ? s + ' est.' : '~' + s }
  function times(m){
    if (m >= .9 && m <= 1.1) return 'about the median'
    return (m >= 10 ? Math.round(m) : m >= 1 ? +m.toFixed(1) : +m.toPrecision(2)) + '× the median'
  }

  // ---- 'all': one swarm ----------------------------------------------------------------------------------------------
  function shown(year, st){
    return model.dots(year, st.metric).filter(function(d){ return d.emp >= st.staff })
  }
  function allFrame(st){
    var X = xScale(st.metric), lay = layout.get(st.metric, st.staff, D), Y = lay.year(st.year).all
    var half = lay.allHalf, sq = Y.ext > half ? half/Y.ext : 1
    var top = D.top + (D.mobile ? 44 : 40), cy = top + 8 + half
    var vis = []
    shown(st.year, st).forEach(function(d){
      var p = Y.pos[d.rid]
      if (!p) return
      d.hidden = false
      d.rrNext = null
      d.g = null
      d.gx = p.x
      d.gy = cy + p.y*sq
      d.rad = radius(d)
      vis.push(d)
    })
    var stats = model.stats(st.year, st.metric, st.staff)
    return {view: 'all', dots: vis, x: X, year: st.year, metric: st.metric, stats: stats, st: Object.assign({}, st),
      top: top, cy: cy, half: half, y0: top, y1: cy + half + 8, H: cy + half + 8 + (D.mobile ? 40 : 28)}
  }
  function radius(d){ return d.kind == 'rr' ? D.r + .9 : D.r }

  // ---- 'rows': a swarm per row ---------------------------------------------------------------------------------------
  function rowsFrame(st){
    var metric = st.metric, year = st.year, X = xScale(metric)
    var lay = layout.get(metric, st.staff, D), Y = lay.year(year).rows
    var stats = model.stats(year, metric, st.staff), spans = model.rowSpan(metric)
    var by = {}
    shown(year, st).forEach(function(d){ d.hidden = false; d.rrNext = null; (by[d.bm] = by[d.bm] || []).push(d) })
    var y = D.top + (D.mobile ? 18 : 22), groups = [], blockY = null
    model.order(metric, st.staff).forEach(function(rd){
      if (rd.pick && blockY == null){ y += D.blockGap - D.gap; blockY = y; y += D.mobile ? 4 : 2 }
      var list = by[rd.id] || [], s = stats.rows[rd.id], ids = {}
      list.forEach(function(d){ if (d.kind == 'fy') ids[d.id] = 1 })
      var g = {id: rd.id, name: rd.name, pick: !!rd.pick, dots: list, stats: s, count: d3.keys(ids).length,
        medOk: !!(s && !rd.pick && s.n >= MIN_MEDIAN), empty: !list.length}
      g.nameY = y
      y += D.nameH
      g.y0 = y
      g.open = !g.empty && isRanked(st, rd)
      if (g.empty){
        var sp = spans[rd.id]
        g.note = !rd.pick && year < 1994 ? 'not on the Fortune 500 industrial list before 1994'
          : sp && sp[0] > year ? 'figures from ' + sp[0]
          : sp && sp[1] < year ? 'figures to ' + sp[1]
          : st.staff ? 'none with ' + fmtN(st.staff) + '+ staff' : 'no figures for ' + year
        g.h = D.emptyH
      } else if (g.open){
        rankGeom(g, st, X)
      } else {
        var ext = Y.ext[rd.id] || 0
        var half = rd.pick ? ext + 2 : Math.max(lay.rowHalf[rd.id] || 0, 6)
        g.h = Math.max(rd.pick ? D.pickMin : D.bandMin, Math.ceil(2*half + D.bandPad))
        g.squeeze = !rd.pick && ext > half ? half/ext : 1
      }
      g.cy = g.y0 + g.h/2
      y += g.h + D.gap
      groups.push(g)
    })
    var vis = []
    groups.forEach(function(g){
      g.dots.forEach(function(d){
        d.g = g
        d.rad = radius(d)
        if (g.ranked){
          if (d.hidden) return
        } else {
          var p = Y.pos[d.rid]
          d.gx = p ? p.x : X.px(d)
          d.gy = g.cy + (p ? p.y*g.squeeze : 0)
        }
        vis.push(d)
      })
    })
    return {view: 'rows', groups: groups, dots: vis, H: y - D.gap + 4, x: X, year: year, metric: metric, blockY: blockY,
      stats: stats, st: Object.assign({}, st)}
  }
  function isRanked(st, rd){
    return !!(st.ranked && st.ranked[rd.id])
  }
  function rankGeom(g, st, X){
    var list = g.dots.filter(function(d){ return !(d.kind == 'rr' && d.from) })
    var net = list.filter(function(d){ return !d.gross }).sort(function(a, b){ return b.v - a.v })
    var gross = list.filter(function(d){ return d.gross }).sort(function(a, b){ return b.v - a.v })
    var full = net.concat(gross)
    var exp = st.expanded && st.expanded[g.id]
    var cap = exp || full.length <= 15 ? full.length : 12
    var fi = -1
    full.forEach(function(d, i){ if (st.find && d.id == st.find) fi = i })
    var extra = fi >= cap ? full[fi] : null
    var lineH = D.mobile ? 20 : 15, head = D.mobile ? 4 : 16
    g.lineH = lineH
    g.ranked = full.slice(0, cap)
    g.more = full.length - cap - (extra ? 1 : 0)
    g.dots.forEach(function(d){ d.hidden = true; d.rrNext = null; d.rank = null; d.past = null; d.after = false })
    var at = {}, idx = model.index(), back = st.year - 10, yy = g.y0 + head
    g.grossAt = null
    g.ranked.forEach(function(d, i){
      if (d.gross && net.length && g.grossAt == null){ g.grossAt = yy + lineH*.5; yy += lineH }
      place1(d, d.gross ? null : i + 1)
    })
    if (extra){
      g.gapAt = yy + lineH*.3
      yy += lineH*.6
      g.ranked.push(extra)
      place1(extra, extra.gross ? null : fi + 1)
    }
    function place1(d, rank){
      d.hidden = false
      d.gx = X.px(d)
      d.gy = yy + lineH/2
      d.rank = rank
      at[d.rid] = d
      // ten years earlier, for a dumbbell
      var c = idx[d.id], p = c && c.series[d.metric].filter(function(q){ return q.year == back })[0]
      d.past = p && d.kind == 'fy' && !d.carried && !X.slot(p.d) && !X.slot(d) ? {year: back, v: p.v, x: X(p.v)} : null
      yy += lineH
    }
    g.h = yy - g.y0 + (g.more > 0 ? 20 : 6)
    g.dots.forEach(function(d){
      if (d.kind == 'rr' && d.from && at[d.from]){ d.hidden = false; d.gx = X.px(d); d.gy = at[d.from].gy; at[d.from].rrNext = d }
    })
  }

  // ---- 'years': every slider year -----------------------------------------------------------------------------------
  function yearsFrame(st){
    var metric = st.metric, X = xScale(metric), all = model.years(metric), years = all
    if (st.group){
      var sp = model.rowSpan(metric)[st.group]
      if (sp) years = all.filter(function(y){ return y >= sp[0] && y <= sp[1] })
    }
    var modern = years.filter(function(y){ return y >= 1994 }).reverse()
    var old = years.filter(function(y){ return y < 1994 }).reverse()
    var yp = D.yearPx
    if (years.length < 16) yp = Math.min(34, Math.max(yp, Math.floor(280/Math.max(1, years.length))))
    var top = D.top + 34, ys = {}, yy = top, breakY = null, gapY = null
    modern.forEach(function(y){ ys[y] = yy + yp/2; yy += yp })
    if (old.length){
      if (modern.length){ breakY = yy + D.breakH/2; yy += D.breakH }
      old.forEach(function(y, i){
        if (i && old[i - 1] - y > 5){ gapY = yy + 6; yy += 12 }
        ys[y] = yy + yp/2
        yy += yp
      })
    }
    var idx = {}
    all.forEach(function(y, i){ idx[y] = i })
    var strips = years.map(function(y){
      var ds = model.dots(y, metric).filter(function(d){ return d.emp >= st.staff })
      return {year: y, cy: ys[y], dots: ds.filter(function(d){ return d.kind == 'fy' && !d.carried }),
        rr: ds.filter(function(d){ return d.kind == 'rr' }), stats: model.stats(y, metric, st.staff)}
    })
    var F = {view: 'years', strips: strips, ys: ys, yp: yp, H: yy + 8, x: X, metric: metric, years: years, all: all,
      yearIdx: idx, breakY: breakY, gapY: gapY, modern: modern, old: old, top: top, year: st.year, st: Object.assign({}, st)}
    // the slider year's dots sit on its strip; dots in a bin spread across it
    var vis = []
    var s0 = strips.filter(function(s){ return s.year == st.year })[0]
    if (s0){
      var binned = {}
      s0.dots.concat(s0.rr).forEach(function(d){
        d.hidden = false
        d.g = null
        d.rad = 1.9
        var b = X.slot(d)
        if (b) (binned[b] = binned[b] || []).push(d)
        else d.gx = X(d.v)
        d.gy = s0.cy
        vis.push(d)
      })
      d3.keys(binned).forEach(function(b){
        var l = binned[b], bin = X.bins[b]
        l.forEach(function(d, i){ d.gx = bin.x0 + 3 + (bin.x1 - bin.x0 - 6)*(l.length > 1 ? i/(l.length - 1) : .5) })
      })
    }
    F.dots = vis
    // the top company of each year, by the metric
    strips.forEach(function(s){
      var top1 = null
      s.dots.forEach(function(d){ if (!d.gross && !d.fund && !d.book && (!top1 || d.v > top1.v)) top1 = d })
      s.leader = top1
    })
    return F
  }

  // ---- render -------------------------------------------------------------------------------------------------------
  var armed = true, lastMouse = null
  function render(st, opts){
    opts = opts || {}
    var prev = cur
    var F = st.view == 'years' ? yearsFrame(st) : st.view == 'rows' ? rowsFrame(st) : allFrame(st)
    cur = F
    var viewChange = !!prev && prev.view != F.view
    var dur = opts.instant ? 0 : viewChange ? 900 : opts.dur != null ? opts.dur : 450
    var ease = opts.linear ? d3.easeLinear : d3.easeCubicInOut
    var room = D.mobile ? 26 : 30
    var Hs = viewChange && dur ? Math.max(prev.H, F.H) : F.H
    svg.attr('height', Hs + room)
    if (Hs != F.H) d3.timeout(function(){ if (cur == F) svg.attr('height', F.H + room) }, dur + 30)
    sel.classed('view-years', F.view == 'years').classed('view-rows', F.view == 'rows').classed('view-all', F.view == 'all')
    sel.classed('found-on', !!st.find).classed('group-on', !!st.group)

    drawPanels(F, dur, ease)
    drawGrid(F, dur)
    drawMedians(F, dur, ease)
    drawGhosts(F, dur, ease)
    drawNotes(F, dur)
    drawNames(F, dur)
    drawRank(F, dur)
    drawDots(F, dur, ease, viewChange, opts)
    drawArrows(F, viewChange ? 0 : dur, ease)
    if (viewChange && dur){
      gArrows.interrupt().style('opacity', 0).transition().delay(dur).duration(200).style('opacity', 1)
    } else gArrows.interrupt().style('opacity', 1)
    drawYears(F, viewChange ? dur : 0)
    drawAxisBottom(F)

    // labels: they glide with their dots while playing; otherwise they wait for the dots to land
    if (labelTimer) labelTimer.stop()
    labelTimer = null
    if (st.playing && dur && !viewChange){
      drawLabels(F, {dur: dur, ease: ease})
      gLabels.interrupt().style('opacity', 1)
    } else if (dur){
      gLabels.interrupt().transition().duration(Math.min(120, dur/3)).style('opacity', 0)
      labelTimer = d3.timeout(function(){
        if (cur != F) return
        drawLabels(F)
        gLabels.interrupt().transition().duration(180).style('opacity', 1)
      }, opts.quick ? Math.max(dur, 260) : dur)
    } else {
      drawLabels(F)
      gLabels.interrupt().style('opacity', 1)
    }
    buildFinder(F)
    if (dur || viewChange) armed = false
    if (!opts.keepTip) hideTip()
    else if (tipD && F.dots.indexOf(tipD) > -1) ring.attr('cx', tipD.gx).attr('cy', tipD.gy)
    return F
  }

  // ---- panels: the grey bands, their bins, and block headers -------------------------------------------------------
  function spansOf(X){
    // the main axis panel and one panel per bin, in px
    var out = [{k: 'main', x0: X.main[0] - (D.mobile ? 3 : 6), x1: X.main[1] + (D.mobile ? 3 : 6)}]
    d3.keys(X.bins).forEach(function(b){ out.push({k: b, x0: X.bins[b].x0 - 2, x1: X.bins[b].x1 + 2}) })
    return out
  }
  function binsUsed(dots, X){
    var o = {}
    dots.forEach(function(d){ if (!d.hidden){ var b = X.slot(d); if (b) o[b] = (o[b] || 0) + (d.kind == 'fy' ? 1 : 0) } })
    return o
  }
  function drawPanels(F, dur, ease){
    var X = F.x, spans = spansOf(X), data = []
    if (F.view == 'all'){
      var used = binsUsed(F.dots, X)
      spans.forEach(function(s){
        if (s.k != 'main' && used[s.k] == null) return
        data.push({k: 'all:' + s.k, x0: s.x0, x1: s.x1, y0: F.y0, y1: F.y1, bin: s.k != 'main'})
      })
    }
    if (F.view == 'rows') F.groups.forEach(function(g){
      if (g.empty && D.mobile) return
      var used = binsUsed(g.dots, X)
      spans.forEach(function(s){
        if (s.k != 'main' && (g.empty || used[s.k] == null)) return
        data.push({k: g.id + ':' + s.k, x0: s.x0, x1: s.x1, y0: g.y0, y1: g.y0 + g.h, bin: s.k != 'main', empty: g.empty, open: g.open})
      })
    })
    var p = gPanel.selectAll('rect.band').data(data, function(d){ return d.k })
    p.exit().interrupt().transition().duration(dur ? Math.min(dur/2, 300) : 0).style('opacity', 0).remove()
    p.enter().append('rect').attr('class', 'band')
      .attr('x', function(d){ return d.x0 }).attr('width', function(d){ return d.x1 - d.x0 })
      .attr('y', function(d){ return d.y0 }).attr('height', function(d){ return d.y1 - d.y0 })
      .style('opacity', 0)
      .merge(p)
      .classed('bin', function(d){ return d.bin }).classed('empty', function(d){ return d.empty })
      .interrupt().transition().duration(dur).ease(ease)
      .attr('x', function(d){ return d.x0 }).attr('width', function(d){ return d.x1 - d.x0 })
      .attr('y', function(d){ return d.y0 }).attr('height', function(d){ return d.y1 - d.y0 })
      .style('opacity', 1)

    // bin headers: what the bin holds and how many, over the bin
    var bh = []
    if (F.view == 'all'){
      var cnt = binsUsed(F.dots, X)
      d3.keys(cnt).forEach(function(b){
        bh.push({k: 'all:' + b, b: b, x: (X.bins[b].x0 + X.bins[b].x1)/2, y: F.y0 - 5, t: cnt[b] ? cnt[b] + '' : '', sub: binLabel(X, b)})
      })
    }
    if (F.view == 'rows') F.groups.forEach(function(g){
      if (g.empty || g.open) return
      var cnt = binsUsed(g.dots, X)
      d3.keys(cnt).forEach(function(b){
        if (cnt[b] < 2) return
        bh.push({k: g.id + ':' + b, b: b, x: (X.bins[b].x0 + X.bins[b].x1)/2, y: g.y0 + 10, t: cnt[b] + '', sub: '', small: true})
      })
    })
    var h = gNotes.selectAll('g.binhead').data(bh, function(d){ return d.k })
    h.exit().remove()
    var hE = h.enter().append('g').attr('class', 'binhead')
    hE.append('text').attr('class', 'sub')
    hE.append('text').attr('class', 'n')
    h = h.merge(hE)
    h.classed('small', function(d){ return !!d.small })
    h.select('.sub').attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y - 11 }).attr('text-anchor', 'middle')
      .text(function(d){ return d.small ? '' : D.mobile ? binShort(X, d.b) : d.sub })
    h.select('.n').attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y }).attr('text-anchor', 'middle')
      .text(function(d){ return d.t })

    // block headers in the rows view
    var heads = []
    if (F.view == 'rows'){
      heads.push({id: 'sp', y: D.top + (D.mobile ? 9 : 11), text: 'S&P 500 sectors · median and middle half'})
      if (F.blockY != null) heads.push({id: 'pick', y: F.blockY + (D.mobile ? 2 : 0), text: D.mobile ? 'Hand-picked, mostly outside the S&P 500' : 'Hand-picked groups, mostly outside the S&P 500'})
    }
    var hd = gNotes.selectAll('g.head').data(heads, function(d){ return d.id })
    hd.exit().remove()
    var hdE = hd.enter().append('g').attr('class', 'head')
    hdE.append('line')
    hdE.append('text')
    hd = hd.merge(hdE)
    hd.select('text').attr('x', 0).attr('y', function(d){ return d.y }).text(function(d){ return d.text })
    hd.select('line').attr('x1', 0).attr('x2', D.W).attr('y1', function(d){ return d.y - 14 }).attr('y2', function(d){ return d.y - 14 })
      .style('display', function(d){ return d.id == 'pick' ? null : 'none' })
  }

  // white grid lines at the decades (fainter at the 3s), only over the main panel
  function drawGrid(F){
    var X = F.x, segs = []
    var spans = F.view == 'all' ? [[F.y0, F.y1, 'all']] : F.view == 'rows' ? F.groups.filter(function(g){ return !g.empty }).map(function(g){ return [g.y0, g.y0 + g.h, g.id] }) : []
    var vals = X.ticks.map(function(v){ return {v: v, major: true} }).concat(X.minor.map(function(v){ return {v: v, major: false} }))
    spans.forEach(function(sp){ vals.forEach(function(t){ segs.push({v: t.v, major: t.major, y0: sp[0], y1: sp[1], k: sp[2] + ':' + t.v}) }) })
    var gl = gGrid.selectAll('line').data(segs, function(d){ return d.k })
    gl.exit().remove()
    gl.enter().append('line').merge(gl)
      .attr('class', function(d){ return d.major ? 'major' : 'minor' })
      .attr('x1', function(d){ return X(d.v) }).attr('x2', function(d){ return X(d.v) })
      .attr('y1', function(d){ return d.y0 }).attr('y2', function(d){ return d.y1 })
  }

  // ---- medians --------------------------------------------------------------------------------------------------------
  function drawMedians(F, dur, ease){
    var X = F.x, meds = [], iqrs = []
    if (F.view == 'all' && F.stats.all){
      meds.push({k: 'all', x: X(F.stats.all.med), y0: F.y0 - 2, y1: F.y1 + 2, v: F.stats.all.med, all: true})
    }
    if (F.view == 'rows') F.groups.forEach(function(g, i){
      if (!g.medOk || g.empty || (g.open && D.mobile)) return
      meds.push({k: g.id, x: X(g.stats.med), y0: g.y0 - 2, y1: g.y0 + g.h + 2, v: g.stats.med, g: g})
      if (g.stats.q1 > 0) iqrs.push({k: g.id, x0: X(g.stats.q1), x1: X(g.stats.q3), y0: g.y0, y1: g.y0 + g.h})
    })
    var firstRow = meds.filter(function(m){ return m.g })[0]
    var iq = gIqr.selectAll('rect.iqr').data(iqrs, function(d){ return d.k })
    iq.exit().interrupt().transition().duration(dur ? 200 : 0).style('opacity', 0).remove()
    iq.enter().append('rect').attr('class', 'iqr').style('opacity', 0)
      .attr('x', function(d){ return d.x0 }).attr('width', function(d){ return Math.max(1, d.x1 - d.x0) })
      .attr('y', function(d){ return d.y0 }).attr('height', function(d){ return d.y1 - d.y0 })
      .merge(iq)
      .interrupt().transition().duration(dur).ease(ease).style('opacity', 1)
      .attr('x', function(d){ return d.x0 }).attr('width', function(d){ return Math.max(1, d.x1 - d.x0) })
      .attr('y', function(d){ return d.y0 }).attr('height', function(d){ return d.y1 - d.y0 })

    var md = gMed.selectAll('g.med').data(meds, function(d){ return d.k })
    md.exit().interrupt().transition().duration(dur ? 200 : 0).style('opacity', 0).remove()
    var mE = md.enter().append('g').attr('class', 'med').style('opacity', 0)
    mE.append('line')
    mE.append('text').attr('class', 'mv')
    mE.append('text').attr('class', 'mk')
    mE.select('line').attr('x1', function(d){ return d.x }).attr('x2', function(d){ return d.x })
      .attr('y1', function(d){ return d.y0 }).attr('y2', function(d){ return d.y1 })
    md = md.merge(mE).classed('all', function(d){ return !!d.all })
    md.interrupt().transition().duration(dur).ease(ease).style('opacity', 1)
    md.select('line').interrupt().transition().duration(dur).ease(ease)
      .attr('x1', function(d){ return d.x }).attr('x2', function(d){ return d.x })
      .attr('y1', function(d){ return d.y0 }).attr('y2', function(d){ return d.y1 })
    // the value over the tick: big over the one swarm, small inside each row's band
    md.each(function(d){
      var t = d3.select(this).select('text.mv'), k = d3.select(this).select('text.mk')
      if (d.all){
        t.attr('x', d.x).attr('y', d.y0 - 6).attr('text-anchor', 'middle').text(money(d.v))
        k.attr('x', d.x).attr('y', d.y0 - 23).attr('text-anchor', 'middle').text('S&P 500 median')
      } else {
        var w = textW(money(d.v), 11, 700), right = d.x + 4 + w + 44 < D.x1 - 4
        t.attr('x', right ? d.x + 4 : d.x - 4).attr('y', d.y0 + 11).attr('text-anchor', right ? 'start' : 'end')
          .text(D.mobile ? '' : money(d.v))
        k.attr('x', right ? d.x + 8 + w : d.x - 8 - w).attr('y', d.y0 + 11).attr('text-anchor', right ? 'start' : 'end')
          .text(d == firstRow && !D.mobile ? 'median' : '')
      }
    })
    // 'middle half' once, inside the first row's bar
    var first = iqrs[0], iqPos = null
    if (first && firstRow && !D.mobile && first.k == firstRow.k){
      var w = textW('middle half', 10, 400)
      if (firstRow.x - first.x0 > w + 10) iqPos = {x: first.x0 + 3, a: 'start', y: first.y1 - 4}
      else if (first.x1 - firstRow.x > w + 50) iqPos = {x: first.x1 - 3, a: 'end', y: first.y1 - 4}
    }
    var iqk = gMed.selectAll('text.iqr-key').data(iqPos ? [iqPos] : [])
    iqk.exit().remove()
    iqk.enter().append('text').attr('class', 'iqr-key').merge(iqk)
      .attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y }).attr('text-anchor', function(d){ return d.a })
      .text('middle half')
  }

  // the latest year's medians as hollow ticks while another year is on screen
  function drawGhosts(F, dur, ease){
    var X = F.x, data = []
    if (F.year != LAST && (F.view == 'all' || F.view == 'rows')){
      var s = model.stats(LAST, F.metric, F.st.staff)
      if (F.view == 'all' && s.all) data.push({k: 'all', x: X(s.all.med), y0: F.y0, y1: F.y1, v: s.all.med, label: true})
      if (F.view == 'rows'){
        var n = 0
        F.groups.forEach(function(g){
          var r = s.rows[g.id]
          if (g.empty || g.open || g.pick || !r || r.n < MIN_MEDIAN) return
          data.push({k: g.id, x: X(r.med), y0: g.y0, y1: g.y0 + g.h, v: r.med, label: !n++})
        })
      }
    }
    var gh = gGhost.selectAll('g.ghost').data(data, function(d){ return d.k })
    gh.exit().remove()
    var gE = gh.enter().append('g').attr('class', 'ghost')
    gE.append('rect')
    gE.append('text')
    gh = gh.merge(gE)
    gh.select('rect').attr('x', function(d){ return d.x - 1.5 }).attr('width', 3)
      .attr('y', function(d){ return d.y0 + 1 }).attr('height', function(d){ return d.y1 - d.y0 - 2 })
    gh.select('text').attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y1 - 4 }).attr('text-anchor', 'middle')
      .text(function(d){ return d.label ? LAST : '' })
  }

  // one-line notes for empty rows, and the bin counts of the 'all' view
  function drawNotes(F){
    var X = F.x, notes = []
    if (F.view == 'rows') F.groups.forEach(function(g){
      if (!g.empty || D.mobile) return
      notes.push({k: g.id, x: (X.main[0] + X.main[1])/2, y: g.y0 + g.h/2 + 4, t: g.note})
    })
    var e = gNotes.selectAll('text.empty-note').data(notes, function(d){ return d.k })
    e.exit().remove()
    e.enter().append('text').attr('class', 'empty-note').merge(e)
      .attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y }).attr('text-anchor', 'middle')
      .text(function(d){ return d.t })
  }

  // ---- left column: row names with a sparkline of the row's median, or the swarm's two groups --------------------------
  var sparkCache = {}
  function sparkScale(metric, staff){
    var k = metric + staff
    if (sparkCache[k]) return sparkCache[k]
    var years = model.years(metric), lo = Infinity, hi = 0, rows = {all: []}
    years.forEach(function(y){
      var s = model.stats(y, metric, staff)
      if (s.all && s.all.med > 0) rows.all.push({year: y, v: s.all.med})
      d3.keys(s.rows).forEach(function(id){
        var r = s.rows[id]
        if (r.n < MIN_MEDIAN) return
        ;(rows[id] = rows[id] || []).push({year: y, v: r.med})
        if (r.med > 0){ lo = Math.min(lo, r.med); hi = Math.max(hi, r.med) }
      })
    })
    return (sparkCache[k] = {rows: rows, lo: lo, hi: hi, y0: years[0], y1: years[years.length - 1]})
  }
  function sparkSvg(S, id, year, w, h){
    var pts = S.rows[id]
    if (!pts || pts.length < 2) return ''
    var x = d3.scaleLinear().domain([S.y0, S.y1]).range([1.5, w - 3])
    var y = d3.scaleLog().domain([S.lo, S.hi]).range([h - 2, 2])
    function paths(arr){
      var solid = '', dash = '', prev = null
      arr.forEach(function(p){
        if (!(p.v > 0)){ prev = null; return }
        var px = x(p.year).toFixed(1), py = y(Math.max(S.lo, Math.min(S.hi, p.v))).toFixed(1)
        if (prev){
          var seg = 'M' + prev[0] + ',' + prev[1] + 'L' + px + ',' + py
          if (p.year - prev[2] > 5) dash += seg; else solid += seg
        }
        prev = [px, py, p.year]
      })
      return {s: solid, d: dash}
    }
    var a = paths(S.rows.all), b = paths(pts)
    var c = pts.filter(function(p){ return p.year == year && p.v > 0 })[0]
    return '<svg class="spark" width="' + w + '" height="' + h + '" aria-hidden="true">'
      + '<path class="all" d="' + a.s + a.d + '"/>'
      + '<path class="d" d="' + b.d + '"/><path class="s" d="' + b.s + '"/>'
      + (c ? '<circle cx="' + x(c.year).toFixed(1) + '" cy="' + y(c.v).toFixed(1) + '" r="2.2"/>' : '') + '</svg>'
  }
  function drawNames(F, dur){
    var st = F.st
    var groups = F.view == 'rows' ? F.groups : []
    var S = F.view == 'rows' ? sparkScale(F.metric, st.staff) : null
    var n = namesL.selectAll('button.rowname').data(groups, function(g){ return g.id })
    n.exit().remove()
    var nE = n.enter().append('button').attr('class', 'rowname').attr('type', 'button')
    var l1 = nE.append('span').attr('class', 'l1')
    l1.append('span').attr('class', 'nm')
    l1.append('span').attr('class', 'ct')
    l1.append('span').attr('class', 'rk')
    nE.append('span').attr('class', 'sp')
    nE.append('span').attr('class', 'md')
    n = n.merge(nE)
      .classed('focus', function(g){ return g.open })
      .classed('empty', function(g){ return g.empty })
      .classed('grp', function(g){ return st.group == g.id })
      .attr('aria-expanded', function(g){ return g.open ? 'true' : 'false' })
      .attr('aria-label', function(g){
        return g.name + ', ' + (g.count || 0) + ' companies' + (g.medOk ? ', median ' + money(g.stats.med) : '')
          + (g.empty ? '' : g.open ? '; back to the swarm' : '; rank every company')
      })
      .on('click', function(g){ if (!g.empty) dispatch.call('focus', null, g.id) })
    n.style('transition', dur ? 'top ' + dur + 'ms, opacity ' + Math.min(dur, 300) + 'ms' : 'none')
    n.style('top', function(g){ return (D.mobile ? g.nameY : g.y0) + 'px' })
      .style('height', function(g){ return (D.mobile ? D.nameH : g.open ? 18 : Math.max(18, g.h)) + 'px' })
      .style('width', D.mobile ? D.W + 'px' : (D.left - 8) + 'px')
    n.select('.nm').text(function(g){ return g.name })
    n.select('.ct').text(function(g){ return g.empty ? (D.mobile ? g.note : '') : g.count })
    n.select('.rk').text(function(g){ return g.empty ? '' : g.open ? 'swarm' : 'rank' })
    n.select('.sp').html(function(g){
      if (g.pick || g.empty || !S) return ''
      return sparkSvg(S, g.id, F.year, D.mobile ? 70 : 140, D.mobile ? 18 : 24)
    }).style('display', function(g){ return !D.mobile && g.h < 40 ? 'none' : null })
    n.select('.md').text(function(g){ return D.mobile && g.medOk ? money(g.stats.med) : '' })

    // the swarm's two groups, by colour
    var side = []
    if (F.view == 'all'){
      var s = F.stats, words = [{k: 'm', t: fmtN(s.members) + ' S&P 500 companies'}, {k: 'o', t: fmtN(s.outside) + ' outside the S&P 500, hand-picked'}]
      if (D.mobile) side = [{k: 'both', html: '<b class="m">' + fmtN(s.members) + ' S&P 500</b> · <b class="o">' + fmtN(s.outside) + ' outside it, hand-picked</b>', top: F.y1 + 26}]
      else side = words.map(function(w, i){ return {k: w.k, html: '<b class="' + w.k + '">' + w.t + '</b>', top: F.cy - 18 + i*20} })
    }
    var sl = namesL.selectAll('div.side').data(side, function(d){ return d.k })
    sl.exit().remove()
    sl.enter().append('div').attr('class', 'side').merge(sl)
      .style('top', function(d){ return d.top + 'px' }).style('width', D.mobile ? D.W + 'px' : (D.left - 14) + 'px')
      .html(function(d){ return d.html })
  }

  // ---- dots and run-rate arrows ---------------------------------------------------------------------------------------
  function shapePath(d){
    var r = d.rad
    if (d.book){ var s = r*.95; return 'M' + -s + ',' + -s + 'h' + 2*s + 'v' + 2*s + 'h' + -2*s + 'z' }
    return 'M' + -r + ',0a' + r + ',' + r + ' 0 1,0 ' + 2*r + ',0a' + r + ',' + r + ' 0 1,0 ' + -2*r + ',0'
  }
  function dotClass(d, st){
    var c = 'dot ' + (d.member ? 'm' : 'o')
    if (d.gross || d.fund || d.book) c += ' hollow'
    if (d.rr) c += ' rr'
    if (st.find && d.id == st.find) c += ' found'
    if (st.group && cur && cur.view == 'all' && d.bm != st.group) c += ' dim'
    return c
  }
  function drawDots(F, dur, ease, viewChange, opts){
    var st = F.st
    var c = gDots.selectAll('path.dot').data(F.dots, function(d){ return d.rid })
    c.exit().interrupt().transition().duration(dur ? Math.min(dur, 250) : 0).style('opacity', 0).remove()
    var cE = c.enter().append('path')
      .each(function(d){ this.__x = d.gx; this.__y = d.gy })
      .attr('transform', function(d){ return 'translate(' + d.gx + ',' + d.gy + ')' })
      .style('opacity', 0)
    c = c.merge(cE).attr('class', function(d){ return dotClass(d, st) }).attr('d', shapePath)
    c.filter(function(d){ return st.find && d.id == st.find }).raise()
    var H = F.H || 1
    // a view change cascades down the page; ranked rows snap while playing
    var t = c.interrupt().transition()
    if (viewChange && dur){
      t.duration(dur*.7).ease(d3.easeCubicInOut).delay(function(d){ return Math.max(0, Math.min(1, d.gy/H))*dur*.3 })
    } else t.duration(function(d){ return st.playing && d.g && d.g.open ? 0 : dur }).ease(ease)
    t.style('opacity', 1)
      .tween('pos', function(d){
        var el = this, x0 = el.__x, y0 = el.__y, x1 = d.gx, y1 = d.gy
        if (x0 == null){ x0 = x1; y0 = y1 }
        return function(k){
          el.__x = x0 + (x1 - x0)*k
          el.__y = y0 + (y1 - y0)*k
          el.setAttribute('transform', 'translate(' + el.__x.toFixed(2) + ',' + el.__y.toFixed(2) + ')')
        }
      })
  }
  function drawArrows(F, dur, ease){
    var byRid = {}
    F.dots.forEach(function(d){ byRid[d.rid] = d })
    var arrows = F.view == 'years' ? [] : F.dots.filter(function(d){ return d.kind == 'rr' && d.from && byRid[d.from] })
    var a = gArrows.selectAll('line.arrow').data(arrows, function(d){ return d.rid })
    a.exit().remove()
    a.enter().append('line').attr('class', 'arrow').style('opacity', 0)
      .merge(a)
      .attr('marker-end', function(d){ return F.st.find == d.id ? 'url(#hv3-arrow-f)' : d.member ? 'url(#hv3-arrow-m)' : 'url(#hv3-arrow)' })
      .classed('found', function(d){ return F.st.find == d.id })
      .classed('m', function(d){ return d.member })
      .each(function(d){ d.af = byRid[d.from] })
      .interrupt().transition().duration(dur).ease(ease)
      .attr('x1', function(d){ return d.af.gx + (d.gx > d.af.gx ? 1 : -1)*(d.af.rad + 1.5) })
      .attr('x2', function(d){ return d.gx - (d.gx > d.af.gx ? 1 : -1)*(d.rad + 1.5) })
      .attr('y1', function(d){ return d.af.gy }).attr('y2', function(d){ return d.gy })
      .style('opacity', function(d){ return Math.abs(d.gx - d.af.gx) > d.rad + d.af.rad + 6 ? 1 : 0 })
  }

  // ---- ranked rows: names in the left column (desktop) or the plot's left edge (phones), one line per company -----------
  function rankName(d){ return d.name + (d.carried ? ' (' + d.carried + ')' : '') }
  function valText(d, short){
    var v = est(d, money(d.v))
    if (d.gross) v += ' gross'
    if (d.fund) v += ' ' + (d.ncShort || 'fund gains')
    if (d.book) v += ' book'
    if (d.rr) v += ' run-rate'
    if (d.rrNext) v += ' → ' + money(d.rrNext.v) + (short ? '' : ' run-rate')
    if (d.emp < 100 && !short) v += ' · ' + fmtN(d.emp) + ' staff'
    return v
  }
  function drawRank(F){
    var open = F.view == 'rows' ? F.groups.filter(function(g){ return g.open }) : []
    var rows = []
    open.forEach(function(g){ rows = rows.concat(g.ranked) })
    var X = F.x, st = F.st
    // text first: on phones it decides where the guides start
    var t = gRank.selectAll('g.rk').data(rows, function(d){ return d.rid })
    t.exit().remove()
    var tE = t.enter().append('g').attr('class', 'rk')
    tE.append('rect').attr('class', 'hit')
    tE.append('text').attr('class', 'nm')
    tE.append('text').attr('class', 'vl')
    tE.append('text').attr('class', 'tg')
    t = t.merge(tE).classed('found', function(d){ return st.find && d.id == st.find }).classed('gross', function(d){ return !!d.gross })
    t.select('rect.hit').attr('x', 0).attr('width', D.W).attr('y', function(d){ return d.gy - d.g.lineH/2 }).attr('height', function(d){ return d.g.lineH })
    t.on('mouseenter', function(d){ if (!D.touch) setHover(d) })
      .on('mouseleave', function(){ if (!D.touch) setHover(null) })
      .on('click', function(d){ d3.event.stopPropagation(); pickDot(d) })
    var nmOf = function(d){ return (d.rank ? d.rank + '. ' : '') + rankName(d) }
    if (!D.mobile){
      // name and value share the left column: the value drops its extras, then the name shortens, until both fit
      t.each(function(d){
        var room = D.left - 22 - 10, nm = nmOf(d), vl = valText(d)
        if (textW(nm, 11, 400) + textW(vl, 11, 400) > room) vl = valText(d, true)
        if (textW(nm, 11, 400) + textW(vl, 11, 400) > room){
          while (nm.length > 6 && textW(nm + '…', 11, 400) + textW(vl, 11, 400) > room) nm = nm.slice(0, -1)
          nm = nm.trim() + '…'
        }
        d.nmT = nm
        d.vlT = vl
      })
      t.select('.nm').attr('x', 12).attr('y', function(d){ return d.gy + 3.5 }).attr('text-anchor', 'start').text(function(d){ return d.nmT })
      t.select('.vl').attr('x', D.left - 10).attr('y', function(d){ return d.gy + 3.5 }).attr('text-anchor', 'end').text(function(d){ return d.vlT })
      t.select('.tg').text(function(d){ return d.tag || '' }).attr('y', function(d){ return d.gy + 3.5 })
        .attr('x', function(d){ var e = (d.rrNext || d).gx + (d.rrNext || d).rad + 5; return e + textW(d.tag || '', 10.5, 400) < D.x1 ? e : d.gx - d.rad - 5 })
        .attr('text-anchor', function(d){ var e = (d.rrNext || d).gx + (d.rrNext || d).rad + 5; return e + textW(d.tag || '', 10.5, 400) < D.x1 ? 'start' : 'end' })
      rows.forEach(function(d){ d.tx1 = D.x0 - 8 })
    } else {
      // one column at the plot's left edge; the value drops its extras when the line is long
      t.each(function(d){
        var nm = nmOf(d), s = nm + '  ' + valText(d)
        if (textW(s, 11, 400) > D.W - 8) s = nm + '  ' + valText(d, true)
        while (textW(s, 11, 400) > D.W - 8 && nm.length > 6){ nm = nm.slice(0, -2); s = nm + '…  ' + valText(d, true) }
        d.tx1 = D.x0 + textW(s, 11, 400) + 6
        d3.select(this).select('.nm').attr('x', D.x0 + 2).attr('y', d.gy + 4).attr('text-anchor', 'start').text(s)
        d3.select(this).select('.vl').text('')
        d3.select(this).select('.tg').text('')
      })
    }
    var gd = gGuides.selectAll('line.guide').data(rows.filter(function(d){ return d.gx - d.rad - 3 > d.tx1 }), function(d){ return d.rid })
    gd.exit().remove()
    gd.enter().append('line').attr('class', 'guide').merge(gd)
      .attr('x1', function(d){ return d.tx1 }).attr('x2', function(d){ return d.gx - d.rad - 2 })
      .attr('y1', function(d){ return d.gy }).attr('y2', function(d){ return d.gy })
    // ten years earlier: a grey tick joined to this year's dot
    var past = rows.filter(function(d){ return d.past && Math.abs(d.past.x - d.gx) > d.rad + 2 && d.past.x > d.tx1 + 4 })
    var pl = gGuides.selectAll('line.past').data(past, function(d){ return d.rid })
    pl.exit().remove()
    pl.enter().append('line').attr('class', 'past').merge(pl)
      .attr('x1', function(d){ return d.past.x }).attr('x2', function(d){ return d.gx + (d.past.x < d.gx ? -1 : 1)*(d.rad + 1) })
      .attr('y1', function(d){ return d.gy }).attr('y2', function(d){ return d.gy })
    var pk = gGuides.selectAll('line.pasttick').data(past, function(d){ return d.rid })
    pk.exit().remove()
    pk.enter().append('line').attr('class', 'pasttick').merge(pk)
      .attr('x1', function(d){ return d.past.x }).attr('x2', function(d){ return d.past.x })
      .attr('y1', function(d){ return d.gy - 4 }).attr('y2', function(d){ return d.gy + 4 })
    var firstPast = []
    open.forEach(function(g){ var f = g.ranked.filter(function(d){ return past.indexOf(d) > -1 })[0]; if (f) firstPast.push(f) })
    var pt = gGuides.selectAll('text.past').data(firstPast, function(d){ return d.rid })
    pt.exit().remove()
    pt.enter().append('text').attr('class', 'past').merge(pt)
      .attr('x', function(d){ return d.past.x }).attr('y', function(d){ return d.gy - 6 })
      .attr('text-anchor', 'middle').text(function(d){ return d.past.year })
    // a rule over the gross-sales lines, a gap before a found company far down the list
    var rules = []
    open.forEach(function(g){
      if (g.grossAt != null) rules.push({k: g.id + 'g', y: g.grossAt, t: 'gross sales, not ranked'})
      if (g.gapAt != null) rules.push({k: g.id + 'x', y: g.gapAt, t: '…'})
    })
    var ru = gRank.selectAll('g.rule').data(rules, function(d){ return d.k })
    ru.exit().remove()
    var ruE = ru.enter().append('g').attr('class', 'rule')
    ruE.append('line')
    ruE.append('text')
    ru = ru.merge(ruE)
    ru.select('line').attr('x1', D.mobile ? D.x0 : 12).attr('x2', D.mobile ? D.x0 + 60 : D.left - 128)
      .attr('y1', function(d){ return d.y }).attr('y2', function(d){ return d.y })
      .style('display', function(d){ return d.t == '…' ? 'none' : null })
    ru.select('text').attr('x', D.mobile ? D.x0 + 64 : D.left - 10).attr('y', function(d){ return d.y + 3.5 })
      .attr('text-anchor', D.mobile ? 'start' : 'end').text(function(d){ return d.t == '…' ? '' : d.t })
    var more = gRank.selectAll('text.more').data(open.filter(function(g){ return g.more > 0 }), function(g){ return g.id })
    more.exit().remove()
    more.enter().append('text').attr('class', 'more').merge(more)
      .attr('x', D.mobile ? D.x0 + 2 : 12).attr('y', function(g){ return g.y0 + g.h - 6 })
      .text(function(g){ return '… ' + g.more + ' more' })
      .on('click', function(g){ d3.event.stopPropagation(); dispatch.call('more', null, g.id) })
  }

  // ---- labels ---------------------------------------------------------------------------------------------------------
  function labelText(d, o){
    var v = est(d, money(d.v))
    if (d.gross) v += ' gross sales'
    if (d.fund) v += ' ' + (d.ncShort || 'fund gains')
    if (d.book) v += ' book equity'
    if (d.rr) v += ' run-rate'
    if (d.kind == 'rr' && d.date && d.date.slice(0, 4) > String(d.year)) v += ', ' + MONTHS[+d.date.slice(5, 7) - 1] + ' ' + d.date.slice(0, 4)
    if (d.carried) v += ' (' + d.carried + ')'
    if (d.tag) v += ' (' + d.tag + ')'
    // a later run-rate rides on the name's own label instead of a second one in the swarm
    if (o && o.rrD && o.rrD !== d) v += ' → ' + money(o.rrD.v) + ' run-rate'
    if (o && o.staff && d.kind != 'rr'){
      if (d.emp < 100) v += ' · ' + fmtN(d.emp) + ' staff'
      else if (d.emp >= 3e5) v += ' · ' + fmt(d.emp).replace('$', '') + ' staff'
    }
    var n = d.name
    if (n.length > 26) n = n.slice(0, 24).replace(/\s+\S*$/, '') + '…'
    return {n: n, v: ' ' + v}
  }

  function candidates(F){
    var st = F.st, C = [], seen = {}, X = F.x
    function add(d, pri, opt){
      if (!d || seen[d.rid] || d.hidden) return
      // ranked rows carry their names in the list; their run-rates still get labels
      if (d.g && d.g.open && d.kind != 'rr') return
      if (d.kind == 'rr' && d.g && d.g.open && D.mobile) return
      seen[d.rid] = 1
      var t = labelText(d, opt)
      if (d.kind == 'rr' && d.from) t.short = {n: '', v: t.v.trim()}
      C.push({d: d, pri: pri, t: t, force: opt && opt.force, cls: opt && opt.cls, lead: opt && opt.lead})
    }
    var byId = {}, rrBy = {}
    F.dots.forEach(function(d){ if (d.kind == 'fy' || !byId[d.id]) byId[d.id] = d })
    F.dots.forEach(function(d){ if (d.kind == 'rr') rrBy[d.id] = d })
    if (st.find){
      add(byId[st.find], 0, {force: true, cls: 'found', staff: true})
      if (rrBy[st.find] && rrBy[st.find] != byId[st.find]) add(rrBy[st.find], 0, {force: true, cls: 'found'})
    }
    // leaders by the metric itself: gross sales, fund gains and book equity are marked but not ranked
    var leaders = function(list){ return list.filter(function(d){ return d.kind == 'fy' && !d.gross && !d.fund && !d.book }).sort(function(a, b){ return b.v - a.v }) }
    if (F.view == 'all'){
      if (st.group){
        // a picked row: its companies are the only ones named
        var gd = F.dots.filter(function(d){ return d.bm == st.group }), gl = leaders(gd)
        gl.slice(0, D.mobile ? 4 : 6).forEach(function(d, i){ add(d, .5 + i*.02, {staff: true, lead: i + 1}) })
        add(gl[gl.length - 1], .7, {staff: true})
        gd.forEach(function(d){ if (REF.indexOf(d.id) > -1) add(d, .8, {staff: true}) })
        gd.filter(function(d){ return d.kind == 'rr' }).forEach(function(d){ add(d, .9) })
        return C
      }
      var L = leaders(F.dots)
      L.slice(0, D.mobile ? 5 : 8).forEach(function(d, i){ add(d, 1 + i*.02, {staff: true, lead: i + 1}) })
      REF.forEach(function(id){ add(byId[id], 1.4, {staff: true, rrD: rrBy[id]}); if (byId[id] && rrBy[id]) seen[rrBy[id].rid] = 1 })
      // the bottom of the range: the lowest S&P member on the axis
      var low = L.filter(function(d){ return d.member && !X.slot(d) && !d.fund })
      add(low[low.length - 1], 1.6, {staff: true})
      L.slice(D.mobile ? 4 : 8, 14).forEach(function(d, i){ add(d, 3 + i*.02, {staff: true}) })
    } else if (F.view == 'rows'){
      REF.forEach(function(id){ add(byId[id], 1, {staff: true}); add(rrBy[id], 1.05) })
      F.groups.forEach(function(g){
        if (g.empty) return
        var gl = leaders(g.dots.filter(function(d){ return !d.hidden }))
        add(gl[0], 1.2, {staff: true})
        if (g.pick){
          gl.slice(1, D.mobile ? 3 : 7).forEach(function(d, i){ add(d, 2 + i*.05, {staff: true}) })
          g.dots.filter(function(d){ return d.kind == 'rr' }).forEach(function(d){ add(d, 2.5) })
        } else {
          g.dots.filter(function(d){ return d.kind == 'rr' }).slice(0, 1).forEach(function(d){ add(d, 2.5) })
        }
      })
    }
    return C
  }

  function dotCost(qt, b, self){
    var cost = 0, pad = 18
    qt.visit(function(node, x0, y0, x1, y1){
      if (!node.length){
        do {
          var d = node.data
          if (d.rid != self){
            var cx = Math.max(b.x0, Math.min(d.gx, b.x1)), cy = Math.max(b.y0, Math.min(d.gy, b.y1))
            var dx = d.gx - cx, dy = d.gy - cy, rr = d.rad + .5
            if (dx*dx + dy*dy < rr*rr) cost += 1
          }
        } while ((node = node.next))
      }
      return x0 > b.x1 + pad || x1 < b.x0 - pad || y0 > b.y1 + pad || y1 < b.y0 - pad
    })
    return cost
  }
  function overlap(a, b){ return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1 }
  function boxOf(el, pad){
    var b = el.getBBox()
    return {x0: b.x - (pad || 1), x1: b.x + b.width + (pad || 1), y0: b.y, y1: b.y + b.height}
  }

  function place(C, F){
    C = C.map(function(c, i){ c.i = i; return c }).sort(function(a, b){ return a.pri - b.pri || a.i - b.i })
    var qt = d3.quadtree().x(function(d){ return d.gx }).y(function(d){ return d.gy }).addAll(F.dots)
    var hard = [], soft = []
    C.forEach(function(c){
      var d = c.d
      hard.push({x0: d.gx - d.rad, x1: d.gx + d.rad, y0: d.gy - d.rad, y1: d.gy + d.rad, rid: d.rid})
    })
    gMed.selectAll('g.med').each(function(m){
      if (m.all) soft.push({x0: m.x - 1.5, x1: m.x + 1.5, y0: m.y0, y1: m.y1})
      else soft.push({x0: m.x - 1.5, x1: m.x + 1.5, y0: m.y0, y1: m.y1})
      d3.select(this).selectAll('text').each(function(){ if (this.textContent) hard.push(boxOf(this)) })
    })
    gMed.selectAll('text.iqr-key').each(function(){ hard.push(boxOf(this)) })
    gNotes.selectAll('g.binhead text, g.head text').each(function(){ if (this.textContent) hard.push(boxOf(this)) })
    gGhost.selectAll('text').each(function(){ if (this.textContent) hard.push(boxOf(this)) })
    if (F.view == 'rows' && D.mobile) F.groups.forEach(function(g){ hard.push({x0: 0, x1: D.W, y0: g.nameY, y1: g.nameY + D.nameH - 2}) })
    gRank.selectAll('text').each(function(){ if (this.textContent) hard.push(boxOf(this)) })
    gGuides.selectAll('text').each(function(){ if (this.textContent) hard.push(boxOf(this)) })
    gArrows.selectAll('line.arrow').each(function(d){
      if (!d.af) return
      hard.push({x0: Math.min(d.af.gx, d.gx), x1: Math.max(d.af.gx, d.gx), y0: d.gy - 1.5, y1: d.gy + 1.5})
    })
    var out = [], fs = D.fs, X = F.x
    // the overview's leaders sit close together at the right end of one line, so they get callouts in two stairs,
    // above and below the line. Each label ends at its dot's leader; within a stair the dot furthest left is
    // nearest the line, so no leader crosses another label.
    if (F.view == 'all'){
      var leads = C.filter(function(c){ return c.lead })
      var sides = [[], []]
      leads.sort(function(a, b){ return a.lead - b.lead }).forEach(function(c, i){ sides[i % 2].push(c) })
      sides.forEach(function(list, si){
        var sign = si ? 1 : -1, h = fs + 2, step = D.mobile ? 2*h + 3 : h + 3
        list.sort(function(a, b){ return a.d.gx - b.d.gx })
        var base = F.cy + sign*(F.half*.35 + 8)
        list.forEach(function(c, k){
          var d = c.d, wN = textW(c.t.n, fs, 600), wV = textW(c.t.v, fs, 400), two = D.mobile
          var w = two ? Math.max(wN, wV - 3) : wN + wV, hh = two ? 2*h - 1 : h
          var ly = base + sign*k*step
          var y0 = sign < 0 ? ly - hh : ly
          var right = d.gx - w - 2 < X.main[0] + 40
          var x0 = right ? d.gx - 2 : d.gx + 2 - w
          var b = {x0: x0 - 1, x1: x0 + w + 1, y0: y0, y1: y0 + hh}
          var lb = {x0: d.gx - .5, x1: d.gx + .5, y0: Math.min(d.gy, sign < 0 ? b.y1 : b.y0), y1: Math.max(d.gy, sign < 0 ? b.y1 : b.y0)}
          c.done = true
          hard.push(b, lb)
          out.push({rid: d.rid, d: d, x: right ? x0 : x0 + w, y: y0 - 1 + h*.8, anchor: right ? 'start' : 'end', t: c.t, cls: c.cls,
            line: {x1: d.gx, y1: d.gy + sign*(d.rad + 1), x2: d.gx, y2: sign < 0 ? b.y1 : b.y0}, two: two, h: h})
        })
      })
    }
    var placed = {}
    out.forEach(function(o){ placed[o.rid] = 1 })
    C.forEach(function(c){
      if (c.done) return
      if (c.t.short && placed[c.d.from]) c.t = c.t.short
      var d = c.d, r = d.rad, h = fs + 2
      var wN = textW(c.t.n, fs, 600), wV = textW(c.t.v, fs, 400), w1 = wN + wV
      // one line: right, left, above, below, then with a short leader; phones may stack the value under the name
      var shapes = [{w: w1, h: h, two: false}]
      if (D.mobile) shapes.push({w: Math.max(wN, wV - 3), h: 2*h - 1, two: true})
      var opts = [
        [r + 3, 0, 'start', 'mid'], [-r - 3, 0, 'end', 'mid'],
        [0, -r - 2, 'middle', 'above'], [0, r + 2, 'middle', 'below'],
        [-2, -r - 2, 'start', 'above'], [2, -r - 2, 'end', 'above'], [-2, r + 2, 'start', 'below'], [2, r + 2, 'end', 'below'],
        [0, -r - 9, 'middle', 'above', 'v'], [0, r + 9, 'middle', 'below', 'v'],
        [-2, -r - 9, 'start', 'above', 'v'], [2, -r - 9, 'end', 'above', 'v'],
        [-2, r + 9, 'start', 'below', 'v'], [2, r + 9, 'end', 'below', 'v'],
        [r + 12, 0, 'start', 'mid', 'h'], [-r - 12, 0, 'end', 'mid', 'h'],
        [0, -r - 18, 'middle', 'above', 'v'], [0, r + 18, 'middle', 'below', 'v'],
        [-2, -r - 18, 'start', 'above', 'v'], [2, -r - 18, 'end', 'above', 'v'],
        [-2, r + 18, 'start', 'below', 'v'], [2, r + 18, 'end', 'below', 'v'],
        [r + 26, 0, 'start', 'mid', 'h'], [-r - 26, 0, 'end', 'mid', 'h'],
      ]
      if (F.view == 'all') [30, 43].forEach(function(dy){
        opts.push([0, -r - dy, 'middle', 'above', 'v'], [0, r + dy, 'middle', 'below', 'v'],
          [-2, -r - dy, 'start', 'above', 'v'], [2, -r - dy, 'end', 'above', 'v'],
          [-2, r + dy, 'start', 'below', 'v'], [2, r + dy, 'end', 'below', 'v'])
      })
      var best = null, bestCost = Infinity
      var lo = F.view == 'all' ? F.y0 - 30 : D.top + 14, hi = F.view == 'all' ? F.y1 + (D.mobile ? 22 : 26) : F.H + 4
      shapes.forEach(function(sh, si){
        for (var i = 0; i < opts.length; i++){
          var o = opts[i], tx = d.gx + o[0], ty = d.gy + o[1], w = sh.w
          var x0 = o[2] == 'start' ? tx : o[2] == 'end' ? tx - w : tx - w/2
          var y0 = o[3] == 'above' ? ty - sh.h : o[3] == 'below' ? ty : ty - sh.h/2
          var b = {x0: x0 - 1, x1: x0 + w + 1, y0: y0, y1: y0 + sh.h}
          if (b.x0 < Math.max(0, D.x0 - (D.mobile ? 3 : 10)) || b.x1 > D.W - 1 || b.y0 < lo || b.y1 > hi) continue
          if (d.g && !c.force && (b.y0 < d.g.y0 - 3 || b.y1 > d.g.y0 + d.g.h + 3)) continue
          var lb = null
          if (o[4] == 'v'){
            var ly0 = o[3] == 'above' ? d.gy - r - 1 : d.gy + r + 1, ly1 = o[3] == 'above' ? b.y1 : b.y0
            lb = {x0: d.gx - .5, x1: d.gx + .5, y0: Math.min(ly0, ly1), y1: Math.max(ly0, ly1)}
          } else if (o[4] == 'h'){
            var lx0 = o[2] == 'start' ? d.gx + r + 1 : b.x1, lx1 = o[2] == 'start' ? b.x0 : d.gx - r - 1
            lb = {x0: Math.min(lx0, lx1), x1: Math.max(lx0, lx1), y0: d.gy - .5, y1: d.gy + .5}
          }
          var hit = false
          for (var j = 0; j < hard.length && !hit; j++){
            var q = hard[j]
            if (q.rid == d.rid) continue
            if (overlap(b, q) || (lb && overlap(lb, q))) hit = true
          }
          if (hit) continue
          var cost = dotCost(qt, b, d.rid)*2.5 + i*.3 + (o[4] ? 1.2 : 0) + si*2.5 + (lb ? dotCost(qt, lb, d.rid)*1.5 : 0)
          soft.forEach(function(q){ if (overlap(b, q)) cost += 3 })
          if (d.g && (b.y0 < d.g.y0 - 1 || b.y1 > d.g.y0 + d.g.h + 1)) cost += 3
          if (cost < bestCost){ bestCost = cost; best = {o: o, b: b, lb: lb, two: sh.two} }
          if (cost < .4) break
        }
      })
      if (!best && c.force){
        var w = w1, right = d.gx + r + 4 + w < D.W
        var bx0 = right ? d.gx + r + 3 : d.gx - r - 3 - w
        best = {o: [0, 0, right ? 'start' : 'end', 'mid'], b: {x0: bx0, x1: bx0 + w, y0: d.gy - h/2, y1: d.gy + h/2}, lb: null, two: false}
      }
      if (!best) return
      placed[d.rid] = 1
      hard.push(best.b)
      if (best.lb) hard.push(best.lb)
      var lx = best.o[2] == 'start' ? best.b.x0 + 1 : best.o[2] == 'end' ? best.b.x1 - 1 : (best.b.x0 + best.b.x1)/2
      var line = null
      if (best.o[4] == 'v') line = {x1: d.gx, y1: best.o[3] == 'above' ? d.gy - r - 1 : d.gy + r + 1, x2: d.gx, y2: best.o[3] == 'above' ? best.b.y1 : best.b.y0}
      if (best.o[4] == 'h') line = {x1: best.o[2] == 'start' ? d.gx + r + 1 : d.gx - r - 1, y1: d.gy, x2: best.o[2] == 'start' ? best.b.x0 : best.b.x1, y2: d.gy}
      out.push({rid: d.rid, d: d, x: lx, y: best.b.y0 - 1 + h*.8, anchor: best.o[2], t: c.t, cls: c.cls, line: line, two: best.two, h: h})
    })
    return out
  }

  function drawLabels(F, move){
    var P = F.view == 'years' ? [] : place(candidates(F), F)
    var lbl = gLabels.selectAll('g.lbl').data(P, function(p){ return p.rid })
    lbl.exit().remove()
    var lE = lbl.enter().append('g').attr('class', 'lbl')
    lE.append('line')
    var t = lE.append('text')
    t.append('tspan').attr('class', 'n')
    t.append('tspan').attr('class', 'v')
    lbl = lbl.merge(lE).attr('class', function(p){ return 'lbl' + (p.cls ? ' ' + p.cls : '') + (p.d.member ? '' : ' o') })
    lbl.select('.n').text(function(p){ return p.t.n })
    lbl.select('.v').text(function(p){ return p.two ? p.t.v.trim() : p.t.v })
      .attr('dy', function(p){ return p.two ? p.h - 1 : null })
    if (move){
      // labels already on screen glide with their dots; new ones appear as the step ends
      lbl.select('line').style('display', 'none')
      lbl.select('text').attr('text-anchor', function(p){ return p.anchor })
        .interrupt().transition().duration(move.dur).ease(move.ease).attr('x', function(p){ return p.x }).attr('y', function(p){ return p.y })
      lbl.select('.v').interrupt().transition().duration(move.dur).ease(move.ease).attr('x', function(p){ return p.two ? p.x : null })
      lE.select('text').interrupt().attr('x', function(p){ return p.x }).attr('y', function(p){ return p.y })
      lE.select('.v').interrupt().attr('x', function(p){ return p.two ? p.x : null })
      lbl.interrupt().style('opacity', 1)
      lE.style('opacity', 0).transition().delay(move.dur*.8).duration(150).style('opacity', 1)
      return
    }
    lbl.style('opacity', 1)
    lbl.select('text').interrupt().attr('text-anchor', function(p){ return p.anchor }).attr('x', function(p){ return p.x }).attr('y', function(p){ return p.y })
    lbl.select('.v').interrupt().attr('x', function(p){ return p.two ? p.x : null })
    lbl.select('line').style('display', function(p){ return p.line ? null : 'none' })
      .attr('x1', function(p){ return p.line ? p.line.x1 : 0 }).attr('y1', function(p){ return p.line ? p.line.y1 : 0 })
      .attr('x2', function(p){ return p.line ? p.line.x2 : 0 }).attr('y2', function(p){ return p.line ? p.line.y2 : 0 })
  }

  // ---- years view -------------------------------------------------------------------------------------------------------
  function drawYears(F, fade){
    if (F.view != 'years'){
      canvas.style('opacity', 0)
      d3.timeout(function(){ if (cur && cur.view != 'years') canvas.style('display', 'none') }, 260)
      gThreads.selectAll('*').remove()
      gYears.selectAll('*').remove()
      return
    }
    drawCanvas(F)
    canvas.style('display', 'block')
    if (fade){
      canvas.style('transition', 'none').style('opacity', 0)
      canvas.node().getBoundingClientRect()
      canvas.style('transition', 'opacity 350ms ' + Math.round(fade*.55) + 'ms').style('opacity', 1)
    } else canvas.style('transition', 'none').style('opacity', 1)
    drawYearLabels(F)
    drawThreads(F)
    ;[gThreads, gYears].forEach(function(g){
      if (fade) g.interrupt().style('opacity', 0).transition().delay(fade*.55).duration(350).style('opacity', 1)
      else g.interrupt().style('opacity', 1)
    })
  }

  function drawCanvas(F){
    var X = F.x, dpr = window.devicePixelRatio || 1, W = D.W, H = F.H
    canvas.attr('width', Math.round(W*dpr)).attr('height', Math.round(H*dpr)).style('width', W + 'px').style('height', H + 'px')
    var c = canvas.node().getContext('2d')
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, W, H)
    var h = D.stripH, spans = spansOf(X)
    F.strips.forEach(function(s){
      c.fillStyle = s.year == F.year ? '#e2e5e7' : '#EAECED'
      spans.forEach(function(sp){ c.fillRect(sp.x0, s.cy - h/2, sp.x1 - sp.x0, h) })
    })
    c.strokeStyle = 'rgba(255,255,255,.95)'
    c.lineWidth = 1
    X.ticks.forEach(function(v){
      var px = Math.round(X(v)) + .5
      F.strips.forEach(function(s){ c.beginPath(); c.moveTo(px, s.cy - h/2); c.lineTo(px, s.cy + h/2); c.stroke() })
    })
    // the middle half as one band down each panel
    var panels = [F.modern, F.old]
    var ok = function(y){ var s = F.strips.filter(function(q){ return q.year == y })[0]; return s && s.stats.all && s.stats.all.n >= MIN_MEDIAN ? s : null }
    c.fillStyle = 'rgba(180,187,193,.55)'
    panels.forEach(function(ys){
      var ss = ys.map(ok).filter(Boolean)
      if (ss.length < 2) return
      c.beginPath()
      ss.forEach(function(s, i){ var px = X(Math.max(s.stats.all.q1, X.lo)); i ? c.lineTo(px, s.cy) : c.moveTo(px, s.cy) })
      ss.slice().reverse().forEach(function(s){ c.lineTo(X(Math.min(s.stats.all.q3, X.hi)), s.cy) })
      c.closePath()
      c.fill()
    })
    var fanEdges = function(){
      c.strokeStyle = 'rgba(70,78,86,.55)'
      c.lineWidth = .9
      panels.forEach(function(ys){
        var ss = ys.map(ok).filter(Boolean)
        if (ss.length < 2) return
        ;['q1', 'q3'].forEach(function(q){
          c.beginPath()
          ss.forEach(function(s, i){ var v = Math.max(X.lo, Math.min(X.hi, s.stats.all[q])), px = X(v); i ? c.lineTo(px, s.cy) : c.moveTo(px, s.cy) })
          c.stroke()
        })
      })
    }
    // a tick per company: members grey, the rest navy, on top. With a row picked, everything else fades.
    var grp = F.st.group, faded = function(d){ return grp && d.bm != grp }
    F.strips.forEach(function(s){
      s.dots.forEach(function(d){
        if (!d.member || X.slot(d)) return
        c.fillStyle = faded(d) ? 'rgba(95,103,112,.1)' : grp ? 'rgba(60,66,72,.75)' : 'rgba(95,103,112,.3)'
        c.fillRect(Math.round(X(d.v)*2)/2 - .5, s.cy - h/2 + 1, 1, h - 2)
      })
      s.dots.concat(s.rr).forEach(function(d){
        if (d.member || X.slot(d)) return
        c.fillStyle = faded(d) ? 'rgba(29,53,87,.14)' : d.fund || d.book ? 'rgba(29,53,87,.4)' : 'rgba(29,53,87,.85)'
        c.fillRect(Math.round(X(d.v)*2)/2 - .6, s.cy - h/2 + 1, 1.2, h - 2)
      })
    })
    fanEdges()
    // the S&P median joined down the page; dashed where the panels break. Grey while a row's own median is drawn.
    c.strokeStyle = F.st.group ? '#8f969c' : '#111'
    c.lineWidth = F.st.group ? 1.3 : 1.8
    var prev = null
    F.years.forEach(function(y){
      var s = ok(y)
      if (!s){ prev = null; return }
      var p = [X(s.stats.all.med), s.cy, y]
      if (prev){
        c.setLineDash((prev[2] < 1994) != (y < 1994) || y - prev[2] > 5 ? [2, 3] : [])
        c.beginPath(); c.moveTo(prev[0], prev[1]); c.lineTo(p[0], p[1]); c.stroke()
      }
      prev = p
    })
    c.setLineDash([])
  }

  function drawYearLabels(F){
    var X = F.x, st = F.st
    var yl = gYears.selectAll('g.yl').data(F.strips, function(s){ return s.year })
    yl.exit().remove()
    var ylE = yl.enter().append('g').attr('class', 'yl')
    ylE.append('rect').attr('class', 'hit')
    ylE.append('text').attr('class', 'yr')
    ylE.append('text').attr('class', 'n')
    ylE.append('text').attr('class', 'md')
    yl = yl.merge(ylE).classed('cur', function(s){ return s.year == F.year })
    var showYear = function(s){ return !D.mobile || s.year % 5 == 0 || s.year < 1994 || s.year == F.years[F.years.length - 1] || s.year == F.year }
    yl.select('rect.hit').attr('x', 0).attr('width', D.mobile ? 0 : D.left - 4).attr('y', function(s){ return s.cy - F.yp/2 }).attr('height', F.yp)
    yl.select('.yr').attr('x', D.mobile ? X.main[0] + 1 : 0).attr('y', function(s){ return s.cy + 3.5 })
      .text(function(s){ return showYear(s) ? s.year : '' })
      .classed('dec', function(s){ return s.year % 10 == 0 })
    yl.select('.n').attr('x', D.left - 74).attr('y', function(s){ return s.cy + 3.5 }).attr('text-anchor', 'end')
      .text(function(s){ return D.mobile ? '' : s.stats.members + s.stats.outside })
    yl.select('.md').attr('x', D.left - 12).attr('y', function(s){ return s.cy + 3.5 }).attr('text-anchor', 'end')
      .text(function(s){ return D.mobile || !s.stats.all ? '' : money(s.stats.all.med) })
    yl.on('click', function(s){ if (!D.mobile) dispatch.call('openyear', null, s.year) })
    var heads = D.mobile ? [] : [['companies', D.left - 74, 'end'], ['S&P median', D.left - 12, 'end']]
    if (!st.find && !st.group && !D.mobile) heads.push(['top company each year', X.main[1], 'end'])
    var hd = gYears.selectAll('text.colhead').data(heads, function(d){ return d[0] })
    hd.exit().remove()
    hd.enter().append('text').attr('class', 'colhead').merge(hd)
      .attr('x', function(d){ return d[1] }).attr('y', F.top - 8).attr('text-anchor', function(d){ return d[2] }).text(function(d){ return d[0] })
    // breaks: the panel of Fortune 500 industrials, and the years with no data
    var notes = []
    if (F.breakY != null) notes.push({k: 'b', y: F.breakY + 4, t: 'Fortune 500 industrials only, before 1994'})
    if (F.gapY != null) notes.push({k: 'g', y: F.gapY + 3, t: 'no data for 1985–1992'})
    var nt = gYears.selectAll('text.gap').data(notes, function(d){ return d.k })
    nt.exit().remove()
    nt.enter().append('text').attr('class', 'gap').merge(nt)
      .attr('x', (X.main[0] + X.main[1])/2).attr('y', function(d){ return d.y }).attr('text-anchor', 'middle').text(function(d){ return d.t })
    // bins: how many companies each year, as a number
    var bc = []
    F.strips.forEach(function(s){
      var cnt = {}
      s.dots.forEach(function(d){ var b = X.slot(d); if (b) cnt[b] = (cnt[b] || 0) + 1 })
      d3.keys(cnt).forEach(function(b){ bc.push({k: s.year + b, x: (X.bins[b].x0 + X.bins[b].x1)/2, y: s.cy + 3.5, t: cnt[b]}) })
    })
    var bt = gYears.selectAll('text.bincount').data(bc, function(d){ return d.k })
    bt.exit().remove()
    bt.enter().append('text').attr('class', 'bincount').merge(bt)
      .attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y }).attr('text-anchor', 'middle').text(function(d){ return d.t })
    var bh = d3.keys(X.bins).map(function(b){ return {k: b, x: (X.bins[b].x0 + X.bins[b].x1)/2, t: D.mobile ? binShort(X, b) : binLabel(X, b)} })
    var bhs = gYears.selectAll('text.binhead').data(bh, function(d){ return d.k })
    bhs.exit().remove()
    bhs.enter().append('text').attr('class', 'binhead').merge(bhs)
      .attr('x', function(d){ return d.x }).attr('y', F.top - 8).attr('text-anchor', 'middle').text(function(d){ return d.t })
  }

  // threads: one company's yearly positions joined down the page
  function threadSet(F){
    var st = F.st, idx = model.index(), out = [], metric = F.metric
    var ser = function(c, bm){
      return c.series[metric].filter(function(p){ return F.ys[p.year] != null && p.d.emp >= st.staff && (!bm || p.bm == bm) })
    }
    if (st.group){
      d3.values(idx).forEach(function(c){
        var s = ser(c, st.group)
        if (s.length) out.push({c: c, ser: s, cls: 'grp', points: true})
      })
      // a small group is named in full; a big one by its top and bottom three in the latest year
      if (out.length <= 12) out.forEach(function(t){ t.label = 'end' })
      else {
        var byLast = out.slice().sort(function(a, b){
          var la = a.ser[a.ser.length - 1], lb = b.ser[b.ser.length - 1]
          return (lb.year - la.year) || (lb.v - la.v)
        })
        var lastYear = byLast[0].ser[byLast[0].ser.length - 1].year
        var atEnd = byLast.filter(function(t){ return t.ser[t.ser.length - 1].year == lastYear })
        atEnd.slice(0, 3).concat(atEnd.length > 6 ? atEnd.slice(-3) : atEnd.slice(3)).forEach(function(t){ t.label = 'end' })
      }
    } else {
      THREADS.forEach(function(id){
        var c = idx[id]
        if (!c) return
        var s = ser(c)
        if (s.length) out.push({c: c, ser: s, cls: st.find || hoverD ? 'ref dim' : 'ref', label: 'both'})
      })
    }
    if (st.find && idx[st.find]){
      var c = idx[st.find], s = ser(c)
      out = out.filter(function(t){ return t.c.id != st.find })
      if (s.length) out.push({c: c, ser: s, cls: 'found', label: 'both', values: true})
    }
    if (hoverD && hoverD.id != st.find && idx[hoverD.id]){
      var h = idx[hoverD.id], hs = ser(h)
      out = out.filter(function(t){ return t.c.id != hoverD.id })
      if (hs.length) out.push({c: h, ser: hs, cls: 'hover', label: 'both', values: true})
    }
    return out
  }
  function threadPaths(F, ser){
    var X = F.x, solid = '', dash = '', prev = null
    ser.forEach(function(p){
      var x = X.px(p.d), y = F.ys[p.year], bin = !!X.slot(p.d)
      if (prev){
        var gap = F.yearIdx[p.year] - F.yearIdx[prev.year] > 1 || (prev.year < 1994) != (p.year < 1994) || bin || prev.bin
        var seg = 'M' + prev.x.toFixed(1) + ',' + prev.y.toFixed(1) + 'L' + x.toFixed(1) + ',' + y.toFixed(1)
        if (gap) dash += seg; else solid += seg
      }
      prev = {x: x, y: y, year: p.year, bin: bin}
    })
    return {solid: solid, dash: dash}
  }
  function drawThreads(F){
    var T = threadSet(F), X = F.x, st = F.st
    // the group's median, thick
    var gm = []
    if (st.group){
      var pts = []
      F.years.forEach(function(y){ var r = model.stats(y, F.metric, st.staff).rows[st.group]; if (r && r.n >= MIN_MEDIAN && r.med > 0) pts.push({year: y, v: r.med, d: {v: r.med}}) })
      if (pts.length) gm.push({k: st.group, p: threadPaths(F, pts), last: pts[pts.length - 1]})
    }
    var gmS = gThreads.selectAll('g.gmed').data(gm, function(d){ return d.k })
    gmS.exit().remove()
    var gmE = gmS.enter().append('g').attr('class', 'gmed')
    gmE.append('path').attr('class', 's')
    gmE.append('path').attr('class', 'd')
    gmE.append('text')
    gmS = gmS.merge(gmE)
    gmS.select('path.s').attr('d', function(d){ return d.p.solid })
    gmS.select('path.d').attr('d', function(d){ return d.p.dash })
    gmS.select('text').attr('x', function(d){ return X(d.last.v) }).attr('y', function(d){ return F.ys[d.last.year] - 9 })
      .attr('text-anchor', 'middle').text(function(d){ return ROWNAME[d.k] + ' median ' + money(d.last.v) })

    var th = gThreads.selectAll('g.th').data(T, function(t){ return t.c.id + t.cls })
    th.exit().remove()
    var thE = th.enter().append('g')
    thE.append('path').attr('class', 'halo')
    thE.append('path').attr('class', 's')
    thE.append('path').attr('class', 'd')
    th = th.merge(thE).attr('class', function(t){ return 'th ' + t.cls })
    th.each(function(t){
      var p = threadPaths(F, t.ser), g = d3.select(this)
      g.select('path.halo').attr('d', p.solid + p.dash)
      g.select('path.s').attr('d', p.solid)
      g.select('path.d').attr('d', p.dash)
    })
    th.order()
    gThreads.selectAll('g.th.found, g.th.hover').raise()
    var pts = th.selectAll('circle.pt').data(function(t){ return t.values || t.points ? t.ser.map(function(p){ p.t = t; return p }) : [] })
    pts.exit().remove()
    pts.enter().append('circle').attr('class', 'pt').merge(pts)
      .attr('r', function(p){ return p.t.points && !p.t.values ? (D.mobile ? 1.8 : 2.1) : D.mobile ? 2 : 2.3 })
      .classed('m', function(p){ return p.member }).classed('o', function(p){ return !p.member })
      .attr('cx', function(p){ return X.px(p.d) }).attr('cy', function(p){ return F.ys[p.year] })
    // a picked row's run-rates, as dashed rings on their year
    var rrs = []
    if (st.group) F.strips.forEach(function(s){ s.rr.forEach(function(d){ if (d.bm == st.group && !X.slot(d)) rrs.push({d: d, cy: s.cy}) }) })
    var rg = gThreads.selectAll('circle.grr').data(rrs, function(r){ return r.d.rid + r.d.year })
    rg.exit().remove()
    rg.enter().append('circle').attr('class', 'grr').merge(rg)
      .attr('r', D.mobile ? 2.8 : 3.2).attr('cx', function(r){ return X(r.d.v) }).attr('cy', function(r){ return r.cy })
    // values beside every point of the found or hovered company (every fifth year on phones)
    var vals = th.selectAll('text.pv').data(function(t){
      if (!t.values) return []
      return t.ser.filter(function(p, i){ return i > 0 && i < t.ser.length - 1 && (!D.mobile || p.year % 5 == 0) })
    })
    vals.exit().remove()
    vals.enter().append('text').attr('class', 'pv').merge(vals)
      .each(function(p){
        var x = X.px(p.d), right = x + 6 + textW(money(p.v), 10, 400) < D.x1
        d3.select(this).attr('x', right ? x + 5 : x - 5).attr('y', F.ys[p.year] + 3.5).attr('text-anchor', right ? 'start' : 'end')
          .text(est(p.d, money(p.v)))
      })

    // end labels: the name with the latest value at the top end; the name in that year and its value at the first point
    var lab = []
    T.forEach(function(t){
      if (!t.label) return
      var a = t.ser[t.ser.length - 1], b = t.ser[0]
      lab.push({id: t.c.id + 'a', t: t, x: X.px(a.d), y: F.ys[a.year], top: true, side: t.cls == 'grp',
        text: t.c.name + ' ' + est(a.d, money(a.v)) + (a.year != F.years[F.years.length - 1] ? ' (' + a.year + ')' : '')})
      if (t.label == 'both' && b != a) lab.push({id: t.c.id + 'b', t: t, x: X.px(b.d), y: F.ys[b.year], top: false,
        text: b.d.name + ', ' + b.year + ' ' + est(b.d, money(b.v))})
    })
    // in a small picked row the run-rates are named too
    if (st.group && T.length <= 12) rrs.forEach(function(r){
      lab.push({id: r.d.rid + r.d.year, t: {cls: 'grp'}, x: X(r.d.v), y: r.cy, top: true, side: true,
        text: r.d.name + ' ' + money(r.d.v) + ' run-rate'})
    })
    var boxes = []
    gYears.selectAll('text.colhead, text.binhead').each(function(){ boxes.push(boxOf(this, 2)) })
    gThreads.selectAll('g.gmed text').each(function(){ if (this.textContent) boxes.push(boxOf(this, 2)) })
    lab.sort(function(a, b){ return (b.t.cls == 'found' || b.t.cls == 'hover') - (a.t.cls == 'found' || a.t.cls == 'hover') })
    lab.forEach(function(l){
      var w = textW(l.text, l.top && !l.side ? 11 : 10.5, l.top && !l.side ? 600 : 400)
      var cands = l.side
        ? [[7, 3.5, 'start'], [-7, 3.5, 'end'], [5, -8, 'start'], [-5, -8, 'end'], [5, 15, 'start'], [-5, 15, 'end'], [5, -20, 'start'], [-5, -20, 'end']]
        : l.top
        ? [[5, -7, 'start'], [-5, -7, 'end'], [5, -19, 'start'], [-5, -19, 'end'], [5, -31, 'start'], [-5, -31, 'end'], [8, 4, 'start'], [-8, 4, 'end']]
        : [[5, 13, 'start'], [-5, 13, 'end'], [5, 25, 'start'], [-5, 25, 'end'], [8, 4, 'start'], [-8, 4, 'end']]
      l.ok = false
      for (var i = 0; i < cands.length; i++){
        var c = cands[i], x0 = c[2] == 'start' ? l.x + c[0] : l.x + c[0] - w
        var b = {x0: x0 - 3, x1: x0 + w + 3, y0: l.y + c[1] - 10, y1: l.y + c[1] + 3}
        if (b.x0 < D.x0 - 6 || b.x1 > D.W || b.y0 < 0) continue
        if (boxes.some(function(q){ return overlap(q, b) })) continue
        boxes.push(b)
        l.lx = c[2] == 'start' ? x0 : x0 + w
        l.ly = l.y + c[1]
        l.anchor = c[2]
        l.ok = true
        break
      }
    })
    // the top company of each year, beside its tick (none while a company or group is picked)
    var leads = []
    if (!st.find && !st.group && !D.mobile) F.strips.forEach(function(s){
      var d = s.leader
      if (!d) return
      var x = X.px(d), t = d.name + ' ' + est(d, money(d.v)) + (d.fund ? ' ' + (d.ncShort || 'fund gains') : '') + (d.emp < 100 ? ' · ' + fmtN(d.emp) + ' staff' : '')
      var w = textW(t, 10, 400), left = x - 5 - w > X.main[0] + 120
      var b = {x0: left ? x - 5 - w : x + 5, x1: left ? x - 5 : x + 5 + w, y0: s.cy - 6, y1: s.cy + 5}
      if (boxes.some(function(q){ return overlap(q, b) })) return
      boxes.push(b)
      leads.push({k: s.year, x: left ? x - 5 : x + 5, y: s.cy + 3.5, a: left ? 'end' : 'start', t: t, tx: x, cy: s.cy, o: !d.member})
    })
    var ld = gThreads.selectAll('g.lead').data(leads, function(d){ return d.k })
    ld.exit().remove()
    var ldE = ld.enter().append('g').attr('class', 'lead')
    ldE.append('line')
    ldE.append('text')
    ld = ld.merge(ldE).classed('o', function(d){ return d.o })
    ld.select('line').attr('x1', function(d){ return d.tx }).attr('x2', function(d){ return d.tx })
      .attr('y1', function(d){ return d.cy - D.stripH/2 }).attr('y2', function(d){ return d.cy + D.stripH/2 })
    ld.select('text').attr('x', function(d){ return d.x }).attr('y', function(d){ return d.y }).attr('text-anchor', function(d){ return d.a }).text(function(d){ return d.t })

    var tl = gThreads.selectAll('text.tl').data(lab.filter(function(l){ return l.ok }), function(l){ return l.id })
    tl.exit().remove()
    tl.enter().append('text').merge(tl)
      .attr('class', function(l){ return 'tl ' + l.t.cls + (l.top ? ' top' : ' first') })
      .attr('x', function(l){ return l.lx }).attr('y', function(l){ return l.ly }).attr('text-anchor', function(l){ return l.anchor })
      .text(function(l){ return l.text })
  }

  function drawAxisBottom(F){
    var X = F.x
    var ticks = X.ticks.filter(X.labelled).map(function(v){ return {k: 'v' + v, x: X(v), t: tickFmt(v)} })
    d3.keys(X.bins).forEach(function(b){ ticks.push({k: b, x: (X.bins[b].x0 + X.bins[b].x1)/2, t: binShort(X, b), bin: true}) })
    var t = gAxisB.selectAll('text.tick').data(ticks, function(d){ return F.metric + d.k })
    t.exit().remove()
    t.enter().append('text').attr('class', 'tick').merge(t)
      .classed('bin', function(d){ return !!d.bin })
      .attr('x', function(d){ return d.x }).attr('y', F.H + 15)
      .attr('text-anchor', function(d){ return d.bin ? 'middle' : d.x > D.x1 - 14 ? 'end' : d.x < D.x0 + 14 ? 'start' : 'middle' })
      .text(function(d){ return d.t })
  }

  // ---- hover, tap and the tooltip ------------------------------------------------------------------------------------
  var tree = null, yearIdx = null
  function buildFinder(F){
    if (F.view != 'years'){
      tree = d3.quadtree().x(function(d){ return d.gx }).y(function(d){ return d.gy }).addAll(F.dots)
      yearIdx = null
    } else {
      tree = null
      var X = F.x
      yearIdx = F.strips.map(function(s){
        var arr = s.dots.concat(s.rr).filter(function(d){ return !X.slot(d) }).map(function(d){ return {d: d, x: X(d.v)} })
          .sort(function(a, b){ return a.x - b.x })
        return {s: s, arr: arr}
      })
    }
  }
  function nearest(mx, my){
    if (!cur) return null
    if (cur.view != 'years'){
      if (!tree) return null
      var d = tree.find(mx, my, 30)
      if (!d) return null
      return Math.hypot(d.gx - mx, d.gy - my) <= (D.mobile ? 14 : 9) ? d : null
    }
    var best = null, bd = Infinity, row = null
    yearIdx.forEach(function(r){ if (Math.abs(r.s.cy - my) <= cur.yp/2 + .5) row = r })
    if (!row) return null
    row.arr.forEach(function(p){ var dd = Math.abs(p.x - mx); if (dd < bd){ bd = dd; best = p } })
    if (!best || bd > (D.mobile ? 12 : 6)) return null
    var d = best.d
    d.gx = best.x
    d.gy = row.s.cy
    d.rad = d.rad || 2
    return d
  }

  svg.on('mousemove', function(){
    if (D.touch) return
    var m = d3.mouse(this)
    if (!armed){
      if (lastMouse && Math.hypot(m[0] - lastMouse[0], m[1] - lastMouse[1]) < 4) return
      armed = true
    }
    lastMouse = m
    setHover(nearest(m[0], m[1]))
  })
  svg.on('mouseleave', function(){ lastMouse = null; setHover(null) })
  svg.on('touchstart', function(){ D.touch = true }, {passive: true})
  svg.on('click', function(){
    var m = d3.mouse(this), d = nearest(m[0], m[1])
    if (d) pickDot(d)
    else {
      hideTip()
      if (cur && (cur.st.find || cur.st.group)) dispatch.call('clear')
    }
  })
  function pickDot(d){
    setHover(null, true)
    dispatch.call('pick', null, d)
    showTip(d)
    if (D.mobile || D.touch) keepAboveSheet(d)
  }

  function setHover(d, silent){
    if ((d && hoverD && d.rid == hoverD.rid) || (!d && !hoverD)) return
    hoverD = d
    if (d) showTip(d)
    else hideTip()
    if (silent) return
    if (cur && cur.view == 'years') drawThreads(cur)
  }

  var tip = d3.select('.tooltip')
  var parkTimer = null
  function hideTip(){
    tipD = null
    tip.classed('tooltip-hidden', true).classed('sheet', false)
    ring.style('opacity', 0).attr('cx', -50).attr('cy', -50)
    if (parkTimer) parkTimer.stop()
    parkTimer = d3.timeout(function(){ if (tip.classed('tooltip-hidden')) tip.style('left', '0px').style('top', '0px') }, 200)
  }
  function showTip(d){
    tipD = d
    ring.attr('cx', d.gx).attr('cy', d.gy).attr('r', (d.rad || 2) + 3).style('opacity', 1)
    var sheet = D.mobile || D.touch
    tip.html((sheet ? '<div class="tt-bar"><button class="tt-prev" aria-label="Previous company">‹</button><button class="tt-next" aria-label="Next company">›</button><button class="tt-x" aria-label="Close">×</button></div>' : '') + tipHtml(d))
      .classed('tooltip-hidden', false).classed('sheet', sheet)
    if (sheet){ tip.style('left', null).style('top', null); return }
    var bb = chartEl.getBoundingClientRect()
    var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
    var px = bb.left + window.scrollX + d.gx, py = bb.top + window.scrollY + d.gy
    var left = px + (d.rad || 2) + 14
    if (left + tw > window.scrollX + document.documentElement.clientWidth - 8) left = px - (d.rad || 2) - 14 - tw
    left = Math.max(window.scrollX + 8, left)
    // keep clear of the sticky bar: below the dot if it would reach it
    var stickyB = d3.select('.sticky').node().getBoundingClientRect().bottom + window.scrollY + 6
    var top = py - th/2
    if (top < stickyB) top = py + 16
    top = Math.max(stickyB, Math.min(top, window.scrollY + window.innerHeight - th - 8))
    tip.style('left', left + 'px').style('top', top + 'px')
  }
  // phones: the sheet covers the bottom of the screen, so scroll the picked dot above it
  function keepAboveSheet(d){
    var sheet = tip.node()
    if (!sheet || tip.classed('tooltip-hidden')) return
    var sh = sheet.offsetHeight, bb = chartEl.getBoundingClientRect(), y = bb.top + d.gy
    var limit = window.innerHeight - sh - 80
    var stickyB = d3.select('.sticky').node().getBoundingClientRect().bottom
    if (y > limit || y < stickyB + 20) window.scrollTo({top: window.scrollY + y - Math.max(stickyB + 40, Math.min(limit, (stickyB + limit)/2)), behavior: 'smooth'})
  }
  // the sheet's buttons: the next company down or up the axis in the same swarm, row or year
  tip.on('click', function(){
    var t = d3.event.target
    if (!t || !t.className || !tipD) return
    if (/tt-x/.test(t.className)){ hideTip(); dispatch.call('clear'); return }
    var dir = /tt-prev/.test(t.className) ? -1 : /tt-next/.test(t.className) ? 1 : 0
    if (!dir) return
    var n = neighbour(tipD, dir)
    if (n) pickDot(n)
  })
  function neighbour(d, dir){
    if (!cur) return null
    var list
    if (cur.view == 'years'){
      var r = (yearIdx || []).filter(function(r){ return r.s.year == d.year })[0]
      list = r ? r.arr.map(function(p){ p.d.gx = p.x; p.d.gy = r.s.cy; p.d.rad = p.d.rad || 2; return p.d }) : []
    } else list = cur.dots.filter(function(q){ return !q.hidden && (cur.view == 'all' || q.g == d.g) })
    list = list.slice().sort(function(a, b){ return a.v - b.v || (a.rid < b.rid ? -1 : 1) })
    var i = list.indexOf(d)
    if (i < 0) return null
    return list[i + dir] || null
  }

  function host(u){
    if (!u) return null
    if (!/^https?:/.test(u)) return u
    return u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]
  }
  function monthYear(date){
    if (!date) return ''
    return MONTHS[+date.slice(5, 7) - 1] + ' ' + date.slice(0, 4)
  }
  var METRIC_WORD = {rev: 'revenue', prof: 'profit', value: 'market value'}

  // the S&P 500 median of a year, by the medians' own rule (members with a confirmed headcount at the staff floor)
  var spMedCache = {}
  function spMedian(year, metric, staff){
    var k = year + metric + staff
    if (spMedCache[k] != null) return spMedCache[k]
    var v = model.dots(year, metric).filter(function(x){
      return x.kind == 'fy' && x.member && x.grade && !x.gross && !x.fund && !x.book && x.emp >= Math.max(100, staff || 0)
    }).map(function(x){ return x.v })
    return spMedCache[k] = v.length >= 50 ? d3.median(v) : 0
  }
  function tipHtml(d){
    var st = cur.st, metric = st.metric, r = d.src || d.r
    var c = model.index()[d.id]
    var when = d.kind == 'rr' ? 'run-rate, ' + monthYear(d.date)
      : d.carried ? 'fiscal ' + d.carried + ', the latest year reported'
      : r.scope == 'curated' && d.date && d.date.slice(5) != '12-31' && d.date.slice(0, 4) >= d.year ? 'fiscal ' + d.year + ' (to ' + monthYear(d.date) + ')'
      : String(d.year)
    var who = d.member ? 'S&P 500' : r.scope == 'curated' ? (r.country && r.country != 'US' ? 'outside the S&P 500 (' + r.country + ')' : 'outside the S&P 500') : 'S&P 500'
    var per = d.v < 0 ? 'lost per employee' : (d.book ? 'book equity' : d.fund && !d.ncWhy ? 'fund gains' : METRIC_WORD[metric]) + ' per employee'
    var html = '<div class="tt-name">' + esc(d.name) + (c && c.name != d.name ? ' <span class="tt-now">now ' + esc(c.name) + '</span>' : '') + '</div>'
      + '<div class="tt-sub">' + esc(ROWNAME[d.bm]) + ' · ' + when + ' · ' + who + '</div>'
      + '<div class="tt-big">' + est(d, money(d.v)) + ' <span>' + per + (d.gross ? ', gross sales' : '') + '</span></div>'
    var tot = model.real(d.total, d.kind == 'rr' ? 2025 : (d.carried || d.year))
    var dollars = (d.carried || d.year) < 2025 && d.kind != 'rr' ? ' (2025 dollars)' : ''
    var totWord = d.kind == 'rr' ? 'run-rate revenue' : d.fund && !d.ncWhy ? 'fund gains' : {rev: 'revenue', prof: d.total < 0 ? 'net loss' : 'net profit',
      value: r.valueType == 'valuation' ? 'valuation' : r.valueType == 'equity_proxy' ? 'book equity' : 'market cap'}[metric]
    html += '<div class="tt-calc">' + money(tot).replace('−', '') + ' ' + totWord + dollars + ' ÷ ' + fmtN(d.emp) + ' employees</div>'
    // its place: in its row, and against the median
    var g = d.g, bits = []
    var peers = cur.view == 'rows' && g ? g.dots : cur.view == 'all' ? cur.dots : null
    if (peers && d.kind == 'fy' && !d.gross && !d.fund && !d.book){
      var ranked = peers.filter(function(x){ return x.kind == 'fy' && !x.gross && !x.fund && !x.book }).sort(function(a, b){ return b.v - a.v })
      var rk = ranked.indexOf(d) + 1
      if (rk) bits.push('#' + rk + ' of ' + ranked.length + (cur.view == 'rows' ? ' in ' + ROWNAME[d.bm] : ' in ' + d.year))
    }
    var med = cur.view == 'rows' && g && g.medOk ? g.stats.med : cur.view == 'all' && cur.stats && cur.stats.all ? cur.stats.all.med : spMedian(d.year, metric, st.staff)
    if (med > 0 && d.v > 0 && !d.gross) bits.push(times(d.v/med).replace('the median', cur.view == 'rows' && g && g.medOk ? 'the row median' : 'the S&P median'))
    if (bits.length) html += '<div class="tt-rank">' + bits.join(' · ') + '</div>'
    if (c) html += spark(c, metric, d, st.staff)
    var other = []
    if (metric != 'rev' && r.rev != null && r.revType != 'run_rate') other.push('Revenue ' + fmt(r.rev))
    if (metric != 'prof' && r.prof != null) other.push((r.prof < 0 ? 'Loss ' : 'Profit ') + money(r.prof).replace('−', ''))
    if (metric != 'value' && r.value != null) other.push(({valuation: 'Valuation ', equity_proxy: 'Book equity '}[r.valueType] || 'Market cap ') + fmt(r.value))
    if (other.length) html += '<div class="tt-other">' + other.join(' · ') + ((d.carried || d.year) < 2025 ? ' <span>(as reported)</span>' : '') + '</div>'
    var notes = []
    var nk = d.key + ' ' + (d.carried || d.year)
    if (d.kind != 'rr' && (r.note || model.notes[nk])) notes.push(r.note ? r.note + '.' : model.notes[nk])
    if (d.gross) notes.push('Gross sales (' + r.gross + '): not comparable, left out of medians.')
    else if (d.fund) notes.push(d.ncWhy ? 'Not comparable (' + d.ncWhy + '): left out of medians.' : 'Gains of the funds it manages, not the firm\'s own accounts.')
    else if (d.emp < 100) notes.push('Under 100 staff: left out of medians.')
    else if (d.member && !d.grade && d.kind == 'fy') notes.push('Headcount unconfirmed: left out of medians.')
    if (notes.length) html += '<div class="tt-note">' + notes.map(esc).join('<br>') + '</div>'
    var src = []
    ;['emp', 'rev', 'prof', 'value'].forEach(function(k){ var h = host(r.src && r.src[k]); if (h && src.indexOf(h) == -1) src.push(h) })
    if (src.length) html += '<div class="tt-src">' + esc(src.join(' · ')) + '</div>'
    return html
  }

  // the company's history on a real time axis, with the S&P median in grey for reference
  function spark(c, metric, d, staff){
    var ser = c.series[metric]
    if (ser.length < 2) return ''
    var w = D.mobile ? Math.min(D.W - 40, 300) : 236, h = 50, pl = 2, pr = 2
    var years = model.years(metric), y0 = Math.max(years[0], ser[0].year - 3)
    var xs = d3.scaleLinear().domain([y0, 2025]).range([pl, w - pr])
    var meds = []
    years.forEach(function(y){ var a = model.stats(y, metric, staff).all; if (a && y >= y0) meds.push({year: y, v: a.med}) })
    var all = ser.map(function(p){ return p.v }).concat(meds.map(function(p){ return p.v }))
    var pos = all.every(function(v){ return v > 0 })
    var lo = d3.min(all), hi = d3.max(all)
    var yv = pos ? d3.scaleLog().domain([lo/1.3, hi*1.3]).range([h - 6, 6]) : d3.scaleLinear().domain([Math.min(0, lo), Math.max(0, hi)]).range([h - 6, 6])
    var line = function(arr){
      var s = '', last = null
      arr.forEach(function(p){
        var gapped = last && p.year - last.year > 2 && years.filter(function(y){ return y > last.year && y < p.year }).length
        s += (s && !gapped ? 'L' : 'M') + xs(p.year).toFixed(1) + ',' + yv(p.v).toFixed(1)
        last = p
      })
      return s
    }
    var curY = d.carried || d.year
    var dot = ser.filter(function(p){ return p.year == curY })[0]
    var a = ser[0], b = ser[ser.length - 1], mEnd = meds[meds.length - 1]
    // the median's name at its right end, on whichever side of it the company's line is not
    var mY = yv(mEnd.v), bY = yv(b.v), mAbove = bY > mY
    var svgS = '<svg class="tt-spark" width="' + w + '" height="' + (h + 12) + '">'
      + '<path class="med" d="' + line(meds) + '"/>'
      + '<path class="co" d="' + line(ser) + '"/>'
      + (dot ? '<circle cx="' + xs(dot.year) + '" cy="' + yv(dot.v) + '" r="3"/>' : '')
      + '<text class="v" x="' + (xs(a.year) + 1) + '" y="' + (yv(a.v) + (yv(a.v) < 14 ? 11 : -5)) + '">' + money(a.v) + '</text>'
      + '<text class="mk" x="' + (w - pr) + '" y="' + (mAbove ? mY - 5 : mY + 11) + '" text-anchor="end">S&amp;P median</text>'
      + '<text x="' + pl + '" y="' + (h + 10) + '">' + a.year + '</text>'
      + '<text x="' + (w - pr) + '" y="' + (h + 10) + '" text-anchor="end">2025</text>'
      + '</svg>'
    return svgS
  }

  function esc(s){
    return String(s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] })
  }

  function on(type, fn){ dispatch.on(type, fn); return chart }
  var chart = {
    render: render, resize: resize, on: on, now: function(){ return cur }, D: function(){ return D },
    x: xScale, tickFmt: tickFmt, money: money, times: times, binLabel: binLabel, binShort: binShort,
    hideTip: hideTip, showTip: showTip, est: est,
    foundPos: function(id){
      if (!cur) return null
      var d = cur.dots.filter(function(d){ return d.id == id && !d.hidden })[0]
      if (d) return {x: d.gx, y: d.gy}
      if (cur.view == 'years'){
        var c = model.index()[id], s = c && c.series[cur.metric].filter(function(p){ return cur.ys[p.year] != null })
        if (s && s.length) return {x: cur.x.px(s[s.length - 1].d), y: cur.ys[s[s.length - 1].year]}
      }
      return null
    },
    rowPos: function(id){
      if (!cur || cur.view != 'rows') return null
      var g = cur.groups.filter(function(g){ return g.id == id })[0]
      return g ? {y: D.mobile ? g.nameY : g.y0} : null
    },
  }
  resize()
  return chart
}
