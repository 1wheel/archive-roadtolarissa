// pool-exhaustion: per kind, how many works MoMA owned each year (top line) vs how many of those were in
// a MoMA show that year or in the trailing 5 years (bottom line, shaded). Shared log y, so the gap
// between the lines is the share on view. Data: data/pool-exhaustion.json from data/build_pool-exhaustion.py.
window.views = window.views || {}
window.views['pool-exhaustion'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#6f6f6f'
  var NAMES = {digital: 'data vis, games, UI', furniture: 'furniture & products', posters: 'posters & graphics', photography: 'photography', ps: 'painting & sculpture'}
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
  root.append('div.pool-note').text('Works by acquisition year, multi-part objects counted once; collection-gallery rehangs are thinly recorded before 2019.')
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
    var cols = width >= 900 ? 5 : width >= 560 ? 3 : 2
    var gap = cols == 2 ? 14 : 18
    var pw = Math.floor((width - gap*(cols - 1))/cols)
    var X0 = 1980, X1 = data.y1
    var S = state.cg ? data.all : data.ex
    var years = d3.range(data.y0, data.y1 + 1)

    var panel = chart.appendMany('div.pool-panel', data.kinds).st({width: pw})
    panel.each(function(k, pi){
      var sel = d3.select(this), s = S[k], color = k == 'digital' ? NAVY : GRAY
      var last = years.length - 1, own = s.owned[last], shown = s[state.win][last]
      var head = sel.append('div.pool-head')
      head.append('div.pool-kind').st({color: color}).text(NAMES[k])
      head.append('div.pool-share').st({color: color}).html('<b>' + pct(shown/own) + '</b> of ' + fmt(own) + ' on view')

      var c = d3.conventions({sel: sel.append('div'), totalWidth: pw, height: cols == 2 ? 150 : 170, margin: {top: 6, right: 6, bottom: 22, left: 30}})
      c.svg.classed('pool-svg', true)
      var x = d3.scaleLinear().domain([X0, X1]).range([0, c.width])
      var y = d3.scaleLog().domain([1, 30000]).range([c.height, 0]).clamp(true)
      var yt = [1, 10, 100, 1000, 10000]
      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', yt).at({d: v => 'M0,' + y(v) + 'H' + c.width, stroke: '#fff'})
      var xt = cols == 2 ? [1990, 2010] : [1990, 2000, 2010, 2020]
      c.svg.appendMany('path', xt).at({d: v => 'M' + x(v) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.pool-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(v => v)
      c.svg.appendMany('text.pool-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(v => v >= 1000 ? v/1000 + 'k' : v)

      var pts = years.map((yr, i) => ({yr: yr, own: s.owned[i], shown: s[state.win][i]})).filter(p => p.yr >= X0)
      var area = d3.area().x(p => x(p.yr)).y0(c.height).y1(p => y(Math.max(1, p.shown))).curve(d3.curveStepAfter)
      var line = key => d3.line().x(p => x(p.yr)).y(p => y(Math.max(1, p[key]))).curve(d3.curveStepAfter)
      c.svg.append('path').at({d: area(pts), fill: color, opacity: .22})
      c.svg.append('path').at({d: line('shown')(pts), fill: 'none', stroke: color, strokeWidth: 1.5})
      c.svg.append('path').at({d: line('own')(pts), fill: 'none', stroke: color, strokeWidth: 2.5})
      if (pi == 1){
        var p = pts.find(p => p.yr == 1983)
        c.svg.append('text.pool-lab').at({x: x(1982), y: y(p.own) - 6}).st({fill: color}).text('owned')
        var q = pts.find(p => p.yr == 2006)
        c.svg.append('text.pool-lab').at({x: x(2006) + 3, y: y(q.shown) + 14}).st({fill: color}).text('shown')
      }

      var hover = c.svg.append('path').at({stroke: '#000', strokeWidth: 1, opacity: 0})
      c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var yr = Math.max(X0, Math.min(X1, Math.floor(x.invert(d3.mouse(this)[0]))))
          var p = pts.find(p => p.yr == yr)
          hover.at({d: 'M' + x(yr) + ',0V' + c.height, opacity: .4})
          var sm = data.summary[k]
          tooltip.html('<b>' + NAMES[k] + ', ' + yr + '</b><div>owned ' + fmt(p.own) + '</div><div>' + (state.win == 'shown5' ? 'in a show ' + (yr - 4) + '–' + yr : 'in a show that year') + ': ' + fmt(p.shown) + ' (' + pct(p.shown/Math.max(1, p.own)) + ')</div>'
            + '<div class="pool-tip-sub">2008–25: ' + fmt(sm.shown_2008_2025) + ' of the ' + fmt(sm.pool2020) + ' owned by 2020 were shown, ' + sm.slots_per_shown + ' shows each (' + sm.random_slots_per_shown + ' if picked at random)</div>')
            .classed('tooltip-hidden', false)
          moveTip()
        })
        .on('mouseout', () => { hover.at({opacity: 0}); tooltip.classed('tooltip-hidden', true) })
    })
  }

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
}
