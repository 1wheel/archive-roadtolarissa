// early grades: PK alone 2013-14..2016-17 (before 3K for All), 3K and PK split from 2021-22.
// 2005-06..2012-13 pre-K omits community-based sites and 2017-18..2020-21 lumps 3K+PK, so those are left out.
function earlyVal(d, y, g, mode){
  if (mode == 'withCharter' && y < 2011) return null
  var e = d.early.find(e => e.year == y)
  if (!e) return null
  if (y >= 2013 && y <= 2016) return g == 'PK' ? e['3K+PK'] : null
  if (y >= 2021) return e[g]
  return null
}
var yearColor = y => d3.interpolateRgb('#c9d3df', util.NAVY)((y - 2005) / 20)
var gradeColor = g => g == '3K' || g == 'PK' ? '#999' : d3.interpolateViridis(.92 - util.GR.indexOf(g) / 12 * .92)

window.drawByGrade = function(d){
  var sel = d3.select('.c-bygrade'), st = window.bgState = window.bgState || {mode: 'doe'}
  util.buttons(sel.select('.controls'), st, () => drawByGrade(d))
  var grades = ['3K', 'PK'].concat(util.GR)
  var years = d3.range(st.mode == 'doe' ? 2005 : 2011, 2026)
  var series = years.map(y => ({year: y, pts: grades.map(g => {
    var v = g == '3K' || g == 'PK' ? earlyVal(d, y, g, st.mode) : util.val(d.byKey[y + ':' + g], st.mode)
    return {g, v, year: y}
  })}))

  var c = util.chart(sel.select('.chart').node(), 300, {left: 44, right: 56, top: 10, bottom: 26})
  c.x = d3.scalePoint().domain(grades).range([0, c.width])
  c.y.domain([0, d3.max(series, s => d3.max(s.pts, p => p.v))]).nice()
  c.xAxis = d3.axisBottom(c.x)
  c.yAxis = d3.axisLeft(c.y).ticks(5).tickFormat(util.fk)
  d3.drawAxis(c); util.ggPlot(c)

  var line = d3.line().defined(p => p.v != null).x(p => c.x(p.g)).y(p => c.y(p.v))
  var paths = c.svg.appendMany('path', series)
    .at({d: s => line(s.pts), fill: 'none', stroke: s => yearColor(s.year), strokeWidth: 1.5})
  var lab = c.svg.append('text.label').at({textAnchor: 'start'})
  function hi(s){
    paths.at({stroke: p => p == s ? util.NAVY : yearColor(p.year), strokeWidth: p => p == s ? 3 : 1.5, opacity: p => !s || p == s ? 1 : .35})
    if (s) paths.filter(p => p == s).raise()
    var last = s && s.pts[s.pts.length - 1]
    lab.text(s ? util.sy(s.year) : '').at({x: c.width + 6, y: last ? c.y(last.v) + 4 : 0})
  }
  // end labels for first and last year
  c.svg.appendMany('text.label', [series[0], series[series.length - 1]])
    .text(s => util.sy(s.year)).at({x: c.width + 6, y: s => c.y(s.pts[s.pts.length - 1].v) + 4, fill: s => yearColor(s.year)})
    .at({dy: (s, i) => i ? -4 : 8})

  // hover: nearest line under the pointer
  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var m = d3.mouse(this), gi = Math.round(m[0] / c.x.step()), g = grades[gi]
      var best = d3.scan(series, (a, b) => dist(a) - dist(b))
      function dist(s){ var p = s.pts[gi]; return p && p.v != null ? Math.abs(c.y(p.v) - m[1]) : 1e9 }
      var s = series[best], p = s.pts[gi]
      hi(s)
      if (p && p.v != null) util.tt('<b>' + util.sy(s.year) + '</b><br>' + util.gradeName(g) + ': ' + util.f(p.v))
    })
    .on('mouseout', () => { hi(null); util.ttHide() })
}

window.drawByYear = function(d){
  var sel = d3.select('.c-byyear'), st = window.byState = window.byState || {mode: 'doe'}
  util.buttons(sel.select('.controls'), st, () => drawByYear(d))
  var years = d3.range(st.mode == 'doe' ? 2005 : 2011, 2026)
  var grades = ['3K', 'PK'].concat(util.GR)
  var series = grades.map(g => ({g, pts: years.map(y => ({year: y, g,
    v: g == '3K' || g == 'PK' ? earlyVal(d, y, g, st.mode) : util.val(d.byKey[y + ':' + g], st.mode)}))}))

  var c = util.chart(sel.select('.chart').node(), 340, {left: 44, right: 40, top: 10, bottom: 26})
  c.x = d3.scaleLinear().domain([years[0], 2025]).range([0, c.width])
  c.y.domain([0, d3.max(series, s => d3.max(s.pts, p => p.v))]).nice()
  c.xAxis = d3.axisBottom(c.x).tickValues(years.filter(y => y % (util.isMobile() ? 5 : 2) == (util.isMobile() ? 0 : 1))).tickFormat(y => "'" + String(y).slice(2) + '-' + String(y + 1).slice(2))
  c.yAxis = d3.axisLeft(c.y).ticks(5).tickFormat(util.fk)
  d3.drawAxis(c); util.ggPlot(c)

  var line = d3.line().defined(p => p.v != null).x(p => c.x(p.year)).y(p => c.y(p.v))
  var paths = c.svg.appendMany('path', series)
    .at({d: s => line(s.pts), fill: 'none', stroke: s => gradeColor(s.g), strokeWidth: 1.5})
  c.svg.appendMany('circle', series.filter(s => s.g == '3K' || s.g == 'PK').reduce((a, s) => a.concat(s.pts.filter(p => p.v != null)), []))
    .at({cx: p => c.x(p.year), cy: p => c.y(p.v), r: 1.8, fill: '#999'})

  // right-edge labels, nudged apart
  var labs = series.map(s => { var p = s.pts[s.pts.length - 1]; return {s, y: c.y(p.v)} }).sort((a, b) => a.y - b.y)
  labs.forEach((l, i) => { if (i && l.y - labs[i - 1].y < 11) l.y = labs[i - 1].y + 11 })
  var tl = c.svg.appendMany('text.label', labs).text(l => util.gradeName(l.s.g))
    .at({x: c.width + 6, y: l => l.y + 4, fill: l => gradeColor(l.s.g), fontSize: 10})

  function hi(s){
    paths.at({strokeWidth: p => p == s ? 3 : 1.5, opacity: p => !s || p == s ? 1 : .3})
    tl.at({opacity: l => !s || l.s == s ? 1 : .3})
  }
  c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mousemove', function(){
      var m = d3.mouse(this), y = Math.round(c.x.invert(m[0]))
      var cand = series.map(s => ({s, p: s.pts.find(p => p.year == y)})).filter(o => o.p && o.p.v != null)
      var o = cand[d3.scan(cand, (a, b) => Math.abs(c.y(a.p.v) - m[1]) - Math.abs(c.y(b.p.v) - m[1]))]
      if (!o) return
      hi(o.s)
      util.tt('<b>' + util.gradeName(o.s.g) + (o.s.g.length < 3 && o.s.g != 'K' && o.s.g != 'PK' ? ' grade' : '') + '</b>, ' + util.sy(y) + '<br>' + util.f(o.p.v))
    })
    .on('mouseout', () => { hi(null); util.ttHide() })
}
