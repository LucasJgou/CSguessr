// Tests du calcul de semaine : node tests/weekly.test.js
"use strict";
const assert = require("node:assert/strict");
const W = require("../weekly.js");

const tests = [];
const test = (n, f) => tests.push([n, f]);
const utc = (s) => new Date(s);

test("jeudi 26 nov. 2026 : la semaine commence le lundi 23", () => {
  assert.equal(W.weekStart(utc("2026-11-26T07:00:00Z")), "2026-11-23");
  assert.equal(W.prevWeekStart(utc("2026-11-26T07:00:00Z")), "2026-11-16");
});

test("passage de semaine à minuit, heure de Paris (hiver)", () => {
  assert.equal(W.weekStart(utc("2026-11-29T22:59:59Z")), "2026-11-23");   // dimanche 23:59:59 à Paris
  assert.equal(W.weekStart(utc("2026-11-29T23:00:00Z")), "2026-11-30");   // lundi 00:00:00 à Paris
});

test("passage de semaine à minuit, heure de Paris (été)", () => {
  assert.equal(W.weekStart(utc("2026-07-12T21:59:59Z")), "2026-07-06");   // dimanche 23:59:59 à Paris (UTC+2)
  assert.equal(W.weekStart(utc("2026-07-12T22:00:00Z")), "2026-07-13");
});

test("compte à rebours : jeudi 08:00 → lundi 00:00 = 3 j 16 h", () => {
  const now = utc("2026-11-26T07:00:00Z");                                // jeudi 08:00 à Paris
  assert.equal(W.nextReset(now), Date.parse("2026-11-29T23:00:00Z"));
  assert.deepEqual(W.split(W.msUntilReset(now)), { d: 3, h: 16, m: 0, s: 0 });
});

test("le lundi à 00:00 pile, la prochaine remise est dans 7 jours", () => {
  const now = utc("2026-11-29T23:00:00Z");
  assert.deepEqual(W.split(W.msUntilReset(now)), { d: 7, h: 0, m: 0, s: 0 });
});

test("changement d'heure d'automne (dim. 25 oct. 2026) : la semaine dure 169 h", () => {
  const now = utc("2026-10-23T10:00:00Z");                                // vendredi 12:00 à Paris (UTC+2)
  assert.equal(W.nextReset(now), Date.parse("2026-10-25T23:00:00Z"));     // lundi 26 oct. 00:00 à Paris (UTC+1)
  assert.equal(W.msUntilReset(now), (2 * 24 + 13) * 3600 * 1000);         // 61 h, et non 60
});

test("changement d'heure de printemps (dim. 29 mars 2026) : la semaine dure 167 h", () => {
  const now = utc("2026-03-27T11:00:00Z");                                // vendredi 12:00 à Paris (UTC+1)
  assert.equal(W.nextReset(now), Date.parse("2026-03-29T22:00:00Z"));     // lundi 30 mars 00:00 à Paris (UTC+2)
  assert.equal(W.msUntilReset(now), (2 * 24 + 11) * 3600 * 1000);         // 59 h, et non 60
});

test("changement d'année : la semaine du 29 déc. 2025 commence ce lundi-là", () => {
  assert.equal(W.weekStart(utc("2026-01-01T12:00:00Z")), "2025-12-29");
});

(() => {
  let failed = 0;
  for (const [n, f] of tests) {
    try { f(); console.log("ok   -", n); } catch (e) { failed++; console.log("FAIL -", n, "\n      ", (e.stack || e).toString().split("\n").slice(0, 4).join("\n       ")); }
  }
  console.log(failed ? "\n" + failed + " test(s) en échec" : "\nTous les tests passent (" + tests.length + ")");
  process.exit(failed ? 1 : 0);
})();
