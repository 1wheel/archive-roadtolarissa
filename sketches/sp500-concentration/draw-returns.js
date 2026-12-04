// chart 4: each year's total return in percentage points, split into the ten biggest companies at the start of
// the year (company colours) and the rest of the index (grey). Gains stack up from 0, losses down
function drawReturns(sec){
  var isPhone = S.isPhone
  var height = isPhone ? 240 : 320
  var Y = S.years
  Y.forEach(d => {
    var big = d.big.reduce((s, b) => s + b[1], 0)
    d.bigSum = big
    d.rest = d.R - big
    d.date = new Date(d.y, 0, 1)
  })
  var y = d3.scaleLinear().domain([-.45, .45]).range([height, 0])
  var c = frame(sec.select('.chart'), height, y, [-.4, -.2, 0, .2, .4], d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d*100))
  var svg = c.svg, x = c.x
  var bw = d => Math.max(1, x(new Date(d.y + 1, 0, 1)) - x(d.date) - (isPhone ? .6 : 1.5))
  var barG = svg.append('g'), totG = svg.append('g')
  svg.append('text.label.small').at({x: x(new Date(1951, 0, 1)), y: -4}).text(isPhone ? 'points of return' : 'points of the index’s total return')
  var hlYear = null

  function render(){
    var segs = []
    Y.forEach(d => {
      var up = 0, dn = 0
      var parts = d.big.map(([id, v]) => ({id, v})).concat([{id: null, v: d.rest}])
      parts.forEach(p => {
        var a = p.v >= 0 ? up : dn, b = a + p.v
        if (p.v >= 0) up = b; else dn = b
        segs.push({d, id: p.id, y0: Math.min(a, b), y1: Math.max(a, b)})
      })
    })
    var sel = barG.selectAll('rect').data(segs)
    sel.enter().append('rect').merge(sel).at({
      x: s => x(s.d.date), width: s => bw(s.d), y: s => y(s.y1), height: s => Math.max(0, y(s.y0) - y(s.y1)),
      fill: s => s.id ? S.co(s.id).color : GREY
    }).st({opacity: s => s.id && S.co(s.id).off ? .15 : 1})
  }
  totG.appendMany('path', Y).at({d: d => 'M' + (x(d.date) - 1) + ',' + y(d.R) + 'h' + (bw(d) + 2), stroke: '#000', strokeWidth: 2})
  var hlRect = svg.append('rect').at({height, fill: 'none', stroke: '#000', strokeWidth: 1, 'pointer-events': 'none'})

  hoverOverlay(c)
  var readout = sec.select('.readout')
  function yearOf(){
    var d = S.cur(), yr = d.date.getFullYear()
    return Y.find(e => e.y == yr) || (yr < Y[0].y ? null : Y[Y.length - 1])
  }
  S.listeners.push({
    hover(){
      var d = yearOf()
      hlRect.at({x: d ? x(d.date) - 1 : 0, width: d ? bw(d) + 2 : 0, display: d && S.hover != null ? null : 'none'})
      if (!d){ readout.html('<div class="rhead"><b class="mo yr">Before 1958</b><span class="muted">no full year in the index</span></div>'); return }
      var share = '<span class="shr">' + (Math.abs(d.R) > .03 ? '&nbsp;(' + d3.format('.0f')(d.bigSum/d.R*100) + '% of the return)' : '') + '</span>'
      readout.html('<div class="rhead"><b class="mo yr">' + d.y + (d.y == 2026 ? ' to Nov 30' : '') + '</b>S&amp;P 500 <span class="num pc">' + fmtPP(d.R) + '%</span> &nbsp; ten biggest <span class="num">' + fmtPP(d.bigSum) + '</span> points' + share +
        ', the rest <span class="num">' + fmtPP(d.rest) + '</span></div><div class="rgrid">' +
        d.big.map(([id, v], r) => {
          var co = S.co(id)
          return '<div class="ri' + (co.off ? ' off' : '') + '"><span class="rk">' + (r + 1) + '</span><span class="sw" style="background:' + co.color + '"></span><span class="nm">' + co.name + '</span><span class="num">' + fmtPP(v) + '</span></div>'
        }).join('') + '</div>')
    },
    toggle: render
  })
}
