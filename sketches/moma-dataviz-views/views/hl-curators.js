// hl-curators: one dot per curator with 20+ collection works debuting in their themed shows through 2014 and 8+ of
// those re-shown within 10 years. x = share of their debuts they show again within 10 years, y = of debuts re-shown
// by anyone, share re-shown only in their own shows. Narrow rehang filter. Data: data/hl-curators.json (data/build_hl-curators.py).
window.views = window.views || {}
window.views['hl-curators'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9ba1a6', A = 'Paola Antonelli'
  var NAMED = {'Paola Antonelli': 'Antonelli', 'Juliet Kinchin': 'Kinchin', 'William S. Lieberman': 'Lieberman',
    'John Szarkowski': 'Szarkowski', 'Alfred H. Barr, Jr.': 'Barr', 'Ann Temkin': 'Temkin'}
  var pct = d3.format('.0%')

  var root = sel.append('div.hl-cur')
  root.append('h3').text('Curators, one dot each')
  var chart = root.append('div.hl-cur-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/hl-curators.json').then(r => r.json()).then(data => {
    var pts = data.rows, med = data.median
    var lastWidth = 0
    function render(){
      var width = Math.min(760, chart.node().getBoundingClientRect().width || 760)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var c = d3.conventions({sel: chart, totalWidth: width, height: mobile ? width - 60 : 460,
        margin: {top: 22, right: mobile ? 10 : 20, bottom: 34, left: mobile ? 32 : 40}})
      var x = d3.scaleLinear().domain([0, .3]).range([0, c.width])
      var y = d3.scaleLinear().domain([0, 1]).range([c.height, 0])
      var R = mobile ? 3.5 : 4.5

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      var xt = [0, .05, .1, .15, .2, .25, .3], yt = [0, .25, .5, .75, 1]
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('text.hl-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(pct)
      c.svg.appendMany('text.hl-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(pct)
      c.svg.append('text.hl-axis').at({x: c.width, y: c.height + 30, textAnchor: 'end'})
        .text(mobile ? 'debuts they re-show within 10 yrs →' : 'share of works debuting in their shows that they show again within 10 years →')
      c.svg.append('text.hl-axis').at({x: 0, y: -9})
        .text(mobile ? '↑ of re-shown debuts, re-shown only by them' : '↑ of those debuts re-shown by anyone, share re-shown only in their own shows')

      pts.sort((a, b) => (a.name == A) - (b.name == A) || !!NAMED[a.name] - !!NAMED[b.name])
      c.svg.appendMany('circle.hl-cur-dot', pts)
        .at({cx: d => x(d.own), cy: d => y(d.onlyme), r: R, fill: d => d.name == A ? NAVY : GRAY,
          stroke: '#fff', strokeWidth: .8, fillOpacity: d => d.name == A || NAMED[d.name] ? 1 : .8})
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

      // median curator: a cross at the two medians
      var mx = x(med.own), my = y(med.onlyme), S = 7
      c.svg.append('path').at({d: 'M' + (mx - S) + ',' + my + 'H' + (mx + S) + 'M' + mx + ',' + (my - S) + 'V' + (my + S), stroke: '#000', strokeWidth: 2})

      var boxes = [], lg = c.svg.append('g')
      var circles = pts.map(d => ({x: x(d.own), y: y(d.onlyme)})).concat([{x: mx, y: my}])
      var labs = [{text: 'median curator', cx: mx, cy: my, rr: S + 2, cls: 'm'}]
        .concat(pts.filter(d => NAMED[d.name]).map(d => ({text: NAMED[d.name], cx: x(d.own), cy: y(d.onlyme), rr: R + 3, cls: d.name == A ? 'a' : '', d: d})))
      labs.forEach(l => {
        var t = lg.append('text.hl-label').classed('a', l.cls == 'a').classed('m', l.cls == 'm').text(l.text)
        var w = t.node().getComputedTextLength(), h = 11, cx = l.cx, cy = l.cy, rr = l.rr, best = null
        var cands = [
          [cx + rr, cy, 'start'], [cx - rr, cy, 'end'], [cx, cy - rr - 4, 'middle'], [cx, cy + rr + 8, 'middle'],
          [cx + rr*.7, cy - rr*.7 - 3, 'start'], [cx - rr*.7, cy - rr*.7 - 3, 'end'], [cx + rr*.7, cy + rr*.7 + 5, 'start'], [cx - rr*.7, cy + rr*.7 + 5, 'end'],
          [cx + rr + 10, cy - 14, 'start'], [cx + rr + 10, cy + 14, 'start'], [cx - rr - 10, cy - 14, 'end'], [cx - rr - 10, cy + 14, 'end'],
          [cx + rr + 18, cy - 26, 'start'], [cx + rr + 18, cy + 26, 'start'],
        ]
        cands.forEach((p, i) => {
          var x0 = p[2] == 'start' ? p[0] : p[2] == 'end' ? p[0] - w : p[0] - w/2
          var b = {x0: x0 - 1, x1: x0 + w + 1, y0: p[1] - h/2 - 1, y1: p[1] + h/2 + 1}
          var cost = i*.01
          if (b.x0 < 0 || b.x1 > c.width || b.y0 < 0 || b.y1 > c.height) cost += 100
          boxes.forEach(o => { if (overlap(b, o)) cost += 20 })
          circles.forEach(o => {
            var qx = Math.max(b.x0, Math.min(o.x, b.x1)), qy = Math.max(b.y0, Math.min(o.y, b.y1))
            if ((qx - o.x)*(qx - o.x) + (qy - o.y)*(qy - o.y) < R*R) cost += 1
          })
          if (!best || cost < best.cost) best = {cost: cost, p: p, b: b}
        })
        t.at({x: best.p[0], y: best.p[1], dy: '.35em', textAnchor: best.p[2]})
        if (l.d) t.on('mouseover', () => showTip(l.d)).on('mousemove', moveTip).on('mouseout', hideTip)
        boxes.push(best.b)
        if (Math.hypot(best.p[0] - cx, best.p[1] - cy) > rr + 9){
          var lx = best.p[2] == 'start' ? best.b.x0 : best.p[2] == 'end' ? best.b.x1 : best.p[0]
          var ly = best.p[2] == 'middle' ? (best.p[1] < cy ? best.b.y1 : best.b.y0) : best.p[1]
          lg.insert('path', ':first-child').at({d: 'M' + lx + ',' + ly + 'L' + cx + ',' + cy, stroke: '#888', strokeWidth: .7})
        }
      })
    }
    render()
    d3.select(window).on('resize.hl-cur', render)
  })

  function overlap(a, b){ return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0) }
  function showTip(d){
    d3.select(this).classed('active', true)
    tooltip.html('<b>' + d.name + '</b><div class="cur-scat-tip-sub">' + (d.dept || 'no department') + '</div>'
      + '<div class="cur-scat-tip-sub">' + d.n_debuts + ' works debuted in their shows through 2014; they showed ' + d.n_own + ' (' + pct(d.own) + ') again within 10 years. '
      + 'Of ' + d.n_reshown + ' re-shown by anyone, ' + d.n_onlyme + ' (' + pct(d.onlyme) + ') only in their own shows.</div>')
      .classed('tooltip-hidden', false).classed('bdl-tip', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    if (!e || e.pageX == null) return
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){
    d3.select(this).classed('active', false)
    tooltip.classed('tooltip-hidden', true)
  }
}
