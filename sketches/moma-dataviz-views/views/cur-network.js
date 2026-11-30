// cur-network: curator hand-off matrix. Row = curator of a work's previous themed MoMA show, column = curator
// of its next one (collection galleries and rehangs skipped); diagonal = the next show was theirs again.
// Shade = number of works handed on. Below: diagonal share vs a same-department null.
// Toggle counts every listed co-curator or only the first-listed one.
// Data: data/cur-network.json (data/build_cur-network.py).
window.views = window.views || {}
window.views['cur-network'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#6f6f6f', BG = '#EAECED'
  var ANCHORS = ['Paola Antonelli', 'Arthur Drexler', 'Juliet Kinchin', 'John Szarkowski', 'William S. Lieberman', 'Alfred H. Barr', 'Ann Temkin']
  var DEPTS = {'Painting and Sculpture': ['Painting & Sculpture', 'P&S'], 'Drawings and Prints': ['Drawings & Prints', 'D&P'],
    'Photography': ['Photography', 'Photo'], 'Architecture and Design': ['Arch. & Design', 'A&D'],
    'Media and Performance': ['Media', 'M'], 'Other': ['Other', 'O']}
  var root = sel.append('div').attr('class', 'cn')
  root.append('h3').text('Who a curator’s works go to next')
  var toggle = root.append('div').attr('class', 'cn-toggle')
  var mchart = root.append('div').attr('class', 'cn-matrix')
  var schart = root.append('div').attr('class', 'cn-strip')
  var note = root.append('div').attr('class', 'cn-note')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var pct = v => Math.round(v*100) + '%'
  var state = {lead: false}

  fetch('data/cur-network.json').then(r => r.json()).then(data => {
    var cs = data.curators, n = cs.length
    var ant = cs.findIndex(d => d.name == 'Paola Antonelli')
    cs.forEach(d => d.anchor = ANCHORS.indexOf(d.name) > -1)
    note.text('Each work’s themed MoMA shows in date order, collection galleries and rehangs skipped; '
      + d3.format('.1f')(data.known/1000) + 'k of ' + d3.format('.1f')(data.transitions/1000)
      + 'k consecutive pairs have curators listed on both ends. Tick: rate if the next show were any show in the same department within ±2 years, weighted by works shown.')

    toggle.append('span').text('count ')
    toggle.append('span.cn-btns').appendMany('button', [[false, 'every listed curator'], [true, 'first-listed only']])
      .text(d => d[1]).on('click', d => { state.lead = d[0]; lastWidth = 0; render() })

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, mchart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      toggle.selectAll('button').classed('on', d => d[0] == state.lead)
      drawMatrix(width)
      drawStrip(width)
    }
    render()
    d3.select(window).on('resize.cn', render)

    function vals(){
      var k = state.lead ? 3 : 2
      var cells = data.cells.map(d => ({a: d[0], b: d[1], v: d[k]})).filter(d => d.v > 0)
      var out = cs.map(d => state.lead ? d.lout : d.out), inn = cs.map(d => state.lead ? d.lin : d.inn)
      cells.forEach(d => { d.s = d.v/(out[d.a] || 1) })
      return {cells: cells, out: out, inn: inn}
    }

    function drawMatrix(width){
      mchart.html('')
      var mobile = width < 600
      var labelW = mobile ? 74 : 150
      var size = Math.max(2.5, Math.min(9, (width - labelW - 8)/n))
      var side = size*n
      var c = d3.conventions({sel: mchart, totalWidth: labelW + side + 8, height: side,
        margin: {top: mobile ? 46 : 40, right: 8, bottom: 30, left: labelW}})
      c.svg.classed('cn-svg', true)
      var V = vals()
      var op = d3.scaleSqrt().domain([0, 120]).range([.08, 1]).clamp(true)
      var gap = size > 5 ? .6 : 0

      c.svg.append('rect').at({width: side, height: side, fill: BG})
      // department blocks
      var bands = []
      cs.forEach((d, i) => { if (!bands.length || bands[bands.length - 1].dept != d.dept) bands.push({dept: d.dept, i0: i, i1: i}); bands[bands.length - 1].i1 = i })
      c.svg.appendMany('rect', bands).at({x: d => d.i0*size, y: d => d.i0*size, width: d => (d.i1 - d.i0 + 1)*size, height: d => (d.i1 - d.i0 + 1)*size, fill: '#dcdfe1'})
      c.svg.appendMany('path', bands.slice(1)).at({d: d => 'M' + d.i0*size + ',0V' + side + 'M0,' + d.i0*size + 'H' + side, stroke: '#fff', strokeWidth: 1.5})
      // Antonelli row + column guide
      c.svg.append('rect').at({x: 0, y: ant*size, width: side, height: size, fill: NAVY, fillOpacity: .07})
      c.svg.append('rect').at({x: ant*size, y: 0, width: size, height: side, fill: NAVY, fillOpacity: .07})

      c.svg.appendMany('rect', V.cells).at({
        x: d => d.b*size + gap/2, y: d => d.a*size + gap/2, width: size - gap, height: size - gap,
        fill: d => d.a == d.b ? (d.a == ant ? NAVY : '#000') : (d.a == ant || d.b == ant ? NAVY : GRAY),
        fillOpacity: d => op(d.v)
      })
      // diagonal outline so self-loops read as a line
      c.svg.appendMany('rect', cs.map((d, i) => i)).at({x: i => i*size, y: i => i*size, width: size, height: size,
        fill: 'none', stroke: '#000', strokeWidth: .5, strokeOpacity: .5})

      // dept labels on top, alternate heights when narrow
      var dl = c.svg.appendMany('g', bands).translate((d, i) => [(d.i0 + d.i1 + 1)/2*size, -6 - (((d.i1 - d.i0 + 1)*size < 70 && i % 2) ? 12 : 0)])
      dl.append('text.cn-dept').at({textAnchor: 'middle'}).text(d => DEPTS[d.dept][(d.i1 - d.i0 + 1)*size < 90 ? 1 : 0])
      c.svg.append('text.cn-axis').at({x: 0, y: mobile ? -34 : -26}).text('next show’s curator →')
      c.svg.append('text.cn-axis').at({x: -8, y: side + 16, textAnchor: 'end'}).text(mobile ? '↑ prev.' : '↑ previous show’s curator')

      // anchor labels on the left
      var anchors = cs.map((d, i) => ({d: d, i: i})).filter(e => e.d.anchor)
      var ly = anchors.map(e => e.i*size + size/2), MINY = 12
      for (var j = 1; j < ly.length; j++) ly[j] = Math.max(ly[j], ly[j - 1] + MINY)
      anchors.forEach((e, j) => {
        var y0 = e.i*size + size/2
        c.svg.append('path').at({d: 'M-2,' + y0 + 'L-6,' + y0 + 'L-10,' + ly[j], stroke: e.i == ant ? NAVY : '#999', fill: 'none'})
        c.svg.append('text.cn-row').classed('a', e.i == ant).at({x: -12, y: ly[j], dy: '.33em', textAnchor: 'end'})
          .text(mobile ? e.d.name.split(' ').pop() : e.d.name.replace('William S. ', 'W. S. '))
      })

      // legend
      if (!mobile){
        var lg = c.svg.append('g').translate([-labelW, side - 60])
        lg.append('text.cn-tick').at({x: 0, y: 0}).text('works handed on')
        ;[[3, '3'], [25, '25'], [120, '120+']].forEach((d, i) => {
          lg.append('rect').at({x: i*42, y: 8, width: 9, height: 9, fill: GRAY, fillOpacity: op(d[0])})
          lg.append('rect').at({x: i*42, y: 20, width: 9, height: 9, fill: NAVY, fillOpacity: op(d[0])})
          lg.append('text.cn-tick').at({x: i*42 + 12, y: 23}).text(d[1])
        })
        lg.append('text.cn-tick').at({x: 0, y: 44}).text('navy = Antonelli')
      }

      var grid = {}
      V.cells.forEach(d => grid[d.a + ',' + d.b] = d)
      c.svg.append('rect').at({width: side, height: side, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var m = d3.mouse(this), a = Math.floor(m[1]/size), b = Math.floor(m[0]/size)
          if (a < 0 || b < 0 || a >= n || b >= n) return hideTip()
          var d = grid[a + ',' + b], A = cs[a], B = cs[b]
          var html = a == b
            ? '<b>' + A.name + ' → ' + A.name + '</b><div class="cn-sub">' + A.dept + ', ' + A.years.join('–') + '</div>'
              + '<div class="cn-big">' + (d ? d.v : 0) + ' of ' + V.out[a] + ' works (' + pct((d ? d.v : 0)/(V.out[a] || 1)) + ') went to another of their own shows</div>'
            : '<b>' + A.name + ' → ' + B.name + '</b>'
              + '<div class="cn-big">' + (d ? d.v : 0) + ' works</div>'
              + '<div class="cn-sub">' + pct((d ? d.v : 0)/(V.out[a] || 1)) + ' of ' + A.name.split(' ').pop() + '’s ' + V.out[a] + ' outgoing, '
              + pct((d ? d.v : 0)/(V.inn[b] || 1)) + ' of ' + B.name.split(' ').pop() + '’s ' + V.inn[b] + ' incoming</div>'
          tooltip.html(html).classed('tooltip-hidden', false)
          moveTip()
        })
        .on('mouseout', hideTip)
    }

    function drawStrip(width){
      schart.html('')
      var mobile = width < 600
      var rows = cs.map(d => {
        var o = state.lead ? d.lout : d.out
        return {d: d, o: o, s: (state.lead ? d.lself : d.self)/(o || 1), e: (state.lead ? d.lexp : d.exp)/(o || 1)}
      }).filter(r => r.o >= 50).sort((a, b) => b.s - a.s)
      var ROW = mobile ? 13 : 14
      var c = d3.conventions({sel: schart, totalWidth: Math.min(width, 760), height: rows.length*ROW,
        margin: {top: 34, right: mobile ? 10 : 20, bottom: 36, left: mobile ? 100 : 160}})
      c.svg.classed('cn-svg', true)
      var x = d3.scaleLinear().domain([0, .8]).range([0, c.width])
      var ticks = mobile ? [0, .4, .8] : [0, .2, .4, .6, .8]
      c.svg.append('rect').at({width: c.width, height: c.height, fill: BG})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.cn-tick', ticks).at({x: x, y: c.height + 14, textAnchor: (d, i) => i == 0 ? 'start' : i == ticks.length - 1 ? 'end' : 'middle'}).text(pct)
      c.svg.append('text.cn-axis').at({x: c.width, y: c.height + 30, textAnchor: 'end'})
        .text(mobile ? 'next show was their own' : 'share of their outgoing works whose next show was their own')
      c.svg.append('text.cn-axis').at({x: 0, y: -20}).text(mobile ? '50+ outgoing works' : 'curators with 50+ outgoing works')
      var lg = c.svg.append('g').translate([mobile ? 0 : c.width - 190, -8])
      lg.append('circle').at({cx: 4, cy: -4, r: 3.5, fill: GRAY})
      lg.append('text.cn-tick').at({x: 11, y: 0}).text('observed')
      lg.append('path').at({d: 'M70,-9V1', stroke: '#222', strokeWidth: 1.5})
      lg.append('text.cn-tick').at({x: 76, y: 0}).text('same-dept. chance')

      var row = c.svg.appendMany('g', rows).translate((r, i) => [0, i*ROW + ROW/2])
      row.append('path').at({d: r => 'M' + x(Math.min(r.e, r.s)) + ',0H' + x(Math.max(r.e, r.s)), stroke: r => r.d.name == 'Paola Antonelli' ? NAVY : '#aaa', strokeWidth: 1.5})
      row.append('path').at({d: r => 'M' + x(r.e) + ',-4V4', stroke: '#222', strokeWidth: 1.5})
      row.append('circle').at({cx: r => x(r.s), r: mobile ? 3.2 : 3.8, fill: r => r.d.name == 'Paola Antonelli' ? NAVY : GRAY})
      row.append('text.cn-name').classed('a', r => r.d.anchor).classed('ant', r => r.d.name == 'Paola Antonelli')
        .at({x: -8, dy: '.33em', textAnchor: 'end'}).text(r => mobile ? r.d.name.replace('William S. ', 'W. S. ').replace(/^(\w)\S* (\w\. )?(.* )?(\S+)$/, '$1. $4') : r.d.name)
      row.append('rect').at({x: -c.margin.left, y: -ROW/2, width: c.width + c.margin.left, height: ROW, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', r => {
          var d = r.d
          tooltip.html('<b>' + d.name + '</b> <span class="cn-sub">' + d.dept + ', ' + d.shows + ' shows, ' + d.years.join('–') + '</span>'
            + '<div class="cn-big">' + pct(r.s) + ' of ' + r.o + ' outgoing works went to another of their shows (chance ' + pct(r.e) + ')</div>'
            + '<div class="cn-sub">' + d.out_end + ' works never got another themed show after one of theirs</div>'
            + (d.to.length ? '<div class="cn-sub">to others: ' + d.to.map(e => e[0] + ' ' + e[1]).join(', ') + '</div>' : '')
            + (d.fr.length ? '<div class="cn-sub">from others: ' + d.fr.map(e => e[0] + ' ' + e[1]).join(', ') + '</div>' : ''))
            .classed('tooltip-hidden', false)
          moveTip()
        })
        .on('mouseout', hideTip)
    }
  })

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
