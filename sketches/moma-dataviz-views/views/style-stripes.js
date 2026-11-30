// style-stripes: after Ed Hawkins' warming stripes, in the stacked form of his
// stripes-for-every-country grid. One band per core data-vis show, one stripe per
// dated work in it (oldest left), colored by the work's age when it was shown, on
// Hawkins' ColorBrewer Blues/Reds 8+8 plus the darker shades he added in 2023.
// Black ticks under a stripe = the work was also in Design and the Elastic Mind (2008).
// Hover a stripe or a show label to light the same works in every other show.
window.views = window.views || {}
window.views['style-stripes'] = function(sel, data){
  var BLUES = ['#08306b','#08519c','#2171b5','#4292c6','#6baed6','#9ecae1','#c6dbef','#deebf7']
  var REDS = ['#fee0d2','#fcbba1','#fc9272','#fb6a4a','#ef3b2c','#cb181d','#a50f15','#67000d']
  var DEEP = ['#3d0008', '#1c0003']
  var EM = '58', FD = '5926', SAT = 60, SAT2 = 90

  var works = data.works || {}
  function yearOf(str){ var m = String(str || '').match(/\d{4}/); return m ? +m[0] : null }
  function median(a){ a = a.slice().sort(d3.ascending); return a.length ? d3.quantile(a, .5) : null }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function surname(n){ n = String(n || '').trim().split(/\s+/); return n[n.length - 1] }

  var emShow = (data.shows || []).find(s => s.id == EM)
  var emSet = {}
  if (emShow) (emShow.work_ids || []).forEach(id => emSet[id] = 1)

  var rows = (data.shows || []).filter(s => s.fit == 'core' && s.year).map(s => {
    var items = [], seen = {}
    var list = s.id == FD && (data.full_disclosure_checklist || []).length ? data.full_disclosure_checklist : null
    if (list){
      list.forEach((r, i) => {
        var w = r.object_id && works[r.object_id]
        var y = yearOf(r.date) || (w && w.year_made)
        if (!y) return
        items.push({id: r.object_id || 'fd-' + i, year: y, title: r.title || (w && w.title),
          maker: (w && w.artist_display) || (r.artists || []).join(', ')})
      })
    } else {
      (s.work_ids || []).forEach(id => {
        var w = works[id]
        if (!w || !w.year_made || seen[id]) return
        seen[id] = 1
        items.push({id: id, year: w.year_made, title: w.title, maker: w.artist_display})
      })
    }
    items.forEach(d => {
      d.age = Math.max(0, s.year - d.year)
      d.em = s.id != EM && s.year > 2008 && !!emSet[d.id]
    })
    items.sort((a, b) => a.year - b.year || d3.ascending(a.title, b.title))
    return {s: s, items: items, med: median(items.map(d => d.age)), short: s.title.split(/:\s/)[0],
      cur: (s.curators || []).slice(0, 2).map(surname).join(', '),
      nEm: items.filter(d => d.em).length}
  }).filter(r => r.items.length >= 3)
    .sort((a, b) => d3.ascending(a.s.start || String(a.s.year), b.s.start || String(b.s.year)))
  if (!rows.length) return

  var inShows = {}
  rows.forEach(r => r.items.forEach(d => { d.row = r; (inShows[d.id] = inShows[d.id] || []).push(r.s.year) }))

  // Hawkins centres on a reference period; here the centre is the median age of every stripe
  var C = Math.max(1, Math.round(median([].concat.apply([], rows.map(r => r.items.map(d => d.age))))))
  function color(a){
    if (a >= SAT2) return DEEP[1]
    if (a >= SAT) return DEEP[0]
    if (a < C) return BLUES[Math.min(7, Math.floor(Math.sqrt(a / C) * 8))]
    return REDS[Math.min(7, Math.floor(Math.sqrt((a - C) / (SAT - C)) * 8))]
  }

  sel.html('').classed('style-stripes', true)
  sel.append('h3').text('The canon warms')
  sel.append('div.credit').text('after Ed Hawkins, Warming Stripes, 2018')
  var chartSel = sel.append('div.chart')

  var tt = d3.select('body').selectAll('.style-stripes-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip style-stripes-tt tooltip-hidden').merge(tt)
  function moveTT(){
    var e = d3.event, tw = tt.node().offsetWidth
    var left = e.pageX + 14
    if (left + tw > window.scrollX + window.innerWidth - 8) left = Math.max(window.scrollX + 4, e.pageX - tw - 14)
    tt.st({left: left, top: e.pageY + 16})
  }

  function fit(textSel, maxW){
    var node = textSel.node()
    var spans = textSel.selectAll('tspan'), last = spans.size() ? d3.select(spans.nodes()[spans.size() - 1]) : textSel
    var str = last.text()
    while (str.length > 1 && node.getComputedTextLength() > maxW){
      str = str.slice(0, -1)
      last.text(str.trim() + '…')
    }
  }

  function render(){
    var W = Math.min(1000, chartSel.node().getBoundingClientRect().width || 1000)
    var narrow = W < 620
    var labelW = narrow ? 0 : 236, rightW = narrow ? 0 : 92
    var bandW = W - labelW - rightW
    var bandH = narrow ? 22 : 30, head = narrow ? 16 : 0, tick = 4, gap = narrow ? 10 : 9
    var rowH = head + bandH + tick + gap
    var lw = Math.min(bandW, 420)
    var capBelow = narrow
    var legendH = capBelow ? 72 : 56
    // headline: Hawkins' classic single strip, one stripe per show in time order, coloured by its median age
    var topH = narrow ? 34 : 46, topHead = narrow ? 16 : 0, top0 = topHead + topH + 30
    var H = top0 + rows.length * rowH + legendH

    chartSel.html('')
    var svg = chartSel.append('svg').at({width: W, height: H})
    var topG = svg.append('g.top')
    if (narrow) topG.append('text.lab.title').at({x: 0, y: 11}).text('Median age, show by show')
    else {
      topG.append('text.lab.title').at({x: 0, y: topH / 2 - 2}).text('Median age')
      topG.append('text.lab.cur').at({x: 0, y: topH / 2 + 11}).text('each core show, in order')
    }
    var sw = bandW / rows.length
    var topS = topG.appendMany('rect.stripe.tops', rows)
      .at({x: (r, i) => labelW + i * sw, width: sw + .6, y: topHead, height: topH, fill: r => color(r.med)})
    var everyOther = sw < 34
    topG.appendMany('text.lt', rows.filter((r, i) => !everyOther || i % 2 == 0 || i == rows.length - 1))
      .at({x: r => labelW + (rows.indexOf(r) + .5) * sw, y: topHead + topH + 13, textAnchor: 'middle'})
      .text(r => r.s.year)
    if (everyOther) topG.selectAll('text.lt').filter((r, i, a) => i == a.length - 2 && rows.indexOf(r) == rows.length - 2).remove()
    topS.on('mouseover', r => { highlight(r.items, false); showTT(r) })
      .on('mousemove', moveTT)
      .on('mouseout', () => { highlight(null); tt.classed('tooltip-hidden', true) })

    var rowG = svg.appendMany('g.row', rows).translate((d, i) => [0, top0 + i * rowH])

    rowG.each(function(r){
      var g = d3.select(this)
      if (narrow){
        var right = g.append('text.lab.num').at({x: W, y: 11, textAnchor: 'end'})
          .text(Math.round(r.med) + ' yrs' + (r.nEm ? ' · ' + r.nEm + ' from 2008' : ''))
        var rw = right.node().getComputedTextLength()
        var left = g.append('text.lab.title').at({x: 0, y: 11})
        left.append('tspan.yr').text(r.s.year + ' ')
        left.append('tspan').text(r.short)
        fit(left, W - rw - 10)
      } else {
        var t = g.append('text.lab.title').at({x: 0, y: bandH / 2 - 2})
        t.append('tspan.yr').text(r.s.year + '  ')
        t.append('tspan').text(r.short)
        fit(t, labelW - 12)
        var c = g.append('text.lab.cur').at({x: 0, y: bandH / 2 + 11}).text(r.cur)
          .classed('pa', /Antonelli/.test(r.cur))
        fit(c, labelW - 12)
        g.append('text.lab.num').at({x: W, y: bandH / 2 - 2, textAnchor: 'end'}).text(Math.round(r.med) + ' yrs')
        if (r.nEm) g.append('text.lab.em').at({x: W, y: bandH / 2 + 11, textAnchor: 'end'}).text(r.nEm + ' from 2008')
      }
    })
    function showTT(r){
      var n = (r.s.work_ids || []).length
      tt.classed('tooltip-hidden', false).html(
        '<div class="tt-h">' + esc(r.s.title) + ', ' + r.s.year + '</div>' +
        (r.cur ? '<div class="tt-line">' + esc((r.s.curators || []).join(', ')) + '</div>' : '') +
        '<div class="tt-big"><span class="sw" style="background:' + color(r.med) + '"></span>median ' + Math.round(r.med) + ' yrs old · ' +
        r.items.length + ' dated works' + (r.s.id != FD && n > r.items.length ? ' of ' + n : '') + '</div>' +
        (r.nEm ? '<div class="tt-note">' + r.nEm + ' also in Design and the Elastic Mind, 2008</div>' : ''))
      moveTT()
    }
    rowG.selectAll('text.lab')
      .on('mouseover', r => { highlight(r.items, false); showTT(r) })
      .on('mousemove', moveTT)
      .on('mouseout', () => { highlight(null); tt.classed('tooltip-hidden', true) })

    // freeze stripe positions
    rows.forEach(r => {
      var w = bandW / r.items.length
      r.items.forEach((d, i) => { d.x = labelW + i * w; d.w = w })
    })
    var band = rowG.append('g').translate([0, head])
    var stripes = band.appendMany('rect.stripe', r => r.items)
      .at({x: d => d.x, width: d => d.w + .6, y: 0, height: bandH, fill: d => color(d.age)})
      .on('mouseover', function(d){
        highlight([d], true)
        var yrs = (inShows[d.id] || []).filter((y, i, a) => a.indexOf(y) == i)
        tt.classed('tooltip-hidden', false).html(
          '<div class="tt-h">' + esc(d.title) + '</div>' +
          (d.maker ? '<div class="tt-line">' + esc(d.maker) + '</div>' : '') +
          '<div class="tt-big"><span class="sw" style="background:' + color(d.age) + '"></span>' +
          d.year + ' · ' + d.age + ' yr' + (d.age == 1 ? '' : 's') + ' old in ' + esc(d.row.short) + ', ' + d.row.s.year + '</div>' +
          (yrs.length > 1 ? '<div class="tt-note">core shows ' + yrs.join(', ') + '</div>' : ''))
        moveTT()
      })
      .on('mousemove', moveTT)
      .on('mouseout', () => { highlight(null); tt.classed('tooltip-hidden', true) })

    band.appendMany('rect.emtick', r => r.items.filter(d => d.em))
      .at({x: d => d.x, width: d => Math.max(1, d.w), y: bandH + 1, height: tick})

    // highlight: veil every band, then redraw the chosen works on top
    var hl = rowG.append('g.hl').translate([0, head])
    function highlight(list, one){
      hl.html('')
      if (!list) return
      var on = {}
      list.forEach(d => on[d.id] = 1)
      hl.append('rect.veil').at({x: labelW, width: bandW + 1, y: 0, height: bandH})
      hl.appendMany('rect.lit', r => r.items.filter(d => on[d.id]))
        .at({x: d => d.x, width: d => Math.max(1.5, d.w), y: 0, height: bandH, fill: d => color(d.age)})
        .classed('on', !!one)
    }

    // legend: the colour scale itself as a strip, with age ticks
    var L = svg.append('g').translate([labelW, top0 + rows.length * rowH + 4])
    var top = SAT2 + 10, la = d3.scaleSqrt().domain([0, top]).range([0, lw]), steps = d3.range(0, top)
    L.appendMany('rect.lsw', steps).at({x: d => la(d), width: d => la(d + 1) - la(d) + .5, y: 0, height: 10, fill: color})
    var ticks = [0, C, 15, 30, SAT, SAT2].filter((d, i, a) => a.indexOf(d) == i).sort(d3.ascending)
    var placed = []
    ticks.forEach(d => { if (!placed.length || la(d) - la(placed[placed.length - 1]) > 22) placed.push(d) })
    L.appendMany('text.lt', placed).at({x: d => la(d), y: 23, textAnchor: d => d == 0 ? 'start' : 'middle'})
      .text(d => d == SAT2 ? SAT2 + '+' : d)
    L.append('text.lt.cap').at(capBelow ? {x: 0, y: 38} : {x: lw + 10, y: 9}).text('years old when shown')
    var ky = capBelow ? 56 : 42
    L.append('rect.emtick').at({x: 0, y: ky - 4, width: 10, height: tick})
    L.append('text.lt').at({x: 16, y: ky + 1}).text('also in Design and the Elastic Mind, 2008')
  }

  render()
  var lastW = chartSel.node().getBoundingClientRect().width
  window.addEventListener('resize', () => {
    var w = chartSel.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 4){ lastW = w; render() }
  })
}
