"use client";

import { setStatus } from "./actions";
import { STATUSES, STATUS_LABEL, type Status } from "@/lib/status";

// Changing the select saves immediately; the Save button is only shown without JavaScript.
export function JobStatus({ id, status }: { id: string; status: Status }) {
  return (
    <form action={setStatus} className="job-status">
      <input type="hidden" name="id" value={id} />
      <label>
        <span className="sr-only">Status</span>
        <select name="status" defaultValue={status} data-status={status} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
      </label>
      <noscript><button className="btn">Save</button></noscript>
    </form>
  );
}
