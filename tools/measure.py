"""Score the replay-justice hypotheses. Dev and CI only: not in the Pyodide bundle.

  python tools/measure.py
  python tools/measure.py --check
  python tools/measure.py --replay recs/file.aoe2record

--check fails on FAIL. SKIP is not a failure. extract and mgz are imported only for --replay.
"""
import argparse, base64, collections, glob, math, os, struct, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..'))
sys.path.insert(0, HERE)
import library

SPECIMEN = '2026-11-30-2339-kaaro-vs-fugideros'
ALLOW_NAMES = (
    'Forage Bush', 'Shore Fish', 'Fish (Perch)', 'Fish (Dorado)', 'Fish (Salmon)', 'Fish (Tuna)', 'Fish (Snapper)',
    'Box Turtles', 'Oysters', 'Sheep', 'Deer', 'Wild Boar', 'Javelina', 'Elephant', 'Rhinoceros', 'Goat', 'Turkey',
    'Ostrich', 'Zebra', 'Ibex', 'Cow', 'Llama', 'Pig', 'Water Buffalo', 'Gold Mine', 'Stone Mine',
    'Wolf', 'Jaguar', 'Lion', 'Crocodile', 'Bear',
)
HUNT_WORDS = ('mine', 'bush', 'deer', 'boar', 'sheep', 'wolf', 'goat', 'berry')


def say(rows, status, msg):
    rows.append((status, msg))
    print(f'{status:4}  {msg}')


def hypot(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def tc_components(objects):
    parts = [o for o in objects if o.get('name') == 'Town Center']
    parent = list(range(len(parts)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, a in enumerate(parts):
        for j, b in enumerate(parts):
            if i < j and hypot((a['x'], a['y']), (b['x'], b['y'])) <= 1.5:
                parent[find(i)] = find(j)
    groups = collections.defaultdict(list)
    for i, o in enumerate(parts):
        groups[find(i)].append(o)
    return parts, list(groups.values())


def forest_components(terrain, dim):
    seen = [False] * len(terrain)
    sizes = []
    for i, c in enumerate(terrain):
        if c != 1 or seen[i]:
            continue
        stack, n = [i], 0
        seen[i] = True
        while stack:
            k = stack.pop()
            n += 1
            x, y = k % dim, k // dim
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < dim and 0 <= ny < dim:
                    j = ny * dim + nx
                    if terrain[j] == 1 and not seen[j]:
                        seen[j] = True
                        stack.append(j)
        sizes.append(n)
    return sizes


def structural(m, rows):
    say(rows, 'PASS' if len(m['players']) == 2 else 'FAIL', f"players {len(m['players'])}")
    v2 = m.get('v', 1) >= 2                                # parsed again since 0.3.0; most showcase games are v1 (no replay at hand)
    for key in ('chat', 'ids'):
        say(rows, 'FAIL' if key in m else 'PASS', f'no {key}')
    say(rows, 'PASS' if ('gaia' in m) == v2 else 'FAIL', f'gaia marks only in v2 (v{m.get("v", 1)})')
    bad_del = [e for e in m['events'] if e['k'] == 'DELETE' and ('x' in e or 'y' in e)]
    say(rows, 'FAIL' if bad_del else 'PASS', f'DELETE without a tile ({len(bad_del)} with one)')
    market = [e for e in m['events'] if e['k'] in ('BUY', 'SELL')]
    want = {'t', 'p', 'k', 'n'}
    bad_m = [e for e in market if e.get('n') != 1 or (not {*want, 'res', 'amt'} <= set(e) if v2 else set(e) != want)]
    say(rows, 'FAIL' if bad_m else 'PASS', f'market rows are {{t,p,k,n}}, with res and amt in v2, n=1 ({len(bad_m)} otherwise, {len(market)} clicks)')
    for p in m['players']:
        parts, groups = tc_components(p['objects'])
        ok = len(parts) == 0 or (len(groups) == 1 and len(groups[0]) == 4)
        say(rows, 'PASS' if ok else 'FAIL', f"P{p['n']} town-center parts {len(parts)} components {len(groups)}")


def specimen(m, rows):
    say(rows, 'PASS' if m.get('v') == 2 else 'FAIL', 'specimen is v2 (parsed again for 0.6.0)')
    for p in m['players']:
        start = p['start']
        cluster = [o for o in p['objects'] if o['name'] == 'Town Center' or o['name'] in ('#1649', '#890')]
        far = [o for o in cluster if hypot((o['x'], o['y']), start) > 1.5]
        say(rows, 'FAIL' if far or len(cluster) != 6 else 'PASS',
            f"H1 P{p['n']} cluster {len(cluster)} beyond 1.5: {len(far)}")
    builds = [e for e in m['events'] if e['k'] == 'BUILD' and e.get('name') == 'Town Center']
    first = min(builds, key=lambda e: e['t']) if builds else None
    ok = first and first['t'] == 911460 and first['p'] == 2 and first.get('x') == 43 and first.get('y') == 44
    say(rows, 'PASS' if ok else 'FAIL', f"H1 first extra TC {first}")
    # H3
    has_ids = any('ids' in e for e in m['events'])
    move_bare = sum(1 for e in m['events'] if e['k'] == 'MOVE' and 'n' not in e)
    order_bare = sum(1 for e in m['events'] if e['k'] == 'ORDER' and 'n' not in e)
    sum_n = sum(e.get('n') or 0 for e in m['events'])
    max_n = max((e.get('n') or 0) for e in m['events'])
    say(rows, 'PASS' if has_ids and move_bare == 1408 and order_bare == 439 and sum_n == 14950 and max_n == 52 else 'FAIL',
        f'H3 ids={has_ids} move-without-n={move_bare} order-without-n={order_bare} sum-n={sum_n} max-n={max_n}')
    # H4
    buy = collections.Counter(e['p'] for e in m['events'] if e['k'] == 'BUY')
    sell = collections.Counter(e['p'] for e in m['events'] if e['k'] == 'SELL')
    say(rows, 'PASS' if (buy[1], sell[1], buy[2], sell[2]) == (14, 40, 57, 23) else 'FAIL',
        f'H4 buy/sell P1 {buy[1]}/{sell[1]} P2 {buy[2]}/{sell[2]}')
    # H5
    named = ' '.join(o['name'].lower() for p in m['players'] for o in p['objects'])
    relic_orders = sum(1 for r in m['relics'] if r['orders'])
    say(rows, 'PASS' if 'gaia' in m and not any(w in named for w in HUNT_WORDS) and len(m['relics']) == 12 and relic_orders == 3 else 'FAIL',
        f"H5 relics {len(m['relics'])} ordered {relic_orders}")
    # H6
    dels = collections.Counter((e['p'], e.get('c')) for e in m['events'] if e['k'] == 'DELETE')
    want = {(1, 'vil'): 90, (1, 'unk'): 24, (2, 'unk'): 4}
    say(rows, 'PASS' if dict(dels) == want else 'FAIL', f'H6 deletes {dict(dels)}')
    # H8
    tc = collections.Counter(m['terrain'])
    sizes = forest_components(m['terrain'], m['dim'])
    isolates = sum(1 for n in sizes if n == 1)
    elev_ok = all(0 <= e <= 3 for e in m['elev'])
    say(rows, 'PASS' if tc == collections.Counter({0: 12741, 1: 1544, 4: 115}) and len(sizes) == 37 and isolates == 5 and elev_ok else 'FAIL',
        f'H8 classes {dict(tc)} components {len(sizes)} isolates {isolates}')


def replay_lines(path, rows):
    try:
        import extract
    except ImportError:
        say(rows, 'SKIP', 'parser missing')
        raise SystemExit(1)
    m = extract.extract(path)
    gaia = collections.Counter(g['c'] for g in m.get('gaia') or [])
    say(rows, 'PASS' if sum(gaia.values()) <= 400 else 'FAIL', f"gaia {sum(gaia.values())} {dict(gaia)} cut {m.get('gaia_cut', 0)}")
    if m.get('gaia_cut'):
        say(rows, 'FAIL', f"gaia_cut {m['gaia_cut']}")
    missing = []
    for name in ALLOW_NAMES:
        found = False
        for tab in (extract.OBJ,):
            for v in tab.values():
                nm = v.get('name') if isinstance(v, dict) else v
                if nm == name:
                    found = True
        if not found:
            missing.append(name)
    print('     allow-list names with no dataset id:', ', '.join(missing) or 'none')
    market = [e for e in m['events'] if e['k'] in ('BUY', 'SELL')]
    bad = [e for e in market if not isinstance(e.get('res'), int) or not isinstance(e.get('amt'), int) or e.get('n') != 1]
    multi = collections.Counter((e.get('res'), e.get('amt')) for e in market)
    print('     market (res, amt)', multi.most_common())
    say(rows, 'PASS' if market and not bad else 'FAIL', f'H4b market rows {len(market)} bad {len(bad)}')
    trib = [e for e in m['events'] if e['k'] == 'DE_TRIBUTE']
    bad_t = [e for e in trib if not all(k in e for k in ('food', 'wood', 'gold', 'stone')) or not isinstance(e.get('to'), int)]
    say(rows, 'PASS' if not bad_t else 'FAIL', f'tribute rows {len(trib)} missing to {len(bad_t)}')
    # H9 against the header
    import os
    from mgz import fast
    with open(path, 'rb') as fh:
        h = fast.header.parse(fh)
    tiles = h['map']['tiles']
    raw = base64.b64decode(m['tiles'])
    words = struct.unpack('<' + 'H' * (len(raw) // 2), raw)
    mismatch = 0
    for i, (tid, elev) in enumerate(tiles):
        if words[i] != ((elev << 12) | tid):
            mismatch += 1
        if extract.terr_class(words[i] & 0xFFF) != m['terrain'][i] or (words[i] >> 12) != m['elev'][i]:
            mismatch += 1
    names = {p['id']: p['name'] for p in m['palette']}
    name_bad = sum(1 for tid, _ in tiles if names.get(tid) != extract.name_of(extract.TERR, tid))
    say(rows, 'PASS' if len(m['tiles']) == 38400 and mismatch == 0 and name_bad == 0 else 'FAIL',
        f'H9 tiles {len(m["tiles"])} mismatches {mismatch} names {name_bad}')
    # H7: a BUILD id that is later deleted must be a villager
    vil = set()
    for p in h['players']:
        for o in p['objects']:
            if o['object_id'] in extract.specs.VILLAGER_OBJECT_IDS:
                vil.add(o['instance_id'])
    for e in m['events']:
        if e['k'] in ('BUILD', 'WALL', 'REPAIR'):
            vil.update(e.get('ids') or [])
    build_ids = set()
    bad_join = 0
    for e in m['events']:
        if e['k'] == 'BUILD':
            build_ids.update(e.get('ids') or [])
        elif e['k'] == 'DELETE':
            for i in e.get('ids') or []:
                if i in build_ids and i not in vil:
                    bad_join += 1
    coord = sum(1 for e in m['events'] if e['k'] == 'DELETE' and ('x' in e or 'y' in e))
    say(rows, 'PASS' if bad_join == 0 and coord == 0 else 'FAIL', f'H7 non-villager build/delete overlap {bad_join} delete-with-tile {coord}')
    roles = collections.Counter(e.get('role') for e in m['events'] if e.get('ids'))
    print('     role', dict(roles))
    id_bytes = sum(len(e.get('ids') or []) for e in m['events']) * 8
    print(f'     size: id-json-estimate {id_bytes} bytes' + (' over budget' if id_bytes > 512 * 1024 else ''))
    return m


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--replay')
    args = ap.parse_args()
    rows = []
    files = sorted(glob.glob(os.path.join(ROOT, 'data', 'showcase', '*.js')))
    if not files:
        say(rows, 'FAIL', 'no showcase files')
    for path in files:
        slug = os.path.basename(path)[:-3]
        m = library.load(path)
        print(f'-- {slug}  {os.path.getsize(path)} bytes  events {len(m["events"])}')
        structural(m, rows)
        if slug == SPECIMEN:
            specimen(m, rows)
        else:
            say(rows, 'SKIP', 'specimen literals')
    if args.replay:
        print('-- replay', args.replay)
        replay_lines(args.replay, rows)
    else:
        say(rows, 'SKIP', 'H4b H9 tribute gaia count (need --replay)')
        say(rows, 'SKIP', 'H10 copy is a page string, not this file')
    failed = [r for r in rows if r[0] == 'FAIL']
    print(f'{len(rows) - len(failed)} passed or skipped, {len(failed)} failed')
    if args.check and failed:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
