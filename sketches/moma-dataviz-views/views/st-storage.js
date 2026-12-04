// st-storage: every MoMA-owned data vis, map/transit diagram and chip-plot work (69; split catalog pairs are one work) as a
// tile in one of three rooms of a floor plan. Upper shelf: works in a themed show, tile area ∝ themed shows, navy outline if
// Antonelli showed it. Lower shelf: works never in a themed show, hatched. Bar on top: the 69 against every owned A&D work.
// Click a tile for its shows. Tile titles shrink 9px → 7px to fit whole words, else hide (count badge + tooltip remain).
// Data: data/st-storage.json, built by data/build_st-storage.py.
window.views = window.views || {}
window.views['st-storage'] = function(sel){
  var NAVY = '#1d3557'
  var ROOMS = [['dv', 'data vis'], ['map', 'maps & transit diagrams'], ['chip', 'chip plots']]
  var root = sel.append('div.sts')
  root.append('h3').text('MoMA’s data vis, maps and chip plots: in a themed show or never')
  var bar = root.append('div.sts-bar')
  var key = root.append('div.sts-key')
  var plan = root.append('div.sts-plan')
  var tip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')
  var fmt = d3.format(',')
  var active = null

  fetch('data/st-storage.json?v=1796366956').then(r => r.json()).then(data => {
    var all = d3.merge(ROOMS.map(r => data.rooms[r[0]]))
    var n = all.length

    bar.append('div.sts-bar-label').html('<b>' + n + '</b> of ' + fmt(data.total_ad) + ' A&D works')
    var track = bar.append('div.sts-bar-track')
    track.append('div.sts-bar-fill').st({width: n/data.total_ad*100 + '%'})

    key.html('<span><i class="sts-k-ant"></i>shown by Antonelli</span><span><i class="sts-k-oth"></i>shown by others only</span>'
      + '<span><i class="sts-k-store"></i>never in a themed show</span><span><i class="sts-k-n">6</i>themed shows (tile area)</span>')

    var lastWidth = 0
    function render(){
      var width = plan.node().getBoundingClientRect().width || 1000
      if (width == lastWidth) return
      lastWidth = width
      plan.html('')
      var mobile = width < 700
      var S = mobile ? 26 : 30   // side of a one-show tile
      plan.classed('sts-mobile', mobile)

      ROOMS.forEach(r => {
        var units = data.rooms[r[0]]
        var shown = units.filter(d => d.n_themed), never = units.filter(d => !d.n_themed)
        var room = plan.append('div.sts-room.sts-room-' + r[0])
        room.append('div.sts-door')
        var head = room.append('div.sts-room-head')
        head.append('span.sts-room-name').text(r[1])
        head.append('span.sts-room-n').text(units.length + ' works · ' + d3.sum(shown, d => d.n_themed) + ' themed showings')

        shelf(room, 'in a themed show: ' + shown.length, shown, false)
        shelf(room, 'never in a themed show: ' + never.length, never, true)
      })
      // whole words only: shrink a title that overflows its tile, then give up on it
      plan.selectAll('.sts-tile-title').each(function(){
        for (var fs = 9; fs >= 7 && this.scrollWidth > this.clientWidth; fs -= .5) this.style.fontSize = fs + 'px'
        if (this.scrollWidth > this.clientWidth) this.style.display = 'none'
      })

      function shelf(room, label, units, store){
        var sh = room.append('div.sts-shelf' + (store ? '.sts-store' : ''))
        sh.append('div.sts-shelf-label').text(label)
        var rack = sh.append('div.sts-rack')
        var tile = rack.appendMany('div.sts-tile', units)
          .classed('sts-ant', d => d.n_antonelli > 0)
          .attr('title', null)
          .on('click', function(d){ d3.event.stopPropagation(); showTip.call(this, d) })
        if (store){
          tile.st({width: S*2 + 'px', height: S*1.4 + 'px'})
          tile.append('div.sts-tile-title').text(d => short(d.title))
          return
        }
        tile.st({width: d => S*Math.sqrt(d.n_themed) + 'px', height: d => S*Math.sqrt(d.n_themed) + 'px'})
        tile.filter(d => d.img).append('img')
          .at({src: d => d.img, referrerpolicy: 'no-referrer', loading: 'lazy', alt: ''})
          .on('error', function(){ d3.select(this.parentNode).classed('sts-noimg', true); this.remove() })
        tile.filter(d => !d.img).classed('sts-noimg', true)
        tile.filter(d => S*Math.sqrt(d.n_themed) >= 40).append('div.sts-tile-title').text(d => short(d.title))
        tile.append('div.sts-tile-n').text(d => d.n_themed)
      }
    }
    render()
    d3.select(window).on('resize.sts', render)
    d3.select('body').on('click.sts', () => active && hideTip())
  })

  function short(t){
    return t.replace(/^Diagram (?:of |for )?(?:an? )?/, '').replace(/ \((?:Data visualization|New York Times)[^)]*\)?/, '')
      .replace(/^Architecture and Justice from the Million Dollar Blocks.*/, 'Million Dollar Blocks')
  }

  function showTip(d){
    if (active == this) return hideTip()
    hideTip()
    active = this
    d3.select(this).classed('active', true)
    var html = (d.img ? '<img class="sts-tip-img" src="' + d.img + '" referrerpolicy="no-referrer" onerror="this.remove()">' : '')
      + '<div class="sts-tip-title">' + d.title + '</div>'
      + '<div class="sts-tip-sub">' + d.artist.slice(0, 120) + (d.made ? ', ' + d.made : '') + ' · acquired ' + d.acq + '</div>'
      + '<div class="sts-tip-sub">' + (d.n_themed ? d.n_themed + ' themed show' + (d.n_themed > 1 ? 's' : '') + (d.n_antonelli ? ', ' + d.n_antonelli + ' by Antonelli' : '') : 'no themed shows')
      + (d.n_any > d.n_themed ? ' · ' + (d.n_any - d.n_themed) + ' collection rehang' + (d.n_any - d.n_themed > 1 ? 's' : '') : '') + '</div>'
      + d.shows.map(s => {
        var ant = s.curators.includes('Paola Antonelli')
        return '<div class="sts-tip-show' + (ant ? ' ant' : '') + '">' + s.y + ' ' + s.title
          + (s.curators.length ? ' <span>· ' + s.curators.map(c => c == 'Paola Antonelli' ? '<b>' + c + '</b>' : c).join(', ') + '</span>' : '') + '</div>'
      }).join('')
      + (d.oid ? '<a class="sts-tip-link" href="https://www.moma.org/collection/works/' + d.oid + '" target="_blank" rel="noopener">moma.org</a>' : '')
    tip.html(html).classed('tooltip-hidden', false).classed('sts-tip', true)
      .on('click', () => d3.event.stopPropagation())
    var place = () => {
      var b = this.getBoundingClientRect(), tw = tip.node().offsetWidth, th = tip.node().offsetHeight
      var left = Math.max(4, Math.min(b.left + window.scrollX, window.innerWidth - tw - 8 + window.scrollX))
      var top = b.bottom + window.scrollY + 6
      if (b.bottom + 6 + th > window.innerHeight && b.top - th - 6 > 0) top = b.top + window.scrollY - th - 6
      tip.st({left: left, top: top})
    }
    tip.select('img').on('load', place)
    place()
  }
  function hideTip(){
    if (active) d3.select(active).classed('active', false)
    active = null
    tip.classed('tooltip-hidden', true).classed('sts-tip', false).on('click', null)
  }
}
