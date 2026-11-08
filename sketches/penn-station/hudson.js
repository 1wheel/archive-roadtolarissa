// Hudson crossing for the Penn Station explore view.
// A block diagram cut along the axis of the south North River Tunnel tube, from the 10th Ave portal to
// the Bergen Hill portal in North Bergen: the riverbed from NOAA topobathy, silt and rock, the two 1910
// tubes, the shafts, and the Gateway Hudson Tunnel (under construction) as a ghost.
// Data: data/hudson.json, built by prep/hudson_build.py. Frame: prep/frame.md (x east, y north, z m NAVD88).
//
// Heights follow explore.js: below the street datum ZS they are stretched by ve, above it they are
// true scale. Frame (x, y, z) maps to three.js (x, y(z), -y). Call setVE(v) whenever the stretch changes.
//
//   const hud = await addHudson(THREE, scene, { fat, reg, ZS, ve })
//   hud.labels          -> label list in explore.js LAB format ({ at: {x, y, z}, dx, dy, html, cls })
//   hud.setVE(v)        -> re-stretch everything
//   hud.southPath       -> [[x, y, zTopOfRail], ...] south tube, east to west (for the train)

const BASE_URL = new URL('.', import.meta.url).href

export const HUDSON_VE = 3 // lowest stretch at which the tubes still read under the riverbed
export const HUDSON_CAMS = {
  // explore.js scene format: target [x, y, z NAVD88], az, el (deg), span (visible width, m)
  section: { target: [-2700, 95, -8], az: 0, el: 6, span: 4700 },
  river: { target: [-1830, 95, -12], az: -4, el: 8, span: 1700 },
  notch: { target: [-2000, 95, -22], az: -18, el: 14, span: 650 }, // close-up of the low point (the old notch cutaway is gone)
  bergen: { target: [-3700, 110, 10], az: 6, el: 10, span: 2500 },
  gateway: { target: [-2650, -250, -10], az: -24, el: 34, span: 4900 },
  manhattan: { target: [-900, 60, -6], az: -10, el: 14, span: 1000 },
}

const COL = {
  water: '#cfe0ea', waterTop: '#bcd4e2', waterEdge: '#7f9fb5',
  silt: '#e3d8bd', siltEdge: '#b5a57f', fill: '#ebe4d2',
  rock: '#cdc7ba', rockHatch: '#a69f8f', rockEdge: '#7d7666',
  top: '#e9e5db', bed: '#d4c9ad',
  lining: '#6b665c', inside: '#fbfaf6', track: '#d8651f',
  gw: '#1d3557', ink: '#1f1f1f', ink2: '#5a5a5a', ink3: '#9a9a9a', shaft: '#f4f1ea',
}
const FT = 0.3048006096012192
const fmt = n => Math.round(n).toLocaleString('en-US')

export async function addHudson(THREE, scene, H = {}) {
  const D = H.data || await fetch(BASE_URL + 'data/hudson.json').then(r => { if (!r.ok) throw new Error('hudson.json ' + r.status); return r.json() })
  const ZS = H.ZS ?? 9.7
  let ve = H.ve ?? HUDSON_VE
  const Y = z => { const h = z - ZS; return h < 0 ? h * ve : h }
  const root = new THREE.Group(); root.name = 'hudson'; (H.parent || scene).add(root)

  const own = {}
  const reg = H.reg || ((k, m, b = 1) => { m.transparent = true; m.userData.base = b; (own[k] = own[k] || []).push(m); return m })
  const KEY = H.keys || { main: 'hudson', gw: 'hudsonGw', water: 'hudsonWater', ctx: 'hudsonCtx', plan: 'hudsonPlan', rulerNJ: 'hudsonRulerNJ' }
  KEY.rulerNJ = KEY.rulerNJ || 'hudsonRulerNJ'

  // ------------------------------------------------------------ geometry with re-stretchable heights
  const dyn = [] // { geo, zs, lit }
  // H.feather(x) -> 0..1 fades the strata and the top towards the ends of the block (vertex alpha), so the
  // block has no hard end face where it meets the city (10th Ave) or runs out in the Meadowlands
  const featherA = H.feather || null
  // off: optional per-vertex height in metres added after the stretch, so solids (tube walls, casings) keep
  // their true size and only their anchor (the rail, the tube axis) moves with the exaggeration
  function mesh(P, mat, { lit = false, colors = null, order = 0, feather = false, off = null } = {}) { // P: flat frame triangles [x, y, z, ...]
    const n = P.length / 3, arr = new Float32Array(n * 3), zs = new Float32Array(n)
    for (let i = 0; i < n; i++) { arr[3 * i] = P[3 * i]; zs[i] = P[3 * i + 2]; arr[3 * i + 1] = Y(zs[i]) + (off ? off[i] : 0); arr[3 * i + 2] = -P[3 * i + 1] }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3))
    if (feather && featherA) {
      const c4 = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) {
        c4[4 * i] = colors ? colors[3 * i] : 1; c4[4 * i + 1] = colors ? colors[3 * i + 1] : 1; c4[4 * i + 2] = colors ? colors[3 * i + 2] : 1
        c4[4 * i + 3] = featherA(P[3 * i])
      }
      geo.setAttribute('color', new THREE.BufferAttribute(c4, 4)); mat.vertexColors = true; mat.needsUpdate = true
    } else if (colors) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    if (lit) geo.computeVertexNormals()
    dyn.push({ geo, zs, lit, off })
    const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false
    root.add(m); return m
  }
  const lines = [] // { l, segs, fallback }
  function mapSegs(segs, off) { const o = new Array(segs.length); for (let i = 0; i < segs.length; i += 3) { o[i] = segs[i]; o[i + 1] = Y(segs[i + 2]) + (off ? off[i / 3] : 0); o[i + 2] = -segs[i + 1] } return o }
  function line(segs, color, width, key, opts = {}) { // segs: flat frame segment endpoints
    if (!segs.length) return null
    let l
    if (H.fat) {
      l = H.fat(mapSegs(segs, opts.off), color, width, key, opts)
      if (opts.dashed) l.computeLineDistances()
    } else {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(mapSegs(segs, opts.off), 3))
      const m = reg(key, opts.dashed ? new THREE.LineDashedMaterial({ color, dashSize: opts.dash || 3, gapSize: opts.gap || 2 }) : new THREE.LineBasicMaterial({ color }), opts.opacity ?? 1)
      l = new THREE.LineSegments(g, m); if (opts.dashed) l.computeLineDistances()
    }
    if (opts.noDepth) { l.material.depthTest = false; l.renderOrder = 20 }
    l.frustumCulled = false
    root.add(l); lines.push({ l, segs, off: opts.off, dashed: !!opts.dashed }); return l
  }
  const polySegs = (P, out = []) => { for (let i = 0; i < P.length - 1; i++) out.push(...P[i], ...P[i + 1]); return out }
  const basic = (color, key, base = 1, extra = {}) => reg(key, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...extra }), base)
  const lambert = (key, base = 1, extra = {}) => reg(key, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, ...extra }), base)

  // ------------------------------------------------------------ data
  // H.base deepens the block below the data's base, so the bedrock under the river silt shows (explore.js)
  const MSL = D.datum.msl, BASE = H.base ?? D.base
  // H.west: New Jersey context past the end of the data (explore.js finale). The Meadowlands flat at about
  // 1 m, soft ground over rock (rock depth illustrative), and the line on to Secaucus on a low embankment.
  // The extension runs straight on along the cut; the real line bends north-west towards Secaucus.
  const WEST = H.west || null
  let cutSrc = D.cut, gridSrc = D.grid, southSrc = D.nrt.tubes.south
  if (WEST) {
    const L = D.cut[D.cut.length - 1], step = WEST.step || 20, ext = [], gExt = D.grid.map(() => [])
    const sm = t => t * t * (3 - 2 * t)
    for (let x = L[0] - step; x >= WEST.x1 - 0.1; x -= step) {
      const t = sm(Math.min(1, (L[0] - x) / 100))
      ext.push([x, L[1], L[2] + (WEST.meadow - L[2]) * t, WEST.rock, 0])
      D.grid.forEach((row, j) => gExt[j].push(row[row.length - 1] + (WEST.meadow - row[row.length - 1]) * t))
    }
    cutSrc = D.cut.concat(ext); gridSrc = D.grid.map((row, j) => row.concat(gExt[j]))
    const S = D.nrt.tubes.south, sl = S[S.length - 1]
    southSrc = S.concat(ext.map(c => { const t = sm(Math.min(1, (sl[0] - c[0]) / 220)); return [c[0], sl[1], sl[2] + (WEST.rail - sl[2]) * t] }))
  }
  const cut = cutSrc.map(([x, y, zg, zr, w]) => ({ x, y, zg, zr: Math.max(D.base, Math.min(zr, zg)), w }))
  const NX = cut.length
  // An optional notch [east x, west x] cuts the block open to show both tubes. The Nov 2026 data has none:
  // seen from the side, the tubes floating in the gap read as a dark block in mid-river.
  const [NE, NW] = D.notch || [null, null]
  const hasNotch = NE != null
  const inNotch = x => hasNotch && x < NE - 0.1 && x > NW + 0.1
  const iNE = hasNotch ? cut.findIndex(c => Math.abs(c.x - NE) < 0.5) : cut.length - 1
  const iNW = hasNotch ? cut.findIndex(c => Math.abs(c.x - NW) < 0.5) : cut.length - 1
  const rows = gridSrc.length, nstep = D.nstep
  const isWater = (x, z) => x <= D.shores.manhattan && x >= D.shores.nj && z < MSL
  const rockAt = x => { if (WEST && x < D.cut[D.cut.length - 1][0]) return WEST.rock; const L = D.rock.line; if (x >= L[0][0]) return L[0][1]; for (let i = 1; i < L.length; i++) if (x >= L[i][0]) { const a = L[i - 1], b = L[i], t = (x - a[0]) / (b[0] - a[0]); return a[1] + t * (b[1] - a[1]) } return L[L.length - 1][1] }
  const nrt = D.nrt
  const south = southSrc, north = nrt.tubes.north
  const tubeAt = (P, x) => { for (let i = 1; i < P.length; i++) if (P[i][0] <= x) { const a = P[i - 1], b = P[i], t = (x - a[0]) / (b[0] - a[0] || 1); return [x, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])] } return P[P.length - 1] }

  // ------------------------------------------------------------ strata faces
  // A face is a list of columns {x, y, zg, zr, w}; each column is cut into rock (base..rock top),
  // soft ground (rock top..ground) and water (bed..mean sea level).
  const Prock = [], Psoft = [], Pwater = [], Pfill = []
  function quad(out, a, b, za0, za1, zb0, zb1) {
    if (za1 - za0 < 0.01 && zb1 - zb0 < 0.01) return
    out.push(a.x, a.y, za0, b.x, b.y, zb0, b.x, b.y, zb1, a.x, a.y, za0, b.x, b.y, zb1, a.x, a.y, za1)
  }
  // the same quad with every vertex at an anchor height (za, zb) plus an unscaled offset (o0 bottom, o1 top)
  function quadO(out, offs, a, b, za, zb, o0, o1) {
    out.push(a.x, a.y, za, b.x, b.y, zb, b.x, b.y, zb, a.x, a.y, za, b.x, b.y, zb, a.x, a.y, za)
    offs.push(o0, o0, o1, o0, o1, o1)
  }
  function face(cols) {
    for (let i = 0; i < cols.length - 1; i++) {
      const a = cols[i], b = cols[i + 1]
      quad(Prock, a, b, BASE, a.zr, BASE, b.zr)
      const soft = (a.w || b.w) ? Psoft : Pfill
      quad(soft, a, b, a.zr, a.zg, b.zr, b.zg)
      quad(Pwater, a, b, a.zg, a.w ? MSL : a.zg, b.zg, b.w ? MSL : b.zg)
    }
  }
  // the long cut face, minus the notch
  if (hasNotch) { face(cut.slice(0, iNE + 1)); face(cut.slice(iNW)) } else face(cut)
  // transverse faces: the two ends and the two notch walls
  const offN = j => j * nstep
  function trans(i) {
    const c = cut[i]
    return gridSrc.map((row, j) => { const zg = row[i], zr = Math.max(BASE, Math.min(rockAt(c.x), zg)); return { x: c.x, y: c.y + offN(j), zg, zr, w: isWater(c.x, zg) ? 1 : 0 } })
  }
  const ends = (hasNotch ? [0, iNE, iNW, NX - 1] : [0, NX - 1]).filter(i => !featherA || featherA(cut[i].x) > 0.5)
  for (const i of ends) face(trans(i))
  mesh(Prock, basic(COL.rock, KEY.main), { feather: true })
  mesh(Psoft, basic(COL.silt, KEY.main), { feather: true })
  mesh(Pfill, basic(COL.fill, KEY.main), { feather: true })
  mesh(Pwater, basic(COL.water, KEY.water, 1, { depthWrite: false }), { order: 1 })

  // rock hatching on the long face: short diagonal strokes in screen-independent frame units
  {
    const segs = [], sp = 60
    for (let i = 0; i < NX - 1; i += 1) {
      const c = cut[i]; if (inNotch(c.x)) continue
      if (Math.round(c.x) % sp !== 0) continue
      if (featherA && featherA(c.x) < 0.9) continue
      for (let z = BASE + 3; z < c.zr - 2; z += 7) segs.push(c.x - 0.0, c.y - 0.3, z, c.x - 14, c.y - 0.3, z + 3)
    }
    line(segs, COL.rockHatch, 0.8, KEY.main, { opacity: 0.9 })
  }
  // edges: ground line, top of rock, riverbed, water line, base
  {
    const g = [], r = [], w = [], b = []
    const run = (lo, hi) => {
      for (let i = lo; i < hi; i++) {
        const a = cut[i], c = cut[i + 1]
        if (featherA && Math.min(featherA(a.x), featherA(c.x)) < 0.6) continue
        g.push(a.x, a.y - 0.4, a.zg, c.x, c.y - 0.4, c.zg)
        if (a.zr < a.zg - 0.3 || c.zr < c.zg - 0.3) r.push(a.x, a.y - 0.4, a.zr, c.x, c.y - 0.4, c.zr)
        if (a.w && c.w) w.push(a.x, a.y - 0.4, MSL, c.x, c.y - 0.4, MSL)
        b.push(a.x, a.y - 0.4, BASE, c.x, c.y - 0.4, BASE)
      }
    }
    if (hasNotch) { run(0, iNE); run(iNW, NX - 1) } else run(0, NX - 1)
    line(g, COL.ink2, 1.2, KEY.main)
    line(r, COL.rockEdge, 1.1, KEY.main, { dashed: true, dash: 5, gap: 3 })
    line(w, COL.waterEdge, 1.4, KEY.water)
    line(b, COL.ink3, 0.8, KEY.main)
    // outline the transverse faces
    const t = []
    for (const i of ends) { const T = trans(i); for (let j = 0; j < T.length - 1; j++) t.push(T[j].x, T[j].y, T[j].zg, T[j + 1].x, T[j + 1].y, T[j + 1].zg); const L = T[T.length - 1]; t.push(L.x, L.y, L.zg, L.x, L.y, BASE, T[0].x, T[0].y, BASE, L.x, L.y, BASE) }
    line(t, COL.ink3, 0.9, KEY.main)
  }

  // ------------------------------------------------------------ the top: terrain and riverbed, then the water
  {
    const tP = [], tC = [], wP = []
    const cLand = new THREE.Color(COL.top), cBed = new THREE.Color(COL.bed)
    const V = (i, j) => { const c = cut[i]; return [c.x, c.y + offN(j), gridSrc[j][i]] }
    const pushV = (v) => { tP.push(...v); const c = isWater(v[0], v[2]) ? cBed : cLand; tC.push(c.r, c.g, c.b) }
    const span = (lo, hi) => {
      for (let i = lo; i < hi; i++) for (let j = 0; j < rows - 1; j++) {
        const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1)
        pushV(a); pushV(b); pushV(c); pushV(a); pushV(c); pushV(d)
        const wa = isWater(a[0], a[2]), wb = isWater(b[0], b[2]), wc = isWater(c[0], c[2]), wd = isWater(d[0], d[2])
        if (wa || wb || wc || wd) {
          const m = v => [v[0], v[1], MSL]
          wP.push(...m(a), ...m(b), ...m(c), ...m(a), ...m(c), ...m(d))
        }
      }
    }
    if (hasNotch) { span(0, iNE); span(iNW, NX - 1) } else span(0, NX - 1)
    mesh(tP, lambert(KEY.main, 1, { vertexColors: true }), { lit: true, colors: tC, feather: true })
    mesh(wP, basic(COL.waterTop, KEY.water, 0.55, { depthWrite: false }), { order: 3 })
  }

  // ------------------------------------------------------------ North River Tunnels
  const R0 = nrt.r_out, R1 = nrt.r_in, AX = nrt.axis_above_tor
  const inTunnel = x => x <= nrt.portal_e && x >= nrt.portal_x
  // south tube cut lengthwise on the face: lining band, open interior, track
  {
    // anchored on the rail (stretched), the tube itself at true size: round at any exaggeration
    const lin = [], ins = [], linO = [], insO = []
    for (let i = 0; i < south.length - 1; i++) {
      const a = south[i], b = south[i + 1]
      if (!inTunnel(a[0]) || !inTunnel(b[0]) || inNotch(a[0]) || inNotch(b[0])) continue
      const A = { x: a[0], y: a[1] - 0.6 }, B = { x: b[0], y: b[1] - 0.6 }
      quadO(lin, linO, A, B, a[2], b[2], AX - R0, AX + R0)
      const A2 = { x: a[0], y: a[1] - 1.0 }, B2 = { x: b[0], y: b[1] - 1.0 }
      quadO(ins, insO, A2, B2, a[2], b[2], AX - R1, AX + R1)
    }
    mesh(lin, basic(COL.lining, KEY.main), { order: 4, off: linO })
    mesh(ins, basic(COL.inside, KEY.main), { order: 5, off: insO })
  }
  // track in both tubes (the north one shows only in the notch and from above the portals)
  const southPath = south.map(p => [p[0], p[1], p[2]])
  {
    const s = [], n = []
    const tEnd = WEST ? WEST.trackEnd : -1e9, d = []
    for (let i = 0; i < south.length - 1; i++) (south[i + 1][0] >= tEnd ? s : d).push(south[i][0], south[i][1] - 1.4, south[i][2], south[i + 1][0], south[i + 1][1] - 1.4, south[i + 1][2])
    for (let i = 0; i < north.length - 1; i++) if (!inTunnel(north[i][0]) || inNotch(north[i][0])) n.push(...north[i], ...north[i + 1])
    line(s, COL.track, 2.4, KEY.main)
    line(n, COL.track, 2.0, KEY.main)
    if (d.length) line(d, COL.track, 2.0, KEY.main, { dashed: true, dash: 6, gap: 5, opacity: 0.6 })
  }
  // New Jersey: the line comes out of the Bergen Hill portal and runs on a low embankment across the Meadowlands
  if (WEST) {
    const sec = [], top = [], slope = [], edge = [], y0 = south[0][1]
    const pts = south.filter(p => p[0] <= WEST.embE)
    const zgAt = x => { const c = cut.reduce((m, q) => Math.abs(q.x - x) < Math.abs(m.x - x) ? q : m); return c.zg }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1], ga = Math.min(zgAt(a[0]), a[2] - 0.6), gb = Math.min(zgAt(b[0]), b[2] - 0.6)
      const A = { x: a[0], y: a[1] - 0.7 }, B = { x: b[0], y: b[1] - 0.7 }
      quad(sec, A, B, ga, a[2] - 0.2, gb, b[2] - 0.2)
      const hA = a[2] - ga, hB = b[2] - gb
      top.push(a[0], y0, a[2] - 0.2, b[0], y0, b[2] - 0.2, b[0], y0 + 4, b[2] - 0.2, a[0], y0, a[2] - 0.2, b[0], y0 + 4, b[2] - 0.2, a[0], y0 + 4, a[2] - 0.2)
      slope.push(a[0], y0 + 4, a[2] - 0.2, b[0], y0 + 4, b[2] - 0.2, b[0], y0 + 4 + 2 * hB, gb, a[0], y0 + 4, a[2] - 0.2, b[0], y0 + 4 + 2 * hB, gb, a[0], y0 + 4 + 2 * hA, ga)
      if (featherA(a[0]) > 0.6) edge.push(a[0], y0 - 0.9, ga, b[0], y0 - 0.9, gb)
    }
    mesh(sec, basic('#c9bc9c', KEY.main), { feather: true, order: 4 })
    mesh(top, basic('#bdb3a0', KEY.main), { feather: true, order: 4 })
    mesh(slope, lambert(KEY.main, 1, { color: '#d8cdb2' }), { lit: true, feather: true, order: 3 })
    line(edge, COL.ink3, 0.9, KEY.main)
  }
  // tubes inside the notch: the north tube whole, the south tube's back half (the front half is cut away)
  function tubeSurface(P, x0, x1, r, th0, th1, out, offs) {
    const K = 20, pts = P.filter(p => p[0] <= x0 + 0.1 && p[0] >= x1 - 0.1)
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < K; k++) {
      const t0 = th0 + (th1 - th0) * k / K, t1 = th0 + (th1 - th0) * (k + 1) / K
      const v = (p, t) => [p[0], p[1] + r * Math.cos(t), p[2]], o = t => AX + r * Math.sin(t)
      const a = v(pts[i], t0), b = v(pts[i + 1], t0), c = v(pts[i + 1], t1), d = v(pts[i], t1)
      out.push(...a, ...b, ...c, ...a, ...c, ...d); offs.push(o(t0), o(t0), o(t1), o(t0), o(t1), o(t1))
    }
  }
  if (hasNotch) {
    const o = [], oO = []
    tubeSurface(north, NE, NW, R0, 0, Math.PI * 2, o, oO)
    tubeSurface(south, NE, NW, R0, 0, Math.PI * 2, o, oO)
    mesh(o, lambert(KEY.main, 1, { color: COL.lining }), { lit: true, off: oO })
    // tube rings on the notch walls and end faces (cross-sections)
    const ringL = [], ringI = [], rlO = [], riO = []
    const ring = (c, y0, x, r0, r1, th0, th1, dx) => { // c: rail height (stretched); the ring is at true size above it
      const K = 36
      for (let k = 0; k < K; k++) {
        const a0 = th0 + (th1 - th0) * k / K, a1 = th0 + (th1 - th0) * (k + 1) / K
        const p = (r, a) => [x + dx, y0 + r * Math.cos(a), c], o = (r, a) => AX + r * Math.sin(a)
        ringL.push(...p(r1, a0), ...p(r0, a0), ...p(r0, a1), ...p(r1, a0), ...p(r0, a1), ...p(r1, a1))
        rlO.push(o(r1, a0), o(r0, a0), o(r0, a1), o(r1, a0), o(r0, a1), o(r1, a1))
        const ctr = [x + dx * 1.5, y0, c]
        ringI.push(...ctr, ...p(r1, a0).map((v, q) => q === 0 ? x + dx * 1.5 : v), ...p(r1, a1).map((v, q) => q === 0 ? x + dx * 1.5 : v))
        riO.push(AX, o(r1, a0), o(r1, a1))
      }
    }
    for (const [x, dx] of [[NE, -0.5], [NW, 0.5]]) {
      const s = tubeAt(south, x), n = tubeAt(north, x)
      ring(s[2], s[1], x, R0, R1, 0, Math.PI * 2, dx)
      ring(n[2], n[1], x, R0, R1, 0, Math.PI * 2, dx)
    }
    mesh(ringL, basic(COL.lining, KEY.main), { order: 6, off: rlO })
    mesh(ringI, basic(COL.inside, KEY.main), { order: 6, off: riO })
  }
  // both tubes in cross-section on the block's east end, at the 10th Ave portal, where the explore finale's train goes in
  {
    const ringL = [], ringI = [], rlO = [], riO = [], K = 36, x = cut[0].x + 0.4
    for (const P of [south, north]) {
      const t = tubeAt(P, x), c = t[2], y0 = t[1]
      for (let k = 0; k < K; k++) {
        const a0 = k / K * Math.PI * 2, a1 = (k + 1) / K * Math.PI * 2
        const p = (r, a) => [x, y0 + r * Math.cos(a), c], o = (r, a) => AX + r * Math.sin(a)
        ringL.push(...p(R1, a0), ...p(R0, a0), ...p(R0, a1), ...p(R1, a0), ...p(R0, a1), ...p(R1, a1))
        rlO.push(o(R1, a0), o(R0, a0), o(R0, a1), o(R1, a0), o(R0, a1), o(R1, a1))
        ringI.push(x + 0.2, y0, c, ...p(R1, a0).map((v, q) => q === 0 ? x + 0.2 : v), ...p(R1, a1).map((v, q) => q === 0 ? x + 0.2 : v))
        riO.push(AX, o(R1, a0), o(R1, a1))
      }
    }
    mesh(ringL, basic(COL.lining, KEY.main), { order: 6, off: rlO })
    mesh(ringI, basic('#3a3833', KEY.main), { order: 6, off: riO })
  }

  // ------------------------------------------------------------ shafts
  // Weehawken: on the cut, drawn as an open well (wider at the top) down to the tubes.
  // Manhattan: north of the tunnels, inside the block, so only its outline at the surface and a dashed well.
  for (const s of D.shafts) {
    const e = []
    if (s.face) {
      const c = cut.reduce((m, q) => Math.abs(q.x - s.cx) < Math.abs(m.x - s.cx) ? q : m)
      const y = c.y - 0.8, t = s.top_len / 2, b = s.bot_len / 2
      const P = [s.cx + t, y, s.ztop, s.cx - t, y, s.ztop, s.cx - b, y, s.zbot, s.cx + t, y, s.ztop, s.cx - b, y, s.zbot, s.cx + b, y, s.zbot]
      mesh(P, basic(COL.shaft, KEY.main), { order: 7 })
      polySegs([[s.cx + t, y - 0.2, s.ztop], [s.cx + b, y - 0.2, s.zbot], [s.cx - b, y - 0.2, s.zbot], [s.cx - t, y - 0.2, s.ztop]], e)
      polySegs([...s.vent, s.vent[0]].map(p => [p[0], p[1], s.ztop + 0.3]), e)
      line(e, COL.ink, 1.1, KEY.main)
    } else {
      polySegs([...s.poly, s.poly[0]].map(p => [p[0], p[1], s.ztop + 0.3]), e)
      line(e, COL.ink, 1.1, KEY.main)
      const w = []
      for (const p of s.poly) w.push(p[0], p[1], s.ztop, p[0], p[1], s.zbot)
      polySegs([...s.poly, s.poly[0]].map(p => [p[0], p[1], s.zbot]), w)
      line(w, COL.ink2, 0.9, KEY.main, { dashed: true, dash: 3, gap: 3, noDepth: true, opacity: 0.6 })
    }
  }

  // ------------------------------------------------------------ Gateway Hudson Tunnel (ghost)
  const gw = D.gateway
  {
    const o = [], oO = [], cl = [], clO = []
    const K = 14, R = gw.r_out, AXg = gw.axis_above_tor
    for (const P of gw.tubes) {
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1
        const nx = -dy / L, ny = dx / L
        for (let k = 0; k < K; k++) {
          const t0 = 2 * Math.PI * k / K, t1 = 2 * Math.PI * (k + 1) / K
          const v = (p, t) => [p[0] + nx * R * Math.cos(t), p[1] + ny * R * Math.cos(t), p[2]], q = t => AXg + R * Math.sin(t)
          o.push(...v(a, t0), ...v(b, t0), ...v(b, t1), ...v(a, t0), ...v(b, t1), ...v(a, t1))
          oO.push(q(t0), q(t0), q(t1), q(t0), q(t1), q(t1))
        }
        cl.push(a[0], a[1], a[2], b[0], b[1], b[2]); clO.push(AXg, AXg)
      }
    }
    mesh(o, basic(COL.gw, KEY.gw, 0.09, { depthWrite: false }), { order: 9, off: oO })
    line(cl, COL.gw, 1.3, KEY.gw, { dashed: true, dash: 6, gap: 4, opacity: 0.9, off: clO })
    // boxes: Hudson Yards casing, NJ portal, shafts (each { poly, z0, z1 })
    const bx = [], be = [], bxO = [], beO = []
    const off = [], offTick = []
    const gwAxis = x => tubeAt(gw.tubes[0], x)[2] + AXg
    for (const it of gw.items || []) {
      if (!it.poly) continue
      const P = it.poly, z0 = it.z0, z1 = it.z1
      if (it.off) {
        // off the section line: dashed outline, plus a short tick for the local ground it starts from
        // rings at the top and the bottom, and only the two outer walls, so it reads as a shaft and not a striped prism
        const iL = P.reduce((m, p, i) => p[0] < P[m][0] ? i : m, 0), iR = P.reduce((m, p, i) => p[0] > P[m][0] ? i : m, 0)
        for (let i = 0; i < P.length; i++) {
          const a = P[i], b = P[(i + 1) % P.length]
          off.push(a[0], a[1], z1, b[0], b[1], z1, a[0], a[1], z0, b[0], b[1], z0)
          if (i === iL || i === iR) off.push(a[0], a[1], z0, a[0], a[1], z1)
        }
        const cx = P.reduce((m, p) => m + p[0], 0) / P.length, cy = P.reduce((m, p) => m + p[1], 0) / P.length
        offTick.push(cx - 70, cy, z1, cx + 70, cy, z1)
        continue
      }
      if (it.kind === 'shaft') { const top = []; polySegs([...P, P[0]].map(p => [p[0], p[1], z1 + 0.3]), top); be.push(...top); for (let i = 0; i < top.length / 3; i++) beO.push(0) }
      // a shaft is a hole down from the surface, so its depth stretches; a casing is a concrete box around the
      // tubes, so it keeps its true height around the stretched tube axis
      const cx = P.reduce((m, p) => m + p[0], 0) / P.length, za = it.kind === 'shaft' ? null : gwAxis(cx)
      const zz = z => za == null ? [z, 0] : [za, z - za]
      for (let i = 0; i < P.length; i++) {
        const a = { x: P[i][0], y: P[i][1] }, b = { x: P[(i + 1) % P.length][0], y: P[(i + 1) % P.length][1] }
        const [q0, o0] = zz(z0), [q1, o1] = zz(z1)
        if (za == null) { quad(bx, a, b, z0, z1, z0, z1); for (let k = 0; k < 6; k++) bxO.push(0) } else quadO(bx, bxO, a, b, za, za, o0, o1)
        be.push(a.x, a.y, q1, b.x, b.y, q1, a.x, a.y, q0, b.x, b.y, q0); beO.push(o1, o1, o0, o0)
        if (it.kind !== 'shaft') { be.push(a.x, a.y, q0, a.x, a.y, q1); beO.push(o0, o1) }
      }
    }
    if (bx.length && !H.gwOutline) mesh(bx, basic(COL.gw, KEY.gw, 0.12, { depthWrite: false }), { order: 9, off: bxO })
    if (be.length) line(be, COL.gw, H.gwOutline ? 0.9 : 1.1, KEY.gw, { opacity: H.gwOutline ? 0.55 : 0.8, dashed: !!H.gwOutline, dash: 4, gap: 3, off: beO })
    if (off.length) { line(off, COL.gw, 1.1, KEY.gw, { dashed: true, dash: 4, gap: 3, opacity: 0.8 }); line(offTick, COL.ink2, 1.2, KEY.gw) }
  }

  // ------------------------------------------------------------ context: shorelines, piers, roads, cliffs
  {
    // inside the block they belong to the section; south of the cut they are context for the Gateway tunnel
    const yCut = x => tubeAt(south, Math.max(Math.min(x, south[0][0]), south[south.length - 1][0]))[1]
    const inBlock = p => p[1] >= yCut(p[0]) && p[1] <= yCut(p[0]) + D.block
    const c = [], c2 = [], p = [], p2 = []
    for (const L of D.coast) for (let i = 0; i < L.length - 1; i++) (inBlock(L[i]) && inBlock(L[i + 1]) ? c : c2).push(L[i][0], L[i][1], MSL, L[i + 1][0], L[i + 1][1], MSL)
    for (const P of D.piers) { const Q = [...P, P[0]]; for (let i = 0; i < Q.length - 1; i++) (inBlock(Q[i]) ? p : p2).push(Q[i][0], Q[i][1], 2.0, Q[i + 1][0], Q[i + 1][1], 2.0) }
    line(c, COL.waterEdge, 1.1, KEY.ctx); line(c2, COL.waterEdge, 1.0, KEY.plan, { opacity: 0.8 })
    line(p, COL.ink3, 0.9, KEY.ctx); line(p2, COL.ink3, 0.8, KEY.plan, { opacity: 0.8 })
    const r = [], r2 = [], cf = [], cf2 = []
    for (const rd of D.roads) for (const L of rd.lines) for (let i = 0; i < L.length - 1; i++) (inBlock(L[i]) && inBlock(L[i + 1]) ? r : r2).push(...L[i], ...L[i + 1])
    for (const L of D.cliffs) for (let i = 0; i < L.length - 1; i++) (inBlock(L[i]) && inBlock(L[i + 1]) ? cf : cf2).push(...L[i], ...L[i + 1])
    line(r, '#8f8470', 1.6, KEY.ctx); line(r2, '#8f8470', 1.3, KEY.plan, { opacity: 0.8 })
    line(cf, COL.rockEdge, 1.0, KEY.ctx, { dashed: true, dash: 3, gap: 3 }); line(cf2, COL.rockEdge, 1.0, KEY.plan, { dashed: true, dash: 3, gap: 3, opacity: 0.8 })
    // the river south of the cut, as a flat translucent sheet at mean sea level
    const wr = [], st = D.water_step / 2
    for (const [y, x0, x1] of D.water_runs || []) {
      const yy0 = Math.min(y + st, yCut((x0 + x1) / 2) - 1), yy1 = y - st
      if (yy0 <= yy1) continue
      const a = { x: x0 + st, y: yy1 }, b = { x: x1 - st, y: yy1 }
      wr.push(a.x, yy1, MSL, b.x, yy1, MSL, b.x, yy0, MSL, a.x, yy1, MSL, b.x, yy0, MSL, a.x, yy0, MSL)
    }
    mesh(wr, basic(COL.waterTop, KEY.plan, 0.45, { depthWrite: false }), { order: 2 })
  }

  // ------------------------------------------------------------ depth ruler and the width of the river
  // the ruler stands in the river west of the Manhattan bulkhead, clear of the shafts and casings;
  // a second one under the Palisades is shown only in the phone crop of the crossing (explore.js camN)
  const rulerX = D.shores.manhattan - 240, rulerNJX = -3840
  const near = x => cut.reduce((m, q) => Math.abs(q.x - x) < Math.abs(m.x - x) ? q : m)
  const cRul = near(rulerX), cRulNJ = near(rulerNJX)
  {
    const ruler = (x, yR, dir, key) => {
      const s = []
      s.push(x, yR, MSL, x, yR, MSL - 100 * FT)
      for (let f = 0; f <= 100; f += 25) s.push(x, yR, MSL - f * FT, x + dir * 14, yR, MSL - f * FT)
      line(s, COL.ink, 1.1, key, { noDepth: true })
    }
    ruler(rulerX, cRul.y - 3, -1, KEY.main)
    ruler(rulerNJX, cRulNJ.y - 3, 1, KEY.rulerNJ)
    const zd = 4.0, m = D.shores, d = []
    d.push(m.manhattan, cRul.y - 3, zd, m.nj, cRul.y - 3, zd)
    for (const x of [m.manhattan, m.nj]) d.push(x, cRul.y - 3, zd - 2.5, x, cRul.y - 3, zd + 2.5)
    line(d, COL.ink, 1.0, KEY.main, { noDepth: true })
  }

  // ------------------------------------------------------------ labels (explore.js LAB format)
  const HL = s => `<span class="t">${s}</span>`
  const SUB = s => `<span class="s">${s}</span>`
  const P = (x, y, z) => ({ x, y, z })
  const ftBelow = z => fmt((MSL - z) / FT)
    const low = south.reduce((m, p) => p[2] < m[2] ? p : m)
  const bedMin = cut.filter(c => c.w).reduce((m, c) => c.zg < m.zg ? c : m)
  const across = D.shores.manhattan - D.shores.nj
  const dag = s => s ? '†' : ''
  const deg = Math.round
  const labels = [
    { at: P(rulerX - 16, cRul.y - 3, MSL), dx: -6, dy: 0, cls: 'num', fixed: true, nolead: true, rulerM: true, html: 'mean sea level' },
    { at: P(rulerX - 16, cRul.y - 3, MSL - 50 * FT), dx: -6, dy: 0, cls: 'num', fixed: true, nolead: true, rulerM: true, wide: true, html: '50 ft' },
    { at: P(rulerX - 16, cRul.y - 3, MSL - 100 * FT), dx: -6, dy: 0, cls: 'num', fixed: true, nolead: true, rulerM: true, html: '100 ft below' },
    { at: P(rulerNJX + 16, cRulNJ.y - 3, MSL), dx: 6, dy: 0, cls: 'num', fixed: true, nolead: true, rulerNJ: true, html: 'mean sea level' },
    { at: P(rulerNJX + 16, cRulNJ.y - 3, MSL - 50 * FT), dx: 6, dy: 0, cls: 'num', fixed: true, nolead: true, rulerNJ: true, wide: true, html: '50 ft' },
    { at: P(rulerNJX + 16, cRulNJ.y - 3, MSL - 100 * FT), dx: 6, dy: 0, cls: 'num', fixed: true, nolead: true, rulerNJ: true, html: '100 ft below' },
    { at: P(D.shores.nj + 0.24 * across, cRul.y - 3, 4), dx: 0, dy: -8, cls: 'num', fixed: true, nolead: true, html: `${fmt(across / FT / 10) * 10} ft shore to shore` },
    { at: P(bedMin.x, bedMin.y, bedMin.zg), dx: -10, dy: -70, html: HL('Riverbed') + '<br>' + SUB(`about ${ftBelow(bedMin.zg)} ft below mean sea level`) + '<br>' + SUB(`bedrock about ${deg(D.rock.deepest_ft / 10) * 10} ft down mid-river`) },
    { at: P(low[0], low[1], low[2]), dx: 60, dy: 50, scene: { tunnel: { dx: -40, dy: 150 } }, cls: 'keep', html: HL('Tunnel low point') + '<br>' + SUB(`top of rail about ${ftBelow(low[2])} ft below mean sea level`) },
    { at: P(-1800, south[0][1], tubeAt(south, -1800)[2] + AX + R0), dx: -10, dy: -130, html: HL('North River Tunnels, opened 1910') + '<br>' + SUB(`two single-track tubes, ${deg(2 * R0 / FT)} ft across, ${deg(nrt.spacing / FT)} ft apart`) + '<br>' + SUB('the cut runs through the south tube') },
    { at: P(-2300, cut[0].y, -40), dx: 0, dy: 0, cls: 'lt', nolead: true, html: 'silt' },
    ...(BASE < -95 ? [{ at: P(-1950, cut[0].y, -104), dx: 0, dy: 0, cls: 'lt', nolead: true, html: 'bedrock' }] : []),
    { at: P(D.shores.manhattan, cut[0].y, 2), dx: -10, dy: -170, hideIn: ['crossing'], html: HL('Manhattan bulkhead') + '<br>' + SUB('12th Ave, Route 9A') },
    { at: P(D.shores.nj, cut[0].y, 2), dx: -34, dy: -40, html: HL('Weehawken waterfront') },
    { at: P(nrt.portal_x, south[0][1], tubeAt(south, nrt.portal_x)[2] + 4), dx: -20, dy: 60, html: HL('Bergen Hill portal') + '<br>' + SUB('North Bergen, NJ') },
    { at: P(nrt.portal_e, 78, tubeAt(south, nrt.portal_e)[2]), dx: -10, dy: 275, scene: { crossing: { dx: -10, dy: 200 } }, html: HL('10th Ave portal') + '<br>' + SUB('tracks continue to Penn Station') },
    { at: P(-955, cut[0].y, rockAt(-955)), dx: -10, dy: 35, cls: 'lt', html: 'top of rock†' },
    { at: P(-900, cut[0].y + 70, D.grid[7][cut.findIndex(c => Math.abs(c.x + 900) < 5)]), dx: -10, dy: -247, hideIn: ['crossing'], html: HL('West Side Yard') + '<br>' + SUB('open-cut rail yard, partly decked by Hudson Yards') },
    { at: P(-3600, 140, 60), dx: 0, dy: -50, html: HL('Bergen Hill, the Palisades') + '<br>' + SUB('diabase and sandstone') },
  ]
  // phone crop of the crossing (New Jersey half): the Gateway status, anchored on the tube under the Palisades
  {
    const T = gw.tubes[0], q = T.reduce((m, p) => Math.abs(p[0] + 3450) < Math.abs(m[0] + 3450) ? p : m)
    labels.push({ at: P(q[0], q[1], q[2] + gw.axis_above_tor), dx: 10, dy: 60, rulerNJ: true, cls: 'keep', html: HL('Gateway Hudson Tunnel†') + '<br>' + SUB('two tubes under construction; the first boring machine started east from the Tonnelle Ave portal Oct 8, 2026') })
  }
  for (const s of D.shafts) {
    labels.push({ at: P(s.cx, s.cy, s.ztop), dx: s.dx ?? 0, dy: s.dy ?? -70, html: HL(s.name + dag(s.dagger)) + (s.sub ? '<br>' + SUB(s.sub) : '') })
  }
  for (const it of gw.items || []) if (it.label) labels.push({ at: P(it.lx, it.ly, it.lz), dx: it.dx ?? 0, dy: it.dy ?? 60, scene: it.scene, gw: true, hideIn: /casing/i.test(it.label) ? ['crossing'] : undefined, cls: it.kind === 'label' ? 'keep' : undefined, html: HL(it.label + dag(it.dagger)) + (it.sub ? '<br>' + SUB(it.sub) : '') })
  if (WEST) {
    labels.push({ at: P(WEST.labelX, south[0][1] + 90, WEST.meadow), dx: 0, dy: 0, cls: 'lt', nolead: true, west: true, html: 'the Meadowlands' })
    const e = south.find(p => p[0] <= WEST.trackEnd) || south[south.length - 1]
    labels.push({ at: P(e[0], e[1], e[2]), dx: -10, dy: -60, west: true, html: HL('On to Secaucus Junction') + '<br>' + SUB('and Newark, across the Meadowlands') })
  }
  for (const L of D.labels || []) labels.push({ at: P(L.x, L.y, L.z), dx: L.dx, dy: L.dy, cls: L.cls, gw: L.gw, html: (L.t ? HL(L.t) : '') + (L.t && L.s ? '<br>' : '') + (L.s ? SUB(L.s) : '') })

  // ------------------------------------------------------------ api
  function setVE(v) {
    if (Math.abs(v - ve) < 1e-4) return
    ve = v
    for (const d of dyn) {
      const a = d.geo.attributes.position.array
      for (let i = 0; i < d.zs.length; i++) a[3 * i + 1] = Y(d.zs[i]) + (d.off ? d.off[i] : 0)
      d.geo.attributes.position.needsUpdate = true
      if (d.lit) d.geo.computeVertexNormals()
    }
    for (const L of lines) {
      const g = L.l.geometry
      if (g.setPositions) g.setPositions(mapSegs(L.segs, L.off))
      else { g.setAttribute('position', new THREE.Float32BufferAttribute(mapSegs(L.segs, L.off), 3)) }
      if (L.dashed) L.l.computeLineDistances()
    }
  }
  function setOpacity(key, o) { for (const m of own[key] || []) { m.opacity = o * m.userData.base; m.visible = m.opacity > 0.01 } }
  for (const k in own) setOpacity(k, 1)
  return { group: root, labels, setVE, setOpacity, keys: KEY, southPath, data: D, get ve() { return ve } }
}
