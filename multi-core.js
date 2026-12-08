// Moteur du multijoueur de CSguessr : logique pure (salons, manches synchronisées, scores), sans écran ni réseau.
// Le transport (Supabase Realtime) et l'interface sont dans multi.js. Ce fichier se charge aussi dans Node pour les tests
// (voir tests/multi-core.test.js).
//
// Principe : l'hôte (celui qui crée le salon) arbitre la partie. Il envoie « start », « round », « roundEnd » et « final » ;
// chaque joueur envoie uniquement sa propre réponse (« guess »). Tous les messages sont reçus par tout le monde, y compris
// par celui qui les envoie, donc le code de traitement est le même pour tous.
(function (root) {
  "use strict";

  const MAX_PLAYERS = 12;
  const SETTLE_MS = 900;        // attente des infos de présence avant de décider si le salon existe
  const ABSENT_MS = 10000;     // un joueur n'est jugé parti qu'après 10 s d'absence continue (la présence temps réel clignote parfois)
  const GRACE_MS = 4000;        // après la fin du minuteur, l'hôte attend encore un peu les réponses en retard
  const NEXT_MS = 12000;        // pause entre deux manches (l'hôte peut la raccourcir)
  const START_DELAY_MS = 3000;  // temps laissé aux joueurs pour charger les photos avant la 1re manche
  const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";   // sans I, O, 0, 1 : pas de confusion à l'oral

  function makeCode(rand, len) {
    rand = rand || Math.random; len = len || 4;
    let s = "";
    for (let i = 0; i < len; i++) s += ALPHABET[Math.floor(rand() * ALPHABET.length)];
    return s;
  }
  const normalizeCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const num = (x) => (typeof x === "number" && isFinite(x) ? x : null);
  const str = (x, n) => String(x == null ? "" : x).slice(0, n);

  // o = { transport, me:{id,pseudo}, code, create, maxPoints, now, setTimer, clearTimer }
  // transport.join(code, myId, { onMessage(payload), onPresence(list) }) → Promise<{ send(payload), track(meta), leave() }>
  //   - onPresence reçoit la liste complète des présents : [{ id, pseudo, host, started, joinedAt }]
  //   - send() doit aussi être reçu par l'expéditeur
  function createSession(o) {
    const transport = o.transport;
    const me = { id: String(o.me.id), pseudo: str(o.me.pseudo, 16).trim() };
    const code = o.code, creating = !!o.create;
    const now = o.now || Date.now, setT = o.setTimer || setTimeout, clearT = o.clearTimer || clearTimeout;
    const maxPoints = o.maxPoints || 5000;
    // Une photo reçue d'un autre joueur doit être acceptée par validPhoto (l'interface n'autorise que les photos du jeu)
    const validPhoto = o.validPhoto || ((p) => !!p.file && isFinite(p.lat) && isFinite(p.lng));
    const joinedAt = now();

    const S = {
      phase: "joining",            // joining → lobby → starting → round ⇄ reveal → final | closed
      reason: null,                // raison de la fermeture (voir close())
      code, meId: me.id, myPseudo: me.pseudo,
      hostId: null, players: [], names: {}, started: false,
      config: null, photos: [], participants: [],
      round: -1, deadline: null, nextAt: null,
      guesses: [],                 // guesses[n][id] = { pts, d, lat, lng, missed }
      final: null, saved: false
    };

    const changeFns = [], eventFns = [];
    const timers = {};
    let channel = null, settled = false, endedFor = -1; const absentSince = {};

    const emit = (type, data) => eventFns.slice().forEach((f) => f(type, data));
    const changed = () => changeFns.slice().forEach((f) => f(S));
    const iAmHost = () => creating && S.phase !== "closed";
    const setTimerKey = (k, ms, fn) => { clearT(timers[k]); timers[k] = setT(fn, ms); };
    const clearTimerKey = (k) => { clearT(timers[k]); timers[k] = null; };
    const clearAll = () => Object.keys(timers).forEach(clearTimerKey);
    const clampPts = (x) => Math.max(0, Math.min(maxPoints, Math.round(num(x) || 0)));
    const send = (p) => { if (channel) channel.send({ ...p, from: me.id }); };

    /* ---------- Connexion ---------- */
    async function track() {
      if (!channel) return;
      await channel.track({ pseudo: S.myPseudo, host: creating, started: S.started, joinedAt });
    }

    async function join() {
      try {
        channel = await transport.join(code, me.id, { onMessage: handleMessage, onPresence: handlePresence });
        await track();
      } catch (e) { return close("network", e && e.message ? e.message : String(e)); }
      setTimerKey("settle", SETTLE_MS, settle);
    }

    function close(reason, detail) {
      if (S.phase === "closed") return;
      S.phase = "closed"; S.reason = reason; S.detail = detail || null;
      clearAll();
      try { channel && channel.leave(); } catch (e) { /* déjà fermé */ }
      emit("closed", { reason, detail: S.detail });
      changed();
    }

    async function settle() {
      if (S.phase !== "joining") return;
      settled = true;
      const others = S.players.filter((p) => p.id !== me.id);
      const hosts = others.filter((p) => p.host);
      if (creating) {
        if (hosts.length) return close("taken");                 // ce code est déjà utilisé par un autre salon
      } else {
        if (!hosts.length) return close("notfound");
        if (hosts[0].started) return close("started");
        if (others.length >= MAX_PLAYERS) return close("full");
      }
      // pseudo unique dans le salon
      const taken = (x) => others.some((p) => p.pseudo.toLowerCase() === x.toLowerCase());
      let p = S.myPseudo, i = 2;
      while (taken(p)) p = str(me.pseudo, 13) + " " + i++;
      if (p !== S.myPseudo) { S.myPseudo = p; try { await track(); } catch (e) { return close("network", e.message); } }
      S.phase = "lobby";
      emit("joined", { code });
      changed();
    }

    function handlePresence(list) {
      S.players = (list || []).filter((p) => p && p.id != null).map((p) => ({
        id: String(p.id), pseudo: str(p.pseudo || "?", 20), host: !!p.host, started: !!p.started, joinedAt: +p.joinedAt || 0
      })).sort((a, b) => a.joinedAt - b.joinedAt || (a.id < b.id ? -1 : 1));
      const nowT = now(), here = new Set(S.players.map((p) => p.id));
      here.forEach((id) => delete absentSince[id]);
      S.participants.forEach((id) => { if (!here.has(id) && absentSince[id] == null) absentSince[id] = nowT; });
      const h = S.players.find((p) => p.host);
      S.hostId = h ? h.id : null;
      if (settled && !S.hostId && ["lobby", "starting", "round", "reveal"].includes(S.phase)) return close("hostLeft");
      if (settled && S.phase === "round" && iAmHost()) checkAllIn();
      changed();
    }

    /* ---------- Messages ---------- */
    function handleMessage(m) {
      if (!m || typeof m.t !== "string" || S.phase === "closed" || S.phase === "joining") return;
      const fromHost = m.from === S.hostId;

      if (m.t === "start") {
        if (!fromHost || S.phase !== "lobby" || !Array.isArray(m.players) || !Array.isArray(m.photos)) return;
        S.participants = m.players.slice(0, MAX_PLAYERS).map((p) => String(p.id));
        S.names = {};
        m.players.slice(0, MAX_PLAYERS).forEach((p) => { S.names[String(p.id)] = str(p.pseudo, 20); });
        if (!S.participants.includes(me.id)) return close("started");   // arrivé trop tard
        S.photos = m.photos.slice(0, 20).map((p) => ({ file: str(p && p.file, 400), lat: +(p && p.lat), lng: +(p && p.lng) }));
        if (!S.photos.length || !S.photos.every(validPhoto)) return close("invalid");
        S.config = { rounds: S.photos.length, timer: Math.max(0, Math.min(600, m.timer | 0)) };
        S.guesses = []; S.round = -1; S.final = null; S.saved = false; endedFor = -1;  Object.keys(absentSince).forEach((k) => delete absentSince[k]);
        S.phase = "starting";
        emit("start", { photos: S.photos, rounds: S.config.rounds, timer: S.config.timer });
        if (iAmHost()) setTimerKey("startDelay", START_DELAY_MS, () => send({ t: "round", n: 0 }));
        changed();
        return;
      }

      if (m.t === "round") {
        if (!fromHost || (S.phase !== "starting" && S.phase !== "reveal") || m.n !== S.round + 1 || m.n >= S.config.rounds) return;
        const n = m.n, secs = S.config.timer;
        S.round = n; S.phase = "round"; S.guesses[n] = {}; S.nextAt = null;
        S.deadline = secs ? now() + secs * 1000 : null;
        clearTimerKey("next");
        if (secs) setTimerKey("timeup", secs * 1000, () => emit("timeup", { n }));
        if (secs && iAmHost()) setTimerKey("grace", secs * 1000 + GRACE_MS, () => endRound(n));
        emit("round", { n, photo: S.photos[n], deadline: S.deadline });
        changed();
        if (iAmHost()) checkAllIn();
        return;
      }

      if (m.t === "guess") {
        const n = m.n, g = S.guesses[n];
        if (S.phase !== "round" || n !== S.round || !g || !S.participants.includes(m.from) || g[m.from]) return;
        g[m.from] = { pts: clampPts(m.pts), d: num(m.d), lat: num(m.lat), lng: num(m.lng), missed: false };
        changed();
        if (iAmHost()) checkAllIn();
        return;
      }

      if (m.t === "roundEnd") {
        if (!fromHost || S.phase !== "round" || m.n !== S.round) return;
        const res = m.results || {};
        S.participants.forEach((id) => {
          const r = res[id];
          S.guesses[S.round][id] = r
            ? { pts: clampPts(r.pts), d: num(r.d), lat: num(r.lat), lng: num(r.lng), missed: !!r.missed }
            : { pts: 0, d: null, lat: null, lng: null, missed: true };
        });
        clearTimerKey("timeup"); clearTimerKey("grace");
        S.phase = "reveal";
        const wait = Math.max(0, Math.min(60000, m.nextIn | 0)) || NEXT_MS;
        S.nextAt = now() + wait;
        if (iAmHost()) setTimerKey("next", wait, advance);
        emit("reveal", { n: S.round, last: S.round >= S.config.rounds - 1, results: S.guesses[S.round] });
        changed();
        return;
      }

      if (m.t === "final") {
        if (!fromHost || S.phase !== "reveal" || S.round < S.config.rounds - 1 || !Array.isArray(m.ranking)) return;
        S.final = m.ranking.slice(0, MAX_PLAYERS).map((r) => ({
          id: String(r.id), pseudo: str(r.pseudo, 20), total: Math.max(0, r.total | 0),
          rounds: Array.isArray(r.rounds) ? r.rounds.slice(0, 20).map((x) => Math.max(0, x | 0)) : []
        }));
        clearAll();
        S.finishedAt = +m.at || now();   // même valeur pour tous les joueurs : sert à ne sauvegarder la partie qu'une fois
        S.phase = "final"; S.nextAt = null; S.deadline = null;
        emit("final", { ranking: S.final });
        changed();
      }
    }

    /* ---------- Hôte ---------- */
    function checkAllIn() {
      if (!iAmHost() || S.phase !== "round") return;
      const g = S.guesses[S.round] || {}, t = now();
      // absent = disparu depuis plus de ABSENT_MS ; un joueur qui « clignote » reste attendu
      const waiting = S.participants.filter((id) => !g[id] && !(absentSince[id] != null && t - absentSince[id] >= ABSENT_MS));
      if (!waiting.length) return endRound(S.round);
      if (S.participants.some((id) => !g[id] && absentSince[id] != null)) setTimerKey("recheck", ABSENT_MS, checkAllIn);
    }

    function endRound(n) {
      if (!iAmHost() || S.phase !== "round" || S.round !== n || endedFor === n) return;
      endedFor = n;
      const results = {};
      S.participants.forEach((id) => { results[id] = S.guesses[n][id] || { pts: 0, d: null, lat: null, lng: null, missed: true }; });
      send({ t: "roundEnd", n, results, nextIn: NEXT_MS });
    }

    function totalOf(id) {
      const upTo = S.phase === "reveal" || S.phase === "final" ? S.round : S.round - 1;
      let t = 0;
      for (let r = 0; r <= upTo; r++) { const g = S.guesses[r] && S.guesses[r][id]; if (g) t += g.pts; }
      return t;
    }

    function buildRanking() {
      return S.participants.map((id) => ({
        id, pseudo: S.names[id] || "?", total: totalOf(id),
        rounds: S.guesses.map((g) => (g && g[id] ? g[id].pts : 0))
      })).sort((a, b) => b.total - a.total || a.pseudo.localeCompare(b.pseudo));
    }

    // Lance la partie (hôte, depuis le salon). photos : [{file,lat,lng}] déjà tirées au sort par l'appelant.
    function start(cfg) {
      if (!iAmHost() || S.phase !== "lobby") return false;
      const photos = (cfg.photos || []).slice(0, Math.max(1, Math.min(20, cfg.rounds | 0 || 5)));
      if (!photos.length || !photos.every(validPhoto)) return false;
      S.started = true;
      track().catch(() => {});
      send({
        t: "start", photos: photos.map((p) => ({ file: p.file, lat: p.lat, lng: p.lng })),
        timer: Math.max(0, Math.min(600, cfg.timer | 0)),
        players: S.players.map((p) => ({ id: p.id, pseudo: p.pseudo }))
      });
      return true;
    }

    // Passe tout de suite à la suite (hôte, pendant la pause entre deux manches)
    function advance() {
      if (!iAmHost() || S.phase !== "reveal") return false;
      clearTimerKey("next");
      if (S.round >= S.config.rounds - 1) send({ t: "final", ranking: buildRanking(), at: now() });
      else send({ t: "round", n: S.round + 1 });
      return true;
    }

    /* ---------- Joueur ---------- */
    function submitGuess(pts, d, latlng) {
      if (S.phase !== "round" || (S.guesses[S.round] && S.guesses[S.round][me.id])) return false;
      send({
        t: "guess", n: S.round, pts: clampPts(pts), d: num(d),
        lat: latlng ? Math.round(latlng.lat * 1e6) / 1e6 : null, lng: latlng ? Math.round(latlng.lng * 1e6) / 1e6 : null
      });
      return true;
    }

    function scoreboard() {
      const present = new Set(S.players.map((p) => p.id));
      const reveal = S.phase === "reveal" || S.phase === "final";
      return S.participants.map((id) => {
        const g = S.guesses[S.round] && S.guesses[S.round][id];
        return {
          id, pseudo: S.names[id] || "?", me: id === me.id, left: !present.has(id),
          total: totalOf(id), last: reveal && g ? g.pts : null, done: S.phase === "round" ? !!g : null
        };
      }).sort((a, b) => b.total - a.total || a.pseudo.localeCompare(b.pseudo));
    }

    const summary = () => (S.final ? {
      code, rounds: S.config.rounds, finishedAt: S.finishedAt,
      players: S.final.map((r) => ({ pseudo: r.pseudo, total: r.total, rounds: r.rounds }))
    } : null);

    return {
      state: S,
      join, start, advance, submitGuess, scoreboard, summary,
      leave: () => close("left"),
      isHost: iAmHost,
      timeLeft: () => (S.deadline ? Math.max(0, S.deadline - now()) : null),
      nextIn: () => (S.nextAt ? Math.max(0, S.nextAt - now()) : null),
      onChange: (f) => changeFns.push(f),
      onEvent: (f) => eventFns.push(f)
    };
  }

  const api = { createSession, makeCode, normalizeCode, MAX_PLAYERS, ABSENT_MS, SETTLE_MS, GRACE_MS, NEXT_MS, START_DELAY_MS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MultiCore = api;
})(typeof window !== "undefined" ? window : globalThis);
