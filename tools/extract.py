"""Extract a DE replay into match data (window.MATCH = {...}) for the hawkeye pages.

Usage: python tools/extract.py <replay.aoe2record> [out.js]     (default data/local/<slug>.js; analyze.py is the usual way)
Uses the fast parser from the vendored (PR #147 patched) aoc-mgz clone.
Time base: ms of replay sync time (the in-game clock).
"""
import sys, os, json, re, pkgutil, collections
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'vendor-aoc-mgz'))
import mgz.fast.header
from mgz import fast
from mgz.fast import Operation
sys.path.insert(0, HERE)
import base64, math, struct
import specs
import refextra

DS = json.loads(pkgutil.get_data('aocref', 'data/datasets/100.json'))
for _tab, _names in refextra.NAMES.items():                  # ids the dataset lacks (newer than its game build): aocref stays primary
    for _id, _name in _names.items():
        DS[_tab].setdefault(_id, _name)
OBJ, TECH, TERR, CIV, MAPS = DS['objects'], DS['technologies'], DS['terrain'], DS['civilizations'], DS['maps']

ECO_B = ('House', 'Settlement', 'Mill', 'Lumber Camp', 'Mining Camp', 'Farm', 'Town Center', 'Dock', 'Market', 'Folwark',
         'Fish Trap', 'Pasture', 'Mule Cart')
MIL_B = ('Barracks', 'Archery Range', 'Stable', 'Siege Workshop', 'Castle', 'Tower', 'Outpost', 'Palisade',
         'Stone Wall', 'Fortified Wall', 'Gate', 'Krepost', 'Donjon', 'Bombard Tower', 'Watch Tower', 'Keep', 'Fortress')
TECH_B = ('Blacksmith', 'University', 'Monastery', 'Wonder', 'Lumber', 'Harbor', 'Feitoria')
NONMIL_U = ('Villager', 'Trade Cart', 'Trade Cog', 'Fishing Ship', 'Transport Ship', 'Monk', 'Missionary', 'Cart', 'Flare')


try:                                                          # the parser's own multilingual age-up markers
    from mgz.common import chat as _mc
    AGE_VERBS, AGE_WORDS = tuple(_mc.AGE_MARKERS), (('Feudal', _mc.FEUDAL_AGE_MARKERS), ('Castle', _mc.CASTLE_AGE_MARKERS),
                                                    ('Imperial', _mc.IMPERIAL_AGE_MARKERS))
except Exception:                                             # older vendored mgz: English only
    AGE_VERBS, AGE_WORDS = ('advanced to the',), (('Feudal', ('Feudal Age',)), ('Castle', ('Castle Age',)), ('Imperial', ('Imperial Age',)))


def age_of(msg):
    """'Feudal' / 'Castle' / 'Imperial' when a chat line is the game's "X advanced to the Y Age" notice, in any language."""
    if not msg or not any(v in msg for v in AGE_VERBS):
        return None
    return next((age for age, words in AGE_WORDS if any(w in msg for w in words)), None)


def name_of(table, i):
    v = table.get(str(i))
    if isinstance(v, dict):
        v = v.get('name')
    return v or f'#{i}'


def bcat(n):
    if any(n.startswith(x) for x in MIL_B): return 'mil'
    if any(n.startswith(x) for x in ECO_B): return 'eco'
    if any(n.startswith(x) for x in TECH_B): return 'tech'
    return 'other'


def ucat(n):
    if n == 'Villager': return 'vil'
    if any(n.startswith(x) for x in NONMIL_U): return 'oth'
    return 'mil'


def map_name(de):
    """Dataset name, or the script's file name for maps the dataset doesn't list (tournament and custom maps)."""
    n = name_of(MAPS, de['rms_map_id'])
    script = dec(de.get('rms_filename')) or ''
    if n.startswith('#') and script:
        return re.sub(r'\.rms2?$', '', script, flags=re.I)
    return n


def terr_class(tid):
    n = name_of(TERR, tid).lower()
    # 'Show Autumn' (the dataset's name) stands among the other forest tiles: snowy autumn trees
    # ground cover first: 'Jungle Grass' and 'NEW Leaves, Jungle' are open ground, not trees
    if 'grass' in n or 'underbrush' in n or 'leaves' in n: return 0
    if 'forest' in n or 'autumn' in n or 'bush' in n or 'palm' in n or 'jungle' in n or 'bamboo' in n: return 1
    if 'water' in n or 'ice' in n and 'ice' != n: return 2
    if 'beach' in n or 'shallow' in n: return 3
    return 4


UNIT_NAMES = {v.get('name') if isinstance(v, dict) else v for v in OBJ.values()}


def vision_model(dim, players, start_units, ev, moves, role):
    """Per player, the time (s) each tile first came within LOS of one of their units/buildings; 65535 = never.

    Proxy: buildings see from placement; units are assumed to walk a straight line from their last known
    destination (or the nearest own building, for a unit not seen before) to each new order target.
    LOS per unit: exact type for starting units, else role (villager / monk) else specs.DEFAULT_UNIT_LOS.
    Returned as base64 little-endian uint16, row-major (index = y*dim + x).
    """
    NEVER = 0xFFFF
    disks = {}
    def disk(r):
        if r not in disks:
            disks[r] = [(dx, dy) for dy in range(-r, r + 1) for dx in range(-r, r + 1) if dx * dx + dy * dy <= r * r]
        return disks[r]
    seen = {pl['n']: [NEVER] * (dim * dim) for pl in players}
    def stamp(p, x, y, r, ts):
        g, cx, cy = seen[p], int(x), int(y)
        for dx, dy in disk(r):
            xx, yy = cx + dx, cy + dy
            if 0 <= xx < dim and 0 <= yy < dim and g[yy * dim + xx] == NEVER:
                g[yy * dim + xx] = ts
    def walk(p, x0, y0, x1, y1, r, ts):
        dist = math.hypot(x1 - x0, y1 - y0); n = max(1, int(math.ceil(dist / max(1.0, r / 2))))
        for i in range(n + 1):
            stamp(p, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, r, ts)

    pos, homes = {}, {pl['n']: [] for pl in players}
    for iid, (p, name, x, y) in start_units.items():
        if p not in seen: continue
        r = specs.BUILDING_LOS.get(name) or specs.UNIT_LOS.get(name, specs.DEFAULT_UNIT_LOS)
        stamp(p, x, y, r, 0); pos[iid] = (x, y)
        if name == 'Town Center': homes[p].append((x, y, r))
    for pl in players:
        if not homes[pl['n']]: homes[pl['n']].append((pl['start'][0], pl['start'][1], 8))
    def unit_los(i):
        if i in start_units and start_units[i][1] in specs.UNIT_LOS: return specs.UNIT_LOS[start_units[i][1]]
        if i in role['monk']: return specs.UNIT_LOS['Monk']
        if i in role['vil']: return specs.UNIT_LOS['Villager']
        return specs.DEFAULT_UNIT_LOS

    timeline = [(e['t'], 0, e) for e in ev if e['p'] in seen and (
        (e['k'] == 'BUILD' and 'x' in e) or (e['k'] == 'RESEARCH' and e.get('name') in ('Town Watch', 'Town Patrol')))]
    timeline += [(m[0], 1, m) for m in moves if m[1] in seen]
    timeline.sort(key=lambda r: (r[0], r[1]))
    bonus = {p: 0 for p in seen}
    for t, kind, e in timeline:
        ts = min(NEVER - 1, t // 1000)
        if kind == 0 and e['k'] == 'RESEARCH':
            bonus[e['p']] += specs.TOWN_WATCH_BONUS
            for (x, y, r) in homes[e['p']]: stamp(e['p'], x, y, r + bonus[e['p']], ts)
        elif kind == 0:
            r = specs.BUILDING_LOS.get(e['name'], specs.DEFAULT_BUILDING_LOS)
            homes[e['p']].append((e['x'], e['y'], r)); stamp(e['p'], e['x'], e['y'], r + bonus[e['p']], ts)
        else:
            _, p, ids, x1, y1 = e
            done = set()
            for i in ids:
                if i in pos: x0, y0 = pos[i]
                else: x0, y0, _r = min(homes[p], key=lambda b: (b[0] - x1) ** 2 + (b[1] - y1) ** 2)
                r = unit_los(i); key = (round(x0), round(y0), r)
                if key not in done:
                    done.add(key); walk(p, x0, y0, x1, y1, r, ts)
                pos[i] = (x1, y1)
    return {str(p): base64.b64encode(struct.pack('<%dH' % len(g), *g)).decode() for p, g in seen.items()}


def dec(b):
    return b.decode('utf-8', 'replace') if isinstance(b, (bytes, bytearray)) else b


def chat_line(t, c):
    """One chat op. `typed`: a player wrote it. Game notices (age-ups, save votes) and lines the game marks as
    leftovers from another game (empty messageAGP: mgz discards them too) are not."""
    msg, agp = (c.get('message') or '').strip(), c.get('messageAGP') or ''
    return dict(t=t, p=c.get('player'), msg=msg, channel=c.get('channel'), taunt=c.get('tauntNumber', -1),
                typed=bool(agp) and agp.endswith(': ' + msg))


def chat_out(c):
    """What a match keeps. ch: 'a' to everyone, 't' to the team (channel 0 is everyone in a 1v1, as in mgz)."""
    out = dict(t=c['t'], p=c['p'], msg=c['msg'], ch='a' if c['channel'] in (0, 1) else 't')
    if c['taunt'] is not None and c['taunt'] >= 0:
        out['taunt'] = c['taunt']
    return out


IDS_CAP = 64


def num(val):
    """A parser number, or None. A one-byte DE_TRIBUTE target becomes an int here, not in the parser."""
    if isinstance(val, bool) or val is None:
        return None
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        return round(val, 3)
    if isinstance(val, (bytes, bytearray)) and len(val) == 1:
        return int.from_bytes(val, 'little')
    return None


def attach(row, d, fields):
    ids = d.get('object_ids') or []
    if ids:
        if len(ids) > IDS_CAP:
            row['ids'] = [int(i) for i in ids[:IDS_CAP]]
            row['ids_cut'] = len(ids) - IDS_CAP
        else:
            row['ids'] = [int(i) for i in ids]
    for key, src in fields:
        val = num(d.get(src))
        if val is None:
            continue
        if key == 'target' and not (0 <= val < 0xFFFFFFFF):
            continue
        row[key] = val


ORDER_ROLE = ('vil', 'bld', 'mil', 'monk')


def command_role(ids, role):
    """Whole-log class of the ids on one command. vil+mil is mix. unk does not downgrade a real class."""
    got = set()
    for i in ids:
        classes = [k for k in ORDER_ROLE if i in role[k]]
        got.update(classes or ['unk'])
    if 'vil' in got and 'mil' in got:
        return 'mix'
    for k in ('vil', 'mil', 'monk', 'bld', 'unk'):
        if k in got and got <= {k, 'unk'}:
            return k
    return 'mix'


DEQUEUE_ORDER = 4          # SPECIAL order for cancelling a queued unit (calibration games, 2026-12-14); slot 0 on the building


LADDERS = {3: 'RM 1v1', 4: 'RM team', 13: 'EW 1v1', 14: 'EW team'}


def ladder_block(boards):
    """The replay's closing leaderboard block -> {id, name, players: [{n, rating, rank}]}, or None.

    Ratings are the ones each player brought INTO the game (checked over 111 games: the next game's rating moves
    with this one's result). A game played on another ladder lists that ladder next to 1v1 Random Map (3), so the
    ladder played is the other one. `number` counts players from 0; rank -1 means the game gave none."""
    if not boards:
        return None
    b = next((x for x in boards if x['id'] != 3), boards[0])
    players = [dict(n=x['number'] + 1, rating=x['rating'], rank=x['rank'] if x['rank'] > 0 else None)
               for x in b['players'] if x['rating'] > 0]
    return dict(id=b['id'], name=LADDERS.get(b['id'], f"ladder {b['id']}"), players=sorted(players, key=lambda x: x['n'])) if players else None


def claim_dequeue(queued, row, ids):
    """Mark a SPECIAL order-4 row as a dequeue and take one unit off the queue entry it most likely cancelled.

    queued: building id -> DE_QUEUE rows, oldest first. The replay does not say which entry was cancelled or how
    many units (slot is 0 in the calibration game, with one entry), so one unit comes off the most recent entry:
    an estimate. n is then queued net of cancels; n0 keeps the original. A building we never saw a queue for
    still counts as a dequeue.
    """
    row['dq'] = 1
    rows = queued.get(ids[0]) if ids else None
    if rows:
        q = rows[-1]
        q['n0'] = q.get('n0', q.get('n', 1))
        q['n'] = q.get('n', 1) - 1
        row['dq_unit'], row['dq_c'], row['dq_n'] = q.get('name'), q.get('c'), 1
        if q['n'] <= 0:
            rows.pop()


PAYLOAD = {
    'BUY': (('res', 'resource_id'), ('amt', 'amount')),
    'SELL': (('res', 'resource_id'), ('amt', 'amount')),
    'STANCE': (('stance', 'stance_id'),),
    'FORMATION': (('form', 'formation_id'),),
    'SPECIAL': (('order', 'order_id'), ('slot', 'slot_id'), ('target', 'target_id')),
    'GAME': (('cmd', 'command_id'), ('to', 'target_player_id'), ('mode', 'diplomacy_mode'), ('speed', 'speed'), ('arg', 'number')),
    'DE_TRIBUTE': (('food', 'food'), ('wood', 'wood'), ('gold', 'gold'), ('stone', 'stone'), ('to', 'target_player_id')),
    'DE_MULTI_GATHERPOINT': (('target', 'target_id'),),
    'WALL': (('x2', 'x_end'), ('y2', 'y_end')),
    'ORDER': (('target', 'target_id'),),
    'GATHER_POINT': (('target', 'target_id'),),
    'GUARD': (('target', 'target_id'),),
    'FOLLOW': (('target', 'target_id'),),
    'REPAIR': (('target', 'target_id'),),
    'UNGARRISON': (('target', 'target_id'),),
}


def pack_tiles(tiles, dim):
    """Little-endian uint16 (elevation << 12) | terrain id, or None when a value does not fit."""
    if dim > 256:
        return None, None
    raw = bytearray()
    seen, have = [], set()
    for tid, elev in tiles:
        if not (0 <= tid < 4096 and 0 <= elev < 16):
            return None, None
        raw += struct.pack('<H', (elev << 12) | tid)
        if tid not in have:
            have.add(tid)
            seen.append(dict(id=tid, name=name_of(TERR, tid)))
    return base64.b64encode(raw).decode('ascii'), seen


def unresolved(ev):
    """Ids the reference data could not name, by action: {'BUILD': {'#2556': 29}}. Empty when every id resolved."""
    out = {}
    for e in ev:
        n = e.get('name')
        if n and n.startswith('#'):
            out.setdefault(e['k'], collections.Counter())[n] += 1
    return {k: dict(v) for k, v in out.items()}


def extract(path):
    f = open(path, 'rb')
    eof = os.fstat(f.fileno()).st_size
    h = fast.header.parse(f)
    de = h['de']
    dim = h['map']['dimension']
    tiles = h['map']['tiles']
    tc = [terr_class(t[0]) for t in tiles]
    elev = [t[1] for t in tiles]

    dep = {p['number']: p for p in de['players'] if p['number'] > 0}
    players = []
    for p in h['players']:
        if p['number'] <= 0:
            continue
        d = dep.get(p['number'], {})
        players.append(dict(
            n=p['number'], name=dec(p['name']), civ=name_of(CIV, d.get('civilization_id')),
            start=[p['position']['x'], p['position']['y']],
            team=d.get('team_id'),
            profile_id=d['profile_id'] if d.get('profile_id', 0) > 0 else None,   # None: AI or not recorded
            objects=[dict(id=o['instance_id'], name=name_of(OBJ, o['object_id']),
                          x=o['position']['x'], y=o['position']['y'])
                     for o in p['objects']]))
    gaia = [dict(id=o['instance_id'], c=specs.GAIA_CLASS[o['object_id']], x=o['position']['x'], y=o['position']['y'])
            for p in h['players'] if p['number'] <= 0 for o in p['objects']
            if o['object_id'] != 285 and o['object_id'] in specs.GAIA_CLASS]
    gaia_cut = max(0, len(gaia) - 4000)
    gaia = gaia[:4000]

    # Unit-id roles, learned from the commands each id receives (used to classify DELETEs).
    # vil: anything that ever builds/walls/repairs (only villagers can) + starting villagers.
    # bld: anything that queues/researches/sets a gather point.  mil: army-only commands.
    role = {'vil': set(), 'bld': set(), 'mil': set(), 'monk': set()}
    start_units = {}                                     # instance id -> (player, name, x, y)
    for p in h['players']:
        for o in p['objects']:
            if o['object_id'] in specs.VILLAGER_OBJECT_IDS:
                role['vil'].add(o['instance_id'])
            if p['number'] > 0:
                start_units[o['instance_id']] = (p['number'], name_of(OBJ, o['object_id']), o['position']['x'], o['position']['y'])
    deletes = []                                         # (row, object id), classified after the pass
    queued = collections.defaultdict(list)               # building id -> DE_QUEUE rows, for dequeues
    # Relics: exact start positions from the header (gaia objects); orders that target them, from commands.
    relics = {o['instance_id']: dict(x=o['position']['x'], y=o['position']['y'], orders=[])
              for p in h['players'] for o in p['objects'] if o['object_id'] == 285}
    moves = []                                           # (t, p, ids, x, y) unit movement, for the vision model
    MOVE_KINDS = {'MOVE', 'ORDER', 'PATROL', 'DE_ATTACK_MOVE', 'ATTACK_GROUND', 'BUILD', 'WALL', 'REPAIR'}

    owner = h['metadata'].get('owner_id')
    fast.meta(f)
    ev, view, chats, boards = [], [], [], None
    t = 0
    last_view, last_view_t = None, -10**9
    while f.tell() < eof:
        op, pl = fast.operation(f)
        if op == Operation.SYNC:
            t += pl[0]
        elif op == Operation.VIEWLOCK:
            if (pl != last_view) and t - last_view_t >= 1000:
                view.append([t, pl[0], pl[1]]); last_view, last_view_t = pl, t
        elif op == Operation.POSTGAME:
            boards = pl.get('leaderboards') or boards
        elif op == Operation.CHAT:
            try:
                c = json.loads(pl)
                chats.append(chat_line(t, c))
            except Exception:
                pass
        elif op == Operation.ACTION:
            a, d = pl
            p = d.get('player_id')
            if p is None or p <= 0:
                continue
            row = dict(t=t, p=p, k=a.name)
            if 'x' in d and d['x'] is not None and d['x'] >= 0:
                row['x'] = round(d['x'], 1); row['y'] = round(d['y'], 1)
            if d.get('object_ids'):
                row['n'] = len(d['object_ids'])
            if a.name == 'BUILD':
                row['name'] = name_of(OBJ, d['building_id']); row['c'] = bcat(row['name'])
            elif a.name == 'DE_QUEUE':
                row['name'] = name_of(OBJ, d['unit_id']); row['c'] = ucat(row['name']); row['n'] = d.get('amount', 1)
            elif a.name == 'RESEARCH':
                row['name'] = name_of(TECH, d['technology_id']); row['c'] = specs.tech_cat(row['name'], UNIT_NAMES)
            elif a.name == 'TRIBUTE':
                row['amount'] = d.get('amount')
            elif a.name == 'WALL' and d.get('building_id') is not None:
                row['name'] = name_of(OBJ, d['building_id'])
            if a.name in PAYLOAD:
                attach(row, d, PAYLOAD[a.name])
            ids = d.get('object_ids') or []
            if a.name in ('BUILD', 'WALL', 'REPAIR'): role['vil'].update(ids)
            elif a.name in ('DE_QUEUE', 'RESEARCH', 'GATHER_POINT'): role['bld'].update(ids)
            elif a.name in ('PATROL', 'DE_ATTACK_MOVE', 'STANCE', 'FORMATION', 'ATTACK_GROUND'): role['mil'].update(ids)
            elif a.name == 'DELETE' and ids: deletes.append((row, ids[0]))
            if a.name == 'DE_QUEUE':
                for i in ids: queued[i].append(row)
            elif a.name == 'SPECIAL' and row.get('order') == DEQUEUE_ORDER:
                claim_dequeue(queued, row, ids)
            tid = d.get('target_id')
            if tid in relics:
                relics[tid]['orders'].append(dict(t=t, p=p, k=a.name, n=len(ids)))
                if a.name != 'GATHER_POINT': role['monk'].update(ids)
            if a.name in MOVE_KINDS and ids and 'x' in row:
                moves.append((t, p, ids, row['x'], row['y']))
            ev.append(row)

    ev = [e for e in ev if not (e['k'] == 'DE_QUEUE' and e.get('n', 1) <= 0)]     # queue entries fully cancelled
    # DELETE class: vil / bld / mil / unk. 'vil' is a lower bound (a villager that never built stays 'unk').
    for row, oid in deletes:
        row['c'] = next((k for k in ('vil', 'bld', 'mil') if oid in role[k]), 'unk')
    for row in ev:
        if row.get('ids'):
            row['role'] = command_role(row['ids'], role)

    # Age-ups come from system chat; keep only a strict Dark→Feudal→Castle→Imperial progression per player
    # (stray lobby/pre-game lines otherwise show up as e.g. "Imperial at 0:00"; no age can be researched in the
    # first minute, so earlier lines are ignored: tournament replays carry "Feudal" and "Castle" ones at 0.1 s).
    ORDER = ['Dark', 'Feudal', 'Castle', 'Imperial']
    ages, cur = [], {}
    for c in chats:
        age = c['t'] >= 60000 and age_of(c['msg'])
        if age and ORDER.index(age) == cur.get(c['p'], 0) + 1:
            cur[c['p']] = ORDER.index(age)
            ages.append(dict(t=c['t'], p=c['p'], age=age))
    resign = [e for e in ev if e['k'] == 'RESIGN']
    vision = vision_model(dim, players, start_units, ev, moves, role)
    tiles_b64, palette = pack_tiles(tiles, dim)

    out = dict(
        v=2,
        file=os.path.basename(path), game_name=dec(de.get('lobby')) or '', save_version=h['save_version'], dim=dim,
        map=dict(id=de['rms_map_id'], name=map_name(de)),
        speed=de['speed'], pop=de['population_limit'], recorder=owner, rated=de.get('rated'),
        duration=t, players=players, ages=ages,
        resign=[dict(t=e['t'], p=e['p']) for e in resign],
        terrain=tc, elev=elev, events=ev, view=view, vision=vision,
        relics=[dict(id=k, **v) for k, v in relics.items()],
        chat=[chat_out(c) for c in chats if c['typed'] and not age_of(c['msg'])],
        unresolved=unresolved(ev),
    )
    ladder = ladder_block(boards)
    if ladder:
        out['ladder'] = ladder
    if gaia:
        out['gaia'] = gaia
    if gaia_cut:
        out['gaia_cut'] = gaia_cut
    if tiles_b64:
        out['tiles'] = tiles_b64
        out['palette'] = palette
    return out


if __name__ == '__main__':
    src = sys.argv[1]
    m = extract(src)
    import library
    out = sys.argv[2] if len(sys.argv) > 2 else library.match_path('local', library.slugify(m, os.path.getmtime(src)))
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, 'w', encoding='utf-8') as fh:
        fh.write('window.MATCH = ' + json.dumps(m, separators=(',', ':')) + ';\n')
    c = collections.Counter(e['k'] for e in m['events'])
    print('wrote', os.path.abspath(out), os.path.getsize(out) // 1024, 'KB')
    print('players', [(p['n'], p['name'], p['civ'], p['start']) for p in m['players']])
    print('map', m['map'], 'dim', m['dim'], 'duration', m['duration'] / 1000, 's', 'events', len(m['events']), 'view', len(m['view']))
    print('ages', m['ages']); print('resign', m['resign']); print('actions', c.most_common(12))
