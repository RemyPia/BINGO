-- Personnalités déjà mortes dans la base : elles se choisissent comme les autres et coûtent 1 point (Zombie).
-- events garde les décès survenus pendant une saison ; cette date sert à ceux d'avant (import Wikidata, fiche corrigée par un admin).
alter table public.personalities
  add column death_date date,
  add constraint personalities_death_after_birth check (death_date >= birth_date);

-- Démo : les faux joueurs ne piochent que des vivants (une seule condition ajoutée, le reste de seed_demo ne change pas)
do $$
declare
  src text := pg_get_functiondef('public.seed_demo()'::regprocedure);
  patched text := replace(src, 'pe.created_by is null', 'pe.created_by is null and pe.death_date is null');
begin
  if patched = src then
    raise exception 'seed_demo_not_patched';
  end if;
  execute patched;
end $$;
