// Spatial and habit analysis, pure parts. `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const A = createRequire(import.meta.url)('../assets/analysis.js');

test('market clicks form sessions by player, market, direction and resource', () => {
  const sell = (t, amt, res = 0, p = 1) => ({ t, p, k: 'SELL', res, amt, ids: [2627] });
  const s = A.tradeSessions([sell(55069, 5), { ...sell(56000, 1, 3), k: 'BUY' }, sell(56662, 5), sell(57000, 1, 0, 2), sell(70000, 1)]);
  assert.equal(s.length, 4);
  assert.deepEqual([s[0].clicks, s[0].lots, s[0].units, s[0].t0, s[0].t1], [2, 10, 1000, 55069, 56662]);
  assert.equal(s.find(x => x.k === 'BUY').res, 3);
  assert.equal(s.find(x => x.t0 === 70000).units, 100);                       // 13 s later: a new session
  assert.deepEqual(A.tradeSessions([{ t: 1, p: 1, k: 'SELL' }]), []);        // no parsed resource: not counted
});

test('gaia marks of one class within the link distance become one patch', () => {
  const g = [{ id: 1, c: 'gold', x: 10, y: 10 }, { id: 2, c: 'gold', x: 12, y: 11 }, { id: 3, c: 'gold', x: 14, y: 12 },
    { id: 4, c: 'gold', x: 60, y: 60 }, { id: 5, c: 'stone', x: 11, y: 10 }];
  const p = A.gaiaPatches(g, [{ n: 1, x: 10, y: 0 }, { n: 2, x: 60, y: 70 }]);
  const gold = p.filter(x => x.c === 'gold');
  assert.deepEqual(gold.map(x => x.n), [3, 1]);                               // chained 1-2-3, and one alone
  assert.deepEqual(gold[0].ids.sort(), [1, 2, 3]);
  assert.equal(gold[0].d[1], 11.2);                                            // centre (12, 11) to (10, 0)
  assert.equal(p.filter(x => x.c === 'stone').length, 1);                     // a different class never joins
  assert.deepEqual(A.gaiaPatches(undefined), []);
});

test('camera holds, dwell and first visit', () => {
  const holds = A.cameraHolds([[0, 10, 10], [5000, 50, 50], [9000, 10, 10]], 12000);
  assert.deepEqual(holds.map(h => [h.t0, h.t1]), [[0, 5000], [5000, 9000], [9000, 12000]]);
  assert.equal(A.dwellNear(holds, 10, 10, 3, 0, 12000), 8000);
  assert.equal(A.dwellNear(holds, 10, 10, 3, 4000, 10000), 2000);
  assert.equal(A.firstVisit(holds, 50, 50, 5, 0, 12000), 5000);
  assert.equal(A.firstVisit(holds, 50, 50, 5, 9000, 12000), null);
  assert.equal(A.firstVisit(holds, 50, 50, 5, 0, 4000), null);
});

test('enemy orders near your buildings merge into contacts; reactions read the camera', () => {
  const ev = [
    { t: 1000, p: 1, k: 'BUILD', name: 'House', x: 20, y: 20 },
    { t: 50000, p: 2, k: 'MOVE', x: 25, y: 22 }, { t: 60000, p: 2, k: 'ORDER', x: 26, y: 22 },     // one contact
    { t: 70000, p: 2, k: 'MOVE', x: 90, y: 90 },                                                    // far from anything
    { t: 200000, p: 2, k: 'MOVE', x: 18, y: 18 },                                                   // a second contact
    { t: 300000, p: 2, k: 'BUILD', x: 20, y: 20 },                                                  // not an order
  ];
  const c = A.contacts(ev, 1, 2);
  assert.deepEqual(c.map(x => [x.t0, x.t1, x.n, x.building]), [[50000, 60000, 2, 'House'], [200000, 200000, 1, 'House']]);
  const view = [[0, 90, 90], [55000, 24, 21], [180000, 90, 90]];
  const r = A.reactions(c, view, 400000);
  assert.deepEqual(r.map(x => x.status), ['reacted', 'missed']);
  assert.equal(r[0].delay, 5000);
  assert.equal(A.reactions(c, [[0, 24, 21]], 400000)[0].status, 'watching');
  assert.equal(A.reactions(c, [[0, 90, 90], [100000, 24, 21]], 400000)[0].status, 'late');
  assert.equal(A.reactions(c, [[0, 90, 90], [150000, 24, 21]], 400000)[0].status, 'missed');   // 90 s after it ended: past the window
});

test('habit counters: mix, selection sizes, queue gaps', () => {
  const ev = [
    { t: 1000, p: 1, k: 'MOVE', n: 1 }, { t: 2000, p: 1, k: 'MOVE', n: 12 }, { t: 61000, p: 1, k: 'ORDER', n: 30 },
    { t: 3000, p: 2, k: 'MOVE', n: 1 }, { t: 4000, p: 1, k: 'BUILD' },
    { t: 5000, p: 1, k: 'DE_QUEUE', c: 'vil', ids: [805] }, { t: 35000, p: 1, k: 'DE_QUEUE', c: 'vil', ids: [805] },
    { t: 40000, p: 1, k: 'DE_QUEUE', c: 'mil', ids: [805] },
  ];
  const m = A.mix(ev, 1);
  assert.deepEqual(m.kinds, ['MOVE', 'DE_QUEUE', 'ORDER', 'BUILD'].sort((a, b) => m.totals[b] - m.totals[a]));
  assert.equal(m.totals.MOVE, 2);
  assert.equal(m.bins[0].MOVE, 2);
  assert.equal(m.bins[1].ORDER, 1);
  assert.deepEqual(A.selectionSizes(ev, 1), { '1': 1, '2-5': 0, '6-20': 1, '21+': 1 });
  assert.deepEqual(A.queueGaps(ev, 1), [{ t: 35000, gap: 30000, building: 805 }]);
});

test('attention cells: dwell and contacts per square of map', () => {
  const holds = A.cameraHolds([[0, 5, 5], [8000, 45, 45]], 10000);
  const cells = A.attention(holds, [{ x: 44, y: 41 }, { x: 46, y: 47 }, { x: 4, y: 4 }], 100, 10);
  const at = (x, y) => cells.find(c => c.cx === x && c.cy === y);
  assert.deepEqual([at(0, 0).dwell, at(0, 0).contacts], [8000, 1]);
  assert.deepEqual([at(4, 4).dwell, at(4, 4).contacts], [2000, 2]);      // two contacts share the cell the camera ended in
  assert.equal(at(4, 4).x, 45);
  assert.equal(cells.length, 2);
});

test('patch use: who ordered into a patch first, and how much of it', () => {
  const p = A.gaiaPatches([{ id: 1, c: 'gold', x: 10, y: 10 }, { id: 2, c: 'gold', x: 11, y: 10 }, { id: 3, c: 'gold', x: 80, y: 80 }]);
  const ev = [{ t: 5000, p: 2, k: 'ORDER', target: 1 }, { t: 6000, p: 1, k: 'GATHER_POINT', target: 2 }, { t: 7000, p: 1, k: 'ORDER', target: 2 },
    { t: 8000, p: 1, k: 'MOVE', target: 3 }, { t: 9000, p: 1, k: 'ORDER' }];
  A.patchUse(p, ev);
  const near = p.find(x => x.n === 2), far = p.find(x => x.n === 1);
  assert.deepEqual([near.use.first, near.use.by, near.use.used, near.use.orders[1], near.use.orders[2]], [5000, 2, 2, 2, 1]);
  assert.deepEqual([far.use.first, far.use.used], [null, 0]);                 // a MOVE is not working the patch
  assert.equal(A.STD_AMOUNT.gold, 800);
});

test('forest patches: connected tree tiles, small clumps dropped', () => {
  const dim = 20, t = new Array(dim * dim).fill(4), at = (x, y) => y * dim + x;
  for (let x = 2; x < 8; x++) for (let y = 2; y < 5; y++) t[at(x, y)] = 1;       // 18 tiles
  t[at(15, 15)] = 1; t[at(16, 16)] = 1;                                           // two tiles touching at a corner: still tiny
  for (let x = 12; x < 16; x++) for (let y = 3; y < 6; y++) t[at(x, y)] = 1;      // 12 tiles, kept at min 12
  const f = A.forestPatches(t, dim, [{ n: 1, x: 5, y: 3.5 }]);
  assert.deepEqual(f.map(x => x.n), [18, 12]);
  assert.equal(f[0].x, 5); assert.equal(f[0].d[1], 0);
});

test('a camp placed beside a patch counts as working it', () => {
  const p = A.gaiaPatches([{ id: 1, c: 'gold', x: 10, y: 10 }, { id: 2, c: 'stone', x: 60, y: 60 }, { id: 3, c: 'gold', x: 90, y: 20 }]);
  A.patchUse(p, [{ t: 4000, p: 1, k: 'BUILD', name: 'Mining Camp', x: 12, y: 12 }, { t: 5000, p: 2, k: 'BUILD', name: 'Lumber Camp', x: 60, y: 62 },
    { t: 6000, p: 2, k: 'BUILD', name: 'Mining Camp', x: 40, y: 40 }]);
  const gold = p.find(x => x.c === 'gold' && x.x === 10);
  assert.deepEqual([gold.use.first, gold.use.by, gold.use.camp, gold.use.used], [4000, 1, 4000, 0]);
  assert.equal(p.find(x => x.c === 'stone').use.first, null);                // the wrong kind of camp, and one too far off
  assert.equal(p.find(x => x.x === 90).use.first, null);
});

test('clicks: the same thing again is a repeat, a replaced order is overridden, a taken-back queue is cancelled', () => {
  const mv = (t, x, y, extra = {}) => ({ t, p: 1, k: 'MOVE', x, y, ...extra });
  const od = (t, x, y) => ({ t, p: 1, k: 'ORDER', x, y, target: 100 + x, ids: [7] });
  const rows = A.clicks([mv(0, 10, 10), mv(300, 10.5, 10), od(5000, 20, 20), od(5400, 40, 40),
    { t: 9000, p: 1, k: 'DE_QUEUE', n: 1 }, { t: 9100, p: 1, k: 'SPECIAL', dq: 1 }, mv(9000, 1, 1, { p: 2 })], 1);
  assert.deepEqual(rows.map(r => r.cls), ['effective', 'repeat', 'overridden', 'effective', 'effective', 'cancelled']);
  const o1 = { t: 0, p: 1, k: 'ORDER', x: 5, y: 5, target: 9, ids: [1] }, o2 = { ...o1, t: 500, ids: [2] };
  assert.deepEqual(A.clicks([o1, o2], 1).map(r => r.cls), ['effective', 'effective']);        // two different villagers: not a repeat
  assert.deepEqual(A.clicks([o1, { ...o1, t: 500 }], 1).map(r => r.cls), ['effective', 'repeat']);
  const st = A.clickSummary(rows);
  assert.deepEqual([st.total.effective, st.total.repeat, st.total.overridden, st.total.cancelled, st.n], [3, 1, 1, 1, 6]);
});

test('flow: runs collapse to one step, hand-offs and 3-step patterns are counted', () => {
  const rows = [];
  for (let i = 0; i < 4; i++) { const t = i * 10000; rows.push({ e: { t, k: 'DE_QUEUE' }, cls: 'effective' }, { e: { t: t + 100, k: 'DE_QUEUE' }, cls: 'effective' },
    { e: { t: t + 200, k: 'GATHER_POINT' }, cls: 'effective' }, { e: { t: t + 300, k: 'BUILD' }, cls: 'effective' }); }
  const f = A.flow(rows);
  assert.deepEqual(f.runs.DE_QUEUE, { runs: 4, clicks: 8 });
  assert.equal(f.hand[0].n, 4);
  assert.deepEqual(f.patterns[0].k, ['DE_QUEUE', 'GATHER_POINT', 'BUILD']);
  assert.equal(f.patterns[0].n, 4);
  assert.deepEqual(A.bursts(rows, 3000).map(b => b.n), [4, 4, 4, 4]);
  assert.equal(A.quietStretches(rows, 5000).length, 3);
  assert.deepEqual(A.tempo(rows, [0.5]), [100]);
});

test('marketImpact: a burst walks the price by three points a lot from 100, fee on top', () => {
  const sell = (t, amt, res = 0) => ({ t, p: 1, k: 'SELL', res, amt, ids: [1] });
  const [a, b, c] = A.marketImpact(A.tradeSessions([sell(0, 5), sell(60000, 1), { ...sell(120000, 1, 3), k: 'BUY' }]));
  assert.deepEqual([a.first, a.last, a.drift, a.lots], [100, 88, -12, 5]);
  assert.equal(a.gold, Math.round(0.7 * (100 + 97 + 94 + 91 + 88)));              // 70% of the prices, per 100 units
  assert.equal(a.atStart, 350);
  assert.equal(b.gold, 70); assert.equal(b.drift, 0);
  assert.equal(c.gold, null);                                                      // buying gold has no gold value to put on it
  assert.equal(A.marketImpact(A.tradeSessions([{ ...sell(0, 1), k: 'BUY', res: 0 }]))[0].gold, 130);
});
