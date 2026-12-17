-- Cheh (précision de Rémy, 17 déc. 2026) : c'est toujours le vote des joueurs qui décide. L'admin choisit seulement
-- si un vote a lieu, avec la case de la saisie du décès. Case décochée : cheh_closes_at reste vide, pas de vote, pas de Cheh.
alter table public.seasons alter column cheh_mode set default 'vote';
update public.seasons set cheh_mode = 'vote' where status <> 'archived';
comment on column public.events.cheh_admin_checked is 'Case « vote Cheh » : l''admin a demandé un vote des joueurs (ouvert à la confirmation du décès)';
comment on column public.events.cheh_closes_at is 'Fin du vote Cheh ; vide = pas de vote';

-- Sans vote lancé, personne ne vote (avant : une fin vide laissait le vote ouvert)
drop policy cheh_vote on public.cheh_votes;
create policy cheh_vote on public.cheh_votes for insert to authenticated
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.events e
      join public.season_participants sp on sp.season_id = e.season_id and sp.user_id = auth.uid()
      where e.id = event_id and e.status = 'confirmed' and e.cheh_closes_at > now()
    )
  );

-- Démo déjà en place : les votes des faux joueurs reprennent, avec leur fin d'origine (le dernier décès est encore ouvert)
update public.events e
set cheh_admin_checked = true,
    cheh_closes_at = e.validated_at + case
      when e.death_date = (select max(death_date) from public.events where notes = 'DÉMO') then interval '4 days 20 hours'
      else interval '24 hours' end
where e.notes = 'DÉMO' and exists (select 1 from public.cheh_votes v where v.event_id = e.id);
update public.notifications n
set payload = n.payload || jsonb_build_object('closes_at', e.cheh_closes_at)
from public.events e
where n.type = 'death' and n.payload ->> 'event_id' = e.id::text and e.cheh_closes_at > now();

-- Prochaines démos : de nouveau des votes, sauf pour Josiane Lambert
do $$
declare
  src text := pg_get_functiondef('public.seed_demo()'::regprocedure);
  patched text;
  swap text[];
begin
  foreach swap slice 1 in array array[
    [$a$      null,
      'DÉMO'$a$, $a$      case when k = 10 then now() + interval '20 hours' else now() - (11 - k) * interval '4 days' + interval '24 hours' end,
      'DÉMO'$a$],
    [$a$    -- Cheh : case cochée sur le n° 8
    update public.events set cheh_admin_checked = (k = 8) where id = ev;
$a$, $a$    -- Cheh : vote lancé par l'admin ; 6 faux joueurs sur 8 détestaient le n° 8, 2 seulement pour les autres
    update public.events set cheh_admin_checked = true where id = ev;
    insert into public.cheh_votes (event_id, user_id, vote)
    select ev, u.id, u.rn <= case when k = 8 then 6 else 2 end
    from (
      select id, row_number() over (order by raw_user_meta_data ->> 'pseudo') rn
      from auth.users where raw_user_meta_data ->> 'demo' = 'true'
    ) u
    where k <> 10 or u.rn <= 5; -- vote encore ouvert sur le dernier décès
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
