// style-posavec: after Stefanie Posavec's Writing Without Words (2006). Each MoMA label is a "literary organism":
// label → sentences → clauses → words, straight branches, colored by theme. Versions of one work's label sit side by side.
window.views = window.views || {}
window.views['style-posavec'] = function(sel, data){
  var showById = {}
  ;(data.shows || []).forEach(s => showById[s.id] = s)
  var works = data.works || {}

  var THEMES = [
    {key: 'field', label: 'information design / data vis, the field', color: '#e8384f'},
    {key: 'info', label: 'information, data', color: '#2f6fd6'},
    {key: 'machine', label: 'machine, digital', color: '#14a37f'},
    {key: 'power', label: 'power, energy', color: '#f2a516'},
    {key: 'people', label: 'people', color: '#9b4fc4'},
    {key: 'conflict', label: 'conflict', color: '#222'}
  ]
  var color = {}
  THEMES.forEach(t => color[t.key] = t.color)
  var NONE = '#b9b9b9'
  var WORDRE = {
    info: /^(information|data|datasets?|visuali[sz]ations?|visual|records|statistical|maps?|graphs?|diagrams?|images?|portrait|depiction|visualize)$/,
    machine: /^(computers?|machines?|digital|software|interface|app|internet|technology|code|genetic|genome|dna|routers?|ip|protocol|traceroute|3d|algorithms?|online)$/,
    power: /^(power|powered|energy|force|forces|strategy|wind)$/,
    people: /^(human|users?|editors?|society|students|colleagues|you|people|public|lives|viewers?)$/,
    conflict: /^(war|disagreements?|vandalism|fiery|disasters?|outages|abortion|conflicts?)$/
  }
  var FIELDA = /^(information|data|visualization|interactive)$/, FIELDB = /^(design|designers?|visualization)$/
  var PRI = ['field', 'conflict', 'power', 'people', 'machine', 'info']

  function norm(w){ return w.toLowerCase().replace(/[’‘]/g, "'").replace(/'s$/, '').replace(/[^a-z0-9]/g, '') }

  // text → sentences → clauses → words
  function parse(text){
    var raw = String(text || '').replace(/—/g, '— ').replace(/\s+([.,;:”’)])/g, '$1').trim().split(/\s+/).filter(w => w)
    var toks = raw.map(w => ({w, n: norm(w)})).filter(t => t.n || /[.!?]/.test(t.w))
    // merge pure punctuation into the previous word
    var words = []
    toks.forEach(t => { if (!t.n && words.length) words[words.length - 1].w += t.w; else if (t.n) words.push(t) })
    words.forEach((t, i) => {
      var nx = words[i + 1]
      if (nx && FIELDA.test(t.n) && FIELDB.test(nx.n) && !(t.n == 'visualization' && nx.n == 'visualization')) t.field = nx.field = 1
      if (nx && t.n == 'information' && nx.n == 'and' && words[i + 2] && words[i + 2].n == 'data' && words[i + 3] && words[i + 3].n == 'visualization')
        t.field = nx.field = words[i + 2].field = words[i + 3].field = 1
    })
    words.forEach((t, i) => {
      // capitalized mid-sentence words are names (Information Landscapes, Visual Language Workshop), not themes
      var proper = i && /^["“‘(]?[A-Z]/.test(t.w) && !/[.!?]["”’)]*$/.test(words[i - 1].w) && t.n != 'internet'
      if (t.n == 'human' && words[i + 1] && /^genom/.test(words[i + 1].n)) proper = true
      t.theme = proper ? null : t.field ? 'field' : PRI.find(k => WORDRE[k] && WORDRE[k].test(t.n)) || null
      t.letters = t.n.length
    })
    var sents = [], cur = []
    words.forEach((t, i) => {
      cur.push(t)
      var nx = words[i + 1]
      var end = /[.!?]["”’)]*$/.test(t.w) && (!nx || /^["“‘(]?[A-Z0-9]/.test(nx.w)) && cur.length >= 3
      if (end || !nx){ sents.push(cur); cur = [] }
    })
    return sents.map(ws => {
      var clauses = [], c = []
      ws.forEach((t, i) => {
        c.push(t)
        if (/[,;:—]["”’)]*$/.test(t.w) || i == ws.length - 1){ clauses.push(c); c = [] }
      })
      // fold one-word clauses into their neighbour so branches stay legible
      var merged = []
      clauses.forEach(cl => {
        if (cl.length < 2 && merged.length) merged[merged.length - 1] = merged[merged.length - 1].concat(cl)
        else merged.push(cl)
      })
      if (merged.length > 1 && merged[0].length < 2){ merged[1] = merged[0].concat(merged[1]); merged.shift() }
      var s = {words: ws, clauses: merged.map(ws => ({words: ws, theme: dominant(ws)})), theme: dominant(ws),
        text: ws.map(t => t.w).join(' ')}
      s.bag = {}
      ws.forEach(t => { if (t.n.length > 3) s.bag[t.n] = 1 })
      return s
    })
  }
  function dominant(ws){
    var c = {}
    ws.forEach(t => { if (t.theme) c[t.theme] = (c[t.theme] || 0) + 1 })
    var best = null
    PRI.forEach(k => { if (c[k] && (!best || c[k] > c[best])) best = k })
    return best
  }
  function dice(a, b){
    var ka = Object.keys(a.bag), kb = Object.keys(b.bag), n = 0
    if (!ka.length || !kb.length) return 0
    ka.forEach(k => { if (b.bag[k]) n++ })
    return 2 * n / (ka.length + kb.length)
  }
  var SIM = .4

  // group labels by work, keep works with 2+ versions
  var byWork = {}
  ;(data.labels || []).forEach(l => { if (l && l.text && l.object_id != null) (byWork[l.object_id] = byWork[l.object_id] || []).push(l) })
  var rows = Object.keys(byWork).filter(id => byWork[id].length > 1).map(id => {
    var w = works[id] || {}
    var vs = byWork[id].map(l => {
      var s = showById[l.show_id] || {}
      return {l, show: s, start: s.start || String(l.year || ''), year: s.year || l.year,
        title: String(s.title || l.show_id || '').split(':')[0]}
    }).sort((a, b) => d3.ascending(a.start, b.start))
    var seen = {}, cnt = {}
    vs.forEach(v => cnt[v.l.show_id] = (cnt[v.l.show_id] || 0) + 1)
    vs.forEach(v => { if (cnt[v.l.show_id] > 1){ seen[v.l.show_id] = (seen[v.l.show_id] || 0) + 1; v.title += ' (' + 'abcd'[seen[v.l.show_id] - 1] + ')' } })
    vs.forEach((v, i) => {
      v.i = i
      v.sents = parse(v.l.text)
      v.nWords = d3.sum(v.sents, s => s.words.length)
      if (i) v.sents.forEach(s => s.carried = vs[i - 1].sents.some(p => dice(s, p) >= SIM))
      v.nCarried = v.sents.filter(s => s.carried).length
      v.nField = v.sents.filter(s => s.words.some(t => t.field)).length
    })
    var fieldShifts = d3.sum(vs.slice(1), (v, i) => v.nField != vs[i].nField)
    var artist = String(w.artist_display || '').split(',').slice(0, 2).join(',')
    return {id, w, vs, title: w.title || id, artist, year: w.year_made, fieldShifts}
  }).filter(r => r.vs.every(v => v.nWords > 0))
    .sort((a, b) => b.vs.length - a.vs.length || b.fieldShifts - a.fieldShifts || d3.ascending(a.vs[a.vs.length - 1].start, b.vs[b.vs.length - 1].start) || d3.ascending(a.year, b.year))

  sel.html('')
  var root = sel.append('div.v-posavec')
  root.append('h3').text('Writing without words: one work, rewritten')
  root.append('div.pv-credit').text('after Stefanie Posavec, Writing Without Words, 2006')
  if (!rows.length) return

  var key = root.append('div.pv-key')
  THEMES.forEach(t => {
    var it = key.append('span.pv-item')
    it.append('svg').at({width: 14, height: 8}).append('line').at({x1: 0, x2: 14, y1: 4, y2: 4, stroke: t.color, strokeWidth: 2.4})
    it.append('span').text(t.label)
  })
  var it = key.append('span.pv-item')
  var ks = it.append('svg').at({width: 24, height: 10})
  ks.append('circle').at({cx: 5, cy: 5, r: 3, fill: '#444'})
  ks.append('circle').at({cx: 17, cy: 5, r: 3, fill: '#fff', stroke: '#444', strokeWidth: 1.2})
  it.append('span').text('sentence kept / new')

  var W = root.node().getBoundingClientRect().width || 1000
  var narrow = W < 640
  var perRow = narrow ? 2 : 4, gap = narrow ? 10 : 18
  var cell = Math.floor(Math.min(300, (W - gap * (perRow - 1)) / perRow))
  var colGap = gap
  var R = cell / 2 - 4
  var r1 = .2 * R, r2 = .44 * R, r3 = .6 * R, leafMax = R - r3

  var tt = d3.select('body').selectAppend('div.tooltip.pv-tt.tooltip-hidden')

  var block = root.append('div.pv-works').st({columnGap: colGap + 'px'}).appendMany('div.pv-work', rows)
    .st({width: d => narrow ? '100%' : d.vs.length * cell + (d.vs.length - 1) * gap + 'px'})
  var head = block.append('div.pv-head')
  head.append('a.pv-title').at({href: d => d.w.url || 'https://www.moma.org/collection/works/' + d.id, target: '_blank'}).text(d => d.title)
  head.append('span.pv-meta').text(d => [d.artist, d.year].filter(x => x).join(', '))

  var cells = block.append('div.pv-cells').st({gap: gap + 'px'})
    .appendMany('div.pv-cell', d => d.vs.map(v => (v.row = d, v))).st({width: cell + 'px'})

  var svg = cells.append('svg').at({width: cell, height: cell}).append('g').translate([cell / 2, cell / 2])

  var cap = cells.append('div.pv-cap')
  cap.append('div.pv-show').html(v => '<a target="_blank" href="' + (v.show.url || '#') + '">' + esc(v.title) + '</a> <span>' + (v.year || '') + '</span>')
  cap.append('div.pv-stat').text(v => v.nWords + ' words · ' + (v.i ? v.nCarried + ' of ' + v.sents.length + ' kept' : v.sents.length + ' sentences'))
  cap.append('div.pv-field').classed('pv-none', v => !v.nField)
    .text(v => v.nField ? (v.nField > 1 ? v.nField + ' sentences name' : 'names') + ' the field' : 'field unnamed')

  function pt(a, r){ return [Math.cos(a) * r, Math.sin(a) * r] }

  svg.each(function(v){
    var g = d3.select(this), N = v.nWords, k = 0
    var ang = i => -Math.PI / 2 + 2 * Math.PI * (i + .5) / N
    v.sents.forEach(s => {
      s.i0 = k
      s.clauses.forEach(c => {
        c.words.forEach(t => t.a = ang(k++))
        c.a = d3.mean(c.words, t => t.a)
      })
      s.i1 = k
      s.a = d3.mean(s.words, t => t.a)
    })
    var sg = g.appendMany('g.pv-sent', v.sents)
    sg.each(function(s){
      var gs = d3.select(this), col = s.theme ? color[s.theme] : NONE
      var a0 = -Math.PI / 2 + 2 * Math.PI * s.i0 / N, a1 = -Math.PI / 2 + 2 * Math.PI * s.i1 / N
      gs.append('path.pv-hit').at({d: d3.arc()({innerRadius: 0, outerRadius: R + 2, startAngle: a0 + Math.PI / 2, endAngle: a1 + Math.PI / 2}),
        fill: 'rgba(0,0,0,0)'})
      var sp = pt(s.a, r1)
      s.clauses.forEach(c => {
        var cc = c.theme ? color[c.theme] : NONE, cp = pt(c.a, r2)
        c.words.forEach(t => {
          var len = leafMax * (.25 + .75 * Math.min(t.letters, 12) / 12)
          var p0 = pt(t.a, r3), p1 = pt(t.a, r3 + len)
          gs.append('path').at({d: 'M' + cp + 'L' + p0 + 'L' + p1, fill: 'none',
            stroke: t.theme ? color[t.theme] : cc, strokeOpacity: t.theme ? 1 : .32,
            strokeWidth: t.theme ? 1.7 : .8, strokeLinecap: 'round', strokeLinejoin: 'round'})
        })
        gs.append('line').at({x1: sp[0], y1: sp[1], x2: cp[0], y2: cp[1], stroke: cc, strokeWidth: 1.5, strokeLinecap: 'round'})
      })
      gs.append('line').at({x1: 0, y1: 0, x2: sp[0], y2: sp[1], stroke: col, strokeWidth: 2.6, strokeLinecap: 'round'})
      gs.append('circle').at({cx: sp[0], cy: sp[1], r: 3.2, fill: !v.i || s.carried ? col : '#fff', stroke: col, strokeWidth: 1.4})
    })
    g.append('circle').at({r: 3, fill: '#222'})

    sg.on('mouseover', s => highlight(v, s))
      .on('mousemove', () => {
        var x = d3.event.pageX, w = 320
        tt.st({left: Math.max(8, Math.min(x + 14, window.innerWidth - w - 8)), top: d3.event.pageY + 14})
      })
      .on('mouseout', () => highlight(null))
  })

  function highlight(v, s){
    if (!v){
      cells.selectAll('.pv-sent').classed('pv-fade', false).classed('pv-on', false)
      tt.classed('tooltip-hidden', true)
      return
    }
    cells.filter(u => u.row == v.row).each(function(u){
      d3.select(this).selectAll('.pv-sent')
        .classed('pv-on', o => o == s || (u != v && dice(o, s) >= SIM))
        .classed('pv-fade', o => !(o == s || (u != v && dice(o, s) >= SIM)))
    })
    var twins = v.row.vs.filter(u => u != v && u.sents.some(o => dice(o, s) >= SIM)).map(u => u.year)
    tt.classed('tooltip-hidden', false).html('<div class="tt-h">' + esc(v.title) + ' <span>' + (v.year || '') + '</span></div>'
      + '<div class="tt-text">' + s.words.map(t => t.theme ? '<b style="color:' + color[t.theme] + '">' + esc(t.w) + '</b>' : esc(t.w)).join(' ') + '</div>'
      + '<div class="tt-sub">' + (twins.length ? 'also in ' + twins.join(', ') : 'only in this version') + '</div>')
  }

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
}
