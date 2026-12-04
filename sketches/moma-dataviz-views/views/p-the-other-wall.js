// p-the-other-wall: a gallery-wall elevation with one bay per year made. The 2008–2025 bays hang the field's most-listed data-vis
// works of that year (top 3 by prize lists, then top prizes, then all listings; ties to 6): the #1 full size, the rest half size
// beneath it; a navy frame = MoMA owns it; a typographic card under each image shows while it loads or if it fails. 'before 2008' and
// '2026' are MoMA-only and hatched (6 and 0 prize works); a faint hatch marks years with under 20 prize works. Under each bay: year,
// #1 title, and one square per showing, in the 17 MoMA themed shows of 2008–2026 that hung data vis, of a piece made that year
// (filled = owned, outlined = loan, dashed + 0 = none).
// Toggles cross-fade the frames: all prize lists / open lists / journalism awards. Hover picks the nearest frame or square in the bay
// under the pointer; click opens the frame's link. Below 600px: a 3-column grid of the #1 frames; a tap opens that year's picks
// in a drawer under its row.
// Data: data/p-the-other-wall.json (data/build_p-the-other-wall.py).
window.views = window.views || {}
window.views['p-the-other-wall'] = function(sel){
  var STATES = [['all', 'all prize lists'], ['open', 'open lists'], ['journalism', 'journalism awards']]
  var TYPE = {newsroom: 'newsroom staff', studio: 'studio or freelancer', academic: 'academic or lab', artist: 'artist',
    'gov-ngo': 'government or NGO', other: 'company, technologist or unknown'}
  var THIN = 20, PITCH = 9, SQ = 7, FADE = 300
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
  var state = 'all'

  var root = sel.append('div.pow')
  root.append('h3').text('The most-listed data vis by year made, and the data vis MoMA’s themed shows hung')
  var ctl = root.append('div.pow-ctl')
  var readout = root.append('div.pow-read')
  var legend = root.append('div.pow-leg')
  var wall = root.append('div.pow-wall')
  var source = root.append('div.pow-src')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/p-the-other-wall.json?v=1796383051').then(r => r.json()).then(data => {
    var bays = data.years
    var NAME = {}, LIST = data.lab
    data.src.forEach(s => NAME[s.key] = s.name)
    var inState = k => state == 'all' || (data.src.find(s => s.key == k) || {}).group == state
    bays.forEach((b, i) => {
      b.i = i
      b.field = typeof b.y == 'number' && b.y >= 2008 && b.y <= 2025
      b.label = b.y == '<2008' ? 'before 2008' : String(b.y)
      b.moma.forEach(m => m.b = b)
    })

    var btn = ctl.append('div.pow-toggle').appendMany('button', STATES).text(d => d[1])
      .on('click', d => { if (state == d[0]) return; state = d[0]; update(true) })

    // legend: frames, MoMA's squares, the thin-list hatch (its counts follow the toggle)
    var LEG = [['frame', 'most-listed (top 3 + ties, up to 6)'],['moma', 'MoMA owns'], ['owned', 'MoMA showing, owned'], ['loan', 'MoMA showing, loan'], ['thin', '']]
    var li = legend.appendMany('span', LEG).attr('class', d => 'pow-li pow-li-' + d[0])
    li.each(function(d){
      var s = d3.select(this)
      if (d[0] == 'thin') return s.append('i.pow-sw-thin')
      var svg = s.append('svg').at({width: d[0] == 'frame' || d[0] == 'moma' ? 16 : 8, height: 12})
      if (d[0] == 'frame' || d[0] == 'moma'){
        var m = d[0] == 'moma'
        svg.append('rect').at({x: m ? 1 : .5, y: m ? 1 : .5, width: m ? 14 : 15, height: m ? 10 : 11, fill: '#fff', stroke: m ? '#1d3557' : '#9aa0a6', strokeWidth: m ? 2 : 1})
        svg.append('rect').at({x: 3.5, y: 3.5, width: 9, height: 5, fill: '#b9bec3'})
      } else svg.append('rect').at({x: d[0] == 'loan' ? .5 : 0, y: d[0] == 'loan' ? 3.5 : 3, width: d[0] == 'loan' ? 6 : 7, height: d[0] == 'loan' ? 6 : 7,
        fill: d[0] == 'loan' ? '#fff' : '#1d3557', stroke: d[0] == 'loan' ? '#1d3557' : 'none'})
    })
    li.append('span').text(d => d[1])

    // source line: each list's first–last year made, grouped by toggle; then the rank rule and the squares' source
    var grp = g => data.src.filter(s => s.group == g).map(s => s.name + ' ' + s.first + '–' + s.last).join(' · ')
    source.text('Lists by year made. Open lists: ' + grp('open') + '. Journalism awards: ' + grp('journalism') + '. All prize lists adds '
      + grp('all') + '. Rank within a year: prize lists, then top prizes (gold, winner, Best of Show), then all listings incl. shortlists. '
      + 'Squares: data-vis pieces shown in 17 MoMA themed shows, 2008–2026, by year made.')

    var G = null, lastW = 0, rows, rowSel, baySel, picked = null, lastTap = null, openB = null

    function render(){
      var W = Math.floor(wall.node().getBoundingClientRect().width)
      if (!W || W == lastW) return
      lastW = W
      var mobile = W < 600, per = W >= 900 ? 10 : mobile ? 3 : 7
      var g = G = {mobile: mobile, per: per, bw: W/per}
      g.fw = Math.round(Math.min(mobile ? 132 : 96, g.bw - 10)); g.fh = Math.round(g.fw*.75)
      g.sw = Math.floor((g.fw - 5)/2); g.sh = Math.round(g.sw*.75)
      g.T = mobile ? 8 : 10; g.B = mobile ? 8 : 12
      g.cols = Math.max(1, Math.floor((g.bw - 8 + 2)/PITCH))
      rows = d3.range(Math.ceil(bays.length/per)).map(r => bays.slice(r*per, r*per + per))
      rows.forEach((row, r) => {
        // the wall is as tall as the fullest bay in the row under any toggle, so switching never moves it
        var ns = mobile ? 0 : d3.max(row, b => d3.max(STATES, s => Math.ceil(Math.max(0, b.picks[s[0]].length - 1)/2)))
        row.wallH = g.T + g.fh + (ns ? 6 + ns*g.sh + (ns - 1)*5 : 0) + g.B
        row.forEach(b => { b.row = r; b.wallH = row.wallH })
      })
      wall.html('').classed('pow-mobile', mobile)
      rowSel = wall.appendMany('div.pow-row', rows)
      baySel = rowSel.appendMany('div.pow-bay', r => r).st({width: g.bw + 'px'})
        .classed('pow-only', b => !b.field)
        .each(function(b){ b.sel = d3.select(this) })
      var wp = baySel.append('div.pow-w').st({height: b => b.wallH + 'px'})
      wp.filter(b => !b.field).append('div.pow-hatch')
      wp.filter(b => b.field).append('div.pow-thin')
      wp.filter(b => !b.field).append('div.pow-hl').append('span')
      wp.append('div.pow-fl')
      var lab = baySel.append('div.pow-l')
      lab.append('div.pow-y').text(b => b.label)
      if (!mobile) lab.append('div.pow-t').attr('dir', 'auto')
      lab.append('div.pow-m').each(function(b){ squares(d3.select(this), b) })

      baySel.on('mousemove', function(b){ hover(pickAt(b, d3.mouse(this))) })
        .on('click', function(b){ click(b, pickAt(b, d3.mouse(this))) })
      wall.on('mouseleave', hide)
      bays.forEach(b => b.items = [])
      if (!mobile) openB = null
      update(false)
      // squares' origin in bay coordinates, for the nearest-square pick
      baySel.each(function(b){
        var br = this.getBoundingClientRect(), sr = b.sel.select('.pow-m svg').node().getBoundingClientRect()
        b.sqX = sr.left - br.left; b.sqY = sr.top - br.top
      })
    }

    function squares(div, b){
      var n = b.moma.length, svg = div.append('svg')
      if (!n){
        svg.at({width: 30, height: SQ + 1})
        svg.append('rect.pow-sq0').at({x: .5, y: .5, width: SQ - 1, height: SQ - 1})
        svg.append('text.pow-sq0t').at({x: SQ + 4, y: SQ - .5}).text('0')
        return
      }
      var c = G.cols
      svg.at({width: Math.min(n, c)*PITCH - 2, height: Math.ceil(n/c)*PITCH - 2})
      b.sq = svg.appendMany('rect.pow-sq', b.moma)
        .classed('loan', m => !m.owned)
        .at({x: (m, i) => (i % c)*PITCH + (m.owned ? 0 : .5), y: (m, i) => Math.floor(i/c)*PITCH + (m.owned ? 0 : .5),
          width: m => m.owned ? SQ : SQ - 1, height: m => m.owned ? SQ : SQ - 1})
    }

    // frame slots in a bay: #1 on top, the rest half size in pairs beneath it (an odd last one centred); phones hang the #1 only
    function slots(n){
      var g = G, out = [{x: Math.round((g.bw - g.fw)/2), y: g.T, w: g.fw, h: g.fh, big: true}]
      if (g.mobile) return out
      var x0 = Math.round((g.bw - (2*g.sw + 5))/2), ns = n - 1
      for (var j = 0; j < ns; j++){
        var r = Math.floor(j/2), c = j % 2, alone = c == 0 && j == ns - 1
        out.push({x: alone ? Math.round((g.bw - g.sw)/2) : x0 + c*(g.sw + 5), y: g.T + g.fh + 6 + r*(g.sh + 5), w: g.sw, h: g.sh})
      }
      return out.slice(0, Math.max(1, n))
    }

    function hang(b, animate){
      var ps = b.picks[state], sl = slots(ps.length)
      b.items = (G.mobile ? ps.slice(0, 1) : ps).map((p, i) => ({p: p, i: i, s: sl[i], b: b, k: p.w + '|' + i}))
      var fr = b.sel.select('.pow-fl').selectAll('a.pow-fr').data(b.items, d => d.k)
      fr.exit().classed('gone', true).transition().duration(animate ? FADE : 0).style('opacity', 0).remove()
      var en = fr.enter().append('a.pow-fr')
        .attr('class', d => 'pow-fr ' + (d.s.big ? 'big' : 'small') + (d.p.moma ? ' moma' : ''))
        .at({href: d => d.p.link || null, target: '_blank', rel: 'noopener'})
        .st({left: d => d.s.x + 'px', top: d => d.s.y + 'px', width: d => d.s.w + 'px', height: d => d.s.h + 'px', opacity: animate ? 0 : 1})
      en.each(function(d){ fill(d3.select(this), d.p, d.s.big) })
      if (animate) en.transition().duration(FADE).style('opacity', 1)
      // kept frames (and ones caught mid-exit by a quick second switch) slide to their slot at full opacity
      fr.classed('gone', false).transition().duration(animate ? FADE : 0)
        .st({left: d => d.s.x + 'px', top: d => d.s.y + 'px', width: d => d.s.w + 'px', height: d => d.s.h + 'px', opacity: 1})
    }
    // the typographic card sits under the image, so a frame is never blank while its image loads or if it fails
    function fill(a, p, big){
      card(a, p, big)
      if (p.img) a.append('img').at({alt: '', referrerpolicy: 'no-referrer', loading: 'lazy', src: p.img})
        .on('load', function(){ this.style.opacity = 1 }).on('error', function(){ this.remove() })
      if (p.moma) a.append('span.pow-tag').text('MoMA')
    }
    function card(a, p, big){
      var c = a.append('div.pow-card')
      c.append('div.pow-ct').at({dir: 'auto', lang: 'en'}).text(p.t)
      if (big) c.append('div.pow-cm').text(p.m)
    }

    function update(animate){
      btn.classed('on', d => d[0] == state)
      readout.text(data.read[state] + ' · ' + data.read.moma)
      var thin = bays.filter(b => b.field && b.n_prize[state] < THIN)
      legend.select('.pow-li-thin').st({display: thin.length ? null : 'none'})
        .select('span:last-child').text('lists thin (' + thin.map(b => b.n_prize[state]).join(', ') + ' prize works)')
      bays.forEach(b => hang(b, animate))
      baySel.select('.pow-thin').classed('on', b => b.n_prize[state] < THIN)
      baySel.select('.pow-hl span').text(b => b.n_prize[state] + ' prize works')
      baySel.select('.pow-t').each(function(b){
        var el = d3.select(this), t = b.picks[state].length ? b.picks[state][0].t : ''
        if (el.text() == t) return el.interrupt().style('opacity', null)
        if (!animate) return el.interrupt().style('opacity', null).text(t)
        el.interrupt().transition().duration(FADE/2).style('opacity', 0)
          .on('end', () => el.text(t).transition().duration(FADE/2).style('opacity', 1))
      })
      if (picked) hide()
      if (openB) openDrawer(openB, true)
    }

    // ---- hover: the nearest frame on the wall part of the bay under the pointer, else the nearest square under it, else the bay
    function pickAt(b, m){
      var x = m[0], y = m[1], best = null, bd = Infinity
      if (y < b.wallH + 6){
        b.items.forEach(it => {
          var s = it.s, dx = Math.max(s.x - x, 0, x - s.x - s.w), dy = Math.max(s.y - y, 0, y - s.y - s.h), dd = dx*dx + dy*dy
          if (dd < bd){ bd = dd; best = it }
        })
        return best ? {kind: 'frame', d: best, b: b} : {kind: 'bay', d: b, b: b}
      }
      bd = PITCH*.75
      b.moma.forEach((q, i) => {
        var cx = b.sqX + (i % G.cols)*PITCH + SQ/2, cy = b.sqY + Math.floor(i/G.cols)*PITCH + SQ/2
        var dd = Math.max(Math.abs(x - cx), Math.abs(y - cy))
        if (dd < bd){ bd = dd; best = q }
      })
      return best ? {kind: 'sq', d: best, b: b} : {kind: 'bay', d: b, b: b}
    }
    function hover(p){
      if (picked && picked.d === p.d && !tip.classed('tooltip-hidden')) return place()
      unmark()
      picked = p
      if (p.kind == 'frame'){
        p.b.sel.selectAll('a.pow-fr').filter(d => d === p.d).classed('on', true)
        frameTip(p.d)
      } else if (p.kind == 'sq'){
        p.b.sq.classed('on', q => q === p.d).classed('same', q => q !== p.d && q.unit == p.d.unit)
        sqTip(p.d)
      } else {
        p.b.sel.classed('hov', true)
        bayTip(p.b)
      }
    }
    function click(b, p){
      d3.event.stopPropagation()   // other views hide the shared tooltip on any body click
      if (p.kind != 'frame') return hover(p)
      if (G.mobile){ d3.event.preventDefault(); hide(); return openDrawer(b) }
      var onFrame = d3.event.target.closest && d3.event.target.closest('a.pow-fr')
      if (!hoverable && lastTap !== p.d.p){ d3.event.preventDefault(); lastTap = p.d.p; return hover(p) }
      lastTap = null
      if (!onFrame && p.d.p.link) window.open(p.d.p.link, '_blank', 'noopener')
    }
    function unmark(){
      if (!baySel) return
      baySel.selectAll('a.pow-fr.on').classed('on', false)
      baySel.classed('hov', false)
      bays.forEach(b => b.sq && b.sq.classed('on', false).classed('same', false))
    }
    function hide(){
      unmark()
      picked = null
      if (tip.classed('pow-tip')) tip.classed('tooltip-hidden', true).classed('pow-tip', false)   // leave other views' tooltips alone
    }

    var listWords = l => (LIST[l[0]] || l[0]) + ' ' + l[1]
    function listLine(ls){
      var n = {}, order = []
      ls.forEach(l => { var w = listWords(l); if (!n[w]) order.push(w); n[w] = (n[w] || 0) + 1 })
      return order.map(w => esc(w) + (n[w] > 1 ? ' ×' + n[w] : '')).join(' · ')
    }
    var rankOf = (it, b) => 1 + b.picks[state].filter(q => cmp(q.k, it.p.k) > 0).length
    var cmp = (a, c) => { for (var i = 0; i < a.length; i++) if (a[i] != c[i]) return a[i] - c[i]; return 0 }
    function frameTip(it){
      var p = it.p, b = it.b
      var pz = p.lists.filter(l => l[2]), sh = p.lists.filter(l => !l[2])
      showTip((p.img ? '<img class="pow-tip-img" src="' + esc(p.img) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="pow-tt" dir="auto">' + esc(p.t) + '</div>'
        + '<div class="pow-ts" dir="auto">' + esc(p.m) + '</div>'
        + '<div class="pow-tr">made ' + p.y + ' · ' + (TYPE[p.type] || p.type) + '</div>'
        + '<div class="pow-tr">' + listLine(pz) + '</div>'
        + (sh.length ? '<div class="pow-tr pow-tsh">shortlists: ' + listLine(sh) + '</div>' : '')
        + '<div class="pow-tr pow-trk">#' + rankOf(it, b) + ' of ' + b.n_prize[state] + ' prize works made in ' + p.y
          + (p.nt > 1 ? ' (tied with ' + (p.nt - 1) + ')' : '') + ' · ' + p.k[0] + ({all: ' prize list', open: ' open list', journalism: ' journalism award'})[state] + (p.k[0] > 1 ? 's' : '')
          + (p.k[1] ? ' · ' + p.k[1] + ' top prize' + (p.k[1] > 1 ? 's' : '') : '') + '</div>'
        + (p.moma ? '<div class="pow-tr pow-town">MoMA owns · acquired ' + p.moma.acq + '</div>' : '')
        + (p.note ? '<div class="pow-tr pow-tsh">' + esc(p.note) + '</div>' : ''))
    }
    function sqTip(q){
      showTip('<div class="pow-tt">' + esc(q.t) + '</div>'
        + '<div class="pow-ts">made ' + q.made + '</div>'
        + '<div class="pow-tr">' + esc(q.show) + ', ' + q.sy + '</div>'
        + '<div class="pow-tr ' + (q.owned ? 'pow-town' : '') + '">' + (q.owned ? 'owned' : 'loan') + '</div>'
        + (q.ev ? '<div class="pow-tr pow-tsh">' + ({inferred: 'inferred from the show’s artist list', catalogue: 'known from the exhibition catalogue'}[q.ev] || q.ev) + '</div>' : ''))
    }
    function bayTip(b){
      var cov = b.cov.filter(c => inState(c[0])), n = b.n_prize[state], no = b.moma.filter(q => q.owned).length
      var lists = cov.filter(c => c[1]).map(c => esc(NAME[c[0]] || c[0]) + ' ' + c[1])
      var shortOnly = cov.filter(c => !c[1]).map(c => esc(NAME[c[0]] || c[0]) + ' ' + c[2])
      var running = data.src.filter(s => inState(s.key) && (b.y == '<2008' ? s.first < 2008 : s.first <= b.y && s.last >= b.y))
      var made = b.y == '<2008' ? 'before 2008' : 'in ' + b.y
      showTip('<div class="pow-tt">' + b.label + '</div>'
        + '<div class="pow-tr">' + n + ' prize work' + (n == 1 ? '' : 's') + ' made ' + made
          + ' · ' + STATES.find(s => s[0] == state)[1] + (lists.length ? ': ' + lists.join(' · ') : '') + '</div>'
        + (shortOnly.length ? '<div class="pow-tr pow-tsh">shortlists only: ' + shortOnly.join(' · ') + '</div>' : '')
        + (!b.field ? '<div class="pow-tr pow-tsh">' + (running.length ? 'lists running: ' + running.map(s => esc(s.name) + ' ' + s.first + '–' + s.last).join(' · ')
          : 'no list covers work made ' + made) + '</div>' : '')
        + '<div class="pow-tr pow-town">' + b.moma.length + ' MoMA showing' + (b.moma.length == 1 ? '' : 's')
          + (b.moma.length ? ' · ' + no + ' owned, ' + (b.moma.length - no) + ' loan' + (b.moma.length - no == 1 ? '' : 's') : '') + '</div>')
    }
    function showTip(html){
      tip.html(html).classed('tooltip-hidden', false).classed('pow-tip', true)
      tip.select('img').on('load', place)
      place()
    }
    // re-run on the tooltip image's load (d3.event is then the load event), so keep the last pointer event
    var lastE = null
    function place(){
      var e = d3.event && d3.event.pageX != null ? (lastE = d3.event) : lastE
      if (!e) return
      tip.st({left: 0})   // measure unsqueezed: near the right edge the old left shrinks the box to fit
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: top})
    }

    // ---- phones: a tapped #1 opens its year's picks in a drawer under the grid row
    function openDrawer(b, keep){
      wall.selectAll('.pow-drawer').remove()
      baySel.classed('open', false)
      if (!keep && openB === b){ openB = null; return }
      openB = b
      b.sel.classed('open', true)
      var rowNode = rowSel.filter(r => r === rows[b.row]).node()
      var dr = d3.select(wall.node().insertBefore(document.createElement('div'), rowNode.nextSibling)).attr('class', 'pow-drawer')
      var head = dr.append('div.pow-dh')
      head.append('b').text(b.label)
      head.append('span').text(b.n_prize[state] + ' prize works · ' + STATES.find(s => s[0] == state)[1])
      head.append('button').text('×').on('click', () => { d3.event.stopPropagation(); openDrawer(b) })
      var it = dr.appendMany('div.pow-di', b.picks[state])
      it.append('a.pow-fr.small.pow-dthumb').classed('moma', p => p.moma)
        .at({href: p => p.link || null, target: '_blank', rel: 'noopener'})
        .each(function(p){ fill(d3.select(this), p, false) })
      var tx = it.append('div.pow-dt')
      tx.append('a.pow-dtt').at({href: p => p.link || null, target: '_blank', rel: 'noopener', dir: 'auto'}).text(p => (1 + b.picks[state].filter(q => cmp(q.k, p.k) > 0).length) + '. ' + p.t)   // ties share a number
      tx.append('div.pow-dtm').text(p => p.m + ' · ' + (TYPE[p.type] || p.type))
      tx.append('div.pow-dtl').html(p => listLine(p.lists.filter(l => l[2])))
      tx.filter(p => p.moma).append('div.pow-dto').text(p => 'MoMA owns · acquired ' + p.moma.acq)
    }

    render()
    d3.select(window).on('resize.pow', render)
    d3.select('body').on('click.pow', hide)
  })
}
