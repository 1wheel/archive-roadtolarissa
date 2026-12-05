// style-pudding: after Matt Daniels, The Largest Vocabulary in Hip Hop (The Pudding, 2014): one round head per rapper,
// placed on a ruler of unique words, named underneath, big pale numbers on the ruler. Here each head is a prize list or a
// MoMA set (data/p-newsroom-share.json rows, hidden rows skipped), placed at the share of its works made by or for a
// newsroom; the face is its most-listed work's thumbnail (hotlinked; initials if it fails). Field lists stand above the
// ruler, MoMA's sets hang below it; a thin stem runs to the exact share, the whisker is its 95% interval.
// Phones turn the ruler upright, heads to its right. Hover: nearest head anywhere in the chart; Shift freezes; tap locks.
// Data: data/p-newsroom-share.json (data/build_p-newsroom-share.py).
window.views = window.views || {}
window.views['style-pudding'] = function(sel){
  var root = sel.append('div.spu')
  root.append('h3').html('after Matt Daniels, <i>The Largest Vocabulary in Hip Hop</i> (2014)')
  var legend = root.append('div.spu-leg')
  var wrap = root.append('div.spu-wrap').attr('data-sweep', 1)
  root.append('div.spu-src').text('Source: works on 11 prize lists and best-of picks, and MoMA’s data-vis holdings and showings, each coded by or for a newsroom (staff, a newsroom’s studio, or made for its publication) or not.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var pct = v => Math.round(v*100) + '%', comma = d3.format(',')

  fetch('data/p-newsroom-share.json?v=1796390000').then(r => r.json()).then(data => {
    var rows = data.rows.filter(r => !r.hidden)
    var used = new Set()   // a face per head: the most-listed thumbnail no other head already wears
    rows.slice().sort((a, b) => a.n - b.n).forEach(r => {
      r.face = (r.thumbs || []).find(t => t.img && !used.has(t.img)) || (r.thumbs || []).find(t => t.img)
      if (r.face) used.add(r.face.img)
    })
    rows.forEach(r => {
      r.moma = r.block == 'moma'
      r.ini = r.label.replace(/[^A-Za-z0-9 ]/g, '').split(' ').filter(w => w).slice(0, 2).map(w => w[0]).join('').toUpperCase()
    })
    legend.html([
      ['<i class="spu-k"></i>', 'prize lists and picks'], ['<i class="spu-k m"></i>', 'MoMA'],
      ['<i class="spu-k ci"></i>', '95% interval']
    ].map(d => '<span>' + d[0] + d[1] + '</span>').join(''))

    var g, lastW = 0, heads
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var tall = W < 600
      g = {tall: tall, W: W, r: tall ? 15 : 21}
      var r = g.r, LH = tall ? 11 : 12
      var ord = rows.slice().sort((a, b) => b.n - a.n)
      if (!tall){
        // wide: ruler across the middle; heads dodge up (field) or down (MoMA) to the first level their name fits
        g.x = d3.scaleLinear().domain([0, 1]).range([30, W - 30])
        var lv = 2*r + 2*LH + 10, levels = {field: [], moma: []}
        ord.forEach(d => {
          d.px = g.x(d.share)
          var hw = Math.max(r, d.label.length*3.1) + 4, L = levels[d.moma ? 'moma' : 'field'], i = 0
          while (L[i] && L[i].some(b => d.px - hw < b[1] && d.px + hw > b[0])) i++
          ;(L[i] = L[i] || []).push([d.px - hw, d.px + hw]); d.lev = i
        })
        var nF = levels.field.length, nM = levels.moma.length
        g.axY = 18 + nF*lv + 34
        g.H = g.axY + 30 + nM*lv + 8
        rows.forEach(d => d.py = d.moma ? g.axY + 34 + d.lev*lv : g.axY - 22 - d.lev*lv - 2*r - 2*LH)
      } else {
        // phone: the ruler stands up on the left, 0% at top; MoMA's heads in the first column, the field's in the second,
        // each slid down just enough to clear the head above; a slanted stem runs back to the exact share
        g.y = d3.scaleLinear().domain([0, 1]).range([20, 20 + 760])
        var cw = 2*r + 112
        ;[true, false].forEach((m, i) => {
          var last = -1e9
          ord.filter(d => d.moma == m).sort((a, b) => a.share - b.share).forEach(d => {
            d.py = Math.max(g.y(d.share), last + 2*r + 8); last = d.py
            d.px = 66 + r + i*cw
          })
        })
        g.H = 20 + 760 + 24
      }

      wrap.html('').st({height: g.H + 'px'})
      var svg = wrap.append('svg').at({width: W, height: g.H})
      if (!tall){
        svg.appendMany('text.spu-big', d3.range(0, 1.01, .1)).at({x: d => g.x(d), y: g.axY + 9, textAnchor: 'middle'}).text(d => pct(d))
        svg.appendMany('line.spu-tick', d3.range(0, 1.01, .05)).at({x1: d => g.x(d), x2: d => g.x(d), y1: g.axY - 16, y2: g.axY - 12})
        svg.append('line.spu-ax').at({x1: g.x(0), x2: g.x(1), y1: g.axY - 14, y2: g.axY - 14})
        svg.append('line.spu-ax').at({x1: g.x(0), x2: g.x(1), y1: g.axY + 18, y2: g.axY + 18})
        svg.append('text.spu-cap').at({x: g.x(0), y: 12}).text('share of works by or for a newsroom · ↑ prize lists and picks · ↓ MoMA')
        svg.appendMany('line.spu-stem', rows).at({x1: d => d.px, x2: d => d.px, y1: d => d.moma ? g.axY + 18 : g.axY - 14,
          y2: d => d.moma ? d.py : d.py + 2*r + 2*LH + 1})
        svg.appendMany('line.spu-ci', rows).at({x1: d => g.x(d.ci[0]), x2: d => g.x(d.ci[1]), y1: d => d.moma ? g.axY + 18 : g.axY - 14, y2: d => d.moma ? g.axY + 18 : g.axY - 14})
          .classed('m', d => d.moma)
      } else {
        svg.appendMany('text.spu-big', d3.range(0, 1.01, .1)).at({x: 46, y: d => g.y(d) + 7, textAnchor: 'end'}).text(d => pct(d))
        svg.append('line.spu-ax').at({x1: 52, x2: 52, y1: g.y(0), y2: g.y(1)})
        svg.appendMany('line.spu-ci', rows).at({x1: 52, x2: 52, y1: d => g.y(d.ci[0]), y2: d => g.y(d.ci[1])}).classed('m', d => d.moma)
        svg.appendMany('line.spu-stem', rows).at({x1: 52, x2: d => d.px - r, y1: d => g.y(d.share), y2: d => d.py})
      }
      heads = wrap.appendMany('div.spu-head', rows).classed('m', d => d.moma)
        .st({left: d => d.px - r + 'px', top: d => (tall ? d.py - r : d.py) + 'px'})
      var face = heads.append('div.spu-face').st({width: 2*r + 'px', height: 2*r + 'px'})
      face.append('span.spu-ini').text(d => d.ini)
      face.filter(d => d.face).append('img').at({src: d => d.face.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: '', draggable: 'false'})
        .on('error', function(){ d3.select(this).remove() })
      var lab = heads.append('div.spu-lab')
      lab.append('b').text(d => d.label)
      lab.append('span').text(d => pct(d.share) + ' of ' + comma(d.n))
      if (!tall) lab.st({width: '160px', left: r - 80 + 'px', top: 2*r + 1 + 'px'})
      else lab.st({left: 2*r + 6 + 'px', top: r - 12 + 'px'})

      wrap.on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
    }

    function pick(m){
      var best = null, bd = Infinity
      rows.forEach(d => {
        var cx = d.px, cy = g.tall ? d.py : d.py + g.r, dd = (cx - m[0])*(cx - m[0]) + (cy - m[1])*(cy - m[1])
        if (dd < bd){ bd = dd; best = d }
      })
      showTip(best)
    }
    function showTip(d){
      heads.classed('lit', h => h == d)
      var html = '<div class="spu-t">' + esc(d.title || d.label) + '</div><div class="spu-s">' + esc(d.desc || '') + (d.years ? ' · ' + d.years[0] + '–' + d.years[1] : '') + '</div>'
        + '<div class="spu-v' + (d.moma ? ' m' : '') + '"><b>' + pct(d.share) + '</b> by or for a newsroom · ' + comma(d.k) + ' of ' + comma(d.n) + ' works · 95% interval ' + pct(d.ci[0]) + '–' + pct(d.ci[1]) + '</div>'
        + '<div class="spu-th">' + (d.face ? '<div class="spu-f">face: ' + esc(d.face.t) + '</div>' : '') + (d.thumbs || []).slice(0, 5).map(t => (t.news ? '■ ' : '□ ') + esc(t.t) + ' <span>' + esc((t.m || '').split(/[,;]/)[0]) + ', ' + t.y + '</span>').join('<br>') + '</div>'
      tip.html(html).classed('tooltip-hidden', false).classed('spu-tip', true)
      var e = d3.event
      if (!e || e.pageX == null) return
      tip.st({left: 0})
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX)), top: top})
    }
    function move(){
      inside = true
      if (d3.event.shiftKey && tip.classed('spu-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      if (heads) heads.classed('lit', false)
      tip.classed('tooltip-hidden', true).classed('spu-tip', false)
    }

    render()
    d3.select(window).on('resize.spu', render)
      .on('keyup.spu', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('spu-tip')) hide() })
    d3.select('body').on('click.spu', () => { if (tip.classed('spu-tip')) hide() })
  })
}
