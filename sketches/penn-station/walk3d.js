// First-person walk from the downtown 1/2/3 platform to an NJ Transit platform (tracks 1 to 12), at true scale, inside
// a walkable model of the halls around the route: the 1/2/3 platform, R135, the Hilton Passageway, the LIRR Concourse
// and Central Corridor, the Exit Concourse, the NJ Transit link and mezzanine (the pit), the NJ Transit 7th Ave
// Concourse (the ticket hall), the upper corridor, the 8th Ave Concourse and the platforms of tracks 1 to 12.
// Shared geometry comes from data/walk3d.json (rooms authored from research/ultra/*.truth.md; "halls" snapshotted from
// data/concourse.json). The parts that depend on the reader's track (the open door, its escalator or stair, the train)
// are generated here. Frame (x east, y north, z m NAVD88) maps to three.js (x, z, -y). Eye height 1.6 m.
//
//   const walk = await createWalk(THREE, stage, { onStop(k, stop, n, moving) {}, track: 3 })
//   walk.show(); walk.go(k); walk.next(); walk.prev(); walk.play(); walk.setTrack(t); walk.hide(); walk.info()
//
// Looking and walking: drag to look; W A S D or the arrow keys to walk (when the view has focus); click or tap a floor
// to walk there; tap a numbered ring to go to that stop. On phones: swipe sideways to look, the square pad to walk,
// "Look" to unlock looking up and down (the page does not scroll inside the view while it is on), "Tilt" for the
// phone's motion sensor. Walking is kept on the floors, stairs, escalators and ramps of the model.
//
// Drawing: all solid surfaces are one merged mesh (Lambert, a hemisphere light and a sun) whose vertex colors carry a
// baked ambient occlusion (darker wall feet, floor and ceiling edges, contact shadows). Light fittings and lit shop
// fronts are one unlit mesh. Every sign is drawn into one texture atlas. About a dozen draw calls in all.

const BASE_URL = new URL('.', import.meta.url).href
const PAPER = '#f7f5f0'
const COL = {
  floor: '#e9e5dc', sub: '#e4e2dd', pit: '#efe2d3', plat: '#e6e1d6', plat2: '#dcd7cc', bed: '#9f998d',
  wall: '#f4f2ed', ceil: '#f1eee8', vault: '#fbf8f1', slab: '#b9b3a7', edge: '#cbc5b9',
  hall: '#ece2d0', hall8: '#dedcd7', lirr: '#d9dee2', lirrwall: '#f4f6f6', marble: '#efe5d5', tile: '#f6f6f2', hfloor: '#ddd4c3', hwall: '#eee6d6', wains: '#cdbfa6', wall8: '#e8e7e3',
  subcar: '#c9cdd3', band: '#6f7883', njtcar: '#dadde1', njtband: '#8b95a3', njtstripe: '#d8651f', njtwin: '#5b6672',
  turnstile: '#8a8782', door: '#4a4844', dark: '#3d3b38', store: '#e2d8c6', elev: '#a9b1b8', elevdoor: '#c9ced3',
  tread: '#ddd7cb', riser: '#c9c2b4', ramp: '#e6dac6', escal: '#8f8c86', balus: '#d3dadb', groove: '#5b5852', skirtE: '#6b6863', rail2: '#2e2e2e',
  parapet: '#ddd8ce', col: '#d3ccbe', ibeam: '#55605b', yellow: '#e7c23e', counter: '#cfc4ae', glassd: '#5d6870',
  bench: '#8d877c', tvm: '#3f4a5a', bulk: '#ece9e2', shaft: '#d9d4ca', truss: '#8a8478',
  trim: '#7a2d22', trim2: '#c9a35a', tileln: '#dedcd2', joint: '#b9b2a4',
  line: '#9d988c', ink: '#1f1f1f', ink2: '#77736b', rail: '#7d786f', signback: '#9d998f',
}
const LAMP = { lamp: '#fffdf5', warm: '#fff4dc', panel: '#fffbea', shop: '#f6ead2', screen: '#16191d' }
const LEVEL_NAME = { sub: '1 2 3 platform', r135: 'Fare control', A: 'Penn lower level', lirr: 'LIRR Concourse', pit: 'NJ Transit mezzanine', plat: 'Platform level', hall: 'NJ Transit ticket hall', upc: 'Upper corridor', up8: '8th Ave Concourse' }
const SHORT_LEVEL = { hall: 'NJT ticket hall', pit: 'NJT mezzanine', up8: '8th Ave Conc.', lirr: 'LIRR Concourse' }
const FAMILY = { sub: 'sub', r135: 'A', A: 'A', lirr: 'A', pit: 'pit', plat: 'plat', hall: 'up', upc: 'up', up8: 'up' }
const SIGN_BLUE = '#1d3a6e' // NJ Transit and Amtrak track signs, as on the plans
const NAVY = '#1a2b57', LIRR_Y = '#ffcc00', EXIT_R = '#c8232c', EXIT_G = '#00843d'
const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif'

// Platforms 1-6 (tracks 1-12), cad frame (INDEX N1). yd: the door and platform centre line. West (B) doors open
// from the pit at x 194.5; 11/12 opens from the Level A link at x 195. Escalators and stairs: njt.truth M3, M6
// (1B, 2B, 4B, 5B, 6B; 5/6 stair only). Which wall each escalator is on follows the A/B letters (INDEX, LIKELY).
const PLAT = [null,
  { yd: 10, half: 3.35, esc: '1B', stair: true },
  { yd: 24, half: 3.05, esc: '2B', stair: true, stairDag: true },
  { yd: 38, half: 3.05, esc: null, stair: true },
  { yd: 52, half: 3.05, esc: '4B', stair: false },
  { yd: 66, half: 3.05, esc: '5B', stair: false },
  { yd: 80, half: 3.05, esc: '6B', stair: true, link: true },
]
const PLAT_Y_MAX = 92
const SLOPE = 0.577 // escalator and stair pitch, 30 degrees
// column lines: the platform centre lines (concourse.json platform_y), where the columns that carry the concourses stand
const COL_Y = [10, 24, 38.5, 52, 66, 79.5, 92.5, 106.5, 120, 132.5, 149.5]
// openings in the ticket hall floor: the oval over the pit, the stair wells, and the ramp ring (built in buildScene)
const NJT_HOLES = [
  { r: [194.4, 25.9, 205.6, 59.1], rail: 'nsew' },
  { r: [190.1, 56.9, 194.3, 61.1], rail: 'e' }, { r: [190.1, 16.9, 194.3, 21.1], rail: 'e' },
  { r: [205.7, 46.4, 209.9, 49.8], rail: 'w' }, { r: [205.7, 14.9, 209.9, 20.1], rail: 'w' },
  { r: [205.7, 61.9, 211.3, 64.1], rail: 'nsw' },
]

export async function createWalk(THREE, stage, opts = {}) {
  const D = opts.data || await fetch(BASE_URL + 'data/walk3d.json').then(r => { if (!r.ok) throw new Error('walk3d.json ' + r.status); return r.json() })
  // LIRR Concourse frontages (shops.truth 1e; positions LIKELY at best, so all marked †) and the LIRR ticket windows
  // (CONFIRMED on the south side, x 140-175), in the cad frame (+4.5 m north of the OSM-way frame)
  if (D.halls && !D.halls.__lirrShops) {
    D.halls.__lirrShops = true
    for (const s of D.halls.spaces) if (s.id === 'lirr') s.c = 8.5 // the rebuilt LIRR Concourse is much taller than the corridors off it†
    D.halls.shops = (D.halls.shops || []).concat([
      { name: 'Chick-fil-A†', rect: [84, 165.6, 96, 169], z: 3.0, face: 270, kind: 'food' },
      { name: "Raising Cane's†", rect: [151, 165.6, 163, 169], z: 3.0, face: 270, kind: 'food' },
      { name: 'Pret A Manger†', rect: [196, 165.6, 205.5, 169], z: 3.0, face: 270, kind: 'food' },
      { name: 'Starbucks†', rect: [206, 165.6, 215, 169], z: 3.0, face: 270, kind: 'food' },
      { name: 'le café coffee†', rect: [81, 151, 88.5, 154.4], z: 3.0, face: 90, kind: 'food' },
      { name: 'Beer Table†', rect: [89, 151, 95, 154.4], z: 3.0, face: 90, kind: 'food' },
      { name: 'LIRR Tickets', rect: [140, 151, 175, 153.2], z: 3.0, face: 90, kind: 'lirr' },
    ])
  }
  const EYE = D.eye || 1.6
  const V3 = (x, y, z) => new THREE.Vector3(x, z, -y)
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches

  // ------------------------------------------------------------ DOM
  const css = document.createElement('style')
  css.textContent = `
.pw-wrap { position: absolute; left: 0; top: 0; width: 100%; height: 100%; z-index: 3; background: ${PAPER}; display: none; outline: none; cursor: grab; touch-action: pan-y; -webkit-user-select: none; user-select: none; }
.pw-wrap.look { touch-action: none; }
.pw-wrap.drag { cursor: grabbing; }
.pw-wrap canvas { display: block; touch-action: inherit; }
.pw-svg { position: absolute; left: 0; top: 0; pointer-events: none; }
.pw-svg text { font-family: ${FONT}; paint-order: stroke; stroke: rgba(255,255,255,.85); stroke-width: 2px; stroke-linejoin: round; }
.pw-map { position: absolute; right: 10px; bottom: 10px; background: rgba(247,245,240,.94); border: 1px solid #000; }
.pw-map svg { display: block; pointer-events: none; }
.pw-map svg text { font-family: ${FONT}; paint-order: stroke; stroke: rgba(255,255,255,.85); stroke-width: 2px; }
.pw-map .tg { position: absolute; right: -1px; top: -1px; width: 26px; height: 26px; padding: 0; font-size: 15px; line-height: 22px; text-align: center; }
.pw-map.shut svg { display: none; }
.pw-map.shut { border: 0; background: none; width: 52px; height: 26px; }
.pw-map.shut .tg { width: 52px; font-size: 12px; }
.pw-ctl { position: absolute; left: 10px; bottom: 10px; display: flex; align-items: stretch; }
.pw-ctl button { padding: 6px 9px; font-size: 12px; margin-right: -1px; }
.pw-ctl button.on { background: #000; color: #fff; }
.pw-ctl .lab { font-size: 11px; align-self: center; margin: 0 5px 0 12px; color: #333; text-transform: uppercase; letter-spacing: .04em; text-shadow: 0 0 3px ${PAPER}, 0 0 3px ${PAPER}; }
.pw-ctl select { font: 12px ${FONT}; background-color: #fff; color: #000; border: 1px solid #000; border-radius: 0; margin: 0; -webkit-appearance: none; appearance: none; padding: 5px 20px 5px 8px; background-image: linear-gradient(45deg, transparent 50%, #000 50%), linear-gradient(135deg, #000 50%, transparent 50%); background-position: calc(100% - 10px) 52%, calc(100% - 6px) 52%; background-size: 4px 4px; background-repeat: no-repeat; }
.pw-badge { position: absolute; left: 12px; bottom: 46px; font-size: 11px; color: #4a4a4a; pointer-events: none; text-shadow: 0 0 3px ${PAPER}, 0 0 3px ${PAPER}, 0 0 3px ${PAPER}; transition: opacity .4s; }
.pw-badge.gone { opacity: 0; }
.pw-pad { position: absolute; left: 10px; bottom: 10px; width: 92px; height: 92px; border: 1px solid #000; background: rgba(247,245,240,.72); touch-action: none; display: none; }
.pw-pad i { position: absolute; left: 50%; top: 50%; width: 30px; height: 30px; margin: -15px 0 0 -15px; background: #000; }
.pw-pad b { position: absolute; left: 0; right: 0; top: 3px; text-align: center; font: 600 10px ${FONT}; color: #333; letter-spacing: .04em; pointer-events: none; }
.pw-coarse.padon .pw-pad { display: block; }
.pw-coarse .pw-ctl .nm { display: none; }
.pw-coarse .pw-ctl { left: 10px; right: auto; top: 10px; bottom: auto; }
.pw-coarse .pw-ctl button { padding: 9px 11px; font-size: 13px; }
.pw-coarse .pw-badge { bottom: 10px; top: auto; left: 10px; right: 10px; max-width: none; background: #fff; color: #222; border: 1px solid #000; padding: 5px 8px; text-shadow: none; font-size: 12px; text-align: center; }
.pw-coarse .pw-map { bottom: auto; top: 10px; }
`
  document.head.appendChild(css)
  const wrap = document.createElement('div'); wrap.className = 'pw-wrap' + (coarse ? ' pw-coarse' : ''); wrap.tabIndex = 0; stage.appendChild(wrap)
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!window.__pxTest, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2))
  renderer.setClearColor(PAPER)
  wrap.appendChild(renderer.domElement)
  {
    // a lost WebGL context gets a note rather than a blank frame; three.js rebuilds its state on restore
    const lost = document.createElement('div'); lost.style.cssText = 'display:none;position:absolute;left:12px;right:12px;top:40%;z-index:9;background:#fff;border:1px solid #000;padding:10px 12px;font:14px/1.4 ' + FONT
    lost.textContent = 'The walk lost its graphics context. It should come back in a moment; if it stays blank, reload the page.'; wrap.appendChild(lost)
    renderer.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); lost.style.display = 'block' })
    renderer.domElement.addEventListener('webglcontextrestored', () => { lost.style.display = 'none'; if (typeof kick === 'function') kick() })
  }
  const NS = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'pw-svg'); wrap.appendChild(svg)
  const badge = document.createElement('div'); badge.className = 'pw-badge'
  badge.textContent = coarse ? 'Swipe sideways to look. Tap the floor to walk there.' : 'Drag to look. W A S D or arrow keys to walk. Click the floor to walk there.'
  wrap.appendChild(badge)
  const nav = document.createElement('div'); nav.className = 'pw-ctl pw-nav'; wrap.appendChild(nav)
  const mapBox = document.createElement('div'); mapBox.className = 'pw-map' + (coarse ? ' shut' : ''); wrap.appendChild(mapBox)
  const mapSvg = document.createElementNS(NS, 'svg'); mapBox.appendChild(mapSvg)
  const mapTg = document.createElement('button'); mapTg.className = 'tg'; mapTg.title = coarse ? 'Show the map' : 'Hide the map'; mapTg.innerHTML = coarse ? 'Map' : '&minus;'; mapBox.appendChild(mapTg)
  mapTg.onclick = ev => { ev.stopPropagation(); const s = mapBox.classList.toggle('shut'); mapTg.innerHTML = s ? 'Map' : '&minus;'; mapTg.title = s ? 'Show the map' : 'Hide the map'; if (shown) render() }
  const pad = document.createElement('div'); pad.className = 'pw-pad'; pad.innerHTML = '<b>WALK</b><i></i>'; wrap.appendChild(pad)
  const knob = pad.querySelector('i')

  // ------------------------------------------------------------ scene
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(PAPER, 38, 170)
  const hemi = new THREE.HemisphereLight('#ffffff', '#e2dacb', 2.5); scene.add(hemi)
  const sun = new THREE.DirectionalLight('#ffffff', 0.55); sun.position.set(0.45, 0.6, 0.3); scene.add(sun)
  const fill = new THREE.DirectionalLight('#fff3e2', 0.35); fill.position.set(-0.6, 0.2, -0.8); scene.add(fill)
  const cam = new THREE.PerspectiveCamera(64, 1, 0.05, 400)
  // a soft light at the walker, so near surfaces read a little brighter than far ones
  const lamp = new THREE.PointLight('#fff6e8', 1.6, 16, 1.2); scene.add(lamp)

  let track = Math.max(1, Math.min(12, opts.track || 3))
  let root = null, pickMeshes = [], WALK = [], BLOCK = [], R = [], cum = [], total = 0, stops = [], LAB = {}, MAP = [], SIGNBOX = []

  // ------------------------------------------------------------ generated, track-dependent data
  function generate(t) {
    const k = Math.ceil(t / 2), G = { rooms: [], floors: [], ceilings: [], walls: [], stairs: [], boxes: [], plates: [], lines: [], labels: [], cols: [], wells: [] }
    const centre = j => PLAT[j].yd + (j === 3 ? 0.5 : 0)
    const trackY = n => { const j = Math.ceil(n / 2), p = PLAT[j]; return n % 2 ? centre(j) - p.half - 1.75 : centre(j) + p.half + 1.75 }
    // the six platforms, trackbeds, edges, yellow bands, rails
    let yPrev = 0
    for (let j = 1; j <= 6; j++) {
      const p = PLAT[j], c = centre(j), y0 = c - p.half, y1 = c + p.half
      G.floors.push({ poly: [[0, yPrev], [236, yPrev], [236, y0], [0, y0]], z: -2.3, color: 'bed' })
      G.floors.push({ poly: [[0, y0], [236, y0], [236, y1], [0, y1]], z: -1.1, color: j % 2 ? 'plat2' : 'plat', lvl: 'plat', ao: true })
      for (const ye of [y0, y1]) {
        G.walls.push([0, ye, 236, ye, -2.3, -1.1, 'edge'])
        const yi = ye === y0 ? y0 + 0.6 : y1 - 0.6
        G.floors.push({ poly: [[0, Math.min(ye, yi)], [236, Math.min(ye, yi)], [236, Math.max(ye, yi)], [0, Math.max(ye, yi)]], z: -1.09, color: 'yellow' })
      }
      yPrev = y1
    }
    G.floors.push({ poly: [[0, yPrev], [236, yPrev], [236, PLAT_Y_MAX], [0, PLAT_Y_MAX]], z: -2.3, color: 'bed' })
    for (let n = 1; n <= 12; n++) { const y = trackY(n); for (const o of [-0.72, 0.72]) G.lines.push({ pts: [[0, y + o, -2.25], [236, y + o, -2.25]], color: 'rail' }) }
    G.walls.push([236, 0, 236, 30, -2.3, 2.6, 'wall'], [0, 0, 236, 0, -2.3, 2.6, 'wall'], [236, 30, 236, PLAT_Y_MAX, -2.3, 2.6, 'wall'])

    // doors, passages, escalators and stairs from the pit; the platform ceiling gets a well for each run
    for (let j = 1; j <= 6; j++) {
      const p = PLAT[j], zt = p.link ? 3.0 : 4.6, xd = p.link ? 195.0 : 194.5, x0 = xd - 2.1, run = (zt + 1.1) / SLOPE, xb = x0 - run, ct = zt + 2.4
      const open = j === k
      G.wells.push([xb + 0.35, p.yd - 1.7, x0, p.yd + 1.7])
      G.rooms.push({ x: [x0, xd], y: [p.yd - 1.7, p.yd + 1.7], z: zt, c: ct, ceil: !!p.link, walls: { w: null, e: null, s: [], n: [] }, color: p.link ? null : 'pit', walk: open, lvl: p.link ? 'A' : 'pit' })
      for (const s of [-1.7, 1.7]) G.walls.push([xb, p.yd + s, x0, p.yd + s, -1.1, ct, 'wall'])
      G.ceilings.push({ slope: [[xb + 0.35, p.yd - 1.7, 2.6], [x0, p.yd - 1.7, ct], [x0, p.yd + 1.7, ct], [xb + 0.35, p.yd + 1.7, 2.6]] })
      const ye = p.esc ? (p.stair ? p.yd - 0.8 : p.yd) : null, ys = p.stair ? (p.esc ? p.yd + 0.75 : p.yd) : null
      if (p.esc) G.stairs.push({ kind: 'escalator', a: [x0, ye, zt], b: [xb, ye, -1.1], w: 1.0, walk: open })
      if (p.stair) G.stairs.push({ kind: 'stair', a: [x0, ys, zt], b: [xb, ys, -1.1], w: p.esc ? 1.5 : 2.6, n: Math.round((zt + 1.1) / 0.18), walk: open })
      // closed doors (a door opens when its train boards); the reader's door is drawn open
      const dz1 = zt + (p.link ? 2.3 : 1.95)
      if (!open) G.boxes.push({ rect: [xd - 0.1, p.yd - 1.5, xd - 0.02, p.yd + 1.5], z0: zt, z1: dz1, color: 'door' })
      // the track sign over the door, NJ Transit blue
      const gl = [p.esc ? 'esc' : null, p.stair ? 'stair' : null].filter(Boolean)
      G.plates.push({ at: [xd + 0.06, p.yd, dz1 + 0.23], face: 0, text: (2 * j - 1) + ' ' + 2 * j, sub: p.esc || '', glyphs: gl, h: 0.44 })
      // the elevator to the ticket hall, in the elevator concourse (P6A position UNVERIFIED, INDEX N4)
      const ex = j === 6 ? 162 : 167
      G.boxes.push({ rect: [ex - 1.1, p.yd - 1.1, ex + 1.1, p.yd + 1.1], z0: -1.1, z1: 2.6, color: 'elev', elev: 0, block: true })
      G.plates.push({ at: [ex + 1.15, p.yd, 2.25], face: 0, text: 'P' + j + 'A', sub: '', glyphs: ['elev'], white: true })
    }
    // east doors: 1A, 2A, 9/10 by the ramp, the 11/12 stair in the link (always drawn closed)
    G.boxes.push({ rect: [205.52, 8.5, 205.6, 11.5], z0: 4.6, z1: 6.55, color: 'door' }, { rect: [205.52, 22.5, 205.6, 25.5], z0: 4.6, z1: 6.55, color: 'door' },
      { rect: [207.5, 64.42, 210.5, 64.5], z0: 4.6, z1: 6.55, color: 'door' }, { rect: [205.4, 78.5, 205.48, 81.5], z0: 3.0, z1: 5.3, color: 'door' })
    G.plates.push({ at: [205.44, 10, 6.78], face: 180, text: '1 2', sub: '1A', glyphs: ['esc'], h: 0.44 }, { at: [205.44, 24, 6.78], face: 180, text: '3 4', sub: '2A', glyphs: ['esc'], h: 0.44 },
      { at: [209, 64.36, 6.78], face: 270, text: '9 10', sub: '', glyphs: ['stair'], h: 0.44 }, { at: [205.42, 80, 5.52], face: 180, text: '11 12', sub: '', glyphs: ['stair'] })

    // the illustrative train on the reader's track: 8 cars, front at the 8th Ave (west) end
    const yt = trackY(t)
    for (let i = 0; i < 8; i++) G.boxes.push({ rect: [-1.6 + 26 * i, yt - 1.5, 23.6 + 26 * i, yt + 1.5], z0: -1.85, z1: 2.1, color: 'njtcar', band: [0.6, 1.2], band2: [0.25, 0.4], train: true })

    // route tail and stops 5-7
    const p = PLAT[k], side = t % 2 ? -1 : 1
    const lane = p.esc ? (p.stair ? p.yd - 0.8 : p.yd) : p.yd
    const yPl = centre(k) + side * 2.0
    const xd = p.link ? 195.0 : 194.5, x0 = xd - 2.1, zt = p.link ? 3.0 : 4.6, xb = x0 - (zt + 1.1) / SLOPE
    const tail = []
    let i5, i6, i7, p6
    if (p.link) {
      i5 = -1 // the junction of the Hilton Passageway and the link, the last shared route point
      p6 = [200.2, 80.6, 3.0]; tail.push(p6); i6 = tail.length - 1
    } else {
      tail.push([200.4, 77.0, 3.0]); i5 = tail.length - 1
      tail.push([200.2, 71.2, 3.0], [200.1, 68.3, 4.6])
      p6 = k === 5 ? [199.7, 67.9, 4.6] : [200.4, p.yd + 3.6, 4.6] // 9/10: a step back from the door, so its sign and escalator 5B fit the frame
      if (k < 5) tail.push([200.3, 64.0, 4.6])
      tail.push(p6); i6 = tail.length - 1
    }
    // the door a little left of centre, so the stair signs on the west wall stay out of the frame's corner
    const head6 = k === 5 ? -146 : k === 4 ? 224 : Math.atan2(p.yd - p6[1], xd - p6[0]) * 180 / Math.PI - (p.link ? 0 : 8) // 9/10: the door left of centre, the exit sign whole on the right
    tail.push([197.2, lane, zt], [x0 - 0.2, lane, zt], [xb, lane, -1.1], [xb - 3.5, lane, -1.1], [xb - 9, yPl, -1.1]); i7 = tail.length - 1
    tail.push([xb - 18.5, yPl, -1.1], [xb - 24.5, yPl, -1.1])

    const tN = `${2 * k - 1} and ${2 * k}`
    const run = p.esc ? (p.stair ? `escalator ${p.esc} and a stair${p.stairDag ? '†' : ''}` : `escalator ${p.esc}`) : 'a stair'
    const doorTxt = {
      1: 'Walk to the far south end of the mezzanine, about 55 meters. Your door is the last on the right, to escalator 1B and a stair. A second door, across the hall, leads to escalator 1A.',
      2: 'Walk south about 40 meters. Your door is on the right, to escalator 2B and a stair†. A second door, across the hall, leads to escalator 2A.',
      3: 'Walk south about 26 meters. Your door is on the right, to a stair. This platform has no escalator.',
      4: 'Walk south about 12 meters. Your door is on the right, to escalator 4B.',
      5: 'Your door is the first on the right, to escalator 5B. A second 9/10 door, on the left beside the ramp, leads to a stair.',
      6: 'Your door is on the right, the west wall of the link, to escalator 6B and a stair. The door across the link leads to a stair to the same platform.',
    }[k] + ' Until your track is posted, wait by the board' + (p.link ? ' in the mezzanine, a few steps up†.' : ' at the north end†.')
    const s5 = p.link
      ? { title: 'Turn left into the link', short: 'Left into the link: doors to 11, 12', text: 'Turn left into the short NJ Transit link. Your doors, to tracks 11 and 12, are on both sides, before the steps.', note: 'The other NJ Transit tracks are up a few steps ahead, in the mezzanine, called the pit. The number of steps is not known†.' }
      : { title: 'Turn left, then up', short: 'Left into the link, up a few steps', text: 'Turn left into the short NJ Transit link and go up a few steps into the mezzanine, called the pit.', note: 'The doors on both sides of the link lead down to tracks 11 and 12. The number of steps is not known†. Look up. The ticket hall is open above the middle of the pit.' }
    const s6 = { title: `Door to tracks ${tN}`, short: `Door to ${tN}, on the right`, text: doorTxt,
      note: 'Each door stays closed until its train boards. The ramp and the stairs up to the ticket hall lead to more boards, the ticket windows and the waiting room. Where the boards hang is not published†.' }
    const left = t % 2 === 1
    const s7 = { title: `Track ${t}`, short: `Down to track ${t}, on your ${left ? 'left' : 'right'}`, text: `Go down to the platform. Track ${t} is on your ${left ? 'left' : 'right'}, and the front of the train is ahead, at the 8th Ave end.`,
      note: `The ${p.esc ? 'escalator' : 'stair'} lands near the east end of the platform. The train is illustrative. Where a short train stops along the platform is not published†. Elevator P${k}A${k === 6 ? '†' : ''}, ahead, goes up to the ticket hall. Columns are drawn at an assumed spacing†.` }
    // phones in portrait see a narrower slice: there the door is centred
    const head6N = k === 5 ? -156 : Math.atan2(p.yd - p6[1], xd - p6[0]) * 180 / Math.PI
    Object.assign(G, { tail, i5, i6, i7, s5, s6, s7, head6, head6N, head7: left ? 186 : 174 })
    G.labels.push({ id: 'l_door', at: [xd + 0.1, p.yd, zt + (p.link ? 2.3 : 1.95) + 0.05], t: `Tracks ${tN}`, s: run },
      { id: 'l_trk', at: [xb - 30, yt, 1.0], t: `Track ${t}`, s: '' },
      { id: 'l_front', at: [24, yt, 1.4], t: 'Front of the train', s: 'toward 8th Ave' })
    return G
  }

  // ------------------------------------------------------------ geometry
  function buildScene(G) {
    const cc = {}
    const col = k => cc[k] || (cc[k] = (() => { const c = new THREE.Color(COL[k] || LAMP[k] || k); return [c.r, c.g, c.b] })())
    const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f]
    const O = { p: [], c: [] }, EM = { p: [], c: [] }, PK = [], segs = {}, SG = []
    const walk = [], block = [], mapPolys = []
    const vtx = (B, p, c) => { B.p.push(p[0], p[2], -p[1]); B.c.push(c[0], c[1], c[2]) }
    function tri(B, a, b, c, ca, cb = ca, cc2 = ca) { vtx(B, a, ca); vtx(B, b, cb); vtx(B, c, cc2) }
    function quad(B, a, b, c, d, ca, cb = ca, cc2 = ca, cd = ca, pick = false) { tri(B, a, b, c, ca, cb, cc2); tri(B, a, c, d, ca, cc2, cd); if (pick) PK.push(a, b, c, a, c, d) }
    const line = (k, a, b) => { (segs[k] = segs[k] || []).push(a[0], a[2], -a[1], b[0], b[2], -b[1]) }
    const P = (x, y, z) => [x, y, z]

    const DRESS = new Set(['wall', 'hwall', 'marble', 'wall8', 'lirrwall', 'hall', 'wains'])
    const DRESS_SHADE = { hwall: 0.86, marble: 0.9, lirrwall: 0.88 }
    const POSTER = new Set(['wall', 'wall8', 'lirrwall'])
    // a vertical wall, with darker feet and a darker top edge (baked occlusion)
    function wall(k, x0, y0, x1, y1, zb, zt, o = {}) {
      if (zt - zb < 0.01 || Math.hypot(x1 - x0, y1 - y0) < 0.01) return
      const c = col(k), lo = o.lo ?? 0.7, hi = o.hi ?? 0.88
      if (o.flat) quad(O, P(x0, y0, zb), P(x1, y1, zb), P(x1, y1, zt), P(x0, y0, zt), c)
      else {
        const z1 = Math.min(zb + 0.6, (zb + zt) / 2), z2 = Math.max(zt - 0.4, z1), L = Math.hypot(x1 - x0, y1 - y0)
        // tall room walls get a wainscot (a darker band to 1.25 m with a rail on top), panel joints every 1.5 m in
        // the band and a pilaster line every 6 m, so a wall seen up close while looking around still has scale.
        // The finish is illustrative.
        const dress = DRESS.has(k) && zt - zb > 2.2 && L > 1.2
        const zd = dress ? Math.min(zb + 1.25, z2) : z1, dk = DRESS_SHADE[k] || 0.9
        const bands = dress ? [[zb, z1, lo * dk, dk], [z1, zd, dk, dk], [zd, z2, 1, 1], [z2, zt, 1, hi]] : [[zb, z1, lo, 1], [z1, z2, 1, 1], [z2, zt, 1, hi]]
        for (const [a, b, fa, fb] of bands) if (b - a > 0.002) quad(O, P(x0, y0, a), P(x1, y1, a), P(x1, y1, b), P(x0, y0, b), mul(c, fa), mul(c, fa), mul(c, fb), mul(c, fb))
        if (dress) {
          line('joint', P(x0, y0, zd), P(x1, y1, zd))
          if (zt - zb > 3.2) line('joint', P(x0, y0, zb + 2.6), P(x1, y1, zb + 2.6))
          const ux = (x1 - x0) / L, uy = (y1 - y0) / L
          for (let t = 1.5; t < L - 0.3; t += 1.5) {
            const px = x0 + ux * t, py = y0 + uy * t, full = Math.abs(t / 6 - Math.round(t / 6)) < 0.01
            line('joint', P(px, py, zb + 0.05), P(px, py, full ? zt - 0.05 : zd))
          }
          // lit poster cases on long plain walls of the station levels (both faces; one is inside the wall), illustrative
          if (POSTER.has(k) && zb > 2.4 && zb < 8 && L > 5) {
            const ang = Math.atan2(uy, ux) * 180 / Math.PI
            for (let t = L / 2 - Math.floor((L / 2 - 1.8) / 8.5) * 8.5; t < L - 1.7; t += 8.5) {
              const px = x0 + ux * t, py = y0 + uy * t
              for (const f of [ang + 90, ang - 90]) { vrect(EM, 'panel', px, py, f, 2.0, zb + 0.95, zb + 2.05, 0.035); vrect(O, '#2f3b52', px, py, f, 2.0, zb + 0.85, zb + 0.95, 0.035); adBlock(px, py, f, 2.0, zb + 0.95, zb + 2.05) }
            }
          }
        }
      }
      if (o.pick !== false) PK.push(P(x0, y0, zb), P(x1, y1, zb), P(x1, y1, zt), P(x0, y0, zb), P(x1, y1, zt), P(x0, y0, zt))
      if (o.outline !== false) { line('line', P(x0, y0, zb), P(x1, y1, zb)); line('line', P(x0, y0, zt), P(x1, y1, zt)); line('line', P(x0, y0, zb), P(x0, y0, zt)); line('line', P(x1, y1, zb), P(x1, y1, zt)) }
    }
    // occlusion strip on a floor (or a ceiling, dz < 0) along a wall foot; (nx, ny) points into the room
    function skirt(k, x0, y0, x1, y1, z, nx, ny, w = 0.75, f = 0.7, dz = 0.008) {
      const c = col(k)
      quad(O, P(x0, y0, z + dz), P(x1, y1, z + dz), P(x1 + nx * w, y1 + ny * w, z + dz), P(x0 + nx * w, y0 + ny * w, z + dz), mul(c, f), mul(c, f), c, c)
    }
    function flatPoly(B, k, poly, holes, z, shade = 1, pick = false) {
      const c = Array.isArray(k) ? k : mul(col(k), shade)
      if ((!holes || !holes.length) && poly.length === 4) { quad(B, P(...poly[0], z), P(...poly[1], z), P(...poly[2], z), P(...poly[3], z), c, c, c, c, pick); return }
      const outer = poly.map(p => new THREE.Vector2(p[0], p[1])), hs = (holes || []).map(h => h.map(p => new THREE.Vector2(p[0], p[1])))
      const tris = THREE.ShapeUtils.triangulateShape(outer, hs), all = outer.concat(...hs)
      for (const f of tris) { const a = all[f[0]], b = all[f[1]], d = all[f[2]]; tri(B, P(a.x, a.y, z), P(b.x, b.y, z), P(d.x, d.y, z), c); if (pick) PK.push(P(a.x, a.y, z), P(b.x, b.y, z), P(d.x, d.y, z)) }
    }
    function box(k, x0, y0, x1, y1, z0, z1, o = {}) {
      const c = col(k), lo = mul(c, o.flat ? 1 : 0.8)
      const q = (a, b, cA, cB) => quad(O, P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1), cA, cA, cB, cB)
      q([x0, y0], [x1, y0], lo, c); q([x1, y0], [x1, y1], lo, c); q([x1, y1], [x0, y1], lo, c); q([x0, y1], [x0, y0], lo, c)
      quad(O, P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), c)
      if (o.bottom) quad(O, P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), mul(c, 0.9))
      if (o.outline !== false) {
        for (const z of [z0, z1]) { line('line', P(x0, y0, z), P(x1, y0, z)); line('line', P(x1, y0, z), P(x1, y1, z)); line('line', P(x1, y1, z), P(x0, y1, z)); line('line', P(x0, y1, z), P(x0, y0, z)) }
        for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) line('line', P(x, y, z0), P(x, y, z1))
      }
      if (o.pick) for (const [a, b] of [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x1, y1], [x0, y1]], [[x0, y1], [x0, y0]]]) PK.push(P(a[0], a[1], z0), P(b[0], b[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z0), P(b[0], b[1], z1), P(a[0], a[1], z1))
      if (o.shadow) shadow(o.shadow, x0, y0, x1, y1, z0, o.sw || 0.45)
      if (o.block) block.push({ x0, y0, x1, y1, z0, z1 })
    }
    // a contact shadow around a footprint
    function shadow(k, x0, y0, x1, y1, z, s = 0.45, f = 0.66) {
      const c = col(k), d = mul(c, f), zz = z + 0.01
      const I = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], Q = [[x0 - s, y0 - s], [x1 + s, y0 - s], [x1 + s, y1 + s], [x0 - s, y1 + s]]
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(O, P(...I[i], zz), P(...Q[i], zz), P(...Q[j], zz), P(...I[j], zz), d, c, c, d) }
    }
    // a lit panel facing down (or up, or sideways with a face angle)
    function lampRect(k, x0, y0, x1, y1, z) { quad(EM, P(x0, y0, z), P(x1, y0, z), P(x1, y1, z), P(x0, y1, z), col(k)) }
    // a vertical lit rectangle on a face (face: the direction it looks, degrees, x east = 0)
    function vrect(B, k, cx, cy, face, w, z0, z1, off = 0.02) {
      const a = face * Math.PI / 180, nx = Math.cos(a), ny = Math.sin(a), rx = -Math.sin(a), ry = Math.cos(a)
      const x = cx + nx * off, y = cy + ny * off, c = Array.isArray(k) ? k : col(k)
      quad(B, P(x - rx * w / 2, y - ry * w / 2, z0), P(x + rx * w / 2, y + ry * w / 2, z0), P(x + rx * w / 2, y + ry * w / 2, z1), P(x - rx * w / 2, y - ry * w / 2, z1), c)
    }
    // a redrawn ad in a poster case: a flat picture block and two lines of "text", so the cases do not read as empty boxes
    const AD = ['#c96f4a', '#4f7a8c', '#d9b44a', '#6d8f5e', '#8c5a7a', '#3f5f8f', '#b8483e']
    let adN = 0
    function adBlock(cx, cy, face, w, z0, z1) {
      const a = face * Math.PI / 180, rx = -Math.sin(a), ry = Math.cos(a), h = z1 - z0, c = AD[adN++ % AD.length]
      const at = d => [cx + rx * d, cy + ry * d]
      let q = at(-w * 0.22); vrect(EM, c, q[0], q[1], face, w * 0.44, z0 + h * 0.1, z1 - h * 0.1, 0.045)
      q = at(w * 0.23); vrect(EM, '#2f2f2f', q[0], q[1], face, w * 0.38, z0 + h * 0.6, z0 + h * 0.7, 0.045)
      q = at(w * 0.19); vrect(EM, '#8a8a8a', q[0], q[1], face, w * 0.3, z0 + h * 0.42, z0 + h * 0.48, 0.045)
      q = at(w * 0.15); vrect(EM, c, q[0], q[1], face, w * 0.22, z0 + h * 0.18, z0 + h * 0.28, 0.045)
    }
    function sign(s) { SG.push(s) }
    function inPolyL(Pl, x, y) { let c = false; for (let i = 0, j = Pl.length - 1; i < Pl.length; j = i++) { const [xi, yi] = Pl[i], [xj, yj] = Pl[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }

    const rooms = D.rooms.concat(G.rooms), floors = D.floors.concat(G.floors), ceilings = D.ceilings.concat(G.ceilings)
    const walls = D.walls.concat(G.walls), stairs = D.stairs.concat(G.stairs), boxes = D.boxes.concat(G.boxes)
    const H = D.halls || { spaces: [], shops: [], gates: [], lirr_stairs: [], services: [], njt7: [] }

    // ---------------------------------------------------------- the halls: spaces, wells, walk regions
    const spaces = H.spaces.map(s => ({ ...s, holes: [] }))
    spaces.push({ id: 'njt7', name: 'NJ Transit 7th Ave Concourse', lvl: 'hall', z: 7.0, c: 10.3, poly: H.njt7, color: 'hall', lights: 'grid', bulk: [1.2, 0.4], holes: [] })
    const spaceById = Object.fromEntries(spaces.map(s => [s.id, s]))
    const bbox = poly => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) } return [x0, y0, x1, y1] }
    const rectPoly = r => [[r[0], r[1]], [r[0], r[3]], [r[2], r[3]], [r[2], r[1]]]
    const rectIn = (s, r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].every(p => inPolyL(s.poly, p[0], p[1]))
    // the ticket hall's openings
    const njt = spaceById.njt7
    for (const h of NJT_HOLES) njt.holes.push({ poly: rectPoly(h.r), rail: h.rail, r: h.r })
    { // the ramp: a quarter ring around (205.5, 64.5), r 11.4 to 14.6, open at its top (y 64.5)
      const ring = [], K = 16, a0 = 0.02
      for (let i = 0; i <= K; i++) { const a = a0 + (Math.PI / 2 - a0) * i / K; ring.push([205.5 + 14.6 * Math.sin(a), 64.5 - 14.6 * Math.cos(a)]) }
      for (let i = K; i >= 0; i--) { const a = a0 + (Math.PI / 2 - a0) * i / K; ring.push([205.5 + 11.4 * Math.sin(a), 64.5 - 11.4 * Math.cos(a)]) }
      njt.holes.push({ poly: ring, ring: true })
    }
    // track entrances in the 8th Ave Concourse: reversible escalators from the concourse to the platforms (vertical.truth)
    const gateWells = []
    for (const g of H.gates || []) {
      const j = { '3/4': 2, '5/6': 3, '7/8': 4, '9/10': 5, '11/12': 6 }[g.tracks]
      const y = j ? PLAT[j].yd : g.y, run = (7.0 + 1.1) / SLOPE, L = run + 2.2
      const host = spaces.find(s => s.lvl === 'up8' && inPolyL(s.poly, g.x, y))
      if (!host) continue
      let dir = 0, r = null
      for (const d of g.side === 'W' ? [1, -1] : [-1, 1]) { const rr = d > 0 ? [g.x, y - 0.95, g.x + L, y + 0.95] : [g.x - L, y - 0.95, g.x, y + 0.95]; if (rectIn(host, rr)) { dir = d; r = rr; break } }
      if (!r) continue
      host.holes.push({ poly: rectPoly(r), rail: dir > 0 ? 'nse' : 'nsw', r })
      gateWells.push({ ...g, j, y, dir, r, x: g.x })
    }
    // LIRR track stairs in the LIRR Concourse: wells down to tracks 13 to 21 (not modelled below)
    const lirrWells = []
    for (const s of H.lirr_stairs || []) {
      const host = spaces.find(q => q.lvl === 'lirr' && inPolyL(q.poly, s.x + 0.5, s.y))
      if (!host) continue
      const L = (3.0 + 1.1) / SLOPE + 1.0
      let r = null, dir = 0
      for (const d of s.x < 230 ? [1, -1] : [-1, 1]) { const rr = d > 0 ? [s.x + 0.6, s.y - 1.3, s.x + 0.6 + L, s.y + 1.3] : [s.x - 0.6 - L, s.y - 1.3, s.x - 0.6, s.y + 1.3]; if (rectIn(host, rr)) { r = rr; dir = d; break } }
      if (!r) continue
      host.holes.push({ poly: rectPoly(r), rail: dir > 0 ? 'nse' : 'nsw', r })
      lirrWells.push({ ...s, r, dir })
    }
    // the Exit Concourse floor and ceiling are cut where the 8th Ave escalators pass through it
    const exitS = spaceById.exit
    if (exitS) for (const g of gateWells) {
      const b = bbox(exitS.poly), r = [Math.max(g.r[0], b[0] + 0.05), g.r[1], Math.min(g.r[2], b[2] - 0.05), g.r[3]]
      if (r[2] - r[0] > 0.5 && rectIn(exitS, r)) exitS.holes.push({ poly: rectPoly(r), rail: '', r, shaft: true })
    }

    // walk regions (floors), registered before any walls so that walls can find the openings between spaces
    const inHole = (holes, x, y) => holes.some(h => inPolyL(h.poly, x, y))
    for (const r of rooms) if (r.walk !== false) walk.push({ k: 'rect', x0: r.x[0], x1: r.x[1], y0: r.y[0], y1: r.y[1], z: r.z, c: r.c, lvl: r.lvl })
    for (const f of floors) if (f.color !== 'bed' && f.color !== 'yellow') walk.push({ k: 'poly', poly: f.poly, z: f.z, c: f.z + 3.7, lvl: f.lvl || (f.color === 'pit' ? 'pit' : null) })
    for (const s of spaces) walk.push({ k: 'space', s, poly: s.poly, holes: s.holes, z: s.z, c: s.c, lvl: s.lvl })
    const regionAt = (x, y, z, tol = 0.6) => {
      for (const w of WALK_TMP()) {
        if (Math.abs(w.z - z) > tol) continue
        if (w.k === 'rect' ? (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1) : w.k === 'poly' ? inPolyL(w.poly, x, y) : w.k === 'space' ? (inPolyL(w.poly, x, y) && !inHole(w.holes, x, y)) : false) return w
      }
      return null
    }
    const WALK_TMP = () => walk

    // ---------------------------------------------------------- legacy rooms: floor, ceiling, walls with openings
    for (const r of rooms) {
      const [x0, x1] = r.x, [y0, y1] = r.y, z = r.z, c = r.c, fk = r.color || 'floor'
      flatPoly(O, fk, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], null, z, 1, true)
      line('line', P(x0, y0, z), P(x1, y0, z)); line('line', P(x1, y1, z), P(x0, y1, z))
      if (r.ceil !== false) flatPoly(O, 'ceil', [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], null, c, 0.96, true)
      if (r.walk !== false) mapPolys.push({ lvl: r.lvl || 'A', poly: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] })
      const wk = r.id === 'pit' ? 'marble' : r.lvl === 'r135' || r.id === 'vest' ? 'tile' : r.id === 'hilton' ? 'hwall' : 'wall'
      const side = (s, spec) => {
        if (spec == null) return
        const along = s === 'w' || s === 'e' ? [y0, y1] : [x0, x1]
        const at = s === 'w' ? x0 : s === 'e' ? x1 : s === 's' ? y0 : y1
        const n = { w: [1, 0], e: [-1, 0], s: [0, 1], n: [0, -1] }[s]
        const seg = (a, b, zb, zt, sk) => {
          if (wk === 'hwall' && sk) {
            const o = 0.012, X0 = s === 'w' || s === 'e' ? [at + n[0] * o, a] : [a, at + n[1] * o], X1 = s === 'w' || s === 'e' ? [at + n[0] * o, b] : [b, at + n[1] * o]
            quad(O, P(...X0, z), P(...X1, z), P(...X1, z + 1.1), P(...X0, z + 1.1), mul(col('wains'), 0.9), mul(col('wains'), 0.9), col('wains'), col('wains'))
            line('ink2', P(...X0, z + 1.1), P(...X1, z + 1.1))
          }
          if (wk === 'tile' && sk) {
            const o = 0.012, X0 = s === 'w' || s === 'e' ? [at + n[0] * o, a] : [a, at + n[1] * o], X1 = s === 'w' || s === 'e' ? [at + n[0] * o, b] : [b, at + n[1] * o]
            quad(O, P(...X0, z + 1.42), P(...X1, z + 1.42), P(...X1, z + 1.58), P(...X0, z + 1.58), col('trim'))
            quad(O, P(...X0, z + 1.58), P(...X1, z + 1.58), P(...X1, z + 1.64), P(...X0, z + 1.64), col('trim2'))
            for (let zz = z + 0.3; zz < c - 0.1; zz += 0.3) if (zz < z + 1.38 || zz > z + 1.7) line('tileln', P(...X0, zz), P(...X1, zz))
          }
          if (s === 'w' || s === 'e') { wall(wk, at, a, at, b, zb, zt, { lo: zb > z + 0.1 ? 1 : 0.7 }); if (sk) { skirt(fk, at, a, at, b, z, n[0], n[1]); if (r.ceil !== false) skirt('ceil', at, a, at, b, c, n[0], n[1], 0.6, 0.86, -0.008) } }
          else { wall(wk, a, at, b, at, zb, zt, { lo: zb > z + 0.1 ? 1 : 0.7 }); if (sk) { skirt(fk, a, at, b, at, z, n[0], n[1]); if (r.ceil !== false) skirt('ceil', a, at, b, at, c, n[0], n[1], 0.6, 0.86, -0.008) } }
        }
        const ops = spec.slice().sort((p, q) => p[0] - q[0])
        let cur = along[0]
        for (const [a, b, top] of ops) {
          if (a > cur) seg(cur, a, z, c, true)
          if (top != null) seg(a, b, z + top, c, false)
          cur = Math.max(cur, b)
        }
        if (cur < along[1]) seg(cur, along[1], z, c, true)
      }
      for (const s of ['w', 'e', 's', 'n']) side(s, r.walls[s])
    }
    for (const f of floors) {
      const solid = f.color !== 'bed' && f.color !== 'yellow'
      flatPoly(O, f.color || 'floor', f.poly, null, f.z, 1, solid)
      if (solid && f.lvl) mapPolys.push({ lvl: f.lvl, poly: f.poly })
    }
    // platform floors: occlusion along the platform edges is replaced by the yellow band; the floor of the lobe is pit
    mapPolys.push({ lvl: 'pit', poly: D.floors[2] ? D.floors[2].poly : [] })
    for (const c of ceilings) {
      if (c.slope) { const q = c.slope; quad(O, P(...q[0]), P(...q[1]), P(...q[2]), P(...q[3]), mul(col('ceil'), 0.92)) }
      else flatPoly(O, c.color || 'ceil', c.poly, null, c.z, 0.96, true)
    }
    // the platform ceiling at 2.6, with wells for every escalator and stair that comes down to it
    {
      const holes = G.wells.map(w => rectPoly(w)).concat(gateWells.filter(g => g.r[0] < 236).map(g => rectPoly([Math.max(0.2, g.dir > 0 ? g.r[0] + 7.2 : g.r[0]), g.r[1], Math.min(235.8, g.dir > 0 ? g.r[2] : g.r[2] - 7.2), g.r[3]])))
      flatPoly(O, 'ceil', [[0, 0], [236, 0], [236, PLAT_Y_MAX], [0, PLAT_Y_MAX]], holes, 2.6, 0.93, true)
      // light strips over each platform, broken at the wells
      for (let j = 1; j <= 6; j++) {
        const y = PLAT[j].yd + (j === 3 ? 0.5 : 0)
        for (let x = 3; x < 234; x += 6) {
          if (G.wells.concat(gateWells.map(g => g.r)).some(w => x + 2.4 > w[0] - 0.3 && x < w[2] + 0.3 && y + 0.5 > w[1] && y - 0.5 < w[3])) continue
          for (const o of [-1.6, 1.6]) lampRect('lamp', x, y + o - 0.12, x + 2.4, y + o + 0.12, 2.585)
        }
      }
    }
    for (const w of walls) {
      const k = w[6] === 'far' ? 'wall' : w[6]
      wall(k, w[0], w[1], w[2], w[3], w[4], w[5], { lo: k === 'edge' ? 1 : 0.72 })
    }

    // ---------------------------------------------------------- the halls
    for (const s of spaces) {
      const z = s.z, c = s.c, fk = s.color || 'floor', wk = s.lvl === 'lirr' ? 'lirrwall' : s.lvl === 'hall' ? 'marble' : s.lvl === 'up8' || s.lvl === 'upc' ? 'wall8' : 'wall'
      flatPoly(O, fk, s.poly, s.holes.map(h => h.poly), z, 1, true)
      mapPolys.push({ lvl: s.lvl, poly: s.poly, holes: s.holes.map(h => h.poly) })
      // the ceiling: one plane, with a raised coffer where one is given, open over the pit
      const cHoles = s.id === 'njt7' ? [rectPoly([194.4, 25.9, 205.6, 59.1])] : s.coffer ? [rectPoly(s.coffer[0])] : []
      flatPoly(O, 'ceil', s.poly, cHoles, c, 0.97, true)
      if (s.coffer) {
        const [r, cz] = s.coffer
        flatPoly(O, 'vault', rectPoly(r), null, cz, 1, true)
        for (const [a, b] of [[[r[0], r[1]], [r[2], r[1]]], [[r[2], r[1]], [r[2], r[3]]], [[r[2], r[3]], [r[0], r[3]]], [[r[0], r[3]], [r[0], r[1]]]]) wall('ceil', a[0], a[1], b[0], b[1], c, cz, { flat: true })
        for (let x = r[0] + 3; x < r[2] - 1; x += 6) lampRect('lamp', x - 0.15, r[1] + 1.5, x + 0.15, r[3] - 1.5, cz - 0.02)
      }
      // walls along every edge that is not open onto another space at the same level, with soffits where a
      // neighbouring ceiling is lower; bulkheads (a lowered ceiling strip) along the walls
      const Pl = s.poly
      for (let i = 0; i < Pl.length; i++) {
        const a = Pl[i], b = Pl[(i + 1) % Pl.length], L = Math.hypot(b[0] - a[0], b[1] - a[1])
        if (L < 0.05) continue
        const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L
        // the inward normal: test one side
        let nx = -uy, ny = ux
        const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
        if (!inPolyL(Pl, mx + nx * 0.2, my + ny * 0.2)) { nx = -nx; ny = -ny }
        const N = Math.max(1, Math.round(L / 0.5)), runs = []
        for (let k = 0; k < N; k++) {
          const t = (k + 0.5) / N, px = a[0] + ux * L * t - nx * 0.3, py = a[1] + uy * L * t - ny * 0.3
          const nb = regionAt(px, py, z)
          const st = nb ? (nb.c < c - 0.05 ? 'soffit:' + nb.c : 'open') : 'wall'
          if (runs.length && runs[runs.length - 1].st === st) runs[runs.length - 1].t1 = (k + 1) / N
          else runs.push({ st, t0: k / N, t1: (k + 1) / N })
        }
        for (const r of runs) {
          const x0 = a[0] + ux * L * r.t0, y0 = a[1] + uy * L * r.t0, x1 = a[0] + ux * L * r.t1, y1 = a[1] + uy * L * r.t1
          if (r.st === 'wall') {
            wall(wk, x0, y0, x1, y1, z, c)
            const bandK = s.lvl === 'lirr' ? LIRR_Y : s.lvl === 'hall' ? NAVY : s.lvl === 'up8' || s.lvl === 'upc' ? '#2b4a7a' : null
            if (bandK) { const o = 0.012; quad(O, P(x0 + nx * o, y0 + ny * o, z + 2.55), P(x1 + nx * o, y1 + ny * o, z + 2.55), P(x1 + nx * o, y1 + ny * o, z + 2.75), P(x0 + nx * o, y0 + ny * o, z + 2.75), col(bandK)) }
            skirt(fk, x0, y0, x1, y1, z, nx, ny)
            if (s.bulk) {
              const [bw, bd] = s.bulk
              quad(O, P(x0, y0, c - bd), P(x1, y1, c - bd), P(x1 + nx * bw, y1 + ny * bw, c - bd), P(x0 + nx * bw, y0 + ny * bw, c - bd), mul(col('bulk'), 0.9))
              wall('bulk', x0 + nx * bw, y0 + ny * bw, x1 + nx * bw, y1 + ny * bw, c - bd, c, { flat: true, pick: false })
              skirt('bulk', x0, y0, x1, y1, c - bd, nx, ny, 0.5, 0.85, -0.008)
              for (let tt = 1.2; tt < Math.hypot(x1 - x0, y1 - y0) - 0.6; tt += 2.4) { const lx = x0 + ux * tt + nx * bw / 2, ly = y0 + uy * tt + ny * bw / 2; lampRect('warm', lx - 0.14, ly - 0.14, lx + 0.14, ly + 0.14, c - bd - 0.01) }
            } else skirt('ceil', x0, y0, x1, y1, c, nx, ny, 0.6, 0.86, -0.008)
          } else if (r.st.startsWith('soffit')) wall('ceil', x0, y0, x1, y1, +r.st.slice(7), c, { flat: true })
        }
      }
      // light fittings
      const [bx0, by0, bx1, by1] = bbox(s.poly), inner = (x, y, m = 1.4) => inPolyL(s.poly, x, y) && [[m, 0], [-m, 0], [0, m], [0, -m]].every(([dx, dy]) => inPolyL(s.poly, x + dx, y + dy)) && !inHole(s.holes, x, y) && !(s.coffer && x > s.coffer[0][0] - 1 && x < s.coffer[0][2] + 1 && y > s.coffer[0][1] - 1 && y < s.coffer[0][3] + 1) && !(s.id === 'njt7' && x > 193 && x < 207 && y > 24.5 && y < 60.5)
      const lz = c - 0.012, bw = s.bulk ? s.bulk[0] + 0.8 : 1.4
      if (s.lights === 'grid') { for (let x = bx0 + 3; x < bx1 - 1; x += 4.6) for (let y = by0 + 3; y < by1 - 1; y += 4.6) if (inner(x, y, bw)) lampRect('lamp', x - 0.6, y - 0.6, x + 0.6, y + 0.6, lz) }
      else if (s.lights === 'panel') { for (let x = bx0 + 3.5; x < bx1 - 1; x += 7) for (let y = by0 + 3.5; y < by1 - 1; y += 7) if (inner(x, y, bw + 0.6)) lampRect('panel', x - 1.3, y - 1.3, x + 1.3, y + 1.3, lz) }
      else {
        const along = bx1 - bx0 >= by1 - by0, W = along ? by1 - by0 : bx1 - bx0, rows = W > 7 ? [-W / 4, W / 4] : [0], mid = along ? (by0 + by1) / 2 : (bx0 + bx1) / 2
        for (let u = (along ? bx0 : by0) + 1.5; u < (along ? bx1 : by1) - 1.5; u += 3.6) for (const o of rows) {
          const x = along ? u : mid + o, y = along ? mid + o : u
          if (!inner(x, y, 0.8)) continue
          if (along) lampRect('lamp', x - 1.2, y - 0.13, x + 1.2, y + 0.13, lz); else lampRect('lamp', x - 0.13, y - 1.2, x + 0.13, y + 1.2, lz)
        }
      }
      // railings round the openings in the floor
      for (const h of s.holes) {
        if (h.ring) {
          const Rg = h.poly, K = Rg.length / 2
          for (let i = 0; i < K - 1; i++) for (const off of [0, K]) {
            const a = Rg[off + i], b = Rg[off + i + 1]
            wall('parapet', a[0], a[1], b[0], b[1], z, z + 1.05, { flat: true, outline: false, pick: false })
            line('ink', P(a[0], a[1], z + 1.07), P(b[0], b[1], z + 1.07))
          }
          continue
        }
        if (!h.r || !h.rail) continue
        const [x0, y0, x1, y1] = h.r, E = { s: [[x0, y0], [x1, y0]], n: [[x1, y1], [x0, y1]], w: [[x0, y1], [x0, y0]], e: [[x1, y0], [x1, y1]] }
        for (const k of h.rail) {
          const [a, b] = E[k]
          wall('parapet', a[0], a[1], b[0], b[1], z, z + 1.05, { flat: true, outline: false, pick: false })
          line('ink', P(a[0], a[1], z + 1.07), P(b[0], b[1], z + 1.07)); line('line', P(a[0], a[1], z), P(b[0], b[1], z))
        }
      }
      // columns on the column lines, at an assumed 9.1 m spacing†, clear of openings, shops and edges
      if (s.id !== 'njt31' && s.id !== 'hilton_s1' && s.id !== 'p6a_nook') {
        for (const y of COL_Y) {
          if (y < by0 + 1 || y > by1 - 1) continue
          for (let x = Math.ceil((bx0 + 2) / 9.1) * 9.1 + 1.3; x < bx1 - 1.5; x += 9.1) {
            if (!inner(x, y, 1.2)) continue
            if (s.holes.some(h => h.r && x > h.r[0] - 1.4 && x < h.r[2] + 1.4 && y > h.r[1] - 1.4 && y < h.r[3] + 1.4)) continue
            if ((H.shops || []).some(q => Math.abs(q.z - z) < 0.5 && x > q.rect[0] - 1.5 && x < q.rect[2] + 1.5 && y > q.rect[1] - 1.5 && y < q.rect[3] + 1.5)) continue
            box('col', x - 0.35, y - 0.35, x + 0.35, y + 0.35, z, c - (s.bulk ? 0 : 0), { shadow: fk, pick: true })
          }
        }
      }
    }
    // the ticket hall: the vault over the pit (a Nov 2023 photo shows a lit, trussed vault), the elevator concourse,
    // the ticket windows on the S-curve east wall, the 31st St stair and escalators
    {
      const x0 = 194.4, x1 = 205.6, y0 = 25.9, y1 = 59.1, zc = 10.3, rise = 1.7, K = 10
      const zAt = i => zc + rise * Math.sin(Math.PI * i / K), xAt = i => x0 + (x1 - x0) * i / K
      for (let i = 0; i < K; i++) {
        const f = 0.9 + 0.1 * Math.sin(Math.PI * (i + 0.5) / K)
        quad(O, P(xAt(i), y0, zAt(i)), P(xAt(i + 1), y0, zAt(i + 1)), P(xAt(i + 1), y1, zAt(i + 1)), P(xAt(i), y1, zAt(i)), mul(col('vault'), f))
        for (const y of [y0, y1]) tri(O, P(xAt(i), y, zc), P(xAt(i + 1), y, zc), P(xAt(i + 1), y, zAt(i + 1)), mul(col('vault'), 0.92), mul(col('vault'), 0.92), mul(col('vault'), 0.92)), tri(O, P(xAt(i), y, zc), P(xAt(i + 1), y, zAt(i + 1)), P(xAt(i), y, zAt(i)), mul(col('vault'), 0.92))
      }
      for (let y = y0 + 1.6; y < y1; y += 3.2) {
        for (let i = 0; i < K; i++) line('truss', P(xAt(i), y, zAt(i) - 0.05), P(xAt(i + 1), y, zAt(i + 1) - 0.05))
        for (let i = 1; i < K; i++) line('truss', P(xAt(i), y, zAt(i) - 0.05), P(xAt(i), y, zc - 0.25 + 0.15 * Math.sin(Math.PI * i / K)))
        line('truss', P(x0, y, zc - 0.2), P(x1, y, zc - 0.2))
      }
      for (const xx of [x0 + 2.2, x1 - 2.2]) lampRect('lamp', xx - 0.2, y0 + 1, xx + 0.2, y1 - 1, zc + rise * Math.sin(Math.PI * (xx - x0) / (x1 - x0)) - 0.03)
      lampRect('panel', 198.6, y0 + 1, 201.4, y1 - 1, zc + rise - 0.03)
      // the elevator concourse: P1A-P5A doors on the west wall (x 168.5)
      for (let j = 1; j <= 5; j++) {
        const y = PLAT[j].yd
        box('elev', 167.2, y - 1.2, 168.6, y + 1.2, 7.0, 9.4, { outline: true })
        vrect(O, 'elevdoor', 168.6, y, 0, 1.6, 7.0, 9.2, 0.02)
        line('ink', P(168.64, y, 7.0), P(168.64, y, 9.2))
        { const pl = { text: 'P' + j + 'A', sub: (2 * j - 1) + ' ' + 2 * j, glyphs: ['elev'], white: true }; sign({ at: [168.64, y, 9.65], face: 0, w: plateW(pl) * 0.42, h: 0.42, draw: plateDraw(pl) }) }
      }
      // ticket windows along the S-curve (njt.truth; windows face west)
      const T = H.tickets || []
      let acc = 0
      for (let i = 0; i < T.length - 1; i++) {
        const a = T[i], b = T[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L
        let nx = -uy, ny = ux; if (nx > 0) { nx = -nx; ny = -ny }
        const off = 0.12
        // counter, glass and the band above
        const A = [a[0] + nx * off, a[1] + ny * off], B = [b[0] + nx * off, b[1] + ny * off]
        quad(O, P(A[0], A[1], 7.0), P(B[0], B[1], 7.0), P(B[0], B[1], 8.05), P(A[0], A[1], 8.05), mul(col('counter'), 0.85), mul(col('counter'), 0.85), col('counter'), col('counter'))
        quad(O, P(A[0] + nx * 0.35, A[1] + ny * 0.35, 8.05), P(B[0] + nx * 0.35, B[1] + ny * 0.35, 8.05), P(B[0], B[1], 8.05), P(A[0], A[1], 8.05), col('counter'))
        quad(EM, P(A[0], A[1], 8.06), P(B[0], B[1], 8.06), P(B[0], B[1], 9.3), P(A[0], A[1], 9.3), col('shop'))
        for (let t2 = (1.8 - acc % 1.8); t2 < L; t2 += 1.8) line('ink', P(A[0] + ux * t2 - nx * 0.01, A[1] + uy * t2 - ny * 0.01, 8.06), P(A[0] + ux * t2 - nx * 0.01, A[1] + uy * t2 - ny * 0.01, 9.3))
        line('ink', P(A[0], A[1], 9.3), P(B[0], B[1], 9.3)); line('ink', P(A[0], A[1], 8.06), P(B[0], B[1], 8.06))
        acc += L
        const face = Math.atan2(ny, nx) * 180 / Math.PI
        if (L > 5) sign({ at: [(A[0] + B[0]) / 2 + nx * 0.02, (A[1] + B[1]) / 2 + ny * 0.02, 9.62], face, w: Math.min(L - 0.6, 7), h: 0.5, kind: 'njtband', text: i === 0 ? 'Tickets' : 'NJ TRANSIT  Tickets' })
      }
      // ticket machines and benches (services, 2022 positions)
      for (const sv of H.services || []) {
        if (sv.type === 'tvm' && sv.z > 5) { box('tvm', sv.x - 0.4, sv.y - 0.9, sv.x + 0.4, sv.y + 0.9, sv.z, sv.z + 1.85, { shadow: 'hall8' }); vrect(EM, 'screen', sv.x + 0.4, sv.y, 0, 0.9, sv.z + 1.1, sv.z + 1.6, 0.01); vrect(EM, 'screen', sv.x - 0.4, sv.y, 180, 0.9, sv.z + 1.1, sv.z + 1.6, 0.01) }
        if (sv.type === 'tvm' && sv.z < 5) { box('tvm', sv.x - 0.9, sv.y - 0.4, sv.x + 0.9, sv.y + 0.4, sv.z, sv.z + 1.85, { shadow: 'lirr' }); vrect(EM, 'screen', sv.x, sv.y - 0.4, 270, 0.9, sv.z + 1.1, sv.z + 1.6, 0.01) }
        if (sv.type === 'seating') for (let i = -1; i <= 1; i++) box('bench', sv.x - 2.2, sv.y + i * 1.8 - 0.3, sv.x + 2.2, sv.y + i * 1.8 + 0.3, sv.z, sv.z + 0.45, { shadow: sv.z > 5 ? 'hall' : 'lirr', sw: 0.25 })
        if (sv.type === 'wc' || sv.type === 'cs' || (sv.type === 'info' && sv.label)) {
          const text = sv.type === 'wc' ? 'Restrooms' + (sv.dag ? '†' : '') : (sv.label || 'Information') + (sv.dag && !/†/.test(sv.label || '') ? '†' : '')
          sign({ at: [sv.x, sv.y, sv.z + 2.75], face: 90, w: 0.32 * text.length * 0.5 + 0.6, h: 0.36, kind: 'njt', text, both: true, hang: sv.z + (sv.z > 5 ? 3.3 : 3.0) })
        }
      }
      // the 31st St entrance: escalators 7A/7B and the stair up to the street (closed for repairs, 2026†)
      stairs.push({ kind: 'escalator', a: [244.5, 20.6, 7.0], b: [251, 20.6, 10.75], w: 1.0, walk: false, closedTop: true }, { kind: 'escalator', a: [244.5, 18.6, 7.0], b: [251, 18.6, 10.75], w: 1.0, walk: false, closedTop: true })
      stairs.push({ kind: 'stair', a: [244.5, 15.3, 7.0], b: [251, 15.3, 10.75], w: 2.4, n: 21, walk: false, closedTop: true })
      wall('wall', 244.5, 14.0, 251, 14.0, 7.0, 13.0); wall('wall', 251, 13, 251, 24, 10.75, 13.0)
      quad(O, P(244.5, 13.9, 10.0), P(251, 13.9, 13.3), P(251, 22.9, 13.3), P(244.5, 22.9, 10.0), mul(col('ceil'), 0.92))
      lampRect('lamp', 247, 16, 249, 22, 11.4)
    }

    // ---------------------------------------------------------- 8th Ave Concourse gates and LIRR track stairs
    for (const g of gateWells) {
      const [x0, y0, x1, y1] = g.r, y = g.y, top = g.dir > 0 ? x0 + 1.2 : x1 - 1.2, run = (7.0 + 1.1) / SLOPE, bot = top + g.dir * run
      const walkable = !!g.j
      stairs.push({ kind: 'escalator', a: [top, y, 7.0], b: [bot, y, -1.1], w: 1.0, walk: walkable })
      // the shaft through the Exit Concourse level: side walls, the head wall, a closed end over the platform
      for (const yy of [y0, y1]) wall('shaft', x0, yy, x1, yy, -1.1, 7.0, { outline: true })
      const hx = g.dir > 0 ? x0 : x1
      wall('shaft', hx, y0, hx, y1, -1.1, 7.0)
      const ex = g.dir > 0 ? x1 : x0
      wall('shaft', ex, y0, ex, y1, 2.6, 7.0)
      // a sloped soffit over the escalator, from the platform ceiling up to the concourse floor
      const sA = top + g.dir * ((7.0 - 4.6) / SLOPE), sB = bot - g.dir * ((2.6 + 1.1 - 2.4) / SLOPE + 1.0)
      quad(O, P(sA, y0, 7.0), P(sB, y0, 2.6), P(sB, y1, 2.6), P(sA, y1, 7.0), mul(col('ceil'), 0.88))
      if (!walkable) quad(O, P(x0, y0, -1.1), P(x1, y0, -1.1), P(x1, y1, -1.1), P(x0, y1, -1.1), col('dark'))
      // the track sign over the head of the escalator (navy, "West"/"East", in the style of a 2008 photo†)
      const face = g.dir > 0 ? 180 : 0
      { const pl = { text: g.tracks.replace('/', ' '), sub: g.side === 'W' ? 'West' : 'East', glyphs: ['esc'] }; sign({ at: [top - g.dir * 0.4, y, 10.0], face, w: plateW(pl) * 0.5, h: 0.5, draw: plateDraw(pl), both: true, hang: 10.8 }) }
    }
    for (const s of lirrWells) {
      const [x0, y0, x1, y1] = s.r, y = s.y, top = s.dir > 0 ? x0 + 0.6 : x1 - 0.6, bot = s.dir > 0 ? x1 : x0
      stairs.push({ kind: 'stair', a: [top, y, 3.0], b: [bot, y, -1.1], w: 2.2, n: 23, walk: false })
      for (const yy of [y0, y1]) wall('shaft', x0, yy, x1, yy, -1.6, 3.0, { outline: true })
      wall('shaft', bot, y0, bot, y1, -1.6, 3.0)
      quad(O, P(x0, y0, -1.15), P(x1, y0, -1.15), P(x1, y1, -1.15), P(x0, y1, -1.15), col('dark'))
      // yellow LIRR track signs (SOM: "bright yellows identify the tracks"; hex approximate)
      sign({ at: [top - (s.dir > 0 ? 0.5 : -0.5), y, 5.62], face: s.dir > 0 ? 180 : 0, w: 2.2, h: 0.55, kind: 'lirrtrk', text: s.tracks.replace('/', ' '), both: true, hang: 6.0 })
    }

    // ---------------------------------------------------------- stairs, ramps, escalators
    for (const s of stairs) {
      if (s.kind === 'arcramp') {
        const [cx, cy] = s.c, K = 24
        const Pa = (r, k) => [cx + r * Math.sin(Math.PI / 2 * k / K), cy - r * Math.cos(Math.PI / 2 * k / K)]
        for (let k = 0; k < K; k++) {
          const za = s.z0 + (s.z1 - s.z0) * k / K, zb = s.z0 + (s.z1 - s.z0) * (k + 1) / K
          const a0 = Pa(s.r0, k), a1 = Pa(s.r1, k), b0 = Pa(s.r0, k + 1), b1 = Pa(s.r1, k + 1)
          const sh = k % 2 ? 1 : 0.95 // alternate bands, so the slope reads
          quad(O, P(a0[0], a0[1], za), P(a1[0], a1[1], za), P(b1[0], b1[1], zb), P(b0[0], b0[1], zb), mul(col('ramp'), sh), mul(col('ramp'), sh), mul(col('ramp'), sh), mul(col('ramp'), sh), true)
          wall('marble', a0[0], a0[1], b0[0], b0[1], s.z0, (za + zb) / 2 + 1.0, { outline: false, lo: 0.85 })
          wall('marble', a1[0], a1[1], b1[0], b1[1], (za + zb) / 2 - 0.3, s.z1 + 1.05, { outline: false, lo: 0.85 })
          line('ink', P(a0[0], a0[1], za + 0.9), P(b0[0], b0[1], zb + 0.9)); line('ink', P(a1[0], a1[1], za + 0.9), P(b1[0], b1[1], zb + 0.9))
          line('line', P(a0[0], a0[1], za), P(a1[0], a1[1], za))
          line('line', P(a1[0], a1[1], za), P(b1[0], b1[1], zb)); line('line', P(a0[0], a0[1], za), P(b0[0], b0[1], zb))
        }
        walk.push({ k: 'arc', c: s.c, r0: s.r0, r1: s.r1, z0: s.z0, z1: s.z1, lvl: 'pit' })
        continue
      }
      const [ax, ay, az] = s.a, [bx, by, bz] = s.b
      const len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len, nx = -uy, ny = ux, hw = s.w / 2
      const at = (t, off, z) => P(ax + ux * len * t + nx * off, ay + uy * len * t + ny * off, z)
      const lo = Math.min(az, bz)
      if (s.walk !== false) walk.push({ k: 'slope', a: s.a, b: s.b, hw, len, ux, uy, z: Math.max(az, bz), lvl: null })
      PK.push(at(0, -hw, az), at(1, -hw, bz), at(1, hw, bz), at(0, -hw, az), at(1, hw, bz), at(0, hw, az))
      if (s.kind === 'stair') {
        const n = s.n || Math.max(2, Math.round(Math.abs(bz - az) / 0.18))
        for (let i = 0; i < n; i++) {
          const t0 = i / n, t1 = (i + 1) / n, top = az + (bz - az) * (i + 1) / n, zr = az + (bz - az) * i / n
          quad(O, at(t0, -hw, top), at(t1, -hw, top), at(t1, hw, top), at(t0, hw, top), col('tread'))
          quad(O, at(t0, -hw, Math.min(zr, top)), at(t0, hw, Math.min(zr, top)), at(t0, hw, Math.max(zr, top)), at(t0, -hw, Math.max(zr, top)), mul(col('riser'), 0.92))
          line('line', at(t0, -hw, Math.max(zr, top)), at(t0, hw, Math.max(zr, top)))
          for (const o of [-hw, hw]) quad(O, at(t0, o, lo - 0.25), at(t1, o, lo - 0.25), at(t1, o, top), at(t0, o, top), mul(col('riser'), 0.85))
        }
        line('line', at(0, -hw, az), at(1, -hw, bz)); line('line', at(0, hw, az), at(1, hw, bz))
        // handrails on both sides, posts every 1.5 m, and a middle rail on wide stairs
        const railsAt = s.w > 8 ? [-hw + 0.06, -hw / 2, hw / 2, hw - 0.06] : s.w > 3.6 ? [-hw + 0.06, 0, hw - 0.06] : [-hw + 0.06, hw - 0.06]
        for (const o of railsAt) {
          line('rail2', at(0, o, az + 0.9), at(1, o, bz + 0.9))
          for (let tt = 0; tt <= 1.0001; tt += Math.min(1, 1.5 / len)) line('rail2', at(tt, o, az + (bz - az) * tt), at(tt, o, az + (bz - az) * tt + 0.9))
        }
        if (s.encl) {
          const ew = s.encl.w / 2, h = s.encl.h
          for (const o of [-ew, ew]) quad(O, at(0, o, az - 0.2), at(1, o, bz - 0.2), at(1, o, bz + h), at(0, o, az + h), col('tile'))
          quad(O, at(0, -ew, az + h), at(1, -ew, bz + h), at(1, ew, bz + h), at(0, ew, az + h), mul(col('ceil'), 0.9))
          for (const o of [-ew + 0.015, ew - 0.015]) {
            quad(O, at(0, o, az + 1.42), at(1, o, bz + 1.42), at(1, o, bz + 1.58), at(0, o, az + 1.58), col('trim'))
            quad(O, at(0, o, az + 1.58), at(1, o, bz + 1.58), at(1, o, bz + 1.64), at(0, o, az + 1.64), col('trim2'))
            for (let dz = 0.3; dz < h - 0.1; dz += 0.3) if (dz < 1.38 || dz > 1.7) line('tileln', at(0, o, az + dz), at(1, o, bz + dz))
          }
          for (let t = 0.12; t < 1; t += 0.22) { const z1 = az + (bz - az) * t + h - 0.03, z2 = az + (bz - az) * (t + 0.05) + h - 0.03; quad(EM, at(t, -ew * 0.6, z1), at(t + 0.05, -ew * 0.6, z2), at(t + 0.05, ew * 0.6, z2), at(t, ew * 0.6, z1), col('lamp')) }
        }
      } else if (s.kind === 'ramp') {
        quad(O, at(0, -hw, az), at(1, -hw, bz), at(1, hw, bz), at(0, hw, az), col('floor'))
      } else if (s.kind === 'escalator') {
        const l0 = 1.0 / len, l1 = 1 - 1.2 / len
        const zAt = t => t <= l0 ? az : t >= l1 ? bz : az + (bz - az) * (t - l0) / (l1 - l0)
        const ts = [0, l0, l1, 1]
        for (let i = 0; i < 3; i++) quad(O, at(ts[i], -hw, zAt(ts[i])), at(ts[i + 1], -hw, zAt(ts[i + 1])), at(ts[i + 1], hw, zAt(ts[i + 1])), at(ts[i], hw, zAt(ts[i])), col('escal'))
        // steps: a yellow nosing on each 0.4 m step, a dark groove between; lit comb plates at both landings
        for (let t = l0; t < l1; t += 0.4 / len) { line('yellow', at(t, -hw, zAt(t) + 0.012), at(t, hw, zAt(t) + 0.012)); const t2 = t + 0.2 / len; if (t2 < l1) line('groove', at(t2, -hw, zAt(t2) + 0.012), at(t2, hw, zAt(t2) + 0.012)) }
        for (let t = 0.15 / len; t < l0 - 0.1 / len; t += 0.15 / len) line('groove', at(t, -hw, az + 0.012), at(t, hw, az + 0.012))
        for (let t = l1 + 0.15 / len; t < 1 - 0.1 / len; t += 0.15 / len) line('groove', at(t, -hw, bz + 0.012), at(t, hw, bz + 0.012))
        for (const [ta, tb, z] of [[l0 - 0.3 / len, l0, az], [l1, l1 + 0.3 / len, bz]]) quad(EM, at(ta, -hw, z + 0.014), at(tb, -hw, z + 0.014), at(tb, hw, z + 0.014), at(ta, hw, z + 0.014), col('#f2d65a'))
        // balustrades (solid panels), the black handrail on top, the deck and the skirt
        for (const sg of [-1, 1]) {
          const o = sg * (hw + 0.07)
          for (let i = 0; i < 3; i++) quad(O, at(ts[i], o, zAt(ts[i]) - 0.15), at(ts[i + 1], o, zAt(ts[i + 1]) - 0.15), at(ts[i + 1], o, zAt(ts[i + 1]) + 0.92), at(ts[i], o, zAt(ts[i]) + 0.92), col('balus'))
          for (let i = 0; i < 3; i++) quad(O, at(ts[i], o, zAt(ts[i]) + 0.92), at(ts[i + 1], o, zAt(ts[i + 1]) + 0.92), at(ts[i + 1], o + sg * 0.07, zAt(ts[i + 1]) + 0.96), at(ts[i], o + sg * 0.07, zAt(ts[i]) + 0.96), col('#3b3b3b'))
          for (let i = 0; i < 3; i++) quad(O, at(ts[i], sg * hw, zAt(ts[i]) + 0.01), at(ts[i + 1], sg * hw, zAt(ts[i + 1]) + 0.01), at(ts[i + 1], sg * hw, zAt(ts[i + 1]) + 0.18), at(ts[i], sg * hw, zAt(ts[i]) + 0.18), col('skirtE'))
          // the newels at each end
          for (const [t, z] of [[0, az], [1, bz]]) { const e = at(t, o, z), d = t ? 1 : -1; line('rail2', P(e[0], e[1], z + 0.95), P(e[0] + ux * d * 0.5, e[1] + uy * d * 0.5, z + 0.75)) }
        }
        line('ink', at(0, -hw - 0.07, az + 0.98), at(1, -hw - 0.07, bz + 0.98)); line('ink', at(0, hw + 0.07, az + 0.98), at(1, hw + 0.07, bz + 0.98))
      }
    }

    // ---------------------------------------------------------- boxes: trains, turnstiles, doors, kiosks, elevators
    for (const b of boxes) {
      const [x0, y0, x1, y1] = b.rect
      box(b.color, x0, y0, x1, y1, b.z0, b.z1, { outline: b.color !== 'door', pick: b.color !== 'door' && !b.train, block: b.block || b.color === 'store', shadow: b.z1 - b.z0 > 1 && !b.train && b.color !== 'door' && b.color !== 'subcar' ? (b.z0 < 0 ? 'plat' : 'floor') : null })
      if (b.train || b.color === 'subcar') {
        // windows and doors on both long sides
        const alongX = x1 - x0 > y1 - y0, L0 = alongX ? x0 : y0, L1 = alongX ? x1 : y1
        const wz0 = b.train ? 0.35 : 7.95, wz1 = b.train ? 1.15 : 8.7, dz0 = b.train ? -1.1 : 7.0, dz1 = b.train ? 1.45 : 9.2
        for (const sd of [0, 1]) {
          const face = alongX ? (sd ? 90 : 270) : (sd ? 0 : 180), fixed = alongX ? (sd ? y1 + 0.025 : y0 - 0.025) : (sd ? x1 + 0.025 : x0 - 0.025)
          const at = u => alongX ? [u, fixed] : [fixed, u]
          for (let u = L0 + 4.6; u < L1 - 4.4; u += 2.1) vrect(O, 'njtwin', ...at(u), face, 1.3, wz0, wz1, 0)
          for (const u of [L0 + 2.6, L1 - 2.6]) {
            vrect(O, 'elevdoor', ...at(u), face, 1.3, dz0, dz1, 0.004)
            const [fx, fy] = at(u), A = face * Math.PI / 180, rx = -Math.sin(A) * 0.65, ry = Math.cos(A) * 0.65, ox = Math.cos(A) * 0.03, oy = Math.sin(A) * 0.03
            for (const sgn of [-1, 1]) line('ink2', P(fx + rx * sgn + ox, fy + ry * sgn + oy, dz0), P(fx + rx * sgn + ox, fy + ry * sgn + oy, dz1))
            line('ink2', P(fx - rx + ox, fy - ry + oy, dz1), P(fx + rx + ox, fy + ry + oy, dz1)); line('ink2', P(fx + ox, fy + oy, dz0), P(fx + ox, fy + oy, dz1))
            if (b.train) vrect(O, 'njtwin', fx, fy, face, 0.9, dz1 - 1.1, dz1 - 0.35, 0.01)
          }
        }
      }
      for (const [bk, rng] of [['band', b.band], [b.color === 'njtcar' ? 'njtstripe' : null, b.band2]]) {
        if (!rng || !bk) continue
        const k = b.color === 'njtcar' && bk === 'band' ? 'njtband' : bk
        if (b.train) for (const yy of [y0 - 0.02, y1 + 0.02]) vrect(O, k, (x0 + x1) / 2, yy, yy < y0 ? 270 : 90, x1 - x0, k === 'njtband' ? 1.3 : 0.12, k === 'njtband' ? 1.42 : 0.26, 0)
        else box(k, x0 - 0.02, y0 - 0.02, x1 + 0.02, y1 + 0.02, rng[0], rng[1], { outline: false })
      }
      if (b.fascia) shopFront({ name: b.fascia, rect: b.rect, z: b.z0, face: b.face, legacy: true })
      // OMNY turnstiles: a steel cap, a reader with a lit target at the entry (north) end, and tripod arms into the lane
      if (b.color === 'turnstile' && x1 - x0 < 0.3) {
        const cx = (x0 + x1) / 2
        box('rail2', x0 - 0.01, y0, x1 + 0.01, y1, b.z1, b.z1 + 0.04, { outline: false })
        box('dark', x0 + 0.02, y1 - 0.2, x1 - 0.02, y1 - 0.02, b.z1 + 0.04, b.z1 + 0.12, { outline: false })
        quad(EM, P(x0 + 0.05, y1 - 0.17, b.z1 + 0.125), P(x1 - 0.05, y1 - 0.17, b.z1 + 0.125), P(x1 - 0.05, y1 - 0.05, b.z1 + 0.125), P(x0 + 0.05, y1 - 0.05, b.z1 + 0.125), col('#d8e86a'))
        const hz = b.z0 + 0.88, hy = (y0 + y1) / 2
        for (const [dx, dz] of [[0.42, 0], [-0.1, 0.32], [-0.1, -0.32]]) line('rail2', P(x1, hy, hz), P(x1 + Math.max(0.05, dx), hy + (dx < 0 ? 0.15 : 0), hz + dz * 0.6))
      }
      // the 1 train's side signs: the route bullet and the terminal, on the platform side of every car
      if (b.color === 'subcar') for (const f of [0.3, 0.7]) sign({ at: [x0 - 0.03, y0 + (y1 - y0) * f, 9.2], face: 180, w: 1.5, h: 0.28, kind: 'subside', text: 'South Ferry' })
    }
    // shops (positions from the 2022 directory; † where not seen in 2024-26)
    function shopFront(q) {
      const [x0, y0, x1, y1] = q.rect, a = q.face, w = (a === 0 || a === 180) ? y1 - y0 : x1 - x0
      const fx = a === 0 ? x1 : a === 180 ? x0 : (x0 + x1) / 2, fy = a === 90 ? y1 : a === 270 ? y0 : (y0 + y1) / 2, z = q.z
      const gw = Math.max(0.5, w - 0.7)
      vrect(EM, 'shop', fx, fy, a, gw, z + 0.35, z + 2.45, 0.015)
      const A = a * Math.PI / 180, rx = -Math.sin(A), ry = Math.cos(A), nx = Math.cos(A) * 0.03, ny = Math.sin(A) * 0.03
      for (let u = -gw / 2; u <= gw / 2 + 0.01; u += gw / Math.max(1, Math.round(gw / 1.6))) line('ink2', P(fx + rx * u + nx, fy + ry * u + ny, z + 0.35), P(fx + rx * u + nx, fy + ry * u + ny, z + 2.45))
      line('ink2', P(fx - rx * gw / 2 + nx, fy - ry * gw / 2 + ny, z + 0.35), P(fx + rx * gw / 2 + nx, fy + ry * gw / 2 + ny, z + 0.35))
      line('ink2', P(fx - rx * gw / 2 + nx, fy - ry * gw / 2 + ny, z + 2.45), P(fx + rx * gw / 2 + nx, fy + ry * gw / 2 + ny, z + 2.45))
      sign({ at: [fx, fy, z + 2.78], face: a, w: Math.min(w - 0.2, Math.max(2.4, 0.2 * q.name.length + 0.6)), h: 0.48, kind: 'fascia', text: q.name, tone: q.kind })
    }
    for (const q of H.shops || []) {
      const [x0, y0, x1, y1] = q.rect, top = q.z + 3.0
      box('store', x0, y0, x1, y1, q.z, top, { pick: true, block: true, shadow: q.z > 5 ? 'hall8' : 'lirr', sw: 0.35 })
      shopFront(q)
    }
    // the 1/2/3: I-beam columns between the local and express tracks and down the island, about 4.6 m apart (illustrative)
    const cols = G.cols.slice()
    for (let y = 103; y < 205; y += 4.6) cols.push([266.3, y, 5.9, 10.2, 0.28, 'ibeam'], [274.4, y, 7.0, 10.2, 0.28, 'ibeam'])
    for (let y = 103.6; y < 205; y += 4.6) { if (y > 109 && y < 118) continue; cols.push([261.45, y, 7.0, 10.2, 0.26, 'ibeam']) }
    // the Hilton Passageway: two rows of columns, assumed spacing, none on the turn into the NJ Transit link
    for (let x = 85; x < 238; x += 6.1) { if (!(x > 198 && x < 207) && !(x > 134 && x < 147) && !(x > 156 && x < 171)) cols.push([x, 83.6, 3.0, 5.9, 0.42, 'col']); if (!(x > 121 && x < 138) && !(x > 180 && x < 222)) cols.push([x, 88.4, 3.0, 5.9, 0.42, 'col']) }
    // the Hilton Passageway's south wall: lit poster cases between the openings (illustrative), so the long wall reads
    for (let x = 84; x < 236; x += 8.5) {
      if ((x > 131 && x < 149) || (x > 154 && x < 173) || (x > 191 && x < 208) || (x > 229 && x < 240)) continue
      vrect(EM, 'panel', x, 82, 90, 2.2, 3.95, 5.05, 0.03)
      vrect(O, '#2f3b52', x, 82, 90, 2.2, 3.85, 3.95, 0.03)
      adBlock(x, 82, 90, 2.2, 3.95, 5.05)
      const a0 = x - 1.1, a1 = x + 1.1
      line('ink2', P(a0, 82.04, 3.85), P(a0, 82.04, 5.05)); line('ink2', P(a1, 82.04, 3.85), P(a1, 82.04, 5.05)); line('ink2', P(a0, 82.04, 5.05), P(a1, 82.04, 5.05))
    }
    // and on the north wall, between the openings to the LIRR side
    for (let x = 88; x < 238; x += 8.5) {
      if ((x > 119 && x < 140) || (x > 178 && x < 224)) continue
      vrect(EM, 'panel', x, 90, 270, 2.2, 3.95, 5.05, 0.03)
      vrect(O, '#2f3b52', x, 90, 270, 2.2, 3.85, 3.95, 0.03)
      adBlock(x, 90, 270, 2.2, 3.95, 5.05)
      line('ink2', P(x - 1.1, 89.96, 3.85), P(x - 1.1, 89.96, 5.05)); line('ink2', P(x + 1.1, 89.96, 3.85), P(x + 1.1, 89.96, 5.05)); line('ink2', P(x - 1.1, 89.96, 5.05), P(x + 1.1, 89.96, 5.05))
    }
    // platform columns: two rows at an assumed 9 m spacing, clear of the wells
    for (let j = 1; j <= 6; j++) {
      const c = PLAT[j].yd + (j === 3 ? 0.5 : 0)
      for (let x = 4.5; x < 236; x += 9.0) {
        if (x > 160 && x < 197) continue
        if (gateWells.some(g => Math.abs(g.y - c) < 2 && x > g.r[0] - 1.5 && x < g.r[2] + 1.5)) continue
        for (const o of [-1.9, 1.9]) cols.push([x, c + o, -1.1, 2.6, 0.45, 'col', 'plat'])
      }
    }
    for (const [x, y, z0, z1, w, c, fl] of cols) box(c, x - w / 2, y - w / 2, x + w / 2, y + w / 2, z0, z1, { outline: c !== 'ibeam', pick: c !== 'ibeam', shadow: c === 'col' ? (fl || 'floor') : null, sw: 0.3 })
    // the 1/2/3 platform: yellow edge, light strips, the tile band along the wall
    flatPoly(O, 'yellow', [[261.4, 100.4], [262, 100.4], [262, 205], [261.4, 205]], null, 7.01)
    for (let y = 102; y < 204; y += 3.4) lampRect('lamp', 260.3, y, 260.6, y + 2.2, 10.18)
    for (let y = 102; y < 204; y += 4.6) lampRect('lamp', 274.3, y, 274.6, y + 3, 10.18)
    vrect(O, '#c9a35a', 259, 152.5, 0, 103, 9.35, 9.55, 0.012); vrect(O, '#7a2d22', 259, 152.5, 0, 103, 9.3, 9.35, 0.013)
    // R135 and the passages: lights
    lampRect('lamp', 251, 92.5, 259, 92.9, 5.785); lampRect('lamp', 251, 95, 259, 95.4, 5.785); lampRect('lamp', 252, 99, 258, 99.4, 5.785)
    lampRect('lamp', 248, 84.5, 255.5, 84.9, 5.585); lampRect('lamp', 248, 88.6, 255.5, 89, 5.585)
    for (let x = 81; x < 239; x += 4.2) { if (x > 196 && x < 206) continue; lampRect('lamp', x, 85.9, x + 2.6, 86.1, 5.885) }
    for (let y = 9; y < 68; y += 3.5) { if (y > 25 && y < 60) continue; lampRect('lamp', 197, y, 197.3, y + 2, 6.985); lampRect('lamp', 202.7, y, 203, y + 2, 6.985) }
    lampRect('lamp', 196.5, 72, 204, 72.4, 5.985); lampRect('lamp', 196.5, 76, 204, 76.4, 5.985)
    // the pit floor: granite diamonds (the 2023 photo)
    for (let d = -70; d < 80; d += 2.2) {
      const segA = [], segB = []
      for (const [x, y] of [[194.5, 7 + d], [205.5, 7 + d + 11]]) segA.push([x, y]); for (const [x, y] of [[194.5, 7 + d + 11], [205.5, 7 + d]]) segB.push([x, y])
      for (const sg of [segA, segB]) { let [[xa, ya], [xb2, yb]] = sg; const cl = (y) => Math.max(7, Math.min(68.5, y)); const t0 = (cl(ya) - ya) / (yb - ya), t1 = (cl(yb) - ya) / (yb - ya); if (t0 >= t1 && sg === segA) continue; const p0 = [xa + (xb2 - xa) * Math.min(t0, t1), ya + (yb - ya) * Math.min(t0, t1)], p1 = [xa + (xb2 - xa) * Math.max(t0, t1), ya + (yb - ya) * Math.max(t0, t1)]; if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 0.3) line('line', P(p0[0], p0[1], 4.605), P(p1[0], p1[1], 4.605)) }
    }
    for (const l of D.lines.filter(l => l.color === 'rail').concat(G.lines)) for (let i = 0; i < l.pts.length - 1; i++) line(l.color === 'rail' ? 'rail' : l.color === 'ink' ? 'ink' : 'ink2', l.pts[i], l.pts[i + 1])

    // ---------------------------------------------------------- signs
    const SIGNS = D.signs.map(s => s.id === 'te1' || s.id === 'te2' ? { ...s, at: [s.at[0], s.at[1], 6.62] } : s).concat([
      // departure boards, redrawn; where they hang is not published†
      { at: [200, 57.6, 7.75], face: 90, w: 3.6, h: 0.9, kind: 'board2', both: true, hang: 10.4 },
      { at: [168.62, 31, 8.95], face: 0, w: 5.0, h: 1.25, kind: 'board2' },
      { at: [200, 62.2, 9.0], face: 270, w: 4.6, h: 1.15, kind: 'board2', both: true, hang: 10.3 },
      { at: [200, 22.6, 9.0], face: 90, w: 4.6, h: 1.15, kind: 'board2', both: true, hang: 10.3 },
      { at: [70, 98, 10.0], face: 270, w: 6.0, h: 1.5, kind: 'board2', both: true, hang: 11.6 },
      { at: [108, 70, 10.0], face: 180, w: 6.0, h: 1.5, kind: 'boardA', both: true, hang: 11.6 },
      { at: [214, 128, 4.95], face: 270, w: 4.4, h: 1.0, kind: 'lirrboard', both: true, hang: 6.0 },
      { at: [221, 86, 5.6], face: 0, w: 2.6, h: 0.56, kind: 'board2', both: false, hang: 5.9 },
      { at: [160, 161, 7.2], face: 0, w: 5.0, h: 1.2, kind: 'lirrboard', both: true, hang: 8.5 },
      { at: [110, 160, 7.2], face: 0, w: 5.0, h: 1.2, kind: 'lirrboard', both: true, hang: 8.5 },
      { at: [214, 112, 4.95], face: 180, w: 4.4, h: 1.0, kind: 'lirrboard', hang: 6.0 },
      { at: [100, 160, 4.95], face: 270, w: 4.4, h: 1.0, kind: 'lirrboard', both: true, hang: 6.0 },
      // exit signs, redrawn; their wording is illustrative†
      { at: [205.42, 57.5, 6.6], face: 180, w: 2.2, h: 0.34, kind: 'exit', text: 'Exit  7 Av  ·  Tickets' },
      { at: [200.25, 70.95, 6.25], face: 270, w: 2.6, h: 0.36, kind: 'exit', text: 'Exit  Subway 1 2 3  ·  LIRR' },
      { at: [214, 86, 5.62], face: 90, w: 2.8, h: 0.36, kind: 'exit', text: 'Exit  7 Av  ·  Subway 1 2 3', both: true, hang: 5.9 },
      { at: [236, 18.6, 9.7], face: 180, w: 3.2, h: 0.4, kind: 'exit', text: 'Exit  7 Av & 31 St', both: true, hang: 10.3 },
      { at: [222, 72, 9.6], face: 270, w: 3.4, h: 0.4, kind: 'exit', text: 'Exit  7 Av & 32 St  ·  1 2 3', both: true, hang: 10.3 },
      { at: [160, 80, 9.35], face: 0, w: 3.4, h: 0.4, kind: 'dir', text: '8 Av Concourse  ·  Amtrak  ·  LIRR', arrow: 'l', both: true, hang: 10.0 },
      { at: [140, 80, 9.6], face: 180, w: 3.6, h: 0.4, kind: 'dir', text: 'NJ Transit 7 Av Concourse', arrow: 'r', both: true, hang: 10.8 },
      { at: [44, 70, 9.7], face: 0, w: 3.0, h: 0.4, kind: 'exit', text: 'Exit  8 Av', both: true, hang: 10.8 },
      { at: [225, 140, 5.55], face: 270, w: 3.0, h: 0.4, kind: 'exitg', text: 'Exit  7 Av  ·  34 St', both: true, hang: 6.0 },
      { at: [190, 160, 5.55], face: 0, w: 3.0, h: 0.4, kind: 'exitg', text: 'Exit  7 Av & 33 St', both: true, hang: 6.0 },
      // direction signs on the route (wording illustrative†): the turn at R135, the Hilton junction, the link, the pit
      { at: [249.6, 82.56, 4.45], face: 90, w: 5.0, h: 0.62, kind: 'dir', text: 'Penn Station  ·  NJ Transit  ·  LIRR', arrow: 'r' },
      { at: [209.0, 86.0, 5.64], face: 0, w: 5.6, h: 0.42, kind: 'dir2', left: 'NJ Transit  1–12', right: 'LIRR  13–21', hang: 5.9 },
      { at: [200.25, 72.6, 5.72], face: 90, w: 2.3, h: 0.3, kind: 'dir', text: 'NJ Transit  Tracks 1–10', arrow: 'u' },
      { at: [190, 86.4, 5.64], face: 0, w: 3.0, h: 0.4, kind: 'lirrdir', text: 'LIRR  Tracks 13–21', arrow: 'u', hang: 5.9 },
      { at: [129.5, 89.6, 5.3], face: 270, w: 3.0, h: 0.4, kind: 'lirrdir', text: 'LIRR  Central Corridor', arrow: 'u' },
      // the ticket hall
      { at: [168.62, 17, 8.0], face: 0, w: 3.6, h: 0.42, kind: 'njt', text: 'Elevators to tracks 1–10' },
      { at: [191.2, 59, 9.7], face: 0, w: 3.2, h: 0.38, kind: 'njt', text: 'To tracks via mezzanine', both: true, hang: 10.3 },
      { at: [191.2, 19, 9.7], face: 0, w: 3.2, h: 0.38, kind: 'njt', text: 'To tracks via mezzanine', both: true, hang: 10.3 },
      // the station name on the downtown 1 wall
      ...[134, 160, 186].map(y => ({ at: [259.02, y, 9.86], face: 0, w: 3.2, h: 0.4, kind: 'mta', text: '34 St–Penn Station' })),
      // the station name as tile tablets on the same wall, either side of the doorway (style illustrative)
      ...[105.5, 116.4, 120.5, 129, 138, 147, 156, 165, 174, 183, 192, 201].map(y => ({ at: [259.02, y, 8.8], face: 0, w: 1.5, h: 0.62, kind: 'tile', text: '34TH ST', sub: 'PENN STATION' })),
      // the Hilton Passageway: overhead wayfinding every 15 to 20 m, both ways (wording illustrative)
      ...[234, 176, 158, 140].map(x => ({ at: [x, 86, 5.64], face: 0, w: 3.6, h: 0.42, kind: 'dir2', left: 'NJ Transit  1–12', right: 'LIRR  13–21', hang: 5.9, both: false })),
      ...[224, 166, 150].map(x => ({ at: [x, 86, 5.64], face: 180, w: 3.4, h: 0.42, kind: 'dir', text: 'Subway 1 2 3  ·  7 Av', arrow: 'u', hang: 5.9, both: false })),
      // the LIRR Concourse: a long departures board over the east hall (position illustrative)
      { at: [200, 121, 5.45], face: 270, w: 7.0, h: 0.95, kind: 'lirrboard', both: true, hang: 6.0 },
    ])
    // a two-part sign hangs as two panels with a gap, each sized to its own text (blue NJ Transit, yellow LIRR)
    const textW = (t, h) => { mctx.font = `600 50px ${FONT}`; return mctx.measureText(t.replace(/†/g, '')).width / 100 * h }
    const split2 = s => {
      const h = s.h, wl = textW(s.left, h) + h * 1.75, wr = textW(s.right, h) + h * 1.75, gap = 0.3, tot = wl + gap + wr
      const a = s.face * Math.PI / 180, rx = -Math.sin(a), ry = Math.cos(a)
      const at = u => [s.at[0] + rx * u, s.at[1] + ry * u, s.at[2]]
      return [{ ...s, kind: 'dir', text: s.left, arrow: 'l', w: wl, at: at(-tot / 2 + wl / 2), both: false },
        { ...s, kind: 'lirrdir', text: s.right, arrow: 'r', w: wr, at: at(tot / 2 - wr / 2), both: false }]
    }
    // hanging signs read from both sides
    for (const s0 of SIGNS) for (const s of s0.kind === 'dir2' ? split2(s0) : [s0]) sign(s.hang && s.both == null ? { ...s, both: true } : s)
    for (const p of G.plates) { const h = p.h || 0.4; sign({ at: p.at, face: p.face, w: plateW(p) * h, h, draw: plateDraw(p), back: !p.white }) }
    // hangers and backs
    for (const s of SG) {
      const a = s.face * Math.PI / 180, nx = Math.cos(a), ny = Math.sin(a), rx = -Math.sin(a), ry = Math.cos(a)
      if (s.hang) for (const f of [-0.35, 0.35]) line('ink2', P(s.at[0] + rx * s.w * f, s.at[1] + ry * s.w * f, s.at[2] + s.h / 2), P(s.at[0] + rx * s.w * f, s.at[1] + ry * s.w * f, s.hang))
      const backed = s.back !== false && !s.both && s.kind !== 'tile' && s.kind !== 'irt' && s.kind !== 'fascia' && s.kind !== 'njtband'
      if (backed || s.hang) {
        const d = 0.05, c = col('signback'), w = s.w / 2, h = s.h / 2, X = s.at[0] - nx * d, Y = s.at[1] - ny * d
        // the case: a thin box behind the face
        quad(O, P(X - rx * w, Y - ry * w, s.at[2] - h), P(X + rx * w, Y + ry * w, s.at[2] - h), P(X + rx * w, Y + ry * w, s.at[2] + h), P(X - rx * w, Y - ry * w, s.at[2] + h), c)
        quad(O, P(X - rx * w, Y - ry * w, s.at[2] + h), P(X + rx * w, Y + ry * w, s.at[2] + h), P(s.at[0] + rx * w, s.at[1] + ry * w, s.at[2] + h), P(s.at[0] - rx * w, s.at[1] - ry * w, s.at[2] + h), mul(c, 1.1))
        const X2 = X - nx * 0.01, Y2 = Y - ny * 0.01, fr = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => P(X2 + rx * w * i, Y2 + ry * w * i, s.at[2] + h * j))
        for (let i = 0; i < 4; i++) line('ink2', fr[i], fr[(i + 1) % 4])
      }
      if (s.both) SG.push({ ...s, face: s.face + 180, both: false, back: false, hang: null, at: [s.at[0] - nx * 0.1, s.at[1] - ny * 0.1, s.at[2]], twin: true })
    }

    // ---------------------------------------------------------- compile
    const grp = new THREE.Group()
    const g1 = new THREE.BufferGeometry()
    g1.setAttribute('position', new THREE.Float32BufferAttribute(O.p, 3)); g1.setAttribute('color', new THREE.Float32BufferAttribute(O.c, 3)); g1.computeVertexNormals()
    const solid = new THREE.Mesh(g1, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }))
    solid.frustumCulled = false; grp.add(solid)
    const g2 = new THREE.BufferGeometry()
    g2.setAttribute('position', new THREE.Float32BufferAttribute(EM.p, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(EM.c, 3))
    const lit = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }))
    lit.frustumCulled = false; grp.add(lit)
    for (const k in segs) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(segs[k], 3))
      const ls = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: COL[k] || k, transparent: k === 'line', opacity: k === 'line' ? 0.7 : 1 }))
      ls.frustumCulled = false; grp.add(ls)
    }
    // the pick mesh: floors, walls, ceilings and large boxes only (never drawn)
    const pf = new Float32Array(PK.length * 3); PK.forEach((p, i) => { pf[i * 3] = p[0]; pf[i * 3 + 1] = p[2]; pf[i * 3 + 2] = -p[1] })
    const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.BufferAttribute(pf, 3)); gp.computeBoundingSphere()
    const pick = new THREE.Mesh(gp, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    // the sign atlas
    SIGNBOX = []
    grp.add(...atlas(SG))
    return { grp, meshes: [pick], walk, block, mapPolys, tris: (O.p.length + EM.p.length) / 9 }
  }

  // ------------------------------------------------------------ signs: drawing and the atlas
  function glyph(g, kind, x, y, s, col = '#000') { // the house stair, escalator and elevator icons (as on the plans)
    g.save(); g.translate(x, y); g.lineWidth = Math.max(2, s * 0.08); g.strokeStyle = g.fillStyle = col; g.lineJoin = 'miter'
    if (kind === 'stair') { g.beginPath(); g.moveTo(s * .1, s * .9); for (let i = 0; i < 4; i++) { g.lineTo(s * (.1 + .2 * i), s * (.9 - .2 * (i + 1))); g.lineTo(s * (.1 + .2 * (i + 1)), s * (.9 - .2 * (i + 1))) } g.stroke() }
    if (kind === 'esc') {
      g.beginPath(); g.moveTo(s * .08, s * .9); g.lineTo(s * .3, s * .9); g.lineTo(s * .72, s * .3); g.lineTo(s * .92, s * .3); g.stroke()
      g.beginPath(); g.moveTo(s * .08, s * .66); g.lineTo(s * .26, s * .66); g.lineTo(s * .68, s * .06); g.lineTo(s * .92, s * .06); g.stroke()
      for (let i = 1; i < 4; i++) { const t = i / 4; g.beginPath(); g.moveTo(s * (.3 + .42 * t), s * (.9 - .6 * t)); g.lineTo(s * (.3 + .42 * t), s * (.9 - .6 * t) - s * .2); g.stroke() }
    }
    if (kind === 'elev') {
      g.strokeRect(s * .15, s * .05, s * .7, s * .9)
      g.beginPath(); g.moveTo(s * .5, s * .15); g.lineTo(s * .32, s * .4); g.lineTo(s * .68, s * .4); g.closePath(); g.fill()
      g.beginPath(); g.moveTo(s * .5, s * .85); g.lineTo(s * .32, s * .6); g.lineTo(s * .68, s * .6); g.closePath(); g.fill()
    }
    g.restore()
  }
  // track pairs are set "1 | 2": two numbers with a hairline rule between, never "1 2" (which reads as 12)
  const pairOf = t => { const m = /^(\d+) (\d+)$/.exec(t || ''); return m ? [m[1], m[2]] : null }
  const mctx = document.createElement('canvas').getContext('2d')
  function plateLayout(g, p, ch, draw, fg) {
    let x = ch * .32
    const big = `700 ${ch * .58}px ${FONT}`, smallF = `600 ${ch * .36}px ${FONT}`
    const pair = pairOf(p.text)
    g.font = big; g.textBaseline = 'middle'; g.textAlign = 'left'
    if (pair) {
      if (draw) g.fillText(pair[0], x, ch / 2 + 1)
      x += g.measureText(pair[0]).width + ch * .2
      if (draw) { g.fillRect(x, ch * .2, Math.max(1.5, ch * .045), ch * .6) }
      x += ch * .2 + ch * .045
      if (draw) g.fillText(pair[1], x, ch / 2 + 1)
      x += g.measureText(pair[1]).width
    } else { if (draw) g.fillText(p.text, x, ch / 2 + 1); x += g.measureText(p.text).width }
    const sub = p.sub || ''
    if (sub) {
      x += ch * .42
      const sp = pairOf(sub)
      g.font = smallF
      const sw = sp ? g.measureText(sp[0] + sp[1]).width + ch * .3 : g.measureText(sub).width
      if (draw) {
        g.strokeStyle = fg; g.lineWidth = Math.max(1.5, ch * .04); g.strokeRect(x, ch * .27, sw + ch * .24, ch * .46)
        if (sp) { g.fillText(sp[0], x + ch * .12, ch / 2 + 1); const xr = x + ch * .12 + g.measureText(sp[0]).width + ch * .13; g.fillRect(xr, ch * .33, Math.max(1, ch * .03), ch * .34); g.fillText(sp[1], xr + ch * .14, ch / 2 + 1) }
        else g.fillText(sub, x + ch * .12, ch / 2 + 1)
      }
      x += sw + ch * .24
    }
    x += ch * .3
    for (const k of p.glyphs || []) { if (draw) glyph(g, k, x, ch * .17, ch * .66, fg); x += ch * .9 }
    return x + ch * .12
  }
  const plateW = p => plateLayout(mctx, p, 100, false) / 100
  function plateDraw(p) { // track signs: NJ Transit blue, white numbers, the escalator letter and the house icons
    return (g, cw, ch) => {
      const bg = p.white ? '#fff' : SIGN_BLUE, fg = p.white ? '#000' : '#fff'
      g.fillStyle = bg; g.fillRect(0, 0, cw, ch)
      if (p.white) { g.strokeStyle = '#000'; g.lineWidth = Math.max(2, ch * .05); g.strokeRect(1.5, 1.5, cw - 3, ch - 3) }
      g.fillStyle = fg
      plateLayout(g, p, ch, true, fg)
    }
  }
  const boardRows = (g, w, h, rows, head = ['TO', 'TRK']) => {
    g.fillStyle = '#111'; g.fillRect(0, 0, w, h)
    const rh = h / (rows.length + 1.3)
    g.font = `700 ${rh * .5}px ${FONT}`; g.fillStyle = '#9a9a9a'; g.textBaseline = 'middle'
    g.textAlign = 'left'; g.fillText(head[0], w * .04, rh * .65); g.textAlign = 'right'; g.fillText(head[1], w * .96, rh * .65); g.textAlign = 'left'
    rows.forEach((r, i) => {
      const y = rh * (1.5 + i)
      g.fillStyle = r[1]; g.fillRect(w * .04, y - rh * .3, rh * .18, rh * .6)
      g.fillStyle = r[3] || '#e8a33a'; g.font = `${rh * .55}px ${FONT}`; g.fillText(r[0], w * .04 + rh * .35, y)
      g.textAlign = 'right'; g.fillStyle = r[2] ? '#fff' : '#666'; g.fillText(r[2] || '–', w * .96, y); g.textAlign = 'left'
    })
  }
  function arrowGlyph(g, dir, x, y, s, col = '#fff') { // a plain arrow, pointing r, l or u
    g.save(); g.translate(x, y); g.rotate(dir === 'l' ? Math.PI : dir === 'u' ? -Math.PI / 2 : 0)
    g.fillStyle = g.strokeStyle = col; g.lineWidth = s * .2
    g.beginPath(); g.moveTo(-s * .5, 0); g.lineTo(s * .1, 0); g.stroke()
    g.beginPath(); g.moveTo(s * .5, 0); g.lineTo(0, -s * .42); g.lineTo(0, s * .42); g.closePath(); g.fill()
    g.restore()
  }
  function fitText(g, text, w, size, weight = 600) { let s = size; g.font = `${weight} ${s}px ${FONT}`; while (g.measureText(text).width > w && s > 6) { s *= 0.92; g.font = `${weight} ${s}px ${FONT}` } }
  const TONE = { lirr: ['#ffcc00', '#000000'], food: ['#3b2a1d', '#ffe6bf'], news: ['#1d3557', '#ffffff'], drug: ['#7a1f2b', '#ffffff'], shop: ['#2b2b2b', '#f4efe2'], service: ['#2b2b2b', '#f4efe2'] }
  function drawSign(s) {
    if (s.draw) return s.draw
    const bar = (bg, fg, wt = 600) => (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; fitText(g, s.text, w - h * .5, h * .5, wt); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(s.text, w / 2, h / 2 + 1) }
    return {
      irt: (g, w, h) => {
        g.fillStyle = '#3a2f2a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * .55); g.quadraticCurveTo(w / 2, -h * .35, w, h * .55); g.lineTo(w, h); g.closePath(); g.fill()
        g.fillStyle = '#f1e6c8'; g.font = `700 ${h * .34}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillText('I R T   S U B W A Y', w / 2, h * .66)
      },
      subside: (g, w, h) => {
        g.fillStyle = '#151515'; g.fillRect(0, 0, w, h); g.fillStyle = '#ee352e'; g.beginPath(); g.arc(h * .55, h / 2, h * .36, 0, 7); g.fill()
        g.fillStyle = '#fff'; g.font = `700 ${h * .5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', h * .55, h / 2 + 1)
        g.textAlign = 'left'; g.fillStyle = '#ffb347'; fitText(g, s.text, w - h * 1.2, h * .42); g.fillText(s.text, h * 1.05, h / 2 + 1)
      },
      entry123: (g, w, h) => {
        g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `600 ${h * .5}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'
        g.fillText('Entry', h * .3, h / 2)
        for (let i = 0; i < 3; i++) { const cx = w * .55 + i * h * .78; g.fillStyle = '#ee352e'; g.beginPath(); g.arc(cx, h / 2, h * .34, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 ${h * .42}px ${FONT}`; g.fillText(String(i + 1), cx, h / 2 + 1); g.textAlign = 'left' }
      },
      board: (g, w, h) => boardRows(g, w, h, [['Trenton', '#f54f5e'], ['Dover', '#28943b'], ['Bay Head', '#0082c6']]),
      board2: (g, w, h) => boardRows(g, w, h, [['Trenton', '#f54f5e'], ['Dover', '#28943b'], ['Long Branch', '#339cdb'], ['Suffern', '#ff9315']]),
      boardA: (g, w, h) => boardRows(g, w, h, [['Washington', '#5a6f86', null, '#fff'], ['Boston', '#5a6f86', null, '#fff'], ['Trenton', '#f54f5e'], ['Philadelphia', '#5a6f86', null, '#fff']]),
      lirrboard: (g, w, h) => boardRows(g, w, h, [['Port Washington', '#00a1de', null, '#fff'], ['Ronkonkoma', '#a626aa', null, '#fff'], ['Babylon', '#00985f', null, '#fff']], ['DESTINATION', 'TRK']),
      njt: bar(NAVY, '#fff'),
      njtband: bar(NAVY, '#fff', 700),
      exit: bar(EXIT_R, '#fff', 700),
      exitg: bar(EXIT_G, '#fff', 700),
      lirrtrk: (g, w, h) => { g.fillStyle = LIRR_Y; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; g.font = `700 ${h * .62}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; { const pr = pairOf(s.text); if (pr) { let x = h * .3; g.fillText(pr[0], x, h / 2 + 1); x += g.measureText(pr[0]).width + h * .18; g.fillRect(x, h * .2, Math.max(1.5, h * .045), h * .6); x += h * .26; g.fillText(pr[1], x, h / 2 + 1) } else g.fillText(s.text, h * .3, h / 2 + 1) } g.font = `600 ${h * .3}px ${FONT}`; g.textAlign = 'right'; g.fillText('TRACK', w - h * .25, h / 2 + 1) },
      lirrdir: (g, w, h) => { g.fillStyle = LIRR_Y; g.fillRect(0, 0, w, h); g.fillStyle = '#000'; fitText(g, s.text, w - h * 1.6, h * .5); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(s.text, h * .35, h / 2 + 1); arrowGlyph(g, s.arrow, w - h * .75, h / 2, h * .55, '#000') },
      dir: (g, w, h) => {
        g.fillStyle = NAVY; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; fitText(g, s.text, w - h * 1.6, h * .5); g.textBaseline = 'middle'
        if (s.arrow === 'l') { g.textAlign = 'left'; g.fillText(s.text, h * 1.2, h / 2 + 1); arrowGlyph(g, 'l', h * .7, h / 2, h * .55) }
        else { g.textAlign = 'left'; g.fillText(s.text, h * .35, h / 2 + 1); arrowGlyph(g, s.arrow, w - h * .75, h / 2, h * .55) }
      },
      dir2: (g, w, h) => {
        g.fillStyle = NAVY; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `600 ${h * .5}px ${FONT}`; g.textBaseline = 'middle'
        arrowGlyph(g, 'l', h * .6, h / 2, h * .55); g.textAlign = 'left'; g.fillText(s.left, h * 1.15, h / 2 + 1)
        g.fillStyle = LIRR_Y; g.fillRect(w * .52, 0, w * .48, h); g.fillStyle = '#000'
        g.textAlign = 'right'; g.fillText(s.right, w - h * 1.15, h / 2 + 1); arrowGlyph(g, 'r', w - h * .6, h / 2, h * .55, '#000')
      },
      mta: (g, w, h) => {
        g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `600 ${h * .5}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(s.text, h * .3, h / 2 + 1)
        let x = h * .3 + g.measureText(s.text).width + h * .5
        for (const n of ['1', '2', '3']) { g.fillStyle = '#ee352e'; g.beginPath(); g.arc(x, h / 2, h * .34, 0, 7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 ${h * .42}px ${FONT}`; g.fillText(n, x, h / 2 + 1); g.textAlign = 'left'; x += h * .8 }
      },
      tile: (g, w, h) => {
        g.fillStyle = '#efe6cf'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a2d22'; g.lineWidth = h * .12; g.strokeRect(h * .06, h * .06, w - h * .12, h - h * .12)
        g.fillStyle = '#2d4f6b'; g.textBaseline = 'middle'; g.textAlign = 'center'
        if (s.sub) { fitText(g, s.text, w - h * .5, h * .3, 700); g.fillText(s.text, w / 2, h * .36); fitText(g, s.sub, w - h * .4, h * .22, 700); g.fillText(s.sub, w / 2, h * .66) }
        else { fitText(g, s.text, w - h * .5, h * .34, 700); g.fillText(s.text, w / 2, h / 2 + 1) }
      },
      store: (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.strokeStyle = '#000'; g.lineWidth = Math.max(2, h * .06); g.strokeRect(1.5, 1.5, w - 3, h - 3); g.fillStyle = '#000'; fitText(g, s.text, w - h * .4, h * .5); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(s.text, w / 2, h / 2 + 1) },
      fascia: (g, w, h) => { const [bg, fg] = TONE[s.tone] || ['#2b2b2b', '#f4efe2']; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; fitText(g, s.text, w - h * .5, h * .5, 600); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(s.text, w / 2, h / 2 + 1) },
    }[s.kind] || ((g, w, h) => { g.fillStyle = '#ccc'; g.fillRect(0, 0, w, h) })
  }
  function atlas(list) {
    const S = 2048, PADX = 6, pages = []
    let cv = null, g = null, x = 0, y = 0, rowH = 0
    const newPage = () => { cv = document.createElement('canvas'); cv.width = cv.height = S; g = cv.getContext('2d'); pages.push({ cv, items: [] }); x = PADX; y = PADX; rowH = 0 }
    newPage()
    const sorted = list.slice().sort((a, b) => b.h - a.h)
    for (const s of sorted) {
      const ppm = Math.min(140, (S - 2 * PADX) / s.w), cw = Math.max(8, Math.ceil(s.w * ppm)), ch = Math.max(8, Math.ceil(s.h * ppm))
      if (x + cw + PADX > S) { x = PADX; y += rowH + PADX; rowH = 0 }
      if (y + ch + PADX > S) newPage()
      const s2 = { ...s }; for (const k of ['text', 'left', 'right']) if (typeof s2[k] === 'string') s2[k] = s2[k].replace(/†/g, '')
      g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, cw, ch); g.clip(); drawSign(s2)(g, cw, ch); g.restore()
      pages[pages.length - 1].items.push({ s, u0: x / S, u1: (x + cw) / S, v0: 1 - (y + ch) / S, v1: 1 - y / S })
      x += cw + PADX; rowH = Math.max(rowH, ch)
    }
    return pages.map(pg => {
      const pos = [], uv = []
      for (const { s, u0, u1, v0, v1 } of pg.items) {
        const a = s.face * Math.PI / 180, nx = Math.cos(a), ny = Math.sin(a), rx = -Math.sin(a), ry = Math.cos(a), w = s.w / 2, h = s.h / 2
        const X = s.at[0] + nx * 0.012, Y = s.at[1] + ny * 0.012, Z = s.at[2]
        const c = [[X - rx * w, Y - ry * w, Z - h, u0, v0], [X + rx * w, Y + ry * w, Z - h, u1, v0], [X + rx * w, Y + ry * w, Z + h, u1, v1], [X - rx * w, Y - ry * w, Z + h, u0, v1]]
        for (const i of [0, 1, 2, 0, 2, 3]) { const q = c[i]; pos.push(q[0], q[2], -q[1]); uv.push(q[3], q[4]) }
        if (!s.twin) SIGNBOX.push({ at: s.at, face: s.face, w: s.w, h: s.h })
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
      const tex = new THREE.CanvasTexture(pg.cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.FrontSide, alphaTest: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))
      m.frustumCulled = false
      return m
    })
  }

  // ------------------------------------------------------------ walkable floors
  function inPoly(P, x, y) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c } return c }
  function floorsAt(x, y) {
    const out = []
    for (const w of WALK) {
      if (w.k === 'rect') { if (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1) out.push(w.z) }
      else if (w.k === 'poly') { if (inPoly(w.poly, x, y)) out.push(w.z) }
      else if (w.k === 'space') { if (inPoly(w.poly, x, y) && !w.holes.some(h => inPoly(h.poly, x, y))) out.push(w.z) }
      else if (w.k === 'slope') {
        const dx = x - w.a[0], dy = y - w.a[1], t = (dx * w.ux + dy * w.uy) / w.len, o = -dx * w.uy + dy * w.ux
        if (t >= -0.02 && t <= 1.02 && Math.abs(o) <= w.hw + 0.05) out.push(w.a[2] + (w.b[2] - w.a[2]) * Math.max(0, Math.min(1, t)))
      } else if (w.k === 'arc') {
        const dx = x - w.c[0], dy = y - w.c[1], r = Math.hypot(dx, dy), ang = Math.atan2(dx, -dy)
        if (r >= w.r0 && r <= w.r1 && ang >= -0.01 && ang <= Math.PI / 2 + 0.01) out.push(w.z0 + (w.z1 - w.z0) * Math.max(0, Math.min(1, ang / (Math.PI / 2))))
      }
    }
    return out
  }
  function blocked(x, y, z) { for (const b of BLOCK) if (x > b.x0 - 0.25 && x < b.x1 + 0.25 && y > b.y0 - 0.25 && y < b.y1 + 0.25 && b.z0 < z + 1.5 && b.z1 > z + 0.4) return true; return false }
  function floorNear(x, y, z, tol = 0.45) {
    if (blocked(x, y, z)) return null
    let best = null
    for (const f of floorsAt(x, y)) if (Math.abs(f - z) <= tol && (best == null || Math.abs(f - z) < Math.abs(best - z))) best = f
    return best
  }

  // ------------------------------------------------------------ build for a track
  const BASE_STOPS = [
    { at: 0, head: 243, headN: 240, pitch: 1, title: 'Downtown 1, front car', short: 'Front car, out the IRT SUBWAY door', text: 'Ride the front car of a downtown 1 and leave by its rear doors. Walk through the doorway under the painted IRT SUBWAY arch, in the wall behind you as you face the train.', note: 'From a 2 or 3, ride car 4 or the back of car 3, take the island’s south stair down and climb three steps to the same fare control. The latest dated photo of the doorway is from June 2025. Columns are drawn at an assumed spacing†.', labels: ['l_door123', 'l_train1'] },
    { at: 4, head: 270, pitch: -22, title: 'Stair down', short: 'Down one flight, toward 32nd St', text: 'Turn left inside the doorway and go down one flight of stairs, toward 32nd St.', note: 'The stair is 4.7 feet wide. A second stair beside it has been closed since the 1980s.', labels: [] },
    { at: 8, head: 270, pitch: -6, title: 'Turnstiles, then right', short: 'Through R135, right, down the ramp', text: 'Go through the turnstiles heading south, then turn right and follow the short ramp gently down into the Hilton Passageway.', note: 'There are six turnstiles and a gate. The passage on the left is where riders from the 2 and 3 come up three steps. The “Entry 1 2 3” sign and the departures board face the platform side. No current hours are posted†. The last photo is from August 2023. How far the ramp drops is not published. Sign wording here and in the passage is illustrative†.', labels: ['l_turn', 'l_backs', 'l_23'] },
    { at: 13, head: 196, headN: 189, pitch: -2, title: 'Hilton Passageway', short: 'West 45 m to the left-hand opening', text: 'Walk straight west about 45 meters (150 feet), to the opening on your left.', note: 'The openings on the right lead north into the LIRR Concourse, with its yellow track signs. Shop positions on this level come from the 2022 NJ Transit directory and a 2023 map entry†. Ceiling heights and columns are drawn at an assumed spacing†. The poster cases and the wording of the overhead signs are illustrative†.', labels: ['l_left', 'l_hudson'] },
  ]
  // the route starts a few meters up the platform, so the station tablets by the doorway read at a normal size
  const ROUTE0 = [261.4, 118.6, 7.0] // just off the front car's rear doors, turned round to face the doorway
  function setup(t) {
    track = t
    const G = generate(t)
    if (root) { scene.remove(root); root.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose() } }) }
    const b = buildScene(G)
    root = b.grp; scene.add(root); pickMeshes = b.meshes; WALK = b.walk; BLOCK = b.block; MAP = b.mapPolys
    R = [ROUTE0].concat(D.route.slice(1, 17)).concat(G.tail)
    cum = [0]
    for (let i = 1; i < R.length; i++) cum.push(cum[i - 1] + Math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1], R[i][2] - R[i - 1][2]))
    total = cum[cum.length - 1]
    root.add(routeArrows())
    const off = 18, link = Math.ceil(t / 2) === 6
    const defs = BASE_STOPS.map(s => ({ ...s, at: s.at })).concat([
      { at: off - 1 + G.i5, head: 270, pitch: link ? -2 : 3, ...G.s5, labels: link ? ['l_door', 'l_steps'] : ['l_1112', 'l_steps'] },
      { at: off - 1 + G.i6, head: G.head6, headN: G.head6N, pitch: -3, ...G.s6, labels: ['l_door'] },
      { at: off - 1 + G.i7, head: G.head7, pitch: -2, ...G.s7, labels: ['l_trk', 'l_front'] },
    ])
    defs[0].at = 0
    stops = defs.map(s => ({ ...s, s: cum[s.at] }))
    const labs = D.labels.map(l => l.id === 'l_door' ? { ...l, id: 'l_door123' } : l.id === 'l_steps' ? { ...l, at: [201.5, 70.0, 3.85] } : l.id === 'l_turn' ? { ...l, at: [254.3, 91.0, 4.6] } : l).concat(G.labels, [
      { id: 'l_1112', at: [196.2, 80, 4.7], t: 'Tracks 11 and 12', s: 'both doors' },
      { id: 'l_board', at: [200, 57.6, 8.2], t: 'Departure board', s: '' },
      { id: 'l_backs', at: [252.9, 91.0, 5.36], t: 'Back of the departures board', s: 'and the Entry 1 2 3 sign' },
      { id: 'l_pret', at: [233.5, 82.0, 4.4], t: 'Pret†', s: '' },
      { id: 'l_train1', at: [262.2, 106.5, 9.3], t: 'Downtown 1', s: 'front car' },
      { id: 'l_hudson', at: [190, 96, 4.0], t: 'LIRR Concourse', s: 'tracks 13–21' },
    ])
    LAB = Object.fromEntries(labs.map(l => [l.id, l]))
    buildMap()
    trackSel.value = String(t)
    triCount = b.tris
  }
  let triCount = 0

  // floor arrows along the route, every 2.4 m: they show the turns the captions describe
  function routeArrows() {
    const pts = [], ARW = 0.42
    for (let s = 1.2; s < total - 0.5; s += 2.4) {
      const p = posAt(s), a = posAt(s - 0.4), b = posAt(s + 0.4)
      let dx = b[0] - a[0], dy = b[1] - a[1]; const L = Math.hypot(dx, dy); if (L < 0.05) continue
      dx /= L; dy /= L
      const rate = (b[2] - a[2]) / (L || 1), z = p[2] + 0.035
      const at = (f, sd) => V3(p[0] + dx * f * ARW + -dy * sd * ARW, p[1] + dy * f * ARW + dx * sd * ARW, z + rate * f * ARW)
      const tip = at(1, 0), l = at(-0.6, 0.85), r = at(-0.6, -0.85), n = at(-0.1, 0)
      pts.push(tip, l, n, tip, n, r)
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts)
    const m = new THREE.MeshBasicMaterial({ color: '#d8651f', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false
    return mesh
  }

  // ------------------------------------------------------------ route helpers
  function posAt(s) {
    s = Math.max(0, Math.min(total, s))
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++
    const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), a = R[i - 1], b = R[i]
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])]
  }
  const hd = st => cam.aspect < 1 && st.headN != null ? st.headN : st.head
  // phones in portrait: each stop looks about 5 degrees lower, so its signs sit in the upper middle, not under a band of ceiling
  const hp = st => cam.aspect < 1 ? st.pitch - 2 : st.pitch
  const angDiff = (a, b) => { let d = b - a; while (d > 180) d -= 360; while (d < -180) d += 360; return d }
  function viewAt(s) {
    const p = posAt(s), q = posAt(Math.min(total, s + 2.6))
    let head, pitch = 0
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.2) { head = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI; pitch = Math.atan2(q[2] - p[2], Math.hypot(q[0] - p[0], q[1] - p[1])) * 180 / Math.PI * 0.6 }
    else { const r = posAt(s - 2.6); head = Math.atan2(p[1] - r[1], p[0] - r[0]) * 180 / Math.PI }
    for (const st of stops) {
      const d = Math.abs(s - st.s)
      if (d < 5) { const w = Math.pow(1 - d / 5, 2); head = head + angDiff(head, hd(st)) * w; pitch = pitch + (hp(st) - pitch) * w }
    }
    return { p, head, pitch }
  }
  function lvlAt(p) {
    const [x, y, z] = p
    if (z < 1) return 'plat'
    if (z > 6.2) { if (x > 254 && y > 95) return 'sub'; if (x < 147) return 'up8'; if (y > 75.2 || x > 228 && y > 24) return 'upc'; return 'hall' }
    if (z > 3.9) return x > 244 ? 'r135' : 'pit'
    if (x > 244) return 'r135'
    if (y > 90.5 || (x > 121 && x < 138 && y > 90)) return 'lirr'
    return 'A'
  }

  // ------------------------------------------------------------ minimap: a window that follows the walker
  const MMW = coarse ? 132 : 200, MMH = coarse ? 112 : 150, MMS = coarse ? 0.9 : 1.15 // px per meter
  mapSvg.setAttribute('width', MMW); mapSvg.setAttribute('height', MMH)
  let mmLvl = null, mmG = null
  // hall names on the minimap: [name, x, y, family]
  const MAP_NAMES = [['Hilton Passageway', 170, 86, 'A'], ['LIRR Concourse', 168, 160, 'A'], ['NJT pit', 200, 40, 'pit'], ['NJT ticket hall', 215, 30, 'up'], ['Exit Concourse', 66, 100, 'A'], ['R135', 251, 79, 'A'], ['8th Ave Concourse', 95, 95, 'up'], ['1 2 3', 266, 150, 'sub'], ['Tracks', 120, 40, 'plat']]
  function buildMap() {
    const pts = P => P.map(p => `${p[0].toFixed(1)},${(-p[1]).toFixed(1)}`).join(' ')
    const path = (poly, holes) => 'M' + [poly].concat(holes || []).map(P => P.map(p => `${p[0].toFixed(1)},${(-p[1]).toFixed(1)}`).join('L')).join('ZM') + 'Z'
    mapSvg.innerHTML = `<g class="w"><g class="rooms">${MAP.map((r, i) => `<path data-i="${i}" d="${path(r.poly, r.holes)}" fill-rule="evenodd" stroke="#7d786f" vector-effect="non-scaling-stroke" stroke-width=".6"/>`).join('')}</g>
      <polyline points="${pts(R)}" fill="none" stroke="#d8651f" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <g class="hn">${MAP_NAMES.map(n => `<text data-l="${n[3]}" x="${n[1]}" y="${-n[2]}" font-size="${11 / MMS}" text-anchor="middle" fill="#55514a">${n[0]}</text>`).join('')}</g>
      <path class="cone" fill="rgba(0,0,0,.18)" stroke="none"/><circle class="me" fill="#000" stroke="#fff" stroke-width="1.5" vector-effect="non-scaling-stroke"/></g>
      <rect x="0" y="0" width="${MMW - 28}" height="18" fill="rgba(247,245,240,.94)"/><text class="lv" x="6" y="13" font-size="11" font-weight="700"></text>
      <g transform="translate(10,${MMH - 24})"><path d="M0,-7 L-4,3 L0,1 L4,3 Z" fill="#000"/><text y="15" font-size="11" text-anchor="middle" font-weight="700">N</text></g>
      <g transform="translate(24,${MMH - 7})"><line x1="0" x2="${20 * MMS}" y1="0" y2="0" stroke="#000"/><line x1="0" x2="0" y1="-3" y2="3" stroke="#000"/><line x1="${20 * MMS}" x2="${20 * MMS}" y1="-3" y2="3" stroke="#000"/><text x="${20 * MMS + 4}" y="4" font-size="11">20 m</text></g>`
    mmG = mapSvg.querySelector('.w')
    mmLvl = null
  }
  function drawMap(p, h0) {
    if (mapBox.classList.contains('shut') || !mmG) return
    const lv = lvlAt(p), fam = FAMILY[lv]
    if (lv !== mmLvl) {
      mmLvl = lv
      mapSvg.querySelectorAll('.rooms path').forEach((e, i) => { const on = FAMILY[MAP[i].lvl] === fam; e.setAttribute('fill', on ? '#d9d3c6' : '#f1eee7'); e.setAttribute('stroke-opacity', on ? 1 : 0.35); e.setAttribute('fill-opacity', on ? 1 : 0.6) })
      if (fam) { const g = mapSvg.querySelector('.rooms'); [...g.children].filter((e, i) => FAMILY[MAP[i].lvl] === fam).forEach(e => g.appendChild(e)) }
      mapSvg.querySelector('.lv').textContent = (coarse ? SHORT_LEVEL[lv] : null) || LEVEL_NAME[lv] || ''
      mapSvg.querySelectorAll('.hn text').forEach(e => { e.style.display = e.dataset.l === fam ? '' : 'none' })
    }
    const cx = p[0], cy = -p[1], h = -h0 * Math.PI / 180, f = 32 * Math.PI / 180, r = 22 / MMS
    mmG.setAttribute('transform', `translate(${MMW / 2},${MMH / 2 + 6}) scale(${MMS}) translate(${-cx},${-cy})`)
    const me = mapSvg.querySelector('.me'); me.setAttribute('cx', cx.toFixed(1)); me.setAttribute('cy', cy.toFixed(1)); me.setAttribute('r', (4 / MMS).toFixed(2))
    // hall names slide along to stay inside the box, and drop out if their hall is far off the map
    mapSvg.querySelectorAll('.hn text').forEach((e, i) => {
      const n = MAP_NAMES[i]; if (e.style.display === 'none' && e.dataset.l === fam) e.style.display = ''
      if (e.dataset.l !== fam) return
      const hw = n[0].length * 3.1 + 3, sx = MMW / 2 + (n[1] - cx) * MMS, sx2 = Math.max(hw, Math.min(MMW - hw, sx))
      e.setAttribute('x', (cx + (sx2 - MMW / 2) / MMS).toFixed(1))
      e.style.visibility = Math.abs(sx2 - sx) > 70 ? 'hidden' : ''
    })
    mapSvg.querySelector('.cone').setAttribute('d', `M${cx},${cy}L${cx + r * Math.cos(h - f)},${cy + r * Math.sin(h - f)}A${r},${r} 0 0,1 ${cx + r * Math.cos(h + f)},${cy + r * Math.sin(h + f)}Z`)
  }

  // ------------------------------------------------------------ labels and stop rings
  let rings = [], ringUsed = false
  function project(x, y, z) {
    const v = V3(x, y, z).project(cam)
    if (v.z > 1 || v.x < -1.05 || v.x > 1.05 || v.y < -1.05 || v.y > 1.05) return null
    return [(v.x + 1) / 2 * wrap.clientWidth, (1 - v.y) / 2 * wrap.clientHeight]
  }
  function drawLabels(moving) {
    const W = wrap.clientWidth, H = wrap.clientHeight
    let out = ''
    const placed = []
    let near = -1, nd = 12 // the nearest stop, within 12 m
    for (let k = 0; k < stops.length; k++) { const q = posAt(stops[k].s), d = Math.hypot(q[0] - pos[0], q[1] - pos[1], q[2] - pos[2]); if (d < nd && Math.abs(q[2] - pos[2]) < 2.2) { nd = d; near = k } }
    rings = []
    let ringOut = ''
    if (!moving) for (let k = 0; k < stops.length; k++) {
      const q = posAt(stops[k].s), d = Math.hypot(q[0] - pos[0], q[1] - pos[1])
      if (d < 3 || d > 60 || Math.abs(q[2] - pos[2]) > 7) continue
      const pr = project(q[0], q[1], q[2] + 0.05); if (!pr || pr[1] > H - 50 || pr[1] < 10) continue
      const to = V3(q[0], q[1], q[2] + 0.05).sub(cam.position), dist = to.length()
      ray.set(cam.position, to.normalize()); ray.far = dist
      const hit = ray.intersectObjects(pickMeshes, false)[0]; ray.far = Infinity
      if (hit && hit.distance < dist - 0.6) continue
      rings.push([pr[0], pr[1], k])
      // a disc on the floor (a 0.6 m circle seen in perspective) with the step number; the first time, a hint
      const disc = []
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, c = project(q[0] + Math.cos(a) * 0.6, q[1] + Math.sin(a) * 0.6, q[2] + 0.04); if (c) disc.push(c[0].toFixed(1) + ',' + c[1].toFixed(1)) }
      const dys = disc.map(d => +d.split(',')[1]), flat = disc.length < 16 || Math.max(...dys) - Math.min(...dys) < 9
      if (!flat) ringOut += `<polygon points="${disc.join(' ')}" fill="rgba(255,255,255,.9)" stroke="#000" stroke-width="1.5"/>`
      else ringOut += `<rect x="${(pr[0] - 10).toFixed(1)}" y="${(pr[1] - 9).toFixed(1)}" width="20" height="18" fill="rgba(255,255,255,.9)" stroke="#000" stroke-width="1.5"/>`
      ringOut += `<text x="${pr[0].toFixed(1)}" y="${(pr[1] + 4).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="700" fill="#000">${k + 1}</text>`
      if (!ringUsed) ringOut += `<text x="${pr[0].toFixed(1)}" y="${(pr[1] + 22).toFixed(1)}" text-anchor="middle" font-size="11" fill="#000">${coarse ? 'Tap' : 'Click'} to go to step ${k + 1}</text>`
    }
    // labels sit off their anchors, with a leader, and never on a sign, a board, another label, the caption or the controls
    if (!moving && near >= 0) {
      const obs = []
      const bx = el => { const r = el.getBoundingClientRect(), w0 = wrap.getBoundingClientRect(); return r.width ? { x0: r.left - w0.left, y0: r.top - w0.top, x1: r.right - w0.left, y1: r.bottom - w0.top } : null }
      for (const e of [nav, mapBox, badge, pad]) { const b = bx(e); if (b) obs.push(b) }
      for (const [rx, ry] of rings) obs.push({ x0: rx - 13, y0: ry - 13, x1: rx + 13, y1: ry + 13 })
      if (opts.avoid) for (const b of opts.avoid()) obs.push(b)
      const signs = []
      for (const sb of SIGNBOX) {
        const dd = Math.hypot(sb.at[0] - pos[0], sb.at[1] - pos[1]); if (dd > 45) continue
        const a = sb.face * Math.PI / 180, ux = -Math.sin(a) * sb.w / 2, uy = Math.cos(a) * sb.w / 2
        const cs = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => project(sb.at[0] + ux * i, sb.at[1] + uy * i, sb.at[2] + j * sb.h / 2))
        if (cs.some(c => !c)) continue
        const xs = cs.map(c => c[0]), ys = cs.map(c => c[1])
        const b = { x0: Math.min(...xs) - 3, y0: Math.min(...ys) - 3, x1: Math.max(...xs) + 3, y1: Math.max(...ys) + 3 }
        if (b.x1 - b.x0 > 6) signs.push(b)
      }
      const hit = (b, list) => list.reduce((acc, q) => acc + Math.max(0, Math.min(b.x1, q.x1) - Math.max(b.x0, q.x0)) * Math.max(0, Math.min(b.y1, q.y1) - Math.max(b.y0, q.y0)), 0)
      let lead = ''
      const small = W < 600, fs = small ? 12 : 12.5
      for (const id of stops[near].labels || []) {
        const l = LAB[id]; if (!l) continue
        const pr = project(...l.at); if (!pr) continue
        const [ax, ay] = pr
        const lt = l.t.replace(/†/g, ''), ls = (l.s || '').replace(/†/g, '')
        const lw = Math.max(lt.length * fs * 0.56, ls.length * 6.2) + 10, lh = ls ? 31 : 17
        const cands = [[0, -lh - 26], [0, 26], [0, -lh - 56], [0, 56], [-lw / 2 - 34, -lh / 2], [lw / 2 + 34, -lh / 2], [0, -lh - 90], [0, 90], [-lw / 2 - 34, -lh - 30], [lw / 2 + 34, -lh - 30]]
        let best = null
        for (const [dx, dy] of cands) {
          const cx = Math.max(lw / 2 + 6, Math.min(W - lw / 2 - 6, ax + dx)), ty = Math.max(6, Math.min(H - lh - 6, ay + dy))
          const b = { x0: cx - lw / 2, y0: ty, x1: cx + lw / 2, y1: ty + lh }
          const cost = hit(b, signs) * 3 + hit(b, placed) * 3 + hit(b, obs) * 2 + Math.hypot(cx - ax, ty + lh / 2 - ay) * 0.4
          if (!best || cost < best.cost) best = { cost, cx, ty, b }
          if (cost < 60) break
        }
        placed.push(best.b)
        const { cx, ty, b } = best
        out += `<text x="${cx.toFixed(1)}" y="${(ty + 13).toFixed(1)}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#1f1f1f">${lt}</text>`
        if (ls) out += `<text x="${cx.toFixed(1)}" y="${(ty + 27).toFixed(1)}" text-anchor="middle" font-size="11" fill="#4a4a4a">${ls}</text>`
        const ex = Math.max(b.x0 + 4, Math.min(b.x1 - 4, ax)), ey = ay < b.y0 ? b.y0 - 2 : ay > b.y1 ? b.y1 + 2 : b.y0 + lh / 2
        const ex2 = ay >= b.y0 && ay <= b.y1 ? (ax < b.x0 ? b.x0 - 2 : b.x1 + 2) : ex
        if (Math.hypot(ex2 - ax, ey - ay) > 8) lead += `M${ax.toFixed(1)},${ay.toFixed(1)}L${ex2.toFixed(1)},${ey.toFixed(1)}`
        out += `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="2.2" fill="#1f1f1f" stroke="#fff" stroke-width="1"/>`
      }
      if (lead) out = `<path d="${lead}" stroke="#1f1f1f" stroke-width="0.9" fill="none" style="stroke-opacity:1"/>` + out
    }
    svg.innerHTML = out + ringOut
  }

  // ------------------------------------------------------------ controls in the view (black, square; built once)
  const mk = (html, title, fn, cls) => { const b = document.createElement('button'); b.innerHTML = html; b.title = title; b.setAttribute('aria-label', title); b.onclick = ev => { ev.stopPropagation(); fn() }; if (cls) b.className = cls; nav.appendChild(b); return b }
  const playB = mk('&#9654;<span class="nm"> Walk it</span>', 'Walk the whole route, pausing at each stop', () => (playing ? stopPlay() : play()))
  let lookB = null, tiltB = null, tiltOn = false, tilt0 = null
  if (coarse) lookB = mk('Look', 'Look up and down by dragging (the page does not scroll inside the view while this is on)', () => { const on = wrap.classList.toggle('look'); lookB.classList.toggle('on', on) })
  if (coarse) { const mv = mk('Move', 'Show the pad to walk', () => { const on = wrap.classList.toggle('padon'); mv.classList.toggle('on', on); if (shown) render() }) }
  if (coarse && 'DeviceOrientationEvent' in window) tiltB = mk('Tilt', 'Look around by turning the phone', () => toggleTilt())
  // the track picker (moved out of the view by the page's stepper)
  const trackSel = document.createElement('select'); trackSel.setAttribute('aria-label', 'Your track')
  for (let n = 1; n <= 12; n++) { const o = document.createElement('option'); o.value = String(n); o.textContent = String(n); trackSel.appendChild(o) }
  trackSel.onchange = () => setTrack(+trackSel.value)
  const tl = document.createElement('span'); tl.className = 'lab'; tl.textContent = 'Track'; nav.appendChild(tl); nav.appendChild(trackSel)

  // ------------------------------------------------------------ state, loop
  let pos = [0, 0, 0], head = 0, pitch = 0, sNow = 0, idx = 0, tw = null, dtw = null, offRoute = false
  let playing = false, playTimer = null, shown = false, running = false, lastT = 0
  const keys = new Set(), stick = { x: 0, y: 0, on: false }
  function placeCam() {
    cam.position.copy(V3(pos[0], pos[1], pos[2] + EYE))
    const h = head * Math.PI / 180, e = pitch * Math.PI / 180
    cam.lookAt(cam.position.clone().add(new THREE.Vector3(Math.cos(h) * Math.cos(e), Math.sin(e), -Math.sin(h) * Math.cos(e))))
    lamp.position.copy(cam.position)
  }
  // off the route: tell the page (its stepper shows where the walker is) until a step is chosen again
  let roamKey = ''
  function roamCheck() {
    if (!opts.onRoam || !stops.length || tw || dtw) return
    const q = posAt(stops[idx].s), far = offRoute && Math.hypot(q[0] - pos[0], q[1] - pos[1], (q[2] - pos[2]) * 2) > 10
    const key = far ? 'r:' + lvlAt(pos) : ''
    if (key === roamKey) return
    roamKey = key
    opts.onRoam(far ? { level: LEVEL_NAME[lvlAt(pos)], step: idx } : null, idx, stops[idx], stops.length)
  }
  function render(moving) {
    placeCam()
    renderer.render(scene, cam)
    drawMap(pos, head)
    drawLabels(moving)
    roamCheck()
  }
  function hint() { if (!badge.classList.contains('gone')) badge.classList.add('gone') }
  const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
  function step(fw, st, turn, dt, fast) {
    head += turn * 80 * dt
    if (!fw && !st) return
    const spd = (fast ? 7 : 3.2) * dt, h = head * Math.PI / 180
    const vx = (Math.cos(h) * fw + Math.sin(h) * st) * spd, vy = (Math.sin(h) * fw - Math.cos(h) * st) * spd
    for (const [ax, ay] of [[vx, vy], [vx, 0], [0, vy]]) {
      const z = floorNear(pos[0] + ax, pos[1] + ay, pos[2])
      if (z != null) { pos = [pos[0] + ax, pos[1] + ay, z]; offRoute = true; break }
    }
  }
  function frame(now) {
    running = false
    if (!shown) return
    const dt = Math.min(0.05, (now - (lastT || now)) / 1000); lastT = now
    if (tw) {
      const k = Math.min(1, (now - tw.t0) / tw.dur), e = ease(k)
      sNow = tw.a + (tw.b - tw.a) * e
      const v = viewAt(sNow)
      pos = v.p; head = v.head + tw.oh * (1 - e); pitch = v.pitch + tw.op * (1 - e)
      if (k >= 1) { tw = null; sNow = stops[idx].s; offRoute = false; arrived() }
    } else if (dtw) {
      const k = Math.min(1, (now - dtw.t0) / dtw.dur), e = ease(k)
      pos = dtw.p0.map((v, i) => v + (dtw.p1[i] - v) * e)
      head = dtw.h0 + dtw.dh * e; pitch = dtw.q0 + (dtw.q1 - dtw.q0) * e
      if (k >= 1) { const d = dtw; dtw = null; if (d.stop != null) { sNow = stops[d.stop].s; offRoute = false; arrived() } }
    } else if (stick.on) {
      step(-stick.y, 0, -stick.x * 0.9, dt, Math.abs(stick.y) > 0.92)
    } else if (keys.size) {
      const turn = (keys.has('arrowleft') || keys.has('q') ? 1 : 0) - (keys.has('arrowright') || keys.has('e') ? 1 : 0)
      const fw = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0)
      const st = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0)
      step(fw, st, turn, dt, keys.has('shift'))
    }
    render(!!(tw || dtw || stick.on || keys.size))
    if (tw || dtw || keys.size || tiltOn || stick.on) kick()
    else if (wasMoving) { wasMoving = false; render(false) }
    wasMoving = !!(tw || dtw || keys.size || stick.on)
  }
  let wasMoving = false
  function kick() { if (!running) { running = true; requestAnimationFrame(frame) } }
  function arrived() {
    if (opts.onStop) opts.onStop(idx, stops[idx], stops.length)
    if (playing) { clearTimeout(playTimer); playTimer = setTimeout(() => { if (!playing) return; if (idx < stops.length - 1) go(idx + 1, false, true); else stopPlay() }, 2800) }
    if (shown) render()
  }
  function directTo(p1, h1, q1, stop, dur) {
    tw = null; lastT = 0
    dtw = { t0: performance.now(), dur, p0: pos.slice(), p1, h0: head, dh: angDiff(head, h1), q0: pitch, q1, stop }
    kick()
  }
  function go(k, instant, fromPlay) {
    if (!fromPlay) stopPlay()
    k = Math.max(0, Math.min(stops.length - 1, k)); idx = k
    const st = stops[k], b = st.s
    if (instant) { tw = dtw = null; sNow = b; offRoute = false; pos = posAt(b); head = hd(st); pitch = hp(st); arrived(); return }
    if (opts.onStop) opts.onStop(k, st, stops.length, true)
    if (offRoute || Math.abs(b - sNow) < 0.01) {
      const p1 = posAt(b), d = Math.hypot(p1[0] - pos[0], p1[1] - pos[1], p1[2] - pos[2])
      if (d > 40) { tw = dtw = null; sNow = b; offRoute = false; pos = p1; head = hd(st); pitch = hp(st); arrived(); return }
      directTo(p1, hd(st), hp(st), k, Math.max(650, Math.min(2200, d / 5.5 * 1000)))
      return
    }
    const v = viewAt(sNow)
    dtw = null; lastT = 0
    tw = { t0: performance.now(), a: sNow, b, dur: Math.max(1200, Math.min(2600, Math.abs(b - sNow) / 5.5 * 1000)), oh: angDiff(v.head, head), op: pitch - v.pitch }
    kick()
  }
  function next() { if (idx < stops.length - 1) { go(idx + 1); return true } return false }
  function prev() { if (idx > 0) { go(idx - 1); return true } return false }
  function play() { playing = true; playB.classList.add('on'); if (idx >= stops.length - 1) go(0, true, true); go(idx + 1, false, true) }
  function stopPlay() { playing = false; clearTimeout(playTimer); playB.classList.remove('on') }
  function setTrack(t) {
    t = Math.max(1, Math.min(12, t | 0)); if (t === track) return
    stopPlay(); tw = dtw = null
    setup(t)
    if (opts.onTrack) opts.onTrack(t)
    if (idx >= 4 || offRoute) go(idx, true)
    else if (shown) render()
  }

  // ------------------------------------------------------------ looking and walking
  let drag = null
  const cv = renderer.domElement
  cv.addEventListener('pointerdown', ev => {
    if (ev.button > 0) return
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: ev.clientX, y0: ev.clientY, t: performance.now(), moved: false, touch: ev.pointerType === 'touch' }
    if (!drag.touch) wrap.focus({ preventScroll: true })
  })
  cv.addEventListener('pointermove', ev => {
    if (!drag || ev.pointerId !== drag.id) return
    const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y
    if (!drag.moved && Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) > 6) { drag.moved = true; wrap.classList.add('drag'); hint(); try { cv.setPointerCapture(ev.pointerId) } catch (e) { void e } }
    if (!drag.moved) return
    drag.x = ev.clientX; drag.y = ev.clientY
    if (tw || dtw) { tw = null; dtw = null; stopPlay() }
    const k = drag.touch ? 0.3 : 0.25
    head += dx * k
    // one finger on a phone: sideways looks around and up-down scrolls the page, unless "Look" is on
    if (!drag.touch || wrap.classList.contains('look') || stage.classList.contains('grab')) pitch = Math.max(-60, Math.min(60, pitch + dy * k))
    if (!running) render(true)
  })
  const endDrag = (ev, cancel) => {
    if (!drag || ev.pointerId !== drag.id) return
    const d = drag; drag = null; wrap.classList.remove('drag')
    if (d.moved) { render(false); return }
    if (cancel || performance.now() - d.t > 600) return
    const r = cv.getBoundingClientRect()
    tap(ev.clientX - r.left, ev.clientY - r.top)
  }
  cv.addEventListener('pointerup', ev => endDrag(ev, false))
  cv.addEventListener('pointercancel', ev => endDrag(ev, true))
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2()
  function tap(sx, sy) {
    hint()
    for (const [rx, ry, k] of rings) if (Math.hypot(rx - sx, ry - sy) < 22) { ringUsed = true; go(k); return }
    ndc.set(sx / wrap.clientWidth * 2 - 1, -sy / wrap.clientHeight * 2 + 1)
    placeCam(); ray.setFromCamera(ndc, cam)
    const hit = ray.intersectObjects(pickMeshes, false)[0]
    if (!hit) return
    const fx = hit.point.x, fy = -hit.point.z, fz = hit.point.y
    const z = floorNear(fx, fy, fz, 0.3)
    if (z == null || Math.hypot(fx - pos[0], fy - pos[1]) > 60 || Math.abs(z - pos[2]) > 8.5) return
    stopPlay()
    const h1 = Math.atan2(fy - pos[1], fx - pos[0]) * 180 / Math.PI
    const d = Math.hypot(fx - pos[0], fy - pos[1], z - pos[2])
    directTo([fx, fy, z], Math.hypot(fx - pos[0], fy - pos[1]) > 0.5 ? h1 : head, Math.max(-12, Math.min(12, pitch)), null, Math.max(500, Math.min(6000, d / 4 * 1000)))
    offRoute = true
  }
  // the walk pad (phones): up and down walk, sideways turns; the page never scrolls from the pad
  let padId = null
  const padMove = ev => {
    const r = pad.getBoundingClientRect(), R2 = r.width / 2
    let x = (ev.clientX - r.left - R2) / R2, y = (ev.clientY - r.top - R2) / R2
    x = Math.max(-1, Math.min(1, x)); y = Math.max(-1, Math.min(1, y))
    stick.x = Math.abs(x) < 0.15 ? 0 : x; stick.y = Math.abs(y) < 0.15 ? 0 : y
    knob.style.transform = `translate(${x * (R2 - 16)}px,${y * (R2 - 16)}px)`
  }
  pad.addEventListener('pointerdown', ev => { ev.preventDefault(); padId = ev.pointerId; try { pad.setPointerCapture(ev.pointerId) } catch (e) { void e } stick.on = true; hint(); if (tw || dtw) { tw = dtw = null; stopPlay() } lastT = 0; padMove(ev); kick() })
  pad.addEventListener('pointermove', ev => { if (ev.pointerId === padId) padMove(ev) })
  const padEnd = ev => { if (ev.pointerId !== padId) return; padId = null; stick.on = false; stick.x = stick.y = 0; knob.style.transform = '' }
  pad.addEventListener('pointerup', padEnd); pad.addEventListener('pointercancel', padEnd)
  let hover = false
  wrap.addEventListener('pointerenter', () => { hover = true })
  wrap.addEventListener('pointerleave', () => { hover = false })
  const KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'])
  window.addEventListener('keydown', ev => {
    if (!shown) return
    if (ev.target && /^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) return
    const k = ev.key.toLowerCase()
    if (!KEYS.has(k)) return
    // letters work while the pointer is over the view; the arrow keys only once the view has focus (a click), so
    // they never take over scrolling the page
    const focused = document.activeElement === wrap
    if (!(focused || (hover && !k.startsWith('arrow')))) return
    ev.preventDefault(); hint()
    if (k !== 'shift' && (tw || dtw)) { tw = dtw = null; stopPlay() }
    if (!keys.size) lastT = 0
    keys.add(k); kick()
  })
  window.addEventListener('keyup', ev => { keys.delete(ev.key.toLowerCase()) })
  window.addEventListener('blur', () => keys.clear())
  function onOrient(ev) {
    if (ev.alpha == null) return
    if (!tilt0) tilt0 = { a: ev.alpha, h: head }
    head = tilt0.h + angDiff(tilt0.a, ev.alpha)
    pitch = Math.max(-60, Math.min(60, (ev.beta || 0) - 90))
    tw = dtw = null
    kick()
  }
  async function toggleTilt() {
    if (tiltOn) { window.removeEventListener('deviceorientation', onOrient); tiltOn = false; tiltB.classList.remove('on'); return }
    try { if (typeof DeviceOrientationEvent.requestPermission === 'function' && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return } catch (e) { return }
    tilt0 = null; tiltOn = true; tiltB.classList.add('on'); window.addEventListener('deviceorientation', onOrient)
  }

  function resize() {
    const W = wrap.clientWidth || stage.clientWidth, H = wrap.clientHeight || stage.clientHeight
    if (!W || !H) return
    renderer.setSize(W, H); svg.setAttribute('width', W); svg.setAttribute('height', H)
    cam.aspect = W / H; cam.fov = W / H < 1 ? 76 : Math.min(64, 2 * Math.atan(Math.tan(42 * Math.PI / 180) / (W / H)) * 180 / Math.PI); cam.updateProjectionMatrix()
    if (shown) render()
  }
  new ResizeObserver(resize).observe(stage)
  setup(track)
  // stop rendering while the figure is off screen
  const vis = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && shown) render() })
  vis.observe(wrap)
  function show() { if (shown) return; shown = true; wrap.style.display = 'block'; resize(); go(idx, true); setTimeout(hint, 4000) }
  function hide() { shown = false; stopPlay(); tw = dtw = null; keys.clear(); if (tiltOn) toggleTilt(); wrap.style.display = 'none' }
  return {
    show, hide, go, next, prev, play, stopPlay, setTrack, trackSelect: trackSel,
    get stops() { return stops }, get index() { return idx }, get count() { return stops.length }, get busy() { return !!(tw || dtw) },
    get shown() { return shown }, get roaming() { return !!roamKey }, get track() { return track }, get view() { return { pos: pos.slice(), head, pitch } },
    set view(v) { if (v.pos) pos = v.pos.slice(); if (v.head != null) head = v.head; if (v.pitch != null) pitch = v.pitch; offRoute = true; if (shown) render() },
    info() { render(); const i = renderer.info.render; return { calls: i.calls, triangles: i.triangles, built: triCount, dpr: renderer.getPixelRatio(), level: lvlAt(pos) } },
  }
}
