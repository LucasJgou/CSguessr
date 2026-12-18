// Historique des manches d'un joueur connecté (compte Wikimaster, session « wm_s » partagée avec claim.js).
// Enregistre chaque manche solo / compétitive dans la table round_history (voir history.sql).
// Sans compte connecté, ou sans Supabase / history.sql, rien n'est enregistré et le jeu n'est pas affecté.
// À charger après config.js ; jeu.html appelle History.record(...) à la fin de chaque manche.
const History = (() => {
  const KEY = "wm_s";
  const ok = typeof SUPABASE_URL === "string" && typeof SUPABASE_KEY === "string"
    && !SUPABASE_URL.includes("VOTRE-PROJET") && !SUPABASE_KEY.includes("VOTRE_CLE");
  const root = ok ? SUPABASE_URL.replace(/\/$/, "") : "";
  const REMOTE = root + "/storage/v1/object/public/photos/";

  /* ---------- Session (même format que claim.js et wm.js) ---------- */
  const getS = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const setS = (s) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {} };
  const keep = (j) => setS({ token: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000, id: j.user.id, email: j.user.email });
  const mail = (id) => (id.includes("@") ? id.trim() : id.trim().toLowerCase() + "@users.wikimaster.app");

  async function authCall(path, body) {
    const r = await fetch(root + "/auth/v1/" + path, { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json();
    if (!r.ok) throw new Error(/banned/i.test(JSON.stringify(j)) ? "Ce compte est suspendu." : (j.error_description || j.msg || j.message || "HTTP " + r.status));
    return j;
  }
  async function token() {
    let s = getS(); if (!s) return null;
    if (Date.now() > s.exp) {
      try { keep(await authCall("token?grant_type=refresh_token", { refresh_token: s.refresh })); s = getS(); }
      catch { setS(null); return null; }
    }
    return s && s.token;
  }
  async function rest(path, o = {}) {
    const t = await token();
    if (!t) throw new Error("login");
    return fetch(root + path, { ...o, headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + t, ...(o.headers || {}) } });
  }

  const loggedIn = () => ok && !!getS();
  const login = async (pseudo, password) => keep(await authCall("token?grant_type=password", { email: mail(pseudo), password }));
  const logout = () => setS(null);

  /* ---------- Identifiant d'une photo ---------- */
  // Photos du dépôt : « photos/photo_3.jpg » ; photos proposées par les élèves : « r:<chemin dans le stockage> ».
  const keyOf = (file) => (root && file.startsWith(REMOTE) ? "r:" + file.slice(REMOTE.length) : file);
  const urlOf = (key) => (key.startsWith("r:") ? REMOTE + key.slice(2) : key);

  /* ---------- Enregistrement d'une manche ---------- */
  // Fire-and-forget : une erreur réseau ne doit jamais gêner la partie. File d'attente simple pour garder l'ordre.
  let chain = Promise.resolve();
  function record(r) {
    if (!loggedIn()) return;
    const body = {
      mode: r.mode,
      photo_key: keyOf(r.file),
      target_lat: +r.target.lat.toFixed(6), target_lng: +r.target.lng.toFixed(6),
      guess_lat: r.guess ? +r.guess.lat.toFixed(6) : null, guess_lng: r.guess ? +r.guess.lng.toFixed(6) : null,
      distance_m: r.guess ? Math.round(r.distance * 10) / 10 : null,
      points: Math.max(0, Math.min(5000, Math.round(r.points)))
    };
    chain = chain.then(() => rest("/rest/v1/round_history", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(body) }))
      .then((res) => { if (!res.ok) console.warn("historique : enregistrement refusé (" + res.status + "). history.sql a-t-il été exécuté ?"); })
      .catch(() => {});
  }

  /* ---------- Lecture de l'historique du joueur (du plus ancien au plus récent) ---------- */
  async function mine(limit = 3000) {
    const r = await rest("/rest/v1/round_history?select=played_at,mode,photo_key,target_lat,target_lng,guess_lat,guess_lng,distance_m,points&order=played_at.desc&limit=" + limit);
    if (r.status === 401) { setS(null); throw new Error("login"); }
    if (!r.ok) throw new Error("HTTP " + r.status);
    return (await r.json()).reverse();
  }

  // Efface tout l'historique du joueur connecté
  async function wipe() {
    const s = getS(); if (!s) throw new Error("login");
    const r = await rest("/rest/v1/round_history?user_id=eq." + encodeURIComponent(s.id), { method: "DELETE" });
    if (!r.ok) throw new Error("HTTP " + r.status);
  }

  return { ok, token, loggedIn, login, logout, record, mine, wipe, keyOf, urlOf };
})();
