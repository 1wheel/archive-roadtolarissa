// st-bought-vs-hung: mirrored unit chart on one year axis, 2005-2026. Below: one outline square per work acquired that
// year. Above: one filled square per themed showing that year, colored by the work's acquisition year (navy = the year
// whose works got the most showings, gray = other acquisitions, light gray = pre-2005 holdings). Toggle data vis / video
// games / interface. Split catalog pairs are one work. Phone: year labels every third year from 2008.
// Data: data/st-bought-vs-hung.json (data/build_st-bought-vs-hung.py).
window.views = window.views || {}
window.views['st-bought-vs-hung'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9aa0a6', LIGHT = '#d4d7da', Y0 = 2005, Y1 = 2026
  var KINDS = [{key: 'dv', label: 'data vis'}, {key: 'vg', label: 'video games'}, {key: 'ui', label: 'interface'}]
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])

  var root = sel.append('div.v-sbh')
  var h3 = root.append('h3')
  var ctl = root.append('div.sbh-row')
  var btns = ctl.appendMany('button', KINDS).text(d => d.label)
  var totals = ctl.append('span.sbh-totals')
  var wrap = root.append('div.sbh-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/st-bought-vs-hung.json?v=1796366956').then(r => r.json()).then(data => {
    var cur = 'dv', lastWidth = 0
    btns.on('click', d => { cur = d.key; lastWidth = 0; render() })

    function render(){
      var width = Math.min(1000, wrap.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      wrap.html('')
      btns.classed('active', d => d.key == cur)
      var lab = KINDS.find(d => d.key == cur).label
      h3.text(lab[0].toUpperCase() + lab.slice(1) + ' acquired vs. shown, by year')
      var mobile = width < 600
      var units = data[cur].units
      units.forEach(u => u.shown = u.shows.filter(s => s.y >= Y0 && s.y <= Y1))

      // navy batch = acquisition year whose works got the most showings
      var byBatch = d3.nest().key(u => u.acq).rollup(v => d3.sum(v, u => u.shown.length)).entries(units)
      var batch = +byBatch.sort((a, b) => b.value - a.value)[0].key
      var color = u => u.acq == batch ? NAVY : (u.acq < Y0 ? LIGHT : GRAY)
      var nShown = d3.sum(units, u => u.shown.length), nBatch = d3.sum(units.filter(u => u.acq == batch), u => u.shown.length)
      totals.text(units.length + ' works · ' + nShown + ' showings · ' + nBatch + ' from ' + batch)

      // squares: above = showings, ordered navy batch first so it sits on the axis; below = acquisitions, most showings first
      var rank = u => u.acq == batch ? 0 : (u.acq < Y0 ? 2 : 1)
      var shown = [], bought = []
      units.forEach(u => u.shown.forEach(s => shown.push({u, s, y: s.y})))
      shown.sort((a, b) => a.y - b.y || rank(a.u) - rank(b.u) || a.u.acq - b.u.acq || d3.ascending(a.u.title, b.u.title))
      units.filter(u => u.acq >= Y0 && u.acq <= Y1).forEach(u => bought.push({u, y: u.acq}))
      bought.sort((a, b) => a.y - b.y || b.u.shown.length - a.u.shown.length || d3.ascending(a.u.title, b.u.title))
      var stack = arr => { var n = {}; arr.forEach(d => d.i = n[d.y] = (n[d.y] || 0) + 1); return d3.max(arr, d => d.i) || 0 }
      var nUp = stack(shown), nDown = Math.max(1, stack(bought))
      units.forEach(u => u.sq = shown.filter(d => d.u == u))

      var labelW = mobile ? 0 : 54, years = d3.range(Y0, Y1 + 1)
      var colW = Math.floor((width - labelW - 4) / years.length), CELL = Math.min(16, colW - 3), STEP = CELL + 2
      var AX = 22, top = 4
      var c = d3.conventions({sel: wrap.append('div'), totalWidth: labelW + colW*years.length + 4,
        height: (nUp + nDown)*STEP + AX, margin: {top, right: 4, bottom: 4, left: labelW}})
      var axY = nUp*STEP
      var x = y => (y - Y0)*colW + (colW - CELL)/2
      var upY = d => axY - d.i*STEP, downY = d => axY + AX + (d.i - 1)*STEP + 2

      c.svg.append('rect').at({x: 0, y: axY, width: colW*years.length, height: AX, fill: '#EAECED'})
      c.svg.appendMany('text.sbh-year', years.filter(y => !mobile || (y >= 2008 && (y - 2008) % 3 == 0)))
        .at({x: y => x(y) + CELL/2, y: axY + AX/2, dy: '.35em', textAnchor: 'middle'})
        .text(y => mobile ? "'" + String(y).slice(2) : y)
      // on phone the labels sit in the 2005-07 columns, empty for all three kinds
      ;[['shown', axY - 4], ['acquired', axY + AX + 2]].forEach(([t, y], i) => c.svg.append('text.sbh-side')
        .at({x: mobile ? 0 : -8, y, dy: i ? '.8em' : 0, textAnchor: mobile ? 'start' : 'end'}).text(t))

      var links = c.svg.append('g.sbh-links')
      var up = c.svg.appendMany('rect.sbh-sq.sbh-shown', shown)
        .at({x: d => x(d.y), y: upY, width: CELL, height: CELL, fill: d => color(d.u)})
      var down = c.svg.appendMany('rect.sbh-sq.sbh-bought', bought)
        .at({x: d => x(d.y) + .75, y: downY, width: CELL - 1.5, height: CELL - 1.5, fill: '#fff',
          stroke: d => d.u.acq == batch ? NAVY : GRAY, strokeWidth: 1.5})

      // hover: one transparent rect over the whole chart picks the nearest square within a step of the pointer, else the
      // year column under it, so gaps never drop the tooltip; it hides only when the pointer leaves the chart
      var colHi = c.svg.insert('rect', ':first-child').attr('class', 'sbh-colhi').at({y: -top, width: colW, height: (nUp + nDown)*STEP + AX + top}).st({display: 'none'})
      var mark = c.svg.append('rect.sbh-cur').at({width: CELL + 3, height: CELL + 3}).st({display: 'none'})
      var picked = null, lastTap = null
      var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
      function pick(){
        var m = d3.mouse(c.svg.node()), best = null, bd = STEP
        var near = (kind, d, sy) => {
          var dd = Math.max(Math.abs(m[0] - x(d.y) - CELL/2), Math.abs(m[1] - sy - CELL/2))
          if (dd < bd){ bd = dd; best = {kind, d, sy} }
        }
        shown.forEach(d => near('s', d, upY(d)))
        bought.forEach(d => near('b', d, downY(d)))
        if (!best) best = {kind: 'y', d: Math.max(Y0, Math.min(Y1, Y0 + Math.floor(m[0]/colW)))}
        if (!picked || picked.d !== best.d || tooltip.classed('tooltip-hidden')){
          hide(true)
          picked = best
          if (best.kind == 'y'){ colHi.st({display: null}).at({x: (best.d - Y0)*colW}); yearTip(best.d) }
          else {
            mark.st({display: null}).at({x: x(best.d.y) - 1.5, y: best.sy - 1.5})
            ;(best.kind == 's' ? shownTip : boughtTip)(best.d)
          }
        } else moveTip()
        return best
      }
      c.svg.append('rect.sbh-ov').at({x: -labelW, y: -top, width: labelW + colW*years.length + 4, height: (nUp + nDown)*STEP + AX + top + 4})
        .on('mousemove', pick)
        .on('mouseleave', () => hide())
        // phones: the first tap selects the nearest square, a second tap on it opens its MoMA page
        .on('click', () => {
          d3.event.stopPropagation()   // other views hide the shared tooltip on any body click
          var p = pick()
          if (p.kind != 'y' && p.d.u.oid && (hoverable || lastTap === p.d)) window.open('https://www.moma.org/collection/works/' + p.d.u.oid, '_blank')
          lastTap = p.d
        })

      function focus(u){
        up.classed('dim', d => d.u != u)
        down.classed('dim', d => d.u != u)
      }
      function head(u){
        return (u.img ? '<img class="sbh-tip-img" src="' + esc(u.img) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '') +
          '<div class="tt-title">' + esc(u.title) + '</div><div class="sbh-tip-sub">' + esc(u.artist) + '</div>' +
          '<div class="sbh-tip-sub">acquired ' + (u.acq || '?') + (u.credit ? ' · ' + esc(u.credit) : '') + '</div>'
      }
      function showTip(html){
        tooltip.html(html).classed('tooltip-hidden', false)
        tooltip.select('img').on('load', moveTip)
        moveTip()
      }
      function shownTip(d){
        focus(d.u)
        showTip(head(d.u) + '<div class="sbh-tip-show">' + d.s.y + ' · ' + esc(d.s.title) + (d.s.antonelli ? ' (Antonelli)' : '') + '</div>')
      }
      function boughtTip(d){
        var u = d.u
        focus(u)
        links.appendMany('line', u.sq).at({x1: x(d.y) + CELL/2, y1: downY(d), x2: s => x(s.y) + CELL/2, y2: s => upY(s) + CELL/2,
          stroke: color(u) == LIGHT ? GRAY : color(u), strokeWidth: 1})
        var rows = u.shown.length ? u.shown.map(s => '<div>' + s.y + ' · ' + esc(s.title) + '</div>').join('') : '<div>no themed shows</div>'
        showTip(head(u) + '<div class="sbh-tip-show">' + rows + '</div>')
      }
      function yearTip(y){
        var s = shown.filter(d => d.y == y).length, b = bought.filter(d => d.y == y).length
        showTip('<div class="tt-title">' + y + '</div><div class="sbh-tip-sub">' + s + ' showing' + (s == 1 ? '' : 's') + ' · ' + b + ' acquired</div>')
      }
      function moveTip(){
        var e = d3.event
        if (!e || e.pageX == null) return
        var tw = tooltip.node().offsetWidth, x = e.pageX + 14
        if (x + tw > window.innerWidth - 8) x = e.pageX - tw - 14
        tooltip.st({left: Math.max(4, x), top: e.pageY + 12})
      }
      function hide(keepTip){
        if (keepTip !== true){ tooltip.classed('tooltip-hidden', true); picked = null }
        mark.st({display: 'none'}); colHi.st({display: 'none'})
        up.classed('dim', false); down.classed('dim', false)
        links.html('')
      }
    }
    render()
    d3.select(window).on('resize.st-bought-vs-hung', render)
  })
}
