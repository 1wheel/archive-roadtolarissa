// The kinds of snowmen: shape, what hurts them, and what they do besides walk and swing. snowmen.js calls these; x is what it lends
// neck: under 1 for a thin one, whose head would come off at the first splash. weak: how much of each kind of damage gets through (1 if missing). .5 or less looks and sounds strong, 1.5 or more weak
const F = [0, 4.24, .56, .64]
export const KINDS = {
  walk: {v: 4.4, weak: {}},
  // broad as a door and iced over: nothing much gets in until the ice is cracked. Slow, and he lifts both arms a full second before they come down
  iced: {v: 3.4, s: 1.42, armor: 2.6, wind: 1.05, cost: 22, reach: 1.5, weak: {heat: .4, burst: 2, flash: .8, web: .6, cut: .5, shock: 1}, body: [[-.62, .85, -.05, .98], [.62, .85, -.05, .98], [0, 2.3, -.1, 1.3], [0, 3.3, -.12, .74], [-1.05, 2.95, -.2, .76], [1.05, 2.95, -.2, .76], F], say: 'Lights glance off the big one. Crack his ice'},
  // thin and far too tall, long arms to the ground. Moves only while unseen; slips out of strings, but one cut takes him down
  stare: {v: 9.5, s: 1.62, neck: .33, wind: .5, weak: {cut: 3, flash: .8, web: .3, burst: .5, shock: .5}, body: [[0, .55, -.1, .68], [.06, 1.45, -.04, .55], [-.05, 2.35, .02, .52], [0, 3.15, -.05, .6], F], say: 'The tall one moves when you look away.\nA thrown string cuts him down'},
  // hangs back and throws
  throw: {v: 2.8, weak: {web: 2, flash: .7, burst: .7}, say: 'That one throws. Net him'},
  // rolls straight at you; a string across the way splits him in two
  roll: {v: 13, weak: {heat: .5, flash: .6, shock: 2.2}, say: 'He rolls. Shock him, or a string in the way splits him'},
  // a sagging heap of wet slush: bulbs near him go out and hardly hurt him. Frozen, he is brittle
  slush: {v: 4, s: 1.2, sog: .62, weak: {heat: .35, flash: 2, burst: .7, cut: .6}, body: [[0, .5, 0, 1.5], [.35, 1.35, .05, 1.1], [-.15, 2.35, .1, .92], [0, 3.35, .2, .66], F], say: 'Slush drowns your bulbs. Freeze him, then anything breaks him'},
  // keeps away and screams: everyone in earshot comes faster until he is gone. Alone, or after 40 s, he comes too. Falls to almost anything that reaches him
  caller: {v: 5, s: 1.4, neck: .6, weak: {heat: 4, flash: .7, web: .5, burst: .5, shock: .5}, body: [[0, .8, -.1, .95], [0, 1.95, -.1, .62], [0, 3, -.05, .78], F], say: 'His scream drives the others.\nShoot his mouth to shut him up'},
  giant: {v: 3, s: 2.25, weak: {}}
}
export const CODES = {w: 'walk', s: 'stare', t: 'throw', r: 'roll', g: 'giant', o: 'stand', i: 'iced', u: 'slush', c: 'caller'}
export const mul = (b, k) => (b.weak?.[k] ?? 1)*(b.guard ? b.guard(k) : 1)      // guard: what it holds up in front of it just now

export function foes(x){
  const {me, burst, V, rnd, THREE, heat, hc, ground, alive, inView, RGB} = x
  const inside = (b, p) => { let best = null, m = 1e9; for (let c of KINDS[b.kind].body){ let d = Math.hypot(p.x - c[0], p.y - c[1], p.z - c[2]) - c[3]; if (d < m) m = d, best = c } let c = V(best[0], best[1], best[2]); return c.add(p.clone().sub(c).setLength(best[3]*.5)) }
  return {
    // arms, spikes, horns. add puts one thing on him, in his own feet
    dress(b, add){
      let on = (k, X, y, z, rx, ry, rz, s, f) => { let i = add(k, X + (f ? b.hx : 0), y, z, rx, ry, rz, s); i.in.copy(inside(b, i.lp)); if (f) i.f = true; return i }, arms = (X, y, z, down, s) => b.arm = [-1, 1].map(e => on('stick', e*X, y, z, down, e*.75, 0, s))
      if (b.kind == 'iced'){ arms(1.5, 2.9, .2, .1, 1.7); for (let i = 0; i < 9; i++){ let e = i % 2 ? 1 : -1, u = i/8; on('shard', e*(.35 + 1.05*u), 3.75 - .35*u - rnd()*.15, -.35 - rnd()*.3, -.5 - rnd()*.4, 0, -e*(.15 + u*.7), .8 + rnd()*.7) } for (let i = 0; i < 4; i++) on('shard', (i - 1.5)*.22, 4.78, .4, -.35, 0, -(i - 1.5)*.25, .5 + rnd()*.3, true) }
      else if (b.kind == 'stare'){ arms(.5, 3.2, .15, 1.0, 1.95); for (let i = 0; i < 3; i++) on('shard', (i - 1)*.2, 4.8, .5, -.2, 0, -(i - 1)*.3, .45 + rnd()*.4, true) }
      else if (b.kind == 'slush'){ arms(.75, 2.4, .25, .75, 1.05) }
      else if (b.kind == 'caller'){ arms(.65, 3.1, .1, -.7, 1); for (let e of [-1, 1]) for (let i = 0; i < 3; i++) on('stick', e*(.2 + i*.12), 4.7 - i*.06, .45, -1.25 + i*.12, e*(.5 + i*.55), 0, 1.15 - i*.22, true) }
      if (b.kind == 'slush') b.sog = KINDS.slush.sog, b.wet = 1
    },
    // every step, before he moves. Returns how fast he goes compared with usual
    pre(b, dt, D){
      let S = x.S, T = x.T; if (b.frozen > 0) b.stun = Math.max(b.stun, b.frozen); if (b.netted > 0) b.wrap = Math.max(b.wrap, .1); b.haste = Math.max(0, (b.haste || 0) - dt); if (b.lurk || b.still || S.mode != 'play') return 1
      let K = KINDS[b.kind]; S.known ||= {}; if (K.say && !S.known[b.kind] && D < 55 && x.quietNow() && inView(b)){ S.known[b.kind] = 1; x.say(K.say, 4.5) }
      if (b.kind == 'slush'){
        b.wet = Math.max(b.wet || 0, 1); if (!b.stun && T > (b.damp || 0)){ b.damp = T + .25; let n = 0, R = 6.5; S.bulbs = S.bulbs.filter(q => { let k = n < 6 && Math.hypot(q.p.x - b.pos.x, q.p.z - b.pos.z) < R && q.p.y < b.pos.y + 7; if (k) x.warm(q.p, -q.k), n++, burst(q.p, 2, 1.5, .05); return !k }); if (n) x.snd.douse(b) }
        if (b.trail == null || Math.hypot(b.pos.x - b.trail[0], b.pos.z - b.trail[1]) > 4.5){ b.trail = [b.pos.x, b.pos.z]; if (!b.stun){ S.pud.push({p: b.pos.clone(), r: .3, R: .95, t: rnd()*6, b: T - 25}); if (S.pud.length > 70) S.pud.shift() } }
      }
      if (b.kind == 'caller'){
        b.nerve = (b.nerve || 0) + dt
        if (b.stun || b.wrap) b.howl = 0, b.cd = Math.max(b.cd, 1.5); else if (b.howl > 0){ b.howl -= dt; b.act = .3; if (!b.rang && b.howl < .9){ b.rang = true; x.snd.scream(b); for (let m of S.men) if (m != b && alive(m) && Math.hypot(m.pos.x - b.pos.x, m.pos.z - b.pos.z) < 55) m.haste = 5.5, m.lurk = false } }
        else if ((b.cd -= dt) < 0 && D < 70 && S.men.some(m => m != b && alive(m))){ b.howl = 1.7; b.rang = false; b.cd = 6.5; x.snd.warn(b) }
      }
      return b.haste ? 1.75 : 1
    },
    // where the ones with their own idea of distance want to be: 1 closer, -1 away, 0 stay; undefined: straight at you
    go(b, D){ if (b.kind == 'caller') return b.howl > 0 ? 0 : b.nerve > 40 || !x.S.men.some(m => alive(m) && m.kind != 'caller' && !m.lurk && !m.still) ? undefined : D > 42 ? 1 : D < 26 ? -.9 : 0 },
    // a rolling one meets a string: cut through the middle
    halve(b){ let c = b.cell, d = b.d; for (let i = 0; i < d.length; i++) if (Math.abs(b.ox + (i % b.nx)*c) < c*1.1) d[i] = -c; b.dirty = true; b.next = 0; b.src = 6; x.snd.crack(b); burst(b.pos, 34, 7, .13); x.kill(b) },
    // did it suit him? seen and heard, so nobody needs a table
    feel(b, k, p){ let m = b.iced ? .3 : mul(b, k); if (m <= .5) x.snd.glance(b); else if (m >= 1.5){ burst(p, 9, 6, .12); if (x.T > (b.ow || 0)) b.ow = x.T + .35, x.snd.ow(b) } return m },
    glow(LB){ let S = x.S; for (let b of S.men) if (alive(b)){ if (b.howl > 0){ let p = V(b.hx || 0, 3.95, 1.15).applyMatrix4(b.m), k = b.rang ? 1.6 : 1 - b.howl/1.7; LB.push([p.x, p.y, p.z, [1.2*k, .12*k, .05*k], .16*k + .05]); if (b.rang) for (let i = 0; i < 16; i++){ let a = i/16*Math.PI*2, r = (.9 - b.howl)*24 + 1; if (r > 1) LB.push([b.pos.x + Math.cos(a)*r, ground(b.pos.x + Math.cos(a)*r, b.pos.z + Math.sin(a)*r) + .4, b.pos.z + Math.sin(a)*r, [.7*b.howl, .08, .04], .06]) } } if (b.haste > 0 && !b.ball) for (let e of [-.22, .22]){ let p = V(e + (b.hx || 0), 4.36, 1.2).applyMatrix4(b.m); LB.push([p.x, p.y, p.z, [1, .1, .04], .035*b.s]) } } }
  }
}
