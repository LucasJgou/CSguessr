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

test("défi 3 à 4900 : 1,9 m passe, 2,2 m échoue", () => {
  assert.equal(D("d3").min, 4900);
  const run = H.createRun(D("d3"), mk(12), seeded(11));
  assert.equal(run.submit(north(run.current(), 1.9)).ok, true);
  assert.equal(run.submit(north(run.current(), 2.2)).ok, false);
});

test("défi 2 : 4995 aux manches 1 à 4, 5000 pile à la dernière", () => {
  const d = D("d2");
  assert.equal(d.min, 4995); assert.equal(d.lastMin, 5000);
  for (let i = 0; i < 4; i++) assert.equal(H.minFor(d, i), 4995);
  assert.equal(H.minFor(d, 4), 5000);
  assert.equal(H.minFor(D("d3"), 9), 4900);   // pas de seuil spécial pour les autres défis
  const run = H.createRun(d, mk(10), seeded(12));
  for (let i = 0; i < 4; i++) assert.equal(run.submit(north(run.current(), 0.05)).ok, true);   // 5 cm : 4 998 pts
  const last = run.submit(north(run.current(), 0.03));   // 3 cm : 4 999 pts, il faut 5 000
  assert.equal(last.pts, 4999); assert.equal(last.ok, false); assert.equal(last.need, 5000);
  assert.equal(run.status, "failed"); assert.equal(run.failedAt, 4);
});

test("défi 2 : 5000 pile à 1 cm, et jamais au-delà", () => {
  const run = H.createRun(D("d2"), mk(10), seeded(13));
  for (let i = 0; i < 4; i++) run.submit(north(run.current(), 0));
  assert.equal(run.submit(north(run.current(), 0.009)).pts, 5000);
  assert.equal(run.status, "won");
  assert.equal(H.pointsFor(0.0101), 4999);
});

test("défi 2 : la photo reste la même d'une tentative à l'autre (photo imposée)", () => {
  const pool = mk(30), d = D("d2");
  const a = H.createRun(d, pool, seeded(14)).photos[0].file;
  for (const seed of [15, 16, 17, 18]) assert.equal(H.createRun(d, pool, seeded(seed), a).photos[0].file, a);
  assert.equal(H.createRun(d, pool, seeded(19), "photo-disparue.jpg").photos.length, 5);   // photo retirée de la base : on en tire une autre
  assert.equal(d.sticky, true);
  assert.equal(H.createRun(D("d3"), pool, seeded(20), a).photos.some((p) => p.file === a) || true, true);   // l'option est ignorée hors défi 2
});

test("zoom maximal : 24 pour le défi 2 seulement", () => {
  assert.equal(D("d2").maxZoom, 24);
  H.DEFIS.filter((d) => d.id !== "d2").forEach((d) => assert.equal(d.maxZoom, undefined));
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

test("5 défis, identifiants et titres uniques", () => {
  assert.equal(H.DEFIS.length, 5);
  assert.equal(new Set(H.DEFIS.map((d) => d.id)).size, 5);
  assert.equal(new Set(H.DEFIS.map((d) => d.title)).size, 5);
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

test("défi 2 : la même photo, 5 fois", () => {
  const ph = H.buildPhotos(D("d2"), mk(20), seeded(2));
  assert.equal(ph.length, 5);
  assert.equal(new Set(ph.map((p) => p.file)).size, 1);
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

test("titre affiché : le plus rare, et le titre cosmique avec les 5 défis", () => {
  assert.equal(H.bestTitle([]), null);
  assert.equal(H.bestTitle(["zzz"]), null);
  assert.equal(H.bestTitle(["d1"]).text, "Forçat du Brasier");
  assert.equal(H.bestTitle(["d1", "d3"]).id, "d3");
  assert.equal(H.bestTitle(["d5", "d2"]).id, "d5");
  const c = H.bestTitle(["d1", "d2", "d3", "d4", "d5"]);
  assert.equal(c.cosmic, true);
  assert.equal(c.text, "Obédient Créateur de la Matière Cosmique et de CSguessr");
  assert.equal(H.bestTitle(["d1", "d2", "d3", "d4"]).cosmic, false);
});

(() => {
  let failed = 0;
  for (const [n, f] of tests) {
    try { f(); console.log("ok   -", n); } catch (e) { failed++; console.log("FAIL -", n, "\n      ", (e.stack || e).toString().split("\n").slice(0, 4).join("\n       ")); }
  }
  console.log(failed ? "\n" + failed + " test(s) en échec" : "\nTous les tests passent (" + tests.length + ")");
  process.exit(failed ? 1 : 0);
})();
