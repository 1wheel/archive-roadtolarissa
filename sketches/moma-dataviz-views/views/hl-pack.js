// hl-pack: show × work matrices. Left: Antonelli's two packs (loop works linked when their show lists overlap, Jaccard >= .5).
// Right: the Painting & Sculpture work in the most themed shows, one per artist, for the 14 P&S artists with the most. Columns = shows holding 2+ of
// the panel's works, oldest first; squares after the gap = that work's other shows. Data: data/hl-pack.json (data/build_hl-pack.py).
window.views = window.views || {}
window.views['hl-pack'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#8a8f94'
  var tiny = {'The Honeycomb Vase "Made by Bees" (Prototype)': 'Honeycomb Vase', 'Genomic Cartography: Chromosome 18': 'Genomic Cartography',
    'Solar-Sinter + Solar-sintered Bowl': 'Solar-Sinter', 'Robots 1–4 + All the Robots': 'the Robots', 'GROW (Prototype)': 'GROW',
    'Biowall (Prototype)': 'Biowall', 'Distellamap (Pac-Man)': 'Distellamap', "Les Demoiselles d'Avignon": 'Demoiselles',
    'Artificial Biological Clock': 'Artificial Bio. Clock', 'Woman, Old Man, and Flower (Weib, Greis und Blume)': 'Woman, Old Man, Flower'}
  var shortShow = t => t.split(/[:(]/)[0].replace(/^Design and the /, '').replace(/^Installation view of the exhibition [“"]?/, '').trim()

  var root = sel.append('div.hl-pack')
  root.append('h3').text('Which themed shows each work was in')
  var wrap = root.append('div.hl-pack-wrap')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/hl-pack.json').then(r => r.json()).then(data => {
    var shows = data.shows
    var panels = [
      {title: 'Antonelli’s two packs', works: data.works.filter(d => d.g !== 'ps'), color: NAVY},
      {title: 'Painting & Sculpture: per artist, the work in the most themed shows', works: data.works.filter(d => d.g === 'ps'), color: GRAY},
    ]
    panels.forEach(p => {
      var n = {}
      p.works.forEach(d => d.s.forEach(i => n[i] = (n[i] || 0) + 1))
      p.n = n
      p.cols = Object.keys(n).map(Number).filter(i => n[i] >= 2).sort((a, b) => shows[a].y - shows[b].y || a - b)
      p.works.forEach(d => d.solo = d.s.filter(i => n[i] < 2))
      p.maxSolo = d3.max(p.works, d => d.solo.length)
      // within a group, order rows by their pattern across the columns (earliest shared show first) so blocks line up
      var key = d => p.cols.map(i => d.s.includes(i) ? 1 : 0).join('')
      p.works.sort((a, b) => String(a.g).localeCompare(String(b.g)) || key(b).localeCompare(key(a)) || b.s.length - a.s.length)
    })

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, wrap.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      wrap.html('')
      var mobile = width < 700
      wrap.classed('stack', mobile)
      var pw = mobile ? width : (width - 32)/2
      var labelW = mobile ? 116 : 152, GAP = 1
      var CELL = Math.max(6, Math.min(16, d3.min(panels, p => Math.floor((pw - labelW) / (p.cols.length + GAP + p.maxSolo)))))
      var ROW = Math.max(CELL, mobile ? 14 : 16)
      var headTop = mobile ? 34 : 132
      panels.forEach(p => matrix(wrap.append('div.hl-pack-chart'), p, labelW, CELL, ROW, headTop, mobile, GAP))
    }
    render()
    d3.select(window).on('resize.hl-pack', render)

    function matrix(el, p, labelW, CELL, ROW, headTop, mobile, GAP){
      el.append('div.hl-pack-title').text(p.title)
      var y = 0, PG = 8
      p.works.forEach((d, i) => { if (i && d.g != p.works[i - 1].g) y += PG; d.y = y; y += ROW })
      var nc = p.cols.length
      var c = d3.conventions({sel: el.append('div'), totalWidth: labelW + (nc + GAP + p.maxSolo)*CELL + 4, height: y,
        margin: {top: headTop, right: 4, bottom: 4, left: labelW}})
      var x = i => p.cols.indexOf(i)*CELL, soloX = (nc + GAP)*CELL

      var colG = c.svg.appendMany('g.hl-pack-col', p.cols).translate(i => [x(i), 0])
        .on('mouseover', colTip).on('mousemove', moveTip).on('mouseout', hideTip)
      colG.append('rect.bdl-hit').at({y: -headTop, width: CELL, height: headTop + c.height})
      colG.append('text.hl-pack-colhead').at({transform: 'translate(' + (CELL/2) + ',-4) rotate(-90)', dy: '.33em'})
        .text(i => mobile ? "'" + String(shows[i].y).slice(2) : shows[i].y + ' ' + shortShow(shows[i].t).slice(0, 19))
      var lastX = -99  // thin crowded year labels on phone
      colG.select('text').filter(i => { if (x(i) - lastX < 11) return true; lastX = x(i) }).remove()
      c.svg.append('text.hl-pack-colhead').at({x: soloX, y: -4}).text(mobile ? 'other' : 'other shows')

      var row = c.svg.appendMany('g.bdl-row', p.works).translate(d => [0, d.y])
        .on('mouseover', rowTip).on('mousemove', moveTip).on('mouseout', hideTip)
        .on('click', d => window.open('https://www.moma.org/collection/works/' + d.oid, '_blank'))
        .st({cursor: 'pointer'})
      row.append('rect.bdl-hit').at({x: -labelW, width: c.totalWidth, height: ROW})
      row.append('rect').at({width: nc*CELL, height: ROW - 2, y: 1, fill: '#EAECED'})
      row.appendMany('rect', d => d.s.filter(i => p.n[i] >= 2))
        .at({x: i => x(i) + .5, y: 1, width: CELL - 1, height: ROW - 2, fill: p.color})
      row.appendMany('rect', d => d.solo)
        .at({x: (i, j) => soloX + j*CELL + .5, y: 1, width: CELL - 1, height: ROW - 2, fill: p.color})
      row.append('text.hl-pack-label').at({x: -6, y: ROW/2, dy: '.33em', textAnchor: 'end'})
        .text(d => tiny[d.title] || d.title).st({fill: p.color == NAVY ? NAVY : '#333'})
        .each(function(){ var str = this.textContent; while (this.getComputedTextLength() > labelW - 10 && str.length > 6){ str = str.slice(0, -1).trimEnd(); this.textContent = str + '…' } })

      function colTip(i){
        d3.select(this).classed('active', true)
        var s = shows[i], ws = p.works.filter(d => d.s.includes(i))
        tooltip.html('<div class="bdl-tip-title">' + s.t + '</div><div class="bdl-tip-sub">' + s.y + ' · ' + s.c.join(', ') + '</div>'
          + ws.map(d => '<div class="bdl-tip-show w" style="border-left-color:' + p.color + '">' + d.title + ' <span>· ' + d.artist.split(',')[0] + '</span></div>').join(''))
          .classed('tooltip-hidden', false).classed('bdl-tip', true)
        moveTip()
      }
      function rowTip(d){
        d3.select(this).classed('active', true)
        tooltip.html((d.img ? '<img class="bdl-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
          + '<div class="bdl-tip-title">' + d.title + (d.parts ? ' <span>(' + d.parts + ' works shown together)</span>' : '') + '</div>'
          + '<div class="bdl-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + '</div>'
          + d.s.map(i => '<div class="bdl-tip-show w" style="border-left-color:' + p.color + '">' + shows[i].y + ' ' + shows[i].t + ' <span>· ' + shows[i].c.slice(0, 3).join(', ') + '</span></div>').join(''))
          .classed('tooltip-hidden', false).classed('bdl-tip', true)
        tooltip.select('img').on('load', moveTip)
        moveTip()
      }
    }
  })

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    if (!e || e.pageX == null) return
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
