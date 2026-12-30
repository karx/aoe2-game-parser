// Browser smoke test for the built site: landing, library, About, upload a real replay, the three match views,
// the header on every page, deep links (library settings, overview sections, map and flows #t=), errors.
// Checks a clean console and that the only outside request is the Pyodide runtime.
//
//   python tools/build.py --out _site        (venv python; needs tools/bootstrap.py once)
//   npm install && npm run smoke
//
// Env: SITE (default _site), CHROME (default: installed Google Chrome),
//      SAMPLE (a 1v1 .aoe2record; default: aoc-mgz's de-66.3 test replay from vendor-aoc-mgz).
import { createServer } from 'node:http';
import { readFile, stat, writeFile, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // not .pathname: that is "/D:/..." on Windows
const SITE = path.resolve(ROOT, process.env.SITE || '_site');
const SAMPLE = process.env.SAMPLE || path.join(ROOT, 'vendor-aoc-mgz/tests/recs/de-66.3.aoe2record');
const RUNTIME = 'https://cdn.jsdelivr.net/pyodide/';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.zip': 'application/zip', '.woff2': 'font/woff2', '.txt': 'text/plain', '.json': 'application/json' };

if (!existsSync(path.join(SITE, 'index.html'))) { console.error(`no site in ${SITE}: run python tools/build.py --out _site`); process.exit(2); }

const server = createServer(async (req, res) => {
  const p = path.join(SITE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  try {
    const f = (await stat(p)).isDirectory() ? path.join(p, 'index.html') : p;
    res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(await readFile(f));
  } catch { res.writeHead(404); res.end('not found'); }
}).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;

let failed = 0;
const check = (cond, msg) => { if (cond) console.log('  ok  ', msg); else { failed++; console.log('  FAIL', msg); } };

const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, channel: process.env.CHROME ? undefined : 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const logs = [], outside = new Set();
const noIcons = m => m.location().url.endsWith('/data/icons/index.js');      // optional and never published: a 404 is the normal case
page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/^Hawkeye: /.test(m.text()) && !noIcons(m)) logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
ctx.on('request', r => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(BASE) && !u.startsWith(RUNTIME)) outside.add(u); });

console.log('landing');
await page.goto(BASE);
check(/AoE2 replay/.test(await page.textContent('h1')), 'h1 says what it is');
check(await page.locator('.hero .btn.primary').count() === 1, 'one orange action in the hero');
check(/never uploaded/.test(await page.textContent('.trust')), 'trust line next to the action');
await page.waitForSelector('#secShowcase tbody tr');
const showcaseGame = await page.$eval('#secShowcase tbody tr a.vs', a => a.getAttribute('href'));
check(await page.locator('#sample:not([hidden])').count() === 1, 'showcase sample link');
check(await page.getAttribute('#top nav.site a[aria-current="page"]', 'href') === 'index.html', 'header: Library is the current place');
check(await page.locator('#top a[href="about.html"]').count() === 1 && await page.locator('#top a[href="index.html#upload"]').count() === 1, 'header: About and Open a replay');
await page.fill('#filter', 'zzzz-no-such-player');
check(await page.isVisible('#empty') && /zzzz-no-such-player/.test(await page.textContent('#emptyMsg')), 'filter empty state names the filter');
check(new URL(page.url()).searchParams.get('q') === 'zzzz-no-such-player', 'library: search kept in the address');
await page.click('#clearFilter');
check(!(await page.isVisible('#empty')) && !new URL(page.url()).search, 'clear filter clears the address too');

console.log('library deep links');
const showcase = await page.locator('#secShowcase tbody tr').count();
const maps = await page.$$eval('#fMap option', o => o.length - 1);
await page.goto(BASE + 'index.html?group=map');
await page.waitForSelector('#groups section.lib');
check(await page.locator('#groups section.lib').count() === maps && await page.inputValue('#fGroup') === 'map', `?group=map: one group per map (${maps})`);
await page.goto(BASE + 'index.html?sort=long&group=none');
await page.waitForSelector('#groups tbody tr');
const lens = await page.$$eval('#groups tbody tr td.val', t => t.map(x => x.textContent.split(':').reduce((a, b) => a * 60 + +b, 0)));
check(lens.length === showcase && lens.every((v, i) => !i || lens[i - 1] >= v), '?sort=long: longest first');
await page.goto(BASE + 'index.html?result=loss&spoilers=show');
await page.waitForSelector('#groups tbody tr, #empty:not([hidden])');
check(/of \d+ games/.test(await page.textContent('#libCount')) && await page.isVisible('#clearAll'), '?result=loss (results shown): filtered count and a clear button');
const civ = await page.$eval('#fCiv option:nth-child(2)', o => o.value);
await page.selectOption('#fCiv', civ);
check(new URL(page.url()).searchParams.get('civ') === civ && (await page.$$eval('#groups tbody tr', r => r.map(x => x.textContent))).every(t => t.includes(civ)), 'civ filter: every row has the civ, and the address says so');
await page.goto(BASE + 'index.html?map=No%20Such%20Map');
await page.waitForSelector('#empty:not([hidden])');
check(/map No Such Map/.test(await page.textContent('#emptyMsg')), 'unknown map in the address: empty state says why');
await page.goto(BASE + '#upload');
await page.waitForFunction(() => document.activeElement.id === 'pick', null, { timeout: 5000 }).catch(() => {});
check(await page.evaluate(() => document.activeElement.id) === 'pick', '#upload lands on the replay picker');

console.log('about');
await page.goto(BASE + 'about.html');
check(await page.getAttribute('#top nav.site a[aria-current="page"]', 'href') === 'about.html', 'header: About is the current place');
check(await page.$$eval('#toc a', as => as.every(a => document.getElementById(a.hash.slice(1)))), 'about: every index link has a section');
check(await page.locator('#self-host #runCmd').count() === 1 && await page.locator('#glossary dt').count() >= 6, 'about: self-host and glossary');
const readme = await readFile(path.join(ROOT, 'README.md'), 'utf8');
const prompt = (/### Or ask your agent[\s\S]*?```text\r?\n([\s\S]*?)\r?\n```/.exec(readme) || [])[1];
check(prompt && (await page.textContent('#agentPrompt')) === prompt.replace(/\r\n/g, '\n'), 'about: agent prompt is identical to README');

const dir = await mkdtemp(path.join(tmpdir(), 'hawkeye-smoke-'));
const garbage = path.join(dir, 'garbage.aoe2record');
await writeFile(garbage, Buffer.alloc(4096, 7));
console.log('upload');
await page.goto(BASE);
await page.waitForSelector('#libwrap:not([hidden])');
if (existsSync(SAMPLE)) {
  const t0 = Date.now();
  await page.setInputFiles('#file', SAMPLE);
  await page.waitForSelector('.job.ok, .job.err', { timeout: 180000 });
  check(await page.locator('.job.ok').count() === 1, `sample parsed in ${((Date.now() - t0) / 1000).toFixed(1)}s (cold, includes the runtime)`);
  check(await page.locator('#secUp tbody tr').count() >= 1, 'upload listed under Your uploads');
} else console.log('  skip  no sample replay at', SAMPLE);
await page.setInputFiles('#file', garbage);
await page.waitForFunction(() => document.querySelectorAll('.job.err').length >= 1, null, { timeout: 120000 });
check(/cannot read/.test(await page.textContent('.job.err')), 'a damaged file gets a readable error');

// Localized replays: the age-up notice is in the player's language (Spanish, Traditional Chinese)
const LOCALIZED = { 'de-37.0.aoe2record': 2, 'de-66.6.aoe2record': 5 };
for (const [name, ages] of Object.entries(LOCALIZED)) {
  const file = path.join(path.dirname(SAMPLE), name);
  if (!existsSync(file)) { console.log('  skip  no', name); continue; }
  const before = await page.locator('.job.ok').count();
  await page.setInputFiles('#file', file);
  await page.waitForFunction(n => document.querySelectorAll('.job.ok').length > n, before, { timeout: 120000 });
  const got = await page.evaluate(async f => {
    for (const e of await HK.uploads.list()) { const m = JSON.parse(await HK.uploads.get(e.slug)); if (m.file === f) return { ages: m.ages.length, unresolved: m.unresolved }; }
  }, name);
  check(got && got.ages === ages, `${name}: ${ages} age-ups found from non-English notices (got ${got && got.ages})`);
}

console.log('match views');
const review = await page.getAttribute('.job.ok a.btn', 'href').catch(() => null)
  || 'match.html?m=' + encodeURIComponent(await page.$eval('#secShowcase tbody tr a.vs', a => new URL(a.href).searchParams.get('m')));
await page.goto(BASE + review);
await page.waitForSelector('.h2h tbody tr');
check(/vs/.test(await page.textContent('h1')), 'overview: matchup is the h1');
check(await page.locator('.strip').count() === 2, 'overview: two age strips');
check(await page.locator('.h2h tbody tr').count() === 6, 'overview: six head-to-head rows');
const tab = async () => page.textContent('#top nav.tabs a[aria-current="page"]');
check(await tab() === 'Overview' && await page.locator('#top .crumbs a[href="index.html"]').count() === 1, 'overview: Overview tab current, breadcrumb back to the Library');
const ids = ['summary', 'notes', 'story', 'versus', 'economy', 'military', 'build', 'views', 'share', 'details'];
check((await page.$$eval('#toc a', as => as.map(a => a.hash.slice(1)))).join() === ids.join() && await page.evaluate(ids => ids.every(i => document.getElementById(i)), ids), 'overview: in-page index matches the sections, in order');
console.log('notes');
const addNote = async (text, at) => {
  await page.fill('#noteNew', text);
  await page.fill('form:has(#noteNew) input', at || '');
  await page.click('form:has(#noteNew) button:has-text("Add note")');
};
const items = () => page.locator('.noteItem').count();
await addNote('first <img src=x onerror=window.__pwned=1> <script>window.__pwned=2</script> javascript:window.__pwned=3 https://example.com/x. [x](javascript:window.__pwned=4) https://u:p@evil.example');
check(await items() === 1, 'notes: a note is added');
check(await page.locator('.notePanel img, .notePanel script, .notePanel svg, .notePanel iframe').count() === 0 && await page.evaluate(() => !window.__pwned), 'notes: markup typed in a note stays text and runs nothing');
const links = await page.$$eval('.noteBody a', as => as.map(a => [a.getAttribute('href'), a.rel, a.target]));
check(links.length === 1 && links[0][0] === 'https://example.com/x' && /noopener/.test(links[0][1]) && links[0][2] === '_blank', 'notes: only the https address is a link (not javascript:, not one with credentials), and it opens safely');
check(await page.evaluate(() => ![...document.querySelectorAll('.notePanel *')].some(e => [...e.attributes].some(a => /^on/i.test(a.name)))), 'notes: no event-handler attributes in the panel');
await addNote('lost the boar fight, see also 2:00', '4:10');
check(await items() === 2, 'notes: a game keeps more than one');
check(await page.locator('.noteItem').nth(1).locator('a.tm[href*="map.html?m="][href$="#t=250"]').count() === 1, 'notes: a note pinned to 4:10 opens the map at 250 s');
check(await page.locator('.noteItem').nth(1).locator('.noteBody a.tm[href$="#t=120"]').count() === 1, 'notes: a time written inside a note links to the map too');
await addNote('x', '4:99');
check(await page.locator('form:has(#noteNew) .err').isVisible() && await items() === 2, 'notes: a time that is not minutes:seconds is refused, with a reason');
await page.fill('form:has(#noteNew) input', '');
await page.fill('#noteNew', '');
await page.locator('.noteItem').nth(0).getByRole('button', { name: 'Delete' }).click();
check(await items() === 1, 'notes: delete removes the note');
await page.getByRole('button', { name: 'Undo' }).click();
check(await items() === 2, 'notes: undo brings it back');
await page.locator('.noteItem').nth(1).getByRole('button', { name: 'Edit' }).click();
await page.fill('.noteItem textarea', 'edited boar note');
await page.click('.noteItem button:has-text("Save")');
check(/edited boar note/.test(await page.locator('.noteItem').nth(1).textContent()) && await page.locator('.noteItem form').count() === 0, 'notes: edit saves in place');
await page.reload();
await page.waitForSelector('.noteItem');
check(await items() === 2, 'notes: still there after a reload');
await page.goto(BASE + 'index.html?q=edited%20boar');
await page.waitForSelector('.noteSnip');
check(/edited boar/.test(await page.textContent('.noteSnip')) && await page.locator('a', { hasText: /^notes 2 ▸$/ }).count() === 1, 'notes: the library searches them, shows a snippet and how many there are');
check(/kept in this browser/i.test(await page.textContent('#notesFolder')), 'notes: the library says where they are kept');
await page.evaluate(() => localStorage.removeItem('hk-notes'));
await page.goto(BASE + review);
await page.waitForSelector('.h2h tbody tr');
check(await page.locator('#moments a[href*="map.html?m="][href*="#t="]').count() >= 3, 'overview: key moments link into the map at their time');
check(await page.locator('#bo .bo ol li').count() > 10 && await page.locator('#eco .cmp tbody tr').count() >= 6, 'overview: build order and economy deep dives filled');
const q = review.slice(review.indexOf('?'));
await page.goto(BASE + 'match.html' + q + '#build');
await page.waitForSelector('#bo .bo');
await page.waitForTimeout(300);
check(await page.$eval('#build', d => d.open) && await page.textContent('#toc a[aria-current]') === 'Build order', '#build: section open, index marks it');
const mom = await page.$eval('#moments a', a => ({ href: a.getAttribute('href'), t: a.querySelector('.t').textContent }));
await page.goto(BASE + mom.href);
await page.waitForFunction(t => document.getElementById('clock') && document.getElementById('clock').textContent === t, mom.t, { timeout: 20000 }).catch(() => {});
check(await page.textContent('#clock') === mom.t && await tab() === 'Map', `key moment opens the map at ${mom.t}, Map tab current`);
check(await page.$eval('#cv', c => c.width > 0 && c.height > 0), 'map.html: canvas drawn');
await page.click('#asks button:nth-child(2)');
check(await page.locator('#findings .layer').count() > 0 && await page.locator('#track .find').count() === await page.locator('#findings .layer').count(), 'map: a question lists its findings and marks them on the timeline');
await page.click('#findings .layer'); await page.waitForTimeout(100);
check(parseFloat(await page.textContent('#bZoom')) > 1, 'map: a finding zooms to its place');
await page.keyboard.press('0');
check(await page.textContent('#bZoom') === '1.0×', 'map: 0 shows the whole map again');
await page.goto(BASE + 'flows.html' + q); await page.waitForSelector('#moments .mom');
const place = await page.$eval('#moments a[href*="&z="]', a => a.getAttribute('href'));
await page.goto(BASE + place); await page.waitForTimeout(800);
check(await page.textContent('#bZoom') === '3.5×', 'flows: a moment opens the map at its place');
await page.goto(BASE + 'flows.html' + q + '#t=60');
await page.waitForSelector('#top nav.tabs a[aria-current="page"]', { timeout: 20000 });
await page.waitForTimeout(1200);
check(await tab() === 'Flows' && await page.$eval('#cv', c => c.width > 0 && c.height > 0), 'flows.html: canvas drawn, Flows tab current');
check(/pinned/.test(await page.textContent('#pin')) && await page.textContent('#rdT') === '1:00', 'flows #t=60: opens pinned at 1:00');
await page.goto(BASE + 'habits.html' + q);
await page.waitForSelector('#mixRows .lab', { timeout: 20000 });
check(await tab() === 'Habits' && await page.locator('#mixRows .lab').count() > 3 && await page.locator('#gapCols h3').count() === 2, 'habits.html: command mix and queue gaps drawn, Habits tab current');

console.log('phone');
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
const pp = await phone.newPage();
pp.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/^Hawkeye: /.test(m.text()) && !noIcons(m)) logs.push(`phone ${m.type()}: ${m.text()}`); });
pp.on('pageerror', e => logs.push('phone pageerror: ' + e.message));
await pp.goto(BASE + showcaseGame);
await pp.waitForSelector('#moments li');
check(await pp.$$eval('details.dd', ds => ds.every(d => !d.open)), 'phone: deep dives start closed');
await pp.evaluate(() => scrollTo(0, 1500)); await pp.waitForTimeout(200);
check(await pp.$eval('#toc', t => Math.round(t.getBoundingClientRect().top)) === 0, 'phone: the in-page index sticks to the top');
check(await pp.$$eval('#top a', as => as.filter(a => a.offsetParent && !a.classList.contains('skip')).every(a => a.getBoundingClientRect().height >= 44)), 'phone: header targets are 44px');
await pp.goto(BASE); await pp.waitForSelector('#groups tbody tr');
const shut = !(await pp.isVisible('#fMap'));
await pp.click('#moreCtl');
check(shut && await pp.isVisible('#fMap') && await pp.getAttribute('#moreCtl', 'aria-expanded') === 'true', 'phone: library filters one tap away');
const wide = [];
for (const u of ['', 'about.html', showcaseGame, showcaseGame.replace('match.html', 'map.html'), showcaseGame.replace('match.html', 'flows.html')]) {
  const pg = await phone.newPage(); await pg.goto(BASE + u); await pg.waitForTimeout(1500);
  if (await pg.evaluate(() => innerWidth) !== 390) wide.push(u || 'index'); await pg.close();
}
check(!wide.length, 'phone: no page is wider than the screen' + (wide.length ? ': ' + wide.join(', ') : ''));
await phone.close();
await page.goto(BASE + 'match.html?m=no-such-game');
await page.waitForSelector('.fail h1');
check(await page.locator('.fail a.btn.primary[href="index.html"]').count() === 1, 'missing game: page with a way back');

console.log('spoiler wall');
const WORDS = /\b(won|wins?|resigned|victory|defeat|loss)\b/i;
const pageText = () => page.evaluate(() => [document.title, document.body.innerText, ...[...document.querySelectorAll('meta[property^="og:"],meta[name^="twitter:"],meta[name=description]')].map(m => m.content)].join('\n'));
const reset = async () => { await page.evaluate(() => { try { localStorage.removeItem('hk-spoilers'); } catch {} }); };
await reset();
// the library: Auto hides showcase results, with a button per row
await page.goto(BASE); await page.waitForSelector('#secShowcase tbody tr');
const tableText = () => page.$eval('#secShowcase', e => e.innerText);
check(!WORDS.test(await tableText()), 'library (Auto): no result words in the showcase rows');
const rowBtns = await page.locator('#secShowcase tbody td.res button.redact').count();
check(rowBtns === showcase, `library (Auto): a reveal button on every showcase row (${rowBtns})`);
const small = await page.$$eval('#secShowcase button.redact', b => b.filter(x => { const r = x.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length);
check(small === 0, 'library: reveal buttons are 44px');
check(await page.$eval('#secShowcase tbody tr', r => r.getBoundingClientRect().height) >= 44, 'library: rows are 44px');
// keyboard: Tab to the first reveal, Enter, the winner appears and focus lands on it
await page.focus('#secShowcase td.res button.redact');
await page.keyboard.press('Enter');
check(await page.$eval('#secShowcase tbody tr td.res', t => /\S/.test(t.innerText) && !t.querySelector('button')), 'library: Enter on a reveal shows that row’s winner');
check(await page.evaluate(() => !!document.activeElement.closest('td.res')), 'library: focus stays on the revealed winner');
check(await page.locator('#secShowcase td.res button.redact').count() === showcase - 1, 'library: only that row was revealed');
// the result filter does not tell what a hidden result is
await page.goto(BASE + 'index.html?result=win'); await page.waitForFunction(() => document.getElementById('resultNote').textContent);
check(await page.locator('#groups tbody tr:has(a.vs[href*="m=20"])').count() === 0 && /hidden result/.test(await page.textContent('#resultNote')), 'library: a result filter leaves hidden games out and says so');
// Strict: the length goes too, and so does sorting by it
await page.goto(BASE + 'index.html?spoilers=strict&sort=long'); await page.waitForSelector('#secShowcase tbody tr');
check(await page.locator('#secShowcase td.val button.redact').count() === showcase, 'library (Strict): lengths are hidden');
check(await page.$eval('#fSort option[value=long]', o => o.disabled) && /off while lengths are hidden/.test(await page.textContent('#sortNote')), 'library (Strict): sort by length is off, with a note');
check(await page.locator('#secShowcase tbody tr a.vs').first().getAttribute('href').then(h => /spoilers=strict/.test(h)), 'library: a link’s request follows into the game links');
// the match page
const game = BASE + showcaseGame;
await page.goto(game); await page.waitForSelector('#summary .redact');
check(!WORDS.test(await pageText()), 'overview (Auto): no result words in the page, title or social tags');
check(await page.locator('#summary .redact').count() === 1 && await page.$eval('#summary .redact', b => b.getAttribute('aria-label')) === 'Reveal result', 'overview: one reveal for the result, labelled for a screen reader');
check(/\d+:\d\d/.test(await page.textContent('#summary')), 'overview (Hide): the length is shown');
await page.focus('#summary .redact'); await page.keyboard.press('Space');
check(WORDS.test(await page.$eval('#summary', e => e.innerText)), 'overview: Space reveals the result');
check(/Result revealed/.test(await page.evaluate(() => new Promise(r => setTimeout(() => r(document.querySelector('[role=status][aria-live]').textContent), 200)))), 'overview: the reveal is announced politely');
await page.goto(game + '&spoilers=strict'); await page.waitForSelector('#summary .redact');
check(!/\d+:\d\d game time/.test(await pageText()) && !/\b\d+:\d\d\b.*game time/.test(await page.textContent('#top .meta')), 'overview (Strict): no game length in the page or header');
check(!WORDS.test(await pageText()), 'overview (Strict): still no result words');
await page.click('#summary .redact >> nth=-1').catch(() => {});
await page.goto(game + '&spoilers=show'); await page.waitForSelector('#summary');
check(WORDS.test(await page.$eval('#summary', e => e.innerText)) && await page.locator('#summary .redact').count() === 0, 'overview (Show): the result is there');
// the header control, the saved setting and a link that overrides it
await page.goto(game); await page.waitForSelector('#summary');
await page.click('.spoilBtn'); await page.check('#spoilPanel input[value=show]');
check(await page.evaluate(() => JSON.parse(localStorage.getItem('hk-spoilers')).mode) === 'show', 'setting: Show is remembered in this browser');
await page.goto(game); await page.waitForSelector('#summary');
check(await page.locator('#summary .redact').count() === 0, 'setting: it holds on the next visit');
await page.goto(game + '&spoilers=hide'); await page.waitForSelector('#summary .redact');
check(await page.locator('#summary .redact').count() === 1 && /link/i.test(await page.evaluate(() => { document.querySelector('.spoilBtn').click(); return document.querySelector('#spoilPanel').innerText; })), 'setting: ?spoilers=hide beats the saved setting, and the panel says it is from the link');
await page.click('#spoilPanel >> text=Reveal all on this page');
check(await page.locator('#summary .redact').count() === 0, 'setting: Reveal all on this page');
await reset();
// the map and flows
for (const v of ['map', 'flows']) {
  await page.goto(BASE + v + '.html?' + new URL(game).searchParams.toString()); await page.waitForSelector('#resSlot .redact');
  check(!WORDS.test(await pageText()), `${v} (Auto): no result words in the page`);
}
// the share card: spoiler-free unless ticked, and a link that asks the reader for the same
await page.goto(game); await page.waitForSelector('#summary'); await page.click('#bShare');
check(await page.isChecked('#cardSpoil') === false && !/ won\.| in \d+:\d\d/.test(await page.getAttribute('#shareImg', 'alt')), 'share: the card text is spoiler-free by default');
await page.check('#cardSpoil');
check(/ in \d+:\d\d/.test(await page.getAttribute('#shareImg', 'alt')), 'share: ticking the box puts the result and length on the card');
{
  const b2 = await chromium.launch({ executablePath: process.env.CHROME || undefined, channel: process.env.CHROME ? undefined : 'chrome', args: ['--host-resolver-rules=MAP hawkeye.test 127.0.0.1'] });
  const p2 = await (await b2.newContext()).newPage();
  const at = u => `http://hawkeye.test:${server.address().port}/${u}`;
  const link = async u => { await p2.goto(at(u)); await p2.waitForSelector('#summary'); await p2.click('#bShare'); return p2.getAttribute('#shareImg', 'alt'); };
  check(/match\.html\?m=[^\s&]+&spoilers=hide/.test(await link(showcaseGame)), 'share link (Auto, showcase): carries ?spoilers=hide');
  check(/&spoilers=strict/.test(await link(showcaseGame + '&spoilers=strict')), 'share link (Strict): carries ?spoilers=strict');
  check(!/spoilers=/.test(await link(showcaseGame + '&spoilers=show')), 'share link (Show): carries nothing');
  await b2.close();
}
// published games carry no chat; an upload does
check(await page.evaluate(() => document.getElementById('chatSec').hidden), 'chat: none on a published showcase game');
const CHATFILE = path.join(path.dirname(SAMPLE), 'de-26.18.aoe2record');
if (existsSync(CHATFILE)) {
  await page.goto(BASE); await page.waitForSelector('#libwrap:not([hidden])');
  const before = await page.locator('.job.ok').count();
  await page.setInputFiles('#file', CHATFILE);
  await page.waitForFunction(n => document.querySelectorAll('.job.ok').length > n, before, { timeout: 120000 });
  const slug = await page.evaluate(async () => { for (const e of await HK.uploads.list()) { const m = JSON.parse(await HK.uploads.get(e.slug)); if (m.file === 'de-26.18.aoe2record') return e.slug; } });
  await page.goto(BASE + 'match.html?m=up:' + encodeURIComponent(slug)); await page.waitForSelector('#summary');
  check(await page.locator('#summary .redact').count() === 0 && WORDS.test(await page.$eval('#summary', e => e.innerText)), 'upload (Auto): your own game shows its result');
  check(await page.isVisible('#chatSec') && !await page.isVisible('#chatList li'), 'chat: the section is there for an upload, closed until you open it');
  await page.click('#bChat'); await page.waitForSelector('#chatList li');
  const all = await page.locator('#chatList li').count();
  check(all >= 5 && await page.locator('#chatList li a.t, #chatList li .t').count() >= 5, `chat: ${all} lines with their times`);
  check(await page.locator('#chatFilter select').count() === 0 && /17 lines/.test(await page.textContent('#chatFilter')), 'chat: with one kind of line there is no filter to offer');
  // a made-up game with team chat and a lobby line, to drive the filters (chat is typed by anyone, so one line carries markup)
  const synth = await page.evaluate(async slug => {
    const e = (await HK.uploads.list()).find(x => x.slug === slug), m = JSON.parse(await HK.uploads.get(slug));
    m.chat = [{ t: 200, p: 1, msg: 'glhf', ch: 'a' }, { t: 61000, p: 1, msg: 'need wood', ch: 't' }, { t: 70000, p: 2, msg: '<img src=x onerror=alert(1)>', ch: 'a' }, { t: 90000, p: 2, msg: 'ok', ch: 't' }, { t: 100000, p: 1, msg: 'gg', ch: 'a' }];
    const id = slug + '-chat'; m.slug = id;
    await HK.uploads.put({ ...e, slug: id, chat: m.chat.length }, JSON.stringify(m)); return id;
  }, slug);
  await page.goto(BASE + 'match.html?m=up:' + encodeURIComponent(synth)); await page.waitForSelector('#summary');
  await page.click('#bChat'); await page.waitForSelector('#chatList li');
  const opts = await page.$$eval('#chatFilter option', o => o.map(x => x.value));
  check(opts.join() === 'all,a,t,lobby', `chat: filters offered (${opts.join(', ')})`);
  const count = () => page.locator('#chatList li').count();
  const total = await count();
  await page.selectOption('#chatFilter select', 't'); check(await count() === 2, 'chat: Team keeps the team lines');
  await page.selectOption('#chatFilter select', 'a'); check(await count() === 2, 'chat: Everyone keeps game chat without the lobby');
  await page.selectOption('#chatFilter select', 'lobby'); check(await count() === 1, 'chat: Before the game keeps the lobby');
  await page.selectOption('#chatFilter select', 'all'); check(await count() === total, 'chat: All brings them back');
  // chat is typed by anyone: nothing in it becomes markup
  check(await page.locator('#chatList script, #chatList img').count() === 0, 'chat: lines are text');
  // under Hide, goodbyes sit behind the wall
  await page.goto(BASE + 'match.html?m=up:' + encodeURIComponent(synth) + '&spoilers=hide'); await page.waitForSelector('#summary .redact');
  await page.click('#bChat'); await page.waitForSelector('#chatList li');
  const walled = await page.locator('#chatList li.wall').count();
  check(walled >= 1 && walled === await page.locator('#chatList li.wall button.redact').count(), `chat (Hide): ${walled} risky line(s), each behind a reveal`);
  await page.goto(BASE + 'map.html?m=up:' + encodeURIComponent(synth)); await page.waitForSelector('#chatSec:not([hidden])');
  await page.click('#chatBox summary');
  await page.waitForSelector('#chatFilter select');
  await page.$eval('#rng', r => { r.value = 0; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(() => document.querySelectorAll('#chatList li.dim').length === 1);
  check(await page.locator('#chatList li.dim').count() === 1, 'chat (map): at 0:00 nothing has been said yet');
  await page.$eval('#rng', r => { r.value = 65000; r.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.waitForFunction(() => document.querySelectorAll('#chatList li:not(.dim)').length >= 2);
  check((await page.$$eval('#chatList li', l => l.map(x => x.textContent))).some(t => /need wood/.test(t)) && !(await page.textContent('#chatList')).includes('<img src=x'), 'chat (map): lines up to the clock appear as it moves, later ones wait');
} else console.log('  skip  no', CHATFILE);
await reset();

console.log('reference data');
{ // every published game: the ids the reference data could not name stay a tiny share of the named actions
  const { readdir } = await import('node:fs/promises');
  const dirs = ['showcase', 'matches'].map(d => path.join(SITE, 'data', d));
  const bad = [];
  let games = 0;
  for (const d of dirs) for (const f of existsSync(d) ? await readdir(d) : []) {
    if (!f.endsWith('.js')) continue;
    const m = JSON.parse((await readFile(path.join(d, f), 'utf8')).replace(/^window\.MATCH = /, '').replace(/;\s*$/, ''));
    const named = m.events.filter(e => e.name).length, miss = m.events.filter(e => e.name && e.name[0] === '#').length;
    games++;
    if (!m.unresolved || miss / Math.max(1, named) > 0.01 || (m.unresolved.BUILD && Object.keys(m.unresolved.BUILD).length)) bad.push(`${f} (${miss}/${named})`);
  }
  check(games > 0 && !bad.length, `published games: unresolved ids under 1% of named actions, none for buildings (${games} games)` + (bad.length ? ': ' + bad.join(', ') : ''));
}

console.log('hygiene');
check(!logs.length, 'console clean' + (logs.length ? ':\n        ' + logs.join('\n        ') : ''));
check(!outside.size, 'no outside requests besides the Pyodide runtime' + (outside.size ? ': ' + [...outside].join(', ') : ''));

await browser.close(); server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
