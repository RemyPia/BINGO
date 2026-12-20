-- Jeand'O : 3 au maximum par carton (rule_sets.jeando_max_per_list), jamais sur un candidat qui porte une Complicité
-- ou un Crève, salaud.e ! (déjà vérifié par check_joker_target). Pour ne plus proposer une liste pleine dans le choix
-- du joueur, l'appli demande quelles listes ont atteint le maximum. Seul le fait que la liste soit pleine est révélé
-- (le message d'erreur le disait déjà) : ni qui a posé les Jeand'O, ni sur quels candidats.
create or replace function public.jeando_full_lists(p_season uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select x.user_id
  from public.jokers j
  join public.selections x on x.id = j.target_selection_id
  join public.seasons s on s.id = j.season_id
  left join public.rule_sets r on r.id = s.rule_set_id
  where j.season_id = p_season and j.type = 'jeando'
  group by x.user_id, r.jeando_max_per_list
  having count(*) >= coalesce(r.jeando_max_per_list, 3)
$$;
revoke execute on function public.jeando_full_lists(uuid) from public, anon;
grant execute on function public.jeando_full_lists(uuid) to authenticated;
