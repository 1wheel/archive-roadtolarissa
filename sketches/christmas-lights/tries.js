// flip between the tries, top left; ones that aren't up yet are greyed out
const all = ['fling', 'swing', 'zip', 'yank', 'taxi', 'rogue', 'cozy', 'ladder', 'roof', 'elves', 'pegs', 'snowmen', 'look'], here = location.pathname.split('/').pop().replace('.html', '')
const d = document.createElement('select'); d.id = 'tries'; d.setAttribute('aria-label', 'switch game')
d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9;width:92px;height:36px;padding:0 8px;border:0;border-radius:0;background:#000;color:#fff;font:16px system-ui'
d.innerHTML = all.map(k => `<option${k == here ? ' selected' : ''}>${k}</option>`).join('')
for (let e of ['pointerdown', 'mousedown', 'touchstart', 'keydown']) d.addEventListener(e, e => e.stopPropagation())
d.onchange = () => { d.blur(); location.href = d.value + '.html' }
document.body.append(d)
all.forEach((k, i) => { if (k != here) fetch(k + '.html', {method: 'HEAD'}).then(r => { d.options[i].disabled = !r.ok }).catch(() => {}) })
