-- L'évidence même : ×0,6 au lieu de ×0,5 (décidé par Rémy le 26 déc. 2026). Normie reste à ×0,3.
-- Ne touche à aucune donnée de joueur : les points se recalculent à la visite suivante d'un admin.

update public.modifiers m
set multiplier = 0.6
from public.rule_sets r
where r.id = m.rule_set_id and r.status = 'draft' and m.code = 'evidence';

-- Barème par défaut des prochaines saisons
do $$
declare
  src text := pg_get_functiondef('public.fill_default_rule_set(uuid)'::regprocedure);
  patched text := regexp_replace(src, $x$('evidence',[^\n]*?)0\.5(, 0, 'auto_shared')$x$, '\10.6\2');
begin
  if patched = src then
    raise exception 'fill_default_rule_set_not_patched';
  end if;
  execute patched;
end $$;
