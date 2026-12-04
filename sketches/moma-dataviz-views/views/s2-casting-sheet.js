// s2-casting-sheet: the ten most-repeated works (columns, by first MoMA appearance) × the 16 shows and 2 collection galleries
// that held them (rows, by opening date), one card per appearance (59). Words: the MoMA text found for that work in that show as word ticks in
// reading order, 20 to a line; navy = the word sits inside a 5-word run MoMA had already used in an earlier text for the same
// work. Roles: the role we coded for the work in that show (our reading of titles, sections and press texts, not MoMA's).
// Phones: each card's ticks collapse to one bar, navy share = reused share. Data: data/s2-casting-sheet.json
// (data/build_s2-casting-sheet.py). No MoMA text here but one short phrase per appearance, in the tooltip.
window.views = window.views || {}
window.views['s2-casting-sheet'] = function(sel){
  var NAVY = '#1d3557', PALE = '#c3c9cf', PANEL = '#EAECED', DIM = '#9a9fa4'
  var GROUPS = [
    {c: NAVY, t: '#fff', roles: ['info']},
    {c: '#dcdfe2', t: '#333', roles: ['survey']},
    {c: '#59616a', t: '#fff', roles: ['commons', 'politics']},
    {c: '#b3b9bf', t: '#222', roles: ['play', 'time', 'type', 'code']},
    {c: '#868e96', t: '#fff', roles: ['energy', 'spec']},
  ]
  var GROUP = {}
  GROUPS.forEach(g => g.roles.forEach(r => GROUP[r] = g))
  var KEY = {info: 'I', survey: 'S', commons: 'C', politics: 'P', play: 'G', time: 'T', type: 'A', code: 'K', energy: 'E', spec: 'X'}
  var WORD = {info: 'info design', survey: 'survey', commons: 'commons', politics: 'politics', play: 'games', time: 'over time',
    type: 'type', code: 'code', energy: 'energy', spec: 'speculative'}
  var PHONE = {'Born out of Necessity': 'Born out of Nec.', 'A Collection of Ideas': 'Coll. of Ideas', 'This Is for Everyone': 'For Everyone',
    'Scenes for a New Heritage': 'New Heritage', 'Contemporary Galleries': 'Contemporary', 'Standard Deviations': 'Standard Dev.',
    'Gallery 216: Systems': 'Gallery 216'}
  var PREMISE_PHONE = {'the collection as ideas': 'collection as ideas', 'collection gallery: systems': 'gallery: systems',
    'design meets science': 'design + science'}
  var pct = d3.format('.0%')
  var mode = 'words', docOnly = false

  var root = sel.append('div.s2c')
  var h3 = root.append('h3')
  var toggles = root.append('div.s2c-toggles')
  var tMode = toggles.append('div.s2c-toggle')
  var tDoc = toggles.append('div.s2c-toggle')
  var legend = root.append('div.s2c-legend')
  var chart = root.append('div.s2c-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/s2-casting-sheet.json?v=1796366956').then(r => r.json()).then(data => {
    var shows = data.shows, works = data.works, cells = data.cells
    // shows counted with the narrow rehang filter: the two collection-gallery rows are not shows
    h3.text('Ten works in ' + data.stats.shows + ' shows and ' + data.stats.galleries + ' collection galleries, '
      + d3.min(shows, s => s.y) + '–' + d3.max(shows, s => s.y) + ': the premise and the words')
    var showById = {}, workByShort = {}
    shows.forEach((s, i) => { s.i = i; showById[s.id] = s })
    works.forEach((w, i) => { w.i = i; workByShort[w.short] = w })
    cells.forEach(c => {
      c.show = showById[c.s]; c.work = workByShort[c.w]
      c.dropped = c.flag == 'handbuilt' || c.flag == 'citation'   // documented only = s2-most-cast's rule: a label citation alone doesn't count
      c.text = c.bits != null
    })
    works.forEach(w => w.cells = cells.filter(c => c.work == w))
    shows.forEach(s => s.cells = cells.filter(c => c.show == s))

    tMode.appendMany('button', [['words', 'words'], ['roles', 'roles']]).text(d => d[1])
      .on('click', d => { mode = d[0]; update(true) })
    tDoc.appendMany('button', [[false, 'all appearances'], [true, 'documented only']]).text(d => d[1])
      .on('click', d => { docOnly = d[0]; if (render.clearPick) render.clearPick(); update(true) })

    var lastWidth = 0, L, svg, cardSel, heads, rowG
    function render(){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      L = mobile
        ? {labelW: 96, cw: Math.min(25, Math.floor((width - 96 - 18) / 10)), rh: 30, gap: 2, footH: 30}
        : {labelW: width < 820 ? 160 : 200, rh: 44, gap: 4, headH: 62, footH: 44}
      if (!mobile) L.cw = Math.min(72, Math.floor((width - L.labelW - 70) / 10))
      L.rot = mobile || L.cw < 62   // narrow columns: names run vertically
      if (L.rot) L.headH = 140
      L.mobile = mobile
      L.cardW = L.cw - L.gap; L.cardH = L.rh - L.gap
      L.gridW = 10*L.cw; L.gridH = shows.length*L.rh
      L.height = L.headH + L.gridH + L.footH

      var wrap = chart.append('div.s2c-wrap').classed('s2c-mobile', mobile).classed('s2c-rot', L.rot).st({width: width, height: L.height})
      svg = wrap.append('svg').at({width: width, height: L.height})
      var defs = svg.append('defs')
      var hatch = defs.append('pattern').at({id: 's2c-hatch', width: 4, height: 4})
        .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')  // .at would kebab-case these
      hatch.append('rect').at({width: 4, height: 4, fill: '#fff'})
      hatch.append('rect').at({width: 1.2, height: 4, fill: '#c4cad0'})

      var g = svg.append('g').translate([L.labelW, L.headH])
      g.append('rect').at({width: L.gridW, height: L.gridH, fill: PANEL})
      // white rules between columns and rows, ggplot style
      g.appendMany('path', d3.range(1, 10)).at({d: i => 'M' + i*L.cw + ',0V' + L.gridH, stroke: '#fff', strokeWidth: 1})
      var colHL = g.appendMany('rect.s2c-colhl', works).at({x: w => w.i*L.cw, width: L.cw, height: L.gridH})
      var rowHL = g.appendMany('rect.s2c-rowhl', shows).at({y: s => s.i*L.rh, width: L.gridW, height: L.rh})

      // collection-gallery rows: dashed band
      g.appendMany('rect.s2c-gallery', shows.filter(s => s.kind == 'gallery'))
        .at({x: -L.labelW - (mobile ? 4 : 8), y: s => s.i*L.rh + .5, width: L.labelW + L.gridW + (mobile ? 16 : 64), height: L.rh - 1})

      // ---- cards
      cardSel = g.appendMany('g.s2c-card', cells)
        .translate(c => [c.work.i*L.cw + L.gap/2, c.show.i*L.rh + L.gap/2])
      cardSel.append('rect.s2c-bg').at({width: L.cardW, height: L.cardH, fill: c => c.text ? '#fff' : 'url(#s2c-hatch)'})
        .filter(c => !c.text).st({stroke: '#d3d7db', strokeWidth: .5})
      var wordsG = cardSel.filter(c => c.text).append('g.s2c-words')
      if (!mobile){
        var per = 20, padX = 3, padY = 2.25, px = (L.cardW - 2*padX) / per, tw = Math.max(1, px - .8), lp = 2.5, th = 1.6
        wordsG.each(function(c){
          var p = ['', '']
          for (var i = 0; i < c.bits.length; i++){
            var x = padX + (i % per)*px, y = padY + Math.floor(i / per)*lp
            p[+c.bits[i]] += 'M' + x.toFixed(2) + ',' + y.toFixed(2) + 'h' + tw.toFixed(2) + 'v' + th + 'h' + (-tw).toFixed(2) + 'z'
          }
          var sel = d3.select(this)
          if (p[0]) sel.append('path').at({d: p[0], fill: PALE})
          if (p[1]) sel.append('path').at({d: p[1], fill: NAVY})
        })
        // later texts: share of words in reused runs, bottom right
        wordsG.filter(c => !c.first).append('text.s2c-pct').classed('zero', c => !c.share)
          .at({x: L.cardW - 3, y: L.cardH - 4, textAnchor: 'end'}).text(c => pct(c.share))
      } else {
        var bw = L.cardW - 4, bh = 9, by = (L.cardH - bh)/2
        wordsG.append('rect').at({x: 2, y: by, width: bw, height: bh, fill: PALE})
        wordsG.append('rect').at({x: 2, y: by, width: c => c.share*bw, height: bh, fill: NAVY})
      }
      cardSel.filter(c => c.first || c.press).append('rect.s2c-outline')
        .classed('first', c => c.first).classed('press', c => c.press)
        .at({x: .75, y: .75, width: L.cardW - 1.5, height: L.cardH - 1.5})
      var rolesG = cardSel.append('g.s2c-roles').st({opacity: 0})
      rolesG.append('rect').at({width: L.cardW, height: L.cardH, fill: c => GROUP[c.role].c})
      rolesG.append('text').at({x: L.cardW/2, y: L.cardH/2, dy: '.35em', textAnchor: 'middle'}).st({fill: c => GROUP[c.role].t})
        .text(c => mobile ? KEY[c.role] : WORD[c.role])
      cardSel.append('rect.s2c-ring').at({x: -1, y: -1, width: L.cardW + 2, height: L.cardH + 2})

      // ---- row labels and the count of the ten in each show
      rowG = svg.appendMany('g.s2c-row', shows).translate(s => [0, L.headH + s.i*L.rh])
        .classed('other', s => !s.ant)
      rowG.append('rect').at({width: L.labelW - 4, height: L.rh, fill: 'rgba(0,0,0,0)'})
      var tx = mobile ? 17 : 36
      var lt = rowG.append('text.s2c-show').at({x: 0, y: mobile ? 12 : 17})
      lt.append('tspan.s2c-year').text(s => mobile ? '’' + String(s.y).slice(2) : s.y)
      lt.append('tspan.s2c-title').at({x: tx}).text(s => mobile ? PHONE[s.short] || s.short : s.short).each(fit(L.labelW - tx - (mobile ? 2 : 10), 8.5))
      rowG.append('text.s2c-premise').at({x: mobile ? 0 : tx, y: mobile ? 23 : 31}).text(s => mobile ? PREMISE_PHONE[s.premise] || s.premise : s.premise)
        .each(fit(L.labelW - (mobile ? 3 : tx + 10), 8))
      // shrink the font a little, then truncate
      function fit(maxW, minSize){ return function(){
        var size = parseFloat(getComputedStyle(this).fontSize), str = this.textContent
        while (this.getComputedTextLength() > maxW && size > minSize){ size -= .25; this.style.fontSize = size + 'px' }
        while (this.getComputedTextLength() > maxW && str.length > 4){ str = str.slice(0, -1).trimEnd(); this.textContent = str + '…' }
      } }
      var nb = svg.appendMany('g.s2c-n', shows).translate(s => [L.labelW + L.gridW + (mobile ? 3 : 8), L.headH + s.i*L.rh + L.rh/2])
      if (!mobile) nb.append('rect.s2c-nbar').at({y: -4, height: 8, width: 0, fill: s => s.ant ? NAVY : DIM})
      nb.append('text.s2c-ntext').at({dy: '.35em', x: 0}).st({fill: s => s.ant ? NAVY : DIM})
      if (!mobile) svg.append('text.s2c-axis').at({x: L.labelW + L.gridW + 8, y: L.headH - 8}).text('of the ten')

      // ---- column footers: median share of words in reused runs, later label texts
      var fy = L.headH + L.gridH + (mobile ? 12 : 16)
      var foot = svg.appendMany('g.s2c-foot', works).translate(w => [L.labelW + w.i*L.cw + L.gap/2, fy])
      if (!mobile) foot.append('rect').at({width: L.cardW, height: 4, fill: PANEL})
      if (!mobile) foot.append('rect').at({width: w => w.med_reuse*L.cardW, height: 4, fill: NAVY})
      foot.append('text').at({x: L.cardW/2, y: mobile ? 3 : 17, textAnchor: 'middle'}).text(w => mobile ? Math.round(w.med_reuse*100) : pct(w.med_reuse))
      svg.append('text.s2c-axis').at({x: mobile ? L.labelW - 4 : L.labelW - 10, y: fy + (mobile ? 3 : 4), textAnchor: 'end'})
        .text(mobile ? 'median % reused' : 'later labels, median reused')
      if (!mobile){
        var all = svg.append('text.s2c-all').at({x: L.labelW + L.gridW + 8, y: fy + 17})
        all.append('tspan').text(pct(data.stats.med_reuse))
        all.append('tspan.s2c-all-n').text(' all ' + data.stats.later_labels)
      }

      // ---- column heads: thumbnail + short name (navy = data vis)
      heads = wrap.appendMany('div.s2c-head', works).classed('dv', w => w.kind == 'dv')
        .st({left: w => L.labelW + w.i*L.cw, width: L.cw, top: 0, height: L.headH - 3})
      heads.append('div.s2c-name').text(w => w.short)
      heads.append('img').at({src: w => w.img, alt: '', referrerpolicy: 'no-referrer', loading: 'lazy'})
        .on('error', function(){ this.onerror = null; this.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==' })   // keeps the gray tile, no broken icon

      function colOver(w){
        colHL.classed('on', d => d == w)
        heads.classed('on', d => d == w)
        cardSel.classed('faded', c => c.work != w)
        var cs = w.cells.filter(c => !(docOnly && c.dropped)), nGal = cs.filter(c => c.show.kind == 'gallery').length
        tooltip.html(img(w.img) + '<div class="s2c-tip-title">' + esc(w.name) + '</div>'
          + '<div class="s2c-tip-sub">' + esc(w.maker) + '</div>'
          + '<div class="s2c-tip-line">' + (cs.length - nGal) + ' shows' + (nGal ? ' + ' + nGal + ' collection galler' + (nGal > 1 ? 'ies' : 'y') : '')
          + ' · ' + cs.filter(c => c.text).length + ' with a MoMA text found</div>'
          + '<div class="s2c-tip-line"><b>' + pct(w.med_reuse) + '</b> median share of words in reused 5-word runs (' + w.n_later + ' later label texts)</div>')
        showTip()
      }
      function rowOver(s){
        rowHL.classed('on', d => d == s)
        cardSel.classed('faded', c => c.show != s)
        var cs = s.cells.slice().sort((a, b) => a.work.i - b.work.i)
        tooltip.html('<div class="s2c-tip-title">' + esc(s.title) + '</div>'
          + '<div class="s2c-tip-sub">' + dates(s) + (s.cur.length ? ' · ' + esc(s.cur.join(', ')) : ' · curators not recorded') + '</div>'
          + '<div class="s2c-tip-line"><i>' + s.premise + '</i> <span class="s2c-tip-note">(our reading)</span>' + (s.kind == 'gallery' ? ' · collection gallery' : '') + '</div>'
          + '<div class="s2c-tip-works">' + cs.map(c => '<div class="' + (c.work.kind == 'dv' ? 'dv' : '') + (docOnly && c.dropped ? ' gone' : '') + '">'
            + img(c.work.img, 's2c-tip-mini') + esc(c.w) + '</div>').join('') + '</div>')
        showTip()
      }
      function cellOver(c){
        cardSel.classed('src', d => d.work == c.work && d.text && d != c && d.show.i < c.show.i && c.share > 0)
        cardSel.classed('hover', d => d == c)
        var s = c.show
        var stats = c.text
          ? c.words + ' words (' + c.kind + ')' + (c.first ? ' · first MoMA text found for this work'
            : ' · <b>' + pct(c.share) + '</b> in reused 5-word runs · ' + pct(c.vocab) + ' of vocabulary used before'
              + (c.other != null ? ' (' + pct(c.other) + ' shared with other works’ texts here)' : ''))
          : 'No MoMA text found for this work in this show'
        var flag = {handbuilt: 'Known only from the hand-built show list', citation: 'From a moma.org work-page label citation, not a checklist',
          medium: 'Medium-confidence match'}[c.flag]
        tooltip.html(img(c.work.img) + '<div class="s2c-tip-title">' + esc(c.w) + ' <span>in ' + esc(s.title) + ', ' + s.y + '</span></div>'
          + '<div class="s2c-tip-sub">' + (s.cur.length ? esc(s.cur.join(', ')) : 'curators not recorded') + '</div>'
          + '<div class="s2c-tip-line">premise: <i>' + s.premise + '</i> · role: <span class="s2c-tip-role" style="background:' + GROUP[c.role].c + ';color:' + GROUP[c.role].t + '">'
            + data.roles[c.role] + '</span> <span class="s2c-tip-note">(our reading)</span></div>'
          + (c.phrase ? '<div class="s2c-tip-quote">“' + esc(c.phrase) + '”<span>' + esc(c.src) + '</span></div>' : '')
          + '<div class="s2c-tip-line">' + stats + '</div>'
          + (c.medium ? '<div class="s2c-tip-line s2c-tip-note">Checklist: ' + esc(c.medium) + '</div>' : '')
          + (flag ? '<div class="s2c-tip-line s2c-tip-note">' + flag + '</div>' : ''))
        showTip()
      }

      // hover: one transparent rect over the whole chart (column heads included). Heads and footers = that work's column,
      // the label strip and counts = that show's row, the grid = the nearest card, so gaps never drop the tooltip;
      // it hides only when the pointer leaves the chart. Taps pick the same way.
      var picked = null
      function pick(){
        var m = d3.mouse(svg.node()), x = m[0] - L.labelW, y = m[1] - L.headH, pk
        var wi = Math.max(0, Math.min(9, Math.floor(x/L.cw)))
        if (y < 0 || y >= L.gridH) pk = {kind: 'col', d: works[wi]}
        else if (x < 0 || x >= L.gridW) pk = {kind: 'row', d: shows[Math.min(shows.length - 1, Math.floor(y/L.rh))]}
        else {
          var bd = Infinity
          cells.forEach(c => {
            if (docOnly && c.dropped) return
            var dx = (c.work.i + .5)*L.cw - x, dy = (c.show.i + .5)*L.rh - y, dd = dx*dx + dy*dy
            if (dd < bd){ bd = dd; pk = {kind: 'cell', d: c} }
          })
        }
        if (!picked || picked.d !== pk.d || tooltip.classed('tooltip-hidden')){
          clear()
          picked = pk
          if (pk.kind == 'col') colOver(pk.d)
          else if (pk.kind == 'row'){ rowG.classed('hov', s => s == pk.d); rowOver(pk.d) }
          else cellOver(pk.d)
        } else moveTip()
      }
      function clear(){
        colHL.classed('on', false); heads.classed('on', false); rowHL.classed('on', false); rowG.classed('hov', false)
        cardSel.classed('faded', false).classed('src', false).classed('hover', false)
      }
      svg.append('rect.s2c-ov').at({width: width, height: L.height})
        .on('mousemove', pick)
        .on('mouseleave', () => { clear(); picked = null; hideTip() })
        .on('click', () => { d3.event.stopPropagation(); picked = null; pick() })
      // a toggle redraws the cards: drop the cached pick so the next move re-renders the tooltip
      render.clearPick = () => { clear(); picked = null }

      update(false)
    }

    function update(anim){
      if (!svg) return
      var dur = anim ? 600 : 0
      tMode.selectAll('button').classed('on', d => d[0] == mode)
      tDoc.selectAll('button').classed('on', d => d[0] == docOnly)
      drawLegend()
      cardSel.classed('gone', c => docOnly && c.dropped)
      cardSel.transition().duration(dur).st({opacity: c => docOnly && c.dropped ? 0 : 1})
      cardSel.select('.s2c-roles').transition().duration(dur).delay(c => anim ? c.work.i*35 + c.show.i*12 : 0)
        .st({opacity: mode == 'roles' ? 1 : 0})
      cardSel.selectAll('.s2c-words, .s2c-outline').transition().duration(dur).delay(c => anim ? c.work.i*35 + c.show.i*12 : 0)
        .st({opacity: mode == 'roles' ? 0 : 1})
      shows.forEach(s => s.nNow = s.cells.filter(c => !(docOnly && c.dropped)).length)
      var nb = svg.selectAll('g.s2c-n')
      nb.select('rect').transition().duration(dur).at({width: s => s.nNow*4})
      nb.select('text').transition().duration(dur).at({x: s => L.mobile ? 0 : s.nNow*4 + 4}).text(s => s.nNow)
      rowG.classed('empty', s => !s.nNow)
    }

    function drawLegend(){
      legend.html('')
      var sw = (w, h, f) => '<svg width="' + w + '" height="' + h + '">' + f + '</svg>'
      var ticks = (fill, n) => d3.range(n).map(i => '<rect x="' + (1 + (i % 5)*3) + '" y="' + (1 + Math.floor(i / 5)*2.5) + '" width="2.2" height="1.6" fill="' + fill + '"/>').join('')
      var items = mode == 'words' ? (L && L.mobile ? [
        [sw(18, 10, '<rect y="1" width="11" height="8" fill="' + NAVY + '"/><rect x="11" y="1" width="7" height="8" fill="' + PALE + '"/>'),
          'navy share: words in 5-word runs MoMA had already used for this work'],
      ] : [
        [sw(16, 10, ticks(NAVY, 15)), 'word in a 5-word run MoMA had already used for this work'],
        [sw(16, 10, ticks(PALE, 15)), 'new word'],
        ['<b class="s2c-legend-pct">' + pct(data.stats.med_reuse) + '</b>', 'share of a later text’s words in such runs'],
      ]).concat([
        [sw(16, 12, '<rect x="1" y="1" width="14" height="10" fill="#fff" stroke="' + NAVY + '" stroke-width="1.5"/>'), 'first text found'],
        [sw(16, 12, '<rect x="1" y="1" width="14" height="10" fill="#fff" stroke="#555" stroke-dasharray="1.5,1.5"/>'), 'press release'],
        [sw(16, 12, '<rect x=".5" y=".5" width="15" height="11" fill="url(#s2c-hatch)" stroke="#d3d7db"/>'), 'no MoMA text found'],
        [sw(16, 12, '<rect x=".5" y=".5" width="15" height="11" fill="none" stroke="#8a9096" stroke-dasharray="3,2"/>'), 'collection gallery'],
      ]) : L && L.mobile
        ? d3.merge(GROUPS.map(g => g.roles.map(r => [sw(12, 12, '<rect width="12" height="12" fill="' + g.c + '"/>'), '<b>' + KEY[r] + '</b> ' + WORD[r]])))
        : GROUPS.map(g => [sw(14, 12, '<rect width="14" height="12" fill="' + g.c + '"/>'), g.roles.map(r => data.roles[r]).join(' · ')])
      if (mode == 'roles') items.push(['', '<span class="s2c-tip-note">roles are our reading</span>'])
      legend.appendMany('span', items).html(d => d[0] + d[1])
    }

    render()
    d3.select(window).on('resize.s2c', render)
    d3.select('body').on('click.s2c', () => { if (!tooltip.classed('tooltip-hidden') && tooltip.classed('s2c-tip')){ hideTip(); if (render.clearPick) render.clearPick() } })
  })

  function esc(t){ return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;') }
  function img(src, cls){ return src ? '<img class="' + (cls || 's2c-tip-img') + '" src="' + src + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '' }
  function dates(s){
    var f = d3.timeFormat('%b %-d, %Y'), p = d3.timeParse('%Y-%m-%d')
    var a = s.start && p(s.start), b = s.end && p(s.end)
    return a ? f(a) + (b ? ' – ' + f(b) : '') : String(s.y)
  }
  function showTip(){
    tooltip.classed('tooltip-hidden', false).classed('s2c-tip', true)
    tooltip.selectAll('img').on('load', moveTip)
    moveTip()
  }
  function moveTip(){
    var e = d3.event
    if (!e || e.pageX == null) return
    var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4 + window.scrollX, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true).classed('s2c-tip', false) }
}
