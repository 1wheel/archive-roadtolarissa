// Men and women with a degree in each occupation, each ranked against all full-time
// workers. "both" joins the two dots of an occupation with a line.
var genderState = {mode: 'level', sex: 'both'}
var SEXC = {men: '#1d3557', women: '#d1603d'}
var GENDER_LABELS = {2310: 'Elementary teachers', 3060: 'Doctors', 2100: 'Lawyers', 3930: 'Security guards', 3255: 'Registered nurses', 4720: 'Cashiers'}

window.drawGender = function(data){
  var sectionSel = d3.select('.c-gender'), chartSel = sectionSel.select('.chart')
  var w = util.width(chartSel, 700), mobile = w < 560
  var margin = {top: 12, right: 12, bottom: 40, left: 44}
  var side = Math.min(w - margin.left - margin.right, 560)
  var c = util.conv(chartSel, side + margin.left + margin.right, side, margin)
  var tt = chartSel.node().__tt || (chartSel.node().__tt = util.tooltip(chartSel))

  var byCode = {}; data.occ.forEach(d => byCode[d.occ2010] = d)
  var rows = data.gender.filter(d => d.men.pct_col || d.women.pct_col)
  var pts = []
  rows.forEach(d => ['men', 'women'].forEach(sex => {
    if (d[sex].pct_col) pts.push({row: d, sex: sex, v: d[sex].pct_col, n: d[sex].workers_col[1]})
  }))
  pts.sort((a, b) => b.n - a.n)
  var pairs = rows.filter(d => d.men.pct_col && d.women.pct_col)
  var r = d3.scaleSqrt().domain([0, 2.5e6]).range([0, mobile ? 8 : 12])

  var axisSel = c.svg.append('g.axis-titles'), refSel = c.svg.append('g.ref')
  var lineSel = c.svg.append('g.pairs').appendMany('path.pair', pairs).at({stroke: '#8d8d8d', strokeWidth: .7, fill: 'none', opacity: .7})
  var dotSel = c.svg.append('g.dots').appendMany('circle.dot', pts).at({r: d => r(d.n), stroke: '#fff', strokeWidth: .5})
  var hlLine = c.svg.append('path.hl').at({stroke: '#111', strokeWidth: 1.6, fill: 'none'})
  var hlSel = c.svg.append('g.hl').appendMany('circle', ['men', 'women']).at({r: 0, fill: 'none', stroke: '#111', strokeWidth: 1.6})
  var labelRows = rows.filter(d => GENDER_LABELS[d.occ2010] && (!mobile || [2310, 3060, 3930].includes(d.occ2010)))
  var labelSel = c.svg.append('g.labels').appendMany('text.annotation', labelRows).text(d => GENDER_LABELS[d.occ2010])

  // sex key, in the plot's top-left corner
  var key = c.svg.append('g.sex-key').translate([8, 30])
  ;['men', 'women'].forEach((s, i) => {
    var g = key.append('g').translate([0, i*16])
    g.append('circle').at({r: 5, cx: 5, cy: -4, fill: SEXC[s]})
    g.append('text.annotation').at({x: 14, y: 0}).text(s)
  })

  function render(animate){
    var change = genderState.mode == 'change', sex = genderState.sex
    c.x.domain([.1, 1])
    c.y.domain(change ? [-.36, .36] : [.1, 1])
    util.chrome(c, [.2, .4, .6, .8, 1], change ? [-.3, -.2, -.1, 0, .1, .2, .3] : [.2, .4, .6, .8, 1],
      d => Math.round(d*100), change ? d => util.signed(d).replace('.0', '') : d => Math.round(d*100))
    var X = v => c.x(v[0]), Y = v => c.y(change ? v[1] - v[0] : v[1])

    refSel.html('').append('path').at({
      d: change ? 'M0,' + c.y(0) + 'H' + c.width : 'M' + c.x(.1) + ',' + c.y(.1) + 'L' + c.x(1) + ',' + c.y(1),
      stroke: '#999', strokeWidth: 1, strokeDasharray: '4 3', fill: 'none'})
    axisSel.html('')
    axisSel.append('text.axis-title').at({x: c.width, y: c.height + 34, textAnchor: 'end'}).text('earnings percentile, 2000 →')
    axisSel.append('text.axis-title').at({x: 6, y: 14}).text(change ? '↑ change, 2000 to 2024' : '↑ earnings percentile, 2024')

    var t = animate ? d3.transition().duration(600) : null
    var on = d => sex == 'both' || d.sex == sex
    ;(t ? dotSel.transition(t) : dotSel)
      .at({cx: d => X(d.v), cy: d => Y(d.v), fill: d => on(d) ? SEXC[d.sex] : '#c9cccf', opacity: d => on(d) ? .85 : .5})
    dotSel.filter(on).raise()
    ;(t ? lineSel.transition(t) : lineSel)
      .at({d: d => 'M' + X(d.men.pct_col) + ',' + Y(d.men.pct_col) + 'L' + X(d.women.pct_col) + ',' + Y(d.women.pct_col),
        opacity: sex == 'both' ? .7 : 0})
    util.placeLabels(labelSel, c, d => { var v = labelPt(d); return [X(v), Y(v), 9, 'start', 4] }, animate)
    function labelPt(d){
      if (sex != 'both' && d[sex].pct_col) return d[sex].pct_col
      var a = d.men.pct_col, b = d.women.pct_col
      return !a ? b : !b ? a : X(a) > X(b) ? a : b
    }
    hlSel.at({r: 0}); hlLine.at({d: null}); tt.hide()

    var hov = pts.filter(on)
    util.hover(c, hov, d => [X(d.v), Y(d.v)], function(d){
      var row = d.row
      hlSel.each(function(s){
        var v = row[s].pct_col
        d3.select(this).at(v && (sex == 'both' || s == sex) ? {cx: X(v), cy: Y(v), r: r(row[s].workers_col[1]) + 2.5} : {r: 0})
      })
      hlLine.at({d: sex == 'both' && row.men.pct_col && row.women.pct_col ?
        'M' + X(row.men.pct_col) + ',' + Y(row.men.pct_col) + 'L' + X(row.women.pct_col) + ',' + Y(row.women.pct_col) : null})
      var full = byCode[row.occ2010]
      var line = s => {
        var v = row[s].pct_col
        return '<tr><td style="color:' + SEXC[s] + '">' + s + '</td>' + (v ?
          '<td>' + util.pt(v[0]) + '</td><td>' + util.pt(v[1]) + '</td><td>' + util.signed(v[1] - v[0]) + '</td><td>' + util.fmtN(row[s].workers_col[1]) + '</td>' :
          '<td colspan=4 class="na">too few grads sampled</td>') + '</tr>'
      }
      tt.show('<div class="tt-title">' + esc(full ? full.name : row.short) + '</div>' +
        '<table class="tt-tab"><tr><td></td><td>2000</td><td>2024</td><td>chg</td><td>grads</td></tr>' + line('men') + line('women') + '</table>',
        X(d.v) + c.margin.left, Y(d.v) + c.margin.top)
    }, function(){ hlSel.at({r: 0}); hlLine.at({d: null}); tt.hide() })
  }

  util.seg(sectionSel, genderState, () => render(true))
  render(false)
}
