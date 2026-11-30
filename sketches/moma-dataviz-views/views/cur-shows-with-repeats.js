// cur-shows-with-repeats: per curator (5+ scored shows), three ranked dot strips:
// share of their shows with a collection work they showed before, median share of a show's
// collection works that are their own repeats, share of shows with a work anyone showed before.
// Toggle: every listed curator vs lead curator only. Data: data/cur-shows-with-repeats.json
// (data/build_cur-shows-with-repeats.py).
window.views = window.views || {}
window.views['cur-shows-with-repeats'] = function(sel){
  var ANCHOR = /Antonelli|Drexler|Kinchin|Szarkowski|Lieberman|Barr|Temkin/
  var NAVY = '#1d3557'
  var root = sel.append('div').attr('class', 'csr')
  root.append('h3').text('How much of each curator’s show is their own re-show')
  var tg = root.append('div.csr-toggle')
  var chart = root.append('div.csr-chart')
  root.append('div.csr-note').text('Shows with 5+ listed collection works; collection rehangs and acquisition roundups left out. “Their own” = shown in an earlier show they co-curated (led, in the lead-only view).')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var pct = v => Math.round(v*100) + '%'
  var state = {lead: false}, all, lastWidth = 0

  tg.appendMany('button', [[false, 'Every listed curator'], [true, 'Lead curator only']]).text(d => d[1])
    .classed('on', d => d[0] == state.lead)
    .on('click', d => { state.lead = d[0]; tg.selectAll('button').classed('on', e => e[0] == state.lead); lastWidth = 0; render() })

  fetch('data/cur-shows-with-repeats.json').then(r => r.json()).then(d => {
    all = d
    render()
    d3.select(window).on('resize.csr', render)
  })

  function render(){
    if (!all) return
    var width = Math.min(900, chart.node().getBoundingClientRect().width || 900)
    if (width == lastWidth) return
    lastWidth = width
    chart.html('')
    var rows = all.filter(d => d.lead == state.lead)
      .sort((a, b) => b.own - a.own || b.ownShare - a.ownShare || b.shows - a.shows)
    var mobile = width < 600
    var ROW = mobile ? 14 : 15, labelW = mobile ? 92 : 150, GAP = mobile ? 10 : 26

    var c = d3.conventions({
      sel: chart, totalWidth: width, height: rows.length*ROW,
      margin: {top: mobile ? 50 : 40, right: mobile ? 6 : 12, bottom: 44, left: labelW}
    })
    var pw = (c.width - 2*GAP)/3
    var x = d3.scaleLinear().domain([0, 1]).range([0, pw])
    var ticks = mobile ? [0, .5, 1] : [0, .25, .5, .75, 1]
    var panels = [
      ['own', mobile ? ['shows with', 'a work they', 'showed before'] : ['shows with a work', 'they showed before']],
      ['ownShare', mobile ? ['median show:', 'share that’s', 'their re-show'] : ['median show: share of works', 'that are their own re-shows']],
      ['any', mobile ? ['shows with', 'a work anyone', 'showed before'] : ['shows with a work', 'anyone showed before']],
    ]
    var isA = d => d.name == 'Paola Antonelli'
    panels.forEach((p, i) => {
      var g = c.svg.append('g').translate([i*(pw + GAP), 0])
      g.append('rect').at({width: pw, height: c.height, fill: '#EAECED'})
      g.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
      g.appendMany('text.csr-tick', ticks)
        .at({x: x, y: c.height + 14, textAnchor: (d, j) => j == 0 ? 'start' : j == ticks.length - 1 ? 'end' : 'middle'})
        .text(d => mobile && d < 1 ? Math.round(d*100) : pct(d))
      g.appendMany('text.csr-panel', p[1])
        .at({x: 0, y: (d, j) => -8 - (p[1].length - 1 - j)*13}).text(d => d)
      var med = d3.median(rows, d => d[p[0]])
      g.append('path').at({d: 'M' + x(med) + ',0V' + c.height + 'M' + x(med) + ',' + (c.height + 19) + 'v5', stroke: '#555', strokeWidth: 1, strokeDasharray: '3 3'})
      g.append('text.csr-med').at({x: x(med) + (med > .7 ? -3 : 3), y: c.height + 32, textAnchor: med > .7 ? 'end' : 'start'})
        .text((mobile ? 'med. ' : 'median ') + pct(med))

      var row = g.appendMany('g', rows).translate((d, j) => [0, j*ROW + ROW/2])
      row.append('path').at({d: d => 'M0,0H' + x(d[p[0]]), stroke: d => isA(d) ? NAVY : '#999', strokeWidth: 1, opacity: d => isA(d) ? .8 : .4})
      row.append('circle').at({
        cx: d => x(d[p[0]]), r: d => isA(d) ? 4.5 : ANCHOR.test(d.name) ? 3.5 : 3,
        fill: d => isA(d) ? NAVY : ANCHOR.test(d.name) ? '#555' : '#aaa', stroke: '#fff', strokeWidth: .7
      })
      if (p[0] == 'ownShare'){
        var a = rows.find(isA)
        if (a) g.append('text.csr-val').at({x: x(a.ownShare) + 7, y: rows.indexOf(a)*ROW + ROW/2, dy: '.33em'}).text(pct(a.ownShare))
      }
    })

    var label = c.svg.appendMany('text.csr-label', rows)
      .at({x: -6, y: (d, j) => j*ROW + ROW/2, dy: '.33em', textAnchor: 'end'})
      .classed('anchor', d => ANCHOR.test(d.name)).classed('a', isA)
      .text(d => d.name.replace(', Jr.', ''))
    var maxW = labelW - 10
    label.each(function(){
      var str = this.textContent
      while (this.getComputedTextLength() > maxW && str.length > 4){
        str = str.slice(0, -1).trim()
        this.textContent = str + '…'
      }
    })

    c.svg.appendMany('rect.csr-hit', rows)
      .at({x: -labelW, y: (d, j) => j*ROW, width: labelW + c.width, height: ROW})
      .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
  }

  function showTip(d){
    var top = d.s.filter(s => s[2]).sort((a, b) => b[2]/b[1] - a[2]/a[1]).slice(0, 3)
    var html = '<b>' + d.name + '</b>'
      + '<div class="csr-tip-sub">' + (d.dept || '') + ' · ' + d.shows + ' scored shows, ' + d.years.join('–') + '</div>'
      + '<div>' + pct(d.own) + ' of shows had a work they showed before (' + pct(d.ownLater) + ' after their first)</div>'
      + '<div>median show: ' + pct(d.ownShare) + ' own re-shows, ' + pct(d.anyShare) + ' re-shows by anyone</div>'
      + '<div>' + pct(d.any) + ' of shows had a work anyone showed before</div>'
      + top.map(s => '<div class="csr-tip-ex">' + s[4] + ' (' + s[0] + '): ' + s[2] + ' of ' + s[1] + '</div>').join('')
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
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
