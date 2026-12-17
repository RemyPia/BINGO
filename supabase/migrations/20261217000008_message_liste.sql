-- Message du joueur aux admins, écrit au moment de soumettre sa liste (ex. « Nepo baby : … »).
-- Table à part : season_participants est lisible par tous les joueurs, ce message ne l'est que par
-- son auteur et les admins. Il part avec la participation (cascade).
create table public.list_messages (
  season_id uuid not null,
  user_id uuid not null,
  message text not null check (char_length(message) between 1 and 500),
  updated_at timestamptz not null default now(),
  primary key (season_id, user_id),
  foreign key (season_id, user_id) references public.season_participants (season_id, user_id) on delete cascade
);
alter table public.list_messages enable row level security;

create policy list_messages_read on public.list_messages for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
-- Comme les candidats : modifiable tant que la liste n'est pas soumise
create policy list_messages_edit_own on public.list_messages for all to authenticated
  using (
    user_id = auth.uid() and exists (
      select 1 from public.season_participants sp
      where sp.season_id = list_messages.season_id and sp.user_id = auth.uid()
        and sp.list_status in ('draft', 'refused')
    )
  )
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.season_participants sp
      where sp.season_id = list_messages.season_id and sp.user_id = auth.uid()
        and sp.list_status in ('draft', 'refused')
    )
  );

revoke all on public.list_messages from anon;
grant select, insert, update, delete on public.list_messages to authenticated;
