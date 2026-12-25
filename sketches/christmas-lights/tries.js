// flip between the tries, top left
const all = ['fling', 'swing', 'zip', 'yank', 'knot'], here = location.pathname.split('/').pop().replace('.html', '')
const d = document.createElement('div'); d.id = 'tries'
d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:9;display:flex;font:13px system-ui'
d.innerHTML = all.map(k => `<a href="${k}.html" style="width:46px;height:36px;display:flex;align-items:center;justify-content:center;text-decoration:none;background:${k == here ? '#fff' : '#000'};color:${k == here ? '#000' : '#fff'}">${k}</a>`).join('')
document.body.append(d)
