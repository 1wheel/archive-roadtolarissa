// s2-most-cast: the collection works in 5+ themed MoMA shows since 2006. One row per work: each show is a block at its
// real dates (navy = Paola Antonelli credited), collection-gallery and rehang runs a thin gray line, MoMA's own On view flag
// (Wayback samples of the work page) hatched. Header: every work in a themed show in the window, binned by show count.
// Rows sit in bands (group by): pack = how the works traveled (works that debuted in the same Antonelli show, plus works that
// share that show and most of their shows with the pack), or a collection-record field. Toggles: group, evidence, flag.
// Data: data/s2-most-cast-2006.json (data/build_s2-most-cast.py).
window.views = window.views || {}
window.views['s2-most-cast'] = function(sel){
  var NAVY = '#1d3557', DARK = '#555', LIGHT = '#c3c8cd', PANEL = '#EAECED'
  var comma = d3.format(','), parse = d3.timeParse('%Y-%m-%d'), fmtD = d3.timeFormat('%b %-d, %Y')
  var S = {g: 'pack', ev: 'all', flag: true}
  var TINY = {o163891: 'Solar bowl', o143181: 'Bio. Clock', o146624: 'Sweeper’s', o110123: 'Genomic', o188563: 'Power sym.',
    o188386: 'Kare icons', o199050: 'Landscapes', o127398: 'Metronome', o78526: 'Migration', o133319: 'Inside/Out',
    o79766: 'Demoiselles', o78682: 'Boogie W.', o79802: 'Starry Night', o8690: 'Arntz chart', o110423: '$1M Blocks',
    o401279: 'Anatomy AI', o80383: 'Knapsack', o112524: 'Tanya', o150143: 'Shooting', o167211: 'Medea II–IV',
    o81442: 'Bontecou', o78386: 'One: No. 31', o80772: 'Back I–IV', o131041: 'Signs of Life', o110349: 'History Flow',
    o110254: 'Honeycomb', o115852: 'Wax + Raycount', o52050: 'Food/Spirit', o36965: 'Pollock', o79269: 'Airplane', o110222: 'GROW'}
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])

  var root = sel.append('div.s2mc')
  var title = root.append('h3')
  var tg = root.append('div.s2mc-toggles')
  var legend = root.append('div.s2mc-legend')
  var head = root.append('div.s2mc-head')
  var chart = root.append('div.s2mc-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var update = () => {}

  var GROUPS = [['pack', 'pack'], ['sub', 'kind'], ['dept', 'department'], ['acq', 'acquired'], ['credit', 'credit'], ['made', 'made'],
    ['med', 'medium'], ['maker', 'maker'], ['cur', 'curator']]
  var TOG = [['ev', [['all', 'all evidence'], ['nodv', 'documented only']]],
    ['flag', [[false, 'records only'], [true, '+ MoMA’s on-view flag']]]]
  var gt = root.insert('div.s2mc-toggle.s2mc-group', '.s2mc-toggles')
  gt.append('span.s2mc-tlab').text('group by')
  tg.appendMany('div.s2mc-toggle', TOG).each(function(t){
    d3.select(this).appendMany('button', t[1]).text(d => d[1]).on('click', d => { S[t[0]] = d[0]; update(true) })
  })
  var sw = (w, h, inner) => '<svg width="' + w + '" height="' + h + '">' + inner + '</svg>'
  legend.html([
    [sw(14, 10, '<rect width="14" height="10" fill="' + NAVY + '"/>'), 'Antonelli credited'],
    [sw(14, 10, '<rect width="14" height="10" fill="' + DARK + '"/>'), 'other curators'],
    [sw(14, 10, '<rect width="14" height="10" fill="url(#s2mc-hatch-navy)"/>'), 'label citation only'],
    [sw(14, 10, '<rect x=".5" y=".5" width="13" height="9" fill="' + NAVY + '" fill-opacity=".3" stroke="' + NAVY + '" stroke-dasharray="2 1.5"/>'), 'hand-built list only'],
    [sw(18, 10, '<rect y="3" width="18" height="4" fill="' + LIGHT + '"/>'), 'collection galleries, rehangs'],
    [sw(14, 10, '<rect x=".5" y=".5" width="13" height="9" fill="' + LIGHT + '" stroke="' + DARK + '"/>'), 'rehang photo set'],
    [sw(18, 10, '<rect y="2" width="18" height="6" fill="url(#s2mc-hatch-gray)"/>'), 'MoMA’s “On view” flag '
      + sw(5, 10, '<circle cx="2.5" cy="5" r="1.7" fill="#7d848b"/>') + 'on ' + sw(5, 10, '<circle cx="2.5" cy="5" r="1.6" fill="#fff" stroke="#8d949b" stroke-width=".8"/>') + 'off', 's2mc-leg-flag'],
    [sw(12, 10, '<rect width="12" height="10" fill="' + PANEL + '"/><rect x="3" width="6" height="10" fill="#fafbfb"/>'), 'museum closed'],
  ].map(d => '<span' + (d[2] ? ' class="' + d[2] + '"' : '') + '>' + d[0] + d[1] + '</span>').join(''))

  fetch('data/s2-most-cast-2006.json?v=1796366956').then(r => r.json()).then(data => {
    var Y0 = 2006, D0 = parse(data.window[0]), D1 = d3.timeDay.offset(parse(data.window[1]), 1)
    var CLOSED = data.closures.map(c => [parse(c[0]), d3.timeDay.offset(parse(c[1]), 1)])
    title.html('Most themed MoMA shows, <span style="white-space: nowrap">' + Y0 + '–2026</span>')
    var counted = r => r.blocks.filter(b => b.flag != 'pre' && !/changes/.test(b.flag || ''))
    // same-maker siblings with the same shows share a row (Oxman's Cartesian Wax and Raycounting)
    var ROWS = {}
    ;['all', 'nodv'].forEach(ev => {
      var rows = data.modes.themed[ev].slice(), ids = r => counted(r).map(b => b.id).sort().join()
      for (var i = 0; i < rows.length; i++) for (var j = rows.length - 1; j > i; j--){
        var a = rows[i], b = rows[j]
        if (ids(a) != ids(b) || !a.makers.some(m => b.makers.includes(m))) continue
        rows[i] = Object.assign({}, a, {short: a.short + ' + ' + b.short, title: a.title + ' + ' + b.title,
          makers: Array.from(new Set(a.makers.concat(b.makers)))})
        rows.splice(j, 1)
      }
      ROWS[ev] = rows
    })

    // ---- bands. pack: Antonelli works grouped by the show they debuted in (debut shows shared by 2+ works), plus works that were
    // in that show and have 2/3+ of their shows inside the pack's shows; then her other works, then works never in her shows
    var DEPT = {'A&D': 'Architecture & Design', 'P&S': 'Painting & Sculpture', 'D&P': 'Drawings & Prints', 'Photo': 'Photography'}
    var lead = r => {
      var c = {}
      counted(r).sort((a, b) => a.S - b.S).forEach((b, i) => (b.cur || []).forEach(n => { c[n] = c[n] || [0, i]; c[n][0]++ }))
      return d3.keys(c).sort((a, b) => c[b][0] - c[a][0] || c[a][1] - c[b][1])[0] || 'no curator on record'
    }
    var by = {
      sub: r => r.sub == 'other' ? 'other design' : r.sub, dept: r => DEPT[r.dept] || r.dept, credit: r => r.credit_c, med: r => r.med_c,
      acq: r => !r.acq ? 'no accession year' : r.acq < 2008 ? 'before 2008' : r.acq == 2008 ? '2008' : r.acq <= 2014 ? '2009–2014' : '2015 on',
      made: r => !r.made_y ? 'date unknown' : r.made_y < 2000 ? 'before 2000' : r.made_y < 2005 ? '2000–2004' : r.made_y < 2010 ? '2005–2009' : '2010 on',
      cur: lead,
    }
    var ORD = {acq: ['before 2008', '2008', '2009–2014', '2015 on', 'no accession year'], made: ['before 2000', '2000–2004', '2005–2009', '2010 on', 'date unknown']}
    function bands(ev, g){
      var rows = ROWS[ev].map(prep), band = new Map(), out
      if (g == 'pack'){
        var ant = rows.filter(r => r.n_ant > 0), debut = new Map()
        ant.forEach(r => { r.deb = counted(r).sort((a, b) => a.S - b.S)[0]; var k = r.deb.id; debut.set(k, (debut.get(k) || []).concat([r])) })
        var packs = Array.from(debut.values()).filter(rs => rs.length > 1).sort((a, b) => a[0].deb.S - b[0].deb.S)
          .map(rs => ({key: rs[0].deb.id, label: rs[0].deb.t.split(':')[0] + ' ' + rs[0].deb.S.getFullYear() + ' pack', rows: rs.slice()}))
        packs.forEach(p => { p.shows = new Set(); p.rows.forEach(r => counted(r).forEach(b => p.shows.add(b.id))) })
        ant.forEach(r => {
          if (packs.some(p => p.rows.includes(r))) return
          var bs = counted(r), p = packs.find(p => bs.some(b => b.id == p.key) && bs.filter(b => p.shows.has(b.id)).length >= bs.length * 2/3)
          if (p) p.rows.push(r)
        })
        var inPack = new Set([].concat(...packs.map(p => p.rows)))
        out = packs.concat([{key: 'ant', label: 'other Antonelli works', rows: ant.filter(r => !inPack.has(r))},
          {key: 'non', label: 'not in her shows', rows: rows.filter(r => !r.n_ant)}])
      } else if (g == 'maker'){
        // makers credited on 2+ rows chain rows into one band; the rest share one band
        var cnt = {}
        rows.forEach(r => r.makers.forEach(m => cnt[m] = (cnt[m] || 0) + 1))
        var groups = []
        rows.forEach(r => {
          var sh = r.makers.filter(m => cnt[m] > 1), gs = groups.filter(x => sh.some(m => x.m.has(m)))
          if (!sh.length) return
          var x = {m: new Set(sh), rows: [r]}
          gs.forEach(y => { y.m.forEach(m => x.m.add(m)); x.rows = x.rows.concat(y.rows); groups.splice(groups.indexOf(y), 1) })
          groups.push(x)
        })
        var inG = new Set([].concat(...groups.map(x => x.rows)))
        var byN = (x, y) => y.n - x.n || d3.ascending(x.short, y.short)
        out = groups.sort((a, b) => b.rows.length - a.rows.length).map(x => {
          var ms = Array.from(new Set([].concat(...x.rows.sort(byN).map(r => r.makers)))).filter(m => x.m.has(m))
          return {key: ms.join(), label: ms.join(' & '), rows: x.rows}
        })
          .concat([{key: 'one', label: 'one row per maker', rows: rows.filter(r => !inG.has(r))}])
      } else {
        rows.forEach(r => { var k = by[g](r); band.set(k, (band.get(k) || []).concat([r])) })
        out = Array.from(band, x => ({key: x[0], label: x[0], rows: x[1]}))
        if (g == 'cur'){   // single-row lead curators share one band
          var one = out.filter(b => b.rows.length == 1)
          if (one.length > 1) out = out.filter(b => b.rows.length > 1).concat([{key: 'other', label: 'other lead curators', rows: [].concat(...one.map(b => b.rows))}])
        }
        out.sort((a, b) => ORD[g] ? ORD[g].indexOf(a.key) - ORD[g].indexOf(b.key) : (a.key == 'other') - (b.key == 'other') || b.rows.length - a.rows.length || d3.ascending(a.label, b.label))
      }
      out = out.filter(b => b.rows.length)
      out.forEach(b => b.rows.sort((x, y) => y.n - x.n || d3.ascending(x.short, y.short)))
      return out
    }

    var span = a => [parse(a[0]), d3.timeDay.offset(parse(a[1]), 1)]
    function prep(r){
      if (r.__p) return r
      r.__p = true
      r.blocks.forEach(b => { var t = span([b.s, b.e]); b.S = t[0]; b.E = t[1] })
      r.coll.forEach(c => { var t = span([c.s, c.e]); c.S = t[0]; c.E = t[1] })
      r.estD = (r.est || []).map(span)
      r.samp = (r.samples || []).map(s => ({d: parse(s[0]), on: s[1], r: r}))
      // shows that overlap in time share the row in lanes
      var pack = (ms, f) => {
        var lanes = []
        ms.slice().sort((a, b) => a.S - b.S || a.E - b.E).forEach(x => {
          var i = lanes.findIndex(end => end <= x.S)
          if (i < 0){ i = lanes.length; lanes.push(0) }
          lanes[i] = x.E; x[f] = i
        })
        return Math.max(1, lanes.length)
      }
      r.nLanes = pack(r.blocks, 'lane')
      r.ant = r.n_ant > r.n / 2
      return r
    }
    var L, svg, labels, lastW = 0, pointerType = 'mouse'
    function build(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastW) return false
      lastW = width
      chart.html('')
      var m = width < 600
      L = {m: m, W: width, rowH: m ? 16 : 22, blockH: m ? 10 : 13, lineH: m ? 3 : 4, thumb: m ? 14 : 20, labelW: m ? 98 : 206,
        glabH: m ? 14 : 16, groupGap: m ? 22 : 26}
      L.sx0 = L.labelW + (m ? 4 : 10)
      L.sx1 = width - 1
      L.barY = m ? 17 : 20
      L.barH = m ? 7 : 9
      L.rowsTop = L.barY + L.barH + (m ? 30 : 34)
      L.x = d3.scaleTime().domain([D0, D1]).range([L.sx0, L.sx1])

      svg = chart.append('svg').at({width: width, height: 600})
      var defs = svg.append('defs')
      var hatch = (id, bg, fg, w) => {
        var p = defs.append('pattern').at({id: id, width: 4, height: 4})
          .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
        if (bg) p.append('rect').at({width: 4, height: 4, fill: bg})
        p.append('rect').at({width: w, height: 4, fill: fg})
      }
      hatch('s2mc-hatch-navy', '#d2d7de', NAVY, 1.6)
      hatch('s2mc-hatch-gray', null, '#aeb4ba', 1.3)
      svg.append('g.s2mc-head-g')
      svg.append('g.s2mc-panels')
      svg.append('g.s2mc-rows')
      svg.append('g.s2mc-axes')
      var cross = svg.append('g.s2mc-cross').st({display: 'none'})
      cross.append('path')
      cross.append('text')
      labels = chart.append('div.s2mc-labels')

      svg.on('pointermove', pmove).on('pointerdown', function(){ pointerType = d3.event.pointerType; pmove() })
        .on('pointerleave', () => { if (pointerType == 'mouse'){ hideCross(); hideTip() } })
        // a click listener makes the strip a tap target for Chrome's touch adjustment, which otherwise moves taps on the
        // first blocks of a row onto the label beside them (whose second tap opens moma.org)
        .on('click', () => {})
      return true
    }

    update = function(anim){
      build()
      var dur = anim ? 650 : 0
      tg.selectAll('.s2mc-toggle').each(function(t){ d3.select(this).selectAll('button').classed('on', d => S[t[0]] == d[0]) })
      gt.selectAll('button').classed('on', d => S.g == d[0])
      legend.select('.s2mc-leg-flag').classed('off', !S.flag)

      // ---- bands of rows
      var groups = bands(S.ev, S.g), all = [], y = L.rowsTop
      groups.forEach((g, gi) => {
        y += gi ? L.groupGap : L.glabH
        g.y0 = y
        g.rows.forEach(r => { all.push({key: 'w' + r.k, r: r, y: y}); y += L.rowH })
        g.y1 = y
      })
      L.bottom = y
      var H = y + (L.m ? 30 : 34)
      svg.transition().duration(dur).at({height: H})
      var cnt = d => d.r.n

      // ---- header: every work, binned by show count
      var h = data.hist[S.ev], sum = f => d3.sum(d3.keys(h).filter(f), k => h[k])
      var segs = [['1 show', h[1]], ['2', h[2]], ['3', h[3]]].concat(d3.range(4, data.th).map(k => [k + '', h[k]]), [[data.th + '+ shows', sum(k => +k >= data.th)]])
      head.html('<b>' + comma(data.n_pool[S.ev]) + '</b> works in themed shows since ' + Y0)
      var tot = d3.sum(segs, s => s[1]), bx = d3.scaleLinear().domain([0, tot]).range([0, L.W]), acc = 0
      var SEGC = segs.length == 4 ? ['#d3d7db', '#a9afb5', '#7a8188', '#111'] : ['#d3d7db', '#b5bbc1', '#979ea5', '#737a81', '#111']
      segs.forEach((s, i) => { s.x0 = bx(acc); acc += s[1]; s.x1 = bx(acc); s.c = SEGC[i]; s.i = i })
      var hg = svg.select('.s2mc-head-g')
      var sg = hg.selectAll('rect.s2mc-seg').data(segs, (s, i) => i)
      sg.exit().remove()
      sg.enter().append('rect.s2mc-seg').at({y: L.barY, height: L.barH, x: L.W, width: 0}).merge(sg)
        .transition().duration(dur).at({x: s => s.x0, width: s => Math.max(1.5, s.x1 - s.x0), fill: s => s.c})
      var sl = hg.selectAll('text.s2mc-seglab').data(segs, (s, i) => i)
      sl.exit().remove()
      sl = sl.enter().append('text.s2mc-seglab').at({y: L.barY - 5}).merge(sl).classed('top', s => s.i == segs.length - 1)
        .html(s => s.i == 0 || s.i == segs.length - 1 ? '<tspan class="b">' + esc(s[0]) + '</tspan> ' + comma(s[1]) : esc(s[0]) + ' · ' + comma(s[1]))
      // right to left: each label ends at its slice, pushed left of the label after it; the first starts at 0
      var nextX = L.W + (L.m ? 7 : 10)
      sl.nodes().slice().reverse().forEach(n => {
        var s = n.__data__, w = n.getComputedTextLength()
        if (s.i == 0) return d3.select(n).at({x: 0, textAnchor: 'start'})
        var x = Math.min(s.x1, nextX - (L.m ? 7 : 10))
        d3.select(n).at({x: x, textAnchor: 'end'})
        nextX = x - w
      })

      // ---- panels: gray plot areas, white year lines, pale closures, per group
      var years = d3.range(Y0, 2027).map(y => new Date(y, 0, 1))
      var pg = svg.select('.s2mc-panels').selectAll('g.s2mc-panel').data(groups, (g, i) => i)
      pg.exit().transition().duration(dur/2).st({opacity: 0}).remove()
      var pe = pg.enter().append('g.s2mc-panel').st({opacity: 0})
      pe.append('rect.s2mc-pbg').at({x: L.sx0, width: L.sx1 - L.sx0, fill: PANEL})
      pe.appendMany('rect.s2mc-closed', CLOSED).at({x: c => L.x(c[0]), width: c => L.x(c[1]) - L.x(c[0]), fill: '#fafbfb'})
      pe.appendMany('path.s2mc-yl', years.slice(1)).at({stroke: '#fff', strokeWidth: 1})
      pe.append('text.s2mc-glabel').at({x: 0, y: g => g.y0 - 9})
      pg = pe.merge(pg)
      pg.transition().duration(dur).st({opacity: 1})
      pg.select('.s2mc-glabel').text(g => g.label).transition().duration(dur).at({y: g => g.y0 - 9})
      var py0 = g => g.y0 - 3, ph = g => g.y1 - g.y0 + 6
      pg.selectAll('.s2mc-pbg, .s2mc-closed').transition().duration(dur).at({y: function(){ return py0(d3.select(this.parentNode).datum()) },
        height: function(){ return ph(d3.select(this.parentNode).datum()) }})
      pg.selectAll('.s2mc-yl').transition().duration(dur).at({d: function(t){ var g = d3.select(this.parentNode).datum(); return 'M' + L.x(t) + ',' + py0(g) + 'v' + ph(g) }})

      // ---- axes: years over and under the strips
      var ax = svg.select('.s2mc-axes')
      var yt = L.m ? years.filter(t => (t.getFullYear() - Y0) % 3 == 0) : years
      var yl = ax.selectAll('text.s2mc-year').data(yt.concat(yt), (t, i) => i)
      yl.enter().append('text.s2mc-year').merge(yl).at({x: t => L.x(t) + (L.m ? 0 : (L.x(new Date(t.getFullYear() + 1, 0, 1)) - L.x(t))/2), textAnchor: 'middle'})
        .text(t => '’' + String(t.getFullYear()).slice(2))
        .transition().duration(dur).at({y: (t, i) => i < yt.length ? L.rowsTop - 7 : L.bottom + 14})
      var nl = ax.selectAll('text.s2mc-nlab').data(L.m ? [] : [0])
      nl.enter().append('text.s2mc-nlab').text('shows').at({x: L.labelW, y: L.rowsTop - 7, textAnchor: 'end'})

      // ---- rows
      var rg = svg.select('.s2mc-rows').selectAll('g.s2mc-row').data(all, d => d.key)
      rg.exit().transition().duration(dur/2).st({opacity: 0}).remove()
      var re = rg.enter().append('g.s2mc-row').st({opacity: 0}).at({transform: d => 'translate(0,' + d.y + ')'})
      re.append('g.s2mc-coll'); re.append('g.s2mc-est'); re.append('g.s2mc-blocks'); re.append('g.s2mc-samp')
      rg = re.merge(rg)
      rg.transition().duration(dur).st({opacity: 1}).at({transform: d => 'translate(0,' + d.y + ')'})
      var cy = L.rowH/2 - (L.m ? .5 : 1)
      var X = t => Math.max(L.sx0, Math.min(L.sx1, L.x(t)))

      rg.each(function(d){
        var g = d3.select(this), r = d.r
        // collection runs: one thin line under the show blocks
        var nl = r.nLanes, bh = nl > 1 ? (L.blockH - (nl - 1)) / nl : L.blockH
        var laneY = x => cy - L.blockH/2 + x.lane*(bh + 1)
        var cs = g.select('.s2mc-coll').selectAll('rect').data(r.coll, c => c.s + c.t)
        cs.exit().remove()
        cs.enter().append('rect').at({fill: LIGHT, y: cy - L.lineH/2, height: L.lineH}).merge(cs)
          .at({x: c => X(c.S), width: c => Math.max(1, X(c.E) - X(c.S))})
        var es = g.select('.s2mc-est').selectAll('rect').data(S.flag ? r.estD : [], e => +e[0])
        es.exit().transition().duration(dur/2).st({opacity: 0}).remove()
        es.enter().append('rect').st({opacity: 0}).at({fill: 'url(#s2mc-hatch-gray)'}).merge(es)
          .at({x: e => X(e[0]), width: e => Math.max(1, X(e[1]) - X(e[0])), y: cy - L.lineH/2 - 1, height: L.lineH + 2})
          .transition().duration(dur).st({opacity: 1})
        var bs = g.select('.s2mc-blocks').selectAll('rect.s2mc-block').data(r.blocks, b => b.id)
        bs.exit().transition().duration(dur/2).st({opacity: 0}).remove()
        bs.enter().append('rect.s2mc-block').st({opacity: 0}).at({y: laneY, height: bh}).merge(bs)
          .each(function(b){ b.row = d })
          .classed('pre', b => b.flag == 'pre').classed('hand', b => /hand/.test(b.flag || '')).classed('cite', b => /citation/.test(b.flag || ''))
          .classed('chg', b => /changes/.test(b.flag || ''))
          .at({x: b => X(b.S), width: b => Math.max(L.m ? 1.5 : 2, X(b.E) - X(b.S) - (L.m ? .5 : 1)),
            fill: b => /citation/.test(b.flag || '') ? 'url(#s2mc-hatch-navy)' : /changes/.test(b.flag || '') ? LIGHT : b.c == 'ta' ? NAVY : DARK,
            stroke: b => /hand|changes/.test(b.flag || '') ? (b.c == 'ta' ? NAVY : DARK) : 'none'})
          .transition().duration(dur).st({opacity: 1}).at({y: laneY, height: bh})
        var ss = g.select('.s2mc-samp').selectAll('circle').data(S.flag ? r.samp : [], s => +s.d)
        ss.exit().remove()
        ss.enter().append('circle.s2mc-sample').merge(ss)
          .classed('off', s => !s.on)
          .at({cx: s => X(s.d), cy: cy + L.blockH/2 + (L.m ? 1.9 : 2.6), r: L.m ? 1.1 : 1.5})
        // wider invisible targets for the sample ticks
        var sh = g.select('.s2mc-samp').selectAll('rect.s2mc-sample-hit').data(S.flag ? r.samp : [], s => +s.d)
        sh.exit().remove()
        sh.enter().append('rect.s2mc-sample-hit').merge(sh)
          .at({x: s => X(s.d) - 3, width: 6, y: cy + L.blockH/2, height: L.rowH - (cy + L.blockH/2), fill: 'transparent'})
      })

      // ---- labels (HTML over the svg, so thumbnails can carry referrerpolicy)
      var lb = labels.selectAll('div.s2mc-label').data(all, d => d.key)
      lb.exit().transition().duration(dur/2).st({opacity: 0}).remove()
      var le = lb.enter().append('div.s2mc-label').st({opacity: 0, top: d => d.y + 'px', height: L.rowH + 'px', width: L.labelW + 'px'})
        .on('mouseover', d => { if (pointerType == 'mouse') labelTip(d) }).on('mousemove', () => { if (pointerType == 'mouse') moveTip() })
        .on('mouseout', () => { if (pointerType == 'mouse') hideTip() })
        .on('click', function(d){
          if (pointerType != 'mouse' && tooltip.datum() !== d){ labelTip(d); return }
          window.open('https://www.moma.org/collection/works/' + d.r.oid, '_blank')
        })
      le.append('span.s2mc-thumb').st({width: L.thumb + 'px', height: L.thumb + 'px'})
        .filter(d => d.r.img).append('img').at({referrerpolicy: 'no-referrer', alt: '', loading: 'lazy', src: d => d.r.img})
        .on('error', function(){ this.remove() })
      le.append('span.s2mc-title')
      le.append('span.s2mc-badge')
      lb = le.merge(lb)
      lb.classed('ant', d => d.r.ant)
      lb.select('.s2mc-title').text(d => (L.m && TINY[d.r.k]) || d.r.short)
      lb.select('.s2mc-badge').text(cnt).classed('zero', d => !cnt(d)).classed('ant', d => d.r.ant)
      lb.transition().duration(dur).st({opacity: 1, top: d => d.y + 'px'})
      L.all = all
    }

    // ---- crosshair and tooltips
    function pmove(){
      var e = d3.event, p = d3.mouse(svg.node()), t = e.target, td = t.__data__
      var inStrip = p[0] >= L.sx0 && p[0] <= L.sx1 && p[1] >= L.rowsTop - 14 && p[1] <= L.bottom + 4
      var row = L.all.find(d => p[1] >= d.y && p[1] < d.y + L.rowH)
      if (!inStrip){ hideCross(); if (pointerType == 'mouse') hideTip(); return }
      var day = d3.timeDay.floor(L.x.invert(p[0]))
      showCross(p[0], day)
      if (t.classList.contains('s2mc-block')) return blockTip(td, e)
      if (t.classList.contains('s2mc-sample') || t.classList.contains('s2mc-sample-hit')) return sampleTip(td, e)
      dayTip(day, e)
    }
    function showCross(px, day){
      var c = svg.select('.s2mc-cross').st({display: null})
      c.select('path').at({d: 'M' + px + ',' + (L.rowsTop - 18) + 'V' + (L.bottom + 3)})
      var right = px > (L.sx0 + L.sx1)/2
      c.select('text').at({x: px + (right ? -4 : 4), y: L.rowsTop - 20, textAnchor: right ? 'end' : 'start'}).text(fmtD(day))
    }
    function hideCross(){ if (svg) svg.select('.s2mc-cross').st({display: 'none'}); dim(null) }
    function dim(id){
      svg.classed('s2mc-dimming', !!id)
      svg.selectAll('rect.s2mc-block').classed('on', b => b.id == id)
    }
    var closedOn = day => CLOSED.some(c => day >= c[0] && day < c[1])
    var inSpan = (day, a, b) => day >= a && day < b
    function dayTip(day, e){
      dim(null)
      var html = '<div class="s2mc-tip-date">' + fmtD(day) + '</div>'
      if (closedOn(day)){ html += '<div class="s2mc-tip-sub">Museum closed</div>'; return showTip(html, e) }
      var shows = new Map(), coll = [], flag = []
      L.all.forEach(d => {
        var r = d.r, bl = r.blocks.filter(b => inSpan(day, b.S, b.E))
        bl.forEach(b => { if (!shows.has(b.id)) shows.set(b.id, {b: b, rows: []}); shows.get(b.id).rows.push(r.short) })
        if (bl.length) return
        if (r.coll.some(c => inSpan(day, c.S, c.E))) coll.push(r.short)
        else if (S.flag && r.estD.some(x => inSpan(day, x[0], x[1]))) flag.push(r.short)
      })
      var uniq = a => Array.from(new Set(a))
      shows.forEach(s => {
        html += '<div class="s2mc-tip-grp"><i style="background:' + (/changes/.test(s.b.flag || '') ? LIGHT : s.b.c == 'ta' ? NAVY : DARK) + '"></i><b' + (s.b.c == 'ta' ? ' class="a"' : '') + '>'
          + esc(s.b.t) + '</b>' + (/citation/.test(s.b.flag || '') ? ' (label citation)' : '') + ': ' + esc(uniq(s.rows).join(', ')) + '</div>'
      })
      if (coll.length) html += '<div class="s2mc-tip-grp"><i style="background:' + LIGHT + '"></i><b>collection galleries</b>: ' + esc(uniq(coll).join(', ')) + '</div>'
      if (flag.length) html += '<div class="s2mc-tip-grp"><i class="h"></i><b>by MoMA’s flag only</b>: ' + esc(uniq(flag).join(', ')) + '</div>'
      if (!shows.size && !coll.length && !flag.length) html += '<div class="s2mc-tip-sub">none of these works on record</div>'
      showTip(html, e)
    }
    function blockTip(b, e){
      dim(b.id)
      var note = b.flag == 'pre' ? 'opened before ' + Y0 + ', not counted' : [/citation/.test(b.flag || '') ? 'label citation only' : '',
        /hand/.test(b.flag || '') ? 'hand-built list only' : '', /imputed/.test(b.flag || '') ? 'end date estimated' : '',
        /changes/.test(b.flag || '') ? 'install photos of collection rehangs, dated by year' : ''].filter(x => x).join(' · ')
      var chg = /changes/.test(b.flag || '')
      showTip('<div class="s2mc-tip-title">' + esc(b.t) + '</div>'
        + '<div class="s2mc-tip-sub">' + (chg ? b.S.getFullYear() : fmtD(b.S) + ' – ' + fmtD(d3.timeDay.offset(b.E, -1))) + (b.venue ? ' · ' + esc(b.venue) : '') + '</div>'
        + (b.cur && b.cur.length ? '<div class="s2mc-tip-cur">' + b.cur.map(c => c == 'Paola Antonelli' ? '<b class="a">' + c + '</b>' : esc(c)).join(', ') + '</div>' : '')
        + (note ? '<div class="s2mc-tip-note">' + note + '</div>' : '')
        + '<div class="s2mc-tip-sub">' + esc(b.row.r.short) + '</div>', e)
    }
    function sampleTip(s, e){
      dim(null)
      showTip('<div class="s2mc-tip-sub">moma.org page said <b>' + (s.on ? 'On view' : 'Not on view') + '</b>, ' + fmtD(s.d) + '</div>'
        + '<div class="s2mc-tip-sub">' + esc(s.r.short) + '</div>', e)
    }
    function labelTip(d){
      var r = d.r, e = d3.event
      var shows = r.blocks.filter(b => b.flag != 'pre')
      showTip((r.img ? '<img class="s2mc-tip-img" src="' + esc(r.img) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="s2mc-tip-title">' + esc(r.title) + '</div>'
        + '<div class="s2mc-tip-sub">' + esc(r.artist) + (r.made ? ', ' + esc(r.made) : '') + (r.dept ? ' · ' + esc(r.dept) : '') + '</div>'
        + '<div class="s2mc-tip-sub">' + r.n + ' themed show' + (r.n == 1 ? '' : 's') + ' since ' + Y0 + ', ' + r.n_ant + ' crediting Antonelli'
        + '</div>'
        + shows.map(b => '<div class="s2mc-tip-show' + (b.c == 'ta' ? ' a' : '') + '">' + b.S.getFullYear() + ' ' + esc(b.t)
          + (/citation/.test(b.flag || '') ? ' (label citation)' : /hand/.test(b.flag || '') ? ' (hand-built list)' : /changes/.test(b.flag || '') ? ' (rehang photo set)' : '') + '</div>').join(''), e)
      tooltip.datum(d)
      tooltip.select('img').on('load', () => moveTip(lastE))
    }
    function showTip(html, e){
      tooltip.html(html).classed('tooltip-hidden', false).classed('s2mc-tip', true).datum(null)
      moveTip(e)
    }
    var lastE
    function moveTip(e){
      e = e || d3.event
      if (!e || e.pageX == null) e = lastE
      if (!e || e.pageX == null) return
      lastE = e
      var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
      var left = Math.max(window.scrollX + 4, Math.min(e.pageX + 14, window.scrollX + window.innerWidth - tw - 8))
      var top = e.pageY + 18
      if (e.clientY + 18 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 14)
      tooltip.st({left: left, top: top})
    }
    function hideTip(){ tooltip.classed('tooltip-hidden', true).classed('s2mc-tip', false).datum(null) }
    d3.select(document).on('pointerdown.s2mc', () => {
      pointerType = d3.event.pointerType || 'mouse'
      if (pointerType == 'mouse' || chart.node().contains(d3.event.target)) return
      hideTip(); hideCross()
    })

    // modes that split the rows into a single band, or into nothing but singletons, are dropped
    var dropped = GROUPS.filter(g => { var b = bands('all', g[0]); return b.length < 2 || b.every(x => x.rows.length == 1) })
    if (dropped.length) console.log('s2-most-cast: group modes dropped', dropped.map(g => g[1]))
    gt.appendMany('button', GROUPS.filter(g => !dropped.includes(g))).text(d => d[1]).on('click', d => { S.g = d[0]; update(true) })
    update(false)
    d3.select(window).on('resize.s2mc', () => { if (Math.min(1000, chart.node().getBoundingClientRect().width || 1000) != lastW) update(false) })
  })
}
