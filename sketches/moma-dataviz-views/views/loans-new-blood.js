// loans-new-blood: where each show's works came from. Top: data-vis shows since 1990, each work a loan,
// a collection debut (newly acquired or older stock) or re-shown from an earlier non-gallery MoMA show.
// Bottom: every A&D show with 10+ collection works, share of those already shown before; Antonelli in navy.
// Data: data/loans-new-blood.json from data/build_loans-new-blood.py.
window.views = window.views || {}
window.views['loans-new-blood'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#8a8a8a'
  var CATS = [
    {k: 'loan', label: 'loan', color: '#dcdcdc'},
    {k: 'loan_later', label: 'loan, acquired later', color: '#ababab'},
    {k: 'debut_new', label: 'debut, acquired ≤2 yrs before', color: '#a9bdd8'},
    {k: 'debut_old', label: 'debut, older holding', color: '#6682a8'},
    {k: 'reshown', label: 'shown at MoMA before', color: NAVY},
  ]
  var pct = d => Math.round(d*100) + '%'
  var root = sel.append('div.lnb')
  root.append('h3').text('New blood per data-vis show: loans, debuts, re-shown')
  var key = root.append('div.lnb-key')
  CATS.forEach(c => {
    var s = key.append('span')
    s.append('i').st({background: c.color})
    s.append('span').text(c.label)
  })
  key.append('span').html('<b>bold</b>&nbsp;= Antonelli show')
  var barDiv = root.append('div.lnb-chart')
  root.append('div.lnb-note').text('° loans not on the list I have, so the bar covers MoMA-owned works only')
  root.append('div.lnb-sub').text('All A&D shows: share of their collection works already shown at MoMA')
  var dotDiv = root.append('div.lnb-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/loans-new-blood.json').then(r => r.json()).then(data => {
    data.shows.forEach(s => {
      s.c = Object.assign({}, s.counts)
      s.c.reshown = (s.c.reshown || 0) + (s.c.reshown_loan || 0)
      var x = 0
      s.segs = CATS.map(c => { var v = (s.c[c.k] || 0)/s.n, o = {cat: c, x0: x, v: v, s: s}; x += v; return o }).filter(d => d.v > 0)
    })
    var lastWidth = 0
    function render(){
      var width = Math.min(1000, barDiv.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      var mobile = width < 600
      drawBars(data.shows, width, mobile)
      drawDots(data, width, mobile)
    }
    render()
    d3.select(window).on('resize.lnb', render)
  })

  function drawBars(shows, width, mobile){
    barDiv.html('')
    var LW = mobile ? 0 : 300, ROW = mobile ? 34 : 20, BAR = 14
    var margin = {top: 4, right: mobile ? 34 : 40, bottom: 34, left: LW}
    var c = d3.conventions({sel: barDiv, totalWidth: width, height: shows.length*ROW, margin: margin})
    var x = d3.scaleLinear().range([0, c.width])
    var ticks = [0, .25, .5, .75, 1]
    c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#e6e6e6'})
    c.svg.appendMany('text.lnb-tick', ticks).at({x: x, y: c.height + 14, textAnchor: (d, i) => i == 0 ? 'start' : i == 4 ? 'end' : 'middle'}).text(pct)
    c.svg.append('text.lnb-axis').at({x: c.width, y: c.height + 30, textAnchor: 'end'}).text('share of the show’s works')

    var row = c.svg.appendMany('g.lnb-row', shows).translate((d, i) => [0, i*ROW + (mobile ? 16 : 3)])
    row.append('rect').at({x: -LW, y: mobile ? -16 : -3, width: c.width + LW + margin.right, height: ROW, fill: 'rgba(0,0,0,0)'})
    row.append('text').at({x: mobile ? 0 : -8, y: mobile ? -4 : BAR/2, dy: mobile ? 0 : '.33em', textAnchor: mobile ? 'start' : 'end',
      class: d => 'lnb-label' + (d.antonelli ? ' her' : '')})
      .text(d => {
        var t = d.title.replace(/:.*$/, '').replace(/ \(MoMA2000.*$/, '')
        var max = mobile ? 44 : 38
        if (t.length > max) t = t.slice(0, max - 1).trim() + '…'
        return d.year + ' ' + t + (d.loans_listed ? '' : '°')
      })
    row.appendMany('rect', d => d.segs).at({x: d => x(d.x0), width: d => Math.max(0, x(d.v) - (d.x0 + d.v < .999 ? 1 : 0)), height: BAR, fill: d => d.cat.color})
    row.append('text.lnb-n').at({x: c.width + 6, y: BAR/2, dy: '.33em'}).text(d => d.n)
    row.on('mouseover', showBar).on('mousemove', moveTip).on('mouseout', function(){ d3.select(this).classed('active', false); hideTip() })
  }

  function showBar(d){
    d3.select(this).classed('active', true)
    var dv = d.dv || {}, dvn = d3.sum(d3.values(dv)), dvNew = (dv.loan || 0) + (dv.loan_later || 0) + (dv.debut_new || 0) + (dv.debut_old || 0)
    var html = '<b>' + d.title + '</b> (' + d.year + ')<div class="lnb-tip-sub">' + d.curators + '</div>'
      + '<div class="lnb-tip-sub">' + d.n + ' works · list: ' + d.source + '</div>'
      + CATS.map(c => d.c[c.k] ? '<div class="lnb-tip-row"><i style="background:' + c.color + '"></i>' + c.label + ': ' + d.c[c.k] + ' (' + pct(d.c[c.k]/d.n) + ')'
        + (c.k == 'reshown' && d.counts.reshown_loan ? ', ' + d.counts.reshown_loan + ' of them lent again' : '') + '</div>' : '').join('')
      + (dvn ? '<div class="lnb-tip-sub">data-vis works: ' + dvn + ', ' + dvNew + ' new to MoMA shows</div>' : '')
    var ex = (d.examples.reshown || []).concat(d.examples.reshown_loan || []).slice(0, 4)
    if (ex.length) html += ex.map(e => '<div class="lnb-tip-ex">' + e[0] + (e[2] ? ' <span>← ' + e[2].join('; ') + '</span>' : '') + '</div>').join('')
    tooltip.html(html).classed('tooltip-hidden', false); moveTip()
  }

  function drawDots(data, width, mobile){
    dotDiv.html('')
    var margin = {top: 10, right: mobile ? 8 : 16, bottom: 34, left: mobile ? 34 : 40}
    var c = d3.conventions({sel: dotDiv, totalWidth: width, height: mobile ? 260 : 320, margin: margin})
    var x = d3.scaleLinear().domain([1929, 2027]).range([0, c.width])
    var y = d3.scaleLinear().domain([0, 1]).range([c.height, 0])
    var r = d3.scaleSqrt().domain([10, 300]).range(mobile ? [2, 7] : [2.5, 9]).clamp(true)
    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    var xt = mobile ? [1940, 1970, 2000, 2020] : d3.range(1930, 2030, 10)
    c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
    c.svg.appendMany('path', [.25, .5, .75]).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
    c.svg.appendMany('text.lnb-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
    c.svg.appendMany('text.lnb-tick', [0, .25, .5, .75, 1]).at({x: -6, y: y, dy: '.33em', textAnchor: 'end'}).text(pct)
    c.svg.append('text.lnb-axis').at({x: c.width, y: c.height + 30, textAnchor: 'end'}).text('show opening year · dot size = collection works')

    // pooled share per era, Antonelli vs other A&D curators
    var eras = d3.entries(data.summary).filter(d => /^\d{4}-\d{4}$/.test(d.key))
    var lines = []
    eras.forEach(e => {
      var a = +e.key.slice(0, 4), b = +e.key.slice(5)
      ;['others', 'antonelli'].forEach(w => { if (e.value[w].shows >= 3) lines.push({a: Math.max(a, 1929), b: b + 1, v: e.value[w].pooled, who: w}) })
    })
    c.svg.appendMany('path', lines).at({d: d => 'M' + x(d.a) + ',' + y(d.v) + 'H' + x(d.b), stroke: d => d.who == 'antonelli' ? NAVY : '#666',
      strokeWidth: 2, strokeDasharray: d => d.who == 'antonelli' ? null : '4 3'})

    var dots = data.ad.slice().sort((a, b) => a.antonelli - b.antonelli || b.n - a.n)
    c.svg.appendMany('circle', dots).at({cx: d => x(d.year + (+d.start.slice(5, 7) - 1)/12), cy: d => y(d.reshown/d.n), r: d => r(d.n),
      fill: d => d.antonelli ? NAVY : GRAY, fillOpacity: d => d.antonelli ? .9 : .45, stroke: '#fff', strokeWidth: .7})
      .on('mouseover', showDot).on('mousemove', moveTip).on('mouseout', hideTip)

    var LAB = [['58', 'Elastic Mind', 'end', -7, 2], mobile ? ['1071', 'Talk to Me', 'end', -4, -13] : ['1071', 'Talk to Me', 'start', 7, 0],
      ['1036', 'Action!', 'end', -6, -6], ['5926', 'Full Disclosure', 'end', -8, 13]]
    var lab = LAB.map(l => { var d = data.ad.find(e => e.id == l[0]); return d && {d: d, t: l[1], anchor: l[2], dx: l[3], dy: l[4]} }).filter(d => d)
    c.svg.appendMany('text.lnb-dotlabel.lnb-halo', lab).at({x: l => x(l.d.year + (+l.d.start.slice(5, 7) - 1)/12) + l.dx, y: l => y(l.d.reshown/l.d.n) + l.dy,
      dy: '.33em', textAnchor: l => l.anchor}).text(l => l.t)

    var s = data.summary.all
    c.svg.append('text.lnb-legend.lnb-halo').at({x: 6, y: 14}).html('<tspan fill="' + NAVY + '" font-weight="700">— Antonelli</tspan> ' + pct(s.antonelli.pooled)
      + ' re-shown, <tspan fill="#555" font-weight="700">- - other A&D</tspan> ' + pct(s.others.pooled) + ' (pooled per era)')
  }

  function showDot(d){
    var html = '<b>' + d.title + '</b> (' + d.year + ')<div class="lnb-tip-sub">' + d.curators + '</div>'
      + d.reshown + ' of ' + d.n + ' collection works (' + pct(d.reshown/d.n) + ') were in an earlier MoMA show'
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
