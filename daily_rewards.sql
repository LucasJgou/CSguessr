-- À coller dans Supabase → SQL Editor → Run.
-- Récompense de fidélité : des jetons WikiCS pour chaque jour de connexion, de plus en plus généreuse
-- sur 7 jours. Après le 7e jour, un nouveau cycle commence ; un jour manqué ramène au jour 1.
--
-- Tout est décidé par la base : jour (heure de Paris), série, montant, un seul versement par jour.
-- Hypothèse (comme weekly_rewards.sql) : la table public.profiles a les colonnes id et tokens.

-- Barème du jour 1 au jour 7 (40 jetons par semaine complète). Modifie les nombres puis relance le script.
create or replace function public.daily_reward_schedule()
returns integer[] language sql immutable as $$ select array[2, 3, 4, 5, 6, 8, 12] $$;
grant execute on function public.daily_reward_schedule() to anon, authenticated;

create table if not exists public.daily_streaks (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_day date,
  streak integer not null default 0,   -- jours consécutifs
  best integer not null default 0      -- record personnel
);
alter table public.daily_streaks enable row level security;   -- aucune policy : accès direct interdit

create or replace function public.claim_daily_reward()
returns json language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Europe/Paris')::date;
  plan integer[] := public.daily_reward_schedule();
  s public.daily_streaks;
  day_no integer; gain integer := 0; balance integer; state text := 'already';
begin
  if me is null then return json_build_object('status', 'login'); end if;
  if not exists (select 1 from public.profiles where id = me) then return json_build_object('status', 'noprofile'); end if;

  insert into public.daily_streaks (user_id) values (me) on conflict (user_id) do nothing;
  select * into s from public.daily_streaks where user_id = me for update;   -- deux onglets : un seul versement

  if s.last_day is distinct from today then
    s.streak := case when s.last_day = today - 1 then s.streak + 1 else 1 end;
    s.best := greatest(s.best, s.streak);
    gain := plan[(s.streak - 1) % array_length(plan, 1) + 1];
    update public.daily_streaks set last_day = today, streak = s.streak, best = s.best where user_id = me;
    update public.profiles set tokens = tokens + gain where id = me;
    state := 'ok';
  end if;

  day_no := (s.streak - 1) % array_length(plan, 1) + 1;
  select tokens into balance from public.profiles where id = me;
  return json_build_object('status', state, 'streak', s.streak, 'best', s.best, 'day', day_no, 'tokens', gain,
                           'balance', balance, 'schedule', plan);
end $$;

revoke all on function public.claim_daily_reward() from public, anon;
grant execute on function public.claim_daily_reward() to authenticated;
