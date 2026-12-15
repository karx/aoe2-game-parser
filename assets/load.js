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

  let slug = '';                                                  // the game on this page
  let source = { group: '', event: null, chatPath: '', chat: 0 }; // where it came from: the spoiler wall and the chat depend on it
  const SP = () => window.HKSpoil || null;

  /* A link someone else can open: only from a public web page, and never for a browser-only upload.
     It asks the opener to keep results hidden when this page does (?spoilers=hide|strict). */
  function publicLink(page, hash, o) {
    const local = location.protocol === 'file:' || /^(localhost|127\.|\[::1\])/.test(location.hostname);
    if (local || !slug || (want && want.startsWith('up:'))) return null;
    const ask = SP() && !(o && o.plain) ? SP().shareParam(source) : null;
    return new URL(`${page}?m=${encodeURIComponent(slug)}${ask ? '&spoilers=' + ask : ''}${hash ? '#' + hash : ''}`, location.href).href;
  }

  async function load() {
    if (want && want.startsWith('up:')) {
      slug = want.slice(3);
      const json = await uploads.get(slug);
      if (!json) throw new Error('that upload is not stored in this browser');
      source = { group: 'upload', event: null, chatPath: '', chat: 0 };
      return JSON.parse(json);
    }
    const lib = await library();
    if (!lib) throw new Error('data/index.js is missing. run: python tools/build.py');
    const entry = want ? lib.matches.find(e => e.slug === want) : lib.matches[0];
    if (!entry) throw new Error(want ? `no match named "${want}" in the library` : 'the library is empty');
    slug = entry.slug;
    source = { group: entry.group, event: entry.event || null, chatPath: entry.chat ? entry.path.replace(/\.js$/, '.chat.js') : '', chat: entry.chat || 0 };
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

  /* An event link keeps its address intact (clean() would break "&"), but only as a parsed https URL. */
  function https(u) { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } }
  /* A link or plain text for {name, stage, url}; written with textContent. */
  function eventLink(ev) {
    if (!ev || !ev.name) return null;
    const url = https(ev.url), e = document.createElement(url ? 'a' : 'span');
    e.textContent = [ev.name, ev.stage].filter(Boolean).join(' · ') + (url ? ' ▸' : '');
    if (url) { e.href = url; e.rel = 'noopener noreferrer'; e.target = '_blank'; }
    return e;
  }

  /* One header for every page: brand, where you are, the views of this game, and the site's three places.
     Written with textContent: player names and map names come from the replay. */
  const VIEWS = [['match.html', 'Overview'], ['map.html', 'Map'], ['flows.html', 'Flows'], ['habits.html', 'Habits']];
  const SITE = [['index.html', 'Library', 'library'], ['index.html#upload', 'Open a replay', 'upload'], ['about.html', 'About', 'about']];
  function nav(o) {
    const top = document.getElementById('top'); if (!top) return;
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const link = (href, text, cur, cls) => { const a = make('a', cls, text); a.href = href; if (cur) a.setAttribute('aria-current', 'page'); return a; };
    const kids = [link('#' + (o.main || 'wrap'), 'Skip to content', false, 'skip'), link('index.html', '◈ Hawkeye', false, 'brand')];
    if (o.game) {                                                  // a match page: breadcrumb + the three views
      const q = location.search.replace(/["'<>]/g, ''), here = VIEWS.find(v => v[1] === o.view) || VIEWS[0];
      const crumbs = make('nav', 'crumbs'), ol = make('ol');
      crumbs.setAttribute('aria-label', 'Breadcrumb');
      const game = make('li'), g = link('match.html' + q, '', false);
      g.append(make('span', 'p1', o.game.p1), make('span', 'dim', ' vs '), make('span', 'p2', o.game.p2));
      game.append(g, make('span', 'dim', '\u00a0· ' + o.game.map));
      const cur = make('li'); cur.append(make('span', '', here[1])); cur.firstChild.setAttribute('aria-current', 'page');
      ol.append(make('li'), game, cur); ol.firstChild.append(link('index.html', 'Library'));
      crumbs.append(ol);
      const tabs = make('nav', 'tabs'); tabs.setAttribute('aria-label', 'Views of this game');
      VIEWS.forEach(([page, name]) => tabs.append(link(page + q, name, page === here[0])));
      kids.push(crumbs, tabs);
    }
    const site = make('nav', 'site'); site.setAttribute('aria-label', 'Hawkeye');
    SITE.forEach(([href, name, id]) => site.append(link(href, name, id === o.section)));
    const sp = SP() && SP().control();                             // the spoiler setting: on every page that shows a result
    if (sp) site.append(sp.btn);
    const meta = make('span', 'meta', o.meta || ''); if (o.metaId) meta.id = o.metaId;
    kids.push(site, meta);
    if (sp) kids.push(sp.panel);
    top.replaceChildren(...kids);
    kids[0].onclick = e => {                                       // focus the content without touching the hash (map/flows keep #t= there)
      const m = document.getElementById(o.main || 'wrap'); if (!m) return;
      e.preventDefault(); m.tabIndex = -1; m.focus();
    };
  }

  let toPlayer = n => n;                                          // the recorder-first numbering normalize() chose

  const PAGE_SCHEMA = 2;
  function schemaOf(m) {
    const v = m && m.v;
    if (v == null || typeof v !== 'number' || v < 1) return 1;
    return v;
  }

  /* The game's chat, loaded when asked for: inside the game (an upload, or an older local parse) or from its
     <slug>.chat.js beside it. Cleaned like everything from a replay; players renumbered like the rest. */
  let chatLines = null;
  function chat() {
    if (chatLines) return chatLines;
    const inline = window.MATCH && window.MATCH.chat;
    if (inline && inline.length) return (chatLines = Promise.resolve(inline));
    if (!source.chatPath) return (chatLines = Promise.resolve([]));
    return (chatLines = script(source.chatPath).then(() => (window.CHAT || []).map(c => Object.assign(clean(c), { p: toPlayer(c.p) }))).catch(() => []));
  }
  const chatCount = () => ((window.MATCH && window.MATCH.chat) || []).length || source.chat;

  /* The pages assume two players numbered 1 and 2, with 1 = the recorder (orange, owns the camera data). */
  function normalize(raw) {
    const { terrain, elev, ...rest } = raw;                      // large numeric grids: nothing to clean
    const m = Object.assign(clean(rest), { terrain, elev });
    if (m.event && raw.event) m.event.url = https(raw.event.url);
    if (m.players.length !== 2) throw new Error(`only 1v1 games are supported so far (this one has ${m.players.length} players)`);
    const nums = m.players.map(p => p.n), rec = nums.includes(m.recorder) ? m.recorder : null;
    const first = rec === null ? Math.min(...nums) : rec, other = nums.find(n => n !== first);
    const to = n => (n === first ? 1 : n === other ? 2 : 0);
    toPlayer = to;
    const remap = a => (a || []).forEach(x => {
      x.p = to(x.p);
      if (x.to != null) x.to = to(x.to);                          // tribute and GAME targets use the same numbering as p
    });
    m.players.forEach(p => { p.n = to(p.n); });
    m.players.sort((a, b) => a.n - b.n);
    [m.events, m.ages, m.resign, m.chat].forEach(remap);
    (m.relics || []).forEach(r => remap(r.orders));
    if (m.vision) m.vision = Object.fromEntries(Object.entries(m.vision).map(([p, g]) => [to(+p), g]));
    m.recorder = 1;
    m.spectated = rec === null;                                   // camera belongs to neither player
    if (schemaOf(m) > PAGE_SCHEMA) m.schemaUnknown = true;
    return m;
  }

  /* The boot ritual greets a visit once. It never stands between a click and its result: later pages in the
     same tab and deep links (#t=…) start at once. */
  function boot(lines, done) {
    // reduced motion: no typed-out intro, go straight to the page
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { done && done(); return; }
    let seen = false;
    try { seen = sessionStorage.getItem('hk-booted'); sessionStorage.setItem('hk-booted', '1'); } catch { /* private mode */ }
    if (seen || location.hash) return void (done && done());
    const el = document.createElement('div');
    el.id = 'boot';
    el.setAttribute('aria-hidden', 'true');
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

  /* A page that can't load its game says what happened and offers the two ways forward. */
  function fail(err) {
    console.warn('Hawkeye:', err.message);
    const missing = /no match named|not stored in this browser|library is empty/.test(err.message);
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
    const main = make('main', 'fail'), nav = make('nav');
    const back = make('a', 'btn primary', 'Back to the library'), open = make('a', 'btn', 'Open a replay');
    back.href = 'index.html'; open.href = 'index.html#upload';
    nav.setAttribute('aria-label', 'Where to next');
    nav.append(back, open);
    main.append(make('p', 'eyebrow', '◈ Hawkeye'),
      make('h1', '', missing ? 'This game isn\'t here.' : 'This game could not be opened.'),
      make('p', '', err.message + (/not stored in this browser/.test(err.message)
        ? '. Uploads live only in the browser that parsed them: open the replay again here.' : '.')),
      nav);
    document.title = 'Hawkeye — game not found';
    if (document.querySelector('link[rel=preload][href="assets/common.js"]')) script('assets/common.js').catch(() => {});   // use the preload (common.js is a no-op without a game): no 'preloaded but unused' warning
    document.body.replaceChildren(main);
    back.focus();
  }

  /* Match pages: load data, then common.js (it reads window.MATCH), then the page's own code. */
  function page(run) {
    load().then(m => { window.MATCH = normalize(m); if (SP()) SP().setContext(source); return script('assets/common.js'); }).then(run).catch(fail);
  }

  window.HK = { page, library, uploads, boot, publicLink, eventLink, nav, VIEWS, slug: () => slug, source: () => source, chat, chatCount };
})();
