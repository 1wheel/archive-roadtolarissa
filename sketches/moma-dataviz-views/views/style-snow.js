// style-snow: after John Snow's map of cholera deaths around the Broad Street pump (On the Mode of Communication of
// Cholera, 2nd ed., 1855). The Expression of Data wall in Full Disclosure (2026), drawn from installation photo IN2628.11
// at its measured positions: each work's frame is a house outlined in black, the section text a block, and the one
// leaflet pocket, which holds the only text about the nine works, is the pump. Snow's stacked bars, one per case, become
// one bar per earlier MoMA themed show (2008–2025) the work was in: black = documented, gray = known only from the
// hand-built show list. Dashed lines walk from each frame to the pocket. #1 (Genomic Cartography) hangs as the wallpaper,
// so its bars stand at the wall's left edge. Hover: nearest frame, block or pocket; Shift freezes; tap locks.
// Data: data/p-wall-numbers.json (wall geometry, leaflet) and data/s2-storyline.json (earlier showings), matched by title.
window.views = window.views || {}
window.views['style-snow'] = function(sel){
  var root = sel.append('div.ssn')
  root.append('h3').html('after John Snow, <i>On the Mode of Communication of Cholera</i> (1855)')
  var legend = root.append('div.ssn-leg')
  var wrap = root.append('div.ssn-wrap').attr('data-sweep', 1)
  root.append('div.ssn-src').text('Source: installation photo IN2628.11 (positions), the Full Disclosure gallery handout (leaflet numbers and words), MoMA exhibition records for the 17 themed shows of 2008–2026 that hung data vis.')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var inside = false, g = null, lastW = 0
  var esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c])
  var norm = t => String(t).toLowerCase().replace(/[^a-z0-9 ]/g, '').trim()

  Promise.all([fetch('data/p-wall-numbers.json?v=1796379461').then(r => r.json()), fetch('data/s2-storyline.json?v=1796366956').then(r => r.json())]).then(res => {
    var wall = res[0], story = res[1]
    var showById = {}
    story.shows.forEach(s => showById[s.id] = s)
    // works: the wallpaper plus the frames (History Flow's two prints are one work, two frames)
    var works = [wall.wallpaper].concat(wall.frames.filter((f, i, a) => a.findIndex(o => o.n == f.n) == i))
    works.forEach(w => {
      w.frames = wall.frames.filter(f => f.n == w.n)
      var t = norm(w.title), cands = story.pieces.filter(p => norm(p.t) == t)
      w.match = 'exact title'
      if (!cands.length){ cands = story.pieces.filter(p => t.startsWith(norm(p.t)) || norm(p.t).startsWith(t)); w.match = 'title prefix: “' + (cands[0] ? cands[0].t : '') + '”' }
      if (cands.length != 1){ w.match = cands.length ? 'ambiguous title match, not counted' : 'no match in the show records'; w.piece = null; w.cases = []; return }
      w.piece = cands[0]
      w.cases = w.piece.apps.map(a => Object.assign({s: showById[a.show]}, a)).filter(a => a.s && a.s.y < 2026)
    })
    var nDoc = d3.sum(works, w => w.cases.filter(c => c.ev == 'documented').length), nHand = d3.sum(works, w => w.cases.filter(c => c.ev != 'documented').length)
    legend.html('<span><i class="ssn-k bar"></i>earlier themed show, documented <b>' + nDoc + '</b></span>'
      + '<span><i class="ssn-k bar hand"></i>hand-built show list only <b>' + nHand + '</b></span>'
      + '<span><i class="ssn-k pump"></i>leaflet pocket <b>' + wall.counts.leaflet_words.toLocaleString() + '</b> words</span>'
      + '<span><i class="ssn-k walk"></i>walk to the leaflet</span>'
      + '<span>wall labels <b>' + wall.counts.wall_labels + '</b></span>')

    var ph = wall.photo, wb = ph.wall
    var fx = v => (v - wb[0])/(wb[2] - wb[0]), fy = v => (v - wb[1])/(wb[3] - wb[1])
    var aspect = (wb[3] - wb[1])*ph.h/((wb[2] - wb[0])*ph.w)

    function render(){
      var W = wrap.node().getBoundingClientRect().width
      if (!W || W == lastW) return
      lastW = W
      var phone = W < 600, M = phone ? 10 : 22
      var iw = W - 2*M, ih = iw*aspect, H = ih + 2*M
      var X = v => M + fx(v)*iw, Y = v => M + fy(v)*ih
      var box = b => ({x: X(b[0]), y: Y(b[1]), w: X(b[2]) - X(b[0]), h: Y(b[3]) - Y(b[1])})
      var BT = phone ? 2.2 : 4, BG = phone ? 1 : 1.5   // bar thickness and gap
      g = {items: []}
      wrap.html('')
      var svg = wrap.append('svg').at({width: W, height: H})
      svg.append('rect.ssn-paper').at({width: W, height: H})
      svg.append('rect.ssn-border').at({x: 3, y: 3, width: W - 6, height: H - 6})
      svg.append('rect.ssn-border.in').at({x: 6, y: 6, width: W - 12, height: H - 12})
      // the wall is papered with #1 (Genomic Cartography's letter grid): a fine stipple under everything
      var pat = svg.append('defs').append('pattern').attr('id', 'ssn-stip').attr('patternUnits', 'userSpaceOnUse').at({width: 6, height: 5})
      pat.append('rect').at({x: 1, y: 2, width: 2.2, height: .7, fill: '#7d7262', opacity: .45})
      svg.append('rect.ssn-wall').at({x: M, y: M, width: iw, height: ih}).attr('fill', 'url(#ssn-stip)')
      // the wallpaper's street name runs up the wall's left edge
      var pump = box(wall.pocket_box), pc = [pump.x + pump.w/2, pump.y + pump.h/2]
      var lay = svg.append('g')
      var walks = lay.append('g'), blocks = lay.append('g'), bars = lay.append('g'), labs = lay.append('g')

      // section text: a block of hatching, like Snow's built-up squares
      var tb = box(wall.text_box)
      blocks.append('rect.ssn-text').at({x: tb.x, y: tb.y, width: tb.w, height: tb.h})
      for (var yy = tb.y + 5; yy < tb.y + tb.h - 2; yy += phone ? 3 : 4)
        blocks.append('line.ssn-hatch').at({x1: tb.x + 4, x2: tb.x + tb.w - 4, y1: yy, y2: yy})
      if (!phone) labs.append('text.ssn-name').at({x: tb.x + tb.w/2, y: tb.y - 4, textAnchor: 'middle'}).text('section text')
      g.items.push({kind: 'text', b: tb})

      works.forEach(w => {
        var fr = w.frames.length ? w.frames.map(f => box(f.box)) : null
        if (fr){
          fr.forEach(b => {
            blocks.append('rect.ssn-frame').at({x: b.x, y: b.y, width: b.w, height: b.h})
            // walk from the frame's nearest edge point to the pocket
            var ex = Math.max(b.x, Math.min(pc[0], b.x + b.w)), ey = Math.max(b.y, Math.min(pc[1], b.y + b.h))
            walks.append('path.ssn-walk').at({d: 'M' + ex + ',' + ey + 'L' + pc[0] + ',' + pc[1]})
          })
          var b = fr[0]
          // Snow's bars: stacked from the house front (the frame's top edge) inward
          var bw = Math.min(b.w*.62, phone ? 22 : 54)
          w.cases.forEach((c, i) => bars.append('rect.ssn-bar').classed('hand', c.ev != 'documented')
            .at({x: b.x + 3, y: b.y + 3 + i*(BT + BG), width: bw, height: BT}))
          fr.forEach(b => labs.append('text.ssn-num').at({x: b.x + b.w - 3, y: b.y + (phone ? 8 : 11), textAnchor: 'end'}).text(w.n))
          if (!phone) labs.append('text.ssn-name').at({x: b.x + 3, y: b.y + b.h - 4}).text(w.short.length > 22 ? w.short.slice(0, 21) + '…' : w.short)
          w.boxes = fr
        } else {
          // the wallpaper: bars at the wall's left edge, its name running up that edge
          var bx = {x: M + 4, y: M + ih*.06, w: phone ? 22 : 54, h: w.cases.length*(BT + BG) + 4}
          w.cases.forEach((c, i) => bars.append('rect.ssn-bar').classed('hand', c.ev != 'documented')
            .at({x: bx.x, y: bx.y + i*(BT + BG), width: bx.w, height: BT}))
          labs.append('text.ssn-street').at({x: bx.x + bx.w + 5, y: bx.y + (phone ? 6 : 9)})
            .text(phone ? '1 wallpaper' : '1 · genomic cartography, hung as the wallpaper')
          w.boxes = [bx]
        }
        g.items.push({kind: 'work', w: w, b: w.boxes})
      })
      // the pump
      blocks.append('rect.ssn-pocket').at({x: pump.x, y: pump.y, width: pump.w, height: pump.h})
      blocks.append('circle.ssn-pump').at({cx: pc[0], cy: pc[1], r: phone ? 3 : 4.5})
      labs.append('text.ssn-pumplab').at({x: pc[0], y: pump.y + pump.h + (phone ? 9 : 12), textAnchor: 'middle'}).text(phone ? 'leaflets' : 'leaflet pocket')
      g.items.push({kind: 'pump', b: pump})
      g.items.forEach(it => it.boxes = it.b.length ? it.b : [it.b])
      g.sel = svg.append('g.ssn-sel')
      svg.append('rect.ssn-hit').at({width: W, height: H})
        .on('mousemove', move).on('mouseleave', leave)
        .on('click', function(){ d3.event.stopPropagation(); pick(d3.mouse(this)) })
    }

    function pick(m){
      var best = null, bd = Infinity
      g.items.forEach(it => it.boxes.forEach(b => {
        var dx = Math.max(b.x - m[0], 0, m[0] - b.x - b.w), dy = Math.max(b.y - m[1], 0, m[1] - b.y - b.h)
        var d = Math.sqrt(dx*dx + dy*dy) || -1/(b.w*b.h)   // inside two: the smaller one
        if (d < bd){ bd = d; best = it }
      }))
      if (best) show(best)
    }
    function show(it){
      g.sel.html('')
      g.sel.appendMany('rect.ssn-lit', it.boxes).at({x: b => b.x - 2, y: b => b.y - 2, width: b => b.w + 4, height: b => b.h + 4})
      var html
      if (it.kind == 'work'){
        var w = it.w
        html = '<div class="ssn-kk">#' + w.n + ' on the leaflet · ' + w.leaflet_words + ' words there · no wall label</div>'
          + '<div class="ssn-t">' + esc(w.title) + '</div>'
          + '<div class="ssn-s">' + esc(w.maker) + ', ' + esc(w.year) + ' · shown as ' + esc(w.shown_as) + '</div>'
          + '<div class="ssn-v">' + (w.cases.length ? w.cases.length + ' earlier themed show' + (w.cases.length > 1 ? 's' : '') + ':' : 'no earlier themed show') + '</div>'
          + w.cases.map(c => '<div class="ssn-c' + (c.ev != 'documented' ? ' hand' : '') + '"><i></i>' + c.s.y + ' ' + esc(c.s.title) + (c.ev != 'documented' ? ' · hand-built list only' : '') + '</div>').join('')
          + '<div class="ssn-b">matched to the show records by ' + esc(w.match) + '</div>'
      } else if (it.kind == 'pump'){
        html = '<div class="ssn-t">Leaflet pocket</div><div class="ssn-s">one leaflet for the wall: ' + wall.counts.wall + ' works, '
          + wall.counts.leaflet_words.toLocaleString() + ' words; ' + wall.counts.wall_labels + ' wall labels</div>'
          + '<div class="ssn-s">the rest of the show: ' + wall.counts.rest + ' works, ' + wall.counts.rest_labels + ' with their own labels</div>'
      } else {
        html = '<div class="ssn-t">Section text</div><div class="ssn-s">the wall’s panel of section text</div>'
      }
      tip.html(html).classed('tooltip-hidden', false).classed('ssn-tip', true)
      var e = d3.event
      if (!e || e.pageX == null) return
      tip.st({left: 0})
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX)), top: top})
    }
    function move(){
      inside = true
      if (d3.event.shiftKey && tip.classed('ssn-tip')) return
      pick(d3.mouse(this))
    }
    function leave(){ inside = false; if (!d3.event.shiftKey) hide() }
    function hide(){
      if (g && g.sel) g.sel.html('')
      tip.classed('tooltip-hidden', true).classed('ssn-tip', false)
    }

    render()
    d3.select(window).on('resize.ssn', render)
      .on('keyup.ssn', () => { if (d3.event.key == 'Shift' && !inside && tip.classed('ssn-tip')) hide() })
    d3.select('body').on('click.ssn', () => { if (tip.classed('ssn-tip')) hide() })
  })
}
