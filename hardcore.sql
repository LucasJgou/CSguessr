-- Mode Hardcore : titres gagnés en réussissant les 6 défis (à coller dans Supabase → SQL Editor → Run, une seule fois).
-- 100 % additif : nouvelles tables et nouvelles fonctions, rien d'existant n'est modifié.
--
-- Sécurité : les tables n'ont AUCUNE règle d'accès direct (RLS activée sans policy, droits retirés). Tout passe par des
-- fonctions SECURITY DEFINER. Limite connue, comme pour les scores : les points sont calculés dans le navigateur.
-- La base vérifie ce qu'elle peut (nombre de manches, seuil de chaque manche, durée minimale écoulée depuis le départ),
-- mais un joueur technique peut encore forger une réussite.

create table if not exists public.hardcore_defis (
  id          text primary key check (id in ('d1','d2','d3','d4','d5','d6','d7')),
  rounds      integer not null check (rounds between 1 and 100),
  min_points  integer not null check (min_points between 1 and 5000),
  last_min_points integer check (last_min_points between 1 and 5000),   -- seuil de la dernière manche, s'il diffère
  min_seconds integer not null check (min_seconds >= 0)
);
-- Mêmes valeurs que hardcore-core.js (rounds, min). min_seconds : durée plausible minimale de la tentative.
insert into public.hardcore_defis (id, rounds, min_points, min_seconds) values
  ('d1', 50, 4900, 330),   -- 50 photos × 7 s, défilement automatique
  ('d3', 10, 4900,  15),
  ('d4', 10, 4850,  15),
  ('d5', 15, 4875,  15),
  ('d6', 10, 4850,  15),   -- Le Sablier Maudit (12 s, 11 s… 3 s)
  ('d7', 10, 4850,  15)    -- Le Brouillard Éternel
on conflict (id) do update set rounds = excluded.rounds, min_points = excluded.min_points, min_seconds = excluded.min_seconds;

create table if not exists public.hardcore_runs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  defi        text not null references public.hardcore_defis(id),
  started_at  timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  ok          boolean,
  points      integer[]
);
create index if not exists hardcore_runs_user_idx on public.hardcore_runs (user_id, started_at desc);

create table if not exists public.hardcore_titles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  defi    text not null references public.hardcore_defis(id),
  won_at  timestamptz not null default now(),
  primary key (user_id, defi)
);

alter table public.hardcore_defis  enable row level security;
alter table public.hardcore_runs   enable row level security;
alter table public.hardcore_titles enable row level security;
revoke all on public.hardcore_defis, public.hardcore_runs, public.hardcore_titles from anon, authenticated;

-- Départ d'une tentative : renvoie son identifiant. Il faut un compte (profil) Wikimaster.
create or replace function public.hardcore_start(p_defi text) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); rid uuid;
begin
  perform 1 from public.profiles where id = me for no key update;
  if not found then raise exception 'connexion requise'; end if;
  if not exists (select 1 from public.hardcore_defis where id = p_defi) then raise exception 'defi inconnu'; end if;
  if exists (select 1 from public.hardcore_runs where user_id = me and started_at > clock_timestamp() - interval '2 seconds') then
    raise exception 'depart trop rapproche';
  end if;
  delete from public.hardcore_runs where user_id = me and started_at < now() - interval '30 days';
  insert into public.hardcore_runs (user_id, defi) values (me, p_defi) returning id into rid;
  return rid;
end $$;

-- Fin d'une tentative réussie côté joueur : la base revérifie, puis accorde le titre.
create or replace function public.hardcore_finish(p_run uuid, p_points integer[]) returns json
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); r public.hardcore_runs; d public.hardcore_defis;
        n integer; secs numeric; good boolean; fresh boolean := false; won text[];
begin
  select * into r from public.hardcore_runs where id = p_run and user_id = me for update;
  if not found then raise exception 'tentative inconnue'; end if;
  if r.finished_at is not null then raise exception 'tentative deja terminee'; end if;
  select * into d from public.hardcore_defis where id = r.defi;
  n := coalesce(array_length(p_points, 1), 0);
  if n > 100 then raise exception 'donnees invalides'; end if;
  secs := extract(epoch from clock_timestamp() - r.started_at);
  good := n = d.rounds
          and secs >= d.min_seconds
          and not exists (
            select 1 from unnest(p_points) with ordinality as u(x, i)
            where x is null or x > 5000
               or x < case when i = d.rounds and d.last_min_points is not null then d.last_min_points else d.min_points end);
  update public.hardcore_runs set finished_at = clock_timestamp(), ok = good, points = p_points where id = r.id;
  if good then
    insert into public.hardcore_titles (user_id, defi) values (me, r.defi) on conflict do nothing;
    fresh := found;
  end if;
  select coalesce(array_agg(defi order by defi), '{}') into won from public.hardcore_titles where user_id = me;
  return json_build_object('ok', good, 'defi', r.defi, 'new', fresh, 'won', won, 'cosmic', coalesce(array_length(won, 1), 0) = (select count(*) from public.hardcore_defis));
end $$;

-- Mes défis réussis (menu des défis)
create or replace function public.my_hardcore() returns json
language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_agg(defi order by defi), '[]'::json) from public.hardcore_titles where user_id = auth.uid()
$$;

-- Titres de tous les joueurs, par pseudo en minuscules : { "marie": { "d": ["d1","d3"], "c": false } } (même idée que player_badges)
create or replace function public.hardcore_titles() returns json
language sql stable security definer set search_path to 'public' as $$
  select coalesce(json_object_agg(k, json_build_object('d', ids, 'c', cnt = (select count(*) from public.hardcore_defis), 'e', eq)), '{}'::json)
  from (select lower(p.pseudo) as k, array_agg(t.defi order by t.defi) as ids, count(*) as cnt, max(p.equipped_title) as eq
        from public.hardcore_titles t join public.profiles p on p.id = t.user_id group by 1) x
$$;

revoke all on function public.hardcore_start(text), public.hardcore_finish(uuid, integer[]), public.my_hardcore(), public.hardcore_titles() from public;
-- Supabase donne aussi ces droits à « anon » par défaut : on les retire explicitement.
revoke execute on function public.hardcore_start(text), public.hardcore_finish(uuid, integer[]), public.my_hardcore() from anon;
grant execute on function public.hardcore_start(text), public.hardcore_finish(uuid, integer[]), public.my_hardcore() to authenticated;
grant execute on function public.hardcore_titles() to anon, authenticated;

-- Historique (déjà appliqué en direct, migration « hardcore_six_defis ») : la Boucle Parfaite (d2) est retirée,
-- le Sablier Maudit (d6) et le Brouillard Éternel (d7) sont ajoutés. Sur une base neuve, le script ci-dessus suffit.
-- delete from public.hardcore_runs where defi = 'd2'; delete from public.hardcore_titles where defi = 'd2'; delete from public.hardcore_defis where id = 'd2';

-- Titre au choix : null = automatique (le plus rare), 'none' = aucun, 'cosmic' = titre ultime, sinon un défi réussi.
alter table public.profiles add column if not exists equipped_title text;
create or replace function public.equip_title(p_title text) returns void
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); n_won integer; n_all integer;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then raise exception 'connexion requise'; end if;
  if p_title is not null and p_title <> 'none' then
    if p_title = 'cosmic' then
      select count(*) into n_won from public.hardcore_titles where user_id = me;
      select count(*) into n_all from public.hardcore_defis;
      if n_won < n_all then raise exception 'titre non obtenu'; end if;
    elsif not exists (select 1 from public.hardcore_titles where user_id = me and defi = p_title) then
      raise exception 'titre non obtenu';
    end if;
  end if;
  update public.profiles set equipped_title = p_title where id = me;
end $$;
create or replace function public.my_title() returns text
language sql stable security definer set search_path to 'public' as $$
  select equipped_title from public.profiles where id = auth.uid()
$$;
revoke all on function public.equip_title(text), public.my_title() from public, anon;
grant execute on function public.equip_title(text), public.my_title() to authenticated;
grant execute on function public.hardcore_titles() to anon, authenticated;
