/* Your notes on a game. Kept in this browser (localStorage "hk-notes"), keyed by game; never sent anywhere.
   Optionally mirrored to a folder you choose (File System Access API, Chrome and Edge): one file, hawkeye-notes.json,
   merged both ways so a second browser or machine pointed at the same folder sees the same notes.
   Pure functions at the top (also run by node tests); the page glue below. Notes are typed by the user but the
   folder file is not trusted: everything read from it is validated, and every note is shown with textContent. */
(function (root) {
  const KEY = 'hk-notes', FILE = 'hawkeye-notes.json', MAX = 4000;
  // a slug (it holds player names, so any script), or "up:" + slug for a browser upload; no control characters or path separators
  const ID = /^(up:)?[^\u0000-\u001f\u007f/\\]{1,160}$/u;

  /* ---------- pure ---------- */
  const blank = () => Object.create(null);               // no inherited keys: a slug named "constructor" is just a slug
  const tidy = t => (typeof t === 'string' ? t.replace(/\r\n?/g, '\n').slice(0, MAX) : '');
  /** {key: {text, at}} from untrusted JSON; anything malformed is dropped. */
  function sanitize(obj) {
    const out = blank(), src = obj && typeof obj === 'object' && obj.notes && typeof obj.notes === 'object' ? obj.notes : {};
    for (const k of Object.keys(src)) {
      const n = src[k];
      if (ID.test(k) && n && typeof n === 'object') out[k] = { text: tidy(n.text), at: Number.isFinite(n.at) ? n.at : 0 };
    }
    return out;
  }
  /** Parsed notes, or null when the text is not valid JSON (so a file we cannot read is never overwritten). Empty text is no notes. */
  function parse(text) {
    if (!text || !String(text).trim()) return blank();
    try { return sanitize(JSON.parse(text)); } catch { return null; }
  }
  /** Both sides' notes; for a game on both, the one edited last. A cleared note stays (empty) so a clear is not undone by the other side. */
  function merge(a, b) {
    const out = blank();
    for (const side of [a, b]) for (const k of Object.keys(side)) if (!out[k] || side[k].at > out[k].at) out[k] = side[k];
    return out;
  }
  const same = (a, b) => { const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every(k => b[k] && b[k].at === a[k].at && b[k].text === a[k].text); };
  const serialize = notes => JSON.stringify({ v: 1, notes }, null, 1) + '\n';
  const filled = n => !!(n && n.text.trim());
  /** One line of a note, for a list. */
  function snippet(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), n = max || 90;
    return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
  }
  const api = { MAX, FILE, sanitize, parse, merge, serialize, snippet, filled, same, tidy };
  if (typeof window === 'undefined') { root.HKNotes = api; return; }

  /* ---------- the notes, in this browser ---------- */
  const store = (() => { try { return window.localStorage; } catch { return null; } })();
  const load = () => { try { return parse(store.getItem(KEY)) || blank(); } catch { return blank(); } };
  let notes = load();
  const subs = [];
  const fire = (kind, key) => subs.forEach(f => f(kind, key));
  function persist() { try { store.setItem(KEY, serialize(notes)); return true; } catch { return false; } }
  window.addEventListener('storage', e => { if (e.key === KEY) { notes = load(); fire('change', null); } });   // another tab

  const get = key => (notes[key] && notes[key].text) || '';
  function set(key, text) {
    if (!ID.test(key)) return false;
    notes[key] = { text: tidy(text), at: Date.now() };
    const ok = persist();
    fire('change', key);
    if (ok) mirror();
    return ok;
  }

  /* ---------- the optional folder ---------- */
  const FS = typeof window.showDirectoryPicker === 'function';
  const F = { state: FS ? 'off' : 'unsupported', name: '', error: '' };      // off | on | ask (needs permission again) | error | unsupported
  let handle = null, timer = 0, busy = Promise.resolve();
  const idb = fn => new Promise((ok, no) => {
    const r = indexedDB.open('hawkeye-notes', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('h');
    r.onsuccess = () => {
      try {                                                // fn can throw (a handle that cannot be stored): reject, never hang
        const t = r.result.transaction('h', 'readwrite'), req = fn(t.objectStore('h'));
        t.oncomplete = () => { r.result.close(); ok(req && req.result); };
        t.onerror = t.onabort = () => { r.result.close(); no(t.error); };
      } catch (e) { r.result.close(); no(e); }
    };
    r.onerror = () => no(r.error);
  });
  const setFolder = (state, error) => { F.state = state; F.error = error || ''; fire('folder'); };

  async function readFile() {
    try { return await (await (await handle.getFileHandle(FILE)).getFile()).text(); }
    catch (e) { if (e && e.name === 'NotFoundError') return ''; throw e; }
  }
  async function writeFile(text) {
    const w = await (await handle.getFileHandle(FILE, { create: true })).createWritable();
    await w.write(text); await w.close();
  }
  /** Read the folder's file, merge with ours, keep both sides the same. Never overwrites a file it cannot parse. */
  function sync() {
    busy = busy.then(async () => {
      if (!handle) return;
      try {
        const disk = parse(await readFile());
        if (!disk) return setFolder('error', `${FILE} in the folder is not valid JSON, so it was left alone`);
        const merged = merge(notes, disk);
        if (!same(merged, notes)) { notes = merged; persist(); fire('change', null); }
        if (!same(merged, disk)) await writeFile(serialize(merged));
        if (F.state !== 'on' || F.error) setFolder('on');
      } catch (e) { setFolder('error', e && e.name === 'NotAllowedError' ? 'permission to the folder was withdrawn' : `the folder could not be written (${(e && e.name) || 'error'})`); }
    });
    return busy;
  }
  function mirror() { if (F.state === 'on') { clearTimeout(timer); timer = setTimeout(sync, 400); } }

  async function pick() {
    if (!FS) return;
    let h;
    try { h = await window.showDirectoryPicker({ id: 'hawkeye-notes', mode: 'readwrite' }); } catch { return; }   // cancelled
    handle = h; F.name = h.name;
    try { await idb(s => s.put(h, 'dir')); } catch { /* still works until this page closes */ }
    setFolder('on'); await sync();
  }
  async function reconnect() {
    if (!handle) return;
    try { if ((await handle.requestPermission({ mode: 'readwrite' })) !== 'granted') return; } catch { return; }
    setFolder('on'); await sync();
  }
  async function stop() {
    handle = null; clearTimeout(timer); F.name = '';
    try { await idb(s => s.delete('dir')); } catch { /* nothing kept */ }
    setFolder('off');                                      // the file stays in the folder: it is yours
  }
  (async () => {                                           // a folder chosen on an earlier visit
    if (!FS) return;
    try {
      handle = await idb(s => s.get('dir')) || null;
      if (!handle) return;
      F.name = handle.name;
      if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') { setFolder('on'); await sync(); } else setFolder('ask');
    } catch { handle = null; }
  })();

  /* ---------- DOM (textContent only) ---------- */
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (text, fn) => { const b = make('button', 'btn', text); b.type = 'button'; b.onclick = fn; return b; };

  /** The notes box for one game. */
  function editor(key) {
    const box = make('div', 'noteBox'), id = 'noteText';
    const label = make('label', 'lbl', 'your notes on this game'); label.htmlFor = id;
    const area = make('textarea'); area.id = id; area.rows = 7; area.maxLength = MAX; area.value = get(key);
    area.setAttribute('aria-describedby', 'noteStatus');
    const status = make('span', 'dim'); status.id = 'noteStatus'; status.setAttribute('aria-live', 'polite');
    const count = make('span', 'dim noteCount');
    let failed = false;
    const paint = () => {
      count.textContent = `${area.value.length} / ${MAX}`;
      status.className = failed ? 'err' : 'dim';
      status.textContent = failed ? 'could not save: this browser is blocking storage'
        : F.state === 'on' ? `saved in this browser and in the folder “${F.name}”`
        : filled(notes[key]) ? 'saved in this browser' : 'kept in this browser only. nothing is sent anywhere';
    };
    area.addEventListener('input', () => { failed = !set(key, area.value); paint(); });
    subs.push((kind, k) => { if (kind === 'change' && (k === null || k === key) && document.activeElement !== area) area.value = get(key); paint(); });
    paint();
    box.append(label, area, make('div', 'noteFoot', ''));
    box.lastChild.append(status, count);
    return box;
  }

  /** What the notes are doing: browser only, or also in a folder, and the buttons to change that. */
  function folderControl() {
    const box = make('div', 'noteFolder');
    const paint = () => {
      const row = (text, ...btns) => box.replaceChildren(make('span', F.state === 'error' ? 'err' : 'dim', text), ...btns);
      if (F.state === 'unsupported') row('Notes are kept in this browser. Copying them to a folder needs Chrome or Edge.');
      else if (F.state === 'on') row(`Notes are also saved in the folder “${F.name}” as ${FILE}.`, button('Change folder', pick), button('Stop copying', stop));
      else if (F.state === 'ask') row(`The folder “${F.name}” needs your permission again.`, button('Reconnect', reconnect), button('Stop copying', stop));
      else if (F.state === 'error') row(F.error + '.', button('Try again', sync), button('Stop copying', stop));
      else row('Notes are kept in this browser.', button('Also save to a folder', pick));
    };
    subs.push(kind => { if (kind === 'folder') paint(); });
    paint();
    return box;
  }

  Object.assign(api, { get, set, has: key => filled(notes[key]), text: key => get(key), onChange: f => { subs.push(f); }, editor, folderControl, folder: F });
  root.HKNotes = api;
})(typeof window !== 'undefined' ? window : globalThis);
