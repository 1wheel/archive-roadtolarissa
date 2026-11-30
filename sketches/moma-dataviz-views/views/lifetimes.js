// lifetimes: every MoMA show of three canon paintings and five data vis works.
// Top panel x = calendar year; bottom panel x = years since MoMA first showed the work.
// Dots = shows (navy = curated by Paola Antonelli, gray = other curators, hollow = collection gallery rehang).
// Data: data/lifetimes.json, built by data/build_lifetimes.py from all-moma/merged + curators.
window.views = window.views || {}
window.views['lifetimes'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#8a8a8a'
  var root = sel.append('div').attr('class', 'lifetimes')
  root.append('h3').text('Every MoMA show, by year and by years since its first')
  var chart = root.append('div').attr('class', 'lifetimes-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/lifetimes.json').then(r => r.json()).then(data => {
    var works = data.works
    works.forEach(w => {
      w.first = w.shows[0].t
      w.tiny = {"Les Demoiselles d'Avignon": 'Demoiselles', 'The Starry Night': 'Starry Night', 'Broadway Boogie Woogie': 'Broadway Boogie W.', 'Million Dollar Blocks': 'Million Dollar Blks'}[w.short]
      w.shows.forEach(s => { s.w = w; s.age = s.t - w.first })
    })

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var labelW = mobile ? 112 : 230, R = mobile ? 2.6 : 3.4

      panel({
        title: 'year', domain: [1929, 2027.5], val: d => d.t, filter: d => true,
        ticks: mobile ? [1930, 1960, 1990, 2020] : d3.range(1930, 2030, 10), fmt: d => d,
        count: w => w.shows.length, head: 'shows',
      })
      panel({
        title: 'years since MoMA first showed it', domain: [0, 20.6], val: d => d.age, filter: d => d.age <= 20,
        ticks: [0, 5, 10, 15, 20], fmt: d => d,
        count: w => w.shows.filter(d => d.age < 10).length, head: mobile ? '<10 yrs' : 'first 10 yrs',
      })

      function panel(o){
        var ROW = mobile ? 24 : 26, GAP = 12
        var y = 0
        works.forEach((w, i) => {
          if (i && works[i - 1].kind != w.kind) y += GAP
          w.y = y + ROW/2
          y += ROW
        })
        var countW = mobile ? 40 : 76
        var c = d3.conventions({
          sel: chart.append('div').attr('class', 'lifetimes-panel'), totalWidth: width, height: y,
          margin: {top: 18, right: countW, bottom: 36, left: labelW}
        })
        var x = d3.scaleLinear().domain(o.domain).range([0, c.width])

        c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
        c.svg.appendMany('path', o.ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
        c.svg.appendMany('text.lifetimes-tick', o.ticks)
          .at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(o.fmt)
        c.svg.append('text.lifetimes-axis')
          .at({x: c.width/2, y: c.height + 31, textAnchor: 'middle'}).text(o.title)

        var row = c.svg.appendMany('g.lifetimes-row', works).translate(d => [0, d.y])
        row.append('path').at({d: 'M0,0H' + c.width, stroke: '#fff', strokeWidth: 1, opacity: .8})

        var label = row.append('text.lifetimes-label').at({x: -8, dy: '.33em', textAnchor: 'end'})
          .st({fill: d => d.kind == 'data vis' ? NAVY : '#333'})
        label.append('tspan').text(d => mobile && d.tiny || d.short).attr('class', 'lifetimes-title')
        if (!mobile) label.append('tspan').text(d => '  ' + d.maker).attr('class', 'lifetimes-maker')
        var maxW = labelW - 12
        label.each(function(){
          var spans = d3.select(this).selectAll('tspan').nodes()
          for (var i = spans.length - 1; i >= 0 && this.getComputedTextLength() > maxW; i--){
            var span = spans[i], str = span.textContent
            while (this.getComputedTextLength() > maxW && str.trim().length > 4){
              str = str.slice(0, -1); span.textContent = str.replace(/\s+$/, '') + '…'
            }
            if (i && this.getComputedTextLength() > maxW) d3.select(span).remove()
          }
        })

        row.append('text.lifetimes-count').at({x: c.width + countW/2 + 2, dy: '.33em', textAnchor: 'middle'}).text(o.count)
        c.svg.append('text.lifetimes-count').at({x: c.width + countW/2 + 2, y: -6, textAnchor: 'middle'}).text(o.head)

        // dots that would overlap stack alternately above and below the row line
        row.each(function(w){
          var shows = w.shows.filter(o.filter)
          var placed = []
          shows.forEach(s => {
            s.px = x(o.val(s))
            var k = placed.filter(p => Math.abs(p.px - s.px) < R*2 - .5).length
            s.dy = k ? (k % 2 ? -1 : 1) * Math.ceil(k/2) * (R*2 - .4) : 0
            placed.push(s)
          })
          d3.select(this).appendMany('circle.lifetimes-dot', shows).at({
            cx: d => d.px, cy: d => d.dy, r: R,
            fill: d => d.gallery ? '#fff' : d.antonelli ? NAVY : GRAY,
            stroke: d => d.antonelli ? NAVY : GRAY, strokeWidth: 1.1,
          })
          .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
        })
      }
    }

    render()
    d3.select(window).on('resize.lifetimes', render)
  })

  function showTip(d){
    d3.select(this).attr('r', +d3.select(this).attr('r') + 1.5)
    tooltip.html('<b>' + d.w.short + '</b>'
      + '<div class="lifetimes-tip-show' + (d.antonelli ? ' a' : '') + '">' + Math.floor(d.t) + ' ' + d.title
      + (d.gallery ? ' <i>(collection gallery)</i>' : '') + '</div>'
      + (d.curators ? '<div class="lifetimes-tip-sub">' + d.curators + '</div>' : '')
      + '<div class="lifetimes-tip-sub">' + Math.floor(d.age) + ' years after its first MoMA show</div>')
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
    d3.select(this).attr('r', +d3.select(this).attr('r') - 1.5)
    tooltip.classed('tooltip-hidden', true)
  }
}
