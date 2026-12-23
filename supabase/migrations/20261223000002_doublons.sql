-- Onglet Doublons (Admin › Personnalités), 23 déc. 2026. Ne touche à aucune donnée de joueur.
create extension if not exists fuzzystrmatch with schema extensions;

-- Paires écartées par un admin (« Pas un doublon ») : elles ne sont plus proposées. a_id < b_id.
create table public.personality_not_duplicates (
  a_id uuid not null references public.personalities (id) on delete cascade,
  b_id uuid not null references public.personalities (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a_id, b_id),
  check (a_id < b_id)
);
create index personality_not_duplicates_b on public.personality_not_duplicates (b_id);
alter table public.personality_not_duplicates enable row level security;
create policy personality_not_duplicates_admin on public.personality_not_duplicates for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.personality_not_duplicates to authenticated;

-- Doublons probables. Deux fiches venues de Wikidata sont toujours deux personnes différentes :
-- on ne compare que les fiches ajoutées à la main, entre elles et avec toute la base.
create function public.personality_duplicates()
returns table (a_id uuid, b_id uuid, motif text, a_lists int, b_lists int, both_players text[])
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return query
  with proches as (
    select distinct on (least(m.id, o.id), greatest(m.id, o.id))
      least(m.id, o.id) as x, greatest(m.id, o.id) as y,
      m.birth_date = o.birth_date as meme_date,
      similarity(m.name_normalized, o.name_normalized) as sim,
      case
        when m.birth_date = o.birth_date
          and (similarity(m.name_normalized, o.name_normalized) >= 0.3
            or word_similarity(m.name_normalized, o.name_normalized) >= 0.5
            or word_similarity(o.name_normalized, m.name_normalized) >= 0.5) then 'date'
        -- Même nom, ou mêmes mots dans un autre ordre
        when similarity(m.name_normalized, o.name_normalized) = 1 then 'nom'
        when least(length(m.name_normalized), length(o.name_normalized)) >= 4
          and levenshtein(left(m.name_normalized, 200), left(o.name_normalized, 200)) = 1 then 'lettre'
        when extract(year from m.birth_date) = extract(year from o.birth_date)
          and similarity(m.name_normalized, o.name_normalized) >= 0.6 then 'annee'
      end as pourquoi
    from public.personalities m
    join public.personalities o
      on o.id <> m.id and o.is_active
      and (o.name_normalized % m.name_normalized or o.birth_date = m.birth_date)
    where m.is_active and m.wikidata_id is null
  )
  select p.x, p.y, p.pourquoi,
    (select count(*)::int from public.selections s where s.personality_id = p.x),
    (select count(*)::int from public.selections s where s.personality_id = p.y),
    (select coalesce(array_agg(distinct pr.pseudo::text), '{}')
     from public.selections s
     join public.selections t on t.season_id = s.season_id and t.user_id = s.user_id and t.personality_id = p.y
     join public.profiles pr on pr.id = s.user_id
     where s.personality_id = p.x)
  from proches p
  where p.pourquoi is not null
    and not exists (select 1 from public.personality_not_duplicates n where n.a_id = p.x and n.b_id = p.y)
  order by p.meme_date desc, p.sim desc, p.x, p.y;
end $$;
revoke execute on function public.personality_duplicates() from public, anon;
grant execute on function public.personality_duplicates() to authenticated;

-- Fusion en une seule fois (tout passe, ou rien) : listes et décès vont sur la fiche gardée, l'autre est désactivée.
-- Refusée si un joueur a les deux fiches dans sa liste (il perdrait un candidat et ses jokers) ou si les deux ont un décès.
create function public.merge_personalities(p_from uuid, p_into uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if p_from = p_into then
    raise exception 'merge_same';
  end if;
  perform 1 from public.personalities where id in (p_from, p_into) and is_active order by id for update;
  if (select count(*) from public.personalities where id in (p_from, p_into) and is_active) <> 2 then
    raise exception 'merge_inactive';
  end if;
  if exists (
    select 1 from public.selections s
    join public.selections t on t.season_id = s.season_id and t.user_id = s.user_id and t.personality_id = p_into
    where s.personality_id = p_from
  ) then
    raise exception 'merge_same_list';
  end if;
  if (select count(distinct personality_id) from public.events
      where personality_id in (p_from, p_into) and status in ('to_verify', 'confirmed')) = 2 then
    raise exception 'merge_two_deaths';
  end if;
  update public.selections set personality_id = p_into where personality_id = p_from;
  update public.events set personality_id = p_into where personality_id = p_from;
  update public.personalities set is_active = false where id = p_from;
end $$;
revoke execute on function public.merge_personalities(uuid, uuid) from public, anon;
grant execute on function public.merge_personalities(uuid, uuid) to authenticated;
