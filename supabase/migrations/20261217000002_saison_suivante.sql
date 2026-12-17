-- Préparer la saison suivante pendant que la saison en cours se joue encore.
-- Deux saisons au plus sont ouvertes (non archivées) : la plus ancienne est « en cours », l'autre « à venir ».

-- ---------------------------------------------------------------------------
-- Quelle saison ?
-- ---------------------------------------------------------------------------
-- Saison en cours : la plus ancienne non archivée (avant : la plus récente, donc créer 2028 masquait 2027).
create or replace function public.current_season_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.seasons
  where status <> 'archived'
  order by year
  limit 1;
$$;

-- Saison ouverte aux inscriptions qui correspond à ce code (la plus récente si deux ont le même).
create or replace function public.season_for_code(p_code text) returns uuid
language sql stable security definer set search_path = public, extensions as $$
  select s.id from public.seasons s
  where s.status <> 'archived'
    and s.registrations_open
    and s.access_code_hash is not null
    and s.access_code_hash = extensions.crypt(upper(trim(p_code)), s.access_code_hash)
  order by s.year desc
  limit 1;
$$;
revoke execute on function public.season_for_code(text) from public, anon, authenticated;

create or replace function public.check_access_code(p_code text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select public.season_for_code(p_code) is not null;
$$;

-- ---------------------------------------------------------------------------
-- Inscription d'un nouveau joueur : à la saison de son code, et à la suivante si elle est déjà ouverte
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  is_first boolean := not exists (select 1 from public.profiles);
  demo boolean := public.is_demo_mode();
  season uuid := public.season_for_code(meta ->> 'access_code');
  base_pseudo text := left(coalesce(nullif(trim(meta ->> 'pseudo'), ''), 'Joueur ' || left(new.id::text, 6)), 28);
  final_pseudo text := base_pseudo;
  n int := 1;
  new_role public.user_role;
  birth date;
begin
  if not demo and not is_first and season is null then
    raise exception 'invalid_access_code';
  end if;
  season := coalesce(season, public.current_season_id());

  -- Date au format AAAA-MM-JJ ; une valeur illisible ou hors bornes est ignorée plutôt que de bloquer l'inscription.
  if (meta ->> 'birth_date') ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      birth := (meta ->> 'birth_date')::date;
      if birth < date '1900-01-01' or birth > current_date then
        birth := null;
      end if;
    exception when others then
      birth := null;
    end;
  end if;

  if demo then
    new_role := case when meta ->> 'demo_role' = 'admin' then 'admin' else 'user' end;
    -- Pseudo déjà pris : « Rémy » devient « Rémy 2 », « Rémy 3 »…
    while exists (select 1 from public.profiles where lower(pseudo) = lower(final_pseudo)) loop
      n := n + 1;
      final_pseudo := base_pseudo || ' ' || n;
    end loop;
  else
    new_role := case when is_first then 'admin' else 'user' end;
  end if;

  insert into public.profiles (id, pseudo, first_name, last_name, birth_date, role)
  values (
    new.id,
    final_pseudo,
    nullif(trim(meta ->> 'first_name'), ''),
    nullif(trim(meta ->> 'last_name'), ''),
    birth,
    new_role
  );
  insert into public.notification_settings (user_id) values (new.id);

  insert into public.season_participants (season_id, user_id)
  select s.id, new.id from public.seasons s
  where s.status <> 'archived' and s.year >= (select year from public.seasons where id = season)
  on conflict do nothing;
  return new;
end $$;

-- Filet de sécurité : un joueur sans participation (compte créé entre deux saisons) peut rejoindre une saison ouverte.
drop policy if exists participants_join on public.season_participants;
create policy participants_join on public.season_participants for insert to authenticated
  with check (
    user_id = auth.uid() and list_status = 'draft' and validated_by is null
    and exists (select 1 from public.seasons s where s.id = season_id and s.status <> 'archived')
  );

-- ---------------------------------------------------------------------------
-- Barème : copie vers n'importe quelle saison
-- ---------------------------------------------------------------------------
create or replace function public.copy_rule_set_to(p_rule_set_id uuid, p_season_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  src public.rule_sets;
  rs uuid;
begin
  select * into src from public.rule_sets where id = p_rule_set_id;
  insert into public.rule_sets (season_id, version, base_points, combine_mode, selection_cap, countdown_points,
    countdown_adds_to_death, cheh_threshold, cheh_base, cheh_bonus_includes_holder,
    creve_bonus, creve_malus, complicite_per_player, jeando_max_per_list, notes)
  values (p_season_id,
    (select coalesce(max(version), 0) + 1 from public.rule_sets where season_id = p_season_id),
    src.base_points, src.combine_mode, src.selection_cap, src.countdown_points,
    src.countdown_adds_to_death, src.cheh_threshold, src.cheh_base, src.cheh_bonus_includes_holder,
    src.creve_bonus, src.creve_malus, src.complicite_per_player, src.jeando_max_per_list, src.notes)
  returning id into rs;

  insert into public.age_brackets (rule_set_id, code, label, min_age, max_age, multiplier, stack_group, sort_order)
    select rs, code, label, min_age, max_age, multiplier, stack_group, sort_order from public.age_brackets where rule_set_id = p_rule_set_id;
  insert into public.modifiers (rule_set_id, code, label, description, multiplier, bonus_points_all, source, stack_group, stack_policy, params, sort_order)
    select rs, code, label, description, multiplier, bonus_points_all, source, stack_group, stack_policy, params, sort_order from public.modifiers where rule_set_id = p_rule_set_id;
  insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order)
    select rs, code, label, description, points, evaluation, params, sort_order from public.selection_criteria where rule_set_id = p_rule_set_id;
  insert into public.special_events (rule_set_id, code, label, description, emoji, points, sort_order)
    select rs, code, label, description, emoji, points, sort_order from public.special_events where rule_set_id = p_rule_set_id;
  return rs;
end $$;
revoke execute on function public.copy_rule_set_to(uuid, uuid) from public, anon, authenticated;

-- Nouvelle version d'un barème dans sa propre saison (inchangé pour l'appli).
create or replace function public.copy_rule_set(p_rule_set_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return public.copy_rule_set_to(p_rule_set_id, (select season_id from public.rule_sets where id = p_rule_set_id));
end $$;

-- ---------------------------------------------------------------------------
-- Création d'une saison : reprend le barème, le calendrier et les joueurs de la précédente
-- ---------------------------------------------------------------------------
create or replace function public.create_season(p_year int) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  prev public.seasons;
  season uuid;
  rs uuid;
  shift interval;
  starts timestamptz := make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/Paris');
  submission timestamptz;
  reveal timestamptz;
  complicite timestamptz := make_timestamptz(p_year, 1, 10, 23, 59, 59, 'Europe/Paris');
  jeando timestamptz := make_timestamptz(p_year, 1, 20, 23, 59, 59, 'Europe/Paris');
  earliest timestamptz;
begin
  if exists (select 1 from public.profiles) and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  -- Deux clics en même temps passent l'un après l'autre
  lock table public.seasons in share row exclusive mode;
  if (select count(*) from public.seasons where status <> 'archived') >= 2 then
    raise exception 'next_season_exists';
  end if;
  if exists (select 1 from public.seasons where status <> 'archived' and starts_at > now()) then
    raise exception 'season_not_started';
  end if;
  if exists (select 1 from public.seasons where year >= p_year) then
    raise exception 'season_year_taken';
  end if;

  select * into prev from public.seasons order by year desc limit 1;
  if prev.id is not null then
    -- Mêmes jours que l'an passé, à l'heure de Paris. Une date avancée pour la démo n'est pas reprise.
    shift := make_interval(years => p_year - prev.year);
    earliest := make_timestamptz(prev.year - 1, 12, 1, 0, 0, 0, 'Europe/Paris');
    if prev.starts_at >= make_timestamptz(prev.year, 1, 1, 0, 0, 0, 'Europe/Paris') then
      starts := ((prev.starts_at at time zone 'Europe/Paris') + shift) at time zone 'Europe/Paris';
    end if;
    if prev.submission_deadline >= earliest then
      submission := ((prev.submission_deadline at time zone 'Europe/Paris') + shift) at time zone 'Europe/Paris';
    end if;
    if prev.complicite_deadline >= earliest then
      complicite := ((prev.complicite_deadline at time zone 'Europe/Paris') + shift) at time zone 'Europe/Paris';
    end if;
    if prev.jeando_deadline >= earliest then
      jeando := ((prev.jeando_deadline at time zone 'Europe/Paris') + shift) at time zone 'Europe/Paris';
    end if;
    -- Les listes ne se révèlent jamais avant leur clôture : sinon, date à fixer par un admin
    if prev.reveal_at >= earliest then
      reveal := ((prev.reveal_at at time zone 'Europe/Paris') + shift) at time zone 'Europe/Paris';
      if reveal <= now() or submission is null or reveal::date < submission::date then
        reveal := null;
      end if;
    end if;
  end if;

  insert into public.seasons (year, starts_at, ends_at, submission_deadline, reveal_at, complicite_deadline, jeando_deadline)
  values (p_year, starts, make_timestamptz(p_year, 12, 31, 23, 59, 59, 'Europe/Paris'), submission, reveal, complicite, jeando)
  returning id into season;

  if prev.rule_set_id is not null then
    rs := public.copy_rule_set_to(prev.rule_set_id, season);
  else
    insert into public.rule_sets (season_id, version, selection_cap) values (season, 1, 39) returning id into rs;
    perform public.fill_default_rule_set(rs);
  end if;
  update public.seasons set rule_set_id = rs where id = season;

  -- Tous les joueurs (sauf les faux joueurs de démo) ont une liste à composer
  insert into public.season_participants (season_id, user_id)
  select season, p.id
  from public.profiles p join auth.users u on u.id = p.id
  where p.deleted_at is null and coalesce(u.raw_user_meta_data ->> 'demo', '') <> 'true'
  on conflict do nothing;

  if prev.id is not null then
    -- Les nouveaux s'inscrivent désormais à la saison à venir, avec son code
    update public.seasons set registrations_open = false where id = prev.id and registrations_open;
    -- Décès de janvier saisis avant la création de la saison : ils lui appartiennent
    update public.events set season_id = season
    where season_id = prev.id and death_date > (prev.ends_at at time zone 'Europe/Paris')::date;
  end if;
  return season;
end $$;
