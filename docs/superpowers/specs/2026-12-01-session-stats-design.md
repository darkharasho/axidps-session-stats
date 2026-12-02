# Session Stats: design

## Intent
A live window that keeps a running total of your own WvW stats across fights, in the style of a
small two-column card: kills | damage dealt, deaths | damage taken, K/D | damage ratio,
downs | times downed, with "Last updated Xs ago". Inspired by what players get from the Nexus
WvW Fight Analysis addon (MIT), without its per-team breakdown (Team Breakdown already covers
counts). Clean build: nothing is copied from the addon.

## Goals
- Your numbers only (the `me: true` row of the `fight` feed), summed over a session.
- Live: the fight in progress counts as it happens, on top of finished fights.
- Each fight counted once, across reloads too.

## Non-goals / anti-goals
- No per-team split, no squad totals, no history list.
- No deeper permission: needing verification would be a failure.

## Approaches
- **`fight` feed, your row (picked):** basic permission, live, every number is already there.
- `combat` stream: deeper permission, only adds a per-team split we don't want.
- Parsing saved logs (`logs`): deeper, and updates only after a fight ends, so not live.

## Design
- Plugin `darkharasho.session-stats`, repo `axidps-session-stats`, one window `stats`.
- Tally: `committed` (finished fights summed) + `live` `{start, stats}` (the current fight).
  A fight's start is `t - fight.duration_ms`; an update whose start is within 5 s of `live.start`
  is the same fight and overwrites `live`; a different start commits `live` and begins anew.
  Both are saved with `axidps.settings`, so a reload neither loses nor double counts.
- Ignored updates: `past` not null (looking back at an old fight), `cleared`, `state` `idle`,
  no `me` row, and with "Count WvW fights only" on, `fight.name` null (the feed names only WvW
  fights).
- Totals shown: kills, damage, deaths, taken, downs, downed; K/D = kills / max(deaths, 1),
  damage ratio = damage / max(taken, 1), two decimals. "Last updated" from the last counted update.
- Reset button in the window (clears both). Settings: "Count WvW fights only" (on) and
  "Start over after 30 min without a fight" (on): when a counted update arrives (or the window
  loads) and the last counted update is more than 30 minutes old, the totals start from zero.
  The SDK has no "axidps started" signal, so a break in play is the session boundary.
- Theme variables only, `axidps.fmt` for numbers, `node --test` for the tally module.

## Calls made by the builder (not discussed)
- Session boundary is a 30-minute break in counted fights (no axidps start signal exists).
- Row icons are inline SVG.
