// reuse: works in 3+ of the collected MoMA shows (all works, not only data vis).
// One row per work, grouped by number of shows. Dots = shows (navy = curated by
// Paola Antonelli, hollow = appearance not confirmed), solid line first to last
// show, tick + dotted line from the year made. Title color = kind of work.
// Data: data/reuse.json, derived from moma-dataviz-shows/data/shows.json + base.json.
window.views = window.views || {}
window.views['reuse'] = function(sel){
  var kinds = [
    ['data vis', '#1d3557'],
    ['speculative design', '#b8432f'],
    ['video game', '#2a8a7e'],
    ['icon/symbol', '#a07400'],
    ['design object', '#6b6b6b'],
    ['art', '#7d3c98'],
  ]
  var kindColor = {}
  kinds.forEach(d => kindColor[d[0]] = d[1])
  var NAVY = '#1d3557', GRAY = '#9a9a9a'
  // shorter titles for phone widths
  var tiny = {
    '110352': 'Distellamap', '143181': 'Biological Clock', '110263': 'Opte Internet map',
    '94022': 'Priscila mushroom', '110124': 'D&R Robot 1', '110125': 'D&R Robot 2',
    '110126': 'D&R Robot 3', '110127': 'D&R Robot 4', '199050': 'Info Landscapes',
    '5101': 'Bayer: Poelzig', '5104': 'Bayer: Kandinsky', '163877': 'Neural net chip',
    '110267': 'XO Sugar interface', '86599': 'Porca Miseria!', '190757': 'Kare icon sketches',
    '160434': 'Mine Kafon', '174871': 'Accessible Icon', '4282': 'CPU chip diagram',
  }

  var root = sel.append('div').attr('class', 'reuse')
  root.append('h3').text('The works MoMA reuses most')
  var keyDiv = root.append('div').attr('class', 'reuse-kinds')
  var chart = root.append('div').attr('class', 'reuse-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/reuse.json').then(r => r.json()).then(data => {
    var shows = data.shows
    var works = data.works.map(w => {
      var s = w.shows.map(d => ({s: shows[d[0]], confirmed: d[1]}))
      return Object.assign({}, w, {s: s, n: s.length, first: s[0].s.t, last: s[s.length - 1].s.t})
    })
    works.sort((a, b) => b.n - a.n || a.first - b.first || a.made - b.made)

    var counts = d3.nest().key(d => d.kind).rollup(v => v.length).object(works)
    keyDiv.appendMany('span', kinds.filter(d => counts[d[0]]))
      .st({color: d => d[1]})
      .text(d => d[0] + ' ' + counts[d[0]])

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var ROW = mobile ? 15 : 16, GAP = 20, labelW = mobile ? 136 : 330

      // y positions: groups by show count, a gap with a label above each group
      var y = 0, groups = []
      works.forEach((d, i) => {
        if (!i || works[i - 1].n != d.n){ y += GAP; groups.push({n: d.n, y: y - GAP/2 - 1}) }
        d.y = y + ROW/2
        y += ROW
      })

      var c = d3.conventions({
        sel: chart, totalWidth: width, height: y + 4,
        margin: {top: 50, right: mobile ? 6 : 14, bottom: 26, left: labelW}
      })
      // 1924-2000 squeezed into the left 30%, 2000-2027 gets the rest
      var x = d3.scaleLinear().domain([1924, 2000, 2027]).range([0, c.width*.3, c.width])
      var ticks = mobile ? [1950, 2000, 2010, 2020] : [1930, 1950, 1970, 2000, 2005, 2010, 2015, 2020, 2025]

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
      c.svg.appendMany('text.reuse-tick', ticks)
        .at({x: x, y: c.height + 15, textAnchor: 'middle'}).text(d => d)
      c.svg.appendMany('text.reuse-tick', ticks)
        .at({x: x, y: -5, textAnchor: 'middle'}).text(d => d)

      // strip of every collected show: other curators on top, Antonelli's in navy below
      var strip = c.svg.append('g').translate([0, -40])
      ;[[false, mobile ? 'other shows' : 'other collected shows', '#b5b5b5', '#888'],
        [true, mobile ? 'Antonelli shows' : 'shows curated by Paola Antonelli', NAVY, NAVY]].forEach((r, i) => {
        var g = strip.append('g').translate([0, i*12])
        g.appendMany('path', shows.filter(d => d.antonelli == r[0]))
          .at({d: d => 'M' + x(d.t) + ',0v7', stroke: r[2], strokeWidth: 1})
        g.append('text').at({x: -8, y: 7, textAnchor: 'end', fill: r[3], class: 'reuse-strip-label'}).text(r[1])
      })

      c.svg.appendMany('text.reuse-group', groups)
        .at({x: -8, y: d => d.y, dy: '.33em', textAnchor: 'end'})
        .text(d => d.n + ' shows')

      var row = c.svg.appendMany('g.reuse-row', works).translate(d => [0, d.y])
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
        .on('click', d => d.url && window.open(d.url, '_blank'))
        .st({cursor: d => d.url ? 'pointer' : 'default'})

      row.append('rect').at({x: -labelW, y: -ROW/2, width: labelW + c.width, height: ROW, class: 'reuse-hit'})

      row.filter(d => d.made).append('path').at({
        d: d => 'M' + x(d.made) + ',0H' + x(d.first),
        stroke: '#888', strokeWidth: 1, strokeDasharray: '1 2.5', fill: 'none'
      })
      row.append('path').at({d: d => 'M' + x(d.first) + ',0H' + x(d.last), stroke: '#555', strokeWidth: 1, opacity: .7})
      row.filter(d => d.made).append('path').at({
        d: d => 'M' + x(d.made) + ',-4v8', stroke: '#333', strokeWidth: 1.5
      })
      var R = mobile ? 2.6 : 3.2
      row.appendMany('circle', d => d.s).at({
        cx: d => x(d.s.t), r: R,
        fill: d => d.confirmed ? (d.s.antonelli ? NAVY : GRAY) : '#fff',
        stroke: d => d.s.antonelli ? NAVY : GRAY, strokeWidth: 1.2
      })

      // labels in the left column, trimmed to fit
      var label = row.append('text.reuse-label').at({x: -8, dy: '.33em', textAnchor: 'end'})
      label.append('tspan').text(d => mobile && tiny[d.oid] || d.short).st({fill: d => kindColor[d.kind]}).attr('class', 'reuse-title')
      if (!mobile) label.append('tspan').text(d => '  ' + d.makerShort).attr('class', 'reuse-maker')
      var maxW = labelW - 14
      label.each(function(d){
        var t = d3.select(this)
        var spans = t.selectAll('tspan').nodes()
        var span = spans[spans.length - 1]
        var str = span.textContent
        while (this.getComputedTextLength() > maxW && str.length > 4){
          str = str.slice(0, -1).trim()
          span.textContent = str + '…'
        }
        if (this.getComputedTextLength() > maxW && spans.length > 1){
          d3.select(span).remove()
          span = spans[0]; str = span.textContent
          while (this.getComputedTextLength() > maxW && str.length > 4){
            str = str.slice(0, -1).trim()
            span.textContent = str + '…'
          }
        }
      })

      // made-year key on the first row
      var w0 = works[0]
      c.svg.append('text.reuse-halo').at({x: x(w0.made), y: w0.y - 8, textAnchor: 'middle', class: 'reuse-halo reuse-note'})
        .text('made')
    }

    render()
    d3.select(window).on('resize.reuse', render)
  })

  function showTip(d){
    d3.select(this).classed('active', true)
    var html = '<b>' + (d.short != d.title ? d.short + ' (' + d.title + ')' : d.title) + '</b>'
      + '<div class="reuse-tip-sub">' + d.maker.slice(0, 140) + (d.maker.length > 140 ? '…' : '') + '</div>'
      + '<div class="reuse-tip-sub">' + (d.made ? 'made ' + d.made + ' · ' : '') + '<span style="color:' + kindColor[d.kind] + '">' + d.kind + '</span></div>'
      + d.s.map(e => '<div class="reuse-tip-show' + (e.s.antonelli ? ' a' : '') + '">' + Math.floor(e.s.t) + ' ' + e.s.title
        + (e.confirmed ? '' : ' <i>(not confirmed)</i>') + '</div>').join('')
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
