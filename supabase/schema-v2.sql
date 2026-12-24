-- =====================================================================
-- SSLC Buddy · schema v2  (applied 2026-12-24 to project uzbdbysrhfksbmlyggy)
-- Safe to re-run: everything is IF NOT EXISTS / guarded.
-- =====================================================================

-- 1. Sync speed ------------------------------------------------------------
-- Every pull filters on updated_at; without these indexes each sync is a
-- sequential scan of the whole table on both phones.
create index if not exists daily_tests_updated_idx   on public.daily_tests   (updated_at, id);
create index if not exists test_items_updated_idx    on public.test_items    (updated_at, id);
create index if not exists pyq_questions_updated_idx on public.pyq_questions (updated_at, id);
create index if not exists offline_pdfs_updated_idx  on public.offline_pdfs  (updated_at, id);
create index if not exists mistake_vault_updated_idx on public.mistake_vault (updated_at, id);

-- 2. Multi-page answers ----------------------------------------------------
-- One task can be several notebook pages. photo_path stays = first page so
-- older code keeps working.
alter table public.test_items add column if not exists photo_paths text[] not null default '{}';

-- 3. Student → mentor request box -----------------------------------------
create table if not exists public.requests (
  id          text primary key,
  author      text not null default 'sister',
  kind        text not null default 'question' check (kind in ('question', 'request', 'doubt', 'help')),
  body        text not null default '',
  reply       text not null default '',
  resolved    boolean not null default false,
  resolved_at timestamptz,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default now()
);
create index if not exists requests_updated_idx on public.requests (updated_at, id);

alter table public.requests enable row level security;
drop policy if exists "family all" on public.requests;
create policy "family all" on public.requests
  for all to authenticated
  using (public.is_family_member())
  with check (public.is_family_member());

-- 4. Realtime: the other phone's edits arrive in about a second ------------
do $$
declare t text;
begin
  foreach t in array array['daily_tests','test_items','pyq_questions','offline_pdfs','mistake_vault','requests']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
