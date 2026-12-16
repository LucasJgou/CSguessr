// Tests du mode Hardcore : node tests/hardcore.test.js
"use strict";
const assert = require("node:assert/strict");
const H = require("../hardcore-core.js");

function seeded(seed) {
  let a = seed >>> 0;
  return (n) => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
}
const mk = (k) => Array.from({ length: k }, (_, i) => ({ file: "p" + (i + 1) + ".jpg", lat: 48.70 + i * 0.0003, lng: 2.16 }));
const D = (id) => H.defiById(id);
// Un point à d mètres plein nord de la cible
const north = (p, m) => ({ lat: p.lat + m / 111195, lng: p.lng });

const tests = [];
const test = (n, f) => tests.push([n, f]);

test("Marathon : 50 photos de 7 secondes, 4900 points", () => {
  const d = D("d1");
  assert.equal(d.rounds, 50); assert.equal(H.secondsFor(d, 0), 7); assert.equal(H.secondsFor(d, 49), 7); assert.equal(d.min, 4900);
});

test("Sablier : 10 manches, 12 s puis 11, 10… jusqu'à 3 s, 4850 points", () => {
  const d = D("d6");
  assert.equal(d.rounds, 10); assert.equal(d.min, 4850); assert.equal(d.timeline.length, d.rounds);
  assert.deepEqual([0, 1, 2, 9].map((i) => H.secondsFor(d, i)), [12, 11, 10, 3]);
  for (let i = 1; i < d.rounds; i++) assert.equal(d.timeline[i], d.timeline[i - 1] - 1);
  assert.equal(H.buildPhotos(d, mk(20), seeded(30)).length, 10);
  const run = H.createRun(d, mk(12), seeded(31));
  assert.equal(run.submit(north(run.current(), 2)).ok, true);
  assert.equal(H.secondsFor(D("d3"), 5), 8);   // durée fixe pour les autres défis
});

test("Brouillard : 10 manches de 10 s, flou de départ, 4850 points", () => {
  const d = D("d7");
  assert.equal(d.rounds, 10); assert.equal(H.secondsFor(d, 3), 10); assert.equal(d.min, 4850); assert.ok(d.blurPx >= 20);
  assert.equal(H.buildPhotos(d, mk(20), seeded(32)).length, 10);
  assert.equal(D("d4").blurPx, undefined);
  const run = H.createRun(d, mk(12), seeded(33));
  assert.equal(run.submit(north(run.current(), 4)).ok, false);   // 4 m : 4 808 < 4 850
});

test("titre au choix : automatique, aucun, ou un titre gagné ; un choix non gagné retombe sur l'automatique", () => {
  const won = ["d1", "d3"];
  assert.equal(H.chosenTitle(won, null).id, "d3");           // automatique = le plus rare
  assert.equal(H.chosenTitle(won, "d1").short, "Forçat du Brasier");
  assert.equal(H.chosenTitle(won, "none"), null);
  assert.equal(H.chosenTitle(won, "d5").id, "d3");           // d5 non gagné
  assert.equal(H.chosenTitle(won, "cosmic").id, "d3");       // titre ultime non gagné
  assert.equal(H.chosenTitle([], "d1"), null);
  const all = ["d1", "d3", "d4", "d5", "d6", "d7"];
  assert.equal(H.chosenTitle(all, "d4").id, "d4");
  assert.equal(H.chosenTitle(all, "cosmic").cosmic, true);
  assert.deepEqual(H.titleChoices(won).map((c) => c.value), ["auto", "none", "d1", "d3"]);
  assert.deepEqual(H.titleChoices(all).map((c) => c.value), ["auto", "none", "d1", "d3", "d4", "d5", "d6", "d7", "cosmic"]);
});

test("défi 3 à 4900 : 1,9 m passe, 2,2 m échoue", () => {
  assert.equal(D("d3").min, 4900);
  const run = H.createRun(D("d3"), mk(12), seeded(11));
  assert.equal(run.submit(north(run.current(), 1.9)).ok, true);
  assert.equal(run.submit(north(run.current(), 2.2)).ok, false);
});

test("barème identique à jeu.html : 0 m → 5000, 100 m → 1839", () => {
  assert.equal(H.pointsFor(0), 5000);
  assert.equal(H.pointsFor(100), Math.round(5000 * Math.exp(-1)));
});

test("seuils en mètres : 4900 ≈ 2 m, 4850 ≈ 3 m, 4750 ≈ 5 m, 4990 ≈ 0,2 m", () => {
  assert.ok(Math.abs(H.reachM(4900) - 2.02) < 0.02);
  assert.ok(Math.abs(H.reachM(4850) - 3.05) < 0.02);
  assert.ok(Math.abs(H.reachM(4750) - 5.13) < 0.05);
  assert.ok(Math.abs(H.reachM(4990) - 0.21) < 0.02);
  // 5000 exact exigerait moins de 1 cm : hors de portée d'un clic
  assert.ok(H.reachM(5000) < 0.011);
});

test("la distance réelle colle au seuil : à 1,9 m on passe 4900, à 2,2 m on échoue", () => {
  const p = { lat: 48.7099, lng: 2.1693 };
  assert.ok(H.pointsFor(H.distance(p, north(p, 1.9))) >= 4900);
  assert.ok(H.pointsFor(H.distance(p, north(p, 2.2))) < 4900);
});

test("6 défis, identifiants et titres uniques", () => {
  assert.equal(H.DEFIS.length, 6);
  assert.deepEqual(H.DEFIS.map((d) => d.id), ["d1", "d3", "d4", "d5", "d6", "d7"]);
  assert.equal(new Set(H.DEFIS.map((d) => d.title)).size, 6);
  H.DEFIS.forEach((d) => { assert.ok(d.name && d.rule && d.title); assert.ok(d.min > 4000 && d.min < 5000); });
});

test("défi 1 : exige 50 photos différentes (les doublons ne comptent pas)", () => {
  assert.equal(H.availability(D("d1"), mk(49)).ok, false);
  assert.equal(H.availability(D("d1"), mk(49)).need, 50);
  assert.equal(H.availability(D("d1"), mk(50)).ok, true);
  assert.equal(H.availability(D("d1"), mk(30).concat(mk(30))).ok, false);   // 60 entrées mais 30 photos
  assert.throws(() => H.buildPhotos(D("d1"), mk(49)));
});

test("défi 1 : 50 photos toutes différentes", () => {
  const ph = H.buildPhotos(D("d1"), mk(60), seeded(1));
  assert.equal(ph.length, 50);
  assert.equal(new Set(ph.map((p) => p.file)).size, 50);
});

test("défi 4 : zoom aléatoire borné (15 à 85 %) sur chaque photo, et pas ailleurs", () => {
  const ph = H.buildPhotos(D("d4"), mk(20), seeded(3));
  ph.forEach((p) => { assert.ok(p.zoom.x >= 0.15 && p.zoom.x <= 0.85 && p.zoom.y >= 0.15 && p.zoom.y <= 0.85); assert.equal(p.zoom.scale, 3); });
  assert.equal(new Set(ph.map((p) => p.zoom.x.toFixed(3) + p.zoom.y.toFixed(3))).size > 5, true);
  assert.equal(H.buildPhotos(D("d3"), mk(20), seeded(3))[0].zoom, undefined);
});

test("défi 3 : 10 photos, carte sans zoom ; défi 5 : 15 photos, flash 0,15 s avec masque", () => {
  assert.equal(H.buildPhotos(D("d3"), mk(20), seeded(4)).length, 10);
  assert.equal(D("d3").noZoom, true);
  assert.equal(H.buildPhotos(D("d5"), mk(20), seeded(4)).length, 15);
  assert.equal(D("d5").flashMs, 150);
  assert.ok(D("d5").maskMs > 0);
});

test("tentative réussie : toutes les manches au-dessus du seuil", () => {
  const run = H.createRun(D("d3"), mk(12), seeded(5));
  for (let i = 0; i < 10; i++) {
    const t = run.current();
    const r = run.submit(north(t, 1));      // 1 m : ≈ 4 950 pts, seuil 4 900
    assert.equal(r.ok, true);
    assert.equal(r.finished, i === 9);
  }
  assert.equal(run.status, "won");
  assert.equal(run.points.length, 10);
});

test("la tentative s'arrête dès le premier point sous le seuil", () => {
  const run = H.createRun(D("d4"), mk(12), seeded(6));
  run.submit(north(run.current(), 1));
  run.submit(north(run.current(), 1));
  const r = run.submit(north(run.current(), 4));   // 4 m : 4 808 < 4 850
  assert.equal(r.ok, false);
  assert.equal(run.status, "failed");
  assert.equal(run.failedAt, 2);
  assert.throws(() => run.submit(north(run.current(), 0)));   // plus de manche après l'échec
});

test("temps écoulé sans point placé : 0 point, échec", () => {
  const run = H.createRun(D("d1"), mk(50), seeded(7));
  const r = run.submit(null);
  assert.equal(r.pts, 0);
  assert.equal(r.ok, false);
  assert.equal(run.status, "failed");
});

test("exactement au seuil : réussi ; un point de moins : échec", () => {
  const p = { lat: 48.7, lng: 2.16, file: "x.jpg" };
  const m = H.reachM(4850);
  assert.ok(H.pointsFor(m - 0.01) >= 4850);
  assert.ok(H.pointsFor(m + 0.05) < 4850);
});

test("titre affiché : le plus rare, et le titre cosmique avec les 6 défis", () => {
  assert.equal(H.bestTitle([]), null);
  assert.equal(H.bestTitle(["zzz"]), null);
  assert.equal(H.bestTitle(["d1"]).text, "Forçat du Brasier");
  assert.equal(H.bestTitle(["d1", "d3"]).id, "d3");
  assert.equal(H.bestTitle(["d5", "d3"]).id, "d5");
  assert.equal(H.bestTitle(["d1", "d7", "d6"]).id, "d7");
  const c = H.bestTitle(["d1", "d3", "d4", "d5", "d6", "d7"]);
  assert.equal(c.cosmic, true);
  assert.equal(c.text, "Obédient Créateur de la Matière Cosmique et de CSguessr");
  assert.equal(H.bestTitle(["d1", "d3", "d4", "d5", "d6"]).cosmic, false);   // il en manque un
});

(() => {
  let failed = 0;
  for (const [n, f] of tests) {
    try { f(); console.log("ok   -", n); } catch (e) { failed++; console.log("FAIL -", n, "\n      ", (e.stack || e).toString().split("\n").slice(0, 4).join("\n       ")); }
  }
  console.log(failed ? "\n" + failed + " test(s) en échec" : "\nTous les tests passent (" + tests.length + ")");
  process.exit(failed ? 1 : 0);
})();
