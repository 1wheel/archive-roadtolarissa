// hl-one-person: every collection work with 5+ curator-credited themed shows (2006–2026 by default, 1929–2026 behind the toggle). x = its shows, y = share of them
// crediting its most frequent curator. Works sharing an (x, y) spot are packed into a little grid there.
// Navy = Antonelli is that curator on a majority of its shows. Data: data/hl-one-person.json (data/build_hl-one-person.py).
window.views = window.views || {}
window.views['hl-one-person'] = function(sel){
  var NAVY = '#1d3557', GRAY = '#b3b8bd', A = 'Paola Antonelli'
  var LABELS = [
    ['Wind Map', 'Wind Map'], ['History Flow', 'History Flow'], ['@', '@'], [/^Robot/, 'the Robots'],
    ['The Starry Night', 'Starry Night'], ['Broadway Boogie Woogie', 'Broadway Boogie Woogie'], ["Les Demoiselles d'Avignon", 'Demoiselles'],
  ]
  var pct = d3.format('.0%')

  var root = sel.append('div.hl-op')
  var h3 = root.append('h3')
  var WINS = [['2006', '2006–2026'], ['all', '1929–2026']], win = '2006'
  var tWin = root.append('div.hl-cur-toggles').append('div.hl-cur-toggle')
  var chart = root.append('div.hl-op-chart')
  var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

  fetch('data/hl-one-person.json?v=1796366956').then(r => r.json()).then(data => {
    var shows, works
    tWin.appendMany('button', WINS).text(d => d[1]).on('click', d => { if (d[0] != win){ win = d[0]; lastWidth = 0; render() } })
    ;[data, data.w2006].forEach(D => D.works.forEach(d => {
      d.share = d.k / d.n
      d.ant = d.top == A && d.share > .5
      var l = LABELS.find(l => typeof l[0] == 'string' ? d.title == l[0] : l[0].test(d.title))
      if (l) d.label = l[1]
    }))

    var lastWidth = 0
    function render(){
      var width = Math.min(900, root.node().getBoundingClientRect().width || 900)
      if (width == lastWidth) return
      lastWidth = width
      chart.html('')
      var D = win == '2006' ? data.w2006 : data
      shows = D.shows; works = D.works
      h3.text('Works in 5+ themed shows, ' + (win == '2006' ? '2006–2026' : '1929–2026') + ', by their top curator’s share')
      tWin.selectAll('button').classed('on', d => d[0] == win)
      var maxN = d3.max(works, d => d.n)
      var mobile = width < 600
      var c = d3.conventions({sel: chart, totalWidth: width, height: mobile ? 300 : 420,
        margin: {top: 22, right: mobile ? 8 : 16, bottom: 34, left: mobile ? 32 : 40}})
      var x = d3.scaleLinear().domain([4.3, maxN + .6]).range([0, c.width])
      var y = d3.scaleLinear().domain([0, 1.06]).range([c.height, 0])
      var R = mobile ? 1.8 : 3, gap = 2*R + (mobile ? .6 : 1)

      c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
      var xt = d3.range(5, maxN + 1), yt = [0, .25, .5, .75, 1]
      c.svg.appendMany('path', xt).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
      c.svg.appendMany('path', yt).at({d: d => 'M0,' + y(d) + 'H' + c.width, stroke: '#fff'})
      c.svg.appendMany('text.hl-tick', xt.filter(d => !mobile || d % 2 == 0 || d == 5)).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
      c.svg.appendMany('text.hl-tick', yt).at({x: -5, y: y, dy: '.33em', textAnchor: 'end'}).text(pct)
      c.svg.append('text.hl-axis').at({x: c.width, y: c.height + 30, textAnchor: 'end'}).text('themed shows with a named curator →')
      c.svg.append('text.hl-axis').at({x: 0, y: -9}).text(mobile ? '↑ share with its most frequent curator' : '↑ share of those shows crediting its most frequent curator')

      // pack works that share a spot into a small grid centred on it, Antonelli's first
      var spots = d3.nest().key(d => d.n + '|' + d.k).entries(works)
      spots.forEach(s => {
        var ws = s.values.sort((a, b) => b.ant - a.ant || !!b.label - !!a.label || b.n - a.n)
        var cols = Math.ceil(Math.sqrt(ws.length * (mobile ? .6 : 1.2))), rows = Math.ceil(ws.length / cols)
        ws.forEach((d, i) => {
          var col = i % cols, row = Math.floor(i / cols)
          var inRow = row == rows - 1 ? ws.length - row*cols : cols
          d.px = x(d.n) + (col - (inRow - 1)/2)*gap
          d.py = y(d.share) + (row - (rows - 1)/2)*gap
        })
      })
      works.sort((a, b) => a.ant - b.ant)
      c.svg.appendMany('circle.hl-op-dot', works).at({cx: d => d.px, cy: d => d.py, r: R, fill: d => d.ant ? NAVY : GRAY})

      // labels: leader line from the text to its dot, placed to dodge dots and other labels
      var boxes = [], leads = [], lg = c.svg.append('g')
      var lab = works.filter(d => d.label)
      lab.sort((a, b) => (a.label == 'the Robots') - (b.label == 'the Robots') || a.py - b.py)
      // does segment s ([x1, y1, x2, y2]) pass through box b
      var crosses = (s, b) => d3.range(1, 10).some(k => { var sx = s[0] + (s[2] - s[0])*k/10, sy = s[1] + (s[3] - s[1])*k/10; return sx > b.x0 && sx < b.x1 && sy > b.y0 && sy < b.y1 })
      lab.forEach(d => {
        var t = lg.append('text.hl-label').classed('a', d.ant).text(d.label)
        // labelled works with an image get a small square thumbnail at the left of the label box
        var T = d.img ? (mobile ? 14 : 22) : 0, tw = t.node().getComputedTextLength()
        var w = tw + (T ? T + 3 : 0), h = Math.max(11, T), best = null
        var ds = [14, 26, 40, 56, 72], ang = d3.range(0, 360, 22.5)
        ds.forEach((r, ri) => ang.forEach(a => {
          var px = d.px + r*Math.cos(a*Math.PI/180), py = d.py + r*Math.sin(a*Math.PI/180)
          var anchor = Math.abs(px - d.px) < 6 ? 'middle' : px > d.px ? 'start' : 'end'
          var x0 = anchor == 'start' ? px : anchor == 'end' ? px - w : px - w/2
          var b = {x0: x0 - 2, x1: x0 + w + 2, y0: py - h/2 - 1, y1: py + h/2 + 1}
          var lead = [anchor == 'start' ? b.x0 + 1 : anchor == 'end' ? b.x1 - 1 : px, anchor == 'middle' ? (py < d.py ? b.y1 : b.y0) : py, d.px, d.py]
          var cost = ri*.5
          if (b.x0 < 0 || b.x1 > c.width || b.y0 < 0 || b.y1 > c.height) cost += 100
          boxes.forEach(o => { if (overlap(b, o)) cost += 50 })
          works.forEach(o => { if (o.px > b.x0 - R && o.px < b.x1 + R && o.py > b.y0 - R && o.py < b.y1 + R) cost += 10 })
          // leaders must not run through a labeled dot at another spot (it reads as that dot's label: "@ the Robots" on phones) or a label
          lab.forEach(o => { if (o.n + '|' + o.k != d.n + '|' + d.k && crosses(lead, {x0: o.px - R - 3, x1: o.px + R + 3, y0: o.py - R - 3, y1: o.py + R + 3})) cost += 20 })
          boxes.forEach(o => { if (crosses(lead, o)) cost += 20 })
          leads.forEach(s => { if (crosses(s, b)) cost += 20 })
          if (!best || cost < best.cost) best = {cost: cost, px: px, py: py, anchor: anchor, b: b, lead: lead}
        }))
        t.at({x: best.b.x1 - 2, y: best.py, dy: '.35em', textAnchor: 'end'})
        if (T) chart.append('span.hl-op-thumb').st({left: c.margin.left + best.b.x0 + 2, top: c.margin.top + best.py - T/2, width: T, height: T})
          .append('img').at({src: d.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''}).on('error', function(){ this.remove() })
        boxes.push(best.b); leads.push(best.lead)
        lg.insert('path', ':first-child').at({d: 'M' + best.lead.slice(0, 2) + 'L' + best.lead.slice(2), stroke: d.ant ? NAVY : '#666', strokeWidth: .8})
      })
      lg.raise()

      // hover: nearest dot within reach
      var hi = c.svg.append('circle.hl-op-hi').at({r: R + 2.5, fill: 'none', stroke: '#000', strokeWidth: 1.5}).st({display: 'none'})
      c.svg.append('rect').at({x: -c.margin.left, y: -c.margin.top, width: c.totalWidth, height: c.totalHeight, fill: 'rgba(0,0,0,0)'})
        .on('mousemove', function(){
          var m = d3.mouse(this), best = null, bd = 18*18
          works.forEach(d => { var dd = (d.px - m[0])*(d.px - m[0]) + (d.py - m[1])*(d.py - m[1]); if (dd < bd){ bd = dd; best = d } })
          if (!best) return hide()
          hi.style('display', null).at({cx: best.px, cy: best.py})
          showTip(best)
        })
        .on('mouseout', hide)
      function hide(){ hi.st({display: 'none'}); tooltip.classed('tooltip-hidden', true).classed('bdl-tip', false); tooltip.datum(null) }
    }
    render()
    d3.select(window).on('resize.hl-op', render)

    function showTip(d){
      if (tooltip.datum() != d){
        tooltip.datum(d)
        tooltip.html((d.img ? '<img class="bdl-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
          + '<div class="bdl-tip-title">' + d.title + (d.parts ? ' <span>(' + d.parts + ' works shown together)</span>' : '') + '</div>'
          + '<div class="bdl-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + (d.dept ? ' · ' + d.dept : '') + '</div>'
          + '<div class="bdl-tip-sub">' + d.top + ' on ' + d.k + ' of ' + d.n + ' shows</div>'
          + d.s.map(i => '<div class="bdl-tip-show' + (shows[i].c.includes(d.top) ? ' w' : '') + '" style="border-left-color:' + (shows[i].c.includes(d.top) ? (d.ant ? NAVY : '#555') : '#ddd') + '">'
            + shows[i].y + ' ' + shows[i].t + ' <span>· ' + shows[i].c.slice(0, 3).join(', ') + '</span></div>').join(''))
          .classed('tooltip-hidden', false).classed('bdl-tip', true)
        tooltip.select('img').on('load', moveTip)
      }
      moveTip()
    }
  })

  function overlap(a, b){ return Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0) }
  function moveTip(){
    var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
    if (!e || e.pageX == null) return
    var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
    var top = e.pageY + 16
    if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
    tooltip.st({left: left, top: top})
  }
}
