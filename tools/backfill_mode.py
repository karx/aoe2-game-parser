"""Add the lobby game type (`mode`, e.g. "Empire Wars") to games already on disk, from their replays.

  python tools/backfill_mode.py [--check] [--root <checkout>] [--replays <folder> ...]

A game is matched to its replay by the `file` name it carries. Replays are looked for in <root>/replays and in
the Age of Empires II savegame folders; a game whose replay is gone keeps no `mode` (reports treat it as unknown).
Needs the venv python (the vendored parser).
"""
import argparse, glob, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import extract as X
import library as L
from mgz import fast
import mgz.fast.header


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--root', default=L.ROOT)
    ap.add_argument('--replays', nargs='*', default=[])
    a = ap.parse_args()
    dirs = [os.path.join(a.root, 'replays')] + a.replays + [os.path.expanduser('~/Games/Age of Empires 2 DE')]
    mode = {}
    for d in dirs:
        for p in glob.glob(os.path.join(d, '**', '*.aoe2record'), recursive=True):
            try:
                with open(p, 'rb') as fh:
                    mode[os.path.basename(p)] = X.GAME_MODES.get(fast.header.parse(fh)['lobby']['game_type_id'], '')
            except Exception:
                pass
    changed = unknown = 0
    for folder in ('showcase', 'matches', 'local'):
        for path in sorted(glob.glob(os.path.join(a.root, 'data', folder, '*.js'))):
            if path.endswith('.chat.js'):
                continue
            m = L.load(path)
            if 'players' not in m:
                continue
            got = mode.get(m.get('file'))
            if got is None:
                unknown += 1
            elif m.get('mode') != got:
                m['mode'] = got
                changed += 1
                if got != 'Random Map':
                    print(f'{folder}/{os.path.basename(path)}: {got}')
                if not a.check:
                    L.write(path, m)
    print(f'{changed} games updated, {unknown} without a replay on disk (mode unknown)')


if __name__ == '__main__':
    main()
