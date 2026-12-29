-- Zombies répartis sur le carton, 29 déc. 2026 (demandé par Rémy) : au tirage du carton, jamais deux candidats morts
-- avant la saison sur la même ligne, pour éviter une quine trop facile. Au-delà de 5, ils sont répartis au plus juste
-- (il n'y a que 5 lignes). Indépendant du code de l'appli : peut être appliquée avant ou après la mise en ligne.

-- Échange, au hasard, la case d'un mort d'une ligne trop chargée avec celle d'un vivant de la ligne la moins chargée.
create or replace function public.spread_early_deaths(p_season_id uuid, p_user_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  season_start date := (select (starts_at at time zone 'Europe/Paris')::date from public.seasons where id = p_season_id);
  early uuid[];
  full_line int; full_n int;
  low_line int; low_n int;
  dead_id uuid; dead_slot int;
  live_id uuid; live_slot int;
  moves int := 0;
begin
  -- Même définition que l'appli : décès confirmé, sinon date de décès de la fiche
  select coalesce(array_agg(s.id), '{}') into early
  from public.selections s
  join public.personalities pe on pe.id = s.personality_id
  left join public.events e on e.personality_id = s.personality_id and e.status = 'confirmed'
  where s.season_id = p_season_id and s.user_id = p_user_id
    and coalesce(e.death_date, pe.death_date) < season_start;

  -- 20 cases : jamais plus de 20 échanges utiles
  for i in 1..20 loop
    select l, n into full_line, full_n from (
      select (slot - 1) / 4 as l, count(*) filter (where id = any (early)) as n
      from public.selections where season_id = p_season_id and user_id = p_user_id group by 1
    ) t order by n desc, random() limit 1;
    select l, n into low_line, low_n from (
      select (slot - 1) / 4 as l, count(*) filter (where id = any (early)) as n
      from public.selections where season_id = p_season_id and user_id = p_user_id group by 1
    ) t order by n, random() limit 1;
    exit when full_n is null or full_n - low_n < 2;

    select id, slot into dead_id, dead_slot from public.selections
    where season_id = p_season_id and user_id = p_user_id and (slot - 1) / 4 = full_line and id = any (early)
    order by random() limit 1;
    select id, slot into live_id, live_slot from public.selections
    where season_id = p_season_id and user_id = p_user_id and (slot - 1) / 4 = low_line and not id = any (early)
    order by random() limit 1;
    exit when live_id is null;

    -- Une seule instruction : la contrainte d'unicité des cases est vérifiée à la fin
    update public.selections set slot = case when id = dead_id then live_slot else dead_slot end
    where id in (dead_id, live_id);
    moves := moves + 1;
  end loop;
  return moves;
end $$;
revoke execute on function public.spread_early_deaths(uuid, uuid) from public, anon, authenticated;

create or replace function public.shuffle_list_slots() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.list_status = 'validated' and old.list_status not in ('validated', 'locked') then
    update public.selections s set slot = r.n
    from (
      select id, row_number() over (order by random())::int as n
      from public.selections
      where season_id = new.season_id and user_id = new.user_id
    ) r
    where s.id = r.id;
    perform public.spread_early_deaths(new.season_id, new.user_id);
  end if;
  return new;
end $$;

-- Cartons déjà tirés d'une saison pas encore commencée : seules les cases en trop bougent
select public.spread_early_deaths(sp.season_id, sp.user_id)
from public.season_participants sp
join public.seasons se on se.id = sp.season_id
where sp.list_status in ('validated', 'locked') and se.starts_at > now();
