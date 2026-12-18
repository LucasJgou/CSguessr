-- ============================================================================================
-- SÉCURITÉ DES SCORES — partie 2 : FERMETURE DES ANCIENNES PORTES. NE PAS LANCER avant que le nouveau site soit en ligne !
-- (jeu.html, scoreboard.js, claim.js, quests.js, secure.js, hardcore.html, hardcore-core.js fusionnés ET visibles sur le site
--  de Lucas, cache vidé). Sinon plus personne ne pourrait enregistrer de score ni de défi.
-- Ce que ça ferme :
--   • submit_score(mode, score) : n'importe quel connecté pouvait y mettre 25000 ;
--   • hardcore_finish(run, points) : points inventés = titres gratuits ;
--   • claim_tokens(score) : jusqu'à 600 jetons par jour sans rien jouer. Reste utilisable UNIQUEMENT pour le multijoueur (non
--     vérifiable, les scores s'échangent entre navigateurs) avec un plafond bas : 3 jetons par partie, 15 par jour ;
--   • record_game : ne sert plus qu'au multijoueur (solo et compétitif sont enregistrés par la base).
-- ============================================================================================
revoke execute on function public.submit_score(text, integer) from public, anon, authenticated;
revoke execute on function public.hardcore_finish(uuid, integer[]) from public, anon, authenticated;

alter table public.profiles add column if not exists multi_day date, add column if not exists multi_earned integer not null default 0;

create or replace function public.claim_tokens(p_score integer) returns integer
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); p public.profiles%rowtype; g integer;
begin
  if uid is null then raise exception 'non connecté'; end if;
  select * into p from public.profiles where id = uid for update;
  if p.day <> current_date then p.earned_today := 0; end if;
  if p.multi_day is distinct from current_date then p.multi_earned := 0; end if;
  g := least(greatest(coalesce(p_score, 0), 0), 25000) / 1000;
  g := least(g, 3);                                              -- multijoueur : 3 jetons au plus par partie
  g := greatest(least(g, 15 - p.multi_earned, 600 - p.earned_today), 0);   -- et 15 par jour
  update public.profiles set tokens = tokens + g, earned_today = p.earned_today + g, day = current_date,
         multi_earned = p.multi_earned + g, multi_day = current_date where id = uid;
  return g;
end $$;

create or replace function public.record_game(p_mode text, p_score integer) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if p_mode is distinct from 'multi' then raise exception 'mode invalide'; end if;
  perform 1 from public.profiles where id = me for no key update;
  if not found then raise exception 'connexion requise'; end if;
  if exists (select 1 from public.games where user_id = me and finished_at > clock_timestamp() - interval '20 seconds') then raise exception 'partie trop rapprochee'; end if;
  insert into public.games (user_id, mode, score, finished_at) values (me, 'multi', least(greatest(coalesce(p_score, 0), 0), 25000), clock_timestamp());
end $$;
