// debuts-per-year: per curator (5+ shows with work lists over a 5+ year span), collection works making
// their MoMA debut in the curator's shows per active year, and the part acquired within 2 years before
// the show. Below: debuts/yr against self-loop share (re-shows whose previous showing was the curator's own).
// Data: data/debuts-per-year.json from data/build_debuts-per-year.py.
window.views = window.views || {}
window.views['debuts-per-year'] = function(sel){
  var NAVY = '#1d3557', NAVY_L = '#a9b8cc', GRAY = '#c4c8cd', GRAY_D = '#6f747a'
  var isA = d => d.name == 'Paola Antonelli'

  var root = sel.append('div').attr('class', 'dpy')
  root.append('h3').text('New works per year, by curator')
  var toggle = root.append('div.dpy-toggle')
  var bars = root.append('div.dpy-bars')
  root.append('div.dpy-sub').text('New works per year vs. re-shows last seen in their own show')
  var scatter = root.append('div.dpy-scatter')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  var sorts = [{key: 'perYr', label: 'sort by all new works'}, {key: 'freshYr', label: 'by newly acquired'}]
  var state = {sort: 'perYr'}

  fetch('data/debuts-per-year.json').then(r => r.json()).then(data => {
    var curators = data.curators
    toggle.appendMany('button', sorts).text(d => d.label)
      .on('click', d => { state.sort = d.key; lastWidth = 0; render() })

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, bars.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      toggle.selectAll('button').classed('on', d => d.key == state.sort)
      drawBars(width)
      drawScatter(width)
    }

    function drawBars(width){
      bars.html('')
      var mobile = width < 600
      var ROW = mobile ? 13 : 14, labelW = mobile ? 112 : 190
      var rows = curators.slice().sort((a, b) => b[state.sort] - a[state.sort] || b.perYr - a.perYr)
      var c = d3.conventions({
        sel: bars, totalWidth: width, height: rows.length*ROW,
        margin: {top: 34, right: mobile ? 26 : 40, bottom: 32, left: labelW}
      })
      var x = d3.scaleLinear().domain([0, d3.max(rows, d => d.perYr)]).range([0, c.width]).nice()
      var y = d3.scaleBand().domain(rows.map(d => d.name)).range([0, c.height]).paddingInner(.22)
      var ticks = x.ticks(mobile ? 4 : 7)

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
      c.svg.appendMany('text.dpy-tick', ticks).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.append('text.dpy-axis').at({x: c.width/2, y: c.height + 29, textAnchor: 'middle'})
        .text('collection works debuting per year active')

      // key above the panel
      var key = c.svg.append('g').translate([0, -22])
      ;[[GRAY, 'all new works'], [GRAY_D, mobile ? 'acquired ≤2 yrs before' : 'acquired ≤2 yrs before the show']].forEach((k, i) => {
        var g = key.append('g').translate([i ? (mobile ? 92 : 104) : 0, 0])
        g.append('rect').at({width: 10, height: 10, fill: k[0]})
        g.append('text.dpy-key').at({x: 14, y: 9}).text(k[1])
      })

      var row = c.svg.appendMany('g.dpy-row', rows).translate(d => [0, y(d.name)])
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
      row.append('rect.dpy-hit').at({x: -labelW, y: -1, width: labelW + c.width + 40, height: y.bandwidth() + 2})
      row.append('rect').at({width: d => x(d.perYr), height: y.bandwidth(), fill: d => isA(d) ? NAVY_L : GRAY})
      row.append('rect').at({width: d => x(d.freshYr), height: y.bandwidth(), fill: d => isA(d) ? NAVY : GRAY_D})
      row.append('text.dpy-val').at({x: d => x(d.perYr) + 3, y: y.bandwidth()/2, dy: '.33em'})
        .text(d => Math.round(d.perYr)).classed('a', isA)
      var label = row.append('text.dpy-label').at({x: -6, y: y.bandwidth()/2, dy: '.33em', textAnchor: 'end'}).classed('a', isA)
      label.append('tspan').text(d => mobile ? shortName(d.name) : d.name)
      if (!mobile) label.append('tspan.dpy-years').text(d => ' ' + d.y0 + '–' + String(d.y1).slice(2))
    }

    function drawScatter(width){
      scatter.html('')
      var mobile = width < 600
      var pts = curators.filter(d => d.reruns >= 20)
      var c = d3.conventions({
        sel: scatter, totalWidth: width, height: mobile ? 300 : 380,
        margin: {top: 22, right: mobile ? 10 : 24, bottom: 36, left: 40}
      })
      var x = d3.scaleLinear().domain([0, d3.max(pts, d => d.perYr)]).range([0, c.width]).nice()
      var yS = d3.scaleLinear().domain([0, .88]).range([c.height, 0])
      var r = d3.scaleSqrt().domain([0, d3.max(pts, d => d.reruns)]).range([0, mobile ? 9 : 12])

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      var xt = x.ticks(mobile ? 4 : 7), yt = [0, .2, .4, .6, .8]
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + yS(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('text.dpy-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.appendMany('text.dpy-tick', yt).at({x: -5, y: yS, dy: '.33em', textAnchor: 'end'}).text(d => d*100 + '%')
      c.svg.append('text.dpy-axis').at({x: c.width/2, y: c.height + 30, textAnchor: 'middle'})
        .text('collection works debuting per year active')
      c.svg.append('text.dpy-axis').at({x: 0, y: -8})
        .text(mobile ? 're-shows last seen in own show' : 're-shows whose previous showing was the curator\'s own')

      pts.sort((a, b) => b.reruns - a.reruns)
      var dot = c.svg.appendMany('circle.dpy-dot', pts.filter(d => !isA(d)).concat(pts.filter(isA)))
        .at({cx: d => x(d.perYr), cy: d => yS(d.self), r: d => r(d.reruns),
          fill: d => isA(d) ? NAVY : 'rgba(110,116,122,.35)', stroke: d => isA(d) ? NAVY : '#6f747a', strokeWidth: 1})
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

      // [name, dx, dy, anchor]
      var lab = mobile
        ? [['Paola Antonelli', 0, -14, 'middle'], ['Edward Steichen', -8, 3, 'end'], ['Alfred H. Barr, Jr.', 6, -8, 'start'],
           ['William S. Lieberman', 0, -14, 'middle'], ['Juliet Kinchin', 0, -13, 'end']]
        : [['Paola Antonelli', 0, -16, 'middle'], ['Edward Steichen', -10, 4, 'end'], ['Alfred H. Barr, Jr.', -10, -6, 'end'],
           ['William S. Lieberman', 0, -17, 'middle'], ['John Szarkowski', 10, -8, 'start'], ['Juliet Kinchin', 0, -14, 'middle'],
           ['Quentin Bajac', 0, -10, 'end'], ['William S. Rubin', 0, -16, 'middle'], ['Riva Castleman', 10, 4, 'start']]
      var byName = {}; pts.forEach(d => byName[d.name] = d)
      c.svg.appendMany('text.dpy-note', lab.filter(l => byName[l[0]]))
        .at({x: l => x(byName[l[0]].perYr) + l[1], y: l => yS(byName[l[0]].self) + l[2], textAnchor: l => l[3], dy: '.33em'})
        .classed('a', l => l[0] == 'Paola Antonelli')
        .text(l => mobile ? shortName(l[0]) : l[0])
    }

    render()
    d3.select(window).on('resize.dpy', render)
  })

  function shortName(n){
    var p = n.replace(/, Jr\.$/, '').split(' ')
    return p[0][0] + '. ' + p[p.length - 1]
  }
  function pct(v){ return v == null ? '–' : Math.round(v*100) + '%' }
  function showTip(d){
    d3.select(this).classed('active', true)
    tooltip.html('<b>' + d.name + '</b> ' + d.y0 + '–' + d.y1
      + '<div>' + d.shows + ' shows · ' + d.debuts + ' new works (' + d.perYr.toFixed(1) + '/yr)</div>'
      + '<div>' + d.fresh + ' acquired ≤2 yrs before (' + d.freshYr.toFixed(1) + '/yr)</div>'
      + '<div>' + pct(d.self) + ' of ' + (d.reruns || 0) + ' re-shows last seen in own show</div>')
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
