# RFC: A map that answers questions

| | |
|---|---|
| Date | 2026-12-22 |
| Status | Steps 1, 2, 3 and 5 built on this branch. 4 and 6 open |
| Measured on | the 17 committed showcase games, `node tools/measure_map.mjs` |
| Keeps | the rule in `RFC-replay-justice.md`: commands, not simulated state |

## Problem

- The map cannot zoom. At 1500 px wide a tile is about 5 px, so a house is 10 px. No model or icon is readable at that size.
- It offers ten or more layer switches and no starting point. The reader has to know which layers answer which question.
- The 0.3.0 layers (gaia, command chains, worker/army heat, terrain names) need schema v2. All 17 showcase games are v1, so the public site shows none of them.

## How the knowledge is organised

| Level | On the map | Example |
|---|---|---|
| Data | what the replay holds | orders, buildings, camera samples |
| Information | the existing layers | order dots, camera trail |
| Knowledge | layers joined together, each marked `≈` as a proxy | contact, territory, enemy orders against the camera |
| Wisdom | the player's own conclusion | a note pinned to a time and, later, a place |

The panel starts from a question. A question sets the layers and lists the moments worth opening.

## What was tested

| Idea | Result | Decision |
|---|---|---|
| Contact: 8+ orders each within 8 tiles in 30 s | 472 windows, 113 when one player is moved in time (4.2x), above control in 17/17 games | Build |
| Enemy orders at the recorder's buildings, and when they came on screen | within 15 s 78.5%, at unrelated moments 47.1%. Not within 60 s 8.6% (33 of 382), unrelated 28.7% | Build |
| Territory from placed buildings | names the next building's owner 95.1%, "nearer start" 90.1%. Without Nomad maps 95.3% and 92.6% | Build, as a small gain |
| Buildings as 3D models | hide 3.3% of building centres (156 of 4797) | Build, zoomed in only |
| Taller 3D terrain | military buildings on higher ground 17.0%, lower 12.9%. Orders 12.0% and 11.4% | Skip. The current step is enough |
| "What wins games" | 12 comparisons, none significant. Best was territory in the first half, p = 0.08 before correcting for 12 tries. 17 games, 13 players | Do not show |

Contact and raids say that orders were given, not that a fight happened. The camera data does not record minimap glances, screen size or zoom: "on screen" assumes 1920x1080 at 100% zoom. A first version used a 12-tile circle and wrongly flagged raids near the edge of the screen.

## 3D assets

- Models are code (`assets/map-models.js`): boxes and roofs on the true footprint. No downloads, no library, MIT like the rest.
- The game's own art stays local-only, as `tools/icons.py` already has it.
- Height is a symbol. It carries no data.
- No unit models. A unit on the map would claim a position the replay does not hold.

## Plan

1. **Zoom, drag, link to a place.** Built, with pinch and buttons for touch screens.
2. **Models above 9 px per tile.** Built.
3. **Ask the map:** four questions, findings list, timeline marks, `n` / `p`. Built.
4. **Showcase as schema v2.** Needs the original replays. The terrain fix below is in.
5. **Link Flows and Map.** Built. Contacts are marked under the orders chart; pressure and contested moments open at their place (206 of 240 moments; the rest have no single place).
6. **Notes with a place.** A note keeps `x, y` as well as a time.

## Found on the way

- `terr_class()` filed `Jungle Grass` (ids 60 and 83) under forest. In the parser's `de-66.3` sample that painted 88% of the map as trees. Fixed: forest is now 11%.
- Two showcase games have almost no forest: Arabia (cc vs wrlucho, 60 tiles) and Ubari (none). v1 files keep no terrain ids, so the cause needs the replay.
- `npm run smoke` failed five checks on `main`. Two were the test reading "not a confirmed loss" as a result, now fixed. Three remain: phone width of one overview, a showcase game without its `unresolved` summary, and 404s in the console.

## Open questions

- This was made without the `kaaro-design` skill, which is not in the repository. It needs that pass before release.
- When local icons are present they replace the models. Should models win when zoomed in?
- The thresholds (8 orders, 8 tiles, the assumed screen) were chosen on these 17 games. Check them on games not used here.
