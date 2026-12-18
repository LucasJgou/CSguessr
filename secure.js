// Parties vérifiées par la base (voir scores_securite.sql).
// Le navigateur ne dit plus « j'ai fait 25000 » : il envoie, pour chaque manche, la photo et l'endroit cliqué.
// C'est la base de données qui recalcule les points à partir des vraies coordonnées, puis enregistre le score et les jetons.
// À charger après config.js et history.js.
const Sec = (() => {
  const ok = typeof SUPABASE_URL === "string" && typeof SUPABASE_KEY === "string"
    && !SUPABASE_URL.includes("VOTRE-PROJET") && !SUPABASE_KEY.includes("VOTRE_CLE");
  const root = ok ? SUPABASE_URL.replace(/\/$/, "") : "";
  const MARK = "/storage/v1/object/public/photos/";
  let mode = null, rounds = [], session = null, starting = null;

  // Clé d'une photo côté base : « photos/photo_N.jpg » (locale) ou chemin dans le stockage (photo ajoutée par un joueur)
  const keyOf = (file) => { const i = String(file).indexOf(MARK); return i < 0 ? String(file) : String(file).slice(i + MARK.length); };

  async function rpc(name, body) {
    const t = typeof History !== "undefined" ? await History.token() : null;
    if (!ok || !t) throw new Error("login");
    const r = await fetch(root + "/rest/v1/rpc/" + name, {
      method: "POST", headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && (j.message || j.hint)) || ("HTTP " + r.status));
    return j;
  }

  const open = (late) => rpc("game_start", { p_mode: mode, p_late: late }).then((id) => (session = id));

  // Nouvelle partie (m = "solo" | "competitive") ; m vide : pas de partie vérifiée (multijoueur)
  function reset(m) {
    mode = m === "solo" || m === "competitive" ? m : null; rounds = []; session = null; starting = null;
    if (mode && typeof History !== "undefined" && History.loggedIn()) { starting = open(false); starting.catch(() => {}); }
  }
  // Manche validée : guess = { lat, lng } ou null (temps écoulé)
  function log(file, guess) {
    if (!mode) return;
    rounds.push({ f: keyOf(file), lat: guess ? guess.lat : null, lng: guess ? guess.lng : null });
  }
  // Session de la partie. Un joueur qui ne se connecte qu'à la fin n'a pas de session : on en ouvre une « tardive »
  // (la durée de la partie ne peut alors pas être contrôlée, mais les points restent recalculés par la base).
  async function ensure() {
    if (!mode) throw new Error("partie non verifiable");
    if (!session && starting) { try { await starting; } catch {} }
    if (!session) await open(true);
    return session;
  }
  const active = () => !!mode;
  const finish = async () => rpc("game_finish", { p_session: await ensure(), p_rounds: rounds });
  const claim = async () => rpc("claim_game_tokens", { p_session: await ensure(), p_rounds: rounds });
  return { reset, log, finish, claim, active, keyOf };
})();

window.Sec = Sec;   // lisible depuis claim.js (une constante de script n est pas une propriété de window)
