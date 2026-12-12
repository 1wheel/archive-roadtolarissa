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

fetch('data.json?v=20261211b').then(r => r.json()).then(init)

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
    var c = d3.conventions({sel, totalWidth: width, height: 230, margin: {left: 36, right: 8, top: 8, bottom: 34}})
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
      if (d3.event.shiftKey || locked || locked50) return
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
  d3.select('body').on('click.old', () => { locked = null; setHover(null) })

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

// 1950 census section: people born 1931-50 linked to their childhood household
var G50 = [
  ['nobel', 'Nobel laureates', 'Nobel'], ['nas', 'National Academy of Sciences', 'Nat. Academy'], ['governors', 'Governors', 'Governors'], ['senators', 'Senators', 'Senators'],
  ['actors', 'Actors', 'Actors'], ['novelists', 'Novelists', 'Novelists'], ['generals', 'Generals and admirals', 'Generals'], ['representatives', 'Representatives', 'House'], ['athletes', 'Athletes', 'Athletes'],
]
var s50 = {m: 'ro'}, locked50 = null

fetch('data1950.json?v=20261211b').then(r => r.json()).then(function(data){
  var people = data.people, cov = data.cov
  people.forEach((d, i) => { var h = Math.sin(i * 78.233) * 43758.5453; d.jy = h - Math.floor(h) - .5 })
  var med = (g, m) => d3.median(people.filter(d => d.g == g && d[m] != null), d => d[m])
  G50.sort((a, b) => med(b[0], 'ro') - med(a[0], 'ro'))

  d3.select('.controls.m50').appendMany('button', [['ro', 'father&rsquo;s occupation'], ['ri', '1949 family income']]).html(d => d[1])
    .classed('on', d => s50.m == d[0])
    .on('click', function(d){
      d3.event.stopPropagation()
      s50.m = d[0]; locked50 = null; hover50(null)
      d3.select('.controls.m50').selectAll('button').classed('on', e => s50.m == e[0])
      render50()
    })

  var sel = d3.select('.chart50')
  var width = sel.node().getBoundingClientRect().width
  var narrow = width < 560
  var rowH = 34
  var c = d3.conventions({sel, totalWidth: width, height: rowH * G50.length, margin: {left: narrow ? 112 : 190, right: narrow ? 34 : 60, top: 6, bottom: 26}})
  c.x.domain([0, 100])
  c.xAxis.tickValues([0, 25, 50, 75, 100]).tickFormat(d => d + 'th').tickSize(0)
  c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
  c.svg.append('g').appendMany('path', [0, 25, 50, 75, 100]).at({d: v => `M${c.x(v)},0V${c.height}`, stroke: '#fff'})
  c.svg.append('g').appendMany('path', d3.range(1, G50.length)).at({d: i => `M0,${i * rowH}H${c.width}`, stroke: '#fff', strokeWidth: 2})
  c.yAxis.tickValues([])
  d3.drawAxis(c)
  c.svg.select('.x').translate([0, c.height + 3])
  c.svg.append('path').at({d: `M${c.x(50)},0V${c.height}`, stroke: '#666', strokeDasharray: '3 3'})

  var rows = c.svg.appendMany('g', G50).translate((d, i) => [0, i * rowH])
  rows.append('text').at({x: -8, y: rowH / 2 - 2, textAnchor: 'end', fill: '#2a2a2a'}).st({fontSize: 12}).text(d => narrow ? d[2] : d[1])
  var nTxt = rows.append('text').at({x: -8, y: rowH / 2 + 11, textAnchor: 'end'}).st({fontSize: 10})
  var medTxt = rows.append('text').at({x: c.width + 6, y: rowH / 2 + 4}).st({fontSize: 12, fill: '#1d3557', fontWeight: 600})
  var medTick = rows.append('path').at({stroke: '#1d3557', strokeWidth: 3})
  var dots = c.svg.append('g').appendMany('circle.dot', people)
    .at({r: 2.8})
    .classed('rich', d => d.basis != 'father')

  function render50(){
    var m = s50.m
    dots.classed('gone', d => d[m] == null)
      .at({cx: d => c.x(d[m] == null ? 0 : d[m]), cy: d => G50.findIndex(g => g[0] == d.g) * rowH + rowH / 2 + d.jy * (rowH - 10)})
    nTxt.text(g => {
      var k = cov[g[0]]
      return m == 'ro' ? narrow ? `${k.occ} of ${k.eligible}` : `${k.occ} of ${k.eligible} linked` : narrow ? `${k.income} incomes` : `${k.income} with income read`
    })
    medTick.at({d: g => { var v = med(g[0], m); return v == null ? '' : `M${c.x(v)},3V${rowH - 3}` }})
    medTxt.text(g => { var v = med(g[0], m), n = people.filter(d => d.g == g[0] && d[m] != null).length; return v == null ? '' : n < 5 ? '(' + Math.round(v) + ')' : Math.round(v) })
  }
  render50()

  function nearest50(mm, maxDist){
    var best = null, bd = maxDist || 14
    dots.each(function(d){
      if (d[s50.m] == null) return
      var dx = +this.getAttribute('cx') - mm[0], dy = +this.getAttribute('cy') - mm[1], dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < bd){ bd = dist; best = d }
    })
    return best
  }
  sel.on('mousemove', function(){
    if (d3.event.shiftKey || locked50) return
    hover50(nearest50(d3.mouse(c.svg.node())))
  })
  sel.on('mouseleave', () => { if (!d3.event.shiftKey && !locked50) hover50(null) })
  sel.on('click', function(){
    var d = nearest50(d3.mouse(c.svg.node()), 22)
    locked50 = d && locked50 != d ? d : null
    hover50(d && locked50 ? d : null)
    d3.event.stopPropagation()
  })
  d3.select('body').on('click.n50', () => { if (locked50){ locked50 = null; hover50(null) } })
  tooltip.on('click', () => d3.event.stopPropagation())

  function hover50(d){
    dots.classed('hi', e => e == d).filter(e => e == d).raise()
    tooltip.classed('locked', !!locked50)
    if (!d) return tooltip.classed('tooltip-hidden', true)
    var node = dots.filter(e => e == d).node().getBoundingClientRect()
    var occ = d.occ.length > 110 ? d.occ.slice(0, 108) + '&hellip;' : esc(d.occ)
    tooltip.classed('tooltip-hidden', false).html(`
      <div class='nm'>${esc(d.n)}</div>
      <div>Born ${d.b}; 1950 census: ${esc(d.child)}, ${esc(d.where)}</div>
      <div>${d.basis == 'father' ? 'Father' : 'Household'}: ${esc(d.father)}</div>
      <div>${d.basis == 'father' ? 'Occupation' : 'Note'}: ${occ}${d.ind ? ', ' + esc(d.ind) : ''}</div>
      <div>${d.ro == null ? 'No occupation rank' : `Census class: ${esc(d.cls)}, <span class='num'>${Math.round(d.ro)}</span>th percentile`}</div>
      <div>${d.inc == null ? 'Not on a sample line, no income asked' : `1949 family income: <span class='num'>$${d3.format(',')(d.inc)}</span>, <span class='num'>${Math.round(d.ri)}</span>th percentile`}</div>
      <div class='q'>${locked50 ? `<a href='${d.url}' target='_blank'>search the 1950 census for this family</a> (enumeration district ${esc(d.ed)})` : 'click to lock and get the census link'}</div>`)
    var tw = 250 + 18, x = node.left + window.scrollX + 10, y = node.top + window.scrollY + 12
    if (x + tw > window.scrollX + document.documentElement.clientWidth) x = node.left + window.scrollX - tw - 4
    if (x < 4) x = 4
    tooltip.st({left: x, top: y})
  }
  function esc(s){ return String(s || '').replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c])) }

  var tot = k => d3.sum(G50, g => cov[g[0]][k])
  var trs = G50.map(g => { var k = cov[g[0]]; return `<tr><td>${g[1]}</td><td>${k.eligible}</td><td>${k.searched}</td><td>${k.candidate}</td><td>${k.matched}</td><td>${Math.round(k.matched / k.searched * 100)}%</td><td>${k.occ}</td><td>${k.income}</td><td>${Math.round(med(g[0], 'ro'))}</td><td>${med(g[0], 'ri') == null ? '' : Math.round(med(g[0], 'ri'))}</td></tr>` }).join('')
  d3.select('.sources50').html(`
    <table><tr><th></th><th>born 1931&ndash;50</th><th>searched</th><th>candidates</th><th>linked</th><th></th><th>occupation</th><th>income</th><th>median occ.</th><th>median inc.</th></tr>${trs}</table>
    People: Wikidata via <a href='https://qlever.dev/wikidata'>QLever</a>, US-born, born April 1931 to March 1950 so they would be children in the April 1950 census: actors, novelists and athletes (baseball, football and basketball players) with a Wikipedia article, members of the National Academy of Sciences, US generals and admirals, governors, senators, representatives and Nobel laureates. Everyone eligible was searched. A person in two groups (a House member who became a senator) appears in both. Records: the National Archives&rsquo; <a href='https://1950census.archives.gov/'>1950 census</a> name index (machine-read with volunteer corrections), searched by surname in the birth county and in the towns Wikipedia says the person grew up in or moved to, then with spelling variants (Mc/Mac, doubled letters, -son/-sen, common handwriting misreadings such as n/u and a/o), by given name or father&rsquo;s given name plus surname, and statewide when the counties gave nothing. Claude screened up to nine candidate page images per person and read the best one closely, accepting a household when the child&rsquo;s first name (legal name, middle name or nickname), age (within a year, or two when a parent&rsquo;s name also fits) and birth state fit and, where Wikipedia or Wikidata named the parents, their names too (confidence 0.7 or higher; most are 0.95). Children whose household runs onto the next census sheet are often still missed. The father&rsquo;s occupation and industry, as written by the enumerator, were coded to <a href='https://www.pnas.org/doi/10.1073/pnas.1905094116'>Song et al.</a>&rsquo;s 70 occupational classes and ranked among US men born in the father&rsquo;s decade. ${tot('matched') - people.filter(d => d.basis == 'father').length} linked children had no father at home; for them the hollow dot ranks the household head (a mother or grandparent). One person in five in 1950 was on a &ldquo;sample line&rdquo; and was asked 1949 income; when that was the father, his own and his relatives&rsquo; income were summed and ranked against all US families&rsquo; 1949 incomes from Census report <a href='https://www2.census.gov/library/publications/1951/demographics/p60-07.pdf'>P60-7</a>, table 4. Medians in parentheses rest on fewer than five people.`)
})
