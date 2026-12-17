-- Succès débloqués par les joueurs, saison par saison. Aucun point : le barème ne bouge pas.
-- La liste des succès et leurs conditions sont dans l'appli (src/lib/succes.ts, src/lib/scoring/achievements.ts) ;
-- la base garde seulement qui a débloqué quoi, et quand. Sans effet sur les données existantes.
create table public.achievements (
  season_id uuid not null,
  user_id uuid not null,
  code text not null,
  unlocked_on date not null,
  created_at timestamptz not null default now(),
  primary key (season_id, user_id, code),
  foreign key (season_id, user_id) references public.season_participants (season_id, user_id) on delete cascade
);

-- Comme les points : les siens, ou ceux de tout le monde une fois les listes révélées
alter table public.achievements enable row level security;
grant select on public.achievements to authenticated;
create policy achievements_read on public.achievements for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_revealed(season_id));

-- Remplace les succès d'une saison par ceux du dernier calcul. Un succès déjà là garde sa date d'enregistrement ;
-- un succès qui ne tient plus (décès corrigé ou supprimé) disparaît.
create function public.write_achievements(p_season_id uuid, p_rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if (select status from public.seasons where id = p_season_id) = 'archived' then
    raise exception 'season_archived';
  end if;

  delete from public.achievements a
  where a.season_id = p_season_id
    and not exists (
      select 1 from jsonb_array_elements(p_rows) r
      where (r ->> 'user_id')::uuid = a.user_id and r ->> 'code' = a.code
    );

  insert into public.achievements (season_id, user_id, code, unlocked_on)
  select p_season_id, sp.user_id, r ->> 'code', (r ->> 'unlocked_on')::date
  from jsonb_array_elements(p_rows) r
  join public.season_participants sp on sp.season_id = p_season_id and sp.user_id = (r ->> 'user_id')::uuid
  on conflict (season_id, user_id, code) do update set unlocked_on = excluded.unlocked_on;
end $$;
revoke execute on function public.write_achievements(uuid, jsonb) from public, anon;
grant execute on function public.write_achievements(uuid, jsonb) to authenticated;

-- Premier calcul des succès : à la prochaine visite d'un admin (voir isRecalcDue)
insert into public.audit_logs (action, entity) values ('insert', 'achievements');
