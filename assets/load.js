/* Finds and loads a match, then starts the page. Exposes window.HK.
   Sources: files listed in data/index.js (script tags, so file:// works) and browser uploads (IndexedDB).
   ?m=<slug> picks a library match, ?m=up:<slug> an upload, no ?m the newest game. */
(function () {
  const want = new URLSearchParams(location.search).get('m');

  const script = src => new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => no(new Error('could not load ' + src));
    document.head.appendChild(s);
  });

  /* ---------- uploads: summaries and match JSON in separate stores, so listing stays light ---------- */
  function open() {
    return new Promise((ok, no) => {
      const r = indexedDB.open('hawkeye', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('match'); };
      r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
    });
  }
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(['meta', 'match'], mode), req = fn(t.objectStore('meta'), t.objectStore('match'));
      t.oncomplete = () => { db.close(); ok(req && req.result); };
      t.onerror = t.onabort = () => { db.close(); no(t.error); };
    });
  }
  const uploads = {
    list: () => tx('readonly', meta => meta.getAll()),
    get: slug => tx('readonly', (meta, match) => match.get(slug)),
    put: (m, json) => tx('readwrite', (meta, match) => { meta.put(m, m.slug); match.put(json, m.slug); }),
    remove: slug => tx('readwrite', (meta, match) => { meta.delete(slug); match.delete(slug); }),
  };

  // fresh: bypass the cache, for re-reading while the local app is still scanning
  const library = fresh => script('data/index.js' + (fresh ? '?t=' + Date.now() : '')).then(() => window.LIBRARY, () => null);

  async function load() {
    if (want && want.startsWith('up:')) {
      const json = await uploads.get(want.slice(3));
      if (!json) throw new Error('that upload is not stored in this browser');
      return JSON.parse(json);
    }
    const lib = await library();
    if (!lib) throw new Error('data/index.js is missing. run: python tools/build.py');
    const entry = want ? lib.matches.find(e => e.slug === want) : lib.matches[0];
    if (!entry) throw new Error(want ? `no match named "${want}" in the library` : 'the library is empty');
    await script(entry.path);
    return window.MATCH;
  }

  /* Replays are untrusted input (anyone can pick any player name) and pages build HTML from these strings. */
  const SAFE = { '<': '‹', '>': '›', '&': '＆', '"': '”', "'": '’', '`': '’' };
  function clean(v) {
    if (typeof v === 'string') return v.replace(/[<>&"'`]/g, c => SAFE[c]);
    if (Array.isArray(v)) return v.map(clean);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [clean(k), clean(x)]));
    return v;
  }

  /* The pages assume two players numbered 1 and 2, with 1 = the recorder (orange, owns the camera data). */
  function normalize(raw) {
    const { terrain, elev, ...rest } = raw;                      // large numeric grids: nothing to clean
    const m = Object.assign(clean(rest), { terrain, elev });
    if (m.players.length !== 2) throw new Error(`only 1v1 games are supported so far (this one has ${m.players.length} players)`);
    const nums = m.players.map(p => p.n), rec = nums.includes(m.recorder) ? m.recorder : null;
    const first = rec === null ? Math.min(...nums) : rec, other = nums.find(n => n !== first);
    const to = n => (n === first ? 1 : n === other ? 2 : 0);
    const remap = a => (a || []).forEach(x => { x.p = to(x.p); });
    m.players.forEach(p => { p.n = to(p.n); });
    m.players.sort((a, b) => a.n - b.n);
    [m.events, m.ages, m.resign, m.chat].forEach(remap);
    (m.relics || []).forEach(r => remap(r.orders));
    if (m.vision) m.vision = Object.fromEntries(Object.entries(m.vision).map(([p, g]) => [to(+p), g]));
    m.recorder = 1;
    m.spectated = rec === null;                                   // camera belongs to neither player
    return m;
  }

  function boot(lines, done) {
    const el = document.createElement('div');
    el.id = 'boot';
    document.body.appendChild(el);
    let i = 0, finished = false;
    const finish = () => { if (finished) return; finished = true; el.remove(); done && done(); };
    el.addEventListener('click', finish);
    window.addEventListener('keydown', finish, { once: true });
    (function next() {
      if (finished) return;
      if (i >= lines.length) { setTimeout(finish, 180); return; }
      const d = document.createElement('div');
      d.textContent = '> ' + lines[i++];
      if (i === lines.length) { const c = document.createElement('span'); c.className = 'cursor'; c.textContent = ' █'; d.appendChild(c); }
      el.appendChild(d); requestAnimationFrame(() => d.classList.add('in'));
      setTimeout(next, 120);
    })();
  }

  function fail(err) {
    console.error(err);
    const pre = document.createElement('pre'), a = document.createElement('a');
    pre.className = 'fail'; pre.textContent = `◈ HAWKEYE\n\n> ${err.message}\n> `;
    a.href = 'index.html'; a.textContent = '[ back to the library ]';
    pre.appendChild(a); document.body.replaceChildren(pre);
  }

  /* Match pages: load data, then common.js (it reads window.MATCH), then the page's own code. */
  function page(run) {
    load().then(m => { window.MATCH = normalize(m); return script('assets/common.js'); }).then(run).catch(fail);
  }

  window.HK = { page, library, uploads, boot };
})();
