// shared state: data, colours, formatters, tooltip
// one colour per company; the strongest, most separated ones go to the companies that own most of the square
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

  window.S = {dates, n, stocks, sp, all: stocks.concat([sp]), hl: null, listeners: [], metric: (location.search.match(/metric=(ex|al)/) || [0, 'tr'])[1]}  // ?metric=ex or al: the other two shadings
  d3.select('.last-date').text(fmtLong(dates[n - 1]))

  var tt = d3.select('.tooltip')
  S.showTip = function(html, ev){
    tt.html(html).classed('tooltip-hidden', false).classed('tip-fixed', false)
    var w = tt.node().offsetWidth, h = tt.node().offsetHeight
    var x = ev.pageX + 14, y = ev.pageY + 14
    if (x + w > window.scrollX + window.innerWidth - 8) x = ev.pageX - w - 14
    if (x < window.scrollX + 4) x = window.scrollX + 4
    if (ev.pointerType == 'touch') y = ev.pageY - h - 28
    tt.st({left: x, top: y})
  }
  // a tooltip pinned to a fixed spot (page coordinates of its corner; ax/ay 0 = left/top, 1 = right/bottom)
  S.showTipAt = function(html, x, y, ax, ay){
    tt.html(html).classed('tooltip-hidden', false).classed('tip-fixed', true)
    var w = tt.node().offsetWidth, h = tt.node().offsetHeight
    tt.st({left: x - ax*w, top: y - ay*h})
  }
  // a one-line hint over a chart that fades out on its own (absolutely placed, so nothing moves)
  S.flashHint = function(el){
    el.classed('on', true)
    clearTimeout(el.node().timer)
    el.node().timer = setTimeout(() => el.classed('on', false), 1400)
  }
  S.hideTip = () => tt.classed('tooltip-hidden', true)

  // highlight one company across both charts
  S.highlight = function(d){
    if (S.hl == d) return
    S.hl = d
    S.listeners.forEach(f => f())
  }

  // companies taken out of the competition, kept in the URL hash (#off=NVDA,PLTR)
  var hashOff = (location.hash.match(/off=([^&]*)/) || [])[1]
  S.off = new Set(hashOff ? decodeURIComponent(hashOff).split(',') : [])
  stocks.forEach(s => s.off = S.off.has(s.t))
  S.toggle = function(s, val){
    s.off = val == null ? !s.off : val
    S.off = new Set(stocks.filter(d => d.off).map(d => d.t))
    history.replaceState(null, '', S.off.size ? '#off=' + [...S.off].join(',') : location.pathname + location.search)
    if (S.onToggle) S.onToggle()
    S.listeners.forEach(f => f())
  }

  var lastW = 0, lastH = 0
  function draw(){
    var w = d3.select('.page').node().clientWidth - 32
    // the charts break out of the text column, up to 1,800 px wide
    var wide = Math.min(window.innerWidth - (w < 600 ? 32 : 48), 1800)
    // desktop also refits to the window height; phones only on width, since their height
    // changes as the address bar hides while scrolling
    var h = w < 600 ? 0 : window.innerHeight
    if (w == lastW && wide == S.wide && h == lastH) return
    lastW = w; lastH = h; S.wide = wide
    S.listeners = []
    d3.selectAll('.c-lines, .c-grid .gwrap').st({width: wide + 'px', marginLeft: (w - wide)/2 + 'px'})
    drawLines(d3.select('.c-lines .chart'), wide)
    drawGrid(d3.select('.c-grid'), wide)
  }
  draw()
  var timer
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(draw, 150) })
}
