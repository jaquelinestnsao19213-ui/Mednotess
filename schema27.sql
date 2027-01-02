create table if not exists public.doubts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  page_id uuid not null references public.pages(id) on delete cascade,
  text text not null,
  step int not null default 0,
  due_at timestamptz not null,
  done boolean not null default false,
  primary key (user_id, key)
);
alter table public.doubts enable row level security;
drop policy if exists "doubts_own" on public.doubts;
create policy "doubts_own" on public.doubts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
