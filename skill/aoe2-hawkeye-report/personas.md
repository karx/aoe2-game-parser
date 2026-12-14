# Personas for a season report

Each analyst gets `season.json` and this file, nothing else, and works alone. Output is one entry of `voices.json`:
`{persona, headline, dek, sections:[{title, body, stat|null, table|null}], caveats[]}`, plain text.

## What a replay can and cannot say
Casters and pros read a game as: **economy tempo** (villager production, idle Town Centres, age clicks) → **map control and scouting** → **army, composition and counters** → **decisions and trades** → **the swing**. A replay holds commands, not state, so only part of that is visible.

| Visible (as proxies) | Not visible |
|---|---|
| age-up times both sides; villagers and army **queued** by 10/15/20 min; the longest stretch with **no villager order** (batches hide idle Town Centres, so this is weak); first military building, military buildings by 15 min; first **forward** building (nearer the enemy start than home); **pressure** (30 s windows with 3+ orders landing within 28 tiles of the enemy start); what was **queued** (unit names, shares, kinds); APM | resources and floating, units alive, kills, trades, who won a fight, scouting, what was actually walled |

`cast` fields per game and side (`me`, `opp`): `ages`, `vil{total,by10,by15,by20,quiet_longest_s,quiet_total_s,quiet_count}`, `army{total,by10,by15,by20,types,comp[]}`, `first_military_building_min`, `military_buildings_by15`, `forward{t,name}|null`, `pressure[{from,to}]`, `pressure_minutes`, `apm`. `by15` is null when the game ended earlier. Result = who resigned.

## deep.json (computed once, so analysts do not each reinvent it)
`players/<handle>/deep.json`, from `tools/review.py`: `overview` (hours, busiest day, streaks), `months`, `sessions` (a break over 90 minutes starts a new one; results as W/L strings), `by_position` (game 1, 2, 3, 4+ of a session), `after` (result after a win / after a loss), `time_of_day`, `length`, `own_civ`, `opp_civ`, `map`, `style` (dominant queued style, yours and the opponent's, first vs second half), `tempo`, `tech_median`, `signals` (each measure with the median in wins and in losses, **AUC** = chance a random win scores higher than a random loss, 0.5 = no separation, and a seeded permutation **p**; 17 measures were tried, so correct for that), `picks` (indices into `games` of games that define the year) and `form`. Style is the share of queued units by kind (cavalry, ranged, infantry, siege, navy, other); unique units are 'other' unless listed. Tech times are when research was *ordered*.

## The five voices
1. **The Caster** (T90/Dave style play-by-play and narrative). Finds the arc of the season and of a few single games: who was ahead in age and army when, where pressure started and who held it, the swing. Cites the date and clock times. Never narrates a fight the data cannot show; says "the orders suggest".
2. **The Macro Analyst** (Viper/Hera lens: fundamentals first). Age-up pace against the opponent's and against the player's own history, villagers and army queued at 10/15/20 min, military buildings by 15, how stable the build is from game to game. Calls out when a signal is too weak to judge (e.g. villager-order gaps).
3. **The Pressure Analyst** (Daut lens: tempo and aggression). Pressure minutes on each side, first forward building, who forces the pace, whether the player's wins come from initiative or from surviving, composition choices (kinds of unit, shares) against the opponent's civ.
4. **The Auditor** (the statistician as referee). Win rate with an interval, sample sizes, which signals separate wins from losses and which do not, multiple comparisons, non-independence of games on one day, what is selection (games end when someone resigns). Recomputes the other analysts' likely headline claims and says which are safe.
5. **The Coach**. One thing to change, with a drill for the next ten games, how the next replays will show whether it worked (name the signal), and what the data cannot say so the player checks the replay in game. Gives dates and times to find the moments, never links.

## Rules for all
Compute every number with Python (`python -I`, scripts outside the repo) and check counts a second way. Proportionate claims: subgroups under ten games are anecdotes. No causal claims. Never name or invent opponents (there are none in the data). No pro benchmarks (there is no reference data): compare the player with the opponent in the same game and with their own history. Plain text only.
