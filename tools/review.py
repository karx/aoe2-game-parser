"""The deep layer of a season report: everything derived from a player's games (season.json), in one dict.

  deep(games) -> dict   (also written to players/<handle>/deep.json by `season.py collect`)

Pure standard library. Deterministic (the permutation test is seeded). Every number here is a count or a
proxy over replay commands; see the caveats in skill/aoe2-hawkeye-report/personas.md.
"""
import datetime as dt, random, statistics as S
from collections import defaultdict

SESSION_GAP_MIN = 90                                     # a longer break starts a new session
PERMS = 4000


def wl(g):
    return g['result'] == 'win'


def rec(gs):
    return {'n': len(gs), 'w': sum(map(wl, gs))}


def at(g):
    return dt.datetime.strptime(g['date'], '%Y-%m-%d %H:%M')


def auc(wins, losses):
    """P(a random win scores higher than a random loss), ties half. 0.5 = no separation."""
    if not wins or not losses:
        return None
    s = sum((a > b) + 0.5 * (a == b) for a in wins for b in losses)
    return s / (len(wins) * len(losses))


def perm_p(wins, losses, rng):
    """Two-sided permutation p for |AUC - 0.5|."""
    obs = abs(auc(wins, losses) - 0.5)
    pool, k, hit = wins + losses, len(wins), 0
    for _ in range(PERMS):
        rng.shuffle(pool)
        if abs(auc(pool[:k], pool[k:]) - 0.5) >= obs - 1e-12:
            hit += 1
    return (hit + 1) / (PERMS + 1)


def first_pressure(side):
    return side['pressure'][0]['from'] if side['pressure'] else None


def signals(games):
    c = lambda g, who: g['cast'][who]
    diff = lambda f: (lambda g: None if f(c(g, 'me')) is None or f(c(g, 'opp')) is None else f(c(g, 'me')) - f(c(g, 'opp')))
    long_ = lambda g: g['min'] >= 20
    S_ = [
        ('Army queued by 15 min, minus opponent', diff(lambda x: x['army']['by15']), 'army'),
        ('Army queued by 20 min, minus opponent', diff(lambda x: x['army']['by20']), 'army'),
        ('Villagers queued by 10 min, minus opponent', diff(lambda x: x['vil']['by10']), 'economy'),
        ('Villagers queued by 15 min, minus opponent', diff(lambda x: x['vil']['by15']), 'economy'),
        ('Longest stretch with no villager order (s)', lambda g: c(g, 'me')['vil']['quiet_longest_s'], 'economy'),
        ('Minutes of pressure on the opponent', lambda g: c(g, 'me')['pressure_minutes'], 'pressure'),
        ('Minutes of pressure on you', lambda g: c(g, 'opp')['pressure_minutes'], 'pressure'),
        ('Pressure minutes, you minus them', lambda g: c(g, 'me')['pressure_minutes'] - c(g, 'opp')['pressure_minutes'], 'pressure'),
        ('Military buildings by 15 min', lambda g: c(g, 'me')['military_buildings_by15'], 'army'),
        ('Kinds of unit queued', lambda g: c(g, 'me')['army']['types'], 'army'),
        ('Castle click, minus opponent (min, lower is faster)', diff(lambda x: x['ages'].get('C')), 'age'),
        ('Feudal click, minus opponent (min, lower is faster)', diff(lambda x: x['ages'].get('F')), 'age'),
        ('Loom ordered at (min)', lambda g: c(g, 'me')['tech']['loom_min'], 'tech'),
        ('Eco upgrades ordered by 15 min', lambda g: c(g, 'me')['tech']['eco_by15'], 'tech'),
        ('Houses placed by 15 min', lambda g: c(g, 'me')['houses_by15'], 'economy'),
        ('Defence buildings placed', lambda g: c(g, 'me')['defence_buildings'], 'defence'),
        ('APM, you minus opponent', diff(lambda x: x['apm']), 'apm'),
    ]
    rng, out = random.Random(2026), []
    for name, f, group in S_:
        w = [f(g) for g in games if wl(g) and f(g) is not None]
        l = [f(g) for g in games if not wl(g) and f(g) is not None]
        if len(w) < 5 or len(l) < 5:
            out.append({'name': name, 'group': group, 'n_w': len(w), 'n_l': len(l), 'auc': None, 'p': None})
            continue
        a = auc(w, l)
        out.append({'name': name, 'group': group, 'n_w': len(w), 'n_l': len(l),
                    'med_w': round(S.median(w), 2), 'med_l': round(S.median(l), 2), 'auc': round(a, 3), 'p': round(perm_p(w, l, rng), 4)})
    out.sort(key=lambda r: -abs((r['auc'] or .5) - .5))
    return out


def sessions(games):
    out, cur, prev = [], [], None
    for g in sorted(games, key=lambda g: g['date']):
        t = at(g)
        if prev is not None and (t - prev).total_seconds() / 60 > SESSION_GAP_MIN + 0:
            out.append(cur)
            cur = []
        cur.append(g)
        prev = t + dt.timedelta(minutes=g['min'])        # the gap is measured from when the last game ended
    if cur:
        out.append(cur)
    return out


def streaks(games):
    best = {'win': (0, None), 'loss': (0, None)}
    run, kind, start = 0, None, None
    for g in games:
        k = g['result']
        if k == kind:
            run += 1
        else:
            kind, run, start = k, 1, g['date']
        if run > best[k][0]:
            best[k] = (run, start)
    cur = 0
    for g in reversed(games):
        if g['result'] == games[-1]['result']:
            cur += 1
        else:
            break
    return {'longest_win': {'n': best['win'][0], 'from': best['win'][1]}, 'longest_loss': {'n': best['loss'][0], 'from': best['loss'][1]},
            'current': {'kind': games[-1]['result'], 'n': cur}}


def table(games, key, top=8):
    t = defaultdict(list)
    for g in games:
        t[key(g)].append(g)
    rows = [{'k': k, **rec(v), 'min': round(S.mean(x['min'] for x in v), 1)} for k, v in t.items()]
    rows.sort(key=lambda r: (-r['n'], r['k']))
    return rows[:top]


def dominant(side):
    return next(iter(side['style']), 'other') if side['style'] else None


def picks(games):
    """A handful of games that tell the year. Each has a stated reason."""
    ids = {id(g): i for i, g in enumerate(games)}
    out, used = [], set()

    def add(g, why):
        if g is not None and id(g) not in used:
            used.add(id(g))
            out.append({'i': ids[id(g)], 'why': why})
    wins, losses = [g for g in games if wl(g)], [g for g in games if not wl(g)]
    add(max(games, key=lambda g: g['min']), 'The longest game of the year')
    add(max(losses, key=lambda g: g['min']) if losses else None, 'The longest loss')
    add(min(losses, key=lambda g: g['min']) if losses else None, 'The quickest loss')
    big = [g for g in wins if g['cast']['me']['army']['by20'] is not None and g['cast']['opp']['army']['by20'] is not None]
    add(max(big, key=lambda g: g['cast']['me']['army']['by20'] - g['cast']['opp']['army']['by20']) if big else None, 'The biggest army lead at 20 minutes in a win')
    ex = [g for g in wins if g['cast']['me']['pressure_minutes'] < g['cast']['opp']['pressure_minutes'] and g['min'] >= 20]
    add(max(ex, key=lambda g: g['cast']['opp']['pressure_minutes'] - g['cast']['me']['pressure_minutes']) if ex else None,
        'A win while the opponent applied more pressure: the exception to the rule')
    add(max(wins, key=lambda g: g['cast']['me']['pressure_minutes']) if wins else None, 'The most pressure you applied in a win')
    return out


def deep(games):
    games = sorted(games, key=lambda g: g['date'])
    n, w = len(games), sum(map(wl, games))
    ss = sessions(games)
    sess = []
    for s in ss:
        sess.append({'start': s[0]['date'], 'games': len(s), 'wins': sum(map(wl, s)), 'minutes': round(sum(g['min'] for g in s), 0),
                     'results': ''.join('W' if wl(g) else 'L' for g in s)})
    pos = defaultdict(list)
    for s in ss:
        for i, g in enumerate(s):
            pos[min(i + 1, 4)].append(g)
    after = {'after_win': [], 'after_loss': []}
    for s in ss:
        for a, b in zip(s, s[1:]):
            after['after_win' if wl(a) else 'after_loss'].append(b)
    hours = defaultdict(list)
    for g in games:
        h = at(g).hour
        hours['00-06' if h < 6 else '06-12' if h < 12 else '12-18' if h < 18 else '18-24'].append(g)
    days = defaultdict(list)
    for g in games:
        days[g['date'][:10]].append(g)
    busiest = max(days.items(), key=lambda kv: len(kv[1]))
    months = defaultdict(list)
    for g in games:
        months[g['date'][:7]].append(g)
    for_style = defaultdict(list)
    for g in games:
        for_style[dominant(g['cast']['me'])].append(g)
    vs_style = defaultdict(list)
    for g in games:
        vs_style[dominant(g['cast']['opp'])].append(g)
    half = n // 2
    mean_share = lambda gs, k: round(S.mean(g['cast']['me']['style'].get(k, 0) for g in gs), 2) if gs else None
    ev = [g for g in games if first_pressure(g['cast']['me']) is not None and g['min'] >= 20]
    long_games = [g for g in games if g['min'] >= 20]
    early = [g for g in long_games if (first_pressure(g['cast']['me']) or 999) <= 20]
    late = [g for g in long_games if (first_pressure(g['cast']['me']) or 999) > 20]
    ahead = lambda g: g['cast']['me']['pressure_minutes'] >= g['cast']['opp']['pressure_minutes']
    tempo = {'first_pressure_by_20_long': {'early': rec(early), 'late_or_none': rec(late)},
             'pressure_at_least_opponent': {'yes': rec([g for g in games if ahead(g)]), 'no': rec([g for g in games if not ahead(g)])},
             'castle_faster': rec([g for g in games if g['cast']['me']['ages'].get('C') and g['cast']['opp']['ages'].get('C') and g['cast']['me']['ages']['C'] < g['cast']['opp']['ages']['C']]),
             'castle_not_faster': rec([g for g in games if g['cast']['me']['ages'].get('C') and g['cast']['opp']['ages'].get('C') and g['cast']['me']['ages']['C'] >= g['cast']['opp']['ages']['C']]),
             'median_first_pressure_min': round(S.median([first_pressure(g['cast']['me']) for g in ev]), 1) if ev else None}
    tech = {k: round(S.median([g['cast']['me']['tech'][k] for g in games if g['cast']['me']['tech'][k] is not None]), 1)
            for k in ('loom_min', 'wheelbarrow_min', 'first_smith_min', 'eco_by15')
            if any(g['cast']['me']['tech'][k] is not None for g in games)}
    return {
        'overview': {'games': n, 'wins': w, 'hours': round(sum(g['min'] for g in games) / 60, 1),
                     'median_min': round(S.median(g['min'] for g in games), 1), 'busiest_day': {'date': busiest[0], **rec(busiest[1])},
                     'streaks': streaks(games), 'first': games[0]['date'][:10], 'last': games[-1]['date'][:10]},
        'months': [{'k': k, **rec(v)} for k, v in sorted(months.items())],
        'sessions': sess, 'by_position': {str(k): rec(v) for k, v in sorted(pos.items())}, 'after': {k: rec(v) for k, v in after.items()},
        'time_of_day': {k: rec(v) for k, v in sorted(hours.items())},
        'length': {'under_15': rec([g for g in games if g['min'] < 15]), '15_to_30': rec([g for g in games if 15 <= g['min'] < 30]),
                   '30_plus': rec([g for g in games if g['min'] >= 30])},
        'own_civ': table(games, lambda g: g['me']['civ']), 'opp_civ': table(games, lambda g: g['opp']['civ']), 'map': table(games, lambda g: g['map']),
        'style': {'by_dominant': {str(k): rec(v) for k, v in for_style.items()}, 'opp_dominant': {str(k): rec(v) for k, v in vs_style.items()},
                  'first_half': {k: mean_share(games[:half], k) for k in ('cavalry', 'ranged', 'infantry', 'siege')},
                  'second_half': {k: mean_share(games[half:], k) for k in ('cavalry', 'ranged', 'infantry', 'siege')}},
        'tempo': tempo, 'tech_median': tech, 'signals': signals(games), 'picks': picks(games),
        'form': {'last4': rec(games[-4:]), 'last10': rec(games[-10:]), 'previous10': rec(games[-20:-10])},
        'half': {'first': rec(games[:half]), 'second': rec(games[half:])},
    }
