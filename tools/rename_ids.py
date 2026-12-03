"""Name the ids that earlier extractions left as '#id', in games already on disk (no replay needed).

  python tools/rename_ids.py [--check]        # every game in data/showcase, data/matches and data/local

Uses tools/refextra.py (see fetch_ref.py). Only events named '#<id>' change; their category is recomputed
with the same rules as extract.py, and the game's `unresolved` summary is refreshed. Needs the venv python.
"""
import glob, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import extract as X
import library as L


def fix(m):
    """Rename in place; returns how many events changed."""
    n = 0
    for e in m['events']:
        name = e.get('name')
        if not (name and name.startswith('#')):
            continue
        k = e['k']
        table = X.TECH if k == 'RESEARCH' else X.OBJ
        new = X.name_of(table, name[1:])
        if new.startswith('#'):
            continue
        e['name'] = new
        if k == 'BUILD': e['c'] = X.bcat(new)
        elif k == 'DE_QUEUE': e['c'] = X.ucat(new)
        elif k == 'RESEARCH': e['c'] = X.specs.tech_cat(new, X.UNIT_NAMES)
        n += 1
    m['unresolved'] = X.unresolved(m['events'])
    return n


def main():
    check = '--check' in sys.argv
    for folder in ('showcase', 'matches', 'local'):
        for path in sorted(glob.glob(os.path.join(L.ROOT, 'data', folder, '*.js'))):
            m = L.load(path); before = set(m)
            n = fix(m)
            left = sum(sum(v.values()) for v in m['unresolved'].values())
            print(f'{folder}/{os.path.basename(path)}: {n} renamed, {left} still unresolved')
            if not check and (n or "unresolved" not in before):
                L.write(path, m)


if __name__ == '__main__':
    main()
