// shared state: data, colours, formatters, tooltip
var COLORS = {
  NVDA: '#59a14f', PLTR: '#4e79a7', MU: '#f28e2b', TSLA: '#e15759', XOM: '#499894', CVX: '#86bcb6',
  LLY: '#b07aa1', NFLX: '#edc948', AMD: '#9c755f', INTC: '#d37295'
}
var OTHER = '#bdbdbd'
var parseDate = d3.timeParse('%Y-%m-%d')
var fmtDay = d3.timeFormat('%b %-d, %Y')
var fmtLong = d3.timeFormat('%B %-d, %Y')

function fmtPct(r){
  var p = r*100, a = Math.abs(p)
  var s = a < 10 ? d3.format('.1f')(a) : d3.format(',.0f')(a)
  if (s == '0.0') return '0%'
  return (p < 0 ? '−' : '+') + s + '%'
}

function init(raw){
  var dates = raw.dates.map(parseDate)
  var n = dates.length
  function prep(t, name, v, top){
    var arr = new Float64Array(n), first = -1
    v.forEach((x, i) => { arr[i] = x == null ? NaN : x; if (first < 0 && x != null) first = i })
    return {t, name, top, v: arr, first, color: COLORS[t] || OTHER, isSp: t == 'SP'}
  }
  var stocks = raw.stocks.map(d => prep(d.t, d.name, d.v, d.top))
  stocks.forEach((d, i) => d.idx = i)
  var sp = prep('SP', 'S&P 500', raw.sp, false)
  sp.color = '#000'

  window.S = {dates, n, stocks, sp, all: stocks.concat([sp]), hl: null, listeners: [], metric: 'tr'}
  d3.select('.last-date').text(fmtLong(dates[n - 1]))

  var tt = d3.select('.tooltip')
  S.showTip = function(html, ev){
    tt.html(html).classed('tooltip-hidden', false)
    var w = tt.node().offsetWidth, h = tt.node().offsetHeight
    var x = ev.pageX + 14, y = ev.pageY + 14
    if (x + w > window.scrollX + window.innerWidth - 8) x = ev.pageX - w - 14
    if (x < window.scrollX + 4) x = window.scrollX + 4
    if (ev.pointerType == 'touch') y = ev.pageY - h - 28
    tt.st({left: x, top: y})
  }
  S.hideTip = () => tt.classed('tooltip-hidden', true)

  // highlight one company across both charts
  S.highlight = function(d){
    if (S.hl == d) return
    S.hl = d
    S.listeners.forEach(f => f())
  }

  var lastW = 0
  function draw(){
    var w = d3.select('.page').node().clientWidth - 32
    if (w == lastW) return
    lastW = w
    S.listeners = []
    drawLines(d3.select('.c-lines .chart'), w)
    drawGrid(d3.select('.c-grid'), w)
  }
  draw()
  var timer
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(draw, 150) })
}
