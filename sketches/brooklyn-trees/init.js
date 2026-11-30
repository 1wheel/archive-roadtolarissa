var SHIFT = {south: 1.4, west: 0.4, scale: 0.92}
var shifted = false

fetch('data.json?v=1').then(r => r.json()).then(d => {
  window.data = d
  var t = d.trees
  d.pts = []
  for (var i = 0; i < t.length; i += 2) d.pts.push([d.x0 + t[i]/1e5, d.y0 + t[i + 1]/1e5])
  d3.select('.n').text(d3.format(',')(d.n))
  draw()
})

d3.select('.shift').on('click', function(){
  shifted = !shifted
  d3.select(this).classed('on', shifted)
  d3.select('.trees').classed('shifted', shifted)
  draw()
})

function draw(){
  var d = window.data
  var sel = d3.select('.map').html('')
  var width = sel.node().getBoundingClientRect().width
  var boro = {type: 'Feature', geometry: d.boro}
  var proj = d3.geoMercator().fitSize([width, width], boro)
  var b = d3.geoPath(proj).bounds(boro)
  var height = Math.ceil(b[1][1] + width*0.04)

  var dpr = window.devicePixelRatio || 1
  var canvas = sel.append('canvas').at({width: width*dpr, height: height*dpr}).st({width, height})
  var ctx = canvas.node().getContext('2d')
  ctx.scale(dpr, dpr)
  var path = d3.geoPath(proj).context(ctx)

  ctx.fillStyle = '#f4ecd3'
  ctx.beginPath(); path(boro); ctx.fill()

  ctx.save()
  ctx.beginPath(); path(boro); ctx.clip()
  ctx.fillStyle = '#cbe0a8'
  ctx.beginPath(); d.parks.forEach(g => path(g)); ctx.fill('evenodd')
  ctx.restore()

  // misalignment: km -> px at Brooklyn's latitude, scale about the projected centroid
  var c = d3.geoPath(proj).centroid(boro)
  var kmPx = proj([-73.95, 40.65 + 1/111.0])[1] - proj([-73.95, 40.65])[1]
  kmPx = Math.abs(kmPx)
  var k = shifted ? SHIFT.scale : 1
  var dx = shifted ? -SHIFT.west*kmPx : 0
  var dy = shifted ? SHIFT.south*kmPx : 0

  var r = Math.max(0.7, width/900)
  ctx.fillStyle = 'rgba(96, 112, 38, .55)'
  d.pts.forEach(p => {
    var xy = proj(p)
    var x = c[0] + (xy[0] - c[0])*k + dx
    var y = c[1] + (xy[1] - c[1])*k + dy
    ctx.fillRect(x - r/2, y - r/2, r, r)
  })

  // Prospect Park centre as a fraction of the land outline's height
  var pp = proj([-73.9690, 40.6602])
  window.ppFrac = {land: (pp[1] - b[0][1])/(b[1][1] - b[0][1]),
    trees: (c[1] + (pp[1] - c[1])*k + dy - b[0][1])/(b[1][1] - b[0][1])}
}
