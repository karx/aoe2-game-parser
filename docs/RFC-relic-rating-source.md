# RFC: Relic World's Edge API as a rating source for the stats rails

| | |
|---|---|
| Author | kaaro |
| Date | 2026-12-15 |
| Status | Proposed / Draft |
| Scope | Rating data for the planned left-rail ELO sparkline and right-rail KPI strip in the local library |
| Related | Stats dashboard branch `feat/stats-rails` (separate work); [RFC: Justice to the AoE2 replay](RFC-replay-justice.md) |

## Overview

This RFC proposes where the rating numbers for a rating-over-time chart should come from. The preferred source is the replay file itself. If the replay does not carry a rating at match time, the proposal is an **opt-in** fallback that reads Relic's World's Edge API, the AoE2 DE online backend. That API is a first-party game backend, not a scraper of a third-party stats site, but it is still an external dependency. It therefore conflicts with the decision of 2026-12-15 that rating data must come from our own replay parsing. This RFC records that tension and asks for a decision. It does not reverse the decision.

Nothing in this RFC is implemented. No code changes ship with it.

## Context & Motivation

A stats dashboard is being added to the library:

- **Left rail:** an ELO progression sparkline, defaulting to the last 90 days, with toggles for 1 year, 2 years, 5 years and all time, and per-game rating where the data supports it.
- **Right rail:** a KPI strip (most-played civilization, most-played map, current win streak, current losing streak, and similar). These are aggregations of fields the parser already extracts (civ, map, outcome, timestamp) and need **no** rating source. This RFC does not affect them, except that a current streak taken from the API's `leaderboardStats[].streak` would count only ranked games.

The sparkline needs a rating per game or per point in time. The sources are, in order of preference:

1. a rating-at-match-time field inside the replay;
2. Relic's backend, which records `oldrating` and `newrating` for each player in each completed match it lists;
3. an estimate derived from outcomes, clearly labelled as an estimate.

## Constraint & Tension

- **Stated preference:** parser-native data, with no third-party integrations unless explicitly required. **Decided 2026-12-15:** rating must come from Kartik's own parser reading the replay files directly.
- **The tension:** the Relic API is operated by Relic (World's Edge) for AoE2 DE, so it is the game's own backend rather than a third party re-publishing data. Even so, it is a network dependency outside the replay files. It is unofficial and community reverse-engineered, and its fields can change without notice. Using it means the page (or the local server) makes outbound requests, which today's checks guard against: `tools/season.py check` requires "no external requests", and the smoke test allows "no outside requests besides the Pyodide runtime".
- **Consequence:** any use of the Relic API needs Kartik's explicit approval. Until then the default stays replay-only, and this RFC stays **Proposed / Draft**.

## Background: the API as described

Facts as supplied by Kartik:

- Relic (World's Edge) runs the AoE2 DE online backend. The API is unauthenticated, uses plain GETs, and is community reverse-engineered and unofficial, so fields can change without notice.
- Main endpoints: `getPersonalStat` (ratings across all ladders), `getRecentMatchHistory` (completed matches, with old and new rating per player) and `getLeaderBoard2` (ranked rows).
- The ceiling is roughly 50 req/s. The API is poll-based and has no push feed.
- This is where rating deltas live, but it covers ranked automatch games only. Custom lobbies and unranked games never appear. See the live observation under `getRecentMatchHistory` below, which partly differs.

### Live check, 2026-12-15

A few unauthenticated GETs were made from the box, about 2 s apart, against profile id `2997669` (kaaro, already in the committed showcase data). Times are UTC in the server headers; the check ran at about 17:49 IST.

| Request | Result |
|---|---|
| `GET https://aoe-api.worldsedgelink.com/community/leaderboard/getPersonalStat?title=age2&profile_ids=[2997669]` | 200, `application/json`, 2,093 B, `Cache-Control: public, max-age=5` |
| `GET https://aoe-api.worldsedgelink.com/community/leaderboard/getRecentMatchHistory?title=age2&profile_ids=[2997669]` | 200, `application/json`, 356,001 B, `Cache-Control: public, max-age=5` |
| `GET https://aoe-api.worldsedgelink.com/community/leaderboard/getLeaderBoard2?title=age2&leaderboard_id=3&start=1&count=2` | 200, `application/json`, 1,153 B, `Cache-Control: public, max-age=60` |
| `OPTIONS` preflight on `getPersonalStat` with `Origin: https://karx.github.io` | 200, same body as GET, no CORS headers |
| Legacy `https://aoe2-api.reliclink.com/...getPersonalStat?...` | connection failed (curl error 35, broken pipe); over `http://` the server sent an empty reply |
| Legacy-style `https://aoe-api.reliclink.com/...getPersonalStat?...` | TLS certificate name mismatch |

The legacy `reliclink.com` fallback could **not** be verified from the box on this date. Treat it as unverified.

The `profile_ids` value is a JSON array in the query string (URL-encoded `%5B...%5D`). Whether several profile ids can be batched in one call was not tested (unverified).

### Response shapes (trimmed, from the live check)

`getPersonalStat`:

```json
{
  "result": {"code": 0, "message": "SUCCESS"},
  "statGroups": [{"id": 2712387, "type": 1, "members": [{"profile_id": 2997669, "alias": "kaaro", "country": "in", "...": "..."}]}],
  "leaderboardStats": [
    {"statgroup_id": 2712387, "leaderboard_id": 3, "wins": 1096, "losses": 1059, "streak": 1,
     "rank": 7497, "ranktotal": 44908, "rating": 1352, "highestrating": 1507,
     "lastmatchdate": 1797274731, "...": "..."}
  ]
}
```

The response had 6 `leaderboardStats` rows, with `leaderboard_id` 1, 3, 4, 13, 14 and 27. What each id means is **unverified** here. `rating` is the current rating, not a history, so this endpoint can only anchor "now". It cannot draw a curve.

`getRecentMatchHistory`:

```json
{
  "result": {"code": 0, "message": "SUCCESS"},
  "matchHistoryStats": [
    {"id": 294674221, "creator_profile_id": 2997669, "mapname": "Acclivity.rms", "maxplayers": 4,
     "matchtype_id": 27, "description": "...", "startgametime": 1708880661, "completiontime": 1708881501,
     "gamemod_id": 1459,
     "matchhistorymember": [
       {"profile_id": 2997669, "civilization_id": 43, "teamid": 1, "outcome": 0,
        "oldrating": 1062, "newrating": 1056, "wins": 15, "losses": 15, "streak": -3, "...": "..."}
     ],
     "matchhistoryreportresults": [{"profile_id": 2997669, "resulttype": 0, "teamid": 1, "civilization_id": 43, "matchstartdate": 1708880661}],
     "options": "<base64>", "slotinfo": "<base64>", "matchurls": []}
  ],
  "profiles": [{"profile_id": 1285241, "alias": "...", "country": "nl", "...": "..."}]
}
```

Observations from this one response:

- It returned **100** matches, starting between 2020-11-23 and 2026-12-14 (UTC). The response carries no leaderboard id per match. Mapping `matchtype_id` to a ladder is **unverified**.
- For kaaro's own member rows, `oldrating` and `newrating` were present and non-zero in every match in the sample.
- `matchtype_id` 0 appeared 4 times. Two of those had descriptions `"Custom 1v1"` and a custom lobby name, and one had `oldrating == newrating` (1357 → 1357). The other `matchtype_id` values had `description` `"AUTOMATCH"`. This suggests that some custom-lobby games **do** appear in the history, which differs from the supplied statement that custom lobbies never appear. It is one sample, so it is recorded as an observation to confirm, not a conclusion.
- Whether paging or date-range parameters exist, and so whether history older than these 100 matches can be fetched, is **unverified**.
- `profiles` lists every participant in the returned matches (262 entries here), including people other than the queried player.

`getLeaderBoard2` returned `result`, `statGroups`, `leaderboardStats` (the same row shape as above) and `rankTotal` (44908). It is a global leaderboard listing and is **not needed** for a personal rating chart. This RFC does not propose using it.

## Replay-file rating field: placeholder

> **Placeholder.** Whether DE replays embed a rating at match time, and in which save versions, is being probed separately on the stats dashboard work. Record the finding here before this RFC is decided:
>
> - Field present? _TBD_
> - Save versions / editions where present: _TBD_
> - Field name and location in the header: _TBD_
>
> If the field is present for Kartik's replays, the Relic fallback loses most of its purpose and should stay off.

What the current code exposes today: `tools/extract.py` writes `players[].profile_id` (or `None` for AI or when it is not recorded), `players[].civ`, `map`, `save_version` and `resign`. There is no rating field in `window.MATCH` on `main`, and no Relic match id. The library date comes from the replay file's modified time via the slug (`tools/library.py`).

## Proposal: hybrid, replay first

1. **Primary: replay-file rating.** If the probe finds a rating-at-match-time field, each parsed game stores it with `source = "replay"`. The sparkline and any per-game rating use these values.
2. **Fallback / enrichment: Relic API, opt-in, off by default.** Only if the user turns it on, and only for the user's own profile, fill gaps where replays have no rating, and add ranked games whose replays are not in the library. Records carry `source = "relic"` and are drawn distinctly (for example dashed, or with a source label) so the chart never mixes sources silently.
3. **Offline is the baseline.** With the toggle off, or with the API unreachable or changed, the parser and dashboard work exactly as they do today.

## Endpoint contracts

| Endpoint | Request params (verified) | Response fields used | Maps to |
|---|---|---|---|
| `getPersonalStat` | `title=age2`, `profile_ids=[<profile_id>]` | `leaderboardStats[].leaderboard_id`, `.rating`, `.highestrating`, `.wins`, `.losses`, `.streak`, `.lastmatchdate`; `statGroups[].members[].profile_id`, `.alias` | current-rating anchor per ladder; optional "now" point at the right edge of the sparkline |
| `getRecentMatchHistory` | `title=age2`, `profile_ids=[<profile_id>]` | `matchHistoryStats[].id`, `.startgametime`, `.completiontime`, `.matchtype_id`, `.mapname`; for the member with `profile_id == <own>`: `.oldrating`, `.newrating`, `.outcome`, `.civilization_id` | one rating record per match |
| `getLeaderBoard2` | `title=age2`, `leaderboard_id`, `start`, `count` | none | not used |

Mapping rules:

- `delta = newrating - oldrating`, computed locally.
- Keep only the member row for the user's own `profile_id`. Discard other members' ratings after mapping (see Privacy).
- `matchtype_id` is stored as-is until a verified mapping to leaderboards exists. Until then, curves are grouped by `matchtype_id`, or the user picks which ids to show.
- `startgametime` and `completiontime` are Unix seconds (UTC).
- A response whose `result.code` is not `0`, or that lacks the expected keys, is treated as an adapter failure (see Migration).

## Rate-limit handling

- The supplied ceiling is roughly 50 req/s. The client stays far below it: a token bucket of **1 request per 2 seconds** with a burst of 2 (proposed values, not measured limits).
- A normal refresh is at most two calls: one `getRecentMatchHistory` and, optionally, one `getPersonalStat`.
- On HTTP 429 or 5xx, back off exponentially with jitter, respect `Retry-After` if it is sent, and stop after a small fixed number of attempts. Then show cached data with a "last updated" note.
- No background polling. Fetch only when the user opens the dashboard with the toggle on, or presses refresh, and never more often than the cache TTL.
- If batching several profiles in one call turns out to be supported (unverified), it is still not used, because the design queries only the user's own profile.

## Caching strategy

- Store the fetched records locally, next to the local library data (`data/local/` is git-ignored and never published). In the browser, use IndexedDB, where uploads already live.
- TTL: reuse the cache without a network call if it was fetched within a proposed 15 minutes. `getPersonalStat` is served with `max-age=5`, so the server does not ask for longer caching.
- Incremental fetch: remember the highest `matchHistoryStats[].id` and the newest `completiontime` seen. After a fetch, add only matches newer than those. Because the endpoint returned the latest 100 matches in one response, gaps larger than that window may be unrecoverable (paging unverified).
- Keep the raw response out of the cache. Store only the mapped fields listed in the schema.

## Local schema

```jsonc
{
  "schema": 1,
  "profiles": {
    "2997669": {
      "alias": "kaaro",
      "records": [
        {
          "match_id": 294674221,        // Relic matchHistoryStats[].id; null for replay-only records
          "replay_slug": null,          // library slug when matched to a local replay
          "timestamp": 1708880661,      // Unix seconds, UTC (startgametime, or replay date)
          "leaderboard": 27,            // Relic leaderboard_id, or matchtype_id until mapped; null if unknown
          "old_rating": 1062,           // null if unknown
          "new_rating": 1056,           // the rating after the game; for replay records, the embedded rating
          "delta": -6,
          "source": "relic",            // "replay" | "relic"
          "fetched_at": 1797337200      // Unix seconds when this record was written
        }
      ],
      "sync": {"last_match_id": 0, "last_completion": 0, "last_fetch": 0, "adapter": 1}
    }
  }
}
```

Reconciliation and dedupe:

1. Replay records win. If a replay carries a rating, its record is kept and any Relic record for the same game only confirms it.
2. Matching a replay to a Relic match: there is no Relic match id in the replay today, so match on the user's `profile_id`, the opponent's `profile_id` (replays record it when present), and a start time within a tolerance window. The tolerance is to be chosen after testing, because the library date comes from the file's modified time. A match is accepted only if exactly one candidate falls in the window. Otherwise the records stay separate and are flagged.
3. Relic records dedupe on `(profile_id, match_id)`.
4. Replay records without a Relic counterpart dedupe on `replay_slug`.
5. Conflicts (both sources give a rating for the same game and they differ) keep the replay value and log the difference locally for inspection.

## Browser concerns: CORS

Checked on 2026-12-15: none of the three GET responses, and not the `OPTIONS` preflight, included an `Access-Control-Allow-Origin` header (nor any other `Access-Control-*` header), even when the request carried `Origin: https://karx.github.io`. A page served from GitHub Pages or from the local server on another origin therefore **cannot read these responses with `fetch`**. Browsers block it under CORS.

Ways around it, each with a cost:

- **Local server proxy (preferred if approved):** the npm app's Node server (`lib/server.js`) fetches from Relic and serves the mapped result to the page on the same origin. No new infrastructure, but it works only when running locally with `npm run start` / `npx aoe2-hawkeye`, not on the public Pages site or from `file://`.
- **Hosted proxy:** needed for the public site. This adds infrastructure to run and maintain, and it becomes another party that sees the queried profile ids.
- Python tools could fetch server-side during ingest with no CORS issue, but that still adds an outbound request to the pipeline.

## Privacy

- The API needs no auth, so **anyone can query any profile by profile id**. Replays already carry opponents' profile ids, so this is easy to do by accident.
- Query only the user's own profile id. Never fetch opponents' histories.
- `getRecentMatchHistory` returns every participant's ratings and a `profiles` list. Keep only the user's own member row and drop the rest before writing the cache. Do not store or show other players' ratings, aliases or countries from the API.
- Opt-in toggle, off by default, with plain wording that turning it on contacts Relic's servers with the user's profile id.
- No telemetry. Nothing is sent anywhere except the Relic request itself, and only when opted in.
- Rating data stays local (`data/local/` or IndexedDB) and is never written into published match files, share cards or share text. Ratings are result-adjacent, so any display of them follows the spoiler wall rules.

## Migration path & resilience

- **Feature flag:** `ratingSource.relic = false` by default. The flag lives in local settings.
- **Offline first:** every chart renders from local records (replay records, plus cached Relic records if any). A failed fetch never blocks the page.
- **Versioned adapter:** one module maps API responses to schema `1` and checks `result.code` and the required keys. If a field is missing or renamed, the adapter marks the source unavailable, keeps the cached records, and the chart falls back to replay-only. It does not guess.
- **Kill switch:** a single setting (and a build-time constant) disables all Relic requests, for example if the API starts refusing clients or its terms change.
- **Removal:** because Relic records are tagged `source = "relic"`, turning the feature off or deleting them leaves replay records untouched.

## Alternatives Considered

1. **Replay-only (current decision).** No external dependency, works offline, and matches the 2026-12-15 decision. The sparkline exists only if the replay embeds a rating. If it doesn't, the left rail shows no rating curve.
2. **Derived estimated rating, clearly labelled.** Compute an Elo-style estimate from outcomes in the library, starting from a fixed seed. It needs no new data, but it is **not** the real rating. It would have to be labelled "estimated" everywhere and never shown as ELO. It also depends on which games are in the library.
3. **Hybrid with opt-in Relic fallback (this proposal).** Real per-game deltas for ranked games, at the cost of an external, unofficial dependency and a proxy for browser use.
4. **Third-party stats sites.** Ruled out by Kartik on 2026-12-15. Not considered further.

## Open Questions for Kartik

1. Does the separate probe find a rating-at-match-time field in your DE replays? If yes, is the Relic fallback still wanted?
2. If the replay field is missing, do you approve an external dependency on Relic's API at all, given the 2026-12-15 parser-native decision?
3. If approved, is a local-server-only proxy acceptable, leaving the public Pages site replay-only? Or would you want a hosted proxy?
4. The sample shows some custom-lobby games in `getRecentMatchHistory`. Should coverage be checked on more of your games before deciding?
5. Is a derived, clearly labelled estimated rating acceptable as a fallback instead, or in addition?
6. Should the sparkline show one curve per ladder? If so, how should `matchtype_id` be mapped to ladders (currently unverified)?
