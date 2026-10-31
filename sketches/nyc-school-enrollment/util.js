window.util = {}
util.NAVY = '#1d3557'
util.isMobile = () => window.innerWidth < 600
util.GR = ['K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
util.gradeName = g => g == 'K' || g == '3K' || g == 'PK' ? g : g + ({1: 'st', 2: 'nd', 3: 'rd'}[g] || 'th')
util.sy = y => y + '-' + String(y + 1).slice(2)          // 2013 -> '2013-14'
util.f = d3.format(',')
util.fk = d => Math.abs(d) >= 1000 ? d3.format('.0f')(d/1000) + 'k' : d

util.chart = function(sel, height, margin){
  sel = d3.select(sel).html('')
  var w = sel.node().getBoundingClientRect().width
  return d3.conventions({sel, totalWidth: w, height, margin: margin || {left: 44, right: 60, top: 10, bottom: 26}})
}

// lebron/podcast ggPlot chrome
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
  }
}

window.ttSel = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
util.tt = function(html){
  ttSel.classed('tooltip-hidden', false).html(html)
  var e = d3.event, w = ttSel.node().offsetWidth
  ttSel.st({left: Math.min(e.pageX + 12, window.innerWidth - w - 10), top: e.pageY + 12})
}
util.ttHide = () => ttSel.classed('tooltip-hidden', true)

// toggle buttons bound to a state object
util.buttons = function(sel, st, redraw){
  sel.selectAll('button')
    .classed('on', function(){ return String(st[this.dataset.g || 'mode']) == this.dataset.k })
    .on('click', function(){
      var g = this.dataset.g || 'mode'
      st[g] = g == 'hs' ? (st.hs == '1' ? '0' : '1') : this.dataset.k
      redraw()
    })
}

// enrollment value for a row under a mode
util.val = function(r, mode){
  if (mode == 'doe') return r.doe
  if (mode == 'withCharter') return r.charter == null ? null : r.doe + r.charter
  if (mode == 'all') return r.charter == null || r.nonpublic == null ? null : r.doe + r.charter + r.nonpublic
}
