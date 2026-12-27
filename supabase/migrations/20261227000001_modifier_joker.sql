-- Modifier un joker déjà posé, tant que son échéance n'est pas passée (demandé par Rémy le 27 déc. 2026).
-- Un joueur n'a toujours pas le droit de toucher la table lui-même : tout passe par cette fonction.
-- Bloqué si le candidat visé est mort (décès encore à confirmer compris) ou si la date du Bernadette est arrivée :
-- sinon on pourrait corriger son pari après coup. Les autres règles restent dans check_joker_target.
-- Ne touche à aucune donnée existante.
create or replace function public.change_joker(p_joker uuid, p_selection uuid, p_date date default null) returns void
language plpgsql security definer set search_path = public as $$
declare
  j public.jokers;
  s public.seasons;
  old_target public.selections;
  new_target public.selections;
  today date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into j from public.jokers where id = p_joker and user_id = auth.uid() for update;
  if not found then
    raise exception 'joker_not_found';
  end if;
  select * into s from public.seasons where id = j.season_id;
  if (case when j.type = 'jeando' then s.jeando_deadline else s.complicite_deadline end) < now() then
    raise exception 'joker_deadline_passed';
  end if;

  select * into old_target from public.selections where id = j.target_selection_id;
  select * into new_target from public.selections where id = p_selection;
  if new_target.id is null then
    raise exception 'joker_wrong_season';
  end if;
  if exists (select 1 from public.events e where e.personality_id = old_target.personality_id and e.status <> 'rejected')
     or (j.type = 'countdown' and j.predicted_date <= today) then
    raise exception 'joker_locked';
  end if;
  if exists (select 1 from public.events e where e.personality_id = new_target.personality_id and e.status <> 'rejected')
     or exists (select 1 from public.personalities p where p.id = new_target.personality_id and p.death_date is not null) then
    raise exception 'joker_target_dead';
  end if;
  if j.type = 'countdown' and (p_date is null or p_date < today
      or p_date < (s.starts_at at time zone 'Europe/Paris')::date or p_date > (s.ends_at at time zone 'Europe/Paris')::date) then
    raise exception 'joker_bad_date';
  end if;

  update public.jokers set
    target_selection_id = p_selection,
    predicted_date = case when type = 'countdown' then p_date end,
    created_at = case when target_selection_id <> p_selection then now() else created_at end
  where id = j.id;

  -- Complicité déjà annoncée puis déplacée (saison sans échéance) : la notif suit le nouveau joueur visé
  if j.type = 'complicite' and old_target.id <> new_target.id then
    delete from public.notifications n
    where n.user_id = old_target.user_id and n.type = 'joker'
      and n.payload ->> 'joker' = 'complicite' and n.payload ->> 'by' = j.user_id::text
      and n.payload ->> 'name' = (select display_name from public.personalities where id = old_target.personality_id);
    if found then
      perform public.notify(new_target.user_id, 'joker', 'jokers', jsonb_build_object(
        'joker', 'complicite',
        'by', j.user_id,
        'by_pseudo', (select pseudo from public.profiles where id = j.user_id),
        'name', (select display_name from public.personalities where id = new_target.personality_id)));
    end if;
  end if;
end $$;
revoke execute on function public.change_joker(uuid, uuid, date) from public, anon;
grant execute on function public.change_joker(uuid, uuid, date) to authenticated;
