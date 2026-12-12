-- Date d'anniversaire des joueurs, saisie à l'inscription (et à l'entrée en mode démo).
alter table public.profiles
  add column birth_date date,
  add constraint profiles_birth_date_range check (birth_date between date '1900-01-01' and current_date);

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
  birth date;
begin
  if not demo and not is_first and not public.check_access_code(meta ->> 'access_code') then
    raise exception 'invalid_access_code';
  end if;

  -- Date au format AAAA-MM-JJ ; une valeur illisible ou hors bornes est ignorée plutôt que de bloquer l'inscription.
  if (meta ->> 'birth_date') ~ '^\d{4}-\d{2}-\d{2}$' then
    begin
      birth := (meta ->> 'birth_date')::date;
      if birth < date '1900-01-01' or birth > current_date then
        birth := null;
      end if;
    exception when others then
      birth := null;
    end;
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

  insert into public.profiles (id, pseudo, first_name, last_name, birth_date, role)
  values (
    new.id,
    final_pseudo,
    nullif(trim(meta ->> 'first_name'), ''),
    nullif(trim(meta ->> 'last_name'), ''),
    birth,
    new_role
  );
  insert into public.notification_settings (user_id) values (new.id);

  if season is not null then
    insert into public.season_participants (season_id, user_id) values (season, new.id)
    on conflict do nothing;
  end if;
  return new;
end $$;
