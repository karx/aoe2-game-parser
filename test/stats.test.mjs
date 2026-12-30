// Stats rails: who the stats are about, per-player results, rating series with gaps, and the KPI numbers. Pure parts only. `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../assets/stats.js');                       // no window: it exposes the pure parts as globalThis.HKStats
const S = globalThis.HKStats;
const DAY = 864e5;
const me = (civ, rating) => ({ name: 'kaaro', civ, profile_id: 2997669, ...(rating ? { rating } : {}) });
const opp = (civ, name = 'opp', rating) => ({ name, civ, profile_id: name === 'opp' ? 1 : 2, ...(rating ? { rating } : {}) });
const item = (date, result, players, src = 'mine', slug = date) => ({ g: { slug, date, map: 'Arabia', result, players }, up: false, src });

test('ts: the library date on a naive clock; junk is NaN', () => {
  assert.equal(S.ts('2026-12-13 02:38'), Date.UTC(2026, 11, 13, 2, 38));
  assert.equal(S.ts('2026-12-13'), Date.UTC(2026, 11, 13));
  assert.ok(Number.isNaN(S.ts('')));
  assert.ok(Number.isNaN(S.ts(undefined)));
});

test('subject: whoever recorded most of your own games, not the showcase stars', () => {
  const items = [
    item('2026-11-01 10:00', 'win', [opp('Franks', 'Hera'), opp('Mayans')], 'showcase', 'a'),
    item('2026-11-02 10:00', 'win', [opp('Franks', 'Hera'), opp('Mayans')], 'showcase', 'b'),
    item('2026-11-03 10:00', 'win', [opp('Franks', 'Hera'), opp('Mayans')], 'showcase', 'c'),
    item('2026-11-04 10:00', 'loss', [me('Huns'), opp('Goths')], 'mine', 'd'),
  ];
  assert.equal(S.pickSubject(items).key, 'p:2997669');
  assert.equal(S.pickSubject([]), null);
  // no own games: most recorded overall
  assert.equal(S.pickSubject(items.slice(0, 3)).key, 'p:2');
});

test('gamesFor: results from the chosen player\'s side, unknown stays unknown, oldest first', () => {
  const items = [
    item('2026-11-03 10:00', 'win', [opp('Goths'), me('Huns')]),        // the opponent recorded and won: kaaro lost
    item('2026-11-01 10:00', 'win', [me('Huns'), opp('Goths')]),
    item('2026-11-02 10:00', 'unknown', [me('Huns'), opp('Goths')]),
    item('bad date', 'win', [me('Huns'), opp('Goths')]),
  ];
  const g = S.gamesFor(items, 'p:2997669');
  assert.deepEqual(g.map(x => x.result), ['win', 'unknown', 'loss']);
  assert.deepEqual(g.map(x => x.oppCiv), ['Goths', 'Goths', 'Goths']);
});

test('series: window, rating points, and games without a rating as gaps (never filled)', () => {
  const now = Date.UTC(2026, 11, 15);
  const items = [
    item('2025-01-01 10:00', 'win', [me('Huns', { 3: 1100 }), opp('Goths')]),
    item('2026-10-01 10:00', 'win', [me('Huns', { 3: 1200 }), opp('Goths')]),
    item('2026-11-01 10:00', 'loss', [me('Huns'), opp('Goths')]),                // no postgame block: a gap
    item('2026-12-01 10:00', 'loss', [me('Huns', { 3: 1185, 13: 1500 }), opp('Goths')]),
  ];
  const g = S.gamesFor(items, 'p:2997669');
  assert.equal(S.ladderOf(g), '3');
  const d90 = S.series(g, '90d', now, '3');
  assert.equal(d90.games, 3); assert.equal(d90.gaps, 1);
  assert.deepEqual(d90.points.map(p => p.v), [1200, 1185]);
  assert.equal(d90.change, -15); assert.equal(d90.latest, 1185); assert.equal(d90.min, 1185); assert.equal(d90.max, 1200);
  const all = S.series(g, 'all', now, '3');
  assert.equal(all.points.length, 3); assert.equal(all.from, Date.UTC(2025, 0, 1, 10, 0));
  assert.equal(S.series(g, '2y', now, '3').points.length, 3);
  assert.equal(S.series(g, 'nonsense', now, '3').range, '90d');      // default
  // no rating anywhere: no ladder, no points, every game a gap
  const none = S.gamesFor(items.filter(it => !it.g.players[0].rating), 'p:2997669');
  assert.equal(S.ladderOf(none), null);
  const s = S.series(none, 'all', now, null);
  assert.equal(s.points.length, 0); assert.equal(s.gaps, s.games); assert.equal(s.latest, null);
});

test('kpis: most played, streaks that skip unknowns, best civ needs enough games', () => {
  const now = Date.UTC(2026, 11, 15);
  const seq = [['Huns', 'win'], ['Huns', 'win'], ['Huns', 'win'], ['Franks', 'loss'], ['Huns', 'win'], ['Franks', 'win'], ['Mayans', 'unknown'], ['Franks', 'win']];
  const items = seq.map(([civ, r], i) => item(`2026-12-0${i + 1} 10:00`, r, [me(civ), opp(i % 2 ? 'Goths' : 'Britons')]));
  items[0].g.map = 'Arena';
  const k = S.kpis(S.gamesFor(items, 'p:2997669'), now);
  assert.equal(k.total, 8); assert.equal(k.wins, 6); assert.equal(k.losses, 1); assert.equal(k.unknown, 1);
  assert.equal(k.winRate, 6 / 7);
  assert.equal(k.winStreak, 3); assert.equal(k.lossStreak, 0);   // win, (unknown skipped), win, win
  assert.equal(k.longestWin, 3);
  assert.deepEqual([k.mostCiv.name, k.mostCiv.n], ['Huns', 4]);
  assert.equal(k.mostMap.name, 'Arabia');
  assert.equal(k.bestCiv.name, 'Huns'); assert.equal(k.bestCiv.rate, 1);   // Franks 2/3 also qualifies; Mayans has no known result
  assert.equal(k.last, '2026-12-08 10:00'); assert.equal(k.last30, 8);
  const k1 = S.kpis(S.gamesFor(items.slice(0, 4), 'p:2997669'), now);
  assert.equal(k1.lossStreak, 1); assert.equal(k1.winStreak, 0);
  assert.equal(S.kpis(S.gamesFor(items.slice(0, 2), 'p:2997669'), now).bestCiv, null);   // under 3 games
  const empty = S.kpis([], now);
  assert.equal(empty.total, 0); assert.equal(empty.winRate, null); assert.equal(empty.mostCiv, null); assert.equal(empty.last, null);
});

test('series: a game on another ladder is neither drawn nor counted as a gap', () => {
  const items = [item('2026-11-01 10:00', 'win', [me('Huns', { 3: 1300 }), opp('Goths')]), item('2026-11-02 10:00', 'win', [me('Huns', { 13: 1250 }), opp('Goths')]),
    item('2026-11-03 10:00', 'win', [me('Huns'), opp('Goths')])];
  const s = S.series(S.gamesFor(items, 'p:2997669'), 'all', S.ts('2026-11-04'), '3');
  assert.deepEqual([s.games, s.points.length, s.gaps], [3, 1, 1]);
});
