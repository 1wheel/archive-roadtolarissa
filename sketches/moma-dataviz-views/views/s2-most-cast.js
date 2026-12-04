// s2-most-cast: the collection works in the most themed MoMA shows since 2006 (toggle: since 2011). One row per work: each show is a block at its
// real dates (navy = Paola Antonelli credited), collection-gallery and rehang runs a thin gray line, MoMA's own On view flag
// (Wayback samples of the work page) hatched; days on view at the right on one 0–open-days scale. Header: every work in a themed
// show in the window, binned by show count, its top slice (5+ since 2006, 4+ since 2011) opening into the rows. Then famous paintings and collection-gallery data
// vis for reference. Toggles: window, settings (adds rehangs and collection galleries), evidence, flag.
// Data: data/s2-most-cast-2006.json, data/s2-most-cast-2011.json (data/build_s2-most-cast.py [y0]).
window.views = window.views || {}
window.views['s2-most-cast'] = function(sel){
  var NAVY = '#1d3557', DARK = '#555', LIGHT = '#c3c8cd', PANEL = '#EAECED'
  var comma = d3.format(','), parse = d3.timeParse('%Y-%m-%d'), fmtD = d3.timeFormat('%b %-d, %Y')
  var S = {win: '2006', mode: 'themed', ev: 'all', flag: true}
  var TINY = {o163891: 'Solar bowl', o143181: 'Bio. Clock', o146624: 'Sweeper’s', o110123: 'Genomic', o188563: 'Power sym.',
    o188386: 'Kare icons', o199050: 'Landscapes', o127398: 'Metronome', o78526: 'Migration', o133319: 'Inside/Out',
    o79766: 'Demoiselles', o78682: 'Boogie W.', o79802: 'Starry Night', o8690: 'Arntz chart', o110423: '$1M Blocks',
    o401279: 'Anatomy AI', o80383: 'Knapsack', o112524: 'Tanya', o150143: 'Shooting', o167211: 'Medea II–IV',
    o81442: 'Bontecou', o78386: 'One: No. 31', o80772: 'Back I–IV', o131041: 'Signs of Life', o110349: 'History Flow',
    o110254: 'Honeycomb', o115852: 'Cart. Wax', o52050: 'Food/Spirit', o36965: 'Pollock', o79269: 'Airplane', o110222: 'GROW'}
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])

  var root = sel.append('div.s2mc')
  var title = root.append('h3')
  var tg = root.append('div.s2mc-toggles')
  var legend = root.append('div.s2mc-legend')
  var head = root.append('div.s2mc-head')
  var chart = root.append('div.s2mc-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var update = () => {}

  var TOG = [['win', [['2006', '2006–2026'], ['2011', '2011–2026']]], ['mode', [['themed', 'themed shows'], ['settings', '+ rehangs & collection galleries']]],
    ['ev', [['all', 'all evidence'], ['nodv', 'no hand-added evidence']]],
    ['flag', [[false, 'records only'], [true, '+ MoMA’s on-view flag']]]]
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

  Promise.all(['2006', '2011'].map(y => fetch('data/s2-most-cast-' + y + '.json').then(r => r.json()))).then(ds => {
    var DATA = {2006: ds[0], 2011: ds[1]}, data, D0, D1, Y0, CLOSED
    function setWin(){
      data = DATA[S.win]; Y0 = +S.win
      D0 = parse(data.window[0]); D1 = d3.timeDay.offset(parse(data.window[1]), 1)
      CLOSED = data.closures.map(c => [parse(c[0]), d3.timeDay.offset(parse(c[1]), 1)])
      title.html('Most themed MoMA shows, <span style="white-space: nowrap">' + Y0 + '–2026</span>, and days on view')
    }
    var span = a => [parse(a[0]), d3.timeDay.offset(parse(a[1]), 1)]
    function prep(r){
      if (r.__p) return r
      r.__p = true
      r.blocks.forEach(b => { var t = span([b.s, b.e]); b.S = t[0]; b.E = t[1] })
      r.coll.forEach(c => { var t = span([c.s, c.e]); c.S = t[0]; c.E = t[1] })
      r.estD = (r.est || []).map(span)
      r.samp = (r.samples || []).map(s => ({d: parse(s[0]), on: s[1], r: r}))
      // marks that overlap in time share the row in lanes: shows alone (themed mode), shows + collection runs (settings mode)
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
      r.nLanes2 = pack(r.blocks.concat(r.coll), 'lane2')
      r.ant = r.n_ant > r.n / 2
      return r
    }
    // a reference row without hand-added evidence: its own blocks, days and flag spans; its own copies of the runs (lanes differ)
    var refRow = (r, ev) => ev == 'nodv' ? (r.__nd || (r.__nd = prep(Object.assign({}, r, r.nodv, {__p: false, coll: r.coll.map(c => Object.assign({}, c))})))) : prep(r)

    var L, svg, labels, lastW = 0, pointerType = 'mouse'
    function build(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastW) return false
      lastW = width
      chart.html('')
      var m = width < 600
      L = {m: m, W: width, rowH: m ? 16 : 22, blockH: m ? 10 : 13, lineH: m ? 3 : 4, thumb: m ? 14 : 18,
        labelW: m ? 98 : 206, daysW: m ? 64 : 200, gap: m ? 6 : 14, groupGap: m ? 30 : 38}
      L.sx0 = L.labelW + (m ? 4 : 10)
      L.sx1 = width - L.daysW - L.gap
      L.dx0 = L.sx1 + L.gap
      L.dbarW = m ? L.daysW : L.daysW - 46
      L.barY = m ? 17 : 20
      L.barH = m ? 7 : 9
      L.rowsTop = L.barY + L.barH + (m ? 46 : 52)
      L.x = d3.scaleTime().domain([D0, D1]).range([L.sx0, L.sx1])
      L.dx = d3.scaleLinear().domain([0, data.open_days]).range([0, L.dbarW])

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
      if (data !== DATA[S.win]){ setWin(); lastW = 0; anim = false }
      build()
      var dur = anim ? 650 : 0
      tg.selectAll('.s2mc-toggle').each(function(t){ d3.select(this).selectAll('button').classed('on', d => S[t[0]] == d[0]) })
      legend.select('.s2mc-leg-flag').classed('off', !S.flag)

      // ---- rows and groups
      // rows keyed by work, so a reference work that joins the main list (Starry Night, settings mode) moves there, not shown twice
      var main = data.modes[S.mode][S.ev].map(r => ({key: 'w' + r.k, r: prep(r)}))
      var inMain = new Set(main.map(d => d.r.k))
      var groups = [{label: '', rows: main}]
      data.refs.forEach(g => groups.push({label: g.label, rows: g.rows.filter(r => !inMain.has(r.k)).map(r => ({key: 'w' + r.k, r: refRow(r, S.ev)}))}))
      var y = L.rowsTop, all = []
      groups.forEach((g, gi) => {
        if (gi) y += L.groupGap
        g.y0 = y
        g.rows.forEach(d => { d.y = y; y += L.rowH; all.push(d) })
        g.y1 = y
      })
      L.bottom = y
      var H = y + (L.m ? 30 : 34)
      svg.transition().duration(dur).at({height: H})
      var cnt = d => S.mode == 'settings' && d.r.n_set != null ? d.r.n_set : d.r.n

      // ---- header: every work, binned; the top bin opens into the rows
      var segs
      if (S.mode == 'themed'){
        var h = data.hist[S.ev], sum = f => d3.sum(d3.keys(h).filter(f), k => h[k])
        segs = [['1 show', h[1]], ['2', h[2]], ['3', h[3]]].concat(d3.range(4, data.th).map(k => [k + '', h[k]]), [[data.th + '+ shows', sum(k => +k >= data.th)]])
        head.html('<b>' + comma(data.n_pool[S.ev]) + '</b> works in themed shows since ' + Y0)
      } else {
        var hs = data.hist_settings[S.ev], sm = f => d3.sum(d3.keys(hs).filter(f), k => hs[k])
        segs = [['1 setting', hs[1]], ['2', hs[2]], ['3', hs[3]], ['4–5', sm(k => +k == 4 || +k == 5)], ['6+ settings', sm(k => +k >= 6)]]
        head.html('<b>' + comma(sm(() => true)) + '</b> works in themed shows, collection galleries or rehangs since ' + Y0)
      }
      var tot = d3.sum(segs, s => s[1]), bx = d3.scaleLinear().domain([0, tot]).range([0, L.W]), acc = 0
      var SEGC = segs.length == 4 ? ['#d3d7db', '#a9afb5', '#7a8188', '#111'] : ['#d3d7db', '#b5bbc1', '#979ea5', '#737a81', '#111']
      segs.forEach((s, i) => { s.x0 = bx(acc); acc += s[1]; s.x1 = bx(acc); s.c = SEGC[i]; s.i = i })
      var hg = svg.select('.s2mc-head-g')
      var last = segs[segs.length - 1]
      var fun = hg.selectAll('path.s2mc-funnel').data([0])
      fun.enter().append('path.s2mc-funnel').merge(fun).transition().duration(dur)
        .at({d: 'M' + last.x0 + ',' + (L.barY + L.barH) + 'L' + L.W + ',' + (L.barY + L.barH) + 'L' + L.W + ',' + (L.rowsTop - 3) + 'L0,' + (L.rowsTop - 3) + 'Z'})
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
      var pe = pg.enter().append('g.s2mc-panel')
      pe.append('rect.s2mc-pbg').at({x: L.sx0, width: L.sx1 - L.sx0, fill: PANEL})
      pe.append('rect.s2mc-dbg').at({x: L.dx0, width: L.dbarW, fill: PANEL})
      pe.appendMany('rect.s2mc-closed', CLOSED).at({x: c => L.x(c[0]), width: c => L.x(c[1]) - L.x(c[0]), fill: '#fafbfb'})
      pe.appendMany('path.s2mc-yl', years.slice(1)).at({stroke: '#fff', strokeWidth: 1})
      pe.appendMany('path.s2mc-dl', d3.range(1000, data.open_days, 1000)).at({stroke: '#fff', strokeWidth: 1})
      pe.append('text.s2mc-glabel').at({x: 0})
      pg = pe.merge(pg)
      pg.select('.s2mc-glabel').text(g => g.label)
      var py0 = g => g.y0 - 3, ph = g => g.y1 - g.y0 + 6
      pg.select('.s2mc-glabel').transition().duration(dur).at({y: g => g.y0 - 9})
      pg.selectAll('.s2mc-pbg, .s2mc-dbg, .s2mc-closed').transition().duration(dur).at({y: function(){ return py0(d3.select(this.parentNode).datum()) },
        height: function(){ return ph(d3.select(this.parentNode).datum()) }})
      pg.selectAll('.s2mc-yl').transition().duration(dur).at({d: function(t){ var g = d3.select(this.parentNode).datum(); return 'M' + L.x(t) + ',' + py0(g) + 'v' + ph(g) }})
      pg.selectAll('.s2mc-dl').transition().duration(dur).at({d: function(v){ var g = d3.select(this.parentNode).datum(); return 'M' + (L.dx0 + L.dx(v)) + ',' + py0(g) + 'v' + ph(g) }})

      // ---- axes: years over and under the strips, a days scale over the bars, the median work
      var ax = svg.select('.s2mc-axes')
      var yt = L.m ? years.filter(t => (t.getFullYear() - Y0) % 3 == 0) : years
      var yl = ax.selectAll('text.s2mc-year').data(yt.concat(yt), (t, i) => i)
      yl.enter().append('text.s2mc-year').merge(yl).at({x: t => L.x(t) + (L.m ? 0 : (L.x(new Date(t.getFullYear() + 1, 0, 1)) - L.x(t))/2), textAnchor: 'middle'})
        .text(t => '’' + String(t.getFullYear()).slice(2))
        .transition().duration(dur).at({y: (t, i) => i < yt.length ? L.rowsTop - 7 : L.bottom + 14})
      var dt = L.m ? [data.open_days] : [0, 2000, data.open_days]
      ax.selectAll('text.s2mc-dtick').data(dt).enter().append('text.s2mc-dtick')
        .at({x: v => L.dx0 + L.dx(v), y: L.rowsTop - 7, textAnchor: (v, i) => i == dt.length - 1 ? 'end' : i == 0 ? 'start' : 'middle'})
        .text(v => v == data.open_days ? comma(v) : v ? comma(v) : '0')
      ax.selectAll('text.s2mc-dtitle').data([0]).enter().append('text.s2mc-dtitle')
        .at({x: L.m ? L.W : L.dx0, y: L.rowsTop - 20, textAnchor: L.m ? 'end' : 'start'}).text('days on view')
      var med = ax.selectAll('path.s2mc-med').data([0])
      med.enter().append('path.s2mc-med').merge(med).transition().duration(dur)
        .at({d: 'M' + (L.dx0 + L.dx(data.median_days)) + ',' + (L.rowsTop - 3) + 'V' + (L.bottom + 3)})
      var ml = ax.selectAll('text.s2mc-medl').data([0])
      ml.enter().append('text.s2mc-medl').text((L.m ? 'median ' : 'median work ') + data.median_days)
        .at({x: L.dx0 + L.dx(data.median_days) - 2, textAnchor: 'start'}).merge(ml)
        .transition().duration(dur).at({y: L.bottom + 14})
      var nl = ax.selectAll('text.s2mc-nlab').data(L.m ? [] : [0])
      nl.enter().append('text.s2mc-nlab').text('shows').at({x: L.labelW, y: L.rowsTop - 7, textAnchor: 'end'}).merge(nl)
        .text(S.mode == 'settings' ? 'settings' : 'shows')

      // ---- rows
      var rg = svg.select('.s2mc-rows').selectAll('g.s2mc-row').data(all, d => d.key)
      rg.exit().transition().duration(dur/2).st({opacity: 0}).remove()
      var re = rg.enter().append('g.s2mc-row').st({opacity: 0}).at({transform: d => 'translate(0,' + d.y + ')'})
      re.append('g.s2mc-coll'); re.append('g.s2mc-est'); re.append('g.s2mc-blocks'); re.append('g.s2mc-samp'); re.append('g.s2mc-days')
      re.select('.s2mc-days').append('text.s2mc-dval')
      rg = re.merge(rg)
      rg.transition().duration(dur).st({opacity: 1}).at({transform: d => 'translate(0,' + d.y + ')'})
      var cy = L.rowH/2 - (L.m ? .5 : 1)
      var X = t => Math.max(L.sx0, Math.min(L.sx1, L.x(t)))

      rg.each(function(d){
        var g = d3.select(this), r = d.r
        // settings mode: each collection run becomes a block of its own; themed mode: one thin line
        var set = S.mode == 'settings', nl = set ? r.nLanes2 : r.nLanes, bh = nl > 1 ? (L.blockH - (nl - 1)) / nl : L.blockH
        var laneY = x => cy - L.blockH/2 + x[set ? 'lane2' : 'lane']*(bh + 1)
        var cs = g.select('.s2mc-coll').selectAll('rect').data(r.coll, c => c.s + c.t)
        cs.exit().remove()
        cs.enter().append('rect').at({fill: LIGHT, y: cy - L.lineH/2, height: L.lineH}).merge(cs)
          .at({x: c => X(c.S), width: c => Math.max(1, X(c.E) - X(c.S) - (set ? 1 : 0))})
          .transition().duration(dur).at({y: c => set ? laneY(c) : cy - L.lineH/2, height: set ? bh : L.lineH, fill: set ? '#b9bfc5' : LIGHT})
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
        // days bar: Antonelli shows, other themed shows, collection displays only, then the flag's extra days hatched
        var dd = r.days, segs = [[dd.ta, NAVY], [dd.themed - dd.ta, DARK], [dd.rec - dd.themed, LIGHT], [S.flag ? dd.flag - dd.rec : 0, 'url(#s2mc-hatch-gray)']]
        var a0 = 0
        segs.forEach(s => { s.x = L.dx0 + L.dx(a0); a0 += s[0]; s.w = L.dx(s[0]) })
        var db = g.select('.s2mc-days').selectAll('rect').data(segs, (s, i) => i)
        db.enter().append('rect').at({x: L.dx0, width: 0, y: cy - L.blockH/2, height: L.blockH}).merge(db)
          .at({fill: s => s[1]}).transition().duration(dur).at({x: s => s.x, width: s => s.w})
        g.select('.s2mc-dval').at({x: L.W, y: cy, dy: '.35em', textAnchor: 'end'}).st({display: L.m ? 'none' : null})
          .text(comma(S.flag ? dd.flag : dd.rec))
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
      if (p[0] >= L.dx0 - 2 && row && p[1] <= L.bottom){ hideCross(); return daysTip(row, e) }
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
    function daysTip(d, e){
      var r = d.r, dd = r.days
      showTip('<div class="s2mc-tip-title">' + esc(r.short) + '</div>'
        + '<div class="s2mc-tip-sub"><b>' + comma(dd.rec) + '</b> days on view by record, #' + comma(r.rank_days) + ' of ' + comma(data.n_days_works) + '</div>'
        + [[dd.ta, NAVY, ' in Antonelli shows'], [dd.themed - dd.ta, DARK, ' in other themed shows'], [dd.rec - dd.themed, LIGHT, ' in collection galleries and rehangs only']]
          .filter(x => x[0] > 0).map(x => '<div class="s2mc-tip-days"><i style="background:' + x[1] + '"></i>' + comma(x[0]) + x[2] + '</div>').join('')
        + (dd.flag > dd.rec ? '<div class="s2mc-tip-days"><i class="h"></i>+' + comma(dd.flag - dd.rec) + ' more by MoMA’s flag: ' + comma(dd.flag) + ' of ' + comma(data.open_days) + ' open days</div>' : ''), e)
    }
    function labelTip(d){
      var r = d.r, e = d3.event
      var shows = r.blocks.filter(b => b.flag != 'pre')
      showTip((r.img ? '<img class="s2mc-tip-img" src="' + esc(r.img) + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="s2mc-tip-title">' + esc(r.title) + '</div>'
        + '<div class="s2mc-tip-sub">' + esc(r.artist) + (r.made ? ', ' + esc(r.made) : '') + (r.dept ? ' · ' + esc(r.dept) : '') + '</div>'
        + '<div class="s2mc-tip-sub">' + r.n + ' themed show' + (r.n == 1 ? '' : 's') + ' since ' + Y0 + ', ' + r.n_ant + ' crediting Antonelli'
        + (S.mode == 'settings' && r.n_set != null ? ' · ' + r.n_set + ' settings' : '') + '</div>'
        + shows.map(b => '<div class="s2mc-tip-show' + (b.c == 'ta' ? ' a' : '') + '">' + b.S.getFullYear() + ' ' + esc(b.t)
          + (/citation/.test(b.flag || '') ? ' (label citation)' : /hand/.test(b.flag || '') ? ' (hand-built list)' : /changes/.test(b.flag || '') ? ' (rehang photo set)' : '') + '</div>').join('')
        + '<div class="s2mc-tip-sub s2mc-tip-gap"><b>' + comma(r.days.rec) + '</b> days on view by record' + (r.days.flag > r.days.rec ? ', <b>' + comma(r.days.flag) + '</b> with MoMA’s flag' : '')
        + ' · #' + comma(r.rank_days) + ' of ' + comma(data.n_days_works) + ' works by days</div>', e)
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

    update(false)
    d3.select(window).on('resize.s2mc', () => { if (Math.min(1000, chart.node().getBoundingClientRect().width || 1000) != lastW) update(false) })
  })
}
