"use client";

import { useActionState, useState } from "react";
import { saveDraft, saveTemplate, sendDraft } from "./actions";
import s from "./page.module.css";

type Draft = { id: string; kind: "apply" | "followup"; to: string; subject: string; body: string };
type Props = { jobId: string; draft: Draft; blockers: string[]; cvName: string | null };

export function DraftEditor({ jobId, draft, blockers, cvName }: Props) {
  const [values, setValues] = useState(draft);
  const [state, save, saving] = useActionState(saveDraft, null);
  const [sendState, send, sending] = useActionState(sendDraft, null);
  const [dismissed, setDismissed] = useState<object | null>(null); // the review result the user backed out of
  const draftId = state?.draftId ?? draft.id;
  const review = state?.review && dismissed !== state ? state.review : null;
  const edit = (key: keyof Draft) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setValues({ ...values, [key]: e.target.value });
    if (state) setDismissed(state); // any edit closes the confirm step
  };

  return (
    <div className={s.compose}>
      <form action={save} className={s.stack} aria-label="Edit the email">
        <input type="hidden" name="jobId" value={jobId} />
        <input type="hidden" name="draftId" value={draftId} />
        <input type="hidden" name="kind" value={draft.kind} />
        <label>To<input name="to" type="email" value={values.to} onChange={edit("to")} maxLength={254} placeholder="hr@company.com" /></label>
        <label>Subject<input name="subject" value={values.subject} onChange={edit("subject")} maxLength={200} required dir="auto" /></label>
        <label>Message<textarea name="body" value={values.body} onChange={edit("body")} maxLength={10000} rows={16} required dir="auto" /></label>
        <div className="row">
          <button className="btn primary" name="intent" value="review" disabled={saving || blockers.length > 0}
            title={blockers.length > 0 ? "Fix the items marked above first" : undefined}>Review and send…</button>
          <button className="btn" name="intent" value="save" disabled={saving}>{saving ? "Saving…" : "Save draft"}</button>
          {state?.message && <p className={state.ok ? "msg ok" : "msg bad"} role="status">{state.message}</p>}
        </div>
        {blockers.length > 0 && <p className="hint">Sending unlocks once the items marked above are fixed. You can still save the draft.</p>}
      </form>

      <div className={s.previewCol}>
        <p className={s.colLabel}>Preview</p>
        {/* Plain text only: what the recipient will read. */}
        <article className={s.mail} aria-label="Email preview">
          <dl className={s.mailMeta}>
            <dt>To</dt><dd>{values.to || <span className="muted">No recipient yet</span>}</dd>
            <dt>Attached</dt><dd>{draft.kind === "followup" ? <span className="muted">Nothing (follow-up)</span> : cvName ?? <span className="bad-text">No CV</span>}</dd>
          </dl>
          <h3 dir="auto">{values.subject || <span className="muted">No subject</span>}</h3>
          <p dir="auto" className={s.mailBody}>{values.body}</p>
        </article>

        {review && (
          <form action={send} className={s.confirm} aria-labelledby="confirm-h">
            <h3 id="confirm-h">Send this email?</h3>
            <dl>
              <dt>To</dt><dd>{review.to}</dd>
              <dt>Subject</dt><dd dir="auto">{review.subject}</dd>
              <dt>CV attached</dt><dd>{draft.kind === "followup" ? "No (reply in the same thread)" : cvName}</dd>
            </dl>
            <p className="hint">It is sent from your Gmail right away and can&apos;t be unsent.</p>
            <input type="hidden" name="draftId" value={draftId} />
            <div className="row">
              <button className="btn primary" disabled={sending}>{sending ? "Sending…" : "Send now"}</button>
              <button type="button" className="btn" disabled={sending} onClick={() => setDismissed(state)}>Cancel</button>
            </div>
          </form>
        )}
        {sendState && <p className={sendState.ok ? "msg ok" : "msg bad"} role="status">{sendState.message}</p>}
      </div>
    </div>
  );
}

// Used on the job page (collapsed) and in Settings (open).
export function TemplateEditor({ template, open = false }: { template: { subject: string; body: string }; open?: boolean }) {
  const [state, action, pending] = useActionState(saveTemplate, null);
  return (
    <details className={s.template} open={open}>
      <summary>Edit the template</summary>
      <form action={action} className={s.stack}>
        <p className="hint">
          Placeholders: {"{{title}} {{company}} {{name}} {{email}} {{phone}} {{portfolio}} {{github}} {{linkedin}}"}.
          A body line whose placeholder is empty is left out. Used for new drafts.
        </p>
        <label>Subject<input name="subject" defaultValue={template.subject} maxLength={200} required dir="auto" /></label>
        <label>Message<textarea name="body" defaultValue={template.body} maxLength={10000} rows={12} required dir="auto" /></label>
        <div className="row">
          <button className="btn" disabled={pending}>{pending ? "Saving…" : "Save template"}</button>
          {state && <p className={state.ok ? "msg ok" : "msg bad"} role="status">{state.message}</p>}
        </div>
      </form>
    </details>
  );
}
