// shared state: months, companies, colours, one hovered month across every chart, company toggles
// colours for the companies that held a top-ten seat for years; eras that never overlap may share a hue family
var COLORS = {
  pc20678: '#d62728', // Exxon
  pc20792: '#1f77b4', // GE
  pc20990: '#1d3557', // IBM
  pc20103: '#17becf', // AT&T
  pc20799: '#8c564b', // GM
  pc8048: '#0b6e4f',  // Microsoft
  pc21880: '#f2b701', // Walmart
  pc21018: '#e377c2', // J&J
  pc20606: '#9467bd', // DuPont
  pc21592: '#bcbd22', // Sears
  pc20626: '#ff7f0e', // Kodak
  pc21446: '#c49c94', // P&G
  pc21734: '#7f7f7f', // Texaco
  pc7: '#4d4d4d',     // Apple
  pc20440: '#006d6d', // Chevron
  pc45483: '#b8860b', // Google
  pc21188: '#9edae5', // Merck
  pc21398: '#8c6d31', // Philip Morris
  pc20191: '#e7969c', // Amoco
  pc15473: '#c51b7d', // Amazon
  pc54084: '#6f9fd8', // Meta
  pc20436: '#cc79a7', // JPMorgan
  pc20468: '#a50026', // Coca-Cola
  pc23101: '#fd8d3c', // Gulf Oil
  pc21394: '#6baed6', // Pfizer
  pc20483: '#393b79', // Citigroup
  pc2367: '#0072b2',  // Intel
  pc21576: '#969696', // Schlumberger
  pc137: '#de9ed6',   // AIG
  pc3151: '#e6550d',  // Bank of America
  pc21645: '#31a354', // AT&T Inc. (SBC)
  pc53453: '#e8495b', // Tesla
  pc16382: '#76b900', // Nvidia
  pc21945: '#843c39', // Xerox
  pc21305: '#bd9e39', // Wells Fargo
  pc22518: '#fdd0a2', // Shell Oil
  pc21795: '#525252', // U.S. Steel
  pc21211: '#3182bd', // Mobil
  pc21205: '#e6550d', // 3M
  pc20331: '#9c9ede', // Bristol-Myers
  pc21102: '#7b4fa0', // Eli Lilly
  pc53196: '#7f0000', // Broadcom
  pc10486: '#80cdc1', // Cisco
  pc20290: '#74c476', // BellSouth
  pc20750: '#2c7fb8', // Ford
  pc540: '#5e3c99',   // Berkshire
  pc52983: '#3f007d', // Visa
  pc7267: '#253494',  // UnitedHealth
  pc7065: '#f2c200',  // Micron
}
var OTHERS = ['#b5b5b5', '#cfcfcf', '#a3a3a3', '#c2c2c2']
var GREY = '#cfd2d6'
var parseMonth = d3.timeParse('%Y-%m')
var fmtMonth = d3.timeFormat('%b %Y')
var fmtP = (v, k) => v == null || isNaN(v) ? '–' : d3.format('.' + (k == null ? 1 : k) + 'f')(v*100) + '%'
var fmtPP = v => (v < 0 ? '−' : '+') + d3.format('.1f')(Math.abs(v*100))

function init(raw){
  var cos = raw.cos
  var k = 0
  Object.keys(cos).forEach(id => {
    var c = cos[id]
    c.id = id
    c.color = COLORS[id] || OTHERS[k++ % OTHERS.length]
    c.off = false
  })

  // one row per month, 1950-01..2026-11; kind = pre (before the index), thin (estimated or missing members) or null
  var M = []
  raw.pre.forEach(r => M.push({m: r[0], t1: r[1], t5: r[2], t10: r[3], t50: r[4], n25: r[5], n50: r[6], tot: r[7], top: r[8], kind: 'pre'}))
  raw.months.forEach(r => M.push({m: r[0], t1: r[1], t5: r[2], t10: r[3], t50: r[4], n25: r[5], n50: r[6], cov: r[7], tot: r[8], n: r[9],
    top: raw.top10[r[0]], kind: r[7] < .97 || r[9] < 495 ? 'thin' : null}))
  M.forEach((d, i) => { d.i = i; d.date = parseMonth(d.m) })
  var last = M.length - 1

  window.S = {M, cos, years: raw.years, hover: null, listeners: []}
  S.co = id => cos[id]
  S.idx = new Map(M.map(d => [d.m, d.i]))

  // the hovered month, shared by every chart; null = the latest month, cursor hidden
  S.setHover = function(i){
    if (S.hover === i) return
    S.hover = i
    S.listeners.forEach(f => f.hover && f.hover())
  }
  S.cur = () => M[S.hover == null ? last : S.hover]

  S.toggle = function(id){
    cos[id].off = !cos[id].off
    S.listeners.forEach(f => f.toggle && f.toggle())
  }
  S.reset = function(){
    Object.values(cos).forEach(c => c.off = false)
    S.listeners.forEach(f => f.toggle && f.toggle())
  }

  var lastW = 0
  function draw(){
    var w = d3.select('.page').node().clientWidth - 32
    var wide = Math.min(window.innerWidth - (w < 600 ? 32 : 48), 1200)
    if (w == lastW && wide == S.wide) return
    lastW = w; S.wide = wide
    S.listeners = []
    S.isPhone = wide < 600
    d3.selectAll('.page .chart, .page .readout, .c-stack .key, .c-share .controls, .page .flag-note')
      .st({width: wide + 'px', marginLeft: (w - wide)/2 + 'px'})
    // every time chart shares one x scale and margins, so their months line up
    S.m = {left: S.isPhone ? 30 : 40, right: S.isPhone ? 52 : 118, top: 14, bottom: 22}
    S.width = wide - S.m.left - S.m.right
    S.x = d3.scaleTime().domain([new Date(1950, 0, 1), new Date(2027, 0, 1)]).range([0, S.width])
    drawShare(d3.select('.c-share'))
    drawStack(d3.select('.c-stack'))
    drawCount(d3.select('.c-count'))
    drawReturns(d3.select('.c-returns'))
    S.listeners.forEach(f => { f.hover && f.hover(); f.toggle && f.toggle() })
  }
  draw()
  var timer
  window.addEventListener('resize', () => { clearTimeout(timer); timer = setTimeout(draw, 150) })
}

// a time chart frame: svg, grey panel, y grid, x axis, hatched pre/thin months, and a hover overlay
function frame(sel, height, y, yTicks, yFmt){
  var m = S.m, width = S.width, x = S.x
  sel.html('')
  var svgEl = sel.append('svg').at({width: width + m.left + m.right, height: height + m.top + m.bottom})
  var defs = svgEl.append('defs')
  var pat = defs.append('pattern').at({id: 'hatch-' + sel.node().parentNode.className, width: 5, height: 5})
    .attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(-45)')
  pat.append('rect').at({width: 5, height: 5, fill: '#EAECED'})
  pat.append('rect').at({width: 1.4, height: 5, fill: '#c3c7cc'})
  var svg = svgEl.append('g').translate([m.left, m.top])
  svg.append('rect').at({width, height, fill: '#EAECED'})

  // hatched runs of months
  var runs = []
  S.M.forEach(d => {
    var r = runs[runs.length - 1]
    if (d.kind && r && r.kind == d.kind && r.b == d.i - 1) r.b = d.i
    else if (d.kind) runs.push({kind: d.kind, a: d.i, b: d.i})
  })
  svg.appendMany('rect', runs).at({
    x: d => x(S.M[d.a].date), width: d => Math.max(1.5, x(d3.timeMonth.offset(S.M[d.b].date, 1)) - x(S.M[d.a].date)),
    height, fill: 'url(#' + pat.attr('id') + ')'
  })

  var yg = svg.append('g.axis').appendMany('g', yTicks).translate(d => [0, y(d)])
  yg.append('path').at({d: 'M0,0H' + width, stroke: '#fff', strokeWidth: d => d == 0 ? 1.6 : 1})
  yg.append('text').at({x: -5, dy: '.33em', textAnchor: 'end'}).text(yFmt)
  var xa = svg.append('g.axis').translate([0, height])
    .call(d3.axisBottom(x).ticks(d3.timeYear.every(S.isPhone ? 20 : 10)).tickSize(0).tickPadding(6))
  xa.selectAll('.tick').append('path').at({d: 'M0,0V' + -height, stroke: '#fff'})
  xa.select('.domain').remove()

  var cursor = svg.append('path').at({stroke: '#000', strokeWidth: 1, 'pointer-events': 'none'})
  return {svg, svgEl, width, height, x, y, cursor, runs}
}

// hover on a time chart moves the shared month; shift freezes it
function hoverOverlay(c, extra){
  var x = c.x
  var dates = S.M.map(d => d.date)
  function idx(px){
    var i = d3.bisectRight(dates, x.invert(px)) - 1
    return Math.max(0, Math.min(S.M.length - 1, i))
  }
  var ov = c.svg.append('rect').at({width: c.width, height: c.height + 4, fill: 'rgba(0,0,0,0)'}).st({cursor: 'crosshair'})
  ov.on('pointermove', function(){
    var ev = d3.event
    if (ev.shiftKey) return
    var p = d3.mouse(this)
    S.setHover(idx(p[0]))
    if (extra) extra(p, ev)
  })
  .on('pointerdown', function(){
    var p = d3.mouse(this)
    S.setHover(idx(p[0]))
    if (extra) extra(p, d3.event)
  })
  .on('pointerleave', function(){
    var ev = d3.event
    if (ev.shiftKey || ev.pointerType == 'touch') return
    S.setHover(null)
    if (extra) extra(null, ev)
  })
  return ov
}
