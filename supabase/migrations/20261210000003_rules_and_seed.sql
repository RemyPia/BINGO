-- Barème par défaut (repris du Sheet 2026) et saison 2027 en préparation.
-- Les points encore ouverts sont des paramètres : ils se changent dans l'écran Barème
-- tant que le barème est en brouillon, sans toucher au code.

insert into public.categories (name, sort_order) values
  ('Sciences / sciences humaines', 1),
  ('Politique / géopolitique', 2),
  ('Sport', 3),
  ('Musique', 4),
  ('Cinéma / théâtre', 5),
  ('Autres arts', 6),
  ('Industrie / économie / finance', 7),
  ('Religion', 8),
  ('Justice / criminel / victime', 9),
  ('Médias', 10);

-- Remplit un barème brouillon avec les valeurs 2026.
create function public.fill_default_rule_set(p_rule_set_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into public.age_brackets (rule_set_id, code, label, min_age, max_age, multiplier, stack_group, sort_order) values
    (p_rule_set_id, 'petit_jeune',   'Petit jeune',   null, 39,   3,    null,    1),
    (p_rule_set_id, 'pot_de_depart', 'Pot de départ', 40,   59,   1.5,  null,    2),
    (p_rule_set_id, 'standard',      'Âge standard',  60,   79,   1,    null,    3),
    (p_rule_set_id, 'age_de_raison', 'Âge de raison', 80,   89,   0.8,  'aging', 4),
    -- Point ouvert : malus des 90-99 ans
    (p_rule_set_id, 'nonagenaire',   'À définir',     90,   99,   null, 'aging', 5),
    (p_rule_set_id, 'ride',          'Ridé·e',        100,  null, 0.3,  'aging', 6);

  insert into public.modifiers (rule_set_id, code, label, description, multiplier, bonus_points_all, source, stack_group, stack_policy, sort_order) values
    (p_rule_set_id, 'pas_naturel',     'Pas naturel',     'Assassinat',                                        5,   0, 'admin',       'murder', 'best',  1),
    (p_rule_set_id, 'deloyal',         'Déloyal',         'Assassinat par un joueur',                          10,  0, 'admin',       'murder', 'best',  2),
    (p_rule_set_id, 'delit_initie',    'Délit d''initié', 'Candidat connu personnellement, décès prouvé',      3,   0, 'player',      null,     'stack', 3),
    (p_rule_set_id, 'cheh',            'Cheh',            'Candidat détesté par la majorité',                  2,   1, 'vote',        null,     'stack', 4),
    (p_rule_set_id, 'en_famille',      'En famille',      '2e décès de 2 candidats de la même famille',        5,   0, 'admin',       null,     'stack', 5),
    (p_rule_set_id, 'strike',          'Strike',          'Plusieurs candidats morts dans le même événement',  5,   0, 'admin',       null,     'stack', 6),
    (p_rule_set_id, 'contre_son_camp', 'Contre-son-camp', 'Suicide',                                           2,   0, 'admin',       null,     'stack', 7),
    (p_rule_set_id, 'iatrogenese',     'Iatrogénèse',     'Erreur médicale prouvée',                           2,   0, 'admin',       null,     'stack', 8),
    (p_rule_set_id, 'en_retard',       'En retard',       'Mort du Covid-19',                                  2,   0, 'admin',       null,     'stack', 9),
    (p_rule_set_id, 'trou_secu',       'Trou de la sécu', 'Antécédents d''hospitalisation connus',             0.8, 0, 'admin',       'aging',  'worst', 10),
    (p_rule_set_id, 'evidence',        'L''évidence même','Candidat choisi par 2 joueurs ou plus',             0.6, 0, 'auto_shared', null,     'stack', 11);

  insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order) values
    (p_rule_set_id, 'girl_power',        'Girl Power',        'Uniquement des femmes',                               3, 'auto',  '{}',                      1),
    (p_rule_set_id, 'boys_band',         'Boys Band',         'Uniquement des hommes',                               1, 'auto',  '{}',                      2),
    (p_rule_set_id, 'millesime',         'Millésimé',         'Au moins 10 candidats nés la même année',             3, 'auto',  '{"min": 10}',             3),
    (p_rule_set_id, 'astrologie',        'Astrologie',        'Tous nés le même mois',                               4, 'auto',  '{}',                      4),
    (p_rule_set_id, 'panel',             'Panel',             'Toutes les catégories représentées',                  3, 'auto',  '{}',                      5),
    (p_rule_set_id, 'nationalisme',      'Nationalisme',      'Une seule nationalité',                               2, 'auto',  '{}',                      6),
    (p_rule_set_id, 'auberge_espagnole', 'Auberge espagnole', 'Au moins 12 nationalités',                            3, 'auto',  '{"min": 12}',             7),
    (p_rule_set_id, 'alain_rey',         'Alain Rey',         'Au moins 5 noms qui sont aussi des noms communs',     3, 'admin', '{"min": 5}',              8),
    (p_rule_set_id, 'bonne_etoile',      'Bonne étoile',      'Au moins 2 candidats nés le même jour',               3, 'auto',  '{"min": 2}',              9),
    (p_rule_set_id, 'cas_k',             'Le cas K',          'Au moins 10 noms qui commencent par la même lettre', 3, 'auto',  '{"min": 10}',             10),
    (p_rule_set_id, 'entresoi',          'Entresoi',          '3 catégories au plus',                                2, 'auto',  '{"max": 3}',              11);
end $$;

-- Crée une saison et son barème brouillon (version 1).
create function public.create_season(p_year int) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  season uuid;
  rs uuid;
begin
  if exists (select 1 from public.profiles) and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  insert into public.seasons (year, starts_at, ends_at)
  values (
    p_year,
    make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Europe/Paris'),
    make_timestamptz(p_year, 12, 31, 23, 59, 59, 'Europe/Paris')
  )
  returning id into season;

  insert into public.rule_sets (season_id, version, selection_cap)
  values (season, 1, 24)
  returning id into rs;
  perform public.fill_default_rule_set(rs);

  update public.seasons set rule_set_id = rs where id = season;
  return season;
end $$;

-- Nouvelle version d'un barème (copie d'un barème actif ou archivé, en brouillon).
create function public.copy_rule_set(p_rule_set_id uuid) returns uuid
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
    countdown_adds_to_death, cheh_threshold, cheh_base, cheh_bonus_includes_holder, notes)
  values (src.season_id,
    (select coalesce(max(version), 0) + 1 from public.rule_sets where season_id = src.season_id),
    src.base_points, src.combine_mode, src.selection_cap, src.countdown_points,
    src.countdown_adds_to_death, src.cheh_threshold, src.cheh_base, src.cheh_bonus_includes_holder, src.notes)
  returning id into rs;

  insert into public.age_brackets (rule_set_id, code, label, min_age, max_age, multiplier, stack_group, sort_order)
    select rs, code, label, min_age, max_age, multiplier, stack_group, sort_order from public.age_brackets where rule_set_id = p_rule_set_id;
  insert into public.modifiers (rule_set_id, code, label, description, multiplier, bonus_points_all, source, stack_group, stack_policy, sort_order)
    select rs, code, label, description, multiplier, bonus_points_all, source, stack_group, stack_policy, sort_order from public.modifiers where rule_set_id = p_rule_set_id;
  insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order)
    select rs, code, label, description, points, evaluation, params, sort_order from public.selection_criteria where rule_set_id = p_rule_set_id;
  return rs;
end $$;

-- Active un barème : il devient non modifiable, l'ancien est archivé.
create function public.activate_rule_set(p_rule_set_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  season uuid;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  select season_id into season from public.rule_sets where id = p_rule_set_id and status = 'draft';
  if season is null then
    raise exception 'rule_set_not_draft';
  end if;
  update public.rule_sets set status = 'archived' where season_id = season and status = 'active';
  update public.rule_sets set status = 'active', activated_at = now() where id = p_rule_set_id;
  update public.seasons set rule_set_id = p_rule_set_id where id = season;
end $$;

revoke execute on function public.fill_default_rule_set(uuid) from public, anon, authenticated;
revoke execute on function public.create_season(int) from public, anon;
revoke execute on function public.copy_rule_set(uuid) from public, anon;
revoke execute on function public.activate_rule_set(uuid) from public, anon;

select public.create_season(2027);

-- Les fonctions admin vérifient elles-mêmes le rôle ; seuls les comptes connectés peuvent les appeler.
grant execute on function public.create_season(int) to authenticated;
grant execute on function public.copy_rule_set(uuid) to authenticated;
grant execute on function public.activate_rule_set(uuid) to authenticated;
grant execute on function public.set_access_code(uuid, text) to authenticated;
grant execute on function public.write_score_run(uuid, uuid, text, jsonb, jsonb, jsonb) to authenticated;
