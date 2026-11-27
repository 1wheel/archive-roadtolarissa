// Why companies left: every removal from the index per calendar year (by the S&P
// effective date), stacked by exit reason, from sp500-aggregates.json
// exit_reasons.by_year. Renumberings of one company are not exits and are left out.
// count / share toggle; click a legend key to show that reason alone. Hover a
// segment for its count and who left (names from sp500-stints.json). Shares the
// time axis of the other charts. The pale top of a segment is the part whose reason
// was classified with medium or low confidence (left.conf in sp500-stints.json).
window.drawExits = function(data){
  var sel = util.resetChart('.c-exits .chart')
  if (!sel.node()) return
  var head = sel.append('div.sp-head')
  head.append('span.sp-title').text('Why companies left the index')
  var ex = data.agg && data.agg.exit_reasons
  if (!ex){ sel.append('div.sp-note').text(data.pending ? 'Loading…' : 'Exit reasons did not load.'); return }

  function mode(){ return window.__exitMode === 'share' ? 'share' : 'count' }
  util.buttons(head, [['count', 'count'], ['share', 'share']], mode, function(m){ window.__exitMode = m; render() })

  // legend keys double as filters (built once; a click redraws the bars)
  var keys = util.REASONS
  var legend = sel.append('div.sp-legend')
  var legKeys = legend.appendMany('span.sp-key.click', keys)
    .on('click', function(k){ window.__exitIso = window.__exitIso === k ? null : k; render() })
  legKeys.append('i').st({background: function(k){ return util.REASON_COLOR[k] }})
  legKeys.append('span').text(function(k){ return util.REASON_LABEL[k] })
  var confKey = legend.append('span.sp-key')
  confKey.append('i').st({background: 'linear-gradient(#a9a9a9 50%, rgba(169,169,169,.4) 50%)'})
  confKey.append('span').text('pale: reason less certain')
  var plot = sel.append('div')

  var firstYear = Math.ceil(util.X_DOMAIN[0]), lastYear = Math.floor(data.asOf)
  var partial = data.asOf < lastYear + 0.99
  var years = ex.by_year.filter(function(d){ return d.year >= firstYear && d.year <= lastYear }).map(function(d){
    var o = {year: d.year, total: 0}
    keys.forEach(function(k){ o[k] = d[k] || 0; o.total += o[k] })
    return o
  })
  // who left, by (year of the S&P effective date, reason), with the name in use then, and
  // how many of those reasons are medium or low confidence
  var who = {}, unsure = {}, reshuffle = 0
  data.spans.forEach(function(s){
    var l = s.facts && s.facts.left
    if (!l || !l.date || !l.reason) return
    var k = l.date.slice(0, 4) + '|' + l.reason
    ;(who[k] = who[k] || []).push(l.name || s.name)
    if (l.conf === 'med' || l.conf === 'low') unsure[k] = (unsure[k] || 0) + 1
    if (l.date === '1976-07-01' && l.reason === 'other') reshuffle++
  })

  function render(){
    var iso = keys.indexOf(window.__exitIso) >= 0 ? window.__exitIso : null
    legKeys.classed('off', function(k){ return iso && k !== iso })
    var md = mode(), isMobile = util.isMobile(sel), totalWidth = util.chartWidth(sel)
    var margin = {top: 20, right: isMobile ? 14 : 24, bottom: 28, left: isMobile ? 36 : 50}
    plot.html('').attr('style', null)
    var c = d3.conventions({sel: plot, totalWidth: totalWidth, height: isMobile ? 200 : 250, margin: margin})

    var show = iso ? [iso] : keys, segs = []
    years.forEach(function(d){
      var y0 = 0
      show.forEach(function(k){
        var v = md === 'share' ? (d.total ? d[k] / d.total : 0) : d[k]
        // the less certain part sits on top of the segment
        var u = d[k] ? Math.min(d[k], unsure[d.year + '|' + k] || 0) / d[k] : 0
        if (v > 0) segs.push({d: d, k: k, y0: y0, y1: y0 + v, ym: y0 + v * (1 - u)})
        y0 += v
      })
      d.top = y0
    })
    var top = d3.max(years, function(d){ return d.top }) || 1
    var yMax = md === 'share' ? (iso ? Math.min(1, Math.ceil(top * 5) / 5) : 1) : Math.ceil(top / 10) * 10
    var yStep = md === 'share' ? (yMax > 0.5 ? 0.25 : 0.1) : (yMax > 40 ? 20 : 10)
    var yTicks = d3.range(0, yMax + 1e-9, yStep)
    c.x = d3.scaleLinear().domain(util.X_DOMAIN).range([0, c.width])
    c.y = d3.scaleLinear().domain([0, yMax]).range([c.height, 0])
    var xTicks = c.x.ticks(isMobile ? 5 : 8)
    c.xAxis = d3.axisBottom(c.x).ticks(isMobile ? 5 : 8).tickFormat(d3.format('d'))
    c.yAxis = d3.axisLeft(c.y).tickValues(yTicks).tickFormat(md === 'share' ? d3.format('.0%') : d3.format('d'))
    util.ggAxes(c, {yTicks: yTicks, xTicks: xTicks})

    // one rect per (year, reason); a sliver of panel colour between stacked segments.
    // The pale overlay marks the less certain part.
    function gap(h){ return h > 2.5 ? h - 0.75 : h }
    var segG = c.svg.append('g')
    var segSel = segG.appendMany('g', segs)
    segSel.append('rect').at({
      x: function(s){ return c.x(s.d.year) + 0.5 },
      width: function(s){ return Math.max(1, c.x(s.d.year + 1) - c.x(s.d.year) - 1) },
      y: function(s){ return c.y(s.y1) },
      height: function(s){ return Math.max(0.5, gap(c.y(s.y0) - c.y(s.y1))) },
      fill: function(s){ return util.REASON_COLOR[s.k] },
      opacity: function(s){ return partial && s.d.year === lastYear ? 0.6 : 1 }
    })
    segSel.filter(function(s){ return s.ym < s.y1 }).append('rect').at({
      x: function(s){ return c.x(s.d.year) + 0.5 },
      width: function(s){ return Math.max(1, c.x(s.d.year + 1) - c.x(s.d.year) - 1) },
      y: function(s){ return c.y(s.y1) },
      height: function(s){ return Math.max(0.5, Math.min(c.y(s.ym), c.y(s.y0) - 0.75) - c.y(s.y1)) },
      fill: '#fff', opacity: 0.6
    })
    util.hover(segSel, function(s){
      var names = who[s.d.year + '|' + s.k] || [], nu = unsure[s.d.year + '|' + s.k] || 0
      var html = '<div class="tt-tick">' + s.d.year + (partial && s.d.year === lastYear ? ', to ' + util.asOfLabel(data, true) : '') + '</div>'
        + '<div class="tt-row"><span class="tt-sw" style="background:' + util.REASON_COLOR[s.k] + '"></span><b>' + util.REASON_LABEL[s.k] + '</b></div>'
        + '<div class="tt-row"><b>' + s.d[s.k] + '</b> of ' + s.d.total + ' exits (' + Math.round(100 * s.d[s.k] / s.d.total) + '%)</div>'
      if (nu) html += '<div class="tt-row tt-by">' + (nu === s.d[s.k] ? (nu > 1 ? 'all of these reasons are' : 'this reason is')
        : nu + ' of these reasons ' + (nu > 1 ? 'are' : 'is')) + ' medium or low confidence</div>'
      if (names.length) html += '<div class="tt-list">' + names.slice(0, 8).map(util.esc).join(', ')
        + (names.length > 8 ? ', and ' + (names.length - 8) + ' more' : '') + '</div>'
      util.showTip(html)
    }, util.hideTip)

    c.svg.append('text').text(md === 'share' ? 'share of the year’s exits' : 'exits per year')
      .at({x: 0, y: -8, fontSize: 11, fill: '#888'})
    if (partial && md === 'count'){
      // right-aligned to the partial year, above every bar under the label's ~60px
      var under = years.filter(function(d){ return c.x(lastYear + 1) - c.x(d.year + 1) < 60 })
      c.svg.append('text').text('to ' + util.asOfLabel(data, true))
        .at({x: c.x(lastYear + 1), y: c.y(d3.max(under, function(d){ return d.top })) - 5, textAnchor: 'end', fontSize: 10, fill: '#888',
          stroke: '#EAECED', strokeWidth: 2.6}).st({paintOrder: 'stroke'})
    }
    // the July 1976 reshuffle, when the index first took in banks and insurers: the tall grey bar
    var y76 = years.filter(function(d){ return d.year === 1976 })[0]
    if (y76 && reshuffle && md === 'count' && (!iso || iso === 'other')){
      var t76 = iso ? y76.other : y76.top
      c.svg.append('text').text(isMobile ? '1976 reshuffle' : 'July 1976: banks and insurers added, ' + reshuffle + ' others dropped')
        .at({x: c.x(1977) + 3, y: c.y(t76) + 8, fontSize: 10, fill: '#777', stroke: '#EAECED', strokeWidth: 2.6})
        .st({paintOrder: 'stroke', pointerEvents: 'none'})
    }
  }
  render()
}
