// Penn Station explore mode. A three.js cutaway built from the files in data/.
// Mounts into div#explore and builds itself the first time that div scrolls into view.
// Frame: prep/frame.md. Frame (x east, y north, z m NAVD88) maps to three.js (x, z - ZS, -y).
// Everything below the street sits in one group whose y scale is the depth exaggeration.

// three.js and its addons are vendored in vendor/ and loaded only when the div scrolls into view.
import { addHudson, HUDSON_CAMS } from './hudson.js'
let THREE, OrbitControls, GLTFLoader, LineSegments2, LineSegmentsGeometry, LineMaterial, mergeGeometries
async function loadThree() {
  const v = f => import(new URL('./vendor/' + f, import.meta.url).href)
  const m = await Promise.all(['three.module.min.js', 'OrbitControls.js', 'GLTFLoader.js', 'LineSegments2.js', 'LineSegmentsGeometry.js', 'LineMaterial.js', 'BufferGeometryUtils.js'].map(v))
  THREE = m[0]; OrbitControls = m[1].OrbitControls; GLTFLoader = m[2].GLTFLoader; LineSegments2 = m[3].LineSegments2
  LineSegmentsGeometry = m[4].LineSegmentsGeometry; LineMaterial = m[5].LineMaterial; mergeGeometries = m[6].mergeGeometries
}

const BASE = new URL('.', import.meta.url).href
const ZS = 9.7 // street datum, m NAVD88 (8th Ave & 31st St)
const FT_M = 0.3048
// INDEX N2: Level A (lower) 3.0 from the GPP spot elevation; the upper hall (6.5 ± 1.0) and the pit (5.0 ± 0.7) are estimates.
// The upper hall is 7.0 here and in walk3d.json, the same in both views: the walk needs 2.4 m of headroom where the hall floor covers the pit's ends.
const LV = { upper: 7.0, mezz: 4.6, lower: 3.0, moynihan: 9.7, platform: -1.1, rail: -2.3 }
const CLEVEL = {
  main: 'upper', main_link: 'upper', njt7: 'upper', moynihan: 'moynihan',
  wec: 'lower', mezz: 'mezz', njtlink: 'lower', exit: 'lower', central: 'lower', hilton: 'lower', lirr: 'lower', lirr_block: 'lower',
}

// One palette for both views (palette.js): orange = NJ Transit, green = LIRR,
// brown = West End Concourse and Moynihan, gray-beige = 8th Ave and Exit Concourses.
const PAL = window.PENN_PALETTE || {}
// the house stair, escalator and elevator icons, the same as on the plans (concourse.js glyph)
const ICON = {
  stair: '<svg class="ic" width="13" height="13" viewBox="0 0 13 13"><rect x=".5" y=".5" width="12" height="12" fill="#fff" stroke="#000"/><path d="M2.5,10.5H5V8H7.5V5.5H10V3" fill="none" stroke="#000" stroke-width="1.3"/></svg>',
  esc: '<svg class="ic" width="13" height="13" viewBox="0 0 13 13"><rect x=".5" y=".5" width="12" height="12" fill="#222" stroke="#222"/><path d="M2,10.5H4.2L8.8,3.5H11" fill="none" stroke="#fff" stroke-width="1.6"/></svg>',
  elev: '<svg class="ic" width="13" height="13" viewBox="0 0 13 13"><rect x=".5" y=".5" width="12" height="12" fill="#fff" stroke="#000"/><path d="M6.5,2L4,5H9Z M6.5,11L4,8H9Z" fill="#000"/></svg>',
}
const C = {
  paper: '#f7f5f0', ink: '#1f1f1f', ink2: '#5a5a5a', ink3: '#9a9a9a',
  ground: '#ece8df', street: '#dcd7cc', cut: '#e3dccd', pit: '#e9e4d9',
  bldg: '#c3c8cf', bldgEdge: '#6f6a60', water: '#d3e1ea', waterEdge: '#8faabd',
  njt: PAL.njt || '#d8651f', njtMid: PAL.njtMid || '#e8955f', njtLight: PAL.njtLight || '#f2c4a3',
  amtrak: '#5a6f86',
  lirr: PAL.lirr || '#5d7f3e', lirrLight: PAL.lirrLight || '#bccdaa',
  west: PAL.west || '#8a6d3b', westMid: PAL.westMid || '#c9b48a',
  neutral: PAL.neutral || '#8f8470', neutralMid: PAL.neutralMid || '#bdb4a1',
  shared: PAL.shared || '#eba77a',
  highline: PAL.highline || '#5b7a4a', sub: '#4a4a4a',
}
const CONC_FILL = {
  njt7: C.njt, mezz: '#8c3a0c', njtlink: C.njt, main: C.neutralMid, main_link: C.neutralMid,
  exit: C.neutralMid, hilton: C.neutralMid, central: C.lirrLight,
  lirr: C.lirrLight, lirr_block: C.lirrLight, wec: C.westMid, moynihan: C.westMid,
}
const CONC_COLOR = {
  njt7: C.njt, mezz: C.njt, njtlink: C.njt, main: C.neutral, main_link: C.neutral,
  exit: C.neutral, hilton: C.neutral, central: C.lirr,
  lirr: C.lirr, lirr_block: C.lirr, wec: C.west, moynihan: C.west,
}
const SHORT = {
  main: '8th Ave Concourse', main_link: 'upper corridor', njt7: 'NJ Transit 7th Ave Concourse', mezz: 'NJT mezzanine', njtlink: 'NJ Transit lower link',
  exit: 'Exit Concourse', hilton: 'Hilton Passageway', central: 'Central Corridor', lirr: 'LIRR Concourse',
  lirr_block: 'LIRR ticketing block', wec: 'West End Concourse', moynihan: 'Moynihan Train Hall',
}
// Platform groups by who uses their tracks (layout.json tracks.usage; wiki split, footnoted).
function platGroup(id) { return id <= 2 ? 'njt' : id <= 6 ? 'amnjt' : id <= 8 ? 'all' : 'lirr' }
const PLAT_COLOR = { njt: C.njt, amnjt: C.njtMid, all: C.njtLight, lirr: C.lirrLight }
const PLAT_NEUTRAL = '#a9a59c'
function trackGroup(r) { return r <= 4 ? 'njt' : r <= 12 ? 'amnjt' : r <= 16 ? 'all' : 'lirr' }
const TRACK_COLOR = { njt: C.njt, amnjt: C.njt, all: C.shared, lirr: C.lirr }

// ------------------------------------------------------------------ scenes
// cam: target [x, y, z NAVD88], az (deg, 0 = camera due south looking north, + = camera moves east),
// el (deg above horizon), span (visible width in m). op: layer opacities. ve: depth exaggeration.
const OP_BASE = {
  bldg: 1, bldgPenn: 1, ground: 0.92, streets: 1, water: 1, conc: 1, plat: 1, tracks: 1, throat: 1,
  tunnels: 1, sub: 1, conns: 1, exits: 1, highline: 1, train: 0, bus: 0,
  hudson: 0, hudsonGw: 0, hudsonWater: 0, hudsonCtx: 0, hudsonPlan: 0, hudsonRulerNJ: 0, uc: 0, ucBed: 0, ucWater: 0, ucLand: 0, ucShore: 0,
}
const SCENES = [
  {
    id: 'street', title: 'Street',
    cam: { target: [-230, 60, 20], az: 20, el: 36, span: 1300 }, ve: 3,
    camP: { target: [40, 70, 20], az: 30, el: 50, span: 900 },
    // phones: look west along the island so Penn, Moynihan, Hudson Yards and the High Line stack up the screen
    camN: { target: [-110, 70, 20], az: 78, el: 46, span: 660 },
    op: { bldg: 0.35, bldgPenn: 0.85, conns: 0.3, exits: 0.6, box: 1 },
    text: 'Penn Station is a box under Madison Square Garden, one long block from 8th Ave to 7th Ave and two short blocks from 31st St to 33rd St. Moynihan Train Hall is across 8th Ave in the Farley Building. The tracks run east-west under both and leave west toward New Jersey.',
    labels: 'street',
  },
  {
    id: 'subway', title: 'Subway',
    cam: { target: [40, 160, -8], az: 18, el: 32, span: 700 }, ve: 3,
    op: { bldg: 0.12, bldgPenn: 0.06, conns: 0.2, plat: 0.5, tracks: 0.45, conc: 0.7, ground: 0.35, streets: 0.35, exits: 0 },
    camP: { target: [130, 150, -8], az: 30, el: 48, span: 560 },
    text: 'The 1 2 3 stops under 7th Ave at the east end of the station, about 15 feet below the street. A passage at the south end of its platforms opens onto the Hilton Passageway, on Penn Station’s lower level, about 30 feet down. That is the way to NJ Transit.',
    labels: 'subway',
    note: 'Subway stairs are dashed. The A/C/E under 8th Ave is drawn in gray for context; its depth is not published.',
  },
  {
    id: 'concourse', title: 'Concourses',
    cam: { target: [-30, 95, 3], az: 20, el: 27, span: 620 }, ve: 3,
    camP: { target: [60, 80, 3], az: 30, el: 50, span: 460 },
    platNeutral: true,
    op: { bldg: 0.06, bldgPenn: 0.03, conns: 0.25, sub: 0.3, plat: 0.35, tracks: 0.4, ground: 0.28, streets: 0.28, conc: 1.25, exits: 0 },
    text: 'Above the platforms are two main levels and NJ Transit’s half-level mezzanine. The upper level holds the 8th Ave Concourse and the NJ Transit 7th Ave Concourse. The lower level holds the Exit, LIRR and West End Concourses and the Hilton Passageway. The NJ Transit mezzanine, called the pit, sits a few steps above the lower level. Moynihan Train Hall is at street level, west of 8th Ave.',
    labels: 'concourse',
    note: 'Level A, the lower level, is about 30 ft below the street (GPP drawing). The upper level and the NJ Transit mezzanine are estimates†.',
  },
  {
    id: 'stairs', title: 'Stairs',
    cam: { target: [40, 70, 0], az: 10, el: 26, span: 620 }, ve: 3,
    camP: { target: [60, 70, 0], az: 12, el: 30, span: 460 },
    platNeutral: true,
    op: { bldg: 0.03, bldgPenn: 0.02, sub: 0.1, conc: 0.42, plat: 0.28, tracks: 0.3, ground: 0.12, streets: 0.12, exits: 0 },
    connColor: true,
    text: 'Each concourse reaches only some platforms. The NJ Transit 7th Ave Concourse reaches tracks 1 to 12. The 8th Ave Concourse reaches 3 to 17. The Exit Concourse, one level down, reaches all 21. Moynihan and the West End Concourse reach 5 to 21 and never 1 to 4.',
    labels: 'stairs',
    note: `${ICON.stair} Stairs are vertical lines, ${ICON.esc} escalators slanted lines and ${ICON.elev} elevators dotted lines, colored by the concourse they leave from. Tracks 11 and 12 leave from the NJ Transit lower link, not the mezzanine.`,
  },
  {
    id: 'platforms', title: 'Platforms',
    cam: { target: [-10, 80, -2], az: 4, el: 55, span: 780 }, ve: 3,
    op: { bldg: 0.05, bldgPenn: 0.03, sub: 0.15, conc: 0.1, conns: 0.25, exits: 0, ground: 0.15, streets: 0.15 },
    camP: { target: [25, 75, -2], az: 4, el: 70, span: 700 },
    // phones: closer and nearly straight down, so the 21 tracks get room
    camN: { target: [70, 76, -2], az: 0, el: 80, span: 315 },
    text: 'There are 21 tracks on 11 platforms, numbered from 31st St (track 1) to 33rd St (track 21). Tracks 1 to 4 are NJ Transit only and 5 to 12 are shared with Amtrak. Tracks 13 to 16 are shared by all three railroads, though NJ Transit uses them only occasionally. Tracks 17 to 21 are LIRR.',
    labels: 'platforms',
  },
  {
    id: 'exits', title: 'Exits',
    cam: { target: [10, 100, 4], az: 8, el: 60, span: 760 }, ve: 3,
    op: { bldg: 0.25, bldgPenn: 0.12, conns: 0.06, plat: 0.12, tracks: 0.15, conc: 0.15, bus: 1, ground: 0.95 },
    camP: { target: [60, 90, 4], az: 10, el: 72, span: 420 },
    // phones: centred east of the Garden, so the 7th Ave corners are not on the screen's edge
    camN: { target: [120, 92, 4], az: 6, el: 72, span: 470 },
    text: 'Every route to the street ends at one of these corners. NJ Transit’s entrances are at 7th Ave and 31st St and, through the corridor, 7th Ave and 32nd St. The main entrance at 7th Ave and 32nd St leads to the corridor beside NJ Transit’s ticket hall. The 8th Ave corners of Madison Square Garden lead to the 8th Ave Concourse. The Farley Building stair goes to the post office, not to trains.',
    labels: 'exits',
    note: 'Blue squares are bus stops. Taxi spots are approximate. Sign colors are redrawn from station maps and photos.',
  },
  {
    id: 'direction', title: 'Direction',
    cam: { target: [10, 60, -4], az: -12, el: 30, span: 490 }, ve: 3,
    op: { bldg: 0.04, bldgPenn: 0.02, sub: 0.1, conc: 0.06, conns: 0.1, exits: 0, train: 1, plat: 0.9, ground: 0.2, streets: 0.2 },
    camP: { target: [40, 40, -4], az: -20, el: 45, span: 440 },
    // phones: close on the train on track 9, so the cars read and the labels have something to point at
    camN: { target: [95, 52, -4], az: -14, el: 38, span: 290 },
    platFocus: [1, 2, 5],
    text: 'The front of the train is at the 8th Ave end of the platform and the rear is at the 7th Ave end. Tracks 1 to 4 end at a wall under 7th Ave.',
    labels: 'direction',
    note: 'On weekdays from 6 a.m. to 8 p.m. the first and last open cars are quiet cars†. Some NJ Transit trains continue east to Sunnyside Yard in Queens after unloading, running empty†.',
  },
  {
    id: 'depart', title: 'Leaving Penn', ve: 3,
    cam: { target: [-540, 76, -6], az: 70, el: 22, span: 320 },
    op: { bldg: 0.06, bldgPenn: 0.04, sub: 0.06, conc: 0.05, conns: 0.04, exits: 0, train: 1, plat: 0.55, ground: 0.3, streets: 0.3, highline: 0, hudson: 1, hudsonWater: 1, hudsonCtx: 1, hudsonGw: 0, tunnels: 1, throat: 1, rim: 0 },
    // the train from the west end of platform 5 to just inside the 10th Ave portal; camera keys by ride progress.
    // The river cut fades in only as the train reaches 10th Ave, so its long face does not sweep across the city.
    ride: {
      dur: 9000, to: -575, accel: 0.4,
      fades: [{ k: ['hudson', 'hudsonWater', 'hudsonCtx'], p0: 0.8, p1: 0.99, a: 0, b: 1 }],
      keys: [
        { p: 0, az: -16, el: 36, span: 430, lead: -60 },
        { p: 0.45, az: 24, el: 30, span: 380, lead: 40 },
        { p: 1, az: 34, el: 15, span: 260, lead: -40 },
      ],
      keysN: [
        { p: 0, az: -10, el: 48, span: 300, lead: -40 },
        { p: 0.45, az: 26, el: 34, span: 250, lead: 30 },
        { p: 1, az: 34, el: 16, span: 190, lead: -20 },
      ],
    },
    text: 'Your train leaves track 9 heading west, front car first. West of 8th Ave the tracks draw together in the throat under 9th Ave. At 10th Ave they enter the North River Tunnels, which run under the West Side Yard to the river.',
    note: 'Time is sped up. The train is illustrative.',
    labels: 'depart',
  },
  {
    id: 'river', title: 'Under the Hudson', ve: 3,
    cam: { target: [-2690, 100, -30], az: -16, el: 26, span: 4500 },
    camN: { target: [-3550, 110, -30], az: -30, el: 30, span: 2700 },
    op: { bldg: 0, bldgPenn: 0, sub: 0, conc: 0, conns: 0, exits: 0, train: 1, trainL: 1, plat: 0, tracks: 0, ground: 0.3, streets: 0.3, water: 0, highline: 0, hudson: 1, hudsonWater: 1, hudsonCtx: 1, hudsonGw: 0.45, tunnels: 0, throat: 0, rim: 0 },
    // picks up where Leaving Penn ends, at the 10th Ave portal: the camera looks north at the cut face, follows the
    // train under the river, and comes to rest on the Bergen Hill portal as the train comes out in New Jersey
    // pace: the train's front x at each share of the ride. Quick through Manhattan rock, slow under the river
    // (half the ride, while the camera swings slowly round so the cut face and both tubes read in depth), fast
    // through Bergen Hill, then it rolls just clear of the portal and stops. The camera holds close on it there,
    // then pulls back to the whole crossing, 10th Ave to North Bergen; the train turns into a thick bar so it still reads.
    ride: {
      dur: 21000, from: -575, to: -4850,
      pace: [[0, -575], [0.12, -1158], [0.6, -2510], [0.76, -4613], [0.83, -4850], [1, -4850]],
      fades: [{ k: ['ground', 'streets'], p0: 0.06, p1: 0.18, a: 1, b: 0 }, { k: ['hudsonGw'], p0: 0.14, p1: 0.26, a: 0, b: 1 }, { k: ['trainL'], p0: 0.88, p1: 0.97, a: 0, b: 1 }],
      keys: [
        { p: 0, az: 34, el: 15, span: 260, lead: -40, zw: 0.2 },
        { p: 0.12, az: -6, el: 9, span: 760, lead: 220, zw: 0.45 },
        { p: 0.6, az: -20, el: 14, span: 760, lead: 220, zw: 0.45 },
        { p: 0.72, az: -22, el: 15, span: 900, lead: 260, zw: 0.4 },
        { p: 0.86, az: -26, el: 17, span: 480, lead: 40, zw: 0.15 },
        { p: 1, az: -16, el: 26, span: 4500, fw: 1, fix: [-2690, 100, -30] },
      ],
      keysN: [
        { p: 0, az: 34, el: 16, span: 190, lead: -20, zw: 0.2 },
        { p: 0.12, az: -6, el: 10, span: 380, lead: -10, zw: 0.4 },
        { p: 0.6, az: -20, el: 15, span: 380, lead: -10, zw: 0.4 },
        { p: 0.72, az: -22, el: 15, span: 460, lead: 60, zw: 0.4 },
        { p: 0.86, az: -26, el: 18, span: 300, lead: 20, zw: 0.15 },
        { p: 1, az: -30, el: 30, span: 2700, fw: 1, fix: [-3550, 110, -30] },
      ],
    },
    text: 'The North River Tunnels are two single-track tubes, opened in 1910. A train from track 9 can take either one; yours is drawn in the south tube. It runs through rock under Manhattan, then through the soft silt under the riverbed, where the rails sink to about 90 feet below sea level, then through rock again under New Jersey. It comes out at the Bergen Hill portal in North Bergen, 2.5 miles from 10th Ave.',
    note: 'The cut runs along the south tube; the north tube is 37 feet behind it. The Gateway tunnel†, dashed, is under construction to the south. Time is sped up. Depth is drawn 3 times true scale.',
    labels: 'river',
  },
  {
    id: 'city', title: 'Under the city', ve: 3,
    cam: { target: [250, 900, -10], az: 16, el: 34, span: 5600 },
    camP: { target: [300, 800, -10], az: 12, el: 40, span: 4400 },
    camN: { target: [400, 800, -10], az: 10, el: 42, span: 4200 },
    op: { bldg: 0, bldgPenn: 0, sub: 0, conc: 0.3, conns: 0, exits: 0, train: 0, plat: 0.6, tracks: 1, ground: 0, streets: 0.25, water: 0, highline: 0, hudson: 0, hudsonWater: 0, hudsonCtx: 0, tunnels: 0, throat: 1, uc: 1, ucBed: 1, ucWater: 1, ucLand: 1, ucShore: 1, box: 1, rim: 0 },
    text: 'Penn Station is one knot in a web of tunnels. Around it the subway, PATH, LIRR, Amtrak and Metro-North lines cross under Manhattan at their own depths. The 1 2 3 at Penn is about 15 feet down. The 7 at Hudson Yards is about 125 feet down.',
    note: 'Lines are colored by route. Gray lines are railroad tunnels and yards. Depth is drawn 3 times true scale; the thin gray ticks drop from each line to the street, so their length shows its depth. <a href="undercity.html">Every train line under Manhattan</a> has the whole island.',
    labels: 'city',
  },
]

// ------------------------------------------------------------------ style
const CSS = `
.px { position: relative; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; color: ${C.ink}; }
.px * { box-sizing: border-box; }
.px-bar { display: flex; flex-wrap: wrap; gap: 0; align-items: stretch; margin-bottom: 8px; }
.px-bar .px-grp { display: flex; flex-wrap: wrap; margin-right: 14px; margin-bottom: 4px; }
.px-bar .px-grp button { margin-bottom: -1px; }
.px button { font: 500 12px/1 inherit; font-family: inherit; border: 1px solid #000; background: #fff; color: #000; padding: 7px 9px; border-radius: 0; cursor: pointer; margin-left: -1px; }
.px button:first-child { margin-left: 0; }
.px button.on { background: #000; color: #fff; }
.px button:focus-visible { outline: 2px solid #000; outline-offset: 2px; }
.px-depth { position: absolute; left: 8px; bottom: 8px; z-index: 4; display: flex; align-items: stretch; background: rgba(247,245,240,.9); }
.px-depth button { padding: 5px 7px; font-size: 11px; }
.px-bar .nm { }
@media (max-width: 599px) {
  .px-bar { flex-wrap: nowrap; }
  .px-bar .px-grp { flex-wrap: nowrap; margin-right: 0; }
  .px-bar .nm { display: none; }
  .px-bar button { padding: 8px 0; min-width: 33px; text-align: center; }
  .px-bar .px-grp + .px-grp { margin-left: 0; }
  .px-bar .px-scenes { display: none; }
  .px-bar .px-nav { flex: 1 1 auto; width: 100%; margin-bottom: 0; }
  .px-bar .px-nav button { min-width: 44px; padding: 10px 0; font-size: 14px; }
  .px-stepn { display: flex !important; }
  .px-l .s { display: none; }
  .px-l.keep .s { display: inline; }
  .px-l.keep { white-space: normal; width: 190px; }
  .px-l.keep.ride { width: auto; white-space: nowrap; }
  .px .px-badge { display: none; }
  .px .px-badge span { display: none; }
}
.px-stepn { display: none; flex: 1 1 auto; align-items: center; justify-content: center; min-width: 0; border: 1px solid #000; border-left: 0; border-right: 0; margin-bottom: -1px; padding: 0 8px; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.px-stepn b { margin-right: 6px; }
.px-bot { display: none; }
@media (max-width: 819px) {
  .px-bot { display: flex; margin: 6px 0 0; }
  .px-bot .px-nav { display: flex; flex: 1 1 auto; flex-wrap: nowrap; min-width: 0; margin: 0; }
  .px-bot .nm { display: none; }
  .px-bot .px-nav button { flex: none; min-width: 48px; min-height: 48px; padding: 0; font-size: 17px; margin: 0 0 0 -1px; }
  .px-bot .px-nav button:first-child { margin-left: 0; }
  .px-bot .px-nav button:disabled { color: #bbb; cursor: default; }
  .px-bot .px-stepn { display: flex !important; flex: 1 1 auto; min-width: 0; flex-direction: column; align-items: flex-start; justify-content: center; border: 1px solid #000; border-left: 0; border-right: 0; padding: 5px 10px; min-height: 48px; margin: 0; white-space: normal; }
  .px-bot .px-stepn b { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #555; margin: 0 0 2px; }
  .px-bot .px-stepn .sh { display: block; width: 100%; font-size: 14.5px; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .px-cap.out { margin-top: 0; border-top: 0; }
}
.px-stepn .sh { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.px-ride { position: absolute; right: 12px; top: 68px; z-index: 5; display: flex; align-items: stretch; background: rgba(247,245,240,.9); }
.px .px-ride button { padding: 7px 9px; font-size: 12px; white-space: nowrap; }
.px-ride-p { position: relative; width: 140px; border: 1px solid #000; border-left: 0; background: #fff; cursor: ew-resize; touch-action: none; }
.px-ride-p::before { content: ""; position: absolute; left: 10px; right: 10px; top: 50%; height: 4px; margin-top: -2px; background: #d4cfc4; }
.px-ride-p i { position: absolute; left: 10px; top: 50%; height: 4px; margin-top: -2px; width: 0; background: #000; }
.px-ride-p i::after { content: ""; position: absolute; right: -5px; top: -5px; width: 10px; height: 14px; background: #000; }
@media (max-width: 819px) {
  .px-ride.out { position: static; margin: 6px 0 0; width: 100%; background: none; }
  .px .px-ride.out button { min-height: 44px; padding: 0 14px; font-size: 14px; }
  .px-ride.out .px-ride-p { flex: 1 1 auto; width: auto; }
}
.px-sec { position: absolute; right: 12px; bottom: 62px; z-index: 4; width: 170px; background: rgba(247,245,240,.95); border: 1px solid #000; padding: 6px 0 5px; font-size: 11px; line-height: 1.3; pointer-events: none; }
.px-sec .h { font-weight: 700; padding: 0 7px 4px; }
.px-sec .s { color: ${C.ink2}; padding: 4px 7px 0; }
.px-sec svg { display: block; }
.px-sec text { font-size: 11px; fill: ${C.ink}; font-family: inherit; }
.px-sec text.s { fill: ${C.ink2}; }
@media (max-width: 599px) {
  .px-sec { right: 8px; left: 8px; top: auto; bottom: 46px; width: auto; padding: 5px 8px; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .px-sec .h, .px-sec svg { display: none; }
  .px-sec .ln b { font-weight: 700; }
}
.px-lab-sm { font-size: 11px; color: ${C.ink2}; align-self: center; margin-right: 6px; text-transform: uppercase; letter-spacing: .04em; }
.px-stage { position: relative; width: 100%; height: min(78vh, 760px); min-height: 460px; background: ${C.paper}; overflow: hidden; touch-action: pan-y; }
.px-stage.grab { touch-action: none; }
.px-prof { position: absolute; inset: 0; z-index: 2; background: ${C.paper}; display: none; }
.px-prof text { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 11px; fill: ${C.ink}; paint-order: stroke; stroke: rgba(255,255,255,.85); stroke-width: 2px; stroke-linejoin: round; }
.px-prof text.b { font-weight: 700; } .px-prof text.s { fill: ${C.ink2}; } .px-prof text.h { font-weight: 700; font-size: 11px; letter-spacing: .05em; text-transform: uppercase; }
.px .px-grab { position: absolute; right: 8px; bottom: 8px; z-index: 5; padding: 6px 8px; font-size: 11px; }
.px .px-reset { position: absolute; bottom: 8px; z-index: 5; padding: 4px 10px; font-size: 14px; line-height: 1; min-width: 0; min-height: 0; }
.px-stage canvas { touch-action: inherit; }
.px-cap a { pointer-events: auto; }
.px-cap .ic { vertical-align: -2px; margin-right: 2px; }
.px-cap .more { display: none; }
.px-cap .of { font-weight: 400; color: ${C.ink2}; font-size: 12px; }
.px-cap .n.r { background: ${PAL.r123 || '#ee352e'}; }
.px-hint { position: absolute; right: 12px; top: 70px; font-size: 11px; color: ${C.ink2}; pointer-events: none; text-align: right; }
.px.walking .px-hint { display: none; }
@media (max-width: 599px) {
  .px-stage { height: 70vh; min-height: 420px; }
  .px-hint { display: none; }
}
@media (max-width: 819px) {
  .px-cap.out { pointer-events: auto; padding: 8px 10px; }
  .px-cap.out h3 { display: none; }
  .px-cap.out:not(.open) .rest, .px-cap.out:not(.open) .nt { display: none; }
  .px-cap.out .more { display: inline; border: 0; padding: 0; background: none; color: #1d3557; text-decoration: underline; font-size: 12.5px; margin-left: 4px; }
}
.px-stage canvas { display: block; }
.px-svg { position: absolute; left: 0; top: 0; pointer-events: none; }
.px-labels { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; }
.px-l { position: absolute; font-size: 12px; line-height: 1.25; white-space: nowrap; transition: opacity .35s; }
.px-l .t { font-weight: 700; }
.px-l .s { color: ${C.ink2}; font-size: 11px; }
.px-l.halo { text-shadow: 0 0 3px ${C.paper}, 0 0 3px ${C.paper}, 0 0 2px ${C.paper}, 0 0 1px ${C.paper}; }
.px-l.halo.bg { background: rgba(247,245,240,.9); padding: 1px 4px 2px; text-shadow: none; }
.px-l.halo { text-shadow: 0 0 3px ${C.paper}, 0 0 3px ${C.paper}, 0 0 3px ${C.paper}, 0 0 2px ${C.paper}, 0 0 1px ${C.paper}; }
.px-l.st { font-size: 11px; letter-spacing: .05em; text-transform: uppercase; color: ${C.ink2}; font-weight: 600; }
.px-l.num { font-size: 11px; color: ${C.ink2}; }
.px-l.lt { font-size: 11px; color: ${C.ink2}; }
.px-l.wl { font-size: 12px; font-style: italic; color: #4c6f8a; }
.px-l.ld { font-size: 11px; letter-spacing: .08em; text-transform: uppercase; color: ${C.ink2}; }
.px-l.nj { font-size: 13px; font-weight: 700; color: ${C.njt}; }
.px-l.uv .t::after { content: "†"; }
.px.walking .px-depth, .px.walking .px-badge, .px.walking .px-north { display: none; }
.px-cap { z-index: 4; }
.px-cap { position: absolute; left: 14px; top: 12px; width: min(330px, 46%); background: rgba(247,245,240,.94); padding: 10px 12px 11px; border-left: 3px solid #000; font-size: 13.5px; line-height: 1.38; pointer-events: none; }
.px-cap .nt { margin-top: 6px; font-size: 11.5px; color: ${C.ink2}; line-height: 1.35; }
.px-cap.out { position: static; width: auto; margin: 8px 0 8px; }
.px-cap h3 { margin: 0 0 4px; font-size: 15px; font-weight: 700; }
.px-cap .n { display: inline-block; width: 19px; height: 19px; background: #000; color: #fff; text-align: center; font-size: 12px; line-height: 19px; margin-right: 6px; vertical-align: 1px; }
.px-badge { position: absolute; right: 12px; bottom: 10px; font-size: 11px; color: ${C.ink2}; text-align: right; pointer-events: none; line-height: 1.35; }
.px-badge b { color: ${C.ink}; }
.px-north { position: absolute; right: 10px; top: 8px; width: 56px; height: 56px; pointer-events: none; }
.px-tip { position: absolute; pointer-events: none; background: #fff; border: 1px solid #000; padding: 7px 9px; font-size: 12px; line-height: 1.35; max-width: 270px; white-space: normal; z-index: 5; }
.px-tip.hidden { display: none; }
.px-tip b { font-size: 13px; }
.px-tip .m { color: ${C.ink2}; }
.px-load { position: absolute; left: 50%; top: 50%; transform: translate(-50%,-50%); font-size: 12px; color: ${C.ink2}; }
.px-keylist { display: none; margin-top: 8px; font-size: 13px; line-height: 1.35; }
.px-key { display: flex; gap: 8px; margin: 0 0 6px; }
.px-num { display: inline-block; flex: none; width: 17px; height: 17px; background: #000; color: #fff; text-align: center; font-size: 11px; font-weight: 700; line-height: 17px; text-shadow: none; }
.px-src { font-size: 11px; color: ${C.ink2}; margin-top: 6px; line-height: 1.4; }
.px-l .sg, .px-l .bl { text-shadow: none; }
.sg { display: inline-block; padding: 2px 5px 2px; font-weight: 700; font-size: 11px; line-height: 1.2; letter-spacing: .01em; font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; vertical-align: middle; }
.sg-trk { background: #1d3a6e; color: #fff; }
.sg-trk i { font-style: normal; font-weight: 400; font-size: 10px; margin-left: 4px; }
.sg-njt { background: #1a2b57; color: #fff; }
.sg-lirr { background: #ffcc00; color: #000; }
.sg-exit { background: #d9262e; color: #fff; }
.sg-exitg { background: #00843d; color: #fff; }
.sg-wec { background: #0a4ea2; color: #ffd200; }
.sg-mth { background: #1c2a44; color: #d9a14a; }
.sg-po { background: #fff; color: #333; border: 1px solid #333; padding: 1px 4px; }
.sg-taxi { background: #f7c600; color: #000; }
.sg-bus { background: #0039a6; color: #fff; }
.sg-sub { background: #000; color: #fff; padding: 2px 5px; }
.bl { display: inline-block; width: 15px; height: 15px; border-radius: 50%; color: #fff; text-align: center; font: 700 10px/15px "Helvetica Neue", Helvetica, Arial, sans-serif; margin-left: 2px; }
.bl.r { background: #ee352e; } .bl.b { background: #0039a6; } .bl.p { background: #b933ad; }
`

// ------------------------------------------------------------------ helpers
const V = (x, y, h) => new THREE.Vector3(x, h, -y)
const hOf = z => z - ZS
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
const lerp = (a, b, t) => a + (b - a) * t
const el = (tag, cls, parent, html) => {
  const e = document.createElement(tag); if (cls) e.className = cls
  if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e
}
// shared with the 2D figures (palette.js); copied because fixData changes it
async function getJSON(f) {
  if (window.pennJSON) return structuredClone(await window.pennJSON(f))
  const r = await fetch(BASE + 'data/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json()
}

function slabGeom(poly, top, thick, holes) {
  const sh = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x, y)))
  for (const ho of holes || []) sh.holes.push(new THREE.Path(ho.map(([x, y]) => new THREE.Vector2(x, y))))
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false })
  g.rotateX(-Math.PI / 2); g.translate(0, top - thick, 0)
  return g
}
function shapeGeom(outer, holes, h) {
  const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x, y)))
  for (const ho of holes || []) sh.holes.push(new THREE.Path(ho.map(([x, y]) => new THREE.Vector2(x, y))))
  const g = new THREE.ShapeGeometry(sh)
  g.rotateX(-Math.PI / 2); g.translate(0, h, 0)
  return g
}
function boxBetween(a, b, w, hgt, hc) { // box along the segment a->b in plan (frame xy), centred at height hc
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy)
  const g = new THREE.BoxGeometry(L, hgt, w)
  g.rotateY(Math.atan2(dy, dx)) // frame +y is world -z, so a positive frame angle is a positive rotation about world y
  g.translate((a[0] + b[0]) / 2, hc, -(a[1] + b[1]) / 2)
  return g
}

// ------------------------------------------------------------------ truth corrections (research/ultra/*.truth.md, INDEX.md)
// INDEX N1: layout.json and explore.json put Penn's platforms, tracks and concourses in the OSM-way frame,
// 3.3-5.0 m south of the street-anchored (cad) frame used by the NJT truth files, the 1/2/3 and walk3d.js.
// Shift them north here so the two views share one frame. The shift tapers to 0 along the approach tracks.
function frameDY(x) {
  if (x < -450 || x > 500) return 0
  if (x < -250) return 3.3 * (x + 450) / 200
  if (x < -47) return 3.3
  if (x < 167) return 3.3 + 1.7 * (x + 47) / 214
  if (x < 300) return 5.0
  return 5.0 * (500 - x) / 200
}
// NJT 7th Ave Concourse in the cad frame (njt.truth §1.2-1.6, vertical.truth §1a-1f, INDEX corrections 6-7)
const NJT_HALL = [[168.5, 5], [168.5, 75], [228, 75], [228, 57], [225, 52.7], [220, 46.7], [217, 39.6], [216, 31.5], [216, 23], [235, 23], [235, 14], [204, 14], [204, 5]]
const NJT_OVAL = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * Math.PI * 2; return [199.55 + 5.05 * Math.cos(a), 42.5 + 16.5 * Math.sin(a)] })
const NJT_PIT = [[194.5, 7], [205.5, 7], [205.5, 53], [218, 53], [218, 65], [205.5, 65], [205.5, 70], [194.5, 70]]
const NJT_LINK = [[194.5, 70], [205.5, 70], [205.5, 82], [194.5, 82]]
const UPPER_CORRIDOR = [[131, 75], [252, 75], [252, 85], [131, 85]]
const HILTON = [[79, 82], [262, 82], [262, 90], [79, 90]]
// platform entrances from the NJT hall, pit and lower link (vertical.truth §1e-1f). A = east wall, B = west wall.
const NJT_CONN = [
  ...[9.9, 24.0, 38.1, 52.1, 66.2].map((y, i) => ({ from: 'njt7', platform: i + 1, x: 167, y, kind: 'elevator', id: `P${i + 1}A` })),
  { from: 'mezz', platform: 1, x: 194.5, y: 10, kind: 'escalator+stair', id: '1B' },
  { from: 'mezz', platform: 1, x: 205.5, y: 10, kind: 'escalator', id: '1A' },
  { from: 'mezz', platform: 2, x: 194.5, y: 24, kind: 'escalator+stair', id: '2B' },
  { from: 'mezz', platform: 2, x: 205.5, y: 24, kind: 'escalator', id: '2A' },
  { from: 'mezz', platform: 3, x: 194.5, y: 38, kind: 'stair' },
  { from: 'mezz', platform: 4, x: 194.5, y: 52, kind: 'escalator', id: '4B' },
  { from: 'mezz', platform: 5, x: 194.5, y: 66, kind: 'escalator', id: '5B' },
  { from: 'mezz', platform: 5, x: 210, y: 63, kind: 'stair' },
  { from: 'njtlink', platform: 6, x: 194.5, y: 79.5, kind: 'escalator+stair', id: '6B' },
  { from: 'njtlink', platform: 6, x: 205.5, y: 79.5, kind: 'stair' },
  { from: 'hilton', platform: 6, x: 163, y: 80, kind: 'elevator', id: 'P6A' },
]
// hall-to-pit stairs U1-U5 and the pit's north stair down to the lower link: [x top, y top, x foot, y foot]
const NJT_STAIRS = [[190.2, 59, 194.5, 59], [190.2, 19, 194.5, 19], [211, 63, 204.5, 63], [209.8, 48.25, 205.5, 48.25], [209.8, 17.5, 205.5, 17.5]]
// the ramp: foot on the pit's east wall (205, 52), east, a quarter turn north about (212.5, 58.4), top at (219, 65)
const NJT_RAMP = (() => {
  const P = [[205, 52.4], [212.5, 52.4]]
  for (let i = 1; i <= 8; i++) { const a = -Math.PI / 2 + i / 8 * Math.PI / 2; P.push([212.5 + 6 * Math.cos(a), 58.4 + 6 * Math.sin(a)]) }
  P.push([218.5, 65])
  return P
})()
const TRACKS_TXT = {
  njt7: 'tracks 1-12; the pit serves 1/2-9/10, and 11/12 leaves from the lower link',
  mezz: 'tracks 1/2-9/10',
  njtlink: 'tracks 11/12 (escalator 6B and stairs)',
  main: '3-17 (escalators to 7/8-15/16, 5/6 and 3/4; stair to 17†)',
}
function fixData(layout, ex, exits) {
  if (layout.__fixed) return
  layout.__fixed = true
  const sh = p => { p[1] += frameDY(p[0]); return p }
  for (const p of ex.platforms) {
    p.poly.forEach(sh)
    if (p.id === 3) for (const q of p.poly) if (q[0] > 170) q[0] = 200 // layout.json fix: 5/6 reaches the pit's west gate
  }
  for (const r of ex.rails) if (r.k === 'stn' || r.k === 'throat') r.p.forEach(sh)
  for (const t of layout.tracks) t.y += frameDY(100)
  for (const p of layout.platforms) p.y += frameDY(100)
  const NJT = { njt7: NJT_HALL, mezz: NJT_PIT, main_link: UPPER_CORRIDOR, hilton: HILTON }
  for (const c of layout.concourses) {
    if (NJT[c.id]) c.poly = NJT[c.id].map(p => p.slice())
    else c.poly.forEach(sh)
    if (c.id === 'njt7') c.holes = [NJT_OVAL]
    if (TRACKS_TXT[c.id]) c.tracks = TRACKS_TXT[c.id]
  }
  layout.concourses.find(c => c.id === 'mezz').level = 'mezz'
  layout.concourses.push({ id: 'njtlink', name: 'NJ Transit lower link', level: 'lower', poly: NJT_LINK.map(p => p.slice()), tracks: TRACKS_TXT.njtlink, conf: 'medium' })
  layout.platform_connections = layout.platform_connections
    .filter(pc => pc.from !== 'mezz' && pc.from !== 'njt7')
    .map(pc => {
      pc.y += frameDY(pc.x)
      if (pc.from === 'main' && pc.platform >= 4 && pc.platform <= 8) pc.kind = 'escalator' // vertical.truth #28
      return pc
    })
    .concat(NJT_CONN.map(pc => ({ ...pc })))
  // street entrances: EL618 (subway123.truth 1.7-1.8), door positions (njt.truth S4, C4)
  exits.entrances = exits.entrances.filter(e => e.id !== 'lirr33elev')
  exits.entrances.push({ id: 'el618', xy: [245, 166], lands: 'lirr', level_to: -2, types: ['elevator'], name: '7th Ave & 33rd St elevator (NYCT EL618)', corner: 'NW corner, 7th Ave & W 33rd St' })
  for (const e of exits.entrances) {
    if (e.id === '7av31') e.xy = [259.5, 14]
    if (e.id === '7av32') { e.xy = [259.4, 80.2]; e.lands = 'main_link'; e.landsTxt = 'the upper corridor by NJ Transit' }
  }
}

let cssDone = false
function injectCSS() { if (cssDone) return; cssDone = true; const st = el('style', null, document.head); st.textContent = CSS + WALK_CSS }
const WALK_CSS = `
.pwf .px-bar { flex-wrap: nowrap; }
.pwf .px-stepn { display: flex; min-width: 0; }
.pwf .px-stepn .sh { display: none; }
.pwf .px-nav { flex: 1 1 auto; margin-right: 12px; }
.pwf .px-trk { display: flex; align-items: center; margin-right: 0; }
.pwf .px-trk .lab { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; margin-right: 6px; white-space: nowrap; }
.pwf .px-trk select { font: 14px "Helvetica Neue", Helvetica, Arial, sans-serif; background-color: #fff; color: #000; border: 1px solid #000; border-radius: 0; margin: 0; -webkit-appearance: none; appearance: none; padding: 7px 24px 7px 10px; background-image: linear-gradient(45deg, transparent 50%, #000 50%), linear-gradient(135deg, #000 50%, transparent 50%); background-position: calc(100% - 12px) 52%, calc(100% - 8px) 52%; background-size: 4px 4px; background-repeat: no-repeat; cursor: pointer; }
.pwf .pw-nav .arw, .pwf .pw-nav .num, .pwf .pw-nav .lab { display: none; }
.pwf .px-cap.moving { opacity: .35; transition: opacity .2s; }
.pwf .px-cap { width: min(360px, 40%); }
.pwf .px-cap .lead { display: block; }
.pwf .px-cap .nt .ic { display: none; }
.pwf .px-cap .more { display: none; }
.pwf .pw-bot { display: none; }
.pwf .pw-det { display: none; }
@media (max-width: 819px) {
  .pwf .px-bar .px-nav { display: none; }
  .pwf .px-bar { justify-content: flex-start; margin-bottom: 6px; }
  .pwf .pw-bot { display: flex; align-items: stretch; margin-top: 6px; }
  .pwf .pw-bot .px-nav { display: flex; flex: 1 1 auto; flex-wrap: nowrap; min-width: 0; margin: 0; }
  .pwf .pw-bot .nm { display: none; }
  .pwf .pw-bot button { min-width: 48px; flex: none; font-size: 17px; padding: 0; margin: 0; }
  .pwf .pw-bot button:disabled { color: #bbb; }
  .pwf .pw-bot .px-stepn { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; justify-content: center; border: 1px solid #000; border-left: 0; border-right: 0; padding: 5px 10px; min-height: 48px; margin: 0; white-space: normal; }
  .pwf .pw-bot .px-stepn b { font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #555; margin: 0 0 2px; }
  .pwf .pw-bot .px-stepn .tt { display: none; }
  .pwf .pw-bot .px-stepn .sh { display: block; width: 100%; font-size: 14.5px; line-height: 1.25; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pwf .pw-det { display: block; width: 100%; min-height: 44px; margin: -1px 0 0; border: 1px solid #000; border-radius: 0; padding: 0 12px; background: #fff; color: #000; text-align: left; font: 14px "Helvetica Neue", Helvetica, Arial, sans-serif; cursor: pointer; }
  .pwf .pw-det::after { content: "+"; float: right; font-size: 17px; line-height: 1; }
  .pwf .pw-det[aria-expanded="true"]::after { content: "−"; }
  .pwf .px-cap.out { width: auto; padding: 10px 12px; margin: 4px 0 8px; display: none; }
  .pwf .px-cap.out.open { display: block; }
  .pwf .px-cap.out h3 { display: block; font-size: 15px; margin: 0 0 4px; }
  .pwf .px-cap.out .lead { font-size: 15px; line-height: 1.4; }
  .pwf .px-cap.out .nt { font-size: 13px; }
  .pwf .px-cap.out .more { display: none; }
}
@media (max-width: 599px) {
  .pwf .px-trk .lab { font-size: 11px; margin: 0 6px 0 0; }
  .pwf .px-trk select { padding: 9px 24px 9px 10px; }
}
`

// The first-person walk (walk3d.js) as its own figure. Wide screens: a stepper bar (back, step N of M with its
// title, next) and the track picker above the view, the caption over the view's top left. Phones: the track picker
// above, the view at about 70vh, and under it a compact stepper (back, step N of M with a one-line caption, next)
// with a "Details" link that opens the full text below, never over the view.
const LEVEL_CARD = {
  '1 2 3 platform': 'The downtown platform of the 1, 2 and 3 at 34 St–Penn Station, about 15 feet below the street. The IRT SUBWAY doorway, near the south end, leads down to fare control R135.',
  'Fare control': 'R135 has six turnstiles and a gate between the 1 2 3 and the Hilton Passageway. Its hours are not posted anywhere current†.',
  'Penn lower level': 'The Hilton Passageway and the halls off it, about 30 feet down. The LIRR Concourse is to the north, the NJ Transit link to the south. Shop positions date from 2022†.',
  'LIRR Concourse': 'The Long Island Rail Road concourse, with stairs down to tracks 13 to 21 under yellow signs. Its shops, boards and waiting room are drawn at 2022 positions†.',
  'NJ Transit mezzanine': 'The pit, a narrow hall half a level above the Hilton Passageway, has the doors to tracks 1 to 10 along both walls. Its height and the board positions are estimates†.',
  'Platform level': 'The platforms of tracks 1 to 12. Columns are drawn at an assumed spacing†, and the train is illustrative.',
  'NJ Transit ticket hall': 'The 7th Ave Concourse has the ticket windows on the curved east wall, ticket machines, and the oval opening down into the pit. Its depth is an estimate†.',
  'Upper corridor': 'The corridor between the 8th Ave Concourse and the NJ Transit ticket hall, one floor below the street. Shop positions date from 2022†.',
  '8th Ave Concourse': 'The west end of the upper level, with escalators down to the platforms. The track signs here are redrawn from a 2008 photo†.',
}

export function mountWalk(root) {
  if (!root || root.__pw) return
  root.__pw = true
  injectCSS()
  root.classList.add('px', 'pwf')
  const bar = el('div', 'px-bar', root)
  const gNav = el('div', 'px-grp px-nav', bar)
  const prevB = el('button', null, gNav, '&larr;<span class="nm"> Back</span>')
  const stepL = el('span', 'px-stepn', gNav, '<b>Step 1 of 7</b>')
  const nextB = el('button', null, gNav, '<span class="nm">Next </span>&rarr;')
  prevB.setAttribute('aria-label', 'Previous step'); nextB.setAttribute('aria-label', 'Next step')
  const gTrk = el('div', 'px-grp px-trk', bar)
  const stage = el('div', 'px-stage', root)
  const bot = el('div', 'pw-bot', root)
  const det = el('button', 'pw-det', root, 'Details for this step')
  det.setAttribute('aria-expanded', 'false')
  const cap = el('div', 'px-cap', stage)
  const load = el('div', 'px-load', stage, 'Loading the walk…')
  let walk = null
  prevB.onclick = () => { if (walk) walk.roaming ? walk.go(walk.index) : walk.prev() }
  nextB.onclick = () => { if (walk) walk.roaming ? walk.go(walk.index) : walk.next() }
  det.onclick = () => { const o = cap.classList.toggle('open'); det.textContent = o ? 'Hide details' : 'Details for this step'; det.setAttribute('aria-expanded', String(o)) }
  // a sideways swipe on the stepper row goes to the next or previous step
  let sw = null
  bot.addEventListener('pointerdown', ev => { sw = { x: ev.clientX, y: ev.clientY } })
  bot.addEventListener('pointerup', ev => { if (!sw || !walk) return; const dx = ev.clientX - sw.x, dy = ev.clientY - sw.y; sw = null; if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx < 0) walk.next(); else walk.prev() } })
  const place = () => {
    const narrow = root.clientWidth < 820
    if (narrow && gNav.parentNode !== bot) { bot.appendChild(gNav); root.insertBefore(cap, det.nextSibling); cap.classList.add('out') }
    if (!narrow && gNav.parentNode !== bar) { bar.insertBefore(gNav, gTrk); stage.appendChild(cap); cap.classList.remove('out') }
  }
  new ResizeObserver(place).observe(root); place()
  function onStop(k, st, n, moving) {
    stepL.innerHTML = `<b>Step ${k + 1} of ${n}</b><span class="tt">${st.title}</span><span class="sh">${st.short || st.title}</span>`
    prevB.disabled = k === 0; nextB.disabled = k === n - 1
    cap.classList.toggle('moving', !!moving)
    if (moving) return
    cap.innerHTML = `<h3><span class="n r">${k + 1}</span>${st.title}</h3><span class="lead">${st.text}</span>${st.note ? `<div class="nt">${st.note}</div>` : ''}`
  }
  let started = false
  const io = new IntersectionObserver(es => {
    for (const e of es) {
      if (e.isIntersecting && !started) { started = true; build() }
    }
  }, { rootMargin: '60% 0px' })
  io.observe(root)
  async function build() {
    try {
      await loadThree()
      const m = await import(new URL('./walk3d.js', import.meta.url).href)
      const avoid = () => {
        if (cap.parentNode !== stage) return []
        const r = cap.getBoundingClientRect(), s0 = stage.getBoundingClientRect()
        return [{ x0: r.left - s0.left - 6, y0: r.top - s0.top - 6, x1: r.right - s0.left + 6, y1: r.bottom - s0.top + 6 }]
      }
      // walking off the route: the stepper says where you are; Back or Next goes back to the steps
      const onRoam = (r, k, st, n) => {
        if (!r) { onStop(k, st, n); return }
        stepL.innerHTML = `<b>Off the route · step ${k + 1} of ${n}</b><span class="tt">${r.level}. Back or Next returns to the steps.</span><span class="sh">${r.level}</span>`
        prevB.disabled = false; nextB.disabled = false
        // the caption becomes a short card for the level you are on, until a step is chosen again
        const c = LEVEL_CARD[r.level] || ''
        cap.classList.remove('moving')
        cap.innerHTML = `<h3>${r.level}</h3><span class="lead">${c}</span><div class="nt">Back or Next returns to step ${k + 1}.</div>`
      }
      walk = await m.createWalk(THREE, stage, { onStop, onRoam, track: 9, avoid })
    } catch (err) {
      console.warn('walk', err)
      load.innerHTML = 'The 3D walk could not start in this browser. The <a href="#walk">seven steps</a> above trace the same route.'
      return
    }
    load.remove()
    const sel = walk.trackSelect || stage.querySelector('.pw-nav select')
    if (sel) { el('span', 'lab', gTrk, '<span class="w">Your </span>Track'); gTrk.appendChild(sel); const old = stage.querySelector('.pw-nav .lab'); if (old) old.remove() }
    root.__pwApi = walk
    walk.show()
  }
}

export function mountExplore(root) {
  if (!root || root.__px) return
  root.__px = true
  injectCSS()
  root.classList.add('px')
  const bar = el('div', 'px-bar', root)
  const gScenes = el('div', 'px-grp px-scenes', bar)
  const gNav = el('div', 'px-grp px-nav', bar)
  const stage = el('div', 'px-stage', root)
  // phones: the stepper (back, step N of M, next) sits under the view, right above the caption
  const navBot = el('div', 'px-bot', root)
  const gDepth = el('div', 'px-depth', stage)
  const keyList = el('div', 'px-keylist', root)
  const load = el('div', 'px-load', stage, 'Loading 3D model…')
  el('div', 'px-src', root, 'Plan geometry from OpenStreetMap (ODbL), NYC Building Footprints and the NYC 3D Building Model. Concourse outlines from the September 2022 NJ Transit station directory.')

  // three.js and the models load about one screen before the figure scrolls into view. The 2D figures above
  // draw after their data arrives, so a first "intersecting" at page load is re-checked once the page settles.
  let started = false, startTm = null
  const near = () => { const r = root.getBoundingClientRect(); return r.top < innerHeight * 2 && r.bottom > -innerHeight }
  const io = new IntersectionObserver(es => {
    for (const e of es) {
      if (e.isIntersecting && !started && !startTm) startTm = setTimeout(() => {
        startTm = null
        if (started || !near()) return
        started = true; build().catch(err => { load.textContent = 'Could not load the 3D model: ' + err.message; console.error(err) })
      }, 600)
      if (S) S.visible = e.isIntersecting
      if (S && e.isIntersecting) S.kick()
    }
  }, { rootMargin: '100% 0px' })
  io.observe(root)
  let S = null

  async function build() {
    await loadThree()
    const [layout, exits, ex, paths, points, bjson] = await Promise.all([
      getJSON('layout.json'), getJSON('exits.json'), getJSON('explore.json'),
      getJSON('paths.json'), getJSON('points.json'), getJSON('buildings.json'),
    ])
    // the buildings ship gzipped (1.1 MB to 0.36 MB): the server sends .glb uncompressed, so the browser unzips it
    const glb = await (async () => {
      if (typeof DecompressionStream === 'function') try {
        const r = await fetch(BASE + 'data/buildings.glb.gz')
        if (r.ok) return await new GLTFLoader().parseAsync(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), BASE + 'data/')
      } catch (e) { void e }
      return new GLTFLoader().loadAsync(BASE + 'data/buildings.glb')
    })()
    fixData(layout, ex, exits)

    // ---------------------------------------------------------- renderer, camera
    let renderer
    // a phone can refuse a second WebGL context for a moment (the walk above holds one), so try twice
    const mk = () => new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: !!window.__pxTest })
    try { renderer = mk() } catch (err) {
      console.warn('explore', err)
      await new Promise(r => setTimeout(r, 1500))
      try { renderer = mk() } catch (err2) { void err2 }
    }
    if (!renderer) {
      load.innerHTML = 'The 3D model needs WebGL, which this browser could not start. The <a href="#schematic">cutaway</a> at the top of the page shows the same levels.'
      return
    }
    load.remove()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(C.paper)
    stage.appendChild(renderer.domElement)
    // if the browser drops the WebGL context (memory pressure, a backgrounded tab), say so instead of going blank;
    // three.js rebuilds its GPU state when the context comes back
    {
      const lost = el('div', 'px-lost', stage, 'The 3D view lost its graphics context. It should come back in a moment; if it stays blank, reload the page. The <a href="#schematic">cutaway</a> shows the same levels.')
      lost.style.cssText = 'display:none;position:absolute;left:12px;right:12px;top:40%;z-index:9;background:#fff;border:1px solid #000;padding:10px 12px;font-size:14px;line-height:1.4'
      renderer.domElement.addEventListener('webglcontextlost', ev => { ev.preventDefault(); lost.style.display = 'block' })
      renderer.domElement.addEventListener('webglcontextrestored', () => { lost.style.display = 'none'; if (S && S.kick) S.kick() })
    }
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'px-svg'); stage.appendChild(svg)
    const labelLayer = el('div', 'px-labels', stage)
    const cap = el('div', 'px-cap', stage)
    const badge = el('div', 'px-badge', stage)
    const north = el('div', 'px-north', stage, '<svg width="56" height="56" viewBox="-28 -28 56 56"><g class="rot"><line x1="0" y1="9" x2="0" y2="-8" stroke="#000" stroke-width="1.3"/><path d="M0,-14 L-4,-7 L4,-7 Z" fill="#000"/></g><text class="lab" x="0" y="0" font-size="11.5" font-weight="700" text-anchor="middle" fill="#000"></text></svg>')
    const tip = el('div', 'px-tip hidden', stage)

    const scene = new THREE.Scene()
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 40000)
    const controls = new OrbitControls(cam, renderer.domElement)
    controls.enableDamping = false
    controls.zoomToCursor = true
    controls.minZoom = 0.05; controls.maxZoom = 40
    controls.maxPolarAngle = Math.PI * 0.495
    controls.rotateSpeed = 0.5
    // phones: one finger scrolls the page or swipes between steps; "Move view" unlocks orbiting
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches
    renderer.domElement.style.touchAction = ''
    if (coarse) controls.enabled = false

    scene.add(new THREE.HemisphereLight('#ffffff', '#d8d2c4', 2.1))
    const sun = new THREE.DirectionalLight('#ffffff', 1.3); sun.position.set(-400, 900, 700); scene.add(sun)

    const above = new THREE.Group(); scene.add(above)
    const under = new THREE.Group(); scene.add(under)
    // depth exaggeration moves solids down but never stretches them (Adam): slabs and the train live in this
    // unscaled group, built at true height, and are shifted to their stretched anchor height by setRigidVE
    const rigidG = new THREE.Group(); scene.add(rigidG)
    const rigidList = []
    const rigid = (o, h) => { rigidList.push({ o, h }); rigidG.add(o); return o }
    const setScaleVE = v => { under.scale.y = v; for (const r of rigidList) r.o.position.y = r.h < 0 ? r.h * (v - 1) : 0 }
    const lineMats = []
    const layers = {} // key -> list of materials, each with .userData.base opacity
    function reg(key, mat, base = 1) {
      mat.transparent = true; mat.userData.base = base
      ;(layers[key] = layers[key] || []).push(mat); return mat
    }
    function fat(pts, color, width, key, opts = {}) { // pts: flat array of segment endpoints [x,h,-y,...]
      const g = new LineSegmentsGeometry(); g.setPositions(pts)
      const m = new LineMaterial({ color, linewidth: width, dashed: !!opts.dashed, dashSize: opts.dash || 3, gapSize: opts.gap || 2, worldUnits: false })
      lineMats.push(m)
      if (key) reg(key, m, opts.opacity ?? 1)
      const l = new LineSegments2(g, m); if (opts.dashed) l.computeLineDistances()
      l.renderOrder = opts.order ?? 0
      return l
    }
    function polySegs(P, out, map = p => p) { for (let i = 0; i < P.length - 1; i++) { const a = map(P[i]), b = map(P[i + 1]); out.push(a[0], a[1], a[2], b[0], b[1], b[2]) } return out }
    const fr = (x, y, z) => [x, hOf(z), -y] // frame -> local coords (before the depth scale)
    // the block runs on past the Bergen Hill portal into the Meadowlands and fades out at both ends
    const sm01 = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
    const hud = await addHudson(THREE, scene, {
      fat, reg, ZS, ve: 3, base: -112, // to below the bedrock, 302 ft down mid-river
      west: { x1: -6700, meadow: 1.0, rock: -20, rail: 3.2, trackEnd: -6050, embE: -4830, labelX: -5250 },
      feather: x => sm01((-530 - x) / 260) * sm01((x + 6700) / 800),
      gwOutline: true,
    })
    const prof = el('div', 'px-prof', stage)
    let hudVe = 3

    // ---------------------------------------------------------- ground, water, streets, the pit
    {
      const gs = ex.land.map(p => shapeGeom(p.outer, p.holes, -0.05))
      const m = reg('ground', new THREE.MeshLambertMaterial({ color: C.ground, depthWrite: false, side: THREE.DoubleSide }), 0.92)
      const mesh = new THREE.Mesh(mergeGeometries(gs), m); mesh.renderOrder = 2; above.add(mesh)
      const ss = ex.streets.map(p => shapeGeom(p.outer, p.holes, 0.02))
      const ms = reg('streets', new THREE.MeshLambertMaterial({ color: C.street, depthWrite: false }), 1)
      const sm = new THREE.Mesh(mergeGeometries(ss), ms); sm.renderOrder = 3; above.add(sm)
      // water surface at about mean water (0.4 m NAVD88), below the street datum, so it sits in the scaled group
      const ws = ex.water.map(p => shapeGeom(p, [], hOf(0.4)))
      const mw = reg('water', new THREE.MeshLambertMaterial({ color: C.water, depthWrite: false, side: THREE.DoubleSide }), 0.9)
      const wm = new THREE.Mesh(mergeGeometries(ws), mw); wm.renderOrder = 1; under.add(wm)
      const coast = []
      for (const c of ex.coast) polySegs(c, coast, p => fr(p[0], p[1], ZS))
      above.add(fat(coast, C.waterEdge, 1, 'water'))
      // bulkhead faces from the street datum down to the water
      const bw = []
      for (const c of ex.coast) for (let i = 0; i < c.length - 1; i++) {
        const a = c[i], b = c[i + 1]
        const g = new THREE.BufferGeometry()
        const top = 0, bot = hOf(0.4)
        g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], top, -a[1], b[0], top, -b[1], b[0], bot, -b[1], a[0], top, -a[1], b[0], bot, -b[1], a[0], bot, -a[1]], 3))
        bw.push(g)
      }
      const mb = reg('water', new THREE.MeshBasicMaterial({ color: '#d9d2c2', side: THREE.DoubleSide, depthWrite: false }), 0.8)
      const bm = new THREE.Mesh(mergeGeometries(bw), mb); bm.renderOrder = 1; under.add(bm)

      // the pit: inward-facing walls (FrontSide only, so the near walls drop away) and a floor
      const [x0, y0, x1, y1] = ex.hole, bot = hOf(-3.6)
      const wall = (a, b) => { // a->b with the inside on the left when seen from above
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.Float32BufferAttribute([a[0], 0, -a[1], b[0], 0, -b[1], b[0], bot, -b[1], a[0], 0, -a[1], b[0], bot, -b[1], a[0], bot, -a[1]], 3))
        g.computeVertexNormals(); return g
      }
      const walls = mergeGeometries([wall([x0, y0], [x1, y0]), wall([x1, y0], [x1, y1]), wall([x1, y1], [x0, y1]), wall([x0, y1], [x0, y0])])
      const mwall = reg('pit', new THREE.MeshLambertMaterial({ color: C.cut, side: THREE.FrontSide }), 1)
      under.add(new THREE.Mesh(walls, mwall))
      const floor = shapeGeom([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], [], bot)
      under.add(new THREE.Mesh(floor, reg('pit', new THREE.MeshLambertMaterial({ color: C.pit }), 1)))
      const rim = []
      polySegs([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], rim, p => [p[0], 0.05, -p[1]])
      above.add(fat(rim, C.ink2, 1.2, 'rim'))
      const rimB = []
      polySegs([[x0, y1], [x0, y0]], rimB, p => [p[0], bot, -p[1]]); polySegs([[x0, y1], [x1, y1]], rimB, p => [p[0], bot, -p[1]])
      for (const [x, y] of [[x0, y1]]) rimB.push(x, 0, -y, x, bot, -y)
      under.add(fat(rimB, C.ink3, 0.9, 'pit'))
    }

    // river cross-section along the tunnels (bed depth approximate)
    {
      const xs = []
      for (const c of ex.coast) for (let i = 0; i < c.length - 1; i++) {
        const a = c[i], b = c[i + 1], Y = 95
        if ((a[1] - Y) * (b[1] - Y) < 0) xs.push(a[0] + (Y - a[1]) / (b[1] - a[1]) * (b[0] - a[0]))
      }
      xs.sort((a, b) => b - a)
      const xm = xs.find(x => x < -900) ?? -1159, xn = xs.find(x => x < xm - 500) ?? -2510
      const top = hOf(0.4), bot = hOf(-15), y = 60
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.Float32BufferAttribute([xn, top, -y, xm, top, -y, xm, bot, -y, xn, top, -y, xm, bot, -y, xn, bot, -y], 3))
      const mr = reg('river', new THREE.MeshBasicMaterial({ color: C.water, side: THREE.DoubleSide, depthWrite: false }), 0.95)
      const rm = new THREE.Mesh(g, mr); rm.renderOrder = 0; under.add(rm)
      under.add(fat([xn, top, -y, xm, top, -y], C.waterEdge, 1.2, 'river'))
      S_river = [xn, xm]
    }

    // ---------------------------------------------------------- buildings
    const bldgTags = bjson.tags
    const PENN_FADE = new Set(['msg', 'penn2', 'penn1', 'farley', 'penn11', 'penn5'])
    const bgroup = new THREE.Group(); bgroup.position.y = -ZS; above.add(bgroup)
    const pickBldg = []
    glb.scene.traverse(o => {
      if (!o.isMesh) return
      const key = o.name || o.parent?.name
      const isPenn = PENN_FADE.has(key)
      const TINT = { msg: '#f2d2b8', penn2: '#f2d2b8', farley: '#e8dcc0' }
      const mat = reg(isPenn ? 'bldgPenn' : 'bldg', new THREE.MeshLambertMaterial({ color: TINT[key] || (key === 'context' ? '#f3f1ec' : '#eceae4'), side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 }), 0.9)
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
      geo.computeVertexNormals()
      const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 5
      mesh.userData.tag = key
      bgroup.add(mesh)
      const eg = new THREE.EdgesGeometry(o.geometry, 35)
      const pos = eg.attributes.position.array
      const lm = fat(Array.from(pos), C.bldgEdge, key === 'context' ? 0.7 : 1.0, isPenn ? 'bldgPenn' : 'bldg', { opacity: 0.85, order: 6 })
      bgroup.add(lm)
      if (key !== 'context') pickBldg.push(mesh)
    })
    // Hotel Pennsylvania site: dashed outline at grade
    {
      const segs = []
      for (const s of ex.sites) polySegs([...s.poly, s.poly[0]], segs, p => fr(p[0], p[1], ZS + 0.1))
      above.add(fat(segs, C.ink2, 1.2, 'bldg', { dashed: true, dash: 4, gap: 3, opacity: 1 }))
    }
    // the station box, 8th to 7th Ave and 31st to 33rd St, outlined at grade
    {
      const segs = []
      polySegs([[0, 0], [274, 0], [274, 156], [0, 156], [0, 0]], segs, p => fr(p[0], p[1], ZS + 0.3))
      above.add(fat(segs, C.njt, 3, 'box', { order: 8 }))
    }
    // tagged building centroids and tops for labels
    const bInfo = {}
    for (const b of bjson.buildings) {
      const tg = (b.tags || [])[0]; if (!tg) continue
      const I = bInfo[tg] = bInfo[tg] || { x: 0, y: 0, n: 0, z1: -1e9, z0: 1e9 }
      for (const poly of b.poly) for (const [x, y] of poly[0]) { I.x += x; I.y += y; I.n++ }
      I.z1 = Math.max(I.z1, b.z1); I.z0 = Math.min(I.z0, b.z0)
    }
    for (const k in bInfo) { bInfo[k].x /= bInfo[k].n; bInfo[k].y /= bInfo[k].n }

    // ---------------------------------------------------------- High Line and connector (deck about 8 m up, approximate)
    {
      const segs = []
      for (const f of paths.features) if (f.kind === 'highline' || f.kind === 'connector') polySegs(f.line, segs, p => fr(p[0], p[1], ZS + 8))
      above.add(fat(segs, C.highline, 4, 'highline'))
    }

    // ---------------------------------------------------------- concourse slabs
    const pick = []
    const concMeshes = {}
    {
      const edges = []
      for (const c of layout.concourses) {
        const lvl = CLEVEL[c.id] || c.level
        const z = LV[lvl], top = hOf(z) + (lvl === 'moynihan' ? 0.3 : 0)
        const g = slabGeom(c.poly, top, 0.7, c.holes)
        const m = reg('conc', new THREE.MeshLambertMaterial({ color: CONC_FILL[c.id] || C.neutral, depthWrite: false }), 0.82)
        const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 1
        mesh.userData = { kind: 'conc', c }
        rigid(mesh, top); pick.push(mesh); concMeshes[c.id] = mesh
        const ed = []
        polySegs([...c.poly, c.poly[0]], ed, p => [p[0], top + 0.02, -p[1]])
        for (const ho of c.holes || []) polySegs([...ho, ho[0]], ed, p => [p[0], top + 0.02, -p[1]])
        under.add(fat(ed, '#3a3a3a', 1.4, 'conc'))
      }
      void edges
      // the NJT ramp (pit up to the hall's east side) and the stairs between the hall, the pit and the lower link
      const rl = [0], RP = NJT_RAMP
      for (let i = 1; i < RP.length; i++) rl.push(rl[i - 1] + Math.hypot(RP[i][0] - RP[i - 1][0], RP[i][1] - RP[i - 1][1]))
      const rz = i => lerp(LV.mezz, LV.upper, rl[i] / rl[rl.length - 1])
      const ramp = []
      for (let i = 0; i < RP.length - 1; i++) ramp.push(RP[i][0], hOf(rz(i)) + 0.05, -RP[i][1], RP[i + 1][0], hOf(rz(i + 1)) + 0.05, -RP[i + 1][1])
      under.add(fat(ramp, '#7a3510', 5, 'conc', { order: 3 }))
      under.add(fat(ramp, '#fff', 1.4, 'conc', { order: 4 }))
      const st = []
      for (const [xa, ya, xb, yb] of NJT_STAIRS) st.push(xa, hOf(LV.upper), -ya, xb, hOf(LV.mezz), -yb)
      st.push(200, hOf(LV.mezz), -69, 200, hOf(LV.lower), -71.5)
      under.add(fat(st, C.ink, 2.4, 'conc', { order: 3 }))
    }

    // ---------------------------------------------------------- platforms and tracks
    const platById = {}
    const platMats = []
    for (const p of layout.platforms) platById[p.id] = p
    const reach = {}
    for (const pc of layout.platform_connections) (reach[pc.platform] = reach[pc.platform] || new Set()).add(pc.from)
    {
      const edges = []
      for (const p of ex.platforms) {
        const top = hOf(LV.platform)
        const g = slabGeom(p.poly, top, 1.1)
        const m = reg('plat', new THREE.MeshLambertMaterial({ color: PLAT_COLOR[platGroup(p.id)] }), 1)
        m.userData.c0 = new THREE.Color(PLAT_COLOR[platGroup(p.id)]); m.userData.pid = p.id; platMats.push(m)
        const mesh = new THREE.Mesh(g, m); mesh.userData = { kind: 'plat', p: platById[p.id] }
        rigid(mesh, top); pick.push(mesh)
        polySegs([...p.poly, p.poly[0]], edges, q => [q[0], top + 0.02, -q[1]])
      }
      under.add(fat(edges, C.ink2, 0.8, 'plat'))
      // tracks
      const byG = {}, throat = [], wsy = [], emp = [], nrt = [], ert = [], sub = [], subAce = [], l7 = []
      const trackPts = {}
      for (const r of ex.rails) {
        const map = p => fr(p[0], p[1], p[2])
        if (r.k === 'stn') {
          const gk = trackGroup(r.r); polySegs(r.p, byG[gk] = byG[gk] || [], map)
          ;(trackPts[r.r] = trackPts[r.r] || []).push(...r.p)
        }
        else if (r.k === 'throat') polySegs(r.p, throat, map)
        else if (r.k === 'wsy') polySegs(r.p, wsy, map)
        else if (r.k === 'empire') polySegs(r.p, emp, map)
        else if (r.k === 'nrt') polySegs(r.p, nrt, map)
        else if (r.k === 'ert') polySegs(r.p, ert, map)
        else if (r.k === '123') polySegs(r.p, sub, map)
        else if (r.k === 'ace') polySegs(r.p, subAce, map)
        else if (r.k === 'l7') polySegs(r.p, l7, map)
      }
      for (const gk in byG) under.add(fat(byG[gk], TRACK_COLOR[gk], 1.6, 'tracks'))
      under.add(fat(throat, C.ink3, 0.9, 'throat'))
      under.add(fat(wsy, C.lirr, 0.8, 'throat', { opacity: 0.7 }))
      under.add(fat(emp, C.amtrak, 1.8, 'tunnels'))
      under.add(fat(nrt, C.njt, 2.6, 'tunnels'))
      under.add(fat(ert, C.ink2, 1.8, 'tunnels', { dashed: true, dash: 6, gap: 4 }))
      under.add(fat(sub, C.sub, 1.2, 'sub'))
      under.add(fat(subAce, '#a9a59c', 1.0, 'sub', { opacity: 0.6 }))
      under.add(fat(l7, '#b933ad', 1.6, 'sub'))
      // invisible pick boxes along each station track
      const pm = new THREE.MeshBasicMaterial({ visible: false })
      for (const t of layout.tracks) {
        const P = (trackPts[t.id] || []).filter(p => p[0] > -250 && p[0] < 300 && Math.abs(p[1] - t.y) < 9)
        if (!P.length) continue
        const xs = P.map(p => p[0]); const a = [Math.min(...xs), t.y], b = [Math.max(...xs), t.y]
        const g = boxBetween(a, b, 2.6, 2.4, hOf(LV.rail) + 0.6)
        const mesh = new THREE.Mesh(g, pm); mesh.userData = { kind: 'track', t }
        under.add(mesh); pick.push(mesh)
      }
      S_trackPts = trackPts
    }

    // subway platforms (depths approximate) and the 7 at Hudson Yards
    {
      const gs = {}, edges = [], gsAce = {}
      for (const p of ex.subway_platforms) {
        const top = hOf(p.z), G = p.line === 'ace' ? gsAce : gs; (G[top] = G[top] || []).push(slabGeom(p.poly, top, 0.9))
        if (p.line !== 'ace') polySegs([...p.poly, p.poly[0]], edges, q => [q[0], top + 0.02, -q[1]])
      }
      const mAce = reg('sub', new THREE.MeshLambertMaterial({ color: '#e4e1da' }), 0.6)
      for (const t in gsAce) rigid(new THREE.Mesh(mergeGeometries(gsAce[t]), mAce), +t)
      const p7 = [[-827, 160], [-819, 160], [-819, 300], [-827, 300]] // approximate outline along 11th Ave
      ;(gs[hOf(ex.z7)] = gs[hOf(ex.z7)] || []).push(slabGeom(p7, hOf(ex.z7), 0.9)); polySegs([...p7, p7[0]], edges, q => [q[0], hOf(ex.z7) + 0.02, -q[1]])
      const m = reg('sub', new THREE.MeshLambertMaterial({ color: '#cfcfcf' }), 1)
      for (const t in gs) rigid(new THREE.Mesh(mergeGeometries(gs[t]), m), +t)
      under.add(fat(edges, C.sub, 0.8, 'sub'))
    }

    // ---------------------------------------------------------- concourse-to-platform links (vertical glyphs)
    const connObjs = []
    {
      // three glyphs: stairs are vertical lines, escalators slanted lines (they land a few metres along the
      // platform), elevators dotted lines. 'stair+escalator' draws both.
      const byFrom = {}, byFromE = {}
      const solid = [], dashed = []
      for (const pc of layout.platform_connections) {
        const lvl = CLEVEL[pc.from]; if (!lvl) continue
        const h0 = hOf(LV[lvl]), h1 = hOf(LV.platform)
        const segs = []
        if (pc.kind === 'elevator') segs.push([pc.x, h0, -pc.y, pc.x, h1, -pc.y, 'e'])
        else {
          const esc = /escalator/.test(pc.kind), stair = /stair/.test(pc.kind)
          const run = (pc.side === 'E' && pc.from !== 'mezz' ? 1 : -1) * 9
          if (stair) segs.push([pc.x + (esc ? 1.5 : 0), h0, -pc.y, pc.x + (esc ? 1.5 : 0), h1, -pc.y, 's'])
          if (esc) segs.push([pc.x, h0, -pc.y, pc.x + run, h1, -pc.y, 's'])
        }
        for (const q of segs) {
          ;(q[6] === 'e' ? dashed : solid).push(...q.slice(0, 6))
          const m = q[6] === 'e' ? byFromE : byFrom
          ;(m[pc.from] = m[pc.from] || []).push(...q.slice(0, 6))
        }
      }
      const s = fat(solid, C.ink, 1.3, 'conns'), d = fat(dashed, C.ink, 1.3, 'conns', { dashed: true, dash: 1.2, gap: 1.6 })
      under.add(s); under.add(d)
      // coloured copies for the stairs scene
      const colored = []
      const LINK_COLOR = { ...CONC_COLOR, main: '#7a705e', main_link: '#7a705e', exit: '#2b2b2b', hilton: '#7a705e' }
      for (const k in byFrom) { const o = fat(byFrom[k], LINK_COLOR[k] || C.ink, 3.4, 'connsC'); o.renderOrder = 7; under.add(o); colored.push(o) }
      for (const k in byFromE) { const o = fat(byFromE[k], LINK_COLOR[k] || C.ink, 3.4, 'connsC', { dashed: true, dash: 1.2, gap: 1.6 }); o.renderOrder = 7; under.add(o); colored.push(o) }
      connObjs.push(s, d)
    }

    // ---------------------------------------------------------- street entrances (vertical glyphs)
    const entrances = exits.entrances.filter(e => e.xy && e.id !== '31mid')
    {
      const down = [], up = [], caps = []
      for (const e of entrances) {
        const [x, y] = e.xy
        const land = e.lands === 'moynihan' ? LV.moynihan : e.level_to === -2 ? LV.lower : e.level_to === -1 ? LV.upper : ZS
        if (land < ZS) down.push(x, hOf(land), -y, x, 0, -y)
        up.push(x, 0, -y, x, 6, -y)
        const g = new THREE.BoxGeometry(2.6, 2.6, 2.6); g.translate(x, 7, -y); caps.push(g)
      }
      under.add(fat(down, C.ink, 2, 'exits'))
      above.add(fat(up, C.ink, 2, 'exits'))
      const cm = reg('exits', new THREE.MeshBasicMaterial({ color: C.ink }), 1)
      const capMesh = new THREE.Mesh(mergeGeometries(caps), cm); above.add(capMesh)
      // pick boxes
      const pm = new THREE.MeshBasicMaterial({ visible: false })
      for (const e of entrances) {
        const g = new THREE.BoxGeometry(8, 14, 8); g.translate(e.xy[0], 3, -e.xy[1])
        const mesh = new THREE.Mesh(g, pm); mesh.userData = { kind: 'ent', e }; above.add(mesh); pick.push(mesh)
      }
      // subway stairs
      const ss = []
      for (const s of exits.subway) for (const q of s.stairs || []) {
        const z = s.id === 'sace' ? 0.5 : 7.0 // 1/2/3 platform about 7.0 m NAVD88 (research/ultra INDEX N2)
        ss.push(q.xy[0], hOf(z), -q.xy[1], q.xy[0], 0, -q.xy[1])
      }
      under.add(fat(ss, C.sub, 1.2, 'sub', { dashed: true, dash: 3, gap: 2 }))
      // taxi and bus marks
      const bus = []
      for (const p of points.points) if (p.kind === 'bus') { const g = new THREE.BoxGeometry(3, 0.6, 3); g.translate(p.x, 0.4, -p.y); bus.push(g) }
      const bm = reg('bus', new THREE.MeshBasicMaterial({ color: '#0039a6' }), 1)
      above.add(new THREE.Mesh(mergeGeometries(bus), bm))
      for (const p of points.points) if (p.kind === 'bus') {
        const g = new THREE.BoxGeometry(7, 4, 7); g.translate(p.x, 1, -p.y)
        const mesh = new THREE.Mesh(g, pm); mesh.userData = { kind: 'bus', p }; above.add(mesh); pick.push(mesh)
      }
    }

    // ---------------------------------------------------------- ruler (true feet below the street)
    {
      const rx = -190, ry = -30, segs = [0, 0, 0]
      segs.length = 0
      segs.push(rx, 0, -ry, rx, hOf(ZS - 45 * FT_M), -ry)
      for (const d of [0, 15, 30, 45]) segs.push(rx - 3, hOf(ZS - d * FT_M), -ry, rx + 3, hOf(ZS - d * FT_M), -ry)
      under.add(fat(segs, C.ink, 1, 'ruler'))
      const r2 = []
      const bx = -1150, by = -40
      r2.push(bx, 0, -by, bx, hOf(-40), -by)
      for (const z of [0, -10, -20, -30, -40]) r2.push(bx - 12, hOf(z), -by, bx + 12, hOf(z), -by)
      under.add(fat(r2, C.ink, 1, 'ruler2'))
    }

    // ---------------------------------------------------------- the train (8 cars, illustrative)
    const train = new THREE.Group(); scene.add(train) // unscaled: the cars keep true size and ride the stretched rail profile
    const carMatFront = reg('train', new THREE.MeshLambertMaterial({ color: '#1a2b57' }), 1)
    const carMat = reg('train', new THREE.MeshLambertMaterial({ color: '#dfe2e6' }), 1)
    const carEdge = reg('train', new THREE.MeshBasicMaterial({ color: C.ink }), 1)
    const cars = []
    for (let i = 0; i < 8; i++) {
      const g = new THREE.BoxGeometry(25, 4.4, 3.0)
      const m = new THREE.Mesh(g, i === 0 ? carMatFront : carMat)
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: C.ink, transparent: true }))
      reg('train', e.material, 1)
      m.add(e); train.add(m); cars.push(m)
    }
    void carEdge
    // train path: track 9 (the Dover example in the schematic and the walk), west end, through the throat, into the North River Tunnel (south tube)
    const t4 = (S_trackPts[9] || []).slice().sort((a, b) => b[0] - a[0]).map(p => p[0] > 240 ? [240, p[1], p[2]] : p)
    const nrtSouth = ex.rails.filter(r => r.k === 'nrt').map(r => r.p).find(P => Math.abs(P[0][0] + 4609.8) < 2 && P[P.length - 1][0] > -600)
    let path = t4.map(p => [p[0], p[1], LV.rail])
    if (hud.southPath && hud.southPath.length) {
      path = path.concat([[-300, 52, -2.7], [-480, 72, -5.8]], hud.southPath.filter(p => p[0] < -490))
    } else if (nrtSouth) {
      const tube = nrtSouth.slice().reverse() // from the Manhattan portal westward
      path = path.concat([[-300, 50, LV.rail], [-480, 72, LV.rail]], tube)
    }
    const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
    const pathLen = cum[cum.length - 1]
    function along(s) { // s metres from the 7th Ave end of the path
      s = Math.max(0, Math.min(pathLen, s))
      let i = 1; while (i < cum.length - 1 && cum[i] < s) i++
      const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1), a = path[i - 1], b = path[i]
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
    }
    // the front of the train stops at the west end of platform 2 (x ~ -2)
    let sFront = 230
    for (let i = 1; i < path.length; i++) if (path[i - 1][0] >= -2 && path[i][0] < -2) {
      sFront = cum[i - 1] + (path[i - 1][0] + 2) / (path[i - 1][0] - path[i][0]) * (cum[i] - cum[i - 1]); break
    }
    let trainS = sFront
    const sAtX = x => { for (let i = 1; i < path.length; i++) if (path[i - 1][0] >= x && path[i][0] < x) return cum[i - 1] + (path[i - 1][0] - x) / (path[i - 1][0] - path[i][0]) * (cum[i] - cum[i - 1]); return pathLen }
    // in the tunnel view the cars would be specks, so the train is also drawn as a thick line
    const trainLineGeom = new LineSegmentsGeometry()
    trainLineGeom.setPositions(new Array(48).fill(0))
    const trainLineMat = new LineMaterial({ color: '#1a2b57', linewidth: 6, worldUnits: false }); lineMats.push(trainLineMat)
    reg('trainL', trainLineMat, 1)
    const trainLine = new LineSegments2(trainLineGeom, trainLineMat); trainLine.frustumCulled = false; scene.add(trainLine)
    function placeTrain() {
      const ve = under.scale.y, railY = z => { const h = hOf(z); return h < 0 ? h * ve : h }
      const tl = []
      for (let i = 0; i < 8; i++) {
        const a = along(trainS - i * 26 - 1), b = along(trainS - i * 26 - 24)
        tl.push(a[0], railY(a[2]) + 2.2, -a[1], b[0], railY(b[2]) + 2.2, -b[1])
      }
      trainLineGeom.setPositions(tl)
      for (let i = 0; i < cars.length; i++) {
        const s0 = trainS - i * 26 - 0.5, s1 = s0 - 25
        const a = along(s0), b = along(s1)
        const ha = railY(a[2]) + 2.2, hb = railY(b[2]) + 2.2
        const car = cars[i]
        car.position.set((a[0] + b[0]) / 2, (ha + hb) / 2, -(a[1] + b[1]) / 2)
        // yaw along the track in plan, then pitch to the stretched grade; the car itself stays 25 x 4.4 x 3 m
        car.rotation.set(0, Math.atan2(a[1] - b[1], a[0] - b[0]), Math.atan2(ha - hb, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1))
      }
    }
    // direction arrow on the platform level, pointing west
    {
      const y = 28.5, h = hOf(LV.platform) + 0.4
      const a = [-12, h, -y], b = [-230, h, -y]
      const arr = [...a, ...b, b[0], b[1], b[2], b[0] + 22, b[1], b[2] - 9, b[0], b[1], b[2], b[0] + 22, b[1], b[2] + 9]
      under.add(fat(arr, C.njt, 4, 'arrow'))
    }

    // ---------------------------------------------------------- the lines under the city (last scene), loaded on first use
    const ucGeom = new LineSegmentsGeometry()
    const ucMat = new LineMaterial({ linewidth: 2, vertexColors: true, worldUnits: false }); lineMats.push(ucMat)
    reg('uc', ucMat, 1)
    let ucLoad = null
    // the island and its rivers for the pull-back, from undercity.html's data (read only): the Hudson, East and
    // Harlem Rivers and the Upper Bay as one water surface at mean water, the riverbed under it from the
    // topobathy grid (data/undercity.bin), every shoreline (Manhattan, New Jersey, Queens, Brooklyn, Roosevelt
    // Island), and Manhattan filled as land at the street datum
    function addCityContext(D, bin) {
      const WL = hOf(0.4)
      // riverbed: every grid cell with a water corner; land corners are held at the waterline so the bed meets the shore
      const G = D.grid, nx = G.nx, ny = G.ny
      const H = new Int16Array(bin, 0, nx * ny), M = new Uint8Array(bin, nx * ny * 2, nx * ny)
      const wet = k => (M[k] & 2) && !(M[k] & 1) && H[k] !== -32768
      const ok = k => (M[k] & 2) && H[k] !== -32768
      const pos = new Float32Array(nx * ny * 3), col = new Float32Array(nx * ny * 3)
      const lo = new THREE.Color('#c9dae6'), hi = new THREE.Color('#7f9fb8'), cc = new THREE.Color()
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i, z = Math.min(H[k] === -32768 ? 0 : H[k] / 10, 0.4)
        pos[k * 3] = G.x0 + i * G.step; pos[k * 3 + 1] = hOf(z); pos[k * 3 + 2] = -(G.y0 + j * G.step)
        cc.copy(lo).lerp(hi, Math.max(0, Math.min(1, -z / 22))); col[k * 3] = cc.r; col[k * 3 + 1] = cc.g; col[k * 3 + 2] = cc.b
      }
      const idx = []
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
        if (ok(a) && ok(b) && ok(c) && ok(d) && (wet(a) || wet(b) || wet(c) || wet(d))) idx.push(a, b, c, b, d, c)
      }
      const bg = new THREE.BufferGeometry()
      bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.BufferAttribute(col, 3)); bg.setIndex(idx)
      const bed = new THREE.Mesh(bg, reg('ucBed', new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, side: THREE.DoubleSide }), 1))
      bed.renderOrder = -2; bed.frustumCulled = false; under.add(bed)
      // water surface
      const wg = []
      for (const poly of D.water) {
        const ring = r => { const a = []; for (let i = 0; i + 1 < r.length; i += 2) a.push([r[i], r[i + 1]]); return a }
        wg.push(shapeGeom(ring(poly[0]), poly.slice(1).map(ring), WL))
      }
      const wm = new THREE.Mesh(mergeGeometries(wg), reg('ucWater', new THREE.MeshBasicMaterial({ color: '#aecbdf', depthWrite: false, side: THREE.DoubleSide }), 0.62))
      wm.renderOrder = -1; wm.frustumCulled = false; under.add(wm)
      // Manhattan as land at the street datum, and every shoreline at the waterline
      const mr = []; for (let i = 0; i + 1 < D.manhattan.length; i += 2) mr.push([D.manhattan[i], D.manhattan[i + 1]])
      const lm = new THREE.Mesh(shapeGeom(mr, [], -0.08), reg('ucLand', new THREE.MeshBasicMaterial({ color: C.ground, depthWrite: false, side: THREE.DoubleSide }), 1))
      lm.renderOrder = 1; lm.frustumCulled = false; above.add(lm)
      const seg = []
      const ringSegs = r => { for (let i = 2; i + 1 < r.length; i += 2) seg.push(r[i - 2], 0, -r[i - 1], r[i], 0, -r[i + 1]) }
      for (const r of D.shore) ringSegs(r)
      ringSegs(D.manhattan.concat(D.manhattan.slice(0, 2)))
      for (let i = 1; i < seg.length; i += 3) seg[i] = WL
      const sl = fat(seg, C.waterEdge, 1, 'ucShore'); sl.frustumCulled = false; sl.renderOrder = 2; under.add(sl)
      applyOpacity(opNow)
    }
    function loadUndercity() {
      if (ucLoad) return ucLoad
      const binP = fetch(BASE + 'data/undercity.bin').then(r => { if (!r.ok) throw new Error('undercity.bin ' + r.status); return r.arrayBuffer() })
      ucLoad = Promise.all([getJSON('undercity_penn.json'), binP]).then(([D, bin]) => {
        addCityContext(D, bin)
        const pos = [], col = [], c3 = new THREE.Color(), gray = new THREE.Color('#9a9a9a'), drop = []
        // the file is clipped to a box around Penn: fade each line into the paper over its last 300 m before the
        // box edge, so the lines run off rather than stop at a hard rectangle
        // window [x0, x1, y0, y1]: the file keeps whole lines that touch it, so they end at ragged points outside it
        const [bx0, bx1, by0, by1] = D.window || [-2000, 2900, -1700, 2700]
        const paper = new THREE.Color(C.paper), cv = new THREE.Color()
        const edgeT = (x, y) => Math.max(0, Math.min(1, Math.min(x - bx0, bx1 - x, y - by0, by1 - y) / 450))
        const pushC = (x, y) => { const t = edgeT(x, y); cv.copy(paper).lerp(c3, t * t * (3 - 2 * t)); col.push(cv.r, cv.g, cv.b) }
        for (const l of D.lines) {
          // thin drop lines up to the street every 220 m, so each line's depth reads in the tilted view
          let run = 110
          for (let i = 0; i + 5 < l.p.length; i += 3) {
            const q = l.p; run += Math.hypot(q[i + 3] - q[i], q[i + 4] - q[i + 1])
            if (run > 220 && hOf(q[i + 5]) < -3 && edgeT(q[i + 3], q[i + 4]) > 0.6) { run = 0; drop.push(q[i + 3], 0, -q[i + 4], q[i + 3], hOf(q[i + 5]), -q[i + 4]) }
          }
          const rail = ['Amtrak', 'MNR', 'LIRR', 'NJT', 'other'].includes(l.g)
          c3.set(l.g === 'other' ? '#b3ada3' : rail ? (l.g === 'LIRR' ? C.lirr : l.g === 'MNR' ? '#5d6d7e' : C.amtrak) : l.c)
          if (l.g === 'NQRW') c3.set('#e0b000') // the yellow, darkened to read on paper
          const p = l.p
          for (let i = 0; i + 5 < p.length; i += 3) {
            if (edgeT(p[i], p[i + 1]) <= 0 && edgeT(p[i + 3], p[i + 4]) <= 0) continue
            pos.push(p[i], hOf(p[i + 2]), -p[i + 1], p[i + 3], hOf(p[i + 5]), -p[i + 4])
            pushC(p[i], p[i + 1]); pushC(p[i + 3], p[i + 4])
          }
        }
        void gray
        ucGeom.setPositions(pos); ucGeom.setColors(col)
        const l = new LineSegments2(ucGeom, ucMat); l.frustumCulled = false; l.renderOrder = 8; under.add(l)
        if (drop.length) { const dl = fat(drop, '#a39d90', 0.8, 'uc', { opacity: 0.7 }); dl.frustumCulled = false; under.add(dl); applyOpacity(opNow) }
        if (S) S.kick()
      }).catch(err => { console.warn('undercity', err) })
      return ucLoad
    }

    // ---------------------------------------------------------- labels
    const HL = s => `<span class="t">${s}</span>`
    const SUB = s => `<span class="s">${s}</span>`
    const B = (c, t) => `<span class="bl ${c}">${t}</span>`
    const P = (x, y, z) => ({ x, y, z })
    const bi = k => bInfo[k] ? P(bInfo[k].x, bInfo[k].y, bInfo[k].z1) : P(0, 0, ZS)
    const RULER = [
      { at: P(-190, -30, ZS), dx: -10, dy: 0, cls: 'num', nolead: true, fixed: true, wide: true, html: 'street' },
      { at: P(-190, -30, ZS - 15 * FT_M), dx: -10, dy: 0, cls: 'num', nolead: true, fixed: true, wide: true, html: '15 ft' },
      { at: P(-190, -30, ZS - 30 * FT_M), dx: -10, dy: 0, cls: 'num', nolead: true, fixed: true, wide: true, html: '30 ft' },
      { at: P(-190, -30, ZS - 45 * FT_M), dx: -10, dy: 0, cls: 'num', nolead: true, fixed: true, wide: true, html: '45 ft below street' },
    ]
    const LAB = {
      street: [
        { at: bi('msg'), dx: 50, dy: -80, html: HL('Penn Station') + '<br>' + SUB('under Madison Square Garden') },
        { at: bi('farley'), dx: -30, dy: -110, html: HL('Moynihan Train Hall') + '<br>' + SUB('in the Farley Building') },
        { at: P(bInfo.hotelpenn?.x ?? 330, bInfo.hotelpenn?.y ?? 100, ZS), dx: 40, dy: 70, cls: 'lt', html: 'Hotel Pennsylvania site' },
        { at: bi('macys'), dx: -20, dy: -70, cls: 'lt', html: "Macy's, Herald Square" },
        { at: bi('mw1'), dx: 30, dy: -60, cls: 'lt', html: 'Manhattan West' },
        { at: bi('hy30'), dx: -30, dy: -50, html: HL('Hudson Yards') },
        { at: P(-934, 60, ZS + 8), dx: -40, dy: 50, cls: 'lt', html: 'High Line' },
        { at: P(-480, -68, ZS + 8), dx: 20, dy: 60, cls: 'lt', html: 'Moynihan Connector' },
        { at: P(274, -120, ZS), dx: 0, dy: 0, cls: 'st', html: '7th Ave' },
        { at: P(0, -120, ZS), dx: 0, dy: 0, cls: 'st', html: '8th Ave' },
      ],
      subway: [
        { at: P(274, 180, 7), dx: 60, dy: -50, html: B('r', '1') + B('r', '2') + B('r', '3') + ' ' + HL('34 St-Penn Station') + '<br>' + SUB('under 7th Ave, about 15 ft down') },
        { at: P(0, 300, 0.5), dx: 50, dy: -60, cls: 'lt', html: 'A/C/E under 8th Ave (context)' },
        { at: P(242, 86, LV.lower), dx: 60, dy: 60, html: HL('Hilton Passageway') + '<br>' + SUB('lower level, on the 32nd St line, from the 1 2 3 to NJ Transit') },
        { at: P(-95, 76, LV.moynihan), dx: -40, dy: -60, html: HL('Moynihan Train Hall') + '<br>' + SUB('street level') },
        { at: P(150, 160, LV.lower), dx: 30, dy: -90, html: HL('LIRR Concourse') + '<br>' + SUB('lower level, to the 1 2 3 at 33rd St') },
      ],
      concourse: [
        { at: P(70, 115, LV.upper), dx: -20, dy: -80, html: HL('8th Ave Concourse') + '<br>' + SUB('upper level, under MSG') },
        { at: P(182, 40, LV.upper), dx: 60, dy: -90, html: HL('NJ Transit 7th Ave Concourse') + '<br>' + SUB('upper level, the ticket hall') },
        { at: P(66, 8, LV.lower), dx: -20, dy: 90, html: HL('Exit Concourse') + '<br>' + SUB('lower level, reaches every platform') },
        { at: P(230, 160, LV.lower), dx: 40, dy: -50, html: HL('LIRR Concourse') + '<br>' + SUB('lower level') },
        { at: P(-39, 40, LV.lower), dx: -40, dy: 70, html: HL('West End Concourse') + '<br>' + SUB('lower level') },
        { at: P(-140, 60, LV.moynihan), dx: -30, dy: 50, html: HL('Moynihan Train Hall') + '<br>' + SUB('street level') },
        { at: P(200, 40, LV.mezz), dx: 70, dy: 70, html: HL('NJ Transit mezzanine') + '<br>' + SUB('the pit, under the oval opening,') + '<br>' + SUB('a few steps above the lower level') },
        { at: P(216, 60, LV.upper - 0.6), dx: 70, dy: 10, html: HL('Ramp') + '<br>' + SUB('pit up to the ticket hall') },
        { at: P(150, 86, LV.lower), dx: 30, dy: 90, html: HL('Hilton Passageway') + '<br>' + SUB('lower level, from the 1 2 3 to NJ Transit') },
        ...RULER,
      ],
      stairs: [
        { at: P(182, 45, LV.upper), dx: 50, dy: -80, html: HL('NJ Transit ticket hall') + '<br>' + SUB('7th Ave Concourse, to tracks 1-12') },
        { at: P(100, 120, LV.upper), dx: 0, dy: -70, html: HL('8th Ave Concourse') + '<br>' + SUB('to tracks 3-17') },
        { at: P(66, 4, LV.lower), dx: 30, dy: 80, html: HL('Exit Concourse') + '<br>' + SUB('to all 21 tracks') },
        { at: P(-39, 30, LV.lower), dx: -40, dy: 70, html: HL('West End Concourse') + '<br>' + SUB('tracks 5-21') },
        { at: P(-150, 60, LV.moynihan), dx: -40, dy: 60, html: HL('Moynihan') + '<br>' + SUB('tracks 5-16 directly') },
        { at: P(48, 78.8, LV.upper), dx: -60, dy: -100, html: '<span class="sg sg-trk">11 12<i>West</i></span><br>' + SUB('track sign at the 8th Ave Concourse†') },
        ...RULER,
      ],
      platforms: [
        ...[1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21].map(r => ({ at: P(300, 0, LV.rail), track: r, dx: 10, dy: 0, cls: 'num', narrow: r === 1 || r === 21, html: 'Track ' + r })),
        { at: P(20, 11, LV.platform), dx: -100, dy: 40, html: HL('Tracks 1-4') + '<br>' + SUB('NJ Transit only') },
        { at: P(-100, 50.5, LV.platform), dx: -60, dy: 0, html: HL('Tracks 5-12') + '<br>' + SUB('Amtrak and NJ Transit') },
        { at: P(-100, 98.5, LV.platform), dx: -60, dy: 0, html: HL('Tracks 13-16') + '<br>' + SUB('Amtrak, NJ Transit and LIRR') },
        { at: P(-40, 131.5, LV.platform), dx: -60, dy: -50, html: HL('Tracks 17-21') + '<br>' + SUB('LIRR') },
      ],
      direction: [
        { at: P(-2, 58, LV.rail + 4.4), dx: -10, dy: -100, html: HL('Front of the train') + '<br>' + SUB('8th Ave end, toward New Jersey') + '<br>' + SUB('first car, a quiet car on weekdays†') },
        { at: P(202, 58.5, LV.rail + 4.4), dx: 0, dy: -100, html: HL('Rear of the train') + '<br>' + SUB('7th Ave end') + '<br>' + SUB('last car, also a quiet car†') },
        { at: P(100, 58, LV.rail + 4.4), dx: 0, dy: 60, cls: 'bg', html: HL('A train on track 9') + '<br>' + SUB('illustrative') },
        { at: P(-230, 28, LV.platform), dx: -20, dy: 60, html: HL('West to the North River Tunnels') },
        { at: P(246, 25, LV.rail), dx: 40, dy: 50, html: HL('Tracks 1-4 end here') + '<br>' + SUB('under 7th Ave') },
        { at: P(0, -24, LV.platform), dx: 0, dy: 0, cls: 'st', html: '8th Ave' },
        { at: P(274, -24, LV.platform), dx: 0, dy: 0, cls: 'st', html: '7th Ave' },
      ],
      tunnel: [],
      walk: [],
      exits: [],
    }
    LAB.tunnel = hud.labels
    // the finale: a label that rides on the front of the train, the throat, then the river cut from hudson.js
    const trainAt = { get x() { return along(trainS)[0] }, get y() { return along(trainS)[1] }, get z() { return along(trainS)[2] }, lift: 4.5 }
    const RIDE_TRAIN = { at: trainAt, dx: 0, dy: -70, cls: 'keep ride', html: HL('Your train') + '<br>' + SUB('track 9, to New Jersey') }
    const hudPick = re => hud.labels.filter(L => re.test(L.html) && !L.rulerNJ && !L.rulerM && !L.fixed).map(L => ({ ...L, drop: true }))
    LAB.depart = [
      RIDE_TRAIN,
      { at: P(-150, 58, LV.rail), dx: -20, dy: 90, html: HL('The throat') + '<br>' + SUB('the tracks draw together west of 8th Ave') },
      { at: P(0, -40, ZS), dx: 0, dy: 0, cls: 'st', html: '8th Ave' },
      { at: P(-274, -30, ZS), dx: 0, dy: 0, cls: 'st', html: '9th Ave' },
      { at: P(-548, -10, ZS), dx: 0, dy: 0, cls: 'st', html: '10th Ave' },
      (() => { const q = hud.southPath.find(p => p[0] <= hud.data.nrt.portal_e - 0.1) || hud.southPath[0], x = q[0]; return { at: { x, y: q[1] - 1, z: q[2], lift: hud.data.nrt.axis_above_tor + hud.data.nrt.r_out }, dx: -30, dy: -110, html: HL('10th Ave portal') + '<br>' + SUB('the North River Tunnels begin') } })(),
      { at: P(-700, 160, 0), dx: -10, dy: -60, cls: 'lt', html: 'West Side Yard' },
    ]
    LAB.river = [
      { ...RIDE_TRAIN, html: HL('Your train') + '<br>' + SUB('drawn in the south tube') },
      ...hudPick(/Riverbed|low point|Manhattan bulkhead|Weehawken waterfront|Bergen Hill portal|Bergen Hill, the|silt|bedrock|Manhattan shaft|Weehawken shaft|Gateway Hudson Tunnel|Hudson Yards casing|Casing section 3|12th Ave shaft|access shaft|New portal|Secaucus|Meadowlands/),
      // the depth ruler in the river by the Manhattan bulkhead
      ...hud.labels.filter(L => L.rulerM),
      { at: P(-1500, 81, -18), dx: 20, dy: -120, wide: true, html: HL('North River Tunnels, 1910') + '<br>' + SUB('two single-track tubes; the cut runs along the south one') },
      // the long rock leg under New Jersey gets its own callout, so every third of the ride has a label
      (() => { const q = hud.southPath.reduce((m, p) => Math.abs(p[0] + 3500) < Math.abs(m[0] + 3500) ? p : m); return { at: P(q[0], q[1], q[2] + 5.5), dx: 10, dy: 90, html: HL('Through the Palisades') + '<br>' + SUB('solid rock from Weehawken to North Bergen; the tubes climb about 1.3 percent to the portal') } })(),
    ]
    LAB.river = LAB.river.map(L => L.gw && !/casing|Casing|12th Ave|access shaft/.test(L.html) || /Gateway/.test(L.html) ? { ...L, wide: true } : L)
      .map(L => /low point/.test(L.html) ? { ...L, scene: { ...(L.scene || {}), riverN: { html: HL('Tunnel low point') + '<br>' + SUB('rails 90 ft below sea level') } } }
        : /Manhattan shaft|Weehawken shaft/.test(L.html) ? { ...L, dx: 0, dy: -60 }
          : /casing|Casing/.test(L.html) ? { ...L, dy: 70, html: L.html.replace(/<br>.*/, '') }
            : /12th Ave shaft/.test(L.html) ? { ...L, dy: -60, html: HL('Gateway 12th Ave shaft†') }
              : /access shaft/.test(L.html) ? { ...L, dy: -50, wide: true, html: HL('Gateway NJ access shaft†') + '<br>' + SUB('800 m south of the cut') }
                : /Bergen Hill, the/.test(L.html) ? { ...L, at: P(-4380, 118, 56), dx: 0, dy: -40 }
                  : /New portal/.test(L.html) ? { ...L, dx: 20, dy: 70, html: HL('Gateway NJ portal†') + '<br>' + SUB('Tonnelle Ave, about 600 ft south') } : L)
    LAB.city = [
      { at: P(130, 80, LV.rail), dx: -30, dy: -60, html: HL('Penn Station') + '<br>' + SUB('NJ Transit, Amtrak and LIRR') },
      { at: P(274, 190, 7.0), dx: 24, dy: 60, html: '<span class="bl r">1</span><span class="bl r">2</span><span class="bl r">3</span> ' + SUB('7th Ave') },
      { at: P(-4, 946, 2.3), dx: -14, dy: -60, html: '<span class="bl b">A</span><span class="bl b">C</span><span class="bl b">E</span> ' + SUB('8th Ave') },
      { at: P(547, 132, -5.2), dx: 90, dy: -110, html: HL('Herald Square') + '<br>' + SUB('B D F M and N Q R W') },
      { at: P(549, 82, 0.6), dx: 20, dy: 70, html: HL('PATH') + '<br>' + SUB('33rd St, to New Jersey') },
      { at: P(-830, 256, -28.8), dx: -20, dy: -60, html: '<span class="bl p">7</span> ' + HL('34 St–Hudson Yards') + '<br>' + SUB('about 125 ft down') },
      { at: P(1128, 1030, 0), dx: 20, dy: -60, html: HL('Grand Central') + '<br>' + SUB('Metro-North, the 4 5 6 and 7, the LIRR below') },
      { at: P(-1500, 78, -20), dx: -10, dy: 70, cls: 'keep', html: HL('North River Tunnels') + '<br>' + SUB('to New Jersey') },
      { at: P(2234, 245, -26), dx: 10, dy: 70, html: HL('East River Tunnels') + '<br>' + SUB('Amtrak and LIRR, to Queens') },
    ]
    // the lines cross under the city labels, so these get a paper backing rather than a halo
    LAB.city = LAB.city.map(L => ({ ...L, cls: ((L.cls || '') + ' bg').trim() }))
    // the river labels sit on the cut face and its lines, so they get the same backing (not the depth ruler's numbers)
    LAB.river = LAB.river.map(L => L.fixed || /Your train/.test(L.html) ? L : { ...L, cls: ((L.cls || '') + ' bg').trim() })
    for (const k of ['depart', 'river', 'city']) LAB[k] = LAB[k].map(L => /Your train/.test(L.html) || (k === 'city' && /North River/.test(L.html)) ? L : { ...L, drop: true })
    // the rivers and the shores across them, plain and without leaders; left out where they would collide
    LAB.city.push(
      { at: P(-1750, 1800, 0.4), dx: 0, dy: 0, nolead: true, drop: true, cls: 'wl', scene: { cityN: { at: P(-1580, 1900, 0.4) } }, html: 'Hudson River' },
      { at: P(2450, 800, 0.4), dx: 0, dy: 0, nolead: true, drop: true, cls: 'wl', scene: { cityN: { at: P(2280, 900, 0.4) } }, html: 'East River' },
      { at: P(-2750, 1500, ZS), dx: 0, dy: 0, nolead: true, drop: true, cls: 'ld', html: 'New Jersey' },
      { at: P(3300, 1800, ZS), dx: 0, dy: 0, nolead: true, drop: true, cls: 'ld', html: 'Queens' },
      { at: P(2700, 2300, ZS), dx: 0, dy: 0, nolead: true, drop: true, cls: 'ld', html: 'Roosevelt Island' },
    )
    const EXIT_TXT = {
      '7av32': ['7th Ave & 32nd St', 'main entrance'], '7av31': ['7th Ave & 31st St', 'NJ Transit entrance'],
      eeg33: ['33rd St at 7th Ave', 'East End Gateway, LIRR'], lirr34: ['34th St west of 7th Ave', 'LIRR entrance'],
      opp33: ['One Penn Plaza lobby†', '33rd St to 34th St'],
      '8av33msg': ['8th Ave & 33rd St', 'MSG corner'], '8av31msg': ['8th Ave & 31st St', 'MSG corner'],
      mth8av33: ['8th Ave at 33rd St', 'Moynihan, north door'], mth8av31: ['8th Ave at 31st St', 'Moynihan, south door'],
      mth31: ['31st St, 8th-9th Aves', 'Moynihan, taxis'], mth33: ['33rd St, 8th-9th Aves', 'Moynihan, rideshare'],
      farleypo: ['Farley Building stair', 'post office, not trains'],
      el618: ['33rd St elevator to the 1 2 3', 'NW corner of 7th Ave, also to the LIRR Concourse'],
    }
    const EXIT_SHORT = {
      '7av32': '7th & 32nd', '7av31': '7th & 31st', eeg33: '33rd near 7th', lirr34: '34th near 7th', opp33: 'One Penn Plaza',
      '8av33msg': '8th & 33rd', '8av31msg': '8th & 31st', mth8av33: 'Moynihan, 33rd', mth8av31: 'Moynihan, 31st',
      mth31: 'Moynihan taxis', mth33: 'Moynihan rideshare', farleypo: 'Post office stair', el618: '33rd St elevator to the 1 2 3',
    }
    const SIGN = {
      main: '<span class="sg sg-njt">Penn Station</span>', njt7: '<span class="sg sg-njt">NJ TRANSIT</span>',
      lirr: '<span class="sg sg-lirr">LIRR</span>', moynihan: '<span class="sg sg-mth">Moynihan Train Hall</span>',
    }
    // phones keep the station's corners and the 1 2 3 elevator; the Moynihan side doors and the post office stair are desktop only
    const EXIT_NARROW = new Set(['7av32', '7av31', 'eeg33', 'lirr34', 'el618', '8av33msg', '8av31msg', 'mth8av33', 'mth8av31'])
    const EXIT_POS = {
      '7av32': [50, 0], '7av31': [50, 40], eeg33: [50, -30], lirr34: [40, -40], opp33: [-30, -60],
      '8av33msg': [40, -110], '8av31msg': [30, 120], mth8av33: [-50, -70], mth8av31: [-40, 90],
      mth31: [-40, 60], mth33: [-40, -60], farleypo: [-90, 0], el618: [-60, -40],
    }
    for (const e of entrances) {
      const [dx, dy] = EXIT_POS[e.id] || [30, -30]
      const [t, sub] = EXIT_TXT[e.id] || [e.name, '']
      const sign = e.id === 'farleypo' ? '<span class="sg sg-po">U.S. Post Office</span>' : (SIGN[e.lands] || '<span class="sg sg-njt">Penn Station</span>')
      LAB.exits.push({ at: P(e.xy[0], e.xy[1], ZS + 9), dx, dy, html: (e.id === 'el618' ? '' : sign + '<br>') + HL(t) + '<br>' + SUB(sub), exit: EXIT_SHORT[e.id] || t, wideOnly: !EXIT_NARROW.has(e.id) })
    }
    for (const [x, y, t] of [[274, -60, '7th Ave'], [0, -60, '8th Ave'], [-274, -40, '9th Ave'], [130, -8, 'W 31st St'], [136, 156, 'W 33rd St'], [96, 241, 'W 34th St']])
      LAB.exits.push({ at: P(x, y, ZS), dx: 0, dy: 0, cls: 'st', html: t })
    LAB.exits.push({ at: P(9, 140, ZS), dx: -30, dy: 40, wide: true, html: '<span class="sg sg-taxi">TAXI</span> ' + SUB('approximate') })
    LAB.exits.push({ at: P(260.6, 37, ZS), dx: 40, dy: 80, wide: true, html: '<span class="sg sg-taxi">TAXI</span> ' + SUB('approximate') })
    LAB.exits.push({ at: P(-142, 14, ZS), dx: 0, dy: 50, html: '<span class="sg sg-taxi">TAXI</span> ' + SUB('Moynihan stand') })

    // ---------------------------------------------------------- label rendering
    let curLabels = []
    const tmpV = new THREE.Vector3()
    function anchorWorld(a) {
      const h = hOf(a.z)
      return tmpV.set(a.x, (h < 0 ? h * under.scale.y : h) + (a.lift || 0), -a.y) // lift: true metres above the stretched anchor
    }
    function setLabels(key, sid) {
      labelLayer.innerHTML = ''; curLabels = []
      const narrow = stage.clientWidth < 600
      const njRuler = narrow && sid === 'crossing'
      keyList.innerHTML = ''; keyList.style.display = 'none'
      for (const L0 of LAB[key] || []) {
        const ov = L0.scene && (narrow && L0.scene[sid + 'N'] || L0.scene[sid])
        let L = ov ? { ...L0, ...ov } : L0
        if (narrow && L.wide) continue
        if (L.hideIn && L.hideIn.includes(sid)) continue
        if (L.rulerNJ && !njRuler) continue
        if (L.rulerM && njRuler) continue
        if (narrow && L.track && !L.narrow) continue
        if (narrow && L.wideOnly) continue
        if (narrow && key === 'exits' && L.exit) L = { ...L0, html: HL(L0.exit), dx: L0.dx > 0 ? 12 : -12, dy: L0.dy > 0 ? 18 : -18 }
        if (narrow && L.track) L = { ...L, column: true }
        const d = el('div', 'px-l halo ' + (L.cls || ''), labelLayer, L.html)
        d.style.opacity = 0
        curLabels.push({ L, d, w: 0, h: 0 })
      }
      requestAnimationFrame(() => { for (const c of curLabels) { c.w = c.d.offsetWidth; c.h = c.d.offsetHeight } })
    }
    function trackAnchor(r) { const t = layout.tracks.find(t => t.id === r); return t ? t.y : 0 }
    let svgShown = null
    function drawLabels(show) {
      const W = stage.clientWidth, H = stage.clientHeight
      let paths = ''
      const cr = cap.parentNode === stage ? { x0: cap.offsetLeft - 6, y0: cap.offsetTop - 6, x1: cap.offsetLeft + cap.offsetWidth + 6, y1: cap.offsetTop + cap.offsetHeight + 6 } : { x0: -9, y0: -9, x1: -9, y1: -9 }
      const placed = [cr, { x0: W - 70, y0: 0, x1: W, y1: 66 }, { x0: W - Math.max(260, badge.offsetWidth + 20), y0: H - Math.max(44, badge.offsetHeight + 16), x1: W, y1: H }, { x0: 0, y0: H - 40, x1: 200, y1: H }]
      if (W < 600) placed.push({ x0: 0, y0: H - 46, x1: Math.min(W, gDepth.offsetWidth + 24), y1: H })
      if (secBox.style.display !== 'none') placed.push({ x0: secBox.offsetLeft - 4, y0: secBox.offsetTop - 4, x1: secBox.offsetLeft + secBox.offsetWidth + 4, y1: secBox.offsetTop + secBox.offsetHeight + 4 })
      if (rideBar.style.display !== 'none' && rideBar.parentNode === stage) placed.push({ x0: rideBar.offsetLeft - 4, y0: rideBar.offsetTop - 4, x1: rideBar.offsetLeft + rideBar.offsetWidth + 4, y1: rideBar.offsetTop + rideBar.offsetHeight + 4 })
      const hit = (r, pad = 3) => placed.some(q => r.x0 < q.x1 + pad && r.x1 > q.x0 - pad && r.y0 < q.y1 + pad && r.y1 > q.y0 - pad)
      const leaders = []
      const segHit = (q, r, pad = 2) => Math.min(q[0], q[2]) < r.x1 + pad && Math.max(q[0], q[2]) > r.x0 - pad && Math.min(q[1], q[3]) < r.y1 + pad && Math.max(q[1], q[3]) > r.y0 - pad
      // candidate leaders from the anchor (sx, sy) to the label box r: vertical then horizontal, or horizontal then vertical
      function leaderRoutes(sx, sy, r) {
        if (sx >= r.x0 - 2 && sx <= r.x1 + 2) {
          if (sy > r.y1) return [[[sx, sy, sx, r.y1 + 2]]]
          if (sy < r.y0) return [[[sx, sy, sx, r.y0 - 2]]]
          return [[]]
        }
        const cy = (r.y0 + r.y1) / 2, ex = sx < r.x0 ? r.x0 - 4 : r.x1 + 4
        const out = [[[sx, sy, sx, cy], [sx, cy, ex, cy]]]
        const hx = sx < r.x0 ? r.x0 + 8 : r.x1 - 8
        if (sy > r.y1 + 6) out.push([[sx, sy, hx, sy], [hx, sy, hx, r.y1 + 2]])
        if (sy < r.y0 - 6) out.push([[sx, sy, hx, sy], [hx, sy, hx, r.y0 - 2]])
        return out
      }
      // narrow screens: track numbers go in a fixed, ordered column at the right edge
      const col = curLabels.filter(c => c.L.column)
      if (col.length) {
        const pts = col.map(c => { const v = anchorWorld(P(c.L.at.x, trackAnchor(c.L.track), c.L.at.z)).project(cam); return { c, sx: (v.x + 1) / 2 * W, sy: (1 - v.y) / 2 * H } })
        pts.sort((a, b) => a.sy - b.sy)
        // each at its own track where there is room, pushed down only as far as needed to clear the one above
        let below = -1e9
        pts.forEach((p, i) => {
          const ly = Math.max(p.sy - p.c.h / 2, below + 1), lx = W - p.c.w - 6
          below = ly + p.c.h
          p.c.d.style.transform = `translate(${Math.round(lx)}px, ${Math.round(ly)}px)`
          p.c.d.style.opacity = show ? 1 : 0
          if (show) paths += `M${p.sx},${p.sy}L${lx - 10},${ly + p.c.h / 2}H${lx - 3}`
          placed.push({ x0: lx, y0: ly, x1: lx + p.c.w, y1: ly + p.c.h })
        })
      }
      const ordered = curLabels.filter(c => c.L.fixed).concat(curLabels.filter(c => !c.L.fixed))
      for (const c of ordered) {
        if (c.L.column) continue
        const a = c.L.track ? P(c.L.at.x, trackAnchor(c.L.track), c.L.at.z) : c.L.at
        const v = anchorWorld(a).project(cam)
        const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H
        const em = W < 600 ? 20 : 4, off = v.z > 1 || sx < em || sx > W - em || sy < 4 || sy > H - 4 // phones: an anchor at the very edge gets no label
        const { dx, dy } = c.L
        const plain = c.L.cls === 'st' || c.L.cls === 'num' || c.L.cls === 'nj' || c.L.nolead
        let lx, ly
        if (dx > 0) lx = sx + dx; else if (dx < 0) lx = sx + dx - c.w; else lx = sx - c.w / 2
        if (dx === 0 && dy !== 0) ly = dy < 0 ? sy + dy - c.h : sy + dy; else ly = sy + dy - c.h / 2
        if (c.L.fixed) {
          c.d.style.transform = `translate(${Math.round(lx)}px, ${Math.round(ly)}px)`
          c.d.style.opacity = show && !off ? 1 : 0
          if (show && !off) placed.push({ x0: lx, y0: ly, x1: lx + c.w, y1: ly + c.h })
          continue
        }
        // keep on the stage, out of the caption and off other labels; leaders are right-angle elbows that
        // must not cross other labels, and a label must not sit on an earlier leader
        let dir = dy < 0 ? -1 : 1
        const lx0 = lx
        let best = null
        for (let k = 0; k < 48; k++) {
          lx = Math.max(6, Math.min(W - c.w - 6, lx)); ly = Math.max(6, Math.min(H - c.h - 6, ly))
          const r = { x0: lx, y0: ly, x1: lx + c.w, y1: ly + c.h }
          if (!hit(r) && !leaders.some(q => segHit(q, r))) {
            const routes = plain ? [[]] : leaderRoutes(sx, sy, r)
            let rb = null, nb = 1e9
            for (const R of routes) { const n = R.reduce((a, q) => a + placed.filter(p => segHit(q, p, 4)).length, 0); if (n < nb) { nb = n; rb = R } }
            if (!best || nb < best.n) best = { lx, ly, route: rb, n: nb }
            if (nb === 0) break
          }
          // then try the other side of the anchor (above for below), then the other side sideways
          if (k === 15) { dir = -dir; lx = lx0; ly = dy < 0 ? sy - dy : sy - dy - c.h }
          else if (k === 31) { dir = -dir; ly = sy + dy - c.h / 2; lx = dx >= 0 ? sx - Math.abs(dx) - c.w : sx + Math.abs(dx) }
          else ly += dir * 9
        }
        if (best) { lx = best.lx; ly = best.ly }
        else if (c.L.cls === 'lt' || c.L.drop) { c.d.style.opacity = 0; continue } // a minor landmark with no free spot is left out
        if (window.__pxTest) c.d.dataset.a = `${Math.round(sx)},${Math.round(sy)},${best ? best.n : 'x'}`
        c.d.style.transform = `translate(${Math.round(lx)}px, ${Math.round(ly)}px)`
        const vis = show && !off
        c.d.style.opacity = vis ? 1 : 0
        if (!vis) continue
        placed.push({ x0: lx, y0: ly, x1: lx + c.w, y1: ly + c.h })
        if (plain) {
          if (c.L.cls === 'num' && dx !== 0 && dy === 0 && !c.L.nolead) paths += `M${sx},${sy}H${dx > 0 ? lx - 3 : lx + c.w + 3}`
          continue
        }
        const route = best ? best.route : leaderRoutes(sx, sy, { x0: lx, y0: ly, x1: lx + c.w, y1: ly + c.h })[0]
        for (const q of route) { paths += `M${q[0]},${q[1]}L${q[2]},${q[3]}`; leaders.push(q) }
        paths += `M${sx + 2.2},${sy}A2.2,2.2 0 1,1 ${sx - 2.2},${sy}A2.2,2.2 0 1,1 ${sx + 2.2},${sy}`
      }
      svg.innerHTML = `<path d="${paths}" fill="none" stroke="${C.ink}" stroke-width="0.9"/>`
      // the leaders fade in with their labels (.35s), so a leader never shows without its text
      if (show !== svgShown) {
        svgShown = show
        svg.style.transition = 'none'; svg.style.opacity = 0
        if (show) { void svg.getBoundingClientRect(); svg.style.transition = 'opacity .35s'; svg.style.opacity = 1 }
      }
      // north arrow: project grid north at the target
      const t0 = controls.target.clone(), t1 = t0.clone().add(new THREE.Vector3(0, 0, -50))
      const p0 = t0.project(cam), p1 = t1.project(cam)
      const ang = Math.atan2((p1.x - p0.x) * W, (p1.y - p0.y) * H) * 180 / Math.PI
      north.querySelector('.rot').setAttribute('transform', `rotate(${ang.toFixed(1)})`)
      const lab = north.querySelector('.lab'), ar = ang * Math.PI / 180
      lab.textContent = 'N'
      lab.setAttribute('x', (Math.sin(ar) * 21).toFixed(1)); lab.setAttribute('y', (-Math.cos(ar) * 21 + 3.5).toFixed(1))
    }

    // ---------------------------------------------------------- controls
    const sceneBtns = SCENES.map((s, i) => {
      const b = el('button', null, gScenes, `${i + 1}<span class="nm"> ${s.title}</span>`); b.title = s.title; b.onclick = () => go(i); return b
    })
    const prevB = el('button', null, gNav, '&larr;<span class="nm"> Back</span>')
    const stepL = el('span', 'px-stepn', gNav)
    const nextB = el('button', null, gNav, '<span class="nm">Next </span>&rarr;')
    prevB.setAttribute('aria-label', 'Previous step'); nextB.setAttribute('aria-label', 'Next step')
    prevB.onclick = () => { if (SCENES[cur].walk && walk && walk.prev()) return; go(Math.max(0, cur - 1)) }
    nextB.onclick = () => { if (SCENES[cur].walk && walk && walk.next()) return; go(Math.min(SCENES.length - 1, cur + 1)) }
    const resetB = el('button', null, gNav, '&#8634;<span class="nm"> Reset view</span>'); resetB.title = 'Reset view'; resetB.onclick = () => { if (SCENES[cur].walk && walk) walk.go(walk.index); else go(cur) }
    let grab = false
    const grabB = coarse ? el('button', 'px-grab', stage, 'Move view') : null
    if (grabB) {
      grabB.title = 'Drag to turn the view; tap again to scroll the page'
      grabB.onclick = () => { grab = !grab; grabB.classList.toggle('on', grab); stage.classList.toggle('grab', grab); controls.enabled = grab && !SCENES[cur].walk }
    }
    // swipe sideways on the stage for the next or previous step (not in the walk, where a sideways drag looks around)
    {
      let sw = null
      stage.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch' && !grab && !SCENES[cur].walk) sw = { x: ev.clientX, y: ev.clientY, t: performance.now(), id: ev.pointerId } }, true)
      const end = ev => {
        if (!sw || ev.pointerId !== sw.id) return
        const dx = ev.clientX - sw.x, dy = ev.clientY - sw.y, dt = performance.now() - sw.t; sw = null
        if (Math.abs(dx) > 50 && Math.abs(dx) > 1.6 * Math.abs(dy) && dt < 1500) (dx < 0 ? nextB : prevB).onclick()
      }
      stage.addEventListener('pointerup', end, true)
      stage.addEventListener('pointercancel', () => { sw = null }, true)
    }
    el('span', 'px-lab-sm', gDepth, coarse || innerWidth < 600 ? 'Depth below street' : 'Depth')
    const VES = [1, 3]
    const veBtns = VES.map(v => { const b = el('button', null, gDepth, v === 1 ? 'True' : v + '×'); b.onclick = () => setVE(v); return b })

    // ---------------------------------------------------------- state and tweening
    let cur = 0, tw = null, veNow = 3, veUser = null
    const opNow = {}
    for (const k in layers) opNow[k] = 1
    const NO_DW = new Set(['bldgPenn', 'plat', 'pit'])
    function applyOpacity(op) {
      for (const k in layers) {
        const o = op[k] ?? (k === 'connsC' || k === 'ruler2' || k === 'river' ? 0 : k === 'ruler' || k === 'rim' ? 1 : OP_BASE[k] ?? 1)
        opNow[k] = o
        for (const m of layers[k]) {
          const o2 = o * m.userData.base * (m.userData.mul ?? 1); m.opacity = o2; m.visible = o2 > (k === 'bldg' || k === 'bldgPenn' ? 0.04 : 0.01)
          // faded solids stop hiding what is behind them (e.g. the Garden over the stair links)
          if (m.userData.dw0 === undefined) m.userData.dw0 = m.depthWrite
          m.depthWrite = m.userData.dw0 && (o2 > 0.6 || !NO_DW.has(k))
        }
      }
    }
    function targetOp(s) {
      const o = { ...OP_BASE, ...(s.op || {}) }
      o.connsC = s.connColor ? 1 : 0
      o.box = s.op?.box ?? 0
      const tun = !!s.tun
      if (s.connColor) o.conns = 0.15
      o.ruler = ['concourse', 'stairs'].includes(s.id) ? 1 : 0
      o.ruler2 = 0
      o.river = 0
      o.hudsonRulerNJ = s.id === 'crossing' && stage.clientWidth < 600 ? 1 : 0
      o.trainL = tun ? 1 : (s.op?.trainL ?? 0)
      if (tun) o.train = 0
      o.pit = s.op?.pit ?? (['street', 'exits'].includes(s.id) ? 1 : 0)
      o.arrow = s.id === 'direction' ? 1 : 0
      o.rim = s.op?.rim ?? 1
      return o
    }
    function camState() {
      const off = cam.position.clone().sub(controls.target)
      const r = off.length()
      const elv = Math.asin(off.y / r) * 180 / Math.PI
      const az = Math.atan2(off.x, off.z) * 180 / Math.PI // camera south of target is +z in world
      const W = stage.clientWidth || 1
      const span = (cam.right - cam.left) / cam.zoom
      void W
      return { target: controls.target.clone(), az, el: elv, span }
    }
    function setCam(target, az, elv, span) {
      const r = 6000, a = az * Math.PI / 180, e = elv * Math.PI / 180
      controls.target.copy(target)
      cam.position.set(target.x + r * Math.cos(e) * Math.sin(a), target.y + r * Math.sin(e), target.z + r * Math.cos(e) * Math.cos(a))
      cam.zoom = (cam.right - cam.left) / span
      cam.updateProjectionMatrix(); cam.lookAt(target)
    }
    function worldTarget(t, ve) { const h = hOf(t[2]); return new THREE.Vector3(t[0], h < 0 ? h * ve : h, -t[1]) }
    // first-person walk (walk3d.js), loaded the first time its scene opens
    let walk = null, walkLoading = null
    // caption: a title, the text and a note. Under the canvas on narrow screens it shows the title and the first
    // sentence, with "more" for the rest.
    function capHTML(n, title, text, note, cls, of) {
      const m = (text || '').match(/^(.+?[.!?])(\s.*)?$/s), lead = m ? m[1] : (text || ''), rest = m && m[2] ? m[2] : ''
      return `<h3><span class="n ${cls || ''}">${n}</span>${title}${of ? ` <span class="of">${of}</span>` : ''}</h3><span class="lead">${lead}</span><span class="rest">${rest}</span>${note ? `<div class="nt">${note}</div>` : ''}${rest || note ? '<button class="more">more</button>' : ''}`
    }
    cap.addEventListener('click', ev => { if (ev.target.classList.contains('more')) { cap.classList.toggle('open'); ev.target.textContent = cap.classList.contains('open') ? 'less' : 'more'; if (cap.parentNode === stage) dirty = true } })
    function walkCaption(k, st, n) {
      if (!SCENES[cur].walk) return
      cap.classList.remove('open')
      cap.innerHTML = capHTML(k + 1, st.title, st.text, st.note, 'r', `step ${k + 1} of ${n}`)
      stepL.innerHTML = `<b>Walk ${k + 1} of ${n}</b>`
    }
    function openWalk() {
      root.classList.add('walking')
      controls.enabled = false
      if (walk) { walk.show(); return }
      cap.innerHTML = capHTML(cur + 1, 'Walk it', 'Loading…')
      walkLoading = walkLoading || import(new URL('./walk3d.js', import.meta.url).href)
        .then(m => m.createWalk(THREE, stage, { onStop: walkCaption }))
        .then(w => { walk = w; S.walk = w; if (SCENES[cur].walk) walk.show() })
        .catch(err => { cap.innerHTML = 'Could not load the walk: ' + err.message; console.error(err) })
    }
    // ---------------------------------------------------------- the finale: the train leaves and the camera follows it
    let ride = null
    const rideBar = el('div', 'px-ride', stage)
    const replayB = el('button', null, rideBar, '&#8634; Replay')
    const rideProg = el('div', 'px-ride-p', rideBar), rideFill = el('i', null, rideProg)
    rideProg.title = 'Drag to move the train'
    replayB.onclick = () => { if (SCENES[cur].ride) startRide(SCENES[cur]) }
    {
      // drag along the bar to move the train back and forth; it plays on from where you let go
      const seek = ev => { if (!ride) return; const r = rideProg.getBoundingClientRect(); ride.scrubP = Math.max(0, Math.min(1, (ev.clientX - r.left - 10) / (r.width - 20))); ride.done = false; kick() }
      rideProg.addEventListener('pointerdown', ev => { rideProg.setPointerCapture(ev.pointerId); seek(ev); ev.preventDefault() })
      rideProg.addEventListener('pointermove', ev => { if (rideProg.hasPointerCapture(ev.pointerId)) seek(ev) })
      const up = ev => { if (!ride || ride.scrubP == null) return; ride.t0 = performance.now() - ride.scrubP * ride.R.dur; ride.scrubP = null; void ev; kick() }
      rideProg.addEventListener('pointerup', up); rideProg.addEventListener('pointercancel', up)
    }
    const smooth = t => t * t * (3 - 2 * t)
    // an inset cross-section at the front of the train, true scale, looking west: both tubes, water, silt and rock
    const secBox = el('div', 'px-sec', stage)
    secBox.style.display = 'none'
    const HD = hud.data, nrtD = HD.nrt
    const interpT = (T, x, i0 = 0, i1 = 1) => { for (let i = 0; i < T.length - 1; i++) { const a = T[i], b = T[i + 1]; if ((x - a[i0]) * (x - b[i0]) <= 0) return a[i1] + (b[i1] - a[i1]) * (x - a[i0]) / ((b[i0] - a[i0]) || 1) } return null }
    const cutRows = HD.cut.map(c => [c[0], c[2], Math.min(c[2], c[3]), c[4]])
    function sectionSVG(x) {
      const tor = interpT(nrtD.tor_table, x), zg = interpT(cutRows, x, 0, 1), zr = Math.max(HD.base, interpT(cutRows, x, 0, 2))
      if (tor == null || zg == null) return ''
      const wet = (interpT(cutRows, x, 0, 3) ?? 0) > 0.5 // the cut's water flag, the same water the block draws
      const ax = tor + nrtD.axis_above_tor, R0 = nrtD.r_out, R1 = nrtD.r_in, sp = nrtD.spacing
      // fit the depth from the surface to below the tubes into the box, at the same scale across and down
      // deep under Bergen Hill the surface is cut off above the box; the tubes stay at least 3 px per metre
      const W = secBox.clientWidth || 160, H = stage.clientWidth < 600 ? 74 : 116, surf = Math.max(wet ? 0.4 : zg, zg) + 1.5, bot = ax - R0 - 6
      const k = Math.max(3, Math.min(4, (H - 4) / (surf - bot), (W - 16) / (sp + 2 * R0 + 8))), top = Math.min(surf, bot + (H - 4) / k)
      const Y = z => 4 + (top - z) * k, X = d => W / 2 + d * k, f = v => Math.round(v * 10) / 10
      const hS = X(-sp / 2), hN = X(sp / 2)
      let o = `<rect x="0" y="${f(Y(zg))}" width="${W}" height="2000" fill="#e3d8bd"/>`
      if (zr < zg - 0.2) o += `<rect x="0" y="${f(Y(zr))}" width="${W}" height="2000" fill="#cdc7ba"/><line x1="0" x2="${W}" y1="${f(Y(zr))}" y2="${f(Y(zr))}" stroke="#7d7666" stroke-dasharray="3 2"/>`
      else o = `<rect x="0" y="${f(Y(zg))}" width="${W}" height="2000" fill="#cdc7ba"/>`
      if (wet) o = `<rect x="0" y="${f(Y(0.4))}" width="${W}" height="${f(Math.max(0, Y(zg) - Y(0.4)))}" fill="#cfe0ea"/>` + o
      o += `<line x1="0" x2="${W}" y1="${f(Y(zg))}" y2="${f(Y(zg))}" stroke="#5a5a5a"/>`
      for (const [cx, mine] of [[hS, true], [hN, false]]) {
        o += `<circle cx="${f(cx)}" cy="${f(Y(ax))}" r="${f(R0 * k)}" fill="#6b665c"/><circle cx="${f(cx)}" cy="${f(Y(ax))}" r="${f(R1 * k)}" fill="#fbfaf6"/>`
        if (mine) o += `<rect x="${f(cx - 1.5 * k)}" y="${f(Y(tor + 4.2))}" width="${f(3 * k)}" height="${f(4 * k)}" fill="#1a2b57"/>`
      }
      const ft = Math.round(-tor / 0.3048)
      o += `<text x="${f(hS)}" y="${f(Y(ax) + R0 * k + 11)}" text-anchor="middle">yours</text><text x="${f(hN)}" y="${f(Y(ax) + R0 * k + 11)}" text-anchor="middle">north</text>`
      if (Y(zg) > 16) o += `<text x="4" y="${f(Y(zg) - 3)}" class="s">${wet ? 'riverbed' : 'ground'}</text>`
      else if (Y(zg) >= 0) o += `<text x="4" y="${f(Y(zg) + 12)}" class="s">ground</text>`
      else o += `<text x="4" y="13" class="s">ground ${Math.round((zg - tor) / 0.3048)} ft above the rails</text>`
      const sc = Math.round(10 * k) / 10
      void sc
      // phones: one line along the bottom of the stage instead of the drawing
      if (stage.clientWidth < 600) { const up = Math.round((zg - tor) / 0.3048); return `<div class="ln"><b>Rails ${ft > 0 ? ft + ' ft below' : -ft + ' ft above'} sea level</b> · ${wet ? `riverbed ${up} ft above` : `${up} ft of ground above`}</div>` }
      return `<div class="h">Both tubes, looking west</div><svg width="${W}" height="${H}">${o}</svg><div class="s">rails ${ft > 0 ? ft + ' ft below' : -ft + ' ft above'} sea level · true scale</div>`
    }
    // monotone cubic (Fritsch-Carlson) through the pace knots [p, x], so the speed changes smoothly; it ends at rest
    function paceX(K, p) {
      const n = K.length, d = [], m = []
      for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]))
      m.push(d[0])
      for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2)
      m.push(0)
      for (let i = 0; i < n - 1; i++) {
        if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue }
        const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b
        if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i] }
      }
      let i = 0; while (i < n - 2 && p > K[i + 1][0]) i++
      const h = K[i + 1][0] - K[i][0], t = Math.max(0, Math.min(1, (p - K[i][0]) / h))
      const t2 = t * t, t3 = t2 * t
      return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * K[i + 1][1] + (t3 - t2) * h * m[i + 1]
    }
    function rideF(R, p) { // share of the distance covered at progress p: speeds up over R.accel, slows down over R.decel
      if (R.accel) { const a = R.accel; return (p < a ? p * p / (2 * a) : p - a / 2) / (1 - a / 2) }
      if (R.decel) { const a = R.decel, q = 1 - p; return 1 - (q < a ? q * q / (2 * a) : q - a / 2) / (1 - a / 2) }
      return p
    }
    function startRide(s, atEnd) {
      const R = s.ride, narrow = stage.clientWidth < 600, now = performance.now()
      ride = { R, keys: narrow && R.keysN ? R.keysN : R.keys, t0: now - (atEnd ? R.dur : 0), tb: now, s0: R.from != null ? sAtX(R.from) : sFront, s1: sAtX(R.to), from: camState(), free: false, done: false, scrubP: null }
      trainS = ride.s0
      kick()
    }
    function rideCam(p) {
      const K = ride.keys
      let i = 1; while (i < K.length - 1 && K[i].p < p) i++
      const a = K[i - 1], b = K[i], t = smooth(Math.max(0, Math.min(1, (p - a.p) / ((b.p - a.p) || 1))))
      const f = along(trainS)
      const at = k => {
        let x = f[0] - (k.lead || 0), y = f[1], z = lerp(f[2] + 2, 0, k.zw || 0)
        if (k.fw) { x = lerp(x, k.fix[0], k.fw); y = lerp(y, k.fix[1], k.fw); z = lerp(z, k.fix[2], k.fw) }
        return [x, y, z]
      }
      const A = at(a), B = at(b)
      let daz = b.az - a.az; while (daz > 180) daz -= 360; while (daz < -180) daz += 360
      return { target: worldTarget([lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t)], veNow), az: a.az + daz * t, el: lerp(a.el, b.el, t), span: Math.exp(lerp(Math.log(a.span), Math.log(b.span), t)) }
    }
    function rideStep(now) {
      if (!ride || ride.done) return false
      const el_ = now - ride.t0
      const p = ride.scrubP != null ? ride.scrubP : Math.min(1, el_ / ride.R.dur)
      trainS = ride.R.pace ? sAtX(paceX(ride.R.pace, p)) : ride.s0 + (ride.s1 - ride.s0) * rideF(ride.R, p)
      const fx = along(trainS)[0], inTube = fx < nrtD.portal_e - 8 && fx > nrtD.portal_x + 8
      secBox.style.display = inTube ? '' : 'none'
      if (inTube && (!ride.secX || Math.abs(ride.secX - fx) > 4)) { ride.secX = fx; secBox.innerHTML = sectionSVG(fx) }
      rideFill.style.width = `calc((100% - 20px) * ${p.toFixed(3)})`
      if (ride.R.fades) {
        for (const F of ride.R.fades) {
          const f = lerp(F.a, F.b, smooth(Math.max(0, Math.min(1, (p - F.p0) / (F.p1 - F.p0)))))
          for (const k of F.k) for (const m of layers[k] || []) m.userData.mul = f
        }
        if (!tw) applyOpacity(opNow)
      }
      if (!ride.free) {
        const c = rideCam(p)
        const b = ride.scrubP != null ? 1 : ease(Math.min(1, (now - ride.tb) / 1500)), f = ride.from
        if (b < 1) {
          let daz = c.az - f.az; while (daz > 180) daz -= 360; while (daz < -180) daz += 360
          setCam(f.target.clone().lerp(c.target, b), f.az + daz * b, lerp(f.el, c.el, b), Math.exp(lerp(Math.log(f.span), Math.log(c.span), b)))
        } else setCam(c.target, c.az, c.el, c.span)
      }
      if (p >= 1 && ride.scrubP == null && now - ride.tb > 1500) ride.done = true
      return true
    }
    function closeWalk() { root.classList.remove('walking'); controls.enabled = !coarse || grab; if (walk) walk.hide() }
    function go(i, instant) {
      const prev = cur
      cur = i
      sceneBtns.forEach((b, j) => b.classList.toggle('on', j === i))
      stepL.innerHTML = `<b>Step ${i + 1} of ${SCENES.length}</b><span class="sh">${SCENES[i].title}</span>`
      prevB.disabled = i === 0; nextB.disabled = i === SCENES.length - 1
      const s = SCENES[i]
      cap.classList.remove('open')
      const narrowCap = stage.clientWidth < 600
      cap.innerHTML = capHTML(i + 1, s.title, (narrowCap && s.textN) || s.text, s.note)
      if (s.walk) openWalk(); else closeWalk()
      // phones: the Hudson scenes are drawn as a flat side elevation in rows, still 3 times deep
      const flat = stage.clientWidth < 600 && s.tun
      prof.style.display = flat ? 'block' : 'none'
      gDepth.style.display = flat ? 'none' : ''
      if (flat) prof.innerHTML = profileSVG(hud.data, stage.clientWidth, stage.clientHeight, s.id)
      if (concMeshes.njt7) concMeshes.njt7.material.userData.mul = s.id === 'concourse' ? 0.4 : 1
      if (concMeshes.hilton) {
        const hm = concMeshes.hilton.material
        if (!hm.userData.c0) hm.userData.c0 = hm.color.clone()
        hm.color.copy(s.id === 'subway' ? new THREE.Color(PAL.r123 || '#ee352e') : hm.userData.c0)
        hm.userData.mul = s.id === 'subway' ? 1.15 : 1
      }
      veUser = null
      const from = { cam: camState(), ve: veNow, op: { ...opNow }, trainS }
      const toVe = s.ve
      const portrait = stage.clientHeight > stage.clientWidth * 1.05
      const narrowNow = stage.clientWidth < 600
      const cm = narrowNow && s.camN ? s.camN : portrait && s.camP ? s.camP : s.cam
      // fit: the visible width is the larger of the scene's width span and the
      // height it needs (about 0.55 of the span) divided by the stage aspect
      const asp = stage.clientHeight / Math.max(1, stage.clientWidth)
      const span = Math.max(portrait ? cm.span : 0, cm.span * Math.min(1, 0.55 / asp))
      const to = { target: worldTarget(cm.target, toVe), az: cm.az, el: cm.el, span: portrait ? cm.span : span, ve: toVe, op: targetOp(s) }
      for (const m of platMats) {
        m.color.copy(s.platNeutral ? new THREE.Color(PLAT_NEUTRAL) : m.userData.c0)
        m.userData.mul = s.platFocus && !s.platFocus.includes(m.userData.pid) ? 0.15 : 1
      }
      for (const m of layers.tracks || []) m.userData.mul = s.platFocus ? 0.35 : 1
      let daz = to.az - from.cam.az; while (daz > 180) daz -= 360; while (daz < -180) daz += 360
      setLabels(s.labels, s.id)
      tip.classList.add('hidden')
      if (!s.tun) trainS = sFront
      tw = { t0: performance.now(), dur: instant ? 0 : 1500, from, to, daz, noCam: !!s.ride }
      ride = null
      for (const k in layers) for (const m of layers[k]) if (m.userData.fadeMul) m.userData.mul = 1
      if (s.ride && s.ride.fades) for (const F of s.ride.fades) for (const k of F.k) for (const m of layers[k] || []) { m.userData.mul = F.a; m.userData.fadeMul = true }
      rideBar.style.display = s.ride ? '' : 'none'
      secBox.style.display = 'none'
      // stepping back onto a ride lands on its end state instead of replaying it
      if (s.ride) startRide(s, prev === i + 1 && !instant)
      if (s.id === 'city') loadUndercity()
      S.kick()
    }
    function setVE(v) {
      veUser = v
      tw = { t0: performance.now(), dur: 700, veOnly: true, from: { ve: veNow }, to: { ve: v } }
      S.kick()
    }
    function step(now) {
      if (!tw) return false
      const k = tw.dur ? Math.min(1, (now - tw.t0) / tw.dur) : 1, e = ease(k)
      if (tw.veOnly) {
        // keep the target on the same frame point while the depth stretches
        const tgt = controls.target, h0 = tgt.y / (tgt.y < 0 ? veNow : 1)
        veNow = lerp(tw.from.ve, tw.to.ve, e); setScaleVE(veNow)
        if (tgt.y < 0) { const d = h0 * veNow - tgt.y; tgt.y += d; cam.position.y += d }
      } else {
        const f = tw.from, t = tw.to
        veNow = lerp(f.ve, t.ve, e); setScaleVE(veNow)
        if (!tw.noCam) {
          const tg = f.cam.target.clone().lerp(t.target, e)
          const span = Math.exp(lerp(Math.log(f.cam.span), Math.log(t.span), e))
          setCam(tg, f.cam.az + tw.daz * e, lerp(f.cam.el, t.el, e), span)
        }
        const op = {}
        // the city lines leave in the first third of the tween, so they never mix into the river scene
        for (const key in layers) op[key] = lerp(f.op[key] ?? 1, t.op[key] ?? 1, key.startsWith('uc') && !(t.op[key] > 0) ? Math.min(1, e * 3) : e)
        applyOpacity(op)
      }
      if (k >= 1) { tw = null; drawLabels(true) }
      return true
    }

    // ---------------------------------------------------------- hover
    const ray = new THREE.Raycaster(); const mouse = new THREE.Vector2(); let hoverReq = null
    function tipHTML(u) {
      if (u.kind === 'plat') {
        const p = u.p, from = [...(reach[p.id] || [])].map(k => SHORT[k] || k)
        return `<b>Platform ${p.id}</b><br>Track${p.tracks.length > 1 ? 's ' + p.tracks.join(' and ') : ' ' + p.tracks[0]}<br><span class="m">${p.id === 10 ? '38-44' : p.width_ft} ft wide†, holds ${p.cars} cars†</span><br>Reached from: ${from.join(', ')}<br><span class="m">† 2021 white paper; not checked against a second source</span>`
      }
      if (u.kind === 'track') {
        const t = u.t
        const us = t.usage.map(x => x === 'NJT' ? 'NJ Transit' : x).join(', ') + '†'
        const dir = t.usage.includes('NJT') ? (t.stub ? 'Ends at 7th Ave†. Every train here leaves west to New Jersey.' : 'NJ Transit trains here leave west, front car at the 8th Ave end.') : 'LIRR trains leave east to Queens.'
        const plat = layout.platforms.find(p => p.tracks.includes(t.id))
        const fn = (t.id >= 13 && t.id <= 16) ? '<br><span class="m">NJ Transit uses 13-16 only occasionally. Amtrak\'s own page groups 13-14 with Amtrak/NJ Transit and 15-16 with the LIRR.</span>' : ''
        return `<b>Track ${t.id}</b> <span class="m">platform ${plat ? plat.id : '?'}</span><br>${us}<br>${dir}${fn}`
      }
      if (u.kind === 'conc') {
        const c = u.c
        return `<b>${c.name}</b><br>${/^tracks/.test(c.tracks || '') ? c.tracks.replace(/^t/, 'T') : 'Tracks: ' + c.tracks}${c.opened ? '<br><span class="m">Opened ' + c.opened + '</span>' : ''}${c.conf !== 'high' ? '<br><span class="m">Outline approximate.</span>' : ''}`
      }
      if (u.kind === 'ent') {
        const e = u.e
        return `<b>${e.name}</b><br>${e.corner}<br><span class="m">${e.types.join(', ')}${e.lands ? ' to the ' + (e.landsTxt || SHORT[e.lands] || e.lands) : ''}</span>`
      }
      if (u.kind === 'bus') {
        const t = u.p.tags
        return `<b>${t.name || 'Bus stop'}</b>${t.route_ref ? '<br>' + t.route_ref.replace(/;/g, ', ') : ''}`
      }
      return ''
    }
    renderer.domElement.addEventListener('pointermove', ev => {
      const r = renderer.domElement.getBoundingClientRect()
      mouse.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1)
      hoverReq = [ev.clientX - r.left, ev.clientY - r.top]
      S.kick()
    })
    renderer.domElement.addEventListener('pointerleave', () => { hoverReq = null; tip.classList.add('hidden') })
    function doHover() {
      if (!hoverReq) return
      const [mx, my] = hoverReq; hoverReq = null
      ray.setFromCamera(mouse, cam)
      const cand = pick.filter(m => {
        const k = m.userData.kind
        if (k === 'plat') return opNow.plat > 0.3
        if (k === 'track') return opNow.tracks > 0.3
        if (k === 'conc') return opNow.conc > 0.3
        if (k === 'ent') return opNow.exits > 0.3
        if (k === 'bus') return opNow.bus > 0.3
        return true
      })
      const hit = ray.intersectObjects(cand, false)
      // prefer tracks over the platform beside them, and entrances over everything
      hit.sort((a, b) => rank(a.object) - rank(b.object) || a.distance - b.distance)
      function rank(o) { return { ent: 0, bus: 0, track: 1, plat: 2, conc: 3 }[o.userData.kind] ?? 4 }
      if (!hit.length) { tip.classList.add('hidden'); return }
      tip.innerHTML = tipHTML(hit[0].object.userData)
      tip.classList.remove('hidden')
      const W = stage.clientWidth
      const tw_ = tip.offsetWidth
      tip.style.left = Math.min(W - tw_ - 6, mx + 14) + 'px'; tip.style.top = (my + 14) + 'px'
    }

    // ---------------------------------------------------------- loop
    let dirty = true, interacting = false
    controls.addEventListener('start', () => { interacting = true; if (tw && !tw.noCam) tw = null; if (ride) ride.free = true })
    controls.addEventListener('end', () => { interacting = false; kick() })
    controls.addEventListener('change', () => { dirty = true })
    function resize() {
      const narrow = root.clientWidth < 820
      if (narrow && cap.parentNode === stage) { root.insertBefore(cap, navBot.nextSibling); cap.classList.add('out') }
      if (!narrow && cap.parentNode !== stage) { stage.appendChild(cap); cap.classList.remove('out') }
      if (narrow && gNav.parentNode !== navBot) navBot.appendChild(gNav)
      // the ride's Replay and scrub bar: a row right above back/next on phones, the stage corner on desktop
      if (narrow && rideBar.parentNode === stage) { root.insertBefore(rideBar, navBot); rideBar.classList.add('out') }
      if (!narrow && rideBar.parentNode !== stage) { stage.appendChild(rideBar); rideBar.classList.remove('out') }
      if (!narrow && gNav.parentNode !== bar) bar.appendChild(gNav)
      // phones: Next is the rightmost cell under the thumb; Reset view moves into the stage corner beside Move view
      if (narrow && resetB.parentNode !== stage) { stage.appendChild(resetB); resetB.classList.add('px-reset'); resetB.innerHTML = '&#8634;'; resetB.setAttribute('aria-label', 'Reset view') }
      if (!narrow && resetB.parentNode !== gNav) { gNav.appendChild(resetB); resetB.classList.remove('px-reset'); resetB.innerHTML = '&#8634;<span class="nm"> Reset view</span>' }
      if (narrow) resetB.style.right = (grabB ? grabB.offsetWidth + 14 : 8) + 'px'
      const W = stage.clientWidth, H = stage.clientHeight
      renderer.setSize(W, H)
      svg.setAttribute('width', W); svg.setAttribute('height', H)
      const span0 = 1000, a = H / W
      const z = cam.zoom
      cam.left = -span0 / 2; cam.right = span0 / 2; cam.top = span0 * a / 2; cam.bottom = -span0 * a / 2
      cam.zoom = z; cam.updateProjectionMatrix()
      for (const m of lineMats) m.resolution.set(W, H)
      for (const c of curLabels) { c.w = c.d.offsetWidth; c.h = c.d.offsetHeight }
      dirty = true
    }
    new ResizeObserver(resize).observe(stage)
    resize()
    let running = false, lastT = 0
    function frame(now) {
      running = false
      if (!S.visible) return
      const tweening = step(now)
      const riding = rideStep(now)
      const s = SCENES[cur]
      const anim = s.animate === 'tunnel' && !tw
      if (anim) {
        const dt = Math.min(0.05, (now - (lastT || now)) / 1000)
        trainS += dt * 260 // fast-forward, not to scale in time
        if (trainS > pathLen + 30) trainS = sFront
      }
      lastT = now
      if (tweening || anim || riding || dirty || opNow.train > 0 || opNow.trainL > 0) placeTrain()
      if ((tweening || anim || riding || dirty) && !(walk && walk.shown)) {
        renderer.render(scene, cam)
        drawLabels(!tw && !interacting)
        dirty = false
      }
      doHover()
      veBtns.forEach((b, j) => b.classList.toggle('on', Math.abs(VES[j] - veNow) < 0.05 && !tw))
      if (Math.abs(veNow - hudVe) > 1e-3) { hud.setVE(veNow); hudVe = veNow }
      badge.innerHTML = (Math.abs(veNow - 1) < 0.05 ? '<b>Depth at true scale</b>' : `<b>Depth below street ${Math.round(veNow * 10) / 10}× true scale</b><span><br>heights above street at true scale</span>`) + (coarse ? '' : '<span><br>Drag to turn, scroll to zoom</span>')
      if (tweening || anim || riding || interacting) kick()
    }
    function kick() { dirty = true; if (!running) { running = true; requestAnimationFrame(frame) } }
    S = { visible: true, kick, go, setVE, scenes: SCENES, walk: null, walkTo: k => { if (walk) walk.go(k, true) }, get cur() { return cur }, get busy() { return !!tw }, get ride() { return ride } }
    root.__pxApi = S
    { const s0 = SCENES[0]; setCam(worldTarget(s0.cam.target, s0.ve), s0.cam.az, s0.cam.el, s0.cam.span) }
    applyOpacity(targetOp(SCENES[0]))
    setScaleVE(SCENES[0].ve); veNow = SCENES[0].ve
    go(0, true)
    void veUser; void connObjs; void pickBldg; void bldgTags
  }
}
let S_trackPts = null, S_river = null

// Phones: the North River Tunnels and Gateway as a side elevation in one or two rows, west on the left, depth
// drawn 3 times true scale. Data: hudson.json (hudson.truth.md: PRR grades, FEIS reads for Gateway).
function profileSVG(D, W, H, sid) {
  const A = { x0: -1403, x1: -533, top: 12, title: '10th Ave to the Manhattan shore' }
  const B = { x0: -2273, x1: -1403, top: 4, title: 'Under the river' }
  const Cr = { x0: -3143, x1: -2273, top: 52, title: 'New Jersey shore to the Palisades' }
  const rows = sid === 'tunnel' ? [A, B] : [A, B, Cr]
  const L = 46, Rm = 8, k = (W - L - Rm) / 870, kv = k * 3, bot = -46
  const FT = 0.3048, f = v => Math.round(v * 10) / 10
  const cut = D.cut, tor = D.nrt.tor_table, gw = D.gateway.axis, rg = D.gateway.r_out
  const interp = (T, x) => { for (let i = 0; i < T.length - 1; i++) { const [a, za] = T[i], [b, zb] = T[i + 1]; if ((x - a) * (x - b) <= 0) return za + (zb - za) * (x - a) / ((b - a) || 1) } return null }
  let out = '', y = 0
  for (const r of rows) {
    const X = x => L + (x - r.x0) * k, Y = z => y + 16 + (r.top - z) * kv
    out += `<text class="h" x="${L}" y="${f(y + 6)}">${r.title}</text>`
    const cs = cut.filter(c => c[0] >= r.x0 - 10 && c[0] <= r.x1 + 10).sort((a, b) => a[0] - b[0])
    const P = a => a.map(p => f(p[0]) + ',' + f(p[1])).join(' ')
    const bed = cs.map(c => [X(c[0]), Y(Math.max(bot, Math.min(r.top, c[2])))])
    const rock = cs.map(c => [X(c[0]), Y(Math.max(bot, Math.min(r.top, c[3])))])
    const wet = cs.filter(c => c[4])
    if (wet.length) out += `<polygon points="${P(wet.map(c => [X(c[0]), Y(0.6)]).concat(wet.slice().reverse().map(c => [X(c[0]), Y(c[2])])))}" fill="${C.water}"/>`
    out += `<polygon points="${P(bed.concat(rock.slice().reverse()))}" fill="#e2d6bd"/>`
    out += `<polygon points="${P(rock.concat([[rock[rock.length - 1][0], Y(bot)], [rock[0][0], Y(bot)]]))}" fill="#cfcabf"/>`
    out += `<polyline points="${P(bed)}" fill="none" stroke="${C.ink2}" stroke-width="1"/>`
    for (const ft of [0, -50, -100]) {
      const yy = Y(ft * FT); if (yy < y + 16 || yy > Y(bot) + 1) continue
      out += `<line x1="${L - 3}" x2="${W - Rm}" y1="${f(yy)}" y2="${f(yy)}" stroke="#fff" stroke-width=".8" opacity=".7"/><text class="s" x="${L - 5}" y="${f(yy + 3.5)}" text-anchor="end">${ft ? -ft + ' ft' : '0 ft'}</text>`
    }
    const gtop = [], gbot = [], ttop = [], tbot = []
    for (let x = r.x0; x <= r.x1; x += 10) {
      const zg = interp(gw, x); if (zg != null) { gtop.push([X(x), Y(zg + rg)]); gbot.push([X(x), Y(zg - rg)]) }
      const zt = interp(tor, x); if (zt != null) { ttop.push([X(x), Y(zt + 1.98 + 3.5)]); tbot.push([X(x), Y(zt + 1.98 - 3.5)]) }
    }
    if (gtop.length) out += `<polygon points="${P(gtop.concat(gbot.reverse()))}" fill="rgba(255,255,255,.55)" stroke="${C.njt}" stroke-width="1" stroke-dasharray="3 2"/>`
    out += `<polygon points="${P(ttop.concat(tbot.reverse()))}" fill="${C.njt}"/>`
    const lab = (x, z, t, cls, anchor = 'middle', dy = 0) => { out += `<text class="${cls || ''}" x="${f(X(x))}" y="${f(Y(z) + dy)}" text-anchor="${anchor}">${t}</text>` }
    if (r === A) {
      lab(-545, 3, '10th Ave portal', 's', 'end', -4)
      lab(-1160, 3, 'Manhattan shore', 's', 'middle', -4)
      lab(-930, -12, 'North River Tunnels, 1910', 'b', 'middle', -4)
      lab(-1000, -30, 'Gateway tunnel†, under construction', 's', 'middle', 0)
    }
    if (r === B) {
      lab(-1840, -6, 'Hudson River', 's', 'middle', 0)
      lab(-2090, -29.6, 'Low point of the rails, about 90 ft', 's', 'middle', 14)
      lab(-2090, -29.6, 'below sea level', 's', 'middle', 27)
      lab(-1600, -40, 'Gateway†', 's', 'middle', 16)
    }
    if (r === Cr) {
      lab(-2510, 4, 'New Jersey shore', 's', 'middle', -4)
      lab(-2778, 6, 'Weehawken shaft', 's', 'middle', -16)
      lab(-3010, 46, 'Bergen Hill, the Palisades', 's', 'middle', -6)
    }
    y = Y(bot) + (r === B ? 52 : 34)
  }
  out += `<text class="s" x="${L}" y="${f(y - 8)}">West is to the left. Depth below sea level,</text><text class="s" x="${L}" y="${f(y + 6)}">drawn 3 times true scale.</text>`
  const yOff = Math.max(8, (H - y) / 2)
  return `<svg width="${W}" height="${H}"><g transform="translate(0,${f(yOff)})">${out}</g></svg>`
}

function auto() { const r = document.getElementById('explore'); if (r) mountExplore(r); const w = document.getElementById('walk3d'); if (w) mountWalk(w) }
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', auto); else auto()
