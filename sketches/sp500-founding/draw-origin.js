// Where and how the company started: share of the year's companies by founding region (Bay Area at the bottom,
// hatched, under the rest of the West) or by origin type. Both describe the company's founding, and the data has
// no region or origin for a legal entity, so the company / legal entity toggle does not change this chart; the
// note next to the local toggle says so while legal entity is selected.
window.drawOrigin = function(D){
  var st = window.state
  var sec = d3.select('.c-origin')
  var isRegion = st.view == 'region'
  sec.select('.chart-title').text((isRegion ? 'Where the company was founded' : 'How the company started') +
    (st.sp ? '' : ', ' + util.groupName(st)))
  sec.select('.mode-note').text(st.mode == 'entity' ? 'same for company and legal entity' : '')

  var cats = (isRegion ? util.REGIONS : util.ORIGINS).concat([util.UNK])
  var catOf = c => c.nf ? 'unk' : isRegion ? util.regionOf(c) : c.origin || null
  var rows = util.shareRows(D, st, st.view, catOf, cats)
  drawStack(sec.select('.chart').node(), {id: 'origin', height: 500, st, D, cats, rows})
}
