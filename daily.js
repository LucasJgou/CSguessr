// Accueil : accès aux boosters WikiCS et récompense de fidélité quotidienne (voir daily_rewards.sql).
// À charger après config.js, i18n.js et history.js. Sans le script SQL, seul le lien vers les boosters reste affiché.
(() => {
  const $ = (id) => document.getElementById(id);
  const root = History.ok ? SUPABASE_URL.replace(/\/$/, "") : "";
  let plan = null, result = null, error = "", loginError = "", busy = false;

  async function rpc(name, token) {
    const r = await fetch(root + "/rest/v1/rpc/" + name, {
      method: "POST", body: "{}",
      headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }
    });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }

  function paint() {
    $("daily").hidden = !plan;
    $("daily").parentElement.classList.toggle("with-daily", !!plan);
    if (!plan) return;
    const logged = History.loggedIn(), res = logged && result && result.day ? result : null;
    const list = $("days"); list.textContent = "";
    const shown = res && res.schedule ? res.schedule : plan, first = res && res.first_day ? res.first_day : 1;
    shown.forEach((n, i) => {
      const li = document.createElement("li"), d = document.createElement("span"), t = document.createElement("b");
      d.textContent = tr("daily.day", { n: first + i }); t.textContent = "+" + n + (i === 6 ? " 🎁" : "");
      li.append(d, t);
      if (res && i < res.day) li.className = i === res.day - 1 ? "done today" : "done";
      if (li.className) { const ok = document.createElement("i"); ok.textContent = "✓"; ok.setAttribute("aria-label", tr("daily.claimed")); li.append(ok); }
      list.append(li);
    });
    let title = tr("daily.title"), text;
    if (!logged) text = tr("daily.invite");
    else if (error) text = error;
    else if (result && result.status === "noprofile") text = tr("daily.noProfile");
    else if (!res) text = tr("daily.loading");
    else {
      const full = res.day === 7;
      title = tr(full ? "daily.fullTitle" : res.streak === 1 ? "daily.firstTitle" : "daily.loyalTitle", { n: res.streak });
      text = res.status === "ok" ? tr("daily.won", { n: res.tokens }) : tr("daily.already");
      if (res.status === "ok" && res.new_boosters) text += " " + tr("daily.booster");
      text += " " + (full ? tr("daily.fullText", { w: res.streak / 7 }) + " " : "") + tr("daily.next", { n: res.next });
    }
    $("dailyTitle").textContent = title;
    $("dailyText").textContent = text;
    $("balance").textContent = res ? tr("daily.balance", { n: res.balance }) + (res.boosters ? " · " + tr("daily.boosters", { n: res.boosters }) : "") : "";
    $("dailyLogin").hidden = logged;
    $("dailyErr").textContent = loginError;
    $("dailyOut").hidden = !logged;
  }

  async function claim() {
    if (!plan || busy || !History.loggedIn()) return paint();
    busy = true; error = ""; paint();
    try {
      const token = await History.token();
      if (token) {
        const r = await rpc("claim_daily_reward", token);
        // retour sur l'onglet le même jour : on garde le message « tu as gagné »
        if (!(result && result.status === "ok" && r.status === "already" && r.streak === result.streak)) result = r;
        else { result.balance = r.balance; result.boosters = r.boosters; }
      }
    } catch { error = tr("daily.fail"); }
    busy = false; paint();
  }

  $("dailyLogin").addEventListener("submit", async (e) => {
    e.preventDefault(); loginError = "";
    try { await History.login($("dPseudo").value, $("dPass").value); $("dPass").value = ""; result = null; await claim(); }
    catch (err) { loginError = tr("daily.loginFail", { err: err.message }); paint(); }
  });
  $("dailyOut").addEventListener("click", () => { History.logout(); result = null; error = loginError = ""; paint(); });
  document.addEventListener("langchange", () => { loginError = ""; if (error) error = tr("daily.fail"); paint(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) claim(); });

  (async () => {
    if (!History.ok) return;
    try { plan = await rpc("daily_reward_schedule"); } catch { return; }
    paint(); claim();
  })();
})();
