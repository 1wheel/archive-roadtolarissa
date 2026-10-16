// Shared helpers: chart width, ggplot-style panel, tooltip placement, formats.
window.util = {
  MAX_WIDTH: 960,
  NAVY: '#1d3557',
  ERA_COLORS: {CLE1: '#8c2d19', MIA: '#c9922b', CLE2: '#b5553f', LAL: '#5b3d8a'},
  ERA_LABELS: {CLE1: 'Cleveland 2003–10', MIA: 'Miami 2010–14', CLE2: 'Cleveland 2014–18', LAL: 'Lakers 2018–26'},
  // two-line panel titles for the model small multiples (distance and accuracy sections)
  MODEL_SHORT: {
    uniform: ['uniform box', '17–37 / 2–12 / 2–12'],
    indep: ['his marginals,', 'independent'],
    joint_kde: ['smoothed joint', '(3-D kernel)'],
    poisson: ['Poisson given', 'minutes, season'],
    nb_indep: ['negative binomial', 'given minutes, season'],
    nb_copula: ['negative binomial,', 'residuals correlated'],
  },

  chartWidth(sel){
    var w = sel.node() && sel.node().getBoundingClientRect().width
    return Math.min(w || (window.innerWidth - 28), util.MAX_WIDTH)
  },
  isMobile(sel){ return util.chartWidth(sel) < 620 },

  // ggplot-style plot chrome, ported from util.ggPlot: gray panel behind the plot,
  // no domain line, white grid lines at the ticks, no tick marks
  ggPlot(c, opts){
    opts = opts || {}
    c.svg.selectAll('.domain').remove()
    c.svg.selectAll('.tick').selectAll('line').remove()
    c.svg.append('rect.bg-rect').at({width: c.width, height: c.height, fill: '#EAECED'}).lower()
    if (!opts.noX){
      c.svg.selectAll('.x text').at({y: 6})
      c.svg.selectAll('.x .tick').selectAppend('path').at({d: 'M 0 0 V -' + c.height, stroke: '#fff', strokeWidth: 1})
    }
    if (!opts.noY){
      c.svg.selectAll('.y text').at({x: -5})
      c.svg.selectAll('.y .tick').selectAppend('path').at({d: 'M 0 0 H ' + c.width, stroke: '#fff', strokeWidth: 1})
    }
  },

  placeTip(){
    var tt = window.ttSel, node = tt.node(), tw = (node && node.offsetWidth) || 160, off = 14
    var x = d3.event.clientX, y = d3.event.clientY
    var lft = x + off
    if (lft + tw > window.innerWidth) lft = x - off - tw
    tt.st({left: lft + 'px', top: (y + off) + 'px'})
  },
  showTip(html){ window.ttSel.classed('tooltip-hidden', false).html(html); util.placeTip() },
  hideTip(){ window.ttSel.classed('tooltip-hidden', true) },

  esc(s){ return String(s == null ? '' : s).replace(/[&<>]/g, function(c){ return c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;' }) },
  fmtDate(d){ var p = d.split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+p[1]-1] + ' ' + (+p[2]) + ', ' + p[0] },
  gameTip(d){
    return '<b>' + d.pts + ' / ' + d.reb + ' / ' + d.ast + '</b> pts / reb / ast' +
      '<div class="tt-sub">' + util.fmtDate(d.d) + ' · ' + util.esc(d.tm) + (d.h ? ' vs ' : ' @ ') + util.esc(d.op) +
      (d.p ? ' · playoffs' : '') + ' · ' + Math.round(d.mp) + ' min</div>'
  },
  fmtP(p){ return p ? '1 in ' + d3.format(',')(Math.round(1 / p)) : '0' },
  seq: d3.scaleLinear().domain([0, 1]).range(['#ffffff', '#1d3557']),
}
