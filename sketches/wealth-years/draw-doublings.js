// households (or returns) over dollars, by size on a log axis; bar height = amount per doubling, so area is honest
function drawDoublings(sel, d, isW){
  var W = sel.node().offsetWidth, narrow = W < 520
  var margin = {left: 44, right: 14}, width = W - margin.left - margin.right
  var top = 46, h = narrow ? 190 : 220, gap = 34, hAll = h*2 + gap
  var unit = isW ? 'Households' : 'Returns', topClass = 2 // doublings drawn for the open-ended class
  var B = d.buckets.map((b, i) => {
    var n = isW ? b.scf[0] + b.forbes[0] : b.n, sum = isW ? b.scf[1] + b.forbes[1] : b.sum
    return {...b, n, sum, low: i == 0, x0: b.lo, x1: b.hi || b.lo*2**topClass}
  })
  var body = B.slice(1), N = isW ? d.n : d.nBars, S = isW ? d.total : d.totalBars
  var usd = v => v >= 1e9 ? '$' + +(v/1e9).toFixed(1) + 'B' : v >= 1e6 ? '$' + +(v/1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M' : '$' + Math.round(v/1e3) + 'K'
  var T = v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) >= 1e12 ? (Math.abs(v)/1e12).toFixed(1) + 'T' : Math.round(Math.abs(v)/1e9) + 'B')
  var cnt = v => v >= 1e6 ? (v/1e6).toFixed(1) + 'M' : v >= 1e4 ? Math.round(v/1e3) + 'K' : v >= 1e3 ? (v/1e3).toFixed(1) + 'K' : Math.round(v) + ''
  var pct = v => (v < 0 ? '−' : '') + Math.abs(v*100).toFixed(1) + '%'

  var ro = sel.append('div.readout.four')
  var slots = [isW ? 'Net worth' : 'Income', unit, 'Total', 'Share'].map(n => { var s = ro.append('div'); s.append('span').text(n); return s.append('b') })

  var svg = sel.append('svg').at({width: W, height: top + hAll + 40}).append('g').translate([margin.left, top])
  var nDbl = Math.log2(body[body.length - 1].x1/body[0].x0), lowW = (width - 8)/(nDbl + 1) // left bucket is one doubling wide
  var x = d3.scaleLog().domain([body[0].x0, body[body.length - 1].x1]).range([lowW + 8, width])
  var dbl = b => Math.log2(b.x1/b.x0)
  body.forEach(b => { b.px = x(b.x0); b.pw = x(b.x1) - x(b.x0) })
  B[0].px = 0; B[0].pw = lowW
  var per = b => b.low ? 1 : 1/dbl(b)

  var ranges = d.ranges.map((r, i) => ({...r, a: i ? x(r.cut) : 0, b: i < 6 ? x(d.ranges[i + 1].cut) : width}))
  var ticks = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11].filter(v => v > x.domain()[0] && v <= x.domain()[1])
  var tl = v => v >= 1e9 ? '$' + v/1e9 + 'B' : v >= 1e6 ? '$' + v/1e6 + 'M' : '$' + v/1e3 + 'K'

  // ranges: alternating bands with percentile marks on top
  svg.appendMany('text', ranges.slice(1)).text(r => +(r.p*100).toFixed(3) + (narrow ? '' : 'th'))
    .at({x: r => r.a, y: (r, i) => i % 2 ? -22 : -8, textAnchor: 'middle'}).st({fontSize: narrow ? 10 : 11, fontWeight: 600})
  svg.append('text.axis-title').text('Percentile').at({x: -margin.left, y: -8})

  ;['n', 'sum'].forEach((k, j) => {
    var g = svg.append('g').translate([0, j*(h + gap)])
    var max = d3.max(B, b => b[k]*per(b)), min = Math.min(0, d3.min(B, b => b[k]*per(b)))
    var y = d3.scaleLinear().domain([min*1.5, max*(narrow && !isW ? 1.22 : 1.08)]).range([h, 0])
    g.append('rect').at({width, height: h, fill: '#EAECED'})
    g.appendMany('rect', ranges.filter((r, i) => i % 2)).at({x: r => r.a, width: r => r.b - r.a, height: h, fill: '#dde1e4'})
    var yT = y.ticks(4).filter(v => v >= 0)
    g.appendMany('path', yT).at({d: v => `M0,${y(v)}H${width}`, stroke: '#fff'})
    g.appendMany('path', ranges.slice(1)).at({d: (r, i) => `M${r.a},${j ? 0 : i % 2 ? -18 : -4}V${h}`, stroke: '#888', strokeWidth: .75})
    var ax = g.append('g.axis')
    ax.appendMany('text', yT).text(v => k == 'n' ? (v ? v/1e6 + 'M' : '0') : v ? '$' + v/1e12 + 'T' : '$0').at({x: -6, y: v => y(v), dy: '.33em', textAnchor: 'end'})
    var t = (k == 'n' ? unit : 'Total ' + (isW ? 'net worth' : 'income')) + (isW ? '' : ' per doubling')
    g.append('text.halo').text(t).at({x: 6, y: 15}).st({fontWeight: 600})
    var bar = (sub, val, base, fill) => g.appendMany('rect.' + sub, B).at({x: b => b.px + .5, width: b => Math.max(1, b.pw - 1), fill,
      y: b => y(Math.max(0, base(b) + val(b))*per(b)), height: b => Math.abs(y(val(b)*per(b)) - y(0))})
    var i = k == 'n' ? 0 : 1
    bar('bar-' + k, b => isW ? b.scf[i] : b[k], b => 0, '#1d3557')
    if (isW) bar('forbes-' + k, b => b.forbes[i], b => b.scf[i], '#e07b39')
    if (k == 'n') g.appendMany('text.halo', body.filter(b => b.x0 >= d.ranges[4].cut*.6)).text(b => cnt(b.n)).at({transform: b => `translate(${b.px + b.pw/2 + 4},${y(b.n*per(b)) - 5}) rotate(-90)`}).st({fontSize: 11})
    if (j){
      ax.appendMany('text', narrow && isW ? ticks.filter((v, i) => i % 2) : ticks).text(tl).at({x: v => x(v), y: h + 16, textAnchor: 'middle'})
      ax.append('text').text(narrow ? '<' + tl(B[0].hi) : 'Under ' + tl(B[0].hi)).at({x: narrow ? -14 : -30, y: h + 16})
      ax.append('text').text((isW ? 'Net worth' : 'Income') + ' (log scale)').at({x: width/2, y: h + 34, textAnchor: 'middle'})
    }
    if (isW && !j){
      g.append('path').at({d: `M${x(d.splice)},${h*.42}V${h}`, stroke: '#c05f20', strokeDasharray: '3 2'})
      g.append('text.halo').text(narrow ? 'Forbes 400' : 'Forbes 400, $3.8B and up').at({x: narrow ? width - 4 : x(d.splice) - 2, y: h*.42 - 6, textAnchor: narrow ? 'end' : 'start'}).st({fill: '#c05f20'})
    }
  })

  // every range as a row
  var share = v => pct(v/d.total)
  var tb = sel.append('table.ranges')
  tb.append('tr').appendMany('th', ['Range', 'Starts at', unit, 'Total', 'Share']).text(s => s)
  var tr = tb.appendMany('tr', ranges)
  tr.appendMany('td', (r, i) => [r.name, i ? usd(r.cut) : '–', cnt(r.n), T(r.sum), share(r.sum)]).text(s => s)

  var hl = svg.append('rect').at({height: hAll, fill: '#000'}).st({opacity: 0, pointerEvents: 'none'})
  function show(mx){
    var b = B.find(b => mx < b.px + b.pw + (b.low ? 4 : 0)) || B[B.length - 1]
    hl.at({x: b.px, width: b.pw}).st({opacity: .16})
    var vals = [b.low ? (isW ? 'Under $1K or debt' : 'Under $5K or loss') : b.hi ? usd(b.lo) + '–' + usd(b.hi) : usd(b.lo) + ' and up', cnt(b.n), T(b.sum), pct(b.sum/S)]
    vals.forEach((v, i) => slots[i].text(v))
  }
  function clear(){ hl.st({opacity: 0}); slots.forEach(s => s.text('–')) }
  clear()
  svg.append('rect.hit').at({width, height: hAll, fill: 'transparent'})
    .on('mousemove', function(){ if (!d3.event.shiftKey) show(d3.mouse(this)[0]) })
    .on('click', function(){ show(d3.mouse(this)[0]) })
    .on('mouseleave', () => { if (!d3.event.shiftKey) clear() })
}
