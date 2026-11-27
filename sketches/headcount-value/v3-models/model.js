// v3 data model: one dot per company per slider year for revenue, profit or value per employee, each in a business
// row. Medians use S&P 500 members only (grade rows: 100+ staff, confirmed headcount, net revenue), and only those
// at or above the staff floor the reader picks.
var METRICS = ['rev', 'prof', 'value']
var MIN_MEMBERS = 80     // a year is on the slider when at least this many S&P members have a dot
var MIN_MEDIAN = 5       // a row gets a median and middle-half bar from this many ranked members

var ROWDEFS = [
  {id: 'oil', name: 'Oil & gas'},
  {id: 'land', name: 'Landlords & royalties'},
  {id: 'util', name: 'Utilities'},
  {id: 'fin', name: 'Finance'},
  {id: 'staples', name: 'Consumer staples'},
  {id: 'mat', name: 'Materials'},
  {id: 'tech', name: 'Tech & platforms'},
  {id: 'media', name: 'Media & telecom'},
  {id: 'health', name: 'Health care'},
  {id: 'ind', name: 'Industrials'},
  {id: 'disc', name: 'Consumer discretionary'},
  {id: 'itsvc', name: 'IT & outsourcing'},
  {id: 'trading', name: 'Trading firms & funds', pick: true},
  {id: 'ai', name: 'AI labs & apps', pick: true},
  {id: 'crypto', name: 'Crypto', pick: true},
  {id: 'traders', name: 'Commodity traders', pick: true},
]
var ROWNAME = {}
ROWDEFS.forEach(function(d){ ROWNAME[d.id] = d.name })

var CAT2BM = {
  commodity_trader: 'traders', energy_trading: 'traders', midstream: 'traders',
  crypto: 'crypto', prop_trading: 'trading', hedge_fund: 'trading', ai_lab: 'ai', ai_app: 'ai',
  royalty: 'land', reit: 'land', mortgage_reit: 'land', leasing: 'land',
  oil_gas: 'oil', lng: 'oil', refining: 'oil',
  asset_manager: 'fin', exchange: 'fin', broker: 'fin', payments: 'fin', gse: 'fin', insurance: 'fin', bank: 'fin',
  conglomerate: 'fin', holding_company: 'fin',
  big_tech: 'tech', semis: 'tech', internet_platform: 'tech', games: 'tech', ad_tech: 'tech', internet_infra: 'tech',
  hardware: 'tech', pharma: 'health', distribution: 'health', tobacco: 'staples', aerospace: 'ind',
}
// the labour-heavy 'anchor' companies, by what they do
var KEY2BM = {
  walmart: 'staples', amazon: 'disc', mcdonalds: 'disc', starbucks: 'disc', marriott: 'disc', compass_group: 'disc',
  general_motors: 'disc', ups: 'ind', deutsche_post_dhl: 'ind', g4s: 'ind', state_grid: 'util', cnpc: 'oil',
  foxconn: 'tech', accenture: 'itsvc', tcs: 'itsvc', teleperformance: 'itsvc',
  ibm: [[0, 'tech'], [1999, 'itsvc']],
}
var SEC2BM = {
  'Real Estate': 'land', 'Energy': 'oil', 'Financials': 'fin', 'Information Technology': 'tech',
  'Communication Services': 'media', 'Health Care': 'health', 'Consumer Staples': 'staples',
  'Consumer Discretionary': 'disc', 'Industrials': 'ind', 'Materials': 'mat', 'Utilities': 'util',
}
var SHORT = {
  google: 'Alphabet', meta: 'Meta', hudson_river_trading: 'HRT', sig: 'SIG', citadel: 'Citadel', de_shaw: 'D. E. Shaw',
  bridgewater: 'Bridgewater', renaissance: 'Renaissance', xtx_markets: 'XTX', vitol: 'Vitol', trafigura: 'Trafigura',
  gunvor: 'Gunvor', mercuria: 'Mercuria', stonex: 'StoneX', gold_com: 'Gold.com', world_kinect: 'World Kinect',
  xai: 'xAI', anysphere: 'Cursor', ssi: 'SSI', onlyfans: 'OnlyFans', host_hotels: 'Host Hotels', welltower: 'Welltower',
  wheaton: 'Wheaton', plains_all_american: 'Plains', industrivarden: 'Industrivärden', circle: 'Circle', altria: 'Altria',
  cencora: 'Cencora', broadcom: 'Broadcom', valve: 'Valve', mojang: 'Mojang', snap: 'Snap', pdd: 'PDD', foxconn: 'Foxconn',
  state_grid: 'State Grid', deutsche_post_dhl: 'DHL', tcs: 'TCS', cnpc: 'CNPC', equinor: 'Equinor', getco: 'GETCO',
  imc: 'IMC', drw: 'DRW', flow_traders: 'Flow Traders', virtu: 'Virtu', tci_fund_management: 'TCI', ltcm: 'LTCM',
  ambac: 'Ambac', agnc: 'AGNC', apollo: 'Apollo', carlyle: 'Carlyle', interactive_brokers: 'Interactive Brokers',
  thinking_machines: 'Thinking Machines', perplexity: 'Perplexity', mistral: 'Mistral', regeneron: 'Regeneron',
  vertex: 'Vertex', gilead: 'Gilead', valero: 'Valero', eog: 'EOG', marathon_petroleum: 'Marathon Petroleum',
  cheniere: 'Cheniere', pioneer: 'Pioneer', continental_resources: 'Continental Resources', diamondback: 'Diamondback',
  saudi_aramco: 'Saudi Aramco', philip_morris_international: 'Philip Morris Intl', vici: 'VICI', king: 'King',
  ubiquiti: 'Ubiquiti', general_motors: 'GM', compass_group: 'Compass', berkshire: 'Berkshire',
  goldman_sachs: 'Goldman Sachs', arm: 'Arm', sk_hynix: 'SK Hynix', g4s: 'G4S', teleperformance: 'Teleperformance',
  janestreet: 'Jane Street', citadel_securities: 'Citadel Securities', jump_trading: 'Jump', optiver: 'Optiver',
  exxonmobil: 'ExxonMobil', conocophillips: 'ConocoPhillips', royalty_pharma: 'Royalty Pharma', rajesh_exports: 'Rajesh Exports',
  texas_pacific_land: 'Texas Pacific Land', franco_nevada: 'Franco-Nevada', cme_group: 'CME', fannie_mae: 'Fannie Mae',
  freddie_mac: 'Freddie Mac', renaissancere: 'RenaissanceRe', mckesson: 'McKesson', eli_lilly: 'Eli Lilly',
  novo_nordisk: 'Novo Nordisk', phillips66: 'Phillips 66', blackrock: 'BlackRock', blackstone: 'Blackstone',
  midjourney: 'Midjourney', surge_ai: 'Surge AI', lovable: 'Lovable', gamma: 'Gamma', openai: 'OpenAI',
  anthropic: 'Anthropic', nvidia: 'Nvidia', walmart: 'Walmart', amazon: 'Amazon', apple: 'Apple', ibm: 'IBM',
  microsoft: 'Microsoft', netflix: 'Netflix', tether: 'Tether', coinbase: 'Coinbase', robinhood: 'Robinhood',
  bullish: 'Bullish', binance: 'Binance', hyperliquid: 'Hyperliquid', ftx: 'FTX', mastercard: 'Mastercard', visa: 'Visa',
  ups: 'UPS', mcdonalds: "McDonald's", starbucks: 'Starbucks', marriott: 'Marriott', accenture: 'Accenture',
  enron: 'Enron', dynegy: 'Dynegy', uniper: 'Uniper', cargill: 'Cargill', glencore: 'Glencore', kkr: 'KKR', tsmc: 'TSMC',
  asml: 'ASML', applovin: 'AppLovin', verisign: 'VeriSign', yahoo: 'Yahoo', nintendo: 'Nintendo', craigslist: 'Craigslist',
  telegram: 'Telegram', whatsapp: 'WhatsApp', instagram: 'Instagram', plenty_of_fish: 'Plenty of Fish',
  youtube: 'YouTube', supercell: 'Supercell', epic_games: 'Epic Games', moderna: 'Moderna', biontech: 'BioNTech',
  aercap: 'AerCap', spacex: 'SpaceX', prologis: 'Prologis', pdl_biopharma: 'PDL BioPharma',
}
// hedge funds whose 'revenue' and 'profit' are the funds' trading gains for clients, not the firm's own accounts
var FUND_GAINS = {renaissance: 1, bridgewater: 1, citadel: 1, de_shaw: 1, ltcm: 1}
// profits that are mostly something other than operating results, tagged in the chart (the tooltip has the note)
var PROFIT_TAG = {
  anthropic: [2023, 2025, 'mostly non-cash'], tether: [2023, 2025, 'incl. gold, bitcoin gains'],
  industrivarden: [1990, 2030, 'mostly gains on stakes'], berkshire: [2018, 2030, 'incl. stock gains'],
}
// companies that stopped existing (no carrying their last year forward)
var ENDED = /defunct|bankrupt|collapse|merged|acquired|liquidat|wound down|ceased|closed|dissolved|absorbed|taken private/i

function cleanName(s){
  s = s.replace(/\s*\((The|Class [A-C]|Series [A-C]|[^)]*ADR[^)]*)\)\s*/g, ' ').trim()
  s = s.replace(/\s*\((formerly|now|later) [^)]*\)/g, '').replace(/\s*\([^)]*\)\s*$/, '').trim()
  for (var i = 0; i < 3; i++){
    s = s.replace(/,?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.?|Companies|plc|PLC|Ltd\.?|Limited|Holdings?|Group|N\.V\.|S\.A\.|L\.P\.|AG|SE|& Co\.?)$/, '')
  }
  return s.replace(/\s*&$/, '').replace(/^The /, '')
}

function makeModel(db, extra){
  var LAST = 2025
  var real = function(v, year){ return v == null ? v : year >= LAST ? v : db.real(v, year) }

  // ---- fixes and membership ---------------------------------------------------------------------------------------
  var colOf = {p: 'prof', r: 'rev', e: 'emp', v: 'value'}
  db.rows.forEach(function(r){
    if (r.scope != 'bulk') return
    extra.fix.forEach(function(f){
      if (r.key != f[0] || r.year < f[1] || r.year > f[2]) return
      var c = colOf[f[3]]
      // only while the value is still the broken one (the bulk sources may be fixed upstream)
      if (r[c] == null || Math.abs(r[c]) >= 1e6) return
      r[c] = f[4] == 'x1e6' ? r[c]*1e6 : null
    })
    // a profit under $1M on $1B+ revenue is a unit or tag error in the bulk sources
    if (r.prof != null && r.rev > 1e9 && Math.abs(r.prof) < 1e6) r.prof = null
  })
  function memberOf(key, year){
    var rs = extra.members[key]
    if (!rs) return false
    for (var i = 0; i < rs.length; i++) if (year >= rs[i][0] && year <= rs[i][1]) return true
    return false
  }
  db.rows.concat(db.events).forEach(function(r){
    if (r.scope == 'curated') r.member = memberOf(r.key, r.year)
    r.lb = {rev: db.grade(r, 'rev') && !r.gross, prof: db.grade(r, 'prof'), value: db.grade(r, 'value')}
  })
  var companyOf = {}
  db.companies.forEach(function(c){ companyOf[c.key] = c })

  // ---- rows and names ---------------------------------------------------------------------------------------------
  function seqAt(seq, year){
    var v = seq[0][1]
    for (var i = 1; i < seq.length; i++) if (year >= seq[i][0]) v = seq[i][1]
    return v
  }
  function bmOf(r, year){
    if (r.scope == 'curated'){
      var k = KEY2BM[r.key]
      if (k) return typeof k == 'string' ? k : seqAt(k, year)
      if (CAT2BM[r.category]) return CAT2BM[r.category]
      return SEC2BM[r.sector] || 'ind'
    }
    var seq = extra.bm[r.key]
    if (seq) return seqAt(seq, year)
    return SEC2BM[r.sector] || 'ind'
  }
  function nameOf(r, year){
    var h = extra.hist[r.key]
    if (h) return seqAt(h, year)
    if (r.scope == 'curated') return SHORT[r.key] || cleanName(r.name)
    return extra.name[r.key] || cleanName(r.name)
  }
  function nowName(r){
    var h = extra.hist[r.key]
    if (h) return h[h.length - 1][1]
    if (r.scope == 'curated') return SHORT[r.key] || cleanName(r.name)
    return extra.name[r.key] || cleanName(r.name)
  }

  // ---- slider years per metric ------------------------------------------------------------------------------------
  var memberCount = {rev: {}, prof: {}, value: {}}
  db.rows.forEach(function(r){
    if (!(r.emp > 0) || !r.member) return
    if (r.rev != null && r.rev > 0) memberCount.rev[r.year] = (memberCount.rev[r.year] || 0) + 1
    if (r.prof != null) memberCount.prof[r.year] = (memberCount.prof[r.year] || 0) + 1
    if (r.value != null) memberCount.value[r.year] = (memberCount.value[r.year] || 0) + 1
  })
  var YEARS = {}
  METRICS.forEach(function(m){
    YEARS[m] = d3.keys(memberCount[m]).map(Number)
      .filter(function(y){ return memberCount[m][y] >= MIN_MEMBERS && y <= LAST }).sort(d3.ascending)
  })

  // ---- events: run-rates and valuations ---------------------------------------------------------------------------
  var evBy = {}
  db.events.forEach(function(e){ (evBy[e.key] = evBy[e.key] || []).push(e) })
  d3.values(evBy).forEach(function(l){ l.sort(function(a, b){ return a.t - b.t }) })

  // ---- dots -------------------------------------------------------------------------------------------------------
  var cache = {}
  function base(r, year, metric){
    var bm = bmOf(r, year)
    return {
      id: r.id, key: r.key, r: r, year: year, bm: bm, pick: !!(ROWDEFS.filter(function(d){ return d.id == bm })[0] || {}).pick,
      name: nameOf(r, year), now: nowName(r), emp: r.emp, member: !!r.member, cur: r.scope == 'curated',
      metric: metric,
    }
  }
  function valueOf(r, metric){
    var raw = metric == 'rev' ? r.rev : metric == 'prof' ? r.prof : r.value
    var type = metric == 'rev' ? r.revType : metric == 'prof' ? r.profType : r.valueType
    return {raw: raw, type: type}
  }

  function dots(year, metric){
    var k = year + metric
    if (cache[k]) return cache[k]
    var out = [], have = {}
    ;(db.byYear[year] || []).forEach(function(r){
      if (!(r.emp > 0)) return
      if (r.scope == 'bulk' && !r.member) return
      var vt = valueOf(r, metric), raw = vt.raw, type = vt.type, emp = r.emp, date = r.date, src = r
      if (raw == null && metric == 'value' && r.scope == 'curated'){
        // private companies: the last valuation in the year
        var ev = (evBy[r.key] || []).filter(function(e){ return e.year == year && e.value != null && e.emp > 0 })
        if (ev.length){ src = ev[ev.length - 1]; raw = src.value; type = src.valueType; emp = src.emp; date = src.date }
      }
      if (raw == null) return
      if (metric != 'prof' && !(raw > 0)) return
      var d = base(r, year, metric)
      d.rid = r.id
      d.kind = 'fy'
      d.emp = emp
      d.total = raw
      d.v = real(raw, year)/emp
      d.type = type
      d.est = type == 'estimate'
      d.rr = type == 'run_rate'
      d.gross = metric == 'rev' && !!r.gross
      d.fund = metric != 'value' && !!FUND_GAINS[r.key]
      // REITs whose operators employ the staff, and one-off years (shared/load.js): hollow and unranked, like fund gains
      var nc = db.why(r, metric)
      if (nc && nc != 'fund'){ d.fund = true; d.ncWhy = db.whyText(nc, r, metric); d.ncShort = nc == 'managed' ? 'operators’ staff' : 'one-off' }
      d.floor = !!r.empFloor
      d.book = metric == 'value' && type == 'equity_proxy'
      d.date = date
      d.grade = !!r.lb[metric] && !d.rr && emp == r.emp
      d.src = src
      var tg = metric == 'prof' && PROFIT_TAG[r.key]
      if (tg && year >= tg[0] && year <= tg[1]) d.tag = tg[2]
      out.push(d)
      have[r.id] = d
    })

    if (metric == 'value'){
      // private companies with a valuation but no fiscal-year row that year
      d3.keys(evBy).forEach(function(key){
        var c = companyOf[key]
        if (!c || have['c:' + key]) return
        var ev = evBy[key].filter(function(e){ return e.year == year && e.value != null && e.emp > 0 })
        if (!ev.length) return
        var e = ev[ev.length - 1]
        var d = base(e, year, metric)
        Object.assign(d, {rid: e.id, kind: 'fy', emp: e.emp, total: e.value, v: real(e.value, year)/e.emp, type: e.valueType,
          est: false, rr: false, gross: false, date: e.date, grade: false, src: e})
        out.push(d)
        have[e.id] = d
      })
    }

    if (year == LAST){
      // hand-researched companies outside the index that have not reported this year yet: their latest year
      db.companies.forEach(function(c){
        var id = 'c:' + c.key
        if (have[id] || ENDED.test(c.status || '')) return
        for (var back = 1; back <= 2; back++){
          var prev = (db.byYear[year - back] || []).filter(function(r){ return r.id == id && r.emp > 0 })[0]
          if (!prev || prev.member) continue
          var vt = valueOf(prev, metric)
          if (vt.raw == null || (metric != 'prof' && !(vt.raw > 0))) continue
          var d = base(prev, year, metric)
          Object.assign(d, {rid: id, kind: 'fy', carried: year - back, emp: prev.emp, total: vt.raw,
            v: real(vt.raw, year - back)/prev.emp, type: vt.type, est: vt.type == 'estimate', rr: vt.type == 'run_rate',
            gross: metric == 'rev' && !!prev.gross, fund: (metric != 'value' && !!FUND_GAINS[prev.key]) || !!db.why(prev, metric),
            ncWhy: db.why(prev, metric) && db.why(prev, metric) != 'fund' ? db.whyText(db.why(prev, metric), prev, metric) : null,
            ncShort: db.why(prev, metric) == 'managed' ? 'operators’ staff' : db.why(prev, metric) == 'oneoff' ? 'one-off' : null,
            book: metric == 'value' && vt.type == 'equity_proxy', date: prev.date,
            grade: false, src: prev, member: false})
          out.push(d)
          have[id] = d
          break
        }
      })
    }
    if (metric == 'rev'){
      // run-rate revenue: in the last year the latest run-rate after the fiscal year, as an arrow from the year's dot;
      // in earlier years a ring for companies with no fiscal-year dot
      d3.keys(evBy).forEach(function(key){
        var fy = have['c:' + key]
        var evs = evBy[key].filter(function(e){
          if (e.revType != 'run_rate' || !(e.rev > 0) || !(e.emp > 0)) return false
          if (year == LAST) return e.year >= LAST && (!fy || e.t > fy.src.t)
          return e.year == year && !fy
        })
        if (!evs.length) return
        var e = evs[evs.length - 1]
        var d = base(e, year, metric)
        Object.assign(d, {rid: 'rr:' + e.id, kind: 'rr', emp: e.emp, total: e.rev, v: real(e.rev, e.year)/e.emp,
          type: 'run_rate', est: false, rr: true, gross: false, date: e.date, grade: false, src: e, from: fy ? fy.rid : null})
        out.push(d)
      })
    }

    cache[k] = out
    return out
  }

  // ---- medians ----------------------------------------------------------------------------------------------------
  function quant(list){
    var vals = list.map(function(d){ return d.v }).sort(d3.ascending)
    if (!vals.length) return null
    var pos = vals[0] > 0
    var q = function(p){ return pos ? Math.pow(10, d3.quantile(vals.map(Math.log10), p)) : d3.quantile(vals, p) }
    return {n: vals.length, med: q(.5), q1: q(.25), q3: q(.75)}
  }
  // staff: the reader's floor (0, 100, 1000, 10000); ranking-grade rows already need 100+ staff
  var statCache = {}
  function stats(year, metric, staff){
    staff = staff || 0
    var k = year + metric + staff
    if (statCache[k]) return statCache[k]
    var by = {}, all = []
    dots(year, metric).forEach(function(d){
      if (!d.grade || d.pick || d.emp < staff) return
      ;(by[d.bm] = by[d.bm] || []).push(d)
      all.push(d)
    })
    var out = {rows: {}, all: quant(all), members: 0, shown: 0, outside: 0}
    ROWDEFS.forEach(function(rd){
      var s = quant(by[rd.id] || [])
      if (s) out.rows[rd.id] = s
    })
    dots(year, metric).forEach(function(d){
      if (d.kind != 'fy' || d.emp < staff) return
      if (d.member && !d.carried) out.members++
      else if (!d.member) out.outside++
    })
    statCache[k] = out
    return out
  }

  // row order: the latest median of S&P members for the metric and staff floor, highest first; hand-picked rows after
  var orderCache = {}
  function order(metric, staff){
    var k = metric + (staff || 0)
    if (orderCache[k]) return orderCache[k]
    var s = stats(LAST, metric, staff)
    var med = function(id){ var r = s.rows[id]; return r && r.n >= MIN_MEDIAN ? r.med : -Infinity }
    return (orderCache[k] = ROWDEFS.filter(function(d){ return !d.pick })
      .sort(function(a, b){ return med(b.id) - med(a.id) })
      .concat(ROWDEFS.filter(function(d){ return d.pick })))
  }

  // which side bins an axis needs, over every year: values under or over its range, gross sales
  var binCache = {}
  function binsNeeded(metric, lo, hi){
    var k = metric + lo + hi
    if (binCache[k]) return binCache[k]
    var o = {under: false, over: false, gross: false, loss: false}
    YEARS[metric].forEach(function(y){
      dots(y, metric).forEach(function(d){
        if (d.gross){ o.gross = true; return }
        if (d.v <= 0) o.loss = true
        else if (d.v < lo) o.under = true
        else if (d.v > hi) o.over = true
      })
    })
    return (binCache[k] = o)
  }

  // the first and last slider year each row has a dot in
  var spanCache = {}
  function rowSpan(metric){
    if (spanCache[metric]) return spanCache[metric]
    var o = {}
    YEARS[metric].forEach(function(y){
      dots(y, metric).forEach(function(d){
        var s = o[d.bm] = o[d.bm] || [y, y]
        if (y < s[0]) s[0] = y
        if (y > s[1]) s[1] = y
      })
    })
    return (spanCache[metric] = o)
  }

  // ---- companies: every name, every year, for find, trails and the tooltip sparkline -----------------------------
  var companies = null
  function index(){
    if (companies) return companies
    companies = {}
    METRICS.forEach(function(m){
      YEARS[m].forEach(function(y){
        dots(y, m).forEach(function(d){
          var c = companies[d.id] = companies[d.id] || {id: d.id, key: d.key, cur: d.cur, names: [], name: d.now,
            series: {rev: [], prof: [], value: []}, frames: {rev: [], prof: [], value: []}, bm: d.bm, last: 0}
          if (c.names.indexOf(d.name) == -1) c.names.push(d.name)
          if (c.frames[m].indexOf(y) == -1) c.frames[m].push(y)
          if (d.kind == 'fy' && !d.carried) c.series[m].push({year: y, v: d.v, member: d.member, bm: d.bm, d: d})
          if (y >= c.last){ c.last = y; c.bm = d.bm }
        })
      })
    })
    d3.values(companies).forEach(function(c){
      if (c.names.indexOf(c.name) == -1) c.names.push(c.name)
      c.lc = c.names.map(function(n){ return n.toLowerCase() })
    })
    return companies
  }

  return {
    years: function(m){ return YEARS[m] }, dots: dots, stats: stats, order: order, index: index, real: real,
    binsNeeded: binsNeeded, rowSpan: rowSpan, LAST: LAST, memberCount: memberCount, db: db, extra: extra,
    notes: extra.notes,
  }
}

if (typeof module != 'undefined') module.exports = {makeModel: makeModel, ROWDEFS: ROWDEFS, ROWNAME: ROWNAME}
