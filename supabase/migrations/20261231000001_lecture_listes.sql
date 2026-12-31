-- Lecture des listes plus rapide, pour la révélation du 1er janvier à 18h. Les droits ne changent pas :
-- sa propre liste, tout pour un admin, tout une fois la saison révélée.
-- Avant, is_admin() et is_revealed() étaient rappelées pour chaque ligne lue. Entre (select …), une fois par requête.
-- Ne touche à aucune donnée.

create or replace function public.revealed_seasons() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.seasons where reveal_at <= now();
$$;
revoke execute on function public.revealed_seasons() from public, anon;
grant execute on function public.revealed_seasons() to authenticated;

alter policy selections_read on public.selections
  using (user_id = (select auth.uid()) or (select public.is_admin()) or season_id = any ((select public.revealed_seasons())::uuid[]));
alter policy selections_admin on public.selections using ((select public.is_admin()));
alter policy scores_read on public.scores
  using (user_id = (select auth.uid()) or (select public.is_admin()) or season_id = any ((select public.revealed_seasons())::uuid[]));
alter policy achievements_read on public.achievements
  using (user_id = (select auth.uid()) or (select public.is_admin()) or season_id = any ((select public.revealed_seasons())::uuid[]));
