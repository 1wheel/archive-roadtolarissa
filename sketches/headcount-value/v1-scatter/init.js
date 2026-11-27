// headcount-value v1: log-log connected scatter, one line per company, employees on x.
// init.js loads the shared data and builds the model: one point per company and year for each measure, the links
// that join them, rankings, the S&P median, the years a measure has a full list, and the groups. It also wires the
// toggles (built once; handlers only change state and call the chart) and keeps the state in the url.
window.S = window.S || {}

S.START = ['walmart', 'exxonmobil', 'nvidia', 'janestreet', 'tether'].map(k => 'c:' + k)

// groups of hand-researched companies (their category field), shown side by side in the 'By group' view
S.GROUPS = [
  {key: 'trading', label: 'Trading firms', cats: ['prop_trading']},
  {key: 'hedge', label: 'Hedge funds', cats: ['hedge_fund']},
  {key: 'commodity', label: 'Commodity traders', cats: ['commodity_trader']},
  {key: 'oil', label: 'Oil & gas', cats: ['oil_gas', 'refining', 'lng']},
  {key: 'royalty', label: 'Royalties & REITs', cats: ['royalty', 'reit', 'mortgage_reit', 'holding_company']},
  {key: 'crypto', label: 'Crypto', cats: ['crypto']},
  {key: 'ai', label: 'AI labs', cats: ['ai_lab']},
  {key: 'platforms', label: 'Platforms', cats: ['internet_platform']},
  {key: 'tech', label: 'Big tech & chips', cats: ['big_tech', 'semis']},
  {key: 'employers', label: 'Biggest employers', cats: ['anchor']},
]

S.SHORT = {
  'c:meta': 'Meta', 'c:google': 'Alphabet', 'c:vitol': 'Vitol', 'c:trafigura': 'Trafigura', 'c:gunvor': 'Gunvor',
  'c:mercuria': 'Mercuria', 'c:renaissance': 'Renaissance', 'c:ltcm': 'LTCM', 'c:tci_fund_management': 'TCI',
  'c:circle': 'Circle', 'c:imc': 'IMC', 'c:drw': 'DRW', 'c:king': 'King', 'c:supercell': 'Supercell', 'c:altria': 'Altria',
  'c:broadcom': 'Broadcom', 'c:hudson_river_trading': 'Hudson River Trading', 'c:sig': 'Susquehanna', 'c:citadel': 'Citadel',
  'c:stonex': 'StoneX', 'c:gold_com': 'Gold.com', 'c:world_kinect': 'World Kinect', 'c:xai': 'xAI',
  'c:anysphere': 'Cursor', 'c:ssi': 'SSI', 'c:pdd': 'PDD', 'c:onlyfans': 'OnlyFans', 'c:snap': 'Snap',
  'c:valve': 'Valve', 'c:mojang': 'Mojang', 'c:equinor': 'Equinor', 'c:plains_all_american': 'Plains All American',
  'c:host_hotels': 'Host Hotels', 'c:welltower': 'Welltower', 'c:wheaton': 'Wheaton Precious Metals',
  'c:foxconn': 'Foxconn', 'c:deutsche_post_dhl': 'DHL Group', 'c:g4s': 'G4S', 'c:cnpc': 'CNPC',
  'c:getco': 'GETCO / KCG', 'c:cencora': 'Cencora', 'c:tcs': 'TCS', 'c:state_grid': 'State Grid',
  'c:vici': 'VICI', 'c:agnc': 'AGNC', 'c:xtx_markets': 'XTX Markets', 'c:virtu': 'Virtu', 'c:valero': 'Valero',
  'c:cheniere': 'Cheniere', 'c:bridgewater': 'Bridgewater', 'c:de_shaw': 'D. E. Shaw', 'c:ambac': 'Ambac',
  'c:apollo': 'Apollo', 'c:carlyle': 'Carlyle', 'c:gilead': 'Gilead', 'c:regeneron': 'Regeneron', 'c:vertex': 'Vertex',
  'c:arm': 'Arm', 'c:perplexity': 'Perplexity', 'c:pioneer': 'Pioneer', 'c:diamondback': 'Diamondback', 'c:eog': 'EOG',
  'c:marriott': 'Marriott', 'c:philip_morris_international': 'Philip Morris Intl.', 'c:mistral': 'Mistral',
  'c:interactive_brokers': 'Interactive Brokers', 'c:optiver': 'Optiver', 'c:jump_trading': 'Jump Trading',
}

// names a company traded under before the one on the chart: [first year of the next name, earlier name]
S.FORMER = {
  'c:exxonmobil': [[1972, 'Standard Oil (N.J.)'], [1999, 'Exxon']], 'c:meta': [[2021, 'Facebook']],
  'c:google': [[2015, 'Google']], 'c:altria': [[2003, 'Philip Morris']], 'c:accenture': [[2001, 'Andersen Consulting']],
  'c:broadcom': [[2016, 'Avago']], 'c:wheaton': [[2017, 'Silver Wheaton']], 'c:welltower': [[2015, 'Health Care REIT']],
  'c:host_hotels': [[2006, 'Host Marriott']], 'c:equinor': [[2018, 'Statoil']], 'c:cencora': [[2023, 'AmerisourceBergen']],
  'c:stonex': [[2020, 'INTL FCStone']], 'c:world_kinect': [[2023, 'World Fuel Services']], 'c:snap': [[2016, 'Snapchat']],
  'c:apple': [[2007, 'Apple Computer']], 'c:walmart': [[2018, 'Wal-Mart']],
}
S.nameAt = function(s, year){
  var f = S.FORMER[s.id]
  if (f) for (var i = 0; i < f.length; i++) if (year < f[i][0]) return f[i][1] + ' (now ' + s.short + ')'
  return s.short
}
// the name on a dot in a given year (year mode); whole histories keep today's name
S.shortAt = function(s, year){
  var f = S.FORMER[s.id]
  if (f) for (var i = 0; i < f.length; i++) if (year < f[i][0]) return f[i][1]
  return s.short
}

// extra search words for hand-researched companies
S.ALIASES = {
  'c:meta': 'facebook fb', 'c:google': 'google googl goog', 'c:hudson_river_trading': 'hrt', 'c:sig': 'sig susquehanna',
  'c:equinor': 'statoil', 'c:broadcom': 'avago', 'c:anysphere': 'cursor anysphere', 'c:xai': 'x twitter grok',
  'c:altria': 'philip morris', 'c:cencora': 'amerisourcebergen', 'c:stonex': 'intl fcstone', 'c:world_kinect': 'world fuel',
  'c:gold_com': 'a-mark', 'c:mojang': 'minecraft', 'c:valve': 'steam', 'c:snap': 'snapchat', 'c:pdd': 'temu pinduoduo',
  'c:onlyfans': 'fenix', 'c:getco': 'kcg knight', 'c:wheaton': 'silver wheaton', 'c:welltower': 'health care reit',
  'c:host_hotels': 'host marriott', 'c:openai': 'chatgpt', 'c:anthropic': 'claude', 'c:saudi_aramco': 'aramco',
  'c:exxonmobil': 'exxon mobil standard oil', 'c:walmart': 'wal-mart', 'c:tsmc': 'taiwan semiconductor',
  'c:deutsche_post_dhl': 'deutsche post', 'c:state_grid': 'sgcc', 'c:cnpc': 'petrochina', 'c:foxconn': 'hon hai',
  'c:g4s': 'group 4 securicor', 'c:ssi': 'safe superintelligence', 'c:accenture': 'andersen consulting',
  'c:king': 'candy crush', 'c:tcs': 'tata', 'c:plenty_of_fish': 'pof', 'c:youtube': 'google video',
}

// revenue earned by staff on another company's payroll: marked † and left out of the revenue ranking, like gross
// sales (*). The data's own note says so for every year.
S.DAGGER = {'c:host_hotels': 'hotel staff work for the operators (Marriott, Hilton)',
  'c:welltower': 'operators employ the senior-housing staff', 'b:VTR': 'operators employ the senior-housing staff'}
// labels for run-rate points that are something more specific
S.RR_LABEL = {'c:janestreet 2026-03-31': 'Q1 ’26 annualized'}

S.state = {
  measure: 'rev',          // rev | prof | value
  frame: 'per',            // per: y = the total per employee | tot: y = the total
  view: 'one',             // one: the big chart | grid: one small chart per group
  year: null,              // null = every year at once; a number = the year scrubber is on
  highlights: S.START.slice(),
  hover: null,             // {s, r}: what the pointer is on
  sel: null,               // {s, r}: what was clicked or picked
}

function decYear(s){
  if (!s) return null
  var p = s.split('-'), y = +p[0], m = +(p[1] || 6), d = +(p[2] || 15)
  return y + ((m - 1)*30.44 + d)/365.25
}
S.fold = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

S.Y0 = 1957          // the S&P 500 starts in March 1957
S.Y1 = 2025          // the last full year
S.FULL_LIST = 90     // a year with at least this many S&P companies counts as a full list

// is a row's figure for a measure an estimate (drawn dotted, printed with ~)?
S.isEst = function(r, m){ return (m == 'rev' && r.revType == 'estimate') || (m == 'prof' && r.profType == 'estimate') }
S.isDotted = function(r, m){
  return m == 'rev' ? r.revType == 'estimate' || r.revType == 'run_rate' : m == 'prof' ? r.profType == 'estimate' : r.valueType == 'valuation'
}

S.buildModel = function(db){
  var rows = [], series = [], byId = {}, fixes = []
  db.rows.forEach(r => { r._i = rows.length; rows.push(r) })
  db.events.forEach(r => { r._i = rows.length; rows.push(r) })
  rows.forEach(r => {
    // when the market cap or valuation was measured
    r._vt = r.scope == 'bulk' ? (r.valueDate ? decYear(r.valueDate) : r.year + 1) : (r.valueDate ? decYear(r.valueDate) : r.t)
    r._vy = Math.floor(r._vt)
  })

  function ser(r){
    var s = byId[r.id]
    if (!s){
      s = byId[r.id] = {id: r.id, key: r.key, name: r.name, scope: r.scope, curated: r.scope == 'curated',
        gross: r.gross, sector: r.sector, category: r.category, company: r.company || null, rows: [], events: []}
      s.idx = series.length
      series.push(s)
    }
    return s
  }
  db.rows.forEach(r => ser(r).rows.push(r))
  db.events.forEach(r => ser(r).events.push(r))
  var NAME_FIX = {'Adt': 'ADT', 'At&t': 'AT&T', 'Itt': 'ITT', 'Ncr Corp.': 'NCR Corp.', 'Nl Industries': 'NL Industries',
    'Nov': 'NOV', 'Pvh': 'PVH', 'Ual Corp.': 'UAL Corp.'}
  series.forEach(s => {
    if (!s.curated && db.groups[s.key]) s.name = db.groups[s.key].name
    s.name = NAME_FIX[s.name] || s.name
    s.short = S.SHORT[s.id] || s.name.replace(/\s*\(.*?\)\s*/g, ' ').trim()
      .replace(/,? (Inc\.?|Corporation|Corp\.?|Company|Co\.|Incorporated|plc|Ltd\.?|Group|Holdings)$/i, '').trim()
    s.sp = s.curated ? !!(s.company.sp500 && s.company.sp500.length) : true
    s.dagger = S.DAGGER[s.id] || null
    s.rows.sort((a, b) => a.t - b.t)
    s.events.sort((a, b) => a.t - b.t)
  })

  // ---- data checks ----
  // a few S&P rows carry profit in $ millions (Medtronic 2022-26, FedEx 2026): a profit under $100k on billions of
  // revenue while the company's other years are in the billions. Rescale when that lands next to those years;
  // otherwise drop the profit.
  series.forEach(s => {
    if (s.curated) return
    s.rows.forEach(r => {
      if (r.prof == null || r.prof === 0 || !(r.rev > 1e9)) return
      if (Math.abs(r.prof) >= 1e5 || Math.abs(r.prof)/r.rev >= 1e-4) return
      var near = s.rows.filter(q => q != r && Math.abs(q.year - r.year) <= 6 && q.prof != null && Math.abs(q.prof) >= 1e6)
        .map(q => Math.abs(q.prof))
      var ref = near.length ? d3.median(near) : null, fixed = null
      ;[1e6, 1e3].forEach(k => {
        var v = Math.abs(r.prof*k)
        if (fixed == null && ref && v/ref < 8 && ref/v < 8) fixed = r.prof*k
      })
      fixes.push([s.name, r.year, r.prof, fixed])
      if (fixed != null) r.prof = fixed
      else { r.prof = null; r.profType = null }
    })
  })

  // real (2025) dollars, per row and measure
  var N = rows.length
  var realV = {rev: new Float64Array(N).fill(NaN), prof: new Float64Array(N).fill(NaN), value: new Float64Array(N).fill(NaN)}
  rows.forEach((r, i) => {
    if (r.rev != null) realV.rev[i] = db.real(r.rev, r.year)
    if (r.prof != null) realV.prof[i] = db.real(r.prof, r.year)
    if (r.value != null && (r.valueType == 'market_cap' || r.valueType == 'valuation')) realV.value[i] = db.real(r.value, r._vy)
  })

  var excluded = r => (r.key == 'agnc' && r.year == 2015) || (r.key == 'rajesh_exports' && r.year >= 2013 && r.year <= 2026)
  // big jumps in headcount within a year in the S&P rows are mergers and spin-offs, not growth: leave them unjoined
  var jump = (a, b) => a.emp > 0 && b.emp > 0 && (a.emp/b.emp > 4 || b.emp/a.emp > 4)

  // plot[m][si] = {pts, times, links, rr, rrLinks}: the company's points for a measure in time order and the
  // pairs of neighbouring points a line may join (the chart drops a link whose ends land in different panels)
  var plot = {rev: [], prof: [], value: []}
  var inM = {rev: new Uint8Array(N), prof: new Uint8Array(N), value: new Uint8Array(N)}
  // drawn in the background: S&P companies in their member years, and the hand-researched companies (not gross
  // sales in the revenue view, nor the rows the ranking leaves out)
  var bgOK = {rev: new Uint8Array(N), prof: new Uint8Array(N), value: new Uint8Array(N)}

  series.forEach(s => {
    ;['rev', 'prof'].forEach(f => {
      // one point per year (latest date wins): fiscal years plus trailing-twelve-month rows
      var cand = s.rows.concat(s.events.filter(r => r.kind == 'ttm'))
        .filter(r => r.emp > 0 && r[f] != null && (f == 'prof' || r[f] > 0))
      var by = {}
      cand.forEach(r => { var o = by[r.year]; if (!o || r.t > o.t) by[r.year] = r })
      var pts = Object.keys(by).map(y => by[y]).sort((a, b) => a.year - b.year)
      var links = []
      for (var i = 1; i < pts.length; i++){
        var a = pts[i-1], b = pts[i]
        if (b.year - a.year > 6) continue
        if (!s.curated && jump(a, b)) continue
        if (f == 'prof' && (a.prof <= 0) != (b.prof <= 0)) continue     // no line across the break between profit and loss
        links.push({a: a._i, b: b._i, est: S.isDotted(a, f) || S.isDotted(b, f)})
      }
      // revenue measured at other moments (run-rates, estimates at a funding round): their own dotted path,
      // never joined to the fiscal years
      var rr = [], rrLinks = []
      if (f == 'rev' && s.curated){
        rr = s.events.filter(r => r.kind == 'event' && !r.carried && r.emp > 0 && r.rev > 0)
        for (var j = 1; j < rr.length; j++) rrLinks.push({a: rr[j-1]._i, b: rr[j]._i, est: true})
        // the run-rate path starts from the last full year before it
        var before = rr.length ? pts.filter(r => r.t < rr[0].t).pop() : null
        if (before && rr[0].t - before.t < 1.5) rrLinks.unshift({a: before._i, b: rr[0]._i, est: true})
        rr.forEach(r => inM.rev[r._i] = 1)
      }
      plot[f].push({pts, links, rr, rrLinks, times: pts.map(r => r.year)})
      pts.forEach(r => {
        inM[f][r._i] = 1
        if (s.curated ? !(f == 'rev' && s.gross) && !excluded(r) : r.member) bgOK[f][r._i] = 1
      })
    })

    // value: market caps and private valuations are points in time
    var vals = s.rows.concat(s.events)
      .filter(r => r.emp > 0 && r.value > 0 && (r.valueType == 'market_cap' || r.valueType == 'valuation'))
    // fiscal-year rows count to their year; events to the year they happened in (a Mar 2025 round shows from 2025)
    vals.forEach(r => r._tvv = r.kind == 'fy' ? r.year : r._vt - 1)
    vals.sort((a, b) => a._tvv - b._tvv || a._vt - b._vt)
    var vlinks = []
    for (var i = 1; i < vals.length; i++){
      var a = vals[i-1], b = vals[i]
      if (Math.abs(b._vt - a._vt) > 6) continue
      if (!s.curated && jump(a, b)) continue
      vlinks.push({a: a._i, b: b._i, est: S.isDotted(a, 'value') || S.isDotted(b, 'value')})
    }
    plot.value.push({pts: vals, links: vlinks, rr: [], rrLinks: [], times: vals.map(r => r._tvv)})
    vals.forEach(r => {
      inM.value[r._i] = 1
      if (s.curated ? !excluded(r) : r.member) bgOK.value[r._i] = 1
    })
  })

  // ---- ranking grade (shared/load.js): 100+ staff, S&P rows only in member years, no run-rates, no fund gains, no
  // REITs whose operators employ the staff, no one-off years; gross sales left out of revenue ----
  function eligible(r, m){
    if (!r.lb || !r.lb[m]) return false
    if (m == 'rev' && r.gross) return false
    return realV[m][r._i] > 0
  }
  var rankYear = (r, m) => m == 'value' && r.kind != 'fy' ? Math.floor(r._vt) : r.year
  var perEmp = (r, m) => realV[m][r._i]/r.emp

  // the point a company shows in year Y, by the rule the chart draws with: its latest point, held (faded) for up
  // to ten years until its next one, or kept one year past its last
  function shownAt(m, si, Y){
    var L = plot[m][si], times = L.times, n = times.length
    var lo = 0, hi = n
    while (lo < hi){ var mid = (lo + hi) >> 1; if (times[mid] <= Y + 1e-9) lo = mid + 1; else hi = mid }
    if (lo == 0) return null
    var ta = times[lo - 1]
    if (Y - ta <= 1) return {r: L.pts[lo - 1], held: false}
    if (lo < n && times[lo] - ta <= 10) return {r: L.pts[lo - 1], held: true}
    return null
  }

  var rankCache = {}
  function ranking(m, year){
    var k = m + year
    if (rankCache[k]) return rankCache[k]
    var best = {}
    if (year == null){
      // over all years: each company's best row
      series.forEach((s, si) => plot[m][si].pts.forEach(r => {
        if (!eligible(r, m)) return
        var p = perEmp(r, m), o = best[s.id]
        if (!o || p > o.p) best[s.id] = {s, r, p}
      }))
    } else {
      // in a year: what each company shows that year; a figure held from an earlier list doesn't rank
      series.forEach((s, si) => {
        var sh = shownAt(m, si, year)
        if (sh && !sh.held && eligible(sh.r, m)) best[s.id] = {s, r: sh.r, p: perEmp(sh.r, m)}
      })
    }
    var list = Object.keys(best).map(id => best[id]).sort((a, b) => b.p - a.p)
    list.forEach((d, i) => d.rank = i + 1)
    return rankCache[k] = list
  }
  function rankOf(s, m, year){
    var list = ranking(m, year)
    for (var i = 0; i < list.length; i++) if (list[i].s == s) return list[i]
    return null
  }

  // ---- the S&P 500 median per employee, and how many members each year has data for ----
  var median = {}, coverage = {}, years = {}
  ;['rev', 'prof', 'value'].forEach(m => {
    var by = {}
    series.forEach((s, si) => {
      if (!s.sp) return
      plot[m][si].pts.forEach(r => {
        if (s.scope == 'bulk' && !r.member) return
        if (m == 'value' && r.valueType != 'market_cap') return
        var v = realV[m][r._i]
        if (v !== v) return
        var y = rankYear(r, m)
        ;(by[y] = by[y] || []).push(v/r.emp)
      })
    })
    median[m] = {}; coverage[m] = {}
    var last = null
    for (var y = 1950; y <= 2026; y++){
      var a = by[y] || []
      coverage[m][y] = a.length
      if (a.length >= 100){ a.sort((p, q) => p - q); last = {year: y, v: a[Math.floor(a.length/2)], n: a.length} }
      median[m][y] = last
    }
    // the years the scrubber stops at: before 1993 the Fortune lists come about one year in five
    years[m] = d3.range(S.Y0, S.Y1 + 1).filter(y => coverage[m][y] >= S.FULL_LIST)
  })

  // ---- each year's #1 per employee, for the strip under the scrubber ----
  var tops = {}
  ;['rev', 'prof', 'value'].forEach(m => {
    var best = 0
    tops[m] = years[m].map(y => {
      var d = ranking(m, y)[0]
      if (!d) return null
      var rec = d.p > best
      if (rec) best = d.p
      return {year: y, s: d.s, r: d.r, p: d.p, record: rec}
    }).filter(Boolean)
  })

  // ---- search index ----
  series.forEach(s => {
    var words = [s.name, s.short]
    if (s.curated) words = words.concat(s.company.sp500 || [])
    else s.rows.forEach(r => { if (r.ticker && words.indexOf(r.ticker) < 0) words.push(r.ticker) })
    if (S.ALIASES[s.id]) words.push(S.ALIASES[s.id])
    s.tickers = (s.curated ? s.company.sp500 || [] : s.rows.map(r => r.ticker).filter(Boolean)).map(t => S.fold(t))
    s.search = S.fold(words.join(' | '))
    // years with any plotted point, for the suggestion list
    var ys = []
    ;['rev', 'prof', 'value'].forEach(m => plot[m][s.idx].pts.concat(plot[m][s.idx].rr).forEach(r => ys.push(rankYear(r, m))))
    s.years = ys.length ? [d3.min(ys), d3.max(ys)] : null
  })

  // ---- groups: members, and the median per employee of their latest points (the order of the small charts) ----
  var groups = S.GROUPS.map(g => {
    var ids = series.filter(s => s.curated && g.cats.indexOf(s.category) > -1).map(s => s.id)
    return Object.assign({}, g, {ids})
  })
  function groupOrder(m){
    return groups.map(g => {
      var v = g.ids.map(id => {
        var L = plot[m][byId[id].idx], r = L.pts[L.pts.length - 1]
        return r ? perEmp(r, m) : NaN
      }).filter(v => v === v)
      return {g, med: v.length ? d3.median(v) : -Infinity}
    }).sort((a, b) => b.med - a.med)
  }

  return {rows, series, byId, plot, inM, bgOK, realV, eligible, ranking, rankOf, rankYear, perEmp, shownAt,
    median, coverage, years, tops, groups, groupOrder: memo(groupOrder), excluded, fixes}
}
function memo(f){ var c = {}; return k => c[k] || (c[k] = f(k)) }

// ---- the url keeps the view, the year and the companies on the chart: #m=prof&f=tot&y=2008&c=nvidia,b.IBM ----
S.encodeId = id => id.slice(0, 2) == 'c:' ? id.slice(2) : 'b.' + id.slice(2)
S.decodeId = k => k.slice(0, 2) == 'b.' ? 'b:' + k.slice(2) : 'c:' + k
S.sameSet = (a, b) => a.length == b.length && a.every(d => b.indexOf(d) > -1)
S.readHash = function(){
  var o = {}
  location.hash.slice(1).split('&').forEach(kv => {
    var i = kv.indexOf('=')
    if (i > 0) o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1))
  })
  return o
}
// apply a hash to the state; returns true when anything in it was understood
S.applyHash = function(){
  var h = S.readHash(), st = S.state, M = S.model
  if (!Object.keys(h).length) return false
  // anything the hash leaves out goes back to the default
  st.measure = ['rev', 'prof', 'value'].indexOf(h.m) > -1 ? h.m : 'rev'
  st.frame = ['per', 'tot'].indexOf(h.f) > -1 ? h.f : 'per'
  st.view = h.v == 'grid' ? 'grid' : 'one'
  st.highlights = S.START.slice()
  if (h.g){
    var g = M.groups.filter(g => g.key == h.g)[0]
    if (g) st.highlights = g.ids.slice()
  } else if (h.c != null){
    var ids = h.c.split(',').filter(Boolean).map(S.decodeId).filter(id => M.byId[id])
    st.highlights = ids
  }
  st.year = null
  if (h.y && st.view == 'one'){
    var y = +h.y, ys = M.years[st.measure]
    if (y >= S.Y0 && y <= S.Y1) st.year = ys.reduce((a, b) => Math.abs(b - y) < Math.abs(a - y) ? b : a, ys[0])
  }
  st.sel = null; st.hover = null
  if (h.s && M.byId[S.decodeId(h.s)]) st.sel = {s: M.byId[S.decodeId(h.s)], r: null}
  return true
}
var hashT = null
S.writeHash = function(){
  clearTimeout(hashT)
  hashT = setTimeout(() => {
    var st = S.state, M = S.model, p = []
    if (st.measure != 'rev') p.push('m=' + st.measure)
    if (st.frame != 'per') p.push('f=' + st.frame)
    if (st.view != 'one') p.push('v=' + st.view)
    if (st.year != null && st.view == 'one') p.push('y=' + Math.round(st.year))
    if (!S.sameSet(st.highlights, S.START)){
      var g = M.groups.filter(g => S.sameSet(g.ids, st.highlights))[0]
      p.push(g ? 'g=' + g.key : 'c=' + st.highlights.map(S.encodeId).join(','))
    }
    if (st.sel) p.push('s=' + S.encodeId(st.sel.s.id))
    var url = location.pathname + location.search + (p.length ? '#' + p.join('&') : '')
    if (url != location.pathname + location.search + location.hash) history.replaceState(null, '', url)
  }, 250)
}

// ---- controls: built once; handlers only change state and call the chart ----
S.initControls = function(){
  var st = S.state
  d3.selectAll('.hv .measure button').on('click', function(){
    var m = this.dataset.m
    if (m != st.measure) S.setMeasure(m)
  })
  d3.selectAll('.hv .frame button').on('click', function(){
    var f = this.dataset.f
    if (f != st.frame) S.setFrame(f)
  })
  d3.selectAll('.hv .view button').on('click', function(){
    var v = this.dataset.v
    if (v != st.view) S.setView(v)
  })
  S.syncButtons()
}
S.setMeasure = function(m){
  if (S.state.view == 'grid'){ S.state.measure = m; S.grid && S.grid.redraw(); S.chart && S.chart.syncMeasure(); S.syncButtons(); S.ui.update(); S.writeHash() }
  else S.chart && S.chart.setMeasure(m)
}
S.setFrame = function(f){
  if (S.state.view == 'grid'){ S.state.frame = f; S.grid && S.grid.redraw(); S.chart && S.chart.syncMeasure(); S.syncButtons(); S.writeHash() }
  else S.chart && S.chart.setFrame(f)
}
S.setView = function(v, ids){
  var st = S.state
  if (v == st.view && !ids) return
  if (ids){ st.highlights = ids.slice(); st.sel = null }
  st.hover = null
  var from = st.view
  st.view = v
  if (v == 'grid' && st.year != null) S.chart && S.chart.setYear(null)
  d3.select('.hv').classed('grid-view', v == 'grid')
  S.syncButtons()
  if (v == 'grid'){
    S.grid = S.grid || drawGrid()
    S.grid.redraw()
    S.chart && S.chart.setHighlights()
  } else {
    S.chart && S.chart.setHighlights()
  }
  S.flyBetween && S.flyBetween(from, v)
  S.ui.update()
  S.writeHash()
}
S.groupIds = function(key){
  var g = S.model.groups.filter(g => g.key == key)[0]
  return g ? g.ids.slice() : []
}
S.syncButtons = function(){
  var st = S.state
  d3.selectAll('.hv .measure button').classed('on', function(){ return this.dataset.m == st.measure })
    .attr('aria-pressed', function(){ return this.dataset.m == st.measure })
  d3.selectAll('.hv .frame button').classed('on', function(){ return this.dataset.f == st.frame })
    .attr('aria-pressed', function(){ return this.dataset.f == st.frame })
  d3.selectAll('.hv .view button').classed('on', function(){ return this.dataset.v == st.view })
    .attr('aria-pressed', function(){ return this.dataset.v == st.view })
}

hv.load().then(db => {
  S.db = db
  S.model = S.buildModel(db)
  if (S.model.fixes.length) console.info('profit rows rescaled or dropped:', S.model.fixes)
  S.applyHash()
  S.initControls()
  S.ui.init()
  S.chart = drawChart()
  if (S.state.view == 'grid'){ d3.select('.hv').classed('grid-view', true); S.grid = drawGrid(); S.grid.redraw() }
  S.ui.update()
  d3.select('.hv').classed('loading', false)
  d3.select(window).on('hashchange.hv', () => {
    if (!S.applyHash()) return
    S.syncButtons()
    d3.select('.hv').classed('grid-view', S.state.view == 'grid')
    S.chart.destroy(); S.chart = drawChart()
    if (S.state.view == 'grid'){ S.grid = S.grid || drawGrid(); S.grid.redraw() }
    S.ui.update()
  })
}).catch(e => {
  d3.select('.hv .chart').append('p').st({color: '#c00', fontSize: '12px', position: 'relative'}).text('Could not load the data: ' + e.message)
  console.error(e)
})

var lastW = window.innerWidth, lastH = window.innerHeight, resizeT
d3.select(window).on('resize.hv', () => {
  var w = window.innerWidth, h = window.innerHeight
  // phones fire resize when the address bar hides; only rebuild for real changes
  if (w == lastW && Math.abs(h - lastH) < 120) return
  lastW = w; lastH = h
  clearTimeout(resizeT)
  resizeT = setTimeout(() => {
    if (!S.model) return
    S.chart && S.chart.destroy(); S.chart = drawChart()
    if (S.grid){ S.grid.destroy(); S.grid = drawGrid(); if (S.state.view == 'grid') S.grid.redraw() }
    S.ui.update()
  }, 150)
})
