-- Fin du mode démo : vraie inscription pour les joueurs.
-- Code du bingo, prénom et nom obligatoires ; plus de rôle au choix ; plus de données de démo.
-- Le tout premier compte devient admin, les suivants sont joueurs (les admins en nomment d'autres).

drop function if exists public.seed_demo();
drop function if exists public.clear_demo();

-- Encore appelée par d'anciennes fonctions (échéances des jokers…) : répond toujours non.
create or replace function public.is_demo_mode() returns boolean
language sql immutable as $$ select false $$;
drop table if exists public.app_settings;

-- ---------------------------------------------------------------------------
-- Inscription : à la saison du code, et à la suivante si elle est déjà ouverte
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  is_first boolean := not exists (select 1 from public.profiles);
  season uuid := public.season_for_code(meta ->> 'access_code');
  birth date;
begin
  if not is_first and season is null then
    raise exception 'invalid_access_code';
  end if;
  season := coalesce(season, public.current_season_id());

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

  insert into public.profiles (id, pseudo, first_name, last_name, birth_date, role)
  values (
    new.id,
    left(coalesce(nullif(trim(meta ->> 'pseudo'), ''), 'Joueur ' || left(new.id::text, 6)), 28),
    nullif(trim(meta ->> 'first_name'), ''),
    nullif(trim(meta ->> 'last_name'), ''),
    birth,
    case when is_first then 'admin' else 'user' end::public.user_role
  );
  insert into public.notification_settings (user_id) values (new.id);

  insert into public.season_participants (season_id, user_id)
  select s.id, new.id from public.seasons s
  where s.status <> 'archived' and s.year >= (select year from public.seasons where id = season)
  on conflict do nothing;
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- create_player sans le rôle choisi par le joueur
-- ---------------------------------------------------------------------------
drop function if exists public.create_player(text, text, text, text, text, text, text);

create function public.create_player(
  p_pseudo text,
  p_pin text,
  p_birth_date text default null,
  p_first_name text default null,
  p_last_name text default null,
  p_access_code text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := gen_random_uuid();
  login_email text := uid || '@joueur.invalid';
  clean_pseudo text := trim(coalesce(p_pseudo, ''));
  meta jsonb;
begin
  if char_length(clean_pseudo) not between 2 and 28 then
    raise exception 'invalid_pseudo';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'invalid_pin';
  end if;
  -- Le code du bingo d'abord : sans lui, on n'apprend pas quels pseudos existent.
  if exists (select 1 from public.profiles) and public.check_access_code(p_access_code) is not true then
    raise exception 'invalid_access_code';
  end if;
  if exists (select 1 from public.profiles where lower(pseudo) = lower(clean_pseudo)) then
    raise exception 'pseudo_taken';
  end if;

  meta := jsonb_strip_nulls(jsonb_build_object(
    'pseudo', clean_pseudo, 'first_name', p_first_name, 'last_name', p_last_name, 'birth_date', p_birth_date
  ));
  insert into auth.users (
    id, instance_id, aud, role, email, email_confirmed_at, raw_user_meta_data, raw_app_meta_data, created_at, updated_at,
    -- Supabase Auth refuse de lire un compte dont ces colonnes sont nulles
    confirmation_token, recovery_token, email_change, email_change_token_new
  ) values (
    uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', login_email, now(),
    meta || jsonb_strip_nulls(jsonb_build_object('access_code', p_access_code)),
    '{"provider": "email", "providers": ["email"]}'::jsonb, now(), now(),
    '', '', '', ''
  );
  -- Le code du bingo n'a servi qu'au déclencheur : on ne le garde pas en clair.
  update auth.users set raw_user_meta_data = meta where id = uid;
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', login_email, 'email_verified', true), 'email', now(), now(), now());

  insert into public.player_pins (user_id, pin_hash, pin) values (uid, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), p_pin);
  return public.issue_login(uid);
exception when unique_violation then
  -- Deux inscriptions au même instant avec le même pseudo
  raise exception 'pseudo_taken';
end $$;
grant execute on function public.create_player(text, text, text, text, text, text) to anon, authenticated;
