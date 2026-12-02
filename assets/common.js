/* Shared helpers for the match pages. Exposes window.K. Loaded by load.js once window.MATCH is ready. */
(function () {
  const M = window.MATCH;
  const COL = { bg: '#000000', panel: '#080800', card: '#101008', border: '#1e1e00', orange: '#ff6600',
    amber: '#ffaa00', yellow: '#e8e000', cyan: '#00cccc', green: '#00ff88', dim: '#445544', text: '#ccccaa' };
  const PCOL = { 1: COL.orange, 2: COL.cyan };
  const PCLS = { 1: 'p1', 2: 'p2' };
  const PN = {};
  M.players.forEach(p => { PN[p.n] = p; });
  const ME = 1;                                    // load.js numbers the recorder 1; camera data is theirs
  const OPP = n => (n === 1 ? 2 : 1);

  // Actions whose x,y is a destination/target for units (army/worker orders).
  const ORDER_KINDS = new Set(['MOVE', 'ORDER', 'PATROL', 'DE_ATTACK_MOVE', 'ATTACK_GROUND',
    'GROUP_MULTI_WAYPOINTS', 'ADD_WAYPOINT']);
  // Approximate footprints (tiles) for drawing placed buildings.
  const SIZE = { 'Town Center': 4, 'Castle': 4, 'Siege Workshop': 4, 'University': 4, 'Market': 4, 'Monastery': 3,
    'Barracks': 3, 'Archery Range': 3, 'Stable': 3, 'Krepost': 3, 'Donjon': 3, 'Farm': 3, 'Dock': 3, 'Wonder': 5,
    'Blacksmith': 2, 'Mill': 2, 'Lumber Camp': 2, 'Mining Camp': 2, 'House': 2, 'Folwark': 3 };
  const bsize = n => SIZE[n] || 1;
  const AGES = ['Dark', 'Feudal', 'Castle', 'Imperial'];

  const byP = { 1: [], 2: [] };
  M.events.forEach(e => { if (byP[e.p]) byP[e.p].push(e); });

  function fmt(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const mm = String(m).padStart(h ? 2 : 1, '0'), rr = String(r).padStart(2, '0');
    return h ? `${h}:${mm}:${rr}` : `${mm}:${rr}`;
  }
  // index of first element with key > t  (arr sorted by key)
  function upper(arr, t, key) {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if ((key ? arr[mid][key] : arr[mid]) <= t) lo = mid + 1; else hi = mid; }
    return lo;
  }
  function ageAt(p, t) {
    let a = 0;
    M.ages.forEach(x => { if (x.p === p && x.t <= t) a = Math.max(a, AGES.indexOf(x.age)); });
    return AGES[a];
  }
  function nextAge(p, t) {
    const n = M.ages.filter(x => x.p === p && x.t > t).sort((a, b) => a.t - b.t)[0];
    return n || null;
  }
  const resignOf = p => (M.resign.find(r => r.p === p) || null);
  const winner = () => { const r = M.resign[0]; return r ? OPP(r.p) : null; };

  function pname(p) { return PN[p] ? PN[p].name : '?'; }
  function tag(p) { return `<span class="${PCLS[p]}">${pname(p)}</span>`; }

  // link to another view of the same match (keeps ?m=)
  const url = (page, hash) => page + location.search.replace(/["'<>]/g, '') + (hash ? '#' + hash : '');

  function chrome(pageName) {
    const w = winner();
    document.getElementById('top').innerHTML =
      `<span class="brand">◈ Hawkeye</span><span class="crumb">▸ ${tag(1)} <span class="dim">(${PN[1].civ})</span> vs ${tag(2)} <span class="dim">(${PN[2].civ})</span>` +
      ` › ${M.map.name} › <b>${pageName}</b></span>` +
      `<span class="nav"><a href="index.html">◈ Library</a><a href="${url('match.html')}" data-p="Overview">Overview</a><a href="${url('map.html')}" data-p="Map Layers">Map</a><a href="${url('flows.html')}" data-p="Time Flows">Flows</a></span>` +
      `<span class="meta">save v${M.save_version} · ${fmt(M.duration)}</span>`;
    document.querySelectorAll('#top .nav a').forEach(a => { if (a.dataset.p === pageName) a.classList.add('cur'); });
    document.title = `Hawkeye — ${pageName}`;
    if (!document.querySelector('h1, [data-h1]')) {                 // screen readers get a page title; pages with a visible h1 keep theirs
      const h = document.createElement('h1'); h.className = 'sr-only';
      h.textContent = `${pname(1)} vs ${pname(2)}, ${M.map.name}: ${pageName}`;
      (document.querySelector('main') || document.body).prepend(h);
    }
    const own = HK.publicLink(location.pathname.split('/').pop() || 'index.html'), canon = document.querySelector('link[rel=canonical]');
    if (own && canon) canon.href = own;                        // each public game is its own page to a search engine
  }
  function status(html, right) {
    const el = document.getElementById('status');
    el.innerHTML = `<span class="msg">${html}</span><span style="margin-left:auto">${right || ''}</span>`;
  }

  const bootLines = what => [
    `open ${M.file.replace(/\s*\(\d+\)/, '')}`,
    `parser aoc-mgz + PR#147 · save v${M.save_version}`,
    `${M.events.length} actions · ${M.view.length} camera samples · ${M.dim}×${M.dim} tiles`,
    `${what} ready`
  ];

  // vision model (extract.py): per player a Uint16Array of first-seen seconds per tile, 65535 = never; cached
  let VIS = null;
  function vision() {
    if (VIS) return VIS; VIS = {};
    Object.entries(M.vision || {}).forEach(([p, b64]) => { const bin = atob(b64), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); VIS[p] = new Uint16Array(u8.buffer); });
    return VIS;
  }

  // time from location hash  #t=seconds
  const hashT = () => { const m = /t=(\d+(\.\d+)?)/.exec(location.hash); return m ? +m[1] * 1000 : null; };

  window.K = { M, COL, PCOL, PCLS, PN, ME, OPP, ORDER_KINDS, bsize, AGES, byP, fmt, upper, ageAt, nextAge,
    resignOf, winner, pname, tag, url, chrome, status, boot: HK.boot, bootLines, hashT, vision };
})();
