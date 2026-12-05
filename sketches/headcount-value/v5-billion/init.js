// v5-billion: the workers it takes to earn $1 billion, every company in every year, and one year's blocks at one
// pixel per worker. Data: v5.json (prep.js). Modules: model.js (rows, S&P totals, the years), chart.js (every
// company over time; the year control), draw.js (the blocks).
(function(){
  var F = V5Fmt
  // the companies drawn as blocks in every year; each year's three fewest join them
  var CAST = ['c:tether', 'c:janestreet', 'c:nvidia', 'c:altria', 'c:apple', 'c:microsoft', 'c:exxonmobil',
    'c:mcdonalds', 'c:amazon', 'c:ibm', 'c:general_motors', 'c:walmart', 'c:accenture', 'c:anthropic', 'c:openai']
  var GUESTS = 3
  var WORD = {prof: 'profit', rev: 'revenue', value: 'market value'}
  var LEAD = {prof: 'Workers it takes to earn', rev: 'Workers it takes to earn', value: 'Workers per'}
  // Adam's one-line notes over the chart, keyed 'metric year' (e.g. 'prof 2025'); empty until he writes them
  var NOTES = {}
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  var SOURCE = {
    prof: 'S&P 500 as one company: every member that reports staff and profit; before 1993, the members on that year’s Fortune 500 industrials list. Its line is dashed where fewer than 400 members report.',
    rev: 'S&P 500 as one company: every member that reports staff and revenue; before 1993, the members on that year’s Fortune 500 industrials list. Its line is dashed where fewer than 400 members report.',
    value: 'Market value at the fiscal year end; private companies at their last valuation that year. S&P 500 as one company: every member with staff and a market value, from 1994. Its line is dashed where fewer than 400 members report.'
  }
  var SOURCE_TAIL = ' Names along the top: the year’s fewest, leaving out REITs, royalty and holding companies, funds' +
    '<span class=s-gross>, and traders whose revenue is gross sales</span>. ~ estimate. 2025 dollars (CPI-U). ' +
    'Sources: Fortune 500, SEC filings, companiesmarketcap.com, stockanalysis.com, CRSP and Compustat as their licensees posted them, Open Source Asset Pricing (CC BY 4.0), the New York Times, company reports.'

  var state = {metric: 'prof', year: 2025, picks: []}
  var model, blocks, chart, yearbar, srcData = null, playTimer = null
  var focus = null, hovered = null
  var tip = document.querySelector('.tooltip'), pinned = null
  var lastTouch = 0
  function isTouch(){ return Date.now() - lastTouch < 1500 }
  document.addEventListener('touchstart', function(){ lastTouch = Date.now() }, {passive: true, capture: true})

  readHash()

  V5Model.load('v5.json?v=20261204e').then(function(m){
    model = m
    state.picks = state.picks.filter(function(p){ return m.byId[p.id] && (p.year || CAST.indexOf(p.id) < 0) })
    chart = new History(document.querySelector('.hist'), {
      model: m,
      onYear: function(y, how){ stop(); if (y != state.year) setYear(y, how == 'drag' ? 0 : 420) },
      onHover: onChartHover
    })
    yearbar = new History.YearBar(document.querySelector('.yearbar'), {
      model: m,
      onYear: function(y, how){ stop(); if (y != state.year) setYear(y, how == 'drag' ? 0 : 420) }
    })
    blocks = new Blocks.Blocks(document.querySelector('.blocks'), {
      isTouch: isTouch,
      hover: function(s, ev){ hoverLink(s.c.id, s); showTip(slotTip(s), ev) },
      move: function(s, ev){ if (!pinned) moveTip(ev) },
      leave: function(s){ if (!pinned) { hideTip(); hoverLink(null) } },
      focus: function(s){ hoverLink(s.c.id, s); showTip(slotTip(s), null, s) },
      pin: function(s, ev){ hoverLink(s.c.id, s); pinTip(slotTip(s, true), ev, s) },
      remove: function(s){ removePick(s.c) },
      // the names in the gray line under the blocks (losses, no figures): light the company's line and readout
      restHover: function(id, y){ hoverLink(id, {c: {year: y}}) },
      restLeave: function(){ hoverLink(null) },
      restPin: function(id, y){ focus = {e: model.byId[id], year: y}; hovered = null; hoverLink(null) },
      restRemove: function(id, pinYear){ removePick({id: id, uid: pinYear ? id + '|' + pinYear : id}) }
    })
    bindControls()
    bindPicker()
    build(false)
    window.__v5 = {state: state, model: m, chart: chart, blocks: blocks, setYear: setYear, build: build, choose: choose}
    setTimeout(function(){
      fetch('v5-src.json?v=20261204e').then(function(r){ return r.json() }).then(function(d){ srcData = d }).catch(function(){})
    }, 400)
  })

  // ---- the year's cells ------------------------------------------------------------------------------------------------
  function snap(y){
    var S = model.slots(state.metric), best = S[0]
    S.forEach(function(s){ if (Math.abs(s - y) < Math.abs(best - y)) best = s })
    return best
  }
  function nameAt(e, y){ return model.nameAt(e, y) }

  function specs(y){
    var out = [], have = {}
    CAST.forEach(function(id){ out.push({id: id, uid: id}); have[id] = 1 })
    state.picks.forEach(function(p){
      if (p.year) {
        // a pinned year that is the year on screen is already there
        if (p.year == y && have[p.id]) return
        out.push({id: p.id, uid: p.id + '|' + p.year, pick: true, removable: true, pinYear: p.year})
        return
      }
      if (have[p.id]) return
      out.push({id: p.id, uid: p.id, pick: true, removable: true})
      have[p.id] = 1
    })
    model.leaders(y, state.metric).slice(0, 12).forEach(function(d){
      if (out.filter(function(o){ return o.guest }).length >= GUESTS || have[d.e.id]) return
      out.push({id: d.e.id, uid: d.e.id, guest: true})
      have[d.e.id] = 1
    })
    return out
  }
  function maxCells(){ return CAST.length + state.picks.length + GUESTS }

  // the side of the S&P 500's square in its biggest year for a measure: the blocks' cells are that tall
  function needFor(metric){
    var mx = 0
    model.slots(metric).forEach(function(y){ var s = model.sp(y, metric); if (s.n > mx) mx = s.n })
    return Math.sqrt(mx)
  }

  function cellsFor(y){
    var metric = state.metric, cells = [], losses = [], none = []
    specs(y).forEach(function(sp){
      var e = model.byId[sp.id]
      var d = sp.pinYear ? model.get(e, sp.pinYear, metric) : model.near(e, y, metric)
      if (!d) { if (!sp.guest) none.push({id: sp.id, name: nameAt(e, y), removable: !!sp.removable, pinYear: sp.pinYear || null}); return }
      var c = {uid: sp.uid, id: sp.id, pick: !!sp.pick, removable: !!sp.removable, name: nameAt(e, d.year),
               tag: sp.pinYear || d.year != y ? String(d.year) : '', year: d.year, d: d}
      var k = model.kind(e, metric, d.year)
      if (d.loss) {
        c.kind = 'loss'
        c.value = 'loss'
        c.sub = (d.est ? '~' : '') + F.money(-d.amtReal) +
          (e.lt && e.lt[d.year] ? ', ' + e.lt[d.year] : ' · ' + F.staff(d.row.emp) + ' staff')
        c.aria = c.name + ' ' + c.tag + ' ' + c.value + ' ' + c.sub
        losses.push(c)
      } else {
        c.kind = 'block'
        c.n = d.n
        c.value = (d.est ? '~' : '') + F.fmt3(d.n)
        c.sub = F.staff(d.row.emp) + ' staff' + (k ? ' · ' + k : '')
        c.aria = c.name + ' ' + c.tag + ' ' + c.value + ' workers per billion dollars of ' + WORD[metric]
        cells.push(c)
      }
    })
    cells.sort(function(a, b){ return a.n - b.n })
    losses.sort(function(a, b){ return b.d.amtReal - a.d.amtReal })
    var s = model.sp(y, metric)
    // losses and companies with no figures that year go in a gray line after the blocks, not in empty cells
    var rest = {
      losses: losses.map(function(c){
        return {id: c.id, year: c.year, name: c.name + (c.tag ? ' ' + c.tag : ''), text: c.sub, removable: c.removable,
                pinYear: c.uid.indexOf('|') > 0 ? +c.uid.split('|')[1] : null}
      }),
      none: none.length ? {year: y, items: none} : null,
      notes: []
    }
    return {cells: cells, sp: {n: s.n}, rest: rest}
  }

  // ---- build and update ------------------------------------------------------------------------------------------------
  function lineList(){
    var seen = {}, out = []
    CAST.forEach(function(id){ seen[id] = 1; out.push({id: id}) })
    state.picks.forEach(function(p){
      if (p.year) { out.push({id: p.id, pick: true, pinYear: p.year}); return }
      if (seen[p.id]) { out.forEach(function(o){ if (o.id == p.id && !o.pinYear) o.pick = true }); return }
      seen[p.id] = 1
      out.push({id: p.id, pick: true})
    })
    return out
  }

  function build(animate){
    state.year = snap(state.year)
    syncControls()
    chart.lineList = lineList()
    chart.setMetric(state.metric, animate)
    yearbar.setMetric(state.metric)
    blocks.layout(maxCells(), needFor(state.metric))
    setYear(state.year, animate ? 650 : 0, true)
  }

  function setYear(y, dur, force){
    y = snap(y)
    if (y == state.year && !force) return
    state.year = y
    unpin()
    chart.setYear(y)
    yearbar.setYear(y)
    var c = cellsFor(y)
    blocks.set(c.cells, c.sp, c.rest, dur)
    if (hovered && hovered.e) hoverLink(hovered.e.id)
    document.querySelector('.bh-yr').textContent = y
    readout()
    var note = NOTES[state.metric + ' ' + y], nEl = document.querySelector('.note')
    nEl.hidden = !note
    nEl.textContent = note || ''
    writeHash()
  }

  // ---- readout: the S&P 500 by default; the hovered or tapped company ---------------------------------------------------
  function onChartHover(d, how){
    if (how == 'tap' || how == 'clear') {
      focus = d && d.e ? {e: d.e, year: d.year} : null
      hovered = null
    } else hovered = d && d.e ? d : null
    var cur = hovered || focus
    chart.highlight(cur ? cur.e.id : null)
    blocks.highlight(cur ? cur.e.id : null)
    readout()
  }
  function hoverLink(id, s){
    hovered = id ? {e: model.byId[id], year: s ? s.c.year : state.year} : null
    var cur = hovered || focus
    chart.highlight(cur ? cur.e.id : null)
    blocks.highlight(cur ? cur.e.id : null)
    readout()
  }

  function readout(){
    var cur = hovered || focus, metric = state.metric, word = WORD[metric]
    var nEl = document.querySelector('.ro-n'), who = document.querySelector('.ro-who'), calc = document.querySelector('.ro-calc')
    var unit = document.querySelector('.ro-unit')
    unit.textContent = 'workers per $1B of ' + word
    if (!cur) {
      var y = state.year, s = model.sp(y, metric)
      if (!s.n) {
        nEl.textContent = '–'
        who.textContent = 'S&P 500 as one company, ' + y
        calc.textContent = 'Too few members have reported ' + y + ' yet'
        return
      }
      nEl.textContent = F.fmt3(s.n)
      who.textContent = 'S&P 500 as one company, ' + y
      calc.textContent = (s.pre93 ? s.k + ' members on the Fortune 500 industrials list' : s.k + ' members') +
        ' · ' + F.staff(s.emp) + ' staff ÷ ' + F.money(s.amtReal) + ' ' + word
      return
    }
    var e = cur.e, y = cur.year != null ? cur.year : state.year
    var d = model.get(e, y, metric) || model.near(e, y, metric)
    if (!d) {
      nEl.textContent = '–'
      who.textContent = nameAt(e, y) + ', ' + y
      calc.textContent = 'No ' + word + ' figures'
      return
    }
    var r = d.row, k = model.kind(e, metric, d.year)
    nEl.textContent = d.loss ? 'loss' : (d.est ? '~' : '') + F.fmt3(d.n)
    var fy = model.fiscal(r)
    who.textContent = nameAt(e, d.year) + ', ' + d.year + (fy ? ' (' + fy + ')' : '')
    var bits = []
    if (d.loss) bits.push(F.staff(r.emp) + ' staff, a loss of ' + F.money(-d.amtReal) + (e.lt && e.lt[d.year] ? ', ' + e.lt[d.year] : ''))
    else bits.push(F.staff(r.emp) + ' staff ÷ ' + F.money(d.amtReal) + ' ' + (metric == 'value' && r.valPrivate ? 'valuation' : word))
    if (k) bits.push(k == 'fund' ? 'fund: profit is estimated fund gains' : k)
    var cv = caveat(e, d, metric)
    if (cv && !k) bits.push(cv.replace(/\.$/, ''))
    calc.textContent = bits.join(' · ')
  }

  // ---- card (blocks) -----------------------------------------------------------------------------------------------------
  function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;') }
  var PUB = {
    'sec.gov': 'SEC filing', 'money.cnn.com': 'Fortune 500', 'fortune.com': 'Fortune', 'finance.yahoo.com': 'Yahoo Finance',
    'find-and-update.company-information.service.gov.uk': 'Companies House', 'cnbc.com': 'CNBC', 'techcrunch.com': 'TechCrunch',
    'companiesmarketcap.com': 'companiesmarketcap.com', 'stockanalysis.com': 'stockanalysis.com', 'bloomberg.com': 'Bloomberg',
    'stock.walmart.com': 'Walmart', 'assets.ctfassets.net': 'Tether', 'tether.io': 'Tether', 'ft.com': 'FT', 'wsj.com': 'WSJ',
    'nytimes.com': 'New York Times', 'businessinsider.com': 'Business Insider', 'reuters.com': 'Reuters'
  }
  function publisher(u){
    if (!u) return null
    if (!/^https?:/.test(u)) return {name: u}
    var host, archived = false
    try {
      var url = new URL(u)
      host = url.hostname.replace(/^www\d?\./, '')
      if (host == 'web.archive.org') {
        var mm = u.match(/\/web\/[^/]+\/(?:https?:\/\/)?([^/:]+)/)
        if (mm) { host = mm[1].replace(/^www\d?\./, ''); archived = true }
      }
    } catch (err) { return {name: u} }
    var name = PUB[host] || host
    return {name: name + (archived ? ' (archived)' : ''), url: u}
  }
  function sources(e, year){
    if (!srcData) return []
    var out = [], seen = {}
    if (e.curated) {
      var r = (srcData.rows[e.id] || {})[year]
      ;(r || []).forEach(function(i){
        if (i == null) return
        var p = publisher(srcData.urls[i])
        if (p && !seen[p.name]) { seen[p.name] = 1; out.push(p) }
      })
    } else {
      var codes = (srcData.bulk[e.id] || '').split(' ')[year - e.y0] || ''
      codes.split('').forEach(function(c){
        if (c == '-') return
        var nm = srcData.names[parseInt(c, 36)]
        if (nm && !seen[nm]) { seen[nm] = 1; out.push({name: nm}) }
      })
    }
    return out
  }

  function caveat(e, d, metric){
    var r = d.row
    if (metric != 'value' && e.cv && (e.cv[d.year] || e.cv['*'])) return e.cv[d.year] || e.cv['*']
    if (metric == 'prof' && !d.loss && r.rev > 0 && d.amt / r.rev < 0.03) {
      return 'Profit was ' + (Math.round(d.amt / r.rev * 1000) / 10) + '% of revenue that year.'
    }
    if (metric == 'rev' && e.gr) return 'Revenue is ' + e.gr + '.'
    if (metric == 'value' && r.event) return 'Valuation from ' + (r.valPrivate ? 'a funding round' : 'the market') + ', ' + MONTHS[r.eventMonth - 1] + ' ' + d.year + '.'
    if (metric == 'value' && r.valPrivate) return 'A private valuation, not a market price.'
    if (d.est) return (metric == 'prof' ? 'Profit' : 'Revenue') + ' is an estimate.'
    if (metric == 'prof' && r.prof > 0 && r.rev != null && r.prof > r.rev) return 'Profit is larger than revenue: different bases.'
    return null
  }
  var KIND_LONG = {'REIT': 'A REIT: a landlord; the staff who run its buildings mostly work for others.',
    'royalties': 'A royalty company: it is paid on mines, drugs or land that others run.',
    'holding co.': 'A holding company: its profit is mostly the change in value of its stakes.',
    'fund': 'A fund manager: profit is an estimate of fund gains, not company accounts.',
    'gross sales': 'Revenue is gross sales passed through a trading book.'}

  // a small chart of the company's line, the same way up as the big one (fewer at the top)
  function spark(e, year){
    var metric = state.metric, S = model.slots(metric), W = 200, H = 46
    var pre = S.filter(function(y){ return y < 1993 }).length, gap = pre ? 1 : 0
    var u = (W - 8) / (S.length + gap), xOf = {}
    S.forEach(function(y, i){ xOf[y] = 4 + (i + 0.5 + (i >= pre ? gap : 0)) * u })
    var pts = [], sps = []
    S.forEach(function(y, i){
      var d = model.get(e, y, metric)
      if (d && !d.loss) pts.push({i: i, y: y, n: d.n})
      var s = model.sp(y, metric)
      if (s.n) sps.push({i: i, y: y, n: s.n})
    })
    if (pts.length < 2) return ''
    var all = pts.concat(sps).map(function(p){ return p.n })
    var ys = d3.scaleLog().domain([d3.min(all) / 1.3, d3.max(all) * 1.3]).range([4, H - 4])
    function path(list){
      var d = ''
      list.forEach(function(p, k){
        var a = list[k - 1], join = a && p.i == a.i + 1 && !(pre && p.i == pre)
        d += (join ? 'L' : 'M') + xOf[p.y].toFixed(1) + ',' + ys(p.n).toFixed(1)
      })
      return d
    }
    var me = pts.filter(function(p){ return p.y == year })[0]
    var h = '<svg class=t-spark width=' + W + ' height=' + H + ' viewBox="0 0 ' + W + ' ' + H + '">' +
      '<path class=sk-sp d="' + path(sps) + '"/><path class=sk-co d="' + path(pts) + '"/>'
    if (me) h += '<circle cx=' + xOf[me.y].toFixed(1) + ' cy=' + ys(me.n).toFixed(1) + ' r=2.6 />'
    h += '<text x=' + (W - 2) + ' y=' + (H - 2) + ' text-anchor=end>' + S[0] + '–' + S[S.length - 1] + '</text></svg>'
    return '<div class=t-sk>' + h + '<span class=t-skl>gray: S&amp;P 500; fewer at the top</span></div>'
  }

  function tipHTML(e, year, o){
    o = o || {}
    var metric = state.metric, d = model.get(e, year, metric)
    if (!d) return '<div class=t-h>' + esc(nameAt(e, year)) + ' <span>' + year + '</span></div><div class=t-then>No figures</div>'
    var r = d.row, name = nameAt(e, year)
    var h = '<div class=t-h>' + esc(name) + ' <span>' + year
    var fy = model.fiscal(r)
    if (fy) h += ', ' + fy
    h += '</span></div>'
    if (name != e.n) h += '<div class=t-then>Now ' + esc(e.n) + '</div>'
    var word = metric == 'value' && r.valPrivate ? 'valuation' : WORD[metric]
    if (d.loss) {
      h += '<div class=t-calc>' + F.staff(r.emp) + ' staff, a loss of ' + F.money(-d.amtReal) + '</div>'
    } else {
      h += '<div class=t-calc>' + F.staff(r.emp) + ' staff ÷ ' + F.money(d.amtReal) + ' ' + word + ' = <b>' + F.fmt3(d.n) + '</b> per $1B</div>'
    }
    if (year < 2024 && Math.abs(d.amt) > 0) h += '<div class=t-then>' + F.money(d.amt) + ' in ' + year + ' dollars</div>'
    var per = []
    if (r.rev != null && !r.revRun && r.rev > 0) per.push(F.money(model.real(r.rev, year) / r.emp) + ' revenue')
    if (r.prof != null) per.push(F.money(model.real(r.prof, year) / r.emp) + ' profit')
    if (per.length) h += '<div class=t-per>Per worker: ' + per.join(', ') + '</div>'
    var rk = model.rank(d, metric)
    if (rk.member) h += '<div class=t-rank>#' + rk.rank + ' of ' + rk.of + ' S&amp;P 500 members, fewest first</div>'
    else h += '<div class=t-rank>Not in the S&amp;P 500; it would rank #' + rk.rank + ' of ' + rk.of + '</div>'
    var k = model.kind(e, metric, year)
    if (k) h += '<div class=t-note>' + esc(KIND_LONG[k]) + '</div>'
    var cv = caveat(e, d, metric)
    if (cv) h += '<div class=t-note>' + esc(cv) + '</div>'
    h += spark(e, year)
    // small blocks, counted: one dot per worker
    if (!d.loss && d.n <= 2500) {
      var N = Math.round(d.n), cols = Math.ceil(Math.sqrt(N))
      h += '<div class=t-zoom><canvas class=t-zc data-n="' + N + '" data-c="' + cols + '"></canvas><span>one dot per worker</span></div>'
    }
    var src = sources(e, year)
    if (src.length) {
      h += '<div class=t-src>Sources: ' + src.map(function(p){
        return o.pinned && p.url ? '<a href="' + esc(p.url) + '" target=_blank rel=noopener>' + esc(p.name) + '</a>' : esc(p.name)
      }).join(', ') + '</div>'
    }
    return h + '<button class=t-x type=button aria-label=Close>×</button>'
  }
  function drawZoom(){
    var cv = tip.querySelector('.t-zc')
    if (!cv) return
    var N = +cv.dataset.n, cols = +cv.dataset.c, P = N > 900 ? 3 : 4, dot = P - 1
    var rows = Math.ceil(N / cols), W = cols * P, H = rows * P, dpr = window.devicePixelRatio || 1
    cv.width = W * dpr; cv.height = H * dpr
    cv.style.width = W + 'px'; cv.style.height = H + 'px'
    var ctx = cv.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#1d3557'
    for (var i = 0; i < N; i++) {
      var r = Math.floor(i / cols), c = i % cols
      ctx.fillRect(c * P, H - (r + 1) * P + 1, dot, dot)
    }
  }

  function slotTip(s, pin){
    var c = s.c, e = model.byId[c.id]
    return tipHTML(e, c.year, {pinned: pin})
  }

  function showTip(html, ev, slot){
    if (pinned) return
    tip.innerHTML = html
    drawZoom()
    tip.classList.remove('tooltip-hidden', 'pinned')
    if (ev) moveTip(ev)
    else if (slot) dock(slot.el)
  }
  function moveTip(ev){
    if (!ev || pinned) return
    var w = tip.offsetWidth, h = tip.offsetHeight
    var vx = ev.clientX, vy = ev.clientY
    var x = vx + 14, y = vy + 16
    if (x + w > window.innerWidth - 8) x = Math.max(8, vx - w - 14)
    if (y + h > window.innerHeight - 8) y = Math.max(8, vy - h - 12)
    place(x + window.pageXOffset, y + window.pageYOffset)
  }
  function place(x, y){ tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)' }
  function dock(el){
    var w = tip.offsetWidth, h = tip.offsetHeight, b = el.getBoundingClientRect()
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, b.left))
    var y = b.bottom + 8
    if (y + h > window.innerHeight - 8) y = Math.max(8, b.top - h - 8)
    place(x + window.pageXOffset, y + window.pageYOffset)
  }
  function pinTip(html, ev, slot){
    unpin()
    tip.innerHTML = html
    drawZoom()
    tip.classList.remove('tooltip-hidden')
    tip.classList.add('pinned')
    pinned = {slot: slot}
    slot.el.classList.add('on')
    // under the block's label, so the block and its name stay in view
    var lb = slot.lab.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight
    var x = Math.max(8, Math.min(window.innerWidth - w - 8, lb.left))
    var y = lb.bottom + 8
    if (y + h > window.innerHeight - 8 && slot.el.getBoundingClientRect().top - h - 8 > 8) y = slot.el.getBoundingClientRect().top - h - 8
    if (y + h > window.innerHeight - 8) y = Math.max(8, window.innerHeight - h - 8)
    place(x + window.pageXOffset, y + window.pageYOffset)
  }
  function unpin(){
    if (!pinned) return
    if (pinned.slot) pinned.slot.el.classList.remove('on')
    pinned = null
    hideTip()
  }
  function hideTip(){
    if (pinned) return
    tip.classList.add('tooltip-hidden')
    tip.classList.remove('pinned')
  }
  tip.addEventListener('click', function(ev){
    if (ev.target.closest('.t-x')) { unpin(); hoverLink(null) }
  })
  document.addEventListener('pointerdown', function(ev){
    if (!pinned) return
    if (ev.target.closest('.tooltip') || ev.target.closest('.slot .hit')) return
    unpin()
    hoverLink(null)
  })
  window.addEventListener('scroll', function(){ if (pinned && isTouch()) { unpin(); hoverLink(null) } }, {passive: true})
  document.addEventListener('keydown', function(ev){
    if (ev.key != 'Escape') return
    if (pinned) { unpin(); hoverLink(null) }
    if (focus) onChartHover(null, 'clear')
  })

  // ---- controls ------------------------------------------------------------------------------------------------------------
  function syncControls(){
    d3.selectAll('.metric button').classed('on', function(){ return this.dataset.v == state.metric })
      .attr('aria-pressed', function(){ return this.dataset.v == state.metric })
    d3.select('.h-metric').text(WORD[state.metric])
    d3.select('.h-lead').text(LEAD[state.metric])
    document.querySelector('.source').innerHTML = esc(SOURCE[state.metric]) + SOURCE_TAIL
    d3.select('.s-gross').style('display', state.metric == 'rev' ? null : 'none')
    d3.select('.bh-unit').text(WORD[state.metric])
  }

  function bindControls(){
    d3.selectAll('.metric button').on('click', function(){
      stop()
      if (state.metric == this.dataset.v) return
      state.metric = this.dataset.v
      unpin()
      hovered = null
      if (focus && !model.get(focus.e, focus.year, state.metric)) focus = null
      build(true)
    })
    d3.selectAll('.play').on('click', play)
    // the slim year bar shows while the chart is off screen
    var bar = document.querySelector('.yearbar')
    bar.inert = true
    new IntersectionObserver(function(es){
      var off = !es[0].isIntersecting && es[0].boundingClientRect.top < 0
      bar.classList.toggle('show', off)
      bar.setAttribute('aria-hidden', off ? 'false' : 'true')
      bar.inert = !off
      if (off) yearbar.draw()
    }).observe(document.querySelector('.hist'))
    var lastW = window.innerWidth, rt
    window.addEventListener('resize', function(){
      if (window.innerWidth == lastW) return
      lastW = window.innerWidth
      clearTimeout(rt)
      rt = setTimeout(function(){ unpin(); build(false); yearbar.draw() }, 150)
    })
  }

  function play(){
    if (playTimer) return stop()
    d3.selectAll('.play').classed('on', true).attr('aria-label', 'Stop')
    var S = model.slots(state.metric), last = S.indexOf(model.YFULL) >= 0 ? model.YFULL : S[S.length - 1]
    var i = S.indexOf(state.year)
    if (state.year >= last || i < 0) { i = 0; setYear(S[0], 0) }
    function step(){
      var j = S.indexOf(state.year) + 1
      if (j >= S.length || S[j] > last) return stop()
      setYear(S[j], 300)
      playTimer = d3.timeout(step, 380)
    }
    playTimer = d3.timeout(step, 500)
  }
  function stop(){
    if (playTimer) playTimer.stop()
    playTimer = null
    d3.selectAll('.play').classed('on', false).attr('aria-label', 'Play the years')
  }

  // ---- picks -----------------------------------------------------------------------------------------------------------------
  function shownAt(id){
    return CAST.indexOf(id) >= 0 || state.picks.some(function(p){ return p.id == id && !p.year })
  }
  // add a company (or show it when it is already there); pinYear pins one year
  function choose(id, pinYear){
    stop()
    var uid = pinYear ? id + '|' + pinYear : id
    var have = pinYear ? state.picks.some(function(p){ return p.id == id && p.year == pinYear }) : shownAt(id)
    if (!have) {
      state.picks.push({id: id, year: pinYear || null})
      build(false)
    }
    focus = null
    setTimeout(function(){
      var s = blocks.flash(uid) || blocks.flash(id)
      if (s) {
        s.el.scrollIntoView({block: 'nearest', behavior: 'smooth'})
        var bl = document.querySelector('.blocks')
        bl.classList.add('dim')
        clearTimeout(choose.t)
        choose.t = setTimeout(function(){ bl.classList.remove('dim') }, 1300)
      }
      chart.highlight(id)
      setTimeout(function(){ if (!hovered && !focus) chart.highlight(null) }, 1800)
    }, 120)
    writeHash()
  }
  function removePick(c){
    var pinYear = c.uid.indexOf('|') > 0 ? +c.uid.split('|')[1] : null
    state.picks = state.picks.filter(function(p){ return !(p.id == c.id && (p.year || null) == pinYear) })
    unpin()
    hoverLink(null)
    build(false)
  }

  // ---- picker ----------------------------------------------------------------------------------------------------------------
  var YEAR_RE = /\b(1[89]\d\d|20[0-3]\d)\b/
  function nearestYear(e, y, metric){
    var ys = model.years(e, metric)
    if (!ys.length) return null
    return ys.reduce(function(a, b){ return Math.abs(b - y) < Math.abs(a - y) ? b : a })
  }
  function maxEmp(e){
    if (e.maxEmp == null) e.maxEmp = d3.max(e.e) || 0
    return e.maxEmp
  }
  function score(e, q){
    var best = 9
    var wordRe = new RegExp('(^|[\\s(&./-])' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    e.names.forEach(function(n, i){
      var s = n == q ? 0 : n.indexOf(q) == 0 ? 1 : wordRe.test(n) ? 2 : n.indexOf(q) >= 0 && q.length > 2 ? 4 : 9
      if (i > 0 && s < 9) s += 0.5      // a former or full name counts a little less than the name in use
      best = Math.min(best, s)
    })
    if (e.tickers.indexOf(q) >= 0) best = Math.min(best, 1)
    return best
  }
  function search(q){
    q = q.trim().toLowerCase()
    var metric = state.metric, y = state.year
    var m = q.match(YEAR_RE), py = m ? +m[1] : null
    var text = q.replace(YEAR_RE, '').replace(/\s+/g, ' ').trim()
    var cands = []
    if (!text) {
      if (py) return []
      // the year's fewest workers per $1B that are not on the page (REITs, royalty and holding companies, funds and
      // gross sales left out), and the one with the most
      var f = model.leaders(y, metric).filter(function(d){ return !shownAt(d.e.id) })
      cands = f.slice(0, 7).map(function(d){ return {e: d.e, head: 'Fewest workers per $1B, ' + y} })
      var all = model.field(y, metric).filter(function(d){ return !d.loss && d.row.emp >= 100 }).sort(function(a, b){ return b.n - a.n })
      if (all.length) cands.push({e: all[0].e, head: 'Most'})
    } else {
      model.ents.forEach(function(e){
        var s = score(e, text)
        if (s < 9) cands.push({e: e, s: s, year: py})
      })
      // the name itself beats a word that starts with the text (meta: Meta, not Wheaton Precious Metals), which beats a
      // match inside a word
      var top = cands.reduce(function(a, c){ return Math.min(a, c.s) }, 9)
      if (top < 1) cands = cands.filter(function(c){ return c.s < 2 })
      else if (top < 4) cands = cands.filter(function(c){ return c.s < 4 })
      cands.sort(function(a, b){
        return a.s - b.s || (CAST.indexOf(b.e.id) >= 0) - (CAST.indexOf(a.e.id) >= 0) ||
          (b.e.curated ? 1 : 0) - (a.e.curated ? 1 : 0) || maxEmp(b.e) - maxEmp(a.e)
      })
      cands = cands.slice(0, 8)
    }
    return cands.map(function(c){
      var e = c.e, want = c.year || y
      var d = c.year ? model.get(e, c.year, metric) : model.near(e, y, metric)
      var yr = d ? d.year : null, fallback = false
      if (!d) {
        yr = nearestYear(e, want, metric)
        d = yr ? model.get(e, yr, metric) : null
        fallback = !!d
      }
      var pin = c.year || fallback ? yr : null
      var shown = !pin && shownAt(e.id)
      return {
        id: e.id, name: nameAt(e, yr || want), head: c.head, pin: pin, off: !d, shown: shown,
        value: !d ? 'no ' + WORD[metric] + ' figures' : (pin || yr != y ? yr + ' · ' : '') + (d.loss ? 'loss' : (d.est ? '~' : '') + F.fmt3(d.n)),
        side: d && !d.loss ? Math.max(1, Math.min(22, Math.sqrt(d.n) / 16)) : 0
      }
    })
  }

  function bindPicker(){
    var input = document.querySelector('.picker input'), listEl = document.querySelector('.picker-list')
    function placeholder(){ input.placeholder = input.clientWidth < 140 ? 'Find' : 'Find a company' }
    placeholder()
    window.addEventListener('resize', placeholder)
    var results = [], sel = -1
    // Enter takes the best match only; when that one has no figures, nothing happens and its row says why
    function first(){ return results.length && !results[0].off ? 0 : -1 }
    function refresh(){ results = search(input.value); sel = first(); draw() }
    function draw(){
      var h = '', head = null
      results.forEach(function(r, i){
        if (r.head && r.head != head) { head = r.head; h += '<div class=head>' + esc(r.head) + '</div>' }
        // the year shows once: in the value column
        h += '<div class="opt' + (r.off ? ' off' : '') + (i == sel ? ' sel' : '') + '" data-i="' + i + '" role=option>' +
          '<span class=th><i style="width:' + r.side.toFixed(1) + 'px;height:' + r.side.toFixed(1) + 'px"></i></span>' +
          '<span class=nm>' + esc(r.name) + '</span>' +
          (r.shown ? '<span class=sh>shown</span>' : '') + '<span class=v>' + esc(r.value) + '</span></div>'
      })
      if (!results.length && input.value.trim()) h = '<div class="opt off">No match</div>'
      listEl.innerHTML = h
      listEl.classList.toggle('open', !!h && document.activeElement === input)
    }
    function pick(i){
      var r = results[i]
      if (!r || r.off) return
      input.value = ''
      input.blur()
      listEl.classList.remove('open')
      choose(r.id, r.pin)
    }
    input.addEventListener('focus', refresh)
    input.addEventListener('input', refresh)
    input.addEventListener('blur', function(){ setTimeout(function(){ listEl.classList.remove('open') }, 150) })
    input.addEventListener('keydown', function(ev){
      if (ev.key == 'ArrowDown' || ev.key == 'ArrowUp') {
        var dir = ev.key == 'ArrowDown' ? 1 : -1, i = sel
        for (var k = 0; k < results.length; k++) {
          i = (i + dir + results.length) % results.length
          if (!results[i].off) { sel = i; break }
        }
        draw()
        ev.preventDefault()
      } else if (ev.key == 'Enter') {
        pick(sel)
        ev.preventDefault()
      } else if (ev.key == 'Escape') {
        input.value = ''
        input.blur()
      }
    })
    listEl.addEventListener('mousedown', function(ev){ ev.preventDefault() })
    listEl.addEventListener('click', function(ev){
      var o = ev.target.closest('.opt')
      if (o && o.dataset.i != null) pick(+o.dataset.i)
    })
  }

  // ---- url state: #y=1979&m=rev&add=c:walmart@1979,c:g4s ----------------------------------------------------------------
  function readHash(){
    var h = {}
    location.hash.slice(1).split('&').forEach(function(kv){
      var p = kv.split('=')
      if (p[0]) h[p[0]] = decodeURIComponent(p[1] || '')
    })
    if (+h.y >= 1955 && +h.y <= 2026) state.year = +h.y
    if (h.m == 'rev' || h.m == 'prof' || h.m == 'value') state.metric = h.m
    if (h.add) state.picks = h.add.split(',').filter(Boolean).map(function(s){
      var p = s.split('@')
      return {id: p[0], year: p[1] ? +p[1] : null}
    })
  }
  function writeHash(){
    var parts = []
    if (state.year != 2025) parts.push('y=' + state.year)
    if (state.metric != 'prof') parts.push('m=' + state.metric)
    if (state.picks.length) parts.push('add=' + state.picks.map(function(p){ return p.id + (p.year ? '@' + p.year : '') }).join(','))
    var h = parts.length ? '#' + parts.join('&') : ''
    if (h != location.hash && !(h == '' && location.hash == '')) {
      history.replaceState(null, '', location.pathname + location.search + h)
    }
  }
})()
