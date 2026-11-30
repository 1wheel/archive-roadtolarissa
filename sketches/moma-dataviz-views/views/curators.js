window.views = window.views || {}

window.views['curators'] = function(sel, data){
  var root = sel.append('div.v-curators')
  root.append('h3').text('Who curated MoMA’s data-vis shows')

  var fixName = {'Patricia Juncosa-Vecchierini': 'Patricia Juncosa Vecchierini'}
  var notPeople = {'Research Assistant': 1}

  var allShows = data.shows.map(function(d){
    var curators = (d.curators || [])
      .filter(function(c){ return !notPeople[c] })
      .map(function(c){ return fixName[c] || c })
    return Object.assign({}, d, {curators: curators, y: +d.year})
  }).filter(function(d){ return d.y })

  var filters = [
    {key: 'core', label: 'core', fn: function(d){ return d.fit == 'core' }},
    {key: 'dataviz', label: 'data-vis', fn: function(d){ return d.is_dataviz }},
    {key: 'all', label: 'all candidates', fn: function(d){ return true }},
  ]
  var state = {filter: 'dataviz'}

  var controls = root.append('div.controls')
  var ctl = controls.append('div.ctl')
  ctl.append('span.lbl').text('Shows')
  var toggle = ctl.append('div.toggle')
  toggle.appendMany('button', filters)
    .text(function(d){ return d.label })
    .on('click', function(d){ state.filter = d.key; render() })

  var key = controls.append('div.ctl.key')
  key.append('span').html('<svg width=10 height=10><circle cx=5 cy=5 r=4 class="m core"/></svg> core')
  key.append('span').html('<svg width=10 height=10><circle cx=5 cy=5 r=3.5 class="m"/></svg> borderline')
  key.append('span').html('<svg width=10 height=10><circle cx=5 cy=5 r=3.5 class="m out"/></svg> out')

  var chartSel = root.append('div.chart')
  var tt = d3.select('body').selectAppend('div.tooltip.curators-tt.tooltip-hidden')

  function render(){
    tt.classed('tooltip-hidden', true)
    toggle.selectAll('button').classed('on', function(d){ return d.key == state.filter })
    key.select('span:last-child').style('display', state.filter == 'all' ? '' : 'none')

    var shows = allShows.filter(filters.find(function(d){ return d.key == state.filter }).fn)

    // one row per curator with 2+ shows; the rest pooled
    var byCurator = {}
    shows.forEach(function(s){
      s.curators.forEach(function(c){ (byCurator[c] = byCurator[c] || []).push(s) })
    })
    var rows = d3.entries(byCurator)
      .filter(function(d){ return d.value.length > 1 })
      .map(function(d){ return {name: d.key, shows: d.value} })
    rows.forEach(function(r){
      r.first = d3.min(r.shows, function(d){ return d.y })
      r.last = d3.max(r.shows, function(d){ return d.y })
    })
    rows.sort(function(a, b){ return a.first - b.first || b.shows.length - a.shows.length })
    var named = {}
    rows.forEach(function(r){ named[r.name] = 1 })

    var pooled = shows.filter(function(s){
      return s.curators.length && !s.curators.some(function(c){ return named[c] })
    })
    var unknown = shows.filter(function(s){ return !s.curators.length })
    if (pooled.length) rows.push({name: 'curators with one show', shows: pooled, pool: true})
    if (unknown.length) rows.push({name: 'no curator listed', shows: unknown, pool: true})

    // stack same-year shows within a row
    var r = 3.6, step = 7.6, rowPad = 7
    rows.forEach(function(row){
      var count = {}
      row.marks = row.shows.slice()
        .sort(function(a, b){ return a.y - b.y || (a.start || '').localeCompare(b.start || '') })
        .map(function(s){
          var i = count[s.y] = (count[s.y] || 0) + 1
          return {show: s, row: row, i: i - 1}
        })
      row.maxStack = d3.max(d3.values(count))
      row.h = Math.max(16, (row.maxStack - 1)*step + 2*r + rowPad*2)
    })
    var yPos = 0
    rows.forEach(function(row){ row.top = yPos; yPos += row.h })

    chartSel.html('')
    var width = Math.min(1000, root.node().getBoundingClientRect().width || 1000)
    var mobile = width < 600
    var marginLeft = mobile ? 118 : 196
    var c = d3.conventions({
      sel: chartSel.append('div'),
      width: width - marginLeft - 34,
      height: yPos,
      margin: {left: marginLeft, right: 34, top: 22, bottom: 26},
    })

    // 1929-1999 squeezed into the left 40%, 2000-2027 gets the rest
    var brk = c.width*.4
    c.x = d3.scaleLinear().domain([1929, 2000, 2027]).range([0, brk, c.width])
    var ticks = (mobile ? [1940, 1970, 2000, 2010, 2020] : [1930, 1940, 1950, 1960, 1970, 1980, 1990, 2000, 2005, 2010, 2015, 2020, 2025])
    c.xAxis = d3.axisBottom(c.x).tickValues(ticks).tickFormat(d3.format('d'))

    c.svg.append('rect.panel').at({width: c.width, height: c.height, fill: '#EAECED'})
    c.svg.appendMany('path.grid', ticks).at({d: function(d){ return 'M' + c.x(d) + ',0V' + c.height }})

    var xAxisG = c.svg.append('g.axis.x').translate([0, c.height]).call(c.xAxis)
    xAxisG.selectAll('.domain, line').remove()
    c.svg.append('g.axis.x.top').call(d3.axisTop(c.x).tickValues(ticks).tickFormat(d3.format('d')))
      .selectAll('.domain, line').remove()
    c.svg.append('path.scale-break').at({d: 'M' + brk + ',0V' + c.height})

    var rowG = c.svg.appendMany('g.row', rows)
      .translate(function(d){ return [0, d.top] })
      .classed('antonelli', function(d){ return d.name == 'Paola Antonelli' })
      .classed('pool', function(d){ return d.pool })

    rowG.filter(function(d, i){ return d.pool && (i == 0 || !rows[i - 1].pool) })
      .append('path.pool-rule').at({d: 'M' + (-marginLeft + 4) + ',0H' + c.width})

    rowG.append('path.row-rule').at({d: function(d){ return 'M0,' + d.h + 'H' + c.width }})

    rowG.append('text.row-label')
      .at({x: -8, y: function(d){ return d.h/2 }, dy: '.33em', textAnchor: 'end'})
      .text(function(d){
        var name = d.name
        if (mobile && !d.pool) name = name[0] + '. ' + name.split(' ').pop()
        if (mobile && d.pool) name = name.replace('curators with ', '').replace(' listed', '')
        return name
      })
    rowG.append('text.row-n')
      .at({x: c.width + 6, y: function(d){ return d.h/2 }, dy: '.33em'})
      .text(function(d){ return d.shows.length })

    rowG.filter(function(d){ return !d.pool && d.last > d.first })
      .append('path.span')
      .at({d: function(d){
        var y = d.h - rowPad - r
        return 'M' + c.x(d.first) + ',' + y + 'H' + c.x(d.last)
      }})

    var vline = c.svg.append('path.hover-line').st({opacity: 0})

    var marks = rowG.appendMany('circle.m', function(d){ return d.marks })
      .at({
        cx: function(d){ return c.x(d.show.y + .5) },
        cy: function(d){ return d.row.h - rowPad - r - d.i*step },
        r: function(d){ return d.show.fit == 'core' ? r + .4 : r },
      })
      .classed('core', function(d){ return d.show.fit == 'core' })
      .classed('out', function(d){ return d.show.fit == 'out' })
      .on('mouseover', function(d){
        var id = d.show.id
        marks.classed('hl', function(e){ return e.show.id == id })
          .classed('dim', function(e){ return e.show.id != id })
        var ys = []
        marks.filter(function(e){ return e.show.id == id }).each(function(e){
          ys.push(e.row.top + (+d3.select(this).attr('cy')))
        })
        vline.st({opacity: ys.length > 1 ? 1 : 0})
          .at({d: 'M' + c.x(d.show.y + .5) + ',' + d3.min(ys) + 'V' + d3.max(ys)})

        var s = d.show
        var others = s.curators.filter(function(n){ return n != d.row.name })
        tt.classed('tooltip-hidden', false).html(
          '<div class="tt-h">' + esc(s.title) + '</div>' +
          '<div class="tt-line">' + esc([s.start ? s.start.slice(0, 4) : s.y, s.venue].filter(Boolean).join(' · ')) + '</div>' +
          (s.curators.length
            ? '<div class="tt-line">' + (d.row.pool ? 'Curators: ' + esc(s.curators.join(', ')) : others.length ? 'With ' + esc(others.join(', ')) : 'Sole curator') + '</div>'
            : '<div class="tt-line">No curator listed</div>') +
          '<div class="tt-note">' + esc([s.fit, s.n_works ? s.n_works + ' works linked' : '', s.department].filter(Boolean).join(' · ')) + '</div>'
        )
        var bb = tt.node().getBoundingClientRect()
        var e = d3.event
        var left = e.pageX + 14
        if (left + bb.width > window.scrollX + window.innerWidth - 8) left = e.pageX - bb.width - 14
        tt.st({left: Math.max(window.scrollX + 4, left), top: e.pageY - bb.height - 12})
      })
      .on('mouseout', function(){
        marks.classed('hl', false).classed('dim', false)
        vline.st({opacity: 0})
        tt.classed('tooltip-hidden', true)
      })
      .on('click', function(d){ if (d.show.url) window.open(d.show.url, '_blank') })

    // direct label on the Antonelli thread
    var ant = rows.find(function(d){ return d.name == 'Paola Antonelli' })
    if (ant && ant.shows.length > 1){
      var firstS = ant.marks[0].show, lastS = ant.marks[ant.marks.length - 1].show
      var aG = c.svg.append('g.ann').translate([0, ant.top])
      aG.append('text').at({x: c.x(firstS.y + .5) - 7, y: ant.h - rowPad - r, dy: '.33em', textAnchor: 'end'})
        .text(mobile ? firstS.y : shortTitle(firstS.title) + ' ' + firstS.y)
      var topY = d3.min(ant.marks, function(d){ return ant.h - rowPad - r - d.i*step })
      var lastM = ant.marks[ant.marks.length - 1]
      aG.append('path').at({d: 'M' + c.x(lastS.y + .5) + ',' + (topY - r - 1) + 'V' + (ant.h - rowPad - r - lastM.i*step - r - 1), stroke: '#1d3557'})
      aG.append('text').at({x: c.x(lastS.y + .5) + r, y: topY - r - 3, textAnchor: 'end'})
        .text(mobile ? lastS.y : shortTitle(lastS.title) + ' ' + lastS.y)
    }
  }

  function shortTitle(t){ return t.split(/[:(]/)[0].trim() }
  function esc(s){ return String(s).replace(/[&<>"]/g, function(ch){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[ch] }) }

  render()
  var lastW = 0
  window.addEventListener('resize', function(){
    var w = root.node().getBoundingClientRect().width
    if (Math.abs(w - lastW) > 20){ lastW = w; render() }
  })
}
