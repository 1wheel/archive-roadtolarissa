// style-dubois: homage to W.E.B. Du Bois's 1900 data portraits. Works in MoMA data-vis shows,
// counted by decade made (or acquired), drawn as a multi-start spiral of outlined bars on parchment.
window.views = window.views || {}
window.views['style-dubois'] = function(sel, data){
  var works = data.works
  var state = {set: 'core', field: 'made'}
  var SETS = [
    {key: 'core', label: 'Core shows', f: s => s.fit == 'core'},
    {key: 'dv', label: 'All data-vis shows', f: s => s.is_dataviz},
    {key: 'fd', label: 'Full Disclosure', f: s => s.id == '5926'},
  ]
  var FIELDS = [{key: 'made', label: 'Year made'}, {key: 'acq', label: 'Year acquired'}]
  var COLORS = ['#dc143c', '#e8b32b', '#2f7d4a', '#141414', '#d2b48c', '#4682b4', '#654321', '#f4b6c2']
  var DECADES = [1890].concat(d3.range(1900, 2030, 10)) // 1890 = "before 1900"
  var N = DECADES.length

  var showById = {}
  data.shows.forEach(s => showById[s.id] = s)
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function decLabel(d){ return d == 1890 ? 'BEFORE 1900' : d + 's' }

  sel.html('').classed('dubois-view', true)
  sel.append('h3').text('Works in MoMA data-vis shows, by decade.')
  var controls = sel.append('div.controls')
  function toggle(key, opts){
    var g = controls.append('div.toggle')
    var b = g.appendMany('button', opts).text(d => d.label)
      .on('click', d => { state[key] = d.key; render() })
    return () => b.classed('on', d => d.key == state[key])
  }
  var syncSet = toggle('set', SETS), syncField = toggle('field', FIELDS)

  var poster = sel.append('div.poster')
  var W = 580, H = 740, cx = 222, cy = 368, R = 330, band = 16, rMin = 26
  var svg = poster.append('svg').attr('viewBox', [0, 0, W, H].join(' '))
  svg.append('rect').at({width: W, height: H, class: 'paper'})
  var g = svg.append('g').translate([cx, cy])
  var undatedText = svg.append('text.undated').at({x: W / 2, y: H - 14, textAnchor: 'middle'})

  var tt = d3.select('body').selectAll('.dubois-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip dubois-tt tooltip-hidden').merge(tt)

  // track i: r(t) = R - i*band - t/(2π)·N·band, t clockwise from 12 o'clock; tracks interleave, never cross
  function rAt(i, t){ return R - i * band - t / (2 * Math.PI) * N * band }
  function pt(i, t){ var r = rAt(i, t); return [r * Math.sin(t), -r * Math.cos(t)] }
  function walk(i, len){
    var pts = [pt(i, 0)], t = 0, acc = 0, dt = 0.01
    while (acc < len){
      var r = rAt(i, t)
      if (r < rMin) return null
      var ds = Math.sqrt(r * r + Math.pow(N * band / (2 * Math.PI), 2)) * dt
      if (acc + ds > len){ dt *= (len - acc) / ds; ds = len - acc }
      t += dt; acc += ds
      pts.push(pt(i, t))
    }
    return pts
  }

  function render(){
    syncSet(); syncField()
    var set = SETS.find(d => d.key == state.set)
    var shows = data.shows.filter(set.f)
    var showIds = {}
    shows.forEach(s => showIds[s.id] = 1)
    var ids = {}
    shows.forEach(s => s.work_ids.forEach(id => ids[id] = 1))
    var list = Object.keys(ids).map(id => {
      var w = works[id]
      var y = state.field == 'made' ? w.year_made : w.year_acquired
      y = y ? +y : null
      return {id: id, w: w, y: y, nIn: (w.shows || []).filter(s => showIds[s]).length}
    })
    var undated = list.filter(d => !d.y).length
    var bars = DECADES.map((dec, j) => {
      var items = list.filter(d => d.y && (j == 0 ? d.y < 1900 : Math.floor(d.y / 10) * 10 == dec))
      // newest decade on the outer track
      return {dec: dec, i: N - 1 - j, items: items, n: items.length, color: COLORS[j % COLORS.length]}
    })

    // largest px-per-work that keeps every bar off the centre
    var lo = 0, hi = 200
    d3.range(30).forEach(() => {
      var k = (lo + hi) / 2
      if (bars.every(b => walk(b.i, b.n * k))) lo = k; else hi = k
    })
    var k = lo
    var line = d3.line()

    var sel = g.selectAll('g.bar').data(bars, d => d.dec)
    var enter = sel.enter().append('g.bar')
    enter.append('path.outline')
    enter.append('path.fill')
    enter.append('text.dec').at({x: -64, textAnchor: 'end', dy: '.35em'})
    enter.append('text.n').at({x: -10, textAnchor: 'end', dy: '.35em'})
    var all = enter.merge(sel)
    all.each(function(b){
      var pts = walk(b.i, Math.max(b.n * k, 0)) || [pt(b.i, 0)]
      var d = b.n ? line(pts) : null
      var s = d3.select(this)
      s.select('.outline').attr('d', d).st({strokeWidth: band - 2})
      s.select('.fill').attr('d', d).st({stroke: b.color, strokeWidth: band - 3.6})
      s.selectAll('text').attr('y', -rAt(b.i, 0))
      s.select('.dec').text(decLabel(b.dec))
      s.select('.n').text(b.n ? d3.format(',')(b.n) : '—')
    })
    all.classed('empty', b => !b.n)
      .on('mouseover', b => {
        if (!b.n) return
        var top = b.items.slice().sort((a, c) => c.nIn - a.nIn || d3.ascending(a.y, c.y)).slice(0, 6)
        tt.html('<div class="tt-dec">' + decLabel(b.dec) + '</div>'
          + '<div class="tt-num">' + d3.format(',')(b.n) + ' works</div>'
          + top.map(d => '<div class="tt-w"><b>' + d.y + '</b> ' + esc(d.w.title)
            + ' <span>' + esc(d.w.artist_display || '') + (d.nIn > 1 ? ' · ' + d.nIn + ' shows' : '') + '</span></div>').join(''))
          .classed('tooltip-hidden', false)
      })
      .on('mousemove', () => {
        var e = d3.event, x = e.pageX + 14
        if (x + 310 > window.scrollX + window.innerWidth) x = e.pageX - 324
        tt.st({left: x, top: e.pageY + 12})
      })
      .on('mouseout', () => tt.classed('tooltip-hidden', true))

    undatedText.text((undated ? d3.format(',')(undated) + ' WORKS WITH NO YEAR ' + (state.field == 'made' ? 'MADE' : 'ACQUIRED') + ' · ' : '') + shows.length + (shows.length == 1 ? ' SHOW' : ' SHOWS'))
  }
  render()
}
