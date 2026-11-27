// Swarm positions for every slider year, per metric, staff floor and width. The same dots have two arrangements: one
// swarm of every company in the year ('all') and one swarm per business row ('rows'). Each swarm is a two-sided dodge
// of equal circles: a dot keeps the y it had in the neighbouring year whenever that spot is still free, so moving
// between years shifts dots along x instead of reshuffling them. Years are laid out from the latest back, always in
// that order, so a year's layout never depends on the path taken to it. Dots in an axis bin (losses, gross sales,
// values off the scale) have no x of their own and are packed in a small grid inside the bin.
function makeLayout(model){
  var cache = {}

  function byId(a, b){ return a.id < b.id ? -1 : a.id > b.id ? 1 : 0 }

  function dodge(nodes, r, pad){
    nodes.sort(byId)
    var placed = [], reach = 2*r + pad, rr = reach*reach
    for (var k = 0; k < nodes.length; k++){
      var n = nodes[k]
      var lo = 0, hi = placed.length
      while (lo < hi){ var mid = (lo + hi) >> 1; if (placed[mid].x < n.x - reach) lo = mid + 1; else hi = mid }
      var nb = []
      for (var i = lo; i < placed.length && placed[i].x <= n.x + reach; i++) nb.push(placed[i])
      var best = 0, bestCost = Infinity
      var test = function(y){
        for (var j = 0; j < nb.length; j++){
          var a = nb[j], dx = a.x - n.x, dy = a.y - y
          if (dx*dx + dy*dy < rr - 1e-6) return
        }
        // near the centre line, but staying put beats moving in, and changing sides costs extra
        var cost = .5*Math.abs(y)
        if (n.py != null) cost += Math.abs(y - n.py) + (y*n.py < 0 ? 2 : 0)
        if (cost < bestCost){ bestCost = cost; best = y }
      }
      test(0)
      if (n.py != null) test(n.py)
      for (var j = 0; j < nb.length; j++){
        var a = nb[j], dx = a.x - n.x
        if (Math.abs(dx) >= reach) continue
        var h = Math.sqrt(rr - dx*dx)
        test(a.y + h + 1e-3)
        test(a.y - h - 1e-3)
      }
      n.y = best
      var at = lo
      while (at < placed.length && placed[at].x < n.x) at++
      placed.splice(at, 0, n)
    }
    var e = 0
    nodes.forEach(function(n){ e = Math.max(e, Math.abs(n.y) + r) })
    return e
  }

  // a grid centred on the line; when maxHalf is given and the rows would not fit, the columns close up (and overlap)
  function pack(nodes, bin, r, step, maxHalf){
    var n = nodes.length
    if (!n) return 0
    nodes.sort(function(a, b){ return b.v - a.v || byId(a, b) })
    var w = bin.x1 - bin.x0 - 2*r, cols = Math.max(1, Math.floor(w/step) + 1), rows = Math.ceil(n/cols)
    if (maxHalf && rows > 1 && (rows - 1)*step + 2*r > 2*maxHalf){
      rows = Math.max(1, Math.floor((2*maxHalf - 2*r)/step) + 1)
      cols = Math.ceil(n/rows)
    }
    var dx = cols > 1 ? Math.min(step, w/(cols - 1)) : 0
    // rows from the middle out
    var order = d3.range(rows).sort(function(a, b){ return Math.abs(a - (rows - 1)/2) - Math.abs(b - (rows - 1)/2) || a - b })
    var k = 0, cx = (bin.x0 + bin.x1)/2
    order.forEach(function(ri){
      var inRow = Math.min(cols, n - k)
      for (var c = 0; c < inRow; c++, k++){
        nodes[k].x = cx + (c - (inRow - 1)/2)*dx
        nodes[k].y = (ri - (rows - 1)/2)*step
      }
    })
    return ((rows - 1)*step)/2 + r
  }

  function makeEntry(metric, staff, D){
    var E = {metric: metric, staff: staff, X: D.x(metric), years: model.years(metric).slice().reverse(), at: 0, out: {},
      prevAll: {}, prevRows: {}, allHalf: null, rowHalf: {}, r: D.r, pad: D.pad}
    computeYear(E, E.years[0])
    // heights come from the latest year, with some room to spare; a year that needs more is squeezed to fit
    var L = E.out[E.years[0]]
    E.allHalf = Math.max(L.all.ext*1.12 + 6, D.mobile ? 40 : 46)
    d3.keys(L.rows.ext).forEach(function(bm){ E.rowHalf[bm] = L.rows.ext[bm]*1.2 + 5 })
    E.at = 1
    return E
  }

  function computeYear(E, year){
    var r = E.r, pad = E.pad, step = 2*r + pad, X = E.X
    var dots = model.dots(year, E.metric).filter(function(d){ return d.emp >= E.staff })
    var key = function(d){ return d.kind == 'rr' ? 'rr:' + d.id : d.id }
    function arrange(list, prev, binHalf){
      var pos = {}, free = [], bins = {}
      list.forEach(function(d){
        if (d.kind == 'rr' && d.from) return
        var n = {rid: d.rid, id: d.id, pk: key(d), v: d.v, py: prev[key(d)]}
        var s = X.slot(d)
        if (s) (bins[s] = bins[s] || []).push(n)
        else { n.x = X(d.v); free.push(n) }
      })
      var e = dodge(free, r, pad)
      d3.keys(bins).forEach(function(s){ e = Math.max(e, pack(bins[s], X.bins[s], r, step, binHalf)) })
      free.concat(d3.merge(d3.values(bins))).forEach(function(n){
        pos[n.rid] = {x: n.x, y: n.y}
        prev[n.pk] = n.y
      })
      // run-rate arrows sit on the line of the dot they start from
      list.forEach(function(d){
        if (!(d.kind == 'rr' && d.from)) return
        var f = pos[d.from], s = X.slot(d)
        pos[d.rid] = {x: s ? (X.bins[s].x0 + X.bins[s].x1)/2 : X(d.v), y: f ? f.y : 0}
      })
      return {pos: pos, ext: e}
    }
    var all = arrange(dots, E.prevAll, E.allHalf)
    var byBm = {}
    dots.forEach(function(d){ (byBm[d.bm] = byBm[d.bm] || []).push(d) })
    var rows = {pos: {}, ext: {}}
    d3.keys(byBm).forEach(function(bm){
      var a = arrange(byBm[bm], E.prevRows, E.rowHalf[bm])
      Object.assign(rows.pos, a.pos)
      rows.ext[bm] = a.ext
    })
    E.out[year] = {all: all, rows: rows}
  }

  function yearOf(E, year){
    while (!E.out[year] && E.at < E.years.length){
      computeYear(E, E.years[E.at])
      E.at++
    }
    return E.out[year] || {all: {pos: {}, ext: 0}, rows: {pos: {}, ext: {}}}
  }

  return {
    get: function(metric, staff, D){
      var k = metric + '|' + staff + '|' + D.key
      if (!cache[k]) cache[k] = makeEntry(metric, staff, D)
      var E = cache[k]
      return {
        year: function(y){ return yearOf(E, y) },
        allHalf: E.allHalf, rowHalf: E.rowHalf,
        step: function(){
          if (E.at >= E.years.length) return false
          computeYear(E, E.years[E.at])
          E.at++
          return true
        },
      }
    },
    clear: function(){ cache = {} },
  }
}

if (typeof module != 'undefined') module.exports = {makeLayout: makeLayout}
