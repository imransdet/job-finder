# Personal Job Tracker

A web app that reads job postings from Google Sheets, filters and scores them against a
candidate profile using the z.ai GLM API, and presents a prioritised daily list with
client-side PDF cover-letter generation.

- **Frontend:** React + Vite, Tailwind CSS, React Query, React Router, jsPDF
- **Backend:** Node.js + Express, Google Sheets API v4, z.ai GLM API, JWT auth

---

This is the website half of [Job Finder and Tracker](../README.md). Pushing a change under
`tracker/` to `main` deploys it to Netlify through `.github/workflows/deploy-tracker.yml`.

## Project layout

```
/client   React app (Vite)        → http://localhost:5173
/server   Express API             → http://localhost:3001
```

The Vite dev server proxies `/api/*` to the backend, so no CORS config is needed in dev.

---

## Prerequisites

1. **Google Service Account** with access to the Google Sheets API.
   - Google Cloud Console → enable **Google Sheets API**.
   - Create a **Service Account** → add a **JSON key**.
   - From the JSON, you need `client_email` and `private_key`.
   - **Share the spreadsheet** with the service account `client_email` as **Editor**.
2. **z.ai API key** (for scoring + cover letters). Optional for local UI testing — the app
   degrades gracefully without it (jobs show without scores).

### Expected spreadsheet tabs

Tab names are configurable in `.env` (`SHEET_JOBS`, `SHEET_PROFILE`, `SHEET_APPLIED`).
Defaults:

| Purpose | Default tab name | Columns |
|---|---|---|
| Jobs    | `xing-raw-data-1` | Job ID, Job Title, Company, Platform, Location, Job URL, Job Description, Date Found, Match Score, Match Reasons, Mismatches, Status, Date Applied, Cover Letter, Notes, Required Skills, Skills Gap |
| Profile | `My Profile` | Label, Value |
| Applied | `Applied Log` | Job ID, Job Title, Company, Platform, Date Applied, Cover Letter Used, Outcome, Notes |

Columns are matched **by header name** (case-insensitive), so column order doesn't matter.
If the `My Profile` tab is empty, the app falls back to built-in defaults and writes them
back on first save.

---

## Setup

```bash
# 1. Backend
cd server
npm install
cp .env.example .env      # then fill in the values (see below)
npm run dev               # → http://localhost:3001

# 2. Frontend (separate terminal)
cd client
npm install
npm run dev               # → http://localhost:5173
```

### Environment variables (`server/.env`)

```
GOOGLE_SHEET_ID=1Cc6D0W6Xv9RB9E8tbosxUuqngnakqY5r270IXEWsCQ4
SHEET_JOBS=xing-raw-data-1
SHEET_PROFILE=My Profile
SHEET_APPLIED=Applied Log
GOOGLE_SERVICE_ACCOUNT_EMAIL=...@...iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
ZAI_API_KEY=...
ZAI_API_URL=https://api.z.ai/api/paas/v4/chat/completions
ZAI_MODEL=glm-4.7-flash
JWT_SECRET=some-long-random-string
APP_PASSWORD=            # leave empty for open access (dev); set to require login
PORT=3001
CLIENT_ORIGIN=http://localhost:5173
```

> **Private key:** keep it on one line, wrapped in double quotes, with literal `\n`
> escape sequences for the newlines. The server converts them back to real newlines.

---

## Smoke tests

```bash
# Health + config status
curl http://localhost:3001/api/health

# Google Sheets connection
curl http://localhost:3001/api/profile

# z.ai connection (cover letter from an inline job)
curl -X POST http://localhost:3001/api/cover-letter \
  -H 'Content-Type: application/json' \
  -d '{"job":{"title":"Senior QA Engineer","company":"Acme","location":"Berlin","description":"Playwright, TypeScript, CI/CD"}}'
```

---

## Features

- **Dashboard** — 4 metric cards, "Today's Top 5" (filtered + AI-scored), refresh + auto-refresh
  (re-scores if the last run was > 6h ago).
- **Platform tabs** (LinkedIn / Xing / StepStone) — filter bar (search, location, min-score
  slider, date, status) + paginated list (10/page, sorted by score).
- **All Jobs** — same, plus a platform filter.
- **Applied** — summary stats (total / interviews / pending / response-rate) and inline-editable
  outcome + notes per application, saved back to the Applied Log.
- **Settings** — editable candidate profile, written back to the My Profile sheet.
- **Global search** in the header across all jobs, opening a job card in a modal.
- **Cover letters** generated via z.ai, editable, exported to a single-page A4 PDF (jsPDF).

### External ingest API (add applied jobs from another system)

`POST /api/ingest/applied` lets an external system record an application. It is protected by
a static API key (`INGEST_API_KEY`), **not** the UI login, passed via the `x-api-key` header.

```bash
curl -X POST https://myjobtracker0.netlify.app/api/ingest/applied \
  -H 'Content-Type: application/json' \
  -H 'x-api-key: YOUR_INGEST_API_KEY' \
  -d '{
    "Job Title": "Senior SDET",
    "Company": "Acme GmbH",
    "Platform": "LinkedIn",
    "Date Applied": "02/06/2026"
  }'
```

- Accepts spec-cased keys (`Job Title`, `Company`, `Platform`, `Date Applied`) or
  camelCase (`title`/`jobTitle`, `company`, `platform`, `dateApplied`/`date`).
- `Job Title` and `Company` are required; `Date Applied` accepts ISO / `DD/MM/YYYY` /
  `DD.MM.YY` and defaults to today; `outcome` defaults to `Pending`.
- **Idempotent**: a repeat post of the same company + title returns `{ duplicate: true }`
  instead of adding a second row.
- Set `INGEST_API_KEY` in the server/Netlify environment to enable (returns 503 if unset).

### Top Matches feed (push from the pipeline)

The Top Matches page reads from our own backend (no public hosting / GitHub Pages needed).
The daily pipeline pushes the feed JSON to the API-key-protected ingest endpoint; the app
stores it in the `AppState` sheet and serves it at `GET /api/top-matches`.

```bash
# Pipeline step — push the generated feed (same INGEST_API_KEY as applied ingest):
curl -X POST https://myjobtracker0.netlify.app/api/ingest/top-matches \
  -H 'Content-Type: application/json' \
  -H 'x-api-key: YOUR_INGEST_API_KEY' \
  --data @top-matches.json
```

The body is the full feed shape `{ generatedAt, location, sincePeriod, count, jobs: [...] }`.
Each push replaces the previous feed. The app fetches it same-origin (no CORS).

### Already-applied cooldown (re-apply window)

The `Applied` tab merges the app's Applied Log with the imported `already-appled` history.
Imported rows (company + date only) are shown read-only with the position defaulted to
"QA Engineer (Default)" and outcome assumed "Rejected".

To avoid re-recommending jobs you've already applied to, a company is **hidden from Dashboard
matches** for a cooldown after you applied, then resurfaces (so you can re-apply):

- **No reply / pending → 60 days** (`COOLDOWN_NO_REPLY_DAYS`)
- **Rejected → 90 days** (`COOLDOWN_REJECTED_DAYS`)
- **Interview / Offer →** stays hidden (still in play)

Matching is by company name. After the window passes the company's jobs become eligible
matches again automatically.

### Daily auto-matching (3 AM scheduler)

A `node-cron` job runs **every day at 03:00 Europe/Berlin** time (configurable). On each run it:

1. Reads the Jobs sheet fresh and compares Job IDs against the last run (state persisted in
   `server/.scheduler-state.json`).
2. **Only if there are new rows**, it runs the full match/score pipeline over the new/unscored
   jobs (up to `SCHEDULER_MAX_TO_SCORE`), writing scores back to the sheet.
3. Records a summary (new rows, jobs scored, top matches) you can read via the API.

Because cron on a cloud host runs in UTC, `CRON_TIMEZONE=Europe/Berlin` ensures "3 AM" means
your local time. Configure via env: `SCHEDULER_ENABLED`, `CRON_SCHEDULE`, `CRON_TIMEZONE`,
`SCHEDULER_MAX_TO_SCORE`.

```bash
# Check scheduler status + last run summary
curl http://localhost:3001/api/scheduler

# Trigger a matching run now (doesn't wait for 3 AM)
curl -X POST http://localhost:3001/api/scheduler/run
```

> The scheduler runs inside the backend process, so the backend host must stay running
> (Railway/Render). It is independent of the Dashboard's on-demand "Refresh" and 6-hour
> auto-refresh, which only run while someone has the app open.

### Scoring pipeline (`GET /api/jobs/top5`)

1. Pre-filters: drop jobs already in Applied Log, jobs with status Applied/Ignored,
   German-language-requirement jobs, non-QA titles, and duplicates (by ID / Title+Company / URL).
2. Sends each unscored job to z.ai (sequential, 2s apart, capped per run for the time budget).
3. Persists scores back to the Jobs sheet, sorts descending, returns the top 5.

---

## API

```
GET  /api/health            config status (no secrets)
POST /api/login             { password } → { token }
GET  /api/jobs              all jobs (cached 5 min, stale-on-error)
GET  /api/jobs/top5         filter + score → today's top 5
GET  /api/jobs/:id          single job
POST /api/jobs/:id/apply    write to Applied Log + mark Applied
POST /api/jobs/:id/ignore   mark job Ignored
POST /api/cover-letter      generate cover letter via z.ai
GET  /api/profile           candidate profile (sheet → defaults)
PUT  /api/profile           update profile
GET  /api/applied           all Applied Log entries
PUT  /api/applied/:id       update outcome / notes
GET  /api/scheduler         daily-matching status + last run summary
POST /api/scheduler/run     trigger a matching run now
```

Auth is **open** when `APP_PASSWORD` is empty (dev). Set it to require a password; the client
shows a login screen and sends a JWT bearer token on every request.

---

## Error handling

- Google Sheets read failure → serves last cached data with a "showing cached data" banner.
- z.ai unavailable → jobs render without fresh scores plus a "Scoring unavailable" notice.
- Cover-letter failure → error shown in the modal with a Retry button.

---

## Deployment

- **Frontend → Vercel:** root `client/`, build `npm run build`, output `dist`. `vercel.json`
  rewrites all routes to `index.html` for SPA routing. Point the app at the backend either by
  hosting both behind the same domain or adding a Vite proxy / `VITE_API_BASE` (current build
  uses a relative `/api` path).
- **Backend → Railway / Render:** root `server/`, start `npm start`, set all env vars,
  and set `CLIENT_ORIGIN` to the deployed frontend URL.
```
