// Notes on a game: what is kept, merged and trusted from the folder file. Pure parts only. `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../assets/notes.js');                       // no window: it exposes the pure parts as globalThis.HKNotes
const N = globalThis.HKNotes;
const note = (text, at) => ({ text, at });
const of = o => Object.assign(Object.create(null), o);

test('parse: empty is no notes, broken JSON is null (so the file is left alone)', () => {
  assert.deepEqual(Object.keys(N.parse('')), []);
  assert.deepEqual(Object.keys(N.parse('  \n')), []);
  assert.equal(N.parse('{not json'), null);
  assert.deepEqual(Object.keys(N.parse('{"v":1}')), []);
});

test('parse: a file from the folder is not trusted', () => {
  const raw = JSON.stringify({ v: 1, notes: {
    'good-slug': { text: 'x', at: 5 },
    'up:2026-12-01-1200-a-vs-b': { text: 'upload', at: 6 },
    '../escape': { text: 'no', at: 1 },
    'with\u0000nul': { text: 'no', at: 1 },
    'a\\b': { text: 'no', at: 1 },
    '2025-03-13-0116-kaaro-vs-小q是坑': { text: 'unicode name', at: 3 },
    'two words': { text: 'upload from a file with a space', at: 4 },
    'str': 'not an object',
    'bad-at': { text: 7, at: 'later' },
    ['a'.repeat(200)]: { text: 'too long a key', at: 1 },
  } });
  const n = N.parse(raw);
  assert.deepEqual(Object.keys(n).sort(), ['2025-03-13-0116-kaaro-vs-小q是坑', 'bad-at', 'good-slug', 'two words', 'up:2026-12-01-1200-a-vs-b']);
  assert.deepEqual(n['bad-at'], { text: '', at: 0 });
});

test('parse: a game named like an object property is just a game', () => {
  const n = N.parse('{"notes":{"__proto__":{"text":"p","at":1},"constructor":{"text":"c","at":2}}}');
  assert.equal(Object.getPrototypeOf(n), null);
  assert.equal(n.constructor.text, 'c');
  assert.equal({}.text, undefined);                  // nothing leaked onto Object.prototype
});

test('notes are capped and line endings are normalised', () => {
  const n = N.parse(JSON.stringify({ notes: { a: { text: 'x'.repeat(N.MAX + 50) + '\r\n', at: 1 } } }));
  assert.equal(n.a.text.length, N.MAX);
  assert.equal(N.tidy('a\r\nb\rc'), 'a\nb\nc');
});

test('merge: the note edited last wins; a game on one side only is kept', () => {
  const a = of({ one: note('mine', 10), two: note('only here', 1) }), b = of({ one: note('theirs', 20), three: note('only there', 2) });
  const m = N.merge(a, b);
  assert.equal(m.one.text, 'theirs');
  assert.equal(m.two.text, 'only here');
  assert.equal(m.three.text, 'only there');
  assert.equal(N.merge(b, a).one.text, 'theirs');   // same answer either way round
});

test('merge: clearing a note is not undone by the other side', () => {
  const m = N.merge(of({ g: note('', 30) }), of({ g: note('old text', 20) }));
  assert.equal(m.g.text, '');
  assert.equal(N.filled(m.g), false);
});

test('serialize round-trips, and same() tells when nothing changed', () => {
  const a = of({ g: note('hello\nworld', 3) });
  const back = N.parse(N.serialize(a));
  assert.deepEqual(back, a);
  assert.ok(N.same(a, back));
  assert.ok(!N.same(a, of({ g: note('hello', 3) })));
  assert.ok(!N.same(a, of({})));
});

test('snippet: one line, trimmed, with an ellipsis only when cut', () => {
  assert.equal(N.snippet('  lost the\n\n boar  fight  '), 'lost the boar fight');
  const s = N.snippet('word '.repeat(40), 20);
  assert.ok(s.length <= 20 && s.endsWith('…'));
  assert.equal(N.snippet(''), '');
});
