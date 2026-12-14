"""Cast-sheet measures: what a caster or coach reads off one side of a game, from commands only.

  measure(m, n) -> dict for player n of a match (the data in data/*/<slug>.js)

Everything here is a PROXY for something the replay does not store (resources, units alive, fights):
  quiet      stretches with no villager order: orders, not idle Town Centres (batches hide gaps)
  by10/15/20 villagers and army queued by that minute (None when the game ended earlier): orders, not units alive
  forward    first building placed nearer the enemy start than your own
  pressure   30 s windows with 3+ orders landing within 28 tiles of the enemy start: orders, not fights
  comp       what was queued (names from the queue commands), not what survived
Standard library only (this file also suits Pyodide).
"""
import math

STYLE = {   # unit name -> style; anything unlisted counts as "other" (mostly unique units)
    'cavalry': 'Scout Cavalry,Light Cavalry,Hussar,Knight,Cavalier,Paladin,Camel Scout,Camel Rider,Heavy Camel Rider,Imperial Camel Rider,'
               'Battle Elephant,Armored Elephant,Steppe Lancer,Tarkan,Cataphract,Magyar Huszar,Mameluke,Coustillier,Konnik,Keshik,'
               'Hei Guang Cavalry,Shrivamsha Rider,Leitis,Fire Lancer,Champi Scout,Eagle Scout,Eagle Warrior,Elite Eagle Warrior',
    'ranged': 'Archer,Crossbowman,Arbalester,Skirmisher,Elite Skirmisher,Hand Cannoneer,Cavalry Archer,Heavy Cavalry Archer,Mangudai,'
              'Camel Archer,Elephant Archer,Mounted Crossbowman,Chu Ko Nu,Longbowman,Composite Bowman,Plumed Archer,Janissary,'
              'Conquistador,Genitour,Kipchak,Fire Archer,Chakram Thrower,Arambai,Grenadier',
    'infantry': 'Militia,Man-at-Arms,Long Swordsman,Two-Handed Swordsman,Champion,Spearman,Pikeman,Halberdier,Samurai,Berserk,Jarl,'
                'Teutonic Knight,Woad Raider,Throwing Axeman,Huskarl,Serjeant,Obuch,Urumi Swordsman,Varangian Guard,Jian Swordsman,'
                'Sun Jian,Ghulam,Legionary,Gbeto',
    'siege': 'Mangonel,Onager,Siege Onager,Scorpion,Heavy Scorpion,Battering Ram,Capped Ram,Siege Ram,Trebuchet,Traction Trebuchet,'
             'Bombard Cannon,Petard,Rocket Cart,Ballista Elephant,Siege Tower,Armored Elephant Siege',
    'navy': 'Galley,War Galley,Galleon,Dromon,Hulk,Fire Galley,Fire Ship,Cannon Galleon,Demolition Raft,Demolition Ship,Longboat,Caravel,Turtle Ship',
}
STYLE_OF = {u: k for k, names in STYLE.items() for u in names.split(',')}
WALLS = ('Palisade Wall', 'Stone Wall', 'Fortified Wall', 'Palisade Gate', 'Gate')
DEFENCE = ('Watch Tower', 'Guard Tower', 'Keep', 'Outpost', 'Castle', 'Krepost', 'Donjon', 'Bombard Tower')
ZONE = 28                       # tiles, same radius flows.html uses for "toward the enemy"
QUIET_S = 40                    # a villager-order gap longer than this counts as quiet
CHECK = (10, 15, 20)            # minutes


def _min(t):
    return round(t / 60000, 2)


def _quiet(times, end_ms):
    """Gaps between villager orders (seconds), start of game to `end_ms`. Returns (longest, total, count)."""
    ts = [t for t in times if t <= end_ms]
    edges = [0] + ts + [end_ms]
    gaps = [(b - a) / 1000 for a, b in zip(edges, edges[1:])]
    q = [g for g in gaps if g > QUIET_S]
    return (round(max(gaps), 0) if gaps else 0), round(sum(q), 0), len(q)


def measure(m, n):
    me = next(p for p in m['players'] if p['n'] == n)
    opp = next(p for p in m['players'] if p['n'] != n)
    end = m['duration']
    mine = [e for e in m['events'] if e['p'] == n]
    ages = {a['age'][0]: _min(a['t']) for a in m['ages'] if a['p'] == n}

    vil = [e['t'] for e in mine for _ in range(e.get('n', 1)) if e['k'] == 'DE_QUEUE' and e.get('c') == 'vil']
    vil_orders = [e['t'] for e in mine if e['k'] == 'DE_QUEUE' and e.get('c') == 'vil']
    army = [e for e in mine if e['k'] == 'DE_QUEUE' and e.get('c') == 'mil']
    cum = lambda ts, mins: sum(1 for t in ts if t <= mins * 60000) if end >= mins * 60000 else None   # None: the game ended first
    army_t = [e['t'] for e in army for _ in range(e.get('n', 1))]

    # economy window: the first 15 minutes, or until the game ends
    win = min(end, 15 * 60000)
    longest, total, count = _quiet(vil_orders, win)

    # forward building: nearer the enemy start than home
    sx, sy = me['start']
    ox, oy = opp['start']
    d = lambda x, y, a, b: math.hypot(x - a, y - b)
    forward = next(({'t': _min(e['t']), 'name': e.get('name', '')} for e in mine
                    if e['k'] == 'BUILD' and 'x' in e and d(e['x'], e['y'], ox, oy) < d(e['x'], e['y'], sx, sy)
                    and e.get('name') not in ('Farm', 'House', 'Palisade Wall', 'Stone Wall', 'Fortified Wall')), None)
    first_mil = next((_min(e['t']) for e in mine if e['k'] == 'BUILD' and e.get('c') == 'mil'), None)
    mil_blds_15 = sum(1 for e in mine if e['k'] == 'BUILD' and e.get('c') == 'mil' and e['t'] <= 15 * 60000)

    # pressure: orders landing near the enemy start, 30 s bins
    bins = {}
    for e in mine:
        if e['k'] == 'ORDER' and 'x' in e and d(e['x'], e['y'], ox, oy) <= ZONE:
            bins[e['t'] // 30000] = bins.get(e['t'] // 30000, 0) + 1
    hot = sorted(b for b, c in bins.items() if c >= 3)
    wins = []                                            # merge adjacent hot bins into windows
    for b in hot:
        if wins and b - wins[-1][1] <= 1:
            wins[-1][1] = b
        else:
            wins.append([b, b])
    pressure = [{'from': _min(a * 30000), 'to': _min((z + 1) * 30000)} for a, z in wins]

    # what was queued
    names = {}
    for e in army:
        names[e.get('name', '?')] = names.get(e.get('name', '?'), 0) + e.get('n', 1)
    tot = sum(names.values()) or 1
    comp = [{'unit': k, 'n': v, 'share': round(v / tot, 2)} for k, v in sorted(names.items(), key=lambda kv: -kv[1])[:4]]

    # tech: when the economy and the smith were set going (orders, not finished research)
    res = [e for e in mine if e['k'] == 'RESEARCH']
    first_res = lambda name: next((_min(e['t']) for e in res if e.get('name') == name), None)
    cnt = lambda cat, mins: sum(1 for e in res if e.get('c') == cat and e['t'] <= mins * 60000)
    tech = {'loom_min': first_res('Loom'), 'wheelbarrow_min': first_res('Wheelbarrow'),
            'first_smith_min': next((_min(e['t']) for e in res if e.get('c') == 'smith'), None),
            'eco_by10': cnt('eco', 10), 'eco_by15': cnt('eco', 15), 'smith_by20': cnt('smith', 20), 'total': len(res)}
    blds = [e for e in mine if e['k'] == 'BUILD']
    houses15 = sum(1 for e in blds if e.get('name') == 'House' and e['t'] <= 15 * 60000)
    defence = sum(1 for e in blds if e.get('name') in DEFENCE)
    first_castle = next((_min(e['t']) for e in blds if e.get('name') == 'Castle'), None)
    walls = sum(1 for e in blds if e.get('name') in WALLS)
    style = {}
    for e in army:
        k = STYLE_OF.get(e.get('name', ''), 'other')
        style[k] = style.get(k, 0) + e.get('n', 1)
    style = {k: round(v / tot, 2) for k, v in sorted(style.items(), key=lambda kv: -kv[1])}

    return {
        'civ': me['civ'], 'ages': ages,
        'tech': tech, 'houses_by15': houses15, 'defence_buildings': defence, 'first_castle_min': first_castle, 'walls': walls,
        'style': style,
        'vil': {'total': len(vil), **{f'by{c}': cum(vil, c) for c in CHECK},
                'quiet_longest_s': longest, 'quiet_total_s': total, 'quiet_count': count},
        'army': {'total': len(army_t), **{f'by{c}': cum(army_t, c) for c in CHECK},
                 'types': len(names), 'comp': comp, 'units': dict(sorted(names.items(), key=lambda kv: -kv[1]))},
        'first_military_building_min': first_mil, 'military_buildings_by15': mil_blds_15,
        'forward': forward,
        'pressure': pressure[:12], 'pressure_minutes': round(sum(w['to'] - w['from'] for w in pressure), 1),
        'apm': round(len(mine) / (end / 60000), 1),
    }
