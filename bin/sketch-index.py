#!/usr/bin/env python3
"""Rebuild and deploy the sketch index at https://private.roadtolarissa.com/sketches/.

Lists the union of sketches/<name>/ here and /usr/share/nginx/html/sketches/<name>/ on the
server (a sketch that is only local is left out: the link would 404), plus the private
sections in ~/private-site/ on the server. Dates: first git commit of the dir here, else the
earliest file mtime (dotdirs skipped), else the server's. Newest first, #1 is the oldest.

  python3 bin/sketch-index.py            build and rsync
  python3 bin/sketch-index.py --dry-run  build only, print the path

Also writes list.json beside index.html: the same rows, which the landing page
https://private.roadtolarissa.com/ (rtl-auth server.js) lists for accounts that may open sketches/.
"""
import html, json, os, re, subprocess, sys, tempfile, datetime as dt

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOST = 'demo@roadtolarissa.com'
PUB_DIR = '/usr/share/nginx/html/sketches'
PRIV_DIR = '/home/demo/private-site'
SELF = 'sketches'  # this page's own section, not listed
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

# one ssh call: per dir, its earliest file mtime and its index.html
REMOTE = r'''
for base in %s %s; do
  for d in "$base"/*/; do
    [ -d "$d" ] || continue
    n=$(basename "$d")
    t=$(find "$d" -type f -not -path '*/.*' -printf '%%T@\n' | sort -n | head -1)
    [ -n "$t" ] || t=$(stat -c %%Y "$d")
    printf '\x1e%%s\x1f%%s\x1f%%s\x1f' "$base" "$n" "$t"
    head -c 20000 "$d/index.html" 2>/dev/null
  done
done
''' % (PUB_DIR, PRIV_DIR)

def remote_dirs():
  out = {}
  for rec in sh(['ssh', HOST, 'bash -s'], input=REMOTE).split('\x1e')[1:]:
    base, name, t, src = rec.split('\x1f', 3)
    out[(base, name)] = (float(t), src)
  return out

def git_first(path):
  out = sh(['git', 'log', '--diff-filter=A', '--format=%at', '--', path], cwd=REPO).split()
  return float(out[-1]) if out else None

def local_mtime(path):
  ts = []
  for root, dirs, files in os.walk(path):
    dirs[:] = [d for d in dirs if not d.startswith('.') and d != 'node_modules']
    ts += [os.path.getmtime(os.path.join(root, f)) for f in files if not f.startswith('.')]
  return min(ts) if ts else None

def build():
  remote = remote_dirs()
  items = []
  for (base, name), (rt, rsrc) in remote.items():
    if base == PUB_DIR:
      local = os.path.join(REPO, 'sketches', name)
      src, t = rsrc, None
      if os.path.isdir(local):
        t = git_first('sketches/' + name) or local_mtime(local)
        try: src = open(os.path.join(local, 'index.html')).read() or rsrc
        except OSError: pass
      items.append(dict(name=name, title=title_of(src) or name, t=t or rt,
                        url='https://roadtolarissa.com/sketches/%s/' % name, private=False))
    elif name != SELF:
      items.append(dict(name=name, title=title_of(rsrc) or name, t=rt,
                        url='/%s/' % name, private=True))

  byname = {d['name']: d for d in items if not d['private']}
  for child, (parent, label) in GROUPS.items():
    if child in byname and parent in byname:
      c = byname[child]; items.remove(c)
      byname[parent].setdefault('extra', []).append((label, c['url']))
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
               section=d['name'] if d['private'] else None,
               extra=[dict(label=l, url=u) for l, u in d.get('extra', [])]) for d in items]
  return page, rows, items

def main():
  page, rows, items = build()
  out_dir = tempfile.mkdtemp(prefix='sketch-index-')
  path = os.path.join(out_dir, 'index.html')
  open(path, 'w').write(page)
  lpath = os.path.join(out_dir, 'list.json')
  json.dump(rows, open(lpath, 'w'), ensure_ascii=False, indent=0)
  for d in items: print('%3d  %s  %s' % (d['n'], dt.datetime.fromtimestamp(d['t']).date(), d['name']))
  print(len(items), 'listed ->', path)
  if '--dry-run' in sys.argv: return
  os.chmod(out_dir, 0o755); os.chmod(path, 0o644); os.chmod(lpath, 0o644)  # macOS rsync 2.6.9 has no --chmod=D,F
  subprocess.run(['rsync', '-a', out_dir + '/',
                  '%s:%s/%s/' % (HOST, PRIV_DIR, SELF)], check=True)
  print('deployed https://private.roadtolarissa.com/%s/' % SELF)

if __name__ == '__main__':
  main()
