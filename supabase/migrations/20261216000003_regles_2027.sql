-- Règles 2027 (feuille « GRAND BINGO DE LA MORT 2027 »), étape 2 sur 2.
-- Barème, jokers (2 Complicités, Jeand'O secret, Crève salaud.e), événements spéciaux, calendrier.

-- ---------------------------------------------------------------------------
-- Barème : nouveaux réglages
-- ---------------------------------------------------------------------------
alter table public.rule_sets
  add column creve_bonus numeric not null default 10,
  add column creve_malus numeric not null default -10,
  add column complicite_per_player int not null default 2 check (complicite_per_player > 0),
  add column jeando_max_per_list int not null default 3 check (jeando_max_per_list > 0);

-- { "min": n } : nombre de joueurs à partir duquel le malus s'applique (L'évidence même, Normie)
alter table public.modifiers add column params jsonb not null default '{}'::jsonb;

create table public.special_events (
  id uuid primary key default gen_random_uuid(),
  rule_set_id uuid not null references public.rule_sets (id) on delete cascade,
  code text not null,
  label text not null,
  description text,
  emoji text,
  points numeric not null,
  sort_order int not null default 0,
  unique (rule_set_id, code)
);
create trigger special_events_lock before insert or update or delete on public.special_events
  for each row execute function public.forbid_active_rule_set_change();
create trigger audit_special_events after insert or update or delete on public.special_events
  for each row execute function public.audit_row();
alter table public.special_events enable row level security;
grant select, insert, update, delete on public.special_events to authenticated;
create policy special_events_read on public.special_events for select to authenticated using (true);
create policy special_events_admin on public.special_events for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Remplit un barème brouillon avec les valeurs 2027.
create or replace function public.fill_default_rule_set(p_rule_set_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.age_brackets (rule_set_id, code, label, min_age, max_age, multiplier, stack_group, sort_order) values
    (p_rule_set_id, 'passe_ton_bac', 'Passe ton bac d''abord', null, 17, 5,   null,    1),
    (p_rule_set_id, 'petit_jeune',   'Petit jeune',            18,   39, 3,   null,    2),
    (p_rule_set_id, 'pot_de_depart', 'Pot de départ',          40,   59, 1.5, null,    3),
    (p_rule_set_id, 'standard',      'Âge standard',           60,   79, 1,   null,    4),
    (p_rule_set_id, 'age_de_raison', 'Âge de raison',          80,   89, 0.8, 'aging', 5),
    (p_rule_set_id, 'schnock',       'Schnock',                90,   99, 0.6, 'aging', 6),
    (p_rule_set_id, 'ride',          'Ridé.e',                 100, null, 0.2, 'aging', 7);

  insert into public.modifiers (rule_set_id, code, label, description, multiplier, bonus_points_all, source, stack_group, stack_policy, params, sort_order) values
    (p_rule_set_id, 'pas_naturel',      'Pas naturel',       'Assassinat',                                                       3,   0, 'admin',       'murder', 'best',  '{}', 1),
    (p_rule_set_id, 'deloyal',          'Déloyal',           'Assassinat commis par un.e joueur.se',                             10,  0, 'admin',       'murder', 'best',  '{}', 2),
    (p_rule_set_id, 'delit_initie',     'Délit d''initié',   'Candidat.e que l''on connaît personnellement, une seule fois, décès prouvé', 3, 0, 'player', null, 'stack', '{}', 3),
    (p_rule_set_id, 'cheh',             'Cheh',              'Détesté.e par une grande majorité, et 1 point pour tout le monde', 2,   1, 'vote',        null,     'stack', '{}', 4),
    (p_rule_set_id, 'en_famille',       'En famille',        'Deux candidat.es de ta liste et de la même famille : bonus au second décès', 5, 0, 'admin', null, 'stack', '{}', 5),
    (p_rule_set_id, 'strike',           'Strike',            'Plusieurs candidat.es mort.es dans le même événement',             5,   0, 'admin',       null,     'stack', '{}', 6),
    (p_rule_set_id, 'contre_son_camp',  'Contre-son-camp',   'Suicide',                                                          3,   0, 'admin',       null,     'stack', '{}', 7),
    (p_rule_set_id, 'iatrogenese',      'Iatrogénèse',       'Erreur médicale avérée',                                           2,   0, 'admin',       null,     'stack', '{}', 8),
    (p_rule_set_id, 'en_retard',        'En retard',         'Covid-19',                                                         2,   0, 'admin',       null,     'stack', '{}', 9),
    (p_rule_set_id, 'mourir_sur_scene', 'Mourir sur scène',  'Pendant un événement public',                                      4,   0, 'admin',       null,     'stack', '{}', 10),
    (p_rule_set_id, 'darwin_award',     'Darwin Award',      'Comportement exceptionnellement stupide de sa part',               3,   0, 'admin',       null,     'stack', '{}', 11),
    (p_rule_set_id, 'hubris',           'Hubris',            'Tué.e par sa propre invention',                                    5,   0, 'admin',       null,     'stack', '{}', 12),
    (p_rule_set_id, 'trou_secu',        'Trou de la sécu',   'Antécédents hospitaliers connus',                                  0.8, 0, 'admin',       'aging',  'worst', '{}', 13),
    (p_rule_set_id, 'evidence',         'L''évidence même',  'Choisi.e par plusieurs joueur.ses',                                0.5, 0, 'auto_shared', 'shared', 'worst', '{"min": 2}', 14),
    (p_rule_set_id, 'normie',           'Normie',            'Choisi.e 10 fois ou plus, remplace L''évidence même',              0.3, 0, 'auto_shared', 'shared', 'worst', '{"min": 10}', 15),
    (p_rule_set_id, 'injection_letale', 'Injection létale',  'Condamné.e à mort : aucune valeur',                                0,   0, 'admin',       null,     'stack', '{}', 16);

  insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order) values
    (p_rule_set_id, 'girl_power',        'Girl Power',              'Seulement des candidates',                                          3,  'auto',  '{}',          1),
    (p_rule_set_id, 'boys_band',         'Boys Band',               'Seulement des candidats',                                           1,  'auto',  '{}',          2),
    (p_rule_set_id, 'millesime',         'Millésimé',               'Au moins 10 né.es la même année',                                   3,  'auto',  '{"min": 10}', 3),
    (p_rule_set_id, 'astrologie',        'Astrologie',              'Tous né.es le même mois',                                           3,  'auto',  '{}',          4),
    (p_rule_set_id, 'aptonymes',         'Comme son nom l''indique', '6 aptonymes dans la liste',                                        3,  'admin', '{"min": 6}',  5),
    (p_rule_set_id, 'zombie',            'Zombie',                  'Par candidat.e déjà mort.e avant la partie',                        -1, 'auto',  '{}',          6),
    (p_rule_set_id, 'grosses_tetes',     'Méta Grosses Têtes',      'Les 20 issu.es de la même équipe ou organisation',                  10, 'admin', '{"min": 20}', 7),
    (p_rule_set_id, 'midi_zouzous',      'Midi les zouzous',        'Le ou la plus jeune de toutes les listes',                          1,  'auto',  '{}',          8),
    (p_rule_set_id, 'panel',             'Panel',                   'Les 10 catégories représentées',                                    3,  'auto',  '{}',          9),
    (p_rule_set_id, 'nationalisme',      'Nationalisme',            'Une seule nationalité',                                             2,  'auto',  '{}',          10),
    (p_rule_set_id, 'auberge_espagnole', 'Auberge espagnole',       'Au moins 12 nationalités (une seule retenue par candidat.e)',       3,  'auto',  '{"min": 12}', 11),
    (p_rule_set_id, 'alain_rey',         'Alain Rey',               'Au moins 5 noms qui sont aussi des noms communs (FR, EN, ES, DE, PT, IT)', 3, 'admin', '{"min": 5}', 12),
    (p_rule_set_id, 'bonne_etoile',      'Bonne étoile',            'Au moins 2 né.es le même jour de la même année',                    2,  'auto',  '{"min": 2}',  13),
    (p_rule_set_id, 'hipster',           'Hipster',                 'Aucun.e candidat.e choisi.e par d''autres',                         2,  'auto',  '{}',          14),
    (p_rule_set_id, 'cas_k',             'Le cas K',                'Au moins 10 noms qui commencent par la même lettre',                3,  'auto',  '{"min": 10}', 15),
    (p_rule_set_id, 'nepo_baby',         'Nepo baby',               'Au moins 10 dans le même domaine que leurs célèbres parents',       2,  'admin', '{"min": 10}', 16),
    (p_rule_set_id, 'chiffres_lettres',  'Des chiffres et des lettres', 'Le ou la plus croulant.e de toutes les listes',                 1,  'auto',  '{}',          17),
    (p_rule_set_id, 'entresoi',          'Entresoi',                '3 catégories au maximum',                                           1,  'auto',  '{"max": 3}',  18),
    (p_rule_set_id, 'monomaniaque',      'Monomaniaque',            '1 seule catégorie, cumulable avec Entresoi',                        2,  'auto',  '{"max": 1}',  19);

  insert into public.special_events (rule_set_id, code, label, description, emoji, points, sort_order) values
    (p_rule_set_id, 'first_blood',    'First Blood',         'Ouvre le bal des crevé.es',                                             '🩸', 5,  1),
    (p_rule_set_id, 'voiture_balai',  'Voiture balai',       'Ferme la marche des macchabées',                                        '🚑', 5,  2),
    (p_rule_set_id, 'kdo',            'Envoie KDO au 81212', 'Un.e de tes candidat.es meurt le jour de ton anniversaire',             '🎂', 10, 3),
    (p_rule_set_id, 'trick_or_treat', 'Trick or treat',      'Le 31 octobre à 23h59, le ou la dernier.e à avoir marqué vole le leader', '🎃', 5, 4),
    (p_rule_set_id, 'lanterne_rouge', 'Lanterne rouge',      'En dernière position le 25 décembre à minuit',                          '🎅', 5,  5),
    (p_rule_set_id, 'clitis_wood',    'Clitis Wood',         'Par Normie encore vivant à la fin de la partie',                        '🤠', -5, 6);
end $$;

-- Crée une saison : barème brouillon, plafond de 39 points, Complicité jusqu'au 10 janvier, Jeand'O jusqu'au 20.
create or replace function public.create_season(p_year int) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  season uuid;
  rs uuid;
begin
  if exists (select 1 from public.profiles) and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  insert into public.seasons (year, starts_at, ends_at, complicite_deadline, jeando_deadline)
  values (
    p_year,
    make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/Paris'),
    make_timestamptz(p_year, 12, 31, 23, 59, 59, 'Europe/Paris'),
    make_timestamptz(p_year, 1, 10, 23, 59, 59, 'Europe/Paris'),
    make_timestamptz(p_year, 1, 20, 23, 59, 59, 'Europe/Paris')
  )
  returning id into season;

  insert into public.rule_sets (season_id, version, selection_cap)
  values (season, 1, 39)
  returning id into rs;
  perform public.fill_default_rule_set(rs);

  update public.seasons set rule_set_id = rs where id = season;
  return season;
end $$;

-- Nouvelle version d'un barème (copie d'un barème actif ou archivé, en brouillon).
create or replace function public.copy_rule_set(p_rule_set_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  src public.rule_sets;
  rs uuid;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  select * into src from public.rule_sets where id = p_rule_set_id;
  insert into public.rule_sets (season_id, version, base_points, combine_mode, selection_cap, countdown_points,
    countdown_adds_to_death, cheh_threshold, cheh_base, cheh_bonus_includes_holder,
    creve_bonus, creve_malus, complicite_per_player, jeando_max_per_list, notes)
  values (src.season_id,
    (select coalesce(max(version), 0) + 1 from public.rule_sets where season_id = src.season_id),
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

-- Saison 2027 déjà créée : son brouillon passe aux règles 2027. Un barème déjà activé reste archivé tel quel,
-- et une nouvelle version brouillon prend sa place.
do $$
declare
  s public.seasons;
  rs public.rule_sets;
  target uuid;
begin
  select * into s from public.seasons where year = 2027;
  if s.id is null then
    return;
  end if;
  select * into rs from public.rule_sets where id = s.rule_set_id;
  if rs.status = 'draft' then
    target := rs.id;
    delete from public.age_brackets where rule_set_id = target;
    delete from public.modifiers where rule_set_id = target;
    delete from public.selection_criteria where rule_set_id = target;
    update public.rule_sets set selection_cap = 39, base_points = 10, countdown_points = 101 where id = target;
  else
    insert into public.rule_sets (season_id, version, selection_cap)
    values (s.id, (select coalesce(max(version), 0) + 1 from public.rule_sets where season_id = s.id), 39)
    returning id into target;
  end if;
  perform public.fill_default_rule_set(target);
  update public.seasons
  set rule_set_id = target,
      complicite_deadline = timestamptz '2027-01-10 23:59:59 Europe/Paris',
      jeando_deadline = timestamptz '2027-01-20 23:59:59 Europe/Paris',
      -- Démo déjà en place : ses décès datent d'avant le 1er janvier
      starts_at = case when exists (select 1 from public.events e where e.season_id = s.id and e.notes = 'DÉMO')
                       then least(starts_at, now() - interval '60 days') else starts_at end
  where id = s.id;
end $$;

-- ---------------------------------------------------------------------------
-- Décès : date de l'annonce (Le Bernadette) et proche déjà mort (En famille)
-- ---------------------------------------------------------------------------
alter table public.events
  add column announced_on date,
  add column relative_event_id uuid references public.events (id) on delete set null;

-- ---------------------------------------------------------------------------
-- Jokers
-- ---------------------------------------------------------------------------
-- Un seul de chaque, sauf Complicité (nombre réglé dans le barème, vérifié par check_joker_target)
alter table public.jokers drop constraint jokers_season_id_user_id_type_key;
create unique index jokers_one_per_type on public.jokers (season_id, user_id, type) where type <> 'complicite';
create unique index jokers_one_per_target on public.jokers (season_id, user_id, type, target_selection_id);

-- security definer : compte aussi les Jeand'O, que personne ne voit avant le décès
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
        when 'complicite' then s.complicite_deadline
        when 'jeando' then s.jeando_deadline
        else coalesce(s.submission_deadline, s.complicite_deadline) end;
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

-- Jeand'O secret : seul son auteur le voit, admins compris, jusqu'au décès du candidat
create function public.joker_target_is_dead(p_selection_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.selections s
    join public.events e on e.personality_id = s.personality_id and e.season_id = s.season_id and e.status = 'confirmed'
    where s.id = p_selection_id
  );
$$;
revoke execute on function public.joker_target_is_dead(uuid) from public, anon;
grant execute on function public.joker_target_is_dead(uuid) to authenticated;

drop policy jokers_read on public.jokers;
drop policy jokers_admin on public.jokers;
create policy jokers_read on public.jokers for select to authenticated
  using (
    user_id = auth.uid()
    or ((public.is_admin() or public.is_revealed(season_id))
        and (type <> 'jeando' or public.joker_target_is_dead(target_selection_id)))
  );
create policy jokers_admin_update on public.jokers for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy jokers_admin_delete on public.jokers for delete to authenticated
  using (public.is_admin());

-- Notifications : Complicité tout de suite, Jeand'O seulement au décès
create or replace function public.notify_joker() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  target record;
begin
  if new.type <> 'complicite' then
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
  for p in select user_id from public.season_participants where season_id = new.season_id loop
    perform public.notify(p.user_id, 'death', 'deaths',
      jsonb_build_object('event_id', new.id, 'name', person, 'closes_at', new.cheh_closes_at));
  end loop;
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

-- ---------------------------------------------------------------------------
-- Démo : jokers 2027, anniversaire, saison avancée
-- ---------------------------------------------------------------------------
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
  -- La démo avance le début de la saison : on remet le vrai 1er janvier
  update public.seasons
    set status = 'registrations', starts_at = make_timestamptz(year, 1, 1, 0, 0, 0, 'Europe/Paris')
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
  -- Un décès d'avant la saison ferait un Zombie : la saison de démo commence 60 jours plus tôt
  update public.seasons set status = 'running', starts_at = least(starts_at, now() - interval '60 days') where id = season;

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
      jsonb_build_object('pseudo', p ->> 'pseudo', 'first_name', p ->> 'first', 'last_name', p ->> 'last', 'demo_role', 'user', 'demo', 'true',
        -- Tonton Thanatos fête son anniversaire le jour du décès n° 5 (Envoie KDO au 81212)
        'birth_date', case when p ->> 'pseudo' = 'Tonton Thanatos' then '1980-' || to_char(current_date - 24, 'MM-DD') end),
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

  -- Jokers, posés avant les décès
  -- "target" : index dans la liste des décédés ; 0 = un candidat encore vivant de la liste
  for p in select * from jsonb_array_elements('[
    {"by": "Mamie Requiem",  "type": "complicite", "on": "Dracu-Lille",    "target": 8},
    {"by": "Mamie Requiem",  "type": "complicite", "on": "Madame Linceul", "target": 4},
    {"by": "Croque-Mort",    "type": "jeando",     "on": "Corbeau Noir",   "target": 9},
    {"by": "Madame Linceul", "type": "creve",      "on": "Madame Linceul", "target": 7},
    {"by": "Le Fossoyeur",   "type": "creve",      "on": "Le Fossoyeur",   "target": 0}
  ]'::jsonb) loop
    select s.id into sel from public.selections s
      where s.season_id = season and s.user_id = (ids ->> (p ->> 'on'))::uuid
        and case when (p ->> 'target')::int = 0 then not (s.personality_id = any(dead))
                 else s.personality_id = dead[(p ->> 'target')::int] end
      order by s.slot limit 1;
    if sel is not null then
      insert into public.jokers (season_id, user_id, type, target_selection_id)
      values (season, (ids ->> (p ->> 'by'))::uuid, (p ->> 'type')::public.joker_type, sel);
    end if;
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

  return '8 faux joueurs créés, ' || n_events || ' faux décès. Saison en cours.';
end $$;
