// acquisitions: data-vis works MoMA has collected, by year acquired (stacked by department),
// with each acquired work's year made below. Set = works in core data-vis shows, other
// data-vis shows, and/or a keyword match on the full collection CSV (data/acquisitions.json).
window.views = window.views || {}
;(function(){
  var scriptSrc = document.currentScript && document.currentScript.src
  var kwUrl = scriptSrc ? new URL('../data/acquisitions.json', scriptSrc).href : 'data/acquisitions.json'

  var DEPTS = [
    {key: 'Architecture & Design', label: 'Architecture & Design', color: '#1d3557'},
    {key: 'Drawings & Prints', label: 'Drawings & Prints', color: '#8d9db3'},
    {key: 'Media and Performance', label: 'Media & Performance', color: '#4f7a8a'},
    {key: 'Painting & Sculpture', label: 'Painting & Sculpture', color: '#b8ad98'},
    {key: 'Photography', label: 'Photography', color: '#7a7a7a'},
    {key: 'other', label: 'Other', color: '#cfcfcf'},
  ]
  var deptOf = d => DEPTS.some(e => e.key == d) ? d : 'other'
  var colorOf = k => DEPTS.find(e => e.key == k).color

  window.views['acquisitions'] = function(sel, data){
    var root = sel.append('div').attr('class', 'v-acq')
    root.append('h3').text('What MoMA collected, and when it was made')
    var controls = root.append('div').attr('class', 'acq-controls')
    var chartSel = root.append('div').attr('class', 'acq-chart').st({position: 'relative'})
    var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

    fetch(kwUrl).then(r => r.json()).then(kwData => draw(kwData)).catch(e => {
      console.warn('acquisitions.json missing', e); draw({works: []})
    })

    function draw(kwData){
      var showById = {}
      data.shows.forEach(s => showById[s.id] = s)
      var byId = {}
      function get(id){ return byId[id] = byId[id] || {id: id, core: false, other: false, kw: false} }

      data.shows.forEach(s => {
        if (!s.is_dataviz && s.fit != 'core') return
        var flag = s.fit == 'core' ? 'core' : 'other'
        s.work_ids.forEach(id => get(id)[flag] = true)
      })
      Object.keys(byId).forEach(id => {
        var w = data.works[id], d = byId[id]
        d.title = w.title; d.artist = w.artist_display; d.made = w.year_made; d.acq = w.year_acquired
        d.dept = deptOf(w.department); d.url = w.in_collection && w.url
        d.shows = w.shows || []
      })
      kwData.works.forEach(r => {
        var d = get(r.id)
        d.kw = r.kw
        if (d.title) return
        var w = data.works[r.id]
        d.title = r.title; d.artist = r.artist; d.made = r.year_made; d.acq = r.year_acquired
        d.dept = deptOf(r.department); d.url = r.url; d.shows = (w && w.shows) || []
      })
      var all = d3.values(byId).filter(d => d.acq)
      all.forEach(d => {
        d.fd = d.shows.indexOf('5926') > -1
        d.jit = Math.random()
      })

      var state = {core: true, other: false, kw: true, fd: false}
      var SETS = [
        {key: 'core', label: 'Core data-vis shows'},
        {key: 'other', label: 'Other data-vis shows'},
        {key: 'kw', label: 'Keyword match'},
      ]
      var setRow = controls.append('div').attr('class', 'acq-row')
      setRow.append('span').attr('class', 'acq-lbl').text('Works in')
      var setBtns = setRow.appendMany('button', SETS).text(d => d.label)
        .on('click', d => {
          state[d.key] = !state[d.key]
          if (!state.core && !state.other && !state.kw) state[d.key] = true
          render()
        })
      var fdBtn = setRow.append('button').attr('class', 'acq-fd').text('Mark Full Disclosure')
        .on('click', () => { state.fd = !state.fd; render() })
      var countSel = setRow.append('span').attr('class', 'acq-count')

      // layout
      var availWidth = Math.min(chartSel.node().getBoundingClientRect().width || 1000, 1000)
      var isMobile = availWidth < 600
      var barH = isMobile ? 150 : 190, gap = 34, scatH = isMobile ? 260 : 330
      var c = d3.conventions({sel: chartSel, totalWidth: availWidth, height: barH + gap + scatH,
        margin: {top: 14, right: isMobile ? 10 : 18, bottom: 30, left: 44}})
      var x0 = 1929, x1 = 2027
      c.x = d3.scaleLinear().domain([x0, x1]).range([0, c.width])
      var bw = c.x(x0 + 1) - c.x(x0)
      var yBar = d3.scaleLinear().range([barH, 0])
      var yMin = 1850
      var yMade = d3.scaleLinear().domain([yMin, x1]).range([barH + gap + scatH, barH + gap])

      var gBar = c.svg.append('g'), gScat = c.svg.append('g')

      // panel chrome
      gBar.append('rect.panel').at({width: c.width, height: barH, fill: '#EAECED'})
      gScat.append('rect.panel').at({y: barH + gap, width: c.width, height: scatH, fill: '#EAECED'})
      var barGrid = gBar.append('g.grid'), barAxis = gBar.append('g.axis')
      var xTicks = d3.range(1930, 2030, isMobile ? 20 : 10)
      ;[gBar, gScat].forEach((g, i) => {
        g.append('g.grid').appendMany('line', xTicks)
          .at({x1: c.x, x2: c.x, y1: i ? barH + gap : 0, y2: i ? barH + gap + scatH : barH, stroke: '#fff'})
      })
      gScat.append('g.grid').appendMany('line', d3.range(1860, 2030, 20))
        .at({x1: 0, x2: c.width, y1: yMade, y2: yMade, stroke: '#fff'})
      gScat.append('g.axis').appendMany('text', d3.range(1860, 2030, 20))
        .at({x: -6, y: d => yMade(d), dy: '.33em', textAnchor: 'end'}).text(d => d)
      gScat.append('text.axis-title').at({x: -6, y: barH + gap - 6, textAnchor: 'end'}).text('Made')
      gScat.append('text.axis-title').at({x: -6, y: barH + gap + scatH - 2, dy: '.33em', textAnchor: 'end', fill: '#888'}).text('earlier')
      c.svg.append('g.axis').translate([0, c.height]).appendMany('text', xTicks)
        .at({x: c.x, y: 16, textAnchor: 'middle'}).text(d => d)
      c.svg.append('text.axis-title').at({x: c.width, y: c.height + 28, textAnchor: 'end'}).text('Year acquired →')

      // made-the-year-acquired diagonal
      var diag = [Math.max(x0, yMin), x1]
      gScat.append('line').at({x1: c.x(diag[0]), y1: yMade(diag[0]), x2: c.x(diag[1]), y2: yMade(diag[1]),
        stroke: '#999', strokeDasharray: '3 3', strokeWidth: 1})
      gScat.append('text.annot').at({x: c.x(1946), y: yMade(1946), dy: -6, transform: 'rotate(' + diagAngle() + ',' + c.x(1946) + ',' + yMade(1946) + ')'})
        .text(isMobile ? 'made = acquired' : 'made the year it was acquired')
      function diagAngle(){
        return Math.atan2(yMade(2000) - yMade(1950), c.x(2000) - c.x(1950)) * 180 / Math.PI
      }

      var barsG = gBar.append('g'), labelsG = gBar.append('g')
      var dotsG = gScat.append('g'), medG = gScat.append('g')
      var hoverG = c.svg.append('g')
      var hoverRect = hoverG.append('rect').at({y: 0, width: bw, height: c.height, fill: 'none', stroke: '#000', strokeWidth: 1}).st({opacity: 0})

      function inSet(d){ return (state.core && d.core) || (state.other && d.other) || (state.kw && d.kw) }

      function render(){
        setBtns.classed('active', d => state[d.key])
        fdBtn.classed('active', state.fd)
        var works = all.filter(inSet)
        countSel.text(d3.format(',')(works.length) + ' works acquired')

        var years = d3.range(x0, x1).map(year => {
          var ws = works.filter(d => d.acq == year)
          var y = 0
          var segs = DEPTS.map(e => {
            var n = ws.filter(d => d.dept == e.key).length
            var s = {year, dept: e.key, n, y0: y, y1: y + n}
            y += n
            return s
          })
          var made = ws.map(d => d.made).filter(d => d)
          return {year, ws, n: ws.length, segs, made, med: made.length ? d3.median(made) : null}
        })
        // 5-year centered median of year made, needs 5+ works in the window
        years.forEach((d, i) => {
          var win = d3.merge(years.slice(Math.max(0, i - 2), i + 3).map(e => e.made))
          d.roll = d.n && win.length >= 5 ? d3.median(win) : null
        })
        // cap the bar scale so one huge year doesn't flatten the rest; clipped bars get their total printed
        var ns = years.map(d => d.n).sort(d3.descending)
        var cap = Math.max(ns[1] * 1.3, 10)
        yBar.domain([0, Math.min(ns[0], cap)]).nice(4)
        var yTop = yBar.domain()[1]

        barGrid.html('').appendMany('line', yBar.ticks(4))
          .at({x1: 0, x2: c.width, y1: yBar, y2: yBar, stroke: '#fff'})
        barAxis.html('').appendMany('text', yBar.ticks(4))
          .at({x: -6, y: yBar, dy: '.33em', textAnchor: 'end'}).text(d => d)
        barAxis.append('text.axis-title').at({x: -6, y: -14, textAnchor: 'end'}).text('Works')

        var segs = d3.merge(years.map(d => d.segs)).filter(d => d.n)
        barsG.html('').appendMany('rect', segs)
          .at({x: d => c.x(d.year) + .5, width: Math.max(1, bw - 1), y: d => yBar(Math.min(yTop, d.y1)), height: d => Math.max(0, yBar(Math.min(yTop, d.y0)) - yBar(Math.min(yTop, d.y1))),
            fill: d => colorOf(d.dept)})

        barsG.appendMany('text.annot', years.filter(d => d.n > yTop))
          .at({x: d => c.x(d.year) + bw / 2, y: 0, dy: -4, textAnchor: 'middle'}).text(d => d.n)
        barsG.appendMany('path', years.filter(d => d.n > yTop))
          .at({d: d => 'M' + (c.x(d.year) - 1) + ',7 l' + (bw + 2) + ',-4 v3 l' + (-bw - 2) + ',4z', fill: '#EAECED'})

        // direct department labels at each department's peak year
        var placed = []
        labelsG.html('')
        DEPTS.forEach(e => {
          var best = d3.max(years, d => d.segs.find(s => s.dept == e.key).n)
          if (!best || best < Math.max(3, yBar.domain()[1] * .06)) return
          var yr = years.find(d => d.segs.find(s => s.dept == e.key).n == best)
          var s = yr.segs.find(s => s.dept == e.key)
          var right = yr.year < 1990
          var bx = c.x(yr.year) + (right ? bw : 0)
          var lx = bx + (right ? 14 : -14)
          var segY = yBar(Math.min(yTop, (s.y0 + s.y1) / 2))
          var ly = Math.max(10, Math.min(barH - 4, segY - 10))
          while (placed.some(p => Math.abs(p - ly) < 13)) ly += 13
          placed.push(ly)
          labelsG.append('path').at({d: 'M' + bx + ',' + segY + 'L' + (lx + (right ? -2 : 2)) + ',' + ly,
            stroke: '#000', strokeWidth: .7, fill: 'none'})
          labelsG.append('text.annot').at({x: lx, y: ly, dy: '.33em', textAnchor: right ? 'start' : 'end', fill: e.color})
            .text(e.label)
        })

        // year made dots
        var dots = dotsG.html('').appendMany('circle', works.filter(d => d.made))
          .at({cx: d => c.x(d.acq) + 1 + d.jit * (bw - 2), cy: d => yMade(Math.max(yMin, d.made)), r: isMobile ? 2 : 2.4,
            fill: d => colorOf(d.dept), fillOpacity: .55,
            stroke: d => state.fd && d.fd ? '#000' : 'none', strokeWidth: 1.2})
          .st({cursor: d => d.url ? 'pointer' : 'default'})
          .on('mouseover', d => showWork(d))
          .on('mousemove', moveTip)
          .on('mouseout', hide)
          .on('click', d => { if (d.url) window.open(d.url, '_blank', 'noopener') })
        if (state.fd) dots.filter(d => d.fd).raise()

        // median year made
        var medPts = years.filter(d => d.roll != null)
        var line = d3.line().x(d => c.x(d.year) + bw / 2).y(d => yMade(Math.max(yMin, d.roll))).defined(d => d.roll != null)
        medG.html('').append('path').at({d: line(years), fill: 'none', stroke: '#000', strokeWidth: 1.5})
        medG.appendMany('circle', medPts.filter((d, i) => !years[d.year - x0 - 1] || years[d.year - x0 - 1].roll == null))
          .at({cx: d => c.x(d.year) + bw / 2, cy: d => yMade(Math.max(yMin, d.roll)), r: 1.6, fill: '#000'})
        var lastMed = medPts[medPts.length - 1]
        if (lastMed){
          medG.append('text.annot').at({x: c.x(lastMed.year) + bw / 2, y: yMade(lastMed.roll) + 44, textAnchor: 'end'})
            .text('median year made, 5-yr window')
          medG.append('path').at({d: 'M' + (c.x(lastMed.year) + bw / 2 - 2) + ',' + (yMade(lastMed.roll) + 32) + 'v-26', stroke: '#000', strokeWidth: .7})
        }

        // year hover columns over the bar panel
        hoverG.selectAll('rect.hit').remove()
        hoverG.appendMany('rect.hit', years).at({x: d => c.x(d.year), width: bw, y: 0, height: barH, fill: 'rgba(0,0,0,0)'})
          .on('mouseover', d => showYear(d))
          .on('mousemove', moveTip)
          .on('mouseout', () => { hide(); dots.at({fillOpacity: .55}); hoverRect.st({opacity: 0}) })

        function showYear(d){
          hoverRect.at({x: c.x(d.year)}).st({opacity: 1})
          dots.at({fillOpacity: w => w.acq == d.year ? .95 : .12})
          var rows = d.segs.filter(s => s.n).reverse().map(s =>
            '<div><span style="color:' + colorOf(s.dept) + '">■</span> ' + DEPTS.find(e => e.key == s.dept).label + ' <b>' + s.n + '</b></div>').join('')
          var top = d.ws.slice().sort((a, b) => (b.made || 0) - (a.made || 0)).slice(0, 4)
            .map(w => '<div class="tt-desc">' + esc(w.title) + (w.made ? ' (' + w.made + ')' : '') + '</div>').join('')
          tooltip.html('<div class="tt-title">' + d.year + ': ' + d.n + ' works</div>' + rows +
            (d.med != null ? '<div class="tt-desc">median year made ' + Math.round(d.med) + '</div>' : '') +
            (top ? '<div class="tt-sub">newest</div>' + top : ''))
          tooltip.classed('tooltip-hidden', false)
        }
      }

      function showWork(d){
        var shows = d.shows.map(id => showById[id]).filter(s => s && (s.is_dataviz || s.fit == 'core'))
          .map(s => esc(s.title) + ' (' + s.year + ')')
        tooltip.html('<div class="tt-title">' + esc(d.title || 'Untitled') + '</div>' +
          '<div>' + esc(d.artist || '') + '</div>' +
          '<div class="tt-desc">made ' + (d.made || '?') + ' · acquired ' + d.acq + ' · ' + esc(DEPTS.find(e => e.key == d.dept).label) + '</div>' +
          (shows.length ? '<div class="tt-sub">shows</div><div class="tt-desc">' + shows.join('<br>') + '</div>' : '') +
          (d.kw ? '<div class="tt-desc">keyword: ' + esc(d.kw) + '</div>' : '') +
          (d.url ? '<div class="tt-open">click for moma.org</div>' : ''))
        tooltip.classed('tooltip-hidden', false)
      }
      function moveTip(){
        var e = d3.event, tw = tooltip.node().offsetWidth
        var x = e.pageX + 14
        if (x + tw > window.scrollX + document.documentElement.clientWidth - 8) x = e.pageX - tw - 14
        tooltip.st({left: Math.max(4, x), top: e.pageY + 12})
      }
      function hide(){ tooltip.classed('tooltip-hidden', true) }
      function esc(s){ return String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }

      render()
    }
  }
})()
