// style-dubois: after W.E.B. Du Bois's 1900 "Income and Expenditure of 150 Negro Families" plate.
// One 100% bar per core data-vis show: how many of its works MoMA already owned (and had shown before),
// acquired at or after the show, or only borrowed. Loans-era surveys (Elastic Mind, Talk to Me) give way to collection shows.
window.views = window.views || {}
window.views['style-dubois'] = function(sel, data){
  var works = data.works || {}
  var shows = data.shows || []
  var showById = {}
  shows.forEach(s => showById[s.id] = s)
  function start(s){ return String(s.start || s.year || '') }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function fit(el, maxW){
    var full = el.textContent, n = full.length
    while (el.getComputedTextLength() > maxW && n > 4) el.textContent = short(full, --n)
  }
  function name(s){ return String(s.title || '').split(/:\s/)[0].toUpperCase() }
  function shrink(el, maxW){
    var fs = parseFloat(el.style.fontSize) || 12
    while (el.getBBox().width > maxW && fs > 8) el.style.fontSize = (fs -= .5) + 'px'
  }
  function short(s, n){ s = String(s || ''); return s.length > n ? s.slice(0, n - 1).replace(/[\s:,.–-]+$/, '') + '…' : s }

  var CATS = [
    {key: 'rerun', label: ['OWNED AND', 'SHOWN BEFORE'], color: '#141414', ink: '#e8d9c5'},
    {key: 'owned', label: ['OWNED,', 'FIRST SHOWING'], color: '#c8102e', ink: '#f3e6d4'},
    {key: 'acq', label: ['ACQUIRED AT OR', 'AFTER THE SHOW'], color: '#e6b422', ink: '#141414'},
    {key: 'loan', label: ['BORROWED,', 'NEVER ACQUIRED'], color: '#e9aeb0', ink: '#141414'},
  ]

  var rows = shows.filter(s => s.fit == 'core' && (s.work_ids || []).length).map(s => {
    var st = start(s)
    var items = s.work_ids.filter(id => works[id]).map(id => {
      var w = works[id]
      var da = w.date_acquired ? String(w.date_acquired) : (w.year_acquired ? String(w.year_acquired) : '')
      var prev = (w.shows || []).map(x => showById[x]).filter(p => p && p.id != s.id && start(p) < st)
      var cat = !da ? 'loan' : da.slice(0, 10) < st.slice(0, 10) ? (prev.length ? 'rerun' : 'owned') : 'acq'
      return {id: id, w: w, cat: cat, acq: da.slice(0, 4), prev: prev[0]}
    })
    var n = items.length, x0 = 0
    var segs = CATS.map(c => {
      var its = items.filter(d => d.cat == c.key)
      var seg = {cat: c, items: its, n: its.length, total: n, x0: x0 / (n || 1), x1: (x0 + its.length) / (n || 1), show: s}
      x0 += its.length
      return seg
    })
    return {show: s, n: n, segs: segs, partial: !s.list_complete}
  }).filter(r => r.n)

  sel.html('').classed('dubois-view', true)
  var poster = sel.append('div.poster')

  var tt = d3.select('body').selectAll('.dubois-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip dubois-tt tooltip-hidden').merge(tt)

  var lastW = 0
  function render(){
    var W = Math.round(Math.min(880, Math.max(320, poster.node().getBoundingClientRect().width || 640)))
    if (W == lastW) return
    lastW = W
    poster.html('')
    var wide = W >= 640
    var pad = wide ? 28 : 12
    var tableW = wide ? 300 : 0
    var bx = pad + tableW, bw = W - pad - bx
    var rowH = wide ? 38 : 50, barH = wide ? 26 : 24
    var titleH = wide ? 92 : 100, legendH = wide ? 92 : 82
    var headH = wide ? 26 : 8
    var top = titleH + legendH + headH
    var H = top + rows.length * rowH + (wide ? 64 : 76)
    var pct = d3.format('.0%')

    var svg = poster.append('svg').at({width: W, height: H, viewBox: [0, 0, W, H].join(' ')})
    svg.append('rect').at({width: W, height: H, class: 'paper'})

    var title = wide
      ? ['WORKS OWNED AND BORROWED IN THE', 'DATA-VISUALIZATION EXHIBITIONS OF MOMA, 1943–2026.']
      : ['WORKS OWNED AND BORROWED', 'IN THE DATA-VISUALIZATION', 'EXHIBITIONS OF MOMA, 1943–2026.']
    svg.appendMany('text.title', title).text(d => d)
      .at({x: W / 2, y: (d, i) => (wide ? 40 : 30) + i * (wide ? 26 : 21), textAnchor: 'middle'})
      .st({fontSize: wide ? 19 : 15})
      .each(function(){ shrink(this, W - 2 * pad) })
    var tfs = d3.min(svg.selectAll('.title').nodes(), n => parseFloat(n.style.fontSize))
    svg.selectAll('.title').st({fontSize: tfs})

    // legend: Du Bois's row of large discs, each named beneath
    var lg = svg.append('g').translate([0, titleH])
    var lw = (wide ? bw : W - 2 * pad) / CATS.length, lx0 = wide ? bx : pad
    var li = lg.appendMany('g.leg', CATS).translate((d, i) => [lx0 + lw * (i + .5), 18])
    li.append('circle').at({r: wide ? 16 : 13, fill: d => d.color, stroke: '#141414', strokeWidth: 1})
    li.appendMany('text.leg-label', d => d.label).text(d => d)
      .at({y: (d, i) => (wide ? 34 : 30) + i * 12, textAnchor: 'middle'})
      .st({fontSize: wide ? 10 : 8, letterSpacing: wide ? 1 : .2})

    if (wide){
      var hy = top - 10
      svg.append('text.head').text('YEAR').at({x: pad, y: hy})
      svg.append('text.head').text('EXHIBITION').at({x: pad + 44, y: hy})
      svg.append('text.head').text('WORKS').at({x: bx - 12, y: hy, textAnchor: 'end'})
      svg.append('path.rule').at({d: 'M' + pad + ',' + (hy + 6) + 'H' + (bx - 6)})
      svg.append('text.head').text('PER CENT').at({x: bx + bw / 2, y: hy, textAnchor: 'middle'})
    }

    var row = svg.appendMany('g.row', rows).translate((d, i) => [0, top + i * rowH])
    var by = wide ? (rowH - barH) / 2 : rowH - barH - 4

    if (wide){
      row.append('text.year').text(d => d.show.year).at({x: pad, y: rowH / 2, dy: '.35em'})
      row.append('text.name').text(d => name(d.show)).at({x: pad + 44, y: rowH / 2, dy: '.35em'})
        .each(function(){ fit(this, bx - 12 - 30 - pad - 44 - 8) })
      row.append('text.n').text(d => d.n + (d.partial ? '*' : '')).at({x: bx - 12, y: rowH / 2, dy: '.35em', textAnchor: 'end'})
      row.append('path.rule').at({d: 'M' + pad + ',' + rowH + 'H' + (bx - 6)})
    } else {
      var nm = row.append('text.name').at({x: pad, y: by - 6})
      nm.append('tspan.yr').text(d => d.show.year + '  ')
      nm.append('tspan.tl').text(d => name(d.show))
      nm.append('tspan.nn').text(d => '  ' + d.n + (d.partial ? '*' : ''))
      nm.each(function(){
        var t = d3.select(this).select('.tl'), full = t.text(), n = full.length
        while (this.getBoundingClientRect().width * W / svg.node().getBoundingClientRect().width > W - 2 * pad - 4 && n > 4) t.text(short(full, --n))
      })
    }

    var seg = row.appendMany('g.seg', d => d.segs.filter(s => s.n))
      .translate(d => [bx + d.x0 * bw, by])
    seg.append('rect').at({width: d => Math.max(0, (d.x1 - d.x0) * bw), height: barH,
      fill: d => d.cat.color, stroke: '#141414', strokeWidth: .8})
    seg.filter(d => (d.x1 - d.x0) * bw >= 22).append('text.pct')
      .text(d => pct(d.x1 - d.x0))
      .at({x: d => (d.x1 - d.x0) * bw / 2, y: barH / 2, dy: '.35em', textAnchor: 'middle'}).st({fill: d => d.cat.ink, fontSize: d => (d.x1 - d.x0) * bw < 32 ? 9.5 : 11})

    seg.on('mouseover', function(d){
      d3.select(this).select('rect').st({strokeWidth: 2})
      var list = d.items.slice().sort((a, b) => d3.ascending(a.acq || '9', b.acq || '9')).slice(0, 7)
      tt.html('<div class="tt-dec">' + esc(d.show.title) + ', ' + d.show.year + '</div>'
        + '<div class="tt-num">' + d.n + ' of ' + d.total + ' works · ' + d.cat.label.join(' ').toLowerCase() + '</div>'
        + list.map(x => '<div class="tt-w">' + esc(short(x.w.title, 60)) + ' <span>' + esc(short(String(x.w.artist_display || '').split(' (')[0], 40))
          + (x.acq ? ' · acq. ' + x.acq : '') + (x.prev ? ' · in ' + esc(short(x.prev.title, 28)) + ' ' + x.prev.year : '') + '</span></div>').join('')
        + (d.n > list.length ? '<div class="tt-more">+' + (d.n - list.length) + ' more</div>' : ''))
        .classed('tooltip-hidden', false)
    })
    .on('mousemove', () => {
      var e = d3.event, x = e.pageX + 14
      if (x + 310 > window.scrollX + window.innerWidth) x = Math.max(4, e.pageX - 324)
      tt.st({left: x, top: e.pageY + 14})
    })
    .on('mouseout', function(){
      d3.select(this).select('rect').st({strokeWidth: .8})
      tt.classed('tooltip-hidden', true)
    })

    var fy = top + rows.length * rowH + 30
    svg.append('text.foot').text(wide ? '* PARTIAL WORK LIST, MOSTLY FROM INSTALLATION PHOTOS OF COLLECTION WORKS' : '* PARTIAL LIST, MOSTLY FROM INSTALLATION PHOTOS')
      .at({x: W / 2, y: fy, textAnchor: 'middle'}).st({fontSize: wide ? 10.5 : 9})
    var credit = svg.append('text.credit').at({x: W / 2, y: fy + 20, textAnchor: 'middle'})
    credit.append('tspan').text('after W.E.B. Du Bois, ')
    var plate = 'Income and Expenditure of 150 Negro Families in Atlanta, Ga., U.S.A.'
    if (wide){
      credit.append('tspan').st({fontStyle: 'italic'}).text(plate)
      credit.append('tspan').text(', 1900')
    } else {
      credit.append('tspan').text('1900')
      svg.append('text.credit').at({x: W / 2, y: fy + 34, textAnchor: 'middle'}).st({fontStyle: 'italic', fontSize: 9.5}).text(plate)
        .each(function(){ shrink(this, W - 2 * pad) })
    }
  }

  render()
  if (document.fonts){
    document.fonts.ready.then(() => { lastW = 0; render() })
    document.fonts.addEventListener && document.fonts.addEventListener('loadingdone', () => { lastW = 0; render() })
  }
  var timer
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(render, 150) })
}
