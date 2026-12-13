#!/usr/bin/env node
'use strict';
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { parseArgs } = require('util');
const { spawn } = require('child_process');
const { Worker } = require('worker_threads');
const createServer = require('../lib/server');
const bundle = require('../lib/bundle');

const APP = path.join(__dirname, '..');
const HELP = `aoe2-hawkeye: your AoE2 DE games as a local library

  aoe2-hawkeye            (in a checkout: npm run start)

  --port <n>          default 61000
  --savegame <dir>    folder with .aoe2record files (repeatable)
                      default ~/Games/Age of Empires 2 DE/*/savegame
  --data <dir>        where parsed games are kept
                      default ~/.hawkeye (in a source checkout: the checkout)
  --no-scan           do not read replays
  --no-open           do not open the browser
  -v, --version
  -h, --help

  examples
    aoe2-hawkeye --savegame "D:\\replays"
    aoe2-hawkeye --port 61001 --no-open`;

function die(message) { console.error(message); process.exit(1); }

let args;
try {
  args = parseArgs({ options: {
    port: { type: 'string', default: '61000' }, savegame: { type: 'string', multiple: true }, data: { type: 'string' },
    'no-scan': { type: 'boolean' }, 'no-open': { type: 'boolean' }, version: { type: 'boolean', short: 'v' }, help: { type: 'boolean', short: 'h' },
  } }).values;
} catch (e) { die(`${e.message}\n\n${HELP}`); }
if (args.help) { console.log(HELP); process.exit(0); }
if (args.version) { console.log(require('../package.json').version); process.exit(0); }

const port = Number(args.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) die(`not a port: ${args.port}`);
const url = `http://127.0.0.1:${port}/`;

const isDir = d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } };

function saveFolders() {
  if (args.savegame) {
    const dirs = args.savegame.map(d => path.resolve(d)), missing = dirs.filter(d => !isDir(d));
    if (missing.length) die(`no such folder: ${missing.join(', ')}`);
    return dirs;
  }
  const base = path.join(os.homedir(), 'Games', 'Age of Empires 2 DE');
  return isDir(base) ? fs.readdirSync(base).map(id => path.join(base, id, 'savegame')).filter(isDir) : [];
}

function openBrowser() {
  if (args['no-open']) return;
  const [cmd, argv] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(cmd, argv, { stdio: 'ignore', detached: true }).on('error', () => console.log(`open ${url} in your browser`)).unref();
}

/** The data folder of a Hawkeye already on our port, or null. */
function alreadyRunning() {
  return new Promise(done => {
    http.get(`${url}__hawkeye`, { timeout: 2000 }, res => {
      let body = '';
      res.on('data', c => { body += c; });
      res.on('end', () => { try { const j = JSON.parse(body); done(j.app === 'aoe2-hawkeye' ? j.data : null); } catch { done(null); } });
    }).on('error', () => done(null)).on('timeout', function () { this.destroy(); done(null); });
  });
}

const checkout = fs.existsSync(path.join(APP, '.git'));
const data = path.resolve(args.data || (checkout ? APP : path.join(os.homedir(), '.hawkeye')));
const ownShowcase = path.join(data, 'data', 'showcase');
const showcase = data === APP ? ownShowcase : path.join(APP, 'data', 'showcase');
const folders = args['no-scan'] ? [] : saveFolders();
const scan = { state: 'starting', done: 0, total: 0, error: '' };

function startScan() {
  const zip = path.join(APP, 'data', 'parser.zip');
  if (checkout) {                                                   // keep the bundle in step with tools/*.py
    const problem = bundle();
    if (problem && !fs.existsSync(zip)) { Object.assign(scan, { state: 'error', error: problem }); return console.error(problem); }
    if (problem) console.warn(`using the existing parser bundle (${problem})`);
  }
  if (!args['no-scan']) console.log(folders.length ? `reading replays in ${folders.join(', ')}` : 'no replay folder found; pass --savegame <dir>');
  console.log('starting the parser…');
  const worker = new Worker(path.join(APP, 'lib', 'scan-worker.js'), { workerData: {
    zip, root: data, showcase: showcase === ownShowcase ? null : showcase, folders, scan: !args['no-scan'] } });
  const fail = error => { Object.assign(scan, { state: 'error', error }); console.error(`scan failed: ${error}`); };
  worker.on('error', e => fail(e.message));
  worker.on('message', m => {
    if (m.type === 'start') Object.assign(scan, { state: 'running', total: m.total });
    else if (m.type === 'file') { scan.done = m.done; console.log(`[${m.done}/${m.total}] ${m.note}`); }
    else if (m.type === 'error') fail(m.error);
    else if (m.type === 'done') {
      Object.assign(scan, { state: args['no-scan'] ? 'off' : 'done', done: m.total, total: m.total });
      const t = m.tally;
      if (t) console.log(`ready: ${t.parsed} new · ${t.cached} already done · skipped ${t.team} not 1v1, ${t.short} too short, ${t.error} unreadable`);
    }
  });
}

const server = createServer({ app: APP, data, showcase, port, state: () => ({ data, scan, folders }) });
server.on('error', async e => {
  const other = e.code === 'EADDRINUSE' ? await alreadyRunning() : null;
  if (other === data) { console.log(`already running at ${url}`); openBrowser(); return; }
  if (other) die(`another Hawkeye is on port ${port}, serving ${other}. stop it, or use --port <another number>`);
  die(e.code === 'EADDRINUSE' || e.code === 'EACCES' ? `port ${port} is not available. try --port <another number>` : e.message);
});
server.listen(port, '127.0.0.1', () => {
  fs.mkdirSync(path.join(data, 'data'), { recursive: true });
  console.log(`◈ Hawkeye  ${url}   (ctrl+c to stop)\n  games kept in ${data}`);
  openBrowser();
  startScan();
});
