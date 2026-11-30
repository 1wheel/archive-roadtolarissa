// cadence: how soon MoMA shows a work again. Top: Kaplan-Meier share of works shown again within N years of
// their MoMA debut (debuts 1994+, censored at the data's last show). Middle: every gap between returns for the
// 9 most-reshown data vis/digital works, against the middle half of all gaps for three groups. Bottom: share
// back within 5 years by curator of the debut show (A&D curators, 40+ debuts).
// Data: data/cadence.json from data/build_cadence.py.
window.views = window.views || {}
window.views['cadence'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#6f6f6f', BG = '#EAECED'
  var root = sel.append('div').attr('class', 'cadence')
  root.append('h3').text('How soon MoMA shows a work again')
  var chart = root.append('div').attr('class', 'cadence-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var pct = d3.format('.0%')

  fetch('data/cadence.json').then(r => r.json()).then(data => {
    var STY = {
      named: {color: NAVY, w: 3, short: '9 most-reshown data vis', long: 'the 9 most-reshown data vis works'},
      dv: {color: NAVY, w: 1.6, dash: '5 3', short: 'all A&D data vis', long: 'all A&D data vis'},
      ant: {color: '#5d7aa3', w: 2, tiny: 'Antonelli debut', short: 'A&D, Antonelli debut', long: 'A&D works Antonelli debuted'},
      ad: {color: GRAY, w: 2, tiny: 'other A&D', short: 'other A&D', long: 'other A&D works'},
      all: {color: '#aaa', w: 2, tiny: 'whole museum', short: 'whole museum', long: 'whole museum'}
    }
    var SHORT = {'Mapping the Internet': 'Mapping the Net', 'Million Dollar Blocks': 'Million Dollar Blks', 'Thinking Machine 4': 'Thinking Machine'}
    var lastWidth = 0
    function render(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      curves(width, mobile); gaps(width, mobile); curators(width, mobile)
      chart.append('div.cadence-note').text('Median time from acquisition to first show: ' +
        data.groups.filter(g => g.key != 'named').map(g => STY[g.key].short + ' ' + g.acq_lag_med + ' yrs').join(' · '))
    }

    function curves(width, mobile){
      var H = 20, step = data.step
      var margin = {top: 22, right: mobile ? 14 : 250, bottom: mobile ? 44 + 5*14 : 40, left: 40}
      var c = d3.conventions({sel: chart.append('div'), totalWidth: width, height: mobile ? 220 : 280, margin: margin})
      d3.select(c.svg.node().ownerSVGElement).classed('cadence-svg', true)
      c.x.domain([0, H]); c.y.domain([0, 1])
      c.svg.append('rect').at({width: c.width, height: c.height, fill: BG})
      var xt = d3.range(0, H + 1, 5), yt = [0, .25, .5, .75, 1]
      c.svg.appendMany('path', xt).at({d: d => 'M' + c.x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + c.y(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('text.cadence-tick', xt).at({x: c.x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.appendMany('text.cadence-tick', yt).at({x: -6, y: c.y, dy: '.33em', textAnchor: 'end'}).text(pct)
      c.svg.append('text.cadence-axis').at({x: c.width, y: c.height + 32, textAnchor: 'end'}).text('years since its MoMA debut (debuts 1994 on)')
      c.svg.append('text.cadence-axis').at({x: -margin.left, y: -9}).text('share shown again')

      var groups = data.groups.slice().reverse()
      var line = d3.line().curve(d3.curveStepAfter).x((d, i) => c.x(i*step)).y(d => c.y(1 - d))
      groups.forEach(g => {
        var pts = g.first.slice(0, H/step + 1)
        c.svg.append('path').at({d: line(pts), fill: 'none', stroke: STY[g.key].color, strokeWidth: STY[g.key].w, strokeDasharray: STY[g.key].dash || null})
        g.endY = c.y(1 - pts[pts.length - 1])
      })
      // end labels, nudged apart
      var labs = groups.map(g => ({g: g, y: g.endY})).sort((a, b) => a.y - b.y)
      var gapY = mobile ? 13 : 15
      labs.forEach((d, i) => { if (i && d.y < labs[i - 1].y + gapY) d.y = labs[i - 1].y + gapY })
      var over = labs[labs.length - 1].y - c.height
      if (over > 0) labs.forEach(d => d.y -= over)
      labs.forEach((d, i) => { if (i && d.y < labs[i - 1].y + gapY) d.y = labs[i - 1].y + gapY })
      if (mobile){
        // phone: a key under the x axis, with each line's share back within 10 years
        var lg = c.svg.append('g').translate([-margin.left, c.height + 54])
        var keyRows = labs.slice().sort((a, b) => a.y - b.y)
        lg.appendMany('path', keyRows).at({d: (d, i) => 'M0,' + (i*14 - 4) + 'h22', stroke: d => STY[d.g.key].color, strokeWidth: d => STY[d.g.key].w, strokeDasharray: d => STY[d.g.key].dash || null})
        lg.appendMany('text', keyRows).at({x: 28, y: (d, i) => i*14, class: 'cadence-lab', fill: d => STY[d.g.key].color})
          .text(d => STY[d.g.key].short + ': ' + pct(d.g.again10) + ' back within 10 yrs')
      } else {
        c.svg.appendMany('text', labs).at({x: c.width + 8, y: d => d.y, dy: '.33em', class: 'cadence-lab', fill: d => STY[d.g.key].color})
          .text(d => STY[d.g.key].long + ' (' + d.g.works.toLocaleString() + ')')
      }
      // hover: values at 5 and 10 years
      c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var yr = Math.max(0, Math.min(H, Math.round(c.x.invert(d3.mouse(this)[0]))))
          tooltip.html('<b>within ' + yr + ' years</b>' + data.groups.map(g =>
            '<div style="color:' + STY[g.key].color + '">' + STY[g.key].long + ': ' + pct(1 - g.first[yr/step]) + '</div>').join(''))
            .classed('tooltip-hidden', false); moveTip()
        }).on('mouseout', hideTip)
    }

    function gaps(width, mobile){
      var named = data.named, boxes = data.groups.filter(g => ['ant', 'ad', 'all'].includes(g.key))
      var rows = named.map(d => ({type: 'work', d: d})).concat(boxes.map(g => ({type: 'box', g: g})))
      var R = mobile ? 18 : 20
      var margin = {top: 40, right: mobile ? 14 : 250, bottom: 40, left: mobile ? 118 : 150}
      var c = d3.conventions({sel: chart.append('div.cadence-gaps'), totalWidth: width, height: rows.length*R + 8, margin: margin})
      d3.select(c.svg.node().ownerSVGElement).classed('cadence-svg', true)
      var x = d3.scaleLinear().domain([0, 14]).range([0, c.width])
      c.svg.append('rect').at({width: c.width, height: c.height, fill: BG})
      c.svg.append('rect').at({x: x(3), width: x(4) - x(3), height: c.height, fill: '#dfe3ea'})
      var xt = d3.range(0, 15, 2)
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.cadence-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.append('text.cadence-axis').at({x: c.width, y: c.height + 32, textAnchor: 'end'}).text('years between one MoMA showing and the next')
      c.svg.append('text.cadence-axis').at({x: -margin.left, y: -24}).text(mobile ? 'each return gap' : 'each return gap; gray boxes = middle half of all gaps')
      c.svg.append('text.cadence-tick').at({x: x(3.5), y: -7, textAnchor: 'middle'}).text('3–4 yrs')

      var g = c.svg.appendMany('g', rows).translate((d, i) => [0, i*R + 4 + R/2])
      g.append('text').at({x: -8, dy: '.33em', textAnchor: 'end', class: d => 'cadence-row ' + d.type})
        .text(d => d.type == 'work' ? (mobile && SHORT[d.d.name] || d.d.name) : (mobile ? STY[d.g.key].tiny : STY[d.g.key].short))
      g.filter(d => d.type == 'work').appendMany('circle', d => d.d.gaps.map(v => ({v: v, w: d.d})))
        .at({cx: d => x(Math.min(14, d.v)), r: mobile ? 4 : 4.5, fill: NAVY, fillOpacity: .75, stroke: '#fff', strokeWidth: 1})
        .on('mouseover', showWork).on('mousemove', moveTip).on('mouseout', hideTip)
      var bx = g.filter(d => d.type == 'box')
      bx.append('path').at({d: d => 'M' + x(d.g.gap_q[0]) + ',0H' + x(d.g.gap_q[2]), stroke: d => STY[d.g.key].color, strokeWidth: 9})
      bx.append('path').at({d: d => 'M' + x(d.g.gap_q[1]) + ',-6V6', stroke: '#fff', strokeWidth: 2})
      if (!mobile) bx.append('text.cadence-tick').at({x: d => x(d.g.gap_q[2]) + 8, dy: '.33em'})
        .text(d => 'median ' + d.g.gap_q[1] + ' yrs · ' + d.g.gaps.toLocaleString() + ' gaps')
    }

    function curators(width, mobile){
      var rows = data.curators
      var R = mobile ? 16 : 17
      var margin = {top: 40, right: mobile ? 14 : 250, bottom: 40, left: mobile ? 130 : 250}
      var c = d3.conventions({sel: chart.append('div.cadence-cur'), totalWidth: width, height: rows.length*R + 8, margin: margin})
      d3.select(c.svg.node().ownerSVGElement).classed('cadence-svg', true)
      var x = d3.scaleLinear().domain([0, .5]).range([0, c.width])
      c.svg.append('rect').at({width: c.width, height: c.height, fill: BG})
      var xt = [0, .1, .2, .3, .4, .5]
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.cadence-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(pct)
      c.svg.append('text.cadence-axis').at({x: c.width, y: c.height + 32, textAnchor: 'end'}).text('share of their debuts shown again within 5 years')
      c.svg.append('text.cadence-axis').at({x: -margin.left, y: -24}).text(mobile ? 'A&D curators, 40+ debuts since 1994; navy = with Antonelli' : 'curator of the debut show (A&D curators, 40+ debuts since 1994); navy = shows with Antonelli')
      var col = d => d.with_ant == 1 ? NAVY : d.with_ant > 0 ? '#5d7aa3' : GRAY
      var g = c.svg.appendMany('g', rows).translate((d, i) => [0, i*R + 4 + R/2])
        .on('mouseover', showCur).on('mousemove', moveTip).on('mouseout', hideTip)
      g.append('text').at({x: -8, dy: '.33em', textAnchor: 'end', class: 'cadence-row', fill: col})
        .text(d => (mobile ? d.name.replace(/^(\S)\S* /, '$1. ') : d.name) + (d.with_ant == 1 && d.name != 'Paola Antonelli' ? (mobile ? '' : ' (with Antonelli)') : ''))
      g.append('path').at({d: d => 'M0,0H' + x(d.again5), stroke: col, strokeWidth: 1.5, strokeOpacity: .5})
      g.append('circle').at({cx: d => x(d.again5), r: 4.5, fill: col})
    }

    function showWork(d){
      var w = d.w
      tooltip.html('<b>' + w.name + '</b><div class="cadence-tip-sub">gaps: ' + w.gaps.map(v => v.toFixed(1)).join(', ') + ' yrs</div>'
        + w.shows.map(s => '<div class="cadence-tip-show' + (s[2] ? ' dv' : '') + '">' + Math.floor(s[0]) + ' ' + s[1] + '</div>').join(''))
        .classed('tooltip-hidden', false); moveTip()
    }
    function showCur(d){
      tooltip.html('<b>' + d.name + '</b><div>' + d.works + ' works debuted in their shows since 1994</div>'
        + '<div>shown again within 5 yrs ' + pct(d.again5) + ', 10 yrs ' + pct(d.again10) + '</div>'
        + '<div class="cadence-tip-sub">' + pct(d.with_ant) + ' of those debuts in shows co-curated by Antonelli</div>')
        .classed('tooltip-hidden', false); moveTip()
    }
    render()
    d3.select(window).on('resize.cadence', render)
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
