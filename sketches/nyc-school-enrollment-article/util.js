window.util = {}

util.NAVY = '#1d3557'
util.LIGHT = '#a9b8cc'
util.GREY = '#c9c9c9'
util.DARK = '#222'
util.isMobile = () => window.innerWidth < 600

util.GR = ['K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
util.gradeName = g => g == 'K' || g == '3K' || g == 'PK' ? g : g + ({1: 'st', 2: 'nd', 3: 'rd'}[g] || 'th')
util.trName = t => t.split('->').map(util.gradeName).join(' to ')     // '5->6' -> '5th to 6th'
util.trShort = t => t.replace('->', '→')
util.sy = y => y + '-' + String(y + 1).slice(2)          // 2013 -> '2013-14'
util.f = d3.format(',')
util.fs = d => (d > 0 ? '+' : d < 0 ? '−' : '') + d3.format(',')(Math.abs(Math.round(d)))
util.pct = (d, n) => { var s = Math.abs(d).toFixed(n == null ? 1 : n); return (+s == 0 ? '' : d > 0 ? '+' : '−') + s + '%' }
util.fk = d => Math.abs(d) >= 1000 ? d3.format('.0f')(d/1000) + 'k' : d

// measure the container, return d3.conventions object. margin.right shrinks on phones unless opts.keepRight
util.chart = function(sel, height, margin){
  sel = d3.select(sel).html('')
  var w = sel.node().getBoundingClientRect().width
  margin = Object.assign({left: 44, right: 60, top: 10, bottom: 26}, margin || {})
  return d3.conventions({sel, totalWidth: w, height, margin})
}

// ggPlot chrome: grey panel, no domain, white grid lines at ticks, no tick marks
util.ggPlot = function(c, opts){
  opts = opts || {}
  c.svg.selectAll('.domain').remove()
  c.svg.selectAll('.tick').selectAll('line').remove()
  c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
  c.svg.selectAll('.x, .y').classed('axis', true)
  if (!opts.noX){
    c.svg.selectAll('.x text').at({y: 6})
    c.svg.selectAll('.x .tick').selectAppend('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
  }
  if (!opts.noY){
    c.svg.selectAll('.y text').at({x: -5})
    c.svg.selectAll('.y .tick').selectAppend('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
    // lift the bottom y label so it clears the first x label in the corner
    if (!opts.noX) c.svg.selectAll('.y .tick').filter(function(){
      var m = /translate\(\s*[-\d.]+[ ,]\s*([-\d.]+)/.exec(this.getAttribute('transform') || '')
      return m && Math.abs(+m[1] - c.height) < 1.5
    }).select('text').at({dy: '-.2em'})
  }
}

// darker band behind the pandemic years, above the panel rect, below marks
util.PANDEMIC = [2020, 2022]
util.BAND = '#DCDFE2'
util.pandemicBand = function(c, P){
  var x0, x1; P = P || util.PANDEMIC
  if (c.x.bandwidth){ var pad = (c.x.step() - c.x.bandwidth())/2; x0 = c.x(P[0]) - pad; x1 = c.x(P[1]) + c.x.bandwidth() + pad }
  else { x0 = c.x(P[0] - .5); x1 = c.x(P[1] + .5) }
  c.svg.append('rect.pandemic-band').at({x: x0, width: x1 - x0, height: c.height, fill: util.BAND}).lower()
  c.svg.select('.bg-rect').lower()
  return {x0, x1}
}

// haloed annotation text
util.note = function(parent, x, y, text, opts){
  opts = opts || {}
  var t = parent.append('text.annotation').at({x, y, textAnchor: opts.anchor || 'start', dy: opts.dy || '.33em'})
  ;(Array.isArray(text) ? text : [text]).forEach((s, i) => t.append('tspan').at({x, dy: i ? '1.15em' : null}).text(s))
  if (opts.cls) t.classed(opts.cls, true)
  return t
}
util.leader = (parent, x0, y0, x1, y1) =>
  parent.append('path.leader').at({d: 'M' + x0 + ',' + y0 + 'L' + x1 + ',' + y1})

// tooltip: one div for the page; flips left at the right edge
window.ttSel = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
util.tt = function(html){
  ttSel.classed('tooltip-hidden', false).html(html)
  var e = d3.event, w = ttSel.node().offsetWidth
  var x = e.pageX + 14
  if (x + w > window.innerWidth - 8) x = Math.max(8, e.pageX - w - 14)
  ttSel.st({left: x, top: e.pageY + 14})
}
util.ttHide = () => ttSel.classed('tooltip-hidden', true)
util.ttRow = (k, v, color) => `<div class='tt-row'><span>${color ? `<span class='k' style='background:${color}'></span>` : ''}${k}</span><span class='v'>${v}</span></div>`

// Segmented toggle. Built ONCE from init: creates the buttons, and the click handler only
// re-classes them and calls onChange (which redraws marks). Never call this from inside a draw.
util.toggle = function(sel, options, value, onChange){
  sel = d3.select(sel).html('')
  var cur = value
  var btns = sel.appendMany('button', options)
    .text(d => d.label)
    .classed('on', d => d.value == cur)
    .on('click', d => {
      if (d.value == cur) return
      cur = d.value
      btns.classed('on', e => e.value == cur)
      onChange(cur)
    })
  return btns
}
