/* Zoom de la photo SEULEMENT.
 * Sans ça, pincer la photo (ou faire un pincement sur le pavé tactile) zoomait toute la page, carte comprise :
 * la carte devenait plus grande et donc plus précise. Ici :
 *  - le zoom de la page est bloqué pendant la partie (pincement, Ctrl + molette) ;
 *  - la photo a son propre zoom (pincement, molette / pincement du pavé tactile, glisser pour se déplacer),
 *    qui ne touche jamais à la carte.
 * (Le zoom du navigateur au clavier, Ctrl +/−, reste possible : il sert aussi à l'accessibilité.)
 */
(function () {
  "use strict";
  // ---- 1. Blocage du zoom de la page ----
  // Safari (iPhone, iPad, Mac) envoie des événements « gesture » pour le pincement de page.
  ["gesturestart", "gesturechange", "gestureend"].forEach((n) => document.addEventListener(n, (e) => e.preventDefault(), { passive: false }));
  // Chrome / Firefox : le pincement du pavé tactile arrive comme une molette avec Ctrl.
  document.addEventListener("wheel", (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
  // Au doigt, un pincement à deux doigts n'importe où hors de la carte (qui a son propre zoom) ne zoome pas la page.
  document.addEventListener("touchmove", (e) => { if (e.touches.length > 1 && e.scale !== undefined && e.scale !== 1 && !e.target.closest(".leaflet-container")) e.preventDefault(); }, { passive: false });

  // ---- 2. Zoom de la photo ----
  const MAX = 5;
  const PhotoZoom = {
    attach(stage, img) {
      let s = 1, x = 0, y = 0, gestured = false;
      const pts = new Map();   // pointeurs actifs : id -> {x, y}
      let startDist = 0, startScale = 1, last = null, downAt = 0, moved = 0;
      stage.style.touchAction = "none";
      img.style.transformOrigin = "50% 50%"; img.style.willChange = "transform";
      img.draggable = false;

      const apply = () => {
        const r = stage.getBoundingClientRect(), mx = (s - 1) * r.width / 2, my = (s - 1) * r.height / 2;
        x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
        img.style.transform = s === 1 ? "" : "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) scale(" + s.toFixed(3) + ")";
        stage.classList.toggle("pz", s > 1);
      };
      // zoom autour d'un point de l'écran (cx, cy)
      const zoomAt = (ns, cx, cy) => {
        ns = Math.max(1, Math.min(MAX, ns));
        const r = stage.getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2), k = ns / s;
        x = ox - (ox - x) * k; y = oy - (oy - y) * k; s = ns;
        if (s === 1) { x = 0; y = 0; }
        apply();
      };
      const dist = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      const mid = () => { const [a, b] = [...pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };

      stage.addEventListener("pointerdown", (e) => {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size === 1) { downAt = Date.now(); moved = 0; gestured = false; last = { x: e.clientX, y: e.clientY }; }
        if (pts.size === 2) { startDist = dist(); startScale = s; gestured = true; last = mid(); }
      });
      stage.addEventListener("pointermove", (e) => {
        if (!pts.has(e.pointerId)) return;
        pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pts.size >= 2) {                       // pincement : zoom + déplacement du centre
          const m = mid(); zoomAt(startScale * dist() / (startDist || 1), m.x, m.y);
          x += m.x - last.x; y += m.y - last.y; last = m; apply();
        } else if (s > 1 && last) {                // un doigt / la souris sur une photo zoomée : on la fait glisser
          const dx = e.clientX - last.x, dy = e.clientY - last.y; moved += Math.abs(dx) + Math.abs(dy);
          if (moved > 6) gestured = true;
          x += dx; y += dy; last = { x: e.clientX, y: e.clientY }; apply();
        } else if (last) { moved += Math.abs(e.clientX - last.x) + Math.abs(e.clientY - last.y); last = { x: e.clientX, y: e.clientY }; if (moved > 10) gestured = true; }
      });
      const up = (e) => {
        pts.delete(e.pointerId);
        if (pts.size === 1) last = { ...[...pts.values()][0] };
        if (pts.size === 0) setTimeout(() => { gestured = false; }, 0);
      };
      stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up); stage.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") up(e); });

      // Molette (souris) et pincement du pavé tactile (Chrome, Firefox) : zoom de la photo, centré sur le curseur
      stage.addEventListener("wheel", (e) => {
        if (e.target.closest("#mapwrap, #hud, .endcard, .startcard, #result")) return;
        e.preventDefault();
        zoomAt(s * Math.exp(-e.deltaY * (e.ctrlKey ? 0.012 : 0.0016)), e.clientX, e.clientY);
      }, { passive: false });
      // Pincement du pavé tactile sous Safari (Mac)
      let gs = 1;
      stage.addEventListener("gesturestart", () => { gs = s; });
      stage.addEventListener("gesturechange", (e) => { if (!pts.size) zoomAt(gs * e.scale, e.clientX || innerWidth / 2, e.clientY || innerHeight / 2); });

      // Un glissement ou un pincement ne doit pas compter comme un « clic » (qui agrandit la photo / replie la carte).
      // Et un clic sur une photo déjà zoomée la remet simplement à sa taille normale.
      stage.addEventListener("click", (e) => {
        if (gestured) { e.stopImmediatePropagation(); return; }
        if (s > 1 && e.target === img) { e.stopImmediatePropagation(); this.reset(); }
      }, true);

      this.reset = () => { s = 1; x = 0; y = 0; apply(); };
      this.scale = () => s;
      return this;
    },
  };
  window.PhotoZoom = PhotoZoom;

  // ---- 3. Zoom de la carte au pincement du pavé tactile (Safari sur Mac) ----
  // Safari ne traduit pas ce pincement en molette : il envoie des événements « gesture », que Leaflet ignore.
  // Avant, ce pincement zoomait donc la page entière. Maintenant que le zoom de page est bloqué, on le branche sur la carte.
  window.MapGestures = {
    attach(map) {
      const el = map.getContainer(); let base = 1;
      el.addEventListener("gesturestart", (e) => { base = 1; e.preventDefault(); });
      el.addEventListener("gesturechange", (e) => {
        e.preventDefault();
        const r = e.scale / base; if (r < 1.2 && r > 0.83) return;
        const b = el.getBoundingClientRect(), pt = L.point((e.clientX || b.left + b.width / 2) - b.left, (e.clientY || b.top + b.height / 2) - b.top);
        map.setZoomAround(pt, map.getZoom() + (r > 1 ? 1 : -1)); base = e.scale;
      });
    },
  };
})();
