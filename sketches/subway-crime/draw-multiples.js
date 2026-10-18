// One panel per felony category, years on x. Dark: Jan 1 - Jun 30. Light: Jul 1 - Oct 11
// (murders 2026: Jul - Sep). Murders 2011-2018: one gray full-year bar (count mode only). 2026 has no category data after June; the total
// panel's 2026 light segment is NYPD CompStat (dashed outline).
window.drawMultiples = function(data){
  var sel = d3.select('.c-multiples')
  var st = window.smState = window.smState || {mode: 'count'}

  sel.selectAll('.controls button')
    .classed('on', function(){ return st[this.dataset.g] == this.dataset.k })
    .on('click', function(){ st[this.dataset.g] = this.dataset.k; drawMultiples(data) })

  var panels = [
    {key: 'assault',  label: 'felony assault', row: 0},
    {key: 'robbery',  label: 'robbery',        row: 0},
    {key: 'larceny',  label: 'grand larceny',  row: 0},
    {key: 'rape',     label: 'rape',           row: 1},
    {key: 'murder',   label: 'murder',         row: 1},
    {key: 'burglary', label: 'burglary',       row: 1},
  ]
  var rate = st.mode == 'rate'
  var murderN = data.murders
  panels.forEach(pn => {
    pn.rows = data.years.map(d => {
      var v = d[pn.key], A = v[0], B = rate ? null : v[1], cs = false, full = null
      if (pn.key == 'total' && d.year == 2026 && !rate){ B = d.totalCompstatB; cs = true }
      // murders 2011-2018: Transit Bureau full-year (Jan-Dec) counts, no Jan-Jun split, so count mode only
      if (pn.key == 'murder' && A == null && !rate) full = (murderN.find(m => m.year == d.year) || {}).n
      if (rate && A != null) A = A / d.ridesA * 1e7
      return {d, A, B, cs, full, top: full != null ? full : (A || 0) + (B || 0), raw: v}
    })
    pn.max = d3.max(pn.rows, r => r.top) || 1
  })
  var rowMax = [0, 1].map(i => d3.max(panels.filter(pn => pn.row == i), pn => pn.max))

  var chartSel = sel.select('.chart').html('')
  var W = chartSel.node().getBoundingClientRect().width
  var cols = 3, gap = W < 600 ? 10 : 18
  var plotW = Math.floor((W - gap*(cols - 1) - 30 - 2*6 - cols*4) / cols)
  var row = chartSel.append('div.row').st({gap: '14px ' + gap + 'px'})
  var fmt = rate ? (v => v < 1 ? v.toFixed(2) : v.toFixed(1)) : d3.format(',')
  sel.selectAll('.key .kb-wrap, .key .kc-wrap').st({display: rate ? 'none' : ''})

  panels.forEach(pn => {
    var first = pn.key == 'assault' || pn.key == 'rape', left = first ? 30 : 6
    var c = d3.conventions({sel: row.append('div'), totalWidth: plotW + left + 4, height: 110, margin: {top: 22, right: 4, bottom: 20, left: left}})
    c.x = d3.scaleBand().domain(data.years.map(d => d.year)).range([0, c.width]).padding(.2)
    c.y = d3.scaleLinear().domain([0, rowMax[pn.row] * 1.15]).range([c.height, 0]).nice()
    c.xAxis = d3.axisBottom(c.x).tickValues([2011, 2019, 2026]).tickFormat(d => "'" + String(d).slice(2))
    c.yAxis = d3.axisLeft(c.y).ticks(3).tickFormat(d => d >= 1000 ? d/1000 + 'k' : d)
    if (rate) c.yAxis.tickFormat(null)
    if (!rate && c.y.domain()[1] <= 4) c.yAxis.ticks(c.y.domain()[1]).tickFormat(d3.format('d'))
    d3.drawAxis(c)
    util.ggPlot(c, {noX: true})
    if (!first) c.svg.selectAll('.y text').remove()
    var band = util.pandemicBand(c)
    if (pn.key == 'assault'){
      c.svg.append('path.covid-bracket').at({d: 'M ' + band.x0 + ' -2 V -5 H ' + band.x1 + ' V -2', fill: 'none', stroke: util.BAND_DARK, strokeWidth: 1})
      // narrow panels: label sits just right of the bracket so it clears the panel title
      var narrow = band.x1 - band.x0 < 34
      c.svg.append('text.covid-label').text('COVID')
        .at({x: narrow ? band.x1 + 3 : (band.x0 + band.x1)/2, y: narrow ? -2 : -8, textAnchor: narrow ? 'start' : 'middle', fontSize: 9, fill: util.BAND_DARK})
    }

    var bw = c.x.bandwidth()
    var g = c.svg.appendMany('g', pn.rows).translate(r => [c.x(r.d.year), 0])
      .on('mouseover', r => util.tt('<b>' + r.d.year + '</b> ' + pn.label + '<br>' +
        (r.full != null ? 'full year (Jan–Dec): ' + r.full + '<br><span style="color:#999">NYPD Transit Bureau; no Jan–Jun split</span>' :
         r.A == null ? 'no data' + (pn.key == 'murder' ? (rate ? '<br><span style="color:#999">no Jan–Jun split before 2019</span>' : '') : '') :
         'Jan–Jun: ' + fmt(r.A) + (rate ? ' per 10M rides' : '')) +
        (r.B != null ? '<br>' + (pn.key == 'murder' && r.d.year == 2026 ? 'Jul–Sep: ' : 'Jul 1–Oct 11: ') + fmt(r.B) + (r.cs ? ' (CompStat)' : '') : '')))
      .on('mouseout', util.ttHide)
    g.filter(r => r.A != null).append('rect')
      .at({width: bw, y: r => c.y(r.A), height: r => c.height - c.y(r.A), fill: util.NAVY})
    g.filter(r => r.B != null).append('rect')
      .at({width: bw, y: r => c.y(r.top), height: r => c.y(r.A || 0) - c.y(r.top), fill: util.LIGHT,
           stroke: r => r.cs ? util.NAVY : 'none', strokeDasharray: '2 1.5', strokeWidth: .8})
    g.filter(r => r.full != null).append('rect')
      .at({width: bw, y: r => c.y(r.full), height: r => c.height - c.y(r.full), fill: util.FULL})
    // years with no value (murder 2011-2018 in per-ride mode): one "n/a" centered over the run
    var na = pn.rows.filter(r => r.A == null && r.full == null)
    if (na.length) c.svg.append('text').text('n/a')
      .at({x: (c.x(na[0].d.year) + c.x(na[na.length - 1].d.year) + bw)/2, y: c.height - 4, textAnchor: 'middle', fontSize: 9, fill: '#9aa'})
    // hover target over the whole column
    g.append('rect').at({width: bw, height: c.height, fill: 'rgba(0,0,0,0)'})

    // 2026 label, right-aligned to the last bar; lifted above any neighbor bar the text spans
    var last = pn.rows[pn.rows.length - 1]
    if (last.A != null && !last.cs){
      var lab = c.svg.append('text.annotation').text(fmt(last.A))
        .at({x: c.x(2026) + bw, textAnchor: 'end', fontSize: 9.5, fill: util.NAVY, stroke: '#fff'})
      var x0 = c.x(2026) + bw - lab.node().getComputedTextLength() - 2
      // (clears neighbors' dark Jan-Jun bars; in count mode it may still sit over a light Jul-Oct segment)
      var top = d3.max(pn.rows.filter(r => c.x(r.d.year) + bw > x0), r => r.d.year == 2026 ? r.top : r.A || 0)
      lab.at({y: c.y(top) - 3})
    }

    c.svg.append('text.panel-title').text(pn.label).at({x: first ? -26 : 0, y: -9})
  })
}
