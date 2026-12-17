-- Cheh (décision de Rémy, 17 déc. 2026) : plus de vote des joueurs. Un admin coche la case Cheh
-- quand il enregistre le décès (events.cheh_admin_checked). La table cheh_votes reste, sans servir.
alter table public.seasons alter column cheh_mode set default 'admin';
update public.seasons set cheh_mode = 'admin' where status <> 'archived';

-- Démo déjà en place : le décès que les faux joueurs avaient jugé Cheh garde son Cheh
update public.events e
set cheh_admin_checked = true
where e.notes = 'DÉMO' and e.cheh_closes_at < now()
  and (select count(*) filter (where v.vote) * 2 > count(*) from public.cheh_votes v where v.event_id = e.id);

-- Plus aucun vote ouvert, ni dans les décès ni dans les notifications déjà envoyées
update public.events e set cheh_closes_at = null
from public.seasons s
where s.id = e.season_id and s.status <> 'archived' and e.cheh_closes_at is not null;
update public.notifications set payload = payload - 'closes_at' where type = 'death' and payload ? 'closes_at';

-- Démo : case cochée sur le décès n° 8, sans votes
do $$
declare
  src text := pg_get_functiondef('public.seed_demo()'::regprocedure);
  patched text;
  swap text[];
begin
  foreach swap slice 1 in array array[
    [$a$case when k = 10 then now() + interval '20 hours' else now() - (11 - k) * interval '4 days' + interval '24 hours' end$a$, 'null'],
    [$a$now() - interval '14 days', now() - interval '13 days', 'DÉMO'$a$, $a$now() - interval '14 days', null, 'DÉMO'$a$],
    [$a$    -- Cheh : 6 faux joueurs sur 8 détestaient le n° 8, 2 seulement pour les autres
    insert into public.cheh_votes (event_id, user_id, vote)
    select ev, u.id, u.rn <= case when k = 8 then 6 else 2 end
    from (
      select id, row_number() over (order by raw_user_meta_data ->> 'pseudo') rn
      from auth.users where raw_user_meta_data ->> 'demo' = 'true'
    ) u
    where k <> 10 or u.rn <= 5; -- vote encore ouvert sur le dernier décès
$a$, $a$    -- Cheh : case cochée sur le n° 8
    update public.events set cheh_admin_checked = (k = 8) where id = ev;
$a$]
  ] loop
    patched := replace(src, swap[1], swap[2]);
    if patched = src then
      raise exception 'seed_demo_not_patched: %', left(swap[1], 60);
    end if;
    src := patched;
  end loop;
  execute src;
end $$;
