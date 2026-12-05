// Top groups compared across sources: shares by group (small multiples), latest values,
// top 0.01% cutoff by unit, billionaires vs the bottom 50%, and the circulating numbers.
// Data: headlines.json, shares001.json, tail.json. drawCompare({headlines, shares, tail}, {real}).
window.drawCompare = (function(){
  var SRC = {
    dfa:      {short: 'DFA',      name: 'Fed DFA',                 color: '#257de0'},
    scf:      {short: 'SCF',      name: 'SCF',                     color: '#f47230'},
    scf_f400: {short: 'SCF+F400', name: 'SCF + Forbes 400',        color: '#f47230', dash: '4 3'},
    wid:      {short: 'WID',      name: 'WID',                     color: '#00b894'},
    rti:      {short: 'RTI',      name: 'Realtime Inequality',     color: '#6a4ce2'},
    sz2016:   {short: 'SZ16',     name: 'Saez-Zucman 2016',        color: '#f2a600'},
    szz:      {short: 'SZZ',      name: 'Smith-Zidar-Zwick',       color: '#008a17'},
    f400:     {short: 'F400',     name: 'Forbes 400 ÷ Z.1',        color: '#ec4647'},
  }
  var UNIT = {households: 'households', adults: 'equal-split adults', tax: 'tax units', f400: '400 people'}
  var GROUPS = [
    {g: 'top001', label: 'Top 0.01%'}, {g: 'top01', label: 'Top 0.1%'},
    {g: 'top1', label: 'Top 1%'}, {g: 'bottom50', label: 'Bottom 50%'},
  ]
  var WHY = {
    dfa: 'Fed balance sheet (Z.1) split up with the SCF; counts DB pensions; adds the Forbes 400',
    scf: 'Survey; leaves out the Forbes 400; few respondents at the very top',
    scf_f400: 'The SCF with the Forbes 400 total added',
    wid_adults: 'Tax-return income turned into wealth at average yields, scaled to national accounts; 2023–24 extrapolated',
    wid_tax: 'Same as WID adults, in fewer, larger units',
    rti_adults: 'Same method as WID, newer vintage, monthly; 2026 preliminary',
    rti_tax: 'Same as RTI adults, in fewer, larger units',
    sz2016: '2016 vintage of the WID method; ends 2012',
    szz: 'Yields that rise with wealth; private business valued from profits; ends 2016',
    f400: '400 people, about 1/33 of the top 0.01% of households: a floor',
    'top001 scf': 'Survey alone; about 59 respondents above the cutoff in 2025; leaves out the Forbes 400',
    'bottom50 dfa': 'Counts cars and other durables; DB pensions',
    'bottom50 scf': 'Survey; counts cars and other durables',
    'bottom50 wid_adults': 'Leaves out durables; many young adults with debt and no home',
    'bottom50 wid_tax': 'Leaves out durables; more young single filers with debt',
    'bottom50 rti_adults': 'Leaves out durables; many young adults with debt and no home',
    'bottom50 rti_tax': 'Leaves out durables; more young single filers with debt',
  }
  var MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
  var tt = d3.select('.tooltip')
  var pct = v => d3.format('.1f')(v) + '%'
  var fmtT = v => '$' + d3.format(v >= 10 ? '.1f' : '.2f')(v) + 'T'
  var fmtM = v => v >= 1e9 ? '$' + d3.format('.2f')(v/1e9) + 'B' : v >= 1e8 ? '$' + d3.format('.0f')(v/1e6) + 'M'
    : v >= 1e6 ? '$' + d3.format('.1f')(v/1e6) + 'M' : '$' + d3.format('.0f')(v/1e3) + 'K'
  var asOf = q => /^\d{4}-\d\d$/.test(q) ? MON[+q.slice(5) - 1] + ' ' + q.slice(0, 4) : q
  var clipId = 0

  // ---------- data ----------
  // one series per (source, unit, group): {id, src, unit, pts: [{y, v, note}], latest: {v, when, sub}}
  function buildShares(H, S){
    var out = {}
    var annual = ys => {
      var seen = {}
      ys.forEach(p => { if (!p.q) seen[p.y] = 1 })
      return ys.filter(p => !(p.q && seen[p.y]))
    }
    var IDS = {dfa: ['dfa', 'households'], scf: ['scf', 'households'], scf_f400: ['scf_f400', 'households'],
      wid_j: ['wid', 'adults'], wid_t: ['wid', 'tax'], rti_eq: ['rti', 'adults'], rti_tu: ['rti', 'tax'],
      sz2016: ['sz2016', 'tax'], szz: ['szz', 'adults']}
    d3.keys(H.groups).forEach(g => {
      out[g] = H.groups[g].map(s => {
        var [src, unit] = IDS[s.id]
        var last = s.years[s.years.length - 1]
        var pts = annual(s.years).map(p => ({y: p.y, v: p.share,
          note: p.q ? p.q : p.months && p.months < 12 ? 'Jan–' + MON[p.months - 1] + ' avg' : src == 'dfa' ? 'Q4' : ''}))
        var latest = {v: last.share, when: asOf(last.q || String(last.y))}
        if (src == 'rti'){ var a = s.years.find(p => p.y == 2025); latest.sub = '2025 avg ' + d3.format('.1f')(a.share) }
        if (src == 'wid' && last.y >= 2023){ latest.when += '*'; latest.sub = 'last estimate 2022' }
        return {id: s.id, src, unit, pts, latest}
      })
    })
    var K = {wid_j: ['wid', 'adults'], wid_t: ['wid', 'tax'], rti_adult_equal_split: ['rti', 'adults'],
      rti_adult_households: ['rti', 'tax'], sz2016: ['sz2016', 'tax'], szz_baseline: ['szz', 'adults'],
      scf: ['scf', 'households'], forbes400_z1: ['f400', 'f400']}
    var byKey = {}
    S.series.forEach(s => byKey[s.key] = s)
    out.top001 = d3.keys(K).map(k => {
      var s = byKey[k], [src, unit] = K[k], ys = s.years
      var pts = ys.map(p => ({y: p.y, v: p.share*100,
        note: s.partialYear && p.y == s.partialYear.year ? 'Jan–' + MON[s.partialYear.months - 1] + ' avg' : ''}))
      var last = ys[ys.length - 1], latest = {v: last.share*100, when: String(last.y)}
      if (src == 'rti'){
        var m = byKey[k + '_monthly'].years, lm = m[m.length - 1]
        latest = {v: lm.share*100, when: asOf(lm.ym), sub: '2025 avg ' + d3.format('.1f')(ys.find(p => p.y == 2025).share*100)}
      }
      if (src == 'wid' && last.y >= 2023){ latest.when += '*'; latest.sub = 'last estimate 2022' }
      return {id: k, src, unit, pts, latest}
    })
    return out
  }

  // ---------- generic line chart ----------
  function spread(items, gap, lo, hi){
    items.sort((a, b) => a.y0 - b.y0)
    items.forEach(d => d.y = d.y0)
    for (var it = 0; it < 60; it++){
      for (var i = 1; i < items.length; i++){
        var over = items[i - 1].y + gap - items[i].y
        if (over > 0){ items[i - 1].y -= over/2; items[i].y += over/2 }
      }
      items.forEach(d => d.y = Math.max(lo, Math.min(hi, d.y)))
    }
  }

  // o: sel, width, height, margin, xDomain, yLog, yDomain, yTicks, yFmt, series [{key, color, dash, dots, pts [{y, v}], label, ttName, ttSub}],
  //    bands [{color, pts [{y, lo, hi}]}], endFmt(v), ttFmt(s, p), labelGap
  function chart(o){
    var sel = d3.select(o.sel).html('')
    var c = d3.conventions({sel, totalWidth: o.width, height: o.height, margin: o.margin})
    c.x = d3.scaleLinear().domain(o.xDomain).range([0, c.width])
    c.y = (o.yLog ? d3.scaleLog() : d3.scaleLinear()).domain(o.yDomain).range([c.height, 0])
    var span = o.xDomain[1] - o.xDomain[0]
    var xt = c.x.ticks(c.width < 260 ? 3 : c.width < 420 ? 5 : 8).filter(t => t >= o.xDomain[0] && t <= o.xDomain[1])
    c.svg.append('g.x.axis').translate(c.height, 1).call(d3.axisBottom(c.x).tickValues(xt).tickFormat(d3.format('d')))
    c.svg.append('g.y.axis').call(d3.axisLeft(c.y).tickValues(o.yTicks || c.y.ticks(5)).tickFormat(o.yFmt))
    util.ggPlot(c)
    if (!o.yLog && c.y.domain()[0] < 0) c.svg.append('path').at({d: 'M0 ' + c.y(0) + 'H' + c.width, stroke: '#999', strokeWidth: 1})

    var id = 'cmp-clip-' + (clipId++)
    c.svg.append('clipPath').at({id}).append('rect').at({x: -4, y: -4, width: c.width + 8, height: c.height + 8})
    var plot = c.svg.append('g').at({'clip-path': 'url(#' + id + ')'})
    var inX = p => p.y >= o.xDomain[0] && p.y <= o.xDomain[1]
    var series = o.series.map(s => Object.assign({}, s, {vis: s.pts.filter(inX)})).filter(s => s.vis.length)

    var area = d3.area().x(d => c.x(d.y)).y0(d => c.y(d.lo)).y1(d => c.y(d.hi))
    ;(o.bands || []).forEach(b => plot.append('path').at({d: area(b.pts.filter(inX)), fill: b.color, opacity: .2}))
    var line = d3.line().x(d => c.x(d.y)).y(d => c.y(d.v)).defined(d => d.v != null)
    series.forEach(s => {
      plot.append('path.series-line').at({d: line(s.vis), stroke: s.color, strokeDasharray: s.dash || null,
        strokeWidth: s.width || 2})
      if (s.dots) plot.appendMany('circle', s.vis).at({cx: d => c.x(d.y), cy: d => c.y(d.v), r: 2.5, fill: s.color})
    })

    // end labels in the right margin; early-ending series carry their last year
    var ends = series.filter(s => s.label != null).map(s => {
      var p = s.vis[s.vis.length - 1]
      return {s, p, y0: c.y(p.v)}
    })
    spread(ends, o.labelGap || 13, 0, c.height)
    c.svg.appendMany('circle.end-dot', ends).at({cx: d => c.x(d.p.y), cy: d => d.y0, r: 3.5, fill: d => d.s.color})
    c.svg.appendMany('path', ends.filter(d => Math.abs(d.y - d.y0) > 2))
      .at({d: d => 'M' + (c.width + 1) + ' ' + d.y0 + 'L' + (c.width + 5) + ' ' + d.y, stroke: '#bbb', fill: 'none'})
    var lab = c.svg.appendMany('text.end-label', ends).at({x: c.width + 7, y: d => d.y, dy: '.33em'})
    lab.append('tspan').text(d => d.s.label + ' ')
    lab.append('tspan.val').text(d => o.endFmt(d.p.v) + (d.p.y < o.xDomain[1] - 1 ? ' ’' + String(d.p.y).slice(2) : ''))

    // crosshair + tooltip, snapping to the nearest year any visible series has
    var yrs = d3.set([].concat.apply([], series.map(s => s.vis.map(p => p.y)))).values().map(Number).sort(d3.ascending)
    var hover = c.svg.append('g').st({display: 'none', pointerEvents: 'none'})
    var hLine = hover.append('line.hover-line').at({y1: 0, y2: c.height})
    var hDots = hover.appendMany('circle.hover-dot', series).at({r: 4.5, fill: s => s.color})
    c.svg.append('rect').at({width: c.width, height: c.height, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(){
        var mx = d3.mouse(this)[0]
        var yr = yrs[d3.scan(yrs, (a, b) => Math.abs(c.x(a) - mx) - Math.abs(c.x(b) - mx))]
        hover.st({display: ''})
        hLine.at({x1: c.x(yr), x2: c.x(yr)})
        var rows = series.map(s => ({s, p: s.vis.find(p => p.y == yr)})).filter(d => d.p)
        hDots.st('display', s => rows.find(r => r.s == s) ? '' : 'none')
          .at({cx: c.x(yr), cy: s => { var r = rows.find(r => r.s == s); return r ? c.y(r.p.v) : 0 }})
        rows.sort((a, b) => b.p.v - a.p.v)
        tt.html('<div class="tt-q">' + yr + '</div>' + rows.map(d =>
          '<div class="tt-row"><span><span class="k" style="background:' + d.s.color + '"></span>' + d.s.ttName +
          (d.s.ttSub ? '<span class="sub">' + d.s.ttSub + '</span>' : '') +
          '</span><span class="v">' + o.ttFmt(d.p.v) + (d.p.note ? '<span class="sub">' + d.p.note + '</span>' : '') + '</span></div>').join(''))
          .classed('tooltip-hidden', false)
        place()
      })
      .on('mouseleave', () => { hover.st({display: 'none'}); tt.classed('tooltip-hidden', true) })
    return c
  }

  function place(){
    var ttW = tt.node().offsetWidth, ex = d3.event.pageX, ey = d3.event.pageY
    var vw = document.documentElement.clientWidth
    var left = ex + 16 + ttW > window.scrollX + vw ? ex - 16 - ttW : ex + 16
    tt.st({left: Math.max(window.scrollX + 4, left), top: ey - 20})
  }

  var width = sel => Math.min(d3.select(sel).node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 28)

  // ---------- 1. shares by group and source ----------
  function drawMultiples(shares, st){
    var root = d3.select('.c-share-src .multiples').html('')
    var W = width('.c-share-src .multiples'), two = W >= 640
    var pw = two ? (W - 24)/2 : W
    var x0 = +st.from
    GROUPS.forEach(G => {
      var panel = root.append('div.panel')
      panel.append('div.panel-title').text(G.label)
      var ser = shares[G.g].filter(s => s.unit == 'households' || s.unit == 'f400' || s.src == 'sz2016' || s.src == 'szz' || s.unit == st.unit)
      var vis = [].concat.apply([], ser.map(s => s.pts.filter(p => p.y >= x0)))
      var ext = d3.extent(vis, p => p.v)
      var y = d3.scaleLinear().domain([Math.min(0, ext[0]), ext[1]]).nice(5)
      chart({
        sel: panel.append('div.chart').node(), width: pw, height: two ? 210 : 190,
        margin: {top: 8, right: 86, bottom: 24, left: 34},
        xDomain: [x0, 2026], yDomain: y.domain(), yTicks: y.ticks(5), yFmt: d => d + '%',
        series: ser.map(s => {
          var S = SRC[s.src]
          return {color: S.color, dash: S.dash, dots: s.src == 'scf' || s.src == 'scf_f400', pts: s.pts,
            label: S.short, ttName: S.name, ttSub: UNIT[s.unit], width: s.src == 'f400' ? 1.5 : 2}
        }),
        endFmt: v => d3.format('.1f')(v), ttFmt: pct, labelGap: 14,
      })
    })
  }

  // ---------- 2. latest values ----------
  function drawLatest(shares){
    var root = d3.select('.c-latest .latest').html('')
    GROUPS.forEach(G => {
      var rows = shares[G.g].slice().sort((a, b) => b.latest.v - a.latest.v)
      var ext = d3.extent(rows, d => d.latest.v)
      var x = d3.scaleLinear().domain([Math.min(0, ext[0]), ext[1]]).nice(4).range([0, 100])
      var head = root.append('div.lrow.lhead')
      head.append('div.lsrc').text(G.label)
      var axis = head.append('div.lstrip.laxis')
      axis.appendMany('span', x.ticks(4)).st({left: d => x(d) + '%'}).text(d => d + '%')
      head.append('div.lval').text('share')
      head.append('div.lwhen').text('as of')
      head.append('div.lwhy').text('why it differs')
      rows.forEach(r => {
        var S = SRC[r.src], k = r.src == 'wid' || r.src == 'rti' ? r.src + '_' + r.unit : r.src
        var row = root.append('div.lrow')
        row.append('div.lsrc').html('<span class="k" style="border-top:2px ' + (S.dash ? 'dashed ' : 'solid ') + S.color + '"></span>' + S.name + '<span class="sub">' + UNIT[r.unit] + '</span>')
        var strip = row.append('div.lstrip')
        strip.appendMany('i.grid', x.ticks(4)).st({left: d => x(d) + '%'})
        strip.append('b').st({left: x(r.latest.v) + '%', background: S.color})
        row.append('div.lval').html(pct(r.latest.v) + (r.latest.sub ? '<span class="sub">' + r.latest.sub + '</span>' : ''))
        row.append('div.lwhen').text(r.latest.when)
        row.append('div.lwhy').text(WHY[G.g + ' ' + k] || WHY[k])
      })
    })
  }

  // ---------- 3. top 0.01% cutoff ----------
  function drawCutoff(S, T, st){
    var k = {}
    T.years.forEach((y, i) => k[y] = T.toNominal[i])
    var conv = (y, v) => v == null || !k[y] ? null : st.real ? v / k[y] : v
    var cs = {}
    S.cutoffs.series.forEach(s => cs[s.key] = s)
    var pts = key => cs[key].years.filter(p => k[p.y]).map(p => ({y: p.y, v: conv(p.y, p.v),
      note: p.months && p.months < 12 ? 'Jan–' + MON[p.months - 1] + ' avg' : ''}))
    var B = T.band.top001
    var band = B.years.map((y, i) => ({y, lo: conv(y, B.lo[i]), hi: conv(y, B.hi[i])}))
    var mid = B.years.map((y, i) => ({y, v: conv(y, B.mid[i]), note: 'range ' + fmtM(conv(y, B.lo[i])) + '–' + fmtM(conv(y, B.hi[i]))}))
    var n = S.counts, f = d3.format(',')
    var W = width('.c-cut001 .chart'), mob = W < 560
    var series = [
      {pts: mid, color: '#e87ba4', dots: true, label: mob ? 'Households' : 'Households, ' + f(Math.round(n.census_households_top001_2025/100)*100),
        ttName: 'Households', ttSub: 'middle of methods'},
      {pts: pts('rti_tu'), color: '#6a4ce2', dash: '5 3', label: mob ? 'RTI tax units' : 'RTI tax units, ' + f(Math.round(n.rti_tax_units_top001_2025/100)*100),
        ttName: 'RTI', ttSub: 'tax units'},
      {pts: pts('rti_eq'), color: '#6a4ce2', label: mob ? 'RTI adults' : 'RTI adults, ' + f(Math.round(n.rti_equal_split_top001_2025/100)*100),
        ttName: 'RTI', ttSub: 'equal-split adults'},
      {pts: pts('wid_j'), color: '#00b894', label: 'WID adults',
        ttName: 'WID', ttSub: 'equal-split adults'},
    ]
    chart({
      sel: '.c-cut001 .chart', width: W, height: mob ? 260 : 340,
      margin: {top: 10, right: mob ? 132 : 216, bottom: 26, left: 50},
      xDomain: [1982, 2026], yLog: true, yDomain: [st.real ? 1.5e7 : 4e6, 6e8],
      yTicks: (st.real ? [2e7, 5e7, 1e8, 2e8, 5e8] : [5e6, 1e7, 2e7, 5e7, 1e8, 2e8, 5e8]), yFmt: d => '$' + d/1e6 + 'M',
      series, bands: [{color: '#e87ba4', pts: band}],
      endFmt: fmtM, ttFmt: fmtM, labelGap: 14,
    })
  }

  // ---------- 4. billionaires ----------
  function drawBillionaires(H, S){
    var root = d3.select('.c-bil .multiples').html('')
    var W = width('.c-bil .multiples'), two = W >= 640, pw = two ? (W - 24)/2 : W
    var f4 = H.billionaires.find(d => d.id == 'forbes400').years
    var ub = H.billionaires.find(d => d.id == 'forbes_us_bil').years
    var fz = S.series.find(d => d.key == 'forbes400_z1')
    var tot = {}
    H.dfaTotal.quarters.forEach(q => tot[q[0]] = q[1])
    var COL = {f400: '#ec4647', bil: '#6a4ce2', b50: '#257de0'}
    var mk = (pts, color, label, ttName, ttSub, dash) => ({pts, color, label, ttName, ttSub, dash})
    var usd = [
      mk(f4.map(p => ({y: p.y, v: p.total/1e3, note: p.date ? p.date.slice(0, 7) : ''})), COL.f400, 'Forbes 400', 'Forbes 400', ''),
      mk(ub.map(p => ({y: p.y, v: p.total/1e3, note: p.n + ' people, ' + p.date.slice(0, 7)})), COL.bil, 'US billionaires', 'US billionaires', ''),
      mk(ub.map(p => ({y: p.y, v: p.dfaBottom50/1e3, note: p.z1q})), COL.b50, 'Bottom 50%', 'Bottom 50%', 'DFA'),
    ]
    var share = [
      mk(fz.years.map(p => ({y: p.y, v: p.share*100, note: 'Z.1 ' + fz.z1Quarter[p.y]})), COL.f400, 'Forbes 400', 'Forbes 400', '÷ Z.1'),
      mk(ub.map(p => ({y: p.y, v: p.pctZ1, note: 'Z.1 ' + p.z1q})), COL.bil, 'US billionaires', 'US billionaires', '÷ Z.1'),
      mk(ub.map(p => ({y: p.y, v: 100*p.dfaBottom50/tot[p.z1q], note: p.z1q})), COL.b50, 'Bottom 50%', 'Bottom 50%', 'DFA'),
    ]
    var panels = [
      {title: 'Total net worth, $ trillions (nominal)', series: usd, fmt: fmtT, yFmt: d => '$' + d + 'T'},
      {title: 'Share of household net worth', series: share, fmt: pct, yFmt: d => d + '%'},
    ]
    var x0 = d3.min(share[0].pts, p => p.y)
    panels.forEach(P => {
      var panel = root.append('div.panel')
      panel.append('div.panel-title').text(P.title)
      var vis = [].concat.apply([], P.series.map(s => s.pts.filter(p => p.y >= x0)))
      var y = d3.scaleLinear().domain([0, d3.max(vis, p => p.v)]).nice(5)
      chart({
        sel: panel.append('div.chart').node(), width: pw, height: two ? 230 : 200,
        margin: {top: 8, right: two ? 108 : 136, bottom: 24, left: 38},
        xDomain: [x0, 2026], yDomain: y.domain(), yTicks: y.ticks(5), yFmt: P.yFmt,
        series: P.series, endFmt: P.fmt, ttFmt: P.fmt,
      })
    })
  }

  // ---------- 5. claims ----------
  function drawClaims(H){
    var root = d3.select('.c-claims .claims').html('')
    var key = c => /^\d{4}/.test(c.date) ? c.date : ''
    var rows = H.claims.slice().sort((a, b) => key(b).localeCompare(key(a)))
    rows.forEach(c => {
      var r = root.append('div.crow')
      r.append('div.cdate').text(/^\d{4}/.test(c.date) ? c.date : '–')
      r.append('div.cwho').text(c.who)
      r.append('div.cclaim').append('a').at({href: c.url}).text(c.claim)
      r.append('div.csrc').text(c.source)
    })
  }

  var shares
  var draw = function(data, st){
    shares = shares || buildShares(data.headlines, data.shares)
    drawMultiples(shares, st)
    drawLatest(shares)
    drawCutoff(data.shares, data.tail, st)
    drawBillionaires(data.headlines, data.shares)
    drawClaims(data.headlines)
  }
  draw.chart = chart   // shared with draw-salary.js
  return draw
})()
