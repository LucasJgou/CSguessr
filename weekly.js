// Semaine du classement compétitif : elle commence le lundi à 00:00, heure de Paris, et se remet à zéro le lundi suivant.
// Même règle que la base Supabase (scores_competitive.sql : date_trunc('week', now() at time zone 'Europe/Paris')).
// Ce fichier se charge aussi dans Node pour les tests (tests/weekly.test.js).
(function (root) {
  "use strict";
  const TZ = "Europe/Paris";
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", hourCycle: "h23"
  });
  const WD = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };
  const pad = (n) => String(n).padStart(2, "0");
  const iso = (t) => t.getUTCFullYear() + "-" + pad(t.getUTCMonth() + 1) + "-" + pad(t.getUTCDate());

  // Date et heure affichées à Paris pour cet instant (wd : 0 = lundi … 6 = dimanche)
  function parts(date) {
    const o = {};
    fmt.formatToParts(date).forEach((p) => { o[p.type] = p.value; });
    return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: WD[o.weekday] };
  }

  // Début de la semaine, au format AAAA-MM-JJ (le lundi), décalé de `back` semaines
  function weekStart(date, back) {
    const p = parts(date || new Date());
    return iso(new Date(Date.UTC(p.y, p.m - 1, p.d - p.wd - 7 * (back || 0))));
  }
  const prevWeekStart = (date) => weekStart(date, 1);

  // Écart (ms) entre l'heure affichée à Paris et UTC à cet instant : 1 h en hiver, 2 h en été
  function offset(ms) {
    const q = parts(new Date(ms));
    return Date.UTC(q.y, q.m - 1, q.d, q.h, q.mi, q.s) - Math.floor(ms / 1000) * 1000;
  }

  // Instant (ms) du prochain lundi 00:00 à Paris, c'est-à-dire de la prochaine remise à zéro
  function nextReset(date) {
    const p = parts(date || new Date());
    const wall = Date.UTC(p.y, p.m - 1, p.d - p.wd + 7, 0, 0, 0);
    let t = wall - offset(wall);
    t = wall - offset(t);            // 2e passage : sûr autour du changement d'heure
    return t;
  }

  const msUntilReset = (date) => nextReset(date) - (date || new Date()).getTime();

  function split(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
  }

  const REWARDS = [10, 6, 3];   // jetons du 1er, 2e, 3e : à garder identiques à weekly_rewards.sql
  const api = { REWARDS, weekStart, prevWeekStart, nextReset, msUntilReset, split };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Weekly = api;
})(typeof window !== "undefined" ? window : globalThis);
