// one-curator: is a much-reshown work reshown by one person? One row per work with 5+ curator-credited themed shows
// (the 20 where one curator is on 80%+ of them, plus P&S icons). Squares = its shows in time order, colored by curator:
// the work's most frequent curator when credited on that show, else the show's lead curator. Colors are reassigned
// per row (no two curators in a row share one), Antonelli always navy. Sorted by the top curator's share.
// Data: data/one-curator.json, built by data/build_one-curator.py.
window.views = window.views || {}
window.views['one-curator'] = function(sel){
  var KC = {dv: '#1d3557', vg: '#c8553d', ui: '#2a8c82', sp: '#7a5c9e', gr: '#b8860b', pr: '#8c7a5b', ar: '#5f7f3f', ot: '#7f98b5'}
  var NAVY = '#1d3557'
  var PAL = ['#e15759', '#f28e2b', '#59a14f', '#b07aa1', '#76b7b2', '#edc948', '#9c755f', '#ff9da7', '#bab0ac', '#8cd17d', '#d37295', '#86bcb6', '#f1ce63', '#a0cbe8', '#79706e']
  var LIGHT = ['#edc948', '#f1ce63', '#bab0ac', '#a0cbe8', '#86bcb6', '#8cd17d', '#ff9da7', '#76b7b2']
  var tiny = {"Les Demoiselles d'Avignon": 'Demoiselles', 'Prototype for Chaise Longue (La Chaise)': 'La Chaise',
    'Architecture and Justice from the Million Dollar Blocks project': 'Million Dollar Blocks', 'The Honeycomb Vase "Made by Bees" (Prototype)': 'Honeycomb Vase',
    'Cartesian Wax, from the Materialecology project': 'Cartesian Wax', 'Genomic Cartography: Chromosome 18': 'Genomic Cartography',
    'Solar-Sinter + Solar-sintered Bowl': 'Solar-Sinter + Bowl', 'Robots 1–4 + All the Robots': 'Robots 1–4 + All',
    'The Persistence of Memory': 'Persistence of Memory'}
  var initials = n => n.replace(/,? Jr\.?/, '').split(/\s+/).filter(w => /^[A-Z]/.test(w)).map(w => w[0]).join('').replace(/^(.).*(.)$/, '$1$2')

  var root = sel.append('div').attr('class', 'onec')
  root.append('h3').text('Who re-shows it')
  var note = root.append('div').attr('class', 'bdl-note')
  var chart = root.append('div').attr('class', 'onec-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/one-curator.json?v=1796366956').then(r => r.json()).then(data => {
    var shows = data.shows, st = data.stats
    note.text(st.n + ' works with 5+ curator-credited shows: the median work\'s most frequent curator is on ' + d3.format('.0%')(st.median)
      + ' of them, ' + st.n80 + ' works have one curator on 80%+ · each square is a show, in time order, colored by curator')
    var works = data.works.filter(d => d.row).sort((a, b) => b.share - a.share || b.n - a.n || a.title.localeCompare(b.title))
    works.forEach(d => {
      d.cells = d.s.map(i => ({s: shows[i], d: d, who: shows[i].c.includes(d.top) ? d.top : shows[i].c[0]}))
    })
    // color curators: most frequent first, first palette color not already used by a curator sharing a row
    var freq = d3.nest().key(e => e.who).rollup(v => v.length).entries(d3.merge(works.map(d => d.cells))).sort((a, b) => b.value - a.value)
    var col = {'Paola Antonelli': NAVY}
    freq.forEach(f => {
      if (col[f.key]) return
      var used = new Set()
      works.forEach(d => { if (d.cells.some(e => e.who == f.key)) d.cells.forEach(e => col[e.who] && used.add(col[e.who])) })
      col[f.key] = PAL.find(c => !used.has(c)) || '#ccc'
    })

    var lastWidth = 0
    function render(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var labelW = mobile ? 128 : 300, shareW = mobile ? 34 : 64
      var maxN = d3.max(works, d => d.n)
      var CELL = Math.max(8, Math.min(30, Math.floor((width - labelW - shareW - 4) / maxN)))
      var ROW = mobile ? 16 : 20
      var c = d3.conventions({sel: chart, totalWidth: width, height: works.length * ROW, margin: {top: 18, right: 4, bottom: 6, left: labelW}})
      c.svg.append('text.onec-head').at({x: 0, y: -6}).text('shows, oldest first →')
      c.svg.append('text.onec-head').at({x: -8, y: -6, textAnchor: 'end'}).text(mobile ? 'top curator' : 'top curator\'s share')

      var row = c.svg.appendMany('g.bdl-row', works).translate((d, i) => [0, i * ROW])
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
        .on('click', d => window.open('https://www.moma.org/collection/works/' + d.oid, '_blank'))
        .st({cursor: 'pointer'})
      row.append('rect.bdl-hit').at({x: -labelW, width: labelW + c.width, height: ROW})
      row.appendMany('rect', d => d.cells).at({
        x: (e, i) => i * CELL + .5, y: 2, width: CELL - 1.5, height: ROW - 4, fill: e => col[e.who]
      })
      if (CELL >= 18) row.appendMany('text.onec-init', d => d.cells).at({x: (e, i) => i * CELL + CELL/2, y: ROW/2, dy: '.33em', textAnchor: 'middle'})
        .text(e => initials(e.who)).st({fill: e => LIGHT.includes(col[e.who]) ? '#333' : '#fff'})
      row.append('text.onec-share').at({x: -6, y: ROW/2, dy: '.33em', textAnchor: 'end'})
        .text(d => Math.round(d.share * d.n) + '/' + d.n).st({fill: d => d.top == 'Paola Antonelli' && d.share >= .8 ? NAVY : '#555'})
      var label = row.append('text.bdl-label').at({x: -(mobile ? 32 : 38), y: ROW/2, dy: '.33em', textAnchor: 'end'})
      label.append('tspan.bdl-title').text(d => mobile && tiny[d.title] || d.title).st({fill: d => KC[d.ak] || '#333'})
      if (!mobile) label.append('tspan.bdl-maker').text(d => '  ' + d.artist.split(',')[0])
      var maxW = labelW - (mobile ? 36 : 44)
      label.each(function(){
        var spans = d3.select(this).selectAll('tspan').nodes()
        for (var i = spans.length - 1; i >= 0 && this.getComputedTextLength() > maxW; i--){
          var span = spans[i], str = span.textContent
          while (this.getComputedTextLength() > maxW && str.length > 6){ str = str.slice(0, -1).trimEnd(); span.textContent = str + '…' }
        }
      })
    }
    render()
    d3.select(window).on('resize.onec', render)

    function showTip(d){
      d3.select(this).classed('active', true)
      var html = (d.img ? '<img class="bdl-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="bdl-tip-title">' + d.title + (d.parts ? ' <span>(' + d.parts + ' works shown together)</span>' : '') + '</div>'
        + '<div class="bdl-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + ' · ' + d.dept + '</div>'
        + '<div class="bdl-tip-sub">' + (d.share > .2 ? d.top + ' on ' + Math.round(d.share * d.n) + ' of ' + d.n + ' shows' : d.n + ' shows') + ' · ' + d.leads + ' different lead curator' + (d.leads > 1 ? 's' : '') + '</div>'
        + d.cells.map(e => '<div class="bdl-tip-show w" style="border-left-color:' + col[e.who] + '">' + e.s.y + ' ' + e.s.t + ' <span>· ' + e.s.c.slice(0, 3).join(', ') + '</span></div>').join('')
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
