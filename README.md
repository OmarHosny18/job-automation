# Job Hunt Automation

A personal, local-only job-hunt tool. It fetches junior software jobs in Egypt from public job APIs, filters and scores them against your own rules, tracks every application, and sends application emails through your Gmail, but only after you approve each one.

No AI and no scraping of sites that forbid it. Everything runs on your machine.

| Job list | Job page | Dropped jobs |
|---|---|---|
| ![Job list: scored jobs with matched skills and status](docs/screenshots/jobs.png) | ![Job page: checks before sending and the email draft with preview](docs/screenshots/job-page.png) | ![Dropped tab: every dropped job with its reason](docs/screenshots/dropped.png) |

## Features

- **Fetch jobs** from [JSearch](https://rapidapi.com/letscrape-6bRBa3QguO5/api/jsearch) (Google for Jobs, which covers Wuzzuf, LinkedIn Egypt, Tanqeeb and more) and from the public Lever and Ashby boards of companies with an office in Egypt. You can also paste any job by hand.
- **Filter by the description, not just the title.** A job is dropped if it:
  - asks for more years than you allow (a range like "2–4 years" counts by its top number)
  - has a senior, manager or intern title
  - isn't in Egypt
  - requires a language other than English or Arabic
  - matches none of your skills
- **Score and rank** the jobs that remain: +1 for each of your skills, a bonus for a relevant title or junior wording, a penalty when years aren't stated.
- **Dropped tab**: see every dropped job and the reason, and use "Keep anyway" for near-misses.
- **Rolling API budget**: each source has a cap over a moving time window. JSearch gets 200 requests per rolling 30 days (a fetch uses 4, about 40 jobs), with a live "N/200" counter. The company boards get 6 fetches a day.
- **Track status** for each job: new, saved, applied, replied or rejected.
- **Email applications through Gmail**: drafts come from your template, your CV is attached, and nothing is sent until you confirm it. There's a daily send limit.
- **Replies and follow-ups**: detects replies in the Gmail thread and reminds you to follow up after a set number of days.
- **Settings page**: edit your skills, max years, job age, extra title words to drop, your profile and the email template.

## Tech stack

Next.js 16 (App Router, TypeScript) · React 19 · PostgreSQL 17 in Docker · [postgres.js](https://github.com/porsager/postgres) with plain parameterized SQL. No other runtime dependencies.

## Getting started

**Requirements:** Node.js 22+, Docker Desktop, and optionally a RapidAPI key (JSearch) and a Google Cloud OAuth client (Gmail).

```bash
git clone https://github.com/OmarHosny18/job-automation.git
cd job-automation
npm install
cp .env.example .env      # then fill in the values (see below)
docker compose up -d      # Postgres on 127.0.0.1:5433; the schema is applied on first start
npm run dev               # http://localhost:3001
```

### Configuration (`.env`)

| Variable | What it's for |
|---|---|
| `POSTGRES_*`, `DATABASE_URL` | Local database (choose your own password) |
| `JSEARCH_API_KEY` | RapidAPI key for JSearch. The free plan is 200 requests a month; leave empty to skip JSearch |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Gmail OAuth client (see below) |
| `TOKEN_ENC_KEY` | Encrypts the stored Gmail token. Generate it with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `CV_PATH` | Absolute path to your CV (PDF, max 5 MB) |
| `DAILY_SEND_CAP` | Max emails per 24 hours (default 10) |

### Gmail setup (optional)

1. In Google Cloud, create a project and enable the **Gmail API**.
2. On the OAuth consent screen, choose **External** and keep it in **Testing**. Add yourself as a test user, and add the scopes `gmail.send` and `gmail.metadata`.
3. Create an OAuth client of type **Web application**, with the redirect URI `http://localhost:3001/api/google/callback`.
4. Put the client ID and secret in `.env`, open any job in the app, and click **Connect Gmail**.

The app runs on the fixed port **3001** because the OAuth redirect address depends on it.

## Scripts

| Command | Does |
|---|---|
| `npm run dev` | Dev server on 127.0.0.1:3001 |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript check |
| `npm run check` | Matching rules, settings validation and source mappers |
| `npx tsx scripts/check-phase2.ts` | Source adapters and paste parser |
| `npx tsx scripts/check-phase4.ts` | Email template, message format, encryption and send limit |
| `npx tsx scripts/check-phase5.ts` | Reply detection and follow-up headers |
| `npm run db:schema` | Re-apply `db/schema.sql` (safe to run again) |

## Project structure

```
app/          pages (job list, settings, job detail), server actions, Gmail OAuth routes
lib/          matching rules, sources, refresh, settings, Gmail, email, replies
lib/sources/  one adapter per job source (JSearch, Lever, Ashby)
db/           schema.sql
data/         companies.json (company job boards to poll)
scripts/      runnable self-checks
docs/         PROGRESS.md (status and decisions), ARCHITECTURE.md (how it works)
```

## Notes

- **Single user, local only.** It binds to 127.0.0.1 and has no login. Don't deploy it as is.
- **Respect each source's terms.** The app uses public APIs and reads at most a few public Wuzzuf job pages per fetch for the "Experience Needed" field. It never automates LinkedIn.
- The rules target junior roles in Egypt by default. To aim elsewhere, change the location rule in `lib/match.ts`, the searches in `lib/sources/jsearch.ts`, and the companies in `data/companies.json`.
