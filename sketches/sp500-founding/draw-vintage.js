// Vintage chart: share of the year's companies by founding era (or the era their legal entity was formed),
// oldest era at the bottom. Unknown entity years are left out of the shares.
window.drawVintage = function(D){
  var st = window.state, mob = util.isMobile(), ent = st.mode == 'entity'
  var sec = d3.select('.c-vintage')
  sec.select('.chart-title').text((ent ? 'Share by era the legal entity was formed' : 'Share by founding era') +
    (st.sp ? '' : ', ' + util.groupName(st)))
  var rows = util.shareRows(D, st, 'vintage', (c, y) => util.cohortOf(util.found(c, y, st.mode)), util.COHORTS)
  drawStack(sec.select('.chart').node(), {id: 'vintage', height: mob ? 300 : 360, st, D, cats: util.COHORTS, rows,
    what: ent ? 'entity year' : 'founding year'})
}
