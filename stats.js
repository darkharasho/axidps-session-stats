// Session Stats: your totals over the session, the running fight included.
"use strict";

const tally = window.sessionTally;
const grid = document.getElementById("grid");
const ago = document.getElementById("ago");
const SAVE_MS = 2000;

const ICONS = {
  kills: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l10 10M4 4h4M4 4v4M20 4L10 14M20 4h-4M20 4v4M7 17l-3 3M17 17l3 3M8 13l3 3M16 13l-3 3"/></svg>',
  deaths: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a8 8 0 0 0-8 8c0 2.6 1.3 4.6 3 5.8V19a1 1 0 0 0 1 1h1v2h2v-2h2v2h2v-2h1a1 1 0 0 0 1-1v-3.2c1.7-1.2 3-3.2 3-5.8a8 8 0 0 0-8-8zM8.5 13a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/></svg>',
  kd: "K/D",
  downs: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v13M6 11l6 6 6-6M5 21h14"/></svg>',
};

let state = tally.empty();
let opts = {wvwOnly: true, startOver: true};
let loaded = false, feed = null, saveTimer = null;

function two(n) {
  return n.toFixed(2);
}

function row(icon, aLabel, a, bLabel, b) {
  return `<div class="ic" title="${aLabel} | ${bLabel}">${ICONS[icon]}</div>` +
    `<div class="a" title="${aLabel}">${a}</div><div class="sep">|</div><div class="b" title="${bLabel}">${b}</div>`;
}

function render() {
  const x = tally.totals(state);
  grid.innerHTML =
    row("kills", "Kills", axidps.fmt(x.kills), "Damage dealt", axidps.fmt(x.damage)) +
    row("deaths", "Deaths", axidps.fmt(x.deaths), "Damage taken", axidps.fmt(x.taken)) +
    row("kd", "Kills per death", two(x.kd), "Damage dealt per damage taken", two(x.ratio)) +
    row("downs", "Enemies downed", axidps.fmt(x.downs), "Times downed", axidps.fmt(x.downed));
  tick();
}

function tick() {
  if (state.updated === null) {
    ago.textContent = "No fights yet";
    ago.title = "";
    return;
  }
  const s = Math.max(0, Math.round((Date.now() - state.updated) / 1000));
  const when = s < 60 ? s + "s" : s < 3600 ? Math.floor(s / 60) + "m" : Math.floor(s / 3600) + "h";
  const n = tally.totals(state).fights;
  ago.textContent = "Last updated " + when + " ago";
  ago.title = n + (n === 1 ? " fight" : " fights") + " this session";
}

function save(now) {
  clearTimeout(saveTimer);
  saveTimer = null;
  const doSave = () => {
    saveTimer = null;
    axidps.settings.set({...axidps.settings.get(), tally: state});
  };
  if (now) doSave(); else saveTimer = setTimeout(doSave, SAVE_MS);
}

function apply(f) {
  const before = state;
  state = tally.fold(state, f, {...opts, now: Date.now()});
  if (state !== before) {
    // A finished fight moving into the totals is worth saving at once; live numbers can wait.
    save(state.committed !== before.committed);
    render();
  }
}

axidps.on("settings", s => {
  opts = {wvwOnly: s["wvw-only"] !== false, startOver: s["start-over"] !== false};
  if (loaded) return;
  loaded = true;
  state = tally.revive(s.tally);
  if (opts.startOver && tally.stale(state, Date.now())) {
    state = tally.empty();
    save(true);
  }
  render();
  if (feed) apply(feed);
});

axidps.on("fight", f => {
  feed = f;
  if (loaded) apply(f);
});

document.getElementById("reset").addEventListener("click", () => {
  state = tally.reset(state);
  save(true);
  render();
});

render();
setInterval(tick, 1000);
