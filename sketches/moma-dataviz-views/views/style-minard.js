// style-minard: homage to Minard's map of Napoleon's Russian campaign. A band starts with the
// Elastic Mind (2008) works that have MoMA object ids; its width is how many of them each later
// show put back on view. The black strand is the part that reaches Full Disclosure (2026).
// Lower panel, aligned in time: data vis shows per year.
window.views = window.views || {}
window.views['style-minard'] = function(sel, data){
  var EM = '58', FD = '5926', TAN = '#d9bf93', INK = '#1a1a1a'
  var state = {shows: 'all'}

  var showById = {}
  data.shows.forEach(s => showById[s.id] = s)
  var cohort = showById[EM].work_ids.filter(id => !/^x-/.test(id) && data.works[id])
  var fdBound = {}
  cohort.forEach(id => { if (data.works[id].shows.indexOf(FD) > -1) fdBound[id] = 1 })

  function when(s){
    var m = String(s.start || '').match(/^(\d{4})(?:-(\d\d))?(?:-(\d\d))?/)
    if (m) return new Date(+m[1], m[2] ? m[2] - 1 : 6, m[3] ? +m[3] : (m[2] ? 15 : 1))
    return s.year ? new Date(s.year, 6, 1) : null
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function short(t){ t = t.split(/:| — /)[0].trim(); return t.length > 28 ? t.slice(0, 26) + '…' : t }
  var fmt = d3.timeFormat('%b %Y')

  function stops(){
    var ids = {}
    cohort.forEach(id => data.works[id].shows.forEach(s => ids[s] = 1))
    return Object.keys(ids).map(id => showById[id])
      .filter(s => s && when(s) && when(s) >= when(showById[EM]))
      .filter(s => s.id == EM || s.id == FD || state.shows == 'all' || s.is_dataviz)
      .map(s => {
        var works = cohort.filter(id => data.works[id].shows.indexOf(s.id) > -1)
        return {show: s, date: when(s), works: works, n: works.length,
          nFD: works.filter(id => fdBound[id]).length}
      })
      .sort((a, b) => a.date - b.date)
  }

  var perYear = d3.range(2008, 2027).map(y => ({year: y, date: new Date(y, 6, 1),
    shows: data.shows.filter(s => s.is_dataviz && s.year == y)}))
  var cohortShows = {}
  cohort.forEach(id => data.works[id].shows.forEach(s => cohortShows[s] = 1))

  sel.html('').classed('mn-view', true)
  sel.append('h3').text('The march of Elastic Mind’s ' + cohort.length + ' objects, 2008–2026')
  var controls = sel.append('div.controls')
  var ctl = controls.append('div.ctl')
  ctl.append('span.ctl-label').text('Shows')
  var tg = ctl.append('div.toggle')
  tg.appendMany('button', [['all', 'All'], ['dv', 'Data vis only']]).text(d => d[1])
    .classed('on', d => state.shows == d[0])
    .on('click', d => {
      state.shows = d[0]
      tg.selectAll('button').classed('on', e => state.shows == e[0])
      draw()
    })

  var chart = sel.append('div.chart')
  var tt = d3.select('body').selectAll('.mn-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip mn-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, w = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + w > window.innerWidth + window.pageXOffset - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 12})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }
  function workList(ids){
    return ids.map(id => '<div class="mn-w' + (fdBound[id] ? ' fd' : '') + '">' + esc(data.works[id].title) + '</div>').join('')
  }

  function draw(){
    var W = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
    var small = W < 560
    var M = {top: 34, right: small ? 34 : 44, bottom: 22, left: small ? 8 : 14}
    var k = Math.min(2.6, Math.max(1.4, W / 380))
    var bandH = cohort.length * k
    var labelH = small ? 128 : 150, tempH = small ? 110 : 130, gap = 26
    var cy = M.top + bandH / 2 + 18
    var bandBottom = cy + bandH / 2
    var tempTop = bandBottom + labelH + gap, tempBottom = tempTop + tempH
    var H = tempBottom + M.bottom

    chart.html('')
    var svg = chart.append('svg').at({width: W, height: H})
    var x = d3.scaleTime().domain([new Date(2007, 11, 1), new Date(2027, 2, 1)]).range([M.left, W - M.right])
    var pts = stops()
    var end = x(new Date(2026, 11, 20))

    // band: full width while each show is up, then thins or thickens straight to the next show
    function bandPts(get){
      var out = []
      pts.forEach((d, i) => {
        var x0 = x(d.date), x1 = i < pts.length - 1 ? x(pts[i + 1].date) : end
        var e = /^\d{4}-\d\d-\d\d/.test(d.show.end || '') ? x(new Date(d.show.end)) : x0 + 4
        out.push({x: x0, w: get(d)})
        out.push({x: Math.max(x0, Math.min(e, x1 - 1)), w: get(d)})
      })
      return out
    }
    var area = d3.area().x(d => d.x)
    var bg = svg.append('g.band')
    bg.append('path').at({fill: TAN, d: area.y0(d => cy - d.w * k / 2).y1(d => cy + d.w * k / 2)(bandPts(d => d.n))})
    bg.append('path').at({fill: INK, d: area.y0(d => cy + d.w * k / 2 - d.f * k).y1(d => cy + d.w * k / 2)(
      bandPts(d => d.n).map((p, i) => Object.assign({f: pts[Math.floor(i / 2)].nFD}, p)))})

    // Minard-style thin connector rules from each show down to the lower panel
    var rules = svg.append('g.rules')
    rules.appendMany('line', pts).at({x1: d => x(d.date), x2: d => x(d.date),
      y1: d => cy + d.n * k / 2, y2: tempBottom})

    // counts on top of the band
    var lastX = -99
    var counts = svg.append('g.counts').appendMany('text', pts)
      .text(d => (d.show.list_complete || d.show.id == EM ? '' : '≥') + d.n)
      .at({x: d => { var v = Math.max(x(d.date) + 2, lastX + 16); lastX = v; return v },
        y: d => cy - d.n * k / 2 - 4})

    // show names, Minard's town labels, hanging under the band
    lastX = -99
    svg.append('g.towns').appendMany('text', pts)
      .text(d => short(d.show.title))
      .classed('em', d => d.show.id == EM || d.show.id == FD)
      .at({transform: d => {
        var v = Math.max(x(d.date) + 3, lastX + (small ? 13 : 18)); lastX = v
        return 'translate(' + v + ',' + (bandBottom + 10) + ') rotate(56)'
      }})

    // hover targets per segment
    svg.append('g.hit').appendMany('rect', pts)
      .at({x: d => x(d.date) - 3, y: cy - bandH / 2 - 16,
        width: (d, i) => Math.max(8, (i < pts.length - 1 ? x(pts[i + 1].date) : end) - x(d.date) + 3),
        height: bandH + 32, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', function(d){
        svg.selectAll('.rules line').classed('on', e => e == d)
        showTT('<b>' + esc(d.show.title) + '</b><div class="mn-sub">' + fmt(d.date) + ' · ' + d.n + ' of ' + cohort.length +
          (d.nFD ? ' · ' + d.nFD + ' later in Full Disclosure' : '') +
          (d.show.list_complete || d.show.id == EM ? '' : ' · partial work list') + '</div>' + workList(d.works))
      })
      .on('mouseout', () => { svg.selectAll('.rules line').classed('on', 0); hideTT() })

    // lower panel: data vis shows per year
    var yMax = d3.max(perYear, d => d.shows.length)
    var y = d3.scaleLinear().domain([0, Math.ceil(yMax / 2) * 2]).range([tempBottom, tempTop])
    var tg = svg.append('g.temp')
    tg.appendMany('line.grid', y.ticks(4)).at({x1: M.left, x2: W - M.right, y1: y, y2: y})
    tg.appendMany('text.ytick', y.ticks(4)).text(d => d).at({x: W - M.right + 6, y: d => y(d) + 4})
    tg.append('text.ytitle').text('data vis shows per year').at({x: W - M.right, y: tempTop - 10, textAnchor: 'end'})
    tg.append('path').at({d: d3.line().x(d => x(d.date)).y(d => y(d.shows.length))(perYear)})
    var dots = tg.appendMany('g.pt', perYear).translate(d => [x(d.date), y(d.shows.length)])
    dots.append('circle').at({r: 2.4})
    dots.append('text').text(d => d.shows.length).at({y: -6, textAnchor: 'middle'})
    var xg = svg.append('g.xaxis').translate([0, tempBottom + 15])
    xg.appendMany('text', d3.range(2008, 2027, small ? 4 : 2)).text(d => d)
      .at({x: d => x(new Date(d, 6, 1)), textAnchor: 'middle'})
    tg.appendMany('rect', perYear)
      .at({x: d => x(d.date) - 12, width: 24, y: tempTop - 4, height: tempH + 8, fill: 'rgba(0,0,0,0)'})
      .on('mousemove', d => {
        showTT('<b>' + d.year + '</b><div class="mn-sub">' + d.shows.length + ' data vis shows</div>' +
          d.shows.map(s => '<div class="mn-w' + (cohortShows[s.id] ? ' em' : '') + '">' + esc(s.title) + '</div>').join(''))
      })
      .on('mouseout', hideTT)
  }

  draw()
  var rt
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(draw, 150) })
}
