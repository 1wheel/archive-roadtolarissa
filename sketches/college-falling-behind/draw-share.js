// Did the occupation's college share rise or fall, and how did its grads' rank move?
// arrows: x = BA+ share of the job's full-time workers, y = grads' median percentile,
//         one arrow per occupation from 2000 to 2024, navy if the share rose, orange if it fell.
// delta:  x = change in BA+ share, y = change in percentile, colored by 2024 share.
var shareState = {mode: 'arrows'}
var UPC = '#1d3557', DOWNC = '#d1603d'
var SHARE_LABELS = {2310: 'Elementary teachers', 3930: 'Security guards', 4720: 'Cashiers', 3255: 'Registered nurses',
  2100: 'Lawyers', 3850: 'Police', 4700: 'Retail supervisors', 20: 'General managers'}

window.drawShare = function(data){
  var occ = data.occ, sectionSel = d3.select('.c-share'), chartSel = sectionSel.select('.chart')
  var w = util.width(chartSel, 700), mobile = w < 560
  var margin = {top: 12, right: 12, bottom: 40, left: 44}
  var side = Math.min(w - margin.left - margin.right, 560)
  var c = util.conv(chartSel, side + margin.left + margin.right, side, margin)
  var tt = chartSel.node().__tt || (chartSel.node().__tt = util.tooltip(chartSel))
  var r = d3.scaleSqrt().domain([0, 5e6]).range([0, mobile ? 10 : 15])
  var dots = occ.slice().sort((a, b) => b.workers[1] - a.workers[1])
  var up = d => d.col_share[1] >= d.col_share[0]

  // legend slot: both legends drawn once, toggled by visibility so nothing reflows
  var legSel = sectionSel.select('.legend').html('')
  var arrowLeg = legSel.append('span.leg-arrows')
  ;[[UPC, 'share with a degree rose'], [DOWNC, 'fell']].forEach(([col, txt]) => {
    var s = arrowLeg.append('span.leg-item')
    s.append('svg').at({width: 22, height: 10}).append('path').at({d: 'M1,5H18M14,1L19,5L14,9', stroke: col, fill: 'none', strokeWidth: 1.6})
    s.append('span').text(txt)
  })
  var gradLeg = legSel.append('span.leg-wrap')
  util.legend(gradLeg, mobile ? 110 : 150)
  gradLeg.insert('span.leg-label', ':first-child').text('share with a degree, 2024')

  var defs = c.svg.append('defs')
  ;[['up', UPC], ['down', DOWNC]].forEach(([id, col]) => {
    defs.append('marker').at({id: 'ah-' + id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto'})
      .append('path').at({d: 'M0,1L9,5L0,9Z', fill: col})
  })

  var axisSel = c.svg.append('g.axis-titles'), refSel = c.svg.append('g.ref')
  var arrowSel = c.svg.append('g.arrows').appendMany('path.arrow', dots)
    .at({stroke: d => up(d) ? UPC : DOWNC, strokeWidth: 1.1, fill: 'none', markerEnd: d => 'url(#ah-' + (up(d) ? 'up' : 'down') + ')'})
  var dotSel = c.svg.append('g.dots').appendMany('circle.dot', dots)
    .at({r: d => r(d.workers[1]), fill: d => util.shareColor(d.col_share[1]), stroke: '#fff', strokeWidth: .6})
  var hl = c.svg.append('circle.hl').at({r: 0, fill: 'none', stroke: '#111', strokeWidth: 1.6})
  var hlArrow = c.svg.append('path.hl').at({stroke: '#111', strokeWidth: 2.2, fill: 'none'})
  var labeled = dots.filter(d => SHARE_LABELS[d.occ2010] && (!mobile || [2310, 3930, 4720].includes(d.occ2010)))
  var labelSel = c.svg.append('g.labels').appendMany('text.annotation', labeled).text(d => SHARE_LABELS[d.occ2010])

  function render(animate){
    var arrows = shareState.mode == 'arrows'
    arrowLeg.st({visibility: arrows ? 'visible' : 'hidden'})
    gradLeg.st({visibility: arrows ? 'hidden' : 'visible'})
    c.x.domain(arrows ? [0, 1.03] : [-.15, .5])
    c.y.domain(arrows ? [.1, 1] : [-.27, .27])
    util.chrome(c, arrows ? [0, .2, .4, .6, .8, 1] : [-.1, 0, .1, .2, .3, .4],
      arrows ? [.2, .4, .6, .8, 1] : [-.2, -.1, 0, .1, .2],
      arrows ? util.pct : d => util.signed(d).replace('.0', ''),
      arrows ? d => Math.round(d*100) : d => util.signed(d).replace('.0', ''))

    var A0 = d => [c.x(d.col_share[0]), c.y(d.pct_col[0])], A1 = d => [c.x(d.col_share[1]), c.y(d.pct_col[1])]
    var D = d => [c.x(d.col_share[1] - d.col_share[0]), c.y(d.pct_col[1] - d.pct_col[0])]
    var P = arrows ? A1 : D

    refSel.html('')
    if (!arrows){
      refSel.append('path').at({d: 'M0,' + c.y(0) + 'H' + c.width + 'M' + c.x(0) + ',0V' + c.height,
        stroke: '#999', strokeWidth: 1, strokeDasharray: '4 3'})
    }
    axisSel.html('')
    axisSel.append('text.axis-title').at({x: c.width, y: c.height + 34, textAnchor: 'end'})
      .text(arrows ? 'share of full-time workers with a degree →' : 'change in share with a degree, pts →')
    axisSel.append('text.axis-title').at({x: 6, y: 14})
      .text(arrows ? '↑ grads’ earnings percentile' : '↑ change in grads’ percentile')

    var t = animate ? d3.transition().duration(600) : null
    arrowSel.at({opacity: arrows ? .55 : 0}).at({d: d => 'M' + A0(d) + 'L' + A1(d)})
    ;(t ? dotSel.transition(t) : dotSel).at({cx: d => P(d)[0], cy: d => P(d)[1], opacity: arrows ? 0 : .9})
    var shown = d => arrows || [2310, 3255, 2100].includes(d.occ2010)
    labelSel.st({display: d => shown(d) ? null : 'none'})
    util.placeLabels(labelSel.filter(shown), c, d => [P(d)[0], P(d)[1], 8, 'start', 4], animate)
    hl.at({r: 0}); hlArrow.at({d: null}); tt.hide()

    util.hover(c, dots, P, function(d){
      if (arrows){ hlArrow.at({d: 'M' + A0(d) + 'L' + A1(d)}); hl.at({r: 0}) }
      else { hl.at({cx: P(d)[0], cy: P(d)[1], r: r(d.workers[1]) + 2.5}); hlArrow.at({d: null}) }
      tt.show(
        '<div class="tt-title">' + esc(d.name) + '</div>' +
        '<table class="tt-tab"><tr><td></td><td>2000</td><td>2024</td><td>chg</td></tr>' +
        '<tr><td>share with a degree</td><td>' + util.pct(d.col_share[0]) + '</td><td>' + util.pct(d.col_share[1]) + '</td><td>' + util.signed(d.col_share[1] - d.col_share[0]) + '</td></tr>' +
        '<tr><td>grads&rsquo; percentile</td><td>' + util.pt(d.pct_col[0]) + '</td><td>' + util.pt(d.pct_col[1]) + '</td><td>' + util.signed(d.pct_col[1] - d.pct_col[0]) + '</td></tr>' +
        '<tr><td>all workers&rsquo; percentile</td><td>' + util.pt(d.pct_all[0]) + '</td><td>' + util.pt(d.pct_all[1]) + '</td><td>' + util.signed(d.pct_all[1] - d.pct_all[0]) + '</td></tr>' +
        '</table>' + util.codeNote(d), P(d)[0] + c.margin.left, P(d)[1] + c.margin.top)
    }, function(){ hl.at({r: 0}); hlArrow.at({d: null}); tt.hide() })
  }

  util.seg(sectionSel, shareState, () => render(true))
  render(false)
}
