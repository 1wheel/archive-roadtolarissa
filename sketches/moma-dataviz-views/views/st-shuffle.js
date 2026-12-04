// st-shuffle: MoMA's 15 data-vis shows as two playlists. 'repeat' = the data-vis works each show really hung,
// 'shuffle' = a random draw of the same number from the data-vis works MoMA owned that year (or + maps & chip plots,
// or, hypothetically, + every prize-list work listed before that year).
// A square is one work; its color is which play this is for that work (1st white ... 4th+ navy).
// Meters: MoMA (navy) vs 1,000 shuffles (gray); ringed dot = the shuffle shown above.
// Data: data/st-shuffle.json from data/build_st-shuffle.py.
window.views = window.views || {}
window.views['st-shuffle'] = function(sel){
  var NAVY = '#1d3557'
  var PLAY = ['#fff', '#b9c6d6', '#6f86a3', NAVY]
  var root = sel.append('div.stshuf')
  root.append('h3').text('MoMA’s data-vis shows: actual picks vs. random picks')
  var tog = root.append('div.stshuf-toggle')
  var legend = root.append('div.stshuf-legend')
  var lists = root.append('div.stshuf-lists')
  var meters = root.append('div.stshuf-meters')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = {pool: 'dv', run: 0}
  var pools = [{key: 'dv', label: 'data vis owned at the time', short: 'data vis owned'},
    {key: 'all', label: '+ maps & chip plots owned at the time', short: '+ maps & chips'},
    {key: 'field', label: '+ prize-list works (hypothetical)', short: '+ prize lists (hypothetical)'}]

  fetch('data/st-shuffle.json?v=1796370000').then(r => r.json()).then(data => {
    var shows = data.shows
    var short = t => t.split(/[:]/)[0].replace(/^Design and the /, '').replace(/ Design over Time$/, '').trim()

    // tag each pick with its play number within these 15 shows
    function plays(run){
      var seen = {}
      return run.map(picks => picks.map(u => ({u: u, n: seen[u] = (seen[u] || 0) + 1}))
        .sort((a, b) => b.n - a.n || d3.ascending(a.u, b.u)))
    }
    function stats(run){
      var seen = {}, late = 0, n = 0
      run.forEach(p => p.forEach(u => { seen[u] = (seen[u] || 0) + 1; n++; if (seen[u] >= 3) late++ }))
      return {distinct: Object.keys(seen).length, late: late/n, n: n}
    }
    var real = shows.map(s => s.real)

    var narrow = window.innerWidth < 600
    tog.appendMany('button', pools).text(d => narrow ? d.short : d.label).on('click', d => { state.pool = d.key; update(true) })
    tog.append('button.stshuf-again').text('shuffle again').on('click', () => { state.run = (state.run + 1) % 20; update(true) })

    legend.appendMany('span', ['1st', '2nd', '3rd', '4th+']).html((d, i) =>
      '<i style="background:' + PLAY[i] + '"></i>' + d + (i == 3 ? ' play' : ''))
    var fwKey = legend.append('span.stshuf-fwkey').html('<i class="fw"></i>prize-list work, not in MoMA’s collection')

    var cols = lists.appendMany('div.stshuf-col', ['repeat', 'shuffle'])
    var head = cols.append('div.stshuf-head')
    head.append('span.stshuf-icon').text(d => d == 'repeat' ? '↻' : '⇄')
    head.append('span').text(d => d == 'repeat' ? 'repeat · MoMA' : 'shuffle')
    var rows = cols.appendMany('div.stshuf-row', (d, ci) => shows.map((s, i) => ({s: s, i: i, col: d})))
    rows.append('span.stshuf-y').text(d => d.s.y)
    rows.append('span.stshuf-t').text(d => short(d.s.title)).attr('title', d => d.s.title)
    rows.append('span.stshuf-sq')
    var foot = cols.append('div.stshuf-foot')

    function update(animate){
      tog.selectAll('button').classed('on', d => d && d.key == state.pool)
      fwKey.st({display: state.pool == 'field' ? null : 'none'})
      var ex = data.examples[state.pool][state.run]
      var runs = {repeat: plays(real), shuffle: plays(ex)}
      rows.each(function(r){
        var picks = runs[r.col][r.i]
        var sq = d3.select(this).select('.stshuf-sq').selectAll('i').data(picks)
        sq.exit().remove()
        var all = sq.enter().append('i').st({background: '#fff'}).merge(sq)
        all.classed('dark', d => d.n >= 3).classed('fw', d => data.units[d.u].tier == 'field')
        if (animate && r.col == 'shuffle'){
          all.transition().duration(140).delay((d, j) => r.i*45 + j*6).st({transform: 'scaleY(0)'})
            .transition().duration(0).st({background: d => PLAY[Math.min(d.n, 4) - 1]})
            .transition().duration(180).st({transform: 'scaleY(1)'})
        } else {
          all.interrupt().st({transform: 'scaleY(1)', background: d => PLAY[Math.min(d.n, 4) - 1]})
        }
      })
      foot.html(d => {
        var s = stats(d == 'repeat' ? real : ex)
        return s.n + ' slots · <b>' + s.distinct + '</b> works · <b>' + d3.format('.0%')(s.late) + '</b> 3rd+ plays'
      })
      drawMeters()
      pick(null)
    }

    // hover: the lists box is one overlay; the nearest square in the column under the pointer gets the tooltip, so gaps
    // between squares never drop it; the tooltip is rebuilt only when the pick changes and hides only on leaving the lists
    var picked = null
    function nearest(){
      var e = d3.event, best = null, bd = Infinity
      cols.each(function(){
        var r = this.getBoundingClientRect()
        if (e.clientX < r.left - 12 || e.clientX > r.right + 12) return
        d3.select(this).selectAll('.stshuf-sq i').each(function(){
          var q = this.getBoundingClientRect(), dx = e.clientX - (q.left + q.right)/2, dy = e.clientY - (q.top + q.bottom)/2
          var dd = dx*dx + dy*dy*4
          if (dd < bd){ bd = dd; best = this }
        })
      })
      return best
    }
    function pick(el){
      if (picked) d3.select(picked).classed('stshuf-pick', false)
      picked = el
      if (!el) return hideTip()
      d3.select(el).classed('stshuf-pick', true)
      tip(d3.select(el).datum())
    }
    lists.on('mousemove', () => {
      var el = nearest()
      if (el && el !== picked) pick(el)
      else if (picked) moveTip()
    })
    .on('mouseleave', () => pick(null))
    .on('click', () => {
      d3.event.stopPropagation()   // other views hide the shared tooltip on any body click
      var el = nearest()           // phones: a tap selects the nearest square
      if (el) pick(el)
    })

    var lastWidth = 0
    function drawMeters(force){
      var width = Math.min(1000, meters.node().getBoundingClientRect().width || 1000)
      lastWidth = width
      meters.html('')
      var mobile = width < 600
      var sim = data.sims[state.pool]
      var cur = stats(data.examples[state.pool][state.run])
      var defs = [
        {key: 'distinct', label: 'distinct works across the 15 shows', real: data.real.distinct, vals: sim.distinct,
          dom: [20, 76], fmt: d => d, cur: cur.distinct},
        {key: 'late_share', label: 'share of slots that are a 3rd-or-later play', real: data.real.late_share, vals: sim.late_share,
          dom: [0, .5], fmt: d3.format('.0%'), cur: cur.late},
      ]
      defs.forEach(m => {
        var wrap = meters.append('div.stshuf-meter')
        wrap.append('div.stshuf-mlabel').text(m.label)
        var c = d3.conventions({sel: wrap.append('div'), totalWidth: width, height: 54, margin: {top: 6, right: 18, bottom: 22, left: 14}})
        c.svg.classed('stshuf-svg', true)
        var x = d3.scaleLinear().domain(m.dom).range([0, c.width])
        c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
        var ticks = x.ticks(mobile ? 5 : 8)
        c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
        c.svg.appendMany('text.stshuf-tick', ticks).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(m.fmt)
        // jitter is seeded so the strip doesn't jump between redraws
        var seed = 7, rnd = () => (seed = (seed*16807) % 2147483647)/2147483647
        var jx = m.key == 'distinct' ? 1 : 0
        c.svg.appendMany('circle', m.vals).at({
          cx: d => x(d) + (rnd() - .5)*(jx ? Math.min(14, c.width/(m.dom[1] - m.dom[0])*.7) : 3),
          cy: () => 6 + rnd()*(c.height - 12), r: 1.6, fill: '#8d96a0', fillOpacity: .45})
        c.svg.append('circle').at({cx: x(m.cur), cy: c.height/2, r: 6, fill: 'none', stroke: '#000', strokeWidth: 1.5})
        c.svg.append('circle').at({cx: x(m.real), cy: c.height/2, r: 5.5, fill: NAVY, stroke: '#EAECED', strokeWidth: 1.5})
        var flip = x(m.real) > c.width - 70
        c.svg.append('text.stshuf-real').at({x: x(m.real) + (flip ? -10 : 10), y: c.height/2 - 9, textAnchor: flip ? 'end' : 'start'})
          .text('MoMA ' + m.fmt(m.real))
        var beyond = m.key == 'distinct' ? d3.mean(m.vals, v => v <= m.real) : d3.mean(m.vals, v => v >= m.real)
        wrap.append('div.stshuf-mnote').html('<i class="g"></i>1,000 shuffles · <i class="o"></i>this shuffle · '
          + (beyond ? d3.format('.0%')(beyond) + ' of shuffles ' : 'no shuffle ') + (m.key == 'distinct' ? 'used ' + m.real + ' works or fewer' : 'at ' + m.fmt(m.real) + ' or more'))
      })
    }
    update(false)
    d3.select(window).on('resize.stshuf', () => {
      var w = Math.min(1000, meters.node().getBoundingClientRect().width || 1000)
      if (w != lastWidth) drawMeters()
    })

    function tip(d){
      var w = data.units[d.u]
      tooltip.html((w.img ? '<img class="stshuf-tip-img" src="' + esc(w.img) + '" referrerpolicy="no-referrer" alt="" onerror="this.remove()">' : '') + '<b>' + esc(w.t) + '</b><div>' + esc(w.a) + '</div><div class="stshuf-tip-sub">'
        + (w.tier == 'field' ? esc(w.list) + ' · not in MoMA’s collection'
          : 'acquired ' + w.acq + (w.tier != 'dv' ? ' · ' + (w.tier == 'map' ? 'map' : 'chip plot') : ''))
        + ' · play ' + d.n + '</div>')
        .classed('tooltip-hidden', false)
      moveTip()
    }
    function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  })

  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
