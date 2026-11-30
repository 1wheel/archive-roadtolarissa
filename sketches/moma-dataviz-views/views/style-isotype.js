// style-isotype: Neurath/Arntz homage. Rows of repeated pictograms, one symbol = N works,
// per data-vis show (or per decade of shows), split by maker role or by the work's age at the show.
window.views = window.views || {}
window.views['style-isotype'] = function(sel, data){
  var works = data.works, artists = data.artists
  var FD = '5926', RED = '#c6362c', BLUE = '#2b5c8a', OCHRE = '#d9a428', GREEN = '#4f7d4a', BLACK = '#1a1a1a', GREY = '#a59d8c'
  var state = {rows: 'show', sym: 'role', per: 5, set: 'core'}

  // 20x20 pictograms, solid silhouettes
  var GLYPH = {
    designer: 'M2 18V2L18 18Z M5 15H11L5 9Z',
    artist: 'M13 2L18 7L10 15L5 10Z M4 11L9 16C7.5 19 3.5 19.5 1 19C0.5 16.5 1 12.5 4 11Z',
    journalist: 'M1 3H19V18H1Z M3 5.5H17V8.5H3Z M3 10.5H17V12H3Z M3 13.8H12V15.3H3Z',
    academic: 'M10 2L19.5 6.5L10 11L0.5 6.5Z M4.5 9.5L10 12.2L15.5 9.5V14.5C13 17 7 17 4.5 14.5Z M17 7.5H18.3V14H17Z',
    company: 'M1 18V9L6 12V9L11 12V9L15 11.5V2H18.5V18Z',
    studio: 'M2.9 4.3a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0Z M11.9 4.3a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0Z M1.5 18V10.5C1.5 8 9.5 8 9.5 10.5V18Z M10.5 18V10.5C10.5 8 18.5 8 18.5 10.5V18Z',
    unknown: 'M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0Z',
    work: 'M2 3H18V17H2Z M4.5 14.5L8.5 8L11.5 12L13.5 9.5L16 14.5Z'
  }
  var ROLE = [
    {key: 'designer', label: 'Designer', color: BLUE},
    {key: 'artist', label: 'Artist', color: BLACK},
    {key: 'studio', label: 'Studio', color: OCHRE},
    {key: 'academic', label: 'Lab / academic', color: GREEN},
    {key: 'company', label: 'Company', color: '#6b5b45'},
    {key: 'journalist', label: 'Newsroom', color: RED},
    {key: 'unknown', label: 'Unknown', color: GREY}
  ]
  var AGE = [
    {key: 'a0', label: 'Made ≤5 yrs before', color: RED, glyph: 'work'},
    {key: 'a1', label: '6–20 yrs', color: OCHRE, glyph: 'work'},
    {key: 'a2', label: '21+ yrs', color: BLACK, glyph: 'work'},
    {key: 'a3', label: 'Year unknown', color: GREY, glyph: 'work'}
  ]

  function roleOf(w){
    var rs = (w.artists || []).map(k => artists[k] && artists[k].role_guess).filter(Boolean)
    if (rs.indexOf('journalist-newsroom') > -1) return 'journalist'
    var r = rs[0]
    if (!r) return 'unknown'
    if (r == 'academic-lab' || r == 'scientist') return 'academic'
    return GLYPH[r] ? r : 'unknown'
  }
  function ageOf(w, year){
    if (!w.year_made || !year) return 'a3'
    var a = year - w.year_made
    return a <= 5 ? 'a0' : a <= 20 ? 'a1' : 'a2'
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function shortTitle(t){ t = t.split(/: | \(/)[0]; return t.length > 34 ? t.slice(0, 32) + '…' : t }

  var allShows = data.shows.filter(s => s.is_dataviz && s.n_works > 0 && s.year)

  sel.html('').classed('iso', true)
  sel.append('h3').text('Data-vis shows, counted in works')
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
  toggle('Rows', 'rows', [['show', 'Shows'], ['decade', 'Decades']])
  toggle('Shows', 'set', [['core', 'Core'], ['all', 'All data-vis']])
  toggle('Symbol', 'sym', [['role', 'Maker'], ['age', 'Age at show']])
  toggle('1 symbol =', 'per', [[5, '5 works'], [10, '10 works']])

  var key = sel.append('div.key')
  var chart = sel.append('div.chart')
  var foot = sel.append('div.foot')

  var tt = d3.select('body').selectAll('.iso-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip iso-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, ttw = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 14})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  function buildRows(){
    var shows = allShows.filter(s => state.set == 'all' || s.fit == 'core')
    var cats = state.sym == 'role' ? ROLE : AGE
    function tally(items){
      var by = {}
      items.forEach(d => {
        var k = state.sym == 'role' ? roleOf(d.w) : ageOf(d.w, d.year)
        ;(by[k] = by[k] || []).push(d)
      })
      return cats.filter(c => by[c.key]).map(c => ({cat: c, items: by[c.key]}))
    }
    if (state.rows == 'show'){
      return shows.map(s => {
        var items = s.work_ids.filter(id => works[id]).map(id => ({id: id, w: works[id], year: s.year}))
        return {key: s.id, yr: s.year, label: shortTitle(s.title), full: s.title, url: s.url, n: items.length,
          complete: s.list_complete, fd: s.id == FD, groups: tally(items)}
      })
    }
    var byDec = d3.nestBy(shows, s => Math.floor(s.year / 10) * 10).sort((a, b) => a.key - b.key)
    return byDec.map(g => {
      var seen = {}, items = []
      g.sort((a, b) => a.year - b.year).forEach(s => s.work_ids.forEach(id => {
        if (seen[id] || !works[id]) return
        seen[id] = 1
        items.push({id: id, w: works[id], year: s.year})
      }))
      return {key: g.key, yr: g.key + 's', label: g.length + (g.length == 1 ? ' show' : ' shows'),
        full: g.map(s => s.title).join(' · '), n: items.length,
        complete: g.every(s => s.list_complete), fd: g.some(s => s.id == FD), groups: tally(items)}
    })
  }

  function render(){
    hideTT()
    var cats = state.sym == 'role' ? ROLE : AGE
    key.html('').appendMany('span', cats).each(function(c){
      var s = d3.select(this)
      s.append('svg').at({width: 14, height: 14, viewBox: '0 0 20 20'})
        .append('path').at({d: GLYPH[c.glyph || c.key], fill: c.color, 'fill-rule': 'evenodd'})
      s.append('span').text(c.label)
    })

    var rows = buildRows()
    var W = chart.node().clientWidth || 960
    var narrow = W < 620
    var S = narrow ? 12 : 14, P = S + 3
    var labelW = narrow ? 0 : 242, numW = 44
    var perLine = Math.max(8, Math.floor((W - labelW - numW) / P))

    var y = 0
    rows.forEach(r => {
      var sym = [], col = 0
      r.groups.forEach(g => {
        var full = Math.floor(g.items.length / state.per), rem = g.items.length / state.per - full
        for (var i = 0; i < full + (rem > 0.001 ? 1 : 0); i++){
          sym.push({g: g, frac: i < full ? 1 : rem, i: col++})
        }
      })
      r.sym = sym
      r.lines = Math.max(1, Math.ceil(sym.length / perLine))
      r.top = y + (narrow ? 15 : 0)
      sym.forEach(d => { d.x = labelW + (d.i % perLine) * P; d.y = Math.floor(d.i / perLine) * P })
      r.symEnd = sym.length ? labelW + (r.lines > 1 ? perLine : sym.length) * P : labelW
      y = r.top + r.lines * P + 5
    })

    chart.html('')
    var svg = chart.append('svg').at({width: W, height: y})
    var defs = svg.append('defs')
    var clipId = 'iso-clip-'
    // fractional symbols are cut from the right, as in Isotype
    var fracs = {}
    rows.forEach(r => r.sym.forEach(d => { if (d.frac < 1) fracs[Math.round(d.frac * 20)] = 1 }))
    Object.keys(fracs).forEach(f => defs.append('clipPath').at({id: clipId + f})
      .append('rect').at({x: 0, y: 0, width: Math.max(1, +f), height: 20}))

    var row = svg.appendMany('g.row', rows).translate(d => [0, d.top]).classed('fd', d => d.fd)
    row.filter((d, i) => i).append('line.rule').at({x1: 0, x2: W, y1: narrow ? -19 : -3, y2: narrow ? -19 : -3})

    var lbl = row.each(function(d){
        var p = d3.select(this)
        if (d.url) p = p.append('a').at({href: d.url, target: '_blank', rel: 'noopener'})
        p.append('text.lbl')
      }).selectAll('text.lbl')
      .at({x: 0, y: narrow ? -4 : S - 2})
      .on('mousemove', d => showTT('<b>' + esc(d.full) + '</b>'))
      .on('mouseout', hideTT)
    lbl.append('tspan.yr').text(d => d.yr + '  ')
    lbl.append('tspan').text(d => d.label)

    row.append('text.num').classed('partial', d => !d.complete)
      .at({x: d => d.symEnd + 4, y: d => (d.lines - 1) * P + S - 2})
      .text(d => (d.complete ? '' : '≥') + d.n)

    row.appendMany('g.sym', d => d.sym)
      .translate(d => [d.x, d.y])
      .each(function(d){
        var g = d3.select(this).append('g').at({transform: 'scale(' + S / 20 + ')'})
        if (d.frac < 1) g.at({'clip-path': 'url(#' + clipId + Math.round(d.frac * 20) + ')'})
        g.append('rect').at({width: 20, height: 20, fill: 'transparent'})
        g.append('path').at({d: GLYPH[d.g.cat.glyph || d.g.cat.key], fill: d.g.cat.color, 'fill-rule': 'evenodd'})
      })
      .on('mousemove', function(d){
        var r = d3.select(this.parentNode).datum()
        var its = d.g.items.slice().sort((a, b) => (b.w.year_made || 0) - (a.w.year_made || 0))
        var list = its.slice(0, 6).map(e => esc(e.w.title.length > 60 ? e.w.title.slice(0, 58) + '…' : e.w.title) + ' <span class="m">' +
          esc((e.w.artist_display || '').split(',').slice(0, 2).join(',')) + (e.w.year_made ? ', ' + e.w.year_made : '') + '</span>').join('<br>')
        showTT('<b>' + esc(r.yr + ' ' + r.label) + '</b><br>' + esc(d.g.cat.label) + ': ' + its.length +
          ' of ' + (r.complete ? '' : '≥') + r.n + ' works<br>' + list + (its.length > 6 ? '<br><span class="m">+' + (its.length - 6) + ' more</span>' : ''))
      })
      .on('mouseout', hideTT)

    foot.text('Each symbol = ' + state.per + ' works · ≥ = known works, list incomplete')
  }

  render()
  var lastW = chart.node().clientWidth
  window.addEventListener('resize', () => {
    var w = chart.node().clientWidth
    if (w != lastW){ lastW = w; render() }
  })
}
