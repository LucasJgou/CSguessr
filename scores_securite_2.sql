-- SÉCURITÉ DES SCORES — partie 1b : version finale des fonctions (déjà appliquée sur Supabase ; ce fichier remplace
-- game_start / game_finish / claim_game_tokens de scores_securite.sql, à lancer après lui si tu reconstruis la base).
alter table public.game_sessions add column if not exists late boolean not null default false;

drop function if exists public.game_start(text);
create or replace function public.game_start(p_mode text, p_late boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); sid uuid;
begin
  perform 1 from public.profiles where id = me for no key update;
  if not found then raise exception 'connexion requise'; end if;
  if p_mode is null or p_mode not in ('solo', 'competitive') then raise exception 'mode invalide'; end if;
  delete from public.game_sessions where user_id = me and finished_at is null;
  delete from public.game_sessions where user_id = me and started_at < now() - interval '30 days';
  -- p_late : le joueur ne s'est connecté qu'à la fin de la partie ; la durée ne peut alors pas être contrôlée (les points, eux, le sont toujours)
  insert into public.game_sessions (user_id, mode, late) values (me, p_mode, coalesce(p_late, false)) returning id into sid;
  return sid;
end $$;

create or replace function public.verify_rounds(p_mode text, p_rounds jsonb) returns integer
language plpgsql stable security definer set search_path = public as $$
declare n constant integer := 5; el jsonb; k integer := 0; tot integer := 0; f text; la double precision; lo double precision; t record; keys text[] := '{}';
begin
  if p_rounds is null or jsonb_typeof(p_rounds) <> 'array' or jsonb_array_length(p_rounds) <> n then raise exception 'manches invalides'; end if;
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
    elsif p_mode = 'competitive' then
      null;
    else
      raise exception 'point manquant';
    end if;
  end loop;
  return tot;
end $$;
revoke all on function public.verify_rounds(text, jsonb) from public, anon, authenticated;

create or replace function public.game_finish(p_session uuid, p_rounds jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s public.game_sessions; name text; last timestamptz; new_id uuid; tot integer;
begin
  select * into s from public.game_sessions where id = p_session and user_id = me for update;
  if not found then raise exception 'partie inconnue'; end if;
  if s.finished_at is not null then raise exception 'partie deja terminee'; end if;
  if not s.late and extract(epoch from clock_timestamp() - s.started_at) < 10 then raise exception 'partie trop rapide'; end if;
  select pseudo, last_score_at into name, last from public.profiles where id = me for no key update;
  if name is null then raise exception 'connexion requise'; end if;
  tot := public.verify_rounds(s.mode, p_rounds);
  perform pg_advisory_xact_lock(hashtext('scores'));
  if last > clock_timestamp() - interval '20 seconds' then raise exception 'partie trop rapprochee'; end if;
  update public.profiles set last_score_at = clock_timestamp() where id = me;
  update public.game_sessions set finished_at = clock_timestamp(), total = tot where id = s.id;
  if s.mode = 'solo' then
    insert into public.scores (pseudo, score, user_id, created_at) values (name, tot, me, clock_timestamp()) returning id into new_id;
  else
    insert into public.scores_comp (pseudo, score, user_id, created_at) values (name, tot, me, clock_timestamp()) returning id into new_id;
  end if;
  if not s.claimed then   -- progression des quêtes : une partie est comptée une seule fois (ici ou à la réclamation des jetons)
    insert into public.games (user_id, mode, score, finished_at) values (me, s.mode, tot, clock_timestamp());
  end if;
  perform public.prune_scores();
  return jsonb_build_object('id', new_id, 'score', tot, 'session', s.id);
end $$;

drop function if exists public.claim_game_tokens(uuid);
create or replace function public.claim_game_tokens(p_session uuid, p_rounds jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); s public.game_sessions; p public.profiles%rowtype; g integer; tot integer;
begin
  select * into s from public.game_sessions where id = p_session and user_id = me for update;
  if not found then raise exception 'partie inconnue'; end if;
  if s.claimed then return 0; end if;
  if not s.late and extract(epoch from clock_timestamp() - s.started_at) < 10 then raise exception 'partie trop rapide'; end if;
  tot := public.verify_rounds(s.mode, p_rounds);
  select * into p from public.profiles where id = me for update;
  if p.day <> current_date then p.earned_today := 0; end if;
  g := least(greatest(tot, 0), 25000) / 1000;
  g := greatest(least(g, 600 - p.earned_today), 0);
  update public.profiles set tokens = tokens + g, earned_today = p.earned_today + g, day = current_date where id = me;
  update public.game_sessions set claimed = true where id = s.id;
  if s.finished_at is null then
    insert into public.games (user_id, mode, score, finished_at) values (me, s.mode, tot, clock_timestamp());
  end if;
  return g;
end $$;

revoke all on function public.game_start(text, boolean), public.game_finish(uuid, jsonb), public.claim_game_tokens(uuid, jsonb) from public, anon;
grant execute on function public.game_start(text, boolean), public.game_finish(uuid, jsonb), public.claim_game_tokens(uuid, jsonb) to authenticated;
