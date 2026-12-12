"use server";

import { readFile } from "node:fs/promises";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { buildMime, canSend, cvInfo, dailyCap, isValidEmail } from "@/lib/email";
import { accessToken, decrypt, gmailConfig, sendRaw } from "@/lib/gmail";
import { getSettings, saveSettingsSection } from "@/lib/settings";

export type FormState = { ok: boolean; message: string } | null;
export type DraftState = (FormState & { draftId?: string; review?: { to: string; subject: string } }) | null;

const MAX_SUBJECT = 200;
const MAX_BODY = 10_000;
const isId = (s: string) => /^\d{1,18}$/.test(s);
const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

function checkMessage(subject: string, body: string): string | null {
  if (!subject || !body) return "Subject and message can't be empty.";
  if (subject.length > MAX_SUBJECT) return `Subject is too long (max ${MAX_SUBJECT} characters).`;
  if (body.length > MAX_BODY) return `Message is too long (max ${MAX_BODY} characters).`;
  return null;
}

export async function saveTemplate(_prev: FormState, form: FormData): Promise<FormState> {
  const subject = field(form, "subject");
  const body = field(form, "body");
  const problem = checkMessage(subject, body);
  if (problem) return { ok: false, message: problem };
  await saveSettingsSection("email", { subject, body });
  revalidatePath("/jobs/[id]", "page");
  revalidatePath("/settings");
  return { ok: true, message: "Template saved. New drafts use it." };
}

// intent=save keeps the draft; intent=review also checks it is sendable and opens the confirm step.
export async function saveDraft(_prev: DraftState, form: FormData): Promise<DraftState> {
  const jobId = field(form, "jobId");
  const draftId = field(form, "draftId");
  const to = field(form, "to");
  const subject = field(form, "subject");
  const body = field(form, "body");
  const review = form.get("intent") === "review";
  if (!isId(jobId) || (draftId && !isId(draftId))) return { ok: false, message: "Invalid request." };

  const problem = checkMessage(subject, body) ?? (to && !isValidEmail(to) ? "That email address doesn't look valid." : null);
  if (problem) return { ok: false, message: problem, draftId };
  if (review && !to) return { ok: false, message: "Add a recipient first.", draftId };

  const [row] = draftId
    ? await sql<{ id: string }[]>`
        UPDATE emails SET to_email = ${to}, subject = ${subject}, body = ${body}
        WHERE id = ${draftId} AND job_id = ${jobId} AND status = 'draft' RETURNING id`
    : await sql<{ id: string }[]>`
        INSERT INTO emails (job_id, to_email, subject, body)
        SELECT id, ${to}, ${subject}, ${body} FROM jobs WHERE id = ${jobId} RETURNING id`;
  if (!row) return { ok: false, message: "This draft was already sent or no longer exists. Reload the page." };

  revalidatePath(`/jobs/${jobId}`);
  return review
    ? { ok: true, message: "", draftId: row.id, review: { to, subject } }
    : { ok: true, message: "Draft saved.", draftId: row.id };
}

// Only ever called from the confirm step's "Send now" button. Never retries.
export async function sendDraft(_prev: FormState, form: FormData): Promise<FormState> {
  const draftId = field(form, "draftId");
  if (!isId(draftId)) return { ok: false, message: "Invalid request." };
  if (!gmailConfig()) return { ok: false, message: "Gmail is not configured in .env." };
  const cv = await cvInfo();
  if ("error" in cv) return { ok: false, message: cv.error };
  const [auth] = await sql<{ email: string; refresh_token_enc: string }[]>`SELECT email, refresh_token_enc FROM google_auth WHERE id = 1`;
  if (!auth) return { ok: false, message: "Connect Gmail first." };
  const [cvData, { profile }] = await Promise.all([readFile(cv.path), getSettings()]);

  const result = await sql.begin(async (tx): Promise<FormState & { jobId?: string }> => {
    await tx`SELECT pg_advisory_xact_lock(4004)`; // one send at a time, so the daily cap count is exact
    const [d] = await tx<{ job_id: string; to_email: string; subject: string; body: string }[]>`
      SELECT job_id, to_email, subject, body FROM emails WHERE id = ${draftId} AND status = 'draft' FOR UPDATE`;
    if (!d) return { ok: false, message: "This draft was already sent or no longer exists." };
    if (!isValidEmail(d.to_email)) return { ok: false, message: "The recipient address is not valid." };
    const problem = checkMessage(d.subject, d.body);
    if (problem) return { ok: false, message: problem };
    const [{ n }] = await tx<{ n: number }[]>`
      SELECT count(*)::int AS n FROM emails WHERE status = 'sent' AND sent_at > now() - interval '24 hours'`;
    if (!canSend(n, dailyCap())) return { ok: false, message: `Daily limit reached (${dailyCap()} emails in 24 hours). Try again later.` };

    let sent;
    try {
      const raw = buildMime({
        from: { name: profile.name, email: auth.email },
        to: d.to_email, subject: d.subject, body: d.body,
        attachment: { filename: cv.filename, data: cvData },
      });
      sent = await sendRaw(await accessToken(decrypt(auth.refresh_token_enc)), raw);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      console.error("[gmail] send failed:", msg || "unknown error");
      // accessToken() errors are already safe; anything else gets a generic message.
      const safe = msg.startsWith("Could not refresh") ? msg : "Gmail did not accept the email. Nothing was sent.";
      await tx`UPDATE emails SET status = 'failed', error = ${safe} WHERE id = ${draftId}`;
      return { ok: false, message: `${safe} Edit the draft and try again when ready.`, jobId: d.job_id };
    }
    await tx`UPDATE emails SET status = 'sent', sent_at = now(), error = NULL,
      gmail_message_id = ${sent.id}, gmail_thread_id = ${sent.threadId} WHERE id = ${draftId}`;
    await tx`UPDATE jobs SET status = 'applied' WHERE id = ${d.job_id}`;
    return { ok: true, message: `Sent to ${d.to_email}. Job marked as applied.`, jobId: d.job_id };
  });

  if (result.jobId) {
    revalidatePath(`/jobs/${result.jobId}`);
    revalidatePath("/");
  }
  return { ok: result.ok, message: result.message };
}
