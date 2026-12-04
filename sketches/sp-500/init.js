window.ttSel = d3.select('body').selectAppend('div.sp500-tt.tooltip-hidden')

// Two passes. index.html fires 'parquet-ready' once the tenure parquet is read: every
// chart draws from it (the companion charts show "Loading…"). 'extra-ready' follows
// when the companion files have arrived (or failed): the rows are parsed again with
// them and every chart redraws. A resize only redraws.
var parsed = null, parsedExtra = null
window.init = function(){
  if (!window.parquetRows) return
  var extra = window.sp500Extra || null
  if (!parsed || extra !== parsedExtra){
    parsed = window.sp500 = util.parse(window.parquetRows, extra || {})
    parsed.pending = !extra
    parsedExtra = extra
  }
  // looked up by name, so a chart that failed to load or throws can't blank the rest
  ;['drawPercentiles', 'drawHeatmap', 'drawCube', 'drawMarey', 'drawCohorts', 'drawRegl', 'drawLifespan',
    'drawExits', 'drawReturns', 'drawMcap', 'drawTop10'].forEach(function(name){
    if (typeof window[name] !== 'function') return console.error('chart not loaded:', name)
    try { window[name](parsed) } catch (e){ console.error(name, e) }
  })
}

if (window.parquetRows) init()
window.addEventListener('parquet-ready', init)
window.addEventListener('extra-ready', init)

// redraw on resize, debounced and only when the width actually changed (every
// chart rebuilds ~128k cells; the regl chart rebuilds its WebGL buffers)
var lastW = window.innerWidth, resizeTid
d3.select(window).on('resize.sp500', function(){
  clearTimeout(resizeTid)
  resizeTid = setTimeout(function(){
    if (window.innerWidth === lastW || !window.parquetRows) return
    lastW = window.innerWidth
    init()
  }, 150)
})
