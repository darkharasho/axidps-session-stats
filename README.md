# Session Stats

An [axidps](https://github.com/darkharasho/axidps) plugin that shows your WvW, PvP and wallet stats,
each as **this session | lifetime**, and keeps them live while you fight. You pick which rows show.

## What it shows

One small window, one stat per row: on the left what changed this session, on the right the
lifetime number. Out of the box it shows the first four; the rest you turn on in the options.

| Stat | Right column | Read from (API key permission) |
| --- | --- | --- |
| Kills (WvW) | Lifetime kills | `/v2/account/achievements` (progression) |
| Deaths | All your characters' deaths | `/v2/characters` (characters) |
| K/D | Kills per death | worked out from the two above |
| WvW rank | Your WvW rank | `/v2/account` (account) |
| WvW objectives captured | Lifetime captures | `/v2/account/achievements` (progression) |
| Supply spent on repairs | Lifetime supply | `/v2/account/achievements` (progression) |
| Supply caravans killed | Lifetime caravans | `/v2/account/achievements` (progression) |
| PvP rank | Your PvP rank, counting rollovers | `/v2/pvp/stats` (pvp) |
| PvP wins | Lifetime wins | `/v2/pvp/stats` (pvp) |
| Gold | What's in your wallet | `/v2/account/wallet` (wallet) |
| Karma, Laurels, Badges of Honor, Skirmish claim tickets, Fractal relics | What's in your wallet | `/v2/account/wallet` (wallet) |

Wallet rows can go below zero this session when you spend more than you earn.

The lifetime numbers come from the GW2 API, read once a minute; the header says when it last
answered ("Last updated 12s ago"). The API only takes in new kills and deaths every few minutes,
so in between, your kills and deaths count live. A kill counts the way the game credits it: an
enemy player you or your pets hurt in the last two minutes dies, whoever landed the killing blow.
Deaths come from the live meter. When the API's number goes up, it takes over from the live counts
it covers, so the two can differ a little (the game may skip a kill you barely touched, or credit
one you helped with in another way). A live count the API hasn't confirmed after 10 minutes is
dropped. WvW rank only changes with the API.

Kills count on WvW maps only, like the game's own count (the Realm Avenger achievement); deaths
count everywhere, as the API adds up all your characters' deaths.

**Reset** starts the session over from the numbers shown now.

## Options (the cog in the hub)

- **Show …**: one switch per stat. The rows show in the order of the table above (WvW, then PvP,
  then the wallet). Kills, Deaths, K/D and WvW rank are on to start with, the rest off. A stat you
  turn on mid-session starts counting from its first read.
- **Start a new session after 30 min away** (on): when the GW2 API hasn't been read for that long
  (axidps was closed), the next read begins a new session. Turn it off to keep adding up until you
  press Reset.

## Setup

Save a GW2 API key in the hub (Options → GW2 API key) with the **account**, **progression** and
**characters** permissions, plus **wallet** for the wallet rows and **pvp** for the PvP rows. The
window says so if the key is missing or lacks one that a row you picked needs.

## Permissions

- `gw2api`, with the GW2 API permissions `account`, `progression`, `characters`, `wallet` and
  `pvp`: a short-lived token made from your key (the plugin never sees the key itself). Used only
  for the reads in the table above, and only those the rows you picked need.
- Network: `api.guildwars2.com` only, for those reads.
- `fight`, the live meter feed, read for your own row only: your deaths between API reads, and
  whether the fight is on a WvW map.
- `combat` (needs verification), the combat events around you: used only to see which enemy
  players you and your pets hurt and when they die, for live kill credit. Nothing from it is kept
  or sent anywhere. On an axidps without the combat feed, live kills fall back to your killing
  blows from the meter.

Nothing leaves your machine except those GW2 API requests; the session is kept in the window's
settings.

## Developing

`node --test` runs the tests of `catalog.js` (the stats, their API reads and the row picker),
`session.js` (session and lifetime numbers), `tally.js` (the fight feed's running totals) and
`credit.js` (kill credit from the combat feed).
`node dev/preview.js` writes `dev/preview.html` for a look in a browser (`#all` shows more rows).
