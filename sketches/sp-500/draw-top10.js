// Concentration: the share of members' summed company market cap held by the ten
// largest (sp500-aggregates.json top10_share; total company caps, not S&P's
// float-adjusted weights; CRSP market equity from the monthly panel), every quarter
// with >= 65% of members valued. The band runs from lo (unvalued members filled in at
// the median cap) to hi (valued members only), so it widens where coverage is thin; any
// years resting on caps rebuilt from Open Source Asset Pricing are veiled. Dashed: the largest company.
window.drawTop10 = function(data){
  var sel = util.resetChart('.c-top10 .chart')
  if (!sel.node()) return
  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Share of members’ market cap held by the ten largest')
  var T = data.agg && data.agg.top10_share
  if (!T){ sel.append('div.sp-note').text(data.pending ? 'Loading…' : 'Market data did not load.'); return }
  var S = T.series.slice().sort(function(a, b){ return a.t - b.t })
  var isMobile = util.isMobile(sel), totalWidth = util.chartWidth(sel)
  // the same margins as the decile and lifespan charts, whose end labels it shares
  var margin = isMobile ? {top: 12, right: 64, bottom: 40, left: 36} : {top: 12, right: 150, bottom: 48, left: 50}

  var plot = sel.append('div')
  var c = d3.conventions({sel: plot, totalWidth: totalWidth, height: isMobile ? 220 : 280, margin: margin})
  c.x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, c.width])
  var yMax = Math.max(0.5, Math.ceil(d3.max(S, function(d){ return d.top10_share_hi }) * 10) / 10)
  c.y = d3.scaleLinear().domain([0, yMax]).range([c.height, 0])
  var yTicks = d3.range(0, yMax + 1e-9, 0.1)
  var xTicks = c.x.ticks(isMobile ? 5 : 8)
  c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8).tickFormat(d3.format('d'))
  c.yAxis = d3.axisLeft(c.y).tickValues(yTicks).tickFormat(d3.format('.0%'))
  util.ggAxes(c, {yTicks: yTicks, xTicks: xTicks})

  // years whose ten largest rest on OSAP-rebuilt caps: veiled
  var est = S.filter(function(d){ return d.top10_from_osap > 0 })
  var estFrom = est.length && Math.floor(d3.min(est, function(d){ return d.t })), estTo = est.length && Math.floor(d3.max(est, function(d){ return d.t }))
  if (est.length){
    var e0 = Math.max(0, c.x(d3.min(est, function(d){ return d.t }) - 0.5)), e1 = c.x(d3.max(est, function(d){ return d.t }) + 0.5)
    c.svg.append('rect').at({x: e0, width: e1 - e0, height: c.height, fill: '#fff', opacity: 0.5})
    c.svg.append('text').text('estimates').at({x: (e0 + e1) / 2, y: 13, textAnchor: 'middle', fontSize: 10, fill: '#888'})
  }

  var NAVY = '#1d3557', GREY = '#666'
  var xf = function(d){ return c.x(d.t) }
  c.svg.append('path').at({d: d3.area().x(xf).y0(function(d){ return c.y(d.top10_share_lo) }).y1(function(d){ return c.y(d.top10_share_hi) })(S),
    fill: NAVY, opacity: 0.18})
  ;['top10_share_lo', 'top10_share_hi'].forEach(function(k){
    c.svg.append('path').at({d: d3.line().x(xf).y(function(d){ return c.y(d[k]) })(S),
      fill: 'none', stroke: NAVY, strokeWidth: 1.6, strokeLinejoin: 'round'})
  })
  c.svg.append('path').at({d: d3.line().x(xf).y(function(d){ return c.y(d.top1_share_hi) })(S),
    fill: 'none', stroke: GREY, strokeWidth: 1.3, strokeDasharray: '4 3', strokeLinejoin: 'round'})

  function share(d){
    var lo = d.top10_share_lo, hi = d.top10_share_hi
    return Math.abs(hi - lo) < 0.005 ? (100 * hi).toFixed(1) + '%' : Math.round(100 * lo) + '–' + Math.round(100 * hi) + '%'
  }
  // ---- end labels (two lines on phones, where the right margin is 64px) ----
  var last = S[S.length - 1], lx = c.x(last.t)
  function endLabel(v, lines, color){
    c.svg.append('circle').at({cx: lx, cy: c.y(v), r: 3, fill: color, stroke: '#fff', strokeWidth: 1})
    lines.forEach(function(txt, i){
      c.svg.append('text').text(txt).at({x: lx + 8, y: c.y(v) + 4 + i * 13, fontSize: 11, fontWeight: i ? 400 : 600, fill: color,
        stroke: '#fff', strokeWidth: 2.6}).st({paintOrder: 'stroke'})
    })
  }
  var top1 = (100 * last.top1_share_hi).toFixed(1) + '%'
  endLabel(last.top10_share_hi, isMobile ? ['top 10', share(last)] : ['top 10 ' + share(last)], NAVY)
  endLabel(last.top1_share_hi, isMobile ? ['largest', top1] : ['largest ' + top1], GREY)

  // ---- hover: the nearest point; the tooltip lists that date's ten largest ----
  var guide = c.svg.append('line').at({y1: 0, y2: c.height, stroke: '#999', strokeWidth: 1}).st({display: 'none', pointerEvents: 'none'})
  util.hover(c.svg.append('rect').at({width: c.width, height: c.height, fill: 'transparent'}),
    function(){
      var t = c.x.invert(util.pointer(this)[0])
      var d = S.reduce(function(a, b){ return Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a })
      guide.at({x1: c.x(d.t), x2: c.x(d.t)}).st({display: null})
      var list = (T.top10_by_year || {})[d.q] || []
      var html = '<div class="tt-tick">' + d.q + '</div>'
        + '<div class="tt-row">top 10 <b>' + share(d) + '</b></div>'
        + '<div class="tt-row">' + d.with_cap + ' of ' + d.members + ' members valued</div>'
      if (list.length) html += '<div class="tt-list">' + list.map(function(e, i){
        return (i + 1) + '. ' + util.esc(util.fixName(e.name)) + ' <b>' + (100 * e.share_hi).toFixed(1) + '%</b>' }).join('<br>') + '</div>'
      util.showTip(html)
    },
    function(){ guide.st({display: 'none'}); util.hideTip() })

  if (est.length) sel.append('div.sp-credit').text('Some of the ten largest caps in ' + estFrom + '–' + estTo
    + ' are rebuilt from Chen & Zimmermann, Open Source Asset Pricing (CC-BY).')
}
