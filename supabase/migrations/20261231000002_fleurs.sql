-- Fleurs déposées devant la tombe du dernier parti (demandé par Rémy le 31 déc.).
-- Une fleur par joueur et par décès, que le joueur peut changer. Aucun effet sur les points.
-- Nouvelle table seulement : ne touche à aucune donnée existante.

create table public.event_flowers (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  flower text not null check (flower in ('rose', 'marguerite', 'tulipe', 'chrysantheme', 'ortie')),
  placed_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_flowers_user on public.event_flowers (user_id);
alter table public.event_flowers enable row level security;

-- Tous les joueurs voient les fleurs ; chacun ne pose que la sienne, sur un décès confirmé de sa saison.
create policy event_flowers_read on public.event_flowers for select to authenticated using (true);
create policy event_flowers_place on public.event_flowers for insert to authenticated
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.events e
      join public.season_participants sp on sp.season_id = e.season_id and sp.user_id = (select auth.uid())
      where e.id = event_id and e.status = 'confirmed'
    )
  );
create policy event_flowers_change on public.event_flowers for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid()) and exists (
      select 1 from public.events e
      join public.season_participants sp on sp.season_id = e.season_id and sp.user_id = (select auth.uid())
      where e.id = event_id and e.status = 'confirmed'
    )
  );
revoke all on public.event_flowers from anon, authenticated;
grant select, insert, update on public.event_flowers to authenticated;
