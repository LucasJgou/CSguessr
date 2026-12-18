-- ============================================================================================
-- BANNIR UN COMPTE (réservé aux modérateurs). Effets d'un bannissement :
--   1. les scores du joueur disparaissent des classements (ils sont mis de côté dans scores_archive : on peut les rétablir) ;
--   2. il ne peut plus se connecter (auth.users.banned_until) ; sa session en cours ne peut plus enregistrer de score ;
--   3. l'action est écrite dans moderation_log. « Réintégrer » annule tout et rétablit ses scores.
-- ============================================================================================
create table if not exists public.banned_users (
  user_id uuid primary key,
  pseudo text not null,
  reason text,
  banned_by text,
  banned_at timestamptz not null default now()
);
alter table public.banned_users enable row level security;
revoke all on public.banned_users from anon, authenticated;

-- Refuse toute écriture de score / de partie / de défi par un compte banni (même si le jeton de connexion est encore valide)
create or replace function public.trg_block_banned() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and exists (select 1 from public.banned_users b where b.user_id = new.user_id) then raise exception 'compte suspendu'; end if;
  return new;
end $$;
revoke all on function public.trg_block_banned() from public, anon, authenticated;
drop trigger if exists block_banned on public.scores;        create trigger block_banned before insert on public.scores        for each row execute function public.trg_block_banned();
drop trigger if exists block_banned on public.scores_comp;   create trigger block_banned before insert on public.scores_comp   for each row execute function public.trg_block_banned();
drop trigger if exists block_banned on public.games;         create trigger block_banned before insert on public.games         for each row execute function public.trg_block_banned();
drop trigger if exists block_banned on public.hardcore_runs; create trigger block_banned before insert on public.hardcore_runs for each row execute function public.trg_block_banned();
drop trigger if exists block_banned on public.game_sessions; create trigger block_banned before insert on public.game_sessions for each row execute function public.trg_block_banned();

-- Recherche d'un joueur par pseudo (modérateurs)
create or replace function public.mod_find_players(p_query text) returns table (user_id uuid, pseudo text, best_solo integer, best_comp integer, banned boolean, reason text)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'reserve aux moderateurs'; end if;
  return query
    select p.id, p.pseudo,
           (select max(s.score) from public.scores s where s.user_id = p.id),
           (select max(c.score) from public.scores_comp c where c.user_id = p.id),
           exists (select 1 from public.banned_users b where b.user_id = p.id),
           (select b.reason from public.banned_users b where b.user_id = p.id)
    from public.profiles p
    where char_length(coalesce(p_query, '')) >= 2 and p.pseudo ilike '%' || replace(replace(p_query, '%', ''), '_', '\_') || '%'
    order by p.pseudo limit 20;
end $$;

-- Liste des comptes bannis
create or replace function public.mod_banned_list() returns table (user_id uuid, pseudo text, reason text, banned_by text, banned_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator() then raise exception 'reserve aux moderateurs'; end if;
  return query select b.user_id, b.pseudo, b.reason, b.banned_by, b.banned_at from public.banned_users b order by b.banned_at desc limit 200;
end $$;

-- Bannir
create or replace function public.mod_ban(p_user uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := coalesce(auth.jwt() ->> 'email', '?'); pseudo_ text; mail text; n1 integer; n2 integer;
begin
  if not public.is_moderator() then raise exception 'reserve aux moderateurs'; end if;
  select pseudo into pseudo_ from public.profiles where id = p_user;
  if pseudo_ is null then raise exception 'joueur introuvable'; end if;
  if p_user = auth.uid() then raise exception 'tu ne peux pas te bannir toi-meme'; end if;
  select lower(email) into mail from auth.users where id = p_user;
  if mail = 'admin@csguessr.fr' or exists (select 1 from public.moderators m where m.user_id = p_user or (m.email is not null and lower(m.email) = mail)) then
    raise exception 'on ne peut pas bannir un moderateur';
  end if;
  insert into public.banned_users (user_id, pseudo, reason, banned_by) values (p_user, pseudo_, nullif(left(btrim(coalesce(p_reason, '')), 200), ''), me)
    on conflict (user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by, banned_at = now();
  -- les scores sont mis de côté (rétablis si le compte est réintégré), puis retirés des classements
  with gone as (delete from public.scores where user_id = p_user returning *)
    insert into public.scores_archive (board, id, pseudo, score, created_at, user_id) select 'banni_classique', id, pseudo, score, created_at, user_id from gone;
  get diagnostics n1 = row_count;
  with gone as (delete from public.scores_comp where user_id = p_user returning *)
    insert into public.scores_archive (board, id, pseudo, score, created_at, week_start, user_id) select 'banni_competitif', id, pseudo, score, created_at, week_start, user_id from gone;
  get diagnostics n2 = row_count;
  update auth.users set banned_until = 'infinity' where id = p_user;
  insert into public.moderation_log (moderator, tbl, row_id, action, detail) values (me, 'profiles', p_user::text, 'ban', pseudo_ || ' : ' || coalesce(nullif(left(btrim(coalesce(p_reason, '')), 200), ''), 'sans motif') || ' (' || (n1 + n2) || ' scores retires)');
  return jsonb_build_object('pseudo', pseudo_, 'scores_retires', n1 + n2);
end $$;

-- Réintégrer
create or replace function public.mod_unban(p_user uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := coalesce(auth.jwt() ->> 'email', '?'); pseudo_ text; n1 integer; n2 integer;
begin
  if not public.is_moderator() then raise exception 'reserve aux moderateurs'; end if;
  delete from public.banned_users where user_id = p_user returning pseudo into pseudo_;
  if pseudo_ is null then raise exception 'ce compte n''est pas banni'; end if;
  update auth.users set banned_until = null where id = p_user;
  with back as (delete from public.scores_archive where board = 'banni_classique' and user_id = p_user returning *)
    insert into public.scores (id, pseudo, score, created_at, user_id) select id, pseudo, score, created_at, user_id from back on conflict (id) do nothing;
  get diagnostics n1 = row_count;
  with back as (delete from public.scores_archive where board = 'banni_competitif' and user_id = p_user returning *)
    insert into public.scores_comp (id, pseudo, score, created_at, week_start, user_id) select id, pseudo, score, created_at, week_start, user_id from back on conflict (id) do nothing;
  get diagnostics n2 = row_count;
  insert into public.moderation_log (moderator, tbl, row_id, action, detail) values (me, 'profiles', p_user::text, 'unban', pseudo_ || ' (' || (n1 + n2) || ' scores retablis)');
  return jsonb_build_object('pseudo', pseudo_, 'scores_retablis', n1 + n2);
end $$;

revoke all on function public.mod_find_players(text), public.mod_banned_list(), public.mod_ban(uuid, text), public.mod_unban(uuid) from public, anon;
grant execute on function public.mod_find_players(text), public.mod_banned_list(), public.mod_ban(uuid, text), public.mod_unban(uuid) to authenticated;
