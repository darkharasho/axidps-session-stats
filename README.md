# Session Stats

An [axidps](https://github.com/darkharasho/axidps) plugin that shows your WvW kills, deaths, KDR and
rank, each as **this session | lifetime**, and keeps them live while you fight.

## What it shows

One small window, one stat per row:

| Row | Left | Right |
| --- | --- | --- |
| Swords | Kills this session | Lifetime kills |
| Skull | Deaths this session | Lifetime deaths |
| K/D | Kills per death this session | Lifetime kills per death |
| Shield | WvW ranks gained this session | Your WvW rank |

The lifetime numbers come from the GW2 API, read once a minute; the header says when it last
answered ("Last updated 12s ago"). The API only takes in new kills and deaths every few minutes,
so in between, your killing blows and deaths from the live meter count straight away. When the
API's number goes up, it takes over from the live counts it covers. The game also credits you for
kills you helped with, so the number can jump past the live count when the API catches up. A live
count the API hasn't confirmed after 10 minutes is dropped. WvW rank only changes with the API.

Kills count on WvW maps only, like the game's own count (the Realm Avenger achievement); deaths
count everywhere, as the API adds up all your characters' deaths.

**Reset** starts the session over from the numbers shown now.

## Options (the cog in the hub)

- **Start a new session after 30 min away** (on): when the GW2 API hasn't been read for that long
  (axidps was closed), the next read begins a new session. Turn it off to keep adding up until you
  press Reset.

## Setup

Save a GW2 API key in the hub (Options → GW2 API key) with the **account**, **progression** and
**characters** permissions. The window says so if the key is missing or lacks one.

## Permissions

- `gw2api`, with the GW2 API permissions `account`, `progression` and `characters`: a short-lived
  token made from your key (the plugin never sees the key itself). Used to read your WvW rank
  (`/v2/account`), your kills (`/v2/account/achievements?ids=283`) and your characters' deaths
  (`/v2/characters?ids=all`), nothing else.
- Network: `api.guildwars2.com` only, for those three reads.
- `fight`, the live meter feed, read for your own row only: your kills and deaths between API
  reads.

Nothing leaves your machine except those GW2 API requests; the session is kept in the window's
settings.

## Developing

`node --test` runs the tests of `session.js` (session and lifetime numbers) and `tally.js` (the
fight feed's running totals).
