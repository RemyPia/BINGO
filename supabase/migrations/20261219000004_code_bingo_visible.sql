-- Code du bingo visible en permanence par les admins (comme les codes des joueurs), pour le redonner à tout moment.
-- Rangé à part, illisible par l'API : seuls les admins le lisent, par admin_access_code().
-- L'empreinte dans seasons.access_code_hash sert toujours à vérifier les inscriptions.

create table public.season_access_codes (
  season_id uuid primary key references public.seasons (id) on delete cascade,
  code text not null
);
alter table public.season_access_codes enable row level security;
revoke all on public.season_access_codes from anon, authenticated;

create or replace function public.set_access_code(p_season_id uuid, p_code text) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  update public.seasons
    set access_code_hash = extensions.crypt(upper(trim(p_code)), extensions.gen_salt('bf'))
    where id = p_season_id;
  insert into public.season_access_codes (season_id, code) values (p_season_id, upper(trim(p_code)))
    on conflict (season_id) do update set code = excluded.code;
end $$;

create function public.admin_access_code(p_season_id uuid) returns text
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  return (select code from public.season_access_codes where season_id = p_season_id);
end $$;
revoke execute on function public.admin_access_code(uuid) from public, anon;
grant execute on function public.admin_access_code(uuid) to authenticated;
