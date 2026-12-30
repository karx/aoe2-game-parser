/* Stats rails on the library: a ladder-rating sparkline (left) and a KPI strip (right) for one player.
   Everything comes from parsed replays already in the library: civ, map, result, date and, when the replay has it, the
   rating each player brought into it (players[i].rating = {ladder id: rating}; see ladder_block in tools/extract.py). Nothing is fetched.
   A game without a rating is a gap, never an estimate. Results, streaks and ratings sit behind the spoiler wall.
   Pure functions at the top (also run by node tests); the page glue below. */
(function (root) {
  const RANGES = [['90d', '90 days', 90], ['1y', '1 year', 365], ['2y', '2 years', 730], ['5y', '5 years', 1826], ['all', 'all time', null]];
  const LADDERS = { 3: 'Random Map 1v1', 4: 'Random Map team', 13: 'Empire Wars 1v1', 14: 'Empire Wars team' };
  const DAY = 864e5, MIN_BEST = 3;

  /* ---------- pure ---------- */
  /** "YYYY-MM-DD HH:MM" (the library's local date) as a sortable number; NaN when it is not one. */
  function ts(date) {
    const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d))?/.exec(date || '');
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : NaN;
  }
  /** Now on the same naive clock as ts(). */
  const nowTs = (d = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes());
  const keyOf = p => (p.profile_id ? 'p:' + p.profile_id : 'n:' + p.name);

  /** Everyone in the library, most games first. rec: games they recorded; own: of those, your own (local or uploaded). */
  function subjects(items) {
    const by = new Map();
    items.forEach(it => (it.g.players || []).forEach((p, i) => {
      const k = keyOf(p);
      if (!by.has(k)) by.set(k, { key: k, name: p.name, n: 0, rec: 0, own: 0, last: '' });
      const s = by.get(k);
      s.n++; if (i === 0) { s.rec++; if (it.src !== 'showcase') s.own++; }
      if ((it.g.date || '') >= s.last) { s.last = it.g.date || ''; s.name = p.name; }   // the newest name a profile used
    }));
    return [...by.values()].sort((a, b) => b.own - a.own || b.rec - a.rec || b.n - a.n || a.name.localeCompare(b.name));
  }
  /** Whose stats to show first: whoever recorded most of your own games, else most recorded overall. */
  const pickSubject = items => (subjects(items)[0] || null);

  /** One player's games, oldest first, from their side. result: win | loss | unknown (a replay only knows resigns). */
  function gamesFor(items, key) {
    const out = [];
    items.forEach(it => {
      const ps = it.g.players || [], i = ps.findIndex(p => keyOf(p) === key);
      if (i < 0) return;
      const me = ps[i], opp = ps[1 - i] || {}, r = it.g.result;
      const result = r === 'win' || r === 'loss' ? (i === 0 ? r : r === 'win' ? 'loss' : 'win') : 'unknown';
      out.push({ t: ts(it.g.date), date: it.g.date || '', map: it.g.map || '', civ: me.civ || '', oppCiv: opp.civ || '', result,
        rating: me.rating && typeof me.rating === 'object' ? me.rating : null, src: it.src, event: it.g.event || null, up: !!it.up });
    });
    return out.filter(g => !Number.isNaN(g.t)).sort((a, b) => a.t - b.t);
  }

  /** The ladder this player has most ratings on (string id), or null. */
  function ladderOf(games) {
    const n = new Map();
    games.forEach(g => g.rating && Object.keys(g.rating).forEach(id => { if (Number.isFinite(g.rating[id])) n.set(id, (n.get(id) || 0) + 1); }));
    return [...n.entries()].sort((a, b) => b[1] - a[1] || +a[0] - +b[0]).map(e => e[0])[0] || null;
  }

  /** Rating points in a window. gaps: games in the window whose replay has no rating at all (a game on another ladder is not a gap). */
  function series(games, range, now, ladder) {
    const r = RANGES.find(x => x[0] === range) || RANGES[0];
    const from = r[2] === null ? (games.length ? games[0].t : now) : now - r[2] * DAY;
    const within = games.filter(g => g.t >= from && g.t <= now + DAY);
    const points = ladder ? within.filter(g => g.rating && Number.isFinite(g.rating[ladder])).map(g => ({ t: g.t, v: g.rating[ladder], date: g.date, civ: g.civ, result: g.result })) : [];
    const vals = points.map(p => p.v);
    return { range: r[0], label: r[1], from, to: Math.max(now, within.length ? within[within.length - 1].t : now), games: within.length, gaps: within.filter(g => !g.rating || (ladder && !Object.values(g.rating).some(Number.isFinite))).length, points,
      min: vals.length ? Math.min(...vals) : null, max: vals.length ? Math.max(...vals) : null,
      latest: vals.length ? vals[vals.length - 1] : null, change: vals.length > 1 ? vals[vals.length - 1] - vals[0] : null };
  }

  function top(list, minN = 1) {
    const by = new Map();
    list.forEach(([k, t]) => { if (!k) return; const e = by.get(k) || { name: k, n: 0, last: -Infinity }; e.n++; e.last = Math.max(e.last, t); by.set(k, e); });
    return [...by.values()].filter(e => e.n >= minN).sort((a, b) => b.n - a.n || b.last - a.last || a.name.localeCompare(b.name))[0] || null;
  }

  /** Top-level numbers for one player's games (oldest first). Unknown results count as games, not as wins or losses,
      and do not break or extend a streak. */
  function kpis(games, now, minBest = MIN_BEST) {
    const known = games.filter(g => g.result !== 'unknown');
    const wins = known.filter(g => g.result === 'win').length, losses = known.length - wins;
    let cur = { kind: null, n: 0 };
    for (let i = known.length - 1; i >= 0; i--) {
      if (!cur.kind) cur = { kind: known[i].result, n: 1 };
      else if (known[i].result === cur.kind) cur.n++;
      else break;
    }
    let longest = 0, run = 0;
    known.forEach(g => { run = g.result === 'win' ? run + 1 : 0; longest = Math.max(longest, run); });
    const civs = new Map();
    known.forEach(g => { if (!g.civ) return; const c = civs.get(g.civ) || { name: g.civ, n: 0, w: 0 }; c.n++; if (g.result === 'win') c.w++; civs.set(g.civ, c); });
    const best = [...civs.values()].filter(c => c.n >= minBest).map(c => ({ ...c, rate: c.w / c.n })).sort((a, b) => b.rate - a.rate || b.n - a.n || a.name.localeCompare(b.name))[0] || null;
    const last = games.length ? games[games.length - 1] : null;
    return {
      total: games.length, wins, losses, unknown: games.length - known.length,
      winRate: known.length ? wins / known.length : null,
      winStreak: cur.kind === 'win' ? cur.n : 0, lossStreak: cur.kind === 'loss' ? cur.n : 0, longestWin: longest,
      mostCiv: top(games.map(g => [g.civ, g.t])), mostMap: top(games.map(g => [g.map, g.t])), mostFaced: top(games.map(g => [g.oppCiv, g.t])),
      bestCiv: best, minBest, last: last ? last.date : null, last30: games.filter(g => g.t > now - 30 * DAY).length,
    };
  }

  const api = { RANGES, MIN_BEST, ts, nowTs, keyOf, subjects, pickSubject, gamesFor, ladderOf, series, kpis };
  if (typeof document === 'undefined') { root.HKStats = api; if (typeof module !== 'undefined') module.exports = api; return; }

  /* ---------- page ---------- */
  const SVG = 'http://www.w3.org/2000/svg';
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sv = (tag, attrs) => { const e = document.createElementNS(SVG, tag); Object.entries(attrs || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  const games_ = n => n + (n === 1 ? ' game' : ' games');
  const pct = x => (x === null ? '—' : Math.round(x * 100) + '%');
  const S = { items: [], subject: null, range: '90d', ladder: null, sig: '', left: null, right: null };

  // results of games you would not see yet (showcase, events) keep the whole block behind one Reveal
  const spoilCtx = games => (games.some(g => g.src === 'showcase' || g.event) ? { group: 'showcase', event: null } : { group: g0(games), event: null });
  const g0 = games => (games.length && games.every(g => g.up) ? 'upload' : 'mine');

  function spark(s) {
    const W = 232, H = 84, L = 30, R = 6, T = 8, B = 16;
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', role: 'img', class: 'spark',
      'aria-label': `Ladder rating, ${s.label}: ${s.points.length} games with a rating, from ${s.min} to ${s.max}` });
    const span = Math.max(1, s.to - s.from), lo = s.min === s.max ? s.min - 10 : s.min, hi = s.min === s.max ? s.max + 10 : s.max;
    const x = t => L + (W - L - R) * (t - s.from) / span, y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
    svg.append(sv('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'ax' }));
    [[hi, T + 3], [lo, H - B]].forEach(([v, yy]) => { const t = sv('text', { x: L - 4, y: yy, 'text-anchor': 'end' }); t.textContent = String(v); svg.append(t); });
    const d0 = sv('text', { x: L, y: H - 3 }); d0.textContent = new Date(s.from).toISOString().slice(0, 10); svg.append(d0);
    const d1 = sv('text', { x: W - R, y: H - 3, 'text-anchor': 'end' }); d1.textContent = new Date(s.to).toISOString().slice(0, 10); svg.append(d1);
    if (s.points.length > 1) svg.append(sv('polyline', { points: s.points.map(p => `${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' '), class: 'ln' }));
    s.points.forEach(p => {
      const c = sv('circle', { cx: x(p.t).toFixed(1), cy: y(p.v).toFixed(1), r: 2.2, class: 'pt ' + p.result });
      const tt = sv('title'); tt.textContent = `${p.date} · ${p.v} · ${p.civ}${p.result === 'unknown' ? '' : ' · ' + p.result}`; c.append(tt); svg.append(c);
    });
    return svg;
  }

  function leftRail(games, ctx, key) {
    const box = el('section', 'card railcard'); box.setAttribute('aria-labelledby', 'hRating');
    box.append(el('h2', '', 'Ladder rating')); box.firstChild.id = 'hRating';
    const tabs = el('div', 'ranges'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'time range');
    RANGES.forEach(([id, label]) => {
      const b = el('button', id === S.range ? 'on' : '', id === 'all' ? 'all' : id); b.type = 'button';
      b.setAttribute('aria-pressed', String(id === S.range)); b.title = label;
      b.onclick = () => { S.range = id; draw(true); };
      tabs.append(b);
    });
    box.append(tabs);
    const played = [...new Set(games.flatMap(g => Object.keys(g.rating || {})))].sort((a, b) => +a - +b);
    const ladder = played.includes(S.ladder) ? S.ladder : ladderOf(games), s = series(games, S.range, nowTs(), ladder);
    if (played.length > 1) {                                       // each ladder has its own rating: never on one line
      const lt = el('div', 'ranges'); lt.setAttribute('role', 'group'); lt.setAttribute('aria-label', 'ladder');
      played.forEach(id => { const b = el('button', id === ladder ? 'on' : '', LADDERS[id] || 'ladder ' + id); b.type = 'button'; b.setAttribute('aria-pressed', String(id === ladder)); b.onclick = () => { S.ladder = id; draw(true); }; lt.append(b); });
      box.append(lt);
    }
    const body = el('div', 'sparkBody');
    if (!games.length) body.append(el('p', 'dim', 'No games for this player yet.'));
    else if (!s.games) body.append(el('p', 'dim', `No games in the last ${s.label}.`));
    else if (!s.points.length) {
      body.append(el('p', 'empty0', 'Rating not in replay data'),
        el('p', 'dim', `None of the ${s.games} game${s.games === 1 ? '' : 's'} in this range carries one.` + ' DE writes the ladder rating into a replay’s postgame block (save 26.16 and newer); older replays and games parsed before this version have none. Re-parse to pick it up.'));
    } else {
      body.append(HKSpoil.slot({ ctx, key, label: 'rating chart', make: () => {
        const w = el('div');
        w.append(spark(s));
        const line = el('p', 'sparkMeta');
        line.append(el('span', 'dim', `${LADDERS[ladder] || 'ladder ' + ladder} · `), el('b', '', String(s.latest)), el('span', 'dim', ' into the latest game'));
        if (s.change !== null) line.append(el('span', 'dim', ' · '), el('b', '', (s.change > 0 ? '+' : '') + s.change), el('span', 'dim', ' in range'));
        line.append(el('span', 'dim', ` · ${s.min}–${s.max}`));
        w.append(line);
        return w;
      } }));
      if (s.gaps) body.append(el('p', 'dim', `${s.gaps} game${s.gaps === 1 ? '' : 's'} in range without a rating in the replay (not drawn).`));
    }
    box.append(body, el('p', 'dim small', 'Read from each replay. Nothing is fetched.'));
    return box;
  }

  function kv(label, value, sub) {
    const d = el('div', 'kpi'); d.append(el('span', 'k', label), el('b', 'v', value)); if (sub) d.append(el('span', 'dim s', sub)); return d;
  }

  function rightRail(games, ctx, key) {
    const k = kpis(games, nowTs());
    const box = el('section', 'card railcard'); box.setAttribute('aria-labelledby', 'hKpi');
    box.append(el('h2', '', 'At a glance')); box.firstChild.id = 'hKpi';
    if (!games.length) { box.append(el('p', 'dim', 'No games for this player yet.')); return box; }
    const grid = el('div', 'kpis');
    grid.append(kv('games', String(k.total), k.last30 ? `${k.last30} in 30 days` : null),
      kv('most played civ', k.mostCiv ? k.mostCiv.name : '—', k.mostCiv ? games_(k.mostCiv.n) : null),
      kv('most played map', k.mostMap ? k.mostMap.name : '—', k.mostMap ? games_(k.mostMap.n) : null),
      kv('most faced civ', k.mostFaced ? k.mostFaced.name : '—', k.mostFaced ? games_(k.mostFaced.n) : null),
      kv('last played', k.last || '—'));
    box.append(grid);
    box.append(el('h3', '', 'Results'));
    box.append(HKSpoil.slot({ ctx, key, label: 'results summary', make: () => {
      const g = el('div', 'kpis');
      g.append(kv('win rate', pct(k.winRate), `${k.wins}–${k.losses}` + (k.unknown ? ` · ${k.unknown} unknown` : '')),
        kv('win streak', String(k.winStreak), 'current'), kv('losing streak', String(k.lossStreak), 'current'),
        kv('longest win streak', String(k.longestWin)),
        kv('best civ', k.bestCiv ? k.bestCiv.name : '—', k.bestCiv ? `${pct(k.bestCiv.rate)} of ${k.bestCiv.n}` : `needs ${k.minBest}+ games`));
      return g;
    } }));
    box.append(el('p', 'dim small', 'Result = who resigned; games without one count as unknown and skip streaks.'));
    return box;
  }

  function draw(force) {
    if (!S.left || !S.right) return;
    const subs = subjects(S.items);
    if (!S.subject || !subs.some(s => s.key === S.subject)) S.subject = subs.length ? subs[0].key : null;
    const sig = `${S.items.length}|${S.items.map(it => it.g.slug).join(',')}|${S.subject}|${S.range}`;
    if (!force && sig === S.sig) return;
    S.sig = sig;
    // the rails are about you: with only showcase games there is nobody to show
    const mine = subs.some(s => s.own > 0);
    [S.left, S.right].forEach(r => { r.hidden = !mine; }); document.getElementById('frame').classList.toggle('rails', mine); document.getElementById('railSlot').hidden = !mine;
    if (!mine) return;
    const games = S.subject ? gamesFor(S.items, S.subject) : [], ctx = spoilCtx(games), key = 'stats:' + S.subject;
    const pick = el('div', 'who');
    if (subs.length) {
      const id = 'statsWho', lab = el('label', 'lbl', 'player'), sel = el('select'); lab.htmlFor = id; sel.id = id;
      subs.filter((s, i) => s.n >= 2 || i === 0).forEach(s => { const o = el('option', '', `${s.name} · ${s.n}`); o.value = s.key; o.selected = s.key === S.subject; sel.append(o); });
      sel.onchange = () => { S.subject = sel.value; draw(true); };
      pick.append(lab, sel);
    }
    S.left.replaceChildren(pick, leftRail(games, ctx, key));
    S.right.replaceChildren(rightRail(games, ctx, key));
  }

  /** items: [{g, up, src}] as the library lists them. */
  function render(items) { S.items = items || []; draw(false); }
  function mount(left, right) { S.left = left; S.right = right; draw(true); }

  root.HKStats = Object.assign({}, api, { render, mount });
})(typeof window !== 'undefined' ? window : globalThis);
