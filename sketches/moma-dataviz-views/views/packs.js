// packs: do reshown works travel together? Show-by-work matrices. Top: Antonelli's loop works (she is on 80%+ of their
// shows), grouped into packs (works linked when their show lists overlap, Jaccard >= .5). Bottom: the most-shown
// Painting & Sculpture work of each of the 20 most-shown P&S artists. Columns = shows holding 2+ of the matrix's works,
// in time order; the number at right = that work's other shows.
// Data: data/one-curator.json, built by data/build_one-curator.py.
window.views = window.views || {}
window.views['packs'] = function(sel){
  var KC = {dv: '#1d3557', vg: '#c8553d', ui: '#2a8c82', sp: '#7a5c9e', gr: '#b8860b', pr: '#8c7a5b', ar: '#5f7f3f', ot: '#7f98b5'}
  var GRAY = '#8a8a8a'
  var tiny = {'The Honeycomb Vase "Made by Bees" (Prototype)': 'Honeycomb Vase', 'Cartesian Wax, from the Materialecology project': 'Cartesian Wax',
    'Genomic Cartography: Chromosome 18': 'Genomic Cartography', 'Architecture and Justice from the Million Dollar Blocks project': 'Million Dollar Blocks',
    'Solar-Sinter + Solar-sintered Bowl': 'Solar-Sinter + Bowl', 'Robots 1–4 + All the Robots': 'Robots 1–4 + All',
    "Les Demoiselles d'Avignon": 'Demoiselles', 'Suprematist Composition: White on White': 'White on White',
    'Washington Crossing the Delaware': 'Washington Crossing', 'The Persistence of Memory': 'Persistence of Memory'}
  var shortShow = t => t.split(/[:(]/)[0].replace(/^Design and the /, '').trim()

  var root = sel.append('div').attr('class', 'packs')
  root.append('h3').text('Packs that travel together')
  var note = root.append('div').attr('class', 'bdl-note')
  var top = root.append('div').attr('class', 'packs-chart')
  var bot = root.append('div').attr('class', 'packs-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/one-curator.json?v=1796366956').then(r => r.json()).then(data => {
    var shows = data.shows, st = data.stats, pct = d3.format('.0%')
    note.text('Median overlap of two works\' show lists: ' + pct(st.j_ant) + ' for Antonelli\'s ' + st.n_ant + ' loop works, '
      + pct(st.j_ps) + ' for the ' + st.n_ps + ' P&S works with 5+ shows · columns: shows holding 2+ of the rows, oldest first · number: other shows')
    var ant = data.works.filter(d => d.pack != null)
    var packs = d3.nest().key(d => d.pack).sortKeys((a, b) => a - b).entries(ant)
    ant = d3.merge(packs.map(p => p.values.sort((a, b) => shows[a.s[0]].y - shows[b.s[0]].y || a.title.localeCompare(b.title))))
    ant.forEach((d, i) => { if (!i || ant[i - 1].pack != d.pack) d.head = packHead(packs.find(p => p.key == d.pack).values) })
    var ps = data.works.filter(d => d.ps).sort((a, b) => b.n - a.n)
    ps[0].head = 'Painting & Sculpture: each top-20 artist\'s most-shown work'

    function packHead(ws){
      if (ws.length < 2) return ant.filter(d => packs.find(p => p.key == d.pack).values.length < 2)[0] == ws[0] ? 'Antonelli loop works outside a pack' : null
      var n = {}; ws.forEach(d => d.s.forEach(i => n[i] = (n[i] || 0) + 1))
      var core = Object.keys(n).filter(i => n[i] >= ws.length * .6).map(Number).sort((a, b) => shows[a].y - shows[b].y)
      return ws.length + ' works: ' + core.slice(0, 4).map(i => shortShow(shows[i].t) + ' ' + shows[i].y).join(' → ')
    }

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, root.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      matrix(top, ant, width, d => KC[d.ak] || KC.ot)
      matrix(bot, ps, width, () => GRAY)
    }
    render()
    d3.select(window).on('resize.packs', render)

    function matrix(el, works, width, color){
      el.html('')
      var mobile = width < 600
      var n = {}; works.forEach(d => d.s.forEach(i => n[i] = (n[i] || 0) + 1))
      var cols = Object.keys(n).map(Number).filter(i => n[i] >= 2).sort((a, b) => shows[a].y - shows[b].y || a - b)
      var labelW = mobile ? 118 : 230, restW = 26
      var CELL = Math.max(6, Math.min(22, Math.floor((width - labelW - restW) / cols.length)))
      var ROW = mobile ? 14 : 17, HEADH = 16
      var headTop = mobile ? 30 : 150
      var y = 0
      works.forEach(d => { if (d.head) y += HEADH; d.y = y; y += ROW })
      var c = d3.conventions({sel: el, totalWidth: labelW + cols.length * CELL + restW, height: y, margin: {top: headTop, right: restW, bottom: 8, left: labelW}})
      var x = i => cols.indexOf(i) * CELL

      var colG = c.svg.appendMany('g.packs-col', cols).translate(i => [x(i), 0])
        .on('mouseover', colTip).on('mousemove', moveTip).on('mouseout', hideTip)
      colG.append('rect.bdl-hit').at({y: -headTop, width: CELL, height: headTop + c.height})
      colG.append('text.packs-colhead').at({transform: 'translate(' + (CELL/2) + ',-4) rotate(-90)', dy: '.33em'})
        .text(i => mobile ? "'" + String(shows[i].y).slice(2) : shows[i].y + ' ' + shortShow(shows[i].t).slice(0, 26))
      var lastX = -99  // thin crowded year labels on phone
      colG.select('text').filter(i => { if (x(i) - lastX < 11) return true; lastX = x(i) }).remove()

      c.svg.appendMany('text.packs-head', works.filter(d => d.head)).at({x: -labelW, y: d => d.y - 4}).text(d => d.head)
        .each(function(){ var str = this.textContent; while (this.getComputedTextLength() > labelW + c.width && str.length > 10){ str = str.slice(0, -1).trimEnd(); this.textContent = str + '…' } })
      var row = c.svg.appendMany('g.bdl-row', works).translate(d => [0, d.y])
        .on('mouseover', rowTip).on('mousemove', moveTip).on('mouseout', hideTip)
        .on('click', d => window.open('https://www.moma.org/collection/works/' + d.oid, '_blank'))
        .st({cursor: 'pointer'})
      row.append('rect.bdl-hit').at({x: -labelW, width: labelW + c.width + restW, height: ROW})
      row.append('rect').at({width: c.width, height: ROW - 2, y: 1, fill: '#EAECED'})
      row.appendMany('rect', d => d.s.filter(i => n[i] >= 2).map(i => ({i: i, d: d})))
        .at({x: e => x(e.i) + .5, y: 1, width: CELL - 1, height: ROW - 2, fill: e => color(e.d)})
      row.append('text.packs-rest').at({x: c.width + 4, y: ROW/2, dy: '.33em'}).text(d => { var k = d.s.filter(i => n[i] < 2).length; return k ? '+' + k : '' })
      var label = row.append('text.bdl-label').at({x: -6, y: ROW/2, dy: '.33em', textAnchor: 'end'})
      label.append('tspan.bdl-title').text(d => mobile && tiny[d.title] || d.title).st({fill: d => d.ak ? color(d) : '#333'})
      if (!mobile) label.append('tspan.bdl-maker').text(d => '  ' + d.artist.split(',')[0])
      var maxW = labelW - 10
      label.each(function(){
        var spans = d3.select(this).selectAll('tspan').nodes()
        for (var i = spans.length - 1; i >= 0 && this.getComputedTextLength() > maxW; i--){
          var span = spans[i], str = span.textContent
          while (this.getComputedTextLength() > maxW && str.length > 6){ str = str.slice(0, -1).trimEnd(); span.textContent = str + '…' }
        }
      })

      function colTip(i){
        d3.select(this).classed('active', true)
        var s = shows[i], ws = works.filter(d => d.s.includes(i))
        tooltip.html('<div class="bdl-tip-title">' + s.t + '</div><div class="bdl-tip-sub">' + s.y + ' · ' + s.c.join(', ') + '</div>'
          + ws.map(d => '<div class="bdl-tip-show w" style="border-left-color:' + color(d) + '">' + d.title + ' <span>· ' + d.artist.split(',')[0] + '</span></div>').join(''))
          .classed('tooltip-hidden', false).classed('bdl-tip', true)
        moveTip()
      }
    }

    function rowTip(d){
      d3.select(this).classed('active', true)
      var html = (d.img ? '<img class="bdl-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="bdl-tip-title">' + d.title + (d.parts ? ' <span>(' + d.parts + ' works shown together)</span>' : '') + '</div>'
        + '<div class="bdl-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + ' · ' + d.dept + '</div>'
        + d.s.map(i => '<div class="bdl-tip-show w">' + shows[i].y + ' ' + shows[i].t + ' <span>· ' + shows[i].c.slice(0, 3).join(', ') + '</span></div>').join('')
      tooltip.html(html).classed('tooltip-hidden', false).classed('bdl-tip', true)
      tooltip.select('img').on('load', moveTip)
      moveTip()
    }
  })

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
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
