// Shared by the page and grid-worker.js: per-window best/worst stock by total return and by alpha.
// Series are interleaved by day (V[day*ns + stock]) so the inner loop over stocks reads contiguous memory.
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
  var beta = varx > 0 ? (Sxy - Sx*Sy/d)/varx : 1
  return {R, beta, al: R - beta*Rm, Rm}
}

// E: day index of each period end. Output is packed over a < b: k = row[a] + b - a - 1
function gridCompute(P, E, on){
  var ns = P.ns, m = E.length, V = P.V, Py = P.Py, Pxy = P.Pxy, Px = P.Px, Pxx = P.Pxx, sp = P.sp, first = P.first
  var row = new Int32Array(m), K = 0
  for (var a = 0; a < m; a++){ row[a] = K; K += m - a - 1 }
  var tB = new Int8Array(K), tW = new Int8Array(K), aB = new Int8Array(K), aW = new Int8Array(K)
  var live = new Int32Array(ns)
  for (var a = 0; a < m; a++){
    var ia = E[a], nl = 0
    for (var j = 0; j < ns; j++) if (first[j] <= ia && (!on || on[j])) live[nl++] = j
    var oa = ia*ns, pxa = Px[ia], pxxa = Pxx[ia], spa = sp[ia]
    for (var b = a + 1; b < m; b++){
      var ib = E[b], ob = ib*ns, d = ib - ia
      var Rm = sp[ib]/spa - 1, Sx = Px[ib] - pxa, varx = Pxx[ib] - pxxa - Sx*Sx/d
      var hi = -Infinity, lo = Infinity, hj = -1, lj = -1, ahi = -Infinity, alo = Infinity, ahj = -1, alj = -1
      for (var q = 0; q < nl; q++){
        var j = live[q]
        var R = V[ob + j]/V[oa + j] - 1
        if (R > hi){ hi = R; hj = j }
        if (R < lo){ lo = R; lj = j }
        var Sy = Py[ob + j] - Py[oa + j], Sxy = Pxy[ob + j] - Pxy[oa + j]
        var al = R - (varx > 0 ? (Sxy - Sx*Sy/d)/varx : 1)*Rm
        if (al > ahi){ ahi = al; ahj = j }
        if (al < alo){ alo = al; alj = j }
      }
      var k = row[a] + b - a - 1
      tB[k] = hj; tW[k] = lj; aB[k] = ahj; aW[k] = alj
    }
  }
  return {m, E, row, tB, tW, aB, aW}
}
