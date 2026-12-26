// A run's seed, the best score on this device, and dares: a link with only a seed, a score and how hard each wave was.
// luck(seed, wave, i) is the same number for everyone with that seed, whatever happened before, so a retry can't put two players out of step.
export function luck(seed, w, i){ let a = (seed ^ Math.imul(w + 11, 0x9E3779B1) ^ Math.imul(i + 1, 0x85EBCA6B)) >>> 0; a = Math.imul(a ^ a >>> 15, 0x2C1B3C6D); a = Math.imul(a ^ a >>> 12, 0x297A2D39); return ((a ^ a >>> 15) >>> 0)/4294967296 }
export function shuffle(L, seed, w){      // within fours, so a wave still builds the way it was laid out
  L = L.slice(); for (let a = 0; a < L.length; a += 4) for (let i = Math.min(a + 3, L.length - 1); i > a; i--){ let j = a + Math.floor(luck(seed, w, 50 + i)*(i - a + 1)); [L[i], L[j]] = [L[j], L[i]] } return L
}
const m = /^([0-9a-z]{1,7})\.([0-9a-z]{1,5})(?:\.([0-9a-z]{16}))?$/.exec(new URLSearchParams(location.search).get('dare') || ''), seed0 = m ? parseInt(m[1], 36) : 0
export const dare = m && seed0 <= 0xffffffff && parseInt(m[2], 36) > 0 ? {seed: seed0 >>> 0, score: parseInt(m[2], 36)} : null      // m[3]: two letters a wave, how hard it was; links from before it play at one middle setting
export const level = w => { if (!dare || w > 7) return null; let v = m[3] ? parseInt(m[3].slice(w*2, w*2 + 2), 36) : 3; return {skill: Math.min(10, v % 16 - 3), tries: (v >> 4) % 4, up: Math.min(13, v >> 6)} }
const pack = H => Array.from({length: 8}, (_, w) => { let {skill: s, tries: t, up: u} = H[w] || {skill: 0, tries: 0, up: 0}; return (s + 3 + t*16 + u*64).toString(36).padStart(2, '0') }).join('')
export const newSeed = () => dare ? dare.seed : Math.floor(Math.random()*0xffffffff)
const KEY = 'christmas-snowmen-score'
export const best = () => { try { return +localStorage[KEY] || 0 } catch (e){ return 0 } }
export const opening = t => (dare ? `Beat ${dare.score.toLocaleString()}` : best() ? `Best ${best().toLocaleString()}` : '') + (dare || best() ? '\n' : '') + t

const css = document.createElement('style'); css.textContent = `#dare{position:absolute;left:50%;top:calc(300px + env(safe-area-inset-top));width:220px;height:48px;margin-left:-110px;font-size:17px;visibility:hidden}#dare.on{visibility:visible}#dare:hover{background:#fff;color:#000}`; document.head.append(css)
const b = document.createElement('button'); b.id = 'dare'; b.type = 'button'; document.body.append(b)
const touch = matchMedia('(hover: none) and (pointer: coarse)').matches, label = () => (touch ? '' : '<kbd>T</kbd>') + (dare ? 'dare back' : 'dare someone')
let link = '', on = false
export function hide(){ if (on) on = false, b.classList.remove('on') }
export function result(score, seed, quiet, hard){      // first line of the end screen; saves the best and brings up the button
  let was = best(); if (!quiet){ try { if (score > was) localStorage[KEY] = score } catch (e){} link = `${location.origin}${location.pathname}?dare=${seed.toString(36)}.${score.toString(36)}.${pack(hard)}`; b.innerHTML = label(); on = score > 0; b.classList.toggle('on', on); if (on) document.exitPointerLock?.() }
  let own = score > was ? 'new best' : `best ${was.toLocaleString()}`, d = dare && score - dare.score
  return dare ? `${d > 0 ? `You win by ${d.toLocaleString()}` : d ? `${(-d).toLocaleString()} short` : 'A tie'}. ${score.toLocaleString()}, ${own}` : `Score ${score.toLocaleString()}, ${own}`
}
async function send(){
  if (!on) return; let text = `Beat my ${parseInt(link.split('dare=')[1].split('.')[1], 36).toLocaleString()} at Snowmen`, ok = false
  if (touch && navigator.share) try { await navigator.share({text, url: link}); return } catch (e){ if (e.name == 'AbortError') return }
  try { await navigator.clipboard.writeText(link); ok = true } catch (e){ let i = document.createElement('input'); i.value = link; i.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; document.body.append(i); i.select(); try { ok = document.execCommand('copy') } catch (e){} i.remove() }
  b.textContent = ok ? 'link copied' : 'could not copy'; setTimeout(() => b.innerHTML = label(), 1800)
}
b.onclick = e => { e.stopPropagation(); b.blur(); send() }
addEventListener('keydown', e => { if (on && e.code == 'KeyT' && !e.metaKey && !e.ctrlKey && !e.repeat) send() })
