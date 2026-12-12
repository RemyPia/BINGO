-- Mode démo (phase de retours) : on entre avec un pseudo et on choisit d'être chef du jeu ou non.
-- Pas d'email, pas de mot de passe, pas de code d'accès. Les comptes sont des comptes anonymes
-- Supabase (« Allow anonymous sign-ins » à activer), la RLS s'applique comme pour un vrai joueur.
-- Pour revenir au fonctionnement normal : update app_settings set demo_mode = false;

create table public.app_settings (
  id boolean primary key default true check (id),
  demo_mode boolean not null default true
);
insert into public.app_settings default values;

alter table public.app_settings enable row level security;
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_admin on public.app_settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create function public.is_demo_mode() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select demo_mode from public.app_settings), false);
$$;
grant execute on function public.is_demo_mode() to anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  is_first boolean := not exists (select 1 from public.profiles);
  demo boolean := public.is_demo_mode();
  season uuid := public.current_season_id();
  base_pseudo text := left(coalesce(nullif(trim(meta ->> 'pseudo'), ''), 'Joueur ' || left(new.id::text, 6)), 28);
  final_pseudo text := base_pseudo;
  n int := 1;
  new_role public.user_role;
begin
  if not demo and not is_first and not public.check_access_code(meta ->> 'access_code') then
    raise exception 'invalid_access_code';
  end if;

  if demo then
    new_role := case when meta ->> 'demo_role' = 'admin' then 'admin' else 'user' end;
    -- Pseudo déjà pris : « Rémy » devient « Rémy 2 », « Rémy 3 »…
    while exists (select 1 from public.profiles where lower(pseudo) = lower(final_pseudo)) loop
      n := n + 1;
      final_pseudo := base_pseudo || ' ' || n;
    end loop;
  else
    new_role := case when is_first then 'admin' else 'user' end;
  end if;

  insert into public.profiles (id, pseudo, first_name, last_name, role)
  values (
    new.id,
    final_pseudo,
    nullif(trim(meta ->> 'first_name'), ''),
    nullif(trim(meta ->> 'last_name'), ''),
    new_role
  );
  insert into public.notification_settings (user_id) values (new.id);

  if season is not null then
    insert into public.season_participants (season_id, user_id) values (season, new.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
