# Modes de jeu et page d'accueil

## Les pages

| Page | Rôle |
|---|---|
| `index.html` | **Accueil** : choix du mode, top 3 de chaque classement, code pour rejoindre un salon. |
| `jeu.html` | **Le jeu**, selon `?mode=` : `solo` (classique, par défaut), `competitive` ou `multi`. |
| `classement.html` | Classements, avec deux onglets : Classique et Compétitif (`?board=comp`). |

Les anciens liens `index.html?salon=CODE` redirigent automatiquement vers `jeu.html`.

## Mode compétitif

- 5 photos, **15 secondes par manche**. Le temps ne court qu'à partir du moment où la photo est affichée.
- À la fin du temps, le point déjà placé est validé tel quel. Sans point placé, la manche vaut **0 point** (« Temps écoulé »).
- Barème des points identique au mode classique.
- Son classement est **séparé** de celui du mode classique et **repart de zéro chaque lundi à 00:00, heure de Paris**.
  Rien n'est supprimé : chaque score est rangé dans sa semaine. La page de classement affiche le compte à rebours
  jusqu'à la remise à zéro et le podium de la semaine précédente.
- Un joueur n'apparaît qu'une fois, avec son meilleur score de la semaine (« Marie » et « marie » sont le même joueur).
- Comme en classique, une partie compétitive donne des jetons Wikimaster.

## À configurer

- **Rien pour tester** : sans Supabase, les classements restent dans le navigateur.
- **Classement partagé du mode compétitif** : coller `scores_competitive.sql` dans Supabase → SQL Editor → Run (une seule fois).
  La semaine est fixée par la base (le navigateur n'envoie que le pseudo et le score), et un score ne peut être ajouté que
  dans la semaine en cours. Tant que ce script n'est pas passé, le jeu affiche une erreur de classement pour ce mode.
- **Multijoueur** : voir `MULTIJOUEUR.md`.

## Fichiers ajoutés

| Fichier | Rôle |
|---|---|
| `weekly.js` | Calcul de la semaine (lundi 00:00 à Paris, changements d'heure inclus) et du compte à rebours. |
| `scoreboard.js` | Fabrique de classements : `Scoreboard` (classique) et `CompetitiveBoard` (hebdomadaire). |
| `scores_competitive.sql` | Table, règles de sécurité et vue du classement hebdomadaire. |
| `img/home-1.jpg`, `img/home-2.jpg` | Vignettes légères de l'accueil. |
| `tests/weekly.test.js` | `node tests/weekly.test.js` |

## Limites connues

- Comme le classement classique, le score est envoyé par le navigateur : un joueur technique pourrait en envoyer un faux.
- Les photos du mode compétitif sont tirées au hasard à chaque partie (pas de série commune pour toute la semaine).


## Choix des photos

`picker.js` choisit les photos d'une partie : chaque photo est montrée une fois avant qu'aucune ne revienne (mémoire dans le navigateur), les photos ajoutées sont tirées en priorité, une photo qui ne charge pas est remplacée automatiquement (hors multijoueur). Tests : `node tests/picker.test.js`.

## Jetons du podium hebdomadaire

Le top 3 du classement compétitif de la semaine passée reçoit des jetons Wikimaster : 1er 10, 2e 6, 3e 3 (montants dans `weekly_rewards.sql` et `Weekly.REWARDS`). Le joueur connecté les reçoit en ouvrant le classement compétitif ; une seule fois par semaine. Nécessite `scores_competitive.sql` puis `weekly_rewards.sql` sur Supabase.

## Mode Hardcore (`hardcore.html`)

6 défis presque impossibles, accessibles depuis le menu **Quêtes** de WikiCS (bouton « Zone Hardcore ») ou directement par `hardcore.html`. Un seul point sous le seuil et la tentative est perdue (bouton **Rejouer**). Réussir un défi donne un **titre en flammes** (italique, dégradé animé) affiché à côté du pseudo dans les classements ; réussir les 6 donne **« Obédient Créateur de la Matière Cosmique et de CSguessr »**.

| Défi | Nom | Règle | Seuil par photo | Titre |
|---|---|---|---|---|
| 1 | Le Marathon Infernal | 50 photos, 7 s, défilement automatique | 4900 (≈ 2 m) | Forçat du Brasier |
| 2 | Le Plan Figé | 10 photos, 8 s, carte sans zoom (zoom 17 imposé, déplaçable) | 4900 (≈ 2 m) | Oracle Sans Zoom |
| 3 | La Lentille du Chaos | 10 photos, 10 s, photo agrandie ×3 au hasard | 4850 (≈ 3 m) | Œil du Chaos |
| 4 | L'Éclair Noir | 15 photos visibles 0,15 s (puis brouillage), puis 10 s pour placer le point | 4875 (≈ 2,5 m) | Rétine d'Éclair |
| 5 | Le Sablier Maudit | 10 photos, le temps diminue à chaque manche : 12 s, 11 s… 3 s | 4850 (≈ 3 m) | Veilleur du Sablier |
| 6 | Le Brouillard Éternel | 10 photos, 10 s, photo très floue qui ne devient nette que peu à peu (flou 30 px → 0) | 4850 (≈ 3 m) | Voyant du Brouillard |

Le barème est celui de `jeu.html` : `5000 · e^(−d/100)`. **5000 pile exigerait moins de 1 cm** : aucun défi ne l'exige.
Le défi 1 (Marathon) est verrouillé tant que la base compte moins de 50 photos différentes.

- **Réglages** : tout est dans `DEFIS` (`hardcore-core.js`). Les mêmes valeurs (manches, seuil) sont dans `hardcore.sql` (table `hardcore_defis`) : si tu en changes une, change-la aux deux endroits.
- **Base** : coller `hardcore.sql` dans Supabase → SQL Editor → Run (une fois). Tables `hardcore_defis`, `hardcore_runs`, `hardcore_titles` (sans accès direct) et fonctions `hardcore_start`, `hardcore_finish`, `my_hardcore`, `hardcore_titles`. Il faut un compte Wikimaster pour gagner un titre ; sans compte, la page sert d'entraînement.
- **Ambiance** : sons générés par le navigateur (WebAudio), aucun fichier. Bouton « Son » pour couper (réglage mémorisé).
- **Limite connue** : comme pour les scores, les points sont calculés dans le navigateur. La base revérifie le nombre de manches, le seuil de chaque manche et la durée minimale depuis le départ, mais un joueur technique pourrait encore forger une réussite.
- **Tests** : `node tests/hardcore.test.js`.
