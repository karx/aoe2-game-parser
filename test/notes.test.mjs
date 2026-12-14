// Notes on a game: the clock, what a note's text is made of (links, times, nothing else), merging and what is trusted from the folder file. Pure parts only. `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../assets/notes.js');                       // no window: it exposes the pure parts as globalThis.HKNotes
const N = globalThis.HKNotes;
const n = (id, text, at, o = {}) => ({ id, text, t: null, c: at, at, del: false, ...o });
const of = o => Object.assign(Object.create(null), o);

test('clock: minutes:seconds and hours:minutes:seconds, nothing else', () => {
  assert.equal(N.parseClock('4:10'), 250);
  assert.equal(N.parseClock(' 04:10 '), 250);
  assert.equal(N.parseClock('1:04:10'), 3850);
  assert.equal(N.parseClock('0:00'), 0);
  for (const bad of ['', '4', '4:1', '4:60', '1:60:00', '4:10:10:10', 'abc', '-1:10', '4.10', null, undefined]) assert.equal(N.parseClock(bad), null, String(bad));
  assert.equal(N.fmtClock(250), '4:10');
  assert.equal(N.fmtClock(3850), '1:04:10');
  assert.equal(N.fmtClock(0), '0:00');
});

test('tokens: https links and game times, the rest stays text', () => {
  const t = N.tokens('lost the boar at 4:10, see https://example.com/a?b=1&c=2. then 12:30!');
  assert.deepEqual(t.map(x => x.k), ['text', 'time', 'text', 'link', 'text', 'time', 'text']);
  assert.equal(t[1].t, 250);
  assert.equal(t[3].href, 'https://example.com/a?b=1&c=2');
  assert.equal(t[3].text, 'https://example.com/a?b=1&c=2');
  assert.equal(t[4].text, '. then ');                // the full stop that ended the sentence is not part of the address
  assert.equal(N.tokens('').length, 0);
});

test('tokens: nothing but https becomes a link, and no credentials', () => {
  for (const bad of ['javascript:alert(1)', 'http://example.com', 'data:text/html,<script>alert(1)</script>', 'ftp://example.com', 'file:///etc/passwd',
    'https://user:pw@example.com', 'https://paypal.com@evil.example', 'HTTPS://', 'https://', 'vbscript:x']) {
    assert.ok(N.tokens(bad).every(x => x.k !== 'link'), bad);
  }
  const l = N.tokens('https://example.com/path')[0];
  assert.equal(l.k, 'link');
  assert.ok(l.href.startsWith('https://'));
});

test('tokens: markup is just text (the page writes it with textContent)', () => {
  const html = '<img src=x onerror=alert(1)> <script>alert(1)</script> "><svg onload=alert(1)>';
  const t = N.tokens(html);
  assert.equal(t.length, 1);
  assert.equal(t[0].k, 'text');
  assert.equal(t[0].text, html);
  const mixed = N.tokens('<a href="https://example.com">x</a>');
  assert.ok(mixed.filter(x => x.k === 'link').every(x => x.href.startsWith('https://example.com')));
  assert.ok(!mixed.some(x => x.k === 'link' && /["<>]/.test(x.href)));   // the quote and bracket end the address
});

test('tokens: times only when they are a game time', () => {
  assert.deepEqual(N.tokens('at 10:45pm and ver 1.2:03 and 99:99').map(x => x.k), ['text']);
  assert.equal(N.tokens('boar 4:10', 300)[1].k, 'time');
  assert.equal(N.tokens('boar 61:10', 600).some(x => x.k === 'time'), false);     // after the game ends: left alone
  assert.equal(N.tokens('1:04:10').find(x => x.k === 'time').t, 3850);
});

test('sanitize: a file from the folder is not trusted, note by note', () => {
  const good = { id: 'n1', text: 'x', t: 90, c: 1, at: 5 };
  const raw = JSON.stringify({ v: 2, notes: {
    'good-slug': [good, { id: 'bad id!', text: 'no id', at: 1 }, 'string', null, { id: 'n2', text: 7, t: 'soon', at: 'later' }, { ...good }],
    '../escape': [good], 'with\u0000nul': [good], 'a\\b': [good], ['a'.repeat(200)]: [good],
    '2025-03-13-0116-kaaro-vs-小q是坑': [{ id: 'u1', text: 'unicode name', at: 3 }],
    'up:two words': [{ id: 'u2', text: 'upload', at: 4 }],
    'not-a-list': 'x',
  } });
  const s = N.parse(raw);
  assert.deepEqual(Object.keys(s).sort(), ['2025-03-13-0116-kaaro-vs-小q是坑', 'good-slug', 'up:two words']);
  assert.deepEqual(s['good-slug'].map(x => x.id), ['n1', 'n2']);                    // duplicate id, bad id, non-objects dropped
  assert.deepEqual(s['good-slug'][1], { id: 'n2', text: '', t: null, c: 0, at: 0, del: false });
});

test('sanitize: times and sizes are bounded', () => {
  const s = N.parse(JSON.stringify({ notes: { g: [{ id: 'a', text: 'x'.repeat(N.MAX + 9) + '\r\n', t: 999999999, at: 1 }, { id: 'b', text: 'y', t: -5, at: 1 }, { id: 'c', text: 'z', t: 1.5, at: 1 }, { id: 'd', text: 'w', t: 60, at: 1 }] } }));
  assert.equal(s.g[0].text.length, N.MAX);
  assert.deepEqual(s.g.map(x => x.t), [null, null, null, 60]);
  const many = N.parse(JSON.stringify({ notes: { g: Array.from({ length: 1000 }, (_, i) => ({ id: 'n' + i, text: 't', at: 1 })) } }));
  assert.ok(many.g.length <= N.PER_GAME + 50);
});

test('parse: empty is no notes, broken JSON is null (so the file is left alone)', () => {
  assert.deepEqual(Object.keys(N.parse('')), []);
  assert.deepEqual(Object.keys(N.parse('  \n')), []);
  assert.equal(N.parse('{not json'), null);
  assert.deepEqual(Object.keys(N.parse('[1,2]')), []);
  assert.deepEqual(Object.keys(N.parse('{"v":2}')), []);
});

test('a game named like an object property is just a game', () => {
  const s = N.parse('{"notes":{"__proto__":[{"id":"p","text":"p","at":1}],"constructor":[{"id":"c","text":"c","at":2}]}}');
  assert.equal(Object.getPrototypeOf(s), null);
  assert.equal(s.constructor[0].text, 'c');
  assert.equal({}.text, undefined);                  // nothing leaked onto Object.prototype
  assert.equal({}.p, undefined);
});

test('the first version (one {text, at} per game) becomes one note', () => {
  const s = N.parse('{"v":1,"notes":{"g":{"text":"old note","at":7},"h":{"text":"","at":9}}}');
  assert.equal(s.g.length, 1);
  assert.equal(s.g[0].text, 'old note');
  assert.equal(s.g[0].t, null);
  assert.equal(N.live(s.g).length, 1);
  assert.equal(N.live(s.h).length, 0);              // an empty one shows nothing
});

test('merge: each note keeps the side edited last; notes on one side only are kept', () => {
  const a = of({ g: [n('a', 'mine', 10), n('b', 'only here', 1)] }), b = of({ g: [n('a', 'theirs', 20), n('c', 'only there', 2)], h: [n('z', 'other game', 3)] });
  const m = N.merge(a, b);
  assert.deepEqual(m.g.map(x => [x.id, x.text]).sort(), [['a', 'theirs'], ['b', 'only here'], ['c', 'only there']]);
  assert.equal(m.h[0].text, 'other game');
  assert.ok(N.same(N.merge(a, b), N.merge(b, a)));  // same answer either way round
});

test('merge: a deleted note is not brought back by the other side', () => {
  const m = N.merge(of({ g: [n('a', 'text', 30, { del: true })] }), of({ g: [n('a', 'text', 20)] }));
  assert.equal(m.g[0].del, true);
  assert.equal(N.live(m.g).length, 0);
  const back = N.merge(of({ g: [n('a', 'text', 40)] }), m);                          // restored later: wins
  assert.equal(N.live(back.g).length, 1);
});

test('live: general notes first, then by game time', () => {
  const l = N.live([n('t2', 'late', 1, { t: 600 }), n('g2', 'general two', 5), n('t1', 'early', 2, { t: 60 }), n('g1', 'general one', 3), n('gone', 'x', 9, { del: true })]);
  assert.deepEqual(l.map(x => x.id), ['g1', 'g2', 't1', 't2']);
});

test('serialize round-trips, and same() tells when nothing changed', () => {
  const a = of({ g: [n('a', 'hello\nworld', 3, { t: 90 })], empty: [] });
  const back = N.parse(N.serialize(a));
  assert.deepEqual(Object.keys(back), ['g']);       // a game with no notes is not written
  assert.deepEqual(back.g, a.g);
  assert.ok(N.same(back, of({ g: a.g })));
  assert.ok(!N.same(back, of({ g: [n('a', 'hello', 3, { t: 90 })] })));
  assert.ok(!N.same(back, of({})));
});

test('snippet: one line, trimmed, with an ellipsis only when cut', () => {
  assert.equal(N.snippet('  lost the\n\n boar  fight  '), 'lost the boar fight');
  const s = N.snippet('word '.repeat(40), 20);
  assert.ok(s.length <= 20 && s.endsWith('…'));
  assert.equal(N.snippet(''), '');
});
