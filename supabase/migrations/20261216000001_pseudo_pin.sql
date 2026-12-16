-- Connexion par pseudo + code à 4 chiffres, sans adresse email.
--
-- Supabase Auth veut un email et un mot de passe : chaque compte reçoit une adresse interne
-- (<id>@joueur.invalid, jamais montrée, jamais utilisée pour envoyer un mail) et un mot de passe
-- aléatoire à usage unique. Le code n'est vérifié que par pin_login(), qui bloque après 5 essais
-- ratés : on ne peut donc pas essayer les 10 000 codes en appelant l'API Auth directement.

create table public.player_pins (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pin_hash text not null,
  failed_count int not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
-- Aucune policy : la table n'est lisible et modifiable que par les fonctions ci-dessous.
alter table public.player_pins enable row level security;
revoke all on public.player_pins from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Aides internes (non appelables par l'API)
-- ---------------------------------------------------------------------------

-- Remplace le mot de passe interne et le renvoie : l'appli s'en sert aussitôt pour ouvrir la session.
create function public.issue_login(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  secret text := encode(extensions.gen_random_bytes(32), 'hex');
  login_email text;
begin
  update auth.users
    set encrypted_password = extensions.crypt(secret, extensions.gen_salt('bf', 6)), updated_at = now()
    where id = p_user_id
    returning email into login_email;
  return jsonb_build_object('status', 'ok', 'email', login_email, 'secret', secret);
end $$;

-- Vérifie un code : 'ok', 'invalid' ou 'locked'. Au 5e échec de suite : 5 min de blocage,
-- puis 10, 20, 40 et 60 min à chaque nouvel échec.
create function public.verify_pin(p_user_id uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  row public.player_pins;
  fails int;
  wait_min int;
begin
  -- Verrou de ligne : des essais simultanés sont comptés un par un.
  select * into row from public.player_pins where user_id = p_user_id for update;
  if not found then
    return jsonb_build_object('status', 'invalid');
  end if;
  if row.locked_until > now() then
    return jsonb_build_object('status', 'locked', 'minutes', ceil(extract(epoch from row.locked_until - now()) / 60)::int);
  end if;
  if row.pin_hash = extensions.crypt(coalesce(p_pin, ''), row.pin_hash) then
    update public.player_pins set failed_count = 0, locked_until = null where user_id = p_user_id;
    return jsonb_build_object('status', 'ok');
  end if;
  fails := row.failed_count + 1;
  if fails >= 5 then
    wait_min := least(60, 5 * power(2, least(fails - 5, 4))::int);
  end if;
  update public.player_pins
    set failed_count = fails, locked_until = now() + wait_min * interval '1 minute'
    where user_id = p_user_id;
  if wait_min is not null then
    return jsonb_build_object('status', 'locked', 'minutes', wait_min);
  end if;
  return jsonb_build_object('status', 'invalid');
end $$;

-- ---------------------------------------------------------------------------
-- Inscription
-- ---------------------------------------------------------------------------
-- Le profil, le rôle et le code du bingo restent gérés par handle_new_user() (déclencheur).
create function public.create_player(
  p_pseudo text,
  p_pin text,
  p_birth_date text default null,
  p_first_name text default null,
  p_last_name text default null,
  p_access_code text default null,
  p_demo_role text default null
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
  if not public.is_demo_mode() and exists (select 1 from public.profiles)
     and public.check_access_code(p_access_code) is not true then
    raise exception 'invalid_access_code';
  end if;
  if exists (select 1 from public.profiles where lower(pseudo) = lower(clean_pseudo)) then
    raise exception 'pseudo_taken';
  end if;

  meta := jsonb_strip_nulls(jsonb_build_object(
    'pseudo', clean_pseudo, 'first_name', p_first_name, 'last_name', p_last_name,
    'birth_date', p_birth_date, 'demo_role', p_demo_role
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

  insert into public.player_pins (user_id, pin_hash) values (uid, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));
  return public.issue_login(uid);
exception when unique_violation then
  -- Deux inscriptions au même instant avec le même pseudo
  raise exception 'pseudo_taken';
end $$;

-- ---------------------------------------------------------------------------
-- Connexion
-- ---------------------------------------------------------------------------
-- Ne lève pas d'erreur sur un mauvais code : une erreur annulerait le décompte des essais.
create function public.pin_login(p_pseudo text, p_pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid;
  result jsonb;
begin
  select id into uid from public.profiles
    where lower(pseudo) = lower(trim(coalesce(p_pseudo, ''))) and deleted_at is null;
  if uid is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  result := public.verify_pin(uid, p_pin);
  if result ->> 'status' <> 'ok' then
    return result;
  end if;
  return public.issue_login(uid);
end $$;

-- ---------------------------------------------------------------------------
-- Changer son code, ou en redonner un à un joueur qui l'a oublié
-- ---------------------------------------------------------------------------
create function public.change_my_pin(p_current text, p_new text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  result jsonb;
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  if p_new is null or p_new !~ '^[0-9]{4}$' then
    raise exception 'invalid_pin';
  end if;
  result := public.verify_pin(auth.uid(), p_current);
  if result ->> 'status' = 'ok' then
    update public.player_pins
      set pin_hash = extensions.crypt(p_new, extensions.gen_salt('bf', 8)), updated_at = now()
      where user_id = auth.uid();
  end if;
  return result;
end $$;

-- Admin : tire un nouveau code au hasard, lève le blocage et renvoie le code (affiché une seule fois).
create function public.reset_player_pin(p_user_id uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  pin text;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  -- Les faux joueurs de la démo n'ont pas de connexion
  if not exists (select 1 from auth.users where id = p_user_id and email is not null) then
    raise exception 'no_login';
  end if;
  pin := lpad((('x' || encode(extensions.gen_random_bytes(3), 'hex'))::bit(24)::int % 10000)::text, 4, '0');
  insert into public.player_pins (user_id, pin_hash)
    values (p_user_id, extensions.crypt(pin, extensions.gen_salt('bf', 8)))
    on conflict (user_id) do update
      set pin_hash = excluded.pin_hash, failed_count = 0, locked_until = null, updated_at = now();
  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
    values (auth.uid(), 'update', 'player_pins', p_user_id::text, jsonb_build_object('user_id', p_user_id));
  return pin;
end $$;

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
revoke execute on function public.issue_login(uuid) from public, anon, authenticated;
revoke execute on function public.verify_pin(uuid, text) from public, anon, authenticated;
revoke execute on function public.change_my_pin(text, text) from public, anon;
revoke execute on function public.reset_player_pin(uuid) from public, anon;
grant execute on function public.create_player(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.pin_login(text, text) to anon, authenticated;
grant execute on function public.change_my_pin(text, text) to authenticated;
grant execute on function public.reset_player_pin(uuid) to authenticated;
