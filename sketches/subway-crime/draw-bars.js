// Vertical bars by year, 2010/2011 - 2026, on a fixed year axis so gaps stay visible.
function yearChart(sel, years, yMax, height){
  var c = util.chart(sel, height || 220, {left: 40, right: 20, top: 14, bottom: 24})
  c.x = d3.scaleBand().domain(years).range([0, c.width]).padding(.2)
  c.y.domain([0, yMax]).nice()
  c.xAxis = d3.axisBottom(c.x).tickFormat(d => util.isMobile() ? (d % 5 == 0 ? d : '') : "'" + String(d).slice(2))
  c.yAxis.ticks(5)
  d3.drawAxis(c)
  util.ggPlot(c, {noX: true})
  return c
}

window.drawCompstat = function(data){
  var rows = data.compstatYears
  var c = yearChart('.c-compstat .chart', d3.range(2010, 2027), 2200)
  util.pandemicBand(c)
  var bw = c.x.bandwidth(), f = d3.format(',')
  var col = d => d.year == 2026 ? [util.NAVY, util.LIGHT] : ['#6f7c8e', '#c4cad3']
  var short = h => /^RECON/.test(h) ? 'reconstructed from NYPD complaint records' : /^MTA/.test(h) ? 'MTA committee book' :
    /^first/.test(h) ? 'CompStat, as first reported' : /back-calc/.test(h) ? 'CompStat, revised (from % change)' : 'CompStat, revised'
  var src = p => '<span style="color:#999">' + short(p.how) + '</span>'
  var g = c.svg.appendMany('g', rows).translate(d => [c.x(d.year), 0])
    .on('mouseover', d => util.tt('<b>' + d.year + '</b> through Oct 11: ' + f(d.oct.v) + '<br>' + src(d.oct) +
      (d.jun ? '<br>through Jun 30: ' + f(d.jun.v) + '<br>' + src(d.jun) : '')))
    .on('mouseout', util.ttHide)
  g.filter(d => d.jun).append('rect')
    .at({width: bw, y: d => c.y(d.jun.v), height: d => c.height - c.y(d.jun.v), fill: d => col(d)[0]})
  // reconstructed from complaint records (2011 Oct): dashed outline, a different source
  g.append('rect')
    .at({width: bw, y: d => c.y(d.oct.v), height: d => (d.jun ? c.y(d.jun.v) : c.height) - c.y(d.oct.v),
         fill: d => d.oct.recon ? '#e1e5ea' : d.jun ? col(d)[1] : '#9aa4b2',
         stroke: d => d.oct.recon ? '#6f7c8e' : 'none', strokeDasharray: '2 1.5', strokeWidth: .8})
  g.append('rect').at({width: bw, height: c.height, fill: 'rgba(0,0,0,0)'})
  g.filter(d => !util.isMobile() || d.year == 2026).append('text.annotation')
    .text(d => d3.format(',')(d.oct.v))
    .at({x: bw/2, y: d => c.y(d.oct.v) - 4, textAnchor: 'middle', fontSize: 9.5,
         fill: d => d.year == 2026 ? util.NAVY : d.oct.recon ? '#999' : '#555'})
}

// Subway murders by year, 1989-2026. 1997-2025: NYPD Transit Bureau annual table. 1989-1994: Transit
// Police counts from press accounts (hollow; 1989 low confidence, dashed). Gaps = no full-year figure.
// 2019+ split Jan-Jun / Jul-Dec (2026: Jul-Sep). 2026's unconfirmed 7th killing: dashed box.
window.drawMurder = function(data){
  var mob = util.isMobile(), years = d3.range(1989, 2027)
  var c = util.chart('.c-murder .chart', 190, {left: 40, right: 46, top: 14, bottom: 24})
  c.x = d3.scaleBand().domain(years).range([0, c.width]).padding(.2)
  c.y.domain([0, 28])
  c.xAxis = d3.axisBottom(c.x).tickValues(years.filter(d => d % (mob ? 10 : 5) == 0))
  c.yAxis.ticks(3)
  d3.drawAxis(c)
  util.ggPlot(c, {noX: true})
  util.pandemicBand(c)
  var bw = c.x.bandwidth(), GRAY = '#8792a2', PRESS = '#f7f8f9'
  var g = c.svg.appendMany('g', data.murders).translate(d => [c.x(d.year), 0])
    .on('mouseover', d => util.tt('<b>' + d.year + '</b> ' +
      (d.n == null ? 'no full-year figure<br><span style="color:#999">' + (d.src || d.note) + '</span>' :
      d.n + ' murders' + (d.ytd ? ' through Sep 30' : '') +
      (d.a != null ? '<br>Jan–Jun ' + d.a + ', ' + (d.ytd ? 'Jul–Sep ' : 'Jul–Dec ') + d.b : '') +
      (d.unverified ? '<br>a 7th killing, Oct 17, is reported but unconfirmed' : '') +
      '<br><span style="color:#999">' + (d.press ? 'Transit Police, press accounts' + (d.conf == 'low' ? ', low confidence' : '') :
        d.year == 2026 ? 'NYPD Transit Bureau through Aug, press for Sep 30' : 'NYPD Transit Bureau, by report date') +
      (d.year == 1991 ? '; excludes 5 Union Square crash deaths' : '') + '</span>')))
    .on('mouseout', util.ttHide)
  var h = v => c.height - c.y(v)
  var n = g.filter(d => d.n != null)
  n.filter(d => d.a == null).append('rect')
    .at({x: d => d.press ? .5 : 0, width: d => d.press ? bw - 1 : bw, y: d => c.y(d.n) + (d.press ? .5 : 0),
         height: d => h(d.n) - (d.press ? .5 : 0), fill: d => d.press ? PRESS : GRAY,
         stroke: d => d.press ? GRAY : 'none', strokeDasharray: d => d.conf == 'low' ? '2 1.5' : 'none', strokeWidth: 1})
  var col = d => d.ytd ? [util.NAVY, util.LIGHT] : ['#6f7c8e', '#c4cad3']
  n.filter(d => d.a != null).append('rect')
    .at({width: bw, y: d => c.y(d.a), height: d => h(d.a), fill: d => col(d)[0]})
  n.filter(d => d.a != null).append('rect')
    .at({width: bw, y: d => c.y(d.n), height: d => h(d.b), fill: d => col(d)[1]})
  n.filter(d => d.unverified).append('rect')
    .at({x: .4, width: bw - .8, y: d => c.y(d.n + d.unverified), height: d => h(d.unverified) - .4, fill: 'none',
         stroke: util.NAVY, strokeDasharray: '2 1.5', strokeWidth: .8})
  g.filter(d => d.n == null && !mob).append('text').text('n/a')
    .at({x: bw/2, y: c.height - 3, textAnchor: 'middle', fontSize: 8, fill: '#9aa'})
  g.append('rect').at({width: bw, height: c.height, fill: 'rgba(0,0,0,0)'})

  var show = d => d.n != null && (!mob || d.ytd || d.year == 1990 || d.year == 2022 || d.year == 2024)
  g.filter(show).append('text.annotation').text(d => d.n + (d.ytd ? ' so far' : ''))
    // 2026: to the right of the bar, so it never sits over the 2024-25 bars
    .at({x: d => d.ytd ? bw + 3 : bw/2, y: d => d.ytd ? c.y(d.n) + 3 : c.y(d.n) - 4, textAnchor: d => d.ytd ? 'start' : 'middle',
         fontSize: 9.5, fill: d => d.ytd ? util.NAVY : d.press ? '#888' : '#555', stroke: '#fff'})
}
