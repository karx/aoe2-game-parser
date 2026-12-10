# RFC: Justice to the AoE2 replay, without a second engine

| | |
|---|---|
| Author | kaaro |
| Date | 2026-12-10 |
| Reviewed | 2026-12-11 |
| Status | Accepted for 0.3.0 |
| Specimen | `data/showcase/2026-11-30-2339-kaaro-vs-fugideros.js` (520226 bytes, no `v`, no `chat`) |
| Scope | 1v1 Hawkeye match files and the three review pages |

## Overview

AoE2 DE is lockstep. The client is the function `world(t) = Engine(ruleset, header, seeded RNG, commands up to t)`. Hawkeye does not evaluate that function. `tools/extract.py` walks the vendored fast parser (`mgz.fast`) once and writes `window.MATCH`. Overview (`match.html`), Map (`map.html`), and Flows (`flows.html`) compress that projection.

The pages already keep faith with the file. Queued units, placed buildings, and pressure are labeled as proxies. Results go through `HKSpoil.slot` / `HKSpoil.shown` in `assets/spoilers.js`. Resources, kills, and unit positions are refused. This RFC leaves that contract in place.

The gap is density. The header and the command payloads contain geography and identity that `extract()` drops before a page can see them, and the pages then flatten what remains into age milestones, one mixed order heat, and buildings that never leave. This RFC versions the match file, measures the specimen, and retains the dropped fields that are already unambiguous in the fast parser's dict. The map draws gaia start positions, a command chain for one object id, and a split of order heat by the role sets `extract()` already computes. The overview shows the composition the military table already totals. A threaded chain is a sequence of commands. A deleted id is a `DELETE` command. An enemy `ORDER` with `d < 1.6` of a placed house is a contest proxy.

Simulated state stays out. There is no mini-engine, no reconstructed stockpile, no "units alive" series, and no unit position between orders.

## Review — 2026-12-11

Reviewed against `recs/Gurjaras-vs-Britons-2026-11-30.aoe2record` (not committed) with `venv/bin/python tools/measure.py --check --replay`. The scorer printed 183 passed or skipped, 0 failed.

- Gaia allow-list draws **131** objects (`food` 24, `hunt` 13, `gold` 57, `stone` 35, `hostile` 2), `gaia_cut` 0. That is at most 400, so the map layer **defaults on**. This RFC does not coalesce. Oysters and Cow have no dataset id; `--replay` prints them and skips them. Goose, trees, birds, flares, Komodo Dragon, and `#<digits>` stay off the list.
- Market clicks on this file: every `amt` is 1, and `res` is 0, 1, or 2 (food, wood, stone). The multiset was `((1, 1), 77), ((0, 1), 42), ((2, 1), 15)`. The file does not store 100 or a price. `n` stays the selected market.
- Class-4 tiles are mostly Dry Grass (3431 of 3546). Hover shows the palette name. `terr_class()` colors stay.
- SPECIAL stays undecoded. WISHLIST item 1 stays open. There is no engine in this release.

§3 records the layer default on from this count.

## Background & Motivation

### What the pipeline does today

```mermaid
flowchart LR
  rec[".aoe2record"] --> fast["mgz.fast.header + fast.operation"]
  fast --> ex["extract()"]
  ex --> match["window.MATCH"]
  match --> ov["match.html moments + tables"]
  match --> map["map.html layers"]
  match --> fl["flows.html series"]
  ex --> vis["vision_model() base64 uint16"]
  vis --> match
  chat["typed chat"] --> side["slug.chat.js via library.write"]
  ex --> ages["ages[] from system chat, kept"]
```

`extract()` (`tools/extract.py`) is the only writer. `tools/analyze.py` and `tools/publish.py` persist through `library.write`, which pops `chat` into `<slug>.chat.js` and omits that sidecar unless `publish.py --chat`. `tools/web.py` `run()` JSON-encodes the `extract()` return for a browser upload, chat included, into IndexedDB. `tools/build.py` zips `extract.py`, `specs.py`, `refextra.py`, `library.py`, `ingest.py`, and `web.py` into `data/parser.zip` for Pyodide. Those modules stay on the standard library plus the vendored parser.

The pages assume two players. `assets/load.js` `normalize()` throws otherwise, renumbers the recorder to 1, and cleans strings before any page builds HTML. `assets/common.js` `winner()` is `OPP(resign[0].p)` or null. `assets/share-card.js` `buildCardData()` is the only share assembler; duration and winner are omitted unless `reveal` is set.

### Specimen, read from the committed file

kaaro (Gurjaras, profile 2997669, start 95, 69, team 2) vs Fugideros (Britons, profile 2356745, start 29, 38, team 3). MegaRandom, map id 77, dim 120, save 68.9, speed `1.690000057220459`, pop 200, recorder 1. Duration 3809214 ms, which `fmt` floors to 63:29. 5390 events, 1744 view samples, 12 relics, 3 of them with orders. The last view sample is `[3803564, 51.78177261352539, 62.79365539550781]`. Command counts: kaaro 3195, Fugideros 2195. Action kinds include MOVE 1904, DE_QUEUE 960, ORDER 795, BUILD 427, GATHER_POINT 385, SPECIAL 279, DELETE 118, RESEARCH 76, BUY 71, STANCE 69, SELL 63, PATROL 43, DE_MULTI_GATHERPOINT 38, and one RESIGN at 3809214 by player 2. ATTACK_GROUND is 1. DE_ATTACK_MOVE, FORMATION, REPAIR, and both tribute names are 0. GAME is 3 rows: two at t=520 for player 2, one at t=1696196 for player 1.

Queues, summing `DE_QUEUE` `n` (the parser's `amount`, which overwrites `len(object_ids)`):

| Player | Head of the queue |
|---|---|
| kaaro | Villager 461, Scout Cavalry 288, Shrivamsha Rider 186, Armored Elephant 32, then Skirmisher 20, Mangonel 9, Trebuchet 4, Spearman 1, Chakram Thrower 1, Monk 1 |
| Fugideros | Villager 227, Spearman 156, Archer 85, Scout Cavalry 76, then Longbowman 13, Trebuchet 11 |

Deletes, by the class `extract()` writes after the pass: kaaro `vil` 90 and `unk` 24; Fugideros `unk` 4. Zero `bld`, zero `mil`. Market clicks: kaaro 14 BUY / 40 SELL, Fugideros 57 BUY / 23 SELL. Every BUY and SELL row is `{t, p, k, n}` with `n === 1`.

Age arrivals are the `ages[]` rows. The click is the last `RESEARCH` of that age at or before the arrival, which is what `match.html` already selects (`clicks.filter(e => e.t <= r).pop()`). kaaro has two Castle clicks, 1021622 and 1021853; the later one is the 17:01 the moments list uses.

| Player | Age | Click ms | Arrival ms | Delta s | Dataset s |
|---|---|---:|---:|---:|---:|
| kaaro | Feudal | 461383 (7:41) | 593574 (9:53) | 132.191 | 130 |
| Fugideros | Feudal | 531117 (8:51) | 680087 (11:20) | 148.970 | 130 |
| Fugideros | Castle | 747758 (12:27) | 907741 (15:07) | 159.983 | 160 |
| kaaro | Castle | 1021853 (17:01) | 1181619 (19:41) | 159.766 | 160 |
| Fugideros | Imperial | 1761980 (29:21) | 1951764 (32:31) | 189.784 | 190 |
| kaaro | Imperial | 1926805 (32:06) | 2116790 (35:16) | 189.985 | 190 |

The dataset durations are constants, not replay fields. Castle and Imperial on this file sit within 0.25 s of 160 and 190, on the short side. Feudal does not.

Fugideros's Loom is `RESEARCH` at 512391 (8:32). The gap from Loom to the Feudal click is 18.726 s, so a 25 s Loom still has 6.274 s left at the click. Lateness against 130 s is 18.970 s. A Loom-only overlap accounts for 6.274 s of that and leaves 12.696 s. The same player's log also has `DE_QUEUE` Villager at 499577 (8:19), 12.814 s before Loom, and no `RESEARCH` strictly between the Feudal click and the arrival. One villager is queued at 660916, inside the window, so it does not sit in front of the click. A single-queue story (25 s villager, then 25 s Loom, then 130 s Feudal) predicts arrival at 679577, 510 ms before the chat line. That story is a model of the TC queue. The file does not say the three commands shared a building. See H2. The pages will keep printing the click and the arrival, not a corrected research interval.

### Where the file is telling the truth and the page is not

Each player header exports 11 objects, with no instance id. Six of them sit on the starting Town Center:

| Object | kaaro (start 95, 69) | Distance | Fugideros (start 29, 38) | Distance |
|---|---|---:|---|---:|
| Town Center | 95, 69 | 0 | 29, 38 | 0 |
| Town Center | 96, 68 | 1.414 | 30, 37 | 1.414 |
| Town Center | 94.5, 69.5 | 0.707 | 28.5, 38.5 | 0.707 |
| #1649 | 95.25, 68.75 | 0.354 | 29.25, 37.75 | 0.354 |
| Town Center | 94, 70 | 1.414 | 28, 39 | 1.414 |
| #890 | 94, 70 | 1.414 | 28, 39 | 1.414 |

`map.html` `starts()` strokes every object named Town Center with a 3.6-tile quad. The page draws four town centers per player. The first `BUILD` named Town Center is Fugideros at t=911460 (15:11), tile (43, 44), `n` 7. That is the first extra TC command. The header cluster is one 4×4 building's child objects (`bsize('Town Center')` is already 4 in `assets/common.js`). #1649 and #890 are unresolved dataset ids (`name_of` falls through to `#<id>`). This RFC does not assign them names. On this file #890 shares a point with a Town Center corner. #1649 is 0.354 from the nearest Town Center part.

The same four-part footprint was measured on all 17 showcase files. Each player who has Town Centers has exactly four objects with that name. Pairwise diameter is 2.828. Adjacent corners are 1.414 apart, so single-linkage at `hypot <= 1.5` is one component of size 4. Requiring every pair to lie within 1.5 splits the component, including on this specimen. The centroid is 0.177 from the nearest part, and that part is a corner.

Seven files have a part farther than 2 from `player.start`. Max part-to-start, and the count of such parts across both players: `2026-11-27-2050-onivinchester-vs-wraccm.js` 2.027 (2); `2026-11-27-2233-onivinchester-vs-wraccm.js` 3.251 (4); `2026-11-29-2035-wrsebastian-vs-vitliereyy.js` 3.251 (4); `2026-11-29-2255-vithera-vs-wrsebastian.js` 2.027 (2); `2026-11-29-2311-vithera-vs-wrsebastian.js` 3.251 (4); `2026-11-29-2357-vithera-vs-wrsebastian.js` 2.639 (2); `2026-11-30-0106-vithera-vs-wrsebastian.js` 2.027 (2). On Tidepool (`2026-11-27-2233`) player 1 starts at (97.299, 51.701). The centroid of the four parts is (95.875, 53.125), 2.014 from that start. A size-4 quad on the start misses the building. Two nomad files have zero Town Center objects: `2026-11-29-1814-wrsebastian-vs-vitliereyy.js` and `2026-11-29-2213-cc-vs-ostemo.js`. The drawing rule is §8. H1 stays a claim about this specimen.

The other five objects per player are three Villagers, one scout (Camel Scout / Scout Cavalry), and one Flare. No mine, bush, deer, boar, sheep, or wolf is on either player. Those live on header players with `number <= 0`. The player loop skips `number <= 0`. The relic comprehension does not: it keeps `object_id == 285` from every header player (12 relics here). Sheep that a map script gives a player at start are already in `players[].objects` on other showcase files, because their `number > 0`. Gaia is the set this specimen does not contain.

`terr_class()` collapses each tile to 0 grass, 1 forest, 2 water, 3 beach, 4 other. Elevation is kept. This map's arrays are 14400 long: class 0 × 9310, class 1 × 1544, class 4 × 3546, no class 2 or 3, elevation 0–3. Orthogonal components of class 1: 37 components, 5 isolated tiles, median size 17, largest 1020. A woodline and a class-1 isolate are the same color; on this map 5 tiles are isolates. `terr_class()` returns 1 when the dataset name contains bush, palm, jungle, or bamboo, so an isolate is a class-1 tile with no orthogonal class-1 neighbor. The showcase maximum is 87 isolates and 161 components, on `2026-11-30-0017-vithera-vs-wrsebastian.js`. The 3546 class-4 tiles are the collapse that ids would name. JSON size of the two arrays is 28801 + 28801 characters. Each vision grid is 38400 characters of base64 (120×120 uint16). Events JSON is 308746 characters.

### What the command row keeps

For every action with `player_id > 0`, the row is `{t, p, k: action.name}`. Coordinates are kept when `x` is present and `x >= 0`, rounded to 0.1. `n` is `len(object_ids)` when that list is non-empty, then overwritten with `amount` for `DE_QUEUE`. The ids themselves are used to update the in-memory `role` sets and the vision `moves` list, then discarded. `role` is not written out.

`role` rules, as coded:

- Header object id in `specs.VILLAGER_OBJECT_IDS` → `vil`, including when the header player is not exported.
- `BUILD`, `WALL`, `REPAIR` → those ids are `vil`.
- `DE_QUEUE`, `RESEARCH`, `GATHER_POINT` → those ids are `bld`.
- `PATROL`, `DE_ATTACK_MOVE`, `STANCE`, `FORMATION`, `ATTACK_GROUND` → `mil`.
- `ORDER` whose `target_id` is a relic, and the action is not `GATHER_POINT` → those ids are `monk`.
- `DELETE` class, after the whole pass, in order `vil`, `bld`, `mil`, else `unk`. Monk is not a delete class.

A villager who never builds, walls, or repairs, and who was not a starting villager id, stays `unk`. The comment in `extract()` says so. `MOVE` and `ORDER` do not add an id to `mil`. On this specimen the classifying commands are PATROL 43, STANCE 69, and ATTACK_GROUND 1 (113). DE_ATTACK_MOVE and FORMATION are 0, against 1904 MOVE and 795 ORDER. An id that only right-clicks stays `unk` and is drawn on the unclassified series. Whole-log role looks ahead: an id is `mil` only because some patrol, attack-move, stance, formation, or attack-ground command in the file put it there.

On this specimen, 1408 of 1904 MOVE rows and 439 of 795 ORDER rows have no `n`, which means the fast parser returned no `object_ids`. Sum of `n` across all events is 14983. Max `n` is 52 (a MOVE). A path built from retained ids cannot cover those 1847 commands. This RFC does not treat that as a parser bug and does not patch `vendor-aoc-mgz`.

Payloads the fast parser already returns (`mgz/fast/actions.py`, `parse_action_71094`) and `extract()` drops:

| Action | Parsed fields dropped | On this specimen |
|---|---|---|
| BUY, SELL | `resource_id` (int16), `amount` (int16), the market `object_id` | 134 rows, `n` is 1 |
| STANCE | `stance_id` | 69 rows |
| FORMATION | `formation_id` | 0 rows |
| SPECIAL | `order_id`, `slot_id`, `target_id` (x, y kept when `x >= 0`) | 279 rows, 186 with coordinates, sum of `n` 728 |
| GAME | `command_id`; command 0 also returns `target_player_id` and `diplomacy_mode`; command 1 returns `speed`; commands 13, 14, 17, and 18 return `number` | 3 rows: two at t=520 player 2, one at t=1696196 player 1 |
| DE_TRIBUTE | four floats, then `target_player_id = data.read(1)`, one `bytes` value | 0 rows |
| DE_MULTI_GATHERPOINT | `target_id`, `x`, `y`; no `object_ids` | 38 rows, all with coordinates |
| WALL | `building_id`, `x_end`, `y_end` | 18 rows; only the first point and `n` survive |
| ORDER, GATHER_POINT, GUARD, REPAIR, UNGARRISON | `target_id` (relics are the exception: the id is matched, then dropped). ORDER and UNGARRISON unpack `target_id` unsigned, so a sentinel of -1 arrives as 4294967295. GATHER_POINT is signed, so -1 stays -1. REPAIR has ids and `target_id` and no x, y | ORDER 795, GATHER_POINT 385, REPAIR 0 |

`extract()` has a branch `a.name == 'TRIBUTE'` that stores `amount` only. The DE fast parser's name is `DE_TRIBUTE`, and the payload has four floats rather than `amount`. The branch does not fire on DE. `target_player_id` on that payload is `bytes` of length 1 (`BytesIO.read(1)` in `parse_action_71094`; `vendor-patches/aoc-mgz-pr147.diff` does not touch that function). `extract()` converts that byte with `int.from_bytes`. This RFC does not patch the parser to do it. DE_TRANSFORM is documented inside the parser as a guess ("autoscout enable?"): the second uint is unpacked and discarded before `extract()` runs. 41 DE_TRANSFORM rows exist here, the first of them at t=416, each with `n` 1. This RFC stores the object id and does not fork the parser to recover the discarded uint.

SPECIAL stays an unknown opcode. `skill/aoe2-hawkeye/SKILL.md` names order 4 as a dequeue candidate that needs a calibration replay. This RFC preserves `order_id` and `slot_id` as integers and does not map them.

### What the pages flatten

`match.html` moments, around the builder in `rest()`, are milestones only: age click, age arrival, first military building, first army queued, first extra TC, first castle, resign. Resign is the one row wrapped in `HKSpoil.slot`. Composition of this game is the "most queued" cell of the military table (`tally2`, top 6) and the villagers-by-age cell of the economy table (`vilByAge`). Market clicks, delete counts, and relic orders are absent from Overview. Relic orders are not on Flows either. `SKILL.md` says the Flows panel lists them; the list is `relicUI()` in `map.html`.

`map.html` layers: start, relics, buildings placed, gather points, order dots, order heat, camera trail, camera heat, fog. Buildings are appended in time and never leave. Fog is `vision_model()`: straight-line walks, LOS from `tools/specs.py`, mid-game units at `DEFAULT_UNIT_LOS` (4). The opponent camera is not in the file. Orientation is fixed: tile (0,0) at the left corner, x up-right, y down-right.

`flows.html` is the instrument. `ZONE = 28`. An order "toward the enemy" is any `ORDER_KINDS` command (`assets/common.js`: MOVE, ORDER, PATROL, DE_ATTACK_MOVE, ATTACK_GROUND, GROUP_MULTI_WAYPOINTS, ADD_WAYPOINT) with a point within 28 tiles of the enemy start, weight `min(n || 1, 40)`. The chart title and `about.html` `#g-pressure` call that series army orders. The series is every such command, workers included. Housing placed counts every House (+5), TC (+5), and Castle (+20) as still standing. The hit mark is an enemy `ORDER` (not a MOVE) with `d < 1.6` (`bd = 1.6` in `flows.html`) of a House, TC, or Castle placed earlier. A distance of exactly 1.6 is not a hit. The chart note already says those marks are not confirmed kills. The moment label still says "hits". `about.html` `#g-fight` calls the mixed series one side's army orders toward the enemy. `match.html` describes Flows as army-order pressure, and the README feature line uses that phrase. `tools/seo.py` `PAGES['flows.html']` says "army orders toward the enemy", and `python tools/seo.py` copies that string into the meta description, `og:description`, `twitter:description`, and the JSON-LD `description` between `<!-- seo: generated by tools/seo.py -->` and `<!-- /seo -->`. `PAGES['index.html']` says "army pressure" for the same series. `README.md` under "What the data can and can't show" says "Order heat mixes worker and army orders." That sentence is outside the agent-prompt fence. `SKILL.md` puts relic orders on the Flows panel in one sentence and on the Map in the next. Candidate moments are peaks of the proxy, plus hit clusters, villager-delete bursts, and house gaps. Flows stays that panel.

### Corrections to the brief, where the code won

1. `TRIBUTE` / `amount` is not the DE path. DE is `DE_TRIBUTE` with four resource floats and a target player. This file has neither.
2. BUY/SELL `n` is the selected market, here always 1. The commodity amount is a different field, and it is dropped.
3. DE_TRANSFORM's second integer never reaches `extract()`. Several rows sit at t=416. They are preserved as ids, not decoded.
4. 1847 MOVE+ORDER commands have no ids to retain. Paths cover the commands that named an id.
5. A `BUILD` row's ids are the villagers on the command (`n` up to 33 here, and 7 on the first extra TC). `DELETE` has no coordinates. A placed building cannot be joined to a later delete. The map can mark a building contested via the `d < 1.6` proxy. It can mark a starting object deleted only after that object's instance id is exported and a `DELETE` names it. This file's deletes class as `vil` or `unk` only, so no starting building is in that set. A villager who builds and is later deleted is the normal overlap (90 `vil` deletes) and says nothing about the created building.
6. Relic orders are on the map, not on Flows.
7. The Loom-only reading of Fugideros's feudal lateness leaves ~12.7 s. A villager command 12.814 s before Loom makes a single-queue prediction land 510 ms from the chat line. That prediction is not displayed. See H2.
8. The committed specimen has no `unresolved` key. Current `extract()` always returns one, and `library.write` does not strip it. A fresh parse of an empty unresolved map would add `"unresolved":{}`.

## Goals & Non-Goals

### Goals

1. Give every match file a schema version the page can recognize, and a dev script that scores the hypotheses on the files we already have.
2. Keep object ids and the unambiguous parsed payloads on the event, inside a stated size bound.
3. Export gaia food, hunt, gold, stone, and hostile animals as start positions, using the whole-name allow-list in §3. Fish, oysters, box turtles, and Forage Bush are on that list. Trees, birds, flares, and `#<digits>` names are off it. Draw them as a static layer when the field exists. The layer defaults on only after `--replay` on this specimen prints at most 400 marks.
4. Thread commands that share an id into a chain for one selected id, and split order heat and the Flows zone series into worker, `mil`, and unclassified. `mil` means the id used patrol, attack-move, stance, formation, or attack-ground somewhere in the log. `MOVE` and `ORDER` do not put an id in `mil`. The dim series stays the full zone count.
5. Show composition on Overview: army mix, villagers queued by age, market clicks, delete lower bound, relic orders. Milestones stay, each still a link into the map.
6. Draw a placed House, TC, or Castle that the `d < 1.6` proxy flags differently from one that was only ordered. Copy says ordered, deleted, or contested. The contested string ends in `not a confirmed loss`.
7. Keep old showcase files rendering with no rewrite. New layers hide when their fields are absent.

### Non-goals

- A running client, a headless sim, or a reimplementation of combat, economy, pathfinding, or the TC queue. Bucket A stays in the client: positions, facing, real paths, garrison contents, construction progress, HP, stockpiles, idle count, villagers actually on a resource, market price, units alive, kills, conversions, buildings that fell, true fog, the opponent camera, and the reason a click and a chat arrival differ.
- Decoding SPECIAL, GAME, or DE_TRANSFORM into words. The integers are stored, and GAME command 1's `speed` is stored as the parsed float. No opcode table is shipped that turns `order_id == 4` into a dequeue, and no table turns a diplomacy mode into a stance name.
- Unit-count approximations (WISHLIST item 6). Deferred until ids and deletes are trustworthy, which this RFC does not complete: created buildings have no id on the `BUILD` row, and `unk` deletes are not villagers.
- Team games (WISHLIST item 8). `load.js` still requires two players.
- Putting chat back into the match file. Age arrivals already come from system chat before the strip.
- A visual restyle. Behavior and data only. Register A (black, IBM Plex Mono, 1px borders, orange recorder, cyan opponent, yellow cursor) applies when someone later touches pixels. New marks use the existing color tokens.
- Changing isometric orientation.
- Per-tick or per-second simulation state. 5390 events times retained ids is in scope. A position sample per unit per tick is not.
- Rewriting `data/showcase/` in the first PR. Re-parse is an explicit local action.
- Patching `aoc-mgz` beyond the existing `vendor-patches/aoc-mgz-pr147.diff`.

### Buckets, restated against the code

**Bucket A — client only.** Listed under non-goals. Hawkeye does not capture it.

**Bucket B — in the header or the parsed action, dropped by `extract()`.** Gaia except relics. Terrain ids. Object ids. BUY/SELL resource and amount. STANCE and FORMATION values. SPECIAL `order_id`, `slot_id`, `target_id`. GAME `command_id` plus the already-parsed subfields (target player, diplomacy mode, speed, number), stored as numbers. DE_TRIBUTE's four amounts and the one-byte target player. DE_MULTI_GATHERPOINT `target_id`. WALL end point and building type. ORDER, GATHER_POINT, GUARD, FOLLOW, REPAIR, and UNGARRISON `target_id` beyond the relic match, dropping the unsigned sentinel. Starting objects' instance ids. This is the engineering scope.

**Bucket C — present in `window.MATCH`, flattened by the pages.** Milestone-only story. Mixed order heat. Buildings that only accumulate. Flows copy that says "hits" while the note says "not confirmed kills." Start objects drawn per name, so four Town Center quads.

## Proposed Design

### 1. Schema version, then measurement, then fields

Files with no `v` are schema 1. That is every committed showcase file, including the specimen. `extract()` starts writing `v` explicitly. Pages feature-detect fields. The version is what they refuse to over-read.

```javascript
// assets/load.js, after normalize()
const PAGE_SCHEMA = 2;
function schemaOf(m) {
  const v = m.v;
  if (v == null) return 1;
  if (typeof v !== 'number' || v < 1) return 1;
  return v;
}
```

When `schemaOf(M) > PAGE_SCHEMA`, `load.js` sets `M.schemaUnknown = true` and the existing status line (`K.status` / the boot line that already prints action counts) gains `schema vN; this page reads v2`. That banner names no winner and no duration. `K.bootLines` appends `schema v2` only when `M.v >= 2`, and that line is the same kind of fact: schema, not a result. Known keys still render. Unknown keys are ignored. The page does not eval them and does not invent defaults that would change a v1 chart.

A missing `v` is schema 1 for the banner math. It is not a terminal "render v1 layers only" branch. Every new layer is feature-detected by the presence of its key, on a file whose `v` is missing and on a file whose `v` is 2. The class-1 isolate stroke reads `M.terrain` and runs in both cases. PR2a owns `schemaOf`, `PAGE_SCHEMA`, the banner, `K.bootLines`, and the tribute `to` remap.

`v: 2` means the writer *may* emit the keys in the data-model section. Every one of them is optional. A v2 file without `gaia` is a legal 1v1 that had no whitelisted gaia objects, and the layer hides for the same reason a v1 file hides it: the array is missing or empty.

`tools/measure.py` is new, imported by nothing in the Pyodide tuple (`tools/build.py` line 53 stays as it is). It reads `library.load` output and does not import `extract` or `mgz` unless `--replay` is set. The import sits inside that branch:

```python
if args.replay:
    try:
        import extract
    except ImportError:
        print("SKIP  parser missing")
        raise SystemExit(1)
```

`--check` without `--replay` never imports `mgz`. A missing vendored parser is SKIP, and the process exits non-zero only when `--replay` was requested and that import failed. CI does not pass `--replay`.

`python tools/measure.py` walks `data/showcase/`. `--check` exits non-zero when a scored line is FAIL. A check that needs a raw replay or a frame prints SKIP, which is not a failure. Specimen literals H1–H8 run only for slug `2026-11-30-2339-kaaro-vs-fugideros`. Every other showcase file gets structural checks that pass on the committed library today: exactly two players; no `v`, no `chat`, no `ids`, no `gaia`; every DELETE lacks `x` and `y`; every BUY and SELL row has keys exactly `{t, p, k, n}` and `n === 1`; each player has either zero objects named Town Center or exactly one single-linkage component of those objects at `hypot <= 1.5`. The distance-to-start rule is not a library check. H4b, H9, H10, the tribute `to` type, and the packed-tile comparison with the header print SKIP until `--replay` or, for H10, until the page strings exist.

The script prints, per file: byte size, `v`, event count, sum of `n`, count of MOVE/ORDER without `n`, whether `ids` / `gaia` / `tiles` exist, the structural line, and (on the specimen) one line per hypothesis (`PASS`, `FAIL`, `SKIP`). That stdout is the observability. There is no telemetry service.

### 2. Ids and payloads on the event

Inside the action loop, after the row is built and without changing `n` for existing kinds:

```python
IDS_CAP = 64

def num(val):
    # extract-side. Not a parser patch.
    if isinstance(val, bool) or val is None:
        return None
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        return round(val, 3)
    if isinstance(val, (bytes, bytearray)) and len(val) == 1:
        return int.from_bytes(val, 'little')
    return None

def attach(row, d, fields):
    ids = d.get('object_ids') or []
    if ids:
        if len(ids) > IDS_CAP:
            row['ids'] = [int(i) for i in ids[:IDS_CAP]]
            row['ids_cut'] = len(ids) - IDS_CAP
        else:
            row['ids'] = [int(i) for i in ids]
    for key, src in fields:
        val = num(d.get(src))
        if val is None:
            continue
        if key == 'target' and not (isinstance(val, int) and 0 <= val < 0xFFFFFFFF):
            continue
        row[key] = val
```

`num()` is what turns DE_TRIBUTE's one-byte `target_player_id` into an int. The four resource floats stay floats, rounded to 3 decimals. A v2 tribute row that has the floats and no integer `to` fails `--check` on `--replay`. This specimen has zero tribute rows, so that line is vacuously clean here and is still the check that catches a dropped `to` on a file that has one.

Field map, applied only for that action name:

| `k` | Row fields | Source keys |
|---|---|---|
| BUY, SELL | `res`, `amt` | `resource_id`, `amount` |
| STANCE | `stance` | `stance_id` |
| FORMATION | `form` | `formation_id` |
| SPECIAL | `order`, `slot`, `target` | `order_id`, `slot_id`, `target_id` |
| GAME | `cmd`, and the raw subfields that command actually parsed: `to` and `mode` for command 0, `speed` for command 1, `arg` for commands 13, 14, 17, and 18 | `command_id`, `target_player_id`, `diplomacy_mode`, `speed`, `number` |
| DE_TRIBUTE | `food`, `wood`, `gold`, `stone`, `to` | those floats, `target_player_id` via `num()` |
| DE_MULTI_GATHERPOINT | `target` under the same `0 <= id < 0xFFFFFFFF` rule | `target_id` (x, y already kept) |
| WALL | `x2`, `y2`, and `name` via `name_of(OBJ, building_id)` | `x_end`, `y_end`, `building_id` |
| ORDER, GATHER_POINT, GUARD, FOLLOW, REPAIR, UNGARRISON | `target` when it is an int and `0 <= id < 0xFFFFFFFF` | `target_id` |

The ceiling drops the unsigned sentinel 4294967295 that ORDER and UNGARRISON produce for a parser-side -1. GATHER_POINT's signed -1 is already outside `0 <= id`. Negative ids are dropped. REPAIR keeps `target` and still has no coordinates.

`n` is left exactly as it is today, including the DE_QUEUE overwrite. Pages that sum `n` do not change meaning. `amt` is never copied into `n`. Resource ids stay the parser's integers (the slow parser's enum is food 0, wood 1, stone 2, gold 3; the fast parser stores the raw short). The page prints the integer and, for 0–3 only, the word. Any other `res` prints as `#<id>`. `amt` prints as "parsed amount on the click". It is not a stockpile and not a running market total.

SPECIAL `order` and `slot` print as integers in a hover/detail row, under the heading `SPECIAL`. No string table. GAME prints `cmd` and whichever raw subfield is present, as numbers. Diplomacy mode is not turned into a word. DE_TRIBUTE prints the four numbers and the target player number as a command, not as resources received. `--replay` prints the Python type and the value of `to` on every DE_TRIBUTE row.

Size on this specimen, from the current `n` totals: 14983 ids, max selection 52, so the cap of 64 drops nothing here. At ~6 JSON characters per id (relic ids in this file are already around 9300), the id arrays are on the order of 90–120 KB on a 520 KB file. Payload keys are under 15 KB (134 market rows, 69 stances, 279 specials, 18 walls). Bound: ids are capped at 64 per event; we do not store a second copy of the command. `measure.py` prints the byte delta between the loaded file and a projection that adds `ids`. A file whose id JSON would exceed 512 KB (sum of stored ids × 8) is still written, and the script prints `size: over budget` so the next map does not land quietly. We do not drop ids to pass the budget. Per-tick state is the thing that is forbidden, not a large 1v1.

`role` is computed at the end of the pass, the same way delete class is, and stored on each row that has `ids`:

```python
ORDER_ROLE = ('vil', 'bld', 'mil', 'monk')

def command_role(ids, role):
    got = set()
    for i in ids:
        classes = [k for k in ORDER_ROLE if i in role[k]]
        if classes:
            got.update(classes)
        else:
            got.add('unk')
    if 'vil' in got and 'mil' in got:
        return 'mix'
    for k in ('vil', 'mil', 'monk', 'bld', 'unk'):
        if k in got and got <= {k, 'unk'}:
            return k
    return 'mix'
```

The loop records every class an id is in. A villager who also patrolled or set stance is in both `vil` and `mil`, and the command returns `mix`. Returning on the first class would hide that and would make the `mix` branch unreachable for a single id. `unk` companions do not downgrade a command that has a real class. `mix` belongs to neither pure series. The value is from the whole log.

The UI string, used by the heat key and the Flows note, is fixed: "role is from the whole log. A villager who never builds, walls, or repairs stays unk. `mil` means this id used patrol, attack-move, stance, formation, or attack-ground somewhere in the log. A right-click ORDER or MOVE does not make an id military."

Starting objects gain `id` (the header `instance_id`). Coordinates stay the parser's floats. Names stay `name_of` output.

### 3. Gaia

Gaia rows come from header players with `number <= 0`, excluding `object_id == 285` (those remain `relics[]` only).

`tools/specs.py` gains a committed `GAIA_CLASS` dict, `object_id → 'food' | 'hunt' | 'gold' | 'stone' | 'hostile'`. The dict is produced by exact whole-name match against the dataset `extract()` already loads. `aocref` is not installed in this environment, and this RFC does not invent an object id for a string the dataset does not contain. A listed name with no dataset id is printed by `--replay` and contributes no row. An exported gaia object whose name is not on the list is printed as unclassed and is not drawn. The match is the whole string. A substring such as "wolf" or "fish" or "berry" does not qualify a longer name.

Food (`food`): Forage Bush, Shore Fish, Fish (Perch), Fish (Dorado), Fish (Salmon), Fish (Tuna), Fish (Snapper), Box Turtles, Oysters.

Hunt (`hunt`): Sheep, Deer, Wild Boar, Javelina, Elephant, Rhinoceros, Goat, Turkey, Ostrich, Zebra, Ibex, Cow, Llama, Pig, Water Buffalo.

Mines: Gold Mine (`gold`), Stone Mine (`stone`).

Hostile (`hostile`): Wolf, Jaguar, Lion, Crocodile, Bear. A longer wolf title is included only when that exact dataset string is added to this list. This RFC does not add one.

Goose is not on the list. Trees, birds, flares, and names of the form `#<digits>` are not on the list. Any berry name other than Forage Bush is not on the list. The layer does not draw an "other" bucket. A decorative flood is how the file gets large. The committed dict is ids, so Pyodide does not re-derive it and a dataset rename is a diff.

```python
gaia.append(dict(
    id=o['instance_id'], c=GAIA_CLASS[oid],
    x=o['position']['x'], y=o['position']['y']))
```

Cap: if the whitelist match exceeds 4000 objects, `extract()` writes the first 4000, sets `gaia_cut` to the remainder, and `measure.py` fails `--check` on that re-parse. 4000 × ~40 bytes is the budget (160 KB). Trees are terrain, not rows in this array. The gaia loop reads header players with `number <= 0` only. Sheep, goats, geese, and llamas that already belong to a player (`number > 0`) stay on `starts()` as the existing 3px dots and are not copied into `gaia`.

The map layer `gaia` sits in the Static group and is omitted from the layer list when `M.gaia` is missing. The 2026-12-11 review measured 131 drawn objects on the specimen, which is at most 400, so the layer ships default **on**. It does not coalesce. A count above 400 would have left the default off. Marks are 1px geometry in existing tokens: food and hunt use the amber token, gold the yellow token, stone the dim token, hostile a small cross in `--text`. No new palette entries. An id that appears as `target` on an ORDER, GATHER_POINT, or DE_MULTI_GATHERPOINT at or before the scrub time gets the same filled treatment relics already use (`relicOwner`). The mark stays. Hover text: `hunt · ordered 12:04 · still drawn`. The file does not say the object was eaten, carried, or killed.

Depletion, regeneration, and carcasses are bucket A. The layer is static.

### 4. Terrain

Two changes, one of which needs no new field.

**Isolated class-1 tiles, from the class array already stored.** A class-1 tile with no orthogonal class-1 neighbor draws as a short stroke. Every other class-1 tile fills as it does now (a woodline). The layer key uses that sentence. It does not say "a single tree": `terr_class()` returns 1 for bush, palm, jungle, and bamboo as well as forest. On this specimen the stroke changes 5 tiles out of 1544, across 37 components. The showcase maximum is 87 such tiles, on `2026-11-30-0017-vithera-vs-wrsebastian.js`. Diagonal-only neighbors count as isolated. This does not recover a tile the class function mapped to 4. The stroke runs whenever `M.terrain` is present, including every current showcase file.

**Packed ids, for the 3546 class-4 tiles and for hover.** `tiles` is base64 of `dim*dim` little-endian uint16, value `(elevation << 12) | terrain_id`, written only when every terrain id is `< 4096`, every elevation is `< 16`, and `dim <= 256`. Otherwise the key is omitted and the class arrays remain the only source. This specimen qualifies: elevation max is 3, dim is 120. Raw size 28800 bytes, base64 38400 characters, the same order as one vision grid, and smaller than the two JSON arrays (57602 characters) it will eventually replace.

`palette` is the distinct ids actually present: `[{id, name}]`, names from the dataset `extract()` already loaded. On a 120 map that is tens of entries, not 14400.

v2 keeps `terrain` and `elev`. `share-card.js` `renderMapImage` and the map's `terrainLayer()` keep reading them. Hover on the map, when `palette` exists, appends the dataset name to the existing hover string (`Dirt`, `Forest`, …). Color stays the current `tileColor(class, elev)` so this RFC does not invent a terrain art pass. A later change can shade two class-4 names apart; it needs a Register A pass and is not in the PR sequence below.

Dropping `terrain` and `elev` is a later, separate change, after `renderMapImage` decodes `tiles`. Not in this RFC's PRs.

Dim 220, the next step up seen in spirit if not in this library (showcase dims here are 120–132): 220² × 2 bytes → ~129 KB base64. Dim 256 is the cap (~175 KB). Above that, no `tiles` key.

### 5. Command chains and split heat

A chain is the list of events that contain a given id, restricted to the kinds `extract()` already treats as movement for vision: `MOVE`, `ORDER`, `PATROL`, `DE_ATTACK_MOVE`, `ATTACK_GROUND`, `BUILD`, `WALL`, `REPAIR`. A vertex requires an `x`. Sorted by `t`. The polyline connects those command points. REPAIR stays on that id list because a repair command marks the id as a villager, and the row can carry `target`. The fast parser gives REPAIR no x and no y, on this specimen (0 rows) and in `parse_action_71094`. A repair command adds no vertex. The polyline does not pass through the repaired building.

The map does not draw every chain. Layer `paths` defaults off. Clicking an order dot whose event has `ids` selects the first id and turns the layer on for that id only. A dot with several ids lists them in the existing hover panel; choosing one replaces the selection. The status line is `id <n> · <count> commands · last <time> · commands, not a position`. The last vertex is a yellow cursor mark because it is the selected command, the same token the camera already uses. It is not labeled as the unit's location. Vertices are not interpolated. Time between two commands is a gap in the log, including the 1847 commands that named nobody.

Order heat (`orderHeat`) today adds `min(n || 1, 12)` into one grid per player and paints it with `PCOL[p]`. With `role` present it writes three grids: `vil`, `mil`, and everything else (`unk`, `mix`, missing ids on a row that otherwise has `role`). The weight cap stays `min(n || 1, 12)`. Flows keeps `min(n || 1, 40)`.

The three paints are distinct. Military keeps `PCOL[p]` (orange recorder, cyan opponent). Workers use the existing amber token. Unclassified uses the dim token. Unclassified is drawn under the other two, so the id-less majority of MOVE and ORDER stays visible and does not cover a classified cell. The layer key is `Order heat · workers / mil / unclassified`, and the key says what `mil` means: patrol, attack-move, stance, formation, or attack-ground somewhere in the log. Missing `role` on every event (v1 files, and any file from before PR5) keeps today's single grid in `PCOL[p]`.

Military heat is `role === 'mil'` only. Monk chains are drawable when that id is selected; they do not enter the military grid. `mix` stays unclassified. The solid series can be thin. On this specimen only 113 commands are the classifying kinds.

### 6. Flows stays the instrument

The zone chart keeps every current series. On top of it, when any event has `role`:

- The solid series is the subset of the current zone test whose `role === 'mil'`. Same `ZONE` (28), same weight cap `min(n || 1, 40)`, same 30 s bins. `mil` means patrol, attack-move, stance, formation, or attack-ground somewhere in the log. The series is not labeled "the army". It can be thin; a nearly empty solid line does not fail a hypothesis.
- A dim series keeps the current definition unchanged (all `ORDER_KINDS` inside the zone), so a reading taken on a v1 file still has a line on a v2 file. The dim line is the full zone count, including workers, unclassified ids, and the commands that never received an id.
- Worker-in-zone is a third stroke, amber, default drawn, labeled `workers, role from the whole log`.

The `ⓘ` note uses the fixed role sentence from §2. Candidate moments (`moments()`) keep using the current mixed score (`ord` + `2 * prs`). Changing which peaks are "fights" is a product change that waits until the printed role histogram has been looked at. The peaks are already labeled as pressure. Printing that histogram does not assert it is non-empty, and it does not check off WISHLIST item 1.

The housing moment label and the map hover share one string: `contested · enemy order at <time> (d < 1.6) · not a confirmed loss`. The comparison is the code's `d < bd` with `bd = 1.6`. The 90 s merge and the "houses only if 3+" filter stay. The word `hits` leaves the label. The words destroyed, razed, and not razed do not appear.

No chart is removed. Distributions, APM, explored %, and the building scatter stay as they are.

### 7. Overview composition

Between the age strips and the milestone list, a table built the way `cmp()` already builds the economy table (DOM nodes, `textContent`, player names via `K.pname`). Columns are the two players. Rows:

| Row | Source | Copy |
|---|---|---|
| Army queued | existing `tally2` of `DE_QUEUE` `c === 'mil'`, full list, not top 6 | `queued, not alive` |
| Villagers by age | existing `vilByAge` | `D F C I`, queued |
| Market clicks | count of BUY and of SELL | `clicks` |
| Market goods | only if any of those rows has `res` | `parsed resource id per click, not the stockpile` |
| Deletes | count of `DELETE` by `c` | `villagers (at least) · other` |
| Relic orders | `relics[].orders.length` and the count of relics with at least one | `ordered or rally-pointed, not picked up` |

Each milestone row is unchanged and still links to `map.html#t=<sec>`. The composition table does not link a whole-game total to a fake fight time. Relic rows that have an order link to the first order's time, the same way `relicUI` already seeks. Resign stays behind `HKSpoil.slot`. None of these rows go into `document.title`, the share text, or `buildCardData`. `buildCardData` keeps villagers queued, army queued, buildings placed, APM, and ages.

The table does not say a fight happened, a boom happened, or a vil fight happened. 90 `vil` deletes and 288 scouts queued are counts of commands.

### 8. Map honesty for buildings

`buildings()` currently fills every `BUILD` up to the scrub time and leaves it there. That drawing stays for anything that was only ordered: the copy on hover is `placed <name> · ordered <time>`, which matches the chart language "placed, not standing".

Contested: reuse the Flows test exactly. Enemy `ORDER`, `d < 1.6`, building name in `{House, Town Center, Castle}`, building `t` earlier than the order. The first such order strokes that building in the yellow token from then on. Hover, and the Flows moment label, are the one string `contested · enemy order at <time> (d < 1.6) · not a confirmed loss`. The words destroyed, razed, and not razed do not appear. "Not a confirmed loss" is the limit of the proxy. The replay does not say the building fell, and the copy does not say the building stood.

Deleted: if a starting object with an exported `id` is named by a later `DELETE`, that start mark (not a placed `BUILD`) draws with a strike from the delete time. Hover: `deleted <time> · a DELETE command named this id`. Placed buildings do not get this treatment. Their created id is not on the `BUILD` row (H7). A placed `BUILD` is never removed from the map. A `DELETE` classed `bld` increments the overview "other deletes" / a "building ids deleted" count when `role === 'bld'`, and is not a square removed from the map. On this specimen that count is zero.

Start drawing collapses each Town Center by single-linkage, not by distance to `player.start`. Take the objects whose `name === 'Town Center'`. Put an edge between two of them when `hypot(dx, dy) <= 1.5`. Each connected component draws one quad of `bsize('Town Center')` (4) at the centroid of its parts. The quad is not centered on `player.start`. It is not snapped to the nearest part: on every measured file that nearest part is a corner, 0.177 from the centroid, and a size-4 quad on a corner hangs off the footprint. A second component, if a file ever has two Town Centers far apart at start, draws a second quad. That is how a real second starting TC shows up.

Zero Town Center objects means zero quads. The nomad files `2026-11-29-1814-wrsebastian-vs-vitliereyy.js` and `2026-11-29-2213-cc-vs-ostemo.js` are that case. The page does not invent a Town Center at `player.start`.

Same-point siblings: an object whose name matches `#` plus digits, and whose x,y equals a Town Center part exactly, is not given its own mark. That drops `#890` (distance 0 to a corner on the files measured) and same-point ids such as `#1909` and `#649`. It does not hardcode those ids. `#1649` is 0.354 from the nearest Town Center part and remains the existing 3px start dot. Named units, flares, sheep, villagers, and flags stay on the dot path even when they share a point with a part. On Tidepool a Villager and a Flare sit at distance 0 from a part, and a Sheep sits at 1.414; none of those are `#<digits>` and none are absorbed into the quad.

The library check, separate from H1, is: each player has either 0 Town Center objects or exactly one single-linkage component at `hypot <= 1.5`. That holds on all 17 showcase files. Every such component has size 4 and diameter 2.828. H1 remains the specimen distances to start (max 1.414) and the first extra TC at t=911460, (43, 44).

### 9. What the page does when the field is missing

```mermaid
flowchart TD
  load["load.js normalize, remap p and tribute to"] --> banner{"schemaOf > 2?"}
  banner -->|yes| note["Status: schema vN, page reads v2. No winner, no duration"]
  banner -->|no| fields
  note --> fields["Feature-detect by key, including when v is missing"]
  fields --> iso["Class-1 isolates from M.terrain on v1 and v2"]
  fields --> g{"M.gaia length?"}
  g -->|no| hideg["No gaia layer"]
  g -->|yes| drawg["Static gaia, default on. Specimen count 131"]
  fields --> ids{"any event.ids?"}
  ids -->|no| oneheat["Single order heat, as today"]
  ids -->|yes| role{"any event.role?"}
  role -->|no| oneheat
  role -->|yes| split["Three heat grids + selectable chain"]
  fields --> tiles{"M.tiles and M.palette?"}
  tiles -->|no| cls["Class colors only"]
  tiles -->|yes| hover["Class colors + dataset name on hover"]
```

There is no terminal node for "v missing or 1". Forest-isolate drawing uses `M.terrain` and runs on v1 files. It is the visual change that does not wait for a re-parse, and it runs on every showcase map, not only the specimen's 5 isolates.

## API / Interface Changes

No network API. The match object is the interface.

`extract()` return gains:

```python
dict(
    v=2,                       # was absent
    # ...existing keys, including terrain, elev, chat, unresolved...
    gaia=[...],                # omitted when empty
    gaia_cut=0,                # omitted when zero
    tiles="<base64>",          # omitted when dim or ids fail the cap
    palette=[{"id": 3, "name": "Dirt"}],
    players=[{"objects": [{"id": 100, "name": "Town Center", "x": 95.0, "y": 69.0}]}],
    events=[{
        "t": 1522395, "p": 1, "k": "SELL", "n": 1,
        "ids": [4201], "res": 3, "amt": 100, "role": "bld"
    }],
)
```

`library.meta` / `data/index.js` do not gain these fields. The library row stays a summary. `library.write` keeps popping `chat` and only `chat`.

`load.js` `normalize()` remaps `p` on events, ages, resign, chat, and relic orders. It must also remap `to` with that same function, on DE_TRIBUTE rows and on a GAME row that stored `to`. Several showcase files have `recorder` 2, so original player 2 becomes page player 1; a stored `to` left unmapped would name the wrong person. The specimen hides this because its recorder is already 1. Gaia has no player and is not remapped. A tribute target that is neither of the two players becomes `0` and the row still renders. `ids` are not player numbers and are not remapped. `clean()` rewrites `<>&"'` in strings; standard base64 for `tiles` contains none of those characters, so the blob survives. Unknown event keys already pass through `normalize()`.

`K.bootLines` appends `schema v2` only when `M.v >= 2`. The line contains no winner and no duration. Duration stays behind `HKSpoil.lengthHidden()` in `metaText`. PR2a is the change that edits `assets/load.js`. It lands with PR2 or immediately after it, and it lands before any page reads a tribute row.

Share card: no new rows. `renderMapImage` keeps using `terrain` and `elev`.

Out of scope for callers: `tools/probe.py` stays a parser dump. `measure.py` is the new caller.

## Data Model Changes

### Versioning and migration

| Writer output | Reader |
|---|---|
| No `v` (showcase today, old IndexedDB uploads) | Schema 1. Ignore nothing, because the new keys are absent. |
| `v: 1` | Same. Written only if a future tool needs to be explicit. This RFC's writer jumps to `v: 2` once ids are emitted, and writes `v: 1` only in the measurement PR, before any new key exists. |
| `v: 2` | New keys optional. Pages that predate the PR ignore unknown keys, which is how a new file meets an old cached `match.html`. |
| `v > 2` | Banner. Render the v2 subset. |

Showcase files are not rewritten by these PRs. A local re-parse (`analyze.py` on that replay, or delete `data/local/<slug>.js` and scan again) produces a v2 file beside the committed v1 copy. `library.entries` prefers showcase over local when the slug collides (`FOLDERS` order: showcase, then matches, then local, first slug wins). So a re-parse of a *showcase* slug does not replace the committed file on the page until `publish.py` copies it. That is the rollback: do not publish. Local-only slugs update in place, which is what `analyze.py` already does.

Uploads stay at their stored JSON until the user opens the replay again. Old uploads are v1 and keep working.

There is no in-place migration script. The parser is the migration.

### Size budget, this specimen as the unit

| Piece | Now | v2 addition | Ceiling |
|---|---|---|---|
| File | 520226 bytes | — | — |
| Events JSON | 308746 chars | ids ~90–120 KB | sum of stored ids × 8 ≤ 512 KB, else `measure.py` warns; cap 64 ids/event |
| Terrain + elev | 57602 chars | kept | — |
| `tiles` | — | 38400 chars | dim ≤ 256 and ids fit in 12 bits; else omit |
| Vision | 76800 chars | unchanged | — |
| Gaia | absent | typical hunt+mines, unknown until re-parse | 4000 objects, then `gaia_cut` and `--check` fails |
| Payloads | 0 | < 15 KB on this action mix | one small object per market/stance/special row |

A second vision-sized blob plus the id arrays is the expected growth: this file moves from ~508 KB toward ~700 KB. That is one match file, loaded as a script tag the way `load.js` already loads it. It is not a per-tick log. At 63 minutes and 5390 commands, a 1 Hz snapshot of even one unit would already be the wrong shape; we do not store one.

### Role and delete, unchanged definitions

Delete class keeps the current priority (`vil`, then `bld`, then `mil`, else `unk`) and the current field `c`. `command_role` does not use that priority: it records every class, so one id in both `vil` and `mil` makes the event `mix`. `role` on a DELETE row matches `c`, except that an id in `monk` and not in `vil`/`bld`/`mil` has `role: 'monk'` and `c: 'unk'`. The overview still calls `c === 'vil'` the villager lower bound, so the two fields cannot drift the number users already see (90 and 24 and 4 on this file).

## Alternatives Considered

### A1. Embed or shell out to a DE client or a headless sim

Rejected. The client is the authority for bucket A, and it is the wrong place to get it from for Hawkeye.

- Honesty: a sim that drifts from the installed patch produces numbers the replay did not record, and the pages would have to label them as simulated. The product rule is stronger than that: do not state resources, kills, or positions at all.
- Determinism: `world(t)` depends on the ruleset of a specific build. Save 68.9 is already a patch problem for the *parser*. A second binary pins another version and goes stale on the next one.
- Pyodide: `extract.py` runs in the browser upload path. A client does not.
- Licensing and ops: shipping or driving the DE client is not a local static page plus `npx aoe2-hawkeye`.
- The TC-queue explanation of feudal lateness is the tempting case. H2 says the log is consistent with a queue and does not prove one. Displaying the prediction would be A1 with the engine left implicit.

The engine question is closed.

### A2. Keep the schema and rewrite Overview copy

Rejected. The military table already lists the top of the queue. Copy around it can point at that table, and the composition PR does surface it, but copy cannot recover gaia positions, terrain ids, or the 14983 object ids. Those are not in the JSON. The 1847 id-less commands are not recoverable from `n`'s absence either: absence is the data. A story rewrite on v1 files is PR7, and it is not the whole RFC.

### A3. Staged schema, this proposal

Accepted. Version, measure, retain, draw gaia, pack tiles, thread ids, split heat, show composition, fix the building copy. Each step feature-detects. Showcase stays valid.

### A4. A sidecar for ids (`<slug>.ids.js`), match file frozen

Rejected as the storage plan. Extra keys on an event are ignored by today's pages, which is the compatibility A4 is trying to buy. A sidecar has to stay aligned with event index across `library.write`, `publish.py`, IndexedDB (`web.py` stores one JSON), and the chat sidecar that already exists for a different reason (chat is personal data published only on request; ids are not). Two files that can drift is a worse failure than a larger match file inside the budget above.

A sidecar remains the right pattern for chat, and this RFC does not move chat.

## Security & Privacy Considerations

Published matches already contain each player's in-game name and profile id, and the lobby game name when the replay has one. That was the owner's decision on 2026-12-01. `publish.py` prints the names before anyone commits. This RFC adds no names, no profile ids, and no chat.

New fields are commands and header objects: gaia positions, terrain ids, object ids, market click payloads, stance integers, uninterpreted SPECIAL integers. They are facts about the replay the site already publishes, not a new category of personal data. Chat stays out of the match file. `library.write` continues to pop it. `publish.py --chat` remains the only way a sidecar is copied into `data/showcase/` or `data/matches/`. Age lines stay in `ages[]`, as they are now, because they are the game's "advanced to" notice and the pages already show them.

Player names stay untrusted. New Overview cells go through `textContent` or `K.pname`, same as the existing `cmp()` table. The Flows moment list is built with `innerHTML` today and interpolates `PN[p].name`, which `load.js` `clean()` has already stripped of `<>&"'``. New labels in that list must use the same cleaned names and must not interpolate `message` text. There is no new HTML sink for chat.

Object ids are not secrets. They are not account ids. A gaia id and a villager id share the header's instance space; publishing them does not join to a profile beyond the profile id already on the player.

`M.schemaUnknown` is a local banner. Nothing is sent anywhere. There is no account, no auth change, and no new outbound request. Uploads remain in IndexedDB on the machine that opened the file.

Result-like UI: resign, winner, and (in Strict) duration stay behind the spoiler wall. Composition counts are not results. They must not be added to `document.title` (`common.js` `chrome()` sets `<name> vs <name> · <page> — Hawkeye`), to Open Graph tags (`tools/seo.py` owns those), or to `buildCardData` / `buildShareText`. A share card of a v2 file shows the same facts a v1 card shows.

Threat notes worth a line each:

- A hostile replay can ship a huge `object_ids` list. `IDS_CAP` 64 and the gaia cap bound the write. The parser itself still has to accept the file; that is the existing `mgz.fast` risk, unchanged.
- A hostile match JSON loaded as a script tag is the existing trust model for `data/`. New keys must be data. `load.js` does not interpret strings as HTML beyond the cleaner it already runs.
- SPECIAL bytes are not decoded, so a wrong opcode table cannot become a confident "dequeue" in a published page.

## Observability

This is a static site plus a local parser. Observability is `tools/measure.py` and the schema banner.

`measure.py` stdout, one block per file. The specimen block includes H1–H8. Every other file prints the structural line and does not score those literals:

```text
2026-11-30-2339-kaaro-vs-fugideros  v=absent  bytes=520226  events=5390  sum_n=14983  move_order_without_n=1847
  struct  players=2  no-v no-chat no-ids no-gaia  delete-no-xy  market-n=1  tc-components  PASS
  H1 tc-cluster     PASS
  H2 feudal-delta   PASS
  H3 ids-absent     PASS
  H4 market-shape   PASS
  H5 gaia-absent    PASS
  H6 delete-class   PASS
  H7 build-delete   PASS
  H8 forest-class   PASS
  H4b market-amt    SKIP  needs --replay
  H9 tiles          SKIP  needs --replay
  H10 chain-copy    SKIP  page strings not shipped

2026-11-29-2213-cc-vs-ostemo  struct  players=2  no-v no-chat no-ids no-gaia  delete-no-xy  market-n=1  tc-components=0  PASS
  H1-H8             SKIP  specimen literals
  H9 tiles          SKIP  needs --replay
```

`tc-components` is the single-linkage rule in §8. It is not "every Town Center part lies within 2 of `player.start`", which fails the seven files listed in the background. The nomad file above has class-2 tiles; H8's "nothing else besides 0, 1, and 4" is not applied to it.

`--check` fails the process if any non-SKIP line is FAIL. CI can run that on the committed showcase without the vendored parser and without a display, because `--check` does not import `mgz`. `--replay` adds the re-parse lines: gaia count and unclassed names, allow-list strings with no dataset id, byte delta, max id, the Python type and value of tribute `to`, FAIL if a tribute row has floats and no integer `to`, the packed uint16 compared with the header tile, and the BUILD/DELETE id overlap under H7 (a shared id must be a villager; an empty intersection is not required). Those lines are how a developer accepts PR2 and PR3. They are not a dashboard.

The page banner for `v > PAGE_SCHEMA` is the runtime signal that a file and a page have diverged. `K.bootLines` already announces parser and save version; schema joins that list.

No metrics endpoint, no log shipping, no error telemetry. Parser failures keep the current `web.py` message: the replay is unreadable, or it is not 1v1.

## Rollout Plan

There is no feature flag service. The flag is the field's presence, plus `v`.

1. Land measurement and `v: 1` on newly parsed files. Showcase unchanged. Pages unchanged. `--check` is green on current showcase because the structural checks pass on every committed file and H1–H8 pass on the specimen slug. H1–H8 are not required of the other files.
2. Land retention (`v: 2` keys). Pages still ignore them. A developer re-parses one local replay and reads `measure.py --replay`. Showcase is not published.
3. Land layers that hide themselves. Open a v1 showcase: no gaia row, one heat grid, composition table made only of v1 counts (queues, deletes, relic orders). Open a v2 local file: gaia on, chains available, heat split.
4. Re-parse is explicit. Delete the local cache file or run `analyze.py`. `publish.py` is how a v2 file becomes the committed copy, and it stays a manual step with the existing name warning. This RFC does not schedule that publish.
5. Rollback of a page PR is reverting the page. v2 files still render on the reverted page, minus the new layer. Rollback of a writer PR is reverting `extract()`; local v2 files keep their extra keys and old pages ignore them. Rollback does not require restoring showcase, because showcase was not rewritten.
6. IndexedDB uploads update only when that replay is opened again through the app. Stale uploads remain v1.
7. `PAGE_SCHEMA`, `schemaOf`, the banner, and the `to` remap land in PR2a, the PR that teaches `load.js` the version and the tribute target. The writer may land first in PR2 (extra keys are safe). The reader must not require keys the writer has not started emitting. No page reads `to` before PR2a.

Class-1 isolate drawing changes v1 maps. On this specimen it is 5 tiles. The showcase maximum is 87, on `2026-11-30-0017-vithera-vs-wrsebastian.js`. It ships with the terrain PR, feature-detected from `M.terrain` even when `v` is missing, and reverting that one PR restores the fill.

## Key Decisions

1. **Schema lives on the match file, and missing `v` means 1.** Old showcase and old uploads keep working without a migration job. The page refuses to *interpret* a newer `v` as if it were 2; it still draws the keys it knows.
2. **Ids and payloads are inline on the event, not in a sidecar.** Today's pages ignore unknown keys. A second file can drift from the event list, and chat's sidecar exists because chat is opt-in personal data, which ids are not.
3. **`n` does not change meaning.** DE_QUEUE `n` stays the queue amount. Market amount is `amt`. BUY/SELL `n` stays 1, the selected market, and is not shown as the commodity.
4. **SPECIAL, GAME, and DE_TRANSFORM are stored and not decoded.** GAME keeps `command_id` and the raw subfields the parser already returned (target player, diplomacy mode, speed, number). The page prints those numbers. No word table turns a mode into "ally" or a speed into a label. Dequeue remains an unknown opcode. WISHLIST item 6 waits. WISHLIST item 1 stays open: this RFC does not track created units from queue and build rows, and no PR checks that item off.
5. **Gaia is the whole-name allow-list in §3, static, cap 4000.** Fish, oysters, box turtles, and Forage Bush are included. The layer defaults on only after the specimen re-parse prints at most 400 marks; above that, open question 1 blocks the default and the layer stays off. The owner confirmed this deferral on 2026-12-10. Depletion is bucket A. Relics stay in `relics[]`. Player-owned starting animals stay in `players[].objects` and are not copied. Trees, birds, flares, and `#<digits>` stay out.
6. **Terrain ids are a packed uint16 blob plus a tiny palette, and the class arrays stay.** 38400 characters on this map. Hover shows the dataset name. Colors do not change in this RFC. A class-1 tile with no orthogonal class-1 neighbor draws a stroke because that needs no new field. On this map it is 5 tiles. The library maximum is 87. The key does not call the stroke a tree.
7. **A command chain is one selected id, default off.** Drawing every id is unreadable and would be mistaken for paths. Unthreaded commands stay on the dim heat series so the 1847 id-less orders do not disappear.
8. **Role is the whole-log lower bound `extract()` already uses, stored as `role`.** `mil` means patrol, attack-move, stance, formation, or attack-ground somewhere in the log. `MOVE` and `ORDER` do not classify. `command_role` records every class an id is in, so `vil` together with `mil` is `mix`. `unk` and `mix` stay off the solid series. The dim series is the full zone count. The UI says the rule in one line.
9. **Flows keeps the mixed zone series and adds a solid series for `role === 'mil'`.** The solid series may be thin (113 classifying commands on this specimen). Candidate moments keep the mixed score. `ZONE` stays 28. The housing test stays `d < 1.6`. The map hover and the Flows label share the contested string.
10. **Overview composition is a count table, not a paragraph.** Milestones stay as map links. No sentence asserts a fight.
11. **Placed buildings are not marked deleted.** The `BUILD` row does not carry the created id, and `DELETE` has no tile. Contested means the existing order proxy, copied as `contested · enemy order at <time> (d < 1.6) · not a confirmed loss`. The words destroyed, razed, and not razed do not appear. Deleted-on-the-map applies only to a starting object whose exported id is named by `DELETE`.
12. **Each Town Center component draws as one building at its centroid.** Components are single-linkage of `name === 'Town Center'` with an edge at `hypot <= 1.5`. The quad is size 4. It is not centered on `player.start` and not snapped to the nearest corner. Same-point `#<digits>` siblings are omitted from the dot layer; `#1649`, at 0.354 from the nearest part, stays a dot. A player with no Town Center objects gets no quad. The first extra TC remains the first `BUILD`.
13. **No engine.** A1 is rejected. The feudal residual is a hypothesis, not a displayed correction.
14. **Share card facts do not grow.** `buildCardData` stays the assembler. New counts are not result-like and still do not belong on a card that travels without the page.
15. **`measure.py` is not part of the Pyodide bundle.** It may use the repo freely. `extract.py` may not grow dependencies.

## Hypotheses

H1–H8 literals are scored by `tools/measure.py` only for slug `2026-11-30-2339-kaaro-vs-fugideros`. Every other showcase file gets the structural checks in Observability. A check that needs `--replay` or a frame prints SKIP. Constants that are not in the file (25 s Loom, 25 s villager, 130 / 160 / 190 s ages) are arguments of the script, printed in the block so a wrong constant is visible. "Dataset" here means those arguments, not a key in `window.MATCH`.

### H1 — One starting Town Center

- **Id.** H1
- **Claim.** On the specimen, each player's objects named Town Center, #1649, and #890 all lie within 1.5 tiles of `player.start` (measured max 1.414). The earliest `BUILD` named Town Center is player 2 at t=911460, position (43, 44), which is outside that cluster.
- **Why it matters.** `starts()` draws four town centers on this file. These twelve objects are tight around the start, and the first extra TC is a later command. The drawing rule for the library is the single-linkage centroid in §8, which was measured separately because distance-to-start fails seven other showcase files. H1 does not certify that library rule.
- **How to test.** `measure.py` on the specimen JSON only. Distances with `math.hypot` against `start`, threshold 1.5. Scan `events` for `k === 'BUILD' && name === 'Town Center'` and require the earliest to be player 2, t=911460, position (43, 44).
- **Falsify.** Any of those twelve objects farther than 1.5 tiles from start, or an earliest Town Center `BUILD` that is not player 2 at t=911460, position (43, 44).
- **Will not claim.** That the client draws one sprite. That #1649 or #890 has a particular dataset name. That every showcase file has its Town Center parts within 1.5 of `player.start`.

### H2 — Feudal delta, and what the log does not explain

- **Id.** H2
- **Claim.** Click-to-arrival is 132.191 s for kaaro and 148.970 s for Fugideros. Fugideros's Loom at 512391 is 18.726 s before his Feudal click, leaving 6.274 s of a 25 s Loom. A Villager `DE_QUEUE` at 499577 is 12.814 s before that Loom. No Fugideros `RESEARCH` has `t` strictly between 531117 and 680087. Castle and Imperial deltas against 160 s and 190 s are −0.017, −0.234, −0.216, and −0.015 s. kaaro's Loom at 434980 is 26.403 s before his Feudal click.
- **Why it matters.** The arrival is a chat line and the click is a command. The difference is bucket A. A Loom-only sentence ("6 s of 19 s, residual unexplained") drops the villager command that is actually in the file.
- **How to test.** `measure.py` on the specimen, with the four duration arguments printed. List `RESEARCH` and `DE_QUEUE` in `(click, arrival)`.
- **Falsify.** Any timestamp above missing or off by more than 1 ms, or a Fugideros `RESEARCH` inside the open interval `(531117, 680087)`.
- **Will not claim.** That the three commands shared one TC queue. That a 25+25+130 model (predicted 679577, 510 ms from the chat line) is the cause. Any "true" feudal time on the page. That Castle being 0.234 s short of 160 s is lag, rounding, or a civ bonus.

### H3 — Ids are absent, and many commands never had one in the row

- **Id.** H3
- **Claim.** No event in the specimen has an `ids` key. 1408 MOVE rows and 439 ORDER rows have no `n`. Sum of `n` is 14983. Max `n` is 52.
- **Why it matters.** The size budget and the coverage ceiling for chains both come from these counts. A chain feature that implies every order is threaded would be false on this file.
- **How to test.** `measure.py` on the specimen.
- **Falsify.** An `ids` key present, sum of `n` other than 14983, MOVE-without-`n` other than 1408, ORDER-without-`n` other than 439, or max `n` > 64 (the cap would then drop ids on this game).
- **Will not claim.** That the 1847 id-less commands are a fast-parser bug. Fixing that would be a vendored-parser change, which this RFC does not include.

### H4 — Market rows do not carry the commodity

- **Id.** H4
- **Claim.** BUY+SELL counts are 14 and 40 for player 1, 57 and 23 for player 2. Every such row's keys are exactly `t`, `p`, `k`, `n`, and `n` is 1. There is no `amt`, `res`, or `amount`.
- **Why it matters.** Showing `n` as the amount would show 1. The amount is a different parsed field.
- **How to test.** `measure.py` on the specimen.
- **Falsify.** Any other key on those rows, any `n` other than 1, or a count other than 14/40/57/23.
- **Will not claim.** Which resource was clicked, or that the parsed `amount` (once retained) equals resources gained. H4b below gates the words we put next to `amt`.

### H4b — Parsed market amount, after a re-parse

- **Id.** H4b
- **Claim.** On a v2 re-parse of this replay, every BUY and SELL row has an integer `res` and an integer `amt`, `n` is still 1, and `amt` is constant across clicks or else varies. The script prints the multiset of `(res, amt)` and does not assert a value.
- **Why it matters.** The page may say "gold" for `res === 3` only after the field exists. It may say "100 per click" only if this hypothesis's printed multiset is a single amount. Until then the copy is "parsed amount on the click".
- **How to test.** `measure.py --replay` once PR2 has landed. `SKIP` on the committed specimen.
- **Falsify.** `amt` absent on a v2 row, or `n` changed away from 1.
- **Will not claim.** A market price, a fee, or a stockpile, even if every `amt` is 100.

### H5 — Gaia is not in the specimen file

- **Id.** H5
- **Claim.** The specimen has no `gaia` key. Neither player's objects include a name containing mine, bush, deer, boar, sheep, wolf, goat, or berry. Relics are 12, with orders on exactly 3 (instance ids 9326 gather-point at 3508514, 9327 order at 3629203, 9330 gather-point at 2513250, all player 1).
- **Why it matters.** The layer must hide on this committed file, and a re-parse is the only way to learn whether the header actually holds the whitelist.
- **How to test.** `measure.py` on the JSON for the absence. `--replay` prints gaia counts by class and unclassed names.
- **Falsify.** A `gaia` key on the specimen, or a player object whose name matches that list. On re-parse: header `number <= 0` contains nothing but relics, which would mean the "gaia is in the header" premise is false for this map and the layer PR stops.
- **Will not claim.** A count of sheep or boar before `--replay` prints one. That an ordered gaia id was eaten.

### H6 — Delete class on this file is only vil and unk

- **Id.** H6
- **Claim.** Player 1 deletes are `vil` 90 and `unk` 24. Player 2 deletes are `unk` 4. No delete has `c` of `bld` or `mil`.
- **Why it matters.** Military heat must not treat `unk` as army. This file cannot demonstrate a deleted building on the map, because no delete was classed `bld`.
- **How to test.** `measure.py` on the specimen. After PR2, `--replay` repeats the count; a change means the role rules drifted, which fails `--check`.
- **Falsify.** Any other delete-class histogram.
- **Will not claim.** That 90 villagers died, or that the 24 `unk` ids are not villagers. The code's own comment is the limit: `vil` requires a build, wall, repair, or a starting villager object id.

### H7 — Placed buildings cannot be joined to deletes

- **Id.** H7
- **Claim.** Every `DELETE` row on the specimen lacks `x` and `y`. `BUILD` rows carry `name` and `n` (villagers on the command) and no created-building id.
- **Why it matters.** The honesty rule for "deleted" on the map is easy to violate with a positional guess.
- **How to test.** On the specimen, `measure.py` asserts every DELETE has no `x` and no `y` (keys are exactly `t`, `p`, `k`, `n`, `c`). On `--replay` after PR2, if a `BUILD` `ids` entry is also a later `DELETE` id, that id must be in the villager set: a starting villager, or an id that appears on `BUILD`, `WALL`, or `REPAIR`. FAIL only when the shared id is not a villager. Do not assert the intersection is empty. A placed `BUILD` is never removed from the map. The structural DELETE-has-no-coordinates check runs on every showcase file; the villager-overlap check is `--replay` and SKIPs on the committed JSON.
- **Falsify.** A DELETE with coordinates, or a shared id that is not a villager.
- **Will not claim.** That no building fell. The proxy is `d < 1.6`, copied as `not a confirmed loss`.

### H8 — Forest isolates are rare here; class 4 is the collapse

- **Id.** H8
- **Claim.** `terrain` counts are 9310 zeros, 1544 ones, 3546 fours, and nothing else. Orthogonal components of class 1: 37, of which 5 have size 1. Median component size 17, max 1020. Elevation is in 0..3.
- **Why it matters.** Changing isolate drawing fixes 5 tiles on this map. Storing terrain ids is justified by the 3546 unnamed class-4 tiles, not by the woodline.
- **How to test.** `measure.py` flood-fills class 1 with 4-connectivity, on the specimen slug only. Other showcase files do not run the "nothing else" literal. `2026-11-29-2213-cc-vs-ostemo.js` has thousands of class-2 tiles, and several files contain class 3.
- **Falsify.** On the specimen, any count above off by one, or a class 2 or 3 tile present.
- **Will not claim.** What the 3546 tiles are named. That a size-1 component is one tree. `terr_class()` returns 1 for bush, palm, jungle, and bamboo. The library stroke is sized by the showcase maximum of 87 isolates, which is R9, not this hypothesis.

### H9 — Packed tiles round-trip

- **Id.** H9
- **Claim.** After the terrain PR, a re-parse of this replay writes `tiles` of length 38400 characters for this dim-120 map. Each little-endian uint16 equals the header tile `(elevation << 12) | terrain_id`. Each `palette` name equals `name_of` for that id. A second line checks that the low 12 bits `terr_class` back to `terrain[i]` and the high 4 bits equal `elev[i]`.
- **Why it matters.** Class and elevation alone accept any terrain id in the same class, including a pack that writes the wrong id for every class-4 tile. Hover would then show the wrong dataset name, which is the reason to store `tiles` while colors stay on `tileColor(class, elev)`. The raw id is `h['map']['tiles']` inside `extract()`, the same `t[0]` passed to `terr_class` today. The committed JSON no longer has it, so the comparison is `--replay` against the header.
- **How to test.** `measure.py --replay`. SKIP on the committed file, and SKIP whenever `tiles` is absent. Length 38400 stays (`ceil(14400 * 2 * 4 / 3)`).
- **Falsify.** Length other than 38400, any packed word unequal to the header tile, any palette name unequal to `name_of` for that id, or the class/elevation second line disagreeing with `terrain` and `elev`.
- **Will not claim.** That two ids in the same class should look different in this RFC. Hover shows the name; fill color stays on the class.

### H10 — Chain copy does not call a vertex a position

- **Id.** H10
- **Claim.** The shipped chain hover and the status line include the words "commands, not a position". No vertex is labeled as the unit's location.
- **Why it matters.** Vision already assumes a straight walk. The new layer must not upgrade a command point into a position. The copy is the check an engineer can run. A paused frame cannot fail this hypothesis: a status line with that phrase is true whether or not a sprite sits on the segment.
- **How to test.** Once PR6 has landed, `measure.py` reads the status-line and hover literals in `map.html`. FAIL if either omits "commands, not a position", or if a vertex label calls the point the unit's location. Before those strings exist, print SKIP. The paused frame is a note in the PR6 description, not a PASS/FAIL input, and it is not run in CI.
- **Falsify.** The shipped hover or status line omits "commands, not a position", or a vertex is labeled as the unit's location.
- **Will not claim.** Line of sight, collision, or facing. That a sprite lies off the segment. A frame where the sprite lies on the segment does not fail H10 and does not promote the layer to a tracker.

## Risks

| Id | Severity | Risk | Mitigation |
|---|---|---|---|
| R1 | High | SPECIAL `order` gets a string table, and order 4 becomes "dequeue" in the UI | Store integers only. No map in `specs.py`. `measure.py` does not name opcodes. Review checklist on the Flows and map PRs. |
| R2 | High | A chain or the last vertex is read as the unit's position | Layer default off, one id, status line required by H10's copy test. No interpolation. Vision's straight walk is unchanged and still labeled a model. A paused frame is a PR note, not the gate. |
| R3 | High | A placed building is removed, or the copy says it fell or that it stood | Join is not implemented. A placed BUILD is never removed. Contested uses `d < 1.6` and the string `contested · enemy order at <time> (d < 1.6) · not a confirmed loss`. The words destroyed, razed, and not razed do not appear. H7 is the regression check. |
| R4 | Medium | Id arrays push a match file past what a script tag comfortably parses | Cap 64. Budget warning at 512 KB of id JSON. This specimen is ~100 KB. No per-tick data. |
| R5 | Medium | `role` lookahead paints early commands as `mil`, or a right-click is called the army | `mil` is only patrol, attack-move, stance, formation, or attack-ground. `MOVE` and `ORDER` do not classify. `command_role` keeps every class, so a dual-class id is `mix`. `unk` and `mix` stay off the solid series. The dim series is the full zone count. The histogram is printed and not asserted non-empty. WISHLIST item 1 stays open. |
| R6 | Medium | Market `amt` is read as a stockpile or a price | Separate field from `n`. Copy is "parsed amount on the click" until H4b's multiset is a single number, and even then it is per click. |
| R7 | Medium | Gaia whitelist misses a hunt on a showcase map, or includes trees | Allow-list of whole names, committed ids, `--replay` prints unclassed. Trees are not in the class enum. Cap 4000 fails `--check`. |
| R8 | Low | v2 file opened by a page that string-matches event keys and breaks | New keys are additive. `n` is stable. Rollback is revert-the-page. |
| R9 | Medium | Forest-isolate drawing surprises on a v1 showcase before re-parse | The specimen is 5 tiles. The showcase maximum is 87 orthogonal class-1 isolates on `2026-11-30-0017-vithera-vs-wrsebastian.js` (161 components). The layer key says "class-1 tile with no orthogonal class-1 neighbor", because `terr_class` returns 1 for bush, palm, jungle, and bamboo. The stroke runs from `M.terrain` when `v` is missing. Revert is the one terrain PR. |
| R10 | Medium | `innerHTML` moment labels grow a new untrusted interpolation | Composition table uses `textContent`. Moment-label edits keep using cleaned `PN[p].name` and fixed building names from the dataset. |

## Open Questions

No question is left unresolved.

1. **Gaia density — resolved 2026-12-11.** The owner deferred the choice on 2026-12-10 until `tools/measure.py --replay` printed the specimen's gaia count. That run printed 131, which is at most 400. The layer defaults on. This RFC does not coalesce. Oysters and Cow have no dataset id and are skipped.

The engine question is not open.

Ids are inline. That decision is recorded above, not left open. The allow-list of whole names is recorded in §3, not left open.

## References

- `tools/extract.py` — `extract()`, `terr_class()`, `vision_model()`, the action row, relic comprehension, delete classification. Chat ages via `age_of` before the typed-chat filter.
- `tools/specs.py` — `VILLAGER_OBJECT_IDS`, `UNIT_LOS`, `DEFAULT_UNIT_LOS` 4, `tech_cat`.
- `tools/library.py` — `write()` pops `chat`; `FOLDERS` precedence; no schema today.
- `tools/publish.py` — sidecar only with `--chat`; prints names before they go public.
- `tools/web.py` — upload path serializes `extract()` including chat into one JSON.
- `tools/build.py` — Pyodide zip list. `measure.py` must not be added.
- `mgz/fast/actions.py` `parse_action_71094` in the vendored aoc-mgz (upstream master plus `vendor-patches/aoc-mgz-pr147.diff`). BUY/SELL, STANCE, SPECIAL, DE_TRIBUTE, WALL, DE_TRANSFORM.
- `assets/load.js` `normalize()`, `clean()`, two-player requirement.
- `assets/common.js` — `ORDER_KINDS`, `bsize`, `winner`, `vision()`.
- `assets/share-card.js` — `buildCardData`, `renderMapImage`.
- `assets/spoilers.js` — `HKSpoil.slot`, `HKSpoil.shown`.
- `match.html` — moments builder and `vilByAge` / `tally2`.
- `map.html` — `LAYERS`, `starts()`, `buildings()`, `orderHeat()`, `relicUI()`.
- `flows.html` — `ZONE = 28`, `bd = 1.6`, a hit only when `d < bd`, `moments()`, `SECS` notes.
- `skill/aoe2-hawkeye/SKILL.md` Limits. The sentence that puts relic orders on Flows is stale; `relicUI()` is in `map.html`. PR7 rewrites both skill sentences.
- `about.html` `#g-pressure`, `#g-fight`, `#g-queued`, `#limits`.
- `match.html` — the Flows blurb that says army-order pressure.
- `tools/seo.py` — `PAGES` is the only writer of the head block. `check()` requires `len(title) < 60` and `120 <= len(desc) <= 160`. PR7 rewrites the flows and index descriptions and regenerates with `python tools/seo.py`.
- `README.md` — the visible feature line that says army-order pressure is PR7. The limits sentence "Order heat mixes worker and army orders" is PR10. The agent-prompt fence is compared with `about.html` `#agentPrompt` by `test/smoke.mjs` and is not edited.
- `WISHLIST.md` item 1 stays open. Item 6 is deferred. Item 8 is out of scope. No PR in this plan edits `WISHLIST.md` or checks item 1 off.
- `CLAUDE.md` — fast parser only, honesty, spoilers, orientation, Pyodide, showcase not in the first rewrite.
- Specimen: `data/showcase/2026-11-30-2339-kaaro-vs-fugideros.js`.

## PR Plan

Each PR is reviewable on its own and mergeable without a showcase rewrite. Later PRs feature-detect by key presence, including when `v` is missing. Do not combine them to "finish the map". PR2a sits between PR2 and PR3. Numbering of PR3–PR10 is unchanged. No PR edits `WISHLIST.md`. No PR checks off WISHLIST item 1.

### PR1 — Schema version and `tools/measure.py`

- **Title.** Add match schema v1 and a hypothesis scorer for showcase files.
- **Files.** `tools/extract.py` (set `v: 1` on the return dict only), `tools/measure.py` (new), `tools/build.py` unchanged and reviewed to confirm `measure.py` is not zipped.
- **Depends on.** None.
- **Description.** Document missing `v` as schema 1 by the reader's rule, and write `v: 1` from the extractor so a fresh local file is explicit. No page reads `v` yet. No showcase diff. `measure.py` imports `extract` only inside `--replay`, so `--check` does not import `mgz`. A missing parser on `--replay` prints SKIP and exits non-zero only because `--replay` was requested. On every showcase file, score the structural checks: two players; no `v`, no `chat`, no `ids`, no `gaia`; DELETE has no `x`/`y`; BUY/SELL keys are exactly `{t, p, k, n}` with `n === 1`; each player has 0 Town Center objects or exactly one single-linkage component at `hypot <= 1.5`. Score H1–H8 literals only for slug `2026-11-30-2339-kaaro-vs-fugideros`. H4b, H9, H10, tribute type, and the header-tile compare print SKIP. `--check` fails only on FAIL.

### PR2 — Retain ids and unambiguous payloads

- **Title.** Keep object ids and parsed action payloads on match events.
- **Files.** `tools/extract.py` (`num`, `attach`, `IDS_CAP`, field map, `v: 2`), `tools/measure.py` (H3 flips to "ids present and sum matches" on `--replay`; H4b prints the `(res, amt)` multiset; tribute `to` type; size line).
- **Depends on.** PR1.
- **Description.** Add `ids`, `res`, `amt`, `stance`, `form`, `order`, `slot`, `target`, GAME `cmd` plus raw subfields (`to`, `mode`, `speed`, `arg`), tribute floats and integer `to`, DE_MULTI_GATHERPOINT `target`, wall `x2`/`y2`/`name`, and starting-object `id`. `num()` converts a one-byte `target_player_id` with `int.from_bytes` inside `extract()`. That is not a parser patch. Store `target` only for an int in `0 <= id < 0xFFFFFFFF`, which drops the unsigned sentinel on ORDER and UNGARRISON and drops negatives. REPAIR stores `target` and still has no x, y. Do not change `n`. Do not map SPECIAL or GAME subfields to words. Do not add a role field yet (PR5 owns it). Pages are untouched and ignore the keys. On `--replay`, print the type and value of `to` for every DE_TRIBUTE row, and fail `--check` if a v2 tribute row has the floats and no integer `to`. Developer acceptance is that re-parse, not a showcase commit.

### PR2a — Remap tribute targets and show the schema banner

- **Title.** Teach `load.js` schema v2 and the tribute player remap.
- **Files.** `assets/load.js` (`normalize` remaps `to` with the same function as `p`; `schemaOf`; `PAGE_SCHEMA = 2`; `M.schemaUnknown`; `K.bootLines`).
- **Depends on.** PR2, because that is where `to` starts being emitted. Lands before any page reads a tribute row. Can share the PR2 branch if review wants one diff; it is specified separately so "pages untouched" in PR2 stays true until this change.
- **Description.** A stored `to` uses the recorder remap, so a file with `recorder` 2 does not point the tribute at the wrong person. A target that is neither player becomes 0. Gaia is not remapped. `ids` are not remapped. When `schemaOf(M) > 2`, the status line says `schema vN; this page reads v2`, with no winner and no duration. `K.bootLines` appends `schema v2` only when `M.v >= 2`, same constraint. A missing `v` still feature-detects. This PR does not add a "v1 layers only" terminal, so the isolate stroke in PR4 is not gated off. `clean()` already leaves standard base64 alone.

### PR3 — Gaia whitelist and the static map layer

- **Title.** Export the named gaia allow-list and draw it as a static layer.
- **Files.** `tools/specs.py` (`GAIA_CLASS`), `tools/extract.py` (the gaia loop, cap, `gaia_cut`), `map.html` (layer `gaia`, hover, ordered-fill from `target`), `tools/measure.py` (count, unclassed names, unmatched allow-list strings, cap check).
- **Depends on.** PR2 (needs `target` on ORDER, GATHER_POINT, and DE_MULTI_GATHERPOINT).
- **Description.** The allow-list is the whole names in §3, matched exactly against the dataset `extract()` already loads. Do not invent an id. A listed name with no dataset id is printed and skipped. Unclassed gaia names are printed and not drawn. Fish, oysters, box turtles, and Forage Bush are in. Trees, birds, flares, Goose, other berry names, and `#<digits>` are out. Player-owned sheep, goats, geese, and llamas stay on `starts()` and are not copied. Skip relics. The layer hides when `gaia` is absent, which is every current showcase file. The 2026-12-11 review printed 131 on the specimen, so the layer defaults on. It does not coalesce. Ordered-fill treats ORDER, GATHER_POINT, and DE_MULTI_GATHERPOINT. Copy does not say eaten. Marks use existing color tokens.

### PR4 — Terrain blob, hover names, class-1 isolates

- **Title.** Pack terrain ids and name the tile under the cursor.
- **Files.** `tools/extract.py` (`tiles`, `palette`, the 12-bit / dim-256 guard), `map.html` (`terrainLayer` isolate stroke; hover reads `palette`), `tools/measure.py` (H8 on the specimen, H9 on `--replay`).
- **Depends on.** PR1. Independent of PR2, PR2a, and PR3.
- **Description.** Keep `terrain` and `elev` so `renderMapImage` and v1 colors stay. A class-1 tile with no orthogonal class-1 neighbor draws as a stroke on every file that has `M.terrain`, including showcase, whether or not `v` is present. The layer key uses that definition and does not say the stroke is one tree. Hover appends the dataset name only when `palette` is present. H9 on `--replay` requires the packed uint16 to equal the header tile and each palette name to equal `name_of`, and keeps the class/elevation compare as a second line. SKIP on the committed file. Length 38400 stays. No new fill colors. Share card untouched. Revert of this PR restores the fill.

### PR5 — Command role

- **Title.** Store the whole-log role on events that have ids.
- **Files.** `tools/extract.py` (`command_role` with no early break, field `role`), `tools/measure.py` (H6 still holds on `--replay`; count of `mix` / `unk` / `vil` / `mil` printed).
- **Depends on.** PR2.
- **Description.** Same sets `extract()` already builds. An id contributes every class it is in, so `vil` and `mil` on one id return `mix`. `mil` is only PATROL, DE_ATTACK_MOVE, STANCE, FORMATION, and ATTACK_GROUND. `DELETE.c` does not change. No page reads `role` yet. The field is the contract PR6 and PR7 share. The histogram is printed. It is not asserted non-empty. This PR does not edit `WISHLIST.md` and does not check off item 1.

### PR6 — Map command chains and split order heat

- **Title.** Thread one selected id and split order heat by role.
- **Files.** `map.html` (`paths` layer, click selection, `orderHeat` three grids, status line), hover copy.
- **Depends on.** PR5.
- **Description.** The id list is the vision movement kinds, including REPAIR. A vertex still requires an `x`, so REPAIR adds none and the polyline does not pass through the repaired building. Default off, one id. With `role` present, military keeps `PCOL[p]`, workers use amber, unclassified uses dim, and unclassified is drawn under the other two. The map weight cap stays 12. Missing `role` keeps today's single grid. The status line and the hover include "commands, not a position" (H10). No vertex is labeled as the unit's location. A paused frame may be mentioned in the PR description. It is not a PASS/FAIL line. No vision-model change.

### PR7 — Flows `mil` series without dropping the mixed one

- **Title.** Add a `mil`-classified zone series on Flows and correct the army-only copy.
- **Files.** `flows.html` (series, `ⓘ` note, moment label; not the generated head block). `tools/seo.py` (`PAGES['flows.html']` and `PAGES['index.html']`). `about.html` `#g-pressure` and `#g-fight`. `match.html` Flows blurb ("army-order pressure"). `skill/aoe2-hawkeye/SKILL.md` both sentences: the one that puts relic orders on Flows, and the one that already says the list is on the Map. `README.md` only the visible feature line under "What you get" that says army-order pressure. Do not edit the agent-prompt fence (the block under "Or ask your agent"). Do not edit the limits sentence "Order heat mixes worker and army orders"; PR10 owns that line. `test/smoke.mjs` compares `#agentPrompt` to the README prompt, not the glossary and not the seo descriptions.
- **Depends on.** PR5. Can merge beside PR6.
- **Description.** The solid series is `role === 'mil'` inside `ZONE` 28: patrol, attack-move, stance, formation, or attack-ground somewhere in the log. It is not labeled "the army". The dim series is today's full zone count. Worker stroke labeled as a lower bound. `moments()` keeps the mixed score. The housing label uses the shared string `contested · enemy order at <time> (d < 1.6) · not a confirmed loss`. No chart removed. Glossary, skill, the match blurb, and the README feature line stop calling the mixed series army-only. Relic orders are described as `relicUI()` on the Map.

  `tools/seo.py` `check()` accepts a description only when `120 <= len(desc) <= 160`, and a title only when `len(title) < 60` (the comment on `PAGES` says the same bounds; the comparison is inclusive on both ends of the description). Titles stay as they are: the flows title is 45 characters and the index title is 47. Replace the flows description with "Age of Empires II DE time charts from a replay: production, upgrades, building spread, orders toward the enemy start, and actions per minute for both." (150 characters). That names the mixed zone series as orders toward the enemy start. Replace the index description's "army pressure", which names that same series, with "order pressure": "Open an Age of Empires II DE replay and see its map, age-up times and order pressure. Browse showcase games or run it on your own with npx aoe2-hawkeye." (152 characters). Then run `python tools/seo.py`, which rewrites the block between `<!-- seo: generated by tools/seo.py -->` and `<!-- /seo -->` in `flows.html` and `index.html`. Do not edit inside those markers by hand. `seo.py --check` is how the generated meta, Open Graph, Twitter, and JSON-LD descriptions are shown to match the table.

### PR8 — Overview composition table

- **Title.** Show queue mix, market clicks, deletes, and relic orders on Overview.
- **Files.** `match.html` (table between ages and milestones).
- **Depends on.** None for the v1 rows (queues, deletes, relic order counts). Market `res`/`amt` rows render only when the field exists, so the useful form wants PR2, but the PR merges cleanly before it.
- **Description.** DOM built like `cmp()`, `textContent`, no fight prose. Milestones and their map links unchanged. Resign stays in `HKSpoil.slot`. No share-card, title, or meta change.

### PR9 — Building copy: contested, deleted starts, one TC per component

- **Title.** Draw ordered, contested, and deleted starts as three different marks, and collapse each Town Center component.
- **Files.** `map.html` (`buildings()`, `starts()` single-linkage collapse, hover strings), `flows.html` (the shared moment label, if PR7 has not already landed it).
- **Depends on.** PR2 for start-object ids and the deleted-start strike. The contested stroke and the TC collapse need only v1 fields and can be the first commit in the branch if split at review; land them together so the hover vocabulary is reviewed once.
- **Description.** Contested reuses `d < 1.6` on an enemy `ORDER` against a House, Town Center, or Castle placed earlier. Yellow stroke. Hover and Flows label: `contested · enemy order at <time> (d < 1.6) · not a confirmed loss`. The words destroyed, razed, and not razed do not appear. A placed `BUILD` is never removed. Deleted strike only for a starting `id` named by `DELETE`. Placed buildings stay "ordered". Town Centers cluster by single-linkage at `hypot <= 1.5` and draw one size-4 quad at the centroid, not at `player.start` and not at the nearest corner. Same-point `#<digits>` siblings are omitted; `#1649` stays a 3px dot. Named units, flares, and animals stay on the dot path. A player with zero Town Center objects draws no quad. `#1649` and `#890` are not given names.

### PR10 — Point the limits text at the new proxies

- **Title.** Update the limits text to the proxies this RFC actually ships.
- **Files.** `skill/aoe2-hawkeye/SKILL.md` Limits and `about.html` `#limits`. `README.md` only the sentence under "What the data can and can't show" that says "Order heat mixes worker and army orders." Glossary sentences that call the mixed series army-only are PR7, not this PR. The README feature line is PR7. Do not edit the agent-prompt fence.
- **Depends on.** PR6, PR7, and PR9, so the text describes the heat split and the other shipped proxies.
- **Description.** State the role lower bound, including what `mil` means, command chains as commands rather than positions, gaia as start positions, SPECIAL and GAME still undecoded, unit counts still not estimated. Replace the README heat sentence with: "When the file has `role`, order heat draws military in the player color, workers in amber, and unclassified orders dim underneath. A file with no `role` keeps the single grid." That is the §5 split: military keeps `PCOL[p]`, workers use amber, unclassified uses dim, and a file with no `role` keeps one grid. Do not claim positions, resources, or kills. Do not check off WISHLIST item 1. Do not edit `WISHLIST.md`. Item 1 stays open. Item 6 stays open.
