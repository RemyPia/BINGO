-- Bingo de la Mort v2 — schéma de base
-- Toute donnée de jeu est rattachée à une saison. Le barème (rule_sets) est une donnée,
-- jamais du code : il se modifie en brouillon puis se fige à l'activation.

create extension if not exists pg_trgm;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.user_role as enum ('user', 'admin');
create type public.season_status as enum (
  'preparation', 'registrations', 'locked', 'revealed', 'running', 'closed', 'archived'
);
create type public.list_status as enum ('draft', 'submitted', 'refused', 'validated', 'locked');
create type public.rule_set_status as enum ('draft', 'active', 'archived');
create type public.combine_mode as enum ('multiply', 'add');
create type public.stack_policy as enum ('best', 'worst', 'stack');
create type public.modifier_source as enum ('auto_shared', 'admin', 'player', 'vote');
create type public.criterion_evaluation as enum ('auto', 'admin');
create type public.joker_type as enum ('countdown', 'complicite', 'jeando');
create type public.event_status as enum ('to_verify', 'confirmed', 'rejected', 'corrected');
create type public.cheh_mode as enum ('vote', 'admin');
create type public.score_kind as enum ('selection', 'death', 'joker', 'cheh_bonus');

-- ---------------------------------------------------------------------------
-- Joueurs
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  pseudo text not null,
  first_name text,
  last_name text,
  avatar_path text,
  role public.user_role not null default 'user',
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint profiles_pseudo_length check (char_length(pseudo) between 2 and 32)
);
create unique index profiles_pseudo_unique on public.profiles (lower(pseudo));

-- ---------------------------------------------------------------------------
-- Personnalités
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text,
  icon text,
  is_active boolean not null default true,
  sort_order int not null default 0
);

create table public.personalities (
  id uuid primary key default gen_random_uuid(),
  first_name text,
  last_name text,
  display_name text not null,
  name_normalized text not null,
  birth_date date not null,
  sex text check (sex in ('F', 'M', 'X')),
  category_id uuid references public.categories (id),
  description text,
  is_private boolean not null default false,
  is_active boolean not null default true,
  wikidata_id text unique,
  photo_path text,
  photo_focus_x real check (photo_focus_x between 0 and 1),
  photo_focus_y real check (photo_focus_y between 0 and 1),
  photo_credit text,
  photo_license text,
  photo_source_url text,
  photo_needs_review boolean not null default false,
  last_verified_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint personalities_identity unique (name_normalized, birth_date)
);
create index personalities_name_trgm on public.personalities using gin (name_normalized gin_trgm_ops);

create table public.personality_nationalities (
  personality_id uuid not null references public.personalities (id) on delete cascade,
  country_code char(2) not null,
  primary key (personality_id, country_code)
);

create function public.check_max_two_nationalities() returns trigger
language plpgsql as $$
begin
  if (select count(*) from public.personality_nationalities where personality_id = new.personality_id) >= 2 then
    raise exception 'max_two_nationalities';
  end if;
  return new;
end $$;
create trigger personality_nationalities_max_two
  before insert on public.personality_nationalities
  for each row execute function public.check_max_two_nationalities();

create table public.personality_sources (
  id uuid primary key default gen_random_uuid(),
  personality_id uuid not null references public.personalities (id) on delete cascade,
  url text not null,
  label text,
  checked_at timestamptz
);
create index personality_sources_personality on public.personality_sources (personality_id);

-- ---------------------------------------------------------------------------
-- Saisons et barème
-- ---------------------------------------------------------------------------
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  year int not null unique,
  status public.season_status not null default 'preparation',
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  -- Dates encore à fixer : nulles tant que les admins ne les ont pas réglées.
  lists_open_at timestamptz,
  submission_deadline timestamptz,
  reveal_at timestamptz,
  complicite_deadline timestamptz,
  jeando_deadline timestamptz,
  cheh_mode public.cheh_mode not null default 'vote',
  cheh_vote_hours int not null default 24 check (cheh_vote_hours > 0),
  access_code_hash text,
  registrations_open boolean not null default false,
  rule_set_id uuid,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.rule_sets (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id) on delete cascade,
  version int not null default 1,
  status public.rule_set_status not null default 'draft',
  base_points numeric not null default 10,
  combine_mode public.combine_mode not null default 'multiply',
  -- null = pas de plafond
  selection_cap numeric,
  countdown_points numeric not null default 101,
  -- Compte à rebours : les points s'ajoutent à ceux du décès (true) ou les remplacent (false)
  countdown_adds_to_death boolean not null default true,
  -- Cheh : seuil strict (> 50 %), calculé sur les joueurs de la saison ou sur les votants
  cheh_threshold numeric not null default 0.5,
  cheh_base text not null default 'players' check (cheh_base in ('players', 'voters')),
  cheh_bonus_includes_holder boolean not null default true,
  notes text,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (season_id, version)
);
alter table public.seasons
  add constraint seasons_rule_set_fk foreign key (rule_set_id) references public.rule_sets (id);

create table public.age_brackets (
  id uuid primary key default gen_random_uuid(),
  rule_set_id uuid not null references public.rule_sets (id) on delete cascade,
  code text not null,
  label text not null,
  min_age int,
  max_age int,
  -- null = valeur non arrêtée : le moteur applique ×1 et le signale
  multiplier numeric,
  stack_group text,
  sort_order int not null default 0,
  unique (rule_set_id, code),
  check (min_age is null or max_age is null or min_age <= max_age)
);

create table public.modifiers (
  id uuid primary key default gen_random_uuid(),
  rule_set_id uuid not null references public.rule_sets (id) on delete cascade,
  code text not null,
  label text not null,
  description text,
  multiplier numeric,
  bonus_points_all numeric not null default 0,
  source public.modifier_source not null,
  stack_group text,
  stack_policy public.stack_policy not null default 'stack',
  sort_order int not null default 0,
  unique (rule_set_id, code)
);

create table public.selection_criteria (
  id uuid primary key default gen_random_uuid(),
  rule_set_id uuid not null references public.rule_sets (id) on delete cascade,
  code text not null,
  label text not null,
  description text,
  points numeric not null,
  evaluation public.criterion_evaluation not null default 'auto',
  params jsonb not null default '{}'::jsonb,
  sort_order int not null default 0,
  unique (rule_set_id, code)
);

-- Un barème actif ne se modifie plus : on crée une nouvelle version.
create function public.forbid_active_rule_set_change() returns trigger
language plpgsql as $$
declare
  rs_id uuid;
  rs_status public.rule_set_status;
begin
  if tg_table_name = 'rule_sets' then
    if old.status <> 'draft' and (new.status = old.status or old.status = 'archived') then
      raise exception 'rule_set_locked';
    end if;
    return new;
  end if;
  rs_id := coalesce(new.rule_set_id, old.rule_set_id);
  select status into rs_status from public.rule_sets where id = rs_id;
  if rs_status is distinct from 'draft' then
    raise exception 'rule_set_locked';
  end if;
  return coalesce(new, old);
end $$;
create trigger rule_sets_lock before update on public.rule_sets
  for each row execute function public.forbid_active_rule_set_change();
create trigger age_brackets_lock before insert or update or delete on public.age_brackets
  for each row execute function public.forbid_active_rule_set_change();
create trigger modifiers_lock before insert or update or delete on public.modifiers
  for each row execute function public.forbid_active_rule_set_change();
create trigger selection_criteria_lock before insert or update or delete on public.selection_criteria
  for each row execute function public.forbid_active_rule_set_change();

-- ---------------------------------------------------------------------------
-- Listes et jokers
-- ---------------------------------------------------------------------------
create table public.season_participants (
  season_id uuid not null references public.seasons (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  joined_at timestamptz not null default now(),
  list_status public.list_status not null default 'draft',
  submitted_at timestamptz,
  validated_by uuid references public.profiles (id),
  validated_at timestamptz,
  rejection_reason text,
  primary key (season_id, user_id)
);

create table public.selections (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null,
  user_id uuid not null,
  personality_id uuid not null references public.personalities (id),
  slot int not null check (slot between 1 and 20),
  category_id uuid references public.categories (id),
  is_insider boolean not null default false,
  created_at timestamptz not null default now(),
  foreign key (season_id, user_id) references public.season_participants (season_id, user_id) on delete cascade,
  unique (season_id, user_id, personality_id),
  unique (season_id, user_id, slot)
);
create unique index selections_one_insider on public.selections (season_id, user_id) where is_insider;
create index selections_personality on public.selections (season_id, personality_id);

create table public.jokers (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null,
  user_id uuid not null,
  type public.joker_type not null,
  target_selection_id uuid not null references public.selections (id) on delete cascade,
  predicted_date date,
  created_at timestamptz not null default now(),
  foreign key (season_id, user_id) references public.season_participants (season_id, user_id) on delete cascade,
  unique (season_id, user_id, type),
  check ((type = 'countdown') = (predicted_date is not null))
);

create function public.check_joker_target() returns trigger
language plpgsql as $$
declare
  target record;
begin
  select * into target from public.selections where id = new.target_selection_id;
  if target.season_id <> new.season_id then
    raise exception 'joker_wrong_season';
  end if;
  if new.type = 'countdown' and target.user_id <> new.user_id then
    raise exception 'countdown_own_list_only';
  end if;
  if new.type in ('complicite', 'jeando') and target.user_id = new.user_id then
    raise exception 'joker_not_on_own_list';
  end if;
  if new.type = 'jeando' and exists (
    select 1 from public.jokers j
    where j.target_selection_id = new.target_selection_id and j.type in ('countdown', 'complicite')
  ) then
    raise exception 'jeando_target_already_jokered';
  end if;
  return new;
end $$;
create trigger jokers_target_check before insert or update on public.jokers
  for each row execute function public.check_joker_target();

create table public.selection_bonus_awards (
  season_id uuid not null,
  user_id uuid not null,
  criterion_code text not null,
  awarded boolean not null,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz not null default now(),
  foreign key (season_id, user_id) references public.season_participants (season_id, user_id) on delete cascade,
  primary key (season_id, user_id, criterion_code)
);

-- ---------------------------------------------------------------------------
-- Décès et vote Cheh
-- ---------------------------------------------------------------------------
create table public.events (
  id uuid primary key default gen_random_uuid(),
  personality_id uuid not null references public.personalities (id),
  season_id uuid not null references public.seasons (id),
  death_date date not null,
  declared_at timestamptz not null default now(),
  status public.event_status not null default 'to_verify',
  validated_by uuid references public.profiles (id),
  validated_at timestamptz,
  supersedes_event_id uuid references public.events (id),
  cheh_closes_at timestamptz,
  cheh_admin_checked boolean,
  notes text,
  created_by uuid references public.profiles (id)
);
-- Impossible de créer deux fois le même décès
create unique index events_one_live_per_personality
  on public.events (personality_id) where status in ('to_verify', 'confirmed');

create table public.event_sources (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  url text not null,
  label text
);
create index event_sources_event on public.event_sources (event_id);

create table public.event_modifiers (
  event_id uuid not null references public.events (id) on delete cascade,
  modifier_code text not null,
  set_by uuid references public.profiles (id),
  set_at timestamptz not null default now(),
  primary key (event_id, modifier_code)
);

create table public.cheh_votes (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  vote boolean not null,
  voted_at timestamptz not null default now(),
  primary key (event_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Calculs (ajout seul)
-- ---------------------------------------------------------------------------
create table public.score_runs (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id),
  rule_set_id uuid not null references public.rule_sets (id),
  trigger text not null,
  triggered_by uuid references public.profiles (id),
  warnings jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table public.scores (
  id bigserial primary key,
  score_run_id uuid not null references public.score_runs (id) on delete cascade,
  season_id uuid not null,
  user_id uuid not null,
  selection_id uuid,
  event_id uuid,
  kind public.score_kind not null,
  base numeric not null default 0,
  multiplier numeric not null default 1,
  points numeric not null,
  detail jsonb not null default '{}'::jsonb
);
create index scores_run_user on public.scores (score_run_id, user_id);

create table public.ranking_snapshots (
  id bigserial primary key,
  score_run_id uuid not null references public.score_runs (id) on delete cascade,
  season_id uuid not null,
  user_id uuid not null,
  rank int not null,
  total_points numeric not null,
  death_points numeric not null,
  deaths_count int not null
);
create index ranking_snapshots_season_run on public.ranking_snapshots (season_id, score_run_id);

-- ---------------------------------------------------------------------------
-- Historique, notifications, audit
-- ---------------------------------------------------------------------------
create table public.hall_of_fame (
  id uuid primary key default gen_random_uuid(),
  year int not null,
  user_id uuid references public.profiles (id),
  player_name text not null,
  rank int not null,
  points numeric,
  note text,
  unique (year, rank, player_name)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_unread on public.notifications (user_id, read_at);

create table public.notification_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  deaths boolean not null default true,
  jokers boolean not null default true,
  points boolean not null default true,
  deadlines boolean not null default true,
  ranking boolean not null default false
);

create table public.audit_logs (
  id bigserial primary key,
  actor_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created on public.audit_logs (created_at desc);
