/* Spatial and habit analysis over a match's commands. Pure functions: no DOM, no globals, so `npm test` runs them.
   Everything here is derived from commands the replay holds, so each number is a proxy and the pages must say so:
   the replay has no stockpiles, no unit positions and no zoom. Times are ms of game time, positions are tiles.
   Exposes window.HKAnalysis (browser) / module.exports (node). */
(function (root) {
  const ORDER_KINDS = new Set(['MOVE', 'ORDER', 'PATROL', 'DE_ATTACK_MOVE', 'ATTACK_GROUND', 'GROUP_MULTI_WAYPOINTS', 'ADD_WAYPOINT']);
  const LOT = 100;                                          // one market lot (amt 1 = a plain click; shift-click = 5)
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  /** Market clicks grouped into sessions: same player, market, direction and resource, clicks within `gap` ms.
   *  units = lots * 100: what the clicks asked for, not what the stockpile held. */
  function tradeSessions(events, gap = 4000) {
    const open = new Map(), out = [];
    events.forEach(e => {
      if ((e.k !== 'BUY' && e.k !== 'SELL') || e.res == null) return;
      const market = (e.ids && e.ids[0]) ?? null, key = [e.p, e.k, e.res, market].join('|');
      const lots = e.amt > 0 ? e.amt : 1, cur = open.get(key);
      if (cur && e.t - cur.t1 <= gap) { cur.t1 = e.t; cur.clicks++; cur.lots += lots; }
      else { const s = { p: e.p, k: e.k, res: e.res, market, t0: e.t, t1: e.t, clicks: 1, lots }; open.set(key, s); out.push(s); }
    });
    out.forEach(s => { s.units = s.lots * LOT; });
    return out;
  }

  /** Gaia start marks grouped into patches (same class, each within `link` tiles of another). `starts`: [{n, x, y}]
   *  adds the distance from each player's start. Wood is not here: the replay header lists no trees. */
  function gaiaPatches(gaia, starts = [], link = 5) {
    const byClass = new Map();
    (gaia || []).forEach(g => { if (!byClass.has(g.c)) byClass.set(g.c, []); byClass.get(g.c).push(g); });
    const out = [];
    byClass.forEach((list, c) => {
      const parent = list.map((_, i) => i);
      const find = i => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
      const cell = new Map(), key = (x, y) => x + ',' + y;
      list.forEach((g, i) => { const k = key(Math.floor(g.x / link), Math.floor(g.y / link)); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); });
      list.forEach((g, i) => {
        const cx = Math.floor(g.x / link), cy = Math.floor(g.y / link);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) (cell.get(key(cx + dx, cy + dy)) || []).forEach(j => {
          if (j !== i && dist(g.x, g.y, list[j].x, list[j].y) <= link) parent[find(i)] = find(j);
        });
      });
      const groups = new Map();
      list.forEach((g, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(g); });
      groups.forEach(members => {
        const x = members.reduce((s, g) => s + g.x, 0) / members.length, y = members.reduce((s, g) => s + g.y, 0) / members.length;
        const d = {}; starts.forEach(s => { d[s.n] = Math.round(dist(x, y, s.x, s.y) * 10) / 10; });
        out.push({ c, n: members.length, ids: members.map(g => g.id), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
          r: Math.round(Math.max(...members.map(g => dist(g.x, g.y, x, y))) * 10) / 10, d });
      });
    });
    return out.sort((a, b) => a.c.localeCompare(b.c) || b.n - a.n);
  }

  /** Standard size of one mine on a normal map; a scenario or a map script can change it, so it is shown as "about". */
  const STD_AMOUNT = { gold: 800, stone: 350 };
  const USE_KINDS = new Set(['ORDER', 'GATHER_POINT', 'DE_MULTI_GATHERPOINT']);

  // the building that works a kind of patch: villagers who build one beside it then gather there with no order aimed at the mine
  const CAMP = { gold: ['Mining Camp'], stone: ['Mining Camp'], food: ['Mill', 'Dock'] };
  const CAMP_REACH = 5;                                    // tiles from the edge of the patch

  /** Who put work into each patch, and when first: a unit or a rally point aimed at one of its objects, or a camp (Mining Camp for
   *  gold and stone, Mill or Dock for berries and fish) placed beside it. A lower bound: auto-gathering after a camp is not a command.
   *  Adds `use` = {first: ms|null, by: player|null, orders: {player: count}, used: objects ordered, camp: ms|null}. */
  function patchUse(patches, events) {
    const of = new Map();
    patches.forEach((p, i) => { p.use = { first: null, by: null, orders: {}, used: 0, camp: null, _ids: new Set() }; p.ids.forEach(id => of.set(id, i)); });
    const take = (u, e) => { if (u.first === null) { u.first = e.t; u.by = e.p; } };
    events.forEach(e => {
      if (e.k === 'BUILD' && e.x !== undefined) {
        patches.forEach(p => { const names = CAMP[p.c];
          if (names && names.includes(e.name) && dist(e.x, e.y, p.x, p.y) <= p.r + CAMP_REACH) { take(p.use, e); if (p.use.camp === null) p.use.camp = e.t; } });
        return;
      }
      if (!USE_KINDS.has(e.k) || e.target == null || !of.has(e.target)) return;
      const u = patches[of.get(e.target)].use;
      take(u, e);
      u.orders[e.p] = (u.orders[e.p] || 0) + 1; u._ids.add(e.target);
    });
    patches.forEach(p => { p.use.used = p.use._ids.size; delete p.use._ids; });
    return patches;
  }

  /** Forests from the terrain grid (class 1, row-major y * dim + x): connected tiles (diagonals count) of at least `min` tiles.
   *  size is in tiles, not trees: the replay does not say how many trees stand there or how much wood they hold. */
  function forestPatches(terrain, dim, starts = [], min = 12) {
    const seen = new Uint8Array(dim * dim), out = [];
    for (let s = 0; s < terrain.length; s++) {
      if (terrain[s] !== 1 || seen[s]) continue;
      const stack = [s], tiles = []; seen[s] = 1;
      while (stack.length) {
        const i = stack.pop(), x = i % dim, y = (i - x) / dim; tiles.push(i);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          const nx = x + dx, ny = y + dy, j = ny * dim + nx;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < dim && ny < dim && terrain[j] === 1 && !seen[j]) { seen[j] = 1; stack.push(j); }
        }
      }
      if (tiles.length < min) continue;
      const x = tiles.reduce((a, i) => a + (i % dim) + .5, 0) / tiles.length, y = tiles.reduce((a, i) => a + Math.floor(i / dim) + .5, 0) / tiles.length;
      const d = {}; starts.forEach(p => { d[p.n] = Math.round(dist(x, y, p.x, p.y) * 10) / 10; });
      out.push({ n: tiles.length, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, d });
    }
    return out.sort((a, b) => b.n - a.n);
  }

  /** The camera as held intervals: each sample [t, x, y] is held until the next one (the last until `end`). */
  function cameraHolds(view, end) {
    return (view || []).map((v, i) => ({ t0: v[0], t1: i + 1 < view.length ? view[i + 1][0] : Math.max(end, v[0]), x: v[1], y: v[2] }));
  }
  /** Time (ms) the camera centre spent within `r` tiles of a point, inside [t0, t1]. */
  function dwellNear(holds, x, y, r, t0, t1) {
    let ms = 0;
    holds.forEach(h => { if (dist(h.x, h.y, x, y) <= r) ms += Math.max(0, Math.min(h.t1, t1) - Math.max(h.t0, t0)); });
    return ms;
  }
  /** First time inside [t0, t1] the camera centre was within `r` tiles of a point, or null. */
  function firstVisit(holds, x, y, r, t0, t1) {
    for (const h of holds) {
      if (h.t1 <= t0) continue;
      if (h.t0 > t1) break;
      if (dist(h.x, h.y, x, y) <= r) return Math.max(h.t0, t0);
    }
    return null;
  }

  /** Enemy orders that landed near your buildings, merged into contacts (gap <= `merge` ms, within `spread` tiles of the
   *  contact's first order). Proxy: an order near a building, not a confirmed fight, raid or loss. */
  function contacts(events, me, enemy, opts = {}) {
    const near = opts.near ?? 10, merge = opts.merge ?? 30000, spread = opts.spread ?? 12;
    const blds = events.filter(e => e.p === me && e.k === 'BUILD' && e.x !== undefined);
    const out = [];
    events.forEach(e => {
      if (e.p !== enemy || !ORDER_KINDS.has(e.k) || e.x === undefined) return;
      let best = null, bd = near;
      for (const b of blds) { if (b.t > e.t) break; const d = dist(e.x, e.y, b.x, b.y); if (d <= bd) { bd = d; best = b; } }
      if (!best) return;
      const last = out[out.length - 1];
      if (last && e.t - last.t1 <= merge && dist(e.x, e.y, last.x, last.y) <= spread) { last.t1 = e.t; last.n++; }
      else out.push({ t0: e.t, t1: e.t, x: e.x, y: e.y, n: 1, building: best.name || null });
    });
    return out;
  }

  /** For each contact: did the recorder's camera get there? `radius` is the assumed half-width of what the screen shows
   *  (the replay holds no zoom or screen size). watching = the camera was already there when it began; reacted = it arrived
   *  within `within` ms; late = later, but inside `window` ms after the contact ended; missed = not there by then. */
  function reactions(list, view, end, opts = {}) {
    const radius = opts.radius ?? 14, within = opts.within ?? 15000, win = opts.window ?? 60000, holds = cameraHolds(view, end);
    return list.map(c => {
      const watching = firstVisit(holds, c.x, c.y, radius, c.t0, c.t0) !== null;
      const seen = firstVisit(holds, c.x, c.y, radius, c.t0, Math.min(end, c.t1 + win));
      const delay = seen === null ? null : seen - c.t0;
      const status = watching ? 'watching' : delay === null ? 'missed' : delay <= within ? 'reacted' : 'late';
      return { ...c, status, delay, seen: seen !== null };
    });
  }

  /** The map cut into square cells: how long the camera sat in each, and how many contacts happened there.
   *  Cells with a lot of dwell and no contact were watched for nothing; cells with contacts and little dwell were left alone
   *  when something was going on. A proxy: the camera centre stands in for everything on screen. */
  function attention(holds, list, dim, cell = 10) {
    const n = Math.ceil(dim / cell), cells = new Map();
    const at = (x, y) => { const cx = Math.min(n - 1, Math.max(0, Math.floor(x / cell))), cy = Math.min(n - 1, Math.max(0, Math.floor(y / cell))), k = cy * n + cx;
      if (!cells.has(k)) cells.set(k, { cx, cy, x: cx * cell + cell / 2, y: cy * cell + cell / 2, dwell: 0, contacts: 0 }); return cells.get(k); };
    holds.forEach(h => { at(h.x, h.y).dwell += Math.max(0, h.t1 - h.t0); });
    list.forEach(c => { at(c.x, c.y).contacts++; });
    return [...cells.values()];
  }

  /** Command mix for one player: kinds ordered by total, and per-bin counts. */
  function mix(events, p, bin = 60000) {
    const totals = {}, bins = [];
    events.forEach(e => {
      if (e.p !== p) return;
      totals[e.k] = (totals[e.k] || 0) + 1;
      const b = Math.floor(e.t / bin);
      (bins[b] = bins[b] || {})[e.k] = ((bins[b] || {})[e.k] || 0) + 1;
    });
    for (let i = 0; i < bins.length; i++) bins[i] = bins[i] || {};
    return { kinds: Object.keys(totals).sort((a, b) => totals[b] - totals[a]), totals, bins, bin };
  }
  /** How many units a command was given to (the `n` of move, order, patrol and similar commands), in buckets. */
  function selectionSizes(events, p) {
    const out = { '1': 0, '2-5': 0, '6-20': 0, '21+': 0 };
    events.forEach(e => {
      if (e.p !== p || !ORDER_KINDS.has(e.k)) return;
      const n = e.n || 1;
      out[n === 1 ? '1' : n <= 5 ? '2-5' : n <= 20 ? '6-20' : '21+']++;
    });
    return out;
  }
  /** Gaps (ms) between one building's consecutive villager queue clicks. A long gap is a proxy for an idle Town Center:
   *  a queue can run for many seconds on one click, so read it with the batch size. */
  function queueGaps(events, p) {
    const last = new Map(), out = [];
    events.forEach(e => {
      if (e.p !== p || e.k !== 'DE_QUEUE' || e.c !== 'vil') return;
      const b = (e.ids && e.ids[0]) ?? 0;
      if (last.has(b)) out.push({ t: e.t, gap: e.t - last.get(b), building: b });
      last.set(b, e.t);
    });
    return out;
  }

  // ---- hands: which clicks changed anything, and the shape of the flow
  const REPEATABLE = new Set(['MOVE', 'ORDER', 'PATROL', 'DE_ATTACK_MOVE', 'ATTACK_GROUND', 'GATHER_POINT', 'STANCE', 'STOP']);
  const overlap = (a, b) => !a || !b || a.some(id => b.includes(id));
  const sameSpot = (a, b) => (a.target != null && a.target === b.target) || (a.x !== undefined && b.x !== undefined && dist(a.x, a.y, b.x, b.y) <= 1.5);

  /** Sorts one player's commands into: effective (the rest), repeat (the same thing again within `repeat` ms), overridden
   *  (an order to known units replaced within `over` ms by another order to some of the same units; moves carry no unit list, so they are never counted here) and cancelled (a queue click that was taken back). A proxy: a repeat
   *  may be a deliberate re-click, and the replay cannot show a click that did nothing. Returns [{e, cls}] in time order. */
  function clicks(events, p, opts = {}) {
    const repeat = opts.repeat ?? 2000, over = opts.over ?? 1000, last = new Map(), out = [];
    let prev = null;
    events.forEach(e => {
      if (e.p !== p) return;
      let cls = 'effective';
      if (e.dq) cls = 'cancelled';
      else if (REPEATABLE.has(e.k)) {
        const l = last.get(e.k);
        if (l && e.t - l.t <= repeat && overlap(e.ids, l.ids)) {
          const same = e.k === 'STOP' || (e.k === 'STANCE' ? e.stance === l.stance : sameSpot(e, l));
          if (same) cls = 'repeat';
        }
        last.set(e.k, e);
      }
      if (prev && prev.cls === 'effective' && ORDER_KINDS.has(prev.e.k) && ORDER_KINDS.has(e.k) && e.t - prev.e.t <= over && cls !== 'repeat'
          && e.ids && prev.e.ids && overlap(e.ids, prev.e.ids) && !sameSpot(e, prev.e)) prev.cls = 'overridden';
      const row = { e, cls }; out.push(row); prev = row;
    });
    return out;
  }
  /** Totals of `clicks` by class, by kind and by minute. */
  function clickSummary(rows, bin = 60000) {
    const total = { effective: 0, repeat: 0, overridden: 0, cancelled: 0 }, byKind = {}, bins = [];
    rows.forEach(({ e, cls }) => {
      total[cls]++;
      (byKind[e.k] = byKind[e.k] || { effective: 0, repeat: 0, overridden: 0, cancelled: 0 })[cls]++;
      const b = Math.floor(e.t / bin); (bins[b] = bins[b] || { effective: 0, repeat: 0, overridden: 0, cancelled: 0 })[cls]++;
    });
    for (let i = 0; i < bins.length; i++) bins[i] = bins[i] || { effective: 0, repeat: 0, overridden: 0, cancelled: 0 };
    return { total, byKind, bins, n: rows.length };
  }
  /** Bursts: runs of commands with no pause longer than `gap` ms. Each has t0, t1, n and how many were effective. */
  function bursts(rows, gap = 3000) {
    const out = []; let cur = null;
    rows.forEach(({ e, cls }) => {
      if (cur && e.t - cur.t1 <= gap) cur.t1 = e.t; else { cur = { t0: e.t, t1: e.t, n: 0, eff: 0 }; out.push(cur); }
      cur.n++;
      if (cls === 'effective') cur.eff++;
    });
    return out;
  }
  /** The longest stretches with no command at all, longest first. */
  function quietStretches(rows, min = 20000, top = 5) {
    const out = [];
    for (let i = 1; i < rows.length; i++) { const g = rows[i].e.t - rows[i - 1].e.t; if (g >= min) out.push({ t: rows[i - 1].e.t, gap: g }); }
    return out.sort((a, b) => b.gap - a.gap).slice(0, top);
  }
  /** What follows what: runs of one kind (a run collapses to one step), the hand-offs between kinds, and the commonest 3-step patterns. */
  function flow(rows, top = 8) {
    const steps = [];
    rows.forEach(({ e }) => { const l = steps[steps.length - 1]; if (l && l.k === e.k) l.n++; else steps.push({ k: e.k, t: e.t, n: 1 }); });
    const runs = {}, hand = new Map(), pat = new Map();
    steps.forEach(s => { const r = runs[s.k] = runs[s.k] || { runs: 0, clicks: 0 }; r.runs++; r.clicks += s.n; });
    for (let i = 0; i + 1 < steps.length; i++) { const k = steps[i].k + '>' + steps[i + 1].k; hand.set(k, (hand.get(k) || 0) + 1); }
    for (let i = 0; i + 2 < steps.length; i++) { const k = steps[i].k + '>' + steps[i + 1].k + '>' + steps[i + 2].k; const o = pat.get(k) || { n: 0, t: steps[i].t }; o.n++; pat.set(k, o); }
    const from = {}; hand.forEach((n, k) => { const a = k.split('>')[0]; from[a] = (from[a] || 0) + n; });
    return { runs, steps: steps.length,
      hand: [...hand].map(([k, n]) => ({ k: k.split('>'), n, share: n / from[k.split('>')[0]] })).sort((a, b) => b.n - a.n).slice(0, top),
      patterns: [...pat].map(([k, o]) => ({ k: k.split('>'), n: o.n, t: o.t })).filter(x => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, top) };
  }
  /** Gap between consecutive commands (ms) at the given quantiles. */
  function tempo(rows, qs = [0.1, 0.5, 0.9]) {
    const g = []; for (let i = 1; i < rows.length; i++) g.push(rows[i].e.t - rows[i - 1].e.t);
    g.sort((a, b) => a - b); return qs.map(q => g.length ? g[Math.min(g.length - 1, Math.floor(g.length * q))] : 0);
  }

  // ---- market: what each burst of trades asked for, and what it likely moved the price by
  const RES = ['food', 'wood', 'stone', 'gold'];
  const MARKET = { step: 3, floor: 20, cap: 300, fee: 0.3 };      // ASSUMED rules, not read from the replay: each lot moves that price 3 points
  /** Adds an estimate to each trade session (see tradeSessions): starting from a price of 100 at the first lot of a burst,
   *  every sold lot lowers it by `step` points and every bought lot raises it. Price recovery between bursts is not modelled,
   *  so each burst restarts at 100. sell: gold = lots at price/100 * 100 * (1 - fee); buy: gold paid = lots at price/100 * 100 * (1 + fee).
   *  Only gold is valued, so a sell of gold or a buy of gold is left at `gold: null`. An estimate of the rules, not of the stockpile. */
  function marketImpact(sessions, opts = {}) {
    const m = { ...MARKET, ...opts };
    return sessions.map(s => {
      let price = 100, gold = 0, first = null, last = null;
      for (let i = 0; i < s.lots; i++) {
        const at = Math.min(m.cap, Math.max(m.floor, price)); if (first === null) first = at; last = at;
        gold += LOT * at / 100 * (s.k === 'SELL' ? 1 - m.fee : 1 + m.fee);
        price += s.k === 'SELL' ? -m.step : m.step;
      }
      const valued = s.res !== 3;                                   // res 3 is gold itself
      return { ...s, name: RES[s.res] || 'resource', gold: valued ? Math.round(gold) : null, first, last,
        drift: first === null ? 0 : last - first, atStart: valued ? Math.round(s.lots * LOT * (s.k === 'SELL' ? 1 - m.fee : 1 + m.fee)) : null };
    });
  }

  const api = { marketImpact, MARKET, clicks, clickSummary, bursts, quietStretches, flow, tempo, tradeSessions, gaiaPatches, patchUse, forestPatches, STD_AMOUNT, cameraHolds, dwellNear, firstVisit, contacts, reactions, attention, mix, selectionSizes, queueGaps, ORDER_KINDS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.HKAnalysis = api;
})(typeof window !== 'undefined' ? window : globalThis);
