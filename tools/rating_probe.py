"""Which replays carry a ladder rating? Read-only probe over .aoe2record files.

  venv/bin/python tools/rating_probe.py <file or folder> [...]    # e.g. "%USERPROFILE%/Games/Age of Empires 2 DE/<id>/savegame"

Per file: save version, the lobby's rated flag, and the postgame leaderboard block DE writes at the end of the
file (ladder id, then each player's rating and rank; player numbers there are 0-based). Also the old header
fields hd_rm_elo / hd_dm_elo, which only exist before save 25.22 (in the sample set they hold 1600 or 0, not a
real rating). Nothing is written; replays are opened read-only.
"""
import glob, os, sys
from mgz import fast
from mgz.fast import Operation
import mgz.fast.header


def probe(path):
    out = dict(file=os.path.basename(path))
    with open(path, 'rb') as f:
        eof = os.fstat(f.fileno()).st_size
        h = fast.header.parse(f)
        de = h.get('de') or {}
        out.update(save=h.get('save_version'), rated=de.get('rated'),
                   players={p['number']: p.get('profile_id') for p in de.get('players') or [] if p.get('number', 0) > 0})
        fast.meta(f)
        boards = None
        while f.tell() < eof:
            try:
                op, pl = fast.operation(f)
            except EOFError:
                break
            if op == Operation.POSTGAME and isinstance(pl, dict) and pl.get('leaderboards'):
                boards = pl['leaderboards']
        out['ladders'] = [dict(id=b['id'], players=[dict(n=e['number'] + 1, rating=e['rating'], rank=e['rank']) for e in b['players']])
                          for b in boards or []]
    return out


def main(args):
    files = []
    for a in args or ['.']:
        files += sorted(glob.glob(os.path.join(a, '*.aoe2record'))) if os.path.isdir(a) else [a]
    have = 0
    for p in files:
        try:
            r = probe(p)
        except Exception as e:
            print(f'{os.path.basename(p)}  unreadable: {type(e).__name__}: {str(e)[:80]}')
            continue
        have += bool(r['ladders'])
        lad = '; '.join(f"ladder {b['id']}: " + ', '.join(f"p{e['n']}={e['rating']} (rank {e['rank']})" for e in b['players']) for b in r['ladders']) or 'no postgame rating'
        print(f"{r['file']}  save {r['save']}  rated={r['rated']}  {lad}")
    print(f'{have} of {len(files)} files carry a postgame rating')


if __name__ == '__main__':
    main(sys.argv[1:])
