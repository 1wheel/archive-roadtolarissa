window.util = (function(){
  var navy = '#1d3557'

  // college share: pale gold (few grads) -> navy (nearly all grads)
  var shareColor = d3.scaleSequential(d3.interpolateRgbBasis(['#f6d68b', '#e9a15a', '#7d9a8e', '#3d6189', navy])).domain([0, 1])

  var pct = d3.format('.0%'), pt = d => (d*100).toFixed(1)
  var signed = d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d*100).toFixed(1)
  var fmtN = d => d >= 1e6 ? (d/1e6).toFixed(1) + 'M' : d >= 1e3 ? Math.round(d/1e3) + 'K' : d

  // chart width: the section width, capped
  function width(sel, max){
    // d3.conventions pins the div's inline width; clear it so a narrower page can shrink it
    var w = sel.style('width', null).node().getBoundingClientRect().width || 700
    return Math.min(w, max || 760)
  }

  // ggplot chrome: gray panel, white grid lines at ticks, no domain or tick marks
  function chrome(c, xTicks, yTicks, xFmt, yFmt){
    c.svg.selectAll('.bg-rect, .x, .y').remove()
    var yg = c.svg.insert('g', ':first-child').attr('class', 'y axis')
    var xg = c.svg.insert('g', ':first-child').attr('class', 'x axis')
    c.svg.insert('rect', ':first-child').attr('class', 'bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    xg.call(d3.axisBottom(c.x).tickValues(xTicks).tickFormat(xFmt).tickSize(c.height).tickPadding(6))
    yg.translate([c.width, 0]).call(d3.axisLeft(c.y).tickValues(yTicks).tickFormat(yFmt).tickSize(c.width).tickPadding(6))
    c.svg.selectAll('.domain').remove()
    c.svg.selectAll('.tick line').at({stroke: '#fff', strokeWidth: 1})
  }

  function conv(sel, w, h, margin){
    sel.selectAll('svg').remove()
    return d3.conventions({sel: sel, totalWidth: w, height: h, margin: margin})
  }

  // tooltip lives inside the chart div and is clamped to it, so it can't grow the page
  function tooltip(chartSel){
    var tt = chartSel.append('div.tooltip.tooltip-hidden')
    tt.show = function(html, x, y){
      tt.html(html).classed('tooltip-hidden', false)
      var cw = chartSel.node().clientWidth, ch = chartSel.node().clientHeight
      var tw = tt.node().offsetWidth, th = tt.node().offsetHeight
      var left = x + 14 + tw > cw ? x - 14 - tw : x + 14
      var top = y - th - 10 < 0 ? y + 14 : y - th - 10
      left = Math.max(0, Math.min(cw - tw, left))
      top = Math.max(0, Math.min(ch - th, top))
      tt.st({left: left, top: top})
    }
    tt.hide = function(){ tt.classed('tooltip-hidden', true) }
    return tt
  }

  // segmented buttons: state[key] = value, then redraw
  function seg(sectionSel, state, redraw){
    sectionSel.selectAll('.seg').each(function(){
      var segSel = d3.select(this), key = this.dataset.key
      segSel.selectAll('button').on('click', function(){
        state[key] = this.dataset.v
        segSel.selectAll('button').classed('on', function(){ return this.dataset.v == state[key] })
        redraw()
      })
    })
  }

  // nearest-point hover over the plot: voronoi cells clipped to a radius
  function hover(c, pts, xy, onOver, onOut){
    var v = d3.voronoi().x(d => xy(d)[0]).y(d => xy(d)[1])
      .extent([[-c.margin.left, -c.margin.top], [c.width + c.margin.right, c.height + c.margin.bottom]])
    c.svg.selectAll('g.hover-layer').remove()
    var g = c.svg.append('g.hover-layer')
    var polys = v.polygons(pts).filter(d => d)
    g.appendMany('path', polys)
      .at({d: d => 'M' + d.join('L') + 'Z', fill: 'rgba(0,0,0,0)', stroke: 'none'})
      .on('mouseover', d => onOver(d.data))
      .on('touchstart', d => onOver(d.data))
    g.on('mouseleave', onOut)
  }

  function legend(sel, w){
    sel.html('')
    var lw = Math.min(w, 150), svg = sel.append('svg').at({width: lw + 24, height: 30})
    var id = 'grad-' + Math.random().toString(36).slice(2)
    var grad = svg.append('defs').append('linearGradient#' + id)
    d3.range(0, 1.01, .1).forEach(t => grad.append('stop').at({offset: t, stopColor: shareColor(t)}))
    svg.append('rect').at({x: 12, y: 4, width: lw, height: 8, fill: 'url(#' + id + ')'})
    ;[0, .5, 1].forEach(t => svg.append('text.leg-tick').at({x: 12 + t*lw, y: 26, textAnchor: 'middle'}).text(pct(t)))
  }

  // place labels at [px, py] + offset, flipping sides so text stays inside the plot
  // labels that would collide with an already placed one step down/up a line until clear
  function placeLabels(labelSel, c, pos, animate, avoid){
    var placed = (avoid || []).slice()
    labelSel.each(function(d){
      var el = d3.select(this), p = pos(d), dx = p[2], anchor = p[3] || 'start'
      var len = this.getComputedTextLength()
      if (anchor == 'start' && p[0] + dx + len > c.width + c.margin.right - 2){ anchor = 'end'; dx = -Math.abs(dx) }
      if (anchor == 'end' && p[0] + dx - len < -c.margin.left + 2){ anchor = 'start'; dx = Math.abs(dx) }
      var x0 = anchor == 'end' ? p[0] + dx - len : p[0] + dx, y = p[1] + p[4]
      var hits = y => placed.some(b => x0 < b[1] + 2 && x0 + len > b[0] - 2 && y - 11 < b[3] && y + 3 > b[2])
      for (var k = 1; hits(y) && k < 10; k++) y = p[1] + p[4] + (k % 2 ? 1 : -1)*Math.ceil(k/2)*13
      placed.push([x0, x0 + len, y - 11, y + 3])
      el.at({textAnchor: anchor})
      ;(animate ? el.transition().duration(600) : el).at({x: p[0] + dx, y})
    })
  }

  // caveat line for occupations whose 2000 and 2024 workers are partly different jobs
  var SPLIT2018 = [430, 740, 1010, 1020, 1760, 3420]
  function codeNote(d){
    if (!d.code_break) return ''
    var ratio = d.workers[1]/d.workers[0]
    return '<div class="tt-note tt-warn">coding changed: ' + (SPLIT2018.includes(d.occ2010) ? 'split or merged in the 2018 codes' :
      'workforce ' + (ratio > 1 ? 'grew' : 'shrank to') + ' ×' + ratio.toFixed(1) + ', may partly be recoding') + '</div>'
  }
  return {codeNote, placeLabels, navy, shareColor, pct, pt, signed, fmtN, width, chrome, conv, tooltip, seg, hover, legend}
})()
