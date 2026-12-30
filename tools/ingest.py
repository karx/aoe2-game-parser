"""Incremental parse of replays into <root>/data/local. One implementation for both front ends:
`analyze.py --all` (native Python) and the npm app (lib/scan-worker.js runs this under Pyodide).
"""
import glob, json, os
import extract as X
import library as L

INDEX_EVERY = 10                                          # refresh data/index.js after this many new games
REV = 3                                                    # extraction revision: older parses are redone once. 3: ratings, cancelled units, jungle grass


def why(e):
    return f"{type(e).__name__}: {(str(e).splitlines() or [''])[0][:70]}"


def player_count(path):
    with open(path, 'rb') as f:
        return sum(1 for p in X.fast.header.parse(f)['players'] if p['number'] > 0)


def replays(folders):
    """Every replay in the folders, newest first."""
    fs = []
    for d in folders:
        fs += glob.glob(os.path.join(glob.escape(d), '*.aoe2record'))
    return sorted(fs, key=os.path.getmtime, reverse=True)


def scan(files, root=L.ROOT, min_minutes=3, force=False, report=None):
    """Parse what is new. report(i, total, note) is called per file that needed work. Returns the tally."""
    cache_path = os.path.join(root, 'data', 'local', 'cache.json')
    try:
        with open(cache_path, encoding='utf-8') as fh:
            cache = json.load(fh)
    except (OSError, ValueError):
        cache = {}
    os.makedirs(os.path.dirname(cache_path), exist_ok=True)
    tally = dict(parsed=0, cached=0, team=0, short=0, error=0)
    for i, f in enumerate(files, 1):
        key = f'{os.path.basename(f)}|{os.path.getsize(f)}'
        hit = cache.get(key)
        if hit and not force:
            if hit['status'] == 'ok' and hit.get('rev', 1) >= REV and os.path.exists(L.match_path('local', hit['slug'], root)):
                tally['cached'] += 1; continue
            if hit['status'] == 'team' or (hit['status'] == 'short' and hit['minutes'] < min_minutes):
                tally[hit['status']] += 1; continue
        try:
            n = player_count(f)
            if n != 2:
                cache[key] = dict(status='team', players=n); tally['team'] += 1; note = f'skip: {n} players (1v1 only)'
            else:
                m = X.extract(f)
                minutes = m['duration'] / 60000
                if minutes < min_minutes:
                    cache[key] = dict(status='short', minutes=minutes); tally['short'] += 1
                    note = f'skip: {minutes:.1f} min'
                else:
                    slug = L.slugify(m, os.path.getmtime(f))
                    L.write(L.match_path('local', slug, root), m)
                    cache[key] = dict(status='ok', slug=slug, rev=REV); tally['parsed'] += 1; note = slug
        except Exception as e:                            # retried on the next run (a parser update may fix it)
            cache[key] = dict(status='error', error=why(e)); tally['error'] += 1; note = f'unreadable: {why(e)}'
        L.save(cache_path, json.dumps(cache, indent=1))   # saved every file, so an interrupted run resumes
        if cache[key]['status'] == 'ok' and tally['parsed'] % INDEX_EVERY == 1:
            L.write_index(root=root)                      # the 1st, 11th, ... so a first run fills in as it goes
        if report:
            report(i, len(files), note)
    L.write_index(root=root)
    return tally
