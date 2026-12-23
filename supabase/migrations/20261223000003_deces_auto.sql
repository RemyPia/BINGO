-- Décès repérés automatiquement (demandé le 23 déc. 2026).
-- Toutes les 4 heures, pg_cron appelle la route /api/deces du site, qui lit la catégorie « Décès en [mois] [année] »
-- de Wikipédia en français et les dates de Wikidata (src/lib/disparitions.ts), puis donne les morts à record_deaths() :
--   candidat d'au moins un joueur   -> décès en brouillon + notif aux admins (circonstances, Cheh, puis CONFIRMER) ;
--   dans la base, chez personne     -> confirmé tout seul, compté dans le Hall of Fame, sans notif aux admins ;
--   absent de la base               -> gardé dans death_watch, que lit le Hall of Fame. Ni fiche, ni décès, ni notif :
--                                      une dizaine par jour, qui n'ont rien à faire dans le calcul des points.
-- Le Hall of Fame commence un mois avant la saison ; plus tôt, un mort de la base a seulement sa fiche datée.
-- Ajouts seulement : une table, des fonctions, un type de notification, une tâche planifiée.
-- Réglages : ceux des notifs (Vault push_secret et push_url), rien de nouveau.

-- Morts déjà traités, pour ne jamais y revenir (un brouillon supprimé par un admin ne réapparaît pas).
create table public.death_watch (
  wikidata_id text primary key,
  state text not null check (state in ('recorded', 'outside', 'ignored')),
  title text not null,
  name text not null,
  birth_date date,
  death_date date,
  created_at timestamptz not null default now()
);
create index death_watch_outside on public.death_watch (death_date) where state = 'outside';
alter table public.death_watch enable row level security;
revoke all on public.death_watch from anon;
-- Rien ne s'y écrit en direct : seulement par record_deaths()
create policy death_watch_read on public.death_watch for select to authenticated using (state = 'outside' or public.is_admin());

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

-- Range chaque mort (voir en haut du fichier). Renvoie le nombre de décès à confirmer par les admins.
create function public.record_deaths(p_secret text, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  p record;
  today date := public.paris_date(now());
  season public.seasons;
  since date;
  players int;
  ev uuid;
  found_one boolean;
  waiting boolean;
  todo int := 0;
begin
  perform public.check_push_secret(p_secret);
  perform pg_advisory_xact_lock(hashtext('death_watch'));
  for r in select * from jsonb_to_recordset(p_rows) as x (wikidata_id text, title text, name text, name_normalized text, birth_date date, death_date date)
  loop
    continue when r.death_date > today or exists (select 1 from public.death_watch w where w.wikidata_id = r.wikidata_id);
    select * into season from public.seasons where id = public.death_season(coalesce(r.death_date, today));
    continue when season.id is null;
    since := public.paris_date(season.starts_at) - interval '1 month';
    found_one := false;
    waiting := false;
    for p in select * from public.death_matches(r.wikidata_id, r.name_normalized, r.birth_date)
    loop
      found_one := true;
      -- Déjà saisi par un admin
      continue when exists (select 1 from public.events e where e.personality_id = p.id and e.status in ('to_verify', 'confirmed', 'corrected'));
      select count(*) into players from public.selections s where s.season_id = season.id and s.personality_id = p.id;
      -- Déjà daté sur sa fiche et dans une liste : Zombie connu, un décès enregistré maintenant en ferait un Précoce
      continue when players > 0 and p.death_date is not null;
      if players > 0 then
        todo := todo + 1;
        -- Date pas encore sur Wikidata : celle du jour en attendant, à corriger avant de confirmer
        insert into public.events (personality_id, season_id, death_date, status, notes)
          values (p.id, season.id, coalesce(r.death_date, today), 'to_verify', 'auto') returning id into ev;
        insert into public.notifications (user_id, type, payload)
          select a.id, 'admin_death', jsonb_build_object('event_id', ev, 'name', p.display_name, 'players', players, 'no_date', r.death_date is null)
          from public.profiles a where a.role = 'admin' and a.deleted_at is null;
      elsif r.death_date is null then
        waiting := true;
        continue;
      elsif r.death_date < since then
        update public.personalities set death_date = r.death_date where id = p.id and death_date is null;
        continue;
      else
        -- « Toutes les morts » : pas de notif pour une mort de plus d'une semaine (rattrapage du premier passage)
        perform set_config('bingo.silent', case when r.death_date < today - 7 then 'on' else '' end, true);
        insert into public.events (personality_id, season_id, death_date, status, validated_at, notes)
          values (p.id, season.id, r.death_date, 'confirmed', now(), 'auto') returning id into ev;
        perform set_config('bingo.silent', '', true);
      end if;
      insert into public.event_sources (event_id, url, label)
        values (ev, 'https://fr.wikipedia.org/wiki/' || replace(r.title, ' ', '_'), 'Wikipédia');
    end loop;

    -- Sans date, un mort que personne n'a attend que Wikidata la donne
    if not waiting and (found_one or r.death_date is not null) then
      insert into public.death_watch (wikidata_id, state, title, name, birth_date, death_date)
        values (r.wikidata_id, case when found_one then 'recorded' when r.death_date >= since then 'outside' else 'ignored' end, r.title, r.name, r.birth_date, r.death_date);
    end if;
  end loop;
  return todo;
end $$;

revoke execute on function public.deaths_unseen(text, text[]), public.record_deaths(text, jsonb) from public;
grant execute on function public.deaths_unseen(text, text[]), public.record_deaths(text, jsonb) to anon, authenticated;

-- Texte sur l'écran verrouillé : les décès à confirmer en plus, le reste sans changement.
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

-- Comme avant, avec un mode silencieux pour record_deaths()
create or replace function public.notify_death() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  person text;
  p record;
begin
  if new.status <> 'confirmed' or (tg_op = 'UPDATE' and old.status = 'confirmed') then
    return new;
  end if;
  if coalesce(current_setting('bingo.silent', true), '') = 'on' then
    return new;
  end if;
  select display_name into person from public.personalities where id = new.personality_id;
  -- Un seul ajout pour tous les joueurs concernés, donc un seul appel d'envoi vers les téléphones
  insert into public.notifications (user_id, type, payload)
  select sp.user_id, 'death', jsonb_build_object('event_id', new.id, 'name', person, 'closes_at', case when coalesce(ns.cheh, true) then new.cheh_closes_at end)
  from public.season_participants sp
  left join public.notification_settings ns on ns.user_id = sp.user_id
  where sp.season_id = new.season_id
    and (
      coalesce(ns.all_deaths, false)
      or (coalesce(ns.cheh, true) and new.cheh_closes_at > now())
      or (coalesce(ns.deaths, true) and exists (
        select 1 from public.selections s
        where s.season_id = new.season_id and s.user_id = sp.user_id and s.personality_id = new.personality_id
      ))
    );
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

-- Toutes les 4 heures, à la minute 17. (Les tests locaux n'ont pas pg_cron.)
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('deces-auto', '17 */4 * * *', 'select public.check_deaths()');
exception when others then
  raise notice 'pg_cron indisponible : %', sqlerrm;
end $$;
