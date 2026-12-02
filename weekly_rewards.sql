-- À coller dans Supabase → SQL Editor → Run (une seule fois), APRÈS scores_competitive.sql.
-- Récompense le TOP 3 du classement compétitif de la semaine passée en jetons Wikimaster.
-- Montants (modifiables dans la fonction ci-dessous) : 1er = 10 jetons, 2e = 6, 3e = 3.
--
-- Fonctionnement : le joueur connecté à son compte Wikimaster ouvre le classement compétitif ; le site appelle
-- claim_weekly_podium(). La base retrouve le pseudo de son profil, regarde s'il était dans le top 3 de la semaine
-- dernière (même règle que le classement : meilleur score par pseudo, égalité = le plus ancien) et ajoute les jetons.
-- Une récompense par joueur et par semaine : la table weekly_rewards empêche de la réclamer deux fois.
--
-- Hypothèse à vérifier : la table public.profiles a les colonnes id (= auth.users.id), pseudo et tokens
-- (c'est ce que lit claim.js). Sinon, adapter les trois lignes marquées « profiles ».

create table if not exists public.weekly_rewards (
  week_start date not null,                 -- lundi de la semaine récompensée
  user_id uuid not null,
  rank integer not null check (rank between 1 and 3),
  tokens integer not null,
  created_at timestamptz not null default now(),
  primary key (week_start, user_id)
);
alter table public.weekly_rewards enable row level security;   -- aucune policy : personne ne lit ni n'écrit directement

create or replace function public.claim_weekly_podium()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  prev date := (date_trunc('week', now() at time zone 'Europe/Paris'))::date - 7;
  me text;
  rk integer;
  amount integer;
begin
  if uid is null then return json_build_object('status', 'login'); end if;

  select lower(btrim(pseudo)) into me from public.profiles where id = uid;          -- profiles
  if me is null then return json_build_object('status', 'noprofile'); end if;

  with best as (
    select distinct on (lower(btrim(pseudo))) lower(btrim(pseudo)) as k, score, created_at
    from public.scores_comp where week_start = prev
    order by lower(btrim(pseudo)), score desc, created_at asc
  ), ranked as (
    select k, row_number() over (order by score desc, created_at asc) as r from best
  )
  select r into rk from ranked where k = me and r <= 3;

  if rk is null then return json_build_object('status', 'none'); end if;
  amount := case rk when 1 then 10 when 2 then 6 else 3 end;

  insert into public.weekly_rewards (week_start, user_id, rank, tokens)
  values (prev, uid, rk, amount) on conflict do nothing;
  if not found then return json_build_object('status', 'already', 'rank', rk, 'tokens', amount); end if;

  update public.profiles set tokens = tokens + amount where id = uid;                -- profiles
  return json_build_object('status', 'ok', 'rank', rk, 'tokens', amount);
end;
$$;

revoke all on function public.claim_weekly_podium() from public, anon;
grant execute on function public.claim_weekly_podium() to authenticated;
