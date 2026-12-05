// shared state, the seed buttons, the summary table and the tooltip (hold shift to freeze, click to lock)
window.S = {seed: null, shift: false, locked: null}

fetch('curves.json?v=1').then(r => r.json()).then(D => {
  S.D = D
  S.seed = D.seeds[0]
  S.sizes = d3.nestBy(D.agents, a => a.blocks + '×' + a.width)
    .sort((a, b) => a[0].params - b[0].params).map(d => d.key)
  var elos = D.agents.map(a => a.elo).concat(D.anchors.map(a => a.elo))
  S.yDomain = [Math.min(-100, d3.min(elos) - 50), d3.max(elos) + 100]

  d3.select('.seed-buttons').appendMany('button', D.seeds).text(d => d)
    .on('click', d => { S.seed = d; render() })

  var f = D.tradeoff_fit, fs = D.frontier_slope, J = D.jones
  var pm = (m, s, fmt) => m == null ? '–' : fmt(m) + (s == null ? '' : ' ± ' + fmt(s))
  var mult = f.test_per_10x_train || []
  var mm = mult.length ? d3.mean(mult.map(Math.log10)) : null
  var ms = mult.length > 1 ? d3.deviation(mult.map(Math.log10)) : null
  d3.select('.summary').html(`
    <table>
      <tr><th></th><th>${D.seeds.length > 1 ? `Bark Park (mean ± sd over ${D.seeds.length} seeds)` : "Bark Park pilot (1 seed)"}</th><th>Jones, 9×9 Hex</th></tr>
      <tr><td>Frontier slope, Elo per 10× training compute</td><td>${pm(fs.mean, fs.sd, d3.format('.0f'))}</td><td>${J.frontier_slope}</td></tr>
      <tr><td>Iso-Elo slope, d log test / d log train</td><td>${pm(f.a_mean, f.a_sd, d3.format('.2f'))}</td><td>${J.a}</td></tr>
      <tr><td>10× training compute replaces</td><td>${mm == null ? '–' : d3.format('.1f')(Math.pow(10, mm)) + '× test compute' + (ms == null ? '' : ' (' + d3.format('.1f')(Math.pow(10, mm - ms)) + '–' + d3.format('.1f')(Math.pow(10, mm + ms)) + '×)')}</td><td>~${J.test_per_10x_train}× test compute</td></tr>
      <tr><td>Elo per 10× test compute at fixed training</td><td>${f.b_mean ? pm(1 / f.b_mean, null, d3.format('.0f')) : '–'}</td><td>${Math.round(1 / J.b)}</td></tr>
    </table>`)

  render()
  window.addEventListener('resize', d3.throttle ? d3.throttle(render, 200) : render)
})

function render(){
  d3.selectAll('.seed-buttons button').classed('on', d => d == S.seed)
  drawFrontier(S.D)
  drawTest(S.D)
  drawTrade(S.D)
}

// tooltip: absolutely positioned, so nothing reflows
var tipSel = d3.select('.tooltip')
window.addEventListener('keydown', e => { if (e.key == 'Shift') S.shift = true })
window.addEventListener('keyup', e => { if (e.key == 'Shift') S.shift = false })
S.tip = function(d, html, click){
  if (click){ S.locked = S.locked == d ? null : d; if (!S.locked){ tipSel.classed('tooltip-hidden', true); return } }
  else if (S.shift || S.locked) return
  if (!d){ tipSel.classed('tooltip-hidden', true); return }
  var host = d3.select('.bps').node().getBoundingClientRect()
  var ev = d3.event
  var x = ev.clientX - host.left + 14, y = ev.clientY - host.top + 14
  tipSel.html(html).classed('tooltip-hidden', false)
  var w = tipSel.node().offsetWidth
  if (x + w > host.width) x = Math.max(0, ev.clientX - host.left - w - 14)
  tipSel.st({transform: `translate(${x}px, ${y}px)`})
}
document.addEventListener('click', e => {
  if (S.locked && e.target.tagName != 'circle'){ S.locked = null; tipSel.classed('tooltip-hidden', true) }
})
