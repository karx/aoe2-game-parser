// Checks the claims behind the map's insight layers over the committed showcase games: node tools/measure_map.mjs
// Each number has a control: the same count after one stream is moved in time, or a simpler rule. See docs/RFC-map-view.md.
import fs from 'fs';
import vm from 'vm';

const ROOT = new URL('..', import.meta.url), DIR = new URL('data/showcase/', ROOT);
const ctx = {}; ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync(new URL('assets/map-insight.js', ROOT), 'utf8'), ctx);
const I = ctx.HKInsight, pct = (a, b) => `${(100 * a / b).toFixed(1)}% (${a}/${b})`;
const games = fs.readdirSync(DIR).filter(f => f.endsWith('.js') && !f.endsWith('.chat.js')).map(f => {
  const c = { window: {} }; vm.runInNewContext(fs.readFileSync(new URL(f, DIR), 'utf8'), c);
  return c.window.MATCH;
});
const shift = (arr, dur, f) => { const span = dur - I.START; return arr.map(e => e.t < I.START ? e : { ...e, t: I.START + (e.t - I.START + span * f) % span }).sort((a, b) => a.t - b.t); };
const SHIFTS = [0.2, 0.35, 0.5, 0.65, 0.8];

console.log(`${games.length} games · schema v2: ${games.filter(m => m.v >= 2).length} · with ids: ${games.filter(m => m.events.some(e => e.ids)).length} · with gaia: ${games.filter(m => m.gaia).length} · with tiles: ${games.filter(m => m.tiles).length}`);

// H1 contact: do the two order streams meet more than two unrelated streams would?
let real = 0, ctl = 0, beat = 0, merged = [];
games.forEach(m => {
  const [a, b] = m.players.map(p => I.orders(m.events, p.n));
  const n = I.contacts(a, b, m.duration, true).length, c = SHIFTS.reduce((s, f) => s + I.contacts(a, shift(b, m.duration, f), m.duration, true).length, 0) / SHIFTS.length;
  real += n; ctl += c; beat += n > c; merged.push(I.contacts(a, b, m.duration).length);
});
console.log(`contact: ${real} windows, ${ctl.toFixed(0)} when one player is moved in time (${(real / ctl).toFixed(1)}x) · above control in ${beat}/${games.length} games · merged per game ${Math.min(...merged)}-${Math.max(...merged)}`);

// H2 raids: does the recorder's camera come sooner than it would at an unrelated moment?
let raids = 0, never = 0, quick = 0, cn = 0, cq = 0, ct = 0;
games.forEach(m => {
  const rec = m.players.find(p => p.n === m.recorder); if (!rec) return;
  const span = m.duration - I.START, mine = I.orders(m.events, rec.n);
  I.raids(m.events, m.view, rec.n, m.players.find(p => p.n !== rec.n).n).forEach(r => {
    raids++; never += r.seen === null; quick += r.seen !== null && r.seen <= 15000;
    SHIFTS.forEach(f => { const s = I.noticed(m.view, mine, I.START + (r.t - I.START + span * f) % span, r.x, r.y); ct++; cn += s === null; cq += s !== null && s <= 15000; });
  });
});
console.log(`raids: looked or gave an order there within 15 s ${pct(quick, raids)}, at unrelated moments ${pct(cq, ct)} · not within 60 s ${pct(never, raids)}, unrelated ${pct(cn, ct)}`);

// H2b sites: are castles and military buildings placed among enemy orders more often than by chance?
let site = 0, siteCtl = 0;
games.forEach(m => {
  site += I.sites(m.events, 1, 2).length;
  SHIFTS.forEach(f => { siteCtl += I.sites([...m.events.filter(e => !I.ORDERS.has(e.k)), ...shift(m.events.filter(e => I.ORDERS.has(e.k)), m.duration, f)].sort((a, b) => a.t - b.t), 1, 2).length / SHIFTS.length; });
});
console.log(`sites: ${site} buildings placed under pressure, ${siteCtl.toFixed(0)} when orders are moved in time (${(site / siteCtl).toFixed(1)}x)`);

// H3 territory: does it name the owner of the next building better than "whose start is nearer"?
const terr = list => { let n = 0, inf = 0, near = 0;
  list.forEach(m => {
    const T = I.territory(m.dim), st = {}; m.players.forEach((p, i) => { st[p.n] = { s: i + 1, x: p.start[0], y: p.start[1] }; T.add(i + 1, ...p.start); });
    const [p1, p2] = m.players.map(p => st[p.n]);
    m.events.forEach(e => {
      if (e.k !== 'BUILD' || e.x === undefined || !st[e.p]) return;
      const v = T.grid[Math.floor(e.y) * m.dim + Math.floor(e.x)], me = st[e.p].s;
      if (e.t > I.START) { n++; inf += (v > 0 ? 1 : 2) === me; near += (Math.hypot(e.x - p1.x, e.y - p1.y) < Math.hypot(e.x - p2.x, e.y - p2.y) ? 1 : 2) === me; }
      T.add(me, e.x, e.y);
    });
  });
  return `territory ${pct(inf, n)}, nearer start ${pct(near, n)}`; };
console.log(`next building's owner: ${terr(games)} · without Nomad maps: ${terr(games.filter(m => !/nomad/i.test(m.map.name)))}`);

// H4 hills: are choices uphill of the ground around them (6 tiles)?
[['military buildings', e => e.k === 'BUILD' && e.c === 'mil'], ['orders', e => I.ORDERS.has(e.k)]].forEach(([name, sel]) => {
  let up = 0, down = 0, n = 0;
  games.forEach(m => m.events.forEach(e => {
    const x = Math.floor(e.x), y = Math.floor(e.y), D = m.dim; if (!sel(e) || !(x >= 0 && y >= 0 && x < D && y < D)) return;
    let s = 0, c = 0; for (let j = Math.max(0, y - 6); j <= Math.min(D - 1, y + 6); j++) for (let i = Math.max(0, x - 6); i <= Math.min(D - 1, x + 6); i++) { s += m.elev[j * D + i]; c++; }
    const v = m.elev[y * D + x] - s / c; n++; up += v > 0.25; down += v < -0.25;
  }));
  console.log(`hills: ${name} higher than surroundings ${pct(up, n)}, lower ${pct(down, n)}`);
});
