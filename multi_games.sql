-- À coller dans Supabase → SQL Editor → Run (une seule fois). FACULTATIF.
-- Crée l'historique des parties multijoueur : le bouton « Sauvegarder dans l'historique » écrit une ligne ici.
-- Sans ce script, le multijoueur fonctionne quand même : la partie est alors gardée dans le navigateur du joueur.
-- Rien n'est écrit pendant la partie elle-même : les scores en direct ne passent que par Supabase Realtime (aucune table).

create table public.multi_games (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  code text not null check (char_length(code) between 4 and 6),
  finished_at timestamptz not null,
  rounds integer not null check (rounds between 1 and 20),
  -- [{ "pseudo": "Marie", "total": 18200, "rounds": [5000, 4100, ...] }, ...]
  players jsonb not null check (
    jsonb_typeof(players) = 'array'
    and jsonb_array_length(players) between 1 and 12
    and pg_column_size(players) < 4000
  ),
  -- Tous les joueurs d'une partie envoient la même ligne : la 2e est ignorée
  unique (code, finished_at)
);

create index multi_games_finished_idx on public.multi_games (finished_at desc);

alter table public.multi_games enable row level security;

-- Tout le monde peut lire l'historique
create policy "lecture de l'historique" on public.multi_games
  for select to anon using (true);

-- Tout le monde peut ajouter une partie (les contraintes ci-dessus bornent le contenu)
create policy "ajout d'une partie" on public.multi_games
  for insert to anon with check (true);
