# Interaction notes: what Hawkeye borrows from Hacker News

Threads read on 2026-12-01 (posted July to November 2026). Scores are at the time of reading.

## Borrowed

| Thread | The idea | In Hawkeye |
|---|---|---|
| [If you're a button, you have one job](https://news.ycombinator.com/item?id=48790689) (592) | Every press counts at any speed; animation never blocks input | The boot sequence greets a tab once and is skipped on deep links. Space with a button focused toggles once; arrows on the focused slider step once; quick repeats all count (checked) |
| [On caring for user data](https://news.ycombinator.com/item?id=49867067) (384) | Software has a duty of care for what people made with it | Removing an upload offers `[ undo ]` |
| ["This message has been on the screen for almost two hours"](https://news.ycombinator.com/item?id=50680841) (331) and [CLI Guidelines](https://clig.dev/) ([thread](https://news.ycombinator.com/item?id=48881064)) | Waiting must look alive; say something at once | Upload shows a counting clock per step; the app prints "starting the parser…"; `--help` has examples |
| [Chip Tycoon](https://news.ycombinator.com/item?id=49120149), top comments (213) | "If I click stop, make it stay stopped" | Dragging the timeline pauses playback instead of fighting it |
| [Safari Adaptive Dark Mode](https://news.ycombinator.com/item?id=50358562) (520) | Declare the colour scheme so browsers leave a dark page alone | `color-scheme: dark` in meta and CSS |
| [Tooltips need a delay, then need to skip it](https://news.ycombinator.com/item?id=49436786) (232) | Hover help should wait, and stay readable | Applied narrowly: Hawkeye has no popups; a clicked ⓘ note now stays 8 s instead of vanishing on the next mouse move |

Not from a thread, added with the same round: `[ link ]` / `c` on the map copies the exact moment and layers.

## Worth borrowing later

- [The mean means nothing](https://news.ycombinator.com/item?id=49096170): show distributions, not averages. "avg actions/min" in Totals could become a spread, and villager queue gaps are better as a distribution than one count.
- Tooltip warm window (200 ms delay, 300 ms skip) if the map or flows ever get hover popups.
- [How video games inspire great UX](https://news.ycombinator.com/item?id=49777121), comments: RTS interfaces are keyboard-first. A `?` key overlay listing every shortcut would help.

## Looked at and left alone

- [No more icons in every menu](https://news.ycombinator.com/item?id=50161346) (483): already so; a few text symbols, no icon set.
- [Button Sounds](https://news.ycombinator.com/item?id=50638032) (909): sound does not fit a quiet data tool.
- [Stop making TUIs](https://news.ycombinator.com/item?id=49384210) (437): the command line only starts the app; the interface is the browser.
