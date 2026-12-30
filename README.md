# Hawkeye — AoE2 game review

Top-down "hawkeye" reviews of your Age of Empires II: Definitive Edition 1v1 games, rebuilt from each replay's commands.

![Map](docs/map.png)
![Flows](docs/flows.png)

[Run it on your machine](#run-it-on-your-machine) · [Ask your agent](#or-ask-your-agent) · [Troubleshooting](#troubleshooting) ·
[Website](https://karx.github.io/aoe2-game-parser/) (showcase games, or open one replay in the browser) ·
[Contributing](CONTRIBUTING.md)

## Run it on your machine
You need [Node.js](https://nodejs.org) 20 or newer and some recorded games. No Python or git.

```
npx aoe2-hawkeye
```

1. Your browser opens **http://127.0.0.1:61000**.
2. It reads every `.aoe2record` under `~/Games/Age of Empires 2 DE/<number>/savegame` and the library fills in as it goes.
   The first run took about 2 minutes for 67 replays; later runs only parse new files.
3. Pick a game: **overview**, **map**, **flows** or **habits**.
4. Stop it with `Ctrl+C`. Start it again after playing to pick up new games.

Parsed games are kept in `~/.hawkeye`. The server only accepts connections from your own computer, and nothing is uploaded.

### Or ask your agent
Paste this into Claude Code, Cursor, or any agent that can run commands on your computer:

```text
Set up Hawkeye on this computer so I can review my Age of Empires II DE games.

1. Check that Node.js 20 or newer is installed (node --version). If it isn't, ask me before installing anything.
2. Run `npx --yes aoe2-hawkeye@latest` in the background and leave it running. It serves http://127.0.0.1:61000 and parses the 1v1 replays on this machine into ~/.hawkeye.
3. Replays are normally in <home>/Games/Age of Empires 2 DE/<number>/savegame. If it says no replay folder was found, find the folder holding .aoe2record files and run it again with --savegame "<that folder>".
4. If port 61000 is not available, run it with --port and another number.
5. When the log says "ready", tell me the address, how many games were parsed and what was skipped.

Do not upload, commit or share my replays or the parsed data: they include other players' names and profile ids.
Docs: https://github.com/karx/aoe2-game-parser#readme
```

### Options
| Option | What it does |
|---|---|
| `--savegame <dir>` | read replays from this folder instead (repeat for several) |
| `--port <n>` | use another port (default 61000) |
| `--data <dir>` | keep parsed games somewhere else |
| `--no-scan` | show what is already parsed, read no replays |
| `--no-open` | don't open the browser |

Example: `npx aoe2-hawkeye --savegame "D:\replays" --port 61001`

### Update or start over
- Latest version: `npx aoe2-hawkeye@latest`.
- Re-parse everything (for example after an update adds data): delete the `~/.hawkeye` folder and run it again.
  It holds only parsed copies; your replays are not touched.

### Troubleshooting
| You see | Do this |
|---|---|
| `no replay folder found` | pass `--savegame` with the folder that holds your `.aoe2record` files |
| `port 61000 is not available` | add `--port 61001` |
| `another Hawkeye is on port …` | stop the other one, or add `--port` |
| PowerShell: `running scripts is disabled` | run `npx.cmd aoe2-hawkeye` |
| games listed as `not 1v1` | team games are not supported yet |
| games listed as `unreadable` | the parser could not read that file (damaged, or a game version it doesn't support) |

Tested on Windows. macOS and Linux are untested; there you will probably need `--savegame`.

## What you get
- **Library**: showcase games, your games and browser uploads; search, filter by map, civ or result, sort, and group by day, map or matchup. The address keeps the view, so a filtered list is a link.
- **Overview**: the summary (players, civs, result, length, map), the story (age-ups and key moments, each a link into the map) and deep dives on economy, military and build order, plus a **share card**: a 1200×630 picture of the game to share or save, with a text version.
- **Map**: isometric or top-down map with a time scrubber: buildings, order dots and heat, the recorder's camera, gather points, explored area, relics. The ground is WebGL2 when the browser has it, with an elevation step on the isometric view. The canvas draws the ground when that is off.
- **Flows**: age lanes, production, cumulative queues, build rate, actions per minute, order pressure, candidate moments.
- **Habits**: how the commands were given: rhythm, repeated clicks, what you reach for next, bursts, queue gaps, market trades.
- **[Player reports](https://karx.github.io/aoe2-game-parser/players/)**: a year of one player's 1v1 games, with ratings read from the replays.

The recorder of the replay is always orange, the opponent cyan. The site's **About** page covers what a replay holds, privacy, a glossary and running it locally. On the map, `[ link ]` (or `c`) copies a link to the moment and layers on screen;
links from your own computer open only there. Share cards show both players' names.

## Without installing
The [website](https://karx.github.io/aoe2-game-parser/) parses a dropped `.aoe2record` in your browser. The replay is not sent
anywhere and the result is stored only in that browser. The first upload downloads a Python runtime (about 6 MB) from cdn.jsdelivr.net.

## What the data can and can't show
A replay holds commands, not state: no resources, kills, unit positions or opponent camera.
Time is the replay's sync clock. "Pressure" is orders landing within 28 tiles of the enemy start: a proxy, not proof of a fight.
When the file has `role`, order heat draws military in the player color, workers in amber, and unclassified orders dim underneath. A file with no `role` keeps the single grid. Queued counts are production orders, not units alive.

Ladder rating: DE writes each player's ladder rating and rank into a postgame block at the end of the replay. Hawkeye reads it from the file itself (nothing is fetched); in the parser's sample replays it is there from save 26.16 on and missing before. A game without it is shown as a gap, never estimated. Games parsed by an older version are parsed again once to pick it up.

Parsed games include both players' in-game names and profile ids. They stay on your computer unless you share them.

## Credits
Replay parsing builds on [happyleavesaoc/aoc-mgz](https://github.com/happyleavesaoc/aoc-mgz) (MIT), patched as described in
[CONTRIBUTING.md](CONTRIBUTING.md#parser). Dataset names come from `aocref`
([aoc-reference-data](https://github.com/siegeengineers/aoc-reference-data)). The package and website ship the patched aoc-mgz and
construct with their licences, plus one aocref dataset file.
Not affiliated with Microsoft or World's Edge; Age of Empires II is their trademark.

## Game content
Age of Empires II © Microsoft Corporation. Hawkeye was created under Microsoft's "Game Content Usage Rules" using assets from Age of Empires II, and it is not endorsed by or affiliated with Microsoft.
[Game Content Usage Rules](https://www.xbox.com/en-US/developers/rules).

- **Icons are optional and stay on your computer.** In a source checkout, `python tools/icons.py` (needs Pillow) copies icons from your own
  installed game into `data/icons/`. That folder is git-ignored and is not in the repository, the npm package or the website.
- **The MIT licence covers Hawkeye's code only**, not the game's art, names or trademarks.
- **Your side of it:** the rules allow personal, non-commercial use only. Do not sell anything made with the icons or put ads on it, and
  keep the notice above with anything you share that shows them, such as a screenshot or a video.
