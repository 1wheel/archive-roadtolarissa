// chart 3: how many of the biggest companies it takes to reach a quarter and half of the index's value
function drawCount(sec){
  var isPhone = S.isPhone, M = S.M
  var height = isPhone ? 170 : 220
  var y = d3.scaleLinear().domain([0, 70]).range([height, 0])
  var c = frame(sec.select('.chart'), height, y, [0, 10, 20, 30, 40, 50, 60, 70], d => d)
  var svg = c.svg, x = c.x
  var mw = x(parseMonth('1950-02')) - x(parseMonth('1950-01'))
  var L = [{k: 'n50', label: 'half', color: '#1d3557'}, {k: 'n25', label: 'a quarter', color: '#d1495b'}]
  var split = S.idx.get('1957-03')
  // whole numbers: steps, not slopes
  L.forEach(l => {
    var mk = (a, b) => d3.line().curve(d3.curveStepAfter).x(d => x(d.date)).y(d => y(d[l.k]))(M.slice(a, b))
    svg.append('path').at({d: mk(0, split + 1), fill: 'none', stroke: l.color, strokeWidth: 1.4, strokeDasharray: '3 2'})
    svg.append('path').at({d: mk(split, M.length), fill: 'none', stroke: l.color, strokeWidth: 1.6})
    var last = M[M.length - 1]
    svg.append('text.label').at({x: c.width + 5, y: y(last[l.k]), dy: '.33em', fill: l.color}).st({fontWeight: 600})
      .text(last[l.k] + (isPhone ? '' : ' for ' + l.label))
  })
  // the most companies it took for half
  var mx = M.filter(d => d.kind != 'pre').reduce((a, b) => b.n50 > a.n50 ? b : a)
  svg.append('circle').at({cx: x(mx.date), cy: y(mx.n50), r: 2.5, fill: '#1d3557'})
  svg.append('text.label.small').at({x: x(mx.date), y: y(mx.n50) - 7, textAnchor: 'middle'}).text(mx.n50 + ', ' + fmtMonth(mx.date))
  hoverOverlay(c)
  var readout = sec.select('.readout')
  S.listeners.push({hover(){
    var d = S.cur()
    c.cursor.at({d: S.hover == null ? '' : 'M' + (x(d.date) + mw/2) + ',0V' + c.height})
    readout.html('<b class="mo">' + fmtMonth(d.date) + '</b>' + L.map(l => '<span class="sw" style="background:' + l.color + '"></span>' +
      '<span class="num">' + d[l.k] + '</span> companies make up ' + l.label).join(' &nbsp; ') + (isPhone ? '' : ' of the index'))
  }})
}
