// Vintage chart: share of the year's companies by founding era (or the era their legal entity was formed),
// oldest era at the bottom. Unknown entity years are left out of the shares; companies without a founding row
// (US top N only) are the grey band on top.
window.drawVintage = function(D){
  var st = window.state, ent = st.mode == 'entity'
  var sec = d3.select('.c-vintage')
  sec.select('.chart-title').text((ent ? 'Share by era the legal entity was formed' : 'Share by founding era') +
    (st.sp ? '' : ', ' + util.groupName(st)))
  var cats = util.COHORTS.concat([util.UNK])
  var rows = util.shareRows(D, st, 'vintage', (c, y) => c.nf ? 'unk' : util.cohortOf(util.found(c, y, st.mode)), cats)
  drawStack(sec.select('.chart').node(), {id: 'vintage', height: 500, st, D, cats, rows})
}
