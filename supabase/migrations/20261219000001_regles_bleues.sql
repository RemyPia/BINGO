-- Nouvelles règles de la feuille 2027 (lignes en bleu), 19 déc. 2026 :
-- Homophile (sélection), David Carradine (ex-Darwin Award), Syndrome Jeand'O (interdit sur Complicité et Crève, salaud.e !),
-- Death Note et Anonyme mais pourtant (événements spéciaux).

-- ---------------------------------------------------------------------------
-- Anonyme mais pourtant : accordé par un admin, une fois par liste
-- ---------------------------------------------------------------------------
create table public.special_awards (
  season_id uuid not null,
  user_id uuid not null,
  code text not null,
  awarded_on date not null,
  selection_id uuid references public.selections (id) on delete set null,
  proof text,
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz not null default now(),
  foreign key (season_id, user_id) references public.season_participants (season_id, user_id) on delete cascade,
  primary key (season_id, user_id, code)
);
create trigger audit_special_awards after insert or update or delete on public.special_awards
  for each row execute function public.audit_row();
alter table public.special_awards enable row level security;
grant select, insert, update, delete on public.special_awards to authenticated;
create policy special_awards_read on public.special_awards for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.is_revealed(season_id));
create policy special_awards_admin on public.special_awards for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Barèmes brouillons (2027)
-- ---------------------------------------------------------------------------
update public.modifiers m
set label = 'David Carradine', description = 'Disparaît à cause d''un comportement exceptionnellement stupide de sa part'
from public.rule_sets r
where r.id = m.rule_set_id and r.status = 'draft' and m.code = 'darwin_award';

insert into public.selection_criteria (rule_set_id, code, label, description, points, evaluation, params, sort_order)
select r.id, 'homophile', 'Homophile', 'Au moins 10 candidat.es qui partagent un même prénom ou un même nom', 3, 'auto', '{"min": 10}', 20
from public.rule_sets r
where r.status = 'draft'
on conflict (rule_set_id, code) do nothing;

insert into public.special_events (rule_set_id, code, label, description, emoji, points, sort_order)
select r.id, x.code, x.label, x.description, x.emoji, x.points, x.sort_order
from public.rule_sets r
cross join (values
  ('death_note', 'Death Note',            'Le plus de candidat.es kaput à la fin de la partie',                       '📓', 5, 7),
  ('anonyme',    'Anonyme mais pourtant', 'Un anonyme homonyme d''un.e de tes candidat.es meurt, coupure de presse à l''appui. Une fois par liste', '📰', 5, 8)
) as x (code, label, description, emoji, points, sort_order)
where r.status = 'draft'
on conflict (rule_set_id, code) do nothing;

-- Barème par défaut des prochaines saisons
do $$
declare
  src text := pg_get_functiondef('public.fill_default_rule_set(uuid)'::regprocedure);
  patched text := src;
begin
  patched := replace(patched,
    $x$'darwin_award',     'Darwin Award',      'Comportement exceptionnellement stupide de sa part',               3$x$,
    $x$'darwin_award',     'David Carradine',   'Disparaît à cause d''un comportement exceptionnellement stupide de sa part', 3$x$);
  patched := replace(patched,
    $x$'1 seule catégorie, cumulable avec Entresoi',                        2,  'auto',  '{"max": 1}',  19);$x$,
    $x$'1 seule catégorie, cumulable avec Entresoi',                        2,  'auto',  '{"max": 1}',  19),
    (p_rule_set_id, 'homophile',         'Homophile',               'Au moins 10 candidat.es qui partagent un même prénom ou un même nom', 3, 'auto', '{"min": 10}', 20);$x$);
  patched := replace(patched,
    $x$'Par Normie encore vivant à la fin de la partie',                        '🤠', -5, 6);$x$,
    $x$'Par Normie encore vivant à la fin de la partie',                        '🤠', -5, 6),
    (p_rule_set_id, 'death_note',     'Death Note',            'Le plus de candidat.es kaput à la fin de la partie',                    '📓', 5,  7),
    (p_rule_set_id, 'anonyme',        'Anonyme mais pourtant', 'Un anonyme homonyme d''un.e de tes candidat.es meurt, coupure de presse à l''appui. Une fois par liste', '📰', 5, 8);$x$);
  if patched = src
     or position('David Carradine' in patched) = 0
     or position('homophile' in patched) = 0
     or position('death_note' in patched) = 0 then
    raise exception 'fill_default_rule_set_not_patched';
  end if;
  execute patched;
end $$;

-- ---------------------------------------------------------------------------
-- Syndrome Jeand'O : interdit sur un candidat qui porte une Complicité ou un Crève, salaud.e ! (le Bernadette ne protège plus)
-- ---------------------------------------------------------------------------
do $$
declare
  src text := pg_get_functiondef('public.check_joker_target()'::regprocedure);
  patched text := replace(src,
    $x$j.type in ('countdown', 'complicite')$x$,
    $x$j.type in ('complicite', 'creve')$x$);
begin
  if patched = src then
    raise exception 'check_joker_target_not_patched';
  end if;
  execute patched;
end $$;
