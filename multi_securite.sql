-- Multijoueur : seul le classement FINAL est envoyé à la base, via une fonction qui le vérifie,
-- puis il est supprimé automatiquement au bout de 7 jours. (Appliqué directement sur la base.)

create or replace function public.save_multi_game(p_code text, p_finished timestamptz, p_rounds integer, p_players jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare p jsonb; prev integer := null; s integer; r jsonb; n integer;
begin
  if p_code is null or char_length(p_code) not between 4 and 6 then raise exception 'code invalide'; end if;
  if p_rounds is null or p_rounds not between 1 and 20 then raise exception 'manches invalides'; end if;
  if p_finished is null or p_finished > now() + interval '1 minute' or p_finished < now() - interval '30 minutes' then raise exception 'date invalide'; end if;
  if jsonb_typeof(p_players) <> 'array' or jsonb_array_length(p_players) not between 1 and 12 then raise exception 'joueurs invalides'; end if;
  for p in select * from jsonb_array_elements(p_players) loop
    if jsonb_typeof(p->'pseudo') <> 'string' or char_length(p->>'pseudo') not between 1 and 40 then raise exception 'pseudo invalide'; end if;
    if jsonb_typeof(p->'rounds') <> 'array' or jsonb_array_length(p->'rounds') <> p_rounds then raise exception 'manches invalides'; end if;
    s := 0;
    for r in select * from jsonb_array_elements(p->'rounds') loop
      if jsonb_typeof(r) <> 'number' or (r#>>'{}')::numeric not between 0 and 5000 or (r#>>'{}')::numeric <> floor((r#>>'{}')::numeric) then raise exception 'score invalide'; end if;
      s := s + (r#>>'{}')::integer;
    end loop;
    if jsonb_typeof(p->'total') <> 'number' or (p->>'total')::numeric <> s then raise exception 'total incoherent'; end if;
    if prev is not null and s > prev then raise exception 'classement incoherent'; end if;
    prev := s;
  end loop;
  if (select count(*) from public.multi_games where created_at > now() - interval '1 hour') >= 40 then raise exception 'trop de parties enregistrees, reessaie plus tard'; end if;
  insert into public.multi_games (code, finished_at, rounds, players) values (p_code, p_finished, p_rounds, p_players)
    on conflict (code, finished_at) do nothing;
  delete from public.multi_games where created_at < now() - interval '7 days';
end $$;
revoke all on function public.save_multi_game(text, timestamptz, integer, jsonb) from public;
grant execute on function public.save_multi_game(text, timestamptz, integer, jsonb) to anon, authenticated;

drop policy if exists "ajout d'une partie" on public.multi_games;
revoke insert, update, delete on public.multi_games from anon, authenticated;

select cron.schedule('multi-purge', '17 3 * * *', $c$delete from public.multi_games where created_at < now() - interval '7 days'$c$);
