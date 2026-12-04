// p-newsroom-share: the share of works made by newsroom staff (story/J_credit.py's staff-made rule), one row per prize or
// best-of list (gray) and per MoMA data-vis population (navy). Dot = share, whisker = Wilson 95% interval, hollow tick = share
// made by or for a publication. The toggle counts The Pudding's works as a studio's; the field rows that holds for move.
// Hover or tap a row: counts, interval and a 6×4 mosaic of sampled works (navy outline = newsroom staff, dashed = made for a
// publication, gray = no image). Data: data/p-newsroom-share.json (data/build_p-newsroom-share.py).
window.views = window.views || {}
window.views['p-newsroom-share'] = function(sel){
  var NAVY = '#1d3557', FIELD = '#5f6368', FIELD_SUB = '#959ca3'
  var fmt = d3.format(',')
  var pc = v => v > 0 && v < .01 ? (v*100).toFixed(1) : String(Math.round(v*100))
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
  var state = {pud: 'newsroom'}

  var root = sel.append('div.pns')
  root.append('h3').text('Made in a newsroom: prize lists vs. MoMA')
  var controls = root.append('div.pns-controls')
  var legend = root.append('div.pns-legend')
  var chart = root.append('div.pns-chart')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/p-newsroom-share.json?v=1796377962').then(r => r.json()).then(data => {
    var rows = data.rows.filter(d => !d.hidden)
    var BLOCKS = [{key: 'field', title: 'Prize and best-of lists'}, {key: 'moma', title: 'MoMA'}]
    BLOCKS.forEach(b => b.rows = rows.filter(d => d.block == b.key))
    var cur = d => state.pud == 'studio' && d.alt ? d.alt : d
    var color = d => d.block == 'moma' ? NAVY : d.indent ? FIELD_SUB : FIELD

    var btns = controls.append('div.pns-toggle').appendMany('button', [['newsroom', 'Pudding = newsroom'], ['studio', 'Pudding = studio']])
      .text(d => d[1]).on('click', d => { if (state.pud != d[0]){ state.pud = d[0]; update(true) } })

    var li = legend.appendMany('span', [['dot', 'made by newsroom staff'], ['ci', '95% interval'], ['pub', 'made by or for a publication']])
    li.append('svg').at({width: d => d[0] == 'ci' ? 22 : 12, height: 14}).each(function(d){
      var g = d3.select(this).append('g').translate([d[0] == 'ci' ? 11 : 6, 7])
      if (d[0] == 'dot') g.append('circle.pns-dot').at({r: 4.5, fill: FIELD})
      if (d[0] == 'ci') g.append('path.pns-whisk').at({d: 'M-10,0H10', stroke: FIELD})
      if (d[0] == 'pub') g.append('rect.pns-pubtick').at({x: -2, y: -6.5, width: 4, height: 13, stroke: FIELD})
    })
    li.append('span').text(d => d[1])

    var lastW = 0, x, mobile, svg, rowSel, RH, picked = null, dwell
    function render(){
      var W = chart.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      // desktop: a label column as wide as the longest label, then one panel per block; phones (or a column over a third of
      // the width): each label on its own line over a thin panel strip
      var need = labelWidth() + 14
      mobile = W < 600 || need > W*.34
      var LW = mobile ? 0 : Math.ceil(need), R = mobile ? 14 : 20
      x = d3.scaleLinear().domain([0, 1]).range([LW + (mobile ? 6 : 10), W - R])
      var LH = 13, DH = mobile ? 17 : 22, BT = 24, AX = 22, GAP = 16
      RH = mobile ? LH + DH + 4 : DH
      var y = 0
      BLOCKS.forEach((b, bi) => {
        b.ty = y + 15; y += BT
        b.top = y
        b.rows.forEach((d, i) => {
          d.y0 = y + (mobile ? 0 : 4) + i*RH
          d.cy = mobile ? d.y0 + LH + DH/2 : d.y0 + RH/2
          d.hy = mobile ? d.y0 + (LH + DH)/2 : d.cy
        })
        y += b.rows.length*RH + (mobile ? -4 : 8)
        b.bottom = y
        b.ay = y + 14; y += AX
        if (bi < BLOCKS.length - 1) y += GAP
      })
      var H = y, TICKS = [0, .25, .5, .75, 1], px0 = x(0) - (mobile ? 5 : 8), px1 = x(1) + (mobile ? 5 : 8)

      chart.html('')
      picked = null
      svg = chart.append('svg').at({width: W, height: H}).classed('pns-mobile', mobile)
      var bl = svg.appendMany('g.pns-block', BLOCKS)
      bl.append('text.pns-btitle').classed('moma', b => b.key == 'moma').at({x: 0, y: b => b.ty}).text(b => b.title)
      bl.each(function(b){
        var g = d3.select(this)
        if (!mobile){
          g.append('rect.pns-panel').at({x: px0, width: px1 - px0, y: b.top, height: b.bottom - b.top})
          g.appendMany('line.pns-grid', TICKS).at({x1: x, x2: x, y1: b.top, y2: b.bottom})
        }
        g.append('g.pns-axis').appendMany('text', TICKS).at({x: x, y: b.ay, textAnchor: t => !mobile ? 'middle' : t == 0 ? 'start' : t == 1 ? 'end' : 'middle',
          dx: t => mobile && t == 0 ? -3 : mobile && t == 1 ? 3 : 0}).text(t => Math.round(t*100) + '%')
      })

      rowSel = svg.appendMany('g.pns-row', rows).attr('class', d => 'pns-row ' + d.block + (d.indent ? ' sub' : ' agg'))
      rowSel.append('rect.pns-hl').at({x: 0, width: W, y: d => d.y0 - (mobile ? 2 : 0), height: mobile ? RH - 1 : RH})
      if (mobile){
        rowSel.append('rect.pns-panel').at({x: px0, width: px1 - px0, y: d => d.y0 + LH, height: DH})
        rowSel.appendMany('line.pns-grid', d => TICKS.map(t => [t, d])).at({x1: t => x(t[0]), x2: t => x(t[0]), y1: t => t[1].y0 + LH, y2: t => t[1].y0 + LH + DH})
      }
      var lab = rowSel.append('text.pns-lab').at({x: d => d.indent ? (mobile ? 10 : 14) : 0, y: d => mobile ? d.y0 + 10 : d.cy, dy: mobile ? 0 : '.33em'})
      lab.append('tspan').text(d => d.label)
      if (!mobile) lab.append('tspan.n').text(d => ' · ' + fmt(d.n))
      else rowSel.append('text.pns-lab.pns-n').at({x: W, y: d => d.y0 + 10, textAnchor: 'end'}).text(d => fmt(d.n))

      var TK = mobile ? 12 : 14
      rowSel.append('line.pns-whisk').at({y1: d => d.cy, y2: d => d.cy, stroke: color})
      rowSel.append('rect.pns-pubtick').at({x: d => x(d.pub) - 2, y: d => d.cy - TK/2, width: 4, height: TK, stroke: color})
      rowSel.append('circle.pns-dot').at({cy: d => d.cy, r: d => (d.indent ? 4 : 5) - (mobile ? .4 : 0), fill: color})
      rowSel.append('text.pns-val').at({y: d => d.cy, dy: '.34em'})

      // hover: one transparent rect over the whole chart picks the row nearest the pointer, so gaps never drop the tooltip;
      // it hides only when the pointer leaves the chart (phones: a tap picks, a tap elsewhere hides)
      svg.append('rect.pns-ov').at({width: W, height: H})
        .on('mousemove', pick)
        .on('mouseleave', hide)
        .on('click', () => { d3.event.stopPropagation(); pick() })
      update(false)
    }

    function labelWidth(){
      var tmp = chart.append('svg').at({width: 1, height: 1}).st({position: 'absolute', visibility: 'hidden'})
      var w = d3.max(rows, d => {
        var t = tmp.append('g').attr('class', 'pns-row ' + (d.indent ? 'sub' : 'agg')).append('text.pns-lab')
        t.append('tspan').text(d.label)
        t.append('tspan.n').text(' · ' + fmt(d.n))
        return t.node().getComputedTextLength() + (d.indent ? 14 : 0)
      })
      tmp.remove()
      return w
    }

    // the share's label sits right of the whisker and tick, or left of them when that would run off the panel
    function spot(d, c){
      var hi = Math.max(c.ci[1], d.pub), lo = Math.min(c.ci[0], d.pub), xr = x(hi) + 6
      return xr + 24 <= x(1) ? {x: xr, a: 'start'} : {x: x(lo) - 6, a: 'end'}
    }

    function update(animate){
      btns.classed('on', d => state.pud == d[0])
      var t = d3.transition().duration(animate ? 600 : 0).ease(d3.easeCubicInOut)
      rowSel.select('.pns-dot').transition(t).attr('cx', d => x(cur(d).share))
      rowSel.select('.pns-whisk').transition(t).at({x1: d => x(cur(d).ci[0]), x2: d => x(cur(d).ci[1])})
      rowSel.select('.pns-val').each(function(d){
        var el = d3.select(this), c = cur(d), s = spot(d, c), from = this.__v == null ? c.share : this.__v
        this.__v = c.share
        el.attr('text-anchor', s.a).transition(t).attr('x', s.x)
          .tween('text', () => { var i = d3.interpolateNumber(from, c.share); return k => el.text(pc(i(k)) + '%') })
      })
    }

    function pick(){
      var m = d3.mouse(svg.node()), best = rows[0]
      rows.forEach(d => { if (Math.abs(m[1] - d.hy) < Math.abs(m[1] - best.hy)) best = d })
      if (best !== picked || !tip.classed('pns-tip') || tip.classed('tooltip-hidden')) show(best)
      else place()
    }

    function show(d){
      picked = d
      rowSel.classed('on', r => r === d)
      var c = cur(d), other = d.alt ? (state.pud == 'studio' ? d : d.alt) : null
      var news = t => t.news && !(state.pud == 'studio' && t.pud)
      var forPub = t => !news(t) && (t.pub || t.pud)
      var titled = w => esc(w.t) + ' <span>(' + esc([w.p, w.y].filter(v => v).join(', ')) + ')</span>'
      tip.attr('class', 'tooltip pns-tip').html(
        '<div class="pns-tip-title">' + esc(d.title) + '</div>'
        + '<div class="pns-tip-sub">' + (d.years ? d.years[0] + '–' + d.years[1] + ' · ' : '') + esc(d.desc) + '</div>'
        + '<div class="pns-tip-big"><b>' + fmt(c.k) + '</b> of ' + fmt(d.n) + ' made by newsroom staff · <b>' + pc(c.share) + '%</b></div>'
        + '<div class="pns-tip-sub">95% interval ' + pc(c.ci[0]) + '–' + pc(c.ci[1]) + '%</div>'
        + '<div class="pns-tip-sub">made by or for a publication: ' + fmt(d.pubk) + ' · ' + pc(d.pub) + '%</div>'
        + (other ? '<div class="pns-tip-alt">The Pudding as a ' + (state.pud == 'studio' ? 'newsroom' : 'studio') + ': ' + fmt(other.k) + ' · ' + pc(other.share) + '%</div>' : '')
        + (d.news && d.news.length ? '<div class="pns-tip-list"><i>newsroom staff</i> ' + d.news.map(titled).join('; ') + '</div>' : '')
        + (d.forpub && d.forpub.length ? '<div class="pns-tip-list"><i>for a publication</i> ' + d.forpub.map(titled).join('; ') + '</div>' : '')
        + '<div class="pns-mosaic">' + d.thumbs.map(t => '<div class="pns-cell' + (news(t) ? ' news' : forPub(t) ? ' pub' : '') + '"><span>' + esc(t.m || t.t) + '</span>'
            + (t.img ? '<img data-src="' + esc(t.img) + '" referrerpolicy="no-referrer" alt="" onerror="this.remove()">' : '') + '</div>').join('') + '</div>'
        + '<div class="pns-tip-key"><i class="news"></i>newsroom staff <i class="pub"></i>for a publication <span>· '
          + (d.thumbs.length < d.n ? d.thumbs.length + ' of ' + fmt(d.n) + ' shown' : 'all ' + d.n) + '</span></div>')
        .classed('tooltip-hidden', false)
      // images only once the pointer rests on a row, so sweeping down the chart doesn't fetch every mosaic
      clearTimeout(dwell)
      dwell = setTimeout(() => tip.selectAll('img[data-src]').each(function(){ this.src = this.getAttribute('data-src'); this.removeAttribute('data-src') }), hoverable ? 160 : 0)
      place()
    }

    function place(){
      var e = d3.event; if (!e || e.pageX == null) return
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4 + window.scrollX, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: top})
    }

    function hide(){
      clearTimeout(dwell)
      picked = null
      if (rowSel) rowSel.classed('on', false)
      if (tip.classed('pns-tip')) tip.classed('tooltip-hidden', true).classed('pns-tip', false)
    }

    render()
    d3.select(window).on('resize.pns', render)
    d3.select('body').on('click.pns', hide)
  })
}
