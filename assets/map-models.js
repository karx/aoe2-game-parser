/* Hawkeye building models: original low-poly shapes made of code. No image or mesh files, nothing taken from the game.
   A model is a list of parts in tiles: { x, y, w, d, z, h, roof } on the building's own footprint (0,0 = centre).
   The base is the true footprint, so a model never moves the building; height is a symbol, not data. */
(function (root) {
  'use strict';
  const box = (w, h, o) => ({ x: 0, y: 0, w, d: w, z: 0, h, roof: 'flat', ...o });
  const corner = (k, w, h) => [[-k, -k], [k, -k], [k, k], [-k, k]].map(([x, y]) => box(w, h, { x, y }));
  const KIND = {
    house: s => [box(s * .8, .45, { roof: 'gable', rh: .5 })],
    camp: s => [box(s * .8, .3, { d: s * .5, roof: 'gable', rh: .35 })],
    mill: s => [box(s * .6, .8, { roof: 'hip', rh: .6 })],
    hall: s => [box(s * .85, .6, { d: s * .6, roof: 'gable', rh: .6 }), box(s * .28, 1.2, { x: -s * .28, y: -s * .28 })],
    church: s => [box(s * .8, .8, { d: s * .5, roof: 'gable', rh: .7 }), box(s * .26, 1.7, { x: -s * .3, roof: 'hip', rh: .8 })],
    market: s => [box(s * .36, .45, { x: -s * .22, y: -s * .22, roof: 'hip', rh: .4 }), box(s * .36, .45, { x: s * .22, y: -s * .22, roof: 'hip', rh: .4 }), box(s * .36, .45, { x: s * .22, y: s * .22, roof: 'hip', rh: .4 })],
    tc: s => [box(s * .5, 1, { x: -s * .14, y: -s * .14, roof: 'hip', rh: .9 }), box(s * .3, .5, { x: s * .26, y: -s * .2, roof: 'gable', rh: .4 }), box(s * .3, .5, { x: -s * .2, y: s * .28, roof: 'gable', rh: .4 })],
    castle: s => [...corner(s * .36, s * .22, 2), box(s * .66, 1.3), box(s * .3, 2.6)],
    tower: s => [box(s * .7, 2), box(s * .9, .3, { z: 2 })],
    wall: s => [box(s, .6)],
    block: s => [box(s * .75, .6)],
  };
  const OF = { House: 'house', 'Lumber Camp': 'camp', 'Mining Camp': 'camp', Mill: 'mill', Folwark: 'mill', Blacksmith: 'camp',
    Barracks: 'hall', 'Archery Range': 'hall', Stable: 'hall', 'Siege Workshop': 'hall', Dock: 'camp', Monastery: 'church', University: 'church',
    Market: 'market', 'Town Center': 'tc', Castle: 'castle', Krepost: 'castle', Donjon: 'tower', Outpost: 'tower', 'Watch Tower': 'tower',
    'Guard Tower': 'tower', Keep: 'tower', 'Bombard Tower': 'tower', 'Palisade Wall': 'wall', 'Stone Wall': 'wall', 'Fortified Wall': 'wall' };
  const FLAT = new Set(['Farm', 'Fish Trap', 'Pasture']);              // ground, not a building: stays a tile
  const kindOf = name => FLAT.has(name) ? null : OF[name] || 'block';
  const parts = (name, size) => { const k = kindOf(name); return k ? KIND[k](size) : []; };

  // faces of one part in draw order, as [[x,y,z] x n] with a shade. Seen from the isometric side: -x is left, +y is right.
  function faces(p) {
    const X0 = p.x - p.w / 2, X1 = p.x + p.w / 2, Y0 = p.y - p.d / 2, Y1 = p.y + p.d / 2, b = p.z, t = p.z + p.h, r = t + (p.rh || 0);
    const out = [{ s: .5, v: [[X0, Y0, b], [X0, Y1, b], [X0, Y1, t], [X0, Y0, t]] }, { s: .72, v: [[X0, Y1, b], [X1, Y1, b], [X1, Y1, t], [X0, Y1, t]] }];
    if (p.roof === 'hip') out.push({ s: .8, v: [[X0, Y0, t], [X1, Y0, t], [p.x, p.y, r]] }, { s: .8, v: [[X1, Y0, t], [X1, Y1, t], [p.x, p.y, r]] },
      { s: .66, v: [[X0, Y0, t], [X0, Y1, t], [p.x, p.y, r]] }, { s: 1, v: [[X0, Y1, t], [X1, Y1, t], [p.x, p.y, r]] });
    else if (p.roof === 'gable') out.push({ s: .8, v: [[X0, Y0, t], [X1, Y0, t], [X1, p.y, r], [X0, p.y, r]] },
      { s: .5, v: [[X0, Y0, t], [X0, Y1, t], [X0, p.y, r]] }, { s: 1, v: [[X0, Y1, t], [X1, Y1, t], [X1, p.y, r], [X0, p.y, r]] });
    else out.push({ s: 1, v: [[X0, Y0, t], [X1, Y0, t], [X1, Y1, t], [X0, Y1, t]] });
    return out;
  }
  const depth = (x, y) => y - x;                                       // larger = nearer the viewer: draw later
  const mesh = (name, size) => parts(name, size).sort((a, b) => a.z - b.z || depth(a.x, a.y) - depth(b.x, b.y)).flatMap(faces);
  root.HKModels = { kindOf, parts, faces, mesh, depth };
})(typeof globalThis !== 'undefined' ? globalThis : this);
