// intake-kinds: Paola Antonelli's debut collection works (first known MoMA show was hers) by kind
// per year, stacked; next to it the re-show rate of debut works by kind for Antonelli vs Kinchin vs
// Drexler (works debuted by 2021). Data: data/intake-kinds.json from data/build_intake-kinds.py.
window.views = window.views || {}
window.views['intake-kinds'] = function(sel){
  var NAVY = '#1d3557'
  // stack order bottom to top; data vis, games, interface highlighted, the rest gray
  var kinds = [
    ['data vis', NAVY],
    ['video games', '#2a8a7e'],
    ['interface & icons', '#a07400'],
    ['speculative design', '#6e6e6e'],
    ['furniture & products', '#c2c2c2'],
    ['posters & graphics', '#999'],
    ['fashion & textiles', '#d9d9d9'],
    ['architecture', '#ababab'],
    ['other', '#f3f3f3'],
  ]
  var color = {}
  kinds.forEach(d => color[d[0]] = d[1])
  var hl = k => k == 'data vis' || k == 'video games' || k == 'interface & icons'
  var curators = [['Antonelli', NAVY], ['Kinchin', '#c9792c'], ['Drexler', '#8a8a8a']]
  var cColor = {}
  curators.forEach(d => cColor[d[0]] = d[1])

  var root = sel.append('div').attr('class', 'intake-kinds')
  root.append('h3').text('What Antonelli brings in, and what comes back')
  var wrap = root.append('div').attr('class', 'ik-wrap')
  var left = wrap.append('div').attr('class', 'ik-left')
  var right = wrap.append('div').attr('class', 'ik-right')
  var foot = root.append('div').attr('class', 'ik-foot')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/intake-kinds.json').then(r => r.json()).then(data => {
    var years = d3.range(1994, 2027).map(y => {
      var c = data.years[y] || {}, y0 = 0
      var segs = kinds.map(k => { var s = {year: y, kind: k[0], n: c[k[0]] || 0, y0: y0}; y0 += s.n; return s }).filter(d => d.n)
      return {year: y, total: y0, segs: segs}
    })
    var rates = data.rates.filter(d => d.n >= 10)
    var rows = ['all'].concat(kinds.map(d => d[0])).filter(k => rates.some(d => d.kind == k))

    var t2m = data.otherShows['Talk to Me: Design and the Communication Between People and Objects']
    foot.text('“other” is mostly Talk to Me (' + t2m + ' of ' + data.otherTotal + '): interactive pieces with no medium listed in MoMA’s open data')

    var lastWidth = 0
    function render(){
      var width = root.node().getBoundingClientRect().width || 1000
      if (width == lastWidth) return
      lastWidth = width
      left.html(''); right.html('')
      var mobile = width < 700
      left.st({width: mobile ? '100%' : '52%'}); right.st({width: mobile ? '100%' : '45%'})
      drawBars(mobile ? width : Math.floor(width*.52), mobile)
      drawDots(mobile ? width : Math.floor(width*.45), mobile)
    }

    function drawBars(width, mobile){
      left.append('div.ik-sub').text(data.debutTotal + ' works first shown at MoMA in an Antonelli show, by year')
      var key = left.append('div.ik-key')
      key.appendMany('span', kinds).st({color: d => hl(d[0]) ? d[1] : '#777'})
        .html(d => '<i style="background:' + d[1] + '"></i>' + d[0])

      var c = d3.conventions({sel: left.append('div'), totalWidth: width, height: mobile ? 220 : 300,
        margin: {top: 16, right: 6, bottom: 24, left: 34}})
      var x = d3.scaleBand().domain(years.map(d => d.year)).range([0, c.width]).paddingInner(.18)
      var y = d3.scaleLinear().domain([0, d3.max(years, d => d.total)]).range([c.height, 0]).nice()
      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      var yt = y.ticks(5)
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('text.ik-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(d => d)
      var xt = mobile ? [1995, 2005, 2015, 2025] : [1995, 2000, 2005, 2010, 2015, 2020, 2025]
      c.svg.appendMany('text.ik-tick', xt).at({x: d => x(d) + x.bandwidth()/2, y: c.height + 15, textAnchor: 'middle'}).text(d => d)

      var bar = c.svg.appendMany('g', years).translate(d => [x(d.year), 0])
      bar.appendMany('rect.ik-seg', d => d.segs).at({
        width: x.bandwidth(), y: d => y(d.y0 + d.n), height: d => y(d.y0) - y(d.y0 + d.n),
        fill: d => color[d.kind], stroke: '#fff', strokeWidth: .5
      })
        .on('mouseover', function(d){
          var yr = years.find(e => e.year == d.year)
          tip('<b>' + d.year + '</b><div class="ik-tip-sub">' + yr.total + ' debut works</div>'
            + yr.segs.slice().reverse().map(s => '<div' + (s.kind == d.kind ? ' style="font-weight:600"' : '') + '><span style="color:' + (hl(s.kind) ? color[s.kind] : '#555') + '">' + s.kind + '</span> ' + s.n + '</div>').join(''))
        })
        .on('mousemove', moveTip).on('mouseout', hideTip)

      // label the tallest years with the total
      c.svg.appendMany('text.ik-total', years.filter(d => d.total >= 80))
        .at({x: d => x(d.year) + x.bandwidth()/2, y: d => y(d.total) - 4, textAnchor: 'middle'}).text(d => d.total)
    }

    function drawDots(width, mobile){
      right.append('div.ik-sub').text('Share of debut works shown again (debuted by 2021)')
      right.append('div.ik-key').appendMany('span', curators).st({color: d => d[1]})
        .html(d => '<b style="background:' + d[1] + '"></b>' + d[0])

      var ROW = 22, labelW = 128, gap = 14
      var c = d3.conventions({sel: right.append('div'), totalWidth: width, height: rows.length*ROW + 6,
        margin: {top: 22, right: 8, bottom: 22, left: labelW}})
      var pw = (c.width - gap)/2
      var x = d3.scaleLinear().domain([0, 1]).range([0, pw])
      var ry = k => 3 + ROW/2 + rows.indexOf(k)*ROW + (k == 'all' ? 0 : 6)

      c.svg.appendMany('text.ik-row', rows).at({x: -8, y: ry, dy: '.33em', textAnchor: 'end'})
        .text(d => d == 'all' ? 'all debut works' : d)
        .st({fill: d => hl(d) ? color[d] : '#333', fontWeight: d => d == 'all' ? 600 : null})

      ;[['again', 'shown again'], ['three', 'in 3+ shows']].forEach((p, i) => {
        var g = c.svg.append('g').translate([i*(pw + gap), 0])
        g.append('rect').at({width: pw, height: c.height + 6, fill: '#EAECED'})
        var ticks = [0, .25, .5, .75, 1]
        g.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + (c.height + 6), stroke: '#fff'})
        g.appendMany('text.ik-tick', [0, .5, 1]).at({x: x, y: c.height + 20, textAnchor: d => d == 0 ? 'start' : d == 1 ? 'end' : 'middle'})
          .text(d => Math.round(d*100) + '%')
        g.append('text.ik-panel').at({x: pw/2, y: -8, textAnchor: 'middle'}).text(p[1])
        g.appendMany('path', rows).at({d: k => 'M0,' + ry(k) + 'H' + pw, stroke: '#fff', strokeWidth: 1, opacity: .7})
        g.append('path').at({d: 'M0,' + (ry('all') + ROW/2 + 3) + 'H' + pw, stroke: '#fff', strokeWidth: 2})

        // connector from the min to max dot in each row
        rows.forEach(k => {
          var v = rates.filter(d => d.kind == k).map(d => d[p[0]])
          if (v.length > 1) g.append('path').at({d: 'M' + x(d3.min(v)) + ',' + ry(k) + 'H' + x(d3.max(v)), stroke: '#999', strokeWidth: 1})
        })
        g.appendMany('circle', rates.slice().sort((a, b) => (a.curator == 'Antonelli') - (b.curator == 'Antonelli'))).at({
          cx: d => x(d[p[0]]), cy: d => ry(d.kind), r: d => d.curator == 'Antonelli' ? 5 : 4,
          fill: d => cColor[d.curator], stroke: '#fff', strokeWidth: 1
        })
          .on('mouseover', d => tip('<b style="color:' + cColor[d.curator] + '">' + d.curator + '</b> · ' + d.kind
            + '<div class="ik-tip-sub">' + d.n + ' debut works</div>'
            + '<div>shown again ' + pct(d.again) + '</div><div>in 3+ shows ' + pct(d.three) + '</div>'
            + '<div class="ik-tip-sub">re-shown only by ' + d.curator + ': ' + pct(d.only) + ' of those shown again</div>'))
          .on('mousemove', moveTip).on('mouseout', hideTip)
      })
    }

    render()
    d3.select(window).on('resize.intake-kinds', render)
  })

  function pct(v){ return Math.round(v*100) + '%' }
  function tip(html){ tooltip.html(html).classed('tooltip-hidden', false); moveTip() }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
