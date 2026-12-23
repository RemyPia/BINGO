-- Décès repérés automatiquement (demandé le 23 déc. 2026).
-- Toutes les heures, pg_cron appelle la route /api/deces du site, qui lit la catégorie « Décès en [mois] [année] »
-- de Wikipédia en français et les dates de Wikidata (src/lib/disparitions.ts), puis donne les morts à record_deaths() :
--   candidat d'au moins un joueur   -> décès en brouillon + notif aux admins (circonstances, Cheh, puis CONFIRMER) ;
--   dans la base, chez personne     -> confirmé tout seul (avant la saison : date de décès sur la fiche) ;
--   absent de la base, mais connu   -> notif aux admins, « Hors base » dans Admin › Décès, AJOUTER ou IGNORER.
-- Ajouts seulement : une table, des fonctions, deux types de notification, une tâche planifiée.
-- Réglages : ceux des notifs (Vault push_secret et push_url), rien de nouveau.

-- Morts déjà traités, pour ne jamais y revenir (un brouillon supprimé par un admin ne réapparaît pas).
create table public.death_watch (
  wikidata_id text primary key,
  state text not null check (state in ('recorded', 'ignored', 'pending', 'added', 'dismissed')),
  title text not null,
  name text not null,
  name_normalized text not null,
  birth_date date,
  death_date date,
  sex text,
  category text,
  description text,
  photo text,
  photo_page text,
  countries text[] not null default '{}',
  views int,
  created_at timestamptz not null default now()
);
create index death_watch_pending on public.death_watch (death_date) where state = 'pending';
alter table public.death_watch enable row level security;
revoke all on public.death_watch from anon;
create policy death_watch_admin on public.death_watch for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create function public.check_push_secret(p_secret text) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret') then
    raise exception 'forbidden';
  end if;
end $$;
revoke execute on function public.check_push_secret(text) from public, anon, authenticated;

create function public.paris_date(t timestamptz) returns date
language sql stable as $$ select (t at time zone 'Europe/Paris')::date $$;

-- Saison d'un décès : la première encore ouverte à cette date, sinon la dernière (comme saveDeath dans l'appli)
create function public.death_season(p_day date) returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.seasons where status <> 'archived'
  order by (p_day <= public.paris_date(ends_at)) desc, case when p_day <= public.paris_date(ends_at) then year else -year end
  limit 1
$$;
revoke execute on function public.death_season(date) from public, anon, authenticated;

-- Fiches qui correspondent à un mort. Les fiches créées par les joueurs n'ont pas d'identifiant Wikidata :
-- même jour de naissance et nom proche (l'ordre des mots ne compte pas), ou même nom et même année de naissance.
create function public.death_matches(p_id text, p_name text, p_birth date) returns setof public.personalities
language sql stable security definer set search_path = public, extensions as $$
  select * from public.personalities p
  where p.wikidata_id = p_id
    or (not p.is_private and p_birth is not null and (
      (p.birth_date = p_birth and similarity(p.name_normalized, p_name) >= 0.5)
      or (p.name_normalized = p_name and extract(year from p.birth_date) = extract(year from p_birth))))
$$;
revoke execute on function public.death_matches(text, text, date) from public, anon, authenticated;

create function public.deaths_unseen(p_secret text, p_ids text[]) returns text[]
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_push_secret(p_secret);
  return array(
    select i.id from unnest(p_ids) with ordinality i (id, n)
    where not exists (select 1 from public.death_watch w where w.wikidata_id = i.id) order by i.n);
end $$;

-- Enregistre les morts connus de la base. Renvoie les identifiants des morts récents qui n'y sont pas :
-- la route cherche alors leur notoriété et rappelle record_unknown_deaths().
create function public.record_deaths(p_secret text, p_rows jsonb) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  r record;
  p record;
  today date := public.paris_date(now());
  season public.seasons;
  players int;
  ev uuid;
  found_one boolean;
  waiting boolean;
  unknown text[] := '{}';
begin
  perform public.check_push_secret(p_secret);
  perform pg_advisory_xact_lock(hashtext('death_watch'));
  for r in select * from jsonb_to_recordset(p_rows) as x (wikidata_id text, title text, name text, name_normalized text, birth_date date, death_date date)
  loop
    continue when r.death_date > today or exists (select 1 from public.death_watch w where w.wikidata_id = r.wikidata_id);
    select * into season from public.seasons where id = public.death_season(coalesce(r.death_date, today));
    continue when season.id is null;
    found_one := false;
    waiting := false;
    for p in select * from public.death_matches(r.wikidata_id, r.name_normalized, r.birth_date)
    loop
      found_one := true;
      -- Déjà saisi par un admin, ou déjà connu comme mort
      continue when p.death_date is not null
        or exists (select 1 from public.events e where e.personality_id = p.id and e.status in ('to_verify', 'confirmed', 'corrected'));
      select count(*) into players from public.selections s where s.season_id = season.id and s.personality_id = p.id;
      if players > 0 then
        -- Date pas encore sur Wikidata : celle du jour en attendant, à corriger avant de confirmer
        insert into public.events (personality_id, season_id, death_date, status, notes)
          values (p.id, season.id, coalesce(r.death_date, today), 'to_verify', 'auto') returning id into ev;
        insert into public.notifications (user_id, type, payload)
          select a.id, 'admin_death', jsonb_build_object('event_id', ev, 'name', p.display_name, 'players', players, 'no_date', r.death_date is null)
          from public.profiles a where a.role = 'admin' and a.deleted_at is null;
      elsif r.death_date is null then
        waiting := true;
        continue;
      elsif r.death_date < public.paris_date(season.starts_at) then
        update public.personalities set death_date = r.death_date where id = p.id;
        continue;
      else
        insert into public.events (personality_id, season_id, death_date, status, validated_at, notes)
          values (p.id, season.id, r.death_date, 'confirmed', now(), 'auto') returning id into ev;
      end if;
      insert into public.event_sources (event_id, url, label)
        values (ev, 'https://fr.wikipedia.org/wiki/' || replace(r.title, ' ', '_'), 'Wikipédia');
    end loop;

    if not found_one and (r.death_date is null or r.death_date >= today - 7) then
      if r.death_date is not null then
        unknown := unknown || r.wikidata_id;
      end if;
    elsif not waiting then
      insert into public.death_watch (wikidata_id, state, title, name, name_normalized, birth_date, death_date)
        values (r.wikidata_id, case when found_one then 'recorded' else 'ignored' end, r.title, r.name, r.name_normalized, r.birth_date, r.death_date);
    end if;
  end loop;
  return unknown;
end $$;

-- Morts absents de la base : ceux qui sont assez consultés attendent un admin (une seule notif par passage), les autres sont oubliés.
create function public.record_unknown_deaths(p_secret text, p_rows jsonb, p_min_views int) returns int
language plpgsql security definer set search_path = public as $$
declare
  names text[];
begin
  perform public.check_push_secret(p_secret);
  perform pg_advisory_xact_lock(hashtext('death_watch'));
  with added as (
    insert into public.death_watch (wikidata_id, state, title, name, name_normalized, birth_date, death_date, sex, category, description, photo, photo_page, countries, views)
    select x.wikidata_id, case when x.views >= p_min_views then 'pending' else 'ignored' end, x.title, x.name, x.name_normalized, x.birth_date, x.death_date,
      x.sex, x.category, x.description, x.photo, x.photo_page, coalesce(x.countries, '{}'), x.views
    from jsonb_to_recordset(p_rows) as x (wikidata_id text, title text, name text, name_normalized text, birth_date date, death_date date,
      sex text, category text, description text, photo text, photo_page text, countries text[], views int)
    on conflict (wikidata_id) do nothing
    returning state, name, views)
  select array_agg(name order by views desc) into names from added where state = 'pending';
  if names is null then
    return 0;
  end if;
  insert into public.notifications (user_id, type, payload)
    select a.id, 'admin_unknown', jsonb_build_object('count', cardinality(names),
      'names', array_to_string(names[1:3], ', ') || case when cardinality(names) > 3 then ' et ' || (cardinality(names) - 3) || ' de plus' else '' end)
    from public.profiles a where a.role = 'admin' and a.deleted_at is null;
  return cardinality(names);
end $$;
revoke execute on function public.deaths_unseen(text, text[]), public.record_deaths(text, jsonb), public.record_unknown_deaths(text, jsonb, int) from public;
grant execute on function public.deaths_unseen(text, text[]), public.record_deaths(text, jsonb), public.record_unknown_deaths(text, jsonb, int) to anon, authenticated;

-- AJOUTER : crée la fiche et le décès en brouillon ; l'admin complète les circonstances puis confirme.
create function public.add_watched_death(p_id text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  w public.death_watch;
  person uuid;
  ev uuid;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  select * into w from public.death_watch where wikidata_id = p_id and state = 'pending' for update;
  if w.wikidata_id is null then
    raise exception 'not_pending';
  end if;
  -- Fiche créée entre-temps par quelqu'un
  select id into person from public.death_matches(w.wikidata_id, w.name_normalized, w.birth_date)
    order by (wikidata_id is not distinct from w.wikidata_id) desc limit 1;
  if person is null then
    if w.birth_date is null then
      raise exception 'no_birth_date';
    end if;
    insert into public.personalities (wikidata_id, display_name, name_normalized, birth_date, sex, category_id, description, photo_path, photo_source_url, photo_credit, notoriety, created_by)
      values (w.wikidata_id, w.name, w.name_normalized, w.birth_date, w.sex, (select id from public.categories where name = w.category limit 1),
        w.description, w.photo, w.photo_page, case when w.photo is not null then 'Wikimedia Commons' end, w.views, auth.uid())
      returning id into person;
    insert into public.personality_nationalities (personality_id, country_code)
      select person, c from unnest(w.countries[1:2]) c;
  end if;
  select id into ev from public.events where personality_id = person and status in ('to_verify', 'confirmed');
  if ev is null then
    insert into public.events (personality_id, season_id, death_date, status, created_by, notes)
      values (person, public.death_season(w.death_date), w.death_date, 'to_verify', auth.uid(), 'auto') returning id into ev;
    insert into public.event_sources (event_id, url, label)
      values (ev, 'https://fr.wikipedia.org/wiki/' || replace(w.title, ' ', '_'), 'Wikipédia');
  end if;
  update public.death_watch set state = 'added' where wikidata_id = p_id;
  return ev;
end $$;
revoke execute on function public.add_watched_death(text) from public, anon;
grant execute on function public.add_watched_death(text) to authenticated;

-- Texte sur l'écran verrouillé : les deux notifs d'admin en plus, le reste sans changement.
create or replace function public.push_message(p_type text, p jsonb) returns jsonb
language sql stable set search_path = public as $$
  select case p_type
    when 'death' then jsonb_build_object(
      'body', (p->>'name') || ' est mort.' ||
        case when p->>'closes_at' is not null and (p->>'closes_at')::timestamptz > now() then ' Vote Cheh ouvert : méritait-il de mourir ?' else '' end,
      'url', '/deces/' || (p->>'event_id'))
    when 'admin_death' then jsonb_build_object(
      'body', 'Décès à confirmer : ' || (p->>'name') || ', dans ' || (p->>'players') || ' liste' || case when (p->>'players')::int > 1 then 's.' else '.' end,
      'url', '/admin/deces/' || (p->>'event_id'))
    when 'admin_unknown' then jsonb_build_object(
      'body', case when (p->>'count')::int > 1 then 'Morts' else 'Mort' end || ' hors de la base : ' || (p->>'names') || '.',
      'url', '/admin/deces')
    when 'message' then jsonb_build_object(
      'body', p->>'text',
      'url', case when p->>'href' = '/ma-liste' then '/ma-liste' else '/accueil' end)
    when 'list' then jsonb_build_object(
      'body', case when p->>'status' = 'validated' then 'Ta liste est validée.'
                   else 'Ta liste est refusée' || coalesce(' : ' || nullif(p->>'reason', ''), '.') end,
      'url', '/ma-liste')
    when 'joker' then jsonb_build_object(
      'body', case when p->>'joker' = 'complicite'
                   then (p->>'by_pseudo') || ' a joué Complicité sur ' || (p->>'name') || '.'
                   else (p->>'by_pseudo') || ' avait posé un Jeand''O sur ' || (p->>'name') || ' : tes points de mort ne comptent pas.' end,
      'url', coalesce('/joueur/' || (p->>'by'), '/accueil'))
  end
$$;

-- Appel de la route, sur le même site que l'envoi des notifs
create function public.check_deaths() returns void
language plpgsql security definer set search_path = public as $$
declare
  secret text;
  target text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret';
  select decrypted_secret into target from vault.decrypted_secrets where name = 'push_url';
  if secret is null or target is null then
    return;
  end if;
  perform net.http_post(
    url := regexp_replace(target, '/api/push$', '/api/deces'),
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 60000);
end $$;
revoke execute on function public.check_deaths() from public, anon, authenticated;

-- Toutes les heures, à la minute 17. (Les tests locaux n'ont pas pg_cron.)
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('deces-auto', '17 * * * *', 'select public.check_deaths()');
exception when others then
  raise notice 'pg_cron indisponible : %', sqlerrm;
end $$;
