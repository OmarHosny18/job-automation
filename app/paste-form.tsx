"use client";

import { useActionState } from "react";
import { addPastedJob } from "./actions";

export function PasteForm() {
  const [state, action, pending] = useActionState(addPastedJob, null);
  return (
    <details className="paste">
      <summary>
        <span>
          <strong>Add a job yourself</strong>
          <span className="muted"> Found one on LinkedIn, Wuzzuf or Facebook? Paste it here and it gets scored like the rest.</span>
        </span>
        <span className="plus" aria-hidden>+</span>
      </summary>
      <form action={action} className="paste-form">
        <label>
          Job link <span className="muted">(optional)</span>
          <input name="url" type="url" placeholder="https://…" maxLength={2000} />
        </label>
        <label>
          Job text
          <textarea name="text" required rows={8} maxLength={20000} dir="auto"
            placeholder={"Backend Developer\nCompany: Acme\nLocation: Cairo\n\nThe rest of the post…"} />
        </label>
        <p className="hint">First line becomes the title. Lines starting with “Company:” and “Location:” are picked up. Jobs you add are always kept, even if a rule would drop them; you get a note saying which.</p>
        <div className="row">
          <button className="btn primary" disabled={pending}>{pending ? "Saving…" : "Save job"}</button>
          {state && <p className={state.ok ? "msg ok" : "msg bad"} role="status">{state.message}</p>}
        </div>
      </form>
    </details>
  );
}
