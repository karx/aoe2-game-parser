// Browser smoke test for the built site: landing, upload a real replay, the three match views, errors.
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
import path from 'node:path';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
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
page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/^Hawkeye: /.test(m.text())) logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', e => logs.push('pageerror: ' + e.message));
ctx.on('request', r => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(BASE) && !u.startsWith(RUNTIME)) outside.add(u); });

console.log('landing');
await page.goto(BASE);
check(/AoE2 replay/.test(await page.textContent('h1')), 'h1 says what it is');
check(await page.locator('.hero .btn.primary').count() === 1, 'one orange action in the hero');
check(/never uploaded/.test(await page.textContent('.trust')), 'trust line next to the action');
await page.waitForSelector('#secShowcase tbody tr');
check(await page.locator('#sample:not([hidden])').count() === 1, 'showcase sample link');
await page.fill('#filter', 'zzzz-no-such-player');
check(await page.isVisible('#empty'), 'filter empty state');
await page.click('#clearFilter');
check(!(await page.isVisible('#empty')), 'clear filter');

const dir = await mkdtemp(path.join(tmpdir(), 'hawkeye-smoke-'));
const garbage = path.join(dir, 'garbage.aoe2record');
await writeFile(garbage, Buffer.alloc(4096, 7));
console.log('upload');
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

console.log('match views');
const review = await page.getAttribute('.job.ok a.btn', 'href').catch(() => null)
  || 'match.html?m=' + encodeURIComponent(await page.$eval('#secShowcase tbody tr a.vs', a => new URL(a.href).searchParams.get('m')));
await page.goto(BASE + review);
await page.waitForSelector('.h2h tbody tr');
check(/vs/.test(await page.textContent('h1')), 'overview: matchup is the h1');
check(await page.locator('.strip').count() === 2, 'overview: two age strips');
check(await page.locator('.h2h tbody tr').count() === 6, 'overview: six head-to-head rows');
for (const v of ['map.html', 'flows.html']) {
  await page.goto(BASE + v + review.slice(review.indexOf('?')));
  await page.waitForSelector('#top .nav a.cur', { timeout: 20000 });
  await page.waitForTimeout(1200);
  check(await page.$eval('#cv', c => c.width > 0 && c.height > 0), `${v}: canvas drawn`);
}
await page.goto(BASE + 'match.html?m=no-such-game');
await page.waitForSelector('.fail h1');
check(await page.locator('.fail a.btn.primary[href="index.html"]').count() === 1, 'missing game: page with a way back');

console.log('hygiene');
check(!logs.length, 'console clean' + (logs.length ? ':\n        ' + logs.join('\n        ') : ''));
check(!outside.size, 'no outside requests besides the Pyodide runtime' + (outside.size ? ': ' + [...outside].join(', ') : ''));

await browser.close(); server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
