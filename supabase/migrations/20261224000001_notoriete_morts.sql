-- Hall of Fame sans les inconnus (demandé le 23 déc. 2026).
-- Les morts absents de la base (death_watch, état « outside ») reçoivent leur notoriété : consultations de leur page
-- Wikipédia en français dans les 60 jours avant la mort. Le Hall of Fame n'affiche que ceux qui dépassent VUES_CONNU
-- (src/lib/options.ts). Rien n'est supprimé : changer le seuil suffit pour en montrer plus ou moins.
-- Ajouts seulement : une colonne, deux fonctions. Les morts déjà enregistrés sont mesurés au passage suivant.
alter table public.death_watch add column views int check (views >= 0);
comment on column public.death_watch.views is 'Consultations de la page Wikipédia en français dans les 60 jours avant la mort (null : pas encore mesuré)';

-- À mesurer : l'API de Wikipédia ne remonte qu'à 60 jours, et il en faut quelques-uns avant la mort
create function public.deaths_unmeasured(p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_push_secret(p_secret);
  return coalesce((
    select jsonb_agg(jsonb_build_object('wikidata_id', w.wikidata_id, 'title', w.title, 'death_date', w.death_date))
    from (
      select * from public.death_watch
      where state = 'outside' and views is null and death_date > public.paris_date(now()) - 50
      order by death_date limit 200
    ) w), '[]'::jsonb);
end $$;

create function public.record_death_views(p_secret text, p_rows jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.check_push_secret(p_secret);
  update public.death_watch w set views = r.views
    from jsonb_to_recordset(p_rows) as r (wikidata_id text, views int)
    where w.wikidata_id = r.wikidata_id and w.state = 'outside' and w.views is null;
end $$;

revoke execute on function public.deaths_unmeasured(text), public.record_death_views(text, jsonb) from public;
grant execute on function public.deaths_unmeasured(text), public.record_death_views(text, jsonb) to anon, authenticated;
