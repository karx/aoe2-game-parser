// Builds data/parser.zip (the Python parser for Pyodide) in a source checkout. Runs before `npm pack`/`publish`
// and on `npm start`; the published package already contains the zip.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function bundle() {
  const venv = path.join(ROOT, 'venv', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
  const candidates = fs.existsSync(venv) ? [venv] : ['python3', 'python'];
  let reason = 'no python found';
  for (const python of candidates) {
    const r = spawnSync(python, [path.join(ROOT, 'tools', 'build.py'), '--parser-only'], { cwd: ROOT, encoding: 'utf8' });
    if (r.status === 0) return null;
    if (!r.error) reason = (r.stderr || r.stdout || '').trim().split('\n').pop();
  }
  return `${reason}. Run: python tools/bootstrap.py`;
}

module.exports = bundle;

if (require.main === module) {
  const problem = bundle();
  if (problem) { console.error(problem); process.exit(1); }   // never publish without a parser
}
