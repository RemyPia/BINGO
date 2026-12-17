-- Cheh (règle de Rémy, 17 déc. 2026) : ×2 pour les joueurs qui ont le candidat, +1 pour tous les autres.
-- Avant, le +1 allait aussi à ceux qui l'ont.
alter table public.rule_sets alter column cheh_bonus_includes_holder set default false;

update public.rule_sets set cheh_bonus_includes_holder = false where status = 'draft' and cheh_bonus_includes_holder;

update public.modifiers m
set description = 'Détesté.e par une grande majorité : ×2 pour qui l''a dans sa liste, 1 point pour tous les autres'
from public.rule_sets r
where r.id = m.rule_set_id and r.status = 'draft' and m.code = 'cheh';

-- Barème par défaut des prochaines saisons : seul le texte du Cheh change
do $$
declare
  src text := pg_get_functiondef('public.fill_default_rule_set(uuid)'::regprocedure);
  patched text := replace(src,
    'Détesté.e par une grande majorité, et 1 point pour tout le monde',
    'Détesté.e par une grande majorité : ×2 pour qui l''''a dans sa liste, 1 point pour tous les autres');
begin
  if patched = src then
    raise exception 'fill_default_rule_set_not_patched';
  end if;
  execute patched;
end $$;
