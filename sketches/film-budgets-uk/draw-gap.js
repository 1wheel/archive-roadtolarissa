// One row per film: press figure at release (range) vs net cost in company accounts (dot) and gross (tick).
window.drawGap = function(films){
  var rowH = 17
  var uk = films.filter(d => d.uk).sort((a, b) => b.net/(b.n || 1) - a.net/(a.n || 1))
  var non = films.filter(d => !d.uk)
  non.forEach(d => { var n = d.n || 1; d.pl = d.lo/n; d.ph = d.hi/n; d.vn = d.net && d.net/n; d.vg = d.gross && d.gross/n })
  uk.forEach(d => { var n = d.n || 1; d.pl = d.lo/n; d.ph = d.hi/n; d.vn = d.net/n; d.vg = d.gross/n; d.vr = d.rnet && d.rnet/n })
  var rows = uk.concat([{gap: true}], non)
  rows.forEach((d, i) => d.i = i)

  var sel = d3.select('.c-gap .chart').html('')
  var W = Math.min(sel.node().getBoundingClientRect().width, 900)
  var mobile = W < 600
  var c = d3.conventions({sel, totalWidth: W, height: rows.length*rowH, margin: {top: 4, right: 44, bottom: 26, left: mobile ? 132 : 250}})
  c.x = d3.scaleLinear().domain([0, 720]).range([0, c.width])
  c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).ticks(mobile ? 3 : 7).tickFormat(d => '$' + d + 'M'))
  ggPlot(c)
  c.svg.selectAll('.x text').at({y: 6})

  var g = c.svg.appendMany('g.row', rows).translate(d => [0, d.i*rowH + rowH/2])
  g.filter(d => d.gap).append('text.group').at({x: -8, y: 4, textAnchor: 'end'}).text('shot mainly outside the UK ↓')
  var r = g.filter(d => !d.gap)
  r.append('text.name').at({x: -8, y: 4, textAnchor: 'end'}).each(function(d){ fitText(d3.select(this), d.t + (d.n ? ' ÷' + d.n : ''), c.margin.left - 12) })
  r.append('line').at({x1: d => c.x(d.ph), x2: d => c.x(d.vn || d.vg), stroke: '#1d3557', strokeOpacity: .35, strokeWidth: 1})
  r.append('rect.press').at({x: d => c.x(d.pl) - 3, width: d => c.x(d.ph) - c.x(d.pl) + 6, y: -4, height: 8, rx: 4, fill: '#b3b9c0'})
  r.filter(d => d.vg).append('path').at({d: d => `M${c.x(d.vg)} -6 V 6`, stroke: '#1d3557', strokeWidth: 1.5})
  r.filter(d => d.vr && Math.abs(d.vr - d.vn) > 2).append('circle').at({cx: d => c.x(d.vr), r: 3.5, fill: '#fff', stroke: '#1d3557', strokeWidth: 1.5})
  r.filter(d => d.vn).append('circle').at({cx: d => c.x(d.vn), r: 4.5, fill: '#1d3557', stroke: '#fff'})
  r.append('text.ratio').at({x: d => c.x(Math.max(d.vn || 0, d.vg || 0)) + 7, y: 4})
    .text(d => (d.vn || d.vg) && (d.vn ? (d.vn/((d.pl + d.ph)/2)).toFixed(2) + '×' : (d.vg/((d.pl + d.ph)/2)).toFixed(2) + '× gross'))
  r.append('rect').at({x: -c.margin.left, y: -rowH/2, width: c.width + c.margin.left + c.margin.right, height: rowH, fill: 'transparent'})
    .on('mouseover', d => tt.show(`<b>${esc(d.full)}</b> (${d.y})` + (d.n ? ` — figures ÷${d.n} per film` : '') +
      `<br>Press at release: ${d.lo == d.hi ? fmt(d.lo) : fmt(d.lo) + '–' + fmt(d.hi)}${d.psrc ? ' <span class=l>(' + esc(d.psrc) + ')</span>' : ''}` +
      (d.gross ? `<br>Filed cost, gross: ${fmt(d.gross)}` : '') + (d.credit ? `<br>Tax credit: ${fmt(d.credit)}` : '') +
      (d.net ? `<br>Net: <b>${fmt(d.net)}</b>` : '') + (d.rnet ? `<br>Net filed by end of release-year accounts: ${fmt(d.rnet)}` : '') +
      (d.pflag ? `<br><span class=l>press figure caveat: ${esc(d.pflag)}</span>` : '') +
      `<br>${esc(d.spv)}${d.chn ? ' · Companies House ' + esc(d.chn) : ''}` + (d.ev ? `<br><span class=l>${esc(d.ev)}</span>` : '') +
      (d.ver === false ? '<br><span class=l>figure from press reports of the filing, not re-summed by us</span>' : '') +
      `<br><span class=l>shot: ${esc(d.shoot)}</span>`))
    .on('mousemove', tt.move).on('mouseout', tt.hide)
}
