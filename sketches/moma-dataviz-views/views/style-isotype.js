// style-isotype: after Otto & Marie Neurath and Gerd Arntz, Isotype (Gesellschaft und Wirtschaft, 1930).
// One row per data-vis show, always 20 symbols = 100% of its works with known makers (1 symbol = 5%).
// The symbol counts how many makers the work credits (one figure, two, three to five, a crowd of six+), coloured by kind of maker.
// Rows are grouped: shows Paola Antonelli curated vs everyone else's; her shows split credit, the rest stay near 100% one name.
window.views = window.views || {}
window.views['style-isotype'] = function(sel, data){
  var works = data.works || {}, artists = data.artists || {}
  var FD = '5926', EM = '58'
  var PAPER = '#f2ecdf', RED = '#c23b2e', BLUE = '#2c5a87', OCHRE = '#d39b22', GREEN = '#4c7a45', BLACK = '#1c1c1c'
  var state = {set: 'core'}

  var SIZES = [
    {key: 1, label: 'one maker'},
    {key: 2, label: 'two'},
    {key: 3, label: 'three to five'},
    {key: 6, label: 'six or more'}
  ]
  var KINDS = [
    {key: 'artist', label: 'Artists', color: BLACK},
    {key: 'designer', label: 'Designers', color: BLUE},
    {key: 'studio', label: 'Studios & companies', color: OCHRE},
    {key: 'lab', label: 'Labs & scientists', color: GREEN},
    {key: 'news', label: 'Newsrooms', color: RED}
  ]

  // Arntz figure: round head apart from a tapered torso, two straight legs; cell is 24 x 20
  function person(cx, s, dy){
    dy = dy || 0
    function p(x, y){ return (cx + x * s).toFixed(2) + ' ' + (20 - (20 - y) * s + dy).toFixed(2) }
    var r = 2.55 * s, hy = 20 - (20 - 2.75) * s + dy
    return 'M' + (cx - r).toFixed(2) + ' ' + hy.toFixed(2) + 'a' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 1 0 ' + (2 * r).toFixed(2) + ' 0a' + r.toFixed(2) + ' ' + r.toFixed(2) + ' 0 1 0 ' + (-2 * r).toFixed(2) + ' 0Z' +
      'M' + p(-4.6, 6.0) + 'L' + p(4.6, 6.0) + 'L' + p(3.6, 12.9) + 'L' + p(-3.6, 12.9) + 'Z' +
      'M' + p(-3.5, 13.4) + 'L' + p(-0.5, 13.4) + 'L' + p(-0.5, 20) + 'L' + p(-3.5, 20) + 'Z' +
      'M' + p(0.5, 13.4) + 'L' + p(3.5, 13.4) + 'L' + p(3.5, 20) + 'L' + p(0.5, 20) + 'Z'
  }
  // back row (drawn first) and front row of figures for each team size
  var GLYPH = {
    1: {back: '', front: person(12, 1)},
    2: {back: '', front: person(7, .9) + person(17, .9)},
    3: {back: person(12, .8, -2.4), front: person(6.4, .82) + person(17.6, .82)},
    6: {back: person(4.6, .66, -3.4) + person(12, .66, -3.4) + person(19.4, .66, -3.4), front: person(8, .72) + person(16, .72)}
  }

  function sizeBin(n){ return n >= 6 ? 6 : n >= 3 ? 3 : n }
  function kindOf(w){
    var c = {}
    ;(w.artists || []).forEach(k => {
      var r = artists[k] && artists[k].role_guess
      var kk = r == 'journalist-newsroom' ? 'news' : r == 'academic-lab' || r == 'scientist' ? 'lab'
        : r == 'studio' || r == 'company' ? 'studio' : r == 'artist' ? 'artist' : 'designer'
      c[kk] = (c[kk] || 0) + 1
    })
    if (c.news) return 'news'
    var best = 'designer', bn = -1
    ;['lab', 'studio', 'designer', 'artist'].forEach(k => { if ((c[k] || 0) > bn){ bn = c[k] || 0; best = k } })
    return best
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function shortTitle(t){ t = String(t || '').split(/: | \(|—|\. /)[0]; return t.length > 32 ? t.slice(0, 30) + '…' : t }
  function isPA(s){ return (s.curators || []).some(c => /Paola Antonelli/.test(c)) }
  var BLOCKS = [{key: 'other', label: 'Other curators'}, {key: 'pa', label: 'Paola Antonelli'}]

  var shows = (data.shows || []).filter(s => s.is_dataviz && s.year && (s.work_ids || []).length && (s.fit == 'core' || s.fit == 'borderline'))

  // one row per show: works with >=1 credited maker, binned by (team size, maker kind), 20 cells by largest remainder
  function buildRows(){
    var list = shows.filter(s => s.fit == 'core' || (state.set == 'all' && (s.work_ids || []).length >= 30))
    return list.map(s => {
      var ws = (s.work_ids || []).map(id => works[id] ? Object.assign({id: id}, works[id]) : null).filter(Boolean)
      var credited = ws.filter(w => (w.artists || []).length)
      var cats = []
      SIZES.forEach(sz => KINDS.forEach(k => {
        var its = credited.filter(w => sizeBin(w.artists.length) == sz.key && kindOf(w) == k.key)
        if (its.length) cats.push({size: sz, kind: k, items: its, raw: its.length / credited.length * 20})
      }))
      cats.forEach(c => { c.n = Math.floor(c.raw) })
      var left = 20 - d3.sum(cats, c => c.n)
      cats.slice().sort((a, b) => (b.raw - b.n) - (a.raw - a.n)).slice(0, left).forEach(c => c.n++)
      var solo = credited.filter(w => w.artists.length == 1).length
      return {s: s, id: s.id, year: s.year, title: s.title, url: s.url, cats: cats, n: credited.length,
        uncredited: ws.length - credited.length, solo: credited.length ? solo / credited.length : 0,
        fd: s.id == FD, em: s.id == EM, complete: s.list_complete, block: isPA(s) ? 'pa' : 'other'}
    }).filter(r => r.n >= 5)
      .sort((a, b) => (a.block == 'pa') - (b.block == 'pa') || a.year - b.year)
  }

  sel.html('').classed('iso', true)
  var head = sel.append('div.iso-head')
  head.append('h3').text('One name or a team')
  head.append('div.iso-credit').text('after Otto & Marie Neurath and Gerd Arntz, Isotype, Gesellschaft und Wirtschaft, 1930')

  var controls = sel.append('div.controls')
  var tog = controls.append('div.toggle')
  tog.appendMany('button', [['core', 'Core shows'], ['all', '+ other data-vis shows, 30+ works']])
    .text(d => d[1]).classed('on', d => d[0] == state.set)
    .on('click', d => {
      state.set = d[0]
      tog.selectAll('button').classed('on', e => e[0] == state.set)
      render()
    })

  var key = sel.append('div.key')
  var kSize = key.append('div.key-row')
  kSize.appendMany('span', SIZES).each(function(sz){
    var s = d3.select(this), svg = s.append('svg').at({width: 26, height: 22, viewBox: '0 0 24 20'})
    if (GLYPH[sz.key].back) svg.append('path').at({d: GLYPH[sz.key].back, fill: BLACK})
    svg.append('path.front').at({d: GLYPH[sz.key].front, fill: BLACK, stroke: PAPER})
    s.append('span').text(sz.label)
  })
  var kKind = key.append('div.key-row')
  kKind.appendMany('span', KINDS).each(function(k){
    var s = d3.select(this)
    s.append('i').st({background: k.color})
    s.append('span').text(k.label)
  })

  var chart = sel.append('div.chart')
  var foot = sel.append('div.foot')

  var tt = d3.select('body').selectAll('.iso-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip iso-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, ttw = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + ttw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - ttw - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 16})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }

  function render(){
    hideTT()
    var rows = buildRows()
    var W = chart.node().clientWidth || 960
    var narrow = W < 640
    var numW = narrow ? 40 : 64
    var labelW = narrow ? 0 : 250
    var CW = Math.max(14, Math.min(34, Math.floor((W - labelW - numW - 8) / 20)))
    var CH = Math.round(CW * 20 / 24)
    var labH = narrow ? 17 : 0
    var rowH = labH + CH + (narrow ? 12 : 9)
    var top = 22, blockH = 30

    // freeze positions: block headers, cells, then labels
    var y = top, prevYear = null, prevBlock = null, breaks = [], heads = []
    rows.forEach(r => {
      if (r.block != prevBlock){
        var b = BLOCKS.find(b => b.key == r.block), br = rows.filter(e => e.block == r.block)
        heads.push({label: b.label, y: y + (heads.length ? 8 : 0), n: br.length, med: d3.median(br, e => e.solo)})
        y += blockH + (heads.length > 1 ? 8 : 0); prevBlock = r.block; prevYear = null
      }
      if (prevYear != null && prevYear < 2008 && r.year >= 2008){ breaks.push(y + 2); y += 8 }
      prevYear = r.year
      r.y = y
      var col = 0
      r.cells = []
      r.cats.forEach(c => { for (var j = 0; j < c.n; j++) r.cells.push({c: c, r: r, x: labelW + (col++) * CW}) })
      y += rowH
    })
    var H = y + 4

    chart.html('')
    var svg = chart.append('svg').at({width: W, height: H})

    var hd = svg.append('g.hd')
    hd.append('text').at({x: labelW, y: 12}).text('0')
    hd.append('text').at({x: labelW + 10 * CW, y: 12, 'text-anchor': 'middle'}).text('50%')
    hd.append('text').at({x: labelW + 20 * CW, y: 12, 'text-anchor': 'end'}).text('100%')
    hd.append('text').at({x: W, y: 12, 'text-anchor': 'end'}).text(narrow ? 'solo' : 'one name')

    breaks.forEach(by => {
      svg.append('line.break').at({x1: 0, x2: W, y1: by, y2: by})
      svg.append('text.brk').at({x: labelW - 6, y: by + 3.5, 'text-anchor': 'end'}).text(narrow ? '' : '2008')
    })
    var bh = svg.appendMany('g.bhead', heads).translate(d => [0, d.y])
    bh.append('line').at({x1: 0, x2: W, y1: 0, y2: 0})
    bh.append('text.bl').at({x: 0, y: 20}).text(d => d.label)
    bh.append('text.bm').at({x: W, y: 20, 'text-anchor': 'end'}).text(d => (narrow ? 'med. ' : 'median ') + Math.round(d.med * 100) + '%')

    var row = svg.appendMany('g.row', rows).translate(d => [0, d.y])
      .classed('fd', d => d.fd).classed('em', d => d.em)

    row.each(function(d){
      var p = d3.select(this)
      if (d.url) p = p.append('a').at({href: d.url, target: '_blank', rel: 'noopener'})
      var t = p.append('text.lbl').at({x: 0, y: narrow ? 11 : CH / 2 + 4})
      t.append('tspan.yr').text(d.year + '  ')
      t.append('tspan').text(shortTitle(d.title))
    })
    row.selectAll('text.lbl')
      .on('mousemove', d => showTT('<b>' + esc(d.title) + '</b><br>' + d.n + (d.complete ? '' : '+') + ' works with makers on record' +
        (d.uncredited ? '<br><span class="m">' + d.uncredited + ' more with no maker recorded, left out</span>' : '')))
      .on('mouseout', hideTT)

    row.append('line.mid').at({x1: labelW + 10 * CW, x2: labelW + 10 * CW, y1: labH - 2, y2: labH + CH + 2})

    var cell = row.appendMany('g.cell', d => d.cells)
      .translate(d => [d.x, labH])
    cell.append('rect').at({width: CW, height: CH, fill: 'transparent'})
    var g = cell.append('g').at({transform: 'scale(' + (CW / 24).toFixed(4) + ',' + (CH / 20).toFixed(4) + ')'})
    g.filter(d => GLYPH[d.c.size.key].back).append('path').at({d: d => GLYPH[d.c.size.key].back, fill: d => d.c.kind.color})
    g.append('path.front').at({d: d => GLYPH[d.c.size.key].front, fill: d => d.c.kind.color, stroke: PAPER})

    cell.on('mousemove', function(d){
        var c = d.c, r = d.r
        row.selectAll('g.cell').classed('dim', e => e.r == r && e.c != c)
        var its = c.items.slice().sort((a, b) => b.artists.length - a.artists.length)
        var list = its.slice(0, 7).map(w => esc(w.title.length > 54 ? w.title.slice(0, 52) + '…' : w.title) +
          ' <span class="m">' + w.artists.length + (w.artists.length == 1 ? ' maker' : ' makers') + (w.year_made ? ', ' + w.year_made : '') + '</span>').join('<br>')
        showTT('<b>' + esc(r.year + ' ' + shortTitle(r.title)) + '</b><br>' + esc(c.kind.label) + ', ' + esc(c.size.label) +
          ': ' + c.items.length + ' of ' + r.n + ' works<br>' + list + (its.length > 7 ? '<br><span class="m">+' + (its.length - 7) + ' more</span>' : ''))
      })
      .on('mouseout', () => { row.selectAll('g.cell').classed('dim', false); hideTT() })

    row.append('text.solo').classed('sm', narrow).at({x: W, y: labH + CH / 2 + (narrow ? 5 : 6), 'text-anchor': 'end'})
      .text(d => Math.round(d.solo * 100) + '%')

    foot.text('1 symbol = 5% of a show’s works with makers on record · makers = names in MoMA’s credit line')
  }

  render()
  var lastW = chart.node().clientWidth
  window.addEventListener('resize', () => {
    var w = chart.node().clientWidth
    if (w != lastW){ lastW = w; render() }
  })
}
