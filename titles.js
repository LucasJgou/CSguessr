// Titres Hardcore à côté des pseudos + petit client Supabase (même session « wm_s » que claim.js et WikiCS).
// Dépend de config.js (SUPABASE_URL, SUPABASE_KEY) et de hardcore-core.js.
//   await HCTitles.load();              // une fois
//   HCTitles.decorate(spanDuPseudo);    // ajoute l'étiquette après le texte du pseudo, s'il y en a une
//   await HCApi.rpc("my_hardcore");     // appel d'une fonction de la base, avec la session du joueur
(function (root) {
  "use strict";
  const KEY = "wm_s";
  const ok = typeof SUPABASE_URL === "string" && typeof SUPABASE_KEY === "string"
    && !SUPABASE_URL.includes("VOTRE-PROJET") && !SUPABASE_KEY.includes("VOTRE_CLE");
  const base = ok ? SUPABASE_URL.replace(/\/$/, "") : "";

  const getS = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const setS = (s) => { try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {} };

  async function token() {
    let s = getS(); if (!s) return null;
    if (Date.now() > s.exp) {
      try {
        const r = await fetch(base + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ refresh_token: s.refresh }) });
        const j = await r.json(); if (!r.ok) throw new Error("refresh");
        setS({ token: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000 - 60000, id: j.user.id, email: j.user.email });
        s = getS();
      } catch { setS(null); return null; }
    }
    return s && s.token;
  }

  const HCApi = {
    configured: ok,
    loggedIn: () => ok && !!getS(),
    async rpc(name, body) {
      if (!ok) throw new Error("base non configurée");
      const t = await token();
      const r = await fetch(base + "/rest/v1/rpc/" + name, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json", ...(t ? { Authorization: "Bearer " + t } : {}) },
        body: JSON.stringify(body || {}),
        signal: AbortSignal.timeout(8000),
      });
      const text = await r.text();
      if (!r.ok) { let m = text; try { m = JSON.parse(text).message || text; } catch {} throw new Error(m); }
      return text ? JSON.parse(text) : null;
    },
  };

  // Style « flammes » : italique, dégradé animé qui vacille. Désactivé si le système demande moins d'animations.
  const style = document.createElement("style");
  style.textContent = `
  .hc-title{display:inline-block;margin-left:.45em;font-style:italic;font-weight:800;font-size:.82em;letter-spacing:.02em;white-space:nowrap;vertical-align:baseline;
    background:linear-gradient(100deg,#ff2d00 0%,#ff7a00 28%,#ffd23a 50%,#ff7a00 72%,#ff2d00 100%);background-size:220% 100%;
    -webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;
    filter:drop-shadow(0 0 3px rgba(255,90,0,.75)) drop-shadow(0 -1px 5px rgba(255,160,0,.55));
    animation:hc-fire 2.2s ease-in-out infinite alternate,hc-flick 1.7s steps(1,end) infinite}
  .hc-title.open{white-space:normal;font-size:.78em;line-height:1.3;max-width:100%}
  .hc-title.cosmic{background:linear-gradient(100deg,#7b5cff 0%,#3de0ff 30%,#ffffff 50%,#ff5ce1 72%,#7b5cff 100%);background-size:240% 100%;-webkit-background-clip:text;background-clip:text;   /* le raccourci « background » remet background-clip à zéro */
    filter:drop-shadow(0 0 4px rgba(120,100,255,.9)) drop-shadow(0 0 9px rgba(61,224,255,.5));animation:hc-fire 3.4s ease-in-out infinite alternate}
  @keyframes hc-fire{from{background-position:0% 50%}to{background-position:100% 50%}}
  @keyframes hc-flick{0%,100%{opacity:1}43%{opacity:.86}46%{opacity:1}78%{opacity:.9}80%{opacity:1}}
  @media (prefers-reduced-motion:reduce){.hc-title,.hc-title.cosmic{animation:none}}`;
  document.head.appendChild(style);

  let map = {};   // pseudo en minuscules → { d: [défis gagnés], c: bool }
  const HCTitles = {
    async load() {
      if (!ok) return map;
      try {
        const r = await fetch(base + "/rest/v1/rpc/hardcore_titles", { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: "{}", signal: AbortSignal.timeout(5000) });
        if (r.ok) map = (await r.json()) || {};
      } catch {}
      return map;
    },
    // Titre à afficher pour un pseudo (le plus rare), ou null
    of(pseudo) {
      const e = map[String(pseudo || "").trim().toLowerCase()];
      return e && root.Hardcore ? root.Hardcore.chosenTitle(e.d, e.e) : null;
    },
    // Étiquette (élément) pour un pseudo, ou null. Texte court dans les listes, nom complet au survol.
    badge(pseudo) {
      const t = HCTitles.of(pseudo); if (!t) return null;
      const s = document.createElement("span");
      s.className = "hc-title" + (t.cosmic ? " cosmic" : "");
      s.textContent = (t.cosmic ? "✦ " : "🔥 ") + t.short;
      s.title = t.text + (t.cosmic ? "" : " — " + t.count + "/" + root.Hardcore.DEFIS.length + (typeof root.getLang === "function" && root.getLang() === "en" ? " Hardcore challenges" : " défis Hardcore"));
      // Un clic (ou Entrée) déplie le titre en entier, un second clic le replie : utile au doigt, où l'info-bulle n'existe pas.
      const mark = t.cosmic ? "✦ " : "🔥 ", short = mark + t.short, full = mark + t.text;
      s.tabIndex = 0; s.setAttribute("role", "button"); s.setAttribute("aria-expanded", "false"); s.style.cursor = "pointer";
      const toggle = (e) => { e.preventDefault(); e.stopPropagation(); const open = s.classList.toggle("open"); s.textContent = open ? full : short; s.setAttribute("aria-expanded", String(open)); };
      s.addEventListener("click", toggle);
      s.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") toggle(e); });
      return s;
    },
    decorate(el, pseudo) {
      const b = HCTitles.badge(pseudo !== undefined ? pseudo : el.textContent);
      if (b) el.appendChild(b);
      return el;
    },
  };
  root.HCApi = HCApi; root.HCTitles = HCTitles;
})(typeof self !== "undefined" ? self : this);
