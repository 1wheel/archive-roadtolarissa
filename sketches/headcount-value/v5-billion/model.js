// model.js: reads v5.json (prep.js) into companies, rows and the per-year S&P 500 totals.
//
//   V5Model.load().then(m => ...)
//   m.ents, m.byId[id]           companies: id 'c:<key>' hand-researched, 'b:<key>' S&P 500 group
//   m.row(e, year)               {year, emp, rev, prof, value (nominal USD), member, flags...} or null
//   m.get(e, year, metric)       {n: workers per $1B (2025 dollars), loss, amt, amtReal, row, est} or null
//   m.sp(year, metric)           S&P 500 as one company: {n, emp, amtReal, k, thin, sparse, pre93, loss}
//   m.field(year, metric)        every company with a usable row that year
//   m.slots(metric)              the years the page steps through: years with an S&P total, plus the latest year
//   m.leaders(year, metric)      that year's fewest workers per $1B, leaving out the rows flagged by kind()
//   m.kind(e, metric, year)      'REIT' | 'royalties' | 'holding co.' | 'fund' | 'gross sales' | null
//   m.real(usd, year)            nominal -> 2025 dollars
window.V5Fmt = (function(){
  function comma(v){ return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',') }
  // 3 significant digits, whole numbers with commas: 101,000 · 95,900 · 2,240 · 350 · 30 · 3.8
  function fmt3(n){
    if (!(n > 0)) return '0'
    if (n >= 100) { var p = Math.pow(10, Math.floor(Math.log(n) / Math.LN10) - 2); return comma(Math.round(n / p) * p) }
    if (n >= 9.95) return String(Math.round(n))
    return (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '')
  }
  function money(v){
    if (v == null || isNaN(v)) return ''
    var a = Math.abs(v), s = v < 0 ? '−$' : '$'
    function sig(x){ return String(+x.toPrecision(3)) }
    if (a >= 1e12) return s + sig(a / 1e12) + 'T'
    if (a >= 1e9) return s + sig(a / 1e9) + 'B'
    if (a >= 1e6) return s + sig(a / 1e6) + 'M'
    if (a >= 1e3) return s + sig(a / 1e3) + 'k'
    return s + Math.round(a)
  }
  function staff(n){
    if (n >= 1e6) return String(+(n / 1e6).toPrecision(3)) + 'M'
    return fmt3(n)
  }
  return {comma: comma, fmt3: fmt3, money: money, staff: staff}
})()

window.V5Model = (function(){
  var ALPH ='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_'
  var Y0 = 1955, Y1 = 2026, YFULL = 2025
  var THIN = 90          // an S&P total from fewer reporting members than this is not drawn
  var SPARSE = 400       // an S&P total from fewer members than this is drawn dashed
  var BIT = {member: 1, revRun: 2, revEst: 4, profEst: 8, valPrivate: 16, valBook: 32}
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

  function load(url){
    return fetch(url || 'v5.json').then(function(r){
      if (!r.ok) throw new Error('v5.json ' + r.status)
      return r.json()
    }).then(build)
  }

  function build(raw){
    var cpi = {}
    Object.keys(raw.cpi).forEach(function(y){ cpi[+y] = raw.cpi[y] })
    function real(v, y){ return v == null ? v : v * (cpi[y] || cpi[Math.max(1950, Math.min(2026, y))] || 1) }

    var ents = [], byId = {}
    raw.ents.forEach(function(e){
      e.id = (e.sc == 'c' ? 'c:' : 'b:') + e.k
      e.curated = e.sc == 'c'
      e.sector = e.sec != null ? raw.sectors[e.sec] : null
      e.y1 = e.y0 + e.e.length - 1
      e.events = raw.ev[e.id] || null
      e.cache = {}
      var words = [e.n, e.full || ''].concat((e.fn || []).map(function(d){ return d[1] }), e.al || [])
      e.names = words.filter(Boolean).map(function(s){ return s.toLowerCase() })
      e.tickers = (e.tk || '').toLowerCase().split(' ').filter(Boolean)
      ents.push(e)
      byId[e.id] = e
    })

    function row(e, y){
      var i = y - e.y0
      if (i < 0 || i >= e.e.length) return null
      var f = e.f[i]
      if (f == '.') return null
      var b = ALPH.indexOf(f)
      return {
        e: e, year: y, emp: e.e[i], rev: mil(e.r[i]), prof: mil(e.p[i]), value: mil(e.v[i]),
        member: !!(b & BIT.member), revRun: !!(b & BIT.revRun), revEst: !!(b & BIT.revEst), profEst: !!(b & BIT.profEst),
        valPrivate: !!(b & BIT.valPrivate), valBook: !!(b & BIT.valBook), fe: e.fe ? e.fe[y] || null : null
      }
    }
    function mil(v){ return v == null ? null : v * 1e6 }

    // a private company's value that year: its last funding round or market cap in the calendar year
    function eventValue(e, y){
      if (!e.events) return null
      var best = null
      e.events.forEach(function(d){
        if (d[0] >= y && d[0] < y + 1 && d[5] != null && d[6] != 'e') best = d
      })
      if (!best) return null
      var emp = best[1]
      if (emp == null) { var r = row(e, y); emp = r && r.emp }
      if (!(emp > 0)) return null
      var mo = Math.floor((best[0] - y) * 12) + 1
      return {e: e, year: y, emp: emp, rev: null, prof: null, value: best[5] * 1e6, valPrivate: best[6] == 'v',
              member: false, event: true, eventMonth: Math.min(12, Math.max(1, mo))}
    }

    function amount(r, metric){
      if (!r) return null
      if (metric == 'prof') return r.prof
      if (metric == 'rev') return r.revRun ? null : r.rev
      return r.valBook ? null : r.value
    }

    function get(e, y, metric){
      var k = metric + y
      if (k in e.cache) return e.cache[k]
      var r = row(e, y)
      var a = amount(r, metric)
      if (metric == 'value' && (a == null || !(a > 0)) && e.curated) {
        var ev = eventValue(e, y)
        if (ev) { r = ev; a = ev.value }
      }
      var out = null
      if (r && r.emp > 0 && a != null && (metric == 'prof' || a > 0)) {
        var ar = real(a, y)
        out = {e: e, year: y, row: r, amt: a, amtReal: ar, loss: !(a > 0)}
        out.n = out.loss ? Infinity : r.emp / (ar / 1e9)
        out.est = metric == 'prof' ? r.profEst : metric == 'rev' ? r.revEst : false
      }
      return e.cache[k] = out
    }

    var spCache = {}
    function sp(y, metric){
      var k = metric + y
      if (spCache[k]) return spCache[k]
      var emp = 0, sum = 0, n = 0, rev = 0, prof = 0, val = 0, eRev = 0, eProf = 0, eVal = 0
      ents.forEach(function(e){
        var r = row(e, y)
        if (!r || !r.member || !(r.emp > 0)) return
        var a = metric == 'value' ? (r.valBook || r.valPrivate ? null : r.value) : amount(r, metric)
        if (a != null) { emp += r.emp; sum += a; n++ }
        if (r.rev != null && !r.revRun) { rev += r.rev; eRev += r.emp }
        if (r.prof != null) { prof += r.prof; eProf += r.emp }
        if (r.value != null && !r.valBook && !r.valPrivate) { val += r.value; eVal += r.emp }
      })
      var ar = real(sum, y)
      return spCache[k] = {
        isSP: true, year: y, metric: metric, k: n, emp: emp, amt: sum, amtReal: ar, thin: n < THIN, sparse: n < SPARSE,
        pre93: y < 1993, loss: n > 0 && !(sum > 0), n: n >= THIN && sum > 0 ? emp / (ar / 1e9) : null,
        rev: rev, prof: prof, value: val, eRev: eRev, eProf: eProf, eVal: eVal
      }
    }

    var fieldCache = {}
    function field(y, metric){
      var k = metric + y
      if (fieldCache[k]) return fieldCache[k]
      var out = []
      ents.forEach(function(e){
        var d = get(e, y, metric)
        if (d) out.push(d)
      })
      return fieldCache[k] = out
    }

    // Rows whose number says more about how the company is built than about how few people it takes: landlords
    // (REITs), royalty owners, holding companies, funds whose "profit" is estimated fund gains, and, for revenue,
    // traders whose revenue is gross pass-through sales. They stay on the chart; names and suggestions skip them.
    var CAT = {reit: 'REIT', mortgage_reit: 'REIT', royalty: 'royalties', holding_company: 'holding co.', hedge_fund: 'fund'}
    // one-off years (the same list as shared/load.js): a tax benefit or a derivative reversal, not the business
    var ONEOFF = {'ambac 2009': 'rev', 'fannie_mae 2013': 'prof', 'freddie_mac 2013': 'prof', 'valero 2001': 'all'}
    function kind(e, metric, year){
      var oo = ONEOFF[e.k + ' ' + year]
      if (oo && (oo == 'all' || oo == metric)) return 'one-off'
      if (metric == 'rev' && e.gr) return 'gross sales'
      if (e.curated) return CAT[e.cat] || null
      if (/\b(Realty|REIT)\b|Propert(y|ies) Trust/.test(e.n + ' ' + (e.full || ''))) return 'REIT'
      if (e.sector == 'Real Estate' && !/^(CBRE|CoStar)/.test(e.n) && !(e.k == 'WY' || /^Weyerhaeuser/.test(e.n)) ) return 'REIT'
      if (/^Weyerhaeuser/.test(e.n) && year >= 2010) return 'REIT'
      return null
    }

    var leadCache = {}
    function leaders(y, metric){
      var k = metric + y
      if (leadCache[k]) return leadCache[k]
      var s = sp(y, metric)
      if (s.thin) return leadCache[k] = []
      return leadCache[k] = field(y, metric).filter(function(d){
        return !d.loss && d.row.emp >= 10 && !kind(d.e, metric, y)
      }).sort(function(a, b){ return a.n - b.n })
    }

    // rank among that year's S&P 500 members, fewest workers per $1B first
    function rank(d, metric){
      var list = field(d.year, metric).filter(function(x){ return x.row.member && x.e !== d.e })
      var below = list.filter(function(x){ return d.loss ? !x.loss : x.n < d.n }).length
      return {rank: below + 1, of: list.length + 1, member: !!d.row.member}
    }

    // the year to show for a company: this year, else last year (a fiscal year not yet reported)
    function near(e, y, metric){
      return get(e, y, metric) || get(e, y - 1, metric)
    }
    function years(e, metric){
      var out = []
      for (var y = Math.max(Y0, e.y0); y <= Math.min(Y1, e.y1 + 1); y++) if (get(e, y, metric)) out.push(y)
      return out
    }
    function nameAt(e, y){
      if (e.fn) for (var i = 0; i < e.fn.length; i++) if (y <= e.fn[i][0]) return e.fn[i][1]
      return e.n
    }
    // 'fiscal year to Jun 2025' for a row whose fiscal year does not end in December
    function fiscal(r){
      if (!r || !r.fe) return ''
      var p = r.fe.split('-')
      return 'fiscal year to ' + MONTHS[+p[1] - 1] + ' ' + p[0]
    }

    // the years the page steps through: every year with an S&P total (before 1993, the years Fortune's
    // industrials list covers enough members), plus the latest year, which is still being reported
    var slotCache = {}
    function slots(metric){
      if (slotCache[metric]) return slotCache[metric]
      var out = []
      for (var y = Y0; y <= Y1; y++) {
        if (!sp(y, metric).thin || (y == Y1 && field(y, metric).length >= 10)) out.push(y)
      }
      return slotCache[metric] = out
    }

    return {ents: ents, byId: byId, row: row, get: get, near: near, sp: sp, field: field, rank: rank, years: years,
            nameAt: nameAt, fiscal: fiscal, real: real, cpi: cpi, kind: kind, leaders: leaders, slots: slots,
            Y0: Y0, Y1: Y1, YFULL: YFULL, THIN: THIN, SPARSE: SPARSE, meta: raw.meta}
  }

  return {load: load, Y0: Y0, Y1: Y1}
})()
