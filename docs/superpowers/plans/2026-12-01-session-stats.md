# Session Stats Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An axidps plugin window with your running WvW totals across fights, updated live.
**Architecture:** A pure tally module (`tally.js`, node-tested) folds `fight` feed updates into
saved state; `stats.html` renders it and saves via `axidps.settings`.
**Tech Stack:** plain HTML/JS, axidps SDK, `node --test`.
**Spec:** `docs/superpowers/specs/2026-12-01-session-stats-design.md`

## Global Constraints
- Permissions: `["fight"]` only. Plugin id `darkharasho.session-stats`, version `0.1.0`, `"api": 1`.
- Same fight = start (`t - fight.duration_ms`) within 5000 ms. Session gap = 30 min (1 800 000 ms).
- No author real name anywhere; author `darkharasho`. MIT licence.

## Review Focus
- A reload mid-fight must not double count (same start → overwrite live).
- Opening a past fight in the hub (`past` non-null) must not touch totals.
- Clear fight (`cleared: true`, no players) must not zero or commit anything.
- Damage ratio / K/D with zero deaths/taken must not be Infinity/NaN.
- A non-WvW fight with "WvW only" on is ignored; with it off it counts.

---

### Task 1: tally module
**Files:** Create `tally.js`, `tally.test.js`, `package.json` (`{"private":true,"scripts":{"test":"node --test"}}`)

**Interfaces — Produces** (`window.sessionTally` in a page, `module.exports` under node):
- `empty() -> State` where `State = {committed: Stats, live: {start, stats} | null, updated: number | null}`,
  `Stats = {kills, damage, deaths, taken, downs, downed, fights}` (all numbers).
- `fold(state, feed, {wvwOnly: bool, now: ms}) -> State` (pure, returns same object if ignored).
- `totals(state) -> Stats & {kd, ratio}` (`kd = kills / max(deaths,1)`, `ratio = damage / max(taken,1)`).
- `stale(state, now) -> bool` true when `updated` is more than 30 min before `now`.

- [ ] Step 1: tests `ignores_past_cleared_idle_and_no_me`, `same_start_overwrites_live`,
  `new_start_commits_previous`, `wvw_only_skips_unnamed_fights`, `wvw_off_counts_them`,
  `totals_divide_safely` (0 deaths, 0 taken → kd = kills, ratio = damage), `gap_starts_over`
  (fold with `updated` 31 min old resets committed before counting), `stale_after_30_min`.
- [ ] Step 2: `node --test` fails. Step 3: implement. Step 4: passes. Step 5: commit.

### Task 2: window, manifest, README
**Files:** `axidps-plugin.json`, `stats.html`, `stats.js`, `README.md`, `LICENSE`, `.github/workflows/release.yml` (copy from team-breakdown if present)
- Manifest window `stats` "Session Stats", icon `activity`, `open: true`, `place: beside-meter`;
  settings `wvw-only` toggle "Count WvW fights only" (true), `start-over` toggle
  "Start over after 30 min without a fight" (true).
- Window: header "Last updated Xs ago" (1 s timer; "No fights yet" when `updated` null),
  four rows: Kills|Damage, Deaths|Taken, K/D|Dmg ratio, Downs|Downed, each with inline SVG icon
  and title tooltips; Reset button. State saved under key `tally` keeping cog keys.
- [ ] `axidps plugin check` prints `ok: darkharasho.session-stats 0.1.0`; preview renders with
  demo fight and frost theme, no console errors. Commit.
