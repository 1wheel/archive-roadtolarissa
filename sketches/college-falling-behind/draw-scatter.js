// One dot per OCC2010 occupation: median earnings percentile of its BA+ full-time
// workers in 2000 (x) and 2020-24 (y), colored by the occupation's BA+ share in 2024,
// sized by full-time workers in 2024. "change" puts the 2000->2024 change on y.
var scatterState = {mode: 'level', who: 'col'}

// occupations that get a permanent label, with label offsets [dx, dy] per mode
var SCATTER_LABELS = {
  2310: {t: 'Elementary teachers', level: [-6, -9, 'end'], change: [6, 4]},
  2320: {t: 'High school teachers', level: [8, 12], change: [6, 12]},
  3060: {t: 'Doctors', level: [-8, -6, 'end'], change: [-8, -6, 'end']},
  2100: {t: 'Lawyers', level: [8, 12], change: [8, 4]},
  1020: {t: 'Software developers', level: [-10, 0, 'end'], change: null},
  3930: {t: 'Security guards', level: [8, 10], change: [6, 12]},
  4720: {t: 'Cashiers', level: [8, 10], change: [6, 10]},
  3255: {t: 'Registered nurses', level: [-8, -8, 'end'], change: null},
  230:  {t: 'Education administrators', level: [-6, -7, 'end'], change: [6, 10]},
  4110: {t: 'Waiters', level: [8, 4], change: [6, 14]},
  2010: {t: 'Social workers', level: [8, 12], change: null},
  'ref-col': {t: 'all college grads', level: [10, 4], change: [10, 4]},
  'ref-hs': {t: 'all high school only', level: [10, 4], change: [10, 4]},
}

window.drawScatter = function(data){
  var occ = data.occ, sectionSel = d3.select('.c-scatter'), chartSel = sectionSel.select('.chart')
  var w = util.width(chartSel, 700), mobile = w < 560
  var margin = {top: 12, right: 12, bottom: 40, left: 44}
  var side = Math.min(w - margin.left - margin.right, 560)
  var c = util.conv(chartSel, side + margin.left + margin.right, side, margin)
  var tt = chartSel.node().__tt || (chartSel.node().__tt = util.tooltip(chartSel))

  util.legend(sectionSel.select('.legend').html('').append('span.leg-wrap'), mobile ? 110 : 150)
  sectionSel.select('.leg-wrap').insert('span.leg-label', ':first-child').text('share with a degree, 2024')

  var r = d3.scaleSqrt().domain([0, 5e6]).range([0, mobile ? 10 : 15])
  var dots = occ.slice().sort((a, b) => b.workers[1] - a.workers[1])

  var axisSel = c.svg.append('g.axis-titles')
  var refSel = c.svg.append('g.ref')
  var dotSel = c.svg.append('g.dots').appendMany('circle.dot', dots)
    .at({r: d => r(d.workers[1]), fill: d => util.shareColor(d.col_share[1]), stroke: '#fff', strokeWidth: .6})
  var hl = c.svg.append('circle.hl').at({r: 0, fill: 'none', stroke: '#111', strokeWidth: 1.6})
  // reference marks: median of all BA+ and of all high-school-only FT workers (data/geo-teachers.json ref)
  var ref = data.geo.ref, refs = ['col', 'hs'].map(k => ({occ2010: 'ref-' + k, pct_col: [ref['2000'][k], ref['2024'][k]], pct_all: [ref['2000'][k], ref['2024'][k]]}))
  var refMarks = c.svg.append('g.ref-mark').appendMany('path', refs).at({d: d3.symbol().type(d3.symbolDiamond).size(mobile ? 60 : 80)(), fill: '#111', stroke: '#fff', strokeWidth: 1})
  sectionSel.select('.chart-note').html('◆ Median of all full-time workers with a bachelor’s or more (' + Math.round(ref['2000'].col*100) + 'th to ' + Math.round(ref['2024'].col*100) +
    'th percentile) and with only a high school diploma (' + Math.round(ref['2000'].hs*100) + 'th to ' + Math.round(ref['2024'].hs*100) + 'th). Grads went from ' +
    util.pct(ref['2000'].col_share) + ' to ' + util.pct(ref['2024'].col_share) + ' of full-time workers, so as a group they sit lower in the distribution.')
  var labeled = dots.filter(d => SCATTER_LABELS[d.occ2010] && (!mobile || [2310, 3060, 3930, 4720, 1020, 230].includes(d.occ2010))).concat(refs)
  var labelSel = c.svg.append('g.labels').appendMany('text.annotation', labeled).text(d => SCATTER_LABELS[d.occ2010].t)
  c.svg.select('g.ref-mark').raise()   // diamonds above the label halos

  function render(animate){
    var change = scatterState.mode == 'change'
    c.x.domain([.1, 1])
    c.y.domain(change ? [-.27, .27] : [.1, 1])
    var yTicks = change ? [-.2, -.1, 0, .1, .2] : [.2, .4, .6, .8, 1]
    util.chrome(c, [.2, .4, .6, .8, 1], yTicks, d => Math.round(d*100), change ? d => util.signed(d).replace('.0', '') : d => Math.round(d*100))

    var f = 'pct_' + scatterState.who
    var X = d => c.x(d[f][0]), Y = d => c.y(change ? d[f][1] - d[f][0] : d[f][1])

    refSel.html('')
    refSel.append('path').at({
      d: change ? 'M0,' + c.y(0) + 'H' + c.width : 'M' + c.x(.1) + ',' + c.y(.1) + 'L' + c.x(1) + ',' + c.y(1),
      stroke: '#999', strokeWidth: 1, strokeDasharray: '4 3', fill: 'none'})
    var rl = refSel.append('text.annotation.ref-label').text(change ? 'no change' : 'same rank as 2000')
    if (change) rl.at({x: 4, y: c.y(0) - 5})
    else rl.at({transform: 'translate(' + (c.x(.13) - 5) + ',' + (c.y(.13) - 5) + ') rotate(-45)'})

    axisSel.html('')
    axisSel.append('text.axis-title').at({x: c.width, y: c.height + 34, textAnchor: 'end'})
      .text('earnings percentile, 2000 →')
    axisSel.append('text.axis-title').at({x: 6, y: 14})
      .text(change ? '↑ change in percentile, 2000 to 2024' : '↑ earnings percentile, 2024')

    var t = animate ? d3.transition().duration(600) : null
    ;(t ? dotSel.transition(t) : dotSel).at({cx: X, cy: Y})
    ;(t ? refMarks.transition(t) : refMarks).at({transform: d => 'translate(' + X(d) + ',' + Y(d) + ')'})
    var shown = d => SCATTER_LABELS[d.occ2010][scatterState.mode] && !(mobile && change && [230, 3930].includes(d.occ2010))
    labelSel.st({display: d => shown(d) ? null : 'none'})
    util.placeLabels(labelSel.filter(shown), c, d => {
      var o = SCATTER_LABELS[d.occ2010][scatterState.mode]
      return [X(d), Y(d), o[0], o[2], o[1]]
    }, animate, change ? [(b => [b.x, b.x + b.width, b.y, b.y + b.height])(rl.node().getBBox())] : [])
    hl.at({r: 0})
    tt.hide()

    util.hover(c, dots, d => [X(d), Y(d)], function(d){
      hl.at({cx: X(d), cy: Y(d), r: r(d.workers[1]) + 2.5})
      var ch = d[f][1] - d[f][0], on = k => scatterState.who == k ? ' class="tt-on"' : ''
      tt.show(
        '<div class="tt-title">' + esc(d.name) + '</div>' +
        '<table class="tt-tab">' +
        '<tr><td></td><td>2000</td><td>2024</td></tr>' +
        '<tr' + on('col') + '><td>grads&rsquo; median percentile</td><td>' + util.pt(d.pct_col[0]) + '</td><td>' + util.pt(d.pct_col[1]) + '</td></tr>' +
        '<tr' + on('all') + '><td>all workers&rsquo; median</td><td>' + util.pt(d.pct_all[0]) + '</td><td>' + util.pt(d.pct_all[1]) + '</td></tr>' +
        '<tr><td>share with a degree</td><td>' + util.pct(d.col_share[0]) + '</td><td>' + util.pct(d.col_share[1]) + '</td></tr>' +
        '<tr><td>full-time workers</td><td>' + util.fmtN(d.workers[0]) + '</td><td>' + util.fmtN(d.workers[1]) + '</td></tr>' +
        '</table>' +
        '<div class="tt-note">change <b>' + util.signed(ch) + '</b> pts · ' +
        (d.degree_req == null ? 'no BLS match' : d.degree_req >= .5 ? 'BLS: degree required' : 'BLS: no degree required') +
        ' · ' + d3.format(',')(d.n_col[1]) + ' grads sampled</div>' + util.codeNote(d),
        X(d) + c.margin.left, Y(d) + c.margin.top)
    }, function(){ hl.at({r: 0}); tt.hide() })
  }

  util.seg(sectionSel, scatterState, () => render(true))
  render(false)
}

function esc(s){ return String(s).replace(/[&<>"]/g, ch => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[ch]) }
