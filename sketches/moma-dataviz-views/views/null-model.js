// null-model: how many A&D works MoMA put in 4+ shows within 10 years (1995-2026, no collection rehangs),
// vs 1,000 random redraws that keep each show's year and kind mix and refill it from A&D works owned then.
// Gray bars = distribution of the random counts, dot = MoMA. Data: data/null-model.json from data/build_null-model.py.
window.views = window.views || {}
window.views['null-model'] = function(sel){
  var NAVY = '#1d3557'
  var root = sel.append('div').attr('class', 'nullm')
  root.append('h3').text('Re-shown works: MoMA vs random picks from the collection')
  var t1 = root.append('div.nullm-toggle'), t2 = root.append('div.nullm-toggle')
  var chart = root.append('div')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var nulls = [{key: 'fit', label: 'calibrated pool'}, {key: 'tight', label: 'only works ever shown'}, {key: 'whole', label: 'whole A&D collection'}]
  var SHORT = {'all kinds': 'all kinds', 'data vis / information design': 'data vis', 'video games': 'video games',
    'interface & icons': 'interface & icons', 'speculative / critical design': 'speculative design',
    'graphic design, posters & typography': 'graphic design', 'product & furniture': 'product & furniture',
    'architecture': 'architecture', 'fashion & textiles': 'fashion & textiles', 'other': 'other'}
  var MOB = ['all kinds', 'data vis', 'games', 'interface', 'speculative', 'graphic', 'product', 'architecture', 'fashion', 'other']
  var ORDER = [0, 1, 2, 3, 4, 6, 7, 5, 8, 9]   // all, data vis, games, interface, speculative, product, architecture, graphic, fashion, other
  var state = {scope: 'all', null: 'fit'}

  fetch('data/null-model.json').then(r => r.json()).then(data => {
    var byKey = {}; data.scopes.forEach(s => byKey[s.key] = s)
    var narrow = window.innerWidth < 600
    t1.appendMany('button', data.scopes).text(d => narrow ? d.label.replace(' shows', '') : d.label + ' (' + d.shows + ')')
      .on('click', d => { state.scope = d.key; lastWidth = 0; render() })
    t2.appendMany('button', nulls).text(d => narrow ? d.label.replace('only works ', '').replace(' pool', '') : d.label)
      .on('click', d => { state.null = d.key; lastWidth = 0; render() })
    var lastWidth = 0
    function render(){
      t1.selectAll('button').classed('on', d => d.key == state.scope)
      t2.selectAll('button').classed('on', d => d.key == state.null)
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var sc = byKey[state.scope], nu = sc.nulls[state.null]
      var ROWH = mobile ? 30 : 32
      var margin = {top: 30, right: mobile ? 26 : 40, bottom: 52, left: mobile ? 84 : 150}
      var rows = ORDER.map(i => {
        var h = nu.h4[i], tot = d3.sum(h, e => e[1]), acc = 0, lo = null, hi = null
        h.forEach(e => { acc += e[1]; if (lo == null && acc >= tot*.025) lo = e[0]; if (hi == null && acc >= tot*.975) hi = e[0] })
        return {i: i, name: data.kinds[i], obs: sc.obs4[i], obs5: sc.obs5[i], h: h, tot: tot,
          maxn: d3.max(h, e => e[1]), mean: d3.sum(h, e => e[0]*e[1])/tot, lo: lo, hi: hi, p: nu.p4[i]}
      })
      // x domain fixed per scope across the three nulls, so switching nulls shows the shift
      var xmax = d3.max(nulls, n => d3.max(sc.nulls[n.key].h4, h => d3.max(h, e => e[0])))
      xmax = Math.max(4, xmax, d3.max(sc.obs4))
      var c = d3.conventions({sel: chart, totalWidth: width, height: rows.length*ROWH, margin: margin})
      c.svg.classed('nullm-svg', true)
      var x = d3.scaleSqrt().domain([0, xmax]).range([0, c.width])
      var ticks = (mobile ? [0, 1, 5, 20, 50, 100, 200] : [0, 1, 2, 5, 10, 20, 50, 100, 200]).filter(t => t <= xmax)
      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.nullm-tick', ticks).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.append('text.nullm-axis').at({x: c.width, y: c.height + 32, textAnchor: 'end'})
        .text(mobile ? 'works in 4+ of these shows within 10 yrs' : 'A&D works in 4+ of these shows within some 10 years (square-root scale)')
      c.svg.append('text.nullm-axis').at({x: -margin.left, y: c.height + 47})
        .text(mobile ? sc.shows + ' shows, 1995–2026; draws keep each show’s kind mix' : sc.slots.toLocaleString() + ' A&D works shown in ' + sc.shows + ' shows, 1995–2026; random draws keep each show’s year and kind mix')

      // legend
      var lg = c.svg.append('g').translate([0, -20])
      lg.append('rect').at({x: 0, y: -8, width: 3, height: 10, fill: '#8d96a0'})
      lg.append('text.nullm-axis').at({x: 7, y: 1}).text('1,000 random draws')
      lg.append('circle').at({cx: mobile ? 128 : 140, cy: -3, r: 4.5, fill: '#222'})
      lg.append('text.nullm-axis').at({x: mobile ? 136 : 148, y: 1}).text('MoMA')

      var row = c.svg.appendMany('g', rows).translate((d, i) => [0, i*ROWH])
        .on('mouseover', show).on('mousemove', moveTip).on('mouseout', hideTip)
      row.append('rect').at({x: -margin.left, width: c.width + margin.left + margin.right, height: ROWH, fill: 'rgba(0,0,0,0)'})
      row.filter((d, i) => i == 0).append('path').at({d: 'M0,' + ROWH + 'H' + c.width, stroke: '#fff', strokeWidth: 2})
      row.append('text').at({x: -8, y: ROWH/2, dy: '.33em', textAnchor: 'end',
        class: d => 'nullm-label' + (d.i == 1 ? ' dv' : '') + (d.i == 0 ? ' all' : '')}).text(d => mobile ? MOB[d.i] : SHORT[d.name] || d.name)
      var bh = ROWH - 8
      row.appendMany('rect', d => d.h.map(e => ({v: e[0], n: e[1], maxn: d.maxn})))
        .at({
          x: e => Math.max(0, x(e.v) - bw(e.v)/2), width: e => bw(e.v),
          y: e => ROWH - 3 - bh*e.n/e.maxn, height: e => bh*e.n/e.maxn, fill: '#8d96a0'
        })
      function bw(v){ return Math.max(1.5, Math.min(mobile ? 6 : 9, (x(v + .5) - x(Math.max(0, v - .5)))*.8)) }
      var navy = d => d.i == 1 || state.scope == 'antonelli'
      row.append('circle').at({cx: d => x(d.obs), cy: ROWH/2, r: 5, fill: d => navy(d) ? NAVY : '#222', stroke: '#EAECED', strokeWidth: 1.5})
      var flip = d => x(d.obs) > c.width - 24
      row.append('text').at({x: d => x(d.obs) + (flip(d) ? -9 : 9), y: ROWH/2, dy: '.33em', textAnchor: d => flip(d) ? 'end' : 'start',
        class: d => 'nullm-obs nullm-halo' + (navy(d) ? ' dv' : '')}).text(d => d.obs)
    }
    render()
    d3.select(window).on('resize.nullm', render)

    function show(d){
      var sc = byKey[state.scope]
      var html = '<b>' + d.name + '</b> · ' + sc.label
        + '<div>MoMA: <b>' + d.obs + '</b> works in 4+ shows within 10 yrs (' + d.obs5 + ' in 5+)</div>'
        + '<div>Random draws: ' + d3.format('.1f')(d.mean) + ' on average, 95% between ' + d.lo + ' and ' + d.hi + '</div>'
        + '<div class="nullm-tip-sub">' + (d.p < .001 ? 'no draw' : d3.format('.1%')(d.p) + ' of draws') + ' reached ' + d.obs + ' or more</div>'
      var top = sc.top.filter(e => d.i == 0 ? d.name : e[1] == d.name).slice(0, 12)
      if (d.i != 0 && top.length) html += top.map(e => '<div class="nullm-tip-work' + (d.i == 1 ? ' dv' : '') + '">' + e[0] + ' · ' + e[2] + ' <span>' + e[3] + '</span></div>').join('')
      tooltip.html(html).classed('tooltip-hidden', false); moveTip()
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
