// p-wall-numbers: the Expression of Data wall in Full Disclosure (2026) as a measured elevation of installation photo IN2628.11.
// Gray wall with procedural chromosome-letter wallpaper (#1, Genomic Cartography, hung as the wallpaper), the other works as
// thumbnails at their measured boxes with a black square holding their leaflet number (History Flow's two prints are both 6),
// the section text as six gray bars, the leaflet pocket as a white slot. Toggle: as hung | with the leaflet (the leaflet's
// title, maker, year and medium line as dashed tombstones beside each frame; a numbered list under the wall when narrow) |
// as made (navy = shown as made, gray dashed = not, gray dotted = unclear, with made → shown chips) | photo (crossfade to the
// hotlinked photo, numbers stay on top; the button removes itself if the photo fails). Under the wall, all 22 works in the
// show: this wall (no labels) and the rest of the show (own labels). Hover = nearest item, so the tooltip never drops between frames;
// on phones a tap opens a card under the wall instead.
// Data: data/p-wall-numbers.json, built by data/build_p-wall-numbers.py.
window.views = window.views || {}
window.views['p-wall-numbers'] = function(sel){
  var STATES = [['hung', 'as hung'], ['leaf', 'with the leaflet'], ['made', 'as made'], ['photo', 'photo']]
  var AS = {yes: 'as made', no: 'not as made', unclear: 'unclear', unknown: 'not recorded'}
  // the section text: title, then two paragraphs (x, y, width, height as fractions of the panel)
  var BARS = [[.09, .07, .42, .04], [.09, .19, .82, .075], [.09, .3, .82, .075], [.09, .41, .56, .075], [.09, .6, .82, .075], [.09, .71, .64, .075]]
  // leaflet entries beside their frames on wide screens: width (wall fraction) and the sides to try in order (tl = above,
  // left-aligned; bl = below, left-aligned; rb / rt = right, bottom / top-aligned). Each slides along its side to the first
  // spot clear of every frame, the text panel, the pocket and the entries placed before it; placed in TORDER.
  var TOMB = {1: [.27, ['rt']], 2: [.17, ['tl', 'rb', 'bl']], 4: [.145, ['tl', 'bl', 'rb']], 3: [.15, ['bl', 'rb']],
    5: [.15, ['rb', 'bl']], 6: [.15, ['tl', 'rb', 'bl']], 9: [.17, ['tl', 'bl']], 8: [.14, ['bl', 'rb']], 7: [.12, ['bl', 'tl']]}
  var TORDER = [1, 2, 4, 3, 5, 6, 9, 8, 7]

  var root = sel.append('div.pwn.s-hung')
  root.append('h3').text('Expression of Data wall, Full Disclosure 2026: nine works, no wall labels')
  var read = root.append('div.pwn-read')
  var controls = root.append('div.pwn-controls')
  var key = root.append('div.pwn-key')
  var wrap = root.append('div.pwn-wrap')
  var card = root.append('div.pwn-card')
  var list = root.append('div.pwn-list')
  var strip = root.append('div.pwn-strip')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var state = 'hung', photoOK = null

  fetch('data/p-wall-numbers.json?v=1796379461').then(r => r.json()).then(data => {
    var P = data.photo, C = data.counts, wp = data.wallpaper, WF = P.wall
    var byN = {1: wp}
    data.frames.forEach(f => { if (!byN[f.n]) byN[f.n] = f })
    var works = d3.range(1, 10).map(n => byN[n])
    data.frames.forEach(f => { f.w = byN[f.n] })
    var KEY = {
      hung: '<span><i class="k-num">n</i>leaflet number</span>',
      leaf: '<span><i class="k-tomb"></i>leaflet entry, not on the wall</span>',
      made: '<span class="ro">made as software, shown operable: <span class="nw">wall <b>' + C.sw_wall_operable + ' of ' + C.sw_wall + '</b></span> · '
        + '<span class="nw">rest of the show <b>' + C.sw_rest_operable + ' of ' + C.sw_rest + '</b></span></span>'
        + '<span><i class="k-yes"></i>shown as made</span><span><i class="k-no"></i>not as made</span><span><i class="k-unclear"></i>unclear</span>'
        + '<span><i class="k-unknown"></i>not recorded</span>',
      photo: '<span>' + P.credit + '</span>'}

    read.html('<span class="w">wall: <b>' + C.wall + '</b> works · <b>' + C.wall_labels + '</b> labels · <b>' + C.leaflets + '</b> leaflet</span>'
      + '<span class="o">rest of the show: <b>' + C.rest + '</b> works · <b>' + C.rest_labels + '</b> labels</span>')

    var btn = controls.append('div.pwn-toggle').appendMany('button', STATES).text(d => d[1])
      .on('click', d => { d3.event.stopPropagation(); setState(d[0]) })

    // ---- the strip: all 22 works in the show, this wall then the rest of the show
    var runs = [{k: 'wall', t: 'this wall', its: works.map(w => ({w: w, wall: true}))},
                {k: 'rest', t: 'rest of the show', its: data.rest.map(w => ({w: w, wall: false}))}]
    var run = strip.appendMany('div.pwn-run', runs).attr('class', d => 'pwn-run ' + d.k)
    var rt = run.append('div.pwn-rt')
    rt.append('span.t').text(d => d.t)
    rt.append('span.n').text(d => d.its.length)
    rt.append('span.g').html(d => glyph(d.k == 'wall') + (d.k == 'wall' ? 'no label' : 'own label'))
    var thumbs = run.append('div.pwn-thumbs')
    // as made: the strip keeps only the works made as software, ringed by how they were shown (the readout's 1 of 5, 1 of 3)
    var its = thumbs.appendMany('div.pwn-it', d => d.its)
      .attr('class', d => 'pwn-it am-' + d.w.as_made + (d.w.made_mode == 'interactive' || d.w.made_mode == 'live' ? ' sw' : ''))
    var th = its.append('div.pwn-th')
    th.append('img').at({src: d => d.w.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''})
      .on('error', function(){ d3.select(this).remove() })
    its.filter(d => d.wall).append('span.pwn-tn').text(d => d.w.n)
    its.append('div.pwn-gl').html(d => glyph(d.wall))
    thumbs.on('mousemove', function(){ if (!mobile) pickIt(this, false) }).on('mouseleave', () => { if (!mobile) out() })
      .on('click', function(){ d3.event.stopPropagation(); pickIt(this, true) })

    var lastW = 0, W, H, mobile, inline, wall, tb, pb
    function render(){
      var w = wrap.node().getBoundingClientRect().width
      if (!w || w == lastW) return
      lastW = w
      W = Math.floor(w)
      H = Math.round(W*(WF[3] - WF[1])*P.h/((WF[2] - WF[0])*P.w))
      mobile = W < 600
      inline = W >= 900
      var NUM = mobile ? 14 : 16
      root.classed('pwn-mobile', mobile)
      wrap.html('')
      card.classed('on', false).html('')
      wall = wrap.append('div.pwn-wall').st({width: W, height: H})
      var bx = b => ({x: b[0]*W, y: b[1]*H, w: (b[2] - b[0])*W, h: (b[3] - b[1])*H})
      data.frames.forEach(f => { f.b = bx(f.box) })
      var sq1 = {x: mobile ? 5 : 7, y: mobile ? 5 : 7, w: NUM, h: NUM}

      paper(wall.append('canvas.pwn-paper').node(), W, H, wp.bands)
      wall.append('div.pwn-wash')
      wall.append('div.pwn-wallmark')

      // the photo: a crop of IN2628.11 to the wall box, under everything drawn
      if (photoOK !== false){
        var iw = W/(WF[2] - WF[0]), ih = H/(WF[3] - WF[1])
        wall.append('div.pwn-photo').append('img')
          .at({src: P.url, referrerpolicy: 'no-referrer', alt: ''}).st({width: iw, height: ih, left: -WF[0]*iw, top: -WF[1]*ih})
          .on('load', () => { photoOK = true })
          .on('error', function(){ photoOK = false; d3.select(this.parentNode).remove(); dropPhoto() })
      }

      tb = bx(data.text_box)
      wall.append('div.pwn-text').st({left: tb.x, top: tb.y, width: tb.w, height: tb.h})
        .appendMany('i', BARS).st({left: d => d[0]*100 + '%', top: d => d[1]*100 + '%', width: d => d[2]*100 + '%', height: d => d[3]*100 + '%'})
      pb = bx(data.pocket_box)
      var pocket = wall.append('div.pwn-pocket').st({left: pb.x, top: pb.y, width: pb.w, height: pb.h})
      pocket.append('i.sheet')
      pocket.append('i.slot')

      var fr = wall.appendMany('div.pwn-frame', data.frames).attr('class', f => 'pwn-frame ' + f.kind)
        .st({left: f => f.b.x, top: f => f.b.y, width: f => f.b.w, height: f => f.b.h})
      var scr = fr.append('div.pwn-img')
      scr.append('img').at({src: f => f.img, referrerpolicy: 'no-referrer', alt: ''})
        .on('error', function(){ d3.select(this).remove() })
      fr.filter(f => f.kind == 'kiosk').append('div.pwn-shelf')
      wall.appendMany('div.pwn-mark', data.frames).attr('class', f => 'pwn-mark ' + f.as_made + ' ' + f.kind)
        .st({left: f => f.b.x, top: f => f.b.y, width: f => f.b.w, height: f => f.b.h})

      // made -> shown chips on the frame's bottom edge (History Flow: one across both prints); a list when narrow
      if (inline){
        var chips = works.filter(w => w.chip).map(w => {
          var fs = data.frames.filter(f => f.n == w.n)
          return {w: w, x: (d3.min(fs, f => f.b.x) + d3.max(fs, f => f.b.x + f.b.w))/2, y: d3.max(fs, f => f.b.y + f.b.h)}
        })
        wall.appendMany('div.pwn-chip', chips).attr('class', c => 'pwn-chip ' + c.w.as_made).st({left: c => c.x, top: c => c.y})
          .text(c => c.w.chip)
          .each(function(c){   // slide off any other frame it would cover (9's chip runs into 8)
            var cw = this.offsetWidth, ch = this.offsetHeight, x = c.x - cw/2
            data.frames.forEach(f => {
              var b = f.b
              if (f.n != c.w.n && x < b.x + b.w + 4 && b.x < x + cw + 4 && c.y - ch/2 < b.y + b.h && b.y < c.y + ch/2)
                x = c.x > b.x + b.w/2 ? b.x + b.w + 4 : b.x - 4 - cw
            })
            d3.select(this).st({left: Math.max(2, Math.min(W - cw - 2, x)) + cw/2})
          })
        var fz = Math.max(8.6, Math.min(10, 10*W/1008))
        var tombs = wall.appendMany('div.pwn-tomb', TORDER.map(n => byN[n])).st({width: w => TOMB[w.n][0]*W, fontSize: fz})
          .style('transition-delay', (w, i) => i*35 + 'ms').html(tombHTML)
        placeTombs(tombs, [sq1, tb, pb].concat(data.frames.map(f => f.b)))
      }

      var nums = [{w: wp, x: sq1.x, y: sq1.y}].concat(data.frames.map(f => ({w: f.w, x: f.b.x, y: f.b.y})))
      wall.appendMany('div.pwn-num', nums).st({left: d => d.x, top: d => d.y, width: NUM, height: NUM, lineHeight: NUM + 'px'})
        .text(d => d.w.n)

      wall.append('div.pwn-ov')
        .on('mousemove', () => { if (!mobile) pickWall(false) })
        .on('mouseleave', () => { if (!mobile) out() })
        .on('click', () => { d3.event.stopPropagation(); pickWall(true) })
      renderList()
    }

    function placeTombs(tombs, obst){
      var G = 5, placed = []
      var hit = (a, b, m) => a.x < b.x + b.w + m && b.x < a.x + a.w + m && a.y < b.y + b.h + m && b.y < a.y + a.h + m
      var inside = r => r.x >= 2 && r.y >= 2 && r.x + r.w <= W - 2 && r.y + r.h <= H - 2
      var fits = r => inside(r) && !obst.some(b => hit(r, b, 3)) && !placed.some(b => hit(r, b, 4))
      // no clear spot (narrow walls): the spot that covers the least
      var area = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))*Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
      var cover = r => d3.sum(obst.concat(placed), b => area(r, b))
      tombs.each(function(w){
        var tw = this.offsetWidth, th = this.offsetHeight, fs = data.frames.filter(f => f.n == w.n), fb
        if (w.n == 1) fb = obst[0]
        else {
          var x0 = d3.min(fs, f => f.b.x), y0 = d3.min(fs, f => f.b.y)
          fb = {x: x0, y: y0, w: d3.max(fs, f => f.b.x + f.b.w) - x0, h: d3.max(fs, f => f.b.y + f.b.h) - y0}
        }
        var spot = null, least = null, lc = Infinity, side, lside
        TOMB[w.n][1].some(s => {
          var a = s[0], al = s[1], along = a == 't' || a == 'b'
          var x = along ? (al == 'l' ? fb.x : fb.x + fb.w - tw) : a == 'r' ? fb.x + fb.w + G : fb.x - G - tw
          var y = along ? (a == 'b' ? fb.y + fb.h + G : fb.y - G - th) : al == 'b' ? fb.y + fb.h - th : fb.y
          var lim = Math.max(along ? tw : th, along ? fb.w : fb.h)/1.5
          for (var k = 0; k <= lim/2; k++){
            var o = (k % 2 ? -1 : 1)*Math.ceil(k/2)*4
            var r = {x: x + (along ? o : 0), y: y + (along ? 0 : o), w: tw, h: th}
            if (fits(r)){ spot = r; side = s; return true }
            var c = inside(r) ? cover(r) : Infinity
            if (c < lc || !least){ lc = c; least = r; lside = s }
          }
        })
        if (!spot){ spot = least; side = lside }
        placed.push(spot)
        d3.select(this).st({left: spot.x, top: spot.y})
          .style('transform-origin', side[0] == 't' || side == 'rb' ? '0 100%' : '0 0')
      })
    }

    function setState(s){
      state = s
      STATES.forEach(d => root.classed('s-' + d[0], d[0] == s))
      btn.classed('on', d => d[0] == s)
      key.html(KEY[s])
      renderList()
    }

    // narrow screens: the leaflet entries and the made -> shown chips as lists under the wall
    function renderList(){
      list.html('')
      if (inline) return
      if (state == 'leaf') list.append('div.pwn-tl').appendMany('div.pwn-tomb', works).html(tombHTML)
      if (state == 'made') list.append('div.pwn-cl').appendMany('div.pwn-crow', works.filter(w => w.chip))
        .html(w => '<span class="pwn-tn">' + w.n + '</span><b>' + w.short + '</b> <span class="pwn-chip ' + w.as_made + '">' + w.chip + '</span>')
    }

    // ---- hover / tap: nearest item on the wall; open wallpaper is #1
    function items(){
      var arr = data.frames.map(f => ({w: f.w, b: f.b})).concat([{k: 'text', b: tb}, {k: 'pocket', b: pb}])
      if (inline && (state == 'leaf' || state == 'made')){
        var r0 = wall.node().getBoundingClientRect()
        wall.selectAll(state == 'leaf' ? '.pwn-tomb' : '.pwn-chip').each(function(d){
          var r = this.getBoundingClientRect()
          arr.push({w: d.w || d, b: {x: r.left - r0.left, y: r.top - r0.top, w: r.width, h: r.height}})
        })
      }
      return arr
    }
    function pickWall(tap){
      var m = d3.mouse(wall.node()), best = null, bd = Infinity
      items().forEach(it => {
        var dx = Math.max(it.b.x - m[0], 0, m[0] - it.b.x - it.b.w), dy = Math.max(it.b.y - m[1], 0, m[1] - it.b.y - it.b.h)
        var d = Math.sqrt(dx*dx + dy*dy)
        if (d < bd){ bd = d; best = it }
      })
      if (bd > (mobile ? 8 : 24)) best = {w: wp}
      show(best, tap)
    }
    function pickIt(node, tap){
      var e = d3.event, best = null, bd = Infinity
      d3.select(node).selectAll('.pwn-it').each(function(d){
        var r = this.getBoundingClientRect(), dx = r.left + r.width/2 - e.clientX, dy = r.top + r.height/2 - e.clientY, dd = dx*dx + dy*dy
        if (dd < bd){ bd = dd; best = d }
      })
      if (best) show({w: best.w, rest: !best.wall}, tap)
    }

    var shown = null
    function show(it, tap){
      var same = shown && shown.w == it.w && shown.k == it.k
      shown = it
      outline(it)
      its.classed('on', d => !!it.w && d.w == it.w)
      var html = it.k == 'text' ? textHTML() : it.k == 'pocket' ? pocketHTML() : it.rest ? restHTML(it.w) : workHTML(it.w)
      if (mobile){
        if (!tap) return
        if (same && card.classed('on')){ closeCard(); return }
        card.html(html).classed('on', true)
        return
      }
      if (!same || tip.classed('tooltip-hidden')) tip.html(html).classed('tooltip-hidden', false).classed('pwn-tip', true)
      place()
    }
    function outline(it){
      var boxes = it.k ? [it.b]
        : it.w == wp ? [{x: 3, y: 3, w: W - 6, h: H - 6, inset: true}]
        : data.frames.filter(f => f.w == it.w).map(f => f.b)
      var s = wall.selectAll('div.pwn-hl').data(it.rest ? [] : boxes)
      s.exit().remove()
      s.enter().append('div.pwn-hl').merge(s)
        .st({left: b => b.inset ? b.x : b.x - 3, top: b => b.inset ? b.y : b.y - 3, width: b => b.inset ? b.w : b.w + 6, height: b => b.inset ? b.h : b.h + 6})
    }
    function out(){
      shown = null
      if (wall) wall.selectAll('div.pwn-hl').remove()
      its.classed('on', false)
      if (tip.classed('pwn-tip')) tip.classed('tooltip-hidden', true).classed('pwn-tip', false)   // leave other views' tooltips alone
    }
    function closeCard(){ card.classed('on', false).html(''); out() }

    function workHTML(w){
      var fs = data.frames.filter(f => f.n == w.n)
      return (photoOK && w.n != 1 ? crop(fs) : '')
        + '<div class="pwn-tip-h"><span class="pwn-tn">' + w.n + '</span>' + w.title + '</div>'
        + '<div class="pwn-tip-sub">' + w.maker + ' · ' + w.year + '</div>'
        + '<div class="pwn-tip-med">' + w.medium + '</div>'
        + '<div class="pwn-tip-row">wall label: <b>none</b> · leaflet entry: <b>' + w.leaflet_words + '</b> words</div>'
        + '<div class="pwn-tip-row am ' + w.as_made + '">made as ' + w.made_as + ' → shown as ' + w.shown_as + ' <span>' + AS[w.as_made] + '</span></div>'
        + (fs.length > 1 ? '<div class="pwn-tip-row">' + fs.map(f => f.part_note).join(' · ') + '</div>' : '')
        + '<div class="pwn-tip-src">' + w.basis.join(' · ') + '</div>'
    }
    function restHTML(w){
      return (w.img ? '<img class="pwn-tip-img" src="' + w.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
        + '<div class="pwn-tip-h">' + w.title + '</div>'
        + '<div class="pwn-tip-sub">' + w.maker + ' · ' + w.year + '</div>'
        + '<div class="pwn-tip-row">rest of the show · wall label: <b>own</b></div>'
        + '<div class="pwn-tip-row am ' + w.as_made + '">made as ' + w.made_as + ' → shown as ' + w.shown_as + ' <span>' + AS[w.as_made] + '</span></div>'
    }
    function textHTML(){
      return '<div class="pwn-tip-h">Section text</div><div class="pwn-tip-row">titles named: <b>' + data.section_titles + '</b> of 9 · makers named: <b>'
        + data.section_makers + '</b></div><div class="pwn-tip-src">section text, press kit · ' + P.in + '</div>'
    }
    function pocketHTML(){
      return '<div class="pwn-tip-h">Leaflet pocket</div><div class="pwn-tip-row"><b>1</b> leaflet · <b>9</b> numbered entries · <b>'
        + d3.format(',')(C.leaflet_words) + '</b> words</div><div class="pwn-tip-src">handout · ' + P.in + '</div>'
    }
    // the frame as it hung: a crop of IN2628.11 (overflow box + positioned img)
    function crop(fs){
      var pad = .006, px = v => WF[0] + v*(WF[2] - WF[0]), py = v => WF[1] + v*(WF[3] - WF[1])
      var b = [px(d3.min(fs, f => f.box[0])) - pad, py(d3.min(fs, f => f.box[1])) - pad, px(d3.max(fs, f => f.box[2])) + pad, py(d3.max(fs, f => f.box[3])) + pad]
      var cw = Math.min(mobile ? 150 : 190, Math.round((b[2] - b[0])*P.w*.55)), ch = Math.round(cw*(b[3] - b[1])*P.h/((b[2] - b[0])*P.w))
      if (ch > 130){ cw = Math.round(cw*130/ch); ch = 130 }
      var iw = cw/(b[2] - b[0]), ih = ch/(b[3] - b[1])
      return '<div class="pwn-crop" style="width:' + cw + 'px;height:' + ch + 'px"><img src="' + P.url + '" referrerpolicy="no-referrer" onerror="this.parentNode.remove()" style="width:'
        + iw + 'px;height:' + ih + 'px;left:' + (-b[0]*iw) + 'px;top:' + (-b[1]*ih) + 'px"></div>'
    }

    function place(){
      var e = d3.event; if (!e || e.pageX == null) return
      tip.st({left: 0})   // measure unsqueezed: near the right edge the old left shrinks the box to fit
      var tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = Math.max(window.scrollY + 4, e.pageY - th - 12)
      tip.st({left: left, top: top})
    }
    function dropPhoto(){
      btn.filter(d => d[0] == 'photo').remove()
      if (state == 'photo') setState('hung')
    }

    render()
    setState('hung')
    d3.select(window).on('resize.pwn', render)
    d3.select('body').on('click.pwn', () => { out(); card.classed('on', false).html('') })
  })

  function tombHTML(w){
    return '<b><span class="pwn-tn">' + w.n + '</span>' + w.title + '</b><div>' + w.maker + ', ' + w.year + '</div><div class="m">' + w.medium + '</div>'
  }
  function glyph(none){
    return '<svg width="16" height="10" class="pwn-glyph' + (none ? ' none' : '') + '">' + (none
      ? '<rect x=".5" y=".5" width="15" height="9"/>'
      : '<rect x="0" y="0" width="16" height="10"/><path d="M3,3.5H12M3,6.5H9"/>') + '</svg>'
  }
  // Genomic Cartography as hung: rows of A C G T, pink rows where the photo has them
  function paper(node, W, H, bands){
    var dpr = Math.min(2, window.devicePixelRatio || 1)
    node.width = Math.round(W*dpr); node.height = Math.round(H*dpr)
    d3.select(node).st({width: W, height: H})
    var ctx = node.getContext('2d')
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#EAECED'; ctx.fillRect(0, 0, W, H)
    bands.forEach(b => { ctx.globalAlpha = b.a*.8; ctx.fillStyle = '#e7c9d3'; ctx.fillRect(0, (b.y - b.h/2)*H, W, b.h*H) })
    ctx.globalAlpha = 1
    var fs = Math.max(3.2, W/200), lh = fs*1.2
    ctx.font = '600 ' + fs + 'px Menlo, Consolas, monospace'; ctx.textBaseline = 'middle'
    var cw = ctx.measureText('ACGTACGT').width/8, n = Math.ceil(W/cw) + 2
    var seed = 5926, rnd = () => (seed = seed*16807 % 2147483647)/2147483647
    for (var y = lh/2; y < H; y += lh){
      var s = ''
      for (var i = 0; i < n; i++) s += 'ACGT'[Math.floor(rnd()*4)]
      var band = bands.find(b => Math.abs(y/H - b.y) < b.h/2)
      ctx.fillStyle = band ? 'rgba(186,140,162,' + (.45 + .45*band.a) + ')' : '#b9bcc0'
      ctx.fillText(s, -cw*rnd(), y)
    }
  }
}
