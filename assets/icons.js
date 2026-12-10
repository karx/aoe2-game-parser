/* Game icons, when this machine has them (tools/icons.py). Local only: the public site never asks.
   HKIcons.slot() leaves an empty marker; HKIcons.fill() turns markers into pictures once the index is in.
   With no index the markers stay empty and the page reads as plain text. */
(function () {
  'use strict';
  const local = location.protocol === 'file:' || ['127.0.0.1', 'localhost'].includes(location.hostname);
  const ready = !local ? Promise.resolve(null) : new Promise(done => {
    const s = document.createElement('script');
    s.src = 'data/icons/index.js'; s.onload = () => done(window.ICONS || null); s.onerror = () => done(null);
    document.head.appendChild(s);
  });
  // names the game's files spell differently
  const ALIAS = { unit: { Trebuchet: 'Trebuchet (Packed)', Longboat: 'Longship' }, civ: { hindustanis: 'indians', maya: 'mayans' } };
  const find = (icons, kind, name) => {
    const key = kind === 'civ' ? name.toLowerCase() : name, a = (ALIAS[kind] || {})[key] || key;
    const has = k => icons[k] && Object.prototype.hasOwnProperty.call(icons[k], a);
    if (has(kind)) return icons[kind][a];
    return kind === 'tech' && has('unit') ? icons.unit[a] : null;     // a unit-line upgrade shows the unit it gives
  };
  const slot =(kind, name) => { const i = document.createElement('i'); i.className = 'ico ico-' + kind; i.dataset.ico = kind; i.dataset.name = name; return i; };
  const fill = root => ready.then(icons => {
    if (!icons) return;
    root.querySelectorAll('[data-ico-notice]').forEach(n => { n.hidden = false; });     // the credit shows wherever the art does
    root.querySelectorAll('i[data-ico]:empty').forEach(i => {
      const file = find(icons, i.dataset.ico, i.dataset.name);
      if (!file) return;
      const img = document.createElement('img');
      img.src = 'data/icons/' + file; img.alt = '';             // decoration: the name stays written beside it
      i.appendChild(img);
    });
  });
  // for canvas drawing: the picture once it has loaded, else null
  let index = null;
  const cache = new Map();
  ready.then(i => { index = i; });
  const image = (kind, name) => {
    const file = index && find(index, kind, name);
    if (!file) return null;
    let img = cache.get(file);
    if (!img) { img = new Image(); img.src = 'data/icons/' + file; cache.set(file, img); }
    return img.complete && img.naturalWidth ? img : null;
  };
  window.HKIcons = { slot, fill, ready, image };
})();
