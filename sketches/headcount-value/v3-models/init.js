// v3: business models. Every S&P 500 company, and the hand-researched leaders, by revenue, profit or market value
// per employee: all in one swarm, split by sector, or every year stacked.
// opens at 100+ staff, the rule every ranking in the sketch uses; 'any' adds the tiny staffs
var state = {metric: 'rev', view: 'all', year: 2025, staff: 100, ranked: {}, expanded: {}, find: null, group: null, playing: false}

Promise.all([hv.load(), fetch('extra.json?v=20261204d').then(function(r){ return r.json() })]).then(function(res){
  var db = res[0], extra = res[1]
  var model = window.model = makeModel(db, extra)
  var layout = window.layout = makeLayout(model)
  var chart = window.chart = makeChart(d3.select('.chart'), model, layout)
  var strip = window.strip = makeStrip(d3.select('.sticky'), model, chart)
  initControls(model, chart, strip, layout)
  setState({}, {instant: true})
  var lastW = window.innerWidth
  window.addEventListener('resize', debounce(function(){
    if (window.innerWidth == lastW) return
    lastW = window.innerWidth
    chart.resize()
    setState({}, {instant: true})
  }, 150))
  // every year of every metric's layout in idle time, a year at a time, so scrubbing and switching never wait on it
  var idle = window.requestIdleCallback || function(f){ return setTimeout(f, 50) }
  var jobs = [state.metric].concat(METRICS.filter(function(m){ return m != state.metric }))
  function next(){
    var m = jobs[0]
    if (!m) return
    if (!layout.get(m, state.staff, chart.D()).step()) jobs.shift()
    idle(next)
  }
  idle(next)
}).catch(function(err){
  console.error(err)
  d3.select('.chart').append('p').text('Could not load the data: ' + err.message)
})

function debounce(fn, ms){
  var t
  return function(){ clearTimeout(t); t = setTimeout(fn, ms) }
}

var setState = function(){}

function initControls(model, chart, strip){
  var sel = d3.select('.controls')
  var WORD = {rev: 'Revenue', prof: 'Profit', value: 'Market value'}

  setState = function(patch, opts){
    Object.assign(state, patch || {})
    opts = opts || {}
    sel.selectAll('.seg-metric button').classed('on', function(){ return this.dataset.v == state.metric })
    sel.selectAll('.seg-view button').classed('on', function(){ return this.dataset.v == state.view })
    sel.selectAll('.seg-staff button').classed('on', function(){ return +this.dataset.v == state.staff })
    d3.select('.metric-name').text(WORD[state.metric])
    chart.render(state, opts)
    strip.render(state)
  }

  sel.selectAll('.seg-metric button').on('click', function(){
    var m = this.dataset.v
    if (m == state.metric) return
    stop(true)
    setState({metric: m, year: nearestYear(m, state.year)})
  })
  sel.selectAll('.seg-view button').on('click', function(){
    var v = this.dataset.v
    if (v == state.view) return
    stop(true)
    var patch = {view: v}
    // a company picked in the years view may have no dot in the slider year
    if (v != 'years' && state.find){
      var c = model.index()[state.find], f = c && c.frames[state.metric]
      if (f && f.length && f.indexOf(state.year) == -1) patch.year = nearestYear(state.metric, state.year, f)
    }
    setState(patch)
    if (v == 'rows' && state.group) scrollToRow(state.group)
  })
  sel.selectAll('.seg-staff button').on('click', function(){
    var s = +this.dataset.v
    if (s == state.staff) return
    stop(true)
    var patch = {staff: s}
    var c = state.find && model.index()[state.find]
    if (c && !c.series[state.metric].some(function(p){ return p.d.emp >= s })){ patch.find = null; input.property('value', '') }
    setState(patch)
  })

  function nearestYear(metric, year, prefer){
    var ys = prefer && prefer.length ? prefer : model.years(metric)
    return ys.slice().sort(function(a, b){ return Math.abs(a - year) - Math.abs(b - year) || b - a })[0]
  }

  // ---- year: the strip, play ----------------------------------------------------------------------------------------
  var timer = null
  strip.on('year', function(yr, o){
    stop(true)
    if (o && o.settle){ setState({}, {dur: 0}); return }
    setState({year: yr}, o && o.quick ? {dur: 220, quick: true} : {dur: 450})
  })
  strip.on('play', function(){ state.playing ? stop() : play() })
  function play(){
    var ys = model.years(state.metric)
    if (state.view == 'years') setState({view: 'all'}, {instant: true})
    if (ys.indexOf(state.year) >= ys.length - 1) setState({year: ys[0]}, {instant: true})
    state.playing = true
    step()
  }
  function step(){
    var ys = model.years(state.metric), i = ys.indexOf(state.year)
    if (i < 0 || i >= ys.length - 1){ stop(); return }
    var next = ys[i + 1], dur = next < 1994 ? 520 : 600
    setState({year: next}, {dur: dur*.9, linear: true})
    // a longer stop where the universe changes from industrials to the whole index
    timer = d3.timeout(function(){ if (state.playing) step() }, dur + (next == 1994 ? 900 : 0))
  }
  function stop(quiet){
    if (!state.playing) return
    state.playing = false
    if (timer) timer.stop()
    timer = null
    if (!quiet) setState({}, {dur: 0})
  }

  // ---- find ---------------------------------------------------------------------------------------------------------
  var input = sel.select('.find-input'), sug = sel.select('.suggest'), hits = [], hi = 0
  var entries = null
  var START = ['c:nvidia', 'c:walmart', 'c:exxonmobil', 'c:janestreet', 'c:anthropic', 'oil', 'ai', 'trading']
  function getEntries(){
    if (entries) return entries
    entries = d3.values(model.index()).map(function(c){ return {type: 'co', id: c.id, name: c.name, lc: c.lc, c: c} })
      .concat(ROWDEFS.map(function(rd){ return {type: 'row', id: rd.id, name: rd.name, lc: [rd.name.toLowerCase()]} }))
    return entries
  }
  function escRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') }
  function search(q){
    if (!q) return START.map(function(id){ return getEntries().filter(function(e){ return e.id == id })[0] }).filter(Boolean)
    var re = new RegExp('(^|[\\s\\-./&(])' + escRe(q))
    var out = []
    getEntries().forEach(function(e){
      var sc = 9
      e.lc.forEach(function(n){
        if (n.indexOf(q) == 0) sc = Math.min(sc, 0)
        else if (re.test(n)) sc = Math.min(sc, 1)
        else if (q.length >= 4 && n.indexOf(q) > -1) sc = Math.min(sc, 2)
      })
      if (sc < 9) out.push({e: e, sc: sc})
    })
    out.forEach(function(o){
      var f = o.e.type == 'co' ? o.e.c.frames[state.metric].length : 99
      o.has = f > 0 ? 0 : 1
      o.size = f
    })
    out.sort(function(a, b){ return a.sc - b.sc || a.has - b.has || b.size - a.size || d3.ascending(a.e.name, b.e.name) })
    return out.slice(0, 10).map(function(o){ return o.e })
  }
  function span(e){
    if (e.type == 'row') return ROWDEFS.filter(function(r){ return r.id == e.id })[0].pick ? 'group' : 'sector'
    var f = e.c.frames[state.metric]
    if (!f.length) return 'no ' + {rev: 'revenue', prof: 'profit', value: 'value'}[state.metric] + ' data'
    var a = d3.min(f), b = d3.max(f)
    return a == b ? a : a + '–' + b
  }
  function showSuggest(){
    var q = input.property('value').trim().toLowerCase()
    hits = search(q)
    hi = q ? 0 : -1
    sug.html('').classed('open', hits.length > 0)
    sug.selectAll('div').data(hits).enter().append('div')
      .attr('role', 'option')
      .attr('class', function(e){ return (e.type == 'row' ? 'row' : '') + (e.type == 'co' && !e.c.frames[state.metric].length ? ' nodata' : '') })
      .classed('on', function(e, i){ return i == hi })
      .html(function(e){ return '<span class="nm">' + esc(e.name) + '</span><span class="yrs">' + span(e) + '</span>' })
      .on('mousedown', function(e){ d3.event.preventDefault(); pick(e) })
  }
  function pick(e){
    input.property('value', e.name)
    sug.classed('open', false)
    input.node().blur()
    d3.select('.controls').classed('finding', false)
    stop(true)
    if (e.type == 'row'){
      setState({group: e.id, find: null})
      if (state.view == 'rows') scrollToRow(e.id)
      return
    }
    var c = e.c, patch = {find: e.id, group: null}
    if (!c.series[state.metric].some(function(p){ return p.d.emp >= state.staff })) patch.staff = 0
    var f = c.frames[state.metric]
    if (state.view != 'years' && f.length && f.indexOf(state.year) == -1) patch.year = nearestYear(state.metric, state.year, f)
    setState(patch)
    scrollToFound()
  }
  function stickyH(){ return d3.select('.sticky').node().getBoundingClientRect().height }
  function scrollToFound(){
    var p = chart.foundPos(state.find)
    if (!p) return
    var bb = d3.select('.chart').node().getBoundingClientRect(), sh = stickyH()
    var y = bb.top + p.y
    if (y < sh + 30 || y > window.innerHeight - 60){
      window.scrollTo({top: window.scrollY + y - sh - (window.innerHeight - sh)/2.5, behavior: 'smooth'})
    }
  }
  function scrollToRow(id){
    var p = chart.rowPos(id)
    if (!p) return
    var bb = d3.select('.chart').node().getBoundingClientRect(), sh = stickyH()
    var y = bb.top + p.y
    if (y < sh + 20 || y > window.innerHeight - 120) window.scrollTo({top: window.scrollY + y - sh - 30, behavior: 'smooth'})
  }
  input.on('input', showSuggest)
  input.on('focus', showSuggest)
  input.on('blur', function(){ sug.classed('open', false) })
  input.on('keydown', function(){
    var k = d3.event.key
    if (k == 'ArrowDown' || k == 'ArrowUp'){
      d3.event.preventDefault()
      if (!hits.length) return
      hi = (Math.max(hi, k == 'ArrowDown' ? -1 : 0) + (k == 'ArrowDown' ? 1 : hits.length - 1)) % hits.length
      sug.selectAll('div').classed('on', function(e, i){ return i == hi })
    } else if (k == 'Enter'){
      if (hits[Math.max(0, hi)]) pick(hits[Math.max(0, hi)])
    } else if (k == 'Escape'){
      input.property('value', '')
      sug.classed('open', false)
      setState({find: null, group: null})
    }
  })
  input.on('search', function(){ if (!this.value) setState({find: null, group: null}) })
  // phones: the box hides behind a button in the title row
  d3.select('.find-toggle').on('click', function(){
    var c = d3.select('.controls'), open = !c.classed('finding')
    c.classed('finding', open)
    if (open) input.node().focus()
  })

  // ---- chart events -------------------------------------------------------------------------------------------------
  chart.on('pick', function(d){
    input.property('value', d.name)
    stop(true)
    setState({find: d.id, group: null}, {keepTip: true})
  })
  chart.on('focus', function(id){
    stop(true)
    var r = Object.assign({}, state.ranked), e = Object.assign({}, state.expanded)
    r[id] = !r[id]
    e[id] = false
    setState({ranked: r, expanded: e}, {dur: 350})
  })
  chart.on('more', function(id){
    var e = Object.assign({}, state.expanded)
    e[id] = true
    setState({expanded: e}, {dur: 0})
  })
  chart.on('clear', function(){
    input.property('value', '')
    setState({find: null, group: null})
  })
  chart.on('openyear', function(yr){
    stop(true)
    setState({view: 'all', year: yr})
  })

  d3.select(window).on('keydown.hv3', function(){
    if (d3.event.key == 'Escape' && document.activeElement != input.node() && (state.find || state.group)){
      input.property('value', '')
      chart.hideTip()
      setState({find: null, group: null})
    }
  })
}

function esc(s){
  return String(s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] })
}
