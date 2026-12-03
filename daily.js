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
    plan.forEach((n, i) => {
      const li = document.createElement("li"), d = document.createElement("span"), t = document.createElement("b");
      d.textContent = tr("daily.day", { n: i + 1 }); t.textContent = "+" + n;
      li.append(d, t);
      if (res && i < res.day) li.className = i === res.day - 1 ? "done today" : "done";
      if (li.className) { const ok = document.createElement("i"); ok.textContent = "✓"; ok.setAttribute("aria-label", tr("daily.claimed")); li.append(ok); }
      list.append(li);
    });
    let title = tr("daily.title"), text;
    if (!logged) text = tr("daily.invite", { n: plan.reduce((a, b) => a + b, 0) });
    else if (error) text = error;
    else if (result && result.status === "noprofile") text = tr("daily.noProfile");
    else if (!res) text = tr("daily.loading");
    else {
      const full = res.day === plan.length;
      title = tr(full ? "daily.fullTitle" : res.streak === 1 ? "daily.firstTitle" : "daily.loyalTitle", { n: res.streak });
      text = res.status === "ok" ? tr("daily.won", { n: res.tokens }) : tr("daily.already");
      text += " " + (full ? tr("daily.fullText", { w: Math.floor(res.streak / plan.length) })
        : tr("daily.next", { n: plan[res.day] }));
    }
    $("dailyTitle").textContent = title;
    $("dailyText").textContent = text;
    $("balance").textContent = res ? tr("daily.balance", { n: res.balance }) : "";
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
        else result.balance = r.balance;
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
