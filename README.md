# Session Stats

An [axidps](https://github.com/darkharasho/axidps) plugin that keeps a running total of your own
WvW numbers across fights, live.

## What it shows

One small window, two numbers per row:

| Row | Left | Right |
| --- | --- | --- |
| Swords | Kills | Damage dealt |
| Skull | Deaths | Damage taken |
| K/D | Kills per death | Damage dealt per damage taken |
| Arrow | Enemies downed | Times downed |

The header says when the numbers last changed ("Last updated 6s ago"); hover it for the number
of fights counted. The fight going on now counts as it happens, on top of the fights before it,
and each fight is counted once, even if the window reloads.

**Reset** starts the totals from zero. If a fight is on, only what happens after the click counts.

## Options (the cog in the hub)

- **Count WvW fights only** (on): fights elsewhere are left out.
- **Start over after 30 min without a fight** (on): a break that long begins a new session.
  Turn it off to keep adding up until you press Reset.

Fights you look back at in the hub's fight picker never change the totals, and neither does
Clear fight.

## Permissions

Only `fight`, the live meter feed, read for your own row. No network access; the totals are kept
in the window's settings.

## Developing

`node --test` runs the tests of `tally.js`, the counting logic.
