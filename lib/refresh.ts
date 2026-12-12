import { sql } from "./db";
import { compileRules, dedupeHash, evaluate, scoreJob, type Rules } from "./match";
import { getSettings } from "./settings";
import { SOURCES } from "./sources";
import type { Job, Source } from "./types";
import { cleanJob } from "./util";

export type RunResult = { source: string; status: "ok" | "failed" | "limit"; fetched: number; kept: number };

const CHUNK = 500;

export const toRow = (job: Job, v: ReturnType<typeof scoreJob>) => ({
  source: job.source, external_id: job.externalId, dedupe_hash: dedupeHash(job),
  title: job.title, company: job.company, location: job.location, remote: job.remote,
  url: job.url, description: job.description, posted_at: job.postedAt,
  salary: job.salary ?? null, job_type: job.jobType ?? null, apply_email: job.applyEmail ?? null,
  score: v.score, skills: v.skills, years_required: v.years,
});

export const currentRules = async (): Promise<Rules> => compileRules((await getSettings()).rules);

async function runSource(source: Source, rules: Rules, maxRunsPerDay?: number): Promise<RunResult> {
  if (maxRunsPerDay) {
    const [{ count }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM source_runs
      WHERE source = ${source.name} AND ran_at > now() - interval '24 hours'`;
    if (count >= maxRunsPerDay) return { source: source.name, status: "limit", fetched: 0, kept: 0 };
  }

  try {
    const jobs = (await source.fetch()).map(cleanJob);
    const rows = jobs.flatMap((job) => {
      const v = evaluate(job, { rules });
      return v.keep ? [toRow(job, v)] : [];
    });
    for (let i = 0; i < rows.length; i += CHUNK) {
      await sql`INSERT INTO jobs ${sql(rows.slice(i, i + CHUNK))} ON CONFLICT DO NOTHING`;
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
export async function refreshAll(): Promise<RunResult[]> {
  const rules = await currentRules();
  return Promise.all(SOURCES.map(({ source, maxRunsPerDay }) => runSource(source, rules, maxRunsPerDay)));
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
