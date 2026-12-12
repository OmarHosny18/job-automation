import { sql } from "./db";
import { accessToken, decrypt, findReply, getThread, gmailConfig } from "./gmail";

export type ReplyCheck = { checked: number; replied: number; error?: string };

const BATCH = 5; // threads fetched in parallel (40 quota units each; limit 6,000/min per user)

// Checks the Gmail threads of sent emails whose job is still "applied", each at most once per 10 minutes.
// A reply moves the job to "replied" only from "applied", so a status set by hand is never overwritten.
export async function checkReplies(jobId?: string): Promise<ReplyCheck> {
  if (!gmailConfig()) return { checked: 0, replied: 0, error: "Gmail is not configured in .env." };
  const [auth] = await sql<{ refresh_token_enc: string }[]>`SELECT refresh_token_enc FROM google_auth WHERE id = 1`;
  if (!auth) return { checked: 0, replied: 0, error: "Connect Gmail first." };

  const threads = await sql<{ thread: string; job_id: string }[]>`
    SELECT DISTINCT e.gmail_thread_id AS thread, e.job_id FROM emails e JOIN jobs j ON j.id = e.job_id
    WHERE e.status = 'sent' AND e.gmail_thread_id IS NOT NULL AND j.status = 'applied'
      AND (e.checked_at IS NULL OR e.checked_at < now() - interval '10 minutes')
      ${jobId ? sql`AND j.id = ${jobId}` : sql``}
    LIMIT 200`;
  if (threads.length === 0) return { checked: 0, replied: 0 };

  let token: string;
  try {
    token = await accessToken(decrypt(auth.refresh_token_enc));
  } catch (err) {
    console.error("[gmail] reply check: token refresh failed:", err instanceof Error ? err.message : "unknown error");
    return { checked: threads.length, replied: 0, error: "Could not refresh Gmail access. Try again, or reconnect Gmail." };
  }

  let replied = 0;
  let failed = 0;
  for (let i = 0; i < threads.length; i += BATCH) {
    await Promise.all(threads.slice(i, i + BATCH).map(async ({ thread, job_id }) => {
      try {
        const at = findReply(await getThread(token, thread));
        if (at) {
          await sql`UPDATE emails SET replied_at = ${at} WHERE gmail_thread_id = ${thread} AND replied_at IS NULL`;
          replied += (await sql`UPDATE jobs SET status = 'replied' WHERE id = ${job_id} AND status = 'applied'`).count;
        }
      } catch (err) {
        failed++;
        console.error("[gmail] reply check failed for a thread:", err instanceof Error ? err.message : "unknown error");
      }
      // Marked checked even on failure, so a broken thread isn't retried on every page load.
      await sql`UPDATE emails SET checked_at = now() WHERE gmail_thread_id = ${thread} AND status = 'sent'`;
    }));
  }
  return { checked: threads.length, replied, error: failed ? `${failed} of ${threads.length} threads could not be checked.` : undefined };
}
