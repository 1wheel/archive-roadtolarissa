// Every train line under Manhattan, at depth. A three.js cutaway built from data/undercity.json + .bin
// (prep/undercity_build.py). Mounts into div#undercity, or call mountUndercity(el) from another page.
// Frame: prep/frame.md. Frame (x east, y north, z m NAVD88) maps to three.js (x, z * VE, -y).

let THREE, OrbitControls, LineSegments2, LineSegmentsGeometry, LineMaterial
async function loadThree() {
  const v = f => import(new URL('./vendor/' + f, import.meta.url).href)
  const m = await Promise.all(['three.module.min.js', 'OrbitControls.js', 'LineSegments2.js', 'LineSegmentsGeometry.js', 'LineMaterial.js'].map(v))
  THREE = m[0]; OrbitControls = m[1].OrbitControls; LineSegments2 = m[2].LineSegments2
  LineSegmentsGeometry = m[3].LineSegmentsGeometry; LineMaterial = m[4].LineMaterial
}
const BASE = new URL('.', import.meta.url).href
const FT = 3.28084
const VE_DEFAULT = 3  // same stretch as the main page and hudson.js

const C = {
  paper: '#f7f5f0', ink: '#1f1f1f', ink2: '#5a5a5a', ink3: '#9a9a9a',
  landLo: [0.925, 0.909, 0.875], landHi: [0.80, 0.765, 0.70], bedLo: [0.74, 0.82, 0.88], bedHi: [0.47, 0.60, 0.72],
  water: '#9ec3dc', shore: '#6f8796', penn: '#d8651f',
}

const CSS = `
.uc { position: absolute; inset: 0; background: ${C.paper}; font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: ${C.ink}; user-select: none; -webkit-user-select: none; }
.uc canvas { display: block; outline: none; touch-action: none; }
.uc-veil { position: absolute; left: 0; right: 0; top: 0; height: 130px; pointer-events: none; background: linear-gradient(to bottom, ${C.paper} 0, ${C.paper} calc(100% - 22px), rgba(247,245,240,0) 100%); }
.uc-top { position: absolute; left: 14px; top: 10px; right: 14px; pointer-events: none; }
.uc-back { display: inline-block; font-size: 12px; color: #1d3557; text-decoration: none; margin: 0 0 4px; }
.uc-back:hover { text-decoration: underline; }
.uc-top > * { pointer-events: auto; }
.uc h1 { font: 700 22px/1.15 Georgia, 'Times New Roman', serif; margin: 0 0 8px; }
.uc h1 a { color: inherit; text-decoration: none; }
.uc-row { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; margin: 0 0 6px; font-size: 12px; }
.uc-seg { display: inline-flex; flex-wrap: wrap; }
.uc-seg button { white-space: nowrap; margin-bottom: -1px; }
.uc-seg button, .uc-btn { font: 12px/1 'Helvetica Neue', Helvetica, Arial, sans-serif; background: #fff; color: #000; border: 1px solid #000; border-radius: 0; padding: 5px 8px; margin: 0 0 0 -1px; cursor: pointer; }
.uc-seg button:first-child { margin-left: 0; }
.uc-seg button.on, .uc-btn.on { background: #000; color: #fff; }
.uc-lab { color: ${C.ink2}; margin-right: 4px; }
.uc-ve { font-size: 12px; color: ${C.ink2}; }
.uc-labels { position: absolute; inset: 0; pointer-events: none; overflow: hidden; }
.uc-l { position: absolute; font-size: 11.5px; line-height: 1.2; white-space: nowrap; color: ${C.ink}; transform: translate(6px, -50%);
  -webkit-text-stroke: 4px rgba(255,255,255,.85); paint-order: stroke fill; }
.uc-l.left { transform: translate(calc(-100% - 6px), -50%); text-align: right; }
.uc-l.left.dot::before { left: auto; right: -6px; margin: -2px -2px 0 0; }
.uc-l.sec { color: ${C.ink2}; font-size: 11px; letter-spacing: .02em; background: rgba(247,245,240,.82); padding: 0 2px; }
.uc-l.big { font-size: 13px; font-weight: 700; color: ${C.ink}; }
.uc-l b { font-weight: 700; }
.uc-l .s { color: ${C.ink2}; }
.uc-l.dot::before { content: ''; position: absolute; left: -6px; top: 50%; width: 4px; height: 4px; margin: -2px 0 0 -2px; background: ${C.ink}; }
.uc-l a { pointer-events: auto; color: ${C.penn}; font-weight: 700; text-decoration: none; border-bottom: 1px solid ${C.penn}; }
.uc-tip { position: absolute; pointer-events: none; background: rgba(255,255,255,.96); border: 1px solid #000; padding: 6px 8px; font-size: 12px; line-height: 1.35; max-width: 300px; z-index: 5; }
.uc-tip.hidden, .uc-mark.hidden { display: none; }
.uc-mark { position: absolute; width: 14px; height: 14px; margin: -9px 0 0 -9px; border: 2px solid #000; border-radius: 50%; background: rgba(255,255,255,.5); pointer-events: none; z-index: 4; }
.uc-fs { display: none; }
.uc-tip .sw { display: inline-block; width: 10px; height: 10px; margin-right: 5px; vertical-align: -1px; }
.uc-tip .m { color: ${C.ink2}; }
.uc-foot { position: absolute; left: 0; bottom: 0; font-size: 11px; color: ${C.ink2}; pointer-events: none; max-width: calc(100% - 520px); background: ${C.paper}; padding: 6px 14px 8px; border-top: 1px solid #ddd; border-right: 1px solid #ddd; }
.uc-foot a { pointer-events: auto; color: #1d3557; }
.uc h1, .uc-back, .uc-lab, .uc-ve, .uc-foot { -webkit-text-stroke: 4px rgba(255,255,255,.85); paint-order: stroke fill; }
.uc-sel, .uc-layb { display: none; }
.uc .bl { display: inline-block; min-width: 16px; height: 16px; border-radius: 50%; color: #fff; text-align: center; font: normal 700 11px/16px 'Helvetica Neue', Helvetica, Arial, sans-serif; margin-right: 2px; vertical-align: -2px; -webkit-text-stroke: 0; }
.uc .bl.dk { color: #000; }
.uc-key { position: absolute; right: 14px; bottom: 10px; background: rgba(247,245,240,.94); border: 1px solid #000; padding: 7px 9px 5px; font-size: 11px; line-height: 1.2; display: grid; grid-template-columns: repeat(4, auto); gap: 4px 12px; z-index: 2; }
.uc-key > div { white-space: nowrap; }
@media (min-width: 640px) { .uc.key-off .uc-key:not(.open) { display: none; } .uc.key-off .uc-keyb { display: inline-block; padding: 4px 9px; margin-left: 8px; } }
@media (min-width: 640px) { .uc.key-top .uc-key { top: 132px; bottom: auto; } }
.uc-key .sw { display: inline-block; width: 14px; height: 3px; margin-right: 5px; vertical-align: 3px; }
.uc-key .h { grid-column: 1 / -1; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; font-size: 11px; }
.uc-sel { font: 13px 'Helvetica Neue', Helvetica, Arial, sans-serif; background-color: #fff; color: #000; border: 1px solid #000; border-radius: 0; padding: 6px 24px 6px 8px; -webkit-appearance: none; appearance: none; background-image: linear-gradient(45deg, transparent 50%, #000 50%), linear-gradient(135deg, #000 50%, transparent 50%); background-position: calc(100% - 12px) 52%, calc(100% - 8px) 52%; background-size: 4px 4px; background-repeat: no-repeat; }
@media (max-width: 640px) {
  .uc h1 { font-size: 18px; }
  .uc-views { display: none; }
  .uc-sel, .uc-layb { display: inline-block; }
  .uc-layb { padding: 6px 10px; font-size: 13px; margin-left: 6px; }
  .uc-top .uc-row + .uc-row { display: none; }
  .uc-top .uc-row + .uc-row.open { display: flex; }
  .uc-key { display: none; right: 8px; left: auto; bottom: auto; top: 104px; grid-template-columns: auto auto; }
  .uc-key.open { display: grid; }
  .uc-foot { left: 0; right: 0; bottom: 0; max-width: none; padding: 8px 14px 10px; background: ${C.paper}; border-top: 1px solid #ddd; z-index: 3; -webkit-text-stroke: 0; pointer-events: auto; font-size: 12px; line-height: 1.35; }
  .uc-fs { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .uc-fs .uc-btn { flex: none; font-size: 13px; padding: 0 10px; height: 32px; }
  .uc-fl { display: none; position: absolute; left: 0; right: 0; bottom: 100%; padding: 10px 14px; background: ${C.paper}; border-top: 1px solid #000; }
  .uc-foot.open .uc-fl { display: block; }
  .uc-sel { font-size: 14px; height: 36px; padding: 0 26px 0 10px; }
  .uc-layb { height: 36px; padding: 0 12px; font-size: 14px; }
  .uc-top .uc-row + .uc-row.open { gap: 8px 10px; }
  .uc-top .uc-row + .uc-row.open .uc-seg button, .uc-top .uc-row + .uc-row.open .uc-btn { height: 32px; font-size: 13px; padding: 0 10px; }
  .uc-tip { left: 8px !important; right: 8px; max-width: none; font-size: 13px; padding: 8px 10px; }
  .uc-key { font-size: 12px; padding: 8px 10px 6px; gap: 6px 14px; }
  .uc-key .h { font-size: 11px; }
  .uc .bl { min-width: 16px; height: 16px; font-size: 11px; line-height: 16px; }
}
`

// cam: target [x, y, z] (frame), az deg (0 = camera south of target looking north, 90 = camera east looking west),
// el deg above horizon, dist m. fov: camera field of view (deg).
// sec: a section view, drawn with an orthographic camera so that lines in front of the cut face are not magnified
// against its depth gridlines. The scene is cut to the slab clip, and a cut face (curtain) stands at the back of the
// slab, at frame x or y = at. fit [s0, s1, z0, z1]: the part of the section the view must show (s along the cut,
// z in m); fitN: the same on screens under 640 px, a shorter stretch of the section at the same 3x depth.
const PRESETS = [
  { id: 'all', title: 'All of Manhattan', cam: { target: [1350, 3100, -10], az: -38, el: 34, dist: 24500 }, camN: { target: [500, 4300, -10], az: -8, el: 58, dist: 15500 } },
  { id: 'midtown', title: 'Penn and Grand Central', key: 'bottom', cam: { target: [460, 420, -8], az: -24, el: 26, dist: 4400 },
    // phones: north up and higher, Penn at the foot and Grand Central at the top of the tall screen
    camN: { target: [660, 900, -8], az: -12, el: 52, dist: 3200 } },
  { id: 'heights', title: 'Washington Heights', fov: 7, cam: { target: [-1000, 12060, 62], az: -90, el: 0 },
    sec: { axis: 'x', at: -600, s0: 10250, s1: 13650, base: -22, clip: [-1480, -600, 10250, 13650], band: [-1460, -640], ticks: [100, 200],
      fit: [10780, 13360, -12, 80], fitN: [11650, 12750, -12, 78] } },
  { id: 'lower', title: 'Lower Manhattan', cam: { target: [1250, -4600, -12], az: -25, el: 33, dist: 3600 },
    // phones: about 600 m further north and closer, so the tip of the island fills the screen, not the harbor
    camN: { target: [1150, -4000, -12], az: -12, el: 46, dist: 2900 } },
  { id: 'hudson', title: 'Hudson crossings', fov: 7, cam: { target: [-1960, 150, -6], az: 0, el: 0 },
    sec: { axis: 'y', at: 138, s0: -4860, s1: -530, base: -55, clip: [-4900, -500, -800, 138], hudson: true, hide: ['#B933AD'], ticks: [-50, -100, -150],
      fit: [-2960, -960, -55, 30], fitN: [-2290, -1390, -54, 28],
      // phones, in rows: from the 10th Ave portal west, Manhattan on top, as in the tunnel figure on the main page
      fitRows: [-2960, -500, -55, 30], eastFirst: true } },
  // the dips under the river are 25 to 30 m: at 3x they vanish at this distance, so this view draws depth 8x (said in the note)
  { id: 'east', title: 'East River tunnels, in 3D', key: 'off', ve: 8, cam: { target: [2540, 1080, -30], az: 194, el: 13, dist: 3300 },
    // phones: the same look down the river from the north, closer, so the four crossings stack up the tall screen
    camN: { target: [2620, 920, -30], az: 194, el: 16, dist: 2000 } },
]

// route bullets, in the colors the lines are drawn in
const BCOL = { '1': '#EE352E', '2': '#EE352E', '3': '#EE352E', A: '#0039A6', C: '#0039A6', E: '#0039A6', B: '#FF6319', D: '#FF6319', F: '#FF6319', M: '#FF6319',
  N: '#FCCC0A', Q: '#FCCC0A', R: '#FCCC0A', W: '#FCCC0A', '4': '#00933C', '5': '#00933C', '6': '#00933C', '7': '#B933AD', L: '#A7A9AC', J: '#996633', Z: '#996633', G: '#6CBE45', S: '#808183' }
const BL = s => s.split(' ').map(ch => `<i class="bl${BCOL[ch] === '#FCCC0A' ? ' dk' : ''}" style="background:${BCOL[ch]}">${ch}</i>`).join('')
const KEY = [
  ['1 2 3', '7th Ave, to Penn'], ['A C E', '8th Ave'], ['B D F M', null], ['N Q R W', null], ['4 5 6', null], ['7', null], ['L', null], ['J Z', null],
  [null, 'PATH', '#4D92FB'], [null, 'NJ Transit', '#d8651f'], [null, 'LIRR', '#5d7f3e'], [null, 'Amtrak', '#5a6f86'], [null, 'Metro-North', '#1d3557'], [null, 'other track', '#8a8a8a'],
]
// Hand-placed labels, in frame coordinates (z filled from data where a line or station is named).
// sec: shown only in that section preset (other labels are hidden there unless they list it in also).
// side 'l' puts the text left of its anchor.
const LABELS = [
  { html: '<a href="./">Penn Station</a>', at: [137, 78, -2.3], pri: 10, dot: true, cls: 'big' },
  { html: BL('1 2 3') + ' <b>34 St–Penn Station</b><br><span class=s>platforms about 15 ft down</span>', at: [271, 200, 7.0], pri: 9.5 },
  { html: BL('A C E') + ' <b>34 St–Penn Station</b><br><span class=s>depth not published†</span>', at: [-9.2, 125.9, 0.4], pri: 7.5, side: 'l' },
  { html: BL('B D F M') + BL('N Q R W') + ' <b>34 St–Herald Sq</b>', at: [547.3, 131.5, -5.2], pri: 5.5 },
  { html: '<b>PATH</b> <span class=s>33 St</span>', at: [549.3, 82.0, 0.6], pri: 5, side: 'l' },
  { html: BL('4 5 6') + BL('7') + ' <b>Grand Central–42 St</b>', at: [1237.7, 885.5, -8.5], pri: 6.5 },
  { html: BL('1 2 3') + BL('7') + BL('N Q R W') + ' <b>Times Sq</b>', at: [332.9, 792.7, 0.4], pri: 5 },
  { html: '<b>Grand Central Madison</b><br><span class=s>LIRR, 140 to 150 ft down</span>', ctrl: 'Grand Central Madison upper level', pri: 9, side: 'l' },
  { html: '<b>Grand Central</b><br><span class=s>Metro-North, two track levels</span>', htmlN: '<b>Grand Central</b><br><span class=s>Metro-North</span>', ctrl: 'Grand Central Terminal upper level', pri: 8 },
  { html: '<b>191 St</b> ' + BL('1') + '<br><span class=s>180 ft below the street,<br>the deepest station</span>', htmlN: '<b>191 St</b> ' + BL('1') + '<br><span class=s>180 ft, deepest</span>', ctrl: '191 St (1)', pri: 9, also: 'heights' },
  { html: '<b>190 St</b> ' + BL('A') + '<br><span class=s>140 ft</span>', ctrl: '190 St (A)', pri: 7, also: 'heights' },
  { html: '<b>181 St</b> ' + BL('1') + '<br><span class=s>120 ft</span>', ctrl: '181 St (1)', pri: 6, also: 'heights' },
  { html: '<b>181 St</b> ' + BL('A') + '<br><span class=s>106 ft to the mezzanine</span>', ctrl: '181 St (A), lower mezzanine (platform a little lower)', pri: 5, also: 'heights', side: 'l' },
  { html: '<b>168 St</b> ' + BL('1') + '<br><span class=s>about 100 ft</span>', ctrl: '168 St (1)', pri: 5, also: 'heights' },
  { html: '' + BL('7') + ' <b>34 St–Hudson Yards</b> <span class=s>125 ft</span>', ctrl: '34 St-Hudson Yards (7)', pri: 8 },
  { html: '<b>Lexington Av–63 St</b> <span class=s>100 to 155 ft†</span>', ctrl: 'Lexington Av-63 St (F Q)', pri: 6 },
  { html: '<b>North River Tunnels</b>', ctrl: 'North River Tunnels, lowest rail', pri: 8 },
  { html: '<b>Hudson Tunnel</b> <span class=s>under construction</span>', ctrl: 'Hudson Tunnel (Gateway), low point', pri: 6 },
  { html: '<b>PATH</b> <span class=s>uptown tubes</span>', ctrl: 'PATH uptown tubes, deepest point', pri: 6 },
  { html: '<b>PATH</b> <span class=s>downtown tubes</span>', ctrl: 'PATH downtown tubes, deepest point', pri: 6 },
  { html: '<b>Steinway Tunnel</b> ' + BL('7') + '', ctrl: 'Steinway Tunnel, deepest point', pri: 6 },
  { html: '<b>East River Tunnels</b>', tunnel: 'East River Tunnels', pri: 6 },
  { html: '<b>63rd St Tunnel</b>', tunnel: '63rd Street Tunnel', pri: 5 },
  { html: '<b>Joralemon St Tunnel</b> ' + BL('4 5') + '', ctrl: 'Joralemon St Tunnel low point (4 5)', pri: 4 },
  { html: '<b>Clark St Tunnel</b> ' + BL('2 3') + '', ctrl: 'Clark St Tunnel low point (2 3)', pri: 4 },
  { html: '<b>Montague St Tunnel</b> ' + BL('R W') + '', tunnel: 'Montague Street Tunnel', pri: 4 },
  { html: '<b>Cranberry St Tunnel</b> ' + BL('A C') + '', tunnel: 'Cranberry Street Tunnel', pri: 3 },
  { html: '<b>Rutgers St Tunnel</b> ' + BL('F') + '', tunnel: 'Rutgers Street Tunnel', pri: 3 },
  { html: '<b>14th St Tunnel</b> ' + BL('L') + '', tunnel: '14th Street Tunnel', pri: 4 },
  { html: '<b>53rd St Tunnel</b> ' + BL('E M') + '', tunnel: '53rd Street Tunnel', pri: 4 },
  { html: '<b>60th St Tunnel</b> ' + BL('N R W') + '', tunnel: '60th Street Tunnel', pri: 4 },
  { html: '<b>Second Ave Subway</b> <span class=s>under construction</span>', line: 'Second Avenue Subway Phase 2', frac: 0.5, pri: 5 },
  { html: '<b>Second Ave Subway</b> <span class=s>planned</span>', line: 'Second Avenue Subway, phases 3 and 4', frac: 0.45, pri: 4 },
  { html: '<b>Park Ave Tunnel</b> <span class=s>Metro-North</span>', tunnel: 'Park Avenue Tunnel', pri: 4 },
  { html: '<b>Empire Connection</b> <span class=s>Amtrak</span>', tunnel: 'Freedom Tunnel', pri: 4 },
  { html: '<b>World Trade Center</b>', st: 'World Trade Center', pri: 5 },
  // Washington Heights section (camera west of the ridge, north to the left)
  // pin: 'l' or 'r' holds the label at that edge of the screen, at its anchor's height
  { html: '100 ft', at: [-600, 13300, 100 / FT], sec: 'heights', cls: 'sec', dot: false, pri: 4, pin: 'l', dy: -8, tick: true },
  { html: '200 ft above sea level', at: [-600, 13300, 200 / FT], sec: 'heights', cls: 'sec', dot: false, pri: 4, pin: 'l', dy: -8, tick: true },
  { html: 'sea level', at: [-600, 13300, 0], sec: 'heights', cls: 'sec', dot: false, pri: 4, pin: 'l', dy: -8, tick: true },
  { html: 'Every platform here is above sea level.<br>The ridge above them is 180 to 230 ft above sea level.', at: [-600, 13300, 0], sec: 'heights', cls: 'sec', dot: false, pri: 5, dy: 30, pin: 'l' },
  { html: 'highest ground over the lines', at: [-600, 11700, 70], sec: 'heights', cls: 'sec', dot: false, pri: 3 },
  { html: '← Inwood', at: [-600, 13300, 82], sec: 'heights', cls: 'sec', dot: false, pri: 2, pin: 'l' },
  { html: 'Harlem →', at: [-600, 10830, 42], sec: 'heights', cls: 'sec left', dot: false, pri: 2, pin: 'r' },
  // Hudson section (camera south of the tunnels, New Jersey to the left)
  { html: '50 ft below sea level', at: [-2900, 150, -50 / FT], sec: 'hudson', cls: 'sec', dot: false, pri: 4, pin: 'l', dy: -8, tick: true },
  { html: '100 ft', at: [-2900, 150, -100 / FT], sec: 'hudson', cls: 'sec', dot: false, pri: 4, pin: 'l', dy: -8, tick: true },
  { html: '150 ft', at: [-2900, 150, -150 / FT], sec: 'hudson', cls: 'sec', dot: false, pri: 4, pin: 'l', dy: -8, tick: true },
  { html: 'Manhattan', at: [-1080, 150, 14], sec: 'hudson', cls: 'big left', dot: false, pri: 3 },
  { html: 'Weehawken, N.J.', at: [-2880, 150, 26], sec: 'hudson', cls: 'big', dot: false, pri: 3 },
  { html: 'Hudson River', at: [-1700, 150, 2], sec: 'hudson', cls: 'sec', dot: false, pri: 3 },
  { html: 'river silt', at: [-1500, 150, -33], sec: 'hudson', cls: 'sec', dot: false, pri: 2 },
  { html: 'rock', at: [-3500, 150, -40], sec: 'hudson', cls: 'sec', dot: false, pri: 2 },
  { html: '<b>North River Tunnels</b> <span class=s>1910</span><br><span class=s>lowest rail about 90 ft below sea level</span>', htmlN: '<b>North River Tunnels</b> <span class=s>1910</span><br><span class=s>about 90 ft below sea level</span>', ctrl: 'North River Tunnels, lowest rail', sec: 'hudson', pri: 9, dy: -17 },
  { html: '<b>Hudson Tunnel</b> <span class=s>under construction</span><br><span class=s>about 140 ft below sea level at the low point†</span>', htmlN: '<b>Hudson Tunnel</b> <span class=s>under construction</span><br><span class=s>about 140 ft below sea level†</span>', ctrl: 'Hudson Tunnel (Gateway), low point', sec: 'hudson', pri: 8, dy: 17 },
  { html: '<a href="./">Penn Station</a> <span class=s>→</span>', at: [-560, 78, -6.8], sec: 'hudson', pri: 7, side: 'l', dy: -16 },
  { html: '10th Ave portal', at: [-548, 150, 4], sec: 'hudson', cls: 'sec', dot: false, pri: 6 },
]

function el(tag, cls, parent, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (parent) parent.appendChild(e); return e }
// river tubes with no published depth at all (research/ultra/depths.truth.md 1d): the hover says so, whatever control is nearby
const MODEL_ONLY = new Set(['Montague Street Tunnel', 'Rutgers Street Tunnel', '14th Street Tunnel', '53rd Street Tunnel'])
const fmtFt = m => Math.round(m * FT).toLocaleString() + ' ft'
const fmtM = m => Math.round(m) + ' m'

export async function mountUndercity(root) {
  if (root.__uc) return root.__uc
  if (!document.getElementById('uc-css')) { const s = el('style', null, document.head); s.id = 'uc-css'; s.textContent = CSS }
  const wrap = el('div', 'uc', root)
  await loadThree()
  const [D, bin] = await Promise.all([
    fetch(BASE + 'data/undercity.json').then(r => r.json()),
    fetch(BASE + 'data/undercity.bin').then(r => r.arrayBuffer()),
  ])
  // the North River Tunnels carry every NJ Transit train to New Jersey: NJ Transit orange, as on the Penn Station page
  for (const l of D.lines) if (l.t === 'North River Tunnels') l.c = '#d8651f'

  // the drawing's height: on phones it stops above the footer, which sits below it
  let foot = null
  const viewH = () => wrap.clientWidth < 640 && foot ? Math.max(200, wrap.clientHeight - foot.offsetHeight) : wrap.clientHeight
  // ------------------------------------------------------------ renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!window.__ucTest })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(C.paper)
  wrap.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  // perspective for the 3D views, orthographic for the sections (swapped in when a section view settles)
  const pcam = new THREE.PerspectiveCamera(32, 1, 5, 200000), ocam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200000)
  let camera = pcam
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true; controls.dampingFactor = 0.12; controls.screenSpacePanning = false
  controls.maxPolarAngle = Math.PI * 0.62; controls.minDistance = 120; controls.maxDistance = 60000
  controls.zoomToCursor = true
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d0c0, 2.6))
  const sun = new THREE.DirectionalLight(0xffffff, 0.7); sun.position.set(-0.5, 1, 0.35); scene.add(sun)

  const world = new THREE.Group(); scene.add(world)
  let VE = VE_DEFAULT
  world.scale.y = VE
  const P = (x, y, z) => new THREE.Vector3(x, z, -y)  // in world-group space (unscaled)

  // ------------------------------------------------------------ ground: topobathy grid
  const G = D.grid, nx = G.nx, ny = G.ny
  const H = new Int16Array(bin, 0, nx * ny), M = new Uint8Array(bin, nx * ny * 2, nx * ny)
  const groundGroup = new THREE.Group(); world.add(groundGroup)
  let groundMat = null
  {
    const pos = new Float32Array(nx * ny * 3), col = new Float32Array(nx * ny * 3)
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, h = H[k] === -32768 ? 0 : H[k] / 10
      pos[k * 3] = G.x0 + i * G.step; pos[k * 3 + 1] = h; pos[k * 3 + 2] = -(G.y0 + j * G.step)
      const land = M[k] & 1
      let c
      if (land || h > 0.5) { const t = Math.max(0, Math.min(1, h / 60)); c = C.landLo.map((v, q) => v + (C.landHi[q] - v) * t) }
      else { const t = Math.max(0, Math.min(1, -h / 25)); c = C.bedLo.map((v, q) => v + (C.bedHi[q] - v) * t) }
      col.set(c, k * 3)
    }
    const idx = []
    const ok = k => (M[k] & 2) && H[k] !== -32768
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
      if (ok(a) && ok(b) && ok(c) && ok(d)) idx.push(a, c, b, b, c, d)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.setIndex(idx); g.computeVertexNormals()
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide })
    const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2; groundGroup.add(mesh); groundMat = m
  }
  // water surface at 0 m NAVD88 (about mean sea level)
  {
    const geos = []
    for (const poly of D.water) {
      const rings = poly.map(r => { const a = []; for (let i = 0; i < r.length; i += 2) a.push(new THREE.Vector2(r[i], r[i + 1])); return a })
      const tris = THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))
      const all = rings.flat()
      const pos = new Float32Array(all.length * 3)
      all.forEach((v, i) => { pos[i * 3] = v.x; pos[i * 3 + 1] = 0; pos[i * 3 + 2] = -v.y })
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(tris.flat())
      geos.push(g)
    }
    const m = new THREE.MeshBasicMaterial({ color: C.water, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide })
    for (const g of geos) { const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 3; groundGroup.add(mesh) }
    // shoreline
    const seg = []
    for (const r of D.shore) for (let i = 2; i < r.length; i += 2) seg.push(r[i - 2], 0.3, -r[i - 1], r[i], 0.3, -r[i + 1])
    // Manhattan's own shoreline (the shore rings above are the far banks and the islands)
    { const r = D.manhattan.concat(D.manhattan.slice(0, 2)); for (let i = 2; i < r.length; i += 2) seg.push(r[i - 2], 0.3, -r[i - 1], r[i], 0.3, -r[i + 1]) }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
    const sl = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: C.shore, transparent: true, opacity: 0.7 }))
    sl.renderOrder = 4; groundGroup.add(sl)
  }

  // ------------------------------------------------------------ lines, merged by style
  const mats = []
  const lineGroups = { under: new THREE.Group(), above: new THREE.Group(), future: new THREE.Group() }
  Object.values(lineGroups).forEach(g => world.add(g))
  const styleOf = l => l.st !== 'built' ? 'future' : (l.vc === 'under' ? 'under' : 'above')
  // The terminals' own tracks: Penn's platforms, ladders and the West Side Yard (some 260 short ways between 12th Ave
  // and 6th Ave), and Grand Central's two track levels (about 320). Drawn as thick lines they merge into a smear over
  // the station, so they are drawn as hairlines, Penn's in one colour.
  const inBox = (l, x0, x1, y0, y1) => l.p.every((v, i) => i % 3 === 2 || (i % 3 === 0 ? v >= x0 && v <= x1 : v >= y0 && v <= y1))
  const fanOf = l => {
    if (l.t || l.vc !== 'under' || l.st !== 'built') return null
    if ((l.c === '#5a6f86' || l.c === '#8a8a8a') && inBox(l, -1000, 700, -100, 260)) return '#5a6f86'
    if (l.c === '#1d3557' && D.names[l.n] === 'Grand Central Terminal' && inBox(l, 800, 1600, 700, 2400)) return '#1d3557'
    return null
  }
  const buckets = new Map()
  D.lines.forEach((l, li) => {
    const s = styleOf(l), fc = s === 'under' ? fanOf(l) : null, fan = !!fc, key = s + '|' + (fan ? 'fan' + fc : l.c) + '|' + l.st
    if (!buckets.has(key)) buckets.set(key, { s, c: fc || l.c, st: l.st, fan, pos: [] })
    const b = buckets.get(key), p = l.p
    for (let i = 3; i < p.length; i += 3) b.pos.push(p[i - 3], p[i - 1], -p[i - 2], p[i], p[i + 2], -p[i + 1])
  })
  for (const b of buckets.values()) {
    const g = new LineSegmentsGeometry(); g.setPositions(b.pos)
    const yellow = b.c.toUpperCase() === '#FCCC0A'
    const m = new LineMaterial({
      color: yellow ? '#f0bc00' : b.c, linewidth: b.fan ? 0.8 : b.s === 'under' ? 2.4 : b.s === 'above' ? 1.3 : (b.st === 'construction' ? 2.2 : 1.8),
      transparent: b.s !== 'under' || b.fan, opacity: b.fan ? 0.6 : b.s === 'above' ? 0.38 : b.s === 'future' ? (b.st === 'construction' ? 0.75 : 0.55) : 1,
      dashed: b.s === 'future', dashSize: 60, gapSize: 45, worldUnits: false,
    })
    const obj = new LineSegments2(g, m)
    if (m.dashed) obj.computeLineDistances()
    obj.renderOrder = b.s === 'under' ? 0 : 1
    obj.userData.c = b.c.toUpperCase()
    lineGroups[b.s].add(obj); mats.push(m)
  }

  // ------------------------------------------------------------ stations: tick at platform depth + drop line to the street
  const stGroup = new THREE.Group(); world.add(stGroup)
  let stBoxes = () => {}, pennBox = []
  {
    const box = new THREE.BoxGeometry(26, 2.2, 26)
    const und = D.stations.filter(s => s.u)
    const inst = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ color: '#2a2a2a' }), und.length)
    // the depth stretch moves each station box down but keeps it 2.2 m tall (counter-scaled per instance)
    const mtx = new THREE.Matrix4(), msc = new THREE.Matrix4()
    stBoxes = v => { und.forEach((s, i) => { mtx.makeTranslation(s.x, s.z, -s.y).multiply(msc.makeScale(1, 1 / v, 1)); inst.setMatrixAt(i, mtx) }); inst.instanceMatrix.needsUpdate = true }
    stBoxes(VE)
    stGroup.add(inst)
    const seg = []
    for (const s of und) seg.push(s.x, s.z, -s.y, s.x, Math.max(s.g, 0), -s.y)
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
    stGroup.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: '#555', transparent: true, opacity: 0.35 })))
  }

  // ------------------------------------------------------------ Penn Station anchor
  {
    const g = new THREE.BoxGeometry(274, 13, 156), m = new THREE.MeshBasicMaterial({ color: C.penn, transparent: true, opacity: 0.28, depthWrite: false })
    const b = new THREE.Mesh(g, m); b.position.set(137, 3.5, -78); b.renderOrder = 1; world.add(b)
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: C.penn }))
    e.position.copy(b.position); world.add(e)
    pennBox = [b, e]; for (const o of pennBox) o.scale.y = 1 / VE // true height at any stretch
  }

  // ------------------------------------------------------------ section views: slab clip + cut face
  // Every scene material shares one clipping-plane array. It is empty except while a section preset is active.
  renderer.localClippingEnabled = true
  const clipPlanes = [], sceneMats = new Set()
  world.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { m.clippingPlanes = clipPlanes; sceneMats.add(m) }) })
  const secGroups = {}
  let secOn = null, groundOn = true, hudsonData = null
  const gridH = (x, y) => {
    const fi = Math.max(0, Math.min(nx - 1.001, (x - G.x0) / G.step)), fj = Math.max(0, Math.min(ny - 1.001, (y - G.y0) / G.step))
    const i = Math.floor(fi), j = Math.floor(fj), a = fi - i, b = fj - j
    const h = (ii, jj) => { const v = H[jj * nx + ii]; return v === -32768 ? 0 : v / 10 }
    return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b
  }
  const SC = { water: [0.81, 0.878, 0.918], silt: [0.89, 0.847, 0.741], rock: [0.804, 0.78, 0.729], ground: [0.894, 0.867, 0.80] }
  async function buildSection(p) {
    const S = p.sec
    let prof
    if (S.hudson) {
      // the cut along the North River Tunnels from hudson.js's data (read only): ground or riverbed, top of rock, water flag
      hudsonData = hudsonData || await fetch(BASE + 'data/hudson.json').then(r => r.json())
      prof = hudsonData.cut.map(([x, y, zg, zr, w]) => ({ s: x, zg, zr: Math.min(zr, zg), w })).filter(c => c.s >= S.s0 && c.s <= S.s1).sort((a, b) => a.s - b.s)
    } else {
      // highest ground across the band, so the curtain reads as the ridge above the lines
      prof = []
      for (let q = S.s0; q <= S.s1; q += 20) {
        let zg = -Infinity
        for (let b = S.band[0]; b <= S.band[1]; b += 20) zg = Math.max(zg, S.axis === 'x' ? gridH(b, q) : gridH(q, b))
        prof.push({ s: q, zg, zr: null, w: 0 })
      }
    }
    const pt = (q, z) => S.axis === 'y' ? [q, z, -S.at] : [S.at, z, -q]
    const pos = [], col = []
    const quad = (a, b, za0, za1, zb0, zb1, c) => {
      if (za1 <= za0 && zb1 <= zb0) return
      const v = [pt(a.s, za0), pt(b.s, zb0), pt(b.s, Math.max(zb0, zb1)), pt(a.s, za0), pt(b.s, Math.max(zb0, zb1)), pt(a.s, Math.max(za0, za1))]
      for (const q of v) { pos.push(...q); col.push(...c) }
    }
    for (let i = 0; i < prof.length - 1; i++) {
      const a = prof[i], b = prof[i + 1]
      const ra = a.zr == null ? S.base : Math.max(S.base, a.zr), rb = b.zr == null ? S.base : Math.max(S.base, b.zr)
      if (a.zr != null) quad(a, b, S.base, ra, S.base, rb, SC.rock)
      quad(a, b, ra, a.zg, rb, b.zg, a.zr == null ? SC.ground : SC.silt)
      if (a.w || b.w) quad(a, b, a.zg, a.w ? 0 : a.zg, b.zg, b.w ? 0 : b.zg, SC.water)
    }
    const grp = new THREE.Group(); grp.visible = false
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    const face = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, depthWrite: false, depthTest: false }))
    face.renderOrder = -3; grp.add(face)
    const polyline = (pts, color, opts = {}) => {
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3))
      const m = opts.dash ? new THREE.LineDashedMaterial({ color, dashSize: opts.dash, gapSize: opts.dash * 0.8 }) : new THREE.LineBasicMaterial({ color })
      // the cut face sits behind everything in the slab: opaque, drawn first (render order), and not depth tested
      m.depthTest = false; m.depthWrite = false
      const l = new THREE.Line(lg, m); if (opts.dash) l.computeLineDistances(); l.renderOrder = opts.order ?? -1; grp.add(l)
    }
    polyline(prof.map(c => pt(c.s, c.zg)), '#6b6559')
    if (prof.some(c => c.zr != null)) polyline(prof.filter(c => c.zr != null && c.zr < c.zg - 0.5).map(c => pt(c.s, Math.max(S.base, c.zr))), '#b4ad9e')
    // sea level (NAVD88 0, within 6 cm of mean sea level) and depth ticks every 50 or 100 ft
    polyline([pt(S.s0, 0), pt(S.s1, 0)], '#6f8fa6', { dash: 40 })
    for (const ft of S.ticks || []) polyline([pt(S.s0, ft / FT), pt(S.s1, ft / FT)], '#ffffff', { order: -2 })
    world.add(grp)
    return grp
  }
  function setClip(S) {
    // a section can leave out lines that only cross its slab end-on (the 7's tail tracks under 11th Ave in the Hudson cut)
    for (const g of Object.values(lineGroups)) for (const o of g.children) o.visible = !(S && S.hide && S.hide.includes(o.userData.c))
    for (const o of stGroup.children) o.visible = !(S && S.hide)
    clipPlanes.length = 0
    if (S) {
      const [x0, x1, y0, y1] = S.clip, V3 = THREE.Vector3
      clipPlanes.push(new THREE.Plane(new V3(1, 0, 0), -x0), new THREE.Plane(new V3(-1, 0, 0), x1),
        new THREE.Plane(new V3(0, 0, -1), -y0), new THREE.Plane(new V3(0, 0, 1), y1 + 0.5))
    }
    sceneMats.forEach(m => { m.needsUpdate = true })
  }
  const inSlab = (x, y) => { if (!secOn) return true; const c = PRESETS.find(p => p.id === secOn).sec.clip; return x >= c[0] && x <= c[1] && y >= c[2] && y <= c[3] + 0.5 }
  async function applySection(p) {
    const S = p.sec
    if (S && !secGroups[p.id]) secGroups[p.id] = await buildSection(p)
    if (PRESETS[cur] !== p) return  // another preset was chosen while this one loaded
    secOn = S ? p.id : null
    setClip(S)
    for (const k in secGroups) secGroups[k].visible = k === secOn && groundOn
    groundGroup.visible = groundOn && !secOn
    dirty = true; projDirty = true; labelsDirty = true
  }

  // ------------------------------------------------------------ UI
  // paper-coloured backing under the header, so lines do not run through the title and controls
  const veil = el('div', 'uc-veil', wrap)
  const top = el('div', 'uc-top', wrap)
  el('a', 'uc-back', top, '← Finding your NJ Transit train in Penn Station').href = './'
  el('h1', null, top, 'The train lines under Manhattan')
  const row1 = el('div', 'uc-row', top), row2 = el('div', 'uc-row', top)
  const segP = el('span', 'uc-seg uc-views', row1)
  const pBtns = PRESETS.map((p, i) => { const b = el('button', null, segP, p.title); b.onclick = () => go(i); return b })
  // phones: one menu for the views, and the layer switches behind one button
  const pSel = el('select', 'uc-sel', row1)
  PRESETS.forEach((p, i) => { const o = el('option', null, pSel, p.title); o.value = i })
  pSel.onchange = () => go(+pSel.value)
  const keyB = el('button', 'uc-btn uc-layb uc-keyb', row1, 'Key')
  const layB = el('button', 'uc-btn uc-layb', row1, 'Layers')
  layB.onclick = () => { const on = !row2.classList.contains('open'); row2.classList.toggle('open', on); layB.classList.toggle('on', on); resize() }
  el('span', 'uc-lab', row2, 'Depth')
  const segV = el('span', 'uc-seg', row2)
  const vBtns = [[VE_DEFAULT, VE_DEFAULT + '× exaggerated'], [1, 'true scale']].map(([v, t]) => { const b = el('button', null, segV, t); b.onclick = () => pickVE(v); b.__v = v; return b })
  const tog = (label, obj, on) => {
    const b = el('button', 'uc-btn' + (on ? ' on' : ''), row2, label); obj.visible = on
    b.onclick = () => { obj.visible = !obj.visible; b.classList.toggle('on', obj.visible); dirty = true; labelsDirty = true }
    return b
  }
  {
    const b = el('button', 'uc-btn on', row2, 'ground')
    b.onclick = () => { groundOn = !groundOn; b.classList.toggle('on', groundOn); groundGroup.visible = groundOn && !secOn
      for (const k in secGroups) secGroups[k].visible = k === secOn && groundOn; dirty = true; labelsDirty = true }
  }
  tog('elevated lines', lineGroups.above, true); tog('planned', lineGroups.future, true); tog('stations', stGroup, true)
  const veNote = el('span', 'uc-ve', row2)
  // the key: route bullets for the subway, a swatch for the railroads
  const keyEl = el('div', 'uc-key', wrap, '<div class="h">Lines</div>' + KEY.map(([b, t, c]) => `<div>${b ? BL(b) : `<span class="sw" style="background:${c}"></span>`}${t ? (b ? ' ' : '') + t : ''}</div>`).join(''))
  keyB.onclick = () => { const on = !keyEl.classList.contains('open'); keyEl.classList.toggle('open', on); keyB.classList.toggle('on', on); labelsDirty = true; dirty = true }
  const nPub = new Set(D.stations.filter(s => s.d === 0).map(s => s.n)).size
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches
  foot = el('div', 'uc-foot', wrap)
  // phones: one line, with the full note behind a button
  el('div', 'uc-fs', foot, `<span>${coarse ? 'Tap' : 'Hover over'} a line for its depth. † unverified</span><button class="uc-btn">Sources</button>`)
    .querySelector('button').onclick = ev => { const on = !foot.classList.contains('open'); foot.classList.toggle('open', on); ev.target.classList.toggle('on', on) }
  el('div', 'uc-fl', foot, `Depths come from published figures for ${nPub} stations and from the engineering profiles of the Hudson and East River tunnels, interpolated along the track between them. Elsewhere they are estimated from OpenStreetMap’s layer order. ${coarse ? 'Tap' : 'Hover over'} a line for its depth. † Unverified: one weak source, sources that disagree, or no source. <a href="./">Back to finding your NJ Transit train in Penn Station</a>.`)
  const labelsEl = el('div', 'uc-labels', wrap)
  const tip = el('div', 'uc-tip hidden', wrap), mark = el('div', 'uc-mark hidden', wrap)

  // ------------------------------------------------------------ labels
  const ctrlBy = Object.fromEntries(D.controls.map(c => [c.n, c]))
  const ctrlStatus = Object.fromEntries(D.controls.map(c => [c.n, c.status]))
  const labs = [], narrowAtMount = wrap.clientWidth < 640
  for (const L of LABELS) {
    let at = L.at
    if (L.ctrl && ctrlBy[L.ctrl]) { const c = ctrlBy[L.ctrl]; at = [c.x, c.y, c.z] }
    if (L.st) { const s = D.stations.filter(s => s.n.startsWith(L.st)).sort((a, b) => a.z - b.z)[0]; if (s) at = [s.x, s.y, s.z] }
    if (L.tunnel || L.line) {
      const ls = D.lines.filter(l => L.tunnel ? l.t === L.tunnel : D.names[l.n].startsWith(L.line))
      if (ls.length) {
        // deepest vertex for tunnels, a fraction along the longest for named lines
        if (L.tunnel) { let best = null; for (const l of ls) for (let i = 0; i < l.p.length; i += 3) if (!best || l.p[i + 2] < best[2]) best = [l.p[i], l.p[i + 1], l.p[i + 2]]; at = best }
        else { const l = ls.sort((a, b) => b.p.length - a.p.length)[0], k = Math.floor((l.p.length / 3 - 1) * L.frac) * 3; at = [l.p[k], l.p[k + 1], l.p[k + 2]] }
      }
    }
    if (!at) continue
    const e = el('div', 'uc-l' + (L.dot !== false ? ' dot' : '') + (L.side === 'l' ? ' left' : '') + (L.cls ? ' ' + L.cls : ''), labelsEl, (narrowAtMount && L.htmlN) || L.html)
    const fixedLeft = (L.cls || '').includes('left')
    labs.push({ e, at, pri: L.pri, w: 0, h: 0, dy: L.dy || 0, sec: L.sec, also: L.also, pin: L.pin, fixed: fixedLeft || !!L.pin, left: L.side === 'l' || fixedLeft })
    // depth ticks repeat on each row of a section drawn in rows
    if (L.tick) for (let r = 1; r < 4; r++) labs.push({ ...labs[labs.length - 1], e: el('div', e.className, labelsEl, e.innerHTML), row: r, pri: L.pri - 0.1 })
  }

  // East River preset: a dashed drop from the water surface to each crossing's deepest point, so the dip under
  // the river reads in 3D (depths are the labels' anchors, already the deepest vertex of each tube)
  const dropGroup = new THREE.Group(); dropGroup.visible = false; world.add(dropGroup)
  {
    const seg = []
    for (const l of labs) { const [x, y, z] = l.at; if (z < -12 && x > 2000 && x < 3300 && y > -400 && y < 2300) seg.push(x, 0, -y, x, z, -y) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3))
    const ls = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: '#1d3557', dashSize: 6, gapSize: 5 })); ls.computeLineDistances(); ls.renderOrder = 5
    dropGroup.add(ls)
  }

  // ------------------------------------------------------------ picking (screen-space, CPU)
  // one flat array of vertices across all lines; segIdx maps a segment to its line and vertex
  let nv = 0; for (const l of D.lines) nv += l.p.length / 3
  const V = new Float32Array(nv * 3), lineOf = new Int32Array(nv), vk = new Int32Array(nv), lineStart = []
  { let o = 0; D.lines.forEach((l, li) => { lineStart.push(o); for (let i = 0; i < l.p.length; i += 3) { V.set([l.p[i], l.p[i + 1], l.p[i + 2]], o * 3); lineOf[o] = li; vk[o] = i / 3; o++ } }) }
  const SX = new Float32Array(nv), SY = new Float32Array(nv), SW = new Float32Array(nv)
  const stV = D.stations.filter(s => s.u)
  const v4 = new THREE.Vector4(), pm = new THREE.Matrix4()
  let projDirty = true
  // in rows, every vertex is projected through one row (the one under the pointer), so that a segment running past the
  // row's ends is still caught; pick() then keeps only hits inside that row's stretch
  let projRow = -1
  function project(ri = 0) {
    if (rows) {
      for (let i = 0; i < nv; i++) { const q = rowXY(V[i * 3], V[i * 3 + 1], V[i * 3 + 2], ri); SW[i] = 1; SX[i] = q[0]; SY[i] = q[1] }
      projDirty = false; projRow = ri; return
    }
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const e = pm.elements, W = renderer.domElement.clientWidth, Hh = renderer.domElement.clientHeight
    for (let i = 0; i < nv; i++) {
      const x = V[i * 3], y = V[i * 3 + 2] * VE, z = -V[i * 3 + 1]
      const w = e[3] * x + e[7] * y + e[11] * z + e[15]
      SW[i] = w
      SX[i] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * W
      SY[i] = (-(e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5 + 0.5) * Hh
    }
    projDirty = false
  }
  function toScreen(x, y, z) {
    if (rows) return rowXY(x, y, z)
    v4.set(x, z * VE, -y, 1).applyMatrix4(pm)
    if (v4.w <= 0) return null
    return [(v4.x / v4.w * 0.5 + 0.5) * renderer.domElement.clientWidth, (-v4.y / v4.w * 0.5 + 0.5) * renderer.domElement.clientHeight]
  }
  function pick(mx, my, touch) {
    let row = null
    if (rows) {
      const ri = rows.list.findIndex(q => my >= q.y0 - ROW_GAP / 2 && my <= q.y0 + q.h + ROW_GAP / 2)
      if (ri < 0) return null
      row = rows.list[ri]
      if (projDirty || projRow !== ri) project(ri)
    } else if (projDirty) project()
    // a fingertip gets a wider catch than a mouse pointer
    const R = touch ? 16 : 9, RS = touch ? 14 : 6
    let best = null, bd = R * R
    // stations first (they sit on the lines)
    if (stGroup.visible) for (const s of stV) {
      if (!inSlab(s.x, s.y)) continue
      const p = toScreen(s.x, s.y, s.z); if (!p) continue
      const d = (p[0] - mx) ** 2 + (p[1] - my) ** 2
      if (d < Math.min(bd, RS * RS)) { bd = d; best = { st: s } }
    }
    if (best) return best
    for (let i = 0; i < nv - 1; i++) {
      if (lineOf[i] !== lineOf[i + 1] || SW[i] <= 0 || SW[i + 1] <= 0) continue
      if (secOn && !(inSlab(V[i * 3], V[i * 3 + 1]) && inSlab(V[i * 3 + 3], V[i * 3 + 4]))) continue
      const l = D.lines[lineOf[i]], s = styleOf(l)
      if (!lineGroups[s].visible) continue
      const ax = SX[i], ay = SY[i], dx = SX[i + 1] - ax, dy = SY[i + 1] - ay
      const L2 = dx * dx + dy * dy
      let t = L2 > 0 ? ((mx - ax) * dx + (my - ay) * dy) / L2 : 0; t = Math.max(0, Math.min(1, t))
      let d = (ax + t * dx - mx) ** 2 + (ay + t * dy - my) ** 2
      if (row) { const a = V[i * 3 + (rows.axis === 'y' ? 0 : 1)], b = V[i * 3 + 3 + (rows.axis === 'y' ? 0 : 1)], sq = a + (b - a) * t; if (sq < row.s0 - 2 || sq > row.s1 + 2) continue }
      if (s === 'above') d += 12  // prefer the underground line when they overlap on screen
      if (d < bd) { bd = d; best = { li: lineOf[i], k: vk[i], t } }
    }
    return best
  }
  function describe(h) {
    const nm = dn => dn.replace(/ \((32nd|33rd) St pair\)/, '') + (ctrlStatus[dn] === 'UNVERIFIED' ? '†' : '')
    // d is the track distance (m) to the published depth the solve interpolated from; the build gives -1 when no
    // published depth lies within 1.5 km of track, and the depth then rests on OpenStreetMap's layer order alone
    const prov = (d, dn) => d === 0 ? `published depth: ${nm(dn)}` : d > 0 && d < 1500 ? `interpolated along the track, ${(d / 1000).toFixed(1)} km from the published depth at ${nm(dn)}` : 'estimated from OpenStreetMap layer order†'
    const sea = z => Math.abs(z) < 1 ? 'at sea level' : z > 0 ? `${fmtFt(z)} above sea level` : `${fmtFt(-z)} below sea level`
    if (h.st) {
      const s = h.st, c = s.d === 0 ? ctrlBy[s.dn] : null
      const head = `<b>${s.n}</b>${s.r ? ' <span class=m>' + s.r.replace(/;/g, ' ') + '</span>' : ''}<br>`
      const dag = s.d >= 0 && s.d < 1500 ? '' : '†'
      if (c && /mezzanine/.test(c.n)) {
        const dep = s.g - s.z
        return head + `lower mezzanine about ${fmtFt(dep)} (${fmtM(dep)}) below the street, ${sea(s.z)}; the platform is a little lower†<br><span class=m>published depth: ${c.n.split(',')[0]}</span>`
      }
      const z = s.pz ?? s.z, dep = s.g - z
      return head + `${s.pz != null ? 'platform' : 'deepest platform'} about ${fmtFt(dep)}${dag} (${fmtM(dep)}) below the street, ${sea(z)}<br><span class=m>${prov(s.d, s.dn)}</span>`
    }
    const l = D.lines[h.li], k = h.k, t = h.t, p = l.p
    const z = p[k * 3 + 2] + (p[k * 3 + 5] - p[k * 3 + 2]) * t
    const gz = l.gz[k] + (l.gz[k + 1] - l.gz[k]) * t
    const wet = l.w[t < 0.5 ? k : k + 1]
    const d = t < 0.5 ? l.d[k] : l.d[k + 1], dn = D.names[t < 0.5 ? l.dn[k] : l.dn[k + 1]]
    const name = D.names[l.n] || ''
    let head = `<span class=sw style="background:${l.c}"></span><b>${name || (l.t || 'track')}</b>`
    if (l.s) head += ` <span class=m>${l.s}</span>`
    let body = []
    if (l.t && l.t !== name && !name.includes(l.t.split(' (')[0])) body.push(l.t)
    if (l.vc !== 'under') {
      const up = z - Math.max(gz, 0)
      body.push(up > 3 ? `elevated, about ${fmtFt(up)} above the ${wet ? 'water' : 'street'} (approximate)` : 'at street level')
    } else {
      const modelOnly = MODEL_ONLY.has(l.t), dag = modelOnly || !(d >= 0 && d < 1500) ? '†' : ''
      body.push(wet ? `${fmtFt(-z)}${dag} (${fmtM(-z)}) below sea level, ${fmtFt(gz - z)} under the riverbed`
        : `${fmtFt(gz - z)}${dag} (${fmtM(gz - z)}) below the street, ${sea(z)}`)
      if (/Gateway/.test(l.t) && p[k * 3] < -4200) body.push('<span class=m>portal drawn about 600 ft south of the North River Tunnels portal, the distance in the project’s environmental statement; exact spot approximate†</span>')
    }
    if (l.st === 'construction') body.push('<span class=m>under construction</span>')
    if (l.st === 'proposed') body.push('<span class=m>planned</span>')
    if (l.x) body.push('<span class=m>route and depth drawn schematically</span>')
    else if (l.vc === 'under') body.push(`<span class=m>${MODEL_ONLY.has(l.t) ? 'no published depth for this tube; estimated from OpenStreetMap layer order and the riverbed†' : prov(d, dn)}</span>`)
    return head + '<br>' + body.join('<br>')
  }
  let mouse = null
  renderer.domElement.addEventListener('pointermove', ev => {
    if (ev.pointerType !== 'mouse') { if (down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) >= 6) { mouse = null; hoverDirty = true } return }
    const r = renderer.domElement.getBoundingClientRect(); mouse = [ev.clientX - r.left, ev.clientY - r.top, ev.buttons]; hoverDirty = true
  })
  let down = null
  renderer.domElement.addEventListener('pointerdown', ev => { down = [ev.clientX, ev.clientY] })
  renderer.domElement.addEventListener('pointerup', ev => {
    // a tap (touch screens have no hover): show the tooltip where it landed
    if (down && Math.hypot(ev.clientX - down[0], ev.clientY - down[1]) < 6) {
      const r = renderer.domElement.getBoundingClientRect(); mouse = [ev.clientX - r.left, ev.clientY - r.top, 0, ev.pointerType !== 'mouse']; hoverDirty = true
    }
    down = null
  })
  // a finger lifting also fires pointerleave: only a mouse leaving the canvas clears the tooltip
  renderer.domElement.addEventListener('pointerleave', ev => { if (ev.pointerType !== 'mouse') return; mouse = null; tip.classList.add('hidden'); mark.classList.add('hidden') })
  let hoverDirty = false
  function hover() {
    hoverDirty = false
    const off = () => { tip.classList.add('hidden'); mark.classList.add('hidden') }
    if (!mouse || mouse[2]) return off()
    const h = pick(mouse[0], mouse[1], mouse[3])
    if (!h) return off()
    tip.innerHTML = describe(h); tip.classList.remove('hidden')
    const W = wrap.clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight
    // a tap: a ring where the finger landed, and the note docked at the foot of the drawing, clear of the finger
    // (at the top instead when the tap is low on the screen)
    mark.classList.toggle('hidden', !mouse[3])
    if (mouse[3]) mark.style.left = mouse[0] + 'px', mark.style.top = mouse[1] + 'px'
    if (mouse[3] && W < 640) {
      const low = mouse[1] > viewH() - th - 40
      tip.style.left = '8px'; tip.style.top = (low ? top.offsetHeight + 18 : viewH() - th - 8) + 'px'; return
    }
    let x = mouse[0] + 14, y = mouse[1] + 14
    if (x + tw > W - 6) x = mouse[0] - tw - 14
    if (y + th > viewH() - 6) y = mouse[1] - th - 14
    tip.style.left = x + 'px'; tip.style.top = y + 'px'
  }

  // ------------------------------------------------------------ camera
  const target = new THREE.Vector3()
  const FOV = 32
  function camFor(c, ve, fov) {
    const az = c.az * Math.PI / 180, elv = c.el * Math.PI / 180
    const t = new THREE.Vector3(c.target[0], c.target[2] * ve, -c.target[1])
    const fit = Math.max(1, 1.25 / pcam.aspect)  // narrow screens: back off so the same width fits
    // span: the visible width; tall phone screens get a narrower slice so the section is not a sliver
    const dist = c.dist * fit
    const off = new THREE.Vector3(Math.sin(az) * Math.cos(elv), Math.sin(elv), Math.cos(az) * Math.cos(elv)).multiplyScalar(dist)
    return [t, t.clone().add(off)]
  }
  // a section view: fit the box S.fit (or S.fitN) between the header and the footer. Returns the camera target and a
  // perspective pose (fov 7) whose view at the target matches the orthographic one, plus the depth stretch to use.
  function secPose(p) {
    const S = p.sec, W = wrap.clientWidth, Hh = viewH(), narrow = W < 640
    const [s0, s1, z0, z1] = (narrow && S.fitN) || S.fit
    const topH = top.offsetHeight + 22, footH = W < 640 ? 10 : Math.max(foot.offsetHeight, keyEl.offsetHeight) + 22
    const aw = W - 28, ah = Math.max(120, Hh - topH - footH)
    const k0 = aw / (s1 - s0)
    let ve = userVE
    const k = Math.min(k0, ah / ((z1 - z0) * ve))  // px per m
    const sc = (s0 + s1) / 2, zc = (z0 + z1) / 2 * ve + (topH + ah / 2 - Hh / 2) / k
    const t = S.axis === 'y' ? new THREE.Vector3(sc, zc, -S.at) : new THREE.Vector3(S.at, zc, -sc)
    const az = p.cam.az * Math.PI / 180, fov = p.fov || 7
    const dist = (Hh / k) / (2 * Math.tan(fov * Math.PI / 360))
    return { t, p: t.clone().add(new THREE.Vector3(Math.sin(az), 0, Math.cos(az)).multiplyScalar(dist)), fov, ve }
  }
  // A long section in a wide or tall window is a sliver. Split it into 2 to 4 stacked rows, each a stretch of the cut
  // at the same scale and the same depth stretch, read left to right and top to bottom. rows is null for one row.
  let rows = null
  const ROW_GAP = 34
  function rowLayout(p) {
    const S = p.sec, W = wrap.clientWidth, Hh = viewH(), narrow = W < 640
    const topH = top.offsetHeight + 22, footH = narrow ? 10 : Math.max(foot.offsetHeight, keyEl.offsetHeight) + 22
    const aw = W - 28, ah = Math.max(120, Hh - topH - footH)
    const pick = f => { const [s0, s1, z0, z1] = f, zr = (z1 - z0) * userVE; let best = null
      for (let R = 1; R <= 4; R++) { const k = Math.min(aw * R / (s1 - s0), (ah - ROW_GAP * (R - 1)) / R / zr); if (!best || k > best.k * 1.12) best = { R, k, f, zr } }
      return best }
    // the whole stretch in rows beats a cropped stretch in one row whenever it is at least as large
    let b = pick(S.fitRows || S.fit)
    if (b.R === 1) return null
    const [s0, s1, z0, z1] = b.f, { R, k, zr } = b, rowH = zr * k, tot = R * rowH + (R - 1) * ROW_GAP
    const az = p.cam.az * Math.PI / 180, sign = S.axis === 'y' ? Math.sign(Math.cos(az)) || 1 : Math.sign(Math.sin(az)) || 1
    const span = (s1 - s0) / R, y0 = topH + (ah - tot) / 2, list = []
    for (let r = 0; r < R; r++) {
      const a = (sign > 0) !== !!S.eastFirst ? s0 + span * r : s1 - span * (r + 1)
      list.push({ s0: a, s1: a + span, sc: a + span / 2, y0: y0 + r * (rowH + ROW_GAP), h: rowH })
    }
    return { k, sign, list, axis: S.axis, at: S.at, zc: (z0 + z1) / 2 * userVE, sc: (s0 + s1) / 2, az }
  }
  // frame point -> screen, through the row that holds it (or null)
  function rowXY(x, y, z, ri) {
    const s = rows.axis === 'y' ? x : y, W = wrap.clientWidth
    let r = ri
    if (r == null) { r = rows.list.findIndex(q => s >= q.s0 - 1 && s <= q.s1 + 1); if (r < 0) return null }
    const q = rows.list[r]
    return [W / 2 + rows.sign * (s - q.sc) * rows.k, q.y0 + q.h / 2 - (z * VE - rows.zc) * rows.k]
  }
  function rowsCamera() {
    const t = rows.axis === 'y' ? new THREE.Vector3(rows.sc, rows.zc, -rows.at) : new THREE.Vector3(rows.at, rows.zc, -rows.sc)
    controls.target.copy(t)
    ocam.position.copy(t).add(new THREE.Vector3(Math.sin(rows.az), 0, Math.cos(rows.az)).multiplyScalar(20000))
    ocam.zoom = 1; ocam.lookAt(t); ocam.userData.k = rows.k; ocam.updateMatrixWorld()
    useCam(ocam)
  }
  function renderRows() {
    const W = wrap.clientWidth, Hh = viewH(), k = rows.k
    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, Hh); renderer.clear()
    renderer.setScissorTest(true); renderer.autoClear = false
    for (const q of rows.list) {
      const vy = q.y0 - ROW_GAP / 2 + 4, vh = q.h + ROW_GAP - 8, du = rows.sign * (q.sc - rows.sc)
      const cy = (q.y0 + q.h / 2) - (vy + vh / 2) // the row's centre sits at the viewport's centre
      ocam.left = du - W / (2 * k); ocam.right = du + W / (2 * k); ocam.top = vh / (2 * k) - cy / k; ocam.bottom = -vh / (2 * k) - cy / k
      ocam.updateProjectionMatrix()
      renderer.setViewport(0, Hh - vy - vh, W, vh); renderer.setScissor(0, Hh - vy - vh, W, vh)
      for (const m of mats) m.resolution.set(W, vh)
      renderer.render(scene, ocam)
    }
    renderer.setScissorTest(false); renderer.autoClear = true; renderer.setViewport(0, 0, W, Hh)
    for (const m of mats) m.resolution.set(W, Hh)
    ocam.left = -W / (2 * k); ocam.right = W / (2 * k); ocam.top = Hh / (2 * k); ocam.bottom = -Hh / (2 * k); ocam.updateProjectionMatrix()
  }
  // a drag or zoom leaves the rows: one row at the same scale, centred on the section
  function dropRows() { if (!rows) return; rows = null; dirty = true; projDirty = true; labelsDirty = true }
  function useCam(c) { if (camera !== c) { camera = c; controls.object = c } }
  // swap the perspective camera for an orthographic one with the same view at the target
  function toOrtho() {
    const W = wrap.clientWidth, Hh = viewH(), dist = pcam.position.distanceTo(controls.target)
    const k = Hh / (2 * dist * Math.tan(pcam.fov * Math.PI / 360))
    ocam.userData.k = k; ocam.zoom = 1
    ocam.left = -W / (2 * k); ocam.right = W / (2 * k); ocam.top = Hh / (2 * k); ocam.bottom = -Hh / (2 * k)
    ocam.position.copy(pcam.position); ocam.quaternion.copy(pcam.quaternion); ocam.updateProjectionMatrix()
    useCam(ocam)
  }
  function toPersp() {
    if (camera !== ocam) return
    const dist = ocam.position.distanceTo(controls.target), visH = (ocam.top - ocam.bottom) / ocam.zoom
    pcam.position.copy(ocam.position); pcam.quaternion.copy(ocam.quaternion)
    pcam.fov = Math.atan(visH / (2 * dist)) * 360 / Math.PI; pcam.updateProjectionMatrix()
    useCam(pcam)
  }
  let anim = null, cur = 0, userVE = VE_DEFAULT
  const markPreset = () => { pBtns.forEach((b, j) => b.classList.toggle('on', j === cur)); pSel.value = String(cur) }
  function go(i, instant) {
    cur = i; markPreset(); mouse = null; hoverDirty = true
    const P = PRESETS[i]
    // in the 3D views the key moves to the empty top right, off the lower Manhattan labels; sections keep it at the foot,
    // and so does Penn and Grand Central, whose East River crossings fill the top right
    wrap.classList.toggle('key-top', !P.sec && P.key !== 'bottom')
    wrap.classList.toggle('key-off', P.key === 'off')
    dropGroup.visible = P.id === 'east'
    toPersp()
    let t, p, fov = P.fov || FOV, ve = P.ve && userVE > 1 ? P.ve : userVE
    rows = null
    if (P.sec) {
      if (ve !== VE) setVE(ve)
      rows = rowLayout(P)
      if (rows) { anim = null; rowsCamera(); applySection(P); dirty = true; projDirty = true; labelsDirty = true; return }
    }
    if (P.sec) ({ ve } = secPose(P))
    if (ve !== VE) setVE(ve)
    if (P.sec) ({ t, p, fov } = secPose(P))
    else [t, p] = camFor(wrap.clientWidth < 640 && P.camN ? P.camN : P.cam, VE, fov)
    if (instant) { controls.target.copy(t); camera.position.copy(p); camera.fov = fov; camera.lookAt(t); camera.updateProjectionMatrix(); anim = null; if (P.sec) toOrtho() }
    else anim = { t0: performance.now(), dur: 1100, ft: controls.target.clone(), fp: camera.position.clone(), tt: t, tp: p, ff: camera.fov, tf: fov, sec: !!P.sec }
    applySection(P)
    dirty = true
  }
  function setVE(v) {
    const r = v / VE; VE = v; world.scale.y = v; stBoxes(v); for (const o of pennBox) o.scale.y = 1 / v
    const oy = controls.target.y; controls.target.y *= r; camera.position.y += controls.target.y - oy
    if (anim) { anim.tt.y *= r; anim.tp.y *= r }
    vBtns.forEach(b => b.classList.toggle('on', b.__v === 1 ? v === 1 : v > 1))
    vBtns[0].textContent = (v > 1 ? v : VE_DEFAULT) + '× exaggerated'
    veNote.textContent = v === 1 ? 'Depth drawn at true scale' : `Depth drawn ${v}× deeper than true scale`
    dirty = true; projDirty = true; labelsDirty = true
  }
  function pickVE(v) {
    userVE = v
    if (secOn && PRESETS[cur].id === secOn) go(cur)  // a section refits to the new stretch
    else setVE(v)
  }
  // a drag or zoom leaves the preset; a section stays cut (and its button lit) until another preset is chosen.
  // A tap (a press that never moves the camera) leaves everything as it is, so a tap on a sectioned row keeps the rows.
  let leaving = false
  controls.addEventListener('change', () => {
    dirty = true; projDirty = true; labelsDirty = true
    if (leaving) { leaving = false; dropRows(); pBtns.forEach((b, j) => b.classList.toggle('on', PRESETS[j].id === secOn)) }
  })
  controls.addEventListener('start', () => {
    if (anim) { const s = anim.sec; camera.fov = anim.tf; camera.updateProjectionMatrix(); anim = null; if (s) toOrtho() }
    leaving = true
  })
  controls.addEventListener('end', () => { leaving = false })

  // ------------------------------------------------------------ resize + loop
  function resize() {
    const w = wrap.clientWidth, h = viewH()
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px'
    pcam.aspect = w / h; pcam.updateProjectionMatrix()
    if (ocam.userData.k) { const k = ocam.userData.k; ocam.left = -w / (2 * k); ocam.right = w / (2 * k); ocam.top = h / (2 * k); ocam.bottom = -h / (2 * k); ocam.updateProjectionMatrix() }
    veil.style.height = (top.offsetHeight + 26) + 'px'
    for (const m of mats) m.resolution.set(w, h)
    if (rows && PRESETS[cur].sec) { rows = rowLayout(PRESETS[cur]); if (rows) rowsCamera() }
    dirty = true; projDirty = true; labelsDirty = true
  }
  new ResizeObserver(resize).observe(wrap)
  let dirty = true, labelsDirty = true
  function placeLabels() {
    labelsDirty = false
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const W = wrap.clientWidth, Hh = viewH(), placed = []
    for (const L of labs) { if (!L.w) { L.w = L.e.offsetWidth || 80; L.h = L.e.offsetHeight || 14 } }
    const topY = top.offsetHeight + 16, dist = camera.position.distanceTo(controls.target), wp = new THREE.Vector3()
    // no label under the key or the footer: their boxes count as placed
    const wr = wrap.getBoundingClientRect()
    for (const o of [keyEl, foot]) {
      if (!o.offsetWidth || getComputedStyle(o).display === 'none') continue
      const b = o.getBoundingClientRect(); placed.push([b.left - wr.left, b.top - wr.top, b.right - wr.left, b.bottom - wr.top])
    }
    for (const L of [...labs].sort((a, b) => b.pri - a.pri)) {
      let s = toScreen(...L.at)
      // in rows, edge-pinned labels go on the first row (left) or the last (right)
      if (L.row && (!rows || L.row >= rows.list.length)) { L.e.style.display = 'none'; continue }
      if (rows && L.pin) s = rowXY(L.at[0], L.at[1], L.at[2], L.row || (L.pin === 'l' ? 0 : rows.list.length - 1))
      if (s) { s[1] += L.dy; if (L.pin === 'l') s[0] = 8; if (L.pin === 'r') s[0] = W - 8 }
      let show = !!s && s[0] > 0 && s[0] < W && s[1] > topY && s[1] < Hh - 40
      // the whole label must fit across the screen: flip it to the other side of its anchor if needed
      let left = L.left
      const fits = lf => lf ? s[0] - L.w - 8 >= 2 : s[0] + L.w + 8 <= W - 2
      if (show && !fits(left)) { if (!L.fixed && fits(!left)) left = !left; else show = false }
      // section labels only in their section; in a section, only labels inside the slab
      if (show) show = L.sec ? L.sec === secOn : (!secOn || (L.also === secOn && inSlab(L.at[0], L.at[1])))
      // drop labels far behind the focus, where they pile up on the horizon
      if (show && !secOn) show = camera.position.distanceTo(wp.set(L.at[0], L.at[2] * VE, -L.at[1])) < 1.8 * dist
      if (show) {
        const r = left ? [s[0] - L.w - 8, s[1] - L.h / 2, s[0], s[1] + L.h / 2] : [s[0], s[1] - L.h / 2, s[0] + L.w + 8, s[1] + L.h / 2]
        if (placed.some(q => r[0] < q[2] + 4 && r[2] > q[0] - 4 && r[1] < q[3] + 2 && r[3] > q[1] - 2)) show = false
        else placed.push(r)
      }
      L.e.style.display = show ? '' : 'none'
      if (show && !L.fixed) L.e.classList.toggle('left', left)
      if (show) L.e.style.left = s[0] + 'px', L.e.style.top = s[1] + 'px'
    }
  }
  function frame(now) {
    requestAnimationFrame(frame)
    if (anim) {
      let f = Math.min(1, (now - anim.t0) / anim.dur); const e = f < 0.5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2
      controls.target.lerpVectors(anim.ft, anim.tt, e); camera.position.lerpVectors(anim.fp, anim.tp, e)
      // keep the visible width steady while the field of view changes: tan(fov/2) eases, not fov
      const tf = Math.tan(anim.ff * Math.PI / 360) + (Math.tan(anim.tf * Math.PI / 360) - Math.tan(anim.ff * Math.PI / 360)) * e
      camera.fov = Math.atan(tf) * 360 / Math.PI; camera.updateProjectionMatrix()
      if (f >= 1) { const s = anim.sec; anim = null; if (s) { camera.fov = Math.atan(tf) * 360 / Math.PI; camera.lookAt(controls.target); camera.updateProjectionMatrix(); toOrtho() } }
      dirty = true; projDirty = true; labelsDirty = true
    }
    const moved = controls.update()
    if (moved) { dirty = true; projDirty = true; labelsDirty = true }
    if (!dirty) { if (hoverDirty) hover(); return }
    const dist = camera.position.distanceTo(controls.target)
    // thinner ground at grazing angles, where the terrain stacks up in front of the lines
    const elv = Math.asin(Math.max(-1, Math.min(1, (camera.position.y - controls.target.y) / dist)))
    groundMat.opacity = 0.1 + 0.22 * Math.max(0, Math.min(1, elv / 0.6))
    camera.near = Math.max(2, dist / 400); camera.far = dist * 12 + 40000; camera.updateProjectionMatrix()
    if (rows && camera === ocam) renderRows(); else renderer.render(scene, camera)
    dirty = false
    if (labelsDirty) placeLabels()
    if (hoverDirty || mouse) hover()
  }
  resize(); setVE(VE_DEFAULT); go(0, true)
  const p0 = pBtns[0]; p0.classList.add('on')
  requestAnimationFrame(frame)
  const api = { go: (i, instant) => go(typeof i === 'string' ? PRESETS.findIndex(p => p.id === i) : i, instant), setVE, presets: PRESETS.map(p => p.id), get camera() { return camera }, controls, pick, describe,
    screenOf: (x, y, z) => { pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); return toScreen(x, y, z) },
    hoverAt: (x, y, touch) => { mouse = [x, y, 0, !!touch]; hoverDirty = true; dirty = true } }
  root.__uc = api
  return api
}

const auto = document.getElementById('undercity')
if (auto) mountUndercity(auto)
