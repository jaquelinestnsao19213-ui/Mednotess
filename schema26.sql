-- PASSO 26: pastas e subpastas em "Disciplinas e cadernos"
-- Cria só tabelas novas. Execute no Supabase > SQL Editor > New query.

create table if not exists public.library_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  parent_id uuid references public.library_folders(id) on delete set null,
  name text not null,
  color text not null default '#123c39',
  created_at timestamptz not null default now()
);

create table if not exists public.library_placements (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  page_id uuid not null references public.pages(id) on delete cascade,
  folder_id uuid not null references public.library_folders(id) on delete cascade,
  primary key (user_id, page_id)
);

alter table public.library_folders enable row level security;
alter table public.library_placements enable row level security;

drop policy if exists "library_folders_owner" on public.library_folders;
create policy "library_folders_owner" on public.library_folders
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "library_placements_owner" on public.library_placements;
create policy "library_placements_owner" on public.library_placements
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
