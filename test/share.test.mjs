// Pure share-card functions, run against the committed showcase game. `npm test`
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildCardData, generateShareCardSVG } = require('../assets/share-card.js');
const { buildShareText } = require('../assets/share-text.js');

// a fixed game: its recorder played in it and is already numbered 1, as load.js would number it
const slug = '2026-11-20-0142-kaaro-vs-frozensoul';
const raw = readFileSync(new URL(`../data/showcase/${slug}.js`, import.meta.url), 'utf8');
const match = () => JSON.parse(raw.slice('window.MATCH = '.length).trim().replace(/;$/, ''));

test('card data holds this game’s facts', () => {
  const m = match(), d = buildCardData(m, { reveal: true, slug });
  assert.equal(d.date, slug.slice(0, 10));
  assert.equal(d.map, m.map.name);
  assert.equal(d.players.length, 2);
  assert.ok(d.players.every(p => p.villagers > 0 && p.buildings > 0));
  assert.equal(d.result, m.resign[0].p === 1 ? 'loss' : 'win');
  assert.ok(generateShareCardSVG(d).includes(`${d.players[d.winner].name} WINS`));
});

test('card is 1200x630 and shows both players', () => {
  const svg = generateShareCardSVG(buildCardData(match(), { reveal: true, slug }));
  assert.match(svg, /^<svg [^>]*width="1200" height="630"/);
  for (const p of match().players) assert.ok(svg.includes(p.name));
});

test('hostile names cannot add markup to the card', () => {
  const m = match(), evil = '"><script>x</script>&';
  m.players.forEach(p => { p.name = evil; p.civ = evil; }); m.map.name = evil;
  const svg = generateShareCardSVG(buildCardData(m, { reveal: true, slug, mapImage: 'data:image/svg+xml;base64,PHN2Zz4=', link: 'https://x/"><b>' }));
  assert.ok(!svg.includes('<script'));
  assert.ok(!svg.includes('<b>'));
  assert.ok(!svg.includes('<image'), 'only png/jpeg data URLs may be embedded');
});

test('an unfinished or watched game claims no result', () => {
  const m = match(); m.resign = [];
  assert.equal(buildCardData(m, { reveal: true }).result, 'unknown');
  assert.ok(generateShareCardSVG(buildCardData(m, { reveal: true })).includes('RESULT —'));
  const w = match(); w.spectated = true;
  assert.equal(buildCardData(w, { reveal: true }).result, 'unknown');
});

test('a watched game with a resign names the winner', () => {
  const m = match(); m.spectated = true;
  const d = buildCardData(m, { reveal: true }), name = d.players[d.winner].name;
  assert.notEqual(d.players[d.winner].name, m.players.find(p => p.n === m.resign[0].p).name);
  assert.ok(generateShareCardSVG(d).includes(`${name} WINS`));
  assert.ok(buildShareText(d).includes(`${name} won.`));
});

test('share text never invents a link', () => {
  const none = buildShareText(buildCardData(match(), { reveal: true, slug }));
  assert.ok(!/https?:\/\//.test(none));
  assert.match(none, /npx aoe2-hawkeye/);
  const linked = buildShareText(buildCardData(match(), { reveal: true, slug, link: 'https://example.test/match.html?m=a' }));
  assert.match(linked, /https:\/\/example\.test\/match\.html\?m=a/);
});

test('a card is spoiler-free unless asked: no result, winner or length', () => {
  const m = match(), d = buildCardData(m, { slug }), svg = generateShareCardSVG(d), text = buildShareText(d);
  assert.equal(d.revealed, false);
  assert.equal(d.result, 'unknown'); assert.equal(d.winner, null); assert.equal(d.duration, null);
  assert.match(svg, /RESULT HIDDEN/);
  assert.ok(!/ WINS/.test(svg), 'no winner on the card');
  assert.ok(!/ won\./.test(text) && !/ in \d+:\d\d/.test(text), 'no winner or length in the text');
  assert.match(text, /npx aoe2-hawkeye/);
});

test('the same card with the box ticked carries the result and length', () => {
  const d = buildCardData(match(), { slug, reveal: true });
  assert.equal(d.revealed, true);
  assert.ok(d.duration > 0);
  assert.ok(/ WINS/.test(generateShareCardSVG(d)));
  assert.match(buildShareText(d), / in \d+:\d\d/);
});
