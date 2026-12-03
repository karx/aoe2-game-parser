// The spoiler wall's rules and the chat filters, pure parts only. `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const S = require('../assets/spoilers.js');
const C = require('../assets/chat.js');

const store = (v) => ({ getItem: () => v, setItem(k, x) { this.saved = [k, x]; } });
const show = { group: 'showcase' }, ev = { group: 'mine', event: 'Cup' }, up = { group: 'upload' }, mine = { group: 'mine' };

test('link parameter: only hide, strict and show count', () => {
  assert.equal(S.parseParam('?spoilers=hide'), 'hide');
  assert.equal(S.parseParam('?m=x&spoilers=strict'), 'strict');
  assert.equal(S.parseParam('?spoilers=<script>'), null);
  assert.equal(S.parseParam(''), null);
});

test('saved setting survives garbage and a missing store', () => {
  assert.deepEqual(S.readPref(store('{"mode":"hide","strict":true}')), { mode: 'hide', strict: true });
  assert.deepEqual(S.readPref(store('nope')), { mode: 'auto', strict: false });
  assert.deepEqual(S.readPref(store('{"mode":"evil","strict":"yes"}')), { mode: 'auto', strict: false });
  assert.deepEqual(S.readPref({ getItem() { throw new Error('blocked'); } }), { mode: 'auto', strict: false });
  assert.equal(S.writePref({ setItem() { throw new Error('full'); } }, { mode: 'hide', strict: false }), false);
});

test('Auto hides showcase and event games, shows your own', () => {
  const st = S.resolve({ mode: 'auto', strict: false }, null);
  assert.equal(S.hides(st, show), true);
  assert.equal(S.hides(st, ev), true);
  assert.equal(S.hides(st, up), false);
  assert.equal(S.hides(st, mine), false);
});

test('Hide and Show override where the game came from', () => {
  assert.equal(S.hides({ mode: 'hide', strict: false }, up), true);
  assert.equal(S.hides({ mode: 'show', strict: false }, show), false);
});

test('Strict adds the length, and only while hiding', () => {
  const hide = { mode: 'hide', strict: true }, auto = { mode: 'auto', strict: true };
  assert.equal(S.hidesLength(hide, up), true);
  assert.equal(S.hidesLength({ mode: 'hide', strict: false }, up), false);
  assert.equal(S.hidesLength(auto, up), false, 'Auto shows your own uploads, so Strict has nothing to add');
  assert.equal(S.hidesLength(auto, show), true);
});

test('a link beats the saved setting for the visit', () => {
  const pref = { mode: 'show', strict: false };
  assert.deepEqual(S.resolve(pref, 'strict'), { mode: 'hide', strict: true, link: 'strict' });
  assert.deepEqual(S.resolve(pref, 'hide'), { mode: 'hide', strict: false, link: 'hide' });
  assert.equal(S.resolve({ mode: 'hide', strict: false }, 'show').mode, 'show');
  assert.equal(S.resolve(pref, null).link, null);
});

test('a link we make asks for hidden results only when the viewer would see them hidden', () => {
  assert.equal(S.shareParam({ mode: 'auto', strict: false }, show), 'hide');
  assert.equal(S.shareParam({ mode: 'hide', strict: true }, up), 'strict');
  assert.equal(S.shareParam({ mode: 'show', strict: false }, show), null);
  assert.equal(S.shareParam({ mode: 'auto', strict: false }, up), null);
});

test('withParam sets, replaces and removes the parameter and keeps the rest', () => {
  assert.equal(S.withParam('match.html?m=a#story', 'hide'), 'match.html?m=a&spoilers=hide#story');
  assert.equal(S.withParam('match.html?m=a&spoilers=show', 'strict'), 'match.html?m=a&spoilers=strict');
  assert.equal(S.withParam('match.html?m=a&spoilers=hide', null), 'match.html?m=a');
  assert.equal(S.withParam('https://x.test/p/match.html?m=a', 'hide'), 'https://x.test/p/match.html?m=a&spoilers=hide');
});

/* ---- chat ---- */
const game = { duration: 600000, resign: [{ p: 1, t: 500000 }] };
const lines = [
  { t: 200, p: 1, msg: 'glhf', ch: 'a' },
  { t: 90000, p: 2, msg: 'need wood', ch: 't' },
  { t: 120000, p: 1, msg: 'gg', ch: 'a' },
  { t: 300000, p: 2, msg: 'nice push', ch: 'a' },
  { t: 480000, p: 2, msg: 'one more', ch: 'a' },
  { t: 505000, p: 1, msg: 'wp', ch: 'a' },
].sort(() => 0);

test('lobby chat is separate; farewells, and anything near the resign, are risky', () => {
  const by = Object.fromEntries(C.prepare(lines, game).map(c => [c.msg, c]));
  assert.equal(by.glhf.lobby, true);   assert.equal(by.glhf.risky, false);
  assert.equal(by['need wood'].risky, false);
  assert.equal(by.gg.risky, true, 'a gg two minutes in still tells how the game ends');
  assert.equal(by['nice push'].risky, false);
  assert.equal(by['one more'].risky, true, 'within 30 s of the resign');
  assert.equal(by.wp.risky, true);
});

test('with no resign the last two minutes are risky', () => {
  const p = C.prepare([{ t: 490000, p: 1, msg: 'hmm', ch: 'a' }, { t: 300000, p: 1, msg: 'hmm2', ch: 'a' }], { duration: 600000, resign: [] });
  assert.deepEqual(p.map(c => c.risky), [false, true]);
});

test('filters: everyone, team, before the game', () => {
  const p = C.prepare(lines, game), n = C.counts(p);
  assert.deepEqual([n.all, n.a, n.t, n.lobby], [6, 4, 1, 1]);
  assert.deepEqual(p.filter(c => C.keep(c, 't')).map(c => c.msg), ['need wood']);
  assert.ok(!p.filter(c => C.keep(c, 'a')).some(c => c.msg === 'glhf'), 'lobby lines are not in game chat');
});

test('lines come back in time order', () => {
  const p = C.prepare([{ t: 5, p: 1, msg: 'b', ch: 'a' }, { t: 2, p: 1, msg: 'a', ch: 'a' }], game);
  assert.deepEqual(p.map(c => c.msg), ['a', 'b']);
});
