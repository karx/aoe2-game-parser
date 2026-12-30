/* Hawkeye map insight: what the command log says about places, as pure functions (tests in test/map-insight.test.mjs,
   measured over the showcase by tools/measure_map.mjs). All of it is a proxy: commands and camera, never units or kills.
   contacts: both players gave many orders around one spot in one 30 s window. Not a confirmed fight.
   raids:    the opponent gave orders on top of the recorder's buildings; `seen` is how long the camera took to get there.
   Territory: which player's placed buildings are nearer and denser. Buildings are never subtracted. */
(function (root) {
  'use strict';
  const ORDERS = new Set(['MOVE', 'ORDER', 'PATROL', 'DE_ATTACK_MOVE', 'ATTACK_GROUND']);
  const WIN = 30000, START = 300000, R = 8, K = 8;            // window, first minutes skipped, tiles, orders each
  // On screen: an assumed 1920x1080 view at 100% zoom, 96x48 px per tile. The replay records neither resolution nor zoom.
  const VIEW_W = 20, VIEW_H = 20, LOOK = 60000;               // half width along x+y, half height along y-x (HUD left out); how long we wait
  const FALL = 8, REACH = 32, EDGE = 0.05;                    // influence falloff (tiles), cut-off, "nobody's" threshold
  const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const orders = (events, p) => events.filter(e => e.p === p && e.x !== undefined && ORDERS.has(e.k));
  function from(arr, t) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].t < t) lo = m + 1; else hi = m; } return lo; }

  // the busiest shared spot of each window; neighbouring windows at the same place become one contact
  function contacts(a, b, duration, raw) {
    const hits = [];
    for (let t = START; t < duration; t += WIN) {
      const A = a.slice(from(a, t), from(a, t + WIN)), B = b.slice(from(b, t), from(b, t + WIN));
      let best = null;
      A.forEach(e => {
        const n1 = A.filter(q => d(q, e) < R).length; if (n1 < K) return;
        const n2 = B.filter(q => d(q, e) < R).length, s = Math.min(n1, n2);
        if (s >= K && (!best || s > best.s)) best = { t, t1: t + WIN, x: e.x, y: e.y, s, n1, n2 };
      });
      if (best) hits.push(best);
    }
    if (raw) return hits;
    const out = [];
    hits.forEach(h => {
      const l = out[out.length - 1];
      if (l && h.t - l.t1 <= 60000 && Math.hypot(h.x - l.lx, h.y - l.ly) <= 15) {
        l.t1 = h.t1; l.lx = h.x; l.ly = h.y; l.n1 += h.n1; l.n2 += h.n2;
        if (h.s > l.s) { l.s = h.s; l.x = h.x; l.y = h.y; }
      } else out.push({ ...h, lx: h.x, ly: h.y });
    });
    return out;
  }

  // ms until the spot is on the assumed screen, or null if it did not come within `wait`
  function lookDelay(view, t, x, y, wait = LOOK) {
    let i = 0, hi = view.length;
    while (i < hi) { const m = (i + hi) >> 1; if (view[m][0] <= t) i = m + 1; else hi = m; }
    const at = v => Math.abs(v[1] - x + v[2] - y) < VIEW_W && Math.abs(v[2] - y - v[1] + x) < VIEW_H;
    if (i && at(view[i - 1])) return 0;
    for (; i < view.length && view[i][0] <= t + wait; i++) if (at(view[i])) return view[i][0] - t;
    return null;
  }

  // 3+ enemy orders in 15 s within 8 tiles of each other, starting within 4 tiles of a building the recorder placed
  function raids(events, view, me, foe) {
    const own = events.filter(e => e.k === 'BUILD' && e.p === me && e.x !== undefined), foes = orders(events, foe), out = [];
    let last = null;
    foes.forEach((e, i) => {
      if (e.t < START || !own.some(b => b.t < e.t && d(b, e) < 4)) return;
      let n = 0; for (let j = i; j < foes.length && foes[j].t < e.t + 15000; j++) if (d(foes[j], e) < 8) n++;
      if (n < 3) return;
      if (last && e.t - last.t1 < 60000 && Math.hypot(last.lx - e.x, last.ly - e.y) < 15) { last.t1 = e.t; last.lx = e.x; last.ly = e.y; return; }
      out.push(last = { t: e.t, t1: e.t, x: e.x, y: e.y, lx: e.x, ly: e.y, n, seen: lookDelay(view, e.t, e.x, e.y) });
    });
    return out;
  }

  // where one player's orders were densest in [t, t1): the middle of the busiest R-tile circle, or null under `min` orders
  function busiest(list, t, t1, min = 3) {
    const A = list.slice(from(list, t), from(list, t1));
    let best = null;
    A.forEach(e => { const near = A.filter(q => d(q, e) < R); if (near.length >= min && (!best || near.length > best.length)) best = near; });
    return best && { x: best.reduce((s, q) => s + q.x, 0) / best.length, y: best.reduce((s, q) => s + q.y, 0) / best.length, n: best.length };
  }

  // signed influence per tile: + player 1, - player 2. add() is incremental, so playback costs one stamp per building
  function territory(dim) {
    const grid = new Float32Array(dim * dim), S = REACH, W = 2 * S + 1, kern = new Float32Array(W * W);
    for (let y = -S; y <= S; y++) for (let x = -S; x <= S; x++) { const r = Math.hypot(x, y); if (r <= S) kern[(y + S) * W + x + S] = Math.exp(-r / FALL); }
    return {
      grid,
      reset() { grid.fill(0); },
      add(p, bx, by) {
        const cx = Math.floor(bx), cy = Math.floor(by), sg = p === 1 ? 1 : -1;
        for (let y = Math.max(0, cy - S); y <= Math.min(dim - 1, cy + S); y++)
          for (let x = Math.max(0, cx - S); x <= Math.min(dim - 1, cx + S); x++) grid[y * dim + x] += sg * kern[(y - cy + S) * W + x - cx + S];
      },
      owner(i) { return grid[i] > EDGE ? 1 : grid[i] < -EDGE ? 2 : 0; },
    };
  }

  root.HKInsight = { ORDERS, WIN, START, R, K, VIEW_W, VIEW_H, LOOK, orders, contacts, busiest, lookDelay, raids, territory };
})(typeof globalThis !== 'undefined' ? globalThis : this);
