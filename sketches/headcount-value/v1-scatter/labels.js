// Greedy label placement with straight or right-angle leaders.
//
//   placeLabels(items, opt) -> items with {x, y, leader} set (x, y = top-left of the text box), or .hidden
//
//   items: [{w, h, ax, ay, r, pri, optional, near, leaders}]   ax, ay = the point being labelled, r = its marker radius
//          near: only try positions touching the point (no leaders); leaders: this item's leader lengths
//   opt:   {x0, y0, x1, y1}     bounds every label must sit inside
//          pts:  [[x, y, r]]    markers to keep clear of
//          segs: [[x1, y1, x2, y2]]  line segments to keep clear of
//          boxes: [[x, y, w, h]]     boxes already taken (other label sets)
//          leaders: [px, ...]        leader lengths to try (default 16, 28, 42, 60)
//
// Each candidate is scored by how much it overlaps placed labels, markers, lines and the bounds, plus a
// small cost for distance; the cheapest wins. Labels go in priority order (lower pri first).
window.placeLabels = function(items, opt){
  var placed = (opt.boxes || []).map(b => ({x: b[0], y: b[1], w: b[2], h: b[3]}))
  var pts = opt.pts || [], segs = opt.segs || []
  var x0 = opt.x0, y0 = opt.y0, x1 = opt.x1, y1 = opt.y1

  function overlap(a, b){
    var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
    var h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
    return w > 0 && h > 0 ? w*h : 0
  }
  function segHitsBox(s, b){
    // Liang-Barsky clip of the segment against the box
    var xa = s[0], ya = s[1], dx = s[2] - xa, dy = s[3] - ya, t0 = 0, t1 = 1
    var p = [-dx, dx, -dy, dy], q = [xa - b.x, b.x + b.w - xa, ya - b.y, b.y + b.h - ya]
    for (var i = 0; i < 4; i++){
      if (p[i] == 0){ if (q[i] < 0) return false; continue }
      var r = q[i]/p[i]
      if (p[i] < 0){ if (r > t1) return false; if (r > t0) t0 = r }
      else { if (r < t0) return false; if (r < t1) t1 = r }
    }
    return true
  }
  function outside(b){
    var w = Math.max(0, x0 - b.x) + Math.max(0, b.x + b.w - x1)
    var h = Math.max(0, y0 - b.y) + Math.max(0, b.y + b.h - y1)
    return w*b.h + h*b.w
  }

  function candidates(it){
    var ax = it.ax, ay = it.ay, w = it.w, h = it.h, d = (it.r || 2) + 3, c = []
    var dg = d*0.75
    c.push({x: ax + d, y: ay - h/2, cost: 0, align: 'start'})                  // E
    c.push({x: ax - d - w, y: ay - h/2, cost: 1, align: 'end'})                // W
    c.push({x: ax + dg, y: ay - dg - h, cost: 1.5, align: 'start'})            // NE
    c.push({x: ax + dg, y: ay + dg, cost: 1.5, align: 'start'})                // SE
    c.push({x: ax - dg - w, y: ay - dg - h, cost: 2, align: 'end'})            // NW
    c.push({x: ax - dg - w, y: ay + dg, cost: 2, align: 'end'})                // SW
    c.push({x: ax - w/2, y: ay - d - h, cost: 2.5, align: 'middle'})           // N
    c.push({x: ax - w/2, y: ay + d, cost: 2.5, align: 'middle'})               // S
    if (it.near) return c
    ;(it.leaders || opt.leaders || [16, 28, 42, 60]).forEach((L, li) => {
      var k = [9, 16, 25, 36][li]
      // straight horizontal leaders
      c.push({x: ax + L, y: ay - h/2, cost: k, align: 'start', leader: [[ax + it.r + 1, ay], [ax + L - 2, ay]]})
      c.push({x: ax - L - w, y: ay - h/2, cost: k + 1, align: 'end', leader: [[ax - it.r - 1, ay], [ax - L + 2, ay]]})
      // straight vertical leaders, label centred on the leader or flush with it
      ;[[-w/2, 0, 'middle'], [-2, 1, 'start'], [2 - w, 1, 'end']].forEach(o => {
        c.push({x: ax + o[0], y: ay - L - h, cost: k + o[1], align: o[2], leader: [[ax, ay - it.r - 1], [ax, ay - L + 1]]})
        c.push({x: ax + o[0], y: ay + L, cost: k + o[1] + 0.5, align: o[2], leader: [[ax, ay + it.r + 1], [ax, ay + L - 1]]})
      })
      // right-angle leaders: vertical leg, then horizontal leg into the side of the label
      ;[-1, 1].forEach(sy => [-1, 1].forEach(sx => {
        var ly = ay + sy*L, lx = sx > 0 ? ax + 12 : ax - 12 - w
        c.push({x: lx, y: ly - h/2, cost: k + 3, align: sx > 0 ? 'start' : 'end',
          leader: [[ax, ay + sy*(it.r + 1)], [ax, ly], [sx > 0 ? lx - 2 : lx + w + 2, ly]]})
      }))
    })
    return c
  }

  var order = items.slice().sort((a, b) => a.pri - b.pri)
  order.forEach(it => {
    var best = null, bestScore = Infinity
    candidates(it).forEach(c => {
      var b = {x: c.x, y: c.y, w: it.w, h: it.h}
      var s = c.cost + outside(b)*20
      if (s >= bestScore) return
      for (var i = 0; i < placed.length; i++) s += overlap(b, placed[i])*8
      if (s >= bestScore) return
      var pad = {x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2}
      for (var i = 0; i < pts.length; i++){
        var p = pts[i]
        if (p[0] == it.ax && p[1] == it.ay) continue
        var r = p[2] || 2
        if (p[0] + r > pad.x && p[0] - r < pad.x + pad.w && p[1] + r > pad.y && p[1] - r < pad.y + pad.h) s += 30
      }
      if (s >= bestScore) return
      for (var i = 0; i < segs.length; i++) if (segHitsBox(segs[i], pad)) s += 8
      if (c.leader){
        // a leader that crosses another label is as bad as a label on a label; crossing lines costs a little
        for (var j = 1; j < c.leader.length; j++){
          var l = c.leader[j-1], m = c.leader[j]
          var lb = {x: Math.min(l[0], m[0]) - .5, y: Math.min(l[1], m[1]) - .5, w: Math.abs(m[0] - l[0]) + 1, h: Math.abs(m[1] - l[1]) + 1}
          for (var i = 0; i < placed.length; i++) if (overlap(lb, placed[i]) > 0) s += 60
          // skip the first few px, where the point's own segments meet the leader
          if (j == 1){
            var len = Math.hypot(m[0] - l[0], m[1] - l[1]) || 1, ux = (m[0] - l[0])/len, uy = (m[1] - l[1])/len
            lb = {x: Math.min(l[0] + ux*4, m[0]) - .5, y: Math.min(l[1] + uy*4, m[1]) - .5,
              w: Math.abs(m[0] - l[0] - ux*4) + 1, h: Math.abs(m[1] - l[1] - uy*4) + 1}
          }
          for (var i = 0; i < segs.length; i++) if (segHitsBox(segs[i], lb)) s += 4
        }
      }
      if (s < bestScore){ bestScore = s; best = c }
    })
    if (!best || (it.optional && bestScore > (it.maxScore || 20))){ it.hidden = true; return }
    it.hidden = false
    it.x = best.x; it.y = best.y; it.align = best.align; it.leader = best.leader || null; it.score = bestScore
    placed.push({x: it.x, y: it.y, w: it.w, h: it.h})
    if (it.leader) for (var j = 1; j < it.leader.length; j++){
      var l = it.leader[j-1], m = it.leader[j]
      placed.push({x: Math.min(l[0], m[0]) - 1, y: Math.min(l[1], m[1]) - 1, w: Math.abs(m[0] - l[0]) + 2, h: Math.abs(m[1] - l[1]) + 2})
    }
  })
  return items
}

// text width in px for an svg label, measured once per string+font
window.measureText = (function(){
  var ctx = document.createElement('canvas').getContext('2d'), cache = {}
  var family = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif"
  return function(str, size, weight){
    var font = (weight || 400) + ' ' + size + 'px ' + family, k = font + '|' + str
    if (cache[k] == null){ ctx.font = font; cache[k] = ctx.measureText(str).width }
    return cache[k]
  }
})()
