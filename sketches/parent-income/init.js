var GROUPS = [
  {key: 'actors', name: 'Actors', sub: 'top 50 per birth decade by Wikipedia language editions'},
  {key: 'governors', name: 'US governors', sub: 'random 45 per birth decade'},
  {key: 'congress', name: 'Members of Congress', sub: 'random 50 per birth decade'},
  {key: 'nobel', name: 'American Nobel laureates', sub: 'all, as a fixed elite reference'},
]
var DECADES = d3.range(1860, 2000, 10)
var MIN_N = 10
var state = {line: 'median', rich: 'include'}
var locked = null, hovered = null, shiftDown = false

var tooltip = d3.select('.tooltip')

fetch('data.json?v=20261210a').then(r => r.json()).then(init)

function init(data){
  var people = data.people
  people.forEach((d, i) => {
    d.i = i
    // spread the discrete occupation ranks a little so stacked fathers stay visible
    var h = Math.sin(i * 12.9898) * 43758.5453
    d.jy = (h - Math.floor(h) - .5) * 1.6
  })

  addButtons('.controls.line', 'line', [['median', 'median'], ['mean', 'mean']])
  addButtons('.controls.rich', 'rich', [['include', 'include'], ['exclude', 'leave out']])

  function stats(key){
    var ps = people.filter(d => d.g == key)
    return DECADES.map(dec => {
      var all = ps.filter(d => d.b >= dec && d.b < dec + 10)
      var win = ps.filter(d => d.b >= dec - 5 && d.b < dec + 15)
      var found = win.filter(d => d.r != null && (state.rich == 'include' || !d.w)).map(d => d.r).sort(d3.ascending)
      var nDec = all.filter(d => d.r != null && (state.rich == 'include' || !d.w)).length
      return {dec, all: all.length, n: found.length, nDec,
        mid: found.length < MIN_N ? null : state.line == 'median' ? d3.median(found) : d3.mean(found),
        q1: found.length < MIN_N ? null : d3.quantile(found, .25), q3: found.length < MIN_N ? null : d3.quantile(found, .75)}
    }).filter(d => d.all)
  }

  var nobelStats

  var panels = d3.select('.panels').appendMany('div.panel', GROUPS)
  panels.append('h3').html(d => d.name + ' <span class="sub"></span>')

  var charts = []
  panels.append('div.chart')
  panels.select('.chart').each(function(g){
    var sel = d3.select(this)
    var width = this.getBoundingClientRect().width
    var c = d3.conventions({sel, width, height: 230, margin: {left: 36, right: 8, top: 8, bottom: 34}})
    c.x.domain([1860, 2000]); c.y.domain([0, 100])
    c.xAxis.tickValues(d3.range(1860, 1990, 20)).tickFormat(d => d + 's').tickSize(0); c.yAxis.tickValues([0, 25, 50, 75, 100]).tickFormat(d => d + 'th').tickSize(0)
    c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
    c.svg.append('g').appendMany('path', [0, 25, 50, 75, 100]).at({d: v => `M0,${c.y(v)}H${c.width}`, stroke: '#fff', strokeWidth: 1})
    c.svg.append('g').appendMany('path', d3.range(1860, 2001, 20)).at({d: v => `M${c.x(v)},0V${c.height}`, stroke: '#fff', strokeWidth: 1})
    d3.drawAxis(c)
    c.svg.select('.x').translate([0, c.height + 3])
    c.svg.select('.y').translate(-3, 0)

    // everyone: the middle of the distribution by definition
    c.svg.append('path').at({d: `M0,${c.y(50)}H${c.width}`, stroke: '#666', strokeDasharray: '3 3'})
    c.svg.append('text.lab').at({x: c.width - 2, y: c.y(50) - 4, textAnchor: 'end'}).text('all US men')

    // Ivy-Plus: Chetty et al. real parent income ranks, children born 1980-91
    var ivy = data.ivy
    var ivyMid = d3.median(ivy, d => d.med)
    c.svg.append('path').at({d: `M${c.x(1980)},${c.y(ivyMid)}H${c.x(1992)}`, stroke: '#c1121f', strokeWidth: 3})
    c.svg.append('text.lab').at({x: c.x(1992), y: c.y(ivyMid) + 13, textAnchor: 'end', fill: '#c1121f'}).text('Ivy-Plus students')

    var band = c.svg.append('path').at({fill: '#1d3557', fillOpacity: .12})
    var nobelLine = c.svg.append('path').at({fill: 'none', stroke: '#888', strokeWidth: 1.5})
    var nobelLab = c.svg.append('text.lab').at({fill: '#777'})
    var dots = c.svg.append('g').appendMany('circle.dot', people.filter(d => d.g == g.key && d.r != null))
      .at({cx: d => c.x(d.b + .5), cy: d => c.y(d.r + d.jy), r: 2.6})
      .classed('rich', d => d.w)
    var line = c.svg.append('path').at({fill: 'none', stroke: '#1d3557', strokeWidth: 2.5})
    var counts = c.svg.append('g.counts').translate([0, c.height + 26])

    var chart = {g, c, dots, sel}
    chart.render = function(){
      var st = stats(g.key)
      var ok = st.filter(d => d.mid != null)
      var lineGen = d3.line().x(d => c.x(d.dec + 5)).y(d => c.y(d.mid)).defined(d => d.mid != null)
      line.at({d: lineGen(st)})
      band.at({d: d3.area().x(d => c.x(d.dec + 5)).y0(d => c.y(d.q1)).y1(d => c.y(d.q3)).defined(d => d.mid != null)(st)})
      if (g.key != 'nobel'){
        nobelLine.at({d: lineGen(nobelStats)})
        var last = nobelStats.filter(d => d.mid != null)[0]
        nobelLab.at({x: c.x(last.dec + 5) - 4, y: c.y(last.mid) + 3, textAnchor: 'end'}).text('Nobel')
      }
      dots.classed('gone', d => state.rich == 'exclude' && d.w)
      var ct = counts.selectAll('text').data(st, d => d.dec)
      var wide = c.width / 14 > 36
      ct.enter().append('text').merge(ct).at({x: d => c.x(d.dec + 5)}).text(d => wide ? d.nDec + '/' + d.all : d.nDec)
      var tot = d3.sum(st, d => d.nDec), all = d3.sum(st, d => d.all)
      d3.select(this.sel.node().parentNode).select('h3 .sub').text(`${tot} of ${all} with a parent occupation`)
    }

    // hover: nearest dot within 14px
    sel.on('mousemove', function(){
      if (d3.event.shiftKey || locked) return
      setHover(nearest(chart, d3.mouse(c.svg.node())))
    })
    sel.on('mouseleave', () => { if (!d3.event.shiftKey && !locked) setHover(null) })
    sel.on('click', function(){
      var d = nearest(chart, d3.mouse(c.svg.node()), 22)
      locked = d && locked != d ? d : null
      setHover(d && locked ? d : null)
      d3.event.stopPropagation()
    })
    charts.push(chart)
  })
  d3.select('body').on('click', () => { locked = null; setHover(null) })

  function nearest(chart, m, maxDist){
    var best = null, bd = maxDist || 14
    chart.dots.each(function(d){
      if (state.rich == 'exclude' && d.w) return
      var dx = +this.getAttribute('cx') - m[0], dy = +this.getAttribute('cy') - m[1], dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < bd){ bd = dist; best = d }
    })
    return best
  }

  function setHover(d){
    hovered = d
    charts.forEach(ch => ch.dots.classed('hi', e => e == d).filter(e => e == d).raise())
    if (!d) return tooltip.classed('tooltip-hidden', true)
    var ch = charts.find(ch => ch.g.key == d.g)
    var node = ch.dots.filter(e => e == d).node().getBoundingClientRect()
    var who = {father: 'Father', mother: 'Mother', parents: 'Parents', stepfather: 'Stepfather'}[d.basis] || 'Parent'
    tooltip.classed('tooltip-hidden', false).html(`
      <div class='nm'>${d.n}</div>
      <div>Born ${d.b}</div>
      <div>${who}: ${esc(d.o)}</div>
      <div>Census class: ${esc(d.cls)}, <span class='num'>${Math.round(d.r)}</span>th percentile${d.w ? '; article calls the family rich or famous' : ''}</div>
      <div class='q'>&ldquo;${esc(d.q)}&rdquo;</div>`)
    var tw = 250 + 18, x = node.left + window.scrollX + 10, y = node.top + window.scrollY + 12
    if (x + tw > window.scrollX + document.documentElement.clientWidth) x = node.left + window.scrollX - tw - 4
    if (x < 4) x = 4
    tooltip.st({left: x, top: y})
  }

  function esc(s){ return String(s || '').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])) }

  function addButtons(sel, key, opts){
    d3.select(sel).appendMany('button', opts).text(d => d[1])
      .classed('on', d => state[key] == d[0])
      .on('click', function(d){
        d3.event.stopPropagation()
        state[key] = d[0]
        d3.select(sel).selectAll('button').classed('on', e => state[key] == e[0])
        render()
      })
  }

  function render(){
    nobelStats = stats('nobel')
    charts.forEach(ch => ch.render())
    if (hovered && state.rich == 'exclude' && hovered.w){ locked = null; setHover(null) }
  }
  render()

  // sources and coverage
  var rows = GROUPS.map(g => {
    var ps = people.filter(d => d.g == g.key), f = ps.filter(d => d.r != null)
    return `<tr><td>${g.name}</td><td>${ps.length}</td><td>${f.length}</td><td>${Math.round(f.length / ps.length * 100)}%</td><td>${f.filter(d => d.w).length}</td><td>${Math.round(d3.median(f, d => d.r))}</td></tr>`
  }).join('')
  d3.select('.sources').html(`
    <table><tr><th></th><th>sampled</th><th>found</th><th></th><th>rich/famous</th><th>median</th></tr>${rows}</table>
    People: Wikidata (via the <a href='https://qlever.dev/wikidata'>QLever</a> endpoint), US-citizen actors with 15+ Wikipedia language editions (the 50 with the most per birth decade), holders of each state&rsquo;s governorship, members of the House or Senate, and US-citizen Nobel laureates, born 1860&ndash;1999. Parent occupation: each person&rsquo;s English Wikipedia article, read by Claude and coded to one of Song et al.&rsquo;s 70 occupational microclasses, with the sentence it came from; the mother&rsquo;s job is used only when the father&rsquo;s is missing (${d3.sum(people, d => d.r != null && d.basis == 'mother')} people). Ranks: <a href='https://osf.io/6c58f/'>Song et al. replication files</a>, the percentile of the occupation among US men born in the father&rsquo;s decade (taken as 30 years before the child), ranked by the education of the men in it, from IPUMS census samples; it is a stand-in for income, and it ranks every business owner, from a corner store to a railroad, in one &ldquo;managers&rdquo; class ranked between the 60th and 75th percentiles. Ivy-Plus: <a href='https://opportunityinsights.org/data/'>Opportunity Insights</a> college mobility table 3, the median parent income percentile of students at the twelve Ivy-Plus colleges, by child birth year 1980&ndash;91, interpolated from quintile and top-share columns; it measures actual income, not occupation. Lines are medians (or means) over 20-year windows centred on each decade, drawn where ${MIN_N} or more people have a parent job; the band spans the middle half. Counts under each panel: people with a parent job / people sampled, per birth decade (on narrow screens only the first). Articles mention parents far more often for people with famous or rich families, and foreign-born people&rsquo;s fathers are ranked as if they had worked in the US.`)
}
