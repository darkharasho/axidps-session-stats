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
  fmt, esc: s => String(s), window: {}, settings: {get: () => S, set: v => { S = v; }}};
const stat = (o) => Object.assign({kills: 0, damage: 0, deaths: 0, taken: 0, downs: 0, downed: 0, fights: 0}, o);
S = {"wvw-only": true, "start-over": true, tally: {
  committed: stat({kills: 503, damage: 4512300, deaths: 15, taken: 231400, downs: 611, downed: 21, fights: 23}),
  live: {start: Date.now() - 95000, duration: 95000, ended: false,
    stats: stat({kills: 16, damage: 255850, deaths: 1, taken: 14680, downs: 19, downed: 1, fights: 1})},
  updated: Date.now() - 6000}};
if (location.hash === "#thumb" || location.hash === "#window") document.documentElement.classList.add(location.hash.slice(1));
</script>`;
html = html.replace('<script src="/_sdk/axidps.js"></script>', stub)
  .replace('src="tally.js"', 'src="../tally.js"').replace('src="stats.js"', 'src="../stats.js"');
html = html.replace("<style>", `<style>:root{--bg:#1b1f27;--raise:#2a303b;--btn:#2a303b;--btn-hi:#363d4a;--line:#3a4150;--text:#d8dde6;--title:#fff;--dim:#8b93a3;--faint:#5a6272;--accent-hi:#f0b860;--rs:3px;--bw:1px;--text-scale:1}
  html{background:#14171d} body{background:var(--bg);color:var(--text);font:13px sans-serif;display:inline-block;margin:0}
  html.thumb{width:1280px;height:720px;display:flex;align-items:center;justify-content:center;background:var(--bg)}
  html.thumb body{zoom:3}
  html.window{background:var(--bg)} html.window body{zoom:2.5;padding:10px 14px}`);
fs.writeFileSync(path.join(__dirname, "preview.html"), html);
console.log("wrote dev/preview.html");
