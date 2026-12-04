// shared state: data, sets of companies, colours, formatters, tooltip
// the original 41 keep their fixed colours; in the bigger sets the companies that own most of the square get the
// distinct ones (picked in draw-grid.js) and the rest share a few muted tones
var COLORS = {
  NVDA: '#2ca02c', PLTR: '#1f77b4', MU: '#ff7f0e', TSLA: '#d62728', XOM: '#17becf', LLY: '#9467bd',
  PYPL: '#8c564b', INTC: '#e377c2', ADBE: '#bcbd22', PFE: '#98df8a', UNH: '#393b79',
  NFLX: '#f2c200', AMD: '#ff9896', CVX: '#006d6d', META: '#aec7e8', AVGO: '#7f0000', ORCL: '#ffbb78',
  BAC: '#c5b0d5', MRK: '#9edae5', VZ: '#dbdb8d', CRM: '#f7b6d2',
  GOOGL: '#b8860b', AAPL: '#5a5a5a', MSFT: '#0b6e4f', AMZN: '#c51b7d', SPCX: '#2b2b6b', ANT: '#d9822b',
  'BRK-B': '#5e3c99', WMT: '#0072b2', JPM: '#cc79a7', V: '#3f007d', JNJ: '#b2182b', MA: '#e66101',
  ABBV: '#35978f', COST: '#a6611a', CSCO: '#80cdc1', HD: '#f46d43', PG: '#66bd63', KO: '#a50026',
  DIS: '#313695', PEP: '#4575b4'
}
var PALETTE = ['#2ca02c', '#d62728', '#1f77b4', '#ff7f0e', '#9467bd', '#17becf', '#8c564b', '#e377c2', '#bcbd22', '#393b79',
  '#f2c200', '#006d6d', '#7f0000', '#c51b7d', '#0072b2', '#a6611a', '#35978f', '#5e3c99', '#b8860b', '#e66101', '#313695', '#66bd63']
var MUTED = ['#c9c3b8', '#b9c2c9', '#cdbfc8', '#c0cbbd', '#d2c9b0', '#bcc0d3']
var OTHER = '#bdbdbd'
var SETS = [{key: '41', label: 'Biggest 41'}, {key: '100', label: 'Top 100'}, {key: '500', label: 'S&P 500'}]
var parseDate = d3.timeParse('%Y-%m-%d')
var fmtDay = d3.timeFormat('%b %-d, %Y')
var fmtLong = d3.timeFormat('%B %-d, %Y')

function fmtPct(r){
  var p = r*100, a = Math.abs(p)
  var s = a < 10 ? d3.format('.1f')(a) : d3.format(',.0f')(a)
  if (s == '0.0') return '0%'
  return (p < 0 ? '−' : '+') + s + '%'
}

// data-all.json: dates, names, membership intervals; data-all.bin.gz: per stock (and the S&P 500 last) the log
// total-return index in steps of 1/q, delta-coded Int16 (-32768 = no data), then each day's 100 largest members
function loadData(){
  var bin = fetch('data-all.bin.gz?v=20261204t').then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
  return Promise.all([fetch('data-all.json?v=20261204t').then(r => r.json()), bin])
}

function init([meta, buf]){
  var dates = meta.dates.map(parseDate), n = dates.length, ns = meta.ns, Q = meta.q
  var i16 = new Int16Array(buf, 0, (ns + 1)*n), top = new Uint16Array(buf, (ns + 1)*n*2, n*meta.top100)
  function series(j){
    var v = new Float64Array(n), q = 0, first = -1
    for (var i = 0; i < n; i++){
      var d = i16[j*n + i]
      if (d == -32768){ v[i] = NaN; continue }
      q += d; v[i] = Math.exp(q/Q)
      if (first < 0) first = i
    }
    return {v, first}
  }
  var stocks = meta.stocks.map((m, j) => {
    var s = series(j)
    return {t: m.t, name: m.name, b41: m.b41, top: m.top, m: m.m, exit: m.exit, last: m.last, lastIdx: m.last ? meta.dates.indexOf(m.last) : n - 1, v: s.v, first: s.first, idx: j, color: COLORS[m.t] || OTHER, isSp: false}
  })
  var spS = series(ns)
  var sp = {t: 'SP', name: 'S&P 500', v: spS.v, first: 0, color: '#000', isSp: true}

  var mode = (location.hash.match(/set=(41|100|500)/) || [0, '41'])[1]
  window.S = {rule: /rule=end/.test(location.hash) ? 'end' : 'until', dates, n, stocks, sp, all: stocks.concat([sp]), hl: null, pin: null, listeners: [], top, topN: meta.top100, mode,
              metric: (location.search.match(/metric=(ex|al)/) || [0, 'tr'])[1]}  // ?metric=ex or al: the other two shadings
  d3.select('.last-date').text(fmtLong(dates[n - 1]))

  // which companies can be bought on each day in the current set: E[day*ns + j]
  S.setMode = function(m){
    S.mode = m
    var E = S.E = new Uint8Array(n*ns), K = 0
    if (m == '41') stocks.forEach((s, j) => { if (s.b41) for (var i = Math.max(0, s.first); i < n; i++) E[i*ns + j] = 1 })
    else if (m == '500') stocks.forEach((s, j) => s.m.forEach(iv => { for (var i = iv[0]; i <= iv[1]; i++) E[i*ns + j] = 1 }))
    else for (var i = 0; i < n; i++) for (var k = 0; k < S.topN; k++) E[i*ns + top[i*S.topN + k]] = 1
    // stocks that ever count in this set, and how far into the (ordered) list the shader has to loop
    S.inSet = stocks.map((s, j) => { for (var i = 0; i < n; i++) if (E[i*ns + j]) return true; return false })
    S.inSet.forEach((v, j) => { if (v) K = j + 1 })
    S.nLoop = K
    S.setStocks = stocks.filter((s, j) => S.inSet[j])
    // colours: the 41 keep theirs; in the bigger sets the 20 biggest owners of the full square get distinct ones
    S.owners = meta.owners[m]
    if (m == '41') stocks.forEach(s => s.color = COLORS[s.t] || OTHER)
    else {
      var used = new Set(), own = S.owners.slice(0, 20).map(d => d[0])
      stocks.forEach((s, j) => s.color = MUTED[j % MUTED.length])
      own.forEach(t => { var c = COLORS[t]; if (c && !used.has(c)){ used.add(c); stocks.find(s => s.t == t).color = c } })
      var pal = PALETTE.filter(c => !used.has(c))
      own.forEach(t => { var s = stocks.find(s => s.t == t); if (!COLORS[t] || s.color != COLORS[t]) s.color = pal.shift() })
    }
    S.bright = new Set(m == '41' ? stocks.filter(s => s.b41).map(s => s.t) : S.owners.slice(0, 20).map(d => d[0]))
  }
  // bought while in the set; by default also still trading on the sell day (rule 'end' holds the dead to the end)
  S.elig = (s, a, b) => S.E[a*ns + s.idx] && !s.off && (S.rule == 'end' || b == null || b <= s.lastIdx)
  S.setMode(mode)

  var tt = d3.select('.tooltip')
  S.showTip = function(html, ev){
    tt.html(html).classed('tooltip-hidden', false).classed('tip-fixed', false)
    var w = tt.node().offsetWidth, h = tt.node().offsetHeight
    var x = ev.pageX + 14, y = ev.pageY + 14
    if (x + w > window.scrollX + window.innerWidth - 8) x = ev.pageX - w - 14
    if (x < window.scrollX + 4) x = window.scrollX + 4
    if (ev.pointerType == 'touch') y = ev.pageY - h - 28
    tt.st({left: 0, top: 0, transform: 'translate(' + x + 'px,' + y + 'px)'})
  }
  // a tooltip pinned to a fixed spot (page coordinates of its corner; ax/ay 0 = left/top, 1 = right/bottom)
  S.showTipAt = function(html, x, y, ax, ay){
    tt.html(html).classed('tooltip-hidden', false).classed('tip-fixed', true)
    var w = tt.node().offsetWidth, h = tt.node().offsetHeight
    tt.st({left: 0, top: 0, transform: 'translate(' + (x - ax*w) + 'px,' + (y - ay*h) + 'px)'})
  }
  // a one-line hint over a chart that fades out on its own (absolutely placed, so nothing moves)
  S.flashHint = function(el){
    el.classed('on', true)
    clearTimeout(el.node().timer)
    el.node().timer = setTimeout(() => el.classed('on', false), 1400)
  }
  S.hideTip = () => tt.classed('tooltip-hidden', true)

  // highlight one company across both charts; a company picked in the search box stays highlighted
  S.highlight = function(d){
    if (d == null) d = S.pin
    if (S.hl == d) return
    S.hl = d
    S.listeners.forEach(f => f())
  }

  // companies taken out of the competition and the set, kept in the URL hash (#set=500&off=NVDA,PLTR)
  var hashOff = (location.hash.match(/off=([^&]*)/) || [])[1]
  S.off = new Set(hashOff ? decodeURIComponent(hashOff).split(',') : [])
  stocks.forEach(s => s.off = S.off.has(s.t))
  function writeHash(){
    var h = [S.mode != '41' ? 'set=' + S.mode : '', S.rule == 'end' ? 'rule=end' : '', S.off.size ? 'off=' + [...S.off].join(',') : ''].filter(d => d).join('&')
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search)
  }
  S.toggle = function(s, val){
    s.off = val == null ? !s.off : val
    S.off = new Set(stocks.filter(d => d.off).map(d => d.t))
    writeHash()
    if (S.onToggle) S.onToggle()
    S.listeners.forEach(f => f())
  }
  S.setRule = function(r){
    if (r == S.rule) return
    S.rule = r; writeHash()
    d3.selectAll('.rule button').classed('on', d => d.key == S.rule)
    S.listeners.forEach(f => f())
  }
  S.writeHash = writeHash
  S.switchMode = function(m){
    if (m == S.mode) return
    S.setMode(m); writeHash()
    S.redrawAll()
  }

  var lastW = 0, lastH = 0
  function draw(){
    var W = window.innerWidth, H = window.innerHeight
    if (W == lastW && H == lastH) return
    lastW = W; lastH = H
    S.listeners = []
    layout(W, H)
    drawTools()
    drawLines(d3.select('.c-lines .chart'), S.stripW)
    drawGrid(d3.select('.c-grid'), S.gridW)
  }
  S.redrawAll = () => { lastW = -1; draw() }
  draw()
  var timer
  // phones only refit on width: their height changes as the address bar hides while scrolling
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(() => { if (S.isPhone && window.innerWidth == lastW) return; draw() }, 150) })
}

// the square gets as big as the window allows: beside a left column (strip, search, notes) on wide or short
// screens, under the strip on tall or narrow ones. Decided on load and resize only.
function layout(W, H){
  var pageW = Math.min(W, 2600) - 32, isPhone = W < 600
  S.isPhone = isPhone
  var mgV = 22 + 36 + 26, mgH = (isPhone ? 40 : 66) + 10   // the square's axis margins and its title
  var stripAbove = isPhone ? 205 : 245, panelMin = 300
  var sideLeft = Math.min(H - mgV - 8, pageW - panelMin - mgH - 16)
  var sideAbove = Math.min(pageW - mgH, Math.max(isPhone ? 240 : 420, H - stripAbove - mgV - 8))
  var left = !isPhone && W >= 900 && sideLeft >= sideAbove
  var side = Math.floor(Math.min(1800, left ? sideLeft : sideAbove))
  var main = d3.select('.main').classed('left', left).classed('above', !left)
  var panelW = left ? Math.min(560, pageW - side - mgH - 16) : pageW
  var used = left ? panelW + 16 + side + mgH : pageW
  main.st({width: used + 'px', marginLeft: Math.round((d3.select('.page').node().clientWidth - 32 - used)/2) + 'px'})
  d3.select('.panel').st({width: panelW + 'px'})
  // the notes go in the left column, or under the square
  var notes = d3.select('.notes').node()
  ;(left ? d3.select('.panel') : d3.select('.main')).node().appendChild(notes)
  S.left = left; S.side = side; S.stripW = panelW; S.gridW = left ? side + mgH : pageW
}

// set buttons, search box and the row of companies taken out
function drawTools(){
  var tools = d3.select('.tools')
  var sets = tools.select('.sets')
  if (!sets.selectAll('button').size()) sets.appendMany('button', SETS).text(d => d.label).on('click', d => S.switchMode(d.key))
  sets.selectAll('button').classed('on', d => d.key == S.mode)
  var rule = tools.select('.rule')
  if (!rule.selectAll('button').size()){
    rule.append('span.rlab').text('Count companies that died:')
    rule.appendMany('button', [{key: 'until', label: 'until they left'}, {key: 'end', label: 'to the end'}]).text(d => d.label).on('click', d => S.setRule(d.key))
  }
  rule.selectAll('button').classed('on', d => d.key == S.rule)

  var input = tools.select('input.search'), list = tools.select('.slist'), act = tools.select('.sact')
  var matches = [], cur = -1
  function find(q){
    q = q.trim().toLowerCase()
    if (!q) return []
    var score = s => s.t.toLowerCase() == q ? 0 : s.t.toLowerCase().startsWith(q) ? 1 : s.name.toLowerCase().startsWith(q) ? 2 : s.name.toLowerCase().includes(' ' + q) ? 3 : s.name.toLowerCase().includes(q) ? 4 : 9
    return S.setStocks.map(s => [score(s), s]).filter(d => d[0] < 9).sort((a, b) => a[0] - b[0] || a[1].t.localeCompare(b[1].t)).slice(0, 8).map(d => d[1])
  }
  function showList(){
    list.html('').st({display: matches.length ? null : 'none'})
    list.appendMany('div.sitem', matches).classed('cur', (d, i) => i == cur)
      .html(d => '<span class="sw" style="background:' + d.color + '"></span><b>' + d.t + '</b> ' + d.name)
      .on('pointerdown', d => { d3.event.preventDefault(); pick(d) })
  }
  function pick(s){
    S.pin = s; input.property('value', s.t + ' · ' + s.name); matches = []; showList()
    S.hl = null; S.highlight(s); drawAct()
  }
  function clear(){
    S.pin = null; input.property('value', ''); matches = []; showList(); S.highlight(null); drawAct()
  }
  function drawAct(){
    act.text(S.pin ? (S.pin.off ? 'put back' : 'take out') : 'take out').st({visibility: S.pin ? 'visible' : 'hidden'})
  }
  input.on('input', () => { matches = find(input.property('value')); cur = matches.length ? 0 : -1; showList() })
    .on('keydown', () => {
      var k = d3.event.key
      if (k == 'ArrowDown' || k == 'ArrowUp'){ d3.event.preventDefault(); cur = Math.max(0, Math.min(matches.length - 1, cur + (k == 'ArrowDown' ? 1 : -1))); showList() }
      else if (k == 'Enter' && matches[cur]) pick(matches[cur])
      else if (k == 'Escape'){ clear(); input.node().blur() }
    })
    .on('focus', () => { if (S.pin) input.node().select() })
    .on('blur', () => { matches = []; showList(); if (S.pin) input.property('value', S.pin.t + ' · ' + S.pin.name) })
  act.on('click', () => { if (S.pin) S.toggle(S.pin) })
  S.clearSearch = clear
  if (S.pin && !S.inSet[S.pin.idx]) clear()
  drawAct()

  function drawChips(){
    var off = S.stocks.filter(s => s.off)
    var chips = tools.select('.chips').html('')
    chips.append('span.clabel').text(off.length ? 'Out:' : '')
    chips.appendMany('button.chip', off).text(d => d.t + ' ×').attr('title', d => 'Put ' + d.name + ' back')
      .on('click', d => S.toggle(d, false))
      .on('pointerenter', d => { if (d3.event.pointerType != 'touch') S.highlight(d) })
      .on('pointerleave', () => S.highlight(null))
    if (off.length > 1) chips.append('button.chip.all').text('all back').on('click', () => { S.stocks.forEach(s => s.off = false); S.toggle(S.stocks[0], false) })
    drawAct()
  }
  S.listeners.push(drawChips)
  drawChips()
}
