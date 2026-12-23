-- Reboot, 23 déc. 2026 (demandé par Rémy) : -5 points pour un joueur qui avait une liste validée et a recréé un compte.
-- Coché par un admin sur « Valider une liste » (selection_bonus_awards). Ne touche à aucune donnée de joueur.
-- À appliquer avec la mise en ligne du code : l'ancienne version l'afficherait comme un bonus à accorder.

insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order)
select r.id, 'reboot', 'Reboot', 'Compte recréé après une liste déjà validée', -5, 'admin', '{}', 21
from public.rule_sets r
where r.status = 'draft'
on conflict (rule_set_id, code) do nothing;

-- Barème par défaut des prochaines saisons
do $$
declare
  src text := pg_get_functiondef('public.fill_default_rule_set(uuid)'::regprocedure);
  patched text := replace(src,
    $x$'{"min": 10}', 20);$x$,
    $x$'{"min": 10}', 20),
    (p_rule_set_id, 'reboot',            'Reboot',                  'Compte recréé après une liste déjà validée',                        -5, 'admin', '{}',          21);$x$);
begin
  if patched = src or position('''reboot''' in patched) = 0 then
    raise exception 'fill_default_rule_set_not_patched';
  end if;
  execute patched;
end $$;
