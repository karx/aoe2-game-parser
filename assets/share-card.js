/* Share card: a 1200×630 receipt of one game (see the share-card skill).
   buildCardData() is the only assembler; generateShareCardSVG() is pure; renderMapImage / svgToPNG /
   downloadCard / shareCard are the browser glue. Needs share-text.js first. Register A colours. */
(function (root) {
  const T = typeof require !== 'undefined' ? require('./share-text.js') : root.HKShareText;
  const C = { bg: '#000000', panel: '#080800', border: '#1e1e00', orange: '#ff6600', amber: '#ffaa00', yellow: '#e8e000',
    cyan: '#00cccc', dim: '#667766', text: '#ccccaa' };
  const FONT = "'IBM Plex Mono','Courier New',monospace";
  const AGES = ['Feudal', 'Castle', 'Imperial'];

  const xe = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const trunc = (s, n) => { const a = Array.from(String(s)); return a.length > n ? a.slice(0, n - 1).join('') + '…' : a.join(''); };

  /** m: a match as the pages see it (recorder is player 1). Facts from this game only; no DOM.
      reveal: put the result and the length on the card. Off by default: a card travels without its context. */
  function buildCardData(m, { slug = '', link = null, mapImage = null, reveal = false } = {}) {
    const minutes = m.duration / 60000 || 1;
    const players = [1, 2].map(n => {
      const p = m.players.find(x => x.n === n), ev = m.events.filter(e => e.p === n);
      const queued = c => ev.reduce((s, e) => s + (e.k === 'DE_QUEUE' && e.c === c ? e.n || 1 : 0), 0);
      const ages = {};
      m.ages.filter(a => a.p === n).forEach(a => { ages[a.age] = a.t; });
      return { name: p.name, civ: p.civ, ages, villagers: queued('vil'), army: queued('mil'),
        buildings: ev.filter(e => e.k === 'BUILD').length, apm: Math.round(ev.length / minutes) };
    });
    const r = m.resign[0];
    const result = !r || m.spectated ? 'unknown' : r.p === 1 ? 'loss' : 'win';
    const winner = r && (r.p === 1 || r.p === 2) ? 2 - r.p : null;         // index into players: who did not resign
    const d = /^(\d{4}-\d\d-\d\d)/.exec(slug);
    return { slug, date: d ? d[1] : '', map: m.map.name, revealed: !!reveal, duration: reveal ? m.duration : null,
      result: reveal ? result : 'unknown', winner: reveal ? winner : null, players, link, mapImage };
  }

  function generateShareCardSVG(d) {
    const [a, b] = d.players, out = [];
    const text = (x, y, s, { size = 16, fill = C.text, anchor = 'start', weight = 400, spacing = 0 } = {}) =>
      out.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}" letter-spacing="${spacing}">${xe(s)}</text>`);
    const rule = (x1, y1, x2, y2) => out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${C.border}" stroke-width="2"/>`);
    out.push(`<rect width="1200" height="630" fill="${C.bg}"/><rect y="0" width="1200" height="96" fill="${C.panel}"/><rect y="560" width="1200" height="70" fill="${C.panel}"/>`);

    // header: product, date, matchup, outcome
    text(32, 34, '◈ HAWKEYE', { size: 18, fill: C.orange, weight: 700, spacing: 3 });
    text(1168, 34, [d.date, d.map].filter(Boolean).map(s => trunc(s, 34)).join(' · '), { size: 16, fill: C.dim, anchor: 'end' });
    out.push(`<text x="32" y="75" font-size="28" font-weight="700"><tspan fill="${C.orange}">${xe(trunc(a.name, 18))}</tspan>` +
      `<tspan fill="${C.dim}" font-weight="400"> vs </tspan><tspan fill="${C.cyan}">${xe(trunc(b.name, 18))}</tspan></text>`);
    // someone else will read this card, so it names the winner (in their colour) instead of saying "win" or "loss"
    const won = d.winner !== null;
    text(1168, 75, won ? `${trunc(d.players[d.winner].name, 16)} WINS` : d.revealed ? 'RESULT —' : 'RESULT HIDDEN',
      { size: 24, fill: won ? [C.orange, C.cyan][d.winner] : C.dim, anchor: 'end', weight: 700, spacing: 1 });
    rule(0, 96, 1200, 96); rule(0, 560, 1200, 560); rule(668, 96, 668, 560);

    // left: the artifact, this game's map with every building placed
    text(32, 130, 'MAP · EVERY BUILDING PLACED', { size: 13, fill: C.amber, spacing: 2 });
    if (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(d.mapImage || '')) {
      out.push(`<image x="32" y="168" width="608" height="304" href="${d.mapImage}"/>`);
    } else {
      text(336, 320, 'map not rendered', { size: 16, fill: C.dim, anchor: 'middle' });
    }
    text(32, 534, `■ ${trunc(a.name, 18)} · ${a.civ}`, { size: 15, fill: C.orange });
    text(640, 534, `${trunc(b.name, 18)} · ${b.civ} ■`, { size: 15, fill: C.cyan, anchor: 'end' });

    // right: numbers
    text(700, 130, 'DURATION', { size: 13, fill: C.amber, spacing: 2 });
    text(700, 170, d.duration == null ? 'hidden' : T.clock(d.duration), { size: 38, fill: d.duration == null ? C.dim : C.yellow, weight: 700 });
    text(1010, 214, trunc(a.name, 12), { size: 14, fill: C.orange, anchor: 'end' });
    text(1168, 214, trunc(b.name, 12), { size: 14, fill: C.cyan, anchor: 'end' });
    const row = (y, label, va, vb) => {
      rule(700, y - 24, 1168, y - 24);
      text(700, y, label, { size: 15, fill: C.dim });
      text(1010, y, va, { size: 18, fill: C.orange, anchor: 'end' });
      text(1168, y, vb, { size: 18, fill: C.cyan, anchor: 'end' });
    };
    const at = (p, age) => (p.ages[age] === undefined ? '—' : T.clock(p.ages[age]));
    AGES.forEach((age, i) => row(250 + i * 38, `${age} age`, at(a, age), at(b, age)));
    [['villagers queued', 'villagers'], ['army queued', 'army'], ['buildings placed', 'buildings'], ['actions / min', 'apm']]
      .forEach(([label, k], i) => row(364 + i * 38, label, a[k], b[k]));
    text(700, 536, 'queued and placed: orders, not what survived', { size: 12, fill: C.dim });

    // footer
    text(32, 602, 'REBUILT FROM THE REPLAY’S COMMANDS', { size: 15, fill: C.amber, spacing: 2 });
    text(1168, 602, d.link ? trunc(d.link.replace(/^https?:\/\//, ''), 70) : 'npx aoe2-hawkeye', { size: d.link ? 13 : 18, fill: C.orange, anchor: 'end' });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="${FONT}">${out.join('')}</svg>`;
  }

  /* ---------- browser only ---------- */

  /** Isometric minimap, same orientation as the map page: tile (0,0) at the LEFT corner, x up-right, y down-right. */
  function renderMapImage(m, width = 1216) {
    const cv = document.createElement('canvas'); cv.width = width; cv.height = width / 2;
    const ctx = cv.getContext('2d'), s = width / (2 * m.dim);
    ctx.setTransform(s, -s / 2, s, s / 2, 0, width / 4);
    const tile = (c, el) => c === 1 ? `rgb(${14 + el * 3},${64 + el * 5},${32 + el * 3})` : c === 2 ? '#0a2a46' : c === 3 ? '#373220'
      : c === 4 ? `rgb(${30 + el * 4},${30 + el * 4},${27 + el * 4})` : `rgb(${12 + el * 5},${28 + el * 11},${12 + el * 5})`;
    for (let y = 0; y < m.dim; y++) for (let x = 0; x < m.dim; x++) {
      const i = y * m.dim + x; ctx.fillStyle = tile(m.terrain[i], m.elev[i]); ctx.fillRect(x, y, 1.08, 1.08);
    }
    const colour = { 1: C.orange, 2: C.cyan };
    m.events.forEach(e => { if (e.k !== 'BUILD' || e.x === undefined || !colour[e.p]) return;
      const sz = e.name === 'Town Center' || e.name === 'Castle' ? 4 : e.c === 'mil' ? 2.6 : 1.8;
      ctx.fillStyle = colour[e.p]; ctx.globalAlpha = e.c === 'eco' ? 0.65 : 1; ctx.fillRect(e.x - sz / 2, e.y - sz / 2, sz, sz); });
    ctx.globalAlpha = 1;
    m.players.forEach(p => { ctx.strokeStyle = C.yellow; ctx.lineWidth = 0.7; ctx.strokeRect(p.start[0] - 3, p.start[1] - 3, 6, 6); });
    return cv.toDataURL('image/png');
  }

  const svgToDataURL = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  function svgToPNG(svg) {
    return new Promise((ok, no) => {
      const img = new Image(), cv = document.createElement('canvas');
      cv.width = 1200; cv.height = 630;
      img.onload = () => { cv.getContext('2d').drawImage(img, 0, 0); cv.toBlob(b => (b ? ok(b) : no(new Error('canvas.toBlob failed'))), 'image/png'); };
      img.onerror = () => no(new Error('the card could not be drawn'));
      img.src = svgToDataURL(svg);
    });
  }

  async function downloadCard(svg, filename = 'hawkeye-card.png') {
    const url = URL.createObjectURL(await svgToPNG(svg));
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Web Share with the PNG where the browser can share files, else download. */
  async function shareCard(svg, title, text, filename = 'hawkeye-card.png') {
    const file = new File([await svgToPNG(svg)], filename, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ title, text, files: [file] }); return 'shared'; }
      catch (e) { if (e.name === 'AbortError') return 'cancelled'; if (e.name !== 'NotAllowedError') throw e; }
    }
    await downloadCard(svg, filename);
    return 'downloaded';
  }

  const api = { buildCardData, generateShareCardSVG, renderMapImage, svgToDataURL, svgToPNG, downloadCard, shareCard };
  root.HKShare = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
