# Progress

## 1. What we are building and why
- **Goal:** help the user (2025 CS grad, junior backend/full-stack: Go, Node, Django, Postgres, React/Next.js, Docker, AWS; Cairo, Egypt) find and apply to matching jobs faster.
- **Audience:** the user only. Runs locally (http://localhost:3001). **Egypt jobs only** (since 2026-12-12).
- **Hard rules:** legal sources only (no scraping LinkedIn/Wuzzuf); nothing is emailed without the user approving that exact email; daily send cap; no AI.
- **In scope:** fetch → filter/score → list → track status → email draft/approve/send → reply detection + follow-up reminders. All 5 phases built.
- **Out of scope:** auto-apply on job sites, AI scoring, multi-user, hosting (for now).

## 1a. Decisions (all 2026-12-12)
- Stack Next.js + Postgres · one codebase. Local only, Postgres in Docker, no auth. Plain SQL with postgres.js.
- Email via Gmail API, user approves each send; scopes `gmail.send` + `gmail.metadata` (reply detection later). No AI: templates + keyword rules.
- Sources (current): JSearch, Lever/Ashby boards of the 5 Egypt companies, manual paste. (Remotive, Arbeitnow and the 15 worldwide boards were removed by the Egypt-only decision below.)
- Matching on **job description**; title helps but doesn't decide: relevant title (software/backend/full-stack/frontend/web developer, application/IT/technical support) **+3**; a job needs ≥1 matching skill OR a relevant title (see Egypt-only block below).
- Drop titles with senior/sr/lead/staff/principal/manager/director/head of/architect/intern (+ user's extra words from Settings).
- Years: a range counts by its **top** and must be ≤ max (default 2): "0–2", "2+" kept; "1–3", "2–4" dropped. Several mentions → the **largest**, skipping lines marked plus/bonus/preferred/nice to have. Unstated → kept, −2.
- Location: see Egypt-only decision below (the original worldwide-remote rule is superseded). Full-time + contract only (no part-time, no internships). English/Arabic; drop jobs requiring German/French/etc. No salary filter. Max age 30 days.
- Score = +1 per skill, +3 relevant title, +3 junior wording, −2 years unstated. Default list min score 1.
- JSearch titles rotate: software engineer → backend developer → full stack developer → frontend developer → application support engineer; no `job_requirements` filter · live tests: OR queries return fewer jobs; the filter returns 0 for Egypt.
- Pasted jobs are always saved (rules only warn). Re-score never deletes.
- App port fixed at **3001** (3000 is used by another local app; OAuth redirect depends on it). Postgres host port **5433** (5432 used by another project's container).
- 2026-12-12 (later) · **Egypt only**: keep jobs in Egypt (on-site/hybrid, or remote with an Egypt location); worldwide/EMEA remote dropped · user: "make sure all jobs are in Egypt". Replaces the earlier remote-worldwide rule.
- 2026-12-12 · Non-Egypt sources turned off: Remotive + Arbeitnow removed, `data/companies.json` keeps only the 5 Egypt companies (Greenhouse not registered: no Egypt company uses it).
- 2026-12-12 · JSearch: 2 Egypt queries per run with different rotating titles (`<A> jobs in Cairo, Egypt` + `<B> jobs in Egypt`) · "via linkedin/wuzzuf" returned 0 for Egypt; plain Egypt queries already include Wuzzuf/LinkedIn Egypt.
- 2026-12-12 · Drop jobs with 0 matching skills unless the title is a dev/support role (replaces the unrelated-title list). Titles/company/location are HTML-decoded (`cleanJob`).
- 2026-12-13 · JSearch: monthly budget instead of 3 runs/day — 200 requests per rolling 30 days (100 runs), fetch any time, usage shown as N/200 · user: "keep a count, make it out of 200". JSearch is skipped (not logged) when no key is set.
- 2026-12-13 · JSearch fetches 2 pages per search (4 requests, ~40 jobs; 50 fetches/30 days), 30 s timeout, one failed search keeps the other's jobs · each fetch saw only ~20 jobs and requests timed out at 10 s.
- 2026-12-13 · "several/multiple/many/numerous/extensive years" near an experience word counts as 3 years (dropped); JSearch `job_highlights.Qualifications` appended to the description (empty for most Egypt jobs) · Peznet "Support Engineer" (Wuzzuf: 3–10 years) slipped through because JSearch's text only said "several years".
- 2026-12-13 · Read Wuzzuf's structured "Experience Needed" (`workExperienceYears` in the page state) for JSearch jobs that passed the rules and have a Wuzzuf link (main or apply option): max 5 pages/fetch, 1 s apart; the Wuzzuf range (top) overrides the description; career level not used · user wants site job-details, not only description. Wuzzuf terms: personal, non-commercial, informational use; no explicit scraping clause but a catch-all; robots.txt allows /jobs/p/, blocks named scrapers/AI bots. Never LinkedIn. JSearch Job Details tested: fields appear derived from the description (years null when text has none) → not used.
- 2026-12-13 · "Dropped" tab: every dropped job saved with its reason in `dropped_jobs` (kept **forever**), counts per reason, "Keep anyway" moves one into jobs · user: results felt too thin; see what the rules remove. First run: 30 fetched, 3 kept; drops = 10 senior title, 13 too many years (7 of them exactly 3), 3 not in Egypt, 1 no skills.
- Work split across parallel sessions with strict file ownership; email template editor lives in Settings (tab); job page links to it.
- Gmail sender = user's **personal Gmail**. Google Cloud project `<project-id>` (no organization), consent screen External + **Testing** (never publish: restricted scope), user is the only test user.
- 2026-12-12 · Phase 5: reply check by rail "Check replies" button + automatically when a job page opens (≤ once/10 min per thread); a reply = thread message without SENT/DRAFT label (bounces ignored); job → Replied only from Applied. Follow-up = built-in text edited per draft, same Gmail thread, no CV; reminder after N days (Settings, default 7).

## 2. Snapshot
| Area | Status |
|---|---|
| Phase 1 fetch/filter/list | ✅ |
| Phase 2 extra sources + paste | ✅ (JSearch live in-app 2026-12-12) |
| Phase 3 status + settings | ✅ |
| Phase 4 Gmail draft/approve/send | ✅ live-verified 2026-12-12 (connect + real send with CV received) |
| UI redesign | ✅ (job list, sources, how-it-works, settings tabs, job page) |
| Phase 5 reply detection + follow-ups | ✅ live-verified 2026-12-12 (in-thread follow-up sent; reply from recipient account detected → Replied) |
| Egypt-only switch | ✅ `bc1a54c`; live fetches run 2026-12-13 |
| JSearch monthly budget + Wuzzuf details + stricter years | ✅ `cc29bb3` |
| Dropped tab + Keep anyway | ✅ `b9abaed`, tested live (30 fetched → 3 kept, 27 dropped saved) |
- Git: only branch `main`, head `b9abaed` (Dropped tab) ← `cc29bb3` ← `fb1edbf` ← `bc1a54c` (Egypt-only) ← `29661c3` (phase 5) ← … ← `55280fc` (initial). No remote, nothing pushed. Branch per feature, fast-forward merges.
- Checks (2026-12-13): `npm run check` ✅, `npx tsx scripts/check-phase2.ts` ✅, `npx tsx scripts/check-phase4.ts` ✅, `npx tsx scripts/check-phase5.ts` ✅, `npx tsc --noEmit` ✅, `npx next build` ✅.
- Run: `docker compose up -d` → `npm run dev` → http://localhost:3001.

## 3. Feature status
- **Fetch:** ✅ "Fetch new jobs" runs all sources in parallel with per-source rolling limits; results + last run per source shown; JSearch usage shown as N/200 in the sidebar. Manual only (no scheduler).
- **JSearch:** ✅ `/search-v2`; 2 Egypt searches × 2 pages = 4 requests, ~30–40 jobs per fetch; 30 s timeout; budget 200 requests / rolling 30 days (50 fetches). Results via Wuzzuf, LinkedIn Egypt, Tanqeeb, Naukrigulf, Dr.Job, company sites; most are senior → 0–3 kept per fetch.
- **Wuzzuf details:** ✅ for kept JSearch jobs with a Wuzzuf link, reads `workExperienceYears` from the page (≤5/fetch); parser verified on a real page ("5 To 10" → 10). Not yet seen on a live fetch (no kept job had a Wuzzuf link yet).
- **Dropped tab:** ✅ every dropped job saved with reason (forever), reason counts/filters, Keep anyway; tested live.
- **Company boards:** ✅ 5 Egypt companies (Thndr, Chatbase on Ashby; Klivvr, Bosta, eConstruct on Lever); mostly mid/senior roles.
- **Removed 2026-12-12:** Remotive, Arbeitnow, 15 worldwide boards (code in git history before `bc1a54c`).
- **Paste a job:** ✅ tested in browser.
- **Matching rules:** ✅ Egypt-only + 0-skill drop covered by `scripts/check.ts`; tunables editable in Settings. Titles/company/location HTML-decoded at fetch (`cleanJob`).
- **Status tracking:** ✅ status menu per job (saves on change), status filter (default hides rejected). Tested in browser.
- **Settings:** ✅ rules (chips editor), profile, email template tabs; save + re-score tested in browser. Profile still empty.
- **Email (phase 4):** ✅ Gmail connected (encrypted refresh token in `google_auth`); real send from job page with CV attachment received in inbox; emails rows get `gmail_message_id`/`gmail_thread_id`. Offline checks cover template/MIME/encryption/cap.
- **Replies + follow-ups (phase 5):** ✅ "Check replies" (rail) + auto check on job page; Follow up badge/filter after N days; follow-up draft → confirm → send in the same thread. Limits: a reply in a new thread isn't detected; jobs applied on the posting (no email) get no reminder.
- 🔍 Google "Testing" mode 7-day refresh-token expiry: not confirmed in docs (Reconnect button exists).
- 🔍 Gmail JSON `raw` send size limit undocumented (5 MB CV ≈ 9 MB encoded; upload endpoint allows 35 MB).

## 5. Next up
1. **User:** fill Settings → profile (still empty → emails lack name/links).
2. **User:** review Dropped → "Asks for too many years" (first run: 7 of 13 asked exactly 3). If they look applicable, set Settings → Max years asked = 3 (no code needed; affects future fetches; use Keep anyway for existing ones).
3. Offered, not chosen (2026-12-13): read Wuzzuf/LinkedIn **job alert emails** (needs `gmail.readonly`, reconnect) — best legitimate way to get more Egypt junior jobs; loosen years rule; JSearch paid plan ($25/mo, 10k requests).
4. JSearch quota ≈ 175/200 real (179 before the 2026-12-13 fetch; app counter only counts app fetches, and counts older 2-request runs as 4).
5. Cleanups (flagged, not done): `rescoreAll` re-reads years from the description (resets a Wuzzuf-derived `years_required`); move `pollBoards`/`toDate`/`isHttp` from `greenhouse.ts` to `lib/util.ts`; `app/format.ts` `SOURCE_LABEL` lists removed sources (harmless); "vice president"/"VP" title (user can add via Settings); ESLint not set up; Next 16 auto-generates `AGENTS.md`; optional address-typo warning in the draft editor.
6. Separate idea (not this repo): MENA freelance-project finder + AI proposals, brief given in chat 2026-12-13; start it in a new folder.

**Verified facts (2026-12-12):**
- (Removed source, for reference) Remotive: `GET https://remotive.com/api/remote-jobs?category=<slug>`, no key; free API returns only ~12 jobs/request (12 total unfiltered); ≤4 requests/day advised, >2/min blocked; jobs delayed 24h; must link to Remotive URL + credit Remotive. Slugs used: software-development, information-technology, devops.
- (Removed source, for reference) Arbeitnow: `GET https://www.arbeitnow.com/api/job-board-api`, no key, 300/page via `links.next`, mostly German jobs; commercial use needs a fee.
- JSearch (OpenWeb Ninja on RapidAPI, Basic plan, API v5): `GET https://jsearch.p.rapidapi.com/search-v2` (`/search` returns 404 since 2026-12-12), headers `X-RapidAPI-Key`, `X-RapidAPI-Host: jsearch.p.rapidapi.com`. **200 requests/month hard limit**, 1 page (≤10 jobs) = 1 request. Must set `country=eg` for Egypt. Egypt results often lack city/date/type. No email field. Quota ≈ 175/200 on 2026-12-13 (resets ~2027-01-12). Tests 2026-12-12: `… via wuzzuf` / `… via linkedin` with `country=eg` → 0 jobs; `backend developer jobs in Egypt` → 10 with or without `date_posted=month` + `employment_types`.
- JSearch Job Details (`GET /job-details?job_id=&country=eg`, 1 request/job): returns extra fields (`seniority_level`, `required_experience_years`, `required_technologies`, `work_arrangement`…), but years were null for a job whose text has none → fields look derived from the description; not used.
- Wuzzuf: terms at https://wuzzuf.net/policies (personal, non-commercial, informational use; no explicit scraping clause; catch-all "any use not expressly granted is prohibited"); robots.txt allows `/jobs/p/` for `*`, blocks named scrapers/AI bots. Job pages embed `"workExperienceYears":{"min":N,"max":M}` (first occurrence = the page's job). `sitemap-job-1.xml` lists ~4,950 job pages (not used).
- Greenhouse `boards-api.greenhouse.io/v1/boards/{id}/jobs?content=true` (content double-encoded); Lever `api.lever.co/v0/postings/{site}?mode=json` (ids case-sensitive, EU host not added); Ashby `api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true`.
- Gmail: `gmail.send` sensitive; `gmail.metadata` restricted (fine for personal app with self as test user); `users.getProfile` needs `gmail.metadata`. Live: consent → callback → token exchange → getProfile → `messages.send` with JSON `raw` all worked (47 KB CV).

## 6. Known issues / open questions
- Real matches are few: Egypt postings in Google's index are mostly senior; company boards are 5 Egypt companies only. First Dropped run: 10 senior titles, 13 too many years (7 × exactly 3), 3 not in Egypt, 1 no skills. User was disappointed with results (2026-12-13).
- Most jobs have no apply email → "apply on posting + track status" is the main path; email only when an address is found or pasted.
- Score bonuses aren't stored separately, so the UI labels a lone +3 as "relevant title or junior wording".

## 7. How the user likes to work
- Global prefs in `~/.claude/CLAUDE.md`. Wants each phase's sub-plan before it starts and decisions as multiple-choice rounds.
- Wants parallel work as **separate sessions** (not background subagents), each with its own files.
- Checks results critically (caught the 2–4 years job, missing Settings button) — verify against real data, not just tests.

## 8. Environment
- Windows 10, Node v22.19.0, Docker 29.5.3, git 2.43.0. Next 16.5.1, React 19.3, postgres.js 4.3, TypeScript 5.9 (TS 7 skipped for Next compatibility), tsx.
- `.env`: Gmail block filled (client id/secret, generated `TOKEN_ENC_KEY`, `CV_PATH` → CV PDF on Desktop); `JSEARCH_API_KEY` filled.
- Env vars (names in `.env.example`): `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `JSEARCH_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENC_KEY`, `CV_PATH`, `DAILY_SEND_CAP`, `APP_URL`. `.env` exists with a generated DB password.
- Another project's containers (`fproject-postgres-db-v2` on 5432, redis on 6379) auto-start with Docker — leave them.

## 9. Session log
- 2026-12-13 (parent) — JSearch monthly budget (N/200), 2 pages/fetch, 30 s timeout; Wuzzuf "Experience Needed" reader; "several years" = 3 and per-sentence nice-to-have fix; sidebar fixes; Dropped tab + Keep anyway (`cc29bb3`, `b9abaed`, all on `main`). Stop: clean tree; user to review Dropped near-misses and fill profile.
- 2026-12-12 (parent) — JSearch fixed live (endpoint `/search` → `/search-v2`; 3 keyless runs deleted from `source_runs`); switched to **Egypt-only** (rules, sources, JSearch queries, `cleanJob` title fix) on `feat/egypt-only` → `bc1a54c`; fast-forwarded `main`, deleted all other branches. Stop: everything on `main`, clean tree; user to fill profile and fetch.
- 2026-12-12 (phase5 session) — Built phase 5 on `feat/phase5-replies` (plan approved: button + job-page check, default follow-up text, no CV); docs verified for threads.get/send-in-thread; all checks + build + browser + live Gmail test pass. Stop: phase 5 ✅ committed, not merged.
- 2026-12-12 (phase4-email session) — Finished phase 4 live: filled `.env` Gmail block, guided Google Cloud setup (project `<project-id>`, Gmail API, consent screen + scopes + test user, Web OAuth client), connected Gmail, real send received. No code changes; docs updated, not committed. Stop: phase 4 ✅; next profile + phase 5 plan.
- 2026-12-12 — `git init` on `main`, initial commit `55280fc` (secrets/personal-data scan clean); close-step: all checks + build pass; memory docs refreshed on branch `chore/memory-update`. Next: user's `.env` + Google setup, then live tests and phase 5.
