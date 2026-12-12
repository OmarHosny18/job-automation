"use server";

import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { evaluate, scoreJob } from "@/lib/match";
import { parsePastedJob } from "@/lib/paste";
import { currentRules, refreshAll, rescoreAll, toRow, type RunResult } from "@/lib/refresh";
import { checkReplies } from "@/lib/replies";
import { STATUSES, type Status } from "@/lib/status";

export async function refresh(_prev: RunResult[] | null): Promise<RunResult[]> {
  const results = await refreshAll();
  revalidatePath("/");
  return results;
}

export type PasteState = { ok: boolean; message: string } | null;

// The user picked this job, so it is saved even if a rule would drop it; the rule is shown as a warning.
export async function addPastedJob(_prev: PasteState, form: FormData): Promise<PasteState> {
  let job;
  try {
    job = parsePastedJob(String(form.get("text") ?? ""), String(form.get("url") ?? ""));
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Could not read that job." };
  }
  const rules = await currentRules();
  const verdict = evaluate(job, { rules });
  const inserted = await sql`INSERT INTO jobs ${sql(toRow(job, scoreJob(job, rules)))} ON CONFLICT DO NOTHING RETURNING id`;
  if (inserted.length === 0) return { ok: false, message: "This job is already saved." };
  revalidatePath("/");
  const warning = verdict.keep ? "" : ` Note: the filters would have dropped it (${verdict.reason}).`;
  return { ok: true, message: `Saved “${job.title}”.${warning}` };
}

export async function setStatus(form: FormData): Promise<void> {
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  if (!/^\d{1,18}$/.test(id) || !STATUSES.includes(status as Status)) return; // ignore tampered input
  await sql`UPDATE jobs SET status = ${status} WHERE id = ${id}`;
  revalidatePath("/");
}

type DroppedRow = {
  source: string; external_id: string; title: string; company: string; location: string; remote: boolean; url: string;
  description: string; posted_at: Date | null; salary: string | null; job_type: string | null; apply_email: string | null;
};

// "Keep anyway": move a dropped job into the list, scored with the current rules.
export async function keepDropped(form: FormData): Promise<void> {
  const id = String(form.get("id") ?? "");
  if (!/^\d{1,18}$/.test(id)) return; // ignore tampered input
  const [d] = await sql<DroppedRow[]>`SELECT * FROM dropped_jobs WHERE id = ${id}`;
  if (!d) return;
  const job = {
    source: d.source, externalId: d.external_id, title: d.title, company: d.company, location: d.location, remote: d.remote,
    url: d.url, description: d.description, postedAt: d.posted_at,
    salary: d.salary ?? undefined, jobType: d.job_type ?? undefined, applyEmail: d.apply_email ?? undefined,
  };
  const rules = await currentRules();
  await sql.begin(async (tx) => {
    await tx`INSERT INTO jobs ${sql(toRow(job, scoreJob(job, rules)))} ON CONFLICT DO NOTHING`;
    await tx`DELETE FROM dropped_jobs WHERE id = ${id}`;
  });
  revalidatePath("/");
}

export async function rescore(_prev: string | null): Promise<string> {
  const count = await rescoreAll();
  revalidatePath("/");
  return `Re-scored ${count} saved jobs with your current rules.`;
}

export async function checkRepliesNow(_prev: string | null): Promise<string> {
  const r = await checkReplies();
  revalidatePath("/");
  if (r.error && r.checked === 0) return r.error;
  const found = r.replied ? `${r.replied} new ${r.replied === 1 ? "reply" : "replies"}, marked Replied.` : "No new replies.";
  return r.checked === 0 ? "Nothing to check (all checked in the last 10 minutes)." : `Checked ${r.checked}. ${found}${r.error ? ` ${r.error}` : ""}`;
}
