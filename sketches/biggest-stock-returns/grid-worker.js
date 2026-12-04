importScripts('grid-compute.js?v=20261204c')
onmessage = function(e){
  var t0 = Date.now(), d = e.data
  var P = gridPrep(d.vs, d.sp, d.first)
  var G = gridCompute(P, d.E, d.on)
  postMessage({G, ms: Date.now() - t0}, [G.tB.buffer, G.tW.buffer, G.aB.buffer, G.aW.buffer])
}
