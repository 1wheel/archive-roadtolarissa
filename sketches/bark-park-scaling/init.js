// shared state, the seed buttons, the summary table and the tooltip (hold shift to freeze, click to lock)
window.S = {seed: null, sims: 32, shift: false, locked: null}
// clean-sweep (shorter budgets) final 32-sim Elo per size, mean of seeds, on this pool's joint fit
var OLD_END = {'2×64': '1,833', '2×128': '2,080', '3×256': '2,227', '4×512': '2,037'}
var NOTES = [
  '4×512 now ends above 3×256: 2,355 against 2,278, with 3× the FLOPs. At replay ratio 4 it ended at 2,125, below 3×256, with a holdout value loss 0.07–0.09 above its training loss (0.01–0.03 for the smaller nets). Halving the replay ratio fixed that. At 80k games it beat weight decay 0.03, a 60k-game buffer, batch 4,096, lr 3×10⁻⁴ and replay ratio 1.',
  'Replay ratio 2 didn\u2019t help 3×256 (−4 and −43 Elo at 80k games, and only ~13% fewer FLOPs, since self-play search costs more than training), so the smaller sizes stay at 4.',
  'From 2×64 to 3×256, runs end climbing 140–250 Elo per 10× of their own training, against 485–693 in the clean sweep. 4×512 is still climbing 304–314 at 320k games; run on to 1M games it flattens at about 2,400 (charts below).',
  'The frontier isn\u2019t one straight line, so its slope depends on the fit window: 362 over 20–80% of its rise, 392 over 10¹¹–10¹⁴·⁷ FLOPs, 465 over 10¹²–10¹⁵. Within a window the seeds agree (sd 4–28).',
  'Iso-Elo slope −0.83 ± 0.07, the same as with 4×512 at replay ratio 4: 10× training replaces about 7× search, against Jones\u2019s 15×.',
  'Play-time slope 373 ± 9 Elo per 10× of search, over 2 to 128 sims (this fit has no 512-sim games); 353–362 in earlier versions.',
  'Jones fitted one slope across Hex boards from 3×3 to 9×9, anchored at MoHex. Here Elo is anchored at random play, so only slopes compare.',
]

fetch('curves.json?v=9').then(r => r.json()).then(D => {
  S.D = D
  S.seed = D.seeds[0]
  S.sizes = d3.nestBy(D.agents, a => a.blocks + '×' + a.width)
    .sort((a, b) => a[0].params - b[0].params).map(d => d.key)
  var elos = D.agents.map(a => a.elo).concat(D.anchors.map(a => a.elo))
  S.yDomain = [Math.min(-100, d3.min(elos) - 50), d3.max(elos) + 100]

  d3.select('.seed-buttons').appendMany('button', D.seeds).text(d => d)
    .on('click', d => { S.seed = d; render() })
  var simsLong = d3.set(d3.merge(D.long.map(l => l.points.map(d => d.sims)))).values().map(Number).sort(d3.ascending)
  d3.select('.sims-buttons').appendMany('button', simsLong).text(d => d)
    .on('click', d => { S.sims = d; render() })

  var J = D.jones
  var f0 = d3.format('.0f'), f2 = d3.format('.2f'), f1 = d3.format('.1f')
  var mean = v => v.length ? d3.mean(v) : null
  var sd = v => v.length > 1 ? d3.deviation(v) : null
  var ok = v => v.filter(d => d != null && isFinite(d))
  var cell = (v, fmt) => v == null || !isFinite(v) ? '–' : fmt(v)
  var pm = (v, fmt) => { v = ok(v); return v.length ? fmt(mean(v)) + (v.length > 1 ? ' ± ' + fmt(sd(v)) : '') : '–' }
  // mean ± sd, then the 95% t interval over the 3 seeds
  var pmt = (v, fmt) => { v = ok(v); var m = mean(v), h = 4.303 * sd(v) / Math.sqrt(v.length)
    return fmt(m) + ' ± ' + fmt(sd(v)) + ` <span class='ci'>[${fmt(m - h)}, ${fmt(m + h)}]</span>` }
  var mult = logs => { logs = ok(logs); return logs.length ? f1(Math.pow(10, mean(logs))) + '×' : '–' }
  var frontier = D.seeds.map(s => D.frontier[s] ? D.frontier[s].slope : null)
  var clamp = D.seeds.map((s, i) => D.frontier_clamp_slope.per_seed[i])
  var test = D.seeds.map(s => D.test_slope.per_seed[s] ? D.test_slope.per_seed[s].mean : null)
  var iso = D.seeds.map(s => D.tradeoff[s] && D.tradeoff[s].fit ? D.tradeoff[s].fit.a : null)
  var isoLog = iso.map(a => a == null ? null : -a)
  // still climbing at the end: Elo per 10x of training over each run's last 4x (32 sims), sizes 2x64 and up
  var tail = run => { var last = d3.max(run, d => d.step), p = run.filter(d => d.step >= last / 4)
    var x = p.map(d => Math.log10(d.step)), y = p.map(d => d.elo), mx = d3.mean(x), my = d3.mean(y)
    return d3.sum(x, (v, i) => (v - mx) * (y[i] - my)) / d3.sum(x, v => (v - mx) * (v - mx)) }
  var runs = d3.nestBy(D.agents.filter(a => a.sims == 32), a => a.run)
  var big = runs.filter(r => r[0].params > 6e4)
  var climb = D.seeds.map(s => d3.max(big.filter(r => r.key.endsWith('-s' + s)), tail))
  var rng = v => f0(d3.min(v)) + '–' + f0(d3.max(v))
  var rows = [
    ['Elo per 10× training compute (frontier, 20–80% of its rise)', frontier, f0, pmt(frontier, f0), '348 ± 16', '334 ± 20', '412 ± 42', J.frontier_slope],
    ['… Jones\'s change-point fit', clamp, f0, pm(clamp, f0), '517 ± 25', '531 ± 48', '470 ± 24', J.frontier_slope],
    ['Elo per 10× play-time compute (final nets)', test, f0, pmt(test, f0), '359 ± 6', '353 ± 8', '362 ± 5', '–'],
    ['Iso-Elo slope, d log test / d log train', iso, f2, pm(iso, f2), '−0.82 ± 0.08', '−0.83 ± 0.14', '−1.18 ± 0.25', J.a],
    ['10× training replaces this much search', isoLog, l => f1(Math.pow(10, l)) + '×', mult(isoLog), '6.7×', '6.8×', '15×', '≈' + J.test_per_10x_train + '×'],
    ['Steepest end of any run from 2×64 up, Elo per 10× over its last 4×', climb, f0, rng(ok(climb)), '141–271', '485–693', '–', '–'],
  ]
  d3.select('.summary').html(`
    <table>
      <tr><th></th>${D.seeds.map(s => `<th class='seed-col'>seed ${s}</th>`).join('')}<th>long runs <span class='ci'>[95%]</span></th><th>4×512 at rr 4</th><th>clean sweep</th><th>Dec 6</th><th>Jones, Hex</th></tr>
      ${rows.map(r => `<tr><td>${r[0]}</td>${r[1].map(v => `<td class='seed-col'>${cell(v, r[2])}</td>`).join('')}<td><b>${r[3]}</b></td><td class='old'>${r[4]}</td><td class='old'>${r[5]}</td><td class='old'>${r[6]}</td><td>${r[7]}</td></tr>`).join('')}
    </table>
    <div class='note'>mean ± sd over seeds; 95% t intervals over the three seeds. 4×512 at rr 4: the same long runs with 4×512 at replay ratio 4 (Dec 7, 13:40). Clean sweep: replay ratio 4 for all sizes, shorter budgets (Dec 7, 04:00). Dec 6: seeds 0–2, wall-clock budgets, 3×256 resumed.</div>`)

  // per size: where training ended and whether it had levelled off
  var bySize = d3.nestBy(runs, r => sizeLabel(r[0])).sort((a, b) => a[0][0].params - b[0][0].params)
  var endOf = r => r.filter(d => d.step == d3.max(r, d => d.step))[0]
  d3.select('.sizes').html(`
    <table>
      <tr><th>size</th><th>params</th><th>train FLOPs</th><th>final Elo</th><th>Elo per 10×, last 4×</th><th>clean sweep</th></tr>
      ${bySize.map(g => { var ends = g.map(endOf), sl = g.map(tail)
        return `<tr><td>${g.key}</td><td>${d3.format(',')(g[0][0].params)}</td><td>${fmtF(d3.mean(ends, d => d.train_flops))}</td>` +
          `<td><b>${f0(d3.mean(ends, d => d.elo))}</b> <span class='ci'>${rng(ends.map(d => d.elo))}</span></td>` +
          `<td>${f0(d3.mean(sl))} <span class='ci'>${rng(sl)}</span></td><td class='old'>${OLD_END[g.key] || '–'}</td></tr>` }).join('')}
    </table>`)

  d3.select('.diff').html(NOTES.map(d => '<li>' + d + '</li>').join(''))

  render()
  window.addEventListener('resize', d3.throttle ? d3.throttle(render, 200) : render)
})

function render(){
  d3.selectAll('.seed-buttons button').classed('on', d => d == S.seed)
  d3.selectAll('.sims-buttons button').classed('on', d => d == S.sims)
  drawLong(S.D, d3.select('.c-long .chart-games'), 'games')
  drawLong(S.D, d3.select('.c-long .chart-zoom'), 'games', true)
  drawLong(S.D, d3.select('.c-long .chart-flops'), 'train_flops')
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
