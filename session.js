// Session Stats: your WvW kills, deaths, KDR and rank as "this session | lifetime".
// The GW2 API gives the lifetime numbers; kills and deaths from the fight feed count on top of
// them until the API catches up. Pure, tested with node: in a page it sets `sessionStats`,
// under node it is the module's export.
(function (root) {
  "use strict";

  // The stats the fight feed can count live; WvW rank only comes from the API.
  const LIVE = ["kills", "deaths"];
  const KEYS = [...LIVE, "rank"];
  // A live count the API hasn't confirmed by then is dropped (the API lags about 5 minutes).
  const PENDING_MS = 10 * 60 * 1000;
  // A break this long without an API read ends the session.
  const GAP_MS = 30 * 60 * 1000;

  function nulls() {
    const s = {};
    for (const k of KEYS) s[k] = null;
    return s;
  }

  function noPending() {
    const p = {};
    for (const k of LIVE) p[k] = [];
    return p;
  }

  // `base`: the lifetime numbers when the session started. `api`: the last ones the API gave.
  // `pending`: the times of live counts the API hasn't caught up with yet.
  function empty() {
    return {base: nulls(), api: nulls(), pending: noPending(), updated: null};
  }

  function isNum(v) {
    return typeof v === "number" && Number.isFinite(v) && v >= 0;
  }

  function stale(state, now) {
    return state.updated !== null && now - state.updated > GAP_MS;
  }

  // The lifetime numbers out of the API's replies; a reply that's missing gives null for its stats.
  // `account` is /v2/account, `achievements` /v2/account/achievements?ids=283, `characters`
  // /v2/characters?ids=all.
  function lifetime(account, achievements, characters) {
    const life = nulls();
    if (account && typeof account === "object") {
      const rank = isNum(account.wvw_rank) ? account.wvw_rank
        : account.wvw && isNum(account.wvw.rank) ? account.wvw.rank : null;
      life.rank = rank;
    }
    if (Array.isArray(achievements)) {
      const a = achievements.find(x => x && x.id === 283);
      // Not on the list yet means no progress at all.
      life.kills = a ? (isNum(a.current) ? a.current : null) : 0;
    }
    if (Array.isArray(characters)) {
      life.deaths = characters.reduce((n, c) => n + (c && isNum(c.deaths) ? c.deaths : 0), 0);
    }
    return life;
  }

  function dropOld(list, now) {
    return list.filter(t => now - t <= PENDING_MS);
  }

  // Takes a read of the lifetime numbers from the API.
  function fromApi(state, life, now, opts) {
    let base = state.base, api = state.api, pending = state.pending;
    if (opts && opts.startOver && stale(state, now)) {
      base = nulls();
      api = nulls();
      pending = noPending();
    }
    const next = {base: {...base}, api: {...api}, pending: {}, updated: now};
    for (const k of KEYS) {
      const v = life[k];
      if (isNum(v)) {
        if (next.base[k] === null) next.base[k] = v;
        next.api[k] = v;
      }
    }
    for (const k of LIVE) {
      let list = dropOld(pending[k], now);
      // What the API's number went up by covers that many of the oldest live counts.
      const rose = isNum(api[k]) && isNum(life[k]) ? life[k] - api[k] : 0;
      if (rose > 0) list = list.slice(rose);
      next.pending[k] = list;
    }
    return next;
  }

  // Counts `n` live kills or deaths at `now`. Nothing counts before the API's first read:
  // that read is the baseline, and it may or may not have them in it.
  function fromFight(state, key, n, now) {
    if (!LIVE.includes(key) || !(n > 0) || state.api[key] === null) return state;
    const list = dropOld(state.pending[key], now);
    for (let i = 0; i < n; i++) list.push(now);
    return {...state, pending: {...state.pending, [key]: list}};
  }

  function ratio(kills, deaths) {
    return deaths > 0 ? kills / deaths : kills;
  }

  // What the window shows: `{kills, deaths, kdr, rank}`, each `{session, lifetime}`, with null for
  // what isn't known yet.
  function view(state, now) {
    const out = {};
    for (const k of KEYS) {
      const api = state.api[k];
      if (api === null || state.base[k] === null) {
        out[k] = {session: null, lifetime: null};
        continue;
      }
      const live = LIVE.includes(k) ? dropOld(state.pending[k], now).length : 0;
      const life = api + live;
      out[k] = {session: Math.max(0, life - state.base[k]), lifetime: life};
    }
    const {kills, deaths} = out;
    out.kdr = kills.lifetime === null || deaths.lifetime === null
      ? {session: null, lifetime: null}
      : {session: ratio(kills.session, deaths.session), lifetime: ratio(kills.lifetime, deaths.lifetime)};
    return out;
  }

  // Starts the session over from the numbers shown now.
  function reset(state, now) {
    const v = view(state, now);
    const base = nulls();
    for (const k of KEYS) base[k] = v[k].lifetime;
    return {...state, base};
  }

  function validNums(o) {
    return !!o && typeof o === "object" && KEYS.every(k => o[k] === null || isNum(o[k]));
  }

  // A saved state back from settings, or a fresh one if it isn't usable.
  function revive(saved) {
    if (!saved || typeof saved !== "object" || !validNums(saved.base) || !validNums(saved.api)) return empty();
    const p = saved.pending;
    if (!p || typeof p !== "object" || !LIVE.every(k => Array.isArray(p[k]) && p[k].every(isNum))) return empty();
    const updated = isNum(saved.updated) ? saved.updated : null;
    const pending = {};
    for (const k of LIVE) pending[k] = [...p[k]];
    return {base: {...nulls(), ...pick(saved.base)}, api: {...nulls(), ...pick(saved.api)}, pending, updated};
  }

  function pick(o) {
    const s = {};
    for (const k of KEYS) s[k] = o[k] === undefined ? null : o[k];
    return s;
  }

  const api = {empty, lifetime, fromApi, fromFight, view, reset, revive, stale, GAP_MS, PENDING_MS};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.sessionStats = api;
})(typeof window === "object" ? window : this);
