// Page scroll drives a camera along the lineup, Alaska to Rhode Island. World units are square
// miles for both height and distance, so only the camera's one scale ever changes.
async function initZoom(){
  var states = await (await fetch('states-zoom.json?v=20261227c')).json()
  states.reverse()

  var right = 0
  states.slice().reverse().forEach((d, i, a) => {
    d.w = d3.max(d.rings, r => d3.max(r, p => p[0]))*d.land
    d.x0 = i ? right + a[i - 1].land*.12 : 0
    right = d.x0 + d.w
    // y is flipped here, baseline at 0
    d.path = new Path2D(d.rings.map(r => 'M' + r.map(p => p[0] + ',' + -p[1]).join('L') + 'Z').join(''))
  })
  var [alaska, ri] = [states[0], states[states.length - 1]]

  // Where along the scroll (0-1) each state is centered: when an even zoom has it filling the
  // screen, nudged toward even spacing so the many similar-sized ones don't all fly past at once
  states.forEach((d, i) => {
    var fit = Math.log(alaska.land/d.land)/Math.log(alaska.land/ri.land)
    d.t = .9*fit + .1*i/(states.length - 1)
  })
  var centerX = monotone(states.map(d => d.t), states.map(d => Math.log(d.x0 + d.w/2)))

  var section = d3.select('.zoom')
  var canvas = section.select('canvas').node()
  var ctx = canvas.getContext('2d')
  var zoomSel = section.select('.zoom-level')
  var still = window.matchMedia('(prefers-reduced-motion: reduce)')
  var colors = ['#1d3557', '#457b9d']
  var width, height, baseline, s0, s1

  function resize(){
    var dpr = Math.min(window.devicePixelRatio || 1, 2)
    width = canvas.clientWidth
    height = canvas.clientHeight
    canvas.width = Math.round(width*dpr)
    canvas.height = Math.round(height*dpr)
    baseline = Math.round(height - Math.max(44, height*.08))
    var fill = d => Math.min((baseline - 40)/d.land, width*.94/d.w)
    s0 = fill(alaska)
    s1 = fill(ri)
    draw()
  }

  function draw(){
    var box = section.node().getBoundingClientRect()
    if (box.bottom < 0) return
    // a short hold at the end, before the page moves on
    var t = Math.max(0, Math.min(1, -box.top/(box.height - height*1.4)))
    // reduced motion: cut from state to state instead of moving
    if (still.matches) t = states[d3.scan(states, (a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))].t

    // exponential, held back up to 40% midway so the wide middle states show more than a slab of blue
    var s = s0*Math.pow(s1/s0, t)*Math.exp(-.5*Math.sin(Math.PI*t))
    var cx = Math.exp(centerX(t))
    var dpr = canvas.width/width

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    var labels = []
    states.forEach((d, i) => {
      var x = (d.x0 - cx)*s + width/2
      var w = d.w*s, h = d.land*s
      if (x > width || x + w < 0) return
      ctx.setTransform(h*dpr, 0, 0, h*dpr, x*dpr, baseline*dpr)
      ctx.fillStyle = colors[i % 2]
      ctx.fill(d.path)
      labels.push({d, x0: Math.max(x, 8), x1: Math.min(x + w, width - 8)})
    })

    // names under the baseline, centered on the part of the state in view, once they fit
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.font = '600 14px -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#2a2a2a'
    labels.forEach(({d, x0, x1}) => {
      d.tw = d.tw || ctx.measureText(d.name).width
      ctx.globalAlpha = Math.max(0, Math.min(1, (x1 - x0 - d.tw)/12))
      if (ctx.globalAlpha) ctx.fillText(d.name, (x0 + x1)/2, baseline + 22)
    })
    ctx.globalAlpha = 1

    var z = s/s0
    zoomSel.text((z < 9.95 ? d3.format('.1f') : d3.format(',.0f'))(z) + '×')
    window.zoomState = {t, s, cx, z, width, height, baseline, states}
  }

  var queued = false
  function queue(){
    if (queued) return
    queued = true
    requestAnimationFrame(() => { queued = false; draw() })
  }
  window.addEventListener('scroll', queue, {passive: true})
  window.addEventListener('resize', resize)
  still.addListener(queue)
  resize()
}

// Monotone cubic interpolation (Fritsch-Carlson), so the camera never backs up or jerks
function monotone(xs, ys){
  var n = xs.length
  var slope = d3.range(n - 1).map(i => (ys[i + 1] - ys[i])/(xs[i + 1] - xs[i]))
  var m = d3.range(n).map(i => {
    if (!i) return slope[0]
    if (i == n - 1) return slope[n - 2]
    var [a, b] = [slope[i - 1], slope[i]]
    return a*b <= 0 ? 0 : 2*a*b/(a + b)
  })
  return x => {
    var i = Math.max(0, Math.min(n - 2, d3.bisect(xs, x) - 1))
    var h = xs[i + 1] - xs[i], u = (x - xs[i])/h
    return ys[i]*(1 + 2*u)*(1 - u)*(1 - u) + h*m[i]*u*(1 - u)*(1 - u) + ys[i + 1]*u*u*(3 - 2*u) + h*m[i + 1]*u*u*(u - 1)
  }
}
