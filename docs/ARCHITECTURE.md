# Architecture

## Section index
| Area | Section |
|---|---|
| Stack & layout | 1 |
| Job contract | 2 |
| Sources | 3 |
| Matching / scoring | 4 |
| Storage | 5 |
| Settings | 6 |
| UI & actions | 7 |
| Email (Gmail) | 8 |
| Replies + follow-ups | 8a |
| Testing | 9 |
| Gotchas | 10 |

## 1. Stack & layout
- Next.js 16 App Router + TypeScript; server components query the DB directly; mutations are server actions (Next checks Origin → CSRF-safe). Pages that read settings call `await connection()` so they are never prerendered.
- Postgres 17 in Docker (`docker-compose.yml`, host 127.0.0.1:5433), `postgres.js` tagged templates only (parameterized). Schema `db/schema.sql`, idempotent; applied on first container start, re-apply with `npm run db:schema` or `docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < db/schema.sql`.
- Local only: dev/start bind 127.0.0.1:3001, no auth. Plain CSS (`app/globals.css` + CSS modules), Geist fonts via `next/font`. No UI or test libraries.

## 2. Job contract (`lib/types.ts`)
`Job { source, externalId, title, company, location, remote, url, description (plain text), postedAt: Date|null, salary?, jobType?, applyEmail? }`; `Source { name, fetch(): Promise<Job[]> }` (throw on source failure, skip+log bad records). Helpers in `lib/util.ts`: `fetchJson` (10 s timeout, throws on non-2xx with status+host only), `htmlToText` (strip tags, then decode entities; call twice for double-encoded HTML), `extractEmail`, `cleanJob` (HTML-decodes title/company/location; applied to every fetched job in `refresh.ts`).

## 3. Sources (`lib/sources/*.ts`, registry `index.ts`)
| Source | limit | Notes |
|---|---|---|
| jsearch | 50 runs / 30 days (4 requests each = 200, UI shows N/200) | skipped unless `JSEARCH_API_KEY` set; `/search-v2`; 2 searches × `num_pages=2` (`PAGES`) = 4 requests/run, 30 s timeout, `Promise.allSettled` (one failed search keeps the other's jobs), both `country=eg`: `<title A> jobs in Cairo, Egypt` + `<title B> jobs in Egypt` (A/B = consecutive `TITLES`, rotated by hour in `queriesFor`); `date_posted=month`, `employment_types=FULLTIME,CONTRACTOR`; location fallback "Cairo, Egypt"/"Egypt"; no key → returns [] |
| lever / ashby | 6 runs / day each | one call per company in `data/companies.json` (5 Egypt companies), 5 concurrent (`pollBoards` in greenhouse.ts), a failing company logs one line |
Removed 2026-12-12 (Egypt-only): Remotive, Arbeitnow (files deleted), Greenhouse not registered (no Egypt company uses it; `greenhouse.ts` kept for `pollBoards`/`toDate`/`isHttp`).
Wuzzuf details: `lib/wuzzuf.ts` — `wuzzufJobUrl` (only `https://wuzzuf.net/jobs/p/…`, query stripped), `parseWuzzufYears` (first `"workExperienceYears":{"min":…,"max":…}` in the page = the page's own job; top else min), `wuzzufYears` (10 s, honest UA). JSearch sets `Job.detailsUrl` from `job_apply_link`/`apply_options`; `refresh.ts` reads ≤5 pages per fetch (1 s apart) for jobs that passed `evaluate`, then re-evaluates with `years` override. `rescoreAll` uses the description only (it would reset a Wuzzuf-derived `years_required`).
Paste: `lib/paste.ts` `parsePastedJob(text, url?)` — ≤20k chars, http(s) URL only, title = first line, "Company:"/"Location:" lines, sha1 id.
Limits are counted from `source_runs` rows in each source's rolling window (`lib/refresh.ts`), including failed runs; `refreshAll` skips entries whose `enabled()` is false without logging a run.

## 4. Matching (`lib/match.ts`)
`evaluate(job, { rules, now, years? })` (`years` overrides the description, e.g. from Wuzzuf) → `{keep:false, reason}` or `{keep:true, score, skills, years}`. Order:
1. older than `maxAgeDays` → drop. 2. `SENIOR_TITLE` (senior|sr|lead|staff|principal|manager|director|head of|architect|intern) or user `titleExclusions` → drop. 3. `BAD_JOB_TYPE` (part-time, intern, student, executive…) → drop.
4. `requiredYears`: regex "N years"/"N–M years"/Arabic سنوات/"several|multiple|many|numerous|extensive years" (= 3) near an experience word; range → top; several → max; sentences/bullets (split on newline . • ;) marked plus/bonus/preferred/nice to have skipped — some sources send one-line descriptions; `> maxYears` → drop.
5. Foreign language required (`LANG_REQUIRED`) or text mostly German/French (stopword counts) → drop.
6. `EGYPT` regex (Egypt, Cairo, Giza, Alexandria, New Capital, Smart Village, 6th of October, Maadi, Nasr City, Heliopolis + Arabic) must match location+title, else drop "not in Egypt" (worldwide remote dropped).
7. `scoreJob`: +1 per skill regex, +3 `RELEVANT_TITLE`, +3 `JUNIOR`, −2 years unstated. 8. 0 skills and no `RELEVANT_TITLE` → drop.
Tunables come from Settings via `compileRules(RulesInput)`: built-in skill names (`SKILLS`) keep tuned regexes (e.g. Go, React, REST APIs), other names match as whole words (Unicode lookarounds, so "C#"/".NET" work). `DEFAULT_RULES_INPUT` = 23 skills, maxYears 2, maxAgeDays 30. `dedupeHash` = sha1(normalized company|title).

## 5. Storage (`db/schema.sql`)
- `jobs`: contract fields + `dedupe_hash` UNIQUE, UNIQUE(source, external_id), `score`, `skills text[]`, `years_required` (= top/largest years asked, null = unstated), `status` CHECK new|saved|applied|replied|rejected, `fetched_at`; index (status, score desc, fetched_at desc). Only kept jobs are stored (dropped jobs never saved).
- `source_runs`: source, ran_at, ok, fetched, kept, error.
- `dropped_jobs`: job columns + `reason`, `first_seen`, `last_seen`, UNIQUE(source, external_id); upserted by `refresh.ts` for every dropped job (deduped per batch), never purged; rows whose job is in `jobs` are deleted after each run.
- `settings`: single row id=1, `data jsonb` with sections `rules`, `profile`, `email`, `followup` (`days`, default 7, 1–60).
- `emails`: job_id FK (ON DELETE CASCADE), to_email, subject, body, status draft|sent|failed, error, gmail ids, created_at, sent_at; partial index on sent_at where sent. Phase 5: `kind` apply|followup, `checked_at` (last reply check of the thread), `replied_at` (first message not sent by the user).
- `google_auth`: single row: email, `refresh_token_enc` (AES-256-GCM, base64(iv|tag|ciphertext), key `TOKEN_ENC_KEY`).

## 6. Settings (`lib/settings.ts`, `lib/settings-form.ts`)
- `getSettings()` merges stored sections over `DEFAULT_SETTINGS`; `saveSettingsSection(key, value)` writes one section (`data || patch`) so phase 3 (rules/profile) and phase 4 (email) never overwrite each other.
- Validation is pure (`parseRules`, `parseProfile`): skills 1–60 items ≤40 chars, deduped; maxYears 0–10, maxAgeDays 1–90, minScore −5–30; profile email/phone/https links checked.
- `lib/refresh.ts` `currentRules()` compiles rules once per fetch; `rescoreAll()` updates score/skills/years of every job in one transaction (never deletes).

## 7. UI & actions
- `/` (`app/page.tsx`): left rail (brand, Settings link, Fetch button + per-source status, filters: search, source, min score [default from settings], status [default: not rejected]); tabs Jobs / Sources / How matching works (`?view=`). Job rows (`job-row.tsx`): score + meter, facts, `ScoreWhy`, skill chips, description, status menu (`job-status.tsx`, saves on change via `setStatus`), Draft/View email link, "via <source>" link.
- `/settings` (`app/settings/`): tabs `?section=` rules (chips editor `chips-input.tsx`, submits comma list) · profile · email (TemplateEditor from `app/jobs/[id]/forms.tsx` + `FollowupForm` days).
- Rail "Check replies" (`replies-button.tsx` → `checkRepliesNow`) shows last check time. Status filter `followup` = follow-up due; rows get a "Follow up" badge + "Draft follow-up" link. Due = status applied and latest sent email older than `followup.days` (one SQL fragment `due` in `page.tsx`, used for column + filter).
- Tab "Dropped" (`?view=dropped`, `app/dropped-view.tsx`): reason chips from `lib/dropped.ts` `REASON_GROUPS` (prefix match, also used as SQL `LIKE prefix%`), list with reason fact, "Keep anyway" (`keepDropped` in `app/actions.ts`: insert into jobs with current rules + delete the dropped row, one transaction).
- `/jobs/[id]`: job detail, Gmail status/Connect/Reconnect, draft editor, confirm step, send history; links to `/settings?section=email` for the template (the editor itself lives only in Settings).
- Server actions: `app/actions.ts` (refresh, addPastedJob, setStatus, rescore, checkRepliesNow), `app/settings/actions.ts` (saveRules, saveProfile, saveFollowup), `app/jobs/[id]/actions.ts` (saveTemplate, saveDraft, sendDraft).
- Job text is untrusted: rendered as text with `dir="auto"`; hrefs pass `safeHref` (http/https only) with `rel="noopener noreferrer"`.

## 8. Email (phase 4: `lib/email.ts`, `lib/gmail.ts`, `app/api/google/*`)
- Connect: `/api/google/start?job=<id>` sets httpOnly SameSite=Lax state cookie → Google consent (`access_type=offline`, `prompt=consent`) → `/api/google/callback` checks state + both scopes granted, stores encrypted refresh token + Gmail address, redirects with `?gmail=connected|denied|state|scope|failed`.
- Template placeholders `{{title}} {{company}} {{name}} {{email}} {{phone}} {{portfolio}} {{github}} {{linkedin}}`; body lines with an empty placeholder are dropped; subject never dropped. `DEFAULT_TEMPLATE` used when settings.email is empty.
- Send (`sendDraft`, only from the confirm step): re-checks Gmail config, CV (`CV_PATH` .pdf ≤5 MB), recipient, lengths; transaction with `pg_advisory_xact_lock(4004)` + `SELECT … FOR UPDATE` on a `draft` row; 24 h cap (`DAILY_SEND_CAP`, default 10); `buildMime` multipart with CV, RFC 2047 subject, header CR/LF stripped; on success emails→sent and job→applied; on failure emails→failed with a safe message, never retried.

## 8a. Replies + follow-ups (phase 5: `lib/replies.ts`, `lib/gmail.ts`)
- `checkReplies(jobId?)`: threads of sent emails whose job is `applied` and not checked in 10 min (max 200, 5 in parallel) → `users.threads.get?format=metadata&metadataHeaders=From&metadataHeaders=Message-ID` (40 quota units; 6,000/min/user). Token refreshed only if there is a thread to check. `checked_at` set even on failure. Triggered by the rail button and by opening `/jobs/[id]` (that job only).
- `findReply`: first message without `SENT`/`DRAFT` label, From not mailer-daemon/postmaster → `replied_at` = its `internalDate` (ms string); job → replied only `WHERE status = 'applied'`. A reply sent from the user's own account has SENT → never counts.
- Follow-up: once a job has a sent email, the job page drafts `kind=followup` (To = last recipient, `replySubject` = "Re: …", `FOLLOWUP_BODY`, no CV). `saveDraft` copies `gmail_thread_id` from the latest sent row (never from the form). `sendDraft` reads the thread → `replyHeaders` (Message-IDs validated `<…@…>`, last 10) → In-Reply-To/References → `messages.send` with `threadId`. Counts toward the daily cap; job status unchanged.

## 9. Testing
- `npm run check` (`scripts/check.ts`): years rule, title/type/age rules, Egypt-only location, language, title bonus + 0-skill drop, scores, custom rules from settings, settings validation, dedupe, htmlToText/extractEmail/cleanJob, "several years" and one-line descriptions, Wuzzuf link/years parsing + `years` override, every drop reason → `REASON_GROUPS`.
- `npx tsx scripts/check-phase2.ts`: Greenhouse/Lever/Ashby/JSearch mappers on inline samples (incl. JSearch Qualifications text), malformed skipped, paste parser.
- `npx tsx scripts/check-phase4.ts`: template render, header injection, email validation, MIME round-trip, encryption round-trip + tamper, cap.
- `npx tsx scripts/check-phase5.ts`: findReply (own/draft/bounce/reply), replyHeaders (order, drafts, injected ids dropped), replySubject, follow-up MIME headers, no attachment.
- No network in checks. Plus `npx tsc --noEmit`, `npx next build`.

## 10. Gotchas
- Port 3001 and DB 5433 are fixed on purpose (see PROGRESS decisions).
- `tsx` scripts that import `lib/db.ts` need `--env-file=.env`; checks avoid DB imports (pure modules only).
- Only one `next build` at a time ("Another next build process is already running" when sessions overlap).
- JSearch: `/search` returns 404 since 2026-12-12 → `/search-v2`. "… via linkedin/wuzzuf" queries return 0 for Egypt. The app's 200/30-day count doesn't include requests made outside the app (playground/curl tests).
- LinkedIn URLs can't be fetched (login wall) → paste text.
- Gmail connect only works at http://localhost:3001 (state cookie is per host; 127.0.0.1 fails with `?gmail=state`).
- Google Cloud console: sign in with the Google account that owns the project (an organization account forces its organization). Test users only count after "Save" in the Audience side panel; "Access blocked … 403 access_denied" = account not in test users.
- Next dev reloads `.env` changes without a restart.
- Gmail returns the header as `Message-Id` (case differs) → compare header names lowercased. Live-verified 2026-12-12: follow-up landed in the same thread; reply from the recipient account detected.
- Next 16 rewrites `tsconfig.json` (jsx `react-jsx`, `.next/dev/types`) and generates `AGENTS.md`.
