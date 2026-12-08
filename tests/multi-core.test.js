// Tests du moteur multijoueur (sans navigateur ni réseau) : node tests/multi-core.test.js
// Un faux « serveur » relie plusieurs sessions entre elles, et une horloge virtuelle fait avancer le temps.
"use strict";
const assert = require("node:assert/strict");
const MC = require("../multi-core.js");

const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); };

function makeClock() {
  let t = 1000, id = 0, q = [];
  return {
    now: () => t,
    setTimer(fn, ms) { const h = { id: ++id, at: t + ms, fn }; q.push(h); return h.id; },
    clearTimer(h) { q = q.filter((x) => x.id !== h); },
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        q.sort((a, b) => a.at - b.at);
        const next = q[0];
        if (!next || next.at > end) break;
        t = next.at; q.shift(); next.fn(); await flush();
      }
      t = end; await flush();
    }
  };
}

function makeHub() {
  const rooms = new Map();
  const presence = (room) => room.members.filter((m) => m.meta).map((m) => ({ id: m.id, ...m.meta }));
  const pushPresence = (room) => room.members.slice().forEach((m) => Promise.resolve().then(() => m.h.onPresence(presence(room))));
  const deliver = (room, p) => { const c = JSON.parse(JSON.stringify(p)); room.members.slice().forEach((m) => Promise.resolve().then(() => m.h.onMessage(c))); };
  return {
    transport() {
      return {
        async join(code, id, h) {
          if (!rooms.has(code)) rooms.set(code, { members: [] });
          const room = rooms.get(code), me = { id, h, meta: null };
          room.members.push(me);
          return {
            send: (p) => deliver(room, p),
            track: async (meta) => { me.meta = { ...meta }; pushPresence(room); },
            leave: () => { room.members = room.members.filter((m) => m !== me); pushPresence(room); }
          };
        }
      };
    },
    kill(code, id) {                 // coupure brutale d'un joueur (onglet fermé)
      const room = rooms.get(code); room.members = room.members.filter((m) => m.id !== id); pushPresence(room);
    },
    inject(code, payload) { deliver(rooms.get(code), payload); }   // message forgé, comme si un tricheur l'envoyait
  };
}

const PHOTOS = [1, 2, 3].map((i) => ({ file: "photos/photo_" + i + ".jpg", lat: 48.7 + i / 1000, lng: 2.16 }));

async function world() {
  const clock = makeClock(), hub = makeHub();
  const mk = (id, pseudo, code, create, extra) => MC.createSession({
    transport: hub.transport(), me: { id, pseudo }, code, create, maxPoints: 5000,
    now: clock.now, setTimer: clock.setTimer, clearTimer: clock.clearTimer, ...(extra || {})
  });
  return { clock, hub, mk };
}

// Salon prêt : l'hôte (id « h ») et des invités (ids « g1 », « g2 »…)
async function lobby(names = ["Hote", "Bob", "Cara"]) {
  const w = await world();
  const host = w.mk("h", names[0], "ABCD", true);
  await host.join(); await w.clock.advance(MC.SETTLE_MS + 100);
  const guests = [];
  for (let i = 1; i < names.length; i++) {
    const g = w.mk("g" + i, names[i], "ABCD", false);
    await g.join(); guests.push(g);
  }
  await w.clock.advance(MC.SETTLE_MS + 100);
  return { ...w, host, guests, all: [host, ...guests] };
}

const begin = async (w, cfg) => {      // lance la partie et passe l'écran de préparation
  assert.equal(w.host.start({ photos: PHOTOS, ...cfg }), true);
  await flush();
  await w.clock.advance(MC.START_DELAY_MS + 50);
};

const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test("créer puis rejoindre un salon", async () => {
  const { host, guests } = await lobby();
  assert.equal(host.state.phase, "lobby");
  guests.forEach((g) => assert.equal(g.state.phase, "lobby"));
  assert.equal(host.state.players.length, 3);
  assert.equal(host.isHost(), true);
  assert.equal(guests[0].isHost(), false);
});

test("salon introuvable", async () => {
  const { mk, clock } = await world();
  const s = mk("x", "Zoe", "ZZZZ", false);
  await s.join(); await clock.advance(MC.SETTLE_MS + 100);
  assert.equal(s.state.phase, "closed");
  assert.equal(s.state.reason, "notfound");
});

test("code déjà utilisé : la création échoue", async () => {
  const w = await lobby();
  const s = w.mk("y", "Yann", "ABCD", true);
  await s.join(); await w.clock.advance(MC.SETTLE_MS + 100);
  assert.equal(s.state.reason, "taken");
});

test("pseudo en double : suffixe automatique", async () => {
  const w = await lobby(["Marie", "Bob"]);
  const s = w.mk("z", "marie", "ABCD", false);
  await s.join(); await w.clock.advance(MC.SETTLE_MS + 100);
  assert.equal(s.state.phase, "lobby");
  assert.equal(s.state.myPseudo, "marie 2");
  assert.ok(w.host.state.players.some((p) => p.pseudo === "marie 2"));
});

test("partie complète : manches synchronisées, scores en direct, classement final", async () => {
  const w = await lobby();
  const { host, all, clock } = w, [bob, cara] = w.guests;
  const events = [];
  all.forEach((s, i) => s.onEvent((type, d) => events.push([i, type, d && d.n])));

  await begin(w, { rounds: 3, timer: 30 });
  all.forEach((s) => { assert.equal(s.state.phase, "round"); assert.equal(s.state.round, 0); });
  assert.equal(bob.timeLeft(), 30000 - 50);                                   // 50 ms déjà écoulées depuis le début de la manche

  // Hôte et Bob répondent : la manche continue, le tableau montre qui a validé mais pas les points
  host.submitGuess(5000, 3, { lat: 48.701, lng: 2.16 });
  bob.submitGuess(3000, 40, { lat: 48.7011, lng: 2.1604 });
  await flush();
  const sb = cara.scoreboard();
  assert.equal(sb.find((r) => r.pseudo === "Hote").done, true);
  assert.equal(sb.find((r) => r.pseudo === "Cara").done, false);
  assert.equal(sb.find((r) => r.pseudo === "Hote").last, null);
  assert.equal(host.state.phase, "round");

  cara.submitGuess(1000, 90, null);
  await flush();
  all.forEach((s) => assert.equal(s.state.phase, "reveal"));
  assert.equal(events.filter((e) => e[1] === "reveal").length, 3);          // un seul « reveal » par joueur
  assert.deepEqual(host.scoreboard().map((r) => [r.pseudo, r.total, r.last]), [["Hote", 5000, 5000], ["Bob", 3000, 3000], ["Cara", 1000, 1000]]);
  assert.equal(host.state.guesses[0].g1.lat, 48.7011);                       // les positions servent à la carte

  // Manche 2 : la pause se termine toute seule
  await clock.advance(MC.NEXT_MS + 50);
  all.forEach((s) => { assert.equal(s.state.phase, "round"); assert.equal(s.state.round, 1); });
  host.submitGuess(0, null, null); bob.submitGuess(4000, 10, null);
  await clock.advance(30000);                                                // le minuteur de Cara arrive à zéro
  assert.ok(events.some((e) => e[0] === 2 && e[1] === "timeup" && e[2] === 1));
  cara.submitGuess(0, null, null);                                           // son écran valide 0 point
  await flush();
  all.forEach((s) => assert.equal(s.state.phase, "reveal"));

  // Manche 3 : l'hôte passe sans attendre ; Cara ferme son onglet et n'est plus attendue
  assert.equal(host.advance(), true); await flush();
  all.forEach((s) => assert.equal(s.state.round, 2));
  host.submitGuess(2000, 5, null); bob.submitGuess(2000, 5, null);
  w.hub.kill("ABCD", "g2"); await flush();
  assert.equal(host.state.phase, "round");                                   // départ pas encore confirmé
  await w.clock.advance(MC.ABSENT_MS + 100);
  assert.equal(host.state.phase, "reveal");
  assert.equal(host.state.guesses[2].g2.missed, true);

  // Fin : classement final identique pour tous les joueurs encore présents
  assert.equal(host.advance(), true); await flush();
  assert.equal(host.state.phase, "final");
  assert.equal(bob.state.phase, "final");
  assert.deepEqual(host.state.final.map((r) => [r.pseudo, r.total]), [["Bob", 9000], ["Hote", 7000], ["Cara", 1000]]);
  assert.deepEqual(bob.state.final, host.state.final);
  const sum = host.summary();
  assert.equal(sum.rounds, 3);
  assert.deepEqual(sum.players.find((p) => p.pseudo === "Bob").rounds, [3000, 4000, 2000]);
});

test("minuteur : un joueur muet ne bloque pas la manche (délai de grâce)", async () => {
  const w = await lobby();
  const [bob, cara] = w.guests;
  await begin(w, { rounds: 2, timer: 20 });
  w.host.submitGuess(4000, 5, null); bob.submitGuess(3000, 5, null);
  await w.clock.advance(20000 + MC.GRACE_MS - 100);
  assert.equal(w.host.state.phase, "round");
  await w.clock.advance(200);
  w.all.forEach((s) => assert.equal(s.state.phase, "reveal"));
  assert.equal(cara.state.guesses[0].g2.pts, 0);
  assert.equal(cara.state.guesses[0].g2.missed, true);
});

test("sans minuteur : la manche attend tout le monde", async () => {
  const w = await lobby(["Hote", "Bob"]);
  await begin(w, { rounds: 2, timer: 0 });
  assert.equal(w.host.timeLeft(), null);
  w.host.submitGuess(100, 1, null);
  await w.clock.advance(300000);
  assert.equal(w.host.state.phase, "round");
  w.guests[0].submitGuess(100, 1, null); await flush();
  assert.equal(w.host.state.phase, "reveal");
});

test("un joueur qui part en cours de manche n'est plus attendu", async () => {
  const w = await lobby();
  await begin(w, { rounds: 2, timer: 0 });
  w.host.submitGuess(1, 1, null); w.guests[0].submitGuess(1, 1, null);
  w.hub.kill("ABCD", "g2"); await flush();
  assert.equal(w.host.state.phase, "round");
  await w.clock.advance(MC.ABSENT_MS + 100);
  assert.equal(w.host.state.phase, "reveal");
  assert.equal(w.host.scoreboard().find((r) => r.pseudo === "Cara").left, true);
});

test("l'hôte part : la partie se ferme pour les autres", async () => {
  const w = await lobby();
  await begin(w, { rounds: 2, timer: 30 });
  w.hub.kill("ABCD", "h"); await flush();
  w.guests.forEach((g) => { assert.equal(g.state.phase, "closed"); assert.equal(g.state.reason, "hostLeft"); });
});

test("rejoindre une partie déjà lancée est refusé", async () => {
  const w = await lobby();
  w.host.start({ photos: PHOTOS, rounds: 2, timer: 30 }); await flush();
  const late = w.mk("late", "Retard", "ABCD", false);
  await late.join(); await w.clock.advance(MC.SETTLE_MS + 100);
  assert.equal(late.state.reason, "started");
});

test("messages falsifiés ou invalides ignorés", async () => {
  const w = await lobby(["Hote", "Bob"]);
  const bob = w.guests[0];
  await begin(w, { rounds: 2, timer: 0 });

  // Un joueur (pas l'hôte) tente de terminer la manche et de démarrer une autre partie
  w.hub.inject("ABCD", { t: "roundEnd", n: 0, results: { h: { pts: 0 }, g1: { pts: 5000 } }, from: "g1" });
  w.hub.inject("ABCD", { t: "final", ranking: [], from: "g1" });
  await flush();
  assert.equal(bob.state.phase, "round");
  // Une réponse envoyée au nom d'un inconnu est ignorée
  w.hub.inject("ABCD", { t: "guess", n: 0, pts: 5000, from: "inconnu" });
  await flush();
  assert.equal(w.host.state.guesses[0].inconnu, undefined);
  // Un 2e « guess » du même joueur ne change pas son score
  bob.submitGuess(1000, 1, null); await flush();
  w.hub.inject("ABCD", { t: "guess", n: 0, pts: 5000, from: "g1" });
  await flush();
  assert.equal(bob.state.guesses[0].g1.pts, 1000);
  // Points hors barème : ramenés dans [0, 5000]
  w.hub.inject("ABCD", { t: "guess", n: 0, pts: 999999, from: "h" });
  await flush();
  assert.equal(w.host.state.phase, "reveal");
  assert.equal(w.host.state.guesses[0].h.pts, 5000);
});

test("photos : une URL non autorisée est refusée à l'envoi et à la réception", async () => {
  const onlyLocal = { validPhoto: (p) => /^photos\/photo_\d+\.jpg$/.test(p.file) && isFinite(p.lat) && isFinite(p.lng) };
  const w = await world();
  const host = w.mk("h", "Hote", "ABCD", true, onlyLocal);
  await host.join(); await w.clock.advance(MC.SETTLE_MS + 100);
  const bob = w.mk("g1", "Bob", "ABCD", false, onlyLocal);
  await bob.join(); await w.clock.advance(MC.SETTLE_MS + 100);
  // côté hôte : refus avant l'envoi
  assert.equal(host.start({ photos: [{ file: "https://evil.example/pixel.gif", lat: 48.7, lng: 2.16 }], rounds: 1, timer: 0 }), false);
  assert.equal(host.state.phase, "lobby");
  // côté joueur : un hôte modifié qui enverrait quand même une telle photo ferme la partie
  w.hub.inject("ABCD", { t: "start", from: "h", timer: 0, players: [{ id: "h", pseudo: "Hote" }, { id: "g1", pseudo: "Bob" }], photos: [{ file: "https://evil.example/pixel.gif", lat: 48.7, lng: 2.16 }] });
  await flush();
  assert.equal(bob.state.phase, "closed");
  assert.equal(bob.state.reason, "invalid");
});

test("fin de partie : même horodatage pour tous (sauvegarde sans doublon)", async () => {
  const w = await lobby(["Hote", "Bob"]);
  await begin(w, { rounds: 1, timer: 0 });
  w.host.submitGuess(10, 1, null); w.guests[0].submitGuess(20, 1, null); await flush();
  w.host.advance(); await flush();
  assert.ok(w.host.summary().finishedAt > 0);
  assert.equal(w.host.summary().finishedAt, w.guests[0].summary().finishedAt);
});

test("codes de salon : alphabet sans caractères ambigus, normalisation", () => {
  for (let i = 0; i < 200; i++) assert.match(MC.makeCode(), /^[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(MC.normalizeCode(" ab-c 1d2e3 "), "ABC1D2");
});

(async () => {
  let failed = 0;
  for (const [name, fn] of tests) {
    try { await fn(); console.log("ok   -", name); }
    catch (e) { failed++; console.log("FAIL -", name, "\n      ", e && e.stack ? e.stack.split("\n").slice(0, 5).join("\n       ") : e); }
  }
  console.log(failed ? "\n" + failed + " test(s) en échec" : "\nTous les tests passent (" + tests.length + ")");
  process.exit(failed ? 1 : 0);
})();
