/* The spoiler wall: hide who won (and, in Strict, how long it lasted) until the viewer asks.
   A wall, not a lock: the result is still in the page's data. It keeps people from stumbling on it.

   Setting: auto (hide for showcase and tournament games, show for your own), hide, show; Strict adds the length.
   Kept in this browser only (localStorage "hk-spoilers"); a link can carry ?spoilers=hide|strict|show and wins for that visit.
   Pure functions at the top (also run by node tests); the page glue below. */
(function (root) {
  const KEY = 'hk-spoilers', MODES = ['auto', 'hide', 'show'], PARAMS = ['hide', 'strict', 'show'];

  /* ---------- pure ---------- */
  const parseParam = search => { const v = new URLSearchParams(search || '').get('spoilers'); return PARAMS.includes(v) ? v : null; };
  function readPref(store) {
    try { const o = JSON.parse(store.getItem(KEY)); return { mode: MODES.includes(o.mode) ? o.mode : 'auto', strict: o.strict === true }; }
    catch { return { mode: 'auto', strict: false }; }
  }
  function writePref(store, pref) { try { store.setItem(KEY, JSON.stringify(pref)); return true; } catch { return false; } }
  /** The setting in force: a link's request beats the saved one. */
  function resolve(pref, param) {
    if (param === 'show') return { mode: 'show', strict: false, link: param };
    if (param === 'hide') return { mode: 'hide', strict: false, link: param };
    if (param === 'strict') return { mode: 'hide', strict: true, link: param };
    return { mode: pref.mode, strict: pref.strict, link: null };
  }
  /** ctx: where the game comes from. {group: 'showcase' | 'mine' | 'upload', event?}. Auto trusts your own games. */
  const hides = (st, ctx) => st.mode === 'hide' || (st.mode === 'auto' && !!ctx && (ctx.group === 'showcase' || !!ctx.event));
  const hidesLength = (st, ctx) => hides(st, ctx) && st.strict;
  /** What a link made now should ask of whoever opens it: nothing when the viewer already sees results. */
  const shareParam = (st, ctx) => (hides(st, ctx) ? (st.strict ? 'strict' : 'hide') : null);
  function withParam(href, value) {
    const u = new URL(href, 'http://x/'), had = /^[a-z][a-z0-9+.-]*:/i.test(href);
    u.searchParams.delete('spoilers'); if (value) u.searchParams.set('spoilers', value);
    return had ? u.href : u.pathname.replace(/^\//, '') + u.search + u.hash;
  }
  const api = { KEY, parseParam, readPref, writePref, resolve, hides, hidesLength, shareParam, withParam };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined') module.exports = api; return; }

  /* ---------- page ---------- */
  const W = { pref: readPref(root.localStorage || {}), st: null, ctx: { group: '', event: null }, revealed: new Set(), all: false, slots: new Set(), subs: [], n: 0 };
  W.st = resolve(W.pref, parseParam(location.search));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const fire = kind => W.subs.forEach(f => { try { f(kind); } catch (e) { console.warn('Hawkeye: spoiler listener', e.message); } });

  let live = null;
  function say(msg) {                                           // polite announcement for screen readers
    if (!live) { live = el('div', 'sr-only'); live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); document.body.appendChild(live); }
    live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 30);
  }

  const ctxOf = rec => rec.o.ctx || W.ctx;
  const isHidden = rec => !W.all && !W.revealed.has(rec.key) && (rec.o.strict ? hidesLength : hides)(W.st, ctxOf(rec));
  /** Is this region showing right now? (for canvases and other things a slot cannot wrap) */
  const shown = (key, strict, ctx) => W.all || W.revealed.has(key) || !(strict ? hidesLength : hides)(W.st, ctx || W.ctx);

  function paint(rec, focus) {
    const hide = isHidden(rec);
    if (rec.hid === hide) return;
    rec.hid = hide;
    const host = rec.el;
    if (hide) {
      if (rec.o.quiet) host.replaceChildren();
      else {
        const b = el('button', 'redact'); b.type = 'button';
        b.setAttribute('aria-label', `Reveal ${rec.o.label}`);
        const bar = el('span', 'bar'); bar.setAttribute('aria-hidden', 'true');
        const cue = el('span', 'cue', 'reveal'); cue.setAttribute('aria-hidden', 'true'); if (rec.o.cue) cue.dataset.cue = rec.o.cue;   // cue: the name a narrow layout adds when there is no column header
        b.append(bar, cue);
        b.onclick = () => reveal(rec.key, rec.o.label, rec);
        host.replaceChildren(b);
      }
    } else {
      const made = rec.o.make();
      const on = el('span', 'spoil-on'); on.append(made instanceof Node ? made : document.createTextNode(String(made)));
      host.replaceChildren(on);
      if (focus && !rec.o.quiet) { on.tabIndex = -1; on.focus(); }
    }
    if (rec.o.onPaint) rec.o.onPaint(host, hide);
  }
  function paintAll() {
    W.slots.forEach(rec => {
      if (!rec.el.isConnected) { if (rec.seen) W.slots.delete(rec); return; }
      rec.seen = true; paint(rec);
    });
  }
  /** A region that is a button while hidden and `make()`'s content once shown.
      o: { key (shared keys reveal together), label ('result': the button reads "Reveal result"), make, strict (hidden only in Strict),
           quiet (no button: follows its key), ctx (a game other than this page's), onPaint(host, hidden) } */
  function slot(o) {
    if (W.slots.size > 400) W.slots.forEach(r => { if (!r.el.isConnected && (r.seen || r.n < W.n - 200)) W.slots.delete(r); });   // lists that redraw leave old ones behind
    const rec = { o, n: ++W.n, key: o.key || 's' + W.n, el: el('span', 'spoil'), hid: undefined, seen: false };
    W.slots.add(rec); paint(rec); if (rec.el.isConnected) rec.seen = true;
    return rec.el;
  }
  function reveal(key, label, from) {                            // from: the slot whose button was pressed gets the focus
    W.revealed.add(key);
    W.slots.forEach(rec => { if (rec.key === key) paint(rec, rec === from); });
    say(`${label[0].toUpperCase() + label.slice(1)} revealed`);
    fire('reveal');                                            // listeners that rebuild whole lists skip this one: it would cost the focus
  }
  function revealAll() { W.all = true; paintAll(); say('Everything on this page is revealed'); fire(); }
  function set(partial) {                                       // a choice in the panel: it wins over a link
    Object.assign(W.pref, partial); writePref(root.localStorage || {}, W.pref);
    W.st = resolve(W.pref, null); W.revealed.clear(); W.all = false;
    if (parseParam(location.search)) history.replaceState(null, '', withParam(location.pathname.split('/').pop() + location.search + location.hash, null));
    paintAll(); syncControl(); fire();
  }
  function ignoreLink() { set({}); }

  /* ---------- the control in the header ---------- */
  let ui = null;
  const WORD = { auto: 'auto', hide: 'hidden', show: 'shown' };
  function stateWord() { return W.st.mode === 'hide' && W.st.strict ? 'strict' : WORD[W.st.mode]; }
  function syncControl() {
    if (!ui) return;
    ui.btn.querySelector('.state').textContent = stateWord();
    ui.btn.setAttribute('aria-label', `Spoilers: ${stateWord()}${W.st.link ? ', set by this link' : ''}. Change`);
    ui.radios.forEach(r => { r.checked = r.value === W.st.mode; });
    ui.strict.checked = W.st.strict; ui.strict.disabled = W.st.mode === 'show';
    ui.link.hidden = !W.st.link;
  }
  function control() {
    if (ui) return ui;
    const btn = el('button', 'spoilBtn'); btn.type = 'button'; btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-controls', 'spoilPanel');
    const icon = el('span', 'ico', '◐'); icon.setAttribute('aria-hidden', 'true');
    const word = el('span', 'word', 'Spoilers '); word.setAttribute('aria-hidden', 'true'); word.append(el('span', 'state', ''));
    btn.append(icon, word);

    const panel = el('div', 'spoilPanel'); panel.id = 'spoilPanel'; panel.hidden = true;
    panel.setAttribute('role', 'group'); panel.setAttribute('aria-labelledby', 'spoilH');
    const h = el('p', 'lbl', 'Spoilers'); h.id = 'spoilH';
    const fs = el('fieldset'); fs.append(el('legend', 'sr-only', 'Results'));
    const radios = [['auto', 'Auto', 'hide results on showcase and tournament games, show them on your own'],
      ['hide', 'Hide', 'hide every result until you reveal it'], ['show', 'Show', 'never hide anything']].map(([v, name, hint]) => {
      const lab = el('label', 'opt'), r = el('input'); r.type = 'radio'; r.name = 'hkSpoil'; r.value = v;
      r.onchange = () => set({ mode: v });
      const t = el('span', ''); t.append(el('b', '', name), el('small', 'dim', ' ' + hint)); lab.append(r, t); fs.appendChild(lab); return r;
    });
    const sl = el('label', 'opt'), strict = el('input'); strict.type = 'checkbox'; strict.onchange = () => set({ strict: strict.checked });
    const st = el('span', ''); st.append(el('b', '', 'Strict'), el('small', 'dim', ' also hide how long the game lasted')); sl.append(strict, st);
    const link = el('p', 'dim'); link.hidden = true;
    link.append('This link asked for ', el('b', '', ''), ' results. ');
    const use = el('button', 'btn'); use.type = 'button'; use.textContent = 'Use my setting'; use.onclick = ignoreLink; link.appendChild(use);
    const all = el('button', 'btn'); all.type = 'button'; all.textContent = 'Reveal all on this page'; all.onclick = () => { revealAll(); };
    const fine = el('p', 'dim fine', 'A wall, not a lock: the result is still in the page’s data. Your choice stays in this browser (localStorage “hk-spoilers”), nowhere else.');
    panel.append(h, fs, sl, link, all, fine);

    const close = back => { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
    btn.onclick = () => { const open = panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) { link.querySelector('b').textContent = W.st.link === 'show' ? 'shown' : W.st.link === 'strict' ? 'strictly hidden' : 'hidden'; syncControl(); panel.querySelector('input:checked, input').focus(); } };
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(true); } });
    document.addEventListener('click', e => { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) close(false); });
    ui = { btn, panel, radios, strict, link };
    syncControl();
    return ui;
  }

  Object.assign(api, {
    state: () => W.st, setContext: c => { W.ctx = c || { group: '', event: null }; fire(); paintAll(); },
    context: () => W.ctx, hidden: ctx => !W.all && hides(W.st, ctx || W.ctx), lengthHidden: ctx => !W.all && hidesLength(W.st, ctx || W.ctx),
    shown, slot, reveal, revealAll, onChange: f => { W.subs.push(f); }, control, shareParam: ctx => (W.all ? null : shareParam(W.st, ctx || W.ctx)),
    say,
  });
  root.HKSpoil = api;
})(typeof window !== 'undefined' ? window : globalThis);
