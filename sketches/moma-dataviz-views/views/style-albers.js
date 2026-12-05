// style-albers: after Josef Albers, Homage to the Square (1950–76; MoMA owns several). One small painting per showing of
// the 23 data-vis works MoMA showed 2008–2026 that were made as software. Albers' three-square layout, inner squares set
// low: outer square = how the work was made (interactive / live), middle = how that showing presented it (operable,
// running, on a screen, print, video, no record), centre = the outer colour again only when the showing presented it as
// made (cream when that is unclear or only partly so, the middle colour when not). Rows = works, in p-made-met's four
// bands by best as-made record; paintings left to right in show order. Hover: nearest painting; Shift freezes; tap locks.
// Data: data/p-made-met.json (data/build_p-made-met.py).
window.views = window.views || {}
window.views['style-albers'] = function(sel){
  var MADE = {interactive: '#f2c12e', live: '#e2702a'}
  var SHOWN = {operable: '#f6d65a', running: '#d99a2b', screen: '#b5a46a', print: '#8f8b80', video: '#61705a', unknown: '#d9d2c0'}
  var SHOWN_L = {operable: 'operable', running: 'running', screen: 'on a screen', print: 'print', video: 'video', unknown: 'no record'}
  var MID = '#f4ecd6'
  var AS = {yes: 'as made', no: 'not as made', partly: 'partly as made', unclear: 'unclear', unknown: 'not recorded'}
  var BANDS = {1: 'shown as made at least once', 2: 'running or on a screen, operation not recorded', 3: 'only as print or video', 4: 'no record of the form'}
  var LABEL = {own: 'own label', leaflet: 'leaflet', 'n/d': 'label not recorded'}
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])

  var root = sel.append('div.sal')
  root.append('h3').html('after Josef Albers, <i>Homage to the Square</i> (1950–76)')
  var legend = root.append('div.sal-leg')
  var wrap = root.append('div.sal-wrap').attr('data-sweep', 1)
  root.append('div.sal-src').text('Source: MoMA checklists, installation photos, press and label texts for each showing; data-vis works made as software in MoMA themed shows 2008–2026.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false, items = [], g = null, lastW = 0

  fetch('data/p-made-met.json?v=1796377612').then(r => r.json()).then(data => {
    var works = data.works.slice().sort((a, b) => a.band - b.band)
    works.forEach(w => w.showings.forEach(s => { s.w = w; items.push(s) }))
    var n = k => items.filter(s => s.shown == k).length
    var sq = (o, m, c) => '<svg width="16" height="16"><rect width="16" height="16" fill="' + o + '"/><rect x="2" y="3" width="12" height="12" fill="' + m + '"/>' + (c ? '<rect x="4" y="6" width="8" height="8" fill="' + c + '"/>' : '') + '</svg>'
    legend.html('<span class="k">made as</span>'
      + Object.keys(MADE).map(k => '<span><i style="background:' + MADE[k] + '"></i>' + k + '</span>').join('')
      + '<span class="k">shown as</span>'
      + Object.keys(SHOWN).map(k => '<span><i style="background:' + SHOWN[k] + '"></i>' + SHOWN_L[k] + ' <b>' + n(k) + '</b></span>').join('')
      + '<span class="k">centre</span>'
      + '<span>' + sq(MADE.interactive, SHOWN.operable, MADE.interactive) + 'as made</span>'
      + '<span>' + sq(MADE.interactive, SHOWN.screen, MID) + 'unclear or partly</span>'
      + '<span>' + sq(MADE.interactive, SHOWN.print, SHOWN.print) + 'not as made</span>')

    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600, maxS = d3.max(works, w => w.showings.length)
      // wide: two columns of rows, the bands flowing from the first into the second (a band split across both repeats its title)
      var nc = W >= 900 ? 2 : 1, CG = 36, CW = (W - (nc - 1)*CG)/nc
      var LW = phone ? 112 : 206, GAP = phone ? 4 : 6
      var S = Math.floor(Math.min(phone ? 40 : 50, (CW - LW - 4)/maxS - GAP))
      var RH = S + (phone ? 5 : 7), BH = phone ? 20 : 22
      g = {LW: LW, S: S, GAP: GAP}
      var total = works.length*RH + 4*BH, heads = [], y = 0, col = 0, x0 = 0, prev = null, H = 0
      works.forEach(w => {
        if (nc > 1 && col == 0 && y + RH/2 > total/2 && w.band == prev){ H = y; col = 1; y = 0; x0 = CW + CG; prev = null }
        if (nc > 1 && col == 0 && y > total/2 - BH && w.band != prev){ H = y; col = 1; y = 0; x0 = CW + CG }
        if (w.band != prev){ heads.push({b: w.band, x: x0, y: y, w: CW}); y += BH }
        prev = w.band
        w.x = x0; w.y = y; y += RH
        w.showings.forEach((s, i) => { s.x = x0 + LW + i*(S + GAP); s.y = w.y })
      })
      y = Math.max(y, H)
      g.H = y
      wrap.html('')
      var svg = wrap.append('svg').at({width: W, height: g.H})
      svg.appendMany('text.sal-band', heads).at({x: h => h.x, y: h => h.y + BH - 7}).text(h => BANDS[h.b])
      svg.appendMany('line.sal-rule', heads).at({x1: h => h.x, x2: h => h.x + h.w, y1: h => h.y + BH - 3.5, y2: h => h.y + BH - 3.5})
      var lab = svg.appendMany('text.sal-lab', works).at({x: w => w.x + LW - 8, y: w => w.y + S/2 + 3.5, textAnchor: 'end'})
      var cut = phone ? 16 : 24
      lab.append('tspan').text(w => w.short.length > cut ? w.short.slice(0, cut - 1) + '…' : w.short)
      if (!phone) lab.append('tspan.sal-yr').text(w => ' ' + w.made + (w.kind == 'loan' ? ' · lent' : ''))
      // Albers' proportions for three squares: unit = side/10; middle 8 units, inner 6, both set low (bottom gaps 0.5 / 1 unit)
      var p = svg.appendMany('g.sal-p', items).at({transform: s => 'translate(' + s.x + ',' + s.y + ')'})
      var u = S/10
      p.append('rect').at({width: S, height: S, fill: s => MADE[s.w.made_mode]})
      p.append('rect').at({x: u, y: 1.5*u, width: 8*u, height: 8*u, fill: s => SHOWN[s.shown]})
      p.append('rect').at({x: 2*u, y: 3*u, width: 6*u, height: 6*u,
        fill: s => s.as_made == 'yes' ? MADE[s.w.made_mode] : s.as_made == 'no' ? SHOWN[s.shown] : MID})
      p.append('rect.sal-ring').at({x: -2, y: -2, width: S + 4, height: S + 4})
      g.p = p
      svg.append('rect.sal-hit').at({width: W, height: g.H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
    }

    function pick(m){
      var best = null, bd = Infinity
      items.forEach(s => {
        var dx = Math.max(s.x - m[0], 0, m[0] - s.x - g.S), dy = Math.max(s.y - m[1], 0, m[1] - s.y - g.S)
        var d = dx*dx + 4*dy*dy   // rows first: stay in the row under the pointer
        if (d < bd){ bd = d; best = s }
      })
      if (best) show(best)
    }
    function show(s){
      g.p.classed('lit', d => d == s)
      var w = s.w
      tip.html('<div class="sal-k">' + s.year + ' · ' + esc(s.show) + '</div>'
        + '<div class="sal-t">' + esc(w.title) + '</div>'
        + '<div class="sal-s">' + esc(w.artist) + ', ' + w.made + ' · ' + (w.kind == 'loan' ? 'lent' : 'MoMA owns it') + '</div>'
        + '<div class="sal-v"><i style="background:' + MADE[w.made_mode] + '"></i>made as ' + w.made_mode + '</div>'
        + '<div class="sal-v"><i style="background:' + SHOWN[s.shown] + '"></i>shown: ' + SHOWN_L[s.shown] + ' · ' + AS[s.as_made] + ' · ' + LABEL[s.label] + '</div>'
        + (s.note ? '<div class="sal-s">' + esc(s.note) + '</div>' : '')
        + '<div class="sal-b">made: ' + esc(w.made_basis) + '</div>'
        + '<div class="sal-b">shown: ' + esc(s.basis) + '</div>')
        .classed('tooltip-hidden', false).classed('sal-tip', true)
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
      if (d3.event.shiftKey && tip.classed('sal-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      if (g && g.p) g.p.classed('lit', false)
      tip.classed('tooltip-hidden', true).classed('sal-tip', false)
    }

    render()
    d3.select(window).on('resize.sal', render)
      .on('keyup.sal', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('sal-tip')) hide() })
    d3.select('body').on('click.sal', () => { if (tip.classed('sal-tip')) hide() })
  })
}
