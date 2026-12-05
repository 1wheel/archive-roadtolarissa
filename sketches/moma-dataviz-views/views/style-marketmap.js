// style-marketmap: after Martin Wattenberg, Map of the Market (SmartMoney.com, 1998). A squarified treemap on black:
// sectors = who the show credits (every show crediting Paola Antonelli in one sector, each other show under its first-listed
// curator), tiles = the 17 MoMA themed shows of 2008–2026 that hung data vis, area = data-vis showings in the show.
// His green–black–red scale (up, flat, down) becomes the show's share of pieces already in an earlier themed show
// (rerun + lent again): green = all first showings, black = half, red = all shown before.
// Hover: the tile under the pointer (in a sector band: the nearest tile); Shift freezes; tap locks.
// Data: data/s2-storyline.json (data/build_s2-storyline.py).
window.views = window.views || {}
window.views['style-marketmap'] = function(sel){
  var A = 'Paola Antonelli'
  var root = sel.append('div.smm')
  root.append('h3').html('after Martin Wattenberg, <i>Map of the Market</i> (1998)')
  var legend = root.append('div.smm-leg')
  var wrap = root.append('div.smm-wrap').attr('data-sweep', 1)
  root.append('div.smm-src').text('Source: MoMA exhibition records (curator credits), checklists and installation photos; the 17 themed shows of 2008–2026 that hung data vis, refuted appearances dropped.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false, cur = null
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var short = t => { t = String(t).replace(/^"|"$/g, '').split(/ from the | \(|: /)[0]; return t.length > 30 ? t.slice(0, 29) + '…' : t }
  // the original's scale: bright green, black at the middle, bright red
  var color = d3.scaleLinear().domain([0, .5, 1]).range(['#1fd65f', '#1a1a1a', '#ff3b30']).interpolate(d3.interpolateRgb).clamp(true)
  var STATUS = {debut: 'first showing, owned', rerun: 'shown before, owned', loan: 'lent, first showing', loan_rerun: 'lent again'}

  fetch('data/s2-storyline.json?v=1796366956').then(r => r.json()).then(data => {
    var shows = data.shows, byId = {}
    shows.forEach(s => { s.apps = []; byId[s.id] = s })
    data.pieces.forEach(p => p.apps.forEach(a => { a.p = p; byId[a.show].apps.push(a) }))
    shows.forEach(s => {
      s.n = s.apps.length
      s.before = s.apps.filter(a => a.status == 'rerun' || a.status == 'loan_rerun').length
      s.share = s.n ? s.before/s.n : 0
      s.sector = s.curators.indexOf(A) >= 0 ? 'Antonelli' : s.curators.length ? s.curators[0].split(' ').slice(-1)[0] : 'not recorded'
    })
    var sectors = d3.nest().key(s => s.sector).entries(shows.filter(s => s.n))
      .map(d => ({name: d.key, children: d.values, n: d3.sum(d.values, s => s.n)}))
    var tot = d3.sum(shows, s => s.n), ant = sectors.find(d => d.name == 'Antonelli')
    legend.html('<span class="smm-ramp"><b>all first showings</b><i></i><b>all shown before</b></span>'
      + '<span class="smm-dim">area = data-vis showings · Antonelli-credited: ' + ant.children.length + ' of ' + shows.length + ' shows, ' + ant.n + ' of ' + tot + ' showings</span>')

    var g, svg, lastW = 0, tiles
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600, H = phone ? 440 : 470
      g = {phone: phone, W: W, H: H}
      var h = d3.hierarchy({children: sectors}).sum(d => d.children ? 0 : d.n)
        .sort((a, b) => b.value - a.value)
      d3.treemap().size([W, H]).tile(d3.treemapSquarify.ratio(1))
        .paddingOuter(n => n.depth == 1 ? 1.5 : 0).paddingInner(n => n.depth == 0 ? 3 : 1.5)(h)
      // sector names ride a band over the top of their tiles, as in the original, so small sectors keep their true area
      wrap.html('')
      svg = wrap.append('svg').at({width: W, height: H})
      svg.append('rect.smm-bg').at({width: W, height: H})
      var sec = svg.appendMany('g.smm-sec', h.children)
      sec.append('rect.smm-secr').at({x: d => d.x0, y: d => d.y0, width: d => d.x1 - d.x0, height: d => d.y1 - d.y0})
      tiles = h.leaves()
      var tg = svg.appendMany('g.smm-tile', tiles)
      tg.append('rect').at({x: d => d.x0, y: d => d.y0, width: d => Math.max(0, d.x1 - d.x0), height: d => Math.max(0, d.y1 - d.y0), fill: d => color(d.data.share)})
      tg.each(function(d){
        var w = d.x1 - d.x0, hh = d.y1 - d.y0, s = d.data, big = w > 90 && hh > 44
        var fs = big ? Math.min(15, Math.max(10, Math.sqrt(w*hh)/12)) : 9.5
        var lines = [[s.st, fs, 'b'], [s.y + ' · ' + s.n, fs*.8, '']]
        var sel = d3.select(this)
        var y = d.y0 + 3 + (d.y0 - d.parent.y0 < 3 ? 13 : 0)
        lines.forEach(l => {
          if (y + l[1] + 2 > d.y1 || l[0].length*l[1]*.56 > w - 6) return
          y += l[1] + 1
          sel.append('text').attr('class', 'smm-lab ' + l[2]).at({x: d.x0 + 4, y: y - 1, fontSize: l[1]}).text(l[0])
        })
      })
      var band = svg.appendMany('g.smm-band', h.children)
      band.filter(d => d.y1 - d.y0 >= 32).append('rect').at({x: d => d.x0 + 1.5, y: d => d.y0 + 1.5, width: d => d.x1 - d.x0 - 3, height: 13})
      band.append('text.smm-seclab').at({x: d => d.x0 + 5, y: d => d.y0 + 11.5})
        .text(d => { var t = d.data.name.toUpperCase(), room = Math.floor((d.x1 - d.x0 - 8)/6.4); return t.length > room ? t.slice(0, Math.max(1, room - 1)) + '…' : t })
      g.lit = svg.append('rect.smm-lit')
      svg.append('rect.smm-hit').at({x: 0, y: 0, width: W, height: H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
      if (cur) showTip(cur)
    }

    function pick(m){
      var best = null, bd = Infinity
      tiles.forEach(t => {
        var dx = Math.max(t.x0 - m[0], 0, m[0] - t.x1), dy = Math.max(t.y0 - m[1], 0, m[1] - t.y1), d = dx*dx + dy*dy
        if (d < bd){ bd = d; best = t }
      })
      if (best) showTip(best)
    }
    function showTip(t){
      cur = t
      g.lit.at({x: t.x0, y: t.y0, width: t.x1 - t.x0, height: t.y1 - t.y0})
      var s = t.data, cnt = d3.nest().key(a => a.status).rollup(v => v.length).object(s.apps)
      var ps = s.apps.slice().sort((a, b) => b.p.apps.length - a.p.apps.length || d3.ascending(a.p.t, b.p.t)), MAX = 12
      tip.html('<div class="smm-t">' + esc(s.title) + '</div><div class="smm-s">' + esc(s.start) + ' to ' + esc(s.end) + ' · ' + esc(s.curators.join(', ') || 'curator not recorded') + '</div>'
        + '<div class="smm-v" style="border-color:' + color(s.share) + '"><b>' + s.n + '</b> data-vis showing' + (s.n > 1 ? 's' : '') + ' · <b>' + Math.round(s.share*100) + '%</b> shown before</div>'
        + '<div class="smm-s">' + ['debut', 'rerun', 'loan', 'loan_rerun'].filter(k => cnt[k]).map(k => cnt[k] + ' ' + STATUS[k]).join(' · ') + '</div>'
        + '<div class="smm-list">' + ps.slice(0, MAX).map(a => '<div><i style="background:' + color(a.status == 'rerun' || a.status == 'loan_rerun' ? 1 : 0) + '"></i>' + esc(short(a.p.t)) + ' <span>' + a.p.apps.length + ' show' + (a.p.apps.length > 1 ? 's' : '') + '</span></div>').join('')
        + (ps.length > MAX ? '<div class="smm-more">+ ' + (ps.length - MAX) + ' more</div>' : '') + '</div>')
        .classed('tooltip-hidden', false).classed('smm-tip', true)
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
      if (d3.event.shiftKey && tip.classed('smm-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      cur = null
      if (g) g.lit.at({width: 0, height: 0})
      tip.classed('tooltip-hidden', true).classed('smm-tip', false)
    }

    render()
    d3.select(window).on('resize.smm', render)
      .on('keyup.smm', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('smm-tip')) hide() })
    d3.select('body').on('click.smm', () => { if (tip.classed('smm-tip')) hide() })
  })
}
