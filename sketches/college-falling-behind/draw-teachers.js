// Teachers section: CPS-ORG annual series, the ACS weeks-question check, bargaining-law
// states, school spending, and a short list of prior work. Uses lineChart from draw-companions.js.
var TEACH_PAPERS = [
  {t: 'The teacher pay penalty reached a record high in 2024', a: 'Sylvia Allegretto, Economic Policy Institute, 2025', u: 'https://www.epi.org/publication/the-teacher-pay-penalty-reached-a-record-high-in-2024-three-decades-of-leaving-public-school-teachers-behind/', v: 'holds',
   s: 'CPS weekly pay of public school teachers vs other college grads, with controls: −11.8% in 2000, −26.9% in 2024 (our rebuild gets the same 2024 number). Unadjusted, other female grads out-earned female teachers by 0.7% in 1996 and 40.9% in 2024; for men the gap went from 24.1% to 81.7%.'},
  {t: 'Same report: benefits and total compensation', a: 'Sylvia Allegretto, Economic Policy Institute, 2025', u: 'https://files.epi.org/uploads/The-teacher-pay-penalty.pdf', v: 'partly', vn: 'the numbers check out; that benefits crowded out raises is not shown',
   s: 'Wages fell from 79.3% to 69.6% of teacher compensation (2004–2024). Teachers’ benefits edge grew from 2.2% to 9.7%, offsetting about half of the widening wage gap; the total-compensation gap still went from −7.1% (2010) to −17.1% (2024), all of the widening after 2019.'},
  {t: 'Digest of Education Statistics, Table 211.50', a: 'National Center for Education Statistics, 2022', u: 'https://nces.ed.gov/programs/digest/d22/tables/dt22_211.50.asp', v: 'holds',
   s: 'Average public school teacher salary from NEA estimates, no weeks question involved. Relative to average pay per full-time worker in all industries it was 1.05 in 1959–60, peaked at 1.23 in 1990–91, and fell to 0.93 by 2019–20.'},
  {t: 'ACS weeks-worked question evaluations', a: 'Kelly Holder, 2007; Smith, 2017; Census Bureau', u: 'https://www.census.gov/content/dam/Census/library/working-papers/2007/acs/2007_Holder_02.pdf', v: 'partly', vn: 'our size estimate for teachers ranges 2.5–6 points',
   s: 'The 2008 redesign (“50 or more weeks?” then ranges) raised the count of year-round workers; the 2019 version (“every week?” then a write-in) moved it a little more (<a href="https://www.census.gov/content/dam/Census/library/working-papers/2017/acs/2017_Smith_01.pdf">Smith 2017</a>). For teachers the 2008 change shows up as a one-year drop in weekly rank with no drop in annual rank; we put it at about 3–4 of the 12-point fall.'},
  {t: 'Weeks Worked Error Impact Assessment', a: 'Brian Mendez-Smith and Clayton Gumber, Census Bureau working paper SEHSD 2024-17', u: 'https://www2.census.gov/library/working-papers/2024/demo/sehsd-wp2024-17.pdf', v: 'holds',
   s: 'Mail answers of under 52 weeks were stored truncated in late 2019 through 2021 (40 weeks as 4). The error is visible in the 2020 and 2021 records of the 2020–24 file, but recoding or dropping them leaves the teacher median at 54.5.'},
  {t: 'The impact of changes in public-sector bargaining laws on districts’ spending on teacher compensation', a: 'Emma García and Eunice Han, Economic Policy Institute, 2021', u: 'https://files.epi.org/uploads/221896.pdf', v: 'partly', vn: 'district spending, not pay per teacher',
   s: 'After the 2011–12 laws in Idaho, Indiana, Michigan, Tennessee and Wisconsin, district spending on teacher compensation fell about 6% relative to other states (salaries 5%, benefits 9.7%). This is total spending, not a per-teacher pay rate.'},
  {t: 'School Finance Reforms, Teachers’ Unions, and the Allocation of School Resources', a: 'Eric Brunner, Joshua Hyman and Andrew Ju, Review of Economics and Statistics, 2020', u: 'https://websites.umich.edu/~jmhyman/Brunner_Hyman_Ju_SFRs_Unions_RESTAT.pdf', v: 'holds',
   s: 'When state school-finance reforms sent districts more aid, strong-union districts spent it on teacher compensation; weak-union districts spent more of it on property-tax relief and hiring.'},
  {t: 'Do School Spending Cuts Matter? Evidence from the Great Recession', a: 'C. Kirabo Jackson, Cora Wigger and Heyu Xiong, AEJ: Economic Policy, 2021', u: 'https://www.nber.org/papers/w24203', v: 'partly', vn: 'pay rates were not tested directly',
   s: 'States that cut school spending after 2008 cut capital disproportionately and hired fewer teachers; about half the instructional cut was salaries, through reduced hiring.'},
  {t: 'Gains in Teacher Quality', a: 'Dan Goldhaber and Joe Walch, Education Next, 2014', u: 'https://www.educationnext.org/gains-in-teacher-quality/', v: 'partly', vn: 'ends in 2008; the authors flag a possible recession effect',
   s: 'New teachers’ average SAT percentile was 45 in 1993 and 42 in 2000, then jumped for those starting in 2008–09.'},
]

window.drawTeachers = function(data){
  var A = data.tAnnual, G = data.gradPct, yrs = A.years
  var pt0 = d => Math.round(d*100), pt1 = d => (d*100).toFixed(1)
  var partial = y => y == 2026 ? ' <span class="ro-note">Jan–Oct only</span>' : y == 2025 ? ' <span class="ro-note">11 months, no October</span>' : ''
  var sec = d3.select('.c-teachers'), state = sec.datum() || {grp: 'all'}
  sec.datum(state)

  var refs = [
    {name: 'all BA+', label: 'all BA+', values: A.ba, color: util.navy},
    {name: 'high school only', label: 'HS only', values: G.hs, color: GRAY},
  ]
  var GROUPS = {
    all: [
      {name: 'teachers', label: 'teachers', values: A.nyt, color: ORANGE},
      {name: 'teachers’ 2000 pay, held', label: '2000 pay', values: A.cf_hold_pay_nyt, color: ORANGE, dash: '4 3'},
    ],
    sex: [
      {name: 'women teachers', label: 'women', values: A.nyt_women, color: ORANGE},
      {name: 'men teachers', label: 'men', values: A.nyt_men, color: '#7a2e1a'},
    ],
    age: [
      {name: 'teachers under 35', label: 'under 35', values: A.nyt_u35, color: '#e9a15a'},
      {name: '35–49', label: '35–49', values: A.nyt_35_49, color: ORANGE},
      {name: '50+', label: '50+', values: A.nyt_50p, color: '#7a2e1a'},
    ],
    deg: [
      {name: 'teachers, BA only', label: 'BA only', values: A.nyt_ba_only, color: '#e9a15a'},
      {name: 'MA or more', label: 'MA+', values: A.nyt_ma_plus, color: '#7a2e1a'},
    ],
  }
  function drawPct(){
    lineChart('t-pct', yrs, GROUPS[state.grp].concat(refs), {maxW: 760, height: 250, y: [.3, .85], yTicks: [.3, .4, .5, .6, .7, .8], yFmt: pt0,
      roFmt: pt1, defaultIndex: yrs.indexOf(2024), gapYears: [2025, 2026], spreadLabels: true, roExtra: i => partial(yrs[i])})
    sec.select('#t-pct .chart-note').text(state.grp == 'all' ?
      'Dashed: where teachers’ 2000 median weekly pay, adjusted for inflation (chained CPI), would rank each year. In 2024 it ranks 56.2; teachers actually rank 56.4.' :
      'Every group fell from 2000 to 2024. Against other grads their own age, teachers under 35 lost nothing; teachers 50+ lost 11 points.')
  }
  drawPct()
  util.seg(sec.select('#t-pct'), state, drawPct)

  lineChart('t-pay', yrs, [
    {name: 'other BA+', label: 'other BA+', values: A.med_real_other_ba, color: util.navy},
    {name: 'teachers', label: 'teachers', values: A.med_real_nyt, color: ORANGE},
    {name: 'all full-time', label: 'all FT', values: A.med_real_all_ft, color: GRAY},
  ], {y: [600, 1900], yTicks: [600, 900, 1200, 1500, 1800], yFmt: d => '$' + d3.format(',')(d), roFmt: d => '$' + d3.format(',')(d),
    defaultIndex: yrs.indexOf(2024), gapYears: [2025, 2026], spreadLabels: true, roExtra: i => partial(yrs[i])})

  // ACS: census 2000 plus 1-year files (no 2020); weekly = annual / weeks worked
  var R = data.tAcs.rows.filter(r => r.period == 'census2000' || /^\d{4}$/.test(r.period))
  var ay = R.map(r => r.period == 'census2000' ? 2000 : +r.period)
  var Q = {c: 'write-in weeks', i: '“50+ weeks?” then ranges'}
  lineChart('t-acs', ay, [
    {name: 'weekly (NYT)', label: 'weekly', values: R.map(r => r.teach_p_wk), color: ORANGE},
    {name: 'annual', label: 'annual', values: R.map(r => r.teach_p_ann), color: util.navy},
    {name: 'CPS', label: 'CPS', values: R.map(r => r.cps_org_teach), color: GRAY, dash: '4 3'},
  ], {y: [.5, .7], yTicks: [.55, .6, .65, .7], yFmt: pt0, roFmt: pt1, xTicks: [2000, 2008, 2019], vlines: [2007.5, 2018.5],
    spreadLabels: true, defaultIndex: ay.indexOf(2008),
    roExtra: i => ' <span class="ro-item ro-note">' + (ay[i] == 2000 ? '2000 census, ' : '') +
      (ay[i] < 2008 ? Q.c : ay[i] < 2019 ? Q.i : '“every week?” then write-in') + ', ' + Math.round(R[i].teach_weeks_dist[0]*100) + '% of teachers at 50–52 weeks</span>'})

  // bargaining-law states vs the rest: equal-weight means of state medians
  var S = data.tStates, sy = S.years, treated = S.bargaining.states
  var others = Object.keys(S.states).filter(k => !treated.includes(k))
  var mean = keys => sy.map((y, i) => d3.mean(keys, k => S.states[k].pct_nat[i]))
  var tm = mean(treated), om = mean(others)
  lineChart('t-law', sy, [
    {name: 'WI, IN, MI, TN, ID', label: '5 states', values: tm, color: ORANGE},
    {name: 'other states', label: 'others', values: om, color: util.navy},
  ], {y: [.45, .75], yTicks: [.5, .6, .7], yFmt: pt0, roFmt: pt1, xTicks: [1995, 2005, 2011, 2020], vlines: [2011],
    defaultIndex: sy.indexOf(2024), gapYears: [2025, 2026], spreadLabels: true,
    roExtra: i => ' <span class="ro-item">gap <b>' + util.signed(tm[i] - om[i]) + '</b></span>' + partial(sy[i])})

  // school spending
  var P = data.spending, sal = P.salary, ratio = sal.ratio_to_avg_fte_pay
  var c = lineChart('t-ratio', ratio.years, [
    {name: 'teacher salary ÷ average FT pay', label: '', values: ratio.ratio, color: ORANGE},
  ], {y: [.8, 1.3], yTicks: [.9, 1, 1.1, 1.2, 1.3], yFmt: d => d.toFixed(1), roFmt: d => d.toFixed(2), xTicks: [1960, 1980, 2000, 2020],
    defaultIndex: ratio.years.indexOf(1991)})
  c.svg.append('path').at({d: 'M0,' + c.y(1) + 'H' + c.width, stroke: '#999', strokeWidth: 1, pointerEvents: 'none'})

  var idx = (ys, vs) => { var b = vs[ys.indexOf(1970)]; return y => { var j = ys.indexOf(y); return j < 0 || vs[j] == null ? null : vs[j]/b } }
  var fns = [
    ['spending/pupil', 'spending', idx(P.per_pupil.years, P.per_pupil.current_2025), util.navy],
    ['staff/pupil', 'all staff', idx(P.staff.years, P.staff.total), LIGHT],
    ['teachers/pupil', 'teachers', idx(P.staff.years, P.staff.teachers), '#e9a15a'],
    ['teacher salary', 'salary', idx(sal.years, sal.avg_2025), ORANGE],
  ]
  var iy = d3.range(1970, 2027).filter(y => fns.some(f => f[2](y) != null))
  lineChart('t-index', iy, fns.map(f => ({name: f[0], label: f[1], values: iy.map(f[2]), color: f[3]})),
    {y: [.5, 3.5], yTicks: [1, 2, 3], yFmt: d => d + '×', roFmt: d => d.toFixed(2) + '×', xTicks: [1970, 1990, 2010],
      defaultIndex: iy.indexOf(2023), spreadLabels: true,
      roExtra: i => iy[i] == 2026 ? ' <span class="ro-note">NEA estimate</span>' : iy[i] >= 2021 && iy[i] <= 2023 ? ' <span class="ro-note">COVID aid</span>' : ''})

  // NAEP long-term trend: scale-point change since each series' first test (reading 1971, math 1973)
  var N = data.naep.subjects, ny = [], sg = d => (d > 0 ? '+' : d < 0 ? '−' : '') + Math.abs(d)
  var ns = [['math', ['#9fb6d3', LIGHT, util.navy]], ['reading', ['#e9a15a', ORANGE, '#7a2e1a']]].map(([subj, cols]) =>
    ['9', '13', '17'].map((age, k) => {
      var d = N[subj][age]; ny = ny.concat(d.years)
      return {name: subj + ' ' + age, label: (subj == 'math' ? 'math ' : 'read ') + age, color: cols[k], noReadout: true, d}
    })).reduce((a, b) => a.concat(b))
  ny = Array.from(new Set(ny)).sort()
  ns.forEach(s => s.values = ny.map(y => { var j = s.d.years.indexOf(y); return j < 0 ? null : s.d.score[j] - s.d.score[0] }))
  lineChart('t-naep', ny, ns, {y: [-4, 28], yTicks: [0, 10, 20], yFmt: sg, xTicks: [1971, 1990, 2012], zero: true,
    defaultIndex: ny.indexOf(2012), spreadLabels: true,
    roExtra: i => ' ' + ns.map(s => '<span class="ro-item"><i style="background:' + s.color + '"></i>' + s.name + ' <b>' +
      (s.values[i] == null ? '–' : sg(s.values[i])) + '</b></span>').join(' ')})

  var O = P.object
  lineChart('t-benefits', O.years, [
    {name: 'salaries', label: 'salaries', values: O.salaries, color: util.navy},
    {name: 'benefits', label: 'benefits', values: O.benefits, color: ORANGE},
  ], {y: [0, 10000], yTicks: [2500, 5000, 7500, 10000], yFmt: d => '$' + d/1000 + 'K', roFmt: d => '$' + d3.format(',')(d),
    xTicks: [1991, 2001, 2010, 2019], defaultIndex: O.years.length - 1,
    roExtra: i => ' <span class="ro-item">benefits <b>' + Math.round(O.benefits_share_of_comp[i]*100) + '%</b> of pay + benefits</span>'})

  var p = sec.select('.t-papers').html('').appendMany('div.paper', TEACH_PAPERS)
  p.append('div.p-title').html(d => '<a href="' + d.u + '">' + esc(d.t) + '</a>')
  p.append('div.p-by').html(d => esc(d.a) + (d.v == 'partly' ? ' · <i>partly checked: ' + esc(d.vn) + '</i>' : ''))
  p.append('div.p-sum').html(d => d.s)
}
