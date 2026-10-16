// The 3-D histogram (points x rebounds x assists), one points slice at a time. The points
// value sits in the title and is draggable; the strip after it is the 1-D line through the
// cube at the hovered rebounds / assists (at rest 7 / 7) and scrubs too. Below: one big
// rebounds x assists slice at that value, four small slices for pts-2 .. pts+2, and a side
// panel listing the games in the hovered cell (at rest 27/7/7, so its neighbours).
window.drawVoxel = function(games, res){
  var sel = d3.select('.c-voxel .chart').html('')
  if (!sel.node()) return
  var isMobile = util.isMobile(sel)
  var W = util.chartWidth(sel)
  var MAXV = 15, T = {pts: 27, reb: 7, ast: 7}, N = games.length
  var PMIN = d3.min(games, function(d){ return d.pts }), PMAX = d3.max(games, function(d){ return d.pts })
  var state = {pts: T.pts, hover: null, pin: null}

  // ---- the cube: cube[p] is a 16 x 16 grid of cells, rebounds and assists folded at 15+;
  // two empty slices past PMAX so the small slices can run off the end
  var cube = d3.range(PMAX + 3).map(function(p){
    return d3.range(256).map(function(i){ return {pts: p, reb: Math.floor(i / 16), ast: i % 16, n: 0, games: []} })
  })
  var ptsN = cube.map(function(){ return 0 })
  games.forEach(function(d){
    var c = cube[d.pts][Math.min(d.reb, MAXV) * 16 + Math.min(d.ast, MAXV)]
    c.n++; c.games.push(d); ptsN[d.pts]++
  })
  var nMax = d3.max(cube, function(s){ return d3.max(s, function(c){ return c.n }) })
  var col = function(n){ return util.seq(Math.pow(n / nMax, 0.6) * 0.9 + 0.1) }
  var lab = function(v){ return v === MAXV ? '15+' : v }
  var cellAt = function(p, r, a){ return cube[p] && r >= 0 && r <= MAXV && a >= 0 && a <= MAXV ? cube[p][r * 16 + a] : null }
  var l1 = function(c, p, r, a){ return Math.abs(c.pts - p) + Math.abs(c.reb - r) + Math.abs(c.ast - a) }
  var isTarget = function(c){ return c.pts === T.pts && c.reb === T.reb && c.ast === T.ast }
  var byDate = function(a, b){ return a.d < b.d ? -1 : 1 }
  // games in the cells exactly k steps (L1) from a cell
  function ring(c, k){
    var out = []
    d3.range(-k, k + 1).forEach(function(dp){ d3.range(-k, k + 1).forEach(function(dr){ d3.range(-k, k + 1).forEach(function(da){
      if (Math.abs(dp) + Math.abs(dr) + Math.abs(da) !== k) return
      var o = cellAt(c.pts + dp, c.reb + dr, c.ast + da)
      if (o) out = out.concat(o.games)
    }) }) })
    return out.sort(byDate)
  }

  // ---- title sentence with the scrubbable number and the strip
  var head = sel.append('div.title.scrub-line')
  head.append('span').text('Rebounds and assists in his games with ')
  var numSel = head.append('span.scrub-num').at({tabindex: 0, title: 'drag, or use the arrow keys'}).text(state.pts)
  var stripSel = head.append('span.scrub-strip')
  head.append('span').text(' points')
  sel.append('div.sub').text('Cells count his games at that points total; the strip counts the hovered cell (7 / 7 at rest) at every total, so drag the number or run along it. Box: within 1 of 27/7/7. Rings: one step away. Dotted: two.')

  var dragScale = d3.scaleLinear().domain([0, (PMAX - PMIN) * 7]).range([PMIN, PMAX]).clamp(true)
  numSel.call(d3.drag()
    .subject(function(){ return {x: dragScale.invert(state.pts), y: 0} })
    .on('drag', function(){ setPts(Math.round(dragScale(d3.event.x))) }))
  numSel.on('keydown', function(){
    var k = d3.event.key
    if (k === 'ArrowLeft' || k === 'ArrowDown'){ setPts(state.pts - 1); d3.event.preventDefault() }
    if (k === 'ArrowRight' || k === 'ArrowUp'){ setPts(state.pts + 1); d3.event.preventDefault() }
  })

  // the strip: one rect per points value from his lowest to his highest total
  var nP = PMAX - PMIN + 1
  var sw = Math.min(7, Math.floor((W - 24) / nP)), sh = 14, gTop = 24, tickH = 14
  var stripW = nP * sw
  var stripSvg = stripSel.append('svg').at({width: stripW + 2, height: gTop + sh})
  var g = stripSvg.append('g').translate([1, gTop])
  var sx = d3.scaleLinear().domain([PMIN, PMAX + 1]).range([0, stripW])
  var stripRects = g.append('g').appendMany('rect.strip-rect', d3.range(PMIN, PMAX + 1))
    .at({x: function(p){ return sx(p) }, width: sw, height: sh})
  var ticks = [10, 20, 27, 30, 40, 50, 60].filter(function(p){ return p >= PMIN && p <= PMAX && (sw >= 7 || p !== 30) })
  g.appendMany('text.strip-tick', ticks)
    .at({x: function(p){ return sx(p) + sw / 2 }, y: sh + 10, textAnchor: 'middle'})
    .classed('target', function(p){ return p === T.pts }).text(function(p){ return p })
  var connector = g.append('path.connector').at({fill: 'none', stroke: util.NAVY, strokeWidth: 1.5, pointerEvents: 'none'})
  g.append('rect').at({x: -4, y: -gTop, width: stripW + 8, height: gTop + sh + tickH, fillOpacity: 0})
    .on('mousemove touchmove touchstart', function(){
      d3.event.preventDefault()
      setPts(Math.floor(sx.invert(d3.mouse(this)[0])))
    })

  function colorStrip(r, a){
    var m = Math.max(1, d3.max(d3.range(PMIN, PMAX + 1), function(p){ return cube[p][r * 16 + a].n }))
    stripRects.at({fill: function(p){ var n = cube[p][r * 16 + a].n; return n ? util.seq(0.25 + 0.75 * n / m) : '#e3e5e8' }})
  }
  function updateConnector(){
    var cx = sx(state.pts) + sw / 2
    var nr = numSel.node().getBoundingClientRect(), sr = stripSvg.node().getBoundingClientRect()
    var ox = sr.left + 1, oy = sr.top + gTop
    var sameLine = nr.bottom > oy - 2
    var d
    if (sameLine){
      var ey = Math.min(nr.top + nr.height / 2 - oy, -6)
      d = ['M', cx, 0, 'V', ey, 'H', nr.right - ox + 2].join(' ')
    } else {
      d = ['M', cx, 0, 'v', -gTop * 0.55, 'H', nr.left + nr.width / 2 - ox, 'V', nr.bottom - oy + 1].join(' ')
    }
    connector.at({d: d})
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if (connector.node()) updateConnector() })

  // ---- one slice: a rebounds x assists grid at a single points value
  function makeSlice(parent, cell, big){
    var size = cell * 16
    var margin = big ? {top: 24, right: 4, bottom: 30, left: 32} : {top: 18, right: 2, bottom: 16, left: isMobile ? 16 : 20}
    var c = d3.conventions({sel: parent, totalWidth: size + margin.left + margin.right, height: size, margin: margin})
    c.x = d3.scaleLinear().domain([0, 16]).range([0, size])
    c.y = d3.scaleLinear().domain([0, 16]).range([size, 0])
    c.svg.append('rect').at({width: size, height: size, fill: '#EAECED'})
    // the ggplot grid: a white line at every integer, under the cells, so the lattice reads on empty cells too
    c.svg.append('path.grid').at({
      d: d3.range(17).map(function(v){ return 'M' + c.x(v) + ',0V' + size + 'M0,' + c.y(v) + 'H' + size }).join(''),
      stroke: '#fff', strokeWidth: 1, fill: 'none'})
    var s = {c: c, cell: cell, size: size, big: big, p: null}

    s.cells = c.svg.appendMany('rect.cell', cube[T.pts])
      .at({x: function(d){ return c.x(d.ast) + 0.5 }, y: function(d){ return c.y(d.reb + 1) + 0.5 }, width: cell - 1, height: cell - 1})
    // hovered row and column bands
    s.bandR = c.svg.append('rect.band').at({x: 0, width: size, height: cell}).st({display: 'none'})
    s.bandC = c.svg.append('rect.band').at({y: 0, height: size, width: cell}).st({display: 'none'})

    // within-1 box and the 7/7 cell on every slice
    c.svg.append('rect').at({x: c.x(T.ast - 1), y: c.y(T.reb + 2), width: 3 * cell, height: 3 * cell, fill: 'none', stroke: '#333', strokeWidth: big ? 1.2 : 1})
    c.svg.append('rect').at({x: c.x(T.ast) + 0.5, y: c.y(T.reb + 1) + 0.5, width: cell - 1, height: cell - 1, fill: 'none', stroke: '#e63946', strokeWidth: big ? 2 : 1.5})
    if (big){
      s.nums = c.svg.appendMany('text.cell-num', cube[T.pts])
        .at({x: function(d){ return c.x(d.ast) + cell / 2 }, y: function(d){ return c.y(d.reb + 1) + cell / 2 + 3.5 }, textAnchor: 'middle'})
      s.rings = c.svg.append('g')
      // the callout sits in the title row; its leader runs down the gap between the 8 and 9
      // assist columns and turns in along the top of row 7 to the hole's corner
      s.annot = c.svg.append('g')
      var at = s.annot.append('text.annotation').text('27/7/7: 0 games')
        .at({x: size, y: -8, fontSize: 11.5, fill: '#e63946', textAnchor: 'end'})
      var tw = at.node().getComputedTextLength() || 92
      s.annot.append('path').at({d: ['M', size - tw - 5, -11.5, 'H', c.x(T.ast + 2), 'V', c.y(T.reb + 1), 'H', c.x(T.ast + 1) + 1].join(' '),
        fill: 'none', stroke: '#e63946', strokeWidth: 1})
    } else {
      s.hiNum = c.svg.append('text.cell-num.hi-num').at({textAnchor: 'middle'}).st({display: 'none'})
    }
    s.cross = c.svg.append('rect.cross').at({width: cell + 1, height: cell + 1}).st({display: 'none'})

    var tk = d3.range(16)
    s.xt = c.svg.appendMany('text.axis-tick', tk)
      .at({x: function(v){ return c.x(v) + cell / 2 }, y: size + 11, textAnchor: 'middle'}).text(lab)
    s.yt = c.svg.appendMany('text.axis-tick', tk)
      .at({x: -4, y: function(v){ return c.y(v + 1) + cell / 2 + 3.5 }, textAnchor: 'end'}).text(lab)
    if (big){
      c.svg.append('text.axis-label').text('assists →').at({x: size, y: size + 26, textAnchor: 'end'})
      c.svg.append('text.axis-label').text('rebounds ↑').at({x: -24, y: size / 2, textAnchor: 'middle', transform: 'rotate(-90 -24 ' + size / 2 + ')'})
    }
    s.title = c.svg.append('text.panel-title').at({x: 0, y: -8, fontSize: big ? 12.5 : 11})

    // one datum-free overlay takes the mouse and the finger; the cell comes from the position
    var touchedAt = 0
    function cellFrom(xy){
      var a = Math.floor(c.x.invert(xy[0])), r = Math.floor(c.y.invert(xy[1]))
      return cellAt(s.p, Math.max(0, Math.min(MAXV, r)), Math.max(0, Math.min(MAXV, a)))
    }
    c.svg.append('rect.overlay').at({width: size, height: size, fillOpacity: 0})
      .on('mousemove', function(){ var d = cellFrom(d3.mouse(this)); if (d && state.hover !== d){ state.hover = d; renderHi() } })
      .on('click', function(){
        d3.event.stopPropagation()
        if (Date.now() - touchedAt < 600) return            // the click a tap sends after touchstart
        var d = cellFrom(d3.mouse(this)); if (!d) return
        if (!big) setPts(s.p)
        state.pin = state.pin === d ? null : d; state.hover = d; renderHi()
      })
      .on('touchstart touchmove', function(){
        var t = d3.touches(this)[0]; if (!t) return
        touchedAt = Date.now()
        var d = cellFrom(t); if (!d || d === state.pin) return
        if (!big) setPts(s.p)
        state.pin = d; state.hover = null; renderHi()
      })
    c.svg.on('mouseleave', function(){ if (state.hover){ state.hover = null; renderHi() } })

    s.set = function(p){
      s.p = p
      var cells = cube[p]
      s.cells.data(cells).at({fill: function(d){ return d.n ? col(d.n) : 'transparent' }})
      if (big){
        s.nums.data(cells).text(function(d){ return d.n || '' }).classed('light', function(d){ return d.n / nMax > 0.5 })
        var one = cells.filter(function(d){ return d.n && l1(d, T.pts, T.reb, T.ast) === 1 })
        var two = cells.filter(function(d){ return d.n && l1(d, T.pts, T.reb, T.ast) === 2 })
        var rg = s.rings.selectAll('circle').data(one)
        rg.exit().remove()
        rg.enter().append('circle').merge(rg)
          .at({cx: function(d){ return c.x(d.ast) + cell / 2 }, cy: function(d){ return c.y(d.reb + 1) + cell / 2 }, r: cell * 0.44, fill: 'none', stroke: '#e63946', strokeWidth: 1.5})
        var dt = s.rings.selectAll('rect').data(two)
        dt.exit().remove()
        dt.enter().append('rect').merge(dt)
          .at({x: function(d){ return c.x(d.ast) + 1.5 }, y: function(d){ return c.y(d.reb + 1) + 1.5 }, width: cell - 3, height: cell - 3, fill: 'none', stroke: '#e63946', strokeWidth: 1, strokeDasharray: '1.5 2'})
        s.annot.st({display: p === T.pts ? '' : 'none'})
        s.title.text(p + ' points · ' + ptsN[p] + ' games')
      } else {
        s.title.text(p + ' pts · ' + ptsN[p])
      }
    }
    return s
  }

  // ---- layout: big slice beside the panel, four small slices in a row below
  var panelW = isMobile ? 0 : 300, gapW = 26
  var bigCell = isMobile ? Math.floor((W - 36) / 16) : Math.min(26, Math.floor((W - panelW - gapW - 36) / 16))
  var main = sel.append('div.voxel-main')
  var big = makeSlice(main.append('div.big'), bigCell, true)
  // the panel is as tall as the big slice whatever it lists; its game list scrolls inside, so
  // the small slices below never move
  var panel = main.append('div.side-panel').st({height: big.c.totalHeight + 'px'})

  var smallRow = sel.append('div.small-row')
  var perRow = isMobile ? 2 : 4, gapS = 14, spacerW = isMobile ? 0 : 44
  var pw = Math.floor((W - (perRow - 1) * gapS - spacerW) / perRow)
  var smallCell = Math.max(4, Math.floor((pw - (isMobile ? 18 : 22)) / 16))
  var spNum
  var smalls = [-2, -1, 1, 2].map(function(off, i){
    if (i === 2 && !isMobile){
      var sp = smallRow.append('div.spacer').st({width: spacerW + 'px', height: smallCell * 16 + 34 + 'px'})
      spNum = sp.append('div.sp-num')
      sp.append('div.sp-lab').text('above')
    }
    var s = makeSlice(smallRow.append('div'), smallCell, false)
    s.off = off
    return s
  })
  var slices = [big].concat(smalls)

  // ---- side panel: the hovered (or pinned, or at rest the 7/7) cell and its games. The header
  // is built once and its text updated; the lists below are keyed joins, so nothing is torn down
  var pHead = panel.append('div.p-head')
  var pLine = pHead.append('div.line')
  var pLineV = pLine.append('span')
  pLine.append('span.dim').text('pts / reb / ast')
  var pCount = pHead.append('div.count')
  var pCountV = pCount.append('span')
  pCount.append('small').text('in ' + d3.format(',')(N))
  var pHint = pHead.append('div.hint')
  var pHintT = pHint.append('span')
  var pBack = pHint.append('span')
  pBack.append('span').text(' · ')
  pBack.append('a.back').text('back to 27/7/7').on('click', function(){ d3.event.stopPropagation(); state.pin = state.hover = null; setPts(T.pts) })
  var pBody = panel.append('div.p-body')
  var lastCell = null
  var gameKey = function(d){ return d.d + d.op }
  var nGames = function(n){ return n + (n === 1 ? ' game' : ' games') }

  function gameRows(tbody, rows, ref){
    var tr = tbody.selectAll('tr').data(rows, gameKey)
    tr.exit().remove()
    var en = tr.enter().append('tr')
    en.append('td.date'); en.append('td.game'); en.append('td.num.line'); en.append('td.num.min')
    tr = en.merge(tr).order()
    tr.select('td.date').html(function(d){ return util.fmtDate(d.d) + (d.p ? '<span class="po">PO</span>' : '') })
    tr.select('td.game').text(function(d){ return d.tm + (d.h ? ' vs ' : ' @ ') + d.op + (d.wl ? ', ' + d.wl : '') })
    tr.select('td.line').html(function(d){
      return ['pts', 'reb', 'ast'].map(function(k){ return d[k] !== ref[k] ? '<b>' + d[k] + '</b>' : d[k] }).join('/')
    })
    tr.select('td.min').text(function(d){ return Math.round(d.mp) })
  }
  function renderPanel(cell, mode){
    pLineV.text(cell.pts + ' / ' + lab(cell.reb) + ' / ' + lab(cell.ast))
    pCount.classed('zero', !cell.n)
    pCountV.text(nGames(cell.n))
    pHint.classed('pinned', mode === 'pin')
    pHintT.text(mode === 'pin' ? (isMobile ? 'pinned · tap it again to release' : 'pinned · click it again to release')
      : mode === 'hover' ? 'click to pin' : isMobile ? 'tap a cell for its games' : 'hover a cell for its games, click to pin it')
    pBack.st({display: mode === 'pin' || state.pts !== T.pts ? '' : 'none'})

    var groups
    if (cell.n) groups = [{key: 'games', rows: cell.games.slice().sort(byDate)}]
    else {
      var one = ring(cell, 1), two = ring(cell, 2)
      groups = [
        {key: 'one', rows: one, label: nGames(one.length) + ' one step away' + (isTarget(cell) ? ', each off by one stat' : '')},
        {key: 'two', rows: two, label: nGames(two.length) + ' two steps away'},
      ]
    }
    var g = pBody.selectAll('div.group').data(groups, function(d){ return d.key })
    g.exit().remove()
    var ge = g.enter().append('div.group')
    ge.append('div.sub')
    var t = ge.append('table')
    t.append('thead').append('tr').appendMany('th', ['date', 'game', 'pts/reb/ast', 'min']).text(function(d){ return d }).classed('num', function(d, i){ return i >= 2 })
    t.append('tbody')
    g = ge.merge(g).order()
    g.select('.sub').text(function(d){ return d.label || '' }).st({display: function(d){ return d.label ? '' : 'none' }})
    g.select('table').st({display: function(d){ return d.rows.length ? '' : 'none' }})
    g.each(function(d){ gameRows(d3.select(this).select('tbody'), d.rows, cell) })
    if (cell !== lastCell) pBody.node().scrollTop = 0
    lastCell = cell
    moreBelow()
  }
  // a fade at the panel's foot while the list runs on below it
  function moreBelow(){
    var b = pBody.node()
    panel.classed('scrolls', b.scrollTop + b.clientHeight < b.scrollHeight - 2)
  }
  pBody.on('scroll', moreBelow)

  // ---- highlight: the hovered (or pinned) cell's column through every slice, its values on the axes
  function renderHi(){
    var h = state.hover || state.pin
    var r = h ? h.reb : T.reb, a = h ? h.ast : T.ast, on = !!h
    slices.forEach(function(s){
      // on the small slices only every fifth tick shows; any tick that would collide with the highlighted one steps aside
      s.xt.classed('hi', function(v){ return v === a })
        .classed('hide', function(v){ return v !== a && (s.big ? Math.abs(v - a) * s.cell < 22 : !(v % 5 === 0 && Math.abs(v - a) * s.cell >= 12)) })
      s.yt.classed('hi', function(v){ return v === r })
        .classed('hide', function(v){ return v !== r && !s.big && !(v % 5 === 0 && Math.abs(v - r) * s.cell >= 12) })
      s.cross.st({display: on ? '' : 'none'}).classed('pin', !state.hover && !!state.pin).at({x: s.c.x(a) - 0.5, y: s.c.y(r + 1) - 0.5})
      s.bandR.st({display: on ? '' : 'none'}).at({y: s.c.y(r + 1)})
      s.bandC.st({display: on ? '' : 'none'}).at({x: s.c.x(a)})
      if (!s.big){
        var n = cube[s.p][r * 16 + a].n
        s.hiNum.st({display: on && n ? '' : 'none'}).at({x: s.c.x(a) + s.cell / 2, y: s.c.y(r + 1) + s.cell / 2 + 3}).text(n)
      }
    })
    stripRects.classed('hi', function(p){ return on && p === h.pts && p !== state.pts })
    colorStrip(r, a)
    var mode = state.pin && (!state.hover || state.hover === state.pin) ? 'pin' : state.hover ? 'hover' : 'rest'
    renderPanel(h || cube[state.pts][T.reb * 16 + T.ast], mode)
  }
  d3.select('body').on('click.voxel', function(){
    if (!state.pin || panel.node().contains(d3.event.target)) return
    state.pin = null; renderHi()
  })

  function setPts(p){
    p = Math.max(PMIN, Math.min(PMAX, p))
    state.pts = p
    numSel.text(p)
    stripRects.classed('active', function(d){ return d === p }).filter(function(d){ return d === p }).raise()
    big.set(p)
    smalls.forEach(function(s){ s.set(p + s.off) })
    if (spNum) spNum.text(p)
    updateConnector()
    renderHi()
  }
  setPts(state.pts)
}
