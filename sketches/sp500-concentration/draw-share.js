// chart 1: share of the index held by the biggest 1, 5, 10 and 50 companies, with the peaks of each era marked
// and a strip of who was #1 underneath
var LINES = [
  {k: 't50', label: 'Top 50', short: '50', color: '#9aa5b1', on: true},
  {k: 't10', label: 'Top 10', short: '10', color: '#1d3557', on: true, w: 2.4},
  {k: 't5', label: 'Top 5', short: '5', color: '#4f86b8', on: true},
  {k: 't1', label: 'Largest', short: '#1', color: '#d1495b', on: true},
]

function drawShare(sec){
  var isPhone = S.isPhone, M = S.M
  var height = isPhone ? 230 : 330, stripH = 14, stripGap = 36
  var y = d3.scaleLinear().domain([0, .7]).range([height, 0])
  var c = frame(sec.select('.chart'), height, y, [0, .1, .2, .3, .4, .5, .6, .7], d => d*100 + '%')
  c.svgEl.at({height: +c.svgEl.attr('height') + stripGap + stripH + 16})
  var svg = c.svg, x = c.x

  // pre-index label
  var preEnd = x(parseMonth('1957-03'))
  svg.append('text.label.small').at({x: preEnd/2, y: height - 6, textAnchor: 'middle'}).text(isPhone ? 'pre-index' : 'before the index')

  var lineG = svg.append('g')
  LINES.forEach(l => {
    // the pre-1957 stretch dashed, the index solid
    var mk = (a, b) => d3.line().x(d => x(d.date)).y(d => y(d[l.k]))(M.slice(a, b))
    var split = S.idx.get('1957-03')
    l.g = lineG.append('g')
    l.g.append('path').at({d: mk(0, split + 1), fill: 'none', stroke: l.color, strokeWidth: l.w || 1.6, strokeDasharray: '3 2'})
    l.g.append('path').at({d: mk(split, M.length), fill: 'none', stroke: l.color, strokeWidth: l.w || 1.6})
  })

  // peaks: top 10 and #1 in three eras, from the data
  var eras = [['1957-03', '1990-01'], ['1990-01', '2020-01'], ['2020-01', '2027-01']]
  var notes = []
  ;['t10', 't1'].forEach(k => eras.forEach(([a, b]) => {
    var mx = d3.max(M.filter(d => d.m >= a && d.m < b), d => d[k])
    var r = M.find(d => d.m >= a && d.m < b && d[k] == mx)
    var name = S.co(r.top[0][0]).name
    notes.push({k, r, text: (k == 't1' ? name + ' ' : '') + fmtP(r[k]) + ', ' + fmtMonth(r.date)})
  }))
  var noteG = svg.append('g')
  noteG.appendMany('circle', notes).at({cx: d => x(d.r.date), cy: d => y(d.r[d.k]), r: 2.5, fill: d => LINES.find(l => l.k == d.k).color})
  noteG.appendMany('text.label.small', notes).at({
    x: d => x(d.r.date), y: d => y(d.r[d.k]) - 7, textAnchor: d => x(d.r.date) > c.width - 60 ? 'end' : 'middle'
  }).text(d => isPhone ? fmtP(d.r[d.k]) : d.text)

  // end labels, fixed at the last month's values
  var lastM = M[M.length - 1]
  var ends = LINES.map(l => ({l, y: y(lastM[l.k])}))
  ends.sort((a, b) => a.y - b.y)
  ends.forEach((d, i) => d.ly = i ? Math.max(d.y, ends[i - 1].ly + 12) : d.y)
  var endG = svg.append('g')
  ends.forEach(d => d.l.end = endG.append('text.label').at({x: c.width + 5, y: d.ly, dy: '.33em', fill: d.l.color})
    .st({fontWeight: 600}).text((isPhone ? d.l.short : d.l.label) + ' ' + fmtP(lastM[d.l.k], 0)))

  // who was #1: one cell per month, names on the long runs
  var sy = height + stripGap
  var strip = svg.append('g').translate([0, sy])
  svg.append('text.label.small').at({x: 0, y: sy - 4}).text('Largest company')
  var mw = x(parseMonth('1950-02')) - x(parseMonth('1950-01'))
  strip.appendMany('rect', M).at({x: d => x(d.date), width: mw + .4, height: stripH, fill: d => S.co(d.top[0][0]).color})
  var runs = []
  M.forEach(d => {
    var id = d.top[0][0], r = runs[runs.length - 1]
    if (r && r.id == id) r.b = d.i; else runs.push({id, a: d.i, b: d.i})
  })
  // each company's longest run, longest first, kept where its name fits
  var best = d3.nest().key(d => d.id).entries(runs).map(g => g.values.sort((u, v) => (v.b - v.a) - (u.b - u.a))[0])
  best = best.filter(r => r.b - r.a >= (isPhone ? 48 : 12)).sort((u, v) => (v.b - v.a) - (u.b - u.a))
  var placed = []
  best.forEach(r => {
    var cx = (x(M[r.a].date) + x(M[r.b].date) + mw)/2, name = S.co(r.id).name, w = name.length*5.6
    cx = Math.max(w/2, Math.min(c.width - w/2, cx))
    if (placed.some(p => Math.abs(p.cx - cx) < (p.w + w)/2 + 6)) return
    placed.push({cx, name, w})
  })
  strip.appendMany('text.label.small', placed).at({x: d => d.cx, y: stripH + 11, textAnchor: 'middle'}).text(d => d.name)

  // controls: one black square toggle per line
  var tog = sec.select('.toggle').html('')
  var btns = tog.appendMany('button', LINES.slice().reverse()).text(d => d.label).classed('on', d => d.on)
    .on('click', d => { d.on = !d.on; render() })
  var stripCursor = svg.append('path').at({stroke: '#000', strokeWidth: 1, 'pointer-events': 'none'})

  function render(){
    btns.classed('on', d => d.on)
    LINES.forEach(l => { l.g.st({display: l.on ? null : 'none'}); l.end.st({display: l.on ? null : 'none'}) })
    noteG.selectAll('circle, text').st({display: d => LINES.find(l => l.k == d.k).on ? null : 'none'})
  }
  render()
  hoverOverlay(c)

  var readout = sec.select('.readout'), flag = sec.select('.flag-note')
  var hasThin = c.runs.length > 0
  flag.html(hasThin ? '<span class="sw"></span>Hatched: before the index (1950–57, the 1957 members traced back) and months with estimated or missing members. The thin line at 1984 is the AT&amp;T breakup.' : '')
  S.listeners.push({hover(){
    var d = S.cur(), hx = S.hover == null ? null : x(d.date) + mw/2
    c.cursor.at({d: hx == null ? '' : 'M' + hx + ',0V' + c.height})
    stripCursor.at({d: hx == null ? '' : 'M' + hx + ',' + (sy - 2) + 'V' + (sy + stripH + 2)})
    var n1 = S.co(d.top[0][0])
    readout.html('<b class="mo">' + fmtMonth(d.date) + '</b>' +
      LINES.slice().reverse().map(l => '<span class="li"><span class="sw" style="background:' + l.color + '"></span>' + l.label + ' <span class="num">' + fmtP(d[l.k]) + '</span></span>').join(' &nbsp; ') +
      '<br>Largest: <span class="sw" style="background:' + n1.color + '"></span><span class="nm1">' + n1.name + '</span>' + (d.kind == 'pre' ? ' &nbsp; <i>before the index</i>' : '') +
      (d.kind == 'thin' ? ' &nbsp; <span class="muted">' + (d.cov < .97 ? 'some members estimated (' + fmtP(1 - d.cov) + ' of the index)' : 'only ' + d.n + ' members in the records') + '</span>' : ''))
  }})
}
