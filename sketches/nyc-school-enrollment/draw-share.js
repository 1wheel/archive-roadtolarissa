util.sectors = [
  {key: 'doe',       label: 'district',   color: util.NAVY},
  {key: 'charter',   label: 'charter',    color: '#6d8fbd'},
  {key: 'nonpublic', label: 'private',    color: '#b9c6d8'},
  {key: 'home',      label: 'home',       color: '#d6b98f'},
]
function key(sel, items){
  sel.html('').appendMany('span', items).html(s => '<span class="k" style="background:' + s.color + (s.border ? ';border:1px solid #333;box-sizing:border-box' : '') + '"></span>' + s.label)
}

// change in each sector as one class moves up a grade; dot = all three summed; diamond = Census age cohort
window.drawFlows = function(d){
  var sel = d3.select('.c-flows'), st = window.flState = window.flState || {a: '5'}
  var GR = util.GR
  sel.select('.trans').html('').appendMany('button', GR.slice(0, -1))
    .text(g => util.gradeName(g) + '→' + util.gradeName(GR[GR.indexOf(g) + 1]))
    .classed('on', g => g == st.a).on('click', g => { st.a = g; drawFlows(d) })
  var secs = util.sectors.slice(0, 3)
  key(sel.select('.key'), secs.concat([{label: 'all three', color: '#222'}, {label: 'Census estimate of children', color: '#fff', border: 1}]))

  var a = st.a, b = GR[GR.indexOf(a) + 1]
  var years = d3.range(2012, 2026)
  var rows = years.map(y => {
    var A = d.byKey[(y - 1) + ':' + a], B = d.byKey[y + ':' + b], r = {year: y, A, B}
    secs.forEach(s => r[s.key] = B[s.key] - A[s.key])
    r.all = r.doe + r.charter + r.nonpublic
    r.pop = B.pop - A.pop
    var pos = 0, neg = 0
    r.stack = secs.map(s => { var v = r[s.key], y0 = v >= 0 ? pos : neg; if (v >= 0) pos += v; else neg += v; return {s, y0, y1: y0 + v, v} })
    return r
  })

  var c = util.chart(sel.select('.chart').node(), 280, {left: 50, right: 10, top: 10, bottom: 26})
  c.x = d3.scaleBand().domain(years).range([0, c.width]).padding(.25)
  var lo = d3.min(rows, r => Math.min(d3.sum(r.stack, s => Math.min(0, s.v)), r.pop, r.all))
  var hi = d3.max(rows, r => Math.max(d3.sum(r.stack, s => Math.max(0, s.v)), r.pop, r.all))
  var m = Math.max(Math.abs(lo), Math.abs(hi), 4000)
  c.y.domain([-m, m]).nice()
  c.xAxis = d3.axisBottom(c.x).tickValues(years.filter(y => !util.isMobile() || y % 3 == 0)).tickFormat(y => "'" + String(y).slice(2) + '-' + String(y + 1).slice(2))
  c.yAxis = d3.axisLeft(c.y).ticks(6).tickFormat(v => (v > 0 ? '+' : '') + util.fk(v))
  d3.drawAxis(c); util.ggPlot(c, {noX: true})
  c.svg.append('path').at({d: 'M 0 ' + c.y(0) + ' H ' + c.width, stroke: '#888'})

  var bw = c.x.bandwidth(), f = v => (v > 0 ? '+' : '') + util.f(Math.round(v))
  var g = c.svg.appendMany('g', rows).translate(r => [c.x(r.year), 0])
  g.appendMany('rect', r => r.stack)
    .at({width: bw, y: s => c.y(Math.max(s.y0, s.y1)), height: s => Math.abs(c.y(s.y0) - c.y(s.y1)), fill: s => s.s.color})
  g.append('circle').at({cx: bw/2, cy: r => c.y(r.all), r: 3.5, fill: '#222', stroke: '#fff'})
  g.append('path').at({d: r => 'M ' + bw/2 + ' ' + (c.y(r.pop) - 5) + ' l 5 5 l -5 5 l -5 -5 Z', fill: '#fff', stroke: '#222', strokeWidth: 1.2})
  g.append('rect').at({x: -c.x.step()*c.x.paddingInner()/2, width: c.x.step(), height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', r => util.tt('<b>' + util.gradeName(a) + ' in ' + util.sy(r.year - 1) + ' → ' + util.gradeName(b) + ' in ' + util.sy(r.year) + '</b><br>' +
      secs.map(s => s.label + ': ' + util.f(r.A[s.key]) + ' → ' + util.f(r.B[s.key]) + ' (' + f(r[s.key]) + ')').join('<br>') +
      '<br>all three: ' + f(r.all) + '<br>Census estimate of children: ' + util.f(r.A.pop) + ' → ' + util.f(r.B.pop) + ' (' + f(r.pop) + ')'))
    .on('mouseout', util.ttHide)
}

// stacked share of the Census age cohort, by grade, for one school year
window.drawShare = function(d){
  var sel = d3.select('.c-share'), st = window.shState = window.shState || {year: 2025}
  var ctl = sel.select('.years')
  if (!ctl.select('input').size()){
    ctl.append('input').at({type: 'range', min: 2011, max: 2025, step: 1, value: st.year})
      .on('input', function(){ st.year = +this.value; drawShare(d) })
    ctl.append('span.yr')
    key(sel.select('.key'), util.sectors)
  }
  ctl.select('.yr').text(util.sy(st.year))

  var rows = util.GR.map(g => {
    var r = d.byKey[st.year + ':' + g], pos = 0
    return {g, r, stack: util.sectors.map(s => { var v = (r[s.key] || 0) / r.pop, y0 = pos; pos += v; return {s, y0, y1: pos, n: r[s.key]} }), tot: pos}
  })
  var c = util.chart(sel.select('.chart').node(), 280, {left: 44, right: 10, top: 10, bottom: 26})
  c.x = d3.scaleBand().domain(util.GR).range([0, c.width]).padding(.18)
  c.y.domain([0, 1.2])
  c.xAxis = d3.axisBottom(c.x)
  c.yAxis = d3.axisLeft(c.y).tickValues([0, .2, .4, .6, .8, 1, 1.2]).tickFormat(d3.format('.0%'))
  d3.drawAxis(c); util.ggPlot(c, {noX: true})
  var bw = c.x.bandwidth()
  var g = c.svg.appendMany('g', rows).translate(r => [c.x(r.g), 0])
  g.appendMany('rect', r => r.stack.filter(s => s.n))
    .at({width: bw, y: s => c.y(Math.min(1.2, s.y1)), height: s => Math.max(0, c.y(s.y0) - c.y(Math.min(1.2, s.y1))), fill: s => s.s.color})
  c.svg.append('path').at({d: 'M 0 ' + c.y(1) + ' H ' + c.width, stroke: '#222', strokeDasharray: '3 2'})
  g.filter(() => !util.isMobile()).append('text.label').text(r => d3.format('.0%')(r.tot)).at({x: bw/2, y: r => c.y(Math.min(1.2, r.tot)) - 4, textAnchor: 'middle', fontSize: util.isMobile() ? 8 : 10})
  g.append('rect').at({width: bw, height: c.height, fill: 'rgba(0,0,0,0)'})
    .on('mouseover', r => util.tt('<b>' + util.gradeName(r.g) + (r.g == 'K' ? '' : ' grade') + ', ' + util.sy(st.year) + '</b><br>' +
      r.stack.map(s => s.s.label + ': ' + (s.n == null ? 'n/a' : util.f(s.n) + ' (' + d3.format('.1%')(s.y1 - s.y0) + ')')).join('<br>') +
      '<br>enrolled: ' + util.f(Math.round(d3.sum(r.stack, s => s.n || 0))) + '<br>Census estimate of children: ' + util.f(r.r.pop)))
    .on('mouseout', util.ttHide)
}
