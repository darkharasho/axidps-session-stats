const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const c = require("./catalog.js");

test("catalogue_has_unique_keys_and_known_reads", () => {
  const keys = c.STATS.map(s => s.key);
  assert.strictEqual(new Set(keys).size, keys.length);
  // The hub takes at most 16 settings per window, and one is "start over".
  assert.ok(c.STATS.length <= 15);
  for (const s of c.STATS) {
    assert.ok(/^[a-z0-9-]+$/.test(s.key), s.key);
    assert.ok(s.name.length > 0 && s.icon.length > 0, s.key);
    if (!s.derived) assert.ok(["account", "achievements", "characters", "wallet", "pvp"].includes(s.read), s.key);
  }
});

test("default_rows_are_the_first_four", () => {
  assert.deepStrictEqual(c.chosen({}), ["kills", "deaths", "kdr", "rank"]);
  assert.deepStrictEqual(c.chosen(undefined), ["kills", "deaths", "kdr", "rank"]);
});

test("chosen_follows_the_toggles_in_catalogue_order", () => {
  const s = {"show-gold": true, "show-deaths": false, "show-kdr": false, "show-rank": false, "show-pvp-wins": true};
  assert.deepStrictEqual(c.chosen(s), ["kills", "pvp-wins", "gold"]);
  // All off shows nothing.
  const off = {};
  for (const st of c.STATS) off["show-" + st.key] = false;
  assert.deepStrictEqual(c.chosen(off), []);
  // Junk values fall back to the default.
  assert.deepStrictEqual(c.chosen({"show-kills": "x", "show-gold": 1}), ["kills", "deaths", "kdr", "rank"]);
});

test("catalogue_goes_wvw_then_pvp_then_wallet", () => {
  const group = s => s.read === "wallet" ? 2 : s.read === "pvp" ? 1 : 0;
  const g = c.STATS.map(group);
  assert.deepStrictEqual(g, [...g].sort());
});

test("reads_cover_what_the_chosen_stats_need", () => {
  const r = c.reads(["kdr", "gold"]);
  assert.deepStrictEqual(Object.keys(r).sort(), ["achievements", "characters", "wallet"]);
  assert.strictEqual(r.achievements, "account/achievements?ids=283");
  assert.strictEqual(r.wallet, "account/wallet");
  const all = c.reads(c.STATS.map(s => s.key));
  assert.deepStrictEqual(Object.keys(all).sort(), ["account", "achievements", "characters", "pvp", "wallet"]);
  assert.ok(all.achievements.startsWith("account/achievements?ids=283,"));
  assert.deepStrictEqual(c.reads(["rank"]), {account: "account"});
});

test("scopes_name_the_gw2_api_permissions_needed", () => {
  assert.deepStrictEqual(c.scopes(["kills", "deaths", "kdr", "rank"]), ["account", "progression", "characters"]);
  assert.deepStrictEqual(c.scopes(["gold", "pvp-rank"]), ["account", "wallet", "pvp"]);
});

test("manifest_matches_the_catalogue", () => {
  const m = JSON.parse(fs.readFileSync(path.join(__dirname, "axidps-plugin.json"), "utf8"));
  const settings = m.windows[0].settings;
  assert.ok(settings.length <= 16);
  for (const s of c.STATS) {
    const e = settings.find(x => x.key === "show-" + s.key);
    assert.ok(e, "setting for " + s.key);
    assert.strictEqual(e.type, "toggle");
    assert.strictEqual(e.default, c.DEFAULT_ON.includes(s.key));
    assert.ok(e.label.length <= 60);
  }
  for (const sc of c.scopes(c.STATS.map(s => s.key))) assert.ok(m.gw2api.includes(sc), sc);
});

test("lifetime_reads_the_api_replies", () => {
  const replies = {
    account: {wvw: {rank: 42}},
    achievements: [{id: 283, current: 900}, {id: 306, current: 5000}],
    characters: [{deaths: 10}, {deaths: 5}, {}],
    wallet: [{id: 1, value: 1234567}, {id: 2, value: 800000}],
    pvp: {pvp_rank: 80, pvp_rank_rollovers: 12, aggregate: {wins: 300, losses: 250}},
  };
  const keys = ["kills", "deaths", "rank", "repairs", "objectives", "gold", "karma", "laurels", "pvp-rank", "pvp-wins"];
  const l = c.lifetime(replies, keys);
  assert.deepStrictEqual(l, {kills: 900, deaths: 15, rank: 42, repairs: 5000, objectives: 0, gold: 1234567,
    karma: 800000, laurels: 0, "pvp-rank": 92, "pvp-wins": 300});
  // The older schema keeps the rank at the top.
  assert.strictEqual(c.lifetime({account: {wvw_rank: 7}}, ["rank"]).rank, 7);
  // A reply that failed gives null for its stats only; stats not asked for are left out.
  assert.deepStrictEqual(c.lifetime({achievements: [{id: 283, current: 7}]}, ["kills", "deaths"]),
    {kills: 7, deaths: null});
});

test("formats", () => {
  assert.strictEqual(c.format("kills", 1234567), "1,234,567");
  assert.strictEqual(c.format("kdr", 1.5), "1.50");
  assert.strictEqual(c.format("gold", 1234567), "123g 45s");
  assert.strictEqual(c.format("gold", 4567), "45s 67c");
  assert.strictEqual(c.format("gold", 7), "7c");
  assert.strictEqual(c.format("gold", -20000), "−2g 0s");
  assert.strictEqual(c.format("karma", -50), "−50");
  assert.strictEqual(c.format("kills", null), "–");
});
