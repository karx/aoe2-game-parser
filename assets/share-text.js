/* The plain-text twin of the share card. Pure: card data in, string out. Works in the page and in node tests. */
(function (root) {
  const clock = ms => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`; };

  /* Never invents a link: without data.link (a page others can really open) it points at the tool instead. */
  function buildShareText(d) {
    const [a, b] = d.players;
    const verb = d.result === 'win' ? 'beat' : d.result === 'loss' ? 'lost to' : 'vs';
    const won = d.result === 'unknown' && d.winner !== null ? ` ${d.players[d.winner].name} won.` : '';
    const length = d.duration == null ? '' : ` in ${clock(d.duration)}`;           // a spoiler-free card carries no length
    const lines = [`◈ Hawkeye: ${a.name} (${a.civ}) ${verb} ${b.name} (${b.civ}) on ${d.map}${length}.${won}`];
    const ages = ['Castle', 'Feudal'].find(age => a.ages[age] !== undefined && b.ages[age] !== undefined);
    const facts = [];
    if (ages) facts.push(`${ages} ${clock(a.ages[ages])} vs ${clock(b.ages[ages])}`);
    facts.push(`villagers queued ${a.villagers} vs ${b.villagers}`);
    lines.push(facts.join(' · '));
    lines.push(d.link ? `Review it: ${d.link}` : `Review your own games: npx aoe2-hawkeye`);
    return lines.join('\n');
  }

  const api = { clock, buildShareText };
  root.HKShareText = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
