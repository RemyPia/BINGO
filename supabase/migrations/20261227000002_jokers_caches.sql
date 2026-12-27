-- Jokers des autres cachés jusqu'à l'échéance des premiers jokers (10 janvier), admins compris (décidé par Rémy le 27 déc. 2026).
-- Un joueur peut modifier ses jokers jusque-là : il ne doit pas voir ceux des autres avant de fixer les siens.
-- Exception : un joker dont le candidat est mort (décès confirmé) est joué, il ne bouge plus et il compte dans les points.
-- Ne touche à aucun joker posé.

create or replace function public.jokers_revealed(p_season uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select complicite_deadline is null or complicite_deadline < now() from public.seasons where id = p_season), false);
$$;
revoke execute on function public.jokers_revealed(uuid) from public, anon;
grant execute on function public.jokers_revealed(uuid) to authenticated;

drop policy jokers_read on public.jokers;
create policy jokers_read on public.jokers for select to authenticated
  using (
    user_id = auth.uid()
    or ((public.is_admin() or public.is_revealed(season_id))
        and ((type <> 'jeando' and public.jokers_revealed(season_id)) or public.joker_target_is_dead(target_selection_id)))
  );

-- La notif « X a joué Complicité sur Y » dévoilerait le joker : elle attend l'échéance
create or replace function public.notify_joker() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target record;
begin
  if new.type <> 'complicite' or not public.jokers_revealed(new.season_id) then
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

-- Une seule fois par saison, après l'échéance : prévenir les joueurs visés par une Complicité
alter table public.seasons add column complicites_announced_at timestamptz;

create or replace function public.announce_complicites() returns void
language plpgsql security definer set search_path = public as $$
declare
  s record;
  c record;
begin
  for s in
    update public.seasons set complicites_announced_at = now()
    where complicites_announced_at is null and complicite_deadline < now() and status <> 'archived'
    returning id
  loop
    for c in
      select x.user_id as holder, j.user_id as by_id, pr.pseudo, pe.display_name
      from public.jokers j
      join public.selections x on x.id = j.target_selection_id
      join public.personalities pe on pe.id = x.personality_id
      join public.profiles pr on pr.id = j.user_id
      where j.season_id = s.id and j.type = 'complicite'
      order by j.created_at
    loop
      perform public.notify(c.holder, 'joker', 'jokers',
        jsonb_build_object('joker', 'complicite', 'by', c.by_id, 'by_pseudo', c.pseudo, 'name', c.display_name));
    end loop;
  end loop;
end $$;
revoke execute on function public.announce_complicites() from public, anon, authenticated;

-- Chaque matin à 9h03 en hiver, pour ne pas sonner à minuit. (Les tests locaux n'ont pas pg_cron.)
do $$ begin
  perform cron.schedule('annonce-complicites', '3 8 * * *', 'select public.announce_complicites()');
exception when others then
  raise notice 'pg_cron indisponible : %', sqlerrm;
end $$;
