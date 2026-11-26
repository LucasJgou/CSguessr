-- À coller dans Supabase → SQL Editor → Run (une seule fois), pour activer le CLASSEMENT DU MODE COMPÉTITIF.
-- Sans ce script, le mode compétitif fonctionne mais son classement reste dans le navigateur de chaque joueur.
--
-- Principe : chaque score est rangé dans la semaine où il a été joué. Une semaine commence le lundi à 00:00
-- (heure de Paris). Le classement affiché ne regarde que la semaine en cours : il repart donc de zéro chaque lundi,
-- sans rien supprimer. Les semaines passées restent en base (le jeu affiche le podium de la semaine dernière).

create table public.scores_comp (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- Rempli par la base, jamais par le navigateur : lundi de la semaine en cours, à Paris
  week_start date not null default (date_trunc('week', now() at time zone 'Europe/Paris'))::date,
  pseudo text not null check (char_length(pseudo) between 1 and 16),
  score integer not null check (score between 0 and 25000)   -- 5 manches x 5000 points
);

create index scores_comp_week_idx on public.scores_comp (week_start, score desc);

alter table public.scores_comp enable row level security;

-- Tout le monde peut lire le classement
create policy "lecture des scores competitifs" on public.scores_comp
  for select to anon using (true);

-- Tout le monde peut ajouter un score, mais uniquement dans la semaine en cours
create policy "ajout de score competitif" on public.scores_comp
  for insert to anon
  with check (week_start = (date_trunc('week', now() at time zone 'Europe/Paris'))::date);

-- « Vue » : le meilleur score de chaque joueur pour la semaine en cours uniquement
-- (« Marie », « marie » et « MARIE » comptent pour le même joueur).
create or replace view public.scores_comp_best
with (security_invoker = true) as
select distinct on (lower(btrim(pseudo)))
  lower(btrim(pseudo)) as key,
  pseudo,
  score,
  created_at
from public.scores_comp
where week_start = (date_trunc('week', now() at time zone 'Europe/Paris'))::date
order by lower(btrim(pseudo)), score desc, created_at asc;

grant select on public.scores_comp_best to anon;
