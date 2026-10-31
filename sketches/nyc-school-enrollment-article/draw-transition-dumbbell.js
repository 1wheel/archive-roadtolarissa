// Section 2: per transition (K->1..7->8), mean % change: district / + charter / + private, comptroller's seven classes
window.drawTransitionDumbbell = function(data){
  var mob = util.isMobile()
  var rows = data.main.transitionsReport
  var keys = [
    {key: 'district', label: 'District', color: '#b5b5b5'},
    {key: 'withCharter', label: '+ charter', color: util.LIGHT},
    {key: 'combined', label: '+ private', color: util.NAVY},
  ]
  var rowH = mob ? 40 : 36
  var c = util.chart('.c-transition-dumbbell .chart', rowH * rows.length + 8,
    {left: mob ? 40 : 70, right: mob ? 14 : 30, top: mob ? 10 : 28, bottom: 26})
  c.x.domain([-6, 1.5])
  c.y = d3.scaleBand().domain(rows.map(d => d.transition)).range([0, c.height - 8]).paddingInner(0)
  var Y = t => c.y(t) + c.y.bandwidth()/2
  var r = mob ? 5.5 : 6.5

  c.xAxis.tickValues(d3.range(-6, 2, mob ? 2 : 1)).tickFormat(d => d ? util.pct(d, 0) : '0')
  d3.drawAxis(c)
  c.svg.select('.y').remove()
  util.ggPlot(c, {noY: true})

  // 5->6 highlight band
  c.svg.append('rect').at({x: 0, width: c.width, y: c.y('5->6'), height: c.y.bandwidth(), fill: '#d9e0ea'})
  c.svg.append('path.zero').at({d: `M${c.x(0)},0V${c.height}`})

  // row labels
  c.svg.appendMany('text', rows)
    .at({x: -8, y: d => Y(d.transition), dy: '.33em', textAnchor: 'end', fill: d => d.transition == '5->6' ? '#222' : '#666'})
    .st({fontWeight: d => d.transition == '5->6' ? 600 : 400})
    .text(d => mob ? util.trShort(d.transition) : util.trName(d.transition))

  var rowG = c.svg.appendMany('g', rows).translate(d => [0, Y(d.transition)])
  rowG.append('path').at({
    d: d => { var v = keys.map(k => c.x(d[k.key])); return `M${d3.min(v)},0H${d3.max(v)}` },
    stroke: '#999', strokeWidth: 1.5})
  keys.forEach(k => rowG.append('circle').at({cx: d => c.x(d[k.key]), r, fill: k.color, stroke: '#fff', strokeWidth: 1.5}))

  // hover target per row
  rowG.append('rect').at({x: -c.margin.left, width: c.width + c.margin.left, y: -c.y.bandwidth()/2, height: c.y.bandwidth(), fill: 'rgba(0,0,0,0)'})
    .on('mouseover', d => util.tt(`<div class='tt-h'>${util.trName(d.transition)} grade</div>` +
      keys.map(k => util.ttRow(k.key == 'district' ? 'District only' : k.key == 'withCharter' ? 'District + charter' : 'All schools', util.pct(d[k.key]), k.color)).join('') +
      util.ttRow('Census, matching ages', util.pct(d.census))))
    .on('mouseout', util.ttHide)

  // series key: direct labels on the top row on desktop, an HTML key line above the chart on phones
  if (mob){
    d3.select('.c-transition-dumbbell .chart').insert('div.key', ':first-child')
      .html(keys.map(k => `<span class='k' style='background:${k.color}'></span>${k.label == 'District' ? 'District only' : k.label}`).join(''))
  } else {
    var top = rows[0], ty = Y(top.transition) - r - 6
    keys.forEach(k => util.note(c.svg, c.x(top[k.key]), ty, k.label, {anchor: 'middle', cls: k.key == 'combined' ? '' : 'muted'}))
  }

  // 5->6 callouts
  var s = rows.find(d => d.transition == '5->6'), sy = Y('5->6')
  util.note(c.svg, c.x(s.district) - 4, sy + r + 9, mob ? 'Largest, district only' : 'Largest drop, district only', {cls: 'dark'})
  if (mob){
    util.note(c.svg, c.x(s.combined) + 4, sy - r - 8, '6th of 8, all schools', {anchor: 'middle'})
  } else {
    util.note(c.svg, c.x(s.combined) + r + 5, sy, '6th of 8 with all schools')
  }
}
