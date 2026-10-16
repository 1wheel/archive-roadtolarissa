window.ttSel = d3.select('body').selectAppend('div.tooltip.tooltip-hidden')

window.init = function(){
  if (!window.lbData) return
  var games = window.lbData.games, res = window.lbData.res
  d3.select('#intro-numbers').text(
    games.length + ' games, ' + res.counts.regular + ' regular season and ' + res.counts.playoffs + ' playoffs, ' +
    util.fmtDate(res.counts.first) + ' to ' + util.fmtDate(res.counts.last) + '. ' +
    'Averages ' + res.means.pts.toFixed(1) + ' points, ' + res.means.reb.toFixed(1) + ' rebounds, ' + res.means.ast.toFixed(1) + ' assists. ' +
    'Exact 27/7/7 games: ' + res.models.joint_raw.p * games.length + '.')

  drawHist(games, res)
  drawVoxel(games, res)
  drawDistance(games, res)
  drawModels(games, res)
  drawAccuracy(games, res)
  drawSim(games, res)
  drawCorr(games, res)
  drawMinutes(games, res)
}

Promise.all([
  fetch('games.json?v=20261016').then(function(r){ return r.json() }),
  fetch('results.json?v=20261016').then(function(r){ return r.json() }),
]).then(function(d){
  window.lbData = {games: d[0], res: d[1]}
  init()
}).catch(function(e){
  d3.select('.lebron').append('p.intro').st({color: '#c00'}).text('Could not load the data: ' + e.message)
})

var lastW = window.innerWidth, resizeTid
d3.select(window).on('resize.lebron', function(){
  clearTimeout(resizeTid)
  resizeTid = setTimeout(function(){
    if (window.innerWidth === lastW) return
    lastW = window.innerWidth
    init()
  }, 150)
})
