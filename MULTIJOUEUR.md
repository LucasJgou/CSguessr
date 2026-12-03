# Multijoueur CSguessr

## Comment ça se joue

1. Sur la page d'accueil, un joueur clique sur **Créer un salon** dans la carte **Multijoueur**. Il reçoit un code à 4 caractères (ex. `7K6N`) et devient l'**hôte**.
2. Les autres entrent le code dans la carte **Multijoueur** de l'accueil, ou ouvrent le **lien d'invitation** (bouton « Copier le lien d'invitation » : `jeu.html?mode=multi&salon=CODE`).
3. L'hôte choisit le nombre de manches et le **minuteur** (aucun, 15 s, 30 s, 1 min, 2 min) puis lance la partie.
4. Tout le monde voit **la même photo en même temps**. À droite de l'écran, le tableau **Scores en direct** se met à jour : une coche ✓ apparaît quand un joueur a validé, les points de la manche ne sont dévoilés qu'une fois la manche terminée.
5. La manche se termine quand tous ont validé, ou à la fin du minuteur (le point déjà placé est validé automatiquement, sinon 0 point). La carte montre alors la réponse de chaque joueur. L'hôte passe à la manche suivante quand il veut, sinon elle démarre seule après 12 s.
6. À la fin, le **classement final** s'affiche pour tous. Les scores **disparaissent quand la page est fermée**, sauf si un joueur clique sur **Sauvegarder dans l'historique**.

## Ce qu'il faut configurer

- **Rien pour jouer** : le temps réel passe par Supabase Realtime (déjà inclus dans le projet Supabase de `config.js`), sans aucune table.
  Si le multijoueur ne se connecte pas, vérifie dans Supabase → *Realtime → Settings* que **« Allow public access »** est activé.
- **Pour l'historique partagé (facultatif)** : coller `multi_games.sql` dans Supabase → SQL Editor → Run. Sans cela, la partie est sauvegardée dans le navigateur du joueur.

## Fichiers

| Fichier | Rôle |
|---|---|
| `multi-core.js` | Logique de la partie (salon, manches, minuteur, scores), sans écran ni réseau. |
| `multi.js` | Transport Supabase Realtime + interface (salon, scores en direct, classement final, historique). |
| `multi_games.sql` | Table de l'historique (facultatif). |
| `tests/multi-core.test.js` | Tests automatiques du moteur : `node tests/multi-core.test.js` |

Les deux scripts sont chargés en fin de `jeu.html`, la page du jeu. Le jeu solo n'est modifié que par deux lignes (bouton de validation et textes du bouton), qui ne s'activent qu'en partie multijoueur.

## Tester sans Supabase

Ajouter `&mp=local` à l'adresse (ex. `jeu.html?mode=multi&mp=local`) : les onglets d'un même navigateur peuvent alors jouer ensemble.

## Limites connues

- Les jetons Wikimaster ne sont pas distribués en multijoueur (seules les parties solo en donnent).
- L'hôte arbitre la partie : s'il quitte, la partie se ferme pour tout le monde.
- Les joueurs sont identifiés par le code du salon : quiconque le connaît peut entrer tant que la partie n'est pas lancée. Pas de mot de passe.
