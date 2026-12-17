-- Un admin peut supprimer un joueur (Admin › Saison, joueurs et accès › ⋯).
-- Même effacement que « Supprimer mon compte » : compte, liste, jokers et points.
-- Le palmarès garde le nom. Le calcul des points est relancé ensuite par l'appli.
create function public.delete_player(p_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  old_pseudo text;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  -- Son propre compte se supprime dans Mon compte : il reste donc toujours au moins un admin ici.
  if p_user_id = auth.uid() then
    raise exception 'own_account';
  end if;
  select pseudo into old_pseudo from public.profiles where id = p_user_id;
  if not found then
    raise exception 'unknown_player';
  end if;
  -- Faux joueur : sa personnalité inventée passe à un autre faux joueur, pour que clear_demo() la retrouve
  if exists (select 1 from auth.users where id = p_user_id and raw_user_meta_data ->> 'demo' = 'true') then
    update public.personalities
      set created_by = (select id from auth.users where raw_user_meta_data ->> 'demo' = 'true' and id <> p_user_id limit 1)
      where created_by = p_user_id;
  end if;
  perform public.purge_profiles(array[p_user_id]);
  insert into public.audit_logs (actor_id, action, entity, entity_id, before)
    values (auth.uid(), 'delete', 'profiles', p_user_id::text, jsonb_build_object('id', p_user_id, 'pseudo', old_pseudo));
end $$;
revoke execute on function public.delete_player(uuid) from public, anon;
grant execute on function public.delete_player(uuid) to authenticated;
