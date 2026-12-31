# Second pass: is the map worth looking at?

| | |
|---|---|
| Written | 2026-12-30, with 0.6.0 |
| Status | Planned. Nothing here is done yet |
| Needs | about an hour with the player who played the games, then fixes |
| Covers | the generated map, its questions and layers, and the way in and out of it (Flows, Library, phone) |

0.6.0 was checked for "does it work" (tests, smoke, screenshots). This pass asks whether it tells the player something true
and useful, which only the player can answer.

## Start when

- [ ] 0.6.0 is merged and the local games are re-parsed (`tools/analyze.py --all`).
- [ ] At least three games are fresh enough to remember, played after the release if possible.
- [ ] The player is present. Without them, only pass B and pass D can be done.

## Games to use

| Game | Why |
|---|---|
| `2026-12-14-1447-kaaro-vs-tkboy` | Arabia, 58 min, used for every screenshot so far |
| An Arabia game that used to draw as 98% forest | the terrain fix |
| A MegaRandom or Islands game | water, unnamed terrain, odd starts |
| An Empire Wars game (Crownwood, Karsts) | starts in Feudal Age: are the first minutes empty? |
| A 75-minute game (`2026-12-29`, Tatars v Vietnamese) | density: does it still read late on? |
| One showcase game | older data: no patches, no chains. Does it look broken or just plainer? |

## Pass A: truth (with the player)

For each remembered game, **before opening the map**, write down three moments: the first real fight, one thing you missed, and
where you felt you controlled the map. Then open the matching question.

| # | Hypothesis | Holds if | If not |
|---|---|---|---|
| A1 | "Where did they meet?" finds the fights you remember | 2 of 3 remembered fights are listed, within 60 s | review the 8 orders / 8 tiles / 30 s rule on these games |
| A2 | It does not list much else | at least 6 in 10 listed moments get a "yes, that was something" | rank by orders and show the top 5 |
| A3 | "What did you not look at?" shows real misses | at least half of the "not in 60 s" entries were news to you | check the assumed 1080p view against your real resolution and zoom |
| A4 | Territory matches what you felt | you agree with the border at 3 of 4 times (10, 20, 30, 40 min) | try dropping Outposts and houses; else demote it to a layer |
| A5 | Patch "first used by" is right | no patch is credited to the wrong player | look at camps placed near two patches |

Also open question from the first plan, never tested: do long villager-queue gaps (Habits) match the games that felt stalled?

## Pass B: reading (no player needed)

- [ ] **Five-second test.** Show the default map to someone who has not used Hawkeye. Can they say who is where?
- [ ] **Clutter.** At 40:00 in the long game, which marks can go from the default view? Suspects: the camera trail, stacked
  yellow "contested" outlines on farms, order dots.
- [ ] **Labels.** Labels that would overlap are left out until you zoom. Is anything important missing at 1.0x?
- [ ] **Side panel.** It scrolls: questions, then 15 layers, then the numbers at this time. Should the layers fold away once a
  question is picked?
- [ ] **Empty space.** The whole map fills about half the stage. Would a tighter default zoom help?
- [ ] **Colour.** Orange kaaro, cyan opponent, yellow cursor, amber "look here". Check no layer breaks this, and look at it with a
  colour-blindness simulator.
- [ ] **Models.** Do they beat flat tiles when zoomed in? If local game icons are installed they replace the models: is that the
  right way round?
- [ ] **Ground.** Terrain ids with no name in the dataset draw as grey (`#110`, `#113`, `#122`, `#123`, `#128`, `#132`). `#110` often
  sits inside forests. Compare with the game and name them.
- [ ] **Library rows** link to overview, map and flows, but not habits. Add it, or is the row full?

## Pass C: flow (watch the player, do not help)

| Task | Good |
|---|---|
| From the Library, find the biggest fight of your last game | under 30 s |
| From Flows, open a pressure moment on the map and come back | no wrong turn |
| Say which gold you never touched | under 20 s |
| Send a friend a link to one place and time | first try |
| The same first task on a phone | under 60 s, nothing needs a pinch to be readable |

Write down every hesitation, not only failures.

## Pass D: numbers (no player needed)

- [ ] `node tools/measure_map.mjs`, then the same rules on local games. On 113 of them before release: 648 contact windows against 94
  when one player is moved in time; 95.1% of new buildings inside their owner's territory against 90.7% for "nearer start".
- [ ] Frame rate while playing at 60x, zoomed in, late in the 75-minute game. Aim for 30 fps on an ordinary laptop.
- [ ] Keyboard only: every question and finding can be reached and opened. Layer rows cannot yet.
- [ ] axe on map, habits, the library with rails, and a player report.
- [ ] Library rails at 1280, 1680 and 1920 px, with and without your own games.

## Known gaps going in

- 15 of the 17 showcase games are older data. Without their replays they keep the old forests and have no patches, chains or ratings.
- The Market card's gold figures rest on assumed prices. One noted trade (stockpile before and after) would settle them.
- Contact and "did you look" say that orders were given. They cannot say that anyone died.

## What comes out

One table: finding, pass, keep / fix / drop, size. Fix what fails A1 to A3 first, because a map that lists the wrong moments is worse
than one that lists none. Drop any layer that nobody used in pass C and that no question turns on.

## Results, 2026-12-30 (one player, two of their own games)

| Finding | Pass | Keep / fix / drop | Size | State |
|---|---|---|---|---|
| All 3 remembered fights were listed | A1 ok | keep | | |
| Of 8 listed moments in one game, 7 mattered, 1 "meh", 0 noise | A2 ok | keep | | |
| The fight list changed with the player the file lists first | A1 | fix | S | done: a spot must hold from both sides. 116 local games: 616 windows v 84 by chance (7.3x) |
| "Not look at" said 57 s when the player was giving orders there | A3 | fix | S | done: an order on the spot counts |
| "Not look at" misses fights away from the player's buildings (a lost militia fight) | A3 | fix | M | open |
| The costly miss (two bombard cannons) sat far down that list | A3 | fix: what was attacked, and where the player was instead | M | open |
| Decisive buildings were never a moment (castle, tower, denied Town Center) | A | fix | M | done: "What went up under pressure?". 290 v 130 by chance (2.2x), median 2 a game. The threshold was picked knowing these two games |
| An attacked Outpost stood for the rest of the game | A | fix | S | done: dashed when attacked and not used since. A guess: 1.7% of those get built over later, against 0.4% of the rest |
| One raid shows as several entries | A2 | fix | M | open |
| Garrisoned stables and their release: gather points, so no order is seen | A | idea | M | open |
| A selection that shrinks (28 to 17 units in 23 s) hints at losses | A | idea, measure first | M | open |
| Resource rings: off theme, too much text | B | fix | S | done: tiles, names on hover or zoom |
| "Farms" counted placements (89 v about 61 standing) | B | fix | S | done: farm spots (71, 12 of them under a minute old) |
| A link to a local game: the warning is easy to miss | C | fix | S | done: on the button |

Not tested yet: A4 territory, A5 patches, hesitations in pass C, the phone, someone new to Hawkeye.
