// Writes dev/preview.html: stats.html with a stand-in SDK and a sample session, for checking the
// look outside the game and for the store images. `node dev/preview.js`, then open
// dev/preview.html (`#thumb` for the 1280x720 store thumbnail, `#window` for the store screenshot).
const fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "..");
let html = fs.readFileSync(path.join(dir, "stats.html"), "utf8");
const stub = `<script>
const H = {}; let S = {};
const fmt = n => n >= 1e6 ? (n / 1e6).toFixed(2) + "M" : n >= 1e4 ? (n / 1e3).toFixed(1) + "k" : String(Math.round(n));
window.axidps = {on(t, f) { (H[t] = H[t] || []).push(f); if (t === "settings") setTimeout(() => f(S), 0); },
  fmt, esc: s => String(s), window: {}, settings: {get: () => S, set: v => { S = v; }},
  gw2api: {token: async () => ({token: "preview", permissions: ["account", "progression", "characters", "wallet", "pvp"]})}};
// The GW2 API as it stands; window.api changes what the next read gives.
window.api = {kills: 48213, deaths: 9874, rank: 10000, objectives: 6120, gold: 4831250, badges: 18342};
window.fetch = async url => {
  const body = url.includes("achievements") ? [{id: 283, current: api.kills}, {id: 303, current: api.objectives}]
    : url.includes("characters") ? [{deaths: api.deaths - 4000}, {deaths: 4000}]
    : url.includes("wallet") ? [{id: 1, value: api.gold}, {id: 15, value: api.badges}]
    : url.includes("pvp") ? {pvp_rank: 80, pvp_rank_rollovers: 3, aggregate: {wins: 412}} : {wvw_rank: api.rank};
  return {ok: true, json: async () => body};
};
const now = Date.now();
// #all shows a longer pick: window.pick({"show-gold": true, ...}) changes it like the hub's cog would.
S = {"start-over": true, session: {base: {kills: 48086, deaths: 9860, rank: 10000, objectives: 6101, gold: 4952000, badges: 18100},
  api: {kills: 48213, deaths: 9874, rank: 10000, objectives: 6120, gold: 4831250, badges: 18342},
  pending: {kills: [], deaths: []}, updated: now - 12000}};
if (location.hash === "#all") Object.assign(S, {"show-objectives": true, "show-gold": true, "show-badges": true});
window.pick = rows => { S = {...S, ...rows}; (H.settings || []).forEach(f => f(S)); };
// A WvW fight in the feed: window.fight(kills, deaths) sends your row's counts so far.
const t0 = now;
window.fight = (kills, deaths) => (H.fight || []).forEach(f => f({state: "fight", cleared: false, past: null,
  t: Date.now(), fight: {duration_ms: Date.now() - t0, name: "EBG"}, players: [{me: true, kills, deaths}]}));
if (location.hash === "#thumb" || location.hash === "#window") document.documentElement.classList.add(location.hash.slice(1));
</script>`;
html = html.replace('<script src="/_sdk/axidps.js"></script>', stub)
  .replace('src="tally.js"', 'src="../tally.js"').replace('src="credit.js"', 'src="../credit.js"').replace('src="catalog.js"', 'src="../catalog.js"').replace('src="session.js"', 'src="../session.js"').replace('src="stats.js"', 'src="../stats.js"');
html = html.replace("<style>", `<style>:root{--bg:#1b1f27;--raise:#2a303b;--btn:#2a303b;--btn-hi:#363d4a;--line:#3a4150;--text:#d8dde6;--title:#fff;--dim:#8b93a3;--faint:#5a6272;--accent-hi:#5b6b8c;--rs:3px;--bw:1px;--text-scale:1}
  html{background:#14171d} body{background:var(--bg);color:var(--text);font:13px sans-serif;display:inline-block;margin:0}
  html.thumb{width:1280px;height:720px;display:flex;align-items:center;justify-content:center;background:var(--bg)}
  html.thumb body{zoom:3}
  html.window{background:var(--bg)} html.window body{zoom:2.5;padding:10px 14px}`);
fs.writeFileSync(path.join(__dirname, "preview.html"), html);
console.log("wrote dev/preview.html");
