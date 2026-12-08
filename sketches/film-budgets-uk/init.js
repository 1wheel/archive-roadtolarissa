fetch('data.json').then(r => r.json()).then(data => {
  window.data = data
  var draw = () => { drawRank(data.wiki); drawGap(data.filings); drawYear(data.wiki) }
  draw()
  var lastW = window.innerWidth
  window.addEventListener('resize', () => { if (window.innerWidth != lastW){ lastW = window.innerWidth; draw() } })
})

window.ggPlot = function(c){
  c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
  c.svg.selectAll('.domain').remove()
  c.svg.selectAll('.tick').selectAll('line').remove()
  c.svg.selectAll('.x .tick').selectAppend('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
  c.svg.selectAll('.y .tick').selectAppend('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
}

var ttSel = d3.select('.tooltip')
window.tt = {
  show(html){ ttSel.html(html).classed('tooltip-hidden', false); tt.move() },
  move(){
    var e = d3.event, x = e.clientX, y = e.clientY
    var w = ttSel.node().offsetWidth, W = document.documentElement.clientWidth
    var h = ttSel.node().offsetHeight
    ttSel.st({left: Math.max(4, Math.min(x - w/2, W - w - 4)), top: y + 18 + h > window.innerHeight ? y - h - 12 : y + 18})
  },
  hide(){ ttSel.classed('tooltip-hidden', true) }
}
window.fmt = d => '$' + d3.format(',.0f')(d) + 'M'
window.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
window.fitText = function(sel, s, maxW){
  sel.text(s)
  while (s.length > 4 && sel.node().getComputedTextLength() > maxW){ s = s.slice(0, -1); sel.text(s.trim() + '…') }
}
