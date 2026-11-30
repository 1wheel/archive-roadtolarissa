// now: share of each recent (2008-2026) data-vis show's works made within N years of the show,
// then Full Disclosure's works stacked by year made, with the newest projects listed.
window.views = window.views || {}
window.views['now'] = function(sel, data){
  var FD = '5926', NAVY = '#1d3557', GRAY = '#b9bfc5', PANEL = '#EAECED'
  var works = data.works
  var state = {win: 5, unit: 'obj', set: 'all', list: 'all'}

  // a "project" = same credited artists + same year made (collapses print series)
  function projKey(w){ return (w.artists || []).slice().sort().join('|') + '@' + w.year_made }
  function units(ids){
    var seen = {}, out = []
    ids.forEach(id => {
      var w = works[id]
      if (!w || !w.year_made || seen[id]) return
      seen[id] = 1
      out.push({id: id, w: w})
    })
    if (state.unit == 'obj') return out
    return d3.nestBy(out, d => projKey(d.w)).map(g => ({id: g[0].id, w: g[0].w, n: g.length, members: g}))
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }

  var recent = data.shows.filter(s => s.is_dataviz && s.year >= 2008 && s.year <= 2026)

  sel.html('').classed('now-view', true)
  sel.append('h3').text('How new is the work?')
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
  toggle('Made within', 'win', [[5, '5 yrs'], [10, '10 yrs']])
  toggle('Count', 'unit', [['obj', 'Objects'], ['proj', 'Projects']])
  toggle('Shows', 'set', [['all', 'All data-vis'], ['core', 'Core']])
  toggle('Work lists', 'list', [['all', 'All'], ['complete', 'Complete only']])

  var top = sel.append('div.chart.now-shows')
  sel.append('div.now-sub').text('Full Disclosure, by year made')
  var strip = sel.append('div.chart.now-strip')
  var list = sel.append('div.now-list')

  var tt = d3.select('body').selectAll('.now-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip now-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, ttw = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  function width(){ return Math.min(1000, sel.node().getBoundingClientRect().width || 1000) }

  function render(){
    drawShows()
    drawStrip()
  }

  function drawShows(){
    var rows = recent.map(s => {
      var us = units(s.work_ids)
      var isNew = d => d.w.year_made >= s.year - state.win
      var nNew = us.filter(isNew).length
      return {s: s, n: us.length, nNew: nNew, share: us.length ? nNew / us.length : 0, us: us}
    }).filter(d => d.n >= 10 && (state.set == 'all' || d.s.fit == 'core') && (state.list == 'all' || d.s.list_complete))

    var W = width(), narrow = W < 560
    var labelW = narrow ? 150 : 300, rowH = 18
    var c = {width: W - labelW - 50, height: rows.length * rowH, margin: {left: labelW, right: 50, top: 22, bottom: 8}}
    top.html('')
    var svg = top.append('svg').at({width: W, height: c.height + c.margin.top + c.margin.bottom})
      .append('g').translate([c.margin.left, c.margin.top])

    var x = d3.scaleLinear().domain([0, 1]).range([0, c.width])
    var y = d3.scaleBand().domain(rows.map(d => d.s.id)).range([0, c.height]).paddingInner(.25)

    svg.append('rect').at({width: c.width, height: c.height, fill: PANEL, class: 'bg-rect'})
    var ticks = [0, .25, .5, .75, 1]
    svg.appendMany('line.grid', ticks).at({x1: x, x2: x, y1: 0, y2: c.height})
    svg.appendMany('text.axis-label', ticks).at({x: x, y: -7, textAnchor: 'middle'})
      .text(d => d3.format('.0%')(d))

    var row = svg.appendMany('g.row', rows).translate(d => [0, y(d.s.id)])
      .classed('fd', d => d.s.id == FD)
      .classed('partial', d => !d.s.list_complete)
      .on('mouseover', d => {
        var short = t => { t = t.replace(/\s*\(.*$/, ''); return t.length > 40 ? t.slice(0, 39).trim() + '…' : t }
        var seenT = {}, newest = d.us.slice().sort((a, b) => b.w.year_made - a.w.year_made)
          .filter(u => !seenT[short(u.w.title)] && (seenT[short(u.w.title)] = 1)).slice(0, 3)
        showTT(`<div class=tt-show>${d.s.year}</div><div class=tt-title>${esc(d.s.title)}</div>
          <div class=tt-num>${d.nNew} of ${d.n} ${state.unit == 'obj' ? 'objects' : 'projects'} made ${d.s.year - state.win} or later</div>
          <div class=tt-num>Newest: ${newest.map(u => esc(short(u.w.title)) + ' (' + u.w.year_made + ')').join('; ')}</div>
          <div class=tt-num>List: ${esc(d.s.list_source)}${d.s.list_complete ? '' : ' (partial)'}</div>`)
      })
      .on('mousemove', function(d){ d3.select(this).on('mouseover').call(this, d) })
      .on('mouseout', hideTT)
      .on('click', d => d.s.url && window.open(d.s.url, '_blank'))

    row.append('rect.hit').at({x: -labelW, width: labelW + c.width + 50, height: y.bandwidth(), fill: 'rgba(0,0,0,0)'})
    row.append('rect.bar').at({width: d => x(d.share), height: y.bandwidth(), fill: d => d.s.id == FD ? NAVY : GRAY})
    row.append('text.pct').at({x: d => x(d.share) + 4, y: y.bandwidth() / 2, dy: '.33em'})
      .text(d => d3.format('.0%')(d.share) + (d.s.list_complete ? '' : ' partial'))
    var maxChars = narrow ? 17 : 44
    row.append('text.show-label').at({x: -8, y: y.bandwidth() / 2, dy: '.33em', textAnchor: 'end'})
      .text(d => {
        var t = d.s.title.length > maxChars ? d.s.title.slice(0, maxChars - 1).trim() + '…' : d.s.title
        return d.s.year + '  ' + t
      })
  }

  function drawStrip(){
    var fd = data.shows.find(s => s.id == FD)
    var us = units(fd.work_ids)
    var cut = 2026 - state.win
    var Y0 = 1994, Y1 = 2026
    var W = width()
    var c = {width: W - 40, margin: {left: 20, right: 20, top: 8, bottom: 26}}
    var x = d3.scaleLinear().domain([Y0 - .5, Y1 + .5]).range([0, c.width])
    var colW = x(1) - x(0), sq = Math.max(4, Math.min(14, colW - 2))

    var byYear = d3.nestBy(us, d => d.w.year_made)
    var maxStack = d3.max(byYear, d => d.length)
    c.height = Math.max(60, maxStack * (sq + 2) + 8)

    strip.html('')
    var svg = strip.append('svg').at({width: W, height: c.height + c.margin.top + c.margin.bottom})
      .append('g').translate([c.margin.left, c.margin.top])
    svg.append('rect').at({width: c.width, height: c.height, fill: PANEL, class: 'bg-rect'})
    var ticks = d3.range(1995, 2026, 5).concat(x(2026) - x(2025) > 28 ? [2026] : [])
    svg.appendMany('line.grid', ticks).at({x1: x, x2: x, y1: 0, y2: c.height})
    svg.appendMany('text.axis-label', ticks).at({x: x, y: c.height + 16, textAnchor: 'middle'}).text(d => d)

    byYear.forEach(g => g.sort((a, b) => d3.ascending(a.w.artist_display, b.w.artist_display)))
    var cells = []
    byYear.forEach(g => g.forEach((d, i) => cells.push({d: d, year: +g.key, i: i})))

    svg.append('line.cut').at({x1: x(cut - .5), x2: x(cut - .5), y1: -4, y2: c.height})

    svg.appendMany('rect.cell', cells)
      .at({x: d => x(d.year) - sq / 2, y: d => c.height - 4 - (d.i + 1) * (sq + 2), width: sq, height: sq,
        fill: d => d.year >= cut ? NAVY : GRAY})
      .on('mouseover', d => {
        var w = d.d.w
        var extra = d.d.n > 1 ? `<div class=tt-num>${d.d.n} objects</div>` : ''
        showTT(`<div class=tt-show>${w.year_made}</div><div class=tt-title>${esc(w.title)}</div>
          <div>${esc(w.artist_display || '')}</div>${extra}`)
      })
      .on('mousemove', function(d){ d3.select(this).on('mouseover').call(this, d) })
      .on('mouseout', hideTT)
      .on('click', d => d.d.w.url && window.open(d.d.w.url, '_blank'))

    // newest projects list (always grouped, so series show once)
    var groups = d3.nestBy(fd.work_ids.map(id => ({id: id, w: works[id]})).filter(d => d.w && d.w.year_made), d => projKey(d.w))
      .filter(g => g[0].w.year_made >= cut)
      .sort((a, b) => b[0].w.year_made - a[0].w.year_made || d3.ascending(a[0].w.artist_display, b[0].w.artist_display))
    list.html('')
    var item = list.appendMany('div.item', groups)
    item.append('span.yr').text(g => g[0].w.year_made)
    item.append('span.who').text(g => g[0].w.artist_display || '')
    var t = item.append('span.what')
    t.each(function(g){
      var linked = g.find(d => d.w.url) || g[0]
      var title = linked.w.title.replace(/\s*\(.*$/, '')
      var el = d3.select(this)
      if (linked.w.url) el.append('a').at({href: linked.w.url, target: '_blank', rel: 'noopener'}).text(title)
      else el.text(title)
      if (g.length > 1) el.append('span.n').text(' ×' + g.length)
    })
  }

  render()
  var lastW = width()
  window.addEventListener('resize', () => {
    var w = width()
    if (w != lastW){ lastW = w; render() }
  })
}
