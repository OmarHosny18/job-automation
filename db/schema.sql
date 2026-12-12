-- Idempotent: safe to re-run with `npm run db:schema`.

CREATE TABLE IF NOT EXISTS jobs (
  id             bigserial PRIMARY KEY,
  source         text        NOT NULL,
  external_id    text        NOT NULL,
  dedupe_hash    text        NOT NULL UNIQUE, -- sha1(normalized company|title): cross-source duplicates
  title          text        NOT NULL,
  company        text        NOT NULL,
  location       text        NOT NULL DEFAULT '',
  remote         boolean     NOT NULL DEFAULT false,
  url            text        NOT NULL,
  description    text        NOT NULL,
  posted_at      timestamptz,
  salary         text,
  job_type       text,
  apply_email    text,
  score          integer     NOT NULL,
  skills         text[]      NOT NULL DEFAULT '{}',
  years_required integer,
  status         text        NOT NULL DEFAULT 'new'
                 CHECK (status IN ('new', 'saved', 'applied', 'replied', 'rejected')),
  fetched_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS jobs_list_idx ON jobs (status, score DESC, fetched_at DESC);

CREATE TABLE IF NOT EXISTS source_runs (
  id      bigserial   PRIMARY KEY,
  source  text        NOT NULL,
  ran_at  timestamptz NOT NULL DEFAULT now(),
  ok      boolean     NOT NULL,
  fetched integer     NOT NULL DEFAULT 0,
  kept    integer     NOT NULL DEFAULT 0,
  error   text
);

CREATE INDEX IF NOT EXISTS source_runs_idx ON source_runs (source, ran_at DESC);

-- Single row: rules, profile, email template (lib/settings.ts). Each section is merged separately.
CREATE TABLE IF NOT EXISTS settings (
  id         integer     PRIMARY KEY CHECK (id = 1),
  data       jsonb       NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Phase 4: drafts and sent applications. Daily cap counts status = 'sent' in the last 24h.
CREATE TABLE IF NOT EXISTS emails (
  id               bigserial   PRIMARY KEY,
  job_id           bigint      NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  to_email         text        NOT NULL,
  subject          text        NOT NULL,
  body             text        NOT NULL,
  status           text        NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'failed')),
  error            text,
  gmail_message_id text,
  gmail_thread_id  text,
  created_at       timestamptz NOT NULL DEFAULT now(),
  sent_at          timestamptz
);

CREATE INDEX IF NOT EXISTS emails_job_idx ON emails (job_id);
CREATE INDEX IF NOT EXISTS emails_sent_idx ON emails (sent_at) WHERE status = 'sent';

-- Phase 4: the connected Gmail account. refresh_token_enc is AES-256-GCM encrypted (key in .env).
CREATE TABLE IF NOT EXISTS google_auth (
  id                integer     PRIMARY KEY CHECK (id = 1),
  email             text,
  refresh_token_enc text        NOT NULL,
  updated_at        timestamptz NOT NULL DEFAULT now()
);

-- Phase 5: follow-ups (sent in the original Gmail thread) and reply detection per thread.
ALTER TABLE emails ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'apply' CHECK (kind IN ('apply', 'followup'));
ALTER TABLE emails ADD COLUMN IF NOT EXISTS checked_at timestamptz; -- last reply check of this thread
ALTER TABLE emails ADD COLUMN IF NOT EXISTS replied_at timestamptz; -- first message in the thread not sent by the user

-- Jobs a rule dropped, with the reason (user decision 2026-12-13: kept forever, "Keep anyway" moves one to jobs).
CREATE TABLE IF NOT EXISTS dropped_jobs (
  id          bigserial   PRIMARY KEY,
  source      text        NOT NULL,
  external_id text        NOT NULL,
  title       text        NOT NULL,
  company     text        NOT NULL,
  location    text        NOT NULL DEFAULT '',
  remote      boolean     NOT NULL DEFAULT false,
  url         text        NOT NULL,
  description text        NOT NULL,
  posted_at   timestamptz,
  salary      text,
  job_type    text,
  apply_email text,
  reason      text        NOT NULL,
  first_seen  timestamptz NOT NULL DEFAULT now(),
  last_seen   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);

CREATE INDEX IF NOT EXISTS dropped_jobs_seen_idx ON dropped_jobs (last_seen DESC);
