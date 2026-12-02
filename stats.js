// Session Stats: your WvW kills, deaths, KDR and rank as "this session | lifetime".
// The GW2 API gives the lifetime numbers once a minute; your kills and deaths in the fight feed
// count on top of them straight away, until the API catches up.
"use strict";

const ss = window.sessionStats;
const tally = window.sessionTally;
const grid = document.getElementById("grid");
const ago = document.getElementById("ago");
const note = document.getElementById("note");
const API = "https://api.guildwars2.com/v2/";
const POLL_MS = 60 * 1000;
const SAVE_MS = 2000;

const ICONS = {
  kills: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l10 10M11.5 16.5l5-5M14 14l5 5M20 4L10 14M7.5 11.5l5 5M10 14l-5 5"/></svg>',
  deaths: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a8 8 0 0 0-8 8c0 2.6 1.3 4.6 3 5.8V19a1 1 0 0 0 1 1h1v2h2v-2h2v2h2v-2h1a1 1 0 0 0 1-1v-3.2c1.7-1.2 3-3.2 3-5.8a8 8 0 0 0-8-8zM8.5 13a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>',
  kdr: "K/D",
  rank: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path d="M8 10l4 3 4-3M8 14l4 3 4-3"/></svg>',
};
const NAMES = {kills: "Kills", deaths: "Deaths", kdr: "Kills per death", rank: "WvW rank"};

let state = ss.empty();
let startOver = true;
let loaded = false, saveTimer = null;
// The fight feed, folded twice: kills only count in WvW (like the game's), deaths anywhere.
let wvw = tally.empty(), all = tally.empty();
let seen = null;  // kills and deaths in the fight feed so far; null until the first update

function whole(n) {
  return n === null ? "–" : Math.round(n).toLocaleString("en-US");
}

function two(n) {
  return n === null ? "–" : n.toFixed(2);
}

function row(key, fmt, v) {
  const name = NAMES[key];
  return `<div class="ic" title="${name}">${ICONS[key]}</div>` +
    `<div class="a" title="${name} this session">${fmt(v.session)}</div><div class="sep">|</div>` +
    `<div class="b" title="${name}, lifetime">${fmt(v.lifetime)}</div>`;
}

function render() {
  const v = ss.view(state, Date.now());
  grid.innerHTML = row("kills", whole, v.kills) + row("deaths", whole, v.deaths) +
    row("kdr", two, v.kdr) + row("rank", whole, v.rank);
  tick();
}

function tick() {
  if (state.updated === null) {
    ago.textContent = "Waiting for the GW2 API";
    return;
  }
  const s = Math.max(0, Math.round((Date.now() - state.updated) / 1000));
  const when = s < 60 ? s + "s" : s < 3600 ? Math.floor(s / 60) + "m" : Math.floor(s / 3600) + "h";
  ago.textContent = "Last updated " + when + " ago";
}

function showNote(text) {
  note.textContent = text || "";
  note.hidden = !text;
}

function save(now) {
  clearTimeout(saveTimer);
  const doSave = () => {
    saveTimer = null;
    axidps.settings.set({...axidps.settings.get(), session: state});
  };
  if (now) doSave(); else saveTimer = setTimeout(doSave, SAVE_MS);
}

async function getJson(path, token) {
  const r = await fetch(API + path + (path.includes("?") ? "&" : "?") + "access_token=" + token);
  if (!r.ok) throw new Error(path + ": " + r.status);
  return r.json();
}

async function poll() {
  if (!loaded) return;
  if (typeof axidps.gw2api !== "object") return showNote("Needs axidps 1.0.7 or later.");
  let t;
  try {
    t = await axidps.gw2api.token();
  } catch (e) {
    return showNote("Couldn't get a GW2 API token.");
  }
  if (!t || !t.token) return showNote("Save a GW2 API key in the hub (Options → GW2 API key).");
  const [account, achievements, characters] = await Promise.allSettled([
    getJson("account", t.token),
    getJson("account/achievements?ids=283", t.token),
    getJson("characters?ids=all", t.token),
  ]).then(rs => rs.map(r => r.status === "fulfilled" ? r.value : null));
  // The achievements endpoint answers 404 when none of the ids has progress yet.
  const life = ss.lifetime(account, achievements, characters);
  if (life.kills === null && life.deaths === null && life.rank === null) {
    return showNote("The GW2 API didn't answer; trying again in a minute.");
  }
  const missing = [];
  if (life.rank === null) missing.push("account and progression");
  if (life.deaths === null) missing.push("characters");
  showNote(missing.length ? "Your API key needs the " + missing.join(" and ") + " permissions for every row." : "");
  state = ss.fromApi(state, life, Date.now(), {startOver});
  save(true);
  render();
}

function onFight(f) {
  const now = Date.now();
  wvw = tally.fold(wvw, f, {wvwOnly: true, now});
  all = tally.fold(all, f, {wvwOnly: false, now});
  const counts = {kills: tally.totals(wvw).kills, deaths: tally.totals(all).deaths};
  // The first update may be a fight already under way when the window opened: start from it.
  if (seen) {
    const before = state;
    for (const k of ["kills", "deaths"]) state = ss.fromFight(state, k, counts[k] - seen[k], now);
    if (state !== before) {
      save(false);
      render();
    }
  }
  seen = counts;
}

axidps.on("settings", s => {
  startOver = s["start-over"] !== false;
  if (loaded) return;
  loaded = true;
  state = ss.revive(s.session);
  if (startOver && ss.stale(state, Date.now())) state = ss.empty();
  render();
  poll();
});

axidps.on("fight", f => {
  if (loaded) onFight(f);
});

document.getElementById("reset").addEventListener("click", () => {
  state = ss.reset(state, Date.now());
  save(true);
  render();
});

render();
setInterval(poll, POLL_MS);
// Live counts the API never confirmed drop off after a while; keep the numbers and the clock current.
setInterval(render, 1000);
