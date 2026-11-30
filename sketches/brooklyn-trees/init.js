// fitted registration of her map: trees scaled to 0.744 about a point in Bensonhurst
var FIX = [-73.992, 40.604], K = 0.744
var MOVED = [558, 570] // Dyker Beach Park, Prospect Park (Green-Wood isn't in the parks data)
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
  ctx.beginPath(); d.parks.forEach((g, i) => { if (!shifted || !MOVED.includes(i)) path(g) }); ctx.fill('evenodd')
  ctx.restore()

  var f = proj(FIX)
  var k = shifted ? K : 1
  if (shifted){
    ctx.save()
    ctx.translate(f[0]*(1 - k), f[1]*(1 - k)); ctx.scale(k, k)
    ctx.beginPath(); MOVED.forEach(i => path(d.parks[i])); ctx.fill('evenodd')
    ctx.restore()
  }

  var r = Math.max(0.7, width/900)
  ctx.fillStyle = 'rgba(96, 112, 38, .55)'
  d.pts.forEach(p => {
    var xy = proj(p)
    var x = f[0] + (xy[0] - f[0])*k
    var y = f[1] + (xy[1] - f[1])*k
    ctx.fillRect(x - r/2, y - r/2, r, r)
  })

  // Prospect Park centre as a fraction of the land outline's height
  var pp = proj([-73.9690, 40.6602])
  window.ppFrac = {land: (pp[1] - b[0][1])/(b[1][1] - b[0][1]),
    trees: (f[1] + (pp[1] - f[1])*k - b[0][1])/(b[1][1] - b[0][1])}
}
