# Kept — track anything. Keep going.

Kept is a private, offline-capable tracker for **anything you want to do consistently** — habits, workouts, study time, reading, projects, spending, mood. You design the trackers; Kept turns them into streaks, goals, insights and a consistency heatmap.

It runs entirely in your browser with **zero setup and no account**. Cloud sync across devices is optional.

**▶ Live demo: https://reshmitha05.github.io/SandBox/** — open it and click *Explore with sample data*.

<p align="center">
  <img src="docs/02-dashboard.png" alt="Kept dashboard with today's habits, insights, goals and heatmap" width="860">
</p>

<p align="center">
  <img src="docs/08-mobile.png" alt="Kept on a phone" width="240">
  &nbsp;&nbsp;
  <img src="docs/share-card-example.png" alt="Shareable progress card" width="560">
</p>

## Why Kept

Most trackers force you into their idea of what to track. Kept starts from the opposite end: a tracker is just *a name + the fields you care about + an optional goal*. A "Piano" tracker with *piece · minutes · hand* is as first-class as a built-in habit.

| | |
|---|---|
| **Build your own trackers** | Pick a template or start blank. Seven field types (text, long text, number with unit, choice, 1–5 rating, date, yes/no), reorder them, mark some required. |
| **Three kinds of tracker** | *Log* (custom fields, goals, streaks), *To-do list* (a plain checklist: add a task, optionally set a deadline, tick it off) and *Habits* (one tracker, many habits). Deadlines feed a “Coming up” list and an `.ics` calendar export. |
| **One tracker, many habits** | List your daily habits once, then just tick each one — from the Today screen or a weekly grid where you can also fill in earlier days. Every habit gets its own streak. |
| **Streaks that are fair** | A streak stays alive until the end of today if yesterday was logged, so checking in at 9 pm never punishes you. |
| **Goals** | “300 minutes per week”, “3 workouts per week”, “£200 per month” — daily, weekly or monthly, against counts or the sum of any number field. |
| **Insights** | Plain-language observations computed on-device: streaks, week-over-week change (like-for-like), your most active weekday, how close you are to a goal, what has gone quiet. No AI service, no data leaves your machine. |
| **Consistency heatmap** | 26 weeks at a glance, for everything or one tracker. |
| **Share your progress** | One click makes a clean picture of your streaks and week (drawn on-device, nothing uploaded) — share it or save it as a PNG. |
| **Safe to explore** | Sample data is clearly marked and removable in one click; your own trackers are never touched. |
| **Fast** | Command palette (`Ctrl/⌘ K`), keyboard shortcuts, instant search, undo on delete. |
| **Yours** | JSON backup/restore, per-tracker CSV export (formula-injection safe), `.ics` export. |
| **Accessible** | Audited with axe-core: zero WCAG 2.1 AA violations on every screen, in light and dark, across all tracker colours. Native `<dialog>` modals, labelled controls, full keyboard use, visible focus, reduced-motion support. |
| **Installable** | PWA: add to your home screen, works offline. |

## Try it

Use the live demo above, or run it yourself (from this folder):

```bash
npm install
npm run dev        # http://localhost:5173
```

Open it, pick a few templates (or **Explore with sample data**), and you're in. Nothing else to configure.

## Deploy your own

- **GitHub Pages (automatic):** this repo's workflow builds and publishes Kept on every push to `main`. One-time setup: repo **Settings → Pages → Source: GitHub Actions**.
- **Vercel / Netlify:** import the repo, set **Root Directory** to `kept`, framework **Vite**, deploy. No environment variables needed. (For a sub-path host, build with `BASE_PATH=/your-path/`.)

```bash
npm test           # unit tests for the analytics engine
npm run build      # production build in dist/ (set BASE_PATH for sub-path hosting)
```

## Optional cloud sync

By default your data lives in `localStorage` on your device. To sync across devices, bring your own [Supabase](https://supabase.com) project (free tier is plenty):

1. Run `supabase/schema.sql` in the Supabase SQL editor.
2. Copy `.env.example` to `.env.local` and fill in the project URL and anon key.
3. Restart the dev server. **Settings → Sync across devices** now offers sign-in.

Signing in never merges silently: if both the device and the account already have data, you choose which one wins. Signing out keeps a full local copy. The Supabase SDK is lazy-loaded, so it costs nothing unless sync is on.

## How it works

```
src/
  lib/        pure, DOM-free logic (dates, stats, csv, ics, templates)  ← unit-tested
  data/       storage adapters (local | cloud) + one reactive store
  ui/         modal, charts, entry form, tracker builder, command palette
  views/      onboarding, today, tracker, settings
  main.js     shell, hash router, theme, global shortcuts
tests/        node:test suite (streaks, goals, DST edge cases, CSV safety, ICS…)
```

- **Vanilla JS + Vite.** No framework: the production bundle is ~22 kB gzipped.
- **Storage adapters.** The store talks to a tiny `{ load, save, remove, subscribe }` interface. `local` and `cloud` both implement it, so the rest of the app doesn't know which one it's using.
- **Plain-string dates.** Dates are local `YYYY-MM-DD` strings, which avoids timezone drift; helpers are tested across a DST change.
- **Generic by construction.** Entry forms, list cards, CSV export and goal maths are all generated from a tracker's field definitions, so a brand-new custom tracker gets the whole UI for free.
- **Security.** All user content is HTML-escaped on render; backups are validated on import; CSV export neutralises spreadsheet formulas; Supabase rows are protected by Row Level Security.

### Data model

```jsonc
// meta
{ "settings": { "theme": "system", "weekStart": 1 },
  "trackers": [{
    "id": "…", "name": "Study sessions", "icon": "📚", "color": "#3b6fd4",
    "mode": "log",                       // "log" | "tasks" | "habits"
    "habits": [{ "id": "…", "name": "Drink water" }],   // habits mode only
    "fields": [{ "id": "minutes", "label": "Duration", "type": "number", "unit": "min" }],
    "goal": { "target": 300, "per": "week", "metric": "minutes" }   // or "count"
  }] }
// entries for one tracker
[{ "id": "…", "date": "2026-12-10", "v": { "minutes": 45 } }]          // log
[{ "id": "…", "date": "2026-12-31", "v": { "task": "Renew passport" }, "done": false }]   // task (date = optional deadline)
[{ "id": "…", "date": "2026-12-10", "h": "<habitId>", "v": {} }]           // habit tick
```

## Keyboard shortcuts

`Ctrl/⌘ K` command palette · `N` add (new entry, task or habit) · `/` search · `G` then `T` go to Today

## Roadmap

- Reminders via web push (needs a small server)
- Tracker sharing / template gallery
- Correlations between trackers (“you sleep better on workout days”)
