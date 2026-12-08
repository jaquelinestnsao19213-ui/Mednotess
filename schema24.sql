-- PASSO 24: hábitos, registros de consistência e metas pessoais
-- Não substitui nenhum schema anterior. Cria somente tabelas e políticas novas.
-- Execute depois dos schemas anteriores no Supabase > SQL Editor > New query.

create table if not exists public.study_habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 120),
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly')),
  target_per_week integer not null default 7 check (target_per_week between 1 and 7),
  position integer not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.study_habit_entries (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.study_habits(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  completed_on date not null,
  created_at timestamptz not null default now(),
  constraint study_habit_entries_habit_day_unique unique (habit_id, completed_on)
);

create table if not exists public.study_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 160),
  description text,
  due_date date,
  progress integer not null default 0 check (progress between 0 and 100),
  status text not null default 'active' check (status in ('active', 'completed', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists study_habits_user_idx on public.study_habits(user_id, archived, position);
create index if not exists study_habit_entries_user_date_idx on public.study_habit_entries(user_id, completed_on);
create index if not exists study_goals_user_status_idx on public.study_goals(user_id, status, due_date);

alter table public.study_habits enable row level security;
alter table public.study_habit_entries enable row level security;
alter table public.study_goals enable row level security;

drop policy if exists "study_habits_owner_all" on public.study_habits;
create policy "study_habits_owner_all" on public.study_habits
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "study_habit_entries_owner_all" on public.study_habit_entries;
create policy "study_habit_entries_owner_all" on public.study_habit_entries
for all using (
  auth.uid() = user_id and exists (
    select 1 from public.study_habits h where h.id = habit_id and h.user_id = auth.uid()
  )
) with check (
  auth.uid() = user_id and exists (
    select 1 from public.study_habits h where h.id = habit_id and h.user_id = auth.uid()
  )
);

drop policy if exists "study_goals_owner_all" on public.study_goals;
create policy "study_goals_owner_all" on public.study_goals
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
