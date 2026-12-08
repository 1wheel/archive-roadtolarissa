// Top N of Wikipedia's inflation-adjusted list. Toggle scales every press-estimate figure by the
// median net-filing / press ratio found for UK-shot films, then re-ranks.
window.drawRank = function(films){
  var MULT = 1.25, N = 25, rowH = 19
  var sel = d3.select('.c-rank .chart').html('')
  var W = Math.min(sel.node().getBoundingClientRect().width, 900)
  var mobile = W < 600
  var c = d3.conventions({sel, totalWidth: W, height: N*rowH, margin: {top: 4, right: 40, bottom: 26, left: mobile ? 150 : 290}})
  var all = films.map(d => Object.assign({}, d))
  c.x = d3.scaleLinear().domain([0, 780]).range([0, c.width])
  c.xAxis = d3.axisBottom(c.x).ticks(mobile ? 3 : 8).tickFormat(d => '$' + d + 'M')
  c.svg.append('g.x.axis').translate(c.height, 1).call(c.xAxis)
  ggPlot(c)
  c.svg.selectAll('.x text').at({y: 6})

  var short = t => mobile ? t.replace('Pirates of the Caribbean: ', 'Pirates: ').replace('Star Wars: ', 'SW: ').replace('Harry Potter and the ', 'HP: ').replace(' in the Multiverse of Madness', ' 2').replace(' and the Dial of Destiny', ': Dial of Destiny').replace('Batman v Superman: Dawn of Justice', 'Batman v Superman') : t
  var shotLabel = {uk: 'UK', partly: 'UK+', no: ''}

  var gAll = c.svg.append('g')
  function render(mode, animate){
    all.forEach(d => d.v = mode == 'scaled' && !d.filing ? d.adj*MULT : mode == 'cut' && d.cut12 ? d.adj*d.cut12 : d.adj)
    var top = all.slice().sort((a, b) => b.v - a.v || a.rank - b.rank).slice(0, N)
    top.forEach((d, i) => d.i = i)
    var rows = gAll.selectAll('g.row').data(top, d => d.t)
    rows.exit().transition().duration(animate ? 400 : 0).st({opacity: 0}).remove()
    var enter = rows.enter().append('g.row').translate(d => [0, d.i*rowH]).st({opacity: 0})
    enter.append('rect.bar').at({y: 3, height: rowH - 6})
    enter.append('rect.base').at({y: 3, height: rowH - 6, fill: 'none', stroke: '#1d3557', strokeDasharray: '2 2', strokeWidth: 1})
    enter.append('text.rk').at({x: -c.margin.left + 16, y: rowH/2 + 4, textAnchor: 'end'})
    enter.append('text.name').at({x: -8, y: rowH/2 + 4, textAnchor: 'end'})
    enter.append('text.shot').at({x: -c.margin.left + 21, y: rowH/2 + 4})
    enter.append('text.val').at({y: rowH/2 + 4, dx: 5})
    enter.append('rect.hit').at({x: -c.margin.left, width: c.width + c.margin.left + c.margin.right, height: rowH, fill: 'transparent'})
      .on('mouseover', d => tt.show(`<b>${esc(d.t)}</b> (${d.y})<br>Wikipedia: ${fmt(d.nom)} nominal, ${fmt(d.adj)} adjusted` +
        (d.gross ? `<br>Gross before UK credit: ${fmt(d.gross)}` : '') + (d.cut12 ? `<br>${Math.round(d.cut12*100)}% of filed net cost booked within 12 months of release` : '') +
        `<br>Source: ${d.filing ? 'UK company accounts' : 'press estimate'}${d.src ? ' (' + esc(d.src) + ')' : ''}` +
        `<br>Shot: ${d.uk == 'uk' ? 'UK' : d.uk == 'partly' ? 'partly UK' : 'outside UK'}${d.studio ? ', ' + esc(d.studio) : ''}`))
      .on('mousemove', tt.move).on('mouseout', tt.hide)
    rows = rows.merge(enter)
    rows.select('text.rk').text(d => d.i + 1)
    rows.select('text.shot').text(d => shotLabel[d.uk])
    rows.select('text.name').each(function(d){ fitText(d3.select(this), short(d.t), c.margin.left - 58) })
    rows.select('.bar').at({fill: d => d.filing ? '#1d3557' : '#b3b9c0'})
    var t = rows.transition().duration(animate ? 700 : 0)
    t.translate(d => [0, d.i*rowH]).st({opacity: 1})
    t.select('.bar').at({width: d => c.x(d.v)})
    t.select('.base').at({width: d => c.x(d.adj), opacity: d => d.v != d.adj ? 1 : 0})
    t.select('.val').at({x: d => c.x(d.v)}).text(d => Math.round(d.v))
  }
  render(drawRank.mode || 'listed', false)
  d3.select('.c-rank .mult').text(MULT)
  d3.selectAll('.c-rank .controls button').on('click', function(){
    drawRank.mode = this.dataset.k
    d3.selectAll('.c-rank .controls button').classed('on', function(){ return this.dataset.k == drawRank.mode })
    render(drawRank.mode, true)
  })
}
