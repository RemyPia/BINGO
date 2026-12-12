-- Écrans v2 (déc. 2026) : notifications automatiques et suppression de son compte.
-- À appliquer après les migrations précédentes. Sans effet sur les données existantes.

-- ---------------------------------------------------------------------------
-- Notifications : créées par la base, selon les réglages « Recevoir » de chaque joueur
-- ---------------------------------------------------------------------------
create function public.notify(p_user uuid, p_type text, p_setting text, p_payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  wanted boolean;
begin
  select case p_setting
    when 'deaths' then deaths
    when 'jokers' then jokers
    when 'points' then points
    when 'deadlines' then deadlines
    when 'ranking' then ranking
    else true end
  into wanted
  from public.notification_settings where user_id = p_user;
  if coalesce(wanted, p_setting <> 'ranking') then
    insert into public.notifications (user_id, type, payload) values (p_user, p_type, p_payload);
  end if;
end $$;
revoke execute on function public.notify(uuid, text, text, jsonb) from public, anon, authenticated;

-- Décès confirmé : tous les joueurs de la saison (vote Cheh ouvert)
create function public.notify_death() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  person text;
  p record;
begin
  if new.status <> 'confirmed' or (tg_op = 'UPDATE' and old.status = 'confirmed') then
    return new;
  end if;
  select display_name into person from public.personalities where id = new.personality_id;
  for p in select user_id from public.season_participants where season_id = new.season_id loop
    perform public.notify(p.user_id, 'death', 'deaths',
      jsonb_build_object('event_id', new.id, 'name', person, 'closes_at', new.cheh_closes_at));
  end loop;
  return new;
end $$;
create trigger events_notify after insert or update of status on public.events
  for each row execute function public.notify_death();

-- Complicité / Jeand'O joués sur un de mes candidats
create function public.notify_joker() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target record;
begin
  if new.type = 'countdown' then
    return new;
  end if;
  select s.user_id, pe.display_name into target
  from public.selections s join public.personalities pe on pe.id = s.personality_id
  where s.id = new.target_selection_id;
  perform public.notify(target.user_id, 'joker', 'jokers', jsonb_build_object(
    'joker', new.type,
    'by', new.user_id,
    'by_pseudo', (select pseudo from public.profiles where id = new.user_id),
    'name', target.display_name));
  return new;
end $$;
create trigger jokers_notify after insert on public.jokers
  for each row execute function public.notify_joker();

-- Liste validée ou refusée
create function public.notify_list() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.list_status is distinct from old.list_status and new.list_status in ('validated', 'refused') then
    perform public.notify(new.user_id, 'list', 'deadlines',
      jsonb_build_object('status', new.list_status, 'reason', new.rejection_reason));
  end if;
  return new;
end $$;
create trigger participants_notify after update of list_status on public.season_participants
  for each row execute function public.notify_list();

-- Après un calcul : points gagnés et changement de rang
create function public.notify_ranking() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  prev record;
begin
  select rs.rank, rs.total_points into prev
  from public.ranking_snapshots rs
  join public.score_runs sr on sr.id = rs.score_run_id
  where rs.season_id = new.season_id and rs.user_id = new.user_id and rs.score_run_id <> new.score_run_id
  order by sr.created_at desc
  limit 1;
  if prev is null then
    return new;
  end if;
  if new.total_points > prev.total_points then
    perform public.notify(new.user_id, 'points', 'points', jsonb_build_object('gain', new.total_points - prev.total_points));
  end if;
  if new.rank <> prev.rank then
    perform public.notify(new.user_id, 'ranking', 'ranking', jsonb_build_object('rank', new.rank, 'previous', prev.rank));
  end if;
  return new;
end $$;
create trigger ranking_notify after insert on public.ranking_snapshots
  for each row execute function public.notify_ranking();

-- ---------------------------------------------------------------------------
-- Mon compte : supprimer son propre compte
-- ---------------------------------------------------------------------------
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  perform public.purge_profiles(array[auth.uid()]);
end $$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
