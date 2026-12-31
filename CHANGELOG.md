# Changelog

## Unreleased

- Map: resources are drawn on the tiles they stand on, with a colour and a shape per kind (gold full, stone hollow, food small; wood is the forest ground) instead of rings. An outline shows who worked a patch first. Sizes appear on hover or when zoomed in.
- Map: "farms" is now "farm spots": a farm placed again on the same ground counts once. The hover text gives all placements and how many are from the last minute.
- Map: a new question, "What went up under pressure?": castles, Town Centers, towers and military buildings placed among enemy orders.
- Map: a building that was attacked and never used again is drawn as a dashed outline: it may be gone.
- Fixed: the list of fights no longer depends on which player the replay lists first, and giving an order on the spot now counts as having looked.
- Map: smoother. Building models are drawn once and stamped, a still map is not redrawn, and the mouse wheel zooms in a glide instead of steps.
- Map: `[ link ]` says on the button when a link only works on this computer.

## 0.6.0 — 2026-12-30

- Map: zoom with the wheel, pinch, `+` / `-` or the buttons on the map; drag to move; `0` for the whole map. `[ link ]` keeps the place.
- Map: zoomed in, buildings are drawn as small models made in code, on their true footprint. No game art.
- Map: "Ask the map" sets the layers for a question and lists the moments worth opening (`n` / `p`). New proxy layers: territory, contact (both players' orders meeting), and enemy orders at your buildings against your camera. See `docs/RFC-map-view.md`; `node tools/measure_map.mjs` checks them.
- Map: the key folds away (`[ key ]`), and resource and wood labels stay readable over buildings.
- Flows: pressure and contested moments open the map at their place; contacts are marked under the orders chart.
- Library: with your own games loaded, a rating line (one per ladder) and an at-a-glance strip: most played civ and map, win rate, streaks. Results stay behind the spoiler wall.
- Games parsed by an older version are parsed again once, to pick up ratings, cancelled units and the forest fix.
- Fixed: Jungle Grass and jungle leaves were drawn as forest.

### Also in this release (prepared as 0.5.0, never published)

- Habits: a new tab beside Overview, Map and Flows, about the hands. Rhythm splits each minute into new work and repeats (behind the spoiler wall in Strict, since its width is the game length); Clicks that counted sorts every command into new work, repeat (the same thing again within 2 s), replaced and taken back; Flow shows what you reach for next and the three-step patterns you repeat; Pace shows bursts and quiet stretches. Also command mix, group sizes and villager queue gaps. All are readings of the clicks, not of what the units did. The maths lives in `assets/analysis.js`, with tests.
- Market card on Habits: each burst of trades (one market, direction and resource, clicks within 4 s) with what it asked for, and an estimate of the gold it was worth and how far it pushed the price, under assumed rules (3 points a lot, a fee you can pick). The replay holds no stockpile or price, so this is a size of effect, not a balance.
- Resources on the map: gaia marks that sit together are drawn as patches, with a ring (dashed until someone has put work into it, then solid in that player's colour), a label with the kind, the count and, for gold and stone, the standard amount (about, a map can change it), and a hover line with distances from each start and who worked it first. Forests are joined from the terrain grid and the nearest ones to each start are labelled with their size in tiles (the replay lists no trees). Work means an order or rally point aimed at the patch, or a Mining Camp, Mill or Dock placed beside it: a lower bound. Habits gets a Ground used card with the same reading per player.
- Ratings: each game now keeps the ladder it was played on and the rating and rank both players brought into it, read from the replay's closing leaderboard block (`ladder` in the match file). Re-parse older games with `tools/analyze.py --all --force`.
- Player season report rebuilt: games over the year with games and hours a week, a rating line with every game's length under it, a civ by map matrix, and shorter readings that each lead with a chart. Random Map and Empire Wars are separate. Opponents appear by in-game name.
- Dequeues: a cancelled unit (`SPECIAL` order 4 on a production building) now comes off the queue entry it most likely cancelled, so "queued" counts are net of cancels (an estimate: the replay does not say which entry or how many units). The command's row carries `dq`, `dq_unit`, `dq_c`, `dq_n`; a changed entry keeps its original in `n0`. Games already on disk keep the old counts until they are re-extracted (`analyze.py --all`).
- Parser patch: `SPECIAL` object ids were read one byte off (a Town Center showed as `805 << 8`); fixed in `vendor-patches/aoc-mgz-pr147.diff`.
- Market: a `SELL`/`BUY` `amt` is the number of 100-unit lots (plain click 1, shift-click 5), confirmed on two calibration games.
- Fixes: the Overview no longer grows wider than a phone screen on long labels; two showcase games refreshed with ratings, resource patches and net queue counts.

## 0.4.0 — 2026-12-14

- Map ground draws with WebGL2 when the browser has it. The footprint is the same isometric grid. A higher tile grows a solid step on its two screen-front edges, from the stored elevation. Marks stay on the canvas. `[ gl ]` / `[ 2d ]` chooses the ground.
- My games first: run locally with a save folder found, the library leads with your own games (scan progress shown while they arrive) and sits above the welcome. The folders found are reported in the app's page state.
- Notes: any number of notes per game, in a panel beside the Overview on wide screens (a card after the summary on narrow ones). A note can be pinned to a game time and any `m:ss` in its text links to the map at that moment; `https://` addresses become links. Edit, delete with undo. The library shows a snippet and the count, and searches them. Kept in this browser only; optionally also copied to a folder you pick as `hawkeye-notes.json` (merged note by note, deletions included, never overwriting a file it cannot read). Notes are plain text: built with DOM calls only, https links without credentials only, and everything read from the folder file is validated.
- Spoiler wall: a header setting (Auto / Hide / Show, plus Strict, which also hides the length) keeps who won out of sight until you ask. Auto hides showcase and tournament games and shows your own uploads. Results and lengths sit behind per-element Reveal buttons (keyboard and screen-reader friendly, nothing announced while hidden), with "Reveal all on this page". Applies to the library rows, the overview, map and flows, the page title, share cards and share text. The choice lives in `localStorage` (`hk-spoilers`); `?spoilers=hide|strict|show` on a link wins for that visit, and links Hawkeye makes ask for hidden results when yours are hidden. It is a wall, not secrecy: the result is still in the page's data.
- Chat: games that carry chat show it in the overview's Story and beside the map, in time with the game, filterable (everyone, team, before the game). Goodbyes and anything near the end sit behind the spoiler wall. Uploads and local games keep chat; published showcase games do not, unless `publish.py --chat` is used, which writes it to a sidecar `<slug>.chat.js` that is lazy-loaded and left out of `robots.txt`.
- Share cards say "result hidden" and leave out the length unless you tick the box on the card.
- Data quick fixes: age-up strips now work for replays in any language (Spanish and Chinese ones came out empty; the game's own multilingual notices are used instead of an English-only match); ids the dataset does not know yet (Settlement, Folwark, Champi units, the naval and civ techs) get names from aoe2techtree (MIT, committed as `tools/refextra.py`, refreshed by `tools/fetch_ref.py`, never fetched at run time); `tools/rename_ids.py` names them in games already on disk; each game carries an `unresolved` summary and `npm run smoke` keeps it under 1%.
- Share card on the match overview (1200×630 PNG via Web Share or download, plus text); map `[ link ]` / `c` copies a moment.
- Search and social: generated head tags, JSON-LD, Open Graph and Twitter cards, icons, web manifest, `robots.txt`, sitemap; checked in CI.
- Interaction: boot sequence once per tab, undo for removed uploads, a clock on long parses, scrubbing pauses playback, single-step slider arrows (see `docs/INTERACTION-NOTES.md`).
- Showcase games can carry an event link, shown in the library and overview.
- Polish: the library says what Hawkeye is ("Drop an AoE2 replay. See how it really went."), with one Choose button, a page-wide drop target, a visible "stays on your computer" line, step-by-step upload progress and readable errors.
- Overview rebuilt around the match: players, civs and the winner first, age-up strips on one clock, head-to-head strips (APM, villagers and army queued, buildings, researches).
- Library rows mark the winner (was "win"/"loss" from the first player's side); links no longer clip at 1440px; filter has an empty state.
- Accessibility: readable secondary text (was 2.5:1), a visible focus ring, labelled map scrubber, one h1 per page, a real "game not found" page; axe reports 0 issues on all pages.
- IBM Plex Mono is now self-hosted (it was named but never loaded); construct's SyntaxWarnings no longer flood the console on upload.
- Information architecture: one header on every page (breadcrumb, Overview / Map / Flows tabs with the current one marked, Library / Open a replay / About); a new About page holds what a replay holds, privacy, running it locally (with the agent prompt) and a glossary.
- Library: search plus map, civ and result filters, four sorts and grouping by source, day, map or matchup, all kept in the address; clear empty states.
- Overview in three layers: summary, then the story (age-ups and key moments that open the map at their second), then deep dives on economy, military and build order behind a sticky in-page index; every section has its own address.
- Flows keeps a pinned time in the address (`#t=`), like the map. Same-second age-ups read "level".
- `npm run smoke`: headless Chrome test of the built site.
- Docs: README rewritten around running it locally, with a copyable agent prompt (also on the library page); maintainer notes moved to `CONTRIBUTING.md`.
- npm package `aoe2-hawkeye`: `npm run start` / `npx aoe2-hawkeye` serves the library on port 61000 and parses local replays with Pyodide, no Python needed.
- Match library: `index.html` lists Showcase, My games and browser uploads; the overview moved to `match.html`; pages take `?m=<slug>`.
- In-browser upload: a replay is parsed on the page (Pyodide) with the same extractor and stored only in that browser.
- Local pipeline: `tools/bootstrap.py` (setup), `analyze.py --all` (every 1v1 replay into git-ignored `data/local/`), `publish.py`, `build.py`.
- GitHub Actions builds the site with `build.py`; published files carry no chat.
- Match data now includes each player's profile id and the lobby game name; the overview shows them with the replay file name, and the library filter matches them. Replaces the earlier removal of profile ids.
- Breaking: `data/match.js` is gone; the pages load games through `data/index.js`.
- Fixed: the recorder is always orange and owns the camera layers (was whoever had player number 1); player names can no longer inject HTML.
- GitHub Pages deploy workflow (`.github/workflows/pages.yml`), publishes only the static site.
- Share readiness: LICENSE (MIT), README screenshots, OG meta, narrow-screen layout, missing-data message.
- Privacy: player profile ids are no longer written to match data.

## 0.3.0 — 2026-12-11

- Match files from `extract()` are schema v2. Pages still open a schema 1 showcase file. A newer schema says so in the status line, without naming a winner or a length.
- The map draws gaia start positions (food, hunt, gold, stone, hostile), one Town Center per starting cluster, a short stroke on an isolated class-1 tile, and the dataset terrain name on hover when the file has packed tiles.
- Order heat splits into military (player color), workers (amber), and unclassified (dim) when the file has `role`. One selected command chain can be drawn. The chain is commands, not a position.
- A house, town center, or castle with an enemy order inside 1.6 tiles is marked contested. That is not a confirmed loss. A starting object named by DELETE is struck. A placed building stays.
- Overview gains a composition table: army queued, villagers by age, market clicks, deletes, relic orders.
- Flows keeps the mixed zone series and, when `role` is present, adds a military series and an amber worker stroke.

## 0.1.0 — 2026-11-20
- Fast-parser extraction of DE save v68.9 replays (upstream aoc-mgz + PR #147, tracked as a diff).
- Pages: Overview, Map Layers (in-game isometric orientation, top-down, time scrubber, 7 layers), Time Flows (age lanes, production, cumulative queues, build rate, APM, army pressure, candidate moments).
- `tools/analyze.py` one-command pipeline; `aoe2-hawkeye` Claude skill.
- First match: kaaro (Bulgarians) vs FrozenSoul (Japanese), Arabia, 73:02.
