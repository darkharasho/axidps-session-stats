// Session Stats: the stats the window can show, where each comes from in the GW2 API, and which
// ones the player picked. Pure, tested with node: in a page it sets `sessionCatalog`, under node
// it is the module's export.
(function (root) {
  "use strict";

  const svg = (body, filled) => '<svg viewBox="0 0 24 24" ' + (filled
    ? 'fill="currentColor"'
    : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') +
    ">" + body + "</svg>";

  // In the order the window shows them: WvW first, then PvP, then the wallet.
  // `read`: the GW2 API reply the stat is in (see READS). `scope`: the API key permission that
  // reply needs. `format`: whole, ratio or coin. `signed`: the session value can go down
  // (currencies get spent). `derived`: worked out from other stats, never read.
  const STATS = [
    {key: "kills", name: "Kills", read: "achievements", id: 283, scope: "progression", format: "whole",
      icon: svg('<path d="M4 4l10 10M11.5 16.5l5-5M14 14l5 5M20 4L10 14M7.5 11.5l5 5M10 14l-5 5"/>')},
    {key: "deaths", name: "Deaths", read: "characters", scope: "characters", format: "whole",
      icon: svg('<path d="M12 2a8 8 0 0 0-8 8c0 2.6 1.3 4.6 3 5.8V19a1 1 0 0 0 1 1h1v2h2v-2h2v2h2v-2h1a1 1 0 0 0 1-1v-3.2c1.7-1.2 3-3.2 3-5.8a8 8 0 0 0-8-8zM8.5 13a2 2 0 1 1 0-4 2 2 0 0 1 0 4zm7 0a2 2 0 1 1 0-4 2 2 0 0 1 0 4z"/>', true)},
    {key: "kdr", name: "Kills per death", derived: ["kills", "deaths"], format: "ratio", icon: "K/D"},
    {key: "rank", name: "WvW rank", read: "account", scope: "account", format: "whole",
      icon: svg('<path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path d="M8 10l4 3 4-3M8 14l4 3 4-3"/>')},
    {key: "objectives", name: "WvW objectives captured", read: "achievements", id: 303, scope: "progression",
      format: "whole", icon: svg('<path d="M5 21V3M5 4h12l-3 4 3 4H5"/>')},
    {key: "repairs", name: "Supply spent on repairs", read: "achievements", id: 306, scope: "progression",
      format: "whole", icon: svg('<path d="M14 3l7 7-3 3-7-7zM12.5 8.5L4 17l3 3 8.5-8.5"/>')},
    {key: "dolyaks", name: "Supply caravans killed", read: "achievements", id: 288, scope: "progression",
      format: "whole", icon: svg('<path d="M4 5c0 3 2 5 5 5M20 5c0 3-2 5-5 5M8 9h8v6a4 4 0 0 1-8 0z"/><path d="M10.5 16h3"/>')},
    {key: "pvp-rank", name: "PvP rank", read: "pvp", scope: "pvp", format: "whole",
      icon: svg('<path d="M12 3l2.6 5.6 6 .6-4.5 4 1.3 6L12 16.3l-5.4 2.9 1.3-6-4.5-4 6-.6z"/>')},
    {key: "pvp-wins", name: "PvP wins", read: "pvp", scope: "pvp", format: "whole",
      icon: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8"/>')},
    {key: "gold", name: "Gold", read: "wallet", id: 1, scope: "wallet", format: "coin", signed: true,
      icon: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/>')},
    {key: "karma", name: "Karma", read: "wallet", id: 2, scope: "wallet", format: "whole", signed: true,
      icon: svg('<path d="M12 3c3 4 5 6.5 5 10a5 5 0 0 1-10 0c0-3.5 2-6 5-10z"/><path d="M12 11c1.2 1.6 2 2.6 2 4a2 2 0 0 1-4 0c0-1.4.8-2.4 2-4z"/>')},
    {key: "laurels", name: "Laurels", read: "wallet", id: 3, scope: "wallet", format: "whole", signed: true,
      icon: svg('<path d="M9 20C4 17 3 10 6 5M15 20c5-3 6-10 3-15M5 11l3 1M5.5 15.5l3-.5M19 11l-3 1M18.5 15.5l-3-.5M7 7.5l2 1.5M17 7.5l-2 1.5"/>')},
    {key: "badges", name: "Badges of Honor", read: "wallet", id: 15, scope: "wallet", format: "whole", signed: true,
      icon: svg('<circle cx="12" cy="9" r="6"/><path d="M9 14.5L7.5 21l4.5-2.5 4.5 2.5-1.5-6.5"/>')},
    {key: "tickets", name: "WvW Skirmish Claim Tickets", read: "wallet", id: 26, scope: "wallet", format: "whole",
      signed: true, icon: svg('<path d="M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z"/><path d="M14 7v10" stroke-dasharray="2 2"/>')},
    {key: "relics", name: "Fractal Relics", read: "wallet", id: 7, scope: "wallet", format: "whole", signed: true,
      icon: svg('<path d="M12 3l7 7-7 11-7-11zM5 10h14M12 3v18"/>')},
  ];
  const BY_KEY = {};
  for (const s of STATS) BY_KEY[s.key] = s;

  // What the window shows until the player changes it.
  const DEFAULT_ON = ["kills", "deaths", "kdr", "rank"];

  // Each read's path under /v2/; achievements only for the ids asked for.
  function reads(keys) {
    const out = {}, ids = [];
    for (const k of expand(keys)) {
      const s = BY_KEY[k];
      if (s.read === "achievements") ids.push(s.id);
      else if (s.read === "account") out.account = "account";
      else if (s.read === "characters") out.characters = "characters?ids=all";
      else if (s.read === "wallet") out.wallet = "account/wallet";
      else if (s.read === "pvp") out.pvp = "pvp/stats";
    }
    if (ids.length) out.achievements = "account/achievements?ids=" + ids.join(",");
    return out;
  }

  // The keys plus the stats derived ones are worked out from, read stats only, catalogue order.
  function expand(keys) {
    const want = new Set();
    for (const k of keys) {
      const s = BY_KEY[k];
      if (!s) continue;
      for (const d of s.derived || [k]) want.add(d);
    }
    return STATS.filter(s => want.has(s.key)).map(s => s.key);
  }

  // The GW2 API key permissions the stats need, in the manifest's order. Every read the plugin
  // makes needs `account` on top of its own.
  function scopes(keys) {
    const need = new Set(expand(keys).map(k => BY_KEY[k].scope));
    if (need.size) need.add("account");
    return ["account", "progression", "characters", "wallet", "pvp"].filter(s => need.has(s));
  }

  function isOn(settings, key) {
    const v = settings ? settings["show-" + key] : undefined;
    return typeof v === "boolean" ? v : DEFAULT_ON.includes(key);
  }

  // The stats to show, in catalogue order: each one's `show-<key>` toggle, or its default.
  function chosen(settings) {
    return STATS.filter(s => isOn(settings, s.key)).map(s => s.key);
  }

  function isNum(v) {
    return typeof v === "number" && Number.isFinite(v) && v >= 0;
  }

  // The lifetime numbers of the read stats among `keys`, out of the replies (null where a reply is
  // missing). `replies`: {account, achievements, characters, wallet, pvp}, each the parsed JSON of
  // its read.
  function lifetime(replies, keys) {
    const out = {};
    for (const k of expand(keys)) {
      const s = BY_KEY[k];
      const r = replies[s.read];
      let v = null;
      if (s.read === "account") {
        if (r && typeof r === "object") {
          v = isNum(r.wvw_rank) ? r.wvw_rank : r.wvw && isNum(r.wvw.rank) ? r.wvw.rank : null;
        }
      } else if (s.read === "achievements") {
        if (Array.isArray(r)) {
          const a = r.find(x => x && x.id === s.id);
          // Not on the list means no progress yet.
          v = a ? (isNum(a.current) ? a.current : null) : 0;
        }
      } else if (s.read === "characters") {
        if (Array.isArray(r)) v = r.reduce((n, ch) => n + (ch && isNum(ch.deaths) ? ch.deaths : 0), 0);
      } else if (s.read === "wallet") {
        if (Array.isArray(r)) {
          const w = r.find(x => x && x.id === s.id);
          v = w ? (isNum(w.value) ? w.value : null) : 0;
        }
      } else if (s.read === "pvp") {
        if (r && typeof r === "object") {
          if (k === "pvp-rank") {
            v = isNum(r.pvp_rank) ? r.pvp_rank + (isNum(r.pvp_rank_rollovers) ? r.pvp_rank_rollovers : 0) : null;
          } else if (k === "pvp-wins") {
            v = r.aggregate && isNum(r.aggregate.wins) ? r.aggregate.wins : null;
          }
        }
      }
      out[k] = v;
    }
    return out;
  }

  function whole(n) {
    return Math.round(n).toLocaleString("en-US");
  }

  // A stat's value as the window shows it; null is "–".
  function format(key, n) {
    if (n === null || n === undefined) return "–";
    const s = BY_KEY[key];
    if (s && s.format === "ratio") return n.toFixed(2);
    const sign = n < 0 ? "−" : "";
    const a = Math.abs(Math.round(n));
    if (s && s.format === "coin") {
      const g = Math.floor(a / 10000), sv = Math.floor(a / 100) % 100, c = a % 100;
      return sign + (g > 0 ? whole(g) + "g " + sv + "s" : sv > 0 ? sv + "s " + c + "c" : c + "c");
    }
    return sign + whole(a);
  }

  const api = {STATS, BY_KEY, DEFAULT_ON, reads, expand, scopes, chosen, lifetime, format};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.sessionCatalog = api;
})(typeof window === "object" ? window : this);
