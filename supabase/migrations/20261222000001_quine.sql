-- Quine, 22 déc. 2026 (décidé par Rémy le 21) : 10 points par ligne complète du carton, le jour du décès qui la complète.
-- Événement spécial calculé par l'appli (src/lib/scoring/engine.ts). Ne touche à aucune donnée de joueur :
-- les points se recalculent à la visite suivante d'un admin (le journal d'audit trace l'ajout au barème).

insert into public.special_events (rule_set_id, code, label, description, emoji, points, sort_order)
select r.id, 'quine', 'Quine', 'Chaque ligne complète de ton carton', '📢', 10, 9
from public.rule_sets r
where r.status = 'draft'
on conflict (rule_set_id, code) do nothing;

-- Barème par défaut des prochaines saisons
do $$
declare
  src text := pg_get_functiondef('public.fill_default_rule_set(uuid)'::regprocedure);
  patched text := replace(src,
    $x$'📰', 5, 8);$x$,
    $x$'📰', 5, 8),
    (p_rule_set_id, 'quine',          'Quine',                 'Chaque ligne complète de ton carton',                                     '📢', 10, 9);$x$);
begin
  if patched = src or position('''quine''' in patched) = 0 then
    raise exception 'fill_default_rule_set_not_patched';
  end if;
  execute patched;
end $$;
