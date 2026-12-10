
# Logbook

> Part of the [SandBox](../README.md) repo. This is the original single-user prototype; its general-purpose successor is [Kept](../kept/).

Personal habit & project tracker — Dashboard, Courses & BTP, Gym & Body, Brain
Training, Game Dev, Current Affairs, Singing, Skills Tried, Chores, Weekly
Review. Synced across devices via Supabase, installable as a PWA.

## Local setup

1. Create a Supabase project and run `supabase/schema.sql` in its SQL Editor.
2. Copy `.env.example` to `.env.local` and fill in your project's URL and anon key
   (Project Settings → API).
3. Install and run:

   ```bash
   npm install
   npm run dev
   ```

4. Open the local URL, sign up with an email/password (this becomes your only
   account), and start logging.

## Deploy

Push to GitHub, import the repo in Vercel (framework preset: Vite), and set
`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` as environment variables in the
Vercel project settings.

## Data model

Everything lives in one Supabase table, `logbook_data(user_id, key, value,
updated_at)`, where `key` is one of `courses`, `btp-milestones`, `daily-log`,
`dsa-log`, `gamedev-milestones`, `current-affairs-log`, `singing-log`,
`skills-log`, `chores`, `weekly-reviews`, and `value` holds that section's full
JSON payload — the same shape the original localStorage-only prototype used.
Row Level Security restricts every row to its owning user. Supabase Realtime
pushes changes to any other open session so two devices stay in sync.

## `legacy/`

Earlier Linux/embedded shell + C++ monitoring experiments that used to live at
the repo root (`embedded-system-monitor/`, `logs/`, `uptime_reader`), kept
around for reference.

