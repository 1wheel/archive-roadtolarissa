// style-stripes: homage to Ed Hawkins' warming stripes. One stripe per data-vis show
// (date order), colored by the median age of its known works at show time.
// Blue = new work, red = old work. Hover for the show, click opens moma.org.
window.views = window.views || {}
window.views['style-stripes'] = function(sel, data){
  // Hawkins' palette: ColorBrewer Blues 8 (dark to light) then Reds 8 (light to dark)
  var PAL = ['#08306b','#08519c','#2171b5','#4292c6','#6baed6','#9ecae1','#c6dbef','#deebf7',
             '#fee0d2','#fcbba1','#fc9272','#fb6a4a','#ef3b2c','#cb181d','#a50f15','#67000d']

  function median(a){
    a = a.slice().sort(d3.ascending)
    var m = a.length >> 1
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
  }

  var all = data.shows.filter(s => s.is_dataviz && s.year).map(s => {
    var seen = {}, ages = []
    s.work_ids.forEach(id => {
      var w = data.works[id]
      if (!w || !w.year_made || seen[id]) return
      seen[id] = 1
      ages.push(Math.max(0, s.year - w.year_made))
    })
    var t = s.start && s.start.length >= 7 ? new Date(s.start.length == 7 ? s.start + '-15' : s.start) : new Date(s.year, 6, 1)
    return {s: s, ages: ages, med: ages.length ? median(ages) : null, t: t}
  }).filter(d => d.med != null)
    .sort((a, b) => a.t - b.t || d3.ascending(a.s.id, b.s.id))

  // center the diverging scale on the median of show medians, like Hawkins' reference period
  var center = median(all.map(d => d.med))
  var maxAge = d3.max(all, d => d.med)
  var sq = d3.scaleSqrt().domain([0, center, maxAge]).range([0, .5, 1]).clamp(true)
  function color(age){ return PAL[Math.min(PAL.length - 1, Math.floor(sq(age) * PAL.length))] }

  var state = {set: 'all', x: 'show'}

  sel.html('').classed('style-stripes', true)
  sel.append('h3').text('Canon warming')
  var controls = sel.append('div.controls')
  function toggle(label, key, opts){
    var ctl = controls.append('div.ctl')
    ctl.append('span.ctl-label').text(label)
    var g = ctl.append('div.toggle')
    g.appendMany('button', opts).text(d => d[1])
      .classed('on', d => state[key] == d[0])
      .on('click', d => {
        state[key] = d[0]
        g.selectAll('button').classed('on', e => state[key] == e[0])
        render()
      })
  }
  toggle('Shows', 'set', [['all', 'All data-vis'], ['core', 'Core'], ['complete', 'Complete lists']])
  toggle('Spacing', 'x', [['show', 'One per show'], ['time', 'Calendar time']])

  var chartSel = sel.append('div.chart')
  var tt = d3.select('body').selectAll('.style-stripes-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip style-stripes-tt tooltip-hidden').merge(tt)

  function render(){
    var rows = all.filter(d => state.set == 'all' || (state.set == 'core' ? d.s.fit == 'core' : d.s.list_complete))
    var W = Math.min(1000, chartSel.node().getBoundingClientRect().width || 1000)
    var H = Math.round(Math.max(160, Math.min(380, W * .38)))
    chartSel.html('')
    var svg = chartSel.append('svg').at({width: W, height: H})

    var n = rows.length
    if (state.x == 'show'){
      rows.forEach((d, i) => { d.x0 = W * i / n; d.x1 = W * (i + 1) / n })
    } else {
      var x = d3.scaleTime().domain([rows[0].t, new Date(2027, 0, 1)]).range([0, W])
      rows.forEach((d, i) => {
        var next = rows[i + 1]
        d.x0 = x(d.t)
        d.x1 = Math.max(d.x0 + 2, next ? x(next.t) : W)
      })
    }

    svg.appendMany('rect.stripe', rows)
      .at({x: d => d.x0, width: d => d.x1 - d.x0 + .5, y: 0, height: H, fill: d => color(d.med)})
      .classed('fd', d => d.s.id == '5926')
      .on('mouseover', function(d){
        d3.select(this).classed('hover', true)
        tt.classed('tooltip-hidden', false).html(
          '<div class="tt-h">' + d.s.title + '</div>' +
          '<div class="tt-line">' + (d.s.start ? d.s.start.slice(0, 7) : d.s.year) + (d.s.venue != 'MoMA' ? ' · ' + d.s.venue : '') + '</div>' +
          '<div class="tt-big">' + d3.format('.0f')(d.med) + ' yrs median age</div>' +
          '<div class="tt-note">' + d.ages.length + ' dated works' + (d.s.list_complete ? '' : ' (partial list)') + '</div>')
      })
      .on('mousemove', function(){
        var e = d3.event, tw = tt.node().offsetWidth
        var left = e.pageX + 14
        if (left + tw > window.scrollX + window.innerWidth - 8) left = e.pageX - tw - 14
        tt.st({left: left, top: e.pageY + 14})
      })
      .on('mouseout', function(){
        d3.select(this).classed('hover', false)
        tt.classed('tooltip-hidden', true)
      })
      .on('click', d => { if (d.s.url) window.open(d.s.url, '_blank') })
  }

  render()
  var lastW = 0
  window.addEventListener('resize', () => {
    var w = chartSel.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 4){ lastW = w; render() }
  })
}
