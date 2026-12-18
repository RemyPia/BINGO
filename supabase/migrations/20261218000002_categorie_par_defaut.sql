-- 18 déc. 2026
-- Catégorie par défaut d'un candidat : celle de sa fiche dans la base de personnalités.
-- Le joueur peut toujours la changer dans sa liste tant qu'elle n'est pas soumise.
-- Rattrapage : les candidats déjà ajoutés sans catégorie, dans les listes encore en brouillon.
update public.selections s
set category_id = p.category_id
from public.personalities p
where s.personality_id = p.id
  and s.category_id is null
  and p.category_id is not null
  and not exists (
    select 1 from public.season_participants sp
    where sp.season_id = s.season_id and sp.user_id = s.user_id and sp.list_status <> 'draft'
  );
