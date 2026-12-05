-- À exécuter APRÈS daily_rewards.sql.
-- Jetons croissants tant que la série continue (jour 1 = 2, +1 par jour, plafond 30)
-- et un booster offert tous les 7 jours (7, 14, 21...). Un jour manqué ramène au jour 1 ;
-- les jetons et boosters déjà gagnés sont conservés.
-- Hypothèse : public.open_booster() coûte 15 jetons et renvoie des lignes de public.cards.

alter table public.profiles add column if not exists free_boosters integer not null default 0 check (free_boosters >= 0);

create or replace function public.daily_reward_amount(p_day integer)
returns integer language sql immutable set search_path = public as $$ select least(p_day + 1, 30) $$;

-- Barème de la première semaine (affiché aux visiteurs non connectés)
create or replace function public.daily_reward_schedule()
returns integer[] language sql immutable set search_path = public as $$
  select array_agg(public.daily_reward_amount(d) order by d) from generate_series(1, 7) d
$$;

create or replace function public.claim_daily_reward()
returns json language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Europe/Paris')::date;
  s public.daily_streaks;
  gain integer := 0; new_boosters integer := 0; balance integer; boosters integer;
  first_day integer; plan integer[]; state text := 'already';
begin
  if me is null then return json_build_object('status', 'login'); end if;
  if not exists (select 1 from public.profiles where id = me) then return json_build_object('status', 'noprofile'); end if;

  insert into public.daily_streaks (user_id) values (me) on conflict (user_id) do nothing;
  select * into s from public.daily_streaks where user_id = me for update;

  if s.last_day is distinct from today then
    s.streak := case when s.last_day = today - 1 then s.streak + 1 else 1 end;
    s.best := greatest(s.best, s.streak);
    gain := public.daily_reward_amount(s.streak);
    new_boosters := case when s.streak % 7 = 0 then 1 else 0 end;
    update public.daily_streaks set last_day = today, streak = s.streak, best = s.best where user_id = me;
    update public.profiles set tokens = tokens + gain, free_boosters = free_boosters + new_boosters where id = me;
    state := 'ok';
  end if;

  first_day := (s.streak - 1) / 7 * 7 + 1;
  select array_agg(public.daily_reward_amount(d) order by d) into plan from generate_series(first_day, first_day + 6) d;
  select p.tokens, p.free_boosters into balance, boosters from public.profiles p where p.id = me;
  return json_build_object('status', state, 'streak', s.streak, 'best', s.best,
    'day', (s.streak - 1) % 7 + 1, 'first_day', first_day, 'tokens', gain, 'new_boosters', new_boosters,
    'balance', balance, 'boosters', boosters, 'schedule', plan, 'next', public.daily_reward_amount(s.streak + 1));
end $$;

-- Ouvre un booster offert : on avance son prix puis on réutilise open_booster() (tout ou rien).
create or replace function public.open_free_booster()
returns setof public.cards language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set free_boosters = free_boosters - 1, tokens = tokens + 15
    where id = auth.uid() and free_boosters > 0;
  if not found then raise exception 'aucun booster offert'; end if;
  return query select * from public.open_booster();
end $$;

revoke all on function public.claim_daily_reward() from public, anon;
revoke all on function public.open_free_booster() from public, anon;
grant execute on function public.claim_daily_reward() to authenticated;
grant execute on function public.open_free_booster() to authenticated;
grant execute on function public.daily_reward_amount(integer) to anon, authenticated;
grant execute on function public.daily_reward_schedule() to anon, authenticated;
