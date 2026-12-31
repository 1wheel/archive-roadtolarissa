var GAMES = ['lol', 'cs', 'dota', 'val']
var NAME = {lol: 'League of Legends', cs: 'Counter-Strike', dota: 'Dota 2', val: 'Valorant'}
var SHORT = {lol: 'LoL', cs: 'CS', dota: 'Dota 2', val: 'Valorant'}
var COLOR = {lol: '#2558a8', cs: '#d06500', dota: '#8f2145', val: '#0f8f7c'}
var esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
var pct = v => Math.round(v*100) + '%', range = (a, b) => Math.round(a*100) + '–' + pct(b)
var chip = g => `<i style='background:${COLOR[g]}'></i>${SHORT[g]}`

// grey ground, white grid, tick labels
function frame(sel, w, h, m, x, xt, xf, y, yt, yf){
  var svg = sel.append('svg').at({width: w + m.l + m.r, height: h + m.t + m.b}).append('g').translate([m.l, m.t])
  svg.append('rect').at({width: w, height: h, fill: '#EAECED'})
  svg.append('g').appendMany('path.grid', xt).at({d: d => `M${x(d)},0V${h}`})
  svg.append('g').appendMany('path.grid', yt).at({d: d => `M0,${y(d)}H${w}`})
  svg.append('g').appendMany('text', xt).at({x: x, y: h + 14, textAnchor: 'middle'}).text(xf)
  svg.append('g').appendMany('text', yt).at({x: -5, y: d => y(d) + 4, textAnchor: 'end'}).text(yf)
  return svg
}

// the tooltip beside a point of a chart, inside the page
var page = document.querySelector('.page'), tt = d3.select('.tooltip')
function tip(el, x, y, html){
  tt.html(html).classed('tooltip-hidden', false)
  var p = page.getBoundingClientRect(), r = el.getBoundingClientRect(), w = tt.node().offsetWidth, h = tt.node().offsetHeight, W = page.clientWidth
  x += r.left - p.left; y += r.top - p.top
  var side = x + 16 + w <= W - 4 || x - 16 - w < 4, left = side ? x + 16 : x - 16 - w, top = y - h/2
  if (left + w > W - 4) left = W - 4 - w, top = y - h - 18
  tt.st({left: left, top: Math.max(4, Math.min(page.clientHeight - h - 4, top))})
}

// one mark at a time for the whole page: the mouse moves it, shift freezes it, a click or a tap locks it until the next one on empty ground
var state = {shift: false, lock: false, on: null, clear: null}
function hover(el, find, show, hide){
  var touch = false, off = () => { hide(); tt.classed('tooltip-hidden', true).st({left: 0, top: 0}); state.on = state.clear = null; state.lock = false }
  var set = (d, lock) => {
    if (state.clear && (state.clear != off || !d)) state.clear()
    if (!d || d == state.on && !lock) return
    show(d); state.on = d; state.clear = off; state.lock = !!lock
  }
  var at = ev => { var r = el.getBoundingClientRect(); return find(ev.clientX - r.left, ev.clientY - r.top, touch ? 30 : 14) }
  var still = ev => ev.pointerType == 'touch' || ev.shiftKey || state.shift || state.lock
  el.onpointerdown = ev => touch = ev.pointerType == 'touch'
  el.onpointermove = ev => { if (!still(ev)){ touch = false; set(at(ev)) } }
  el.onpointerleave = ev => { if (!still(ev)) set(null) }
  el.onclick = ev => { var d = at(ev); set(state.lock && d == state.on ? null : d, true) }
  return d => set(d, true)
}
addEventListener('keydown', e => { if (e.key == 'Shift') state.shift = true })
addEventListener('keyup', e => { if (e.key == 'Shift') state.shift = false })
addEventListener('blur', () => state.shift = false)

d3.selectAll('.key').html(d3.range(4).map(i => `<span>${chip(GAMES[i])}</span>`).join(''))

data.then(D => {
  var draw = () => { if (state.clear) state.clear(); [drawAges, window.drawMedian, window.drawCareers, window.drawPatches].forEach(f => f && f(D)) }, w = innerWidth, wait
  draw()
  addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (innerWidth != w){ w = innerWidth; draw() } }, 120) })
})
