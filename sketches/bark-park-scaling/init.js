// shared state, the seed buttons, the summary table and the tooltip (hold shift to freeze, click to lock)
window.S = {seed: null, shift: false, locked: null}

fetch('curves.json?v=4').then(r => r.json()).then(D => {
  S.D = D
  S.seed = D.seeds[0]
  S.sizes = d3.nestBy(D.agents, a => a.blocks + '×' + a.width)
    .sort((a, b) => a[0].params - b[0].params).map(d => d.key)
  var elos = D.agents.map(a => a.elo).concat(D.anchors.map(a => a.elo))
  S.yDomain = [Math.min(-100, d3.min(elos) - 50), d3.max(elos) + 100]

  d3.select('.seed-buttons').appendMany('button', D.seeds).text(d => d)
    .on('click', d => { S.seed = d; render() })

  var f = D.tradeoff_fit, J = D.jones
  var f0 = d3.format('.0f'), f2 = d3.format('.2f'), f1 = d3.format('.1f')
  var mean = v => v.length ? d3.mean(v) : null
  var sd = v => v.length > 1 ? d3.deviation(v) : null
  var cell = (v, fmt) => v == null || !isFinite(v) ? '–' : fmt(v)
  var pm = (v, fmt) => v.length ? fmt(mean(v)) + (v.length > 1 ? ' ± ' + fmt(sd(v)) : '') : '–'
  // per seed values, aligned to D.seeds
  var frontier = D.seeds.map(s => D.frontier[s] ? D.frontier[s].slope : null)
  var test = D.seeds.map(s => D.test_slope.per_seed[s] ? D.test_slope.per_seed[s].mean : null)
  var iso = D.seeds.map(s => D.tradeoff[s] && D.tradeoff[s].fit ? D.tradeoff[s].fit.a : null)
  var ok = v => v.filter(d => d != null && isFinite(d))
  // multiples average in log space: 10^(mean ± sd of log10)
  var mult = logs => { logs = ok(logs); return logs.length ? f1(Math.pow(10, mean(logs))) + '×' + (logs.length > 1 ? ' (' + f1(Math.pow(10, mean(logs) - sd(logs))) + '–' + f1(Math.pow(10, mean(logs) + sd(logs))) + '×)' : '') : '–' }
  var isoLog = iso.map(a => a == null ? null : -a)
  var directLog = D.seeds.map((s, i) => frontier[i] && test[i] ? frontier[i] / test[i] : null)
  var rows = [
    ['Elo per 10× training compute (frontier)', frontier, f0, pm(ok(frontier), f0), J.frontier_slope],
    ['Elo per 10× play-time compute (final nets)', test, f0, pm(ok(test), f0), '–'],
    ['Iso-Elo slope, d log test / d log train', iso, f2, pm(ok(iso), f2), J.a],
    ['10× training compute replaces (iso-Elo fit)', isoLog, l => f1(Math.pow(10, l)) + '×', mult(isoLog), '≈' + J.test_per_10x_train + '×'],
    ['… (frontier slope ÷ play-time slope)', directLog, l => f1(Math.pow(10, l)) + '×', mult(directLog), ''],
  ]
  d3.select('.summary').html(`
    <table>
      <tr><th></th>${D.seeds.map(s => `<th class='seed-col'>seed ${s}</th>`).join('')}<th>mean ± sd</th><th>Jones, Hex</th></tr>
      ${rows.map(r => `<tr><td>${r[0]}</td>${r[1].map(v => `<td class='seed-col'>${cell(v, r[2])}</td>`).join('')}<td><b>${r[3]}</b></td><td>${r[4]}</td></tr>`).join('')}
    </table>`)

  d3.select('.update').html(`<b>Update, Dec 6.</b> The first version stopped every run at 45 minutes, and the 3×256 net
    was still climbing steeply at the cutoff in every seed, so the top of the frontier was set by the clock.
    The three 3×256 runs now continue from their 45-minute checkpoints to 3 hours (with a fresh optimizer and replay
    buffer, which costs a dip of a few hundred Elo right after the restart), and a bigger 4×512 net (2.7M parameters)
    trains for 3 hours at two seeds. The frontier slope moved from 391 ± 21 to ${pm(ok(frontier), f0)} Elo per 10×
    (Jones 510), the iso-Elo slope from -1.34 ± 0.20 to ${pm(ok(iso), f2)} (Jones -1.2), and 10× of training now
    replaces ${mult(isoLog)} of play-time compute by the fit (was 22×) and ${mult(directLog)} by the slope ratio (was 11×).`)

  var big = D.seeds.map(s => D.agents.filter(a => a.run == 'bps-w256b3-s' + s && a.sims == 32).sort((a, b) => a.step - b.step))
  d3.select('.diff').html(`Where the numbers differ from Jones's.
    The frontier climbs ${f0(mean(ok(frontier)))} Elo per 10× of training compute, not 510. The nets are small
    (27k to 2.7M parameters) and the frontier spans only about four decades of compute. With 3 hours the 3×256 net
    starts to level off, and the 4×512 net, still climbing when it stops, stays below the 3×256 runs at equal compute,
    so the top of the frontier still belongs to 3×256.
    The iso-Elo fit says 10× of training replaces ${mult(isoLog)} of play-time compute, near Jones's 15×, but it swings
    from seed to seed. Dividing the frontier slope by the play-time slope of the final nets
    (${f0(mean(ok(test)))} Elo per 10× of search) gives a smaller ${mult(directLog)}; the fit compares the cheapest net
    of any size that reaches each Elo, the ratio only the last checkpoints, and three seeds don't settle which is right.
    The game is different too: Bark Park is a 6×6 shoving game of about 37 moves, and Jones's 510 is one slope fitted
    across Hex boards from 3×3 to 9×9, so nothing ties it to another game. Elo here is anchored at random play = 0 and to
    a ladder of alpha-beta bots, so only the slopes, not the Elo levels, compare with Jones's.`)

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
