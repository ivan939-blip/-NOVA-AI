-- Run this once in Supabase SQL Editor. Every policy restricts data to its owner.
create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('image', 'video')),
  prompt text not null check (char_length(prompt) <= 8000),
  created_at timestamptz not null default now()
);

alter table public.library_items enable row level security;

drop policy if exists "Users manage their own library" on public.library_items;

create policy "Users manage their own library"
on public.library_items for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- Optional personal memory backup, one private row per signed-in account.
create table if not exists public.personal_memory_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  backup jsonb not null check (
    jsonb_typeof(backup) = 'object' and
    backup->>'format' = 'nova-personal-memory' and
    backup->>'version' = '1' and
    octet_length(backup::text) <= 100000
  ),
  updated_at timestamptz not null default now()
);
alter table public.personal_memory_backups enable row level security;
revoke all on public.personal_memory_backups from anon;
grant select, insert, update, delete on public.personal_memory_backups to authenticated;
drop policy if exists "Users manage their own memory backup" on public.personal_memory_backups;
create policy "Users manage their own memory backup"
on public.personal_memory_backups for all to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);
