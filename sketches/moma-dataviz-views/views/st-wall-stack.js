// st-wall-stack: rerun wall. One column per themed show with a data-vis work (toggle adds maps & chip plots), in time
// order; one row per work, so a work sits on the same row in every show it is in. First showing = navy border + NEW,
// later ones = same card faded with a black R2, R3 ... badge. Gray border = show without Antonelli. Thumbnails hotlinked.
// Data: data/st-wall-stack.json, built by data/build_st-wall-stack.py.
window.views = window.views || {}
window.views['st-wall-stack'] = function(sel){
  var NAVY = '#1d3557'
  var root = sel.append('div.sws')
  root.append('h3').text('MoMA’s data-vis shows, 2008–2026')
  var toggle = root.append('div.sws-toggle')
  var scroll = root.append('div.sws-scroll')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {tiers: 'dv'}
  var short = t => t.split(/: | \(/)[0].replace(/^Design and the /, '').replace(/^Architecture and Justice.*/, 'Million Dollar Blocks')
  var surname = n => n.split(' ').slice(-1)[0]

  fetch('data/st-wall-stack.json?v=1796366956').then(r => r.json()).then(data => {
    toggle.appendMany('button', [['dv', 'data vis'], ['all', '+ maps & chip plots']]).text(d => d[1])
      .on('click', d => { state.tiers = d[0]; lastW = 0; render() })
    var lastW = 0
    function render(){
      toggle.selectAll('button').classed('on', d => d[0] == state.tiers)
      var width = scroll.node().getBoundingClientRect().width
      if (!width || width == lastW) return
      lastW = width

      var rows = data.rows.filter(d => state.tiers == 'all' || d.tier == 'dv')
      var ids = new Set(); rows.forEach(r => r.shows.forEach(s => ids.add(s)))
      var cols = data.cols.filter(c => ids.has(c.id))
      var ci = {}; cols.forEach((c, i) => { ci[c.id] = i; c.nNew = 0; c.nRe = 0 })
      rows.forEach(r => { r.first = ci[r.shows[0]]; r.n = r.shows.length })
      rows.sort((a, b) => a.first - b.first || b.n - a.n || d3.ascending(a.title, b.title))
      rows.forEach((r, i) => {
        r.i = i
        r.cards = r.shows.map((s, k) => {
          var c = cols[ci[s]]; k ? c.nRe++ : c.nNew++
          return {r: r, c: c, k: k, col: ci[s]}
        })
      })

      var GAP = width < 600 ? 2 : 3
      var colW = Math.max(18, Math.floor((width - GAP*(cols.length - 1))/cols.length)), tiny = colW < 40
      // cards shrink so the body stays near 560px tall; object-fit: cover crops the thumbnails
      var cardH = Math.min(Math.round(colW*(tiny ? .9 : .72)), Math.max(14, Math.floor(560/rows.length) - GAP))
      var HEAD = tiny ? 104 : 70, rowH = cardH + GAP
      var totalW = cols.length*colW + (cols.length - 1)*GAP
      var x = i => i*(colW + GAP), y = i => HEAD + i*rowH
      var bodyH = rows.length*rowH
      var maxN = d3.max(cols, c => c.nNew + c.nRe)

      scroll.html('')
      // under 18px the NEW / R badges drop: the navy border already marks a debut
      var wall = scroll.append('div.sws-wall').st({width: totalW, height: HEAD + bodyH + 40}).classed('tiny', tiny).classed('nobadge', cardH < 18)

      var head = wall.appendMany('div.sws-head', cols).st({left: (d, i) => x(i), width: colW, height: HEAD - 6})
        .classed('other', d => !d.antonelli)
      head.append('div.sws-year').text(d => d.y)
      head.append('div.sws-show').text(d => short(d.title)).attr('title', d => d.title)
      head.append('div.sws-cur').text(d => d.curators.map(surname).join(', ') || 'curator unknown')

      // a faint rail from first to last showing so each rerun run reads as one line
      wall.appendMany('div.sws-rail', rows.filter(r => r.n > 1))
        .st({left: r => x(r.first) + colW/2, top: r => y(r.i) + cardH/2, width: r => x(r.cards[r.n - 1].col) - x(r.first)})

      var card = wall.appendMany('div.sws-card', d3.merge(rows.map(r => r.cards)))
        .st({left: d => x(d.col), top: d => y(d.r.i), width: colW, height: cardH})
        .classed('new', d => !d.k).classed('re', d => d.k).classed('other', d => !d.c.antonelli)
      card.filter(d => d.r.img).append('img')
        .at({src: d => d.r.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''})
        .on('error', function(){ var c = d3.select(this.parentNode); d3.select(this).remove(); typeset(c) })
      typeset(card.filter(d => !d.r.img))
      card.filter(d => !d.k).append('span.sws-new').text('NEW')
      card.filter(d => d.k).append('span.sws-r').text(d => 'R' + (d.k + 1))

      // count line: new vs reruns, two short bars
      var foot = wall.appendMany('div.sws-foot', cols).st({left: (d, i) => x(i), top: HEAD + bodyH + 4, width: colW})
      var bw = n => Math.max(n ? 2 : 0, n/maxN*colW*.35)
      ;[['nNew', 'new'], ['nRe', 're']].forEach(k => {
        var line = foot.append('div.sws-count.' + k[1])
        line.append('i').st({width: d => bw(d[k[0]])})
        line.append('span').text(d => d[k[0]] + (tiny ? '' : k[1] == 'new' ? ' new' : ' R'))
      })

      // hover: one transparent layer over the wall. Over the headers = that show, elsewhere = the nearest card, so gaps between
      // cards never drop the tooltip; it hides only when the pointer leaves the wall. Taps pick the same way.
      var cards = card.data(), picked = null
      var pick = () => {
        var m = d3.mouse(wall.node()), p
        if (m[1] < HEAD) p = cols[Math.max(0, Math.min(cols.length - 1, Math.floor(m[0]/(colW + GAP))))]
        else {
          var bd = Infinity
          cards.forEach(d => {
            var dx = m[0] - x(d.col) - colW/2, dy = m[1] - y(d.r.i) - cardH/2, dd = dx*dx + dy*dy
            if (dd < bd){ bd = dd; p = d }
          })
        }
        if (p !== picked || tooltip.classed('tooltip-hidden')){ picked = p; p.r ? over(p) : overCol(p) } else moveTip()
      }
      // click stops propagation: other views hide the shared tooltip on any body click
      wall.append('div.sws-ov').on('mousemove', pick).on('click', () => { d3.event.stopPropagation(); pick() })
        .on('mouseleave', () => { picked = null; out() })

      function overCol(c){
        wall.classed('hovering', true)
        card.classed('lit', e => e.c == c)
        wall.selectAll('.sws-rail').classed('lit', false)
        head.classed('lit', e => e == c)
        tooltip.html('<div class="bdl-tip-title">' + c.y + ' ' + c.title + '</div>'
          + '<div class="bdl-tip-sub">' + (c.curators.join(', ') || 'curator unknown') + '</div>'
          + '<div class="bdl-tip-sub">' + c.nNew + ' new · ' + c.nRe + ' rerun' + (c.nRe == 1 ? '' : 's') + '</div>'
        ).classed('tooltip-hidden', false).classed('bdl-tip', true)
        moveTip()
      }
      function typeset(c){ c.append('div.sws-type').text(d => tiny ? d.r.title.replace(/^\W+/, '').slice(0, 2) : d.r.title) }
      function over(d){
        wall.classed('hovering', true)
        card.classed('lit', e => e.r == d.r)
        wall.selectAll('.sws-rail').classed('lit', r => r == d.r)
        head.classed('lit', c => d.r.shows.includes(c.id))
        tooltip.html(
          (d.r.img ? '<img class="bdl-tip-img" src="' + d.r.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
          + '<div class="bdl-tip-title">' + d.r.title + '</div>'
          + '<div class="bdl-tip-sub">' + d.r.artist.slice(0, 120) + (d.r.made ? ', ' + d.r.made : '') + (d.r.acq ? ' · acquired ' + d.r.acq : '') + '</div>'
          + d.r.cards.map(e => '<div class="bdl-tip-show' + (e.c.antonelli ? ' w' : '') + '">' + e.c.y + ' ' + e.c.title
            + (e.k ? ' <span>R' + (e.k + 1) + '</span>' : ' <span>new</span>') + '</div>').join('')
        ).classed('tooltip-hidden', false).classed('bdl-tip', true)
        tooltip.select('img').on('load', moveTip)
        moveTip()
      }
      function out(){
        wall.classed('hovering', false)
        card.classed('lit', false); head.classed('lit', false); wall.selectAll('.sws-rail').classed('lit', false)
        tooltip.classed('tooltip-hidden', true).classed('bdl-tip', false)
      }
    }
    render()
    d3.select(window).on('resize.sws', render)
  })

  function moveTip(){
    var e = d3.event; if (!e || e.pageX == null) return
    var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
}
