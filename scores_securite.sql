-- ============================================================================================
-- SÉCURITÉ DES SCORES — partie 1 : AJOUTS (ne casse rien, l'ancien site continue de marcher)
-- Le navigateur n'envoie plus « mon score est 25000 » : il envoie où il a cliqué à chaque manche, et c'est la base
-- qui recalcule les points à partir des vraies coordonnées de chaque photo. Une partie = une session ouverte par
-- la base (game_start), terminée une seule fois (game_finish), avec une durée minimale.
-- La partie 2 (scores_securite_cutover.sql) ferme les anciennes fonctions ; à lancer seulement une fois le nouveau site en ligne.
-- ============================================================================================

-- 1. Coordonnées des photos locales (photos/photo_N.jpg, celles de photos.js) : la base doit les connaître pour recalculer.
--    À mettre à jour si une photo est ajoutée dans photos.js.
create table if not exists public.local_photos (file text primary key, lat double precision not null, lng double precision not null);
alter table public.local_photos enable row level security;
revoke all on public.local_photos from anon, authenticated;
insert into public.local_photos (file, lat, lng) values
  ('photos/photo_1.jpg', 48.70780, 2.16209), ('photos/photo_2.jpg', 48.70825, 2.16150), ('photos/photo_3.jpg', 48.70958, 2.16467),
  ('photos/photo_4.jpg', 48.70833, 2.16703), ('photos/photo_5.jpg', 48.70773, 2.16136), ('photos/photo_6.jpg', 48.71031, 2.16429)
on conflict (file) do update set lat = excluded.lat, lng = excluded.lng;

-- 2. Sessions de partie (classique / compétitif)
create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  mode text not null check (mode in ('solo', 'competitive')),
  started_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz,
  total integer,
  claimed boolean not null default false
);
create index if not exists game_sessions_user_idx on public.game_sessions (user_id, started_at desc);
alter table public.game_sessions enable row level security;
revoke all on public.game_sessions from anon, authenticated;

-- 3. Coordonnées d'une photo d'après sa clé : « photos/photo_N.jpg » (locale) ou chemin dans le stockage (photo validée)
create or replace function public.photo_truth(p_key text) returns table (lat double precision, lng double precision)
language sql stable security definer set search_path = public as $$
  select l.lat, l.lng from public.local_photos l where l.file = p_key
  union all
  select p.lat, p.lng from public.photos p where p.approved and p.path = p_key
  limit 1
$$;
revoke all on function public.photo_truth(text) from public, anon, authenticated;

-- 4. Points d'une manche : même formule que le jeu (5000 · e^(−distance/100 m)), arrondi comme Math.round
create or replace function public.round_points(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns integer language sql immutable set search_path = public as $$
  select floor(5000 * exp(-(2 * 6371000 * asin(least(1, sqrt(
    power(sin(radians(b_lat - a_lat) / 2), 2) + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2)
  )))) / 100.0) + 0.5)::integer
$$;
revoke all on function public.round_points(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- 5. Ouverture d'une partie
create or replace function public.game_start(p_mode text) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid;
begin
  perform 1 from public.profiles where id = me for no key update;
  if not found then raise exception 'connexion requise'; end if;
  if p_mode is null or p_mode not in ('solo', 'competitive') then raise exception 'mode invalide'; end if;
  delete from public.game_sessions where user_id = me and finished_at is null;                    -- une seule partie ouverte à la fois
  delete from public.game_sessions where user_id = me and started_at < now() - interval '30 days';
  insert into public.game_sessions (user_id, mode) values (me, p_mode) returning id into sid;
  return sid;
end $$;

-- 6. Fin de partie : p_rounds = [{"f": "photos/photo_3.jpg", "lat": 48.7, "lng": 2.16}, ...] (lat/lng nuls = temps écoulé, compétitif seulement)
create or replace function public.game_finish(p_session uuid, p_rounds jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); s public.game_sessions; name text; last timestamptz; new_id uuid;
  n constant integer := 5;            -- manches par partie (ROUNDS dans jeu.html)
  min_round constant numeric := 2;    -- secondes minimum par manche (voir, cliquer, valider)
  el jsonb; k integer := 0; tot integer := 0; f text; la double precision; lo double precision; t record; keys text[] := '{}';
begin
  select * into s from public.game_sessions where id = p_session and user_id = me for update;
  if not found then raise exception 'partie inconnue'; end if;
  if s.finished_at is not null then raise exception 'partie deja terminee'; end if;
  if p_rounds is null or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) <> n then raise exception 'manches invalides'; end if;
  if extract(epoch from clock_timestamp() - s.started_at) < n * min_round then raise exception 'partie trop rapide'; end if;
  select pseudo, last_score_at into name, last from public.profiles where id = me for no key update;
  if name is null then raise exception 'connexion requise'; end if;

  for el in select * from jsonb_array_elements(p_rounds) loop
    k := k + 1;
    if jsonb_typeof(el) <> 'object' or jsonb_typeof(el -> 'f') <> 'string' then raise exception 'manche % invalide', k; end if;
    f := el ->> 'f';
    if f = any(keys) then raise exception 'photo en double'; end if;
    keys := keys || f;
    select * into t from public.photo_truth(f);
    if not found then raise exception 'photo inconnue'; end if;
    if jsonb_typeof(el -> 'lat') = 'number' and jsonb_typeof(el -> 'lng') = 'number' then
      la := (el ->> 'lat')::double precision; lo := (el ->> 'lng')::double precision;
      if la not between -90 and 90 or lo not between -180 and 180 then raise exception 'coordonnees invalides'; end if;
      tot := tot + public.round_points(la, lo, t.lat, t.lng);
    elsif s.mode = 'competitive' then
      null;                           -- temps écoulé sans point placé : 0 point
    else
      raise exception 'point manquant';
    end if;
  end loop;

  perform pg_advisory_xact_lock(hashtext('scores'));
  if last > clock_timestamp() - interval '20 seconds' then raise exception 'partie trop rapprochee'; end if;
  update public.profiles set last_score_at = clock_timestamp() where id = me;
  update public.game_sessions set finished_at = clock_timestamp(), total = tot where id = s.id;
  if s.mode = 'solo' then
    insert into public.scores (pseudo, score, user_id, created_at) values (name, tot, me, clock_timestamp()) returning id into new_id;
  else
    insert into public.scores_comp (pseudo, score, user_id, created_at) values (name, tot, me, clock_timestamp()) returning id into new_id;
  end if;
  insert into public.games (user_id, mode, score, finished_at) values (me, s.mode, tot, clock_timestamp());   -- progression des quêtes
  perform public.prune_scores();
  return jsonb_build_object('id', new_id, 'score', tot, 'session', s.id);
end $$;

-- 7. Jetons d'une partie vérifiée : calculés par la base d'après le score recalculé, une seule fois par partie
create or replace function public.claim_game_tokens(p_session uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s public.game_sessions; p public.profiles%rowtype; g integer;
begin
  select * into s from public.game_sessions where id = p_session and user_id = me for update;
  if not found or s.finished_at is null then raise exception 'partie inconnue'; end if;
  if s.claimed then return 0; end if;
  select * into p from public.profiles where id = me for update;
  if p.day <> current_date then p.earned_today := 0; end if;
  g := least(greatest(s.total, 0), 25000) / 1000;
  g := greatest(least(g, 600 - p.earned_today), 0);   -- plafond : 600 jetons par jour (inchangé)
  update public.profiles set tokens = tokens + g, earned_today = p.earned_today + g, day = current_date where id = me;
  update public.game_sessions set claimed = true where id = s.id;
  return g;
end $$;

-- 8. Hardcore : même principe. On envoie les clics, la base recalcule les points puis applique les mêmes règles qu'avant.
create or replace function public.hardcore_finish_v2(p_run uuid, p_rounds jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid(); r public.hardcore_runs; d public.hardcore_defis; el jsonb; t record; f text;
  pts integer[] := '{}'; secs numeric; good boolean; fresh boolean := false; won text[];
begin
  select * into r from public.hardcore_runs where id = p_run and user_id = me for update;
  if not found then raise exception 'tentative inconnue'; end if;
  if r.finished_at is not null then raise exception 'tentative deja terminee'; end if;
  select * into d from public.hardcore_defis where id = r.defi;
  if p_rounds is null or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) > 100 then raise exception 'donnees invalides'; end if;
  for el in select * from jsonb_array_elements(p_rounds) loop
    if jsonb_typeof(el) <> 'object' or jsonb_typeof(el -> 'f') <> 'string' then raise exception 'donnees invalides'; end if;
    select * into t from public.photo_truth(el ->> 'f');
    if not found then raise exception 'photo inconnue'; end if;
    if jsonb_typeof(el -> 'lat') = 'number' and jsonb_typeof(el -> 'lng') = 'number'
       and (el ->> 'lat')::double precision between -90 and 90 and (el ->> 'lng')::double precision between -180 and 180 then
      pts := pts || public.round_points((el ->> 'lat')::double precision, (el ->> 'lng')::double precision, t.lat, t.lng);
    else pts := pts || 0; end if;
  end loop;
  secs := extract(epoch from clock_timestamp() - r.started_at);
  good := coalesce(array_length(pts, 1), 0) = d.rounds
          and secs >= d.min_seconds
          and not exists (
            select 1 from unnest(pts) with ordinality as u(x, i)
            where x < case when i = d.rounds and d.last_min_points is not null then d.last_min_points else d.min_points end);
  update public.hardcore_runs set finished_at = clock_timestamp(), ok = good, points = pts where id = r.id;
  if good then
    insert into public.hardcore_titles (user_id, defi) values (me, r.defi) on conflict do nothing;
    fresh := found;
  end if;
  select coalesce(array_agg(defi order by defi), '{}') into won from public.hardcore_titles where user_id = me;
  return json_build_object('ok', good, 'defi', r.defi, 'new', fresh, 'won', won,
                           'cosmic', coalesce(array_length(won, 1), 0) = (select count(*) from public.hardcore_defis));
end $$;

-- 9. Droits : seuls les comptes connectés appellent ces fonctions
revoke all on function public.game_start(text), public.game_finish(uuid, jsonb), public.claim_game_tokens(uuid), public.hardcore_finish_v2(uuid, jsonb) from public, anon;
grant execute on function public.game_start(text), public.game_finish(uuid, jsonb), public.claim_game_tokens(uuid), public.hardcore_finish_v2(uuid, jsonb) to authenticated;

-- 10. Ménage des droits inutiles (sans effet sur le site : PostgREST ne passe jamais par TRUNCATE/TRIGGER/REFERENCES,
--     et les écritures directes sur ces tables étaient déjà refusées par la sécurité par ligne)
do $$ declare t record; begin
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
    execute format('revoke truncate, trigger, references on public.%I from anon, authenticated', t.relname);
  end loop;
end $$;
revoke insert, update, delete on public.profiles from anon, authenticated;
revoke all on public.weekly_rewards from anon, authenticated;
revoke update, delete on public.multi_games from anon, authenticated;
