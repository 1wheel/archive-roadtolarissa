// busiest-decade: for every MoMA collection work, the most MoMA shows it was in within any 10, 15 or 20 years (toggle)
// (themed exhibitions only: collection rehangs, garden installs, acquisition roundups excluded). Bars = share of works with at least that many (log scale);
// named works sit on the row of their own max: data vis/digital in navy, famous anchors in gray.
// Data: data/busiest-decade.json from data/build_busiest-decade.py.
window.views = window.views || {}
window.views['busiest-decade'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#6f6f6f'
  var root = sel.append('div').attr('class', 'busiest')
  var L = 15, K = {10: 4, 15: 5, 20: 5}
  var h3 = root.append('h3')
  var toggle = root.append('div.busiest-toggle')
  root.append('div').attr('class', 'busiest-note').text('themed exhibitions only — collection rehangs, garden installations and acquisition roundups excluded')
  var chart = root.append('div').attr('class', 'busiest-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var fmt = d3.format(',')
  var pct = v => v >= .1 ? d3.format('.0%')(v) : v >= .01 ? d3.format('.1%')(v) : d3.format('.2%')(v)

  fetch('data/busiest-decade.json?v=1796366956').then(r => r.json()).then(data => {
    var all = data, rows
    toggle.appendMany('button', [10, 15, 20]).text(d => d + ' years')
      .on('click', d => { L = d; lastWidth = 0; render() })
    var lastWidth = 0
    function render(){
      data = all[L]
      h3.text('Most MoMA shows in any ' + L + ' years')
      toggle.selectAll('button').classed('on', d => d == L)
      rows = data.dist.map(d => Object.assign({}, d, {share: d.atLeast/data.total,
        names: data.named.filter(e => e.max == d.k).sort((a, b) => (a.kind == 'dv' ? 0 : 1) - (b.kind == 'dv' ? 0 : 1))}))
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var BAR = mobile ? 18 : 22, LINE = mobile ? 15 : 17, PAD = mobile ? 10 : 12
      var margin = {top: 24, right: mobile ? 4 : 10, bottom: 44, left: mobile ? 30 : 44}
      var cw = width - margin.left - margin.right
      var x = d3.scaleLog().domain([.00005, 1]).range([0, cw])

      // measure text widths once with a throwaway svg
      var tmp = chart.append('svg').attr('class', 'busiest-svg')
      function tw(str, cls){ var t = tmp.append('text').attr('class', cls).text(str); var w = t.node().getComputedTextLength(); t.remove(); return w }

      // lay out each row: bar line, then names flowing after the percent label and wrapping
      var y = 0
      rows.forEach(d => {
        d.y = y
        d.x1 = x(d.share)
        d.label = pct(d.share) + (mobile ? ' · ' : ' · ') + fmt(d.atLeast)
        d.lw = tw(d.label, 'busiest-pct')
        d.inside = d.x1 - d.lw - 12 > cw*.45
        var cx = d.inside ? d.x1 + 8 : d.x1 + d.lw + 16, line = 0
        var x0 = Math.max(0, Math.min(d.x1 + 8, cw - 170))
        d.names.forEach(e => {
          e.w = tw(e.name, 'busiest-name ' + e.kind)
          if (cx + e.w > cw && cx > x0){ line++; cx = x0 }
          e.x = cx; e.ly = BAR/2 + line*LINE
          cx += e.w + (mobile ? 10 : 14)
        })
        var lines = d.names.length ? line + 1 : 1
        y += Math.max(BAR, BAR/2 + (lines - .5)*LINE + 4) + PAD
      })
      tmp.remove()

      var c = d3.conventions({sel: chart, totalWidth: width, height: y - PAD + 6, margin: margin})
      c.svg.classed('busiest-svg', true)
      var ticks = [.0001, .001, .01, .1, 1]
      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
      c.svg.appendMany('text.busiest-tick', ticks)
        .at({x: x, y: c.height + 15, textAnchor: (d, i) => i == ticks.length - 1 ? 'end' : 'middle'})
        .text(d => d3.format(d < .001 ? '.2%' : d < .01 ? '.1%' : '.0%')(d))
      c.svg.append('text.busiest-axis').at({x: c.width, y: c.height + 34, textAnchor: 'end'})
        .text(mobile ? 'share of ' + fmt(data.total) + ' works with at least this many' : 'share of the ' + fmt(data.total) + ' collection works shown at MoMA with at least this many shows')
      c.svg.append('text.busiest-axis').at({x: -margin.left, y: -10}).text(mobile ? 'shows in ' + L + ' yrs' : 'shows in its busiest ' + L + ' years')

      var row = c.svg.appendMany('g', rows).translate(d => [0, d.y + 3])
      row.append('text.busiest-k').at({x: -8, y: BAR/2, dy: '.33em', textAnchor: 'end'})
        .text(d => d.k + (d.k == rows.length ? '' : '+'))
      row.append('rect').at({width: d => d.x1, height: BAR, fill: d => d.k >= K[L] ? '#4a5a70' : '#9aa3ad'})
        .on('mouseover', showRow).on('mousemove', moveTip).on('mouseout', hideTip)
      row.append('text').at({
        x: d => d.inside ? d.x1 - 6 : d.x1 + 6, y: BAR/2, dy: '.33em',
        textAnchor: d => d.inside ? 'end' : 'start',
        class: d => 'busiest-pct' + (d.inside ? ' inside' : '')
      }).text(d => d.label)

      row.appendMany('text', d => d.names).at({
        x: d => d.x, y: d => d.ly, dy: '.33em',
        class: d => 'busiest-name busiest-halo ' + d.kind
      }).text(d => d.name)
        .on('mouseover', showName).on('mousemove', moveTip).on('mouseout', hideTip)
    }
    render()
    d3.select(window).on('resize.busiest', render)

    function showRow(d){
      var top = data.top.filter(e => e[0] >= d.k)
      var html = '<b>' + fmt(d.atLeast) + ' works</b> (' + pct(d.share) + ') were in ' + d.k + (d.k == rows.length ? '' : ' or more') + ' shows within some ' + L + ' years'
      if (d.k >= K[L]) html += top.slice(0, 14).map(e => '<div class="busiest-tip-show">' + e[0] + ' · ' + e[1] + (e[2] ? ' <span>' + e[2] + '</span>' : '') + '</div>').join('')
        + (top.length > 14 ? '<div class="busiest-tip-sub">+ ' + (top.length - 14) + ' more</div>' : '')
      tooltip.html(html).classed('tooltip-hidden', false).classed('bdl-tip', false); moveTip()
    }
    function showName(d){
      var html = (d.img ? '<img class="bdl-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<b>' + d.title + '</b><div class="busiest-tip-sub">' + (d.artist || '').slice(0, 120) + '</div>'
        + '<div class="busiest-tip-sub">' + d.max + ' shows, ' + d.from + '–' + d.to + ' (' + d.all + ' MoMA shows in all)</div>'
        + d.shows.map(e => '<div class="busiest-tip-show' + (d.kind == 'dv' ? ' dv' : '') + '">' + e[0] + ' ' + e[1] + '</div>').join('')
      tooltip.html(html).classed('tooltip-hidden', false).classed('bdl-tip', true); moveTip()
      tooltip.select('img').on('load', moveTip)
    }
  })

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true).classed('bdl-tip', false) }
}
