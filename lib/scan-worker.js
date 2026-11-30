// Worker thread: runs tools/ingest.py under Pyodide, so scanning needs no Python install and never blocks the server.
'use strict';
const fs = require('fs');
const { parentPort, workerData } = require('worker_threads');

const { zip, root, showcase, folders, scan } = workerData;

(async () => {
  const { loadPyodide } = await import('pyodide');
  const py = await loadPyodide();
  py.unpackArchive(new Uint8Array(fs.readFileSync(zip)), 'zip', { extractDir: '/hk' });

  const mount = (inside, host) => { py.FS.mkdirTree(inside); py.mountNodeFS(inside, host); };
  mount('/mnt/root', root);
  if (showcase) mount('/mnt/root/data/showcase', showcase);            // installed package: showcase ships with the app
  const saves = folders.map((host, i) => { mount(`/mnt/save${i}`, host); return `/mnt/save${i}`; });

  py.runPython(`
import sys, warnings
warnings.filterwarnings('ignore', category=SyntaxWarning)   # old construct release, harmless
sys.path.insert(0, '/hk')
import ingest, library`);
  const ingest = py.pyimport('ingest'), library = py.pyimport('library');
  library.write_index.callKwargs({ root: '/mnt/root' });
  if (!scan) return parentPort.postMessage({ type: 'done', total: 0 });

  const files = ingest.replays(py.toPy(saves));
  const total = files.length;
  parentPort.postMessage({ type: 'start', total });
  const report = (i, n, note) => parentPort.postMessage({ type: 'file', done: i, total: n, note });
  const result = ingest.scan.callKwargs(files, { root: '/mnt/root', report });
  const tally = result.toJs({ dict_converter: Object.fromEntries });
  parentPort.postMessage({ type: 'done', total, tally });
})().catch(e => {
  const lines = String(e.message || e).trim().split('\n');             // a Python traceback ends with the reason
  parentPort.postMessage({ type: 'error', error: lines[lines.length - 1].slice(0, 200) });
});
