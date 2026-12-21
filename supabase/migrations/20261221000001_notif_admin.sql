-- Notifications envoyées à la main par un admin (demandé le 21 déc. 2026).
-- N'ajoute qu'une fonction : aucune table modifiée, aucune donnée existante touchée.
-- Destinataires : 'all' (tous), 'not_submitted' (liste pas encore soumise, ou refusée), 'player' (un joueur).
-- Un message d'admin arrive toujours : il ne dépend pas des réglages « Recevoir ».
create or replace function public.admin_send_notification(p_audience text, p_message text, p_user_id uuid default null) returns integer
language plpgsql security definer set search_path = public as $$
declare
  msg text := trim(coalesce(p_message, ''));
  target_season uuid;
  sent integer;
begin
  if not public.is_admin() then
    raise exception 'admin_only';
  end if;
  if msg = '' or char_length(msg) > 200 then
    raise exception 'bad_message';
  end if;
  if p_audience is null or p_audience not in ('all', 'not_submitted', 'player') or (p_audience = 'player' and p_user_id is null) then
    raise exception 'bad_audience';
  end if;
  -- Saison dont on compose les listes : la plus récente non archivée (comme getListSeason dans l'appli)
  select id into target_season from public.seasons where status <> 'archived' order by year desc limit 1;

  insert into public.notifications (user_id, type, payload)
  select p.id, 'message', jsonb_build_object('text', msg, 'href', case when p_audience = 'not_submitted' then '/ma-liste' else '/accueil' end)
  from public.profiles p
  where p.deleted_at is null
    and (
      p_audience = 'all'
      or (p_audience = 'player' and p.id = p_user_id)
      or (p_audience = 'not_submitted' and not exists (
        select 1 from public.season_participants sp
        where sp.user_id = p.id and sp.season_id = target_season and sp.list_status in ('submitted', 'validated', 'locked')
      ))
    );
  get diagnostics sent = row_count;

  insert into public.audit_logs (actor_id, action, entity, entity_id, after)
    values (auth.uid(), 'send', 'notifications', p_user_id::text, jsonb_build_object('audience', p_audience, 'text', msg, 'sent', sent));
  return sent;
end $$;
revoke execute on function public.admin_send_notification(text, text, uuid) from public, anon;
grant execute on function public.admin_send_notification(text, text, uuid) to authenticated;
