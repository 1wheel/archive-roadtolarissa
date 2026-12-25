// The real block at eye level: drag to look, arrow keys or the buttons to walk.  ?at=x,z,bearing,pitch  ?side=w  ?mood=blizzard  ?snow=1
import * as THREE from './three.module.min.js'
import {loadStreet, runs, houses} from './street.js?5'
import {openLook, MOODS} from './street-look.js?1'

const Q = new URLSearchParams(location.search), side = Q.get('side') == 'w' ? 'w' : 'e', canvas = document.getElementById('c'), busy = document.getElementById('busy')
const [x0, z0, yaw0, pitch0] = (Q.get('at') || (side == 'e' ? '270,23,-58,3' : '-270,23,58,3')).split(',').map(Number)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), RAD = Math.PI/180
const cam = new THREE.PerspectiveCamera(60, 1, .3, 6000); cam.rotation.order = 'YXZ'
let x = x0, z = z0, yaw = yaw0 || 0, pitch = pitch0 || 0, vx = 0, vz = 0, keys = {}
await loadStreet(side)
const look = await openLook(canvas, {side, mood: Q.get('mood') || 'eve', at: [x, 6, z]}).catch(e => { busy.textContent = e.message; throw e }), V = look.V
if (Q.has('snow')) V.snow = +Q.get('snow')

// ---- a few strings of our own: wire, sockets, C9 bulbs, hung from the same hooks the game uses
const wireM = new THREE.MeshBasicMaterial({color: '#16301f'}), sockM = new THREE.MeshBasicMaterial({color: '#1d3a28'}), COL = ['#ff3b20', '#ffb21a', '#35c84a', '#3b6cff', '#ff7a1c']
const bulbG = new THREE.LatheGeometry([[0, 0], [.028, -.005], [.042, -.045], [.046, -.075], [.036, -.12], [.018, -.155], [0, -.17]].map(p => new THREE.Vector2(...p)), 10), sockG = new THREE.CylinderGeometry(.027, .032, .09, 8); sockG.translate(0, .035, 0)
const sparks = [], spots = []
function hang(run, cols, gap = 1){
  let P = run.hooks.map(h => h.p), pts = [], left = 0, k = 0
  P.slice(1).forEach((b, i) => { let a = P[i], n = 6, L = a.distanceTo(b), sag = Math.min(.35, L*L*.02 + .02); for (let j = i ? 1 : 0; j <= n; j++){ let t = j/n; pts.push(a.clone().lerp(b, t).setY(a.y + (b.y - a.y)*t - 4*sag*t*(1 - t))) } })
  look.scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length*2, .012, 5), wireM))
  for (let i = 1; i < pts.length; i++){ let L = pts[i].distanceTo(pts[i - 1]); for (; left <= L; left += gap){ let p = pts[i - 1].clone().lerp(pts[i], left/L), c = cols[k++%cols.length]; p.y -= .05; spots.push([p, c, Math.sin(k*7.1)*.35, Math.sin(k*3.7)*.35]); sparks.push([p.x, p.y - .08, p.z, c, .075]) } left -= L }
}
const at = side == 'e' ? 19 : 8, G = runs.filter(r => r.h == at && r.name == 'gutter'); G.slice(0, 2).forEach((r, i) => hang(r, i ? ['#ffd08a'] : COL, i ? .8 : 1))
const sock = new THREE.InstancedMesh(sockG, sockM, spots.length), glass = new THREE.InstancedMesh(bulbG, new THREE.MeshBasicMaterial({color: '#fff'}), spots.length), m = new THREE.Matrix4, e = new THREE.Euler
spots.forEach(([p, c, a, b], i) => { m.makeRotationFromEuler(e.set(a, 0, b)).setPosition(p); sock.setMatrixAt(i, m); glass.setMatrixAt(i, m); glass.setColorAt(i, new THREE.Color(c)) })
if (spots.length) look.scene.add(sock, glass)
look.bulbs(sparks)

// ---- looking and walking
const P = new Map; let pinch = 0, zoom = 1
canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0 }
canvas.onpointermove = e => { let p = P.get(e.pointerId); if (!p) return; let dx = e.clientX - p[0], dy = e.clientY - p[1]; P.set(e.pointerId, [e.clientX, e.clientY])
  if (P.size == 2){ let [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom = clamp(zoom*d/pinch, .8, 5); pinch = d; return }
  let k = cam.fov/innerHeight; yaw -= dx*k/Math.max(.35, Math.cos(pitch*RAD)); pitch = clamp(pitch + dy*k, -80, 80) }
canvas.onpointerup = canvas.onpointercancel = e => { P.delete(e.pointerId); pinch = 0 }
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = clamp(zoom*Math.exp(-clamp(e.deltaY, -60, 60)*.0035), .8, 5) }, {passive: false})
const K = {ArrowUp: 'f', KeyW: 'f', ArrowDown: 'b', KeyS: 'b', ArrowLeft: 'l', ArrowRight: 'r', KeyA: 'sl', KeyD: 'sr', ShiftLeft: 'run'}
addEventListener('keydown', e => { if (K[e.code] && !e.metaKey && !e.ctrlKey){ keys[K[e.code]] = 1; e.preventDefault() } }); addEventListener('keyup', e => { if (K[e.code]) keys[K[e.code]] = 0 }); addEventListener('blur', () => keys = {})
for (let [k, label, d] of [['l', 'turn left', 'M14 5L7 12l7 7'], ['b', 'walk back', 'M5 10l7 7 7-7'], ['f', 'walk', 'M5 14l7-7 7 7'], ['r', 'turn right', 'M10 5l7 7-7 7']]){
  let b = document.createElement('button'); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.innerHTML = `<svg viewBox='0 0 24 24'><path d='${d}'/></svg>`
  b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys[k] = 1 }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => keys[k] = 0; document.getElementById('go').append(b)
}

// ---- moods
const NAMES = {eve: 'real night', blizzard: 'blizzard', outage: 'power cut', fog: 'fog', dusk: 'blue hour', camcorder: 'camcorder', toomuch: 'too much'}
for (let k in NAMES){ let b = document.createElement('button'); b.type = 'button'; b.textContent = NAMES[k]; b.dataset.mood = k; b.onclick = () => { look.mood(k); Q.set('mood', k); Q.delete('snow'); history.replaceState(null, '', '?' + Q.toString().replace(/%2C/g, ',')); press(); b.blur() }; document.getElementById('moods').append(b) }
function press(){ document.querySelectorAll('#moods button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mood == look.moodName)) }
press()

let last = performance.now()
function step(now){
  requestAnimationFrame(step); let dt = clamp((now - last)/1000, .001, .1); last = now
  yaw += ((keys.r || 0) - (keys.l || 0))*70*dt/zoom
  let f = (keys.f || 0) - (keys.b || 0), q = (keys.sr || 0) - (keys.sl || 0), v = keys.run ? 18 : 6.5, sy = Math.sin(yaw*RAD), cy = Math.cos(yaw*RAD), k = 1 - Math.exp(-dt*8)
  vx += ((sy*f + cy*q)*v - vx)*k; vz += ((-cy*f + sy*q)*v - vz)*k; if (Math.hypot(vx, vz) < .02) vx = vz = 0
  x = clamp(x + vx*dt, -560, 600); z = clamp(z + vz*dt, 14, 78)
  if (vx || vz) for (let t of V.trees || []){ let g = look.toGame(t.o), r = (t.p.d || 0)/2 + 1, dx = x - g[0], dz = z - g[2], d = Math.hypot(dx, dz); if (t.p.d && d < r) x = g[0] + dx/(d || 1)*r, z = g[2] + dz/(d || 1)*r }
  cam.fov = 2*Math.atan(Math.tan((innerWidth < innerHeight*.75 ? 74 : 60)*RAD/2)/zoom)/RAD
  cam.position.set(x, look.height(x, z) + 5.5, z); cam.rotation.set(pitch*RAD, -yaw*RAD, 0)
  look.frame(cam, false); busy.textContent = look.ready ? '' : 'Loading'
}
requestAnimationFrame(step)
window.__look = {look, V, stand(a, b, c, d){ x = a; z = b; yaw = c; pitch = d }, get at(){ return [x, z, yaw, pitch] }, spots}
