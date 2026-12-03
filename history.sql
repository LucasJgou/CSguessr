-- À coller dans Supabase → SQL Editor → Run (une seule fois).
-- Historique des manches par joueur : sert à la page « Ma progression » (progression.html)
-- et aux statistiques par photo, réservées à l'admin (onglet « Statistiques » de moderation.html).
--
-- Sécurité :
--   * un joueur connecté ne peut écrire et lire QUE ses propres lignes (user_id = auth.uid(), fixé par la base) ;
--   * les statistiques de toutes les photos passent par photo_stats(), qui vérifie l'e-mail du compte admin
--     (le même que dans moderation.sql : remplace TON-EMAIL@exemple.fr ci-dessous avant de lancer) ;
--   * les anonymes n'ont aucun accès.
-- Limite connue (comme pour les classements) : la manche est envoyée par le navigateur, un joueur technique
-- pourrait donc enregistrer de fausses manches dans SON historique, mais jamais dans celui d'un autre.

create table if not exists public.round_history (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  played_at timestamptz not null default now(),
  mode text not null check (mode in ('solo', 'competitive')),
  photo_key text not null check (char_length(photo_key) between 1 and 200),
  target_lat double precision not null check (target_lat between 48.69 and 48.73),
  target_lng double precision not null check (target_lng between 2.14 and 2.20),
  guess_lat double precision,                 -- null si le temps est écoulé (mode compétitif)
  guess_lng double precision,
  distance_m real check (distance_m is null or distance_m >= 0),
  points integer not null check (points between 0 and 5000),
  check ((guess_lat is null) = (guess_lng is null))
);

create index if not exists round_history_user_idx on public.round_history (user_id, played_at desc);
create index if not exists round_history_photo_idx on public.round_history (photo_key);

alter table public.round_history enable row level security;

create policy "joueur lit son historique" on public.round_history
  for select to authenticated using (user_id = auth.uid());

create policy "joueur ajoute a son historique" on public.round_history
  for insert to authenticated with check (user_id = auth.uid());

create policy "joueur efface son historique" on public.round_history
  for delete to authenticated using (user_id = auth.uid());

-- Statistiques par photo (admin uniquement)
create or replace function public.photo_stats()
returns table (
  photo_key text,
  target_lat double precision,
  target_lng double precision,
  plays bigint,
  players bigint,
  timeouts bigint,
  avg_points numeric,
  avg_distance_m numeric,
  median_distance_m double precision
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if coalesce(auth.jwt() ->> 'email', '') <> 'TON-EMAIL@exemple.fr' then
    raise exception 'acces refuse' using errcode = '42501';
  end if;
  return query
    select h.photo_key,
           avg(h.target_lat), avg(h.target_lng),
           count(*), count(distinct h.user_id),
           count(*) filter (where h.guess_lat is null),
           round(avg(h.points), 0),
           round(avg(h.distance_m)::numeric, 1),
           percentile_cont(0.5) within group (order by h.distance_m)
    from public.round_history h
    group by h.photo_key;
end;
$$;

revoke all on function public.photo_stats() from public, anon;
grant execute on function public.photo_stats() to authenticated;
