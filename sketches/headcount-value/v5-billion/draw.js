// draw.js: the blocks for one year. Every block is drawn at one scale, one css pixel per worker, so a block's area
// is the workers it takes to earn $1 billion. A block is ceil(sqrt N) px wide; the top row is as tall as the
// remainder needs, drawn lighter, so the area stays exact. A block taller than its cell is cut at the cell's top
// (a torn edge, with the full count printed on it). Estimates are drawn lighter.
//
// The cells are a fixed grid, sorted by that year's number, fewest first; when the year or the measure changes the
// blocks move to their new cells and grow or shrink. The grid's height never changes with the year (each measure
// sizes its cells once, to fit the S&P 500's biggest year). Behind every block, at the same scale, a dashed square:
// the S&P 500 as one company that year. Companies that lost money, or have no figures that year, are named in gray
// after the last block.
window.Blocks = (function(){
  var F = V5Fmt
  var LABEL_GAP = 6, NAME_H = 16, SUB_H = 15
  var FONT = "-apple-system, BlinkMacSystemFont, 'Helvetica Neue', Helvetica, Arial, sans-serif"

  function esc(s){ return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;') }

  // drawn width of a block of n workers; its height is n / width
  function widthOf(n){ return n > 0 ? Math.ceil(Math.sqrt(n)) : 0 }

  function Blocks(node, opts){
    this.node = node
    this.opts = opts
    this.slots = {}
    this.order = []
    this.bg = node.appendChild(document.createElement('canvas'))
    this.bg.className = 'b-bg'
    this.spNote = node.appendChild(document.createElement('div'))
    this.spNote.className = 'sp-note'
    this.rest = node.appendChild(document.createElement('div'))
    this.rest.className = 'rest'
    this.timer = null
    // the names in the gray lines open the same card as a block
    var o = opts
    this.rest.addEventListener('mouseover', function(ev){
      var sp = ev.target.closest('.rc')
      if (sp && !o.isTouch()) o.restHover(sp.dataset.id, +sp.dataset.y, ev)
    })
    this.rest.addEventListener('mouseout', function(ev){
      if (ev.target.closest('.rc') && !o.isTouch()) o.restLeave()
    })
    this.rest.addEventListener('click', function(ev){
      var x = ev.target.closest('.rx')
      if (x) { o.restRemove(x.dataset.id, x.dataset.y ? +x.dataset.y : null); return }
      var sp = ev.target.closest('.rc')
      if (sp) o.restPin(sp.dataset.id, +sp.dataset.y, sp)
    })
    this.rest.addEventListener('keydown', function(ev){
      var sp = ev.target.closest('.rc')
      if (sp && (ev.key == 'Enter' || ev.key == ' ')) { o.restPin(sp.dataset.id, +sp.dataset.y, sp); ev.preventDefault() }
    })
  }

  // ---- grid: equal cells, as many per row as fit -------------------------------------------------------------------------
  // need: the side of the S&P 500's square in its biggest year; the cells are that tall (plus room for its note), never
  // taller than they are wide
  Blocks.prototype.layout = function(maxCells, need){
    var W = Math.max(240, this.node.clientWidth), phone = W < 560
    var gap = phone ? 10 : 22, per, cell
    if (phone) { per = 3; cell = Math.floor((W - gap * (per - 1)) / per) }
    else {
      per = Math.max(3, Math.floor((W + gap) / (150 + gap)))
      cell = Math.min(176, Math.floor((W - gap * (per - 1)) / per))
    }
    var cap = Math.max(72, Math.min(cell, Math.ceil((need || cell) + 34)))
    var rowGap = phone ? 16 : 22
    var rows = Math.max(1, Math.ceil(maxCells / per))
    var rowH = cap + LABEL_GAP + NAME_H + SUB_H + rowGap
    this.g = {W: W, phone: phone, gap: gap, per: per, cell: cell, cap: cap, rows: rows, rowH: rowH, rowGap: rowGap,
              height: rows * rowH - rowGap + 6}
    this.node.style.height = this.g.height + 'px'
    var dpr = window.devicePixelRatio || 1
    this.bg.width = Math.round(W * dpr)
    this.bg.height = Math.round(this.g.height * dpr)
    this.bg.style.width = W + 'px'
    this.bg.style.height = this.g.height + 'px'
    this.dpr = dpr
    var self = this
    Object.keys(this.slots).forEach(function(uid){ var s = self.slots[uid]; s.painted = null; s.labKey = null; self.alloc(s) })
  }
  Blocks.prototype.pos = function(i){
    var g = this.g, r = Math.floor(i / g.per), c = i % g.per
    return {x: c * (g.cell + g.gap), y: r * g.rowH}
  }

  // ---- one year: the blocks (sorted), the S&P 500 square, the rest in words ----------------------------------------------
  // cells: [{uid, id, n, est, name, tag, value, sub, pick, removable, aria, year}]
  // rest: {losses: [{id, year, name, text, removable}], none: {year, items: [{id, name, removable, pinYear}]}, notes: []}
  Blocks.prototype.set = function(cells, sp, rest, dur){
    var self = this, old = this.slots, next = {}
    if (this.timer) { this.timer.stop(); this.timer = null }
    dur = dur || 0
    var lk = this.g.cell + '|' + this.g.rowH
    cells.forEach(function(c, i){
      var s = old[c.uid]
      var fresh = !s
      if (fresh) s = self.make(c)
      else delete old[c.uid]
      next[c.uid] = s
      var p = self.pos(i)
      var moved = s.i !== i || s.lk !== lk
      s.lk = lk
      s.i = i
      s.c = c
      s.from = fresh || s.cur == null ? c.n : s.cur
      s.to = c.n
      if (fresh) {
        s.el.style.transition = 'none'
        s.el.style.opacity = 0
        s.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
        self.node.insertBefore(s.el, self.rest)
        void s.el.offsetWidth
        s.el.style.transition = dur ? 'opacity ' + Math.round(dur * 0.8) + 'ms' : 'none'
        s.el.style.opacity = 1
      } else {
        s.el.style.transition = dur && moved ? 'transform ' + dur + 'ms cubic-bezier(.45,0,.25,1), opacity ' + dur + 'ms' : 'none'
        s.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px)'
        s.el.style.opacity = 1
      }
      s.gone = false
      self.label(s)
    })
    // companies that drop out fade where they are
    Object.keys(old).forEach(function(uid){
      var s = old[uid], t = dur ? Math.min(dur, 250) : 0
      s.el.style.transition = t ? 'opacity ' + t + 'ms' : 'none'
      s.el.style.opacity = 0
      s.gone = true
      setTimeout(function(){ if (s.gone && s.el.parentNode) s.el.parentNode.removeChild(s.el) }, t + 30)
    })
    this.slots = next
    this.order = cells.map(function(c){ return c.uid })
    this.sp = sp
    this.cells = cells
    this.drawBg()
    this.drawRest(rest, cells.length)
    // tab order follows the grid once the moves settle
    clearTimeout(this.reorderT)
    this.reorderT = setTimeout(function(){ self.reorder() }, dur + 40)
    if (!dur) { this.frame(1); return }
    this.frame(0)
    this.timer = d3.timer(function(el){
      var t = Math.min(1, el / dur)
      self.frame(d3.easeCubicInOut(t))
      if (t >= 1) { self.timer.stop(); self.timer = null }
    })
  }

  Blocks.prototype.reorder = function(){
    var self = this
    var kids = Array.prototype.filter.call(this.node.children, function(el){ return el.classList.contains('slot') && el.style.opacity !== '0' })
    var want = this.order.map(function(uid){ return self.slots[uid] && self.slots[uid].el }).filter(Boolean)
    var same = want.length == kids.length && want.every(function(el, i){ return kids[i] === el })
    if (same) return
    var focused = document.activeElement
    want.forEach(function(el){
      var tr = el.style.transition
      el.style.transition = 'none'
      self.node.insertBefore(el, self.rest)
      el.style.transition = tr
    })
    if (focused && focused.focus && this.node.contains(focused)) focused.focus({preventScroll: true})
  }

  Blocks.prototype.make = function(c){
    var s = {uid: c.uid, cur: null}
    s.el = document.createElement('div')
    s.el.className = 'slot'
    s.cv = document.createElement('canvas')
    s.ctx = s.cv.getContext('2d')
    s.hit = document.createElement('div')
    s.hit.className = 'hit'
    s.hit.tabIndex = 0
    s.hit.setAttribute('role', 'button')
    s.ring = document.createElement('div')
    s.ring.className = 'ring'
    s.lab = document.createElement('div')
    s.lab.className = 'lab'
    s.el.appendChild(s.cv)
    s.el.appendChild(s.ring)
    s.el.appendChild(s.hit)
    s.el.appendChild(s.lab)
    this.alloc(s)
    var o = this.opts
    s.hit.addEventListener('mouseenter', function(ev){ if (!o.isTouch()) o.hover(s, ev) })
    s.hit.addEventListener('mousemove', function(ev){ if (!o.isTouch()) o.move(s, ev) })
    s.hit.addEventListener('mouseleave', function(){ if (!o.isTouch()) o.leave(s) })
    s.hit.addEventListener('focus', function(){ if (!o.isTouch()) o.focus(s) })
    s.hit.addEventListener('blur', function(){ o.leave(s) })
    s.hit.addEventListener('keydown', function(ev){ if (ev.key == 'Enter' || ev.key == ' ') { o.pin(s, null); ev.preventDefault() } })
    // a tap opens the card only when the finger did not travel (a scroll that starts on a block stays a scroll)
    var down = null
    s.hit.addEventListener('pointerdown', function(ev){ down = {x: ev.clientX, y: ev.clientY} })
    s.hit.addEventListener('pointerup', function(ev){
      if (!down) return
      var moved = Math.abs(ev.clientX - down.x) + Math.abs(ev.clientY - down.y)
      down = null
      if (moved < 8) o.pin(s, ev)
    })
    s.hit.addEventListener('pointercancel', function(){ down = null })
    s.lab.addEventListener('click', function(ev){
      if (ev.target.closest('.x')) { ev.stopPropagation(); o.remove(s) }
    })
    return s
  }

  Blocks.prototype.alloc = function(s){
    if (!this.g) return
    var dpr = this.dpr || window.devicePixelRatio || 1, W = this.g.cell, H = this.g.cap
    if (s.cw == W && s.ch == H && s.cdpr == dpr) return
    s.cw = W; s.ch = H; s.cdpr = dpr
    s.cv.width = Math.ceil(W * dpr)
    s.cv.height = Math.ceil(H * dpr)
    s.cv.style.width = W + 'px'
    s.cv.style.height = H + 'px'
    s.el.style.width = W + 'px'
    s.lab.style.top = (H + LABEL_GAP) + 'px'
    s.painted = null
  }

  Blocks.prototype.frame = function(t){
    var self = this
    Object.keys(this.slots).forEach(function(uid){
      var s = self.slots[uid], a = s.from, b = s.to, n
      if (t >= 1) n = b
      else if (a > 0 && b > 0) n = Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * t)
      else n = a + (b - a) * t
      s.cur = n
      self.paint(s)
    })
  }

  Blocks.prototype.paint = function(s){
    var c = s.c, W = this.g.cell, H = this.g.cap
    var N = Math.max(0, s.cur)
    var key = Math.round(N * 10) + '|' + (c.pick ? 1 : 0) + '|' + (c.est ? 1 : 0) + '|' + W + '|' + H + '|' + c.n
    if (s.painted === key) return
    s.painted = key
    var ctx = s.ctx, dpr = s.cdpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, W, H)
    var color = c.pick ? '#d9480f' : '#1d3557'
    var w = widthOf(N), h = w ? N / w : 0, torn = h > H
    var bw = Math.min(w, W)
    // an estimate is drawn lighter
    var alpha = c.est ? 0.5 : 1
    if (N > 0 && !torn) {
      var full = Math.floor(h), frac = h - full
      ctx.fillStyle = color
      ctx.globalAlpha = alpha
      ctx.fillRect(0, H - full, w, full)
      if (frac > 0.02) {
        ctx.globalAlpha = frac * alpha
        ctx.fillRect(0, H - full - 1, w, 1)
      }
      ctx.globalAlpha = 1
    } else if (torn) {
      // cut at the cell top: a sawtooth says the block keeps going; the count is printed on it
      var tooth = 7
      ctx.fillStyle = color
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.moveTo(0, H)
      ctx.lineTo(0, tooth)
      for (var x = 0; x < bw; x += tooth * 2) {
        ctx.lineTo(Math.min(bw, x + tooth), 0)
        ctx.lineTo(Math.min(bw, x + tooth * 2), tooth)
      }
      ctx.lineTo(bw, H)
      ctx.closePath()
      ctx.fill()
      ctx.globalAlpha = 1
      ctx.fillStyle = '#fff'
      ctx.font = '600 12px ' + FONT
      ctx.textBaseline = 'top'
      var txt = '↑ ' + F.fmt3(c.n) + ' in all'
      if (ctx.measureText(txt).width > bw - 12) txt = '↑ ' + F.fmt3(c.n)
      if (ctx.measureText(txt).width <= bw - 8) ctx.fillText(txt, 7, tooth + 7)
    }
    // the hit area and the hover ring follow the drawn block (at least a finger's width)
    var dw = torn ? bw : w, dh = torn ? H : Math.ceil(h)
    var hh = Math.max(dh, 28)
    s.hit.style.top = (H - hh) + 'px'
    s.hit.style.height = (hh + LABEL_GAP + NAME_H + SUB_H) + 'px'
    s.hit.style.width = Math.max(dw + 8, 48, W * 0.7) + 'px'
    s.ring.style.top = (H - dh - 3) + 'px'
    s.ring.style.width = (dw + 6) + 'px'
    s.ring.style.height = (dh + 6) + 'px'
    s.ring.style.display = N > 0 ? '' : 'none'
  }

  Blocks.prototype.label = function(s){
    var c = s.c, g = this.g
    var key = [c.name, c.tag, c.value, c.sub, c.removable, c.pick, g.cell].join('|')
    if (s.labKey === key) return
    s.labKey = key
    var h = '<div class=l1><span class=nm>' + esc(c.name) + '</span>'
    if (c.tag) h += '<span class=yr>' + esc(c.tag) + '</span>'
    if (c.value) h += '<span class=ct>' + esc(c.value) + '</span>'
    if (c.removable) h += '<button class=x type=button aria-label="Remove ' + esc(c.name) + '">×</button>'
    h += '</div>'
    if (c.sub) h += '<div class=sub>' + esc(c.sub) + '</div>'
    s.lab.innerHTML = h
    // a label may run into the gap after its cell
    s.lab.style.width = (g.cell + g.gap - 4) + 'px'
    s.hit.setAttribute('aria-label', c.aria || c.name)
    s.el.classList.toggle('is-pick', !!c.pick)
  }

  // the S&P 500 as one company, at the same scale, behind each block
  Blocks.prototype.drawBg = function(){
    var self = this, g = this.g, ctx = this.bg.getContext('2d'), dpr = this.dpr, W = g.cell, H = g.cap
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, g.W, g.height)
    var note = this.spNote, sp = this.sp
    if (!sp || !(sp.n > 0) || !this.cells.length) { note.style.display = 'none'; return }
    var w = widthOf(sp.n), h = sp.n / w, torn = h > H
    var sw = Math.min(w, W), sh = Math.min(h, H)
    ctx.strokeStyle = '#6b6b6b'
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    this.cells.forEach(function(c, i){
      var p = self.pos(i), x0 = p.x + 0.5, y1 = p.y + H - 0.5
      ctx.beginPath()
      if (torn) {
        ctx.moveTo(x0, p.y + 6); ctx.lineTo(x0, y1); ctx.lineTo(x0 + sw - 1, y1); ctx.lineTo(x0 + sw - 1, p.y + 6)
      } else {
        ctx.rect(x0, y1 - sh + 1, sw - 1, sh - 1)
      }
      ctx.stroke()
    })
    ctx.setLineDash([])
    // explained once, just above the first square (or inside it, when there is no room above)
    var first = this.pos(0)
    note.style.display = ''
    note.innerHTML = 'S&amp;P 500 as one company <b>' + F.fmt3(sp.n) + '</b>'
    var above = sh + 30 <= H
    note.style.width = Math.max(60, above ? W + g.gap - 4 : sw - 10) + 'px'
    note.style.left = (first.x + (above ? 0 : 6)) + 'px'
    note.style.top = (first.y + (above ? Math.max(0, H - sh - 29) : (torn ? 12 : H - sh + 5))) + 'px'
  }

  // the gray lines after the last block: who lost money, who has no figures that year, and the caveats behind a †
  Blocks.prototype.drawRest = function(rest, n){
    var el = this.rest, g = this.g
    var h = ''
    function rx(o){
      return o.removable ? '<button class=rx type=button data-id="' + esc(o.id) + '"' + (o.pinYear ? ' data-y="' + o.pinYear + '"' : '') +
        ' aria-label="Remove ' + esc(o.name) + '">×</button>' : ''
    }
    if (rest && rest.losses && rest.losses.length) {
      h += '<div>Lost money: ' + rest.losses.map(function(o){
        return '<span class=rc tabindex=0 role=button data-id="' + esc(o.id) + '" data-y="' + o.year + '">' + esc(o.name) + '</span> ' +
          esc(o.text) + rx(o)
      }).join(', ') + '</div>'
    }
    if (rest && rest.none && rest.none.items.length) {
      h += '<div>No ' + rest.none.year + ' figures: ' + rest.none.items.map(function(o){ return esc(o.name) + rx(o) }).join(', ') + '</div>'
    }
    if (rest && rest.notes && rest.notes.length) {
      h += rest.notes.map(function(t){ return '<div class=cv>' + esc(t) + '</div>' }).join('')
    }
    if (!h) { el.style.display = 'none'; return }
    el.style.display = ''
    el.innerHTML = h
    var p = this.pos(n), c = n % g.per, x = p.x, y = p.y + g.cap + LABEL_GAP
    if (c == 0) y = p.y
    else if (g.W - x < 260 && (Math.floor(n / g.per) + 1) < g.rows) { x = 0; y = p.y + g.rowH }
    el.style.left = x + 'px'
    el.style.top = y + 'px'
    el.style.width = Math.max(160, g.W - x) + 'px'
  }

  Blocks.prototype.flash = function(uid){
    var s = this.slots[uid]
    if (!s) return null
    var self = this
    Object.keys(this.slots).forEach(function(k){ self.slots[k].el.classList.remove('flash') })
    void s.el.offsetWidth
    s.el.classList.add('flash')
    clearTimeout(s.flashT)
    s.flashT = setTimeout(function(){ s.el.classList.remove('flash') }, 1400)
    return s
  }
  Blocks.prototype.highlight = function(id){
    var self = this
    Object.keys(this.slots).forEach(function(k){ var s = self.slots[k]; s.el.classList.toggle('hl', !!id && s.c.id == id) })
  }
  Blocks.prototype.byId = function(id){
    var self = this, out = null
    this.order.forEach(function(uid){ if (!out && self.slots[uid].c.id == id) out = self.slots[uid] })
    return out
  }

  return {Blocks: Blocks, widthOf: widthOf}
})()
