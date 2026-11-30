// concentration: how lopsided MoMA show appearances are. Left: Lorenz curves per kind (works sorted most
// shown first vs cumulative share of appearances). Right: Gini per kind with the range for 21 random works
// of that kind (rarefied, so small pools compare fairly) and the Gini if the same appearances were dealt
// out at random over the same works. Below: per curator, share of 300 random appearances in their shows
// that go to the top 10% of works. Data: data/concentration.json from data/build_concentration.py.
window.views = window.views || {}
window.views['concentration'] = function(sel){
  var NAVY = '#1d3557'
  var root = sel.append('div').attr('class', 'conc')
  root.append('h3').text('How lopsided are MoMA’s re-showings?')
  var controls = root.append('div.conc-controls')
  var top = root.append('div.conc-top')
  var lz = top.append('div.conc-lorenz'), dots = top.append('div.conc-dots')
  root.append('div.conc-note')
  var cur = root.append('div.conc-cur')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var pct = d3.format('.0%'), f2 = d3.format('.2f'), fmt = d3.format(',')
  var state = {era: 'all', hover: null}

  var tg = controls.append('div.conc-toggle')
  tg.appendMany('button', [['all', 'All years'], ['2008', 'Since 2008']]).text(d => d[1])
    .classed('on', d => d[0] == state.era)
    .on('click', d => { state.era = d[0]; tg.selectAll('button').classed('on', e => e[0] == state.era); lastWidth = 0; render() })

  var data, lastWidth = 0
  fetch('data/concentration.json').then(r => r.json()).then(d => {
    data = d
    render()
    d3.select(window).on('resize.conc', render)
  })

  function render(){
    var width = Math.min(1000, root.node().getBoundingClientRect().width || 1000)
    if (width == lastWidth) return
    lastWidth = width
    var mobile = width < 640
    var E = data.eras[state.era], kinds = E.kinds.slice().sort((a, b) => b.gini - a.gini)
    root.select('.conc-note').html('Shows ' + (state.era == 'all' ? '1929–2026' : '2008–2026') + ', collection works only, gallery rehangs excluded. '
      + '<span class="dot">●</span> actual  <span class="bar">▬</span> 90% of random ' + E.rar_n + '-work pools of that kind  <span class="tick">|</span> same appearances dealt out at random')

    // ---------- Lorenz ----------
    lz.html('')
    var lw = mobile ? width : Math.min(400, width*.42)
    var c = d3.conventions({sel: lz, totalWidth: lw, totalHeight: lw*.95, margin: {top: 26, right: 10, bottom: 40, left: 40}})
    c.svg.classed('conc-svg', true)
    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    var t5 = [0, .25, .5, .75, 1]
    c.svg.appendMany('path', t5).at({d: d => 'M' + c.x(d) + ',0V' + c.height + 'M0,' + c.y(d) + 'H' + c.width, stroke: '#fff'})
    c.svg.appendMany('text.conc-tick', t5).at({x: c.x, y: c.height + 14, textAnchor: 'middle'}).text(pct)
    c.svg.appendMany('text.conc-tick', t5).at({x: -5, y: c.y, dy: '.33em', textAnchor: 'end'}).text(pct)
    c.svg.append('text.conc-axis').at({x: c.width, y: c.height + 32, textAnchor: 'end'}).text('share of works, most shown first')
    c.svg.append('text.conc-axis').at({x: -c.margin.left, y: -10}).text('share of appearances')
    c.svg.append('path').at({d: 'M0,' + c.height + 'L' + c.width + ',0', stroke: '#999', strokeDasharray: '3 3'})
    c.svg.append('path').at({d: 'M' + c.x(.1) + ',0V' + c.height, stroke: '#333', strokeWidth: .7})
    c.svg.append('text.conc-tick').at({x: c.x(.1) + 4, y: c.height - 6}).text('top 10%')
    var line = d3.line().x(d => c.x(d[0])).y(d => c.y(d[1]))
    var order = kinds.slice().sort((a, b) => (a.key == 'dv') - (b.key == 'dv'))
    var curves = c.svg.appendMany('path.conc-curve', order).at({d: d => line(d.lorenz)})
      .on('mouseover', d => hover(d.key, d)).on('mousemove', moveTip).on('mouseout', () => hover(null))
    var lab = c.svg.append('g')
    function lorenzStyle(){
      curves.at({stroke: d => d.key == 'dv' ? NAVY : d.key == state.hover ? '#222' : '#aaa',
                 strokeWidth: d => d.key == 'dv' || d.key == state.hover ? 2.2 : 1, fill: 'none'})
        .filter(d => !state.hover && d.key == kinds[0].key && d.key != 'dv').at({stroke: '#444', strokeWidth: 1.6})
      lab.html('')
      var show = order.filter(d => d.key == 'dv' || d.key == state.hover || (!state.hover && d.key == kinds[0].key))
      show.forEach((d, i) => {
        var y10 = interp(d.lorenz, .1)
        var x = c.x(.1) + 6, y = c.y(y10) - 4 - (d.key != 'dv' && show.length > 1 && Math.abs(c.y(interp(show.find(e => e.key == 'dv').lorenz, .1)) - c.y(y10)) < 14 ? 14 : 0)
        lab.append('text.conc-lab conc-halo').at({x: x, y: y, fill: d.key == 'dv' ? NAVY : '#222'})
          .text(d.label + ' · top 10% get ' + pct(d.top10))
      })
    }
    lorenzStyle()

    // ---------- Gini dots ----------
    dots.html('')
    var dw = mobile ? width : width - lw - 30
    var RH = 24, LBL = mobile ? 128 : 178
    var SHORT = {pr: 'furniture', gr: 'posters', dp: 'prints', ui: 'interface', sp: 'speculative', vg: 'games'}
    var cd = d3.conventions({sel: dots, totalWidth: dw, height: kinds.length*RH, margin: {top: 26, right: 12, bottom: 40, left: LBL}})
    cd.svg.classed('conc-svg', true)
    var x = d3.scaleLinear().domain([0, .6]).range([0, cd.width])
    cd.svg.append('rect').at({width: cd.width, height: cd.height, fill: '#EAECED'})
    var gt = [0, .1, .2, .3, .4, .5, .6]
    cd.svg.appendMany('path', gt).at({d: d => 'M' + x(d) + ',0V' + cd.height, stroke: '#fff'})
    cd.svg.appendMany('text.conc-tick', gt).at({x: x, y: cd.height + 14, textAnchor: 'middle'}).text(d => d ? f2(d).slice(1) : '0')
    cd.svg.append('text.conc-axis').at({x: cd.width, y: cd.height + 32, textAnchor: 'end'}).text(mobile ? 'Gini of shows per work' : 'Gini of shows per work (0 = all shown equally often)')
    cd.svg.append('text.conc-axis').at({x: -LBL, y: -10}).text('kind · works shown')
    var row = cd.svg.appendMany('g.conc-row', kinds).translate((d, i) => [0, i*RH + RH/2])
      .on('mouseover', d => hover(d.key, d)).on('mousemove', moveTip).on('mouseout', () => hover(null))
    row.append('rect').at({x: -LBL, y: -RH/2, width: cd.width + LBL, height: RH, fill: 'rgba(0,0,0,0)'})
    row.append('text.conc-name').at({x: -8, dy: '.33em', textAnchor: 'end', fill: d => d.key == 'dv' ? NAVY : '#333'})
      .text(d => (mobile && SHORT[d.key] || d.label) + ' · ' + fmt(d.works))
    row.append('rect').at({x: d => x(d.rar_gini[0]), width: d => Math.max(1.5, x(d.rar_gini[2]) - x(d.rar_gini[0])), y: -3, height: 6, fill: d => d.key == 'dv' ? '#9fb0c8' : '#bfc3c7'})
    row.append('path').at({d: d => 'M' + x(d.null_gini[1]) + ',-7V7', stroke: '#111', strokeWidth: 1.5})
    row.append('circle').at({cx: d => x(d.gini), r: 5, fill: d => d.key == 'dv' ? NAVY : '#6f6f6f', stroke: '#fff'})

    // ---------- curators ----------
    cur.html('')
    var cs = data.curators.slice().sort((a, b) => b.rar_top10[1] - a.rar_top10[1])
    var CH = 15, CL = mobile ? 128 : 196
    var cc = d3.conventions({sel: cur, totalWidth: width, height: cs.length*CH, margin: {top: 44, right: 12, bottom: 40, left: CL}})
    cc.svg.classed('conc-svg', true)
    var cx = d3.scaleLinear().domain([.09, .22]).range([0, cc.width])
    cc.svg.append('rect').at({width: cc.width, height: cc.height, fill: '#EAECED'})
    var ct = mobile ? [.1, .14, .18, .22] : [.1, .12, .14, .16, .18, .2, .22]
    cc.svg.appendMany('path', ct).at({d: d => 'M' + cx(d) + ',0V' + cc.height, stroke: '#fff'})
    cc.svg.appendMany('text.conc-tick', ct).at({x: cx, y: cc.height + 14, textAnchor: 'middle'}).text(d => d == .1 ? (mobile ? '10%' : '10% · no repeats') : pct(d))
      .at({textAnchor: d => d == .1 ? 'start' : 'middle', dx: d => d == .1 ? -4 : 0})
    cc.svg.append('text.conc-axis').at({x: cc.width, y: cc.height + 32, textAnchor: 'end'})
      .text(mobile ? 'top 10% of works’ share of 300 appearances' : 'share of 300 random appearances in the curator’s shows that go to the top 10% of works')
    cc.svg.append('text.conc-axis').at({x: -CL, y: -26}).text('curators with ' + data.cur_rar_n + '+ appearances in 5+ shows')
    var crow = cc.svg.appendMany('g.conc-row', cs).translate((d, i) => [0, i*CH + CH/2])
      .on('mouseover', showCur).on('mousemove', moveTip).on('mouseout', () => tooltip.classed('tooltip-hidden', true))
    crow.append('rect').at({x: -CL, y: -CH/2, width: cc.width + CL, height: CH, fill: 'rgba(0,0,0,0)'})
    var ad = d => /^Architecture/.test(d.dept), me = d => d.key == 'paola antonelli'
    crow.append('text.conc-cname').at({x: -8, dy: '.33em', textAnchor: 'end', fill: d => me(d) ? NAVY : ad(d) ? '#333' : '#888'})
      .classed('me', me).text(d => mobile ? d.name.replace(/^(\w)[\w.]* (?!Jr)/, '$1. ') : d.name + ' ' + d.ymin + '–' + String(d.ymax).slice(2))
    crow.append('path').at({d: d => 'M' + cx(d.rar_top10[0]) + ',0H' + cx(d.rar_top10[2]), stroke: d => me(d) ? '#9fb0c8' : '#bfc3c7', strokeWidth: 3})
    crow.append('circle').at({cx: d => cx(d.rar_top10[1]), r: d => me(d) ? 4.5 : 3.5, fill: d => me(d) ? NAVY : ad(d) ? '#444' : '#999'})
    var lg = cc.svg.append('g').translate([cc.width, -8])
    lg.append('circle').at({cx: -190, cy: -4, r: 3.5, fill: '#444'})
    lg.append('text.conc-tick').at({x: -183, y: 0}).text('Architecture & Design')
    lg.append('circle').at({cx: -50, cy: -4, r: 3.5, fill: '#999'})
    lg.append('text.conc-tick').at({x: -43, y: 0}).text('others')

    function hover(k, d){
      state.hover = k
      lorenzStyle()
      row.select('circle').at({r: e => e.key == k ? 6.5 : 5})
      if (!k) return tooltip.classed('tooltip-hidden', true)
      var html = '<b>' + d.label + '</b><div class="conc-tip-sub">' + fmt(d.works) + ' works, ' + fmt(d.apps) + ' appearances (' + d.mean + ' per work); '
        + pct(d.shown_once) + ' shown once</div>'
        + '<div>top 10% of works get <b>' + pct(d.top10) + '</b> of appearances (random: ' + pct(d.null_top10[1]) + ')</div>'
        + '<div>Gini <b>' + f2(d.gini) + '</b>; random ' + f2(d.null_gini[1]) + '; ' + d.rar_n + '-work pools ' + f2(d.rar_gini[0]) + '–' + f2(d.rar_gini[2]) + '</div>'
        + d.top.filter(e => e[1]).slice(0, 4).map(e => '<div class="conc-tip-show' + (d.key == 'dv' ? ' dv' : '') + '">' + e[0] + ' shows · ' + e[1] + (e[2] ? ' <span>' + e[2] + '</span>' : '') + '</div>').join('')
      tooltip.html(html).classed('tooltip-hidden', false)
    }
    function showCur(d){
      tooltip.html('<b>' + d.name + '</b><div class="conc-tip-sub">' + d.dept + ', shows ' + d.ymin + '–' + d.ymax + '</div>'
        + '<div>' + d.shows + ' shows, ' + fmt(d.apps) + ' appearances of ' + fmt(d.works) + ' works</div>'
        + '<div>top 10% share: <b>' + pct(d.rar_top10[1]) + '</b> of 300 random appearances (' + pct(d.rar_top10[0]) + '–' + pct(d.rar_top10[2]) + '); '
        + pct(d.top10) + ' of all ' + fmt(d.apps) + '</div>').classed('tooltip-hidden', false)
      moveTip()
    }
  }

  function interp(pts, x0){
    for (var i = 1; i < pts.length; i++) if (pts[i][0] >= x0){
      var a = pts[i - 1], b = pts[i]; return a[1] + (b[1] - a[1])*(x0 - a[0])/((b[0] - a[0]) || 1)
    }
    return 1
  }
  function moveTip(){
    var e = d3.event; if (!e) return
    var tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
}
