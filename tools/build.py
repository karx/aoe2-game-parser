"""Build the library index and the browser parser bundle; optionally assemble or serve the site.

  python tools/build.py                     # data/index.js (all games on this machine) + data/parser.zip
  python tools/build.py --serve             # same, then serve http://127.0.0.1:8000 (needed for in-browser upload)
  python tools/build.py --out _site         # the public site: published games only (used by GitHub Actions)

The index needs only the standard library. The parser bundle needs vendor-aoc-mgz and its dependencies,
so run with the venv python (tools/bootstrap.py sets both up).
"""
import argparse, functools, http.server, importlib.util, os, shutil, sys, urllib.parse, zipfile
from xml.sax.saxutils import escape

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import library as L
import seo
import season

ROOT = L.ROOT
PAGES = ('index.html', 'about.html', 'match.html', 'map.html', 'flows.html', 'habits.html', 'robots.txt', '.nojekyll')
MARKER = '.hawkeye-site'
DATASET = 'data/datasets/100.json'


def package_dir(name):
    spec = importlib.util.find_spec(name)
    return os.path.dirname(spec.origin) if spec and spec.origin else None


def parser_bundle(dest):
    """Zip what extract.py needs to run under Pyodide. Returns None, or the reason it could not."""
    vendor = os.path.join(ROOT, 'vendor-aoc-mgz')
    if not os.path.isdir(os.path.join(vendor, 'mgz')):
        return 'vendor-aoc-mgz is missing'
    construct, aocref = package_dir('construct'), package_dir('aocref')   # mgz always comes from vendor, never pip
    if not construct or not aocref:
        return 'construct / aocref are not installed for this python'
    out = os.path.join(dest, 'data', 'parser.zip')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        for pkg in (os.path.join(vendor, 'mgz'), construct):
            base = os.path.dirname(pkg)
            for d, _, files in os.walk(pkg):
                for f in sorted(files):
                    if f.endswith('.py'):
                        p = os.path.join(d, f)
                        z.write(p, os.path.relpath(p, base).replace(os.sep, '/'))
        z.write(os.path.join(aocref, '__init__.py'), 'aocref/__init__.py')
        z.write(os.path.join(aocref, *DATASET.split('/')), 'aocref/' + DATASET)
        for n in ('extract.py', 'specs.py', 'refextra.py', 'library.py', 'ingest.py', 'web.py'):
            z.write(os.path.join(HERE, n), n)
        z.write(os.path.join(vendor, 'LICENSE'), 'licenses/aoc-mgz-LICENSE')
        z.write(os.path.join(HERE, 'ref', 'LICENSE-aoe2techtree'), 'licenses/aoe2techtree-LICENSE')   # refextra.py names
        site = os.path.dirname(construct)                # construct's licence lives in its dist-info
        for d in os.listdir(site):
            lic = os.path.join(site, d, 'licenses', 'LICENSE')
            if d.startswith('construct-') and os.path.isfile(lic):
                z.write(lic, 'licenses/construct-LICENSE')
    return None


def assemble(out):
    """Public site: pages, assets and published games. Never data/local, replays or tools."""
    out = os.path.abspath(out)
    if os.path.isdir(out) and os.listdir(out):
        if not os.path.exists(os.path.join(out, MARKER)):
            sys.exit(f'refusing to overwrite {out}: not empty and not a previous build')
        shutil.rmtree(out)
    os.makedirs(out, exist_ok=True)
    open(os.path.join(out, MARKER), 'w').close()
    for f in PAGES:
        shutil.copy2(os.path.join(ROOT, f), out)
    for d in ('assets', 'docs', 'players'):
        if os.path.isdir(os.path.join(ROOT, d)):
            shutil.copytree(os.path.join(ROOT, d), os.path.join(out, d), ignore=shutil.ignore_patterns('season.json', 'voices.json'))
    es = L.write_index(out, include_local=False)
    for e in es:
        src, dst = os.path.join(ROOT, e['path']), os.path.join(out, e['path'])
        L.write(dst, L.load(src), chat=False)            # chat never rides inside a game file
        if os.path.exists(L.chat_path(src)):             # a game's chat ships only if it was published with --chat
            shutil.copy2(L.chat_path(src), L.chat_path(dst))
    sitemap(out, es)
    return out, es


def sitemap(out, es):
    """The library, About, and one address per published game."""
    site = seo.SITE
    urls = [(site, max((e['date'][:10] for e in es), default='')), (site + 'about.html', '')]
    urls += [(f'{site}players/{h}/', y) for h, _, _, y in season.listing()]
    urls += [(f"{site}match.html?m={urllib.parse.quote(e['slug'])}", e['date'][:10]) for e in es]
    body = ''.join(f'  <url><loc>{escape(u)}</loc>' + (f'<lastmod>{d}</lastmod>' if d else '') + '</url>\n' for u, d in urls)
    with open(os.path.join(out, 'sitemap.xml'), 'w', encoding='utf-8') as fh:
        fh.write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '</urlset>\n')


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows' registry can map .js to text/plain, which browsers refuse to run as a module worker.
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml',
                      '.webmanifest': 'application/manifest+json'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', help='assemble the public site into this folder')
    ap.add_argument('--serve', nargs='?', const=8000, type=int, metavar='PORT', help='serve on 127.0.0.1')
    ap.add_argument('--require-parser', action='store_true', help='fail if the upload parser cannot be bundled')
    ap.add_argument('--parser-only', action='store_true', help='only write data/parser.zip (npm packaging)')
    a = ap.parse_args()

    if a.parser_only:
        problem = parser_bundle(ROOT)
        sys.exit(f'parser bundle failed: {problem}' if problem else 0)

    if a.out:
        dest, es = assemble(a.out)
    else:
        dest, es = ROOT, L.write_index()
    print(f'index:  {len(es)} games ({sum(e["group"] == "showcase" for e in es)} showcase)')
    problem = parser_bundle(dest)
    if problem:
        if a.require_parser:
            sys.exit(f'parser bundle failed: {problem}')
        print(f'parser: not bundled, upload is disabled ({problem})')
    else:
        print(f'parser: data/parser.zip {os.path.getsize(os.path.join(dest, "data", "parser.zip")) // 1024} KB')
    if a.out:
        print('site:  ', dest)
    if a.serve:
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', a.serve), functools.partial(Handler, directory=dest))
        print(f'serving http://127.0.0.1:{a.serve}/   (ctrl+c to stop)', flush=True)
        try:
            srv.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
