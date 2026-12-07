-- Optional account-owned memory backups. Apply once in the Supabase SQL editor.
-- Never put a service-role key in NOVA's browser configuration.
create table if not exists public.personal_memory_backups (
  user_id uuid primary key references auth.users(id) on delete cascade,
  notes jsonb not null default '[]'::jsonb,
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now(),
  constraint memory_notes_array check (jsonb_typeof(notes) = 'array'),
  constraint memory_notes_count check (jsonb_array_length(notes) <= 200),
  constraint memory_notes_size check (octet_length(notes::text) <= 250000)
);
alter table public.personal_memory_backups enable row level security;
revoke all on public.personal_memory_backups from anon, public;
grant select, insert, update, delete on public.personal_memory_backups to authenticated;
drop policy if exists "Only owner reads memory backup" on public.personal_memory_backups;
create policy "Only owner reads memory backup" on public.personal_memory_backups for select to authenticated
using ((select auth.uid()) = user_id);
drop policy if exists "Only owner inserts memory backup" on public.personal_memory_backups;
create policy "Only owner inserts memory backup" on public.personal_memory_backups for insert to authenticated
with check ((select auth.uid()) = user_id);
drop policy if exists "Only owner updates memory backup" on public.personal_memory_backups;
create policy "Only owner updates memory backup" on public.personal_memory_backups for update to authenticated
using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Only owner deletes memory backup" on public.personal_memory_backups;
create policy "Only owner deletes memory backup" on public.personal_memory_backups for delete to authenticated
using ((select auth.uid()) = user_id);
