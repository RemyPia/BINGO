-- Démo avec un vrai classement.
-- seed_demo() crée 8 faux joueurs aux listes verrouillées, des décès déjà tombés dans leurs listes
-- (tranches d'âge variées, candidats partagés, Pas naturel, Cheh, Délit d'initié, Complicité, Jeando)
-- et passe la saison en cours. Le calcul des points est lancé ensuite par l'appli (moteur TypeScript).

-- Supprime des joueurs proprement : détache ce qu'ils ont validé ou créé, puis efface leurs données.
create function public.purge_profiles(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(array_length(p_ids, 1), 0) = 0 then
    return 0;
  end if;
  update public.season_participants set validated_by = null where validated_by = any(p_ids);
  update public.events set validated_by = null where validated_by = any(p_ids);
  update public.events set created_by = null where created_by = any(p_ids);
  update public.event_modifiers set set_by = null where set_by = any(p_ids);
  update public.score_runs set triggered_by = null where triggered_by = any(p_ids);
  update public.selection_bonus_awards set decided_by = null where decided_by = any(p_ids);
  update public.hall_of_fame set user_id = null where user_id = any(p_ids);
  update public.personalities set created_by = null where created_by = any(p_ids);
  delete from public.cheh_votes where user_id = any(p_ids);
  -- Listes, jokers et bonus partent avec la participation (cascade)
  delete from public.season_participants where user_id = any(p_ids);
  -- Profil, notifications et réglages partent avec le compte (cascade)
  delete from auth.users where id = any(p_ids);
  return array_length(p_ids, 1);
end $$;
revoke execute on function public.purge_profiles(uuid[]) from public, anon, authenticated;

create or replace function public.clear_demo() returns text
language plpgsql security definer set search_path = public as $$
declare
  demo_ids uuid[];
  n int;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  select coalesce(array_agg(id), '{}') into demo_ids from auth.users where raw_user_meta_data ->> 'demo' = 'true';

  delete from public.events where notes = 'DÉMO';
  delete from public.selections
    where personality_id in (select id from public.personalities where created_by = any(demo_ids));
  delete from public.personalities where created_by = any(demo_ids);
  n := public.purge_profiles(demo_ids);
  update public.seasons set status = 'registrations'
    where id = public.current_season_id() and status = 'running';
  return n || ' faux joueurs effacés.';
end $$;

create or replace function public.seed_demo() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  season uuid := public.current_season_id();
  -- "dead" : index dans la liste des décédés (1-2 : moins de 40 ans, 3-5 : 40-59, 6-8 : 60-79, 9-10 : 80-89)
  players jsonb := '[
    {"pseudo": "Madame Linceul",  "first": "Jeanne",  "last": "Morel",    "dead": [2, 4, 7]},
    {"pseudo": "Dracu-Lille",     "first": "Vlad",    "last": "Dubois",   "dead": [1, 3, 8]},
    {"pseudo": "Zombie Zoé",      "first": "Zoé",     "last": "Lambert",  "dead": [2]},
    {"pseudo": "Corbeau Noir",    "first": "Edgar",   "last": "Poe",      "dead": [1, 4, 6, 9]},
    {"pseudo": "Mamie Requiem",   "first": "Odette",  "last": "Garnier",  "dead": []},
    {"pseudo": "Croque-Mort",     "first": "Bernard", "last": "Leroy",    "dead": [3, 10]},
    {"pseudo": "Tonton Thanatos", "first": "Gérard",  "last": "Petit",    "dead": [5]},
    {"pseudo": "Le Fossoyeur",    "first": "Marcel",  "last": "Fournier", "dead": [6]}
  ]';
  brackets int[][] := array[[0, 39, 2], [40, 59, 3], [60, 79, 3], [80, 89, 2]];
  p jsonb;
  uid uuid;
  ids jsonb := '{}';
  pool uuid[];
  dead uuid[] := '{}';
  mine uuid[];
  picks uuid[];
  tata uuid;
  autres uuid := (select id from public.categories where name = 'Autres arts');
  ev uuid;
  k int;
  i int;
  sel uuid;
  n_events int := 0;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if not public.is_demo_mode() then
    raise exception 'demo_mode_off';
  end if;
  if season is null then
    raise exception 'no_season';
  end if;
  if (select count(*) from public.personalities where is_active and photo_path is not null) < 150 then
    raise exception 'not_enough_personalities';
  end if;

  perform public.clear_demo();
  update public.seasons set status = 'running' where id = season;

  -- Les futurs décédés : des gens connus, dans chaque tranche d'âge
  for k in 1 .. array_length(brackets, 1) loop
    dead := dead || coalesce(array(
      select id from (
        select pe.id from public.personalities pe
        where pe.is_active and pe.photo_path is not null and pe.created_by is null
          and extract(year from age(current_date - 20, pe.birth_date)) between brackets[k][1] and brackets[k][2]
          and not (pe.id = any(dead))
          and not exists (select 1 from public.events e where e.personality_id = pe.id and e.status in ('to_verify', 'confirmed'))
        order by pe.notoriety desc limit 40
      ) t order by random() limit brackets[k][3]
    ), '{}');
  end loop;
  if coalesce(array_length(dead, 1), 0) < 10 then
    dead := dead || array(
      select pe.id from public.personalities pe
      where pe.is_active and pe.photo_path is not null and pe.created_by is null and not (pe.id = any(dead))
      order by pe.notoriety desc, random() limit 10 - coalesce(array_length(dead, 1), 0)
    );
  end if;

  -- Le reste des listes : les plus connus, avec photo, encore en vie
  select array_agg(id) into pool from (
    select pe.id from public.personalities pe
    where pe.is_active and pe.photo_path is not null and pe.created_by is null and not (pe.id = any(dead))
      and not exists (select 1 from public.events e where e.personality_id = pe.id and e.status in ('to_verify', 'confirmed'))
    order by pe.notoriety desc, pe.display_name limit 160
  ) t;

  for p in select * from jsonb_array_elements(players) loop
    uid := gen_random_uuid();
    ids := ids || jsonb_build_object(p ->> 'pseudo', uid);
    insert into auth.users (id, instance_id, aud, role, raw_user_meta_data, raw_app_meta_data, is_anonymous, created_at, updated_at)
    values (
      uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      jsonb_build_object('pseudo', p ->> 'pseudo', 'first_name', p ->> 'first', 'last_name', p ->> 'last', 'demo_role', 'user', 'demo', 'true'),
      '{"provider": "anonymous", "providers": ["anonymous"]}'::jsonb, true, now(), now()
    );

    mine := array(select dead[x::int] from jsonb_array_elements_text(p -> 'dead') x where dead[x::int] is not null);

    -- Zombie Zoé : une fiche créée par elle (personne privée), en délit d'initié
    tata := null;
    if p ->> 'pseudo' = 'Zombie Zoé' then
      insert into public.personalities (first_name, last_name, display_name, name_normalized, birth_date, sex, category_id, is_private, created_by, description)
      values ('Josiane', 'Lambert', 'Josiane Lambert', 'josiane lambert', '1938-04-17', 'F', autres, true, uid,
              'Grand-tante de Zoé, doyenne du club de belote.')
      returning id into tata;
      insert into public.personality_nationalities (personality_id, country_code) values (tata, 'FR');
      mine := mine || tata;
    end if;

    picks := mine || array(
      select x from unnest(pool) x order by random() limit 20 - coalesce(array_length(mine, 1), 0)
    );
    picks := array(select x from unnest(picks) x order by random());

    for i in 1 .. array_length(picks, 1) loop
      insert into public.selections (season_id, user_id, personality_id, slot, category_id, is_insider)
      select season, uid, picks[i], i, category_id, coalesce(picks[i] = tata, false) from public.personalities where id = picks[i];
    end loop;

    update public.season_participants
    set list_status = 'locked',
        submitted_at = now() - interval '45 days' - random() * interval '5 days',
        validated_at = now() - interval '44 days',
        validated_by = null
    where season_id = season and user_id = uid;
  end loop;

  -- Les décès, du plus ancien (d1, il y a 40 jours) au plus récent (d10, il y a 4 jours)
  for k in 1 .. array_length(dead, 1) loop
    insert into public.events (personality_id, season_id, death_date, status, validated_at, cheh_closes_at, notes)
    values (
      dead[k], season, current_date - (11 - k) * 4, 'confirmed', now() - (11 - k) * interval '4 days',
      case when k = 10 then now() + interval '20 hours' else now() - (11 - k) * interval '4 days' + interval '24 hours' end,
      'DÉMO'
    )
    returning id into ev;
    n_events := n_events + 1;
    if k = 7 then
      insert into public.event_modifiers (event_id, modifier_code) values (ev, 'pas_naturel');
    end if;
    -- Cheh : 6 faux joueurs sur 8 détestaient le n° 8, 2 seulement pour les autres
    insert into public.cheh_votes (event_id, user_id, vote)
    select ev, u.id, u.rn <= case when k = 8 then 6 else 2 end
    from (
      select id, row_number() over (order by raw_user_meta_data ->> 'pseudo') rn
      from auth.users where raw_user_meta_data ->> 'demo' = 'true'
    ) u
    where k <> 10 or u.rn <= 5; -- vote encore ouvert sur le dernier décès
  end loop;

  -- Josiane Lambert, il y a 15 jours
  select id into tata from public.personalities where created_by = (ids ->> 'Zombie Zoé')::uuid;
  insert into public.events (personality_id, season_id, death_date, status, validated_at, cheh_closes_at, notes)
  values (tata, season, current_date - 15, 'confirmed', now() - interval '14 days', now() - interval '13 days', 'DÉMO');
  n_events := n_events + 1;

  -- Mamie Requiem : Complicité sur le n° 8 de Dracu-Lille
  select id into sel from public.selections
    where season_id = season and user_id = (ids ->> 'Dracu-Lille')::uuid and personality_id = dead[8];
  if sel is not null then
    insert into public.jokers (season_id, user_id, type, target_selection_id)
    values (season, (ids ->> 'Mamie Requiem')::uuid, 'complicite', sel);
  end if;
  -- Croque-Mort : Jeando sur le n° 9 de Corbeau Noir (Corbeau ne marque rien sur ce décès)
  select id into sel from public.selections
    where season_id = season and user_id = (ids ->> 'Corbeau Noir')::uuid and personality_id = dead[9];
  if sel is not null then
    insert into public.jokers (season_id, user_id, type, target_selection_id)
    values (season, (ids ->> 'Croque-Mort')::uuid, 'jeando', sel);
  end if;

  return '8 faux joueurs créés, ' || n_events || ' faux décès. Saison en cours.';
end $$;

-- Nettoyage ponctuel (déc. 2026) : les comptes « La Faucheuse » créés pendant les tests.
-- Sans effet sur une base neuve.
select public.clear_demo();
select public.purge_profiles(array(select id from public.profiles where pseudo ilike 'la faucheuse%'));
