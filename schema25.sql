-- PASSO 25: "Continue de onde parou" (páginas abertas recentemente)
-- Não substitui nenhum schema anterior. Cria somente uma tabela e políticas novas.
-- Execute depois dos schemas anteriores no Supabase > SQL Editor > New query.

create table if not exists public.page_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  page_id uuid not null references public.pages(id) on delete cascade,
  last_opened_at timestamptz not null default now(),
  constraint page_visits_user_page_unique unique (user_id, page_id)
);

create index if not exists page_visits_user_recent_idx on public.page_visits(user_id, last_opened_at desc);

alter table public.page_visits enable row level security;

drop policy if exists "page_visits_owner_all" on public.page_visits;
create policy "page_visits_owner_all" on public.page_visits
for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
