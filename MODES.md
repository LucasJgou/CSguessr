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
