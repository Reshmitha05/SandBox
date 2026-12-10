-- Run this once in the Supabase SQL Editor (Project > SQL Editor > New query).
-- One table holds every section's data, keyed by the same names the app already
-- uses in browser storage: courses, btp-milestones, daily-log, dsa-log,
-- gamedev-milestones, current-affairs-log, singing-log, skills-log, chores,
-- weekly-reviews. Each row is one (user, key) pair with the section's full
-- JSON payload in `value`.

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

create policy "select own rows"
  on public.logbook_data for select
  using (auth.uid() = user_id);

create policy "insert own rows"
  on public.logbook_data for insert
  with check (auth.uid() = user_id);

create policy "update own rows"
  on public.logbook_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "delete own rows"
  on public.logbook_data for delete
  using (auth.uid() = user_id);

-- Enable Realtime so a save on one device pushes live to other devices.
alter publication supabase_realtime add table public.logbook_data;
