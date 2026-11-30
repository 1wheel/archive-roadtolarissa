// pool-exhaustion: per kind, how many works MoMA owned each year (top line) vs how many of those were in
// a MoMA show that year or in the trailing 5 years (bottom line, shaded). Shared log y, so the gap
// between the lines is the share on view. Data: data/pool-exhaustion.json from data/build_pool-exhaustion.py.
window.views = window.views || {}
window.views['pool-exhaustion'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#6f6f6f'
  var NAMES = {digital: 'data vis, games, UI', furniture: 'furniture & products', posters: 'posters & graphics', photography: 'photography', ps: 'painting & sculpture'}
  var SHORT = {digital: 'digital', furniture: 'furniture', posters: 'posters', photography: 'photos', ps: 'painting'}
  var root = sel.append('div').attr('class', 'pool')
  root.append('h3').text('How much of what MoMA owns gets shown')
  var ctl = root.append('div.pool-ctl')
  var state = {win: 'shown5', cg: false}
  var wins = [{key: 'shown5', label: 'shown in trailing 5 yrs'}, {key: 'shown1', label: 'shown that year'}]
  var t1 = ctl.append('div.pool-toggle')
  t1.appendMany('button', wins).text(d => d.label).on('click', d => { state.win = d.key; update() })
  var t2 = ctl.append('div.pool-toggle')
  t2.appendMany('button', [{key: false, label: 'shows only'}, {key: true, label: '+ collection galleries'}])
    .text(d => d.label).on('click', d => { state.cg = d.key; update() })
  var chart = root.append('div.pool-chart')
  root.append('div.pool-note').text('Kinds with fewer than 5 works owned are skipped; multi-part objects counted once; collection-gallery rehangs are thinly recorded before 2019.')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var fmt = d3.format(','), pct = v => d3.format(v < .01 ? '.1%' : '.0%')(v)

  var data, lastWidth = 0
  fetch('data/pool-exhaustion.json').then(r => r.json()).then(d => { data = d; update() })
  d3.select(window).on('resize.pool', () => { if (data) render() })

  function update(){
    t1.selectAll('button').classed('on', d => d.key == state.win)
    t2.selectAll('button').classed('on', d => d.key == state.cg)
    lastWidth = 0; render()
  }

  function render(){
    var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
    if (width == lastWidth) return
    lastWidth = width
    chart.html('')
    var X0 = 1980, X1 = data.y1, S = state.cg ? data.all : data.ex
    var years = d3.range(data.y0, data.y1 + 1)
    var series = data.kinds.map(k => ({k: k, pts: years.map((yr, i) => ({yr: yr, own: S[k].owned[i], shown: S[k][state.win][i]}))
      .filter(p => p.yr >= X0 && p.own >= 5).map(p => (p.v = p.shown/p.own, p))}))
    var c = d3.conventions({sel: chart.append('div'), totalWidth: width, height: width < 560 ? 260 : 340, margin: {top: 24, right: width < 560 ? 118 : 230, bottom: 24, left: 40}})
    var x = d3.scaleLinear().domain([X0, X1]).range([0, c.width])
    var ymax = state.win == 'shown5' ? 1 : .6
    var y = d3.scaleLinear().domain([0, ymax]).range([c.height, 0]).clamp(true)
    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    var yt = d3.range(0, ymax + .001, .2), xt = width < 560 ? [1990, 2010] : [1980, 1990, 2000, 2010, 2020]
    c.svg.appendMany('path', yt).at({d: v => 'M0,' + y(v) + 'H' + c.width, stroke: '#fff'})
    c.svg.appendMany('path', xt).at({d: v => 'M' + x(v) + ',0V' + c.height, stroke: '#fff'})
    c.svg.appendMany('text.pool-tick', xt).at({x: x, y: c.height + 16, textAnchor: 'middle'}).text(v => v)
    c.svg.appendMany('text.pool-tick', yt).at({x: -6, y: y, dy: '.33em', textAnchor: 'end'}).text(d3.format('.0%'))
    var line = d3.line().x(p => x(p.yr)).y(p => y(p.v)).curve(d3.curveStepAfter)
    var col = k => k == 'digital' ? NAVY : GRAY
    series.sort((a, b) => (a.k == 'digital') - (b.k == 'digital'))
    c.svg.appendMany('path', series).at({d: s => line(s.pts), fill: 'none', stroke: s => col(s.k), strokeWidth: s => s.k == 'digital' ? 2.5 : 1.3, opacity: s => s.k == 'digital' ? 1 : .8})
    var labs = series.map(s => { var p = s.pts[s.pts.length - 1]; return {k: s.k, v: p.v, own: p.own, ly: y(p.v)} }).sort((a, b) => a.ly - b.ly)
    labs.forEach((l, i) => { if (i && l.ly < labs[i-1].ly + 13) l.ly = labs[i-1].ly + 13 })
    c.svg.appendMany('text.pool-lab', labs).at({x: c.width + 6, y: l => l.ly, dy: '.33em'}).st({fill: l => col(l.k), fontWeight: l => l.k == 'digital' ? 700 : 400})
      .text(l => pct(l.v) + ' ' + (width < 560 ? SHORT[l.k] : NAMES[l.k] + ' (' + fmt(l.own) + ' owned)'))
    c.svg.append('text.pool-tick').at({x: -40, y: -12}).text('share of owned works on view')

    var hover = c.svg.append('path').at({stroke: '#000', strokeWidth: 1, opacity: 0})
    c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(){
        var yr = Math.max(X0, Math.min(X1, Math.floor(x.invert(d3.mouse(this)[0]))))
        hover.at({d: 'M' + x(yr) + ',0V' + c.height, opacity: .4})
        tooltip.html('<b>' + yr + '</b> ' + (state.win == 'shown5' ? 'in a show ' + (yr - 4) + '–' + yr : 'in a show that year') + series.slice().reverse().map(s => {
          var p = s.pts.find(p => p.yr == yr); return p ? '<div>' + NAMES[s.k] + ': ' + pct(p.v) + ' (' + fmt(p.shown) + ' of ' + fmt(p.own) + ')</div>' : '' }).join(''))
          .classed('tooltip-hidden', false)
        moveTip()
      })
      .on('mouseout', () => { hover.at({opacity: 0}); tooltip.classed('tooltip-hidden', true) })
  }

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
}
