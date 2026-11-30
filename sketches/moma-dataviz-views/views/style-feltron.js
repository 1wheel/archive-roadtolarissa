// style-feltron: Nicholas Felton annual-report homage. One dense page of big numbers,
// tiny bar strips and ranked lists over MoMA's data-vis shows, two inks.
window.views = window.views || {}
window.views['style-feltron'] = function(sel, data){
  var S = data.shows, W = data.works, A = data.artists
  var FD = '5926', Y0 = 1929, Y1 = 2026
  var showById = {}
  S.forEach(s => showById[s.id] = s)
  var fdShow = showById[FD]
  var state = {scope: 'dv'}
  var SCOPES = [
    {key: 'dv', label: 'Data-vis shows', f: s => s.is_dataviz},
    {key: 'core', label: 'Core only', f: s => s.fit == 'core'},
    {key: 'all', label: 'All 161', f: s => true}
  ]
  var ROLES = [
    {key: 'designer', label: 'Designer', op: 1},
    {key: 'artist', label: 'Artist', op: .35},
    {key: 'studio', label: 'Studio', op: .7},
    {key: 'lab', label: 'Lab', op: .2},
    {key: 'company', label: 'Company', op: .55},
    {key: 'newsroom', label: 'Newsroom', op: 1},
    {key: 'unknown', label: '?', op: .08}
  ]

  function roleOfArtist(k){
    var r = A[k] && A[k].role_guess
    if (!r) return 'unknown'
    if (r == 'journalist-newsroom') return 'newsroom'
    if (r == 'academic-lab' || r == 'scientist') return 'lab'
    return r
  }
  function roleOf(w){
    var rs = (w.artists || []).map(roleOfArtist)
    if (rs.indexOf('newsroom') > -1) return 'newsroom'
    return rs[0] || 'unknown'
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]) }
  function short(t, n){ t = String(t || '').split(/: | \(/)[0]; return t.length > n ? t.slice(0, n - 1) + '…' : t }
  function fmt(n){ return d3.format(',')(n) }
  function pct(n){ return n < 0.01 && n > 0 ? d3.format('.1%')(n) : d3.format('.0%')(n) }
  function makerName(w){
    var a = (w.artists || []).map(k => A[k] && A[k].name).filter(Boolean)
    var s = a[0] || w.artist_display || ''
    return a.length > 1 ? s + ' +' + (a.length - 1) : s
  }

  // tooltip
  var tt = d3.select('body').selectAll('.fel-tt').data([0])
  tt = tt.enter().append('div').attr('class', 'tooltip fel-tt tooltip-hidden').merge(tt)
  function showTT(html){
    tt.html(html).classed('tooltip-hidden', false)
    var e = d3.event, w = tt.node().offsetWidth
    var x = e.pageX + 14
    if (x + w > window.scrollX + window.innerWidth - 8) x = e.pageX - w - 14
    tt.st({left: Math.max(4, x), top: e.pageY + 14})
  }
  function hideTT(){ tt.classed('tooltip-hidden', true) }
  function hover(s, f){ s.on('mousemove', function(d, i){ showTT(f(d, i)) }).on('mouseleave', hideTT) }

  sel.html('').classed('fel', true)
  var head = sel.append('div.fel-head')
  head.append('h3').html('MoMA Data Vis <span>Annual Report</span> <b>1929–2026</b>')
  var controls = head.append('div.fel-ctl')
  controls.appendMany('button', SCOPES).text(d => d.label)
    .on('click', d => { state.scope = d.key; render() })
  var body = sel.append('div.fel-body')

  var lastW = 0
  function render(){
    controls.selectAll('button').classed('on', d => d.key == state.scope)
    body.html('')
    lastW = sel.node().offsetWidth
    var scope = SCOPES.filter(d => d.key == state.scope)[0]
    var shows = S.filter(scope.f)
    var ids = {}
    shows.forEach(s => ids[s.id] = true)

    // works and pairs inside scope
    var works = [], pairs = []
    Object.keys(W).forEach(k => {
      var w = W[k], sh = (w.shows || []).filter(id => ids[id])
      if (!sh.length) return
      works.push({id: k, w: w, shows: sh})
      sh.forEach(id => pairs.push({w: w, s: showById[id]}))
    })
    var artistShows = {}
    works.forEach(o => (o.w.artists || []).forEach(a => {
      artistShows[a] = artistShows[a] || {}
      o.shows.forEach(id => artistShows[a][id] = true)
    }))
    var curators = {}
    shows.forEach(s => (s.curators || []).forEach(c => (curators[c] = curators[c] || []).push(s)))
    var years = shows.map(s => s.year).filter(Boolean)

    // ---- big numbers
    var nums = [
      {k: 'Shows', v: fmt(shows.length), sub: d3.sum(shows, s => s.list_complete ? 1 : 0) + ' with a full work list'},
      {k: 'Works', v: fmt(works.length), sub: fmt(d3.sum(works, o => o.shows.length > 1 ? 1 : 0)) + ' in 2+ shows'},
      {k: 'Makers', v: fmt(Object.keys(artistShows).length), sub: fmt(Object.keys(artistShows).filter(a => Object.keys(artistShows[a]).length > 1).length) + ' in 2+ shows'},
      {k: 'Curators', v: fmt(Object.keys(curators).length), sub: d3.sum(shows, s => s.curators && s.curators.length ? 0 : 1) + ' shows uncredited'},
      {k: 'First show', v: d3.min(years), sub: 'last ' + d3.max(years)}
    ]
    var big = body.append('div.fel-big')
    var cell = big.appendMany('div.fel-num', nums)
    cell.append('div.fel-k').text(d => d.k)
    cell.append('div.fel-v').text(d => d.v)
    cell.append('div.fel-sub').text(d => d.sub)

    // ---- shows per year strip
    var sec = section(body, 'Shows per year', 'full')
    var yrs = d3.range(Y0, Y1 + 1).map(y => ({y: y, shows: shows.filter(s => s.year == y)}))
    var w0 = sec.node().offsetWidth, h0 = 64
    var x = d3.scaleBand().domain(yrs.map(d => d.y)).range([0, w0]).paddingInner(.25)
    var yMax = d3.max(yrs, d => d.shows.length) || 1
    var svg = sec.append('svg').at({width: w0, height: h0 + 18})
    var g = svg.appendMany('g.fel-yr', yrs).translate(d => [x(d.y), 0])
    g.append('rect').at({width: x.bandwidth(), y: 0, height: h0, fill: 'transparent'})
    g.appendMany('rect', d => d.shows.slice().sort((a, b) => (b.id == FD) - (a.id == FD) || (b.fit == 'core') - (a.fit == 'core')))
      .at({
        width: x.bandwidth(), height: Math.max(1, h0 / yMax - 1),
        y: (d, i) => h0 - (i + 1) * (h0 / yMax),
        class: d => d.id == FD ? 'acc' : d.fit == 'core' ? 'ink' : 'ink2'
      })
    svg.append('path').at({d: 'M0 ' + (h0 + .5) + 'H' + w0, class: 'fel-rule'})
    svg.appendMany('text.fel-tick', d3.range(1930, 2030, w0 < 500 ? 20 : 10)).at({x: d => x(d) + x.bandwidth() / 2, y: h0 + 13, textAnchor: 'middle'}).text(d => d)
    hover(g, d => '<b>' + d.y + '</b>' + (d.shows.length ? d.shows.map(s => '<br>' + esc(s.title) + ' <span class="m">' + s.fit + ', ' + s.n_works + ' works</span>').join('') : '<br><span class="m">no shows</span>'))
    var key = sec.append('div.fel-key')
    key.html('<i class="ink"></i>core <i class="ink2"></i>borderline <i class="acc"></i>Full Disclosure')

    // ---- three ranked lists
    var row = body.append('div.fel-row3')
    var colW = Math.max(260, Math.floor((Math.min(lastW, 1000) - 40) / 3))

    // most-shown works
    var topW = works.slice().sort((a, b) => b.shows.length - a.shows.length || (a.w.year_made || 9999) - (b.w.year_made || 9999)).slice(0, 10)
    var c1 = section(row, 'Most-shown works')
    rankList(c1, topW, {
      n: d => d.shows.length,
      label: d => short(d.w.title, 30),
      sub: d => short(makerName(d.w), 32) + (d.w.year_made ? ', ' + d.w.year_made : ''),
      href: d => d.w.url,
      years: d => d.shows.map(id => showById[id]),
      tip: d => '<b>' + esc(d.w.title) + '</b><br>' + esc(d.w.artist_display) + (d.w.year_made ? ', ' + d.w.year_made : '') + d.shows.map(id => '<br><span class="m">' + showById[id].year + '</span> ' + esc(showById[id].title)).join('')
    })

    // most-shown makers
    var topA = Object.keys(artistShows).map(a => ({a: a, shows: Object.keys(artistShows[a]).map(id => showById[id]).sort((p, q) => p.year - q.year)}))
      .sort((p, q) => q.shows.length - p.shows.length || d3.min(p.shows, s => s.year) - d3.min(q.shows, s => s.year)).slice(0, 10)
    var c2 = section(row, 'Most-shown makers')
    rankList(c2, topA, {
      n: d => d.shows.length,
      label: d => short(A[d.a] ? A[d.a].name : d.a, 30),
      sub: d => (ROLES.filter(r => r.key == roleOfArtist(d.a))[0] || {}).label,
      years: d => d.shows,
      tip: d => '<b>' + esc(A[d.a] ? A[d.a].name : d.a) + '</b> <span class="m">' + esc(A[d.a] ? A[d.a].role_guess : '') + '</span>' + d.shows.map(s => '<br><span class="m">' + s.year + '</span> ' + esc(s.title)).join('')
    })

    // busiest curators
    var topC = Object.keys(curators).map(c => ({c: c, shows: curators[c].slice().sort((p, q) => (p.year || 0) - (q.year || 0))}))
      .sort((p, q) => q.shows.length - p.shows.length || (p.shows[0].year || 0) - (q.shows[0].year || 0)).slice(0, 10)
    var c3 = section(row, 'Busiest curators')
    rankList(c3, topC, {
      n: d => d.shows.length,
      label: d => short(d.c, 30),
      sub: d => d3.min(d.shows, s => s.year) + '–' + d3.max(d.shows, s => s.year),
      years: d => d.shows,
      tip: d => '<b>' + esc(d.c) + '</b>' + d.shows.map(s => '<br><span class="m">' + s.year + '</span> ' + esc(s.title)).join('')
    })

    // ---- works by year made + age at show
    var row2 = body.append('div.fel-row2')
    var sm = section(row2, 'Works by year made')
    var made = d3.nest().key(d => d.y).rollup(v => ({n: v.length, fd: d3.sum(v, d => d.fd)}))
      .entries(works.filter(o => o.w.year_made).map(o => ({y: Math.floor(o.w.year_made / 5) * 5, fd: o.shows.indexOf(FD) > -1 ? 1 : 0})))
      .map(d => ({y: +d.key, n: d.value.n, fd: d.value.fd}))
    var mMin = Math.min(1900, d3.min(made, d => d.y) || 1900)
    var bins = d3.range(mMin, 2030, 5).map(y => made.filter(d => d.y == y)[0] || {y: y, n: 0, fd: 0})
    var oldCount = d3.sum(made.filter(d => d.y < mMin), d => d.n)
    var sw = sm.node().offsetWidth, sh = 70
    var xb = d3.scaleBand().domain(bins.map(d => d.y)).range([0, sw]).paddingInner(.2)
    var yb = d3.scaleSqrt().domain([0, d3.max(bins, d => d.n) || 1]).range([0, sh])
    var svg2 = sm.append('svg').at({width: sw, height: sh + 18})
    var bg = svg2.appendMany('g.fel-yr', bins).translate(d => [xb(d.y), 0])
    bg.append('rect').at({width: xb.bandwidth(), height: sh, fill: 'transparent'})
    bg.append('rect.ink').at({width: xb.bandwidth(), y: d => sh - yb(d.n), height: d => yb(d.n)})
    bg.append('rect.acc').at({width: xb.bandwidth(), y: d => sh - yb(d.n), height: d => d.n ? yb(d.n) * d.fd / d.n : 0})
    svg2.append('path').at({d: 'M0 ' + (sh + .5) + 'H' + sw, class: 'fel-rule'})
    svg2.appendMany('text.fel-tick', bins.filter(d => d.y % (sw < 500 ? 100 : 50) == 0)).at({x: d => xb(d.y), y: sh + 13}).text(d => d.y)
    hover(bg, d => '<b>' + d.y + '–' + (d.y + 4) + '</b><br>' + fmt(d.n) + ' works' + (d.fd ? '<br>' + d.fd + ' in Full Disclosure' : ''))
    sm.append('div.fel-key').html('<i class="ink"></i>works, sqrt scale <i class="acc"></i>in Full Disclosure' + (oldCount ? ' · ' + fmt(oldCount) + ' made before ' + mMin : ''))

    var sa = section(row2, 'Median age of work at show, years')
    var dec = d3.nest().key(d => Math.floor(d.s.year / 10) * 10)
      .entries(pairs.filter(p => p.w.year_made && p.s.year && p.s.year >= p.w.year_made - 1))
      .map(d => ({dec: +d.key, n: d.values.length, med: d3.median(d.values, p => p.s.year - p.w.year_made), new5: d3.mean(d.values, p => p.s.year - p.w.year_made <= 5 ? 1 : 0)}))
      .sort((a, b) => a.dec - b.dec)
    var fdPairs = pairs.filter(p => p.s.id == FD && p.w.year_made)
    if (fdPairs.length) dec.push({dec: 'FD', n: fdPairs.length, med: d3.median(fdPairs, p => p.s.year - p.w.year_made), new5: d3.mean(fdPairs, p => p.s.year - p.w.year_made <= 5 ? 1 : 0)})
    var aw = sa.node().offsetWidth, ah = 70
    var xa = d3.scaleBand().domain(dec.map(d => d.dec)).range([0, aw]).paddingInner(.3)
    var ya = d3.scaleLinear().domain([0, d3.max(dec, d => d.med) || 1]).range([0, ah - 14])
    var svg3 = sa.append('svg').at({width: aw, height: ah + 18})
    var ag = svg3.appendMany('g.fel-yr', dec).translate(d => [xa(d.dec), 0])
    ag.append('rect').at({width: xa.bandwidth(), height: ah, fill: 'transparent'})
    ag.append('rect').at({width: xa.bandwidth(), y: d => ah - ya(d.med), height: d => Math.max(1, ya(d.med)), class: d => d.dec == 'FD' ? 'acc' : 'ink'})
    ag.append('text.fel-val').at({x: xa.bandwidth() / 2, y: d => ah - ya(d.med) - 3, textAnchor: 'middle'}).text(d => Math.round(d.med))
    svg3.append('path').at({d: 'M0 ' + (ah + .5) + 'H' + aw, class: 'fel-rule'})
    svg3.appendMany('text.fel-tick', dec).at({x: d => xa(d.dec) + xa.bandwidth() / 2, y: ah + 13, textAnchor: 'middle', class: d => 'fel-tick' + (d.dec == 'FD' ? ' acc-t' : '')})
      .text(d => d.dec == 'FD' ? 'FD' : "'" + String(d.dec).slice(2))
    hover(ag, d => '<b>' + (d.dec == 'FD' ? 'Full Disclosure, 2026' : d.dec + 's shows') + '</b><br>median age ' + Math.round(d.med) + ' yrs<br>' + pct(d.new5) + ' made ≤5 yrs before<br><span class="m">' + fmt(d.n) + ' work-show pairs</span>')

    // ---- maker roles, share of works per decade of show
    var sr = section(body, 'Who made the work, share of works by decade of show', 'full')
    var rdec = d3.nest().key(d => Math.floor(d.s.year / 10) * 10).entries(pairs.filter(p => p.s.year))
      .map(d => ({dec: +d.key, n: d.values.length, c: d3.nest().key(p => roleOf(p.w)).rollup(v => v.length).object(d.values)}))
      .sort((a, b) => a.dec - b.dec)
    var fdP = pairs.filter(p => p.s.id == FD)
    if (fdP.length) rdec.unshift({dec: 'FD', n: fdP.length, c: d3.nest().key(p => roleOf(p.w)).rollup(v => v.length).object(fdP)})
    var rw = sr.node().offsetWidth, labW = 46, rh = 12, rgap = 5
    var xr = d3.scaleLinear().domain([0, 1]).range([0, rw - labW - 52])
    var svg4 = sr.append('svg').at({width: rw, height: 18 + rdec.length * (rh + rgap)})
    var rg = svg4.appendMany('g', rdec).translate((d, i) => [0, 18 + i * (rh + rgap)])
    rg.append('text.fel-tick').at({x: labW - 8, y: rh - 2, textAnchor: 'end', class: d => 'fel-tick' + (d.dec == 'FD' ? ' acc-t' : '')}).text(d => d.dec == 'FD' ? 'Full Disc.' : d.dec + 's')
    rg.append('text.fel-tick').at({x: rw, y: rh - 2, textAnchor: 'end'}).text(d => fmt(d.n))
    rg.each(function(d){
      var x0 = 0, gg = d3.select(this)
      ROLES.forEach((r, ri) => {
        var v = (d.c[r.key] || 0) / d.n
        if (!v) return
        gg.append('rect').datum({d: d, r: r, v: v})
          .at({x: labW + xr(x0), width: Math.max(.5, xr(v) - 1), height: rh,
            class: 'seg ' + (r.key == 'newsroom' ? 'acc' : 'ink'), fillOpacity: r.op})
        x0 += v
      })
    })
    hover(rg.selectAll('rect.seg'), e => '<b>' + (e.d.dec == 'FD' ? 'Full Disclosure' : e.d.dec + 's shows') + '</b><br>' + e.r.label + ': ' + pct(e.v) + ' <span class="m">(' + (e.d.c[e.r.key] || 0) + ' of ' + e.d.n + ')</span>')
    // direct labels on the top row
    var first = rdec[0], fx = 0
    ROLES.forEach(r => {
      var v = (first.c[r.key] || 0) / first.n
      if (v > .06 || r.key == 'newsroom' && v) svg4.append('text.fel-tick').at({x: labW + xr(fx), y: 10, class: 'fel-tick' + (r.key == 'newsroom' ? ' acc-t' : '')}).text(r.label)
      fx += v
    })

    // ---- Full Disclosure panel
    var fdSec = section(body, 'Full Disclosure, 2026', 'full fd')
    var fdW = (fdShow.work_ids || []).map(id => ({id: id, w: W[id]}))
    var ch = data.full_disclosure_checklist || []
    var names = []
    ch.forEach(r => (r.artists || []).forEach(n => names.push(n)))
    var nrNames = {}
    Object.keys(A).forEach(k => { if (A[k].role_guess == 'journalist-newsroom') nrNames[A[k].name.toUpperCase()] = 1 })
    var nNames = d3.set(names.map(n => n.toUpperCase())).values()
    var nNr = nNames.filter(n => nrNames[n] || /NEW YORK TIMES/.test(n)).length
    var prev = fdW.filter(o => (o.w.shows || []).some(id => id != FD))
    var owned = ch.filter(r => /Museum of Modern Art/.test(r.lender || '')).length
    var nrWorks = fdW.filter(o => roleOf(o.w) == 'newsroom')
    var fdNums = [
      {k: 'Works', v: ch.length || fdW.length, sub: owned + ' from the collection'},
      {k: 'Shown before', v: prev.length, sub: 'in an earlier MoMA show'},
      {k: 'Median year made', v: d3.median(fdW, o => o.w.year_made), sub: 'oldest ' + d3.min(fdW, o => o.w.year_made)},
      {k: 'By newsrooms', v: nrWorks.length, sub: pct(nrWorks.length / fdW.length) + ' of works', acc: 1},
      {k: 'Newsroom names', v: nNr, sub: 'of ' + nNames.length + ' credited', acc: 1}
    ]
    var fb = fdSec.append('div.fel-big.small')
    var fc = fb.appendMany('div.fel-num', fdNums).classed('acc', d => d.acc)
    fc.append('div.fel-k').text(d => d.k)
    fc.append('div.fel-v').text(d => d.v)
    fc.append('div.fel-sub').text(d => d.sub)

    var row3 = fdSec.append('div.fel-row3')
    var oldest = fdW.filter(o => o.w.year_made).sort((a, b) => a.w.year_made - b.w.year_made).slice(0, 8)
    var o1 = section(row3, 'Oldest works')
    rankList(o1, oldest, {
      n: d => d.w.year_made, noBar: 1,
      label: d => short(d.w.title, 30),
      sub: d => short(makerName(d.w), 34),
      href: d => d.w.url,
      tip: d => '<b>' + esc(d.w.title) + '</b><br>' + esc(d.w.artist_display) + ', ' + esc(d.w.date)
    })
    var o2 = section(row3, 'Shown before')
    rankList(o2, prev.map(o => ({w: o.w, shows: o.w.shows.filter(id => id != FD).map(id => showById[id])})).sort((a, b) => b.shows.length - a.shows.length || a.w.year_made - b.w.year_made).slice(0, 8), {
      n: d => d.shows.length,
      label: d => short(d.w.title, 30),
      sub: d => short(makerName(d.w), 34),
      href: d => d.w.url,
      years: d => d.shows.concat([fdShow]),
      tip: d => '<b>' + esc(d.w.title) + '</b>' + d.shows.map(s => '<br><span class="m">' + s.year + '</span> ' + esc(s.title)).join('')
    })
    var lenders = d3.nest().key(r => r.lender || '?').rollup(v => v.length).entries(ch).sort((a, b) => b.value - a.value)
      .map(d => ({k: d.key.replace('The Museum of Modern Art, New York', 'MoMA collection'), n: d.value}))
    var o3 = section(row3, 'Lent by')
    rankList(o3, lenders, {n: d => d.n, label: d => short(d.k, 30), sub: d => '', tip: d => '<b>' + esc(d.k) + '</b><br>' + d.n + ' checklist rows'})

    function rankList(sel, rows, o){
      var mx = d3.max(rows, o.n) || 1
      var li = sel.append('ol.fel-list').appendMany('li', rows)
      li.append('span.fel-rank').text((d, i) => i + 1)
      var t = li.append('span.fel-t')
      var a = t.append(d => document.createElement(o.href && o.href(d) ? 'a' : 'span')).attr('class', 'fel-name').text(o.label)
      a.filter(function(){ return this.tagName == 'A' }).at({href: o.href, target: '_blank', rel: 'noopener'})
      t.append('span.fel-by').text(o.sub)
      if (o.years){
        var sw = 84
        var s = li.append('svg.fel-strip').at({width: sw, height: 12})
        var xs = d3.scaleLinear().domain([Y0, Y1]).range([1, sw - 1])
        s.append('path').at({d: 'M0 11.5H' + sw, class: 'fel-rule'})
        s.appendMany('rect', d => o.years(d).filter(Boolean)).at({x: d => xs(d.year || Y1) - 1, y: 1, width: 2, height: 10, class: d => d.id == FD ? 'acc' : 'ink'})
      }
      var n = li.append('span.fel-n')
      if (!o.noBar) n.append('i').st({width: d => Math.max(2, 34 * o.n(d) / mx) + 'px'})
      n.append('b').text(o.n)
      hover(li, o.tip)
    }
  }

  function section(parent, title, cls){
    var s = parent.append('div.fel-sec' + (cls ? '.' + cls.split(' ').join('.') : ''))
    s.append('div.fel-st').text(title)
    return s
  }

  render()
  var rt
  d3.select(window).on('resize.feltron', () => {
    clearTimeout(rt)
    rt = setTimeout(() => { if (Math.abs(sel.node().offsetWidth - lastW) > 20) render() }, 200)
  })
}
