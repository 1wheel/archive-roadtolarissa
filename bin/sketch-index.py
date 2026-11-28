#!/usr/bin/env python3
"""Rebuild and deploy the sketch index at https://private.roadtolarissa.com/sketches/.

Lists the union of sketches/<name>/ here and /usr/share/nginx/html/sketches/<name>/ on the
server (a sketch that is only local is left out: the link would 404), plus the private
sections in ~/private-site/ on the server. Dates: first git commit of the dir here, else the
earliest file mtime (dotdirs skipped), else the server's. Newest first, #1 is the oldest.

  python3 bin/sketch-index.py            build and rsync
  python3 bin/sketch-index.py --dry-run  build only, print the path

Also writes list.json beside index.html: the same rows, which the landing page
https://private.roadtolarissa.com/ (rtl-auth server.js) shows as cards for accounts that may open
sketches/. Each public sketch gets a thumbnail there, sketches/thumbs/<name>.webp: the first
1200x900 screen of the live page, shrunk to 600x450. Only missing thumbs, and thumbs older than
the newest file the server got for that sketch, are shot again (headless Chromium, then cwebp).
A private section's row uses that section's own thumb.png, which rtl-auth looks up itself, so
nothing of a private section is copied into sketches/.
"""
import glob, html, json, os, re, subprocess, sys, tempfile, datetime as dt

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = 'demo@roadtolarissa.com'
PUB_DIR = '/usr/share/nginx/html/sketches'
PRIV_DIR = '/home/demo/private-site'
SELF = 'sketches'  # this page's own section, not listed
THUMBS = 'thumbs'  # ~/private-site/sketches/thumbs/<name>.webp
PLAYWRIGHT = os.path.expanduser('~/Desktop/podcast-tour-data/layout/node_modules')
# that playwright wants a build that isn't downloaded, so use the newest headless shell there is
CHROME = (sorted(glob.glob(os.path.expanduser('~/Library/Caches/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell'))) or [''])[-1]
# companion dirs folded into another sketch's row as a small extra link: child -> (parent, label)
GROUPS = {'nyc-school-enrollment-article': ('nyc-school-enrollment', 'article')}

def sh(cmd, **kw):
  return subprocess.run(cmd, capture_output=True, text=True, check=True, **kw).stdout

def title_of(src):
  for pat in (r'<title[^>]*>(.*?)</title>', r'<h1[^>]*>(.*?)</h1>'):
    m = re.search(pat, src or '', re.S | re.I)
    if m:
      t = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip()
      if t: return re.sub(r'\s+', ' ', t)
  return ''

# one ssh call: per dir, its earliest file mtime, its newest ctime (when the server last got a
# file there) and its index.html; then the ctime of each thumbnail made so far
REMOTE = r'''
for base in %s %s; do
  for d in "$base"/*/; do
    [ -d "$d" ] || continue
    n=$(basename "$d")
    t=$(find "$d" -type f -not -path '*/.*' -printf '%%T@\n' | sort -n | head -1)
    [ -n "$t" ] || t=$(stat -c %%Y "$d")
    c=$(find "$d" -type f -not -path '*/.*' -printf '%%C@\n' | sort -n | tail -1)
    printf '\x1e%%s\x1f%%s\x1f%%s\x1f%%s\x1f' "$base" "$n" "$t" "${c:-0}"
    head -c 20000 "$d/index.html" 2>/dev/null
  done
done
for f in %s/%s/%s/*.webp; do
  [ -f "$f" ] || continue
  printf '\x1eTHUMB\x1f%%s\x1f0\x1f%%s\x1f' "$(basename "$f" .webp)" "$(stat -c %%Z "$f")"
done
''' % (PUB_DIR, PRIV_DIR, PRIV_DIR, SELF, THUMBS)

def remote_dirs():
  out = {}
  for rec in sh(['ssh', HOST, 'bash -s'], input=REMOTE).split('\x1e')[1:]:
    base, name, t, c, src = rec.split('\x1f', 4)
    out[(base, name)] = (float(t), float(c), src)
  return out

# headless Chromium: argv is url, png path, url, png path...; a page that fails is skipped
SHOOT = '''
const {chromium} = require('playwright')
const args = process.argv.slice(1)
;(async () => {
  const b = await chromium.launch({executablePath: process.env.CHROME || undefined})
  for (let i = 0; i < args.length; i += 2){
    const p = await b.newPage({viewport: {width: 1200, height: 900}})
    try {
      await p.goto(args[i], {waitUntil: 'load', timeout: 60000})
      await p.waitForLoadState('networkidle', {timeout: 15000}).catch(() => {})
      await p.waitForTimeout(1500)
      await p.screenshot({path: args[i + 1]})
    } catch (e){ console.error('thumb failed', args[i], e.message) }
    await p.close()
  }
  await b.close()
})()
'''

def shoot(jobs, out_dir):
  """jobs: [(name, url)]. Writes out_dir/thumbs/<name>.webp, 600x450; returns the names made."""
  if not jobs: return []
  tdir = os.path.join(out_dir, THUMBS)
  os.makedirs(tdir, exist_ok=True)
  args = sum([[url, os.path.join(tdir, name + '.png')] for name, url in jobs], [])
  subprocess.run(['node', '-e', SHOOT] + args, check=True, env=dict(os.environ, NODE_PATH=PLAYWRIGHT, CHROME=CHROME))
  made = []
  for name, url in jobs:
    png = os.path.join(tdir, name + '.png')
    if not os.path.exists(png): continue
    sh(['cwebp', '-quiet', '-q', '80', '-resize', '600', '450', png, '-o', os.path.join(tdir, name + '.webp')])
    os.remove(png)
    made.append(name)
  return made

def git_first(path):
  out = sh(['git', 'log', '--diff-filter=A', '--format=%at', '--', path], cwd=REPO).split()
  return float(out[-1]) if out else None

def local_mtime(path):
  ts = []
  for root, dirs, files in os.walk(path):
    dirs[:] = [d for d in dirs if not d.startswith('.') and d != 'node_modules']
    ts += [os.path.getmtime(os.path.join(root, f)) for f in files if not f.startswith('.')]
  return min(ts) if ts else None

def build(out_dir):
  remote = remote_dirs()
  thumbs = {name: c for (base, name), (t, c, src) in remote.items() if base == 'THUMB'}
  items = []
  for (base, name), (rt, rc, rsrc) in remote.items():
    if base == PUB_DIR:
      local = os.path.join(REPO, 'sketches', name)
      src, t = rsrc, None
      if os.path.isdir(local):
        t = git_first('sketches/' + name) or local_mtime(local)
        try: src = open(os.path.join(local, 'index.html')).read() or rsrc
        except OSError: pass
      items.append(dict(name=name, title=title_of(src) or name, t=t or rt, changed=rc,
                        url='https://roadtolarissa.com/sketches/%s/' % name, private=False))
    elif base == PRIV_DIR and name != SELF:
      items.append(dict(name=name, title=title_of(rsrc) or name, t=rt,
                        url='/%s/' % name, private=True))

  byname = {d['name']: d for d in items if not d['private']}
  for child, (parent, label) in GROUPS.items():
    if child in byname and parent in byname:
      c = byname[child]; items.remove(c)
      byname[parent].setdefault('extra', []).append((label, c['url']))
  # public rows' thumbnails: shoot the missing and the stale, keep the rest
  pub = [d for d in items if not d['private']]
  made = shoot([(d['name'], d['url']) for d in pub if thumbs.get(d['name'], 0) < d['changed']], out_dir)
  for d in pub:
    if d['name'] in thumbs or d['name'] in made:
      d['thumb'] = '/%s/%s/%s.webp' % (SELF, THUMBS, d['name'])
  print('thumbs: %d made (%s), %d kept' % (len(made), ' '.join(made) or '-', sum('thumb' in d for d in pub) - len(made)))

  items.sort(key=lambda d: (d['t'], d['name']))
  for i, d in enumerate(items): d['n'] = i + 1
  items.reverse()

  rows = []
  for d in items:
    day = dt.datetime.fromtimestamp(d['t']).strftime('%Y-%m-%d')
    extra = ''.join(' <a class=x href="%s">%s</a>' % (html.escape(u), html.escape(l)) for l, u in d.get('extra', []))
    rows.append('<li><span class=n>%d</span><a href="%s">%s</a>%s%s<span class=d>%s</span></li>' % (
      d['n'], html.escape(d['url']), html.escape(d['title']), extra,
      ' <span class=p>private</span>' if d['private'] else '', day))

  page = '''<!doctype html>
<html lang=en>
<meta charset=utf-8>
<meta name=viewport content="width=device-width,initial-scale=1">
<meta name=robots content="noindex,nofollow">
<title>Sketches</title>
<style>
body{margin:0;padding:16px;background:#fff;color:#000;font:14px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
ol{list-style:none;margin:0 auto;padding:0;max-width:760px}
li{display:flex;gap:10px;align-items:baseline;padding:3px 0;border-bottom:1px solid #eee}
.n{flex:0 0 2.2em;text-align:right;color:#888;font-size:11px}
a{flex:1 1 auto;color:#000;text-decoration:none;min-width:0}
a:hover{text-decoration:underline}
a.x{flex:0 0 auto;font-size:11px;color:#888;text-decoration:underline}
.p{font-size:11px;color:#888;border:1px solid #bbb;padding:0 3px}
.d{flex:0 0 auto;color:#888;font-size:12px}
</style>
<ol>
%s
</ol>
''' % '\n'.join(rows)
  # the same rows for the landing page, https://private.roadtolarissa.com/ (rtl-auth reads it)
  rows = [dict(n=d['n'], title=d['title'], url=d['url'],
               day=dt.datetime.fromtimestamp(d['t']).strftime('%Y-%m-%d'),
               section=d['name'] if d['private'] else None, thumb=d.get('thumb'),
               extra=[dict(label=l, url=u) for l, u in d.get('extra', [])]) for d in items]
  return page, rows, items

def main():
  out_dir = tempfile.mkdtemp(prefix='sketch-index-')
  page, rows, items = build(out_dir)
  path = os.path.join(out_dir, 'index.html')
  open(path, 'w').write(page)
  lpath = os.path.join(out_dir, 'list.json')
  json.dump(rows, open(lpath, 'w'), ensure_ascii=False, indent=0)
  for d in items: print('%3d  %s  %s' % (d['n'], dt.datetime.fromtimestamp(d['t']).date(), d['name']))
  print(len(items), 'listed ->', path)
  if '--dry-run' in sys.argv: return
  for root, dirs, files in os.walk(out_dir):  # macOS rsync 2.6.9 has no --chmod=D,F
    os.chmod(root, 0o755)
    for f in files: os.chmod(os.path.join(root, f), 0o644)
  subprocess.run(['rsync', '-a', out_dir + '/',
                  '%s:%s/%s/' % (HOST, PRIV_DIR, SELF)], check=True)
  print('deployed https://private.roadtolarissa.com/%s/' % SELF)

if __name__ == '__main__':
  main()
