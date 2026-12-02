const test = require("node:test");
const assert = require("node:assert");
const s = require("./session.js");

const MIN = 60 * 1000;
const life = (kills, deaths, rank) => ({kills, deaths, rank});
const T = 1_000_000_000;

test("first_read_is_the_baseline", () => {
  const st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  const v = s.view(st, T);
  assert.deepStrictEqual(v.kills, {session: 0, lifetime: 500});
  assert.deepStrictEqual(v.rank, {session: 0, lifetime: 10000});
  assert.deepStrictEqual(v.kdr, {session: 0, lifetime: 5});
});

test("nothing_counts_before_the_first_read", () => {
  const e = s.empty();
  const st = s.fromFight(e, "kills", 3, T);
  assert.strictEqual(st, e);
  assert.deepStrictEqual(s.view(st, T).kills, {session: null, lifetime: null});
});

test("live_counts_add_on_top", () => {
  let st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  st = s.fromFight(st, "kills", 2, T + 1000);
  st = s.fromFight(st, "deaths", 1, T + 2000);
  const v = s.view(st, T + 2000);
  assert.deepStrictEqual(v.kills, {session: 2, lifetime: 502});
  assert.deepStrictEqual(v.deaths, {session: 1, lifetime: 101});
  assert.strictEqual(v.kdr.session, 2);
  assert.strictEqual(v.kdr.lifetime.toFixed(2), "4.97");
});

test("api_rise_takes_over_the_live_counts_it_covers", () => {
  let st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  st = s.fromFight(st, "kills", 3, T + MIN);
  // The API now has 2 of them.
  st = s.fromApi(st, life(502, 100, 10000), T + 2 * MIN, {});
  assert.strictEqual(st.pending.kills.length, 1);
  assert.deepStrictEqual(s.view(st, T + 2 * MIN).kills, {session: 3, lifetime: 503});
  // Assists count in the game too, so the API can go past what was seen live.
  st = s.fromApi(st, life(510, 100, 10001), T + 3 * MIN, {});
  assert.strictEqual(st.pending.kills.length, 0);
  assert.deepStrictEqual(s.view(st, T + 3 * MIN).kills, {session: 10, lifetime: 510});
  assert.deepStrictEqual(s.view(st, T + 3 * MIN).rank, {session: 1, lifetime: 10001});
});

test("unconfirmed_live_counts_expire", () => {
  let st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  st = s.fromFight(st, "kills", 2, T + MIN);
  assert.strictEqual(s.view(st, T + MIN + s.PENDING_MS).kills.lifetime, 502);
  assert.strictEqual(s.view(st, T + MIN + s.PENDING_MS + 1).kills.lifetime, 500);
  st = s.fromApi(st, life(500, 100, 10000), T + MIN + s.PENDING_MS + 1, {});
  assert.strictEqual(st.pending.kills.length, 0);
});

test("gap_starts_over", () => {
  let st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  st = s.fromApi(st, life(520, 104, 10003), T + 10 * MIN, {});
  const later = T + 10 * MIN + 31 * MIN;
  const kept = s.fromApi(st, life(530, 105, 10004), later, {startOver: false});
  assert.strictEqual(s.view(kept, later).kills.session, 30);
  const over = s.fromApi(st, life(530, 105, 10004), later, {startOver: true});
  assert.deepStrictEqual(s.view(over, later).kills, {session: 0, lifetime: 530});
});

test("reset_starts_from_what_is_shown", () => {
  let st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  st = s.fromApi(st, life(510, 101, 10002), T + MIN, {});
  st = s.fromFight(st, "kills", 1, T + MIN);
  st = s.reset(st, T + MIN);
  assert.deepStrictEqual(s.view(st, T + MIN).kills, {session: 0, lifetime: 511});
  // The API catching up on that kill doesn't bring it back.
  st = s.fromApi(st, life(511, 101, 10002), T + 2 * MIN, {});
  assert.deepStrictEqual(s.view(st, T + 2 * MIN).kills, {session: 0, lifetime: 511});
});

test("missing_stats_fill_in_later", () => {
  // A key without the characters permission gives no deaths: KDR waits for them.
  let st = s.fromApi(s.empty(), life(500, null, 10000), T, {});
  assert.deepStrictEqual(s.view(st, T).kdr, {session: null, lifetime: null});
  st = s.fromFight(st, "deaths", 1, T);
  assert.deepStrictEqual(s.view(st, T).deaths, {session: null, lifetime: null});
  st = s.fromApi(st, life(500, 90, 10000), T + MIN, {});
  assert.deepStrictEqual(s.view(st, T + MIN).deaths, {session: 0, lifetime: 90});
});

test("revive_tolerates_bad_saved_state", () => {
  assert.deepStrictEqual(s.revive(undefined), s.empty());
  assert.deepStrictEqual(s.revive({base: {kills: "x"}, api: {}, pending: {}}), s.empty());
  let st = s.fromApi(s.empty(), life(500, 100, 10000), T, {});
  st = s.fromFight(st, "kills", 2, T + 1);
  assert.deepStrictEqual(s.revive(JSON.parse(JSON.stringify(st))), st);
});

test("currencies_can_go_down_in_a_session", () => {
  let st = s.fromApi(s.empty(), {gold: 50000, karma: 100, kills: 10}, T, {});
  st = s.fromApi(st, {gold: 30000, karma: 300, kills: 9}, T + MIN, {});
  const v = s.view(st, T + MIN);
  assert.deepStrictEqual(v.gold, {session: -20000, lifetime: 30000});
  assert.deepStrictEqual(v.karma, {session: 200, lifetime: 300});
  // Counts never go below zero.
  assert.strictEqual(v.kills.session, 0);
  // Stats never read stay unknown.
  assert.deepStrictEqual(v.laurels, {session: null, lifetime: null});
});

test("revive_keeps_a_saved_state_from_before_the_new_stats", () => {
  const old = {base: {kills: 500, deaths: 100, rank: 10000}, api: {kills: 510, deaths: 101, rank: 10000},
    pending: {kills: [T], deaths: []}, updated: T};
  const st = s.revive(old);
  assert.strictEqual(st.base.kills, 500);
  assert.strictEqual(st.api.gold, null);
  assert.deepStrictEqual(s.view(st, T).kills, {session: 11, lifetime: 511});
});
