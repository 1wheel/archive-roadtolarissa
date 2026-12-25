// Everything fling.js takes from the street: the picture (street-look.js) and the solid things a string can hit, in game feet.
import * as THREE from './three.module.min.js'
import {loadStreet, loadHouse, houses, runs} from './street.js?5'
import {openLook} from './street-look.js?3'
export {THREE, houses, runs}
export const START = 19
await loadStreet('e')
export const canvas = document.getElementById('c')
export const look = await openLook(canvas, {side: 'e', mood: 'eve', at: [houses[START].x, 9, 58]}), V3 = (x, y, z) => new THREE.Vector3(x, y, z)
const {lamps} = await fetch('street/e.json?5').then(r => r.json()), got = {}

// the walls and roofs of a house and its neighbors, bare: kind 4 is the snow the other game lays on top
export function solidHouses(h){
  let all = [h - 2, h - 1, h, h + 1, h + 2].filter(i => houses[i])
  return Promise.all(all.map(i => got[i] ||= loadHouse(i).then(g => {
    let k = g.attributes.aK.array, ix = g.index.array, keep = []; for (let j = 0; j < ix.length; j += 3) if (Math.round(k[ix[j]*3]) != 4) keep.push(ix[j], ix[j + 1], ix[j + 2])
    return {p: g.attributes.position.array, k, e: g.attributes.aE.array, ix: keep}
  })))
}
// trunks and branches as tapering rods [ax, ay, az, bx, by, bz, ra, rb], leafy shrubs as blobs, read from the plants that are drawn. ok: all near ones have grown
export function solidPlants(x0, x1){
  let gl = look.V.gl, rods = [], blobs = [], ok = true
  gl.bindVertexArray(null)
  let read = (b, n) => { let d = new ArrayBuffer(n); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.getBufferSubData(gl.ARRAY_BUFFER, 0, new Uint8Array(d)); return d }
  for (let t of look.V.trees || []){
    let c = look.toGame(t.o); if (c[0] < x0 - 25 || c[0] > x1 + 25 || c[2] < -55 || c[2] > 50) continue
    if (!t.built){ if (!t.bad && t.p.h > 2) ok = false; continue }
    let w = t.w, S = w.S, at = (I, i) => look.toGame([I[i]*S + t.o[0], I[i + 1]*S + t.o[1], I[i + 2]*S + t.o[2]]), n = w.nRib + w.nLimb
    if (w.dense){ let a = look.toGame([t.lo[0], t.lo[1], t.o[2]]), b = look.toGame([t.hi[0], t.hi[1], t.hi[2]]); blobs.push({x: c[0], z: c[2], y0: c[1], y1: b[1], rx: Math.abs(a[0] - b[0])*.43, rz: Math.abs(a[2] - b[2])*.43, cone: /spruce|arborv|falsecyp|fir|pine/.test(t.p.kind)}); continue }
    if (n && t.b.rib){ let d = read(t.b.rib, n*24), I = new Int16Array(d), U = new Uint16Array(d); for (let i = 0; i < n; i++){ let o = i*12, ra = U[o + 3]/16000, rb = U[o + 7]/16000; if (ra > .018) rods.push([...at(I, o), ...at(I, o + 4), ra, rb]) } }
    if (w.nTube && t.b.tube){     // the thick wood is a mesh: rings of points that share one length along the trunk
      gl.bindBuffer(gl.ARRAY_BUFFER, t.b.tube); let d = read(t.b.tube, gl.getBufferParameter(gl.ARRAY_BUFFER, gl.BUFFER_SIZE)), I = new Int16Array(d), U = new Uint16Array(d), F = new Float32Array(d), was = null
      for (let i = 0, m = I.length/10; i < m;){
        let v = F[i*5 + 4], j = i, s = [0, 0, 0]; while (j < m && F[j*5 + 4] == v && U[j*10 + 3] == U[i*10 + 3]){ let q = at(I, j*10); for (let k = 0; k < 3; k++) s[k] += q[k]; j++ }
        let q = at(I, i*10), c = s.map(d => d/(j - i)), ring = {c, r: Math.max(U[i*10 + 3]/8000, Math.min(2.5, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]))), v}
        if (was && v > was.v && Math.max(was.r, ring.r) > .29) rods.push([...was.c, ...c, was.r, ring.r]); was = ring; i = j
      }
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, null)
  for (let [x, z] of lamps) if (x > x0 && x < x1){ let y = look.height(x, z); rods.push([x, y, z, x, y + 10.5, z, .3, .18], [x, y + 11.2, z, x, y + 11.6, z, .75, .7]) }
  return {rods, blobs, ok}
}
