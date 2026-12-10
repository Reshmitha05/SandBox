# SandBox

A home for my small projects. Each lives in its own folder with its own `package.json`, README and deploy settings.

| Project | What it is | Status |
|---|---|---|
| [**Kept**](kept/) | Track anything. Build your own trackers, see streaks, goals and insights — private by default. | Live demo:  https://reshmitha05.github.io/SandBox/ |
| [**Logbook**](logbook/) | My original single-user habit & project tracker (Supabase-synced PWA). The prototype Kept grew out of. | Website: https://portfolio-dusky-five-24.vercel.app |
| [`legacy/`](legacy/) | Early Linux / embedded shell + C++ monitoring experiments. | Reference only |

[![CI](https://github.com/Reshmitha05/SandBox/actions/workflows/ci.yml/badge.svg)](https://github.com/Reshmitha05/SandBox/actions/workflows/ci.yml)

## Run a project

```bash
cd kept          # or: cd logbook
npm install
npm run dev
```

## Deploying

- **Kept → GitHub Pages** is automated: every push to `main` that touches `kept/` runs the tests, builds, and publishes (see `.github/workflows/pages.yml`).
  One-time setup: **Settings → Pages → Source: GitHub Actions**.
- **Kept or Logbook → Vercel / Netlify:** import this repo and set the **Root Directory** to `kept` (or `logbook`). Framework preset: Vite. Each project is a separate deployment from the same repo.
