# Job Hunt App

Personal, single-user, **local-only** web app: fetches job listings from legal APIs, filters/scores them against the user's rules (description-based, junior level), tracks applications, and sends template emails via Gmail **only after the user approves each one**. Stack: Next.js (App Router, TypeScript) + Postgres (Docker) via `postgres.js` plain SQL. No AI.

General working preferences: see global `~/.claude/CLAUDE.md` (plan first, options as multiple choice, TL;DR after each step, Ponytail minimal code).

## Session protocol
- **Start of every session:** read `docs/PROGRESS.md` before anything else; run `git status` (if repo); re-verify items marked 🔍 before relying on them. Read only the `docs/ARCHITECTURE.md` sections for the area you change (use its section index).
- **Only when the user says "update memory"**, or right before `/compact` / `/clear` (never automatically): update `docs/PROGRESS.md` (snapshot, feature status, next up + verified facts, issues, preferences, environment, 2–3 line session-log entry with commit hash + stop point) and `docs/ARCHITECTURE.md` (changed design, schema, thresholds, tests, gotchas). Respect size limits (CLAUDE ≲ 90 lines, PROGRESS ≲ 150). Facts only, no secrets.
- Update this file only when commands, code map, conventions or gotchas change.
- New user decisions → one line in PROGRESS "Decisions". Never change a decision without asking.

## Commands
- `docker compose up -d` — start Postgres (host port **5433**; 5432 is used by another local project)
- `npm run db:schema` — re-apply `db/schema.sql` (idempotent; first start applies it automatically)
- `npm run dev` — Next.js dev server on 127.0.0.1:**3001** (fixed: Google OAuth redirect URI depends on it; 3000 is taken locally)
- `npm run check` — matching rules, settings validation, dedupe, mappers
- `npx tsx scripts/check-phase2.ts` — source adapters, paste parser · `npx tsx scripts/check-phase4.ts` — email/MIME/encryption/cap · `npx tsx scripts/check-phase5.ts` — reply detection, reply headers
- `npm run typecheck` · `npm run build` (only one build at a time)

## Code map
- `app/page.tsx` — job list: rail (Settings link, fetch + source status, filters), tabs Jobs/Sources/How matching works; `job-row.tsx`, `job-status.tsx`, `score-why.tsx`, `paste-form.tsx`, `how-it-works.tsx`, `sources-*.tsx`
- `app/actions.ts` — refresh, addPastedJob, setStatus, rescore
- `app/settings/` — tabs rules (chips editor) · profile · email template
- `app/jobs/[id]/` — job detail, draft editor, confirm-before-send (template edited in Settings); `app/api/google/{start,callback}` — Gmail OAuth
- `lib/types.ts` — shared `Job`/`Source` contract · `lib/util.ts` fetchJson/htmlToText/extractEmail
- `lib/match.ts` — filter + score; `compileRules()` turns settings into rules
- `lib/refresh.ts` — runs sources in parallel with daily limits, saves kept jobs, `rescoreAll()`
- `lib/settings.ts` (+ `settings-form.ts` pure validation) — single-row JSON settings, sections saved separately
- `lib/sources/*.ts` — one adapter per source; `index.ts` registry + limits · `lib/paste.ts` pasted job → `Job`
- `lib/email.ts` template/MIME/cap/CV/follow-up text · `lib/gmail.ts` OAuth, token encryption, send, thread read, findReply/replyHeaders · `lib/replies.ts` checkReplies · `lib/status.ts` statuses
- `db/schema.sql` · `data/companies.json` (company boards) · `scripts/` assert-based checks

## Conventions
- Native `fetch`, no new deps without asking. Parameterized SQL only (postgres.js tagged templates).
- Each source: timeout 10s, validate shape, skip+log bad records, one source failing never stops others.
- Job HTML from APIs is untrusted → strip tags, render as text.
- Config/secrets only in `.env` (names in `.env.example`).
- Conventional Commits; never commit/push unless asked.

## Gotchas
- Remotive: max 4 requests/day, must link back + credit Remotive, no location param. Free API returns only ~12 jobs per request → query per category (3 req/run, 1 run/day).
- Rate limits are enforced from `source_runs` rows in the last 24h (`lib/sources/index.ts` `maxRunsPerDay`).
- Arbeitnow: many German-only jobs → language filter matters.
- Most APIs give apply URLs, not emails → email only when found in description or pasted.
- Gmail `gmail.metadata` is a *restricted* scope; fine as personal app with user as test user.
- Nothing is ever emailed without the confirm-step click; sends are locked + capped in `sendDraft`.
- Pages reading settings must `await connection()` or Next prerenders them at build time.
- Parallel sessions share this folder: keep strict file ownership; re-read files before editing.
