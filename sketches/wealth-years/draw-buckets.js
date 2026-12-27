// total dollars (linear) over cutoff (log) for each 1% of households, on one percentile axis
function drawBuckets(sel, data, key){
  var d = data[key], isW = key == 'wealth', hh = data.households/100
  var W = sel.node().offsetWidth, narrow = W < 520
  var margin = {left: 44, right: 14}, width = W - margin.left - margin.right
  var h1 = narrow ? 300 : 360, gap = 40, h2 = narrow ? 150 : 170, top = 20
  var groups = [{n: 'Bottom 50%', a: 0, b: 50, c: '#9fb3c8'}, {n: '50th–90th', a: 50, b: 90, c: '#6d8bab'}, {n: '90th–99th', a: 90, b: 99, c: '#3b5f8a'}, {n: 'Top 1%', a: 99, b: 100, c: '#1d3557'}]
  var sum = (a, b) => d3.sum(d.buckets.slice(a, b), q => q.sum)
  var T = v => (v < 0 ? '−' : '') + '$' + (Math.abs(v) >= 1e12 ? +(Math.abs(v)/1e12).toFixed(1) + 'T' : Math.round(Math.abs(v)/1e9) + 'B')
  var usd = v => { var s = v < 0 ? '−' : '', a = Math.abs(v); return s + '$' + (a >= 1e6 ? (a/1e6).toFixed(a >= 1e7 ? 1 : 2) + 'M' : a >= 1e3 ? Math.round(a/1e3) + 'K' : Math.round(a)) }
  var pct = v => (v*100 < 10 ? (v*100).toFixed(1) : Math.round(v*100)) + '%'
  var ord = p => p + (p % 100 >= 11 && p % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][p % 10] || 'th')

  // readout: fixed slots, always present
  var ro = sel.append('div.readout')
  var slots = ['Percentile', 'Cutoff', 'Total', 'Share', 'Average'].map(n => { var s = ro.append('div'); s.append('span').text(n); return s.append('b') })

  var svg = sel.append('svg').at({width: W, height: top + h1 + gap + h2 + 40}).append('g').translate([margin.left, top])
  var forbes = isW ? data.forbes400 : 0, max = d.buckets[99].sum + forbes
  var x = d3.scaleLinear().domain([0, 100]).range([0, width])
  var y = d3.scaleLinear().domain([isW ? -max*.02 : 0, max*1.03]).range([h1, 0])
  var g2 = svg.append('g').translate([0, h1 + gap])
  var lo = 1e3, yc = d3.scaleLog().domain([lo, isW ? 3e7 : 2e6]).range([h2, 0])

  svg.append('rect').at({width, height: h1, fill: '#EAECED'})
  g2.append('rect').at({width, height: h2, fill: '#EAECED'})
  var xT = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 99], yT = y.ticks(5).filter(v => v >= 0), cT = [1e3, 1e4, 1e5, 1e6, 1e7].filter(v => v <= yc.domain()[1])
  svg.appendMany('path', xT.map(p => `M${x(p)},0V${h1}`).concat(yT.map(v => `M0,${y(v)}H${width}`))).at({d: p => p, stroke: '#fff'})
  g2.appendMany('path', xT.map(p => `M${x(p)},0V${h2}`).concat(cT.map(v => `M0,${yc(v)}H${width}`))).at({d: p => p, stroke: '#fff'})
  var axis = svg.append('g.axis')
  axis.appendMany('text', yT).text(v => v ? '$' + v/1e12 + 'T' : '$0').at({x: -6, y: v => y(v), dy: '.33em', textAnchor: 'end'})
  g2.append('g.axis').appendMany('text', cT).text(usd1).at({x: -6, y: v => yc(v), dy: '.33em', textAnchor: 'end'})
  g2.append('g.axis').appendMany('text', xT.filter(p => !narrow || p % 20 == 10 || p == 99 || !p).filter(p => !(narrow && p == 90))).text(p => p ? ord(p) : '0').at({x: p => x(p), y: h2 + 16, textAnchor: 'middle'})
  function usd1(v){ return v >= 1e6 ? '$' + v/1e6 + 'M' : '$' + v/1e3 + 'K' }
  svg.append('text.axis-title').text('Total in each 1% of households').at({x: -margin.left, y: -8})
  g2.append('text.axis-title').text(`Minimum ${isW ? 'net worth' : 'income'} to be in it (log scale)`).at({x: -margin.left, y: -8})
  g2.append('text.axis-title').text(`Percentile of ${isW ? 'net worth' : 'income'}`).at({x: width/2, y: h2 + 34, textAnchor: 'middle'})

  var bw = Math.max(1, x(1) - (narrow ? .5 : 1)), color = p => groups.find(q => p < q.b).c
  var bars = svg.append('g').appendMany('rect.bar', d.buckets).at({x: q => x(q.p), width: bw, y: q => y(Math.max(0, q.sum)), height: q => Math.abs(y(q.sum) - y(0)), fill: q => color(q.p)})
  // top bucket: split at the 99.9th, Forbes 400 stacked on top as an outline
  var base = d.buckets[99].sum - d.top01.sum, full = d.buckets[99].sum
  svg.append('path').at({d: `M${x(99)},${y(base)}h${bw}`, stroke: '#fff', strokeWidth: 1.5})
  if (isW) svg.append('rect').at({x: x(99) + .5, width: bw - 1, y: y(full + forbes), height: y(full) - y(full + forbes) - 1, fill: '#fff', stroke: '#1d3557'})
  g2.appendMany('rect.cut', d.buckets).at({x: q => x(q.p), width: bw, y: q => q.cut < lo ? h2 - 2 : yc(q.cut) - 1, height: 2, fill: q => q.cut < lo ? '#c8553d' : color(q.p)})
  var nLow = d.buckets.filter(q => q.cut < lo).length
  if (nLow) g2.append('text.halo').text(isW ? 'Under $1K or in debt' : 'Under $1K').at({x: isW ? x(17) : x(0) + 4, y: h2 - (isW ? 5 : 9)}).st({fill: '#c8553d'})

  // group totals, right-aligned to the bars so they sit in the empty space
  var tot = d.total + forbes
  function label(px, py, name, v, bold, anchor){
    var t = svg.append('text.halo').at({x: px, y: py, textAnchor: anchor || 'end'})
    t.append('tspan').text(name + ' ').st({fontWeight: bold ? 600 : 400})
    t.append('tspan').text(`${T(v)}, ${pct(v/tot)}`)
  }
  var xr = x(99) - 6
  label(xr, y(full + forbes) + 9, 'Top 1%', full + forbes, true)
  if (isW) label(xr, y(full + forbes) + 25, 'Forbes 400', forbes)
  label(xr, y(full - d.top01.sum/2) + 4, 'Rest of top 0.1%'.slice(isW ? 0 : 8).replace(/^t/, 'T'), d.top01.sum)
  label(xr, y(base*.72) + 4, '99th–99.9th', base)
  label(x(90) - 4, y(d.buckets[97].sum) - 14, groups[2].n, sum(90, 99), true)
  label(x(isW ? 86 : 84), y(d.buckets[isW ? 88 : 84].sum) - (isW ? 14 : 26), groups[1].n, sum(50, 90), true)
  label(x(isW && narrow ? 1 : 25), y(d.buckets[49].sum) - 10, groups[0].n, sum(0, 50), true, isW && narrow ? 'start' : 'middle')

  // hover a percentile, drag to add up a range, Shift freezes
  var hl = svg.append('rect').at({y: 0, height: h1 + gap + h2, fill: '#000'}).st({opacity: 0, pointerEvents: 'none'})
  var start = null
  function show(a, b){
    var s = sum(a, b + 1) + (b == 99 ? forbes : 0)
    hl.at({x: x(a), width: x(b + 1) - x(a)}).st({opacity: .13})
    var vals = [a == b ? (a == 99 ? 'Top 1%' : ord(a)) : `${a ? ord(a) : '0'}–${b == 99 ? '100th' : ord(b + 1)}`, usd(d.buckets[a].cut), T(s), pct(s/tot), usd(s/(hh*(b - a + 1)))]
    vals.forEach((v, i) => slots[i].text(v))
  }
  function clear(){ hl.st({opacity: 0}); slots.forEach(s => s.text('–')) }
  clear()
  var at = n => Math.max(0, Math.min(99, Math.floor(x.invert(d3.mouse(n)[0]))))
  svg.append('rect.hit').at({width, height: h1 + gap + h2, fill: 'transparent'}).st({touchAction: 'pan-y', cursor: 'crosshair'})
    .on('pointerdown', function(){ start = at(this); this.setPointerCapture(d3.event.pointerId); show(start, start) })
    .on('pointermove', function(){ if (d3.event.shiftKey) return; var p = at(this); start == null ? show(p, p) : show(Math.min(p, start), Math.max(p, start)) })
    .on('pointerup', () => { start = null }).on('pointercancel', () => { start = null })
    .on('pointerleave', () => { if (!d3.event.shiftKey && d3.event.pointerType == 'mouse') clear() })
}
