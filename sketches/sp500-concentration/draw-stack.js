// chart 2: the ten biggest companies of every month, stacked. Bands keep one order for good (the company that
// entered the top ten first at the bottom), so a company's band only grows, shrinks or ends; it never jumps
function drawStack(sec){
  var isPhone = S.isPhone, M = S.M
  var height = isPhone ? 230 : 330
  var y = d3.scaleLinear().domain([0, .45]).range([height, 0])
  var c = frame(sec.select('.chart'), height, y, [0, .1, .2, .3, .4], d => d*100 + '%')
  var svg = c.svg, x = c.x

  // companies in order of their first month in the top ten
  var first = new Map()
  M.forEach(d => d.top.forEach(([id]) => { if (!first.has(id)) first.set(id, d.i) }))
  var ids = [...first.keys()].sort((a, b) => first.get(a) - first.get(b))
  var months = d3.range(M.length).map(i => {
    var o = {}
    M[i].top.forEach(([id, v]) => o[id] = v)
    return o
  })
  var mw = x(parseMonth('1950-02')) - x(parseMonth('1950-01'))
  var area = d3.area().x(d => x(M[d.i].date) + mw/2).y0(d => y(d.y0)).y1(d => y(d.y1)).defined(d => d.y1 > d.y0 || d.edge)
  var bandG = svg.append('g'), labelG = svg.append('g')
  var hl = null

  function layout(){
    var base = new Float64Array(M.length)
    ids.forEach(id => {
      var co = S.co(id), pts = []
      for (var i = 0; i < M.length; i++){
        var v = co.off ? 0 : (months[i][id] || 0)
        pts.push({i, y0: base[i], y1: base[i] + v, v})
        base[i] += v
      }
      // keep a band closed at both ends of each run
      pts.forEach((p, i) => p.edge = p.v == 0 && ((pts[i - 1] && pts[i - 1].v > 0) || (pts[i + 1] && pts[i + 1].v > 0)))
      co.pts = pts
    })
  }
  function render(){
    layout()
    var sel = bandG.selectAll('path').data(ids)
    sel.enter().append('path').merge(sel)
      .at({d: id => area(S.co(id).pts), fill: id => S.co(id).color, stroke: '#fff', strokeWidth: .4})
      .st({opacity: id => !hl || hl == id ? 1 : .45})
    // a label where each band is thickest, if it fits
    var labels = []
    ids.forEach(id => {
      var co = S.co(id)
      if (co.off) return
      var best = null
      co.pts.forEach(p => { if (!best || p.v > best.v) best = p })
      var w = co.name.length*5.8 + 4, cx = x(M[best.i].date)
      if (y(best.y0) - y(best.y1) < 11) return
      // widest stretch around the thickest month where the band stays at least 11 px
      var a = best.i, b = best.i
      while (a > 0 && y(co.pts[a - 1].y0) - y(co.pts[a - 1].y1) >= 11) a--
      while (b < M.length - 1 && y(co.pts[b + 1].y0) - y(co.pts[b + 1].y1) >= 11) b++
      if (x(M[b].date) - x(M[a].date) < w) return
      var mid = Math.round((a + b)/2)
      cx = Math.max(x(M[a].date) + w/2, Math.min(x(M[b].date) - w/2, x(M[mid].date)))
      var p = co.pts[mid]
      var ly = y((p.y0 + p.y1)/2)
      if (labels.some(l => Math.abs(l.x - cx) < (l.w + w)/2 && Math.abs(l.y - ly) < 11)) return
      labels.push({id, x: cx, y: ly, w, name: co.name})
    })
    var lsel = labelG.selectAll('text').data(labels, d => d.id)
    lsel.exit().remove()
    lsel.enter().append('text.label.band').merge(lsel).at({x: d => d.x, y: d => d.y, dy: '.33em', textAnchor: 'middle'}).text(d => d.name)
  }

  // the band under the pointer
  function extra(p){
    var id = null
    if (p){
      var i = S.hover, v = y.invert(p[1])
      ids.forEach(k => { var q = S.co(k).pts[i]; if (q.v > 0 && v >= q.y0 && v < q.y1) id = k })
    }
    if (id != hl){ hl = id; bandG.selectAll('path').st({opacity: k => !hl || hl == k ? 1 : .45}); readoutFill() }
  }
  hoverOverlay(c, extra)
  labelG.raise().st({pointerEvents: 'none'})

  // legend: every company that was ever in the top ten, in band order
  var key = sec.select('.key').html('')
  key.append('div.khead').html('Companies in order of first reaching the top ten. <a href="#" class="reset">show all</a>')
    .select('a').on('click', () => { d3.event.preventDefault(); S.reset() })
  var kis = key.append('div.kgrid').appendMany('div.ki', ids.slice())
    .on('click', id => S.toggle(id))
    .on('pointerenter', id => { if (d3.event.pointerType != 'touch'){ hl = id; bandG.selectAll('path').st({opacity: k => hl == k ? 1 : .45}) } })
    .on('pointerleave', () => { hl = null; bandG.selectAll('path').st({opacity: 1}) })
  kis.append('span.sw').st({background: id => S.co(id).color, borderColor: id => S.co(id).color})
  kis.append('span.nm').text(id => S.co(id).name)
  kis.append('span.yr').text(id => ' ' + M[first.get(id)].m.slice(0, 4))

  var readout = sec.select('.readout')
  function readoutFill(){
    var d = S.cur()
    readout.html('<div class="rhead"><b class="mo">' + fmtMonth(d.date) + '</b>the ten biggest held <span class="num">' + fmtP(d.t10) + '</span></div><div class="rgrid">' +
      d.top.map(([id, v], r) => {
        var co = S.co(id)
        return '<div class="ri' + (hl == id ? ' hl' : '') + (co.off ? ' off' : '') + '"><span class="rk">' + (r + 1) + '</span><span class="sw" style="background:' + co.color + '"></span><span class="nm">' + co.name + '</span><span class="num">' + fmtP(v) + '</span></div>'
      }).join('') + '</div>')
  }
  S.listeners.push({
    hover(){
      var d = S.cur()
      c.cursor.at({d: S.hover == null ? '' : 'M' + (x(d.date) + mw/2) + ',0V' + c.height})
      readoutFill()
    },
    toggle(){
      render()
      kis.classed('off', id => S.co(id).off)
      readoutFill()
    }
  })
}
