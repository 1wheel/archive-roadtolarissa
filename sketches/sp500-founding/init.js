// companies.json is written by data/sp500-founding/build_founding.py (founding years, places and origins per
// company, joined to the membership in data/sp500-tenure.parquet and to the deep US and world market-cap ranks).
// Loads companies.json, builds the controls ONCE, then draws every chart. A control only changes the state, re-classes
// the controls (sync) and redraws the .chart divs; the controls themselves are never rebuilt. The slider redraws at
// most once per animation frame while it moves.
var V = '20261204c'
// the US slider runs 10..500 on a log scale and its far end, one step past 500, is the S&P 500 stop (the
// S&P 500 button parks it there); the world slider runs 10..100
window.state = {mode: 'lineage', scope: 'us', n: 500, sp: true, view: 'region'}

window.CHARTS = ['drawHeat', 'drawAge', 'drawVintage', 'drawOrigin']

function drawOne(name){
  var fn = window[name]
  if (typeof fn != 'function' || !window.D) return
  try { fn(window.D) } catch (e){ console.error(name, e) }
}
window.drawAll = () => { util.ttHide(); CHARTS.forEach(drawOne) }
var frame = null
function redraw(){
  if (frame) return
  frame = requestAnimationFrame(() => { frame = null; drawAll() })
}

// slider position 0..1000 <-> N 10..nMax on a log scale; the US slider goes on to SP_POS, the S&P 500 stop
var SP_POS = 1030
var logR = () => Math.log(util.nMax(state.scope) / util.N_MIN)
var posOf = n => Math.round(1000 * Math.log(n / util.N_MIN) / logR())
var nAt = p => Math.round(util.N_MIN * Math.exp(p / 1000 * logR()))

var ctl = {}
function set(p, fromSlider){
  var changed = Object.keys(p).some(k => state[k] !== p[k])
  Object.assign(state, p)
  sync(fromSlider)
  if (changed) fromSlider ? redraw() : drawAll()
}
function sync(fromSlider){
  ctl.mode.classed('on', d => d.value == state.mode)
  ctl.scope.classed('on', d => d.value == state.scope)
  ctl.sp.classed('on', state.sp)
  ctl.view.classed('on', d => d.value == state.view)
  ctl.nWrap.classed('off', state.sp)
  ctl.nLabel.text('top ' + state.n)
  ctl.slider.attr('max', state.scope == 'us' ? SP_POS : 1000)
    .attr('aria-label', state.scope == 'us' ? 'number of companies, top 10 to top 500, then the S&P 500' : 'number of companies, top 10 to top 100')
  if (!fromSlider) ctl.slider.property('value', state.sp ? SP_POS : posOf(state.n))
}
function buildControls(){
  ctl.mode = util.toggle('.t-mode',
    [{label: 'company', value: 'lineage'}, {label: 'legal entity', value: 'entity'}], v => set({mode: v}))
  ctl.scope = util.toggle('.t-scope',
    [{label: 'US', value: 'us'}, {label: 'world', value: 'world'}],
    v => set(v == 'world' ? {scope: v, sp: false, n: Math.min(state.n, util.nMax(v))} : {scope: v}))
  ctl.sp = util.toggle('.t-sp', [{label: 'S&P 500', value: 'sp'}], () => set({sp: true, scope: 'us', n: util.nMax('us')}))
  ctl.nWrap = d3.select('.ctl-n')
  ctl.nLabel = d3.select('.n-label')
  ctl.slider = d3.select('.n-slider')
    .on('input', function(){
      var p = +this.value
      set(p > 1000 ? {sp: true, n: util.nMax('us')} : {n: nAt(p), sp: false}, true)
    })
    .on('keydown', function(){
      // arrows step N by one, PageUp/PageDown by ten; past 500 the US slider goes on to the S&P 500 stop
      var e = d3.event
      var dn = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -1e3, End: 1e3}[e.key]
      if (!dn) return
      e.preventDefault()
      if (state.sp) return dn < 0 && set({sp: false})
      var n = state.n + dn, max = util.nMax(state.scope)
      if (n > max && state.scope == 'us') return set({n: max, sp: true})
      set({n: Math.max(util.N_MIN, Math.min(max, n))})
    })
  ctl.view = util.toggle('.t-view',
    [{label: 'region', value: 'region'}, {label: 'origin', value: 'origin'}],
    v => { state.view = v; sync(); util.ttHide(); drawOne('drawOrigin') })
  sync()
}

fetch('companies.json?v=' + V)
  .then(r => { if (!r.ok) throw new Error(r.status + ' ' + r.statusText); return r.json() })
  .then(raw => {
    window.D = util.parse(raw)
    buildControls()
    drawAll()
    window.__setN = n => set({n, sp: false})   // for the screenshot script
  })
  .catch(e => {
    console.error(e)
    d3.select('.page').append('p.error').text('Could not load companies.json: ' + e.message)
  })

var rT, lastW = window.innerWidth
d3.select(window).on('resize.page', () => {
  if (window.innerWidth == lastW) return
  lastW = window.innerWidth
  clearTimeout(rT)
  rT = setTimeout(drawAll, 150)
})
