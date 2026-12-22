-- Notifs de décès (demandé le 22 déc. 2026) : par défaut, seulement les morts de sa propre liste.
-- « Toutes les morts » est un réglage à part, décoché pour tout le monde.
-- Le vote Cheh a son propre réglage, coché : tous les joueurs votent, qu'ils aient le mort ou non.
-- Ajout seulement : deux colonnes et le corps d'une fonction. Aucun réglage existant n'est modifié.
--   deaths     : mort d'un candidat de ma liste (activé par défaut)
--   all_deaths : toutes les morts, dans ma liste ou non (désactivé par défaut)
--   cheh       : un vote Cheh s'ouvre (activé par défaut) ; la notif du décès parle du vote seulement si c'est coché
alter table public.notification_settings add column all_deaths boolean not null default false, add column cheh boolean not null default true;

create or replace function public.notify_death() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  person text;
  p record;
begin
  if new.status <> 'confirmed' or (tg_op = 'UPDATE' and old.status = 'confirmed') then
    return new;
  end if;
  select display_name into person from public.personalities where id = new.personality_id;
  -- Un seul ajout pour tous les joueurs concernés, donc un seul appel d'envoi vers les téléphones
  insert into public.notifications (user_id, type, payload)
  select sp.user_id, 'death', jsonb_build_object('event_id', new.id, 'name', person, 'closes_at', case when coalesce(ns.cheh, true) then new.cheh_closes_at end)
  from public.season_participants sp
  left join public.notification_settings ns on ns.user_id = sp.user_id
  where sp.season_id = new.season_id
    and (
      coalesce(ns.all_deaths, false)
      or (coalesce(ns.cheh, true) and new.cheh_closes_at > now())
      or (coalesce(ns.deaths, true) and exists (
        select 1 from public.selections s
        where s.season_id = new.season_id and s.user_id = sp.user_id and s.personality_id = new.personality_id
      ))
    );
  -- Les Jeand'O posés sur ce candidat sont révélés à leurs victimes
  for p in
    select s.user_id as victim, j.user_id as by_id, pr.pseudo
    from public.jokers j
    join public.selections s on s.id = j.target_selection_id
    join public.profiles pr on pr.id = j.user_id
    where j.season_id = new.season_id and j.type = 'jeando' and s.personality_id = new.personality_id
  loop
    perform public.notify(p.victim, 'joker', 'jokers',
      jsonb_build_object('joker', 'jeando', 'by', p.by_id, 'by_pseudo', p.pseudo, 'name', person));
  end loop;
  return new;
end $$;
