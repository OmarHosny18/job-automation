# Progress

## 1. What we are building and why
- **Goal:** help the user (2025 CS grad, junior backend/full-stack: Go, Node, Django, Postgres, React/Next.js, Docker, AWS; Cairo, Egypt) find and apply to matching jobs faster.
- **Audience:** the user only. Runs locally (http://localhost:3001).
- **Hard rules:** legal sources only (no scraping LinkedIn/Wuzzuf); nothing is emailed without the user approving that exact email; daily send cap; no AI.
- **In scope:** fetch → filter/score → list → track status → email draft/approve/send → reply detection + follow-up reminders (phase 5).
- **Out of scope:** auto-apply on job sites, AI scoring, multi-user, hosting (for now).

## 1a. Decisions (all 2026-12-12)
- Stack Next.js + Postgres · one codebase. Local only, Postgres in Docker, no auth. Plain SQL with postgres.js.
- Email via Gmail API, user approves each send; scopes `gmail.send` + `gmail.metadata` (reply detection later). No AI: templates + keyword rules.
- Sources: Remotive, Arbeitnow, JSearch, Greenhouse/Lever/Ashby company boards, manual paste. Starter company list researched by Claude, user prunes.
- Matching on **job description**; title helps but doesn't decide: relevant title (software/backend/full-stack/frontend/web developer, application/IT/technical support) **+3**; clearly unrelated title (sales, designer, recruiter, legal, HR, marketing…) dropped only if 0 skills match.
- Drop titles with senior/sr/lead/staff/principal/manager/director/head of/architect/intern (+ user's extra words from Settings).
- Years: a range counts by its **top** and must be ≤ max (default 2): "0–2", "2+" kept; "1–3", "2–4" dropped. Several mentions → the **largest**, skipping lines marked plus/bonus/preferred/nice to have. Unstated → kept, −2.
- Location: remote worldwide/EMEA/MENA/Egypt + Cairo onsite/hybrid; drop region-locked remote. Full-time + contract only (no part-time, no internships). English/Arabic; drop jobs requiring German/French/etc. No salary filter. Max age 30 days.
- Score = +1 per skill, +3 relevant title, +3 junior wording, −2 years unstated. Default list min score 1.
- JSearch: one title per run, rotating (software engineer → backend developer → full stack developer → frontend developer → application support engineer); no `job_requirements` filter for Cairo · live tests: OR queries return fewer jobs; the filter returns 0 for Egypt.
- Pasted jobs are always saved (rules only warn). Re-score never deletes.
- App port fixed at **3001** (3000 is used by another local app; OAuth redirect depends on it). Postgres host port **5433** (5432 used by another project's container).
- 2026-12-12 (later) · **Egypt only**: keep jobs in Egypt (on-site/hybrid, or remote with an Egypt location); worldwide/EMEA remote dropped · user: "make sure all jobs are in Egypt". Replaces the earlier remote-worldwide rule.
- 2026-12-12 · Non-Egypt sources turned off: Remotive + Arbeitnow removed, `data/companies.json` keeps only the 5 Egypt companies (Greenhouse not registered: no Egypt company uses it).
- 2026-12-12 · JSearch: 2 Egypt queries per run with different rotating titles (`<A> jobs in Cairo, Egypt` + `<B> jobs in Egypt`) · "via linkedin/wuzzuf" returned 0 for Egypt; plain Egypt queries already include Wuzzuf/LinkedIn Egypt.
- 2026-12-12 · Drop jobs with 0 matching skills unless the title is a dev/support role (replaces the unrelated-title list). Titles/company/location are HTML-decoded (`cleanJob`).
- Work split across parallel sessions with strict file ownership; email template editor lives in Settings (tab); job page links to it.
- Gmail sender = user's **personal Gmail**. Google Cloud project `<project-id>` (no organization), consent screen External + **Testing** (never publish: restricted scope), user is the only test user.
- 2026-12-12 · Phase 5: reply check by rail "Check replies" button + automatically when a job page opens (≤ once/10 min per thread); a reply = thread message without SENT/DRAFT label (bounces ignored); job → Replied only from Applied. Follow-up = built-in text edited per draft, same Gmail thread, no CV; reminder after N days (Settings, default 7).

## 2. Snapshot
| Area | Status |
|---|---|
| Phase 1 fetch/filter/list | ✅ |
| Phase 2 extra sources + paste | ✅ (JSearch untested live in-app: no key in `.env` yet) |
| Phase 3 status + settings | ✅ |
| Phase 4 Gmail draft/approve/send | ✅ live-verified 2026-12-12 (connect + real send with CV received) |
| UI redesign | ✅ (job list, sources, how-it-works, settings tabs, job page) |
| Phase 5 reply detection + follow-ups | ✅ live-verified 2026-12-12 (in-thread follow-up sent; reply from recipient account detected → Replied) |
- Git: repo on `main`, initial commit `55280fc` (all phases 1–4 + UI). No remote, nothing pushed. Branch per feature from here.
- Checks (2026-12-12): `npm run check` ✅, `npx tsx scripts/check-phase2.ts` ✅, `npx tsx scripts/check-phase4.ts` ✅, `npx tsx scripts/check-phase5.ts` ✅, `npx tsc --noEmit` ✅, `npx next build` ✅.
- Run: `docker compose up -d` → `npm run dev` → http://localhost:3001.

## 3. Feature status
- **Fetch:** ✅ "Fetch new jobs" runs all sources in parallel with per-source daily limits; results + last run per source shown. Manual only (no scheduler).
- **Remotive:** 🟡 per-category version (3 requests, 1 run/day) not yet run live — first run 2026-12-13.
- **Arbeitnow:** ✅ works, but ~1% kept and those are low value (EU/German market).
- **Company boards:** ✅ 20 boards (5 Egypt, 15 remote); ~2,371 jobs/fetch, ~14 kept — mostly mid/senior roles.
- **JSearch:** 🟡 code + live playground tests done; in-app run needs `JSEARCH_API_KEY`.
- **Paste a job:** ✅ tested in browser.
- **Matching rules:** ✅ covered by `scripts/check.ts`; tunables editable in Settings.
- **Status tracking:** ✅ status menu per job (saves on change), status filter (default hides rejected). Tested in browser.
- **Settings:** ✅ rules (chips editor), profile, email template tabs; save + re-score tested in browser. Profile still empty.
- **Email (phase 4):** ✅ Gmail connected (encrypted refresh token in `google_auth`); real send from job page with CV attachment received in inbox; emails rows get `gmail_message_id`/`gmail_thread_id`. Offline checks cover template/MIME/encryption/cap.
- **Replies + follow-ups (phase 5):** ✅ "Check replies" (rail) + auto check on job page; Follow up badge/filter after N days; follow-up draft → confirm → send in the same thread. Limits: a reply in a new thread isn't detected; jobs applied on the posting (no email) get no reminder.
- 🔍 Google "Testing" mode 7-day refresh-token expiry: not confirmed in docs (Reconnect button exists).
- 🔍 Gmail JSON `raw` send size limit undocumented (5 MB CV ≈ 9 MB encoded; upload endpoint allows 35 MB).

## 5. Next up
1. **User:** fill Settings → profile (still empty → emails lack name/links); add `JSEARCH_API_KEY` to `.env`.
2. Verify live: JSearch in-app fetch, Remotive per-category run.
3. ✅ Phase-4 docs merged into `main`; phase 5 committed on `feat/phase5-replies` (not merged yet).
4. Optional (offered, not approved): warn in draft editor on likely address typos (`gmai.com`, `gmial.com`…).
5. ✅ Phase 5 done (see Snapshot). Next: merge `feat/phase5-replies` into `main` when the user agrees.
6. Cleanups (flagged, not done): move `pollBoards`/`toDate`/`isHttp` from `greenhouse.ts` to `lib/util.ts`; JSearch run without key still counts toward its daily limit; consider "vice president"/"VP" in title rule (user can add via Settings); prune `data/companies.json`; consider dropping Arbeitnow; add ESLint (not set up; Next 16 has no `next lint`); Next 16 auto-generates `AGENTS.md` (can disable in next.config).

**Verified facts (2026-12-12):**
- Remotive: `GET https://remotive.com/api/remote-jobs?category=<slug>`, no key; free API returns only ~12 jobs/request (12 total unfiltered); ≤4 requests/day advised, >2/min blocked; jobs delayed 24h; must link to Remotive URL + credit Remotive. Slugs used: software-development, information-technology, devops.
- Arbeitnow: `GET https://www.arbeitnow.com/api/job-board-api`, no key, 300/page via `links.next`, mostly German jobs; commercial use needs a fee.
- JSearch (OpenWeb Ninja on RapidAPI, Basic plan, API v5): `GET https://jsearch.p.rapidapi.com/search-v2` (`/search` returns 404 since 2026-12-12), headers `X-RapidAPI-Key`, `X-RapidAPI-Host: jsearch.p.rapidapi.com`. **200 requests/month hard limit**, 1 page (≤10 jobs) = 1 request. Must set `country=eg` for Egypt. Egypt results often lack city/date/type. No email field. Quota after tests: 188/200 (resets ~2027-01-12).
- Greenhouse `boards-api.greenhouse.io/v1/boards/{id}/jobs?content=true` (content double-encoded); Lever `api.lever.co/v0/postings/{site}?mode=json` (ids case-sensitive, EU host not added); Ashby `api.ashbyhq.com/posting-api/job-board/{name}?includeCompensation=true`.
- Gmail: `gmail.send` sensitive; `gmail.metadata` restricted (fine for personal app with self as test user); `users.getProfile` needs `gmail.metadata`. Live: consent → callback → token exchange → getProfile → `messages.send` with JSON `raw` all worked (47 KB CV).

## 6. Known issues / open questions
- Real matches are few until JSearch runs: company boards are mostly senior; Remotive/Arbeitnow thin.
- Most jobs have no apply email → "apply on posting + track status" is the main path; email only when an address is found or pasted.
- Score bonuses aren't stored separately, so the UI labels a lone +3 as "relevant title or junior wording".

## 7. How the user likes to work
- Global prefs in `~/.claude/CLAUDE.md`. Wants each phase's sub-plan before it starts and decisions as multiple-choice rounds.
- Wants parallel work as **separate sessions** (not background subagents), each with its own files.
- Checks results critically (caught the 2–4 years job, missing Settings button) — verify against real data, not just tests.

## 8. Environment
- Windows 10, Node v22.19.0, Docker 29.5.3, git 2.43.0. Next 16.5.1, React 19.3, postgres.js 4.3, TypeScript 5.9 (TS 7 skipped for Next compatibility), tsx.
- `.env`: Gmail block filled (client id/secret, generated `TOKEN_ENC_KEY`, `CV_PATH` → CV PDF on Desktop); `JSEARCH_API_KEY` still empty.
- Env vars (names in `.env.example`): `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DATABASE_URL`, `JSEARCH_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENC_KEY`, `CV_PATH`, `DAILY_SEND_CAP`, `APP_URL`. `.env` exists with a generated DB password.
- Another project's containers (`fproject-postgres-db-v2` on 5432, redis on 6379) auto-start with Docker — leave them.

## 9. Session log
- 2026-12-12 (phase5 session) — Built phase 5 on `feat/phase5-replies` (plan approved: button + job-page check, default follow-up text, no CV); docs verified for threads.get/send-in-thread; all checks + build + browser + live Gmail test pass. Stop: phase 5 ✅ committed, not merged.
- 2026-12-12 (phase4-email session) — Finished phase 4 live: filled `.env` Gmail block, guided Google Cloud setup (project `<project-id>`, Gmail API, consent screen + scopes + test user, Web OAuth client), connected Gmail, real send received. No code changes; docs updated, not committed. Stop: phase 4 ✅; next profile + phase 5 plan.
- 2026-12-12 — `git init` on `main`, initial commit `55280fc` (secrets/personal-data scan clean); close-step: all checks + build pass; memory docs refreshed on branch `chore/memory-update`. Next: user's `.env` + Google setup, then live tests and phase 5.
- 2026-12-12 (parent + 3 side sessions: phase2-sources, ui-redesign, phase4-email) — Built phases 1–4 and the UI redesign; tightened rules from real data (manager titles, year ranges, title bonus, JSearch rotation). Everything verified by checks/build/browser except live JSearch and Gmail. Stopped with user to-do: `.env` + Google setup + profile.
- 2026-12-12 (earlier) — Gathered CV/portfolio, verified source + Gmail docs, agreed plan and matching rules, created memory system.
