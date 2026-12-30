"""A personal season report for one player: their 1v1 games, read three ways, as one static page.

  python tools/season.py collect --player kaaro            # games -> players/kaaro/season.json (no opponent names)
  python tools/season.py build   --handle kaaro            # season.json + voices.json -> players/kaaro/index.html
  python tools/season.py index                             # players/index.html: who has a report here
  python tools/season.py check                             # the rules every players/<handle>/index.html must pass

Where the games come from: the library's data folders (data/local, data/matches, data/showcase) under --root,
published copies first, the local one when only it has ratings. Run tools/analyze.py --all first. Result means who resigned. Opponents are never written
to the report: only civilisation, map, length and the queue/age/APM numbers the replay holds.

voices.json (next to season.json) is a list of three or more {persona, headline, dek, sections[], caveats[]}.
A section is {title, body, wide?, chart?}; chart is {type: rate|run|gap|pair|longest, ...}, see CHARTS in
season_template.html: it is drawn from the games, so a figure cannot drift from the data. A voice may carry
mode: "rm" (the default) or "ew" (Empire Wars). Write them yourself or have an analyst (human or model) work from season.json alone. See
skill/aoe2-hawkeye-report/SKILL.md. Standard library only.
"""
import argparse, glob, html, json, os, re, sys, time

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import library as L

ROOT = L.ROOT
PLAYERS = os.path.join(ROOT, 'players')
TEMPLATE = os.path.join(HERE, 'season_template.html')
HANDLE = re.compile(r'^[a-z0-9][a-z0-9_-]{1,31}$')
MAX_PAGE = 200 * 1024                                    # a report is a page, not a data dump


def die(msg):
    sys.exit('season: ' + msg)


def fmt_ages(m, n):
    return {a['age'][0]: round(a['t'] / 60000, 1) for a in m['ages'] if a['p'] == n}


CHARTS = ('rate', 'run', 'gap', 'pair', 'longest')          # what season_template.html can draw
MODES = {3: 'rm', 13: 'ew'}                               # ladder id -> the report's two views


def rating(m, p):
    """The rating this player brought into the game (None: not in the replay, or parsed before ratings were kept)."""
    return next((x['rating'] for x in (m.get('ladder') or {}).get('players', []) if x['n'] == p['n']), None)


def side(m, p):
    ev = [x for x in m['events'] if x['p'] == p['n']]
    q = lambda c: sum(x.get('n', 1) for x in ev if x['k'] == 'DE_QUEUE' and x.get('c') == c)
    return {'civ': p['civ'], 'vil': q('vil'), 'army': q('mil'), 'apm': round(len(ev) / (m['duration'] / 60000), 1),
            'ages': fmt_ages(m, p['n']), 'rating': rating(m, p)}


def collect(a):
    root = os.path.abspath(a.root)
    want = a.player.lower()
    games, history, seen, skipped = [], [], set(), {'team': 0, 'no result': 0, 'old': 0}
    cutoff = time.strftime('%Y-%m-%d', time.localtime(time.time() - a.days * 86400)) if a.days else ''
    for e in L.entries(root=root):
        mine = [p for p in e['players'] if (p['name'] or '').lower() == want or (a.profile and p.get('profile_id') == a.profile)]
        if not mine:
            continue
        old = bool(cutoff and e['date'][:10] < cutoff)
        m = L.load(os.path.join(root, e['path']))
        fresh = L.match_path('local', e['slug'], root)               # a published copy can predate ratings and fixes
        if not m.get('ladder') and os.path.exists(fresh):
            m = L.load(fresh)
        if len(m['players']) != 2:
            skipped['team'] += 1
            continue
        me = next(p for p in m['players'] if (p['name'] or '').lower() == want or (a.profile and p.get('profile_id') == a.profile))
        opp = next(p for p in m['players'] if p is not me)
        if not m.get('resign'):
            skipped['no result'] += 1
            continue
        key = (e['date'], m['duration'], me['civ'], opp['civ'])     # the same game parsed from two copies
        if key in seen:
            continue
        seen.add(key)
        mode = MODES.get((m.get('ladder') or {}).get('id'), 'rm')
        if old:                                                      # before the season: only the rating line uses it
            skipped['old'] += 1
            if rating(m, me):
                history.append({'date': e['date'], 'mode': mode, 'rating': rating(m, me)})
            continue
        games.append({'date': e['date'], 'mode': mode, 'map': m['map']['name'], 'min': round(m['duration'] / 60000, 1),
                      'result': 'loss' if m['resign'][0]['p'] == me['n'] else 'win',
                      'me': side(m, me), 'opp': side(m, opp)})
    if not games:
        die(f'no 1v1 games with a result for "{a.player}" under {root}. Run tools/analyze.py --all first.')
    games.sort(key=lambda g: g['date'])
    history.sort(key=lambda g: g['date'])
    handle = a.handle or re.sub(r'[^a-z0-9_-]+', '', want)
    if not HANDLE.match(handle):
        die(f'handle "{handle}" must be 2-32 characters of a-z, 0-9, _ or -; pass --handle')
    folder = os.path.join(PLAYERS, handle)
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, 'season.json'), 'w', encoding='utf-8') as fh:
        json.dump({'handle': handle, 'player': a.player, 'history': history, 'games': games}, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    w = sum(g['result'] == 'win' for g in games)
    unrated = sum(g['me']['rating'] is None for g in games)
    if unrated:
        print(f'{unrated} games carry no rating: re-parse them with tools/analyze.py --all --force')
    print(f'{len(games)} games ({w}W/{len(games) - w}L), {games[0]["date"][:10]} to {games[-1]["date"][:10]}  skipped: {skipped}')
    print(f'wrote players/{handle}/season.json. Next: write players/{handle}/voices.json, then build --handle {handle}')


def build(a):
    folder = os.path.join(PLAYERS, a.handle)
    try:
        with open(os.path.join(folder, 'season.json'), encoding='utf-8') as fh:
            data = json.load(fh)
        with open(os.path.join(folder, 'voices.json'), encoding='utf-8') as fh:
            voices = json.load(fh)
    except OSError as err:
        die(f'{err}. Need season.json (collect) and voices.json.')
    for i, v in enumerate(voices):
        for k in ('persona', 'headline', 'dek', 'sections', 'caveats'):
            if k not in v:
                die(f'voices.json[{i}] lacks "{k}"')
        for sec in v['sections']:
            kind = (sec.get('chart') or {}).get('type')
            if kind and kind not in CHARTS:
                die(f'voices.json[{i}]: no chart type "{kind}" (one of {", ".join(CHARTS)})')
    blob = json.dumps({'player': data['player'], 'history': data.get('history', []), 'games': data['games'], 'voices': voices}, ensure_ascii=False).replace('</', '<\\/')
    with open(a.template or TEMPLATE, encoding='utf-8') as fh:
        page = fh.read()
    page = page.replace('__HANDLE__', html.escape(data['handle'])).replace('__DATA__', blob)
    out = os.path.join(folder, 'index.html')
    with open(out, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(page)
    print(f'wrote {os.path.relpath(out, ROOT)} ({len(page) // 1024} KB). Rules: python tools/season.py check')


def listing():
    rows = []
    for f in sorted(glob.glob(os.path.join(PLAYERS, '*', 'season.json'))):
        d = json.load(open(f, encoding='utf-8'))
        if os.path.exists(os.path.join(os.path.dirname(f), 'index.html')):
            g = d['games']
            rows.append((d['handle'], len(g), g[0]['date'][:10], g[-1]['date'][:10]))
    return rows


def index(a):
    items = ''.join(f'    <li><a href="{html.escape(h)}/">{html.escape(h)}</a> <span class="dim">· {n} games · {x} to {y}</span></li>\n'
                    for h, n, x, y in listing())
    page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Hawkeye — players</title>
<meta name="description" content="Personal season reports built with Hawkeye: one player's Age of Empires II DE 1v1 games, read as a feature, as statistics and as coaching notes.">
<link rel="stylesheet" href="../assets/common.css">
<style>html, body {{ overflow: auto; height: auto; }} #wrap {{ max-width: 880px; margin: 0 auto; padding: 18px 16px 40px; }}
header.top {{ border-bottom: 1px solid var(--border); background: var(--panel); padding: 6px 16px; display: flex; gap: 12px; }}
header.top .brand {{ color: var(--orange); font-weight: 700; letter-spacing: .12em; text-transform: uppercase; }}
h1 {{ font-size: 20px; color: var(--yellow); margin: 14px 0 4px; }} li {{ margin: 6px 0; }}</style>
</head>
<body>
<header class="top"><a class="brand" href="../index.html">Hawkeye</a><span class="dim">players</span></header>
<div id="wrap">
  <h1>Players</h1>
  <p>Personal season reports. Each page is opt-in, written by the player it is about, and keeps results behind a click. To add yours, see <code>skill/aoe2-hawkeye-report/SKILL.md</code>.</p>
  <ul>
{items}  </ul>
</div>
</body>
</html>
'''
    with open(os.path.join(PLAYERS, 'index.html'), 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(page)
    print(f'wrote players/index.html ({len(listing())} players)')


def known_opponents(root, handle, player):
    """In-game names of everyone the player met, from whatever game data is on this machine."""
    names = set()
    for e in L.entries(root=root):
        for p in e['players']:
            n = (p['name'] or '').strip()
            if len(n) >= 4 and n.lower() not in (handle.lower(), player.lower()):
                names.add(n)
    return names


def check(a):
    bad = []

    def ok(label, passed):
        print(('ok    ' if passed else 'FAIL  ') + label)
        if not passed:
            bad.append(label)

    pages = sorted(glob.glob(os.path.join(PLAYERS, '*', 'index.html')))
    if not pages:
        print('no player pages yet')
        return
    for f in pages:
        handle = os.path.basename(os.path.dirname(f))
        tag = f'players/{handle}'
        with open(f, encoding='utf-8') as fh:
            s = fh.read().replace('\r\n', '\n')
        ok(f'{tag}: handle is 2-32 of a-z 0-9 _ -', bool(HANDLE.match(handle)))
        ok(f'{tag}: lang="en", viewport, one <title> under 60 characters',
           '<html lang="en"' in s and 'name="viewport"' in s and len(re.findall(r'<title>', s)) == 1
           and len(re.search(r'<title>(.*?)</title>', s, re.S)[1]) < 60)
        d = re.search(r'<meta name="description" content="([^"]*)"', s)
        ok(f'{tag}: description 120-160 characters', bool(d) and 120 <= len(html.unescape(d[1])) <= 160)
        ok(f'{tag}: uses ../../assets/common.css', 'href="../../assets/common.css"' in s)
        ok(f'{tag}: size under {MAX_PAGE // 1024} KB ({len(s.encode()) // 1024} KB)', len(s.encode()) < MAX_PAGE)
        ok(f'{tag}: no external requests (no http(s) src/href/url(), no script src, no import)',
           not re.search(r'(?:src|href)\s*=\s*["\']?(?:https?:)?//', s) and not re.search(r'url\(\s*["\']?(?:https?:)?//', s)
           and not re.search(r'<script[^>]+src=', s) and 'import(' not in s and '@import' not in s)
        ok(f'{tag}: no eval, innerHTML or document.write', not re.search(r'\beval\(|innerHTML|outerHTML|insertAdjacentHTML|document\.write', s))
        ok(f'{tag}: results sit behind the spoiler gate (#gate, #report, hk-spoilers)',
           'id="gate"' in s and 'id="report"' in s and 'hk-spoilers' in s)
        ok(f'{tag}: honesty note says who resigned and that opponents are unnamed',
           'who resigned' in s and 'Opponents are not named' in s)
        m = re.search(r'const D = (.*?);\n', s, re.S)
        try:
            data = json.loads(m[1].replace('<\\/', '</')) if m else None
        except ValueError:
            data = None
        ok(f'{tag}: embedded data parses with games and voices', bool(data) and data.get('games') and data.get('voices'))
        ok(f'{tag}: no title or description states a result',
           not re.search(r'\b(won|win rate|wins|lost|losses|\d+\s*[-–]\s*\d+ record)\b',
                         ' '.join(re.findall(r'<title>(.*?)</title>|<meta name="description" content="([^"]*)"', s)[0]).lower()))
        if data:
            names = known_opponents(os.path.abspath(a.root), handle, data.get('player', ''))
            leaked = sorted(n for n in names if n in s)
            ok(f'{tag}: no opponent name from the local library appears ({len(names)} checked)', not leaked)
            if leaked:
                print('      found:', ', '.join(leaked[:5]))
    if bad:
        sys.exit(f'\nseason check: {len(bad)} failed')
    print('\nseason check: all passed')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    c = sub.add_parser('collect')
    c.add_argument('--player', required=True, help='your in-game name (case ignored)')
    c.add_argument('--profile', type=int, help='your profile id, if you have changed names')
    c.add_argument('--handle', help='folder and page name; default: the name, lower-cased')
    c.add_argument('--root', default=ROOT, help='folder holding data/local, data/matches, data/showcase (default: this checkout)')
    c.add_argument('--days', type=int, default=365, help='how far back; 0 for everything')
    b = sub.add_parser('build')
    b.add_argument('--handle', required=True)
    b.add_argument('--template', help='your own page template; it still has to pass check')
    sub.add_parser('index')
    k = sub.add_parser('check')
    k.add_argument('--root', default=ROOT, help='where the library to check names against lives')
    a = ap.parse_args()
    {'collect': collect, 'build': build, 'index': index, 'check': check}[a.cmd](a)


if __name__ == '__main__':
    main()
