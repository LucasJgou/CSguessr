// Mode Hardcore : les 6 défis, le barème et le déroulement d'une tentative. Aucune dépendance au navigateur :
// ce fichier se charge aussi dans Node pour les tests (tests/hardcore.test.js).
//
// Les seuils (min) sont des points PAR PHOTO. Barème de jeu.html : 5000 · e^(−d/100), d en mètres :
//   5000 pts = 1 cm ou moins · 4995 pts ≈ 11 cm · 4900 pts ≈ 2 m · 4875 pts ≈ 2,5 m · 4850 pts ≈ 3 m
// `lastMin` : seuil de la dernière manche, s'il est différent de `min`. `maxZoom` : zoom maximal de la carte (20 par défaut).
// `timeline` : durée de chaque manche, si elle change au fil de la tentative (Sablier). `blurPx` : flou de départ de la photo,
// qui se dissipe pendant la manche (Brouillard).
// Les mêmes règles (rounds, min, durée minimale) sont recopiées côté base dans hardcore.sql : si tu changes un seuil ici,
// change-le aussi là-bas, sinon la base refusera le titre.
(function (root) {
  "use strict";
  const MAX_POINTS = 5000, SCALE_M = 100;

  const DEFIS = [
    { id: "d1", name: "Le Marathon Infernal", title: "Forçat du Brasier",
      rounds: 50, seconds: 7, min: 4900, auto: true, minPhotos: 50, same: false, noZoom: false, zoomPhoto: false, flashMs: 0,
      rule: "50 photos, 7 secondes chacune, les photos défilent toutes seules. 4900 points minimum à chaque photo." },
    { id: "d3", name: "Le Plan Figé", title: "Oracle Sans Zoom",
      rounds: 10, seconds: 8, min: 4900, auto: false, minPhotos: 10, same: false, noZoom: true, zoomPhoto: false, flashMs: 0,
      rule: "10 photos, 8 secondes, carte impossible à zoomer. 4900 points minimum à chaque photo (2 m près)." },
    { id: "d4", name: "La Lentille du Chaos", title: "Œil du Chaos",
      rounds: 10, seconds: 10, min: 4850, auto: false, minPhotos: 10, same: false, noZoom: false, zoomPhoto: true, flashMs: 0,
      rule: "10 photos, 10 secondes. La photo est agrandie au hasard sur un détail. 4850 points minimum à chaque photo." },
    { id: "d5", name: "L'Éclair Noir", title: "Rétine d'Éclair",
      rounds: 15, seconds: 10, min: 4875, auto: false, minPhotos: 15, same: false, noZoom: false, zoomPhoto: false, flashMs: 100, maskMs: 120,
      rule: "15 photos visibles 0,1 seconde seulement, effacées par un brouillage, puis 10 secondes pour placer le point. 4875 points minimum à chaque photo." },
    { id: "d6", name: "Le Sablier Maudit", title: "Veilleur du Sablier",
      rounds: 10, seconds: 12, timeline: [12, 11, 10, 9, 8, 7, 6, 5, 4, 3], min: 4850, auto: false, minPhotos: 10, same: false, noZoom: false, zoomPhoto: false, flashMs: 0,
      rule: "10 photos, et le temps fond à chaque manche : 12 secondes pour la première, puis 11, 10… jusqu'à 3 secondes pour la dernière. 4850 points minimum à chaque photo." },
    { id: "d7", name: "Le Brouillard Éternel", title: "Voyant du Brouillard",
      rounds: 10, seconds: 10, blurPx: 30, min: 4850, auto: false, minPhotos: 10, same: false, noZoom: false, zoomPhoto: false, flashMs: 0,
      rule: "10 photos, 10 secondes. La photo est noyée dans un brouillage épais qui ne se dissipe que peu à peu : plus tu attends, plus elle est nette, mais le temps file. 4850 points minimum à chaque photo." },
  ];
  const COSMIC = {
    id: "cosmic", title: "Obédient Créateur de la Matière Cosmique et de CSguessr", short: "Obédient Créateur",
    rule: "Réussir les 6 défis.",
  };
  const ZOOM_SCALE = 3;           // défi 4 : agrandissement de la photo
  const FIXED_MAP_ZOOM = 17;      // défi 3 : zoom imposé de la carte (≈ 0,8 m par pixel)

  const defiById = (id) => DEFIS.find((d) => d.id === id) || null;
  // Durée (en secondes) de la manche i
  const secondsFor = (defi, i) => (defi.timeline ? defi.timeline[Math.min(i, defi.timeline.length - 1)] : defi.seconds);
  // Seuil de points de la manche i (0 = première) : la dernière peut être plus exigeante.
  const minFor = (defi, i) => (defi.lastMin && i === defi.rounds - 1 ? defi.lastMin : defi.min);

  function distance(a, b) {   // haversine, en mètres (identique à jeu.html)
    const R = 6371000, r = Math.PI / 180;
    const dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  const pointsFor = (d) => Math.round(MAX_POINTS * Math.exp(-d / SCALE_M));
  // Distance maximale (m) pour atteindre `min` points
  const reachM = (min) => -Math.log((min - 0.5) / MAX_POINTS) * SCALE_M;

  function randInt(n) {
    const c = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : null;
    if (!c) return Math.floor(Math.random() * n);
    const max = Math.floor(0x100000000 / n) * n, buf = new Uint32Array(1);
    do { c.getRandomValues(buf); } while (buf[0] >= max);
    return buf[0] % n;
  }
  function shuffle(a, rnd) {
    rnd = rnd || randInt; a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const unique = (pool) => { const s = new Set(); return pool.filter((p) => !s.has(p.file) && s.add(p.file)); };

  // Un défi est jouable s'il y a assez de photos différentes
  function availability(defi, pool) {
    const have = unique(pool || []).length;
    return { ok: have >= defi.minPhotos, have, need: defi.minPhotos };
  }

  // Photos d'une tentative (une entrée par manche). rnd(n) → entier dans [0, n) : injecté pour les tests.
  // `fixed` : photo à reprendre telle quelle (défi à photo persistante), si elle est encore dans la base.
  function buildPhotos(defi, pool, rnd, fixed) {
    rnd = rnd || randInt;
    const u = unique(pool);
    if (u.length < defi.minPhotos) throw new Error("pas assez de photos : " + u.length + " / " + defi.minPhotos);
    let list;
    if (defi.same) { const p = (fixed && u.find((x) => x.file === fixed)) || u[rnd(u.length)]; list = Array.from({ length: defi.rounds }, () => ({ ...p })); }
    else list = shuffle(u, rnd).slice(0, defi.rounds).map((p) => ({ ...p }));
    if (defi.zoomPhoto) list.forEach((p) => { p.zoom = { x: 0.15 + 0.7 * (rnd(1000) / 999), y: 0.15 + 0.7 * (rnd(1000) / 999), scale: ZOOM_SCALE }; });
    return list;
  }

  // Une tentative : on enchaîne les manches jusqu'à une réussite totale ou au premier point sous le seuil.
  // Clé d'une photo côté base : « photos/photo_N.jpg » (locale) ou chemin dans le stockage (photo ajoutée par un joueur)
  const MARK = "/storage/v1/object/public/photos/";
  const photoKey = (file) => { const i = String(file).indexOf(MARK); return i < 0 ? String(file) : String(file).slice(i + MARK.length); };

  function createRun(defi, pool, rnd, fixed) {
    const photos = buildPhotos(defi, pool, rnd, fixed);
    const run = { defi, photos, round: 0, points: [], log: [], status: "playing", failedAt: null };
    run.current = () => photos[run.round];
    // guess = {lat, lng} ou null (temps écoulé sans point placé : 0 point, donc échec)
    run.submit = (guess) => {
      if (run.status !== "playing") throw new Error("tentative terminée");
      const target = photos[run.round];
      const d = guess ? distance(guess, target) : null;
      const pts = guess ? pointsFor(d) : 0;
      run.points.push(pts);
      // Preuve envoyée à la base, qui recalcule les points elle-même : photo + endroit cliqué (jamais le score)
      run.log.push({ f: photoKey(target.file), lat: guess ? guess.lat : null, lng: guess ? guess.lng : null });
      const need = minFor(defi, run.round);
      const ok = pts >= need;
      const last = run.round === photos.length - 1;
      if (!ok) { run.status = "failed"; run.failedAt = run.round; }
      else if (last) run.status = "won";
      else run.round++;
      return { pts, d, ok, need, finished: run.status !== "playing", status: run.status };
    };
    return run;
  }

  // Version anglaise des noms, titres et règles (affichée quand la langue du site est « en » ; sinon le français ci-dessus)
  const EN = {
    d1: { name: "The Infernal Marathon", title: "Brazier Convict", rule: "50 photos, 7 seconds each, the photos scroll by on their own. 4900 points minimum on every photo." },
    d3: { name: "The Frozen Map", title: "Zoomless Oracle", rule: "10 photos, 8 seconds, a map you cannot zoom. 4900 points minimum on every photo (within 2 m)." },
    d4: { name: "The Lens of Chaos", title: "Eye of Chaos", rule: "10 photos, 10 seconds. The photo is enlarged at random on a detail. 4850 points minimum on every photo." },
    d5: { name: "The Black Flash", title: "Lightning Retina", rule: "15 photos shown for only 0.1 seconds, wiped by a burst of static, then 10 seconds to place your point. 4875 points minimum on every photo." },
    d6: { name: "The Cursed Hourglass", title: "Hourglass Watcher", rule: "10 photos, and time melts away each round: 12 seconds for the first, then 11, 10… down to 3 seconds for the last. 4850 points minimum on every photo." },
    d7: { name: "The Eternal Fog", title: "Seer of the Fog", rule: "10 photos, 10 seconds. The photo is drowned in a thick blur that clears only gradually: the longer you wait, the sharper it gets, but time is running out. 4850 points minimum on every photo." },
    cosmic: { title: "Obedient Creator of Cosmic Matter and of CSguessr", short: "Obedient Creator", rule: "Complete all 6 challenges." },
  };
  const isEn = () => typeof root.getLang === "function" && root.getLang() === "en";
  // Texte d'un défi (ou du titre ultime) dans la langue du site : loc(defi, "name" | "title" | "rule" | "short")
  const loc = (o, f) => (isEn() && EN[o.id] && EN[o.id][f]) || o[f];

  // Titre affiché à côté du pseudo : le plus rare. Entrée : liste d'identifiants de défis gagnés.
  function bestTitle(won) {
    const ids = (won || []).filter((id) => defiById(id));
    if (!ids.length) return null;
    if (DEFIS.every((d) => ids.includes(d.id))) return { id: COSMIC.id, text: loc(COSMIC, "title"), short: loc(COSMIC, "short"), cosmic: true, count: ids.length };
    const best = DEFIS.filter((d) => ids.includes(d.id)).pop();
    return { id: best.id, text: loc(best, "title"), short: loc(best, "title"), cosmic: false, count: ids.length };
  }

  // Titre choisi par le joueur. equipped : null/« auto » = le plus rare ; « none » = aucun ; « cosmic » ou un identifiant de défi gagné.
  // Un choix devenu invalide (titre non gagné) retombe sur le titre automatique.
  function chosenTitle(won, equipped) {
    const ids = (won || []).filter((id) => defiById(id));
    if (equipped === "none") return null;
    const auto = bestTitle(ids);
    if (!auto) return null;
    if (equipped === COSMIC.id) return auto;   // le titre ultime n'existe que si tout est gagné : « auto » le donne déjà
    const d = equipped && ids.includes(equipped) ? defiById(equipped) : null;
    return d ? { id: d.id, text: loc(d, "title"), short: loc(d, "title"), cosmic: false, count: ids.length } : auto;
  }
  // Choix proposés dans le sélecteur : [{ value, label }]
  function titleChoices(won) {
    const ids = (won || []).filter((id) => defiById(id));
    const out = [{ value: "auto", label: "Automatique (le plus rare)" }, { value: "none", label: "Aucun titre" }];
    DEFIS.filter((d) => ids.includes(d.id)).forEach((d) => out.push({ value: d.id, label: loc(d, "title") }));
    if (DEFIS.every((d) => ids.includes(d.id))) out.push({ value: COSMIC.id, label: loc(COSMIC, "title") });
    return out;
  }

  const api = { MAX_POINTS, SCALE_M, DEFIS, COSMIC, ZOOM_SCALE, FIXED_MAP_ZOOM, defiById, minFor, secondsFor, distance, pointsFor, reachM,
                availability, buildPhotos, createRun, bestTitle, chosenTitle, titleChoices, loc, photoKey };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Hardcore = api;
})(typeof self !== "undefined" ? self : this);
