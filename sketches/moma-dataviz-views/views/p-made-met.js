// p-made-met: the 23 data-vis works MoMA showed 2008–2026 that were made as software (interactive or live), one row each,
// in four bands by the best as-made record of any showing (story/K_medium 'ever'), with one glyph per showing on a
// 2008–2026 track: operable / running / on a screen / video / print / no record, underlined when shown as made.
// History Flow carries a strip of four installation-photo crops, both prints in each. Toggle: all 23 / the 12 collection
// works; the era tallies, band counts and header numbers are recomputed from the rows shown.
// Data: data/p-made-met.json, built by data/build_p-made-met.py.
window.views = window.views || {}
window.views['p-made-met'] = function(sel){
  var BANDS = [[1, 'shown as made at least once'], [2, 'running or on a screen, operation not recorded'],
    [3, 'only as print or video'], [4, 'no record of the form']]
  var SHOWN = {operable: 'operable', running: 'running', screen: 'on a screen', video: 'video', print: 'print', unknown: 'no record'}
  var LABEL = {own: 'own', leaflet: 'leaflet', 'n/d': 'not recorded'}
  var state = {set: 'all', open: false}
  var esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

  var root = sel.append('div.pmm')
  root.append('h3').text('Made as software, shown as print, video or screen: MoMA showings 2008–2026')
  var head = root.append('div.pmm-head')
  var controls = root.append('div.pmm-controls')
  var legend = root.append('div.pmm-legend')
  var chart = root.append('div.pmm-chart')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/p-made-met.json?v=1796377612').then(r => r.json()).then(data => {
    var works = data.works
    var visible = () => works.filter(w => state.set == 'all' || w.kind == 'owned')

    var STATS = [{k: 'showings', v: c => c.n},
      {k: 'operable', f: s => s.shown == 'operable', v: c => c.operable},
      {k: 'print or video', f: s => s.shown == 'print' || s.shown == 'video', v: c => c.print + c.video},
      {k: 'no record', f: s => s.shown == 'unknown', v: c => c.unknown}]
    var stats = head.appendMany('div.pmm-stat', STATS).classed('nf', d => !d.f)
    stats.append('div.v')
    stats.append('div.k').text(d => d.k)
    stats.filter(d => d.f).on('mouseover', d => focus(d.f)).on('mouseout', () => focus(null))
      .on('click', d => { d3.event.stopPropagation(); focus(focused == d.f ? null : d.f) })

    controls.append('div.pmm-toggle').appendMany('button', [['all', 'all ' + works.length], ['owned', 'owned ' + works.filter(w => w.kind == 'owned').length]])
      .text(d => d[1]).on('click', d => { state.set = d[0]; lastW = 0; render() })

    var li = legend.appendMany('span', ['operable', 'running', 'screen', 'video', 'print', 'unknown'].map(k => ({shown: k})).concat([{made: true}]))
    li.append('svg').at({width: 18, height: 22}).append('g').translate([9, 10])
      .each(function(d){ if (d.made) d3.select(this).append('rect.pmm-g-made').at({x: -9, y: 11, width: 18, height: 2}); else glyph(d3.select(this), d, 16) })
    li.append('span').text(d => d.made ? 'shown as made' : SHOWN[d.shown])
    li.filter(d => !d.made).on('mouseover', d => focus(s => s.shown == d.shown)).on('mouseout', () => focus(null))

    var lastW = 0, marks = [], x, mobile, G, focused = null
    function render(){
      var W = chart.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      mobile = W < 600
      var LAB = mobile ? 0 : Math.min(340, Math.round(W*.34)), TW = W - LAB
      var RH = mobile ? 26 : 36, TH = 32
      x = d3.scaleLinear().domain([2007.5, 2026.5]).range([0, TW])
      G = Math.max(12, Math.min(18, Math.floor(TW/19 - 3)))
      var ws = visible()
      chart.html('').classed('pmm-mobile', mobile)
      controls.selectAll('button').classed('on', d => d[0] == state.set)
      marks = []
      hide()

      // header numbers and era tallies, from the rows shown
      var sh = [].concat.apply([], ws.map(w => w.showings))
      var c = {n: sh.length}
      ;['operable', 'running', 'screen', 'video', 'print', 'unknown'].forEach(k => { c[k] = sh.filter(s => s.shown == k).length })
      stats.select('.v').text(d => d.v(c))
      var eras = data.eras.map(e => {
        var es = sh.filter(s => s.year >= e.y0 && s.year <= e.y1)
        return {y0: e.y0, y1: e.y1, recorded: es.filter(s => s.as_made != 'unknown').length, yes: es.filter(s => s.as_made == 'yes').length}
      })

      var er = chart.append('div.pmm-erarow')
      er.append('div.pmm-eralab').st({width: mobile ? 'auto' : LAB - 10 + 'px'}).text('shown as made, of recorded showings')
      var EH = mobile ? 36 : 40
      var ec = er.append('svg.pmm-eras').at({width: TW, height: EH}).appendMany('g', eras).translate(e => [x(e.y0 - .5), 0])
      var cw = e => x(e.y1 + .5) - x(e.y0 - .5)
      ec.filter((e, i) => i % 2).append('rect.pmm-era-shade').at({width: cw, height: EH})
      ec.append('path.pmm-era-edge').at({d: e => 'M.5,0V' + EH + (e.y1 == 2026 ? 'M' + (cw(e) - .5) + ',0V' + EH : '')})
      ec.append('text.pmm-era-y').at({x: mobile ? 3 : 4, y: 10}).text(e => mobile ? '’' + String(e.y0).slice(2) + '–' + String(e.y1).slice(2) : e.y0 + '–' + String(e.y1).slice(2))
      ec.append('text.pmm-era-v').at({x: mobile ? 3 : 4, y: mobile ? 24 : 27}).text(e => e.yes + ' of ' + e.recorded)
      ec.append('rect.pmm-era-bar').at({x: 4, y: EH - 7, width: e => cw(e) - 8, height: 4})
      ec.append('rect.pmm-era-yes').at({x: 4, y: EH - 7, width: e => e.recorded ? (cw(e) - 8)*e.yes/e.recorded : 0, height: 4})

      // on phones the end labels would hang past the column, so they align to its edges
      chart.append('svg.pmm-axis').at({width: TW, height: 16}).st({marginLeft: LAB + 'px'})
        .appendMany('text', d3.range(2008, 2027, 2)).at({x: d => mobile && d == 2008 ? 0 : mobile && d == 2026 ? TW : x(d), y: 12,
          textAnchor: d => mobile && d == 2008 ? 'start' : mobile && d == 2026 ? 'end' : 'middle'}).text(d => d)

      BANDS.forEach(b => {
        var bw = ws.filter(w => w.band == b[0])
        if (!bw.length) return
        var band = chart.append('div.pmm-band')
        var bt = band.append('div.pmm-btitle')
        bt.append('span.t').text(b[1])
        bt.append('span.n').text(bw.length)
        if (b[0] == 4){
          bt.append('div.pmm-toggle').append('button').text(state.open ? 'hide rows' : 'show rows')
            .on('click', () => { d3.event.stopPropagation(); state.open = !state.open; lastW = 0; render() })
          if (!state.open) return collapsed(band, bw)
        }
        bw.forEach(w => { row(band, w); if (w.title == 'History Flow') strip(band) })
      })
      if (focused) focus(focused)

      function lab(r, h){ return r.append('div.pmm-lab').st({width: mobile ? 'auto' : LAB + 'px', height: h + 'px'}) }
      function track(r){
        var svg = r.append('svg.pmm-track').at({width: TW, height: RH})
        svg.append('rect').at({width: TW, height: RH, fill: '#EAECED'})
        svg.appendMany('rect.pmm-era-shade', data.eras.filter((e, i) => i % 2)).at({x: e => x(e.y0 - .5), width: e => x(e.y1 + .5) - x(e.y0 - .5), height: RH})
        svg.appendMany('line.pmm-grid', d3.range(2008, 2027, 2)).at({x1: x, x2: x, y1: 0, y2: RH})
        return svg
      }

      function row(band, w){
        var r = band.append('div.pmm-row').datum(w)
        var l = lab(r, mobile ? TH + 4 : RH).on('mousemove', workTip).on('mouseleave', hide)
          .on('click', w => { d3.event.stopPropagation(); workTip(w) })
        thumb(l.append('div.pmm-thumb').st({width: TH + 'px', height: TH + 'px'}), w)
        var nm = l.append('div.pmm-name')
        nm.append('span.t').text(w.short)
        nm.append('span.pmm-chip').text(w.made_mode)
        track(r).appendMany('g.pmm-glyph', w.showings).translate(s => [x(s.year), RH/2]).each(function(s){
          glyph(d3.select(this), s, G)
          marks.push({node: this, s: s, w: w})
        })
      }

      // band 4 folded: the works as thumbnails, their showings as one '?' per year with a count
      function collapsed(band, bw){
        var r = band.append('div.pmm-row.pmm-collapsed').on('click', () => { d3.event.stopPropagation(); state.open = true; lastW = 0; render() })
        var l = lab(r, mobile ? TH + 4 : RH)
        var ts = Math.min(TH, Math.floor(((mobile ? TW : LAB - 8) + 4)/bw.length) - 4)
        l.appendMany('div.pmm-thumb', bw).st({width: ts + 'px', height: ts + 'px'}).each(function(w){ thumb(d3.select(this), w) })
          .on('mousemove', workTip).on('mouseleave', hide)
        var by = d3.nest().key(d => d.s.year).entries([].concat.apply([], bw.map(w => w.showings.map(s => ({s: s, w: w})))))
        var g = track(r).appendMany('g.pmm-glyph', by).translate(d => [x(+d.key), RH/2])
        g.each(function(d){ glyph(d3.select(this), {shown: 'unknown'}, G); marks.push({node: this, group: d.values, s: {shown: 'unknown'}}) })
        g.filter(d => d.values.length > 1).append('text.pmm-g-n').at({x: G/2 + 2, y: -G/2 + 5}).text(d => '×' + d.values.length)
      }

      // History Flow: four installation-photo crops; desktop puts each under its year where the row allows
      function strip(band){
        var gap = mobile ? 12 : 6
        var items = data.strip.map(p => Object.assign({ar: (p.box[2] - p.box[0])*p.w/((p.box[3] - p.box[1])*p.h)}, p))
        // crops fill the column on phones; on desktop they are 100px tall unless that would run past the column (tablets)
        var fit = Math.floor((TW - gap*(items.length - 1))/d3.sum(items, d => d.ar)), SH = mobile ? fit : Math.min(100, fit)
        items.forEach(d => { d.cw = Math.round(d.ar*SH) })
        var prev = -gap
        items.forEach(d => { d.left = mobile ? prev + gap : Math.max(x(d.year) - d.cw/2, prev + gap); prev = d.left + d.cw })
        var next = TW + gap
        items.slice().reverse().forEach(d => { d.left = Math.round(Math.min(d.left, next - gap - d.cw)); next = d.left })
        if (items[0].left < 0) items.reduce((p, d) => { d.left = p; return p + d.cw + gap }, 0)

        // the pointer anywhere along the strip picks the nearest crop
        var s = band.append('div.pmm-strip').st({marginLeft: LAB + 'px', width: TW + 'px'})
          .on('mousemove', nearCrop).on('mouseleave', hide).on('click', () => { d3.event.stopPropagation(); nearCrop() })
        var c = s.appendMany('div.pmm-crop', items).st({left: d => d.left + 'px', width: d => d.cw + 'px'})
        c.append('div.pmm-cropbox').st({height: SH + 'px'}).append('img').at({src: d => d.url, referrerpolicy: 'no-referrer', alt: ''})
          .st({width: d => d.cw/(d.box[2] - d.box[0]) + 'px', height: d => SH/(d.box[3] - d.box[1]) + 'px',
            left: d => -d.box[0]*d.cw/(d.box[2] - d.box[0]) + 'px', top: d => -d.box[1]*SH/(d.box[3] - d.box[1]) + 'px'})
          .on('error', function(){ this.remove() })
        var parts = d => [d.year, d.in, 'age ' + d.age]
        var tag = c.append('div.pmm-tag').html(d => parts(d).join(' · '))
        // narrow crops stack the tag; on phones the stacked tags shrink together until each IN number clears the next crop
        var st = tag.filter(function(d){ return this.scrollWidth > d.cw + gap - 1 }).classed('stack', true)
          .html(d => parts(d).map(t => '<span>' + t + '</span>').join(''))
        for (var f = st.size() && parseFloat(getComputedStyle(st.node()).fontSize); f > 7 && st.filter(function(d){ return this.scrollWidth > d.cw + gap - 1 }).size(); )
          st.style('font-size', (f -= .5) + 'px')
        s.st({height: SH + d3.max(tag.nodes(), n => n.offsetHeight) + 4 + 'px'})
        function nearCrop(){
          var mx = d3.mouse(s.node())[0], best = null, dist = d => Math.abs(d.left + d.cw/2 - mx)
          s.selectAll('.pmm-crop').each(d => { if (!best || dist(d) < dist(best)) best = d })
          if (best) cropTip(best)
        }
      }
    }

    function thumb(t, w){
      if (!w.img) return
      t.append('img').at({src: w.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''}).on('error', function(){ this.remove() })
    }

    // pointer anywhere over the bands picks the nearest glyph (row-weighted), so the tip never drops between glyphs
    chart.on('mousemove', function(){ if (!skip()) near() }).on('mouseleave', hide)
      .on('click', function(){ if (skip()) return; d3.event.stopPropagation(); near() })
    function skip(){
      var t = d3.event.target
      if (!t.closest || t.closest('.pmm-lab, .pmm-strip, .pmm-toggle')) return true
      if (t.closest('.pmm-erarow, .pmm-axis')){ hide(); return true }
    }
    function near(){
      var e = d3.event, best = null, bd = Infinity
      marks.forEach(m => {
        var r = m.node.getBoundingClientRect(), dx = (r.left + r.right)/2 - e.clientX, dy = ((r.top + r.bottom)/2 - e.clientY)*2
        if (dx*dx + dy*dy < bd){ bd = dx*dx + dy*dy; best = m }
      })
      if (best) glyphTip(best)
    }

    function setOn(node){
      chart.selectAll('.pmm-glyph.on').classed('on', false)
      chart.selectAll('.pmm-row.on, .pmm-crop.on').classed('on', false)
      if (node) d3.select(node).classed('on', true)
    }

    function glyphTip(m){
      setOn(m.node)
      if (m.group) return showTip('<div class="pmm-tip-k">' + m.group[0].s.year + ' · no record of the form</div>'
        + m.group.map(d => '<div class="pmm-tip-show"><b>' + esc(d.w.title) + '</b> <span>· ' + esc(d.s.show) + ' · ' + esc(d.s.basis) + '</span></div>').join(''))
      var s = m.s, w = m.w, age = s.year - w.made
      var kv = [['shown', SHOWN[s.shown]], ['as made', s.as_made], ['wall label', LABEL[s.label] || s.label], ['age', age + (age == 1 ? ' year' : ' years')]]
      if (s.note) kv.push(['device', s.note])
      kv.push(['record', s.basis])
      showTip('<div class="pmm-tip-title">' + esc(w.title) + '</div>'
        + '<div class="pmm-tip-sub">' + esc(s.show) + ' · ' + s.year + '</div>'
        + '<table class="pmm-tip-kv">' + kv.map(r => '<tr><td>' + r[0] + '</td><td>' + esc(r[1]) + '</td></tr>').join('') + '</table>')
    }

    function workTip(w){
      setOn(null)
      chart.selectAll('.pmm-row').filter(d => d == w).classed('on', true)
      showTip((w.img ? '<img class="pmm-tip-img" src="' + w.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="pmm-tip-title">' + esc(w.title) + '</div>'
        + '<div class="pmm-tip-sub">' + esc(w.artist) + ', ' + w.made + '</div>'
        + '<div class="pmm-tip-sub">made as ' + w.made_mode + ' · ' + esc(w.made_basis) + '</div>'
        + '<div class="pmm-tip-sub">' + (w.kind == 'owned' ? 'collection work' : 'loan') + ' · ' + w.showings.length
        + ' MoMA showing' + (w.showings.length > 1 ? 's' : '') + '</div>')
    }

    function cropTip(d){
      var hf = marks.filter(m => m.w && m.w.title == 'History Flow' && m.s.year == d.year)[0]
      setOn(hf && hf.node)
      chart.selectAll('.pmm-crop').classed('on', e => e == d)
      showTip('<div class="pmm-tip-title">History Flow</div>'
        + '<div class="pmm-tip-sub">' + esc(d.show) + ' · ' + d.year + '</div>'
        + '<div class="pmm-tip-sub">' + (d.credit.indexOf(d.in) < 0 ? d.in + ' · ' : '') + esc(d.credit) + '</div>')
    }

    function focus(f){
      focused = f
      chart.classed('pmm-focus', !!f)
      marks.forEach(m => d3.select(m.node).classed('lit', !!f && f(m.s)))
      stats.classed('on', d => !!f && d.f == f)
    }

    function showTip(html){
      tip.html(html).classed('tooltip-hidden', false).classed('pmm-tip', true)
      tip.select('img').on('load', place)
      place()
    }
    // measured at left 0, so the last position doesn't squeeze the width; an image load re-places at the last pointer
    var lastE
    function place(){
      var e = d3.event && d3.event.pageX != null ? (lastE = d3.event) : lastE; if (!e) return
      tip.st({left: 0, top: 0})
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, document.documentElement.clientWidth - tw - 8 + window.scrollX))
      var tp = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) tp = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: tp})
    }
    function hide(){
      setOn(null)
      if (tip.classed('pmm-tip')) tip.classed('tooltip-hidden', true).classed('pmm-tip', false)   // leave other views' tooltips alone
    }

    render()
    d3.select(window).on('resize.pmm', render)
    d3.select('body').on('click.pmm', () => { hide(); if (focused) focus(null) })
  })

  // one 18px glyph per showing: how it was shown; navy = on a screen in some form, gray = print or video
  function glyph(g, s, G){
    var h = G/2, k = s.shown
    g.append('rect.pmm-g-ring').at({x: -h - 3, y: -h - 3, width: G + 6, height: G + 6})
    if (k == 'operable'){
      g.append('rect.pmm-g-fill').at({x: -h, y: -h, width: G, height: G})
      g.append('circle.pmm-g-dot').at({cx: G*.1, cy: G*.12, r: G*.15})
      g.append('circle.pmm-g-touch').at({cx: G*.1, cy: G*.12, r: G*.29})
    } else if (k == 'running' || k == 'screen'){
      g.append('rect.pmm-g-navy').at({x: -h + .75, y: -h + .75, width: G - 1.5, height: G - 1.5})
      if (k == 'running'){
        [[-.2, .22], [0, .36], [.2, .22]].forEach(t => g.append('path.pmm-g-tick').at({d: 'M' + (-G*.26) + ',' + (t[0]*G) + 'h' + t[1]*G}))
        g.append('circle.pmm-g-mover').at({cx: G*.2, r: G*.1})
      }
    } else if (k == 'video' || k == 'print'){
      g.append('rect.pmm-g-gray').at({x: -h + .75, y: -h + .75, width: G - 1.5, height: G - 1.5})
      if (k == 'video') g.append('path.pmm-g-play').at({d: 'M' + (-G*.15) + ',' + (-G*.21) + 'L' + (G*.21) + ',0L' + (-G*.15) + ',' + (G*.21) + 'Z'})
      else g.append('rect.pmm-g-mat').at({x: -h + G*.26, y: -h + G*.26, width: G*.48, height: G*.48})
    } else {
      g.append('rect.pmm-g-unk').at({x: -h + .75, y: -h + .75, width: G - 1.5, height: G - 1.5})
      g.append('text.pmm-g-q').at({y: G*.2, textAnchor: 'middle'}).st({fontSize: Math.round(G*.62) + 'px'}).text('?')
    }
    if (s.as_made == 'yes') g.append('rect.pmm-g-made').at({x: -h, y: h + 2, width: G, height: 2})
  }
}
