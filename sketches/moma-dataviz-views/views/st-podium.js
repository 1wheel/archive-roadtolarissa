// st-podium: leaderboard of collection works by themed MoMA shows that started in [y0, 2026] (toggle 2011 / 2012 / 2016;
// evidence all vs without appearances known only from the hand-researched dataviz-shows.json). One stack per work,
// one block per show in year order; navy = Paola Antonelli is a credited curator of that show. Dot field at the end:
// every work in a themed show in the window, one dot each, binned by show count; three famous paintings ringed (or noted
// under the field when they have none). Hatched block = known only from a work-page label citation (@ in Born out of
// Necessity), dropped under 'no hand-added evidence'. Phones: stacks lie flat as rows.
// Data: data/st-podium.json, built by data/build_st-podium.py.
window.views = window.views || {}
window.views['st-podium'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#b3b8bd'
  var SHORT = {'Mine Kafon wind-powered deminer': 'Mine Kafon', 'Genomic Cartography: Chromosome 18': 'Genomic Cartography',
    'Imaginary Beings (Medusa 2)': 'Medusa 2', 'Music for Electric Metronome': 'Electric Metronome',
    'Artificial Biological Clock': 'Artificial Bio. Clock', 'Distellamap (Pac-Man)': 'Distellamap',
    'The Inside Is the Outside': 'Inside Is the Outside', 'Information Landscapes': 'Info. Landscapes',
    'Technological Dreams Series: no 1, Robots (5 parts)': 'Robots (5 parts)'}
  var short = t => SHORT[t] || (t.length > 24 ? t.slice(0, 22).trim() + '…' : t)
  var comma = d3.format(',')
  var y0 = '2011', ev = 'all'

  var root = sel.append('div.stp')
  var h3 = root.append('h3')
  var toggles = root.append('div.stp-toggles')
  var tWin = toggles.append('div.stp-toggle')
  var tEv = toggles.append('div.stp-toggle')
  root.append('div.stp-key').html('<span><i style="background:' + NAVY + '"></i>Antonelli credited</span>'
    + '<span><i style="background:' + GRAY + '"></i>not credited</span><span><i class="stp-cite" style="background-color:' + NAVY + '"></i>work-page label citation only</span>')
  var chart = root.append('div.stp-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/st-podium.json?v=1796366956').then(r => r.json()).then(data => {
    tWin.appendMany('button', ['2011', '2012', '2016']).text(d => d + '–2026')
      .on('click', d => { y0 = d; render(true) })
    tEv.appendMany('button', [['all', 'all evidence'], ['nodv', 'no hand-added evidence']]).text(d => d[1])
      .on('click', d => { ev = d[0]; render(true) })

    var lastWidth = 0, wrap, field, stacksG, ov, picked = null, lastTap = null, cur = {}
    var hoverable = !window.matchMedia || window.matchMedia('(hover: hover)').matches
    // hover: one transparent layer over the whole chart picks the stack nearest the pointer (by x; by y on phones),
    // so gaps between stacks never drop the tooltip; it hides only when the pointer leaves the chart
    function pick(){
      var m = d3.mouse(wrap.node()), L = cur.L, best = null, bd = Infinity
      cur.works.forEach(d => {
        var dd = cur.mobile ? Math.abs(m[1] - d.y - L.rowH/2) : Math.abs(m[0] - d.x - L.B/2)
        if (dd < bd){ bd = dd; best = d }
      })
      if (best !== picked || tooltip.classed('tooltip-hidden')){
        picked = best
        stacksG.selectAll('div.stp-stack').classed('hov', d => d === best)
        showTip(best)
      } else moveTip()
      return best
    }
    function leave(){
      picked = null
      stacksG.selectAll('div.stp-stack').classed('hov', false)
      hideTip()
    }
    function render(anim){
      var width = Math.min(1000, chart.node().getBoundingClientRect().width || 1000)
      if (!anim && width == lastWidth) return
      var mobile = width < 600
      if (width != lastWidth){ chart.html(''); wrap = null }
      lastWidth = width
      h3.text('Most themed MoMA shows, ' + y0 + '–2026')
      tWin.selectAll('button').classed('on', d => d == y0)
      tEv.selectAll('button').classed('on', d => d[0] == ev)

      var works = data.windows[y0][ev], hist = data.hist[y0][ev], pool = data.n_pool[y0][ev]
      var maxN = d3.max(works, d => d.shows.length)
      var nMax = d3.max(d3.values(data.windows), w => d3.max(d3.values(w), r => r.length))
      var hMax = d3.max(d3.values(data.windows), w => d3.max(d3.values(w), r => d3.max(r, d => d.shows.length)))   // tallest stack, any toggle
      var dur = anim ? 700 : 0

      // ---- layout
      var L = {}
      if (!mobile){
        L.fieldW = 100; L.labelW = 0
        L.left = 64
        var plotW = width - L.fieldW - 80 - L.left
        L.step = Math.min(44, plotW / nMax)
        L.B = Math.floor(L.step - 4)
        L.gap = 3
        L.thumb = L.B
        L.base = hMax*(L.B + L.gap) + L.thumb + 12
        L.height = L.base + 118
      } else {
        L.labelW = 112; L.thumb = 18
        L.B = Math.min(40, Math.floor((width - L.labelW - L.thumb - 10) / hMax) - 2); L.gap = 2
        L.rowH = 20
        L.fieldTop = nMax*L.rowH + 34
        L.height = L.fieldTop + 120
      }

      if (!wrap){
        wrap = chart.append('div.stp-wrap').classed('stp-mobile', mobile)
        if (!mobile) wrap.append('div.stp-baseline').st({top: L.base, left: L.left})
        stacksG = wrap.append('div.stp-stacks')
        field = wrap.append('div.stp-field')
        field.append('div.stp-field-title')
        field.append('canvas')
        field.append('div.stp-field-labels')
        field.append('div.stp-famous')
        ov = wrap.append('div.stp-ov')
          .on('mousemove', pick).on('mouseleave', leave)
          // phones: the first tap selects the nearest work, a second tap on it opens its MoMA page
          .on('click', () => {
            d3.event.stopPropagation()   // other views hide the shared tooltip on any body click
            var d = pick()
            if (d && (hoverable || lastTap === d)) window.open('https://www.moma.org/collection/works/' + d.oid, '_blank')
            lastTap = d
          })
      }
      wrap.st({height: L.height})
      wrap.select('.stp-baseline').transition().duration(dur).st({width: works.length*L.step})

      // ---- stacks
      cur = {works: works, L: L, mobile: mobile}
      picked = null
      var stack = stacksG.selectAll('div.stp-stack').data(works, d => d.k)
      stack.exit().transition().duration(dur/2).st({opacity: 0}).remove()
      var enter = stack.enter().append('div.stp-stack').st({opacity: 0})
      enter.filter(d => d.img).append('img.stp-thumb')
        .at({referrerpolicy: 'no-referrer', alt: '', loading: 'lazy'})
        .at({src: d => d.img})
        .on('error', function(){ this.remove() })
      enter.append('div.stp-title').text(d => short(d.title))
      stack = stack.merge(enter)
      stack.classed('stp-ant', d => d.shows.filter(s => s.antonelli).length > d.shows.length/2)

      if (!mobile){
        stack.each(function(d, i){ d.x = L.left + i*L.step + (L.step - L.B)/2 })
        enter.st({left: d => d.x, top: 0})
        stack.transition().duration(dur).st({opacity: 1, left: d => d.x})
        stack.st({width: L.B, height: L.base})
        stack.select('.stp-thumb').st({width: L.thumb, height: L.thumb, left: 0})
          .transition().duration(dur).st({top: d => L.base - d.shows.length*(L.B + L.gap) - L.thumb - 4})
        stack.select('.stp-title').st({top: L.base + 6, right: L.B/2})
      } else {
        stack.each(function(d, i){ d.y = i*L.rowH })
        enter.st({top: d => d.y, left: 0})
        stack.transition().duration(dur).st({opacity: 1, top: d => d.y})
        stack.st({width: width, height: L.rowH})
        stack.select('.stp-thumb').st({width: L.thumb, height: L.thumb, left: L.labelW, top: (L.rowH - L.thumb)/2})
        stack.select('.stp-title').st({width: L.labelW - 6, top: 0, lineHeight: L.rowH + 'px'})
      }

      var blocks = stack.selectAll('div.stp-block').data(d => d.shows, s => s.id)
      blocks.exit().remove()
      var bEnter = blocks.enter().append('div.stp-block').st({opacity: 0})
      bEnter.append('span')
      blocks = blocks.merge(bEnter)
      blocks.st({backgroundColor: s => s.antonelli ? NAVY : GRAY})
        .classed('stp-small', L.B < 28).classed('stp-cite', s => s.flag == 'citation')
      blocks.select('span').text(s => L.B < 28 ? '’' + String(s.y).slice(2) : s.y)
      if (!mobile){
        blocks.st({width: L.B, height: L.B, left: 0})
        bEnter.st({top: L.base - L.B})
        blocks.transition().duration(dur).delay((s, i) => anim ? 200 + i*40 : 0)
          .st({opacity: 1, top: (s, i) => L.base - (i + 1)*(L.B + L.gap) + L.gap})
      } else {
        var bw = L.B, bh = L.rowH - 4
        blocks.st({width: bw, height: bh, top: 2})
        bEnter.st({left: L.labelW + L.thumb + 6})
        blocks.transition().duration(dur).delay((s, i) => anim ? 200 + i*40 : 0)
          .st({opacity: 1, left: (s, i) => L.labelW + L.thumb + 6 + i*(bw + L.gap)})
      }

      // ---- dot field: every work shown in the window, one dot each, fewest shows first so the top sits at the tip
      var bins = Object.keys(hist).map(Number).sort((a, b) => a - b)
      var top = 4 // works the podium shows; the rest are binned 1, 2, 3
      var counts = [[1, hist[1] || 0], [2, hist[2] || 0], [3, d3.sum(bins.filter(b => b == 3), b => hist[b])],
        ['4+', d3.sum(bins.filter(b => b >= top), b => hist[b])]]
      if (y0 == '2016') counts = [[1, hist[1] || 0], [2, hist[2] || 0], ['3+', d3.sum(bins.filter(b => b >= 3), b => hist[b])]]
      var COL = ['#c3c8cd', '#8c949b', '#4f565d', '#111']
      var pitch = mobile ? 2 : 1.5, dot = 1, fw, fh, per
      if (!mobile){
        fw = L.fieldW; per = Math.floor(fw / pitch); fh = Math.ceil(pool / per) * pitch
        field.st({left: width - L.fieldW - 66, top: L.base - fh, width: fw, height: fh})
      } else {
        var cols = Math.floor((width - 60) / pitch)
        per = Math.ceil(pool / cols); fh = per * pitch; fw = Math.ceil(pool / per) * pitch
        field.st({left: 0, top: L.fieldTop + 22, width: fw, height: fh})
        wrap.st({height: L.fieldTop + 22 + fh + 24})
      }
      var dpr = window.devicePixelRatio || 1
      var cv = field.select('canvas').at({width: fw*dpr, height: fh*dpr}).st({width: fw + 'px', height: fh + 'px'})
      var ctx = cv.node().getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, fw, fh)
      var i = 0, marks = [], binStart = []
      counts.forEach((c, ci) => {
        var start = binStart[ci] = i
        ctx.fillStyle = COL[ci == counts.length - 1 ? 3 : ci]
        var sz = ci == counts.length - 1 ? 2 : dot
        for (var j = 0; j < c[1]; j++, i++){
          var major = Math.floor(i / per), minor = i % per
          if (!mobile) ctx.fillRect(minor*pitch, fh - (major + 1)*pitch, sz, sz)
          else ctx.fillRect(major*pitch, minor*pitch, sz, sz)
        }
        marks.push({label: c[0], n: c[1], at: Math.floor((start + i - 1) / 2 / per) * pitch, end: Math.floor((i - 1) / per) * pitch})
      })
      field.select('.stp-field-title').text(comma(pool) + ' works in themed shows since ' + y0)
      marks[marks.length - 1].at = marks[marks.length - 1].end + (mobile ? 4 : 2)
      var space = mobile ? 46 : 12
      for (var m = marks.length - 2; m >= 0; m--) marks[m].at = Math.min(marks[m].at, marks[m + 1].at - space)
      var lab = field.select('.stp-field-labels').html('').appendMany('div', marks)
        .html(m => '<b>' + m.label + '</b> ' + comma(m.n))
      if (!mobile) lab.st({bottom: m => m.at})
      else lab.st({left: m => m.at})

      // famous paintings: a ring on one dot of their bin, joined to a label set in the bin-1 block; none = a note under the field
      var fam = ((data.famous || {})[y0] || {})[ev] || []
      var famSel = field.select('.stp-famous').html('')
      var inField = fam.filter(f => f.n).sort((a, b) => b.n - a.n)
      var rows1 = Math.ceil(counts[0][1] / per)                     // bin 1 fills the first rows (desktop) / columns (phone)
      var dot = j => { var major = Math.floor(j / per), minor = j % per
        return mobile ? [major*pitch + .75, minor*pitch + .75] : [minor*pitch + .75, fh - (major + 1)*pitch + .75] }
      var near = (bi, f) => {                                           // the dot of bin bi nearest a target spot
        var best = null
        for (var j = binStart[bi]; j < binStart[bi] + counts[bi][1]; j++){
          var p = dot(j), dd = f(p); if (!best || dd < best.dd) best = {p: p, dd: dd} }
        return best.p
      }
      ctx.strokeStyle = '#000'; ctx.fillStyle = '#000'; ctx.lineWidth = 1
      inField.forEach((f, k) => {
        var bi = Math.min(counts.length - 1, f.n - 1)
        var lab = famSel.append('div.stp-fam').text(f.t.replace(/^The /, '') + ' · ' + f.n)
        var lw = lab.node().offsetWidth, ly, p
        if (!mobile){
          ly = fh - rows1*pitch + 8 + 13*k                                  // top rows of the bin-1 block
          var rx = 2 + 4*k
          p = near(bi, q => Math.abs(q[0] - rx)*4 + Math.abs(q[1] - (bi ? 0 : ly + 6)))
          lab.st({left: p[0] + 4, top: ly})
          ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0], ly + 6); ctx.lineTo(p[0] + 3, ly + 6); ctx.stroke()
        } else {
          ly = 3 + 13*k
          var x1 = rows1*pitch - 3                                            // right edge of the bin-1 block
          p = near(bi, q => Math.abs(q[1] - (ly + 6))*4 + Math.abs(q[0] - (bi ? (binStart[bi] + counts[bi][1]/2)/per*pitch : x1 - lw - 8)))
          if (bi){ lab.st({left: x1 - lw - 4, top: ly}); ctx.beginPath(); ctx.moveTo(x1 - 3, p[1]); ctx.lineTo(p[0], p[1]); ctx.stroke() }
          else lab.st({left: p[0] + 5, top: ly})
        }
        ctx.fillRect(p[0] - 1.25, p[1] - 1.25, 2.5, 2.5)
        ctx.beginPath(); ctx.arc(p[0], p[1], 3.5, 0, 2*Math.PI); ctx.stroke()
      })
      fam.filter(f => !f.n).forEach((f, k) => famSel.append('div.stp-fam.stp-fam-out')
        .st({left: 0, top: fh + (mobile ? 20 : 8) + 13*k}).text(f.t.replace(/^The /, '') + ' · 0'))
      if (mobile && fam.some(f => !f.n)) wrap.st({height: L.fieldTop + 22 + fh + 40})
    }

    render()
    d3.select(window).on('resize.stp', () => render())
  })

  function showTip(d){
    var na = d.shows.filter(s => s.antonelli).length
    var html = (d.img ? '<img class="stp-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
      + '<div class="stp-tip-title">' + d.title + '</div>'
      + '<div class="stp-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + (d.dept ? ' · ' + d.dept : '') + '</div>'
      + '<div class="stp-tip-sub">' + d.shows.length + ' themed shows since ' + y0 + ', ' + na + ' with Antonelli credited</div>'
      + d.shows.map(s => '<div class="stp-tip-show' + (s.antonelli ? ' a' : '') + '">' + s.y + ' ' + s.title
        + (s.flag == 'citation' ? ' <span>(work-page label citation)</span>' : '') + '</div>').join('')
    tooltip.html(html).classed('tooltip-hidden', false).classed('stp-tip', true)
    tooltip.select('img').on('load', moveTip)
    moveTip()
  }
  function moveTip(){
    var e = d3.event
    if (!e || e.pageX == null) return
    var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true).classed('stp-tip', false) }
}
