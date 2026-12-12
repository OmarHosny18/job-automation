import Link from "next/link";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { SOURCE_LABEL, ago, safeHref } from "@/app/format";
import { sql } from "@/lib/db";
import { DEFAULT_TEMPLATE, FOLLOWUP_BODY, cvInfo, dailyCap, renderTemplate, replySubject } from "@/lib/email";
import { gmailConfig } from "@/lib/gmail";
import { checkReplies } from "@/lib/replies";
import { getSettings } from "@/lib/settings";
import type { Status } from "@/lib/status";
import { JobStatus } from "@/app/job-status";
import { ScoreWhy } from "@/app/score-why";
import { DraftEditor } from "./forms";
import s from "./page.module.css";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ gmail?: string }> };

type JobDetail = {
  id: string; title: string; company: string; location: string; remote: boolean; url: string; description: string;
  source: string; score: number; skills: string[]; years_required: number | null; apply_email: string | null;
  status: Status; posted_at: Date | null; fetched_at: Date;
};
type EmailRow = {
  id: string; to_email: string; subject: string; body: string; status: string; error: string | null; kind: "apply" | "followup";
  gmail_thread_id: string | null; created_at: Date; sent_at: Date | null; replied_at: Date | null;
};

const GMAIL_MSG: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Gmail connected." },
  denied: { ok: false, text: "You declined access on Google's page. Nothing was connected." },
  scope: { ok: false, text: "Both Gmail permissions are needed (send, and read headers). Connect again and tick both." },
  state: { ok: false, text: "The sign-in link expired or didn't match. Try Connect Gmail again." },
  config: { ok: false, text: "Gmail is not configured yet. Fill in the Gmail block in .env and restart the app." },
  failed: { ok: false, text: "Connecting Gmail failed. Try again." },
};

export default async function JobPage({ params, searchParams }: Props) {
  const { id } = await params;
  if (!/^\d{1,18}$/.test(id)) notFound();
  const { gmail } = await searchParams;
  const replyCheck = await checkReplies(id); // this job's thread only; no-op unless "applied" and not checked in 10 min

  const [[job], emails, [auth], settings, cv] = await Promise.all([
    sql<JobDetail[]>`SELECT * FROM jobs WHERE id = ${id}`,
    sql<EmailRow[]>`SELECT id, to_email, subject, body, status, error, kind, gmail_thread_id, created_at, sent_at, replied_at FROM emails
      WHERE job_id = ${id} ORDER BY created_at DESC, id DESC`,
    sql<{ email: string | null }[]>`SELECT email FROM google_auth WHERE id = 1`,
    getSettings(),
    cvInfo(),
  ]);
  if (!job) notFound();

  const configured = gmailConfig() !== null;
  const { profile } = settings;
  const tpl = settings.email.subject && settings.email.body ? settings.email : DEFAULT_TEMPLATE;
  const latest = emails[0];
  const lastSent = emails.find((e) => e.status === "sent" && e.gmail_thread_id);
  // An open draft is edited in place; after a failed send the next save starts a new draft from it.
  // Once an email was sent, the next one is a follow-up in the same thread.
  const draft = latest && latest.status !== "sent"
    ? { id: latest.status === "draft" ? latest.id : "", kind: latest.kind, to: latest.to_email, subject: latest.subject, body: latest.body }
    : lastSent
      ? { id: "", kind: "followup" as const, to: lastSent.to_email, subject: replySubject(lastSent.subject), body: renderTemplate(FOLLOWUP_BODY, job, profile) }
      : { id: "", kind: "apply" as const, to: job.apply_email ?? "", subject: renderTemplate(tpl.subject, job, profile), body: renderTemplate(tpl.body, job, profile) };
  const followup = draft.kind === "followup";
  const history = emails.filter((e) => e.status !== "draft");
  const repliedAt = emails.find((e) => e.replied_at)?.replied_at ?? null;
  const days = settings.followup.days;
  const due = job.status === "applied" && lastSent?.sent_at && Date.now() - lastSent.sent_at.getTime() >= days * 86_400_000;

  const blockers = [
    !configured && "Gmail is not configured in .env.",
    configured && !auth && "Gmail is not connected.",
    !followup && "error" in cv && cv.error,
  ].filter((b): b is string => Boolean(b));
  const profileEmpty = !profile.name.trim();
  const href = safeHref(job.url);
  const msg = gmail ? GMAIL_MSG[gmail] : undefined;
  const date = job.posted_at ?? job.fetched_at;
  const src = job.source.split(":")[0];

  // What sending needs, in the order you'd fix it. Gmail and CV block sending; the rest are warnings.
  const checks: { ok: boolean; label: ReactNode; fix?: ReactNode }[] = [
    !configured
      ? { ok: false, label: "Gmail not set up", fix: "Fill in the Gmail block in .env and restart the app." }
      : auth
        ? { ok: true, label: <>Sending as <strong>{auth.email}</strong></>, fix: <a href={`/api/google/start?job=${job.id}`}>Reconnect</a> }
        : { ok: false, label: "Gmail not connected", fix: <a href={`/api/google/start?job=${job.id}`}>Connect Gmail</a> },
    followup ? { ok: true, label: "No CV needed: the first email in the thread has it" }
      : "error" in cv ? { ok: false, label: "No CV attached", fix: cv.error } : { ok: true, label: <>CV: <strong>{cv.filename}</strong></> },
    profileEmpty
      ? { ok: false, label: "Profile empty", fix: <>Your name and links will be missing. <Link href="/settings?section=profile">Fill it in</Link></> }
      : { ok: true, label: "Profile filled in" },
    draft.to
      ? { ok: true, label: "Recipient found" }
      : { ok: false, label: "No email in the posting", fix: "Type one in To if you have it, or apply on the posting page." },
  ];
  const left = checks.filter((c) => !c.ok).length;

  return (
    <main className={s.page}>
      <Link href="/" className="link-quiet small">← All jobs</Link>

      <header className={s.head}>
        <div className={s.titleRow}>
          <p className={s.score} title="Score"><span className="num">{job.score}</span><span className="sr-only"> score</span></p>
          <div className={s.titleText}>
            <h1 dir="auto">{job.title}</h1>
            <p dir="auto">{job.company}<span className="muted"> · {job.location || "Location not given"}</span></p>
          </div>
          <JobStatus id={job.id} status={job.status} />
        </div>
        <ul className="facts">
          {job.remote && <li className="fact accent">Remote</li>}
          {job.years_required === null
            ? <li className="fact warn">Years not stated</li>
            : <li className="fact">Asks up to {job.years_required} {job.years_required === 1 ? "yr" : "yrs"}</li>}
          <li className="fact"><time dateTime={date.toISOString()}>{job.posted_at ? "Posted" : "Found"} {ago(date)}</time></li>
          {job.skills.map((k) => <li key={k} className="fact">{k}</li>)}
        </ul>
        <div className={s.headFoot}>
          <ScoreWhy score={job.score} skills={job.skills.length} years={job.years_required} />
          {href
            ? <a href={href} target="_blank" rel="noopener noreferrer">Open the posting on {SOURCE_LABEL[src] ?? src} ↗</a>
            : <span className="muted small">Added by you, no link</span>}
        </div>
      </header>

      {msg && <p className={msg.ok ? "msg ok" : "msg bad"} role="status">{msg.text}</p>}
      {replyCheck.checked > 0 && replyCheck.error && <p className="msg bad" role="status">Checking for replies failed: {replyCheck.error}</p>}
      {repliedAt && <p className="msg ok" role="status">They replied {ago(repliedAt)}. Read it in Gmail.</p>}
      {due && <p className="msg bad" role="status">No reply after {days} days. A follow-up is drafted below, in the same thread.</p>}

      <section aria-labelledby="ready-h" className={s.ready} data-left={left}>
        <h2 id="ready-h">{left === 0 ? "Ready to send" : `${left} ${left === 1 ? "thing" : "things"} to check before sending`}</h2>
        <ul>
          {checks.map((c, i) => (
            <li key={i} data-ok={c.ok}>
              <span className={s.mark} aria-hidden>{c.ok ? "✓" : "!"}</span>
              <span className="sr-only">{c.ok ? "Done: " : "To fix: "}</span>
              <span className={s.checkText}><span>{c.label}</span>{c.fix && <span className="muted small">{c.fix}</span>}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="email-h" className={s.emailSec}>
        <div className={s.secHead}>
          <h2 id="email-h">{followup ? "Follow-up email" : "Your email"}</h2>
          <p className="muted small">
            {followup
              ? <>Sent as a reply in the same Gmail thread, without the CV. </>
              : <>Drafts start from your template (<Link href="/settings?section=email">edit it in Settings</Link>). </>}
            Up to {dailyCap()} emails per 24 hours.
          </p>
        </div>
        <DraftEditor key={history.length} jobId={job.id} draft={draft}
          blockers={blockers} cvName={"error" in cv ? null : cv.filename} />
      </section>

      {history.length > 0 && (
        <section aria-labelledby="hist-h" className={s.history}>
          <h2 id="hist-h">Sent before</h2>
          <ul>
            {history.map((e) => (
              <li key={e.id}>
                <span className={e.status === "sent" ? "fact accent" : "fact warn"}>{e.status === "sent" ? "Sent" : "Failed"}{e.kind === "followup" && " · follow-up"}</span>
                <span dir="auto">{e.subject}</span>
                <span className="muted">to {e.to_email} · {ago(e.sent_at ?? e.created_at)}</span>
                {e.error && <span className="bad-text">{e.error}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className={s.desc}>
        <summary>Job description</summary>
        <p dir="auto">{job.description}</p>
      </details>
    </main>
  );
}
