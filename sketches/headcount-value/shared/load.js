// headcount-value shared loader: one copy for every version of the sketch.
//
//   <script src='../shared/load.js'></script>
//   hv.load().then(db => ...)
//
// Reads ../data/curated.json, bulk.json and cpi.json (relative to this file) with fetch and returns
//
//   db.rows       one fiscal-year row per company per year, curated and S&P bulk in one shape:
//                   id        'c:<key>' for hand-researched companies, 'b:<group>' for S&P bulk groups
//                             (stable across years, so a dot or line keeps its identity)
//                   key, name, scope 'curated' | 'bulk', year, date, t
//                   emp, rev, prof, value               nominal USD (null when missing)
//                   revType, profType, valueType, valueDate
//                   sector (GICS), category (curated only), country, gross (basis string when revenue is
//                   gross pass-through sales), member (S&P 500 member that year), origin ('curated' | 'bulk')
//                   src {emp, rev, prof, value}          url (curated) or source name (bulk)
//                   note                                 short caveat (data/short_notes.json via merge.py) or null
//                   lb {rev, prof, value}               true when the row is ranking grade for that metric
//   db.byYear     {year: [rows]}
//   db.events     curated non-fiscal-year points (rounds, IPOs, run-rate milestones, ttm), same shape plus kind
//   db.companies  curated companies {key, name, sector, category, country, public, status, sp500, points}
//   db.groups     bulk groups {id, name, sector, stints}
//   db.real(v, year)  nominal USD -> 2025 dollars (FRED CPIAUCNS annual mean, see data/cpi.json)
//   db.fmt.usd(v), db.fmt.n(v)
//
// Ranking grade (the merge.py leaderboard rules): 100+ staff; S&P rows only in member years; no run-rate revenue;
// a headcount machine-read from 10-K text or Wikidata counts only when a hand-compiled count (Fortune, Forbes,
// stockanalysis, SEC) of the same group within two years agrees within 1.6x, or it is in LB_CONFIRMED; rows in
// LB_EXCLUDE never count. Curated fiscal years keep one row per (key, year): the latest date.
(function () {
  var here = (document.currentScript && document.currentScript.src) || location.href
  var DATA = new URL('../data/', here).href
  // the shared data files carry this script's own cache-buster (load.js?v=...), so a data rebuild reaches cached readers
  var VQ = (here.match(/[?&]v=([^&#]+)/) || [])[1]

  var SOURCE_NAMES = {
    fortune_cnn: 'Fortune 500', fortune_snap: 'Fortune 500', fortune_com: 'Fortune 500', fortune_cnn06: 'Fortune 500',
    fortune_gh: 'Fortune 500', sec: 'SEC filings', forbes: 'Forbes', cmc: 'companiesmarketcap.com',
    wikidata: 'Wikidata', stockanalysis: 'stockanalysis.com', edgar10k: '10-K text',
    // data/company-history's values (folded into bulk.csv by fold_into_headcount.py)
    ch_filings: 'annual reports and 10-Ks', ch_fortune: 'Fortune 500', ch_forbes: 'Forbes',
    ch_trade: 'trade press and regulators', ch_market: 'stock price x shares', ch_crsp: 'CRSP (public copies)',
    ch_compustat: 'Compustat (public copies)', ch_osap: 'Open Source Asset Pricing (estimate)', ch_nyt: 'New York Times'
  }
  // copied from data/merge.py (GROSS, LB_CONFIRMED, LB_EXCLUDE); keep in sync if merge.py changes
  var GROSS = {
    vitol: 'gross commodity sales', trafigura: 'gross commodity sales', glencore: 'gross commodity sales',
    gunvor: 'gross commodity sales', mercuria: 'gross commodity sales', cargill: 'gross commodity sales',
    stonex: 'gross commodity sales', gold_com: 'gross precious-metal sales', world_kinect: 'gross fuel sales',
    rajesh_exports: 'gross gold sales (parent company)', bullish: 'gross digital-asset sales',
    uniper: 'gross energy sales', enron: 'gross energy trading', dynegy: 'gross energy trading',
    plains_all_american: 'gross crude marketing', agnc: 'gross interest income',
    circle: 'reserve income before distribution costs'
  }
  var LB_CONFIRMED = {
    'AIV 2020': 1, 'BMC 1999': 1, 'GRN 1996': 1, 'GRN 1997': 1, 'ICE 2007': 1, 'MBI 1996': 1, 'MBI 1999': 1,
    'MBI 2004': 1, 'MOB 1996': 1, 'MTG 1997': 1, 'PEL 1996': 1, 'SLM 1998': 1, 'SNT 1997': 1,
    'chen:NATIONALINTERGROUP 1994': 1
  }
  function lbExclude(key, year) {
    return (key == 'agnc' && year == 2015) || (key == 'rajesh_exports' && year >= 2013 && year <= 2026)
  }
  var MIN_STAFF = 100

  // ---- rows that are wrong at the source, fixed here so every version draws the same numbers -------------------------
  // bulk: [group, year, field r|p, value, why]. The first 18 were v2-record/prep.py's FIXES; the last two came from the
  // judges' spot checks (Nov 22 2026). The same fixes belong upstream in data/merge_bulk_fixes.csv.
  var BULK_FIXES = [
    ['MDT', 2022, 'p', 5039000000, 'net income stored in $ millions'], ['MDT', 2023, 'p', 3758000000, 'net income stored in $ millions'],
    ['MDT', 2024, 'p', 3676000000, 'net income stored in $ millions'], ['MDT', 2025, 'p', 4662000000, 'net income stored in $ millions'],
    ['MDT', 2026, 'p', 4801000000, 'net income stored in $ millions'], ['FDX', 2026, 'p', 4433000000, 'net income stored in $ millions'],
    ['DISCA', 2008, 'p', null, 'profit is not net income'], ['DISCA', 2009, 'p', null, 'profit is not net income'],
    ['DISCA', 2010, 'p', null, 'profit is not net income'], ['DISCA', 2011, 'p', null, 'profit is not net income'],
    ['DISCA', 2012, 'p', null, 'profit is not net income'], ['DISCA', 2019, 'p', null, 'profit is not net income'],
    ['DISCA', 2020, 'p', null, 'profit is not net income'], ['DISCA', 2021, 'p', null, 'profit is not net income'],
    ['DISCA', 2022, 'p', null, 'profit is not net income'],
    ['EQT', 2018, 'r', 4557868000, 'total revenues from the 10-K (was sales before derivative results)'],
    ['EQT', 2021, 'r', 3064663000, 'total revenues from the 10-K (was sales before derivative losses)'],
    ['EQT', 2022, 'r', 7497689000, 'total revenues from the 10-K (was sales before derivative losses)'],
    ['DPHIQ', 2004, 'p', -4753000000, 'audited net loss from the 10-K/A (Fortune printed the preliminary −$36M)'],
    ['ROK', 1997, 'r', 7762000000, '10-K405 sales without the auto business spun off as Meritor on Sep. 30, 1997']
  ]
  // curated: [key, date, field, value, why, source]
  var CURATED_FIXES = [
    ['meta', '2005-05-26', 'revenue', null, 'FY2004 revenue on a May 2005 funding-round row'],
    ['meta', '2006-04-19', 'revenue', null, 'FY2005 revenue on an April 2006 funding-round row'],
    ['meta', '2007-10-24', 'revenue', null, 'FY2006 revenue on an October 2007 funding-round row'],
    ['meta', '2008-03-28', 'revenue', null, 'FY2007 revenue on a March 2008 row'],
    ['meta', '2008-03-28', 'profit', null, 'FY2007 profit on a March 2008 row'],
    ['supercell', '2025-12-31', 'employees', 890, 'year-end staff from the Feb. 10, 2026 results',
      'https://mobilegamer.biz/supercell-boss-laments-coasting-mobile-industry-as-clash-royale-stars-in-2025-results/']
  ]

  // ---- rows that are on file but not comparable: the same rules in every version (v2-record's) ------------------------
  // fund gains: the "revenue" and "profit" on file are what the funds made for their investors, not the firm's accounts
  var FUND = {renaissance: 1, bridgewater: 1, citadel: 1, de_shaw: 1, ltcm: 1}
  // REITs that book the revenue of hotels and senior housing run by operators, whose staff aren't counted
  var MANAGED = {host_hotels: [0, 'hotel staff work for the operators'],
    welltower: [2011, 'operators employ the senior-housing staff'], VTR: [2011, 'operators employ the senior-housing staff']}
  // one-off years
  var ONEOFF = {
    'ambac 2009': {rev: 'mostly a reversal of derivative losses'},
    'fannie_mae 2013': {prof: 'includes a $45B deferred-tax benefit'},
    'freddie_mac 2013': {prof: 'includes a deferred-tax benefit'},
    'valero 2001': {rev: 'staff include a company bought Dec. 31', prof: 'staff include a company bought Dec. 31',
      value: 'staff include a company bought Dec. 31'}
  }
  // headcounts on file that are floors ("100-plus"): the per-employee figure is a ceiling (≤)
  var FLOORS = {craigslist: [2012, 2013, 2014, 2015, 2016], renaissance: [2007], tether: [2024], xtx_markets: [2021, 2022, 2023, 2024]}
  // why a row can't be compared in a metric (null when it can): 'fund' | 'managed' | 'oneoff'. Gross sales ('gross',
  // revenue only) are left to each version, which mark them rather than drop them.
  function why(r, metric) {
    if (FUND[r.key] && metric != 'value') return 'fund'
    var mg = MANAGED[r.key]
    if (mg && r.year >= mg[0]) return 'managed'
    var oo = ONEOFF[r.key + ' ' + r.year]
    if (oo && oo[metric] && r.kind == 'fy') return 'oneoff'
    return null
  }
  function whyText(code, r, metric) {
    if (code == 'fund') return 'fund gains, not the firm’s revenue'
    if (code == 'managed') return MANAGED[r.key][1]
    if (code == 'oneoff') return ONEOFF[r.key + ' ' + r.year][metric]
    if (code == 'gross') return r.gross || 'gross sales'
    return null
  }

  function getJSON(name) {
    return fetch(DATA + name + (VQ ? '?v=' + VQ : '')).then(function (r) {
      if (!r.ok) throw new Error(name + ' ' + r.status)
      return r.json()
    })
  }

  function load() {
    return Promise.all(['curated.json', 'bulk.json', 'cpi.json'].map(getJSON)).then(function (d) {
      return build(d[0], d[1], d[2])
    })
  }

  function build(curated, bulk, cpi) {
    var urls = curated.urls
    var cpiYear = {}
    Object.keys(cpi.annual).forEach(function (y) { cpiYear[+y] = cpi.annual[y] })
    var base = cpiYear[cpi.base_year || 2025]
    function real(v, year) {
      if (v == null) return v
      var c = cpiYear[year] || cpiYear[Math.max(1950, Math.min(2026, year))]
      return c ? v * base / c : v
    }

    function srcOf(i) {
      if (i == null) return null
      var u = urls[i]
      if (u && u.indexOf('bulk:') == 0) return SOURCE_NAMES[u.slice(5)] || u.slice(5)
      return u
    }

    var rows = [], events = []

    // ---- curated --------------------------------------------------------------------------------------------------
    var cfix = {}
    CURATED_FIXES.forEach(function (f) { (cfix[f[0] + ' ' + f[1]] = cfix[f[0] + ' ' + f[1]] || []).push(f) })
    curated.companies.forEach(function (c) {
      c.points.forEach(function (p) {
        ;(cfix[c.key + ' ' + p.date] || []).forEach(function (f) {
          p[f[2]] = f[3]
          if (f[3] == null && (f[2] == 'revenue' || f[2] == 'profit')) p[f[2] + '_type'] = null
          if (f[5]) p._fixSrc = f[5]
          p.fixed = f[4]
        })
      })
    })
    curated.companies.forEach(function (c) {
      var fyByYear = {}
      c.points.forEach(function (p) {
        var row = {
          id: 'c:' + c.key, key: c.key, name: c.name, scope: 'curated', year: p.year, date: p.date, t: p.t,
          kind: p.kind,
          emp: p.employees == null ? null : p.employees,
          rev: p.revenue == null ? null : p.revenue, revType: p.revenue_type || null,
          prof: p.profit == null ? null : p.profit, profType: p.profit_type || null,
          value: p.value == null ? null : p.value, valueType: p.value_type || null,
          valueDate: p.value == null ? null : p.date,
          sector: c.sector, category: c.category, country: c.country, company: c,
          gross: GROSS[c.key] || null,
          member: p.sp500 !== 0, origin: p.origin || 'curated', carried: p.carried || null, note: p.note || null,
          src: {emp: p._fixSrc || srcOf(p.src[0]), rev: srcOf(p.src[1]), prof: srcOf(p.src[2]), value: srcOf(p.src[3])},
          fixed: p.fixed || null
        }
        if (p.kind == 'fy') {
          ;(fyByYear[p.year] = fyByYear[p.year] || []).push(row)
        } else {
          events.push(row)
        }
      })
      Object.keys(fyByYear).forEach(function (y) {
        var list = fyByYear[y].sort(function (a, b) { return a.t - b.t })
        var row = list[list.length - 1]
        // Ambac-style repeats: the latest row has the year's flows, an earlier one the year's market cap
        if (row.value == null) {
          for (var i = list.length - 2; i >= 0; i--) {
            if (list[i].value != null) {
              row.value = list[i].value; row.valueType = list[i].valueType; row.valueDate = list[i].date
              row.src.value = list[i].src.value
              break
            }
          }
        }
        rows.push(row)
      })
    })

    // ---- bulk -----------------------------------------------------------------------------------------------------
    var stints = bulk.stints, cols = bulk.cols, sources = bulk.meta.sources
    var groups = {}
    stints.forEach(function (s) {
      var g = groups[s.g] = groups[s.g] || {id: s.g, name: s.name, sector: null, stints: [], t1: -1}
      g.stints.push(s)
      if (s.sector && !g.sector) g.sector = s.sector
      if (s.t1 > g.t1) { g.t1 = s.t1; g.name = s.name }
    })
    function srcName(code) {
      if (!code || code == '-') return null
      var s = sources[parseInt(code, 36)]
      return SOURCE_NAMES[s] || s
    }
    // hand-compiled headcounts per group, to confirm machine-read ones
    var handEmp = {}
    var n = cols.s.length
    for (var i = 0; i < n; i++) {
      var code = cols.src[i][0]
      if (cols.e[i] && code != '-' && code != 'a' && code != '8') {
        var g = stints[cols.s[i]].g
        ;(handEmp[g] = handEmp[g] || []).push([cols.y[i], cols.e[i]])
      }
    }
    for (var i = 0; i < n; i++) {
      var s = stints[cols.s[i]], y = cols.y[i], e = cols.e[i], src = cols.src[i]
      var confirmed = true
      if (src[0] == 'a' || src[0] == '8') {
        confirmed = !!LB_CONFIRMED[s.id + ' ' + y] || (handEmp[s.g] || []).some(function (d) {
          return Math.abs(d[0] - y) <= 2 && e / d[1] <= 1.6 && d[1] / e <= 1.6
        })
      }
      var row = {
        id: 'b:' + s.g, key: s.g, name: s.name, scope: 'bulk', year: y, date: null, t: y + 0.999, kind: 'fy',
        emp: e, rev: cols.r[i], revType: cols.r[i] == null ? null : 'actual',
        prof: cols.p[i], profType: cols.p[i] == null ? null : 'actual',
        value: cols.v[i], valueType: cols.v[i] == null ? null : 'market_cap', valueDate: cols.vd[i] || null,
        sector: s.sector || groups[s.g].sector, category: null, country: 'US', stint: s, ticker: s.ticker,
        gross: null, member: cols.m[i] == 1, origin: 'bulk', confirmedEmp: confirmed,
        src: {emp: srcName(src[0]), rev: srcName(src[1]), prof: srcName(src[2]), value: srcName(src[3])}
      }
      rows.push(row)
    }
    var bfix = {}
    BULK_FIXES.forEach(function (f) { (bfix[f[0] + ' ' + f[1]] = bfix[f[0] + ' ' + f[1]] || []).push(f) })
    rows.forEach(function (r) {
      if (r.scope != 'bulk') return
      ;(bfix[r.key + ' ' + r.year] || []).forEach(function (f) {
        if (f[2] == 'p') { r.prof = f[3]; r.profType = f[3] == null ? null : 'actual' }
        if (f[2] == 'r') { r.rev = f[3]; r.revType = f[3] == null ? null : 'actual' }
        r.fixed = f[4]
      })
    })
    rows.concat(events).forEach(function (r) {
      r.empFloor = !!FLOORS[r.key] && FLOORS[r.key].indexOf(r.year) > -1 && r.emp > 0
    })

    // ---- ranking grade --------------------------------------------------------------------------------------------
    function grade(r, metric) {
      if (!(r.emp >= MIN_STAFF)) return false
      if (!r.member) return false
      if (r.scope == 'bulk' && !r.confirmedEmp) return false
      if (r.scope == 'curated' && lbExclude(r.key, r.year)) return false
      if (why(r, metric)) return false
      if (metric == 'rev') return r.rev != null && r.revType != 'run_rate'
      if (metric == 'prof') return r.prof != null
      if (metric == 'value') return r.value != null && (r.valueType == 'market_cap' || r.valueType == 'valuation')
      return false
    }
    rows.forEach(function (r) {
      r.lb = {rev: grade(r, 'rev'), prof: grade(r, 'prof'), value: grade(r, 'value')}
    })
    events.forEach(function (r) {
      r.lb = {rev: false, prof: false, value: grade(r, 'value')}
    })

    var byYear = {}
    rows.forEach(function (r) { (byYear[r.year] = byYear[r.year] || []).push(r) })

    return {
      rows: rows, byYear: byYear, events: events, companies: curated.companies, groups: groups,
      urls: urls, cpi: cpiYear, real: real, gross: GROSS, minStaff: MIN_STAFF, grade: grade, why: why, whyText: whyText,
      rules: {fund: FUND, managed: MANAGED, oneoff: ONEOFF, floors: FLOORS},
      meta: {curated: curated.meta, bulk: bulk.meta, cpi: cpi},
      fmt: {usd: fmtUSD, n: fmtN}
    }
  }

  // $1.23B, $45.6M, $789k, $1,234
  function fmtUSD(v, digits) {
    if (v == null || isNaN(v)) return ''
    var a = Math.abs(v), s = v < 0 ? '−$' : '$', d = digits || 3
    function sig(x) {
      var str = (+x.toPrecision(d)).toString()
      return str
    }
    if (a >= 1e12) return s + sig(a / 1e12) + 'T'
    if (a >= 1e9) return s + sig(a / 1e9) + 'B'
    if (a >= 1e6) return s + sig(a / 1e6) + 'M'
    if (a >= 1e3) return s + sig(a / 1e3) + 'k'
    return s + Math.round(a)
  }
  function fmtN(v) {
    if (v == null) return ''
    return Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  }

  window.hv = {load: load, fmt: {usd: fmtUSD, n: fmtN}, GROSS: GROSS, SOURCE_NAMES: SOURCE_NAMES}
})()
