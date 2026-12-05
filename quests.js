// Enregistre chaque partie terminée sur le compte connecté (progression des quêtes, voir quetes.sql sur WikiCS).
// À charger après config.js, claim.js et history.js.
(() => {
  async function record(mode, score) {
    try {
      const t = await History.token();
      if (!t) return;
      await fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/record_game", {
        method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" },
        body: JSON.stringify({ p_mode: mode, p_score: Math.max(0, Math.round(score) || 0) })
      });
    } catch {}   // une erreur ne doit jamais gêner la partie
  }
  const start = () => {
    const end = window.showEnd;
    if (typeof end === "function") window.showEnd = function () {
      const r = end.apply(this, arguments);
      record(new URLSearchParams(location.search).get("mode") === "competitive" ? "competitive" : "solo", typeof total === "number" ? total : 0);
      return r;
    };
    const multi = window.wikiGameEnd;
    if (typeof multi === "function") window.wikiGameEnd = function (score) {
      record("multi", score);
      return multi.apply(this, arguments);
    };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
