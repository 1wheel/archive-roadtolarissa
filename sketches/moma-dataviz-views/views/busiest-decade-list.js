// busiest-decade-list: every collection work in the top ~0.5% by themed MoMA exhibitions inside one 10/15/20-year
// window (toggle; 4+, 5+, 5+ shows), plus the data vis / video game / interface works one below that. One row per work,
// newest busiest window first: dots = show years, shaded band = its busiest window, number = shows in it. Colored by A&D kind
// (subgenre rule + hand overrides from build_subgenres.py), gray = other departments. Strip on top: the list vs all works shown.
// Data: data/busiest-decade-list.json, built by data/build_busiest-decade-list.py.
window.views = window.views || {}
window.views['busiest-decade-list'] = function(sel){
  var GRAY = '#8a8a8a'
  var KINDS = [['dv', 'data vis', '#1d3557'], ['vg', 'video games', '#c8553d'], ['ui', 'interface & icons', '#2a8c82'],
    ['sp', 'speculative design', '#7a5c9e'], ['gr', 'graphics & posters', '#b8860b'], ['pr', 'furniture & products', '#8c7a5b'],
    ['ar', 'architecture', '#5f7f3f'], ['ot', 'other A&D', '#7f98b5']]
  var KC = {}; KINDS.forEach(d => KC[d[0]] = d[2])
  var DEPTS = [['P&S', 'P&S', '#8f8f8f'], ['D&P', 'D&P', '#ababab'], ['Photo', 'Photo', '#c4c4c4'], ['rest', 'Media, film, other', '#dadada']]
  var color = d => KC[d.ak] || GRAY
  var clean = t => t.replace(/ \+ \d+ more$/, '')
  var tiny = {"Les Demoiselles d'Avignon": 'Demoiselles', 'Split Flap Board Flight Information Display System': 'Split-flap board'}

  var root = sel.append('div').attr('class', 'bdl')
  var L = 15
  var h3 = root.append('h3')
  var toggle = root.append('div.bdl-toggle')
  var legend = root.append('div').attr('class', 'bdl-legend')
  KINDS.forEach(d => legend.append('span').html('<i style="background:' + d[2] + '"></i>' + d[1]))
  legend.append('span').html('<i style="background:' + GRAY + '"></i>other departments')
  var legendNote = root.append('div').attr('class', 'bdl-note')
  var strip = root.append('div').attr('class', 'bdl-strip')
  var chart = root.append('div').attr('class', 'bdl-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var shows = []

  fetch('data/busiest-decade-list.json?v=1796366956').then(r => r.json()).then(data => {
    shows = data.shows
    var works
    data.works.forEach(d => d.ys = d.s.map(i => shows[i].y))
    toggle.appendMany('button', [10, 15, 20]).text(d => d + ' years')
      .on('click', d => { L = d; lastWidth = 0; render() })

    var lastWidth = 0, k
    function render(){
      var win = data.windows[L]; k = win.k
      h3.text('Most shows in any ' + L + ' years')
      toggle.selectAll('button').classed('on', d => d == L)
      legendNote.text(k + '+ shows in ' + L + ' years: ' + win.n + ' works, top ' + d3.format('.1%')(win.share) + ' · themed exhibitions only · newest busiest window first')
      drawStrip(data.works.filter(d => d.win[L][0] >= k), data.base)
      works = data.works.filter(d => (d.w = d.win[L][0], d.w0 = d.win[L][1], d.w >= k || (d.w == k - 1 && d.kind)))
        .sort((a, b) => (a.w < k) - (b.w < k) || b.w0 - a.w0 || b.w - a.w || b.s.length - a.s.length)
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var ROW = mobile ? 13 : 14, GAP = 22, labelW = mobile ? 132 : 344

      var y = 0, groups = []
      works.forEach((d, i) => {
        var g = d.w >= k ? 'top' : 'dv3'
        if (!i || works[i - 1].gkey != g){
          y += GAP
          groups.push({y: y - 6, text: g == 'top' ? k + ' or more shows' : (k - 1) + (mobile ? ' shows: digital' : ' shows: data vis, games, interface')})
        }
        d.gkey = g
        d.y = y + ROW/2
        y += ROW
      })

      var c = d3.conventions({
        sel: chart, totalWidth: width, height: y + 4,
        margin: {top: 22, right: mobile ? 8 : 14, bottom: 24, left: labelW}
      })
      var x = d3.scaleLinear().domain([1929, 2027]).range([0, c.width])
      var ticks = mobile ? [1940, 1970, 2000, 2020] : d3.range(1930, 2030, 10)

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
      ;[c.height + 15, -7].forEach(ty => c.svg.appendMany('text.bdl-tick', ticks)
        .at({x: x, y: ty, textAnchor: 'middle'}).text(d => d))

      c.svg.appendMany('text.bdl-group', groups)
        .at({x: -8, y: d => d.y, textAnchor: 'end'})
        .text(d => d.text)

      var row = c.svg.appendMany('g.bdl-row', works).translate(d => [0, d.y])
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
        .on('click', d => window.open('https://www.moma.org/collection/works/' + d.oid, '_blank'))
        .st({cursor: 'pointer'})

      row.append('rect').at({x: -labelW, y: -ROW/2, width: labelW + c.width, height: ROW, class: 'bdl-hit'})
      row.append('rect').at({
        x: d => x(d.w0), width: d => Math.min(x(d.w0 + L), c.width) - x(d.w0), y: -ROW/2 + 1.5, height: ROW - 3,
        fill: color, opacity: d => d.ak ? .22 : .16
      })
      var R = mobile ? 2 : 2.6
      // shows in the same year stack vertically
      row.appendMany('circle', d => d.ys.map((yr, i) => {
          var same = d.ys.filter(v => v == yr).length, k = i - d.ys.indexOf(yr)
          return {yr: yr, d: d, dy: (k - (same - 1)/2)*Math.min(R*1.6, (ROW - 4)/same)}
        }))
        .at({
          cx: e => x(e.yr + .5), cy: e => e.dy, r: R,
          fill: e => color(e.d),
          opacity: e => e.yr >= e.d.w0 && e.yr < e.d.w0 + L ? 1 : .45
        })

      row.append('text.bdl-w').at({x: -6, dy: '.33em', textAnchor: 'end'}).text(d => d.w)
        .st({fill: d => color(d)})
      var label = row.append('text.bdl-label').at({x: -20, dy: '.33em', textAnchor: 'end'})
      label.append('tspan').attr('class', 'bdl-title').text(d => mobile && tiny[d.title] || clean(d.title))
        .st({fill: d => d.ak ? color(d) : '#333'})
      label.filter(d => d.parts).append('tspan').attr('class', 'bdl-parts').text(d => ' ×' + d.parts)
      if (!mobile) label.append('tspan').attr('class', 'bdl-maker').text(d => '  ' + d.artist)
      var maxW = labelW - 26
      label.each(function(){
        var spans = d3.select(this).selectAll('tspan').nodes()
        for (var i = spans.length - 1; i >= 0 && this.getComputedTextLength() > maxW; i--){
          var span = spans[i], str = span.textContent
          while (this.getComputedTextLength() > maxW && str.length > 6){
            str = str.slice(0, -1).trimEnd()
            span.textContent = str + '…'
          }
          if (i && this.getComputedTextLength() > maxW && !d3.select(span).classed('bdl-parts')) d3.select(span).remove()
        }
      })
    }

    render()
    d3.select(window).on('resize.bdl', render)
  })

  function showTip(d){
    d3.select(this).classed('active', true)
    var inW = s => s.y >= d.w0 && s.y < d.w0 + L
    var end = d3.max(d.s.map(i => shows[i]).filter(inW), s => s.y)
    var kindName = (KINDS.find(e => e[0] == d.ak) || [])[1]
    var html = (d.img ? '<img class="bdl-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
      + '<div class="bdl-tip-title">' + clean(d.title) + (d.parts ? ' <span>(' + d.parts + ' works shown together)</span>' : '') + '</div>'
      + '<div class="bdl-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + ' · ' + d.dept + (kindName ? ', ' + kindName : '') + '</div>'
      + '<div class="bdl-tip-sub">' + d.w + ' shows in ' + d.w0 + (end > d.w0 ? '–' + end : '') + ', ' + d.s.length + ' in all</div>'
      + d.s.map(i => {
        var s = shows[i]
        return '<div class="bdl-tip-show' + (inW(s) ? ' w' : '') + '"' + (inW(s) ? ' style="border-left-color:' + color(d) + '"' : '') + '>' + s.y + ' ' + s.t + (s.a ? ' <span>· Antonelli</span>' : '') + '</div>'
      }).join('')
    tooltip.html(html).classed('tooltip-hidden', false).classed('bdl-tip', true)
    tooltip.select('img').on('load', moveTip)
    moveTip()
  }

  // 100% bars: the works with k+ shows in this window vs every work shown, by A&D kind then department
  function drawStrip(list, base){
    var key = d => d.ak || (['P&S', 'D&P', 'Photo'].includes(d.dept) ? d.dept : 'rest')
    var cats = KINDS.concat(DEPTS)
    var listC = d3.nest().key(key).rollup(v => v.length).object(list)
    var baseC = {}; d3.entries(base).forEach(e => { var k = (KC[e.key] || ['P&S', 'D&P', 'Photo'].includes(e.key)) ? e.key : 'rest'; baseC[k] = (baseC[k] || 0) + e.value })
    var recent = list.filter(d => d.win[L][1] >= 2005)
    var bars = [['these ' + list.length + ' works', listC], ['the ' + recent.length + ' busiest since 2005', d3.nest().key(key).rollup(v => v.length).object(recent)], ['all ' + d3.format(',')(d3.sum(d3.values(baseC))) + ' works shown', baseC]]
    strip.html('')
    bars.forEach(b => {
      var tot = d3.sum(cats, c => b[1][c[0]] || 0)
      var ad = d3.sum(KINDS, c => b[1][c[0]] || 0)
      var row = strip.append('div.bdl-strip-row')
      row.append('div.bdl-strip-label').html(b[0] + ' <b>' + d3.format('.0%')(ad/tot) + ' A&D</b>')
      var bar = row.append('div.bdl-strip-bar')
      cats.forEach(c => {
        var v = b[1][c[0]] || 0
        if (!v) return
        var pct = v/tot
        bar.append('div').st({flex: pct + ' 0 0', background: c[2], color: KC[c[0]] ? '#fff' : '#333'})
          .attr('title', c[1] + ': ' + v + ' (' + d3.format('.1%')(pct) + ')')
          .text(pct > .07 ? (KC[c[0]] ? '' : c[1].split(',')[0] + ' ') + d3.format('.0%')(pct) : '')
      })
    })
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
    tooltip.classed('tooltip-hidden', true).classed('bdl-tip', false)
  }
}
