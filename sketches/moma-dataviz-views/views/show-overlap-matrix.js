// show-overlap-matrix: (1) every A&D show since 1994 with 10+ listed collection works (plus Antonelli's in other
// departments), in time order; cell = share of the later (row) show's works that were in the earlier (column) show.
// Navy = both shows Antonelli's. (2) every curator with 5+ listed shows: per show after their first, share of its
// works already in their previous show / any of their earlier shows / any earlier MoMA show.
// Data: data/show-overlap-matrix.json from data/build_show-overlap-matrix.py.
window.views = window.views || {}
window.views['show-overlap-matrix'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#6f6f6f', BG = '#EAECED'
  var root = sel.append('div').attr('class', 'som')
  root.append('h3').text('How much of each show was already in an earlier one')
  var mchart = root.append('div').attr('class', 'som-matrix')
  var toggle = root.append('div').attr('class', 'som-toggle')
  var cchart = root.append('div').attr('class', 'som-curators')
  var note = root.append('div').attr('class', 'som-note')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var pct = d3.format('.0%')

  var STATS = [['prev', 'their previous show'], ['own', 'any earlier own show'], ['moma', 'any earlier MoMA show']]
  var state = {stat: 'own'}

  fetch('data/show-overlap-matrix.json').then(r => r.json()).then(data => {
    var shows = data.shows, n = shows.length
    var grid = {}
    data.cells.forEach(d => grid[d[0] + ',' + d[1]] = d)
    var A = data.curators.find(d => d.ant)
    var aa = data.cells.filter(d => shows[d[0]].ant && shows[d[1]].ant).length
    var naa = d3.sum(shows, (d, i) => d.ant ? d3.sum(shows.slice(0, i), e => e.ant) : 0)
    note.text('Of pairs of Antonelli shows, ' + pct(aa/naa) + ' share at least one work; of other A&D pairs, '
      + pct(otherShare()) + '. Shows with 10+ listed collection works; collection rehangs excluded.')
    function otherShare(){
      var hit = data.cells.filter(d => !shows[d[0]].ant && !shows[d[1]].ant).length
      var tot = d3.sum(shows, (d, i) => d.ant ? 0 : d3.sum(shows.slice(0, i), e => !e.ant))
      return hit/tot
    }

    toggle.append('span.som-toggle-label').text('share of each show already in ')
    var btns = toggle.append('span.som-btns').appendMany('button', STATS).text(d => d[1])
      .on('click', d => { state.stat = d[0]; drawCurators(true) })

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, mchart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      drawMatrix(width)
      drawCurators()
    }
    render()
    d3.select(window).on('resize.som', render)

    function drawMatrix(width){
      mchart.html('')
      var mobile = width < 600
      var labelW = mobile ? 0 : 250
      var size = Math.max(4, Math.min(12, Math.floor((width - labelW - 14) / n)))
      var side = size*n
      var margin = {top: 22, right: 0, bottom: 40, left: labelW + (mobile ? 8 : 4)}
      var c = d3.conventions({sel: mchart, totalWidth: margin.left + side + 10, height: side, margin: margin})
      c.svg.classed('som-svg', true)
      var op = d3.scaleSqrt().domain([0, .6]).range([.12, 1]).clamp(true)

      // lower-triangle background
      c.svg.append('path').at({d: 'M0,0H' + size + 'V0' + d3.range(1, n).map(i => 'H' + (i + 1)*size + 'V' + i*size).join('') + 'V' + side + 'H0Z', fill: BG})
      c.svg.append('path').at({d: 'M0,' + side + 'L' + side + ',0', stroke: '#fff', strokeWidth: 0})
      c.svg.appendMany('rect', data.cells).at({
        x: d => d[1]*size, y: d => d[0]*size, width: size - (size > 6 ? 1 : 0), height: size - (size > 6 ? 1 : 0),
        fill: d => shows[d[0]].ant && shows[d[1]].ant ? NAVY : GRAY, fillOpacity: d => op(d[3])
      })
      // Antonelli markers on both edges
      c.svg.appendMany('rect.som-mark', shows.filter(d => d.ant)).at({
        x: -6, y: d => shows.indexOf(d)*size, width: 4, height: size - (size > 6 ? 1 : 0), fill: NAVY})
      c.svg.appendMany('rect.som-mark', shows.filter(d => d.ant)).at({
        x: d => shows.indexOf(d)*size, y: side + 2, width: size - (size > 6 ? 1 : 0), height: 4, fill: NAVY})

      if (!mobile){
        c.svg.appendMany('text.som-row', shows).at({x: -10, y: (d, i) => i*size + size/2, dy: '.33em', textAnchor: 'end',
          class: d => 'som-row' + (d.ant ? ' ant' : '')})
          .text(d => d.y + ' ' + (d.t.length > 34 ? d.t.slice(0, 33) + '…' : d.t))
      }
      // year ticks along the bottom
      var yrs = shows.map((d, i) => [d.y, i]).filter((d, i, a) => i == 0 || Math.floor(d[0]/5) != Math.floor(a[i - 1][0]/5))
      var lastX = -99
      c.svg.appendMany('text.som-tick', yrs.filter(d => { var ok = d[1]*size - lastX > 34 && d[1]*size < side - 30; if (ok) lastX = d[1]*size; return ok }))
        .at({x: d => d[1]*size, y: side + 18}).text(d => d[0])
      c.svg.append('text.som-axis').at({x: 0, y: side + 34}).text('earlier show →')
      c.svg.append('text.som-axis').at({x: mobile ? 0 : -10, y: -10, textAnchor: mobile ? 'start' : 'end'})
        .text(mobile ? 'later show ↓ (navy edge = Antonelli)' : 'later show ↓')
      // legend
      var lw = mobile ? 150 : 220, lg = c.svg.append('g').translate([side - lw, 0])
      if (!mobile) lg.append('text.som-tick').at({x: 0, y: 0}).text('share of the later show in the earlier one')
      ;[[.05, '5%'], [.2, '20%'], [.6, '60%+']].forEach((d, i) => {
        lg.append('text.som-tick').at({x: i*30, y: 16}).text(d[1])
        lg.append('rect').at({x: i*30, y: 22, width: 10, height: 10, fill: NAVY, fillOpacity: op(d[0])})
        lg.append('rect').at({x: i*30, y: 35, width: 10, height: 10, fill: GRAY, fillOpacity: op(d[0])})
      })
      lg.append('text.som-tick').at({x: 94, y: 31}).text(mobile ? 'Antonelli' : 'both Antonelli shows')
      lg.append('text.som-tick').at({x: 94, y: 44}).text(mobile ? 'others' : 'any other pair')

      c.svg.append('rect').at({width: side, height: side, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var m = d3.mouse(this), r = Math.floor(m[1]/size), col = Math.floor(m[0]/size)
          if (r <= col || r >= n) return hideTip()
          var b = shows[r], a = shows[col], d = grid[r + ',' + col]
          tooltip.html('<b>' + b.t + '</b> <span class="som-sub">' + b.y + ', ' + b.n + ' works</span>'
            + '<div class="som-sub">' + b.cur + '</div>'
            + '<div class="som-big">' + (d ? pct(d[3]) + ' (' + d[2] + ' works) were in' : 'shares nothing with') + '</div>'
            + '<b>' + a.t + '</b> <span class="som-sub">' + a.y + ', ' + a.n + ' works</span>'
            + '<div class="som-sub">' + a.cur + '</div>'
            + (d ? '<div class="som-sub">Jaccard ' + d3.format('.2f')(d[4]) + '</div>' : ''))
            .classed('tooltip-hidden', false)
          moveTip()
        })
        .on('mouseout', hideTip)
    }

    function drawCurators(animate){
      btns.classed('on', d => d[0] == state.stat)
      var width = lastWidth, mobile = width < 600
      var k = state.stat
      var rows = data.curators.slice().sort((a, b) => b.med[k] - a.med[k] || b.med.own - a.med.own)
      var ROW = mobile ? 13 : 14
      var margin = {top: 8, right: mobile ? 8 : 20, bottom: 40, left: mobile ? 92 : 190}
      cchart.html('')
      var c = d3.conventions({sel: cchart, totalWidth: width, height: rows.length*ROW, margin: margin})
      c.svg.classed('som-svg', true)
      var x = d3.scaleLinear().domain([0, 1]).range([0, c.width])
      c.svg.append('rect').at({width: c.width, height: c.height, fill: BG})
      var ticks = mobile ? [0, .5, 1] : [0, .25, .5, .75, 1]
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.som-tick', ticks).at({x: x, y: c.height + 15, textAnchor: (d, i) => i == 0 ? 'start' : d == 1 ? 'end' : 'middle'}).text(pct)
      c.svg.append('text.som-axis').at({x: c.width, y: c.height + 32, textAnchor: 'end'})
        .text((mobile ? 'share already in ' : 'share of each later show already in ') + STATS.find(d => d[0] == k)[1])

      var row = c.svg.appendMany('g', rows).translate((d, i) => [0, i*ROW])
      row.append('text').at({x: -8, y: ROW/2, dy: '.33em', textAnchor: 'end', class: d => 'som-name' + (d.ant ? ' ant' : '')})
        .text(d => (mobile ? d.name.replace(/,? Jr\.$/, '').split(' ').pop() : d.name) + ' ' + d.n)
      row.appendMany('circle', d => d.shows).at({cx: d => x(d[k]), cy: ROW/2, r: mobile ? 2.6 : 3,
        fill: function(){ return this.parentNode.__data__.ant ? NAVY : GRAY }, fillOpacity: .45})
      row.append('path').at({d: d => 'M' + x(d.med[k]) + ',' + 1 + 'V' + (ROW - 1), stroke: d => d.ant ? NAVY : '#222', strokeWidth: 2})
      row.append('rect').at({x: -margin.left, width: c.width + margin.left, height: ROW, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', d => {
          var s = d.shows.slice().sort((a, b) => b[k] - a[k])
          tooltip.html('<b>' + d.name + '</b> <span class="som-sub">' + d.dept + ', ' + d.n + ' listed shows</span>'
            + '<div class="som-sub">median ' + pct(d.med[k]) + ' already in ' + STATS.find(e => e[0] == k)[1] + '</div>'
            + s.slice(0, 10).map(e => '<div class="som-show' + (d.ant ? ' ant' : '') + '">' + pct(e[k]) + ' · ' + e.y + ' ' + e.t.slice(0, 50) + '</div>').join('')
            + (s.length > 10 ? '<div class="som-sub">+ ' + (s.length - 10) + ' more</div>' : ''))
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
