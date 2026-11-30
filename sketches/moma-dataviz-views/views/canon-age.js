// canon-age: each data-vis show (x = show year) with its works as dots at year made (y),
// a tick at each show's median, and a lower panel with median work age (or the share of
// works already shown in an earlier data-vis show). Full Disclosure (5926) is highlighted.
window.views = window.views || {}
window.views['canon-age'] = function(sel, data){
  var FD = '5926', NAVY = '#1d3557', GRAY = '#a9b0b7', Y0 = 1850, YEAR_NOW = 2026

  var works = data.works
  var allShows = data.shows.filter(s => s.is_dataviz).map(s => {
    var seen = {}
    var ws = s.work_ids.filter(id => {
      var w = works[id]
      if (!w || !w.year_made || seen[id]) return false
      return seen[id] = true
    }).map(id => ({id: id, w: works[id], made: works[id].year_made}))
    return {s: s, id: s.id, year: s.year, title: s.title, fit: s.fit, ws: ws}
  }).filter(d => d.ws.length)

  var state = {set: 'all', color: 'fd', lower: 'age'}

  sel.html('').classed('canon-age', true)
  sel.append('h3').text('How old is the canon?')
  var controls = sel.append('div.controls')
  function toggle(label, key, opts){
    var ctl = controls.append('div.ctl')
    ctl.append('span.ctl-label').text(label)
    var g = ctl.append('div.toggle')
    g.appendMany('button', opts).text(d => d[1])
      .classed('on', d => state[key] == d[0])
      .on('click', d => {
        state[key] = d[0]
        g.selectAll('button').classed('on', e => state[key] == e[0])
        render()
      })
  }
  toggle('Shows', 'set', [['all', 'All data-vis'], ['core', 'Core']])
  toggle('Color', 'color', [['fd', 'Full Disclosure'], ['repeat', 'Shown before']])
  toggle('Lower chart', 'lower', [['age', 'Median age'], ['repeat', '% shown before']])

  var chartSel = sel.append('div.chart')
  var tt = d3.select('body').selectAll('.canon-age-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip canon-age-tt tooltip-hidden').merge(tt)

  function hash(str){
    var h = 2166136261
    for (var i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) }
    return ((h >>> 0) % 10000) / 10000
  }
  function median(a){
    a = a.slice().sort(d3.ascending)
    return a.length ? d3.quantile(a, .5) : null
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }

  function render(){
    var shows = allShows.filter(d => state.set == 'all' || d.fit == 'core' || d.id == FD)

    // "shown before" = work appeared in an earlier show in the current set (shows are sorted by start)
    var firstIdx = {}
    shows.forEach((d, i) => d.ws.forEach(e => { if (!(e.id in firstIdx)) firstIdx[e.id] = i }))
    shows.forEach((d, i) => {
      d.ws.forEach(e => {
        e.show = d
        e.age = d.year - e.made
        e.repeat = firstIdx[e.id] < i
        e.jit = (hash(e.id + '|' + d.id) - .5) * .7
      })
      d.medMade = median(d.ws.map(e => e.made))
      d.medAge = d.year - d.medMade
      d.pctRepeat = d3.mean(d.ws, e => e.repeat ? 1 : 0)
      d.nRepeat = d.ws.filter(e => e.repeat).length
    })
    var dots = d3.merge(shows.map(d => d.ws))
    var byWork = d3.nest().key(d => d.id).object(dots)

    chartSel.html('')
    var totalWidth = Math.min(1000, chartSel.node().getBoundingClientRect().width || 1000)
    var narrow = totalWidth < 560
    var margin = {left: narrow ? 34 : 44, right: narrow ? 8 : 14, top: 10, bottom: 26}
    var hTop = narrow ? 320 : 440, gap = 44, hBot = narrow ? 130 : 170

    var c = d3.conventions({sel: chartSel, totalWidth: totalWidth, height: hTop + gap + hBot, margin: margin})
    var x = d3.scaleLinear().domain([1934, YEAR_NOW + 2.5]).range([0, c.width])
    var y = d3.scaleLinear().domain([Y0, YEAR_NOW]).range([hTop, 0])
    var lowerAge = state.lower == 'age'
    var yb = lowerAge
      ? d3.scaleLinear().domain([0, Math.max(60, d3.max(shows, d => d.medAge))]).nice().range([hBot, 0])
      : d3.scaleLinear().domain([0, 1]).range([hBot, 0])

    var top = c.svg.append('g')
    var bot = c.svg.append('g').translate([0, hTop + gap])

    // ggplot chrome
    function chrome(g, h, yScale, yTicks, yFmt){
      g.append('rect.bg-rect').at({width: c.width, height: h, fill: '#EAECED'})
      var xt = x.ticks(narrow ? 5 : 10)
      g.appendMany('path.grid', xt).at({d: d => 'M' + x(d) + ',0V' + h})
      g.appendMany('path.grid', yTicks).at({d: d => 'M0,' + yScale(d) + 'H' + c.width})
      g.append('g.axis').translate([0, h])
        .call(d3.axisBottom(x).tickValues(xt).tickFormat(d3.format('d')).tickSize(0).tickPadding(6))
      g.append('g.axis')
        .call(d3.axisLeft(yScale).tickValues(yTicks).tickFormat(yFmt).tickSize(0).tickPadding(5))
      g.selectAll('.domain').remove()
    }
    chrome(top, hTop, y, d3.range(Y0, 2030, narrow ? 50 : 25), d => d == Y0 ? '≤' + Y0 : d)
    chrome(bot, hBot, yb, yb.ticks(4), lowerAge ? (d => d) : d3.format('.0%'))

    var clip = 'canon-age-clip'
    top.append('clipPath').attr('id', clip).append('rect').at({width: c.width, height: hTop})

    // age isolines: made = show year - k
    var iso = top.append('g').attr('clip-path', 'url(#' + clip + ')')
    var isoAges = [0, 25, 50, 100]
    iso.appendMany('path.iso', isoAges).at({
      d: k => 'M' + x(1934) + ',' + y(1934 - k) + 'L' + x(YEAR_NOW + 1) + ',' + y(YEAR_NOW + 1 - k),
    })
    var labX = narrow ? 1950 : 1942
    top.appendMany('text.iso-label', isoAges.filter(k => y(labX - k) < hTop - 14))
      .translate(k => [x(labX), y(labX - k)])
      .at({dy: -4, transform: function(k){
        var ang = Math.atan2(y(labX + 10 - k) - y(labX - k), x(labX + 10) - x(labX)) * 180 / Math.PI
        return 'translate(' + x(labX) + ',' + y(labX - k) + ') rotate(' + ang + ')'
      }})
      .text(k => k == 0 ? 'made in the show year' : k + ' years old')

    // dots
    function colorOf(e){
      if (state.color == 'fd') return e.show.id == FD ? NAVY : GRAY
      return e.repeat ? NAVY : GRAY
    }
    var ordered = dots.slice().sort((a, b) => (colorOf(a) == NAVY) - (colorOf(b) == NAVY))
    var r = narrow ? 1.8 : 2.3
    var dotSel = top.append('g').appendMany('circle.dot', ordered).at({
      cx: e => x(e.show.year + .5 + e.jit),
      cy: e => y(Math.max(Y0, e.made)),
      r: r,
      fill: colorOf,
      fillOpacity: e => colorOf(e) == NAVY ? .85 : .5,
    })

    // median ticks per show
    var tickW = Math.max(5, x(1.2) - x(0))
    top.appendMany('path.med', shows).at({
      d: d => 'M' + (x(d.year + .5) - tickW / 2) + ',' + y(d.medMade) + 'h' + tickW,
      stroke: d => d.id == FD ? NAVY : '#222',
    })

    // link layer for hovered work
    var linkG = top.append('g.links')

    // Full Disclosure label
    var fd = shows.filter(d => d.id == FD)[0]
    if (fd){
      top.append('text.annotation').at({x: x(fd.year + .5) - 8, y: y(1880), textAnchor: 'end'})
        .text('Full Disclosure')
      top.append('text.annotation.light').at({x: x(fd.year + .5) - 8, y: y(1880) + 14, textAnchor: 'end'})
        .text('median made ' + Math.round(fd.medMade))
    }
    top.append('text.axis-title').at({x: 4, y: 12}).text('year made')

    // lower panel: one dot per show, line through shows with 5+ dated works
    var bval = d => lowerAge ? d.medAge : d.pctRepeat
    // line: all dated works in shows within +-2 years of each year, pooled (needs 10+ works)
    var yrs = d3.range(d3.min(shows, d => d.year), d3.max(shows, d => d.year) + 1).map(yr => {
      var pool = dots.filter(e => Math.abs(e.show.year - yr) <= 2)
      return {yr: yr, n: pool.length,
        v: pool.length < 10 ? null : lowerAge ? median(pool.map(e => e.age)) : d3.mean(pool, e => e.repeat ? 1 : 0)}
    })
    var line = d3.line().defined(d => d.v != null).x(d => x(d.yr + .5)).y(d => yb(d.v)).curve(d3.curveMonotoneX)
    bot.append('path.med-line').at({d: line(yrs)})
    var rs = d3.scaleSqrt().domain([0, 350]).range([0, narrow ? 7 : 10])
    bot.appendMany('circle.show-dot', shows.slice().sort((a, b) => b.ws.length - a.ws.length)).at({
      cx: d => x(d.year + .5), cy: d => yb(bval(d)),
      r: d => Math.max(1.8, rs(d.ws.length)),
      fill: d => d.id == FD ? NAVY : '#fff',
      stroke: d => d.id == FD ? NAVY : '#555',
      strokeOpacity: d => d.ws.length >= 5 ? 1 : .45,
    })
    bot.append('text.axis-title').at({x: 4, y: 12})
      .text((lowerAge ? (narrow ? 'median age, yrs' : 'median work age at show, years') : (narrow ? 'shown before' : 'share of works shown in an earlier data-vis show')))
    if (fd){
      bot.append('text.annotation').at({x: x(fd.year + .5) + rs(fd.ws.length) + 3, y: yb(bval(fd)) - rs(fd.ws.length) - 3, textAnchor: 'end'})
        .text(lowerAge ? Math.round(fd.medAge) + ' yrs' : d3.format('.0%')(fd.pctRepeat))
    }

    // hover: work dot -> tooltip + every appearance of that work
    function showTT(html){
      tt.html(html).classed('tooltip-hidden', false)
      var e = d3.event, ttn = tt.node().getBoundingClientRect()
      var px = e.pageX + 14, py = e.pageY + 14
      if (px + ttn.width > window.scrollX + document.documentElement.clientWidth - 8) px = e.pageX - ttn.width - 14
      tt.st({left: Math.max(4, px) + 'px', top: py + 'px'})
    }
    function hideTT(){
      tt.classed('tooltip-hidden', true)
      linkG.html('')
      dotSel.classed('faded', false)
    }
    dotSel.on('mouseover', function(e){
      var apps = byWork[e.id].slice().sort((a, b) => a.show.year - b.show.year)
      dotSel.classed('faded', o => o.id != e.id)
      linkG.html('')
      if (apps.length > 1) linkG.append('path.work-link').at({
        d: 'M' + apps.map(a => [x(a.show.year + .5 + a.jit), y(Math.max(Y0, a.made))]).join('L'),
      })
      linkG.appendMany('circle.hl', apps).at({cx: a => x(a.show.year + .5 + a.jit), cy: a => y(Math.max(Y0, a.made)), r: r + 2.5})
      var w = e.w
      showTT(
        '<div class="tt-show">' + esc(e.show.year + ' · ' + e.show.title) + '</div>' +
        '<div class="tt-title">' + esc(w.title || 'Untitled') + '</div>' +
        '<div>' + esc(w.artist_display) + '</div>' +
        '<div class="tt-num">made ' + esc(w.date || e.made) + ' · ' + e.age + ' yrs old at show</div>' +
        '<div class="tt-num">in ' + apps.length + ' data-vis show' + (apps.length == 1 ? '' : 's') +
          (apps.length > 1 ? ': ' + apps.map(a => a.show.year).join(', ') : '') + '</div>'
      )
    }).on('mouseout', hideTT)
      .on('click', e => { if (e.w.url) window.open(e.w.url, '_blank') })

    function showHover(d){
      dotSel.classed('faded', o => o.show !== d)
      showTT(
        '<div class="tt-show">' + d.year + (d.fit == 'core' ? ' · core' : '') + '</div>' +
        '<div class="tt-title">' + esc(d.title) + '</div>' +
        '<div class="tt-num">' + d.ws.length + ' dated works' + (d.s.n_works > d.ws.length ? ' of ' + d.s.n_works : '') + '</div>' +
        '<div class="tt-num">median made ' + Math.round(d.medMade) + ' · median age ' + Math.round(d.medAge) + ' yrs</div>' +
        '<div class="tt-num">' + d.nRepeat + ' (' + d3.format('.0%')(d.pctRepeat) + ') shown in an earlier data-vis show</div>'
      )
    }
    bot.selectAll('circle.show-dot').on('mouseover', showHover).on('mouseout', hideTT)
      .on('click', d => { if (d.s.url) window.open(d.s.url, '_blank') })
    top.selectAll('path.med').on('mouseover', showHover).on('mouseout', hideTT)
  }

  render()
  var lastW = 0
  window.addEventListener('resize', () => {
    var w = chartSel.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 30){ lastW = w; render() }
  })
}
