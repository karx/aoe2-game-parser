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

## Layout
| Path | What | In git |
|---|---|---|
| `index.html`, `match.html`, `map.html`, `flows.html`, `assets/` | the pages | yes |
| `bin/`, `lib/`, `package.json` | the npm app: server and replay scan | yes |
| `tools/extract.py`, `tools/specs.py` | replay → match data | yes |
| `tools/library.py`, `tools/ingest.py` | names, summaries, index, incremental parse | yes |
| `tools/web.py` | browser upload entry point | yes |
| `tools/probe.py` | raw header and action counts | yes |
| `data/showcase/`, `data/matches/` | published games | yes |
| `data/local/` | every game parsed on this machine | no |
| `data/index.js`, `data/parser.zip` | generated | no |

`extract.py`, `specs.py`, `library.py`, `ingest.py` and `web.py` also run under [Pyodide](https://pyodide.org), in the browser
and in the npm app: keep them to the standard library and the parser's dependencies. The Pyodide version is pinned in both
`package.json` and `assets/parse-worker.js`; change them together.

The "ask your agent" prompt appears in `README.md` and in `index.html`; keep the two identical.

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
lobby game name when set); chat is removed. Every push to `main` that touches the site, tools or patch runs
`.github/workflows/pages.yml`, which deploys what `tools/build.py --out _site` assembles. Replays and local games are never part of it.

Forks: delete the games in `data/showcase/` and `data/matches/`, publish your own, and change the repo links in `index.html`.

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
