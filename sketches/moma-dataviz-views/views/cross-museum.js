// cross-museum: per data-vis maker, MoMA shows (navy; filled = mostly Antonelli-curated, hollow = mostly
// other MoMA curators) vs shows at other museums (gray), from other-museum-shows.json minus the 3
// MoMA/Antonelli-run entries. Rows sorted from MoMA-only canon (top) to elsewhere-only canon (bottom).
// Data: data/cross-museum.json from data/build_cross-museum.py.
window.views = window.views || {}
;(function(){
  var cssHref = (document.currentScript && document.currentScript.src || '').replace(/\.js(\?.*)?$/, '.css')

  window.views['cross-museum'] = function(sel){
    if (cssHref && !document.querySelector('link[href="' + cssHref + '"]') && !document.querySelector('link[href="views/cross-museum.css"]')){
      d3.select('head').append('link').at({rel: 'stylesheet', href: cssHref})
    }
    var NAVY = '#1d3557', GRAY = '#8a8f96'
    var root = sel.append('div').attr('class', 'xmus')
    var head = root.append('h3')
    var chart = root.append('div').attr('class', 'xmus-chart')
    var note = root.append('div').attr('class', 'xmus-note')
    var tooltip = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

    fetch('data/cross-museum.json').then(r => r.json()).then(data => {
      var nElse = data.n_other - data.n_other_moma_side
      head.html('Shows per data-vis maker: <span class="xmus-moma">MoMA</span> vs <span class="xmus-else">' + nElse + ' shows at other museums</span>')
      note.text('Filled navy: most MoMA shows curated by Antonelli. Other-museum list was searched for MoMA’s names first, so it overstates overlap.')

      var rows = data.rows.filter(d => d.moma + d.els >= 2)
      rows.forEach(d => { d.diff = d.moma - d.els; d.mostlyA = d.moma && d.antonelli / d.moma > .5 })
      rows.sort((a, b) => b.diff - a.diff || b.moma - a.moma || a.els - b.els || d3.ascending(a.name, b.name))
      var max = d3.max(rows, d => Math.max(d.moma, d.els))

      var lastWidth = 0
      function render(){
        var width = Math.min(760, chart.node().getBoundingClientRect().width || 760)
        if (width == lastWidth) return
        lastWidth = width
        chart.html('')
        var mobile = width < 600
        var RH = mobile ? 17 : 19
        var margin = {top: 22, right: 12, bottom: 38, left: mobile ? 142 : 160}
        var c = d3.conventions({sel: chart, totalWidth: width, height: rows.length*RH, margin: margin})
        c.svg.classed('xmus-svg', true)
        var x = d3.scaleLinear().domain([0, max]).range([0, c.width])
        var ticks = d3.range(0, max + 1, 2)

        c.svg.append('rect').at({width: c.width, height: c.height, fill: '#EAECED'})
        c.svg.appendMany('path', ticks).at({d: d => 'M' + x(d) + ',0V' + c.height, stroke: '#fff'})
        c.svg.appendMany('text.xmus-tick', ticks).at({x: x, y: c.height + 14, textAnchor: 'middle'}).text(d => d)
        c.svg.append('text.xmus-axis').at({x: c.width, y: c.height + 31, textAnchor: 'end'})
          .text('exhibitions showing their work')
        c.svg.append('text.xmus-axis').at({x: -margin.left, y: -9}).text('maker')
        // divider where MoMA-heavy rows turn into elsewhere-heavy rows
        var flip = rows.findIndex(d => d.diff < 0)
        if (flip > 0) c.svg.append('path').at({d: 'M' + (-margin.left) + ',' + flip*RH + 'H' + c.width, stroke: '#999', strokeDasharray: '2 3'})

        var row = c.svg.appendMany('g', rows).translate((d, i) => [0, i*RH])
        row.append('rect').at({x: -margin.left, width: c.width + margin.left, height: RH, fill: 'rgba(0,0,0,0)'})
        row.append('text.xmus-name').at({x: -8, y: RH/2, dy: '.33em', textAnchor: 'end'})
          .text(d => mobile && d.name.length > 20 ? d.name.replace(/ \/.*/, '') : d.name)
        row.append('path').at({d: d => 'M' + x(Math.min(d.moma, d.els)) + ',' + RH/2 + 'H' + x(Math.max(d.moma, d.els)), stroke: '#9aa3ad', strokeWidth: 2})
        var r = mobile ? 4.5 : 5
        // tied counts: nudge the two dots apart so neither hides
        var nudge = d => d.moma == d.els ? r*.8 : 0
        row.append('circle').at({cx: d => x(d.els) + nudge(d), cy: RH/2, r: r, fill: GRAY})
        row.append('circle').at({cx: d => x(d.moma) - nudge(d), cy: RH/2, r: r, fill: d => d.mostlyA ? NAVY : '#EAECED', stroke: NAVY, strokeWidth: 2})
        row.on('mouseover', show).on('mousemove', moveTip).on('mouseout', hideTip)
      }
      render()
      d3.select(window).on('resize.xmus', render)

      function show(d){
        var html = '<b>' + d.name + '</b>'
          + '<div class="xmus-tip-sub">MoMA ' + d.moma + (d.moma ? ' (' + d.antonelli + ' Antonelli)' : '') + ' · elsewhere ' + d.els + '</div>'
          + d.moma_shows.map(e => '<div class="xmus-tip-show xm">' + e[0] + ' ' + e[1] + (e[2] ? ' <span>PA</span>' : '') + '</div>').join('')
          + d.else_shows.map(e => '<div class="xmus-tip-show">' + e[0] + ' ' + e[1] + ' <span>' + e[2] + (e[3] ? '' : ' (unverified)') + '</span></div>').join('')
        tooltip.html(html).classed('tooltip-hidden', false); moveTip()
      }
    })

    function moveTip(){
      var e = d3.event, tw = tooltip.node().offsetWidth, th = tooltip.node().offsetHeight
      var left = Math.max(4, Math.min(e.pageX + 14, window.innerWidth - tw - 8 + window.scrollX))
      var top = e.pageY + 16
      if (e.clientY + 16 + th > window.innerHeight) top = e.pageY - th - 12
      tooltip.st({left: left, top: top})
    }
    function hideTip(){ tooltip.classed('tooltip-hidden', true) }
  }
})()
