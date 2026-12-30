---
name: aoe2-hawkeye-report
description: Build a personal season report for one Age of Empires II DE player from their Hawkeye library, as a static page under players/<handle>/ ready for a pull request. Use when someone wants a season review, a "year of my games" page, a player page or listing on the Hawkeye site, or says "personal report", "my stats page", "add me to the players list".
---

# aoe2-hawkeye-report — a personal season page for one player

The protagonist is the player the report is about, and they write it about themselves. One folder per player: `players/<handle>/`. Nothing is published except by a pull request the player opens.

## Before you start
- Games must already be in the library: `venv\Scripts\python tools\analyze.py --all` (see the `aoe2-hawkeye` skill). Data is read from `data/local`, `data/matches`, `data/showcase` under `--root`.
- Use the project's Python. `tools/season.py` needs only the standard library.
- Say it out loud to the player: the page carries **their own in-game name** (the handle and the heading) and their games' dates, civs, maps and lengths. **Opponents are never written** — only their civ, rating and the queue/age/APM numbers. The page also shows the player's **rating history**. Confirm the player is happy with their name and game history being public before the pull request.

## Steps
1. **Collect** (writes `players/<handle>/season.json`, no opponent names):
   `python tools/season.py collect --player <in-game name> [--handle <handle>] [--days 365] [--root <checkout holding data/local>]`
   Add `--profile <id>` if the player changed names. Read its one-line summary: games, W/L, date span, what was skipped (team games, games with no resign recorded, older than `--days`). Games with no result are left out, and the report says so.
2. **Three voices** (writes `players/<handle>/voices.json`). The honest way to get a second opinion is isolation: give each analyst only `season.json` and one persona, with no other context. Default three: a **feature writer** (the arc of the season), a **statistician** (rates with intervals, small-sample warnings, no causal claims), a **coach** (what to practise next, how to tell it worked). Each writes `{persona, mode, headline, dek, sections:[{title, body, wide?, chart?}], caveats[]}`; `voices.json` is the list of them. Plain text only.
   **Lead with the picture**: the title is the finding, the chart shows it, the body is one to three sentences. `chart` is drawn from the page's own games, so it cannot disagree with them: `{type:"rate", group: army|length|castle|apm|session|rating|map, or a list}`, `{type:"run", from, to}` (rating across some days), `{type:"gap"}`, `{type:"pair", metric: army|apm, min}`, `{type:"longest", n}`.
   `mode` is `rm` (Random Map, the default and the focus) or `ew` (Empire Wars, one short voice). Never pool them: Empire Wars starts in Feudal Age and has its own rating. You may write your own voices, add a fourth, or change the personas.
   Before accepting a voice, **recompute its headline numbers** from `season.json` with a script. Wrong counts, causal claims the replay cannot back, or invented detail (names, fights, resources) are rejected, not softened.
3. **Build** `python tools/season.py build --handle <handle>`, then `python tools/season.py index` to refresh `players/index.html`.
4. **Check** `python tools/season.py check` (see below), then open `players/<handle>/index.html` from disk and look at it: the year, the rating line, the civ and map matrix, both ladders, all readings, the result gate, and a phone width.
5. **Pull request.** Branch from `main`, commit `players/` only (plus any docs), open a PR titled `players: <handle> season report`. Mention: the player has agreed to their name being public; opponents are not named; the checks passed.

## Customise your page
Edit the generated page, pass `--template your_template.html`, or change the voices. Any version passes if `python tools/season.py check` does, which the reviewer re-runs. Per page:
- own `<title>` under 60 characters and a 120-160 character description; neither may state a result;
- `lang="en"`, a viewport tag, `../../assets/common.css` (kaaro Register A: invoke `/kaaro-design` before restyling; kaaro = orange, opponent = cyan, cursor = yellow);
- no external requests (no http(s) `src`/`href`/`url()`, no `<script src>`, no imports), no `eval`, `innerHTML` or `document.write`; write text with `textContent`;
- under 200 KB, one self-contained file;
- results sit behind the spoiler gate: `#gate` shown, `#report` hidden until the visitor opts in (`hk-spoilers` mode `show`, `?spoilers=show`, or the button);
- the honesty note stays ("Result means who resigned… Opponents are not named here");
- no opponent in-game name from the local library appears anywhere in the page (the check scans for them).

## Limits to keep in the text
Result is who resigned, the only outcome a replay records. "Queued" is production orders, not units alive. Replays hold commands, not state: no resources, kills or positions. APM is commands per minute, not skill. Ages can be missing, probably not at random. Subgroups of fewer than ten games are anecdotes. Games on one day are not independent. A chronological split chosen after looking is a hypothesis.
