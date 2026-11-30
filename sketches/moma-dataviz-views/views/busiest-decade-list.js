// busiest-decade-list: every collection work in the top ~0.5% by themed MoMA exhibitions inside one 10/15/20-year
// window (toggle; 4+, 5+, 5+ shows), plus the data vis / video game / interface works one below that. One row per work,
// newest busiest window first: dots = show years, shaded band = its busiest window, number = shows in it. Digital rows navy.
// Data: data/busiest-decade-list.json, built by data/build_busiest-decade-list.py.
window.views = window.views || {}
window.views['busiest-decade-list'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#8a8a8a'
  var color = d => d.kind ? NAVY : GRAY
  var tiny = {"Les Demoiselles d'Avignon": 'Demoiselles', 'Split Flap Board Flight Information Display System': 'Split-flap board'}

  var root = sel.append('div').attr('class', 'bdl')
  var L = 15
  var h3 = root.append('h3')
  var toggle = root.append('div.bdl-toggle')
  var legend = root.append('div').attr('class', 'bdl-legend')
  legend.append('span').html('<i style="background:' + NAVY + '"></i>data vis / digital design')
  legend.append('span').html('<i style="background:' + GRAY + '"></i>everything else')
  var legendNote = legend.append('span')
  var chart = root.append('div').attr('class', 'bdl-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var shows = []

  fetch('data/busiest-decade-list.json').then(r => r.json()).then(data => {
    shows = data.shows
    var works
    data.works.forEach(d => d.ys = d.s.map(i => shows[i].y))
    toggle.appendMany('button', [10, 15, 20]).text(d => d + ' years')
      .on('click', d => { L = d; lastWidth = 0; render() })

    var lastWidth = 0, k
    function render(){
      var win = data.windows[L]; k = win.k
      h3.text('Most shows in any ' + L + ' years')
      toggle.selectAll('button').classed('on', d => d == L)
      legendNote.text(k + '+ shows in ' + L + ' years: ' + win.n + ' works, top ' + d3.format('.1%')(win.share) + ' · themed exhibitions only · newest busiest window first')
      works = data.works.filter(d => (d.w = d.win[L][0], d.w0 = d.win[L][1], d.w >= k || (d.w == k - 1 && d.kind)))
        .sort((a, b) => (a.w < k) - (b.w < k) || b.w0 - a.w0 || b.w - a.w || b.s.length - a.s.length)
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var ROW = mobile ? 13 : 14, GAP = 22, labelW = mobile ? 132 : 344

      var y = 0, groups = []
      works.forEach((d, i) => {
        var g = d.w >= k ? 'top' : 'dv3'
        if (!i || works[i - 1].gkey != g){
          y += GAP
          groups.push({y: y - 6, text: g == 'top' ? k + ' or more shows' : (k - 1) + (mobile ? ' shows: digital' : ' shows: data vis, games, interface')})
        }
        d.gkey = g
        d.y = y + ROW/2
        y += ROW
      })

      var c = d3.conventions({
        sel: chart, totalWidth: width, height: y + 4,
        margin: {top: 22, right: mobile ? 8 : 14, bottom: 24, left: labelW}
      })
      var x = d3.scaleLinear().domain([1929, 2027]).range([0, c.width])
      var ticks = mobile ? [1940, 1970, 2000, 2020] : d3.range(1930, 2030, 10)

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
      ;[c.height + 15, -7].forEach(ty => c.svg.appendMany('text.bdl-tick', ticks)
        .at({x: x, y: ty, textAnchor: 'middle'}).text(d => d))

      c.svg.appendMany('text.bdl-group', groups)
        .at({x: -8, y: d => d.y, textAnchor: 'end'})
        .text(d => d.text)

      var row = c.svg.appendMany('g.bdl-row', works).translate(d => [0, d.y])
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
        .on('click', d => window.open('https://www.moma.org/collection/works/' + d.oid, '_blank'))
        .st({cursor: 'pointer'})

      row.append('rect').at({x: -labelW, y: -ROW/2, width: labelW + c.width, height: ROW, class: 'bdl-hit'})
      row.append('rect').at({
        x: d => x(d.w0), width: d => Math.min(x(d.w0 + L), c.width) - x(d.w0), y: -ROW/2 + 1.5, height: ROW - 3,
        fill: color, opacity: d => d.kind ? .2 : .16
      })
      var R = mobile ? 2 : 2.6
      // shows in the same year stack vertically
      row.appendMany('circle', d => d.ys.map((yr, i) => {
          var same = d.ys.filter(v => v == yr).length, k = i - d.ys.indexOf(yr)
          return {yr: yr, d: d, dy: (k - (same - 1)/2)*Math.min(R*1.6, (ROW - 4)/same)}
        }))
        .at({
          cx: e => x(e.yr + .5), cy: e => e.dy, r: R,
          fill: e => color(e.d),
          opacity: e => e.yr >= e.d.w0 && e.yr < e.d.w0 + L ? 1 : .45
        })

      row.append('text.bdl-w').at({x: -6, dy: '.33em', textAnchor: 'end'}).text(d => d.w)
        .st({fill: d => color(d)})
      var label = row.append('text.bdl-label').at({x: -20, dy: '.33em', textAnchor: 'end'})
      label.append('tspan').attr('class', 'bdl-title').text(d => mobile && tiny[d.title] || d.title)
        .st({fill: d => d.kind ? color(d) : '#333'})
      if (!mobile) label.append('tspan').attr('class', 'bdl-maker').text(d => '  ' + d.artist)
      var maxW = labelW - 26
      label.each(function(){
        var spans = d3.select(this).selectAll('tspan').nodes()
        for (var i = spans.length - 1; i >= 0 && this.getComputedTextLength() > maxW; i--){
          var span = spans[i], str = span.textContent
          while (this.getComputedTextLength() > maxW && str.length > 6){
            str = str.slice(0, -1).trimEnd()
            span.textContent = str + '…'
          }
          if (i && this.getComputedTextLength() > maxW) d3.select(span).remove()
        }
      })
    }

    render()
    d3.select(window).on('resize.bdl', render)
  })

  function showTip(d){
    d3.select(this).classed('active', true)
    var html = '<b>' + d.title + '</b>'
      + '<div class="bdl-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + ' · ' + d.dept + '</div>'
      + '<div class="bdl-tip-sub">' + d.w + ' shows in ' + d.w0 + '–' + (d.w0 + L - 1) + ', ' + d.s.length + ' in all</div>'
      + d.s.map(i => {
        var s = shows[i], inW = s.y >= d.w0 && s.y < d.w0 + L
        return '<div class="bdl-tip-show' + (inW ? ' w' : '') + '">' + s.y + ' ' + s.t + '</div>'
      }).join('')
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
  function hideTip(){
    d3.select(this).classed('active', false)
    tooltip.classed('tooltip-hidden', true)
  }
}
