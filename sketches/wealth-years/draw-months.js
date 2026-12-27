function drawMonths(sel, data){
  var margin = {top: 18, right: 14, bottom: 26, left: 1}
  var width = sel.node().offsetWidth - margin.left - margin.right
  var narrow = width < 520
  var rowH = 62, height = rowH*4

  var svg = sel.append('svg').at({width: width + margin.left + margin.right, height: height + margin.top + margin.bottom})
    .append('g').translate([margin.left, margin.top])
  var x = d3.scaleLinear().domain([0, 36]).range([0, width])
  svg.append('rect').at({width, height, fill: '#EAECED'})
  svg.appendMany('path', d3.range(0, 37, 6)).at({d: d => `M${x(d)},0V${height}`, stroke: '#fff', strokeWidth: d => d % 12 ? 1 : 2})
  svg.append('g.axis').appendMany('text', d3.range(0, 37, narrow ? 12 : 6)).text(d => d + (d == 36 ? ' months' : ''))
    .at({x: d => d == 36 ? width + margin.right : x(d), y: height + 16, textAnchor: d => d == 0 ? 'start' : d == 36 ? 'end' : 'middle'})

  var perYear = [data.nhe, data.nhe*(1 - data.save), data.priv]
  var T = d => '$' + (d/1e3).toFixed(1) + ' trillion a year'
  var rows = [
    {label: 'All health spending', cost: T(perYear[0])},
    {label: narrow ? 'With single-payer savings' : 'With Bruenig’s 7.8% single-payer savings', cost: T(perYear[1])},
    {label: narrow ? 'Not paid by governments' : 'Only the part governments don’t already pay', cost: T(perYear[2])},
  ].map((d, i) => ({...d, months: 12*data.wealth/perYear[i]}))

  var row = svg.appendMany('g', rows).translate((d, i) => [0, i*rowH])
  row.append('text.halo').at({x: 6, y: 21}).text(d => d.label + ', ').st({fontWeight: 600}).append('tspan').text(d => d.cost).st({fontWeight: 400})
  row.append('rect').at({y: 29, height: 22, width: d => x(d.months), fill: '#1d3557'})
  row.append('text').at({x: d => x(d.months) - 7, y: 44, textAnchor: 'end'}).text(d => Math.round(d.months) + ' months').st({fill: '#fff', fontWeight: 600})

  // wealth kept, 4% real return spent each year
  var annual = data.wealth*.04
  var g = svg.append('g').translate([0, 3*rowH])
  g.append('text.halo').at({x: 6, y: 21}).text(narrow ? 'Kept, 4% real return, ' : 'Kept and invested at a 4% real return, ').st({fontWeight: 600})
    .append('tspan').text(`$${Math.round(annual)} billion a year`).st({fontWeight: 400})
  g.appendMany('rect', [0, 12, 24]).at({x: d => x(d), y: 29, height: 22, width: x(12*annual/data.nhe), fill: '#1d3557'})
  g.append('text.halo').at({x: x(12*annual/data.nhe) + 6, y: 44}).text(narrow ? '3 weeks a year' : '3 weeks of all spending, every year')
}
