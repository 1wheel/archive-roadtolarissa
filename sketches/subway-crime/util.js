window.util = {}

util.cats = [
  {key: 'assault',  label: 'felony assault', color: '#1d3557'},
  {key: 'robbery',  label: 'robbery',        color: '#5577a3'},
  {key: 'rape',     label: 'rape',           color: '#9fb4cf'},
  {key: 'burglary', label: 'burglary',       color: '#c9c9c9'},
  {key: 'larceny',  label: 'grand larceny',  color: '#b3b3b3'},
]

util.NAVY = '#1d3557'
util.LIGHT = '#a9b8cc'
util.FULL = '#8792a2'   // full-year bar, no Jan-Jun split (murders 2011-2018)

util.isMobile = () => window.innerWidth < 600

// ggplot chrome: gray panel, no domain, white grid lines at ticks, no tick marks
util.chrome = function(c, opts){
  opts = opts || {}
  c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
  c.svg.selectAll('.domain').remove()
  c.svg.selectAll('.tick line').remove()
  if (opts.y !== false) c.svg.selectAll('.y .tick').append('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff'})
  if (opts.x) c.svg.selectAll('.x .tick').append('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff'})
  c.svg.selectAll('.x, .y').classed('axis', true)
}

util.chart = function(sel, height, margin){
  sel = d3.select(sel).html('').st({width: '', height: ''})
  var w = sel.node().getBoundingClientRect().width
  return d3.conventions({sel, totalWidth: w, height, margin: margin || {left: 40, right: 110, top: 10, bottom: 24}})
}

window.ttSel = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
util.tt = function(html){
  ttSel.classed('tooltip-hidden', false).html(html)
  var e = d3.event, w = ttSel.node().offsetWidth
  ttSel.st({left: Math.min(e.pageX + 12, window.innerWidth - w - 10), top: e.pageY + 12})
}
util.ttHide = () => ttSel.classed('tooltip-hidden', true)

// lebron/podcast ggPlot chrome
util.ggPlot = function(c, opts){
  opts = opts || {}
  c.svg.selectAll('.domain').remove()
  c.svg.selectAll('.tick').selectAll('line').remove()
  c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
  if (!opts.noX){
    c.svg.selectAll('.x text').at({y: 6})
    c.svg.selectAll('.x .tick').selectAppend('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
  }
  if (!opts.noY){
    c.svg.selectAll('.y text').at({x: -5})
    c.svg.selectAll('.y .tick').selectAppend('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
  }
}

// darker band behind the pandemic years (2020-2022), above the panel rect, below grid lines and marks
util.PANDEMIC = [2020, 2022]
util.BAND = '#DCDFE2'
util.BAND_DARK = '#8f979f'  // darker band color for the bracket and label
util.pandemicBand = function(c){
  var x0, x1, P = util.PANDEMIC
  if (c.x.bandwidth){ var pad = (c.x.step() - c.x.bandwidth())/2; x0 = c.x(P[0]) - pad; x1 = c.x(P[1]) + c.x.bandwidth() + pad }
  else { x0 = c.x(P[0] - .5); x1 = c.x(P[1] + .5) }
  c.svg.append('rect.pandemic-band').at({x: x0, width: x1 - x0, height: c.height, fill: util.BAND}).lower()
  c.svg.select('.bg-rect').lower()
  return {x0, x1}
}
