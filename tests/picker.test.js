// Tests du choix des photos : node tests/picker.test.js
"use strict";
const assert = require("node:assert/strict");
const P = require("../picker.js");

// Générateur reproductible, pour que les tests donnent toujours le même résultat
function seeded(seed) {
  let a = seed >>> 0;
  return (n) => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
};
const mk = (k) => Array.from({ length: k }, (_, i) => ({ file: "photos/photo_" + (i + 1) + ".jpg", lat: 48.7, lng: 2.16 }));
const names = (arr) => arr.map((p) => p.file);

const tests = [];
const test = (n, f) => tests.push([n, f]);

test("une partie n'a jamais deux fois la même photo, et jamais plus que le nombre disponible", () => {
  const rnd = seeded(1); let st = { cycle: [] };
  for (let g = 0; g < 200; g++) {
    const r = P.draw(mk(8), 5, st, rnd); st = r.state;
    assert.equal(r.picked.length, 5);
    assert.equal(new Set(names(r.picked)).size, 5);
  }
  assert.equal(P.draw(mk(3), 5, { cycle: [] }, seeded(2)).picked.length, 3);
  assert.equal(P.draw([], 5, { cycle: [] }, seeded(3)).picked.length, 0);
});

test("les doublons dans la liste (même fichier) sont ignorés", () => {
  const pool = mk(4).concat(mk(4));
  const r = P.draw(pool, 4, { cycle: [] }, seeded(4));
  assert.equal(new Set(names(r.picked)).size, 4);
});

test("chaque photo est montrée une fois avant qu'aucune ne revienne (10 photos, 5 par partie)", () => {
  const rnd = seeded(5); let st = { cycle: [] };
  const g1 = P.draw(mk(10), 5, st, rnd); st = g1.state;
  const g2 = P.draw(mk(10), 5, st, rnd); st = g2.state;
  assert.equal(new Set(names(g1.picked).concat(names(g2.picked))).size, 10);   // deux parties = les 10 photos, sans répétition
  const g3 = P.draw(mk(10), 5, st, rnd);                                        // nouveau cycle
  assert.equal(g3.picked.length, 5);
});

test("6 photos, 5 par partie : deux parties de suite couvrent toujours les 6 photos", () => {
  const rnd = seeded(6); let st = { cycle: [] }, prev = null;
  for (let g = 0; g < 300; g++) {
    const r = P.draw(mk(6), 5, st, rnd); st = r.state;
    if (prev) assert.equal(new Set(names(r.picked).concat(prev)).size, 6, "partie " + g);
    prev = names(r.picked);
  }
});

test("équité : sur 2000 parties, chaque photo est montrée à peu près le même nombre de fois", () => {
  const rnd = seeded(7), counts = {}; let st = { cycle: [] };
  for (let g = 0; g < 2000; g++) { const r = P.draw(mk(12), 5, st, rnd); st = r.state; names(r.picked).forEach((f) => { counts[f] = (counts[f] || 0) + 1; }); }
  const v = Object.values(counts); assert.equal(v.length, 12);
  assert.ok(Math.max(...v) - Math.min(...v) <= 2, "écart " + (Math.max(...v) - Math.min(...v)));   // 2000×5/12 ≈ 833 chacune
});

test("à la fin d'un cycle, les photos reprises viennent de la moitié la plus ancienne, pas de la dernière partie", () => {
  const rnd = seeded(8); let st = { cycle: [] }; const history = [];
  for (let g = 0; g < 3; g++) { const r = P.draw(mk(20), 6, st, rnd); st = r.state; history.push(names(r.picked)); }   // 18 photos vues, 2 neuves
  const last = new Set(history[2]);
  for (let t = 0; t < 100; t++) {
    const r = P.draw(mk(20), 6, st, seeded(100 + t));
    const reused = names(r.picked).filter((f) => st.cycle.includes(f));
    assert.equal(reused.length, 4);
    reused.forEach((f) => assert.ok(!last.has(f), f + " vient de la partie précédente"));
  }
});

test("une photo ajoutée est tirée dès la partie suivante", () => {
  const rnd = seeded(9); let st = { cycle: [] };
  const g1 = P.draw(mk(6), 5, st, rnd); st = g1.state;
  const pool = mk(6).concat([{ file: "https://x/storage/v1/object/public/photos/new.jpg", lat: 48.7, lng: 2.16 }]);
  const g2 = P.draw(pool, 5, st, rnd);
  assert.ok(names(g2.picked).includes("https://x/storage/v1/object/public/photos/new.jpg"));
});

test("une photo supprimée est oubliée sans erreur ; une mémoire absente ou abîmée est acceptée", () => {
  const r = P.draw(mk(5), 5, { cycle: ["photos/photo_99.jpg", "photos/photo_1.jpg", "photos/photo_1.jpg"] }, seeded(10));
  assert.equal(r.picked.length, 5);
  assert.ok(!r.state.cycle.includes("photos/photo_99.jpg"));
  [undefined, null, {}, { cycle: "x" }, { cycle: [1, null, {}] }].forEach((bad) => assert.equal(P.draw(mk(5), 5, bad, seeded(11)).picked.length, 5));
});

test("photo de remplacement : jamais une photo exclue, de préférence une photo neuve, null s'il n'y en a plus", () => {
  const pool = mk(6), order = pool.slice(0, 5), ex = names(order);
  assert.equal(P.spareFrom(pool, ex, { cycle: ex }, seeded(12)).photo.file, "photos/photo_6.jpg");
  const a = P.spareFrom(pool, ["photos/photo_1.jpg"], { cycle: ["photos/photo_2.jpg", "photos/photo_3.jpg"] }, seeded(13));
  assert.ok(!["photos/photo_1.jpg", "photos/photo_2.jpg", "photos/photo_3.jpg"].includes(a.photo.file));
  assert.equal(P.spareFrom(pool, names(pool), { cycle: [] }, seeded(14)).photo, null);
});

test("randInt est sans biais (6 valeurs, 60 000 tirages)", () => {
  const c = new Array(6).fill(0);
  for (let i = 0; i < 60000; i++) c[P.randInt(6)]++;
  c.forEach((x) => assert.ok(Math.abs(x - 10000) < 600, "effectif " + x));
  for (let i = 0; i < 1000; i++) { const x = P.randInt(7); assert.ok(Number.isInteger(x) && x >= 0 && x < 7); }
});

test("pick/spare sans localStorage (Node, navigation privée) : tirage aléatoire valide", () => {
  const r = P.pick(mk(8), 5);
  assert.equal(new Set(names(r)).size, 5);
  assert.ok(P.spare(mk(8), names(r)) !== undefined);
});

(() => {
  let failed = 0;
  for (const [n, f] of tests) {
    try { f(); console.log("ok   -", n); } catch (e) { failed++; console.log("FAIL -", n, "\n      ", (e.stack || e).toString().split("\n").slice(0, 4).join("\n       ")); }
  }
  console.log(failed ? "\n" + failed + " test(s) en échec" : "\nTous les tests passent (" + tests.length + ")");
  process.exit(failed ? 1 : 0);
})();
