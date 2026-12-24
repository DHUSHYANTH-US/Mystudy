-- =====================================================================
-- SSLC Buddy · Supabase schema (run once in SQL Editor, or via migration)
-- Two-person app: any signed-in member of the family (has a profiles row)
-- can read/write. All dates are IST calendar dates (YYYY-MM-DD).
-- =====================================================================

create extension if not exists pgcrypto;

-- 1. profiles -------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  role         text not null check (role in ('sister', 'mentor')),
  display_name text not null default '',
  updated_at   timestamptz not null default now()
);

-- 2. daily_tests (one row per IST day; id = 'YYYY-MM-DD') -----------------
create table if not exists public.daily_tests (
  id          text primary key,
  date        date not null unique,
  day_type    text not null default 'normal' check (day_type in ('normal', 'rest_day', 'bonus_revision')),
  deleted     boolean not null default false,
  updated_at  timestamptz not null default now()
);

-- 3. test_items (Q1–Q4 + bonus B1–B3 per day) ----------------------------
create table if not exists public.test_items (
  id              text primary key,
  date            date not null,
  slot            text not null check (slot in ('Q1', 'Q2', 'Q3', 'Q4', 'B1', 'B2', 'B3')),
  subject         text not null,
  chapter         text not null default '',
  prompt          text not null default '',
  max_marks       int  not null check (max_marks in (2, 5, 8)),
  tag             text not null default 'none',
  tag_ref         text not null default '',
  photo_path      text,                       -- storage path in bucket "answers"
  submitted_at    timestamptz,
  skip_reason     text,
  skip_at         timestamptz,
  grace_deadline  timestamptz,                -- 08:00 IST next day for "need morning time"
  redo            boolean not null default false,
  score           int,
  feedback        text[] not null default '{}',
  comment         text not null default '',
  approved        boolean not null default false,
  reactions       text not null default '',
  deleted         boolean not null default false,
  updated_at      timestamptz not null default now(),
  constraint score_within_max check (score is null or (score >= 0 and score <= max_marks))
);
create index if not exists test_items_date_idx on public.test_items (date);

-- 4. pyq_questions ------------------------------------------------------
create table if not exists public.pyq_questions (
  id            text primary key,
  subject       text not null,
  exam_tag      text not null default 'Public Exam',
  year          int  not null,
  tier          int  not null check (tier in (2, 5, 8)),
  chapter       text not null default '',
  text          text not null,
  pdf_id        text,
  practice_date date,
  deleted       boolean not null default false,
  updated_at    timestamptz not null default now()
);

-- 5. offline_pdfs (metadata; the file lives in Storage bucket "pyq-pdfs") -
create table if not exists public.offline_pdfs (
  id           text primary key,
  name         text not null,
  subject      text not null,
  exam_tag     text not null default 'Public Exam',
  year         int  not null,
  tier         int  not null check (tier in (2, 5, 8)),
  size         bigint not null default 0,
  storage_path text,
  deleted      boolean not null default false,
  updated_at   timestamptz not null default now()
);

-- 6. mistake_vault (1-3-7 spaced revision) ------------------------------
create table if not exists public.mistake_vault (
  id          text primary key,
  item_id     text not null,
  date        date not null,
  subject     text not null,
  chapter     text not null default '',
  prompt      text not null default '',
  max_marks   int  not null check (max_marks in (2, 5, 8)),
  score       int,
  reasons     text[] not null default '{}',
  stage       int  not null default 0 check (stage between 0 and 3),
  due_date    date not null,
  resolved    boolean not null default false,
  deleted     boolean not null default false,
  updated_at  timestamptz not null default now()
);

-- =====================================================================
-- Row Level Security: only the two family members
-- =====================================================================
create or replace function public.is_family_member()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid());
$$;

alter table public.profiles       enable row level security;
alter table public.daily_tests    enable row level security;
alter table public.test_items     enable row level security;
alter table public.pyq_questions  enable row level security;
alter table public.offline_pdfs   enable row level security;
alter table public.mistake_vault  enable row level security;

drop policy if exists "profiles read family" on public.profiles;
create policy "profiles read family" on public.profiles for select to authenticated using (public.is_family_member());
drop policy if exists "profiles insert self" on public.profiles;
create policy "profiles insert self" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update self" on public.profiles;
create policy "profiles update self" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['daily_tests','test_items','pyq_questions','offline_pdfs','mistake_vault'] loop
    execute format('drop policy if exists "family all" on public.%I', t);
    execute format('create policy "family all" on public.%I for all to authenticated using (public.is_family_member()) with check (public.is_family_member())', t);
  end loop;
end $$;

-- =====================================================================
-- Storage: private buckets for answer photos and PYQ PDFs
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('answers', 'answers', false), ('pyq-pdfs', 'pyq-pdfs', false)
on conflict (id) do nothing;

drop policy if exists "family storage" on storage.objects;
create policy "family storage" on storage.objects for all to authenticated
  using (bucket_id in ('answers', 'pyq-pdfs') and public.is_family_member())
  with check (bucket_id in ('answers', 'pyq-pdfs') and public.is_family_member());
