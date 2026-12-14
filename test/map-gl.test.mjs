import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import vm from 'vm';

const ctx = { console, globalThis: {} };
ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync(new URL('../assets/map-gl.js', import.meta.url), 'utf8'), ctx);
const G = ctx.HKMapGL;

const iso = s => ({ a: s, b: -s / 2, c: s, d: s / 2, e: 10, f: 400, s });

test('tile (0,0) is the left corner under the isometric matrix', () => {
  const A = iso(8);
  const o = G.project(A, 0, 0);
  const xr = G.project(A, 1, 0);
  const yd = G.project(A, 0, 1);
  assert.ok(o[0] < xr[0] && o[0] < yd[0]);
  assert.ok(yd[1] > xr[1], 'y runs down-right, x runs up-right');
  assert.equal(o[0], 10);
  assert.equal(o[1], 400);
});

test('a higher tile grows a lip on the screen-front edges and the top edge stays put', () => {
  const dim = 2;
  const terrain = [0, 0, 0, 0];
  const elev = [2, 2, 0, 0];
  const built = G.buildTerrain(dim, terrain, elev, () => [1, 0, 0]);
  assert.equal(built.verts.diamonds, 24);
  assert.equal(built.verts.faces, 12);
  assert.deepEqual([built.faces[0], built.faces[1]], [0, 1]);
  assert.equal(built.faces[5], 0);
  assert.ok(Math.abs(built.faces[17] - G.dropUnits(2)) < 1e-5);
  assert.equal(G.dropUnits(1), G.STEP);
  assert.equal(G.dropUnits(4), G.STEP_CAP);
  assert.ok(Math.abs(built.faces[2] - G.FACE) < 1e-6);
});

test('an isolated class-1 tile gets one stroke and a woodline does not', () => {
  const dim = 3;
  const terrain = new Array(9).fill(0);
  terrain[0] = 1;
  terrain[4] = 1;
  terrain[5] = 1;
  const elev = new Array(9).fill(0);
  const built = G.buildTerrain(dim, terrain, elev, () => [0, 1, 0]);
  assert.equal(built.verts.isolates, 6);
});

test('heat alpha matches the canvas formula and source-over keeps the second color', () => {
  assert.equal(G.heatAlpha(4, 4), 0.85);
  assert.equal(G.heatAlpha(0, 4), 0);
  const dim = 1;
  const full = new Float32Array([4]);
  const out = G.composite(dim, [
    { grid: full, rgb: [255, 0, 0], max: 4 },
    { grid: full, rgb: [0, 0, 255], max: 4 },
  ]);
  assert.ok(out[2] > out[0]);
  assert.ok(out[3] > 240 && out[3] < 255);
});
