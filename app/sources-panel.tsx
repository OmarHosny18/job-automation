"use client";

import { useActionState } from "react";
import type { RunResult } from "@/lib/refresh";
import { refresh } from "./actions";
import { TimeAgo } from "./time-ago";

export type SourceInfo = {
  name: string; label: string; about: string;
  limit: number | null; used: number; days: number; unit: "requests" | "fetches"; freeAt: string | null;
  last: { at: string; ok: boolean; fetched: number; kept: number; error: string | null } | null;
};

// Compact fetch control for the rail: one status line per source. Full details live on the Sources tab.
export function SourcesPanel({ sources }: { sources: SourceInfo[] }) {
  const [results, action, pending] = useActionState(refresh, null);

  return (
    <section className="fetch" aria-label="Fetch jobs">
      <form action={action}>
        <button className="btn primary block" disabled={pending}>
          {pending ? `Fetching from ${sources.length} sources…` : "Fetch new jobs"}
        </button>
      </form>
      <ul className="sources" aria-live="polite" aria-busy={pending}>
        {sources.map((s) => (
          <SourceItem key={s.name} s={s} pending={pending} result={results?.find((r) => r.source === s.name)} />
        ))}
      </ul>
    </section>
  );
}

function SourceItem({ s, pending, result }: { s: SourceInfo; pending: boolean; result?: RunResult }) {
  const limited = s.limit !== null && s.used >= s.limit;
  // A run from this session shows its result; otherwise a used-up source says when it's free again.
  const state = pending ? (limited ? "limit" : "busy")
    : result?.status === "limit" || (!result && limited) ? "limit"
    : !s.last ? "idle" : s.last.ok ? "ok" : "bad";

  return (
    <li className="source" data-state={state}>
      <span className="dot" aria-hidden />
      <span className="source-name">
        {s.label}
        {s.unit === "requests" && s.limit !== null && (
          <span className="source-usage num" title={`API requests used in the last ${s.days} days`}> {s.used}/{s.limit}</span>
        )}
      </span>
      <span className="source-status" key={s.last?.at ?? "never"}>
        {state === "busy" ? "Fetching…"
          : state === "limit" ? <>Limit{s.freeAt && <>, free <TimeAgo iso={s.freeAt} /></>}</>
          : !s.last ? "Not fetched"
          : s.last.ok ? <><span className="num">{s.last.kept}</span> kept · <TimeAgo iso={s.last.at} /></>
          : <>Failed · <TimeAgo iso={s.last.at} /></>}
      </span>
      {state === "busy" && <span className="progress" aria-hidden />}
    </li>
  );
}
