/* Parses a replay off the main thread: Pyodide + data/parser.zip (the same extract.py the CLI runs).
   The replay stays in this browser; only the Python runtime is fetched from the CDN. Module worker. */
const PYODIDE = 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/';
let booting = null;
const say = status => postMessage({ status });

function start() {
  return booting || (booting = (async () => {
    say('loading the Python runtime (first time only)');
    const { loadPyodide } = await import(PYODIDE + 'pyodide.mjs');
    const py = await loadPyodide({ indexURL: PYODIDE });
    const res = await fetch('../data/parser.zip');
    if (!res.ok) throw new Error('parser bundle missing (data/parser.zip). run: python tools/build.py');
    py.unpackArchive(new Uint8Array(await res.arrayBuffer()), 'zip', { extractDir: '/hk' });
    py.runPython("import sys; sys.path.insert(0, '/hk'); import web");
    return py;
  })().catch(e => { booting = null; throw e; }));
}

onmessage = async ({ data: { name, mtime, buffer } }) => {
  try {
    const py = await start();
    say('parsing');
    const path = '/tmp/' + name.replace(/[\\/\0]/g, '_').slice(-120);
    py.FS.writeFile(path, new Uint8Array(buffer));
    const web = py.pyimport('web');
    try { postMessage({ done: JSON.parse(web.run(path, mtime)) }); }
    finally { web.destroy(); py.FS.unlink(path); }
  } catch (e) {
    const lines = String(e.message || e).trim().split('\n');      // a Python traceback ends with the reason
    postMessage({ error: lines[lines.length - 1].replace(/^(PythonError: )?ValueError: /, '').slice(0, 200) });
  }
};
