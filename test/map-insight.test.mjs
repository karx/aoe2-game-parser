import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import vm from 'vm';

const ctx = {}; ctx.globalThis = ctx;
for (const f of ['map-insight.js', 'map-models.js']) vm.runInNewContext(fs.readFileSync(new URL('../assets/' + f, import.meta.url), 'utf8'), ctx);
const I = ctx.HKInsight, D = ctx.HKModels;
const burst = (p, t, x, y, n) => Array.from({ length: n }, (_, i) => ({ k: 'MOVE', p, t: t + i * 100, x, y }));

test('contact needs both players, at one place, in one window', () => {
  const a = burst(1, 600000, 50, 50, 9), dur = 900000;
  assert.equal(I.contacts(a, burst(2, 600000, 52, 50, 9), dur).length, 1);
  assert.equal(I.contacts(a, burst(2, 600000, 80, 50, 9), dur).length, 0);
  assert.equal(I.contacts(a, burst(2, 700000, 52, 50, 9), dur).length, 0);
  assert.equal(I.contacts(a, burst(2, 600000, 52, 50, 7), dur).length, 0);
});

test('neighbouring windows at one place are one contact', () => {
  const both = p => [...burst(p, 600000, 50, 50, 9), ...burst(p, 630000, 52, 50, 9)];
  const c = I.contacts(both(1), both(2), 900000);
  assert.equal(c.length, 1);
  assert.equal(c[0].t1 - c[0].t, 60000);
});

test('look delay: already there, later, never', () => {
  const view = [[0, 10, 10], [20000, 50, 50]];
  assert.equal(I.lookDelay(view, 5000, 12, 10), 0);
  assert.equal(I.lookDelay(view, 5000, 50, 52), 15000);
  assert.equal(I.lookDelay(view, 5000, 100, 100), null);
});

test('a raid is enemy orders at a building already placed', () => {
  const b = t => ({ k: 'BUILD', p: 1, t, x: 30, y: 30 }), foe = burst(2, 600000, 31, 30, 4), view = [[0, 90, 90]];
  const r = I.raids([b(400000), ...foe], view, 1, 2);
  assert.equal(r.length, 1); assert.equal(r[0].seen, null);
  assert.equal(I.raids([...foe, b(700000)], view, 1, 2).length, 0);
});

test('territory: denser wins, far is nobody, and it can be rebuilt', () => {
  const T = I.territory(100); T.add(1, 20, 20); T.add(2, 24, 20); T.add(2, 25, 20);
  assert.equal(T.owner(20 * 100 + 24), 2);
  assert.equal(T.owner(20 * 100 + 10), 0);                // evenly contested ground is nobody's
  assert.equal(T.owner(90 * 100 + 90), 0);
  T.reset(); T.add(1, 20, 20); assert.equal(T.owner(2020), 1);
});

test('models stay on their footprint; farms stay tiles', () => {
  assert.equal(D.mesh('Farm', 3).length, 0);
  assert.ok(D.mesh('Some New Building', 2).length);
  for (const [n, s] of [['House', 2], ['Castle', 4], ['Town Center', 4], ['Market', 4], ['Monastery', 3], ['Barracks', 3], ['Watch Tower', 1]])
    D.mesh(n, s).forEach(f => f.v.forEach(v => assert.ok(Math.abs(v[0]) <= s / 2 + 1e-9 && Math.abs(v[1]) <= s / 2 + 1e-9 && v[2] >= 0, n)));
});

test('busiest: the middle of the densest orders, inside the window only', () => {
  const list = [...burst(1, 600000, 20, 20, 3), ...burst(1, 610000, 60, 60, 5), ...burst(1, 700000, 90, 90, 9)];
  const b = I.busiest(list, 600000, 630000);
  assert.deepEqual([b.x, b.y, b.n], [60, 60, 5]);
  assert.equal(I.busiest(list, 640000, 650000), null);
});
