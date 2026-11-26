// Traductions français / anglais. Le choix est mémorisé dans le navigateur et partagé entre toutes les pages.
// Pour ajouter ou corriger un texte : modifie la ligne correspondante ci-dessous (clé: "texte").
(() => {
  const DICT = {
    fr: {
      "lang.label": "Langue",
      "back": "Retour à l’accueil",
      "pts": "pts",

      // Jeu
      "photo.alt": "Photo d’un lieu du campus à retrouver sur la carte",
      "round": "Manche {n} / {total}",
      "add": "Ajouter une photo",
      "board.link": "Classement général",
      "board.aria": "Classement des 3 meilleurs scores",
      "top3": "Top 3",
      "start.title": "CSguessr",
      "start.lead": "{n} photos à retrouver sur la carte du campus.",
      "start.btn": "Commencer la partie",
      "map.enlarge": "Agrandir la carte",
      "map.reduce": "Réduire la carte",
      "btn.place": "Clique sur la carte pour placer ton point",
      "btn.validate": "Valider ma réponse",
      "btn.next": "Manche suivante",
      "btn.seeScore": "Voir mon score",
      "missing.photo": "Photo introuvable : {file}",
      "missing.none": "Aucune photo dans photos.js pour l’instant.",
      "res.bullseye": "En plein dans le mille",
      "res.close": "Tout près",
      "res.far": "À {d} m",
      "res.within": "Moins de 15 m d’écart. ",
      "res.dist": "Distance : {d} m. Tu gagnes {pts} points.",
      "res.over": " Partie terminée : {total} / {max}.",
      "score.empty": "Aucun score pour l’instant",
      "board.unavailable": "Classement indisponible",

      // Fin de partie
      "end.title": "Partie terminée",
      "end.label": "Ton pseudo pour le classement",
      "end.placeholder": "Ex : Skibidi du 22 Pro Player",
      "end.save": "Enregistrer mon score",
      "end.saving": "Enregistrement…",
      "end.top": "Meilleurs scores",
      "end.replay": "Rejouer",
      "end.menu": "Retour au menu",
      "end.viewBoard": "Voir le classement général",
      "end.rank": "Tu es {ord}",
      "end.outOf1": "sur {n} joueur",
      "end.outOfN": "sur {n} joueurs",
      "end.bestKept": "Ton meilleur score reste {best} pts. Tu as fait mieux que ça, retente ta chance !",
      "end.saved": "Score enregistré",
      "end.noRank": "Ton rang n’a pas pu être calculé. ",
      "end.notSaved": "Score non enregistré",
      "end.unreachable": "Le classement est injoignable pour le moment. Détail : {err}",
      "msg.record": "Nouveau record ! Tu règnes sur le campus.",
      "msg.podium": "Sur le podium, bravo !",
      "msg.m80": "Tu connais le campus comme ta poche.",
      "msg.m50": "Pas mal du tout, tu as de bons repères.",
      "msg.m25": "Pas mal, mais le campus a encore des secrets pour toi.",
      "msg.m0": "Il est temps d’aller explorer le campus !",

      // Page classement
      "cl.title": "Classement général",
      "cl.lead": "Les meilleurs scores de tous les joueurs.",
      "cl.localnote": "Supabase n’est pas configuré : ce classement est enregistré uniquement dans ce navigateur.",
      "cl.loading": "Chargement…",
      "cl.more": "Voir plus",
      "cl.play": "Jouer",
      "cl.empty": "Aucun score pour l’instant. Sois le premier !",
      "cl.error": "Classement indisponible pour le moment. Détail : {err}",

      // Page d'ajout
      "add.title": "Proposer une photo",
      "add.lead": "Dépose ta photo, place le point exact où elle a été prise, puis envoie. Ta proposition sera vérifiée avant d’apparaître dans le jeu.",
      "add.step1": "1. Choisis ta photo",
      "add.preview": "Aperçu de la photo choisie",
      "add.step2": "2. Place le point exact",
      "add.hint": "Zoome puis clique à l’endroit où tu as pris la photo.",
      "add.placed": "Point placé : {lat}, {lng}",
      "add.send": "Envoyer la photo",
      "add.badFormat": "Format d’image non lu. Essaie une photo JPEG ou PNG.",
      "add.noConfig": "Supabase n’est pas configuré : remplis config.js (URL et clé).",
      "add.outside": "Le point est en dehors du campus. Replace-le sur la carte.",
      "add.sending": "Envoi en cours…",
      "add.sent": "Photo envoyée, merci ! Elle apparaîtra dans le jeu après validation.",
      "add.fail": "Échec de l’envoi : {err}. Réessaie dans un instant.",
      "add.upRefused": "envoi de la photo refusé ({s})",
      "add.insRefused": "enregistrement des coordonnées refusé ({s})",
      "add.conn": "connexion impossible",

      // Lien avec Wikimaster (jetons)
      "wiki.title": "Wikimaster",
      "wiki.hint": "Connecte-toi pour gagner des jetons à chaque partie.",
      "wiki.login": "Se connecter",
      "wiki.logout": "Quitter",
      "wiki.open": "Ouvrir des boosters",
      "wiki.token1": "{n} jeton",
      "wiki.tokens": "{n} jetons",
      "wiki.noProfile": "Ce compte n’a pas de profil de joueur. Quitte, puis crée un compte avec un pseudo.",
      "wiki.loginTitle": "Connexion Wikimaster",
      "wiki.loginLead": "C’est le même compte que sur Wikimaster : tes jetons te suivent d’un jeu à l’autre.",
      "wiki.pseudo": "Pseudo",
      "wiki.password": "Mot de passe",
      "wiki.create": "Créer le compte",
      "wiki.cancel": "Annuler",
      "wiki.badPseudo": "Pseudo : 3 à 16 lettres, chiffres ou _.",
      "wiki.confirm": "Désactive « Confirm email » dans Supabase (Authentication → Providers → Email).",
      "wiki.won": "+{tokens} Wikimaster !",
      "wiki.tooLow": "Il faut au moins 1 000 points pour gagner un jeton.",
      "wiki.cap": "Plafond de 100 jetons par jour atteint. Reviens demain !",
      "wiki.claimFail": "Impossible d’ajouter les jetons pour le moment.",
      "wiki.endLogin": "Connecte-toi pour gagner {tokens} avec ce score.",
      "wiki.adding": "Ajout des jetons…",

      // Multijoueur
      "mp.btn": "Multijoueur",
      "mp.title": "Multijoueur",
      "mp.pseudo": "Ton pseudo",
      "mp.create": "Créer un salon",
      "mp.codePh": "CODE",
      "mp.join": "Rejoindre",
      "mp.back": "Retour",
      "mp.history": "Dernières parties",
      "mp.histEmpty": "Aucune partie sauvegardée pour l’instant",
      "mp.nPlayer": "{n} joueur",
      "mp.nPlayers": "{n} joueurs",
      "mp.localNote": "Mode local : seuls les onglets de ce navigateur peuvent jouer ensemble.",
      "mp.code": "Code du salon",
      "mp.copy": "Copier le lien d’invitation",
      "mp.copied": "Lien copié !",
      "mp.players": "Joueurs ({n})",
      "mp.you": "toi",
      "mp.host": "hôte",
      "mp.rounds": "Nombre de manches",
      "mp.timer": "Minuteur par manche",
      "mp.timerNone": "Aucun",
      "mp.start": "Lancer la partie",
      "mp.waitHost": "En attente du lancement par l’hôte…",
      "mp.starting": "La partie commence…",
      "mp.leave": "Quitter le salon",
      "mp.quit": "Quitter",
      "mp.quitConfirm": "Quitter la partie en cours ?",
      "mp.live": "Scores en direct",
      "mp.waiting": "Réponse envoyée. En attente des autres joueurs…",
      "mp.nextIn": "Manche suivante dans {n} s",
      "mp.finalIn": "Classement final dans {n} s",
      "mp.seeFinal": "Voir le classement final",
      "mp.noAnswer": "Pas de réponse : 0 point.",
      "mp.final": "Classement final",
      "mp.save": "Sauvegarder dans l’historique",
      "mp.saving": "Sauvegarde…",
      "mp.saveDone": "Partie sauvegardée",
      "mp.saved": "Partie ajoutée à l’historique partagé.",
      "mp.savedLocal": "Partie sauvegardée sur cet appareil.",
      "mp.savedFallback": "Historique partagé indisponible : partie sauvegardée sur cet appareil.",
      "mp.ephemeral": "Les scores disparaissent quand tu fermes la page, sauf si tu les sauvegardes.",
      "mp.err.pseudo": "Entre un pseudo.",
      "mp.err.code": "Entre un code de 4 à 6 caractères.",
      "mp.err.notfound": "Aucun salon avec ce code.",
      "mp.err.taken": "Ce code est déjà utilisé, réessaie.",
      "mp.err.started": "La partie a déjà commencé.",
      "mp.err.full": "Le salon est complet.",
      "mp.err.hostLeft": "L’hôte a quitté la partie.",
      "mp.err.invalid": "Partie invalide (photo non autorisée).",
      "mp.err.network": "Connexion impossible : {err}",
      "mp.err.lib": "Impossible de charger le multijoueur. Vérifie ta connexion.",

      // Mode compétitif et classement hebdomadaire
      "time.d": "j",
      "time.h": "h",
      "time.min": "min",
      "start.badgeComp": "Compétitif",
      "start.titleComp": "Mode compétitif",
      "start.leadComp": "{n} photos, {s} secondes par manche. Sans point placé à temps, la manche vaut 0.",
      "comp.resetIn": "Classement remis à zéro dans {t}",
      "top3.week": "Top 3 de la semaine",
      "end.topWeek": "Meilleurs scores de la semaine",
      "res.timeout": "Temps écoulé",
      "res.timeoutText": "Pas de réponse : 0 point. ",
      "cl.tabClassic": "Classique",
      "cl.tabComp": "Compétitif",
      "cl.tabsLabel": "Choisir le classement",
      "cl.titleComp": "Classement de la semaine",
      "cl.leadComp": "Mode compétitif : 15 secondes par manche. Remis à zéro chaque lundi à minuit.",
      "cl.resetIn": "Remise à zéro dans {t}",
      "cl.prevTitle": "Podium de la semaine dernière",
      "cl.prevEmpty": "Aucun score la semaine dernière.",
      "cl.emptyComp": "Aucun score cette semaine. Sois le premier à jouer !",

      // Page d'accueil
      "home.title": "Où est cette photo sur le campus\u00a0?",
      "home.lead": "Retrouve l’endroit sur la carte de CentraleSupélec. Plus tu es proche, plus tu marques de points.",
      "home.legendGuess": "Ta réponse",
      "home.legendTruth": "Le bon endroit",
      "home.pick": "Choisis ton mode",
      "home.classic": "Classique",
      "home.classicText": "5 photos, sans limite de temps. Prends le temps d’observer avant de placer ton point.",
      "home.compText": "15 secondes par manche. Un classement à part, remis à zéro chaque lundi à minuit.",
      "home.multiText": "Crée un salon, partage le code et jouez en même temps sur les mêmes photos. L’hôte règle le minuteur.",
      "home.play": "Jouer",
      "home.playClassicAria": "Jouer en mode classique",
      "home.playCompAria": "Jouer en mode compétitif",
      "home.topAll": "Meilleurs scores",
      "home.noScores": "Aucun score pour l’instant. Sois le premier !",
      "home.loadError": "Classement indisponible pour le moment.",
      "home.code": "Code du salon",
      "home.join": "Rejoindre",
      "home.create": "Créer un salon",
      "home.codeError": "Entre un code de 4 à 6 caractères.",
      "home.board": "Classement général",
      "home.add": "Ajouter une photo",
      "home.heroCta": "Commencer une partie",
      "home.resetIn": "Remise à zéro dans {t}"
    },
    en: {
      "lang.label": "Language",
      "back": "Back to home",
      "pts": "pts",

      "photo.alt": "Photo of a campus location to find on the map",
      "round": "Round {n} / {total}",
      "add": "Add a photo",
      "board.link": "Leaderboard",
      "board.aria": "Top 3 scores",
      "top3": "Top 3",
      "start.title": "CSguessr",
      "start.lead": "{n} photos to find on the campus map.",
      "start.btn": "Start the game",
      "map.enlarge": "Enlarge the map",
      "map.reduce": "Shrink the map",
      "btn.place": "Click on the map to place your pin",
      "btn.validate": "Submit my guess",
      "btn.next": "Next round",
      "btn.seeScore": "See my score",
      "missing.photo": "Photo not found: {file}",
      "missing.none": "No photos in photos.js yet.",
      "res.bullseye": "Bullseye",
      "res.close": "Very close",
      "res.far": "{d} m away",
      "res.within": "Less than 15 m off. ",
      "res.dist": "Distance: {d} m. You score {pts} points.",
      "res.over": " Game over: {total} / {max}.",
      "score.empty": "No scores yet",
      "board.unavailable": "Leaderboard unavailable",

      "end.title": "Game over",
      "end.label": "Your nickname for the leaderboard",
      "end.placeholder": "e.g. Alex",
      "end.save": "Save my score",
      "end.saving": "Saving…",
      "end.top": "Best scores",
      "end.replay": "Play again",
      "end.menu": "Back to the menu",
      "end.viewBoard": "View the full leaderboard",
      "end.rank": "You are {ord}",
      "end.outOf1": "out of {n} player",
      "end.outOfN": "out of {n} players",
      "end.bestKept": "Your best score is still {best} pts. You can do better, give it another go!",
      "end.saved": "Score saved",
      "end.noRank": "Your rank could not be calculated. ",
      "end.notSaved": "Score not saved",
      "end.unreachable": "The leaderboard is unreachable right now. Details: {err}",
      "msg.record": "New record! You rule the campus.",
      "msg.podium": "On the podium, well done!",
      "msg.m80": "You know the campus like the back of your hand.",
      "msg.m50": "Not bad at all, you know your way around.",
      "msg.m25": "Not bad, but the campus still has secrets for you.",
      "msg.m0": "Time to go explore the campus!",

      "cl.title": "Leaderboard",
      "cl.lead": "The best scores from all players.",
      "cl.localnote": "Supabase is not configured: this leaderboard is only stored in this browser.",
      "cl.loading": "Loading…",
      "cl.more": "Show more",
      "cl.play": "Play",
      "cl.empty": "No scores yet. Be the first!",
      "cl.error": "Leaderboard unavailable right now. Details: {err}",

      "add.title": "Suggest a photo",
      "add.lead": "Upload your photo, place the exact point where it was taken, then send it. Your suggestion will be reviewed before it appears in the game.",
      "add.step1": "1. Choose your photo",
      "add.preview": "Preview of the chosen photo",
      "add.step2": "2. Place the exact point",
      "add.hint": "Zoom in, then click where you took the photo.",
      "add.placed": "Point placed: {lat}, {lng}",
      "add.send": "Send the photo",
      "add.badFormat": "Image format not supported. Try a JPEG or PNG photo.",
      "add.noConfig": "Supabase is not configured: fill in config.js (URL and key).",
      "add.outside": "The point is outside the campus. Place it again on the map.",
      "add.sending": "Sending…",
      "add.sent": "Photo sent, thank you! It will appear in the game after review.",
      "add.fail": "Sending failed: {err}. Please try again in a moment.",
      "add.upRefused": "photo upload refused ({s})",
      "add.insRefused": "coordinates not saved ({s})",
      "add.conn": "connection failed",

      "wiki.title": "Wikimaster",
      "wiki.hint": "Log in to earn tokens after each game.",
      "wiki.login": "Log in",
      "wiki.logout": "Log out",
      "wiki.open": "Open boosters",
      "wiki.token1": "{n} token",
      "wiki.tokens": "{n} tokens",
      "wiki.noProfile": "This account has no player profile. Log out, then create an account with a nickname.",
      "wiki.loginTitle": "Wikimaster login",
      "wiki.loginLead": "This is the same account as on Wikimaster: your tokens follow you from one game to the other.",
      "wiki.pseudo": "Nickname",
      "wiki.password": "Password",
      "wiki.create": "Create account",
      "wiki.cancel": "Cancel",
      "wiki.badPseudo": "Nickname: 3 to 16 letters, digits or _.",
      "wiki.confirm": "Turn off “Confirm email” in Supabase (Authentication → Providers → Email).",
      "wiki.won": "+{tokens} Wikimaster!",
      "wiki.tooLow": "You need at least 1,000 points to earn a token.",
      "wiki.cap": "Daily limit of 100 tokens reached. Come back tomorrow!",
      "wiki.claimFail": "Could not add the tokens right now.",
      "wiki.endLogin": "Log in to earn {tokens} with this score.",
      "wiki.adding": "Adding tokens…",

      // Multiplayer
      "mp.btn": "Multiplayer",
      "mp.title": "Multiplayer",
      "mp.pseudo": "Your nickname",
      "mp.create": "Create a room",
      "mp.codePh": "CODE",
      "mp.join": "Join",
      "mp.back": "Back",
      "mp.history": "Recent games",
      "mp.histEmpty": "No saved games yet",
      "mp.nPlayer": "{n} player",
      "mp.nPlayers": "{n} players",
      "mp.localNote": "Local mode: only tabs in this browser can play together.",
      "mp.code": "Room code",
      "mp.copy": "Copy invite link",
      "mp.copied": "Link copied!",
      "mp.players": "Players ({n})",
      "mp.you": "you",
      "mp.host": "host",
      "mp.rounds": "Number of rounds",
      "mp.timer": "Timer per round",
      "mp.timerNone": "None",
      "mp.start": "Start the game",
      "mp.waitHost": "Waiting for the host to start…",
      "mp.starting": "The game is starting…",
      "mp.leave": "Leave the room",
      "mp.quit": "Leave",
      "mp.quitConfirm": "Leave the game in progress?",
      "mp.live": "Live scores",
      "mp.waiting": "Answer sent. Waiting for the other players…",
      "mp.nextIn": "Next round in {n} s",
      "mp.finalIn": "Final ranking in {n} s",
      "mp.seeFinal": "See the final ranking",
      "mp.noAnswer": "No answer: 0 points.",
      "mp.final": "Final ranking",
      "mp.save": "Save to history",
      "mp.saving": "Saving…",
      "mp.saveDone": "Game saved",
      "mp.saved": "Game added to the shared history.",
      "mp.savedLocal": "Game saved on this device.",
      "mp.savedFallback": "Shared history unavailable: game saved on this device.",
      "mp.ephemeral": "Scores disappear when you close the page, unless you save them.",
      "mp.err.pseudo": "Enter a nickname.",
      "mp.err.code": "Enter a code of 4 to 6 characters.",
      "mp.err.notfound": "No room with this code.",
      "mp.err.taken": "This code is already in use, try again.",
      "mp.err.started": "The game has already started.",
      "mp.err.full": "The room is full.",
      "mp.err.hostLeft": "The host left the game.",
      "mp.err.invalid": "Invalid game (photo not allowed).",
      "mp.err.network": "Could not connect: {err}",
      "mp.err.lib": "Could not load multiplayer. Check your connection.",

      // Competitive mode and weekly leaderboard
      "time.d": "d",
      "time.h": "h",
      "time.min": "min",
      "start.badgeComp": "Competitive",
      "start.titleComp": "Competitive mode",
      "start.leadComp": "{n} photos, {s} seconds per round. If you haven’t placed a point in time, the round scores 0.",
      "comp.resetIn": "Leaderboard resets in {t}",
      "top3.week": "This week’s top 3",
      "end.topWeek": "Best scores this week",
      "res.timeout": "Time’s up",
      "res.timeoutText": "No answer: 0 points. ",
      "cl.tabClassic": "Classic",
      "cl.tabComp": "Competitive",
      "cl.tabsLabel": "Choose the leaderboard",
      "cl.titleComp": "This week’s leaderboard",
      "cl.leadComp": "Competitive mode: 15 seconds per round. Resets every Monday at midnight.",
      "cl.resetIn": "Resets in {t}",
      "cl.prevTitle": "Last week’s podium",
      "cl.prevEmpty": "No scores last week.",
      "cl.emptyComp": "No scores this week yet. Be the first to play!",

      // Home page
      "home.title": "Where on campus was this photo taken?",
      "home.lead": "Find the spot on the CentraleSupélec map. The closer you are, the more points you score.",
      "home.legendGuess": "Your answer",
      "home.legendTruth": "The right spot",
      "home.pick": "Pick a mode",
      "home.classic": "Classic",
      "home.classicText": "5 photos, no time limit. Take your time to look around before placing your point.",
      "home.compText": "15 seconds per round. A separate leaderboard that resets every Monday at midnight.",
      "home.multiText": "Create a room, share the code and play at the same time on the same photos. The host sets the timer.",
      "home.play": "Play",
      "home.playClassicAria": "Play classic mode",
      "home.playCompAria": "Play competitive mode",
      "home.topAll": "Best scores",
      "home.noScores": "No scores yet. Be the first!",
      "home.loadError": "Leaderboard unavailable right now.",
      "home.code": "Room code",
      "home.join": "Join",
      "home.create": "Create a room",
      "home.codeError": "Enter a code of 4 to 6 characters.",
      "home.board": "Leaderboard",
      "home.add": "Add a photo",
      "home.heroCta": "Start a game",
      "home.resetIn": "Resets in {t}"
    }
  };

  const KEY = "geoguessr_lang";
  let lang = null;
  try { lang = localStorage.getItem(KEY); } catch {}
  if (lang !== "fr" && lang !== "en") lang = String(navigator.language || "fr").toLowerCase().startsWith("fr") ? "fr" : "en";

  window.getLang = () => lang;
  window.locale = () => (lang === "fr" ? "fr-FR" : "en-GB");
  window.tr = (key, vars) => {
    let s = (DICT[lang] && DICT[lang][key]) ?? DICT.fr[key] ?? key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  };
  window.leftText = (ms) => {
    const t = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(t / 86400), h = Math.floor((t % 86400) / 3600), m = Math.floor((t % 3600) / 60);
    return [d ? d + " " + tr("time.d") : "", d || h ? h + " " + tr("time.h") : "", m + " " + tr("time.min")].filter(Boolean).join(" ");
  };
  window.ordinal = (n) => {
    if (lang === "fr") return n === 1 ? "1er" : n + "e";
    const r = n % 100, s = (r >= 11 && r <= 13) ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
    return n + s;
  };

  const css = document.createElement("style");
  css.textContent = `
    .langsw{display:inline-flex;gap:2px;padding:3px;border-radius:999px;background:rgba(16,37,45,.85);border:1px solid rgba(245,246,242,.25);pointer-events:auto;backdrop-filter:blur(6px)}
    .langsw button{border:0;background:transparent;color:#f5f6f2;font:700 .8rem "Bricolage Grotesque",system-ui,-apple-system,"Segoe UI",sans-serif;padding:.3rem .6rem;border-radius:999px;cursor:pointer}
    .langsw button[aria-pressed=true]{background:#f0b429;color:#10252d}
    .langsw button:focus-visible{outline:3px solid #f0b429;outline-offset:2px}`;
  document.head.appendChild(css);

  function apply() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = tr(el.getAttribute("data-i18n")); });
    ["alt", "placeholder", "aria-label", "title"].forEach((a) => {
      document.querySelectorAll("[data-i18n-" + a + "]").forEach((el) => el.setAttribute(a, tr(el.getAttribute("data-i18n-" + a))));
    });
    document.querySelectorAll(".langsw button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === lang));
  }

  function setLang(l) {
    if (l === lang) return;
    lang = l;
    try { localStorage.setItem(KEY, l); } catch {}
    apply();
    document.dispatchEvent(new CustomEvent("langchange"));
  }

  document.querySelectorAll("[data-langswitch]").forEach((c) => {
    c.className = "langsw"; c.setAttribute("role", "group"); c.setAttribute("data-i18n-aria-label", "lang.label");
    [["fr", "FR", "Français"], ["en", "EN", "English"]].forEach(([code, label, name]) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label; b.title = name; b.lang = code; b.dataset.lang = code;
      b.addEventListener("click", () => setLang(code));
      c.appendChild(b);
    });
  });
  apply();
})();
