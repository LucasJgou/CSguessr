// Multijoueur de CSguessr : transport temps réel + interface (salon, scores en direct, classement final, historique).
// La logique de la partie est dans multi-core.js (testée à part) ; ce fichier la relie à Supabase Realtime et à l'écran.
// À charger APRÈS le script du jeu dans jeu.html (il réutilise sa carte, ses variables et ses fonctions).
//
// - Avec de vraies clés Supabase (config.js) : les joueurs se retrouvent via un canal Realtime « csguessr-CODE ».
//   Rien n'est écrit en base pendant la partie : les scores vivent dans les pages ouvertes et disparaissent à leur fermeture.
// - Historique (facultatif) : le bouton « Sauvegarder dans l'historique » écrit la partie dans la table multi_games
//   (voir multi_games.sql). Sans cette table, la partie est gardée dans ce navigateur uniquement.
// - Test sans Supabase : ajouter ?mp=local à l'adresse ; les onglets d'un même navigateur peuvent alors jouer ensemble.
(() => {
  "use strict";
  const MC = window.MultiCore;
  if (!MC) return;

  const $ = (id) => document.getElementById(id);
  const T = (k, v) => tr(k, v);
  const cfgOk = typeof SUPABASE_URL === "string" && typeof SUPABASE_KEY === "string"
    && !SUPABASE_URL.includes("VOTRE-PROJET") && !SUPABASE_KEY.includes("VOTRE_CLE");
  const forceLocal = /[?&]mp=local\b/.test(location.search);
  const remote = cfgOk && !forceLocal;
  const base = cfgOk ? SUPABASE_URL.replace(/\/$/, "") : "";
  const AUTH = cfgOk ? { apikey: SUPABASE_KEY, ...(SUPABASE_KEY.startsWith("eyJ") ? { Authorization: "Bearer " + SUPABASE_KEY } : {}) } : {};
  const PHOTO_BASE = cfgOk ? base + "/storage/v1/object/public/photos/" : null;
  const LS_HISTORY = "csguessr_mp_history_v1";

  /* ============ Transports ============ */

  // Supabase Realtime : un canal par salon, messages en « broadcast », liste des joueurs en « presence ».
  let libPromise = null, client = null;
  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    if (!libPromise) libPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4";
      s.onload = resolve;
      s.onerror = () => { libPromise = null; reject(new Error(T("mp.err.lib"))); };
      document.head.appendChild(s);
    });
    return libPromise;
  }

  const remoteTransport = {
    async join(code, id, h) {
      await loadLib();
      // pas de session enregistrée : on ne touche pas au compte Wikimaster du joueur
      client = client || window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const ch = client.channel("csguessr-" + code, { config: { broadcast: { self: true }, presence: { key: id } } });
      ch.on("broadcast", { event: "m" }, (e) => h.onMessage(e.payload));
      ch.on("presence", { event: "sync" }, () => {
        const st = ch.presenceState();
        h.onPresence(Object.entries(st).map(([key, metas]) => ({ ...(metas[metas.length - 1] || {}), id: key })));
      });
      await new Promise((resolve, reject) => {
        const t = setTimeout(() => reject(new Error("timeout")), 10000);
        ch.subscribe((status, err) => {
          if (status === "SUBSCRIBED") { clearTimeout(t); resolve(); }
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") { clearTimeout(t); reject(err || new Error(status)); }
        });
      });
      return {
        send: (p) => { ch.send({ type: "broadcast", event: "m", payload: p }); },
        track: (meta) => ch.track(meta),
        leave: () => { client.removeChannel(ch); }
      };
    }
  };

  // Transport local (même navigateur) : sert aux tests et quand Supabase n'est pas configuré.
  const localTransport = {
    async join(code, id, h) {
      const bc = new BroadcastChannel("csguessr-" + code);
      const peers = new Map();
      let meta = null;
      const publish = () => { if (meta) bc.postMessage({ k: "p", id, meta }); };
      const presence = () => {
        const t = Date.now();
        peers.forEach((v, k) => { if (t - v.seen > 4000) peers.delete(k); });
        h.onPresence([...(meta ? [{ ...meta, id }] : []), ...[...peers].map(([k, v]) => ({ ...v.meta, id: k }))]);
      };
      bc.onmessage = (e) => {
        const d = e.data;
        if (d.k === "m") h.onMessage(d.p);
        else if (d.k === "p") { peers.set(d.id, { meta: d.meta, seen: Date.now() }); presence(); }
        else if (d.k === "bye") { peers.delete(d.id); presence(); }
        else if (d.k === "hello") publish();
      };
      const iv = setInterval(() => { publish(); presence(); }, 1000);
      bc.postMessage({ k: "hello" });
      const bye = () => bc.postMessage({ k: "bye", id });
      window.addEventListener("pagehide", bye);
      return {
        send: (p) => { bc.postMessage({ k: "m", p }); h.onMessage(JSON.parse(JSON.stringify(p))); },
        track: async (m) => { meta = m; publish(); presence(); },
        leave: () => { bye(); clearInterval(iv); window.removeEventListener("pagehide", bye); bc.close(); }
      };
    }
  };

  /* ============ Sécurité des photos reçues ============ */
  // Une photo envoyée par l'hôte n'est acceptée que si elle vient du jeu : dossier photos/ ou stockage Supabase du projet.
  const validPhoto = (p) => {
    if (!(p.lat >= 48.69 && p.lat <= 48.73 && p.lng >= 2.14 && p.lng <= 2.20)) return false;
    if (/^photos\/photo_\d{1,3}\.jpg$/.test(p.file)) return true;
    return !!PHOTO_BASE && p.file.startsWith(PHOTO_BASE) && !p.file.includes("..") && !/[?#\s]/.test(p.file.slice(PHOTO_BASE.length));
  };

  /* ============ État de l'interface ============ */
  let sess = null, tick = null, lastKey = "", layers = [], mpActive = false, noAnswer = false, saveState = null, historyRows = null;

  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const setErr = (t) => { $("mpErr").textContent = t || ""; };
  const setBusy = (on) => { $("mpCreate").disabled = on; $("mpJoin").disabled = on; };

  function showOverlay(view) {
    $("mp").hidden = false;
    $("mpMenu").hidden = view !== "menu";
    $("mpLobby").hidden = view !== "lobby";
  }

  function clearLayers() {
    [guessMarker, trueMarker, line].forEach((l) => l && map.removeLayer(l));
    guessMarker = trueMarker = line = null;
    layers.forEach((l) => map.removeLayer(l));
    layers = [];
  }

  /* ============ Menu : créer / rejoindre ============ */
  function openMenu(code) {
    try { $("mpPseudo").value = localStorage.getItem("geoguessr_pseudo") || ""; } catch {}
    if (code !== undefined) $("mpCode").value = code;
    setErr(""); setBusy(false);
    $("mpLocalNote").hidden = remote;
    showOverlay("menu");
    loadHistory();
    ($("mpPseudo").value ? $("mpCode") : $("mpPseudo")).focus();
  }

  async function enter(create) {
    const pseudo = $("mpPseudo").value.trim();
    if (!pseudo) { setErr(T("mp.err.pseudo")); $("mpPseudo").focus(); return; }
    let code;
    if (create) code = MC.makeCode();
    else {
      code = MC.normalizeCode($("mpCode").value);
      if (code.length < 4) { setErr(T("mp.err.code")); $("mpCode").focus(); return; }
    }
    try { localStorage.setItem("geoguessr_pseudo", pseudo); } catch {}
    setErr(""); setBusy(true);
    sess = MC.createSession({
      transport: remote ? remoteTransport : localTransport,
      me: { id: uid(), pseudo }, code, create, maxPoints: MAX_POINTS, validPhoto
    });
    sess.onChange(render);
    sess.onEvent(onEvent);
    await sess.join();
  }

  $("mpBack").addEventListener("click", () => { location.href = "index.html"; });   // retour à l'accueil
  $("mpCreate").addEventListener("click", () => enter(true));
  $("mpJoin").addEventListener("click", () => enter(false));
  $("mpCode").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); enter(false); } });
  $("mpCode").addEventListener("input", (e) => { e.target.value = MC.normalizeCode(e.target.value); });
  $("mpPseudo").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); enter(!$("mpCode").value.trim()); } });
  $("mpLeave").addEventListener("click", () => sess && sess.leave());
  $("mpQuit").addEventListener("click", () => { if (sess && confirm(T("mp.quitConfirm"))) sess.leave(); });
  $("mpMenuBtn").addEventListener("click", () => sess ? sess.leave() : cleanup());

  /* ============ Salon ============ */
  function fillOptions() {
    const keepR = $("mpRounds").value, keepT = $("mpTimer").value;
    const n = PHOTOS.length;
    let rs = [3, 5, 8, 10].filter((x) => x <= n);
    if (!rs.length) rs = [Math.max(1, n)];
    else if (n < 10 && n > rs[rs.length - 1]) rs.push(n);
    $("mpRounds").textContent = "";
    rs.forEach((x) => { const o = el("option", "", String(x)); o.value = x; $("mpRounds").appendChild(o); });
    $("mpRounds").value = rs.includes(+keepR) ? keepR : String(rs.includes(5) ? 5 : rs[rs.length - 1]);
    $("mpTimer").textContent = "";
    [0, 15, 30, 60, 120].forEach((s) => {
      const o = el("option", "", s === 0 ? T("mp.timerNone") : s < 60 ? s + " s" : s / 60 + " min"); o.value = s; $("mpTimer").appendChild(o);
    });
    $("mpTimer").value = keepT || "60";
  }

  function renderLobby(S) {
    $("mpCodeShow").textContent = S.code;
    const starting = S.phase === "starting";
    $("mpPlayersTitle").textContent = T("mp.players", { n: S.players.length });
    const ul = $("mpPlayers"); ul.textContent = "";
    S.players.forEach((p) => {
      const li = el("li");
      li.appendChild(el("span", "who", p.pseudo));
      if (p.id === S.meId) li.appendChild(el("span", "badge", T("mp.you")));
      if (p.host) li.appendChild(el("span", "badge host", T("mp.host")));
      ul.appendChild(li);
    });
    const host = sess.isHost();
    $("mpHostOpts").hidden = !host || starting;
    $("mpWait").hidden = host || starting;
    $("mpStarting").hidden = !starting;
    $("mpLeave").hidden = starting;
    $("mpInvite").hidden = starting;
  }

  $("mpStart").addEventListener("click", () => {
    if (!sess || !sess.isHost()) return;
    const rounds = +$("mpRounds").value || 5, timer = +$("mpTimer").value || 0;
    const photos = Picker.pick(PHOTOS, Math.min(rounds, PHOTOS.length)).filter(validPhoto);
    if (!photos.length) { setErr(T("mp.err.invalid")); return; }
    sess.start({ photos, rounds: photos.length, timer });
  });

  $("mpCopy").addEventListener("click", async () => {
    const link = location.origin + location.pathname + "?mode=multi&salon=" + sess.state.code + (forceLocal ? "&mp=local" : "");
    let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch {}
    if (!ok) { window.prompt(T("mp.copy"), link); return; }
    $("mpCopy").textContent = T("mp.copied");
    setTimeout(() => { $("mpCopy").textContent = T("mp.copy"); }, 1800);
  });

  /* ============ Événements du moteur ============ */
  function onEvent(type, d) {
    if (!sess) return;
    if (type === "joined") {
      setBusy(false); setErr("");
      fillOptions();
      showOverlay("lobby");
    } else if (type === "start") {
      d.photos.forEach((p) => { const i = new Image(); i.src = p.file; });   // préchargement pendant le décompte
      showOverlay("lobby");
    } else if (type === "round") enterRound(d);
    else if (type === "timeup") autoSubmit();
    else if (type === "reveal") showReveal(d);
    else if (type === "final") showFinal(d.ranking);
    else if (type === "closed") onClosed(d);
  }

  function render(S) {
    if (!sess) return;
    if (S.phase === "lobby" || S.phase === "starting") renderLobby(S);
    if (!S.participants.length) return;
    const rows = sess.scoreboard();
    const me = rows.find((r) => r.me);
    if (me) total = me.total;
    renderBoard(rows, S);
    if (mpActive && S.phase !== "final") renderTexts();
  }

  function renderBoard(rows, S) {
    const ol = $("mpBoardList"); ol.textContent = "";
    rows.forEach((r, i) => {
      const li = el("li", (r.me ? "me " : "") + (r.left ? "gone" : ""));
      li.appendChild(el("span", "pos", String(i + 1)));
      li.appendChild(el("span", "who", r.pseudo + (r.done ? " ✓" : "")));
      if (r.last != null) li.appendChild(el("span", "plus", "+" + r.last));
      li.appendChild(el("span", "pts", String(r.total)));
      ol.appendChild(li);
    });
  }

  /* ============ Manches ============ */
  function enterRound(d) {
    const S = sess.state;
    mpActive = true; noAnswer = false;
    document.body.classList.add("mp");
    $("mpQuit").hidden = false;
    order = S.photos; round = d.n; locked = false; guess = null; result = null;
    clearLayers();
    $("result").style.display = "none"; $("result").classList.remove("corner");
    $("stage").classList.remove("cover"); $("mapwrap").classList.remove("open"); document.body.classList.remove("bigphoto");
    $("guess").disabled = true;
    $("photo").src = d.photo.file;
    map.setView(CENTER, START_ZOOM);
    $("mp").hidden = true;
    setMode("playing");
    renderTexts(); resizeMap();
    startTick();
  }

  function submitCurrent() {
    const S = sess.state, t = S.photos[S.round];
    const dist = distance(guess, t);
    sess.submitGuess(Math.round(MAX_POINTS * Math.exp(-dist / SCALE_M)), dist, guess);
  }

  function autoSubmit() {   // fin du minuteur : on valide le point déjà placé, sinon 0 point
    if (!sess || sess.state.phase !== "round" || locked) return;
    if (guess) submitCurrent(); else sess.submitGuess(0, null, null);
    locked = true; renderTexts();
  }

  function onGuessClick() {
    if (!sess) return;
    const S = sess.state;
    if (S.phase === "round") {
      if (locked || !guess) return;
      submitCurrent();
      locked = true; lockedAt = Date.now();
      renderTexts();
    } else if (S.phase === "reveal" && sess.isHost() && Date.now() - lockedAt > 700) sess.advance();
  }

  function showReveal(d) {
    const S = sess.state, t = S.photos[d.n];
    locked = true; lockedAt = Date.now();
    clearLayers();
    trueMarker = L.circleMarker([t.lat, t.lng], { radius: 9, color: "#fff", weight: 3, fillColor: "#2f9e6b", fillOpacity: 1 }).addTo(map);
    const pts = [[t.lat, t.lng]];
    S.participants.forEach((id) => {
      const r = d.results[id];
      if (!r || r.lat == null || r.lng == null) return;
      const mine = id === S.meId;
      const mk = L.circleMarker([r.lat, r.lng], { radius: mine ? 8 : 6, color: "#10252d", weight: 2, fillColor: mine ? "#f0b429" : "#4aa3df", fillOpacity: 1 }).addTo(map);
      const tip = el("span", "", (S.names[id] || "?") + " · " + r.pts);   // texte brut : jamais de HTML venant d'un autre joueur
      mk.bindTooltip(tip, { permanent: true, direction: "top", offset: [0, -6], className: "mptip" });
      const ln = L.polyline([[r.lat, r.lng], [t.lat, t.lng]], { color: mine ? "#d2493f" : "#7f8f98", weight: mine ? 3 : 2, dashArray: "6 8" }).addTo(map);
      layers.push(mk, ln); pts.push([r.lat, r.lng]);
    });
    document.body.classList.remove("bigphoto");
    $("mapwrap").classList.add("open");
    setTimeout(() => { map.invalidateSize(); map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 19 }); }, 280);

    const mine = d.results[S.meId];
    noAnswer = !mine || mine.d == null;
    result = noAnswer ? null : { d: mine.d, pts: mine.pts, last: false };
    $("result").classList.add("corner"); $("result").style.display = "block";
    renderTexts();
    lastKey = "";
  }

  function mpRenderTexts() {
    if (!sess) return;
    const S = sess.state, g = $("guess");
    if (S.phase === "round" && locked) { g.textContent = T("mp.waiting"); g.disabled = true; }
    else if (S.phase === "reveal") {
      const last = S.round >= S.config.rounds - 1;
      if (sess.isHost()) { g.textContent = last ? T("mp.seeFinal") : T("btn.next"); g.disabled = false; }
      else { g.textContent = T(last ? "mp.finalIn" : "mp.nextIn", { n: Math.ceil((sess.nextIn() || 0) / 1000) }); g.disabled = true; }
      if (noAnswer) { $("resTitle").textContent = T("mp.noAnswer"); $("resText").textContent = ""; }
    }
  }

  function startTick() { stopTick(); tick = setInterval(onTick, 250); onTick(); }
  function stopTick() { if (tick) clearInterval(tick); tick = null; lastKey = ""; $("timerPill").hidden = true; }
  function onTick() {
    if (!sess) return;
    const S = sess.state, pill = $("timerPill");
    let key = "";
    if (S.phase === "round" && S.deadline) {
      const s = Math.ceil((sess.timeLeft() || 0) / 1000);
      pill.hidden = false; pill.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); pill.classList.toggle("urgent", s <= 10);
      key = "r" + s;
    } else {
      pill.hidden = true;
      if (S.phase === "reveal") key = "n" + Math.ceil((sess.nextIn() || 0) / 1000);
    }
    if (key !== lastKey) { lastKey = key; if (S.phase === "reveal") renderTexts(); }
  }

  /* ============ Fin de partie ============ */
  function showFinal(ranking) {
    stopTick();
    $("result").style.display = "none";
    saveState = null;
    const ol = $("mpFinalList"); ol.textContent = "";
    ranking.forEach((r, i) => {
      const li = el("li", r.id === sess.state.meId ? "me" : "");
      li.appendChild(el("span", "pos", String(i + 1)));
      const who = el("span", "who", r.pseudo);
      who.appendChild(el("small", "", r.rounds.join(" · ")));
      li.appendChild(who);
      li.appendChild(el("span", "pts", String(r.total)));
      ol.appendChild(li);
    });
    $("mpSave").disabled = false; $("mpSave").textContent = T("mp.save");
    $("mpSaveMsg").textContent = T("mp.ephemeral");
    $("mpFinal").hidden = false;
    // Jetons WikiCS de la partie multijoueur (claim.js)
    const mine = ranking.find((r) => r.id === sess.state.meId);
    if (mine && window.wikiGameEnd) window.wikiGameEnd(mine.total, $("mpFinalList"));
    $("mpMenuBtn").focus();
  }

  $("mpSave").addEventListener("click", async () => {
    const sum = sess && sess.summary();
    if (!sum || saveState === "done") return;
    $("mpSave").disabled = true; $("mpSave").textContent = T("mp.saving");
    const row = { code: sum.code, finished_at: new Date(sum.finishedAt).toISOString(), rounds: sum.rounds, players: sum.players };
    let msg;
    if (remote) {
      try {
        const r = await fetch(base + "/rest/v1/rpc/save_multi_game", {
          method: "POST",
          headers: { ...AUTH, "Content-Type": "application/json" },
          body: JSON.stringify({ p_code: row.code, p_finished: row.finished_at, p_rounds: row.rounds, p_players: row.players })
        });
        if (!r.ok && r.status !== 409) throw new Error("HTTP " + r.status);
        msg = "mp.saved";
      } catch (e) { console.error(e); saveLocal(row); msg = "mp.savedFallback"; }
    } else { saveLocal(row); msg = "mp.savedLocal"; }
    saveState = "done";
    $("mpSave").textContent = T("mp.saveDone");
    $("mpSaveMsg").textContent = T(msg);
  });

  function saveLocal(row) {
    try {
      const list = JSON.parse(localStorage.getItem(LS_HISTORY)) || [];
      if (!list.some((x) => x.code === row.code && x.finished_at === row.finished_at)) list.unshift(row);
      localStorage.setItem(LS_HISTORY, JSON.stringify(list.slice(0, 20)));
    } catch {}
  }

  /* ============ Historique ============ */
  async function loadHistory() {
    let rows = null;
    if (remote) {
      try {
        const r = await fetch(base + "/rest/v1/multi_games?select=code,finished_at,rounds,players&order=finished_at.desc&limit=8", { headers: AUTH, signal: AbortSignal.timeout(5000) });
        if (r.ok) rows = await r.json();
      } catch {}
    }
    if (!rows) { try { rows = JSON.parse(localStorage.getItem(LS_HISTORY)) || []; } catch { rows = []; } }
    historyRows = rows;
    renderHistory();
  }

  function renderHistory() {
    const ol = $("mpHistory"); ol.textContent = "";
    if (!historyRows || !historyRows.length) { ol.appendChild(el("li", "empty", T("mp.histEmpty"))); return; }
    historyRows.forEach((g) => {
      const players = Array.isArray(g.players) ? g.players : [];
      const best = players.slice().sort((a, b) => b.total - a.total)[0];
      const when = new Date(g.finished_at).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
      const li = el("li");
      li.appendChild(el("span", "when", when));
      li.appendChild(el("span", "who", best ? best.pseudo + " · " + best.total + " " + T("pts") : "?"));
      li.appendChild(el("span", "n", T(players.length > 1 ? "mp.nPlayers" : "mp.nPlayer", { n: players.length })));
      ol.appendChild(li);
    });
  }

  /* ============ Fermeture / retour au menu ============ */
  function cleanup() {
    const wasPlaying = mpActive;
    stopTick();
    sess = null; mpActive = false; noAnswer = false;
    document.body.classList.remove("mp");
    $("mpQuit").hidden = true;
    clearLayers();
    $("mpFinal").hidden = true; $("mp").hidden = true;
    $("result").style.display = "none"; $("result").classList.remove("corner");
    $("mapwrap").classList.remove("open");
    locked = false; guess = null; result = null; total = 0;
    $("mpBoardList").textContent = "";
    if (wasPlaying) { newGame(); $("startBtn").disabled = false; setMode("intro"); }   // retour à l'écran de départ du jeu solo
    return wasPlaying;
  }

  function onClosed(d) {
    const reason = d.reason, detail = d.detail;
    const wasPlaying = cleanup();
    if (reason === "left") { openMenu(); return; }
    openMenu();
    setErr(T("mp.err." + reason, { err: detail || "" }));
  }

  /* ============ Branchement ============ */
  window.MPGame = { get active() { return mpActive; }, onGuessClick, renderTexts: mpRenderTexts };

  document.addEventListener("langchange", () => {
    if (!$("mp").hidden && sess && ["lobby", "starting"].includes(sess.state.phase)) { fillOptions(); renderLobby(sess.state); }
    if (!$("mpFinal").hidden && sess && sess.state.final) { $("mpSave").textContent = T(saveState === "done" ? "mp.saveDone" : "mp.save"); }
    renderHistory();
    if (sess && mpActive) renderTexts();
  });

  // Lien d'invitation : ?salon=ABCD ouvre directement le menu avec le code rempli
  // Page du mode multijoueur (jeu.html?mode=multi) : le menu s'ouvre tout de suite ; ?salon=CODE pré-remplit le code
  const invited = MC.normalizeCode(new URLSearchParams(location.search).get("salon"));
  if (MODE === "multi") openMenu(invited.length >= 4 ? invited : undefined);
})();
