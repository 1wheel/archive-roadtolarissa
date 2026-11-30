// cur-shows-with-acq: per curator with 5+ listed shows, share of their shows that debut at least one
// work acquired around the show (proxy for "acquired by them"), and the median share of a show's works
// that are such debuts. Below: every Antonelli show. Data: data/cur-shows-with-acq.json
// (data/build_cur-shows-with-acq.py).
window.views = window.views || {}
window.views['cur-shows-with-acq'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9a9a9a'
  var anchors = ['Paola Antonelli', 'Arthur Drexler', 'Juliet Kinchin', 'John Szarkowski', 'William S. Lieberman', 'Alfred H. Barr, Jr.']
  var stripLabels = ['SAFE: Design Takes on Risk', 'Design and the Elastic Mind', 'Talk to Me: Design and the Communication Between People and Objects',
    'Broken Nature', 'Open Ends', 'Full Disclosure: The Edge of Information Design']

  var root = sel.append('div').attr('class', 'csa')
  root.append('h3').text('Shows that debut their own curator’s new acquisitions')
  var toggle = root.append('div.csa-toggle')
  var chart = root.append('div.csa-chart')
  var strip = root.append('div.csa-strip')
  root.append('div.csa-note')
    .text('MoMA doesn’t record who acquired a work. “Acquired” here = the work’s first MoMA showing was this show and it was acquired 2 years before to 1 after. Shows with 5+ listed collection works; rehangs and acquisition roundups left out.')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {lead: false}

  fetch('data/cur-shows-with-acq.json').then(r => r.json()).then(data => {
    toggle.appendMany('button', [false, true]).text(d => d ? 'lead curator only' : 'every listed curator')
      .on('click', d => { state.lead = d; lastWidth = 0; render() })

    var lastWidth = 0
    function render(){
      var width = Math.min(900, chart.node().getBoundingClientRect().width || 900)
      if (width == lastWidth) return
      lastWidth = width
      toggle.selectAll('button').classed('on', d => d == state.lead)
      drawRows(width)
      drawStrip(width)
    }

    function drawRows(width){
      chart.html('')
      var rows = (state.lead ? data.lead : data.all).slice().sort((a, b) => b.share - a.share || b.med - a.med)
      var mobile = width < 600
      var ROW = mobile ? 14 : 15, labelW = mobile ? 104 : 160, GAP = mobile ? 14 : 34
      var c = d3.conventions({
        sel: chart, totalWidth: width, height: rows.length*ROW,
        margin: {top: mobile ? 44 : 30, right: mobile ? 8 : 14, bottom: 40, left: labelW}
      })
      var pw = (c.width - GAP)/2
      var x = d3.scaleLinear().domain([0, 1]).range([0, pw])
      var r = d3.scaleSqrt().domain([0, 60]).range([0, mobile ? 5 : 6.5])
      var ticks = mobile ? [0, .5, 1] : [0, .25, .5, .75, 1]
      var panels = [
        ['share', mobile ? ['shows debuting 1+', 'own acquisition'] : ['shows debuting at least one own acquisition']],
        ['med', mobile ? ['median show: % of', 'works own acq.'] : ['median show: share of its works that are own acquisitions']],
      ]
      panels.forEach((p, i) => {
        var g = c.svg.append('g').translate([i*(pw + GAP), 0])
        g.append('rect').at({width: pw, height: c.height, fill: '#EAECED'})
        g.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
        g.appendMany('text.csa-tick', ticks)
          .at({x: x, y: c.height + 15, textAnchor: (d, j) => mobile ? ['start', 'middle', 'end'][j] : (d == 1 ? 'end' : d == 0 ? 'start' : 'middle')})
          .text(d => Math.round(d*100) + '%')
        g.appendMany('text.csa-panel', p[1]).at({x: 0, y: (d, j) => -10 - (p[1].length - 1 - j)*13}).text(d => d)
        var med = d3.median(rows, d => d[p[0]])
        g.append('path').at({d: 'M' + x(med) + ',0V' + (c.height + 20), stroke: '#555', strokeWidth: 1, strokeDasharray: '3 3'})
        g.append('text.csa-med').at({x: x(med) + 3, y: c.height + 30}).text((mobile ? 'median ' : 'median curator ') + Math.round(med*100) + '%')

        var row = g.appendMany('g', rows).translate((d, j) => [0, j*ROW + ROW/2])
        row.append('path').at({d: d => 'M0,0H' + x(d[p[0]]), stroke: d => d.name == 'Paola Antonelli' ? NAVY : GRAY, strokeWidth: 1, opacity: .4})
        row.append('circle').at({
          cx: d => x(d[p[0]]), r: d => Math.max(1.5, r(d.listed)),
          fill: d => d.name == 'Paola Antonelli' ? NAVY : anchors.includes(d.name) ? '#555' : GRAY, fillOpacity: .85,
          stroke: '#fff', strokeWidth: .8
        })
      })

      var label = c.svg.appendMany('text.csa-label', rows)
        .at({x: -8, y: (d, j) => j*ROW + ROW/2, dy: '.33em', textAnchor: 'end'})
        .classed('a', d => d.name == 'Paola Antonelli').classed('anchor', d => anchors.includes(d.name))
        .text(d => d.name.replace(', Jr.', ''))
      label.each(function(){
        var str = this.textContent
        while (this.getComputedTextLength() > labelW - 12 && str.length > 4){
          str = str.slice(0, -1).trim()
          this.textContent = str + '…'
        }
      })
      c.svg.appendMany('rect.csa-hit', rows)
        .at({x: -labelW, y: (d, j) => j*ROW, width: labelW + c.width, height: ROW})
        .on('mouseover', curTip).on('mousemove', moveTip).on('mouseout', hideTip)
    }

    function drawStrip(width){
      strip.html('')
      var shows = data.antonelli.filter(d => state.lead ? d.lead : true)
      var mobile = width < 600
      strip.append('div.csa-sub').text('Every Paola Antonelli show')
      var c = d3.conventions({
        sel: strip, totalWidth: width, height: mobile ? 190 : 210,
        margin: {top: 14, right: mobile ? 10 : 20, bottom: 50, left: mobile ? 34 : 40}
      })
      var x = d3.scaleLinear().domain([1994, 2027]).range([0, c.width])
      var y = d3.scaleLinear().domain([0, 1]).range([c.height, 0])
      var r = d3.scaleSqrt().domain([0, 200]).range([0, mobile ? 9 : 12])
      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      var yt = [0, .25, .5, .75, 1], xt = mobile ? [1995, 2005, 2015, 2025] : d3.range(1995, 2027, 5)
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('text.csa-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(d => Math.round(d*100) + '%')
      c.svg.appendMany('text.csa-tick', xt).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.append('text.csa-axis').at({x: 0, y: -4}).text('share of the show’s works that are its own acquisitions')
      c.svg.append('text.csa-axis').at({x: 0, y: c.height + 40})
        .text(mobile ? '× = under 5 works listed · size = works listed' : '× under the axis = under 5 works listed (loans or no list) · dot size = works listed')

      var listed = shows.filter(d => d.n >= data.minw), unl = shows.filter(d => d.n < data.minw)
      // jitter shows that share a year
      var seen = {}
      listed.forEach(d => { d.jx = (seen[d.y] = (seen[d.y] || 0) + 1) - 1 })
      listed.forEach(d => d.cx = x(d.y + .5) + (d.jx ? (d.jx % 2 ? 1 : -1)*Math.ceil(d.jx/2)*(mobile ? 5 : 7) : 0))
      c.svg.appendMany('circle', listed).at({
        cx: d => d.cx, cy: d => y(d.f/d.n), r: d => Math.max(2, r(d.n)),
        fill: NAVY, fillOpacity: .55, stroke: NAVY, strokeWidth: 1
      }).on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
      var useen = {}
      c.svg.appendMany('text.csa-x', unl).at({
        x: d => x(d.y + .5) + ((useen[d.y] = (useen[d.y] || 0) + 1) - 1)*6, y: c.height + 24, textAnchor: 'middle'
      }).text('×').on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)

      var lab = listed.filter(d => stripLabels.includes(d.t) && (!mobile || ['SAFE: Design Takes on Risk', 'Talk to Me: Design and the Communication Between People and Objects', 'Full Disclosure: The Edge of Information Design', 'Broken Nature'].includes(d.t)))
      c.svg.appendMany('text.csa-show', lab).at({
        x: d => d.cx + (d.y > 2017 ? -1 : 1)*(Math.max(2, r(d.n)) + 3), y: d => y(d.f/d.n), dy: '.33em',
        textAnchor: d => d.y > 2017 ? 'end' : 'start'
      }).text(d => d.t.split(':')[0])
    }

    render()
    d3.select(window).on('resize.csa', render)
  })

  function pct(v){ return Math.round(v*100) + '%' }
  function curTip(d){
    tooltip.html('<b>' + d.name + '</b>'
      + '<div class="csa-tip-sub">' + (d.dept || '') + ' · ' + d.listed + ' listed shows of ' + d.shows + ', ' + d.years.join('–') + '</div>'
      + '<div>' + d.withf + ' of ' + d.listed + ' debuted at least one own acquisition (' + pct(d.share) + ')</div>'
      + '<div>median show: ' + pct(d.med) + ' own acquisitions; all shows pooled ' + pct(d.pooled) + '</div>'
      + '<div class="csa-tip-sub">' + d.acq + ' works “acquired”; of the ' + d.reshown + ' shown again in a themed show with curators listed, '
      + (d.reshown ? pct(d.other/d.reshown) : '–') + ' went into a show without them</div>')
      .classed('tooltip-hidden', false)
    moveTip()
  }
  function showTip(d){
    tooltip.html('<b>' + d.t + '</b> (' + d.y + ')'
      + '<div>' + (d.n < 5 ? d.n + ' collection works listed' : d.f + ' of ' + d.n + ' listed works are its own acquisitions (' + pct(d.f/d.n) + ')') + '</div>'
      + (d.lead ? '' : '<div class="csa-tip-sub">Antonelli not lead curator</div>'))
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
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
