// style-512paths: after Mike Bostock & Shan Carter, 512 Paths to the White House (The New York Times, 2012). Their tree
// split on one swing state per level; here each level is a yes/no question about one of the 62 data-vis pieces in the 17
// MoMA themed shows of 2008–2026: first shown in Design and the Elastic Mind (2008)? owned by MoMA? made by 2007? in two or
// more themed shows? Left = yes, right = no, as their left was Obama. A branch is blue once every piece below it ends up in
// Full Disclosure (2026), red once none does, gray while still open, and it stops there, as theirs stopped once a state
// decided the race; the last level asks the outcome itself. Stroke width = pieces on the branch.
// Hover: the nearest branch; Shift freezes; tap locks.
// Data: data/s2-storyline.json (data/build_s2-storyline.py).
window.views = window.views || {}
window.views['style-512paths'] = function(sel){
  var BLUE = '#2f6ea5', RED = '#c64a3d', GRAY = '#b5b5b5'
  var root = sel.append('div.s5p')
  root.append('h3').html('after Mike Bostock &amp; Shan Carter, <i>512 Paths to the White House</i> (2012)')
  var legend = root.append('div.s5p-leg')
  var wrap = root.append('div.s5p-wrap').attr('data-sweep', 1)
  root.append('div.s5p-src').text('Source: MoMA exhibition records, checklists and installation photos; the 17 themed shows of 2008–2026 that hung data vis, refuted appearances dropped; collection records for ownership and date made.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false, cur = null
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var short = t => { t = String(t).replace(/^"|"$/g, '').split(/ from the | \(|: /)[0]; return t.length > 34 ? t.slice(0, 33) + '…' : t }

  fetch('data/s2-storyline.json?v=1796366956').then(r => r.json()).then(data => {
    var pieces = data.pieces.filter(p => p.apps.length)
    pieces.forEach(p => {
      p.short = short(p.t)
      p.ids = p.apps.map(a => a.show)
      p.fd = p.ids.indexOf('5926') >= 0
    })
    var Q = [
      {q: 'first shown in Elastic Mind, 2008?', s: 'Elastic Mind 2008?', yes: 'debuted in Elastic Mind', no: 'debuted later', f: p => p.ids[0] == '58'},
      {q: 'owned by MoMA?', s: 'owned?', yes: 'owned', no: 'lent', f: p => p.owned},
      {q: 'made by 2007?', s: 'made by 2007?', yes: 'made by 2007', no: 'made 2008 or later', f: p => +p.made <= 2007},
      {q: 'in two or more themed shows?', s: '2+ shows?', yes: 'in 2+ themed shows', no: 'in one themed show', f: p => p.apps.length >= 2},
      {q: 'in Full Disclosure, 2026?', s: 'Full Disclosure?', yes: 'in Full Disclosure', no: 'not in Full Disclosure', f: p => p.fd}]
    // grow the tree; a node stops once its pieces all share the outcome (or it has none)
    function grow(ps, depth, path){
      var n = {ps: ps, depth: depth, path: path}
      var k = d3.sum(ps, p => p.fd)
      n.out = k == ps.length ? 'fd' : k == 0 ? 'no' : 'open'
      if (n.out != 'open' || depth == Q.length) return n
      var q = Q[depth]
      n.children = [[true, ps.filter(q.f)], [false, ps.filter(p => !q.f(p))]].filter(d => d[1].length)
        .map(d => grow(d[1], depth + 1, path.concat([{q: q, a: d[0]}])))
      return n
    }
    var tree = d3.hierarchy(grow(pieces, 0, []))
    var leaves = tree.leaves()
    legend.html('<span><i class="s5p-k" style="background:' + BLUE + '"></i>every piece below is in Full Disclosure 2026</span>'
      + '<span><i class="s5p-k" style="background:' + RED + '"></i>none is</span><span><i class="s5p-k" style="background:' + GRAY + '"></i>still open</span>'
      + '<span class="s5p-dim">left = yes, right = no · width = pieces</span>')

    var g, svg, lastW = 0, links
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600, LW = phone ? 0 : 196, ROW = phone ? 74 : 78, TOP = phone ? 34 : 22
      g = {phone: phone, W: W, H: TOP + ROW*Q.length + 56}
      // leaves spread evenly; parents centred over their children
      var x = d3.scalePoint().domain(d3.range(leaves.length)).range([LW + 16, W - 16]).padding(.5)
      leaves.forEach((l, i) => l.x = x(i))
      tree.eachAfter(n => { if (n.children) n.x = d3.mean(n.children, c => c.x) })
      tree.each(n => n.y = TOP + n.depth*ROW)
      var sw = d3.scaleLinear().domain([0, pieces.length]).range([0, phone ? 16 : 22])
      var col = n => n.data.out == 'fd' ? BLUE : n.data.out == 'no' ? RED : GRAY
      wrap.html('')
      svg = wrap.append('svg').at({width: W, height: g.H})
      // question rules, one per level
      var qy = Q.map((q, i) => TOP + i*ROW)
      var qg = svg.appendMany('g.s5p-q', Q).translate((q, i) => [0, qy[i]])
      qg.append('line').at({x1: phone ? 0 : LW - 6, x2: W, y1: 0, y2: 0})
      // a level's question sits on the row of the nodes that split on it
      qg.append('text').at({x: phone ? 0 : LW - 10, y: phone ? -5 : 4, textAnchor: phone ? 'start' : 'end'}).text(q => phone ? q.s : q.q)
      links = tree.links()
      g.link = svg.appendMany('path.s5p-link', links)
        .at({d: l => 'M' + l.source.x + ',' + l.source.y + 'L' + l.target.x + ',' + l.target.y, stroke: l => col(l.target), strokeWidth: l => Math.max(1.2, sw(l.target.data.ps.length))})
      // yes / no on the root's two branches
      svg.appendMany('text.s5p-yn', tree.children || []).at({x: c => (c.x + tree.x)/2 + (c.x < tree.x ? -10 : 10), y: c => (c.y + tree.y)/2 - 4, textAnchor: c => c.x < tree.x ? 'end' : 'start'})
        .text(c => c.data.path[0].a ? 'yes' : 'no')
      svg.appendMany('circle.s5p-node', tree.descendants().filter(n => n.children)).at({cx: n => n.x, cy: n => n.y, r: 2.5})
      var lf = svg.appendMany('g.s5p-leaf', leaves).translate(l => [l.x, l.y])
      lf.append('circle').at({r: l => 3 + sw(l.data.ps.length)/2.2, fill: col})
      lf.append('text.s5p-n').at({y: l => 3 + sw(l.data.ps.length)/2.2 + 11, textAnchor: 'middle'}).text(l => l.data.ps.length)
      g.lit = svg.append('path.s5p-litp')
      svg.append('rect.s5p-hit').at({x: 0, y: 0, width: W, height: g.H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
      if (cur) showTip(cur)
    }

    function segDist(p, a, b){
      var dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p[0] - a.x)*dx + (p[1] - a.y)*dy)/(dx*dx + dy*dy || 1)))
      return Math.hypot(p[0] - a.x - t*dx, p[1] - a.y - t*dy)
    }
    function pick(m){
      var best = null, bd = Infinity
      links.forEach(l => {
        var d = segDist(m, l.source, l.target) - 6*(l.target.children ? 0 : 1)   // leaves win ties at their dot
        if (m[1] > l.target.y && !l.target.children) d = Math.hypot(m[0] - l.target.x, (m[1] - l.target.y)*.5)
        if (d < bd){ bd = d; best = l.target }
      })
      if (best) showTip(best)
    }
    function showTip(n){
      cur = n
      var chain = n.ancestors().reverse()
      g.lit.attr('d', chain.map((c, i) => (i ? 'L' : 'M') + c.x + ',' + c.y).join(''))
      g.link.classed('dim', l => chain.indexOf(l.target) < 0)
      var ps = n.data.ps.slice().sort((a, b) => b.apps.length - a.apps.length || d3.ascending(a.short, b.short))
      var nf = d3.sum(ps, p => p.fd), MAX = 14
      tip.html('<div class="s5p-path">' + n.data.path.map(s => '<span class="' + (s.a ? 'y' : 'n') + '">' + (s.a ? s.q.yes : s.q.no) + '</span>').join('') + '</div>'
        + '<div class="s5p-v"><b>' + ps.length + '</b> piece' + (ps.length > 1 ? 's' : '') + ' · <b>' + nf + '</b> in Full Disclosure 2026</div>'
        + '<div class="s5p-list">' + ps.slice(0, MAX).map(p => '<div><i style="background:' + (p.fd ? BLUE : RED) + '"></i>' + esc(p.short) + ' <span>' + p.made + ' · ' + p.apps.length + ' show' + (p.apps.length > 1 ? 's' : '') + '</span></div>').join('')
        + (ps.length > MAX ? '<div class="s5p-more">+ ' + (ps.length - MAX) + ' more</div>' : '') + '</div>')
        .classed('tooltip-hidden', false).classed('s5p-tip', true)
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
      if (d3.event.shiftKey && tip.classed('s5p-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      cur = null
      if (g){ g.lit.attr('d', null); g.link.classed('dim', false) }
      tip.classed('tooltip-hidden', true).classed('s5p-tip', false)
    }

    render()
    d3.select(window).on('resize.s5p', render)
      .on('keyup.s5p', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('s5p-tip')) hide() })
    d3.select('body').on('click.s5p', () => { if (tip.classed('s5p-tip')) hide() })
  })
}
