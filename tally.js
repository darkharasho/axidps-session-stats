// Session Stats: your running totals over a session of fights (pure, tested with node).
// Loaded in a page it sets `sessionTally`; under node it is the module's export.
(function (root) {
  "use strict";

  const KEYS = ["kills", "damage", "deaths", "taken", "downs", "downed"];
  // The feed's time is the wall clock and a fight's duration is game time, so two writes of one
  // running fight estimate its start a little differently; within this it's the same fight.
  const SAME_START_MS = 60 * 1000;
  // How much a running fight's duration may seem to go back (it never should) and still be it.
  const SHRINK_MS = 1000;
  // An ended fight is written with the same duration each time.
  const SAME_ENDED_MS = 1;
  // A break this long without a counted update ends the session.
  const GAP_MS = 30 * 60 * 1000;

  function zero() {
    const s = {fights: 0};
    for (const k of KEYS) s[k] = 0;
    return s;
  }

  function empty() {
    return {committed: zero(), live: null, updated: null};
  }

  function num(v) {
    return typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
  }

  function statsOf(row) {
    const s = {fights: 1};
    for (const k of KEYS) s[k] = num(row[k]);
    return s;
  }

  function add(a, b) {
    const s = {};
    for (const k of [...KEYS, "fights"]) s[k] = a[k] + b[k];
    return s;
  }

  function sub(a, b) {
    const s = {};
    for (const k of [...KEYS, "fights"]) s[k] = Math.max(0, a[k] - b[k]);
    return s;
  }

  // What the live fight adds: its numbers less any baseline a Reset took during it.
  function liveAdds(live) {
    return live.base ? sub(live.stats, live.base) : live.stats;
  }

  function stale(state, now) {
    return state.updated !== null && now - state.updated > GAP_MS;
  }

  // Whether an update of a fight that ran `duration` ms (state `"fight"` or `"last"`) and started
  // about `start` belongs to the fight in `live`. An ended fight's duration no longer changes,
  // while the feed's time keeps going, so the start estimate drifts then: compare durations.
  function sameFight(live, ended, duration, start) {
    if (live.ended) return ended && Math.abs(duration - live.duration) <= SAME_ENDED_MS;
    const near = Math.abs(start - live.start) <= SAME_START_MS;
    // The end can trim the idle tail off a running fight, so it may come back shorter.
    return ended ? near : near && duration + SHRINK_MS >= live.duration;
  }

  // Folds one `fight` feed update into the state. Returns `state` itself when the update doesn't count.
  function fold(state, feed, opts) {
    if (!feed || feed.past != null || feed.cleared) return state;
    if (feed.state !== "fight" && feed.state !== "last") return state;
    const fight = feed.fight || {};
    if (opts.wvwOnly && !fight.name) return state;
    const row = (feed.players || []).find(p => p && p.me);
    const duration = fight.duration_ms;
    if (!row || typeof feed.t !== "number" || typeof duration !== "number") return state;

    const ended = feed.state === "last";
    const start = feed.t - duration;
    let committed = state.committed, live = state.live;
    if (opts.startOver && stale(state, opts.now)) {
      committed = zero();
      live = null;
    }
    if (live && !sameFight(live, ended, duration, start)) {
      committed = add(committed, liveAdds(live));
      live = null;
    }
    // Keep the first start seen, so later estimates don't drift it away.
    const next = {start: live ? live.start : start, duration, ended, stats: statsOf(row)};
    if (live && live.base) next.base = live.base;
    return {committed, live: next, updated: opts.now};
  }

  function totals(state) {
    const s = state.live ? add(state.committed, liveAdds(state.live)) : {...state.committed};
    s.kd = s.kills / Math.max(s.deaths, 1);
    s.ratio = s.damage / Math.max(s.taken, 1);
    return s;
  }

  // Totals back to zero. The fight on now stays known, with what it had so far as a baseline,
  // so it doesn't come straight back and only what happens from here on counts.
  function reset(state) {
    const live = state.live ? {...state.live, base: state.live.stats} : null;
    return {committed: zero(), live, updated: state.updated};
  }

  function validStats(s) {
    return !!s && typeof s === "object" && [...KEYS, "fights"].every(k => num(s[k]) === s[k]);
  }

  // A saved state back from settings, or a fresh one if it isn't usable.
  function revive(saved) {
    if (!saved || typeof saved !== "object" || !validStats(saved.committed)) return empty();
    const live = saved.live;
    if (live !== null && !(live && typeof live.start === "number" && typeof live.duration === "number"
      && typeof live.ended === "boolean" && validStats(live.stats)
      && (live.base === undefined || validStats(live.base)))) return empty();
    const updated = typeof saved.updated === "number" ? saved.updated : null;
    return {committed: saved.committed, live, updated};
  }

  const api = {empty, fold, totals, stale, revive, reset, GAP_MS};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.sessionTally = api;
})(typeof window === "object" ? window : this);
