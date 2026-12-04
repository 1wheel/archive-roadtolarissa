// v4: revenue, profit and market value per employee, one dot per company per year, every company's path behind it.
// init.js reads data.json (baked by prep.js from the shared data) into companies and company-year rows with
// per-employee values in 2025 dollars, the ranking rules, a short caveat per row, and the S&P 500 aggregate.
(function(){
  // one-off years (the same list as shared/load.js): drawn, not ranked
  var ONEOFF = {'c:ambac 2009': 'rev', 'c:fannie_mae 2013': 'prof', 'c:freddie_mac 2013': 'prof', 'c:valero 2001': 'all'}
  // what keeps a row out of the ranking, as a short data label
  function qualifier(r, view){
    if (r.oneoff && (r.oneoff == 'all' || r.oneoff == view)) return 'one-off year'
    if (r.opStaff) return 'staff at operators'
    if (r.fund) return r.co.id == 'c:industrivarden' ? 'gains on stakes' : 'fund gains'
    if (view == 'rev' && r.gross) return 'gross sales'
    if (view == 'rev' && r.revRun) return 'run rate'
    if (view == 'value' && r.valBook) return 'book value'
    return null
  }

  function build(d){
    var F = d.meta.flags, C = d.companies, R = d.rows, YEARS = d.meta.years
    var cos = C.id.map(function(id, i){
      return {i: i, id: id, name: C.name[i], aka: C.aka[i], short: C.short[i], kind: C.kind[i], cat: C.cat[i],
              sector: C.sector[i], country: C.country[i], gross: C.gross[i] >= 0 ? d.grossBasis[C.gross[i]] : null, rows: []}
    })
    var byId = {}
    cos.forEach(function(c){ byId[c.id] = c })
    var noteOf = {}, nameOf = {}
    R.nt.forEach(function(p){ noteOf[p[0]] = d.notes[p[1]] })
    R.nm.forEach(function(p){ nameOf[p[0]] = d.names[p[1]] })
    var rows = [], byYear = {}
    for (var i = 0; i < R.c.length; i++){
      var c = cos[R.c[i]], y = R.y[i], f = R.f[i], k = d.cpi[y] || 1
      var emp = R.e[i], rev = R.r[i], prof = R.p[i], val = R.v[i], nm = nameOf[i]
      var r = {
        co: c, id: c.id, year: y, emp: emp,
        // totals in 2025 dollars, like the per-employee figures
        rev: rev == null ? null : rev * k, prof: prof == null ? null : prof * k, val: val == null ? null : val * k,
        name: nm ? nm[0] : c.name, short: nm ? nm[1] : c.short, former: !!nm,
        mem: !!(f & F.mem), base: !!(f & F.base), hand: !!(f & F.hand), synth: !!(f & F.synth),
        revEst: !!(f & F.revEst), revRun: !!(f & F.revRun), profEst: !!(f & F.profEst),
        valRound: !!(f & F.valRound), valBook: !!(f & F.valBook), gross: !!(f & F.gross), fund: !!(f & F.fund),
        opStaff: !!(f & F.opStaff),
        specific: noteOf[i] || null,
        src: R.s[i] ? R.s[i].split('.').map(function(j){ return d.pubs[+j] }) : []
      }
      r.rpe = r.rev > 0 && emp > 0 ? r.rev / emp : null
      r.ppe = r.prof != null && emp > 0 ? r.prof / emp : null
      r.vpe = r.val > 0 && emp > 0 ? r.val / emp : null
      r.margin = r.rev > 0 && r.prof != null ? r.prof / r.rev : null
      r.oneoff = ONEOFF[c.id + ' ' + y] || null
      // ranking rules: 100+ staff, a ranking-grade headcount, and a figure that means the same thing for everyone
      var big = r.base && emp >= 100, oo = r.oneoff
      r.okRev = big && r.rpe != null && !r.revRun && !r.gross && !r.fund && !r.opStaff && oo != 'rev' && oo != 'all'
      r.okProf = big && r.ppe != null && !r.fund && !r.opStaff && oo != 'prof' && oo != 'all'
      r.okVal = big && r.vpe != null && !r.valBook && !r.opStaff && oo != 'all'
      r.qual = {rev: qualifier(r, 'rev'), prof: qualifier(r, 'prof'), value: qualifier(r, 'value')}
      c.rows.push(r)
      rows.push(r)
      ;(byYear[y] = byYear[y] || []).push(r)
    }
    cos.forEach(function(c){
      c.byYear = {}
      c.rows.forEach(function(r){ c.byYear[r.year] = r; if (r.former) c.formerName = r.name })
      c.y0 = c.rows.length ? c.rows[0].year : null
      c.y1 = c.rows.length ? c.rows[c.rows.length - 1].year : null
    })

    // S&P 500 overall, per employee: that year's members' revenue (profit, value) over their staff, with the number of
    // members each sum covers
    var agg = {}
    YEARS.forEach(function(y){
      var s = {re: 0, rv: 0, rn: 0, pe: 0, pv: 0, pn: 0, ve: 0, vv: 0, vn: 0, n: 0}
      ;(byYear[y] || []).forEach(function(r){
        if (!r.mem || !(r.emp > 0)) return
        s.n++
        if (r.rev > 0){ s.re += r.emp; s.rv += r.rev; s.rn++ }
        if (r.prof != null){ s.pe += r.emp; s.pv += r.prof; s.pn++ }
        if (r.val > 0 && !r.valBook && !r.valRound){ s.ve += r.emp; s.vv += r.val; s.vn++ }
      })
      agg[y] = {rev: s.re ? s.rv / s.re : null, prof: s.pe ? s.pv / s.pe : null, value: s.ve ? s.vv / s.ve : null,
                n: s.n, nrev: s.rn, nprof: s.pn, nvalue: s.vn}
    })
    return {years: YEARS, cos: cos, byId: byId, rows: rows, byYear: byYear, agg: agg, cpi: d.cpi, meta: d.meta}
  }

  fetch('data.json?v=20261204d').then(function(r){
    if (!r.ok) throw new Error('data.json ' + r.status)
    return r.json()
  }).then(function(d){
    var model = build(d)
    window.hv4 = {model: model}
    drawV4(model)
  }).catch(function(e){
    console.error(e)
    d3.select('.chart-wrap').append('p').text('Could not load the data.')
  })
})()
