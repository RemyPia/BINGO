-- Un joueur peut changer sa date de naissance dans Mon compte, mais une fois par an au plus
-- (elle compte pour « Envoie KDO au 81212 »). Les admins peuvent toujours corriger celle d'un autre joueur.

alter table public.profiles add column birth_date_changed_at timestamptz;

create function public.protect_birth_date() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.birth_date is not distinct from old.birth_date then
    new.birth_date_changed_at := old.birth_date_changed_at;
    return new;
  end if;
  if auth.uid() = old.id and old.birth_date_changed_at > now() - interval '1 year' then
    raise exception 'birth_date_once_a_year';
  end if;
  new.birth_date_changed_at := case when auth.uid() = old.id then now() else old.birth_date_changed_at end;
  return new;
end $$;

create trigger profiles_protect_birth_date before update on public.profiles
  for each row execute function public.protect_birth_date();
