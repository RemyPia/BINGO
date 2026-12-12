-- Base de personnalités et données de démo.
-- 1. Les admins peuvent créer des fiches (import Wikidata depuis l'écran admin).
-- 2. notoriety : nombre de pages Wikipédia, pour trier et tirer des candidats crédibles.
-- 3. seed_demo() / clear_demo() : 8 faux joueurs, leurs listes et quelques faux décès.

create policy personalities_admin_insert on public.personalities for insert to authenticated
  with check (public.is_admin());

alter table public.personalities add column notoriety int not null default 0;
create index personalities_notoriety on public.personalities (notoriety desc);

create function public.clear_demo() returns text
language plpgsql security definer set search_path = public as $$
declare
  demo_ids uuid[];
  n int;
begin
  if auth.uid() is not null and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  select coalesce(array_agg(id), '{}') into demo_ids from auth.users where raw_user_meta_data ->> 'demo' = 'true';
  n := coalesce(array_length(demo_ids, 1), 0);

  delete from public.events where notes = 'DÉMO';
  delete from public.cheh_votes where user_id = any(demo_ids);
  delete from public.jokers where user_id = any(demo_ids);
  delete from public.selection_bonus_awards where user_id = any(demo_ids);
  delete from public.selections where user_id = any(demo_ids)
     or personality_id in (select id from public.personalities where created_by = any(demo_ids));
  delete from public.personalities where created_by = any(demo_ids);
  delete from public.season_participants where user_id = any(demo_ids);
  delete from public.notifications where user_id = any(demo_ids);
  delete from public.notification_settings where user_id = any(demo_ids);
  delete from public.profiles where id = any(demo_ids);
  delete from auth.users where id = any(demo_ids);
  return n || ' faux joueurs effacés.';
end $$;

create function public.seed_demo() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  season uuid := public.current_season_id();
  pool uuid[];
  women uuid[];
  players jsonb := '[
    {"pseudo": "La Faucheuse",    "first": "Jeanne",   "last": "Morel",    "status": "submitted", "n": 20},
    {"pseudo": "Zombie Zoé",      "first": "Zoé",      "last": "Lambert",  "status": "submitted", "n": 19},
    {"pseudo": "Dracu-Lille",     "first": "Vlad",     "last": "Dubois",   "status": "submitted", "n": 20},
    {"pseudo": "Tonton Thanatos", "first": "Gérard",   "last": "Petit",    "status": "submitted", "n": 20, "women": true},
    {"pseudo": "Croque-Mort",     "first": "Bernard",  "last": "Leroy",    "status": "refused",   "n": 20},
    {"pseudo": "Corbeau Noir",    "first": "Edgar",    "last": "Poe",      "status": "validated", "n": 20},
    {"pseudo": "Le Fossoyeur",    "first": "Marcel",   "last": "Fournier", "status": "draft",     "n": 14},
    {"pseudo": "Mamie Requiem",   "first": "Odette",   "last": "Garnier",  "status": "draft",     "n": 7}
  ]';
  p jsonb;
  uid uuid;
  picks uuid[];
  i int;
  admin_id uuid;
  dead uuid[];
  croque uuid;
  zoe uuid;
  tata uuid;
  ev uuid;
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

  update public.seasons set status = 'registrations', registrations_open = true where id = season;
  admin_id := coalesce(auth.uid(), (select id from public.profiles where role = 'admin' order by created_at limit 1));

  -- Candidats crédibles : les plus connus, avec photo
  select array_agg(id) into pool from (
    select id from public.personalities
    where is_active and photo_path is not null and created_by is null
    order by notoriety desc, display_name limit 160
  ) t;
  select array_agg(id) into women from (
    select id from public.personalities
    where is_active and photo_path is not null and created_by is null and sex = 'F'
    order by notoriety desc limit 80
  ) t;

  for p in select * from jsonb_array_elements(players) loop
    uid := gen_random_uuid();
    insert into auth.users (id, instance_id, aud, role, raw_user_meta_data, raw_app_meta_data, is_anonymous, created_at, updated_at)
    values (
      uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      jsonb_build_object('pseudo', p ->> 'pseudo', 'first_name', p ->> 'first', 'last_name', p ->> 'last', 'demo_role', 'user', 'demo', 'true'),
      '{"provider": "anonymous", "providers": ["anonymous"]}'::jsonb, true, now(), now()
    );

    if (p ->> 'women')::boolean is true and coalesce(array_length(women, 1), 0) >= 20 then
      select array_agg(x) into picks from (select x from unnest(women) x order by random() limit (p ->> 'n')::int) t;
    else
      select array_agg(x) into picks from (select x from unnest(pool) x order by random() limit (p ->> 'n')::int) t;
    end if;

    for i in 1 .. coalesce(array_length(picks, 1), 0) loop
      insert into public.selections (season_id, user_id, personality_id, slot, category_id)
      select season, uid, picks[i], i, category_id from public.personalities where id = picks[i];
    end loop;

    update public.season_participants
    set list_status = (p ->> 'status')::public.list_status,
        submitted_at = case when p ->> 'status' in ('submitted', 'refused', 'validated') then now() - (random() * interval '3 days') end,
        validated_by = case when p ->> 'status' = 'validated' then admin_id end,
        validated_at = case when p ->> 'status' = 'validated' then now() - interval '1 day' end
    where season_id = season and user_id = uid;

    if p ->> 'pseudo' = 'Croque-Mort' then croque := uid; end if;
    if p ->> 'pseudo' = 'Zombie Zoé' then zoe := uid; end if;
  end loop;

  -- Zombie Zoé : une fiche créée par elle (personne privée) en délit d'initié → à vérifier
  insert into public.personalities (first_name, last_name, display_name, name_normalized, birth_date, sex, category_id, is_private, created_by, description)
  values ('Josiane', 'Lambert', 'Josiane Lambert', 'josiane lambert', '1938-04-17', 'F',
          (select id from public.categories where name = 'Autres arts'), true, zoe, 'Grand-tante de Zoé, doyenne du club de belote.')
  returning id into tata;
  insert into public.personality_nationalities (personality_id, country_code) values (tata, 'FR');
  insert into public.selections (season_id, user_id, personality_id, slot, category_id, is_insider)
  values (season, zoe, tata, 20, (select id from public.categories where name = 'Autres arts'), true);

  -- Faux décès : les candidats les plus choisis
  select array_agg(personality_id) into dead from (
    select s.personality_id from public.selections s
    join public.personalities pe on pe.id = s.personality_id
    where s.season_id = season and pe.created_by is null
    group by s.personality_id order by count(*) desc, random() limit 4
  ) t;

  for i in 1 .. coalesce(array_length(dead, 1), 0) loop
    insert into public.events (personality_id, season_id, death_date, status, validated_by, validated_at, cheh_closes_at, notes, created_by)
    values (
      dead[i], season, current_date - (i * 3), 'confirmed', admin_id, now() - (i * interval '3 days'),
      case when i = 1 then now() + interval '20 hours' else now() - (i * interval '2 days') end,
      'DÉMO', admin_id
    )
    returning id into ev;
    if i = 2 then
      insert into public.event_modifiers (event_id, modifier_code, set_by) values (ev, 'pas_naturel', admin_id);
    end if;
    -- Votes Cheh des faux joueurs
    insert into public.cheh_votes (event_id, user_id, vote)
    select ev, u.id, random() < (case when i = 3 then 0.85 else 0.35 end)
    from auth.users u where u.raw_user_meta_data ->> 'demo' = 'true';
  end loop;

  -- Croque-Mort a 2 candidats déjà décédés : sa liste est refusée
  if coalesce(array_length(dead, 1), 0) >= 2 then
    delete from public.selections
    where season_id = season and user_id = croque and (slot in (1, 2) or personality_id = any(dead[1:2]));
    insert into public.selections (season_id, user_id, personality_id, slot, category_id)
    select season, croque, dead[k], k, (select category_id from public.personalities where id = dead[k])
    from generate_series(1, 2) k;
    -- Recomplète à 20 si un décédé occupait une autre case
    for i in 3 .. 20 loop
      if not exists (select 1 from public.selections where season_id = season and user_id = croque and slot = i) then
        insert into public.selections (season_id, user_id, personality_id, slot, category_id)
        select season, croque, x, i, (select category_id from public.personalities where id = x)
        from unnest(pool) x
        where not exists (select 1 from public.selections where season_id = season and user_id = croque and personality_id = x)
        order by random() limit 1;
      end if;
    end loop;
  end if;
  update public.season_participants
  set rejection_reason = '2 candidats sont déjà décédés : remplace-les puis soumets à nouveau.'
  where season_id = season and user_id = croque;

  return '8 faux joueurs créés, ' || coalesce(array_length(dead, 1), 0) || ' faux décès. Saison en création de listes.';
end $$;

revoke execute on function public.seed_demo() from public, anon;
revoke execute on function public.clear_demo() from public, anon;
grant execute on function public.seed_demo() to authenticated;
grant execute on function public.clear_demo() to authenticated;
