// CPU side of the square: prefix sums (also uploaded to the GPU) and the exact stats of one hovered cell.
// Series are interleaved by day (V[day*ns + stock]).
// Beta per window comes from prefix sums of daily returns: cov(r_i, r_m)/var(r_m).
function gridPrep(vs, sp, first){
  var ns = vs.length, n = sp.length
  var V = new Float64Array(n*ns), Py = new Float64Array(n*ns), Pxy = new Float64Array(n*ns)
  var Px = new Float64Array(n), Pxx = new Float64Array(n)
  for (var i = 0; i < n; i++){
    var rm = i ? sp[i]/sp[i - 1] - 1 : 0
    if (i){ Px[i] = Px[i - 1] + rm; Pxx[i] = Pxx[i - 1] + rm*rm }
    for (var j = 0; j < ns; j++){
      var o = i*ns + j
      V[o] = vs[j][i]
      var r = i ? vs[j][i]/vs[j][i - 1] - 1 : 0
      if (r !== r) r = 0   // before listing; those windows are skipped anyway
      Py[o] = i ? Py[o - ns] + r : 0
      Pxy[o] = i ? Pxy[o - ns] + r*rm : 0
    }
  }
  return {ns, n, V, Py, Pxy, Px, Pxx, sp, first}
}

// total return, beta and alpha of stock j bought on day ia, sold on day ib
function cellStats(P, ia, ib, j){
  var ns = P.ns, d = ib - ia
  var R = P.V[ib*ns + j]/P.V[ia*ns + j] - 1, Rm = P.sp[ib]/P.sp[ia] - 1
  var Sx = P.Px[ib] - P.Px[ia], varx = P.Pxx[ib] - P.Pxx[ia] - Sx*Sx/d
  var Sy = P.Py[ib*ns + j] - P.Py[ia*ns + j], Sxy = P.Pxy[ib*ns + j] - P.Pxy[ia*ns + j]
  var beta = varx > 1e-5*d ? (Sxy - Sx*Sy/d)/varx : 1
  return {R, beta, al: R - beta*Rm, Rm}
}

