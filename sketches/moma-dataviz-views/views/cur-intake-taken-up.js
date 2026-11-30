// cur-intake-taken-up: per curator, of the works that debuted at MoMA in their themed shows (or were
// acquired around then, proxy), share another curator showed within 10 years, share shown again only
// by them, and median years until another curator's show. Tick = rate for other curators' debuts in
// the same department and decade. Data: data/cur-intake-taken-up.json (data/build_cur-intake-taken-up.py).
window.views = window.views || {}
window.views['cur-intake-taken-up'] = function(sel){
  var AD = 'Architecture and Design', NAVY = '#1d3557'
  var ANCHOR = {'Paola Antonelli': 1, 'Antonelli without Open Ends': 1, 'Arthur Drexler': 1, 'Juliet Kinchin': 1,
    'John Szarkowski': 1, 'William S. Lieberman': 1, 'Alfred H. Barr, Jr.': 1, 'Ann Temkin': 1}
  var MIN_ACQ = 20
  var state = {mode: 'deb'}

  var root = sel.append('div').attr('class', 'cit')
  root.append('h3').text('Does anyone else show what a curator brings in?')
  var toggle = root.append('div.cit-toggle')
  var keyDiv = root.append('div.cit-key')
  var chart = root.append('div.cit-chart')
  root.append('div.cit-note').text('Debut: the work’s first MoMA showing was the curator’s show (themed shows, 1929–2014). Acquired: accessioned 2 yrs before to 1 yr after that show, since MoMA doesn’t record who acquired what. Tick: other curators’ debuts, same department and decade.')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  function isPA(d){ return d.name == 'Paola Antonelli' || d.name == 'Antonelli without Open Ends' }
  function col(d){ return isPA(d) ? NAVY : d.dept == AD ? '#555' : '#b3b3b3' }

  fetch('data/cur-intake-taken-up.json').then(r => r.json()).then(rows => {
    toggle.appendMany('button', ['deb', 'acq']).text(d => d == 'deb' ? 'every debut' : 'acquired for the show (proxy)')
      .on('click', d => { state.mode = d; lastWidth = 0; render() })
    keyDiv.appendMany('span', [['Antonelli', NAVY], ['other Arch. & Design', '#555'], ['other departments', '#999']])
      .st({color: d => d[1]}).text(d => d[0])

    var lastWidth = 0
    function render(){
      var width = Math.min(900, chart.node().getBoundingClientRect().width || 900)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      toggle.selectAll('button').classed('on', d => d == state.mode)
      var m = state.mode
      var ok = d => d[m].n >= (m == 'acq' ? MIN_ACQ : 1)
      var data = rows.slice().sort((a, b) => ok(a) - ok(b) || (ok(a) ? b[m].other - a[m].other : 0) || d3.ascending(a.name, b.name))
      data = data.filter(ok).concat(data.filter(d => !ok(d)))

      var mobile = width < 600
      var ROW = mobile ? 13 : 14, labelW = mobile ? 108 : 176, GAP = mobile ? 12 : 26
      var c = d3.conventions({
        sel: chart, totalWidth: width, height: data.length*ROW,
        margin: {top: mobile ? 40 : 40, right: mobile ? 8 : 14, bottom: 44, left: labelW}
      })
      var panels = [
        {key: 'other', label: mobile ? ['another curator', 'showed it'] : ['another curator showed it within 10 yrs'], max: .45, w: 1.25, fmt: pct, ticks: [0, .2, .4]},
        {key: 'self', label: mobile ? ['only they', 'showed it again'] : ['only they showed it again'], max: .5, w: .9, fmt: pct, ticks: [0, .25, .5]},
      ]
      if (!mobile) panels.push({key: 'gap', label: ['median years until another curator'], max: 10, w: .85, fmt: d => d, ticks: [0, 5, 10]})
      var tw = d3.sum(panels, p => p.w), avail = c.width - GAP*(panels.length - 1), off = 0
      panels.forEach(p => { p.pw = avail*p.w/tw; p.x0 = off; off += p.pw + GAP; p.x = d3.scaleLinear().domain([0, p.max]).range([0, p.pw]).clamp(true) })

      var adRows = data.filter(d => ok(d) && d.dept == AD && !isPA(d)), allRows = data.filter(d => ok(d) && !isPA(d))
      panels.forEach((p, i) => {
        var g = c.svg.append('g').translate([p.x0, 0]), x = p.x
        var val = d => p.key == 'gap' ? (d[m].n_other >= 5 ? d[m].gap : null) : d[m][p.key]
        g.append('rect').at({width: p.pw, height: c.height, fill: '#EAECED'})
        g.appendMany('path', p.ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff', strokeWidth: 1})
        g.appendMany('text.cit-tick', p.ticks)
          .at({x: x, y: c.height + 14, textAnchor: (d, j) => j == 0 ? 'start' : j == p.ticks.length - 1 ? 'end' : 'middle'})
          .text(p.fmt)
        g.appendMany('text.cit-panel', p.label).at({x: 0, y: (d, j) => -10 - (p.label.length - 1 - j)*13}).text(d => d)

        // medians: all other curators, and other A&D curators
        ;[[allRows, 'all', 28], [adRows, 'A&D', 40]].forEach(([rs, lab, dy]) => {
          var vs = rs.map(val).filter(v => v != null)
          if (vs.length < 3) return
          var med = d3.median(vs)
          g.append('path').at({d: 'M' + x(med) + ',0V' + (c.height + dy - 9), stroke: lab == 'A&D' ? '#555' : '#999', strokeWidth: 1, strokeDasharray: '3 3'})
          if (!mobile || i == 0) g.append('text.cit-med').at({x: x(med) + 3, y: c.height + dy, fill: lab == 'A&D' ? '#555' : '#888'})
            .text((mobile ? '' : 'median ') + lab + ' ' + p.fmt(p.key == 'gap' ? Math.round(med*10)/10 : med))
        })

        var row = g.appendMany('g', data).translate((d, j) => [0, j*ROW + ROW/2])
        row.filter(d => ok(d) && val(d) != null).append('path')
          .at({d: d => 'M0,0H' + x(val(d)), stroke: col, strokeWidth: 1, opacity: d => isPA(d) ? .6 : .35})
        if (p.key == 'other' && m == 'deb') row.filter(d => d.exp != null).append('path')
          .at({d: d => 'M' + x(d.exp) + ',-4v8', stroke: '#000', strokeWidth: 1, opacity: .45})
        row.filter(d => ok(d) && val(d) != null).append('circle').at({
          cx: d => x(val(d)), r: d => isPA(d) ? 4 : 3,
          fill: d => d.name == 'Antonelli without Open Ends' ? '#fff' : col(d),
          stroke: d => isPA(d) ? NAVY : '#fff', strokeWidth: d => isPA(d) ? 1.5 : .6
        })
        if (i == 0) row.filter(d => !ok(d)).append('text.cit-na').at({x: 3, dy: '.33em'}).text('fewer than ' + MIN_ACQ + ' acquired')
      })

      var label = c.svg.appendMany('text.cit-label', data)
        .at({x: -8, y: (d, j) => j*ROW + ROW/2, dy: '.33em', textAnchor: 'end'})
        .classed('a', d => ANCHOR[d.name]).st({fill: d => !ok(d) ? '#bbb' : isPA(d) ? NAVY : d.dept == AD ? '#333' : '#888'})
        .text(d => d.name.replace(', Jr.', '').replace('Antonelli without', mobile ? '– w/o' : 'Antonelli w/o'))
      var maxW = labelW - 12
      label.each(function(){
        var str = this.textContent
        while (this.getComputedTextLength() > maxW && str.length > 4){
          str = str.slice(0, -1).trim()
          this.textContent = str + '…'
        }
      })

      c.svg.appendMany('rect.cit-hit', data)
        .at({x: -labelW, y: (d, j) => j*ROW, width: labelW + c.width, height: ROW})
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
    }

    render()
    d3.select(window).on('resize.cit', render)
  })

  function pct(v){ return Math.round(v*100) + '%' }
  function showTip(d){
    var s = d[state.mode], o = d.deb
    var html = '<b>' + d.name + '</b>'
      + '<div class="cit-tip-sub">' + (d.dept || 'no department') + ' · ' + d.shows + ' themed shows · debuts ' + d.years.join('–') + '</div>'
      + '<div>' + o.n + ' debuts through 2014, ' + d.acq.n + ' acquired around the show</div>'
      + (s.n ? '<div>' + (state.mode == 'acq' ? 'acquired' : 'debuts') + ': ' + s.n_other + ' of ' + s.n + ' (' + pct(s.other) + ') shown by another curator within 10 yrs'
        + (state.mode == 'deb' && d.exp != null ? ', ' + pct(d.exp) + ' for peers' : '') + '; '
        + s.n_self + ' (' + pct(s.self) + ') only by ' + (isPA(d) ? 'her' : 'them') + '</div>' : '')
      + (s.gap != null ? '<div>median ' + s.gap + ' yrs until another curator showed one</div>' : '')
      + (d.by.length ? '<div class="cit-tip-sub">other curators who showed their debuts: ' + d.by.map(e => e[0] + ' ' + e[1]).join(', ') + '</div>' : '')
      + '<div class="cit-tip-sub">any time since: ' + pct(d.ever.other) + ' of ' + d.ever.n + ' debuts shown by another curator'
      + (d.lead.n && d.lead.n != o.n ? ' · lead-curator shows only: ' + pct(d.lead.other) + ' of ' + d.lead.n : '') + '</div>'
      + '<div class="cit-tip-sub">biggest debut shows: ' + d.top.map(t => t[1] + ' ' + t[0] + ' (' + t[2] + ')').join(', ') + '</div>'
    tooltip.html(html).classed('tooltip-hidden', false)
    moveTip()
  }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
  function hideTip(){ tooltip.classed('tooltip-hidden', true) }
}
