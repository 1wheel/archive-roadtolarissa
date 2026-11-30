// who-reshows: works a curator debuted (their show = the work's first collected MoMA show, by 2021)
// that were shown again, split by who showed them again: only that curator / them + others /
// only other curators / only shows with no curator record. One 100% bar per kind of work.
// Data: data/who-reshows.json, built by data/build_who-reshows.py from the compare.py joins.
window.views = window.views || {}
window.views['who-reshows'] = function(sel){
  var segs = [
    ['only', 'only the debut curator', '#1d3557', '#fff'],
    ['mixed', 'debut curator + others', '#8da0bb', '#fff'],
    ['others', 'only other curators', '#a9a9a9', '#fff'],
    ['unknown', 'curator not recorded', '#dcdcdc', '#555'],
  ]
  var root = sel.append('div').attr('class', 'who-reshows')
  root.append('h3').text('Who shows a curator\'s debuts again')
  var key = root.append('div').attr('class', 'wr-key')
  key.appendMany('span', segs).html(d => '<i style="background:' + d[2] + '"></i>' + d[1])
  var chart = root.append('div').attr('class', 'wr-chart')
  var short = {'product & furniture': 'furniture', 'speculative design': 'speculative', 'graphics & posters': 'graphics', 'photographs': 'photos'}
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/who-reshows.json').then(r => r.json()).then(data => {
    var curators = data.curators
    var lastWidth = 0
    function render(){
      var width = Math.min(800, chart.node().getBoundingClientRect().width || 800)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var mobile = width < 600
      var ROW = mobile ? 20 : 22, BAR = mobile ? 15 : 16, HEAD = 34, GAP = 16
      var labelW = mobile ? 104 : 150, rightW = mobile ? 34 : 64

      var y = 0
      curators.forEach(c => {
        c.y = y
        c.rows.forEach((r, i) => { r.y = y + HEAD + i*ROW; r.c = c })
        c.h = HEAD + c.rows.length*ROW
        y += c.h + GAP
      })

      var cv = d3.conventions({
        sel: chart, totalWidth: width, height: y - GAP,
        margin: {top: 22, right: rightW, bottom: 6, left: labelW}
      })
      var x = d3.scaleLinear().domain([0, 1]).range([0, cv.width])
      var ticks = [0, .25, .5, .75, 1]
      cv.svg.appendMany('text.wr-tick', ticks)
        .at({x: x, y: -8, textAnchor: (d, i) => i == 0 ? 'start' : i == 4 ? 'end' : 'middle'}).text(d => d*100 + '%')
      if (!mobile) cv.svg.append('text.wr-tick').at({x: cv.width + 8, y: -8}).text('shown again')

      var block = cv.svg.appendMany('g', curators).translate(d => [0, d.y])
      block.append('rect').at({y: HEAD - (ROW - BAR)/2 - 3, width: cv.width, height: d => d.rows.length*ROW + 2, fill: '#EAECED'})
      block.appendMany('path', ticks.slice(1, 4)).at({
        d: function(t){ var c = d3.select(this.parentNode).datum(); return 'M' + x(t) + ',' + (HEAD - (ROW - BAR)/2 - 3) + 'v' + (c.rows.length*ROW + 2) },
        stroke: '#fff', strokeWidth: 1
      })
      var head = block.append('text.wr-name').at({x: -labelW, y: HEAD - 12})
      head.append('tspan').text(d => d.name).st({fill: d => d.name == 'Paola Antonelli' ? '#1d3557' : '#222'})
      head.append('tspan').attr('class', 'wr-sub')
        .text(d => '  ' + d.rows[0].again + ' of ' + d.rows[0].n + ' debuts shown again')

      var row = cv.svg.appendMany('g.wr-row', curators.reduce((a, c) => a.concat(c.rows), []))
        .translate(d => [0, d.y])
      row.append('text.wr-label').at({x: -8, y: BAR/2, dy: '.33em', textAnchor: 'end'})
        .classed('wr-all', d => d.kind == 'all')
        .text(d => d.kind == 'all' ? 'all works' : mobile && short[d.kind] || d.kind)

      row.each(function(r){
        var x0 = 0
        r.segs = segs.map(s => { var v = r[s[0]] / r.again; var o = {s: s, r: r, v: v, x0: x0}; x0 += v; return o })
      })
      var seg = row.appendMany('g.wr-seg', d => d.segs)
        .on('mouseover', showTip).on('mousemove', moveTip).on('mouseout', hideTip)
      seg.append('rect').at({x: d => x(d.x0), width: d => Math.max(0, x(d.v) - (d.v ? .5 : 0)), height: BAR, fill: d => d.s[2]})
      seg.filter(d => x(d.v) > (mobile ? 26 : 30)).append('text.wr-pct')
        .at({x: d => x(d.x0 + d.v/2), y: BAR/2, dy: '.33em', textAnchor: 'middle'}).st({fill: d => d.s[3]})
        .text(d => Math.round(d.v*100) + '%')

      row.append('text.wr-n').at({x: cv.width + 6, y: BAR/2, dy: '.33em'})
        .text(d => mobile ? d.again : d.again + ' of ' + d.n)
    }

    render()
    d3.select(window).on('resize.who-reshows', render)
  })

  function showTip(d){
    var r = d.r, last = r.c.name.split(' ').slice(-1)[0]
    var lbl = {only: 'only ' + last, mixed: last + ' and others', others: 'only other curators', unknown: 'only shows with no curator on record'}[d.s[0]]
    var html = '<b>' + r.c.name + ' · ' + (r.kind == 'all' ? 'all works' : r.kind) + '</b>'
      + '<div class="wr-tip-sub">' + r[d.s[0]] + ' of ' + r.again + ' re-shown works (' + Math.round(d.v*100) + '%): ' + lbl + '</div>'
      + (r.ex[d.s[0]] || []).map(t => '<div class="wr-tip-ex" style="border-left-color:' + d.s[2] + '">' + t + '</div>').join('')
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
