import Link from "next/link";
import type { CSSProperties } from "react";
import type { Status } from "@/lib/status";
import { SOURCE_LABEL, ago, safeHref } from "./format";
import { JobStatus } from "./job-status";
import { ScoreWhy } from "./score-why";

export type JobRowData = {
  id: string; title: string; company: string; location: string; remote: boolean; url: string; description: string;
  source: string; score: number; skills: string[]; years_required: number | null; salary: string | null;
  apply_email: string | null; posted_at: Date | null; fetched_at: Date; status: Status; followup_due: boolean;
};

const tier = (score: number) => (score >= 7 ? "high" : score >= 3 ? "mid" : "low");

export function JobRow({ job: j, index }: { job: JobRowData; index: number }) {
  const src = j.source.split(":")[0];
  const href = safeHref(j.url);
  const link = { href, target: "_blank", rel: "noopener noreferrer" } as const;
  const date = j.posted_at ?? j.fetched_at;

  return (
    <li className="job" data-status={j.status} style={{ "--i": Math.min(index, 12) } as CSSProperties}>
      <div className="score" data-tier={tier(j.score)}>
        <span className="sr-only">Score</span>
        <span className="score-num">{j.score}</span>
        <span className="meter" aria-hidden><span style={{ "--fill": Math.max(0, Math.min(1, j.score / 14)) } as CSSProperties} /></span>
      </div>

      <div className="job-body">
        <h3 className="job-title" dir="auto">{href ? <a {...link}>{j.title}</a> : j.title}</h3>
        <p className="job-org" dir="auto">
          {j.company}
          <span className="muted"> · {j.location || "Location not given"}</span>
        </p>

        <ul className="facts">
          {j.followup_due && <li className="fact warn">Follow up</li>}
          {j.remote && <li className="fact accent">Remote</li>}
          {j.years_required === null
            ? <li className="fact warn">Years not stated</li>
            : <li className="fact">Asks up to {j.years_required} {j.years_required === 1 ? "yr" : "yrs"}</li>}
          <li className="fact"><time dateTime={date.toISOString()}>{j.posted_at ? "Posted" : "Found"} {ago(date)}</time></li>
          {j.salary && <li className="fact" dir="auto">{j.salary}</li>}
        </ul>

        <ScoreWhy score={j.score} skills={j.skills.length} years={j.years_required} />

        {(j.skills.length > 0 || j.apply_email) && (
          <ul className="chips">
            {j.skills.map((s) => <li key={s}>{s}</li>)}
            {j.apply_email && <li className="chip-email"><span className="muted">Email</span> {j.apply_email}</li>}
          </ul>
        )}

        <details className="desc">
          <summary>Read description</summary>
          <p dir="auto">{j.description}</p>
        </details>
      </div>

      <div className="job-side">
        <JobStatus id={j.id} status={j.status} />
        <Link href={`/jobs/${j.id}`} className="btn draft-link">{j.followup_due ? "Draft follow-up" : j.status === "applied" || j.status === "replied" ? "View email" : "Draft email"}</Link>
        {src === "paste"
          ? <span className="via muted">Added by you</span>
          : <a className="via" {...link}>via {SOURCE_LABEL[src] ?? src} <span aria-hidden>↗</span></a>}
      </div>
    </li>
  );
}
