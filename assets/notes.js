/* Your notes on a game: any number per game, each optionally pinned to a game time, with links.
   Kept in this browser (localStorage "hk-notes"); never sent anywhere. Optionally mirrored to a folder you choose
   (File System Access API, Chrome and Edge): one file, hawkeye-notes.json, merged both ways note by note, so a second
   browser or machine pointed at the same folder sees the same notes.

   Safety: a note is plain text. It is never put into the page as HTML. tokens() splits it into text, https links and
   game times, and the page builds each piece with createElement/textContent, so markup in a note stays literal. The
   folder file is not trusted: every field of every note is validated on the way in.

   Pure functions at the top (also run by node tests); the page glue below. */
(function (root) {
  const KEY = 'hk-notes', FILE = 'hawkeye-notes.json';
  const MAX = 2000, PER_GAME = 200, GAMES = 5000, MAXT = 359999;          // characters per note, notes per game, games, seconds (99:59:59)
  const GAME = /^(up:)?[^\u0000-\u001f\u007f/\\]{1,160}$/u;               // a slug (it holds player names, so any script), or "up:" + slug for an upload
  const NOTE = /^[\w-]{1,40}$/;

  /* ---------- pure: clock ---------- */
  /** "4:10" or "1:04:10" -> seconds; anything else -> null. */
  function parseClock(s) {
    const m = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*$/.exec(String(s == null ? '' : s));
    if (!m) return null;
    const h = m[1] === undefined ? 0 : +m[1], mi = +m[2], se = +m[3];
    if (se > 59 || (m[1] !== undefined && mi > 59)) return null;
    const t = h * 3600 + mi * 60 + se;
    return t <= MAXT ? t : null;
  }
  function fmtClock(t) {
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  }

  /* ---------- pure: what a note's text is made of ---------- */
  const PART = /(https:\/\/[^\s<>"'`\u0000-\u001f]+)|(?<![\w:.])((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\w:])/gu;
  /** An https address from the text, trimmed of the punctuation that ends a sentence, or null. No credentials in the address. */
  function safeLink(raw) {
    let r = raw, end;
    for (;;) {
      end = r.slice(-1);
      if (/[.,;:!?'"\]}]/.test(end) || (end === ')' && !r.includes('('))) r = r.slice(0, -1); else break;
    }
    let u;
    try { u = new URL(r); } catch { return null; }
    if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) return null;
    return { text: r, href: u.href, rest: raw.slice(r.length) };
  }
  /** The text as [{k:'text',text} | {k:'link',text,href} | {k:'time',text,t}]. maxT (seconds) leaves later clock-like text alone. */
  function tokens(text, maxT) {
    const out = [], src = String(text || '');
    const put = (k, t, extra) => { if (k === 'text' && out.length && out[out.length - 1].k === 'text') out[out.length - 1].text += t; else out.push(Object.assign({ k, text: t }, extra)); };
    let at = 0;
    for (const m of src.matchAll(PART)) {
      if (m.index > at) put('text', src.slice(at, m.index));
      at = m.index + m[0].length;
      if (m[1]) {
        const l = safeLink(m[1]);
        if (l) { put('link', l.text, { href: l.href }); if (l.rest) put('text', l.rest); } else put('text', m[1]);
      } else {
        const t = parseClock(m[2]);
        if (t !== null && (maxT === undefined || t <= maxT)) put('time', m[2], { t }); else put('text', m[2]);
      }
    }
    if (at < src.length) put('text', src.slice(at));
    return out;
  }

  /* ---------- pure: the notes ---------- */
  const blank = () => Object.create(null);                                 // no inherited keys: a slug named "constructor" is just a slug
  const tidy = t => (typeof t === 'string' ? t.replace(/\r\n?/g, '\n').slice(0, MAX) : '');
  const num = (v, d) => (Number.isFinite(v) ? v : d);
  function note(n, fallbackId) {
    if (!n || typeof n !== 'object') return null;
    const id = typeof n.id === 'string' && NOTE.test(n.id) ? n.id : fallbackId;
    if (!id) return null;
    const at = num(n.at, 0), t = Number.isInteger(n.t) && n.t >= 0 && n.t <= MAXT ? n.t : null;
    return { id, text: tidy(n.text), t, c: num(n.c, at), at, del: n.del === true };
  }
  /** {game: [note]} from untrusted JSON. The first version kept one {text, at} per game: it becomes one note. */
  function sanitize(obj) {
    const out = blank(), src = obj && typeof obj === 'object' && obj.notes && typeof obj.notes === 'object' ? obj.notes : {};
    let games = 0;
    for (const k of Object.keys(src)) {
      if (!GAME.test(k) || games >= GAMES) continue;
      const v = src[k], list = [], seen = new Set();
      for (const n of Array.isArray(v) ? v : [v]) {
        const c = note(n, Array.isArray(v) ? '' : 'first');
        if (c && !seen.has(c.id) && list.length < PER_GAME + 50) { seen.add(c.id); list.push(c); }
      }
      if (list.length) { out[k] = list; games++; }
    }
    return out;
  }
  /** Parsed notes, or null when the text is not valid JSON (so a file we cannot read is never overwritten). Empty text is no notes. */
  function parse(text) {
    if (!text || !String(text).trim()) return blank();
    try { return sanitize(JSON.parse(text)); } catch { return null; }
  }
  /** Both sides' notes. A note on both sides: the one edited last. A deleted note stays as a marker so the other side cannot bring it back. */
  function merge(a, b) {
    const out = blank();
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const by = new Map();
      for (const n of [...(a[k] || []), ...(b[k] || [])]) { const o = by.get(n.id); if (!o || n.at > o.at) by.set(n.id, n); }
      out[k] = [...by.values()].sort((x, y) => x.c - y.c || (x.id < y.id ? -1 : 1));
    }
    return out;
  }
  const canon = notes => JSON.stringify(Object.keys(notes).sort().map(k => [k, [...notes[k]].sort((x, y) => (x.id < y.id ? -1 : 1))]));
  const same = (a, b) => canon(a) === canon(b);
  const serialize = notes => JSON.stringify({ v: 2, notes: Object.fromEntries(Object.keys(notes).filter(k => notes[k].length).map(k => [k, notes[k]])) }, null, 1) + '\n';
  const isLive = n => !n.del && n.text.trim() !== '';
  /** The notes to show: general ones first, then those pinned to a time, in game order. */
  const live = list => (list || []).filter(isLive).sort((x, y) => {
    if ((x.t === null) !== (y.t === null)) return x.t === null ? -1 : 1;
    return (x.t === null ? 0 : x.t - y.t) || x.c - y.c;
  });
  /** One line of text, for a list. */
  function snippet(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim(), n = max || 90;
    return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
  }
  const api = { MAX, PER_GAME, FILE, parseClock, fmtClock, tokens, safeLink, sanitize, parse, merge, serialize, same, live, snippet, tidy };
  if (typeof window === 'undefined') { root.HKNotes = api; return; }

  /* ---------- the notes, in this browser ---------- */
  const store = (() => { try { return window.localStorage; } catch { return null; } })();
  const load = () => { try { return parse(store.getItem(KEY)) || blank(); } catch { return blank(); } };
  let notes = load();
  const subs = [];
  const fire = (kind, key) => subs.forEach(f => f(kind, key));
  function persist() { try { store.setItem(KEY, serialize(notes)); return true; } catch { return false; } }
  window.addEventListener('storage', e => { if (e.key === KEY) { notes = load(); fire('change', null); } });   // another tab

  const list = key => live(notes[key]);
  const newId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function save(key, fn) {                                                   // fn changes notes[key]; true when stored
    if (!GAME.test(key)) return false;
    notes[key] = notes[key] || [];
    fn(notes[key]);
    const ok = persist();
    fire('change', key);
    if (ok) mirror();
    return ok;
  }
  /** {text, t} -> the new note, or an error string. t: seconds or null. */
  function add(key, v) {
    const text = tidy(v.text).trim();
    if (!text) return 'Write something first.';
    if (list(key).length >= PER_GAME) return `A game keeps up to ${PER_GAME} notes.`;
    const now = Date.now(), n = { id: newId(), text, t: v.t === undefined ? null : v.t, c: now, at: now, del: false };
    return save(key, l => l.push(n)) ? n : 'This browser is blocking storage, so the note was not kept.';
  }
  function edit(key, id, v) {
    const text = tidy(v.text).trim();
    if (!text) return 'Write something first.';
    return save(key, l => { const n = l.find(x => x.id === id); if (n) Object.assign(n, { text, t: v.t === undefined ? null : v.t, at: Math.max(Date.now(), n.at + 1) }); })
      ? null : 'This browser is blocking storage, so the change was not kept.';
  }
  const remove = (key, id) => save(key, l => { const n = l.find(x => x.id === id); if (n) Object.assign(n, { del: true, at: Math.max(Date.now(), n.at + 1) }); });
  const restore = (key, id) => save(key, l => { const n = l.find(x => x.id === id); if (n) Object.assign(n, { del: false, at: Math.max(Date.now(), n.at + 1) }); });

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

  /* ---------- DOM: every piece is built with createElement and textContent, never as HTML ---------- */
  const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const button = (text, fn, cls) => { const b = make('button', cls || 'btn', text); b.type = 'button'; b.onclick = fn; return b; };
  let uid = 0;

  /** A note's text as nodes: plain text, https links, and game times that open the map at that moment. */
  function body(text, ctx) {
    const box = make('div', 'noteBody');
    for (const t of tokens(text, ctx && ctx.maxT)) {
      if (t.k === 'text') box.append(document.createTextNode(t.text));
      else if (t.k === 'link') {
        const a = make('a', 'inline', t.text); a.href = t.href; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; box.append(a);
      } else if (ctx && ctx.href) {
        const a = make('a', 'tm', t.text); a.href = ctx.href(t.t); a.title = 'open the map at this time'; box.append(a);
      } else box.append(document.createTextNode(t.text));
    }
    return box;
  }

  /** The form for a new note or an edit. onDone(text, seconds|null) returns an error string, or null when stored. */
  function form(o) {
    const f = make('form', 'noteForm'), n = ++uid;
    const ta = make('textarea'); ta.id = 'noteText' + n; ta.rows = o.rows || 3; ta.maxLength = MAX; ta.value = o.text || '';
    const lab = make('label', 'lbl', o.label); lab.htmlFor = ta.id;
    const tm = make('input'); tm.id = 'noteAt' + n; tm.type = 'text'; tm.size = 8; tm.maxLength = 8; tm.inputMode = 'numeric'; tm.autocomplete = 'off';
    tm.value = o.t === null || o.t === undefined ? '' : fmtClock(o.t);
    const tl = make('label', 'lbl', 'at game time, optional'); tl.htmlFor = tm.id;
    const err = make('p', 'err'); err.setAttribute('role', 'alert'); err.hidden = true;
    const row = make('div', 'noteRow'), when = make('div', 'noteWhen');
    when.append(tl, tm);
    row.append(when, button(o.submit, () => f.requestSubmit(), 'btn primary'));
    if (o.cancel) row.append(button('Cancel', o.cancel));
    f.append(lab, ta, row, err);
    const fail = msg => { err.textContent = msg; err.hidden = false; };
    f.addEventListener('submit', e => {
      e.preventDefault();
      let t = null;
      if (tm.value.trim()) {
        t = parseClock(tm.value);
        if (t === null) return fail('Write the time as minutes:seconds, like 4:10.');
        if (o.maxT !== undefined && t > o.maxT) return fail(`The game ends at ${fmtClock(Math.floor(o.maxT))}.`);
      }
      const bad = o.onDone(ta.value, t);
      if (bad) return fail(bad);
      err.hidden = true;
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); f.requestSubmit(); } });
    f.clear = () => { ta.value = ''; tm.value = ''; err.hidden = true; };
    f.area = ta;
    return f;
  }

  /** The notes for one game: add, list, edit, remove. ctx: {maxT: seconds, href: seconds -> address of the map at that time}. */
  function panel(key, ctx) {
    const box = make('div', 'notePanel'), status = make('p', 'dim noteStatus'), items = make('ol', 'noteList');
    status.setAttribute('aria-live', 'polite');
    let editing = null;
    const say = (msg, undo) => {
      status.replaceChildren(document.createTextNode(msg));
      if (undo) status.append(document.createTextNode(' '), button('Undo', undo, 'linkbtn'));
    };
    const adder = form({ label: 'add a note', submit: 'Add note', maxT: ctx && ctx.maxT, onDone(text, t) {
      const r = add(key, { text, t });
      if (typeof r === 'string') return r;
      adder.clear(); say(t === null ? 'Note added.' : `Note added at ${fmtClock(t)}.`); return null;
    } });
    adder.area.id = 'noteNew';                                               // the library's "note" link lands here
    adder.querySelector('label').htmlFor = 'noteNew';
    function item(n) {
      const li = make('li', 'noteItem');
      if (editing === n.id) {
        const f = form({ label: 'edit this note', submit: 'Save', text: n.text, t: n.t, rows: 4, maxT: ctx && ctx.maxT,
          cancel: () => { editing = null; paint(); },
          onDone(text, t) { const r = edit(key, n.id, { text, t }); if (r) return r; editing = null; paint(); say('Saved.'); return null; } });
        li.append(f);
        return li;
      }
      const head = make('div', 'noteHead');
      if (n.t === null) head.append(make('span', 'noteWhenTag', 'general'));
      else if (ctx && ctx.href) { const a = make('a', 'tm', fmtClock(n.t) + ' ▸'); a.href = ctx.href(n.t); a.title = 'open the map at this time'; head.append(a); }
      else head.append(make('span', 'tm', fmtClock(n.t)));
      const acts = make('span', 'noteActs');
      acts.append(button('Edit', () => { editing = n.id; paint(); const ta = items.querySelector('.noteForm textarea'); if (ta) ta.focus(); }, 'linkbtn'),
        button('Delete', () => { remove(key, n.id); say('Note deleted.', () => { restore(key, n.id); say('Note back.'); }); }, 'linkbtn'));
      head.append(acts);
      li.append(head, body(n.text, ctx));
      return li;
    }
    function paint() {
      const l = list(key);
      items.replaceChildren(...l.map(item));
      items.hidden = !l.length;
      if (!l.length && !status.textContent) status.textContent = 'No notes on this game yet. Times like 4:10 in a note link to the map; https addresses become links.';
    }
    // a change from elsewhere (another tab, the folder) repaints, unless a note is being edited here
    subs.push((kind, k) => { if (kind === 'change' && (k === null || k === key) && !editing) paint(); });
    paint();
    box.append(adder, status, items);
    box.focusNew = () => adder.area.focus();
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

  /** For a list: how many notes a game has and a line of the most recent. */
  function summary(key) {
    const l = list(key);
    if (!l.length) return { n: 0, line: '' };
    const last = l.reduce((a, b) => (b.at > a.at ? b : a));
    return { n: l.length, line: snippet(last.text, 110) };
  }
  /** All of a game's note text, for searching. */
  const text = key => list(key).map(n => n.text).join('\n');

  Object.assign(api, { summary, text, list, panel, folderControl, onChange: f => { subs.push(f); }, folder: F });
  root.HKNotes = api;
})(typeof window !== 'undefined' ? window : globalThis);
