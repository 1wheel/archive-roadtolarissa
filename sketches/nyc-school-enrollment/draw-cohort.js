// cohort change: enrollment in grade g+1 in year y+1 over grade g in year y, plotted at y+1
window.drawCohort = function(d){
  var sel = d3.select('.c-cohort'), st = window.coState = window.coState || {mode: 'doe', hs: '0'}
  util.buttons(sel.select('.controls'), st, () => drawCohort(d))
  var GR = util.GR, last = st.hs == '1' ? 12 : 8
  var trans = d3.range(0, last).map(i => ({a: GR[i], b: GR[i + 1], key: GR[i] + '→' + GR[i + 1]}))
  trans.forEach(t => {
    t.pts = d3.range(2006, 2026).map(y => {
      var A = util.val(d.byKey[(y - 1) + ':' + t.a], st.mode), B = util.val(d.byKey[y + ':' + t.b], st.mode)
      return {year: y, t, A, B, v: A && B ? B / A - 1 : null}
    })
  })
  var is56 = t => t.a == '5'

  var c = util.chart(sel.select('.chart').node(), 300, {left: 44, right: 56, top: 10, bottom: 26})
  c.x = d3.scaleLinear().domain([2006, 2025]).range([0, c.width])
  var all = d3.merge(trans.map(t => t.pts.map(p => p.v).filter(v => v != null)))
  var ext = [Math.min(-.1, d3.min(all)) - .01, Math.max(.05, d3.max(all)) + .01]
  c.y.domain(ext)
  c.xAxis = d3.axisBottom(c.x).tickValues(d3.range(2006, 2026).filter(y => y % (util.isMobile() ? 5 : 2) == (util.isMobile() ? 0 : 1))).tickFormat(y => "'" + String(y).slice(2) + '-' + String(y + 1).slice(2))
  c.yAxis = d3.axisLeft(c.y).ticks(6).tickFormat(d3.format('+.0%'))
  d3.drawAxis(c); util.ggPlot(c)
  c.svg.append('path').at({d: 'M 0 ' + c.y(0) + ' H ' + c.width, stroke: '#aaa'})

  var line = d3.line().defined(p => p.v != null).x(p => c.x(p.year)).y(p => c.y(Math.max(ext[0], Math.min(ext[1], p.v))))
  var col = t => is56(t) ? util.NAVY : '#a7b0bb'
  var paths = c.svg.appendMany('path', trans.slice().sort((a, b) => is56(a) - is56(b)))
    .at({d: t => line(t.pts), fill: 'none', stroke: col, strokeWidth: t => is56(t) ? 2.5 : 1.2})
  c.svg.appendMany('circle', trans.filter(is56)[0].pts.filter(p => p.v != null))
    .at({cx: p => c.x(p.year), cy: p => c.y(p.v), r: 2.5, fill: util.NAVY})
  var lab56 = trans.filter(is56)[0].pts.filter(p => p.v != null).slice(-1)[0]
  c.svg.append('text.label').text('5th → 6th').at({x: c.width + 6, y: c.y(lab56.v) + 4, fill: util.NAVY, fontWeight: 600})
  var hl = c.svg.append('text.label').at({x: c.width + 6})

  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var m = d3.mouse(this), y = Math.round(c.x.invert(m[0]))
      var cand = trans.map(t => t.pts.find(p => p.year == y)).filter(p => p && p.v != null)
      var p = cand[d3.scan(cand, (a, b) => Math.abs(c.y(a.v) - m[1]) - Math.abs(c.y(b.v) - m[1]))]
      if (!p) return
      paths.at({stroke: t => t == p.t ? util.NAVY : col(t), strokeWidth: t => t == p.t || is56(t) ? 2.5 : 1.2, opacity: t => t == p.t || is56(t) ? 1 : .5})
      var lp = p.t.pts.filter(q => q.v != null).slice(-1)[0]
      hl.text(is56(p.t) ? '' : util.gradeName(p.t.a) + ' → ' + util.gradeName(p.t.b)).at({y: c.y(Math.max(ext[0], Math.min(ext[1], lp.v))) + 4})
      util.tt('<b>' + util.gradeName(p.t.a) + ' → ' + util.gradeName(p.t.b) + '</b><br>' +
        util.gradeName(p.t.a) + ' in ' + util.sy(p.year - 1) + ': ' + util.f(p.A) + '<br>' +
        util.gradeName(p.t.b) + ' in ' + util.sy(p.year) + ': ' + util.f(p.B) + '<br>' + d3.format('+.1%')(p.v))
    })
    .on('mouseout', () => { paths.at({stroke: col, strokeWidth: t => is56(t) ? 2.5 : 1.2, opacity: 1}); hl.text(''); util.ttHide() })
}
