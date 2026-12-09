-- Sécurité : rôles, inscription par code d'accès, RLS, journal d'audit.

-- ---------------------------------------------------------------------------
-- Aides
-- ---------------------------------------------------------------------------
create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles where id = auth.uid() and role = 'admin' and deleted_at is null
  );
$$;

create function public.current_season_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.seasons
  where status not in ('archived')
  order by year desc
  limit 1;
$$;

create function public.is_revealed(p_season_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select reveal_at is not null and reveal_at <= now() from public.seasons where id = p_season_id),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- Code d'accès
-- ---------------------------------------------------------------------------
create function public.check_access_code(p_code text) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.seasons s
    where s.id = public.current_season_id()
      and s.registrations_open
      and s.access_code_hash is not null
      and s.access_code_hash = extensions.crypt(upper(trim(p_code)), s.access_code_hash)
  );
$$;

create function public.set_access_code(p_season_id uuid, p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  update public.seasons
    set access_code_hash = extensions.crypt(upper(trim(p_code)), extensions.gen_salt('bf'))
    where id = p_season_id;
end $$;

-- Création du profil à l'inscription. Le code d'accès est vérifié par la base :
-- impossible de créer un compte sans lui, même en appelant l'API Auth directement.
-- Seule exception : le tout premier compte, qui devient chef du jeu.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  is_first boolean := not exists (select 1 from public.profiles);
  season uuid := public.current_season_id();
begin
  if not is_first and not public.check_access_code(meta ->> 'access_code') then
    raise exception 'invalid_access_code';
  end if;

  insert into public.profiles (id, pseudo, first_name, last_name, role)
  values (
    new.id,
    coalesce(nullif(trim(meta ->> 'pseudo'), ''), 'Joueur ' || left(new.id::text, 6)),
    nullif(trim(meta ->> 'first_name'), ''),
    nullif(trim(meta ->> 'last_name'), ''),
    case when is_first then 'admin'::public.user_role else 'user'::public.user_role end
  );
  insert into public.notification_settings (user_id) values (new.id);

  if season is not null then
    insert into public.season_participants (season_id, user_id) values (season, new.id)
    on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Un joueur ne change pas son propre rôle
create function public.protect_profile_role() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return new;
end $$;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- ---------------------------------------------------------------------------
-- Journal d'audit (ajout seul)
-- ---------------------------------------------------------------------------
create function public.audit_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.audit_logs (actor_id, action, entity, entity_id, before, after)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    coalesce(
      (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'id',
      (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end) ->> 'event_id'
    ),
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create function public.forbid_audit_change() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_log_append_only';
end $$;
create trigger audit_logs_append_only before update or delete on public.audit_logs
  for each row execute function public.forbid_audit_change();

create trigger audit_seasons after insert or update or delete on public.seasons
  for each row execute function public.audit_row();
create trigger audit_rule_sets after insert or update or delete on public.rule_sets
  for each row execute function public.audit_row();
create trigger audit_age_brackets after insert or update or delete on public.age_brackets
  for each row execute function public.audit_row();
create trigger audit_modifiers after insert or update or delete on public.modifiers
  for each row execute function public.audit_row();
create trigger audit_selection_criteria after insert or update or delete on public.selection_criteria
  for each row execute function public.audit_row();
create trigger audit_participants after update on public.season_participants
  for each row execute function public.audit_row();
create trigger audit_events after insert or update or delete on public.events
  for each row execute function public.audit_row();
create trigger audit_event_modifiers after insert or update or delete on public.event_modifiers
  for each row execute function public.audit_row();
create trigger audit_personalities after update or delete on public.personalities
  for each row execute function public.audit_row();
create trigger audit_profiles after update of role, deleted_at on public.profiles
  for each row execute function public.audit_row();

-- ---------------------------------------------------------------------------
-- Écriture atomique d'un calcul (le moteur tourne côté serveur, en TypeScript)
-- ---------------------------------------------------------------------------
create function public.write_score_run(
  p_season_id uuid,
  p_rule_set_id uuid,
  p_trigger text,
  p_scores jsonb,
  p_rankings jsonb,
  p_warnings jsonb default '[]'::jsonb
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  run_id uuid;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if (select status from public.seasons where id = p_season_id) = 'archived' then
    raise exception 'season_archived';
  end if;

  insert into public.score_runs (season_id, rule_set_id, trigger, triggered_by, warnings)
  values (p_season_id, p_rule_set_id, p_trigger, auth.uid(), coalesce(p_warnings, '[]'::jsonb))
  returning id into run_id;

  insert into public.scores (score_run_id, season_id, user_id, selection_id, event_id, kind, base, multiplier, points, detail)
  select run_id, p_season_id, (s ->> 'user_id')::uuid, nullif(s ->> 'selection_id', '')::uuid,
         nullif(s ->> 'event_id', '')::uuid, (s ->> 'kind')::public.score_kind,
         coalesce((s ->> 'base')::numeric, 0), coalesce((s ->> 'multiplier')::numeric, 1),
         (s ->> 'points')::numeric, coalesce(s -> 'detail', '{}'::jsonb)
  from jsonb_array_elements(p_scores) s;

  insert into public.ranking_snapshots (score_run_id, season_id, user_id, rank, total_points, death_points, deaths_count)
  select run_id, p_season_id, (r ->> 'user_id')::uuid, (r ->> 'rank')::int,
         (r ->> 'total_points')::numeric, (r ->> 'death_points')::numeric, (r ->> 'deaths_count')::int
  from jsonb_array_elements(p_rankings) r;

  return run_id;
end $$;

-- Classement courant : dernier calcul de la saison
create view public.current_ranking with (security_invoker = true) as
select rs.season_id, rs.user_id, rs.rank, rs.total_points, rs.death_points, rs.deaths_count,
       p.pseudo, p.avatar_path, rs.score_run_id
from public.ranking_snapshots rs
join public.profiles p on p.id = rs.user_id
where rs.score_run_id = (
  select sr.id from public.score_runs sr
  where sr.season_id = rs.season_id
  order by sr.created_at desc
  limit 1
);

-- Résultat d'un vote Cheh, sans exposer les votes individuels
create function public.cheh_tally(p_event_id uuid) returns table (yes int, no int, players int)
language sql stable security definer set search_path = public as $$
  select
    (select count(*) from public.cheh_votes where event_id = p_event_id and vote)::int,
    (select count(*) from public.cheh_votes where event_id = p_event_id and not vote)::int,
    (select count(*) from public.season_participants sp
       join public.events e on e.season_id = sp.season_id
       where e.id = p_event_id)::int;
$$;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.personalities enable row level security;
alter table public.personality_nationalities enable row level security;
alter table public.personality_sources enable row level security;
alter table public.seasons enable row level security;
alter table public.rule_sets enable row level security;
alter table public.age_brackets enable row level security;
alter table public.modifiers enable row level security;
alter table public.selection_criteria enable row level security;
alter table public.season_participants enable row level security;
alter table public.selections enable row level security;
alter table public.jokers enable row level security;
alter table public.selection_bonus_awards enable row level security;
alter table public.events enable row level security;
alter table public.event_sources enable row level security;
alter table public.event_modifiers enable row level security;
alter table public.cheh_votes enable row level security;
alter table public.score_runs enable row level security;
alter table public.scores enable row level security;
alter table public.ranking_snapshots enable row level security;
alter table public.hall_of_fame enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_settings enable row level security;
alter table public.audit_logs enable row level security;

-- Joueurs
create policy profiles_read on public.profiles for select to authenticated using (true);
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Données de référence : lecture pour tous les joueurs, écriture admin
create policy categories_read on public.categories for select to authenticated using (true);
create policy categories_admin on public.categories for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy personalities_read on public.personalities for select to authenticated using (true);
create policy personalities_create on public.personalities for insert to authenticated
  with check (created_by = auth.uid());
create policy personalities_admin on public.personalities for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy nationalities_read on public.personality_nationalities for select to authenticated using (true);
create policy nationalities_write on public.personality_nationalities for insert to authenticated
  with check (
    public.is_admin() or exists (
      select 1 from public.personalities p where p.id = personality_id and p.created_by = auth.uid()
    )
  );
create policy nationalities_admin on public.personality_nationalities for delete to authenticated
  using (public.is_admin());

create policy sources_read on public.personality_sources for select to authenticated using (true);
create policy sources_admin on public.personality_sources for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Saisons et barème
create policy seasons_read on public.seasons for select to authenticated using (true);
create policy seasons_admin on public.seasons for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy rule_sets_read on public.rule_sets for select to authenticated using (true);
create policy rule_sets_admin on public.rule_sets for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy age_brackets_read on public.age_brackets for select to authenticated using (true);
create policy age_brackets_admin on public.age_brackets for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy modifiers_read on public.modifiers for select to authenticated using (true);
create policy modifiers_admin on public.modifiers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy criteria_read on public.selection_criteria for select to authenticated using (true);
create policy criteria_admin on public.selection_criteria for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Participants et listes
create policy participants_read on public.season_participants for select to authenticated using (true);
create policy participants_submit on public.season_participants for update to authenticated
  using (user_id = auth.uid() and list_status in ('draft', 'refused'))
  with check (user_id = auth.uid() and list_status in ('draft', 'submitted'));
create policy participants_admin on public.season_participants for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Une liste n'est visible que par son auteur et les admins avant la révélation
create policy selections_read on public.selections for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_revealed(season_id));
create policy selections_edit_own on public.selections for all to authenticated
  using (
    user_id = auth.uid() and exists (
      select 1 from public.season_participants sp
      where sp.season_id = selections.season_id and sp.user_id = auth.uid()
        and sp.list_status in ('draft', 'refused')
    )
  )
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.season_participants sp
      where sp.season_id = selections.season_id and sp.user_id = auth.uid()
        and sp.list_status in ('draft', 'refused')
    )
  );
create policy selections_admin on public.selections for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy jokers_read on public.jokers for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_revealed(season_id));
create policy jokers_create_own on public.jokers for insert to authenticated
  with check (user_id = auth.uid());
create policy jokers_admin on public.jokers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy bonus_read on public.selection_bonus_awards for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_revealed(season_id));
create policy bonus_admin on public.selection_bonus_awards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Décès : les joueurs ne voient que les décès confirmés
create policy events_read on public.events for select to authenticated
  using (status in ('confirmed', 'corrected') or public.is_admin());
create policy events_admin on public.events for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy event_sources_read on public.event_sources for select to authenticated using (true);
create policy event_sources_admin on public.event_sources for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy event_modifiers_read on public.event_modifiers for select to authenticated using (true);
create policy event_modifiers_admin on public.event_modifiers for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy cheh_read_own on public.cheh_votes for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
create policy cheh_vote on public.cheh_votes for insert to authenticated
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.events e
      join public.season_participants sp on sp.season_id = e.season_id and sp.user_id = auth.uid()
      where e.id = event_id and e.status = 'confirmed'
        and (e.cheh_closes_at is null or e.cheh_closes_at > now())
    )
  );

-- Calculs : lecture pour tous, écriture uniquement via write_score_run
create policy score_runs_read on public.score_runs for select to authenticated using (true);
create policy scores_read on public.scores for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_revealed(season_id));
create policy rankings_read on public.ranking_snapshots for select to authenticated using (true);

create policy hall_of_fame_read on public.hall_of_fame for select to authenticated using (true);
create policy hall_of_fame_admin on public.hall_of_fame for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy notifications_own on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notification_settings_own on public.notification_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy audit_admin_read on public.audit_logs for select to authenticated using (public.is_admin());

-- Fonctions appelables
revoke execute on function public.write_score_run(uuid, uuid, text, jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.set_access_code(uuid, text) from public, anon;
grant execute on function public.check_access_code(text) to anon, authenticated;
