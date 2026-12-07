// shared state, the seed buttons, the summary table and the tooltip (hold shift to freeze, click to lock)
window.S = {seed: null, shift: false, locked: null}

fetch('curves.json?v=5').then(r => r.json()).then(D => {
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
  var clamp = D.seeds.map(s => D.frontier_clamp_slope ? D.frontier_clamp_slope.per_seed[D.seeds.indexOf(s)] : null)
  // 1×32–4×512, 32-sim checkpoints from step 140, both pools fitted together on one Elo scale (bpscale notes, Dec 7)
  var like = [416, 507, 410]
  // mean ± sd, then the 95% t interval over the 3 seeds
  var pmt = (v, fmt) => { v = ok(v); var m = mean(v), h = 4.303 * sd(v) / Math.sqrt(v.length)
    return fmt(m) + ' ± ' + fmt(sd(v)) + ` <span class='ci'>[${fmt(m - h)}, ${fmt(m + h)}]</span>` }
  var rows = [
    ['Elo per 10× training compute, frontier fitted over 20–80% of its rise', frontier, f0, pmt(frontier, f0), `412 ± 42 <span class='ci'>[307, 517]</span>`, J.frontier_slope],
    ['… same, 1×32 to 4×512 only, both pools on one Elo scale', like, f0, pmt(like, f0), `420 ± 19 <span class='ci'>[374, 467]</span>`, ''],
    ['… Jones\'s change-point fit (misses the points by 80–100 Elo rms)', clamp, f0, pm(ok(clamp), f0), '470 ± 24', J.frontier_slope],
    ['Elo per 10× play-time compute (final nets)', test, f0, pmt(test, f0), `362 ± 5 <span class='ci'>[351, 374]</span>`, '–'],
    ['Iso-Elo slope, d log test / d log train', iso, f2, pm(ok(iso), f2), '−1.18 ± 0.25', J.a],
    ['10× training compute replaces (iso-Elo fit)', isoLog, l => f1(Math.pow(10, l)) + '×', mult(isoLog), '15×', '≈' + J.test_per_10x_train + '×'],
    ['… (frontier slope ÷ play-time slope)', directLog, l => f1(Math.pow(10, l)) + '×', mult(directLog), '14×', ''],
  ]
  d3.select('.summary').html(`
    <table>
      <tr><th></th>${D.seeds.map(s => `<th class='seed-col'>seed ${s}</th>`).join('')}<th>mean ± sd <span class='ci'>[95%]</span></th><th>Dec 6 runs</th><th>Jones, Hex</th></tr>
      ${rows.map(r => `<tr><td>${r[0]}</td>${r[1].map(v => `<td class='seed-col'>${cell(v, r[2])}</td>`).join('')}<td><b>${r[3]}</b></td><td class='old'>${r[4]}</td><td>${r[5]}</td></tr>`).join('')}
    </table>
    <div class='note'>95% intervals are t intervals over the three seeds. Dec 6 runs: seeds 0–2, refitted on their full pool.</div>`)

  d3.select('.update').html(`<b>Update, Dec 7: a clean rerun.</b> The Dec 6 version (seeds 0–2) let the clock set each
    run's length, so the seed that got more of the machine trained on up to 2.3× the games; it resumed the 3×256 runs at
    45 minutes, which cost a dip of about 300 Elo after each restart; and it rated each checkpoint from 128–160 games.
    This version is 18 fresh runs on fixed game budgets with no restarts, a sixth and smaller size (1×16), and 512 games
    per checkpoint. The headline slope fell from 424 ± 38 Elo per 10× of training (412 ± 42 once that pool finished)
    to ${pm(ok(frontier), f0)}. The cleanup didn't cause the drop: on the same sizes, 1×32 to 4×512, with both pools rated
    on one Elo scale, the Dec 6 runs give 420 and these 444. It comes from 1×16, which leads the frontier from
    10<sup>10.6</sup> to 10<sup>12.4</sup> FLOPs while climbing only 230–270 Elo per 10×, inside the stretch the slope
    is fitted over.`)

  d3.select('.diff').html(`Where the numbers differ from Jones's.
    The frontier isn't one straight line, so its slope depends on where it's measured. Per 10× of training compute it
    climbs 230–270 Elo while 1×16 leads (below 10<sup>12.4</sup> FLOPs), 550–610 where 1×32, 2×64 and 2×128 hand over
    (10<sup>12.4</sup> to 10<sup>14</sup>), more than Jones's 510, and about 250 at the top. Fitted over one fixed range
    without 1×16 (10<sup>11</sup> to 10<sup>14.7</sup>) the three seeds agree closely, 433 ± 2, so most of the seed spread
    in the table comes from where each seed's 20–80% window lands. Jones's change-point form gives
    ${f0(mean(ok(clamp)))} here but misses the points by 80–100 Elo rms, against about 21 Elo of rating error.
    The flat top is where training stopped, not a ceiling: over their last four checkpoints every run from 2×64 up was
    still climbing 330–650 Elo per 10×. 4×512 ends 160–240 Elo below 3×256 in every seed, with more compute.
    The play-time slope is the steady number, ${f0(mean(ok(test)))} ± ${f0(sd(ok(test)))} Elo per 10× of search, within
    10 of the Dec 6 runs. The iso-Elo fit says 10× of training replaces ${mult(isoLog)} of play-time compute against
    Jones's 15×, and that figure moves with which sizes go into the fit.
    Jones's 510 is one slope fitted across Hex boards from 3×3 to 9×9; Bark Park is a single 6×6 game of about 37 moves,
    and Elo here is anchored at random play = 0 and a ladder of alpha-beta bots, so only the slopes compare.`)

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
