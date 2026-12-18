-- SÉCURITÉ — partie 3 (déjà appliquée sur Supabase) : détection des précisions impossibles + bannissement total.
-- 1. Détection : une manche cliquée à moins de 30 cm de la cible est notée dans precision_log (une ligne par partie, jamais comptée deux fois).
--    mod_suspects() liste les comptes non bannis avec au moins 3 telles manches dans une même partie, ou 6 sur 7 jours.
--    Les fonctions game_finish, claim_game_tokens et hardcore_finish_v2 appellent note_precision(...) (voir les définitions en base).
-- 2. Bannissement total : pre_request_check() est appelée par l'API avant CHAQUE requête et refuse tout compte présent dans banned_users,
--    même avec une session encore valide. mod_ban coupe aussi les sessions (auth.sessions) et pose auth.users.banned_until = infinity
--    (plus de connexion possible). Activation :
--      alter role authenticator set pgrst.db_pre_request = 'public.pre_request_check';  notify pgrst, 'reload config';
--    Pour la désactiver en urgence :  alter role authenticator reset pgrst.db_pre_request;  notify pgrst, 'reload config';
create or replace function public.pre_request_check() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  begin uid := auth.uid(); exception when others then return; end;
  if uid is not null and exists (select 1 from public.banned_users b where b.user_id = uid) then
    raise exception 'compte suspendu' using errcode = '42501';
  end if;
end $$;
revoke all on function public.pre_request_check() from public;
grant execute on function public.pre_request_check() to anon, authenticated, authenticator;
