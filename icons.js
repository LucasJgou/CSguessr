// Affiche l'icône équipée à côté des pseudos (éléments .who et .pill), sans modifier leur texte.
(() => {
  let map = {};
  const st = document.createElement("style"); st.textContent = "[data-icon]::before{content:attr(data-icon) ' '}"; document.head.append(st);
  function paint() {
    document.querySelectorAll(".who, .pill").forEach((e) => {
      const n = e.firstChild;
      const key = n && n.nodeType === 3 ? n.textContent.split(" · ")[0].replace(" ✓", "").trim().toLowerCase() : "";
      const icon = Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
      if (icon) { if (e.dataset.icon !== icon) e.dataset.icon = icon; } else if (e.dataset.icon) delete e.dataset.icon;
    });
  }
  const start = () => {
    new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
    fetch(SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/rpc/pseudo_icons", { method: "POST", headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" }, body: "{}" })
      .then((r) => (r.ok ? r.json() : {})).then((m) => { map = m; paint(); }).catch(() => {});
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
