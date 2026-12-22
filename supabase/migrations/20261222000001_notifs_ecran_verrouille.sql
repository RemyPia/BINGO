-- Notifs sur l'écran verrouillé (demandé le 21 déc. 2026, lancé le 22 déc.).
-- Ajouts seulement : une extension (pg_net), une table, des fonctions et un déclencheur. Aucune donnée existante touchée.
--
-- Deux réglages vivent dans le coffre de Supabase (Vault), pas dans git :
--   push_secret : secret partagé avec Netlify (variable PUSH_SECRET) ;
--   push_url    : adresse de la route d'envoi, https://<site>/api/push.
-- Sans eux, rien ne part et les notifications de l'appli marchent comme avant.

-- (Les tests locaux n'ont pas pg_net : ils le remplacent par une fausse fonction net.http_post.)
do $$ begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net indisponible : %', sqlerrm;
end $$;

-- Téléphones qui ont accepté les notifs. Lisible seulement par les fonctions ci-dessous.
create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- Ce téléphone, pour le joueur connecté (un téléphone qui change de compte passe au nouveau).
create function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  if p_endpoint not like 'https://%' or length(p_endpoint) > 1000 or length(p_p256dh) > 200 or length(p_auth) > 100 then
    raise exception 'bad_subscription';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
    values (p_endpoint, auth.uid(), p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;
revoke execute on function public.push_subscribe(text, text, text) from public, anon;
grant execute on function public.push_subscribe(text, text, text) to authenticated;

create function public.push_unsubscribe(p_endpoint text) returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;
revoke execute on function public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_unsubscribe(text) to authenticated;

-- Appelée par la route d'envoi : oublie les téléphones désabonnés. Protégée par le secret partagé.
create function public.push_forget(p_secret text, p_endpoints text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or p_secret is distinct from (select decrypted_secret from vault.decrypted_secrets where name = 'push_secret') then
    raise exception 'forbidden';
  end if;
  delete from public.push_subscriptions where endpoint = any(p_endpoints);
end $$;
revoke execute on function public.push_forget(text, text[]) from public;
grant execute on function public.push_forget(text, text[]) to anon, authenticated;

-- Texte de la notif sur le téléphone. Ce qui sonne : décès et vote Cheh, message d'admin, liste validée ou refusée,
-- joker joué sur un de mes candidats. Les points et le classement restent dans l'appli (null = ne sonne pas).
create function public.push_message(p_type text, p jsonb) returns jsonb
language sql stable set search_path = public as $$
  select case p_type
    when 'death' then jsonb_build_object(
      'body', (p->>'name') || ' est mort.' ||
        case when p->>'closes_at' is not null and (p->>'closes_at')::timestamptz > now() then ' Vote Cheh ouvert : méritait-il de mourir ?' else '' end,
      'url', '/deces/' || (p->>'event_id'))
    when 'message' then jsonb_build_object(
      'body', p->>'text',
      'url', case when p->>'href' = '/ma-liste' then '/ma-liste' else '/accueil' end)
    when 'list' then jsonb_build_object(
      'body', case when p->>'status' = 'validated' then 'Ta liste est validée.'
                   else 'Ta liste est refusée' || coalesce(' : ' || nullif(p->>'reason', ''), '.') end,
      'url', '/ma-liste')
    when 'joker' then jsonb_build_object(
      'body', case when p->>'joker' = 'complicite'
                   then (p->>'by_pseudo') || ' a joué Complicité sur ' || (p->>'name') || '.'
                   else (p->>'by_pseudo') || ' avait posé un Jeand''O sur ' || (p->>'name') || ' : tes points de mort ne comptent pas.' end,
      'url', coalesce('/joueur/' || (p->>'by'), '/accueil'))
  end
$$;

-- Après chaque ajout de notifications : un seul appel à la route d'envoi, avec les téléphones concernés.
-- Une panne ici ne bloque jamais l'ajout de la notification (décès, validation de liste…).
create function public.push_notifications() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  secret text;
  target text;
  items jsonb;
begin
  begin
    select decrypted_secret into secret from vault.decrypted_secrets where name = 'push_secret';
    select decrypted_secret into target from vault.decrypted_secrets where name = 'push_url';
    if secret is null or target is null then
      return null;
    end if;
    select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'title', 'Bingo de la Mort', 'body', m.msg->>'body', 'url', m.msg->>'url', 'tag', m.id))
    into items
    from (select n.id, n.user_id, public.push_message(n.type, n.payload) as msg from new_rows n) m
    join public.push_subscriptions s on s.user_id = m.user_id
    where m.msg->>'body' is not null;
    if items is null then
      return null;
    end if;
    perform net.http_post(
      url := target,
      body := jsonb_build_object('items', items),
      headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || secret),
      timeout_milliseconds := 15000);
  exception when others then
    raise warning 'push_notifications : %', sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.push_notifications() from public, anon, authenticated;
create trigger notifications_push after insert on public.notifications
  referencing new table as new_rows
  for each statement execute function public.push_notifications();
