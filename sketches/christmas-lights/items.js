// Wreaths, candles, window trees and lawn figures: geometry plus the bulbs on them.
import * as THREE from './three.module.min.js'
import {Geo, K, C, evergreen, rng} from './street.js?5'
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const RED = C('#b3202b'), SNOW = C('#eef2fa'), INK = C('#1d1f24'), WARM = '#ffb454'
const MULTI = ['#ff3b2f', '#2fd35a', '#3f7bff', '#ffb02e', '#ff5fae']

function bow(g, y, s = 1, z = .3){
  for (let q of [-1, 1]){
    g.ball(V(q*.32*s, y + .06*s, z), V(.32*s, .2*s, .12*s), RED, 0, 10)
    g.quad(V(q*.04*s, y, z), V(q*.22*s, y, z), V(q*.46*s, y - .85*s, z + .05), V(q*.24*s, y - .8*s, z + .05), RED)
  }
  g.ball(V(0, y, z + .06), V(.13*s, .13*s, .1*s), C('#d43a3f'), 0, 8)
}
function star(g, y, r, z = 0){
  let c = C('#ffe2a0'), pt = i => { let a = i*Math.PI/5, q = i % 2 ? r*.42 : r; return V(Math.sin(a)*q, y + Math.cos(a)*q, z) }
  for (let i = 0; i < 10; i++) g.tri(V(0, y, z + r*.3), pt(i), pt(i + 1), c, K.glow), g.tri(V(0, y, z - r*.3), pt(i), pt(i + 1), c, K.glow)
}

const make = {
  wreath(g, B){
    g.grid(30, 8, (u, v) => {
      let a = u*Math.PI*2, b = v*Math.PI*2, r = .27*(1 + .22*Math.sin(a*17 + b*3))
      return V(Math.sin(a)*(.95 + Math.cos(b)*r), Math.cos(a)*(.95 + Math.cos(b)*r), .22 + Math.sin(b)*r)
    }, C('#2a6242'), K.needle)
    for (let i = 0; i < 12; i++){ let a = i/12*6.283; B.push({p: V(Math.sin(a)*(.95 + .14*(i % 2 ? 1 : -1)), Math.cos(a)*(.95 + .14*(i % 2 ? 1 : -1)), .56), c: WARM, s: .5, pat: 1}) }
    bow(g, -.78, 1, .55)
  },
  candle(g, B){
    g.box(-.2, .02, .28, .2, .12, .62, C('#c9a24a')); g.tube(V(0, .12, .45), V(0, 1.15, .45), .09, .08, C('#f4ead2'), K.glow, 8)
    B.push({p: V(0, 1.42, .47), c: '#ffb04a', s: 1.5, pat: 4, power: 1.6})
  },
  wtree(g, B){
    evergreen(g, 0, 0, 4.2, 1.25, {bare: 1, seg: 20, low: .5})
    let p = g.p; for (let i = 2; i < p.length; i += 3) p[i] = p[i]*.12 + .12
    let R = rng(3)
    for (let i = 0; i < 26; i++){ let f = (i + .5)/26, w = 1.15*(1 - f); B.push({p: V((R()*2 - 1)*w, .5 + f*3.4, .32), c: MULTI[i % 5], s: .5, pat: 1}) }
    star(g, 4.3, .34, .3); B.push({p: V(0, 4.3, .4), c: '#ffd98a', s: 1.1, pat: 0, power: 1.5})
  },
  bow(g){ bow(g, 0, 1.5, .25) },
  star(g, B){ star(g, .5, 1.05); B.push({p: V(0, .5, .4), c: '#ffd98a', s: 3.4, pat: 3, power: 4}) },
  snowman(g, B){
    let lump = d => 1 + .035*Math.sin(d.x*7)*Math.cos(d.y*6)
    g.ball(V(0, 1.15, 0), V(1.5, 1.35, 1.45), SNOW, K.snow, 22, lump); g.ball(V(0, 3.05, 0), V(1.08, 1, 1.05), SNOW, K.snow, 20, lump); g.ball(V(0, 4.55, 0), V(.78, .74, .76), SNOW, K.snow, 18, lump)
    g.tube(V(0, 4.5, .7), V(.08, 4.42, 1.5), .13, .02, C('#e8792b'), 0, 8)
    for (let x of [-.27, .27]) g.ball(V(x, 4.75, .68), V(.09, .1, .07), INK, 0, 8)
    for (let i = 0; i < 5; i++){ let a = (i - 2)*.3; g.ball(V(Math.sin(a)*.42, 4.3 - Math.cos(a)*.13 + .05, .72), V(.05, .05, .05), INK, 0, 6) }
    for (let y of [2.6, 3.05, 3.5]) g.ball(V(0, y, 1.04 - Math.abs(y - 3.05)*.12), V(.1, .1, .08), INK, 0, 8)
    g.tube(V(0, 5.12, 0), V(0, 5.2, 0), 1.02, 1.02, INK, 0, 18); g.ball(V(0, 5.2, 0), V(1, .04, 1), INK, 0, 16)
    g.tube(V(0, 5.2, 0), V(0, 6.15, 0), .66, .7, INK, 0, 18); g.tube(V(0, 5.22, 0), V(0, 5.45, 0), .69, .69, RED, 0, 18); g.ball(V(0, 6.15, 0), V(.68, .12, .68), SNOW, K.snow, 14)
    g.grid(20, 6, (u, v) => { let a = u*6.283, b = v*6.283; return V(Math.sin(a)*(.8 + Math.cos(b)*.17), 3.93 + Math.sin(b)*.17, Math.cos(a)*(.8 + Math.cos(b)*.17)) }, RED, 0)
    g.quad(V(.3, 3.9, .95), V(.68, 3.9, .88), V(.8, 2.75, 1.16), V(.42, 2.75, 1.22), RED)
    let br = C('#4d3a2e')
    for (let s of [-1, 1]){ g.tube(V(s*.95, 3.3, 0), V(s*2.2, 4, .2), .07, .05, br, 0, 6); g.tube(V(s*1.95, 3.86, .16), V(s*2.15, 4.4, .2), .04, .03, br, 0, 5); g.tube(V(s*2.1, 3.94, .2), V(s*2.6, 3.95, .25), .04, .03, br, 0, 5) }
  },
  deer(g, B){
    let L = [], add = (...q) => { for (let i = 1; i < q.length; i++) L.push([q[i - 1], q[i]]) }
    for (let z of [-.35, .35]){
      add(V(-1.7, 3, z), V(-.4, 2.85, z*1.3), V(1, 3.05, z), V(1.7, 4, z*.6), V(2.05, 4.75, z*.4))
      add(V(-1.7, 3, z), V(-1.75, 2.2, z*1.2), V(-.3, 1.95, z*1.4), V(.9, 2.1, z), V(1.35, 2.7, z*.8))
      add(V(-1.6, 2.4, z), V(-1.95, 1.3, z), V(-1.65, 0, z)); add(V(.85, 2.2, z), V(.95, 1.1, z), V(z > 0 ? 1.5 : .9, z > 0 ? .55 : 0, z))
      add(V(2.05, 4.9, z*.5), V(1.75, 5.7, z*1.6), V(2.05, 6.4, z*2.3)); add(V(1.75, 5.7, z*1.6), V(1.25, 6.15, z*2.2)); add(V(1.85, 5.35, z*1.1), V(2.4, 5.7, z*1.8))
    }
    add(V(2.05, 4.9, 0), V(2.85, 4.5, 0), V(2.75, 4.2, 0), V(2, 4.1, 0)); add(V(-1.7, 3, 0), V(-2.1, 3.3, 0))
    for (let [a, b] of L){
      g.tube(a, b, .045, .045, C('#d9d2c2'), 0, 5)
      let n = Math.max(1, Math.round(a.distanceTo(b)/.3)); for (let i = 0; i < n; i++) B.push({p: a.clone().lerp(b, (i + .5)/n), c: WARM, s: .42, pat: 0})
    }
    B.push({p: V(2.9, 4.42, 0), c: '#ff2a20', s: 1.2, pat: 3, power: .6})
  },
  canes(g, B){
    for (let [x, s, dir] of [[-1.1, 1, 1], [0, 1.25, -1], [1.2, .9, 1]]){
      let P = t => t < .7 ? V(x, t/.7*3*s, 0) : V(x + dir*(.55 - Math.cos((t - .7)/.3*3.3)*.55)*s, 3*s + Math.sin((t - .7)/.3*3.3)*.6*s, 0), n = 22
      for (let i = 0; i < n; i++) g.tube(P(i/n), P((i + 1)/n), .17*s, .17*s, i % 4 < 2 ? C('#ff3a35') : C('#fff3e2'), K.glow, 8)
      B.push({p: V(x, 1, .3), c: '#ff6a58', s: .01, pat: 0, power: 2}, {p: V(x, 3*s, .3), c: '#ff8a72', s: .01, pat: 0, power: 2})
    }
  },
  gifts(g, B){
    for (let [x, z, w, h, a, r] of [[-1.1, 0, 1.9, 1.5, '#b3202b', '#ffe2a0'], [1, .1, 1.6, 2.1, '#1e6b4c', '#f3f1ea'], [.1, 1.3, 1.3, 1, '#2d5fa8', '#ffe2a0']]){
      g.box(x - w/2, 0, z - w/2, x + w/2, h, z + w/2, C(a)); let q = w/2 + .03
      g.box(x - .13, 0, z - q, x + .13, h + .03, z + q, C(r)); g.box(x - q, 0, z - .13, x + q, h + .03, z + .13, C(r))
      for (let s of [-1, 1]) g.ball(V(x + s*.27, h + .2, z), V(.28, .17, .13), C(r), 0, 10)
      let c = ['#ff5a48', '#58e08a', '#79a8ff'][w > 1.7 ? 0 : w > 1.4 ? 1 : 2]
      for (let e of [[-1, 1], [1, 1]]) for (let i = 0; i <= 4; i++) B.push({p: V(x + e[0]*w/2, h*i/4, z + w/2 + .05), c, s: .42, pat: 0})
      for (let i = 1; i < 5; i++) B.push({p: V(x - w/2 + w*i/5, h, z + w/2 + .05), c, s: .42, pat: 0})
    }
  },
  tree(g, B){
    g.tube(V(0, 0, 0), V(0, 7.6, 0), .08, .05, C('#8b8f96'), 0, 6)
    for (let k = 0; k < 12; k++){ let a = k/12*6.283, r = 2.1; for (let i = 0; i < 12; i++){ let f = i/12; B.push({p: V(Math.sin(a)*r*(1 - f), .3 + f*7.2, Math.cos(a)*r*(1 - f)), c: MULTI[(k + i) % 5], s: .55, pat: 2, i: i + k}) } }
    star(g, 7.9, .6); B.push({p: V(0, 7.9, .2), c: '#ffd98a', s: 2, pat: 0, power: 2})
  }
}

export const KINDS = [
  {name: 'wreath', on: ['door', 'win', 'peak']}, {name: 'candle', on: ['win']}, {name: 'wtree', on: ['win']},
  {name: 'bow', on: ['post', 'door']}, {name: 'star', on: ['top', 'peak']},
  {name: 'snowman'}, {name: 'deer'}, {name: 'canes'}, {name: 'gifts'}, {name: 'tree'}
]
const cache = {}
export function itemGeo(k){
  if (cache[k]) return cache[k]
  let g = new Geo(0), bulbs = []
  make[KINDS[k].name](g, bulbs)
  return cache[k] = {geo: g.done(), bulbs}
}
