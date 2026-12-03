/* Chat for one game: lines as the extractor keeps them ({t, p, msg, ch: 'a' everyone | 't' team, taunt?}), a filter,
   and a renderer that follows a clock. Lines that would give the result away (goodbyes, anything near the end or
   after the first resign) sit behind the spoiler wall. Pure parts run in node tests; the DOM part needs K and HKSpoil. */
(function (root) {
  const FAREWELL = /\b(g+g+|ggwp|gg ?wp|wp|gj|good game|well played|resign(ed)?|res)\b/i;
  const LOBBY_MS = 1000, TAIL_MS = 120000, BEFORE_RESIGN_MS = 30000;

  /** Adds: lobby (sent before the game started), late (in the last two minutes, or within 30 s of the first resign),
      risky (late, or a farewell once the game is under way). */
  function prepare(lines, match) {
    const resign = (match.resign || [])[0], from = Math.max(0, resign ? resign.t - BEFORE_RESIGN_MS : match.duration - TAIL_MS);
    return (lines || []).map(c => {
      const lobby = c.t < LOBBY_MS, late = !lobby && c.t >= from;
      return Object.assign({}, c, { lobby, late, risky: late || (!lobby && c.t >= 60000 && FAREWELL.test(c.msg || '')) });
    }).sort((a, b) => a.t - b.t);
  }
  const FILTERS = [['all', 'All'], ['a', 'Everyone'], ['t', 'Team'], ['lobby', 'Before the game']];
  const keep = (c, f) => f === 'all' || (f === 'lobby' ? c.lobby : f === 'a' ? c.ch === 'a' && !c.lobby : c.ch === 't' && !c.lobby);
  const counts = lines => Object.fromEntries(FILTERS.map(([f]) => [f, lines.filter(c => keep(c, f)).length]));
  const api = { prepare, keep, counts, FILTERS, FAREWELL };
  if (typeof document === 'undefined') { if (typeof module !== 'undefined') module.exports = api; return; }

  /* ---------- DOM ---------- */
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /** One row. Built with textContent: chat is typed by anyone. */
  function row(c, o) {
    const fill = () => {
      const f = document.createDocumentFragment();
      const t = o.link ? mk('a', 't', o.fmt(c.t)) : mk('span', 't', o.fmt(c.t));
      if (o.link) { t.href = o.link(c); t.setAttribute('aria-label', `${o.fmt(c.t)}, open the map at this time`); }
      f.append(t, mk('span', 'cwho ' + (o.cls ? o.cls(c.p) : ''), o.name(c.p)));
      const body = mk('span', 'msg', c.msg || '');
      if (c.taunt !== undefined) body.append(' ', mk('span', 'taunt', `taunt ${c.taunt}`));
      if (c.ch === 't') body.append(' ', mk('span', 'dim', '(team)'));
      f.appendChild(body);
      return f;
    };
    const li = mk('li', c.lobby ? 'pre' : '');
    if (c.risky && root.HKSpoil) {
      li.appendChild(root.HKSpoil.slot({ key: 'chat:' + c.t + ':' + c.p, label: 'chat line', make: fill }));
      li.classList.add('wall');
    } else li.appendChild(fill());
    return li;
  }

  /** Fills `list` with the lines of `filter`, up to `upTo` ms when given (the last `max` of them). */
  function render(list, lines, o) {
    let shownLines = lines.filter(c => keep(c, o.filter || 'all') && (o.upTo == null || c.t <= o.upTo));
    if (o.max) shownLines = shownLines.slice(-o.max);
    list.replaceChildren(...shownLines.map(c => row(c, o)));
    return shownLines.length;
  }

  /** A filter select for these lines; only the groups that have lines. Calls back with the choice. */
  function filterSelect(id, lines, onChange) {
    const n = counts(lines);
    const offer = FILTERS.filter(([f]) => f === 'all' || (n[f] && n[f] < n.all));       // a filter that keeps every line is no filter
    if (offer.length < 2) return mk('span', 'dim', `${n.all} ${n.all === 1 ? 'line' : 'lines'}`);
    const sel = mk('select'); sel.id = id;
    offer.forEach(([f, name]) => { const o = mk('option', '', `${name} · ${n[f]}`); o.value = f; sel.appendChild(o); });
    sel.onchange = () => onChange(sel.value);
    return sel;
  }
  Object.assign(api, { render, filterSelect });
  root.HKChat = api;
})(typeof window !== 'undefined' ? window : globalThis);
