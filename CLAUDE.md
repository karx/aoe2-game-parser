# CLAUDE.md — aoe2-game-review (Hawkeye)

AoE2 DE replay → hawkeye review pages. Skill: `aoe2-hawkeye` (canonical in `skill/aoe2-hawkeye/`, junctioned into `~/.claude/skills`).

## Run
- App: `npm run start` (= `npx aoe2-hawkeye` once published): server on http://127.0.0.1:61000, scans replays with `tools/ingest.py` under Pyodide (`bin/`, `lib/`). In a checkout it uses the checkout's `data/`; installed, `~/.hawkeye`. Stop it by its port if a tool kill leaves the node process running.
- Docs: `README.md` is for users (run locally, agent prompt, troubleshooting), `CONTRIBUTING.md` for source, releases and parser. The agent prompt in `README.md` and `about.html` must stay identical (`npm run smoke` compares them).
- npm release: see `CONTRIBUTING.md` (staged versions need approval on npmjs.com). `npm publish` runs `lib/bundle.js` (prepack). The `files` list in `package.json` must never include `data/local/` or replays. Publish only when asked.
- Fresh machine: `python tools/bootstrap.py` (fetch + patch parser, venv, install).
- `venv\Scripts\python tools\analyze.py [--all | --list | --replay <file> | --latest]`: extract into `data/local/<slug>.js` (git-ignored) and refresh `data/index.js`.
- `venv\Scripts\python tools\publish.py <slug> [--showcase | --remove]`: move a game into or out of the committed `data/matches/` or `data/showcase/`.
- `venv\Scripts\python tools\build.py [--serve | --out _site]`: index + browser parser bundle; `--out` is what GitHub Actions deploys.
- Pages (`index.html` library + open a replay, `about.html` about/privacy/self-host/glossary, `match.html` Overview, `map.html` Map, `flows.html` Flows, `habits.html` Habits) are static, with one header from `HK.nav` in `assets/load.js`; open from disk (upload needs `--serve`). `assets/load.js` picks the game via `?m=<slug>` and numbers the recorder 1. Notes (`assets/notes.js`, tests in `test/notes.test.mjs`): many per game, plain text only (`tokens()` then DOM calls; never `innerHTML`; links https-only, no credentials), live in the browser, optionally mirrored to a user-picked folder; run locally with a save folder found, `index.html` puts My games first.
- `tools/extract.py`, `specs.py`, `library.py`, `ingest.py` and `web.py` also run under Pyodide (browser and npm app): keep them to the standard library + parser deps. The Pyodide version is pinned in both `package.json` and `assets/parse-worker.js`; change them together.

## Hard rules
- **Parser:** only the vendored upstream `aoc-mgz` (git-ignored `vendor-aoc-mgz/`) + `vendor-patches/aoc-mgz-pr147.diff`, **fast parser only**. Never `pip install mgz` from PyPI (can't read save v67.2+).
- **Transparency:** match data carries each player's in-game name and profile id, plus the lobby game name when the replay has one (owner's decision, 2026-12-01). Opponents therefore appear in shared data and, by in-game name, in player reports (2026-12-30); flag that before publishing other people's games. Published files carry no chat unless `publish.py --chat` is passed (then it goes in a `<slug>.chat.js` sidecar, never inside the match file). Chat is typed by anyone: render it with `textContent` only. Results are behind the spoiler wall (`assets/spoilers.js`): any new view that prints who won, how it ended or the game length goes through `HKSpoil.slot` (or checks `HKSpoil.shown`), and nothing result-like belongs in a title, meta tag or share text while hidden. Player names are untrusted: use `textContent`, or rely on `load.js` cleaning. Notes are private: never in published data, share cards or share text; the notes folder file is untrusted input (`HKNotes.parse` validates it).
- **Orientation:** isometric = tile (0,0) at the LEFT corner, x up-right, y down-right (verified against a live game frame). Don't change without re-verifying.
- **Honesty:** replays hold commands, not state. No resources/kills/positions. Label proxies (pressure, queued) as proxies.
- **Share and search:** head tags come from `tools/seo.py` (never edit the generated block by hand). Share cards use the one assembler in `assets/share-card.js`; no invented links for local or uploaded games. `npm test` and `tools/seo.py --check` run in CI.
- **Design:** kaaro Register A (invoke `/kaaro-design` before UI changes). kaaro = orange, opponent = cyan, cursor = yellow.
- **Publishing:** GitHub Pages deploys via `.github/workflows/pages.yml` from `main`; only what `tools/build.py --out` assembles is published (never `data/local/` or replays).
