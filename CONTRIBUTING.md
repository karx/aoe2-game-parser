# Contributing

To just use Hawkeye, see the [README](README.md#run-it-on-your-machine). This page is for working on it.

## Run from source
Needs git, Python 3 and Node.js 20 or newer.
```
git clone https://github.com/karx/aoe2-game-parser.git
cd aoe2-game-parser
python tools/bootstrap.py        # once: fetch + patch the parser, create venv, install
npm install
npm run start                    # http://127.0.0.1:61000, games kept in this folder (data/local/)
```
App options go after `--`, e.g. `npm run start -- --no-open`.

The Python tools work without Node (on macOS/Linux use `venv/bin/python` and pass `--savegame`):
```
venv\Scripts\python tools\analyze.py --all       # every 1v1 replay -> data/local/, then double-click index.html
venv\Scripts\python tools\analyze.py             # the main game of the latest session, with a headline
venv\Scripts\python tools\analyze.py --list      # newest replays: players, civs, map, duration, save version
venv\Scripts\python tools\analyze.py --replay "<file>.aoe2record"
venv\Scripts\python tools\build.py --out _site   # the public website, as GitHub Actions builds it
```
Pages opened from disk (`file://`) can't upload replays; use `npm run start` for that.

## Checks
```
npm test                                          # share card and share text, against the showcase game
venv\Scripts\python tools\seo.py --check _site     # after build.py --out _site
python tools\season.py check                      # every players/<handle>/index.html: no external requests, results gated, plain text only
```
Both run in the Pages workflow before deploying.

Browser smoke test (landing, library settings in the address, About, a real upload, the three match views and their
deep links (#story, #build, map and flows #t=), the header on every page, a phone pass, errors, clean console, no outside requests besides
the Pyodide runtime). Needs Google Chrome; the sample replay is aoc-mgz's own test file, so run bootstrap first:
```
venv\Scripts\python tools\build.py --out _site
npm install
npm run smoke                    # CHROME=<path> and SAMPLE=<.aoe2record> to override
```

## Search and share tags
The `<!-- seo -->` block in each page is generated: edit the table in `tools/seo.py`, run `python tools/seo.py`, commit.
The public address comes from `homepage` in `package.json`; `robots.txt` repeats it. `build.py --out` writes `sitemap.xml`
from the published games. On GitHub project pages crawlers read `robots.txt` only at the domain root, so submit the
sitemap in Search Console. The social image and PNG icons are drawn by `tools/brand.html` (instructions at the top).

The share card follows one path: `buildCardData()` → `generateShareCardSVG()` → PNG, share or text. Add facts to the
assembler, not to the page. It never makes up a link: only games on a public web page get one.

Interaction decisions and their sources: [docs/INTERACTION-NOTES.md](docs/INTERACTION-NOTES.md).

## Spoilers and chat
`assets/spoilers.js` holds the wall: the pure rules (setting, link parameter, which games hide, what a link asks for) are tested in `test/spoilers.test.mjs`; the page glue gives each hidden thing a `HKSpoil.slot` with a Reveal button. A new view that shows who won, how a game ended or how long it ran should use a slot (or `HKSpoil.shown` for a canvas) and keep those words out of titles, meta tags and share text while hidden; `npm run smoke` greps for them. `assets/chat.js` filters chat and walls the lines that give the end away. Chat is typed by anyone: `textContent` only.

## Layout
| Path | What | In git |
|---|---|---|
| `index.html`, `about.html`, `match.html`, `map.html`, `flows.html`, `assets/` | the pages | yes |
| `bin/`, `lib/`, `package.json` | the npm app: server and replay scan | yes |
| `tools/extract.py`, `tools/specs.py`, `tools/refextra.py` | replay → match data | yes |
| `tools/library.py`, `tools/ingest.py` | names, summaries, index, incremental parse | yes |
| `tools/web.py` | browser upload entry point | yes |
| `assets/share-card.js`, `assets/share-text.js` | share card and its text | yes |
| `tools/seo.py`, `tools/brand.html` | head tags, social image and icons | yes |
| `tools/probe.py` | raw header and action counts | yes |
| `data/showcase/`, `data/matches/` | published games | yes |
| `data/local/` | every game parsed on this machine | no |
| `data/index.js`, `data/parser.zip` | generated | no |

`extract.py`, `specs.py`, `refextra.py`, `library.py`, `ingest.py` and `web.py` also run under [Pyodide](https://pyodide.org), in the browser
and in the npm app: keep them to the standard library and the parser's dependencies. The Pyodide version is pinned in both
`package.json` and `assets/parse-worker.js`; change them together.

The "ask your agent" prompt appears in `README.md` and in `about.html`; keep the two identical (`npm run smoke` compares them).

## Parser
Released `mgz` (PyPI 1.8.51) cannot read DE save v67.2+. `tools/bootstrap.py` clones
happyleavesaoc/aoc-mgz into `vendor-aoc-mgz/` at the commit in `vendor-patches/BASE.txt` and applies
`vendor-patches/aoc-mgz-pr147.diff` (the open PR #147). Only the **fast** parser works on this format; the full header
parser still fails on `initial`.

## Publish games to the website
One-time: repo **Settings → Pages → Build and deployment → Source: GitHub Actions**.
Games parsed on your machine stay local until you publish them:
```
venv\Scripts\python tools\publish.py <game>               # -> "My games" on the site
venv\Scripts\python tools\publish.py <game> --showcase    # -> "Showcase"
venv\Scripts\python tools\publish.py <game> --remove
git add data && git commit -m "Publish games" && git push
```
`<game>` is the `?m=` value in the game's URL. Published data includes both players' in-game names and profile ids (and the
lobby game name when set); chat is removed unless `--chat` is passed (it then goes in a sidecar `<slug>.chat.js`, lazy-loaded, not part of the match file). Every push to `main` that touches the site, tools or patch runs
`.github/workflows/pages.yml`, which deploys what `tools/build.py --out _site` assembles. Replays and local games are never part of it.

Forks: delete the games in `data/showcase/` and `data/matches/`, publish your own, change the repo links in `about.html`, set `homepage` in `package.json` and `robots.txt`, then run `python tools/seo.py`.

## Release the npm package
```
npm version <patch|minor>
npm pack --dry-run               # check the file list: no data/local, no replays
npm publish                      # builds data/parser.zip first (prepack); needs npm login
```
Run `python tools/bootstrap.py` first on a fresh checkout. The package holds the pages, `bin/`, `lib/`, the parser bundle and
the games in `data/showcase/`.

**Staged releases:** if the version was staged (`npm stage publish`), nobody can install it until a maintainer approves it with
2FA: on npmjs.com under **Staged Packages**, or with `npm stage list aoe2-hawkeye` then `npm stage approve <stage-id>`
(npm 11.15.0 or later). A brand-new package shows a `0.0.0-stage` placeholder until then.
Check with `npm view aoe2-hawkeye version`.

## Ideas
See [WISHLIST.md](WISHLIST.md).

## Add a player page
One folder per player under `players/<handle>/`: `season.json` (their games, with opponents' in-game names), `voices.json` (the written analyses) and the generated `index.html`. Use the `aoe2-hawkeye-report` skill (`skill/aoe2-hawkeye-report/SKILL.md`) or run `tools/season.py collect`, `build`, `index`, `check`. A pull request that touches only `players/` and passes `season.py check` is reviewable on its own; the player must have agreed to their name and game history being public.
