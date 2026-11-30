// dataviz-vs-rest: share of collection works in 3+ shows, works that were in one of the
// data-vis shows (navy) vs every other work (gray), within each department, then by decade
// made. Hollow ring = data-vis works counting only their other shows (2+ of them).
// Data: data/dataviz-vs-rest.json from data/build_dataviz-vs-rest.py (merged MoMA-wide works.json).
window.views = window.views || {}
window.views['dataviz-vs-rest'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9a9a9a', INK = '#222'
  var pct = d => Math.round(d*100) + '%'

  var root = sel.append('div.dvr')
  root.append('h3').text('Works shown in 3+ MoMA shows, data-vis-show works vs the rest')
  var key = root.append('div.dvr-key')
  ;[['dot', GRAY, 'other works'], ['dot', NAVY, 'works in a data-vis show'], ['ring', NAVY, 'same, counting only their other shows']].forEach(d => {
    var s = key.append('span')
    s.append('svg').at({width: 12, height: 12}).append('circle')
      .at({cx: 6, cy: 6, r: 4.5, fill: d[0] == 'dot' ? d[1] : '#fff', stroke: d[1], strokeWidth: 1.5})
    s.append('span').text(d[2])
  })
  var deptDiv = root.append('div.dvr-chart')
  root.append('div.dvr-sub').text('By decade made')
  var decDiv = root.append('div.dvr-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/dataviz-vs-rest.json').then(r => r.json()).then(data => {
    var rows = [data.total].concat(data.depts)
    var lastWidth = 0
    function render(){
      var width = Math.min(1000, deptDiv.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      var mobile = width < 600
      drawDepts(rows, width, mobile)
      drawDecades(data.decades, width, mobile)
    }
    render()
    d3.select(window).on('resize.dvr', render)
  })

  function drawDepts(rows, width, mobile){
    deptDiv.html('')
    var ROW = 34
    var c = d3.conventions({
      sel: deptDiv, totalWidth: width, height: rows.length*ROW,
      margin: {top: 8, right: mobile ? 14 : 30, bottom: 28, left: mobile ? 104 : 180}
    })
    var x = d3.scaleLinear().domain([0, .7]).range([0, c.width])
    var ticks = mobile ? [0, .2, .4, .6] : [0, .1, .2, .3, .4, .5, .6, .7]
    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
    c.svg.appendMany('text.dvr-tick', ticks).at({x: x, y: c.height + 15, textAnchor: 'middle'}).text(pct)
    c.svg.append('text.dvr-axis').at({x: c.width, y: c.height + 27, textAnchor: 'end'}).text('share of works in 3+ shows')

    var row = c.svg.appendMany('g.dvr-row', rows).translate((d, i) => [0, i*ROW + ROW/2])
      .on('mouseover', tip).on('mousemove', moveTip).on('mouseout', hideTip)
    row.append('rect').at({x: -c.margin.left, y: -ROW/2, width: c.width + c.margin.left, height: ROW, fill: 'rgba(0,0,0,0)'})
    row.filter((d, i) => i == 0).append('path').at({d: 'M' + -c.margin.left + ',' + ROW/2 + 'H' + c.width, stroke: '#fff', strokeWidth: 3})
    row.append('text.dvr-label').at({x: -26, dy: '.33em', textAnchor: 'end'})
      .text(d => mobile ? d.label.replace('All collection works', 'All works').replace(' & ', ' & ').replace('Architecture', 'Arch.').replace('Drawings', 'Draw.').replace('Painting', 'Paint.').replace('Sculpture', 'Sculpt.').replace('Media & Performance', 'Media') : d.label)
      .classed('dvr-total', (d, i) => i == 0)

    row.append('path').at({d: d => 'M' + x(d.other.p) + ',0H' + x(d.dv.p), stroke: '#777', strokeWidth: 2})
    row.append('circle').at({cx: d => x(d.dvOutside.p), r: 5, fill: 'none', stroke: NAVY, strokeWidth: 1.5})
    row.append('circle').at({cx: d => x(d.other.p), r: 5, fill: GRAY})
    row.append('circle').at({cx: d => x(d.dv.p), r: 5, fill: NAVY})
    row.append('text.dvr-val').at({x: d => x(d.other.p) - 9, dy: '.33em', textAnchor: 'end', fill: '#666'}).text(d => pct(d.other.p))
    row.append('text.dvr-val').at({x: d => x(d.dv.p) + 9, dy: '.33em', fill: NAVY}).text(d => pct(d.dv.p))
  }

  function drawDecades(rows, width, mobile){
    decDiv.html('')
    var c = d3.conventions({
      sel: decDiv, totalWidth: width, height: mobile ? 230 : 280,
      margin: {top: 12, right: mobile ? 14 : 30, bottom: 28, left: mobile ? 36 : 44}
    })
    var x = d3.scaleLinear().domain([1845, 2020]).range([0, c.width])
    var y = d3.scaleLinear().domain([0, .85]).range([c.height, 0])
    var xt = mobile ? [1860, 1900, 1940, 1980] : d3.range(1860, 2020, 20)
    var yt = [0, .2, .4, .6, .8]
    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
    c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
    c.svg.appendMany('text.dvr-tick', xt).at({x: x, y: c.height + 15, textAnchor: 'middle'}).text(d => d + 's')
    c.svg.appendMany('text.dvr-tick', yt).at({x: -6, y: y, dy: '.33em', textAnchor: 'end'}).text(pct)

    // works made in the 2020s have had no time to reach 3 shows
    rows = rows.filter(d => d.decade < 2020)
    var cx = d => x(d.decade + 5)
    var dvRows = rows.filter(d => d.dv.n >= 20)
    var g = c.svg.appendMany('g.dvr-dec', dvRows)
      .on('mouseover', tip).on('mousemove', moveTip).on('mouseout', hideTip)
    g.append('rect').at({x: d => cx(d) - 10, width: 20, y: 0, height: c.height, fill: 'rgba(0,0,0,0)'})
    g.append('path').at({d: d => 'M' + cx(d) + ',' + y(d.other.p) + 'V' + y(d.dv.p), stroke: '#777', strokeWidth: 2})
    g.append('circle').at({cx: cx, cy: d => y(d.dvOutside.p), r: 4.5, fill: 'none', stroke: NAVY, strokeWidth: 1.5})
    g.append('circle').at({cx: cx, cy: d => y(d.other.p), r: 4.5, fill: GRAY})
    g.append('circle').at({cx: cx, cy: d => y(d.dv.p), r: 4.5, fill: NAVY})

    // every work, data vis or not
    c.svg.append('path').at({d: d3.line().x(cx).y(d => y(d.all.p))(rows), stroke: INK, strokeWidth: 1.5, fill: 'none', strokeDasharray: '4 3'})
    var last = rows[0]
    c.svg.append('text.dvr-note.dvr-halo').at({x: cx(last) + 4, y: y(last.all.p) - 10}).text('all works')
  }

  function tip(d){
    d3.select(this).classed('active', true)
    var line = (lab, s, col) => '<div style="color:' + col + '">' + lab + ': <b>' + pct(s.p) + '</b> <span class="dvr-tip-n">' + d3.format(',')(s.k) + ' of ' + d3.format(',')(s.n) + '</span></div>'
    tooltip.html('<b>' + d.label + '</b>'
      + line('in a data-vis show', d.dv, NAVY)
      + line('counting only other shows', d.dvOutside, NAVY)
      + line('other works', d.other, '#666')
      + (d.otherMatched ? '<div class="dvr-tip-n">other works reweighted to the data-vis works’ department × decade mix: ' + pct(d.otherMatched) + '</div>' : ''))
      .classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){
    d3.select(this).classed('active', false)
    tooltip.classed('tooltip-hidden', true)
  }
}
