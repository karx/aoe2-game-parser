// Static server for the app: pages from the package, games from the data folder. Loopback only.
'use strict';
const fs = require('fs');
const http = require('http');
const path = require('path');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.zip': 'application/zip', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2' };
const PAGES = new Set(['index.html', 'about.html', 'match.html', 'map.html', 'flows.html', 'habits.html']);

/**
 * @param {{app: string, data: string, showcase: string, port: number, state: () => object}} o
 *   app: package folder; data: folder holding data/; showcase: folder of showcase games; state: shown to the library page
 */
module.exports = function createServer({ app, data, showcase, port, state }) {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);

  // URL path -> file, from an allow-list: replays, tools and everything else are never reachable
  function resolve(p) {
    if (p === '/') return path.join(app, 'index.html');
    if (PAGES.has(p.slice(1))) return path.join(app, p.slice(1));
    let m;
    if ((m = /^\/assets\/([\w.-]+)$/.exec(p))) return path.join(app, 'assets', m[1]);
    if ((m = /^\/assets\/fonts\/([\w-]+\.woff2)$/.exec(p))) return path.join(app, 'assets', 'fonts', m[1]);   // self-hosted font
    if ((m = /^\/data\/icons\/((?:\w+\/)?\w+\.(?:png|js))$/.exec(p))) return path.join(data, 'data', 'icons', m[1]);   // tools/icons.py
    if (p === '/data/parser.zip') return path.join(app, 'data', 'parser.zip');
    if ((m = /^\/data\/(showcase|matches|local)\/([^/\\]+\.js)$/.exec(p))) {
      return path.join(m[1] === 'showcase' ? showcase : path.join(data, 'data', m[1]), m[2]);
    }
    return null;
  }

  function send(res, code, type, body) {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  }

  return http.createServer((req, res) => {
    if (!hosts.has(req.headers.host)) return send(res, 403, 'text/plain', 'forbidden');     // blocks DNS rebinding
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', 'method not allowed');
    let p;
    try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
    catch { return send(res, 400, 'text/plain', 'bad request'); }
    if (p === '/__hawkeye') return send(res, 200, 'application/json', JSON.stringify({ app: 'aoe2-hawkeye', data }));

    if (p === '/data/index.js') {
      let index;
      try { index = fs.readFileSync(path.join(data, 'data', 'index.js'), 'utf8'); }
      catch { index = 'window.LIBRARY = {"matches":[],"skipped":{}};\n'; }                   // not written yet
      return send(res, 200, TYPES['.js'], `${index}window.LIBRARY.app = ${JSON.stringify(state())};\n`);
    }

    const file = resolve(p);
    if (!file) return send(res, 404, 'text/plain', 'not found');
    fs.readFile(file, (err, body) => {
      if (err) return send(res, 404, 'text/plain', 'not found');
      send(res, 200, TYPES[path.extname(file)] || 'application/octet-stream', body);
    });
  });
};
