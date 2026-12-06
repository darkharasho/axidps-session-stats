// Session Stats: the stats the player picked, each as "this session | lifetime".
// The GW2 API gives the lifetime numbers once a minute; your kill credit from the combat feed and
// your deaths in the fight feed count on top of them straight away, until the API catches up.
"use strict";

const ss = window.sessionStats;
const cat = window.sessionCatalog;
const tally = window.sessionTally;
const credit = window.sessionCredit;
const grid = document.getElementById("grid");
const ago = document.getElementById("ago");
const note = document.getElementById("note");
const API = "https://api.guildwars2.com/v2/";
const POLL_MS = 60 * 1000;
const SAVE_MS = 2000;

let state = ss.empty();
let startOver = true;
let shown = cat.chosen({});   // the stats picked in the hub, in row order
let rows = null;              // the cells drawn for `shown`: {key: {a, b}}
let loaded = false, saveTimer = null;
// The fight feed, folded twice: kills only count in WvW (like the game's), deaths anywhere.
let wvw = tally.empty(), all = tally.empty();
let seen = null;  // kills and deaths in the fight feed so far; null until the first update
// Kill credit comes from the combat feed when axidps has it; older ones only have killing blows.
const hasCombat = (axidps.events || []).includes("combat");
let hits = credit.empty();
let inWvw = false;  // whether the live fight is on a WvW map (the game only counts kills there)

// Draws the rows for the stats picked; only when the pick changes, so the icons stay put.
// The game's overlay draws inline SVG as a separate image, where currentColor is black, so the
// theme's text colour goes into each icon itself (and the rows are drawn again on a theme change).
function build() {
  rows = {};
  grid.textContent = "";
  const colour = getComputedStyle(grid).color || "#ccc";
  for (const key of shown) {
    const st = cat.BY_KEY[key];
    const ic = document.createElement("div");
    ic.className = "ic";
    ic.title = st.name;
    ic.innerHTML = st.icon.replace(/currentColor/g, colour);
    const a = document.createElement("div");
    a.className = "a";
    a.title = st.name + " this session";
    const sep = document.createElement("div");
    sep.className = "sep";
    sep.textContent = "|";
    const b = document.createElement("div");
    b.className = "b";
    b.title = st.name + ", lifetime";
    grid.append(ic, a, sep, b);
    rows[key] = {a, b};
  }
}

function put(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

// Updates the numbers in place.
function render() {
  if (!rows) build();
  const v = ss.view(state, Date.now());
  for (const key of shown) {
    put(rows[key].a, cat.format(key, v[key].session));
    put(rows[key].b, cat.format(key, v[key].lifetime));
  }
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

// The API marks account replies cacheable for an hour, and a token lasts an hour too, so without
// this every read in that hour could get the first one back and the numbers would stand still.
async function getJson(path, token) {
  const url = API + path + (path.includes("?") ? "&" : "?") + "access_token=" + token + "&t=" + Date.now();
  const r = await fetch(url, {cache: "no-store"});
  if (!r.ok) throw Object.assign(new Error(path + ": " + r.status), {status: r.status});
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
  if (!shown.length) return showNote("Every row is hidden: pick some with the cog on Session Stats in the hub.");
  const reads = cat.reads(shown);
  const names = Object.keys(reads);
  const got = await Promise.allSettled(names.map(n => getJson(reads[n], t.token).catch(e => {
    // The achievements endpoint answers 404 when none of the ids has progress yet.
    if (n === "achievements" && e.status === 404) return [];
    throw e;
  })));
  const replies = {};
  names.forEach((n, i) => { replies[n] = got[i].status === "fulfilled" ? got[i].value : null; });
  const life = cat.lifetime(replies, shown);
  const keys = Object.keys(life);
  if (keys.length && keys.every(k => life[k] === null)) {
    return showNote("The GW2 API didn't answer; trying again in a minute.");
  }
  // The key's permissions that the picked stats need but the token doesn't have.
  const have = Array.isArray(t.permissions) ? t.permissions : null;
  const missing = cat.scopes(shown).filter(sc => have ? !have.includes(sc)
    : cat.expand(shown).some(k => cat.BY_KEY[k].scope === sc && life[k] === null));
  showNote(missing.length ? "Your API key needs the " + missing.join(", ") + " permission" +
    (missing.length > 1 ? "s" : "") + " for every row." : "");
  state = ss.fromApi(state, life, Date.now(), {startOver});
  save(true);
  render();
}

function onFight(f) {
  const now = Date.now();
  if (f && f.past == null && (f.state === "fight" || f.state === "last")) inWvw = !!(f.fight && f.fight.name);
  wvw = tally.fold(wvw, f, {wvwOnly: true, now});
  all = tally.fold(all, f, {wvwOnly: false, now});
  const counts = {kills: tally.totals(wvw).kills, deaths: tally.totals(all).deaths};
  // The first update may be a fight already under way when the window opened: start from it.
  if (seen) {
    const before = state;
    for (const k of hasCombat ? ["deaths"] : ["kills", "deaths"]) {
      state = ss.fromFight(state, k, counts[k] - seen[k], now);
    }
    if (state !== before) {
      save(false);
      render();
    }
  }
  seen = counts;
}

axidps.on("settings", s => {
  startOver = s["start-over"] !== false;
  const pick = cat.chosen(s);
  if (pick.join() !== shown.join()) {
    const added = pick.some(k => !shown.includes(k));
    shown = pick;
    rows = null;
    render();
    // A stat just picked has no numbers yet: read the API now rather than in a minute.
    if (loaded && added) poll();
  }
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

// The game credits a kill to everyone who hurt the enemy, so count those, not only killing blows.
axidps.on("combat", b => {
  const r = credit.fold(hits, b);
  hits = r.state;
  if (!loaded || !inWvw || !r.kills) return;
  const before = state;
  state = ss.fromFight(state, "kills", r.kills, Date.now());
  if (state !== before) {
    save(false);
    render();
  }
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

// A new theme or text colour: draw the icons again in it, once the page has the new colours.
axidps.on("look", () => setTimeout(() => { if (rows) { rows = null; render(); } }, 0));
