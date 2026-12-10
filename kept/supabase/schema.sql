-- Optional cloud sync for Kept. Run in the Supabase SQL Editor (safe to re-run;
-- if you already have the Logbook table in this project you can skip it).
--
-- The app is local-first and works without any of this. If you enable sync, one
-- row per (user, key) stores JSON:
--   key = 'meta'        -> tracker definitions + settings
--   key = 'e:<id>'      -> the entries of the tracker with that id
-- Row Level Security guarantees the public anon key can only ever touch the
-- signed-in user's own rows.

create table if not exists public.logbook_data (
  user_id    uuid not null references auth.users(id) on delete cascade,
  key        text not null,
  value      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Row Level Security: even though this is a single-user app, this ensures the
-- anon key (which is public in the deployed frontend) can only ever read or
-- write rows belonging to the signed-in user.
alter table public.logbook_data enable row level security;

-- Newer Supabase projects don't give the API roles access to new tables by
-- default, so grant it explicitly. Only signed-in users get access; RLS below
-- still limits each user to their own rows.
grant select, insert, update, delete on public.logbook_data to authenticated;

drop policy if exists "select own rows" on public.logbook_data;
create policy "select own rows"
  on public.logbook_data for select
  using (auth.uid() = user_id);

drop policy if exists "insert own rows" on public.logbook_data;
create policy "insert own rows"
  on public.logbook_data for insert
  with check (auth.uid() = user_id);

drop policy if exists "update own rows" on public.logbook_data;
create policy "update own rows"
  on public.logbook_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "delete own rows" on public.logbook_data;
create policy "delete own rows"
  on public.logbook_data for delete
  using (auth.uid() = user_id);

-- Enable Realtime so a save on one device pushes live to other devices.
do $$ begin
  alter publication supabase_realtime add table public.logbook_data;
exception when duplicate_object then null;
end $$;
