const test = require("node:test");
const assert = require("node:assert");
const t = require("./tally.js");

const MIN = 60 * 1000;
const me = (o = {}) => ({me: true, kills: 0, damage: 0, deaths: 0, taken: 0, downs: 0, downed: 0, ...o});
// A fight feed written at `at` for a fight that started at `start`.
const feed = (start, at, row = me(), o = {}) => ({
  state: "fight", cleared: false, past: null, t: at,
  fight: {duration_ms: at - start, map: 38, name: "EBG: Stonemist Castle"},
  players: [{me: false, kills: 99, damage: 9999}, row], ...o,
});
const opts = (now, wvwOnly = true) => ({wvwOnly, now});

test("ignores_past_cleared_idle_and_no_me", () => {
  const s = t.empty();
  const T = 1_000_000;
  assert.strictEqual(t.fold(s, null, opts(T)), s);
  assert.strictEqual(t.fold(s, feed(T, T + 5000, me({kills: 3}), {past: 20261128194623}), opts(T)), s);
  assert.strictEqual(t.fold(s, {state: "last", cleared: true, past: null, t: T, fight: {duration_ms: 0}, players: []}, opts(T)), s);
  assert.strictEqual(t.fold(s, feed(T, T + 5000, me(), {state: "idle"}), opts(T)), s);
  assert.strictEqual(t.fold(s, {...feed(T, T + 5000), players: [{me: false, kills: 4}]}, opts(T)), s);
});

test("same_start_overwrites_live", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 10_000, me({kills: 2, damage: 500})), opts(T + 10_000));
  // The start estimate jitters a little between writes; a reload replays the same fight.
  s = t.fold(s, feed(T + 1200, T + 30_000, me({kills: 5, damage: 1500})), opts(T + 30_000));
  s = t.fold(s, feed(T + 800, T + 31_000, me({kills: 5, damage: 1500}), {state: "last"}), opts(T + 31_000));
  const x = t.totals(s);
  assert.strictEqual(x.kills, 5);
  assert.strictEqual(x.damage, 1500);
  assert.strictEqual(x.fights, 1);
  assert.strictEqual(s.updated, T + 31_000);
});

test("new_start_commits_previous", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 20_000, me({kills: 4, deaths: 1, downs: 6, downed: 2, taken: 100})), opts(T + 20_000));
  s = t.fold(s, feed(T + 60_000, T + 70_000, me({kills: 1, damage: 50})), opts(T + 70_000));
  const x = t.totals(s);
  assert.deepStrictEqual(
    {kills: x.kills, deaths: x.deaths, downs: x.downs, downed: x.downed, taken: x.taken, damage: x.damage, fights: x.fights},
    {kills: 5, deaths: 1, downs: 6, downed: 2, taken: 100, damage: 50, fights: 2});
  assert.strictEqual(s.committed.kills, 4);
});

test("wvw_only_skips_unnamed_fights", () => {
  const T = 1_000_000;
  const pve = feed(T, T + 5000, me({kills: 3}));
  pve.fight.name = null;
  const s = t.empty();
  assert.strictEqual(t.fold(s, pve, opts(T + 5000, true)), s);
});

test("wvw_off_counts_them", () => {
  const T = 1_000_000;
  const pve = feed(T, T + 5000, me({kills: 3}));
  pve.fight.name = null;
  assert.strictEqual(t.totals(t.fold(t.empty(), pve, opts(T + 5000, false))).kills, 3);
});

test("totals_divide_safely", () => {
  assert.deepStrictEqual([t.totals(t.empty()).kd, t.totals(t.empty()).ratio], [0, 0]);
  const T = 1_000_000;
  const x = t.totals(t.fold(t.empty(), feed(T, T + 5000, me({kills: 7, damage: 900})), opts(T + 5000)));
  assert.strictEqual(x.kd, 7);
  assert.strictEqual(x.ratio, 900);
  const y = t.totals(t.fold(t.empty(), feed(T, T + 5000, me({kills: 519, deaths: 16, damage: 476815, taken: 24608})), opts(T + 5000)));
  assert.strictEqual(y.kd.toFixed(2), "32.44");
  assert.strictEqual(y.ratio.toFixed(2), "19.38");
});

test("gap_starts_over", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 5000, me({kills: 9})), opts(T + 5000));
  const later = T + 5000 + 31 * MIN;
  s = t.fold(s, feed(later - 2000, later, me({kills: 1})), {...opts(later), startOver: true});
  assert.strictEqual(t.totals(s).kills, 1);
  assert.strictEqual(t.totals(s).fights, 1);
});

test("gap_kept_when_start_over_off", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 5000, me({kills: 9})), opts(T + 5000));
  const later = T + 5000 + 31 * MIN;
  s = t.fold(s, feed(later - 2000, later, me({kills: 1})), {...opts(later), startOver: false});
  assert.strictEqual(t.totals(s).kills, 10);
});

test("stale_after_30_min", () => {
  const s = {...t.empty(), updated: 0};
  assert.strictEqual(t.stale(s, 30 * MIN), false);
  assert.strictEqual(t.stale(s, 30 * MIN + 1), true);
  assert.strictEqual(t.stale(t.empty(), 99 * MIN), false);
});

test("revive_tolerates_bad_saved_state", () => {
  assert.deepStrictEqual(t.revive(undefined), t.empty());
  assert.deepStrictEqual(t.revive({committed: {kills: "x"}, live: 5}), t.empty());
  const ok = t.fold(t.empty(), feed(0, 5000, me({kills: 2})), opts(5000));
  assert.deepStrictEqual(t.revive(JSON.parse(JSON.stringify(ok))), ok);
});

test("ended_fight_rewritten_later_is_same_fight", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 40_000, me({kills: 3})), opts(T + 40_000));
  // Ended at 40 s; core keeps writing it for minutes with the same duration and a later time.
  for (const at of [T + 41_000, T + 120_000, T + 600_000]) {
    const f = feed(T, T + 40_000, me({kills: 3}), {state: "last", t: at});
    s = t.fold(s, f, opts(at));
  }
  assert.strictEqual(t.totals(s).kills, 3);
  assert.strictEqual(t.totals(s).fights, 1);
});

test("fight_after_an_ended_one_is_new", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 40_000, me({kills: 3}), {state: "last"}), opts(T + 40_000));
  s = t.fold(s, feed(T + 50_000, T + 52_000, me({kills: 1})), opts(T + 52_000));
  assert.strictEqual(t.totals(s).kills, 4);
  assert.strictEqual(t.totals(s).fights, 2);
});

test("ended_fight_of_another_length_is_new", () => {
  // The window was closed through a whole fight and opens on its end.
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 40_000, me({kills: 3}), {state: "last"}), opts(T + 40_000));
  s = t.fold(s, feed(T + 100_000, T + 130_000, me({kills: 2}), {state: "last"}), opts(T + 130_000));
  assert.strictEqual(t.totals(s).kills, 5);
});

test("running_fight_whose_time_went_back_is_new", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 40_000, me({kills: 3})), opts(T + 40_000));
  s = t.fold(s, feed(T + 39_000, T + 42_000, me({kills: 1})), opts(T + 42_000));
  assert.strictEqual(t.totals(s).kills, 4);
});

test("end_that_trims_the_tail_is_same_fight", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T, T + 50_000, me({kills: 3})), opts(T + 50_000));
  // Core ends it at the last hit, 8 s before the last running write.
  s = t.fold(s, feed(T, T + 42_000, me({kills: 3}), {state: "last", t: T + 51_000}), opts(T + 51_000));
  s = t.fold(s, feed(T, T + 42_000, me({kills: 3}), {state: "last", t: T + 300_000}), opts(T + 300_000));
  assert.strictEqual(t.totals(s).kills, 3);
  assert.strictEqual(t.totals(s).fights, 1);
});

test("reset_counts_only_what_comes_after", () => {
  const T = 1_000_000;
  let s = t.fold(t.empty(), feed(T - 90_000, T - 80_000, me({kills: 9})), opts(T - 80_000));
  s = t.fold(s, feed(T, T + 20_000, me({kills: 4, damage: 1000})), opts(T + 20_000));
  s = t.reset(s);
  assert.strictEqual(t.totals(s).kills, 0);
  // The same fight goes on and ends; only the part after the reset counts.
  s = t.fold(s, feed(T, T + 30_000, me({kills: 6, damage: 1500})), opts(T + 30_000));
  s = t.fold(s, feed(T, T + 30_000, me({kills: 6, damage: 1500}), {state: "last", t: T + 90_000}), opts(T + 90_000));
  assert.deepStrictEqual([t.totals(s).kills, t.totals(s).damage, t.totals(s).fights], [2, 500, 0]);
  s = t.fold(s, feed(T + 200_000, T + 210_000, me({kills: 1})), opts(T + 210_000));
  assert.deepStrictEqual([t.totals(s).kills, t.totals(s).fights], [3, 1]);
  assert.deepStrictEqual(t.revive(JSON.parse(JSON.stringify(s))), s);
});
