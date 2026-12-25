// A music box. Each clip of a string plays the next note of a carol (all long out of copyright).
const N = {C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11}
const parse = s => s.trim().split(/\s+/).map(d => { let [, n, sh, o, b] = d.match(/^([A-G])(#?)(\d):([\d.]+)$/); return [12*(+o + 1) + N[n] + (sh ? 1 : 0), +b] })
const SONGS = [
  // Silent Night
  `G4:1.5 A4:.5 G4:1 E4:3 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 B4:3 C5:2 C5:1 G4:3 A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3
   A4:2 A4:1 C5:1.5 B4:.5 A4:1 G4:1.5 A4:.5 G4:1 E4:3 D5:2 D5:1 F5:1.5 D5:.5 B4:1 C5:3 E5:3 C5:1.5 G4:.5 E4:1 G4:1.5 F4:.5 D4:1 C4:6`,
  // Jingle Bells
  `E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 E4:1 D4:1 D4:1 E4:1 D4:2 G4:2
   E4:1 E4:1 E4:2 E4:1 E4:1 E4:2 E4:1 G4:1 C4:1.5 D4:.5 E4:4 F4:1 F4:1 F4:1.5 F4:.5 F4:1 E4:1 E4:1 E4:.5 E4:.5 G4:1 G4:1 F4:1 D4:1 C4:4`,
  // O Tannenbaum
  `G4:1 C5:.75 C5:.25 C5:1.5 D5:.5 E5:.75 E5:.25 E5:1.5 E5:.5 D5:.5 E5:.5 F5:1 B4:1 D5:1 C5:1 G4:1 C5:.75 C5:.25 C5:1.5 D5:.5 E5:.75 E5:.25 E5:1.5 E5:.5 D5:.5 E5:.5 F5:1 B4:1 D5:1 C5:1.5
   G5:.5 G5:.5 E5:.5 A5:1.5 G5:.5 G5:.5 F5:.5 F5:1.5 F5:.5 F5:.5 D5:.5 G5:1.5 F5:.5 F5:.5 E5:.5 E5:1 G4:1 C5:.75 C5:.25 C5:1.5 D5:.5 E5:.75 E5:.25 E5:1.5 E5:.5 D5:.5 E5:.5 F5:1 B4:1 D5:1 C5:3`,
  // Deck the Halls
  `G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 D5:.5 E5:.5 F5:.5 D5:.5 E5:1.5 D5:.5 C5:1 B4:1 C5:2
   D5:1.5 E5:.5 F5:1 D5:1 E5:1.5 F5:.5 G5:1 D5:1 E5:.5 F#5:.5 G5:1 A5:.5 B5:.5 C6:1 B5:1 A5:1 G5:2 G5:1.5 F5:.5 E5:1 D5:1 C5:1 D5:1 E5:1 C5:1 A5:.5 A5:.5 A5:.5 A5:.5 G5:1.5 F5:.5 E5:1 D5:1 C5:3`,
  // We Wish You a Merry Christmas
  `G4:1 C5:1 C5:.5 D5:.5 C5:.5 B4:.5 A4:1 A4:1 A4:1 D5:1 D5:.5 E5:.5 D5:.5 C5:.5 B4:1 G4:1 G4:1 E5:1 E5:.5 F5:.5 E5:.5 D5:.5 C5:1 A4:1 G4:.5 G4:.5 A4:1 D5:1 B4:1 C5:3`
].map(parse)

let ctx, out, wind, song = 0, at = 0, timer
export const sound = {
  muted: false,
  start(){
    if (ctx){ if (ctx.state != 'running') ctx.resume(); return }
    let A = window.AudioContext || window.webkitAudioContext
    if (!A) return
    ctx = new A()
    out = ctx.createGain(); out.gain.value = this.muted ? 0 : .5
    let echo = ctx.createDelay(1), fb = ctx.createGain(), wet = ctx.createGain(), lp = ctx.createBiquadFilter()
    echo.delayTime.value = .23; fb.gain.value = .38; wet.gain.value = .3; lp.frequency.value = 2400
    out.connect(ctx.destination)
    this.bus = ctx.createGain(); this.bus.connect(out); this.bus.connect(echo); echo.connect(lp); lp.connect(fb); fb.connect(echo); lp.connect(wet); wet.connect(out)
    let buf = ctx.createBuffer(1, ctx.sampleRate*4, ctx.sampleRate), d = buf.getChannelData(0), q = 0
    for (let i = 0; i < d.length; i++){ q = q*.985 + (Math.random()*2 - 1)*.015; d[i] = q*6*Math.min(1, i/9000, (d.length - i)/9000) }
    let s = ctx.createBufferSource(); s.buffer = buf; s.loop = true
    wind = ctx.createGain(); wind.gain.value = .07
    let lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = .07; lg.gain.value = .035; lfo.connect(lg); lg.connect(wind.gain); lfo.start()
    s.connect(wind); wind.connect(out); s.start()
  },
  mute(v){ this.muted = v; if (ctx) out.gain.setTargetAtTime(v ? 0 : .5, ctx.currentTime, .05) },
  note(m, vol = .3, dur = 1.6, t = 0){
    if (!ctx || this.muted) return
    let f = 440*Math.pow(2, (m - 69)/12), t0 = ctx.currentTime + t
    for (let [k, v, d] of [[1, 1, 1], [2, .22, .6], [5.4, .1, .12]]){
      let o = ctx.createOscillator(), g = ctx.createGain()
      o.frequency.value = f*k; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol*v, t0 + .004); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur*d)
      o.connect(g); g.connect(this.bus); o.start(t0); o.stop(t0 + dur*d + .05)
    }
  },
  clip(vol = .26){ let s = SONGS[song], [m] = s[at++]; if (at >= s.length) at = 0, song = (song + 1) % SONGS.length; this.note(m + 12, vol) },
  unclip(){ this.note(67, .1, .25) },
  pop(){ this.note(72, .2, .5); this.note(79, .2, .8, .09) },
  drop(){ this.note(64, .16, .4); this.note(57, .16, .5, .08) },
  wake(){ [72, 76, 79, 84].forEach((m, i) => this.note(m, .1, 2, i*.13)) },
  play(){
    this.stop(); let k = 0, s = SONGS[song], step = () => {
      if (k >= s.length){ k = 0; song = (song + 1) % SONGS.length; s = SONGS[song]; timer = setTimeout(step, 1800); return }
      let [m, b] = s[k++], beat = song == 0 ? 620 : 470
      this.note(m + 12, .2, 2.4)
      timer = setTimeout(step, b*beat)
    }
    at = 0; timer = setTimeout(step, 500)
  },
  stop(){ clearTimeout(timer) }
}
