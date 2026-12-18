// Classements du jeu : un seul score par joueur (son meilleur), le pseudo étant comparé sans tenir compte des majuscules.
// Deux classements indépendants sont créés en bas de ce fichier :
//  - Scoreboard        : mode classique, tous les scores depuis le début (scores.sql + scores_best.sql)
//  - CompetitiveBoard  : mode compétitif, remis à zéro chaque lundi à 00:00 heure de Paris (scores_competitive.sql)
// - Si config.js contient de vraies clés Supabase : classement PARTAGÉ.
// - Sinon : classement stocké dans ce navigateur uniquement (localStorage), pratique pour tester.
// Le classement hebdomadaire a besoin de weekly.js, à charger avant ce fichier.
const makeScoreboard = (opts) => {
  const LS_KEY = opts.lsKey;
  const weekly = !!opts.weekly;
  const remote = typeof SUPABASE_URL === "string" && typeof SUPABASE_KEY === "string"
    && !SUPABASE_URL.includes("VOTRE-PROJET") && !SUPABASE_KEY.includes("VOTRE_CLE");
  const root = remote ? SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" : null;
  const H = remote ? { apikey: SUPABASE_KEY, ...(SUPABASE_KEY.startsWith("eyJ") ? { Authorization: "Bearer " + SUPABASE_KEY } : {}) } : {};
  const MAX_ROWS = 1000;
  const SESSION = () => { try { return JSON.parse(localStorage.getItem("wm_s")); } catch { return null; } };   // nombre maximum de joueurs pris en compte pour le classement et le calcul du rang

  const readAll = () => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch { return []; } };
  const writeLocal = (a) => { try { localStorage.setItem(LS_KEY, JSON.stringify(a)); } catch {} };
  // En local, les scores de toutes les semaines sont gardés mais seule la semaine demandée est comptée
  const readLocal = (week) => (weekly ? readAll().filter((r) => r.w === week) : readAll());

  async function check(r, step) {
    if (r.ok) return r;
    let t = ""; try { t = (await r.text()).slice(0, 200); } catch {}
    throw new Error("[v4 " + step + "] HTTP " + r.status + (t ? " – " + t : ""));
  }

  // Garde le meilleur score de chaque joueur, trié du meilleur au moins bon
  function bests(list) {
    const m = new Map();
    for (const r of list) {
      const key = String(r.pseudo).trim().toLowerCase();
      const ts = r.created_at ? Date.parse(r.created_at) : (r.t || 0);
      const cur = m.get(key);
      if (!cur || r.score > cur.score || (r.score === cur.score && ts < cur.ts))
        m.set(key, { key, pseudo: r.pseudo, score: r.score, ts, created_at: r.created_at || new Date(r.t || Date.now()).toISOString() });
    }
    return [...m.values()].sort((a, b) => b.score - a.score || a.ts - b.ts);
  }

  // Lit les meilleurs scores d'une semaine précise directement dans la table (classement hebdomadaire uniquement)
  async function fromTable(week, n) {
    const r = await fetch(root + opts.table + "?select=pseudo,score,created_at&week_start=eq." + week + "&order=score.desc,created_at.asc&limit=" + MAX_ROWS, { headers: H });
    await check(r, "lecture");
    return bests(await r.json()).slice(0, n);
  }

  // Liste des meilleurs scores (un par joueur). Utilise la vue ; si elle n'existe pas encore, repli sur la table.
  async function loadBests(n) {
    const week = weekly ? Weekly.weekStart() : null;
    if (!remote) return bests(readLocal(week)).slice(0, n);
    // Classique : vue « un score par joueur » (son meilleur) ; bests() garantit un seul score par pseudo.
    // Compétitif : vue « top 30 + meilleur score de chacun des autres joueurs » : un même compte peut y avoir plusieurs lignes (inchangé).
    let r = await fetch(root + opts.view + "?select=pseudo,score,created_at&order=score.desc,created_at.asc&limit=" + n, { headers: H });
    if (r.status === 404) {
      if (weekly) return fromTable(week, n);
      r = await fetch(root + opts.table + "?select=pseudo,score,created_at&order=score.desc,created_at.asc&limit=" + MAX_ROWS, { headers: H });
      await check(r, "lecture");
      return bests(await r.json()).slice(0, n);
    }
    await check(r, "lecture");
    return weekly ? r.json() : bests(await r.json()).slice(0, n);
  }

  const top = (n = 3) => loadBests(n);
  const all = (n = 100) => loadBests(n);

  // Podium de la semaine précédente (classement hebdomadaire uniquement)
  async function previous(n = 3) {
    const prev = Weekly.prevWeekStart();
    if (!remote) return bests(readLocal(prev)).slice(0, n);
    return fromTable(prev, n);
  }

  // Enregistre le score et renvoie { rank, total, best } : rang du joueur d'après SON MEILLEUR score, parmi tous les joueurs
  async function submit(pseudo, score, proof) {
    pseudo = String(pseudo).trim().slice(0, 16);
    score = Math.max(0, Math.round(score));
    if (!remote) {
      const list = readAll();
      list.push({ pseudo, score, t: Date.now(), ...(weekly ? { w: Weekly.weekStart() } : {}) });
      writeLocal(list);
    } else if (proof && proof.active()) {
      // Partie vérifiée : on envoie les clics, la base recalcule le score (voir secure.js) et c'est ce score-là qui compte
      const res = await proof.finish();
      score = res.score;
    } else {
      // Seuls les comptes enregistrent un score, sous leur pseudo de compte (choisi par la base, pas par le navigateur)
      let s = SESSION();
      if (!s) throw new Error("login");
      if (Date.now() > s.exp && s.refresh) {
        const t = await fetch(root.replace("/rest/v1/", "") + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh }) });
        if (!t.ok) { try { localStorage.removeItem("wm_s"); } catch {} throw new Error("login"); }
        const j = await t.json();
        s = { token: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000, id: j.user.id, email: j.user.email };
        try { localStorage.setItem("wm_s", JSON.stringify(s)); } catch {}
      }
      const r = await fetch(root + "rpc/submit_score", {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + s.token, "Content-Type": "application/json" },
        body: JSON.stringify({ p_mode: weekly ? "competitive" : "solo", p_score: score })
      });
      await check(r, "ajout");
    }
    // Le score est enregistré ; si le calcul du rang échoue, on le dit sans perdre le score
    try {
      const list = await loadBests(MAX_ROWS);
      const key = pseudo.toLowerCase();
      const mine = list.filter((x) => String(x.pseudo).trim().toLowerCase() === key);
      const best = mine.length ? Math.max(...mine.map((x) => x.score)) : score;
      const players = new Set(list.map((x) => String(x.pseudo).trim().toLowerCase()));
      return { rank: new Set(list.filter((x) => x.score > best).map((x) => String(x.pseudo).trim().toLowerCase())).size + 1, total: players.size, best };
    } catch (e) { console.error(e); return { rank: null, total: null, best: score }; }
  }

  return { top, all, previous, submit, shared: remote };
};

const Scoreboard = makeScoreboard({ table: "scores", view: "board_classic", lsKey: "geoguessr_scores_v1", weekly: false });
const CompetitiveBoard = makeScoreboard({ table: "scores_comp", view: "board_comp", lsKey: "geoguessr_scores_comp_v1", weekly: true });
