// Icône de joueur à côté des pseudos (éléments .who et .pill), dans un cadre dont l'éclat dépend de la difficulté de la quête.
// Niveaux : base (icône par défaut) < bronze < argent < or < légendaire. Le texte du pseudo n'est jamais modifié.
(() => {
  let map = {};
  const css = `
  [data-icon]::before{content:attr(data-icon);display:inline-grid;place-items:center;box-sizing:border-box;width:1.7em;height:1.7em;margin-right:.45em;vertical-align:middle;
    border-radius:50%;font-size:.95em;line-height:1;color:#fff;background:#2a3d45;border:2px solid #5c7078;font-style:normal}
  [data-tier=bronze]::before{background:radial-gradient(circle at 30% 25%,#e7a46a,#8a4f22);border-color:#c8763a;box-shadow:0 0 0 1px #3a1f0c,0 0 6px rgba(200,118,58,.55)}
  [data-tier=argent]::before{background:radial-gradient(circle at 30% 25%,#f4f7fa,#8795a3);border-color:#dfe7ee;box-shadow:0 0 0 1px #2c3640,0 0 9px rgba(223,231,238,.7)}
  [data-tier=or]::before{background:radial-gradient(circle at 30% 25%,#fff0a8,#c8901a);border-color:#ffd24a;box-shadow:0 0 0 1px #5a3d00,0 0 12px rgba(255,210,74,.85),inset 0 0 6px rgba(255,255,255,.5)}
  [data-tier=legendaire]::before{background:radial-gradient(circle at 50% 35%,#2a0d4a,#080214);border:2px solid transparent;
    background-image:radial-gradient(circle at 50% 35%,#3a1266,#080214),conic-gradient(from var(--a,0deg),#ff3d81,#ffd24a,#3dffb0,#3db8ff,#a73dff,#ff3d81);
    background-origin:border-box;background-clip:padding-box,border-box;box-shadow:0 0 14px rgba(167,61,255,.9),0 0 4px #fff;animation:wm-tier 3s linear infinite}
  @property --a{syntax:"<angle>";initial-value:0deg;inherits:false}
  @keyframes wm-tier{to{--a:360deg}}
  @media (prefers-reduced-motion:reduce){[data-tier=legendaire]::before{animation:none}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.append(st);
  function paint() {
    document.querySelectorAll(".who, .pill").forEach((e) => {
      const n = e.firstChild;
      const key = n && n.nodeType === 3 ? n.textContent.split(" · ")[0].replace(" ✓", "").trim().toLowerCase() : "";
      const b = Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
      if (b) { if (e.dataset.icon !== b.i) e.dataset.icon = b.i; if (e.dataset.tier !== b.t) e.dataset.tier = b.t; }
      else { if (e.dataset.icon) delete e.dataset.icon; if (e.dataset.tier) delete e.dataset.tier; }
    });
  }
  const start = () => {
    new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
    fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/player_badges", { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: "{}" })
      .then((r) => (r.ok ? r.json() : {})).then((m) => { map = m; paint(); }).catch(() => {});
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
