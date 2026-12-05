// style-betterlife: after Moritz Stefaner's OECD Better Life Index (with Raureif, 2011): one flower per country, a petal
// per topic, petal length = the country's score on it, the flower raised on a stem as high as its overall index, flowers
// ranked left to right. Here a flower per set of works: the field's prize works, the field's works not by or for a newsroom,
// what MoMA showed 2008–26, what it owns, and Full Disclosure (2026). 15 petals = M_topics' subject groups, length = the
// set's share in that group (one scale for every flower; an empty group leaves a dotted ghost petal). Stem height = the
// set's share coded critique (critique or expose: a named actor or system did harm). Flowers ranked by stem height.
// Hover: nearest flower by column; over a flower, its nearest petal by angle. Shift freezes; tap locks.
// Data: data/p-subject-stance.json (data/build_p-subject-stance.py, story/M_topics.json).
window.views = window.views || {}
window.views['style-betterlife'] = function(sel){
  var root = sel.append('div.sbl')
  root.append('h3').html('after Moritz Stefaner, <i>OECD Better Life Index</i> (2011)')
  var legend = root.append('div.sbl-leg')
  var wrap = root.append('div.sbl-wrap').attr('data-sweep', 1)
  root.append('div.sbl-src').text('Source: 1,371 prize-list works and MoMA’s data-vis sets, each hand-coded for one subject group and one stance (explain, critique, aesthetic, personal).')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var pct = v => Math.round(v*100) + '%', comma = d3.format(',')
  var STANCE = ['explain', 'critique', 'aesthetic', 'personal']

  fetch('data/p-subject-stance.json?v=1796390000').then(r => r.json()).then(data => {
    var G = data.groups
    var COL = ['#5aa469', '#e05a47', '#e39b3c', '#c9a43a', '#9c6ade', '#e0619b', '#3f9fd8', '#2bb3a3', '#4f6bd8', '#8bc34a', '#7a8b99', '#26c6da', '#b5524f', '#f2c14e', '#c4c4c4']
    var sets = [
      ['prize', 'field: prize works', data.base.prize, false],
      ['nonnews', 'field: not by or for newsrooms', data.base.nonnews, false],
      ['shown', 'MoMA showed, 2008–26', data.sets.shown, true],
      ['owned', 'MoMA owns', data.sets.owned, true],
      ['fd', 'Full Disclosure, 2026', data.sets.fd, true]
    ].map(s => ({k: s[0], label: s[1], d: s[2], moma: s[3], n: s[2].n, crit: s[2].stances[1]/s[2].n}))
      .sort((a, b) => a.crit - b.crit)
    sets.forEach(s => s.petals = G.map((name, i) => ({s: s, i: i, name: name, k: s.d.groups[i], share: s.d.groups[i]/s.n, ci: s.d.gci && s.d.gci[i]})))
    var maxShare = d3.max(sets, s => d3.max(s.petals, p => p.share))

    legend.html(G.map((g, i) => '<span><i style="background:' + COL[i] + '"></i>' + esc(g) + '</span>').join('')
      + '<span class="k"><i class="ghost"></i>none in the set</span>')

    var g, lastW = 0, flowers
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600
      g = {phone: phone, W: W, ML: phone ? 30 : 40}
      g.cw = (W - g.ML)/sets.length
      g.R = Math.min(phone ? 31 : 74, g.cw/2 - 3)
      g.len = d3.scaleLinear().domain([0, maxShare]).range([0, g.R])
      g.base = g.R + 14 + (phone ? 150 : 230)
      g.y = d3.scaleLinear().domain([0, .3]).range([g.base, g.base - (phone ? 150 : 230)])
      g.H = g.base + (phone ? 52 : 40)
      wrap.html('')
      var svg = wrap.append('svg').at({width: W, height: g.H})
      svg.appendMany('line.sbl-grid', d3.range(0, .31, .05)).at({x1: g.ML, x2: W, y1: d => g.y(d), y2: d => g.y(d)})
      svg.appendMany('text.sbl-ax', d3.range(0, .31, .1)).at({x: g.ML - 5, y: d => g.y(d) + 3, textAnchor: 'end'}).text(d => pct(d))
      svg.append('text.sbl-axt').at({x: g.ML - 5, y: g.y(.3) - 10, textAnchor: 'start'}).text('stem: share critique')
      svg.append('line.sbl-baseline').at({x1: g.ML, x2: W, y1: g.base, y2: g.base})

      var wMax = g.R*Math.sin(Math.PI/G.length)*1.3
      var petal = L => { var w = Math.min(wMax, L*.34); return L < .5 ? '' : 'M0,0C' + w + ',' + (-L*.3) + ' ' + w*.9 + ',' + (-L*.8) + ' 0,' + (-L) + 'C' + (-w*.9) + ',' + (-L*.8) + ' ' + (-w) + ',' + (-L*.3) + ' 0,0Z' }
      flowers = svg.appendMany('g.sbl-fl', sets).classed('m', s => s.moma)
        .at({transform: (s, i) => 'translate(' + (s.cx = g.ML + g.cw*(i + .5)) + ',0)'})
      sets.forEach(s => s.cy = g.y(s.crit))
      flowers.append('line.sbl-stem').at({x1: 0, x2: 0, y1: g.base, y2: s => s.cy})
      flowers.append('path.sbl-leaf').at({d: s => 'M0,' + ((g.base + s.cy)/2 + 6) + 'q' + (phone ? 7 : 12) + ',-' + (phone ? 6 : 10) + ' ' + (phone ? 13 : 22) + ',-' + (phone ? 5 : 8) + 'q-' + (phone ? 6 : 10) + ',' + (phone ? 7 : 12) + ' -' + (phone ? 13 : 22) + ',' + (phone ? 5 : 8) + 'Z'})
        .filter(s => g.base - s.cy < 50).remove()
      var head = flowers.append('g').at({transform: s => 'translate(0,' + s.cy + ')'})
      head.appendMany('path.sbl-ghost', s => s.petals.filter(p => !p.k))
        .at({d: p => petal(g.R*.45), transform: p => 'rotate(' + p.i*360/G.length + ')'})
      head.appendMany('path.sbl-petal', s => s.petals.filter(p => p.k))
        .at({d: p => petal(g.len(p.share)), fill: p => COL[p.i], transform: p => 'rotate(' + p.i*360/G.length + ')'})
      head.append('circle.sbl-core').at({r: phone ? 2.5 : 3.5})
      var lab = flowers.append('text.sbl-lab').at({y: g.base + 14, textAnchor: 'middle'})
      var PH = {prize: ['field', 'prize works'], nonnews: ['field, not', 'newsrooms'], shown: ['MoMA', 'showed'], owned: ['MoMA', 'owns'], fd: ['Full', 'Disclosure']}
      if (phone){
        lab.append('tspan').at({x: 0}).classed('b', true).text(s => PH[s.k][0])
        lab.append('tspan').at({x: 0, dy: 11}).classed('b', true).text(s => PH[s.k][1])
        lab.append('tspan').at({x: 0, dy: 11}).text(s => pct(s.crit) + ' · ' + comma(s.n))
      } else {
        lab.append('tspan').text(s => s.label).at({x: 0}).classed('b', true)
        lab.append('tspan').at({x: 0, dy: 12}).text(s => pct(s.crit) + ' critique · ' + comma(s.n) + ' works')
      }
      g.hl = svg.append('circle.sbl-hl').st({display: 'none'})

      svg.append('rect.sbl-hit').at({x: 0, y: 0, width: W, height: g.H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
    }

    function pick(m){
      var s = sets[Math.max(0, Math.min(sets.length - 1, Math.floor((m[0] - g.ML)/g.cw)))]
      var dx = m[0] - s.cx, dy = m[1] - s.cy, r = Math.sqrt(dx*dx + dy*dy)
      if (r > g.R + 8) return showTip(s, null)
      var a = (Math.atan2(dx, -dy)*180/Math.PI + 360) % 360
      showTip(s, s.petals[Math.round(a/(360/G.length)) % G.length])
    }
    function showTip(s, p){
      flowers.classed('lit', f => f == s)
      flowers.selectAll('.sbl-petal').classed('dim', q => p && q != p)
      flowers.selectAll('.sbl-ghost').classed('on', q => q == p)
      var html = '<div class="sbl-t">' + esc(s.label) + '</div><div class="sbl-s">' + comma(s.n) + ' works</div>'
      if (p){
        var ref = sets.find(x => x.k == 'prize').petals[p.i]
        html += '<div class="sbl-v" style="border-left-color:' + COL[p.i] + '"><b>' + esc(p.name) + '</b>: ' + pct(p.share) + ' (' + p.k + ' of ' + comma(s.n) + ')'
          + (p.ci ? ' · 95% ' + pct(p.ci[0]) + '–' + pct(p.ci[1]) : '') + (s.k != 'prize' ? '<br>field prize works: ' + pct(ref.share) : '') + '</div>'
        var ws = (s.d.works || []).filter(w => w.group == p.i)
        if (ws.length) html += '<div class="sbl-w">' + ws.slice(0, 8).map(w => esc(w.t) + ' <span>' + w.y + '</span>').join('<br>') + (ws.length > 8 ? '<br>…' : '') + '</div>'
      } else {
        html += '<div class="sbl-v crit">' + STANCE.map((st, i) => st + ' ' + pct(s.d.stances[i]/s.n)).join(' · ') + '</div>'
        var none = s.petals.filter(q => !q.k).map(q => q.name)
        if (none.length) html += '<div class="sbl-w">none: ' + none.map(esc).join(', ') + '</div>'
      }
      tip.html(html).classed('tooltip-hidden', false).classed('sbl-tip', true)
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
      if (d3.event.shiftKey && tip.classed('sbl-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      if (flowers){ flowers.classed('lit', false); flowers.selectAll('.sbl-petal').classed('dim', false); flowers.selectAll('.sbl-ghost').classed('on', false) }
      tip.classed('tooltip-hidden', true).classed('sbl-tip', false)
    }

    render()
    d3.select(window).on('resize.sbl', render)
      .on('keyup.sbl', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('sbl-tip')) hide() })
    d3.select('body').on('click.sbl', () => { if (tip.classed('sbl-tip')) hide() })
  })
}
