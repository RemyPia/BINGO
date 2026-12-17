-- Refonte de la base de personnalités : 20 000 noms, choisis par l'import (src/lib/collect.ts).
-- notoriety devient le nombre de consultations de la page Wikipédia en français sur 60 jours.
alter table public.personalities add column import_batch uuid;
create index personalities_import_batch on public.personalities (import_batch);
comment on column public.personalities.notoriety is 'Consultations de la page Wikipédia en français sur 60 jours au moment de l''import';

-- L'import touche des milliers de fiches : une seule ligne au journal au lieu d'une par fiche
drop trigger audit_personalities on public.personalities;
create trigger audit_personalities after update or delete on public.personalities
  for each row when (coalesce(current_setting('bingo.import', true), '') <> 'on')
  execute function public.audit_row();

-- Les clés étrangères vérifient ces colonnes à chaque suppression
create index selections_personality_id on public.selections (personality_id);
create index events_personality_id on public.events (personality_id);

-- Enregistre un paquet. Fiche déjà corrigée par un admin : seules la notoriété et la marque de l'import changent.
create function public.import_personalities(p_batch uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  perform set_config('bingo.import', 'on', true);

  -- Même nom et même naissance sous un autre identifiant (fiche créée par un joueur, fiches fusionnées) : on garde celle-là
  update public.personalities p
    set import_batch = p_batch, notoriety = (r ->> 'notoriety')::int
    from jsonb_array_elements(p_rows) r
    where p.name_normalized = r ->> 'name_normalized'
      and p.birth_date = (r ->> 'birth_date')::date
      and p.wikidata_id is distinct from r ->> 'wikidata_id';

  insert into public.personalities as p
    (wikidata_id, display_name, first_name, last_name, name_normalized, birth_date, death_date, sex, category_id,
     description, photo_path, photo_source_url, photo_credit, notoriety, import_batch)
  select r.wikidata_id, r.display_name, r.first_name, r.last_name, r.name_normalized, r.birth_date, r.death_date, r.sex, r.category_id,
         r.description, r.photo_path, r.photo_source_url, 'Wikimedia Commons', r.notoriety, p_batch
  from jsonb_to_recordset(p_rows) as r (
    wikidata_id text, display_name text, first_name text, last_name text, name_normalized text, birth_date date, death_date date,
    sex text, category_id uuid, description text, photo_path text, photo_source_url text, notoriety int)
  where not exists (
    select 1 from public.personalities o
    where o.name_normalized = r.name_normalized and o.birth_date = r.birth_date and o.wikidata_id is distinct from r.wikidata_id)
  on conflict (wikidata_id) do update set
    notoriety = excluded.notoriety,
    import_batch = excluded.import_batch,
    display_name = case when p.last_verified_at is null then excluded.display_name else p.display_name end,
    first_name = case when p.last_verified_at is null then excluded.first_name else p.first_name end,
    last_name = case when p.last_verified_at is null then excluded.last_name else p.last_name end,
    name_normalized = case when p.last_verified_at is null then excluded.name_normalized else p.name_normalized end,
    birth_date = case when p.last_verified_at is null then excluded.birth_date else p.birth_date end,
    death_date = case when p.last_verified_at is null then coalesce(excluded.death_date, p.death_date) else p.death_date end,
    sex = case when p.last_verified_at is null then excluded.sex else p.sex end,
    category_id = case when p.last_verified_at is null then coalesce(excluded.category_id, p.category_id) else p.category_id end,
    description = case when p.last_verified_at is null then excluded.description else p.description end,
    photo_path = case when p.last_verified_at is null then excluded.photo_path else p.photo_path end,
    photo_source_url = case when p.last_verified_at is null then excluded.photo_source_url else p.photo_source_url end;

  -- Nationalités (2 au plus), seulement pour les fiches qui n'en ont pas encore
  insert into public.personality_nationalities (personality_id, country_code)
  select p.id, c.code
  from jsonb_array_elements(p_rows) r
  join public.personalities p on p.wikidata_id = r ->> 'wikidata_id'
  cross join lateral (select value as code from jsonb_array_elements_text(r -> 'countries') with ordinality t (value, i) order by i limit 2) c
  where not exists (select 1 from public.personality_nationalities x where x.personality_id = p.id);

  select count(*) into n from public.personalities where import_batch = p_batch;
  perform set_config('bingo.import', '', true);
  return n;
end $$;

-- Ménage de fin d'import : supprime les fiches importées non retenues. Restent toujours celles créées ou corrigées
-- par quelqu'un, et celles présentes dans une liste ou un décès. Refusé si l'import est incomplet.
create function public.finish_import(p_batch uuid, p_expected int) returns int
language plpgsql security definer set search_path = public as $$
declare
  kept int;
  removed int;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  select count(*) into kept from public.personalities where import_batch = p_batch;
  if kept = 0 or p_expected < 1 or kept < p_expected * 0.98 then
    raise exception 'import_incomplete';
  end if;
  perform set_config('bingo.import', 'on', true);
  delete from public.personalities p
    where p.import_batch is distinct from p_batch
      and p.wikidata_id is not null
      and p.created_by is null
      and p.last_verified_at is null
      and not exists (select 1 from public.selections s where s.personality_id = p.id)
      and not exists (select 1 from public.events e where e.personality_id = p.id);
  get diagnostics removed = row_count;
  perform set_config('bingo.import', '', true);
  insert into public.audit_logs (actor_id, action, entity, after)
    values (auth.uid(), 'import', 'personalities', jsonb_build_object('kept', kept, 'removed', removed));
  return removed;
end $$;

revoke execute on function public.import_personalities(uuid, jsonb), public.finish_import(uuid, int) from public, anon;
grant execute on function public.import_personalities(uuid, jsonb), public.finish_import(uuid, int) to authenticated;
