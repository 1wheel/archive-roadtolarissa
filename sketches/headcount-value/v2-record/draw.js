// The per-employee record over time.
// Every S&P 500 company is a faint line (canvas) over the S&P 500's middle half and median. The navy step is the
// record, set only by filed figures; estimates and headcount floors that beat it are hollow navy dots on a stem.
// One company at a time is lit orange (the hovered one, else the selected one) with its value printed where it
// crosses each decade; pinned companies stay gray, named at their ends. A column at the right holds the cursor
// year's companies that can't be ranked. Changing the metric or the staff cutoff takes the labels off, moves the
// marks, then puts the new labels on.
window.drawRecord = function(db, model){
  var NAVY = '#1d3557', ORANGE = '#e4572e', ORANGE_T = '#c43d17', PANEL = '#EAECED', PICK = '#555b63', MEDIAN = '#262626'
  var BAND = '#cfd7e1'
  // time axis: 1955-1992 squeezed, a break, 1993-2014, a second break, 2015-2027 widest (where the young companies are)
  var X0 = 1955, XB = 1992.5, XB2 = 2014.5, X1 = 2027
  var LOW = {rev: 3e4, prof: 3e3, value: 3e4}            // at or below: the bottom strip
  var METRIC = {rev: 'revenue', prof: 'profit', value: 'market value'}
  var LOW_LABEL = {rev: '< $30k', prof: '< $3k or loss', value: '< $30k'}
  var MAX_PICKS = 5
  var STAFF = model.STAFF, FULL = model.FULL, Y_LAST = model.Y_LAST
  var PRESETS = [
    {name: 'Nvidia', metric: 'value', staff: 10000, year: 2025, picks: ['nvidia']},
    {name: 'Tether', metric: 'prof', staff: 100, year: 2025, picks: ['tether']},
    {name: 'AI labs', metric: 'value', staff: 100, year: 2025, picks: ['anthropic', 'openai', 'xai', 'ssi', 'thinking_machines']},
    {name: 'Trading firms', metric: 'prof', staff: 100, year: 2025,
      picks: ['xtx_markets', 'janestreet', 'citadel_securities', 'hudson_river_trading', 'optiver']},
    {name: 'Oil', metric: 'prof', staff: 10000, year: 2022, picks: ['saudi_aramco', 'exxonmobil']},
    {name: 'Tiny staffs', metric: 'value', staff: 100, year: 2014, picks: ['whatsapp', 'instagram', 'mojang', 'onlyfans', 'telegram']},
    {name: 'Walmart vs. Jane Street', metric: 'rev', staff: 100, year: 2025, picks: ['walmart', 'janestreet']}
  ]

  var root = d3.select('.hv-record')
  var state = {metric: 'rev', staff: STAFF[0], year: Y_LAST, hover: null, sel: null, picks: [], card: false, all: false}
  var c, mobile, wide, F, L = {}, endW = 0, naW = 0

  // ------------------------------------------------------------------------------------------------ formatting
  // two significant digits, trailing zero kept so $8.0M sorts visibly between $8.5M and $7.8M
  function money(v){
    if (v == null || isNaN(v)) return '–'
    var a = Math.abs(v), s = v < 0 ? '−$' : '$'
    if (a >= 999.5e9) return s + (a/1e12).toPrecision(2) + 'T'
    if (a >= 99.5e9) return s + Math.round(a/1e9) + 'B'
    if (a >= 999.5e6) return s + (a/1e9).toPrecision(2) + 'B'
    if (a >= 99.5e6) return s + Math.round(a/1e6) + 'M'
    if (a >= 999.5e3) return s + (a/1e6).toPrecision(2) + 'M'
    if (a >= 99.5e3) return s + Math.round(a/1e3) + 'k'
    if (a >= 999.5) return s + (a/1e3).toPrecision(2) + 'k'
    return s + Math.round(a)
  }
  function moneyTick(v){
    return v >= 1e9 ? '$' + v/1e9 + 'B' : v >= 1e6 ? '$' + v/1e6 + 'M' : v >= 1e3 ? '$' + v/1e3 + 'k' : '$' + v
  }
  // a per-employee value as plotted: ≤ when the headcount is a floor, ~ for an estimate
  function pe(p){ return (p.floor ? '≤' : p.est ? '~' : '') + money(p.pe) }
  // totals: three significant digits
  function total(v){
    if (v == null) return '–'
    var a = Math.abs(v), s = v < 0 ? '−$' : '$'
    if (a >= 1e12) return s + +(a/1e12).toPrecision(3) + 'T'
    if (a >= 1e9) return s + +(a/1e9).toPrecision(3) + 'B'
    if (a >= 1e6) return s + +(a/1e6).toPrecision(3) + 'M'
    if (a >= 1e3) return s + +(a/1e3).toPrecision(3) + 'k'
    return s + Math.round(a)
  }
  var comma = d3.format(',')
  function staff(v){
    if (v == null) return '–'
    if (v >= 999500) return (v/1e6).toPrecision(2) + 'M'
    return comma(Math.round(v))
  }
  function mult(v){
    if (v == null || !(v > 0)) return '–'
    return '×' + (v >= 99.5 ? comma(+v.toPrecision(2)) : v >= 9.95 ? Math.round(v) : v.toFixed(1))
  }
  function yy(year){ return '’' + String(year).slice(2) }
  var MONTHS = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.']
  function fmtDate(s){
    if (!s) return ''
    var p = s.split('-')
    return MONTHS[+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0]
  }
  function staffLabel(n){ return n >= 1000 ? comma(n) + '+' : n + '+' }
  function staffShort(n){ return n >= 1000 ? n/1000 + 'k+' : n + '+' }

  // ------------------------------------------------------------------------------------------------ names
  // one short name per company, the same in the chart, the table and the chips
  var SHORT = {host_hotels: 'Host Hotels', renaissance: 'Renaissance Technologies', bridgewater: 'Bridgewater',
    welltower: 'Welltower', de_shaw: 'D. E. Shaw', citadel_securities: 'Citadel Securities', citadel: 'Citadel',
    exxonmobil: 'ExxonMobil', stonex: 'StoneX', philip_morris_international: 'Philip Morris Intl.',
    deutsche_post_dhl: 'DHL', plains_all_american: 'Plains', renaissancere: 'RenaissanceRe',
    interactive_brokers: 'Interactive Brokers', tci_fund_management: 'TCI', hudson_river_trading: 'Hudson River Trading',
    marathon_petroleum: 'Marathon Petroleum', apollo: 'Apollo', texas_pacific_land: 'Texas Pacific Land',
    royalty_pharma: 'Royalty Pharma', state_grid: 'State Grid', teleperformance: 'Teleperformance',
    compass_group: 'Compass Group', general_motors: 'General Motors', industrivarden: 'Industrivärden',
    pdl_biopharma: 'PDL BioPharma', world_kinect: 'World Kinect', gold_com: 'Gold.com', rajesh_exports: 'Rajesh Exports',
    thinking_machines: 'Thinking Machines', ssi: 'SSI', xai: 'xAI', google: 'Alphabet', meta: 'Meta', onlyfans: 'OnlyFans',
    anysphere: 'Cursor', getco: 'GETCO', fannie_mae: 'Fannie Mae', freddie_mac: 'Freddie Mac', goldman_sachs: 'Goldman Sachs',
    janestreet: 'Jane Street', xtx_markets: 'XTX Markets', saudi_aramco: 'Saudi Aramco', king: 'King', pioneer: 'Pioneer',
    regeneron: 'Regeneron', vertex: 'Vertex', continental_resources: 'Continental Resources', cencora: 'Cencora',
    eli_lilly: 'Eli Lilly', novo_nordisk: 'Novo Nordisk', sk_hynix: 'SK Hynix', epic_games: 'Epic Games',
    plenty_of_fish: 'Plenty of Fish', vici: 'VICI', agnc: 'AGNC', franco_nevada: 'Franco-Nevada', wheaton: 'Wheaton',
    flow_traders: 'Flow Traders', jump_trading: 'Jump Trading', surge_ai: 'Surge AI', vitol: 'Vitol', mercuria: 'Mercuria',
    gunvor: 'Gunvor', trafigura: 'Trafigura', glencore: 'Glencore', cargill: 'Cargill', uniper: 'Uniper', bullish: 'Bullish',
    hyperliquid: 'Hyperliquid', circle: 'Circle', binance: 'Binance', coinbase: 'Coinbase', robinhood: 'Robinhood',
    cme_group: 'CME Group', berkshire: 'Berkshire Hathaway', ltcm: 'LTCM', tsmc: 'TSMC', asml: 'ASML', arm: 'Arm',
    'chen:IOWABEEFPROCESSORS': 'Iowa Beef', 'chen:SUPERIOROILCO': 'Superior Oil', 'chen:CENTRALSOYA': 'Central Soya',
    'chen:ARMOURCO': 'Armour', 'chen:PARKEDAVISCO': 'Parke-Davis', 'chen:COLUMBIAPICTURESINDSDE': 'Columbia Pictures',
    'chen:CONSOLIDATIONCOALPA': 'Consolidation Coal', 'chen:IDEALBASICINDUSTRIES': 'Ideal Basic',
    'chen:NATIONALINTERGROUP': 'National Intergroup',
    GRN: 'General Re', HES: 'Hess', MBI: 'MBIA', DOC: 'HCP', VTR: 'Ventas', O: 'Realty Income', ADM: 'ADM', AIG: 'AIG',
    ALXN: 'Alexion', AMD: 'AMD', ARE: 'Alexandria', BHF: 'Brighthouse', CNG: 'Consolidated Natural Gas', DE: 'Deere',
    EOP: 'Equity Office', FRT: 'Federal Realty', GDW: 'Golden West', GGP: 'General Growth', ICE: 'ICE', IFF: 'IFF',
    MHS: 'Medco', NXTL: 'Nextel', PEG: 'PSEG', PLTR: 'Palantir', ROK: 'Rockwell', RYI: 'Inland Steel', TAP: 'Molson Coors',
    EXE: 'Expand Energy', CHK: 'Chesapeake Energy', DVN: 'Devon Energy', CTRA: 'Coterra', FANG: 'Diamondback'}
  var LONG = {DOC: 'Healthpeak (HCP)', renaissance: 'Renaissance Technologies', anysphere: 'Anysphere (Cursor)',
    ssi: 'Safe Superintelligence', google: 'Alphabet', xai: 'xAI', vici: 'VICI Properties', agnc: 'AGNC Investment',
    'chen:IOWABEEFPROCESSORS': 'Iowa Beef Processors', 'chen:CENTRALSOYA': 'Central Soya', 'chen:SUPERIOROILCO': 'Superior Oil'}
  function clean(n){
    var s = n.replace(/\s*\([^)]*\)/g, '').replace(/^The\s+/, '').replace(/\s*\/.*$/, '')
    for (var i = 0; i < 3; i++){
      s = s.replace(/,?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.?|plc|PLC|Ltd\.?|Limited|N\.V\.|S\.A\.|L\.P\.|LP|LLC|Holdings?|Group)$/, '')
      s = s.replace(/,?\s+&$/, '')                     // "Deere & Company" -> "Deere"
    }
    s = s.replace(/\b([A-Z])(?: ([A-Z])\b)+/g, function(m){ return m.replace(/ /g, '') })   // "R C A" -> "RCA"
    return s.trim()
  }
  function fullName(r){ return LONG[r.key] || clean(r.name) }
  function shortName(r){
    if (r.key == 'DOC') return r.year >= 2019 ? 'Healthpeak' : 'HCP'
    if (SHORT[r.key]) return SHORT[r.key]
    return clean(r.name).replace(/\s+(Energy|Financial|Technologies|Associates|Processors|Industries|Enterprises|International|Resources|Properties|Pharmaceuticals|Communications)$/, '')
  }
  var rowOf = {}                                         // id -> a representative row (latest)
  db.rows.concat(db.events).forEach(function(r){ if (!rowOf[r.id] || r.t > rowOf[r.id].t) rowOf[r.id] = r })
  function nameOf(id){ return rowOf[id] ? shortName(rowOf[id]) : id }
  function longOf(id){ return rowOf[id] ? fullName(rowOf[id]) : id }

  // text widths without touching the DOM
  var FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif"
  var mctx = document.createElement('canvas').getContext('2d')
  function measure(text, size, weight){
    mctx.font = (weight || 400) + ' ' + size + 'px ' + FONT
    return mctx.measureText(text).width
  }
  function partsWidth(parts, size){
    return d3.sum(parts, function(q){ return measure(q.t, q.size || size, q.w || 400) })
  }

  // ------------------------------------------------------------------------------------------------ dom
  var controls = root.select('.controls')
  var segM = controls.append('div.seg.metric').attr('role', 'group').attr('aria-label', 'Measure')
  var mButtons = segM.appendMany('button', [['rev', 'Revenue'], ['prof', 'Profit'], ['value', 'Value']])
    .attr('type', 'button').text(function(d){ return d[1] })
    .on('click', function(d){ change({metric: d[0]}) })
  segM.append('span.seg-label').text('per employee')
  var segS = controls.append('div.seg.staff').attr('role', 'group').attr('aria-label', 'Fewest staff to be ranked')
  var sButtons = segS.appendMany('button', STAFF).attr('type', 'button')
    .on('click', function(d){ change({staff: d}) })
  segS.append('span.seg-label').text('staff')
  function syncControls(){
    mButtons.classed('on', function(d){ return d[0] == state.metric }).attr('aria-pressed', function(d){ return d[0] == state.metric })
    sButtons.classed('on', function(d){ return d == state.staff }).attr('aria-pressed', function(d){ return d == state.staff })
      .text(function(d){ return mobile ? staffShort(d) : staffLabel(d) })
      .attr('aria-label', function(d){ return comma(d) + ' or more staff' })
    presetButtons.classed('on', function(d){ return presetActive(d) })
  }

  // the finder: one box over every company, S&P 500 members and hand-researched ones
  var finder = controls.append('div.finder')
  var input = finder.append('input').at({type: 'text', placeholder: 'Find a company', autocomplete: 'off', spellcheck: 'false',
    role: 'combobox', 'aria-expanded': 'false', 'aria-controls': 'hv-finder-list', 'aria-label': 'Find a company'})
  var list = finder.append('div.finder-list').attr('id', 'hv-finder-list').attr('role', 'listbox')
  var chipRow = root.select('.chip-row')
  var chips = chipRow.append('div.chips')
  var chipNote = chipRow.append('span.chip-note')

  var presetRow = root.select('.presets')
  var presetButtons = presetRow.appendMany('button', PRESETS).attr('type', 'button').text(function(d){ return d.name })
    .on('click', function(d){ applyPreset(d) })

  var readout = root.select('.readout')
  var cardSel = root.select('.card')
  var chartSel = root.select('.chart')
  var tableSel = root.select('.table')
  var naList = root.select('.na-list')
  var live = root.select('.live')

  // ------------------------------------------------------------------------------------------------ search index
  var index = []
  ;(function(){
    var seen = {}
    db.rows.concat(db.events).forEach(function(r){
      if (seen[r.id]) return
      seen[r.id] = 1
      var rr = rowOf[r.id]
      var alt = [rr.name, r.ticker || '', rr.key, SHORT[rr.key] || ''].join(' ').toLowerCase()
      index.push({id: r.id, name: fullName(rr), short: shortName(rr), alt: alt, curated: rr.scope == 'curated', row: rr})
    })
  })()
  function slug(id){ var r = rowOf[id]; return r.scope == 'curated' ? r.key : r.key.toLowerCase().replace(/[^a-z0-9]+/g, '-') }
  var bySlug = {}
  index.forEach(function(d){ var s = slug(d.id); if (!bySlug[s] || d.curated) bySlug[s] = d.id })

  // ------------------------------------------------------------------------------------------------ layout
  function hiOf(metric){
    var v = model.mode(metric, STAFF[0]).fieldMax*1.15
    var e = Math.pow(10, Math.floor(Math.log10(v)))
    return [1, 2, 3, 5, 10].filter(function(k){ return k*e >= v })[0]*e
  }
  var HI = {rev: hiOf('rev'), prof: hiOf('prof'), value: hiOf('value')}
  var LADDER = []
  ;[1, 3].forEach(function(m){ for (var e = 2; e <= 12; e++) LADDER.push(m*Math.pow(10, e)) })
  LADDER.sort(d3.ascending)
  function major(v){ return Math.abs(Math.log10(v) % 1) < 1e-9 }
  function ticksOf(metric){
    return LADDER.filter(function(v){ return v > LOW[metric]*1.001 && v <= HI[metric]*1.001 && (!mobile || major(v)) })
  }

  var x
  function layout(){
    var sel = chartSel.html('')
    var W = Math.min(sel.node().getBoundingClientRect().width || 800, document.documentElement.clientWidth - 32)
    mobile = W < 560
    wide = W >= 880
    endW = mobile ? 0 : 104
    naW = wide ? Math.min(230, Math.round(W*.19)) : 0
    // the left margin holds the tick labels of every metric, so it doesn't move when the metric does
    var tickW = d3.max(['rev', 'prof', 'value'], function(m){
      return d3.max(ticksOf(m).map(moneyTick).concat(LOW_LABEL[m]), function(t){ return measure(t, mobile ? 11 : 11.5) })
    })
    var margin = {top: 30, right: endW + naW + (mobile ? 6 : 0), bottom: 34, left: Math.ceil(tickW) + 9}
    var height = mobile ? 360 : 500
    c = d3.conventions({sel: sel.append('div.chart-inner'), totalWidth: W, height: height, margin: margin, layers: 'scs'})
    x = d3.scaleLinear().domain([X0, XB, XB2, X1]).range([0, Math.round(c.width*(mobile ? .19 : .2)), Math.round(c.width*.5), c.width])
    var bot = c.layers[0], top = c.layers[2]
    L.ctx = c.layers[1]
    L.axis = bot.append('g')
    L.band = bot.append('g')
    L.strips = bot.append('g')
    top.append('clipPath').attr('id', 'hv-clip').append('rect').at({x: -1, y: -1, width: c.width + 2, height: c.height + 2})
    L.brk = top.append('g')
    L.median = top.append('g').at({clipPath: 'url(#hv-clip)'})
    L.record = top.append('g')
    L.picks = top.append('g').at({clipPath: 'url(#hv-clip)'})
    L.lit = top.append('g')
    L.labels = top.append('g')
    L.dyn = top.append('g')
    L.end = top.append('g')
    L.na = top.append('g')
    L.cursor = top.append('g')
    L.ticks = top.append('g')
    L.overlay = top.append('rect.overlay').at({x: 0, y: -c.margin.top, width: c.width + c.margin.right, height: c.height + c.margin.top,
      fill: 'rgba(0,0,0,0)'})
    bindPointer()
  }

  // ------------------------------------------------------------------------------------------------ frames
  // a frame is one metric at one staff cutoff drawn at its scales; transitions interpolate between two frames
  function makeFrame(metric, minStaff){
    var mm = model.mode(metric, minStaff)
    var lo = LOW[metric], hi = HI[metric]
    var H = c.height
    var g = {lowTop: H - 15, lowY: H - 7.5, plotBottom: H - 21, plotTop: 0}
    var y = d3.scaleLog().domain([lo, hi]).range([g.plotBottom, g.plotTop])
    function zone(v){ return !(v > lo) ? -1 : v > hi ? 1 : 0 }
    function Y(v){ var z = zone(v); return z < 0 ? g.lowY : z > 0 ? g.plotTop : y(v) }
    function Yc(v){ return !(v > lo) ? g.plotBottom : v > hi ? g.plotTop : y(v) }
    var f = {metric: metric, staff: minStaff, mm: mm, y: y, Y: Y, Yc: Yc, zone: zone, lo: lo, hi: hi, g: g}
    f.xs = function(year){ return x(year + .5) }
    return f
  }

  // ------------------------------------------------------------------------------------------------ tracks
  // a track is one series of one company matched across two frames, point by point
  function buildTracks(A, B, filter, keep){
    var map = {}, out = []
    function add(fr, side){
      fr.mm.series.forEach(function(s){
        if (filter && !filter(s)) return
        var t = map[s.sid]
        if (!t){ t = map[s.sid] = {sid: s.sid, id: s.id, ev: s.ev, items: {}, order: []}; out.push(t) }
        s.pts.forEach(function(p){
          if (keep && !keep(p)) return
          var it = t.items[p.key]
          if (!it){ it = t.items[p.key] = {key: p.key, xd: p.x}; t.order.push(it) }
          it[side] = p
          it[side + 'y'] = fr.Y(p.pe)
          it[side + 'z'] = fr.zone(p.pe)
        })
      })
    }
    add(A, 'a')
    if (B === A){
      out.forEach(function(t){ t.order.forEach(function(it){ it.b = it.a; it.by = it.ay; it.bz = it.az }) })
    } else add(B, 'b')
    out.forEach(function(t){
      t.order.sort(function(u, v){ return u.xd - v.xd })
      t.order.forEach(function(it){ it.x = x(it.xd) })
    })
    return out
  }
  function lerp(a, b, k){ return a + (b - a)*k }
  function place(t, k){
    t.order.forEach(function(it){
      it.y = it.a && it.b ? lerp(it.ay, it.by, k) : it.a ? it.ay : it.by
    })
  }
  // weight of the segment u-v at k: whole where both frames draw it, fading where only one does
  function segWeight(u, v, k){
    if (v.xd - u.xd > 5.6) return 0
    var inA = u.a && v.a && !u.az && !v.az, inB = u.b && v.b && !u.bz && !v.bz
    if (inA && inB) return 1
    if (inA) return Math.pow(1 - k, 3)
    if (inB) return k*k*k
    return 0
  }

  // ------------------------------------------------------------------------------------------------ the field
  var fieldTracks = null
  function drawField(k){
    var ctx = L.ctx
    ctx.clearRect(-c.margin.left, -c.margin.top, c.totalWidth, c.totalHeight)
    ctx.save()
    ctx.beginPath(); ctx.rect(-1, -1, c.width + 2, c.height + 2); ctx.clip()
    var LV = 4
    function bucket(){ return {p: new Path2D(), x: NaN, y: NaN} }
    var solid = [], ticks = []
    for (var i = 0; i < LV; i++){ solid.push(bucket()); ticks.push(new Path2D()) }
    function lvl(w){ return Math.max(0, Math.min(LV - 1, Math.ceil(w*LV) - 1)) }
    function seg(b, x0, y0, x1, y1){
      if (b.x !== x0 || b.y !== y0) b.p.moveTo(x0, y0)
      b.p.lineTo(x1, y1)
      b.x = x1; b.y = y1
    }
    fieldTracks.forEach(function(t){
      place(t, k)
      var prev = null
      t.order.forEach(function(it){
        if (prev){
          var w = segWeight(prev, it, k)
          if (w > .05) seg(solid[lvl(w)], prev.x, prev.y, it.x, it.y)
        }
        var wz = (it.a && it.az < 0 ? Math.pow(1 - k, 3) : 0) + (it.b && it.bz < 0 ? Math.pow(k, 3) : 0)
        if (wz > .05){
          var tp = ticks[lvl(wz)]
          tp.moveTo(it.x, it.y - 3.5); tp.lineTo(it.x, it.y + 3.5)
        }
        prev = it
      })
    })
    // one device pixel wide: software canvases draw hairlines far faster than anything wider
    var dpr = window.devicePixelRatio || 1, hair = 1/dpr
    var ink = Math.min(.9, .04*dpr*(mobile ? .8 : 1))
    ctx.lineJoin = 'round'
    for (i = 0; i < LV; i++){
      var a = (i + 1)/LV
      ctx.lineWidth = hair
      ctx.strokeStyle = 'rgba(25,30,40,' + (ink*a) + ')'
      ctx.stroke(solid[i].p)
      ctx.strokeStyle = 'rgba(25,30,40,' + (.22*a) + ')'
      ctx.stroke(ticks[i])
    }
    ctx.restore()
  }

  // ------------------------------------------------------------------------------------------------ axis + strips
  var XT = [1960, 1970, 1980, 1990, 1995, 2000, 2005, 2010, 2015, 2020, 2025]
  var XT_M = [1960, 1980, 2000, 2020, 2010, 2025]
  // lo: label opacity; ticks and strip labels are taken off before a transition and put back after it
  function drawAxis(A, B, k, lo){
    var g = L.axis, gA = A.g
    g.selectAll('rect.plot').data([0]).enter().append('rect.plot').at({fill: PANEL})
    g.select('rect.plot').at({x: 0, y: gA.plotTop, width: c.width, height: gA.plotBottom - gA.plotTop})
    // decade labels, thinned by measured width where the squeezed years can't hold them all
    var xt = [], kept = []
    ;(mobile ? XT_M : [2000, 1960, 1980, 2020, 2010, 1990, 1970, 1995, 2005, 2015, 2025]).forEach(function(d){
      var hw = measure(String(d), 11.5)/2 + 4, b = [x(d) - hw, x(d) + hw]
      if (kept.some(function(k){ return k[0] < b[1] && k[1] > b[0] })) return
      kept.push(b); xt.push(d)
    })
    xt.sort(d3.ascending)
    var xg = g.selectAll('path.xg').data(XT, String)
    xg.enter().append('path.xg').at({stroke: '#fff', strokeWidth: 1}).merge(xg)
      .at({d: function(d){ return 'M' + x(d) + ',' + gA.plotTop + 'V' + gA.plotBottom }})
      .st({opacity: function(d){ return xt.indexOf(d) >= 0 ? 1 : 0 }})
    var xl = L.ticks.selectAll('text.tick-x').data(xt, String)
    xl.exit().remove()
    xl.enter().append('text.tick-x').at({textAnchor: 'middle'}).text(String).merge(xl)
      .at({x: function(d){ return x(d) }, y: c.height + 15})
    // y grid: the union of both frames' ticks, sliding
    var ta = ticksOf(A.metric), tb = ticksOf(B.metric), all = d3.set(ta.concat(tb)).values().map(Number)
    function ty(d){
      var y0 = ta.indexOf(d) >= 0 ? A.y(d) : B.y(d), y1 = tb.indexOf(d) >= 0 ? B.y(d) : A.y(d)
      return lerp(y0, y1, k)
    }
    var yg = g.selectAll('path.yg').data(all, String)
    yg.exit().remove()
    yg.enter().append('path.yg').at({stroke: '#fff'}).merge(yg)
      .at({d: function(d){ return 'M0,' + ty(d) + 'H' + c.width }, strokeWidth: function(d){ return major(d) ? 1 : .6 }})
      .st({opacity: function(d){ return lerp(ta.indexOf(d) >= 0 ? 1 : 0, tb.indexOf(d) >= 0 ? 1 : 0, k) }})
    // tick labels belong to one frame: B's once its labels are on
    var tl = L.ticks.selectAll('text.tick-y').data(lo.frame.metric == B.metric ? tb : ta, String)
    tl.exit().remove()
    tl.enter().append('text.tick-y').at({x: -6, dy: '.33em', textAnchor: 'end'}).merge(tl)
      .text(moneyTick).at({y: function(d){ return lo.frame.y(d) }}).st({opacity: lo.o})
    // the bottom strip: below the floor, and losses
    var s = L.strips
    s.selectAll('rect.low').data([0]).enter().append('rect.low').at({fill: PANEL})
    s.select('rect.low').at({x: 0, y: gA.lowTop, width: c.width, height: 15})
    var sl = L.ticks.selectAll('text.strip-label').data([lo.frame.metric])
    sl.enter().append('text.strip-label').at({x: -6, dy: '.33em', textAnchor: 'end'}).merge(sl)
      .at({y: gA.lowY}).text(function(m){ return mobile && m == 'prof' ? '< $3k' : LOW_LABEL[m] }).st({opacity: lo.o})
    // the break between the squeezed Fortune years and the rest
    // (and a thinner one where the years widen)
    var br = L.brk.selectAll('rect.brk').data([[XB, 4], [XB2, 2]])
    br.enter().append('rect.brk').at({fill: '#fff'}).merge(br)
      .at({x: function(d){ return x(d[0]) - d[1]/2 }, y: gA.plotTop - 2, width: function(d){ return d[1] }, height: c.height + 4})
    // axis title
    var title = L.ticks.selectAll('text.axis-title').data([0])
    title = title.enter().append('text.axis-title').merge(title).at({x: -c.margin.left, y: -14})
    var mt = lo.frame.metric
    if (title.attr('data-m') != mt + mobile){
      title.attr('data-m', mt + mobile).text('')
      title.append('tspan.strong').text(METRIC[mt][0].toUpperCase() + METRIC[mt].slice(1) + ' per employee')
      title.append('tspan').text(mobile ? ', 2025 dollars' : ', 2025 dollars, log scale')
    }
    title.st({opacity: lo.o})
  }

  // ------------------------------------------------------------------------------------------------ band + median
  // the middle half of the S&P 500 and its median; years both frames have move, the others fade
  function bandPaths(years, get){
    var d = '', med = ''
    var cont = years.filter(function(y){ return y >= 1993 }), snaps = years.filter(function(y){ return y < 1993 })
    // contiguous runs after the break
    var runs = [], run = []
    cont.forEach(function(y, i){
      if (i && y != cont[i - 1] + 1){ runs.push(run); run = [] }
      run.push(y)
    })
    if (run.length) runs.push(run)
    runs.forEach(function(r){
      var top = r.map(function(y){ return [x(y + .5), get(y, 'p75')] })
      var bot = r.map(function(y){ return [x(y + .5), get(y, 'p25')] }).reverse()
      if (r.length == 1){ top = [[x(r[0]) + .5, top[0][1]], [x(r[0] + 1) - .5, top[0][1]]]; bot = [[x(r[0] + 1) - .5, bot[0][1]], [x(r[0]) + .5, bot[0][1]]] }
      d += 'M' + top.concat(bot).join('L') + 'Z'
      med += 'M' + (r.length == 1 ? [[x(r[0]), get(r[0], 'p50')], [x(r[0] + 1), get(r[0], 'p50')]] : r.map(function(y){ return [x(y + .5), get(y, 'p50')] })).join('L')
    })
    snaps.forEach(function(y){
      var x0 = x(y) + .3, x1 = Math.max(x(y + 1) - .3, x0 + 2.5)
      d += 'M' + x0 + ',' + get(y, 'p75') + 'H' + x1 + 'V' + get(y, 'p25') + 'H' + x0 + 'Z'
      med += 'M' + (x0 - 1.5) + ',' + get(y, 'p50') + 'H' + (x1 + 1.5)
    })
    return {d: d, med: med}
  }
  function drawBand(A, B, k){
    var mA = A.mm, mB = B.mm
    var both = mA.bandYears.filter(function(y){ return mB.band[y] })
    var onlyA = mA.bandYears.filter(function(y){ return !mB.band[y] })
    var onlyB = mB.bandYears.filter(function(y){ return !mA.band[y] })
    var data = [
      {key: 'both', p: bandPaths(both, function(y, f){ return lerp(A.Yc(mA.band[y][f]), B.Yc(mB.band[y][f]), k) }), o: 1},
      {key: 'a', p: bandPaths(onlyA, function(y, f){ return A.Yc(mA.band[y][f]) }), o: Math.max(0, 1 - k*4)},
      {key: 'b', p: bandPaths(onlyB, function(y, f){ return B.Yc(mB.band[y][f]) }), o: Math.max(0, k*4 - 3)}
    ]
    var b = L.band.selectAll('path.band').data(data, function(d){ return d.key })
    b.enter().append('path.band').at({fill: BAND}).merge(b).at({d: function(d){ return d.p.d }}).st({opacity: function(d){ return d.o }})
    var m = L.median.selectAll('path.median').data(data, function(d){ return d.key })
    m.enter().append('path.median').at({fill: 'none', stroke: MEDIAN, strokeWidth: 1.25, strokeLinejoin: 'round'})
      .merge(m).at({d: function(d){ return d.p.med }}).st({opacity: function(d){ return d.o }})
  }

  // ------------------------------------------------------------------------------------------------ the record
  function recordPath(years, get){
    var d = '', prev = null
    years.forEach(function(y, i){
      var v = get(y), x0 = x(y), x1 = x(y + 1)
      if (prev != null && years[i - 1] == y - 1) d += 'V' + v + 'H' + x1
      else d += 'M' + x0 + ',' + v + 'H' + x1
      prev = v
    })
    return d
  }
  function drawRecordStep(A, B, k){
    var rA = {}, rB = {}
    A.mm.record.forEach(function(d){ rA[d.year] = d })
    B.mm.record.forEach(function(d){ rB[d.year] = d })
    var yrsA = A.mm.record.map(function(d){ return d.year }), yrsB = B.mm.record.map(function(d){ return d.year })
    var both = yrsA.filter(function(y){ return rB[y] })
    var onlyA = yrsA.filter(function(y){ return !rB[y] }), onlyB = yrsB.filter(function(y){ return !rA[y] })
    var data = [
      {key: 'both', d: recordPath(both, function(y){ return lerp(A.Y(rA[y].pe), B.Y(rB[y].pe), k) }), o: 1},
      {key: 'a', d: recordPath(onlyA, function(y){ return A.Y(rA[y].pe) }), o: Math.max(0, 1 - k*4)},
      {key: 'b', d: recordPath(onlyB, function(y){ return B.Y(rB[y].pe) }), o: Math.max(0, k*4 - 3)}
    ]
    var p = L.record.selectAll('path.rec').data(data, function(d){ return d.key })
    p.enter().append('path.rec').merge(p).at({d: function(d){ return d.d }}).st({opacity: function(d){ return d.o }})

    // challengers: a stem from the step to a hollow dot
    var ch = []
    function chOf(fr, o){
      fr.mm.challengers.forEach(function(d){
        var key = d.id + ' ' + d.year
        ch.push({key: key + ' ' + fr.metric + fr.staff, x: fr.xs(d.year), y: fr.Y(d.pe), y0: fr.Y(d.standing), o: o})
      })
    }
    if (A === B) chOf(A, 1)
    else { chOf(A, Math.max(0, 1 - k*4)); chOf(B, Math.max(0, k*4 - 3)) }
    var cs = L.record.selectAll('g.chal').data(ch, function(d){ return d.key })
    cs.exit().remove()
    var cen = cs.enter().append('g.chal')
    cen.append('path')
    cen.append('circle').at({r: 3.3})
    cs = cen.merge(cs).st({opacity: function(d){ return d.o }})
    cs.select('path').at({d: function(d){ return 'M' + d.x + ',' + (d.y0 - 1) + 'V' + (d.y + 3.3) }})
    cs.select('circle').at({cx: function(d){ return d.x }, cy: function(d){ return d.y }})

    // a dot where each record was set; shared dots slide
    var dots = []
    var nA = {}, nB = {}
    A.mm.newRecords.forEach(function(d){ nA[d.id + ' ' + d.year] = d })
    B.mm.newRecords.forEach(function(d){ nB[d.id + ' ' + d.year] = d })
    Object.keys(nA).forEach(function(key){
      var a = nA[key], b = nB[key]
      if (b) dots.push({key: key, x: A.xs(a.year), y: lerp(A.Y(a.pe), B.Y(b.pe), k), o: 1})
      else dots.push({key: key + ' a', x: A.xs(a.year), y: A.Y(a.pe), o: Math.max(0, 1 - k*4)})
    })
    Object.keys(nB).forEach(function(key){
      if (!nA[key]) dots.push({key: key + ' b', x: B.xs(nB[key].year), y: B.Y(nB[key].pe), o: Math.max(0, k*4 - 3)})
    })
    var dd = L.record.selectAll('circle.rec-dot').data(dots, function(d){ return d.key })
    dd.exit().remove()
    dd.enter().append('circle.rec-dot').at({r: 3}).merge(dd)
      .at({cx: function(d){ return d.x }, cy: function(d){ return d.y }}).st({opacity: function(d){ return d.o }})
  }

  // ------------------------------------------------------------------------------------------------ company lines
  // the lit company (orange) and the pinned ones (gray); fiscal years join, events join only their own kind
  function litId(){ return state.hover ? state.hover.id : state.sel }
  function lineGeom(tracks, k){
    var d = '', ev = '', dots = []
    tracks.forEach(function(t){
      place(t, k)
      var prev = null
      t.order.forEach(function(it){
        var p = k < .5 ? (it.a || it.b) : (it.b || it.a)
        var w0 = (it.a ? 1 - k : 0) + (it.b ? k : 0)
        var up = (k < .5 ? (it.a ? it.az : it.bz) : (it.b ? it.bz : it.az)) > 0
        if (prev && !up && !prev.up){
          var pp = k < .5 ? (prev.a || prev.b) : (prev.b || prev.a)
          var both = (prev.a && it.a ? 1 - k : 0) + (prev.b && it.b ? k : 0)
          if (both >= .5){
            if (!t.ev && it.xd - prev.xd <= 5.6) d += 'M' + prev.x + ',' + prev.y + 'L' + it.x + ',' + it.y
            if (t.ev && pp.why == p.why && p.why != 'event' && it.xd - prev.xd <= 3) ev += 'M' + prev.x + ',' + prev.y + 'L' + it.x + ',' + it.y
          }
        }
        if (w0 >= .5) dots.push({x: it.x, y: it.y, p: p, ev: t.ev})
        it.up = up
        prev = it
      })
    })
    return {d: d, ev: ev, dots: dots}
  }
  var pickTracks = [], litTracks = []
  function rebuildLines(A, B){
    var lid = litId(), picks = {}
    state.picks.forEach(function(id){ if (id != lid) picks[id] = 1 })
    pickTracks = buildTracks(A, B, function(s){ return picks[s.id] })
    litTracks = lid ? buildTracks(A, B, function(s){ return s.id == lid }) : []
  }
  function drawLines(k){
    var g = lineGeom(pickTracks, k)
    var sel = L.picks.selectAll('path.pk').data([['halo', g.d + g.ev, 3.6], ['line', g.d, 1.4], ['ev', g.ev, 1]])
    sel.enter().append('path.pk').merge(sel).at({d: function(d){ return d[1] }, fill: 'none', strokeLinejoin: 'round',
      stroke: function(d){ return d[0] == 'halo' ? '#fff' : PICK }, strokeWidth: function(d){ return d[2] },
      strokeOpacity: function(d){ return d[0] == 'halo' ? .7 : 1 }})
    var pd = L.picks.selectAll('circle.ev').data(g.dots.filter(function(d){ return d.ev && d.p.pe > 0 && F.zone(d.p.pe) == 0 }))
    pd.exit().remove()
    pd.enter().append('circle.ev').at({r: 2, fill: PICK, stroke: '#fff', strokeWidth: .8}).merge(pd)
      .at({cx: function(d){ return d.x }, cy: function(d){ return d.y }})
    var lg = lineGeom(litTracks, k)
    var ls = L.lit.selectAll('path.lt').data([['halo', lg.d + lg.ev, 5], ['line', lg.d, 2.2], ['ev', lg.ev, 1.2]])
    ls.enter().append('path.lt').merge(ls).at({d: function(d){ return d[1] }, fill: 'none', strokeLinejoin: 'round', strokeLinecap: 'round',
      stroke: function(d){ return d[0] == 'halo' ? '#fff' : ORANGE }, strokeWidth: function(d){ return d[2] },
      strokeOpacity: function(d){ return d[0] == 'halo' ? .8 : 1 }})
    // events (rounds, run rates, 12 months) as small dots; losses as ticks in the strip
    var evDots = lg.dots.filter(function(d){ return d.ev && d.p.pe > 0 && F.zone(d.p.pe) == 0 })
    var ed = L.lit.selectAll('circle.ev').data(evDots)
    ed.exit().remove()
    ed.enter().append('circle.ev').at({r: 2.3, fill: ORANGE, stroke: '#fff', strokeWidth: 1}).merge(ed)
      .at({cx: function(d){ return d.x }, cy: function(d){ return d.y }})
    var low = lg.dots.filter(function(d){ return !d.ev && F.zone(d.p.pe) < 0 })
    var lt = L.lit.selectAll('path.low').data(low)
    lt.exit().remove()
    lt.enter().append('path.low').at({stroke: ORANGE, strokeWidth: 1.6}).merge(lt)
      .at({d: function(d){ return 'M' + d.x + ',' + (d.y - 5) + 'V' + (d.y + 5) }})
  }

  // ------------------------------------------------------------------------------------------------ label placing
  function boxOf(l){
    var x0 = l.anchor == 'end' ? l.x - l.w : l.anchor == 'middle' ? l.x - l.w/2 : l.x
    return {x0: x0 - 1.5, x1: x0 + l.w + 1.5, y0: l.y - (l.asc || 9.5), y1: l.y + 3}
  }
  function hits(b, list){
    for (var i = 0; i < list.length; i++){
      var o = list[i]
      if (o.x0 < b.x1 && o.x1 > b.x0 && o.y0 < b.y1 && o.y1 > b.y0) return true
    }
    return false
  }
  function inPlot(b, fr){ return b.x0 >= -2 && b.x1 <= c.width + 2 && b.y0 >= fr.g.plotTop - 1 && b.y1 <= fr.g.plotBottom + 1 }
  // the first candidate that fits; null when none does
  function tryPlace(l, cands, placed, fits){
    for (var i = 0; i < cands.length; i++){
      var cand = Object.assign({}, l, cands[i])
      var b = boxOf(cand)
      if (!fits(b) || hits(b, placed)) continue
      placed.push(b)
      if (cand.leader) placed.push({x0: Math.min(cand.lx, cand.x) - 1, x1: Math.max(cand.lx, cand.x) + 1,
        y0: Math.min(cand.ly, cand.y - 4) - 1, y1: Math.max(cand.ly, cand.y - 4) + 1})
      return cand
    }
    return null
  }

  // static labels of one frame: record holders, challengers, the band, the eras, the median's first value
  function makeLabels(fr){
    var mm = fr.mm, labels = [], placed = [], obst = []
    var fs = mobile ? 11 : 11.5
    var fits = function(b){ return inPlot(b, fr) }
    // the step, its dots and the challengers' stems are obstacles
    mm.record.forEach(function(d, i){
      var y = fr.Y(d.pe)
      obst.push({x0: x(d.year), x1: x(d.year + 1), y0: y - 2, y1: y + 2})
      var prev = mm.record[i - 1]
      if (prev && prev.pe != d.pe) obst.push({x0: x(d.year) - 1.5, x1: x(d.year) + 1.5, y0: y, y1: fr.Y(prev.pe)})
    })
    mm.newRecords.forEach(function(d){ var xx = fr.xs(d.year), yv = fr.Y(d.pe); obst.push({x0: xx - 4, x1: xx + 4, y0: yv - 4, y1: yv + 4}) })
    mm.challengers.forEach(function(d){
      var xx = fr.xs(d.year), yv = fr.Y(d.pe)
      obst.push({x0: xx - 4.5, x1: xx + 4.5, y0: yv - 4.5, y1: fr.Y(d.standing)})
    })
    placed = obst.slice()

    // record holders: the first, the last, and each new holder at least 1.6x the last one named
    var keep = [], lastPe = 0
    mm.newRecords.forEach(function(d){
      if (d.first || d.last || (!d.repeat && d.pe > lastPe*1.6)){ keep.push(d); lastPe = d.pe }
    })
    keep.sort(function(a, b){ return (b.last ? 2 : b.first ? 1 : 0) - (a.last ? 2 : a.first ? 1 : 0) || b.pe - a.pe })
    keep.forEach(function(d){
      var r = d.row, xr = x(d.year), xc = fr.xs(d.year), yv = fr.Y(d.pe)
      var named = !(d.repeat && keep.some(function(e){ return e !== d && e.id == d.id }))
      var parts = [{t: named ? shortName(r) + ' ' : '', c: 'nm', w: 700}, {t: yy(d.year) + ' ', c: 'yr'}, {t: money(d.pe), c: 'val', w: 600}]
      // the headcount the record rests on
      if (!mobile) parts.push({t: ' · ' + staff(r.emp) + ' staff', c: 'yr'})
      var l = {key: 'rec ' + d.id + ' ' + d.year, kind: 'rec', parts: parts, w: partsWidth(parts, fs), d: d}
      var cands = []
      // end-anchored at the riser, on the new level; the first record has no riser, so it starts at its dot
      if (!d.first) cands.push({x: xr - 3, y: yv - 4, anchor: 'end'})
      cands.push({x: xc + 5, y: yv - 5, anchor: 'start'}, {x: xr - 3, y: yv + 13, anchor: 'end'}, {x: xc + 5, y: yv + 14, anchor: 'start'})
      if (d.first) cands.push({x: xc - 5, y: yv - 5, anchor: 'end'})
      ;[-16, 18, -28, 30, 42, -40].forEach(function(dy){ cands.push({x: xr - 10, y: yv + dy, anchor: 'end', leader: true, lx: xc, ly: yv}) })
      // the latest record sits by the right edge, among the challengers' stems: further out, on a leader
      if (d.last) [[-24, -4], [-24, 14], [-36, -16], [-36, 24], [-52, -28], [-52, 36], [-70, -40], [-70, 48]].forEach(function(o){
        cands.push({x: xr + o[0], y: yv + o[1], anchor: 'end', leader: true, lx: xc, ly: yv})
      })
      var got = tryPlace(l, cands, placed, fits)
      if (!got && named && !mobile){
        // too long by the right edge: drop the headcount rather than the name
        parts.pop()
        l.w = partsWidth(parts, fs)
        got = tryPlace(l, cands, placed, fits)
      }
      if (got) labels.push(got)
    })
    // challengers: one label per company, at its highest
    var bestCh = {}
    mm.challengers.forEach(function(d){ if (!bestCh[d.id] || d.pe > bestCh[d.id].pe) bestCh[d.id] = d })
    Object.keys(bestCh).map(function(id){ return bestCh[id] }).sort(function(a, b){ return b.pe - a.pe }).forEach(function(d){
      var r = d.d.row, xc = fr.xs(d.year), yv = fr.Y(d.pe)
      var parts = [{t: shortName(r), c: 'nm', w: 700}, {t: ' ' + yy(d.year) + ' ', c: 'yr'}, {t: pe(d.d), c: 'val', w: 600}]
      var l = {key: 'chal ' + d.id, kind: 'chal', parts: parts, w: partsWidth(parts, fs), d: d}
      var cands = [{x: xc - 6, y: yv + 4, anchor: 'end'}, {x: xc, y: yv - 7, anchor: 'middle'}, {x: xc + 6, y: yv + 4, anchor: 'start'},
        {x: xc - 6, y: yv - 6, anchor: 'end'}, {x: xc - 6, y: yv + 14, anchor: 'end'}, {x: xc, y: yv + 16, anchor: 'middle'}]
      ;[-14, -24, -36, -48, 16, 28, 40, 52, 64].forEach(function(dy){ cands.push({x: xc - 12, y: yv + dy, anchor: 'end', leader: true, lx: xc - 3, ly: yv}) })
      var got = tryPlace(l, cands, placed, fits)
      if (got) labels.push(got)
    })
    // the band, named once inside its left edge
    var by = mm.bandYears.filter(function(y){ return y >= 1993 })
    if (by.length > 3){
      var y0 = by[0], b0 = mm.band[y0], bt = mobile ? 'S&P 500, middle half' : 'S&P 500, middle half'
      var parts = [{t: bt, c: 'band-t'}]
      var w = partsWidth(parts, mobile ? 10.5 : 11)
      var yb = (fr.Yc(b0.p25) + fr.Yc(b0.p75))/2 + 4
      var bl = tryPlace({key: 'band', kind: 'band', parts: parts, w: w}, [{x: x(y0) + 5, y: yb, anchor: 'start'},
        {x: x(y0) + 5, y: fr.Yc(b0.p75) + 12, anchor: 'start'}, {x: x(y0 + 2) + 5, y: yb, anchor: 'start'},
        {x: x(y0) + 5, y: fr.Yc(b0.p25) + 13, anchor: 'start'}], placed, fits)
      if (bl) labels.push(bl)
    }
    // the squeezed years before the break
    var snaps = mm.bandYears.filter(function(y){ return y < 1993 })
    if (snaps.length){
      var sy = d3.max(snaps, function(y){ return fr.Yc(mm.band[y].p25) })
      var et = mobile ? 'Fortune 500' : 'Fortune 500 industrials', ep = [{t: et, c: 'era'}]
      var el = tryPlace({key: 'era', kind: 'era', parts: ep, w: partsWidth(ep, 10.5)},
        [{x: x(snaps[0]), y: sy + 14, anchor: 'start'}, {x: x(snaps[0]), y: sy + 26, anchor: 'start'}, {x: x(snaps[0]), y: sy + 38, anchor: 'start'}], placed, fits)
      if (el) labels.push(el)
      // the median's first value
      var f0 = snaps[0], m0 = fr.Yc(mm.band[f0].p50), mp = [{t: money(mm.band[f0].p50), c: 'mval', w: 700}]
      var ml = tryPlace({key: 'med0', kind: 'med', parts: mp, w: partsWidth(mp, fs)},
        [{x: x(f0) - 2, y: m0 + 4, anchor: 'end'}, {x: fr.xs(f0), y: fr.Yc(mm.band[f0].p25) + 13, anchor: 'middle'},
          {x: fr.xs(f0), y: fr.Yc(mm.band[f0].p75) - 4, anchor: 'middle'}], placed, fits)
      if (ml) labels.push(ml)
    } else if (mm.bandYears.length){
      // market values start later: say so in the empty years
      var vt = [{t: 'no market values before ' + mm.bandYears[0], c: 'era'}]
      var vl = tryPlace({key: 'era-v', kind: 'era', parts: vt, w: partsWidth(vt, 10.5)},
        [{x: 6, y: fr.g.plotBottom - 8, anchor: 'start'}], placed, fits)
      if (vl) labels.push(vl)
    }
    // on phones the record's and the median's ends are named inside the plot (no margin column)
    if (mobile && mm.record.length){
      var last = mm.record[mm.record.length - 1], yr = fr.Y(last.pe)
      var rp = [{t: 'record', c: 'end-rec', w: 700}]
      var rl = tryPlace({key: 'rec-end', kind: 'end', parts: rp, w: partsWidth(rp, fs)},
        [{x: c.width - 2, y: yr - 5, anchor: 'end'}, {x: c.width - 2, y: yr + 13, anchor: 'end'}], placed, fits)
      if (rl) labels.push(rl)
      var lb = mm.bandYears[mm.bandYears.length - 1]
      if (lb){
        var ym = fr.Yc(mm.band[lb].p50)
        var mq = [{t: 'median ', c: 'mtxt'}, {t: money(mm.band[lb].p50), c: 'mval', w: 700}]
        var mlb = tryPlace({key: 'med-end', kind: 'end', parts: mq, w: partsWidth(mq, fs)},
          [{x: c.width - 2, y: ym - 6, anchor: 'end'}, {x: c.width - 2, y: ym + 14, anchor: 'end'}], placed, fits)
        if (mlb) labels.push(mlb)
      }
    }
    fr.placed = placed
    return labels
  }
  function renderLabels(layer, labels, o){
    var sel = layer.selectAll('g.lab').data(labels, function(d){ return d.key })
    sel.exit().remove()
    var en = sel.enter().append('g.lab')
    en.append('path.leader')
    en.append('text.halo-t')
    en.append('text.fg-t')
    sel = en.merge(sel)
    sel.attr('class', function(d){ return 'lab lab-' + d.kind + (d.cls ? ' ' + d.cls : '') }).st({opacity: o})
    sel.each(function(d){
      var g = d3.select(this)
      ;['text.halo-t', 'text.fg-t'].forEach(function(s){
        var t = g.select(s).at({x: d.x, y: d.y, textAnchor: d.anchor})
        var p = t.selectAll('tspan').data(d.parts)
        p.exit().remove()
        p.enter().append('tspan').merge(p).attr('class', function(q){ return q.c }).text(function(q){ return q.t })
      })
      g.select('path.leader').attr('d', d.leader ? 'M' + d.lx + ',' + d.ly + 'L' + (d.x + (d.anchor == 'end' ? 2 : -2)) + ',' + (d.y - 4) : null)
    })
  }

  // ------------------------------------------------------------------------------------------------ the right edge
  // names at the ends of lines: the record, the median, the lit company, the pinned ones; moved apart, with leaders
  function endEntries(fr){
    var mm = fr.mm, out = []
    if (mm.record.length){
      var r = mm.record[mm.record.length - 1]
      out.push({key: 'rec', y: fr.Y(r.pe), x: x(Y_LAST + 1), parts: [{t: 'record', c: 'end-rec', w: 700}]})
    }
    var lb = mm.bandYears[mm.bandYears.length - 1]
    if (lb) out.push({key: 'med', y: fr.Yc(mm.band[lb].p50), x: x(lb + .5) + 2,
      parts: [{t: 'median ', c: 'mtxt'}, {t: money(mm.band[lb].p50), c: 'mval', w: 700}], short: [{t: 'median', c: 'mtxt'}]})
    var lid = litId()
    var ids = state.picks.slice()
    if (lid && ids.indexOf(lid) < 0) ids.push(lid)
    ids.forEach(function(id){
      var p = lastFy(fr.mm, id) || lastPoint(fr.mm, id)
      if (!p || p.year < 2018 || !(p.pe > 0)) return
      var lit = id == lid
      out.push({key: 'c ' + id, id: id, y: fr.Y(p.pe), x: x(p.x) + 3, lit: lit,
        parts: [{t: nameOf(id), c: lit ? 'end-lit' : 'end-pick', w: lit ? 700 : 400}]})
    })
    return out
  }
  function dodge(items, gap, lo, hi){
    items.sort(function(a, b){ return a.ty - b.ty })
    items.forEach(function(d, i){ d.ly = Math.max(d.ty, i ? items[i - 1].ly + gap : lo) })
    var over = items.length ? items[items.length - 1].ly - hi : 0
    if (over > 0) for (var i = items.length - 1; i >= 0; i--){
      var lim = i == items.length - 1 ? hi : items[i + 1].ly - gap
      items[i].ly = Math.min(items[i].ly, lim)
    }
    return items
  }
  function drawEnd(A, B, k, o){
    if (mobile){ L.end.html(''); return }
    var ea = endEntries(A), eb = A === B ? ea : endEntries(B), mb = {}
    eb.forEach(function(d){ mb[d.key] = d })
    var items = []
    ea.forEach(function(d){
      var e = mb[d.key]
      items.push({key: d.key, d: k < .5 || !e ? d : e, ty: e ? lerp(d.y, e.y, k) : d.y, lx: e ? lerp(d.x, e.x, k) : d.x,
        o: e ? 1 : Math.max(0, 1 - k*4), moving: A !== B && k > 0 && k < 1})
    })
    eb.forEach(function(d){ if (!ea.some(function(a){ return a.key == d.key })) items.push({key: d.key, d: d, ty: d.y, lx: d.x, o: Math.max(0, k*4 - 3)}) })
    var g = A.g
    dodge(items, 13, g.plotTop + 4, g.plotBottom - 2)
    var cx0 = c.width + 8
    var sel = L.end.selectAll('g.endl').data(items, function(d){ return d.key })
    sel.exit().remove()
    var en = sel.enter().append('g.endl')
    en.append('path.leader')
    en.append('text.halo-t')
    en.append('text.fg-t')
    sel = en.merge(sel).st({opacity: function(d){ return d.o }})
    sel.each(function(d){
      var gg = d3.select(this)
      var parts = d.moving && d.d.short ? d.d.short : d.d.parts
      ;['text.halo-t', 'text.fg-t'].forEach(function(s){
        var t = gg.select(s).at({x: cx0, y: d.ly + 4})
        var p = t.selectAll('tspan').data(parts)
        p.exit().remove()
        p.enter().append('tspan').merge(p).attr('class', function(q){ return q.c }).text(function(q){ return q.t })
      })
      gg.select('path.leader').attr('d', 'M' + (d.lx + 1) + ',' + d.ty + 'L' + (c.width + 2) + ',' + d.ty + 'L' + (cx0 - 2) + ',' + d.ly)
        .classed('lit', !!d.d.lit)
    })
    sel.select('text.fg-t').st({opacity: 1})
    L.end.st({opacity: o == null ? 1 : o})
  }

  // ------------------------------------------------------------------------------------------------ not ranked
  var REASON = {round: 'round', runrate: 'run rate', listing: 'listing', ttm: '12 months', event: 'not a fiscal year',
    fund: 'fund gains', gross: 'gross sales', managed: 'operators’ staff', oneoff: 'one-off', book: 'book equity',
    nonmember: 'not in S&P 500', excluded: 'parent staff only', missing: '–'}
  function reasonOf(p){ return p.why == 'small' ? staff(p.row.emp) + ' staff' : REASON[p.why] || p.why }
  // the cursor year's companies that can't be ranked, above the middle half
  function naEntries(fr, year, n){
    var mm = fr.mm, b = mm.band[year], top = mm.top[year] || []
    var bar = top.length >= 20 ? top[19].pe : b ? b.p75 : 0
    return (mm.notRanked[year] || []).filter(function(p){ return p.pe > bar }).slice(0, n)
  }
  var naHit = []
  function drawNA(o){
    naHit = []
    if (!wide){ L.na.html(''); drawNAList(); return }
    var fr = F, g = fr.g, cx = c.width + endW + 14
    var ents = naEntries(fr, state.year, 12)
    L.na.st({opacity: o == null ? 1 : o})
    // a hairline, not a track: the column is a list of values on the chart's scale
    L.na.selectAll('rect.na-panel').data([0]).enter().append('rect.na-panel').at({fill: '#cdd2d7'})
    L.na.select('rect.na-panel').at({x: cx - .5, y: g.plotTop, width: 1, height: g.plotBottom - g.plotTop})
    var cap = L.na.selectAll('text.na-cap').data([0])
    cap.enter().append('text.na-cap').merge(cap).at({x: cx - 7, y: -14}).text('Not ranked, ' + state.year)
    var lid = litId()
    var items = ents.map(function(p){
      var z = fr.zone(p.pe)
      var y = z > 0 ? g.plotTop + 5 : fr.Y(p.pe)
      var parts = [{t: nameOf(p.id) + ' ', c: 'na-nm' + (p.id == lid ? ' lit' : ''), w: p.id == lid ? 700 : 400},
        {t: pe(p) + (z > 0 ? ' ↑' : ''), c: 'na-val', w: 600}, {t: ' ' + reasonOf(p), c: 'na-why'}]
      return {key: p.id, p: p, ty: y, y: y, up: z > 0, parts: parts, w: partsWidth(parts, 11)}
    })
    dodge(items, 12.5, g.plotTop + 4, g.plotBottom)
    // labels past the column's width or far from their dots are dropped; the dot stays
    var maxW = naW - 30
    items.forEach(function(d){ d.show = d.w <= maxW && Math.abs(d.ly - d.ty) < 120 })
    // one triangle stands for everything above the scale; their labels say ↑
    var marks = items.filter(function(d){ return !d.up })
    if (items.some(function(d){ return d.up })) marks.push({key: 'up', up: true, y: g.plotTop + 4})
    var dots = L.na.selectAll('path.na-dot').data(marks, function(d){ return d.key })
    dots.exit().remove()
    dots.enter().append('path.na-dot').merge(dots)
      .at({d: function(d){ return d.up ? 'M' + (cx - 4) + ',' + (d.y + 3) + 'L' + cx + ',' + (d.y - 3.5) + 'L' + (cx + 4) + ',' + (d.y + 3) + 'Z'
        : 'M' + (cx + 3) + ',' + d.y + 'A3,3 0 1,1 ' + (cx - 3) + ',' + d.y + 'A3,3 0 1,1 ' + (cx + 3) + ',' + d.y }})
      .classed('lit', function(d){ return d.key == lid })
    var sel = L.na.selectAll('g.na-l').data(items.filter(function(d){ return d.show }), function(d){ return d.key })
    sel.exit().remove()
    var en = sel.enter().append('g.na-l')
    en.append('path.leader')
    en.append('text.halo-t')
    en.append('text.fg-t')
    sel = en.merge(sel)
    sel.each(function(d){
      var gg = d3.select(this)
      ;['text.halo-t', 'text.fg-t'].forEach(function(s){
        var t = gg.select(s).at({x: cx + 12, y: d.ly + 4})
        var p = t.selectAll('tspan').data(d.parts)
        p.exit().remove()
        p.enter().append('tspan').merge(p).attr('class', function(q){ return q.c }).text(function(q){ return q.t })
      })
      gg.select('path.leader').attr('d', d.up ? null : 'M' + (cx + 4) + ',' + d.y + 'L' + (cx + 10) + ',' + d.ly)
    })
    items.forEach(function(d){
      naHit.push({x0: cx - 7, x1: d.show ? cx + 12 + d.w : cx + 7, y0: Math.min(d.y, d.ly) - 7, y1: Math.max(d.y, d.ly) + 5, p: d.p})
    })
    drawNAList()
  }
  // phones and narrow screens: the same companies as a list under the table
  function drawNAList(){
    if (wide){ naList.html(''); return }
    var ents = naEntries(F, state.year, mobile ? 8 : 10)
    naList.html('')
    if (!ents.length) return
    naList.append('div.na-head').text('Not ranked in ' + state.year)
    var r = naList.appendMany('button.na-row', ents).attr('type', 'button').on('click', function(p){ select(p.id) })
    r.append('span.nm').text(function(p){ return nameOf(p.id) })
    r.append('span.pe').text(function(p){ return pe(p) })
    r.append('span.why').text(reasonOf)
  }

  // ------------------------------------------------------------------------------------------------ dynamic labels
  // the lit company's values where it crosses each decade and at its last fiscal year; inline names of lines that
  // end before 2018; dots where the lit and pinned lines cross the cursor
  function lastFy(mm, id){
    var s = mm.seriesById[id]
    return s && s.pts.length ? s.pts[s.pts.length - 1] : null
  }
  function lastPoint(mm, id){
    var best = null
    model.seriesOf(mm, id).forEach(function(s){ s.pts.forEach(function(p){ if (!best || p.x > best.x) best = p }) })
    return best
  }
  function drawDyn(o){
    var fr = F, mm = fr.mm, lid = litId(), labels = []
    var placed = (fr.placed || []).slice()
    var fits = function(b){ return b.x0 >= -2 && b.x1 <= c.width + (mobile ? 2 : 4) && b.y0 >= fr.g.plotTop - 1 && b.y1 <= c.height }
    var fs = mobile ? 10.5 : 11
    if (lid){
      var s = mm.seriesById[lid], pts = s ? s.pts : []
      var want = []
      pts.forEach(function(p, i){
        if (p.year % 10 == 0 || i == pts.length - 1) want.push(p)
      })
      // the latest event of each kind (run rate, round, 12 months) after the last fiscal year
      var ev = mm.seriesById[lid + '|ev'], lastX = pts.length ? pts[pts.length - 1].x : -1, kinds = {}
      if (ev) ev.pts.forEach(function(p){ if (p.x > lastX && p.why != 'event') kinds[p.why] = p })
      Object.keys(kinds).forEach(function(kd){ want.push(kinds[kd]) })
      want.sort(function(a, b){ return b.x - a.x })
      want.forEach(function(p){
        if (!(p.pe > 0) || fr.zone(p.pe) != 0) return
        var xx = x(p.x), yv = fr.Y(p.pe)
        // a value past the cursor year carries its year, so it can't be read as the cursor's
        var parts = [{t: (p.year != state.year && p === pts[pts.length - 1] ? yy(p.year) + ' ' : '') + pe(p), c: 'dv', w: 700}]
        if (p.row.kind != 'fy') parts.push({t: ' ' + (REASON[p.why] || ''), c: 'dw'})
        var l = {key: 'dv ' + p.key, kind: 'dv', parts: parts, w: partsWidth(parts, fs), p: p}
        var got = tryPlace(l, [{x: xx, y: yv - 7, anchor: 'middle'}, {x: xx, y: yv + 15, anchor: 'middle'},
          {x: xx + 6, y: yv - 5, anchor: 'start'}, {x: xx - 6, y: yv - 5, anchor: 'end'}, {x: xx + 6, y: yv + 12, anchor: 'start'},
          {x: xx - 6, y: yv + 12, anchor: 'end'}], placed, fits)
        if (got){ got.dot = {x: xx, y: yv}; labels.push(got) }
      })
    }
    // names of lines that end before 2018 (the margin column names the rest; phones name every one here)
    var ids = state.picks.slice()
    if (lid && ids.indexOf(lid) < 0) ids.push(lid)
    ids.forEach(function(id){
      var p = lastFy(mm, id) || lastPoint(mm, id)
      if (!p || !(p.pe > 0)) return
      if (!mobile && p.year >= 2018) return
      var xx = x(p.x), yv = fr.Y(p.pe), lit = id == lid
      var parts = [{t: nameOf(id), c: lit ? 'end-lit' : 'end-pick', w: lit ? 700 : 400}]
      var l = {key: 'nm ' + id, kind: 'nm', parts: parts, w: partsWidth(parts, mobile ? 11 : 11.5)}
      var got = tryPlace(l, [{x: xx + 5, y: yv + 4, anchor: 'start'}, {x: xx - 5, y: yv - 6, anchor: 'end'},
        {x: xx - 5, y: yv + 14, anchor: 'end'}, {x: xx, y: yv - 8, anchor: 'middle'}, {x: xx - 5, y: yv - 18, anchor: 'end'},
        {x: xx - 5, y: yv + 26, anchor: 'end'}], placed, fits)
      if (got) labels.push(got)
    })
    renderLabels(L.dyn, labels, o == null ? 1 : o)
    var dl = L.dyn.selectAll('circle.dv-dot').data(labels.filter(function(l){ return l.dot }))
    dl.exit().remove()
    dl.enter().append('circle.dv-dot').at({r: 2.6}).merge(dl).at({cx: function(d){ return d.dot.x }, cy: function(d){ return d.dot.y }})
    L.dyn.selectAll('circle.dv-dot').lower()
  }

  // ------------------------------------------------------------------------------------------------ cursor
  function drawCursor(){
    var g = L.cursor, fr = F, mm = fr.mm
    var cx = fr.xs(state.year)
    var line = g.selectAll('path.cur').data([0])
    line.enter().append('path.cur').merge(line).at({d: 'M' + cx + ',' + fr.g.plotTop + 'V' + (c.height + 3)})
    var yl = g.selectAll('text.cursor-year').data([0])
    yl.enter().append('text.cursor-year').merge(yl).at({x: cx, y: c.height + 15, textAnchor: 'middle'}).text(state.year)
    // decade labels the bold year would sit on, measured
    var w = measure(String(state.year), 12, 700)/2 + 3
    L.ticks.selectAll('text.tick-x').classed('hidden-by-cursor', function(d){
      return Math.abs(x(d) - cx) < w + measure(String(d), 11)/2
    })
    // where the lit and pinned lines cross the cursor
    var lid = litId(), ids = state.picks.slice()
    if (lid && ids.indexOf(lid) < 0) ids.push(lid)
    var dots = []
    ids.forEach(function(id){
      var p = model.pointAt(mm, id, state.year)
      if (p && p.pe > 0 && fr.zone(p.pe) == 0) dots.push({x: cx, y: fr.Y(p.pe), lit: id == lid})
    })
    var cd = g.selectAll('circle.cur-dot').data(dots)
    cd.exit().remove()
    cd.enter().append('circle.cur-dot').merge(cd).at({cx: function(d){ return d.x }, cy: function(d){ return d.y },
      r: function(d){ return d.lit ? 3.6 : 2.8 }}).classed('lit', function(d){ return d.lit })
    // the mouse's year, when it isn't the cursor's
    var gl = g.selectAll('path.ghost').data(state.ghost != null && state.ghost != state.year ? [state.ghost] : [])
    gl.exit().remove()
    gl.enter().append('path.ghost').merge(gl).at({d: function(y){ return 'M' + fr.xs(y) + ',' + fr.g.plotTop + 'V' + c.height }})
    var hp = state.hover && state.hover.p
    var hd = g.selectAll('circle.hover-dot').data(hp && !hp.why && hp.year != state.year && fr.zone(hp.pe) == 0 ? [hp] : [])
    hd.exit().remove()
    hd.enter().append('circle.hover-dot').at({r: 3.4}).merge(hd).at({cx: function(p){ return x(p.x) }, cy: function(p){ return fr.Y(p.pe) }})
  }

  // ------------------------------------------------------------------------------------------------ readout
  function recordAt(mm, year){
    var r = null
    mm.record.forEach(function(d){ if (d.year <= year) r = d })
    return r
  }
  function focusPoint(id, year){
    var p = model.pointAt(F.mm, id, year)
    if (p) return p
    var ev = F.mm.seriesById[id + '|ev'], hit = null
    if (ev) ev.pts.forEach(function(q){ if (q.year == year) hit = q })
    return hit
  }
  // the parts of a company's short note that are about this metric
  function noteFor(r, metric){
    if (!r.note) return null
    var re = metric == 'rev' ? /revenue|sales/i : metric == 'prof' ? /profit|loss|income|EBITDA/i : /value|valuation|market/i
    var keep = r.note.split(/;\s*/).filter(function(s){ return re.test(s) && !/is an estimate/i.test(s) })
    return keep.length ? keep.join('; ').replace(/^./, function(ch){ return ch.toLowerCase() }) : null
  }
  function readoutSubject(){
    var h = state.hover
    if (h && h.rec) return {rec: h.rec}
    if (h) return {p: h.p}
    if (state.sel){
      var p = focusPoint(state.sel, state.year)
      if (p) return {p: p}
      return {rec: recordAt(F.mm, state.year), missing: state.sel}
    }
    return {rec: recordAt(F.mm, state.year)}
  }
  function drawReadout(){
    // while the mouse reads another year, the readout is about that year
    var mm = F.mm, year = state.hover && state.hover.hy != null ? state.hover.hy : state.year, s = readoutSubject()
    var main = readout.select('.ro-main').html(''), sub = readout.select('.ro-sub').html('')
    readout.select('.ro-year').text(year)
    var unit = METRIC[mm.metric] + ' per employee'
    var p = s.p || (s.rec && s.rec.d), facts = []
    if (s.rec){
      var r = s.rec
      main.append('span.ro-pre').text(r.d.year == year ? 'Record: ' : 'Record since ' + yy(r.d.year) + ': ')
      main.append('span.ro-name').text(fullName(r.d.row))
      main.append('span.ro-val').text(' ' + money(r.pe))
      main.append('span.ro-unit').text(' ' + unit)
      var cov = coverage(mm.metric, year)
      if (cov.sp < FULL) facts.push(cov.n < 90 ? 'only ' + cov.n + ' companies with headcounts in ' + year
        : 'ranked among ' + cov.sp + (year < 1993 ? ' Fortune 500 industrials' : ' S&P 500 members'))
    } else if (p){
      main.append('span.ro-name').text(fullName(p.row) + (p.row.kind != 'fy' ? ', ' + fmtDate(p.row.date) : ''))
      main.append('span.ro-val.lit').text(' ' + pe(p))
      main.append('span.ro-unit').text(' ' + unit)
    } else {
      main.append('span.ro-pre').text('No ' + METRIC[mm.metric] + ' record before ' + mm.start)
    }
    if (p){
      var calc = total(p.total) + ' ÷ ' + staff(p.row.emp) + ' staff'
      sub.append('span.ro-calc').text(calc)
      if (p.mult && !p.why) sub.append('span').text(' · ' + mult(p.mult) + (mobile ? ' median' : ' S&P 500 median'))
      var cav = []
      if (s.p && p.why) cav.push('not ranked: ' + model.caveat(p.row, mm.metric, p.why, F.staff))
      if (p.floor) cav.push('headcount is a floor')
      else if (p.est) cav.push('estimate')
      var nt = noteFor(p.row, mm.metric)
      if (nt) cav.push(nt)
      cav.concat(facts).forEach(function(t){ sub.append('span.ro-cav').text(' · ' + t) })
      sub.append('span').text(' · ')
      sub.append('button.ro-link').attr('type', 'button').text('sources').on('click', function(){ openCard() })
      if (s.p && !isPicked(p.id)) pinLink(p.id)
    }
    if (s.missing){
      var yrs = []
      model.seriesOf(mm, s.missing).forEach(function(q){ q.pts.forEach(function(pt){ yrs.push(pt.year) }) })
      var a = d3.min(yrs), b = d3.max(yrs)
      sub.append('span.ro-miss').text(' · ' + nameOf(s.missing) + ': ' + (yrs.length ? (a == b ? a : a + '–' + b) : 'no ' + METRIC[mm.metric] + ' figures'))
      if (!isPicked(s.missing)) pinLink(s.missing)
    }
    function pinLink(id){
      sub.append('span').text(' · ')
      var full = state.picks.length >= MAX_PICKS
      sub.append('button.ro-link.pin').attr('type', 'button').text(full ? 'pin (5 max)' : 'pin').attr('disabled', full ? true : null)
        .on('click', function(){ pin(id) })
    }
  }
  function announce(t){ live.text(t) }
  // how many companies have a confirmed headcount in a year: the 100+ ranking, whatever the cutoff shown
  function coverage(metric, year){
    var m0 = model.mode(metric, STAFF[0])
    return {sp: m0.spRanked[year] || 0, n: (m0.rankByYear[year] || []).length}
  }

  // ------------------------------------------------------------------------------------------------ table: top 20
  var lastTableT = 0
  function drawTable(animate){
    var mm = F.mm, year = state.year
    var n = mobile && !state.all ? 10 : 20
    var top = (mm.top[year] || []).slice(0, n)
    var b = mm.band[year]
    tableSel.select('.t-title').text('Top ' + n + ' in ' + year)
    tableSel.select('.t-what').text(METRIC[mm.metric] + ' per employee, 2025 dollars · ' + staffLabel(F.staff) + ' staff')
    var ids = {}
    top.forEach(function(d){ ids[d.id] = 1 })
    var extra = []
    var lid = litId()
    if (lid && !ids[lid]){
      var p = state.hover && state.hover.id == lid && state.hover.p && state.hover.p.year == year ? state.hover.p : focusPoint(lid, year)
      if (p) extra.push(Object.assign({}, p, {extra: true}))
    }
    var cols = c.totalWidth < 880 ? 1 : 2, per = Math.ceil(n/cols), rowH = mobile ? 44 : 24
    var data = top.concat(extra)
    var body = tableSel.select('.rows')
    var now = Date.now(), fast = now - lastTableT < 120
    lastTableT = now
    var rows = body.selectAll('button.row').data(data, function(d){ return d.id + (d.extra ? 'x' : '') })
    rows.exit().remove()
    var en = rows.enter().append('button.row').attr('type', 'button').st({opacity: 0})
    ;['rk', 'nm', 'st', 'pe', 'mx'].forEach(function(k){ en.append('span.' + k) })
    en.on('mouseenter', function(d){ if (!touchUI()) setHover({id: d.id, p: d}, true) })
      .on('mouseleave', function(){ if (!touchUI()) setHover(null, true) })
      .on('click', function(d){ select(d.id) })
    rows = en.merge(rows)
    clearTimeout(drawTable.t)
    drawTable.t = setTimeout(function(){ rows.order() }, animate ? 260 : 0)
    // rank order runs down the first column, then the second; a row that changes rank slides to its new place
    function pos(d, i){
      if (d.extra) return {col: 0, y: per*rowH + 10}
      return {col: Math.floor(i/per), y: (i % per)*rowH}
    }
    rows.classed('extra', function(d){ return !!d.extra })
      .classed('pick', function(d){ return isPicked(d.id) })
      .classed('lit', function(d){ return d.id == lid })
      .st({width: function(d){ return d.extra || cols == 1 ? '100%' : 'calc(50% - 14px)' }})
      .st({transition: animate && !fast ? 'transform .22s ease-out, opacity .22s' : 'opacity .22s'})
      .st({transform: function(d, i){ var q = pos(d, i); return 'translate(' + (q.col ? 'calc(100% + 28px)' : '0px') + ',' + q.y + 'px)' }})
      .st({opacity: 1})
    rows.select('.rk').text(function(d){ return d.rank || '–' })
    rows.select('.nm').text(function(d){
      if (!d.extra || !d.why) return nameOf(d.id)
      return nameOf(d.id) + ' (' + (d.why == 'small' ? 'under ' + comma(F.staff) + ' staff' : d.why == 'unconfirmed' ? 'headcount not confirmed' : reasonOf(d)) + ')'
    })
    rows.select('.st').text(function(d){ return staff(d.row.emp) })
    rows.select('.pe').text(function(d){ return pe(d) })
    rows.select('.mx').text(function(d){ return d.why ? '' : mult(d.mult) })
    rows.attr('aria-label', function(d){ return (d.rank ? '#' + d.rank + ' ' : '') + fullName(d.row) + ', ' + pe(d) + ' per employee' })
    body.st({height: (per*rowH + (extra.length ? rowH + 10 : 0)) + 'px'})
    tableSel.select('.rows-head.c2').st({display: cols == 2 ? null : 'none'})
    var all = mm.rankByYear[year] || []
    var nCur = all.filter(function(d){ return !d.row.sp }).length
    var foot = []
    if (b) foot.push('S&P 500 median in ' + year + ': <b>' + money(b.p50) + '</b>')
    if (all.length) foot.push(comma(all.length) + ' ranked: ' + comma(all.length - nCur) + (year < 1993 ? ' Fortune 500 industrials in the S&P 500' : ' S&P 500 members')
      + (nCur ? ' and ' + nCur + ' hand-researched' : ''))
    var spr = coverage(mm.metric, year).sp
    if (year >= 1993 && spr < FULL && b) foot.push('Headcounts confirmed for ' + spr + ' of about 500 members')
    if (!all.length) foot.push('No company with ' + staffLabel(F.staff) + ' staff and a ' + METRIC[mm.metric] + ' figure in ' + year)
    tableSel.select('.t-foot').html(foot.join('. ') + '.')
    var more = tableSel.select('.t-more').st({display: mobile ? null : 'none'})
    more.text(state.all ? 'Show 10' : 'Show 20').on('click', function(){ state.all = !state.all; drawTable(false) })
  }
  function touchUI(){ return mobile || (window.matchMedia && matchMedia('(hover: none)').matches) }

  // ------------------------------------------------------------------------------------------------ the card
  // the readout's company-year: its four figures, the plotted value, a caveat, its own line, and who published it
  var PUB = {'sec.gov': 'SEC filing', 'data.sec.gov': 'SEC filing', 'money.cnn.com': 'Fortune 500', 'fortune.com': 'Fortune',
    'companiesmarketcap.com': 'companiesmarketcap.com', 'finance.yahoo.com': 'Yahoo Finance', 'query2.finance.yahoo.com': 'Yahoo Finance',
    'techcrunch.com': 'TechCrunch', 'find-and-update.company-information.service.gov.uk': 'Companies House', 'cnbc.com': 'CNBC',
    'bloomberg.com': 'Bloomberg', 'news.bgov.com': 'Bloomberg Government', 'news.bloomberglaw.com': 'Bloomberg Law',
    'bloomberglinea.com': 'Bloomberg Línea', 'bloomberglinea.com.br': 'Bloomberg Línea', 'bnnbloomberg.ca': 'BNN Bloomberg',
    'bloombergquint.com': 'Bloomberg Quint', 'kfgo.com': 'Reuters', 'whbl.com': 'Reuters', 'reuters.com': 'Reuters',
    'ft.com': 'Financial Times', 'wsj.com': 'Wall Street Journal', 'blogs.wsj.com': 'Wall Street Journal',
    'nytimes.com': 'New York Times', 'businessinsider.com': 'Business Insider', 'theinformation.com': 'The Information',
    'efinancialcareers.com': 'eFinancialCareers', 'efinancialcareers.co.uk': 'eFinancialCareers', 'forbes.com': 'Forbes',
    'forbes.com.au': 'Forbes', 'wired.com': 'Wired', 'theverge.com': 'The Verge', 'cnn.com': 'CNN', 'foxbusiness.com': 'Fox Business',
    'institutionalinvestor.com': 'Institutional Investor', 'hedgeweek.com': 'Hedgeweek', 'stockanalysis.com': 'stockanalysis.com',
    'reveliolabs.com': 'Revelio Labs', 'swissinfo.ch': 'Swissinfo', 'thestar.com.my': 'The Star', 'research.contrary.com': 'Contrary Research',
    'sacra.com': 'Sacra', 'api.finmindtrade.com': 'Taiwan exchange filings', 'twse.com.tw': 'Taiwan Stock Exchange',
    'www1.hkexnews.hk': 'HKEX filing', 'storage.courtlistener.com': 'court filing', 'gao.gov': 'GAO', 'home.treasury.gov': 'U.S. Treasury',
    'arxiv.org': 'arXiv', 'allabolag.se': 'Allabolag', 'cdn.financialreports.eu': 'company report', 'live.euronext.com': 'Euronext',
    'api.coingecko.com': 'CoinGecko', 'coinmarketcap.com': 'CoinMarketCap', 'api.llama.fi': 'DefiLlama', 'news.crunchbase.com': 'Crunchbase',
    'siliconangle.com': 'SiliconANGLE', 'gamedeveloper.com': 'Game Developer', 'acquired.fm': 'Acquired', 'latimes.com': 'Los Angeles Times',
    'sfchronicle.com': 'San Francisco Chronicle', 'irishtimes.com': 'Irish Times', 'aljazeera.com': 'Al Jazeera', 'tass.com': 'TASS',
    'themoscowtimes.com': 'Moscow Times', 'euronews.com': 'Euronews', 'prnewswire.com': 'PR Newswire', 'einpresswire.com': 'EIN Presswire',
    'fool.com': 'Motley Fool', 'nbcnews.com': 'NBC News', 'entrepreneur.com': 'Entrepreneur', 'xinhuanet.com': 'Xinhua'}
  var CDN = /cloudfront\.net$|amazonaws\.com$|ctfassets\.net$|sanity\.io$|q4cdn\.com$|optimizely\.com$|paperturn-view\.com$/
  function hostOf(u){
    var h = u.replace(/^https?:\/\//, '').split('/')[0].toLowerCase().replace(/^www\./, '').replace(/:\d+$/, '')
    if (h == 'web.archive.org'){
      var inner = u.split(/\/web\/\d+[a-z_]*\//)[1]
      if (inner) return hostOf(/^https?:/.test(inner) ? inner : 'http://' + inner)
    }
    return h
  }
  function publisher(u, r){
    if (!u) return null
    if (!/^https?:/.test(u)) return u                     // S&P sources are already names
    var h = hostOf(u)
    if (PUB[h]) return PUB[h]
    if (CDN.test(h)) return shortName(r) + ' report'
    var parts = h.split('.'), lab = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2]
    var key = (r.key || '').toLowerCase().replace(/[^a-z]/g, '')
    if (key && (lab.replace(/[^a-z]/g, '').indexOf(key.slice(0, 5)) >= 0 || key.indexOf(lab.replace(/[^a-z]/g, '').slice(0, 5)) >= 0))
      return shortName(r)
    return h
  }
  function openCard(){
    state.card = true
    renderCard()
  }
  function closeCard(){
    state.card = false
    cardSel.classed('open', false).html('')
  }
  function cardPoint(){
    var s = state.sel ? focusPoint(state.sel, state.year) : null
    if (s) return s
    var r = recordAt(F.mm, state.year)
    return r ? r.d : null
  }
  function renderCard(){
    if (!state.card) return
    var p = cardPoint()
    if (!p){ closeCard(); return }
    var r = p.row, mm = F.mm
    var card = cardSel.classed('open', true).html('')
    var ro = readout.node()
    card.st({top: (ro.offsetTop + ro.offsetHeight + 2) + 'px'})
    var head = card.append('div.card-head')
    head.append('div.card-name').text(fullName(r))
    head.append('button.card-x').attr('type', 'button').attr('aria-label', 'Close').text('×').on('click', closeCard)
    var when = r.kind == 'fy' ? 'Fiscal ' + r.year : fmtDate(r.date)
    var tag = model.tagOf(r)
    card.append('div.card-sub').text([when, tag, r.sp ? 'S&P 500 member' : r.scope == 'curated' ? 'hand-researched' : ''].filter(Boolean).join(' · '))
    var rows = [
      ['Employees', staff(r.emp) + (r.empFloor ? ' or more' : ''), null],
      ['Revenue', total(r.rev) + (r.revType == 'estimate' ? ' (estimate)' : r.revType == 'run_rate' ? ' (run rate)' : ''), 'rev'],
      ['Profit', total(r.prof) + (r.profType == 'estimate' ? ' (estimate)' : ''), 'prof'],
      [r.valueType == 'valuation' ? 'Valuation' : r.valueType == 'equity_proxy' ? 'Book equity' : 'Market value',
        r.value != null && r.valueType ? total(r.value) : '–', 'value']
    ]
    var t = card.append('table.card-table')
    var tr = t.appendMany('tr', rows).classed('on', function(d){ return d[2] == mm.metric })
    tr.append('td').text(function(d){ return d[0] })
    tr.append('td').text(function(d){ return d[1] })
    var tr2 = t.append('tr.per')
    tr2.append('td').text('Per employee')
    var td = tr2.append('td')
    td.append('b').text(pe(p))
    var v = model.amount(r, mm.metric)
    if (v != null && r.emp && r.year < 2025 && money(v/r.emp) != money(p.pe)) td.append('span.nom').text(' (' + money(v/r.emp) + ' in ' + r.year + ' dollars)')
    var cav = []
    if (p.why) cav.push('Not ranked: ' + model.caveat(r, mm.metric, p.why, F.staff))
    if (p.floor) cav.push('the headcount is a floor, so this is an upper bound')
    var nt = noteFor(r, mm.metric)
    if (nt) cav.push(nt)
    if (r.fixed) cav.push('corrected here: ' + r.fixed)
    if (cav.length) card.append('div.card-caveat').text(cav.join('; ').replace(/^./, function(ch){ return ch.toUpperCase() }))
    sparkline(card.append('div.card-spark'), p)
    // sources, by publisher
    var srcs = []
    ;[['staff', r.src.emp], ['revenue', r.src.rev], ['profit', r.src.prof], ['value', r.src.value]].forEach(function(q){
      if (!q[1]) return
      var name = publisher(q[1], r), known = srcs.filter(function(o){ return o.name == name })[0]
      if (known) known.what.push(q[0])
      else srcs.push({name: name, u: /^https?:/.test(q[1]) ? q[1] : null, what: [q[0]]})
    })
    var sd = card.append('div.card-src')
    sd.append('span').text(srcs.length > 1 ? 'Sources: ' : 'Source: ')
    srcs.forEach(function(q, i){
      if (i) sd.append('span').text('; ')
      if (q.u) sd.append('a').at({href: q.u, target: '_blank', rel: 'noopener'}).text(q.name)
      else sd.append('span').text(q.name)
      if (srcs.length > 1) sd.append('span.what').text(' (' + q.what.join(', ') + ')')
    })
    if (r.scope == 'curated' && r.origin != 'bulk')
      card.append('div.card-notes').append('a').at({href: 'notes/' + r.key + '.json', target: '_blank', rel: 'noopener'}).text('research notes')
  }
  // the company's own line in this metric, log scale over its own range, this year marked
  function sparkline(sel, p){
    var pts = []
    var s = F.mm.seriesById[p.id]
    if (s) s.pts.forEach(function(q){ if (q.pe > 0) pts.push(q) })
    if (p.row.kind != 'fy' && p.pe > 0) pts.push(p)
    pts.sort(function(a, b){ return a.x - b.x })
    if (pts.length < 2) return sel.remove()
    var W = Math.max(200, Math.round(sel.node().getBoundingClientRect().width) || 300), H = 62, m = {l: 3, r: 3, t: 14, b: 14}
    var svg = sel.append('svg').at({width: W, height: H})
    var xs = d3.scaleLinear().domain(d3.extent(pts, function(q){ return q.x })).range([m.l, W - m.r])
    var ext = d3.extent(pts, function(q){ return q.pe })
    if (ext[0] == ext[1]) ext = [ext[0]/2, ext[1]*2]
    var ys = d3.scaleLog().domain(ext).range([H - m.b, m.t])
    var d = ''
    for (var i = 1; i < pts.length; i++){
      var u = pts[i - 1], v = pts[i]
      if (v.x - u.x > 5.6 || u.row.kind != v.row.kind) continue
      d += 'M' + xs(u.x) + ',' + ys(u.pe) + 'L' + xs(v.x) + ',' + ys(v.pe)
    }
    svg.append('path').at({d: d, fill: 'none', stroke: '#111', strokeWidth: 1.3})
    // the high and the low, named where they are
    var hi = pts.reduce(function(a, q){ return q.pe > a.pe ? q : a }), lo = pts.reduce(function(a, q){ return q.pe < a.pe ? q : a })
    ;[[hi, -5], [lo, 12]].forEach(function(e){
      var q = e[0], xx = xs(q.x)
      svg.append('text.spark-v').at({x: Math.max(14, Math.min(W - 14, xx)), y: ys(q.pe) + e[1], textAnchor: 'middle'}).text(money(q.pe))
    })
    if (p.pe > 0) svg.append('circle').at({cx: xs(p.x), cy: ys(p.pe), r: 3, fill: ORANGE, stroke: '#fff', strokeWidth: 1})
    var lab = sel.append('div.spark-axis')
    lab.append('span').text(pts[0].year)
    lab.append('span').text(pts[pts.length - 1].year)
  }

  // ------------------------------------------------------------------------------------------------ render
  var trans = null
  function renderMarks(A, B, k){
    drawBand(A, B, k)
    drawField(k)
    drawRecordStep(A, B, k)
    drawLines(k)
  }
  function full(){
    fieldTracks = buildTracks(F, F, function(s){ return !s.ev }, function(p){ return p.field })
    rebuildLines(F, F)
    drawAxis(F, F, 1, {frame: F, o: 1})
    renderMarks(F, F, 1)
    renderLabels(L.labels, F.labels, 1)
    drawEnd(F, F, 1)
    drawDyn()
    drawNA()
    drawCursor()
    drawReadout()
    drawTable(false)
    renderCard()
  }
  // the lit or pinned set changed: lines, names, readout and table
  function refreshFocus(){
    rebuildLines(F, F)
    drawLines(1)
    drawEnd(F, F, 1)
    drawDyn()
    drawNA()
    drawCursor()
    drawReadout()
    drawTable(false)
  }

  // ------------------------------------------------------------------------------------------------ state changes
  function clampYear(year){ return Math.max(F.mm.firstYear, Math.min(Y_LAST, year)) }
  function setYear(year, opts){
    year = clampYear(Math.round(year))
    if (year == state.year) return
    state.year = year
    drawCursor()
    drawDyn()
    drawNA()
    drawReadout()
    drawTable(true)
    renderCard()
    if (opts && opts.announce) announce(year)
  }
  function setHover(h, fromTable){
    var same = (h && h.id) == (state.hover && state.hover.id) && (h && h.p) == (state.hover && state.hover.p) && (h && h.rec) == (state.hover && state.hover.rec)
      && (h && h.hy) == (state.hover && state.hover.hy)
    if (same) return
    var lidBefore = litId()
    state.hover = h
    if (litId() != lidBefore){
      rebuildLines(F, F)
      drawLines(1)
      drawEnd(F, F, 1)
      drawDyn()
      drawNA()
      drawTable(false)
    }
    drawCursor()
    drawReadout()
  }
  function isPicked(id){ return state.picks.indexOf(id) >= 0 }
  // select: light a company until something else is selected; nothing is pinned
  function select(id){
    state.sel = id || null
    refreshFocus()
    renderCard()
    writeHash()
  }
  function pin(id){
    if (!isPicked(id)){
      if (state.picks.length >= MAX_PICKS){ flashFull(); return false }
      state.picks.push(id)
    }
    state.sel = id
    drawChips()
    refreshFocus()
    writeHash()
    announce(nameOf(id) + ' pinned')
    return true
  }
  function unpin(id){
    state.picks = state.picks.filter(function(d){ return d != id })
    if (state.sel == id) state.sel = null
    drawChips()
    refreshFocus()
    renderCard()
    writeHash()
  }
  function flashFull(){
    chipNote.text('5 at most: remove one first').classed('flash', true)
    clearTimeout(flashFull.t)
    flashFull.t = setTimeout(function(){ chipNote.text('').classed('flash', false) }, 2600)
  }
  function presetActive(d){
    return state.metric == d.metric && state.staff == d.staff && state.picks.length == d.picks.length
      && d.picks.every(function(k){ return isPicked('c:' + k) })
  }
  function applyPreset(d){
    var ids = d.picks.map(function(k){ return 'c:' + k }).filter(function(id){ return rowOf[id] })
    state.picks = ids.slice(0, MAX_PICKS)
    state.sel = ids[0] || null
    drawChips()
    var go = {metric: d.metric, staff: d.staff, year: d.year}
    if (d.metric == state.metric && d.staff == state.staff){
      setYear(d.year)
      refreshFocus()
      writeHash()
    } else change(go)
    syncControls()
  }

  // metric or staff cutoff: labels off (150ms), marks move (700ms), new labels on (220ms); the readout and the
  // table change at the end
  var timer = null
  function change(o){
    var metric = o.metric || state.metric, minStaff = o.staff || state.staff
    if (metric == state.metric && minStaff == state.staff && !trans) return
    if (timer){ timer.stop(); timer = null; trans = null }
    var A = F
    state.metric = metric
    state.staff = minStaff
    syncControls()
    var B = makeFrame(metric, minStaff)
    B.labels = makeLabels(B)
    state.hover = null
    fieldTracks = buildTracks(A, B, function(s){ return !s.ev }, function(p){ return p.field })
    rebuildLines(A, B)
    var T1 = 150, T2 = 700, T3 = 220
    trans = {A: A, B: B}
    var ease = d3.easeCubicInOut, phase = 0
    timer = d3.timer(function(el){
      if (el < T1){
        var o1 = 1 - el/T1
        L.labels.st({opacity: o1}); L.dyn.st({opacity: o1}); L.na.st({opacity: o1}); L.cursor.st({opacity: o1})
        drawAxis(A, B, 0, {frame: A, o: o1})
        return
      }
      if (el < T1 + T2){
        if (!phase){
          phase = 1; L.labels.html(''); L.dyn.html(''); L.na.html(''); L.cursor.html('')
          L.ticks.selectAll('text.tick-x').classed('hidden-by-cursor', false)
        }
        var k = ease((el - T1)/T2)
        drawAxis(A, B, k, {frame: A, o: 0})
        renderMarks(A, B, k)
        drawEnd(A, B, k)
        return
      }
      if (phase < 2){
        phase = 2
        timer.stop(); timer = null; trans = null
        F = B
        if (o.year) state.year = clampYear(o.year)
        else state.year = clampYear(state.year)
        L.labels.st({opacity: 1}); L.dyn.st({opacity: 1}); L.na.st({opacity: 1}); L.cursor.st({opacity: 1})
        full()
        ;[L.labels, L.dyn, L.na, L.cursor, L.ticks.selectAll('text.tick-y, text.strip-label, text.axis-title')].forEach(function(l){
          l.st({opacity: 0}).transition().duration(T3).st({opacity: 1})
        })
        writeHash()
      }
    })
  }

  // ------------------------------------------------------------------------------------------------ pointer + keys
  var pointIndex = null, pointIndexFor = null
  function indexPoints(){
    var mm = F.mm
    pointIndex = {}
    mm.series.forEach(function(s){
      if (s.ev) return
      s.pts.forEach(function(p){ if (p.field) (pointIndex[p.year] = pointIndex[p.year] || []).push(p) })
    })
    pointIndexFor = F
  }
  // the line, record or challenger nearest the pointer in this year
  function nearest(year, px, py, radius){
    if (pointIndexFor !== F) indexPoints()
    var fr = F, mm = fr.mm, best = null, bd = radius
    function consider(p, d){ if (d < bd){ bd = d; best = {id: p.id, p: p} } }
    ;(pointIndex[year] || []).forEach(function(p){ consider(p, Math.abs(fr.Y(p.pe) - py)) })
    // shown lines win ties, and their events and unranked years count too
    var lid = litId(), ids = state.picks.concat(lid ? [lid] : [])
    ids.forEach(function(id){
      model.seriesOf(mm, id).forEach(function(s){
        s.pts.forEach(function(p){
          if (s.ev){ var dx = x(p.x) - px, dy = fr.Y(p.pe) - py; consider(p, Math.sqrt(dx*dx + dy*dy) - 1) }
          else if (p.year == year) consider(p, Math.abs(fr.Y(p.pe) - py) - 2)
        })
      })
    })
    mm.challengers.forEach(function(d){
      if (d.year != year) return
      var dy = fr.Y(d.pe) - py
      if (Math.abs(dy) < bd){ bd = Math.abs(dy); best = {id: d.id, p: d.d} }
    })
    var rec = recordAt(mm, year)
    if (rec){
      var d = Math.abs(fr.Y(rec.pe) - py)
      if (d < Math.min(bd + 2, radius*.8)) best = {id: rec.d.id, p: rec.d, rec: rec}
    }
    return best
  }
  // static labels that select their company: record holders and challengers
  function labelAt(px, py){
    var hit = null
    ;(F.labels || []).forEach(function(l){
      if (l.kind != 'rec' && l.kind != 'chal') return
      var b = boxOf(l)
      if (px >= b.x0 - 2 && px <= b.x1 + 2 && py >= b.y0 - 3 && py <= b.y1 + 3) hit = l
    })
    return hit
  }
  function marginAt(px, py){
    for (var i = 0; i < naHit.length; i++){
      var b = naHit[i]
      if (px >= b.x0 && px <= b.x1 && py >= b.y0 && py <= b.y1) return {id: b.p.id, p: b.p}
    }
    return null
  }
  function goRecord(d){
    setYear(d.year)
    select(d.id)
  }
  function bindPointer(){
    var ov = L.overlay
    function at(){
      var p = d3.mouse(ov.node())
      return {px: p[0], py: p[1], year: Math.floor(x.invert(Math.max(0, Math.min(c.width - .01, p[0]))))}
    }
    var down = null
    ov.on('pointerdown', function(){
      var e = d3.event
      down = {x: e.clientX, y: e.clientY, type: e.pointerType, scrub: false}
    })
    // the mouse reads the chart without moving it: hovering lights the nearest line and shows its year in the
    // readout, with a faint guide; a click or a drag moves the year (and the table) there
    ov.on('pointermove', function(){
      if (trans) return
      var e = d3.event, q = at()
      if (down){
        var dx = e.clientX - down.x, dy = e.clientY - down.y
        if (!down.scrub && Math.abs(dx) > (down.type == 'mouse' ? 4 : 8) && Math.abs(dx) > Math.abs(dy)) down.scrub = true
        if (down.scrub && q.px <= c.width){ state.ghost = null; setYear(q.year); drawCursor(); return }
      }
      if (e.pointerType != 'mouse') return
      var inPlot = q.px <= c.width + 2 && q.py <= c.height + 4
      var hy = clampYear(q.year)
      var h = inPlot ? nearest(hy, q.px, q.py, 9) : marginAt(q.px, q.py)
      if (h && inPlot) h.hy = hy
      ov.style('cursor', h || (inPlot && labelAt(q.px, q.py)) ? 'pointer' : inPlot ? 'crosshair' : null)
      state.ghost = inPlot ? hy : null
      setHover(h)
      drawCursor()
    })
    ov.on('pointerup', function(){
      if (trans || !down) return
      var e = d3.event, q = at()
      var moved = Math.abs(e.clientX - down.x) + Math.abs(e.clientY - down.y)
      var touch = down.type != 'mouse'
      if (!down.scrub && moved < (touch ? 12 : 5)){
        var inPlotX = q.px <= c.width + 2
        var lab = inPlotX && labelAt(q.px, q.py)
        if (lab){ goRecord(lab.kind == 'rec' ? lab.d : {year: lab.d.year, id: lab.d.id}); down = null; return }
        if (inPlotX) setYear(q.year)
        var h = inPlotX ? nearest(state.year, q.px, q.py, touch ? 22 : 9) : marginAt(q.px, q.py)
        if (touch) state.hover = null
        if (h && h.rec) goRecord(h.rec.d)
        else select(h ? h.id : null)
      }
      writeHash()
      down = null
    })
    ov.on('pointercancel', function(){ down = null })
    ov.on('pointerleave', function(){
      if (d3.event.pointerType != 'mouse') return
      state.ghost = null
      setHover(null)
      drawCursor()
      writeHash()
    })
  }
  chartSel.attr('tabindex', 0).attr('aria-label', 'Chart. Left and right arrows step through the years.')
  chartSel.on('keydown', function(){
    var e = d3.event
    if (trans) return
    if (e.key == 'ArrowLeft' || e.key == 'ArrowRight' || e.key == 'Home' || e.key == 'End'){
      e.preventDefault()
      var y = state.year
      if (e.key == 'ArrowLeft') y--
      if (e.key == 'ArrowRight') y++
      if (e.key == 'Home') y = F.mm.firstYear
      if (e.key == 'End') y = Y_LAST
      setYear(y, {announce: true})
      writeHash()
    }
  })
  d3.select(document).on('keydown.hvrecord', function(){
    if (d3.event.key != 'Escape') return
    if (state.card){ closeCard(); return }
    setHover(null)
    if (state.sel) select(null)
  })

  // ------------------------------------------------------------------------------------------------ finder
  var results = [], cur = -1
  function search(q){
    q = q.trim().toLowerCase()
    if (!q) return []
    var out = []
    index.forEach(function(d){
      var n = d.name.toLowerCase(), i = n.indexOf(q), score = null
      if (i == 0 || d.short.toLowerCase().indexOf(q) == 0) score = 0
      else if (i > 0 && /[\s&.\-]/.test(n[i - 1])) score = 1
      else if (d.alt.indexOf(q) >= 0) score = 2
      else if (i > 0) score = 3
      if (score == null) return
      out.push({d: d, score: score + (d.curated ? 0 : .5)})
    })
    out.sort(function(a, b){ return a.score - b.score || a.d.name.localeCompare(b.d.name) })
    return out.slice(0, 8).map(function(o){ return o.d })
  }
  // the years this company has in the current metric
  function yearsOf(id){
    var ys = []
    model.seriesOf(F.mm, id).forEach(function(s){ s.pts.forEach(function(p){ ys.push(p.year) }) })
    if (!ys.length) return 'no ' + METRIC[state.metric] + ' figures'
    var a = d3.min(ys), b = d3.max(ys)
    return a == b ? String(a) : a + '–' + b
  }
  function drawList(){
    input.attr('aria-expanded', results.length ? 'true' : 'false')
    list.classed('open', results.length > 0)
    var o = list.selectAll('div.opt').data(results, function(d){ return d.id })
    o.exit().remove()
    var en = o.enter().append('div.opt').attr('role', 'option')
    en.append('span.n')
    en.append('span.v')
    o = en.merge(o).order()
    o.attr('id', function(d, i){ return 'hv-opt-' + i })
      .classed('sel', function(d, i){ return i == cur })
      .attr('aria-selected', function(d, i){ return i == cur })
      .on('mousedown', function(d){ d3.event.preventDefault(); choose(d) })
    o.select('.n').text(function(d){ return d.name })
    o.select('.v').text(function(d){ return yearsOf(d.id) })
    input.attr('aria-activedescendant', cur >= 0 ? 'hv-opt-' + cur : null)
  }
  function choose(d){
    input.property('value', '')
    results = []; cur = -1
    drawList()
    // a pin when there's room; past five, the company is only lit
    if (!pin(d.id)) select(d.id)
    var p = focusPoint(d.id, state.year)
    if (!p){
      var lp = lastPoint(F.mm, d.id)
      if (lp) setYear(Math.min(Y_LAST, lp.year))
    }
    writeHash()
    input.node().blur()
  }
  input.on('input', function(){ results = search(this.value); cur = results.length ? 0 : -1; drawList() })
  input.on('keydown', function(){
    var e = d3.event
    if (e.key == 'ArrowDown'){ e.preventDefault(); cur = Math.min(results.length - 1, cur + 1); drawList() }
    else if (e.key == 'ArrowUp'){ e.preventDefault(); cur = Math.max(0, cur - 1); drawList() }
    else if (e.key == 'Enter'){ if (results[cur]) choose(results[cur]) }
    else if (e.key == 'Escape'){ input.property('value', ''); results = []; cur = -1; drawList() }
  })
  input.on('blur', function(){ setTimeout(function(){ results = []; cur = -1; drawList() }, 120) })
  function drawChips(){
    var ch = chips.selectAll('span.chip').data(state.picks, String)
    ch.exit().remove()
    var en = ch.enter().append('span.chip')
    en.append('button.chip-n').attr('type', 'button')
    en.append('button.chip-x').attr('type', 'button').text('×')
    ch = en.merge(ch).order()
    ch.classed('lit', function(id){ return id == state.sel })
    ch.select('.chip-n').text(function(id){ return nameOf(id) }).on('click', function(id){ select(state.sel == id ? null : id) })
    ch.select('.chip-x').attr('aria-label', function(id){ return 'Remove ' + nameOf(id) }).on('click', function(id){ unpin(id) })
    syncControls()
  }

  // ------------------------------------------------------------------------------------------------ url hash
  // #metric/year/staff/pins/selected, e.g. #prof/2025/100/tether,janestreet/tether
  function writeHash(){
    clearTimeout(writeHash.t)
    writeHash.t = setTimeout(function(){
      var h = '#' + state.metric + '/' + state.year + '/' + state.staff + '/' + (state.picks.map(slug).join(',') || '-')
        + (state.sel ? '/' + slug(state.sel) : '')
      h = h.replace(/\/-$/, '')
      if (location.hash != h){ hashOwn = h; history.replaceState(null, '', location.pathname + location.search + h) }
    }, 60)
  }
  var hashOwn = null
  function readHash(){
    var h = (location.hash || '').replace(/^#/, '').split('/')
    var o = {metric: state.metric, staff: state.staff, year: state.year, picks: [], sel: null}
    if (METRIC[h[0]]) o.metric = h[0]
    if (+h[1]) o.year = +h[1]
    var i = 2
    if (STAFF.indexOf(+h[2]) >= 0){ o.staff = +h[2]; i = 3 }
    if (h[i] && h[i] != '-') o.picks = h[i].split(',').map(function(s){ return bySlug[decodeURIComponent(s)] }).filter(Boolean).slice(0, MAX_PICKS)
    if (h[i + 1]) o.sel = bySlug[decodeURIComponent(h[i + 1])] || null
    return o
  }
  d3.select(window).on('hashchange.hvrecord', function(){
    if (location.hash == hashOwn) return
    var o = readHash()
    state.picks = o.picks
    state.sel = o.sel
    drawChips()
    if (o.metric != state.metric || o.staff != state.staff) change({metric: o.metric, staff: o.staff, year: o.year})
    else { state.year = clampYear(o.year); full() }
  })

  // ------------------------------------------------------------------------------------------------ go
  var start = readHash()
  Object.assign(state, {metric: start.metric, staff: start.staff, year: start.year, picks: start.picks, sel: start.sel})
  layout()
  syncControls()
  F = makeFrame(state.metric, state.staff)
  state.year = clampYear(state.year)
  F.labels = makeLabels(F)
  drawChips()
  full()
  root.classed('loaded', true)
  ;(window.requestIdleCallback || function(f){ return setTimeout(f, 400) })(function(){
    ['rev', 'prof', 'value'].forEach(function(m){ STAFF.forEach(function(s){ model.mode(m, s) }) })
  })
  d3.select(document).on('pointerdown.hvrecord', function(){
    var e = d3.event, t = e.target
    if (!t.closest) return
    if (state.card && !t.closest('.card, .ro-link, .chart')) closeCard()
  })
  var lastW = window.innerWidth, rT
  d3.select(window).on('resize.hvrecord', function(){
    if (window.innerWidth == lastW) return
    lastW = window.innerWidth
    clearTimeout(rT)
    rT = setTimeout(function(){
      if (timer){ timer.stop(); timer = null; trans = null }
      layout()
      syncControls()
      F = makeFrame(state.metric, state.staff)
      F.labels = makeLabels(F)
      full()
    }, 150)
  })
  // for checking in a headless browser
  window.hvRecord = {state: state, frame: function(){ return F }, change: change, setYear: setYear, select: select, pin: pin,
    unpin: unpin, applyPreset: applyPreset, openCard: openCard, nearest: nearest, model: model, PRESETS: PRESETS,
    busy: function(){ return !!trans }}
}
