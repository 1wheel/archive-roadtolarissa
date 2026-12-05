// style-namevoyager: after Martin Wattenberg, NameVoyager (Baby Name Wizard, 2005). One stacked layer per data-vis piece
// in the 17 MoMA themed shows of 2008–2026 that hung data vis; x = year, layer height = the piece's showings that year
// (shows that opened that year). Layers are stacked by total showings, most-shown at the bottom. Wattenberg's colours:
// his blue for boys and pink for girls become owned and lent, each layer a slightly different tone. Typing in the box
// keeps the pieces whose title starts with those letters and rescales y, as his did. Hover: the layer under the pointer
// at the nearest year (above the stack: the top layer); Shift freezes; tap locks.
// Data: data/s2-storyline.json (data/build_s2-storyline.py).
window.views = window.views || {}
window.views['style-namevoyager'] = function(sel){
  var root = sel.append('div.snv')
  root.append('h3').html('after Martin Wattenberg, <i>NameVoyager</i> (2005)')
  var ctl = root.append('div.snv-ctl')
  var input = ctl.append('input.snv-in').at({type: 'text', placeholder: 'type a title…', spellcheck: 'false', autocomplete: 'off'})
  var mode = 'run'
  ctl.append('div.snv-toggle').appendMany('button', [['run', 'running total'], ['year', 'per year']])
    .text(d => d[1]).on('click', d => { if (mode != d[0]){ mode = d[0]; redraw(true) } })
  var redraw = () => {}
  var count = ctl.append('span.snv-count')
  var legend = root.append('div.snv-leg')
  var wrap = root.append('div.snv-wrap').attr('data-sweep', 1)
  root.append('div.snv-src').text('Source: MoMA exhibition records, checklists and installation photos; the 17 themed shows of 2008–2026 that hung data vis, refuted appearances dropped. A showing counts in the year its show opened.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false, cur = null
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var clean = t => String(t).replace(/^["“(]+/, '')
  var short = t => { t = clean(t).replace(/"$/, '').split(/ from the | \(|: /)[0]; return t.length > 30 ? t.slice(0, 29) + '…' : t }
  var Y0 = 2008, Y1 = 2026, years = d3.range(Y0, Y1 + 1)

  fetch('data/s2-storyline.json?v=1796366956').then(r => r.json()).then(data => {
    var byId = {}
    data.shows.forEach(s => byId[s.id] = s)
    var pieces = data.pieces.filter(p => p.apps.length)
    pieces.forEach(p => {
      p.short = short(p.t)
      p.key = clean(p.t).toLowerCase()
      p.v = years.map(() => 0)
      p.apps.forEach(a => { a.s = byId[a.show]; p.v[a.s.y - Y0]++ })
      p.n = p.apps.length
      var t = 0
      p.cum = p.v.map(n => t += n)
    })
    pieces.sort((a, b) => b.n - a.n || d3.min(a.apps, x => x.s.y) - d3.min(b.apps, x => x.s.y) || d3.ascending(a.short, b.short))
    // tones: owned through Wattenberg's blues, lent through his pinks, alternating light and dark so neighbours separate
    var own = pieces.filter(p => p.owned), lent = pieces.filter(p => !p.owned)
    own.forEach((p, i) => p.c = d3.interpolateRgb('#5b86c9', '#b9cdee')((i % 7)/6))
    lent.forEach((p, i) => p.c = d3.interpolateRgb('#d97a9e', '#f4c4d6')((i % 7)/6))
    legend.html('<span><i class="snv-k" style="background:#7a9ed8"></i>owned</span><span><i class="snv-k" style="background:#e79bb8"></i>lent</span>'
      + '<span class="snv-dim snv-what"></span>')

    var g, svg, lastW = 0, shown = pieces, stack, layers
    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600
      g = {phone: phone, W: W, H: phone ? 320 : 400, ML: phone ? 24 : 30, MR: 6, MT: 6, MB: 18}
      g.x = d3.scaleLinear().domain([Y0, Y1]).range([g.ML, W - g.MR])
      g.y = d3.scaleLinear().range([g.H - g.MB, g.MT])
      wrap.html('')
      svg = wrap.append('svg').at({width: W, height: g.H})
      g.grid = svg.append('g.snv-grid')
      g.xa = svg.append('g.snv-xa').translate([0, g.H - g.MB])
      g.xa.appendMany('text', years.filter(y => !phone || y % 2 == 0)).at({x: y => g.x(y), y: 13, textAnchor: 'middle'}).text(y => phone ? "'" + String(y).slice(2) : y)
      g.layerG = svg.append('g')
      g.labG = svg.append('g.snv-labs')
      g.empty = svg.append('text.snv-empty').at({x: W/2, y: g.H/2, textAnchor: 'middle'})
      svg.append('rect.snv-hit').at({x: 0, y: 0, width: W, height: g.H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
      update(false)
    }

    function update(animate){
      var q = input.property('value').trim().toLowerCase()
      shown = pieces.filter(p => !q || p.key.startsWith(q))
      count.text(shown.length + ' of ' + pieces.length + ' pieces · ' + d3.sum(shown, p => p.n) + ' showings')
      ctl.selectAll('button').classed('on', d => d[0] == mode)
      legend.select('.snv-what').text(mode == 'run' ? 'layer height = showings since 2008, running total' : 'layer height = showings that year')
      stack = d3.stack().keys(d3.range(shown.length)).value((yi, k) => shown[k][mode == 'run' ? 'cum' : 'v'][yi])(years.map((y, i) => i))
      stack.forEach((l, k) => l.p = shown[k])
      var top = d3.max(stack.length ? stack[stack.length - 1] : [[0, 0]], d => d[1]) || 1
      g.y.domain([0, top])
      var ticks = g.y.ticks(top < 4 ? top : 5).filter(t => t == Math.round(t))
      var gl = g.grid.selectAll('g').data(ticks, d => d)
      gl.exit().remove()
      var ge = gl.enter().append('g')
      ge.append('line').at({x1: g.ML, x2: g.W - g.MR})
      ge.append('text').at({x: g.ML - 4, dy: 3.5, textAnchor: 'end'}).text(d => d)
      var tr = s => animate ? s.transition().duration(400) : s
      tr(gl.merge(ge)).at({transform: d => 'translate(0,' + g.y(d) + ')'})
      var area = d3.area().x((d, i) => g.x(years[i])).y0(d => g.y(d[0])).y1(d => g.y(d[1]))
      layers = g.layerG.selectAll('path').data(stack, l => l.p.key)
      layers.exit().remove()
      layers = layers.enter().append('path.snv-layer').attr('fill', l => l.p.c).merge(layers).order()
      tr(layers).attr('d', area)
      // labels: in the layer at its thickest year, when it has room
      var labs = []
      stack.forEach(l => {
        // the middle year of the stretch thick enough to hold a label, so labels spread out instead of all sitting at 2026
        var minTh = g.phone ? 9 : 10, thk = i => g.y(l[i][0]) - g.y(l[i][1])
        var near = d3.range(l.length).filter(i => thk(i) >= minTh)
        if (!near.length) near = [d3.scan(l, (a, b) => (b[1] - b[0]) - (a[1] - a[0]))]
        var bi = near[Math.floor((near.length - 1)/2)], th = thk(bi)
        var w = (g.phone ? 4.6 : 5.2)*l.p.short.length
        var xc = Math.max(g.ML + w/2 + 2, Math.min(g.W - g.MR - w/2 - 2, g.x(years[bi])))
        if (th >= (g.phone ? 9 : 10)) labs.push({p: l.p, x: xc, y: (g.y(l[bi][0]) + g.y(l[bi][1]))/2 + 3, w: w})
      })
      var kept = []
      labs.forEach(a => { if (!kept.some(b => Math.abs(a.x - b.x) < (a.w + b.w)/2 + 4 && Math.abs(a.y - b.y) < 10)) kept.push(a) })
      var lt = g.labG.selectAll('text').data(kept, d => d.p.key)
      lt.exit().remove()
      lt.enter().append('text').at({textAnchor: 'middle'}).text(d => d.p.short).merge(lt).at({x: d => d.x, y: d => d.y})
      g.empty.text(shown.length ? '' : 'no title starts with “' + q + '”')
      if (cur) showTip(cur)
    }

    function pick(m){
      if (!stack.length) return hide()
      var yi = Math.max(0, Math.min(years.length - 1, Math.round(g.x.invert(m[0]) - Y0))), v = g.y.invert(m[1])
      var l = stack.find(l => v >= l[yi][0] && v < l[yi][1])
      if (!l){
        // between stacked bands or above the stack: the nearest layer edge at this year, then the nearest year with any
        var live = stack.filter(l => l[yi][1] > l[yi][0])
        if (!live.length){
          var yj = d3.scan(years, (a, b) => {
            var ha = stack[stack.length - 1][a - Y0][1] > 0 ? Math.abs(a - Y0 - yi) : 99, hb = stack[stack.length - 1][b - Y0][1] > 0 ? Math.abs(b - Y0 - yi) : 99
            return ha - hb })
          yi = yj; live = stack.filter(l => l[yi][1] > l[yi][0])
        }
        l = live.reduce((a, b) => Math.abs((b[yi][0] + b[yi][1])/2 - v) < Math.abs((a[yi][0] + a[yi][1])/2 - v) ? b : a)
      }
      showTip({p: l.p, y: years[yi]})
    }
    function showTip(c){
      cur = c
      var p = c.p
      if (shown.indexOf(p) < 0) return hide()
      layers.classed('lit', l => l.p == p).classed('dim', l => l.p != p)
      var n = p.v[c.y - Y0], cn = p.cum[c.y - Y0]
      tip.html('<div class="snv-t">' + esc(p.t) + '</div><div class="snv-s">' + esc(p.a) + ', ' + p.made + (p.owned ? ' · owned, acquired ' + p.acq : ' · lent') + '</div>'
        + '<div class="snv-v"><b>' + c.y + '</b>: ' + (n ? n + ' showing' + (n > 1 ? 's' : '') + ' · ' + p.apps.filter(a => a.s.y == c.y).map(a => esc(a.s.st)).join(', ') : 'not shown') + '</div>'
        + '<div class="snv-s">' + cn + ' showing' + (cn == 1 ? '' : 's') + ' by the end of ' + c.y + ' · ' + p.n + ' showing' + (p.n > 1 ? 's' : '') + ' in all: ' + p.apps.map(a => a.s.y).join(', ') + '</div>')
        .classed('tooltip-hidden', false).classed('snv-tip', true)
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
      if (d3.event.shiftKey && tip.classed('snv-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      cur = null
      if (layers) layers.classed('lit', false).classed('dim', false)
      tip.classed('tooltip-hidden', true).classed('snv-tip', false)
    }

    redraw = update
    input.on('input', () => { cur = null; hide(); update(true) })
    render()
    d3.select(window).on('resize.snv', render)
      .on('keyup.snv', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('snv-tip')) hide() })
    d3.select('body').on('click.snv', () => { if (tip.classed('snv-tip')) hide() })
  })
}
