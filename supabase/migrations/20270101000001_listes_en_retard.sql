-- Listes en retard, 1er janv. 2027 (décidé par Rémy) : une liste peut encore être soumise après la clôture (31 décembre à 23h59),
-- jusqu'à la révélation (1er janvier à 18h), avec un malus de -2 points. Ne touche à aucune liste existante.

insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order)
select r.id, 'retard', 'Liste en retard', 'Liste soumise après le 31 décembre à 23h59', -2, 'admin', '{}', 22
from public.rule_sets r
where r.status = 'draft'
on conflict (rule_set_id, code) do nothing;

-- Barème par défaut des prochaines saisons
do $$
declare
  src text := pg_get_functiondef('public.fill_default_rule_set(uuid)'::regprocedure);
  patched text := replace(src,
    $x$-5, 'admin', '{}',          21);$x$,
    $x$-5, 'admin', '{}',          21),
    (p_rule_set_id, 'retard',            'Liste en retard',         'Liste soumise après le 31 décembre à 23h59',                        -2, 'admin', '{}',          22);$x$);
begin
  if patched = src or position('''retard''' in patched) = 0 then
    raise exception 'fill_default_rule_set_not_patched';
  end if;
  execute patched;
end $$;

-- Un brouillon reste modifiable et se soumet jusqu'à la révélation (ou la clôture, si elle est plus tardive)
create or replace function public.list_editable(p_season_id uuid, p_status public.list_status) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_demo_mode() or coalesce((
    select case p_status
      when 'draft' then s.submission_deadline is null or greatest(s.submission_deadline, s.reveal_at) > now()
      when 'refused' then s.reveal_at is null or s.reveal_at > now()
      else false end
    from public.seasons s where s.id = p_season_id
  ), false);
$$;

-- Le malus se pose tout seul, à l'heure du serveur. Une liste rendue à temps puis refusée et corrigée n'en a pas.
-- Un choix déjà fait par un admin (case décochée) n'est pas écrasé.
create or replace function public.mark_late_list() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.selection_bonus_awards (season_id, user_id, criterion_code, awarded)
  select new.season_id, new.user_id, 'retard', true
  from public.seasons s
  where s.id = new.season_id and s.submission_deadline < now() and not public.is_demo_mode()
  on conflict (season_id, user_id, criterion_code) do nothing;
  return new;
end $$;
revoke execute on function public.mark_late_list() from public, anon, authenticated;

drop trigger if exists participants_mark_late on public.season_participants;
create trigger participants_mark_late after update of list_status on public.season_participants
  for each row when (old.list_status = 'draft' and new.list_status = 'submitted')
  execute function public.mark_late_list();
