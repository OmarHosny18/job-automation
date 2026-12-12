import { sql } from "./db";
import { compileRules, dedupeHash, evaluate, scoreJob, type Rules } from "./match";
import { getSettings } from "./settings";
import { SOURCES, type SourceEntry } from "./sources";
import type { Job } from "./types";
import { cleanJob } from "./util";
import { wuzzufYears } from "./wuzzuf";

export type RunResult = { source: string; status: "ok" | "failed" | "limit"; fetched: number; kept: number };

const CHUNK = 500;
const MAX_DETAIL_PAGES = 5; // Wuzzuf pages read per fetch (personal use, user decision 2026-12-13)

// Wuzzuf "Experience Needed" for a kept job, 1 s apart; any failure leaves the job as the description says.
async function detailYears(url: string): Promise<number | null> {
  await new Promise((r) => setTimeout(r, 1000));
  try {
    return await wuzzufYears(url);
  } catch (err) {
    console.error(JSON.stringify({ event: "wuzzuf_details_failed", error: err instanceof Error ? err.message : "error" }));
    return null;
  }
}

// Columns shared by jobs and dropped_jobs.
const jobColumns = (job: Job) => ({
  source: job.source, external_id: job.externalId,
  title: job.title, company: job.company, location: job.location, remote: job.remote,
  url: job.url, description: job.description, posted_at: job.postedAt,
  salary: job.salary ?? null, job_type: job.jobType ?? null, apply_email: job.applyEmail ?? null,
});

export const toRow = (job: Job, v: ReturnType<typeof scoreJob>) => ({
  ...jobColumns(job), dedupe_hash: dedupeHash(job), score: v.score, skills: v.skills, years_required: v.years,
});

export const currentRules = async (): Promise<Rules> => compileRules((await getSettings()).rules);

async function runSource({ source, limit }: SourceEntry, rules: Rules): Promise<RunResult> {
  if (limit) {
    const [{ count }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM source_runs
      WHERE source = ${source.name} AND ran_at > now() - make_interval(days => ${limit.days})`;
    if (count >= limit.runs) return { source: source.name, status: "limit", fetched: 0, kept: 0 };
  }

  try {
    const jobs = (await source.fetch()).map(cleanJob);
    const rows: ReturnType<typeof toRow>[] = [];
    const dropped: (ReturnType<typeof jobColumns> & { reason: string })[] = [];
    let detailsLeft = MAX_DETAIL_PAGES;
    for (const job of jobs) {
      let v = evaluate(job, { rules });
      if (v.keep && job.detailsUrl && detailsLeft > 0) {
        detailsLeft--;
        const years = await detailYears(job.detailsUrl);
        if (years !== null) v = evaluate(job, { rules, years });
      }
      if (v.keep) rows.push(toRow(job, v));
      else if (!dropped.some((d) => d.external_id === job.externalId)) dropped.push({ ...jobColumns(job), reason: v.reason });
    }
    for (let i = 0; i < rows.length; i += CHUNK) {
      await sql`INSERT INTO jobs ${sql(rows.slice(i, i + CHUNK))} ON CONFLICT DO NOTHING`;
    }
    // Dropped jobs are kept (forever) with their latest reason, for the Dropped tab.
    for (let i = 0; i < dropped.length; i += CHUNK) {
      await sql`INSERT INTO dropped_jobs ${sql(dropped.slice(i, i + CHUNK))}
        ON CONFLICT (source, external_id) DO UPDATE SET reason = EXCLUDED.reason, description = EXCLUDED.description, last_seen = now()`;
    }
    // A job already in the list ("Keep anyway", or kept under earlier rules) never shows as dropped.
    if (dropped.length) {
      await sql`DELETE FROM dropped_jobs d USING jobs j
        WHERE split_part(d.source, ':', 1) = ${source.name} AND j.source = d.source AND j.external_id = d.external_id`;
    }
    await sql`INSERT INTO source_runs (source, ok, fetched, kept) VALUES (${source.name}, true, ${jobs.length}, ${rows.length})`;
    return { source: source.name, status: "ok", fetched: jobs.length, kept: rows.length };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    console.error(JSON.stringify({ event: "source_failed", source: source.name, error }));
    await sql`INSERT INTO source_runs (source, ok, error) VALUES (${source.name}, false, ${error})`;
    return { source: source.name, status: "failed", fetched: 0, kept: 0 };
  }
}

// Sources run in parallel; one failing never stops the others. Rules are loaded once per run.
// Sources that can't run (enabled() false, e.g. no API key) are skipped without a source_runs row.
export async function refreshAll(): Promise<RunResult[]> {
  const rules = await currentRules();
  return Promise.all(SOURCES.filter((e) => e.enabled?.() !== false).map((e) => runSource(e, rules)));
}

// Recompute score/skills/years for every saved job after the rules change. Never deletes a job.
// ponytail: one UPDATE per job in a transaction; fine for a few thousand rows, batch if it gets slow.
export async function rescoreAll(): Promise<number> {
  const rules = await currentRules();
  const rows = await sql<{ id: string; title: string; description: string }[]>`SELECT id, title, description FROM jobs`;
  await sql.begin(async (tx) => {
    for (const r of rows) {
      const v = scoreJob(r, rules);
      await tx`UPDATE jobs SET score = ${v.score}, skills = ${v.skills}, years_required = ${v.years} WHERE id = ${r.id}`;
    }
  });
  return rows.length;
}
