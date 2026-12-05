// style-bertin: after Jacques Bertin's reorderable matrix (Sémiologie graphique, 1967; La graphique et le traitement
// graphique de l'information, 1977). Rows = the 65 data-vis pieces, columns = the 17 MoMA themed shows of 2008–2026 that
// hung data vis. Black square = the piece was in the show (owned), open square = lent, gray = known only from the hand-built
// show list. "As filed": shows by date, pieces by first show. "Reordered": Bertin's permutation by hand, done here as
// alternating barycentre sorts of rows and columns, which pulls the repeated works into one block.
// Margins: per-row and per-column totals as bars. Hover: nearest cell, with row and column rules; Shift freezes; tap locks.
// Data: data/s2-storyline.json (data/build_s2-storyline.py).
window.views = window.views || {}
window.views['style-bertin'] = function(sel){
  var root = sel.append('div.sbe')
  root.append('h3').html('after Jacques Bertin, <i>the reorderable matrix</i> (1967)')
  var ctl = root.append('div.sbe-ctl')
  var legend = root.append('div.sbe-leg')
  var wrap = root.append('div.sbe-wrap').attr('data-sweep', 1)
  root.append('div.sbe-src').text('Source: MoMA exhibition records, checklists and installation photos; the 17 themed shows of 2008–2026 that hung data vis, refuted appearances dropped.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {order: 'filed'}, inside = false, cur = null
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var short = t => { t = String(t).replace(/^"|"$/g, '').split(/ from the | \(|: /)[0]; return t.length > 30 ? t.slice(0, 29) + '…' : t }
  var STATUS = {debut: 'first showing, owned', rerun: 'shown again, owned', loan: 'lent', loan_rerun: 'lent again'}

  fetch('data/s2-storyline.json?v=1796366956').then(r => r.json()).then(data => {
    var shows = data.shows, byId = {}
    shows.forEach((s, i) => { s.i = i; s.apps = []; byId[s.id] = s })
    var pieces = data.pieces.filter(p => p.apps.length)
    pieces.forEach(p => {
      p.short = short(p.t)
      p.apps.forEach(a => { a.s = byId[a.show]; a.p = p; a.s.apps.push(a) })
      p.first = d3.min(p.apps, a => a.s.i)
    })
    var cells = d3.merge(pieces.map(p => p.apps))

    // as filed: shows by date; pieces by first show, then most shows, then title
    var filed = {
      rows: pieces.slice().sort((a, b) => a.first - b.first || b.apps.length - a.apps.length || d3.ascending(a.short, b.short)),
      cols: shows.slice()}
    // reordered: shows chained greedily by shared pieces (Jaccard), starting from the biggest; then pieces and shows by
    // alternating barycentre sorts, which pulls the pieces that travel together into blocks (Bertin did this by hand)
    var sets = new Map(shows.map(s => [s, new Set(s.apps.map(a => a.p))]))
    var jac = (a, b) => { var A = sets.get(a), B = sets.get(b), n = 0; A.forEach(p => n += B.has(p)); return n/(A.size + B.size - n || 1) }
    var left = shows.slice().sort((a, b) => b.apps.length - a.apps.length), cols = [left.shift()]
    while (left.length){
      var end = cols[cols.length - 1], head = cols[0], best = null
      left.forEach(s => [[s, jac(s, end), 1], [s, jac(s, head), 0]].forEach(c => { if (!best || c[1] > best[1] || (c[1] == best[1] && c[0].apps.length > best[0].apps.length)) best = c }))
      left.splice(left.indexOf(best[0]), 1)
      if (best[2]) cols.push(best[0]); else cols.unshift(best[0])
    }
    var rows = pieces.slice()
    for (var it = 0; it < 12; it++){
      var ci = new Map(cols.map((c, i) => [c, i]))
      rows.forEach(p => p.bc = d3.mean(p.apps, a => ci.get(a.s)))
      rows = rows.slice().sort((a, b) => a.bc - b.bc || b.apps.length - a.apps.length || a.first - b.first)
      if (it == 11) break
      var ri = new Map(rows.map((p, i) => [p, i]))
      cols.forEach((c, i) => c.bc = d3.mean(c.apps, a => ri.get(a.p)))
      cols = cols.slice().sort((a, b) => a.bc - b.bc)
    }
    var reordered = {rows: rows, cols: cols}

    ctl.append('div.sbe-toggle').appendMany('button', [['filed', 'as filed'], ['reordered', 'reordered']])
      .text(d => d[1]).on('click', d => { if (state.order != d[0]){ state.order = d[0]; place(true) } })
    legend.html([
      ['<i class="sbe-k own"></i>', 'owned'], ['<i class="sbe-k loan"></i>', 'lent'], ['<i class="sbe-k hand"></i>', 'hand-built show list only'],
      ['<u>underlined</u>', ' show credits Antonelli']
    ].map(d => '<span>' + d[0] + d[1] + '</span>').join(''))

    var g, svg, lastW = 0
    // wide screens lay the matrix on its side, as Bertin printed it: shows as rows, pieces as columns with standing labels
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var tr = W >= 760, nP = pieces.length, nS = shows.length
      var maxN = d3.max(pieces, p => p.apps.length), maxC = d3.max(shows, s => s.apps.length)
      g = {tr: tr}
      if (tr){
        g.LW = 168; g.TOP = 156; g.MR = 40; g.BOT = 46
        g.P = Math.floor((W - g.LW - g.MR)/nP); g.S = Math.min(16, g.P + 2)
      } else {
        g.LW = W < 600 ? 118 : 210; g.TOP = W < 600 ? 96 : 128; g.MR = W < 600 ? 26 : 40; g.BOT = W < 600 ? 28 : 34
        g.S = Math.max(9, Math.min(16, Math.floor((W - g.LW - g.MR)/nS))); g.P = W < 600 ? 10 : 11
      }
      // x0,y0 = the grid's corner; pieces run along one axis (step P), shows along the other (step S)
      g.H = tr ? g.TOP + g.S*nS + 12 : g.TOP + g.P*nP + g.BOT
      g.gw = tr ? g.P*nP : g.S*nS; g.gh = tr ? g.S*nS : g.P*nP
      wrap.html('')
      svg = wrap.append('svg').at({width: W, height: g.H})
      var bar = d3.scaleLinear().domain([0, maxN]).range([0, tr ? 30 : g.MR - 8])
      var cbar = d3.scaleLinear().domain([0, maxC]).range([0, (tr ? g.MR : g.BOT) - 8])
      var phone = W < 600

      svg.append('rect.sbe-frame').at({x: g.LW - .5, y: g.TOP - .5, width: g.gw + 1, height: g.gh + 1})
      // show headers (rows when wide, columns when narrow)
      g.colG = svg.appendMany('g.sbe-col', shows)
      if (tr){
        g.colG.append('text.sbe-clab').at({x: g.LW - 6, y: g.S/2 + 3.5, textAnchor: 'end'}).classed('ant', s => s.row == 'main').text(s => s.y + ' ' + s.st)
        g.colG.append('rect.sbe-cbar').at({x: g.LW + g.gw + 4, y: 1.5, height: g.S - 3, width: s => cbar(s.apps.length)})
        g.colG.append('text.sbe-cnum').at({x: s => g.LW + g.gw + 7 + cbar(s.apps.length), y: g.S/2 + 3}).text(s => s.apps.length)
      } else {
        g.colG.append('text.sbe-clab').at({transform: 'translate(' + (g.S/2 + 3) + ',' + (g.TOP - 5) + ') rotate(-62)'})
          .classed('ant', s => s.row == 'main').text(s => (phone ? "'" + String(s.y).slice(2) : s.y) + ' ' + s.st)
        g.colG.append('rect.sbe-cbar').at({x: 1.5, y: g.TOP + g.gh + 3, width: g.S - 3, height: s => cbar(s.apps.length)})
      }
      // piece headers
      g.rowG = svg.appendMany('g.sbe-row', pieces)
      if (tr){
        g.rowG.append('rect.sbe-rbar').at({x: 1.5, width: g.P - 3, y: p => g.TOP - 4 - bar(p.apps.length), height: p => bar(p.apps.length)})
        g.rowG.append('text.sbe-rlab').at({transform: 'translate(' + (g.P/2 + 3) + ',' + (g.TOP - 40) + ') rotate(-90)'})
          .text(p => p.short.length > 22 ? p.short.slice(0, 21) + '…' : p.short)
      } else {
        g.rowG.append('text.sbe-rlab').at({x: g.LW - 5, y: g.P/2 + 3.5, textAnchor: 'end'}).text(p => phone && p.short.length > 19 ? p.short.slice(0, 18) + '…' : p.short)
        g.rowG.append('rect.sbe-rbar').at({x: g.LW + g.gw + 4, y: 1.5, height: g.P - 3, width: p => bar(p.apps.length)})
      }
      g.cell = svg.appendMany('rect.sbe-cell', cells)
        .attr('class', a => 'sbe-cell ' + (a.ev == 'hand' ? 'hand' : /loan/.test(a.status) ? 'loan' : 'own'))
        .at({width: (tr ? g.P : g.S) - 3, height: (tr ? g.S : g.P) - 3})
      g.hl = svg.append('g.sbe-hl').st({display: 'none'})
      g.hlr = g.hl.append('rect.sbe-hlr')
      g.hlc = g.hl.append('rect.sbe-hlc')
      svg.append('rect.sbe-hit').at({x: 0, y: 0, width: W, height: g.H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
      place(false)
    }

    function place(animate){
      ctl.selectAll('button').classed('on', d => d[0] == state.order)
      var o = state.order == 'filed' ? filed : reordered
      o.rows.forEach((p, i) => p.at = i*g.P)
      o.cols.forEach((s, i) => s.at = i*g.S)
      var t = (s) => animate ? s.transition().duration(700).ease(d3.easeCubicInOut) : s
      t(g.rowG).at({transform: p => g.tr ? 'translate(' + (g.LW + p.at) + ',0)' : 'translate(0,' + (g.TOP + p.at) + ')'})
      t(g.colG).at({transform: s => g.tr ? 'translate(0,' + (g.TOP + s.at) + ')' : 'translate(' + (g.LW + s.at) + ',0)'})
      t(g.cell).at({x: a => g.LW + 1.5 + (g.tr ? a.p.at : a.s.at), y: a => g.TOP + 1.5 + (g.tr ? a.s.at : a.p.at)})
      if (cur) setTimeout(() => showTip(cur), animate ? 720 : 0)
    }

    function pick(m){
      var o = state.order == 'filed' ? filed : reordered
      var u = m[0] - g.LW, v = m[1] - g.TOP, pu = g.tr ? u : v, su = g.tr ? v : u
      var p = o.rows[Math.max(0, Math.min(o.rows.length - 1, Math.floor(pu/g.P)))]
      var s = o.cols[Math.max(0, Math.min(o.cols.length - 1, Math.floor(su/g.S)))]
      // over a piece's label: just the piece; over a show's label: just the show; in the grid: that cell
      var inP = pu >= 0, inS = su >= 0
      showTip({p: inP || !inS ? p : null, s: inS || !inP ? s : null})
    }
    function showTip(c){
      cur = c
      var p = c.p, s = c.s, a = p && s && p.apps.find(a => a.s == s)
      g.hl.st({display: null})
      var W = +svg.attr('width')
      g.hlr.st({display: p ? null : 'none'}).at(g.tr ? {x: p ? g.LW + p.at : 0, y: 0, width: g.P, height: g.H} : {x: 0, y: p ? g.TOP + p.at : 0, width: W, height: g.P})
      g.hlc.st({display: s ? null : 'none'}).at(g.tr ? {x: 0, y: s ? g.TOP + s.at : 0, width: W, height: g.S} : {x: s ? g.LW + s.at : 0, y: 0, width: g.S, height: g.H})
      g.cell.classed('lit', d => d == a)
      var html = ''
      if (p) html += '<div class="sbe-t">' + esc(p.t) + '</div><div class="sbe-s">' + esc(p.a) + ', ' + p.made + (p.owned ? ' · owned, acquired ' + p.acq : ' · lent') + '</div>'
      if (s) html += '<div class="sbe-k2">' + s.y + ' · ' + esc(s.title) + '</div><div class="sbe-s">' + esc(s.curators.join(', ') || 'curator not recorded') + '</div>'
      if (p && s) html += '<div class="sbe-v">' + (a ? (STATUS[a.status] || a.status) + (a.ev == 'hand' ? ' · hand-built show list only' : '') + ' · ' + a.age + ' years old' : 'not in this show') + '</div>'
      if (p && !s) html += '<div class="sbe-v">' + p.apps.length + ' of 17 shows: ' + p.apps.map(a => a.s.y).join(', ') + '</div>'
      if (s && !p) html += '<div class="sbe-v">' + s.apps.length + ' pieces · ' + s.apps.filter(a => a.status == 'rerun' || a.status == 'loan_rerun').length + ' shown before</div>'
      tip.html(html).classed('tooltip-hidden', false).classed('sbe-tip', true)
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
      if (d3.event.shiftKey && tip.classed('sbe-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      cur = null
      if (g) { g.hl.st({display: 'none'}); g.cell.classed('lit', false) }
      tip.classed('tooltip-hidden', true).classed('sbe-tip', false)
    }

    render()
    d3.select(window).on('resize.sbe', render)
      .on('keyup.sbe', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('sbe-tip')) hide() })
    d3.select('body').on('click.sbe', () => { if (tip.classed('sbe-tip')) hide() })
  })
}
