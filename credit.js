// Session Stats: kill credit from the combat feed (pure, tested with node).
// The game credits a WvW kill to everyone who damaged the enemy player, not only to whoever
// landed the killing blow. So: remember each enemy player you (or your pets) hurt, and count one
// kill when one of them dies. Loaded in a page it sets `sessionCredit`; under node it is the export.
(function (root) {
  "use strict";

  // How long after your last hit an enemy still counts as yours when it dies.
  const TAG_MS = 2 * 60 * 1000;
  // Strike results that did no damage.
  const NO_DAMAGE = new Set(["block", "evade", "interrupt", "absorb", "miss", "breakbar", "cc"]);

  function empty() {
    return {me: null, tagged: {}};
  }

  // Your own agent id, or the owner's id when `id` is your pet, minion or clone.
  function isMine(agents, me, id) {
    const a = agents[id];
    if (!a || me === null) return false;
    return Number(id) === me || a.master === me;
  }

  function hurts(e) {
    if (e.type === "condi") return e.value > 0;
    if (e.type !== "strike") return false;
    return e.result === "kill" || e.result === "down" || (!NO_DAMAGE.has(e.result) && e.value > 0);
  }

  // Folds one `combat` batch into the state. Returns `{state, kills}`: the enemies you helped kill
  // in this batch.
  function fold(state, batch) {
    if (!batch || !Array.isArray(batch.events)) return {state, kills: 0};
    const agents = batch.agents || {};
    let me = state.me;
    for (const id in agents) if (agents[id] && agents[id].me) me = Number(id);
    const tagged = {...state.tagged};
    let kills = 0;
    const credit = (id, t) => {
      const at = tagged[id];
      if (at === undefined) return;
      delete tagged[id];
      if (t - at <= TAG_MS) kills++;
    };
    for (const e of batch.events) {
      if (!e) continue;
      const enemy = agents[e.dst] && agents[e.dst].kind === "player";
      if (enemy && hurts(e) && isMine(agents, me, e.src)) tagged[e.dst] = e.t;
      // Who died: an enemy player's own state, or a killing blow on one (by anyone).
      if (e.type === "state" && e.state === "dead" && agents[e.src] && agents[e.src].kind === "player") {
        credit(e.src, e.t);
      } else if (enemy && e.type === "strike" && e.result === "kill") {
        credit(e.dst, e.t);
      }
    }
    // Forget enemies hit too long ago, so the list doesn't grow over a long session.
    const last = batch.events.length ? batch.events[batch.events.length - 1].t : null;
    if (typeof last === "number") for (const id in tagged) if (last - tagged[id] > TAG_MS) delete tagged[id];
    return {state: {me, tagged}, kills};
  }

  const api = {empty, fold, TAG_MS};
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.sessionCredit = api;
})(typeof window === "object" ? window : this);
