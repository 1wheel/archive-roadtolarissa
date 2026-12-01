var bgState = {level: 'tract', area: 'nyc', by: 'income', w: 'units'}
// d3.interpolateBlues (spline through schemeBlues[9]), sampled from 0.15 to 1
var bgBlues = d3.interpolateRgbBasis(['#f7fbff', '#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'])
var bgPal = d3.range(10).map(i => bgBlues(0.15 + i*0.85/9))
var bgGeo = {}, bgCache = {}, bgHi = {group: null, unit: null}

fetch('income_bg.json?v=3').then(r => r.json()).then(d => {
  window.incBg = d
  drawIncomeBg()
})
fetch('geo.json?v=2').then(r => r.json()).then(t => {
  bgGeo.raster = t.raster
  ;['zip', 'tract', 'parks'].forEach(k => bgGeo[k] = topojson.feature(t, t.objects[k]).features)
  var img = new Image()
  img.onload = () => {
    var c = document.createElement('canvas'), ctx = c.getContext('2d')
    c.width = img.width; c.height = img.height
    ctx.drawImage(img, 0, 0)
    var id = ctx.getImageData(0, 0, c.width, c.height), p = id.data
    for (var i = 0; i < p.length; i += 4){ var v = p[i]; p[i] = 96; p[i + 1] = 112; p[i + 2] = 38; p[i + 3] = Math.min(255, v*45) }
    ctx.putImageData(id, 0, 0)
    bgGeo.rasterImg = c
    drawBgMaps()
  }
  img.src = 'trees_nyc.png?v=1'
  drawBgMaps()
})

d3.selectAll('.bg-controls button').on('click', function(){
  var k = this.parentNode.dataset.k
  bgState[k] = this.dataset.v
  d3.select(this.parentNode).selectAll('button').classed('on', function(){ return this.dataset.v == bgState[k] })
  if (bgState.level == 'bg' && !bgGeo.bg && !bgGeo.bgLoading){
    bgGeo.bgLoading = true
    fetch('geo_bg.json?v=2').then(r => r.json()).then(t => {
      bgGeo.bg = topojson.feature(t, t.objects.bg).features
      drawBgMaps()
    })
  }
  drawIncomeBg()
})

// units in prep order: id, borough index, income, white share, pop, trees, km² outside parks, km of street
// groups repeat prep_bg.py's split: stable sort, equal counts (np.array_split) or population midpoints
function bgGroups(){
  var s = bgState, L = window.incBg[s.level], col = s.by == 'income' ? 2 : 3
  var rows = L.units.filter(u => s.area == 'nyc' || u[1] == 2).slice().sort((a, b) => a[col] - b[col])
  var g = new Map(), n = rows.length
  if (s.w == 'units'){
    var base = Math.floor(n/10), extra = n % 10, i = 0
    for (var k = 0; k < 10; k++) for (var j = 0; j < base + (k < extra); j++) g.set(rows[i++][0], k)
  } else {
    var tot = d3.sum(rows, u => u[4]), cum = 0
    rows.forEach(u => { cum += u[4]; g.set(u[0], Math.floor((cum - u[4]/2)/tot*10)) })
  }
  return g
}

function drawIncomeBg(){
  var s = bgState, L = window.incBg[s.level], A = L[s.area], rows = A[s.by][s.w]
  var f0 = d3.format(',.0f'), f2 = d3.format('.2f'), fr = d3.format('.2f')
  var unit = {zip: 'zip code', tract: 'tract', bg: 'block group'}[s.level]
  var units = {zip: 'zip codes', tract: 'tracts', bg: 'block groups'}[s.level]
  var labels = s.by == 'income' ? ['Lowest income', 'Highest income'] : ['Least white', 'Most white']

  d3.select('.bymt').text(s.by == 'income' ? 'Median household income' : 'Non-Hispanic white share')
  bgCache.groups = bgGroups()
  drawBgMaps()

  var fl = s.by == 'income' ? d3.format('$,.0f') : d3.format('.0%')
  var key = d3.select('.bg-key').html('')
  key.append('span')
    .call(sel => sel.append('b').st({fontWeight: 400}).text(fl(rows[0].lo) + ' '))
    .call(sel => sel.appendMany('i', bgPal).st({background: d => d}))
    .call(sel => sel.append('b').st({fontWeight: 400}).text(' ' + fl(rows[9].hi)))
  key.append('span').st({marginLeft: 8, whiteSpace: 'normal'}).text((s.by == 'income' ? 'median household income' : 'non-Hispanic white') + ', ten groups ')
  key.append('span').st({marginLeft: 6}).call(sel => sel.append('i').st({background: '#c4c4c4'})).call(sel => sel.append('b').st({fontWeight: 400}).text(' dropped'))
  key.append('span').st({marginLeft: 10}).call(sel => sel.append('i').st({background: '#dfe9cc'})).call(sel => sel.append('b').st({fontWeight: 400}).text(' NYC Parks'))

  var grid = d3.select('.bg-grid').html('')
  var M = [['alive', 'Trees per ' + unit], ['per_km2', 'Trees per km² outside parks'],
    ['per_km', 'Trees per km of street'], ['per_1k', 'Trees per 1,000 residents']]
  var short = s.by == 'income' ? ['Low income', 'High'] : ['Least white', 'Most']
  M.forEach(m => barPanel(grid, m[1], rows.map(r => r[m[0]]), f0, (v, i) => bgPal[i], short, {height: 64, left: 30, top: 12, bottom: 14}))
  grid.selectAll('rect.bar')
    .on('mouseover click', (v, j) => {
      var i = j % 10
      bgHi.group = i; bgHi.unit = null; drawBgHi()
      var r = rows[i], e = d3.event, tip = d3.select('.bg-tip').classed('tooltip-hidden', false)
      tip.html('').appendMany('div', ['Group ' + (i + 1) + ' of 10', fl(r.lo) + '–' + fl(r.hi) + (s.by == 'income' ? ' median household income' : ' non-Hispanic white')].concat(M.map(m => f0(r[m[0]]) + ' ' + m[1].toLowerCase())))
        .text(t => t)
      bgTipAt(tip, e)
    })
    .on('mouseout', () => { bgHi.group = null; drawBgHi(); d3.select('.bg-tip').classed('tooltip-hidden', true) })
  bgMark()

  var st = A.stats, dropped = d3.entries(L.dropped).filter(d => d.value)
  var ratios = M.map(m => '×' + fr(rows[9][m[0]]/rows[0][m[0]]) + ' ' + {alive: 'per ' + unit, per_km2: 'per km²', per_km: 'per km of street', per_1k: 'per resident'}[m[0]])
  var reg = st.reg, fe = st.reg_fe
  var coef = r => f2(r.coef.log2_income[0]) + ' ± ' + f2(r.coef.log2_income[1]) + ' trees per km per doubling of income, ' +
    f2(r.coef.white[0]/10) + ' ± ' + f2(r.coef.white[1]/10) + ' per 10 points of white share'
  var lines = [
    d3.format(',')(st.n) + ' ' + units + (s.area == 'bk' ? ' in Brooklyn' : '') + '. Citywide, ' + d3.format(',')(L.total - L.nyc.stats.n) + ' of ' + d3.format(',')(L.total) + ' dropped (' +
      dropped.map(d => d.value + ' ' + d.key).join(', ') + ').',
    'Highest vs lowest group: ' + ratios.join(', ') + '.',
    'Spearman across ' + units + ', with ' + (s.by == 'income' ? 'income' : 'white share') + ': ' +
      M.map(m => f2(st[m[0]][s.by]) + ' ' + {alive: 'per ' + unit, per_km2: 'per km²', per_km: 'per km', per_1k: 'per resident'}[m[0]]).join(', ') +
      '. Income vs white share: ' + f2(st.income_white_spearman) + '.',
    'Trees per km of street on log income and white share: R² ' + d3.format('.1%')(reg.r2) + '; ' + coef(reg) + '.' +
      (fe ? ' With borough fixed effects: R² ' + d3.format('.1%')(fe.r2) + '; ' + coef(fe) + '.' : '')
  ]
  if (st.within) lines.push('Spearman of trees per km of street with income, within each borough: ' +
    d3.entries(st.within).map(d => d.key + ' ' + f2(d.value.income) + ' (' + d3.format(',')(d.value.n) + ')').join(', ') + '.')
  d3.select('.bg-stats').html('').appendMany('p', lines).text(d => d)
}

// two maps: tree dots and the ten groups
function drawBgMaps(){
  var s = bgState, feats = bgGeo[s.level], L = window.incBg && window.incBg[s.level]
  var wrap = d3.select('.bg-maps')
  if (!feats || !L || !bgCache.groups){ wrap.classed('loading', true); return }
  wrap.classed('loading', false)
  var width = Math.floor(wrap.select('.bg-map').node().getBoundingClientRect().width)
  var dpr = window.devicePixelRatio || 1

  // paths per level, extent and width
  var key = [s.level, s.area, width].join(' ')
  if (bgCache.key != key){
    var byId = new Map(), drop = new Map()
    L.units.forEach(u => byId.set(u[0], u))
    d3.entries(L.drop).forEach(d => drop.set(d.key, d.value))
    var boro = id => byId.has(id) ? byId.get(id)[1] : drop.has(id) ? drop.get(id)[0] : null
    var fs = feats.filter(f => s.area == 'nyc' || boro(f.id) == 2)
    var proj = d3.geoMercator().fitExtent([[2, 2], [width - 2, width - 2]], {type: 'FeatureCollection', features: fs})
    var path = d3.geoPath(proj), clip = new Path2D()
    var items = fs.map(f => { var p = new Path2D(path(f)); clip.addPath(p); return {id: f.id, p, u: byId.get(f.id), drop: drop.get(f.id)} })
    var parks = new Path2D(bgGeo.parks.map(path).join(''))

    var pick = document.createElement('canvas'); pick.width = pick.height = width
    var pctx = pick.getContext('2d', {willReadFrequently: true})
    items.forEach((d, i) => { pctx.fillStyle = 'rgb(' + [(i + 1) >> 16, ((i + 1) >> 8) & 255, (i + 1) & 255] + ')'; pctx.fill(d.p) })
    bgCache = {key, groups: bgCache.groups, proj, items, clip, parks, pick: pctx, width}
  }
  var C = bgCache, items = C.items, groups = C.groups

  wrap.selectAll('.bg-map').each(function(_, mi){
    var sel = d3.select(this), cv = sel.select('canvas.base')
    if (!cv.size()){
      var box = sel.append('div.cbox')
      cv = box.append('canvas.base'); box.append('canvas.hi')
      box.on('mousemove click', bgHover).on('mouseleave', () => { bgHi.unit = null; drawBgHi(); d3.select('.bg-tip').classed('tooltip-hidden', true) })
    }
    sel.selectAll('canvas').at({width: width*dpr, height: width*dpr}).st({width: width + 'px', height: width + 'px'})
    var ctx = cv.node().getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, width, width)
    ctx.save(); ctx.clip(C.clip)
    if (mi == 0){
      ctx.fillStyle = '#f4ecd3'; ctx.fill(C.clip)
      ctx.fillStyle = '#cbe0a8'; ctx.fill(C.parks)
    } else {
      items.forEach(d => {
        ctx.fillStyle = d.u ? bgPal[groups.get(d.id)] || '#fff' : '#c4c4c4'
        ctx.fill(d.p)
      })
      ctx.fillStyle = '#dfe9cc'; ctx.fill(C.parks)
    }
    if (mi == 0) bgDots(ctx, 'rgba(96, 112, 38, .45)')
    ctx.restore()
  })
  drawBgHi()
}

function bgDots(ctx, color){
  var C = bgCache, proj = C.proj
  if (bgState.area == 'bk' && window.data && window.data.pts){
    var r = 1/(window.devicePixelRatio || 1)
    ctx.fillStyle = color
    window.data.pts.forEach(p => { var xy = proj(p); ctx.fillRect(xy[0] - r/2, xy[1] - r/2, r, r) })
  } else if (bgGeo.rasterImg){
    var R = bgGeo.raster, a = proj([R.lon[0], R.lat[1]]), b = proj([R.lon[1], R.lat[0]])
    ctx.drawImage(bgGeo.rasterImg, a[0], a[1], b[0] - a[0], b[1] - a[1])
  }
}

function drawBgHi(){
  var C = bgCache
  if (!C.items) return
  var dpr = window.devicePixelRatio || 1, w = C.width
  d3.selectAll('.bg-maps canvas.hi').each(function(){
    var ctx = this.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, w)
    if (bgHi.group != null){
      ctx.save(); ctx.clip(C.clip)
      ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.fillRect(0, 0, w, w)
      ctx.globalCompositeOperation = 'destination-out'
      C.items.forEach(d => { if (d.u && C.groups.get(d.id) == bgHi.group) ctx.fill(d.p) })
      ctx.restore()
    }
    if (bgHi.unit){ ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke(bgHi.unit.p) }
  })
  bgMark()
}

// the hovered group (a bar, or the hovered unit's group) in all four bar panels
function bgMark(){
  var u = bgHi.unit, g = bgHi.group != null ? bgHi.group : u && u.u && bgCache.groups ? bgCache.groups.get(u.id) : null
  var grid = d3.select('.bg-grid').classed('hl', g != null)
  grid.selectAll('rect.bar').classed('hi', (v, i) => i % 10 == g)
  grid.selectAll('text.val').classed('on', (v, i) => i % 10 == g)
}

function bgTipAt(tip, e){
  var tw = tip.node().offsetWidth, W = document.documentElement.clientWidth
  tip.st({left: Math.max(4, Math.min(e.pageX + 12, W - tw - 4)) + 'px', top: e.pageY + 14 + 'px'})
}

// a tap outside the maps and bars clears the highlight
document.addEventListener('click', e => {
  if (e.target.closest('.bg-map .cbox, .bg-grid rect.bar')) return
  if (bgHi.unit || bgHi.group != null){ bgHi.unit = null; bgHi.group = null; drawBgHi(); d3.select('.bg-tip').classed('tooltip-hidden', true) }
})

function bgHover(){
  var C = bgCache, m = d3.mouse(this)
  var px = C.pick.getImageData(Math.round(m[0]), Math.round(m[1]), 1, 1).data
  var d = C.items[((px[0] << 16) | (px[1] << 8) | px[2]) - 1]
  if (d && !C.pick.isPointInPath(d.p, m[0], m[1])) d = null
  if (d != bgHi.unit || bgHi.group != null){ bgHi.unit = d; bgHi.group = null; drawBgHi() }
  var tip = d3.select('.bg-tip').classed('tooltip-hidden', !d)
  if (!d) return
  var f0 = d3.format(',.0f'), name = {zip: 'Zip ', tract: 'Tract ', bg: 'Block group '}[bgState.level] + d.id
  var BOROS = ['Manhattan', 'Bronx', 'Brooklyn', 'Queens', 'Staten Island'], u = d.u
  var lines = u ? [
    name + ', ' + BOROS[u[1]],
    'Group ' + (C.groups.get(d.id) + 1) + ' of 10',
    'Median household income ' + d3.format('$,')(u[2]),
    'Non-Hispanic white ' + d3.format('.0%')(u[3]),
    f0(u[5]) + ' trees, ' + f0(u[4]) + ' residents',
    f0(u[5]/u[6]) + ' per km² outside parks, ' + d3.format(',.1f')(u[5]/u[7]) + ' per km of street, ' + d3.format(',.1f')(u[5]/u[4]*1000) + ' per 1,000 residents'
  ] : [name, d.drop ? 'Dropped: ' + d3.keys(window.incBg[bgState.level].dropped)[d.drop[1]] : 'No income value']
  tip.html('').appendMany('div', lines).text(t => t)
  bgTipAt(tip, d3.event)
}

window.addEventListener('resize', () => { if (window.incBg) drawIncomeBg() })
