// self-loop: curators with 100+ re-shown works. Left: share of their re-shows whose previous MoMA
// showing was one of their own shows. Right: share of all works in their shows that were re-shows.
// Dot size = re-show count, color = department. Data: data/self-loop.json (data/build_self-loop.py).
window.views = window.views || {}
window.views['self-loop'] = function(sel){
  var depts = [
    ['Architecture and Design', '#1d3557', 'Arch. & Design'],
    ['Drawings and Prints', '#a07400', 'Drawings & Prints'],
    ['Painting and Sculpture', '#b8432f', 'Painting & Sculpture'],
    ['Photography', '#2a8a7e', 'Photography'],
  ]
  var color = {}
  depts.forEach(d => color[d[0]] = d[1])

  var root = sel.append('div').attr('class', 'self-loop')
  root.append('h3').text('Who curators re-show from')
  var keyDiv = root.append('div').attr('class', 'self-loop-key')
  var chart = root.append('div').attr('class', 'self-loop-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/self-loop.json').then(r => r.json()).then(rows => {
    rows.sort((a, b) => b.self - a.self)
    keyDiv.appendMany('span', depts.filter(d => rows.some(r => r.dept == d[0])))
      .st({color: d => d[1]}).text(d => d[2])

    var lastWidth = 0
    function render(){
      var width = Math.min(900, chart.node().getBoundingClientRect().width || 900)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var ROW = mobile ? 15 : 17, labelW = mobile ? 104 : 170, GAP = mobile ? 14 : 34

      var c = d3.conventions({
        sel: chart, totalWidth: width, height: rows.length*ROW,
        margin: {top: mobile ? 48 : 40, right: mobile ? 8 : 14, bottom: 40, left: labelW}
      })
      var pw = (c.width - GAP)/2
      var x = d3.scaleLinear().domain([0, 1]).range([0, pw])
      var r = d3.scaleSqrt().domain([0, d3.max(rows, d => d.reruns)]).range([0, mobile ? 5 : 7])
      var ticks = mobile ? [0, .5, 1] : [0, .25, .5, .75, 1]

      var panels = [
        ['self', mobile ? ['last shown in', 'their own show'] : ['re-shows last shown in their own show']],
        ['rerun', mobile ? ['re-shows among', 'all their works'] : ['re-shows among all works in their shows']],
      ]
      panels.forEach((p, i) => {
        var g = c.svg.append('g').translate([i*(pw + GAP), 0])
        g.append('rect').at({width: pw, height: c.height, fill: '#EAECED'})
        g.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
        g.appendMany('text.self-loop-tick', ticks)
          .at({x: x, y: c.height + 15, textAnchor: (d, j) => mobile ? ['start', 'middle', 'end'][j] : 'middle'})
          .text(d => Math.round(d*100) + '%')
        g.appendMany('text.self-loop-panel', p[1])
          .at({x: 0, y: (d, j) => -10 - (p[1].length - 1 - j)*13}).text(d => d)
        var med = d3.median(rows, d => d[p[0]])
        g.append('path').at({d: 'M' + x(med) + ',0V' + c.height, stroke: '#555', strokeWidth: 1, strokeDasharray: '3 3'})
        g.append('path').at({d: 'M' + x(med) + ',' + c.height + 'v20', stroke: '#555', strokeWidth: 1, strokeDasharray: '3 3'})
        g.append('text.self-loop-med').at({x: x(med) + 3, y: c.height + 30, class: 'self-loop-med'})
          .text('median ' + Math.round(med*100) + '%')

        var row = g.appendMany('g.self-loop-row', rows).translate((d, j) => [0, j*ROW + ROW/2])
        row.append('path').at({d: d => 'M0,0H' + x(d[p[0]]), stroke: d => color[d.dept] || '#999', strokeWidth: 1, opacity: .35})
        row.append('circle').at({
          cx: d => x(d[p[0]]), r: d => Math.max(1.5, r(d.reruns)),
          fill: d => color[d.dept] || '#999', fillOpacity: .8,
          stroke: d => d.name == 'Paola Antonelli' ? '#000' : '#fff', strokeWidth: d => d.name == 'Paola Antonelli' ? 1.5 : .8
        })
      })

      var label = c.svg.appendMany('text.self-loop-label', rows)
        .at({x: -8, y: (d, j) => j*ROW + ROW/2, dy: '.33em', textAnchor: 'end'})
        .classed('a', d => d.name == 'Paola Antonelli')
        .st({fill: d => color[d.dept] || '#333'})
        .text(d => d.name.replace(', Jr.', ''))
      var maxW = labelW - 12
      label.each(function(){
        var str = this.textContent
        while (this.getComputedTextLength() > maxW && str.length > 4){
          str = str.slice(0, -1).trim()
          this.textContent = str + '…'
        }
      })

      c.svg.appendMany('rect.self-loop-hit', rows)
        .at({x: -labelW, y: (d, j) => j*ROW, width: labelW + c.width, height: ROW})
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

      // size key under the chart
      var sk = c.svg.append('g').translate([-labelW, -10])
      if (!mobile){
        sk.append('text.self-loop-tick').at({x: 0, y: 0}).text('re-shows')
        sk.appendMany('circle', [100, 500, 900]).at({cx: (d, j) => [60, 92, 129][j], cy: -4, r: r, fill: 'none', stroke: '#888'})
        sk.appendMany('text.self-loop-tick', [100, 500, 900]).at({x: (d, j) => [60, 92, 129][j] + r(d) + 2, y: 0}).text(d => d)
      }
    }

    render()
    d3.select(window).on('resize.self-loop', render)
  })

  function pct(v){ return Math.round(v*100) + '%' }
  function showTip(d){
    var html = '<b>' + d.name + '</b>'
      + '<div class="self-loop-tip-sub">' + d.dept + ' · ' + d.shows + ' shows (' + d.wl + ' with work lists), ' + d.years.join('–') + '</div>'
      + '<div>' + d.reruns + ' of ' + d.apps + ' works shown were re-shows (' + pct(d.rerun) + ')</div>'
      + '<div>' + d.same + ' of ' + d.known + ' were last shown in their own show (' + pct(d.self) + ')</div>'
      + (d.from.length ? '<div class="self-loop-tip-sub">other sources: ' + d.from.map(e => e[0] + ' ' + e[1]).join(', ') + '</div>' : '')
    tooltip.html(html).classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
