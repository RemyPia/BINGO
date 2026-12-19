-- Calendrier 2027 (demandé par Rémy le 19 déc.)
--   Clôture des listes : 31 décembre 2026 à 23h59 (heure de Paris)
--   Révélation des listes : 1er janvier 2027 à 18h
--   Premiers jokers (Bernadette, Crève, salaud.e !, Complicité) : jusqu'au 10 janvier à 23h59
--   Jeand'O : jusqu'au 20 janvier à 23h59
-- Une fois la clôture passée, une liste en brouillon ne se modifie plus et ne se soumet plus.
-- Une liste refusée reste corrigeable jusqu'à la révélation. Pas de blocage en mode démo.

-- ---------------------------------------------------------------------------
-- Dates de la saison 2027
-- ---------------------------------------------------------------------------
update public.seasons
set submission_deadline = timestamptz '2026-12-31 23:59:59 Europe/Paris',
    complicite_deadline = timestamptz '2027-01-10 23:59:59 Europe/Paris',
    jeando_deadline = timestamptz '2027-01-20 23:59:59 Europe/Paris',
    -- Démo en place : ses listes sont déjà révélées, on n'y touche pas (remis à l'effacement de la démo)
    reveal_at = case when exists (select 1 from public.events e where e.season_id = seasons.id and e.notes = 'DÉMO')
                     then reveal_at else timestamptz '2027-01-01 18:00:00 Europe/Paris' end
where year = 2027;

-- Saison créée sans ces dates (pas de saison précédente, ou dates de démo écartées) : mêmes dates par défaut
create or replace function public.default_season_dates(p_year int)
returns table (submission timestamptz, reveal timestamptz)
language sql immutable set search_path = public as $$
  select make_timestamptz(p_year - 1, 12, 31, 23, 59, 59, 'Europe/Paris'),
         make_timestamptz(p_year, 1, 1, 18, 0, 0, 'Europe/Paris');
$$;

create or replace function public.fill_default_season_dates() returns trigger
language plpgsql set search_path = public as $$
declare
  d record;
begin
  select * into d from public.default_season_dates(new.year);
  if new.submission_deadline is null and d.submission > now() then
    new.submission_deadline := d.submission;
  end if;
  if new.reveal_at is null and d.reveal > now() and new.submission_deadline <= d.reveal then
    new.reveal_at := d.reveal;
  end if;
  return new;
end $$;
drop trigger if exists seasons_default_dates on public.seasons;
create trigger seasons_default_dates before insert on public.seasons
  for each row execute function public.fill_default_season_dates();

-- ---------------------------------------------------------------------------
-- Clôture des listes
-- ---------------------------------------------------------------------------
create or replace function public.list_editable(p_season_id uuid, p_status public.list_status) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_demo_mode() or coalesce((
    select case p_status
      when 'draft' then s.submission_deadline is null or s.submission_deadline > now()
      when 'refused' then s.reveal_at is null or s.reveal_at > now()
      else false end
    from public.seasons s where s.id = p_season_id
  ), false);
$$;
grant execute on function public.list_editable(uuid, public.list_status) to authenticated;

drop policy if exists participants_submit on public.season_participants;
create policy participants_submit on public.season_participants for update to authenticated
  using (user_id = auth.uid() and list_status in ('draft', 'refused') and public.list_editable(season_id, list_status))
  with check (user_id = auth.uid() and list_status in ('draft', 'submitted'));

drop policy if exists selections_edit_own on public.selections;
create policy selections_edit_own on public.selections for all to authenticated
  using (
    user_id = auth.uid() and exists (
      select 1 from public.season_participants sp
      where sp.season_id = selections.season_id and sp.user_id = auth.uid()
        and sp.list_status in ('draft', 'refused') and public.list_editable(sp.season_id, sp.list_status)
    )
  )
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.season_participants sp
      where sp.season_id = selections.season_id and sp.user_id = auth.uid()
        and sp.list_status in ('draft', 'refused') and public.list_editable(sp.season_id, sp.list_status)
    )
  );

-- ---------------------------------------------------------------------------
-- Échéance des jokers
-- ---------------------------------------------------------------------------
create or replace function public.check_joker_target() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target public.selections;
  s public.seasons;
  rules public.rule_sets;
  deadline timestamptz;
begin
  select * into target from public.selections where id = new.target_selection_id;
  select * into s from public.seasons where id = new.season_id;
  select * into rules from public.rule_sets where id = s.rule_set_id;
  if target.season_id is distinct from new.season_id then
    raise exception 'joker_wrong_season';
  end if;
  if new.type in ('countdown', 'creve') and target.user_id <> new.user_id then
    raise exception 'countdown_own_list_only';
  end if;
  if new.type in ('complicite', 'jeando') and target.user_id = new.user_id then
    raise exception 'joker_not_on_own_list';
  end if;

  if tg_op = 'INSERT' then
    if exists (select 1 from public.events e where e.personality_id = target.personality_id and e.status = 'confirmed') then
      raise exception 'joker_target_dead';
    end if;
    -- Échéances (pas en mode démo, où l'on essaie tout)
    if not public.is_demo_mode() then
      deadline := case new.type
        when 'jeando' then s.jeando_deadline
        -- Bernadette, Crève, salaud.e ! et Complicité : premiers jokers, jusqu'au 10 janvier
        else s.complicite_deadline end;
      if deadline < now() then
        raise exception 'joker_deadline_passed';
      end if;
      -- Jeand'O après la clôture des Complicités : il ne peut pas viser un candidat qui en porte une
      if new.type = 'jeando' and s.complicite_deadline > now() then
        raise exception 'jeando_not_open';
      end if;
    end if;
  end if;

  -- Deux demandes au même moment passent l'une après l'autre
  perform 1 from public.season_participants
    where season_id = new.season_id and user_id in (new.user_id, target.user_id)
    order by user_id for update;

  if new.type = 'complicite' then
    if exists (
      select 1 from public.jokers j join public.selections x on x.id = j.target_selection_id
      where j.season_id = new.season_id and j.user_id = new.user_id and j.type = 'complicite'
        and j.id <> new.id and x.personality_id = target.personality_id
    ) then
      raise exception 'complicite_same_candidate';
    end if;
    if (select count(*) from public.jokers j
        where j.season_id = new.season_id and j.user_id = new.user_id and j.type = 'complicite' and j.id <> new.id)
       >= coalesce(rules.complicite_per_player, 2) then
      raise exception 'complicite_limit';
    end if;
  end if;

  if new.type = 'jeando' then
    if exists (
      select 1 from public.jokers j
      where j.target_selection_id = new.target_selection_id and j.type in ('countdown', 'complicite')
    ) then
      raise exception 'jeando_target_already_jokered';
    end if;
    if (select count(*) from public.jokers j join public.selections x on x.id = j.target_selection_id
        where j.season_id = new.season_id and j.type = 'jeando' and x.user_id = target.user_id and j.id <> new.id)
       >= coalesce(rules.jeando_max_per_list, 3) then
      raise exception 'jeando_list_full';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.check_joker_target() from public, anon, authenticated;
