// Choix des photos d'une partie. Remplace le simple « mélanger puis prendre les 5 premières ».
//
// Problèmes du tirage au hasard pur : avec peu de photos, deux parties de suite montrent presque les mêmes ; et un
// joueur peut revoir une photo alors qu'il en reste qu'il n'a jamais vues.
// Ici, on tire dans un « sac » : chaque photo est montrée une fois avant qu'aucune ne revienne.
//  1. On tire au hasard parmi les photos pas encore vues dans le cycle en cours.
//  2. Quand il n'en reste plus assez, on prend celles qui restent, puis un nouveau cycle commence. Pour compléter, on tire
//     parmi les photos vues le plus anciennement (la moitié la plus ancienne du cycle), jamais parmi celles de la dernière partie.
//  3. Une photo ajoutée entre-temps est tirée en priorité : elle n'est dans aucun cycle.
// L'ordre des manches reste aléatoire, avec un vrai générateur aléatoire du navigateur (crypto), sans biais.
// La mémoire du cycle est gardée dans ce navigateur (localStorage) ; si elle est indisponible, le tirage reste aléatoire.
// Ce fichier se charge aussi dans Node pour les tests (tests/picker.test.js).
(function (root) {
  "use strict";
  const LS_KEY = "csguessr_seen_v1";

  // Entier aléatoire dans [0, n) sans biais (rejet des valeurs qui favoriseraient les petits nombres)
  function randInt(n) {
    const c = typeof crypto !== "undefined" && crypto.getRandomValues ? crypto : null;
    if (!c) return Math.floor(Math.random() * n);
    const max = Math.floor(0x100000000 / n) * n, buf = new Uint32Array(1);
    do { c.getRandomValues(buf); } while (buf[0] >= max);
    return buf[0] % n;
  }

  function shuffle(a, rnd) {
    rnd = rnd || randInt;
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function unique(pool) {   // une photo ne peut pas apparaître deux fois (même fichier)
    const seen = new Set();
    return pool.filter((p) => !seen.has(p.file) && seen.add(p.file));
  }

  // Tirage pur (sans stockage) : renvoie { picked, state }. state = { cycle: [fichiers déjà montrés, du plus ancien au plus récent] }
  function draw(pool, n, state, rnd) {
    rnd = rnd || randInt;
    const all = unique(pool), files = new Set(all.map((p) => p.file));
    n = Math.max(0, Math.min(n, all.length));
    const cycle = ((state && Array.isArray(state.cycle)) ? state.cycle : []).filter((f, i, a) => files.has(f) && a.indexOf(f) === i);
    const inCycle = new Set(cycle);
    const fresh = all.filter((p) => !inCycle.has(p.file));
    let picked, next;
    if (fresh.length >= n) {
      picked = shuffle(fresh, rnd).slice(0, n);
      next = cycle.concat(picked.map((p) => p.file));
    } else {
      const need = n - fresh.length;
      const byFile = new Map(all.map((p) => [p.file, p]));
      const olderHalf = cycle.slice(0, Math.max(need, Math.ceil(cycle.length / 2)));   // vues il y a le plus longtemps
      const others = shuffle(olderHalf, rnd).slice(0, need).map((f) => byFile.get(f));
      picked = fresh.concat(others);
      next = others.map((p) => p.file);   // nouveau cycle : il ne contient que les photos reprises
    }
    return { picked: shuffle(picked, rnd), state: { cycle: next } };
  }

  // Photo de remplacement (photo qui ne charge pas) : jamais une photo exclue, de préférence une photo pas encore vue
  function spareFrom(pool, exclude, state, rnd) {
    rnd = rnd || randInt;
    const ex = new Set(exclude), left = unique(pool).filter((p) => !ex.has(p.file));
    if (!left.length) return { photo: null, state };
    const cycle = (state && Array.isArray(state.cycle)) ? state.cycle : [];
    const inCycle = new Set(cycle), fresh = left.filter((p) => !inCycle.has(p.file));
    const from = fresh.length ? fresh : left;
    const photo = from[rnd(from.length)];
    return { photo, state: { cycle: cycle.filter((f) => f !== photo.file).concat(photo.file) } };
  }

  function load() { try { return JSON.parse(localStorage.getItem(LS_KEY)) || { cycle: [] }; } catch { return { cycle: [] }; } }
  function save(s) { try { localStorage.setItem(LS_KEY, JSON.stringify({ cycle: s.cycle.slice(-500) })); } catch {} }

  function pick(pool, n) { const r = draw(pool, n, load()); save(r.state); return r.picked; }
  function spare(pool, exclude) { const r = spareFrom(pool, exclude, load()); if (r.photo) save(r.state); return r.photo; }

  const api = { pick, spare, draw, spareFrom, shuffle, randInt };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Picker = api;
})(typeof window !== "undefined" ? window : globalThis);
