-- PASSO 21: busca em PDFs mais rápida e indexação inteligente
-- Só ADICIONA coisas (índice, coluna e uma tabela de controle). Nada do que você já escreveu é alterado ou apagado.
-- 1) índice de trigramas em content_fold: a busca por trecho (ILIKE '%termo%') deixa de varrer a tabela inteira
-- 2) pdf_index_files: guarda o estado de cada PDF (impressão digital, páginas, status), para reindexar só o que mudou
-- Cole no Supabase > SQL Editor > New query > Run (pode rodar mais de uma vez sem erro)
-- Rode DEPOIS do schema20.sql

create extension if not exists pg_trgm with schema extensions;

create index if not exists pdf_chunks_content_fold_trgm_idx
  on public.pdf_chunks using gin (content_fold gin_trgm_ops);

-- marca as páginas que foram lidas por OCR (PDF escaneado)
alter table public.pdf_chunks add column if not exists ocr boolean not null default false;

create table if not exists public.pdf_index_files (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  file_url text not null,
  file_name text not null,
  page_id uuid references public.pages(id) on delete cascade,
  fingerprint text,                                   -- tamanho | última modificação | etag: muda quando o arquivo é substituído
  pages int not null default 0,                       -- páginas do PDF
  pages_done int not null default 0,                  -- páginas já guardadas em pdf_chunks
  pages_with_text int not null default 0,             -- páginas com texto
  pages_ocr int not null default 0,                   -- páginas lidas por OCR
  status text not null default 'partial' check (status in ('partial', 'done', 'needs_ocr', 'failed')),
  ocr_tried boolean not null default false,           -- o OCR já foi tentado neste arquivo
  attempts int not null default 0,                    -- tentativas seguidas com erro (para não insistir à toa)
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (user_id, file_url)
);

alter table public.pdf_index_files enable row level security;

drop policy if exists "pdf_index_files: dono" on public.pdf_index_files;
create policy "pdf_index_files: dono" on public.pdf_index_files
  for all using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Aproveita o que já foi indexado: os PDFs atuais entram como "já feitos" e não são lidos de novo.
insert into public.pdf_index_files (user_id, file_url, file_name, page_id, pages, pages_done, pages_with_text, status)
select c.user_id,
       c.file_url,
       max(c.file_name),
       (array_agg(c.page_id))[1],
       max(c.page_number),
       count(*),
       count(*) filter (where c.content <> ''),
       case
         when count(*) < max(c.page_number) then 'partial'
         when count(*) filter (where c.content <> '') * 2 < max(c.page_number) then 'needs_ocr'
         else 'done'
       end
from public.pdf_chunks c
group by c.user_id, c.file_url
on conflict (user_id, file_url) do nothing;

analyze public.pdf_chunks;
