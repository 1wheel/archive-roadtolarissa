// v2-record: the per-employee record over time, against every S&P 500 company.
// recordModel(db, extra) is pure (no DOM) so it can be checked in node; boot() loads the data and draws.
//
// Every row with a headcount becomes a point in each metric (revenue, profit, value per employee, in 2025 dollars).
// model.mode(metric, minStaff) sorts the points of one metric at one staff cutoff:
//   ranked   a fiscal year with at least minStaff staff, filed or estimated figures and revenue the counted staff
//            earn. Ranked points fill the top-20 table and the gray field.
//   record   the running maximum of the ranked points whose figures were filed: an estimate (~) or a headcount floor
//            (≤, "100-plus") can rank but never sets the record. Ones that beat it are kept as challengers.
//   why      every other point carries a reason: under the cutoff, private rounds and run rates, fund gains, gross
//            trading sales, REITs whose hotel and senior-housing staff work for operators, one-off years, headcounts
//            no second source confirms, years outside the S&P 500. They stay off the field; the view shows them on
//            the line of a company someone picks and in the not-ranked column.
window.recordModel = function(db, extra){
  var Y_LAST = 2025                 // FY2026 has only a few dozen filers: no band, no ranks
  var MIN_BAND = 90                 // S&P companies with a headcount needed for a year's band
  var START = {rev: 1959, prof: 1959, value: 1996}
  var TIE = 1.05                    // a new record has to beat the standing one by 5%
  var STAFF = [100, 1000, 10000, 100000]
  var FULL = 400                    // S&P members ranked before a year counts as fully measured (80% of 500)

  // ---- fixes to bulk.json rows that are wrong at the source (see prep.py) ------------------------------------------
  var fixes = {}
  ;(extra.fixes || []).forEach(function(f){ (fixes[f[0] + ' ' + f[1]] = fixes[f[0] + ' ' + f[1]] || []).push(f) })
  db.rows.forEach(function(r){
    if (r.scope != 'bulk') return
    var fx = fixes[r.key + ' ' + r.year]
    if (!fx) return
    fx.forEach(function(f){
      if (f[2] == 'p'){ r.prof = f[3]; r.profType = f[3] == null ? null : 'actual' }
      if (f[2] == 'r'){ r.rev = f[3]; r.revType = f[3] == null ? null : 'actual' }
      r.fixed = f[4]
    })
    r.lb = {rev: db.grade(r, 'rev'), prof: db.grade(r, 'prof'), value: db.grade(r, 'value')}
  })

  // ---- S&P 500 member years of the hand-researched companies (bulk.json leaves their stints out) -------------------
  var memberYears = {}
  Object.keys(extra.members || {}).forEach(function(key){
    var set = memberYears[key] = {}
    extra.members[key].split(',').forEach(function(rg){
      var ab = rg.split('-').map(Number), a = ab[0], b = ab.length > 1 ? ab[1] : ab[0]
      for (var y = a; y <= b; y++) set[y] = 1
    })
  })
  var floors = {}
  Object.keys(extra.floors || {}).forEach(function(k){ extra.floors[k].forEach(function(y){ floors[k + ' ' + y] = 1 }) })
  var all = db.rows.concat(db.events)
  all.forEach(function(r){
    r.sp = r.scope == 'bulk' ? r.member : !!(memberYears[r.key] && memberYears[r.key][r.year])
    r.empFloor = !!floors[r.key + ' ' + r.year] && r.kind == 'fy'
  })

  // ---- what kind of company, and which rows aren't comparable --------------------------------------------------------
  // fund gains: the "revenue" on file is what the funds made, not what the firm earns
  var FUND = {renaissance: 1, bridgewater: 1, citadel: 1, de_shaw: 1}
  // gross trading sales (shared/load.js GROSS) stay out of the revenue ranking; processors that also trade make
  // something from what they buy, like the ranked meatpackers, soybean crushers and refiners
  var PROCESSOR = {cargill: 1}
  // REITs that book the revenue of hotels and senior housing run by operators, whose staff aren't counted: every
  // per-employee figure is off, not only revenue
  var MANAGED = {host_hotels: [0, 3000, 'hotel staff work for the managers'],
    welltower: [2011, 3000, 'operators employ the senior-housing staff'],
    VTR: [2011, 3000, 'operators employ the senior-housing staff']}
  var ONEOFF = {
    'ambac 2009': {rev: 'mostly a reversal of derivative losses'},
    'fannie_mae 2013': {prof: 'includes a one-off tax benefit'},
    'freddie_mac 2013': {prof: 'includes a one-off tax benefit'},
    'valero 2001': {rev: 'staff include a company bought Dec. 31', prof: 'staff include a company bought Dec. 31',
      value: 'staff include a company bought Dec. 31'}
  }
  // short type tags: data labels, not prose
  var CAT = {ai_lab: 'AI lab', big_tech: 'tech', prop_trading: 'trading firm', semis: 'chips', internet_platform: 'internet',
    hedge_fund: 'hedge fund', asset_manager: 'asset manager', crypto: 'crypto', exchange: 'exchange', broker: 'broker',
    payments: 'payments', gse: 'mortgage agency', insurance: 'insurer', mortgage_reit: 'mortgage REIT', bank: 'bank',
    conglomerate: 'conglomerate', commodity_trader: 'commodity trader', ai_app: 'AI app', ad_tech: 'ad tech',
    internet_infra: 'domain registry', hardware: 'hardware', games: 'games', oil_gas: 'oil and gas', lng: 'LNG exporter',
    refining: 'refiner', midstream: 'pipelines', energy_trading: 'energy trader', royalty: 'royalties', reit: 'REIT',
    holding_company: 'holding company', pharma: 'pharma', distribution: 'drug wholesaler', tobacco: 'tobacco',
    leasing: 'aircraft leasing', aerospace: 'rockets'}
  var TAG = {tether: 'stablecoin', circle: 'stablecoin', renaissancere: 'reinsurer', ambac: 'bond insurer',
    host_hotels: 'hotel REIT', welltower: 'senior-housing REIT', vici: 'casino REIT', prologis: 'warehouse REIT',
    texas_pacific_land: 'land and royalties', royalty_pharma: 'drug royalties', franco_nevada: 'gold royalties',
    wheaton: 'silver royalties', pdl_biopharma: 'drug royalties', aercap: 'aircraft leasing', cheniere: 'LNG exporter',
    berkshire: 'conglomerate', walmart: 'retailer', amazon: 'retailer', mcdonalds: 'restaurants', starbucks: 'coffee',
    foxconn: 'electronics maker', ups: 'parcels', state_grid: 'power grid', accenture: 'consulting',
    compass_group: 'catering', tcs: 'IT services', deutsche_post_dhl: 'parcels', g4s: 'security guards',
    general_motors: 'carmaker', cnpc: 'oil and gas', teleperformance: 'call centers', marriott: 'hotels', ibm: 'tech',
    gamma: 'AI app', spacex: 'rockets', applovin: 'ad tech', nintendo: 'games', yahoo: 'internet', cargill: 'grain and meat',
    'chen:CENTRALSOYA': 'soybean processor', 'chen:IOWABEEFPROCESSORS': 'meatpacker', HES: 'oil refiner',
    GRN: 'reinsurer', 'chen:SUPERIOROILCO': 'oil producer', MBI: 'bond insurer', DOC: 'health-care REIT',
    O: 'REIT', VTR: 'health-care REIT', NUE: 'steel', KO: 'drinks', PLTR: 'software'}
  var SECTOR = {'Energy': 'energy', 'Financials': 'finance', 'Real Estate': 'REIT', 'Information Technology': 'tech',
    'Health Care': 'health care', 'Consumer Discretionary': 'consumer', 'Consumer Staples': 'consumer staples',
    'Industrials': 'industrials', 'Materials': 'materials', 'Utilities': 'utility', 'Communication Services': 'media',
    'Telecommunication Services': 'telecom'}
  function tagOf(r){
    return TAG[r.key] || (r.scope == 'curated' ? CAT[r.category] : null) || SECTOR[r.sector] || ''
  }

  function amount(r, metric){
    if (metric == 'rev') return r.rev
    if (metric == 'prof') return r.prof
    return r.valueType == 'market_cap' || r.valueType == 'valuation' || r.valueType == 'equity_proxy' ? r.value : null
  }
  function isEstimate(r, metric){
    var t = metric == 'rev' ? r.revType : metric == 'prof' ? r.profType : null
    return t == 'estimate'
  }

  // why a row can't be ranked in this metric at this staff cutoff (null when it can be)
  function whyNot(r, metric, minStaff){
    minStaff = minStaff || STAFF[0]
    if (metric == 'value' && r.valueType == 'equity_proxy') return 'book'
    if (r.kind != 'fy'){
      if (r.kind == 'ttm') return 'ttm'
      if (metric == 'rev') return r.revType == 'run_rate' ? 'runrate' : 'event'
      if (metric == 'value') return r.valueType == 'market_cap' ? 'listing' : 'round'
      return 'event'
    }
    if (FUND[r.key] && metric != 'value') return 'fund'
    if (metric == 'rev' && r.gross && !PROCESSOR[r.key]) return 'gross'
    var mg = MANAGED[r.key]
    if (mg && r.year >= mg[0] && r.year <= mg[1]) return 'managed'
    var oo = ONEOFF[r.key + ' ' + r.year]
    if (oo && oo[metric]) return 'oneoff'
    if (metric == 'value' && r.valueType == 'valuation') return 'round'
    if (metric == 'rev' && r.revType == 'run_rate') return 'runrate'
    if (!(r.emp >= minStaff)) return 'small'
    if (!r.lb[metric]){
      if (r.scope == 'bulk' && !r.confirmedEmp) return 'unconfirmed'
      if (r.scope == 'curated' && !r.member) return 'nonmember'
      if (amount(r, metric) == null) return 'missing'
      return 'excluded'
    }
    return null
  }
  // one short line for the readout and the card
  function caveat(r, metric, why, minStaff){
    if (why == 'fund') return 'fund gains, not the firm’s revenue'
    if (why == 'gross') return r.gross || 'gross trading sales'
    if (why == 'managed') return MANAGED[r.key][2]
    if (why == 'oneoff') return ONEOFF[r.key + ' ' + r.year][metric]
    if (why == 'round') return 'private valuation'
    if (why == 'listing') return 'market value at listing'
    if (why == 'runrate') return 'annual run rate'
    if (why == 'ttm') return '12 months'
    if (why == 'event') return 'not a fiscal year'
    if (why == 'small') return 'under ' + d3.format(',')(minStaff || STAFF[0]) + ' staff'
    if (why == 'book') return 'book equity, not market value'
    if (why == 'unconfirmed') return 'headcount not confirmed by a second source'
    if (why == 'nonmember') return 'not in the S&P 500 that year'
    if (why == 'excluded') return 'staff count covers only the parent company'
    return null
  }

  // Fortune's pre-1985 lists carry headcounts only in snapshot years; the other years hold an alphabetical fragment
  // (mostly companies starting with R). Those fragments are dropped so every company draws the same way.
  var snapN = {}
  db.rows.forEach(function(r){ if (r.scope == 'bulk' && r.member && r.emp > 0 && r.rev != null) snapN[r.year] = (snapN[r.year] || 0) + 1 })
  function fragment(r){ return r.scope == 'bulk' && r.year < 1985 && !((snapN[r.year] || 0) >= MIN_BAND) }

  // ---- the S&P 500 band: every member with a headcount, any sign; the same at every staff cutoff -------------------
  var bandCache = {}
  function bandOf(metric){
    if (bandCache[metric]) return bandCache[metric]
    var byYear = {}
    db.rows.forEach(function(r){
      if (!r.sp || r.kind != 'fy' || r.year > Y_LAST || fragment(r)) return
      var v = amount(r, metric)
      if (v == null || !(r.emp > 0)) return
      if (metric == 'value' && r.valueType != 'market_cap') return
      ;(byYear[r.year] = byYear[r.year] || []).push(db.real(v / r.emp, r.year))
    })
    var band = {}, bandYears = []
    Object.keys(byYear).map(Number).sort(d3.ascending).forEach(function(y){
      var vals = byYear[y]
      if (y < START[metric] || vals.length < MIN_BAND) return
      vals.sort(d3.ascending)
      var q = function(p){ return d3.quantile(vals, p) }
      band[y] = {year: y, n: vals.length, p10: q(.1), p25: q(.25), p50: q(.5), p75: q(.75), p90: q(.9)}
      bandYears.push(y)
    })
    return bandCache[metric] = {band: band, bandYears: bandYears}
  }

  var cache = {}
  function mode(metric, minStaff){
    minStaff = minStaff || STAFF[0]
    var ck = metric + ' ' + minStaff
    if (cache[ck]) return cache[ck]
    var B = bandOf(metric), band = B.band

    // ---- points --------------------------------------------------------------------------------------------------
    var series = {}, seriesList = []
    var ranked = [], firstYear = 1e9
    function addPoint(r){
      if (r.scope == 'bulk' && !r.member) return
      if (fragment(r)) return
      if (r.kind != 'fy' && r.carried && metric != 'value') return     // repeats a fiscal year's flows
      var v = amount(r, metric)
      if (v == null || !(r.emp > 0)) return
      var why = whyNot(r, metric, minStaff)
      var pe = db.real(v / r.emp, r.year)
      var p = {row: r, id: r.id, year: r.year, x: r.kind == 'fy' ? r.year + .5 : r.t, pe: pe, why: why,
        est: isEstimate(r, metric), floor: r.empFloor, key: r.kind == 'fy' ? 'y' + r.year : 'e' + r.date,
        total: db.real(v, r.year)}
      // a point the field draws: ranked, or ranked but for a headcount no second source confirms
      p.field = r.kind == 'fy' && (!why || why == 'unconfirmed')
      var sid = r.id + (r.kind == 'fy' ? '' : '|ev')
      var s = series[sid]
      if (!s){
        s = series[sid] = {sid: sid, id: r.id, ev: r.kind != 'fy', pts: [], row: r}
        seriesList.push(s)
      }
      s.pts.push(p)
      if (r.year < firstYear) firstYear = r.year
      if (!why && r.kind == 'fy' && r.year <= Y_LAST && pe > 0) ranked.push(p)
    }
    db.rows.forEach(addPoint)
    db.events.forEach(addPoint)
    seriesList.forEach(function(s){
      s.pts.sort(function(a, b){ return a.x - b.x })
      s.max = d3.max(s.pts, function(p){ return p.pe })
    })

    // ---- ranks ---------------------------------------------------------------------------------------------------
    var rankByYear = {}, top = {}, spRanked = {}
    ranked.forEach(function(d){
      ;(rankByYear[d.year] = rankByYear[d.year] || []).push(d)
      if (d.row.sp) spRanked[d.year] = (spRanked[d.year] || 0) + 1
    })
    Object.keys(rankByYear).forEach(function(y){
      var list = rankByYear[y].sort(function(a, b){ return b.pe - a.pe })
      var b = band[y]
      list.forEach(function(d, i){ d.rank = i + 1; d.n = list.length; d.mult = b && b.p50 > 0 ? d.pe/b.p50 : null })
      top[y] = list.slice(0, 20)
    })
    // every drawn point gets a multiple of its year's median, ranked or not
    seriesList.forEach(function(s){
      s.pts.forEach(function(p){
        var b = band[p.year]
        if (p.mult == null) p.mult = b && b.p50 > 0 && p.pe > 0 ? p.pe/b.p50 : null
      })
    })

    // ---- the record: running maximum of filed figures, a new holder only past a 5% margin ---------------------------
    // estimates and headcount floors rank, but only challenge: kept when they beat the standing record
    var record = [], newRecords = [], challengers = [], best = null
    for (var y = START[metric]; y <= Y_LAST; y++){
      var list = rankByYear[y] || []
      var filed = list.filter(function(d){ return !d.est && !d.floor })[0]
      if (filed && (!best || filed.pe > best.pe*TIE)){
        newRecords.push({year: y, pe: filed.pe, d: filed, id: filed.id, prev: best && best.d, mult: filed.mult, row: filed.row})
        best = {pe: filed.pe, d: filed}
      }
      if (best){
        record.push({year: y, pe: best.pe, d: best.d, n: list.length, sp: spRanked[y] || 0})
        list.forEach(function(d){
          if ((d.est || d.floor) && d.pe > best.pe*TIE) challengers.push({year: y, pe: d.pe, d: d, id: d.id, standing: best.pe})
        })
      }
    }
    newRecords.forEach(function(d, i){
      d.first = i == 0
      d.last = i == newRecords.length - 1
      d.repeat = i > 0 && newRecords[i - 1].id == d.id
      d.until = i < newRecords.length - 1 ? newRecords[i + 1].year : Y_LAST + 1
    })
    var holders = {}
    newRecords.forEach(function(d){ if (holders[d.id] == null) holders[d.id] = d.year })

    // ---- points that can't rank, per year: one per company (its fiscal year, else its latest event that year) ------
    var notRanked = {}
    seriesList.forEach(function(s){
      var byY = {}
      s.pts.forEach(function(p){
        if (!p.why || p.why == 'unconfirmed' || !(p.pe > 0) || p.year > Y_LAST) return
        var o = byY[p.year]
        if (!o || (o.row.kind != 'fy' && (p.row.kind == 'fy' || p.x > o.x))) byY[p.year] = p
      })
      Object.keys(byY).forEach(function(y){ (notRanked[y] = notRanked[y] || []).push(byY[y]) })
    })
    Object.keys(notRanked).forEach(function(y){
      var rankedIds = {}
      ;(rankByYear[y] || []).forEach(function(d){ rankedIds[d.id] = 1 })
      // one per company: a fiscal year beats an event; a company whose fiscal year ranks is left out
      var pick = {}
      notRanked[y].forEach(function(p){
        if (rankedIds[p.id]) return
        var o = pick[p.id]
        if (!o || (o.row.kind != 'fy' && (p.row.kind == 'fy' || p.x > o.x))) pick[p.id] = p
      })
      notRanked[y] = Object.keys(pick).map(function(id){ return pick[id] }).sort(function(a, b){ return b.pe - a.pe })
    })

    // the y scale has to reach the highest point the field draws, challengers included
    var hi = d3.max(ranked, function(d){ return d.pe }) || 1e6
    var out = {
      metric: metric, minStaff: minStaff, start: START[metric], yLast: Y_LAST, firstYear: Math.max(firstYear, 1955),
      band: band, bandYears: B.bandYears, series: seriesList, seriesById: series, ranked: ranked, top: top,
      rankByYear: rankByYear, spRanked: spRanked, record: record, newRecords: newRecords, challengers: challengers,
      holders: holders, notRanked: notRanked, fieldMax: hi
    }
    cache[ck] = out
    return out
  }

  // the line of one company in one metric: its fiscal years and its events
  function seriesOf(mm, id){
    return [mm.seriesById[id], mm.seriesById[id + '|ev']].filter(Boolean)
  }
  function pointAt(mm, id, year){
    var s = mm.seriesById[id]
    if (!s) return null
    for (var i = 0; i < s.pts.length; i++) if (s.pts[i].year == year) return s.pts[i]
    return null
  }

  return {mode: mode, amount: amount, whyNot: whyNot, caveat: caveat, tagOf: tagOf, isEstimate: isEstimate,
    seriesOf: seriesOf, pointAt: pointAt, START: START, Y_LAST: Y_LAST, STAFF: STAFF, FULL: FULL}
}

function boot(){
  var V = '20261204c'
  Promise.all([
    hv.load(),
    fetch('v2data.json?v=' + V).then(function(r){ return r.json() })
  ]).then(function(d){
    window.db = d[0]
    window.model = recordModel(d[0], d[1])
    drawRecord(window.db, window.model)
  }).catch(function(e){
    console.error(e)
    d3.select('.chart').text('could not load the data')
  })
}

if (window.d3 && d3.select && window.document && document.querySelector) boot()
