-- À coller dans Supabase → SQL Editor → Run.
-- Récompense en jetons WikiCS : un joueur connecté qui propose une photo reçoit des jetons
-- quand l'admin la valide (onglet « En attente » de moderation.html).
--
-- Sécurité :
--   * l'auteur est enregistré par la base (auth.uid()), jamais envoyé par le navigateur ;
--   * la table des auteurs n'est lisible par personne depuis le site ;
--   * une photo ne rapporte qu'une fois, même si elle est repassée en attente puis validée de nouveau.
-- Photos proposées sans être connecté, ou avant ce script : pas de récompense.
-- Hypothèse (comme weekly_rewards.sql) : la table public.profiles a les colonnes id et tokens.

-- Montant de la récompense : change le 15 ci-dessous puis relance le script.
create or replace function public.photo_reward_amount()
returns integer language sql immutable as $$ select 15 $$;
grant execute on function public.photo_reward_amount() to anon, authenticated;

create table if not exists public.photo_submitters (
  photo_id uuid primary key references public.photos(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  tokens integer,
  rewarded_at timestamptz
);
alter table public.photo_submitters enable row level security;   -- aucune policy : accès direct interdit

create or replace function public.photo_remember_submitter()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    insert into public.photo_submitters (photo_id, user_id) values (new.id, auth.uid());
  end if;
  return null;
end $$;

drop trigger if exists photo_submitter on public.photos;
create trigger photo_submitter after insert on public.photos
  for each row execute function public.photo_remember_submitter();

create or replace function public.photo_reward_on_approval()
returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid; amount integer := public.photo_reward_amount();
begin
  update public.photo_submitters s set tokens = amount, rewarded_at = now()
    where s.photo_id = new.id and s.rewarded_at is null
      and exists (select 1 from public.profiles p where p.id = s.user_id)
    returning s.user_id into author;
  if author is not null then
    update public.profiles set tokens = tokens + amount where id = author;
  end if;
  return null;
end $$;

drop trigger if exists photo_reward on public.photos;
create trigger photo_reward after update of approved on public.photos
  for each row when (new.approved and not old.approved)
  execute function public.photo_reward_on_approval();

-- Un joueur connecté doit pouvoir proposer une photo (jusqu'ici, seuls les visiteurs anonymes le pouvaient)
drop policy if exists "proposition de photo connecte" on public.photos;
create policy "proposition de photo connecte" on public.photos
  for insert to authenticated with check (approved = false);

drop policy if exists "envoi de photo connecte" on storage.objects;
create policy "envoi de photo connecte" on storage.objects
  for insert to authenticated with check (bucket_id = 'photos');
