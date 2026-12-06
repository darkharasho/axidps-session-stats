const test = require("node:test");
const assert = require("node:assert");
const c = require("./credit.js");

const AGENTS = {
  "1": {kind: "squad", name: "Me", me: true},
  "2": {kind: "squad", name: "Mate", me: false},
  "3": {kind: "npc", name: "Pet", master: 1},
  "20": {kind: "player", team: 5},
  "21": {kind: "player", team: 5},
  "30": {kind: "npc", name: "Guard"},
};
const batch = (...events) => ({events, agents: AGENTS, missed: 0});
const hit = (t, src, dst, extra) => ({t, type: "strike", src, dst, skill: 1, value: 1000, result: "normal", ...extra});
const dead = (t, src) => ({t, type: "state", src, dst: 0, state: "dead"});

function run(...batches) {
  let st = c.empty(), kills = 0;
  for (const b of batches) {
    const r = c.fold(st, b);
    st = r.state;
    kills += r.kills;
  }
  return {st, kills};
}

test("a_kill_someone_else_finished_counts_when_you_hit_them", () => {
  const {kills} = run(batch(hit(100, 1, 20), hit(200, 2, 20, {result: "kill"}), dead(210, 20)));
  assert.strictEqual(kills, 1);
});

test("one_death_counts_once", () => {
  const {kills} = run(batch(hit(100, 1, 20), hit(200, 1, 20, {result: "kill"})), batch(dead(300, 20)));
  assert.strictEqual(kills, 1);
});

test("enemies_you_never_hurt_dont_count", () => {
  const {kills} = run(batch(hit(100, 2, 21), dead(200, 21), hit(300, 1, 20, {result: "block", value: 0}), dead(400, 20)));
  assert.strictEqual(kills, 0);
});

test("pets_and_condition_ticks_tag_for_you", () => {
  const {kills} = run(batch(hit(100, 3, 20), {t: 150, type: "condi", src: 1, dst: 21, skill: 736, value: 300}, dead(200, 20), dead(250, 21)));
  assert.strictEqual(kills, 2);
});

test("npcs_dont_count", () => {
  const {kills} = run(batch(hit(100, 1, 30), dead(200, 30), hit(210, 1, 30, {result: "kill"})));
  assert.strictEqual(kills, 0);
});

test("an_old_hit_doesnt_count", () => {
  const {kills} = run(batch(hit(100, 1, 20)), batch(dead(100 + c.TAG_MS + 1, 20)));
  assert.strictEqual(kills, 0);
});

test("the_same_enemy_counts_again_after_respawning", () => {
  const {kills} = run(batch(hit(100, 1, 20), dead(200, 20)), batch(hit(5000, 1, 20), dead(6000, 20)));
  assert.strictEqual(kills, 2);
});

test("me_is_remembered_from_an_earlier_batch", () => {
  const r1 = c.fold(c.empty(), batch(hit(100, 2, 20)));
  const r2 = c.fold(r1.state, {events: [hit(200, 1, 20), dead(300, 20)], agents: {"1": {kind: "squad"}, "20": {kind: "player"}}});
  assert.strictEqual(r2.kills, 1);
});

test("bad_batches_are_ignored", () => {
  const st = c.empty();
  assert.deepStrictEqual(c.fold(st, null), {state: st, kills: 0});
  assert.deepStrictEqual(c.fold(st, {}), {state: st, kills: 0});
});
