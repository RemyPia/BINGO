-- 18 déc. 2026
-- 1. Onboarding : un nouveau joueur découvre les règles avant de composer sa liste.
-- 2. Double nationalité : le joueur choisit celle qui compte pour son candidat.
-- 3. La liste se compose à la suite ; le carton est tiré au hasard quand un admin la valide.

-- 1. Onboarding ---------------------------------------------------------------
alter table public.profiles add column if not exists onboarded_at timestamptz;

-- Les joueurs déjà en route (liste commencée, soumise ou validée) ne revoient pas l'onboarding
update public.profiles p set onboarded_at = now()
where p.onboarded_at is null
  and (
    exists (select 1 from public.selections s where s.user_id = p.id)
    or exists (select 1 from public.season_participants sp where sp.user_id = p.id and sp.list_status <> 'draft')
  );

-- 2. Nationalité choisie ----------------------------------------------------------
alter table public.selections add column if not exists nationality text
  check (nationality is null or nationality ~ '^[A-Z]{2}$');

comment on column public.selections.nationality is
  'Nationalité retenue par le joueur pour un candidat qui en a plusieurs (null : la seule qu''il a).';

-- 3. Carton tiré au hasard à la validation ----------------------------------------
-- Contrainte vérifiée en fin d'instruction : les cases s'échangent en une seule mise à jour
alter table public.selections drop constraint if exists selections_season_id_user_id_slot_key;
alter table public.selections add constraint selections_season_id_user_id_slot_key
  unique (season_id, user_id, slot) deferrable initially immediate;

create or replace function public.shuffle_list_slots() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.list_status = 'validated' and old.list_status not in ('validated', 'locked') then
    update public.selections s set slot = r.n
    from (
      select id, row_number() over (order by random())::int as n
      from public.selections
      where season_id = new.season_id and user_id = new.user_id
    ) r
    where s.id = r.id;
  end if;
  return new;
end $$;

drop trigger if exists participants_shuffle_slots on public.season_participants;
create trigger participants_shuffle_slots after update of list_status on public.season_participants
  for each row execute function public.shuffle_list_slots();
