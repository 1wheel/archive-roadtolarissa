// style-playfair: after William Playfair, Chart Shewing at One View the Price of the Quarter of Wheat, and Wages of Labour
// by the Week, from the Year 1565 to 1821 (1821). His hatched wheat-price bars become the field's data-vis works listed per
// year made (prize lists and picks, data/s2-field-buys-walls.json field[]): the darker hatch is the part by or for a newsroom.
// His red-edged wages line, with its shaded band beneath, becomes MoMA's data-vis intake by year acquired (owned[], right
// scale). His strip of reigns along the top becomes the 17 themed shows of 2008–2026 that hung data vis, as dated bars in two
// alternating rows (data/s2-storyline.json shows). Engraved look: laid paper, a fine grid, italic copperplate-ish serif.
// Hover: the nearest year column (no gaps between columns); Shift freezes; tap locks.
// Data: data/s2-field-buys-walls.json (data/build_s2-field-buys-walls.py), data/s2-storyline.json (data/build_s2-storyline.py).
window.views = window.views || {}
window.views['style-playfair'] = function(sel){
  var Y0 = 1999, Y1 = 2026
  var root = sel.append('div.spf')
  root.append('h3').html('after William Playfair, <i>Chart Shewing at One View the Price of the Quarter of Wheat, and Wages of Labour by the Week</i> (1821)')
  var legend = root.append('div.spf-leg')
  var wrap = root.append('div.spf-wrap').attr('data-sweep', 1)
  root.append('div.spf-src').text('Source: the field = works named by 11 prize lists and best-of picks (IIB, FlowingData, Malofiej, DJA, Sigma, SND, Webby, Pulitzer, Visualising Data, Datawrapper, Pudding Cup), by year made; MoMA = the 32 data-vis works in its collection, by year acquired; shows = the 17 themed shows of 2008–2026 that hung data vis.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false, cur = null
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var short = t => { t = String(t).replace(/^"|"$/g, '').split(/ from the | \(|: /)[0]; return t.length > 34 ? t.slice(0, 33) + '…' : t }
  var comma = d3.format(',')

  Promise.all([
    fetch('data/s2-field-buys-walls.json?v=1796370000').then(r => r.json()),
    fetch('data/s2-storyline.json?v=1796366956').then(r => r.json())
  ]).then(res => {
    var fb = res[0], shows = res[1].shows
    var years = d3.range(Y0, Y1 + 1).map(y => ({y: y, n: 0, news: 0, prize: 0, buys: [], shows: []}))
    var byY = {}
    years.forEach(d => byY[d.y] = d)
    fb.field.forEach(w => { var d = byY[w.y]; if (!d) return; d.n++; if (w.news) d.news++; if (w.prize) d.prize++ })
    fb.owned.forEach(o => { var d = byY[o.acq]; if (d) d.buys.push(o) })
    var parse = d3.timeParse('%Y-%m-%d')
    shows.forEach((s, i) => { s.t0 = parse(s.start); s.t1 = parse(s.end); s.lane = i % 2; byY[s.y] && byY[s.y].shows.push(s) })
    var nField = d3.sum(years, d => d.n), nNews = d3.sum(years, d => d.news)

    legend.html([
      ['<i class="spf-k bar"></i>', 'works listed by the field, by year made'],
      ['<i class="spf-k news"></i>', 'of which by or for a newsroom'],
      ['<i class="spf-k line"></i>', 'data vis MoMA acquired, by year (right scale)'],
      ['<i class="spf-k reign"></i>', 'themed show with data vis, crediting Antonelli'],
      ['<i class="spf-k reign o"></i>', 'other curators']
    ].map(d => '<span>' + d[0] + d[1] + '</span>').join(''))

    var g, svg, lastW = 0
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600
      g = {phone: phone, W: W}
      g.ML = phone ? 30 : 46; g.MR = phone ? 22 : 40; g.TOP = phone ? 74 : 84
      g.ph = phone ? 260 : 360
      g.H = g.TOP + g.ph + (phone ? 34 : 40)
      g.x = d3.scaleLinear().domain([Y0, Y1 + 1]).range([g.ML, W - g.MR])
      g.step = g.x(Y0 + 1) - g.x(Y0)
      var maxN = d3.max(years, d => d.n)
      g.yL = d3.scaleLinear().domain([0, 450]).range([g.TOP + g.ph, g.TOP])
      g.yR = d3.scaleLinear().domain([0, 15]).range([g.TOP + g.ph, g.TOP])
      wrap.html('')
      svg = wrap.append('svg').at({width: W, height: g.H})
      var defs = svg.append('defs')
      // Playfair's engraver hatched the wheat bars with close vertical rules; the newsroom part is hatched closer and darker
      var pat = (id, gap, col, w) => defs.append('pattern').attr('id', id).attr('patternUnits', 'userSpaceOnUse')
        .attr('width', gap).attr('height', 8).append('line').at({x1: gap/2, x2: gap/2, y1: 0, y2: 8, stroke: col, strokeWidth: w})
      pat('spf-h1', 2.6, '#55687a', .8)
      pat('spf-h2', 1.6, '#2c3640', .9)

      var plot = svg.append('g')
      plot.append('rect.spf-panel').at({x: g.ML, y: g.TOP, width: W - g.ML - g.MR, height: g.ph})
      // the fine engraved grid: a rule every year and every 50 works
      plot.appendMany('line.spf-grid', d3.range(Y0, Y1 + 2)).at({x1: d => g.x(d), x2: d => g.x(d), y1: g.TOP, y2: g.TOP + g.ph})
        .classed('major', d => d % 5 == 0)
      plot.appendMany('line.spf-grid', d3.range(0, 451, 25)).at({x1: g.ML, x2: W - g.MR, y1: d => g.yL(d), y2: d => g.yL(d)})
        .classed('major', d => d % 100 == 0)
      plot.appendMany('text.spf-ax', d3.range(0, 451, phone ? 100 : 50)).at({x: g.ML - 4, y: d => g.yL(d) + 3, textAnchor: 'end'}).text(d => d)
      plot.appendMany('text.spf-ax.r', d3.range(0, 16, phone ? 5 : 3)).at({x: W - g.MR + 4, y: d => g.yR(d) + 3}).text(d => d)
      plot.appendMany('text.spf-yr', years.filter(d => d.y % (phone ? 5 : 2) == 0 || (!phone && d.y == Y1)))
        .at({x: d => g.x(d.y) + g.step/2, y: g.TOP + g.ph + 13, textAnchor: 'middle'}).text(d => phone ? "'" + String(d.y).slice(2) : d.y)
      plot.append('text.spf-axt').at({x: g.ML, y: g.TOP + g.ph + 28}).text(phone ? 'works listed' : 'Works listed by the field, by year made')
      plot.append('text.spf-axt').at({x: W - g.MR, y: g.TOP + g.ph + 28, textAnchor: 'end'}).text(phone ? 'MoMA acquired' : 'Data vis acquired by MoMA, by year')

      var bw = Math.max(2, g.step - 1)
      var bars = plot.appendMany('g.spf-bar', years.filter(d => d.n))
      bars.append('rect').at({x: d => g.x(d.y) + (g.step - bw)/2, width: bw, y: d => g.yL(d.n), height: d => g.yL(0) - g.yL(d.n), fill: 'url(#spf-h1)'}).attr('class', 'spf-b')
      bars.append('rect').at({x: d => g.x(d.y) + (g.step - bw)/2, width: bw, y: d => g.yL(d.news), height: d => g.yL(0) - g.yL(d.news), fill: 'url(#spf-h2)'}).attr('class', 'spf-bn')
      bars.append('rect.spf-bo').at({x: d => g.x(d.y) + (g.step - bw)/2, width: bw, y: d => g.yL(d.n), height: d => g.yL(0) - g.yL(d.n)})

      // the wages line: through each year's acquisitions, red edge over a shaded band
      var pts = years.map(d => [g.x(d.y) + g.step/2, g.yR(d.buys.length)])
      plot.append('path.spf-area').at({d: d3.area().x(p => p[0]).y0(g.yR(0)).y1(p => p[1])(pts)})
      plot.append('path.spf-line').at({d: d3.line()(pts)})
      plot.appendMany('text.spf-n', years.filter(d => d.buys.length)).at({x: d => g.x(d.y) + g.step/2, y: d => g.yR(d.buys.length) - 4, textAnchor: 'middle'})
        .text(d => d.buys.length)

      // reigns: each show a bar at its dates, in two alternating rows, named above or below
      var rh = phone ? 7 : 8, r0 = g.TOP - (phone ? 40 : 46)
      var fx = t => g.x(t.getFullYear() + d3.timeDay.count(d3.timeYear(t), t)/365.25)
      var rg = svg.appendMany('g.spf-reign', shows).at({transform: s => 'translate(0,' + (r0 + s.lane*(rh + 1)) + ')'})
      rg.append('rect').at({x: s => fx(s.t0), width: s => Math.max(2, fx(s.t1) - fx(s.t0)), y: 0, height: rh})
        .classed('ant', s => s.row == 'main')
      // labels: only where there is room, alternating above and below the strip
      var placed = [[], []]
      rg.each(function(s){
        var lab = s.st, w = lab.length*(phone ? 4.6 : 5.2), x = Math.min(fx(s.t0), g.W - 2 - w)
        var row = placed[s.lane]
        if (row.some(r => x < r)) return
        row.push(x + w + 4)
        d3.select(this).append('text.spf-rn').at({x: x, y: s.lane ? rh + 9 : -3}).text(lab)
      })
      svg.append('text.spf-rt').at({x: g.ML - 4, y: r0 + rh + 1, textAnchor: 'end'}).text(phone ? '' : 'shows')

      g.hlc = svg.append('rect.spf-hl').st({display: 'none'}).at({y: r0 - 14, height: g.TOP + g.ph - r0 + 14, width: g.step})
      svg.append('rect.spf-hit').at({x: 0, y: 0, width: W, height: g.H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
    }

    function pick(m){
      var y = Math.max(Y0, Math.min(Y1, Math.floor(g.x.invert(m[0]))))
      showTip(byY[y])
    }
    function showTip(d){
      cur = d
      g.hlc.st({display: null}).at({x: g.x(d.y)})
      var html = '<div class="spf-t">' + d.y + '</div>'
        + '<div class="spf-v">' + (d.n ? comma(d.n) + ' works listed by the field · ' + d.news + ' by or for a newsroom (' + Math.round(d.news/d.n*100) + '%) · ' + d.prize + ' on prize lists'
          : 'no field lists for works made this year') + '</div>'
        + '<div class="spf-v red">' + (d.buys.length ? 'MoMA acquired ' + d.buys.length + ':' : 'MoMA acquired no data vis') + '</div>'
        + (d.buys.length ? '<div class="spf-s">' + d.buys.slice(0, 14).map(o => esc(short(o.t)) + ' <span>(' + o.made + ')</span>').join('<br>') + (d.buys.length > 14 ? '<br>…' : '') + '</div>' : '')
        + (d.shows.length ? '<div class="spf-v sh">' + d.shows.map(s => esc(s.title)).join('<br>') + '</div>' : '')
      tip.html(html).classed('tooltip-hidden', false).classed('spf-tip', true)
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
      if (d3.event.shiftKey && tip.classed('spf-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      cur = null
      if (g) g.hlc.st({display: 'none'})
      tip.classed('tooltip-hidden', true).classed('spf-tip', false)
    }

    render()
    d3.select(window).on('resize.spf', render)
      .on('keyup.spf', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('spf-tip')) hide() })
    d3.select('body').on('click.spf', () => { if (tip.classed('spf-tip')) hide() })
  })
}
