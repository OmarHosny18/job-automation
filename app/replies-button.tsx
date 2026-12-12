"use client";

import { useActionState } from "react";
import { checkRepliesNow } from "./actions";
import { TimeAgo } from "./time-ago";

// Checks the Gmail threads of applied jobs for replies (headers only). Job pages also check their own thread.
export function RepliesButton({ checked, days }: { checked: string | null; days: number }) {
  const [message, action, pending] = useActionState(checkRepliesNow, null);
  return (
    <form action={action} className="replies" aria-label="Check replies">
      <button className="btn block" disabled={pending}>{pending ? "Checking Gmail…" : "Check replies"}</button>
      <p className="hint" role="status">
        {message ?? <>{checked ? <>Last checked <TimeAgo iso={checked} /></> : "Not checked yet"}. Applied jobs get a Follow up badge after {days} days without a reply.</>}
      </p>
    </form>
  );
}
