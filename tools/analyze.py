"""AoE2 DE replay analysis: find -> parse -> add to your local library.

  venv\\Scripts\\python tools\\analyze.py --all               # every 1v1 replay on this machine (skips ones already done)
  venv\\Scripts\\python tools\\analyze.py                     # auto-pick the main game from the latest session
  venv\\Scripts\\python tools\\analyze.py --list              # newest replays, with players/duration
  venv\\Scripts\\python tools\\analyze.py --replay <file>     # a specific replay
  venv\\Scripts\\python tools\\analyze.py --latest            # newest file, no heuristics
  add --savegame <folder> if your replays are not under ~/Games/Age of Empires 2 DE/*/savegame

Outputs: data/local/<slug>.js (git-ignored) and data/index.js. Single-game runs also copy the replay to
replays/<date>/. Nothing is published until you run tools/publish.py.
"""
import argparse, glob, os, pathlib, shutil, struct, sys, time, zlib

try:
    sys.stdout.reconfigure(encoding='utf-8')            # Windows consoles default to cp1252
except Exception:
    pass
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import library as L
try:
    import extract as X
    import ingest
    from ingest import why
except Exception as e:                                   # missing deps / vendor clone
    sys.exit(f"setup problem: {e}\nRun: python tools/bootstrap.py   (then use the venv python it prints)")

ROOT = L.ROOT
SAVE_DIRS = os.path.expanduser('~/Games/Age of Empires 2 DE/*/savegame')


def save_version(path):
    """Cheap header peek: DE saves store version*65536 as a u32 at offset 12 after a -1.0 float."""
    with open(path, 'rb') as f:
        b = f.read()
    hl = struct.unpack('<I', b[:4])[0]
    h = zlib.decompress(b[8:hl], -15)
    old = struct.unpack('<f', h[8:12])[0]
    return old if old != -1 else round(struct.unpack('<I', h[12:16])[0] / 65536, 2)


def replays(folder=None):
    return ingest.replays([folder] if folder else glob.glob(SAVE_DIRS))


def describe(path):
    try:
        m = X.extract(path)
        names = ' vs '.join(f"{p['name']}({p['civ']})" for p in m['players'])
        return m, f"{names} · {m['map']['name']} · {m['duration'] / 60000:.1f} min · save {m['save_version']}"
    except Exception as e:
        try:
            sv = save_version(path)
        except Exception:
            sv = '?'
        return None, f"UNPARSEABLE · save {sv} · {why(e)}"


def auto_pick(fs):
    """Main game of the latest session: biggest file within 3h of the newest replay."""
    newest = os.path.getmtime(fs[0])
    cand = [f for f in fs if newest - os.path.getmtime(f) <= 3 * 3600]
    return max(cand, key=os.path.getsize)


def fmt(ms):
    s = int(ms // 1000)
    return f"{s // 60}:{s % 60:02d}"


def headline(m):
    ev = m['events']
    me = {p['n']: p for p in m['players']}
    out = []
    for p in m['players']:
        e = [x for x in ev if x['p'] == p['n']]
        vil = sum(x.get('n', 1) for x in e if x['k'] == 'DE_QUEUE' and x.get('c') == 'vil')
        army = sum(x.get('n', 1) for x in e if x['k'] == 'DE_QUEUE' and x.get('c') == 'mil')
        ages = {a['age']: a['t'] for a in m['ages'] if a['p'] == p['n']}
        out.append(f"  {p['name']:<14} {p['civ']:<12} vil queued {vil:>4} · army queued {army:>4} · "
                   f"actions/min {len(e) / (m['duration'] / 60000):.1f} · ages "
                   + ' '.join(f"{k[0]}{fmt(v)}" for k, v in ages.items()))
    r = m['resign']
    if r and r[0]['p'] in me:
        w = [p for p in m['players'] if p['n'] != r[0]['p']]
        out.append(f"  result: {me[r[0]['p']]['name']} resigned at {fmt(r[0]['t'])}" + (f" → {w[0]['name']} wins" if w else ''))
    else:
        out.append('  result: no resign found (draw, disconnect, or won by destruction — check in-game)')
    return '\n'.join(out)


def page_url(page, slug=None):
    return pathlib.Path(ROOT, page).as_uri() + (f'?m={slug}' if slug else '')


def run_all(fs, min_minutes, force):
    tally = ingest.scan(fs, ROOT, min_minutes, force, report=lambda i, n, note: print(f'[{i}/{n}] {note}', flush=True))
    print(f"\nparsed {tally['parsed']} · already done {tally['cached']} · skipped: {tally['team']} not 1v1, "
          f"{tally['short']} under {min_minutes:g} min, {tally['error']} unreadable")
    print(f'library: {len(L.entries())} games → open {page_url("index.html")}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--all', action='store_true', help='parse every 1v1 replay into the local library')
    ap.add_argument('--list', action='store_true', help='list newest replays')
    ap.add_argument('--replay', help='path to a specific .aoe2record')
    ap.add_argument('--latest', action='store_true', help='newest file instead of auto-pick')
    ap.add_argument('--n', type=int, default=8, help='how many to list')
    ap.add_argument('--savegame', help='folder holding .aoe2record files')
    ap.add_argument('--min-minutes', type=float, default=3, help='--all skips shorter games (default 3)')
    ap.add_argument('--force', action='store_true', help='--all re-parses games already done')
    a = ap.parse_args()

    fs = replays(a.savegame)
    none = f'no replays under {a.savegame or SAVE_DIRS} (use --savegame <folder>)'
    if (a.list or a.all) and not fs:
        sys.exit(none)
    if a.list:
        for f in fs[:a.n]:
            _, d = describe(f)
            print(f"{time.strftime('%Y-%m-%d %H:%M', time.localtime(os.path.getmtime(f)))}  {os.path.getsize(f) / 1e6:5.1f} MB  {d}\n    {os.path.basename(f)}")
        return
    if a.all:
        return run_all(fs, a.min_minutes, a.force)

    if a.replay:
        src = os.path.abspath(a.replay)
    elif not fs:
        sys.exit(none)
    else:
        src = fs[0] if a.latest else auto_pick(fs)
    print('replay:', src)

    m, d = describe(src)
    if m is None:
        print(d)
        print('\nParser cannot read this save version. Check upstream for support:'
              '\n  https://github.com/happyleavesaoc/aoc-mgz/pulls  (look for the save version above)'
              '\nThen update vendor-aoc-mgz (see README "Parser") and re-run.')
        sys.exit(2)

    day = time.strftime('%Y-%m-%d', time.localtime(os.path.getmtime(src)))
    rdir = os.path.join(ROOT, 'replays', day)
    os.makedirs(rdir, exist_ok=True)
    dst = os.path.join(rdir, os.path.basename(src))
    if not os.path.exists(dst):
        shutil.copy2(src, dst)
    slug = L.slugify(m, os.path.getmtime(src))
    L.write(L.match_path('local', slug), m)
    L.write_index()

    print(f'match:  {d}')
    print(headline(m))
    print(f'copied: {os.path.relpath(dst, ROOT)}')
    print(f'data:   data/local/{slug}.js')
    published = [f for f in ('showcase', 'matches') if os.path.exists(L.match_path(f, slug))]
    if published:
        print(f'note:   the pages show the published copy in data/{published[0]}/; run tools/publish.py {slug} to update it')
    if len(m['players']) != 2:
        print('note:   the pages support 1v1 games only')
    print(f'open:   {page_url("match.html", slug)}')


if __name__ == '__main__':
    main()
