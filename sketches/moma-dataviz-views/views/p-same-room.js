// p-same-room: video games and data vis in the same Architecture & Design galleries, 2013–2022.
// Two unit rows: the 14 games of Applied Design (2013) as its press kit splits them (filled = 'playable using
// controllers', outlined = 'walkthroughs or demos'), and the 6 showings of data vis made as software in the three themed
// shows of 2013–15, in the strips' encoding below (none operable). Below, four installation photos in time order, each cropped to the stretch of wall
// where a game and a data-vis work hang together: games boxed gray, data vis navy, a black chip at each box's top-left.
// Under each photo: year · show · IN number · photographer, then its show's data vis made as software (filled navy =
// operable, navy outline = running or screen, gray outline = print or video). Toggle: crops / full photos.
// Boxes are fractions of the full photo. A crop is an overflow:hidden frame holding the absolutely placed img
// (width = frameW/(fx1−fx0), left = −fx0·width; the same in y). Hover a row, photo or strip: nearest item.
// Data: data/p-same-room.json, built by data/build_p-same-room.py.
window.views = window.views || {}
window.views['p-same-room'] = function(sel){
  var root = sel.append('div.psr')
  root.append('h3').text('Games and data vis in the same galleries, 2013–2022')
  var rowsEl = root.append('div.psr-rows')
  var controls = root.append('div.psr-controls')
  var cardsEl = root.append('div.psr-cards')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {full: false}
  var SHOWN = {operable: 'operable', running: 'running, no input device in view', screen: 'on a screen', print: 'as a print', video: 'as video'}
  var kind = s => s == 'operable' ? 'dv fill' : s == 'running' || s == 'screen' ? 'dv' : 'flat'

  fetch('data/p-same-room.json?v=1796378935').then(r => r.json()).then(data => {
    var games = data.games2013.playable.map(g => Object.assign({k: 'playable'}, g))
      .concat(data.games2013.demo.map(g => Object.assign({k: 'demo'}, g)))
    games.forEach(g => { g.key = g.title + '|2013'; g.side = 'game' })
    var dvs = data.dv1315
    dvs.forEach(d => { d.key = d.title + '|' + d.year; d.side = 'dv' })
    data.cards.forEach(c => {
      c.marks.forEach(m => { m.c = c; m.key = m.title + '|' + c.year })
      c.dv.forEach(d => { d.c = c; d.key = d.title + '|' + c.year })
    })

    controls.append('div.psr-toggle').appendMany('button', [[false, 'crops'], [true, 'full photos']])
      .text(d => d[1]).on('click', d => { d3.event.stopPropagation(); state.full = d[0]; toggle(); layout(true) })
    var leg = controls.append('div.psr-legend')
    leg.append('span').html('<i class="psr-lbox"></i>game')
    leg.append('span').html('<i class="psr-lbox dv"></i>data vis')
    leg.append('span.k').text('data vis made as software, as shown:')
    leg.append('span').html('<i class="psr-key dv fill"></i>operable')
    leg.append('span').html('<i class="psr-key dv"></i>running or screen')
    leg.append('span').html('<i class="psr-key flat"></i>print or video')
    function toggle(){ controls.selectAll('button').classed('on', d => d[0] == state.full) }
    toggle()

    var mobile, lastW = 0
    function render(){
      var W = root.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      mobile = W < 600
      root.classed('psr-mobile', mobile)
      root.classed('psr-mid', !mobile && W < 820)   // label, units and summary need ~806px side by side; tablets put the summary under them
      drawRows()
      drawCards()
    }

    // ---------- unit rows ----------
    function drawRows(){
      rowsEl.html('')
      var S = mobile ? 13 : 15, G = 3, GG = mobile ? 7 : 9
      var byTitle = d3.nest().key(d => d.title).entries(dvs)
      var ROWS = [
        {side: 'game', units: games, gap: (a, b) => a.k != b.k,
         lab: '<b>games</b> · Applied Design 2013 press kit',
         sum: '<span><i class="psr-key game fill"></i><b>' + data.games2013.playable.length + '</b> playable using controllers</span>'
           + '<span><i class="psr-key game"></i><b>' + data.games2013.demo.length + '</b> walkthroughs or demos</span>'},
        {side: 'dv', units: dvs, gap: (a, b) => a.title != b.title,
         lab: '<b>data vis made as software</b> · same three shows 2013–15',
         // the strips' encoding, so one legend reads for both: operable / running or screen / print or video
         sum: '<span><i class="psr-key dv fill"></i><b>' + dvs.filter(d => d.shown == 'operable').length + '</b> operable</span>'
           + ['dv', 'flat'].map(k => '<span class="t"><i class="psr-key ' + k + '"></i>' + byTitle.filter(g => kind(g.values[0].shown) == k)
             .map(g => g.key + ' ×' + g.values.length + ' ' + g.values[0].shown).join(' · ') + '</span>').join(' ')}]
      var row = rowsEl.appendMany('div.psr-row', ROWS).attr('class', r => 'psr-row ' + r.side)
      row.append('div.psr-rlab').html(r => r.lab)
        .on('mousemove', r => r.side == 'dv' && labTip()).on('mouseleave', hide)
        .on('click', r => { if (r.side == 'dv'){ d3.event.stopPropagation(); labTip() } })
      row.append('svg.psr-units').each(function(r){
        var x = 0
        r.units.forEach((u, i) => { if (i && r.gap(r.units[i - 1], u)) x += GG - G; u.ux = x; x += S + G })
        var svg = d3.select(this).at({width: x - G + 2, height: S + 2})
        svg.appendMany('rect.psr-u', r.units).attr('class', u => 'psr-u ' + (r.side == 'game' ? 'game ' + (u.k == 'playable' ? 'fill' : 'out')
          : {'dv fill': 'dv fill', dv: 'dv out', flat: 'dv flat'}[kind(u.shown)]))
          .at({x: u => u.ux + 1, y: 1, width: S, height: S})
        svg.on('mousemove', function(){ unitTip(r, d3.mouse(this)[0], S) }).on('mouseleave', hide)
          .on('click', function(){ d3.event.stopPropagation(); unitTip(r, d3.mouse(this)[0], S) })
      })
      row.append('div.psr-sum').html(r => r.sum)
    }

    // ---------- photo cards ----------
    var cards
    function drawCards(){
      cardsEl.html('')
      cards = cardsEl.appendMany('div.psr-card', data.cards)
      var frame = cards.append('div.psr-frame')
        .on('mousemove', function(c){ pickBox(c, d3.mouse(this)) }).on('mouseleave', hide)
        .on('click', function(c){ d3.event.stopPropagation(); pickBox(c, d3.mouse(this)) })
      frame.append('img').at({src: c => c.url, referrerpolicy: 'no-referrer', loading: 'lazy', alt: c => c.year + ' ' + c.show + ', ' + c.in, draggable: 'false'})
        .on('load', function(c){
          if (!this.naturalWidth || (this.naturalWidth == c.w && this.naturalHeight == c.h)) return
          c.w = this.naturalWidth; c.h = this.naturalHeight; layout(false)
        })
        .on('error', function(){ d3.select(this.parentNode.parentNode).st({display: 'none'}) })
      frame.appendMany('div.psr-box', c => c.marks).attr('class', m => 'psr-box ' + m.side)
      frame.appendMany('div.psr-chip', c => c.marks).attr('class', m => 'psr-chip ' + m.side)
        .html(m => m.part ? m.chip : '<b>' + m.chip + '</b>' + (m.note ? '<span>' + m.note + '</span>' : ''))
      cards.append('div.psr-cap')
        .html(c => '<b>' + c.year + '</b> · <a href="https://www.moma.org/calendar/exhibitions/' + c.show_id + '" target="_blank" rel="noopener">'
          + (mobile ? c.show_short : c.show) + '</a> · ' + c.in + ' · ' + c.credit)
      var strip = cards.append('div.psr-strip')
        .on('mousemove', function(c){ stripTip(c, d3.mouse(this)[0]) }).on('mouseleave', hide)
        .on('click', function(c){ d3.event.stopPropagation(); stripTip(c, d3.mouse(this)[0]) })
      var si = strip.appendMany('span.psr-si', c => c.dv)
      si.append('i').attr('class', d => 'psr-key ' + kind(d.shown))
      si.append('span.t').text(d => d.title)
      if (!mobile) si.append('span.h').text(d => d.shown)
      layout(false)
    }

    function layout(animate){
      if (!cards) return
      var W = cardsEl.node().getBoundingClientRect().width
      cards.classed('anim', animate).each(function(c){
        var f = state.full ? [0, 0, 1, 1] : c.crop, fw = f[2] - f[0], fh = f[3] - f[1]
        var H = W*fh*c.h/(fw*c.w), iw = W/fw, ih = iw*c.h/c.w
        var card = d3.select(this)
        card.select('.psr-frame').st({height: H})
        card.select('img').st({width: iw, height: ih, left: -f[0]*iw, top: -f[1]*ih})
        c.marks.forEach(m => { var b = m.box; m.px = [(b[0] - f[0])/fw*W, (b[1] - f[1])/fh*H, (b[2] - f[0])/fw*W, (b[3] - f[1])/fh*H] })
        card.selectAll('.psr-box').st({left: m => m.px[0], top: m => m.px[1], width: m => m.px[2] - m.px[0], height: m => m.px[3] - m.px[1]})
        // chips: on the box's top-left corner, just above it or just inside it; under it only to clear another chip.
        // A part's small box (label, controller, input pad) may also take its chip right-aligned or under it, to keep the
        // chip off a neighbouring box (at 390 the input pad's chip sat on Wind Map's screen, the own-label chip on Distellamap)
        var placed = []
        card.selectAll('.psr-chip').each(function(m){
          var cw = this.offsetWidth, ch = this.offsetHeight
          var best = null
          ;[m.px[1] - ch, m.px[1], m.px[3]].forEach((y, i) => [m.px[0], m.px[2] - cw].forEach((x, j) => {
            if (j && !m.part) return
            x = Math.max(0, Math.min(W - cw, x))
            y = Math.max(0, Math.min(H - ch, y))
            var r = [x, y, x + cw, y + ch]
            var cost = [0, 60, m.part ? 40 : 5000][i] + 30*j + d3.sum(placed, p => 20*area(r, p))
              + d3.sum(c.marks, o => { var a = area(r, o.px); return o != m ? (o.title == m.title ? .5 : 1)*a : 2*a*a/area(o.px, o.px) })   // hiding most of a small box costs most
            if (!best || cost < best.cost) best = {x: x, y: y, cost: cost, r: r}
          }))
          placed.push(best.r)
          m.chipXY = best
        }).st({left: m => m.chipXY.x, top: m => m.chipXY.y})
      })
      if (animate) setTimeout(() => cards.classed('anim', false), 600)
    }
    function area(a, b){ return Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))*Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])) }

    // ---------- hover: nearest item, never dropping between items ----------
    function pickBox(c, p){
      var best = null, bd = Infinity
      c.marks.forEach(m => {
        var dx = Math.max(m.px[0] - p[0], 0, p[0] - m.px[2]), dy = Math.max(m.px[1] - p[1], 0, p[1] - m.px[3])
        var d = Math.sqrt(dx*dx + dy*dy) || -1/((m.px[2] - m.px[0])*(m.px[3] - m.px[1]))   // inside two: the smaller box
        if (d < bd){ bd = d; best = m }
      })
      if (best) markTip(best)
    }
    function unitTip(r, mx, S){
      var u = r.units.reduce((a, b) => Math.abs(b.ux + S/2 - mx) < Math.abs(a.ux + S/2 - mx) ? b : a)
      if (r.side == 'game') gameTip(u)
      else dvTip(u, u.year, u.show)
    }
    function stripTip(c, mx){
      var best = null, bd = Infinity
      d3.select(cards.nodes()[data.cards.indexOf(c)]).selectAll('.psr-si').each(function(d){
        var a = this.offsetLeft, b = a + this.offsetWidth, dd = mx < a ? a - mx : mx > b ? mx - b : 0
        if (dd < bd){ bd = dd; best = d }
      })
      if (best) dvTip(best, c.year, c.show)
    }

    function lit(key){
      root.selectAll('.psr-u, .psr-box, .psr-chip, .psr-si').classed('lit', d => key != null && d && d.key == key)
    }
    function markTip(m){
      lit(m.key)
      showTip('<div class="psr-tip-k">' + m.c.year + ' · ' + m.c.show + '</div>'
        + '<div class="psr-tip-title">' + m.title_full + (m.part ? ' <span>· ' + m.part + '</span>' : '') + '</div>'
        + '<div class="psr-tip-sub">' + m.maker + ', ' + m.made + '</div>'
        + '<div class="psr-tip-how ' + m.side + '">' + m.how + '</div>'
        + '<div class="psr-tip-src">source: ' + m.src + '</div>'
        + (m.c.note ? '<div class="psr-tip-note">' + m.c.note + '</div>' : ''))
    }
    function gameTip(g){
      lit(g.key)
      showTip('<div class="psr-tip-k">2013 · Applied Design</div>'
        + '<div class="psr-tip-title">' + g.title + '</div>'
        + '<div class="psr-tip-sub">' + g.maker + ', ' + g.made + '</div>'
        + '<div class="psr-tip-how">' + (g.k == 'playable' ? 'playable using controllers' : 'presented as a walkthrough or demo') + '</div>'
        + '<div class="psr-tip-src">source: ' + data.games_src + ' (dates: its checklist)</div>')
    }
    function dvTip(d, year, show){
      lit(d.key)
      showTip('<div class="psr-tip-k">' + year + ' · ' + show + '</div>'
        + '<div class="psr-tip-title">' + d.title + '</div>'
        + '<div class="psr-tip-sub">' + d.maker + ', ' + d.made + '</div>'
        + '<div class="psr-tip-how dv">made as software; shown ' + (SHOWN[d.shown] || d.shown) + '</div>'
        + '<div class="psr-tip-src">made: ' + d.made_basis + '</div>'
        + '<div class="psr-tip-src">shown: ' + d.shown_basis + '</div>')
    }
    function labTip(){
      lit(null)
      showTip('<div class="psr-tip-title">' + dvs.length + ' showings, ' + dvs.filter(d => d.shown == 'operable').length + ' operable</div>'
        + '<div class="psr-tip-sub">' + d3.nest().key(d => d.year + ' · ' + d.show).entries(dvs).map(g => g.key).sort().join('<br>') + '</div>'
        + data.dv1315_uncounted.map(u => '<div class="psr-tip-src">not counted: ' + u.title + ', ' + u.year + " (inferred from the show's artist list; no gallery record)</div>").join(''))
    }

    function showTip(html){
      tip.html(html).classed('tooltip-hidden', false).classed('psr-tip', true)
      place()
    }
    function place(){
      var e = d3.event; if (!e || e.pageX == null) return
      tip.st({left: 0})   // measure unsqueezed: near the right edge the old left shrinks the box to fit
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var tp = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) tp = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: tp})
    }
    function hide(){
      lit(null)
      tip.classed('tooltip-hidden', true).classed('psr-tip', false)
    }

    render()
    d3.select(window).on('resize.psr', render)
    d3.select('body').on('click.psr', () => { if (tip.classed('psr-tip')) hide() })   // leave other views' tooltips alone
  })
}
