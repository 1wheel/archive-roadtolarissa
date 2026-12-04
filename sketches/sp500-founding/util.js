// Shared helpers + one parse of companies.json. Every chart reads its numbers through util.found / util.group:
//   member of year Y  = held a seat in the parquet's last quarter of Y (2026 = 2026-Q3)
//   lineage (company) = year the company was founded (spin-offs from the spin-off year)
//   entity            = year the listed legal entity was formed. Before that year the seat belonged to an
//                       earlier entity: its year comes from ehist when the data has it, otherwise it is unknown.
//                       Unknown years are left out of every statistic and drawn dotted at the company's founding
//                       year in the age chart.
//   US top N          = year-end US market-cap rank <= N among all US companies, S&P member or not (ur). The ones
//                       without a founding row (raw.nf) count as unknown founding: a grey 'not in data' band. A year
//                       is hatched when fewer than 90% of its top N have a value published at year-end or derived
//                       from published figures (meta.us_rank_kind).
//   world top N       = world market-cap rank <= N (wr), one list per year from 1999. A year is hatched when its
//                       list is shorter than N (every list is at least 100 deep, so none today).
// The state the charts read: {mode: lineage|entity, scope: us|world, n: 10..500 (world 10..100), sp: S&P 500 instead of a top N}
window.util = {}

util.NAVY = '#1d3557'
util.ORANGE = '#eb6834'     // the world top 12 on 19 Nov 2026, everywhere on the page
util.STANDIN = '#7f8790'    // entity unknown: drawn at the company's founding year
util.PANEL = '#EAECED'
util.Y0 = 1963
util.Y1 = 2026
util.YEARS = d3.range(util.Y0, util.Y1 + 1)
util.WORLD_Y0 = 1999
util.X_DOMAIN = [util.Y0 - .5, util.Y1 + .5]   // year Y is the cell [Y-.5, Y+.5]
util.N_MIN = 10
util.nMax = scope => scope == 'world' ? 100 : 500
util.MAXW = 960
util.isMobile = () => window.innerWidth < 600

util.COHORTS = [
  {key: 'c1', label: 'before 1870', lo: -1e9, hi: 1869},
  {key: 'c2', label: '1870–99', lo: 1870, hi: 1899},
  {key: 'c3', label: '1900–29', lo: 1900, hi: 1929},
  {key: 'c4', label: '1930–59', lo: 1930, hi: 1959},
  {key: 'c5', label: '1960–89', lo: 1960, hi: 1989},
  {key: 'c6', label: '1990 on', lo: 1990, hi: 1e9},
]
// one-hue ordinal ramp, oldest lightest (validate_palette.js --ordinal on the #EAECED panel: OKLCH L .73 to .24 in
// even steps of about .1, adjacent dE >= 9.5, light end 2.0:1)
;['#7aaae3', '#5089d0', '#3068b3', '#244c8c', '#1b3463', '#0f1d38'].forEach((c, i) => {
  util.COHORTS[i].color = c
  util.COHORTS[i].ink = i < 2 ? '#0b0b0b' : '#fff'
})

// categorical slots, orange left out so it only ever means the world top 12. Listed bottom to top of the stack;
// validate_palette.js on the #EAECED panel passes both orders (adjacent CVD dE >= 9.1, normal-vision dE >= 19.6)
util.REGIONS = [
  {key: 'Bay Area', label: 'Bay Area', color: '#e87ba4', hatch: '#b9467a',
    swatch: 'repeating-linear-gradient(-45deg, #b9467a 0 1.5px, #e87ba4 1.5px 4px)'},
  {key: 'West', label: 'rest of West', color: '#e87ba4'},
  {key: 'South', label: 'South', color: '#eda100'},
  {key: 'Midwest', label: 'Midwest', color: '#1baf7a'},
  {key: 'Northeast', label: 'Northeast', color: '#2a78d6'},
  {key: 'Foreign', label: 'abroad', color: '#e34948'},
]
util.ORIGINS = [
  {key: 'founder', label: 'founder start-up', short: 'founder', color: '#2a78d6'},
  {key: 'spinoff', label: 'spin-off', color: '#1baf7a'},
  {key: 'merger', label: 'merger or roll-up', short: 'merger', color: '#eda100'},
  {key: 'utility', label: 'utility or regulated', short: 'utility', color: '#e87ba4'},
  {key: 'mutual', label: 'mutual or gov’t conversion', short: 'mutual or gov’t', tiny: 'conversion', color: '#6250d6'},
  {key: 'other', label: 'other', color: '#e34948'},
]
// companies in a US top N without a founding row: the top band of the share charts
util.UNK = {key: 'unk', label: 'not in data', color: '#a3a8ae'}
util.ORIGIN_NAME = {}
util.ORIGINS.forEach(d => util.ORIGIN_NAME[d.key] = d.label)
;[util.REGIONS, util.ORIGINS].forEach(cats => cats.forEach(d => {
  d.ink = d.color == '#eda100' ? '#0b0b0b' : '#fff'
}))
util.regionOf = c => c.region == 'West' ? (c.metro == 'Bay Area' ? 'Bay Area' : 'West') : c.region

// label names to try, longest first (phones start from the short one)
util.names = k => (util.isMobile() ? [] : [k.label]).concat([k.short || k.label, k.tiny]).filter((d, i, a) => d && a.indexOf(d) == i)

util.SHORT = {GOOGL: 'Alphabet', META: 'Meta', ARAMCO: 'Saudi Aramco', NVDA: 'Nvidia'}
util.shortName = c => util.SHORT[c.id] || c.name
util.note1991 = c => c.id == 'AVGO'
  ? 'Broadcom Corp. was founded in 1991 and bought by Avago in 2016. Broadcom Inc. is the former Avago, HP’s chip unit, founded in 1961.'
  : ''

// ---------------------------------------------------------------- data
// ur / wr come as runs [[first year, rank, rank, ...], ...]
util.unruns = function(rs){
  var o = {}
  ;(rs || []).forEach(r => { for (var i = 1; i < r.length; i++) o[r[0] + i - 1] = r[i] })
  return o
}

util.parse = function(raw){
  var C = raw.companies, O = raw.others.concat((raw.nf || []).map(o => Object.assign(o, {nf: true})))
  C.forEach(c => {
    c.member = true
    c.yset = {}
    ;(c.years || []).forEach(r => { for (var y = r[0]; y <= r[1]; y++) c.yset[y] = 1 })
  })
  O.forEach(o => { o.member = false; o.yset = {} })
  var all = C.concat(O)
  var rank = {us: {}, world: {}}
  all.forEach(c => {
    c.ur = util.unruns(c.ur)
    c.wr = util.unruns(c.wr)
    c.jit = util.hash(c.id + (c.member ? '' : '+'))
    d3.keys(c.ur).forEach(y => (rank.us[y] = rank.us[y] || [])[c.ur[y] - 1] = c)
    d3.keys(c.wr).forEach(y => (rank.world[y] = rank.world[y] || [])[c.wr[y] - 1] = c)
  })
  var members = {}
  util.YEARS.forEach(y => members[y] = C.filter(c => c.yset[y]))
  // the world top 12 on 19 Nov 2026
  var tweet = (rank.world[util.Y1] || []).slice(0, 12)
  tweet.forEach(c => c.tweet = true)
  return {companies: C, others: O, all, members, rank, tweet, meta: raw.meta,
    kind: raw.meta.us_rank_kind || {}, wcov: raw.meta.world_rank_coverage || {}, cache: {}}
}

util.memo = (D, key, fn) => key in D.cache ? D.cache[key] : (D.cache[key] = fn())

// deterministic offset inside a founding year so companies that share a year don't sit on one line
util.hash = function(s){
  var h = 2166136261
  for (var i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return .1 + .8 * ((h >>> 0) % 1000) / 1000
}

// legal entity in force in year y, or null when the data doesn't have it
util.entityAt = function(c, y){
  if (c.ehist){
    var v = null
    c.ehist.forEach(p => { if (p[0] <= y) v = p[1] })
    return v
  }
  return c.entity != null && c.entity <= y ? c.entity : null
}
// founding year of company c as counted in year y (null = unknown, left out of the statistics)
util.found = function(c, y, mode){
  if (mode == 'entity') return util.entityAt(c, y)
  return c.lineage == null ? null : c.lineage
}
// year to plot in the age chart: the counted year, or (entity unknown) the company's founding year
util.plotYear = function(c, y, mode){
  var f = util.found(c, y, mode)
  if (f != null) return {f, standIn: false}
  if (mode == 'entity' && c.lineage != null) return {f: c.lineage, standIn: true}
  return null
}
util.standIn = (c, y, mode) => mode == 'entity' && util.found(c, y, mode) == null

// ---------------------------------------------------------------- groups
util.groupKey = st => st.sp ? 'sp' : st.scope + st.n
util.groupName = st => st.sp ? 'S&P 500' : (st.scope == 'world' ? 'world' : 'US') + ' top ' + st.n
util.rankOf = (c, y, scope) => scope == 'world' ? c.wr[y] : c.ur[y]

// companies counted in year y; null = no list that year
util.group = function(D, y, st){
  if (st.sp) return D.members[y] || []
  var list = D.rank[st.scope][y]
  if (!list) return null
  return list.slice(0, st.n).filter(Boolean)
}
util.inGroup = function(c, y, st){
  if (st.sp) return !!c.yset[y]
  var r = util.rankOf(c, y, st.scope)
  return r != null && r <= st.n
}

// why year y is hatched: null; {kind: 'none'} no list; {kind: 'short', depth} the world list has fewer than N
// companies; {kind: 'soft', k} only k of the US top N are valued at year-end from a list or filing
util.flag = function(D, y, st){
  if (st.sp) return null
  if (st.scope == 'world'){
    var cov = D.wcov[y]
    if (!cov) return {kind: 'none'}
    return cov[0] < st.n ? {kind: 'short', depth: cov[0]} : null
  }
  var s = D.kind[y]
  if (!s) return {kind: 'none'}
  var k = 0
  for (var i = 0; i < st.n; i++) if (s[i] == 'p' || s[i] == 'd') k++
  return k < .9 * st.n ? {kind: 'soft', k} : null
}
util.flagText = function(f, y, st){
  if (!f) return ''
  if (f.kind == 'none') return 'No world list before ' + util.WORLD_Y0 + '.'
  if (f.kind == 'short') return 'The ' + y + ' list has only the top ' + f.depth + '.'
  return 'Only ' + f.k + ' of the top ' + st.n + (f.k == 1 ? ' has' : ' have') +
    ' a year-end value from a published list or filing; the rest are estimated' +
    (y < 1966 ? ', mostly from Chen &amp; Zimmermann, Open Source Asset Pricing.' : '.')
}
// runs of hatched years: [{a, b, kind: 'none' | 'thin'}]
util.flagRuns = function(D, st){
  var out = []
  util.YEARS.forEach(y => {
    var f = util.flag(D, y, st)
    if (!f) return
    var k = f.kind == 'none' ? 'none' : 'thin', last = out[out.length - 1]
    if (last && last.kind == k && last.b == y - 1) last.b = y
    else out.push({a: y, b: y, kind: k})
  })
  return out
}

// one muted line under a chart naming what its hatched years mean, only while hatched years are on the axis
util.flagNote = function(sec, D, st){
  var x0 = Math.ceil(util.xDomain(st)[0]), seen = {}
  util.YEARS.filter(y => y >= x0).forEach(y => {
    var f = util.flag(D, y, st)
    if (f) (seen[f.kind] = seen[f.kind] || []).push(y)
  })
  var span = ys => ys[0] == ys[ys.length - 1] ? ys[0] : ys[0] + '–' + ys[ys.length - 1]
  var txt = []
  if (seen.short) txt.push(span(seen.short) + ': only the top ' + D.wcov[seen.short[0]][0] + ' are known')
  if (seen.soft) txt.push(seen.soft.length + (seen.soft.length == 1 ? ' year' : ' years') + ' (' + span(seen.soft) + ') with under 90% of the top ' +
    st.n + ' valued at year-end from a published list or filing')
  if (seen.none) txt.push(span(seen.none) + ': no list')
  var note = sec.selectAppend('div.flag-note')  // always present, fixed height, so the page doesn't jump as the slider moves
  note.html(txt.length ? `<span class='sw'></span>hatched: ${txt.join('; ')}` : '')
}

// turbo colormap (not in the d3 v4 bundle), from the sp-500 sketch: t in 0..1 -> css rgb
util.turbo = function(t){
  t = t < 0 ? 0 : t > 1 ? 1 : t
  var r = 0.13572138 + t*(4.61539260 + t*(-42.66032258 + t*(132.13108234 + t*(-152.94239396 + t*59.28637943))))
  var g = 0.09140261 + t*(2.19418839 + t*(4.84296658 + t*(-14.18503333 + t*(4.27729857 + t*2.82956604))))
  var b = 0.10667330 + t*(12.64194608 + t*(-60.58204836 + t*(110.36276771 + t*(-89.90310912 + t*27.34824973))))
  var c = x => Math.round(255 * (x < 0 ? 0 : x > 1 ? 1 : x))
  return 'rgb(' + c(r) + ',' + c(g) + ',' + c(b) + ')'
}

util.sortedFound = (cs, y, mode) =>
  cs.map(c => util.found(c, y, mode)).filter(v => v != null).sort(d3.ascending)

util.median = a => a.length ? d3.quantile(a, .5) : null

// median age per year of a group: [{y, ok, med, n, cs}]
util.medians = function(D, st){
  return util.memo(D, 'med:' + st.mode + ':' + util.groupKey(st), () => util.YEARS.map(y => {
    var cs = util.group(D, y, st)
    var v = cs ? util.sortedFound(cs, y, st.mode) : []
    if (!v.length) return {y, ok: false, cs}
    var ages = v.map(f => y - f).reverse()
    return {y, ok: true, med: util.median(ages), n: ages.length, cs}
  }))
}

// share of each category among the year's companies; catOf(c, y) -> key or null (null = unknown, left out).
// Each row also lists its companies in stack order (category, then founding year) for the cell view.
util.shareRows = function(D, st, key, catOf, cats){
  return util.memo(D, 'share:' + key + ':' + st.mode + ':' + util.groupKey(st), () => {
    var idx = {}
    cats.forEach((k, i) => idx[k.key] = i)
    return util.YEARS.map(y => {
      var g = util.group(D, y, st)
      var row = {y, ok: !!g, shares: {}, counts: {}, n: 0, total: g ? g.length : 0, list: []}
      if (!g) return row
      cats.forEach(k => row.counts[k.key] = 0)
      g.forEach(c => {
        var k = catOf(c, y)
        if (k == null || row.counts[k] == null) return
        row.counts[k]++
        row.n++
        row.list.push({c, k, i: idx[k], f: util.found(c, y, st.mode)})
      })
      row.list.sort((a, b) => a.i - b.i || (a.f == null) - (b.f == null) || a.f - b.f || a.c.jit - b.c.jit)
      cats.forEach(k => row.shares[k.key] = row.n ? row.counts[k.key] / row.n : 0)
      row.ok = row.n > 0
      return row
    })
  })
}

util.cohortOf = function(v){
  if (v == null) return null
  for (var i = 0; i < util.COHORTS.length; i++){
    var k = util.COHORTS[i]
    if (v >= k.lo && v <= k.hi) return k.key
  }
}

// years c was counted, as contiguous runs [first year, last year]
util.runs = function(c, st){
  var ys = st.sp ? d3.keys(c.yset).map(Number) : d3.keys(st.scope == 'world' ? c.wr : c.ur).map(Number)
  ys = ys.filter(y => y >= util.Y0 && y <= util.Y1 && util.inGroup(c, y, st)).sort(d3.ascending)
  var out = [], a = null, b = null
  ys.forEach(y => {
    if (a == null){ a = b = y }
    else if (y == b + 1) b = y
    else { out.push([a, b]); a = b = y }
  })
  if (a != null) out.push([a, b])
  return out
}

// pieces to draw: runs split wherever the plotted year changes (a new entity, or an unknown one)
util.pieces = function(D, st){
  return util.memo(D, 'pieces:' + st.mode + ':' + util.groupKey(st), () => {
    var pool = st.sp ? D.companies : D.all.filter(c => d3.keys(st.scope == 'world' ? c.wr : c.ur).length)
    var out = []
    pool.forEach(c => {
      util.runs(c, st).forEach(r => {
        var a = r[0], p = util.plotYear(c, a, st.mode)
        for (var y = r[0] + 1; y <= r[1] + 1; y++){
          var q = y <= r[1] ? util.plotYear(c, y, st.mode) : null
          var same = y <= r[1] && (p && q ? q.f === p.f && q.standIn === p.standIn : p == q)
          if (!same){
            if (p) out.push({c, a, b: y - 1, f: p.f, standIn: p.standIn})
            a = y; p = q
          }
        }
      })
    })
    return out
  })
}

// S&P stints as text, overlapping or touching stints merged: 'before 1962 to 2001', '1994 to now'
util.stintText = function(c){
  var st = (c.stints || []).map((s, i) => ({a: s[0], b: s[1] == null ? Infinity : s[1], og: c.og && i == 0 && s[0] <= 1962.5}))
    .sort((p, q) => p.a - q.a)
  var m = []
  st.forEach(s => {
    var last = m[m.length - 1]
    if (last && s.a <= last.b + .05) last.b = Math.max(last.b, s.b)
    else m.push(Object.assign({}, s))
  })
  return m.map(s => {
    var a = s.og ? 'before 1962' : Math.floor(s.a)
    var b = s.b == Infinity ? 'now' : Math.floor(s.b)
    return a == b ? String(a) : a + ' to ' + b
  }).join(', ')
}

// ---------------------------------------------------------------- chart chrome
util.margin = function(extra){
  var m = util.isMobile() ? {top: 10, right: 74, bottom: 24, left: 34} : {top: 10, right: 100, bottom: 26, left: 42}
  return Object.assign(m, extra || {})
}

// layers: d3.conventions layer string, e.g. 'scs' = svg under a canvas under svg; c.top = the last svg
util.chart = function(sel, height, margin, layers){
  sel = d3.select(sel).html('')
  var w = Math.min(sel.node().getBoundingClientRect().width, util.MAXW)
  var c = d3.conventions({sel, totalWidth: w, height, margin, layers})
  c.top = layers ? c.layers[c.layers.length - 1] : c.svg
  return c
}

// the world lists start in 1999, so a world top N zooms the year axis to 1999-2026 (the tick labels change with it)
util.isWorld = st => !st.sp && st.scope == 'world'
util.xDomain = st => util.isWorld(st) ? [util.WORLD_Y0 - .5, util.Y1 + .5] : util.X_DOMAIN
util.xAxis = function(c, st){
  c.x = d3.scaleLinear().domain(util.xDomain(st)).range([0, c.width])
  var mob = util.isMobile()
  var ticks = util.isWorld(st) ? (mob ? [2000, 2010, 2020] : [2000, 2005, 2010, 2015, 2020, 2025])
    : (mob ? [1970, 1990, 2010] : [1970, 1980, 1990, 2000, 2010, 2020])
  c.xAxis = d3.axisBottom(c.x).tickValues(ticks).tickFormat(d3.format('d'))
}
// year under the pointer, clamped to the axis
util.yearAt = (c, px) => Math.max(Math.ceil(c.x.domain()[0]), Math.min(util.Y1, Math.round(c.x.invert(px))))
// clip path over the plot area, defined inside `svg`; returns the url to put on a group
util.clip = function(svg, c, id){
  svg.append('defs').append('clipPath').attr('id', id).append('rect').at({width: c.width, height: c.height})
  return 'url(#' + id + ')'
}

// ggPlot chrome: grey panel, no domain, white grid lines at ticks, no tick marks
util.ggPlot = function(c, opts){
  opts = opts || {}
  c.svg.selectAll('.domain').remove()
  c.svg.selectAll('.tick').selectAll('line').remove()
  c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: util.PANEL}).lower()
  c.svg.selectAll('.x, .y').classed('axis', true)
  if (!opts.noX){
    c.svg.selectAll('.x text').at({y: 6})
    c.svg.selectAll('.x .tick').selectAppend('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
  }
  if (!opts.noY){
    c.svg.selectAll('.y text').at({x: -5})
    c.svg.selectAll('.y .tick').selectAppend('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
  }
  c.svg.selectAll('.x, .y').lower()
  c.svg.select('.bg-rect').lower()
}

// diagonal hatch over flagged years. opts.kinds: which runs to draw; opts.over: white stripes for drawing over
// filled marks, else grey stripes on the panel
util.hatch = function(parent, c, runs, id, opts){
  opts = opts || {}
  runs = runs.filter(r => !opts.kinds || opts.kinds.indexOf(r.kind) > -1)
  if (!runs.length) return
  var pat = parent.append('defs').append('pattern')
    .at({id, width: 5, height: 5}).attr('patternUnits', 'userSpaceOnUse').attr('patternTransform', 'rotate(45)')
  pat.append('rect').at({width: opts.over ? 1.8 : 1.4, height: 5, fill: opts.over ? '#fff' : '#c3c7cc'})
  parent.append('g.hatch').attr('clip-path', util.clip(parent, c, id + '-clip')).appendMany('rect', runs)
    .at({x: d => c.x(d.a - .5), width: d => c.x(d.b + .5) - c.x(d.a - .5), height: c.height, fill: 'url(#' + id + ')',
      opacity: opts.over ? .75 : 1})
}

// space labels at least `gap` apart inside [lo, hi]; items get .ly
util.dodge = function(items, gap, lo, hi){
  items.sort((a, b) => a.y - b.y)
  items.forEach(d => d.ly = d.y)
  for (var it = 0; it < 300; it++){
    var moved = false
    for (var i = 1; i < items.length; i++){
      var a = items[i - 1], b = items[i], over = a.ly + gap - b.ly
      if (over > .01){ a.ly -= over / 2; b.ly += over / 2; moved = true }
    }
    if (!moved) break
  }
  for (var i = 0; i < items.length; i++)
    items[i].ly = Math.max(items[i].ly, i ? items[i - 1].ly + gap : lo)
  for (var i = items.length - 1; i >= 0; i--)
    items[i].ly = Math.min(items[i].ly, i < items.length - 1 ? items[i + 1].ly - gap : hi)
  return items
}

// ---------------------------------------------------------------- tooltip + pointer
window.ttSel = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
util.evPage = function(){
  var e = d3.event
  if (e.changedTouches && e.changedTouches[0]) e = e.changedTouches[0]
  return [e.pageX, e.pageY]
}
util.tt = function(html){
  ttSel.classed('tooltip-hidden', false).html(html)
  var p = util.evPage(), w = ttSel.node().offsetWidth
  var x = p[0] + 14
  if (x + w > window.innerWidth - 8) x = Math.max(8, p[0] - w - 14)
  ttSel.st({left: x, top: p[1] + 14})
}
util.ttHide = () => ttSel.classed('tooltip-hidden', true)
util.ttRow = (k, v, color) => `<div class='tt-row'><span>${color ? `<span class='k' style='background:${color}'></span>` : ''}${k}</span><span class='v'>${v}</span></div>`
util.esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]))
util.pct = v => v == null ? '–' : d3.format('.0f')(v * 100) + '%'

// pointer handlers on a hit rect. move(m) gets the pointer in chart coordinates, out() clears. A touch keeps the
// tooltip for 2.5 s after the finger lifts; the mouse events a browser sends after a touch are ignored.
util.lastTouch = 0
util.hover = function(rect, move, out){
  var timer
  var mouse = fn => function(){ if (Date.now() - util.lastTouch > 800) fn.call(this) }
  var touch = fn => function(){ util.lastTouch = Date.now(); clearTimeout(timer); fn.call(this) }
  rect
    .on('mousemove', mouse(function(){ move(d3.mouse(this)) }))
    .on('mouseout', mouse(out))
    .on('touchstart', touch(function(){ move(d3.mouse(this)) }))
    .on('touchmove', touch(function(){ move(d3.mouse(this)) }))
    .on('touchend', touch(() => { timer = setTimeout(out, 2500) }))
}

util.entityText = c => c.ehist ? c.ehist.map(p => p[1]).join(', then ') : c.entity

// company card shared by every chart's hover; extra = html lines placed before the notes
util.companyHtml = function(c, y, mode, extra){
  var h = `<div class='tt-h'>${util.esc(c.name)}</div>`
  if (c.nf) return h + `<div class='tt-line'>founding not in the data</div>` +
    (y != null && c.ur[y] ? `<div class='tt-line'>market cap US #${c.ur[y]} in ${y}</div>` : '') + (extra || '')
  var as = c.as ? ' as ' + util.esc(c.as) : ''
  var place = c.place ? ', ' + util.esc(c.place) : ''
  h += `<div class='tt-line'>founded ${c.lineage == null ? 'unknown' : c.lineage}${as}${place}</div>`
  if (c.ehist || (c.entity != null && c.entity != c.lineage))
    h += `<div class='tt-line'>legal entity formed ${util.entityText(c)}</div>`
  else if (c.entity == null && c.lineage != null)
    h += `<div class='tt-line'>legal entity: year not in the data</div>`
  if (y != null && util.standIn(c, y, mode) && c.lineage != null)
    h += `<div class='tt-note'>In ${y} the seat belonged to an earlier legal entity whose year isn’t in the data. It is drawn dotted at the ${c.lineage} founding and left out of the medians.</div>`
  if (c.origin){
    var o = util.ORIGIN_NAME[c.origin]
    if (c.origin == 'founder' && c.founders) o += ': ' + util.esc(c.founders)
    else if (c.origin == 'other') o = c.onote ? util.esc(c.onote) : 'other origin'
    h += `<div class='tt-line'>${o}</div>`
  }
  if (c.member) h += `<div class='tt-line'>in the S&amp;P 500 ${util.stintText(c)}</div>`
  else h += `<div class='tt-line'>never in the S&amp;P 500${c.country && c.country != 'US' ? ' · ' + util.esc(c.country) : ''}</div>`
  if (y != null){
    var r = [c.ur[y] ? 'US #' + c.ur[y] : '', c.wr[y] ? 'world #' + c.wr[y] : ''].filter(d => d).join(', ')
    if (r) h += `<div class='tt-line'>market cap ${r} in ${y}</div>`
  }
  h += extra || ''
  if (c.tweet) h += `<div class='tt-note'>One of the world’s 12 largest companies on 19 Nov 2026.</div>`
  if (util.note1991(c)) h += `<div class='tt-note'>${util.note1991(c)}</div>`
  return h
}

// ---------------------------------------------------------------- controls
// Segmented toggle, built ONCE from init. A click only calls onChange; init's sync() re-classes the buttons
// from the state, so a control is never rebuilt inside its own handler.
util.toggle = function(sel, options, onChange){
  return d3.select(sel).html('').appendMany('button', options)
    .text(d => d.label)
    .on('click', d => onChange(d.value))
}
