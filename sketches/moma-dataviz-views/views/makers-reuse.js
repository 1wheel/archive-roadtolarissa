// makers-reuse: every Architecture & Design lead maker (first credited artist/studio, duos folded) shown in 3+ MoMA
// shows (collection-gallery rehangs excluded): x = shows, y = distinct works of theirs shown. Data-vis/digital makers
// (navy) sit on the one-work floor; furniture & product designers (gray) climb with more works.
// Data: data/makers-reuse.json from data/build_makers-reuse.py.
window.views = window.views || {}
window.views['makers-reuse'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#8a9099'
  var LABEL = {'Viégas & Wattenberg': 1, 'Ben Fry': 1, 'Laura Kurgan / SIDL': 1, 'Aaron Koblin': 1, 'Ray Tomlinson': 'Tomlinson\u2019s @',
    'The Opte Project': 'Opte', 'Stamen Design': 'Stamen', 'Toru Iwatani': 'Pac-Man', 'Susan Kare': 1,
    'Charles & Ray Eames': 'Eames', 'Hector Guimard': 'Guimard', 'Marcel Breuer': 'Breuer', 'Gerrit Rietveld': 'Rietveld',
    'Neri Oxman': 'Oxman', 'Dieter Rams': 'Rams', 'Eero Saarinen': 'Saarinen'}
  var state = {era: 'all'}
  var root = sel.append('div.mr')
  root.append('h3').text('Repeat makers: digital design comes back with the same one work, usually the only one MoMA owns')
  var controls = root.append('div.mr-controls')
  var ctl = controls.append('div.mr-ctl')
  ctl.append('span').text('Shows')
  var btns = ctl.append('div.mr-toggle').appendMany('button', [['all', 'all years'], ['since2005', 'since 2005']])
    .text(d => d[1]).on('click', d => { state.era = d[0]; lastWidth = 0; render() })
  var leg = controls.append('div.mr-legend')
  leg.append('span.mr-key').st({background: NAVY}); leg.append('span').text('data vis, games, interface')
  leg.append('span.mr-key').st({background: GRAY, marginLeft: '10px'}); leg.append('span').text('furniture & product')
  var chart = root.append('div.mr-chart')
  var note = root.append('div.mr-note')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var data, lastWidth = 0

  fetch('data/makers-reuse.json').then(r => r.json()).then(d => {
    data = d
    render()
    d3.select(window).on('resize.makers-reuse', render)
  })

  function render(){
    if (!data) return
    var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
    if (width == lastWidth) return
    lastWidth = width
    btns.classed('on', d => d[0] == state.era)
    chart.html('')
    var mobile = width < 600
    var R = mobile ? 2.6 : 3.6, STEP = R*2 + (mobile ? 1 : 1.6)
    var margin = {top: 14, right: mobile ? 8 : 20, bottom: 42, left: mobile ? 34 : 44}
    var height = mobile ? 380 : 460

    var pts = data.makers.filter(m => m[state.era] && m[state.era][0] >= 3).map(m => {
      var v = m[state.era]
      return {name: m.name, g: m.g, shows: v[0], works: v[1], pa: v[2], topn: v[3], first: v[4], held: m.held, top: m.top}
    })
    var maxS = d3.max(pts, d => d.shows), maxW = d3.max(pts, d => d.works)
    var c = d3.conventions({sel: chart, totalWidth: width, height: height, margin: margin})
    c.svg.classed('mr-svg', true)
    var x = d3.scaleLog().domain([2.6, maxS*1.12]).range([0, c.width])
    var y = d3.scaleLog().domain([.72, maxW*1.25]).range([c.height, 0])
    var xt = [3, 4, 5, 6, 8, 10, 15, 20].filter(t => t <= maxS*1.1)
    var yt = [1, 2, 3, 5, 10, 20, 40].filter(t => t <= maxW*1.2)

    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
    c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
    // diagonal: one new work per show
    var dmax = Math.min(maxS, maxW*1.25)
    c.svg.append('path').at({d: 'M' + x(3) + ',' + y(3) + 'L' + x(dmax) + ',' + y(dmax), stroke: '#c3c8cd', strokeDasharray: '3 3'})
    c.svg.appendMany('text.mr-tick', xt).at({x: x, y: c.height + 15, textAnchor: 'middle'}).text(d => d)
    c.svg.appendMany('text.mr-tick', yt).at({x: -7, y: y, dy: '.33em', textAnchor: 'end'}).text(d => d)
    c.svg.append('text.mr-axis').at({x: c.width, y: c.height + 34, textAnchor: 'end'})
      .text(mobile ? 'MoMA shows (log)' : 'MoMA shows featuring the maker (collection-gallery rehangs excluded, log scale)')
    c.svg.append('text.mr-axis').at({x: -margin.left, y: -4}).text(mobile ? 'works shown' : 'different works of theirs shown')

    // pack each (shows, works) cell into a little block, navy first
    var cells = d3.nest().key(d => d.shows + ',' + d.works).entries(pts)
    cells.forEach(cell => {
      var v = cell.values.sort((a, b) => (a.g == 'digital' ? 0 : 1) - (b.g == 'digital' ? 0 : 1) || b.pa - a.pa)
      var cols = Math.ceil(Math.sqrt(v.length*1.3)), rows = Math.ceil(v.length/cols)
      var cx = x(v[0].shows), cy = y(v[0].works)
      v.forEach((d, i) => {
        d.x = cx + (i%cols - (cols - 1)/2)*STEP
        d.y = cy + (Math.floor(i/cols) - (rows - 1)/2)*STEP
      })
    })
    var dots = c.svg.appendMany('circle.mr-dot', pts.sort((a, b) => (a.g == 'digital') - (b.g == 'digital')))
      .at({cx: d => d.x, cy: d => d.y, r: R, fill: d => d.g == 'digital' ? NAVY : GRAY})
      .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

    // the one-work floor at 3-4 shows is a block of games, icons and maps; one caption names a few instead of per-dot labels
    var floor = pts.filter(d => d.g == 'digital' && d.works == 1 && d.shows <= 4)
    var boxes = pts.map(d => ({x0: d.x - R - 1, x1: d.x + R + 1, y0: d.y - R - 1, y1: d.y + R + 1}))
    var tmp = c.svg.append('text.mr-lab')
    function tw(t, cls){ tmp.attr('class', cls); return tmp.text(t).node().getComputedTextLength() }
    if (floor.length){
      var top = d3.min(floor, d => d.y) - R - 6, fx = x(3) - 6
      var cap = c.svg.append('text.mr-cap').at({x: fx, y: top})
      var lines = mobile ? ['Pac-Man, Tetris, Pong, Opte,', 'Stamen: ' + floor.length + ' one-work makers'] : ['Pac-Man, Tetris, Pong, Minecraft, Opte, Stamen, emoji …', floor.length + ' digital makers, one work each']
      lines.forEach((t, k) => cap.append('tspan').at({x: fx, dy: k ? 13 : 0}).text(t))
      cap.at({y: top - 13*(lines.length - 1)})
      var cw0 = d3.max(lines, t => tw(t, 'mr-cap'))
      boxes.push({x0: fx, x1: fx + cw0, y0: top - 13*lines.length, y1: top + 3})
    }

    // diagonal's label: rotated along the line at the first spot along it that clears the dots
    var ang = Math.atan2(y(dmax) - y(3), x(dmax) - x(3)), dw = tw('every show a different work', 'mr-diag')
    var spot = [.95, .8, .65, .5, .35].map(f => {
      var ex = x(3) + (x(dmax) - x(3))*f, ey = y(3) + (y(dmax) - y(3))*f
      return [ex, ey, ex - Math.cos(ang)*dw, ey - Math.sin(ang)*dw]
    }).find(p => !boxes.some(o => [0, .25, .5, .75, 1].some(t => {
      var px = p[2] + (p[0] - p[2])*t + 4*Math.sin(ang), py = p[3] + (p[1] - p[3])*t - 8
      return px > o.x0 - 3 && px < o.x1 + 3 && py > o.y0 - 6 && py < o.y1 + 6
    })))
    if (spot){
      c.svg.append('text.mr-diag').at({transform: 'translate(' + spot[2] + ',' + spot[3] + ') rotate(' + ang*180/Math.PI + ')', y: -4})
        .text('every show a different work')
      var lx0 = Math.min(spot[0], spot[2]), ly0 = Math.min(spot[1], spot[3]) - 12
      boxes.push({x0: lx0, x1: Math.max(spot[0], spot[2]), y0: ly0, y1: Math.max(spot[1], spot[3])})
    }

    // named makers: try right, left, above, below, then further out with a leader line; skip dots and earlier labels
    var lab = pts.filter(d => LABEL[d.name] && !(d.g == 'digital' && d.works == 1 && d.shows <= 4) && (!mobile || d.shows >= 5 || d.name == 'Susan Kare'))
      .sort((a, b) => (b.g == 'digital') - (a.g == 'digital') || b.shows - a.shows)
    lab.forEach(d => {
      var t = LABEL[d.name] === 1 ? d.name : LABEL[d.name]
      if (mobile) t = t.replace('Laura Kurgan / SIDL', 'Kurgan').replace('Viégas & Wattenberg', 'Viégas & W.').replace('Aaron Koblin', 'Koblin').replace('Ben Fry', 'Fry')
      var w = tw(t, 'mr-lab ' + d.g), h = 12, g = R + 4
      var cands = []
      ;[0, 1, 2, 3].forEach(k => {
        var o = k*13
        cands.push([d.x + g + o, d.y, 'start'], [d.x - g - o, d.y, 'end'], [d.x, d.y - g - 4 - o, 'middle'], [d.x, d.y + g + 5 + o, 'middle'],
          [d.x + g, d.y - 13 - o, 'start'], [d.x + g, d.y + 13 + o, 'start'], [d.x - g, d.y - 13 - o, 'end'], [d.x - g, d.y + 13 + o, 'end'])
      })
      var best = cands.find(cd => {
        var x0 = cd[2] == 'start' ? cd[0] : cd[2] == 'end' ? cd[0] - w : cd[0] - w/2
        var b = {x0: x0 - 1, x1: x0 + w + 1, y0: cd[1] - h/2, y1: cd[1] + h/2}
        if (b.x0 < 0 || b.x1 > c.width + margin.right - 2 || b.y0 < 0 || b.y1 > c.height) return false
        return !boxes.some(o => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
      }) || cands[0]
      var x0 = best[2] == 'start' ? best[0] : best[2] == 'end' ? best[0] - w : best[0] - w/2
      boxes.push({x0: x0 - 1, x1: x0 + w + 1, y0: best[1] - h/2, y1: best[1] + h/2})
      d.label = {t: t, x: best[0], y: best[1], anchor: best[2], far: Math.hypot(best[0] - d.x, best[1] - d.y) > g + 10}
    })
    tmp.remove()
    var lg = c.svg.appendMany('g', lab)
    lg.filter(d => d.label.far).append('path')
      .at({d: d => 'M' + d.x + ',' + d.y + 'L' + d.label.x + ',' + d.label.y, stroke: '#444', strokeWidth: .8})
    lg.append('text').at({x: d => d.label.x, y: d => d.label.y, dy: '.33em', textAnchor: d => d.label.anchor,
      class: d => 'mr-lab ' + d.g}).text(d => d.label.t)

    var s = data.stats[state.era]
    var pc = d3.format('.0%')
    note.text('In 3+ shows: ' + pc(s.digital.rep_single_work) + ' of digital makers had a single work shown, vs ' + pc(s.furniture.rep_single_work)
      + ' of furniture designers. But ' + pc(s.digital.rep_held1) + ' of those digital makers have only one work at MoMA; where MoMA holds 2+, it is '
      + pc(s.digital.rep_single_work_held2) + ' (n=' + s.digital.rep_held2 + ') vs ' + pc(s.furniture.rep_single_work_held2) + ' (n=' + s.furniture.rep_held2 + '). Antonelli curated ' + pc(s.digital.pa_share) + ' of the digital makers\u2019 shows (' + pc(s.furniture.pa_share) + ' furniture).')
  }

  function showTip(d){
    var html = '<b>' + d.name + '</b><div class="mr-tip-sub">' + (d.g == 'digital' ? 'data vis / digital' : 'furniture & product') + '</div>'
      + '<div>' + d.shows + ' shows · ' + d.works + ' different work' + (d.works == 1 ? '' : 's') + ' shown · ' + d.held + ' in A&D collection</div>'
      + '<div>' + d.pa + ' of the ' + d.shows + ' shows curated by Antonelli</div>'
      + '<div class="mr-tip-sub">most shown: ' + d.top + ' (' + d.topn + ' shows)</div>'
    tooltip.html(html).classed('tooltip-hidden', false); moveTip()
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
