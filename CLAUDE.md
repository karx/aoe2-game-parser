# CLAUDE.md — aoe2-game-review (Hawkeye)

AoE2 DE replay → hawkeye review pages. Skill: `aoe2-hawkeye` (canonical in `skill/aoe2-hawkeye/`, junctioned into `~/.claude/skills`).

## Run
- Fresh machine: `python tools/bootstrap.py` (fetch + patch parser, venv, install).
- `venv\Scripts\python tools\analyze.py [--all | --list | --replay <file> | --latest]`: extract into `data/local/<slug>.js` (git-ignored) and refresh `data/index.js`.
- `venv\Scripts\python tools\publish.py <slug> [--showcase | --remove]`: move a game into or out of the committed `data/matches/` or `data/showcase/`.
- `venv\Scripts\python tools\build.py [--serve | --out _site]`: index + browser parser bundle; `--out` is what GitHub Actions deploys.
- Pages (`index.html` library, `match.html`, `map.html`, `flows.html`) are static; open from disk (upload needs `--serve`). `assets/load.js` picks the game via `?m=<slug>` and numbers the recorder 1.
- `tools/extract.py`, `specs.py`, `library.py` and `web.py` also run in the browser under Pyodide: keep them to the standard library + parser deps.

## Hard rules
- **Parser:** only the vendored upstream `aoc-mgz` (git-ignored `vendor-aoc-mgz/`) + `vendor-patches/aoc-mgz-pr147.diff`, **fast parser only**. Never `pip install mgz` from PyPI (can't read save v67.2+).
- **Transparency:** match data carries each player's in-game name and profile id, plus the lobby game name when the replay has one (owner's decision, 2026-12-01). Opponents therefore appear in shared data; flag that before publishing other people's games. Published files carry no chat. Player names are untrusted: use `textContent`, or rely on `load.js` cleaning.
- **Orientation:** isometric = tile (0,0) at the LEFT corner, x up-right, y down-right (verified against a live game frame). Don't change without re-verifying.
- **Honesty:** replays hold commands, not state. No resources/kills/positions. Label proxies (pressure, queued) as proxies.
- **Design:** kaaro Register A (invoke `/kaaro-design` before UI changes). kaaro = orange, opponent = cyan, cursor = yellow.
- **Publishing:** GitHub Pages deploys via `.github/workflows/pages.yml` from `main`; only what `tools/build.py --out` assembles is published (never `data/local/` or replays).
