// births per year for the current name
window.drawPanel = function(d, kind, sel, size){
  var isDigit = kind != 'year'
  var fmt = d3.format(',')
  sel.html('')

  var top = sel.append('div.top')
  top.append('div.name').text(d.name).append('span').text(d.sex == 'F' ? 'girls' : 'boys')
  top.append('div.share').html(kind == 'kl' ? d3.format('.2r')(d.kl) + ' bits <span>' + Math.round(d.decadeShare*100) + '% in ' + d.decade + 's</span>' : d3.format('.1f')(d.share*100) + '% <span>' + (isDigit ? 'in years ending in ' + d.digit : 'born in ' + d.peakYear) + '</span>')
  var sub = sel.append('div.sub')
  sub.append('div').text(fmt(d.total) + ' births')
  var slot = sub.append('div').classed('settle', d.note == 'not settled').text(d.note)
  if (d.cause) slot.append('a').at({href: d.cause.url, target: '_blank'}).text(d.cause.cause)

  var m = {left: 2, right: 2, top: 14, bottom: 18}
  var width = size.width - 26 - m.left - m.right
  var height = size.height - 62 - m.top - m.bottom
  var svg = sel.append('svg').at({width: width + m.left + m.right, height: height + m.top + m.bottom})
    .append('g').translate([m.left, m.top])

  var x = d3.scaleLinear().domain([1880, 2025]).range([0, width])
  var y = d3.scaleLinear().domain([0, d.peakBirths]).range([height, 0])
  var years = d3.range(1880, 2026).map(yr => [yr, d.counts[yr - d.firstYear] || 0])

  svg.appendMany('path', [1900, 1925, 1950, 1975, 2000]).at({d: t => 'M' + x(t) + ' 0V' + height, stroke: '#eee'})
  svg.append('path').at({d: 'M0 ' + height + 'H' + width, stroke: '#bbb'})
  svg.appendMany('text', [1880, 1900, 1925, 1950, 1975, 2000, 2025].filter(t => t != 1900 || size.width > 350)).text(t => t)
    .at({x: t => x(t), y: height + 14, textAnchor: t => t == 1880 ? 'start' : t == 2025 ? 'end' : 'middle'})

  var color = d.recent ? '#d9692a' : '#1d3557'
  var line = d3.line().x(t => x(t[0])).y(t => y(t[1]))
  svg.append('path').at({d: line(years) + 'V' + height + 'H0Z', fill: color, opacity: .15})
  svg.append('path').at({d: line(years), fill: 'none', stroke: color, strokeWidth: 1.5, strokeLinejoin: 'round'})

  // every year ending in the digit
  if (isDigit) svg.appendMany('circle', years.filter(t => t[0] % 10 == d.digit))
    .at({cx: t => x(t[0]), cy: t => y(t[1]), r: 2.2, fill: '#fff', stroke: color, strokeWidth: 1.2})

  var px = x(d.peakYear)
  svg.append('circle').at({cx: px, cy: 0, r: 3, fill: color})
  svg.append('text.peak-label').text(fmt(d.peakBirths) + ' in ' + d.peakYear)
    .at({x: px > width/2 ? px - 7 : px + 7, y: 0, dy: '-.2em', textAnchor: px > width/2 ? 'end' : 'start'})
}
