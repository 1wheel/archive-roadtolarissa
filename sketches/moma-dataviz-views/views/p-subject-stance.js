// p-subject-stance: what the work does (M_topics stance codes: explain, critique, aesthetic, personal) and what it is about
// (M_topics' 15 subject groups, by their share of the field's prize works, Other last), one MoMA data-vis set against the
// field's prize works. Each row: a gray bar (the field baseline's share) over a navy bar (the MoMA set's share), each with a
// Wilson 95% whisker, drawn white where it runs inside its bar. Critique bars: the part by or for a newsroom (M_topics' news
// flag) is hatched; a dashed box spans the critique share if the uncertain codes flip. Subject rows: the set's works as 24px
// thumbnails on a line under the navy bar, from its end (from the left edge on phones); an empty navy bar reads 0. Shown
// pieces on a show's website but not its checklist (I_evidence) say so in their tooltip and in the footer count.
// Click a subject row for a shelf of up to 12 field prize works in it, most lists first; click the row again, the ×, or
// press Esc to close it.
// Toggles: the MoMA set (Full Disclosure 22 / owned 32 / shown 62) and the field baseline (prize works 1,371 / not by or for
// newsrooms 567); both re-flow bars and thumbnails over 600ms. Hover: one handler over the chart picks the nearest bar or
// thumbnail in the row under the pointer, and the shelf strip its nearest tile, so gaps never drop the tooltip.
// Data: data/p-subject-stance.json, built by data/build_p-subject-stance.py from story/M_topics.json + M_topics_sheet.csv.
window.views = window.views || {}
window.views['p-subject-stance'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#9aa0a6', PANEL = '#EAECED', DUR = 600
  var fmt = d3.format(',')
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var pct = v => v > 0 && v < .0995 ? d3.format('.1%')(v) : d3.format('.0%')(v)
  var rng = c => { var f = d3.format(c[1] - c[0] < .1 ? '.1f' : '.0f'); return f(c[0]*100) + '–' + f(c[1]*100) + '%' }
  var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
  var SETS = {fd: {btn: 'Full Disclosure', name: 'Full Disclosure (2026)', noun: 'Full Disclosure pieces'},
    owned: {btn: 'MoMA owns', name: 'MoMA owns', noun: 'owned units'},
    shown: {btn: 'MoMA has shown', name: 'MoMA has shown (17 data-vis themed shows, owned and loans)', noun: 'shown pieces'}}
  var BASES = {prize: {btn: 'prize works', name: 'Prize works', noun: 'prize works'},
    nonnews: {btn: 'not by or for newsrooms', name: 'Prize works not by or for newsrooms', noun: 'prize works not by or for newsrooms'}}
  var STANCE = [['explain', 'e', 'explain or inform'], ['critique', 'c', 'critique or expose: a named actor or system did harm'],
    ['aesthetic', 'a', 'celebrate or aesthetic'], ['personal', 'p', 'personal']]
  var SUBJ = {elect: 'elections', pol: 'politics', war: 'war', crime: 'crime', disas: 'disasters', migr: 'migration', soc: 'society',
    econ: 'economy & business', power: 'power, surveillance & corporations', clim: 'climate', env: 'environment', sci: 'science',
    health: 'health', tech: 'web & tech', cult: 'culture', sport: 'sports', city: 'cities & transport', pers: 'personal data',
    meta: 'data & form', mixed: 'mixed', unk: 'unclear'}
  var TARGET = {gov: 'aimed at a government or police', corp: 'aimed at companies, platforms or the wealthy',
    sys: 'aimed at a structure (racism, inequality, the justice system)', other: 'other target'}
  var UNCODED = {pulitzer: 'Pulitzer winners', iiba: 'IIB', fd: 'FlowingData', malofiej: 'Malofiej', dja: 'DJA', sigma: 'Sigma', snd: 'SND',
    webby: 'Webby', vd: 'Visualising Data', dw: 'Datawrapper', pc: 'Pudding Cup'}
  var state = {set: 'fd', base: 'prize', open: null}

  var root = sel.append('div.pss')
  var defs = root.append('svg.pss-defs').append('defs')
  ;[['pss-hg', GRAY], ['pss-hn', NAVY]].forEach(p => {
    // camelCase SVG attributes go through .attr: jetpack's .at would write pattern-units
    var pt = defs.append('pattern').at({id: p[0], width: 4, height: 4}).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
    pt.append('rect').at({width: 4, height: 4, fill: '#fff'})
    pt.append('rect').at({width: 2.2, height: 4, fill: p[1]})
  })
  root.append('h3').text('What the work is about and what it does: prize lists vs. MoMA’s data vis')
  var controls = root.append('div.pss-controls')
  var legend = root.append('div.pss-legend')
  var chart = root.append('div.pss-chart')
  var foot = root.append('div.pss-foot')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/p-subject-stance.json?v=1796390000').then(r => r.json()).then(data => {
    var G = data.groups
    var ROWS = STANCE.map((s, i) => ({id: 's' + i, block: 'does', i: i, label: s[0], code: s[1], def: 'code: ' + s[2]}))
      .concat(G.map((g, i) => ({id: 'g' + i, block: 'about', i: i, label: g, def: 'codes: ' + data.codes[i].map(c => SUBJ[c] || c).join(', ')})))
    var all = d3.values(data.base).concat(d3.values(data.sets))
    var aboutMax = Math.ceil(d3.max(all, s => d3.max(s.gci, c => c[1]))*10 - 1e-9)/10
    var BLOCKS = [{key: 'does', title: 'what it does', max: 1, ticks: [0, .25, .5, .75, 1]},
      {key: 'about', title: 'what it’s about', max: aboutMax, ticks: d3.range(0, Math.round(aboutMax*10) + 1).map(d => d/10)}]
    BLOCKS.forEach(b => b.rows = ROWS.filter(r => r.block == b.key))
    var blockOf = r => r.block == 'does' ? BLOCKS[0] : BLOCKS[1]

    // the set's or the baseline's numbers for one row
    function val(r, side){
      var s = side == 'set' ? data.sets[state.set] : data.base[state.base]
      var k = r.block == 'does' ? s.stances[r.i] : s.groups[r.i]
      var o = {k: k, n: s.n, share: k/s.n, ci: r.block == 'does' ? s.ci[r.i] : s.gci[r.i], solid: k/s.n}
      if (r.code == 'c'){ o.news = s.crit_news; o.solid = (k - s.crit_news)/s.n; o.bounds = s.bounds }
      return o
    }

    // ---- toggles: a color swatch, then black-square buttons
    var TOG = [['set', [['fd', 'Full Disclosure'], ['owned', 'MoMA owns'], ['shown', 'MoMA has shown']]],
      ['base', [['prize', 'prize works'], ['nonnews', 'not by or for newsrooms']]]]
    var tg = controls.appendMany('div.pss-toggle', TOG)
    tg.append('span').attr('class', d => 'pss-sw ' + d[0])
    tg.appendMany('button', d => d[1].map(o => ({key: d[0], val: o[0], label: o[1] + ' ' + fmt((d[0] == 'set' ? data.sets : data.base)[o[0]].n)})))
      .text(d => d.label)
      .on('click', d => {
        d3.event.stopPropagation()
        if (state[d.key] == d.val) return
        state[d.key] = d.val
        hideTip()
        update(true)
      })

    // ---- legend
    var LEG = [['hatch', 'by or for a newsroom'], ['ci', '95% interval'], ['bounds', 'critique if uncertain codes flip'], ['unc', 'uncertain code']]
    var li = legend.appendMany('span', LEG)
    li.append('svg').at({width: d => d[0] == 'unc' ? 12 : d[0] == 'hatch' ? 26 : 22, height: 12}).each(function(d){
      var s = d3.select(this)
      if (d[0] == 'hatch'){
        s.append('rect').at({x: 0, y: 2, width: 12, height: 8, fill: 'url(#pss-hg)'})
        s.append('rect').at({x: 14, y: 2, width: 12, height: 8, fill: 'url(#pss-hn)'})
      } else if (d[0] == 'ci'){
        s.append('rect').at({x: 0, y: 2, width: 11, height: 8, fill: NAVY})
        s.append('path').at({d: 'M4,6H11', stroke: '#fff', strokeWidth: 1.2})
        s.append('path').at({d: 'M4,3V9', stroke: '#fff', strokeWidth: 1.2})
        s.append('path').at({d: 'M11,6H20M20,3V9', stroke: '#000', strokeWidth: 1.2, fill: 'none'})
      } else if (d[0] == 'bounds'){
        s.append('rect').at({x: 0, y: 3, width: 12, height: 6, fill: NAVY})
        s.append('rect').at({x: 4.5, y: 1.5, width: 16, height: 9, fill: 'none', stroke: NAVY, strokeDasharray: '2 2'})
      } else s.append('rect').at({x: .75, y: .75, width: 10.5, height: 10.5, fill: '#d6d9db', stroke: '#000', strokeWidth: 1.5, strokeDasharray: '2 1.5'})
    })
    li.append('span').text(d => d[1])

    var W, mobile, L, svg, gBlocks, gRows, layer, lastW = 0, picked = null, lastTap = null, shelfH = {}

    function render(){
      var w = chart.node().getBoundingClientRect().width
      if (!w || w == lastW) return
      lastW = W = w
      mobile = W < 600
      chart.html('')
      svg = chart.append('svg.pss-svg').at({width: W})
      gBlocks = svg.append('g')
      gRows = svg.append('g')
      layer = chart.append('div.pss-layer')
      picked = null
      hideTip()
      update(false)
    }

    // ---- layout: block headers, rows (variable height: thumbnails wrap), the open shelf, thumbnail positions
    function layout(){
      var g = {}
      g.LW = mobile ? 0 : Math.min(240, Math.round(W*.25))
      g.px0 = g.LW; g.pw = W - g.LW
      g.LH = mobile ? 17 : 0
      g.PAD = mobile ? 4 : 5; g.GH = mobile ? 8 : 9; g.NH = mobile ? 12 : 13; g.GAP = 3
      g.TH = 24; g.TG = 2
      g.BH = mobile ? 36 : 24; g.BGAP = mobile ? 22 : 26
      g.tile = mobile ? 64 : Math.max(56, Math.min(84, Math.floor((W - 11*6 - 3)/12)))
      BLOCKS.forEach(b => b.x = d3.scaleLinear().domain([0, b.max]).range([g.px0, g.px0 + g.pw - 14]))
      var set = data.sets[state.set], y = 0, rows = [], thumbs = [], shelf = null
      BLOCKS.forEach((b, bi) => {
        if (bi) y += g.BGAP
        b.y = y
        y += g.BH
        b.rows.forEach(r => {
          var o = {r: r, y: y}, top = g.LH + g.PAD
          o.gy = top; o.gc = top + g.GH/2
          o.ny = top + g.GH + g.GAP; o.nc = o.ny + g.NH/2
          var h = o.ny + g.NH
          // the set's works hang on a line under the navy bar: from its end on desktop, from the left edge on phones
          var ws = r.block == 'about' ? set.works.filter(w => w.group == r.i) : []
          if (ws.length){
            var step = g.TH + g.TG, ty = h + 4
            var x0 = mobile ? g.px0 : Math.min(b.x(val(r, 'set').share), W - 4*step)
            var per = Math.max(1, Math.floor((W - x0 + g.TG)/step))
            ws.forEach((w, j) => thumbs.push({w: w, o: o, x: x0 + (j % per)*step, y: y + ty + Math.floor(j/per)*step}))
            h = ty + Math.ceil(ws.length/per)*step - g.TG
            o.ty = ty
          }
          o.h = h + g.PAD
          rows.push(o)
          y += o.h
          if (r.block == 'about' && state.open === r.i){
            var key = r.id + '|' + state.base
            shelf = {o: o, y: y + 4, h: shelfH[key + '|' + W] || g.tile + (mobile ? 66 : 50), key: key}
            y += shelf.h + 8
          }
        })
      })
      return {g: g, rows: rows, thumbs: thumbs, shelf: shelf, h: y + 2}
    }

    function update(animate){
      L = layout()
      var g = L.g, t = animate ? d3.transition('pss').duration(DUR) : null
      var tr = s => t ? s.transition(t) : s
      controls.selectAll('button').classed('on', d => state[d.key] == d.val)
      tr(chart).st({height: L.h})
      svg.at({height: L.h})

      // block titles and tick labels
      var bh = gBlocks.selectAll('g.pss-block').data(BLOCKS, b => b.key)
      var bhe = bh.enter().append('g.pss-block')
      bhe.append('text.pss-btitle').at({x: 0, y: 12}).text(b => b.title)
      bhe.each(function(b){
        d3.select(this).appendMany('text.pss-tick', b.ticks)
          .at({x: b.x, y: mobile ? 31 : 13, textAnchor: (d, i) => i ? 'middle' : 'start'}).text(d => d3.format('.0%')(d))
      })
      tr(bh.merge(bhe)).translate(b => [0, b.y])

      // rows
      var rs = gRows.selectAll('g.pss-row').data(L.rows, o => o.r.id)
      var re = rs.enter().append('g').attr('class', o => 'pss-row ' + o.r.block).translate(o => [0, o.y])
      re.append('rect.pss-panel').at({fill: PANEL})
      re.append('g.pss-grids').each(function(o){
        var b = blockOf(o.r)
        d3.select(this).appendMany('line.pss-grid', b.ticks).at({x1: b.x, x2: b.x, y1: g.LH})
      })
      re.append('text.pss-lab').text(o => o.r.label)
      ;['base', 'set'].forEach(side => {
        var b = re.append('g').attr('class', 'pss-b ' + side)
        b.filter(o => o.r.code == 'c').append('rect').attr('class', 'pss-bounds ' + side)
        b.append('rect').attr('class', 'pss-fill ' + side)
        b.filter(o => o.r.code == 'c').append('rect').attr('class', 'pss-hatch ' + side)
        b.append('line').attr('class', 'pss-wi')
        b.append('line').attr('class', 'pss-wo ' + side)
        b.append('line').attr('class', 'pss-cap0')
        b.append('line').attr('class', 'pss-cap1 pss-wo ' + side)
        b.append('text').attr('class', 'pss-val ' + side)
      })
      rs = rs.merge(re)
      tr(rs).translate(o => [0, o.y])
      rs.classed('open', o => o.r.block == 'about' && state.open === o.r.i)
      rs.select('.pss-panel').at({x: g.px0, y: g.LH, width: g.pw})
      tr(rs.select('.pss-panel')).at({height: o => o.h - g.LH})
      rs.select('.pss-grids').each(function(o){ tr(d3.select(this).selectAll('line')).at({y2: o.h}) })
      rs.select('.pss-lab').at({x: 0, y: o => mobile ? 12 : (o.gy + o.ny + g.NH)/2 + 4})

      ;['base', 'set'].forEach(side => {
        var bs = rs.select('.pss-b.' + side)
        var hh = side == 'base' ? g.GH : g.NH, y0 = o => side == 'base' ? o.gy : o.ny, cy = o => y0(o) + hh/2, cap = hh/2 - 1
        var X = o => blockOf(o.r).x, V = o => val(o.r, side)
        bs.each(function(o){
          var s = d3.select(this), v = V(o), x = X(o)
          var lo = v.ci[0], hi = v.ci[1], inner = lo < v.share
          s.select('.pss-fill').at({y: y0(o), height: hh})
          tr(s.select('.pss-fill')).at({x: x(0), width: Math.max(0, x(v.solid) - x(0))})
          s.select('.pss-hatch').at({y: y0(o), height: hh})
          tr(s.select('.pss-hatch')).at({x: x(v.solid), width: Math.max(0, x(v.share) - x(v.solid))})
          s.select('.pss-bounds').at({y: y0(o) - 1.5, height: hh + 3})
          if (v.bounds) tr(s.select('.pss-bounds')).at({x: x(v.bounds[0]), width: Math.max(0, x(v.bounds[1]) - x(v.bounds[0]))})
          s.select('.pss-wi').at({y1: cy(o), y2: cy(o)})
          tr(s.select('.pss-wi')).at({x1: x(lo), x2: x(inner ? Math.min(hi, v.share) : lo)})
          s.select('.pss-wo').at({y1: cy(o), y2: cy(o)})
          tr(s.select('.pss-wo')).at({x1: x(Math.max(lo, v.share)), x2: x(hi)})
          s.select('.pss-cap0').attr('class', 'pss-cap0 ' + (inner ? 'pss-wi' : 'pss-wo ' + side)).at({y1: cy(o) - cap, y2: cy(o) + cap})
          tr(s.select('.pss-cap0')).at({x1: x(lo), x2: x(lo)})
          s.select('.pss-cap1').at({y1: cy(o) - cap, y2: cy(o) + cap})
          tr(s.select('.pss-cap1')).at({x1: x(hi), x2: x(hi)})
          var txt = side == 'base' ? pct(v.share) : o.r.block == 'does' ? v.k + ' of ' + v.n : v.k ? '' : '0'
          s.select('.pss-val').text(txt).at({y: cy(o), dy: '.35em'})
          tr(s.select('.pss-val')).at({x: x(Math.max(v.share, hi, v.bounds ? v.bounds[1] : 0)) + 5})
        })
      })

      // thumbnails: one per work in the set, keyed so works in both sets glide between their positions
      var ts = layer.selectAll('div.pss-th').data(L.thumbs, d => d.w.k)
      if (t) ts.exit().transition(t).st({opacity: 0}).remove()
      else ts.exit().remove()
      var te = ts.enter().append('div.pss-th').classed('unc', d => d.w.uncertain).st({left: d => d.x, top: d => d.y, opacity: t ? 0 : 1})
      te.filter(d => d.w.img).append('img').at({referrerpolicy: 'no-referrer', loading: 'lazy', alt: '', src: d => d.w.img})
        .on('error', function(){ this.remove() })   // the div's #d6d9db fill stands in
      ts = ts.merge(te)
      tr(ts).st({left: d => d.x, top: d => d.y, opacity: 1})

      // shelf under the open subject row
      var sh = layer.selectAll('div.pss-shelf').data(L.shelf ? [L.shelf] : [], d => d.key)
      if (t) sh.exit().transition(t).duration(200).st({opacity: 0}).remove()
      else sh.exit().remove()
      var she = sh.enter().append('div.pss-shelf').st({top: d => d.y, height: d => d.h, opacity: t ? 0 : 1})
      she.each(fillShelf)
      tr(sh.merge(she)).st({top: d => d.y, height: d => d.h, opacity: 1})
      // a header that wraps makes the shelf taller than the guess: measure once, lay out again
      var grew = false
      she.each(function(d){
        this.style.height = 'auto'
        var nat = this.offsetHeight
        this.style.height = d.h + 'px'
        if (Math.abs(nat - d.h) > 1){ shelfH[d.key + '|' + W] = nat; grew = true }
      })
      if (grew) return update(animate)

      footer()
    }

    function fillShelf(d){
      var gi = d.o.r.i, nn = state.base == 'nonnews', keys = data.shelf[G[gi]][nn ? 'nonnews' : 'all']
      var el = d3.select(this)
      var head = el.append('div.pss-shead')
      head.append('b').text(G[gi])
      head.append('span').text(fmt(data.base[state.base].groups[gi]) + ' ' + BASES[state.base].noun + ' · ' + keys.length + ' with an image, most lists first')
      head.append('button').attr('aria-label', 'close').text('×').on('click', () => { d3.event.stopPropagation(); closeShelf() })
      var strip = el.append('div.pss-strip'), cur = null
      var tile = strip.appendMany('a.pss-tile', keys.map(k => Object.assign({k: k}, data.field[k])))
        .st({width: L.g.tile, height: L.g.tile})
        .at({href: f => f.link || null, target: '_blank', rel: 'noopener'})
        .on('click', function(f){
          d3.event.stopPropagation()
          // phones: the first tap shows the tooltip, a second tap on the same tile opens the work
          if (!hoverable && lastTap !== f){ d3.event.preventDefault(); lastTap = f; tile.classed('on', e => e === f); shelfTip(f) }
        })
      tile.append('img').at({referrerpolicy: 'no-referrer', loading: 'lazy', alt: '', src: f => f.img}).on('error', function(){ this.remove() })
      // hover: the tile nearest the pointer along the strip, so the gaps between tiles keep the tooltip
      strip.on('mousemove', () => {
        var x = d3.event.clientX, f = null, bd = Infinity
        if (picked) unpick()
        tile.each(function(e){ var r = this.getBoundingClientRect(), dd = Math.abs(x - (r.left + r.right)/2); if (dd < bd){ bd = dd; f = e } })
        if (f !== cur || tip.classed('tooltip-hidden')){ cur = f; tile.classed('on', e => e === f); shelfTip(f) } else place()
      })
        .on('mouseleave', () => { cur = null; tile.classed('on', false); hideTip() })
    }
    function closeShelf(){
      if (state.open == null) return
      state.open = null
      hideTip()
      update(true)
    }

    function footer(){
      var b = data.base[state.base], s = data.sets[state.set], c = data.coded
      var un = d3.entries(c.uncoded).map(e => e.value + ' ' + (UNCODED[e.key] || e.key)).join(', ')
      foot.text('coded: ' + fmt(c.prize) + ' of ' + fmt(c.total) + ' prize works' + (un ? ' (uncoded: ' + un + ')' : '') + ' · one coder · uncertain codes: '
        + fmt(b.uncertain) + ' of ' + fmt(b.n) + ' ' + BASES[state.base].noun + ', ' + s.uncertain + ' of ' + s.n + ' ' + SETS[state.set].noun
        + (s.web ? ' · on a show’s website, not its checklist: ' + s.web + ' of ' + s.n + ' ' + SETS[state.set].noun : ''))
    }

    // ---- hover: the row under the pointer, then its nearest thumbnail (in the thumbnail zone) or the nearer bar
    function pick(m){
      var x = m[0], y = m[1], rows = L.rows
      var o = rows.filter(o => o.y <= y).pop() || rows[0], i = rows.indexOf(o), nx = rows[i + 1]
      if (nx && y > o.y + o.h && nx.y - y < y - o.y - o.h) o = nx
      var th = L.thumbs.filter(t => t.o === o), best = null
      if (th.length && y >= o.y + o.ty - 2){
        var bd = Infinity
        th.forEach(t => {
          var dx = Math.max(0, Math.abs(x - t.x - 12) - 12), dy = Math.max(0, Math.abs(y - t.y - 12) - 12), dd = dx*dx + dy*dy
          if (dd < bd){ bd = dd; best = {kind: 't', t: t, o: o} }
        })
      }
      if (!best) best = {kind: 'b', o: o, side: Math.abs(y - o.y - o.gc) <= Math.abs(y - o.y - o.nc) ? 'base' : 'set'}
      return best
    }
    var same = (a, b) => a && b && a.kind == b.kind && (a.kind == 't' ? a.t.w.k == b.t.w.k : a.o.r.id == b.o.r.id && a.side == b.side)
    var inShelf = () => { var e = d3.event && d3.event.target; return !!(e && e.closest && e.closest('.pss-shelf')) }

    function hover(){
      var p = pick(d3.mouse(chart.node()))
      if (!same(p, picked) || tip.classed('tooltip-hidden')){
        unpick()
        picked = p
        if (p.kind == 't'){
          layer.selectAll('.pss-th').classed('on', d => d.w.k == p.t.w.k)
          thumbTip(p.t.w)
        } else {
          gRows.selectAll('.pss-row').filter(o => o.r.id == p.o.r.id).select('.pss-b.' + p.side).classed('hl', true)
          barTip(p.o.r, p.side)
        }
      } else place()
      return p
    }
    function unpick(){
      picked = null
      if (!layer) return
      layer.selectAll('.pss-th').classed('on', false)
      gRows.selectAll('.pss-b').classed('hl', false)
    }

    chart.on('mousemove', () => {
      if (!inShelf()) return hover()
      if (picked){ unpick(); hideTip() }
    })
      .on('mouseleave', () => { unpick(); hideTip() })
      .on('click', () => {
        if (inShelf()) return
        d3.event.stopPropagation()
        var p = hover()
        if (p.kind == 't' || p.o.r.block != 'about') return
        state.open = state.open === p.o.r.i ? null : p.o.r.i
        lastTap = null
        unpick()
        hideTip()
        update(true)
        if (state.open == null) return
        setTimeout(() => {
          var s = layer.select('.pss-shelf').node()
          if (!s) return
          var r = s.getBoundingClientRect()
          if (r.bottom > window.innerHeight) window.scrollBy({top: Math.min(r.top - 80, r.bottom - window.innerHeight + 16), behavior: 'smooth'})
        }, DUR + 30)
      })

    function barTip(r, side){
      var v = val(r, side), s = side == 'set' ? SETS[state.set] : BASES[state.base]
      var h = '<div class="pss-tip-k">' + esc(s.name) + '</div>'
        + '<div class="pss-tip-t">' + esc(r.label) + ': ' + fmt(v.k) + ' of ' + fmt(v.n) + ' <span>' + pct(v.share) + '</span></div>'
        + '<div class="pss-tip-s">95% interval ' + rng(v.ci) + '</div>'
      if (r.code == 'c') h += '<div class="pss-tip-s">by or for a newsroom: ' + fmt(v.news) + ' of ' + fmt(v.k) + '</div>'
        + '<div class="pss-tip-s">if uncertain codes flip: ' + rng(v.bounds) + '</div>'
      showTip(h + '<div class="pss-tip-d">' + esc(r.def) + '</div>')
    }
    function thumbTip(w){
      var st = STANCE.find(s => s[1] == w.stance)
      showTip((w.img ? '<img class="pss-tip-img" referrerpolicy="no-referrer" src="' + esc(w.img) + '" onerror="this.remove()">' : '')
        + '<div class="pss-tip-t">' + esc(w.t) + '</div>'
        + '<div class="pss-tip-s">' + esc([w.m, w.y].filter(d => d).join(', ')) + '</div>'
        + '<div class="pss-tip-r">subject: ' + esc(SUBJ[w.sub] || w.sub) + '</div>'
        + '<div class="pss-tip-r">stance: ' + (st ? st[0] : w.stance) + (w.stance == 'c' && w.target ? ', ' + esc(TARGET[w.target] || w.target) : '') + '</div>'
        + (w.news ? '<div class="pss-tip-r">by or for a newsroom</div>' : '')
        + (w.loan ? '<div class="pss-tip-r">loan</div>' : '')
        + (w.web ? '<div class="pss-tip-r">on the show’s website, not its checklist</div>' : '')
        + (w.uncertain ? '<div class="pss-tip-flag">uncertain code</div>' : ''))
    }
    function shelfTip(f){
      showTip('<img class="pss-tip-img" referrerpolicy="no-referrer" src="' + esc(f.img) + '" onerror="this.remove()">'
        + '<div class="pss-tip-t">' + esc(f.t) + '</div>'
        + '<div class="pss-tip-s">' + esc([f.m, f.y].filter(d => d).join(', ')) + '</div>'
        + '<div class="pss-tip-r">' + f.lists.map(esc).join(' · ') + '</div>')
    }
    function showTip(html){
      tip.html(html).classed('tooltip-hidden', false).classed('pss-tip', true)
      tip.select('img').on('load', place)
      place()
    }
    // the last pointer event places the tooltip again once its image loads
    var lastEv = null
    function place(){
      var e = d3.event && d3.event.pageX != null ? (lastEv = d3.event) : lastEv
      if (!e) return
      tip.st({left: 0})   // measure unsqueezed: near the right edge the old left shrinks the box to fit
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: top})
    }

    render()
    d3.select(window).on('resize.pss', render)
      .on('keydown.pss', () => { if (d3.event.key == 'Escape') closeShelf() })
    d3.select('body').on('click.pss', () => { unpick(); hideTip(); lastTap = null })
  })

  function hideTip(){ if (tip.classed('pss-tip')) tip.classed('tooltip-hidden', true).classed('pss-tip', false) }   // leave other views' tooltips alone
}
