window.views = window.views || {}

;(function(){
  var cssHref = (document.currentScript && document.currentScript.src || '').replace(/\.js(\?.*)?$/, '.css')

  // the artists other-museum-shows.json was searched for; moma = their MoMA constituent keys
  var ROWS = [
    {key: 'Neurath',           name: 'Neurath / Isotype', moma: ['38463']},
    {key: 'Du Bois',           name: 'Du Bois',           moma: ['41988', '141516']},
    {key: 'Lupi',              name: 'Giorgia Lupi',      moma: ['67122', 'n-accurat']},
    {key: 'Koblin',            name: 'Aaron Koblin',      moma: ['n-aaron-koblin']},
    {key: 'Lombardi',          name: 'Mark Lombardi',     moma: ['22980']},
    {key: 'Stamen',            name: 'Stamen',            moma: ['n-stamen-design', 'n-stamen', 'n-cassidy-curtis-stamen-design', 'n-geraldine-sarmiento-stamen-design', 'n-eric-rodenbeck']},
    {key: 'Fry',               name: 'Ben Fry',           moma: ['32964']},
    {key: 'Posavec',           name: 'Stefanie Posavec',  moma: ['39150']},
    {key: 'Levin',             name: 'Golan Levin',       moma: ['39123']},
    {key: 'Harris/Kamvar',     name: 'Harris & Kamvar',   moma: ['33156', '33158']},
    {key: 'Wattenberg/Viégas', name: 'Wattenberg & Viégas', moma: ['33166', '33165']},
    {key: 'Cooper',            name: 'Muriel Cooper',     moma: ['49059']},
    {key: 'Fragapane',         name: 'Federica Fragapane', moma: ['136154']},
    {key: 'Felton',            name: 'Nicholas Felton',   moma: ['39155']},
    {key: 'Paley',             name: 'W. Bradford Paley', moma: ['n-w-bradford-paley']},
    {key: 'Hawkins',           name: 'Ed Hawkins',        moma: ['137296']},
  ]
  var NAVY = '#1d3557'

  window.views['elsewhere'] = function(sel, data){
    if (cssHref && !document.querySelector('link[href="' + cssHref + '"]')){
      d3.select('head').append('link').at({rel: 'stylesheet', href: cssHref})
    }

    var showById = {}
    data.shows.forEach(function(s){ showById[s.id] = s })

    // columns: MoMA shows holding a row artist's work, plus every other-museum show
    var cols = []
    var momaCols = {}
    var rows = ROWS.map(function(r, i){
      var row = {i: i, key: r.key, name: r.name, cells: {}, nMoma: 0, nElse: 0}
      r.moma.forEach(function(aid){
        var a = data.artists[aid]
        if (!a) return
        a.works.forEach(function(wid){
          var w = data.works[wid]
          if (!w) return
          w.shows.forEach(function(sid){
            var s = showById[sid]
            if (!s) return
            if (!momaCols[sid]){
              momaCols[sid] = {
                id: 'm' + sid, moma: true, museum: s.venue || 'MoMA', title: s.title,
                year: s.year, sort: s.start || String(s.year), dates: s.start ? s.start.slice(0, 7) : String(s.year),
                url: s.url || 'https://www.moma.org/calendar/exhibitions/' + sid, verified: true, rowKeys: {}
              }
              cols.push(momaCols[sid])
            }
            var c = momaCols[sid]
            var cell = row.cells[c.id] = row.cells[c.id] || {works: []}
            if (!cell.works.some(function(d){ return d.id == wid })){
              cell.works.push({id: wid, title: w.title, by: w.artist_display, year: w.year_made})
            }
            c.rowKeys[r.key] = true
          })
        })
      })
      return row
    })
    var rowByKey = {}
    rows.forEach(function(r){ rowByKey[r.key] = r })

    data.other_museums.forEach(function(o, i){
      var isPS1 = /MoMA PS1/.test(o.museum)
      var c = {
        id: 'o' + i, moma: isPS1, museum: o.museum, title: o.title, year: o.start_year || o.year,
        sort: String(o.start_year || o.year) + (o.dates || ''), dates: o.dates, url: o.url,
        verified: o.verified, curators: o.curators, works: o.works, rowKeys: {}
      }
      ;(o.moma_overlap || []).forEach(function(k){
        var r = rowByKey[k]
        if (!r) return
        r.cells[c.id] = {works: []}
        c.rowKeys[k] = true
      })
      cols.push(c)
    })

    cols.forEach(function(c){
      c.n = d3.keys(c.rowKeys).length
      rows.forEach(function(r){ if (r.cells[c.id]) c.moma ? r.nMoma++ : r.nElse++ })
    })
    cols.sort(function(a, b){ return a.year - b.year || d3.ascending(a.sort, b.sort) || b.moma - a.moma })
    rows.sort(function(a, b){ return b.nElse - a.nElse || b.nMoma - a.nMoma || a.i - b.i })

    // dom
    sel.html('').classed('v-elsewhere', true)
    sel.append('h3').text('Beyond MoMA')

    var state = {cols: 'matched'}
    var controls = sel.append('div.controls')
    var ctl = controls.append('div.ctl')
    ctl.append('span').text('Shows')
    var toggle = ctl.append('div.toggle')
    var opts = [{key: 'matched', label: 'with these artists'}, {key: 'all', label: 'all'}]
    var btns = toggle.appendMany('button', opts).text(function(d){ return d.label })
      .on('click', function(d){ state.cols = d.key; render() })

    var scroll = sel.append('div.scroll')
    var svg = scroll.append('svg')

    var tt = d3.select('body').selectAppend('div.v-elsewhere-tt.tooltip.tooltip-hidden')

    function showTip(c, r){
      var html = '<div class="tt-museum">' + esc(c.museum) + ' · ' + esc(c.dates || c.year) + '</div>'
        + '<div class="tt-title">' + esc(c.title) + '</div>'
      var who = d3.keys(c.rowKeys).map(function(k){ return rowByKey[k].name })
      if (who.length) html += '<div class="tt-who">' + esc(who.join(', ')) + '</div>'
      var works = []
      if (r && r.cells[c.id] && r.cells[c.id].works.length){
        works = r.cells[c.id].works.map(function(w){ return w.by + ', ' + w.title + (w.year ? ' (' + w.year + ')' : '') })
      } else if (c.works){
        works = c.works
      }
      if (works.length){
        html += '<div class="tt-works">' + works.slice(0, 5).map(function(w){
          return '<div>' + esc(w.length > 140 ? w.slice(0, 138) + '…' : w) + '</div>'
        }).join('') + (works.length > 5 ? '<div>+' + (works.length - 5) + ' more</div>' : '') + '</div>'
      }
      if (!c.verified) html += '<div class="tt-note">unverified</div>'
      tt.html(html).classed('tooltip-hidden', false)
      var e = d3.event, x = e.pageX + 14, y = e.pageY + 14
      var node = tt.node(), tw = node.offsetWidth
      if (x + tw > window.innerWidth + window.pageXOffset - 8) x = e.pageX - tw - 14
      tt.st({left: x, top: y})
    }
    function hideTip(){ tt.classed('tooltip-hidden', true) }

    function render(){
      btns.classed('on', function(d){ return d.key == state.cols })
      var cs = state.cols == 'all' ? cols : cols.filter(function(c){ return c.n })

      var width = Math.min(1000, sel.node().getBoundingClientRect().width || 1000)
      var narrow = width < 560
      var labelW = narrow ? 128 : 140
      var countW = 104
      var cw = Math.max(9, Math.min(16, Math.floor((width - labelW - countW - 4) / cs.length)))
      var rh = narrow ? 18 : 20
      var top = 30, bottom = 26
      var gridW = cw * cs.length
      var W = labelW + gridW + countW
      var H = top + rh * rows.length + bottom

      svg.html('').at({width: W, height: H})
      var g = svg.append('g')

      var colX = {}
      cs.forEach(function(c, i){ colX[c.id] = labelW + i * cw })

      // panel chrome
      g.append('rect').at({x: labelW, y: top, width: gridW, height: rh * rows.length, fill: '#EAECED'})
      g.appendMany('line', d3.range(1, rows.length)).at({
        x1: labelW, x2: labelW + gridW, y1: function(d){ return top + d * rh }, y2: function(d){ return top + d * rh },
        stroke: '#fff', strokeWidth: 1
      })

      // year labels under the grid where the year turns over, spaced out
      var lastX = -100, lastY = null
      var yearTicks = []
      cs.forEach(function(c){
        var x = colX[c.id]
        if (c.year !== lastY && x - lastX > 30){ yearTicks.push({x: x, year: c.year}); lastX = x }
        lastY = c.year
      })
      g.appendMany('line', yearTicks).at({
        x1: function(d){ return d.x }, x2: function(d){ return d.x },
        y1: top + rh * rows.length, y2: top + rh * rows.length + 5, stroke: '#999'
      })
      g.appendMany('text.year', yearTicks).at({x: function(d){ return d.x }, y: top + rh * rows.length + 16})
        .text(function(d){ return d.year })

      // count headers double as the key: open square = MoMA show, filled = elsewhere
      var hx = W - 44
      g.append('rect').at({x: hx - 8, y: top - 15, width: 7, height: 7, fill: '#fff', stroke: NAVY, strokeWidth: 1.5})
      g.append('text.head').at({x: hx - 12, y: top - 8, textAnchor: 'end'}).text('MoMA').st({fill: NAVY})
      g.append('rect').at({x: W - 7, y: top - 15, width: 7, height: 7, fill: NAVY})
      g.append('text.head').at({x: W - 11, y: top - 8, textAnchor: 'end'}).text('else')

      var colG = g.appendMany('g.col', cs).translate(function(c){ return [colX[c.id], 0] })
      colG.append('rect.col-hit').at({x: 0, y: top - 10, width: cw, height: rh * rows.length + 10})
      colG.append('rect').at({x: 1, y: top - 6, width: cw - 2, height: 3, fill: function(c){ return c.moma ? NAVY : '#bbb' }})
      colG
        .on('mouseover', function(c){
          d3.select(this).classed('hover', true)
          var r = rows[Math.floor((d3.mouse(svg.node())[1] - top) / rh)]
          rowG.classed('hover', function(d){ return d == r && r.cells[c.id] })
          showTip(c, r && r.cells[c.id] ? r : null)
        })
        .on('mousemove', function(c){
          var r = rows[Math.floor((d3.mouse(svg.node())[1] - top) / rh)]
          rowG.classed('hover', function(d){ return d == r && r.cells[c.id] })
          showTip(c, r && r.cells[c.id] ? r : null)
        })
        .on('mouseout', function(){ d3.select(this).classed('hover', false); rowG.classed('hover', false); hideTip() })
        .on('click', function(c){ if (c.url) window.open(c.url, '_blank', 'noopener') })

      var rowG = g.appendMany('g.row', rows).translate(function(r, i){ return [0, top + i * rh] })
      rowG.append('text.row-label')
        .classed('zero', function(r){ return !r.nElse })
        .at({x: labelW - 8, y: rh / 2 + 4, textAnchor: 'end'}).st({fontSize: narrow ? 11 : 12})
        .text(function(r){ return r.name })
      rowG.append('text.count.moma').classed('zero', function(r){ return !r.nMoma })
        .at({x: W - 56, y: rh / 2 + 4}).text(function(r){ return r.nMoma })
      rowG.append('text.count').classed('zero', function(r){ return !r.nElse })
        .at({x: W - 11, y: rh / 2 + 4}).text(function(r){ return r.nElse })

      var s = Math.max(5, Math.min(rh, cw) - 4)
      rowG.each(function(r){
        var cells = cs.filter(function(c){ return r.cells[c.id] })
        d3.select(this).appendMany('rect.cell', cells).at({
          x: function(c){ return colX[c.id] + (cw - s) / 2 + (c.moma ? .75 : 0) },
          y: (rh - s) / 2 + (1),
          width: function(c){ return c.moma ? s - 1.5 : s },
          height: function(c){ return c.moma ? s - 1.5 : s },
          fill: function(c){ return c.moma ? '#fff' : NAVY },
          fillOpacity: function(c){ return c.verified ? 1 : .4 },
          stroke: function(c){ return c.moma ? NAVY : 'none' },
          strokeWidth: 1.5, pointerEvents: 'none'
        })
      })
    }

    render()
    var lastW = null
    window.addEventListener('resize', function(){
      var w = sel.node().getBoundingClientRect().width
      if (w !== lastW){ lastW = w; render() }
    })
  }

  function esc(s){
    return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c] })
  }
})()
